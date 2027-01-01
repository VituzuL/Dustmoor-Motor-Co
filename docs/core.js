// Numbers for every page. No DOM here, so tests can run this file in Node and compare it with the warehouse.
const Core = (() => {
  const D = globalThis.DUSTMOOR;
  const DAY = 864e5, T0 = Date.parse(D.start), LAST = (Date.parse(D.end) - T0) / DAY;
  const iso = i => new Date(T0 + i * DAY).toISOString().slice(0, 10);
  const idx = s => Math.round((Date.parse(s) - T0) / DAY);
  const clamp = i => Math.max(0, Math.min(LAST, i));
  const PAID = ['Paid Social', 'Paid Search'];
  const CHANNELS = ['Paid Social', 'Paid Search', 'Email', 'Organic Search', 'Referral'];
  const LINES = ['Frame', 'Engine', 'Paint', 'Assembly'];
  const MODELS = ['Coalrunner', 'Nightjar', 'Long Mile'];
  const REPS = [...new Set(D.reps.map(r => r[1]))].sort();

  // One definition per metric: value = sum(num) / sum(den). `up` says if a rise is good (1) or bad (-1).
  // The definitions live in 02-dashboards/metrics.json. This page, Gasket and the REST API all read them.
  const { sources: SOURCES, metrics: METRICS } = D.metrics;
  const getters = {};
  for (const [src, s] of Object.entries(SOURCES)) for (const expr of new Set(Object.values(METRICS).filter(x => x.src === src).flatMap(x => [x.num, x.den]).filter(Boolean))) {
    const at = expr.split(' - ').map(c => s.cols.indexOf(c) + 2);
    getters[src + expr] = at.length === 2 ? r => r[at[0]] - r[at[1]] : r => r[at[0]];
  }
  // where = {a, b, dim}: day range (inclusive) and an optional channel, rep or line.
  function rows(metric, { a, b, dim }) {
    const { src, only } = METRICS[metric];
    return D[src].filter(r => r[0] >= a && r[0] <= b && (!dim || r[1] === dim) && (!only || only.includes(r[1])));
  }
  function ratio(metric, list) {
    const { src, num, den } = METRICS[metric];
    let n = 0, d = 0;
    for (const r of list) { n += getters[src + num](r); if (den) d += getters[src + den](r); }
    return den ? (d ? n / d : null) : n;
  }
  const value = (metric, where) => ratio(metric, rows(metric, where));
  function by(metric, where) {
    const groups = new Map();
    for (const r of rows(metric, where)) (groups.get(r[1]) ?? groups.set(r[1], []).get(r[1])).push(r);
    return [...groups].map(([name, list]) => ({ name, value: ratio(metric, list) })).filter(x => x.value !== null).sort((x, y) => y.value - x.value);
  }
  // Buckets: days up to 31 days, weeks up to 26 weeks, then months. Partial first and last buckets are flagged.
  function buckets({ a, b }) {
    const n = b - a + 1, out = [];
    if (n <= 31) for (let i = a; i <= b; i++) out.push({ a: i, b: i });
    else if (n <= 184) for (let e = b; e >= a; e -= 7) out.unshift({ a: Math.max(a, e - 6), b: e, partial: e - 6 < a });
    else for (let i = a; i <= b;) {
      const d = new Date(T0 + i * DAY), first = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1), next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
      const e = Math.round((next - T0) / DAY) - 1;
      out.push({ a: i, b: Math.min(e, b), partial: Math.round((first - T0) / DAY) < i || e > b, month: true });
      i = e + 1;
    }
    return out;
  }
  const trend = (metric, where) => buckets(where).map(k => ({ ...k, value: value(metric, { ...where, a: k.a, b: k.b }) }));

  const ymd = i => { const d = new Date(T0 + i * DAY); return [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), (d.getUTCDay() + 6) % 7]; };
  const month = (y, mo) => ({ a: clamp(Math.round((Date.UTC(y, mo, 1) - T0) / DAY)), b: clamp(Math.round((Date.UTC(y, mo + 1, 1) - T0) / DAY) - 1) });
  const [Y, M, , W] = ymd(LAST);
  const last = n => ({ a: clamp(LAST - n + 1), b: LAST });
  const PERIODS = {
    'Today': last(1), 'Yesterday': { a: LAST - 1, b: LAST - 1 }, 'This week': last(W + 1), 'Last week': { a: LAST - W - 7, b: LAST - W - 1 },
    'Last 7 days': last(7), 'Last 14 days': last(14), 'Last 15 days': last(15), 'Last 30 days': last(30), 'Last 60 days': last(60), 'Last 90 days': last(90), 'Last 180 days': last(180),
    'This month': month(Y, M), 'Last month': month(Y, M - 1),
    'This quarter': { a: month(Y, M - M % 3).a, b: LAST }, 'Last quarter': { a: month(Y, M - M % 3 - 3).a, b: month(Y, M - M % 3 - 1).b },
    'Last 6 months': { a: month(Y, M - 5).a, b: LAST }, 'This year': { a: month(Y, 0).a, b: LAST }, 'Last 12 months': { a: month(Y, M - 11).a, b: LAST }, 'All time': { a: 0, b: LAST },
  };
  const previous = ({ a, b }) => a - (b - a + 1) < 0 ? null : { a: a - (b - a + 1), b: a - 1 };

  const n0 = v => Math.round(v).toLocaleString('en-US');
  function fmt(v, kind) {
    if (v === null || v === undefined || Number.isNaN(v)) return 'n/a';
    if (kind === 'pct') return (100 * v).toFixed(1) + '%';
    if (kind === 'x') return v.toFixed(1) + 'x';
    if (kind === 'min') return v >= 600 ? n0(v / 60) + ' h' : n0(v) + ' min';
    if (kind === 'money') return Math.abs(v) >= 1e6 ? '$' + (v / 1e6).toFixed(2) + 'M' : Math.abs(v) >= 1e5 ? '$' + n0(v / 1e3) + 'K' : '$' + n0(v);
    return n0(v);
  }
  const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const date = i => { const [y, mo, d] = ymd(i); return `${MONTHS[mo]} ${d}, ${y}`; };
  const short = k => { const [y, mo, d] = ymd(k.a); return k.month ? `${MONTHS[mo]} ${String(y).slice(2)}` : `${MONTHS[mo]} ${d}`; };
  const range = ({ a, b }) => a === b ? date(a) : `${date(a)} to ${date(b)}`;

  function sql(metric, where, group) {
    const { src, num, den, only } = METRICS[metric], s = SOURCES[src];
    const val = den ? `sum(${num}) / nullif(sum(${den}), 0)` : `sum(${num})`;
    const cond = [`date between '${iso(where.a)}' and '${iso(where.b)}'`];
    if (where.dim) cond.push(`${s.dim} = '${where.dim}'`);
    if (only) cond.push(`${s.dim} in (${only.map(x => `'${x}'`).join(', ')})`);
    return `select ${group ? s.dim + ', ' : ''}${val} as value\nfrom ${s.table}\nwhere ${cond.join('\n  and ')}` + (group ? `\ngroup by ${s.dim}\norder by value desc` : '');
  }

  // Gasket, demo version: rules, not a language model. It keeps the last question, so "and in October?" works.
  const WORDS = [
    ['sold', /(motorcycles?|bikes?|units?|models?) (\w+ )?(sold|sells?)|sold|sells?\b|which model/], ['roas', /\broas\b|return on ad/], ['cpl', /cost per lead|\bcpl\b/], ['cpb', /cost per booking|\bcpb\b/],
    ['cac', /cost per win|\bcac\b|acquisition cost|cost per customer/], ['spend', /spen[dt]|ad cost|budget/],
    ['show', /show[- ]?(up )?rate|show(ed|ing)? up|attendance|no[- ]?show/], ['bookrate', /booking rate/], ['winrate', /win rate|close rate|closing rate|conversion/],
    ['deal', /average deal|deal size|ticket/], ['revenue', /revenue|sales\b|money/], ['wins', /\bwins?\b|\bwon\b|deals|customers/],
    ['bookings', /booking|booked/], ['leads', /\bleads?\b/], ['attended', /meetings?/],
    ['oee', /\boee\b|efficien/], ['avail', /availab/], ['perf', /performance|speed/], ['quality', /quality|defect|scrap/],
    ['down', /downtime|stopp|stops/], ['bikes', /bikes?\b|motorcycles?|built|produc|units/],
  ];
  const TO_REP = { show: 'repshow', winrate: 'repwin', wins: 'repwins', revenue: 'reprev', attended: 'repmeet' };
  const FULL = 'january february march april may june july august september october november december'.split(' ');
  function findPeriod(q) {
    for (const name of Object.keys(PERIODS)) if (q.includes(name.toLowerCase())) return { name, ...PERIODS[name] };
    let x = q.match(/last (\d{1,3}) days/); if (x && +x[1]) return { name: `Last ${x[1]} days`, ...last(+x[1]) };
    const y = (q.match(/\b(20\d\d)\b/) || [])[1];
    x = q.match(/\bq([1-4])\b/); if (x) { const yr = +(y ?? Y), s = 3 * (x[1] - 1); return inside(`Q${x[1]} ${yr}`, month0(yr, s), month0(yr, s + 3) - 1); }
    const mo = FULL.findIndex((f, i) => new RegExp(`\\b(${f}|${MONTHS[i].toLowerCase()})\\b`).test(f === 'may' ? q.replace(/^may i/, '') : q));
    if (mo >= 0) { const yr = +(y ?? Y); return inside(`${MONTHS[mo]} ${yr}`, month0(yr, mo), month0(yr, mo + 1) - 1); }
    if (y) return inside(y, month0(+y, 0), month0(+y + 1, 0) - 1);
    return null;
  }
  const month0 = (y, mo) => Math.round((Date.UTC(y, mo, 1) - T0) / DAY);
  const inside = (name, a, b) => b < 0 || a > LAST ? { name, out: true } : { name, a: clamp(a), b: clamp(b), cut: a < 0 || b > LAST };
  function ask(question, memory = {}) {
    const q = question.toLowerCase().trim();
    if (/salary|password|phone|address|personal|e-?mail address/.test(q)) return { refuse: true, text: 'I cannot answer that. I read business totals from the gold layer. Personal data is not in it.', memory };
    if (/\bwhy\b|should (we|i)|predict|forecast/.test(q)) return { refuse: true, text: 'I can give you the numbers, but not the cause or a forecast. Ask for a metric by channel, rep, model, line or period, and compare the results.', memory };
    const hit = WORDS.find(([, re]) => re.test(q));
    const channel = CHANNELS.find(c => q.includes(c.toLowerCase())) ?? (/\bsocial\b/.test(q) ? 'Paid Social' : /\borganic\b/.test(q) ? 'Organic Search' : /\bsearch\b/.test(q) ? 'Paid Search' : /\bemail\b/.test(q) ? 'Email' : null);
    const line = LINES.find(l => new RegExp(`\\b${l.toLowerCase()}\\b`).test(q)), rep = REPS.find(r => q.includes(r.split(' ')[0].toLowerCase()));
    const model = MODELS.find(m => q.includes(m.toLowerCase())), wantsModel = /\bmodels?\b|which (motorcycle|bike)/.test(q);
    const wantsRep = /\breps?\b|salesperson|seller|\bwho\b/.test(q);
    const period = findPeriod(q);
    let metric = hit?.[0] ?? (model || wantsModel ? 'sold' : memory.metric);
    if (!metric || !(hit || period || channel || line || rep || model || wantsRep || wantsModel || /channel|\blines?\b/.test(q))) return { refuse: true, text: 'I did not find a metric in that question. Try revenue, wins, bookings, show rate, ad spend, ROAS, OEE or downtime.', memory };
    if (rep || wantsRep) metric = TO_REP[metric] ?? metric;
    if (model || wantsModel) metric = metric === 'revenue' ? 'modelrev' : metric;
    const { src, label, only, fmt: f, what, up } = METRICS[metric];
    if ((model || wantsModel) && src !== 'models') return { refuse: true, text: `${label} does not split by model. Per model I have motorcycles sold and revenue.`, memory };
    if ((rep || wantsRep) && src !== 'reps') return { refuse: true, text: `${label} is not measured per rep. Per rep I have meetings held, show rate, win rate, wins and revenue.`, memory };
    if ((channel && src !== 'marketing') || (line && src !== 'factory')) return { refuse: true, text: `${label} does not split that way. Sales and marketing metrics split by channel. Factory metrics split by line. Motorcycles sold split by model.`, memory };
    const dim = channel ?? line ?? rep ?? model ?? null;
    if (dim && only && !only.includes(dim)) return { refuse: true, text: metric === 'bikes' ? 'Finished motorcycles come from the Assembly line only.' : `${label} exists only for paid channels, because ${dim} has no ad spend.`, memory };
    const p = period ?? memory.period ?? { name: 'Last 30 days', ...PERIODS['Last 30 days'] };
    if (p.out) return { refuse: true, text: `I have no data for ${p.name}. The data goes from ${date(0)} to ${date(LAST)}.`, memory };
    const group = !dim && metric !== 'bikes' && (wantsRep || wantsModel || (!hit && period && memory.group) || /which|\bby\b|\beach\b|\bper (channel|line|rep)\b|best|worst|most|compare|top|lowest|highest/.test(q));
    const where = { a: p.a, b: p.b, dim }, next = { metric, period: p, group };
    const scope = `${p.name} (${range(p)})${p.cut ? ', the part that I have' : ''}`;
    const base = { metric, label, what, sql: sql(metric, where, group), memory: next };
    if (group) {
      const list = by(metric, where);
      if (!list.length) return { refuse: true, text: `There is no ${label.toLowerCase()} in ${scope}.`, memory };
      const low = /worst|lowest|least|cheapest/.test(q) || (/best/.test(q) && up < 0), top = low ? list.at(-1) : list[0];
      return { ...base, list, value: top.value, text: `${top.name} has the ${low ? 'lowest' : METRICS[metric].den ? 'highest' : 'most'} ${label === 'OEE' || label === 'ROAS' ? label : label.toLowerCase()}: ${fmt(top.value, f)}. Period: ${scope}.` };
    }
    const v = value(metric, where), prev = p.cut ? null : previous(p), was = prev && value(metric, { ...prev, dim });
    if (v === null) return { refuse: true, text: `There is no ${label.toLowerCase()} in ${scope}.`, memory };
    const change = was ? ` The period before had ${fmt(was, f)}.` : '';
    return { ...base, value: v, text: `${label}${dim ? ` for ${dim}` : ''}: ${fmt(v, f)}. Period: ${scope}.${change}` };
  }
  return { D, CHANNELS, LINES, REPS, MODELS, METRICS, SOURCES, PERIODS, LAST, value, by, trend, previous, fmt, date, short, range, sql, ask, iso, idx, clamp };
})();
if (typeof module !== 'undefined') module.exports = Core;
