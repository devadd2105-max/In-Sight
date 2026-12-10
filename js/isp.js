/* 5 · Build the photograph — simplified educational image signal processing pipeline */
(() => {
  const $ = s => document.querySelector(s);
  const W = 240, H = 160, NPX = W * H, BL = 512, WL = 16383, FULL = 40000;
  const ILLUM = [1.0, .62, .32], SENS = [.55, 1.0, .75];          // tungsten-like light, illustrative channel sensitivity
  const gauss = (() => { const g = new Float32Array(1 << 16); for (let i = 0; i < g.length; i++) { const u = Math.random() || 1e-9, v = Math.random(); g[i] = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); } let k = 0; return () => g[(k++) & 65535]; })();
  const cfa = (x, y) => (y & 1) ? ((x & 1) ? 2 : 1) : ((x & 1) ? 1 : 0);   // RGGB → 0 R,1 G,2 B

  /* ---------- the scene the lens projects (linear, relative to diffuse white = 1) ---------- */
  const scene = new Float32Array(NPX * 3);
  (function makeScene() {
    const P = [[.40, .26, .2], [.75, .55, .45], [.22, .3, .45], [.2, .28, .12], [.35, .32, .55], [.3, .6, .55], [.75, .35, .08], [.15, .2, .5], [.65, .2, .25], [.2, .1, .25], [.55, .7, .15], [.85, .6, .1],
      [.08, .1, .4], [.15, .45, .15], [.55, .08, .08], [.9, .8, .1], [.65, .2, .5], [.05, .3, .5], [.95, .95, .95], [.6, .6, .6], [.36, .36, .36], [.19, .19, .19], [.09, .09, .09], [.03, .03, .03]];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let c = [.22 + .05 * (x / W), .2, .17];
      if (x >= 8 && x < 128 && y >= 8 && y < 92) { const i = Math.floor((x - 8) / 20), j = Math.floor((y - 8) / 21); if ((x - 8) % 20 > 1 && (y - 8) % 21 > 1) c = P[j * 6 + i]; else c = [.02, .02, .02]; }
      if (x >= 150 && x < 232 && y >= 8 && y < 70) { c = (x % 27 < 2 || y % 31 < 2 || x < 152 || y < 10) ? [.12, .09, .06] : [2.6 + y * .03, 3.0 + y * .03, 4.2]; }
      if (x >= 150 && x < 232 && y >= 78 && y < 124) { const dx = x - 191, dy = y - 101, r2 = dx * dx + dy * dy; const v = .5 + .5 * Math.cos(r2 * .045); c = [.04 + .8 * v, .04 + .8 * v, .04 + .8 * v]; }
      if (y >= 132 && y < 152 && x >= 8 && x < 232) { const v = Math.pow((x - 8) / 224, 2.2) * .95 + .005; c = [v, v, v]; }
      if (x >= 130 && x < 146 && y >= 96 && y < 128) { const v = ((x - 130) % 4 < 2) ? .9 : .03; c = [v, v, v]; }
      scene.set(c, (y * W + x) * 3);
    }
  })();

  function capture(underStops = 0) {
    const raw = new Uint16Array(NPX), k = .9 * Math.pow(2, -underStops);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = cfa(x, y), v = scene[(y * W + x) * 3 + c] * ILLUM[c] * SENS[c] * k;
      let e = Math.min(FULL, v * FULL); e += Math.sqrt(e) * gauss();
      raw[y * W + x] = Math.max(0, Math.min(WL, Math.round(BL + e * (WL - BL) / FULL + 2.5 * gauss())));
    }
    return raw;
  }
  let RAW = capture();

  /* ---------- stages ---------- */
  const P = { bl: 512, dm: 'bilinear', wb: 'auto', kelvin: 3000, hl: true, nr: .5, col: 1, ev: 0, curve: 'standard', sharp: .8, q: 80 };
  const STAGES = [
    { id: 'read', n: 'Sensor readout', label: 'SIMPLIFIED' }, { id: 'black', n: 'A/D + black level', label: 'SIMPLIFIED' }, { id: 'demosaic', n: 'Demosaicing', label: 'SIMPLIFIED' },
    { id: 'wb', n: 'White balance', label: 'SIMPLIFIED' }, { id: 'nr', n: 'Noise reduction', label: 'ILLUSTRATIVE' }, { id: 'color', n: 'Colour transform', label: 'ILLUSTRATIVE' },
    { id: 'tone', n: 'Tone mapping', label: 'SIMPLIFIED' }, { id: 'sharp', n: 'Sharpening', label: 'SIMPLIFIED' }, { id: 'jpeg', n: 'Encode JPEG', label: 'VERIFIED' }, { id: 'store', n: 'File storage', label: 'ILLUSTRATIVE' },
  ];
  let cur = 0, OUT = [], visited = new Set();

  const lin2srgb = v => v <= 0 ? 0 : v >= 1 ? 1 : (v <= .0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - .055);
  const srgb2lin = v => v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4);
  function demosaic(m, method) {
    const o = new Float32Array(NPX * 3);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) {
      let s = 0, n = 0;
      if (cfa(x, y) === c) { s = m[y * W + x]; n = 1; }
      else if (method === 'nearest') {
        for (let dy = 0; dy < 2 && !n; dy++) for (let dx = 0; dx < 2 && !n; dx++) { const xx = (x & ~1) + dx, yy = (y & ~1) + dy; if (xx < W && yy < H && cfa(xx, yy) === c) { s = m[yy * W + xx]; n = 1; } }
      } else {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H || cfa(xx, yy) !== c) continue; if (c === 1 && dx && dy) continue; s += m[yy * W + xx]; n++; }
      }
      o[(y * W + x) * 3 + c] = n ? s / n : 0;
    }
    return o;
  }
  function boxRGB(a, r, chans = [0, 1, 2]) {
    const o = new Float32Array(a), t = new Float32Array(a);
    for (const c of chans) {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let d = -r; d <= r; d++) { const xx = x + d; if (xx >= 0 && xx < W) { s += a[(y * W + xx) * 3 + c]; n++; } } t[(y * W + x) * 3 + c] = s / n; }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let d = -r; d <= r; d++) { const yy = y + d; if (yy >= 0 && yy < H) { s += t[(yy * W + x) * 3 + c]; n++; } } o[(y * W + x) * 3 + c] = s / n; }
    }
    return o;
  }
  function wbGains(mode, img) {
    const day = [1 / SENS[0], 1, 1 / SENS[2]], tung = [ILLUM[1] / (ILLUM[0] * SENS[0]), 1, ILLUM[1] / (ILLUM[2] * SENS[2])];
    if (mode === 'none') return [1, 1, 1];
    if (mode === 'daylight') return day;
    if (mode === 'tungsten') return tung;
    if (mode === 'kelvin') { const m = 1e6 / P.kelvin, w = Math.max(-.3, Math.min(1.3, (m - 1e6 / 6500) / (1e6 / 2800 - 1e6 / 6500))); return day.map((d, i) => Math.exp(Math.log(d) + w * (Math.log(tung[i]) - Math.log(d)))); }
    let s = [0, 0, 0], n = 0; for (let i = 0; i < NPX; i++) { const r = img[i * 3], g = img[i * 3 + 1], b = img[i * 3 + 2]; if (Math.max(r, g, b) < .95) { s[0] += r; s[1] += g; s[2] += b; n++; } }
    return [s[1] / s[0], 1, s[1] / s[2]];
  }
  const CM = [[1.62, -.45, -.17], [-.24, 1.48, -.24], [.02, -.52, 1.5]];   // illustrative camera→sRGB matrix (rows sum to 1)
  function tone(v, curve) {
    v = Math.max(0, v);
    if (curve !== 'linear') v = v < .8 ? v : .8 + .2 * (1 - Math.exp(-(v - .8) / .2));
    let y = lin2srgb(v);
    if (curve === 'standard') y = y < .5 ? .5 * Math.pow(2 * y, 1.25) : 1 - .5 * Math.pow(2 * (1 - y), 1.25);
    if (curve === 'flat') y = y < .5 ? .5 * Math.pow(2 * y, .8) : 1 - .5 * Math.pow(2 * (1 - y), .8);
    return y;
  }

  function process(raw, p, upto = 9) {
    const out = [];
    out[0] = { mono: true, data: Float32Array.from(raw, v => v / WL), cfa: true };
    const bl = p.bl, m = Float32Array.from(raw, v => Math.max(0, (v - bl) / (WL - BL)));
    out[1] = { mono: true, data: m, cfa: true };
    let rgb = demosaic(m, p.dm); out[2] = { data: rgb, lin: true };
    const g = wbGains(p.wb, rgb), wb = new Float32Array(rgb.length);
    for (let i = 0; i < NPX; i++) for (let c = 0; c < 3; c++) wb[i * 3 + c] = rgb[i * 3 + c] * g[c];
    if (p.hl) for (let i = 0; i < NPX; i++) { const sat = rgb[i * 3] > .98 || rgb[i * 3 + 1] > .98 || rgb[i * 3 + 2] > .98; if (sat) { const mx = Math.max(wb[i * 3], wb[i * 3 + 1], wb[i * 3 + 2]); wb[i * 3] = wb[i * 3 + 1] = wb[i * 3 + 2] = Math.max(mx, 1); } }
    out[3] = { data: wb, lin: true, gains: g };
    let nr = wb;
    if (p.nr > 0) {
      const Y = new Float32Array(NPX * 3), C = new Float32Array(NPX * 3);
      for (let i = 0; i < NPX; i++) { const y = .2126 * wb[i * 3] + .7152 * wb[i * 3 + 1] + .0722 * wb[i * 3 + 2]; for (let c = 0; c < 3; c++) { Y[i * 3 + c] = y; C[i * 3 + c] = wb[i * 3 + c] - y; } }
      const Cb = boxRGB(C, 2), Yb = boxRGB(Y, 1, [0]);
      nr = new Float32Array(NPX * 3);
      for (let i = 0; i < NPX; i++) { const yv = Y[i * 3] + (Yb[i * 3] - Y[i * 3]) * p.nr * .7; for (let c = 0; c < 3; c++) nr[i * 3 + c] = yv + C[i * 3 + c] + (Cb[i * 3 + c] - C[i * 3 + c]) * Math.min(1, p.nr * 1.6); }
    }
    out[4] = { data: nr, lin: true };
    const col = new Float32Array(NPX * 3), k = p.col;
    for (let i = 0; i < NPX; i++) for (let r = 0; r < 3; r++) { let s = 0; for (let c = 0; c < 3; c++) s += ((r === c ? 1 : 0) + (CM[r][c] - (r === c ? 1 : 0)) * k) * nr[i * 3 + c]; col[i * 3 + r] = s; }
    out[5] = { data: col, lin: true };
    const tn = new Float32Array(NPX * 3), ex = Math.pow(2, p.ev);
    for (let i = 0; i < tn.length; i++) tn[i] = tone(col[i] * ex, p.curve);
    out[6] = { data: tn };
    const sh = new Float32Array(tn);
    if (p.sharp > 0) { const bl1 = boxRGB(tn, 1); for (let i = 0; i < sh.length; i++) sh[i] = Math.max(0, Math.min(1, tn[i] + (tn[i] - bl1[i]) * p.sharp)); }
    out[7] = { data: sh };
    return out;
  }

  /* ---------- drawing ---------- */
  function paint(cv, st) {
    const zoom = $('#ispZoom').checked, x = cv.getContext('2d');
    cv.width = W; cv.height = H;
    if (st.url) { const im = new Image(); im.onload = () => { x.imageSmoothingEnabled = !zoom; zoom ? x.drawImage(im, 90, 60, 60, 40, 0, 0, W, H) : x.drawImage(im, 0, 0); }; im.src = st.url; return; }
    const img = x.createImageData(W, H), d = img.data, showCfa = $('#ispCfa') && $('#ispCfa').checked;
    for (let i = 0; i < NPX; i++) {
      let r, g, b;
      if (st.mono) { const v = st.data[i], e = Math.round(lin2srgb(v * (st.cfa && showCfa ? 1.6 : 1)) * 255); r = g = b = e; if (st.cfa && showCfa) { const c = cfa(i % W, Math.floor(i / W)); r = c === 0 ? e : e * .25; g = c === 1 ? e : e * .25; b = c === 2 ? e : e * .25; } }
      else if (st.lin) { r = lin2srgb(st.data[i * 3]) * 255; g = lin2srgb(st.data[i * 3 + 1]) * 255; b = lin2srgb(st.data[i * 3 + 2]) * 255; }
      else { r = st.data[i * 3] * 255; g = st.data[i * 3 + 1] * 255; b = st.data[i * 3 + 2] * 255; }
      d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = 255;
    }
    if (zoom) { const t = document.createElement('canvas'); t.width = W; t.height = H; t.getContext('2d').putImageData(img, 0, 0); x.imageSmoothingEnabled = false; x.drawImage(t, 90, 60, 60, 40, 0, 0, W, H); }
    else x.putImageData(img, 0, 0);
  }
  function sceneState() { return { data: scene.map(v => v), lin: true }; }
  function toCanvas(st) { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), im = x.createImageData(W, H); for (let i = 0; i < NPX; i++) { im.data[i * 4] = st.data[i * 3] * 255; im.data[i * 4 + 1] = st.data[i * 3 + 1] * 255; im.data[i * 4 + 2] = st.data[i * 3 + 2] * 255; im.data[i * 4 + 3] = 255; } x.putImageData(im, 0, 0); return c; }

  function run() {
    OUT = process(RAW, P);
    const url = toCanvas(OUT[7]).toDataURL('image/jpeg', P.q / 100);
    OUT[8] = { url, bytes: Math.round((url.length - 23) * 3 / 4) };
    OUT[9] = { url, bytes: OUT[8].bytes };
    const before = cur === 0 ? sceneState() : OUT[cur - 1];
    paint($('#ispBefore'), before); paint($('#ispAfter'), OUT[cur]);
    $('#ispBA').classList.toggle('pix', $('#ispZoom').checked);
  }

  function panel() {
    const s = STAGES[cur], sl = (id, lbl, min, max, step, val, fmt) => `<div class="ctl"><label>${lbl} <b id="${id}v">${fmt(val)}</b></label><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"></div>`;
    const sel = (id, lbl, opts, val) => `<div class="ctl"><label>${lbl}</label><select id="${id}" style="width:100%">${opts.map(o => `<option value="${o[0]}" ${o[0] === val ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></div>`;
    const T = {
      read: ['The sensor delivers one number per photosite: <b>14-bit values from 0 to 16 383</b>. Each pixel recorded only red, only green or only blue, so the frame has no colour yet. A <b>black level offset</b> of 512 keeps noise from going below zero. "Input" shows the scene the lens projected.', `<label class="small"><input type="checkbox" id="ispCfa"> Tint each photosite by its filter colour</label>`],
      black: ['The camera subtracts the black level and scales to 0–1. Without that step, shadows are lifted and colours are skewed, because the offset is not proportional to light. Try a wrong value.', sl('ispBL', 'Black level subtracted', 0, 1024, 16, P.bl, v => v + ' DN')],
      demosaic: ['<b>Demosaicing</b> estimates the two missing colours at each pixel from its neighbours. Zoom into the ring pattern and the stripes. Nearest-neighbour gives jagged edges, and every method can create false colour on fine detail. The green cast is normal at this point because white balance has not been applied yet.', sel('ispDM', 'Method', [['nearest', 'Nearest neighbour (crude)'], ['bilinear', 'Bilinear interpolation']], P.dm)],
      wb: ['<b>White balance</b> multiplies each channel so that neutral objects come out neutral. It corrects both the warm light and the sensor\'s uneven channel response. After the gains, clipped highlights would turn pink unless the camera neutralises them.', sel('ispWB', 'Setting', [['none', 'None (raw channel balance)'], ['daylight', 'Daylight preset (wrong here)'], ['tungsten', 'Tungsten preset'], ['auto', 'Auto (grey-world estimate)'], ['kelvin', 'Custom colour temperature']], P.wb) + sl('ispK', 'Colour temperature', 2500, 7500, 100, P.kelvin, v => v + ' K') + `<label class="small"><input type="checkbox" id="ispHL" ${P.hl ? 'checked' : ''}> Neutralise clipped highlights</label>`],
      nr: ['Noise reduction separates <b>luminance</b> (detail) from <b>chroma</b> (colour). Colour noise can be smoothed hard, but luma smoothing erases texture. Every camera handles this trade-off its own way.', sl('ispNR', 'Strength', 0, 1, .05, P.nr, v => Math.round(v * 100) + ' %')],
      color: ['A <b>3×3 matrix</b> converts the sensor\'s colour response into a standard space (sRGB here). Its rows sum to 1, so whites stay white while saturation and hue are corrected. The values here are illustrative, because real matrices are measured for each sensor.', sl('ispCol', 'Matrix strength', 0, 1.6, .05, P.col, v => v.toFixed(2) + '×')],
      tone: ['<b>Tone mapping</b> compresses linear sensor values into the 0–1 display range. It applies a highlight shoulder, the sRGB gamma, and a contrast curve that sets the camera\'s "look". After this stage the data is no longer linear.', sl('ispEV', 'Brightness', -2, 2, .1, P.ev, v => (v > 0 ? '+' : '') + v.toFixed(1) + ' EV') + sel('ispCurve', 'Curve', [['linear', 'Gamma only'], ['standard', 'Standard (S-curve)'], ['flat', 'Flat (for grading)']], P.curve)],
      sharp: ['<b>Unsharp masking</b> adds back the difference between the image and a blurred copy. It restores the crispness lost to the anti-alias filter and demosaicing. Too much creates halos and amplifies noise.', sl('ispSh', 'Amount', 0, 2.5, .1, P.sharp, v => v.toFixed(1))],
      jpeg: ['The JPEG standard converts to YCbCr, subsamples colour, applies a DCT to 8×8 blocks and quantises the result. Lower quality throws away more high-frequency detail. Zoom in to see the block artefacts.', sl('ispQ', 'Quality', 5, 100, 1, P.q, v => v)],
      store: ['', ''],
    };
    $('#ispPanel').innerHTML = `<div class="row" style="justify-content:space-between"><h3 style="margin:0">${cur + 1}. ${s.n}</h3>${App.tag(s.label)}</div><p class="small" style="margin-top:8px" id="ispText"></p>${T[s.id][1]}<div id="ispExtra"></div>
      <p class="small muted">Preview note: linear stages are shown with sRGB gamma so you can see them. Simplified teaching pipeline.</p>
      <div class="row"><button id="ispPrev">◂ Previous</button><button id="ispNext" class="primary">Next stage ▸</button></div>`;
    panel.T = T; extraUpdate();
    const bind = (id, key, num = true, ev = 'input') => { const e = $('#' + id); if (!e) return; e.addEventListener(ev, () => { P[key] = e.type === 'checkbox' ? e.checked : (num ? +e.value : e.value); run(); panelVals(); }); };
    bind('ispBL', 'bl'); bind('ispDM', 'dm', false, 'change'); bind('ispWB', 'wb', false, 'change'); bind('ispK', 'kelvin'); bind('ispHL', 'hl', false, 'change');
    bind('ispNR', 'nr'); bind('ispCol', 'col'); bind('ispEV', 'ev'); bind('ispCurve', 'curve', false, 'change'); bind('ispSh', 'sharp'); bind('ispQ', 'q');
    const k = $('#ispK'); if (k) k.addEventListener('input', () => { if (P.wb !== 'kelvin') { P.wb = 'kelvin'; $('#ispWB').value = 'kelvin'; run(); extraUpdate(); } });
    const cfaBox = $('#ispCfa'); if (cfaBox) cfaBox.onchange = run;
    $('#ispPrev').onclick = () => go(Math.max(0, cur - 1)); $('#ispNext').onclick = () => go(Math.min(9, cur + 1));
  }
  function extraUpdate() {
    const s = STAGES[cur], T = panel.T;
    let extra = '';
    if (s.id === 'jpeg' || s.id === 'store') {
      const rawB = NPX * 14 / 8, jB = OUT[8] ? OUT[8].bytes : 0, k = 6000 * 4000 / NPX;
      extra = `<div class="stats"><div class="stat"><div class="k">This crop: RAW (14-bit, uncompressed)</div><div class="v">${(rawB / 1024).toFixed(0)} KB</div></div><div class="stat"><div class="k">This crop: JPEG q${P.q}</div><div class="v">${(jB / 1024).toFixed(1)} KB</div></div><div class="stat"><div class="k">Ratio</div><div class="v">${(rawB / jB).toFixed(1)}×</div></div></div>`;
      if (s.id === 'store') {
        const mb = v => (v * k / 1e6).toFixed(1) + ' MB';
        T.store = [`Files go to a RAM <b>buffer</b> first and are then written to the card. Scaled up to a 24-megapixel frame, the same ratios give roughly <b>${mb(rawB)}</b> for an uncompressed RAW and <b>${mb(jB)}</b> for the JPEG. Many cameras also offer losslessly compressed RAW. At an illustrative 250 MB/s card speed, the RAW takes about ${(rawB * k / 250e6 * 1000).toFixed(0)} ms to write. A burst fills the buffer faster than the card can empty it, which is why bursts stop. Real sizes depend on the scene, the compression and the camera.`, ''];
      }
    }
    $('#ispText').innerHTML = T[s.id][0];
    $('#ispExtra').innerHTML = extra + (cur === 3 && OUT[3] ? `<p class="small muted mono">gains R ${OUT[3].gains[0].toFixed(2)} · G 1.00 · B ${OUT[3].gains[2].toFixed(2)}</p>` : '');
  }
  function panelVals() {
    const map = { ispBL: v => v + ' DN', ispK: v => v + ' K', ispNR: v => Math.round(v * 100) + ' %', ispCol: v => (+v).toFixed(2) + '×', ispEV: v => (v > 0 ? '+' : '') + (+v).toFixed(1) + ' EV', ispSh: v => (+v).toFixed(1), ispQ: v => v };
    Object.keys(map).forEach(id => { const e = $('#' + id), b = $('#' + id + 'v'); if (e && b) b.textContent = map[id](+e.value); });
    extraUpdate();
  }
  function go(i) {
    cur = i; visited.add(i);
    document.querySelectorAll('#pipeNav button').forEach((b, j) => b.classList.toggle('on', j === i));
    const btn = document.querySelectorAll('#pipeNav button')[i]; if (btn) btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    run(); panel();
    if (visited.size === 10) App.award('isp-all', 40, 'walked the full pipeline');
  }

  /* ---------- RAW vs JPEG rescue ---------- */
  function rescue(award = true) {
    const u = +$('#rjU').value, raw = capture(u);
    const base = { bl: 512, dm: 'bilinear', wb: 'daylight', kelvin: 5500, hl: true, nr: .3, col: 1, ev: 0, curve: 'standard', sharp: .6 };
    // JPEG path: camera bakes in wrong WB + tone, quantises to 8 bits; then we push in the editor
    const jp = process(raw, base)[7].data, q8 = jp.map(v => Math.round(v * 255) / 255);
    const day = wbGains('daylight'), tung = wbGains('tungsten'), fix = tung.map((t, i) => t / day[i]);
    const J = new Float32Array(q8.length);
    for (let i = 0; i < NPX; i++) for (let c = 0; c < 3; c++) { const lin = srgb2lin(q8[i * 3 + c]) * Math.pow(2, u) * fix[c]; J[i * 3 + c] = Math.round(lin2srgb(lin) * 255) / 255; }
    // RAW path: same capture, corrected before tone mapping in linear float
    const R = process(raw, Object.assign({}, base, { wb: 'tungsten', ev: u }))[7].data;
    const draw = (id, data) => { const c = $(id); c.width = W; c.height = H; c.getContext('2d').drawImage(toCanvas({ data }), 0, 0); };
    draw('#rjJ', J); draw('#rjR', R);
    if (award) App.award('rj-run', 20, 'rescued a RAW file');
  }

  function init() {
    $('#pipeNav').innerHTML = STAGES.map((s, i) => `<button data-i="${i}"><span class="i">${String(i + 1).padStart(2, '0')}</span>${s.n}</button>`).join('');
    document.querySelectorAll('#pipeNav button').forEach(b => b.onclick = () => go(+b.dataset.i));
    $('#ispZoom').onchange = run;
    $('#rjU').addEventListener('input', () => $('#rjUv').textContent = '−' + $('#rjU').value + ' stops'); $('#rjUv').textContent = '−3 stops';
    $('#rjGo').onclick = () => rescue(true);
    go(0); rescue(false);
  }
  App.register('build', { init });
})();
