'use strict';

const MAP = {
  1: {
    jobs: {
      peter: { id: 'J-20481', pri: 'Urgent', from: 'Shelf A, floor 1, box 5', to: 'Truck B', dist: 183, pred: 190, actual: 178, el0: 107, worker: 'Peter Dsouza', wid: 'W1-07', color: '#2F6690', assigned: '10:38', tap: '10:40:52' },
      karthik: { id: 'J-20476', pri: 'Normal', from: 'Shelf B, floor 2, box 8', to: 'Truck A', dist: 96, pred: 258, actual: 241, el0: 60, worker: 'Karthik Raman', wid: 'W1-02', color: '#B3372E', assigned: '10:36', tap: '10:41:30' },
      lakshmi: { id: 'J-20479', pri: 'Normal', from: 'Shelf C, floor 3, box 2', to: 'Truck B', dist: 122, pred: 350, actual: 372, el0: 150, worker: 'Lakshmi Priya', wid: 'W1-09', color: '#2F7D4F', assigned: '10:35', tap: '10:39:48' },
      arun: { id: 'J-20480', pri: 'Low', from: 'Shelf A, floor 3, box 9', to: 'Truck A', dist: 171, pred: 400, actual: 431, el0: 210, worker: 'Arun Kumar', wid: 'W1-13', color: '#7A4FA0', assigned: '10:32', tap: '10:38:10' },
      divya: { id: 'J-20483', pri: 'Normal', from: 'Shelf C, floor 1, box 6', to: 'Truck B', dist: 88, pred: 220, actual: 205, el0: 30, worker: 'Divya N.', wid: 'W1-05', color: '#C0661A', assigned: '10:40', tap: '10:41:55' },
    },
    list: [['peter', 'Peter Dsouza', 'work', 42], ['karthik', 'Karthik Raman', 'work', 35], ['lakshmi', 'Lakshmi Priya', 'work', 47], ['arun', 'Arun Kumar', 'work', 78], ['divya', 'Divya N.', 'work', 39], ['imran', 'Imran Sheikh', 'free', 55], ['meenakshi', 'Meenakshi S.', 'break', 28]],
    banner: 'Arun Kumar has a drain of 78 and has done 11 hard jobs today, more than anyone else. Give him no more floor 3 jobs until his next break.',
    summary: '<b>5</b> jobs in progress · <b>1</b> worker free · <b>1</b> on break · <b>1</b> job running over its predicted time',
  },
  2: {
    jobs: {
      hari: { id: 'J-20377', pri: 'Normal', from: 'Shelf C, floor 2, box 3', to: 'Truck A', dist: 171, pred: 262, actual: 249, el0: 90, worker: 'Hari Krishnan', wid: 'W2-03', color: '#2F6690', assigned: '10:37', tap: '10:41:05' },
      nisha: { id: 'J-20379', pri: 'Urgent', from: 'Shelf B, floor 1, box 6', to: 'Truck B', dist: 74, pred: 160, actual: 151, el0: 40, worker: 'Nisha Fernandes', wid: 'W2-08', color: '#2F7D4F', assigned: '10:40', tap: '10:41:44' },
      ramesh: { id: 'J-20380', pri: 'Low', from: 'Shelf A, floor 1, box 9', to: 'Truck A', dist: 164, pred: 215, actual: 220, el0: 120, worker: 'Ramesh Pillai', wid: 'W2-11', color: '#B3372E', assigned: '10:33', tap: '10:39:20' },
    },
    list: [['hari', 'Hari Krishnan', 'work', 38], ['nisha', 'Nisha Fernandes', 'work', 44], ['ramesh', 'Ramesh Pillai', 'work', 51], ['sathish', 'Sathish Kumar', 'free', 30], ['pooja', 'Pooja Nair', 'break', 22]],
    banner: '',
    summary: '<b>3</b> jobs in progress · <b>1</b> worker free · <b>1</b> on break · <b>0</b> jobs running over',
  },
};

Views.map = {
  sel: 'peter', t: 0, timer: null, box: null,
  html() {
    return `
      <div class="page-head">
        <div><h1>Warehouse map</h1><p class="sub" id="m-sub"></p></div>
      </div>
      <div class="summary" id="m-sum"></div>
      <div class="banner" id="m-banner" hidden></div>
      <div class="map-layout">
        <div class="stage" id="stage">
          <div class="tools">
            <div class="seg" id="floorSeg" role="group" aria-label="Floor filter">
              <button data-f="all" aria-pressed="true">All floors</button><button data-f="1" aria-pressed="false">Floor 1</button><button data-f="2" aria-pressed="false">Floor 2</button><button data-f="3" aria-pressed="false">Floor 3</button>
            </div>
            <button class="btn sm" id="viewReset">Reset view</button>
            <button class="btn sm" id="viewTop">Top view</button>
            <label class="chk"><input type="checkbox" id="allRoutes"> All routes</label>
          </div>
          <div class="legend">
            <span><i style="background:#2F6690"></i>Selected route</span>
            <span><i style="background:#B3372E"></i>Other routes</span>
            <span><i style="background:#9B8F83"></i>Free</span>
            <span><i style="background:#B7791F"></i>On break</span>
            <span><i style="background:#E0A526"></i>Selected box</span>
          </div>
          <div class="note">Between NFC taps, a worker's position is an estimate based on elapsed time.</div>
        </div>
        <div class="stack">
          <div id="m-job"></div>
          <div id="m-box" hidden></div>
          <div class="panel"><div class="panel-h">Workers on the floor<span class="muted small" id="m-wcount"></span></div><div class="panel-b" style="padding:6px 14px"><ul class="wlist" id="m-wlist"></ul></div></div>
        </div>
      </div>`;
  },
  mount(root) {
    const me = this;
    this.sel = App.wh === 1 ? 'peter' : 'hari';
    this.box = null;
    const ok = Warehouse3D.attach($('#stage', root), {
      onBox: (b) => { me.box = b; me.renderBox(); },
      onWorker: (id) => { me.pick(id); },
    });
    Warehouse3D.setWarehouse(App.wh);
    Warehouse3D.setFloor('all');
    Warehouse3D.showAllRoutes(false);
    Warehouse3D.selectWorker(this.sel);
    $('#floorSeg', root).addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      $$('#floorSeg button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      Warehouse3D.setFloor(b.dataset.f === 'all' ? 'all' : +b.dataset.f);
    });
    $('#viewReset', root).onclick = () => Warehouse3D.resetView();
    $('#viewTop', root).onclick = () => Warehouse3D.topView();
    $('#allRoutes', root).onchange = (e) => Warehouse3D.showAllRoutes(e.target.checked);
    this.t = 0;
    this.fill();
    clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 250);
  },
  unmount() { clearInterval(this.timer); Warehouse3D.detach(); },
  setArg(a) { if (a === 'routes') { $('#allRoutes').checked = true; Warehouse3D.showAllRoutes(true); } },
  onWarehouse(n) {
    this.sel = n === 1 ? 'peter' : 'hari'; this.box = null; this.t = 0;
    Warehouse3D.setWarehouse(n); Warehouse3D.selectWorker(this.sel); this.fill();
  },
  pick(id) {
    if (!MAP[App.wh].jobs[id]) { toast(`${id[0].toUpperCase() + id.slice(1)} has no active job right now.`); return; }
    this.sel = id; this.box = null; Warehouse3D.clearSelection(); Warehouse3D.selectWorker(id); this.fill();
  },
  fill() {
    const d = MAP[App.wh];
    $('#m-sub').textContent = `Warehouse ${App.wh}. Drag to rotate, scroll to zoom, click a box or a worker.`;
    $('#m-sum').innerHTML = d.summary;
    const bn = $('#m-banner'); bn.hidden = !d.banner; bn.textContent = d.banner;
    $('#m-wlist').innerHTML = d.list.map(([id, name, st, dr]) => `
      <li data-id="${id}" tabindex="0"><span class="dot ${st === 'work' ? 'ok' : st === 'break' ? 'warn' : 'idle'}" style="margin:0"></span>
      <span>${name}<br><span class="small muted">${st === 'work' ? 'On job ' + d.jobs[id].id : st === 'break' ? 'On break until 10:45' : 'Free'}</span></span>${drainBar(dr)}</li>`).join('');
    $('#m-wcount').textContent = `${d.list.length} shown`;
    $$('#m-wlist li').forEach((li) => { li.onclick = () => this.pick(li.dataset.id); li.onkeydown = (e) => { if (e.key === 'Enter') this.pick(li.dataset.id); }; });
    $('#m-box').hidden = !this.box;
    this.renderJob(); if (this.box) this.renderBox();
  },
  renderJob() {
    const j = MAP[App.wh].jobs[this.sel];
    const priTag = j.pri === 'Urgent' ? tag('Urgent', 'bad') : j.pri === 'Low' ? tag('Low', 'plain') : tag('Normal', 'info');
    $('#m-job').innerHTML = `
      <div class="panel"><div class="panel-h"><span class="mono">Job ${j.id}</span><span class="row">${priTag}<span id="j-status">${tag('Ongoing', 'info')}</span></span></div>
      <div class="panel-b">
        <dl class="kv"><dt>From</dt><dd>${j.from}</dd><dt>To</dt><dd>${j.to}</dd><dt>Distance</dt><dd class="mono">${j.dist} m</dd>
        <dt>Predicted</dt><dd class="mono">${mmss(j.pred)}</dd><dt>Elapsed</dt><dd class="mono" id="j-el">0:00</dd>
        <dt>Worker</dt><dd><span class="swatch" style="background:${j.color}"></span> ${j.worker} <span class="muted small mono">${j.wid}</span></dd></dl>
        <div class="progress"><i id="j-prog" style="width:0"></i></div>
        <div class="small muted" id="j-hint">Estimated position along the route.</div>
        <ol class="steps" style="margin-top:14px">
          <li class="done">Assigned by Suresh Iyer<span class="tm">${j.assigned}</span></li>
          <li class="done">Box tag tapped<span class="tm">${j.tap}</span></li>
          <li class="now" id="j-s3">On the way to ${j.to}</li>
          <li id="j-s4" class="muted">Truck tag tap pending</li>
        </ol>
      </div></div>`;
    this.tick(true);
  },
  renderBox() {
    const b = this.box, el = $('#m-box'); if (!b) return;
    const key = `${b.shelf}-${b.floor}-${b.box}`;
    const taken = { 'A-1-5': 1, 'B-2-8': 1, 'C-3-2': 1, 'A-3-9': 1 }[key];
    el.hidden = false;
    el.innerHTML = `<div class="panel"><div class="panel-h">Selected box<button class="btn sm" id="boxClose">Close</button></div><div class="panel-b">
      <dl class="kv"><dt>Location</dt><dd>Shelf ${b.shelf}, floor ${b.floor}, box ${b.box}</dd><dt>Category</dt><dd>${b.cat}</dd><dt>Weight</dt><dd class="mono">${b.kg} kg</dd>
      <dt>NFC tag</dt><dd class="mono">NFC-${b.shelf}${b.floor}-${String(b.box).padStart(2, '0')}</dd><dt>Status</dt><dd>${taken ? tag('Picked, on the way', 'info') : tag('In stock', 'ok')}</dd></dl></div></div>`;
    $('#boxClose').onclick = () => { this.box = null; Warehouse3D.clearSelection(); el.hidden = true; };
  },
  tick(first) {
    if (!first) this.t += 0.25;
    const j = MAP[App.wh].jobs[this.sel]; if (!j || !$('#j-el')) return;
    const cycle = j.actual + 8, el = (j.el0 + this.t) % cycle, done = el >= j.actual;
    const shown = Math.min(el, j.actual);
    $('#j-el').textContent = mmss(shown);
    $('#j-prog').style.width = Math.min(100, (shown / j.actual) * 100) + '%';
    $('#j-status').innerHTML = done ? tag('Done', 'ok') : (shown > j.pred ? tag('Over predicted time', 'bad') : tag('Ongoing', 'info'));
    $('#j-hint').textContent = done ? (j.actual <= j.pred ? `Done in ${mmss(j.actual)}, ${j.pred - j.actual} s faster than predicted.` : `Done in ${mmss(j.actual)}, ${j.actual - j.pred} s slower than predicted.`) : 'Estimated position along the route.';
    $('#j-s3').className = done ? 'done' : 'now'; $('#j-s4').className = done ? 'done' : 'muted';
    $('#j-s4').textContent = done ? 'Truck tag tapped' : 'Truck tag tap pending';
    const ext = App.wh === 1 ? 'peter' : 'hari', ej = MAP[App.wh].jobs[ext];
    Warehouse3D.setProgress(ext, Math.min(1, ((ej.el0 + this.t) % (ej.actual + 8)) / ej.actual));
  },
};
