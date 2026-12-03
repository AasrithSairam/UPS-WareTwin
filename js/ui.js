'use strict';

const SVGNS = 'http://www.w3.org/2000/svg';
function h(tag, attrs, ...kids) { return build(document.createElement(tag), attrs, kids); }
function sv(tag, attrs, ...kids) { return build(document.createElementNS(SVGNS, tag), attrs, kids); }
function build(el, attrs, kids) {
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.setAttribute('class', v);
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? (k.startsWith('aria-') ? 'true' : '') : v);
  }
  for (const c of kids.flat(2)) { if (c == null || c === false) continue; el.append(c.nodeType ? c : document.createTextNode(c)); }
  return el;
}
const $ = (s, r = document) => r.querySelector(s);

const riskInfo = (r) => (r > 0.6 ? { cls: 'high', pill: 'bad', label: 'High' } : r > 0.3 ? { cls: 'med', pill: 'warn', label: 'Medium' } : { cls: 'low', pill: 'ok', label: 'Low' });
const srcTag = (src) => h('span', { class: 'tag ' + (src === 'NFC' ? 'nfc' : '') }, src === 'NFC' ? 'NFC' : 'SIM');
const stLabel = (st) => ({ wait: 'Queued', busy: 'In process', done: 'Blocked (waiting to move on)' }[st] || st);
const riskColor = (r) => (r > 0.6 ? 'var(--bad)' : r > 0.3 ? 'var(--warn)' : 'var(--ok)');

const tipEl = () => document.getElementById('tip');
function showTip(html, e) {
  const t = tipEl(); t.innerHTML = html; t.classList.add('show'); moveTip(e);
}
function moveTip(e) {
  const t = tipEl();
  t.style.left = Math.min(e.clientX + 14, innerWidth - 250) + 'px';
  t.style.top = e.clientY + 14 + 'px';
}
function hideTip() { tipEl().classList.remove('show'); }
function toast(msg, ms = 3200) {
  const el = h('div', { class: 'toast' }, msg);
  document.getElementById('toasts').append(el);
  setTimeout(() => el.remove(), ms);
}

const PLAN = { colW: 172, gap: 25, x0: 14, zy: 64, zh: 380, cols: 6, sp: 24 };

function createPlan(container, opts = {}) {
  const svg = sv('svg', { viewBox: '0 0 1000 460', class: 'plan', role: 'img', 'aria-label': 'Warehouse floor plan with parcels per zone' });
  const bg = sv('g');
  for (let x = 0; x <= 1000; x += 40) bg.append(sv('line', { class: 'grid-line', x1: x, y1: 0, x2: x, y2: 460 }));
  for (let y = 0; y <= 460; y += 40) bg.append(sv('line', { class: 'grid-line', x1: 0, y1: y, x2: 1000, y2: y }));
  svg.append(bg);

  const Z = {};
  ZONES.forEach((z, i) => {
    const x = PLAN.x0 + i * (PLAN.colW + PLAN.gap);
    const g = sv('g');
    const rect = sv('rect', { class: 'zone', x, y: PLAN.zy, width: PLAN.colW, height: PLAN.zh, rx: 12 });
    const title = sv('text', { class: 'ztitle', x: x + 12, y: PLAN.zy + 26 }, z.name);
    const count = sv('text', { class: 'zcount', x: x + PLAN.colW - 12, y: PLAN.zy + 26 });
    const sub = sv('text', { class: 'zsub', x: x + 12, y: PLAN.zy + 46 });
    const pips = sv('g');
    const foot = sv('text', { class: 'zsub', x: x + 12, y: PLAN.zy + PLAN.zh - 12 });
    g.append(rect, title, count, sub, pips, foot);
    if (z.id === 'stage') for (let r = 0; r < 5; r++) g.append(sv('line', { class: 'rack', x1: x + 12, x2: x + PLAN.colW - 12, y1: PLAN.zy + 96 + r * 52, y2: PLAN.zy + 96 + r * 52 }));
    svg.append(g);
    Z[z.id] = { x, rect, count, sub, pips, foot, pipN: -1 };
    if (i < ZONES.length - 1) {
      const y = PLAN.zy + PLAN.zh / 2, x1 = x + PLAN.colW + 2, x2 = x1 + PLAN.gap - 6;
      svg.append(sv('path', { class: 'belt', d: `M${x1} ${y}H${x2}` }), sv('path', { class: 'arrow', d: `M${x2} ${y - 5}l7 5l-7 5z` }));
    }
  });

  const yard = sv('g'), yardTxt = sv('text', { class: 'yardtxt', x: PLAN.x0 + 34, y: 38 });
  yard.append(sv('rect', { class: 'yardchip', x: PLAN.x0, y: 18, width: 160, height: 30, rx: 8 }), sv('rect', { class: 'truck', x: PLAN.x0 + 9, y: 27, width: 16, height: 10, rx: 2 }), sv('circle', { class: 'truck', cx: PLAN.x0 + 13, cy: 40, r: 2.6 }), sv('circle', { class: 'truck', cx: PLAN.x0 + 22, cy: 40, r: 2.6 }), yardTxt);
  const nx = PLAN.x0 + 4 * (PLAN.colW + PLAN.gap);
  const truckTxt = sv('text', { class: 'yardtxt', x: nx + 12, y: 38 });
  svg.append(yard, sv('g', null, sv('rect', { class: 'yardchip', x: nx, y: 18, width: PLAN.colW, height: 30, rx: 8 }), truckTxt));

  const dotLayer = sv('g');
  svg.append(dotLayer);
  container.append(svg);
  const dots = new Map();

  function tip(p, pr) {
    return `<b>${p.id}</b> ${p.pri === 'EXP' ? '· Express' : ''}<br>${ZBY[p.zone].name} · ${stLabel(p.st)}<br>Truck ${fmtClock(p.cutoff)} · miss risk ${Math.round(pr.risk * 100)}%`;
  }

  return {
    svg,
    update(sim, preds, colorBy, flashId) {
      svg.classList.toggle('paused', !App.playing);
      const by = {};
      ZONES.forEach((z) => (by[z.id] = []));
      sim.parcels.forEach((p) => by[p.zone] && by[p.zone].push(p));
      yardTxt.textContent = `Yard queue: ${sim.yard.length}`;
      truckTxt.textContent = `Next truck ${fmtClock(sim.nextTruck())}`;
      const seen = new Set();
      ZONES.forEach((z) => {
        const list = by[z.id].sort((a, b) => a.since - b.since);
        const n = list.length, occ = n / z.cap, zz = Z[z.id];
        zz.rect.setAttribute('class', 'zone ' + (occ >= 0.85 ? 'crit' : occ >= 0.6 ? 'warn' : ''));
        zz.count.textContent = `${n}/${z.cap}`;
        const waiting = list.filter((p) => p.st === 'wait').length, blocked = list.filter((p) => p.st === 'done').length, busy = list.filter((p) => p.st === 'busy').length;
        const srv = sim.srv(z.id);
        if (z.id === 'stage') {
          zz.sub.textContent = 'holding for truck loading';
          zz.foot.textContent = `avg dwell ${z.mean.toFixed(0)} min`;
        } else {
          zz.sub.textContent = `wait ~${Math.round((waiting / srv) * z.mean)} min` + (blocked ? ` · ${blocked} blocked` : '');
          zz.foot.textContent = `${srv} of ${sim.params.servers[z.id]} stations · ${(srv / z.mean).toFixed(1)}/min max`;
          const total = Math.min(8, sim.params.servers[z.id]);
          const key = total + ':' + srv + ':' + busy;
          if (zz.pipKey !== key) {
            zz.pipKey = key; zz.pips.replaceChildren();
            for (let i = 0; i < total; i++) zz.pips.append(sv('rect', { class: 'pip ' + (i >= srv ? 'off' : i < busy ? 'on' : ''), x: zz.x + 12 + i * 16, y: PLAN.zy + 58, width: 11, height: 11, rx: 3 }));
          }
        }
        list.forEach((p, i) => {
          seen.add(p.id);
          const x = zz.x + 26 + (i % PLAN.cols) * PLAN.sp, y = PLAN.zy + 100 + Math.floor(i / PLAN.cols) * PLAN.sp;
          const pr = preds.get(p.id) || { risk: 0 };
          let d = dots.get(p.id);
          if (!d) {
            d = sv('circle', { r: 7, cx: 0, cy: 0 });
            d.addEventListener('click', () => Drawer.open(d.dataset.id));
            d.addEventListener('mouseenter', (e) => showTip(tip(sim.parcels.find((q) => q.id === d.dataset.id) || p, preds.get(d.dataset.id) || pr), e));
            d.addEventListener('mousemove', moveTip);
            d.addEventListener('mouseleave', hideTip);
            d.dataset.id = p.id;
            d.style.transition = 'none';
            d.style.transform = `translate(${x}px,${y}px)`;
            dotLayer.append(d); dots.set(p.id, d);
            d.getBoundingClientRect();
            d.style.transition = '';
          } else d.style.transform = `translate(${x}px,${y}px)`;
          const mode = colorBy === 'risk' ? 'rk-' + riskInfo(pr.risk).cls : colorBy === 'pri' ? 'pr-' + p.pri : 'st-' + p.st;
          d.setAttribute('class', `dot ${mode} ${p.pri === 'EXP' ? 'exp' : ''} ${flashId === p.id ? 'flash' : ''}`);
        });
      });
      for (const [id, d] of dots) if (!seen.has(id)) { d.remove(); dots.delete(id); }
    },
  };
}

function niceMax(v) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v))), f = v / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}
function chartFrame(W, H, m, ymax, yfmt, ticks = 4) {
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img' });
  for (let i = 0; i <= ticks; i++) {
    const y = m.t + ((H - m.t - m.b) * i) / ticks;
    svg.append(sv('line', { class: 'ax', x1: m.l, x2: W - m.r, y1: y, y2: y }), sv('text', { x: m.l - 6, y: y + 3.5, 'text-anchor': 'end' }, yfmt((ymax * (ticks - i)) / ticks)));
  }
  return svg;
}
function lineChart(el, { series, xmin, xmax, ymax, xfmt = (x) => x, yfmt = (y) => Math.round(y), h: H = 200 }) {
  const W = 600, m = { l: 38, r: 10, t: 8, b: 22 };
  const yM = ymax || niceMax(Math.max(1, ...series.flatMap((s) => s.data.map((d) => d.y))));
  const svg = chartFrame(W, H, m, yM, yfmt);
  const X = (x) => m.l + ((x - xmin) / (xmax - xmin || 1)) * (W - m.l - m.r);
  const Y = (y) => H - m.b - (y / yM) * (H - m.t - m.b);
  for (let i = 0; i <= 4; i++) { const x = xmin + ((xmax - xmin) * i) / 4; svg.append(sv('text', { x: X(x), y: H - 6, 'text-anchor': i === 4 ? 'end' : i === 0 ? 'start' : 'middle' }, xfmt(x))); }
  for (const s of series) {
    if (!s.data.length) continue;
    svg.append(sv('path', { class: 'ln', d: s.data.map((d, i) => (i ? 'L' : 'M') + X(d.x).toFixed(1) + ' ' + Y(d.y).toFixed(1)).join(''), style: `stroke:${s.color}` + (s.dash ? ';stroke-dasharray:5 4' : '') }));
  }
  el.replaceChildren(svg, h('div', { class: 'lg' }, series.map((s) => h('span', null, h('i', { style: `background:${s.color}` }), s.name))));
}
function stackedBars(el, buckets, H = 200) {
  const W = 600, m = { l: 34, r: 8, t: 8, b: 22 };
  const yM = niceMax(Math.max(1, ...buckets.map((b) => b.ok + b.late)));
  const svg = chartFrame(W, H, m, yM, (y) => Math.round(y));
  const bw = (W - m.l - m.r) / buckets.length;
  buckets.forEach((b, i) => {
    const x = m.l + i * bw + bw * 0.15, w = bw * 0.7, ch = H - m.t - m.b;
    const hOk = (b.ok / yM) * ch, hLate = (b.late / yM) * ch;
    svg.append(sv('rect', { x, y: H - m.b - hOk, width: w, height: hOk, fill: 'var(--accent)', rx: 2 }), sv('rect', { x, y: H - m.b - hOk - hLate, width: w, height: hLate, fill: 'var(--bad)', rx: 2 }));
    if (i % 2 === 0) svg.append(sv('text', { x: x + w / 2, y: H - 6, 'text-anchor': 'middle' }, b.label));
  });
  el.replaceChildren(svg, h('div', { class: 'lg' }, h('span', null, h('i', { style: 'background:var(--accent)' }), 'Loaded on time'), h('span', null, h('i', { style: 'background:var(--bad)' }), 'Missed truck')));
}

const Drawer = {
  id: null,
  el: () => document.getElementById('drawer'),
  open(id) { this.id = id; hideTip(); this.el().classList.add('open'); this.el().setAttribute('aria-hidden', 'false'); this.render(); },
  close() { this.id = null; this.el().classList.remove('open'); this.el().setAttribute('aria-hidden', 'true'); },
  render() {
    if (!this.id) return;
    const sim = App.sim, el = this.el();
    const p = sim.parcels.find((x) => x.id === this.id) || sim.archive.find((x) => x.id === this.id);
    if (!p) { el.replaceChildren(h('button', { class: 'btn sm x', onclick: () => this.close() }, 'Close'), h('p', { class: 'muted' }, 'Parcel ' + this.id + ' is no longer tracked.')); return; }
    const live = p.zone !== 'gone', pr = sim.predAll().get(p.id), ri = riskInfo(pr ? pr.risk : 0);
    const kids = [
      h('button', { class: 'btn sm x', onclick: () => this.close() }, 'Close'),
      h('h3', { class: 'mono' }, p.id),
      h('div', { class: 'muted' }, `${p.pri === 'EXP' ? 'Express' : 'Standard'} · assigned to the ${fmtClock(p.cutoff)} truck`),
    ];
    if (live && pr) {
      const zi = ZIDX[p.zone], next = ZONES[zi + 1];
      kids.push(
        h('h4', null, 'Right now'),
        h('div', null, h('b', null, ZBY[p.zone].name), ' · ', stLabel(p.st), ` · in zone ${fmtDur(sim.t - p.since)}`),
        h('h4', null, 'Cut-off risk'),
        h('div', null, h('span', { class: 'pill ' + ri.pill }, `${ri.label} · ${Math.round(pr.risk * 100)}%`), `  predicted dispatch ${fmtClock(pr.eta)} vs truck ${fmtClock(p.cutoff)}`),
        h('div', { class: 'meter' }, h('i', { style: `width:${Math.round(pr.risk * 100)}%;background:${riskColor(pr.risk)}` })),
        h('h4', null, 'Predicted path'),
        h('ul', { class: 'tl' }, pr.steps.map((s) => h('li', { class: 'future' }, `${ZBY[s.zone].name}: ~${fmtDur(s.min)}`))),
      );
      if (next) kids.push(h('button', { class: 'btn primary', onclick: () => App.doScan(p.id, next.id, true) }, `Simulate NFC tap at ${next.short}`));
    } else kids.push(h('h4', null, 'Outcome'), h('div', null, p.ontime ? h('span', { class: 'pill ok' }, 'Loaded on time') : h('span', { class: 'pill bad' }, 'Missed the truck'), ` · door-to-door ${fmtDur(p.doneAt - p.born)}`));
    kids.push(h('h4', null, 'Scan history'), h('ul', { class: 'tl' }, [...p.log].reverse().map((l) => h('li', { class: l.src === 'NFC' ? 'nfc' : '' }, fmtClock(l.t) + '  ', l.zone === 'dispatched' ? 'Dispatched' : (l.confirm ? 'Confirmed at ' : 'Entered ') + ZBY[l.zone].name + ' ', srcTag(l.src)))));
    el.replaceChildren(...kids);
  },
};
