'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const Views = {};
const App = { wh: 1, view: null, clock: 10 * 3600 + 42 * 60 };

const NAV = [
  { title: 'Operations', items: [['map', 'Map'], ['jobs', 'Job desk', '12'], ['crew', 'Crew'], ['shifts', 'Shifts and breaks'], ['tracker', 'Tracker'], ['phone', 'Worker phone']] },
  { title: 'Planning', items: [['tomorrow', 'Tomorrow'], ['demand', 'Demand watch'], ['surge', 'Surge planner', '1']] },
  { title: 'System', items: [['model', 'Data and model'], ['settings', 'Assumptions'], ['guide', 'Style guide']] },
];

const tag = (text, cls = 'plain') => `<span class="tag ${cls}">${text}</span>`;
const drainClass = (v) => (v >= 70 ? 'bad' : v >= 40 ? 'warn' : 'ok');
const drainBar = (v) => `<div class="dm"><div class="drain ${drainClass(v)}"><i style="width:${v}%"></i></div><span>${v}</span></div>`;
const mmss = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const hhmm = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.round(min % 60)).padStart(2, '0')}`;

function toast(msg, ms = 3400) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  $('#toasts').append(el);
  setTimeout(() => el.remove(), ms);
}

const PACE_NOTES = {
  Sprinter: 'Faster than expected on most jobs and steady over the day.',
  Steady: 'Close to the expected time and very consistent.',
  Climber: 'Loses little time on Floor 3, so a good fit for high shelves.',
  'Easy-pace': 'Takes longer than expected. Best for low-priority jobs with long deadlines.',
};

const CREW = [
  { id: 'W1-07', name: 'Peter Dsouza', age: 29, type: 'Steady', drain: 42, pace: 0.97, jobs: 14, ontime: 12, hard: 3, state: 'Working', group: 'A', avg: 3.1 },
  { id: 'W1-02', name: 'Karthik Raman', age: 34, type: 'Sprinter', drain: 35, pace: 0.86, jobs: 19, ontime: 19, hard: 4, state: 'Working', group: 'A', avg: 2.7 },
  { id: 'W1-11', name: 'Meenakshi S.', age: 31, type: 'Steady', drain: 28, pace: 1.0, jobs: 12, ontime: 11, hard: 3, state: 'On break', group: 'B', avg: 3.2 },
  { id: 'W1-04', name: 'Imran Sheikh', age: 27, type: 'Climber', drain: 55, pace: 0.98, jobs: 16, ontime: 14, hard: 7, state: 'Free', group: 'A', avg: 3.4 },
  { id: 'W1-09', name: 'Lakshmi Priya', age: 38, type: 'Steady', drain: 47, pace: 1.03, jobs: 13, ontime: 11, hard: 4, state: 'Working', group: 'B', avg: 3.4 },
  { id: 'W1-13', name: 'Arun Kumar', age: 24, type: 'Sprinter', drain: 78, pace: 0.89, jobs: 21, ontime: 17, hard: 11, state: 'Working', group: 'A', avg: 2.9 },
  { id: 'W1-05', name: 'Divya N.', age: 26, type: 'Climber', drain: 39, pace: 0.95, jobs: 15, ontime: 14, hard: 5, state: 'Working', group: 'B', avg: 3.1 },
  { id: 'W1-01', name: 'Suresh Babu', age: 45, type: 'Easy-pace', drain: 31, pace: 1.14, jobs: 10, ontime: 8, hard: 2, state: 'Working', group: 'B', avg: 3.8 },
  { id: 'W1-03', name: 'Anitha Rajendran', age: 41, type: 'Steady', drain: 36, pace: 1.02, jobs: 13, ontime: 12, hard: 3, state: 'Working', group: 'A', avg: 3.3 },
  { id: 'W1-06', name: 'Mohammed Faizal', age: 33, type: 'Sprinter', drain: 52, pace: 0.88, jobs: 18, ontime: 17, hard: 6, state: 'Working', group: 'B', avg: 2.8 },
  { id: 'W1-08', name: 'Gopinath M.', age: 52, type: 'Easy-pace', drain: 0, pace: 1.18, jobs: 0, ontime: 0, hard: 0, state: 'On leave', group: 'B', avg: 3.9 },
  { id: 'W1-10', name: 'Revathi K.', age: 30, type: 'Steady', drain: 44, pace: 1.01, jobs: 14, ontime: 13, hard: 4, state: 'Working', group: 'A', avg: 3.3 },
  { id: 'W1-12', name: 'Vignesh Prabhu', age: 25, type: 'Climber', drain: 61, pace: 0.96, jobs: 17, ontime: 15, hard: 8, state: 'Working', group: 'B', avg: 3.2 },
  { id: 'W1-14', name: 'Janani Subramaniam', age: 36, type: 'Steady', drain: 33, pace: 1.04, jobs: 12, ontime: 11, hard: 3, state: 'Working', group: 'A', avg: 3.4 },
  { id: 'W1-15', name: 'Venkatachalapathy Ramanujam', age: 48, type: 'Easy-pace', drain: 27, pace: 1.16, jobs: 9, ontime: 7, hard: 2, state: 'Working', group: 'A', avg: 3.8 },
];
CREW.forEach((w) => {
  const s = w.type === 'Climber' ? [1.06, 1, 0.93] : w.type === 'Easy-pace' ? [0.95, 1, 1.08] : [0.95, 1, 1.06];
  w.fp = s.map((x) => +(w.pace * x).toFixed(2));
});
const crewById = (id) => CREW.find((w) => w.id === id);
const stateTag = (s) => ({ Working: tag('Working', 'info'), Free: tag('Free', 'ok'), 'On break': tag('On break', 'warn'), 'On leave': tag('On leave', 'plain') }[s] || tag(s));

App.setWarehouse = function (n) {
  App.wh = n;
  $$('#whseg button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.w === n)));
  const v = Views[App.view];
  if (v && v.onWarehouse) v.onWarehouse(n);
  toast(`Showing Warehouse ${n}`);
};

App.go = function (name) {
  if (!Views[name]) name = 'map';
  const prev = Views[App.view];
  if (prev && prev.unmount) prev.unmount();
  App.view = name;
  const loginRoot = $('#login-root'), app = $('#app');
  if (name === 'login') {
    app.hidden = true; loginRoot.hidden = false;
    loginRoot.innerHTML = Views.login.html();
    Views.login.mount(loginRoot);
    try { history.replaceState(null, '', '#login'); } catch (e) {}
    return;
  }
  loginRoot.hidden = true; app.hidden = false;
  const page = $('#page');
  page.innerHTML = Views[name].html();
  if (Views[name].mount) Views[name].mount(page);
  $$('#nav a').forEach((a) => (a.getAttribute('data-v') === name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  $('#whseg').style.visibility = ['map', 'jobs', 'crew', 'shifts', 'tracker', 'tomorrow', 'surge'].includes(name) ? 'visible' : 'hidden';
  try { history.replaceState(null, '', '#' + name); } catch (e) {}
  window.scrollTo(0, 0);
};
