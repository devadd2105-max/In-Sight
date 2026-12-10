/* 7 · Inside the body — subsystem dependency map with fault injection, teardown/reassembly challenge,
   flash-sync and buffer simulators, DSLR vs mirrorless comparison and verified lens-mount data */
(() => {
  const $ = s => document.querySelector(s);

  /* ---------------- digital twin: subsystems and what each one needs (ILLUSTRATIVE generic mirrorless) ---------------- */
  const SUB = {
    power:   { n: 'Power (battery + regulators)', needs: [], d: 'Turns battery voltage into the several supply rails the electronics need.' },
    fw:      { n: 'Controls + firmware', needs: ['power'], d: 'Reads buttons and dials and runs the camera\'s software, which schedules every other subsystem.' },
    proc:    { n: 'Processor / ISP', needs: ['power', 'fw'], d: 'Turns raw sensor data into images, runs AF and metering calculations, and drives the displays.' },
    sensor:  { n: 'Image sensor + ADC', needs: ['power', 'proc'], d: 'Converts light into charge and then into digital numbers.' },
    lens:    { n: 'Lens optics', needs: [], d: 'Forms the image. Glass needs no power, but focusing and aperture motors do.' },
    afmotor: { n: 'Focus motor', needs: ['power', 'proc', 'lens'], d: 'Moves the focus group to where the AF calculation says.' },
    ap:      { n: 'Aperture diaphragm', needs: ['power', 'proc', 'lens'], d: 'Stops the lens down to the taking aperture just before the exposure.' },
    shutter: { n: 'Shutter unit', needs: ['power', 'fw'], d: 'Mechanical curtains that start or end the exposure.' },
    is:      { n: 'Stabiliser (IBIS)', needs: ['power', 'proc', 'sensor'], d: 'Gyro sensors measure shake; actuators move the sensor to cancel it.' },
    meter:   { n: 'Metering', needs: ['sensor', 'proc'], d: 'In a mirrorless camera the main sensor measures the scene brightness.' },
    af:      { n: 'Autofocus system', needs: ['sensor', 'proc', 'afmotor'], d: 'Phase and contrast information from the sensor feeds the focus motor.' },
    evf:     { n: 'EVF + rear screen', needs: ['sensor', 'proc'], d: 'Shows the live sensor image, so it fails if the sensor or processor fails.' },
    card:    { n: 'Buffer + memory card', needs: ['proc', 'power'], d: 'Holds finished files in fast memory, then writes them to the card.' },
  };
  const POS = {};
  const KEYS = Object.keys(SUB);
  const failed = new Set();
  function deps(k, seen = new Set()) { SUB[k].needs.forEach(d => { if (!seen.has(d)) { seen.add(d); deps(d, seen); } }); return seen; }
  function brokenBy() { const out = new Set(); KEYS.forEach(k => { if (failed.has(k) || [...deps(k)].some(d => failed.has(d))) out.add(k); }); return out; }
  const SYMPTOM = {
    power: 'Nothing happens at all. The camera is dead.',
    fw: 'Buttons do nothing and nothing can be scheduled, even with a charged battery.',
    proc: 'No live view, no AF, no metering and no files. The heart of the camera has stopped.',
    sensor: 'Black viewfinder, no metering, no AF and no photos. In a mirrorless camera the sensor is also the light meter and AF sensor.',
    lens: 'No image is formed. A camera with no lens can only record unfocused light.',
    afmotor: 'AF calculates a correction but nothing moves. Manual focus (where mechanical) still works.',
    ap: 'Exposures are made at the wrong aperture, so they come out too bright or too dark.',
    shutter: 'Mechanical-shutter shots fail. A fully electronic shutter can still take pictures.',
    is: 'Pictures still work, but slow handheld shots are blurrier.',
    meter: 'Auto exposure modes cannot work. Manual exposure still can.',
    af: 'Autofocus is unavailable; you have to focus by hand.',
    evf: 'You cannot see what you are framing, although photos can still be taken.',
    card: 'Images are processed but cannot be saved.',
  };
  let sel = null;
  function drawMap() {
    const svg = $('#twinSvg'), W = 640;
    // layered layout: things nothing depends on at the bottom, foundations at the top
    const LAYERS = [['power', 'lens'], ['fw'], ['proc', 'shutter'], ['sensor', 'afmotor', 'ap', 'card'], ['is', 'meter', 'af', 'evf']];
    LAYERS.forEach((L, j) => L.forEach((k, i) => { POS[k] = [W / 2 + (i - (L.length - 1) / 2) * 152, 34 + j * 88]; }));
    const br = brokenBy(), rel = sel ? deps(sel) : new Set(), users = sel ? new Set(KEYS.filter(k => deps(k).has(sel))) : new Set();
    let h = '';
    KEYS.forEach(k => SUB[k].needs.forEach(d => {
      const [x1, y1] = POS[k], [x2, y2] = POS[d], on = sel && (k === sel || (users.has(k) && (d === sel || users.has(d))) || (rel.has(d) && (k === sel || rel.has(k))));
      h += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${on ? '#e6a23c' : '#2c3035'}" stroke-width="${on ? 2 : 1}" marker-end="url(#arr${on ? 'On' : ''})"/>`;
    }));
    KEYS.forEach(k => {
      const [x, y] = POS[k], b = br.has(k), f = failed.has(k);
      const fill = f ? '#4a1f1f' : b ? '#2b2020' : k === sel ? '#3a2c14' : rel.has(k) ? '#262a2f' : users.has(k) ? '#1f2a23' : '#202327';
      const stroke = f ? '#e06c6c' : b ? '#7a3b3b' : k === sel ? '#e6a23c' : rel.has(k) ? '#9aa0a6' : users.has(k) ? '#6fbf8a' : '#2c3035';
      h += `<g data-k="${k}" style="cursor:pointer"><rect x="${x - 68}" y="${y - 17}" width="136" height="34" rx="8" fill="${fill}" stroke="${stroke}"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="11" fill="${b ? '#c98b8b' : '#e7e6e2'}" font-family="IBM Plex Sans,sans-serif">${SUB[k].n.replace(/ \(.*\)/, '').replace('&', '&amp;')}</text></g>`;
    });
    svg.innerHTML = `<defs><marker id="arr" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="#2c3035"/></marker><marker id="arrOn" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="#e6a23c"/></marker></defs>` + h;
    svg.querySelectorAll('g[data-k]').forEach(g => g.onclick = () => { sel = g.dataset.k; drawMap(); twinInfo(); });
    const list = [...br];
    $('#twinFault').innerHTML = failed.size ? `<b style="color:#e06c6c">${failed.size} fault${failed.size > 1 ? 's' : ''} injected.</b> Affected: ${list.map(k => SUB[k].n).join(', ')}.<br>${[...failed].map(k => '<span class="muted">' + SYMPTOM[k] + '</span>').join('<br>')}` : '<span class="muted">No faults. Select a subsystem, then fail it to see what else stops working.</span>';
  }
  function twinInfo() {
    if (!sel) return;
    const s = SUB[sel], users = KEYS.filter(k => deps(k).has(sel));
    $('#twinInfo').innerHTML = `<h3>${s.n}</h3><p class="small">${s.d}</p><p class="small"><span class="muted">Needs:</span> ${s.needs.length ? s.needs.map(d => SUB[d].n).join(', ') : 'nothing else'}<br><span class="muted">Needed by:</span> ${users.length ? users.map(d => SUB[d].n).join(', ') : 'nothing else'}</p><button id="twinFail">${failed.has(sel) ? 'Repair this subsystem' : 'Fail this subsystem'}</button>`;
    $('#twinFail').onclick = () => {
      failed.has(sel) ? failed.delete(sel) : failed.add(sel); drawMap(); twinInfo();
      if (failed.size) App.award('twin-fault', 20, 'injected a fault into the digital twin');
    };
  }

  /* ---------------- teardown / reassembly (ILLUSTRATIVE generic mirrorless body) ---------------- */
  const BUILD = [
    ['Front chassis + lens mount', 'The structural frame. Everything else is aligned to the mount, which sets the flange distance.'],
    ['Shutter unit', 'Sits directly in front of the sensor, behind the mount, so it goes in before the sensor.'],
    ['Sensor + stabiliser assembly', 'Mounted behind the shutter at the exact flange distance. Its alignment decides whether the whole frame can be in focus.'],
    ['Heat spreader', 'Pressed against the back of the sensor and processor to carry heat away.'],
    ['Main circuit board', 'Holds the processor and memory, and connects to the sensor through a flexible cable.'],
    ['Flex cables reconnected', 'Ribbon cables link the board to the sensor, the shutter, the screen and the controls.'],
    ['Rear cover + screen', 'Closes the body. The screen\'s flex cable must already be connected.'],
    ['Battery + card', 'Only put power back in when the body is closed.'],
    ['Lens', 'Last: the lens attaches to the mount and talks to the body through the electrical contacts.'],
  ];
  let order = [], placed = [];
  function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function resetBuild() { order = shuffle(BUILD.map((_, i) => i)); placed = []; drawBuild('Tap the parts in the order you would fit them, starting from the front chassis.'); }
  function drawBuild(msg) {
    $('#tdBin').innerHTML = order.filter(i => !placed.includes(i)).map(i => `<button data-i="${i}">${BUILD[i][0]}</button>`).join('');
    $('#tdDone').innerHTML = placed.map((i, k) => `<li><span class="mono">${k + 1}</span> ${BUILD[i][0]}</li>`).join('');
    $('#tdMsg').innerHTML = msg;
    $('#tdBin').querySelectorAll('button').forEach(b => b.onclick = () => {
      const i = +b.dataset.i, need = placed.length;
      if (i === need) {
        placed.push(i);
        if (placed.length === BUILD.length) { drawBuild('<b style="color:#6fbf8a">Camera reassembled in a working order.</b> Opening a real camera is risky: models with a built-in flash store a high-voltage charge in a capacitor, and alignment is set at the factory.'); App.award('td-build', 40, 'reassembled the camera'); }
        else drawBuild(`<span style="color:#6fbf8a">Correct.</span> ${BUILD[i][1]}`);
      } else {
        drawBuild(`<span style="color:#e06c6c">Not yet.</span> "${BUILD[i][0]}" can't go in before "${BUILD[need][0]}". ${BUILD[need][1]}`);
      }
    });
  }

  /* ---------------- flash sync (SIMPLIFIED focal-plane shutter model) ---------------- */
  const TRAVEL = 1 / 250;         // curtain travel time across the frame. This gives an X-sync of 1/250 s (ILLUSTRATIVE; real cameras are typically 1/180–1/250 s)
  const SPEEDS = [1 / 30, 1 / 60, 1 / 125, 1 / 200, 1 / 250, 1 / 320, 1 / 500, 1 / 1000, 1 / 2000, 1 / 4000, 1 / 8000];
  function flash() {
    const t = SPEEDS[+$('#fsT').value], mode = $('#fsMode').value, cv = $('#fsCanvas'), x = cv.getContext('2d'), W = cv.width, H = cv.height;
    $('#fsTV').textContent = '1/' + Math.round(1 / t) + ' s';
    x.clearRect(0, 0, W, H); x.fillStyle = '#15171a'; x.fillRect(0, 0, W, H);
    // left: time–position diagram. Row y opens at y·TRAVEL and closes at y·TRAVEL + t
    const gx = 50, gy = 20, gw = 330, gh = 200, tmax = TRAVEL + Math.max(t, TRAVEL) + .001;
    const X = s => gx + s / tmax * gw, Y = y => gy + y * gh;
    x.fillStyle = 'rgba(230,162,60,.16)'; x.beginPath(); x.moveTo(X(0), Y(0)); x.lineTo(X(TRAVEL), Y(1)); x.lineTo(X(TRAVEL + t), Y(1)); x.lineTo(X(t), Y(0)); x.fill();
    x.strokeStyle = '#e7e6e2'; x.lineWidth = 2; x.beginPath(); x.moveTo(X(0), Y(0)); x.lineTo(X(TRAVEL), Y(1)); x.stroke();
    x.strokeStyle = '#7aa7e0'; x.beginPath(); x.moveTo(X(t), Y(0)); x.lineTo(X(TRAVEL + t), Y(1)); x.stroke();
    // flash timing
    const fire = TRAVEL;          // X contact closes when the first curtain has fully opened
    const pulses = mode === 'hss' ? [] : [[fire, fire + 1 / 20000]];
    if (mode === 'hss') for (let s = 0; s < TRAVEL + t; s += 1 / 40000) pulses.push([s, s + 1 / 80000]);
    x.fillStyle = 'rgba(255,255,255,.75)';
    if (mode === 'hss') { x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(X(0), gy - 8, X(TRAVEL + t) - X(0), gh + 16); }
    else x.fillRect(X(fire) - 1.5, gy - 8, 3, gh + 16);
    x.fillStyle = '#9aa0a6'; x.font = '11px IBM Plex Mono, monospace';
    x.fillText('top of frame', 2, Y(0) + 4); x.fillText('bottom', 8, Y(1) + 4);
    x.fillText('time →  white = first curtain, blue = second curtain', gx, gy + gh + 30);
    x.fillText(mode === 'hss' ? 'flash pulsing (HSS)' : 'flash fires', mode === 'hss' ? gx + 4 : X(fire) + 4, gy + gh + 12);
    // right: resulting frame. Each row records the flash energy that arrived while it was uncovered
    const fx = 420, fy = 20, fw = W - fx - 20, fh = 200, rows = 110;
    let full = 0;
    for (let r = 0; r < rows; r++) {
      const y = (r + .5) / rows, o = y * TRAVEL, c = o + t;
      let e = 0; pulses.forEach(([a, b]) => { e += Math.max(0, Math.min(b, c) - Math.max(a, o)) / (b - a); });
      if (mode === 'hss') e = Math.min(1, 2 * t / (TRAVEL + t));   // each row catches only the pulses during its own exposure
      full += e;
      const v = Math.max(0, Math.min(1, e));
      x.fillStyle = `rgb(${30 + v * 200},${32 + v * 190},${36 + v * 170})`; x.fillRect(fx, fy + r / rows * fh, fw, fh / rows + 1);
    }
    x.strokeStyle = '#2c3035'; x.strokeRect(fx, fy, fw, fh);
    x.fillStyle = '#9aa0a6'; x.fillText('resulting flash-lit frame', fx, fy + fh + 26);
    const lit = full / rows;
    let note;
    if (mode === 'hss') note = `High-speed sync pulses the flash for the whole curtain travel, so every row is lit evenly. Each row only catches the pulses that arrive while it is open, which is about ${Math.round(Math.min(1, t / (TRAVEL + t)) * 100)}% of the flash's output here. That is why HSS has a much shorter range.`;
    else if (t >= TRAVEL) note = 'The first curtain finishes opening before the second curtain starts, so the whole frame is uncovered when the flash fires. Every row is lit.';
    else note = `At 1/${Math.round(1 / t)} s the second curtain starts closing before the first has finished opening. The frame is never fully uncovered, so a single flash only lights the band that happens to be open: about ${Math.round(lit * 100)}% of the frame. The rest is a dark band.`;
    $('#fsNote').textContent = note;
    if (mode === 'single' && t < TRAVEL) App.award('fs-band', 20, 'found the flash-sync band');
  }

  /* ---------------- continuous shooting and the buffer (SIMPLIFIED) ---------------- */
  function buffer() {
    const fps = +$('#bfFps').value, size = +$('#bfSize').value, buf = +$('#bfBuf').value * 1000, write = +$('#bfWrite').value;
    $('#bfFpsV').textContent = fps + ' fps'; $('#bfSizeV').textContent = size + ' MB'; $('#bfBufV').textContent = (buf / 1000).toFixed(1) + ' GB'; $('#bfWriteV').textContent = write + ' MB/s';
    const fill = size * fps - write;                      // MB per second the buffer grows by
    const shots = fill > 0 ? Math.floor(buf / (size - write / fps)) : Infinity;
    const secs = fill > 0 ? buf / fill : Infinity, slow = write / size;
    const cv = $('#bfCanvas'), x = cv.getContext('2d'), W = cv.width, H = cv.height;
    x.clearRect(0, 0, W, H); x.fillStyle = '#15171a'; x.fillRect(0, 0, W, H);
    const T = Math.max(6, isFinite(secs) ? secs * 1.6 : 6), X = s => 40 + s / T * (W - 60), Y = v => H - 30 - v / Math.max(fps, 1) * (H - 60);
    x.strokeStyle = '#2c3035'; x.beginPath(); x.moveTo(40, 15); x.lineTo(40, H - 30); x.lineTo(W - 20, H - 30); x.stroke();
    x.strokeStyle = '#e6a23c'; x.lineWidth = 2; x.beginPath(); x.moveTo(X(0), Y(fps));
    if (isFinite(secs)) { x.lineTo(X(secs), Y(fps)); x.lineTo(X(secs), Y(Math.min(fps, slow))); x.lineTo(X(T), Y(Math.min(fps, slow))); } else x.lineTo(X(T), Y(fps));
    x.stroke(); x.lineWidth = 1;
    x.fillStyle = '#9aa0a6'; x.font = '11px IBM Plex Mono, monospace'; x.fillText('frames per second', 44, 12); x.textAlign = 'right'; x.fillText('time holding the shutter (s) →', W - 20, 12); x.textAlign = 'left';
    for (let s = 0; s <= T; s += Math.ceil(T / 8)) { x.fillText(String(s), X(s) - 3, H - 16); }
    $('#bfNote').innerHTML = isFinite(shots)
      ? `The buffer fills at ${fill.toFixed(0)} MB/s, so after about <b>${shots} frames (${secs.toFixed(1)} s)</b> it is full. The camera then slows to the card's pace: <b>${slow.toFixed(1)} fps</b>.`
      : `The card writes faster than the camera produces data, so the burst can continue at <b>${fps} fps</b> until the card is full.`;
  }

  /* ---------------- lens mounts (VERIFIED flange focal distances) ---------------- */
  const MOUNTS = [
    ['Nikon F', 'DSLR / SLR', 46.5], ['Canon EF / EF-S', 'DSLR', 44.0], ['Pentax K', 'DSLR / SLR', 45.46],
    ['L-Mount*', 'Mirrorless', 20.0], ['Canon RF', 'Mirrorless', 20.0], ['Micro Four Thirds', 'Mirrorless', 19.25],
    ['Sony E', 'Mirrorless', 18.0], ['Canon EF-M', 'Mirrorless', 18.0], ['Fujifilm X', 'Mirrorless', 17.7], ['Nikon Z', 'Mirrorless', 16.0],
  ];
  function mounts() {
    const max = 50;
    $('#mountTable').innerHTML = MOUNTS.map(m => `<div class="mrow"><span>${m[0]}</span><span class="muted small">${m[1]}</span><div class="mbar"><i style="width:${m[2] / max * 100}%;background:${m[1].startsWith('Mirror') ? '#7aa7e0' : '#e6a23c'}"></i></div><span class="mono">${m[2].toFixed(m[2] % 1 ? 2 : 1)} mm</span></div>`).join('');
  }

  function init() {
    drawMap(); resetBuild(); mounts();
    $('#twinReset').onclick = () => { failed.clear(); sel = null; drawMap(); $('#twinInfo').innerHTML = '<h3>Subsystem</h3><p class="muted small">Select a box on the map.</p>'; };
    $('#tdReset').onclick = resetBuild;
    ['#fsT', '#fsMode'].forEach(s => $(s).oninput = flash); flash();
    ['#bfFps', '#bfSize', '#bfBuf', '#bfWrite'].forEach(s => $(s).oninput = buffer); buffer();
  }
  App.register('inside', { init });
  window.__insideLab = { SUB, deps, brokenBy, failed, MOUNTS, BUILD };
})();
