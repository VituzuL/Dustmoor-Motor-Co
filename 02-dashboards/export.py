"""Writes docs/data.js, the only data file the website reads. Run after build.py, model.py and incidents.py."""
import json
from pathlib import Path

import duckdb

ROOT = Path(__file__).parent.parent


def table(con, query):
    return [list(r) for r in con.execute(query).fetchall()]


def main():
    con = duckdb.connect(str(ROOT / "01-data-platform/dustmoor.duckdb"), read_only=True)
    start, end = con.execute("select min(date)::varchar, max(date)::varchar from gold.marketing_daily").fetchone()
    day = f"datediff('day', date '{start}', date)"
    data = {
        "start": start, "end": end,
        "marketing": table(con, f"select {day}, channel, spend, clicks, leads, bookings, meetings_due, meetings_attended, wins, revenue from gold.marketing_daily order by all"),
        "reps": table(con, f"select {day}, owner, meetings_due, meetings_attended, wins, revenue from gold.sales_rep_daily order by all"),
        "factory": table(con, f"select {day}, line, planned_minutes, downtime_minutes, ideal_minutes, total_units, good_units, good_ideal_minutes from gold.factory_daily order by all"),
        "downtime": table(con, f"select {day}, line, reason, minutes from gold.downtime_daily order by all"),
        "models": table(con, f"select {day}, model, units, wins, revenue, buyer from (select date, model, buyer, sum(units) units, sum(wins) wins, sum(revenue) revenue from gold.model_daily group by all) order by all"),
        "campaigns": table(con, "select strftime(month, '%Y-%m'), channel, campaign, spend, leads, bookings, meetings_attended, wins, revenue from gold.campaign_cohort order by all"),
        "layers": table(con, "select schema_name, count(*), sum(estimated_size)::bigint from duckdb_tables() group by 1 order by 1"),
        "model": json.loads((ROOT / "05-predictive-maintenance/results.json").read_text(encoding="utf-8")),
        "health": json.loads((ROOT / "06-data-health/results.json").read_text(encoding="utf-8")),
        "study": json.loads((ROOT / "09-market-study/results.json").read_text(encoding="utf-8")),
        "metrics": json.loads((ROOT / "02-dashboards/metrics.json").read_text(encoding="utf-8")),
        "specs": {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in sorted((ROOT / "02-dashboards/specs").glob("*.json"))},
        "flows": [json.loads(p.read_text(encoding="utf-8")) for p in sorted((ROOT / "04-automations").glob("*.json"))],
    }
    out = ROOT / "docs/data.js"
    out.write_text("globalThis.DUSTMOOR = " + json.dumps(data, separators=(",", ":"), default=float) + ";\n", encoding="utf-8")
    print(f"{out.name}: {out.stat().st_size / 1024:.0f} KB, {start} to {end}")


if __name__ == "__main__":
    main()
