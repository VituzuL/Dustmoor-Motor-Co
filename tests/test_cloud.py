"""Runs the Snowflake and the Databricks SQL here, on DuckDB, after a dialect translation. This proves the logic.
It does not prove that a real account accepts every statement: the bronze files need one and are only parsed."""
import ast
import sys
from pathlib import Path

import duckdb
import pytest
import sqlglot

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "01-data-platform"))
LOCAL = str(ROOT / "01-data-platform/dustmoor.duckdb").replace("\\", "/")


def run(con, cloud, file):
    for statement in sqlglot.transpile((ROOT / "08-cloud-warehouses" / cloud / file).read_text(encoding="utf-8"), read=cloud, write="duckdb"):
        con.execute(statement)


@pytest.fixture(scope="module", params=["snowflake", "databricks"])
def cloud(request):
    con = duckdb.connect()
    con.execute(f"attach '{LOCAL}' as local (read_only)")
    for schema in ("bronze", "silver", "gold"):
        con.execute(f"create schema {schema}")
    con.execute("create table bronze.price_list_raw (model varchar, price varchar, valid_from varchar, _file varchar, _loaded_at timestamp)")

    def load(batch, stamp):
        half = "hash({}) % 10 < 6" if batch == 1 else "true"  # the second batch sends everything again, like a full resend
        for table, key in (("leads", "lead_id"), ("bookings", "booking_id"), ("deals", "deal_id")):
            columns = ", ".join(f"{c}::varchar as {c}" for (c,) in con.execute(
                f"select column_name from duckdb_columns() where database_name = 'local' and schema_name = 'bronze' and table_name = '{table}' order by column_index").fetchall())
            source = f"select {columns}, 'file{batch}' as _file, timestamp '{stamp}' as _loaded_at from local.bronze.{table} where {half.format(key)}"
            con.execute(f"create table bronze.{table}_raw as {source}" if batch == 1 else f"insert into bronze.{table}_raw {source}")

    def build():
        run(con, request.param, "2_silver.sql")
        run(con, request.param, "3_gold.sql")

    load(1, "2026-12-30 06:00")
    con.execute("insert into bronze.price_list_raw select m, p, '2025-07-01', 'prices1', '2026-12-30 06:00' from (values ('Coalrunner','18900'), ('Nightjar','14900'), ('Long Mile','22400')) t(m, p)")
    build()
    load(2, "2026-12-31 06:00")
    con.execute("insert into bronze.price_list_raw values ('Coalrunner', '19900', '2026-07-01', 'prices2', '2026-12-31 06:00')")
    build()
    build()  # a third run with nothing new must change nothing
    return con


def test_two_batches_equal_one_full_build(cloud):
    gap = cloud.execute("""select count(*) from gold.sales_daily c
        full join (select * from local.gold.marketing_daily where leads > 0 or wins > 0) l on c.date = l.date and c.channel = l.channel
        where c.leads is distinct from l.leads or c.wins is distinct from l.wins or abs(c.revenue - l.revenue) > 0.01""").fetchone()[0]
    assert gap == 0
    assert cloud.execute("select count(*) - count(distinct lead_id) from silver.leads").fetchone()[0] == 0


def test_price_history_keeps_old_prices(cloud):
    rows = cloud.execute("select model, price::int, valid_from::varchar, valid_to::varchar, is_current from silver.model_price order by model, valid_from").fetchall()
    assert rows == [("Coalrunner", 18900, "2025-07-01", "2026-07-01", False), ("Coalrunner", 19900, "2026-07-01", None, True),
                    ("Long Mile", 22400, "2025-07-01", None, True), ("Nightjar", 14900, "2025-07-01", None, True)]
    low, high = cloud.execute("select min(discount), max(discount) from gold.discount_by_model where not (model = 'Coalrunner' and month >= '2026-07-01')").fetchone()
    assert 0 < low < high < 0.10


def test_bronze_files_parse():
    assert len(sqlglot.parse((ROOT / "08-cloud-warehouses/snowflake/1_bronze.sql").read_text(encoding="utf-8"), read="snowflake")) == 16
    ast.parse((ROOT / "08-cloud-warehouses/databricks/1_bronze.py").read_text(encoding="utf-8"))
