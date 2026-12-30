# Snowflake and Databricks

The same silver and gold model, written for two cloud platforms.

| Layer | Snowflake | Databricks |
|---|---|---|
| Bronze | [`1_bronze.sql`](snowflake/1_bronze.sql) | [`1_bronze.py`](databricks/1_bronze.py) |
| Silver | [`2_silver.sql`](snowflake/2_silver.sql) | [`2_silver.sql`](databricks/2_silver.sql) |
| Gold | [`3_gold.sql`](snowflake/3_gold.sql) | [`3_gold.sql`](databricks/3_gold.sql) |

**What is tested:** [`test_cloud.py`](../tests/test_cloud.py) translates the silver and gold SQL to DuckDB, loads the data in two batches and compares the totals with the local warehouse.

**What is not:** this code did not run in a real account. The bronze files need one, so the tests only check their syntax.
