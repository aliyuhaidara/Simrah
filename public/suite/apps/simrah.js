/* v3.0 joins the pages of Insight Studio, Audit House and (v3.4) Office Desk to Simrah. It runs before anything else on each page.
   - A page is shown inside Simrah (/insight, /audit, /office); opened by itself it goes there.
   - What the page keeps on the phone is kept apart for each Simrah account.
   - The addresses the page asks (status, shared work, connections, AI) are answered by Simrah's own server, src/suites.js.
   - Light or dark, motion, links and the Back button follow Simrah. */
(() => {
  'use strict';
  const W = window, D = document, root = D.documentElement, page = (location.pathname.match(/([\w-]+)\.html$/) || [])[1] || 'audit';
  let host = null; try { host = W.parent !== W ? W.parent.simrahSuite : null; } catch (e) { /* another website: never shown there */ }
  /* v3.4 the pages of Office Desk; a page that Audit House uses too says ?in=office, or belongs to the application that is open */
  const OFFICE = /^(office-desk|tasks|documents|letters|office|people|paycheck|talk|meet)$/, BOTH = /^(oversight|file-connect|fileguard|connect|guide)$/;
  const ofOffice = (p, h) => OFFICE.test(p) || BOTH.test(p) && (/[?&]in=office\b/.test(h || '') || !/[?&]in=/.test(h || '') && !!host && host.app === 'office');
  const inside = (p, h) => p === 'insight-studio' ? '/insight' + (h || '') : ofOffice(p, h) ? '/office' + (p === 'office-desk' ? '' : '/' + p) + (h || '') : '/audit' + (p === 'audit' ? '' : '/' + p) + (h || '');
  if (!host) { W.stop && W.stop(); location.replace(inside(page, location.hash)); return; }
  root.classList.add('simrah'); root.dataset.suite = page === 'insight-studio' ? 'insight' : ofOffice(page, location.search) ? 'office' : 'audit';

  /* ---------- each account's own space on the phone ---------- */
  const space = 'suite.' + host.uid + '.';
  const kept = (real, pre) => {
    const keys = () => { const L = []; for (let i = 0; i < real.length; i++) { const k = real.key(i); if (k && k.startsWith(pre)) L.push(k.slice(pre.length)); } return L; };
    const own = { getItem: k => real.getItem(pre + k), setItem: (k, v) => real.setItem(pre + k, v), removeItem: k => real.removeItem(pre + k), clear: () => keys().forEach(k => real.removeItem(pre + k)), key: i => keys()[i] ?? null };
    return new Proxy(own, { get: (t, k) => k === 'length' ? keys().length : k in t ? t[k] : typeof k === 'string' ? real.getItem(pre + k) ?? undefined : undefined, set: (t, k, v) => { real.setItem(pre + String(k), v); return true; }, has: (t, k) => k in t || real.getItem(pre + String(k)) !== null, deleteProperty: (t, k) => { real.removeItem(pre + String(k)); return true; }, ownKeys: () => [...new Set([...Reflect.ownKeys(own), ...keys()])], getOwnPropertyDescriptor: (t, k) => k in t ? { value: t[k], enumerable: false, configurable: true, writable: true } : typeof k === 'string' && real.getItem(pre + k) !== null ? { value: real.getItem(pre + k), enumerable: true, configurable: true, writable: true } : undefined });
  };
  const boxes = new Map();
  for (const n of ['localStorage', 'sessionStorage']) { let real; try { real = W[n]; } catch (e) { continue; } const box = kept(real, space); boxes.set(box, real); Object.defineProperty(W, n, { configurable: true, get: () => box }); }
  /* "Storage.prototype.setItem.call(localStorage, …)" reaches the same place */
  for (const m of ['getItem', 'setItem', 'removeItem']) { const f = Storage.prototype[m]; Storage.prototype[m] = function (k, ...a) { return boxes.has(this) ? f.call(boxes.get(this), space + k, ...a) : f.call(this, k, ...a); }; }
  if (W.IDBFactory) { const P = IDBFactory.prototype, open = P.open, drop = P.deleteDatabase; P.open = function (n, v) { return v === undefined ? open.call(this, space + n) : open.call(this, space + n, v); }; P.deleteDatabase = function (n) { return drop.call(this, space + n); }; }

  /* a page that several applications use shows the menu of the one that is open */
  try { sessionStorage.setItem('haidar-in', root.dataset.suite); } catch (e) {}

  /* ---------- the look ---------- */
  const look = () => { const m = host.dark() ? 'dark' : 'light'; try { localStorage.setItem('haidar-mode', m); localStorage.setItem('haidar-motion', host.calm() ? 'off' : 'on'); } catch (e) {} if (root.dataset.mode !== m) root.dataset.mode = m; if (root.dataset.theme) root.dataset.theme = m; root.style.colorScheme = m; root.toggleAttribute('data-lite', host.calm()); };
  look(); W.simrahLook = look;

  /* ---------- the moving badge and scenes: Simrah's own drawings, and Simrah says itself when the internet is gone ---------- */
  const DRAWN = '?v=330';
  W.HSCENE_URL = (n, still) => '/brand/scenes/' + (still ? 'still/' : '') + n + '.svg' + DRAWN;
  W.HSCENE_BADGE = (dark, still) => host.badge ? host.badge(dark, still) : '/brand/live/haidar' + (still ? '-still' : '') + (dark ? '-dark' : '') + '.svg' + DRAWN;
  W.HSCENE_CALM = () => host.still ? host.still() : host.calm();
  W.HSCENE_QUIET = true;

  /* ---------- the server ---------- */
  const ask = W.fetch.bind(W), LAST = 'suite-status';
  const answer = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
  W.fetch = async (what, opt) => {
    const u = new URL(typeof what === 'string' || what instanceof URL ? what : what.url, location.href), g = u.origin === location.origin && u.pathname.match(/^\/suite\/gateway\/(billing\/)?(desk\.php|data\.php)?$/);
    if (!g) return ask(what, opt);
    const door = g[2] ? g[2].replace('.php', '') : g[1] ? 'me' : 'gate', q = '/api/suite/' + door + u.search;
    if (door === 'me') return answer({ on: false, signedIn: true });
    if (door === 'gate' && u.searchParams.get('do') === 'status') {
      /* offline the last answer still says whose books these are; only AI is off */
      try { const r = await ask(q, opt); if (!r.ok) throw 0; const j = await r.json(); localStorage.setItem(LAST, JSON.stringify(j)); return answer(navigator.onLine === false ? { ...j, ai: false } : j); }
      catch (e) { let j = null; try { j = JSON.parse(localStorage.getItem(LAST)); } catch (e2) {} return j ? answer({ ...j, ai: false }) : Promise.reject(new TypeError('offline')); }
    }
    return ask(q, opt);
  };
  /* v3.4 new messages and notices are counted on Simrah's own bar, and a meeting opens over the whole screen */
  W.HLINE_BELL = p => host.counts(p);
  W.HMEET_OPEN = m => host.meeting(m);
  /* a file made here is saved as usual, and Simrah offers to open it */
  const press = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.download && (/^blob:/.test(this.href) || this.href.startsWith(location.origin + '/api/suite/'))) { const n = this.download; ask(this.href).then(r => r.blob()).then(b => host.saved(n, b)).catch(() => {}); }
    return press.call(this);
  };
  /* a spreadsheet sent from another part of Simrah goes in by the page's own file box */
  addEventListener('load', () => { const f = host.gift(); if (!f) return; let n = 0; const put = () => { const i = D.querySelector('input[type=file][accept*=xlsx]'); if (!i) return n++ < 40 && setTimeout(put, 150); const t = new DataTransfer(); t.items.add(f); i.files = t.files; i.dispatchEvent(new Event('change', { bubbles: true })); }; put(); });
  /* Simrah's own service worker keeps these pages, so theirs is not needed */
  if (navigator.serviceWorker) try { navigator.serviceWorker.register = () => new Promise(() => {}); } catch (e) {}

  /* ---------- moving about ---------- */
  const inApp = u => { const m = u.origin === location.origin && u.pathname.match(/^\/suite\/apps\/([\w-]+)\.html$/); return m && m[1]; };
  const place = () => inside(page, location.search + location.hash);
  /* what Simrah Docs already does better than a second copy would */
  const DOCS = { docs: '', write: '/write', sheet: '/sheet', slides: '/slides', pdf: '/pdf', image: '/image' };
  D.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href]'); if (!a || e.defaultPrevented || a.hasAttribute('download') || /^(blob|data|mailto|tel|javascript):/i.test(a.getAttribute('href')) || e.ctrlKey || e.metaKey) return;
    const u = new URL(a.href, location.href), p = inApp(u);
    if (p === page && u.search === location.search) return; /* another part of this page */
    if (p === 'studio') { e.preventDefault(); host.leave('/docs' + (DOCS[u.hash.slice(1)] || '')); return; }
    if (p === 'compress') { e.preventDefault(); host.leave('/docs/compress'); return; }
    if (/\/suite\/meeting\.html$/.test(u.pathname)) { e.preventDefault(); host.meeting(u.searchParams.get('m') || ''); return; }
    if (p) { e.preventDefault(); host.open(inside(p, u.search + u.hash)); return; }
    if (u.origin === location.origin && !u.pathname.startsWith('/suite/')) { e.preventDefault(); host.leave(u.pathname + u.search); return; }
    if (u.origin === location.origin) { e.preventDefault(); host.leave(/request/.test(u.hash) ? '/support' : '/apps'); return; }
    a.target = '_blank'; a.rel = 'noopener noreferrer';
  });
  const tell = () => host.at(place(), D.title);
  addEventListener('hashchange', tell); addEventListener('pageshow', tell);
  addEventListener('DOMContentLoaded', () => { tell(); new MutationObserver(tell).observe(D.querySelector('title') || D.head, { childList: true, characterData: true, subtree: true }); });
  addEventListener('load', () => host.ready());
  /* a sheet or window of the page covers the whole screen, so Simrah's bar steps back while it is open */
  addEventListener('DOMContentLoaded', () => { const see = () => host.covered(!!D.querySelector('dialog[open]')); new MutationObserver(see).observe(D.body, { subtree: true, attributes: true, attributeFilter: ['open'] }); });
  /* a problem on a page is told to Simrah's own error log, never to the person */
  addEventListener('error', e => host.trouble(page, e.message, (e.filename || '').split('/').pop() + ':' + e.lineno));
  addEventListener('unhandledrejection', e => { const r = e.reason; if (r && r.name !== 'AbortError') host.trouble(page, String(r.message || r), ''); });
})();
