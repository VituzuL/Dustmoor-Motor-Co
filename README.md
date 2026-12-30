# Dustmoor Motor Co.: the data of a motorcycle company, end to end

**Dustmoor** builds old-school custom motorcycles. The company does not exist. I invented it to show how I work with data from start to finish: how it is collected, cleaned, tested, explained and used.

Code generates all the company data. No client or employer data, name, rule or code is in this repository. The market study is the one exception: it uses public data from the U.S. government.

[![The home page: a photo of a motorcycle above gauges for show rate, win rate and OEE](docs/img/home.jpg)](https://vituzul.github.io/Dustmoor-Motor-Co/)

**[Open the site](https://vituzul.github.io/Dustmoor-Motor-Co/)** in English or Portuguese.

```mermaid
flowchart LR
  A[Ads, CRM and factory sensors] --> B[Bronze: raw]
  B --> C[Silver: clean]
  C --> D[Gold: one definition per metric]
  D --> E{18 tests}
  E -- pass --> F[Website and Power BI]
  E -- pass --> G[AI assistant]
  E -- pass --> J[REST API]
  E -- fail --> H[Alert, and the last good version stays]
  C --> I[Failure prediction] --> F
```

## Projects

| Folder | What it shows | Result |
|---|---|---|
| [01-data-platform](01-data-platform) | Bronze, silver and gold model in SQL | 18 of 18 data tests pass |
| [02-dashboards](02-dashboards) | Dashboards on the web and in Power BI, with the same Deneb charts | 108 of 108 compared values are equal |
| [03-ai-assistant](03-ai-assistant) | Gasket answers with the number, the definition and the SQL | Read only, gold layer only |
| [04-automations](04-automations) | n8n workflows: load ads, alert on broken data, post daily numbers | 3 workflows ready to import |
| [05-predictive-maintenance](05-predictive-maintenance) | A model that warns before a machine fails | Warned before 16 of 20 failures it had never seen |
| [06-data-health](06-data-health) | Incidents made on purpose, to see which test notices | 5 of 5 noticed |
| [07-rest-api](07-rest-api) | FastAPI server and a client that survives failures | 15 tests |
| [08-cloud-warehouses](08-cloud-warehouses) | The same model for Snowflake and Databricks | Same totals in a local run |
| [09-market-study](09-market-study) | Where should the next dealer open? The rules came before the test | 2 of 2 popular ideas rejected |

The website is in [`docs`](docs).

## Run it

You need Python 3.11 or later. The tests also need Node.js.

```bash
python -m venv .venv
.venv/Scripts/activate        # macOS and Linux: source .venv/bin/activate
pip install -r requirements.txt
python run_all.py
python -m pytest -q
python -m http.server 8000 --directory docs
```

Then open http://localhost:8000.

## Decisions I would defend in a review

- **Define each metric once.** The site, Power BI, the assistant and the API read the same file, [`metrics.json`](02-dashboards/metrics.json).
- **Divide sums, never average rates.** Gold keeps the parts of each rate, so any period or filter stays correct.
- **Fix data at the source layer.** Duplicates and names are fixed in silver, not in a chart.
- **Stop instead of publishing a wrong number.** If a critical test fails, the site keeps the last good data.
- **Treat SQL from an AI model as untrusted.** The assistant reads the gold layer only, with no writes, files or network.
- **Show what failed.** The prediction page shows its false alarms, and the study keeps its two rejected ideas.

## What is not proven here

- The Snowflake and Databricks code did not run in a real account.
- The n8n workflows did not run in a real n8n server. The tests run the code inside them.
- The company data is simulated, so its results show the method and not what a real company would get.

## Em português

A **Dustmoor** é uma fábrica fictícia de motos custom. Eu a inventei para mostrar como trabalho com dados de ponta a ponta: banco em camadas, dashboards na web e em Power BI, testes, API, automações no n8n, previsão de falhas, estudo de mercado e um assistente de IA. Os dados da empresa são gerados por código, e o estudo de mercado usa dados públicos do governo dos Estados Unidos. Nada aqui vem de cliente ou empregador. O site tem versão em português.

---

Built by [Victor Luz Almeida](https://www.linkedin.com/in/victor-luz-almeida/), Senior Analytics Engineer. Photo by [Ryan Waring](https://unsplash.com/photos/black-bobber-motorcycle-inside-garage-MCRCX_b3l-s) on Unsplash, edited. Dustmoor did not make that motorcycle.
