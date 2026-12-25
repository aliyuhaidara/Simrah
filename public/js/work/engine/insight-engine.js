// Written by tools/suites/build.mjs from the applications in public/suite. Change it there, not here.

/* Insight Studio engine, by Haidar IT Solutions.
   No page code in here, so every calculation can be tested on its own. */
(function (root) {
  'use strict';
  const T = {};
  const isBlank = v => v === null || v === undefined || v === '';
  T.isBlank = isBlank;

  /* ---------- exact adding: errors from decimals are carried, not dropped ---------- */
  T.sum = function (a) {
    let s = 0, c = 0;
    for (const x of a) {
      const t = s + x;
      c += Math.abs(s) >= Math.abs(x) ? (s - t) + x : (x - t) + s;
      s = t;
    }
    return Math.round((s + c) * 1e6) / 1e6;
  };
  const sorted = a => a.slice().sort((x, y) => x - y);
  T.quantile = function (a, q) {
    if (!a.length) return null;
    const s = sorted(a), i = (s.length - 1) * q, lo = Math.floor(i);
    return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo);
  };

  /* ---------- reading files ---------- */
  T.parseCSV = function (text) {
    text = String(text).replace(/^\uFEFF/, '');
    const delim = sniff(text), rows = [];
    let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"' && cell.trim() === '') { q = true; cell = ''; }
      else if (ch === delim) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(r => r.some(c => String(c).trim() !== ''));
  };
  function sniff(text) {
    const n = { ',': 0, ';': 0, '\t': 0, '|': 0 };
    let q = false, lines = 0;
    for (let i = 0; i < text.length && lines < 5; i++) {
      const ch = text[i];
      if (ch === '"') q = !q;
      else if (!q && ch in n) n[ch]++;
      else if (!q && ch === '\n') lines++;
    }
    return Object.keys(n).reduce((a, b) => (n[b] > n[a] ? b : a), ',');
  }

  async function inflate(bytes) {
    const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }
  T.unzip = async function (buf) {
    const b = new Uint8Array(buf), v = new DataView(b.buffer, b.byteOffset, b.byteLength), out = {};
    let e = b.length - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('This file is not a readable Excel workbook. Save it again as .xlsx or .csv.');
    let p = v.getUint32(e + 16, true);
    const n = v.getUint16(e + 10, true), dec = new TextDecoder();
    for (let i = 0; i < n; i++) {
      const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true);
      const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true);
      const off = v.getUint32(p + 42, true), name = dec.decode(b.subarray(p + 46, p + 46 + nl));
      const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true);
      const data = b.subarray(start, start + size);
      out[name] = () => (method === 8 ? inflate(data) : Promise.resolve(data));
      p += 46 + nl + xl + cl;
    }
    return out;
  };
  const unxml = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&amp;/g, '&');
  const attr = (s, k) => { const m = new RegExp('(?:^|\\s)' + k + '="([^"]*)"').exec(s); return m ? unxml(m[1]) : null; };
  const textOf = s => [...s.replace(/<(?:\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, '').matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map(m => unxml(m[1])).join('');
  T.serialToISO = function (n, base1904) {
    const d = new Date(Math.round((n + (base1904 ? 1462 : 0) - 25569) * 864e5));
    return isNaN(d) ? null : d.toISOString().slice(0, 10);
  };
  T.readXLSX = async function (buf) {
    const z = await T.unzip(buf), dec = new TextDecoder();
    const get = async n => (z[n] ? dec.decode(await z[n]()) : '');
    const wb = await get('xl/workbook.xml');
    if (!wb) throw new Error('No worksheet was found in this file. Old .xls files must be saved as .xlsx first.');
    const rels = {};
    for (const m of (await get('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship\s([^>]*)>/g)) rels[attr(m[1], 'Id')] = attr(m[1], 'Target');
    const shared = [...(await get('xl/sharedStrings.xml')).matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)].map(m => textOf(m[1]));
    const st = await get('xl/styles.xml'), fmts = {};
    for (const m of st.matchAll(/<numFmt\s([^>]*)>/g)) fmts[attr(m[1], 'numFmtId')] = attr(m[1], 'formatCode') || '';
    const xfs = (/<cellXfs[\s\S]*?<\/cellXfs>/.exec(st) || [''])[0];
    const isDate = [...xfs.matchAll(/<xf\s([^>]*)>/g)].map(m => {
      const id = +attr(m[1], 'numFmtId');
      if ((id >= 14 && id <= 17) || id === 22) return true;
      const c = (fmts[id] || '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, '');
      return /[dy]/i.test(c);
    });
    const b1904 = /date1904="(1|true)"/.test(wb), sheets = [];
    for (const m of wb.matchAll(/<(?:\w+:)?sheet\s([^>]*)>/g)) {
      if (/^(hidden|veryHidden)$/.test(attr(m[1], 'state') || '')) continue;
      let t = rels[attr(m[1], 'r:id')] || '';
      t = t[0] === '/' ? t.slice(1) : 'xl/' + t;
      const xml = (await get(t)).replace(/<row(?:\s[^>]*)?\/>/g, ''), rows = [];
      for (const r of xml.matchAll(/<row(?:\s([^>]*?))?>([\s\S]*?)<\/row>/g)) {
        const row = []; let at = 0;
        for (const c of r[2].matchAll(/<c(?:\s([^>]*?))?(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          const a = c[1] || '', ref = attr(a, 'r'), type = attr(a, 't'), body = c[2] || '';
          if (ref) { at = 0; for (const ch of ref.replace(/\d/g, '')) at = at * 26 + ch.charCodeAt(0) - 64; at--; }
          const raw = (/<v[^>]*>([\s\S]*?)<\/v>/.exec(body) || [])[1];
          let val = '';
          if (type === 's') val = shared[+raw] ?? '';
          else if (type === 'inlineStr') val = textOf(body);
          else if (type === 'b') val = raw === '1' ? 'Yes' : 'No';
          else if (type === 'str') val = unxml(raw || '');
          else if (type === 'e') val = '';
          else if (type === 'd') val = (raw || '').slice(0, 10);
          else if (raw !== undefined) val = isDate[+(attr(a, 's') || 0)] ? T.serialToISO(+raw, b1904) : String(+raw);
          while (row.length < at) row.push('');
          row[at++] = val;
        }
        if (row.some(x => x !== '')) rows.push(row);
      }
      if (rows.length) sheets.push({ name: attr(m[1], 'name'), rows });
    }
    if (!sheets.length) throw new Error('This workbook has no filled sheets.');
    return sheets;
  };

  /* ---------- understanding values ---------- */
  T.toNumber = function (v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    let s = String(v ?? '').trim();
    if (!s) return null;
    let neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1).trim(); }
    if (/(\s|\d)(dr)$/i.test(s)) { neg = true; }
    s = s.replace(/\s*(cr|dr)$/i, '').replace(/^([-+]?)\s*(₦|NGN|N(?=\s?\d)|\$|USD|£|GBP|€|EUR)\s*/i, '$1');
    const pct = /%$/.test(s);
    s = s.replace(/%$/, '').trim();
    if (/^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
    if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
    let n = Number(s);
    if (pct) n /= 100;
    return neg ? -Math.abs(n) : n;
  };
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  function iso(y, m, d) {
    if (y < 100) y += y < 70 ? 2000 : 1900;
    const t = new Date(Date.UTC(y, m - 1, d));
    if (y < 1900 || y > 2200 || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
    return t.toISOString().slice(0, 10);
  }
  /* order is 'dmy' (Nigeria) or 'mdy' */
  T.toDate = function (v, order) {
    const s = String(v ?? '').trim();
    let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(s);
    if (m) return iso(+m[1], +m[2], +m[3]);
    m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?:[T ,].*)?$/.exec(s);
    if (m) return order === 'mdy' ? iso(+m[3], +m[1], +m[2]) : iso(+m[3], +m[2], +m[1]);
    m = /^(\d{1,2})(?:st|nd|rd|th)?[-\s/]([a-z]{3})[a-z]*[-\s,/]+(\d{4}|\d{2})$/i.exec(s);
    if (m && MON[m[2].toLowerCase()]) return iso(+m[3], MON[m[2].toLowerCase()], +m[1]);
    m = /^([a-z]{3})[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/i.exec(s);
    if (m && MON[m[1].toLowerCase()]) return iso(+m[3], MON[m[1].toLowerCase()], +m[2]);
    m = /^([a-z]{3})[a-z]*[-\s]+(\d{4})$/i.exec(s);
    if (m && MON[m[1].toLowerCase()]) return iso(+m[2], MON[m[1].toLowerCase()], 1);
    return null;
  };
  const NOTHING = /^(n\/?a|null|nil|none|-|--|#n\/a|#value!|#ref!|#div\/0!)$/i;
  T.guessType = function (values, name) {
    const v = values.filter(x => !isBlank(x) && String(x).trim() !== '' && !NOTHING.test(String(x).trim()));
    if (!v.length) return { type: 'text' };
    const share = f => v.filter(f).length / v.length;
    let dmy = 0, mdy = 0;
    for (const x of v) { if (T.toDate(x, 'dmy')) dmy++; if (T.toDate(x, 'mdy')) mdy++; }
    if (Math.max(dmy, mdy) / v.length >= 0.9) {
      const order = mdy > dmy ? 'mdy' : 'dmy';
      const slash = v.some(x => /^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}/.test(String(x).trim()));
      return { type: 'date', order, unsure: slash && dmy === mdy };
    }
    const code = v.some(x => /^0\d+$/.test(String(x).trim())) || /\b(phone|account|acct|bvn|nin|tin|rc|code|id|no|number|ref|reference|invoice)\b\.?$/i.test(String(name || '').replace(/_/g, ' '));
    const long = v.filter(x => /^\d{10,}$/.test(String(x).trim())).length / v.length > 0.5;
    if (share(x => T.toNumber(x) !== null) >= 0.9) return code || long ? { type: 'text', code: true } : { type: 'number' };
    return { type: 'text' };
  };
  T.convert = function (v, type, order) {
    if (isBlank(v)) return null;
    if (typeof v === 'string') { v = v.replace(/\u00a0/g, ' '); if (NOTHING.test(v.trim()) || v.trim() === '') return null; }
    if (type === 'number') return T.toNumber(v);
    if (type === 'date') return T.toDate(v, order);
    return String(v);
  };
  /* Skips title lines above the real headings. */
  T.findHeader = function (rows) {
    const width = Math.max(...rows.slice(0, 30).map(r => r.filter(c => String(c).trim()).length));
    for (let i = 0; i < Math.min(rows.length - 1, 15); i++) {
      const f = rows[i].filter(c => String(c).trim());
      if (f.length >= Math.max(1, width * 0.7) && f.every(c => T.toNumber(c) === null && !T.toDate(c))) return i;
    }
    return 0;
  };
  T.makeTable = function (name, rows, opt) {
    opt = opt || {};
    if (!rows || !rows.length) throw new Error('This file is empty.');
    const h = opt.header ?? T.findHeader(rows), seen = {};
    const width = Math.max(...rows.slice(h).map(r => r.length));
    const heads = [];
    for (let i = 0; i < width; i++) {
      let n = String(rows[h][i] ?? '').replace(/\s+/g, ' ').trim() || 'Column ' + (i + 1);
      const base = n; let k = 2;
      while (seen[n.toLowerCase()]) n = base + ' ' + k++;
      seen[n.toLowerCase()] = 1; heads.push(n);
    }
    const body = rows.slice(h + 1);
    const cols = [], notes = [];
    if (h) notes.push(h + (h === 1 ? ' line' : ' lines') + ' above the headings skipped.');
    heads.forEach((n, i) => {
      const vals = body.map(r => r[i]), g = (opt.types && opt.types[n]) || T.guessType(vals, n);
      if (!vals.some(x => !isBlank(x)) && /^Column \d+$/.test(n)) return;
      cols.push({ name: n, type: g.type, order: g.order, at: i });
      if (g.unsure) notes.push('Dates in "' + n + '" were read as day/month/year. Change this on the Clean page if your file uses month first.');
    });
    let lost = 0;
    const lostIn = {};
    const data = body.map(r => cols.map(c => {
      const raw = r[c.at], v = T.convert(raw, c.type, c.order);
      if (v === null && !isBlank(raw) && String(raw).trim() && !NOTHING.test(String(raw).trim())) { lost++; lostIn[c.name] = (lostIn[c.name] || 0) + 1; }
      return v;
    }));
    if (lost) for (const k in lostIn) notes.push(lostIn[k] + ' value' + (lostIn[k] > 1 ? 's' : '') + ' in "' + k + '" could not be read as a ' + cols.find(c => c.name === k).type + ' and were left blank.');
    /* a closing "Total" line would double every sum */
    const nums = cols.map((c, i) => (c.type === 'number' ? i : -1)).filter(i => i >= 0);
    const last = data[data.length - 1];
    if (last && data.length > 2 && nums.length) {
      const says = last.some((x, i) => cols[i].type === 'text' && /^(grand\s+|sub\s*)?totals?\b/i.test(String(x || '').trim()));
      const adds = nums.some(i => last[i] !== null && Math.abs(last[i]) > 0 && Math.abs(T.sum(data.slice(0, -1).map(r => r[i] || 0)) - last[i]) < 0.011);
      if (says && adds) { data.pop(); notes.push('The closing total line was left out so that it is not counted twice.'); }
    }
    return { name, cols: cols.map(({ name, type, order }) => ({ name, type, order })), rows: data, notes };
  };

  /* ---------- describing ---------- */
  T.col = (t, n) => { const i = t.cols.findIndex(c => c.name === n); if (i < 0) throw new Error('There is no column called "' + n + '".'); return i; };
  T.profile = function (t) {
    return t.cols.map((c, i) => {
      const v = t.rows.map(r => r[i]).filter(x => !isBlank(x));
      const p = { name: c.name, type: c.type, filled: v.length, blank: t.rows.length - v.length, distinct: new Set(v).size };
      if (c.type === 'number' && v.length) {
        p.total = T.sum(v); p.mean = p.total / v.length; p.median = T.quantile(v, 0.5);
        p.min = v.reduce((a, b) => Math.min(a, b)); p.max = v.reduce((a, b) => Math.max(a, b)); p.negative = v.filter(x => x < 0).length;
      } else if (c.type === 'date' && v.length) {
        p.min = v.reduce((a, b) => (a < b ? a : b)); p.max = v.reduce((a, b) => (a > b ? a : b));
      } else if (v.length) {
        const n = new Map(); v.forEach(x => n.set(x, (n.get(x) || 0) + 1));
        p.top = [...n].sort((a, b) => b[1] - a[1]).slice(0, 5);
      }
      return p;
    });
  };
  const loose = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  T.issues = function (t) {
    const out = [], n = t.rows.length;
    const seen = new Set(); let dup = 0;
    for (const r of t.rows) { const k = JSON.stringify(r); if (seen.has(k)) dup++; else seen.add(k); }
    if (dup) out.push({ level: 'fix', text: dup + ' repeated row' + (dup > 1 ? 's' : ''), why: 'Rows that match in every column inflate your totals.', step: { do: 'dedupe', keys: [], keep: 'first' }, action: 'Remove repeats' });
    t.cols.forEach((c, i) => {
      const v = t.rows.map(r => r[i]), blank = v.filter(isBlank).length;
      if (blank && blank < n) out.push({ level: blank / n > 0.2 ? 'fix' : 'check', text: '"' + c.name + '" has ' + blank + ' blank' + (blank > 1 ? 's' : ''), why: 'Averages leave blanks out. Decide if a blank means nothing, or not recorded.', col: c.name });
      if (c.type === 'text') {
        const spaces = v.filter(x => !isBlank(x) && x !== x.replace(/\s+/g, ' ').trim()).length;
        if (spaces) out.push({ level: 'fix', text: '"' + c.name + '" has extra spaces in ' + spaces + ' row' + (spaces > 1 ? 's' : ''), why: 'Hidden spaces split one name into two groups.', step: { do: 'trim', col: c.name }, action: 'Tidy spaces' });
        const forms = new Map();
        v.forEach(x => { if (isBlank(x)) return; const k = loose(x); if (!k) return; const m = forms.get(k) || new Map(); m.set(x, (m.get(x) || 0) + 1); forms.set(k, m); });
        if (forms.size < 2000) {
          const map = {};
          for (const m of forms.values()) if (new Set([...m.keys()].map(x => x.replace(/\s+/g, ' ').trim())).size > 1) {
            const best = [...m].sort((a, b) => b[1] - a[1])[0][0].replace(/\s+/g, ' ').trim();
            for (const x of m.keys()) if (x !== best) map[x] = best;
          }
          const k = Object.keys(map);
          if (k.length) out.push({ level: 'fix', text: '"' + c.name + '" spells the same thing in different ways', why: 'For example "' + k[0] + '" and "' + map[k[0]] + '".', step: { do: 'map', col: c.name, map }, action: 'Use one spelling' });
        }
      }
      if (c.type === 'number') {
        const o = T.outliers(t, c.name);
        if (o.length) out.push({ level: 'check', text: '"' + c.name + '" has ' + o.length + ' unusual value' + (o.length > 1 ? 's' : ''), why: 'Far from the rest of the column. Check before you rely on an average.', col: c.name });
      }
    });
    return out;
  };
  /* Robust: one huge value cannot hide another. */
  T.outliers = function (t, name) {
    const i = T.col(t, name), v = t.rows.map(r => r[i]).filter(x => x !== null);
    if (v.length < 12) return [];
    const med = T.quantile(v, 0.5), mad = T.quantile(v.map(x => Math.abs(x - med)), 0.5);
    if (!mad) return [];
    return t.rows.map((r, k) => ({ row: k, value: r[i], score: r[i] === null ? 0 : (0.6745 * (r[i] - med)) / mad }))
      .filter(x => Math.abs(x.score) > 6).sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
  };

  /* ---------- formulas: + - * / ( ) [Column] and a few words. Nothing is run as code. ---------- */
  T.formula = function (src, cols) {
    const tok = []; let m;
    const re = /\s*(?:(\d+\.?\d*|\.\d+)|\[([^\]]+)\]|"([^"]*)"|(<=|>=|<>|[-+*/(),<>=])|([A-Za-z]+))/y;
    while (re.lastIndex < src.length) {
      const at = re.lastIndex; m = re.exec(src);
      if (!m) { if (!src.slice(at).trim()) break; throw new Error('The formula has something unexpected near "' + src.slice(at, at + 12).trim() + '".'); }
      tok.push(m[1] !== undefined ? { n: +m[1] } : m[2] !== undefined ? { c: m[2].trim() } : m[3] !== undefined ? { s: m[3] } : m[4] ? { o: m[4] } : { w: m[5].toUpperCase() });
    }
    let p = 0;
    const eat = o => (tok[p] && tok[p].o === o ? (p++, true) : false);
    const need = o => { if (!eat(o)) throw new Error('The formula is missing "' + o + '".'); };
    const num = f => r => { const v = f(r); return typeof v === 'number' ? v : null; };
    const both = (a, b, g) => { a = num(a); b = num(b); return r => { const x = a(r), y = b(r); return x === null || y === null ? null : g(x, y); }; };
    function cmp() {
      const a = add(), t = tok[p];
      if (t && ['<', '>', '=', '<=', '>=', '<>'].includes(t.o)) {
        p++; const b = add(), o = t.o;
        return r => { const x = a(r), y = b(r); if (o === '=') return x === y; if (o === '<>') return x !== y; if (x === null || y === null) return false; return o === '<' ? x < y : o === '>' ? x > y : o === '<=' ? x <= y : x >= y; };
      }
      return a;
    }
    function add() { let a = mul(); for (;;) { if (eat('+')) a = both(a, mul(), (x, y) => x + y); else if (eat('-')) a = both(a, mul(), (x, y) => x - y); else return a; } }
    function mul() { let a = un(); for (;;) { if (eat('*')) a = both(a, un(), (x, y) => x * y); else if (eat('/')) a = both(a, un(), (x, y) => (y === 0 ? null : x / y)); else return a; } }
    function un() { if (eat('-')) { const a = num(un()); return r => { const x = a(r); return x === null ? null : -x; }; } return atom(); }
    function args() { need('('); const a = [cmp()]; while (eat(',')) a.push(cmp()); need(')'); return a; }
    function atom() {
      const t = tok[p++];
      if (!t) throw new Error('The formula stops too early.');
      if (t.n !== undefined) return () => t.n;
      if (t.s !== undefined) return () => t.s;
      if (t.c !== undefined) { const i = cols.findIndex(c => c.name.toLowerCase() === t.c.toLowerCase()); if (i < 0) throw new Error('There is no column called "' + t.c + '".'); return r => r[i]; }
      if (t.o === '(') { const a = cmp(); need(')'); return a; }
      if (t.w) {
        const F = { ROUND: 2, ABS: 1, IF: 3, YEAR: 1, MONTH: 1, BLANK: 2, MIN: 2, MAX: 2 };
        if (!(t.w in F)) throw new Error('"' + t.w + '" is not a formula word. Put column names in square brackets, like [Amount].');
        const a = args();
        if (a.length !== F[t.w]) throw new Error(t.w + ' needs ' + F[t.w] + ' part' + (F[t.w] > 1 ? 's' : '') + ' between its brackets.');
        if (t.w === 'ROUND') return both(a[0], a[1], (x, d) => { const k = 10 ** d; return Math.sign(x) * Math.round((Math.abs(x) + Number.EPSILON) * k) / k; });
        if (t.w === 'ABS') return r => { const x = a[0](r); return typeof x === 'number' ? Math.abs(x) : null; };
        if (t.w === 'IF') return r => (a[0](r) === true ? a[1](r) : a[2](r));
        if (t.w === 'YEAR' || t.w === 'MONTH') return r => { const x = String(a[0](r) || ''); return /^\d{4}-\d\d/.test(x) ? +(t.w === 'YEAR' ? x.slice(0, 4) : x.slice(5, 7)) : null; };
        if (t.w === 'BLANK') return r => { const x = a[0](r); return isBlank(x) ? a[1](r) : x; };
        return both(a[0], a[1], t.w === 'MIN' ? Math.min : Math.max);
      }
      throw new Error('The formula has "' + t.o + '" in the wrong place.');
    }
    const f = cmp();
    if (p < tok.length) throw new Error('The formula has something extra at the end.');
    return f;
  };

  /* ---------- cleaning steps: a saved list that can run again on next month's file ---------- */
  T.test = function (f, v, type) {
    if (f.op === 'blank') return isBlank(v);
    if (f.op === 'filled') return !isBlank(v);
    if (f.op === 'in') return f.value.includes(isBlank(v) ? '' : v);
    if (isBlank(v)) return f.op === 'isnot';
    if (f.op === 'contains') return String(v).toLowerCase().includes(String(f.value).toLowerCase());
    let x = v, y = f.value;
    if (type === 'number') { y = T.toNumber(y); if (y === null) throw new Error('"' + f.value + '" is not a number.'); }
    else if (type === 'date') { y = T.toDate(y); if (!y) throw new Error('"' + f.value + '" is not a date. Use day/month/year.'); }
    else { x = String(x).toLowerCase(); y = String(y).toLowerCase(); }
    return { is: x === y, isnot: x !== y, more: x > y, less: x < y, from: x >= y, upto: x <= y }[f.op];
  };
  T.applyStep = function (t, s) {
    const out = { name: t.name, cols: t.cols.map(c => ({ ...c })), rows: t.rows, notes: t.notes };
    const at = s.col !== undefined ? T.col(t, s.col) : -1;
    const each = f => { let n = 0; out.rows = t.rows.map(r => { const v = f(r[at], r); if (v === r[at]) return r; n++; const x = r.slice(); x[at] = v; return x; }); return n + ' value' + (n === 1 ? '' : 's') + ' changed'; };
    const gone = () => { const n = t.rows.length - out.rows.length; return n + ' row' + (n === 1 ? '' : 's') + ' removed'; };
    let note = '';
    switch (s.do) {
      case 'trim': note = each(v => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() || null : v)); break;
      case 'case': note = each(v => (typeof v !== 'string' ? v : s.to === 'upper' ? v.toUpperCase() : s.to === 'lower' ? v.toLowerCase() : v.toLowerCase().replace(/(^|[\s\-/(])\S/g, x => x.toUpperCase()))); break;
      case 'map': note = each(v => (v !== null && Object.prototype.hasOwnProperty.call(s.map, v) ? s.map[v] : v)); break;
      case 'fill': {
        const c = t.cols[at], v = T.convert(s.value, c.type, c.order);
        if (v === null) throw new Error('"' + s.value + '" does not fit a ' + c.type + ' column.');
        note = each(x => (isBlank(x) ? v : x)); break;
      }
      case 'down': { let last = null; note = each(x => (isBlank(x) ? last : (last = x))); break; }
      case 'dropblank': out.rows = t.rows.filter(r => !isBlank(r[at])); note = gone(); break;
      case 'filter': { const ty = t.cols[at].type; out.rows = t.rows.filter(r => T.test(s, r[at], ty)); note = gone(); break; }
      case 'dedupe': {
        const ks = s.keys.length ? s.keys.map(k => T.col(t, k)) : t.cols.map((_, i) => i), seen = new Map();
        const by = s.by ? T.col(t, s.by) : -1;
        t.rows.forEach((r, i) => {
          const k = JSON.stringify(ks.map(j => r[j])), old = seen.get(k);
          if (old === undefined) seen.set(k, i);
          else if (s.keep === 'last' && (by < 0 || (r[by] ?? '') >= (t.rows[old][by] ?? ''))) seen.set(k, i);
        });
        const keep = new Set(seen.values()); out.rows = t.rows.filter((_, i) => keep.has(i)); note = gone(); break;
      }
      case 'type': {
        const from = t.cols[at].type; let bad = 0;
        out.cols[at].type = s.to; out.cols[at].order = s.order;
        out.rows = t.rows.map(r => { const x = r.slice(); let v = r[at];
          if (from === 'date' && s.to === 'date' && v && s.order) { const [y, m, d] = v.split('-').map(Number); v = iso(y, d, m); }
          else v = T.convert(v, s.to, s.order);
          if (v === null && !isBlank(r[at])) bad++; x[at] = v; return x; });
        note = bad ? bad + ' value' + (bad > 1 ? 's' : '') + ' could not be changed and are now blank' : 'Every value changed cleanly'; break;
      }
      case 'rename':
        if (t.cols.some((c, i) => i !== at && c.name.toLowerCase() === s.to.toLowerCase())) throw new Error('Another column is already called "' + s.to + '".');
        out.cols[at].name = s.to; note = 'Renamed'; break;
      case 'drop': out.cols.splice(at, 1); out.rows = t.rows.map(r => r.filter((_, i) => i !== at)); note = 'Column removed'; break;
      case 'calc': {
        if (t.cols.some(c => c.name.toLowerCase() === s.name.toLowerCase())) throw new Error('Another column is already called "' + s.name + '".');
        const f = T.formula(s.formula, t.cols), v = t.rows.map(r => { const x = f(r); return x === true ? 'Yes' : x === false ? 'No' : typeof x === 'number' ? Math.round(x * 1e9) / 1e9 : isBlank(x) ? null : x; });
        const n = v.filter(x => typeof x === 'number').length, full = v.filter(x => x !== null).length;
        const type = full && n === full ? 'number' : full && v.every(x => x === null || /^\d{4}-\d\d-\d\d$/.test(x)) ? 'date' : 'text';
        out.cols.push({ name: s.name, type }); out.rows = t.rows.map((r, i) => r.concat([type === 'text' && v[i] !== null ? String(v[i]) : v[i]]));
        const b = v.length - full; note = 'Column added' + (b ? ', ' + b + ' blank' : ''); break;
      }
      default: throw new Error('Unknown step.');
    }
    return { table: out, note };
  };
  /* Runs the list. A step that no longer fits is reported, never skipped silently. */
  T.run = function (t, steps) {
    const log = [];
    for (const s of steps || []) {
      if (s.off) { log.push({ ok: true, note: 'Switched off' }); continue; }
      try { const r = T.applyStep(t, s); t = r.table; log.push({ ok: true, note: r.note }); }
      catch (e) { log.push({ ok: false, note: e.message }); }
    }
    return { table: t, log };
  };
  T.stepText = function (s) {
    const c = '"' + s.col + '"', ops = { is: 'is', isnot: 'is not', more: 'is more than', less: 'is less than', from: 'is at least', upto: 'is at most', contains: 'contains', blank: 'is blank', filled: 'is filled' };
    return {
      trim: () => 'Tidy spaces in ' + c, case: () => 'Change letters in ' + c, map: () => 'Replace ' + Object.keys(s.map).length + ' value' + (Object.keys(s.map).length > 1 ? 's' : '') + ' in ' + c,
      fill: () => 'Fill blanks in ' + c + ' with "' + s.value + '"', down: () => 'Copy down into blanks in ' + c, dropblank: () => 'Remove rows where ' + c + ' is blank',
      filter: () => 'Keep rows where ' + c + ' ' + ops[s.op] + (['blank', 'filled'].includes(s.op) ? '' : ' "' + s.value + '"'),
      dedupe: () => 'Remove repeated rows' + (s.keys.length ? ' by "' + s.keys.join('", "') + '", keep ' + (s.keep === 'last' ? 'the latest' : 'the first') : ''),
      type: () => 'Read ' + c + ' as ' + (s.to === 'date' ? 'a date' + (s.order === 'mdy' ? ', month first' : '') : s.to === 'number' ? 'a number' : 'text'),
      rename: () => 'Rename ' + c + ' to "' + s.to + '"', drop: () => 'Remove column ' + c, calc: () => 'Add "' + s.name + '" = ' + s.formula
    }[s.do]();
  };

  /* ---------- combining two tables without double counting ---------- */
  const keyOf = v => (isBlank(v) ? null : typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().toLowerCase() : String(v));
  T.joinCheck = function (a, b, ka, kb) {
    const ia = T.col(a, ka), ib = T.col(b, kb), m = new Map();
    b.rows.forEach(r => { const k = keyOf(r[ib]); if (k !== null) m.set(k, (m.get(k) || 0) + 1); });
    let hit = 0, after = 0; const left = new Set();
    a.rows.forEach(r => { const k = keyOf(r[ia]), n = k === null ? 0 : m.get(k) || 0; if (n) hit++; after += Math.max(1, n); if (k !== null) left.add(k); });
    const repeats = [...m.values()].filter(n => n > 1).length;
    return { matched: hit, unmatched: a.rows.length - hit, extra: [...m.keys()].filter(k => !left.has(k)).length, repeats, rowsIfPlain: after, inflates: after > a.rows.length };
  };
  T.join = function (a, b, ka, kb, how) {
    const ia = T.col(a, ka), ib = T.col(b, kb), m = new Map();
    b.rows.forEach(r => { const k = keyOf(r[ib]); if (k === null) return; if (!m.has(k)) m.set(k, []); m.get(k).push(r); });
    const take = b.cols.map((c, i) => i).filter(i => i !== ib), names = new Set(a.cols.map(c => c.name.toLowerCase()));
    const cols = a.cols.map(c => ({ ...c }));
    take.forEach(i => { let n = b.cols[i].name; if (names.has(n.toLowerCase())) { const base = n + ' (' + b.name + ')'; n = base; let k = 2; while (names.has(n.toLowerCase())) n = base + ' ' + k++; } names.add(n.toLowerCase()); cols.push({ name: n, type: b.cols[i].type }); });
    const dates = b.cols.map((c, i) => (c.type === 'date' ? i : -1)).filter(i => i >= 0);
    const one = list => {
      if (list.length === 1) return list[0];
      if (how === 'latest') return list.reduce((x, y) => (dates.length ? ((y[dates[0]] ?? '') >= (x[dates[0]] ?? '') ? y : x) : y));
      return b.cols.map((c, i) => {
        const v = list.map(r => r[i]).filter(x => !isBlank(x));
        if (!v.length) return null;
        if (c.type === 'number') return T.sum(v);
        const u = [...new Set(v)];
        return u.length === 1 ? u[0] : c.type === 'date' ? u.sort().pop() : u.slice(0, 5).join('; ') + (u.length > 5 ? ' and more' : '');
      });
    };
    const none = b.cols.map(() => null), rows = [];
    for (const r of a.rows) {
      const list = m.get(keyOf(r[ia])) || [none];
      for (const x of how === 'repeat' ? list : [one(list)]) rows.push(r.concat(take.map(i => x[i])));
    }
    return { name: a.name + ' + ' + b.name, cols, rows, notes: [] };
  };
  T.stack = function (list) {
    const cols = [], at = {};
    list.forEach(t => t.cols.forEach(c => { const k = c.name.toLowerCase(); if (at[k] === undefined) { at[k] = cols.length; cols.push({ ...c }); } else if (cols[at[k]].type !== c.type) cols[at[k]].type = 'text'; }));
    let sn = 'Source file'; while (at[sn.toLowerCase()] !== undefined) sn += ' ';
    cols.push({ name: sn.trim() === 'Source file' && sn.length > 11 ? 'Source file 2' : sn, type: 'text' });
    const rows = [];
    list.forEach(t => t.rows.forEach(r => { const x = cols.map(() => null); t.cols.forEach((c, i) => { const j = at[c.name.toLowerCase()]; x[j] = r[i] === null ? null : cols[j].type === 'text' ? String(r[i]) : r[i]; }); x[cols.length - 1] = t.name; rows.push(x); }));
    return { name: list.map(t => t.name).join(' + '), cols, rows, notes: [] };
  };

  /* ---------- summarising ---------- */
  T.period = function (d, by) {
    if (!d) return null;
    if (by === 'year') return d.slice(0, 4);
    if (by === 'quarter') return d.slice(0, 4) + '-Q' + Math.ceil(+d.slice(5, 7) / 3);
    if (by === 'month') return d.slice(0, 7);
    if (by === 'week') { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); }
    return d;
  };
  T.nextPeriod = function (p, by) {
    if (by === 'year') return String(+p + 1);
    if (by === 'quarter') { let [y, q] = p.split('-Q').map(Number); return q === 4 ? y + 1 + '-Q1' : y + '-Q' + (q + 1); }
    if (by === 'month') { let [y, m] = p.split('-').map(Number); return m === 12 ? y + 1 + '-01' : y + '-' + String(m + 1).padStart(2, '0'); }
    const x = new Date(p + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + (by === 'week' ? 7 : 1)); return x.toISOString().slice(0, 10);
  };
  T.bestPeriod = function (t, name) {
    const i = T.col(t, name), v = t.rows.map(r => r[i]).filter(Boolean);
    if (!v.length) return 'month';
    const lo = v.reduce((a, b) => (a < b ? a : b)), hi = v.reduce((a, b) => (a > b ? a : b)), days = (new Date(hi) - new Date(lo)) / 864e5;
    return days <= 45 ? 'day' : days <= 200 ? 'week' : days <= 1830 ? 'month' : 'year';
  };
  T.agg = function (list, how) {
    if (how === 'count') return list.length;
    if (how === 'distinct') return new Set(list.filter(x => !isBlank(x))).size;
    const v = list.filter(x => typeof x === 'number');
    if (!v.length) return null;
    if (how === 'sum') return T.sum(v);
    if (how === 'mean') return T.sum(v) / v.length;
    if (how === 'median') return T.quantile(v, 0.5);
    if (how === 'min') return v.reduce((a, b) => Math.min(a, b));
    if (how === 'max') return v.reduce((a, b) => Math.max(a, b));
    throw new Error('Unknown measure.');
  };
  T.AGG = { sum: 'Total', mean: 'Average', median: 'Middle value', count: 'Number of rows', distinct: 'Different values', min: 'Lowest', max: 'Highest' };
  /* q: {by, per, split, value, how, filters, top} */
  T.summary = function (t, q) {
    const g = T.col(t, q.by), isDate = t.cols[g].type === 'date', per = isDate ? q.per || T.bestPeriod(t, q.by) : null;
    const s = q.split ? T.col(t, q.split) : -1, v = q.value ? T.col(t, q.value) : -1;
    if (v < 0 && q.how !== 'count') throw new Error('Choose what to measure.');
    if (v >= 0 && t.cols[v].type !== 'number' && !['count', 'distinct'].includes(q.how)) throw new Error('"' + q.value + '" is not a number column. Use Number of rows or Different values.');
    const fs = (q.filters || []).map(f => ({ f, i: T.col(t, f.col) }));
    const rows = fs.length ? t.rows.filter(r => fs.every(x => T.test(x.f, r[x.i], t.cols[x.i].type))) : t.rows;
    const groups = new Map(), series = new Map(); let undated = 0;
    const sper = s >= 0 && t.cols[s].type === 'date' ? 'year' : null;
    for (const r of rows) {
      let k = isDate ? T.period(r[g], per) : isBlank(r[g]) ? '(blank)' : r[g];
      if (k === null) { undated++; continue; }
      const j = s < 0 ? '' : isBlank(r[s]) ? '(blank)' : sper ? T.period(r[s], sper) : String(r[s]);
      if (!groups.has(k)) groups.set(k, new Map());
      const m = groups.get(k); if (!m.has(j)) m.set(j, []); m.get(j).push(v < 0 ? 1 : r[v]);
      if (!series.has(j)) series.set(j, []); series.get(j).push(v < 0 ? 1 : r[v]);
    }
    let keys = [...groups.keys()]; const all = k => T.agg([].concat(...groups.get(k).values()), q.how) ?? 0;
    if (isDate) {
      keys.sort();
      if (keys.length > 1) { const full = []; let k = keys[0]; const end = keys[keys.length - 1]; while (k <= end && full.length < 4000) { full.push(k); k = T.nextPeriod(k, per); } keys = full; }
    } else if (t.cols[g].type === 'number') keys.sort((a, b) => (a === '(blank)' ? 1 : b === '(blank)' ? -1 : a - b));
    else keys.sort((a, b) => all(b) - all(a) || String(a).localeCompare(String(b)));
    let names = [...series.keys()].sort((a, b) => (T.agg(series.get(b), q.how) ?? 0) - (T.agg(series.get(a), q.how) ?? 0));
    const foldS = names.length > 7 ? names.slice(6) : [];
    if (foldS.length) names = names.slice(0, 6).concat(['Other']);
    if (sper) names.sort();
    let foldG = [];
    if (!isDate && q.top && keys.length > q.top) { foldG = keys.slice(q.top); keys = keys.slice(0, q.top).concat(['Other']); }
    const cell = (k, n) => {
      const ks = k === 'Other' && foldG.length ? foldG : [k], ns = n === 'Other' && foldS.length ? foldS : [n];
      const l = [].concat(...ks.map(x => [].concat(...ns.map(y => (groups.get(x) && groups.get(x).get(y)) || []))));
      if (!l.length) return isDate && ['sum', 'count', 'distinct'].includes(q.how) ? 0 : null;
      return T.agg(l, q.how);
    };
    const used = []; for (const m of groups.values()) for (const l of m.values()) for (const x of l) used.push(x);
    return { keys: keys.map(String), series: names.map(n => ({ name: n, values: keys.map(k => cell(k, n)) })), total: T.agg(used, q.how), rows: used.length, undated, per, isDate, how: q.how, value: q.value, folded: foldG.length };
  };

  /* ---------- findings ---------- */
  const pct = x => (Math.abs(x) >= 0.1 ? Math.round(x * 100) : Math.round(x * 1000) / 10) + '%';
  T.pct = pct;
  T.fmt = function (n, unit) {
    if (n === null || n === undefined) return '';
    const s = Math.abs(n).toLocaleString('en-NG', Number.isInteger(n) ? {} : Math.abs(n) < 1 ? { maximumFractionDigits: 4 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return (n < 0 ? '-' : '') + (unit || '') + s;
  };
  T.periodName = function (p) {
    const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    let m; if ((m = /^(\d{4})-(\d\d)$/.exec(p))) return M[m[2] - 1] + ' ' + m[1];
    if ((m = /^(\d{4})-Q(\d)$/.exec(p))) return 'Q' + m[2] + ' ' + m[1];
    if ((m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(p))) return +m[3] + ' ' + M[m[2] - 1] + ' ' + m[1];
    return p;
  };
  T.correlate = function (t, a, b) {
    const i = T.col(t, a), j = T.col(t, b), p = t.rows.filter(r => r[i] !== null && r[j] !== null).map(r => [r[i], r[j]]), n = p.length;
    if (n < 8) return null;
    const mx = T.sum(p.map(x => x[0])) / n, my = T.sum(p.map(x => x[1])) / n; let xy = 0, xx = 0, yy = 0;
    for (const [x, y] of p) { xy += (x - mx) * (y - my); xx += (x - mx) ** 2; yy += (y - my) ** 2; }
    if (!xx || !yy) return null;
    return { r: xy / Math.sqrt(xx * yy), slope: xy / xx, start: my - (xy / xx) * mx, n };
  };
  T.findings = function (t, value, date, unit) {
    const out = [], money = n => T.fmt(n, unit), cats = t.cols.filter(c => c.type === 'text').map(c => c.name).filter(n => { const d = new Set(t.rows.map(r => r[T.col(t, n)])).size; return d > 1 && d <= Math.max(60, t.rows.length * 0.2) && d < t.rows.length * 0.8; });
    const vi = T.col(t, value), nums = t.rows.map(r => r[vi]).filter(x => x !== null);
    if (!nums.length) return out;
    const total = T.sum(nums);
    if (date) {
      const per = T.bestPeriod(t, date), s = T.summary(t, { by: date, per, value, how: 'sum' }), v = s.series[0] ? s.series[0].values : [], k = s.keys, n = v.length;
      if (n >= 3) {
        const a = v[n - 2], b = v[n - 1], word = { day: 'day', week: 'week', month: 'month', year: 'year' }[per];
        const chart = { by: date, per, value, how: 'sum', kind: 'line' };
        if (a) {
          let why = '';
          let best = null;
          for (const c of cats.slice(0, 8)) {
            const ci = T.col(t, c), di = T.col(t, date), m = new Map();
            for (const r of t.rows) { const p = T.period(r[di], per); if (r[vi] === null || (p !== k[n - 1] && p !== k[n - 2])) continue; const g = isBlank(r[ci]) ? '(blank)' : r[ci]; m.set(g, (m.get(g) || 0) + (p === k[n - 1] ? r[vi] : -r[vi])); }
            for (const [g, d] of m) if (Math.sign(d) === Math.sign(b - a) && (!best || Math.abs(d) > Math.abs(best.d))) best = { c, g, d };
          }
          if (best && b !== a) why = ' The biggest part of the ' + (b > a ? 'rise' : 'fall') + ' is ' + best.g + ' (' + best.c + '), ' + (best.d > 0 ? 'up ' : 'down ') + money(Math.abs(best.d)) + '.';
          out.push({ kind: 'change', weight: Math.min(1, Math.abs(b - a) / Math.abs(a)) + 0.5, title: value + (b === a ? ' did not change' : (b > a ? ' rose ' : ' fell ') + pct(Math.abs(b - a) / Math.abs(a))) + ' in the last ' + word, text: T.periodName(k[n - 1]) + ' was ' + money(b) + ', against ' + money(a) + ' the ' + word + ' before.' + why, check: 'If ' + T.periodName(k[n - 1]) + ' is not finished, wait for the full ' + word + ' before you compare.', chart });
        }
        const hi = v.indexOf(Math.max(...v)), lo = v.indexOf(Math.min(...v));
        out.push({ kind: 'range', weight: 0.35, title: 'Best ' + word + ': ' + T.periodName(k[hi]), text: 'It reached ' + money(v[hi]) + '. The weakest was ' + T.periodName(k[lo]) + ' at ' + money(v[lo]) + '.', chart });
      }
    }
    if (nums.every(x => x >= 0) && total > 0) for (const c of cats) {
      const s = T.summary(t, { by: c, value, how: 'sum' }), v = s.series[0].values, n = v.length;
      if (n < 3) continue;
      let run = 0, need = 0; while (need < n && run < total * 0.8) run += v[need++] || 0;
      const first = v[0] / total, fair = 1 / n;
      if (first > fair * 1.8 || need / n <= 0.35) out.push({ kind: 'share', weight: first + (1 - need / n) * 0.4, title: s.keys[0] + ' brings ' + pct(first) + ' of ' + value, text: need + ' of ' + n + ' in "' + c + '" make up ' + pct(run / total) + ' of the total.', check: first > 0.4 ? 'Relying this much on one is a risk worth raising.' : '', chart: { by: c, value, how: 'sum', kind: 'bar', top: 10 } });
    }
    const o = T.outliers(t, value);
    if (o.length) out.push({ kind: 'unusual', weight: 0.7, title: o.length + ' unusual ' + (o.length > 1 ? 'values' : 'value') + ' in ' + value, text: 'The furthest is ' + money(o[0].value) + ' on row ' + (o[0].row + 1) + ', where the middle value is ' + money(T.quantile(nums, 0.5)) + '.', check: 'These may be true. Check them against the source before you remove anything.', rows: o.slice(0, 50).map(x => x.row) });
    const others = t.cols.filter(c => c.type === 'number' && c.name !== value).map(c => c.name);
    for (const c of others) { const r = T.correlate(t, value, c); if (r && r.n >= 20 && Math.abs(r.r) >= 0.6 && Math.abs(r.r) < 0.9999) out.push({ kind: 'link', weight: Math.abs(r.r) * 0.6, title: value + ' and ' + c + ' move ' + (r.r > 0 ? 'together' : 'in opposite directions'), text: 'Strength ' + Math.abs(r.r).toFixed(2) + ' out of 1, over ' + r.n + ' rows.', check: 'Moving together does not prove that one causes the other.', chart: { kind: 'scatter', x: c, y: value } }); }
    return out.sort((a, b) => b.weight - a.weight);
  };

  /* ---------- forecast: tries three methods on past periods and keeps the one that missed least ---------- */
  T.forecast = function (v, ahead, season) {
    const n = v.length;
    if (n < 6) throw new Error('A forecast needs at least 6 past periods. This data has ' + n + '.');
    const M = {
      'Same as the last period': (h, k) => Array(k).fill(h[h.length - 1]),
      'Steady trend': (h, k) => {
        const m = h.length, mx = (m - 1) / 2, my = T.sum(h) / m; let a = 0, b = 0;
        h.forEach((y, i) => { a += (i - mx) * (y - my); b += (i - mx) ** 2; }); const s = a / b;
        return Array.from({ length: k }, (_, i) => my + s * (m + i - mx));
      },
      'Recent periods count more': (h, k) => {
        let best = null;
        for (const a of [0.2, 0.4, 0.6, 0.8]) for (const b of [0.1, 0.3]) { let l = h[0], t = h[1] - h[0], e = 0; for (let i = 1; i < h.length; i++) { e += (h[i] - l - t) ** 2; const p = l; l = a * h[i] + (1 - a) * (l + t); t = b * (l - p) + (1 - b) * t; } if (!best || e < best.e) best = { e, l, t }; }
        return Array.from({ length: k }, (_, i) => best.l + best.t * (i + 1));
      }
    };
    if (season && n >= season * 2 + 2) M['Same time last year, adjusted'] = (h, k) => {
      const m = h.length; if (m < season * 2) return M['Steady trend'](h, k);
      const now = T.sum(h.slice(-season)), was = T.sum(h.slice(-season * 2, -season)), g = was > 0 && now > 0 ? Math.min(2, Math.max(0.5, now / was)) : 1;
      return Array.from({ length: k }, (_, i) => h[m - season + (i % season)] * g ** (Math.floor(i / season) + 1));
    };
    const from = Math.max(4, season && n >= season * 2 + 2 ? season * 2 : 4, n - 8), tests = [];
    for (const name in M) { const e = []; for (let i = from; i < n; i++) e.push(v[i] - M[name](v.slice(0, i), 1)[0]); tests.push({ name, miss: T.sum(e.map(Math.abs)) / e.length, tries: e.length }); }
    tests.sort((a, b) => a.miss - b.miss);
    const w = tests[0], line = M[w.name](v, ahead), pos = v.every(x => x >= 0);
    const size = T.sum(v.slice(from).map(Math.abs)) / (n - from) || 1;
    /* 1.25 turns an average miss into a spread; 1.28 covers about 8 in 10 outcomes */
    return { method: w.name, tests, missRate: w.miss / size, points: line.map((y, i) => { const d = w.miss * 1.25 * 1.28 * Math.sqrt(i + 1); return { value: pos ? Math.max(0, y) : y, low: pos ? Math.max(0, y - d) : y - d, high: Math.max(pos ? 0 : -Infinity, y + d) }; }) };
  };

  /* ---------- plain questions, matched to the columns by rule ---------- */
  T.ask = function (t, text) {
    const s = ' ' + loose(text) + ' ', find = f => t.cols.filter(f).map(c => ({ c, k: loose(c.name) })).filter(x => x.k && (s.includes(' ' + x.k + ' ') || s.includes(' ' + x.k + 's ') || (x.k.endsWith('y') && s.includes(' ' + x.k.slice(0, -1) + 'ies ')))).sort((a, b) => b.k.length - a.k.length);
    const pos = x => { const i = s.indexOf(' ' + x.k); return i < 0 ? s.indexOf(' ' + x.k.slice(0, -1)) : i; };
    const nums = find(c => c.type === 'number'), cats = find(c => c.type === 'text').sort((a, b) => pos(a) - pos(b)), dates = t.cols.filter(c => c.type === 'date');
    const q = {};
    q.how = /\b(average|mean)\b/.test(s) ? 'mean' : /\b(median|middle)\b/.test(s) ? 'median' : /\b(how many|count|number of)\b/.test(s) ? 'count' : /\b(highest|biggest single|maximum|max)\b/.test(s) && !cats.length ? 'max' : /\b(lowest|minimum|min)\b/.test(s) && !cats.length ? 'min' : 'sum';
    const per = /\b(daily|by day|per day|each day)\b/.test(s) ? 'day' : /\b(weekly|week)\b/.test(s) ? 'week' : /\b(monthly|months?)\b/.test(s) ? 'month' : /\b(quarterly|quarter)\b/.test(s) ? 'quarter' : /\b(yearly|annual|year)\b/.test(s) ? 'year' : null;
    const time = per || /\b(trend|over time|growth|grow)\b/.test(s);
    if (time && dates.length) { const named = find(c => c.type === 'date')[0]; q.by = named ? named.c.name : dates[0].name; q.per = per || T.bestPeriod(t, q.by); q.kind = 'line'; if (cats[0]) q.split = cats[0].c.name; }
    else if (cats[0]) { q.by = cats[0].c.name; q.kind = 'bar'; if (cats[1]) { q.split = cats[1].c.name; q.kind = 'stack'; } }
    if (!q.by) return null;
    if (q.how !== 'count') { const v = nums[0] ? nums[0].c.name : (T.mainMeasure(t) || {}).name; if (!v) q.how = 'count'; else q.value = v; q.guessed = !nums[0]; }
    const top = /\b(?:top|best|first|biggest|largest)\s+(\d{1,2})\b/.exec(s); if (q.kind !== 'line') q.top = top ? +top[1] : 12;
    const f = [];
    for (const c of t.cols) if (c.type === 'text' && c.name !== q.by) { const i = T.col(t, c.name), vals = new Set(t.rows.map(r => r[i])); if (vals.size > 300) continue; for (const v of vals) if (v && loose(v).length > 2 && s.includes(' ' + loose(v) + ' ')) { f.push({ col: c.name, op: 'is', value: v }); break; } }
    if (dates.length) { const y = /\b(20\d\d)\b/.exec(s); if (y) f.push({ col: dates[0].name, op: 'from', value: y[1] + '-01-01' }, { col: dates[0].name, op: 'upto', value: y[1] + '-12-31' }); }
    if (f.length) q.filters = f;
    return q;
  };
  T.mainMeasure = function (t) {
    const n = t.cols.filter(c => c.type === 'number');
    return n.find(c => /amount|total|sales|revenue|value|naira|₦/i.test(c.name)) || n.find(c => !/rate|price|percent|%|age|year|qty|quantity/i.test(c.name)) || n[0] || null;
  };

  /* ---------- writing files ---------- */
  T.toCSV = t => '\uFEFF' + [t.cols.map(c => c.name)].concat(t.rows).map(r => r.map(v => {
    let s = v === null || v === undefined ? '' : String(v);
    if (typeof v === 'string' && /^[=+\-@\t]/.test(s) && T.toNumber(s) === null) s = "'" + s; /* stops a spreadsheet running it */
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(',')).join('\r\n');
  const CRC = (() => { const a = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; a[i] = c >>> 0; } return a; })();
  T.zip = function (files) {
    const enc = new TextEncoder(), parts = [], dir = []; let off = 0;
    for (const n in files) {
      const d = typeof files[n] === 'string' ? enc.encode(files[n]) : files[n], name = enc.encode(n);
      let c = 0xffffffff; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8); c = (c ^ 0xffffffff) >>> 0;
      const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(12, 0x5021, true);
      h.setUint32(14, c, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, name.length, true);
      const e = new DataView(new ArrayBuffer(46)); e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true); e.setUint16(6, 20, true); e.setUint16(8, 0x800, true); e.setUint16(14, 0x5021, true);
      e.setUint32(16, c, true); e.setUint32(20, d.length, true); e.setUint32(24, d.length, true); e.setUint16(28, name.length, true); e.setUint32(42, off, true);
      parts.push(new Uint8Array(h.buffer), name, d); dir.push(new Uint8Array(e.buffer), name); off += 30 + name.length + d.length;
    }
    const size = dir.reduce((a, b) => a + b.length, 0), n = dir.length / 2, z = new DataView(new ArrayBuffer(22));
    z.setUint32(0, 0x06054b50, true); z.setUint16(8, n, true); z.setUint16(10, n, true); z.setUint32(12, size, true); z.setUint32(16, off, true);
    const all = parts.concat(dir, [new Uint8Array(z.buffer)]), out = new Uint8Array(all.reduce((a, b) => a + b.length, 0)); let p = 0;
    for (const x of all) { out.set(x, p); p += x.length; } return out;
  };
  const esc = s => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  T.escXml = esc;
  const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const letters = i => { let s = ''; i++; while (i) { s = String.fromCharCode(65 + ((i - 1) % 26)) + s; i = Math.floor((i - 1) / 26); } return s; };
  T.toXLSX = function (sheets) {
    const f = {}, used = new Set();
    const names = sheets.map((s, i) => { let n = s.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 28).trim() || 'Sheet ' + (i + 1); const b = n; let k = 2; while (used.has(n.toLowerCase())) n = b + ' ' + k++; used.add(n.toLowerCase()); return n; });
    f['[Content_Types].xml'] = HEAD + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>';
    f['_rels/.rels'] = HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
    f['xl/workbook.xml'] = HEAD + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + names.map((n, i) => '<sheet name="' + esc(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>';
    f['xl/_rels/workbook.xml.rels'] = HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((_, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
    f['xl/styles.xml'] = HEAD + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF062B4F"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    sheets.forEach((t, i) => {
      const str = (ref, v, st) => '<c r="' + ref + '" t="inlineStr"' + (st ? ' s="' + st + '"' : '') + '><is><t xml:space="preserve">' + esc(v) + '</t></is></c>';
      const w = t.cols.map((c, j) => Math.min(40, Math.max(c.name.length + 2, ...t.rows.slice(0, 50).map(r => String(r[j] ?? '').length + 2))));
      f['xl/worksheets/sheet' + (i + 1) + '.xml'] = HEAD + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' + w.map((x, j) => '<col min="' + (j + 1) + '" max="' + (j + 1) + '" width="' + x + '" customWidth="1"/>').join('') + '</cols><sheetData><row r="1">' + t.cols.map((c, j) => str(letters(j) + 1, c.name, 1)).join('') + '</row>' +
        t.rows.map((r, k) => '<row r="' + (k + 2) + '">' + r.map((v, j) => {
          if (isBlank(v)) return ''; const ref = letters(j) + (k + 2);
          if (typeof v === 'number') return '<c r="' + ref + '"' + (Number.isInteger(v) ? '' : ' s="3"') + '><v>' + v + '</v></c>';
          if (t.cols[j].type === 'date') return '<c r="' + ref + '" s="2"><v>' + (Date.parse(v + 'T00:00:00Z') / 864e5 + 25569) + '</v></c>';
          return str(ref, v);
        }).join('') + '</row>').join('') + '</sheetData></worksheet>';
    });
    return T.zip(f);
  };

  /* PowerPoint with real charts that can be edited in PowerPoint.
     slides: {title, text, chart:{kind, keys, series}, table:{cols,rows}, notes} */
  T.toPPTX = function (deck) {
    const f = {}, NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
    const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/', rel = list => HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + list.map((x, i) => '<Relationship Id="rId' + (i + 1) + '" Type="' + R + x[0] + '" Target="' + x[1] + '"/>').join('') + '</Relationships>';
    const E = x => Math.round(x * 12700), box = (x, y, w, h) => '<a:xfrm><a:off x="' + E(x) + '" y="' + E(y) + '"/><a:ext cx="' + E(w) + '" cy="' + E(h) + '"/></a:xfrm>';
    const fill = c => '<a:solidFill><a:srgbClr val="' + c + '"/></a:solidFill>';
    const C = Object.assign({ bg: 'FFFFFF', text: '33475B', line: 'E3E8ED', panel: 'EAF0F5', coverInk: deck.colors.ink, coverMute: deck.colors.mute }, deck.colors), over = [], n = deck.slides.length;
    const run = (t, sz, c, b) => '<a:r><a:rPr lang="en-GB" sz="' + sz * 100 + '"' + (b ? ' b="1"' : '') + ' dirty="0">' + fill(c) + '<a:latin typeface="Calibri"/></a:rPr><a:t>' + esc(t) + '</a:t></a:r>';
    const text = (id, name, b, paras, o = {}) => '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="' + name + '"/><p:cNvSpPr' + (o.ph ? '' : ' txBox="1"') + '/><p:nvPr>' + (o.ph ? '<p:ph type="' + o.ph + '"/>' : '') + '</p:nvPr></p:nvSpPr><p:spPr>' + b + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>' + (o.bg ? fill(o.bg) : '<a:noFill/>') + '</p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="' + (o.anchor || 't') + '"><a:normAutofit/></a:bodyPr><a:lstStyle/>' + paras.map(p => '<a:p><a:pPr algn="' + (o.al || 'l') + '"><a:spcAft><a:spcPts val="600"/></a:spcAft></a:pPr>' + p + '</a:p>').join('') + '</p:txBody></p:sp>';
    const rect = (id, b, c) => '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="Band"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>' + b + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>' + fill(c) + '<a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-GB"/></a:p></p:txBody></p:sp>';
    const pic = (id, rid, b, name) => '<p:pic><p:nvPicPr><p:cNvPr id="' + id + '" name="' + name + '" descr="' + name + '"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="' + rid + '"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>' + b + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>';
    const tree = s => '<p:cSld>' + (s.bg ? '<p:bg><p:bgPr>' + fill(s.bg) + '<a:effectLst/></p:bgPr></p:bg>' : '') + '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>' + s.x + '</p:spTree></p:cSld>';
    if (deck.logo) f['ppt/media/logo.png'] = deck.logo.data;
    let ch = 0;
    const mainLogo = deck.logo;
    deck.slides.forEach((s, i) => {
      const L = [['slideLayout', '../slideLayouts/slideLayout1.xml']], put = (id, name, data, b) => { const nm = 'p' + (i + 1) + '-' + L.length + '.png'; f['ppt/media/' + nm] = data; L.push(['image', '../media/' + nm]); return pic(id, 'rId' + L.length, b, name); };
      const logo = (x, y, h) => { if (!mainLogo) return ''; L.push(['image', '../media/logo.png']); return (C.dark ? rect(89, box(x - 6, y - 4, h * mainLogo.ratio + 12, h + 8), 'FFFFFF') : '') + pic(90, 'rId' + L.length, box(x, y, h * mainLogo.ratio, h), 'Logo'); };
      const lines = (s.text || '').split('\n').filter(Boolean), points = (sz, big, c1, c2) => lines.flatMap(l => { const m = l.match(/^([^:]{2,24}): (.{1,44})$/); return m && /\d/.test(m[2]) ? [run(m[1], sz - 3, c1), run(m[2], big, c2, 1)] : [run(l, sz, c2)]; });
      const title = (b, sz, c, a) => text(2, 'Title', b, [run(s.title, sz, c, 1)], { ph: 'title', anchor: a || 'ctr' }); let id = 10, x;
      const show = (g, X, Y, W, H) => { if (!g) return ''; id++;
        if (g.big) return text(id, 'Figure', box(X, Y, W, H), [run(g.big, 66, C.ink, 1)], { anchor: 'ctr' });
        if (g.chart) { ch++; L.push(['chart', '../charts/chart' + ch + '.xml']); const rid = L.length; f['ppt/charts/chart' + ch + '.xml'] = chart(g.chart); f['ppt/charts/_rels/chart' + ch + '.xml.rels'] = rel([['package', '../embeddings/data' + ch + '.xlsx']]); f['ppt/embeddings/data' + ch + '.xlsx'] = T.toXLSX([{ name: 'Sheet1', cols: [{ name: ' ', type: 'text' }].concat(g.chart.series.map(z => ({ name: z.name || 'Value', type: 'number' }))), rows: g.chart.keys.map((k, a) => [k].concat(g.chart.series.map(z => z.values[a]))) }]); over.push('<Override PartName="/ppt/charts/chart' + ch + '.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>');
          return '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="' + id + '" name="Chart ' + ch + '" descr="' + esc(s.title) + '"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr>' + box(X, Y, W, H).replace(/a:xfrm/g, 'p:xfrm') + '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId' + rid + '"/></a:graphicData></a:graphic></p:graphicFrame>'; }
        if (g.image) { const h = Math.min(H, W / g.image.ratio), w = h * g.image.ratio; return put(id, 'Chart', g.image.data, box(X + (W - w) / 2, Y + (H - h) / 2, w, h)); }
        const t = g.table, first = t.cols.length > 2 ? 1.6 : 1, sh = W / (t.cols.length - 1 + first), rows = t.rows.slice(0, Math.floor(H / 27) - 1), cell = (v, j, hd) => '<a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:pPr algn="' + (t.num && t.num[j] ? 'r' : 'l') + '"/>' + run(String(v ?? ''), 12, hd ? 'FFFFFF' : C.text, hd) + '</a:p></a:txBody><a:tcPr marL="76200" marR="76200" marT="38100" marB="38100"><a:lnB w="6350">' + fill(C.line) + '</a:lnB>' + fill(hd ? C.brand : C.bg) + '</a:tcPr></a:tc>';
        return '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="' + id + '" name="Table"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>' + box(X, Y, W, 27 * (rows.length + 1)).replace(/a:xfrm/g, 'p:xfrm') + '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1"/><a:tblGrid>' + t.cols.map((_, j) => '<a:gridCol w="' + E(j ? sh : sh * first) + '"/>').join('') + '</a:tblGrid>' + [t.cols].concat(rows).map((r, k) => '<a:tr h="' + E(27) + '">' + r.map((v, j) => cell(v, j, !k)).join('') + '</a:tr>').join('') + '</a:tbl></a:graphicData></a:graphic></p:graphicFrame>'; };
      if (s.cover) x = (s.art ? put(9, 'Cover design', s.art, box(0, 0, 960, 540)) : rect(9, box(0, 0, 18, 540), C.brand)) + logo(60, 48, 56) + title(box(60, 190, 500, 150), 42, C.coverInk, 'b') + text(4, 'Details', box(60, 356, 500, 90), lines.map(p => run(p, 18, C.coverMute)));
      else if (s.layout === 'split') { x = rect(8, box(0, 0, 310, 540), C.brand) + title(box(36, 60, 246, 150), 26, 'FFFFFF', 't') + text(3, 'Text', box(36, 226, 246, 260), points(15, 22, 'C9D8E4', 'FFFFFF')) + show(s.main, 340, 60, 584, 420); }
      else {
        x = title(box(60, 30, 840, 72), 28, C.ink);
        if (s.layout === 'figures') { const n2 = s.figs.length, w = (840 - 20 * (n2 - 1)) / n2; s.figs.forEach((g, k) => { x += rect(20 + k, box(60 + k * (w + 20), 150, w, 190), C.panel) + rect(30 + k, box(60 + k * (w + 20), 150, w, 6), C.series[0]) + text(40 + k, 'Figure ' + (k + 1), box(78 + k * (w + 20), 178, w - 36, 90), [run(g.v, g.v.length > 9 ? 30 : 40, C.ink, 1)], { anchor: 'b' }) + text(50 + k, 'Label ' + (k + 1), box(78 + k * (w + 20), 280, w - 36, 52), [run(g.k, 14, C.mute)]); }); x += text(3, 'Text', box(60, 372, 840, 110), lines.map(p => run(p, 18, C.text))); }
        else if (s.layout === 'words' || !s.main) x += rect(8, box(60, 118, 60, 5), C.series[0]) + text(3, 'Text', box(60, 146, 760, 330), lines.map(p => run(p, 22, C.text)));
        else if (s.layout === 'two' && s.other) x += show(s.main, 60, 118, 408, 300) + show(s.other, 492, 118, 408, 300) + text(3, 'Text', box(60, 432, 840, 56), lines.slice(0, 2).map(p => run(p, 15, C.text)));
        else if (s.layout === 'full' || !lines.length) x += show(s.main, 60, 112, 840, 376);
        else if (s.layout === 'wide') { x += show(s.main, 60, 110, 840, 290); const l2 = lines.slice(0, 3), w = (840 - 24 * (l2.length - 1)) / l2.length; l2.forEach((l, k) => { const m = l.match(/^([^:]{2,24}): (.{1,44})$/); x += text(60 + k, 'Point ' + (k + 1), box(60 + k * (w + 24), 416, w, 72), m && /\d/.test(m[2]) ? [run(m[1], 13, C.mute), run(m[2], 20, C.ink, 1)] : [run(l, 15, C.text)]); }); }
        else x += rect(8, box(640, 118, 3, 360), C.line) + show(s.main, 60, 118, 560, 365) + text(3, 'Text', box(664, 124, 240, 354), points(16, 24, C.mute, C.text));
        x += logo(60, 502, 22) + text(6, 'Footer', box(300, 506, 600, 18), [run((deck.footer ? deck.footer + '   ' : '') + (i + 1) + ' / ' + n, 11, C.mute)], { al: 'r' });
      }
      f['ppt/slides/slide' + (i + 1) + '.xml'] = HEAD + '<p:sld ' + NS + '>' + tree({ bg: C.bg, x }) + '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr><p:transition spd="med"><p:fade/></p:transition></p:sld>';
      f['ppt/slides/_rels/slide' + (i + 1) + '.xml.rels'] = rel(L);
    });
    function chart(c) {
      const line = c.kind === 'line', stack = c.kind === 'stack', wide = c.kind === 'bar', K = c.keys.length;
      const tx = (sz, col) => '<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="' + sz * 100 + '">' + fill(col) + '</a:defRPr></a:pPr><a:endParaRPr lang="en-GB"/></a:p></c:txPr>';
      const ser = c.series.map((s, i) => '<c:ser><c:idx val="' + i + '"/><c:order val="' + i + '"/><c:tx><c:strRef><c:f>Sheet1!$' + letters(i + 1) + '$1</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>' + esc(s.name || 'Value') + '</c:v></c:pt></c:strCache></c:strRef></c:tx><c:spPr>' + (line ? '<a:ln w="28575" cap="rnd">' + fill(C.series[i]) + '<a:round/></a:ln>' : fill(C.series[i])) + '</c:spPr>' + (line ? '<c:marker><c:symbol val="none"/></c:marker>' : '<c:invertIfNegative val="0"/>') +
        (!line && !stack && c.series.length === 1 && K <= 14 ? '<c:dLbls><c:numFmt formatCode="' + esc(c.format || '#,##0') + '" sourceLinked="0"/><c:spPr><a:noFill/></c:spPr>' + tx(11, C.text) + '<c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>' : '') +
        '<c:cat><c:strRef><c:f>Sheet1!$A$2:$A$' + (K + 1) + '</c:f><c:strCache><c:ptCount val="' + K + '"/>' + c.keys.map((k, j) => '<c:pt idx="' + j + '"><c:v>' + esc(k) + '</c:v></c:pt>').join('') + '</c:strCache></c:strRef></c:cat><c:val><c:numRef><c:f>Sheet1!$' + letters(i + 1) + '$2:$' + letters(i + 1) + '$' + (K + 1) + '</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="' + K + '"/>' + s.values.map((v, j) => (v === null ? '' : '<c:pt idx="' + j + '"><c:v>' + v + '</c:v></c:pt>')).join('') + '</c:numCache></c:numRef></c:val>' + (line ? '<c:smooth val="0"/>' : '') + '</c:ser>').join('');
      const ax = '<c:axId val="111"/><c:axId val="222"/>', grid = '<c:majorGridlines><c:spPr><a:ln w="6350">' + fill(C.line) + '</a:ln></c:spPr></c:majorGridlines>', none = '<c:spPr><a:ln><a:noFill/></a:ln></c:spPr>';
      return HEAD + '<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:roundedCorners val="0"/><c:chart><c:autoTitleDeleted val="1"/><c:plotArea><c:layout/>' +
        (line ? '<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>' + ser + '<c:marker val="1"/>' + ax + '</c:lineChart>' : '<c:barChart><c:barDir val="' + (wide ? 'bar' : 'col') + '"/><c:grouping val="' + (stack ? 'stacked' : 'clustered') + '"/><c:varyColors val="0"/>' + ser + '<c:gapWidth val="60"/>' + (stack ? '<c:overlap val="100"/>' : '') + ax + '</c:barChart>') +
        '<c:catAx><c:axId val="111"/><c:scaling><c:orientation val="' + (wide ? 'maxMin' : 'minMax') + '"/></c:scaling><c:delete val="0"/><c:axPos val="' + (wide ? 'l' : 'b') + '"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/><c:spPr><a:ln w="9525">' + fill('C3CCD5') + '</a:ln></c:spPr>' + tx(12, C.text) + '<c:crossAx val="222"/><c:crosses val="autoZero"/></c:catAx>' +
        '<c:valAx><c:axId val="222"/><c:scaling><c:orientation val="minMax"/>' + (c.series.every(s => s.values.every(v => v === null || v >= 0)) ? '<c:min val="0"/>' : '') + '</c:scaling><c:delete val="0"/><c:axPos val="' + (wide ? 't' : 'l') + '"/>' + grid + '<c:numFmt formatCode="' + esc(c.axis || '#,##0') + '" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="' + (wide ? 'high' : 'nextTo') + '"/>' + none + tx(11, '5B6B7A') + '<c:crossAx val="111"/><c:crosses val="autoZero"/></c:valAx></c:plotArea>' +
        (c.series.length > 1 ? '<c:legend><c:legendPos val="b"/><c:overlay val="0"/>' + tx(12, C.text) + '</c:legend>' : '') + '<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:externalData r:id="rId1"><c:autoUpdate val="0"/></c:externalData></c:chartSpace>';
    }
    const theme = '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Haidar"><a:themeElements><a:clrScheme name="Haidar"><a:dk1><a:srgbClr val="' + C.ink + '"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="' + C.brand + '"/></a:dk2><a:lt2><a:srgbClr val="F2F5F8"/></a:lt2>' + C.series.slice(0, 6).map((c, i) => '<a:accent' + (i + 1) + '><a:srgbClr val="' + c + '"/></a:accent' + (i + 1) + '>').join('') + '<a:hlink><a:srgbClr val="' + C.series[0] + '"/></a:hlink><a:folHlink><a:srgbClr val="' + C.series[6] + '"/></a:folHlink></a:clrScheme><a:fontScheme name="Haidar"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Office"><a:fillStyleLst>' + '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3) + '</a:fillStyleLst><a:lnStyleLst>' + '<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>'.repeat(3) + '</a:lnStyleLst><a:effectStyleLst>' + '<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3) + '</a:effectStyleLst><a:bgFillStyleLst>' + '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3) + '</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>';
    f['ppt/theme/theme1.xml'] = HEAD + theme;
    f['ppt/slideMasters/slideMaster1.xml'] = HEAD + '<p:sldMaster ' + NS + '>' + tree({ bg: C.bg, x: '' }) + '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>';
    f['ppt/slideMasters/_rels/slideMaster1.xml.rels'] = rel([['slideLayout', '../slideLayouts/slideLayout1.xml'], ['theme', '../theme/theme1.xml']]);
    f['ppt/slideLayouts/slideLayout1.xml'] = HEAD + '<p:sldLayout ' + NS + ' type="titleOnly">' + tree({ x: text(2, 'Title', box(60, 34, 840, 70), [run('Title', 28, C.ink, 1)], { ph: 'title' }) }) + '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>';
    f['ppt/slideLayouts/_rels/slideLayout1.xml.rels'] = rel([['slideMaster', '../slideMasters/slideMaster1.xml']]);
    f['ppt/presentation.xml'] = HEAD + '<p:presentation ' + NS + '><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>' + deck.slides.map((_, i) => '<p:sldId id="' + (256 + i) + '" r:id="rId' + (i + 2) + '"/>').join('') + '</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>';
    f['ppt/_rels/presentation.xml.rels'] = rel([['slideMaster', 'slideMasters/slideMaster1.xml']].concat(deck.slides.map((_, i) => ['slide', 'slides/slide' + (i + 1) + '.xml'])));
    f['_rels/.rels'] = rel([['officeDocument', 'ppt/presentation.xml']]);
    const ct = 'application/vnd.openxmlformats-officedocument.presentationml.';
    const types = HEAD + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="xlsx" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"/><Override PartName="/ppt/presentation.xml" ContentType="' + ct + 'presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="' + ct + 'slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="' + ct + 'slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>' + deck.slides.map((_, i) => '<Override PartName="/ppt/slides/slide' + (i + 1) + '.xml" ContentType="' + ct + 'slide+xml"/>').join('') + over.join('') + '</Types>';
    return T.zip(Object.assign({ '[Content_Types].xml': types }, f));
  };

  root.InsightEngine = T;
  if (typeof module !== 'undefined') module.exports = T;
})(typeof window !== 'undefined' ? window : globalThis);

