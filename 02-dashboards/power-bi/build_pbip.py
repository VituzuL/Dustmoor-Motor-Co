"""Writes the Power BI project: semantic model (TMDL), report (PBIR) and Deneb visuals, all as text files.
The definitions come from metrics.json and the charts from specs/, so the report and the website cannot disagree.
Run: python 02-dashboards/power-bi/build_pbip.py     Then open Dustmoor.pbip in Power BI Desktop and select Refresh."""
import base64
import hashlib
import json
import re
import shutil
import uuid
import zlib
from datetime import date, timedelta
from pathlib import Path

import duckdb
import vl_convert

HERE = Path(__file__).parent
ROOT = HERE.parent.parent
SPEC = json.loads((HERE.parent / "metrics.json").read_text(encoding="utf-8"))
METRICS, SOURCES = SPEC["metrics"], SPEC["sources"]
CHARTS = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in (HERE.parent / "specs").glob("*.json")}
DENEB = "deneb7E15AEF80B9E4D4F8E12924291ECE89A"
FACT = {"marketing": "Marketing", "reps": "Reps", "models": "Models", "factory": "Factory"}
FORMAT = {"pct": "0.0%", "money": r"\$#,0", "x": '0.0"x"', "int": "#,0", "min": "#,0"}
FONT, HEAD = "'Libre Franklin', 'Trebuchet MS', sans-serif", "Georgia, serif"


def serial(d):
    """Day number that DAX uses for a date, so INT(date) and this column agree."""
    return (d - date(1899, 12, 30)).days


# ---------------------------------------------------------------- model

def m_table(columns, rows):
    """Power Query code that carries its own rows, compressed. The file opens on any computer, with no path and no login."""
    raw = zlib.compressobj(9, zlib.DEFLATED, -15)
    packed = base64.b64encode(raw.compress(json.dumps(rows, default=float, separators=(",", ":")).encode()) + raw.flush()).decode()
    kinds = {"int64": "Int64.Type", "string": "type text", "double": "type number", "dateTime": "type date"}
    names = ", ".join(f'"{c}"' for c, _ in columns)
    types = ", ".join(f'{{"{c}", {kinds[t]}}}' for c, t in columns)
    return (f'let Rows = Json.Document(Binary.Decompress(Binary.FromText("{packed}", BinaryEncoding.Base64), Compression.Deflate)), '
            f'Table = Table.TransformColumnTypes(Table.FromRows(Rows, {{{names}}}), {{{types}}}, "en-US") in Table')


def tmdl_table(name, columns, rows, measures=(), hidden=(), sort=None):
    lines = [f"table '{name}'"]
    for measure, dax, fmt, folder in measures:
        lines += ["", f"\tmeasure '{measure}' = ```", *(f"\t\t\t{line}" for line in dax.strip().splitlines()), "\t\t\t```"]
        if fmt:
            lines.append(f"\t\tformatString: {fmt}")
        lines.append(f"\t\tdisplayFolder: {folder}")
    for column, kind in columns:
        lines += ["", f"\tcolumn '{column}'", f"\t\tdataType: {kind}"]
        if column in hidden:
            lines.append("\t\tisHidden")
        if kind == "dateTime":
            lines.append("\t\tformatString: mmm d, yyyy")
        lines += ["\t\tsummarizeBy: none", f"\t\tsourceColumn: {column}"]
        if sort and column in sort:
            lines.append(f"\t\tsortByColumn: '{sort[column]}'")
    lines += ["", f"\tpartition '{name}' = m", "\t\tmode: import", f"\t\tsource = {m_table(columns, rows)}", ""]
    return "\n".join(lines)


def base_measure(metric):
    """num and den of metrics.json become DAX: the same definition that the SQL and the website use."""
    table = FACT[metric["src"]]
    total = lambda expr: re.sub(r"\w+", lambda c: f"SUM('{table}'[{c[0]}])", expr)
    dax = f"DIVIDE({total(metric['num'])}, {total(metric['den'])})" if metric["den"] else total(metric["num"])
    if metric.get("only"):
        names = ", ".join(f'"{x}"' for x in metric["only"])
        dax = f"CALCULATE({dax}, KEEPFILTERS('{table}'[{SOURCES[metric['src']]['dim']}] IN {{{names}}}))"
    return dax


def as_text(value, kind):
    return f"""VAR v = {value}
VAR kind = {kind}
RETURN IF(ISBLANK(v), BLANK(), SWITCH(kind,
    "pct", FORMAT(v, "0.0%", "en-US"),
    "x", FORMAT(v, "0.0", "en-US") & "x",
    "min", IF(v >= 600, FORMAT(v / 60, "#,0", "en-US") & " h", FORMAT(v, "#,0", "en-US") & " min"),
    "money", IF(v >= 1000000, "$" & FORMAT(v / 1000000, "0.00", "en-US") & "M", IF(v >= 100000, "$" & FORMAT(v / 1000, "#,0", "en-US") & "K", "$" & FORMAT(v, "#,0", "en-US"))),
    FORMAT(v, "#,0", "en-US")))"""


def between(expr, a, b):
    return f"CALCULATE({expr}, REMOVEFILTERS('Date'), 'Date'[Day no] >= {a} && 'Date'[Day no] <= {b})"


def measures(first, last):
    """Few generic measures. They read which metric the visual asks for, so 27 metrics do not become 270 measures."""
    A, D = "Answers", "Definitions"
    day = lambda n: f'FORMAT({n}, "mmm d, yyyy", "en-US")'
    span = lambda a, b: f'IF({a} = {b}, {day(a)}, {day(a)} & " to " & {day(b)})'
    picked = lambda m: f"CALCULATE([{m}], TREATAS(VALUES('Pick'[Pick key]), 'Metric'[Key]))"
    out = [(f"base {k}", base_measure(m), FORMAT[m["fmt"]], D) for k, m in METRICS.items()]
    out += [("Raw", "SWITCH(SELECTEDVALUE('Metric'[Key]),\n" + ",\n".join(f'    "{k}", [base {k}]' for k in METRICS) + ")", None, D),
            ("Start", f"IF(SELECTEDVALUE('Period'[Period]) = \"Custom dates\", INT(MIN('Custom dates'[Day])), SELECTEDVALUE('Period'[From day], {last - 89}))", "0", A),
            ("End", f"IF(SELECTEDVALUE('Period'[Period]) = \"Custom dates\", INT(MAX('Custom dates'[Day])), SELECTEDVALUE('Period'[To day], {last}))", "0", A)]
    now = "VAR s = [Start]\nVAR e = [End]\n"
    # A click on a chart keeps its filter. The two dates replace any other date filter.
    out += [("Value", now + "RETURN " + between("[Raw]", "s", "e"), None, A),
            ("Previous", now + "VAR n = e - s + 1\nRETURN IF(s - n >= " + str(first) + ", " + between("[Raw]", "s - n", "s - 1") + ")", None, A),
            ("Kind", "IF(ISBLANK([Value]), BLANK(), SELECTEDVALUE('Metric'[Format]))", None, A),
            ("Text", as_text("[Value]", "SELECTEDVALUE('Metric'[Format])"), None, A),
            ("Before", as_text("[Previous]", "SELECTEDVALUE('Metric'[Format])"), None, A),
            ("Sort", "SELECTEDVALUE('Metric'[Order])", "0", A),
            ("Top of scale", "IF(SELECTEDVALUE('Metric'[Key]) IN {\"winrate\", \"repwin\", \"bookrate\"}, 0.5, 1)", "0.0", A),
            ("Move", "VAR a = [Value]\nVAR b = [Previous]\nVAR points = SELECTEDVALUE('Metric'[Format]) = \"pct\"\nVAR d = IF(points, 100 * (a - b), 100 * DIVIDE(a - b, b))\n"
                     "RETURN IF(ISBLANK(a) || ISBLANK(b), BLANK(), IF(ABS(d) < IF(points, 0.05, 0.5), 0, d))", "0.0", A),
            ("Change", "VAR d = [Move]\nVAR points = SELECTEDVALUE('Metric'[Format]) = \"pct\"\n"
                       "RETURN IF(ISBLANK(d), \"No earlier period\", IF(d = 0, \"No change\", IF(d > 0, UNICHAR(9650), UNICHAR(9660)) & \" \" & FORMAT(ABS(d), IF(points, \"0.0\", \"0\"), \"en-US\") & IF(points, \" pts\", \"%\")))", None, A),
            ("Tone", "VAR d = [Move]\nRETURN IF(d = 0, 0, SIGN(d * SELECTEDVALUE('Metric'[Up])))", "0", A),  # SIGN gives -1 for a negative zero
            ("Step order", "SWITCH(SELECTEDVALUE('Metric'[Key]), \"leads\", 0, \"bookings\", 1, \"attended\", 2, \"wins\", 3)", "0", A),
            ("Showing", now + "RETURN " + span("s", "e") + "".join(
                f"\n    & IF(ISFILTERED({c}), \"  |  \" & CONCATENATEX(VALUES({c}), {c}, \" + \"), \"\")"
                for c in ("'Marketing'[channel]", "'Reps'[owner]", "'Line'[Line]", "'Models'[model]")), None, A)]
    out += [("Pick " + m.lower(), picked(m), None, "Picked metric") for m in ("Value", "Previous", "Text", "Before")]
    out += [("Pick rank", "IF(ISBLANK([Pick value]), BLANK(), -[Pick value])", None, "Picked metric"),
            ("Pick title", "CALCULATE(SELECTEDVALUE('Metric'[Label]), TREATAS(VALUES('Pick'[Pick key]), 'Metric'[Key]))", None, "Picked metric")]
    # Trend. Each point sits on the last day of its bucket: days up to 31 days, weeks up to 26 weeks, then months.
    out += [("Point start", now + """VAR d = MAX('Date'[Day no])
VAR n = e - s + 1
VAR monthly = MAX(INT(EOMONTH(d, -1)) + 1, s)
RETURN IF(HASONEVALUE('Date'[Day no]) && d >= s && d <= e,
    IF(n <= 31, d, IF(n <= 184, IF(MOD(e - d, 7) = 0, MAX(d - 6, s)), IF(d = e || d = INT(EOMONTH(d, 0)), monthly))))""", "0", "Trend"),
            ("Point date", "VAR a = [Point start]\nRETURN IF(ISBLANK(a), BLANK(), DATE(1899, 12, 30) + a)", "mmm d, yyyy", "Trend"),
            ("Point value", "VAR a = [Point start]\nVAR d = MAX('Date'[Day no])\nRETURN IF(ISBLANK(a), BLANK(), " + between(picked("Raw"), "a", "d") + ")", None, "Trend"),
            ("Point previous", now + f"VAR n = e - s + 1\nVAR a = [Point start]\nVAR d = MAX('Date'[Day no])\nRETURN IF(ISBLANK(a) || s - n < {first}, BLANK(), " + between(picked("Raw"), "a - n", "d - n") + ")", None, "Trend"),
            ("Point kind", "IF(ISBLANK([Point start]), BLANK(), CALCULATE(SELECTEDVALUE('Metric'[Format]), TREATAS(VALUES('Pick'[Pick key]), 'Metric'[Key])))", None, "Trend"),
            ("Point period", "VAR a = [Point start]\nVAR d = MAX('Date'[Day no])\nRETURN IF(ISBLANK(a), BLANK(), " + span("a", "d") + ")", None, "Trend"),
            ("Point text", as_text("[Point value]", "[Point kind]"), None, "Trend"), ("Point before", as_text("[Point previous]", "[Point kind]"), None, "Trend"),
            ("Point mark", f"VAR a = [Point start]\nVAR d = MAX('Date'[Day no])\nVAR k = SELECTEDVALUE('Pick'[Pick key])\nRETURN IF(NOT ISBLANK(a) && k IN {{\"show\", \"repshow\"}} && a <= {serial(date(2026, 3, 1))} && d >= {serial(date(2026, 3, 1))}, \"Visit reminders start\")", None, "Trend")]
    out += [("Day bookings", "VAR e = [End]\nVAR d = MAX('Date'[Day no])\nRETURN IF(HASONEVALUE('Date'[Day no]) && d <= e && d > e - 364, [base bookings] + 0)", "#,0", "Calendar"),
            ("Day text", 'IF(ISBLANK([Day bookings]), BLANK(), FORMAT([Day bookings], "#,0", "en-US"))', None, "Calendar")]
    stop = "SUM('Downtime'[minutes])"
    out += [("Stop minutes", now + "RETURN " + between(stop, "s", "e"), "#,0", "Factory"),
            ("Stop minutes before", now + f"VAR n = e - s + 1\nRETURN IF(s - n >= {first}, " + between(stop, "s - n", "s - 1") + ")", "#,0", "Factory"),
            ("Stop text", as_text("[Stop minutes]", '"min"'), None, "Factory"), ("Stop before", as_text("[Stop minutes before]", '"min"'), None, "Factory"),
            ("Stop rank", "IF(ISBLANK([Stop minutes]), BLANK(), -[Stop minutes])", None, "Factory")]
    out += [(f"{k} in period", f"CALCULATE([Value], REMOVEFILTERS('Metric'), 'Metric'[Key] = \"{k}\")", FORMAT[m["fmt"]], "For tables") for k, m in METRICS.items()]
    parts = "VAR a = [avail in period]\nVAR p = [perf in period]\nVAR o = [oee in period]\n"
    out += [("Loss from", parts + "RETURN SWITCH(SELECTEDVALUE('Step'[Step no]), 0, 0, 1, a, 2, a * p, 3, o, 4, 0)", "0.0%", "Factory"),
            ("Loss to", parts + "RETURN SWITCH(SELECTEDVALUE('Step'[Step no]), 0, 1, 1, 1, 2, a, 3, a * p, 4, o)", "0.0%", "Factory"),
            ("Loss text", 'FORMAT([Loss to] - [Loss from], "0.0%", "en-US")', None, "Factory")]
    return out


def periods(end):
    first = lambda y, m: date(y + (m - 1) // 12, (m - 1) % 12 + 1, 1)
    y, m, quarter, day = end.year, end.month, (end.month - 1) // 3 * 3 + 1, timedelta(1)
    monday = end - timedelta(end.weekday())
    back = lambda n: (end - timedelta(n - 1), end)
    return {"Today": back(1), "Yesterday": (end - day, end - day), "This week": (monday, end), "Last week": (monday - 7 * day, monday - day),
            "Last 7 days": back(7), "Last 14 days": back(14), "Last 15 days": back(15), "Last 30 days": back(30), "Last 90 days": back(90),
            "This month": (first(y, m), end), "Last month": (first(y, m - 1), first(y, m) - day),
            "This quarter": (first(y, quarter), end), "Last quarter": (first(y, quarter - 3), first(y, quarter) - day),
            "This year": (first(y, 1), end), "Last 12 months": (first(y, m - 11), end)}


def write_model(folder, picks):
    con = duckdb.connect(str(ROOT / "01-data-platform/dustmoor.duckdb"), read_only=True)
    start, end = con.execute("select min(date), max(date) from gold.marketing_daily").fetchone()
    number = "datediff('day', date '1899-12-30', date)"
    q = lambda sql: [list(r) for r in con.execute(sql).fetchall()]
    fact = lambda name, dims, cols: ([("day", "int64")] + [(d, "string") for d in dims] + [(c, "double") for c in cols],
                                     q(f"select {number}, {', '.join(dims)}, {', '.join(f'sum({c})::double' for c in cols)} from gold.{name} group by all order by all"))
    days = [start + timedelta(i) for i in range((end - start).days + 1)]
    span = periods(end) | {"All time": (start, end), "Custom dates": (start, end)}
    direction = {1: "Higher is better", -1: "Lower is better"}
    side = lambda x: (f"({x})" if " - " in x else x).replace("_", " ")
    readable = lambda m: f"{side(m['num'])} / {side(m['den'])}" if m["den"] else side(m["num"])
    tables = {
        "Date": ([("Day no", "int64"), ("Date", "dateTime")], [[serial(d), d.isoformat()] for d in days]),
        "Custom dates": ([("Day", "dateTime")], [[d.isoformat()] for d in days]),
        "Period": ([("Period", "string"), ("Period no", "int64"), ("From day", "int64"), ("To day", "int64")], [[p, i, serial(max(a, start)), serial(b)] for i, (p, (a, b)) in enumerate(span.items())]),
        "Metric": ([(c, "string") for c in ("Key", "Label", "Format", "What it means", "Formula", "Good direction", "Source table")] + [("Up", "int64"), ("Order", "int64")],
                   [[k, m["label"], m["fmt"], m["what"], readable(m), direction[m["up"]], SOURCES[m["src"]]["table"], m["up"], i] for i, (k, m) in enumerate(METRICS.items())]),
        "Pick": ([("Pick key", "string"), ("Metric", "string"), ("Pick no", "int64")], [[k, METRICS[k]["label"], i] for i, k in enumerate(METRICS) if k in picks]),
        "Line": ([("Line", "string"), ("Line no", "int64")], [[x, i] for i, x in enumerate(["Frame", "Engine", "Paint", "Assembly"])]),
        "Step": ([("Step", "string"), ("Step no", "int64"), ("Type", "string")], [[s, i, t] for i, (s, t) in enumerate([("Planned time", "time"), ("Stops", "loss"), ("Slow running", "loss"), ("Defects", "loss"), ("Good motorcycles", "good")])]),
        "Marketing": fact("marketing_daily", ["channel"], SOURCES["marketing"]["cols"]),
        "Reps": fact("sales_rep_daily", ["owner"], SOURCES["reps"]["cols"]),
        "Models": fact("model_daily", ["model", "buyer"], SOURCES["models"]["cols"]),
        "Factory": fact("factory_daily", ["line"], SOURCES["factory"]["cols"]),
        "Downtime": fact("downtime_daily", ["line", "reason"], ["minutes"]),
    }
    sort = {"Period": {"Period": "Period no"}, "Line": {"Line": "Line no"}, "Step": {"Step": "Step no"}}
    for name, (columns, rows) in tables.items():
        hidden = [c for c, t in columns if c in ("day", "Day no", "Period no", "From day", "To day", "Pick no", "Pick key", "Line no", "Step no", "Up", "Order") or t == "double"]
        text = tmdl_table(name, columns, rows, measures(serial(start), serial(end)) if name == "Metric" else (), hidden, sort.get(name))
        put(folder / f"definition/tables/{name}.tmdl", text)
    links = [(t, "day", "Date", "'Day no'") for t in ("Marketing", "Reps", "Models", "Factory", "Downtime")] + [(t, "line", "Line", "Line") for t in ("Factory", "Downtime")]
    put(folder / "definition/relationships.tmdl", "\n".join(f"relationship {uid(a + b)}\n\tfromColumn: {a}.{c}\n\ttoColumn: {b}.{d}\n" for a, c, b, d in links))
    put(folder / "definition/database.tmdl", "database\n\tcompatibilityLevel: 1601\n\tcompatibilityMode: powerBI\n\tlanguage: 1033\n")
    put(folder / "definition/model.tmdl", "model Model\n\tculture: en-US\n\tdefaultPowerBIDataSourceVersion: powerBI_V3\n\tsourceQueryCulture: en-US\n\n"
        "annotation __PBI_TimeIntelligenceEnabled = 0\n\n" + "".join(f"ref table '{t}'\n" for t in tables))
    put(folder / "definition.pbism", {"version": "4.2", "settings": {}})
    return start, end


# ---------------------------------------------------------------- report

def put(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content if isinstance(content, str) else json.dumps(content, indent=2, ensure_ascii=False), encoding="utf-8", newline="\n")


def uid(text):
    return str(uuid.uuid5(uuid.NAMESPACE_URL, "dustmoor/" + text))


def lit(v):
    value = str(v).lower() if isinstance(v, bool) else f"{v}D" if isinstance(v, (int, float)) else "'" + v.replace("'", "''") + "'"
    return {"expr": {"Literal": {"Value": value}}}


def color(c):
    return {"solid": {"color": lit(c)}}


def props(selector=None, **values):
    return {"properties": {k: v if isinstance(v, dict) else lit(v) for k, v in values.items()}} | ({"selector": {"id": selector}} if selector else {})


def field(table, name, measure=False, source="Entity"):
    return {"Measure" if measure else "Column": {"Expression": {"SourceRef": {source: table if source == "Entity" else "x"}}, "Property": name}}


def show(ref, label=None):
    """'Table[column]' or '[measure]' as a projection. `label` is the field name that the chart spec reads."""
    table, name = re.fullmatch(r"(.*)\[(.+)\]", ref).groups()
    return {"field": field(table or "Metric", name, not table), "queryRef": f"{table or 'Metric'}.{name}", "nativeQueryRef": name} | ({"displayName": label} if label else {})


def only(name, table, column, values, how="User"):
    """A filter that keeps some values of one column."""
    where = [{"Condition": {"In": {"Expressions": [field(table, column, source="Source")], "Values": [[lit(v)["expr"]] for v in values]}}}]
    return {"name": "f" + hashlib.md5(name.encode()).hexdigest()[:19], "field": field(table, column), "type": "Categorical",
            "filter": {"Version": 2, "From": [{"Name": "x", "Entity": table, "Type": 0}], "Where": where}, "howCreated": how}


class Page:
    def __init__(self, key, name):
        self.key, self.name, self.visuals, self.cards, self.filters = key, name, [], [], []

    def add(self, kind, box, title=None, note=None, alt=None, query=None, objects=None, look=None, filters=None, extra=None):
        x, y, w, h = box
        name = f"{self.key}{len(self.visuals):02d}"
        chrome = {"title": [props(show=bool(title), **({"text": title, "fontFamily": HEAD, "fontSize": 13, "bold": True, "fontColor": color("#ece3d1"), "titleWrap": True} if title else {}))],
                  "subTitle": [props(show=bool(note), **({"text": note, "fontFamily": FONT, "fontSize": 10, "fontColor": color("#c0b49d"), "titleWrap": True} if note else {}))],
                  "background": [props(show=False)], "border": [props(show=False)], "dropShadow": [props(show=False)], "visualHeader": [props(show=kind in (DENEB, "tableEx"))],
                  "padding": [props(top=0, bottom=0, left=0, right=0)], "general": [props(altText=alt or title or name)]} | (look or {})
        visual = {"visualType": kind, **({"query": {"queryState": {role: {"projections": p} for role, p in query.items()}}} if query else {}),
                  "objects": objects or {}, "visualContainerObjects": chrome, "drillFilterOtherVisuals": True, **(extra or {})}
        order = len(self.visuals) * 1000
        self.visuals.append({"$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/visualContainer/2.9.0/schema.json", "name": name,
                             "position": {"x": x, "y": y, "z": order, "width": w, "height": h, "tabOrder": order}, "visual": visual, **({"filterConfig": {"filters": filters}} if filters else {})})
        return name

    def card(self, box):
        self.cards.append(box)
        x, y, w, h = box
        return x + 18, y + 14, w - 36, h - 24

    def deneb(self, box, chart, fields, click=False, **kw):
        spec = CHARTS[chart]
        objects = {"vega": [props(jsonSpec=json.dumps(spec, separators=(",", ":")), jsonConfig=json.dumps(CHARTS["config"], separators=(",", ":")),
                                  provider="vegaLite" if "vega-lite" in spec["$schema"] else "vega", renderMode="svg", enableTooltips=True, enableContextMenu=True, enableSelection=click)]}
        return self.add(DENEB, box, query={"dataset": [show(ref, label) for label, ref in fields.items()]}, objects=objects, **kw)


GENERIC = {"Label": "Metric[Label]", "Value": "[Value]", "Previous": "[Previous]", "Max": "[Top of scale]", "Text": "[Text]", "Change": "[Change]", "Tone": "[Tone]", "Order": "[Sort]"}
HINT = "Select a bar to filter the page. The light tick is the period before."
PAGES = [
    dict(key="overview", name="Overview", title="How is Dustmoor running?", dials=["show", "winrate", "oee"], kpis=["revenue", "sold", "wins", "spend"], picks=["revenue", "wins", "leads", "bookings", "show", "winrate", "spend"], dim=("Marketing[channel]", "channel")),
    dict(key="marketing", name="Marketing", title="Which channels bring buyers?", dials=["bookrate", "show"], kpis=["spend", "leads", "bookings", "wins", "cpl", "cpb", "cac", "roas"], picks=["leads", "bookings", "wins", "spend", "cpl", "cpb", "cac", "roas"], dim=("Marketing[channel]", "channel")),
    dict(key="sales", name="Sales", title="Do shop visits become orders?", dials=["repshow", "repwin"], kpis=["repmeet", "repwins", "reprev"], picks=["repwin", "repshow", "repmeet", "repwins", "reprev"], dim=("Reps[owner]", "sales rep")),
    dict(key="factory", name="Factory", title="Where does the shop lose time?", dials=["oee", "avail", "perf", "quality"], kpis=["bikes", "down"], picks=["oee", "avail", "perf", "quality", "down"], dim=("Line[Line]", "line")),
    dict(key="guide", name="Metric guide", title="What does each number mean?", dials=[], kpis=[], picks=[], dim=None),
]


def slicer(page, box, table, column, mode, chosen=None, sync=None, alt=""):
    objects = {"data": [props(mode=mode)], "header": [props(show=False)], "selection": [props(strictSingleSelect=mode == "Dropdown")],
               "items": [props(fontColor=color("#ece3d1"), background=color("#292622"), textSize=12, fontFamily=FONT)], "date": [props(fontColor=color("#ece3d1"), background=color("#292622"), textSize=11, fontFamily=FONT)],
               "slider": [props(show=False)]}
    if chosen:
        objects["general"] = [{"properties": {"filter": {"filter": only("s", table, column, [chosen])["filter"]}}}]
    page.add("slicer", box, alt=alt, query={"Values": [show(f"{table}[{column}]")]}, objects=objects,
             look={"padding": [props(top=4, bottom=4, left=4, right=4)]},
             extra={"syncGroup": {"groupName": sync, "fieldChanges": True, "filterChanges": True}} if sync else None)


def text(page, box, words, size, head=False, tone="#ece3d1"):
    run = {"value": words, "textStyle": {"fontFamily": HEAD if head else FONT, "fontSize": f"{size}pt", "color": tone, **({"fontWeight": "bold"} if head else {})}}
    page.add("textbox", box, alt=words, objects={"general": [{"properties": {"paragraphs": [{"textRuns": [run]}]}}]})


def table(page, box, title, note, first, metrics):
    size = lambda **k: props(fontFamily=FONT, fontSize=11, **k)
    page.add("tableEx", box, title=title, note=note, query={"Values": [show(first[0], first[1])] + [show(f"[{k} in period]", METRICS[k]["label"]) for k in metrics]},
             objects={"columnHeaders": [size(columnAdjustment="growToFit", autoSizeColumnWidth=True, fontColor=color("#c0b49d"), backColor=color("#292622"), bold=True)],
                      "values": [size(fontColorPrimary=color("#ece3d1"), fontColorSecondary=color("#ece3d1"), backColorPrimary=color("#292622"), backColorSecondary=color("#302c27"))],
                      "total": [props(totals=False)], "grid": [props(gridVertical=False, gridHorizontal=True, gridHorizontalColor=color("#474036"), rowPadding=5)],
                      "columnFormatting": [props(alignment="Right", styleHeader=True, styleValues=False) | {"selector": {"metadata": f"Metric.{k} in period"}} for k in metrics]})


def draw(p):
    page = Page(p["key"], p["name"])
    # Top band: name, pages, and the filters that every page shares.
    for i, other in enumerate(PAGES):
        here = other is p
        page.add("actionButton", (890 + i * 200, 24, 190, 44), alt=f"Go to {other['name']}",
                 objects={"icon": [props(shapeType="blank", selector="default"), props(show=False)], "outline": [props(show=False)],
                          "fill": [props(show=here), props("default", fillColor=color("#2f6bff"), transparency=0), props("hover", fillColor=color("#474036"), transparency=0)],
                          "text": [props(show=True), props("default", text=other["name"], fontColor=color("#ffffff" if here else "#d8cbb3"), fontSize=13, fontFamily=FONT, bold=here, horizontalAlignment="center", verticalAlignment="middle")]},
                 look={"visualLink": [props(show=not here, type="PageNavigation", navigationSection=other["key"], tooltip=f"Go to {other['name']}")]})
    text(page, (40, 112, 900, 46), p["title"], 22, head=True)
    if p["key"] == "guide":
        text(page, (40, 156, 1200, 30), "One definition per metric. This report, the website, Gasket, the API and the tests all read the same file.", 12, tone="#c0b49d")
        x, y, w, h = page.card((40, 204, 1840, 852))
        page.add("tableEx", (x, y, w, h), alt="Every metric, its meaning and its formula", query={"Values": [show(f"Metric[{c}]", l) for c, l in [("Label", "Metric"), ("What it means", None), ("Formula", None), ("Good direction", None), ("Source table", None)]]},
                 objects={"columnHeaders": [props(columnAdjustment="growToFit", autoSizeColumnWidth=True, fontFamily=FONT, fontSize=12, fontColor=color("#c0b49d"), backColor=color("#292622"), bold=True)],
                          "values": [props(fontFamily=FONT, fontSize=11, fontColorPrimary=color("#ece3d1"), fontColorSecondary=color("#ece3d1"), backColorPrimary=color("#292622"), backColorSecondary=color("#302c27"))],
                          "total": [props(totals=False)], "grid": [props(gridVertical=False, gridHorizontal=True, gridHorizontalColor=color("#474036"), rowPadding=4)]})
        return page
    page.add("cardVisual", (40, 154, 1100, 38), alt="Dates and filters in use", query={"Data": [show("[Showing]")]},
             objects={"value": [props("default", fontSize=12, fontFamily=FONT, bold=False, fontColor=color("#c0b49d"), horizontalAlignment="left")], "label": [props("default", show=False)],
                      "layout": [props(paddingUniform=0)], "padding": [props("default", paddingUniform=0)], "outline": [props("default", show=False)], "fillCustom": [props("default", show=False)], "accentBar": [props("default", show=False)]})
    text(page, (1178, 106, 240, 24), "Period", 10, tone="#c0b49d")
    text(page, (1444, 106, 436, 24), "Dates, when the period is Custom dates", 10, tone="#c0b49d")
    slicer(page, (1170, 130, 250, 56), "Period", "Period", "Dropdown", "Last 90 days", "period", "Period")
    slicer(page, (1436, 130, 444, 56), "Custom dates", "Day", "Between", None, "dates", "Start and end. They work when the period is Custom dates")
    page.filters = [only(p["key"] + "pick", "Pick", "Pick key", p["picks"])]

    keys = lambda name, which: [only(p["key"] + name, "Metric", "Key", which)]
    wide = 236 * len(p["dials"]) + 36
    x, y, w, h = page.card((40, 204, wide, 254))
    for i, k in enumerate(p["dials"]):
        page.deneb((x + i * 236, y, 236, h), "gauge", {n: r for n, r in GENERIC.items() if n != "Order"}, filters=keys("dial" + k, [k]), alt=f"{METRICS[k]['label']}. {METRICS[k]['what']}")
    x, y, w, h = page.card((56 + wide, 204, 1824 - wide, 254))
    page.deneb((x, y, w, h), "counters", {n: GENERIC[n] for n in ("Label", "Text", "Change", "Tone", "Order")}, filters=keys("counters", p["kpis"]), alt="Main numbers and their change from the period before")

    x, y, w, h = page.card((40, 474, 1180, 304))
    page.deneb((x, y, w, h), "trend", {"Day": "Date[Date]", "Date": "[Point date]", "Period": "[Point period]", "Value": "[Point value]", "Previous": "[Point previous]", "Text": "[Point text]", "Before": "[Point before]", "Kind": "[Point kind]", "Mark": "[Point mark]"},
               title="The metric over time", note="Solid line: this period. Dashed line: the period before." + (" Recent meetings can still close." if p["key"] == "sales" else ""))
    slicer(page, (x + w - 250, y, 250, 48), "Pick", "Metric", "Dropdown", METRICS[p["picks"][0]]["label"], None, "Metric for the two charts of this row")
    x, y, w, h = page.card((1236, 474, 644, 304))
    page.deneb((x, y, w, h), "bars", {"Name": p["dim"][0], "Order": "[Pick rank]", "Value": "[Pick value]", "Previous": "[Pick previous]", "Text": "[Pick text]", "Before": "[Pick before]"},
               click=True, title=f"The same metric by {p['dim'][1]}", note=HINT)

    low = lambda x, w: page.card((x, 794, w, 262))
    if p["key"] == "overview":
        page.deneb(low(40, 600), "stack", {"Name": "Models[model]", "Group": "Models[buyer]", "Value": "[sold in period]"}, click=True, title="Which model sells, and to whom", note="Motorcycles sold.")
        page.deneb(low(656, 1224), "calendar", {"Date": "Date[Date]", "Value": "[Day bookings]", "Text": "[Day text]"}, title="When people book a visit", note="Bookings per day, for up to 52 weeks. A lighter square means more bookings.")
    if p["key"] == "marketing":
        page.deneb(low(40, 600), "bars", {"Name": "Metric[Label]", "Order": "[Step order]", "Value": "[Value]", "Previous": "[Previous]", "Text": "[Text]", "Before": "[Before]"},
                   filters=[only("funnel", "Metric", "Key", ["leads", "bookings", "attended", "wins"])], title="From lead to win", note="Each step counts on its own day.")
        table(page, low(656, 1224), "Channels in numbers", "Cost metrics exist only for paid channels.", ("Marketing[channel]", "Channel"), ["spend", "leads", "bookings", "show", "wins", "revenue", "cpb", "cac", "roas"])
    if p["key"] == "sales":
        table(page, low(40, 1840), "Sales reps in numbers", "A win counts on the day of its meeting, so each rate compares the same meetings.", ("Reps[owner]", "Sales rep"), ["repmeet", "repshow", "repwins", "repwin", "reprev"])
    if p["key"] == "factory":
        page.deneb(low(40, 600), "losses", {"Step": "Step[Step]", "Order": "Step[Step no]", "From": "[Loss from]", "To": "[Loss to]", "Text": "[Loss text]", "Type": "Step[Type]"}, title="Where planned time goes", note="Red: time lost. Green: what remains, the OEE.")
        page.deneb(low(656, 600), "bars", {"Name": "Downtime[reason]", "Order": "[Stop rank]", "Value": "[Stop minutes]", "Previous": "[Stop minutes before]", "Text": "[Stop text]", "Before": "[Stop before]"}, title="Why the lines stop", note="The light tick is the period before.")
        table(page, low(1272, 608), "Lines in numbers", None, ("Line[Line]", "Line"), ["oee", "avail", "perf", "quality"])
    return page


def background(cards):
    """The company look: charcoal into sand, a chain under the top band, and one plate for each card."""
    sprocket = "".join(f'<rect x="-3" y="-20" width="6" height="8" transform="rotate({i * 30})"/>' for i in range(12))
    links = "".join(f'<rect x="{x}" y="92" width="17" height="8" rx="4" fill="#7d7362"/><circle cx="{x + 4.5}" cy="96" r="1.8" fill="#1e1e1c"/><circle cx="{x + 12.5}" cy="96" r="1.8" fill="#1e1e1c"/><rect x="{x + 17}" y="94.5" width="19" height="3" fill="#b3a78f"/>' for x in range(0, 1920, 36))
    plates = "".join(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="3" fill="#292622" stroke="#474036"/>' for x, y, w, h in cards)
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"><defs><linearGradient id="g" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="#1e1e1c"/><stop offset=".5" stop-color="#2f2a25"/><stop offset="1" stop-color="#6b604f"/></linearGradient></defs>
<rect width="1920" height="1080" fill="url(#g)"/><rect width="1920" height="92" fill="#1e1e1c"/>{links}
<g transform="translate(62 46)" fill="#d8cbb3">{sprocket}<circle r="15"/><circle r="5" fill="#1e1e1c"/></g><text x="96" y="57" font-family="Georgia" font-weight="bold" font-size="30" fill="#d8cbb3">Dustmoor Motor Co.</text>{plates}</svg>'''
    return vl_convert.svg_to_png(svg, scale=1)


def check_charts():
    """Power BI does not check what is inside a Deneb visual, so the build does."""
    row = {"Label": "Test", "Value": 0.5, "Previous": 0.4, "Max": 1, "Text": "$1.23M", "Change": "No change", "Tone": 0, "Order": 0}
    for name, spec in CHARTS.items():
        if "vega-lite" in spec.get("$schema", ""):
            vl_convert.vegalite_to_vega(spec, vl_version="5.21")
        elif "vega/" in spec.get("$schema", ""):
            sized = json.loads(json.dumps(spec).replace('"init": "0"', '"init": "2"')) | {"width": 300, "height": 200}
            sized["data"][0]["values"] = [row]
            svg = vl_convert.vega_to_svg(sized)
            assert row["Label"] in svg and "NaN" not in svg, f"The chart '{name}' draws nothing."


def main():
    check_charts()
    for old in ("Dustmoor.Report", "Dustmoor.SemanticModel"):
        shutil.rmtree(HERE / old, ignore_errors=True)
    model, report = HERE / "Dustmoor.SemanticModel", HERE / "Dustmoor.Report"
    start, end = write_model(model, {k for p in PAGES for k in p["picks"]})
    pages = [draw(p) for p in PAGES]
    schema = "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/"
    images = []
    for page in pages:
        png = background(page.cards)
        file = f"{page.key}-{hashlib.md5(png).hexdigest()[:8]}.png"
        images.append(file)
        (report / "StaticResources/RegisteredResources").mkdir(parents=True, exist_ok=True)
        (report / "StaticResources/RegisteredResources" / file).write_bytes(png)
        url = {"expr": {"ResourcePackageItem": {"PackageName": "RegisteredResources", "PackageType": 1, "ItemName": file}}}
        put(report / f"definition/pages/{page.key}/page.json", {"$schema": schema + "page/2.1.0/schema.json", "name": page.key, "displayName": page.name, "displayOption": "FitToPage", "height": 1080, "width": 1920,
            "objects": {"background": [{"properties": {"image": {"image": {"name": lit(file), "url": url, "scaling": lit("Fit")}}, "transparency": lit(0)}}], "outspace": [props(color=color("#1e1e1c"), transparency=0)]},
            **({"filterConfig": {"filters": page.filters}} if page.filters else {})})
        for v in page.visuals:
            put(report / f"definition/pages/{page.key}/visuals/{v['name']}/visual.json", v)
    put(report / "definition/pages/pages.json", {"$schema": schema + "pagesMetadata/1.1.0/schema.json", "pageOrder": [p.key for p in pages], "activePageName": pages[0].key})
    put(report / "definition/version.json", {"$schema": schema + "versionMetadata/1.0.0/schema.json", "version": "2.0.0"})
    theme = {"name": "Dustmoor", "dataColors": ["#4a8fdc", "#c08a2e", "#9a6fd0", "#4fb36c", "#e5675d", "#a89c86"], "background": "#292622", "foreground": "#ece3d1", "tableAccent": "#4a8fdc", "good": "#5cc27a", "neutral": "#f0c04a", "bad": "#f0776d"}
    theme_file = f"Dustmoor-{hashlib.md5(json.dumps(theme).encode()).hexdigest()[:8]}.json"
    put(report / "StaticResources/RegisteredResources" / theme_file, theme | {"name": theme_file})
    put(report / "definition/report.json", {"$schema": schema + "report/3.3.0/schema.json",
        "themeCollection": {"customTheme": {"name": theme_file, "type": "RegisteredResources", "reportVersionAtImport": {"visual": "2.11.0", "report": "3.4.0", "page": "2.3.1"}}},
        "resourcePackages": [{"name": "RegisteredResources", "type": "RegisteredResources", "items": [{"name": theme_file, "path": theme_file, "type": "CustomTheme"}] + [{"name": f, "path": f, "type": "Image"} for f in images]}],
        "publicCustomVisuals": [DENEB], "objects": {"outspacePane": [props(visible=False, expanded=False)]}, "settings": {"useStylableVisualContainerHeader": True, "exportDataMode": "AllowSummarizedAndUnderlying", "defaultDrillFilterOtherVisuals": True, "defaultFilterActionIsDataFilter": True, "useEnhancedTooltips": True}})
    put(report / "definition.pbir", {"$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definitionProperties/2.0.0/schema.json", "version": "4.0", "datasetReference": {"byPath": {"path": "../Dustmoor.SemanticModel"}}})
    for folder, kind in ((report, "Report"), (model, "SemanticModel")):
        put(folder / ".platform", {"$schema": "https://developer.microsoft.com/json-schemas/fabric/gitIntegration/platformProperties/2.1.0/schema.json", "metadata": {"type": kind, "displayName": "Dustmoor"}, "config": {"version": "2.0", "logicalId": uid(kind)}})
    put(HERE / "Dustmoor.pbip", {"$schema": "https://developer.microsoft.com/json-schemas/fabric/pbip/pbipProperties/1.0.0/schema.json", "version": "1.0", "artifacts": [{"report": {"path": "Dustmoor.Report"}}], "settings": {"enableAutoRecovery": True}})
    print(f"{len(pages)} pages, {sum(len(p.visuals) for p in pages)} visuals, {len(measures(0, 1))} measures, {start} to {end}")


if __name__ == "__main__":
    main()
