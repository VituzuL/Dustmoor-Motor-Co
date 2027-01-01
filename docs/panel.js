// Gauges, counters, trend and split. The home page and the dashboards share them.
const { D, METRICS, PERIODS, LAST, value, by, trend, previous, fmt, short, range } = Core;
const DIMS = { channel: ['Channel', Core.CHANNELS, 'marketing'], rep: ['Sales rep', Core.REPS, 'reps'], line: ['Line', Core.LINES, 'factory'], model: ['Model', Core.MODELS, 'models'] };

const f = k => v => fmt(v, METRICS[k].fmt);
const local = i => new Date(Core.iso(i) + 'T00:00');
const whereFor = k => { const dim = Object.keys(DIMS).find(d => DIMS[d][2] === METRICS[k].src); return { a: state.a, b: state.b, dim: state[dim] ?? null }; };
const before = (k, w = whereFor(k)) => { const was = previous(state); return was ? value(k, { ...w, ...was }) : null; };
const card = (cls, title, note, body) => `<section class="card ${cls}"><header><h3>${title}</h3>${note ? `<button class="info" aria-label="About this chart">i</button><p class="tip">${note}</p>` : ''}</header>${body}</section>`;
// The page that loads this file defines state = { a, b, ... }, current() and choose().
function change(k) {
  const now = value(k, whereFor(k)), old = before(k), M = METRICS[k];
  if (now === null || !old) return { text: 'No earlier period', tone: 0 };
  const pts = M.fmt === 'pct', d = pts ? 100 * (now - old) : 100 * (now - old) / old, flat = Math.abs(d) < (pts ? .05 : .5);
  return { text: flat ? 'No change' : `${d > 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(pts ? 1 : 0)}${pts ? ' pts' : '%'}`, tone: flat ? 0 : Math.sign(d * M.up) };
}
// On the home page each instrument is a link to its own chart. On the dashboards it is a button.
const tap = (k, cls, home) => home ? `a class="${cls}" href="dashboard.html#overview/${k}"` : `button class="${cls}" data-metric="${k}" aria-pressed="${current() === k}"`;
function dial(k, home) {
  const v = value(k, whereFor(k)), c = change(k), max = k.includes('win') || k === 'bookrate' ? .5 : 1;
  return `<${tap(k, 'dial', home)} aria-label="${METRICS[k].label}: ${f(k)(v)}. ${c.text}.">${plot('gauge', [{ Label: METRICS[k].label, Value: v, Previous: before(k), Max: max, Text: f(k)(v), Change: c.text, Tone: c.tone }])}<span class="under">${METRICS[k].label}<small class="${c.tone > 0 ? 'good' : c.tone < 0 ? 'bad' : 'warn'}">${c.text}</small></span></${home ? 'a' : 'button'}>`;
}
const digits = text => [...text].map(ch => `<span${/\d/.test(ch) ? '' : ' class="sign"'}>${esc(ch)}</span>`).join('');
function meter(k, home) {
  const v = value(k, whereFor(k)), text = f(k)(v), c = change(k);
  return `<${tap(k, 'meter', home)} data-k="${k}" data-v="${v ?? ''}" aria-label="${METRICS[k].label}: ${text}. ${c.text}."><span>${METRICS[k].label}</span><span class="roll" aria-hidden="true">${digits(text)}</span><small class="${c.tone > 0 ? 'good' : c.tone < 0 ? 'bad' : 'warn'}">${c.text}</small></${home ? 'a' : 'button'}>`;
}
// A counter rolls to its new value, and only when the value changed.
const shown = {};
function roll() {
  for (const el of document.querySelectorAll('.meter')) {
    const k = el.dataset.k, v = el.dataset.v === '' ? null : +el.dataset.v, was = shown[k], t0 = performance.now(); shown[k] = v;
    if (!moving || v === null || was === undefined || was === null || was === v) continue;
    const step = now => { if (!el.isConnected) return; const p = Math.min(1, (now - t0) / 550), at = p === 1 ? v : was + (v - was) * (1 - (1 - p) ** 3); $('.roll', el).innerHTML = digits(f(k)(at)); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
}
const TONES = '<span class="key"><span><i style="background:var(--good)"></i>Better</span><span><i style="background:var(--warn)"></i>About the same</span><span><i style="background:var(--bad)"></i>Worse</span></span>';
function trendRows(k) {
  const w = whereFor(k), pts = trend(k, w), n = state.b - state.a + 1, hasPast = previous(state);
  return pts.map(p => {
    const was = hasPast ? value(k, { ...w, a: p.a - n, b: p.b - n }) : null;
    return { Date: local(p.a), Period: range(p) + (p.partial ? ' (partial)' : ''), Value: p.value, Previous: was, Text: f(k)(p.value), Before: was === null ? 'n/a' : f(k)(was), Kind: METRICS[k].fmt, partial: p.partial,
      Mark: (k === 'show' || k === 'repshow') && p.a <= Core.idx('2026-03-01') && p.b >= Core.idx('2026-03-01') ? 'Visit reminders start' : null };
  });
}
const trendPlot = (k, height, rows = trendRows(k)) => plot('trend', rows, { height, label: `${METRICS[k].label} over time`, table: [['Period', METRICS[k].label, 'Period before'], rows.map(r => [r.Period, r.Text, r.Before])] })
  + `<p class="key"><span><i style="background:#4a8fdc"></i>This period</span>${previous(state) ? '<span><i style="background:repeating-linear-gradient(90deg,#a89c86 0 3px,transparent 3px 5px);height:3px;vertical-align:4px"></i>Period before</span>' : ''}</p>`;
function trendCard(k, cls) {
  const M = METRICS[k], dim = whereFor(k).dim, rows = trendRows(k);
  return card(cls, M.label + ' over time' + (dim ? `: ${esc(dim)}` : ''), `${M.what} <span>Formula:</span> <code>sum(${esc(M.num)})${M.den ? ` / sum(${esc(M.den)})` : ''}</code>. <span>Source:</span> <code>${Core.SOURCES[M.src].table}</code>.${rows.some(r => r.partial) ? ' <span>The first or last point covers part of its period.</span>' : ''}`, trendPlot(k, 260, rows));
}
function split(k, dim, cls = 'c4') {
  const was = previous(state), w = { a: state.a, b: state.b };
  const rows = by(k, w).map((i, n) => { const old = was ? value(k, { ...was, dim: i.name }) : null; return { Name: i.name, Order: n, Value: i.value, Previous: old, Text: f(k)(i.value), Before: old === null ? 'n/a' : f(k)(old), __selected__: state[dim] ? (state[dim] === i.name ? 'on' : 'off') : 'neutral' }; });
  return card(cls, `${METRICS[k].label} by ${DIMS[dim][0].toLowerCase()}`, `Select a bar to filter the page.${was ? ' The light tick is the period before.' : ''}`, plot('bars', rows, { height: 50 * rows.length + 20, label: `${METRICS[k].label} by ${dim}`, pick: v => choose(dim, v), table: [[DIMS[dim][0], METRICS[k].label, 'Period before'], rows.map(r => [r.Name, r.Text, r.Before])] }));
}
