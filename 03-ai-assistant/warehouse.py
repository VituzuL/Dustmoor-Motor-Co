"""The only door between the assistant and the data: read-only, gold layer, limited rows."""
import json
from pathlib import Path

import duckdb

DB = Path(__file__).parent.parent / "01-data-platform/dustmoor.duckdb"
MAX_ROWS = 200


def connect(db=DB):
    # The model writes the SQL, so treat it as untrusted: no writes, no files, no network, no setting changes.
    return duckdb.connect(str(db), read_only=True,
                          config={"enable_external_access": "false", "lock_configuration": "true"})


def forbidden(con, query):
    """Reads the parsed query and lists every source that is not a gold table, a CTE or a safe function."""
    tree = json.loads(con.execute("select json_serialize_sql(?::varchar)", [query]).fetchone()[0])
    if tree["error"]:
        return [tree["error_message"]]
    ctes, sources = set(), []

    def walk(node):
        if isinstance(node, list):
            for item in node:
                walk(item)
        elif isinstance(node, dict):
            ctes.update(entry["key"].lower() for entry in node.get("cte_map", {}).get("map", []))
            if node.get("type") == "BASE_TABLE":
                sources.append((node["schema_name"].lower(), node["table_name"].lower()))
            elif node.get("type") == "TABLE_FUNCTION":
                sources.append(("function", node["function"]["function_name"].lower()))
            for item in node.values():
                walk(item)

    walk(tree["statements"])
    safe = {("function", name) for name in ("unnest", "range", "generate_series")}
    return sorted({f"{a}.{b}".strip(".") for a, b in sources if a != "gold" and (a, b) not in safe and not (a == "" and b in ctes)})


def run_sql(con, query):
    """Runs one SELECT on the gold layer. Returns JSON, or an error the model can read and fix."""
    try:
        statements = con.extract_statements(query)
        if len(statements) != 1 or statements[0].type != duckdb.StatementType.SELECT:
            return json.dumps({"error": "Send exactly one SELECT statement."})
        blocked = forbidden(con, query)
        if blocked:
            return json.dumps({"error": f"Only gold tables are allowed. Problem: {', '.join(blocked)}"})
        cursor = con.execute(query)
        columns = [c[0] for c in cursor.description]
        rows = cursor.fetchmany(MAX_ROWS + 1)
    except duckdb.Error as error:
        return json.dumps({"error": str(error)})
    return json.dumps({"columns": columns, "rows": rows[:MAX_ROWS], "truncated": len(rows) > MAX_ROWS}, default=str)


def schema(con):
    rows = con.execute("""select table_name, string_agg(column_name || ' ' || data_type, ', ' order by column_index)
                          from duckdb_columns() where schema_name = 'gold' group by 1 order by 1""").fetchall()
    return "\n".join(f"gold.{table}({columns})" for table, columns in rows)
