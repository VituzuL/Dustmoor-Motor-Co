const TABS = {
  overview: { name: 'Overview', title: 'How is Dustmoor running?', dials: ['show', 'winrate', 'oee'], kpis: ['revenue', 'sold', 'wins', 'spend'], dim: 'channel' },
  marketing: { name: 'Marketing', title: 'Which channels bring buyers?', dials: ['bookrate', 'show'], kpis: ['spend', 'leads', 'bookings', 'wins', 'cpl', 'cpb', 'cac', 'roas'], dim: 'channel' },
  sales: { name: 'Sales', title: 'Do shop visits become orders?', dials: ['repshow', 'repwin'], kpis: ['repmeet', 'repwins', 'reprev'], dim: 'rep' },
  factory: { name: 'Factory', title: 'Where does the shop lose time?', dials: ['oee', 'avail', 'perf', 'quality'], kpis: ['bikes', 'down'], dim: 'line' },
  guide: { name: 'Metric guide', title: 'What does each number mean?', dials: [], kpis: [] },
};
const state = { tab: 'overview', period: 'Last 90 days', ...PERIODS['Last 90 days'], channel: null, rep: null, line: null, metric: { factory: 'oee' } };
function fromAddress() { // #tab or #tab/metric
  const [tab, k] = location.hash.slice(1).split('/'); if (!TABS[tab]) return false;
  state.tab = tab; if ([...TABS[tab].dials, ...TABS[tab].kpis].includes(k)) state.metric[tab] = k;
  return true;
}
fromAddress();

$('#tabs').innerHTML = Object.entries(TABS).map(([k, t]) => `<button data-tab="${k}">${t.name}</button>`).join('');
$('#period').innerHTML = [...Object.keys(PERIODS), 'Custom dates'].map(p => `<option value="${p}">${p}</option>`).join('');
for (const id of ['from', 'to']) { $('#' + id).min = D.start; $('#' + id).max = D.end; }

const current = () => state.metric[state.tab] ?? (TABS[state.tab].kpis[0] ?? 'oee');
function funnel() {
  const was = previous(state), rows = ['leads', 'bookings', 'attended', 'wins'].map((k, i) => ({ Name: METRICS[k].label, Order: i, Value: value(k, whereFor(k)), Previous: before(k), Text: f(k)(value(k, whereFor(k))), Before: was ? f(k)(before(k)) : 'n/a' }));
  return card('c5', 'From lead to win', 'Each step counts on its own day. A win can come from a lead of an earlier period.', plot('bars', rows, { height: 210, label: 'From lead to win', table: [['Step', 'Count', 'Period before'], rows.map(r => [r.Name, r.Text, r.Before])] }));
}
function models() {
  const sum = {};
  for (const [d, m, units, , , buyer] of D.models) if (d >= state.a && d <= state.b) sum[m + '|' + buyer] = (sum[m + '|' + buyer] ?? 0) + units;
  const rows = Object.entries(sum).map(([key, v]) => { const [Name, Group] = key.split('|'); return { Name, Group, Value: v, Text: fmt(v) }; });
  return card('c5', 'Which model sells, and to whom', 'Motorcycles sold. This chart shows all channels.', plot('stack', rows, { height: 200, label: 'Motorcycles sold by model and buyer', table: [['Model', 'Buyer', 'Units'], rows.map(r => [r.Name, r.Group, r.Text])] }));
}
function calendar() {
  const b = state.b, a = Math.max(0, b - 363), rows = [];
  for (let i = a; i <= b; i++) { const v = value('bookings', { a: i, b: i, dim: state.channel }); rows.push({ Date: local(i), Value: v, Text: fmt(v) }); }
  return card('c7', 'When people book a visit', `Bookings per day, for up to 52 weeks before the end of the period.${state.channel ? ` ${esc(state.channel)} only.` : ''}`, plot('calendar', rows, { height: 210, label: 'Bookings per day', table: [['Day', 'Bookings'], rows.map((r, i) => [Core.date(a + i), r.Text]).reverse()] })
    + '<p class="key"><span><i style="background:#26313f;outline:1px solid #7d7362"></i>Fewer bookings</span><span><i style="background:#d3e6fb"></i>More bookings</span></p>');
}
function losses() {
  const w = whereFor('oee'), A = value('avail', w), P = value('perf', w), Q = value('quality', w), o = value('oee', w);
  if (o === null) return card('c4', 'Where planned time goes', '', plot('losses', []));
  const rows = [['Planned time', 0, 1, 'time'], ['Stops', A, 1, 'loss'], ['Slow running', A * P, A, 'loss'], ['Defects', o, A * P, 'loss'], ['Good motorcycles', 0, o, 'good']].map(([Step, From, To, Type], Order) => ({ Step, Order, From, To, Type, Text: fmt(To - From, 'pct') }));
  return card('c4', 'Where planned time goes', 'Each red bar is a share of planned time that built nothing. The green bar is what remains, the OEE.', plot('losses', rows, { height: 230, label: 'Losses from planned time to good units', table: [['Step', 'Share of planned time'], rows.map(r => [r.Step, r.Text])] }));
}
function stops() {
  const sum = {}; for (const [d, l, r, min] of D.downtime) if (d >= state.a && d <= state.b && (!state.line || l === state.line)) sum[r] = (sum[r] ?? 0) + min;
  const rows = Object.entries(sum).sort((x, y) => y[1] - x[1]).map(([Name, v], Order) => ({ Name, Order, Value: v, Previous: null, Text: fmt(v, 'min'), Before: 'n/a' }));
  return card('c4', 'Why the lines stop', 'Time lost inside planned time.', plot('bars', rows, { height: 220, label: 'Downtime by reason', table: [['Reason', 'Time'], rows.map(r => [r.Name, r.Text])] }));
}
function campaigns() {
  const from = Core.iso(state.a).slice(0, 7), to = Core.iso(state.b).slice(0, 7), sum = new Map();
  for (const r of D.campaigns) {
    if (r[0] < from || r[0] > to || r[1] !== (state.channel ?? r[1])) continue;
    const key = r[1] + '|' + r[2], t = sum.get(key) ?? sum.set(key, [r[1], r[2], 0, 0, 0, 0, 0, 0]).get(key);
    for (let i = 3; i < 9; i++) t[i - 1] += r[i];
  }
  const rows = [...sum.values()].sort((a, b) => b[7] - a[7]).map(([ch, c, s, l, bk, , w, rev]) => [c, ch, s ? fmt(s, 'money') : 'none', fmt(l), fmt(bk), fmt(w), fmt(rev, 'money'), s && w ? fmt(s / w, 'money') : 'n/a']);
  return card('c12', 'Campaigns, by the month the lead arrived', `Follows the leads that arrived from ${from} to ${to}, in whole months, until they buy. Recent leads can still become wins.`, tableOf(['Campaign', 'Channel', 'Ad spend', 'Leads', 'Bookings', 'Wins', 'Revenue', 'Cost per win'], rows));
}
function reps() {
  const rows = Core.REPS.filter(r => !state.rep || r === state.rep).map(r => { const w = { a: state.a, b: state.b, dim: r }; return [r, ...['repmeet', 'repshow', 'repwins', 'repwin', 'reprev'].map(k => f(k)(value(k, w)))]; });
  return card('c12', 'Reps side by side', 'Compare long periods. In a short period, a few meetings can change a rate a lot.', tableOf(['Rep', 'Meetings held', 'Show rate', 'Wins', 'Win rate', 'Revenue'], rows));
}
function risk() {
  const m = D.model, level = p => p >= m.cut ? { html: '<b class="bad">Inspect now</b>' } : p >= m.cut / 2 ? { html: '<b class="warn">Watch</b>' } : { html: '<span class="good">Normal</span>' };
  const warned = m.failures.filter(x => x.warned).length;
  return card('c4', 'Which machine can fail next', 'Model score on the last day it could check. It does not follow the filters.', tableOf(['Machine', 'Score', 'Action'], [...m.now].sort((a, b) => b.p - a.p).map(r => [r.machine, r.p.toFixed(2), level(r.p)])))
    + card('c4', 'Can you trust this model?', `Trained before Jul 2026 and tested on the six months after. A useful alert comes up to ${m.horizon_days} days before a failure.`,
      `<div class="scroll tight">` + tableOf(['Method', 'Useful alerts', 'Failure days caught', 'Alerts'], [['Random forest', fmt(m.model.precision, 'pct'), fmt(m.model.recall, 'pct'), m.model.alerts], ['Simple vibration limit', fmt(m.simple_rule.precision, 'pct'), fmt(m.simple_rule.recall, 'pct'), m.simple_rule.alerts]])
      + `<p class="note" style="margin-top:12px">The model warned before ${warned} of ${m.failures.length} failures. The other alerts were false alarms. The data is simulated, so this result shows the method and not what a real shop would get.</p></div>`);
}
function guide() {
  const names = { marketing: 'Marketing and sales', reps: 'Sales reps', models: 'Models', factory: 'Factory' };
  return Object.entries(names).map(([src, name]) => card('c12', name, `Source: ${Core.SOURCES[src].table}`, tableOf(['Metric', 'Meaning', 'Formula', 'Better when'], Object.values(METRICS).filter(x => x.src === src).map(x => [x.label, x.what, { html: `<code>sum(${esc(x.num)})${x.den ? ` / sum(${esc(x.den)})` : ''}</code>` }, x.up > 0 ? 'higher' : 'lower']), [1, 2]))).join('');
}
function render() {
  const t = TABS[state.tab], k = current();
  $('#title').textContent = t.title; document.title = tr(`${t.name} - Dustmoor dashboards`);
  for (const b of $('#tabs').children) b.setAttribute('aria-pressed', b.dataset.tab === state.tab);
  const on = $('#tabs [aria-pressed=true]'); $('#tabs').style.cssText = `--x:${on.offsetLeft}px;--w:${on.offsetWidth / 100}`; $('#tabs').scrollLeft = on.offsetLeft - 40;
  $('#period').value = state.period; $('#dates').hidden = state.period !== 'Custom dates' || !t.dim;
  $('#from').value = Core.iso(state.a); $('#to').value = Core.iso(state.b);
  for (const id of ['dimlabel', 'periodlabel', 'export']) $('#' + id).hidden = !t.dim;
  $('#export').textContent = `Export ${t.name}`;
  if (t.dim) { $('#dimlabel span').textContent = DIMS[t.dim][0]; $('#dim').innerHTML = `<option value="">All</option>${DIMS[t.dim][1].map(o => `<option value="${esc(o)}"${o === state[t.dim] ? ' selected' : ''}>${esc(o)}</option>`).join('')}`; }
  const was = previous(state);
  $('#range').innerHTML = t.dim ? `<span>${range(state)}${state[t.dim] ? `, ${esc(state[t.dim])} only` : ''}.</span> <span>${was ? `Compared with ${range(was)}.` : 'No earlier period to compare with.'}</span> ${TONES}` : '<span>One definition per metric. The dashboards, Gasket, the API and the tests use the same one.</span>';
  queue = [];
  const body = {
    overview: () => trendCard(k, 'c7') + funnel() + models() + calendar(),
    marketing: () => trendCard(k, 'c7') + split(k, 'channel', 'c5') + campaigns(),
    sales: () => trendCard(k, 'c7') + split(k, 'rep', 'c5') + reps(),
    factory: () => trendCard(k, 'c4') + split(k, 'line') + losses() + stops() + risk(),
    guide,
  }[state.tab]();
  $('.board').classList.toggle('open', !t.dim);
  $('#page').innerHTML = (t.dim ? `<div class="rail" style="--n:${t.dials.length}">${t.dials.map(k => dial(k)).join('')}</div><div class="kpis" style="--k:${Math.min(t.kpis.length, 4)}">${t.kpis.map(k => meter(k)).join('')}</div>` : '') + `<div class="grid">${body}</div>`;
  mount(); roll();
}
// The export has what the screen shows: the counters, the gauges and the table behind each chart.
function exportCsv() {
  const t = TABS[state.tab], out = [];
  for (const k of [...t.dials, ...t.kpis]) { const v = value(k, whereFor(k)); out.push([tr('Headline numbers'), tr(METRICS[k].label), tr('Value'), tr(f(k)(v)), v ?? '']); }
  for (const c of document.querySelectorAll('#page .card')) for (const table of c.querySelectorAll('table')) {
    const heads = [...table.tHead.rows[0].cells].map(x => x.textContent);
    for (const r of table.tBodies[0].rows) for (let i = 1; i < r.cells.length; i++) out.push([$('h3', c).textContent, r.cells[0].textContent, heads[i], r.cells[i].textContent, r.cells[i].dataset.v]);
  }
  const text = [['Chart', 'Item', 'Measure', 'As shown', 'Number'].map(x => tr(x)), ...out].map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv' })), download: `dustmoor-${state.tab}-${Core.iso(state.a)}-${Core.iso(state.b)}.csv` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast(`Exported ${fmt(out.length)} rows.`);
}
$('#export').onclick = exportCsv;
function choose(dim, v) { state[dim] = state[dim] === v ? null : v; render(); }
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const names = Object.keys(TABS), from = names.indexOf(state.tab);
  if (b.dataset.tab) { state.tab = b.dataset.tab; history.replaceState(null, '', '#' + state.tab); $('#tabs').classList.toggle('still', !e.detail); }
  else if (b.dataset.metric) state.metric[state.tab] = b.dataset.metric;
  else return;
  render(); if (b.dataset.metric) $(`[data-metric="${b.dataset.metric}"]`)?.focus({ preventScroll: true });
  const way = b.dataset.tab && Math.sign(names.indexOf(state.tab) - from); // forward enters from the right
  if (way && moving && e.detail) $('#page').animate([{ transform: `translateX(${way * 18}px)`, opacity: .4 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)' });
});
$('#period').onchange = e => { state.period = e.target.value; if (PERIODS[state.period]) Object.assign(state, PERIODS[state.period]); render(); };
$('#from').onchange = $('#to').onchange = () => {
  const a = $('#from').value, b = $('#to').value; if (!a || !b) return;
  const [x, y] = [Core.clamp(Core.idx(a)), Core.clamp(Core.idx(b))]; state.a = Math.min(x, y); state.b = Math.max(x, y); render();
};
$('#dim').onchange = e => { state[TABS[state.tab].dim] = e.target.value || null; render(); };
addEventListener('hashchange', () => fromAddress() && render());
let wide = innerWidth; addEventListener('resize', () => { if (innerWidth !== wide) { wide = innerWidth; clearTimeout(render.t); render.t = setTimeout(render, 200); } });
render(); document.fonts.ready.then(() => { const on = $('#tabs [aria-pressed=true]'); $('#tabs').style.cssText = `--x:${on.offsetLeft}px;--w:${on.offsetWidth / 100}`; });
