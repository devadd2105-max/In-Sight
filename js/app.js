/* App shell: routing, XP, badges, quizzes, claim register */
const App = (() => {
  const KEY = 'camlab.v1';
  let state = { xp: 0, done: {}, badges: {} };
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) state = Object.assign(state, s); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} };
  const views = {};           // name -> {init, show, hide, inited}
  const $ = s => document.querySelector(s);

  function tag(label) { return `<span class="tag ${label}">${label}</span>`; }

  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2600);
  }
  /* award XP once per id */
  function award(id, xp, msg) {
    if (state.done[id]) return false;
    state.done[id] = 1; state.xp += xp; save(); renderXP(); checkBadges();
    toast(`+${xp} XP · ${msg}`); return true;
  }
  function renderXP() { $('#xpPill').textContent = `${state.xp} XP`; }

  const BADGES = [
    { id: 'firstShot', name: 'First exposure', test: d => d['seq-mirrorless-mech'] || d['seq-dslr-mech'] || d['seq-mirrorless-efcs'] || d['seq-mirrorless-elec'] },
    { id: 'twoBodies', name: 'Mirror vs no mirror', test: d => d['seq-dslr-mech'] && (d['seq-mirrorless-mech'] || d['seq-mirrorless-efcs'] || d['seq-mirrorless-elec']) },
    { id: 'allShutters', name: 'Three shutters', test: d => d['seq-mirrorless-mech'] && d['seq-mirrorless-efcs'] && d['seq-mirrorless-elec'] },
    { id: 'optician', name: 'Optician', test: d => d['opt-af'] && d['opt-doublet'] },
    { id: 'photonCounter', name: 'Photon counter', test: d => d['sn-iso'] && d['ph-run'] },
    { id: 'exposureAce', name: 'Exposure ace', test: d => d['ch-freeze'] && d['ch-portrait'] && d['ch-night'] },
    { id: 'pipeline', name: 'Pipeline engineer', test: d => d['isp-all'] && d['rj-run'] },
    { id: 'focusPuller', name: 'Focus puller', test: d => d['af-cdaf'] && d['af-track'] },
    { id: 'steady', name: 'Steady hands', test: d => d['is-roll'] && d['is-subject'] },
    { id: 'engineer', name: 'Systems engineer', test: d => d['twin-fault'] && d['td-build'] && d['fs-band'] },
    { id: 'detective', name: 'Photo detective', test: d => d['ap-run'] },
    { id: 'scholar', name: 'Scholar', test: d => Object.keys(d).filter(k => k.startsWith('q-')).length >= 18 },
  ];
  function checkBadges() {
    BADGES.forEach(b => { if (!state.badges[b.id] && b.test(state.done)) { state.badges[b.id] = 1; save(); toast(`Badge unlocked · ${b.name}`); } });
    renderBadges();
  }
  function renderBadges() {
    const el = $('#badgeList'); if (!el) return;
    el.innerHTML = BADGES.map(b => `<span class="badge ${state.badges[b.id] ? 'got' : ''}">${state.badges[b.id] ? '★' : '☆'} ${b.name}</span>`).join('');
  }

  const MODULES = [
    ['Anatomy of a camera', 'b', '3D body + telezoom, 7 views'], ['How lenses work', 'b', 'Ray tracer + DoF'],
    ['How image sensors work', 'b', 'Bayer, noise, readout'], ['What happens when you press the shutter', 'b', '4 capture sequences'],
    ['Understanding exposure', 'b', 'Simulator + challenges'], ['Autofocus systems', 'b', 'PDAF, CDAF, hybrid, AF-S/AF-C'],
    ['Image stabilisation', 'b', 'OIS vs 5-axis IBIS'], ['Image processing', 'b', '10-stage pipeline'],
    ['RAW vs JPEG', 'b', 'Rescue experiment'], ['DSLR vs mirrorless', 'b', '3D architectures + comparison'],
    ['Advanced camera engineering', 'b', 'Digital twin, flash sync, buffer, reassembly'], ['Photograph autopsy', 'b', 'Metadata vs measurement vs estimate'],
  ];
  function renderModules() {
    const lbl = { b: 'BUILT', p: 'PARTIAL', n: 'PLANNED' };
    $('#modList').innerHTML = MODULES.map((m, i) => `<div class="mod"><div><div class="small muted mono">MODULE ${String(i + 1).padStart(2, '0')}</div><div>${m[0]}</div><div class="small muted">${m[2]}</div></div><span class="st ${m[1]}">${lbl[m[1]]}</span></div>`).join('');
  }

  /* ---------- quizzes ---------- */
  const QUIZ = {
    shutter: [
      { q: 'In a mirrorless camera with a mechanical shutter, what must the shutter do first after the full press?', o: ['Flip the mirror up', 'Close, because it was open for live view', 'Open the first curtain straight away', 'Begin the sensor readout'], a: 1, w: 'A mirrorless sensor feeds the EVF, so the shutter stays open between shots. To make a mechanical exposure it first has to close, then open again with the first curtain.' },
      { q: 'At 1/4000 s, why can the whole sensor be exposed even though the curtains take a few milliseconds to cross it?', o: ['The curtains move faster at high speeds', 'The second curtain chases the first, so a narrow slit sweeps across the sensor', 'The sensor is read out at the same time as it is exposed', 'The camera uses a global shutter'], a: 1, w: 'Each row is exposed for the delay between the two curtains. That delay is the exposure time, even though the slit takes longer than that to cross the sensor.' },
      { q: 'Which part does a DSLR use for phase-detection autofocus when you shoot through the optical viewfinder?', o: ['Phase-detect pixels on the main sensor', 'A separate AF module, fed by a secondary mirror', 'The metering sensor in the pentaprism', 'The rear LCD'], a: 1, w: 'Light passes through a semi-transparent area of the main mirror. A sub-mirror reflects it down to a dedicated AF module in the base of the mirror box.' },
      { q: 'What is the main advantage of electronic first-curtain shutter?', o: ['It eliminates rolling shutter completely', 'It avoids shock from the first curtain and reduces shutter lag', 'It allows unlimited flash sync speeds', 'It makes the sensor more sensitive'], a: 1, w: 'The exposure starts with an electronic sensor reset, and a mechanical second curtain ends it. That removes vibration from the first curtain. At very fast speeds it can slightly affect out-of-focus highlights.' },
    ],
    light: [
      { q: 'Why do red and blue rays come to focus at slightly different distances behind a simple lens?', o: ['Diffraction', 'Glass refracts different wavelengths by different amounts (dispersion)', 'The aperture is too small', 'The sensor has a Bayer filter'], a: 1, w: 'The refractive index depends on wavelength. That is longitudinal chromatic aberration, and an achromatic doublet pairs two glasses so it largely cancels.' },
      { q: 'Stopping down from f/2 to f/16 mostly reduces spherical aberration because…', o: ['The marginal rays that focus too short are blocked', 'The focal length changes', 'The glass becomes thinner', 'Diffraction cancels it'], a: 0, w: 'Spherical aberration grows quickly with ray height. A smaller stop removes the outer rays. Stop down too far, though, and diffraction blur (Airy disk ≈ 2.44·λ·N) takes over.' },
      { q: 'You are at the same spot and swap a 24 mm lens for an 85 mm lens. What changes?', o: ['Perspective', 'Angle of view and magnification', 'Exposure at the same f-number', 'Sensor size'], a: 1, w: 'Perspective depends on where you stand. Focal length only crops in and magnifies. At the same f-number, the exposure is the same.' },
    ],
    sensor: [
      { q: 'Raising ISO from 100 to 1600 with the same aperture and shutter speed…', o: ['Lets the sensor collect 16× more photons', 'Amplifies the same signal 16×, so the image is brighter but photon noise is no better', 'Makes the sensor physically more sensitive', 'Increases dynamic range'], a: 1, w: 'The number of photons is set by the scene, the aperture and the exposure time. ISO adds gain, which can lower read-noise effects a little but also reduces highlight headroom.' },
      { q: 'Why does a Bayer sensor have twice as many green sites as red or blue?', o: ['Green light carries more energy', "Human vision gets most of its sense of detail from wavelengths near green", 'Green filters are cheaper', 'Red and blue are captured by the microlenses'], a: 1, w: 'Luminance detail is concentrated around green wavelengths, so sampling green more often improves perceived resolution.' },
      { q: 'A propeller looks bent in a photo taken with a fully electronic shutter. The cause is…', o: ['Lens distortion', 'Rows were read at different moments while the blades moved', 'Motion blur from a slow shutter', 'Image stabilisation'], a: 1, w: 'In a rolling readout each row samples a slightly later moment. Fast-moving subjects shear and bend. A global shutter samples every row at the same time.' },
    ],
    exposure: [
      { q: 'Going from 1/250 s at f/4 to 1/1000 s, which aperture keeps the same exposure at the same ISO?', o: ['f/2', 'f/2.8', 'f/5.6', 'f/8'], a: 0, w: '1/250 to 1/1000 is 2 stops less light. f/4 to f/2 is 2 stops more (N² goes from 16 to 4).' },
      { q: 'In aperture priority with +1 EV compensation, the camera…', o: ['Opens the aperture one stop', 'Chooses a shutter speed giving one stop more light than metered', 'Doubles ISO only', 'Changes the metering mode'], a: 1, w: 'You set the aperture, so the camera adjusts the shutter speed (or auto ISO) to hit the metered value plus your compensation.' },
      { q: 'What happens to background blur if you step closer to the subject and keep the same f-number and focal length?', o: ['It decreases', 'It stays the same', 'It increases', 'It depends only on ISO'], a: 2, w: 'Focusing closer raises magnification, and the blur disc for distant objects grows roughly with f²/(N·(s−f)).' },
    ],
    build: [
      { q: 'Why does an unprocessed demosaiced image often look green?', o: ['The lens is green', 'Two green sites per 2×2 block and green-sensitive silicon, before white balance', 'JPEG compression', 'Noise reduction'], a: 1, w: 'Raw channel responses are not balanced. White balance applies a gain to each channel so that neutral objects come out neutral.' },
      { q: 'Why does pushing a RAW file 3 stops usually look better than pushing a JPEG by 3 stops?', o: ['RAW files are larger', 'RAW keeps linear, high-bit-depth data from before tone mapping and 8-bit quantisation', 'RAW has no noise', 'JPEG files cannot be edited'], a: 1, w: 'A JPEG has already been tone-mapped, clipped and rounded to 256 levels per channel. A big push spreads those few levels into visible banding.' },
      { q: 'Where is the order of a real camera\'s processing pipeline documented?', o: ['It is identical in every camera', 'It is mostly proprietary, so the pipeline here is a teaching model', 'The JPEG standard defines it', 'In the EXIF data'], a: 1, w: 'Manufacturers do not publish their full pipelines. This lab shows a representative order and labels it SIMPLIFIED.' },
    ],
    focus: [
      { q: 'Why can phase-detection AF move the lens straight to focus while contrast-detection AF has to search?', o: ['Phase detection uses a brighter image', 'Comparing two half-pupil images gives the direction and amount of defocus in one reading', 'Contrast detection only works in DSLRs', 'Phase detection uses infrared light'], a: 1, w: 'The shift between the two images says which way and how far. A single contrast reading only says how sharp the image is now, so the camera has to move the lens and compare, and may overshoot.' },
      { q: 'You use lens IS and notice the corners are blurred but the centre is sharp. The likely cause is…', o: ['Pitch shake', 'Roll shake, which a lens cannot correct', 'Too fast a shutter speed', 'Diffraction'], a: 1, w: 'Roll rotates the image around the centre, so the movement grows towards the edges. Shifting a lens group translates the image but cannot rotate it. A sensor that turns (IBIS) can.' },
      { q: 'IBIS is switched on, but a cyclist crossing the frame is blurred. Why?', o: ['IBIS was too slow', 'Stabilisation cancels camera movement only, not subject movement', 'The aperture was too wide', 'The sensor is too small'], a: 1, w: 'To freeze a moving subject you need a faster shutter speed (or flash). Stabilisation only lets you use slower speeds for still subjects.' },
    ],
    inside: [
      { q: 'At shutter speeds faster than the sync speed, a single normal flash produces…', o: ['A brighter picture', 'A dark band, because the frame is never fully uncovered at once', 'A blue colour cast', 'No change'], a: 1, w: 'Above the sync speed the two curtains travel as a slit. The flash lasts a fraction of a millisecond, so only the band open at that instant is lit. High-speed sync pulses the flash for the whole curtain travel instead.' },
      { q: 'Why can a mirrorless body use DSLR lenses on an adapter, but not the other way round?', o: ['Mirrorless mounts are wider', 'Mirrorless flange distances are shorter, so an adapter can fill the extra distance', 'DSLR lenses have no electronics', 'Adapters contain lenses'], a: 1, w: 'A DSLR lens expects to be about 44–46.5 mm from the sensor. A mirrorless body is about 16–20 mm, so a hollow adapter makes up the difference. A mirrorless lens on a DSLR would need negative thickness.' },
      { q: 'A burst slows down after 40 frames. What sets that number?', o: ['The lens', 'Buffer size, file size, frame rate and card write speed', 'Shutter speed only', 'The ISO'], a: 1, w: 'The buffer fills at (file size × frame rate − write speed). When it is full, the camera can only shoot as fast as the card empties it.' },
    ],
    autopsy: [
      { q: 'A photo\'s EXIF says f/2.8, 1/250 s, ISO 800. Which statement is an estimate, not a recorded fact?', o: ['The aperture was f/2.8', 'The shutter speed was 1/250 s', 'The scene was about EV 8 (bright indoor light)', 'ISO was 800'], a: 2, w: 'The three settings are recorded. The light level is worked out from them, on the assumption that the camera exposed correctly.' },
      { q: 'Why should you check a photo\'s metadata before posting it publicly?', o: ['It makes the file larger', 'It can contain GPS coordinates of where it was taken', 'It lowers image quality', 'It reveals your password'], a: 1, w: 'Phones and many cameras record location. Many sites strip it, but not all do.' },
      { q: 'Can EXIF prove a photo was not edited?', o: ['Yes, editing always erases EXIF', 'No: metadata can be kept, changed or faked', 'Yes, if the camera model is present', 'Only for RAW files'], a: 1, w: 'Metadata is just data in the file. It is evidence, not proof.' },
    ],
  };
  function renderQuiz(name) {
    const el = $('#quiz-' + name); if (!el) return;
    const qs = QUIZ[name];
    el.classList.add('quiz');
    el.innerHTML = `<h3>Knowledge check</h3><div class="small muted">Each first correct answer is worth 20 XP. Wrong answers explain why.</div>` + qs.map((q, i) => `
      <div class="q" data-i="${i}"><p>${i + 1}. ${q.q}</p><div class="opts">${q.o.map((o, j) => `<button data-j="${j}">${o}</button>`).join('')}</div><div class="why" hidden></div></div>`).join('');
    el.querySelectorAll('.q').forEach(qEl => {
      const q = qs[+qEl.dataset.i]; let tried = false;
      qEl.querySelectorAll('button').forEach(b => b.onclick = () => {
        const j = +b.dataset.j, ok = j === q.a;
        b.classList.add(ok ? 'right' : 'wrong');
        const why = qEl.querySelector('.why'); why.hidden = false; why.textContent = (ok ? 'Correct. ' : 'Not quite. ') + q.w;
        if (ok && !tried) award(`q-${name}-${qEl.dataset.i}`, 20, 'correct answer');
        tried = true;
      });
    });
  }

  /* ---------- claim register ---------- */
  const ACC = 'accessed 10 Dec 2026';
  const CLAIMS = [
    ['Exposure value EV = log₂(N²/t) at ISO 100; each stop doubles or halves the light', 'VERIFIED', 'Standard photographic definition (exposure value)', 'Ignores lens transmission (T-stops) and vignetting', 'https://en.wikipedia.org/wiki/Exposure_value'],
    ['Refraction at each surface obeys Snell\'s law n₁ sin θ₁ = n₂ sin θ₂; the singlet\'s traced focal length matches the thick-lens lensmaker\'s equation (50.84 mm)', 'VERIFIED', 'Textbook optics; checked numerically in testing', 'The lab traces 2D meridional rays only, with no skew rays, coatings or ghosting', ''],
    ['Glass index varies with wavelength; modelled with a two-term Cauchy fit from nd and Abbe number Vd', 'SIMPLIFIED', 'Abbe-number definition, Cauchy approximation', 'Within about 0.0004 of catalogue nF/nC for N-SF10', ''],
    ['Achromatic doublet: R = 33.3 / −22.3 / −291.1 mm, centre thickness 9.0 + 2.5 mm, N-BAF10 + N-SF10, EFL 50.2 mm, BFL 43.4 mm. Traced in the lab: EFL 50.1 mm, BFL 43.4 mm', 'VERIFIED', 'Thorlabs AC254-050-A catalogue table, ' + ACC, 'Dispersion is fitted with a 2-term Cauchy model', 'https://www.thorlabs.com/newgrouppage9.cfm?objectgroup_id=120'],
    ['Airy disk diameter ≈ 2.44·λ·N', 'VERIFIED', 'Diffraction theory for a circular aperture', 'Assumes an aberration-free lens', 'https://en.wikipedia.org/wiki/Airy_disk'],
    ['DoF uses the hyperfocal formula H = f²/(N·c) + f and a CoC of 0.030 mm for full frame', 'VERIFIED', 'Standard thin-lens DoF model', 'The CoC is a viewing-condition convention, not a physical constant', 'https://en.wikipedia.org/wiki/Depth_of_field'],
    ['Flange distances: Canon EF 44, Nikon F 46.5, Canon RF 20, Sony E 18, Fujifilm X 17.7, Nikon Z 16, MFT 19.25 mm', 'VERIFIED', 'Published mount specifications, ' + ACC, 'L-Mount is listed as 20 mm; some sources give 19 mm', 'https://en.wikipedia.org/wiki/Flange_focal_distance'],
    ['Mirrorless mechanical shutter: open for live view → front curtain closes → opens to expose → rear curtain closes. EFCS starts the exposure electronically and ends it with the rear curtain', 'VERIFIED', 'Sony support article "What is the electronic front curtain shutter function?", ' + ACC, 'Readout timing and reset behaviour vary by model', 'https://www.sony.co.uk/electronics/support/articles/00018997'],
    ['DSLR OVF AF uses a sub-mirror and a dedicated phase-detect module in the base of the mirror box; metering sensor near the pentaprism', 'VERIFIED', 'Camera patents (e.g. US 8,305,449) and Photography Life, ' + ACC, 'Layouts vary; the 3D geometry is illustrative', 'https://photographylife.com/how-phase-detection-autofocus-works'],
    ['Contrast-detection AF gives no direction information and must hunt; phase detection gives direction and amount', 'VERIFIED', 'Stanford CS178 autofocus applet (Levoy), ' + ACC, 'Lens speed and timing in the lab are illustrative', 'https://graphics.stanford.edu/courses/cs178/applets/autofocusCD.html'],
    ['Lens IS corrects pitch and yaw (angle shake) and cannot correct roll; IBIS can work in up to five axes (X, Y, pitch, yaw, roll)', 'VERIFIED', 'Canon Global "Image Stabilizer" story, ' + ACC, 'The correction percentages and shake model are SIMPLIFIED', 'https://global.canon/en/quality/story/2023-image-stabilizer.html'],
    ['Stabilisation cannot remove blur caused by the subject moving', 'VERIFIED', 'Follows from the physics: IS measures camera motion only', '', 'https://en.wikipedia.org/wiki/Image_stabilization'],
    ['Above the flash sync speed (typically 1/180–1/250 s) the curtains form a slit and a single flash leaves a dark band; HSS pulses the flash through the whole curtain travel', 'VERIFIED', 'Fujifilm "What is sync speed?" and Canon X-sync glossary, ' + ACC, 'The lab uses a 1/250 s curtain travel time', 'https://www.fujifilm-x.com/en-gb/learning-centre/what-is-sync-speed'],
    ['Exposure at fast speeds is made by a travelling slit; slit width ∝ exposure time', 'VERIFIED', 'Focal-plane shutter principle', 'Curtain travel time in the 3D timeline is illustrative', 'https://en.wikipedia.org/wiki/Focal-plane_shutter'],
    ['Bayer filter: half green, a quarter red, a quarter blue, because luminance detail is concentrated near green', 'VERIFIED', 'Bayer, US Patent 3,971,065 (1976)', '', 'https://patents.google.com/patent/US3971065A'],
    ['Photon shot noise is Poisson (σ = √N); read noise is added in quadrature', 'VERIFIED', 'Standard sensor noise model', 'Ignores dark current, PRNU and pattern noise', 'https://en.wikipedia.org/wiki/Shot_noise'],
    ['Full well 40 000 e⁻, read noise 3 e⁻, 14-bit ADC', 'ILLUSTRATIVE', 'Plausible order-of-magnitude values', 'These are not taken from any specific sensor', ''],
    ['Rolling readout samples each row at a different time; a global shutter samples all rows at once', 'VERIFIED', 'CMOS readout principle', 'Readout-time slider is a teaching range', 'https://en.wikipedia.org/wiki/Rolling_shutter'],
    ['ISP stage order: black level → demosaic → WB → NR → colour → tone → sharpen → encode', 'SIMPLIFIED', 'Representative pipeline', 'Real pipelines are proprietary and vary in order and method', ''],
    ['EXIF tags read by the autopsy (e.g. ExposureTime 0x829A, FNumber 0x829D, ISO 0x8827, FocalLengthIn35mmFilm 0xA405)', 'VERIFIED', 'Exif / TIFF tag reference, ' + ACC, 'Maker notes are not decoded', 'https://awaresystems.be/imaging/tiff/tifftags/privateifd/exif.html'],
    ['Subsystem dependency map, reassembly order and buffer figures', 'ILLUSTRATIVE', 'Generic engineering model', 'Real layouts and firmware are not published', ''],
    ['The 3D body and 70–200 mm f/2.8-class lens', 'ILLUSTRATIVE', 'Generic professional proportions; fictional IN·SIGHT branding', 'Not a copy of any manufacturer\'s product', ''],
    ['Specifications of particular camera models', 'UNKNOWN', 'Deliberately not included', 'To be added only from manufacturer documentation', ''],
  ];
  function renderClaims() {
    $('#claimTable tbody').innerHTML = CLAIMS.map(c => `<tr><td>${c[0]}</td><td>${tag(c[1])}</td><td class="muted">${c[2]}${c[4] ? `<br><a href="${c[4]}" target="_blank" rel="noopener">${new URL(c[4]).hostname.replace('www.', '')}</a>` : ''}</td><td class="muted">${c[3]}</td></tr>`).join('');
  }

  /* ---------- routing ---------- */
  let current = null;
  function route() {
    let name = (location.hash || '#overview').slice(1);
    if (!document.getElementById('view-' + name)) name = 'overview';
    if (current && views[current] && views[current].hide) views[current].hide();
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + name));
    document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + name));
    current = name;
    const v = views[name];
    if (v) { if (!v.inited) { v.inited = true; try { v.init(); } catch (e) { console.error(e); } } if (v.show) v.show(); }
    window.scrollTo(0, 0);
  }
  function register(name, obj) { views[name] = obj; }

  function start() {
    renderXP(); renderModules(); renderBadges(); renderClaims();
    ['shutter', 'light', 'sensor', 'exposure', 'build', 'focus', 'inside', 'autopsy'].forEach(renderQuiz);
    window.addEventListener('hashchange', route); route();
  }
  return { start, register, award, toast, tag, isActive: n => current === n };
})();
