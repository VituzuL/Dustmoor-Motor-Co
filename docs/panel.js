// Gauges, counters, trend and split. The home page and the dashboards share them.
const { D, METRICS, PERIODS, LAST, value, by, trend, previous, fmt, short, range } = Core;
const DIMS = { channel: ['Channel', Core.CHANNELS, 'marketing'], rep: ['Sales rep', Core.REPS, 'reps'], line: ['Line', Core.LINES, 'factory'], model: ['Model', Core.MODELS, 'models'] };

const f = k => v => fmt(v, METRICS[k].fmt);
const local = i => new Date(Core.iso(i) + 'T00:00');
const whereFor = k => { const dim = Object.keys(DIMS).find(d => DIMS[d][2] === METRICS[k].src); return { a: state.a, b: state.b, dim: state[dim] ?? null }; };
const before = (k, w = whereFor(k)) => { const was = previous(state); return was ? value(k, { ...w, ...was }) : null; };
const card = (cls, title, note, body) => `<section class="card ${cls}"><header><h3>${title}</h3>${note ? `<p>${note}</p>` : ''}</header>${body}</section>`;
// The page that loads this file defines state = { a, b, ... }, current() and choose().
function change(k) {
  const now = value(k, whereFor(k)), old = before(k), M = METRICS[k];
  if (now === null || !old) return { text: 'No earlier period', tone: 0 };
  const pts = M.fmt === 'pct', d = pts ? 100 * (now - old) : 100 * (now - old) / old, flat = Math.abs(d) < (pts ? .05 : .5);
  return { text: flat ? 'No change' : `${d > 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(pts ? 1 : 0)}${pts ? ' pts' : '%'}`, tone: flat ? 0 : Math.sign(d * M.up) };
}
function dial(k) {
  const v = value(k, whereFor(k)), c = change(k), max = k.includes('win') || k === 'bookrate' ? .5 : 1;
  return `<button class="dial" data-metric="${k}" aria-pressed="${current() === k}" title="${esc(METRICS[k].what)}" aria-label="${METRICS[k].label}: ${f(k)(v)}. ${c.text}.">${plot('gauge', [{ Label: METRICS[k].label, Value: v, Previous: before(k), Max: max, Text: f(k)(v), Change: c.text, Tone: c.tone }])}</button>`;
}
function meter(k) {
  const text = f(k)(value(k, whereFor(k))), c = change(k);
  return `<button class="meter" data-metric="${k}" aria-pressed="${current() === k}" title="${esc(METRICS[k].what)}" aria-label="${METRICS[k].label}: ${text}. ${c.text}."><span>${METRICS[k].label}</span><span class="roll" aria-hidden="true">${[...text].map(ch => `<span${/\d/.test(ch) ? '' : ' class="sign"'}>${esc(ch)}</span>`).join('')}</span><small class="${c.tone > 0 ? 'good' : c.tone < 0 ? 'bad' : 'warn'}">${c.text}</small></button>`;
}
function trendCard(k, cls = 'c8') {
  const w = whereFor(k), pts = trend(k, w), n = state.b - state.a + 1, hasPast = previous(state);
  const rows = pts.map(p => {
    const was = hasPast ? value(k, { ...w, a: p.a - n, b: p.b - n }) : null;
    return { Date: local(p.a), Period: range(p) + (p.partial ? ' (partial)' : ''), Value: p.value, Previous: was, Text: f(k)(p.value), Before: was === null ? 'n/a' : f(k)(was), Kind: METRICS[k].fmt,
      Mark: (k === 'show' || k === 'repshow') && p.a <= Core.idx('2026-03-01') && p.b >= Core.idx('2026-03-01') ? 'Visit reminders start' : null };
  });
  return card(cls, METRICS[k].label + ' over time' + (w.dim ? `: ${esc(w.dim)}` : ''), METRICS[k].what + (pts.some(p => p.partial) ? ' The first or last point covers part of its period.' : ''),
    plot('trend', rows, { label: `${METRICS[k].label} over time`, table: [['Period', METRICS[k].label, 'Period before'], rows.map(r => [r.Period, r.Text, r.Before])] })
    + `<p class="key"><span><i style="background:#4a8fdc"></i>This period</span>${hasPast ? '<span><i style="background:repeating-linear-gradient(90deg,#a89c86 0 3px,transparent 3px 5px);height:3px;vertical-align:4px"></i>Period before</span>' : ''}</p>`);
}
function split(k, dim, cls = 'c4') {
  const was = previous(state), w = { a: state.a, b: state.b };
  const rows = by(k, w).map((i, n) => { const old = was ? value(k, { ...was, dim: i.name }) : null; return { Name: i.name, Order: n, Value: i.value, Previous: old, Text: f(k)(i.value), Before: old === null ? 'n/a' : f(k)(old), __selected__: state[dim] ? (state[dim] === i.name ? 'on' : 'off') : 'neutral' }; });
  return card(cls, `${METRICS[k].label} by ${DIMS[dim][0].toLowerCase()}`, `Select a bar to filter the page.${was ? ' The light tick is the period before.' : ''}`, plot('bars', rows, { height: 50 * rows.length + 20, label: `${METRICS[k].label} by ${dim}`, pick: v => choose(dim, v), table: [[DIMS[dim][0], METRICS[k].label, 'Period before'], rows.map(r => [r.Name, r.Text, r.Before])] }));
}
