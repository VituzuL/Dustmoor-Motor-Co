"""Builds the Dustmoor warehouse: bronze -> silver -> gold -> checks. Run: python 01-data-platform/build.py"""
import sys
from pathlib import Path

import duckdb

from generate import generate

HERE = Path(__file__).parent
DB = HERE / "dustmoor.duckdb"


def run_checks(con):
    results = []
    for row in (HERE / "sql/3_checks.sql").read_text(encoding="utf-8").splitlines():
        if not row.strip() or row.startswith("--"):
            continue
        name, layer, severity, query = [p.strip() for p in row.split(" | ", 3)]
        bad = int(con.execute(query).fetchone()[0])
        results.append({"name": name, "layer": layer, "severity": severity, "bad_rows": bad, "ok": bad == 0})
    return results


def build(db=DB):
    con = duckdb.connect(str(db))
    for schema in ("bronze", "silver", "gold"):
        con.execute(f"create schema if not exists {schema}")
    for name, frame in generate().items():
        con.register("frame", frame)
        con.execute(f"create or replace table bronze.{name} as select * from frame")
    for step in ("1_silver", "2_gold"):
        con.execute((HERE / f"sql/{step}.sql").read_text(encoding="utf-8"))
    return con


if __name__ == "__main__":
    con = build()
    for schema, table, rows in con.execute(
        "select schema_name, table_name, estimated_size from duckdb_tables() order by 1, 2").fetchall():
        print(f"{schema}.{table:<18}{rows:>9,}")
    results = run_checks(con)
    for r in results:
        print("PASS" if r["ok"] else "FAIL", r["name"], "" if r["ok"] else f"({r['bad_rows']} bad rows)")
    if any(not r["ok"] and r["severity"] == "critical" for r in results):
        sys.exit("Critical check failed: gold is not safe to publish.")
