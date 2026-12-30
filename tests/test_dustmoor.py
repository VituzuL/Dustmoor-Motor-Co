"""Run after run_all.py:  python -m pytest -q"""
import json
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).parent.parent
sys.path[:0] = [str(ROOT / "03-ai-assistant"), str(ROOT / "01-data-platform")]
from build import run_checks  # noqa: E402
from warehouse import connect, run_sql, schema  # noqa: E402


@pytest.fixture(scope="module")
def con():
    return connect()


def node(code, *args):
    out = subprocess.run(["node", "-e", code, *map(str, args)], capture_output=True, text=True, encoding="utf-8", check=True)
    return json.loads(out.stdout)


def test_every_quality_check_passes(con):
    assert [r["name"] for r in run_checks(con) if not r["ok"]] == []


def test_site_numbers_match_the_warehouse(con):
    """For every metric, period and split: the number on the page equals its own SQL in the warehouse."""
    cases = node("""
        require(process.argv[1] + '/data.js'); const C = require(process.argv[1] + '/core.js'), out = [];
        for (const m of Object.keys(C.METRICS)) for (const p of Object.values(C.PERIODS)) {
          out.push({ sql: C.sql(m, p), value: C.value(m, p) });
          const list = C.by(m, p); if (list.length) out.push({ sql: C.sql(m, { ...p, dim: list[0].name }), value: list[0].value });
        }
        console.log(JSON.stringify(out))""", (ROOT / "docs").as_posix())
    assert len(cases) > 500
    for case in cases:
        real = con.execute(case["sql"]).fetchone()[0]
        assert float(real or 0) == pytest.approx(case["value"] or 0, rel=1e-6, abs=1e-6), case["sql"]


@pytest.mark.parametrize("question, metric, dim", [
    ("Which channel brought the most wins last month?", "wins", None),
    ("Who has the best win rate this year?", "repwin", None),
    ("ROAS for paid search in October", "roas", "Paid Search"),
    ("Downtime on the paint line in Q3", "down", "Paint"),
])
def test_demo_assistant_understands(question, metric, dim):
    a = node("require(process.argv[1] + '/data.js'); console.log(JSON.stringify(require(process.argv[1] + '/core.js').ask(process.argv[2])))",
             (ROOT / "docs").as_posix(), question)
    assert a["metric"] == metric and (dim is None or f"'{dim}'" in a["sql"])


@pytest.mark.parametrize("question", ["Why did revenue drop?", "What is the salary of June?", "ROAS for email", "Revenue in 2024", "hello"])
def test_demo_assistant_refuses(question):
    a = node("require(process.argv[1] + '/data.js'); console.log(JSON.stringify(require(process.argv[1] + '/core.js').ask(process.argv[2])))",
             (ROOT / "docs").as_posix(), question)
    assert a["refuse"] and "sql" not in a


@pytest.mark.parametrize("sql", [
    "drop table gold.marketing_daily", "select * from silver.leads", "select * from gold.sales_rep_daily join bronze.deals on true",
    "select 1; select 2", "select * from read_csv('requirements.txt')", "select * from 'requirements.txt'",
    "copy gold.marketing_daily to 'x.csv'", "set enable_external_access = true", "attach 'x.db'", "select * from duckdb_tables", "not sql",
    "select * from leads", "select * from dustmoor.silver.leads", 'select * from "silver"."leads"',
    "with leads as (select * from silver.leads) select * from leads", "select * from glob('*')",
    "select * from information_schema.tables", "select (select count(*) from silver.leads) from gold.marketing_daily",
])
def test_agent_sql_is_locked_down(con, sql):
    assert "error" in json.loads(run_sql(con, sql)), sql


def test_agent_sql_works(con):
    r = json.loads(run_sql(con, "with x as (select channel, sum(wins) w from gold.marketing_daily group by 1) select * from x order by w desc"))
    assert r["columns"] == ["channel", "w"] and len(r["rows"]) == 5
    assert json.loads(run_sql(con, "select * from gold.marketing_daily"))["truncated"]
    assert "gold.marketing_daily(date DATE" in schema(con)


def run_code_node(file, payload, memory=None):
    flow = json.loads((ROOT / "04-automations" / file).read_text(encoding="utf-8"))
    code = next(n for n in flow["nodes"] if n["type"].endswith(".code"))["parameters"]["jsCode"]
    return node("""const [code, input, memory] = process.argv.slice(1).map((x, i) => i ? JSON.parse(x) : x);
        const out = new Function('$input', '$getWorkflowStaticData', code)({ first: () => ({ json: input }) }, () => memory);
        console.log(JSON.stringify({ out: out[0].json, memory }))""", code, json.dumps(payload), json.dumps(memory or {}))


def test_ads_flow_drops_repeats_and_stops_on_bad_rows():
    row = {"date": "2026-12-30", "channel": "Paid Search", "campaign": "Brand", "impressions": 10, "clicks": 1, "spend": "5.5"}
    assert run_code_node("ads-to-warehouse.json", {"data": [row, row]})["out"] == {"rows": [{**row, "spend": 5.5}], "rejected": 0, "ok": True}
    assert not run_code_node("ads-to-warehouse.json", {"data": [row, {**row, "spend": "abc"}]})["out"]["ok"]
    assert not run_code_node("ads-to-warehouse.json", {"data": []})["out"]["ok"]


def test_alert_flow_speaks_only_on_change():
    broken = {"checks": [{"name": "A", "layer": "gold", "severity": "critical", "bad_rows": 3, "ok": False}]}
    first = run_code_node("data-health-alert.json", broken)
    assert first["out"]["changed"] and "3 bad rows" in first["out"]["text"]
    assert not run_code_node("data-health-alert.json", broken, first["memory"])["out"]["changed"]
    fixed = {"checks": [{**broken["checks"][0], "ok": True}]}
    assert "Recovered: A" in run_code_node("data-health-alert.json", fixed, first["memory"])["out"]["text"]
    with pytest.raises(subprocess.CalledProcessError):
        run_code_node("data-health-alert.json", {"checks": []})


def test_kpi_flow_never_shows_zero_for_a_missing_base():
    day = {"leads": 10, "bookings": 4, "meetings_due": 0, "meetings_attended": 0, "wins": 1, "revenue": 5000, "spend": 900}
    text = run_code_node("daily-kpi-post.json", {"date": "2026-12-30", "day": day, "same_day_last_week": {**day, "leads": 8, "spend": 0}})["out"]["text"]
    assert "Show rate: n/a of 0 meetings" in text and "Leads: 10 (+25% vs last week)" in text


def test_flows_have_valid_links_and_no_credentials():
    for path in (ROOT / "04-automations").glob("*.json"):
        flow = json.loads(path.read_text(encoding="utf-8"))
        names = {n["name"] for n in flow["nodes"]}
        targets = {t["node"] for c in flow["connections"].values() for out in c["main"] for t in out}
        assert set(flow["connections"]) | targets == names, path.name
        assert not any("credentials" in n for n in flow["nodes"]), path.name


@pytest.mark.parametrize("portuguese, english", [
    ("Qual modelo vende mais este ano?", "Which model sells the most this year?"),
    ("Qual foi a taxa de presença no 3º trimestre?", "What was the show rate in Q3?"),
    ("Qual canal trouxe mais vendas no mês passado?", "Which channel brought the most wins last month?"),
    ("Quem tem a melhor taxa de fechamento este ano?", "Who has the best win rate this year?"),
    ("Qual linha tem a pior qualidade este ano?", "Which line has the worst quality this year?"),
    ("Quanto gastamos em anúncios em novembro?", "Ad spend in November"),
    ("Qual o salário da June?", "What is the salary of June?"),
])
def test_demo_assistant_understands_portuguese(portuguese, english):
    a, b = node("""const [dir, pt, en] = process.argv.slice(1); require(dir + '/data.js'); const core = require(dir + '/core.js');
        const code = require('fs').readFileSync(dir + '/pt.js', 'utf8'), words = code.slice(code.indexOf('const PT_WORDS'));
        const toEnglish = new Function("const LANG = 'pt';" + words + '; return toEnglish')();
        console.log(JSON.stringify([core.ask(toEnglish(pt)).text, core.ask(en).text]))""", ROOT / "docs", portuguese, english)
    assert a == b
