"""Gets state vehicle registrations from the public API of the U.S. Department of Transportation. No key needed.
Source: Federal Highway Administration, Highway Statistics, State Motor Vehicle Registrations (table MV-1)."""
import json
import ssl
from datetime import date
from pathlib import Path

import httpx

URL = "https://data.transportation.gov/resource/hwtm-7xmz.json"
OUT = Path(__file__).parent / "data/registrations.json"

if __name__ == "__main__":
    params = {"$select": "year,state,auto,bus,truck,motorcycle", "$where": "year >= '1990'", "$order": "year,state", "$limit": 5000}
    rows = httpx.get(URL, params=params, timeout=30, verify=ssl.create_default_context()).raise_for_status().json()
    assert 1500 < len(rows) < 5000, f"Unexpected size: {len(rows)} rows"
    table = [[int(r["year"]), r["state"].strip(), *(int(float(r.get(c) or 0)) for c in ("auto", "bus", "truck", "motorcycle"))] for r in rows]
    OUT.write_text(json.dumps({"source": URL, "extracted_on": str(date.today()), "columns": ["year", "state", "auto", "bus", "truck", "motorcycle"],
                               "rows": table}, separators=(",", ":")).replace("],[", "],\n["), encoding="utf-8")
    print(len(table), "rows")
