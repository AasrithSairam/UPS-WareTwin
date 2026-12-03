'use strict';
const Views = {};
const pct = (x) => Math.round(x * 100) + '%';
const head = (t, p, extra) => h('div', { class: 'view-head' }, h('div', null, h('h2', null, t), h('p', null, p)), extra);

Views.live = {
  title: 'Live Twin', filter: 'all', feedSeq: -1,
  build(root) {
    const me = this;
    me.kpi = {};
    const defs = [['wip', 'Parcels in facility'], ['thr', 'Throughput / hour'], ['avg', 'Avg door-to-door'], ['ot', 'On-time loading (2 h)'], ['risk', 'At risk of missing truck'], ['alerts', 'Active alerts']];
    const kpis = h('div', { class: 'grid kpis' }, defs.map(([k, l]) => {
      const v = h('div', { class: 'v' }), s = h('div', { class: 's' }), c = h('div', { class: 'card kpi' }, h('div', { class: 'l' }, l), v, s);
      me.kpi[k] = { c, v, s }; return c;
    }));
    me.chips = h('span', { class: 'bar', style: 'margin:0' });
    const seg = (items, get, set) => {
      const el = h('div', { class: 'seg', role: 'group' });
      const draw = () => el.replaceChildren(...items.map(([v, l]) => h('button', { 'aria-pressed': get() === v, onclick: () => { set(v); draw(); } }, l)));
      draw(); return el;
    };
    const controls = h('div', { class: 'bar' },
      h('span', { class: 'muted' }, 'Inject a disruption:'),
      h('button', { class: 'btn sm', onclick: () => { App.sim.params.surge = 1.6; toast('Demand surge: arrivals +60%'); } }, '⚡ Demand surge'),
      h('button', { class: 'btn sm', onclick: () => { App.sim.params.outage.sort = 2; toast('Two sorters have gone offline'); } }, '🛠 Sorter outage'),
      h('button', { class: 'btn sm', onclick: () => { App.sim.params.surge = 1; App.sim.params.outage.sort = 0; toast('Back to normal operations'); } }, '↺ Clear'),
      me.chips, h('span', { class: 'sep' }),
      h('span', { class: 'muted' }, 'Colour parcels by'),
      seg([['status', 'Status'], ['risk', 'Miss risk'], ['pri', 'Priority']], () => App.colorBy, (v) => (App.colorBy = v)));
    me.planWrap = h('div', { class: 'card plan-wrap' });
    me.plan = createPlan(me.planWrap);
    me.planWrap.append(h('div', { class: 'legend' },
      h('span', null, h('i', { style: 'background:#8d8174' }), 'Queued'), h('span', null, h('i', { style: 'background:var(--accent)' }), 'Being processed'),
      h('span', null, h('i', { style: 'background:var(--bad)' }), 'Blocked'), h('span', null, h('i', { style: 'border:2px solid var(--text)' }), 'Ring = Express'),
      h('span', null, 'Click any dot to open the parcel')));
    me.alertsEl = h('div', { class: 'alerts' });
    me.feedEl = h('ul', { class: 'feed' });
    me.truckEl = h('div', { class: 'card truck-card' });
    const side = h('div', { class: 'side' }, me.truckEl,
      h('div', { class: 'card' }, h('h3', null, 'Alerts'), me.alertsEl),
      h('div', { class: 'card' }, h('h3', null, 'Event stream', seg([['all', 'All'], ['nfc', 'NFC'], ['alert', 'Alerts']], () => me.filter, (v) => { me.filter = v; me.feedSeq = -1; me.update(); })), me.feedEl));
    root.append(head('Live Twin', 'The floor plan mirrors the physical hub. Every dot is a tagged parcel; zones change colour as queues build.'),
      kpis, controls, h('div', { class: 'grid live' }, me.planWrap, side));
  },
  update() {
    const sim = App.sim, k = sim.kpis(), preds = sim.predAll(), K = this.kpi;
    const set = (key, v, s, cls) => { K[key].v.textContent = v; K[key].s.textContent = s; K[key].c.className = 'card kpi ' + (cls || ''); };
    set('wip', k.wip, `${k.yard} more waiting in yard`);
    set('thr', k.thr, 'parcels dispatched, last 60 min');
    set('avg', fmtDur(k.avg), 'yard to truck');
    set('ot', pct(k.ot), 'loaded before departure', k.ot < 0.8 ? 'bad' : k.ot < 0.95 ? 'warn' : 'ok');
    set('risk', k.risk, 'predicted miss risk above 60%', k.risk > 5 ? 'bad' : k.risk > 0 ? 'warn' : 'ok');
    set('alerts', k.alerts, k.bn ? `busiest: ${k.bn.short} (${pct(k.bo)})` : '', k.alerts > 3 ? 'bad' : k.alerts ? 'warn' : 'ok');
    this.chips.replaceChildren(...[sim.params.surge > 1 && 'Surge active', sim.params.outage.sort > 0 && 'Sorter outage active'].filter(Boolean).map((t) => h('span', { class: 'badge chip-warn' }, t)));
    this.plan.update(sim, preds, App.colorBy, App.flashId);
    const al = Object.entries(sim.alerts).sort((a, b) => (b[1].sev === 'crit') - (a[1].sev === 'crit') || a[1].since - b[1].since);
    const ak = al.map(([k, a]) => k + a.detail).join('|');
    if (ak !== this._ak) {
      this._ak = ak;
      this.alertsEl.replaceChildren(...(al.length ? al.map(([, a]) => h('div', { class: 'alert ' + a.sev }, h('b', null, a.title), h('span', null, a.detail))) : [h('div', { class: 'empty' }, 'All clear. Try injecting a disruption.')]));
    }
    const seq = sim.evSeq + ':' + this.filter;
    if (seq !== this.feedSeq) {
      this.feedSeq = seq;
      const f = this.filter, ev = sim.events.filter((e) => f === 'all' || (f === 'nfc' && e.src === 'NFC') || (f === 'alert' && (e.kind === 'alert' || e.kind === 'anomaly' || e.kind === 'late'))).slice(-40).reverse();
      this.feedEl.replaceChildren(...(ev.length ? ev.map((e) => h('li', { class: `${e.src === 'NFC' ? 'nfc' : ''} ${e.kind}` }, h('span', { class: 'tm' }, fmtClock(e.t)), h('span', { class: 'msg' }, e.msg), srcTag(e.src))) : [h('li', null, h('span'), h('span', { class: 'muted' }, 'Nothing here yet'))]));
    }
    const T = sim.nextTruck(), mine = sim.parcels.filter((p) => p.cutoff === T), risky = mine.filter((p) => (preds.get(p.id) || { risk: 0 }).risk > 0.6).length;
    const safe = mine.length - risky;
    this.truckEl.replaceChildren(h('h3', null, 'Next truck departure'),
      h('div', { class: 'row' }, h('span', { class: 'big' }, fmtClock(T)), h('span', { class: 'muted' }, `departs in ${fmtDur(T - sim.t)}`)),
      h('div', { class: 'meter' }, h('i', { style: `width:${mine.length ? (safe / mine.length) * 100 : 100}%;background:var(--ok)` }), h('i', { style: `width:${mine.length ? (risky / mine.length) * 100 : 0}%;background:var(--bad)` })),
      h('div', { class: 'muted' }, `${mine.length} parcels committed · ${safe} on track · `, h('b', { style: risky ? 'color:var(--bad)' : '' }, risky + ' at risk')));
  },
};
Views.scan = {
  title: 'Scan Station', station: 'dock_in', recent: [], newN: 101, selKey: '',
  build(root) {
    const me = this;
    me.chipsEl = h('div', { class: 'chips' });
    me.core = h('div', { class: 'core' }, h('b', null, 'Hold phone near a tag'), 'or press “Simulate tap” below');
    me.zone = h('div', { class: 'nfc-zone' }, h('i', { class: 'ring' }), h('i', { class: 'ring' }), h('i', { class: 'ring' }), me.core);
    me.sel = h('select', { id: 'tagSel', 'aria-label': 'Tag to tap' });
    me.recentEl = h('ul', { class: 'recent' });
    me.realBtn = h('button', { class: 'btn', onclick: () => me.realScan() }, '📡 Scan with this phone’s NFC');
    const phone = h('div', { class: 'phone' },
      h('div', { class: 'phone-status' }, h('span', null, 'Hub scanner'), h('span', null, 'NFC ◉ ready')),
      h('div', { class: 'phone-app' },
        h('h3', null, 'Scan Station'),
        h('label', null, 'I am standing at (tap a station tag to switch)', me.chipsEl),
        me.zone,
        h('label', null, 'Tag to tap (simulation)', me.sel),
        h('button', { class: 'btn primary', onclick: () => me.tap() }, 'Simulate tap'),
        h('button', { class: 'btn', onclick: () => me.tapNext() }, 'Tap next parcel ready for this station'),
        me.realBtn,
        h('div', { class: 'muted', style: 'font-size:12px' }, 'Try an error:'),
        h('div', { class: 'chips' },
          h('button', { class: 'chip', onclick: () => me.errSkip() }, 'Skip a station'),
          h('button', { class: 'chip', onclick: () => me.errBack() }, 'Wrong direction'),
          h('button', { class: 'chip', onclick: () => App.doScan('X-9999', me.station, true) }, 'Unknown tag')),
        h('div', { class: 'muted', style: 'font-size:12px' }, 'Recent scans'), me.recentEl));
    me.stepEls = ['Tag read', 'Event posted', 'Twin updated', 'Dashboard refreshed'].map((t, i) => h('div', { class: 'step' }, h('b', null, `${i + 1}`), t));
    me.json = h('pre', { class: 'code' }, 'Waiting for a scan…');
    me.planWrap = h('div', { class: 'card plan-wrap' });
    me.plan = createPlan(me.planWrap);
    me.feedEl = h('ul', { class: 'feed' });
    me.writeIn = h('input', { type: 'text', placeholder: 'e.g. P-2001', 'aria-label': 'Tag id to write' });
    const right = h('div', { class: 'side', style: 'min-width:0' },
      h('div', { class: 'card' }, h('h3', null, 'What happens when you tap'), h('div', { class: 'steps' }, me.stepEls), h('div', { style: 'height:10px' }), me.json),
      me.planWrap,
      h('div', { class: 'grid two' },
        h('div', { class: 'card' }, h('h3', null, 'NFC events only'), me.feedEl),
        h('div', { class: 'card' }, h('h3', null, 'Preparing real tags'),
          h('ul', { class: 'clean muted' },
            h('li', null, 'Use NTAG215 stickers (about ₹15 each).'),
            h('li', null, 'Station tags (Inbound, Receiving, Sorting, Staging, Outbound): tap one to set where you stand.'),
            h('li', null, 'Parcel tags carry a short id such as P-2001.'),
            h('li', null, 'Web NFC works on Android Chrome over HTTPS only (not iPhone).')),
          h('div', { class: 'bar', style: 'margin:10px 0 0' }, me.writeIn, h('button', { class: 'btn sm', onclick: () => me.writeTag() }, 'Write tag')))));
    root.append(head('Scan Station', 'This is the phone app a floor worker would use. Pick where you stand, tap a parcel tag, and watch the twin react on the right.'),
      h('div', { class: 'grid scan' }, phone, right));
    me.drawChips();
  },
  drawChips() {
    this.chipsEl.replaceChildren(...ZONES.map((z) => h('button', { class: 'chip', 'aria-pressed': this.station === z.id, onclick: () => { this.station = z.id; this.selKey = ''; this.drawChips(); this.fillSel(true); } }, z.short)));
  },
  fillSel(force) {
    const sim = App.sim, list = [...sim.parcels].sort((a, b) => ZIDX[b.zone] - ZIDX[a.zone] || a.since - b.since).slice(0, 60);
    const key = list.map((p) => p.id + p.zone).join();
    if (!force && (key === this.selKey || document.activeElement === this.sel)) return;
    this.selKey = key;
    const cur = this.sel.value;
    this.sel.replaceChildren(h('option', { value: '__new__' }, '★ New sticker (unregistered)'), ...list.map((p) => h('option', { value: p.id }, `${p.id} · ${ZBY[p.zone].short} · ${p.pri === 'EXP' ? 'Express' : 'Std'}`)));
    if ([...this.sel.options].some((o) => o.value === cur)) this.sel.value = cur;
  },
  tap() {
    let tag = this.sel.value;
    if (tag === '__new__') tag = 'T-' + this.newN++;
    App.doScan(tag, this.station, true);
  },
  pickReady(zi) {
    const l = App.sim.parcels.filter((p) => ZIDX[p.zone] === zi);
    return l.find((p) => p.st === 'done') || l.sort((a, b) => a.since - b.since)[0];
  },
  tapNext() {
    const si = ZIDX[this.station];
    if (si === 0) { App.doScan('T-' + this.newN++, this.station, true); return; }
    const p = this.pickReady(si - 1);
    if (!p) return toast('No parcel is waiting at the previous station right now.');
    this.sel.value = p.id; App.doScan(p.id, this.station, true);
  },
  errSkip() {
    const l = App.sim.parcels.filter((p) => ZIDX[p.zone] <= 2);
    const p = l[Math.floor(Math.random() * l.length)];
    if (!p) return;
    App.doScan(p.id, ZONES[ZIDX[p.zone] + 2].id, true);
  },
  errBack() {
    const l = App.sim.parcels.filter((p) => ZIDX[p.zone] >= 2 && ZIDX[p.zone] <= 3);
    const p = l[Math.floor(Math.random() * l.length)];
    if (!p) return;
    App.doScan(p.id, ZONES[ZIDX[p.zone] - 1].id, true);
  },
  showResult(res, station) {
    const cls = !res.ok ? 'bad' : res.warn ? 'warn' : 'ok';
    this.zone.className = 'nfc-zone ' + cls;
    const title = { registered: 'Parcel registered', moved: 'Location updated', confirm: 'Location confirmed', skipped: 'Missed scan detected', backwards: 'Possible mis-sort', unknown: 'Unknown tag' }[res.kind];
    this.core.replaceChildren(h('b', null, (res.ok && !res.warn ? '✓ ' : '⚠ ') + title), res.msg);
    this.recent.unshift({ t: App.sim.t, tag: res.tag, st: station, cls });
    this.recent = this.recent.slice(0, 8);
    this.recentEl.replaceChildren(...this.recent.map((r) => h('li', null, h('span', { class: 'mono' }, r.tag), h('span', { class: 'muted' }, `${ZBY[r.st].short} · ${fmtClock(r.t)}`))));
    this.json.textContent = `POST /api/events\n${JSON.stringify({ tag: res.tag, station, reader: 'phone-nfc-01', source: 'NFC', ts: new Date().toISOString() }, null, 2)}\n\n→ 200 ${JSON.stringify({ status: res.kind, from: res.from || null, to: res.to || null }, null, 0)}`;
    this.stepEls.forEach((s) => s.classList.remove('on'));
    this.stepEls.forEach((s, i) => setTimeout(() => s.classList.add('on'), i * 280));
    clearTimeout(this._idle);
    this._idle = setTimeout(() => { this.zone.className = 'nfc-zone'; this.core.replaceChildren(h('b', null, 'Hold phone near a tag'), 'or press “Simulate tap” below'); }, 7000);
    this.fillSel(true);
  },
  async realScan() {
    if (!('NDEFReader' in window)) return toast('Web NFC is not available here (needs Android Chrome over HTTPS). Use “Simulate tap”.', 4500);
    try {
      const r = new NDEFReader(); await r.scan();
      toast('Ready. Hold the phone close to a tag.');
      r.onreading = (e) => {
        let id = '';
        for (const rec of e.message.records) {
          const txt = new TextDecoder(rec.encoding || 'utf-8').decode(rec.data);
          try { id = new URL(txt).searchParams.get('tag') || ''; } catch { id = txt.trim(); }
          if (id) break;
        }
        id = id || e.serialNumber;
        const st = ZONES.find((z) => id.toLowerCase() === 'station:' + z.id);
        if (st) { this.station = st.id; this.drawChips(); toast('Station set to ' + st.name); } else App.doScan(id, this.station, true);
      };
    } catch (err) { toast('NFC error: ' + err.message, 4500); }
  },
  async writeTag() {
    const v = this.writeIn.value.trim();
    if (!v) return toast('Type a tag id first.');
    if (!('NDEFReader' in window)) return toast('Tag writing needs Web NFC (Android Chrome, HTTPS).', 4500);
    try { await new NDEFReader().write({ records: [{ recordType: 'text', data: v }] }); toast('Written. Tag now holds ' + v); } catch (err) { toast('Write failed: ' + err.message, 4500); }
  },
  update() {
    const sim = App.sim;
    this.fillSel(false);
    this.plan.update(sim, sim.predAll(), App.colorBy, App.flashId);
    if (this.feedSeq !== sim.evSeq) {
      this.feedSeq = sim.evSeq;
      const ev = sim.events.filter((e) => e.src === 'NFC').slice(-20).reverse();
      this.feedEl.replaceChildren(...(ev.length ? ev.map((e) => h('li', { class: `nfc ${e.kind}` }, h('span', { class: 'tm' }, fmtClock(e.t)), h('span', { class: 'msg' }, e.msg), srcTag(e.src))) : [h('li', null, h('span'), h('span', { class: 'muted' }, 'No NFC scans yet'))]));
    }
  },
};
Views.parcels = {
  title: 'Parcels & Risk', filter: 'all', q: '', last: 0,
  build(root) {
    const me = this;
    me.body = h('tbody');
    me.count = h('span', { class: 'muted' });
    const seg = h('div', { class: 'seg' });
    const draw = () => seg.replaceChildren(...[['all', 'All'], ['risk', 'At risk'], ['exp', 'Express'], ['blocked', 'Blocked']].map(([v, l]) => h('button', { 'aria-pressed': me.filter === v, onclick: () => { me.filter = v; draw(); me.update(true); } }, l)));
    draw();
    const search = h('input', { type: 'search', placeholder: 'Search tag, e.g. P-1042', 'aria-label': 'Search parcels', oninput: (e) => { me.q = e.target.value.trim().toLowerCase(); me.update(true); } });
    root.append(head('Parcels & Risk', 'Every tracked parcel with a predicted dispatch time and the probability it misses its truck. Click a row for its full scan history.'),
      h('div', { class: 'bar' }, seg, search, h('span', { class: 'sep' }), me.count),
      h('div', { class: 'tbl-wrap' }, h('table', null, h('thead', null, h('tr', null, ['Tag', 'Priority', 'Zone', 'Status', 'In zone', 'Truck', 'Predicted dispatch', 'Miss risk'].map((c) => h('th', null, c)))), me.body)),
      h('p', { class: 'muted' }, 'Prediction in this prototype is a queue-based heuristic: remaining processing time plus expected waiting in every zone ahead. The real build would train a gradient-boosting model on historical scan data and compare it against this baseline.'));
  },
  update(force) {
    const now = performance.now();
    if (!force && now - this.last < 900) return;
    this.last = now;
    const sim = App.sim, preds = sim.predAll();
    let rows = sim.parcels.map((p) => ({ p, r: preds.get(p.id) }));
    if (this.filter === 'risk') rows = rows.filter((x) => x.r.risk > 0.3);
    if (this.filter === 'exp') rows = rows.filter((x) => x.p.pri === 'EXP');
    if (this.filter === 'blocked') rows = rows.filter((x) => x.p.st === 'done');
    if (this.q) rows = rows.filter((x) => x.p.id.toLowerCase().includes(this.q));
    rows.sort((a, b) => b.r.risk - a.r.risk);
    this.count.textContent = `${rows.length} parcel(s)`;
    this.body.replaceChildren(...rows.slice(0, 150).map(({ p, r }) => {
      const ri = riskInfo(r.risk);
      return h('tr', { onclick: () => Drawer.open(p.id) },
        h('td', { class: 'mono' }, p.id), h('td', null, p.pri === 'EXP' ? h('span', { class: 'tag exp' }, 'EXPRESS') : 'Standard'), h('td', null, ZBY[p.zone].name), h('td', null, stLabel(p.st).replace(' (waiting to move on)', '')),
        h('td', null, fmtDur(sim.t - p.since)), h('td', { class: 'mono' }, fmtClock(p.cutoff)), h('td', { class: 'mono' }, fmtClock(r.eta)),
        h('td', null, h('span', { class: 'rbar' }, h('i', { style: `width:${Math.round(r.risk * 100)}%;background:${riskColor(r.risk)}` })), h('span', { class: 'pill ' + ri.pill }, Math.round(r.risk * 100) + '%')));
    }));
  },
};
Views.whatif = {
  title: 'What-if', vals: null, timer: null,
  build(root) {
    const me = this;
    me.vals = me.live();
    me.sliders = {};
    const defs = [['vol', 'Inbound volume vs now', 0.5, 2, 0.1, (v) => '×' + v.toFixed(1)], ['dock_in', 'Inbound dock bays', 1, 6, 1], ['recv', 'Receiving staff', 1, 6, 1], ['sort', 'Sorters on shift', 1, 8, 1], ['dock_out', 'Outbound dock bays', 1, 6, 1]];
    const ctl = h('div', { class: 'card' }, h('h3', null, 'Levers', h('small', null, 'forks the live state, runs 4 h ahead')),
      h('div', { class: 'presets' },
        h('button', { class: 'btn sm', onclick: () => me.preset({ vol: 1.4 }) }, 'Peak season +40%'),
        h('button', { class: 'btn sm', onclick: () => me.preset({ sort: me.vals.sort - 1 }) }, 'One sorter absent'),
        h('button', { class: 'btn sm', onclick: () => me.preset({ sort: me.vals.sort + 2 }) }, 'Add 2 sorters'),
        h('button', { class: 'btn sm', onclick: () => me.preset(me.live()) }, 'Match live state')),
      defs.map(([k, l, mn, mx, st, f]) => {
        const out = h('output'), inp = h('input', { type: 'range', min: mn, max: mx, step: st, 'aria-label': l, oninput: (e) => { me.vals[k] = +e.target.value; out.textContent = (f || ((v) => v))(me.vals[k]); me.queue(); } });
        me.sliders[k] = { inp, out, f: f || ((v) => v) };
        return h('div', { class: 'slider' }, h('div', { class: 'top2' }, h('label', null, l), out), inp);
      }),
      h('button', { class: 'btn', onclick: () => me.run() }, '↻ Re-run from current live state'));
    me.out = h('div', { class: 'side' });
    root.append(head('What-if Simulator', 'Move the levers and the twin fast-forwards a copy of the hub four hours ahead. Both runs use the same random arrivals, so differences come from your changes only.'),
      h('div', { class: 'grid whatif' }, ctl, me.out));
    me.sync(); me.run();
  },
  live() { const s = App.sim; return { vol: 1, dock_in: s.srv('dock_in'), recv: s.srv('recv'), sort: s.srv('sort'), dock_out: s.srv('dock_out') }; },
  preset(v) { this.vals = { ...this.vals, ...v }; this.sync(); this.run(); },
  sync() { for (const [k, s] of Object.entries(this.sliders)) { s.inp.value = this.vals[k]; s.out.textContent = s.f(+this.vals[k]); } },
  queue() { clearTimeout(this.timer); this.timer = setTimeout(() => this.run(), 120); },
  run() {
    const v = this.vals, base = App.sim;
    const A = runScenario(base, {}), B = runScenario(base, { vol: v.vol, servers: { dock_in: v.dock_in, recv: v.recv, sort: v.sort, dock_out: v.dock_out } });
    const card = (label, a, b, fmt, lowerBetter) => {
      const d = b - a, good = lowerBetter ? d < 0 : d > 0, flat = Math.abs(d) < 1e-9 || Math.abs(d) < (Math.abs(a) * 0.01);
      return h('div', { class: 'card' }, h('div', { class: 'muted' }, label), h('div', { class: 'v' }, fmt(b)), h('div', { class: 'muted' }, 'now: ' + fmt(a)),
        h('div', { class: 'delta ' + (flat ? 'flat' : good ? 'good' : 'badd') }, flat ? 'no change' : (d > 0 ? '▲ ' : '▼ ') + fmt(Math.abs(d))));
    };
    const chartEl = h('div');
    lineChart(chartEl, { series: [{ name: 'Current set-up', color: 'var(--muted)', dash: true, data: A.series }, { name: 'Your scenario', color: 'var(--accent)', data: B.series }], xmin: 0, xmax: 240, xfmt: (x) => fmtClock(base.t + x), h: 230 });
    let txt;
    const dOT = B.onTime - A.onTime;
    if (dOT > 0.02) txt = `This plan lifts on-time loading from ${pct(A.onTime)} to ${pct(B.onTime)} and avoids ${Math.max(0, A.late - B.late)} late parcels over the next 4 hours.`;
    else if (dOT < -0.02) txt = `This plan is worse: on-time loading drops from ${pct(A.onTime)} to ${pct(B.onTime)} (${B.late - A.late} more late parcels).`;
    else txt = 'No meaningful change in on-time loading.';
    txt += ` Bottleneck would be ${B.bottleneck.name} at ${pct(B.util)} of capacity` + (B.util > 1 ? ': load above 100% means its queue keeps growing.' : B.util > 0.9 ? ': little headroom for surprises.' : ': healthy headroom.');
    this.out.replaceChildren(
      h('div', { class: 'grid cmp' }, card('On-time loading', A.onTime, B.onTime, pct, false), card('Late parcels', A.late, B.late, (x) => Math.round(x), true), card('Peak queue', A.peak, B.peak, (x) => Math.round(x), true), card('Avg door-to-door', A.avg, B.avg, fmtDur, true)),
      h('div', { class: 'card' }, h('h3', null, 'Parcels waiting over the next 4 hours'), chartEl),
      h('div', { class: 'reco' }, h('b', null, 'Recommendation. '), txt),
      h('p', { class: 'muted' }, 'In the real build this runs as a SimPy discrete-event model on the backend, calibrated against recorded scan data.'));
  },
  update() {},
};
Views.analytics = {
  title: 'Analytics', last: 0,
  build(root) {
    this.c1 = h('div'); this.c2 = h('div'); this.c3 = h('div'); this.c4 = h('div');
    root.append(head('Analytics', 'Historical view built from the same event stream: throughput, load per zone, waiting time and service level.'),
      h('div', { class: 'grid charts' },
        h('div', { class: 'card' }, h('h3', null, 'Parcels loaded per 15 min'), this.c1),
        h('div', { class: 'card' }, h('h3', null, 'Zone load, last 2 h', h('small', null, '% of capacity')), this.c2),
        h('div', { class: 'card' }, h('h3', null, 'Average wait per zone'), this.c3),
        h('div', { class: 'card' }, h('h3', null, 'On-time rate', h('small', null, 'rolling 30 min')), this.c4)));
  },
  update() {
    const now = performance.now();
    if (now - this.last < 1500) return;
    this.last = now;
    const sim = App.sim, t = sim.t;
    const base = Math.floor(t / 15) * 15 - 11 * 15, bk = [];
    for (let i = 0; i < 12; i++) { const s = base + i * 15; const l = sim.dispatched.filter((d) => d.t >= s && d.t < s + 15); bk.push({ label: fmtClock(s), ok: l.filter((d) => d.ontime).length, late: l.filter((d) => !d.ontime).length }); }
    stackedBars(this.c1, bk);
    const hs = sim.hist.filter((x) => x.t > t - 120);
    const cols = { dock_in: 'var(--info)', recv: 'var(--ok)', sort: 'var(--accent)', dock_out: '#b48cff' };
    lineChart(this.c2, { series: Object.entries(cols).map(([z, c]) => ({ name: ZBY[z].short, color: c, data: hs.map((x) => ({ x: x.t, y: x.occ[z] })) })), xmin: t - 120, xmax: t, ymax: 1, xfmt: fmtClock, yfmt: (y) => Math.round(y * 100) + '%' });
    const w = ZONES.map((z) => ({ z, v: sim.zoneWait[z.id].n ? sim.zoneWait[z.id].sum / sim.zoneWait[z.id].n : 0 })), mx = Math.max(1, ...w.map((x) => x.v));
    this.c3.replaceChildren(...w.map((x) => h('div', { class: 'hbar' }, h('span', null, x.z.short), h('div', { class: 'tr' }, h('i', { style: `width:${(x.v / mx) * 100}%` })), h('span', { class: 'mono' }, x.v.toFixed(1) + ' min'))));
    const ot = [];
    for (let i = 30; i < sim.hist.length; i++) { const a = sim.hist[i], b = sim.hist[i - 30], n = a.nDisp - b.nDisp; if (a.t > t - 180) ot.push({ x: a.t, y: n ? 1 - (a.nLate - b.nLate) / n : 1 }); }
    lineChart(this.c4, { series: [{ name: 'On-time loading', color: 'var(--ok)', data: ot }], xmin: t - 180, xmax: t, ymax: 1, xfmt: fmtClock, yfmt: (y) => Math.round(y * 100) + '%' });
  },
};
Views.guide = {
  title: 'Guide',
  build(root) {
    const go = (v, t) => h('button', { class: 'btn sm', onclick: () => App.go(v) }, t);
    const step = (n, t, p, v, b) => h('div', { class: 'card' }, h('span', { class: 'n' }, n), h('h3', null, t), h('p', null, p), go(v, b));
    const qa = [
      ['Why NFC and not RFID or BLE?', 'NFC is the cheapest way to demonstrate a real tag-to-event pipeline. It reads at about 4 cm, so it records checkpoint scans rather than continuous position. In production the same events would come from RFID gate readers, handheld scanners or WMS messages. Each source needs only a new adapter; the twin itself does not change.'],
      ['How is this different from a dashboard?', 'A dashboard displays data. The twin holds a state model of every parcel and zone, predicts outcomes (miss-risk per parcel) and can fork its own state to simulate decisions (the What-if tab). Mirror, predict, simulate are the three things to point at.'],
      ['What if a scan is missed or wrong?', 'The state engine checks sequence. Skipping a station, moving backwards or scanning an unknown tag raises an anomaly (try the three error buttons on the Scan Station). Parcels unseen for too long are flagged as stuck.'],
      ['Is the data real?', 'No. Parcel traffic is simulated, calibrated by assumed service times. Only the NFC taps are real events. State this clearly: the value being demonstrated is the platform and its decisions, not the numbers.'],
      ['How would it scale to a real hub?', 'The UI already consumes a single event stream. Behind it: stateless event API, a message queue (Kafka), time-series storage, and partitioning state by zone. The simulator doubles as the load generator for testing.'],
      ['How do you validate the prediction and simulation?', 'Replay recorded scan data through the twin and compare predicted vs actual dispatch times and queue lengths. Keep the heuristic as the baseline an ML model must beat.'],
      ['What is the business value?', 'Fewer missed truck departures, less time searching for parcels, and staffing decisions tested on the twin before they are made on the floor. Quantify it from the What-if runs and label them as projections.'],
      ['Privacy and security?', 'The twin only needs parcel ids and zones, no customer data. The real build adds authentication, role-based access and an audit trail on every event.'],
    ];
    root.append(h('div', { class: 'guide' },
      h('div', { class: 'card hero' }, h('h2', null, 'How to use this prototype, A to Z'), h('p', null, 'A frontend-only mock of the warehouse digital twin. A small engine in your browser plays the role of the backend: it simulates parcels, queues and prediction, and accepts scan events from the Scan Station exactly as the real API would.')),
      h('div', { class: 'grid walk' },
        step(1, 'Watch the hub', 'The Live Twin shows five zones, every parcel as a dot, queues, KPIs and the next truck departure.', 'live', 'Open Live Twin'),
        step(2, 'Break something', 'Press “Demand surge” or “Sorter outage”. Watch Sorting turn red, alerts fire and parcels become at risk.', 'live', 'Try a disruption'),
        step(3, 'Tap a tag', 'On the Scan Station choose where you stand, then tap a parcel. Use the error buttons to see anomaly detection.', 'scan', 'Open Scan Station'),
        step(4, 'Inspect a parcel', 'Open Parcels & Risk, or click any dot. See predicted path, miss-risk and its full scan history.', 'parcels', 'Open Parcels'),
        step(5, 'Ask what-if', 'Add sorters or raise volume. The twin forks its live state and shows the next four hours for both plans.', 'whatif', 'Open What-if'),
        step(6, 'Review the day', 'Analytics shows throughput, load per zone, waiting time per zone and on-time rate.', 'analytics', 'Open Analytics')),
      h('div', { class: 'card' }, h('h3', null, 'Architecture', h('small', null, 'gold border = present in this prototype · dashed = real build')), h('div', { html: archSvg() })),
      h('div', { class: 'grid two' },
        h('div', { class: 'card' }, h('h3', null, 'Real vs mocked'),
          h('table', { class: 'rv' }, h('thead', null, h('tr', null, ['Piece', 'In this prototype', 'In the real build'].map((c) => h('th', null, c)))), h('tbody', null,
            [['Parcel traffic', 'Random arrivals in JS', 'Scanners / RFID / WMS'], ['NFC taps', 'Real on Android Chrome, else simulated', 'Same, plus gate readers'], ['Event API', 'Function call', 'FastAPI + auth'], ['State & history', 'In memory', 'Postgres / Timescale'], ['Prediction', 'Queue heuristic', 'Trained ML model'], ['What-if', 'Fork + fast-forward in JS', 'SimPy on the backend']].map((r) => h('tr', null, r.map((c) => h('td', null, c))))))),
        h('div', { class: 'card' }, h('h3', null, '2-minute demo script'),
          h('ol', { class: 'clean muted' },
            h('li', null, 'Open Live Twin: “this mirrors the hub in real time”.'),
            h('li', null, 'Switch to Scan Station, tap a parcel with the phone: “one tap becomes an event, the twin updates”.'),
            h('li', null, 'Press Skip a station: “it detects missing scans”.'),
            h('li', null, 'Back on Live Twin, press Demand surge: “queues build, alerts fire, the next truck is at risk”.'),
            h('li', null, 'Open What-if, add two sorters: “the twin tells us how to recover before it happens”.')))),
      h('div', { class: 'card' }, h('h3', null, 'Questions you may be asked'), qa.map(([q, a]) => h('details', { class: 'qa' }, h('summary', null, q), h('p', null, a))))));
  },
  update() {},
};
function archSvg() {
  const box = (x, y, w, hh, t, s, cls = '') => `<rect class="box ${cls}" x="${x}" y="${y}" width="${w}" height="${hh}" rx="8"/><text x="${x + 10}" y="${y + 20}">${t}</text><text class="sm" x="${x + 10}" y="${y + 36}">${s}</text>`;
  const ar = (d) => `<path d="${d}"/>`;
  return `<svg class="arch" viewBox="0 0 980 320" role="img" aria-label="Architecture diagram"><defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="var(--muted)" stroke="none"/></marker></defs>
  <text class="hd" x="10" y="16">1 · DATA SOURCES</text><text class="hd" x="215" y="16">2 · ADAPTERS</text><text class="hd" x="410" y="16">3 · EVENT BACKBONE</text><text class="hd" x="620" y="16">4 · TWIN BRAIN</text><text class="hd" x="815" y="16">5 · WEB APP</text>
  ${box(10, 30, 180, 56, 'NFC tags + phone', 'Scan Station', 'built')}${box(10, 100, 180, 56, 'Event simulator', 'engine.js load generator', 'built')}${box(10, 170, 180, 56, 'RFID / WMS / conveyors', 'future sources', 'future')}
  ${box(215, 90, 160, 66, 'Adapter layer', 'normalise to one schema')}
  ${box(410, 40, 175, 56, 'Event API', 'FastAPI · validation', 'future')}${box(410, 120, 175, 56, 'Event store', 'Postgres / Timescale', 'future')}${box(410, 200, 175, 56, 'Message queue', 'Kafka at scale', 'future')}
  ${box(620, 30, 170, 56, 'State engine', 'parcel + zone state', 'built')}${box(620, 100, 170, 56, 'Prediction', 'miss-risk per parcel', 'built')}${box(620, 170, 170, 56, 'What-if simulator', 'fork state, fast-forward', 'built')}
  <rect class="box built" x="815" y="30" width="155" height="196" rx="8"/><text x="825" y="50">This prototype</text>${['Live Twin', 'Scan Station', 'Parcels & Risk', 'What-if', 'Analytics', 'Guide'].map((t, i) => `<text class="sm" x="825" y="${74 + i * 20}">• ${t}</text>`).join('')}
  ${ar('M190 58H205V123H215')}${ar('M190 128H205V123H215')}${ar('M190 198H205V123H215')}${ar('M375 123H395V68H410')}${ar('M497 96V120')}${ar('M497 176V200')}${ar('M585 148H603V58H620')}${ar('M585 148H603V128H620')}${ar('M585 148H603V198H620')}${ar('M790 128H815')}
  <text class="sm" x="10" y="262">Solid gold border = exists in this prototype (frontend plus an in-browser stand-in for the backend).</text><text class="sm" x="10" y="280">Dashed border = part of the real build. Swapping a data source only needs a new adapter.</text></svg>`;
}