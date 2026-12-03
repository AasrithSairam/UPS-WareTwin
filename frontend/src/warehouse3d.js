import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

const BAY = 2.2
const X0 = 6
const ROW_GAP = 9
const LEVEL_Y0 = 0.55
const LEVEL_GAP = 1.8
const TRUCK_GAP = 7.5
export const WORKER_COLORS = [0x2f6690, 0xb3372e, 0x2f7d4f, 0x7a4fa0, 0xc0661a, 0x1f7a7a, 0x8a6d1d, 0x6b4a3a]
const SKINS = [0xc98f68, 0xa8734f, 0x8f5d3e, 0xb98056]
const CARDS = [0xc9a87c, 0xbf9c6f, 0xd2b38c, 0xb8946a]
const DRAIN_HEX = { GREEN: 0x2f7d4f, AMBER: 0xf4c20d, RED: 0xb3372e }

export function createMap(host, callbacks = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.02
  host.prepend(renderer.domElement)

  const scene = new THREE.Scene()
  {
    const c = document.createElement('canvas'); c.width = 4; c.height = 256
    const g2 = c.getContext('2d'); const gr = g2.createLinearGradient(0, 0, 0, 256)
    gr.addColorStop(0, '#cfdce8'); gr.addColorStop(0.55, '#e8eef3'); gr.addColorStop(1, '#f4f6f8')
    g2.fillStyle = gr; g2.fillRect(0, 0, 4, 256)
    const bg = new THREE.CanvasTexture(c); bg.colorSpace = THREE.SRGBColorSpace
    scene.background = bg
    scene.fog = new THREE.Fog(0xe9eef2, 140, 380)
    const pm = new THREE.PMREMGenerator(renderer)
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environmentIntensity = 0.38
  }
  const camera = new THREE.PerspectiveCamera(36, 1, 0.5, 600)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.maxPolarAngle = Math.PI * 0.47
  controls.minDistance = 8
  controls.maxDistance = 160

  const staticGroup = new THREE.Group()
  const routeGroup = new THREE.Group()
  const workerGroup = new THREE.Group()
  scene.add(staticGroup, routeGroup, workerGroup)

  const matCache = new Map()
  const mat = (hex, o) => {
    const k = hex + JSON.stringify(o || {})
    if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.88, metalness: 0.04, ...o }))
    return matCache.get(k)
  }

  let grid = null
  let layout = { floors: [], shelves: [], boxes: [], trucks: [], workers: [] }
  let layoutKey = ''
  let jobs = []
  let jobsKey = ''
  let floorFilter = 'all'
  let showRoutes = false
  let replay = null
  let selected = null
  let running = true
  let raf = 0
  const boxMeshes = new Map()
  const workerObjs = new Map()
  const routeCache = new Map()
  const ribbons = new Map()
  const crewMap = new Map()
  const pickables = []
  const ray = new THREE.Raycaster()
  const mouse = new THREE.Vector2()
  const clock = new THREE.Clock()
  let intro = null, introDone = false
  controls.addEventListener('start', () => { intro = null })
  let down = null

  function block(parent, w, h, d, x, y, z, color, o = {}) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), o.material || mat(color))
    m.position.set(x, y, z)
    m.castShadow = o.cast !== false
    m.receiveShadow = o.recv !== false
    parent.add(m)
    return m
  }

  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r)
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath()
  }

  function label(text, scale = 1, strong = false) {
    const c = document.createElement('canvas'); c.width = 360; c.height = 84
    const g = c.getContext('2d')
    g.fillStyle = strong ? '#14202B' : 'rgba(255,255,255,0.94)'
    roundRect(g, 4, 8, 352, 68, 8); g.fill()
    g.strokeStyle = strong ? '#14202B' : '#D6DCE1'; g.lineWidth = 2; g.stroke()
    let size = 36
    do { g.font = `600 ${size}px "Manrope", Arial, sans-serif`; size -= 2 } while (g.measureText(text).width > 322 && size > 16)
    g.fillStyle = strong ? '#FFFFFF' : '#17212B'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 180, 43)
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }))
    s.scale.set(3.9 * scale, 0.91 * scale, 1)
    return s
  }

  const paint = (w, h, draw, repeat = true) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h
    draw(c.getContext('2d'), w, h)
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
    if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping }
    return t
  }
  const concreteTex = paint(256, 256, (g, w, h) => {
    g.fillStyle = '#cfd6dc'; g.fillRect(0, 0, w, h)
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${90 + Math.random() * 60},${100 + Math.random() * 60},${110 + Math.random() * 60},${0.05 + Math.random() * 0.08})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2) }
    g.strokeStyle = 'rgba(80,92,104,0.10)'; g.lineWidth = 1; g.strokeRect(0.5, 0.5, w - 1, h - 1)
  })
  const dashTex = paint(64, 8, (g, w, h) => { g.fillStyle = '#f4c20d'; g.fillRect(0, 0, w * 0.6, h) })
  const hazardTex = paint(128, 128, (g, w, h) => {
    g.fillStyle = '#f4c20d'; g.fillRect(0, 0, w, h); g.fillStyle = '#14202b'
    for (let i = -2; i < 6; i++) { g.beginPath(); g.moveTo(i * 32, h); g.lineTo(i * 32 + 16, h); g.lineTo(i * 32 + 16 + h, 0); g.lineTo(i * 32 + h, 0); g.closePath(); g.fill() }
  })
  const stickerTex = paint(64, 40, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#14202b'
    for (let x = 6; x < w - 6; x += 3 + (x % 5 === 0 ? 2 : 0)) g.fillRect(x, 8, 1.6, h - 22)
    g.fillStyle = '#8497aa'; g.fillRect(6, h - 10, w - 22, 3); g.fillRect(6, h - 5, 18, 2)
  }, false)

  function disposeGroup(group) {
    group.traverse((o) => {
      if (o.geometry) o.geometry.dispose()
      if (o.material && o.material.map) { o.material.map.dispose(); o.material.dispose() }
    })
    group.clear()
  }

  function computeGrid() {
    const floorsSorted = [...layout.floors].sort((a, b) => a.number - b.number)
    const names = [...new Set(layout.shelves.map((s) => s.name))].sort()
    const rows = Math.max(names.length, 1)
    const levels = Math.max(floorsSorted.length, 1)
    const maxBays = Math.max(10, ...layout.shelves.map((s) => s.bays || 0), ...layout.boxes.map((b) => b.bay || 0))
    const nTrucks = layout.trucks.length
    const rowZ = (name) => (names.indexOf(name) - (rows - 1) / 2) * ROW_GAP
    const truckZ = (i) => (i - (nTrucks - 1) / 2) * TRUCK_GAP
    const zHalf = Math.max(15, ((rows - 1) / 2) * ROW_GAP + 8, ((nTrucks - 1) / 2) * TRUCK_GAP + 6)
    const xEnd = X0 + maxBays * BAY + 6
    return { floorsSorted, names, rows, levels, maxBays, rowZ, truckZ, zHalf, xEnd,
      levelY: (i) => LEVEL_Y0 + i * LEVEL_GAP, height: LEVEL_Y0 + levels * LEVEL_GAP + 0.2 }
  }

  function frameCamera() {
    const cx = (grid.xEnd - 12) / 2
    const D = Math.max(grid.xEnd + 12, grid.zHalf * 2) * 0.95
    camera.position.set(cx - 0.3 * D, 0.6 * D, 0.95 * D)
    if (!introDone) {
      introDone = true
      intro = { t0: performance.now(), to: camera.position.clone(), from: new THREE.Vector3(cx + 0.55 * D, 1.5 * D, 1.5 * D) }
      camera.position.copy(intro.from)
    }
    controls.target.set(cx, 0, 0)
    controls.update()
  }

  function buildStatic() {
    disposeGroup(staticGroup)
    boxMeshes.clear()
    pickables.length = 0
    grid = computeGrid()
    const g = staticGroup
    const { zHalf, xEnd } = grid

    scene.children.filter((o) => o.isLight).forEach((l) => scene.remove(l))
    scene.add(new THREE.HemisphereLight(0xf3f7ff, 0x8e98a3, 1.6))
    const sun = new THREE.DirectionalLight(0xffedd6, 2.3)
    sun.position.set(-6, 40, 26)
    sun.target.position.set(xEnd / 2, 0, 0)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, { left: -xEnd, right: xEnd, top: zHalf + 12, bottom: -zHalf - 12, near: 1, far: 140 })
    sun.shadow.bias = -0.0004
    scene.add(sun, sun.target)
    const fill = new THREE.DirectionalLight(0xbcd4ff, 0.75); fill.position.set(xEnd + 30, 22, -zHalf - 20); scene.add(fill)
    const warm = new THREE.PointLight(0xffd9a0, 90, 70, 1.6); warm.position.set(2, 8, 0); scene.add(warm)

    block(g, 400, 0.1, 300, xEnd / 2, -0.08, 0, 0xd6dce1, { cast: false })
    concreteTex.repeat.set(Math.max(2, (xEnd - 2) / 7), Math.max(2, zHalf / 3.5))
    block(g, xEnd - 2, 0.1, zHalf * 2, 2 + (xEnd - 2) / 2, -0.04, 0, 0xcdd4da, { cast: false, material: new THREE.MeshStandardMaterial({ map: concreteTex, color: 0xffffff, roughness: 0.82, metalness: 0.05 }) })
    dashTex.repeat.set(Math.max(2, (xEnd - X0) / 2.6), 1)
    grid.names.forEach((name) => {
      const lane = new THREE.Mesh(new THREE.PlaneGeometry(xEnd - X0 - 1, 0.22), new THREE.MeshBasicMaterial({ map: dashTex, transparent: true, depthWrite: false }))
      lane.rotation.x = -Math.PI / 2; lane.position.set(X0 + (xEnd - X0 - 1) / 2, 0.025, grid.rowZ(name) + 4.5); g.add(lane)
    })
    hazardTex.repeat.set(1, Math.max(2, zHalf / 1.6))
    const hz = new THREE.Mesh(new THREE.PlaneGeometry(1.1, zHalf * 2), new THREE.MeshBasicMaterial({ map: hazardTex, transparent: true, opacity: 0.9, depthWrite: false }))
    hz.rotation.x = -Math.PI / 2; hz.position.set(3.4, 0.026, 0); g.add(hz)
    block(g, 24, 0.1, zHalf * 2, -10, -0.045, 0, 0xaab1b8, { cast: false })

    const wallC = 0xe6e9ec
    block(g, xEnd - 2 + 0.6, 7, 0.3, 2 + (xEnd - 2) / 2, 3.5, -zHalf - 0.15, wallC)
    block(g, 0.3, 7, zHalf * 2 + 0.3, xEnd + 0.15, 3.5, 0, wallC)
    block(g, xEnd - 2 + 0.6, 1.0, 0.3, 2 + (xEnd - 2) / 2, 0.5, zHalf + 0.15, wallC)
    block(g, 0.3, 1.0, zHalf * 2, 2, 0.5, 0, wallC)
    layout.trucks.forEach((t, i) => {
      const zc = grid.truckZ(i)
      block(g, 0.34, 0.5, 4.2, 2, 4.9, zc, 0xc9d0d6)
      block(g, 0.34, 4.6, 0.2, 2, 2.3, zc - 2, 0x7d8793)
      block(g, 0.34, 4.6, 0.2, 2, 2.3, zc + 2, 0x7d8793)
      block(g, 0.2, 0.22, 0.22, 1.82, 5.35, zc, 0x2fbf5f, { cast: false, material: mat(0x2fbf5f, { emissive: 0x2fbf5f, emissiveIntensity: 1.3 }) })
    })
    if (layout.trucks.length) { const sg = label('Dock doors', 0.8); sg.position.set(2, 6.4, 0); g.add(sg) }

    block(g, 7, 0.06, 4.6, xEnd - 6.2, 0.03, -zHalf + 3.2, 0xcdd6dd, { cast: false })
    block(g, 5.5, 0.5, 0.9, xEnd - 6.2, 0.25, -zHalf + 0.9, 0x6f7c8a)
    const bl = label('Break area', 0.8); bl.position.set(xEnd - 6.2, 3.0, -zHalf + 1.2); g.add(bl)

    const upGeo = new THREE.BoxGeometry(0.13, grid.height, 0.13)
    const upMat = mat(0x1f3547, { roughness: 0.6, metalness: 0.2 })
    const beamMat = mat(0xf2a900, { roughness: 0.55, metalness: 0.2 })
    const deckMat = mat(0xc9d0d6)
    const rackLen = grid.maxBays * BAY
    grid.names.forEach((name) => {
      const zc = grid.rowZ(name)
      for (let k = 0; k <= grid.maxBays; k++) {
        [-0.7, 0.7].forEach((dz) => {
          const u = new THREE.Mesh(upGeo, upMat)
          u.position.set(X0 + k * BAY, grid.height / 2, zc + dz); u.castShadow = true; g.add(u)
        })
      }
      for (let l = 0; l < grid.levels; l++) {
        const y = grid.levelY(l)
        ;[-0.7, 0.7].forEach((dz) => block(g, rackLen, 0.12, 0.1, X0 + rackLen / 2, y, zc + dz, 0, { material: beamMat }))
        block(g, rackLen, 0.04, 1.4, X0 + rackLen / 2, y + 0.04, zc, 0, { material: deckMat, cast: false })
      }
      const rs = label(`Shelf ${name}`, 0.9, true); rs.position.set(X0 - 1.2, grid.height + 0.7, zc); g.add(rs)
    })
    if (grid.names.length) {
      grid.floorsSorted.forEach((f, i) => {
        const fl = label(`Floor ${f.number}`, 0.55); fl.position.set(X0 - 1.6, grid.levelY(i) + 0.6, grid.rowZ(grid.names[0]) - 1.6); g.add(fl)
      })
    }

    const boxGeo = new RoundedBoxGeometry(1.7, 1.05, 1.1, 3, 0.07)
    const stickerGeo = new THREE.PlaneGeometry(0.62, 0.38)
    const stickerMat = new THREE.MeshStandardMaterial({ map: stickerTex, roughness: 0.6 })
    const tapeGeo = new THREE.PlaneGeometry(1.7, 0.17)
    const tapeMat = new THREE.MeshStandardMaterial({ color: 0xe4e8ec, roughness: 0.9 })
    layout.boxes.forEach((b) => {
      const shelf = layout.shelves.find((s) => s.id === b.shelfId)
      if (!shelf) return
      const level = grid.floorsSorted.findIndex((f) => f.id === shelf.floorId)
      if (level < 0) return
      const m = new THREE.Mesh(boxGeo, new THREE.MeshStandardMaterial({ color: b.heavy ? 0xa7845a : CARDS[b.id % 4], roughness: 0.9 }))
      m.position.set(X0 + (b.bay - 0.5) * BAY, grid.levelY(level) + 0.585, grid.rowZ(shelf.name))
      m.castShadow = true; m.receiveShadow = true
      const tp = new THREE.Mesh(tapeGeo, tapeMat); tp.rotation.x = -Math.PI / 2; tp.position.y = 0.531; m.add(tp)
      const st = new THREE.Mesh(stickerGeo, stickerMat); st.position.set(0.3, 0.02, 0.556); m.add(st)
      m.userData = { kind: 'box', id: b.id, label: b.label, level: grid.floorsSorted[level].number, shelf: shelf.name, bay: b.bay, heavy: b.heavy }
      g.add(m); boxMeshes.set(b.id, m); pickables.push(m)
    })

    layout.trucks.forEach((t, i) => {
      const zc = grid.truckZ(i)
      const tg = new THREE.Group()
      const part = (w, h, d, x, y, z, c, o) => block(tg, w, h, d, x, y, z, c, o)
      part(7.2, 3.1, 2.9, -4.0, 2.1, 0, 0xeef1f4)
      part(7.22, 0.55, 2.92, -4.0, 1.2, 0, 0x1f3547)
      part(7.22, 0.1, 2.93, -4.0, 1.55, 0, 0xf4c20d)
      part(2.1, 2.3, 2.7, -8.75, 1.7, 0, 0xe3e7ea)
      part(0.06, 1.0, 2.3, -9.83, 2.15, 0, 0x9db7c7)
      part(10.8, 0.4, 2.2, -4.9, 0.75, 0, 0x2b2420)
      part(2.4, 0.1, 2.8, 0.8, 0.5, 0, 0x7d8793)
      ;[[-1.8, 1.3], [-1.8, -1.3], [-7.6, 1.3], [-7.6, -1.3]].forEach(([x, z]) => {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.42, 20), mat(0x1e1a17, { roughness: 0.7 }))
        w.rotation.x = Math.PI / 2; w.position.set(x, 0.55, z); w.castShadow = true; tg.add(w)
      })
      ;[[-1.8, 1.55], [-1.8, -1.55], [-7.6, 1.55], [-7.6, -1.55]].forEach(([x, z]) => {
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 14), mat(0xc9d0d6, { metalness: 0.6, roughness: 0.3 }))
        hub.rotation.x = Math.PI / 2; hub.position.set(x, 0.55, z); tg.add(hub)
      })
      const lamp = mat(0xfff2b0, { emissive: 0xfff2b0, emissiveIntensity: 1.4 }), tail = mat(0xd22d2d, { emissive: 0xd22d2d, emissiveIntensity: 0.9 })
      ;[0.95, -0.95].forEach((z) => { part(0.1, 0.3, 0.5, -9.84, 1.25, z, 0, { material: lamp, cast: false }); part(0.1, 0.3, 0.4, -0.38, 1.45, z * 1.2, 0, { material: tail, cast: false }) })
      part(0.3, 0.35, 2.9, -9.9, 0.85, 0, 0x2b2f35)
      part(0.12, 0.7, 1.6, -9.86, 1.7, 0, 0x14202b)
      ;[1.55, -1.55].forEach((z) => { part(0.25, 0.5, 0.1, -9.2, 2.35, z, 0x14202b); part(0.06, 1.0, 1.0, -8.75, 2.15, z * 0.9, 0x9db7c7, { cast: false }) })
      for (let r = 0; r < 6; r++) part(0.08, 0.07, 2.96, -7.4 + r * 1.2, 3.68, 0, 0xc4ccd3)
      tg.position.z = zc; g.add(tg)
      const l = label(t.name, 1, true); l.position.set(-5, 4.9, zc); g.add(l)
    })

    buildWorkers()
    frameCamera()
    applyLook()
  }

  function makeWorker(w, index) {
    const color = WORKER_COLORS[index % WORKER_COLORS.length]
    const g = new THREE.Group()
    g.scale.setScalar(1.45)
    const sh = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o }
    const shirt = mat(color, { roughness: 0.7 }), pants = mat(0x2a2f38), skin = mat(SKINS[index % 4])
    const limb = (x, y, len, r, m, hand) => {
      const piv = new THREE.Group(); piv.position.set(x, y, 0)
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.88, len, 10), m); mesh.position.y = -len / 2; mesh.castShadow = true; piv.add(mesh)
      if (hand) { const h = new THREE.Mesh(new THREE.SphereGeometry(r * 1.05, 10, 8), hand); h.position.y = -len; piv.add(h) }
      g.add(piv); return piv
    }
    const legs = [limb(-0.11, 0.66, 0.66, 0.1, pants), limb(0.11, 0.66, 0.66, 0.1, pants)]
    legs.forEach((l) => { const boot = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.12, 0.3), mat(0x1b1b1d)); boot.position.set(0, -0.66, 0.05); l.add(boot) })
    sh(new THREE.CylinderGeometry(0.27, 0.31, 0.86, 14), shirt, 0, 1.0, 0)
    sh(new THREE.CylinderGeometry(0.285, 0.325, 0.52, 14), mat(0xff8a1f, { roughness: 0.6 }), 0, 1.12, 0)
    ;[0.98, 1.2].forEach((y) => sh(new THREE.CylinderGeometry(0.292, 0.318, 0.05, 14), mat(0xdfe6ec, { metalness: 0.5, roughness: 0.35 }), 0, y, 0))
    const arms = [limb(-0.36, 1.38, 0.62, 0.075, shirt, skin), limb(0.36, 1.38, 0.62, 0.075, shirt, skin)]
    sh(new THREE.SphereGeometry(0.19, 14, 10), skin, 0, 1.66, 0)
    ;[-0.07, 0.07].forEach((x) => sh(new THREE.SphereGeometry(0.025, 8, 6), mat(0x14202b), x, 1.69, 0.17))
    sh(new THREE.SphereGeometry(0.215, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xf2c40d, { roughness: 0.5 }), 0, 1.72, 0)
    sh(new THREE.CylinderGeometry(0.235, 0.235, 0.03, 16), mat(0xf2c40d, { roughness: 0.5 }), 0, 1.72, 0.04)
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 32), new THREE.MeshBasicMaterial({ color: 0x8a97a4, side: THREE.DoubleSide }))
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; g.add(ring)
    const carry = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.5, 0.5), mat(0xc9a87c))
    carry.position.set(0, 1.05, 0.5); carry.castShadow = true; carry.visible = false; g.add(carry)
    const first = w.name.split(' ')[0]
    const lb = label(first, 0.6); lb.position.set(0, 2.45, 0); g.add(lb)
    g.traverse((o) => { if (o.isMesh) { o.userData = { kind: 'worker', id: w.id }; pickables.push(o) } })
    return { group: g, ring, carry, color, legs, arms, last: null }
  }

  function buildWorkers() {
    disposeGroup(workerGroup)
    workerObjs.clear()
    for (let i = pickables.length - 1; i >= 0; i--) if (pickables[i].userData.kind === 'worker') pickables.splice(i, 1)
    layout.workers.forEach((w, i) => {
      const o = makeWorker(w, i)
      workerGroup.add(o.group)
      workerObjs.set(w.id, o)
    })
  }

  function routeFor(job) {
    if (routeCache.has(job.id)) return routeCache.get(job.id)
    const box = boxMeshes.get(job.boxId)
    const ti = layout.trucks.findIndex((t) => t.id === job.truckId)
    if (!box || ti < 0) return null
    const bx = box.position.x, bz = box.position.z
    const aisle = bz + 4.5
    const tz = grid.truckZ(ti)
    const pts = [[bx, bz + 1.6], [bx, aisle], [4, aisle], [4, tz], [-1.4, tz]]
    const v = pts.map((p) => new THREE.Vector3(p[0], 0, p[1]))
    const len = [0]
    for (let i = 1; i < v.length; i++) len.push(len[i - 1] + v[i].distanceTo(v[i - 1]))
    const info = { v, len, total: len[len.length - 1] }
    routeCache.set(job.id, info)
    return info
  }

  function along(pi, p) {
    const d = pi.total * p
    let i = 1
    while (i < pi.len.length - 1 && pi.len[i] < d) i++
    const a = pi.v[i - 1], b = pi.v[i]
    const t = (d - pi.len[i - 1]) / ((pi.len[i] - pi.len[i - 1]) || 1)
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, ang: Math.atan2(b.x - a.x, b.z - a.z) }
  }

  function ribbon(pi, color, dy = 0) {
    const g = new THREE.Group()
    for (let i = 1; i < pi.v.length; i++) {
      const a = pi.v[i - 1], b = pi.v[i], L = a.distanceTo(b)
      const m = new THREE.Mesh(new THREE.BoxGeometry(L + 0.2, 0.05, 0.24), new THREE.MeshBasicMaterial({ color }))
      m.position.set((a.x + b.x) / 2, 0.05 + dy, (a.z + b.z) / 2); m.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x); g.add(m)
    }
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 20), new THREE.MeshBasicMaterial({ color }))
    s.position.copy(pi.v[0]).setY(0.06 + dy); g.add(s)
    const e = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.62), new THREE.MeshBasicMaterial({ color }))
    e.position.copy(pi.v[pi.v.length - 1]).setY(0.06 + dy); e.rotation.y = Math.PI / 4; g.add(e)
    return g
  }

  const runningJob = (workerId) => jobs.find((j) => j.workerId === workerId && j.status === 'RUNNING')

  function rebuildRoutes() {
    if (replay) return
    disposeGroup(routeGroup)
    ribbons.clear()
    workerObjs.forEach((o, id) => {
      const job = runningJob(id)
      const pi = job && routeFor(job)
      if (pi) { const r = ribbon(pi, o.color); routeGroup.add(r); ribbons.set(id, r) }
    })
    syncRoutes()
  }

  function syncRoutes() {
    ribbons.forEach((r, id) => { r.visible = showRoutes || (selected?.type === 'worker' && selected.id === id) })
  }

  function applyLook() {
    const status = new Map()
    if (replay) replay.status.forEach((v, k) => status.set(k, v))
    else {
      jobs.forEach((j) => {
        if (j.status === 'DONE') return
        if (!status.has(j.boxId) || j.status === 'RUNNING') status.set(j.boxId, j.status)
      })
    }
    boxMeshes.forEach((m, id) => {
      const mt = m.material
      const on = floorFilter === 'all' || m.userData.level === floorFilter
      mt.transparent = !on; mt.opacity = on ? 1 : 0.14; mt.depthWrite = on
      m.children.forEach((c) => (c.visible = on))
      const st = status.get(id)
      m.visible = !(replay && (st === 'RUNNING' || st === 'DONE'))
      const sel = selected?.type === 'box' && selected.id === id
      if (sel) { mt.emissive.setHex(0xf4c20d); mt.emissiveIntensity = 0.8 }
      else if (st === 'RUNNING') { mt.emissive.setHex(0x2f6690); mt.emissiveIntensity = 0.65 }
      else if (st === 'WAITING') { mt.emissive.setHex(0xffc400); mt.emissiveIntensity = 1.0 }
      else { mt.emissive.setHex(0x000000); mt.emissiveIntensity = 0 }
    })
  }

  function ndc(e) {
    const r = renderer.domElement.getBoundingClientRect()
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
  }
  function hit(e) {
    ndc(e); ray.setFromCamera(mouse, camera)
    const list = pickables.filter((o) => !(o.userData.kind === 'box' && floorFilter !== 'all' && o.userData.level !== floorFilter))
    const h = ray.intersectObjects(list, false)[0]
    return h ? h.object : null
  }
  const onDown = (e) => { down = { x: e.clientX, y: e.clientY } }
  const onUp = (e) => {
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5) {
      const o = hit(e)
      selected = o ? { type: o.userData.kind, id: o.userData.id } : null
      applyLook(); syncRoutes()
      callbacks.onSelect && callbacks.onSelect(selected)
    }
    down = null
  }
  const onMove = (e) => {
    const o = hit(e)
    renderer.domElement.style.cursor = o ? 'pointer' : 'grab'
    if (!callbacks.onHover) return
    if (!o) return callbacks.onHover(null)
    const r = host.getBoundingClientRect()
    callbacks.onHover({ kind: o.userData.kind, id: o.userData.id, x: e.clientX - r.left + 12, y: e.clientY - r.top + 12 })
  }
  renderer.domElement.addEventListener('pointerdown', onDown)
  renderer.domElement.addEventListener('pointerup', onUp)
  renderer.domElement.addEventListener('pointermove', onMove)
  renderer.domElement.addEventListener('pointerleave', () => callbacks.onHover && callbacks.onHover(null))

  function resize() {
    const w = host.clientWidth, h = host.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  const ro = new ResizeObserver(resize)
  ro.observe(host)
  resize()

  let lastTick = performance.now()
  function tick(t) {
    const nowT = performance.now(), dt = Math.max(1, nowT - lastTick); lastTick = nowT
    workerObjs.forEach((o) => {
      const p = o.group.position
      const moved = o.last ? Math.hypot(p.x - o.last.x, p.z - o.last.z) : 0
      o.last = { x: p.x, z: p.z }
      const amp = Math.min(1, (moved / dt) * 40)
      const sw = Math.sin(t * 10) * 0.7 * amp
      o.legs[0].rotation.x = sw; o.legs[1].rotation.x = -sw
      if (o.carry.visible) { o.arms[0].rotation.x = -1.15; o.arms[1].rotation.x = -1.15 }
      else { o.arms[0].rotation.x = -sw * 0.8; o.arms[1].rotation.x = sw * 0.8 }
    })
    if (intro) {
      const k = Math.min(1, (nowT - intro.t0) / 1900), e = 1 - Math.pow(1 - k, 3)
      camera.position.lerpVectors(intro.from, intro.to, e)
      if (k >= 1) intro = null
    }
  }

  function frame() {
    raf = requestAnimationFrame(frame)
    if (!running || !grid) return
    const t = clock.getElapsedTime()
    const nowMs = Date.now()
    let idleIndex = 0, breakIndex = 0
    const onBreakNow = (id) => crewMap.get(id)?.state === 'ON_BREAK'
    const idleCount = [...workerObjs.keys()].filter((id) => !runningJob(id) && !onBreakNow(id)).length
    if (replay) {
      const rt = replay.t
      const active = (id) => (replay.byWorker.get(id) || []).find((x) => rt >= x.start && rt < x.end)
      const onBreak = (id) => (replay.breaks.get(id) || []).find((b) => rt >= b.start && rt < b.end)
      const backOf = (id) => {
        let last = null
        for (const x of replay.byWorker.get(id) || []) if (x.end <= rt && (!last || x.end > last.end)) last = x
        if (!last) return null
        const dur = last.back.total / (last.full.total / Math.max(last.end - last.start, 1))
        return rt - last.end < dur ? { e: last, p: (rt - last.end) / dur } : null
      }
      const idle = [...workerObjs.keys()].filter((id) => !active(id) && !onBreak(id) && !backOf(id))
      let bi = 0
      workerObjs.forEach((o, id) => {
        const e = active(id)
        if (e) {
          const p = Math.min(Math.max((rt - e.start) / Math.max(e.end - e.start, 1), 0), 1)
          const s = along(e.full, p)
          o.group.position.set(s.x, Math.abs(Math.sin(t * 8 + id)) * 0.06, s.z)
          o.group.rotation.y = s.ang
          o.carry.visible = p * e.full.total > e.apLen
        } else if (!onBreak(id) && backOf(id)) {
          const b = backOf(id)
          const s = along(b.e.back, b.p)
          o.group.position.set(s.x, Math.abs(Math.sin(t * 8 + id)) * 0.06, s.z)
          o.group.rotation.y = s.ang
          o.carry.visible = false
        } else if (onBreak(id)) {
          o.group.position.set(grid.xEnd - 4 - (bi % 4) * 1.5, 0, -grid.zHalf + 2.6 + Math.floor(bi / 4) * 1.5)
          o.group.rotation.y = Math.PI
          o.carry.visible = false
          bi++
        } else {
          const z = (idle.indexOf(id) - (idle.length - 1) / 2) * 1.5
          o.group.position.set(4.4, 0, z)
          o.group.rotation.y = Math.PI / 2
          o.carry.visible = false
        }
        o.ring.material.color.setHex(onBreak(id) && !e ? 0x7a8fa6 : o.color)
        o.ring.scale.setScalar(e ? 1.12 : 1)
      })
      tick(t)
      controls.update()
      renderer.render(scene, camera)
      return
    }
    workerObjs.forEach((o, id) => {
      const job = runningJob(id)
      const pi = job && routeFor(job)
      const c = crewMap.get(id)
      const ringHex = !c ? 0x8a97a4 : c.state === 'ON_BREAK' ? 0x7a8fa6 : DRAIN_HEX[c.drainLevel]
      if (!pi && onBreakNow(id)) {
        o.group.position.set(grid.xEnd - 4 - (breakIndex % 4) * 1.5, 0, -grid.zHalf + 2.6 + Math.floor(breakIndex / 4) * 1.5)
        o.group.rotation.y = Math.PI
        o.carry.visible = false
        o.ring.material.color.setHex(ringHex)
        breakIndex++
      } else if (pi) {
        const elapsed = (nowMs - new Date(job.startedAt).getTime()) / 1000
        const p = Math.min(Math.max(elapsed / Math.max(job.expectedSeconds, 1), 0), 0.97)
        const s = along(pi, p)
        o.group.position.set(s.x, Math.sin(t * 7 + id) * 0.025, s.z)
        o.group.rotation.y = s.ang
        o.carry.visible = true
        o.ring.material.color.setHex(c ? ringHex : o.color)
      } else {
        const z = (idleIndex - (idleCount - 1) / 2) * 1.5
        o.group.position.set(4.4, 0, z)
        o.group.rotation.y = Math.PI / 2
        o.carry.visible = false
        o.ring.material.color.setHex(ringHex)
        idleIndex++
      }
      const sel = selected?.type === 'worker' && selected.id === id
      o.ring.scale.setScalar(sel ? 1 + 0.18 * Math.sin(t * 4) : 1)
    })
    tick(t)
    controls.update()
    renderer.render(scene, camera)
  }
  frame()

  return {
    setData(newLayout, newJobs) {
      const key = JSON.stringify([newLayout.floors, newLayout.shelves, newLayout.boxes, newLayout.trucks, newLayout.workers.map((w) => [w.id, w.name])])
      if (key !== layoutKey) {
        layoutKey = key
        layout = newLayout
        routeCache.clear()
        jobs = newJobs
        jobsKey = ''
        buildStatic()
      }
      const jk = JSON.stringify(newJobs.map((j) => [j.id, j.status, j.workerId]))
      jobs = newJobs
      if (jk !== jobsKey) { jobsKey = jk; rebuildRoutes() }
      applyLook()
    },
    setReplay(timeline, breakList = []) {
      disposeGroup(routeGroup)
      ribbons.clear()
      if (!timeline) {
        replay = null
        boxMeshes.forEach((m) => { m.visible = true })
        rebuildRoutes(); applyLook()
        return
      }
      const entries = []
      const order = [...workerObjs.keys()]
      timeline.forEach((e, i) => {
        const pi = routeFor({ id: 'rp' + e.boxId + '-' + e.truckId, boxId: e.boxId, truckId: e.truckId })
        const o = workerObjs.get(e.workerId)
        if (!pi || !o) return
        const rb = ribbon(pi, o.color, 0.012 * (order.indexOf(e.workerId) + 1))
        rb.visible = false
        routeGroup.add(rb)
        const aisle = pi.v[1]
        const fv = [new THREE.Vector3(4.4, 0, 0), new THREE.Vector3(4, 0, aisle.z), aisle, pi.v[0], ...pi.v.slice(1)]
        const fl = [0]
        for (let k = 1; k < fv.length; k++) fl.push(fl[k - 1] + fv[k].distanceTo(fv[k - 1]))
        const bv = [pi.v[pi.v.length - 1], pi.v[pi.v.length - 2], new THREE.Vector3(4.4, 0, 0)]
        const bl = [0, bv[1].distanceTo(bv[0]), bv[1].distanceTo(bv[0]) + bv[2].distanceTo(bv[1])]
        entries.push({ ...e, back: { v: bv, len: bl, total: bl[2] }, pi, rb, full: { v: fv, len: fl, total: fl[fl.length - 1] }, apLen: fl[3] })
      })
      const byWorker = new Map()
      entries.forEach((e) => { if (!byWorker.has(e.workerId)) byWorker.set(e.workerId, []); byWorker.get(e.workerId).push(e) })
      const breaks = new Map()
      breakList.forEach((b) => { if (!breaks.has(b.workerId)) breaks.set(b.workerId, []); breaks.get(b.workerId).push(b) })
      replay = { entries, byWorker, breaks, status: new Map(), key: '', t: 0 }
      this.setReplayTime(timeline.reduce((m, e) => Math.min(m, e.arrive), Infinity) || 0)
    },
    setReplayTime(t) {
      if (!replay) return
      replay.t = t
      const st = new Map()
      let key = ''
      replay.entries.forEach((e) => {
        const shown = t >= e.start
        if (e.rb.visible !== shown) e.rb.visible = shown
        const s = t < e.arrive ? '' : t < e.start ? 'WAITING' : t < e.end ? 'RUNNING' : 'DONE'
        if (s) { st.set(e.boxId, s); key += e.boxId + s }
      })
      if (key !== replay.key) { replay.key = key; replay.status = st; applyLook() }
    },
    setCrew(list) { crewMap.clear(); list.forEach((m) => crewMap.set(m.workerId, m)) },
    setFloor(f) { floorFilter = f; applyLook() },
    setRoutes(v) { showRoutes = v; syncRoutes() },
    select(sel) { selected = sel; applyLook(); syncRoutes() },
    resetView() { if (grid) frameCamera() },
    topView() {
      if (!grid) return
      const cx = (grid.xEnd - 12) / 2
      camera.position.set(cx, Math.max(grid.xEnd + 12, grid.zHalf * 2) * 1.5, 0.1)
      controls.target.set(cx, 0, 0)
    },
    dispose() {
      running = false
      cancelAnimationFrame(raf)
      ro.disconnect()
      renderer.domElement.removeEventListener('pointerdown', onDown)
      renderer.domElement.removeEventListener('pointerup', onUp)
      renderer.domElement.removeEventListener('pointermove', onMove)
      disposeGroup(staticGroup); disposeGroup(routeGroup); disposeGroup(workerGroup)
      controls.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
