/* 8 · Photograph autopsy — reads EXIF locally and keeps three things apart:
   what the file RECORDS, what can be MEASURED from its pixels, and what can only be ESTIMATED */
(() => {
  const $ = s => document.querySelector(s);
  const TAGS = {   // tag id → name (Exif 2.3 / CIPA DC-008, TIFF 6.0)
    0x010F: 'Make', 0x0110: 'Model', 0x0112: 'Orientation', 0x0131: 'Software', 0x0132: 'DateTime',
    0x829A: 'ExposureTime', 0x829D: 'FNumber', 0x8822: 'ExposureProgram', 0x8827: 'ISO',
    0x9003: 'DateTimeOriginal', 0x9204: 'ExposureBias', 0x9207: 'MeteringMode', 0x9209: 'Flash',
    0x920A: 'FocalLength', 0xA002: 'PixelXDimension', 0xA003: 'PixelYDimension', 0xA402: 'ExposureMode',
    0xA403: 'WhiteBalance', 0xA405: 'FocalLengthIn35mmFilm', 0xA432: 'LensSpecification', 0xA433: 'LensMake', 0xA434: 'LensModel',
    0x8769: 'ExifIFD', 0x8825: 'GPSIFD',
  };
  const PROGRAM = ['Not defined', 'Manual', 'Program AE', 'Aperture priority', 'Shutter priority', 'Creative program', 'Action program', 'Portrait mode', 'Landscape mode'];
  const METER = { 0: 'Unknown', 1: 'Average', 2: 'Centre-weighted average', 3: 'Spot', 4: 'Multi-spot', 5: 'Pattern (evaluative / matrix)', 6: 'Partial', 255: 'Other' };

  // minimal EXIF reader for JPEG files (APP1 "Exif")
  function readExif(buf) {
    const v = new DataView(buf);
    if (v.getUint16(0) !== 0xFFD8) throw new Error('This is not a JPEG file.');
    let o = 2;
    while (o + 4 < v.byteLength) {
      const marker = v.getUint16(o), len = v.getUint16(o + 2);
      if (marker === 0xFFE1 && v.getUint32(o + 4) === 0x45786966) return parseTiff(v, o + 10);
      if (marker === 0xFFDA) break;
      o += 2 + len;
    }
    return null;
  }
  function parseTiff(v, t) {
    const le = v.getUint16(t) === 0x4949, u16 = p => v.getUint16(p, le), u32 = p => v.getUint32(p, le), s32 = p => v.getInt32(p, le);
    if (u16(t + 2) !== 42) throw new Error('Damaged EXIF header.');
    const out = {};
    const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
    function ifd(p, depth) {
      if (depth > 3 || p + 2 > v.byteLength) return;
      const n = u16(p);
      for (let i = 0; i < n; i++) {
        const e = p + 2 + i * 12, tag = u16(e), type = u16(e + 2), cnt = u32(e + 4), sz = (SIZE[type] || 1) * cnt;
        const vp = sz <= 4 ? e + 8 : t + u32(e + 8);
        if (vp + sz > v.byteLength) continue;
        const name = TAGS[tag]; if (!name) continue;
        let val;
        if (type === 2) { val = ''; for (let k = 0; k < cnt; k++) { const c = v.getUint8(vp + k); if (!c) break; val += String.fromCharCode(c); } val = val.trim(); }
        else if (type === 3) val = cnt === 1 ? u16(vp) : Array.from({ length: cnt }, (_, k) => u16(vp + 2 * k));
        else if (type === 4) val = u32(vp);
        else if (type === 9) val = s32(vp);
        else if (type === 5 || type === 10) {
          const r = k => { const a = type === 5 ? u32(vp + 8 * k) : s32(vp + 8 * k), b = type === 5 ? u32(vp + 8 * k + 4) : s32(vp + 8 * k + 4); return b ? a / b : 0; };
          val = cnt === 1 ? r(0) : Array.from({ length: cnt }, (_, k) => r(k));
        } else val = v.getUint8(vp);
        if (name === 'ExifIFD') ifd(t + val, depth + 1);
        else if (name === 'GPSIFD') out.GPS = true;
        else out[name] = val;
      }
    }
    ifd(t + u32(t + 4), 0);
    return out;
  }

  const fmtT = t => t >= 1 ? t.toFixed(1).replace(/\.0$/, '') + ' s' : '1/' + Math.round(1 / t) + ' s';
  const row = (k, v, cls = '') => `<tr><td class="muted">${k}</td><td class="${cls}">${v}</td></tr>`;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  function evName(ev) {
    const L = [[16, 'bright sun on snow or sand'], [15, 'bright, direct sun'], [13, 'hazy sun or light overcast'], [11, 'heavy overcast or open shade'], [8, 'bright indoor or sunset'], [5, 'normal home lighting at night'], [2, 'dim street light'], [-1, 'moonlit landscape']];
    for (const [e, n] of L) if (ev >= e - 1) return n;
    return 'very dark scene';
  }

  function analyse(ex, img, sample) {
    const R = [], M = [], E = [], U = [];
    // --- RECORDED (exactly what the file says) ---
    if (!ex || !Object.keys(ex).length) R.push(row('Metadata', 'None found. It may have been removed by an app, a website or an editor.', 'warn'));
    else {
      if (ex.Make || ex.Model) R.push(row('Camera', esc([ex.Make, ex.Model].filter(Boolean).join(' '))));
      if (ex.LensModel) R.push(row('Lens', esc(ex.LensModel)));
      if (ex.DateTimeOriginal) R.push(row('Taken', esc(ex.DateTimeOriginal)));
      if (ex.ExposureTime) R.push(row('Shutter speed', fmtT(ex.ExposureTime)));
      if (ex.FNumber) R.push(row('Aperture', 'f/' + (+ex.FNumber.toFixed(1))));
      if (ex.ISO) R.push(row('ISO', Array.isArray(ex.ISO) ? ex.ISO[0] : ex.ISO));
      if (ex.FocalLength) R.push(row('Focal length', (+ex.FocalLength.toFixed(1)) + ' mm'));
      if (ex.FocalLengthIn35mmFilm) R.push(row('35 mm equivalent focal length', ex.FocalLengthIn35mmFilm + ' mm'));
      if (ex.ExposureBias !== undefined) R.push(row('Exposure compensation', (ex.ExposureBias > 0 ? '+' : '') + (+ex.ExposureBias.toFixed(2)) + ' EV'));
      if (ex.ExposureProgram !== undefined) R.push(row('Exposure mode', PROGRAM[ex.ExposureProgram] || 'Other'));
      if (ex.MeteringMode !== undefined) R.push(row('Metering', METER[ex.MeteringMode] || 'Other'));
      if (ex.Flash !== undefined) R.push(row('Flash', ex.Flash & 1 ? 'Fired' : 'Did not fire'));
      if (ex.WhiteBalance !== undefined) R.push(row('White balance', ex.WhiteBalance ? 'Manual' : 'Auto'));
      if (ex.Software) R.push(row('Software', esc(ex.Software)));
      if (ex.GPS) R.push(row('Location', 'GPS coordinates are present in this file. They are not shown here. Remove them before sharing the photo publicly.', 'warn'));
    }
    // --- MEASURED from the pixels ---
    if (img) {
      const c = document.createElement('canvas'), sc = Math.min(1, 400 / Math.max(img.width, img.height));
      c.width = Math.max(1, Math.round(img.width * sc)); c.height = Math.max(1, Math.round(img.height * sc));
      const x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height).data, hist = new Array(64).fill(0);
      let sum = 0, hi = 0, lo = 0, n = d.length / 4;
      for (let i = 0; i < d.length; i += 4) {
        const yv = .2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2]; sum += yv; hist[Math.min(63, yv >> 2)]++;
        if (d[i] >= 254 || d[i + 1] >= 254 || d[i + 2] >= 254) hi++;
        if (yv <= 2) lo++;
      }
      M.push(row('Size', `${img.width} × ${img.height} px (${(img.width * img.height / 1e6).toFixed(1)} MP)`));
      M.push(row('Average brightness', `${Math.round(sum / n)} / 255`));
      M.push(row('Clipped highlights', `${(hi / n * 100).toFixed(1)}% of pixels have a channel at maximum`));
      M.push(row('Crushed shadows', `${(lo / n * 100).toFixed(1)}% of pixels are near black`));
      drawHist(hist);
    } else drawHist(null);
    // --- ESTIMATED (calculations from the recorded values, each with its assumption) ---
    const N = ex && ex.FNumber, t = ex && ex.ExposureTime, iso = ex && (Array.isArray(ex.ISO) ? ex.ISO[0] : ex.ISO), f = ex && ex.FocalLength, f35 = ex && ex.FocalLengthIn35mmFilm;
    if (N && t && iso) {
      const ev100 = Math.log2(N * N / t) - Math.log2(iso / 100);
      const bias = ex.ExposureBias || 0;
      E.push(row('Scene light level', `about EV ${(ev100 + bias).toFixed(1)} at ISO 100, typical of ${evName(ev100 + bias)}`, 'est'));
      E.push(row('', `<span class="small muted">Assumes the camera exposed "correctly". Works out log₂(N²/t) − log₂(ISO/100) and corrects for the ${bias ? (bias > 0 ? '+' : '') + bias.toFixed(1) + ' EV' : '0 EV'} compensation.</span>`));
    }
    if (f && f35) {
      const crop = f35 / f;
      E.push(row('Sensor size', `crop factor ≈ ${crop.toFixed(2)} (about ${crop < 1.15 ? 'full frame' : crop < 1.45 ? 'APS-C (Canon ×1.6 / others ×1.5)' : crop < 2.3 ? 'Micro Four Thirds or 1-inch-type' : 'a small phone-type sensor'})`, 'est'));
      if (N) E.push(row('Full-frame equivalent aperture', `≈ f/${(N * crop).toFixed(1)} for depth of field (exposure is still f/${(+N.toFixed(1))})`, 'est'));
      E.push(row('Horizontal angle of view', `≈ ${(2 * Math.atan(36 / (2 * f35)) * 180 / Math.PI).toFixed(0)}°`, 'est'));
      if (t) E.push(row('Handheld shake risk', t <= 1 / f35 ? 'Low by the 1/focal-length rule of thumb' : `Higher than the 1/focal-length rule (1/${Math.round(f35)} s). Stabilisation or a support may have been used. Look closely at the image to check.`, 'est'));
      const dist = +$('#apDist').value;
      if (N) {
        const c = .03 / crop, H = f * f / (N * c) + f, s = dist * 1000;
        const near = s * (H - f) / (H + s - 2 * f), far = s < H ? s * (H - f) / (H - s) : Infinity;
        E.push(row(`Depth of field <span class="small muted">(if the subject was ${dist} m away)</span>`, far === Infinity ? `from ${(near / 1000).toFixed(2)} m to infinity` : `${(near / 1000).toFixed(2)} m to ${(far / 1000).toFixed(2)} m (${((far - near) / 10).toFixed(0)} cm deep)`, 'est'));
      }
    } else if (f) E.push(row('Sensor size', 'Cannot be estimated: the 35 mm equivalent focal length is missing.', 'muted'));
    // --- UNKNOWABLE from this file ---
    U.push('The real distance to the subject: EXIF rarely records it reliably, so the depth of field above uses the distance you set.');
    U.push('Whether the picture was edited or cropped. Editing software may or may not change the metadata, and metadata can be faked.');
    U.push('Whether the stabiliser was switched on, unless the maker\'s private notes record it.');
    U.push('Exactly how the camera processed the image: its pipeline is proprietary.');
    $('#apRecorded').innerHTML = (sample ? `<tr><td colspan="2" class="small" style="color:var(--ill)">Sample values made up for this demonstration, not from a real photo.</td></tr>` : '') + R.join('');
    $('#apMeasured').innerHTML = M.join('') || row('Pixels', 'No image loaded.');
    $('#apEstimated').innerHTML = E.join('') || row('Estimates', 'Not enough recorded values (aperture, shutter speed and ISO are needed).', 'muted');
    $('#apUnknown').innerHTML = U.map(u => `<li>${u}</li>`).join('');
    App.award('ap-run', 30, 'performed a photograph autopsy');
  }
  function drawHist(h) {
    const cv = $('#apHist'), x = cv.getContext('2d'), W = cv.width, H = cv.height;
    x.clearRect(0, 0, W, H); x.fillStyle = '#15171a'; x.fillRect(0, 0, W, H);
    if (!h) return;
    const m = Math.max(...h) || 1; x.fillStyle = '#c9c7c1';
    h.forEach((v, i) => { const bh = v / m * (H - 6); x.fillRect(i * W / 64, H - bh, W / 64 - 1, bh); });
  }

  let last = null;
  function load(file) {
    $('#apErr').textContent = '';
    const r = new FileReader();
    r.onload = () => {
      let ex = null;
      try { ex = readExif(r.result); } catch (e) { $('#apErr').textContent = e.message + ' The autopsy reads JPEG files. HEIC, PNG and RAW files are not supported here.'; }
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => { $('#apPreview').src = url; $('#apPreview').hidden = false; last = [ex, img, false]; analyse(ex, img, false); };
      img.onerror = () => { last = [ex, null, false]; analyse(ex, null, false); };
      img.src = url;
    };
    r.readAsArrayBuffer(file);
  }
  function sample() {
    const c = document.createElement('canvas'); c.width = 600; c.height = 400; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 400); g.addColorStop(0, '#f6c27a'); g.addColorStop(.6, '#c4693b'); g.addColorStop(1, '#2a1c18'); x.fillStyle = g; x.fillRect(0, 0, 600, 400);
    x.fillStyle = '#fff6dc'; x.beginPath(); x.arc(420, 230, 40, 0, 7); x.fill();
    x.fillStyle = '#1a1412'; x.fillRect(0, 300, 600, 100); x.fillRect(140, 180, 18, 130);
    const img = new Image();
    img.onload = () => { $('#apPreview').src = img.src; $('#apPreview').hidden = false; const ex = { Make: 'Sample', Model: 'Demo camera', LensModel: '70-200mm f/2.8 (sample)', ExposureTime: 1 / 500, FNumber: 4, ISO: 200, FocalLength: 200, FocalLengthIn35mmFilm: 200, ExposureBias: -.7, ExposureProgram: 3, MeteringMode: 5, Flash: 16, WhiteBalance: 0, DateTimeOriginal: '2026:12:10 18:42:07' }; last = [ex, img, true]; analyse(ex, img, true); };
    img.src = c.toDataURL('image/jpeg', .9);
  }
  function init() {
    $('#apFile').onchange = e => e.target.files[0] && load(e.target.files[0]);
    $('#apSample').onclick = sample;
    $('#apDist').oninput = () => { $('#apDistV').textContent = $('#apDist').value + ' m'; if (last) analyse(...last); };
    drawHist(null);
  }
  App.register('autopsy', { init });
  window.__autopsy = { readExif, parseTiff };
})();
