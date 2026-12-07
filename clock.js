/* Rexx Hub — live clock for the online workspace and exam headers. */
(() => {
  'use strict';

  let offset = 0;
  const now = () => new Date(Date.now() + offset);

  // Prefer the server's clock so users see a consistent time; fall back to the device clock.
  try {
    fetch(location.pathname, {
      method: 'HEAD',
      cache: 'no-store',
      credentials: 'same-origin'
    }).then(response => {
      const serverTime = Date.parse(response.headers.get('Date'));
      if (Number.isFinite(serverTime)) offset = serverTime - Date.now();
    }).catch(() => {});
  } catch (error) {
    // The device clock remains available if the request cannot be made.
  }

  const style = document.createElement('style');
  style.textContent = `
    .rexx-clock { display:flex; flex-direction:column; align-items:flex-end; line-height:1.15; white-space:nowrap; color:#fff; }
    .rexx-clock .rc-time { font:700 1.15rem ui-monospace,"Cascadia Mono",Consolas,monospace; font-variant-numeric:tabular-nums; letter-spacing:.02em; }
    .rexx-clock .rc-date { color:#aab3c9; font-size:.74rem; }
    .rexx-clock.floating { position:fixed; z-index:30; top:8px; right:12px; padding:6px 12px; border-radius:10px; background:var(--ink); }
    .workspacebar .rexx-clock.split { display:flex; flex-direction:row; align-items:stretch; justify-self:center; gap:8px; margin:0; padding:0; white-space:normal; }
    .workspacebar .rexx-clock .rc-tile { display:flex; flex-direction:column; justify-content:center; gap:4px; padding:6px 12px; border:1px solid #293241; border-radius:9px; background:rgba(255,255,255,.035); }
    .workspacebar .rexx-clock .rc-timebox { display:grid; grid-auto-flow:column; grid-auto-columns:max-content; column-gap:5px; align-items:baseline; color:var(--ink); line-height:1; }
    .workspacebar .rexx-clock .rc-hm { font-size:1.12rem; font-weight:700; letter-spacing:-.01em; font-variant-numeric:tabular-nums; }
    .workspacebar .rexx-clock .rc-ss { color:var(--muted); font-size:.72rem; font-variant-numeric:tabular-nums; }
    .workspacebar .rexx-clock .rc-ap { margin-left:2px; color:var(--accent); font-size:.65rem; font-weight:700; letter-spacing:.1em; }
    .workspacebar .rexx-clock .rc-wd { color:var(--accent); font-size:.61rem; font-weight:700; letter-spacing:.13em; line-height:1; text-transform:uppercase; }
    .workspacebar .rexx-clock .rc-dm { color:var(--ink); font-size:.76rem; font-weight:500; line-height:1.1; }
    @media (max-width:760px) {
      .workspacebar .rexx-clock .rc-tile { padding:5px 8px; }
      .workspacebar .rexx-clock .rc-hm { font-size:.95rem; }
      .workspacebar .rexx-clock .rc-ss { display:none; }
      .workspacebar .rexx-clock .rc-dm { font-size:.68rem; }
      .rexx-clock .rc-date { display:none; }
    }
    @media (max-width:430px) {
      .workspacebar .rexx-clock.split { gap:4px; }
      .workspacebar .rexx-clock .rc-tile { padding:4px 6px; }
      .workspacebar .rexx-clock .rc-hm { font-size:.82rem; }
      .workspacebar .rexx-clock .rc-dm { font-size:.62rem; }
      .workspacebar .rexx-clock .rc-wd { font-size:.55rem; }
    }
    @media print { .rexx-clock { display:none !important; } }
  `;
  document.head.append(style);

  const box = document.createElement('div');
  box.className = 'rexx-clock';
  box.setAttribute('role', 'timer');
  box.setAttribute('aria-label', 'Current date and time');

  const examHost = document.querySelector('.examtop .inner');
  const workspaceHost = document.querySelector('.workspacebar .inner');
  const host = examHost || workspaceHost || document.querySelector('.topbar .inner');
  const splitClock = Boolean(workspaceHost && !examHost);
  let timeEl, dateEl, hm, ss, ap, wd, dm;

  if (splitClock) {
    box.classList.add('split');
    const timeTile = document.createElement('div');
    timeTile.className = 'rc-tile rc-timebox';
    hm = document.createElement('span'); hm.className = 'rc-hm';
    ss = document.createElement('span'); ss.className = 'rc-ss';
    ap = document.createElement('span'); ap.className = 'rc-ap';
    timeTile.append(hm, ss, ap);

    const dateTile = document.createElement('div');
    dateTile.className = 'rc-tile rc-datebox';
    wd = document.createElement('span'); wd.className = 'rc-wd';
    dm = document.createElement('span'); dm.className = 'rc-dm';
    dateTile.append(wd, dm);
    box.append(timeTile, dateTile);
  } else {
    timeEl = document.createElement('span'); timeEl.className = 'rc-time';
    dateEl = document.createElement('span'); dateEl.className = 'rc-date';
    box.append(timeEl, dateEl);
  }

  if (host) {
    const anchor = host.querySelector('#timer') || host.querySelector('.online-ready') || host.querySelector('.who');
    anchor ? host.insertBefore(box, anchor) : host.append(box);
  } else {
    box.classList.add('floating');
    document.body.append(box);
  }

  const timeFormat = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true
  });
  const dateFormat = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  });
  const weekdayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'long' });
  const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const two = value => String(value).padStart(2, '0');
  let lastDay = '';

  function tick() {
    const date = now();
    if (splitClock) {
      const hour = date.getHours();
      hm.textContent = `${hour % 12 || 12}:${two(date.getMinutes())}`;
      ss.textContent = `:${two(date.getSeconds())}`;
      ap.textContent = hour < 12 ? 'AM' : 'PM';
      const currentDay = dayFormat.format(date);
      if (currentDay !== lastDay) {
        wd.textContent = weekdayFormat.format(date);
        dm.textContent = currentDay;
        lastDay = currentDay;
      }
      return;
    }

    timeEl.textContent = timeFormat.format(date);
    const currentDay = dateFormat.format(date);
    if (currentDay !== lastDay) {
      dateEl.textContent = currentDay;
      lastDay = currentDay;
    }
  }

  tick();
  window.setInterval(tick, 500);
})();
