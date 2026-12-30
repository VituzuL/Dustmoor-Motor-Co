# REST API

Other systems read the metrics and send leads here. [`server.py`](server.py) is a FastAPI app over the gold layer, and [`client.py`](client.py) loads the deals into another database.

```bash
DUSTMOOR_API_KEY=choose-one uvicorn server:app --app-dir 07-rest-api
```

Open http://127.0.0.1:8000/docs for the interactive documentation.

| Problem | What happens |
|---|---|
| A form sends the same lead twice | `POST /v1/leads` needs an `Idempotency-Key`, and the second call returns the first answer |
| The network fails during a load | The client waits longer after each failure, and obeys `Retry-After` |
| New deals arrive while someone reads the pages | Pages follow the last deal read, so no deal repeats or disappears |
| A deal changes after the load | Each run reads the last three days again and updates the rows that exist |
| Someone calls without a key | The answer is 401. A server without a key stays closed |

GitHub Pages cannot run a server. [`snapshot.py`](snapshot.py) saves real answers of the API, and the site replays them.
