"""Breaks the warehouse on purpose and records which checks notice. Every incident is rolled back.

Run: python 06-data-health/incidents.py   (needs 01-data-platform/build.py first)
"""
import json
import shutil
import sys
import tempfile
from pathlib import Path

import duckdb

HERE = Path(__file__).parent
PLATFORM = HERE.parent / "01-data-platform"
sys.path.insert(0, str(PLATFORM))
from build import DB, run_checks  # noqa: E402

GOLD = (PLATFORM / "sql/2_gold.sql").read_text(encoding="utf-8")
LAST = "(select max(date) from silver.ads)"
INCIDENTS = [
    ("Ad connector sent a day twice", "A retry in the ad connector loaded yesterday again. Spend doubles for that day.",
     f"insert into silver.ads select * from silver.ads where date = {LAST}", True),
    ("Tracking tags were removed", "A new landing page dropped the campaign tags. Leads arrive, but nobody knows from where.",
     "update silver.leads set campaign = '(not tracked)' where created_at >= '2026-10-01'", True),
    ("A new channel has no mapping", "Marketing launched a channel that the cleaning rules do not know.",
     "update silver.leads set channel = 'Unmapped' where created_at >= '2026-12-20' and channel = 'Referral'", True),
    ("Gold stopped refreshing", "Silver received new leads, but the gold job did not run.",
     "insert into silver.leads select 'X' || lead_id, created_at, channel, campaign, country, buyer "
     "from silver.leads where created_at >= '2026-12-30'", False),
    ("The CRM deleted leads", "Someone cleaned the CRM. Bookings now point to leads that do not exist.",
     "delete from silver.leads where created_at >= '2026-12-15' and channel = 'Email'", True),
]


def replay():
    with tempfile.TemporaryDirectory() as tmp:
        copy = Path(tmp) / "copy.duckdb"
        shutil.copy(DB, copy)
        con = duckdb.connect(str(copy))
        out = {"baseline": run_checks(con), "incidents": []}
        for name, story, sql, refresh_gold in INCIDENTS:
            con.execute("begin")
            con.execute(sql)
            if refresh_gold:
                con.execute(GOLD)
            out["incidents"].append({"name": name, "story": story, "checks": run_checks(con)})
            con.execute("rollback")
        assert run_checks(con) == out["baseline"], "rollback failed"
        con.close()
    (HERE / "results.json").write_text(json.dumps(out), encoding="utf-8")
    return out


if __name__ == "__main__":
    for i in replay()["incidents"]:
        print(i["name"], "->", [c["name"] for c in i["checks"] if not c["ok"]] or "NOT DETECTED")
