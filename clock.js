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

  // Workspace/sidebar clock: show time and date as separate single-line tiles.
  const workspaceHost = document.querySelector('.workspacebar .inner');
  const sideHost = workspaceHost || (!document.querySelector('.examtop .inner') && !document.querySelector('.topbar .inner') && document.querySelector('.sidebar'));
  let hm, ss, ap, wd, dm;
  if (sideHost) {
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

  const style = document.createElement('style');
  style.textContent = `
    /* the live clock: time and date, each in its own tile, at the top right of the page */
    .clockbar { display:flex; justify-content:flex-end; max-width:1120px; width:100%; margin:0 auto; padding:14px 20px 0; }
    .clockbar + main { padding-top:14px; }
    .clockbar .rexx-clock.split { display:flex; flex-direction:row; align-items:stretch; gap:10px; margin:0; padding:0; white-space:normal; }
    .rc-tile { border:1px solid var(--line,#202733); background:rgba(255,255,255,.04); border-radius:10px; padding:8px 14px; }
    .rc-timebox { display:grid; grid-auto-flow:column; grid-auto-columns:max-content; column-gap:6px; align-items:baseline; align-content:center; color:#fff; line-height:1; }
    .rc-hm { font-weight:600; font-size:1.5rem; line-height:1; letter-spacing:-.01em; font-variant-numeric:tabular-nums; }
    .rc-ss { font-weight:500; font-size:.9rem; color:#aab3c9; font-variant-numeric:tabular-nums; min-width:1.7em; }
    .rc-ap { font-weight:600; font-size:.72rem; letter-spacing:.1em; color:var(--accent); margin-left:2px; }
    .rc-datebox { display:flex; flex-direction:column; align-items:flex-start; justify-content:center; gap:4px; white-space:nowrap; }
    .rc-wd { font-weight:600; font-size:.66rem; letter-spacing:.14em; text-transform:uppercase; color:var(--accent); line-height:1; }
    .rc-dm { font-weight:500; font-size:.9rem; color:#fff; line-height:1.1; }
    .rexx-clock { display:flex; flex-direction:column; align-items:flex-end; line-height:1.15; white-space:nowrap; color:#fff; }
    .rexx-clock .rc-time { font:700 1.15rem ui-monospace,"Cascadia Mono",Consolas,monospace; font-variant-numeric:tabular-nums; letter-spacing:.02em; }
    .rexx-clock .rc-date { color:#aab3c9; font-size:.74rem; }
    .rexx-clock.floating { position:fixed; z-index:30; top:8px; right:12px; padding:6px 12px; border-radius:10px; background:var(--ink); }
    /* Match the sample: time tile and date tile inline, with weekday above the calendar date. */
    .workspacebar .inner { grid-template-columns:minmax(0,1fr) auto auto; }
    .workspacebar .online-ready { grid-column:3; }
    .workspacebar .rexx-clock.split { grid-column:2; justify-self:end; display:flex; flex-direction:row; align-items:stretch; gap:8px; margin:0; padding:0; white-space:nowrap; }
    .workspacebar .rexx-clock .rc-tile { display:flex; flex-direction:row; align-items:baseline; gap:5px; padding:6px 9px; border:1px solid rgba(255,255,255,.08); border-radius:8px; background:rgba(255,255,255,.04); }
    .workspacebar .rexx-clock .rc-timebox { color:var(--ink); line-height:1; }
    .workspacebar .rexx-clock .rc-hm { color:#f1f5f9; font-size:1.02rem; font-weight:700; letter-spacing:-.01em; font-variant-numeric:tabular-nums; }
    .workspacebar .rexx-clock .rc-ss { color:#aab3c9; font-size:.7rem; font-variant-numeric:tabular-nums; }
    .workspacebar .rexx-clock .rc-ap { margin-left:1px; color:#a69db8; font-size:.64rem; font-weight:700; letter-spacing:.08em; }
    .workspacebar .rexx-clock .rc-datebox { flex-direction:column; align-items:flex-start; justify-content:center; gap:4px; }
    .workspacebar .rexx-clock .rc-wd { color:#e8a24a; font-size:.64rem; font-weight:700; letter-spacing:.14em; line-height:1; text-transform:uppercase; }
    .workspacebar .rexx-clock .rc-dm { color:#f1f5f9; font-size:.82rem; font-weight:500; line-height:1.1; }
    @media (max-width:900px) {
      .clockbar { padding:10px 14px 0; }
      .rc-tile { padding:6px 10px; }
      .rc-hm { font-size:1.2rem; }
      .rc-ss { display:none; }
    }
    @media (max-width:760px) {
      .workspacebar .inner { grid-template-columns:minmax(0,1fr) auto auto; }
      .workspacebar .rexx-clock.split { gap:5px; }
      .workspacebar .rexx-clock .rc-tile { gap:4px; padding:5px 6px; }
      .workspacebar .rexx-clock .rc-hm { font-size:.86rem; }
      .workspacebar .rexx-clock .rc-ss { display:none; }
      .workspacebar .rexx-clock .rc-wd { font-size:.57rem; }
      .workspacebar .rexx-clock .rc-dm { font-size:.64rem; }
      .rexx-clock .rc-date { display:none; }
    }
    @media (max-width:430px) {
      .workspacebar .inner { grid-template-columns:minmax(0,1fr) auto auto; gap:4px; }
      .workspacebar .rexx-clock.split { gap:3px; }
      .workspacebar .rexx-clock .rc-tile { gap:3px; padding:4px 5px; }
      .workspacebar .rexx-clock .rc-hm { font-size:.76rem; }
      .workspacebar .rexx-clock .rc-ap { font-size:.56rem; }
      .workspacebar .rexx-clock .rc-wd { font-size:.52rem; letter-spacing:.04em; }
      .workspacebar .rexx-clock .rc-dm { font-size:.58rem; }
      .workspacebar .online-ready { gap:4px; font-size:.62rem; }
    }
    @media print { .rexx-clock,.clockbar { display:none !important; } }
  `;
  document.head.append(style);

  const tfmt = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true });
  const dfmt = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const wfmt = new Intl.DateTimeFormat('en-GB', { weekday: 'long' });
  const mfmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const two = n => (n < 10 ? '0' : '') + n;
  let lastDay = '';
  function tick() {
    const d = now();
    if (sideHost) {                                   // 12:20 | :11 | AM    and    TUESDAY / 8 December 2026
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
