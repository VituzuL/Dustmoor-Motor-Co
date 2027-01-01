// Page chrome, tables and the bridge to the Deneb specs in 02-dashboards/specs. The Power BI report uses the same specs.
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
document.body.insertAdjacentHTML('beforeend', `<footer><div class="wrap"><p>Dustmoor is a fictional company. Code generates all of its data, which ends on Dec 31, 2026. Photos by <a href="https://unsplash.com/photos/black-bobber-motorcycle-inside-garage-MCRCX_b3l-s">Ryan Waring</a>, <a href="https://unsplash.com/photos/a-black-motorcycle-parked-in-front-of-a-building-iCbBwKuv22Y">Evgeny Ndn</a>, <a href="https://unsplash.com/photos/black-bone-motorcycle-on-black-background-7waHOTcvcT4">Josh Marshall</a> and <a href="https://unsplash.com/photos/a-vintage-motorcycle-with-saddlebags-parked-in-black-and-white-OKm954YY_Xo">Haberdoedas</a>, edited. Dustmoor did not make those motorcycles. Built by <a href="https://www.linkedin.com/in/victor-luz-almeida/">Victor Luz Almeida</a>. <a href="${REPO}">Read the code</a>.</p></div></footer>`);

const moving = !matchMedia('(prefers-reduced-motion: reduce)').matches;
const GASKET = `<svg viewBox="0 0 200 200" role="img" aria-label="Gasket, an old mechanic drawn as an engine gasket"><g fill="#8d938c" stroke="#22282a" stroke-width="3.5"><circle cx="100" cy="24" r="17"/><circle cx="26" cy="146" r="17"/><circle cx="174" cy="146" r="17"/><circle cx="100" cy="104" r="80"/></g><g fill="#22282a"><circle cx="100" cy="20" r="6"/><circle cx="21" cy="149" r="6"/><circle cx="179" cy="149" r="6"/></g><circle cx="100" cy="104" r="64" fill="#e9c9a0" stroke="#22282a" stroke-width="3"/><path d="M38 88 A64 64 0 0 1 162 88 Q100 66 38 88Z" fill="#7d1a20" stroke="#22282a" stroke-width="3"/><path d="M100 72 L172 80 Q160 92 100 82Z" fill="#5d1217" stroke="#22282a" stroke-width="3"/><g fill="#d9e6e4" stroke="#22282a" stroke-width="4"><circle cx="78" cy="106" r="15"/><circle cx="122" cy="106" r="15"/></g><circle cx="80" cy="107" r="5"/><circle cx="124" cy="107" r="5"/><path d="M100 112 q10 14 -2 16" fill="none" stroke="#22282a" stroke-width="3" stroke-linecap="round"/><path d="M58 142 Q74 122 100 134 Q126 122 142 142 Q122 148 100 142 Q78 148 58 142Z" fill="#e8e6dc" stroke="#22282a" stroke-width="3" stroke-linejoin="round"/></svg>`;

$('.lang').onclick = () => { localStorage.setItem('lang', LANG === 'pt' ? 'en' : 'pt'); const u = new URL(location); u.searchParams.delete('lang'); u.href === location.href ? location.reload() : location.replace(u); };

// The header chain and its sprocket move with the scroll.
if (moving) addEventListener('scroll', () => { $('.tank').style.setProperty('--chain', scrollY * .5 + 'px'); $('#sprocket').setAttribute('transform', `rotate(${scrollY * .5 * 360 / (12 * 9)})`); }, { passive: true });

// Tables sort from their headers. The English text gives the number, so Portuguese formats sort the same way.
const num = s => { const m = /^\$?([\d,.]+)\s?(K|M|x|%|h|min)?$/.exec(s); return m ? +m[1].replace(/,/g, '') * ({ K: 1e3, M: 1e6, h: 60 }[m[2]] ?? 1) : ''; };
document.addEventListener('click', e => {
  const b = e.target.closest('th button'); if (!b) return;
  const th = b.parentElement, body = th.closest('table').tBodies[0], i = th.cellIndex, rows = [...body.rows], text = !rows.some(r => r.cells[i].dataset.v);
  const up = th.ariaSort ? th.ariaSort === 'descending' : text, old = new Map(rows.map(r => [r, r.offsetTop]));
  for (const x of th.parentElement.cells) x.removeAttribute('aria-sort');
  th.ariaSort = up ? 'ascending' : 'descending';
  const key = r => text ? r.cells[i].textContent : r.cells[i].dataset.v === '' ? null : +r.cells[i].dataset.v;
  rows.sort((x, y) => { const a = key(x), c = key(y); return a === null ? 1 : c === null ? -1 : (text ? a.localeCompare(c) : a - c) * (up ? 1 : -1); });
  body.append(...rows);
  if (moving && e.detail && rows.length < 80) for (const r of rows) r.animate([{ transform: `translateY(${old.get(r) - r.offsetTop}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
});
function toast(text) { $('.toast')?.remove(); document.body.insertAdjacentHTML('beforeend', `<p class="toast" role="status"></p>`); $('.toast').textContent = tr(text); setTimeout(() => $('.toast')?.remove(), 4000); }

const tableOf = (heads, rows, wide = []) => `<div class="scroll"><table><thead><tr>${heads.map((h, i) => `<th scope="col"${wide.includes(i) ? ' class="wide"' : ''}>${wide.includes(0) ? esc(h) : `<button>${esc(h)}</button>`}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td${wide.includes(i) ? ' class="wide"' : ''} data-v="${num(String(c?.html ?? c))}">${c?.html ?? esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const tableView = (heads, rows) => `<details class="astable"><summary>Table</summary>${tableOf(heads, rows)}</details>`;

// plot() returns the placeholder. mount() draws every placeholder that is on the page.
let queue = [], views = [], ignition = moving;
function plot(name, rows, { height, label, pick, table } = {}) {
  if (!rows.length) return '<p class="note">There is no data in this period.</p>';
  const id = 'plot' + Math.random().toString(36).slice(2);
  queue.push({ id, name, rows, pick });
  return `<div class="plot" id="${id}" role="img" aria-label="${esc(label ?? '')}"${height ? ` style="height:${height}px"` : ''}></div>${table ? tableView(...table) : ''}`;
}
const loaded = new Promise(done => document.readyState === 'complete' ? done() : addEventListener('DOMContentLoaded', done)); // the chart library is ready
async function mount() {
  const jobs = queue; queue = [];
  await Promise.all([loaded, document.fonts.ready]);
  views.splice(0).forEach(v => v.finalize());
  await Promise.all(jobs.map(async ({ id, name, rows, pick }) => {
    const el = document.getElementById(id); if (!el) return;
    const spec = structuredClone(Core.D.specs[name]);
    if (name === 'windows' && el.clientWidth < 420) { const x = (spec.encoding ?? spec.layer[0].encoding).x; x.axis = { ...x.axis, labelAngle: -45 }; }
    if (name === 'losses' && el.clientWidth < 420) spec.layer[0].encoding.x.scale.domain = [0, 1.4]; // room for "100.0%"
    if (spec.$schema.includes('vega-lite')) spec.datasets = { dataset: rows };
    else {
      spec.width = el.clientWidth; spec.height = el.clientHeight; // in Power BI, Deneb supplies both
      spec.data[0].values = rows;
      if (name === 'gauge' && el.clientWidth < 150) spec.data[2].transform[0] = { type: 'sequence', start: 5, stop: 46, as: 'i' }; // room for the label
      if (name === 'gauge' && el.clientWidth < 120) { // on a phone the label sits under the gauge
        spec.marks = spec.marks.filter(m => m.type !== 'text' || m.encode.update.text.field === 'Text');
        spec.marks.find(m => m.type === 'text').encode.update.fontSize = { signal: 'r * 0.34' };
      }
      if (!ignition) spec.signals.find(s => s.name === 't').init = '2';
    }
    spec.description = el.getAttribute('aria-label'); // Vega writes this over the label of the box
    const { view } = await vegaEmbed(el, spec, { actions: false, renderer: 'svg', config: { ...Core.D.specs.config, legend: { ...Core.D.specs.config.legend, columnPadding: 26 } } });
    $('svg', el).setAttribute('aria-hidden', true); // the box around it has the label
    views.push(view);
    if (pick) view.addEventListener('click', (e, item) => { if (item?.datum?.Name) pick(item.datum.Name); });
  }));
  if (jobs.some(j => j.name === 'gauge')) ignition = false; // the needles sweep once per visit
}
