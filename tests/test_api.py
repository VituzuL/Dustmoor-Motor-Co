"""The API and its client, tested together. No network and no real key."""
import sqlite3
import sys
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "07-rest-api"))
import server  # noqa: E402
from client import Client, sync  # noqa: E402

KEY = "test-key"


@pytest.fixture(autouse=True)
def settings(monkeypatch, tmp_path):
    monkeypatch.setenv("DUSTMOOR_API_KEY", KEY)
    monkeypatch.setattr(server, "INBOX", str(tmp_path / "inbox.sqlite"))


@pytest.fixture
def http():
    return TestClient(server.app, headers={"X-API-Key": KEY})


def forward(http, before=lambda request, n: None):
    """Sends the client's calls to the app. `before` can fail a call first, like a bad network does."""
    calls = []

    def handle(request):
        calls.append(request)
        broken = before(request, len(calls))
        if broken is not None:
            return broken
        r = http.request(request.method, str(request.url.raw_path, "ascii"), headers=dict(request.headers), content=request.content)
        return httpx.Response(r.status_code, content=r.content)
    return httpx.MockTransport(handle), calls


@pytest.mark.parametrize("key", [None, "", "wrong"])
def test_key_is_required(key):
    headers = {} if key is None else {"X-API-Key": key}
    assert TestClient(server.app).get("/v1/metrics", headers=headers).status_code == 401
    assert TestClient(server.app).get("/v1/health").status_code == 200


def test_server_without_a_key_stays_closed(http, monkeypatch):
    monkeypatch.delenv("DUSTMOOR_API_KEY")
    assert http.get("/v1/metrics").status_code == 503


def test_every_metric_answers_and_months_add_up(http):
    span = {"start": "2026-01-01", "end": "2026-12-31"}
    for metric in http.get("/v1/metrics").json()["data"]:
        for group in ("total", "day", "month", "split"):
            assert http.get(f"/v1/metrics/{metric['name']}", params={**span, "group_by": group}).status_code == 200
    total = http.get("/v1/metrics/sold", params=span).json()["data"][0]["value"]
    for group in ("month", "split"):
        assert sum(r["value"] for r in http.get("/v1/metrics/sold", params={**span, "group_by": group}).json()["data"]) == total


@pytest.mark.parametrize("path, status", [
    ("/v1/metrics/nope?start=2026-01-01&end=2026-01-02", 404), ("/v1/metrics/wins?start=2026-02-01&end=2026-01-01", 422),
    ("/v1/metrics/wins?start=x&end=2026-01-01", 422), ("/v1/metrics/wins?start=2026-01-01&end=2026-01-02&group_by=1;drop table x", 422),
    ("/v1/deals?limit=501", 422), ("/v1/deals?cursor=broken", 400), ("/v1/deals?cursor=WzFd", 400),
])
def test_bad_requests_get_clear_errors(http, path, status):
    assert http.get(path).status_code == status


def test_a_retry_never_creates_a_second_lead(http):
    lead = {"name": "Ada Test", "email": "ada@example.com", "channel": "Referral", "model": "Nightjar"}
    first = http.post("/v1/leads", json=lead, headers={"Idempotency-Key": "form-0001"})
    again = http.post("/v1/leads", json=lead, headers={"Idempotency-Key": "form-0001"})
    assert (first.status_code, again.status_code) == (201, 200) and first.json() == again.json()
    assert http.post("/v1/leads", json={**lead, "name": "Bob"}, headers={"Idempotency-Key": "form-0001"}).status_code == 409
    assert http.post("/v1/leads", json=lead).status_code == 422
    assert http.post("/v1/leads", json={**lead, "admin": True}, headers={"Idempotency-Key": "form-0002"}).status_code == 422


def test_sync_loads_everything_once(http):
    transport, _ = forward(http)
    db, api = sqlite3.connect(":memory:"), Client("http://api", KEY, transport)
    expected = server.fetch("select count(*) n, round(sum(amount), 2) total from silver.deals where stage <> 'open'")[0]
    assert sync(api, db) == expected["n"]
    db.execute("delete from deals where updated_at > '2026-12-20'")  # the last days are missing
    assert sync(api, db) < expected["n"] / 5  # the second run reads only the end
    assert db.execute("select count(*), round(sum(amount), 2) from deals").fetchone() == (expected["n"], expected["total"])


def test_client_waits_and_retries_only_when_it_can_help(http):
    waits = []
    failures = {1: httpx.Response(429, headers={"Retry-After": "7"}), 2: httpx.Response(503)}

    def flaky(request, n):
        if n == 3:
            raise httpx.ConnectError("lost")
        return failures.get(n)
    transport, calls = forward(http, flaky)
    assert Client("http://api", KEY, transport, waits.append).request("GET", "/v1/health")["status"] == "ok"
    assert waits == [7, 2, 4] and len(calls) == 4
    transport, calls = forward(http)
    with pytest.raises(httpx.HTTPStatusError):
        Client("http://api", "wrong", transport, waits.append).request("GET", "/v1/metrics")
    assert len(calls) == 1
