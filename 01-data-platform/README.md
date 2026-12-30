# Data platform

A DuckDB warehouse in three layers, built from simulated data.

| Layer | Job |
|---|---|
| Bronze | Raw data as it arrived, with duplicates, mixed names and lost campaign tags |
| Silver | One clean row per real event |
| Gold | One table per business question, with the parts of each rate |

Run `python 01-data-platform/build.py`. It creates `dustmoor.duckdb`, runs 18 tests and stops with an error if a critical test fails.

- [`generate.py`](generate.py): the fictional company. The random seed is fixed, so everyone gets the same numbers.
- [`sql/1_silver.sql`](sql/1_silver.sql) and [`sql/2_gold.sql`](sql/2_gold.sql): the model.
- [`sql/3_checks.sql`](sql/3_checks.sql): the tests. Each one returns the number of bad rows.

Two gold tables count wins in different ways on purpose. `marketing_daily` counts each event on its own day. `campaign_cohort` follows the leads that arrived in a month until they buy.
