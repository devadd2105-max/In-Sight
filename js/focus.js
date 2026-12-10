/* 6 · Focus & stabilise — autofocus control loops (PDAF / CDAF / hybrid) and a 5-axis image-stabilisation simulator */
(() => {
  const $ = s => document.querySelector(s);
  const F = 85, N = 2, COC = .03;                         // lens used in the AF lab (mm), f-number, full-frame CoC (mm)
  const vOf = s => 1 / (1 / F - 1 / s);                    // thin-lens image distance (mm) for an object at s (mm)
  const sOf = v => 1 / (1 / F - 1 / v);

  /* ======================= AUTOFOCUS ======================= */
  const af = {
    method: 'pdaf', mode: 'afs', subject: 'static', arch: 'mirrorless',
    sSub: 3000, vLens: vOf(10000), t: 0, running: false, state: 'idle',
    samples: [], dir: 1, step: .06, best: null, frames: 0, locked: false, lockT: null, log: '', errHist: [],
  };
  const LENS_SPEED = 12;        // image-side mm per second the focus motor can move (ILLUSTRATIVE)
  const FRAME = 1 / 60;         // AF measurement rate: one sample per live-view frame (ILLUSTRATIVE)

  const defocus = () => vOf(af.sSub) - af.vLens;                       // mm at the sensor; + means lens must move back
  const blurDisc = () => Math.abs(defocus()) * (F / N) / af.vLens;     // blur-circle diameter on the sensor (mm)
  // focus metric: a sharp peak from fine detail plus a broad shoulder from coarse detail, so there is a slope far from focus
  const contrast = d => { const b = Math.abs(d) * (F / N) / af.vLens; return .7 * Math.exp(-((b / .045) ** 2)) + .3 / (1 + (b / .6) ** 2); };

  function moveToward(target, dt) {
    const d = target - af.vLens, m = LENS_SPEED * dt;
    af.vLens += Math.abs(d) <= m ? d : Math.sign(d) * m;
    return Math.abs(d) <= m;
  }

  function startAF() {
    af.running = true; af.state = 'measure'; af.t = 0; af.frames = 0; af.samples = []; af.locked = false; af.lockT = null;
    af.dir = 1; af.step = .06; af.best = null; af.rose = false; af.errHist = [];
    if (af.subject === 'approach') af.sSub = 12000;
    af.log = '';
  }

  // one AF frame: measure, decide, move. Returns text describing the decision.
  function afFrame(dt) {
    af.t += dt;
    if (af.subject === 'approach' && af.sSub > 1500) af.sSub = Math.max(1500, af.sSub - 4000 * dt);   // 4 m/s towards the camera
    const usePD = af.method === 'pdaf' || (af.method === 'hybrid' && af.state !== 'fine');
    if (af.mode === 'mf') { af.state = 'manual'; return 'Manual focus: you turn the ring and judge sharpness yourself.'; }
    if (af.locked && af.mode === 'afs') return 'AF-S locked. Focus will not follow if the subject moves.';

    if (usePD) {
      // phase detection: two half-pupil images; their shift gives direction AND amount of defocus in one reading
      const meas = defocus() * (1 + (Math.random() - .5) * .06);           // ±3 % measurement error (ILLUSTRATIVE)
      af.frames++;
      const target = af.vLens + meas;
      const arrived = moveToward(target, dt);
      if (af.method === 'hybrid' && Math.abs(defocus()) < .03 && af.mode === 'afs') { af.state = 'fine'; af.samples = []; af.best = null; af.step = .01; af.rose = false; return 'Hybrid: phase detection got close. Switching to contrast for the final check.'; }
      if (af.mode === 'afs' && arrived && blurDisc() < COC * .6) { af.locked = true; af.lockT = af.t; return 'Phase detection measured the direction and distance, moved the lens there and confirmed focus.'; }
      return `Phase detection reading: move lens ${meas > 0 ? 'back' : 'forward'} ${(Math.abs(meas) * 1000).toFixed(0)} µm.`;
    }
    // contrast detection (also the fine stage of hybrid): hill climbing with no direction information
    af.frames++;
    const c = contrast(defocus());
    af.samples.push([af.vLens, c]);
    if (af.best === null) { af.best = c; af.vLens += af.dir * af.step; return 'Contrast detection: take a reading, then nudge the lens to see if contrast rises.'; }
    let msg;
    if (c >= af.best) { af.best = c; af.rose = true; msg = 'Contrast rose, so keep going the same way.'; }
    else {
      if (af.rose) af.step *= .45;      // only shrink the step once we know we have passed a peak
      af.dir *= -1; af.best = c; af.rose = false;
      msg = 'Contrast fell: we overshot the peak. Reverse and take smaller steps (this is "hunting").';
    }
    if (af.step < .004) {
      if (af.mode === 'afs') { af.locked = true; af.lockT = af.t; return 'Steps are now smaller than the depth of focus. Contrast is at its peak, so focus is locked.'; }
      af.step = .02;      // AF-C keeps probing
    }
    if (af.subject === 'approach' && af.mode === 'afc') {
      // in AF-C, contrast detection keeps wobbling but cannot know which way the subject is moving
    }
    af.vLens += af.dir * af.step;
    return msg;
  }

  let afCv, afX, afW, afH;
  function drawAF(msg) {
    const x = afX, W = afW, H = afH;
    x.clearRect(0, 0, W, H);
    x.fillStyle = '#15171a'; x.fillRect(0, 0, W, H);
    // --- left: what the sensor sees (subject chart blurred by the current defocus) ---
    const vw = 300, vh = 220, ox = 20, oy = 20;
    const bpx = blurDisc() / .012;                    // display scale: 12 µm per pixel
    // render the chart small and scale it up: a portable blur that works in every browser (canvas filters are not universal)
    const k = Math.max(1, Math.min(24, bpx / 2.2)), sw = Math.max(4, Math.round(vw / k)), sh = Math.max(3, Math.round(vh / k));
    const off = drawAF.off || (drawAF.off = document.createElement('canvas')); off.width = sw; off.height = sh; const o = off.getContext('2d');
    o.fillStyle = '#5c6670'; o.fillRect(0, 0, sw, sh);
    const sc = Math.max(.45, Math.min(2.2, 3000 / af.sSub)) / k;
    o.save(); o.translate(sw / 2, sh / 2); o.scale(sc, sc);
    for (let i = 0; i < 12; i++) { o.fillStyle = i % 2 ? '#111' : '#eee'; o.beginPath(); o.moveTo(0, 0); o.arc(0, 0, 60, i * Math.PI / 6, (i + 1) * Math.PI / 6); o.fill(); }
    o.fillStyle = '#e6a23c'; o.fillRect(-70, 64, 140, 10); o.restore();
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(off, ox, oy, vw, vh);
    x.strokeStyle = af.locked ? '#6fbf8a' : '#e6a23c'; x.lineWidth = 2; x.strokeRect(ox + vw / 2 - 40, oy + vh / 2 - 40, 80, 80);
    x.fillStyle = '#9aa0a6'; x.font = '12px IBM Plex Mono, monospace';
    x.fillStyle = 'rgba(17,18,20,.7)'; x.fillRect(ox, oy, 170, 18); x.fillStyle = '#c9c7c1'; x.fillText('SENSOR VIEW (AF point)', ox + 6, oy + 13);

    // --- right: the method's own signal ---
    const gx = 350, gy = 20, gw = W - gx - 20, gh = 220;
    x.strokeStyle = '#2c3035'; x.strokeRect(gx, gy, gw, gh);
    const usePD = af.method === 'pdaf' || (af.method === 'hybrid' && af.state !== 'fine');
    if (af.mode !== 'mf' && usePD) {
      // two line-sensor signals from opposite halves of the pupil, shifted by an amount proportional to defocus
      const shift = Math.max(-gw / 3, Math.min(gw / 3, defocus() * 900));
      const prof = (u) => Math.exp(-((u / 26) ** 2)) + .55 * Math.exp(-(((u - 55) / 14) ** 2));
      [[-1, '#ff8a6b', 'left half of the pupil'], [1, '#6ba8ff', 'right half of the pupil']].forEach(([sgn, col, lbl], k) => {
        x.strokeStyle = col; x.lineWidth = 2; x.beginPath();
        for (let px = 0; px <= gw; px += 2) { const u = px - gw / 2 - sgn * shift / 2; const y = gy + gh - 30 - prof(u) * (gh - 70); px ? x.lineTo(gx + px, y) : x.moveTo(gx + px, y); }
        x.stroke(); x.fillStyle = col; x.fillText(lbl, gx + 10, gy + 18 + k * 16);
      });
      x.fillStyle = '#e7e6e2'; x.fillText(`phase shift ${Math.round(shift)} px → ${(Math.abs(defocus()) * 1000).toFixed(0)} µm ${defocus() > 0 ? 'back-focus correction' : 'front-focus correction'}`, gx + 10, gy + gh - 10);
    } else if (af.mode !== 'mf') {
      // contrast curve: the camera only sees the dots it has sampled, not the curve
      const v0 = vOf(af.sSub), span = .5;
      const X = v => gx + (v - (v0 - span)) / (2 * span) * gw, Y = c => gy + gh - 24 - c * (gh - 50);
      x.strokeStyle = 'rgba(154,160,166,.35)'; x.setLineDash([4, 4]); x.beginPath();
      for (let px = 0; px <= gw; px += 3) { const v = v0 - span + px / gw * 2 * span; const y = Y(contrast(v0 - v)); px ? x.lineTo(gx + px, y) : x.moveTo(gx + px, y); }
      x.stroke(); x.setLineDash([]);
      x.fillStyle = '#e6a23c'; af.samples.forEach(([v, c], i) => { x.globalAlpha = .3 + .7 * (i + 1) / af.samples.length; x.beginPath(); x.arc(X(v), Y(c), 3.2, 0, 7); x.fill(); });
      x.globalAlpha = 1;
      x.strokeStyle = '#6fbf8a'; x.beginPath(); x.moveTo(X(v0), gy + 8); x.lineTo(X(v0), gy + gh - 20); x.stroke();
      x.fillStyle = '#9aa0a6'; x.fillText('contrast at each lens position (dashed = true curve, hidden from the camera)', gx + 10, gy + 18);
      x.fillText('lens position →', gx + gw - 110, gy + gh - 6);
    } else {
      x.fillStyle = '#9aa0a6'; x.fillText('Manual focus: use the slider below.', gx + 14, gy + 30);
    }
    // --- bottom: focus vs subject over distance ---
    const by = 296, bw = W - 40;
    const D = d => 20 + Math.min(1, Math.log(d / 1000) / Math.log(15)) * bw;
    x.strokeStyle = '#2c3035'; x.beginPath(); x.moveTo(20, by); x.lineTo(20 + bw, by); x.stroke();
    [1, 2, 3, 5, 10, 15].forEach(m => { x.fillStyle = '#6b7178'; x.fillText(m + ' m', D(m * 1000) - 8, by + 18); x.fillRect(D(m * 1000), by - 3, 1, 6); });
    const sf = sOf(af.vLens);
    // depth of field around the focus distance
    const Hh = F * F / (N * COC) + F, near = sf * (Hh - F) / (Hh + sf - 2 * F), far = sf < Hh ? sf * (Hh - F) / (Hh - sf) : 1e9;
    x.fillStyle = 'rgba(111,191,138,.18)'; x.fillRect(D(Math.max(1000, near)), by - 14, Math.max(2, D(Math.min(15000, far)) - D(Math.max(1000, near))), 28);
    x.fillStyle = '#e6a23c'; x.beginPath(); x.arc(D(af.sSub), by, 6, 0, 7); x.fill();
    x.fillStyle = '#6fbf8a'; x.fillRect(D(Math.max(1000, Math.min(15000, sf))) - 1, by - 18, 3, 36);
    x.fillStyle = '#9aa0a6'; x.fillText('● subject   | focus distance   ▒ depth of field', 20, by - 22);
    $('#afMsg').textContent = msg || '';
    const inDof = af.sSub >= near && af.sSub <= far;
    $('#afStats').innerHTML = `subject <b>${(af.sSub / 1000).toFixed(2)} m</b> · focused at <b>${(sf / 1000).toFixed(2)} m</b><br>blur circle <b>${(blurDisc() * 1000).toFixed(0)} µm</b> ${inDof ? '<span style="color:#6fbf8a">(sharp: inside depth of field)</span>' : '<span style="color:#e06c6c">(out of focus)</span>'}<br>AF readings <b>${af.frames}</b>${af.lockT !== null ? ` · locked after <b>${Math.round(af.lockT * 1000)} ms</b>` : ''}`;
    return inDof;
  }

  let afLast = 0, afRAF = null, afAcc = 0;
  function afLoop(ts) {
    afRAF = null;
    if (!App.isActive('focus')) return;
    const dt = Math.min(.05, (ts - afLast) / 1000 || FRAME); afLast = ts;
    let msg = $('#afMsg').textContent;
    if (af.running) {
      afAcc += dt;
      while (afAcc >= FRAME) { afAcc -= FRAME; msg = afFrame(FRAME); }
      const inDof = drawAF(msg);
      if (af.method === 'cdaf' && af.locked) App.award('af-cdaf', 25, 'watched contrast AF hunt for focus');
      if (af.subject === 'approach' && af.mode === 'afc' && af.method !== 'cdaf' && af.sSub <= 1500 && inDof) App.award('af-track', 25, 'tracked an approaching subject with AF-C');
      if (af.subject === 'approach' && af.sSub <= 1500 && af.t > 3) af.running = false;
      if (af.mode === 'afs' && af.locked && af.subject === 'static' && af.t - af.lockT > .6) af.running = false;
    }
    schedule(afLoop);
  }
  const schedule = fn => { if (document.hidden) setTimeout(() => fn(performance.now()), 33); else requestAnimationFrame(fn); };
  function archNote() {
    const n = {
      mirrorless: '<b>Mirrorless:</b> light goes straight to the image sensor, so autofocus uses the sensor itself. Some pixels (or split pixels) see opposite halves of the lens pupil for on-sensor phase detection, and the same image data can be used for contrast detection. Every point the sensor covers can be an AF point.',
      dslr: '<b>DSLR, optical viewfinder:</b> the image sensor is covered by the mirror and shutter, so it cannot focus. Part of the light passes through the semi-transparent main mirror and a sub-mirror sends it down to a separate phase-detection AF module. <b>DSLR in live view</b> flips the mirror up and focuses on the main sensor instead, by contrast detection or, on some models, on-sensor phase detection.',
    }[af.arch];
    $('#afArchNote').innerHTML = n;
  }

  /* ======================= IMAGE STABILISATION ======================= */
  const is = { f: 50, t: 1 / 15, mode: 'off', shake: 1, roll: 1, trans: 1, dist: 3, subj: 0, seed: 1 };
  const PIX = .006;           // 6 µm pixels (about 24 MP full frame), ILLUSTRATIVE
  const CROP = 120;           // crop size in display pixels (1 display px = 1 sensor pixel)
  let scene = null;
  function rng(seed) { let s = seed * 9301 + 49297; return () => (s = (s * 9301 + 49297) % 233280) / 233280; }
  // hand-shake model: angular velocity (rad/s) per axis as a sum of tremor sines; translation in mm/s (SIMPLIFIED)
  function shakePath() {
    const r = rng(is.seed), ax = {};
    ['pitch', 'yaw', 'roll', 'x', 'y'].forEach(k => ax[k] = [0, 1, 2].map(() => ({ f: 1 + r() * 9, p: r() * 6.283, a: .5 + r() })));
    const amp = { pitch: .025 * is.shake, yaw: .025 * is.shake, roll: .03 * is.roll, x: 4 * is.trans, y: 4 * is.trans };
    const posAt = (k, t) => ax[k].reduce((s, c) => s + amp[k] * c.a * (Math.sin(2 * Math.PI * c.f * t + c.p) - Math.sin(c.p)) / (2 * Math.PI * c.f), 0);
    return posAt;
  }
  const CORR = { off: [], ois: ['pitch', 'yaw'], ibis: ['pitch', 'yaw', 'roll', 'x', 'y'], both: ['pitch', 'yaw', 'roll', 'x', 'y'] };
  const EFF = { off: 0, ois: .9, ibis: .9, both: .95 };     // fraction of each corrected axis removed (SIMPLIFIED)

  function buildScene() {
    const c = document.createElement('canvas'); c.width = 1200; c.height = 800; const x = c.getContext('2d');
    x.fillStyle = '#d9d4c7'; x.fillRect(0, 0, 1200, 800);
    x.strokeStyle = '#3a352e'; x.lineWidth = 1;
    for (let i = 0; i <= 1200; i += 8) { x.beginPath(); x.moveTo(i + .5, 0); x.lineTo(i + .5, 800); x.stroke(); }
    for (let j = 0; j <= 800; j += 8) { x.beginPath(); x.moveTo(0, j + .5); x.lineTo(1200, j + .5); x.stroke(); }
    x.fillStyle = '#1b3550'; x.font = 'bold 13px IBM Plex Mono, monospace';
    for (let j = 0; j < 800; j += 40) for (let i = 0; i < 1200; i += 96) { x.fillStyle = '#d9d4c7'; x.fillRect(i + 4, j + 4, 84, 18); x.fillStyle = '#1b3550'; x.fillText('SHARP?', i + 10, j + 18); }
    // a Siemens star at the centre makes small blur easy to see
    x.save(); x.translate(600, 400); x.fillStyle = '#d9d4c7'; x.beginPath(); x.arc(0, 0, 46, 0, 7); x.fill();
    for (let i = 0; i < 36; i++) { if (i % 2) continue; x.fillStyle = '#111'; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 44, i * Math.PI / 18, (i + 1) * Math.PI / 18); x.fill(); }
    x.restore();
    scene = c;
    const s = document.createElement('canvas'); s.width = 80; s.height = 140; const y = s.getContext('2d');
    y.fillStyle = '#c0392b'; y.fillRect(20, 30, 40, 70); y.fillStyle = '#f0c27a'; y.beginPath(); y.arc(40, 18, 16, 0, 7); y.fill();
    y.fillStyle = '#fff'; y.fillRect(26, 50, 28, 6); y.fillRect(26, 66, 28, 6);
    is.sprite = s;
  }

  // render a crop centred at (cx,cy) sensor pixels from the optical centre, accumulating the exposure over time
  function renderCrop(ctx, cx, cy, withSubject) {
    const posAt = shakePath(), n = 48, corr = CORR[is.mode], e = EFF[is.mode];
    const m = is.f / (is.dist * 1000 - is.f);                 // magnification (image size / object size)
    const tmp = renderCrop.tmp || (renderCrop.tmp = document.createElement('canvas')); tmp.width = tmp.height = CROP; const tx = tmp.getContext('2d');
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, CROP, CROP);
    ctx.globalCompositeOperation = 'lighter';
    let maxDisp = 0, first = null;
    for (let i = 0; i < n; i++) {
      const t = (i + .5) / n * is.t;
      const res = k => posAt(k, t) * (corr.includes(k) ? 1 - e : 1);
      // image displacement on the sensor: angle × focal length, translation × magnification; roll rotates about the optical centre
      const dx = (is.f * res('yaw') + res('x') * m) / PIX, dy = (is.f * res('pitch') + res('y') * m) / PIX, r = res('roll');
      const c = Math.cos(r), sn = Math.sin(r);
      tx.setTransform(1, 0, 0, 1, 0, 0); tx.fillStyle = '#000'; tx.fillRect(0, 0, CROP, CROP);
      tx.setTransform(c, sn, -sn, c, dx - cx + CROP / 2, dy - cy + CROP / 2);
      tx.drawImage(scene, cx - 600, cy - 400);
      if (withSubject) {
        const sub = is.subj * 1000 * (t - is.t / 2) * m / PIX;   // subject motion on the sensor. No stabiliser can cancel this.
        tx.drawImage(is.sprite, cx - 40 + sub, cy - 70);
      }
      // where the crop centre lands, to measure the length of the shake trail
      const px = c * cx - sn * cy + dx - cx, py = sn * cx + c * cy + dy - cy;
      if (!first) first = [px, py];
      maxDisp = Math.max(maxDisp, Math.hypot(px - first[0], py - first[1]));
      ctx.globalAlpha = 1 / n; ctx.drawImage(tmp, 0, 0);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    return maxDisp;
  }

  function isRender() {
    if (!scene) buildScene();
    const c1 = $('#isCentre').getContext('2d'), c2 = $('#isCorner').getContext('2d');
    const cornerX = 2400, cornerY = 1600;          // about the corner of a 6000 × 4000 pixel sensor
    const bC = renderCrop(c1, 0, 0, true), bK = renderCrop(c2, cornerX, cornerY, false);
    // subject blur on its own, in pixels
    const m = is.f / (is.dist * 1000 - is.f), subjPx = is.subj * 1000 * is.t * m / PIX;
    const rule = 1 / is.f;
    const corr = CORR[is.mode];
    $('#isStats').innerHTML = `camera-shake blur: centre <b>${bC.toFixed(1)} px</b> (${(bC * PIX * 1000).toFixed(0)} µm) · corner <b>${bK.toFixed(1)} px</b><br>subject-motion blur <b>${subjPx.toFixed(1)} px</b> ${is.subj > 0 ? '<span style="color:#e06c6c">(no stabiliser can remove this)</span>' : ''}<br>1/focal-length rule of thumb: 1/${Math.round(1 / rule)} s · you are at 1/${Math.round(1 / is.t)} s<br>corrected axes: <b>${corr.length ? corr.join(', ') : 'none'}</b>`;
    const tip = [];
    if (is.mode === 'ois' && is.roll > 0 && bK > bC * 1.4) tip.push('The corner is blurred more than the centre: that is roll. A lens can shift the image but cannot rotate it, so lens IS leaves roll uncorrected.');
    if ((is.mode === 'ibis' || is.mode === 'both') && is.roll > .5) { tip.push('IBIS rotates the sensor to follow roll, so the corner sharpens too.'); App.award('is-roll', 25, 'fixed roll with sensor-shift IS'); }
    if (is.mode !== 'off' && is.subj > .5 && subjPx > 3) { tip.push('The background is steadier, but the moving person is still smeared: stabilisation only cancels camera movement.'); App.award('is-subject', 25, 'showed IS cannot freeze a moving subject'); }
    if (is.trans > .5 && is.dist <= .5) tip.push('At close range, sideways hand movement (X/Y) matters because magnification is high. Angular correction alone is not enough.');
    $('#isTip').textContent = tip.join(' ');
  }

  function bindIS() {
    const S = [1 / 4, 1 / 8, 1 / 15, 1 / 30, 1 / 60, 1 / 125, 1 / 250, 1 / 500], FL = [16, 24, 35, 50, 85, 135, 200, 400], DIST = [.2, .3, .5, 1, 2, 3, 5, 10];
    const lbl = { isF: v => FL[v] + ' mm', isT: v => '1/' + Math.round(1 / S[v]) + ' s', isShake: v => (v / 4).toFixed(2) + '×', isRoll: v => (v / 4).toFixed(2) + '×', isTrans: v => (v / 4).toFixed(2) + '×', isDist: v => DIST[v] + ' m', isSubj: v => (v / 4).toFixed(2) + ' m/s' };
    const upd = () => {
      is.f = FL[+$('#isF').value]; is.t = S[+$('#isT').value]; is.shake = +$('#isShake').value / 4; is.roll = +$('#isRoll').value / 4; is.trans = +$('#isTrans').value / 4;
      is.dist = DIST[+$('#isDist').value]; is.subj = +$('#isSubj').value / 4;
      Object.keys(lbl).forEach(k => $('#' + k + 'V').textContent = lbl[k](+$('#' + k).value));
      isRender();
    };
    Object.keys(lbl).forEach(k => $('#' + k).oninput = upd);
    document.querySelectorAll('#isMode button').forEach(b => b.onclick = () => { document.querySelectorAll('#isMode button').forEach(o => o.classList.toggle('on', o === b)); is.mode = b.dataset.m; upd(); });
    $('#isAgain').onclick = () => { is.seed++; upd(); };
    upd();
  }

  function init() {
    afCv = $('#afCanvas'); afX = afCv.getContext('2d'); afW = afCv.width; afH = afCv.height;
    const grp = (id, key, after) => document.querySelectorAll(id + ' button').forEach(b => b.onclick = () => {
      document.querySelectorAll(id + ' button').forEach(o => o.classList.toggle('on', o === b)); af[key] = b.dataset.v; if (after) after(); });
    grp('#afMethod', 'method', () => { af.running = false; drawAF('Method changed. Press "Half-press to focus".'); });
    grp('#afMode', 'mode', () => { $('#afManualRow').hidden = af.mode !== 'mf'; af.running = false; drawAF(af.mode === 'afc' ? 'AF-C keeps adjusting focus for as long as you hold the half-press.' : af.mode === 'afs' ? 'AF-S focuses once and then locks.' : 'Manual focus.'); });
    grp('#afSubject', 'subject', () => { af.sSub = af.subject === 'approach' ? 12000 : 3000; af.running = false; drawAF(af.subject === 'approach' ? 'The subject will run towards you at 4 m/s from 12 m.' : 'The subject stands still at 3 m.'); });
    grp('#afArch', 'arch', archNote);
    $('#afGo').onclick = () => { if (af.mode === 'mf') { af.running = true; return; } af.vLens = vOf(af.subject === 'approach' ? 2500 : 10000); startAF(); };
    $('#afDefocus').onclick = () => { af.running = false; af.vLens = vOf(1000 + Math.random() * 9000); af.locked = false; drawAF('Focus moved somewhere random.'); };
    $('#afManual').oninput = e => { af.vLens = vOf(1000 + +e.target.value / 100 * 14000); af.running = true; };
    archNote(); drawAF('Choose a method and press "Half-press to focus".');
    bindIS();
  }
  App.register('focus', { init, show() { afLast = performance.now(); schedule(afLoop); }, hide() {} });
  window.__focusLab = { af, is, afFrame, defocus, blurDisc, vOf, sOf, isRender };
})();
