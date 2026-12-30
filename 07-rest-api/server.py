"""Dustmoor REST API. Run: DUSTMOOR_API_KEY=choose-one uvicorn server:app --app-dir 07-rest-api   Docs: /docs"""
import base64
import hashlib
import json
import os
import secrets
import sqlite3
from datetime import date, datetime
from pathlib import Path
from typing import Annotated, Literal

import duckdb
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Response, Security
from fastapi.security import APIKeyHeader
from pydantic import BaseModel, ConfigDict, Field

ROOT = Path(__file__).parent.parent
SPEC = json.loads((ROOT / "02-dashboards/metrics.json").read_text(encoding="utf-8"))
con = duckdb.connect(str(ROOT / "01-data-platform/dustmoor.duckdb"), read_only=True,
                     config={"enable_external_access": "false", "lock_configuration": "true"})  # same lock as the assistant
INBOX = os.environ.get("DUSTMOOR_INBOX", str(Path(__file__).parent / "inbox.sqlite"))

app = FastAPI(title="Dustmoor Motor Co. API", version="1.0", description="Metrics and deals of a fictional motorcycle maker.")


def check_key(key: Annotated[str | None, Security(APIKeyHeader(name="X-API-Key", auto_error=False))]):
    expected = os.environ.get("DUSTMOOR_API_KEY")
    if not expected:
        raise HTTPException(503, "The server has no API key. Set DUSTMOOR_API_KEY.")
    if not key or not secrets.compare_digest(key.encode(), expected.encode()):
        raise HTTPException(401, "Send a valid key in the X-API-Key header.")


Key = Depends(check_key)


def fetch(sql, args=()):
    cursor = con.cursor().execute(sql, args)
    names = [c[0] for c in cursor.description]
    return [dict(zip(names, row)) for row in cursor.fetchall()]


@app.get("/v1/health")
def health():
    """No key needed. Says how fresh the data is."""
    return {"status": "ok", **fetch("select max(date) as data_until from gold.marketing_daily")[0]}


@app.get("/v1/metrics", dependencies=[Key])
def list_metrics():
    return {"data": [{"name": n, "label": m["label"], "what": m["what"], "splits_by": SPEC["sources"][m["src"]]["dim"]}
                     for n, m in SPEC["metrics"].items()]}


@app.get("/v1/metrics/{name}", dependencies=[Key])
def get_metric(name: str, start: date, end: date, group_by: Literal["total", "day", "month", "split"] = "total"):
    """One metric, for an inclusive date range. `split` groups by channel, rep, model or line."""
    if name not in SPEC["metrics"]:
        raise HTTPException(404, f"There is no metric '{name}'. See /v1/metrics.")
    if start > end:
        raise HTTPException(422, "start must not be after end.")
    m = SPEC["metrics"][name]
    source = SPEC["sources"][m["src"]]
    # Column names come from our own metrics.json, never from the request. Values go in as parameters.
    group = {"total": "null", "day": "date", "month": "strftime(date, '%Y-%m')", "split": source["dim"]}[group_by]
    value = f"sum({m['num']})::double" + (f" / nullif(sum({m['den']}), 0)" if m["den"] else "")
    only = f"and {source['dim']} in (select unnest(?::varchar[]))" if m.get("only") else ""
    rows = fetch(f"select {group} as key, {value} as value from {source['table']} where date between ? and ? {only} group by 1 order by 1",
                 [start, end] + ([m["only"]] if only else []))
    return {"metric": name, "label": m["label"], "start": start, "end": end, "group_by": group_by, "data": rows}


@app.get("/v1/deals", dependencies=[Key])
def list_deals(updated_since: datetime | None = None, cursor: str | None = None, limit: Annotated[int, Query(ge=1, le=500)] = 100):
    """Closed deals, oldest change first. Follow `next_cursor` until it is null."""
    after = (updated_since or datetime(1970, 1, 1), "")
    if cursor:
        try:
            when, deal_id = json.loads(base64.urlsafe_b64decode(cursor))
            after = (datetime.fromisoformat(when), str(deal_id))
        except (ValueError, TypeError):
            raise HTTPException(400, "The cursor is not valid. Start again without it.")
    # Keyset pages: a new deal never shifts the next page, which happens with OFFSET.
    rows = fetch("""select deal_id, closed_at as updated_at, stage, model, units, amount from silver.deals
                    where stage <> 'open' and (closed_at, deal_id) > (?, ?) order by closed_at, deal_id limit ?""", [*after, limit + 1])
    page, more = rows[:limit], len(rows) > limit
    last = page[-1] if more else None
    token = base64.urlsafe_b64encode(json.dumps([last["updated_at"].isoformat(), last["deal_id"]]).encode()).decode() if last else None
    return {"data": page, "next_cursor": token}


class Lead(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$", max_length=254)
    channel: Literal["Paid Social", "Paid Search", "Email", "Organic Search", "Referral"]
    model: Literal["Coalrunner", "Nightjar", "Long Mile"] | None = None


@app.post("/v1/leads", status_code=201, dependencies=[Key])
def create_lead(lead: Lead, response: Response, idempotency_key: Annotated[str, Header(min_length=8, max_length=100)]):
    """Saves one lead. A retry with the same Idempotency-Key returns the first answer and does not create a second lead."""
    body = lead.model_dump_json()
    lead_id = "W" + hashlib.sha256(idempotency_key.encode()).hexdigest()[:12]
    db = sqlite3.connect(INBOX, timeout=10)
    try:
        with db:
            db.execute("create table if not exists leads (lead_id text primary key, body text not null, received_at text default current_timestamp)")
            created = db.execute("insert into leads (lead_id, body) values (?, ?) on conflict do nothing", (lead_id, body)).rowcount
            saved = db.execute("select body from leads where lead_id = ?", (lead_id,)).fetchone()[0]
    finally:
        db.close()
    if saved != body:
        raise HTTPException(409, "This Idempotency-Key was used for a different lead.")
    if not created:
        response.status_code = 200
    return {"lead_id": lead_id, **lead.model_dump()}
