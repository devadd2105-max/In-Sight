/* 2 · Follow the light — exact 2D meridional ray trace through spherical surfaces (Snell's law + Cauchy dispersion) */
(() => {
  const $ = s => document.querySelector(s);
  const GLASS = { BK7: [1.5168, 64.17], BAF10: [1.6700, 47.11], SF10: [1.72828, 28.53] };
  const LF = .4861, LD = .5876, LC = .6563;
  const WAVES = [{ l: .6563, c: '#ff6b6b' }, { l: .5461, c: '#7ee08a' }, { l: .4861, c: '#6ba8ff' }];
  function nGlass(g, l) {
    if (!g || g === 'air') return 1;
    const [nd, vd] = GLASS[g], dF = (nd - 1) / vd, B = dF / (1 / LF ** 2 - 1 / LC ** 2), A = nd - B / LD ** 2;
    return A + B / (l * l);
  }
  const NS = [1.4, 2, 2.8, 4, 5.6, 8, 11, 16], DS = [300, 500, 1000, 2000, 5000, Infinity];
  const sag = (R, h) => !isFinite(R) ? 0 : R - Math.sign(R) * Math.sqrt(Math.max(0, R * R - h * h));

  function lens() {
    const p = $('#optPreset').value;
    if (p === 'singlet') return { name: 'singlet', surf: [{ z: 0, R: 51.5, g: 'BK7' }, { z: 6, R: -51.5, g: 'air' }], semi: 12.5 };
    if (p === 'doublet') return { name: 'doublet', surf: [{ z: 0, R: 33.3, g: 'BAF10' }, { z: 9, R: -22.3, g: 'SF10' }, { z: 11.5, R: -291.1, g: 'air' }], semi: 12.7 };
    let R1 = +$('#optR1').value, R2 = +$('#optR2').value;
    if (Math.abs(R2) >= 195) R2 = Infinity; if (Math.abs(R2) < 20) R2 = R2 < 0 ? -20 : 20;
    let t = 6, semi = Math.min(12.5, .95 * Math.min(Math.abs(R1), isFinite(R2) ? Math.abs(R2) : 1e9));
    // make sure the element has a physical edge
    for (let k = 0; k < 40 && t - sag(R1, semi) + sag(R2, semi) < .8; k++) semi *= .95;
    return { name: 'custom', surf: [{ z: 0, R: R1, g: 'BK7' }, { z: t, R: R2, g: 'air' }], semi, R1, R2 };
  }

  // trace one ray; returns {pts:[[z,y]], y, z, dz, dy, blocked}
  function trace(L, z0, y0, dz, dy, l) {
    const pts = [[z0, y0]]; let n1 = 1, z = z0, y = y0;
    const m = Math.hypot(dz, dy); dz /= m; dy /= m;
    for (const s of L.surf) {
      let t;
      if (!isFinite(s.R)) t = (s.z - z) / dz;
      else {
        const cz = s.z + s.R, oz = z - cz, b = oz * dz + y * dy, c = oz * oz + y * y - s.R * s.R, disc = b * b - c;
        if (disc < 0) return { pts, blocked: true };
        const r1 = -b - Math.sqrt(disc), r2 = -b + Math.sqrt(disc);
        const c1 = z + r1 * dz, c2 = z + r2 * dz;
        t = Math.abs(c1 - s.z) < Math.abs(c2 - s.z) ? r1 : r2;
      }
      z += t * dz; y += t * dy; pts.push([z, y]);
      if (Math.abs(y) > L.semi) return { pts, blocked: true };
      let nz, ny; if (!isFinite(s.R)) { nz = -1; ny = 0; } else { nz = (z - (s.z + s.R)) / s.R; ny = y / s.R; }
      if (nz * dz + ny * dy > 0) { nz = -nz; ny = -ny; }
      const n2 = nGlass(s.g, l), eta = n1 / n2, ci = -(nz * dz + ny * dy), k = 1 - eta * eta * (1 - ci * ci);
      if (k < 0) return { pts, blocked: true };
      const f = eta * ci - Math.sqrt(k); dz = eta * dz + f * nz; dy = eta * dy + f * ny; n1 = n2;
    }
    return { pts, z, y, dz, dy, blocked: false };
  }
  const atZ = (r, zs) => r.y + (zs - r.z) / r.dz * r.dy;
  function paraxial(L, l, u) {
    if (!isFinite(u)) { const r = trace(L, -30, .05, 1, 0, l); const zc = r.z - r.y / r.dy * r.dz; return { zi: zc, efl: -.05 / (r.dy / r.dz) }; }
    const r = trace(L, -u, 0, u, .05, l); return { zi: r.z - r.y / r.dy * r.dz };
  }

  let st = {};
  function compute() {
    const L = lens(), N = NS[+$('#optN').value], u = DS[+$('#optD').value], fa = +$('#optF').value * Math.PI / 180;
    const efl = paraxial(L, .5461, Infinity).efl, D = Math.min(L.semi * 1.96, efl / N);
    const zImg = paraxial(L, .5461, u).zi, zs = zImg + +$('#optS').value * .05;
    const rgb = $('#optRGB').checked, waves = rgb ? WAVES : [WAVES[1]];
    const rays = [], nR = 15; let blocked = 0, total = 0;
    for (const w of waves) for (let i = 0; i < nR; i++) {
      const ys = -D / 2 + D * i / (nR - 1);
      let z0, y0, dz, dy;
      if (!isFinite(u)) { dz = Math.cos(fa); dy = -Math.sin(fa); z0 = -28; y0 = ys + 28 * Math.tan(fa); }
      else { const h = u * Math.tan(fa); z0 = -u; y0 = h; dz = u; dy = ys - h; }
      const r = trace(L, z0, y0, dz, dy, w.l); r.c = w.c; r.l = w.l; rays.push(r); total++; if (r.blocked) blocked++;
    }
    st = { L, N, u, fa, efl, D, zImg, zs, rays, blocked, total, waves };
  }
  function spotAt(zs, onlyL) {
    const ys = st.rays.filter(r => !r.blocked && (!onlyL || r.l === onlyL)).map(r => atZ(r, zs));
    if (!ys.length) return { rms: NaN, ys };
    const m = ys.reduce((a, b) => a + b, 0) / ys.length;
    return { rms: Math.sqrt(ys.reduce((a, b) => a + (b - m) ** 2, 0) / ys.length), ys, m };
  }

  function draw() {
    compute();
    const cv = $('#optCanvas'), x = cv.getContext('2d'), W = cv.width, H = cv.height;
    x.clearRect(0, 0, W, H); x.fillStyle = '#0e0f11'; x.fillRect(0, 0, W, H);
    const zoom = $('#optZoom').checked;
    let zmin, zmax, sx, sy, cy = H / 2;
    if (!zoom) { zmin = -28; zmax = Math.max(st.zs, st.zImg) + 14; sx = sy = Math.min(W / (zmax - zmin), (H - 30) / (2 * st.L.semi * 1.25)); zmax = zmin + W / sx; }
    else {
      zmin = st.zs - 4; zmax = st.zs + 1.5; sx = W / (zmax - zmin);
      let my = .05; st.rays.forEach(r => { if (!r.blocked) [zmin, zmax].forEach(z => my = Math.max(my, Math.abs(atZ(r, z)))); });
      const sp = spotAt(st.zs); cy = H / 2 + (sp.m || 0) * 0; sy = (H / 2 - 20) / my;
    }
    const X = z => (z - zmin) * sx, Y = y => cy - y * sy;
    // axis
    x.strokeStyle = '#2c3035'; x.setLineDash([5, 6]); x.beginPath(); x.moveTo(0, cy); x.lineTo(W, cy); x.stroke(); x.setLineDash([]);
    // glass
    if (!zoom) {
      const S = st.L.surf;
      for (let i = 0; i < S.length - 1; i++) {
        const a = S[i], b = S[i + 1], h = st.L.semi; x.beginPath();
        for (let k = 0; k <= 30; k++) { const yy = -h + 2 * h * k / 30; x.lineTo(X(a.z + sag(a.R, yy)), Y(yy)); }
        for (let k = 30; k >= 0; k--) { const yy = -h + 2 * h * k / 30; x.lineTo(X(b.z + sag(b.R, yy)), Y(yy)); }
        x.closePath(); x.fillStyle = a.g === 'SF10' ? 'rgba(150,170,230,.22)' : 'rgba(150,210,255,.16)'; x.fill();
        x.strokeStyle = 'rgba(170,215,255,.6)'; x.lineWidth = 1.2; x.stroke();
      }
      // aperture stop blades
      x.fillStyle = '#9aa0a6'; const sh = st.D / 2;
      x.fillRect(X(-1.5) - 2, Y(st.L.semi + 3), 4, (st.L.semi + 3 - sh) * sy); x.fillRect(X(-1.5) - 2, Y(-sh), 4, (st.L.semi + 3 - sh) * sy);
      x.fillStyle = '#9aa0a6'; x.font = '12px IBM Plex Mono'; x.fillText(`stop f/${st.N}`, X(-1.5) - 30, Y(st.L.semi + 4.5));
    }
    // rays
    x.globalCompositeOperation = 'lighter'; x.lineWidth = zoom ? 1.2 : 1;
    st.rays.forEach(r => {
      x.strokeStyle = r.c; x.globalAlpha = r.blocked ? .35 : .75; x.beginPath();
      r.pts.forEach((p, i) => { const zz = Math.max(p[0], zmin - 5); const yy = p[0] < zmin ? p[1] + (zmin - p[0]) * ((r.pts[1] ? r.pts[1][1] - p[1] : 0) / ((r.pts[1] ? r.pts[1][0] : p[0] + 1) - p[0])) : p[1]; i ? x.lineTo(X(p[0]), Y(p[1])) : x.moveTo(X(zz), Y(yy)); });
      if (!r.blocked) { const ze = zmax + 2; x.lineTo(X(ze), Y(atZ(r, ze))); }
      x.stroke();
    });
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    // sensor
    x.strokeStyle = '#e6a23c'; x.lineWidth = 3; x.beginPath(); x.moveTo(X(st.zs), zoom ? 10 : Y(18)); x.lineTo(X(st.zs), zoom ? H - 10 : Y(-18)); x.stroke();
    x.fillStyle = '#e6a23c'; x.font = '12px IBM Plex Mono'; x.fillText('sensor', X(st.zs) + 6, zoom ? 22 : Y(17));
    if (zoom) { x.fillStyle = '#9aa0a6'; x.fillText(`zoomed: ${(zmax - zmin).toFixed(1)} mm wide · vertical scale exaggerated`, 10, H - 10); }
    stats();
  }

  function stats() {
    const sp = spotAt(st.zs), N = st.N, airy = 2.44 * .55 * N;
    const ca = st.waves.length > 1 ? (paraxial(st.L, .6563, st.u).zi - paraxial(st.L, .4861, st.u).zi) : NaN;
    // spherical: marginal green ray axis crossing vs paraxial (on-axis only)
    let sa = NaN;
    if (st.fa === 0) { const g = st.rays.filter(r => r.l === .5461 && !r.blocked); const mr = g[g.length - 1]; if (mr) sa = (mr.z - mr.y / mr.dy * mr.dz) - paraxial(st.L, .5461, st.u).zi; }
    const vig = st.blocked / st.total * 100;
    const box = (k, v) => `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div></div>`;
    $('#optStats').innerHTML = box('Focal length (paraxial)', st.efl.toFixed(1) + ' mm') + box('Entrance pupil', st.D.toFixed(1) + ' mm') +
      box('RMS blur on sensor', isNaN(sp.rms) ? '—' : (sp.rms * 1000).toFixed(1) + ' µm') + box('Airy disk ⌀ (λ 550 nm)', airy.toFixed(1) + ' µm') +
      box('Colour focus shift (red−blue)', isNaN(ca) ? 'turn on RGB' : (ca * 1000).toFixed(0) + ' µm') + box('Spherical aberration', isNaN(sa) ? 'on-axis only' : (sa * 1000).toFixed(0) + ' µm') +
      box('Rays vignetted', vig.toFixed(0) + ' %') + box('Image distance', (st.zImg - st.L.surf[st.L.surf.length - 1].z).toFixed(1) + ' mm behind lens');
    let note = '';
    if (st.L.name === 'singlet' && st.waves.length > 1) note = 'In a single element, blue (higher index) focuses closer than red. That is <b>longitudinal chromatic aberration</b>. Switch to the doublet to see it nearly cancel. ';
    if (st.L.name === 'doublet') note = 'The flint element\'s negative power and high dispersion cancel the crown\'s colour error, so red and blue land close together. ';
    if (!isNaN(sp.rms) && airy / 2 > sp.rms * 1000 * 1.5) note += `At f/${N} the blur from <b>diffraction</b> (Airy disk ${airy.toFixed(1)} µm) is larger than the geometric blur, so stopping down further makes the image softer. `;
    else if (N <= 2 && st.fa === 0) note += 'At wide apertures the outer rays focus short, which is <b>spherical aberration</b>. Stop down and watch the RMS blur fall. ';
    if (st.fa > 8) note += 'Off-axis rays are clipped by the lens rim. That is <b>mechanical vignetting</b>, and it darkens the corners. ';
    $('#optNote').innerHTML = note + '<span class="tag SIMPLIFIED">SIMPLIFIED</span> 2D meridional trace with thin-edged elements and no coatings.';
    $('#optNv').textContent = 'f/' + N; $('#optDv').textContent = isFinite(st.u) ? (st.u / 1000) + ' m' : '∞';
    $('#optFv').textContent = $('#optF').value + '°'; $('#optSv').textContent = (+$('#optS').value * .05 >= 0 ? '+' : '') + (+$('#optS').value * .05).toFixed(2) + ' mm';
    if (st.L.name === 'custom') { $('#r1v').textContent = st.L.R1 + ' mm'; $('#r2v').textContent = isFinite(st.L.R2) ? st.L.R2 + ' mm' : 'flat'; }
  }

  function bestFocus() {
    compute();
    let best = 0, bv = 1e9;
    for (let k = -60; k <= 60; k++) { const r = spotAt(st.zImg + k * .05).rms; if (r < bv) { bv = r; best = k; } }
    $('#optS').value = best; draw();
    App.award('opt-af', 15, 'found best focus');
    if (st.L.name === 'doublet') App.award('opt-doublet', 15, 'focused an achromat');
  }

  /* ---------- DoF ---------- */
  const DN = [1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22, 32];
  function dof() {
    const f = +$('#dfF').value, N = DN[+$('#dfN').value], c = +$('#dofFmt').value, s = 300 * 10 ** (+$('#dfS').value / 100 * Math.log10(333));
    const H = f * f / (N * c) + f, near = s * (H - f) / (H + s - 2 * f), far = s < H ? s * (H - f) / (H - s) : Infinity;
    $('#dfFv').textContent = f + ' mm'; $('#dfNv').textContent = 'f/' + N; $('#dfSv').textContent = (s / 1000).toFixed(2) + ' m';
    const m = v => !isFinite(v) ? '∞' : v >= 1000 ? (v / 1000).toFixed(2) + ' m' : (v / 10).toFixed(1) + ' cm';
    const box = (k, v) => `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div></div>`;
    $('#dofStats').innerHTML = box('Near limit', m(near)) + box('Far limit', m(far)) + box('Total depth', isFinite(far) ? m(far - near) : '∞') + box('Hyperfocal', m(H));
    const cv = $('#dofCanvas'), x = cv.getContext('2d'), W = cv.width, Hh = cv.height;
    x.clearRect(0, 0, W, Hh);
    const lo = Math.log10(200), hi = Math.log10(200000), X = v => 30 + (W - 60) * (Math.log10(Math.min(Math.max(v, 200), 200000)) - lo) / (hi - lo);
    x.fillStyle = '#202327'; x.fillRect(30, 50, W - 60, 22);
    x.fillStyle = 'rgba(230,162,60,.45)'; x.fillRect(X(near), 50, (isFinite(far) ? X(far) : W - 30) - X(near), 22);
    x.fillStyle = '#e6a23c'; x.fillRect(X(s) - 2, 40, 4, 42);
    x.fillStyle = '#9aa0a6'; x.font = '13px IBM Plex Mono';
    [[300, '0.3m'], [1000, '1m'], [3000, '3m'], [10000, '10m'], [30000, '30m'], [100000, '100m']].forEach(([v, t]) => { x.fillRect(X(v), 74, 1, 6); x.fillText(t, X(v) - 14, 96); });
    x.fillStyle = '#e7e6e2'; x.fillText('acceptably sharp zone', X(near), 36);
  }

  /* ---------- FOV comparison ---------- */
  function fov() {
    const cv = $('#fovCanvas'), x = cv.getContext('2d'), W = cv.width, H = cv.height;
    const fw = W, fh = W * 2 / 3 > H ? H : W * 2 / 3, ox = (W - fh * 1.5) / 2, ww = fh * 1.5;
    const g = x.createLinearGradient(0, 0, 0, fh); g.addColorStop(0, '#2c4a6e'); g.addColorStop(.55, '#a9c3d8'); g.addColorStop(.56, '#4f6a46'); g.addColorStop(1, '#2e4029');
    x.fillStyle = g; x.fillRect(ox, 0, ww, fh);
    x.fillStyle = '#5c6f86'; x.beginPath(); x.moveTo(ox, fh * .55); for (let i = 0; i <= 12; i++) x.lineTo(ox + ww * i / 12, fh * (.38 + .1 * Math.sin(i * 1.7))); x.lineTo(ox + ww, fh * .55); x.fill();
    for (let i = 0; i < 9; i++) { const tx = ox + ww * (.05 + i * .11), th = fh * (.12 + (i % 3) * .03); x.fillStyle = '#29402a'; x.beginPath(); x.moveTo(tx, fh * .6 - th); x.lineTo(tx - th * .3, fh * .6); x.lineTo(tx + th * .3, fh * .6); x.fill(); }
    // lighthouse subject at centre
    const cx = ox + ww / 2, cy = fh * .52;
    x.fillStyle = '#ece6dc'; x.beginPath(); x.moveTo(cx - 9, cy + 30); x.lineTo(cx - 6, cy - 22); x.lineTo(cx + 6, cy - 22); x.lineTo(cx + 9, cy + 30); x.fill();
    x.fillStyle = '#c94a3a'; x.fillRect(cx - 7, cy - 6, 14, 8); x.fillRect(cx - 8, cy + 12, 16, 7); x.fillStyle = '#f0c27a'; x.fillRect(cx - 5, cy - 30, 10, 8);
    x.fillStyle = 'rgba(0,0,0,.6)'; x.font = '600 14px IBM Plex Sans';
    [[24, '#e7e6e2'], [50, '#7aa7e0'], [85, '#6fbf8a'], [200, '#e6a23c']].forEach(([f, c]) => {
      const k = 24 / f, rw = ww * k, rh = fh * k, aov = 2 * Math.atan(36 / (2 * f)) * 180 / Math.PI;
      x.strokeStyle = c; x.lineWidth = 2; x.strokeRect(cx - rw / 2 + 1, cy - rh / 2 + 1, rw - 2, rh - 2);
      x.fillStyle = c; x.font = '500 13px IBM Plex Mono'; x.fillText(`${f}mm · ${aov.toFixed(0)}°`, cx - rw / 2 + 6, cy - rh / 2 + 16);
    });
    x.fillStyle = '#9aa0a6'; x.font = '11px IBM Plex Sans'; x.fillText('Illustrative scene', ox + 6, fh - 8);
  }

  function init() {
    ['#optN', '#optD', '#optF', '#optS', '#optR1', '#optR2', '#optRGB', '#optZoom'].forEach(s => $(s).addEventListener('input', draw));
    $('#optPreset').onchange = () => { $('#customCtl').style.display = $('#optPreset').value === 'custom' ? '' : 'none'; $('#optS').value = 0; draw(); };
    $('#optAF').onclick = bestFocus;
    ['#dfF', '#dfN', '#dfS', '#dofFmt'].forEach(s => $(s).addEventListener('input', dof));
    draw(); dof(); fov();
  }
  App.register('light', { init });
})();
