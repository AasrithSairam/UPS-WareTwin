'use strict';

Views.login = {
  role: 'manager',
  html() {
    return `
      <div class="login">
        <div class="login-l">
          <div class="brand" style="padding:0"><div><b>WareTwin</b><span>Chennai hub</span></div></div>
          <div><h1>Know the day before it starts.</h1><p>Live tracking of every box, fair job assignment, and planning for busy days across both warehouses.</p></div>
          <span class="small" style="color:#BFAE9E">Internal tool. For authorised staff only.</span>
        </div>
        <div class="login-r"><form class="login-box" id="lg-form" autocomplete="off">
          <h2>Sign in</h2><p class="muted" style="margin-bottom:18px">Use your employee ID.</p>
          <div class="field"><span class="lbl">I am a</span><div class="seg" data-seg="role" role="group" aria-label="Role"><button type="button" data-v="manager" aria-pressed="true">Manager</button><button type="button" data-v="worker" aria-pressed="false">Worker</button></div></div>
          <div class="field"><label for="lg-id">Employee ID</label><input id="lg-id" value="MGR-0412"></div>
          <div class="field"><label for="lg-pw">Password</label><input id="lg-pw" type="password" value="password"></div>
          <button class="btn primary" style="width:100%;padding:9px" id="lg-go">Sign in</button>
          <p class="muted small" id="lg-help" style="margin-top:14px">Workers sign in on their phone and go straight to their current job.</p>
        </form></div>
      </div>`;
  },
  mount(root) {
    const me = this;
    this.seg = (e) => { if (e.detail.seg === 'role') { me.role = e.detail.value; $('#lg-id').value = me.role === 'manager' ? 'MGR-0412' : 'W1-07'; } };
    document.addEventListener('seg', this.seg);
    $('#lg-form', root).onsubmit = (e) => { e.preventDefault(); document.removeEventListener('seg', me.seg); App.go(me.role === 'manager' ? 'map' : 'phone'); };
  },
  unmount() { document.removeEventListener('seg', this.seg); },
};

Views.model = {
  html() {
    const imp = [['Floor', 28], ['Walking distance', 24], ['Worker pace', 17], ['People at the same shelf', 11], ['Drain', 9], ['Time of day', 7], ['Box weight', 4]];
    return `
      <div class="page-head"><div><h1>Data and model</h1><p class="sub">The job-time model learns from past scans. It predicts how long each job will take.</p></div>
        <div class="row"><button class="btn" id="md-up">Upload Excel</button><button class="btn accent" id="md-train">Train again</button></div></div>
      <div class="two">
        <div class="panel"><div class="panel-h">Training data</div><div class="panel-b">
          <dl class="kv"><dt>File</dt><dd class="mono">warehouse_month_data.xlsx</dd><dt>Period</dt><dd>30 Sep to 29 Oct (30 days)</dd><dt>Jobs</dt><dd class="mono">26,418 <span class="muted small">(13,102 in W1, 13,316 in W2)</span></dd><dt>Workers</dt><dd>30</dd><dt>Last trained</dt><dd id="md-last">2 Nov, 14:05</dd><dt>Status</dt><dd id="md-stat">${tag('Up to date', 'ok')}</dd></dl>
          <div class="progress" id="md-bar" style="height:8px;margin-top:14px" hidden><i style="width:0"></i></div>
          <p class="muted small" style="margin-top:12px">New NFC taps are added to this data every day. Age is not used by the model.</p></div></div>
        <div class="panel"><div class="panel-h">How accurate is it</div><div class="panel-b">
          <div class="bars" style="gap:14px"><div class="hb" style="grid-template-columns:150px 1fr 56px"><span>Simple average</span><div class="tr"><i style="width:96%;background:var(--muted)"></i></div><span class="v">96 s</span></div>
            <div class="hb" style="grid-template-columns:150px 1fr 56px"><span>WareTwin model</span><div class="tr"><i style="width:41%"></i></div><span class="v">41 s</span></div></div>
          <p class="muted" style="margin-top:14px">Average error on the last 7 days, which were kept out of training. The simple average uses only the floor.</p></div></div>
      </div>
      <div class="two" style="margin-top:16px">
        <div class="panel"><div class="panel-h">What affects job time most</div><div class="panel-b"><div class="bars">${imp.map(([n, v]) => `<div class="hb" style="grid-template-columns:170px 1fr 44px"><span>${n}</span><div class="tr"><i style="width:${(v / 30) * 100}%"></i></div><span class="v">${v}%</span></div>`).join('')}</div></div></div>
        <div class="panel"><div class="panel-h">Training log</div><div class="panel-b"><ul class="steps">
          <li class="done"><b>Model trained</b><span class="tm">2 Nov 14:05</span><br><span class="muted small">26,418 jobs, error 41 s on held-out week</span></li>
          <li class="done"><b>Data uploaded</b><span class="tm">2 Nov 13:58</span><br><span class="muted small">warehouse_month_data.xlsx, 0 rows rejected</span></li>
          <li class="done"><b>Check</b><span class="tm">2 Nov 13:58</span><br><span class="muted small">14 rows had no truck scan time and were filled from the next scan</span></li></ul></div></div>
      </div>`;
  },
  mount() {
    $('#md-up').onclick = () => toast('A file picker for an Excel file would open here.');
    $('#md-train').onclick = () => {
      const bar = $('#md-bar'), i = $('i', bar), st = $('#md-stat'); bar.hidden = false; st.innerHTML = tag('Training', 'info'); let p = 0;
      const t = setInterval(() => { p += 7; i.style.width = Math.min(p, 100) + '%'; if (p >= 100) { clearInterval(t); bar.hidden = true; st.innerHTML = tag('Up to date', 'ok'); $('#md-last').textContent = 'Just now'; toast('Training finished. Error on the held-out week: 40 s'); } }, 140);
    };
  },
};

Views.settings = {
  html() {
    const f = (id, label, val, unit) => `<div class="field"><label for="${id}">${label}</label><div class="row" style="flex-wrap:nowrap"><input id="${id}" value="${val}" style="max-width:140px" class="mono"><span class="muted">${unit}</span></div></div>`;
    return `
      <div class="page-head"><div><h1>Assumptions</h1><p class="sub">Every money value and drain weight the planner uses. Change them here, and the numbers update everywhere.</p></div>
        <div class="row"><button class="btn" id="st-reset">Reset to defaults</button><button class="btn primary" id="st-save">Save changes</button></div></div>
      <div class="banner">All money values are assumptions until real figures are provided.</div>
      <div class="three">
        <div class="panel"><div class="panel-h">Money</div><div class="panel-b">
          ${f('a1', 'Part-timer wage', '14', 'per hour')}${f('a2', 'Regular handling wage', '12', 'per hour')}${f('a3', 'Transport cost', '1.10', 'per km')}${f('a4', 'Distance between warehouses', '38', 'km one way')}${f('a5', 'Truck capacity', '30', 'boxes')}${f('a6', 'Late order penalty', '63', 'per order')}${f('a7', 'Profit per PS5 box', '105', 'per box')}</div></div>
        <div class="panel"><div class="panel-h">Drain meter</div><div class="panel-b">
          ${f('d1', 'Points per job', '2', 'points')}${f('d2', 'Floor 2 multiplier', '1.5', '×')}${f('d3', 'Floor 3 multiplier', '2', '×')}${f('d4', 'Heavy box (over 15 kg)', '+1', 'point')}${f('d5', 'Long walk (over 100 m)', '+1', 'point')}${f('d6', 'Amber above', '40', 'points')}${f('d7', 'Red above', '70', 'points')}</div></div>
        <div class="panel"><div class="panel-h">Recovery and breaks</div><div class="panel-b">
          ${f('r1', 'Tea break', '−8', 'points')}${f('r2', 'Lunch', '−20', 'points')}${f('r3', 'Rest between jobs', '−0.15', 'points per minute')}${f('r4', 'Tea break length', '15', 'minutes')}${f('r5', 'Lunch length', '45', 'minutes')}${f('r6', 'Break groups', '2', 'groups')}</div></div>
      </div>`;
  },
  mount() { $('#st-save').onclick = () => toast('Assumptions saved. Plans and costs will use the new values.'); $('#st-reset').onclick = () => toast('Defaults restored'); },
};

Views.guide = {
  html() {
    const sw = [['Page background', '#F6F3EE'], ['Panel', '#FFFFFF'], ['Border', '#DDD5CA'], ['Text', '#2A211B'], ['Muted text', '#6B6058'], ['Primary brown', '#3B2A20'], ['Brown, hover', '#54392B'], ['Accent amber', '#E0A526'], ['Success', '#2F7D4F'], ['Warning', '#B7791F'], ['Danger', '#B3372E'], ['Info', '#2F6690']];
    const rt = ['#2F6690', '#B3372E', '#2F7D4F', '#7A4FA0', '#C0661A'];
    return `
      <div class="page-head"><div><h1>Style guide</h1><p class="sub">The small set of rules every screen follows. Use it to rebuild the design in Figma.</p></div></div>
      <div class="stack">
        <div class="panel"><div class="panel-h">Colour</div><div class="panel-b"><div class="swatches">${sw.map(([n, c]) => `<div class="sw"><i style="background:${c}"></i><div><b>${n}</b><span>${c}</span></div></div>`).join('')}</div>
          <h3 style="margin:18px 0 8px">Worker route colours</h3><div class="swatches">${rt.map((c, i) => `<div class="sw"><i style="background:${c}"></i><div><b>Route ${i + 1}</b><span>${c}</span></div></div>`).join('')}</div>
          <p class="muted small" style="margin-top:12px">Status is always shown with a word as well as a colour. The amber accent is used for one main action per screen.</p></div></div>
        <div class="two">
          <div class="panel"><div class="panel-h">Type</div><div class="panel-b" style="display:grid;gap:10px">
            <div style="font-size:28px;font-weight:600;line-height:1.2">28 · Page title on the phone</div><div style="font-size:20px;font-weight:600">20 · Page title</div><div style="font-size:16px;font-weight:600">16 · Panel heading</div><div>14 · Body text and table cells</div><div class="small muted">12 · Labels and hints</div>
            <div class="mono" style="font-size:16px">J-20481  10:42:07  183 m  3:10</div><p class="muted small">IBM Plex Sans for text. IBM Plex Mono for IDs, times and numbers. Sentence case everywhere.</p></div></div>
          <div class="panel"><div class="panel-h">Buttons and tags</div><div class="panel-b" style="display:grid;gap:14px">
            <div class="row"><button class="btn primary">Accept</button><button class="btn">Choose someone else</button><button class="btn accent">Run again</button><button class="btn" disabled>Disabled</button></div>
            <div class="row">${tag('Urgent', 'bad')}${tag('Normal', 'info')}${tag('Low')}${tag('On time', 'ok')}${tag('Unassigned', 'warn')}${tag('Recommended', 'rec')}</div>
            <p class="muted small">Radius 4 px on buttons and inputs, 6 px on panels, 1 px borders, almost no shadows.</p></div></div>
        </div>
        <div class="two">
          <div class="panel"><div class="panel-h">Drain meter</div><div class="panel-b" style="display:grid;gap:12px">${[[22, 'Green'], [55, 'Amber'], [78, 'Red']].map(([v, t]) => `<div class="row" style="flex-wrap:nowrap"><div style="flex:1">${drainBar(v)}</div>${tag(t, drainClass(v))}</div>`).join('')}<p class="muted small">Green below 40, amber from 40 to 70, red above 70.</p></div></div>
          <div class="panel"><div class="panel-h">Form field and banner</div><div class="panel-b"><div class="field"><label for="g1">Box number</label><input id="g1" value="5"></div><div class="banner" style="margin:0">Arun Kumar has a drain of 78. Give him no more floor 3 jobs for now.</div></div></div>
        </div>
        <div class="panel"><div class="panel-h">Table</div><div class="t-wrap"><table class="t"><thead><tr><th>Job</th><th>From</th><th>Priority</th><th>Status</th></tr></thead><tbody>
          <tr class="sel"><td class="mono">J-20481</td><td class="mono">A · F1 · 5</td><td>${tag('Urgent', 'bad')}</td><td>${tag('Ongoing', 'info')}</td></tr><tr><td class="mono">J-20484</td><td class="mono">A · F2 · 2</td><td>${tag('Normal', 'info')}</td><td>${tag('Unassigned', 'warn')}</td></tr><tr class="late"><td class="mono">J-20472</td><td class="mono">B · F3 · 4</td><td>${tag('Urgent', 'bad')}</td><td>${tag('Late by 4 min', 'bad')}</td></tr></tbody></table></div></div>
        <div class="panel"><div class="panel-h">Spacing and layout</div><div class="panel-b"><ul style="margin:0;padding-left:18px;display:grid;gap:6px"><li>8 px spacing grid: 4, 8, 12, 16, 24, 32.</li><li>Manager screens are 1440 px wide with a 220 px sidebar. The phone is 390 px wide with 58 px action buttons.</li><li>Dense tables, left-aligned text, no big cards, no gradients, no emoji.</li><li>The 3D warehouse uses warm greys, cardboard browns and amber racking, so it sits quietly inside the page.</li></ul></div></div>
      </div>`;
  },
};
