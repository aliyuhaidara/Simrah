// Written by tools/suites/build.mjs from the applications in public/suite. Change it there, not here.
/* HAIDAR bank statement PDF reader. Turns a PDF statement into rows (headings first) for RX.read().
   Runs in the browser: the file is never uploaded. Uses Mozilla pdf.js 6.5.438 (Apache 2.0), kept beside this file.
   Scans and photos are read by Tesseract.js 7.0.0 (Apache 2.0, github.com/naptha/tesseract.js), also in the browser and
   also free: no AI service is used. Figures it misreads are found with the running balance, and every correction is listed.
   How it works: every word has a position on the page. The heading line gives the columns, the empty strips between
   words give the column edges, and a line that starts with a date starts a new row. RX.read() and check() then test
   the result against the statement's own running balance. */
const HPDF = (() => {
  const here = typeof document === 'undefined' ? '' : new URL('.', document.currentScript?.src || document.baseURI).href;
  const CDN = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/legacy/build/';
  let lib;
  const library = () => lib ??= (async () => {
    if (self.HPDF_LIB) return self.HPDF_LIB; // tests
    const m = await import('/vendor/business/pdfjs.mjs'); m.GlobalWorkerOptions.workerSrc = '/vendor/business/pdf.worker.mjs'; return m;
  })();

  const MON = 'jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec';
  const DATE = new RegExp('^(\\d{1,2}[-/. ]*(' + MON + ')|(' + MON + ')[a-z]*[-/. ]+\\d{1,2}\\b|\\d{1,2}[-/.]\\d{1,2}([-/.]|$)|\\d{4}[-/.]\\d{1,2}([-/.]|$)|20\\d{6}$)', 'i');
  const WHOLE = new RegExp('^(\\d{1,2}[-/. ]*(' + MON + ')[a-z]*[-/. ,]*(\\d{4}|\\d{2})|(' + MON + ')[a-z]*[-/. ]+\\d{1,2}[-/. ,]+\\d{2,4}|\\d{1,2}[-/.]\\d{1,2}[-/.](\\d{4}|\\d{2})|\\d{4}[-/.]\\d{1,2}[-/.]\\d{1,2}|20\\d{6})(?!\\d)', 'i');
  const MONEY = /^[-+(]?(₦|NGN|N|=N=)?[-+]?(\d{1,3}(,\d{3})+|\d+)(\.\d{1,2})?\)?-?(CR|DR)?$/i;
  const CLOCK = /^\d{1,2}:\d\d(:(\d\d)?)?( ?[ap]m)?$/i, REST = /^\d\d(:\d\d)?( ?[ap]m)?$/i; // a time, or the end of one, that wrapped under its date
  const more = (have, t) => /:$/.test(have) ? REST.test(t) : !/:/.test(have) && WHOLE.test(have) && CLOCK.test(t);
  const KIND = [['bal', /balance|^bal\b/i], ['date', /date|^trans\.? time|^time$/i], ['both', /(debit|\bdr\b|withdraw|money out).*(credit|\bcr\b|deposit|money in)|(credit|\bcr\b|money in).*(debit|\bdr\b|money out)/i], ['out', /debit|withdraw|^dr\b|money out|paid out|outflow|payments?$/i], ['in', /credit|deposit|lodg|^cr\b|money in|paid in|inflow|receipts?$/i], ['amt', /amount|^amt|^value$/i], ['ref', /\bref|reference|cheque|chq|instrument|session|doc.*no/i], ['desc', /narr|desc|detail|particular|remark|memo|payee|beneficiar|transaction/i], ['other', /branch|channel|currency|category|^s\/?n|^no\.?$|to ?\/ ?from|counterpart|type/i]];
  const kind = t => { t = t.trim(); if (!t || t.length > 40) return ''; const k = KIND.find(x => x[1].test(t)); return k ? k[0] : ''; };
  const CASH = ['both', 'out', 'in', 'amt'];
  const fail = (m, x) => Object.assign(new Error(m), x);

  /* ---------- words and lines, with positions ---------- */
  async function pages(data, password, say) {
    const L = await library(); let doc;
    try { doc = await L.getDocument({ data, password, isEvalSupported: false, verbosity: 0 }).promise; }
    catch (e) { if (e?.name === 'PasswordException') throw fail(password ? 'That password did not open the file.' : 'This PDF is locked with a password.', { password: password ? 'wrong' : 'needed' }); throw fail('This file is damaged or is not a real PDF. Download it from the bank again.'); }
    const out = []; let blank = 0, scans = 0;
    try {
      for (let n = 1; n <= doc.numPages; n++) {
        const pg = await doc.getPage(n), vp = pg.getViewport({ scale: 1 }), V = vp.transform, words = [];
        for (const it of (await pg.getTextContent()).items) {
          if (!it.str || !it.str.trim()) continue;
          const T = L.Util.transform(V, it.transform); if (Math.abs(T[1]) > Math.abs(T[0]) * .1) continue; // stamps and watermarks
          const h = Math.hypot(T[2], T[3]) || it.height || 8, w = it.width * (vp.scale || 1), cw = w / it.str.length;
          for (const m of it.str.matchAll(/\S+/g)) words.push({ t: m[0], x: T[4] + m.index * cw, r: T[4] + (m.index + m[0].length) * cw, y: T[5], h });
        }
        if (words.length < 5 && typeof document !== 'undefined') { // no text on this page: it is a picture
          const v = pg.getViewport({ scale: Math.min(300 / 72, 3600 / Math.max(vp.width, vp.height)) }), cv = document.createElement('canvas'); cv.width = Math.round(v.width); cv.height = Math.round(v.height);
          await pg.render({ canvas: cv, viewport: v, background: '#fff' }).promise; const W = await ocr(cv, say, n, doc.numPages); if (W.length > words.length) { words.length = 0; words.push(...W); scans++; } cv.width = 0;
        }
        if (!words.length) blank++;
        out.push(toLines(words, n)); pg.cleanup();
      }
    } finally { doc.loadingTask?.destroy?.(); }
    return { list: out, blank, scans };
  }
  function toLines(words, page) {
    words.sort((a, b) => a.y - b.y || a.x - b.x); const lines = [];
    for (const w of words) { const l = lines[lines.length - 1]; if (l && w.y - l.y <= Math.min(l.h, w.h) * .45) { l.w.push(w); l.h = Math.max(l.h, w.h); } else lines.push({ y: w.y, h: w.h, w: [w], page }); }
    lines.forEach((l, i) => { l.no = i + 1; l.w.sort((a, b) => a.x - b.x); l.w = l.w.filter((w, j) => !j || !(w.t === l.w[j - 1].t && Math.abs(w.x - l.w[j - 1].x) < 1)); }); // bold drawn twice
    return lines;
  }

  /* ---------- pictures of text: free OCR, in the browser ---------- */
  let eye;
  const worker = () => eye ??= (async () => {
    try {
      const js = f => new Promise((ok, no) => { const s = document.createElement('script'); s.src = f; s.onload = ok; s.onerror = no; document.head.append(s); });
      self.Tesseract || await js('/vendor/tesseract/tesseract.min.js');
      let halt; const w = await Promise.race([new Promise((_, no) => { halt = no; setTimeout(no, 90000); }), self.Tesseract.createWorker('eng', 1, { workerPath: '/vendor/tesseract/worker.min.js', corePath: '/vendor/tesseract/core', langPath: '/vendor/tesseract/lang', gzip: true, workerBlobURL: false, cacheMethod: 'none', errorHandler: e => halt(e) })]);
      await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1', user_defined_dpi: '300', load_system_dawg: '0', load_freq_dawg: '0' }); return w;
    } catch (e) { eye = null; console.warn('scan reader', e); throw fail('This is a scan, and the scan reader could not load. Check your connection and try again.'); }
  })();
  /* Table borders confuse OCR, so long straight dark lines are painted out first. */
  function clean(cv) {
    const c = cv.getContext('2d', { willReadFrequently: true }), W = cv.width, H = cv.height, I = c.getImageData(0, 0, W, H), d = I.data, g = new Uint8Array(W * H); let s = 0;
    for (let i = 0; i < g.length; i++) { g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8; s += g[i]; } const T = Math.min(200, s / g.length * .8), min = Math.round(Math.max(W, H) / 32), kill = new Uint8Array(g.length);
    const run = (n, m, at) => { for (let a = 0; a < n; a++) { let st = -1, gap = 0; for (let b = 0; b <= m; b++) { const on = b < m && g[at(a, b)] < T; if (on) { if (st < 0) st = b; gap = 0; } else if (st >= 0 && (++gap > 2 || b === m)) { if (b - gap - st >= min) for (let k = st; k <= b - gap && k < m; k++) kill[at(a, k)] = 1; st = -1; gap = 0; } } } };
    run(H, W, (y, x) => y * W + x); run(W, H, (x, y) => y * W + x);
    for (let i = 0; i < g.length; i++) { const v = kill[i] ? 255 : g[i]; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } c.putImageData(I, 0, 0);
  }
  async function ocr(cv, say, n, of) {
    say?.('Reading scanned page ' + n + ' of ' + of + '. This takes a few seconds a page.'); const w = await worker(); say?.check(); clean(cv);
    const { data } = await w.recognize(cv, { rotateAuto: true }, { text: false, blocks: true }), out = []; say?.check();
    for (const b of data.blocks || []) for (const p of b.paragraphs) for (const l of p.lines) { const base = l.bbox.y1, h = l.bbox.y1 - l.bbox.y0; for (const q of l.words) { const t = q.text.replace(/^[|\[\]_]+|[|\[\]_]+$/g, '').trim(); if (!t || q.confidence < 5) continue; out.push({ t, x: q.bbox.x0, r: q.bbox.x1, y: base, h: Math.max(8, h * .8), ocr: true }); } }
    return out;
  }
  const photo = async (f, say) => { let b; try { b = await createImageBitmap(f); } catch (e) { throw fail('This picture could not be opened. Use a JPG or PNG photo.'); } const k = Math.min(2.5, 3400 / Math.max(b.width, b.height)), cv = document.createElement('canvas'); cv.width = Math.round(b.width * k); cv.height = Math.round(b.height * k); const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.drawImage(b, 0, 0, cv.width, cv.height); const L = toLines(await ocr(cv, say, 1, 1), 1); return { list: [L], blank: L.length ? 0 : 1, scans: 1 }; };
  /* letters that OCR puts in place of digits, and stops and commas swapped */
  const digits = s => s.replace(/[Oo]/g, '0').replace(/[Il|!]/g, '1').replace(/S/g, '5').replace(/B/g, '8');
  function figure(s) { const m = s.replace(/\s/g, '').match(/^(.*?)(CR|DR)?$/i), t = digits(m[1]).replace(/^[^\d(+-]+|[^\d)-]+$/g, ''); if (!/\d/.test(t)) return /^[-—–.~_]*$/.test(m[1]) ? '' : s; const q = t.match(/^(.*?)[.,](\d\d)(\D*)$/); return (q ? q[1].replace(/[.,]/g, '') + '.' + q[2] + q[3] : t.replace(/[.,](?=\d{3})/g, '')) + (m[2] || ''); }
  const day = s => s.replace(/\s*([-/.])\s*/g, '$1').replace(/^[\dOIlSB|]{1,2}(?=[-/. ]?[A-Za-z]{3}|[-/.])/, digits).replace(/[\dOIlSB|]{2,4}$/, digits);

  /* a small notice with a way to stop, because a long scan takes time */
  function notice() {
    let el, stop = false; const say = t => { if (!el) { el = document.createElement('div'); el.id = 'hpdf-note'; el.setAttribute('role', 'status'); el.style = 'position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:99;display:flex;gap:12px;align-items:center;width:max-content;max-width:92vw;box-sizing:border-box;padding:12px 14px 12px 18px;border-radius:16px;background:#062a4a;color:#fff;border:1px solid #16c9c2;font:600 15px/1.4 Inter,system-ui,sans-serif'; const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Stop'; b.style = 'font:inherit;min-height:44px;padding:8px 16px;border-radius:999px;border:1px solid #fff;background:transparent;color:#fff;cursor:pointer'; b.onclick = () => { stop = true; el.firstChild.textContent = 'Stopping…'; }; el.append(document.createElement('span'), b); document.body.append(el); } if (!stop) el.firstChild.textContent = t; };
    say.check = () => { if (stop) throw fail('Reading was stopped.'); }; say.end = () => el?.remove(); return say;
  }
  const join = W => W.reduce((s, w, i) => s + (i && (w.line !== W[i - 1].line ? !/[-/:]$/.test(s) || !/^\d/.test(w.t) : w.x - W[i - 1].r > w.h * .12) ? ' ' : '') + w.t, '');
  const phrases = l => { const out = []; for (const w of l.w) { const p = out[out.length - 1]; if (p && w.x - p.r < w.h * .75) { p.t += (w.x - p.r > w.h * .12 ? ' ' : '') + w.t; p.r = w.r; } else out.push({ t: w.t, x: w.x, r: w.r }); } return out; };

  /* ---------- the heading line, which may be spread over two or three lines ---------- */
  function heading(lines, from) {
    for (let i = from; i < lines.length; i++) {
      let best = null; const cells = [];
      for (let k = 0; k < 3 && i + k < lines.length; k++) {
        const l = lines[i + k]; if (k && l.y - lines[i + k - 1].y > l.h * 1.9) break; const P = phrases(l); if (P.some(p => WHOLE.test(p.t) || /\d{3,}/.test(p.t))) break;
        if (k && best && !P.every(p => cells.some(c => p.x < c.r && p.r > c.x) || kind(p.t))) break;
        for (const p of P) { const c = cells.find(c => p.x < c.r && p.r > c.x); if (c) { c.t += ' ' + p.t; c.x = Math.min(c.x, p.x); c.r = Math.max(c.r, p.r); } else cells.push({ ...p }); }
        const K = cells.map(c => kind(c.t)), good = K.filter(Boolean).length; if (K.includes('date') && K.some(x => CASH.includes(x)) && good >= 3 && good >= cells.length * .6) best = { end: i + k, start: i, cells: cells.map(c => ({ ...c, kind: kind(c.t) })).sort((a, b) => a.x - b.x) };
      }
      if (best) return best;
    }
    return null;
  }

  /* ---------- from lines to rows ---------- */
  function table(P) {
    const rep = new Map(), sig = l => Math.round(l.y / 3) + l.w.map(w => w.t).join(' ').replace(/\d+/g, d => d.length > 6 ? d : '#'); // same words at the same height on most pages: a page header or footer
    if (P.length > 2) for (const p of P) for (const s of new Set(p.map(sig))) rep.set(s, (rep.get(s) || 0) + 1);
    const groups = [], blocks = [], secs = []; let g = null, sec = -1, pre = [];
    for (const lines of P) {
      let at = 0, top = false; for (;;) {
        const h = heading(lines, at), body = lines.slice(at, h ? h.start : lines.length);
        for (const l of body) { if (DATE.test(l.w.slice(0, 3).map(w => w.t).join(' ')) && l.w.some(w => /\d[.,]\d\d$/.test(w.t) && MONEY.test(w.t))) pre = []; else pre.push(l); }
        const was = sec; if (h) { sec = section(secs, sec, pre); pre = []; } if (g && body.length) { blocks.push({ g, top, lines: body, sec: was }); g.lines.push(...body); }
        if (!h) break; const same = groups.find(q => q.cells.length === h.cells.length && q.cells.every((c, i) => c.kind === h.cells[i].kind && Math.abs(c.x - h.cells[i].x) < 4)); g = same || { cells: h.cells, lines: [] }; if (!same) groups.push(g); at = h.end + 1; top = true;
      }
    }
    if (!g) return null;
    for (const q of groups) { // column edges: the emptiest strip between two headings
      const C = q.cells, dc = C.findIndex(c => c.kind === 'date'), near = C[dc], L = q.lines.filter(l => { const w = l.w.find(w => w.r > near.x - 40 && w.x < near.r + 40); return w && DATE.test(l.w.slice(l.w.indexOf(w), l.w.indexOf(w) + 3).map(w => w.t).join(' ')) && l.w.some(w => MONEY.test(w.t)); }), row = new Set(L), rest = q.lines.filter(l => !l.cut && !row.has(l) && (rep.get(sig(l)) || 0) < 3); // the other lines of wrapped cells count too, but less
      q.edge = C.slice(1).map((c, i) => { const a = (C[i].x + C[i].r) / 2, b = (c.x + c.r) / 2, n = Math.max(2, Math.ceil(b - a)), hit = new Float64Array(n + 1); for (const [T, v] of [[L, 1], [rest, .25]]) for (const l of T.slice(0, 4000)) for (const w of l.w) for (let k = Math.max(0, Math.ceil(w.x - a)); k <= Math.min(n, Math.floor(w.r - a)); k++) hit[k] += v;
        for (let k = Math.max(0, Math.ceil(C[i].x - a)); k <= Math.min(n, C[i].r - a); k++) hit[k] += .5; for (let k = Math.max(0, Math.ceil(c.x - a)); k <= n; k++) hit[k] += .5;
        const m = Math.min(...hit); let s = -1, bs = 0, bl = 0; for (let k = 0; k <= n + 1; k++) { if (k <= n && hit[k] === m) { if (s < 0) s = k; } else if (s >= 0) { if (k - s > bl) { bl = k - s; bs = s; } s = -1; } } return a + bs + bl / 2; });
      q.dc = dc; q.cash = C.map((c, i) => CASH.includes(c.kind) ? i : -1).filter(i => i >= 0); q.bal = C.findIndex(c => c.kind === 'bal');
    }
    const base = groups[0], order = q => q === base ? null : q.cells.map(c => { let i = base.cells.findIndex(b => b.kind === c.kind && b.t === c.t); if (i < 0) i = base.cells.findIndex(b => b.kind === c.kind); return i; });
    const split = (q, l) => { const c = q.cells.map(() => []); for (const w of l.w) { const mid = MONEY.test(w.t) && !/^\d{9,}$/.test(w.t) ? w.r - 1 : Math.min(w.x + w.h * .4, (w.x + w.r) / 2); let i = 0; while (i < q.edge.length && mid > q.edge[i]) i++; c[i].push({ ...w, line: l }); } return c; };
    const rows = [], where = [], sets = []; let last = null;
    for (const { g: q, top, lines: every, sec } of blocks) { const lines = every.filter(l => !l.cut);
      const items = []; for (const l of lines) { const c = split(q, l), dt = join(c[q.dc]), starts = DATE.test(dt), cash = [...q.cash, q.bal].some(i => i >= 0 && /\d/.test(join(c[i])) && MONEY.test(join(c[i]).replace(/\s/g, '')) && (starts || /[.,]\d\d/.test(join(c[i]))));
        items.push({ l, c, dt, starts, cash, text: !dt && !cash }); }
      { const a = items.findIndex(x => x.starts), z = items.reduce((m, x, i) => x.starts ? i : m, -1); for (let i = items.length - 1; i >= 0; i--) if ((i < a || i > z && i > 0 && items[i].l.y - items[i - 1].l.y > items[i].l.h * 1.5) && !items[i].cash && (rep.get(sig(items[i].l)) || 0) >= Math.max(3, P.length * .6)) items.splice(i, 1); }
      sets.push({ q, top, items, sec }); }
    for (const { q, items } of sets) items.forEach((x, i) => { // is the date level with the top of each row, or with its middle?
      const a = items[i - 1], b = items[i + 1]; if (!x.text) return; const up = a ? x.l.y - a.l.y : Infinity, dn = b ? b.l.y - x.l.y : Infinity; if (b?.starts && dn < up * .85 && dn < x.l.h * 2) q.above = (q.above || 0) + 1; if (a?.starts && up < dn * .85 && up < x.l.h * 2) q.below = (q.below || 0) + 1; });
    /* Rows centred on the date reach as far above it as below it. That shows which row a line belongs to when a page ends inside a row. */
    const add = (r, x, dc) => { x.c.forEach((a, i) => { if (i === dc && WHOLE.test(join(r.c[i])) && !more(join(r.c[i]), join(a))) return; r.c[i].push(...a); }); r.cash ||= x.cash; };
    const far = (y, L) => L.reduce((m, x) => Math.max(m, Math.abs(x.l.y - y)), 0); let end = null, over = [];
    function centred(items) {
      const S = items.filter(x => x.row); if (!S.length) return; for (const y of S) { const i = items.indexOf(y), n = items[i + 1]; y.mid = !y.cash && n?.cash && !n.starts && n.l.y - y.l.y < y.l.h * 1.5 ? n.l.y : y.l.y; y.row.pre = []; y.row.post = []; y.row.y = y.mid; }
      let lead = []; for (const x of items) { if (x.row) continue; const tail = (REST.test(x.dt) || CLOCK.test(x.dt)) && !x.cash; if (!x.text && !tail) continue; if (tail) { const b = S.filter(y => y.l.y < x.l.y).pop(); b ? b.row.post.push(x) : end && lead.push(x); continue; } let b = S[0]; for (const y of S) if (Math.abs(y.mid - x.l.y) < Math.abs(b.mid - x.l.y)) b = y; if (Math.abs(b.mid - x.l.y) < x.l.h * 7) (x.l.y < b.mid ? b.row.pre : b.row.post).push(x); }
      const A = S[0].row, Z = S[S.length - 1].row, h = S[0].l.h * .3, D = far(A.y, A.post);
      if (end && far(end.y, end.pre) > far(end.y, end.post.filter(x => !over.includes(x))) + h) { const L = A.pre.filter(x => A.y - x.l.y > D + h); A.pre = A.pre.filter(x => !L.includes(x)); end.post.push(...lead, ...L); }
      else { end?.post.push(...lead); if (over.length && D > far(A.y, A.pre) + h) { end.post = end.post.filter(x => !over.includes(x)); A.pre.unshift(...over); } }
      const U = far(Z.y, Z.pre); end = Z; over = Z.post.filter(x => x.l.y - Z.y > U + h);
    }
    let inSec = sets[0]?.sec; for (const { q, top, items, sec } of sets) { if (sec !== inSec) { inSec = sec; last = null; end = null; over = []; }
      const map = order(q);
      const D = items.filter(x => x.starts); if (!D.length && !(top && last)) { items.filter(x => x.cash).forEach(x => { const r = x.c.map(join); r.sec = sec; rows.push(r); where.push(x.l); }); continue; }
      const f = items.findIndex(x => x.starts), mid = (q.above || 0) > (q.below || 0) * .3, R = []; let cur = null, prev = null, shut = false; const open = x => { cur = { c: x.c.map(a => [...a]), l: x.l, cash: x.cash }; R.push(cur); shut = false; };
      if (mid) { for (const x of items) if (x.starts) x.row = { c: x.c.map(a => [...a]), l: x.l, cash: x.cash, dc: q.dc }; centred(items); }
      items.forEach((x, i) => {
        const near = prev && x.l.y - prev.l.y < Math.max(x.l.h, prev.l.h) * 2.3; prev = x;
        if (x.starts) { if (mid) { cur = x.row; R.push(cur); shut = false; } else open(x); return; }
        if (x.cash) { if (cur && !cur.cash && near && !shut && !(x.dt && WHOLE.test(join(cur.c[q.dc])) && !more(join(cur.c[q.dc]), x.dt))) { add(cur, x, q.dc); return; } open(x); cur.alone = true; return; }
        if (mid) return;
        const tail = x.dt && cur && !WHOLE.test(join(cur.c[q.dc])) || cur && more(join(cur.c[q.dc]), x.dt) || /^\d{1,2}:\d\d/.test(x.dt);
        if (!cur) { if (top && last && x.text && f !== 0 && (!i || near)) add(last, x, q.dc); return; }
        if (cur.alone || shut || !near || x.dt && !tail) { shut = true; return; } add(cur, x, q.dc);
      });
      for (const r of R) { rows.push(r); where.push(r.l); r.map = map; r.sec = sec; } if (R.length) last = R.filter(r => !r.alone).pop() || last;
    }
    for (const r of rows) { if (r.pre) r.c = r.c.map((a, i) => [...r.pre.flatMap(x => x.c[i]), ...a]); r.post?.forEach(x => add(r, x, r.dc)); }
    const W = base.cells.length, text = rows.map(r => { if (Array.isArray(r)) return r; const t = r.c.map(join); if (!r.map) return t; const o = Array(W).fill(''); t.forEach((x, i) => { if (r.map[i] >= 0 && x) o[r.map[i]] += (o[r.map[i]] ? ' ' : '') + x; }); return o; });
    const seen = {}, names = base.cells.map((c, i) => { if (c.kind === 'both') return text.some(r => /^(d|c|dr|cr)$/i.test(r[i])) ? 'Type' : 'Amount'; if (c.kind === 'date' && !/date/i.test(c.t)) return 'Transaction date'; const n = c.t; seen[n] = (seen[n] || 0) + 1; return n; });
    return settle({ rows: [names, ...text], where: [null, ...where] }, rows.map(r => Math.max(0, r.sec)), secs.length ? secs : [{}]);
  }

  /* ---------- one file can hold several accounts, each with its own totals and headings ---------- */
  const TITLE = /^\W*((?:[a-z][\w-]*\s+){0,3}(?:account|wallet))\s+period\b/i, NUMBER = /account\s*(?:no|number|#)\W*(\d{8,12})\b/i, SUMMARY = /(opening|closing) balance|total (debit|credit)|(debit|credit) count|account (number|name|statement|type)/i;
  function section(secs, now, pre) { // the lines between the last transaction and a heading: do they name another account?
    const T = pre.map(l => join(l.w)); let name = '', key = ''; T.forEach(t => { const a = t.match(TITLE), b = t.match(NUMBER); if (a) { name = a[1].replace(/\s+/g, ' '); key = name.toLowerCase(); } else if (b && !key) { name = 'Account ending ' + b[1].slice(-4); key = b[1]; } });
    if (now >= 0 && (!key || !secs[now].key || secs[now].key === key)) return now;
    if (now >= 0) { const i = T.findIndex(t => SUMMARY.test(t) || TITLE.test(t) || NUMBER.test(t)); pre.slice(i).forEach(l => { l.cut = true; }); const old = secs.findIndex(s => s.key === key); if (old >= 0) return old; }
    const all = T.join(' '); secs.push({ key, name, totals: /total debit/i.test(all) && /total credit/i.test(all), figures: new Set((all.match(/\d[\d,]*\.\d\d(?!\d)/g) || []).map(cents)) }); return secs.length - 1;
  }
  const NONE = /^([-–—−]+|nil|n\/a)$/i, cents = s => { s = String(s ?? '').trim(); if (!/\d/.test(s) || !/^[-+(₦\sNG=]*[\d,]+(\.\d{1,2})?\)?\s*(CR|DR)?-?$/i.test(s)) return null; const n = Math.round(parseFloat(s.replace(/[^\d.]/g, '')) * 100); return /^\W*-|^\(|-$|DR$/i.test(s.replace(/₦/g, '')) ? -n : n; };
  const when = s => { let m = s.match(/^(\d{1,2})[-/. ]*([a-z]{3})[a-z]*[-/. ,]*(\d{4})/i), y, mo, d; if (m) { [d, mo, y] = [+m[1], MON.split('|').indexOf(m[2].toLowerCase()), +m[3]]; } else if (m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)) [y, mo, d] = [+m[1], m[2] - 1, +m[3]]; else if (m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/)) [d, mo, y] = [+m[1], m[2] - 1, +m[3]]; else return null; const t = s.match(/(\d{1,2}):(\d\d)(?::(\d\d))?/) || [0, 0, 0, 0]; return Date.UTC(y, mo, d, +t[1], +t[2], +(t[3] || 0)); };
  /* Empty amounts, the order of lines, and the statement's own totals, account by account. */
  function settle(t, sec, secs) {
    const K = t.rows[0].map(kindOf), di = K.indexOf('date'), bi = K.indexOf('bal'), ii = K.indexOf('in'), oi = K.indexOf('out');
    for (const r of t.rows.slice(1)) K.forEach((k, j) => { if ((CASH.includes(k) || k === 'bal') && NONE.test(r[j].trim())) r[j] = ''; });
    const all = t.rows.slice(1).map((r, i) => ({ r, w: t.where[i + 1], s: sec[i], d: r[di].slice(0, 11), amt: ii < 0 || oi < 0 ? null : (cents(r[ii]) ?? 0) - Math.abs(cents(r[oi]) ?? 0), bal: bi < 0 ? null : cents(r[bi]) }));
    const ok = x => x.amt && x.bal !== null, follow = (L, move) => { const left = [...L], out = []; let p = null, breaks = 0, moved = 0; while (left.length) { let k = 0; if (p !== null) { const hit = i => p + left[i].amt === left[i].bal; if (!hit(0)) { let n = 1; while (move && n < 12 && n < left.length && left[n].d === left[0].d && !hit(n)) n++; if (move && n < 12 && n < left.length && left[n].d === left[0].d) { k = n; moved++; } else breaks++; } } const x = left.splice(k, 1)[0]; out.push(x); p = x.bal; } return { out, breaks, moved }; };
    t.acc = secs.map((s, i) => { let L = all.filter(x => x.s === i); const a = { name: s.name || '', L, moved: 0, breaks: null }, M = L.filter(ok);
      if (M.length > 2 && M.length === L.length) { const up = follow(L), back = [...L].reverse(), dn = follow(back), rev = dn.breaks < up.breaks, plain = rev ? dn : up; let best = plain; if (plain.breaks) { const x = follow(L, true), y = follow(back, true), z = y.breaks < x.breaks ? y : x; if (z.breaks < plain.breaks * .5) { best = z; a.moved = z.moved; a.L = z === y ? [...z.out].reverse() : z.out; } a.rev = z === y; } else a.rev = rev; a.breaks = best.breaks; }
      a.in = L.reduce((n, x) => n + Math.max(0, x.amt || 0), 0); a.out = L.reduce((n, x) => n - Math.min(0, x.amt || 0), 0); a.printed = s.totals && ii >= 0 && oi >= 0 ? s.figures.has(a.in) && s.figures.has(a.out) : null; return a; }).filter(a => a.L.length);
    return Object.assign(t, put(t, t.acc.flatMap(a => a.L)));
  }
  const put = (t, L) => ({ rows: [t.rows[0], ...L.map(x => x.r)], where: [null, ...L.map(x => x.w)] });
  /* Several accounts as one: a move from one to the other is on both lists, so both lines are left out. */
  function together(t) {
    const A = t.acc, H = [...t.rows[0]], K = H.map(kindOf), di = K.indexOf('date'), bi = K.indexOf('bal'), de = K.indexOf('desc'), wait = new Map(), gone = new Set(), plain = x => (x.r[de] || '').toLowerCase().replace(/\W/g, '');
    const key = (x, n) => x.r[di] + '|' + n; A.forEach((a, i) => { for (const x of a.L) { if (!x.amt) continue; const q = wait.get(key(x, -x.amt)) || [], j = q.findIndex(y => y.s !== x.s && (/\d:\d\d/.test(x.r[di]) || plain(x) === plain(y))); if (j >= 0) { gone.add(x); gone.add(q[j]); q.splice(j, 1); } else { const k = key(x, x.amt); wait.has(k) ? wait.get(k).push(x) : wait.set(k, [x]); } } });
    const L = A.flatMap(a => a.rev ? [...a.L].reverse() : a.L).filter(x => !gone.has(x)), T = new Map(L.map(x => [x, when(x.r[di])])); if ([...T.values()].every(v => v !== null)) L.sort((a, b) => T.get(a) - T.get(b));
    const sure = bi >= 0 && A.every(a => a.breaks === 0); let b = sure ? A.reduce((n, a) => { const f = a.rev ? a.L[a.L.length - 1] : a.L[0]; return n + f.bal - f.amt; }, 0) : 0; if (bi >= 0) H[bi] = 'Balance of all accounts';
    return { rows: [H, ...L.map(x => { const r = [...x.r]; if (bi >= 0) r[bi] = sure ? ((b += x.amt) / 100).toFixed(2) : ''; return r; })], where: [null, ...L.map(x => x.w)], pairs: gone.size / 2 };
  }
  const num = n => n.toLocaleString('en-NG'), naira = k => (k / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const says = a => (a.name || 'The statement') + ': ' + num(a.L.length) + ' lines, money in ' + naira(a.in) + ', money out ' + naira(a.out) + (a.printed ? ', the same as the totals printed on the statement' : a.printed === false ? '. These are not the totals printed on the statement, so a line may be missing or changed' : '') + (a.breaks ? '. The balance breaks at ' + num(a.breaks) + ' line' + (a.breaks > 1 ? 's' : '') : '') + '.' + (a.moved ? ' ' + num(a.moved) + ' lines were printed out of order, such as a payment shown before the money it was paid from. They were put in the order the balance shows.' : '');
  async function account(t) {
    if (t.acc.length < 2) { t.about = t.acc.filter(a => a.printed !== null || a.moved).map(says); t.bad = t.acc.some(a => a.printed === false); return t; }
    const all = together(t), i = typeof document === 'undefined' ? -1 : await which(t.acc, all); if (i === null) throw fail('No account was chosen, so the file was not read. Add it again and choose one.');
    if (i >= 0) { const a = t.acc[i]; return { ...t, ...put(t, a.L), about: ['This file holds ' + t.acc.length + ' accounts. You chose ' + a.name + '.', says(a)], bad: a.printed === false }; }
    return { ...t, rows: all.rows, where: all.where, bad: t.acc.some(a => a.printed === false || a.breaks), about: ['This file holds ' + t.acc.length + ' accounts, read together. ' + num(all.pairs) + ' move' + (all.pairs === 1 ? '' : 's') + ' between them ' + (all.pairs === 1 ? 'was' : 'were') + ' left out, so nothing is counted twice. ' + num(all.rows.length - 1) + ' lines remain.' + (t.acc.every(a => a.breaks === 0) ? ' The balance shown is all the accounts added together.' : ''), ...t.acc.map(says)] };
  }
  function which(acc, all) {
    return new Promise(done => {
      const d = document.createElement('dialog'), mk = (t, x, s) => Object.assign(document.createElement(t), x, s && { style: s }), n = acc.length === 2 ? 'two' : String(acc.length); d.id = 'hpdf-which'; d.setAttribute('aria-labelledby', 'hpdf-wt');
      d.style = 'border:1px solid #8fb0c2;border-radius:18px;padding:22px;width:min(460px,92vw);box-sizing:border-box;background:light-dark(#fff,#0c2133);color:light-dark(#10202c,#e7eff4);font:16px/1.5 Inter,system-ui,sans-serif'; let v = null;
      const box = mk('div', {}, 'display:grid;gap:10px'); box.append(mk('b', { id: 'hpdf-wt', textContent: 'This statement holds ' + n + ' accounts' }), mk('span', { textContent: 'Which one do you want to read?' }));
      const add = (i, a, b, on) => { const e = mk('button', { type: 'button' }, 'font:inherit;text-align:left;min-height:44px;padding:12px 16px;border-radius:12px;cursor:pointer;display:grid;gap:2px;' + (on ? 'background:#16c9c2;color:#03222f;border:1px solid #16c9c2' : 'background:transparent;color:inherit;border:1px solid #8fb0c2')); e.dataset.i = i; e.append(mk('b', { textContent: a }), mk('span', { textContent: b }, 'font-size:15px')); e.onclick = () => { v = i; d.close(); }; box.append(e); };
      add(-1, acc.length === 2 ? 'Both together' : 'All together', num(all.rows.length - 1) + ' lines. ' + (all.pairs ? num(all.pairs) + ' moves between the accounts are left out, so nothing is counted twice.' : 'No moves between the accounts were found.'), true); acc.forEach((a, i) => add(i, a.name || 'Account ' + (i + 1), num(a.L.length) + ' lines, ' + naira(a.in) + ' in and ' + naira(a.out) + ' out', false));
      const no = mk('button', { type: 'button', textContent: 'Cancel' }, 'font:inherit;min-height:44px;padding:9px 18px;border:0;background:transparent;color:inherit;cursor:pointer;justify-self:start;text-decoration:underline'); no.onclick = () => d.close(); box.append(no); d.append(box); document.body.append(d); d.onclose = () => { d.remove(); done(v); }; d.showModal();
    });
  }

  /* ---------- password box, drawn on the page because pop-ups are blocked in some places ---------- */
  function ask(name, wrong) {
    return new Promise(done => {
      const d = document.createElement('dialog'), mk = (t, x = {}, s = '') => Object.assign(document.createElement(t), x, s && { style: s });
      d.style = 'border:1px solid #8fb0c2;border-radius:18px;padding:22px;width:min(420px,92vw);background:light-dark(#fff,#0c2133);color:light-dark(#10202c,#e7eff4);font:16px/1.5 Inter,system-ui,sans-serif';
      const f = mk('form', {}, 'display:grid;gap:12px;margin:0'), i = mk('input', { type: 'password', id: 'hpdf-pw', autocomplete: 'off', required: true }, 'font:inherit;min-height:44px;padding:9px 12px;border:1px solid #8fb0c2;border-radius:12px;background:transparent;color:inherit;width:100%;box-sizing:border-box');
      const b = 'font:inherit;font-weight:700;min-height:44px;padding:9px 18px;border-radius:999px;cursor:pointer;', r = mk('div', {}, 'display:flex;gap:8px;flex-wrap:wrap'), no = mk('button', { type: 'button', textContent: 'Cancel' }, b + 'background:transparent;color:inherit;border:1px solid #8fb0c2');
      r.append(mk('button', { textContent: 'Open the statement' }, b + 'background:#16c9c2;color:#03222f;border:0'), no);
      f.append(mk('b', { textContent: 'This PDF is locked' }), mk('label', { htmlFor: 'hpdf-pw', textContent: 'Enter the password for ' + name + '. Many banks use your account number or date of birth. It is used only to open the file here and is not saved.' }), i);
      if (wrong) f.append(mk('p', { textContent: 'That password did not open the file. Try again.', role: 'alert' }, 'margin:0;color:light-dark(#c4251a,#ff7a6e);font-weight:600')); f.append(r); d.append(f); document.body.append(d);
      let v = null; f.onsubmit = e => { e.preventDefault(); v = i.value; d.close(); }; no.onclick = () => d.close(); d.onclose = () => { i.value = ''; d.remove(); done(v); }; d.showModal(); i.focus();
    });
  }

  const IMG = /\.(jpe?g|png|webp|bmp)$/i;
  async function load(f, password, say) {
    const name = f.name || 'this file'; let p, pw = password; if (IMG.test(name)) p = await photo(f, say); else { const bytes = new Uint8Array(await f.arrayBuffer());
    for (;;) { try { p = await pages(bytes.slice(), pw, say); break; } catch (e) { if (!e.password || password !== undefined || typeof document === 'undefined') throw e; pw = await ask(name, e.password === 'wrong'); if (pw === null) throw fail('The PDF was not opened because it needs a password.'); } } }
    if (p.blank === p.list.length) throw fail('No text could be read in this file. Take a clearer, straight photo, or ask for a PDF, Excel or CSV copy.'); return p;
  }
  const opened = async (f, password, fn) => { const say = typeof document === 'undefined' ? null : notice(); try { const p = await load(f, password, say); return { ...await fn(p), pages: p.list.length, blank: p.blank, scans: p.scans }; } finally { say?.end(); } };
  const rows = (f, password) => opened(f, password, async p => { const t = table(p.list); if (!t || t.rows.length < 2) throw fail(p.scans ? 'No list of transactions could be read in this scan. The heading line, with the date and the debit and credit columns, must be clear and straight.' : 'No list of transactions was found in this PDF. It needs a heading line with a date and debit, credit or amount columns.'); return account(t); });

  /* ---------- any other list: a heading line over columns, with or without dates and money ---------- */
  function grid(P, scans) {
    const all = P.flat().map(l => ({ l, p: phrases(l) })), NUM = /^[-+(₦#\d.,\s)%/]+$/, hits = (h, r) => r.filter(p => h.filter(c => p.x < c.r + 2 && p.r > c.x - 2).length === 1).length;
    let best = null; all.slice(0, 150).forEach((a, i) => { const h = a.p; if (h.length < 2 || h.some(p => p.t.length > 44) || h.filter(p => NUM.test(p.t)).length > h.length * .3) return; let ok = 0, n = 0; for (const b of all.slice(i + 1, i + 61)) { if (b.p.length < 2) continue; n++; if (b.p.length <= h.length + 1 && hits(h, b.p) >= b.p.length * .5) ok++; } if (!ok || ok < n * .4) return; const s = ok * Math.min(h.length, 8); if (!best || s > best.s * 1.15) best = { s, i, h }; });
    if (!best) return null;
    const C = best.h.map(c => ({ ...c })), first = C.map(c => c.t).join('|'); let at = best.i + 1; { const b = all[at]; if (b && b.p.length < C.length && b.l.page === all[best.i].l.page && b.l.y - all[best.i].l.y < b.l.h * 1.7 && b.p.every(p => !/\d/.test(p.t) && C.some(c => p.x < c.r && p.r > c.x)) && all[at + 1]?.p.length > b.p.length && all[at + 1].l.y - b.l.y > b.l.h * 1.15) { b.p.forEach(p => { const c = C.find(c => p.x < c.r && p.r > c.x); c.t += ' ' + p.t; c.x = Math.min(c.x, p.x); c.r = Math.max(c.r, p.r); }); at++; } }
    const body = all.slice(at).filter(a => a.p.map(p => p.t).join('|') !== first), L = body.filter(a => a.p.length > 1).slice(0, 4000);
    const edge = C.slice(1).map((c, i) => { const a = (C[i].x + C[i].r) / 2, b = (c.x + c.r) / 2, n = Math.max(2, Math.ceil(b - a)), hit = new Float64Array(n + 1); for (const { l } of L) for (const w of l.w) for (let k = Math.max(0, Math.ceil(w.x - a)); k <= Math.min(n, Math.floor(w.r - a)); k++) hit[k]++;
      for (let k = 0; k <= Math.min(n, C[i].r - a); k++) hit[k] += .5; for (let k = Math.max(0, Math.ceil(c.x - a)); k <= n; k++) hit[k] += .5; const m = Math.min(...hit); let s = -1, bs = 0, bl = 0; for (let k = 0; k <= n + 1; k++) { if (k <= n && hit[k] === m) { if (s < 0) s = k; } else if (s >= 0) { if (k - s > bl) { bl = k - s; bs = s; } s = -1; } } return a + bs + bl / 2; });
    const rep = new Map(), sig = l => Math.round(l.y / 3) + l.w.map(w => w.t).join(' ').replace(/\d+/g, d => d.length > 6 ? d : '#'); if (P.length > 2) for (const p of P) for (const s of new Set(p.map(sig))) rep.set(s, (rep.get(s) || 0) + 1);
    const out = [], where = [null]; let last = null, left = 0; for (const { l } of body) {
      if ((rep.get(sig(l)) || 0) >= Math.max(3, P.length * .6)) continue; const c = C.map(() => []); for (const w of l.w) { const mid = MONEY.test(w.t) && !/^\d{9,}$/.test(w.t) ? w.r - 1 : Math.min(w.x + w.h * .4, (w.x + w.r) / 2); let i = 0; while (i < edge.length && mid > edge[i]) i++; c[i].push({ ...w, line: l }); }
      const t = c.map(join), n = t.filter(Boolean).length, near = last && l.page === last.page && l.y - last.y < Math.max(l.h, last.h) * 1.6;
      if (near && !t[0] && n && n < C.length && !t.some(x => /\d[.,]\d\d$/.test(x))) { const r = out[out.length - 1]; t.forEach((x, i) => { if (x) r[i] += (r[i] ? ' ' : '') + x; }); last = l; continue; }
      if (n < 2) { if (n) left++; continue; } out.push(t); where.push(l); last = l; }
    if (!out.length) return null; if (scans) C.forEach((c, j) => { const v = out.map(r => r[j]).filter(Boolean); if (v.filter(x => /\d.*[.,]\d/.test(x)).length > v.length * .5) out.forEach(r => { r[j] = figure(r[j]); }); });
    return { rows: [C.map(c => c.t), ...out], where, left };
  }
  /* A statement when the headings show dates and money, otherwise any list. */
  const list = (f, password) => opened(f, password, p => { const t = table(p.list), g = grid(p.list, p.scans), pick = t && t.rows.length > 1 && (!g || t.rows.length >= g.rows.length * .6) ? t : g; if (!pick) throw fail('No list with a heading line was found in this file. The columns need headings, such as Name and Amount.'); return pick === t ? account(t) : pick; });
  const text = (f, password) => opened(f, password, p => ({ text: p.list.map(l => l.map(x => join(x.w)).join('\n')).join('\n\n') }));

  /* Read a statement and test it. RX is the page's own engine. */
  async function read(f, kind, RX, password) {
    const t = await rows(f, password), H = t.rows[0], sets = H.map(kindOf), bi = sets.indexOf('bal'), di = sets.indexOf('date');
    if (t.scans) for (const r of t.rows.slice(1)) sets.forEach((k, j) => { if (CASH.includes(k) || k === 'bal') r[j] = figure(r[j]); else if (k === 'date') r[j] = day(r[j]); });
    const lost = t.scans ? recover(t.rows, sets, RX) : [];
    /* a date printed once for several lines: carry it down only when the running balance proves the line follows */
    if (bi >= 0) for (let i = 2; i < t.rows.length; i++) { const r = t.rows[i], q = t.rows[i - 1]; if (r[di] || !q[di]) continue; const b = RX.kobo(r[bi]), a = RX.kobo(q[bi]), v = sets.map((k, j) => CASH.includes(k) ? RX.kobo(r[j]) : 0).filter(Boolean); if (r[bi] && q[bi] && v.length === 1 && v[0] !== null && Math.abs(b - a) === Math.abs(v[0])) r[di] = q[di]; }
    const o = RX.read(t.rows, kind), about = t.about || [], place = n => { const l = t.where[n - 1]; return l ? l.no + ' on page ' + l.page : n; }; o.pdf = true;
    if (bi >= 0 && !o.balance && o.rows.length > 2) { // money in and out may be the wrong way round: the balance settles it
      const L = o.rows; for (const A of [L, [...L].reverse()]) { let ok = 0; const d = A.map((r, i) => i && r.bal !== undefined && A[i - 1].bal !== undefined ? r.bal - A[i - 1].bal : null); d.forEach((x, i) => { if (x !== null && Math.abs(x) === Math.abs(A[i].amt)) ok++; }); if (ok < (L.length - 1) * .9) continue; let turned = 0, n = 0; d.forEach((x, i) => { if (x !== null && Math.abs(x) === Math.abs(A[i].amt)) { n++; if (x !== A[i].amt) turned++; A[i].amt = x; } }); if (turned === n && d[0] === null) A[0].amt = -A[0].amt; o.balance = RX.balances(L); if (o.balance) o.notes.push('Money in and money out were worked out from the running balance.'); break; }
    }
    const f2 = k => (k / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), fixed = t.scans && o.rows.some(r => r.bal !== undefined) ? repair(o, RX) : [], sum = s => o.rows.reduce((a, r) => a + (Math.sign(r.amt) === s ? Math.abs(r.amt) : 0), 0);
    const total = o.rows.length + ' lines, money in ' + f2(sum(1)) + ', money out ' + f2(sum(-1));
    if (fixed.length) o.notes.push(fixed.length + ' figure' + (fixed.length > 1 ? 's were' : ' was') + ' misread and corrected with the running balance. Compare with the paper: ' + fixed.slice(0, 8).map(x => 'line ' + place(x.r.line) + ', read ' + f2(x.was) + ', now ' + f2(x.now)).join('; ') + (fixed.length > 8 ? '; and ' + (fixed.length - 8) + ' more' : '') + '.');
    if (lost.length) o.notes.push(lost.length + ' figure' + (lost.length > 1 ? 's were' : ' was') + ' hard to read and worked out. Compare with the paper: ' + lost.slice(0, 8).map(x => 'line ' + place(t.rows.indexOf(x.r) + 1) + ', read "' + x.was + '", now ' + x.r[x.j]).join('; ') + (lost.length > 8 ? '; and ' + (lost.length - 8) + ' more' : '') + '.');
    if (o.balance && !o.balance.breaks.length) o.notes.unshift('Read from ' + t.pages + (t.scans ? ' scanned' : ' PDF') + ' page' + (t.pages > 1 ? 's' : '') + '. ' + (o.balance.checked < o.rows.length ? 'Every line after the first agrees with the running balance. Check the first line yourself.' : 'Every line agrees with the running balance.'));
    else if (o.balance) o.notes.unshift('Read from a ' + (t.scans ? 'scan' : 'PDF') + ', but ' + o.balance.breaks.length + ' balance' + (o.balance.breaks.length > 1 ? 's do' : ' does') + ' not follow from the line before. Compare those lines with the statement.');
    else o.notes.unshift('Read from a ' + (t.scans ? 'scan' : 'PDF') + ' with no ' + (bi >= 0 ? 'running balance that agrees' : 'running balance') + ', so the reading could not be proved. Compare these with the statement: ' + total + '.');
    if (t.blank) o.notes.push(t.blank + ' page' + (t.blank > 1 ? 's have' : ' has') + ' no readable text and ' + (t.blank > 1 ? 'were' : 'was') + ' left out.');
    if (about.length) { const first = o.notes.shift(); o.notes.unshift(...about, ...(t.acc.length > 1 && t.acc.every(a => a.breaks === 0) && !o.skipped.length ? [] : [first])); }
    o.scanned = !!t.scans; o.fixed = fixed.map(x => ({ line: place(x.r.line), was: x.was, now: x.now }));
    o.proved = !!o.balance && !o.balance.breaks.length && !t.bad; for (const r of o.rows) r.line = place(r.line); for (const s of o.skipped) s.line = place(s.line); return o;
  }
  /* One misread figure breaks the balance in a way that shows which figure it was. A figure is changed only when the lines on
     both sides agree on the answer and the reading is close to it. The change is always reported, since a real alteration on
     the paper would look the same. */
  function repair(o, RX) {
    const out = [], near = (a, b) => { const x = String(Math.abs(a)), y = String(Math.abs(b)); if (Math.abs(x.length - y.length) > 1) return false; let p = Array.from({ length: y.length + 1 }, (_, i) => i); for (let i = 1; i <= x.length; i++) { const c = [i]; for (let j = 1; j <= y.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (x[i - 1] !== y[j - 1])); p = c; } return p[y.length] <= Math.max(1, Math.floor(x.length / 3)); };
    const go = L => { for (let i = 1; i < L.length; i++) { const p = L[i - 1], r = L[i], n = L[i + 1]; if (p.bal === undefined || p.bal + r.amt === r.bal) continue;
      if (r.bal === undefined) { if (n && n.bal !== undefined && p.bal + r.amt + n.amt === n.bal) r.bal = p.bal + r.amt; continue; }
      if (n && n.bal !== undefined && r.bal + n.amt === n.bal && near(r.amt, r.bal - p.bal)) { out.push({ r, was: r.amt, now: r.bal - p.bal }); r.amt = r.bal - p.bal; }
      else if (n && n.bal !== undefined && p.bal + r.amt + n.amt === n.bal && near(r.bal, p.bal + r.amt)) { out.push({ r, was: r.bal, now: p.bal + r.amt }); r.bal = p.bal + r.amt; } } };
    const ok = A => A.reduce((n, r, i) => n + (i && A[i - 1].bal + r.amt === r.bal ? 1 : 0), 0), F = o.rows, B = [...F].reverse(); go(ok(F) >= ok(B) ? F : B); if (out.length) o.balance = RX.balances(F); return out;
  }
  /* Scans only: put back a lost decimal point, and work out an amount that cannot be read from the balances around it. */
  function recover(T, sets, RX) {
    const lost = [], bi = sets.indexOf('bal'), cash = sets.map((k, j) => CASH.includes(k) || k === 'both' ? j : -1).filter(j => j >= 0), all = bi < 0 ? cash : [...cash, bi], B = T.slice(1);
    const has = all.flatMap(j => B.map(r => r[j])).filter(x => /\d/.test(x)), dec = has.filter(x => /\.\d\d(\D|$)/.test(x)).length;
    if (dec > has.length * .8) for (const r of B) for (const j of all) if (/^\D*\d{3,}\D*$/.test(r[j])) { const was = r[j]; r[j] = r[j].replace(/(\d+)(\d\d)/, '$1.$2'); lost.push({ r, j, was }); }
    if (bi >= 0) { const val = r => { const v = cash.map(j => RX.kobo(r[j])); return v.includes(null) ? null : v.filter(Boolean).length === 1 ? Math.abs(v.find(Boolean)) : null; }, bal = r => /\d/.test(r[bi]) ? RX.kobo(r[bi]) : null;
      let up = 0, down = 0; B.forEach((r, i) => { const v = val(r); if (v === null) return; const b = bal(r), p = i && bal(B[i - 1]), n = i + 1 < B.length && bal(B[i + 1]); if (i && Math.abs(b - p) === v) up++; if (n !== false && Math.abs(b - n) === v) down++; }); const S = up >= down ? B : [...B].reverse();
      S.forEach((r, i) => { if (!i || i + 1 >= S.length || val(r) !== null || !cash.some(j => /\d/.test(r[j]))) return; const p = bal(S[i - 1]), b = bal(r), n = bal(S[i + 1]), nv = val(S[i + 1]); if (p === null || b === null || n === null || nv === null || p === b || Math.abs(n - b) !== nv) return;
        const d = b - p, j = sets.indexOf(d < 0 ? 'out' : 'in') >= 0 ? sets.indexOf(d < 0 ? 'out' : 'in') : cash[0], was = cash.map(j => r[j]).filter(Boolean).join(' '); cash.forEach(j => { r[j] = ''; }); r[j] = (sets[j] === 'amt' && d < 0 ? '-' : '') + (Math.abs(d) / 100).toFixed(2); lost.push({ r, j, was }); }); }
    return lost;
  }
  const kindOf = t => t === 'Amount' ? 'amt' : t === 'Type' ? 'other' : kind(t);
  const is = async f => /\.pdf$/i.test(f.name) || IMG.test(f.name) || (await f.slice(0, 5).text()) === '%PDF-';
  return { read, rows, list, text, is };
})();
if (typeof module !== 'undefined') module.exports = HPDF;

export default HPDF;
