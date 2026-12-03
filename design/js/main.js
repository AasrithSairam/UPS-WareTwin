'use strict';
(function () {
  const nav = $('#nav');
  nav.innerHTML = NAV.map((g) => `<div class="nav-title">${g.title}</div>` + g.items.map(([id, label, count]) => `<a href="#${id}" data-v="${id}">${label}${count ? `<span class="cnt${id === 'surge' ? ' alert' : ''}">${count}</span>` : ''}</a>`).join('')).join('');
  nav.addEventListener('click', (e) => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); App.go(a.dataset.v); });
  $('#signout').onclick = () => App.go('login');
  $('#whseg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || +b.dataset.w === App.wh) return; App.setWarehouse(+b.dataset.w); });

  const pad = (n) => String(n).padStart(2, '0');
  const paintClock = () => { const s = App.clock; $('#clock').textContent = `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`; };
  setInterval(() => { App.clock++; paintClock(); }, 1000);
  paintClock();

  document.addEventListener('click', (e) => {
    const b = e.target.closest('.seg[data-seg] button'); if (!b) return;
    const seg = b.closest('.seg');
    $$('button', seg).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    document.dispatchEvent(new CustomEvent('seg', { detail: { seg: seg.dataset.seg, value: b.dataset.v } }));
  });

  const start = () => { const [h, arg] = location.hash.slice(1).split('/'); App.go(Views[h] ? h : 'map'); if (arg && Views[h] && Views[h].setArg) Views[h].setArg(arg); };
  Promise.race([document.fonts.load('600 36px "IBM Plex Sans"'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {}).then(start);
  window.addEventListener('hashchange', () => { const h = location.hash.slice(1).split('/')[0]; if (Views[h] && h !== App.view) App.go(h); });
})();
