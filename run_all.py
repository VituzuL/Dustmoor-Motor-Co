"""Rebuilds the whole project. Stops at the first failure, so the site keeps the last good data."""
import subprocess
import sys

for step in ("01-data-platform/build.py", "05-predictive-maintenance/model.py",
             "06-data-health/incidents.py", "09-market-study/study.py", "02-dashboards/export.py",
             "07-rest-api/snapshot.py", "02-dashboards/power-bi/build_pbip.py"):
    print(f"\n== {step}", flush=True)
    subprocess.run([sys.executable, step], check=True)
