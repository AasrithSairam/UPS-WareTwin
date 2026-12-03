'use strict';

const JOBS = [
  ['J-20481', 'A · F1 · 5', 'Truck B', 'Urgent', '10:50', 'Peter Dsouza', 'Ongoing'],
  ['J-20472', 'B · F3 · 4', 'Truck A', 'Urgent', '10:38', 'Vignesh Prabhu', 'Late'],
  ['J-20486', 'B · F1 · 1', 'Truck B', 'Urgent', '11:05', 'Venkatachalapathy Ramanujam', 'Assigned'],
  ['J-20476', 'B · F2 · 8', 'Truck A', 'Normal', '11:00', 'Karthik Raman', 'Ongoing'],
  ['J-20479', 'C · F3 · 2', 'Truck B', 'Normal', '11:30', 'Lakshmi Priya', 'Ongoing'],
  ['J-20483', 'C · F1 · 6', 'Truck B', 'Normal', '11:15', 'Divya N.', 'Ongoing'],
  ['J-20484', 'A · F2 · 2', 'Truck A', 'Normal', '11:45', '', 'Unassigned'],
  ['J-20487', 'A · F1 · 8', 'Truck A', 'Normal', '12:00', 'Mohammed Faizal', 'Assigned'],
  ['J-20489', 'B · F2 · 5', 'Truck B', 'Normal', '12:15', '', 'Unassigned'],
  ['J-20480', 'A · F3 · 9', 'Truck A', 'Low', '13:30', 'Arun Kumar', 'Ongoing'],
  ['J-20485', 'C · F2 · 10', 'Truck B', 'Low', '14:00', '', 'Unassigned'],
  ['J-20488', 'C · F3 · 7', 'Truck A', 'Low', '15:30', 'Anitha Rajendran', 'Assigned'],
];
const FREE_IN = { 'W1-07': 1.3, 'W1-02': 4, 'W1-11': 3, 'W1-04': 0, 'W1-09': 3.5, 'W1-13': 3, 'W1-05': 0.8, 'W1-01': 5, 'W1-03': 2.5, 'W1-06': 2.2, 'W1-10': 2, 'W1-12': 1.2, 'W1-14': 0.5, 'W1-15': 4 };
const ZR = { A: -7.1, B: -2.1, C: 7.1 };

function jobCalc(f, w) {
  const x = 6 + (f.box - 0.5) * 2.2, zr = ZR[f.shelf], aisle = zr < 0 ? -4.5 : 4.5, zt = f.truck === 'Truck A' ? -4.5 : 4.5;
  const units = Math.abs(zr - aisle) + (x - 4) + (aisle === zt ? 0 : 9) + 5.4;
  const dist = Math.round(units * 6.33);
  const idx = f.floor - 1;
  const drainF = 1 + Math.max(0, w.drain - 40) * 0.004;
  const sec = Math.round((69 + idx * 60 + dist / 1.35) * w.fp[idx] * drainF);
  return { dist, sec };
}
function suggest(f) {
  const pool = CREW.filter((w) => w.state !== 'On leave' && w.drain < 70).map((w) => Object.assign({ w, free: FREE_IN[w.id] }, jobCalc(f, w)));
  let ranked, reason;
  if (f.pri === 'Urgent') {
    const soon = pool.filter((c) => c.free <= 2).sort((a, b) => a.sec - b.sec);
    ranked = soon.concat(pool.filter((c) => c.free > 2).sort((a, b) => a.sec - b.sec));
    const faster = pool.filter((c) => c.sec < soon[0].sec).sort((a, b) => a.sec - b.sec)[0];
    reason = `Fastest on floor ${f.floor} jobs among workers free within 2 minutes.` + (faster ? ` ${faster.w.name} is faster but busy for ${faster.free} more minutes.` : '');
  } else if (f.pri === 'Low') {
    ranked = pool.filter((c) => c.free <= 6 && c.w.drain < 60).sort((a, b) => b.sec - a.sec);
    reason = 'Slowest worker who still finishes before the deadline. This keeps the faster workers free for urgent jobs.';
  } else {
    ranked = pool.filter((c) => c.free <= 3).sort((a, b) => a.sec - b.sec).slice(0, 5).sort((a, b) => a.w.drain - b.w.drain);
    reason = 'Among the five quickest available workers, the one with the lowest drain. This spreads the work evenly.';
  }
  return { pick: ranked[0], alts: ranked.slice(1, 3), reason };
}
const priTag = (p) => (p === 'Urgent' ? tag('Urgent', 'bad') : p === 'Low' ? tag('Low', 'plain') : tag('Normal', 'info'));
const statusTag = (s) => ({ Ongoing: tag('Ongoing', 'info'), Late: tag('Late by 4 min', 'bad'), Assigned: tag('Assigned', 'plain'), Unassigned: tag('Unassigned', 'warn'), Done: tag('Done', 'ok') }[s]);

Views.jobs = {
  filter: 'all', selected: 'J-20481', nextId: 20490, form: { shelf: 'A', floor: 1, box: 5, truck: 'Truck B', pri: 'Urgent', deadline: '10:55', cat: 'Electronics' },
  html() {
    return `
      <div class="page-head"><div><h1>Job desk</h1><p class="sub">Create jobs, see who they are going to, and accept or change the suggestion.</p></div></div>
      <div class="summary" id="jd-sum"></div>
      <div class="split">
        <div class="panel">
          <div class="panel-h"><div class="seg" data-seg="jobfilter" role="group" aria-label="Filter jobs">
            <button data-v="all" aria-pressed="true">All</button><button data-v="Urgent" aria-pressed="false">Urgent</button><button data-v="Late" aria-pressed="false">Late</button><button data-v="Unassigned" aria-pressed="false">Unassigned</button></div>
            <span class="muted small" id="jd-count"></span></div>
          <div class="t-wrap"><table class="t"><thead><tr><th>Job</th><th>From</th><th>To</th><th>Priority</th><th>Deadline</th><th>Assigned to</th><th>Status</th></tr></thead><tbody id="jd-body"></tbody></table></div>
        </div>
        <div class="stack">
          <div class="panel"><div class="panel-h">New job</div><div class="panel-b">
            <div class="field inline"><div><label for="f-shelf">Shelf</label><select id="f-shelf"><option>A</option><option>B</option><option>C</option></select></div>
              <div><label for="f-floor">Floor</label><select id="f-floor"><option>1</option><option>2</option><option>3</option></select></div></div>
            <div class="field inline"><div><label for="f-box">Box number</label><input id="f-box" type="number" min="1" max="10" value="5"></div>
              <div><label for="f-truck">Truck</label><select id="f-truck"><option>Truck A</option><option selected>Truck B</option></select></div></div>
            <div class="field"><span class="lbl">Priority</span><label class="opt"><input type="radio" name="pri" value="Urgent" checked> Urgent</label><label class="opt"><input type="radio" name="pri" value="Normal"> Normal</label><label class="opt"><input type="radio" name="pri" value="Low"> Low</label></div>
            <div class="field inline"><div><label for="f-dl">Deadline</label><input id="f-dl" type="time" value="10:55"></div>
              <div><label for="f-cat">Product category</label><select id="f-cat"><option>Electronics</option><option>Toys</option><option>Clothing</option><option>Grocery</option></select></div></div>
            <div class="row"><button class="btn accent" id="getSug">Get suggestion</button><button class="btn" id="addMany">Add extra orders</button></div>
            <div id="bulk" hidden style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line-soft)">
              <div class="field inline"><div><label for="b-n">Number of jobs</label><input id="b-n" type="number" value="40" min="1"></div><div><label for="b-t">Arriving at</label><input id="b-t" type="time" value="11:30"></div></div>
              <div class="muted small" style="margin-bottom:8px">Extra orders are placed on the next free shelf spots and appear in Tomorrow if the date is tomorrow.</div>
              <button class="btn" id="bulkGo">Add 40 jobs as Normal</button>
            </div>
          </div></div>
          <div id="sug"></div>
        </div>
      </div>`;
  },
  mount(root) {
    const me = this;
    this.filter = 'all';
    $('#addMany', root).onclick = () => { const b = $('#bulk'); b.hidden = !b.hidden; };
    $('#bulkGo', root).onclick = () => { toast('40 jobs added for 11:30. Open Tomorrow to see their effect.'); $('#bulk').hidden = true; };
    $('#getSug', root).onclick = () => me.readForm();
    this.seg = (e) => { if (e.detail.seg === 'jobfilter') { me.filter = e.detail.value; me.rows(); } };
    document.addEventListener('seg', this.seg);
    this.readForm(true); this.rows();
  },
  unmount() { document.removeEventListener('seg', this.seg); },
  readForm(quiet) {
    const g = (id) => $(id).value, pri = $('input[name=pri]:checked').value;
    this.form = { shelf: g('#f-shelf'), floor: +g('#f-floor'), box: Math.min(10, Math.max(1, +g('#f-box') || 1)), truck: g('#f-truck'), pri, deadline: g('#f-dl'), cat: g('#f-cat') };
    this.suggestion();
    if (!quiet) toast('Suggestion updated');
  },
  suggestion() {
    const f = this.form, s = suggest(f), p = s.pick, c = jobCalc(f, p.w);
    const alt = s.alts.map((a) => `<tr><td>${a.w.name}</td><td class="mono">${mmss(a.sec)}</td><td class="mono">${a.free ? 'in ' + a.free + ' min' : 'now'}</td><td>${drainBar(a.w.drain)}</td></tr>`).join('');
    $('#sug').innerHTML = `
      <div class="panel"><div class="panel-h">Suggestion<span class="muted small">for J-${this.nextId}</span></div><div class="panel-b">
        <div class="row" style="margin-bottom:4px"><b style="font-size:16px">${p.w.name}</b><span class="mono muted small">${p.w.id}</span>${tag(p.w.type, 'plain')}</div>
        <dl class="kv" style="margin:10px 0 12px"><dt>Predicted time</dt><dd class="mono">${mmss(c.sec)}</dd><dt>Distance</dt><dd class="mono">${c.dist} m</dd>
          <dt>Drain</dt><dd>${drainBar(p.w.drain)}</dd><dt>Free</dt><dd>${p.free ? 'in about ' + p.free + ' min' : 'now'}</dd></dl>
        <p class="muted" style="margin-bottom:12px">${s.reason}</p>
        <div class="row"><button class="btn primary" id="accept">Accept</button><button class="btn" id="other">Choose someone else</button></div>
        <details style="margin-top:14px"><summary class="small muted" style="cursor:pointer">Other options</summary>
          <table class="t" style="margin-top:6px"><thead><tr><th>Worker</th><th>Predicted</th><th>Free</th><th>Drain</th></tr></thead><tbody>${alt}</tbody></table></details>
      </div></div>`;
    $('#accept').onclick = () => {
      JOBS.unshift([`J-${this.nextId}`, `${f.shelf} · F${f.floor} · ${f.box}`, f.truck, f.pri, f.deadline, p.w.name, 'Assigned']);
      toast(`J-${this.nextId} assigned to ${p.w.name}. It now shows on their phone.`); this.nextId++; this.rows(); $('#jd-sum') && this.sum();
    };
    $('#other').onclick = () => toast('A list of all free workers would open here.');
  },
  sum() {
    const open = JOBS.length, urg = JOBS.filter((j) => j[3] === 'Urgent').length, late = JOBS.filter((j) => j[6] === 'Late').length, un = JOBS.filter((j) => j[6] === 'Unassigned').length;
    $('#jd-sum').innerHTML = `<b>${open}</b> open jobs · <b>${urg}</b> urgent · <b>${late}</b> late · <b>${un}</b> without a worker`;
  },
  rows() {
    const f = this.filter, list = JOBS.filter((j) => f === 'all' || j[3] === f || j[6] === f);
    $('#jd-body').innerHTML = list.length ? list.map((j) => `<tr class="click ${j[6] === 'Late' ? 'late' : ''} ${j[0] === this.selected ? 'sel' : ''}" data-id="${j[0]}">
      <td class="mono">${j[0]}</td><td class="mono">${j[1]}</td><td>${j[2]}</td><td>${priTag(j[3])}</td><td class="mono">${j[4]}</td><td>${j[5] || '<span class="muted">Not assigned</span>'}</td><td>${statusTag(j[6])}</td></tr>`).join('')
      : `<tr><td colspan="7"><div class="empty">No jobs match this filter.</div></td></tr>`;
    $$('#jd-body tr.click').forEach((tr) => (tr.onclick = () => { this.selected = tr.dataset.id; this.rows(); }));
    $('#jd-count').textContent = `${list.length} of ${JOBS.length}`;
    this.sum();
  },
};

Views.crew = {
  sel: 'W1-07',
  html() {
    return `
      <div class="page-head"><div><h1>Crew</h1><p class="sub">Pace, drain and fair share for every worker in Warehouse 1.</p></div></div>
      <div class="crew">
        <div class="panel clist"><table class="t"><thead><tr><th>Worker</th><th>Pace type</th><th>Drain</th></tr></thead><tbody id="cr-body"></tbody></table></div>
        <div class="stack" id="cr-prof"></div>
      </div>`;
  },
  mount() { this.list(); this.profile(); },
  list() {
    $('#cr-body').innerHTML = CREW.map((w) => `<tr class="click ${w.id === this.sel ? 'sel' : ''}" data-id="${w.id}"><td>${w.name}<br><span class="mono muted small">${w.id}</span></td><td>${tag(w.type, 'plain')}</td><td>${w.state === 'On leave' ? '<span class="muted small">On leave</span>' : drainBar(w.drain)}</td></tr>`).join('');
    $$('#cr-body tr').forEach((tr) => (tr.onclick = () => { this.sel = tr.dataset.id; this.list(); this.profile(); }));
  },
  profile() {
    const w = crewById(this.sel), present = CREW.filter((x) => x.state !== 'On leave'), avgHard = present.reduce((a, x) => a + x.hard, 0) / present.length;
    const breaks = w.group === 'A' ? ['10:30 to 10:45', '12:30 to 13:15', '15:30 to 15:45'] : ['10:45 to 11:00', '13:15 to 14:00', '15:45 to 16:00'];
    const total = w.drain + 3, jobsPart = Math.round(total * 0.7), hardPart = total - jobsPart;
    const dcl = drainClass(w.drain), mk = (v) => v * 100 + '%';
    const floorRows = w.fp.map((v, i) => `<div class="hb"><span>Floor ${i + 1}</span><div class="tr"><i style="width:${(v / 1.4) * 100}%"></i><b style="left:${(1 / 1.4) * 100}%"></b></div><span class="v">${v.toFixed(2)}</span></div>`).join('');
    const top = [...present].sort((a, b) => b.hard - a.hard).slice(0, 6);
    const fair = top.map((x) => { const over = x.hard / avgHard - 1; return `<div class="hb" style="grid-template-columns:150px 1fr 120px"><span>${x.name.length > 20 ? x.name.slice(0, 18) + '…' : x.name}</span><div class="tr"><i style="width:${(x.hard / 12) * 100}%;background:${over > 1 ? 'var(--bad)' : over > 0.25 ? 'var(--warn)' : 'var(--brown)'}"></i><b style="left:${(avgHard / 12) * 100}%"></b></div><span class="v">${x.hard} ${over > 1 ? tag('Review', 'bad') : over > 0.25 ? tag('Above avg', 'warn') : ''}</span></div>`; }).join('');
    $('#cr-prof').innerHTML = `
      <div class="panel"><div class="panel-h"><span>${w.name} <span class="mono muted small" style="margin-left:6px">${w.id}</span></span><span class="row">${stateTag(w.state)}${tag(w.type, 'plain')}</span></div>
        <div class="panel-b"><div class="two">
          <dl class="kv"><dt>Age</dt><dd>${w.age}</dd><dt>Warehouse</dt><dd>Warehouse 1, break group ${w.group}</dd><dt>Average job time</dt><dd class="mono">${w.avg.toFixed(1)} min</dd>
            <dt>Pace score</dt><dd><span class="mono">${w.pace.toFixed(2)}</span> <span class="muted small">below 1.00 is faster than expected</span></dd><dt>Jobs today</dt><dd>${w.jobs} <span class="muted small">(${w.ontime} on time)</span></dd><dt>Hard jobs today</dt><dd>${w.hard} <span class="muted small">(team average ${avgHard.toFixed(1)})</span></dd></dl>
          <dl class="kv"><dt>Tea break</dt><dd class="mono">${breaks[0]}</dd><dt>Lunch</dt><dd class="mono">${breaks[1]}</dd><dt>Tea break</dt><dd class="mono">${breaks[2]}</dd><dt>Pace type</dt><dd>${PACE_NOTES[w.type]}</dd></dl>
        </div><p class="muted small" style="margin-top:12px">Age is shown for reference only. It is not used to assign jobs or to calculate pace.</p></div></div>
      <div class="two">
        <div class="panel"><div class="panel-h">Drain meter<span class="muted small">0 to 100</span></div><div class="panel-b">
          ${w.state === 'On leave' ? '<div class="empty">On leave today. No drain recorded.</div>' : `
          <div class="meter"><i style="width:${w.drain}%;background:var(--${dcl})"></i><span class="th" style="left:40%"><em>40</em></span><span class="th" style="left:70%"><em>70</em></span><span class="val" style="left:${Math.max(4, Math.min(96, w.drain))}%">${w.drain}</span></div>
          <div class="row" style="margin:10px 0">${tag(dcl === 'ok' ? 'Green' : dcl === 'warn' ? 'Amber' : 'Red', dcl)}<span class="muted">${dcl === 'ok' ? 'Can take any job.' : dcl === 'warn' ? 'Prefer lighter jobs soon.' : 'No hard jobs until after a break.'}</span></div>
          <dl class="kv" style="grid-template-columns:150px 1fr"><dt>Start of day</dt><dd class="mono">+10</dd><dt>Jobs and walking</dt><dd class="mono">+${jobsPart}</dd><dt>Floor 3 and heavy boxes</dt><dd class="mono">+${hardPart}</dd><dt>Tea break and rest</dt><dd class="mono">−13</dd></dl>`}
        </div></div>
        <div class="panel"><div class="panel-h">Pace by floor<span class="muted small">lower is faster</span></div><div class="panel-b"><div class="bars">${floorRows}</div><p class="muted small" style="margin-top:12px">The line marks 1.00, the expected time for that kind of job.</p></div></div>
      </div>
      <div class="panel"><div class="panel-h">Fair share of hard jobs<span class="muted small">this week, floor 3 and heavy boxes</span></div><div class="panel-b"><div class="bars">${fair}</div>
        <p class="muted small" style="margin-top:12px">The line is the team average. The assigner skips people above 70 drain and rotates floor 3 jobs, and anyone far above average is flagged for review.</p></div></div>`;
  },
};

Views.phone = {
  state: 'idle', timer: null, sec: 0,
  html() {
    return `
      <div class="page-head"><div><h1>Worker phone</h1><p class="sub">What a worker sees. Use the buttons on the phone, or jump to a state below.</p></div>
        <div class="seg" data-seg="pstate" role="group" aria-label="Phone state"><button data-v="idle" aria-pressed="true">Not started</button><button data-v="run" aria-pressed="false">Ongoing</button><button data-v="done" aria-pressed="false">Done</button></div></div>
      <div class="phone-wrap">
        <div class="stagebg"><div class="phone"><div class="pscreen" id="ps">
          <div class="p-top"><div class="nm"><b>Peter Dsouza</b><small class="mono">W1-07</small></div>
            <div class="p-drain"><span>Drain 42</span><div class="drain ok"><i style="width:42%"></i></div><span></span></div></div>
          <div class="pstate on" data-s="idle">
            <div class="p-body"><div class="pcard"><div class="row" style="justify-content:space-between"><span class="id">J-20490</span>${tag('Urgent', 'bad')}</div>
              <dl class="kv"><dt>From</dt><dd>Shelf A, floor 1, box 5</dd><dt>To</dt><dd>Truck B</dd><dt>Distance</dt><dd class="mono">183 m</dd><dt>Predicted</dt><dd class="mono">3:10</dd><dt>Deadline</dt><dd class="mono">10:55</dd></dl></div>
              <p class="muted" style="font-size:15px">Walk to the shelf and tap the NFC tag on the box to start the timer.</p></div>
            <div class="p-foot"><button class="p-btn" data-act="box">Scan box tag</button></div></div>
          <div class="pstate" data-s="run">
            <div class="p-body"><div class="row" style="justify-content:space-between"><span class="mono" style="font-weight:600">J-20490</span>${tag('Ongoing', 'info')}</div>
              <div class="p-timer" id="p-timer">0:00</div><div class="progress"><i id="p-prog" style="width:0"></i></div>
              <div class="row" style="justify-content:space-between;font-size:15px"><span class="muted">Predicted <span class="mono">3:10</span></span><span class="muted mono">183 m</span></div>
              <div class="pcard" style="margin-top:6px"><b>Shelf A, floor 1, box 5</b><br><span class="muted">to Truck B</span></div>
              <p class="muted" style="font-size:15px">Take the box to the truck and tap the tag on the truck to stop the timer.</p></div>
            <div class="p-foot"><button class="p-btn" data-act="truck">Scan truck tag</button><button class="p-btn plain" data-act="problem">Report a problem</button></div></div>
          <div class="pstate" data-s="done">
            <div class="p-body"><div style="text-align:center;padding-top:10px"><svg width="46" height="46" viewBox="0 0 46 46" aria-hidden="true"><circle cx="23" cy="23" r="21" fill="#E4F0E8" stroke="#2F7D4F" stroke-width="2"/><path d="M13 24l7 7 13-14" fill="none" stroke="#2F7D4F" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>
              <div class="p-timer" style="padding-top:8px">2:48</div><div class="muted" style="font-size:15px">Predicted 3:10</div><div style="margin-top:10px">${tag('22 seconds faster', 'ok')}</div></div>
              <div class="pcard"><dl class="kv" style="margin:0;grid-template-columns:110px 1fr"><dt>Today</dt><dd>15 jobs</dd><dt>On time</dt><dd>13 of 15</dd><dt>Time saved</dt><dd class="mono">3:42</dd></dl></div></div>
            <div class="p-foot"><button class="p-btn plain" data-act="next">Next job</button></div></div>
          <div class="p-read" id="p-read" hidden><div>Reading tag<br><span class="small" style="color:#D9C7B5">Hold the phone still</span></div></div>
        </div></div></div>
        <div class="stack">
          <div class="panel"><div class="panel-h">How a job flows</div><div class="panel-b"><ol class="steps" id="p-steps">
            <li data-i="0">Manager assigns the job on the laptop</li><li data-i="1">Phone shows it as Not started, with distance and predicted time</li><li data-i="2">Worker taps the box tag, the timer starts</li><li data-i="3">Worker taps the truck tag, the timer stops</li><li data-i="4">Result is saved in the Tracker, drain and pace update</li></ol></div></div>
          <div class="panel"><div class="panel-h">Design notes</div><div class="panel-b"><ul style="margin:0;padding-left:18px;display:grid;gap:6px">
            <li>One main action per screen, in a 58 px high button at the bottom, reachable with a thumb.</li><li>Large text and high contrast for noisy, bright floors.</li><li>The drain level is always visible, but never blocks work.</li><li>Status words carry the meaning, colour only supports them.</li></ul></div></div>
        </div>
      </div>`;
  },
  mount(root) {
    const me = this;
    this.show('idle');
    $('#ps', root).addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const a = b.dataset.act;
      if (a === 'box') me.read(() => me.show('run'));
      else if (a === 'truck') me.read(() => me.show('done'));
      else if (a === 'next') me.show('idle');
      else toast('A short form for reporting a problem would open here.');
    });
    this.seg = (e) => { if (e.detail.seg === 'pstate') me.show(e.detail.value); };
    document.addEventListener('seg', this.seg);
  },
  unmount() { clearInterval(this.timer); document.removeEventListener('seg', this.seg); },
  setArg(a) { if (['idle', 'run', 'done'].includes(a)) this.show(a); },
  read(fn) { const r = $('#p-read'); r.hidden = false; setTimeout(() => { r.hidden = true; fn(); }, 800); },
  show(s) {
    this.state = s; clearInterval(this.timer);
    $$('.pstate').forEach((p) => p.classList.toggle('on', p.dataset.s === s));
    $$('#p-steps li').forEach((li) => li.className = { idle: +li.dataset.i < 2 ? 'done' : +li.dataset.i === 2 ? 'now' : '', run: +li.dataset.i < 3 ? 'done' : +li.dataset.i === 3 ? 'now' : '', done: 'done' }[s]);
    $$('.seg[data-seg=pstate] button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === s)));
    if (s === 'run') {
      this.sec = 0; $('#p-timer').textContent = '0:00'; $('#p-prog').style.width = '0';
      this.timer = setInterval(() => { this.sec++; $('#p-timer').textContent = mmss(this.sec); $('#p-prog').style.width = Math.min(100, (this.sec / 190) * 100) + '%'; }, 1000);
    }
  },
};
