"""GitHub Pages cannot run a server. This script saves real answers of the API, so the site can replay them."""
import json
import os
from pathlib import Path

os.environ["DUSTMOOR_API_KEY"] = "snapshot-only"
from fastapi.testclient import TestClient  # noqa: E402

from server import app  # noqa: E402

OUT = Path(__file__).parent.parent / "docs/api/v1"
CALLS = [
    ("How fresh is the data?", "health", "/v1/health"),
    ("Which metrics exist?", "metrics", "/v1/metrics"),
    ("Motorcycles sold by model in 2026", "sold-by-model", "/v1/metrics/sold?start=2026-01-01&end=2026-12-31&group_by=split"),
    ("OEE by month in 2026", "oee-by-month", "/v1/metrics/oee?start=2026-01-01&end=2026-12-31&group_by=month"),
    ("Latest closed deals", "deals", "/v1/deals?updated_since=2026-12-01T00:00:00&limit=5"),
    ("A call without a key", "no-key", "/v1/metrics"),
    ("A metric that does not exist", "not-found", "/v1/metrics/horsepower?start=2026-01-01&end=2026-12-31"),
]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    http, index = TestClient(app), []
    for title, name, path in CALLS:
        key = {} if name in ("health", "no-key") else {"X-API-Key": "snapshot-only"}
        page = 1
        while path:
            answer = http.get(path, headers=key)
            file = name if page == 1 else f"{name}-{page}"
            (OUT / f"{file}.json").write_text(json.dumps(answer.json(), indent=1), encoding="utf-8")
            index.append({"title": title, "file": file, "path": path, "key": bool(key), "status": answer.status_code, "page": page})
            cursor = answer.json().get("next_cursor") if page < 3 else None
            path, page = (f"{path.split('&cursor=')[0]}&cursor={cursor}" if cursor else None), page + 1
    (OUT / "index.json").write_text(json.dumps(index, indent=1), encoding="utf-8")
    (OUT.parent / "openapi.json").write_text(json.dumps(app.openapi(), indent=1), encoding="utf-8")
    print(len(index), "answers saved:", sorted({i["status"] for i in index}))


if __name__ == "__main__":
    main()
