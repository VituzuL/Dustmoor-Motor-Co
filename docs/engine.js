// A working V-twin and clutch, drawn and moved by code. The parts follow real geometry: slider-crank pistons,
// a four-stroke cycle over two crank turns, and cams at half the crank speed. Scrolling opens the throttle.
const Engine = (() => {
  const RAD = Math.PI / 180, R = 40, ROD = 165, HEAD = -250, LIFT = 14, TILT = [-30, 30], out = 'stroke="#1e1e1c" stroke-width="2.5" stroke-linejoin="round"';
  const STROKES = [['Intake', 'Bronze', 'Raw data comes in, exactly as the source sent it.'], ['Compression', 'Silver', 'Duplicates go out. Names and types become one standard.'], ['Power', 'Gold', 'Clean numbers push the company forward.'], ['Exhaust', 'Checks', 'Bad data leaves before anyone reads it.']];
  const cylinder = i => `<g transform="translate(330 430) rotate(${TILT[i]})">
    ${Array.from({ length: 9 }, (_, k) => `<rect x="-72" y="${-246 + k * 13}" width="144" height="7" rx="3" fill="#a59a84" ${out}/>`).join('')}
    <rect x="-59" y="-252" width="118" height="166" fill="#6f6658" ${out}/><rect x="-50" y="-252" width="100" height="170" fill="#24221f"/>
    <rect id="gas${i}" x="-50" y="-250" width="100" height="20"/>
    <g id="piston${i}"><path d="M-49 0 H49 V52 H24 V34 H-24 V52 H-49 Z" fill="#d8cbb3" ${out}/><path d="M-49 9 H49 M-49 17 H49" stroke="#1e1e1c" stroke-width="2.5"/></g>
    <path d="M-66 -252 H66 V-268 L52 -368 H-52 L-66 -268 Z" fill="#8a806d" ${out}/><path d="M-50 -266 L-40 -358 H40 L50 -266 Z" fill="#24221f"/><path d="M-50 -252 H50 V-262 H-50Z" fill="#b8ad97"/>
    ${['in', 'ex'].map((v, k) => { const x = k ? 24 : -24; return `<path id="${v}s${i}" fill="none" stroke="#d8cbb3" stroke-width="2.5"/><g id="${v}${i}"><path d="M${x - 16} -250 h32 l-13 -7 v-69 h-6 v69 Z" fill="#ece3d1" ${out}/><rect x="${x - 13}" y="-327" width="26" height="6" rx="2" fill="#ece3d1" ${out}/></g><g id="${v}c${i}" transform="translate(${x} -340)"><path d="M-10 -4 A11 11 0 1 1 10 -4 C10 6 5 26 0 26 C-5 26 -10 6 -10 -4Z" fill="${k ? '#c08a2e' : '#8fa9c4'}" ${out}/><circle r="3.5" fill="#1e1e1c"/></g>`; }).join('')}
    <path d="M-4 -292 h8 v34 h-8z" fill="#fff" ${out}/><path id="spark${i}" d="M0 -254 l-9 12 l7 -1 l-5 13 l14 -16 l-7 0 l5 -8z" fill="#fff3b0" opacity="0"/></g>`;
  const engine = `<svg viewBox="60 66 540 474" role="img" aria-label="Cutaway of a V-twin engine. Two pistons turn one crank while cams open the valves.">
    ${cylinder(0)}${cylinder(1)}<circle cx="330" cy="430" r="96" fill="#4b4338" ${out}/><circle cx="330" cy="430" r="82" fill="#24221f"/>
    <g id="crank" transform="translate(330 430)"><path d="M-16 -${R + 14} A16 16 0 0 1 16 -${R + 14} L30 8 A62 62 0 0 1 -30 8 Z" fill="#a59a84" ${out}/><path d="M-56 16 A58 58 0 0 0 56 16 Z" fill="#a59a84" ${out}/><circle r="14" fill="#ece3d1" ${out}/></g>
    ${[0, 1].map(i => `<g id="rod${i}"><path d="M-8 0 L-11 -${ROD} H11 L8 0Z" fill="#c9bda6" ${out}/><circle cy="-${ROD}" r="12" fill="#ece3d1" ${out}/><circle r="17" fill="${i ? '#c9bda6' : '#b3a78f'}" ${out}/></g>`).join('')}<circle id="pin" r="8" fill="#1e1e1c"/></svg>`;
  const PLATES = 9, plate = k => `<g class="plate-${k}">${[0, 1].map(s => `<rect x="0" y="${s ? (k % 2 ? 214 : 220) : (k % 2 ? 72 : 60)}" width="11" height="${k % 2 ? 74 : 80}" fill="${k % 2 ? '#c3bdb0' : '#a5743a'}" ${out}/>`).join('')}</g>`;
  const clutch = `<svg viewBox="0 30 520 300" role="img" aria-label="Cross-section of a clutch. The plates press together to pass the turn, or separate to stop it.">
    <rect x="10" y="156" width="112" height="48" fill="#8a806d" ${out}/><g id="shaftIn"></g>
    <path d="M120 44 H330 V58 H134 V302 H330 V316 H120 Z" fill="#6f6658" ${out}/><g id="basket"></g>
    <rect x="150" y="146" width="190" height="68" fill="#a59a84" ${out}/><rect x="340" y="156" width="170" height="48" fill="#8a806d" ${out}/><g id="shaftOut"></g>
    ${Array.from({ length: PLATES }, (_, k) => plate(k)).join('')}
    <g id="press"><path d="M0 64 H16 V146 H0Z M0 214 H16 V296 H0Z" fill="#ece3d1" ${out}/></g><path id="springs" fill="none" stroke="#d8cbb3" stroke-width="3.5"/><path d="M356 58 h12 v88 h-12z M356 214 h12 v88 h-12z" fill="#6f6658" ${out}/></svg>`;
  const zig = (x, y0, y1, w, n) => { let d = `M${x} ${y0}`; for (let i = 1; i <= n; i++) d += ` L${x + (i % 2 ? w : -w)} ${y0 + (y1 - y0) * (i - .5) / n}`; return d + ` L${x} ${y1}`; };
  const stripes = (x, w, cy, r, phi, n) => Array.from({ length: n }, (_, i) => { const a = phi + i * 2 * Math.PI / n; return Math.cos(a) > 0 ? `<rect x="${x}" y="${cy + r * Math.sin(a) - 1.5}" width="${w}" height="3" fill="#1e1e1c" opacity="${(.25 + .6 * Math.cos(a)).toFixed(2)}"/>` : ''; }).join('');

  let theta = 20, wheel = 0, rev = 0, grip = 1, coupled = 1, running = !matchMedia('(prefers-reduced-motion: reduce)').matches, held = false, last = 0, frame = 0, active = -1, turning = running ? 150 : 0, linked = null;
  const at = id => document.getElementById(id), move = (id, t) => at(id).setAttribute('transform', t);
  function draw() {
    const pin = [330 + R * Math.sin(theta * RAD), 430 - R * Math.cos(theta * RAD)];
    move('crank', `translate(330 430) rotate(${theta % 360})`); at('pin').setAttribute('cx', pin[0]); at('pin').setAttribute('cy', pin[1]);
    TILT.forEach((tilt, i) => {
      const a = (theta - tilt) * RAD, s = R * Math.cos(a) + Math.sqrt(ROD ** 2 - (R * Math.sin(a)) ** 2), crown = -(s + 27);
      const cycle = ((theta - tilt + i * 360) % 720 + 720) % 720, stroke = Math.floor(cycle / 180), part = (cycle % 180) / 180;
      move('piston' + i, `translate(0 ${crown})`);
      const wrist = [330 + s * Math.sin(tilt * RAD), 430 - s * Math.cos(tilt * RAD)];
      move('rod' + i, `translate(${pin[0]} ${pin[1]}) rotate(${Math.atan2(wrist[0] - pin[0], pin[1] - wrist[1]) / RAD})`);
      const gas = at('gas' + i); gas.setAttribute('height', Math.max(0, crown - HEAD));
      gas.setAttribute('fill', ['#5f7f9e', '#7d9cb9', '#e8772e', '#6d655a'][stroke]); gas.setAttribute('opacity', [.55, .55 + .4 * part, 1 - .55 * part, .8 - .4 * part][stroke]);
      at('spark' + i).setAttribute('opacity', cycle > 345 && cycle < 385 ? 1 : 0);
      [['in', 0, -24], ['ex', 3, 24]].forEach(([v, on, x]) => {
        const lift = stroke === on ? LIFT * Math.sin(Math.PI * part) ** 2 : 0;
        move(v + i, `translate(0 ${lift})`); at(v + 's' + i).setAttribute('d', zig(x, -268, -321 + lift, 9, 7));
        move(v + 'c' + i, `translate(${x} -340) rotate(${(cycle - (on * 180 + 90)) / 2})`);
      });
      if (i === 0 && stroke !== active) { active = stroke; document.querySelectorAll('.strokes li').forEach((li, k) => li.classList.toggle('on', k === stroke)); }
    });
    const gap = (1 - grip) * 7, x0 = 158, inPhi = theta * RAD / 2.2, outPhi = wheel * RAD * 1.4;
    for (let k = 0; k < PLATES; k++) document.querySelector('.plate-' + k).setAttribute('transform', `translate(${x0 + k * (11.6 + gap)} 0)`);
    const px = x0 + PLATES * (11.6 + gap) + 1; move('press', `translate(${px} 0)`);
    at('springs').setAttribute('d', [104, 256].map(y => { let d = `M${px + 16} ${y}`; for (let i = 1; i <= 9; i++) d += ` L${px + 16 + (356 - px - 16) * (i - .5) / 9} ${y + (i % 2 ? 13 : -13)}`; return d + ` L356 ${y}`; }).join(' '));
    at('shaftIn').innerHTML = stripes(12, 106, 180, 23, inPhi, 6); at('basket').innerHTML = stripes(121, 12, 180, 134, inPhi, 16);
    at('shaftOut').innerHTML = stripes(342, 166, 180, 23, outPhi, 6);
    const rpm = turning * 6, mph = turning * coupled * .08, on = coupled > .5;
    at('rpm').textContent = Math.round(rpm / 50) * 50 + ' rpm'; at('mph').textContent = Math.round(mph) + ' mph';
    if (on !== linked) { linked = on; at('fresh').textContent = on ? 'The dashboard shows the new data.' : 'The dashboard waits, and keeps the last good version.'; }
  }
  function tick(now) {
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    rev *= Math.exp(-dt * 1.6); grip += ((held ? 0 : 1) - grip) * Math.min(1, dt * 9);
    const speed = running ? 150 + 620 * rev : 0; coupled += ((grip > .8 ? 1 : 0) - coupled) * Math.min(1, dt * 2.2);
    turning = speed; theta += speed * dt; wheel += speed * dt * .32 * coupled;
    draw();
    frame = running || Math.abs(grip - (held ? 0 : 1)) > .01 ? requestAnimationFrame(tick) : 0;
  }
  const wake = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };
  function start(el) {
    el.innerHTML = `<div class="cutaway"><figure>${engine}</figure><div class="words"><h2>Four strokes, one clean number</h2><p>The rear cylinder shows how the data platform works. Scroll to open the throttle.</p>
      <ol class="strokes">${STROKES.map(([a, b, t]) => `<li><b>${a}</b><span>${b}</span><p>${t}</p></li>`).join('')}</ol>
      <button class="act" id="ignition"></button></div></div>
      <div class="cutaway flip"><div class="words"><h2>What the clutch does here</h2><p>The clutch cuts the link between the engine and the wheel. The engine keeps its speed, and only the wheel stops. My data tests do the same when they find an error.</p>
      <button class="act" id="lever" aria-pressed="false">Pull the clutch: a test fails</button>
      <table class="effect"><tbody><tr><td>Engine</td><td id="rpm"></td><td>New data keeps loading.</td></tr><tr><td>Wheel</td><td id="mph"></td><td id="fresh" aria-live="polite"></td></tr></tbody></table></div><figure>${clutch}</figure></div>`;
    const key = at('ignition'), label = () => { key.textContent = running ? 'Stop the engine' : 'Start the engine'; }; label();
    key.onclick = () => { running = !running; label(); wake(); };
    at('lever').onclick = e => { held = !held; e.target.setAttribute('aria-pressed', held); e.target.textContent = held ? 'Release the clutch: the data is fixed' : 'Pull the clutch: a test fails'; wake(); };
    let y = scrollY; addEventListener('scroll', () => { rev = Math.min(1, rev + Math.abs(scrollY - y) / 900); y = scrollY; }, { passive: true });
    draw(); if (running) wake();
  }
  return { start };
})();
