/* 1 · Press the shutter — generic 3D camera (ILLUSTRATIVE geometry) with a timed capture sequence (SIMPLIFIED) */
(() => {
  const $ = s => document.querySelector(s);
  let renderer, scene, camera, controls, root, raysLine, scanBar, resetBar, glowPlane, selHelper;
  let arch = 'mirrorless', stype = 'mech', viewMode = 'external', selected = null, running = false;
  let parts = [];                 // {id, obj, base:Vector3, ex:Vector3, kind}
  const FOCUS_Z = 6.6, AP_Z = 8.4;
  let lcdCanvas, lcdTex, evfTex, sensorTex, apertureMesh, focusGroup, mirrorPivot, subPivot, curtains = {};
  const M = {};                   // materials
  let G = {};                     // geometry constants for current arch
  let explodeK = 0, explodeTarget = 0;

  /* ---------------- component knowledge ---------------- */
  const INFO = {
    shell: ['Body shell and chassis', 'ILLUSTRATIVE', 'Holds everything in alignment and seals out light. The most critical job is keeping the lens mount parallel to the sensor, to within hundredths of a millimetre.', 'Usually a magnesium-alloy or polycarbonate frame with outer covers, gaskets for weather sealing, and a rigid internal frame that the mount and sensor unit attach to.', 'Connects to the mount, sensor unit, shutter, boards and controls.'],
    grip: ['Grip', 'ILLUSTRATIVE', 'Gives a secure hold and places the shutter button under the index finger.', 'Rubber-covered moulding. The battery usually lives inside it.', 'Houses the battery and often the card slots.'],
    mount: ['Lens mount', 'SIMPLIFIED', 'Locates the lens precisely, sets the flange distance and carries electrical contacts so the body can control focus, aperture and stabilisation.', 'A machined metal bayonet with a locking pin and a row of contacts.', 'Flange distance is about 44 mm on a typical DSLR mount, because a mirror box has to fit. Mirrorless mounts are about 16–20 mm. This model uses rounded generic values.'],
    collar: ['Tripod collar and foot', 'ILLUSTRATIVE', 'A long, heavy telezoom is mounted to the tripod by the lens, not the body, so the weight is balanced and the lens mount is not strained.', 'A rotating ring with a locking knob and a detachable foot with a threaded socket.', 'Rotating the collar switches between landscape and portrait framing on a tripod.'],
    hood: ['Lens hood', 'ILLUSTRATIVE', 'Blocks light from outside the frame that would cause flare and lower contrast, and protects the front element.', 'A moulded tube, flocked or ribbed inside to stop reflections. Telephoto hoods are round because the angle of view is narrow.', 'Explore flare and stray light in Experience 2.'],
    barrel: ['Lens barrel (70–200 mm f/2.8-class telezoom)', 'ILLUSTRATIVE', 'Holds the glass groups at exact spacings and moves the focus and zoom groups. In an internal-zoom design the length stays the same as you zoom.', 'Helicoids or cam tubes, rings, motors and the electronics that talk to the body.', 'The body sends focus and aperture commands through the mount contacts.'],
    element: ['Lens element', 'SIMPLIFIED', 'Bends light by refraction. Convex elements converge light and concave elements diverge it. Combining glasses corrects aberrations.', 'Precision-ground or moulded glass with anti-reflection coatings. Some elements are aspherical or made from low-dispersion glass.', 'Explore real refraction in Experience 2, Follow the light.'],
    focus: ['Focus group', 'SIMPLIFIED', 'A light group of elements that moves along the axis to focus. Moving a small internal group lets autofocus be fast and quiet.', 'Driven by a stepping motor, ultrasonic motor or linear motor.', 'Moves on commands from the AF system in the body, which compares phase or contrast.'],
    aperture: ['Aperture diaphragm', 'SIMPLIFIED', 'An adjustable hole that controls how much light passes and how deep the zone of sharpness is. Each f-stop changes the area by a factor of 2.', 'Overlapping blades moved by a small motor in the lens.', 'Stays wide open for a bright view in a DSLR and closes to the taking aperture just before exposure. Mirrorless behaviour varies by lens and mode.'],
    shutter: ['Focal-plane shutter', 'SIMPLIFIED', 'Two curtains of thin blades just in front of the sensor. The first curtain uncovers the sensor and the second covers it again. The delay between them is the exposure time.', 'Metal or carbon-fibre blades, springs or motors, and electromagnets that hold and release the curtains.', 'At fast speeds the curtains travel together as a slit. Flash only syncs when the whole frame is open at once.'],
    sensor: ['Image sensor', 'SIMPLIFIED', 'Turns light into electrical charge at millions of photosites. Each one has a microlens, a colour filter and a photodiode.', 'A CMOS silicon die in a sealed package behind an IR-cut and anti-alias filter stack.', 'Its readout goes to the image processor. In mirrorless cameras it also provides the live view, metering and on-sensor phase-detect AF.'],
    ibis: ['In-body stabilisation (sensor shift)', 'SIMPLIFIED', 'Moves the sensor to counter small camera movements, measured by gyroscopes.', 'A floating sensor plate driven by voice-coil magnets in several axes.', 'Corrects camera shake, not subject movement. Try it in Experience 6, Focus & stabilise.'],
    heat: ['Heat spreader', 'ILLUSTRATIVE', 'Draws heat away from the sensor and processor, because heat increases noise and limits video recording.', 'Graphite sheets, copper or aluminium plates, and sometimes a small fan.', 'Couples the sensor unit and main board to the chassis.'],
    pcb: ['Main circuit board', 'ILLUSTRATIVE', 'Connects the processor, memory, power regulation, sensor interface, display drivers and card interface.', 'A multi-layer PCB with flex cables to the sensor, controls and displays.', 'All data passes through it. The exact layouts of real cameras are not published, so this one is conceptual.'],
    proc: ['Image processor', 'SIMPLIFIED', 'A system-on-chip that runs the camera. It handles demosaicing, noise reduction, colour, tone, encoding, AF computation and the displays.', 'A custom silicon chip with DSP and image-pipeline hardware, plus a fast memory buffer.', 'Receives sensor data, writes to the buffer and then the card, and draws the EVF and LCD.'],
    battery: ['Battery', 'SIMPLIFIED', 'Supplies power for everything. Usually lithium-ion, with a cell monitor that reports remaining charge.', 'Rechargeable cells with a protection and communication circuit.', 'Power management on the main board converts it to the voltages each part needs.'],
    card: ['Memory card slot', 'SIMPLIFIED', 'Stores the finished files. The buffer lets the camera keep shooting while the card catches up.', 'SD or CFexpress connectors. The write speed limits how many shots a burst can hold.', 'The LED lights while data is being written.'],
    lcd: ['Rear LCD', 'SIMPLIFIED', 'Shows live view, menus and playback.', 'An LCD or OLED panel with a touch layer.', 'Driven by the processor\'s display controller.'],
    evf: ['Electronic viewfinder', 'SIMPLIFIED', 'A small high-resolution display behind magnifying optics, showing what the sensor sees in real time.', 'An OLED microdisplay with an eyepiece and an eye sensor.', 'Mirrorless only. Its view comes from the sensor readout, so it previews exposure and white balance.'],
    mirror: ['Reflex mirror and sub-mirror', 'SIMPLIFIED', 'At 45° the main mirror sends the image up to the viewfinder. A semi-transparent area passes some light to a sub-mirror, which sends it down to the AF module.', 'A front-surface mirror on a spring-damped hinge.', 'DSLR only. It flips up for every exposure, which blacks out the viewfinder.'],
    screen: ['Focusing screen', 'SIMPLIFIED', 'The image forms on this screen. You look at it through the prism.', 'A finely etched or microlens screen at the same optical distance as the sensor.', 'DSLR only.'],
    prism: ['Pentaprism', 'SIMPLIFIED', 'Turns the mirror image the right way round and redirects it to the eyepiece.', 'A solid glass prism, or a cheaper hollow pentamirror.', 'DSLR only. The metering sensor sits next to it.'],
    afmod: ['Phase-detect AF module', 'SIMPLIFIED', 'Splits light from opposite sides of the lens into pairs of line sensors. The offset between the two images gives the direction and amount of defocus in one measurement.', 'Separator lenses and CCD or CMOS line sensors.', 'DSLR only. Mirrorless cameras build phase-detect pixels into the main sensor.'],
    meter: ['Metering sensor', 'SIMPLIFIED', 'Measures scene brightness and colour so the camera can set the exposure.', 'A small RGB sensor near the eyepiece.', 'DSLR only. Mirrorless cameras meter from the main sensor.'],
    controls: ['Buttons and dials', 'ILLUSTRATIVE', 'Shutter button with a two-stage switch (half-press, full press), mode dial and command dials.', 'Switches and rotary encoders on flex boards.', 'The half-press starts AF and metering. The full press starts the capture sequence.'],
  };

  /* ---------------- materials ---------------- */
  function mats() {
    const S = THREE.MeshStandardMaterial;
    M.body = new S({ color: 0x1e2023, roughness: .72, metalness: .15, side: THREE.DoubleSide, transparent: true });
    M.rubber = new S({ color: 0x141517, roughness: .95, metalness: 0, side: THREE.DoubleSide, transparent: true });
    M.metal = new S({ color: 0x9ba1a8, roughness: .32, metalness: .85 });
    M.dark = new S({ color: 0x2a2d31, roughness: .5, metalness: .5, side: THREE.DoubleSide });
    M.glass = new S({ color: 0xa8d8ff, roughness: .05, metalness: .1, transparent: true, opacity: .38, side: THREE.DoubleSide, depthWrite: false });
    M.glassSolid = new S({ color: 0x24364a, roughness: .03, metalness: .7, transparent: true, opacity: .6, side: THREE.DoubleSide, emissive: 0x1a1030, emissiveIntensity: .25 });
    M.barrel = new S({ color: 0x18191b, roughness: .6, metalness: .3, side: THREE.DoubleSide, transparent: true });
    M.ring = new S({ color: 0x26282b, roughness: .85, metalness: .1, transparent: true });
    M.curtain = new S({ color: 0x0c0c0d, roughness: .45, metalness: .6, side: THREE.DoubleSide });
    M.pcb = new S({ color: 0x1d5233, roughness: .6, metalness: .2 });
    M.chip = new S({ color: 0x1b1b1d, roughness: .4, metalness: .4, emissive: 0xe6a23c, emissiveIntensity: 0 });
    M.copper = new S({ color: 0xb87333, roughness: .35, metalness: .9 });
    M.battery = new S({ color: 0x30353d, roughness: .5, metalness: .4 });
    M.accent = new S({ color: 0xe6a23c, roughness: .4, metalness: .6 });
    M.mirror = new S({ color: 0xe8eef5, roughness: .03, metalness: 1, side: THREE.DoubleSide });
    M.screen = new S({ color: 0xdfe6ea, roughness: .9, transparent: true, opacity: .45, side: THREE.DoubleSide });
    M.module = new S({ color: 0x3d434b, roughness: .5, metalness: .5, emissive: 0x6fbf8a, emissiveIntensity: 0 });
    M.meter = new S({ color: 0x3d434b, roughness: .5, metalness: .5, emissive: 0x7aa7e0, emissiveIntensity: 0 });
    M.led = new S({ color: 0x223322, emissive: 0x6fbf8a, emissiveIntensity: 0 });
    M.card = new S({ color: 0x24456e, roughness: .5 });
    // leatherette grain for the grip and a fine sand-blasted grain for the body
    const grain = (n, sz, a, b) => { const c = document.createElement('canvas'); c.width = c.height = sz; const x = c.getContext('2d'); x.fillStyle = '#808080'; x.fillRect(0, 0, sz, sz);
      for (let i = 0; i < n; i++) { const v = Math.random() < .5 ? a : b; x.fillStyle = `rgba(${v},${v},${v},.5)`; x.beginPath(); x.arc(Math.random() * sz, Math.random() * sz, .6 + Math.random() * 1.6, 0, 7); x.fill(); }
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
    const gT = grain(2600, 256, 20, 230); gT.repeat.set(.9, .9); M.rubber.bumpMap = gT; M.rubber.bumpScale = .035; M.rubber.color.set(0x161718);
    const bT = grain(4000, 256, 90, 170); bT.repeat.set(1.5, 1.5); M.body.bumpMap = bT; M.body.bumpScale = .008; M.body.roughness = .62; M.body.color.set(0x1b1c1e);
    M.barrel.color.set(0x161718); M.barrel.roughness = .55; M.ring.color.set(0x1d1e20); M.ring.roughness = .8;
    // sensor face texture — iridescent die with fine RGGB mosaic
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) {
      const g = (i + j) % 2 === 0, r = i % 2 === 0 && j % 2 === 1;
      x.fillStyle = g ? '#2f6b3c' : (r ? '#7a2b2b' : '#2b3f7a'); x.fillRect(i * 4, j * 4, 4, 4);
    }
    const gr = x.createLinearGradient(0, 0, 256, 256); gr.addColorStop(0, 'rgba(160,120,255,.35)'); gr.addColorStop(.5, 'rgba(80,255,200,.25)'); gr.addColorStop(1, 'rgba(255,160,90,.35)');
    x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
    sensorTex = new THREE.CanvasTexture(c); sensorTex.wrapS = sensorTex.wrapT = THREE.RepeatWrapping; sensorTex.repeat.set(4, 3);
    M.sensor = new S({ map: sensorTex, roughness: .25, metalness: .6, emissive: 0xe6a23c, emissiveIntensity: 0 });
    lcdCanvas = document.createElement('canvas'); lcdCanvas.width = 320; lcdCanvas.height = 214;
    lcdTex = new THREE.CanvasTexture(lcdCanvas);
    M.lcd = new THREE.MeshBasicMaterial({ map: lcdTex });
    M.evf = new THREE.MeshBasicMaterial({ map: lcdTex });
    const cc = document.createElement('canvas'); cc.width = 64; cc.height = 64; const cx = cc.getContext('2d');
    cx.fillStyle = '#0d0d0e'; cx.fillRect(0, 0, 64, 64); cx.fillStyle = '#26272a'; for (let i = 0; i < 64; i += 16) cx.fillRect(0, i, 64, 2);
    M.curtain.map = new THREE.CanvasTexture(cc);
  }

  /* ---------------- helpers ---------------- */
  function box(w, h, d, mat) { return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); }
  function cyl(rt, rb, h, mat, seg = 40, open = false) { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), mat); return m; }
  function add(id, obj, ex, parent) {
    (parent || root).add(obj);
    obj.traverse(o => { o.userData.part = id; });
    parts.push({ id, obj, base: obj.position.clone(), ex: new THREE.Vector3(...ex), kind: id });
    return obj;
  }
  // lens element via lathe: semi radius, centre thickness, front/back sag (+ convex, − concave)
  function lensEl(semi, t, c1, c2) {
    const pts = [], n = 14;
    for (let i = 0; i <= n; i++) { const r = semi * i / n; pts.push(new THREE.Vector2(r, t / 2 - c1 * (r / semi) ** 2)); }
    for (let i = n; i >= 0; i--) { const r = semi * i / n; pts.push(new THREE.Vector2(r, -t / 2 + c2 * (r / semi) ** 2)); }
    const g = new THREE.LatheGeometry(pts, 48); g.rotateX(Math.PI / 2);
    return new THREE.Mesh(g, M.glassSolid);
  }

  /* ---------------- build ---------------- */
  function build() {
    if (root) scene.remove(root);
    root = new THREE.Group(); scene.add(root); parts = []; selected = null; if (selHelper) { scene.remove(selHelper); selHelper = null; }
    const dslr = arch === 'dslr';
    G = dslr ? { w: 14.4, h: 8.6, d: 7.6, sz: -4.4, humpH: 2.5 } : { w: 13.8, h: 8.0, d: 6.4, sz: -1.8, humpH: 1.9 };
    const { w, h, d, sz } = G, hw = w / 2, hh = h / 2;
    const ly = dslr ? .3 : 0;
    // ---------- body shell: generic professional full-frame body (ILLUSTRATIVE; proportions of a typical pro mirrorless/DSLR, not a copy of any model) ----------
    const humpW = dslr ? 6.2 : 5.6, humpH = dslr ? 2.5 : 1.9, humpTop = dslr ? 3.6 : 3.4;
    function outline(holeR) {
      const s = new THREE.Shape(), r = 1.1;
      s.moveTo(-hw + r, -hh); s.lineTo(hw - r, -hh); s.quadraticCurveTo(hw, -hh, hw, -hh + r);
      s.lineTo(hw, hh - r); s.quadraticCurveTo(hw, hh, hw - r, hh);
      // right shoulder → viewfinder hump → left shoulder
      s.lineTo(humpW / 2 + .9, hh); s.quadraticCurveTo(humpW / 2 + .2, hh, humpW / 2 - .1, hh + humpH * .55);
      s.quadraticCurveTo(humpTop / 2 + .1, hh + humpH, humpTop / 2 - .4, hh + humpH);
      s.lineTo(-humpTop / 2 + .4, hh + humpH); s.quadraticCurveTo(-humpTop / 2 - .1, hh + humpH, -humpW / 2 + .1, hh + humpH * .55);
      s.quadraticCurveTo(-humpW / 2 - .2, hh, -humpW / 2 - .9, hh);
      s.lineTo(-hw + r, hh); s.quadraticCurveTo(-hw, hh, -hw, hh - r); s.lineTo(-hw, -hh + r); s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
      if (holeR) { const ho = new THREE.Path(); ho.absarc(0, ly, holeR, 0, Math.PI * 2, true); s.holes.push(ho); }
      return s;
    }
    const bev = { bevelEnabled: true, bevelThickness: .28, bevelSize: .28, bevelSegments: 5, curveSegments: 48 };
    const frontD = 1.5;
    const fgeo = new THREE.ExtrudeGeometry(outline(2.75), { ...bev, depth: frontD - .56 }); fgeo.translate(0, 0, -frontD + .28);
    const front = new THREE.Mesh(fgeo, M.body); front.userData.front = true; add('shell', front, [0, 0, 2.5]);
    const rgeo = new THREE.ExtrudeGeometry(outline(0), { ...bev, depth: d - frontD - .62 }); rgeo.translate(0, 0, -d + .28);
    add('shell', new THREE.Mesh(rgeo, M.body), [0, 0, -2]);
    // seam line between the front and rear covers
    // grip: rounded top-view outline extruded upwards, covered in textured rubber
    const gs = new THREE.Shape(), gx0 = -hw - .25, gx1 = -hw + 3.9;
    gs.moveTo(gx1, d - .6); gs.lineTo(gx1, -1.2);
    gs.bezierCurveTo(gx1 - .2, -2.6, gx0 + 1.6, -3.3, gx0 + .7, -3.0);
    gs.bezierCurveTo(gx0 - .05, -2.6, gx0, -1.6, gx0, -.6);
    gs.lineTo(gx0, d - .6); gs.lineTo(gx1, d - .6);
    const gH = h - .7;
    const gg = new THREE.ExtrudeGeometry(gs, { depth: gH - 1.0, bevelEnabled: true, bevelThickness: .5, bevelSize: .45, bevelSegments: 6, curveSegments: 36 });
    gg.rotateX(-Math.PI / 2); gg.translate(0, -hh + .85, 0);
    add('grip', new THREE.Mesh(gg, M.rubber), [-4.5, 0, 1]);
    // rubber panel wrapping the left side (lens-release side)
    const lp = box(.12, h - 2, d - 2.2, M.rubber); lp.position.set(hw + .02, -.2, -d / 2 - .2); add('shell', lp, [3, 0, 0]);
    // ports door on the left side
    const door = box(.1, 3.2, 2.0, M.dark); door.position.set(hw + .1, .1, -d + 1.8); add('shell', door, [3.2, 0, 0]);
    const bat = box(1.9, 5.2, 3.6, M.battery); bat.position.set(-hw + 1.4, -.9, -d / 2 + .4); add('battery', bat, [-6, -5, 0]);
    const cardG = new THREE.Group(); const cardM = box(.25, 3.0, 2.1, M.card); cardG.add(cardM);
    const led = new THREE.Mesh(new THREE.SphereGeometry(.12, 12, 12), M.led); led.position.set(0, -1.6, -1.6); cardG.add(led);
    cardG.position.set(-hw + 2.6, 1.2, -d + 2.2); add('card', cardG, [-7, 2, -1]);
    // brand plate on the viewfinder hump (the lab's own fictional brand)
    const bc = document.createElement('canvas'); bc.width = 512; bc.height = 128; const bx = bc.getContext('2d');
    bx.fillStyle = '#e8e6e1'; bx.font = '600 72px IBM Plex Sans, Arial, sans-serif'; bx.textAlign = 'center'; bx.textBaseline = 'middle'; bx.fillText('IN·SIGHT', 256, 64);
    const brand = new THREE.Mesh(new THREE.PlaneGeometry(3.4, .85), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(bc), transparent: true }));
    brand.position.set(0, hh + humpH * .45, .02); add('shell', brand, [0, 0, 2.5]);
    const mc = document.createElement('canvas'); mc.width = 256; mc.height = 128; const mx = mc.getContext('2d');
    mx.fillStyle = '#d8d6d0'; mx.font = '500 44px IBM Plex Sans, Arial, sans-serif'; mx.fillText('LAB 01', 16, 52); mx.font = '30px IBM Plex Mono, monospace'; mx.fillStyle = '#e6a23c'; mx.fillText(dslr ? 'REFLEX' : 'MIRRORLESS', 16, 100);
    const model = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.0), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(mc), transparent: true }));
    model.position.set(hw - 1.7, hh - 1.0, .02); add('shell', model, [0, 0, 2.5]);
    // ---------- lens mount: bayonet ring, throat, contacts, release button ----------
    const mount = new THREE.Group();
    const flange = new THREE.Mesh(new THREE.RingGeometry(2.55, 3.05, 64), M.metal); flange.position.z = .31; mount.add(flange);
    const lip = cyl(2.6, 2.6, .5, M.metal, 64, true); lip.rotation.x = Math.PI / 2; lip.position.z = .06; mount.add(lip);
    [0, 2.1, 4.2].forEach(a => { const tab = new THREE.Mesh(new THREE.RingGeometry(2.25, 2.6, 16, 1, a, .9), M.metal); tab.position.z = -.12; mount.add(tab); });
    for (let i = 0; i < 12; i++) { const a = -Math.PI / 2 - .55 + i * .1; const c = box(.12, .1, .05, M.accent); c.position.set(Math.cos(a) * 2.42, Math.sin(a) * 2.42, -.2); c.rotation.z = a; mount.add(c); }
    const throat = cyl(2.5, 2.5, 1.2, M.dark, 48, true); throat.rotation.x = Math.PI / 2; throat.position.z = -.7; mount.add(throat);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(.09, 16), new THREE.MeshBasicMaterial({ color: 0xe6a23c })); dot.position.set(0, 3.25, .32); mount.add(dot);
    mount.position.set(0, ly, 0); add('mount', mount, [0, 0, 3.5]);
    const rel = cyl(.42, .42, .25, M.metal, 32); rel.rotation.x = Math.PI / 2; rel.position.set(3.55, ly - 1.4, .4); add('controls', rel, [2, 0, 3]);
    const lamp = new THREE.Mesh(new THREE.CircleGeometry(.22, 24), new THREE.MeshStandardMaterial({ color: 0x3a2a1a, emissive: 0xe6a23c, emissiveIntensity: .15 })); lamp.position.set(-hw + 4.3, hh - .9, .02); add('controls', lamp, [0, 0, 2]);
    // ---------- 70–200 mm f/2.8-class telezoom (ILLUSTRATIVE generic design, internal-zoom type) ----------
    const LZ = 0;                 // lens rear flange sits on the body mount face
    const prof = [[2.45, 0], [2.95, .05], [2.95, .55], [3.45, .75], [3.75, 1.2], [3.85, 2.0], [3.85, 6.0], [3.95, 6.4], [4.05, 7.0], [4.05, 11.3], [4.15, 11.6], [4.2, 17.6], [4.32, 18.0], [4.45, 18.6], [4.45, 20.2], [4.1, 20.35], [3.95, 20.2]];
    const barrelG = new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0], p[1])), 96); barrelG.rotateX(Math.PI / 2);
    const barrel = new THREE.Mesh(barrelG, M.barrel); barrel.position.set(0, ly, LZ); add('barrel', barrel, [0, 0, 12]);
    // ribbed rubber rings: profile with ridges
    function ribRing(z0, z1, r, depth, pitch) {
      const pts = [new THREE.Vector2(r - .1, z0)];
      for (let z = z0; z <= z1 + 1e-6; z += pitch / 2) pts.push(new THREE.Vector2(r + (Math.round((z - z0) / (pitch / 2)) % 2 ? depth : 0), z));
      pts.push(new THREE.Vector2(r - .1, z1));
      const g = new THREE.LatheGeometry(pts, 96); g.rotateX(Math.PI / 2); return new THREE.Mesh(g, M.ring);
    }
    const zoomRing = ribRing(12.2, 16.8, 4.24, .1, .22); zoomRing.position.set(0, ly, LZ); add('barrel', zoomRing, [0, 0, 12]);
    const focusRing = ribRing(7.3, 10.6, 4.08, .07, .12); focusRing.position.set(0, ly, LZ); add('barrel', focusRing, [0, 0, 12]);
    const ctrlRing = ribRing(2.3, 3.0, 3.88, .04, .1); ctrlRing.position.set(0, ly, LZ); add('barrel', ctrlRing, [0, 0, 12]);
    // accent stripe and printed scale window
    const stripe = cyl(4.47, 4.47, .12, M.accent, 96, true); stripe.rotation.x = Math.PI / 2; stripe.position.set(0, ly, LZ + 19.0); add('barrel', stripe, [0, 0, 12]);
    const lc = document.createElement('canvas'); lc.width = 512; lc.height = 64; const lx = lc.getContext('2d');
    lx.fillStyle = '#d8d6d0'; lx.font = '500 34px IBM Plex Mono, monospace'; lx.fillText('70-200mm  1:2.8  IN·SIGHT', 8, 44);
    const ltxt = new THREE.Mesh(new THREE.PlaneGeometry(5.6, .7), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(lc), transparent: true }));
    ltxt.rotation.y = Math.PI / 2; ltxt.rotation.z = Math.PI / 2; ltxt.position.set(4.08, ly, LZ + 9.0); ltxt.rotation.set(0, Math.PI / 2, 0); ltxt.position.set(4.12, ly + .6, LZ + 4.5);
    add('barrel', ltxt, [0, 0, 12]);
    // switch panel on the side
    const sw = new THREE.Group(); const swp = box(.16, 1.3, 2.8, M.dark); sw.add(swp);
    [-.9, 0, .9].forEach(z => { const k = box(.12, .3, .5, M.metal); k.position.set(-.1, .15, z); sw.add(k); });
    sw.position.set(-3.88, ly + .9, LZ + 4.2); sw.rotation.z = -Math.atan2(.9, 3.88); add('barrel', sw, [0, 0, 12]);
    // tripod collar and foot
    const collarG = new THREE.Group();
    const collar = cyl(4.15, 4.15, 1.6, M.barrel, 96, true); collar.rotation.x = Math.PI / 2; collarG.add(collar);
    const knob = cyl(.45, .45, .7, M.ring, 24); knob.position.set(3.0, 3.2, 0); knob.rotation.z = -.75; collarG.add(knob);
    const post = box(1.1, 2.6, 1.3, M.barrel); post.position.set(0, -5.1, 0); collarG.add(post);
    const fs = new THREE.Shape(); fs.moveTo(-4.6, 0); fs.lineTo(3.2, 0); fs.quadraticCurveTo(3.8, 0, 3.8, .4); fs.lineTo(3.8, .55); fs.lineTo(-4.4, .55); fs.quadraticCurveTo(-4.9, .55, -4.6, 0);
    const footG = new THREE.ExtrudeGeometry(fs, { depth: 1.7, bevelEnabled: true, bevelThickness: .12, bevelSize: .12, bevelSegments: 3 });
    footG.rotateY(-Math.PI / 2); footG.translate(.85, -6.85, 0);
    collarG.add(new THREE.Mesh(footG, M.rubber));
    collarG.position.set(0, ly, LZ + 4.8); add('collar', collarG, [0, -6, 6]);
    // lens hood
    const hoodG = new THREE.LatheGeometry([[4.5, 0], [4.6, .3], [5.35, 9.0], [5.4, 9.3], [5.25, 9.35], [4.48, .3]].map(p => new THREE.Vector2(p[0], p[1])), 96); hoodG.rotateX(Math.PI / 2);
    const hood = new THREE.Mesh(hoodG, M.barrel); hood.position.set(0, ly, LZ + 20.1); add('hood', hood, [0, 0, 22]);
    // glass groups inside (front group, zoom groups, focus group, rear group)
    const els = [[3.95, 1.1, .6, .15, 19.4], [3.7, .4, -.25, -.4, 18.5], [3.5, .9, .35, .2, 17.6], [2.7, .35, -.2, -.25, 14.2], [2.5, .7, .25, .2, 13.4], [2.0, .6, .2, .2, 5.6], [1.9, .3, -.15, .05, 4.3], [1.9, .8, .2, .25, 2.4]];
    els.forEach((e, i) => { const m = lensEl(e[0], e[1], e[2], e[3]); m.position.set(0, ly, LZ + e[4]); add('element', m, [0, 0, 12 + e[4] * .5]); });
    focusGroup = lensEl(2.3, .7, .25, .2); focusGroup.position.set(0, ly, LZ + FOCUS_Z); add('focus', focusGroup, [0, 0, 15]);
    apertureMesh = new THREE.Mesh(new THREE.RingGeometry(2.0, 2.7, 9, 1), M.dark); apertureMesh.position.set(0, ly, LZ + AP_Z); add('aperture', apertureMesh, [0, 0, 15]);
    setAperture(2.8);
    // shutter: frame + two curtains
    const shG = new THREE.Group(); shG.position.set(0, 0, sz + .45);
    const fr = new THREE.Shape(); fr.moveTo(-2.4, -1.7); fr.lineTo(2.4, -1.7); fr.lineTo(2.4, 1.7); fr.lineTo(-2.4, 1.7); fr.lineTo(-2.4, -1.7);
    const fh = new THREE.Path(); fh.moveTo(-1.95, -1.3); fh.lineTo(-1.95, 1.3); fh.lineTo(1.95, 1.3); fh.lineTo(1.95, -1.3); fh.lineTo(-1.95, -1.3); fr.holes.push(fh);
    shG.add(new THREE.Mesh(new THREE.ShapeGeometry(fr), M.dark));
    curtains.first = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 2.7), M.curtain); curtains.first.position.z = -.06; shG.add(curtains.first);
    curtains.second = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 2.7), M.curtain); curtains.second.position.z = -.1; shG.add(curtains.second);
    add('shutter', shG, [0, 0, dslr ? -1.2 : 1.5]);
    // sensor assembly
    const senG = new THREE.Group(); senG.position.set(0, 0, sz);
    const pkg = box(4.6, 3.5, .18, new THREE.MeshStandardMaterial({ color: 0x8a7a5a, roughness: .5, metalness: .4 })); pkg.position.z = -.12; senG.add(pkg);
    const die = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.4), M.sensor); die.position.z = .0; senG.add(die);
    const filt = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 2.7), new THREE.MeshStandardMaterial({ color: 0x9fd0ff, transparent: true, opacity: .12, roughness: 0, metalness: .2 })); filt.position.z = .12; senG.add(filt);
    glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.4), new THREE.MeshBasicMaterial({ color: 0xffc56b, transparent: true, opacity: 0, depthWrite: false })); glowPlane.position.z = .02; senG.add(glowPlane);
    scanBar = new THREE.Mesh(new THREE.PlaneGeometry(3.7, .07), new THREE.MeshBasicMaterial({ color: 0x7aa7e0 })); scanBar.position.z = .04; scanBar.visible = false; senG.add(scanBar);
    resetBar = new THREE.Mesh(new THREE.PlaneGeometry(3.7, .07), new THREE.MeshBasicMaterial({ color: 0xe6a23c })); resetBar.position.z = .05; resetBar.visible = false; senG.add(resetBar);
    add('sensor', senG, [0, 0, dslr ? -2.4 : 0]);
    if (!dslr) {
      const ib = new THREE.Group(); ib.position.set(0, 0, sz - .3);
      [[0, 1.95, 5.2, .25], [0, -1.95, 5.2, .25], [2.5, 0, .25, 3.9], [-2.5, 0, .25, 3.9]].forEach(b => { const m = box(b[2], b[3], .2, M.metal); m.position.set(b[0], b[1], 0); ib.add(m); });
      [[2.5, 1.4], [-2.5, 1.4], [2.5, -1.4], [-2.5, -1.4]].forEach(p => { const m = cyl(.32, .32, .3, M.copper, 20); m.rotation.x = Math.PI / 2; m.position.set(p[0], p[1], -.05); ib.add(m); });
      add('ibis', ib, [0, 0, -1.5]);
    }
    const heat = box(5.4, 4.2, .12, M.copper); heat.position.set(0, 0, sz - .75); add('heat', heat, [0, 0, dslr ? -3.2 : -2.6]);
    const pcbZ = dslr ? -d + 1.3 : sz - 1.35;
    const pcb = box(w - 3.6, h - 1.6, .12, M.pcb); pcb.position.set(1.0, 0, pcbZ); add('pcb', pcb, [0, 0, -3.8]);
    const proc = box(1.5, 1.5, .28, M.chip); proc.position.set(2.2, .8, pcbZ - .2); add('proc', proc, [0, 0, -4.3]);
    [[3.9, .8], [3.9, -.9], [2.2, -1.0]].forEach(p => { const m = box(1.0, .7, .18, M.chip); m.position.set(p[0], p[1], pcbZ - .15); add('pcb', m, [0, 0, -3.8]); });
    // ---------- rear screen on a hinge ----------
    const bez = new THREE.Mesh(new THREE.ExtrudeGeometry((() => { const s = new THREE.Shape(), W2 = 4.15, H2 = 2.9, r = .3; s.moveTo(-W2 + r, -H2); s.lineTo(W2 - r, -H2); s.quadraticCurveTo(W2, -H2, W2, -H2 + r); s.lineTo(W2, H2 - r); s.quadraticCurveTo(W2, H2, W2 - r, H2); s.lineTo(-W2 + r, H2); s.quadraticCurveTo(-W2, H2, -W2, H2 - r); s.lineTo(-W2, -H2 + r); s.quadraticCurveTo(-W2, -H2, -W2 + r, -H2); return s; })(), { depth: .35, bevelEnabled: true, bevelThickness: .08, bevelSize: .08, bevelSegments: 2 }), M.dark);
    bez.position.set(1.0, -.75, -d - .43); add('lcd', bez, [0, 0, -6.4]);
    const lcd = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 4.95), M.lcd); lcd.rotation.y = Math.PI; lcd.position.set(1.0, -.75, -d - .53); add('lcd', lcd, [0, 0, -6.5]);
    const hinge = cyl(.22, .22, 5.4, M.dark, 20); hinge.position.set(5.25, -.75, -d - .25); add('lcd', hinge, [0, 0, -6.4]);
    // ---------- top plate and rear controls ----------
    const C = (rt, hgt, mat, x, y, z, rx, ex, seg = 40) => { const m = cyl(rt, rt, hgt, mat, seg); if (rx) m.rotation.x = Math.PI / 2; m.position.set(x, y, z); add('controls', m, ex); return m; };
    // shutter button on the grip, inside the front command dial
    const sbr = cyl(.85, .85, .32, M.ring, 48); sbr.position.set(-hw + 1.6, hh + .12, -.9); sbr.rotation.z = .12; add('controls', sbr, [-4, 5, 0]);
    const sb = cyl(.48, .5, .32, M.metal, 40); sb.position.set(-hw + 1.6, hh + .36, -.9); sb.rotation.z = .12; add('controls', sb, [-4, 5.3, 0]);
    // rear command dial, M-Fn and record buttons on the top plate
    C(.75, .38, M.ring, -hw + 2.2, hh + .12, -d + .7, false, [-3, 5, -2]);
    C(.3, .14, M.dark, -hw + 3.1, hh + .07, -1.7, false, [-3, 5, 0]);
    C(.22, .14, new THREE.MeshStandardMaterial({ color: 0x8a1f1f, roughness: .5 }), -hw + 4.4, hh + .07, -2.3, false, [-3, 5, 0]);
    // top information screen
    const tlcd = box(2.4, .05, 1.8, new THREE.MeshStandardMaterial({ color: 0x0b0d0f, roughness: .15, metalness: .3, emissive: 0x1d2a2c, emissiveIntensity: .6 })); tlcd.position.set(-hw + 4.9, hh + .03, -d + 2.3); add('controls', tlcd, [-2, 5, 0]);
    // mode dial and power lever on the other shoulder
    const modeD = C(.95, .55, M.ring, hw - 2.0, hh + .27, -d + 1.9, false, [2, 5, 0], 48);
    const modeTop = C(.7, .05, M.dark, hw - 2.0, hh + .56, -d + 1.9, false, [2, 5, 0], 48);
    C(.25, .2, M.metal, hw - 2.0, hh + .62, -d + 1.9, false, [2, 5, 0]);
    // hot shoe on the hump
    const shoe = box(2.0, .14, 2.0, M.metal); shoe.position.set(0, hh + humpH + .07, -d + 2.4); add('controls', shoe, [0, 6, 0]);
    const shoeRails = box(2.2, .1, 1.6, M.dark); shoeRails.position.set(0, hh + humpH + .2, -d + 2.4); add('controls', shoeRails, [0, 6, 0]);
    [[-.5, 0], [.5, 0], [0, .35], [0, -.35]].forEach(p => C(.08, .03, M.accent, p[0], hh + humpH + .16, -d + 2.4 + p[1], false, [0, 6, 0], 12));
    // rear: multi-controller, quick-control dial with SET, buttons
    C(1.15, .34, M.ring, -hw + 2.4, -1.6, -d - .17, true, [0, 0, -5], 48);
    C(.55, .38, M.dark, -hw + 2.4, -1.6, -d - .19, true, [0, 0, -5], 32);
    C(.42, .5, M.ring, -hw + 2.4, 1.1, -d - .25, true, [0, 0, -5], 24);
    [[-hw + 3.3, 2.6], [-hw + 1.3, 2.6], [-hw + 2.4, -3.3], [-hw + 1.2, -3.3], [hw - .8, 2.9], [hw - 1.9, 2.9], [-hw + 1.35, .1], [-hw + 3.5, .1]].forEach(p => C(.26, .2, M.dark, p[0], p[1], -d - .1, true, [0, 0, -5], 24));
    // tripod socket underneath
    const tri = cyl(.35, .35, .06, M.metal, 24); tri.position.set(0, -hh - .02, -d / 2); add('shell', tri, [0, -3, 0]);
    if (dslr) {
      // mirror pivot at top-rear of mirror box
      const L = 3.3; mirrorPivot = new THREE.Group(); mirrorPivot.position.set(0, 1.55, -3.75);
      const mm = new THREE.Mesh(new THREE.PlaneGeometry(3.6, L), M.mirror); mm.rotation.x = -Math.PI / 2; mm.position.z = L / 2; mirrorPivot.add(mm);
      subPivot = new THREE.Group(); subPivot.position.set(0, -.03, L * .55); mirrorPivot.add(subPivot);
      const sm = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.2), M.mirror); sm.position.y = -.6; subPivot.add(sm);
      add('mirror', mirrorPivot, [0, -1, 3]);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.8), M.screen); scr.rotation.x = -Math.PI / 2; scr.position.set(0, 1.75, -2.2); add('screen', scr, [0, 2.2, 0]);
      const ps = new THREE.Shape(); ps.moveTo(-3.7, 1.95); ps.lineTo(-.7, 1.95); ps.lineTo(-.9, 3.4); ps.lineTo(-2.2, 4.35); ps.lineTo(-3.55, 3.4); ps.lineTo(-3.7, 1.95);
      const pg = new THREE.ExtrudeGeometry(ps, { depth: 3.0, bevelEnabled: false }); pg.rotateY(-Math.PI / 2); pg.translate(1.5, 0, 0);
      add('prism', new THREE.Mesh(pg, M.glass), [0, 4.2, 0]);
      const eye = cyl(.7, .7, 1.0, M.dark, 24); eye.rotation.x = Math.PI / 2; eye.position.set(0, 3.4, -d - .3); add('prism', eye, [0, 4.2, -2]);
      const met = box(.9, .5, .5, M.meter); met.position.set(0, 4.2, -4.3); add('meter', met, [0, 5.5, -1.5]);
      const af = box(2.6, .55, 2.0, M.module); af.position.set(0, -2.15, -2.4); add('afmod', af, [0, -4, 0]);
    } else {
      mirrorPivot = null;
      const ey = hh + humpH * .48;
      const evf = box(1.5, 1.1, .12, M.evf); evf.position.set(0, ey, -d + 2.6); evf.rotation.y = Math.PI; add('evf', evf, [0, 7.5, 0]);
      const optic = cyl(.65, .65, 1.4, M.glassSolid, 24); optic.rotation.x = Math.PI / 2; optic.position.set(0, ey, -d + 1.5); add('evf', optic, [0, 7.5, 0]);
      const cup = new THREE.Mesh(new THREE.ExtrudeGeometry((() => { const s = new THREE.Shape(); s.absarc(0, 0, 1.25, 0, Math.PI * 2); const ho = new THREE.Path(); ho.absarc(0, 0, .75, 0, Math.PI * 2, true); s.holes.push(ho); return s; })(), { depth: 1.0, bevelEnabled: true, bevelThickness: .2, bevelSize: .2, bevelSegments: 4, curveSegments: 40 }), M.rubber);
      cup.scale.set(1.25, .95, 1); cup.position.set(0, ey, -d - 1.1); add('evf', cup, [0, 7.5, -1.5]);
    }
    // light-path lines
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(400 * 3), 3));
    raysLine = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffc56b, transparent: true, opacity: .75 }));
    root.add(raysLine);
    applyViewMode();
  }

  function setAperture(N) {
    const r = Math.max(.15, 2.0 * 2.8 / N);          // fully open at f/2.8
    apertureMesh.geometry.dispose(); apertureMesh.geometry = new THREE.RingGeometry(Math.min(2.0, r), 2.7, 9, 1);
  }

  /* ---------------- view modes ---------------- */
  const SHELL = ['shell', 'grip', 'barrel'];
  function applyViewMode() {
    explodeTarget = viewMode === 'exploded' ? 1 : 0;
    renderer.clippingPlanes = viewMode === 'section' ? [new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0)] : [];
    const op = viewMode === 'external' || viewMode === 'section' ? 1 : (viewMode === 'exploded' ? .9 : .1);
    [M.body, M.rubber, M.barrel, M.ring].forEach(m => { m.transparent = true; m.opacity = op; m.depthWrite = op > .5; m.needsUpdate = true; });
    // coated glass looks dark from outside; show it as light blue in the see-through views so the groups are easy to read
    const ext = viewMode === 'external' || viewMode === 'section';
    M.glassSolid.color.set(ext ? 0x24364a : 0x86b8e0); M.glassSolid.metalness = ext ? .7 : .2; M.glassSolid.emissiveIntensity = ext ? .25 : 0;
    const lensIds = ['barrel', 'element', 'focus', 'aperture', 'mount', 'collar', 'hood'];
    parts.forEach(p => {
      let vis = true;
      if (viewMode === 'lens') vis = lensIds.includes(p.id);
      if (viewMode === 'sensor') vis = !lensIds.includes(p.id) && p.id !== 'mirror' && !(p.id === 'shell' && p.obj.userData.front);
      if (viewMode === 'isolate') vis = selected ? p.id === selected : true;
      p.obj.visible = vis;
    });
    if (viewMode === 'lens') { M.barrel.opacity = .15; M.ring.opacity = .2; M.barrel.depthWrite = false; }
    if (viewMode === 'sensor') { [M.body, M.rubber].forEach(m => { m.opacity = .12; m.depthWrite = false; }); }
    frameCamera();
  }
  function frameCamera() {
    const dslr = arch === 'dslr', ly = dslr ? .3 : 0;
    const P = {
      external: [[-15, 6, 13], [0, -.8, 7]], xray: [[16, 9, 14], [0, 0, 4]], exploded: [[24, 16, 26], [0, 0, 1]],
      section: [[20, 5, 2], [0, 0, 0]], isolate: [[14, 8, 16], [0, 0, 0]], lens: [[16, 6, 14], [0, ly, 10]], sensor: [[2.5, 1.5, G.sz + 6], [0, 0, G.sz]],
    }[viewMode];
    // keep the direction of each preset but pull back far enough that the whole camera fits the viewport
    if (viewMode !== 'sensor') {
      const k = viewMode === 'exploded' ? 1 : 0, saved = parts.map(p => p.obj.position.clone());
      parts.forEach(p => { if (p.id !== 'focus') p.obj.position.copy(p.base).addScaledVector(p.ex, k); });
      const box = new THREE.Box3(); parts.forEach(p => { if (p.obj.visible) box.expandByObject(p.obj); });
      parts.forEach((p, i) => p.obj.position.copy(saved[i]));
      if (!box.isEmpty()) {
        const sph = box.getBoundingSphere(new THREE.Sphere()), tgt = new THREE.Vector3(...P[1]);
        const vf = camera.fov * Math.PI / 360, hf = Math.atan(Math.tan(vf) * camera.aspect), half = Math.min(vf, hf);
        // fit the projected bounding box rather than the bounding sphere, so long lenses don't push the camera far away
        const dir0 = new THREE.Vector3(...P[0]).sub(tgt).normalize();
        const up = new THREE.Vector3(0, 1, 0), right = new THREE.Vector3().crossVectors(dir0, up).normalize(), up2 = new THREE.Vector3().crossVectors(right, dir0);
        let ext = 0; const cs = [box.min, box.max];
        for (let i = 0; i < 8; i++) { const c = new THREE.Vector3(cs[i & 1].x, cs[(i >> 1) & 1].y, cs[(i >> 2) & 1].z).sub(tgt);
          ext = Math.max(ext, Math.abs(c.dot(right)) / Math.tan(hf), Math.abs(c.dot(up2)) / Math.tan(vf)); }
        const dist = ext * 1.08 + 4;
        const dir = new THREE.Vector3(...P[0]).sub(tgt).normalize();
        P[0] = tgt.clone().addScaledVector(dir, dist).toArray();
      }
    }
    camTween = { from: camera.position.clone(), to: new THREE.Vector3(...P[0]), tf: controls.target.clone(), tt: new THREE.Vector3(...P[1]), t: 0 };
  }
  let camTween = null;

  /* ---------------- LCD / EVF drawing ---------------- */
  function drawLCD(mode) {
    const x = lcdCanvas.getContext('2d'), W = 320, H = 214;
    if (mode === 'off' || mode === 'black') { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); if (mode === 'off' && arch === 'dslr') { x.fillStyle = '#0c1a2a'; x.fillRect(0, 0, W, H); x.fillStyle = '#9fc4ea'; x.font = '600 18px IBM Plex Mono, monospace'; x.fillText(`f/${fmtN(V.apN)}   1/${$('#shutterSpeed').value}`, 18, 60); x.fillText(`ISO ${expo.iso}`, 18, 92); x.font = '14px IBM Plex Mono'; x.fillText('Info display · OVF in use', 18, 180); } lcdTex.needsUpdate = true; return; }
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#6f9fd1'); g.addColorStop(.6, '#cfe0ee'); g.addColorStop(.61, '#5d7c4a'); g.addColorStop(1, '#3a5230');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = '#fff4c8'; x.beginPath(); x.arc(250, 45, 16, 0, 7); x.fill();
    x.fillStyle = '#4b6a3d'; x.beginPath(); x.moveTo(0, 130); x.quadraticCurveTo(90, 95, 180, 128); x.quadraticCurveTo(250, 110, 320, 130); x.lineTo(320, 214); x.lineTo(0, 214); x.fill();
    x.fillStyle = '#c94a3a'; x.fillRect(150, 112, 16, 40); x.fillStyle = '#f0c9a8'; x.beginPath(); x.arc(158, 104, 8, 0, 7); x.fill();
    if (mode === 'live' || mode === 'af') {
      x.strokeStyle = mode === 'af' ? '#6fbf8a' : '#fff'; x.lineWidth = 2; x.strokeRect(140, 92, 36, 40);
      x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, H - 24, W, 24); x.fillStyle = '#fff'; x.font = '13px IBM Plex Mono, monospace';
      x.fillText(`1/${$('#shutterSpeed').value}   f/${fmtN(expo.N)}   ISO ${expo.iso}   ${$('#fileFmt').value}`, 10, H - 8);
    }
    if (mode === 'review') {
      x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(0, 0, W, 22); x.fillStyle = '#e6a23c'; x.font = '12px IBM Plex Mono, monospace';
      x.fillText(`▶ 100-0001.${({ 'JPEG': 'JPG', 'HEIF': 'HIF', 'RAW': 'RAW', 'RAW + JPEG': 'RAW+JPG' })[$('#fileFmt').value]}`, 8, 15);
    }
    lcdTex.needsUpdate = true;
  }
  const fmtN = n => (n < 10 ? n.toFixed(1) : Math.round(n)).toString().replace('.0', '');

  /* ---------------- exposure solved at metering ---------------- */
  const STOPS = [1.4, 1.6, 1.8, 2, 2.2, 2.5, 2.8, 3.2, 3.5, 4, 4.5, 5, 5.6, 6.3, 7.1, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22];
  let expo = { N: 4, iso: 400 };
  function solveExposure() {
    const t = 1 / +$('#shutterSpeed').value, EV = 10;   // scene EV100 = 10 (ILLUSTRATIVE indoor/overcast-dusk)
    let N = 4, iso = 100 * N * N / (t * 2 ** EV);
    if (iso < 100) { iso = 100; N = Math.sqrt(t * 2 ** EV); }
    iso = Math.min(25600, iso);
    N = STOPS.reduce((a, b) => Math.abs(Math.log2(b / N)) < Math.abs(Math.log2(a / N)) ? b : a);
    const ISOS = [100, 125, 160, 200, 250, 320, 400, 500, 640, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000, 6400, 8000, 10000, 12800, 16000, 20000, 25600];
    iso = ISOS.reduce((a, b) => Math.abs(Math.log2(b / iso)) < Math.abs(Math.log2(a / iso)) ? b : a);
    expo = { N, iso };
  }

  /* ---------------- sequences ---------------- */
  const UP = 2.75, DN = -2.75;
  let V = {};   // animated values
  function initialVals() {
    const dslr = arch === 'dslr';
    return dslr
      ? { first: 0, second: UP, mirror: 1, apN: 2.8, focus: 0, proc: 0, cardL: 0, meterG: 0, afG: 0, glow: 0, readY: 9, resetY: 9, lcd: 'off', evf: 'live', rays: 'ovf' }
      : { first: DN, second: UP, mirror: 0, apN: 2.8, focus: 0, proc: 0, cardL: 0, meterG: 0, afG: 0, glow: 0, readY: 9, resetY: 9, lcd: 'live', evf: 'live', rays: 'sensor' };
  }
  function shutterSecs() { return 1 / +$('#shutterSpeed').value; }
  // exposure step with curtain/electronic sweep physics
  function exposureStep(kind) {
    const Treal = kind === 'elec' ? 1 / 60 : 1 / 250;     // ILLUSTRATIVE travel / readout time
    const Tvis = 1.1, r = shutterSecs() / Treal;
    const delay = r <= 1 ? r * Tvis : Tvis + Math.min(2.4, .55 * Math.log2(r) + .3);
    const dur = delay + Tvis + .3;
    const slit = r < 1;
    const sp = $('#shutterSpeed').selectedOptions[0].text;
    const texts = {
      mech: `The <b>first curtain</b> drops and uncovers the sensor, and the <b>second curtain</b> follows ${sp} later. ${slit ? `At ${sp} the second curtain starts before the first has finished, so a <b>narrow slit</b> sweeps the frame. Every row still gets ${sp}, but the slit is why flash can't sync at this speed.` : `At ${sp} the whole frame is fully open for a moment, so flash could fire here.`} Curtain travel is shown slowed from roughly 4 ms.`,
      efcs: `The sensor starts each row's exposure with an <b>electronic reset</b> (amber line) that follows the curtain's path. The mechanical <b>second curtain</b> ends the exposure ${sp} later. There is no first curtain movement, so there is less vibration and less shutter lag.`,
      elec: `No moving parts. An amber <b>reset line</b> starts each row's exposure, and a blue <b>readout line</b> follows ${sp} later. The whole sweep takes the sensor's readout time (about 1/60 s here). Anything moving during the sweep is distorted, which is the <b>rolling shutter</b> effect.`,
    };
    return {
      title: kind === 'elec' ? 'Electronic exposure sweep' : (kind === 'efcs' ? 'Electronic reset → second curtain' : 'Curtains travel: exposure'),
      label: 'SIMPLIFIED', dur, text: texts[kind],
      set: kind === 'elec' ? { glow: 0, resetY: 9, readY: 9 } : (kind === 'efcs' ? { second: 0, glow: 0, resetY: 9 } : { first: DN, second: 0, glow: 0 }),
      run(p, v) {
        const tau = p * dur, a = Math.min(1, tau / Tvis), b = Math.max(0, Math.min(1, (tau - delay) / Tvis));
        const yA = 1.2 - 2.4 * a, yB = 1.2 - 2.4 * b;
        if (kind === 'mech') { v.first = 0 + (DN - 0) * a; v.second = UP + (0 - UP) * b; }
        if (kind === 'efcs') { v.resetY = a < 1 ? yA : 9; v.second = UP + (0 - UP) * b; }
        if (kind === 'elec') { v.resetY = a < 1 ? yA : 9; v.readY = b > 0 && b < 1 ? yB : 9; }
        v.glow = a > 0 && b < 1 ? 1 : 0;
      },
    };
  }
  function steps() {
    const dslr = arch === 'dslr', fmt = $('#fileFmt').value;
    const N = expo.N, sp = $('#shutterSpeed').selectedOptions[0].text;
    const enc = { 'JPEG': 'The processed image is compressed to an <b>8-bit JPEG</b>, which is lossy and uses a DCT on 8×8 blocks.', 'HEIF': 'The image is encoded as <b>HEIF</b> (HEVC compression). It can store 10-bit colour at a smaller size than an equivalent JPEG.', 'RAW': '<b>RAW</b>: the sensor values are packed with metadata and a small embedded JPEG preview. Demosaicing and the other main processing are left for later, which keeps the most data.', 'RAW + JPEG': 'Both files are written. The <b>RAW</b> holds the sensor data and the <b>JPEG</b> has the camera\'s processing baked in.' }[fmt];
    const af = dslr
      ? { title: 'Half-press: phase-detect AF', text: 'The half-press closes the first switch. Light through the semi-transparent part of the main mirror is bounced by the <b>sub-mirror</b> down to the <b>AF module</b>, where pairs of line sensors measure phase difference. The body tells the lens motor which way and how far to move the <b>focus group</b>.', label: 'SIMPLIFIED', dur: 1.8, set: { afG: 0, focus: 0 }, run(p, v) { v.afG = Math.sin(p * Math.PI); v.focus = .55 * Math.sin(p * 13) * (1 - p); } }
      : { title: 'Half-press: on-sensor hybrid AF', text: 'The half-press closes the first switch. <b>Phase-detect pixels on the main sensor</b> estimate the direction and size of the defocus. Contrast checks refine it, and subject detection picks what to track. The lens motor moves the <b>focus group</b>. The AF box turns green when focus is confirmed.', label: 'SIMPLIFIED', dur: 1.8, set: { afG: 0, focus: 0, lcd: 'af', evf: 'af' }, run(p, v) { v.afG = Math.sin(p * Math.PI); v.focus = .55 * Math.sin(p * 13) * (1 - p); } };
    const meter = dslr
      ? { title: 'Metering in the prism housing', text: `A separate <b>RGB metering sensor</b> next to the eyepiece reads the scene through the pentaprism. For this scene the camera sets <b>${sp}, f/${fmtN(N)}, ISO ${expo.iso}</b>.`, label: 'SIMPLIFIED', dur: 1.3, set: { meterG: 0 }, run(p, v) { v.meterG = Math.sin(p * Math.PI); } }
      : { title: 'Metering from the sensor', text: `The <b>main sensor</b> is already streaming live view, so the camera meters directly from it. For this scene it sets <b>${sp}, f/${fmtN(N)}, ISO ${expo.iso}</b>. The EVF previews that exposure.`, label: 'SIMPLIFIED', dur: 1.3, set: { meterG: 0 }, run(p, v) { v.meterG = Math.sin(p * Math.PI); } };
    const tail = [
      { title: 'Readout and A/D conversion', text: 'Charge in each photosite becomes a voltage. On-chip <b>column ADCs</b> turn it into numbers, typically 12–14 bits, one row at a time (blue line). The data streams to the processor\'s buffer.', label: 'SIMPLIFIED', dur: 1.6, set: { readY: 9 }, run(p, v) { v.readY = 1.2 - 2.4 * p; } },
      { title: 'Image processing', text: 'The <b>image processor</b> applies black level, demosaicing, white balance, noise reduction, colour, tone curves, lens corrections and sharpening. Experience 3 takes you through each stage.', label: 'SIMPLIFIED', dur: 1.6, set: { proc: 0 }, run(p, v) { v.proc = .5 + .5 * Math.sin(p * 18); } },
      { title: `Encode: ${fmt}`, text: enc, label: 'VERIFIED', dur: 1.1, set: { proc: 0 }, run(p, v) { v.proc = .6 * Math.sin(p * Math.PI); } },
      { title: 'Buffer → memory card', text: 'Files wait in fast RAM, the <b>buffer</b>, and then go to the card. The card LED stays lit until writing finishes. A slow card fills the buffer during bursts, and then the camera has to slow down.', label: 'SIMPLIFIED', dur: 1.4, set: { cardL: 0 }, run(p, v) { v.cardL = p < .92 ? (Math.sin(p * 40) > 0 ? 1 : .3) : 0; } },
      { title: 'Playback', text: 'The processor scales the image down for the rear screen to show the review. The photograph now exists as a file.', label: 'SIMPLIFIED', dur: 1.2, set: { lcd: 'review', evf: 'review' } },
    ];
    if (dslr) return [
      { title: 'Viewing through the optical finder', text: 'The <b>mirror</b> is down at 45°. Light goes up to the <b>focusing screen</b> and through the <b>pentaprism</b> to your eye, so you see through the lens optically. The <b>shutter is closed</b> and the sensor is idle. The aperture stays wide open for a bright view.', label: 'SIMPLIFIED', dur: 1.4, set: {} },
      af, meter,
      { title: 'Full press: mirror up, aperture closes', text: `The full press releases the <b>mirror</b>, which swings up and seals the finder, so the viewfinder <b>blacks out</b>. At the same time the lens <b>closes the aperture</b> to f/${fmtN(N)}. The sub-mirror folds flat.`, label: 'SIMPLIFIED', dur: 1.2, set: { mirror: 0, apN: N, rays: 'sensor', evf: 'black' } },
      exposureStep('mech'),
      { title: 'Mirror returns, aperture reopens', text: 'The mirror drops back and the aperture opens fully, so the finder view returns. The shutter <b>recocks</b>, with both curtains moving back to their start positions. Readout runs in parallel.', label: 'SIMPLIFIED', dur: 1.3, set: { mirror: 1, apN: 2.8, first: 0, second: UP, rays: 'ovf', evf: 'live' } },
      ...tail,
    ];
    const pre = [
      { title: 'Live view: shutter open', text: 'There is no mirror. The <b>shutter rests open</b> so the sensor can feed the <b>EVF</b> and rear screen continuously. What you see is the sensor\'s output, with exposure and white balance already applied.', label: 'SIMPLIFIED', dur: 1.4, set: {} },
      af, meter,
    ];
    if (stype === 'mech') return [...pre,
      { title: 'Full press: shutter closes, aperture sets', text: `The sensor was being used for live view, so the <b>first curtain closes</b> first and the sensor is <b>reset</b>, clearing its charge. The lens sets f/${fmtN(N)}. The EVF briefly shows no live feed.`, label: 'SIMPLIFIED', dur: 1.2, set: { first: 0, apN: N, evf: 'black', lcd: 'black' } },
      exposureStep('mech'), tail[0],
      { title: 'Shutter reopens for live view', text: 'The curtains reset to their open positions and live view resumes. Many cameras show a review image or a short blackout here.', label: 'SIMPLIFIED', dur: 1.0, set: { second: UP, apN: 2.8, evf: 'live', lcd: 'live' } },
      ...tail.slice(1)];
    if (stype === 'efcs') return [...pre,
      { title: 'Full press: aperture sets, sensor prepares', text: `The shutter <b>stays open</b>. With electronic first curtain, the exposure will begin with an electronic sensor reset instead of a curtain movement. The lens sets f/${fmtN(N)}.`, label: 'SIMPLIFIED', dur: 1.0, set: { apN: N, evf: 'black', lcd: 'black' } },
      exposureStep('efcs'), tail[0],
      { title: 'Shutter reopens for live view', text: 'The second curtain returns to its open position and live view resumes.', label: 'SIMPLIFIED', dur: 1.0, set: { second: UP, apN: 2.8, evf: 'live', lcd: 'live' } },
      ...tail.slice(1)];
    return [...pre,
      { title: 'Full press: silent electronic capture', text: `The shutter curtains <b>do not move at all</b>. The lens sets f/${fmtN(N)}. This mode is silent and has no vibration, but readout speed limits it. Flash is often unavailable, and some artificial lights can produce banding.`, label: 'SIMPLIFIED', dur: 1.0, set: { apN: N } },
      exposureStep('elec'),
      { title: 'Readout already happened', text: 'In a fully electronic capture the readout <i>is</i> the shutter. Each row was read as the blue line passed it. A <b>global shutter</b> sensor would sample every row at the same instant instead.', label: 'SIMPLIFIED', dur: 1.0, set: { apN: 2.8 } },
      ...tail.slice(1)];
  }

  /* ---------------- timeline engine ---------------- */
  let SEQ = [], idx = -1, tStep = 0, from = null, to = null, playing = false, stopAt = null, speed = 1;
  function resetSeq() {
    solveExposure(); SEQ = steps(); V = initialVals(); idx = -1; playing = false; stopAt = null;
    setAperture(V.apN); drawLCD(V.lcd); renderSteps(); explain(null); $('#tlBar').style.width = '0%';
    $('#btnPause').textContent = 'Pause';
  }
  function beginStep(i) {
    idx = i; tStep = 0; from = Object.assign({}, V); to = Object.assign({}, V, SEQ[i].set);
    Object.keys(SEQ[i].set).forEach(k => { if (typeof to[k] !== 'number') V[k] = to[k]; });
    renderSteps(); explain(SEQ[i]);
  }
  function finishStep() {
    Object.assign(V, to);
    if (idx === SEQ.length - 1) { playing = false; App.award(`seq-${arch}-${arch === 'dslr' ? 'mech' : stype}`, 30, 'capture sequence complete'); renderSteps(); return; }
    if (stopAt !== null && idx >= stopAt) { playing = false; stopAt = null; $('#shutterBtn').textContent = 'FULL'; return; }
    if (playing) beginStep(idx + 1);
  }
  function tick(dt) {
    if (idx < 0 || !SEQ[idx]) return;
    const s = SEQ[idx];
    if (playing) tStep += dt * speed;
    const p = Math.min(1, tStep / s.dur), e = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    if (playing || p < 1) Object.keys(to).forEach(k => { if (typeof to[k] === 'number' && typeof from[k] === 'number') V[k] = from[k] + (to[k] - from[k]) * e; });
    if (s.run && p < 1) s.run(p, V);
    $('#tlBar').style.width = ((idx + p) / SEQ.length * 100) + '%';
    if (p >= 1 && playing) finishStep();
  }
  function jumpTo(i) {
    V = initialVals();
    for (let k = 0; k < i; k++) Object.assign(V, SEQ[k].set);
    playing = false; beginStep(i); tStep = 0;
    $('#btnPause').textContent = 'Play';
  }
  function renderSteps() {
    $('#stepList').innerHTML = SEQ.map((s, i) => `<li class="${i < idx ? 'done' : ''} ${i === idx ? 'cur' : ''}" data-i="${i}"><span class="n">${String(i + 1).padStart(2, '0')}</span><span>${s.title}</span></li>`).join('');
    $('#stepList').querySelectorAll('li').forEach(li => li.onclick = () => jumpTo(+li.dataset.i));
    const cur = $('#stepList li.cur'); if (cur) cur.scrollIntoView({ block: 'nearest' });
  }
  function explain(s) {
    $('#stepExplain').innerHTML = s ? `<div class="row" style="justify-content:space-between"><h3 style="margin:0">${s.title}</h3>${App.tag(s.label)}</div><p class="small">${s.text}</p>`
      : `<p class="small muted">Press <b>PRESS</b> to run the whole capture, or <b>Half-press only</b> to focus and meter first. ${arch === 'dslr' ? 'DSLR viewfinder shooting always uses the mechanical shutter. In live view a DSLR locks its mirror up and works much like a mirrorless camera.' : 'Try all three shutter types and compare them.'}</p>`;
  }

  /* ---------------- per-frame state → scene ---------------- */
  function applyState() {
    if (!root) return;
    curtains.first.position.y = V.first; curtains.second.position.y = V.second;
    if (mirrorPivot) { mirrorPivot.rotation.x = V.mirror * Math.PI / 4; subPivot.rotation.x = -(1 - V.mirror) * Math.PI / 2; }
    if (Math.abs((apertureMesh.userData.N || 0) - V.apN) > .02) { setAperture(V.apN); apertureMesh.userData.N = V.apN; }
    focusGroup.position.z = FOCUS_Z + V.focus * 2.5 + explodeK * 15;
    M.chip.emissiveIntensity = V.proc * 1.4; M.led.emissiveIntensity = V.cardL * 2.5;
    M.module.emissiveIntensity = V.afG * 1.2; M.meter.emissiveIntensity = V.meterG * 1.5;
    M.sensor.emissiveIntensity = arch === 'dslr' ? 0 : Math.max(V.afG, V.meterG) * .5;
    M.sensor.emissive.setHex(V.afG > V.meterG ? 0x6fbf8a : 0x7aa7e0);
    glowPlane.material.opacity = V.glow * .6;
    scanBar.visible = V.readY < 5; scanBar.position.y = V.readY;
    resetBar.visible = V.resetY < 5; resetBar.position.y = V.resetY;
    const lm = V.lcd + '|' + V.evf + '|' + fmtN(V.apN);
    if (lm !== applyState.last) { applyState.last = lm; drawLCD(arch === 'dslr' ? V.lcd : (V.evf === 'black' ? 'black' : V.lcd)); }
    if (arch === 'dslr' && V.lcd === 'review') drawLCD('review');
    updateRays();
    $('#camReadout').innerHTML = `${arch === 'dslr' ? 'DSLR · OVF' : 'Mirrorless · ' + ({ mech: 'mech', efcs: 'EFCS', elec: 'electronic' })[stype]}<br>f/${fmtN(V.apN)} · ${$('#shutterSpeed').selectedOptions[0].text} · ISO ${expo.iso}`;
  }
  function updateRays() {
    const on = $('#showRays').checked && viewMode !== 'exploded';
    raysLine.visible = on; if (!on) return;
    const pos = raysLine.geometry.attributes.position.array; let n = 0;
    const seg = (a, b) => { pos.set(a, n); pos.set(b, n + 3); n += 6; };
    const ly = arch === 'dslr' ? .3 : 0, sz = G.sz;
    const shutterOpen = (V.first < -2.4 || V.first > 2.4) && (V.second > 2.4 || V.second < -2.4);
    const stopR = Math.min(2.0, 2.0 * 2.8 / V.apN);
    const targets = [];
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; targets.push([Math.cos(a), Math.sin(a)]); }
    targets.forEach(([cx, cy]) => {
      const a = [cx * 3.4, ly + cy * 3.4, 34], b = [cx * 3.4, ly + cy * 3.4, 19.4], ap = [cx * stopR, ly + cy * stopR, AP_Z];
      seg(a, b); seg(b, ap);
      const end = [0, 0, sz];
      if (V.rays === 'ovf' && V.mirror > .9) {
        // intersect line ap→end with mirror plane (normal (0,1,1)/√2 through pivot)
        const p0 = new THREE.Vector3(...ap), d = new THREE.Vector3(...end).sub(p0), nrm = new THREE.Vector3(0, 1, 1).normalize();
        const piv = new THREE.Vector3(0, 1.55, -3.75), t = piv.clone().sub(p0).dot(nrm) / d.dot(nrm);
        const hit = p0.clone().add(d.multiplyScalar(t)); seg(ap, hit.toArray());
        const scr = [hit.x * .6, 1.75, hit.z - (1.75 - hit.y)]; seg(hit.toArray(), scr);
        seg(scr, [0, 3.4, -2.2]); seg([0, 3.4, -2.2], [0, 3.4, -G.d - .6]);
        if (Math.abs(cx) < .3) { const sh = [hit.x * .5, -2.0, hit.z + .5]; seg(hit.toArray(), sh); }
      } else {
        const stopZ = shutterOpen ? sz : sz + .45;
        const tt = (AP_Z - stopZ) / (AP_Z - sz);
        seg(ap, [ap[0] + (end[0] - ap[0]) * tt, ap[1] + (end[1] - ap[1]) * tt, stopZ]);
      }
    });
    if (arch === 'mirrorless' && shutterOpen && V.evf !== 'black') { seg([0, 0, sz - .1], [2.2, .8, sz - 1.5]); seg([2.2, .8, sz - 1.5], [0, G.h / 2 + G.humpH * .48, -G.d + 2.6]); }
    for (let i = n; i < pos.length; i++) pos[i] = 0;
    raysLine.geometry.attributes.position.needsUpdate = true;
    raysLine.material.opacity = V.glow > 0 ? 1 : .6;
  }

  /* ---------------- picking & inspector ---------------- */
  let ray, ptr, downAt = null;
  function pick(ev) {
    const r = renderer.domElement.getBoundingClientRect();
    ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hits = ray.intersectObjects(root.children, true).filter(h => h.object.visible && h.object.userData.part && h.object !== raysLine && isVisibleChain(h.object));
    const clip = renderer.clippingPlanes[0];
    let hs = clip ? hits.filter(h => clip.distanceToPoint(h.point) >= 0) : hits;
    if (viewMode !== 'external') { const inner = hs.filter(h => !SHELL.includes(h.object.userData.part)); if (inner.length) hs = inner; }
    if (!hs.length) return;
    select(hs[0].object.userData.part);
  }
  function isVisibleChain(o) { while (o) { if (!o.visible) return false; o = o.parent; } return true; }
  function select(id) {
    selected = id;
    if (selHelper) scene.remove(selHelper);
    const objs = parts.filter(p => p.id === id).map(p => p.obj);
    const grp = new THREE.Box3(); objs.forEach(o => grp.expandByObject(o));
    selHelper = new THREE.Box3Helper(grp, 0xe6a23c); selHelper.userData.objs = objs; scene.add(selHelper);
    const I = INFO[id] || ['Component', 'ILLUSTRATIVE', '', '', ''];
    $('#partInfo').innerHTML = `<div class="row" style="justify-content:space-between"><h3>${I[0]}</h3>${App.tag(I[1])}</div>
      <p class="small"><b>Purpose.</b> ${I[2]}</p><p class="small"><b>Construction.</b> ${I[3]}</p><p class="small"><b>Connects to.</b> ${I[4]}</p>
      <p class="small muted">The geometry is a generic educational model, not any real camera's internal layout.</p>`;
    if (viewMode === 'isolate') applyViewMode();
  }

  /* ---------------- loop ---------------- */
  let last = 0;
  // background tabs throttle requestAnimationFrame to zero; fall back to a timer so the sequence still advances
  const schedule = () => document.hidden ? setTimeout(() => loop(performance.now()), 33) : requestAnimationFrame(loop);
  function loop(t) {
    if (!running) return;
    schedule();
    const dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
    tick(dt);
    explodeK += (explodeTarget - explodeK) * Math.min(1, dt * 5);
    parts.forEach(p => { if (p.id !== 'focus') p.obj.position.copy(p.base).addScaledVector(p.ex, explodeK); });
    applyState();
    if (selHelper) { selHelper.box.makeEmpty(); selHelper.userData.objs.forEach(o => selHelper.box.expandByObject(o)); }
    if (camTween) {
      camTween.t = Math.min(1, camTween.t + dt * 1.6); const e = 1 - Math.pow(1 - camTween.t, 3);
      camera.position.lerpVectors(camTween.from, camTween.to, e); controls.target.lerpVectors(camTween.tf, camTween.tt, e);
      if (camTween.t >= 1) camTween = null;
    }
    controls.update(); renderer.render(scene, camera);
  }
  function resize() {
    const el = $('#cam3d'), w = el.clientWidth, h = el.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }

  function init() {
    if (!window.THREE) { $('#cam3d').innerHTML = '<p style="padding:20px" class="muted">The 3D library could not load. Check your connection.</p>'; return; }
    const el = $('#cam3d');
    ray = new THREE.Raycaster(); ptr = new THREE.Vector2();
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio)); renderer.localClippingEnabled = true;
    el.insertBefore(renderer.domElement, el.firstChild);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(38, 1, .1, 200); camera.position.set(-14, 8, 18);
    controls = new THREE.OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.minDistance = 3; controls.maxDistance = 70;
    scene.add(new THREE.HemisphereLight(0xe4ecf7, 0x202020, .95));
    const d1 = new THREE.DirectionalLight(0xffffff, 1.2); d1.position.set(-10, 14, 12); scene.add(d1);
    const d2 = new THREE.DirectionalLight(0x9fb8ff, .45); d2.position.set(12, 4, -10); scene.add(d2);
    const d3 = new THREE.DirectionalLight(0xffe2b8, .8); d3.position.set(6, 10, 20); scene.add(d3);
    const grid = new THREE.GridHelper(60, 30, 0x2a2e33, 0x1c1f22); grid.position.y = -9.6; scene.add(grid);
    mats(); build(); resetSeq();
    renderer.domElement.addEventListener('pointerdown', e => downAt = [e.clientX, e.clientY]);
    renderer.domElement.addEventListener('pointerup', e => { if (downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 6) pick(e); downAt = null; });
    new ResizeObserver(resize).observe(el); resize();
    // UI
    document.querySelectorAll('#viewModes button').forEach(b => b.onclick = () => {
      document.querySelectorAll('#viewModes button').forEach(x => x.classList.toggle('on', x === b));
      viewMode = b.dataset.v; applyViewMode();
      if (viewMode === 'isolate' && !selected) App.toast('Tap a part first, then use Isolate to view it on its own');
    });
    document.querySelectorAll('#archToggle button').forEach(b => b.onclick = () => {
      document.querySelectorAll('#archToggle button').forEach(x => x.classList.toggle('on', x === b));
      arch = b.dataset.a;
      const st = $('#shutterType'); st.disabled = arch === 'dslr'; if (arch === 'dslr') st.value = 'mech'; stype = st.value;
      build(); resetSeq(); $('#partInfo').innerHTML = '<h3>Component inspector</h3><p class="muted">Tap any part of the camera.</p>';
      $('#shutterBtn').textContent = 'PRESS';
    });
    $('#shutterType').onchange = e => { stype = e.target.value; resetSeq(); $('#shutterBtn').textContent = 'PRESS'; };
    ['#shutterSpeed', '#fileFmt'].forEach(s => $(s).onchange = () => { resetSeq(); $('#shutterBtn').textContent = 'PRESS'; });
    $('#shutterBtn').onclick = () => {
      if (idx >= SEQ.length - 1 && !playing) resetSeq();
      if (idx < 0) beginStep(0);
      else if (!playing && tStep >= SEQ[idx].dur) beginStep(idx + 1);
      playing = true; stopAt = null; $('#shutterBtn').textContent = 'PRESS'; $('#btnPause').textContent = 'Pause';
    };
    $('#halfBtn').onclick = () => { resetSeq(); beginStep(0); playing = true; stopAt = 2; $('#btnPause').textContent = 'Pause'; };
    $('#btnPause').onclick = () => {
      if (idx < 0) { beginStep(0); playing = true; } else if (playing) playing = false; else { if (tStep >= SEQ[idx].dur && idx < SEQ.length - 1) beginStep(idx + 1); playing = true; }
      $('#btnPause').textContent = playing ? 'Pause' : 'Play';
    };
    $('#btnStep').onclick = () => { playing = false; if (idx < 0) jumpTo(0); else if (idx < SEQ.length - 1) { Object.assign(V, to); jumpTo(idx + 1); } $('#btnPause').textContent = 'Play'; };
    $('#btnReset').onclick = () => { resetSeq(); $('#shutterBtn').textContent = 'PRESS'; };
    $('#tlSpeed').onchange = e => speed = +e.target.value;
  }

  window.__cam3d = { get camera() { return camera; }, get controls() { return controls; }, frame: () => frameCamera(), get parts() { return parts; } };
  App.register('shutter', {
    init,
    show() { if (!renderer) return; running = true; resize(); last = performance.now(); schedule(); },
    hide() { running = false; },
  });
})();
