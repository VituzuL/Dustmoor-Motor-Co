"""Consumes the Dustmoor API: retries, pages, and an incremental load that is safe to run twice.
Run: DUSTMOOR_API_KEY=... python 07-rest-api/client.py http://127.0.0.1:8000 deals.sqlite"""
import os
import sqlite3
import sys
import time
from datetime import datetime, timedelta

import httpx

OVERLAP = timedelta(days=3)  # deals can change late, so each run reads the last three days again


class Client:
    def __init__(self, base_url, key, transport=None, sleep=time.sleep, tries=5):
        self.http = httpx.Client(base_url=base_url, headers={"X-API-Key": key}, timeout=20, transport=transport)
        self.sleep, self.tries = sleep, tries

    def request(self, method, path, **kwargs):
        """Retries only what can heal: lost connections, rate limits and server errors. A 4xx is our bug, so it fails now."""
        for attempt in range(self.tries):
            last_try = attempt == self.tries - 1
            wait = 2 ** attempt
            try:
                response = self.http.request(method, path, **kwargs)
            except httpx.TransportError:
                if last_try:
                    raise
            else:
                if response.status_code != 429 and response.status_code < 500 or last_try:
                    response.raise_for_status()
                    return response.json()
                after = response.headers.get("Retry-After", "")
                wait = min(int(after), 60) if after.isdigit() else wait
            self.sleep(wait)

    def deals(self, updated_since=None):
        params = {"limit": 500} | ({"updated_since": updated_since} if updated_since else {})
        while True:
            page = self.request("GET", "/v1/deals", params=params)
            yield page["data"]
            if not page["next_cursor"]:
                return
            params["cursor"] = page["next_cursor"]


def sync(client, db):
    """Loads new and changed deals. The watermark comes from the table, so a crash never loses a day."""
    db.execute("create table if not exists deals (deal_id text primary key, updated_at text, stage text, model text, units int, amount real)")
    newest = db.execute("select max(updated_at) from deals").fetchone()[0]
    since = (datetime.fromisoformat(newest) - OVERLAP).isoformat() if newest else None
    read = 0
    for rows in client.deals(since):
        with db:
            db.executemany("""insert into deals values (:deal_id, :updated_at, :stage, :model, :units, :amount)
                on conflict (deal_id) do update set updated_at = excluded.updated_at, stage = excluded.stage,
                  model = excluded.model, units = excluded.units, amount = excluded.amount""", rows)
        read += len(rows)
    return read


if __name__ == "__main__":
    with sqlite3.connect(sys.argv[2]) as target:
        count = sync(Client(sys.argv[1], os.environ["DUSTMOOR_API_KEY"]), target)
        print(f"{count} deals read, {target.execute('select count(*) from deals').fetchone()[0]} in the table")
