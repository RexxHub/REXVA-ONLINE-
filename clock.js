/* Rexx Hub - live digital clock (time + today's date) shown at the top of every page.
   Uses the server's clock when it can be reached (so every computer agrees), else the device clock. */
(() => {
  'use strict';
  let offset = 0;                                   // server time minus device time, in ms
  const now = () => new Date(Date.now() + offset);
  try {                                             // one quick sync with the server's Date header
    fetch(location.pathname, { method: 'HEAD', cache: 'no-store', credentials: 'same-origin' })
      .then(r => { const d = Date.parse(r.headers.get('Date')); if (!isNaN(d)) offset = d - Date.now(); })
      .catch(() => {});
  } catch (e) { /* device clock it is */ }

  const box = document.createElement('div');
  box.className = 'rexx-clock';
  box.setAttribute('role', 'timer'); box.setAttribute('aria-label', 'Current date and time');
  const timeEl = document.createElement('span'); timeEl.className = 'rc-time';
  const dateEl = document.createElement('span'); dateEl.className = 'rc-date';
  box.append(timeEl, dateEl);

  // Workspace clock: keep time and date in separate tiles before ONLINE READY.
  const workspaceHost = document.querySelector('.workspacebar .inner');
  const sideHost = !workspaceHost && !document.querySelector('.examtop .inner') && !document.querySelector('.topbar .inner') && document.querySelector('.sidebar');
  let hm, ss, ap, wd, dm;
  if (workspaceHost || sideHost) {
    const mk = (tag, cls, parent) => { const e = document.createElement(tag); e.className = cls; if (parent) parent.append(e); return e; };
    box.textContent = ''; box.classList.add('split');
    const tBox = mk('div', 'rc-tile rc-timebox', box);
    hm = mk('span', 'rc-hm', tBox); ss = mk('span', 'rc-ss', tBox); ap = mk('span', 'rc-ap', tBox);
    const dBox = mk('div', 'rc-tile rc-datebox', box);
    wd = mk('span', 'rc-wd', dBox); dm = mk('span', 'rc-dm', dBox);
  }

  const host = document.querySelector('.examtop .inner') || workspaceHost || document.querySelector('.topbar .inner');
  const col = !host && document.querySelector('.maincol');
  if (host) {                                       // exam/workspace header keeps its original place
    const anchor = host.querySelector('#timer') || host.querySelector('.online-ready') || host.querySelector('.who');
    anchor ? host.insertBefore(box, anchor) : host.append(box);
  } else if (col) {                                 // two-column pages: time and date at the top right
    const bar = document.createElement('div'); bar.className = 'clockbar no-print';
    bar.append(box); col.prepend(bar);
  } else {                                          // page without a header: small pill at the top right
    box.classList.add('floating'); document.body.append(box);
  }

  const tfmt = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true });
  const dfmt = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const wfmt = new Intl.DateTimeFormat('en-GB', { weekday: 'long' });
  const mfmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const two = n => (n < 10 ? '0' : '') + n;
  let lastDay = '';
  function tick() {
    const d = now();
    if (workspaceHost || sideHost) {                   // 2:09 | :20 | PM    and    SATURDAY | 5 December 2026
      const h = d.getHours();
      hm.textContent = (h % 12 || 12) + ':' + two(d.getMinutes());
      ss.textContent = ':' + two(d.getSeconds());
      ap.textContent = h < 12 ? 'AM' : 'PM';
      const day2 = mfmt.format(d);
      if (day2 !== lastDay) { wd.textContent = wfmt.format(d); dm.textContent = day2; lastDay = day2; }
      return;
    }
    timeEl.textContent = tfmt.format(d);
    const day = dfmt.format(d);
    if (day !== lastDay) { dateEl.textContent = day; lastDay = day; }
  }
  tick();
  setInterval(tick, 500);
})();
