/* 3 · Sensor & readout */
(() => {
  const $ = s => document.querySelector(s);
  let running = false;
  function gauss() { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function poisson(l) { if (l > 30) return Math.max(0, Math.round(l + Math.sqrt(l) * gauss())); let L = Math.exp(-l), k = 0, p = 1; do { k++; p *= Math.random(); } while (p > L); return k - 1; }

  /* ---------- photons into a Bayer patch ---------- */
  const CFA = (i, j) => (i + j) % 2 === 0 ? 'G' : (j % 2 === 0 ? 'R' : 'B');   // RGGB
  const COL = { R: [255, 90, 90], G: [110, 220, 130], B: [100, 150, 255] };
  const FW = 30; let wells, photons, xs, ph, pOn = false, count = 0, xsWell = 0;
  function phReset() { wells = Array.from({ length: 16 }, () => 0); photons = []; xs = []; xsWell = 0; count = 0; }
  function phStep() {
    const rate = +$('#phRate').value;
    if (pOn) for (let k = 0; k < rate; k++) {
      const c = ['R', 'G', 'B'][Math.floor(Math.random() * 3)];
      photons.push({ c, cell: Math.floor(Math.random() * 16), y: -10 - Math.random() * 60, ox: Math.random() * .8 + .1, oy: Math.random() * .8 + .1 });
      if (Math.random() < .35) xs.push({ c, y: 0, x: 535 + (Math.random() - .5) * 150 });
    }
    photons.forEach(p => p.y += 9);
    photons = photons.filter(p => {
      const i = p.cell % 4, j = Math.floor(p.cell / 4), ty = 70 + j * 88 + p.oy * 88;
      if (p.y >= ty) {
        const pass = CFA(i, j) === p.c && Math.random() < .6;
        if (pass && wells[p.cell] < FW) wells[p.cell]++;
        count++; if (count === 400) App.award('ph-run', 15, 'filled the photosites');
        return false;
      }
      return true;
    });
    xs.forEach(p => { p.y += 5; p.x += (535 - p.x) * .035 * (p.y > 120 ? 1 : 0); });
    xs = xs.filter(p => { if (p.y > 300) { if (p.c === 'G' && Math.random() < .6 && xsWell < FW) xsWell++; return false; } if (p.y > 205 && p.c !== 'G') return false; return true; });
  }
  function phDraw() {
    const cv = $('#phCanvas'), x = cv.getContext('2d'), W = cv.width, H = cv.height;
    x.clearRect(0, 0, W, H);
    x.fillStyle = '#9aa0a6'; x.font = '13px IBM Plex Mono'; x.fillText('Bayer patch (RGGB) · well fill', 20, 40); x.fillText('One green pixel in cross-section', 430, 40);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const c = CFA(i, j), k = wells[j * 4 + i] / FW, [r, g, b] = COL[c], px = 20 + i * 88, py = 70 + j * 88;
      x.fillStyle = `rgba(${r},${g},${b},${.14 + .86 * k})`; x.fillRect(px + 2, py + 2, 84, 84);
      x.strokeStyle = 'rgba(255,255,255,.12)'; x.strokeRect(px + 2, py + 2, 84, 84);
      x.fillStyle = k >= 1 ? '#fff' : 'rgba(255,255,255,.6)'; x.font = '12px IBM Plex Mono'; x.fillText(k >= 1 ? 'FULL' : c + ' ' + wells[j * 4 + i], px + 8, py + 18);
      x.beginPath(); x.ellipse(px + 44, py + 6, 38, 6, 0, Math.PI, 0); x.strokeStyle = 'rgba(255,255,255,.18)'; x.stroke();
    }
    photons.forEach(p => { const i = p.cell % 4; const [r, g, b] = COL[p.c]; x.fillStyle = `rgb(${r},${g},${b})`; x.beginPath(); x.arc(20 + i * 88 + p.ox * 88, p.y, 3, 0, 7); x.fill(); });
    // cross-section
    const cx = 535, L = 430, R = 640;
    x.strokeStyle = 'rgba(180,215,255,.7)'; x.fillStyle = 'rgba(150,210,255,.15)'; x.beginPath(); x.moveTo(L, 130); x.quadraticCurveTo(cx, 60, R, 130); x.closePath(); x.fill(); x.stroke();
    x.fillStyle = 'rgba(110,220,130,.55)'; x.fillRect(L, 140, R - L, 60);
    x.fillStyle = '#3a3f46'; x.fillRect(L - 30, 210, 30, 50); x.fillRect(R, 210, 30, 50); x.fillStyle = '#c9a24a'; x.fillRect(L - 26, 222, 22, 6); x.fillRect(R + 4, 236, 22, 6);
    x.fillStyle = '#20252b'; x.fillRect(L + 20, 270, R - L - 40, 170); x.strokeStyle = '#47505a'; x.strokeRect(L + 20, 270, R - L - 40, 170);
    const lvl = xsWell / FW; x.fillStyle = 'rgba(230,162,60,.75)'; x.fillRect(L + 21, 440 - 169 * lvl, R - L - 42, 169 * lvl);
    for (let e = 0; e < xsWell; e++) { x.fillStyle = '#fff2'; x.beginPath(); x.arc(L + 40 + (e * 37 % (R - L - 80)), 430 - (e * 13 % 150), 3, 0, 7); x.fill(); }
    xs.forEach(p => { const [r, g, b] = COL[p.c]; x.fillStyle = `rgb(${r},${g},${b})`; x.beginPath(); x.arc(p.x, 50 + p.y, 3.2, 0, 7); x.fill(); });
    x.fillStyle = '#e7e6e2'; x.font = '13px IBM Plex Sans';
    x.fillText('Microlens: focuses light onto the photodiode', 655, 108); x.fillText('Colour filter', 655, 175); x.fillText('Wiring layer', 675, 240); x.fillText('Photodiode: photons free', 655, 330); x.fillText('electrons (charge well)', 655, 348);
    x.fillStyle = '#9aa0a6'; x.font = '12px IBM Plex Sans'; x.fillText(`well ${xsWell}/${FW} e⁻ (scaled)`, L + 24, 462);
    x.fillText('Front-side layout shown. Back-side illuminated sensors put the wiring below the photodiode.', 20, 505);
  }
  function phLoop() { if (!running) return; phStep(); phDraw(); requestAnimationFrame(phLoop); }

  /* ---------- signal / noise ---------- */
  const FULL = 40000, RN = 3, MAXDN = 16383, EMID = .18 * FULL;
  function patch(cv, stops, iso) {
    const x = cv.getContext('2d'), n = 40, s = cv.width / n, g = (MAXDN / FULL) * (iso / 100), em = Math.min(FULL, EMID * 2 ** stops);
    let sum = 0, clip = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const e = Math.min(FULL, poisson(em)) + RN * gauss();
      let dn = Math.round(e * g); if (dn >= MAXDN) { dn = MAXDN; clip++; } dn = Math.max(0, dn); sum += dn;
      const v = dn / MAXDN / .18 * .18, sr = v <= .0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - .055;
      const c = Math.round(Math.min(1, sr) * 255); x.fillStyle = `rgb(${c},${c},${c})`; x.fillRect(i * s, j * s, s + .5, s + .5);
    }
    return { em, g, mean: sum / (n * n), clip: clip / (n * n) };
  }
  function sn() {
    const stops = +$('#snL').value, iso = 100 * 2 ** +$('#snI').value;
    $('#snLv').textContent = (stops > 0 ? '+' : '') + stops + ' stops'; $('#snIv').textContent = 'ISO ' + iso;
    const r = patch($('#snPatch'), stops, iso);
    const snr = r.em / Math.sqrt(r.em + RN * RN), satE = Math.min(FULL, MAXDN / r.g), dr = Math.log2(satE / RN), bright = Math.log2(Math.max(1, r.mean) / (.18 * MAXDN));
    $('#snStats').innerHTML = `electrons collected: <b>${Math.round(r.em)}</b><br>photon (shot) noise √N: <b>${Math.sqrt(r.em).toFixed(1)} e⁻</b><br>read noise: <b>${RN} e⁻</b> (illustrative)<br>signal-to-noise: <b>${snr.toFixed(1)}</b> (${(20 * Math.log10(snr)).toFixed(1)} dB)<br>brightness vs mid-grey: <b>${bright >= 0 ? '+' : ''}${bright.toFixed(1)} stops</b><br>pixels clipped: <b>${(r.clip * 100).toFixed(0)} %</b><br>dynamic range at this ISO: <b>${dr.toFixed(1)} stops</b>`;
    let t = '';
    if (iso > 100 && stops < 0) t = `With ISO ${iso}, the patch looks properly bright, but the sensor only collected ${Math.round(r.em)} electrons. ISO multiplied that signal by ${iso / 100}×, and the photon noise was multiplied along with it. Only more light, from a wider aperture or longer exposure, improves the SNR.`;
    else if (iso > 100) t = `Raising ISO adds gain. The sensor reaches full scale sooner, so each ISO stop costs a stop of highlight headroom. Dynamic range here is ${dr.toFixed(1)} stops.`;
    else if (stops < 0) t = 'Less light means fewer photons, and the randomness of their arrival (shot noise ∝ √N) becomes a larger fraction of the signal.';
    else if (r.clip > .05) t = 'The wells or the ADC are full, so the highlights are clipped. No processing can recover that detail.';
    else t = 'This is a correctly exposed mid-grey at base ISO. The noise is mostly photon shot noise.';
    $('#snExplain').innerHTML = t + ` <span class="tag SIMPLIFIED">SIMPLIFIED</span>`;
    if (iso >= 800) App.award('sn-iso', 15, 'saw that ISO is not light');
  }

  /* ---------- rolling shutter ---------- */
  function scene(x, t, subj) {
    const W = 320, H = 240; x.fillStyle = '#1b2a3a'; x.fillRect(0, 0, W, H);
    if (subj === 'prop') {
      x.fillStyle = '#2c3e52'; x.fillRect(0, 170, W, 70);
      const a = t * 2 * Math.PI * 8; x.save(); x.translate(160, 120); x.fillStyle = '#e7e6e2';
      for (let k = 0; k < 3; k++) { x.save(); x.rotate(a + k * 2 * Math.PI / 3); x.beginPath(); x.ellipse(0, -48, 9, 50, 0, 0, 7); x.fill(); x.restore(); }
      x.fillStyle = '#e6a23c'; x.beginPath(); x.arc(0, 0, 10, 0, 7); x.fill(); x.restore();
    } else if (subj === 'bus') {
      x.fillStyle = '#2c3e52'; x.fillRect(0, 180, W, 60);
      const bx = ((t * 900) % 900) - 300;
      x.fillStyle = '#c94a3a'; x.fillRect(bx, 70, 260, 110); x.fillStyle = '#9fc4ea'; for (let k = 0; k < 5; k++) x.fillRect(bx + 15 + k * 48, 85, 36, 40);
      x.fillStyle = '#111'; x.beginPath(); x.arc(bx + 50, 182, 16, 0, 7); x.arc(bx + 210, 182, 16, 0, 7); x.fill();
      x.fillStyle = '#fff'; x.fillRect(bx + 120, 135, 6, 45);
    } else {
      x.fillStyle = '#2c3e52'; x.fillRect(0, 190, W, 50);
      const off = (t * 700) % 80;
      for (let k = -1; k < 6; k++) { const px = k * 80 - off + 40; x.fillStyle = '#e7e6e2'; x.fillRect(px, 20, 10, 200); x.fillStyle = '#e6a23c'; x.fillRect(px - 6, 20, 22, 8); }
    }
  }
  let liveT = 0, cap = null;
  const off = document.createElement('canvas'); off.width = 320; off.height = 240;
  function rsCapture() {
    const T = +$('#rsT').value / 1000, glob = $('#rsGlobal').checked, down = $('#rsDir').value === 'down', subj = $('#rsSubj').value;
    const t0 = liveT, img = $('#rsCap').getContext('2d'), ox = off.getContext('2d');
    img.fillStyle = '#000'; img.fillRect(0, 0, 320, 240);
    cap = { row: 0, T, glob, down, subj, t0 };
    App.award('rs-run', 10, 'captured a rolling-shutter frame');
  }
  function rsLoop(dt) {
    const subj = $('#rsSubj').value, x = $('#rsLive').getContext('2d');
    liveT += dt * .25; scene(x, liveT, subj);
    x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, 0, 150, 18); x.fillStyle = '#9aa0a6'; x.font = '11px IBM Plex Mono'; x.fillText('shown at ¼ speed', 6, 13);
    if (cap) {
      const img = $('#rsCap').getContext('2d'), ox = off.getContext('2d');
      for (let k = 0; k < 6 && cap.row < 240; k++, cap.row++) {
        const y = cap.down ? cap.row : 239 - cap.row, tRow = cap.glob ? cap.t0 : cap.t0 + (cap.row / 240) * cap.T;
        scene(ox, tRow, cap.subj); img.drawImage(off, 0, y, 320, 1, 0, y, 320, 1);
      }
      const ly = cap.down ? cap.row : 239 - cap.row;
      if (cap.row < 240 && !cap.glob) { x.fillStyle = '#7aa7e0'; x.fillRect(0, ly, 320, 2); }
      if (cap.row >= 240) cap = null;
    }
  }
  /* ---------- formats ---------- */
  function formats() {
    const cv = $('#fmtCanvas'), x = cv.getContext('2d'), W = cv.width, H = cv.height, s = Math.min((W - 40) / 36, (H - 140) / 24), cx = W / 2, cy = (H - 128) / 2 + 4;
    const F = [['Full frame', 36, 24, '#e7e6e2'], ['APS-C (most brands)', 23.5, 15.6, '#7aa7e0'], ['APS-C (Canon)', 22.3, 14.9, '#6fbf8a'], ['Micro Four Thirds', 17.3, 13, '#e6a23c']];
    x.clearRect(0, 0, W, H);
    F.forEach(([n, w, h, c], i) => {
      const crop = Math.hypot(36, 24) / Math.hypot(w, h);
      x.strokeStyle = c; x.lineWidth = 2; x.fillStyle = c + '14'; x.fillRect(cx - w * s / 2, cy - h * s / 2, w * s, h * s); x.strokeRect(cx - w * s / 2, cy - h * s / 2, w * s, h * s);
      x.fillStyle = c; x.fillRect(20, H - 118 + i * 29, 16, 16); x.font = '500 21px IBM Plex Mono'; x.fillText(`${n} · ${w}×${h} · ×${crop.toFixed(2)}`, 46, H - 103 + i * 29);
    });
  }

  let lastT = 0;
  function loop(t) { if (!running) return; const dt = Math.min(.05, (t - lastT) / 1000 || 0); lastT = t; rsLoop(dt); requestAnimationFrame(loop); }
  function init() {
    phReset(); phDraw();
    $('#phGo').onclick = () => { pOn = !pOn; $('#phGo').textContent = pOn ? 'Stop light' : 'Let light in'; };
    $('#phReset').onclick = phReset;
    ['#snL', '#snI'].forEach(s => $(s).addEventListener('input', sn)); sn();
    patch($('#snA'), 0, 100); patch($('#snB'), -2, 400);
    $('#rsT').addEventListener('input', () => $('#rsTv').textContent = $('#rsT').value + ' ms'); $('#rsTv').textContent = $('#rsT').value + ' ms';
    $('#rsGo').onclick = rsCapture;
    formats();
  }
  App.register('sensor', {
    init,
    show() { running = true; lastT = performance.now(); requestAnimationFrame(loop); requestAnimationFrame(phLoop); },
    hide() { running = false; },
  });
})();
