const F = D.model.failures, H = D.health, tree = n => `${REPO}/tree/main/${n}`;
const stopped = H.incidents.filter(i => i.checks.some(c => !c.ok)).length;
// name, what it is, where it opens, the result, what the result means
const PARTS = [
  ['Data platform', 'Bronze, silver and gold layers in SQL. Everything else reads from here.', tree('01-data-platform'), `${H.baseline.length} of ${H.baseline.length}`, 'data tests pass'],
  ['Dashboards', 'Marketing, sales and factory, with period, filters and a metric guide. Also in Power BI.', 'dashboard.html', Object.keys(METRICS).length, 'metrics with one definition each'],
  ['Data health', 'Break the warehouse on purpose and watch which test notices.', 'health.html', `${stopped} of ${H.incidents.length}`, 'incidents noticed'],
  ['Predictive maintenance', 'A model that warns before a machine stops, next to a simple rule.', 'dashboard.html#factory', `${F.filter(x => x.warned).length} of ${F.length}`, 'failures warned in months it never saw'],
  ['Gasket, the AI assistant', 'Ask in plain words. You get the number, its definition and the SQL.', 'assistant.html', 'Read only', 'it cannot write, or leave the gold layer'],
  ['Market study', 'Where should the next dealer open? Real public data, with the rules written before the test.', 'study.html', '2 of 2', 'popular ideas rejected by the test'],
  ['REST API', 'Gives the metrics to other systems, with keys, pages and safe retries.', 'api.html', '15', 'automatic tests'],
  ['n8n automations', 'Load the ads, watch the data and post the numbers of the day.', 'automations.html', '3', 'workflows ready to import'],
  ['Snowflake and Databricks', 'The same warehouse, written for two other platforms.', tree('08-cloud-warehouses'), '2', 'dialects, same totals in a local run'],
];
$('#parts').innerHTML = PARTS.map(([name, text, href, big, what]) => `<li><a href="${href}"><span><b>${name}</b><span>${text}</span></span><span class="result"><b>${big}</b><span>${what}</span></span></a></li>`).join('');

// The three models, with their real numbers from the gold layer
const BIKES = { Coalrunner: ['coalrunner', 'Low, black and loud. The one that sells itself.', 'A low black motorcycle beside a concrete wall'], Nightjar: ['nightjar', 'White-wall tires and a small tank, for short rides after dark.', 'A black motorcycle with white-wall tires on a dark road'], 'Long Mile': ['long-mile', 'Leather bags and wide fenders, for people who do not turn back.', 'A classic motorcycle with leather bags in a street market'] };
const YEAR = D.models.filter(r => r[0] > LAST - 365), units = YEAR.reduce((s, r) => s + r[2], 0);
$('#models').innerHTML = Core.MODELS.map(m => {
  const rows = YEAR.filter(r => r[1] === m), sold = rows.reduce((s, r) => s + r[2], 0), money = rows.reduce((s, r) => s + r[4], 0), [img, line, alt] = BIKES[m];
  return `<figure><img src="img/${img}.jpg" width="1000" height="666" loading="lazy" alt="${alt}"><figcaption><h3>${m}</h3><p>${line}</p><dl><div><dt>Motorcycles sold</dt><dd>${fmt(sold)}</dd></div><div><dt>Share of sales</dt><dd>${fmt(sold / units, 'pct')}</dd></div><div><dt>Average price</dt><dd>${fmt(money / sold, 'money')}</dd></div></dl></figcaption></figure>`;
}).join('');

const state = { ...PERIODS['Last 90 days'], metric: 'revenue', channel: null, line: null, model: null };
const current = () => state.metric;
const choose = (dim, v) => { state[dim] = state[dim] === v ? null : v; render(); };
$('#period').innerHTML = Object.keys(PERIODS).map(p => `<option value="${p}"${p === 'Last 90 days' ? ' selected' : ''}>${p}</option>`).join('');
function render() {
  const k = state.metric, dim = Object.keys(DIMS).find(d => DIMS[d][2] === METRICS[k].src);
  queue = [];
  $('#live h2').textContent = `${$('#period').value} at Dustmoor`;
  $('#panel').innerHTML = `<div class="panel"><div class="dials">${['show', 'winrate', 'oee'].map(dial).join('')}</div><div class="meters">${['revenue', 'sold', 'wins', 'spend'].map(meter).join('')}</div></div>
    <p class="note">${range(state)}. Select a gauge or a counter to change the charts. Changes compare with the period before. Green is better, yellow is about the same, red is worse.</p>
    <div class="grid">${trendCard(k)}${split(k, dim)}</div>`;
  mount();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-metric]'); if (!b) return; state.metric = b.dataset.metric; render(); $(`[data-metric="${state.metric}"]`).focus({ preventScroll: true }); });
$('#period').onchange = e => { Object.assign(state, PERIODS[e.target.value]); render(); };
let wide = innerWidth; addEventListener('resize', () => { if (innerWidth !== wide) { wide = innerWidth; clearTimeout(render.t); render.t = setTimeout(render, 200); } });
document.fonts.ready.then(render);
Engine.start($('#engine'));
