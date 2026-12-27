/* The man from the Haidar IT Solutions badge at work: one moving scene for each kind of wait or message.
   The scenes are drawings that play by themselves (assets/live/scenes). Each is loaded only when it is shown, and
   the still one is used where motion is off. HSCENE works on every page of the site, with or without craft.js.
   A host that shows these pages inside itself can say where its own drawings are (HSCENE_URL, HSCENE_BADGE), when to keep
   still (HSCENE_CALM), and that it tells people itself when the internet is gone (HSCENE_QUIET). */
const HSCENE = (() => {
  const D = document, R = D.documentElement, V = '20.4';
  const NAMES = ['welcome', 'loading', 'processing', 'uploading', 'downloading', 'searching', 'offline', 'saving', 'analysing', 'writing', 'thinking', 'checking', 'scanning', 'sending', 'payment', 'securing', 'updating', 'done', 'problem', 'empty'];
  const HOME = window.HSCENE_BASE || (/\/apps\//.test(location.pathname) ? '../' : '') + 'assets/live/';
  const calm = window.HSCENE_CALM || (() => { try { return matchMedia('(prefers-reduced-motion:reduce)').matches || localStorage.getItem('haidar-motion') === 'off'; } catch (e) { return true; } });
  const urlOf = window.HSCENE_URL || ((n, still) => HOME + 'scenes/' + n + (still ? '.webp' : '.svg') + '?v=' + V);
  const url = n => urlOf(NAMES.includes(n) ? n : 'loading', calm());

  /* the scene that suits the words on a button or a status line */
  const FITS = [[/\bpay|wallet|invoice|price/i, 'payment'], [/\bsign|password|lock|secur|permission|two-step/i, 'securing'], [/\bsav(e|ing)|keep/i, 'saving'], [/upload|bring(ing)? in|copying/i, 'uploading'], [/download|export|pdf|word file/i, 'downloading'], [/\bsend|shar(e|ing)|invit/i, 'sending'], [/search|find|look/i, 'searching'], [/scan|photo|picture|\bread/i, 'scanning'], [/check|match|mark|test|review|compar|reconcil/i, 'checking'], [/writ|draft|prepar|mak(e|ing)|setting|lesson/i, 'writing'], [/analy|figures|chart|dashboard|present/i, 'analysing'], [/think|ask|work(ing)? (it|out)/i, 'thinking'], [/updat|put(ting)? live|install/i, 'updating'], [/open|load/i, 'loading']];
  const fit = w => (FITS.find(([re]) => re.test(w || '')) || [0, 'processing'])[1];

  /* one scene as a picture; the words beside it say what is happening, so it has no words of its own */
  function img(name, size = 240, cls = '') {
    const i = D.createElement('img');
    i.className = ('hs ' + cls).trim(); i.alt = ''; i.width = size; i.height = Math.round(size * .75); i.decoding = 'async'; i.dataset.scene = name; i.src = url(name);
    i.addEventListener('error', () => i.remove(), { once: true });
    return i;
  }
  const html = (name, size = 240, cls = '') => '<img class="hs ' + cls + '" data-scene="' + name + '" src="' + url(name) + '" width="' + size + '" height="' + Math.round(size * .75) + '" alt="" loading="lazy" decoding="async">';

  /* ---------- the card that shows while a longer job runs ---------- */
  let card = null, shown = 0, gone = 0;
  function show(name, words, tone) {
    if (!D.body) return; clearTimeout(gone);
    if (!card) { card = D.createElement('div'); card.className = 'hs-card'; card.setAttribute('aria-hidden', 'true'); card.innerHTML = '<span></span><b></b>'; if (card.showPopover) card.popover = 'manual'; }
    // a window that opens later must not cover it, and it must not sit inside a page that has been drawn again
    if (!card.isConnected) D.body.append(card);
    const open = card.showPopover && card.matches(':popover-open');
    if (card.showPopover && (!open || D.querySelector('dialog[open]'))) { try { if (open) card.hidePopover(); card.showPopover(); } catch (e) {} }
    if (card.dataset.scene !== name) { card.dataset.scene = name; card.firstChild.replaceChildren(kept && kept.dataset.scene === name ? kept : img(name, 240)); }
    card.lastChild.textContent = words; card.dataset.tone = tone || ''; card.classList.remove('off'); if (!shown) shown = performance.now();
  }
  function hide(after = 0) {
    clearTimeout(gone); if (!card || !card.isConnected) return;
    gone = setTimeout(() => { card.classList.add('off'); gone = setTimeout(() => { shown = 0; delete card.dataset.scene; card.firstChild.replaceChildren(); card.remove(); }, calm() ? 0 : 220); }, after);
  }
  const BAD = /could not|couldn.t|did not|didn.t|cannot|can.t|failed|error|problem|no internet|not answer|not reply|try again|went wrong/i;
  function finish(ok, words) {
    if (!shown || !card || !card.isConnected) return hide();
    if (performance.now() - shown < 700 && ok) return hide(300);
    if (ok) { show('done', words || 'Done'); hide(1700); } else { show('problem', words || 'That did not work', 'bad'); hide(3200); }
  }

  /* ---------- 1. a button that is waiting for the server ---------- */
  let jobs = 0;
  const WORDS = { payment: 'Opening the payment', securing: 'Checking that it is you', saving: 'Saving', uploading: 'Bringing it in', downloading: 'Getting the file ready', sending: 'Sending', searching: 'Looking', scanning: 'Reading', checking: 'Checking', writing: 'Writing', analysing: 'Working on the figures', thinking: 'Thinking', updating: 'Updating', loading: 'Opening', processing: 'Working on it' };
  function job(p, words, name) {
    if (!p || !p.then) return p;
    const n = name || fit(words); jobs++;
    const t = setTimeout(() => { if (!live.size) show(n, WORDS[n] || 'Working on it'); }, 900);
    const end = ok => { clearTimeout(t); if (--jobs || live.size) return; finish(ok); };
    p.then(() => end(true), () => end(false)); return p;
  }
  if (typeof HCRAFT !== 'undefined' && HCRAFT.busy) { const was = HCRAFT.busy; HCRAFT.busy = (b, p, o = {}) => { const w = b ? (b.dataset.words || b.textContent || '').trim() : ''; job(p, w, o.scene); return was(b, p, o); }; }

  /* ---------- 2. a status line on the page that ends in "…" ---------- */
  const DOING = /^(thinking|making|writing|checking|opening|sending|looking|reading|working|running|asking|sharing|setting|copying|stopping|scanning|saving|loading|uploading|downloading|preparing|matching|searching|signing|starting|drawing|building|counting|sorting|comparing|marking|finding|getting|fetching|connecting|bringing|putting|updating|installing|analysing|calculating|translating|drafting|recording|listening|AI is)\b/i;
  const live = new Map();                                   // element -> { since, words }
  const line = e => { const t = (e.textContent || '').trim(); return t.length < 90 && /(…|\.\.\.)$/.test(t) && DOING.test(t) ? t.replace(/\s*(…|\.\.\.)$/, '') : ''; };
  const seen = e => e.isConnected && (e.checkVisibility ? e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : e.offsetParent !== null);
  let tick = 0;
  function look() {
    tick = 0; if (!D.body) return;
    const q = D.evaluate(".//text()[string-length(.)<92 and (contains(.,'…') or contains(.,'...'))]", D.body, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
    for (let i = 0; i < q.snapshotLength && i < 60; i++) {
      const e = q.snapshotItem(i).parentElement; if (!e || live.has(e) || e.closest('.hs-card,script,style,textarea,option,[data-noscene]')) continue;
      const w = line(e); if (w && seen(e)) live.set(e, { since: performance.now(), words: w });
    }
    /* while a window asks something, a line behind it waits: the picture must not sit on top of the question */
    const ask = D.querySelector('dialog[open]'); let on = null, over = null, held = false;
    for (const [e, s] of live) { const w = line(e); if (w && seen(e)) { s.words = w; if (!ask || ask.contains(e)) on = s; else held = true; } else { live.delete(e); over = { s, now: e.isConnected ? (e.textContent || '').trim() : '' }; } }
    if (on) { const wait = 900 - (performance.now() - on.since); if (wait <= 0 || shown) { const n = fit(on.words); show(n, on.words); } again(Math.max(120, wait > 0 ? wait + 10 : 700)); }
    else if (held) { if (shown) hide(0); again(700); }
    else if (over && !jobs) finish(!BAD.test(over.now.slice(0, 200)));
  }
  const again = ms => { if (!tick) tick = setTimeout(look, ms); };

  /* ---------- 3. an empty list ---------- */
  function empty() {
    const L = D.querySelectorAll('main .none,main .empty,#view .none,#view .empty,main [data-empty]'); let done = false;
    for (const e of L) { const on = !done && !e.closest('table,.hs-card,dialog,li,label') && e.tagName !== 'TR' && e.tagName !== 'TD' && e.offsetWidth > 230; if (on) { done = true; if (!e.classList.contains('hs-none')) { e.style.setProperty('--hs', 'url("' + new URL(url(/match|search|found/i.test(e.textContent) ? 'searching' : 'empty'), D.baseURI) + '")'); e.classList.add('hs-none'); } } else if (e.classList.contains('hs-none')) e.classList.remove('hs-none'); }
  }

  /* ---------- 4. internet gone, and back ---------- */
  let kept = null; // fetched while there is still internet, or it could never be shown
  if (!window.HSCENE_QUIET) {
    addEventListener('load', () => setTimeout(() => { if (navigator.onLine !== false) kept = img('offline', 240); }, 5000));
    addEventListener('offline', () => { show('offline', 'No internet. Your work on this device is safe.', 'bad'); hide(6000); });
    addEventListener('online', () => { show('done', 'You are connected again'); hide(2600); });
  }

  /* ---------- 5. the badge: the light or the dark drawing, and the still one where motion is off ---------- */
  function under(e) { for (let n = e.parentElement; n; n = n.parentElement) { const c = getComputedStyle(n), m = c.backgroundColor.match(/[\d.]+/g); if (c.backgroundImage !== 'none' && /gradient|url/.test(c.backgroundImage) && n.closest('.ap-r,.side')) return 0; if (m && (m.length < 4 || +m[3] > .5)) { if (/^(color|oklab|oklch|lab)/.test(c.backgroundColor)) { const k = D.createElement('canvas').getContext('2d', { willReadFrequently: true }); k.canvas.width = k.canvas.height = 1; k.fillStyle = c.backgroundColor; k.fillRect(0, 0, 1, 1); const d = k.getImageData(0, 0, 1, 1).data; return .3 * d[0] + .59 * d[1] + .11 * d[2]; } return .3 * m[0] + .59 * m[1] + .11 * m[2]; } } return 255; }
  function badges() {
    for (const i of D.querySelectorAll('img.hb-live')) { // data-fix: the background never changes, so the page says which drawing it needs
      const dark = i.dataset.fix ? i.dataset.fix === 'dark' : under(i) < 110, was = i.getAttribute('src');
      const u = window.HSCENE_BADGE ? HSCENE_BADGE(dark, calm()) : was.replace(/haidar(-dark)?\.(svg|webp)/, 'haidar' + (dark ? '-dark' : '') + (calm() ? '.webp' : '.svg'));
      if (u !== was) i.src = u;
    }
    for (const i of D.querySelectorAll('img[data-scene]')) { const u = url(i.dataset.scene); if (u !== i.getAttribute('src')) i.src = u; }
  }

  const css = D.createElement('style'); css.textContent = `
.hs{display:block;height:auto;max-width:100%}
.hs-card{position:fixed;inset:auto auto calc(88px + env(safe-area-inset-bottom)) 50%;translate:-50% 0;margin:0;border:1px solid rgba(6,42,74,.14);z-index:2147483000;pointer-events:none;box-sizing:border-box;width:236px;padding:8px 14px 13px;border-radius:20px;background:#fff;color:#062a4a;text-align:center;box-shadow:0 24px 60px -18px rgba(3,20,36,.5);animation:hs-in .32s cubic-bezier(.22,.9,.28,1);overflow:hidden}
.hs-card .hs{width:100%}.hs-card span{display:block;aspect-ratio:4/3}.hs-card span:empty{display:none}.hs-card b{display:block;font-size:16px;line-height:1.3;font-weight:650;text-wrap:balance}
.hs-card.off{opacity:0;translate:-50% 10px;transition:opacity .2s,translate .2s}
@keyframes hs-in{from{opacity:0;translate:-50% 16px;scale:.96}}
@media(min-width:900px){.hs-card{width:270px;bottom:40px}.hs-card b{font-size:17px}}
@media(prefers-reduced-motion:reduce){.hs-card{animation:none}.hs-card.off{transition:none}}
.hs-none::before{content:"";display:block;width:min(260px,72%);aspect-ratio:4/3;margin:0 auto 6px;background:var(--hs) center/contain no-repeat}.hs-none{text-align:center!important}
@media print{.hs-card,.hs,.hs-none::before{display:none!important}}`;
  D.head.append(css);

  let frame = 0;
  const start = () => {
    badges(); empty(); again(60);
    new MutationObserver(L => { if (card && L.every(m => card.contains(m.target) || [...m.addedNodes, ...m.removedNodes].includes(card))) return; empty(); again(260); if (!frame) frame = requestAnimationFrame(() => { frame = 0; badges(); }); }).observe(D.body, { childList: true, subtree: true });
    new MutationObserver(() => setTimeout(badges, 60)).observe(R, { attributes: true, attributeFilter: ['data-mode', 'class'] });
    matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => setTimeout(badges, 60));
    matchMedia('(prefers-reduced-motion:reduce)').addEventListener('change', badges);
  };
  D.readyState === 'loading' ? D.addEventListener('DOMContentLoaded', start) : start();
  return { img, html, url, fit, show, hide, finish, job, calm, names: NAMES };
})();
