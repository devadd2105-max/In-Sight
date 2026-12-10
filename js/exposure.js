/* 4 · Exposure simulator — one consistent model: EV = log2(N²/t), collected light vs ISO gain, thin-lens blur */
(() => {
  const $ = s => document.querySelector(s);
  const NL = [1.4, 1.6, 1.8, 2, 2.2, 2.5, 2.8, 3.2, 3.5, 4, 4.5, 5, 5.6, 6.3, 7.1, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22];
  const NEXACT = NL.map((_, i) => Math.pow(2, (i + 3) / 6));            // 2^(i/6) from f/1.41
  const TLAB = ['30"', '25"', '20"', '15"', '13"', '10"', '8"', '6"', '5"', '4"', '3.2"', '2.5"', '2"', '1.6"', '1.3"', '1"', '0.8"', '0.6"', '0.5"', '0.4"', '0.3"', '1/4', '1/5', '1/6', '1/8', '1/10', '1/13', '1/15', '1/20', '1/25', '1/30', '1/40', '1/50', '1/60', '1/80', '1/100', '1/125', '1/160', '1/200', '1/250', '1/320', '1/400', '1/500', '1/640', '1/800', '1/1000', '1/1250', '1/1600', '1/2000', '1/2500', '1/3200', '1/4000', '1/5000', '1/6400', '1/8000'];
  const tOf = i => Math.pow(2, -(i - 15) / 3);
  const ISOL = [100, 125, 160, 200, 250, 320, 400, 500, 640, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000, 6400, 8000, 10000, 12800, 16000, 20000, 25600];
  const isoOf = i => 100 * Math.pow(2, i / 3);
  const W = 480, H = 320, RN = 3, FULL = 40000;
  const G = new Float32Array(65536); for (let i = 0; i < G.length; i++) { let u = Math.random() || 1e-9, v = Math.random(); G[i] = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  const bg = document.createElement('canvas'), fg = document.createElement('canvas'); bg.width = fg.width = W; bg.height = fg.height = H;
  let S = {}, pending = false;

  function read() {
    const N = NEXACT[+$('#exN').value], t = tOf(+$('#exT').value), iso = isoOf(+$('#exI').value);
    return { EVs: +$('#exScene').value, mode: $('#exMode').value, Ni: +$('#exN').value, Ti: +$('#exT').value, Ii: +$('#exI').value, N, t, iso, comp: +$('#exC').value / 3, f: +$('#exF').value, s: +$('#exD').value / 10, v: +$('#exSpeed').value };
  }
  function solveMode(p) {
    const target = p.EVs - p.comp;                 // wanted EV100-equivalent of settings
    if (p.mode === 'A') { const t = p.N * p.N / Math.pow(2, target + Math.log2(p.iso / 100)); const i = Math.max(0, Math.min(54, Math.round(15 - 3 * Math.log2(t)))); $('#exT').value = i; }
    if (p.mode === 'S') { const N = Math.sqrt(p.t * Math.pow(2, target + Math.log2(p.iso / 100))); const i = Math.max(0, Math.min(24, Math.round(6 * Math.log2(N) - 3))); $('#exN').value = i; }
    $('#exN').disabled = p.mode === 'S'; $('#exT').disabled = p.mode === 'A';
  }

  /* ---------- scene drawing (values are reflectance ×100 into 8-bit; >1 handled via a separate highlight channel) ---------- */
  const R = (x, c) => { x.fillStyle = `rgb(${c.map(v => Math.min(255, Math.round(v * 100))).join(',')})`; };   // refl 0..2.55
  function drawBg(x, p) {
    const k = D => p.f / D * W / 36, cy = H / 2;
    x.clearRect(0, 0, W, H);
    if (p.EVs >= 9) {
      const g = x.createLinearGradient(0, 0, 0, cy); g.addColorStop(0, 'rgb(40,70,120)'); g.addColorStop(1, 'rgb(110,140,170)'); x.fillStyle = g; x.fillRect(0, 0, W, cy + 2);
      R(x, [2.4, 2.4, 2.3]); for (let c = 0; c < 4; c++) { x.beginPath(); x.ellipse(W / 2 + (c - 1.5) * 34 * k(300), cy - 14 * k(300) - (c % 2) * 6 * k(300), 22 * k(300), 7 * k(300), 0, 0, 7); x.fill(); }
      R(x, [.12, .16, .2]); x.beginPath(); x.moveTo(0, cy); for (let i = -60; i <= 60; i++) x.lineTo(W / 2 + i * 12 * k(400), cy - (14 + 10 * Math.sin(i * .7)) * k(400)); x.lineTo(W, cy); x.fill();
      R(x, [.18, .22, .12]); x.fillRect(0, cy, W, H - cy);
      const D = 30, kk = k(D), base = cy + 1.6 * kk;
      R(x, [.85, .82, .76]); x.fillRect(W / 2 + 4 * kk, base - 9 * kk, 14 * kk, 9 * kk);
      R(x, [.03, .03, .035]); for (let i = 0; i < 4; i++) x.fillRect(W / 2 + (5.5 + i * 3.2) * kk, base - 7 * kk, 1.6 * kk, 2.2 * kk); x.fillRect(W / 2 + 9 * kk, base - 3 * kk, 2 * kk, 3 * kk);
      for (let i = -9; i < 3; i++) { R(x, [.05, .11, .05]); const tx = W / 2 + i * 4.3 * kk, th = (6 + (i % 3) * 1.5) * kk; x.beginPath(); x.moveTo(tx, base - th); x.lineTo(tx - th * .28, base); x.lineTo(tx + th * .28, base); x.fill(); }
      R(x, [.25, .25, .24]); x.fillRect(0, base, W, 2.5 * kk);
    } else if (p.EVs >= 6) {
      R(x, [.32, .26, .2]); x.fillRect(0, 0, W, H);
      const kk = k(6), base = H / 2 + 1.6 * kk;
      R(x, [9, 9, 8.5]); x.fillRect(W / 2 - 4.5 * kk, H / 2 - 1.2 * kk, 2.4 * kk, 2.2 * kk);       // window: far brighter than room
      R(x, [.08, .06, .05]); x.fillRect(W / 2 + 1.5 * kk, H / 2 - .6 * kk, 2.6 * kk, 2.2 * kk);
      R(x, [.55, .4, .22]); for (let i = 0; i < 5; i++) x.fillRect(W / 2 + (1.7 + i * .5) * kk, H / 2 - .4 * kk, .3 * kk, .6 * kk);
      R(x, [.12, .09, .07]); x.fillRect(0, base, W, H - base);
      R(x, [5, 4.2, 3]); x.beginPath(); x.arc(W / 2 + 6 * kk, H / 2 - 1.8 * kk, .25 * kk, 0, 7); x.fill();
    } else {
      R(x, [.004, .006, .012]); x.fillRect(0, 0, W, H);
      const kk = k(25), base = H / 2 + 1.6 * kk;
      R(x, [.02, .02, .025]); x.fillRect(W / 2 - 14 * kk, base - 14 * kk, 26 * kk, 14 * kk);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { R(x, (i + j) % 3 ? [1.6, 1.2, .6] : [.01, .01, .01]); x.fillRect(W / 2 + (-12 + i * 4) * kk, base - (12 - j * 4) * kk, 1.8 * kk, 2 * kk); }
      R(x, [.015, .013, .012]); x.fillRect(0, base, W, H - base);
      [-10, 6].forEach(lx => { R(x, [.03, .03, .03]); x.fillRect(W / 2 + lx * kk, base - 5 * kk, .2 * kk, 5 * kk); R(x, [25, 20, 11]); x.beginPath(); x.arc(W / 2 + lx * kk, base - 5 * kk, .35 * kk, 0, 7); x.fill(); });
    }
  }
  function drawSubject(x, p) {
    x.clearRect(0, 0, W, H);
    const k = p.f / p.s * W / 36, cx = W / 2, feet = H / 2 + 1.6 * k;
    if (p.v >= 15) {
      R(x, [.5, .06, .05]); x.fillRect(cx - 2.2 * k, feet - 1.35 * k, 4.4 * k, .9 * k); x.fillRect(cx - 1.2 * k, feet - 1.75 * k, 2.4 * k, .5 * k);
      R(x, [.15, .2, .28]); x.fillRect(cx - 1.0 * k, feet - 1.68 * k, 1.0 * k, .35 * k); x.fillRect(cx + .1 * k, feet - 1.68 * k, .9 * k, .35 * k);
      R(x, [.02, .02, .02]); [-1.4, 1.4].forEach(o => { x.beginPath(); x.arc(cx + o * k, feet - .35 * k, .35 * k, 0, 7); x.fill(); });
      return;
    }
    if (p.v >= 5) { R(x, [.03, .03, .03]); x.lineWidth = .05 * k; x.strokeStyle = x.fillStyle; [-.55, .55].forEach(o => { x.beginPath(); x.arc(cx + o * k, feet - .35 * k, .34 * k, 0, 7); x.stroke(); }); }
    const top = feet - 1.75 * k;
    R(x, [.05, .05, .07]); x.fillRect(cx - .2 * k, feet - .85 * k, .16 * k, .85 * k); x.fillRect(cx + .04 * k, feet - .85 * k, .16 * k, .85 * k);
    R(x, [.45, .07, .05]); x.fillRect(cx - .25 * k, top + .28 * k, .5 * k, .65 * k);
    R(x, [.55, .38, .28]); x.beginPath(); x.arc(cx, top + .14 * k, .12 * k, 0, 7); x.fill();
    R(x, [.04, .03, .02]); x.beginPath(); x.arc(cx, top + .1 * k, .12 * k, Math.PI, 0); x.fill();
  }
  function blurFast(a, w, h, r, ch, horizOnly) {   // running-sum box blur, integer radius
    r = Math.round(r); if (r < 1) return;
    const out = new Float32Array(a.length), lines = horizOnly ? [true] : [true, false];
    for (const horiz of lines) {
      const L = horiz ? w : h, M = horiz ? h : w, src = a;
      for (let m = 0; m < M; m++) for (let c = 0; c < ch; c++) {
        const idx = l => (horiz ? (m * w + l) : (l * w + m)) * ch + c;
        let s = 0; for (let d = -r; d <= r; d++) s += src[idx(Math.min(L - 1, Math.max(0, d)))];
        for (let l = 0; l < L; l++) { out[idx(l)] = s / (2 * r + 1); s += src[idx(Math.min(L - 1, l + r + 1))] - src[idx(Math.max(0, l - r))]; }
      }
      a.set(out);
    }
  }

  function render() {
    pending = false;
    const p0 = read(); solveMode(p0); const p = read(); S = p;
    $('#exNv').textContent = 'f/' + NL[p.Ni]; $('#exTv').textContent = TLAB[p.Ti]; $('#exIv').textContent = ISOL[p.Ii];
    $('#exCv').textContent = (p.comp > 0 ? '+' : '') + (Math.round(p.comp * 3) / 3).toFixed(1) + ' EV'; $('#exFv').textContent = p.f + ' mm'; $('#exDv').textContent = p.s.toFixed(1) + ' m';
    const EVset = Math.log2(p.N * p.N / p.t) - Math.log2(p.iso / 100), delta = p.EVs - EVset, c = p.EVs - Math.log2(p.N * p.N / p.t);
    // geometry
    const fm = p.f, sm = p.s * 1000, Db = (p.EVs >= 9 ? 30 : p.EVs >= 6 ? 6 : 25) * 1000;
    const bMM = fm * fm / (p.N * (sm - fm)) * Math.abs(Db - sm) / Db, bPx = bMM / 36 * W;
    const motionMM = p.v * fm / p.s * p.t, motionPx = motionMM / 36 * W;
    drawBg(bg.getContext('2d'), p); drawSubject(fg.getContext('2d'), p);
    const B = bg.getContext('2d').getImageData(0, 0, W, H).data, F = fg.getContext('2d').getImageData(0, 0, W, H).data;
    const bf = new Float32Array(W * H * 3), ff = new Float32Array(W * H * 4);
    for (let i = 0, j = 0, q = 0; i < B.length; i += 4, j += 3, q += 4) {
      bf[j] = B[i] / 100; bf[j + 1] = B[i + 1] / 100; bf[j + 2] = B[i + 2] / 100;
      const a = F[i + 3] / 255; ff[q] = F[i] / 100 * a; ff[q + 1] = F[i + 1] / 100 * a; ff[q + 2] = F[i + 2] / 100 * a; ff[q + 3] = a;
    }
    // highlight sources are drawn with refl capped at 2.55 by 8-bit; boost tagged bright colours
    for (let j = 0; j < bf.length; j += 3) { const m = Math.max(bf[j], bf[j + 1], bf[j + 2]); if (m >= 2.5) { const boost = p.EVs >= 9 ? 1.2 : p.EVs >= 6 ? 3.6 : 10; bf[j] *= boost; bf[j + 1] *= boost; bf[j + 2] *= boost; } }
    if (bPx > 1) { blurFast(bf, W, H, bPx / 2.6, 3); blurFast(bf, W, H, bPx / 2.6, 3); }
    if (motionPx > 1) blurFast(ff, W, H, motionPx / 2, 4, true);
    // compose, expose, noise, encode
    const out = $('#exCanvas'), ox = out.getContext('2d'); out.width = W; out.height = H;
    const img = ox.createImageData(W, H), d = img.data, gain = p.iso / 100, eScale = FULL * Math.pow(2, c), blink = $('#exBlink').checked;
    const hist = new Uint32Array(64); let clip = 0, gi = Math.floor(Math.random() * 60000);
    const enc = v => { v = Math.max(0, v); if (v >= 1) return 255; return Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - .055)); };
    for (let i = 0, j = 0, q = 0, px = 0; px < W * H; px++, i += 4, j += 3, q += 4) {
      const a = ff[q + 3]; let isClip = false; const rgb = [0, 0, 0];
      for (let ch = 0; ch < 3; ch++) {
        const refl = bf[j + ch] * (1 - a) + ff[q + ch];
        let e = Math.min(FULL, refl * eScale);
        e += Math.sqrt(e + RN * RN) * G[(gi++) & 65535];
        const v = e * gain / FULL;
        if (v >= 1) isClip = true;
        rgb[ch] = enc(v);
      }
      if (isClip) clip++;
      if (isClip && blink && ((px % W + Math.floor(px / W)) % 10 < 4)) { d[i] = 230; d[i + 1] = 40; d[i + 2] = 200; }
      else { d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; }
      d[i + 3] = 255;
      hist[Math.min(63, (rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722) >> 2)]++;
    }
    ox.putImageData(img, 0, 0);
    ox.fillStyle = 'rgba(0,0,0,.55)'; ox.fillRect(0, H - 20, W, 20); ox.fillStyle = '#e7e6e2'; ox.font = '12px IBM Plex Mono';
    ox.fillText(`${TLAB[p.Ti]}  f/${NL[p.Ni]}  ISO ${ISOL[p.Ii]}  ${p.f}mm`, 8, H - 6);
    ox.fillStyle = '#9aa0a6'; ox.fillText('Illustrative scene', W - 136, H - 6);
    // histogram
    const hc = $('#exHist'), hx = hc.getContext('2d'), mx = Math.max(...hist.slice(1, 63)) || 1;
    hx.clearRect(0, 0, hc.width, hc.height); hx.fillStyle = '#202327'; hx.fillRect(0, 0, hc.width, hc.height);
    hist.forEach((v, i) => { const hh = Math.min(1, v / mx) * (hc.height - 4); hx.fillStyle = i === 63 || i === 0 ? '#e06c6c' : '#9aa0a6'; hx.fillRect(i * hc.width / 64, hc.height - hh, hc.width / 64 - 1, hh); });
    // meter
    const shown = Math.max(-3.2, Math.min(3.2, -(EVset - p.EVs)));
    $('#exNeedle').style.left = `calc(${(shown + 3) / 6 * 100}% - 1px)`;
    // stats
    const eMid = Math.min(FULL, .18 * eScale), snr = eMid / Math.sqrt(eMid + RN * RN);
    const cc = .03, Hf = fm * fm / (p.N * cc) + fm, near = sm * (Hf - fm) / (Hf + sm - 2 * fm), far = sm < Hf ? sm * (Hf - fm) / (Hf - sm) : Infinity;
    const box = (k, v) => `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div></div>`;
    const m6k = mm => (mm / 36 * 6000);
    S.m = { delta, motion6k: m6k(motionMM), blur6k: m6k(bMM), snr, clip: clip / (W * H) };
    $('#exStats').innerHTML = box('Exposure vs meter', (delta >= 0 ? '+' : '') + delta.toFixed(2) + ' EV') + box('Settings EV₁₀₀', (EVset + Math.log2(p.iso / 100)).toFixed(1)) +
      box('Motion blur (6000 px frame)', m6k(motionMM).toFixed(0) + ' px') + box('Background blur disc', m6k(bMM).toFixed(0) + ' px') +
      box('Depth of field', isFinite(far) ? ((far - near) / 1000).toFixed(2) + ' m' : `${(near / 1000).toFixed(1)} m → ∞`) + box('Mid-grey SNR', snr.toFixed(1)) +
      box('Clipped pixels', (clip / (W * H) * 100).toFixed(1) + ' %') + box('Light collected vs ISO 100 ideal', (c >= 0 ? '+' : '') + c.toFixed(1) + ' stops');
  }
  const req = () => { if (!pending) { pending = true; requestAnimationFrame(render); } };

  /* ---------- challenges ---------- */
  const CH = [
    { id: 'ch-freeze', name: 'Freeze the cyclist', desc: 'Overcast. Stop the cyclist with motion blur under 6 px on a 6000 px frame, exposed within ⅓ stop.', load: { scene: 12, speed: 7, mode: 'M', f: 85, d: 80 },
      test: m => [[Math.abs(m.delta) <= .34, 'exposure within ±⅓ EV'], [m.motion6k <= 6, 'motion blur ≤ 6 px']] },
    { id: 'ch-portrait', name: 'Melt the background', desc: 'Make the background blur disc at least 60 px (1 % of frame width) while the subject stays sharp and correctly exposed.', load: { scene: 12, speed: 0, mode: 'A', f: 50, d: 60 },
      test: m => [[Math.abs(m.delta) <= .34, 'exposure within ±⅓ EV'], [m.blur6k >= 60, 'background blur ≥ 60 px'], [m.motion6k <= 6, 'subject sharp']] },
    { id: 'ch-night', name: 'Night street, handheld', desc: 'A walking subject at night. Keep motion blur ≤ 12 px and mid-grey SNR ≥ 8, within ⅔ stop. You will have to trade light against blur against noise.', load: { scene: 3, speed: 1.4, mode: 'M', f: 50, d: 40 },
      test: m => [[Math.abs(m.delta) <= .67, 'exposure within ±⅔ EV'], [m.motion6k <= 12, 'motion blur ≤ 12 px'], [m.snr >= 8, 'SNR ≥ 8']] },
  ];
  function renderCh() {
    $('#exChal').innerHTML = CH.map((c, i) => `<div class="card"><div class="row" style="justify-content:space-between"><b>${c.name}</b><span class="small mono" id="chs${i}"></span></div><div class="small muted">${c.desc}</div><div class="row" style="margin-top:6px"><button data-l="${i}">Load scene</button><button data-c="${i}" class="primary">Check</button></div><div class="small" id="chr${i}"></div></div>`).join('');
    $('#exChal').querySelectorAll('[data-l]').forEach(b => b.onclick = () => {
      const L = CH[+b.dataset.l].load; $('#exScene').value = L.scene; $('#exSpeed').value = L.speed; $('#exMode').value = L.mode; $('#exF').value = L.f; $('#exD').value = L.d; $('#exC').value = 0; render();
    });
    $('#exChal').querySelectorAll('[data-c]').forEach(b => b.onclick = () => {
      const i = +b.dataset.c, c = CH[i], L = c.load;
      if (+$('#exScene').value !== L.scene || +$('#exSpeed').value !== L.speed) { $('#chr' + i).innerHTML = '<span class="muted">Load this challenge\'s scene first.</span>'; return; }
      const res = c.test(S.m), ok = res.every(r => r[0]);
      $('#chr' + i).innerHTML = res.map(r => `<span style="color:${r[0] ? 'var(--ver)' : 'var(--bad)'}">${r[0] ? '✓' : '✗'} ${r[1]}</span>`).join(' · ');
      if (ok) { $('#chs' + i).innerHTML = '<span class="ok">DONE</span>'; App.award(c.id, 50, c.name); }
    });
  }

  function init() {
    $('#exN').max = NL.length - 1; $('#exT').max = TLAB.length - 1; $('#exI').max = ISOL.length - 1;
    ['#exN', '#exT', '#exI', '#exC', '#exF', '#exD'].forEach(s => $(s).addEventListener('input', req));
    ['#exScene', '#exMode', '#exSpeed', '#exBlink'].forEach(s => $(s).addEventListener('change', req));
    renderCh(); render();
  }
  App.register('exposure', { init });
})();
