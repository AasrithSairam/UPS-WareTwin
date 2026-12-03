'use strict';
const Warehouse3D = (function () {
  const BAY = 2.2, X0 = 6;
  const ROWZ = { A: -9, B: 0, C: 9 };
  const LEVY = [0.55, 2.35, 4.15];
  const bx = (n) => X0 + (n - 0.5) * BAY;
  const COL = { info: 0x2f6690, bad: 0xb3372e, ok: 0x2f7d4f, purple: 0x7a4fa0, orange: 0xc0661a, grey: 0x6b6058 };
  const HOME = { pos: [-18, 23, 40], target: [11, 0, 0.5] };

  const WK = {
    1: [
      { id: 'peter', name: 'Peter', color: COL.info, state: 'work', ext: true, skin: 0xc98f68, route: [[bx(5), -7.1], [bx(5), -4.5], [4, -4.5], [4, 4.5], [-1.4, 4.5]] },
      { id: 'karthik', name: 'Karthik', color: COL.bad, state: 'work', speed: 0.034, off: 0.15, skin: 0xa8734f, route: [[bx(8), -2.1], [bx(8), -4.5], [3.5, -4.5], [-1.4, -4.5]] },
      { id: 'lakshmi', name: 'Lakshmi', color: COL.ok, state: 'work', speed: 0.03, off: 0.55, skin: 0x8f5d3e, route: [[bx(2), 7.1], [bx(2), 4.5], [3.5, 4.5], [-1.4, 4.5]] },
      { id: 'arun', name: 'Arun', color: COL.purple, state: 'work', speed: 0.028, off: 0.85, skin: 0xb98056, route: [[bx(9), -7.1], [bx(9), -4.5], [3.5, -4.5], [-1.4, -4.5]] },
      { id: 'divya', name: 'Divya', color: COL.orange, state: 'work', speed: 0.031, off: 1.3, skin: 0xa8734f, route: [[bx(6), 7.1], [bx(6), 4.5], [3.5, 4.5], [-1.4, 4.5]] },
      { id: 'imran', name: 'Imran', color: COL.grey, state: 'free', skin: 0xc98f68, at: [4.3, 0.3] },
      { id: 'meenakshi', name: 'Meenakshi', color: COL.grey, state: 'break', skin: 0x8f5d3e, at: [31.3, -12.3] },
    ],
    2: [
      { id: 'hari', name: 'Hari', color: COL.info, state: 'work', ext: true, skin: 0xa8734f, route: [[bx(3), 7.1], [bx(3), 4.5], [4, 4.5], [4, -4.5], [-1.4, -4.5]] },
      { id: 'nisha', name: 'Nisha', color: COL.ok, state: 'work', speed: 0.033, off: 0.4, skin: 0x8f5d3e, route: [[bx(6), 2.1], [bx(6), 4.5], [3.5, 4.5], [-1.4, 4.5]] },
      { id: 'ramesh', name: 'Ramesh', color: COL.bad, state: 'work', speed: 0.029, off: 1.1, skin: 0xc98f68, route: [[bx(9), -7.1], [bx(9), -4.5], [3.5, -4.5], [-1.4, -4.5]] },
      { id: 'pooja', name: 'Pooja', color: COL.grey, state: 'break', skin: 0xb98056, at: [31.3, -12.3] },
      { id: 'sathish', name: 'Sathish', color: COL.grey, state: 'free', skin: 0xa8734f, at: [4.3, -0.3] },
    ],
  };

  let renderer, scene, camera, controls, host, tipEl, ro;
  let built = false, running = false, raf = 0, wh = 1, floorF = 'all', showAll = false, selWorker = null;
  const boxes = [], pickables = [], workers = new Map(), routes = new Map();
  const occ = { 1: [], 2: [] };
  const workerGroup = new THREE.Group(), routeGroup = new THREE.Group();
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  const clock = new THREE.Clock();
  let selBox = null, down = null, cb = {};
  const matCache = {};
  const mat = (hex, o) => { const k = hex + JSON.stringify(o || {}); return matCache[k] || (matCache[k] = new THREE.MeshStandardMaterial(Object.assign({ color: hex, roughness: 0.88, metalness: 0.04 }, o))); };

  function block(w, h, d, x, y, z, color, o = {}) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), o.material || mat(color));
    m.position.set(x, y, z);
    m.castShadow = o.cast !== false;
    m.receiveShadow = o.recv !== false;
    (o.parent || scene).add(m);
    return m;
  }

  function rr(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function label(text, scale = 1, strong = false) {
    const c = document.createElement('canvas'); c.width = 360; c.height = 84;
    const g = c.getContext('2d');
    g.fillStyle = strong ? '#3B2A20' : 'rgba(255,255,255,0.94)';
    rr(g, 4, 8, 352, 68, 8); g.fill();
    g.strokeStyle = strong ? '#3B2A20' : '#DDD5CA'; g.lineWidth = 2; g.stroke();
    let size = 36;
    do { g.font = `600 ${size}px "IBM Plex Sans", Arial, sans-serif`; size -= 2; } while (g.measureText(text).width > 322 && size > 16);
    g.fillStyle = strong ? '#FFFFFF' : '#2A211B'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 180, 43);
    const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    s.scale.set(3.9 * scale, 0.91 * scale, 1);
    return s;
  }

  function rng(seed) { let s = seed; return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296; }

  function build() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xede7dd);
    camera = new THREE.PerspectiveCamera(36, 1, 0.5, 400);
    camera.position.set(...HOME.pos);

    scene.add(new THREE.HemisphereLight(0xfff3e4, 0x9d907f, 0.5));
    const sun = new THREE.DirectionalLight(0xffedd6, 0.72);
    sun.position.set(-6, 38, 24);
    sun.target.position.set(16, 0, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 30, bottom: -30, near: 1, far: 100 });
    sun.shadow.bias = -0.0004;
    scene.add(sun, sun.target);

    const ground = block(160, 0.1, 120, 15, -0.08, 0, 0xe4ddd1, { cast: false });
    block(32, 0.1, 30, 18, -0.04, 0, 0xd9d2c7, { cast: false });
    block(18, 0.1, 30, -7, -0.045, 0, 0xb9b2a7, { cast: false });
    const line = (x1, z1, x2, z2, w, col) => block(Math.abs(x2 - x1) || w, 0.02, Math.abs(z2 - z1) || w, (x1 + x2) / 2, 0.012, (z1 + z2) / 2, col, { cast: false });
    [[-8.0, 5, 29.5], [-1.0, 5, 29.5], [1.0, 5, 29.5], [8.0, 5, 29.5]].forEach(([z, a, b]) => line(a, z, b, z, 0.12, 0xe3c25b));
    line(4.6, -14, 4.6, 14, 0.12, 0xe3c25b);
    [-4.5, 4.5].forEach((zc) => { line(-14, zc - 1.9, 0, zc - 1.9, 0.1, 0xf2f0ea); line(-14, zc + 1.9, 0, zc + 1.9, 0.1, 0xf2f0ea); });

    const wallC = 0xe7e0d4;
    block(32.6, 7, 0.3, 18, 3.5, -15.15, wallC);
    block(0.3, 7, 30.3, 34.15, 3.5, 0, wallC);
    block(0.3, 1.0, 8.4, 2, 0.5, -11, wallC); block(0.3, 1.0, 3.6, 2, 0.5, 0, wallC); block(0.3, 1.0, 8.4, 2, 0.5, 11, wallC);
    block(32.6, 1.0, 0.3, 18, 0.5, 15.15, wallC);
    [-4.5, 4.5].forEach((zc) => { block(0.34, 0.5, 4.2, 2, 4.9, zc, 0xcfc6b8); block(0.34, 4.6, 0.2, 2, 2.3, zc - 2, 0x8c8478); block(0.34, 4.6, 0.2, 2, 2.3, zc + 2, 0x8c8478); });
    const sg = label('Dock doors', 0.8); sg.position.set(2, 6.4, 0); scene.add(sg);

    const upGeo = new THREE.BoxGeometry(0.13, 5.2, 0.13);
    const upMat = mat(0x3b2a20, { roughness: 0.6, metalness: 0.2 });
    const beamMat = mat(0xcf9418, { roughness: 0.55, metalness: 0.2 });
    const deckMat = mat(0xcfc6b8);
    const faceGeo = new THREE.PlaneGeometry(0.4, 0.28), tagMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const tapeGeo = new THREE.PlaneGeometry(1.7, 0.17), tapeMat = new THREE.MeshStandardMaterial({ color: 0xe9d9bc, roughness: 0.9 });
    const boxGeo = new THREE.BoxGeometry(1.7, 1.05, 1.1);
    const cards = [0xc9a87c, 0xbf9c6f, 0xd2b38c, 0xb8946a];
    const cats = ['Electronics', 'Toys', 'Clothing', 'Grocery'];
    const r1 = rng(7), r2 = rng(19);
    const empty1 = new Set(['A-1-5', 'B-2-8', 'C-3-2', 'A-3-9', 'C-2-6']);
    const empty2 = new Set(['C-2-3', 'B-1-6', 'A-3-9']);

    Object.entries(ROWZ).forEach(([row, zc]) => {
      for (let k = 0; k <= 10; k++) [-0.7, 0.7].forEach((dz) => { const u = new THREE.Mesh(upGeo, upMat); u.position.set(X0 + k * BAY, 2.6, zc + dz); u.castShadow = true; scene.add(u); });
      const bs = block(22, 0.5, 0.06, X0 + 11, 5.0, zc + 0.7, 0, { material: upMat }); bs.visible = false;
      LEVY.forEach((y) => {
        [-0.7, 0.7].forEach((dz) => block(22, 0.12, 0.1, X0 + 11, y, zc + dz, 0, { material: beamMat }));
        block(22, 0.04, 1.4, X0 + 11, y + 0.04, zc, 0, { material: deckMat, cast: false });
      });
      const rs = label(`Shelf ${row}`, 0.9, true); rs.position.set(X0 - 1.2, 5.9, zc); scene.add(rs);
      for (let f = 0; f < 3; f++) for (let n = 1; n <= 10; n++) {
        const key = `${row}-${f + 1}-${n}`;
        occ[1].push({ key, on: r1() > 0.14 && !empty1.has(key) });
        occ[2].push({ key, on: r2() > 0.22 && !empty2.has(key) });
        const body = new THREE.Mesh(boxGeo, new THREE.MeshStandardMaterial({ color: cards[(n * 3 + f + ROWZ[row]) & 3 & 3], roughness: 0.9 }));
        body.position.set(bx(n), LEVY[f] + 0.585, zc);
        body.castShadow = true; body.receiveShadow = true;
        body.userData = { kind: 'box', shelf: row, floor: f + 1, box: n, cat: cats[(n + f * 3 + zc + 20) % 4], kg: 4 + ((n * 7 + f * 5) % 19) };
        const parts = [];
        [1, -1].forEach((s) => { const t = new THREE.Mesh(faceGeo, tagMat); t.position.set(0.5 * s, 0.05, 0.556 * s); if (s < 0) t.rotation.y = Math.PI; body.add(t); parts.push(t); });
        const tp = new THREE.Mesh(tapeGeo, tapeMat); tp.rotation.x = -Math.PI / 2; tp.position.y = 0.531; body.add(tp); parts.push(tp);
        body.userData.parts = parts;
        scene.add(body); boxes.push(body); pickables.push(body);
      }
    });

    [['Truck A', -4.5], ['Truck B', 4.5]].forEach(([name, zc]) => {
      const g = new THREE.Group();
      const part = (w, h, d, x, y, z, c, o) => block(w, h, d, x, y, z, c, Object.assign({ parent: g }, o));
      part(7.2, 3.1, 2.9, -4.0, 2.1, 0, 0xf0ece4);
      part(7.22, 0.55, 2.92, -4.0, 1.2, 0, 0x3b2a20);
      part(7.22, 0.1, 2.93, -4.0, 1.55, 0, 0xe0a526);
      part(2.1, 2.3, 2.7, -8.75, 1.7, 0, 0xe7e1d6);
      part(0.06, 1.0, 2.3, -9.83, 2.15, 0, 0x9db7c7);
      part(10.8, 0.4, 2.2, -4.9, 0.75, 0, 0x2b2420);
      part(2.4, 0.1, 2.8, 0.8, 0.5, 0, 0x8c8478);
      [[-1.8, 1.3], [-1.8, -1.3], [-7.6, 1.3], [-7.6, -1.3]].forEach(([x, z]) => {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.42, 20), mat(0x1e1a17, { roughness: 0.7 }));
        w.rotation.x = Math.PI / 2; w.position.set(x, 0.55, z); w.castShadow = true; g.add(w);
      });
      g.position.z = zc; scene.add(g);
      const l = label(name, 1, true); l.position.set(-5, 4.9, zc); scene.add(l);
    });

    const pallet = (x, z, cols, layers) => {
      block(1.7, 0.14, 1.7, x, 0.07, z, 0xa88a64);
      for (let i = 0; i < cols; i++) for (let j = 0; j < layers; j++) block(0.78, 0.6, 0.78, x - 0.42 + (i % 2) * 0.84, 0.44 + j * 0.6, z - 0.42 + Math.floor(i / 2) * 0.84, cards[(i + j) & 3]);
    };
    pallet(31, -12, 4, 2); pallet(31, -9.4, 3, 3); pallet(31, 11.5, 4, 2); pallet(28.2, 12.6, 4, 1);
    const rl = label('Receiving', 0.8); rl.position.set(31, 3.0, -10.7); scene.add(rl);
    const bl = label('Break area', 0.8); bl.position.set(31.3, 2.6, -13.8); scene.add(bl);
    block(3.2, 0.5, 1.2, 31.3, 0.25, -13.4, 0x8d7a66);

    scene.add(routeGroup, workerGroup);
    built = true;
  }

  function pathInfo(pts) {
    const v = pts.map((p) => new THREE.Vector3(p[0], 0, p[1])); const len = [0];
    for (let i = 1; i < v.length; i++) len.push(len[i - 1] + v[i].distanceTo(v[i - 1]));
    return { v, len, total: len[len.length - 1] };
  }
  function along(pi, p, dir) {
    const d = pi.total * p; let i = 1;
    while (i < pi.len.length - 1 && pi.len[i] < d) i++;
    const a = pi.v[i - 1], b = pi.v[i], t = (d - pi.len[i - 1]) / ((pi.len[i] - pi.len[i - 1]) || 1);
    const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
    return { x, z, ang: Math.atan2((b.x - a.x) * dir, (b.z - a.z) * dir) };
  }
  function ribbon(pi, color) {
    const g = new THREE.Group();
    for (let i = 1; i < pi.v.length; i++) {
      const a = pi.v[i - 1], b = pi.v[i], L = a.distanceTo(b);
      const m = new THREE.Mesh(new THREE.BoxGeometry(L + 0.2, 0.05, 0.24), new THREE.MeshBasicMaterial({ color }));
      m.position.set((a.x + b.x) / 2, 0.05, (a.z + b.z) / 2); m.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x); g.add(m);
    }
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 20), new THREE.MeshBasicMaterial({ color })); s.position.copy(pi.v[0]).setY(0.06); g.add(s);
    const e = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.62), new THREE.MeshBasicMaterial({ color })); e.position.copy(pi.v[pi.v.length - 1]).setY(0.06); e.rotation.y = Math.PI / 4; g.add(e);
    return g;
  }
  function makeWorker(c) {
    const g = new THREE.Group();
    g.scale.setScalar(1.45);
    const sh = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
    const dim = c.state !== 'work';
    const vest = mat(dim ? 0x9a8f84 : c.color, { roughness: 0.7 });
    sh(new THREE.CylinderGeometry(0.21, 0.19, 0.64, 12), mat(0x2a2622), 0, 0.32, 0);
    const body = sh(new THREE.CylinderGeometry(0.27, 0.31, 0.86, 14), vest, 0, 1.0, 0);
    sh(new THREE.SphereGeometry(0.19, 14, 10), mat(c.skin || 0xc98f68), 0, 1.66, 0);
    sh(new THREE.SphereGeometry(0.215, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xf2f0ea), 0, 1.7, 0);
    const ringCol = c.state === 'work' ? c.color : c.state === 'break' ? 0xb7791f : 0x9b8f83;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 32), new THREE.MeshBasicMaterial({ color: ringCol, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; g.add(ring);
    let carry = null;
    if (c.route) { carry = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.5, 0.5), mat(0xc9a87c)); carry.position.set(0, 1.05, 0.5); carry.castShadow = true; g.add(carry); }
    const lb = label(c.name, 0.6); lb.position.set(0, 2.45, 0); g.add(lb);
    body.userData = { kind: 'worker', id: c.id }; g.children.forEach((o) => { if (o.isMesh) o.userData = { kind: 'worker', id: c.id }; });
    return { cfg: c, group: g, ring, carry, pi: c.route ? pathInfo(c.route) : null, progress: 0, meshes: g.children.filter((o) => o.isMesh) };
  }
  function loadWorkers() {
    workerGroup.clear(); routeGroup.clear(); workers.clear(); routes.clear();
    for (let i = pickables.length - 1; i >= 0; i--) if (pickables[i].userData.kind === 'worker') pickables.splice(i, 1);
    WK[wh].forEach((c) => {
      const w = makeWorker(c);
      if (c.at) w.group.position.set(c.at[0], 0, c.at[1]);
      workerGroup.add(w.group); workers.set(c.id, w); w.meshes.forEach((m) => pickables.push(m));
      if (w.pi) { const r = ribbon(w.pi, c.color); routeGroup.add(r); routes.set(c.id, r); }
    });
    syncRoutes();
  }
  function syncRoutes() { routes.forEach((r, id) => (r.visible = showAll || id === selWorker)); }

  function setBoxOcc() {
    boxes.forEach((b, i) => { b.visible = occ[wh][i].on; });
  }
  function applyFloor() {
    boxes.forEach((b) => {
      const on = floorF === 'all' || b.userData.floor === floorF;
      b.material.transparent = !on; b.material.opacity = on ? 1 : 0.14; b.material.depthWrite = on;
      b.userData.parts.forEach((p) => (p.visible = on));
    });
  }
  function setSel(b) {
    if (selBox) selBox.material.emissive.setHex(0x000000);
    selBox = b;
    if (b) { b.material.emissive.setHex(0xe0a526); b.material.emissiveIntensity = 0.55; }
  }
  function ndc(e) { const r = renderer.domElement.getBoundingClientRect(); mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); }
  function hit(e) {
    ndc(e); ray.setFromCamera(mouse, camera);
    const list = pickables.filter((o) => o.visible && !(o.userData.kind === 'box' && floorF !== 'all' && o.userData.floor !== floorF));
    const h = ray.intersectObjects(list, false)[0];
    return h ? h.object : null;
  }
  function describe(o) {
    if (o.userData.kind === 'box') return `Shelf ${o.userData.shelf}, floor ${o.userData.floor}, box ${o.userData.box} (${o.userData.cat})`;
    const w = workers.get(o.userData.id); return w ? `${w.cfg.name}, ${w.cfg.state === 'work' ? 'working' : w.cfg.state === 'break' ? 'on break' : 'free'}` : '';
  }
  function onMove(e) {
    const o = hit(e);
    renderer.domElement.style.cursor = o ? 'pointer' : 'grab';
    if (!o) { tipEl.classList.remove('show'); return; }
    const r = host.getBoundingClientRect();
    tipEl.textContent = describe(o); tipEl.style.left = e.clientX - r.left + 12 + 'px'; tipEl.style.top = e.clientY - r.top + 12 + 'px'; tipEl.classList.add('show');
  }
  function onClick(e) {
    const o = hit(e);
    if (!o) return;
    if (o.userData.kind === 'box') { setSel(o); cb.onBox && cb.onBox(Object.assign({}, o.userData, { parts: undefined })); }
    else { setSel(null); cb.onWorker && cb.onWorker(o.userData.id); }
  }

  function resize() {
    if (!host || !renderer) return;
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }

  function frame() {
    raf = requestAnimationFrame(frame);
    if (!running) return;
    const t = clock.getElapsedTime();
    workers.forEach((w) => {
      if (w.pi) {
        let p, carrying = true;
        if (w.cfg.ext) p = w.progress; else { const u = (t * w.cfg.speed + w.cfg.off) % 2; carrying = u < 1; p = carrying ? u : 2 - u; }
        const s = along(w.pi, Math.min(Math.max(p, 0), 1), carrying ? 1 : -1);
        w.group.position.set(s.x, Math.sin(t * 7 + (w.cfg.off || 0) * 9) * 0.025, s.z); w.group.rotation.y = s.ang;
        if (w.carry) w.carry.visible = carrying && !(w.cfg.ext && p >= 1);
      }
      const sel = w.cfg.id === selWorker;
      w.ring.scale.setScalar(sel ? 1 + 0.18 * Math.sin(t * 4) : 1);
    });
    controls.update();
    renderer.render(scene, camera);
  }

  function init() {
    if (renderer) return true;
    try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch (e) { return false; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.outputEncoding = THREE.sRGBEncoding;
    build();
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = Math.PI * 0.47; controls.minDistance = 10; controls.maxDistance = 90;
    controls.target.set(...HOME.target);
    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY }));
    dom.addEventListener('pointerup', (e) => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5) onClick(e); down = null; });
    dom.addEventListener('pointermove', onMove);
    dom.addEventListener('pointerleave', () => tipEl && tipEl.classList.remove('show'));
    setBoxOcc(); loadWorkers(); applyFloor();
    frame();
    return true;
  }

  return {
    attach(el, callbacks) {
      host = el; cb = callbacks || {};
      if (!init()) { host.insertAdjacentHTML('beforeend', '<div class="empty" style="margin:80px 24px">This 3D view needs WebGL, which is not available in this browser.</div>'); return false; }
      host.prepend(renderer.domElement);
      tipEl = document.createElement('div'); tipEl.className = 'tip3d'; host.append(tipEl);
      if (ro) ro.disconnect(); ro = new ResizeObserver(resize); ro.observe(host);
      resize(); running = true; return true;
    },
    detach() { running = false; if (ro) ro.disconnect(); },
    setWarehouse(n) { wh = n; selWorker = null; setSel(null); setBoxOcc(); loadWorkers(); },
    setFloor(f) { floorF = f; applyFloor(); },
    setProgress(id, p) { const w = workers.get(id); if (w) w.progress = p; },
    selectWorker(id) { selWorker = id; syncRoutes(); },
    showAllRoutes(v) { showAll = v; syncRoutes(); },
    resetView() { camera.position.set(...HOME.pos); controls.target.set(...HOME.target); },
    topView() { camera.position.set(HOME.target[0], 62, HOME.target[2] + 0.1); controls.target.set(HOME.target[0], 0, HOME.target[2]); },
    clearSelection() { setSel(null); },
  };
})();
