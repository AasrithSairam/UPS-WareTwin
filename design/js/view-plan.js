'use strict';

function svgLines({ w = 560, h = 210, series, xl, ymin, ymax, ticks = 4, fmt = (v) => v, markers = true }) {
  const m = { l: 36, r: 10, t: 10, b: 24 }, iw = w - m.l - m.r, ih = h - m.t - m.b;
  const X = (i) => m.l + (xl.length === 1 ? 0 : (i / (xl.length - 1)) * iw), Y = (v) => m.t + ih - ((v - ymin) / (ymax - ymin)) * ih;
  let s = `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img">`;
  for (let i = 0; i <= ticks; i++) { const v = ymin + ((ymax - ymin) * i) / ticks, y = Y(v); s += `<line class="gd" x1="${m.l}" x2="${w - m.r}" y1="${y}" y2="${y}"/><text x="${m.l - 6}" y="${y + 4}" text-anchor="end">${fmt(v)}</text>`; }
  xl.forEach((t, i) => (s += `<text x="${X(i)}" y="${h - 6}" text-anchor="middle">${t}</text>`));
  series.forEach((se) => {
    s += `<polyline fill="none" stroke="${se.color}" stroke-width="2" ${se.dash ? 'stroke-dasharray="5 4"' : ''} points="${se.data.map((v, i) => X(i) + ',' + Y(v)).join(' ')}"/>`;
    if (markers) se.data.forEach((v, i) => (s += `<circle cx="${X(i)}" cy="${Y(v)}" r="2.6" fill="${se.color}"/>`));
  });
  return s + '</svg>';
}
const legend = (items) => `<div class="lg">${items.map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join('')}</div>`;

Views.shifts = {
  html() {
    return `
      <div class="page-head"><div><h1>Shifts and breaks</h1><p class="sub">Day shift 08:00 to 17:00. Breaks are staggered in two groups so the floor is never empty.</p></div>
        <button class="btn" id="sh-move">Suggest a better break plan</button></div>
      <div class="banner">From 12:30 to 13:15, 8 of 14 workers (group A) are at lunch while about 38 jobs are due before 13:30. Splitting group A into two lunch slots would keep at least 10 workers on the floor.</div>
      <div class="panel"><div class="panel-b"><div class="gantt" id="gantt"></div>
        ${legend([['#DDD0BF', 'Working'], ['var(--amber)', 'Tea break'], ['var(--brown)', 'Lunch'], ['#C9A9A3', 'Planned overtime'], ['#fff', 'On leave']])}</div></div>
      <div class="two" style="margin-top:16px">
        <div class="panel"><div class="panel-h">Break rules</div><div class="panel-b"><ul style="margin:0;padding-left:18px;display:grid;gap:6px">
          <li>Two tea breaks of 15 minutes and one lunch of 45 minutes.</li><li>Group A and group B are 15 minutes apart for tea and 45 minutes apart for lunch.</li><li>No job is assigned if it would run into the worker's break.</li><li>Drain drops by 8 after tea and by 20 after lunch.</li></ul></div></div>
        <div class="panel"><div class="panel-h">Changes today</div><div class="panel-b"><ul style="margin:0;padding-left:18px;display:grid;gap:6px">
          <li>Gopinath M. is on leave all day.</li><li>Arun Kumar has 45 minutes of planned overtime, but his drain is already 78. Consider removing it.</li><li>Imran Sheikh has 30 minutes of planned overtime.</li></ul></div></div>
      </div>`;
  },
  mount() {
    const A = [[480, 630, 'w'], [630, 645, 't'], [645, 750, 'w'], [750, 795, 'l'], [795, 930, 'w'], [930, 945, 't'], [945, 1020, 'w']];
    const B = [[480, 645, 'w'], [645, 660, 't'], [660, 795, 'w'], [795, 840, 'l'], [840, 945, 'w'], [945, 960, 't'], [960, 1020, 'w']];
    const P = (m) => ((m - 480) / 600) * 100, cls = { w: 'g-work', t: 'g-tea', l: 'g-lunch' };
    const over = { 'W1-13': [1020, 1065], 'W1-04': [1020, 1050] };
    let html = '<div class="g-axis"><div></div><div>' + [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18].map((h) => `<span style="left:${P(h * 60)}%">${String(h).padStart(2, '0')}:00</span>`).join('') + '</div></div>';
    CREW.forEach((w) => {
      let bars = '';
      if (w.state === 'On leave') bars = `<div class="g-bar g-off" style="left:0;width:100%"></div><span class="small muted" style="position:absolute;left:10px;top:7px">On leave</span>`;
      else (w.group === 'A' ? A : B).forEach(([a, b, k]) => (bars += `<div class="g-bar ${cls[k]}" style="left:${P(a)}%;width:${P(b) - P(a)}%"></div>`));
      if (over[w.id]) bars += `<div class="g-bar g-over" style="left:${P(over[w.id][0])}%;width:${P(over[w.id][1]) - P(over[w.id][0])}%;"></div>`;
      html += `<div class="g-row"><div class="nm" title="${w.name}">${w.name}</div><div class="g-track">${bars}</div></div>`;
    });
    html += `<div class="g-row" style="border:0;height:30px"><div class="nm muted small">Workers on the floor</div><div class="g-track">`;
    for (let t = 480; t < 1020; t += 30) {
      let n = 14; CREW.forEach((w) => { if (w.state === 'On leave') return; (w.group === 'A' ? A : B).forEach(([a, b, k]) => { if (k !== 'w' && t >= a - 15 && t < b - 15 + 30 && t + 15 >= a && t + 15 < b) n--; }); });
      html += `<div class="h${n >= 14 ? 0 : n >= 11 ? 1 : n >= 8 ? 2 : 3}" style="position:absolute;left:${P(t)}%;width:${P(t + 30) - P(t)}%;top:3px;height:22px;text-align:center;font:12px var(--mono);line-height:22px;border:1px solid #fff;color:var(--ink)">${n}</div>`;
    }
    html += '</div></div><div class="g-lines"><i class="peak" style="left:' + P(660) + '%;width:' + (P(780) - P(660)) + '%"></i><i class="now" style="left:' + P(642) + '%"></i></div>';
    $('#gantt').innerHTML = html;
    $('#sh-move').onclick = () => toast('A comparison of the current and suggested break plan would open here.');
  },
};

Views.tracker = {
  html() {
    const rows = [
      ['J-20481', 'Peter Dsouza', 'A · F1 · 5 to Truck B', 190, 168, 'ok'], ['J-20478', 'Karthik Raman', 'B · F1 · 3 to Truck A', 142, 131, 'ok'], ['J-20477', 'Lakshmi Priya', 'C · F2 · 9 to Truck B', 288, 301, 'late'],
      ['J-20475', 'Imran Sheikh', 'A · F3 · 6 to Truck A', 312, 296, 'ok'], ['J-20474', 'Arun Kumar', 'A · F3 · 2 to Truck A', 281, 340, 'late'], ['J-20473', 'Divya N.', 'C · F1 · 4 to Truck B', 176, 160, 'ok'],
      ['J-20471', 'Mohammed Faizal', 'B · F2 · 7 to Truck A', 224, 210, 'ok'], ['J-20470', 'Suresh Babu', 'B · F1 · 9 to Truck B', 248, null, 'miss'], ['J-20469', 'Venkatachalapathy Ramanujam', 'C · F1 · 1 to Truck B', 190, 232, 'late'], ['J-20468', 'Janani Subramaniam', 'A · F2 · 4 to Truck A', 235, 229, 'ok'],
    ];
    const body = rows.map(([id, wn, route, p, a, k]) => {
      if (a == null) return `<tr class="late"><td class="mono">${id}</td><td>${wn}</td><td>${route}</td><td class="mono r">${mmss(p)}</td><td class="mono r">n/a</td><td class="r muted">n/a</td><td>${tag('Truck tag not scanned', 'bad')}</td></tr>`;
      const d = a - p;
      return `<tr class="${k === 'late' ? 'late' : ''}"><td class="mono">${id}</td><td>${wn}</td><td>${route}</td><td class="mono r">${mmss(p)}</td><td class="mono r">${mmss(a)}</td><td class="mono r ${d <= 0 ? 'neg' : 'pos'}">${d <= 0 ? '−' : '+'}${mmss(Math.abs(d))}</td><td>${k === 'ok' ? tag('On time', 'ok') : tag('Late', 'bad')}</td></tr>`;
    }).join('');
    const days = ['21 Oct', '22', '23', '24', '26', '27', '28', '29', '30', '31', '2 Nov', '3', '4 Nov'];
    const saved = [11.2, 12.8, 9.5, 14.5, 13.1, 8.8, -1.2, 12.4, 14.0, 15.2, 10.9, 13.7, 14.5];
    const bw = 560 / saved.length, ymin = -4, ymax = 18, Y = (v) => 10 + (176 * (ymax - v)) / (ymax - ymin);
    let bars = `<svg class="chart" viewBox="0 0 560 210" role="img">`;
    [-4, 0, 4, 8, 12, 16].forEach((v) => (bars += `<line class="gd" x1="36" x2="552" y1="${Y(v)}" y2="${Y(v)}"/><text x="30" y="${Y(v) + 4}" text-anchor="end">${v}</text>`));
    saved.forEach((v, i) => { const x = 40 + i * ((552 - 40) / saved.length), ww = ((552 - 40) / saved.length) * 0.6; bars += `<rect x="${x}" y="${Math.min(Y(v), Y(0))}" width="${ww}" height="${Math.abs(Y(v) - Y(0))}" fill="${v < 0 ? 'var(--bad)' : 'var(--brown)'}" rx="2"/><text x="${x + ww / 2}" y="204" text-anchor="middle">${days[i]}</text>`; });
    bars += '</svg>';
    const line = svgLines({ series: [{ color: 'var(--muted)', dash: true, data: [3.5, 3.4, 3.3, 3.6, 3.5, 3.4, 3.3, 3.5, 3.4] }, { color: 'var(--info)', data: [3.6, 3.2, 3.1, 3.7, 3.9, 3.3, 3.2, 3.4, 3.6] }], xl: ['08', '09', '10', '11', '12', '13', '14', '15', '16'], ymin: 2.5, ymax: 4.5, fmt: (v) => v.toFixed(1) });
    return `
      <div class="page-head"><div><h1>Tracker</h1><p class="sub">Every finished job, predicted time against actual time.</p></div>
        <div class="row"><div style="width:180px"><label for="t-w">Worker</label><select id="t-w"><option>All workers</option>${CREW.map((w) => `<option>${w.name}</option>`).join('')}</select></div><div style="width:150px"><label for="t-d">Day</label><select id="t-d"><option>Today</option><option>Yesterday</option><option>Last 7 days</option></select></div></div></div>
      <div class="summary"><b>212</b> jobs today · <b>187</b> on time (88%) · average <b>3.2 min</b> against <b>3.4 min</b> predicted · <b>14.5 h</b> saved against last month's average</div>
      <div class="two">
        <div class="panel"><div class="panel-h">Average job time by hour<span class="muted small">minutes</span></div><div class="panel-b">${line}${legend([['var(--muted)', 'Predicted'], ['var(--info)', 'Actual']])}</div></div>
        <div class="panel"><div class="panel-h">Time saved per day<span class="muted small">hours, against last month's average</span></div><div class="panel-b">${bars}<p class="muted small" style="margin-top:8px">Time saved is what the same kind of job averaged last month (same shelf, floor and truck) minus the actual time. The red bar on 28 Oct was the surge day.</p></div></div>
      </div>
      <div class="panel" style="margin-top:16px"><div class="panel-h">Finished jobs<span class="muted small">latest first</span></div><div class="t-wrap"><table class="t"><thead><tr><th>Job</th><th>Worker</th><th>Route</th><th class="r">Predicted</th><th class="r">Actual</th><th class="r">Difference</th><th>Result</th></tr></thead><tbody>${body}</tbody></table></div></div>`;
  },
};

Views.tomorrow = {
  mode: 'smart', extra: null,
  D: {
    smart: { rows: { 'Truck A bay': [1, 2, 3, 6, 12, 7, 4, 9, 5], 'Truck B bay': [0, 1, 2, 4, 7, 4, 3, 6, 3], 'Shelf A aisle': [1, 2, 3, 5, 8, 4, 3, 5, 2], 'Shelf B aisle': [0, 1, 2, 3, 4, 3, 2, 3, 1], 'Shelf C aisle': [0, 1, 1, 2, 3, 2, 2, 3, 1] }, finish: 980, late: 14, jam: 2, ot: 3.5, drain: 58, red: 1, gap: 4 },
    old: { rows: { 'Truck A bay': [2, 4, 7, 13, 19, 11, 6, 15, 9], 'Truck B bay': [1, 2, 4, 8, 12, 8, 5, 11, 6], 'Shelf A aisle': [2, 4, 6, 10, 14, 8, 5, 9, 4], 'Shelf B aisle': [1, 2, 4, 6, 8, 5, 4, 6, 2], 'Shelf C aisle': [1, 2, 3, 4, 6, 4, 3, 5, 2] }, finish: 1070, late: 41, jam: 5, ot: 8.0, drain: 71, red: 5, gap: 9 },
  },
  html() {
    return `
      <div class="page-head"><div><h1>Tomorrow</h1><p class="sub">Thursday 5 Nov. The twin plays out the day with 412 planned orders, the break plan and each worker's pace.</p></div>
        <div class="seg" data-seg="simmode" role="group" aria-label="Assignment method"><button data-v="smart" aria-pressed="true">Smart assignment</button><button data-v="old" aria-pressed="false">Old way (first free worker)</button></div></div>
      <div class="summary" id="tm-sum"></div>
      <div class="split">
        <div class="stack">
          <div class="panel"><div class="panel-h">Where jobs wait<span class="muted small">average minutes in queue, by hour</span></div><div class="panel-b t-wrap"><table class="t heat" id="tm-heat"></table>
            ${legend([['#F3EEE6', '0 to 2 min'], ['#F1E3BE', '3 to 5'], ['#EAC97A', '6 to 9'], ['#D9893A', '10 to 14'], ['#B3372E', '15 or more']])}</div></div>
          <div class="panel"><div class="panel-h">Jobs waiting over the day</div><div class="panel-b" id="tm-chart"></div></div>
        </div>
        <div class="stack">
          <div class="panel"><div class="panel-h">Add extra orders</div><div class="panel-b">
            <div class="field inline"><div><label for="x-n">Jobs</label><input id="x-n" type="number" value="60" min="0"></div><div><label for="x-t">Arrive at</label><select id="x-t"><option>09:00</option><option>10:00</option><option selected>11:00</option><option>12:00</option><option>14:00</option></select></div></div>
            <div class="field inline"><div><label for="x-s">Shelf</label><select id="x-s"><option>A</option><option>B</option><option>C</option></select></div><div><label for="x-tr">Truck</label><select id="x-tr"><option selected>Truck A</option><option>Truck B</option></select></div></div>
            <div class="row"><button class="btn accent" id="x-run">Run again</button><button class="btn" id="x-clear">Remove extra orders</button></div></div></div>
          <div class="panel"><div class="panel-h">Old way against smart assignment</div><div class="panel-b" style="padding:0"><table class="t" id="tm-cmp"></table></div></div>
        </div>
      </div>`;
  },
  mount() {
    const me = this;
    this.mode = 'smart'; this.extra = null;
    this.seg = (e) => { if (e.detail.seg === 'simmode') { me.mode = e.detail.value; me.paint(); } };
    document.addEventListener('seg', this.seg);
    $('#x-run').onclick = () => { me.extra = { n: Math.max(0, +$('#x-n').value || 0), h: +$('#x-t').value.slice(0, 2), shelf: $('#x-s').value, truck: $('#x-tr').value }; me.paint(); toast(`Ran again with ${me.extra.n} extra jobs at ${$('#x-t').value}`); };
    $('#x-clear').onclick = () => { me.extra = null; me.paint(); };
    this.paint();
  },
  unmount() { document.removeEventListener('seg', this.seg); },
  calc(mode) {
    const b = this.D[mode], rows = {}, n = this.extra ? this.extra.n : 0;
    Object.keys(b.rows).forEach((k) => (rows[k] = b.rows[k].slice()));
    if (this.extra) {
      const i = this.extra.h - 8, k1 = this.extra.truck + ' bay', k2 = `Shelf ${this.extra.shelf} aisle`, f = mode === 'smart' ? 1 : 1.5;
      [[k1, 1], [k2, 0.7]].forEach(([k, w]) => [[i, 1], [i + 1, 0.6], [i + 2, 0.3]].forEach(([c, a]) => { if (rows[k][c] != null) rows[k][c] += Math.round((n / 8) * w * a * f); }));
    }
    const jam = new Set(); Object.values(rows).forEach((r) => r.forEach((v, c) => { if (v >= 10) jam.add(c); }));
    return { rows, finish: b.finish + n * (mode === 'smart' ? 0.35 : 0.6), late: b.late + Math.round(n * (mode === 'smart' ? 0.2 : 0.45)), jam: Math.max(b.jam, jam.size), ot: +(b.ot + n * (mode === 'smart' ? 0.03 : 0.06)).toFixed(1), drain: Math.min(99, b.drain + Math.round(n / 12)), red: b.red + Math.round(n / 40), gap: b.gap };
  },
  paint() {
    const c = this.calc(this.mode), s = this.calc('smart'), o = this.calc('old');
    $$('.seg[data-seg=simmode] button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === this.mode)));
    $('#tm-sum').innerHTML = `Expected finish <b>${hhmm(c.finish)}</b> · <b>${c.late}</b> late jobs · <b>${c.jam}</b> jam hours · overtime <b>${c.ot} h</b> · average drain at end of day <b>${c.drain}</b>` + (this.extra ? ` · includes <b>${this.extra.n}</b> extra jobs` : '');
    const cls = (v) => (v >= 15 ? 'h4' : v >= 10 ? 'h3' : v >= 6 ? 'h2' : v >= 3 ? 'h1' : 'h0');
    $('#tm-heat').innerHTML = '<thead><tr><th></th>' + ['08', '09', '10', '11', '12', '13', '14', '15', '16'].map((h) => `<th>${h}</th>`).join('') + '</tr></thead><tbody>' + Object.entries(c.rows).map(([k, r]) => `<tr><td>${k}</td>${r.map((v) => `<td class="${cls(v)}">${v}</td>`).join('')}</tr>`).join('') + '</tbody>';
    const q = (r) => [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => Object.values(r).reduce((a, x) => a + x[i], 0) * 1.4);
    $('#tm-chart').innerHTML = svgLines({ series: [{ color: 'var(--muted)', dash: true, data: q(o.rows) }, { color: 'var(--brown)', data: q(s.rows) }], xl: ['08', '09', '10', '11', '12', '13', '14', '15', '16'], ymin: 0, ymax: Math.ceil(Math.max(...q(o.rows)) / 20) * 20, fmt: (v) => Math.round(v), markers: false }) + legend([['var(--muted)', 'Old way'], ['var(--brown)', 'Smart assignment']]);
    const row = (m, a, b) => `<tr><td>${m}</td><td class="mono r">${a}</td><td class="mono r"><b>${b}</b></td></tr>`;
    $('#tm-cmp').innerHTML = `<thead><tr><th>Measure</th><th class="r">Old way</th><th class="r">Smart</th></tr></thead><tbody>${row('Expected finish', hhmm(o.finish), hhmm(s.finish))}${row('Late jobs', o.late, s.late)}${row('Jam hours', o.jam, s.jam)}${row('Overtime', o.ot + ' h', s.ot + ' h')}${row('Average drain at end', o.drain, s.drain)}${row('Workers in red at end', o.red, s.red)}${row('Hard jobs, most minus least loaded', o.gap, s.gap)}</tbody>`;
  },
};

Views.demand = {
  html() {
    const rows = [['Electronics', 60, 90, 160, 'Medium', 'Console bundle sale on 5 Dec'], ['Toys', 35, 40, 120, 'Low', 'Holiday season from 20 Dec'], ['Clothing', 80, 20, 50, 'Medium', 'End-of-season sale'], ['Grocery', 120, 0, 15, 'High', 'No unusual signal']];
    const body = rows.map(([c, base, lo, hi, conf, why]) => `<tr><td><b>${c}</b><br><span class="muted small">normal ${base} boxes a day</span></td>
      <td style="min-width:240px"><div style="position:relative;height:10px;background:#ECE6DD;border-radius:5px;margin:8px 0 4px"><i style="position:absolute;left:${(lo / 200) * 100}%;width:${((hi - lo) / 200) * 100}%;top:0;bottom:0;background:var(--brown);border-radius:5px"></i></div><span class="mono small">+${lo} to +${hi} boxes</span></td>
      <td>${tag(conf + ' confidence', conf === 'High' ? 'ok' : conf === 'Medium' ? 'warn' : 'bad')}</td><td class="muted">${why}</td></tr>`).join('');
    const sig = [['Calendar', '5 Dec', 'Console bundle sale at a retail partner'], ['Calendar', '20 Dec', 'Holiday season starts'], ['News', 'Last 7 days', 'Coverage of a console shortage is up 3 times (12 articles)'], ['Past orders', '5 to 7 Dec last year', 'Electronics volume was 64% above normal (sample value)']];
    return `
      <div class="page-head"><div><h1>Demand watch</h1><p class="sub">Extra orders we may receive in the next 14 days, from the calendar, the news and past orders.</p></div>
        <button class="btn accent" id="dm-send">Send PS5 estimate to Surge planner</button></div>
      <div class="banner info">These are estimates, not facts. The bars show a likely range, and the confidence tag shows how much we trust it.</div>
      <div class="split">
        <div class="panel"><div class="panel-h">Expected extra boxes<span class="muted small">next 14 days</span></div><div class="t-wrap"><table class="t"><thead><tr><th>Category</th><th>Likely range</th><th>Confidence</th><th>Main reason</th></tr></thead><tbody>${body}</tbody></table></div></div>
        <div class="panel"><div class="panel-h">Signals used</div><div class="panel-b"><ul class="steps">${sig.map(([k, d, t]) => `<li class="done"><b>${t}</b><br><span class="muted small">${tag(k, 'plain')} ${d}</span></li>`).join('')}</ul></div></div>
      </div>`;
  },
  mount() { $('#dm-send').onclick = () => { toast('60 PS5 boxes sent to the Surge planner'); App.go('surge'); }; },
};

Views.surge = {
  sel: 3,
  OPT: [
    { n: 'Do nothing', room: 'Short by 40', hands: 'Short by 36', late: 38, parts: [['Late penalty (38 × $63)', 2394, 'bad']] },
    { n: 'Rearrange inside, overflow area fits 15', room: 'Short by 25', hands: 'Short by 21', late: 25, parts: [['Moving boxes inside', 40, 'amber'], ['Late penalty (25 × $63)', 1575, 'bad']] },
    { n: 'Hire 4 part-timers for the day', room: 'Short by 40', hands: 'OK', late: 40, parts: [['Hiring (4 × 8 h × $14)', 448, 'brown'], ['Late penalty (40 × $63)', 2520, 'bad']] },
    { n: 'Move 25 to Warehouse 2, use free spots and overflow', room: 'OK', hands: 'OK', late: 0, rec: true, parts: [['Transport (1 trip, 76 km × $1.10)', 84, 'info'], ['Loading and unloading (2 workers × 2 h × $12)', 48, 'amber'], ['Overflow handling', 28, 'amber']] },
    { n: 'Move all 40 extra boxes to Warehouse 2', room: 'OK', hands: 'OK', late: 0, parts: [['Transport (2 trips, 152 km × $1.10)', 167, 'info'], ['Loading and unloading', 63, 'amber']] },
    { n: 'Move 25 to Warehouse 2 and hire 2 part-timers', room: 'OK', hands: 'OK', late: 0, parts: [['Transport and handling', 160, 'info'], ['Hiring (2 × 8 h × $14)', 224, 'brown']] },
  ],
  html() {
    return `
      <div class="page-head"><div><h1>Surge planner</h1><p class="sub">Test a big batch of orders before it arrives. The planner checks room and hands, then compares the cost of each way out.</p></div></div>
      <div class="panel"><div class="panel-b"><div class="row" style="align-items:flex-end;gap:16px">
        <div style="width:200px"><label for="s-p">Product</label><input id="s-p" value="PS5 console boxes"></div>
        <div style="width:90px"><label for="s-n">Boxes</label><input id="s-n" type="number" value="60"></div>
        <div style="width:150px"><label for="s-w">Arriving at</label><select id="s-w"><option>Warehouse 1</option><option>Warehouse 2</option></select></div>
        <div style="width:160px"><label for="s-a">Arrival</label><input id="s-a" value="5 Dec, 09:00"></div>
        <div style="width:160px"><label for="s-d">Ship by</label><input id="s-d" value="6 Dec, 17:00"></div>
        <button class="btn accent" id="s-run">Check room and hands</button></div></div></div>
      <div class="two" style="margin:16px 0">
        <div class="panel"><div class="panel-h">Room ${tag('Not enough room', 'bad')}</div><div class="panel-b"><div class="row" style="justify-content:space-between"><span><b class="mono" style="font-size:20px">20</b> free spots</span><span><b class="mono" style="font-size:20px">60</b> needed</span></div>
          <div class="progress" style="height:10px"><i style="width:33%;background:var(--bad)"></i></div><p class="muted">Short by 40 spots in Warehouse 1 on 5 Dec.</p></div></div>
        <div class="panel"><div class="panel-h">Hands ${tag('Not enough hands', 'bad')}</div><div class="panel-b"><div class="row" style="justify-content:space-between"><span><b class="mono" style="font-size:20px">84</b> jobs the crew can still do</span><span><b class="mono" style="font-size:20px">120</b> needed</span></div>
          <div class="progress" style="height:10px"><i style="width:70%;background:var(--bad)"></i></div><p class="muted">60 boxes to put away and 60 to move to trucks, with the break plan and current drain levels.</p></div></div>
      </div>
      <div class="split">
        <div class="panel"><div class="panel-h">Options<span class="muted small">click a row to see its cost</span></div><div class="t-wrap"><table class="t"><thead><tr><th>Option</th><th>Room</th><th>Hands</th><th class="r">Late orders</th><th>Cost mix</th><th class="r">Total</th></tr></thead><tbody id="sg-body"></tbody></table></div>
          <div class="panel-b" style="border-top:1px solid var(--line-soft)">${legend([['var(--info)', 'Transport'], ['var(--amber)', 'Handling'], ['var(--brown)', 'Hiring'], ['var(--bad)', 'Late penalty']])}</div></div>
        <div class="stack" id="sg-side"></div>
      </div>`;
  },
  mount() { this.sel = 3; this.rows(); this.side(); $('#s-run').onclick = () => toast('Checked again. The numbers are unchanged.'); },
  tot(o) { return o.parts.reduce((a, p) => a + p[1], 0); },
  rows() {
    const col = { bad: 'var(--bad)', amber: 'var(--amber)', brown: 'var(--brown)', info: 'var(--info)' };
    $('#sg-body').innerHTML = this.OPT.map((o, i) => {
      const t = this.tot(o), ok = (v) => (v === 'OK' ? tag('OK', 'ok') : tag(v, 'bad'));
      return `<tr class="click ${o.rec ? 'rec-row' : ''} ${i === this.sel ? 'sel' : ''}" data-i="${i}"><td>${o.n}${o.rec ? '<br>' + tag('Recommended', 'rec') : ''}</td><td>${ok(o.room)}</td><td>${ok(o.hands)}</td><td class="mono r">${o.late}</td>
        <td><div class="costbar">${o.parts.map((p) => `<i style="width:${(p[1] / t) * 100}%;background:${col[p[2]]}"></i>`).join('')}</div></td><td class="mono r"><b>$${t.toLocaleString('en-US')}</b></td></tr>`;
    }).join('');
    $$('#sg-body tr').forEach((tr) => (tr.onclick = () => { this.sel = +tr.dataset.i; this.rows(); this.side(); }));
  },
  side() {
    const o = this.OPT[this.sel], t = this.tot(o), rec = this.OPT[3];
    $('#sg-side').innerHTML = `
      <div class="panel"><div class="panel-h">${o.rec ? 'Recommended: ' : ''}${o.n}</div><div class="panel-b">
        <table class="t" style="margin:-6px 0 8px">${o.parts.map((p) => `<tr><td>${p[0]}</td><td class="mono r">$${p[1].toLocaleString('en-US')}</td></tr>`).join('')}<tr><td><b>Total</b></td><td class="mono r"><b>$${t.toLocaleString('en-US')}</b></td></tr></table>
        ${o.rec ? `<p>This is the cheapest option that fits all 60 boxes with no late orders. 20 boxes go to free spots, 15 to the overflow area, and 25 go to Warehouse 2 in one truck trip.</p>` : `<p class="muted">${o.late ? `${o.late} orders would be late.` : 'No late orders.'} The recommended option is $${(t - this.tot(rec)).toLocaleString('en-US')} ${t > this.tot(rec) ? 'cheaper' : 'dearer'} than this one.</p>`}
        <div class="row" style="margin-top:12px"><button class="btn primary" id="sg-choose">Choose this option</button></div></div></div>
      <div class="panel"><div class="panel-h">Profit check</div><div class="panel-b"><dl class="kv" style="grid-template-columns:150px 1fr"><dt>Profit on 60 boxes</dt><dd class="mono">$6,300</dd><dt>Cost of this option</dt><dd class="mono">$${t.toLocaleString('en-US')}</dd><dt>Left after cost</dt><dd class="mono"><b>$${(6300 - t).toLocaleString('en-US')}</b></dd></dl>
        <p class="muted small" style="margin-top:10px">Profit per box ($105), wages, fuel and the late penalty are assumptions. Change them in Assumptions.</p></div></div>
      <div class="panel"><div class="panel-h">Warehouse 2 check</div><div class="panel-b"><p>33 free spots and 9 workers free on 5 Dec. ${tag('Can take 25 boxes', 'ok')}</p></div></div>`;
    $('#sg-choose').onclick = () => toast(`Plan saved: ${o.n}. The managers of both warehouses are notified.`);
  },
};
