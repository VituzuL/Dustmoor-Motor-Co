// Page chrome, tables and the bridge to the Deneb specs in 02-dashboards/specs. The Power BI report uses the same specs.
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const REPO = 'https://github.com/VituzuL/Dustmoor-Motor-Co';
const PAGES = [['dashboard.html', 'Dashboards'], ['assistant.html', 'Gasket'], ['health.html', 'Data health'], ['automations.html', 'Automations'], ['api.html', 'API'], ['study.html', 'Market study']];
const here = location.pathname.split('/').pop() || 'index.html';
document.body.insertAdjacentHTML('afterbegin', `<header class="tank"><div class="wrap"><a class="brand" href="index.html"><svg viewBox="-20 -20 40 40" width="34" height="34" aria-hidden="true"><g id="sprocket"><path d="${Array.from({ length: 12 }, (_, i) => { const p = (r, a) => `${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`, a = i * Math.PI / 6; return `${i ? "L" : "M"}${p(14, a - .16)} L${p(19, a - .06)} L${p(19, a + .06)} L${p(14, a + .16)}`; }).join(" ")}Z" fill="#d8cbb3"/><circle r="5" fill="#1e1e1c"/>${[0, 72, 144, 216, 288].map(d => `<circle r="2.2" cx="9.5" transform="rotate(${d})" fill="#1e1e1c"/>`).join("")}</g></svg>Dustmoor Motor Co.</a><nav aria-label="Projects">${PAGES.map(([h, t]) => `<a href="${h}"${h === here ? ' aria-current="page"' : ''}>${t}</a>`).join('')}<button class="lang" lang="${LANG === 'pt' ? 'en' : 'pt-BR'}" data-raw>${LANG === 'pt' ? 'English' : 'Português'}</button></nav></div></header>`);
document.body.insertAdjacentHTML('beforeend', `<footer><div class="wrap"><p>Dustmoor is a fictional company. Code generates all of its data, which ends on Dec 31, 2026. Photo by <a href="https://unsplash.com/photos/black-bobber-motorcycle-inside-garage-MCRCX_b3l-s">Ryan Waring</a>, edited. Dustmoor did not make that motorcycle. Built by <a href="https://www.linkedin.com/in/victor-luz-almeida/">Victor Luz Almeida</a>. <a href="${REPO}">Read the code</a>.</p></div></footer>`);

$('.lang').onclick = () => { localStorage.setItem('lang', LANG === 'pt' ? 'en' : 'pt'); const u = new URL(location); u.searchParams.delete('lang'); u.href === location.href ? location.reload() : location.replace(u); };

// The header chain and its sprocket move with the scroll.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) addEventListener('scroll', () => { $('.tank').style.setProperty('--chain', scrollY * .5 + 'px'); $('#sprocket').setAttribute('transform', `rotate(${scrollY * .5 * 360 / (12 * 9)})`); }, { passive: true });

const tableOf = (heads, rows, wide = []) => `<div class="scroll"><table><thead><tr>${heads.map((h, i) => `<th scope="col"${wide.includes(i) ? ' class="wide"' : ''}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td${wide.includes(i) ? ' class="wide"' : ''}>${c?.html ?? esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const tableView = (heads, rows) => `<details><summary>Show as table</summary>${tableOf(heads, rows)}</details>`;

// plot() returns the placeholder. mount() draws every placeholder that is on the page.
let queue = [], views = [], ignition = !matchMedia('(prefers-reduced-motion: reduce)').matches;
function plot(name, rows, { height, label, pick, table } = {}) {
  if (!rows.length) return '<p class="note">There is no data in this period.</p>';
  const id = 'plot' + Math.random().toString(36).slice(2);
  queue.push({ id, name, rows, pick });
  return `<div class="plot" id="${id}" role="img" aria-label="${esc(label ?? '')}"${height ? ` style="height:${height}px"` : ''}></div>${table ? tableView(...table) : ''}`;
}
async function mount() {
  const jobs = queue; queue = [];
  views.splice(0).forEach(v => v.finalize());
  await Promise.all(jobs.map(async ({ id, name, rows, pick }) => {
    const el = document.getElementById(id); if (!el) return;
    const spec = structuredClone(Core.D.specs[name]);
    if (spec.$schema.includes('vega-lite')) spec.datasets = { dataset: rows };
    else {
      spec.width = el.clientWidth; spec.height = el.clientHeight; // in Power BI, Deneb supplies both
      spec.data[0].values = rows;
      if (!ignition) spec.signals.find(s => s.name === 't').init = '2';
    }
    const { view } = await vegaEmbed(el, spec, { actions: false, renderer: 'svg', config: Core.D.specs.config });
    $('svg', el).setAttribute('aria-hidden', true); // the box around it has the label
    views.push(view);
    if (pick) view.addEventListener('click', (e, item) => { if (item?.datum?.Name) pick(item.datum.Name); });
  }));
  if (jobs.some(j => j.name === 'gauge')) ignition = false; // the needles sweep once per visit
}
