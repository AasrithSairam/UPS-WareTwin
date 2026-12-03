'use strict';
const ORDER = ['live', 'scan', 'parcels', 'whatif', 'analytics', 'guide'];

const App = {
  sim: null, view: 'live', playing: true, speed: 2, colorBy: 'status', flashId: null, lastNfc: -1e9, built: {}, roots: {},

  go(v) {
    if (!Views[v]) v = 'live';
    this.view = v;
    try { history.replaceState(null, '', '#' + v); } catch {}
    if (!this.built[v]) {
      const root = h('section', { class: 'view', id: 'view-' + v });
      document.getElementById('main').append(root);
      this.roots[v] = root;
      Views[v].build(root);
      this.built[v] = true;
    }
    for (const k of Object.keys(this.roots)) this.roots[k].hidden = k !== v;
    document.querySelectorAll('#nav button').forEach((b) => b.setAttribute('aria-selected', b.dataset.v === v));
    hideTip();
    Views[v].update(true);
    window.scrollTo(0, 0);
  },

  doScan(tag, station, ui) {
    const res = this.sim.scan(tag, station, 'NFC');
    this.flashId = tag;
    clearTimeout(this._ft);
    this._ft = setTimeout(() => (this.flashId = null), 4500);
    this.lastNfc = performance.now();
    if (this.built.scan) Views.scan.showResult(res, station);
    toast((res.ok && !res.warn ? '✓ ' : '⚠ ') + res.msg, 4200);
    if (Drawer.id) Drawer.render();
    return res;
  },

  setPlaying(p) {
    this.playing = p;
    const b = document.getElementById('playBtn');
    b.textContent = p ? '❚❚' : '▶';
    b.setAttribute('aria-label', p ? 'Pause simulation' : 'Resume simulation');
  },

  frame() {
    if (this.playing) {
      const total = this.speed * 0.1, n = Math.max(1, Math.ceil(total / 0.25)), dt = total / n;
      for (let i = 0; i < n; i++) this.sim.step(dt);
    }
    document.getElementById('clock').textContent = fmtClock(this.sim.t);
    document.getElementById('nfcBadge').className = 'badge nfc' + (performance.now() - this.lastNfc < 8000 ? ' on' : '');
    document.getElementById('nfcBadge').textContent = performance.now() - this.lastNfc < 8000 ? 'NFC scan received' : 'NFC idle';
    Views[this.view].update();
    const now = performance.now();
    if (Drawer.id && now - (this._dr || 0) > 1000) { this._dr = now; Drawer.render(); }
  },

  init() {
    this.sim = new Sim(11);
    for (let i = 0; i < 480; i++) this.sim.step(0.25);
    this.sim.params.rate = defaultParams().rate;

    const nav = document.getElementById('nav');
    ORDER.forEach((v) => nav.append(h('button', { role: 'tab', 'data-v': v, 'aria-selected': 'false', onclick: () => this.go(v) }, Views[v].title)));
    document.getElementById('playBtn').onclick = () => this.setPlaying(!this.playing);
    document.getElementById('speedSel').onchange = (e) => (this.speed = +e.target.value);
    const themeBtn = document.getElementById('themeBtn');
    let saved = null;
    try { saved = localStorage.getItem('twin-theme'); } catch {}
    const setTheme = (t) => { document.documentElement.setAttribute('data-theme', t); try { localStorage.setItem('twin-theme', t); } catch {} };
    setTheme(saved || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'));
    themeBtn.onclick = () => setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') Drawer.close(); });

    this.go(ORDER.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'live');
    setInterval(() => this.frame(), 100);
  },
};

App.init();
