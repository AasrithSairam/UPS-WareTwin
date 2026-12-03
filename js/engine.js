'use strict';
const ZONES = [
  { id: 'dock_in',  name: 'Inbound Dock',  short: 'Inbound',   cap: 30, mean: 0.6 },
  { id: 'recv',     name: 'Receiving',     short: 'Receiving', cap: 24, mean: 1.0 },
  { id: 'sort',     name: 'Sorting',       short: 'Sorting',   cap: 30, mean: 1.5 },
  { id: 'stage',    name: 'Staging Racks', short: 'Staging',   cap: 60, mean: 12.0 },
  { id: 'dock_out', name: 'Outbound Dock', short: 'Outbound',  cap: 24, mean: 0.8 },
];
const ZIDX = Object.fromEntries(ZONES.map((z, i) => [z.id, i]));
const ZBY = Object.fromEntries(ZONES.map((z) => [z.id, z]));
const TRUCK_EVERY = 30;
const LEAD = { EXP: 30, STD: 40 };
const fmtClock = (t) => {
  const m = ((Math.round(t) % 1440) + 1440) % 1440;
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
};
const fmtDur = (m) => (m < 1 ? '<1 min' : m < 90 ? Math.round(m) + ' min' : (m / 60).toFixed(1) + ' h');
const defaultParams = () => ({
  rate: 2.4,
  surge: 1,
  express: 0.25,
  servers: { dock_in: 3, recv: 3, sort: 4, stage: 60, dock_out: 3 },
  outage: { sort: 0 },
});
class Sim {
  constructor(seed = 11) {
    this.t = 480;
    this.rs = seed;
    this.nextNum = 1001;
    this.params = defaultParams();
    this.parcels = [];
    this.yard = [];
    this.events = [];
    this.evSeq = 0;
    this.dispatched = [];
    this.archive = [];
    this.hist = [];
    this.nDisp = 0;
    this.nLate = 0;
    this.zoneWait = {};
    ZONES.forEach((z) => (this.zoneWait[z.id] = { sum: 0, n: 0 }));
    this.alerts = {};
    this.silent = false;
  }
  rand() {
    this.rs = (this.rs + 0x6d2b79f5) | 0;
    let t = Math.imul(this.rs ^ (this.rs >>> 15), 1 | this.rs);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  poisson(l) {
    const L = Math.exp(-l);
    let k = 0, p = 1;
    do { k++; p *= this.rand(); } while (p > L);
    return k - 1;
  }
  srv(zid) {
    let n = this.params.servers[zid];
    if (zid === 'sort') n = Math.max(1, n - (this.params.outage.sort || 0));
    return n;
  }
  count(zid) {
    let n = 0;
    for (const p of this.parcels) if (p.zone === zid) n++;
    return n;
  }
  inZone(zid, st) {
    return this.parcels.filter((p) => p.zone === zid && (!st || p.st === st));
  }
  clone() {
    const s = Object.create(Sim.prototype);
    for (const k of ['t', 'rs', 'nextNum', 'params', 'parcels', 'yard', 'zoneWait', 'nDisp', 'nLate'])
      s[k] = structuredClone(this[k]);
    s.events = []; s.evSeq = 0; s.dispatched = []; s.archive = []; s.hist = []; s.alerts = {};
    s.silent = true;
    return s;
  }
  logEv(e) {
    if (this.silent) return;
    this.events.push({ seq: ++this.evSeq, t: this.t, src: 'SIM', ...e });
    if (this.events.length > 500) this.events.shift();
  }
  newParcel(tag) {
    const exp = this.rand() < this.params.express;
    const pri = exp ? 'EXP' : 'STD';
    const cutoff = Math.ceil((this.t + LEAD[pri]) / TRUCK_EVERY) * TRUCK_EVERY;
    return { id: tag || 'P-' + this.nextNum++, pri, zone: 'dock_in', st: 'wait', since: this.t, born: this.t, cutoff, svcEnd: 0, log: [] };
  }
  enter(p, zid, src) {
    p.zone = zid; p.st = 'wait'; p.since = this.t;
    p.log.push({ t: this.t, zone: zid, src });
    this.logEv({ kind: 'move', src, tag: p.id, to: zid, msg: `${p.id} entered ${ZBY[zid].name}` });
  }
  move(p, zid, src) {
    const w = this.zoneWait[p.zone];
    w.sum += this.t - p.since; w.n++;
    const from = p.zone;
    p.zone = zid; p.st = 'wait'; p.since = this.t;
    p.log.push({ t: this.t, zone: zid, src });
    this.logEv({ kind: 'move', src, tag: p.id, from, to: zid, msg: `${p.id}  ${ZBY[from].short} → ${ZBY[zid].short}` });
  }
  dispatch(p) {
    const w = this.zoneWait[p.zone];
    w.sum += this.t - p.since; w.n++;
    const ontime = this.t <= p.cutoff;
    this.nDisp++; if (!ontime) this.nLate++;
    this.dispatched.push({ t: this.t, id: p.id, ontime, total: this.t - p.born, pri: p.pri });
    if (this.dispatched.length > 4000) this.dispatched.shift();
    p.log.push({ t: this.t, zone: 'dispatched', src: 'SIM' });
    p.zone = 'gone'; p.doneAt = this.t; p.ontime = ontime;
    if (!this.silent) { this.archive.push(p); if (this.archive.length > 120) this.archive.shift(); }
    this.logEv({ kind: ontime ? 'dispatch' : 'late', tag: p.id, msg: ontime ? `${p.id} loaded on ${fmtClock(p.cutoff)} truck` : `${p.id} MISSED ${fmtClock(p.cutoff)} truck` });
  }
  step(dt) {
    const prevMin = Math.floor(this.t);
    this.t += dt;
    const P = this.params;
    const n = this.poisson(P.rate * P.surge * dt);
    for (let i = 0; i < n; i++) this.yard.push(this.newParcel());
    let c = this.count('dock_in');
    while (this.yard.length && c < ZBY.dock_in.cap) {
      const p = this.yard.shift();
      p.since = this.t;
      this.enter(p, 'dock_in', 'SIM');
      this.parcels.push(p);
      c++;
    }
    const byPri = (a, b) => (a.pri === 'EXP' ? 0 : 1) - (b.pri === 'EXP' ? 0 : 1) || a.since - b.since;
    for (let zi = ZONES.length - 1; zi >= 0; zi--) {
      const z = ZONES[zi];
      const list = this.parcels.filter((p) => p.zone === z.id);
      for (const p of list) if (p.st === 'busy' && p.svcEnd <= this.t) p.st = 'done';
      const done = list.filter((p) => p.st === 'done').sort((a, b) => a.svcEnd - b.svcEnd);
      for (const p of done) {
        if (zi === ZONES.length - 1) this.dispatch(p);
        else if (this.count(ZONES[zi + 1].id) < ZONES[zi + 1].cap) this.move(p, ZONES[zi + 1].id, 'SIM');
      }
      let busy = 0;
      const wait = [];
      for (const p of this.parcels) {
        if (p.zone !== z.id) continue;
        if (p.st === 'busy') busy++; else if (p.st === 'wait') wait.push(p);
      }
      wait.sort(byPri);
      const cap = this.srv(z.id);
      for (const p of wait) {
        if (busy >= cap) break;
        p.st = 'busy'; p.svcEnd = this.t + z.mean * (0.4 + 1.2 * this.rand()); busy++;
      }
    }
    this.parcels = this.parcels.filter((p) => p.zone !== 'gone');
    if (!this.silent && Math.floor(this.t) !== prevMin) {
      const occ = {};
      ZONES.forEach((z) => (occ[z.id] = this.count(z.id) / z.cap));
      this.hist.push({ t: this.t, occ, wip: this.parcels.length, nDisp: this.nDisp, nLate: this.nLate });
      if (this.hist.length > 1440) this.hist.shift();
      this.evalAlerts();
    }
  }
  predAll() {
    const key = Math.round(this.t * 4) + ':' + this.parcels.length;
    if (this._pk === key) return this._pm;
    const m = new Map();
    const waiting = {};
    ZONES.forEach((z) => (waiting[z.id] = this.parcels.filter((p) => p.zone === z.id && p.st === 'wait')));
    const cnt = {};
    ZONES.forEach((z) => (cnt[z.id] = this.count(z.id)));
    const rank = (p) => (p.pri === 'EXP' ? 0 : 1);
    for (const p of this.parcels) {
      const zi = ZIDX[p.zone];
      let rem = 0;
      const steps = [];
      for (let i = zi; i < ZONES.length; i++) {
        const z = ZONES[i], s = this.srv(z.id);
        let w;
        if (i === zi) {
          if (p.st === 'busy') w = Math.max(0, p.svcEnd - this.t);
          else if (p.st === 'done') w = 0.4;
          else {
            const ahead = waiting[z.id].filter((q) => rank(q) < rank(p) || (rank(q) === rank(p) && q.since < p.since)).length;
            w = (ahead / s) * z.mean + z.mean;
          }
        } else w = (Math.max(0, cnt[z.id] - s) / s) * z.mean * 0.8 + z.mean;
        steps.push({ zone: z.id, min: w });
        rem += w;
      }
      const left = p.cutoff - this.t;
      m.set(p.id, { eta: this.t + rem, rem, left, risk: 1 / (1 + Math.exp((left - rem) / 4)), steps });
    }
    this._pk = key; this._pm = m;
    return m;
  }
  scan(tag, station, src = 'NFC') {
    const si = ZIDX[station], sn = ZBY[station].name;
    const p = this.parcels.find((x) => x.id === tag);
    if (!p) {
      if (station === 'dock_in') {
        const np = this.newParcel(tag);
        this.enter(np, 'dock_in', src);
        this.parcels.push(np);
        return { ok: true, kind: 'registered', tag, parcel: np, from: null, to: station, msg: `New parcel ${tag} registered at ${sn}` };
      }
      const msg = `Unknown tag ${tag} scanned at ${sn}. Register it at Inbound Dock first.`;
      this.logEv({ kind: 'anomaly', src, tag, msg });
      return { ok: false, kind: 'unknown', tag, msg };
    }
    const ci = ZIDX[p.zone], from = p.zone;
    if (si === ci) {
      p.log.push({ t: this.t, zone: station, src, confirm: true });
      this.logEv({ kind: 'confirm', src, tag, msg: `${tag} location confirmed at ${sn}` });
      return { ok: true, kind: 'confirm', tag, from, to: station, msg: `${tag} is already at ${sn}. Location confirmed.` };
    }
    if (si === ci + 1) {
      this.move(p, station, src);
      return { ok: true, kind: 'moved', tag, from, to: station, msg: `${tag} moved ${ZBY[from].short} → ${sn}` };
    }
    if (si > ci + 1) {
      this.move(p, station, src);
      const msg = `${tag} skipped ${si - ci - 1} station(s) before ${sn}: a scan was missed upstream`;
      this.logEv({ kind: 'anomaly', src, tag, msg });
      return { ok: true, warn: true, kind: 'skipped', tag, from, to: station, msg };
    }
    this.move(p, station, src);
    const msg = `${tag} moved BACKWARDS to ${sn}: possible mis-sort or re-work`;
    this.logEv({ kind: 'anomaly', src, tag, msg });
    return { ok: true, warn: true, kind: 'backwards', tag, from, to: station, msg };
  }
  evalAlerts() {
    const A = {};
    for (const z of ZONES) {
      if (z.id === 'stage') continue;
      const n = this.count(z.id), occ = n / z.cap;
      const blocked = this.inZone(z.id, 'done').length;
      const wait = (this.inZone(z.id, 'wait').length / this.srv(z.id)) * z.mean;
      if (occ >= 0.85) A['bn:' + z.id] = { sev: 'crit', title: `${z.name} at capacity`, detail: `${n}/${z.cap} parcels, est. wait ${fmtDur(wait)}` };
      else if (occ >= 0.6) A['bn:' + z.id] = { sev: 'warn', title: `${z.name} filling up`, detail: `${n}/${z.cap} parcels, est. wait ${fmtDur(wait)}` };
      else if (blocked >= 4) A['blk:' + z.id] = { sev: 'warn', title: `${z.name} blocked downstream`, detail: `${blocked} finished parcels cannot move on` };
    }
    if (this.yard.length >= 8) A.yard = { sev: this.yard.length >= 20 ? 'crit' : 'warn', title: 'Trucks queuing in yard', detail: `${this.yard.length} parcels waiting for a free dock bay` };
    if (this.params.outage.sort > 0) A.outage = { sev: 'crit', title: 'Sorter outage', detail: `${this.params.outage.sort} sorter(s) offline (manual disruption)` };
    const preds = this.predAll();
    const byCut = {};
    preds.forEach((pr, id) => { if (pr.risk > 0.6) { const p = this.parcels.find((x) => x.id === id); byCut[p.cutoff] = (byCut[p.cutoff] || 0) + 1; } });
    const cuts = Object.keys(byCut).map(Number).sort((a, b) => a - b);
    if (cuts.length) {
      const k = cuts[0], n = byCut[k];
      A['risk:' + k] = { sev: n >= 6 ? 'crit' : 'warn', title: `${n} parcel(s) likely to miss the ${fmtClock(k)} truck`, detail: 'Predicted from current queues and remaining processing time' };
    }
    const stuck = this.parcels.filter((p) => p.zone !== 'stage' && this.t - p.since > 20).length;
    if (stuck) A.stuck = { sev: 'warn', title: `${stuck} parcel(s) stuck > 20 min in one zone`, detail: 'Dwell is far above the zone average' };
    for (const e of this.events) if (e.kind === 'anomaly' && this.t - e.t < 30) A['an:' + e.seq] = { sev: 'warn', title: 'Scan anomaly', detail: e.msg, scan: true };
    const prev = this.alerts;
    for (const k of Object.keys(A)) {
      A[k].since = prev[k] ? prev[k].since : this.t;
      if (!prev[k] && !k.startsWith('an:')) this.logEv({ kind: 'alert', tag: '', msg: `ALERT: ${A[k].title}` });
    }
    this.alerts = A;
  }
  nextTruck() { return (Math.floor(this.t / TRUCK_EVERY) + 1) * TRUCK_EVERY; }
  kpis() {
    const t = this.t;
    const last = this.dispatched.filter((d) => d.t > t - 60);
    const last120 = this.dispatched.filter((d) => d.t > t - 120);
    let risk = 0;
    this.predAll().forEach((p) => { if (p.risk > 0.6) risk++; });
    let bn = null, bo = -1;
    for (const z of ZONES) {
      if (z.id === 'stage') continue;
      const o = this.count(z.id) / z.cap;
      if (o > bo) { bo = o; bn = z; }
    }
    return {
      wip: this.parcels.length, yard: this.yard.length, thr: last.length,
      avg: last.length ? last.reduce((a, d) => a + d.total, 0) / last.length : 0,
      ot: last120.length ? last120.filter((d) => d.ontime).length / last120.length : 1,
      risk, bn, bo, alerts: Object.keys(this.alerts).length,
    };
  }
}
function capacityPerMin(sim, zid) { return sim.srv(zid) / ZBY[zid].mean; }
function runScenario(base, over = {}, horizon = 240) {
  const s = base.clone();
  if (over.vol != null) s.params.surge *= over.vol;
  if (over.servers) Object.assign(s.params.servers, over.servers);
  if (over.servers && over.servers.sort != null) s.params.outage.sort = 0;
  const series = [];
  let peak = 0;
  const dt = 0.25, start = s.t;
  for (let i = 0; i <= horizon / dt; i++) {
    if (i % 20 === 0) {
      const waiting = s.parcels.filter((p) => p.st !== 'busy').length + s.yard.length;
      series.push({ x: s.t - start, y: waiting });
      peak = Math.max(peak, waiting);
    }
    s.step(dt);
  }
  const d = s.dispatched;
  const late = d.filter((x) => !x.ontime).length;
  const overdue = s.parcels.filter((p) => p.cutoff < s.t).length + s.yard.filter((p) => p.cutoff < s.t).length;
  const total = d.length + overdue;
  const rateEff = s.params.rate * s.params.surge;
  let bn = null, bu = -1;
  for (const z of ZONES) {
    if (z.id === 'stage') continue;
    const u = rateEff / capacityPerMin(s, z.id);
    if (u > bu) { bu = u; bn = z; }
  }
  return {
    series, peak, dispatched: d.length, late: late + overdue,
    onTime: total ? 1 - (late + overdue) / total : 1,
    avg: d.length ? d.reduce((a, x) => a + x.total, 0) / d.length : 0,
    bottleneck: bn, util: bu, wipEnd: s.parcels.length + s.yard.length,
  };
}