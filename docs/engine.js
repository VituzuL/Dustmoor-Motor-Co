// A working V-twin and clutch, drawn and moved by code. The parts follow real geometry: slider-crank pistons,
// a four-stroke cycle over two crank turns, and cams at half the crank speed.
// start() is the scene on the home page: rows go through the engine, the tests hold the clutch, the wheel moves the dashboard.
// The data health page uses the same scene with { full: true }: five incidents, two heartbeats and the message to the owner.
// strip() draws the tests as a heart monitor, one beat for each test.
const Engine = (() => {
  const RAD = Math.PI / 180, R = 40, ROD = 165, HEAD = -250, LIFT = 14, TILT = [-30, 30], out = 'stroke="#1e1e1c" stroke-width="2.5" stroke-linejoin="round"';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const STROKES = [['Intake', 'Bronze'], ['Compression', 'Silver'], ['Power', 'Gold'], ['Exhaust', 'Duplicates']];
  const cylinder = i => `<g transform="translate(330 430) rotate(${TILT[i]})">
    ${Array.from({ length: 9 }, (_, k) => `<rect x="-72" y="${-246 + k * 13}" width="144" height="7" rx="3" fill="#a59a84" ${out}/>`).join('')}
    <rect x="-59" y="-252" width="118" height="166" fill="#6f6658" ${out}/><rect x="-50" y="-252" width="100" height="170" fill="#24221f"/>
    <rect id="gas${i}" x="-50" y="-250" width="100" height="20"/>
    <g id="piston${i}"><path d="M-49 0 H49 V52 H24 V34 H-24 V52 H-49 Z" fill="#d8cbb3" ${out}/><path d="M-49 9 H49 M-49 17 H49" stroke="#1e1e1c" stroke-width="2.5"/></g>
    <path d="M-66 -252 H66 V-268 L52 -368 H-52 L-66 -268 Z" fill="#8a806d" ${out}/><path d="M-50 -266 L-40 -358 H40 L50 -266 Z" fill="#24221f"/><path d="M-50 -252 H50 V-262 H-50Z" fill="#b8ad97"/>
    ${['in', 'ex'].map((v, k) => { const x = k ? 24 : -24; return `<path id="${v}s${i}" fill="none" stroke="#d8cbb3" stroke-width="2.5"/><g id="${v}${i}"><path d="M${x - 16} -250 h32 l-13 -7 v-69 h-6 v69 Z" fill="#ece3d1" ${out}/><rect x="${x - 13}" y="-327" width="26" height="6" rx="2" fill="#ece3d1" ${out}/></g><g id="${v}c${i}" transform="translate(${x} -340)"><path d="M-10 -4 A11 11 0 1 1 10 -4 C10 6 5 26 0 26 C-5 26 -10 6 -10 -4Z" fill="${k ? '#c08a2e' : '#8fa9c4'}" ${out}/><circle r="3.5" fill="#1e1e1c"/></g>`; }).join('')}
    <path d="M-4 -292 h8 v34 h-8z" fill="#fff" ${out}/><path id="spark${i}" d="M0 -254 l-9 12 l7 -1 l-5 13 l14 -16 l-7 0 l5 -8z" fill="#fff3b0" opacity="0"/></g>`;
  const engine = `
    ${cylinder(0)}${cylinder(1)}<circle cx="330" cy="430" r="96" fill="#4b4338" ${out}/><circle cx="330" cy="430" r="82" fill="#24221f"/>
    <g id="crank" transform="translate(330 430)"><path d="M-16 -${R + 14} A16 16 0 0 1 16 -${R + 14} L30 8 A62 62 0 0 1 -30 8 Z" fill="#a59a84" ${out}/><path d="M-56 16 A58 58 0 0 0 56 16 Z" fill="#a59a84" ${out}/><circle r="14" fill="#ece3d1" ${out}/></g>
    ${[0, 1].map(i => `<g id="rod${i}"><path d="M-8 0 L-11 -${ROD} H11 L8 0Z" fill="#c9bda6" ${out}/><circle cy="-${ROD}" r="12" fill="#ece3d1" ${out}/><circle r="17" fill="${i ? '#c9bda6' : '#b3a78f'}" ${out}/></g>`).join('')}<circle id="pin" r="8" fill="#1e1e1c"/>`;
  const PLATES = 9, plate = k => `<g class="plate-${k}">${[0, 1].map(s => `<rect x="0" y="${s ? (k % 2 ? 214 : 220) : (k % 2 ? 72 : 60)}" width="11" height="${k % 2 ? 74 : 80}" fill="${k % 2 ? '#c3bdb0' : '#a5743a'}" ${out}/>`).join('')}</g>`;
  const clutch = `
    <rect x="10" y="156" width="112" height="48" fill="#8a806d" ${out}/><g id="shaftIn"></g>
    <path d="M120 44 H330 V58 H134 V302 H330 V316 H120 Z" fill="#6f6658" ${out}/><g id="basket"></g>
    <rect x="150" y="146" width="190" height="68" fill="#a59a84" ${out}/><rect x="340" y="156" width="170" height="48" fill="#8a806d" ${out}/><g id="shaftOut"></g>
    ${Array.from({ length: PLATES }, (_, k) => plate(k)).join('')}
    <g id="press"><path d="M0 64 H16 V146 H0Z M0 214 H16 V296 H0Z" fill="#ece3d1" ${out}/></g><path id="springs" fill="none" stroke="#d8cbb3" stroke-width="3.5"/><path d="M356 58 h12 v88 h-12z M356 214 h12 v88 h-12z" fill="#6f6658" ${out}/>`;
  const zig = (x, y0, y1, w, n) => { let d = `M${x} ${y0}`; for (let i = 1; i <= n; i++) d += ` L${x + (i % 2 ? w : -w)} ${y0 + (y1 - y0) * (i - .5) / n}`; return d + ` L${x} ${y1}`; };
  const stripes = (x, w, cy, r, phi, n) => Array.from({ length: n }, (_, i) => { const a = phi + i * 2 * Math.PI / n; return Math.cos(a) > 0 ? `<rect x="${x}" y="${cy + r * Math.sin(a) - 1.5}" width="${w}" height="3" fill="#1e1e1c" opacity="${(.25 + .6 * Math.cos(a)).toFixed(2)}"/>` : ''; }).join('');
  const at = id => document.getElementById(id), move = (id, t) => at(id).setAttribute('transform', t), put = (id, text) => { if (at(id).dataset.is !== text) at(id).dataset.is = at(id).textContent = text; };

  // Moves every engine part to the crank angle. A dead cylinder gets no spark.
  function pose(theta, dead = -1) {
    const pin = [330 + R * Math.sin(theta * RAD), 430 - R * Math.cos(theta * RAD)]; let first;
    move('crank', `translate(330 430) rotate(${theta % 360})`); at('pin').setAttribute('cx', pin[0]); at('pin').setAttribute('cy', pin[1]);
    TILT.forEach((tilt, i) => {
      const a = (theta - tilt) * RAD, s = R * Math.cos(a) + Math.sqrt(ROD ** 2 - (R * Math.sin(a)) ** 2), crown = -(s + 27);
      const cycle = ((theta - tilt + i * 360) % 720 + 720) % 720, stroke = Math.floor(cycle / 180), part = (cycle % 180) / 180;
      move('piston' + i, `translate(0 ${crown})`);
      const wrist = [330 + s * Math.sin(tilt * RAD), 430 - s * Math.cos(tilt * RAD)];
      move('rod' + i, `translate(${pin[0]} ${pin[1]}) rotate(${Math.atan2(wrist[0] - pin[0], pin[1] - wrist[1]) / RAD})`);
      const gas = at('gas' + i); gas.setAttribute('height', Math.max(0, crown - HEAD));
      gas.setAttribute('fill', ['#5f7f9e', '#7d9cb9', i === dead ? '#4d4740' : '#e8772e', '#6d655a'][stroke]); gas.setAttribute('opacity', [.55, .55 + .4 * part, 1 - .55 * part, .8 - .4 * part][stroke]);
      at('spark' + i).setAttribute('opacity', i !== dead && cycle > 345 && cycle < 385 ? 1 : 0);
      [['in', 0, -24], ['ex', 3, 24]].forEach(([v, on, x]) => {
        const lift = stroke === on ? LIFT * Math.sin(Math.PI * part) ** 2 : 0;
        move(v + i, `translate(0 ${lift})`); at(v + 's' + i).setAttribute('d', zig(x, -268, -321 + lift, 9, 7));
        move(v + 'c' + i, `translate(${x} -340) rotate(${(cycle - (on * 180 + 90)) / 2})`);
      });
      if (i === 0) first = stroke;
    });
    return first; // the stroke of the rear cylinder
  }
  function poseClutch(grip, inPhi, outPhi) {
    const gap = (1 - grip) * 7, x0 = 158;
    for (let k = 0; k < PLATES; k++) document.querySelector('.plate-' + k).setAttribute('transform', `translate(${x0 + k * (11.6 + gap)} 0)`);
    const px = x0 + PLATES * (11.6 + gap) + 1; move('press', `translate(${px} 0)`);
    at('springs').setAttribute('d', [104, 256].map(y => { let d = `M${px + 16} ${y}`; for (let i = 1; i <= 9; i++) d += ` L${px + 16 + (356 - px - 16) * (i - .5) / 9} ${y + (i % 2 ? 13 : -13)}`; return d + ` L356 ${y}`; }).join(' '));
    at('shaftIn').innerHTML = stripes(12, 106, 180, 23, inPhi, 6); at('basket').innerHTML = stripes(121, 12, 180, 134, inPhi, 16); at('shaftOut').innerHTML = stripes(342, 166, 180, 23, outPhi, 6);
  }

  // ---- The scene on the home page. It has one layout for a wide screen and one for a phone.
  const WIDE = { box: [1240, 556], engine: [350, 405, .88], clutch: [425, 405, .62], wheel: [985, 405, 100], pipe: 205, port: 168, road: [[350, 480], [350, 525], [1212, 525], [1212, 262]], gate: 568, panel: [610, 14, 618, 240], font: 20 };
  const TALL = { box: [560, 1030], engine: [275, 330, .78], clutch: [8, 566, .58], wheel: [440, 566, 80], pipe: 153, port: 114, road: [[275, 400], [275, 430], [26, 430], [26, 676], [536, 676], [536, 732]], gate: 190, panel: [6, 732, 548, 292], font: 25 };
  const DAYS = 31, DAY = 1.6, PER_DOT = 12, CAP = 60, SPEED = 115;
  const TEXT = {
    drive: ['In gear.', 'Good rows go through the tests, and the dashboard moves every day.'],
    neutral: ['Neutral.', 'A test failed, so the clutch opened. The engine runs free, new days wait in line, and the dashboard keeps its last good day.'],
    warned: ['Still in gear.', 'This test only warns. The dashboard keeps moving, and the owner gets a message.'],
    fixed: ['Back in gear.', 'The data is fixed. The days in line go through, and the dashboard catches up.'],
  };
  // Each incident of 06-data-health: what a rider would notice, and what the owner must do
  const SIGNS = {
    'Ad connector sent a day twice': ['The engine is flooded.', 'The same fuel came in twice.', 'Delete the repeated day and load it once.'],
    'Tracking tags were removed': ['A valve is tapping.', 'The motorcycle still rides, but someone must listen to it.', 'Put the campaign tags back on the new page.'],
    'A new channel has no mapping': ['There is dirt in the fuel.', 'These rows come from a channel that nobody mapped, and the engine does not know that yet.', 'Add the new channel to the mapping table.'],
    'Gold stopped refreshing': ['The chain came off.', 'The engine turns, but nothing reaches the wheel.', 'Run the gold job again.'],
    'The CRM deleted leads': ['A part is missing.', 'Bookings point to leads that are gone.', 'Restore the deleted leads from the bronze copy.'],
  };
  // The sound of a V-twin at idle: two spikes with an uneven gap
  const wave = { good: [[0, 0], [.2, 0], [.25, 14], [.31, -108], [.37, 46], [.42, 0], [.56, 0], [.61, -62], [.66, 24], [.71, 0], [1, 0]], warn: [[0, 0], [.24, 0], [.31, -30], [.38, 12], [.44, 0], [.7, 0], [.75, -9], [.8, 0], [1, 0]], bad: [[0, 0], [1, 0]] };
  const height = (k, x) => { const p = wave[k], i = Math.max(1, p.findIndex(q => q[0] >= x)), [a, b] = [p[i - 1], p[i]]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); };
  const kind = c => c.ok ? 'good' : c.severity === 'critical' ? 'bad' : 'warn';
  const strip = list => `<svg class="strip" viewBox="0 0 900 170" preserveAspectRatio="none" role="img" aria-label="A heart monitor where each beat is one data test">${list.map((c, i) => `<g class="${kind(c)}"><title>${c.name}</title><path d="M${wave[kind(c)].map(([x, y]) => `${((i + x) * 900 / list.length).toFixed(1)} ${115 + y}`).join(' L')}" vector-effect="non-scaling-stroke"/></g>`).join('')}</svg>`;
  function start(el, { full = false } = {}) {
    const L = innerWidth > 900 ? WIDE : TALL, [W, H] = L.box, [cx, cy, cs] = L.clutch, [wx, wy, wr] = L.wheel, [px, py, pw, ph] = L.panel, fs = L.font, wide = L === WIDE;
    const leads = Array.from({ length: DAYS }, (_, i) => Core.value('leads', { a: Core.LAST - DAYS + 1 + i, b: Core.LAST - DAYS + 1 + i })), top = Math.max(...leads);
    const incident = name => { const x = Core.D.health.incidents.find(i => i.name === name), c = x.checks.find(c => !c.ok); return { name, test: c.name, rows: c.bad_rows, warns: c.severity !== 'critical', sign: SIGNS[name] }; }; // the real result of that test
    let now = incident('A new channel has no mapping');
    const track = [[0, L.pipe], [L.port, L.pipe], ...L.road], leg = track.slice(1).map((p, i) => i === 1 ? 60 : Math.hypot(p[0] - track[i][0], p[1] - track[i][1]));
    const total = leg.reduce((a, b) => a + b), S1 = leg[0], S2 = S1 + leg[1];
    const turn = L.road.findIndex((p, i) => i && L.road[i - 1][1] === p[1] && L.gate > Math.min(p[0], L.road[i - 1][0]) && L.gate < Math.max(p[0], L.road[i - 1][0]) && p[0] > L.road[i - 1][0]) + 2;
    const S3 = leg.slice(0, turn - 1).reduce((a, b) => a + b, 0) + L.gate - track[turn - 1][0], gateY = track[turn][1];
    const spot = (s, lane) => { let i = 0; while (i < leg.length - 1 && s > leg[i]) s -= leg[i++]; const [a, b] = [track[i], track[i + 1]], k = s / leg[i], flat = a[1] === b[1]; return [a[0] + (b[0] - a[0]) * k + (flat ? 0 : lane), a[1] + (b[1] - a[1]) * k + (flat ? lane : 0)]; };
    const poly = pts => 'M' + pts.map(p => p.join(' ')).join(' L'), text = (x, y, t, more = '') => `<text x="${x}" y="${y}" ${more}>${t}</text>`;
    const bx = px + 22, bw = pw - 44, base = py + ph - 18, tall = ph * .42;

    const head = `<header><div><h2>Bad data pulls the clutch</h2><p>A clutch cuts the engine from the wheel, so the engine can run free and does not stall. My data tests do the same between the warehouse and the dashboard.</p></div><div class="go"><button class="act" id="lever"></button><a class="pill" href="health.html">See the full simulation</a></div></header>`;
    const stage = `<svg class="scene" viewBox="0 0 ${W} ${H}" font-size="${fs}" role="img" aria-label="Rows of data enter a V-twin engine, pass a clutch and reach a dashboard. When a test fails, the clutch opens and only the dashboard stops.">
        <path d="${poly([[0, L.pipe], [L.port, L.pipe]])}" stroke="#5a5145" stroke-width="44"/><path d="${poly([[0, L.pipe], [L.port, L.pipe]])}" stroke="#1a1917" stroke-width="38"/>
        <path d="${poly(L.road)}" fill="none" stroke="#5a5145" stroke-width="44" stroke-linejoin="round"/><path d="${poly(L.road)}" fill="none" stroke="#1a1917" stroke-width="38" stroke-linejoin="round"/>
        <path id="raw" class="rows" stroke="#a59a84"/><path id="clean" class="rows" stroke="#4a8fdc"/><path id="lost" class="rows bad"/>
        <g id="spin"><circle r="${wr - 9}" fill="none" stroke="#141312" stroke-width="20"/><circle r="${wr - 22}" fill="none" stroke="#a59a84" stroke-width="5"/>${Array.from({ length: 18 }, (_, i) => `<path d="M0 12 L0 ${wr - 24}" transform="rotate(${i * 20})" stroke="#8a806d" stroke-width="1.8"/>`).join('')}<circle r="38" fill="#6f6658" ${out}/>${[0, 72, 144, 216, 288].map(d => `<circle cy="-24" r="6" fill="#24221f" transform="rotate(${d})"/>`).join('')}<circle r="10" fill="#ece3d1" ${out}/></g>
        <g transform="translate(${cx} ${cy - 180 * cs}) scale(${cs})">${clutch}</g>
        <path id="chain" d="M${cx + 512 * cs} ${cy - 20} L${wx} ${wy - 38} M${wx} ${wy + 38} L${cx + 512 * cs} ${cy + 20}" fill="none" stroke="#b8ad97" stroke-width="7" stroke-dasharray="9 5"/><circle cx="${cx + 512 * cs}" cy="${cy}" r="20" fill="#6f6658" ${out}/><circle cx="${cx + 512 * cs}" cy="${cy}" r="6" fill="#ece3d1"/>
        <g transform="translate(${L.engine[0] - 330 * L.engine[2]} ${L.engine[1] - 430 * L.engine[2]}) scale(${L.engine[2]})"><defs><radialGradient id="glow"><stop offset="0" stop-color="var(--beat)" stop-opacity=".7"/><stop offset="1" stop-color="var(--beat)" stop-opacity="0"/></radialGradient></defs><circle id="aura" cx="330" cy="300" r="235" fill="url(#glow)"/><g id="muscle">${engine}</g></g>
        <g id="gate"><rect x="${L.gate - 5}" y="${gateY - 26}" width="10" height="52" rx="2"/></g>
        ${text(wide ? 12 : 6, wide ? L.pipe - 32 : 56, 'New rows')}${text(cx + 124 * cs, cy - 150 * cs, 'Clutch: the tests')}${text(wx, wy - wr - 8, wide ? 'Wheel: the dashboard' : 'Wheel', 'text-anchor="middle"')}
        ${wide ? STROKES.map(([a, b], i) => `<g id="stroke${i}" class="stroke"><rect x="1" y="${352 + i * 36}" width="236" height="32"/>${text(12, 374 + i * 36, a, 'font-size="18"')}${text(136, 374 + i * 36, b, 'font-size="18" font-weight="600"')}</g>`).join('') : ''}
        <rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="10" fill="#1a1917" stroke="#7d7362" stroke-width="2"/>
        ${text(bx, py + fs * 1.75, 'Leads this month')}<text id="count" x="${bx}" y="${py + fs * 4.2}" class="big" font-size="${fs * 2.3}"></text>
        <text id="upto" x="${bx + bw}" y="${py + fs * 1.75}" text-anchor="end"></text><text id="fresh" x="${bx + bw}" y="${py + fs * 3.3}" text-anchor="end" font-weight="600"></text><g id="bars"></g></svg>
      <p class="key"><span><i style="background:#4a8fdc;border-radius:50%"></i>${full ? 'Good rows' : `Good rows. One dot is about ${PER_DOT} leads.`}</span><span><i style="background:var(--bad)"></i>Rows with a problem</span><span><i style="border:2px dashed var(--warn)"></i>Days that wait in line</span><button class="link" id="ignition"></button></p>`;
    const say = '<p class="say" id="say" aria-live="polite"></p>';
    const gears = `<dl class="gears"><div><dt>Engine</dt><dd id="rpm"></dd><dd>Copies new rows, removes duplicates and makes names standard. It never waits for a dashboard.</dd></div><div><dt>Clutch</dt><dd id="grip"></dd><dd id="why"></dd></div><div><dt>Wheel</dt><dd id="mph"></dd><dd id="shows"></dd></div></dl>`;
    const monitor = (id, title) => `<div class="beat" id="${id}"><b>${title}</b><span id="${id}say"></span><svg viewBox="0 0 160 150" preserveAspectRatio="none" aria-hidden="true"><path vector-effect="non-scaling-stroke"/></svg></div>`;
    el.innerHTML = full ? `<div class="stage">${say}${stage}</div><aside>${monitor('in', 'Data arrives')}${monitor('go', 'Dashboards refresh')}
      <div class="slack"><ol class="route" id="route"><li>Test</li><li>n8n</li><li>Slack</li></ol><div id="chat" aria-live="polite"></div></div></aside>` : head + stage + say + gears;

    let theta = 20, phi = 0, grip = 1, coupled = 1, mode = 'drive', dots = [], next = 13, published = 12, clock = 0, seen = null, running = !still, frame = 0, last = 0, tour = still || full ? 3 : 0, wait = 0, pulse = 0, beats = { in: [], go: [] }, later = [], waiting = 0; const face = typeof GASKET === 'string' ? GASKET : '';
    const open = () => mode === 'neutral';
    function feed(bad) {
      if (dots.length > CAP) return dots.at(-1).days.push(next++);
      const n = Math.max(1, Math.round(leads[next % DAYS] / PER_DOT)), m = bad ? Math.min(8, Math.max(3, Math.round(now.rows / PER_DOT))) : 0;
      for (let i = 0; i < n + m; i++) dots.push({ s: -13 * Math.floor(i / 3), lane: 11 * (i % 3 - 1), bad: i < m, days: i === n + m - 1 ? [next] : [] });
      next++;
    }
    function set(m) {
      mode = m; const [a, b] = m === 'enter' ? now.sign : TEXT[m]; at('say').innerHTML = `<b>${a}</b> <span>${b}</span>`;
      if (!full) { at('lever').textContent = m === 'neutral' ? 'Fix the data, release the clutch' : 'Send bad rows'; at('lever').disabled = m === 'enter' || m === 'fixed'; }
      else if (m === 'neutral' || m === 'warned') alarm(); else if (m === 'fixed') { document.querySelectorAll('#chat article p:nth-of-type(n+2), #mend').forEach(x => x.remove()); chat(`<p>The test “${now.test}” passes again.</p><p>${now.warns ? 'The valve is quiet.' : 'I closed the clutch, and the dashboards catch up.'}</p>`, 'fine'); }
    }
    // The alert: the test fails, n8n reads the result, and Gasket writes to the owner.
    const after = (t, f) => later.push([t, f]), light = n => [...at('route').children].forEach((li, i) => li.classList.toggle('on', i < n));
    const chat = (html, tone) => at('chat').insertAdjacentHTML('beforeend', `<article class="${tone}">${face}<div><b>Gasket</b>${html}</div></article>`);
    function alarm() {
      const x = now; later = []; light(1); after(.8, () => light(2)); after(1.6, () => { light(3); at('chat').innerHTML = '<p class="typing">Gasket is writing…</p>'; });
      after(3, () => {
        at('chat').innerHTML = ''; chat(`<p>${x.warns ? 'Boss, a valve is tapping.' : 'Boss, I opened the clutch.'} The test “${x.test}” failed.</p><p>${x.warns ? 'The dashboards still refresh.' : `New data still arrives, but the dashboards stay on ${date(passed())}.`}</p><p><strong>What to do:</strong> <span>${x.sign[2]}</span></p><button class="act" id="mend">${x.warns ? 'Fix the data' : 'Fix the data, release the clutch'}</button>`, x.warns ? 'warn' : 'bad');
        at('mend').onclick = () => { mend(); settle(); };
      });
    }
    const date = (day = published) => Core.date(Core.LAST - DAYS + 1 + day % DAYS);
    const passed = () => dots.reduce((m, d) => d.s > S3 && d.days.length ? Math.max(m, d.days.at(-1)) : m, published); // the last day that went through the tests
    function step(dt) {
      if ((clock += dt) > DAY) { clock -= DAY; feed(); }
      grip += ((open() ? 0 : 1) - grip) * Math.min(1, dt * 9); coupled += ((grip > .8 ? 1 : 0) - coupled) * Math.min(1, dt * 2.6);
      theta += 150 * dt; phi += 150 * dt * coupled * .6;
      pulse = (pulse + dt / .8) % 1; later = later.filter(x => (x[0] -= dt) > 0 || x[1]()); // each beat takes 0.8 s
      if (full) for (const [k, v] of [['in', 'good'], ['go', open() ? 'bad' : mode === 'warned' ? 'warn' : 'good']]) { // two heartbeats: data that arrives, data that reaches the dashboards
        beats[k].push(height(v, pulse)); if (beats[k].length > 160) beats[k].shift(); at(k).dataset.kind = v; }
      let k = 0, line = 0;
      for (const d of dots) {
        const before = d.s <= S3, slot = S3 - 12 - 13 * Math.floor(k / 3);
        let to = d.s + SPEED * dt * (d.s > S1 && d.s < S2 ? .7 : mode === 'fixed' ? 2.2 : 1);
        if (before && k++ >= 0 && open()) { to = Math.max(d.s, Math.min(to, slot)); if (d.s > S2) line += d.days.length; }
        if (before && d.bad && to >= S3 - 14 && mode === 'enter') { set(now.warns ? 'warned' : 'neutral'); wait = 0; }
        d.s = to;
      }
      dots = dots.filter(d => { if (d.s >= total && d.days.length) published = d.days.at(-1); return d.s < total; });
      if (mode === 'fixed' && next - published < 5) set('drive');
      waiting = line;
      // Once per visit the scene shows the whole story by itself. A click takes over.
      wait += dt; if (tour === 0 && wait > 5) { tour = 1; send(); } else if (tour === 1 && open() && wait > 8) { tour = 2; mend(); }
    }
    function draw() {
      const stroke = pose(theta); poseClutch(grip, theta * RAD / 2.2, phi * RAD * 1.4);
      if (wide) STROKES.forEach((_, i) => at('stroke' + i).classList.toggle('on', i === stroke));
      move('spin', `translate(${wx} ${wy}) rotate(${phi})`); at('chain').setAttribute('stroke-dashoffset', -phi * RAD * 38 % 14);
      const d = { raw: '', clean: '', lost: '' };
      for (const p of dots) if (p.s >= 0 && (p.s < S1 || p.s > S2)) { const [x, y] = spot(p.s, p.lane); d[p.bad ? 'lost' : p.s < S1 ? 'raw' : 'clean'] += `M${x.toFixed(1)} ${y.toFixed(1)}h.01`; }
      for (const k in d) at(k).setAttribute('d', d[k]);
      const shut = open(), line = waiting, tone = shut ? 'bad' : mode === 'warned' ? 'warn' : 'good', near = Math.exp(-(((pulse - .31) / .08) ** 2)), beat = still ? 0 : near + .55 * Math.exp(-(((pulse - .61) / .08) ** 2));
      el.style.setProperty('--beat', `var(--${tone})`); at('aura').setAttribute('opacity', .12 + (still ? .3 : .6 * near)); // one glow per beat, so it never flashes fast
      move('muscle', `translate(${tone === 'warn' && !still ? 3 * Math.sin(theta / 9) : 0} 0) translate(330 330) scale(${1 + .03 * beat}) translate(-330 -330)`); at('gate').setAttribute('class', shut ? 'shut' : ''); at('gate').setAttribute('transform', `translate(0 ${-46 * grip})`);
      if (full) {
        for (const k in beats) at(k).querySelector('path').setAttribute('d', 'M' + beats[k].map((y, x) => `${x} ${(100 + y * .8).toFixed(1)}`).join(' L'));
        put('insay', 'New data keeps coming'); put('gosay', shut ? `Stopped since ${date(passed()).replace(/, \d+$/, '')}` : tone === 'warn' ? 'Weak, with a warning' : 'On time');
      } else {
        put('rpm', running || still ? '900 rpm' : '0 rpm'); put('mph', `${running || still ? Math.round(12 * coupled) : 0} mph`); put('grip', shut ? 'Open' : 'Closed');
        put('why', shut ? `The test “${now.test}” found ${now.rows} bad rows.` : `All ${Core.D.health.baseline.length} tests pass.`);
        put('shows', shut ? 'The dashboard keeps the last good day.' : 'The dashboard moves to the next day.');
      }
      const key = `${published} ${line} ${shut}`; if (key === seen) return; seen = key;
      const c = published - published % DAYS, day = published % DAYS, w = bw / DAYS;
      put('count', Core.fmt(leads.slice(0, day + 1).reduce((a, b) => a + b, 0))); put('upto', date());
      put('fresh', shut ? (line > 1 ? `${line} days wait in line` : 'Last good version') : mode === 'fixed' ? 'Catching up' : 'Up to date'); at('fresh').setAttribute('fill', shut ? '#f0c04a' : '#5cc27a');
      at('bars').innerHTML = leads.map((v, i) => { const h = v / top * tall, on = i <= day, held = !on && shut && i <= day + line; return `<rect x="${bx + i * w}" y="${base - h}" width="${w - 4}" height="${h}" ${on ? 'fill="#4a8fdc"' : held ? 'fill="none" stroke="#f0c04a" stroke-width="2" stroke-dasharray="4 3"' : 'fill="#2b2823"'}/>`; }).join('');
    }
    const skip = seconds => { for (let t = 0; t < seconds; t += 1 / 30) step(1 / 30); };
    function send(name) {
      if (full) { now = incident(name); later = []; light(0); at('chat').innerHTML = '<p class="quiet">No message yet. The bad rows are inside the engine.</p>'; } else if (mode !== 'drive') return;
      dots = dots.filter(d => d.s >= 0); dots.forEach(d => { d.bad = false; }); clock = 0; feed(true); set('enter');
    }
    function mend() { dots.forEach(d => { d.bad = false; }); set('fixed'); }
    function calm() { if (mode !== 'drive') mend(); later = []; light(0); at('chat').innerHTML = '<p class="quiet">No messages. When a test fails, Gasket writes here.</p>'; }
    // A click must show its result, also when the engine is off or the reader asked for less motion.
    function settle() { if (still) { skip(12); published = passed(); draw(); } else if (!running) { running = true; label(); wake(); } }
    // Small steps keep the story at the same speed on a slow computer.
    function tick(t) { let dt = Math.min(.25, (t - last) / 1000 || 0); last = t; while (dt > 0) { step(Math.min(dt, 1 / 30)); dt -= 1 / 30; } draw(); frame = running ? requestAnimationFrame(tick) : 0; }
    const wake = () => { if (!frame && running) { last = performance.now(); frame = requestAnimationFrame(tick); } }, rest = () => { cancelAnimationFrame(frame); frame = 0; };
    const label = () => { at('ignition').textContent = running ? 'Stop the engine' : 'Start the engine'; };
    at('ignition').hidden = still; at('ignition').onclick = () => { running = !running; tour = 3; label(); running ? wake() : (rest(), draw()); };
    if (!full) at('lever').onclick = () => { tour = 3; open() ? mend() : send(); settle(); }; else calm();
    set('drive'); label(); const kept = tour; tour = 3; skip(9); tour = kept; wait = 0; draw();
    const eye = new IntersectionObserver(([e]) => e.isIntersecting ? wake() : rest(), { rootMargin: '-25% 0px' }); eye.observe(el); // it runs while any part is near the middle of the screen
    if (!start.sized) { start.sized = true; let was = innerWidth > 900; addEventListener('resize', () => { if (innerWidth > 900 !== was) { was = !was; start.stop(); start(el, { full }); } }); }
    start.stop = () => { eye.disconnect(); running = false; rest(); };
    start.go = name => { name ? send(name) : calm(); settle(); };
    return name => start.go(name); // a new layout after a resize replaces start.go
  }

  return { start, strip };
})();
