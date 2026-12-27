// Written by tools/suites/build.mjs from the applications in public/suite. Change it there, not here.

/* Insight Studio engine, by Haidar IT Solutions.
   No page code in here, so every calculation can be tested on its own.
   Built from the parts in insight/engine by build.py. Change the parts, not this file. */
(function (root) {
  'use strict';
  const T = {};
  const isBlank = v => v === null || v === undefined || v === '';
  T.isBlank = isBlank;

  /* ---------- exact adding: errors from decimals are carried, not dropped ---------- */
  T.sum = function (a) {
    let s = 0, c = 0;
    for (let i = 0, n = a.length; i < n; i++) {
      const x = a[i], t = s + x;
      c += Math.abs(s) >= Math.abs(x) ? (s - t) + x : (x - t) + s;
      s = t;
    }
    return Math.round((s + c) * 1e6) / 1e6;
  };
  const asc = a => (a instanceof Float64Array ? a.slice() : Float64Array.from(a)).sort();
  const pickQ = (s, q) => { const i = (s.length - 1) * q, lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); };
  T.quantile = (a, q) => (a.length ? pickQ(asc(a), q) : null);

  /* ---------- days: a date is kept as a day number, and written as year-month-day when it is read ---------- */
  const NODAY = -2147483648, DAY = 864e5, isoMemo = new Map();
  const p2 = n => (n < 10 ? '0' : '') + n;
  function civil(z) { /* day number to [year, month, day] without making a Date */
    z += 719468; const era = Math.floor(z / 146097), doe = z - era * 146097, yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365), doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100)), mp = Math.floor((5 * doy + 2) / 153), m = mp < 10 ? mp + 3 : mp - 9;
    return [yoe + era * 400 + (m <= 2 ? 1 : 0), m, doy - Math.floor((153 * mp + 2) / 5) + 1];
  }
  const isoOf = d => { if (d === NODAY) return null; let s = isoMemo.get(d); if (s === undefined) { const [y, m, k] = civil(d); s = String(y).padStart(4, '0') + '-' + p2(m) + '-' + p2(k); if (isoMemo.size > 2e5) isoMemo.clear(); isoMemo.set(d, s); } return s; };
  const dayOf = s => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s); if (!m) return NODAY; const t = Date.UTC(+m[1], m[2] - 1, +m[3]); return isNaN(t) ? NODAY : t / DAY; };
  T.dayOf = dayOf; T.isoOf = isoOf; T.NODAY = NODAY;

  /* ---------- words: each different one is kept once, and a row only holds its number ----------
     An open table of numbers, not a Map, so a million different references still fit on a phone. */
  function Words() { this.d = []; this.size = 1024; this.at = new Int32Array(1024).fill(-1); this.odd = null; }
  const hash = s => { let h = 2166136261; for (let i = 0, n = s.length; i < n; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); return (h ^ h >>> 13) >>> 0; };
  Words.prototype.add = function (s) {
    if (typeof s !== 'string') { const o = this.odd || (this.odd = new Map()); let k = o.get(s); if (k === undefined) { k = this.d.push(s) - 1; o.set(s, k); } return k; }
    let m = this.size - 1, h = hash(s) & m, k;
    while ((k = this.at[h]) >= 0) { if (this.d[k] === s) return k; h = (h + 1) & m; }
    k = this.d.push(s.length > 12 ? (' ' + s).slice(1) : s) - 1; /* a copy, so that the whole file is not held for one word */
    this.at[h] = k;
    if (this.d.length * 2 > this.size) { this.size *= 2; m = this.size - 1; this.at = new Int32Array(this.size).fill(-1); for (let i = 0; i < this.d.length; i++) if (typeof this.d[i] === 'string') { h = hash(this.d[i]) & m; while (this.at[h] >= 0) h = (h + 1) & m; this.at[h] = i; } }
    return k;
  };

  /* ---------- a table is kept by column: numbers, days and word numbers, each in one block of memory ----------
     col.k is n (number), d (day) or t (words). t.rows still works, and is made only if something asks for it. */
  const NUM = v => ({ k: 'n', v }), DATE = v => ({ k: 'd', v }), TXT = (c, d) => ({ k: 't', c, d });
  const at = (c, i) => { if (c.k === 't') { const x = c.c[i]; return x < 0 ? null : c.d[x]; } const x = c.v[i]; return c.k === 'n' ? (x !== x ? null : x) : isoOf(x); };
  class Table {
    constructor(name, cols, data, n, notes) { this.name = name; this.cols = cols; this.notes = notes || []; hide(this, 'data', data); hide(this, 'n', n); hide(this, '_rows', null); }
    get rows() { if (!this._rows) { const D = this.data, w = D.length, out = new Array(this.n); for (let i = 0; i < this.n; i++) { const r = new Array(w); for (let j = 0; j < w; j++) r[j] = at(D[j], i); out[i] = r; } this._rows = out; } return this._rows; }
    set rows(r) { const t = fromRows(this.cols, r); this.data = t.data; this.n = r.length; this._rows = r; facts.delete(this); }
    row(i) { return this._rows ? this._rows[i] : this.data.map(c => at(c, i)); }
    cell(i, j) { return at(this.data[j], i); }
    toJSON() { return { name: this.name, cols: this.cols, rows: this.rows, notes: this.notes }; }
  }
  const hide = (o, k, value) => Object.defineProperty(o, k, { value, writable: true, enumerable: false, configurable: true });
  /* one column of a type, from a value for each row */
  function makeCol(type, n, get) {
    if (type === 'number') { const v = new Float64Array(n); for (let i = 0; i < n; i++) { const x = get(i); v[i] = typeof x === 'number' ? x : NaN; } return NUM(v); }
    if (type === 'date') { const v = new Int32Array(n); for (let i = 0; i < n; i++) { const x = get(i); v[i] = isBlank(x) ? NODAY : dayOf(String(x)); } return DATE(v); }
    const v = new Int32Array(n), w = new Words(); for (let i = 0; i < n; i++) { const x = get(i); v[i] = isBlank(x) ? -1 : w.add(x); } return TXT(v, w.d);
  }
  const fromRows = (cols, rows) => ({ data: cols.map((c, j) => makeCol(c.type, rows.length, i => rows[i][j])), n: rows.length });
  /* any {cols, rows} can be handed to the engine; it is put into columns once */
  const seenTab = new WeakMap();
  const tab = t => {
    if (t instanceof Table) return t;
    const old = seenTab.get(t); if (old && old.r === t.rows && old.len === t.rows.length) return old.t;
    const z = fromRows(t.cols, t.rows), q = new Table(t.name, t.cols, z.data, z.n, t.notes); q._rows = t.rows; seenTab.set(t, { r: t.rows, len: t.rows.length, t: q }); return q;
  };
  T.Table = Table; T.tab = tab; T.count = t => (t instanceof Table ? t.n : t.rows.length);
  /* for keeping on the device or sending from a worker: plain blocks, and back again */
  T.pack = t => { t = tab(t); return { name: t.name, cols: t.cols, notes: t.notes, n: t.n, data: t.data.map(c => (c.k === 't' ? { k: 't', c: c.c, d: c.d } : { k: c.k, v: c.v })) }; };
  T.unpack = p => (p instanceof Table ? p : p.data ? new Table(p.name, p.cols, p.data, p.n, p.notes) : p);
  T.named = (t, name) => { t = tab(t); const q = new Table(name, t.cols, t.data, t.n, t.notes); q._rows = t._rows; return q; };
  T.addColumn = function (t, name, type, values, notes) { t = tab(t); return new Table(t.name, t.cols.concat({ name, type }), t.data.concat(makeCol(type, t.n, i => values[i])), t.n, notes || t.notes); };
  /* some of the columns, sharing the same memory */
  T.pick = (t, ix) => { t = tab(t); return new Table(t.name, ix.map(i => t.cols[i]), ix.map(i => t.data[i]), t.n, t.notes); };
  /* the chosen rows, in the order given */
  const takeCol = (c, ix) => { const s = c.k === 't' ? c.c : c.v, n = ix.length, v = new s.constructor(n); for (let i = 0; i < n; i++) v[i] = s[ix[i]]; return c.k === 't' ? TXT(v, c.d) : { k: c.k, v }; };
  const take = (t, ix) => new Table(t.name, t.cols.map(c => ({ ...c })), t.data.map(c => takeCol(c, ix)), ix.length, t.notes);
  T.take = (t, ix) => take(tab(t), ix);

  /* what is worked out about a column once is remembered with it */
  const facts = new WeakMap(), known = (c, k, f) => { let m = facts.get(c); if (!m) facts.set(c, m = {}); return k in m ? m[k] : (m[k] = f()); };
  /* how many rows hold each word */
  const uses = c => known(c, 'uses', () => { const n = new Int32Array(c.d.length); for (let i = 0; i < c.c.length; i++) if (c.c[i] >= 0) n[c.c[i]]++; return n; });
  const filled = c => known(c, 'filled', () => { let n = 0; if (c.k === 't') { for (let i = 0; i < c.c.length; i++) if (c.c[i] >= 0) n++; } else if (c.k === 'n') { for (let i = 0; i < c.v.length; i++) if (c.v[i] === c.v[i]) n++; } else for (let i = 0; i < c.v.length; i++) if (c.v[i] !== NODAY) n++; return n; });
  /* the numbers or days of a column without the blanks, smallest first */
  const inOrder = c => known(c, 'sorted', () => { const v = new c.v.constructor(filled(c)); let k = 0; for (let i = 0; i < c.v.length; i++) { const x = c.v[i]; if (c.k === 'n' ? x === x : x !== NODAY) v[k++] = x; } return v.sort(); });
  const values = c => known(c, 'values', () => { const v = new Float64Array(filled(c)); let k = 0; for (let i = 0; i < c.v.length; i++) if (c.v[i] === c.v[i]) v[k++] = c.v[i]; return v; });
  const kinds = c => known(c, 'kinds', () => { if (c.k === 't') { let n = 0; const u = uses(c); for (let i = 0; i < u.length; i++) if (u[i]) n++; return n; } const s = inOrder(c); let n = s.length ? 1 : 0; for (let i = 1; i < s.length; i++) if (s[i] !== s[i - 1]) n++; return n; });
  const ends = c => known(c, 'ends', () => { let lo = Infinity, hi = -Infinity; for (let i = 0; i < c.v.length; i++) { const x = c.v[i]; if (c.k === 'd' && x === NODAY) continue; if (x < lo) lo = x; if (x > hi) hi = x; } return lo > hi ? null : [lo, hi]; });
  const colOf = (t, name) => t.data[T.col(t, name)];
  T.values = (t, name) => { const c = colOf(tab(t), name); if (c.k !== 'n') throw new Error('"' + name + '" is not a number column.'); return values(c); };
  /* the span a picture should show: with many rows, a handful of extreme figures must not squeeze all the others into a corner */
  T.frame = (t, name) => { t = tab(t); const s = inOrder(colOf(t, name)), n = s.length; if (!n) return { lo: 0, hi: 1 }; let lo = s[0], hi = s[n - 1]; if (n > 1500) { const a = pickQ(s, .005), b = pickQ(s, .995), w = (b - a) * .25; if (b > a) { lo = Math.max(lo, a - w); hi = Math.min(hi, b + w); } } return { lo, hi }; };
  /* the rows that hold some words, or a number or day written the way people type it */
  T.find = function (t, words, only) {
    t = tab(t); const q = String(words).trim().toLowerCase(), num = T.toNumber(q), day = T.toDate ? T.toDate(q) : null, d0 = typeof day === 'string' ? dayOf(day) : NODAY, hit = new Uint8Array(t.n); if (!q) return null;
    t.data.forEach((c, j) => { if (only && !only.includes(j)) return; if (c.k === 't') { const w = c.d.map(x => String(x).toLowerCase().includes(q)); if (w.includes(true)) for (let i = 0; i < t.n; i++) if (c.c[i] >= 0 && w[c.c[i]]) hit[i] = 1; } else if (c.k === 'n') { if (num !== null) for (let i = 0; i < t.n; i++) if (c.v[i] === num || (Number.isInteger(num) && Math.trunc(c.v[i]) === num)) hit[i] = 1; } else if (d0 !== NODAY) { for (let i = 0; i < t.n; i++) if (c.v[i] === d0) hit[i] = 1; } });
    let n = 0; for (let i = 0; i < t.n; i++) n += hit[i]; const out = new Int32Array(n); for (let i = 0, k = 0; i < t.n; i++) if (hit[i]) out[k++] = i; return out;
  };
  T.kinds = (t, name) => { const c = colOf(tab(t), name); return kinds(c) + (filled(c) < tab(t).n ? 1 : 0); }; /* a blank counts as one kind */
  T.words = function (t, name) { const c = colOf(tab(t), name); if (c.k === 't') { const u = uses(c); return c.d.filter((_, i) => u[i]); } const o = []; let last = NaN; for (const x of inOrder(c)) if (x !== last) { o.push(c.k === 'd' ? isoOf(x) : x); last = x; } return o; };

  /* ---------- finding the table: headings, titles, notes and totals ---------- */
  const str = c => (c === null || c === undefined ? '' : typeof c === 'string' ? c : String(c)), clean = c => str(c).replace(/\s+/g, ' ').trim();
  const isYear = s => /^(19|20)\d\d$/.test(s), isWords = s => T.toNumber(s) === null && toDay(s) === NODAY, plain = s => typeof s === 'string' ? s.trim() !== '' : !isBlank(s);
  const got = r => { let n = 0; for (let i = 0; i < r.length; i++) if (plain(r[i])) n++; return n; };
  const TOTAL = /^(?:(?:grand|sub|overall|net|gross)[\s-]*)?totals?\b|\b(?:sub[\s-]*|grand\s+)?total$/i;
  /* Looks at the first rows and says where the headings are. A heading is words over figures, is different in every column, and
     covers the columns that are filled below it. Titles and instructions above it do none of these. */
  function layout(rows, opt) {
    const merges = (opt && opt.merges) || [], n = rows.length, solid = []; for (let i = 0; i < n && solid.length < 160; i++) if (got(rows[i])) solid.push(i);
    if (!solid.length) return null;
    let best = null;
    for (let q = 0; q < Math.min(solid.length - 1, 60); q++) {
      const i = solid[q], r = rows[i], under = solid.slice(q + 1, q + 41), C = new Map();
      for (const u of under) for (let j = 0; j < rows[u].length; j++) if (plain(rows[u][j])) { const m = C.get(j) || { n: 0, num: 0, day: 0, v: new Set() }; const s = clean(rows[u][j]); m.n++; if (T.toNumber(s) !== null) m.num++; else if (toDay(s) !== NODAY) m.day++; m.v.add(s.toLowerCase()); C.set(j, m); }
      const wide = [...C].filter(x => x[1].n >= Math.max(1, under.length * 0.15)).map(x => x[0]), f = []; for (let j = 0; j < r.length; j++) if (plain(r[j])) f.push(j);
      const heads = f.map(j => clean(r[j])), words = heads.filter(isWords).length, yearish = heads.filter(s => isYear(s) || toDay(s) !== NODAY).length;
      const cov = wide.length ? wide.filter(j => plain(r[j])).length / wide.length : 0, text = (words + (words ? yearish : 0)) / f.length, uniq = new Set(heads.map(s => s.toLowerCase())).size / f.length;
      const long = heads.filter(s => s.length > 60).length / f.length, over = wide.length ? wide.filter(j => { const m = C.get(j); return plain(r[j]) && (m.num + m.day) / m.n >= 0.6 && (isWords(clean(r[j])) || isYear(clean(r[j]))); }).length / wide.length : 0, same = f.filter(j => C.has(j) && C.get(j).v.has(clean(r[j]).toLowerCase())).length / f.length;
      let s = 3 * cov + 2 * text + uniq + 2 * over - 2 * long - 2 * same - q * 0.03; if (f.length === 1 && wide.length > 1) s -= 3;
      if (!best || s > best.s + 1e-9) best = { s, i, q, cov, text, over, same, wide, C };
    }
    if (!best) return { top: solid[0], low: solid[0], heads: rows[solid[0]].map(clean), names: rows[solid[0]].map(clean) };
    let { i, wide, C } = best; const row = rows[i], cell = j => clean(row[j]);
    /* the first row is already data: figures stand where the heading of a figure column should be */
    const figs = wide.filter(j => { const m = C.get(j); return (m.num + m.day) / m.n >= 0.8; }), bare = figs.length && figs.filter(j => plain(row[j]) && !isWords(cell(j)) && !isYear(cell(j)) && !(toDay(cell(j)) !== NODAY && C.get(j).num >= C.get(j).day)).length / figs.length;
    if (best.q === 0 && bare > 0.5) return { top: i, low: i - 1, heads: [], names: [], none: true };
    let hi = i, lo = i, group = null;
    const span = (at, r) => { const g = []; let on = ''; const m = merges.filter(x => x.r1 === at && x.c2 > x.c1); for (let j = 0; j < Math.max(r.length, ...wide.map(x => x + 1)); j++) { const s = clean(r[j]); if (s) on = s; const c = m.find(x => j >= x.c1 && j <= x.c2); g[j] = c ? clean(r[c.c1]) : merges.length ? s : on; } return g; };
    const blanks = wide.filter(j => !cell(j)), low = wide.filter(j => cell(j)).map(j => cell(j).toLowerCase()), twice = low.length - new Set(low).size, up = i > 0 ? rows[i - 1] : [], fu = up.map((c, j) => (plain(c) ? j : -1)).filter(j => j >= 0);
    if (fu.length && (fu.length > 1 || merges.some(m => m.r1 === i - 1 && m.c2 > m.c1 && m.c2 - m.c1 + 1 < wide.length)) && fu.every(j => isWords(clean(up[j])) || isYear(clean(up[j])) || toDay(clean(up[j])) !== NODAY) && (twice || blanks.some(j => plain(up[j])) || merges.some(m => m.r1 === i - 1 && m.r2 === m.r1 && m.c2 > m.c1 && m.c2 - m.c1 + 1 < wide.length && plain(up[m.c1])))) { hi = i - 1; group = span(i - 1, up); }
    else if (blanks.length && i + 2 < n) { const dn = rows[i + 1], fd = dn.map((c, j) => (plain(c) ? j : -1)).filter(j => j >= 0); if (fd.length > 1 && fd.every(j => isWords(clean(dn[j])) || isYear(clean(dn[j]))) && blanks.filter(j => plain(dn[j])).length >= blanks.length * 0.8 && got(rows[i + 2]) > fd.length) { group = span(i, row); lo = i + 1; } }
    const names = []; for (let j = 0; j < Math.max(...wide.map(x => x + 1), rows[lo].length, rows[hi].length); j++) { const a = clean(rows[lo][j]), b = group ? group[j] || '' : ''; names[j] = a && b && a.toLowerCase() !== b.toLowerCase() ? b + ' ' + a : a || b; }
    /* a line of column numbers under the headings: 1, 2, 3 or (1), (2), (3) */
    let end = lo; const nx = rows[lo + 1], num = nx && nx.map(c => clean(c).replace(/^\((.*)\)$/, '$1')).filter(Boolean); if (num && num.length > 2 && num.every((x, k) => x === String(k + 1)) && n > lo + 3) end = lo + 1;
    return { top: hi, low: end, heads: rows[lo].map(clean), names };
  }
  T.layout = layout;
  /* kept for anything that asks only for the row number */
  T.findHeader = rows => { const l = layout(rows.slice(0, 200)); return l && l.low >= 0 ? l.low : 0; };

  const more = (n, w) => T.fmt(n) + ' ' + w + (n === 1 ? '' : 's');
  /* Takes rows one at a time and fills the columns. */
  class Maker {
    constructor(name, lay, sample, width, opt) {
      this.name = name; this.lay = lay; this.opt = opt || {}; this.notes = []; this.again = 0; this.over = 0; this.tail = []; this.i = 0; this.body = 0;
      const seen = {}, heads = []; for (let j = 0; j < width; j++) { let h = clean(lay.names[j]) || 'Column ' + (j + 1); const b = h; let k = 2; while (seen[h.toLowerCase()]) h = b + ' ' + k++; seen[h.toLowerCase()] = 1; heads.push(h); }
      const types = this.opt.types || {};
      this.cols = heads.map((h, j) => ({ name: h, at: j, ...((types[h] && { type: types[h].type, order: types[h].order, pct: types[h].pct, set: 1 }) || T.guessType(sample.map(r => r[j]), h)) }));
      const top = Math.max(0, lay.top); if (top && !lay.none) this.notes.push(top + (top === 1 ? ' line' : ' lines') + ' above the headings skipped.');
      if (lay.none) this.notes.push('This file has no headings, so the columns are numbered. Rename them on Clean.');
      if (lay.low > lay.top && !lay.none) this.notes.push('The headings were read from two lines and joined.');
      const h = lay.heads || []; this.mark = h.map((x, j) => (x ? j : -1)).filter(j => j >= 0).slice(0, 3); this.marks = this.mark.map(j => h[j]);
      this.open(65536);
    }
    open(room, only) { this.fill = this.cols.map((c, j) => (only && !only.has(j) ? null : new Fill(c.type, c.order, room))); this.n = 0; this.again = 0; this.over = 0; this.tail = []; }
    push(r) {
      let full = 0, last = ''; for (let j = 0; j < r.length; j++) if (plain(r[j])) { full++; if (full === 1) last = r[j]; }
      if (!full) return;
      if (this.mark.length > 1 && full > 1) { let k = 0; while (k < this.mark.length && clean(r[this.mark[k]]) === this.marks[k]) k++; if (k === this.mark.length) { this.again++; return; } }
      if (full === 1 && this.cols.length > 2) this.tail.push([this.n, clean(last)]); else if (this.tail.length) this.tail = [];
      if (r.length > this.cols.length) for (let j = this.cols.length; j < r.length; j++) if (plain(r[j])) { this.over++; break; }
      const F = this.fill; for (let j = 0; j < F.length; j++) if (F[j]) F[j].push(r[j]);
      this.n++;
    }
    /* columns whose first rows gave the wrong idea: they are read once more */
    wrong() { const w = new Set(); this.fill.forEach((f, j) => { const c = this.cols[j]; if (!f || c.set) return; const x = f.wrong(); if (x) { Object.assign(c, { code: false, unsure: false, order: undefined }, x, { set: 1 }); w.add(j); } }); return w; }
    done(kept) {
      const N = this.notes, F = kept || this.fill, n = this.n, use = [], data = [];
      this.cols.forEach((c, j) => { const f = F[j]; if (!f.full && !f.lost && /^Column \d+$/.test(c.name)) return; let col = f.done();
        if (c.empty && c.type === 'text' && f.full && !c.set) { const g = T.guessType(col.d, c.name); if (g.type !== 'text') { const z = retype(col, n, g.type, g.order); if (!z.bad) { col = z.col; c.type = g.type; c.order = g.order; } } }
        if (c.unsure) N.push('Dates in "' + c.name + '" were read as day/month/year. Change this on the Clean page if your file uses month first.');
        if (c.order === 'eu') N.push('"' + c.name + '" uses a comma for kobo or cents, and was read that way.');
        if (c.order === 'serial') N.push('"' + c.name + '" held Excel day numbers, which were read as dates.');
        use.push({ name: c.name, type: c.type, order: c.order, ...(c.pct && c.type === 'number' ? { pct: true } : {}) }); data.push(col); c.lost = f.lost; c.kept = 1; });
      let t = new Table(this.name, use, data, n, N);
      if (this.again) N.push(more(this.again, 'repeated heading line') + ' left out.');
      if (this.tail.length && this.tail.length < n) { const L = this.tail, a = L[0][0]; if (!TOTAL.test(L[0][1])) { t = take(t, Uint32Array.from({ length: a }, (_, i) => i)); N.push(more(L.length, 'line') + ' under the table left out: "' + (L[0][1].length > 70 ? L[0][1].slice(0, 69) + '…' : L[0][1]) + '"' + (L.length > 1 ? ' and more' : '') + '.'); } }
      if (this.over) N.push(more(this.over, 'row') + ' had more cells than there are headings. A comma inside an amount or a name can do this. Check them.');
      for (const c of this.cols) if (c.kept && c.lost) N.push(T.fmt(c.lost) + ' value' + (c.lost > 1 ? 's' : '') + ' in "' + c.name + '" could not be read as a ' + c.type + ' and were left blank.');
      return totals(t);
    }
  }
  /* A "Total" line inside the rows would double every sum. It is left out only when it really adds up. */
  function totals(t) {
    const N = t.notes, nums = t.data.map((c, i) => (c.k === 'n' ? i : -1)).filter(i => i >= 0); if (!nums.length || t.n < 3) return t;
    const hit = new Set(); t.data.filter(c => c.k === 't').slice(0, 5).forEach(c => { const bad = new Set(); c.d.forEach((w, k) => { if (typeof w === 'string' && w.length < 80 && TOTAL.test(w.trim())) bad.add(k); }); if (bad.size && bad.size < 5000) for (let i = 0; i < t.n; i++) if (bad.has(c.c[i])) hit.add(i); });
    if (!hit.size || hit.size > t.n * 0.34) return t;
    const L = [...hit].sort((a, b) => a - b), drop = new Set(), wrong = [], close = (a, b) => Math.abs(a - b) <= Math.max(0.011, Math.abs(b) * 1e-9);
    const S = nums.map(() => ({ since: 0, all: 0, subs: 0 })); let from = 0;
    for (const r of L) {
      nums.forEach((j, q) => { const v = t.data[j].v; let s = 0, c = 0; for (let i = from; i < r; i++) { const x = v[i]; if (x !== x) continue; const y = s + x; c += Math.abs(s) >= Math.abs(x) ? (s - y) + x : (x - y) + s; s = y; } S[q].since += s + c; S[q].all += s + c; });
      let ok = 0, no = 0, reset = false; nums.forEach((j, q) => { const x = t.data[j].v[r]; if (x !== x || !x) return; if (close(S[q].since, x)) { ok++; reset = true; } else if (close(S[q].all, x) || close(S[q].subs, x)) ok++; else no++; });
      if (ok) { drop.add(r); if (reset) nums.forEach((j, q) => { const x = t.data[j].v[r]; S[q].subs += x === x ? x : 0; S[q].since = 0; }); }
      else { if (no) wrong.push(r); nums.forEach((j, q) => { const x = t.data[j].v[r]; if (x === x) { S[q].since += x; S[q].all += x; } }); }
      from = r + 1;
    }
    if (wrong.length && wrong.length < 6) N.push((wrong.length === 1 ? 'The total line on row ' + (wrong[0] + 1) + ' does' : 'The total lines on rows ' + wrong.map(x => x + 1).join(', ') + ' do') + ' not add up to the rows above, so ' + (wrong.length === 1 ? 'it was' : 'they were') + ' kept. Check ' + (wrong.length === 1 ? 'it' : 'them') + ' against the source.');
    if (!drop.size) return t;
    N.push(drop.size === 1 && drop.has(t.n - 1) ? 'The closing total line was left out so that it is not counted twice.' : more(drop.size, 'total and subtotal line') + ' left out so that nothing is counted twice.');
    const ix = new Uint32Array(t.n - drop.size); let k = 0; for (let i = 0; i < t.n; i++) if (!drop.has(i)) ix[k++] = i; return take(t, ix);
  }
  function fromLay(name, lay, rows, opt) {
    let width = lay.names.length; for (let i = lay.low + 1; i < rows.length; i++) if (rows[i].length > width) { let w = rows[i].length; while (w > width && !plain(rows[i][w - 1])) w--; if (w > width) width = w; }
    const from = lay.low + 1, len = rows.length - from, st = Math.max(1, len / 20000), sample = []; for (let i = 0; i < len; i += st) sample.push(rows[from + Math.floor(i)]);
    const m = new Maker(name, lay, sample, width, opt); m.open(Math.max(16, len)); for (let i = from; i < rows.length; i++) m.push(rows[i]);
    const keep = m.fill, w = m.wrong(); if (w.size) { m.open(Math.max(16, len), w); for (let i = from; i < rows.length; i++) m.push(rows[i]); w.forEach(j => (keep[j] = m.fill[j])); }
    return m.done(keep);
  }
  T.makeTable = function (name, rows, opt) {
    opt = opt || {};
    if (!rows || !rows.length) throw new Error('This file is empty.');
    const h = opt.header, lay = h !== undefined && h !== null ? { top: h, low: h, heads: rows[h].map(clean), names: rows[h].map(clean) } : layout(rows.length > 400 ? rows.slice(0, 400) : rows, opt);
    if (!lay) throw new Error('This file is empty.');
    return fromLay(name, lay, rows, opt);
  };

  /* ---------- a sheet can hold more than one table ---------- */
  /* rows keep their empty lines here; merges are {r1, c1, r2, c2} */
  T.tablesIn = function (name, rows, opt) {
    opt = opt || {}; const merges = opt.merges || [];
    let filledDown = new Set(); for (const m of merges) if (m.r2 > m.r1 && m.c1 === m.c2 && rows[m.r1]) { const v = rows[m.r1][m.c1]; if (!plain(v) || T.toNumber(v) !== null) continue; for (let r = m.r1 + 1; r <= m.r2 && r < rows.length; r++) if (!plain(rows[r][m.c1])) { while (rows[r].length <= m.c1) rows[r].push(''); if (got(rows[r])) { rows[r][m.c1] = v; filledDown.add(m.c1); } } }
    const seg = []; let on = null; rows.forEach((r, i) => { if (got(r)) { if (!on) seg.push(on = { from: i, rows: [] }); on.rows.push(r); } else on = null; });
    if (!seg.length) return [];
    const lens = seg.map(s => s.rows.length).sort((a, b) => a - b), jobs = [], loose1 = seg.length > 3 && lens[lens.length >> 1] === 1;
    if (loose1 || opt.types || seg.length === 1) jobs.push({ from: seg[0].from, rows: rows.filter(got), title: '' });
    else {
      let pre = [], title = '', from = 0;
      const big = s => s.rows.length > 1 && s.rows.some(r => got(r) > 1);
      seg.forEach((s, k) => {
        const single = s.rows.every(r => got(r) === 1);
        if (!big(s) || single) { if (k < seg.length - 1 && !(jobs.length && s.rows.length === 1 && got(s.rows[0]) > 1 && TOTAL.test(clean(s.rows[0].find(plain))))) { if (!pre.length) from = s.from; pre = pre.concat(s.rows); if (single) title = clean(s.rows[s.rows.length - 1].find(plain)); return; } if (jobs.length) { const j = jobs[jobs.length - 1]; j.rows = j.rows.concat(s.rows); return; } }
        const all = pre.concat(s.rows), lay = layout(all.slice(0, 200)), old = jobs[jobs.length - 1];
        if (old && lay) {
          const a = old.lay.names.map(x => clean(x).toLowerCase()), b = lay.names.map(x => clean(x).toLowerCase()), same = b.filter((x, j) => x && x === a[j]).length / Math.max(1, b.filter(Boolean).length), first = all[Math.max(0, lay.low)], head = !lay.none && lay.low >= 0 && first.filter(plain).length > 1 && first.filter(plain).every(c => isWords(clean(c)) || isYear(clean(c))) && all.length > lay.low + 1;
          const fig = head && all.slice(lay.low + 1).some(r => r.some(c => plain(c) && !isWords(clean(c))));
          if (same > 0.7 || !(head && (fig || same === 0 && all.slice(lay.low + 1).length > 1 && got(first) !== got(old.rows[old.rows.length - 1])))) { old.rows = old.rows.concat(same > 0.7 ? all.slice(lay.low + 1) : all); pre = []; title = ''; return; }
        }
        jobs.push({ from: pre.length ? from : s.from, rows: all, title, lay }); pre = []; title = '';
      });
      if (!jobs.length) jobs.push({ from: seg[0].from, rows: rows.filter(got), title: '' });
    }
    const out = [];
    jobs.forEach(j => {
      const here = new Map(j.rows.slice(0, 400).map((r, k) => [r, k])), mg = merges.filter(m => here.has(rows[m.r1])).map(m => ({ r1: here.get(rows[m.r1]), r2: here.get(rows[m.r1]) + m.r2 - m.r1, c1: m.c1, c2: m.c2 })), lay = layout(j.rows.slice(0, 400), { merges: mg }); if (!lay) return;
      /* two tables side by side, with an empty column between them */
      const w = lay.names.length, body = j.rows.slice(lay.low + 1), used = Array.from({ length: w }, (_, c) => body.reduce((n, r) => n + (plain(r[c]) ? 1 : 0), 0)), cuts = [];
      if (!lay.none) for (let c = 2; c < w - 2; c++) if (!used[c] && !clean(lay.names[c])) { const L = used.slice(0, c), R = used.slice(c + 1), l = Math.max(...L), r = Math.max(...R), nm = new Set(lay.names.slice(0, c).map(x => clean(x).toLowerCase()).filter(Boolean)); if (L.filter(Boolean).length > 1 && R.filter(Boolean).length > 1 && (Math.abs(l - r) > Math.max(l, r) * 0.1 || lay.names.slice(c + 1).some(x => clean(x) && nm.has(clean(x).toLowerCase())))) cuts.push(c); }
      if (cuts.length) { let a = 0; cuts.concat(w).forEach(c => { const part = j.rows.slice(lay.top).map(r => r.slice(a, c)).filter(got); if (part.length > 1) out.push({ title: '', t: T.makeTable('', part, opt) }); a = c + 1; }); return; }
      /* lines that name a section: KANO, then its rows, then KATSINA, then its rows */
      let rs = j.rows, l2 = lay, extra = null; const ones = body.map((r, i) => (got(r) === 1 && plain(r[0]) && isWords(clean(r[0])) && !TOTAL.test(clean(r[0])) ? i : -1)).filter(i => i >= 0), full = body.filter(r => got(r) > 2).length;
      if (!opt.types && w > 2 && ones.length > 1 && full >= ones.length && ones[0] === 0 && ones[ones.length - 1] < body.length - 1 && ones.every((i, k) => !k || i > ones[k - 1] + 1)) { let sec = ''; const nb = []; body.forEach((r, i) => { if (ones.includes(i)) sec = clean(r[0]); else { const x = r.slice(); while (x.length < w) x.push(''); x[w] = sec; nb.push(x); } }); rs = j.rows.slice(0, lay.low + 1).concat(nb); l2 = { ...lay, names: lay.names.concat('Section') }; extra = ones.length; }
      const t = fromLay('', l2, rs, opt);
      if (extra) t.notes.push(extra + ' section lines inside the table were moved to a column called "Section".');
      if (filledDown.size) t.notes.push('Merged cells were filled down so that every row carries its own name.');
      if (t.n) out.push({ title: j.title, t });
    });
    const base = name || 'Table';
    return out.map((x, k) => T.named(x.t, out.length === 1 ? base : x.title && x.title.length < 50 ? x.title : base + ' ' + (k + 1)));
  };

  /* ---------- comma, semicolon, tab and bar files, a piece at a time ---------- */
  function sniff(text) {
    const first = /^sep=(.)\r?\n/i.exec(text); if (first) return first[1];
    const lines = []; let q = false, from = 0; for (let i = 0; i < text.length && lines.length < 30; i++) { const c = text.charCodeAt(i); if (c === 34) q = !q; else if (c === 10 && !q) { lines.push(text.slice(from, i)); from = i + 1; } } if (!lines.length || from < text.length && lines.length < 30) lines.push(text.slice(from));
    const score = d => { const n = lines.map(l => { let k = 0, z = false; for (const ch of l) { if (ch === '"') z = !z; else if (ch === d && !z) k++; } return k; }), m = n.slice().sort((a, b) => a - b)[n.length >> 1], top = m || Math.max(...n); return top ? n.filter(x => x === top).length / n.length * Math.log2(top + 1) + (m ? 1 : 0) : 0; };
    return [',', ';', '\t', '|'].reduce((a, b) => (score(b) > score(a) ? b : a), ',');
  }
  class CSV {
    constructor(sink, delim) { this.sink = sink; this.delim = delim; this.rest = ''; this.plainOnly = false; }
    feed(chunk, last) {
      let s = this.rest ? this.rest + chunk : chunk; this.rest = '';
      if (this.delim === undefined) { if (s.charCodeAt(0) === 0xfeff) s = s.slice(1); if (s.length < 65536 && !last) { this.rest = s; return; } this.delim = sniff(s.slice(0, 65536)); s = s.replace(/^sep=.\r?\n/i, ''); }
      const n = s.length, D = this.delim.charCodeAt(0), sink = this.sink; let i = 0, start = 0, row = [];
      rows: while (i < n) {
        /* one cell */
        let c = s.charCodeAt(i), a = i;
        while (c === 32 && i + 1 < n) c = s.charCodeAt(++i);
        if (c === 34 && !this.plainOnly) {
          let j = i + 1, out = '';
          for (;;) {
            const q = s.indexOf('"', j);
            if (q < 0 || (q + 1 === n && !last)) {
              if (last || n - start > 4e6) { /* a quote that never closes: read this row as it stands */ if (q < 0 || n - start > 4e6) { this.plainOnly = true; i = start; row = []; continue rows; } }
              this.rest = s.slice(start); return;
            }
            if (s.charCodeAt(q + 1) === 34) { out += s.slice(j, q + 1); j = q + 2; continue; }
            out = out ? out + s.slice(j, q) : s.slice(j, q); i = q + 1; break;
          }
          a = i; while (i < n && (c = s.charCodeAt(i)) !== D && c !== 10 && c !== 13) i++;
          if (i >= n && !last) { this.rest = s.slice(start); return; }
          row.push(i > a ? out + s.slice(a, i) : out);
        } else {
          i = a; while (i < n && (c = s.charCodeAt(i)) !== D && c !== 10 && c !== 13) i++;
          if (i >= n && !last) { this.rest = s.slice(start); return; }
          row.push(s.slice(a, i));
        }
        if (i >= n) break;
        c = s.charCodeAt(i);
        if (c === D) { i++; if (i >= n) { if (!last) { this.rest = s.slice(start); return; } row.push(''); } continue; }
        if (c === 13) { if (i + 1 >= n && !last) { this.rest = s.slice(start); return; } if (s.charCodeAt(i + 1) === 10) i++; }
        i++; sink(row); row = []; start = i; this.plainOnly = false;
      }
      if (last && row.length) sink(row); else if (!last && start < n) this.rest = s.slice(start);
    }
  }
  T.parseCSV = function (text) { const rows = [], c = new CSV(r => { if (got(r)) rows.push(r); }); c.feed(String(text), true); return rows; };

  /* ---------- workbooks ---------- */
  async function inflate(bytes) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); }
  const view = b => new DataView(b.buffer, b.byteOffset, b.byteLength), bytesOf = async (blob, a, b) => new Uint8Array(await blob.slice(a, b).arrayBuffer());
  /* reads only the list at the end of the file, then each part when it is needed */
  async function openZip(blob) {
    const size = blob.size, end = await bytesOf(blob, Math.max(0, size - 66000), size), v = view(end); let e = end.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('This file is not a readable Excel workbook. Save it again as .xlsx or .csv.');
    const n = v.getUint16(e + 10, true), at = v.getUint32(e + 16, true), len = v.getUint32(e + 12, true), dir = await bytesOf(blob, at, at + len), d = view(dir), dec = new TextDecoder(), out = {}; let p = 0;
    for (let i = 0; i < n && p + 46 <= dir.length; i++) {
      const method = d.getUint16(p + 10, true), packed = d.getUint32(p + 20, true), full = d.getUint32(p + 24, true), nl = d.getUint16(p + 28, true), xl = d.getUint16(p + 30, true), cl = d.getUint16(p + 32, true), off = d.getUint32(p + 42, true), locked = d.getUint16(p + 8, true) & 1;
      const name = dec.decode(dir.subarray(p + 46, p + 46 + nl)).replace(/\\/g, '/');
      const part = async () => { if (locked) throw new Error('This file is locked with a password. Remove the password, then bring it in again.'); const h = view(await bytesOf(blob, off, off + 30)), s = off + 30 + h.getUint16(26, true) + h.getUint16(28, true); return blob.slice(s, s + packed); };
      out[name] = { size: full, stream: async () => { const b = await part(); return method === 8 ? b.stream().pipeThrough(new DecompressionStream('deflate-raw')) : b.stream(); }, bytes: async () => new Uint8Array(await new Response(method === 8 ? (await part()).stream().pipeThrough(new DecompressionStream('deflate-raw')) : await part()).arrayBuffer()) };
      p += 46 + nl + xl + cl;
    }
    return out;
  }
  T.unzip = async function (buf) { const z = await openZip(new Blob([buf])), out = {}; for (const k in z) out[k] = z[k].bytes; return out; };
  const unxml = s => (s.indexOf('&') < 0 ? s : s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&'));
  const attr = (s, k) => { const m = new RegExp('(?:^|\\s)' + k + '="([^"]*)"').exec(s); return m ? unxml(m[1]) : null; };
  const textOf = s => { const a = s.indexOf('<t>'); if (a >= 0 && s.indexOf('<t', a + 3) < 0 && s.indexOf('<rPh') < 0) return unxml(s.slice(a + 3, s.indexOf('</t>', a))); return [...s.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => unxml(m[1])).join(''); };
  const unspace = s => s.replace(/<(\/?)[A-Za-z]\w*:(?=[A-Za-z])/g, '<$1'); /* some programs write x:row for row */
  T.serialToISO = function (n, base1904) {
    const d = new Date(Math.round((n + (base1904 ? 1462 : 0) - 25569) * 864e5));
    return isNaN(d) ? null : d.toISOString().slice(0, 10);
  };
  /* text from a stream, in pieces */
  async function pieces(stream, dec, each) { const r = stream.getReader(); for (;;) { const { done, value } = await r.read(); if (done) break; const s = dec.decode(value, { stream: true }); if (s && each(s, value.length) === false) { r.cancel(); return; } } const s = dec.decode(); if (s) each(s, 0); }
  /* hands over each <tag>…</tag> of a long file without holding the whole of it */
  async function elements(part, tag, each, tell) {
    let rest = '', pre = null, over = false; const end = '</' + tag + '>';
    await pieces(await part.stream(), new TextDecoder(), (s, n) => {
      if (tell) tell(n); if (over) { if (rest.length < 3e7) rest += pre ? unspace(s) : s; return; } s = rest + s; if (pre === null) pre = /<\w+:(worksheet|sst)\b/.test(s.slice(0, 2000)); if (pre) { const cut = s.lastIndexOf('>') + 1; s = unspace(s.slice(0, cut)) + s.slice(cut); }
      let p = 0; for (;;) {
        let a = s.indexOf('<' + tag, p); while (a >= 0) { const c = s.charCodeAt(a + tag.length + 1); if (c === 32 || c === 62 || c === 47) break; a = s.indexOf('<' + tag, a + 1); }
        if (a < 0) { const z = s.indexOf('</sheetData', p); if (z >= 0) { over = true; p = z; } else p = Math.max(p, s.length - 16); break; }
        const g = s.indexOf('>', a); if (g < 0) { p = a; break; }
        if (s.charCodeAt(g - 1) === 47) { each(s.slice(a + tag.length + 1, g - 1), ''); p = g + 1; continue; }
        const b = s.indexOf(end, g); if (b < 0) { p = a; break; }
        if (each(s.slice(a + tag.length + 1, g), s.slice(g + 1, b)) === false) return false; p = b + end.length;
      }
      rest = s.slice(p);
    });
    return rest;
  }
  async function openBook(blob) {
    const z = await openZip(blob), get = async n => (z[n] ? unspace(new TextDecoder().decode(await z[n].bytes())) : '');
    if (!z['xl/workbook.xml']) { const k = Object.keys(z).find(x => /^xl\/workbook\d*\.xml$/i.test(x)); if (k) z['xl/workbook.xml'] = z[k]; }
    const wb = await get('xl/workbook.xml'); if (!wb) return { z };
    const rels = {}; for (const m of (await get('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship\s([^>]*)>/g)) rels[attr(m[1], 'Id')] = attr(m[1], 'Target');
    const st = await get('xl/styles.xml'), fmts = {}; for (const m of st.matchAll(/<numFmt\s([^>]*)>/g)) fmts[attr(m[1], 'numFmtId')] = attr(m[1], 'formatCode') || '';
    const xfs = (/<cellXfs[\s\S]*?<\/cellXfs>/.exec(st) || [''])[0], look = [...xfs.matchAll(/<xf\s([^>]*)>/g)].map(m => kindOf(+attr(m[1], 'numFmtId'), fmts[attr(m[1], 'numFmtId')]));
    const sheets = []; for (const m of wb.matchAll(/<sheet\s([^>]*)>/g)) { if (/^(hidden|veryHidden)$/.test(attr(m[1], 'state') || '')) continue; let t = rels[(/(?:^|\s)\w+:id="([^"]*)"/.exec(m[1]) || [])[1]] || ''; t = t[0] === '/' ? t.slice(1) : 'xl/' + t.replace(/^\.\//, ''); if (z[t]) sheets.push({ name: attr(m[1], 'name'), part: z[t] }); }
    let shared = null; const words = async tell => { if (shared) return shared; shared = []; const p = z['xl/sharedStrings.xml'] || z[Object.keys(z).find(x => /sharedstrings\.xml$/i.test(x))]; if (p) await elements(p, 'si', (_, b) => { shared.push(textOf(b)); }, tell); return shared; };
    return { z, sheets, look, base1904: /date1904="(1|true)"/.test(wb), words, wordSize: z['xl/sharedStrings.xml'] ? z['xl/sharedStrings.xml'].size : 0 };
  }
  /* what a number format means: a date (d), a time of day (h) or a plain number */
  function kindOf(id, code) { if ((id >= 14 && id <= 17) || id === 22 || (id >= 27 && id <= 36) || (id >= 50 && id <= 58)) return 'd'; if ((id >= 18 && id <= 21) || (id >= 45 && id <= 47)) return 'h'; if (id === 9 || id === 10) return 'p'; const c = (code || '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''); return /[dy]/i.test(c) ? 'd' : /h/i.test(c) ? 'h' : /%/.test(c) ? 'p' : ''; }
  const clock = x => { const m = Math.round((x - Math.floor(x)) * 1440) % 1440; return p2(Math.floor(m / 60)) + ':' + p2(m % 60); };
  const styled = (x, k, b1904) => (k === 'd' ? (x < 1 && x >= 0 ? clock(x) : T.serialToISO(x, b1904)) : k === 'h' ? (x < 1 ? clock(x) : T.serialToISO(x, b1904)) : k === 'p' ? +(x * 100).toPrecision(12) + '%' : x);
  async function sheetRows(book, sheet, sink, tell) {
    const shared = await book.words(tell), look = book.look; let seen = 0;
    return elements(sheet.part, 'row', (at, body) => {
      const n = +(/\br="(\d+)"/.exec(at) || [])[1] || seen + 1; for (let k = seen + 1; k < n && k < seen + 50; k++) if (sink([], k - 1) === false) return false; seen = n;
      const row = []; let p = 0, col = 0;
      for (;;) {
        const a = body.indexOf('<c', p); if (a < 0) break; const nx = body.charCodeAt(a + 2); if (nx !== 32 && nx !== 62 && nx !== 47) { p = a + 2; continue; }
        const g = body.indexOf('>', a), shut = body.charCodeAt(g - 1) === 47, tag = body.slice(a + 2, shut ? g - 1 : g); let b = g, inner = ''; if (!shut) { b = body.indexOf('</c>', g); if (b < 0) b = body.length; inner = body.slice(g + 1, b); } p = b + 1;
        let k = tag.indexOf(' r="'); if (k >= 0) { let c = 0; for (k += 4; ; k++) { const x = tag.charCodeAt(k); if (x < 65 || x > 90) break; c = c * 26 + x - 64; } if (c) col = c - 1; }
        if (inner) {
          k = tag.indexOf(' t="'); const type = k < 0 ? '' : tag.slice(k + 4, tag.indexOf('"', k + 4)); const v0 = inner.indexOf('<v'), raw = v0 < 0 ? undefined : inner.slice(inner.indexOf('>', v0) + 1, inner.indexOf('</v>', v0)); let val = '';
          if (type === 's') val = shared[+raw] ?? ''; else if (type === 'inlineStr') val = textOf(inner); else if (type === 'b') val = raw === '1' ? 'Yes' : 'No'; else if (type === 'str') val = unxml(raw || ''); else if (type === 'e') val = ''; else if (type === 'd') val = (raw || '').slice(0, 10);
          else if (raw !== undefined && raw !== '') { k = tag.indexOf(' s="'); val = styled(+raw, look[k < 0 ? 0 : parseInt(tag.slice(k + 4), 10)] || '', book.base1904); }
          if (val !== '' && val !== null) { while (row.length < col) row.push(''); row[col] = val; }
        }
        col++;
      }
      return sink(row, n - 1);
    }, tell);
  }
  const areas = s => [...String(s).matchAll(/<mergeCell\s[^>]*ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g)].map(m => { const c = x => [...x].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1; return { r1: m[2] - 1, r2: m[4] - 1, c1: c(m[1]), c2: c(m[3]) }; });
  /* every filled row of every sheet, as text: for anything that wants the plain rows */
  T.readXLSX = async function (buf) {
    const b = await openBook(buf instanceof Blob ? buf : new Blob([buf])); if (!b.sheets) throw new Error('No worksheet was found in this file.');
    const out = []; for (const s of b.sheets) { const rows = []; await sheetRows(b, s, r => { if (r.length) rows.push(r.map(str)); }); if (rows.length) out.push({ name: s.name, rows }); }
    if (!out.length) throw new Error('This workbook has no filled sheets.'); return out;
  };

  /* ---------- the older .xls workbook (Excel 97 to 2003) ---------- */
  function readXLS(buf) {
    const b = new Uint8Array(buf), v = view(b), bad = () => new Error('This old Excel file could not be read. Open it in Excel and save it as .xlsx.');
    const ss = 1 << v.getUint16(30, true), per = ss / 4, sec = n => 512 + n * ss - (ss === 4096 ? 512 - 4096 : 0), fat = [], dif = []; for (let i = 0; i < 109; i++) dif.push(v.getInt32(76 + i * 4, true));
    let nx = v.getInt32(68, true); while (nx >= 0 && dif.length < 1e5) { const o = sec(nx); for (let i = 0; i < per - 1; i++) dif.push(v.getInt32(o + i * 4, true)); nx = v.getInt32(o + (per - 1) * 4, true); }
    for (const d of dif) if (d >= 0) { const o = sec(d); for (let i = 0; i < per && o + i * 4 + 4 <= b.length; i++) fat.push(v.getInt32(o + i * 4, true)); }
    const chain = s => { const L = []; while (s >= 0 && s < fat.length && L.length <= fat.length) { L.push(s); s = fat[s]; } return L; }, stream = (s, size) => { const L = chain(s), o = new Uint8Array(L.length * ss); L.forEach((q, i) => o.set(b.subarray(sec(q), Math.min(b.length, sec(q) + ss)), i * ss)); return size === undefined ? o : o.subarray(0, size); };
    const dir = stream(v.getInt32(48, true)), dv = view(dir); let root0 = null, book = null; for (let p = 0; p + 128 <= dir.length; p += 128) { const len = dv.getUint16(p + 64, true); let nm = ''; for (let i = 0; i < len - 2; i += 2) nm += String.fromCharCode(dv.getUint16(p + i, true)); const e = { nm, ty: dir[p + 66], s: dv.getInt32(p + 116, true), size: dv.getUint32(p + 120, true) }; if (e.ty === 5) root0 = e; if (/^(workbook|book)$/i.test(nm) && e.ty === 2) book = e; }
    if (!book) throw bad(); let w;
    if (book.size >= v.getUint32(56, true) || !root0) w = stream(book.s, book.size); else { const mini = stream(root0.s), mf = []; for (const q of chain(v.getInt32(60, true))) for (let i = 0; i < per; i++) mf.push(v.getInt32(sec(q) + i * 4, true)); w = new Uint8Array(Math.ceil(book.size / 64) * 64); let s = book.s, k = 0; while (s >= 0 && k < w.length) { w.set(mini.subarray(s * 64, s * 64 + 64), k); k += 64; s = mf[s]; } w = w.subarray(0, book.size); }
    const d = view(w), recs = []; for (let p = 0; p + 4 <= w.length;) { const id = d.getUint16(p, true), len = d.getUint16(p + 2, true); recs.push([id, p + 4, len]); p += 4 + len; }
    if (!recs.length || recs[0][0] !== 0x809) throw bad(); if (recs.some(r => r[0] === 0x2f)) throw new Error('This file is locked with a password. Remove the password, then bring it in again.');
    const lat = new TextDecoder('windows-1252'), uni = (o, n, wide) => { if (!wide) return lat.decode(w.subarray(o, o + n)); let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(d.getUint16(o + i * 2, true)); return s; };
    const sst = [], fm = {}, xf = [], sheets = []; let b1904 = false;
    recs.forEach(([id, o, n], q) => {
      if (id === 0x22) b1904 = d.getUint16(o, true) === 1; else if (id === 0x41e) { const l = d.getUint16(o + 2, true); fm[d.getUint16(o, true)] = uni(o + 5, l, w[o + 4] & 1); } else if (id === 0xe0) xf.push(d.getUint16(o + 2, true));
      else if (id === 0x85) { const l = w[o + 6]; if (!(w[o + 4] & 3) && w[o + 5] === 0) sheets.push({ at: d.getUint32(o, true), name: uni(o + 8, l, w[o + 7] & 1) }); }
      else if (id === 0xfc) { /* the shared words, which may run over into the records that follow */
        const parts = [[o, n]]; for (let k = q + 1; k < recs.length && recs[k][0] === 0x3c; k++) parts.push([recs[k][1], recs[k][2]]); let pi = 0, p = o + 8, end = o + n; const total = d.getUint32(o + 4, true), hop = () => { pi++; if (pi >= parts.length) return false; p = parts[pi][0]; end = p + parts[pi][1]; return true; };
        for (let k = 0; k < total; k++) { if (p >= end && !hop()) break; const l = d.getUint16(p, true); let f = w[p + 2]; p += 3; let runs = 0, ext = 0; if (f & 8) { runs = d.getUint16(p, true); p += 2; } if (f & 4) { ext = d.getUint32(p, true); p += 4; } let s = '', left = l; while (left > 0) { const wd = f & 1, can = Math.min(left, Math.floor((end - p) / (wd ? 2 : 1))); s += uni(p, can, wd); p += can * (wd ? 2 : 1); left -= can; if (left > 0) { if (!hop()) break; f = w[p++]; } } sst.push(s); let skip = runs * 4 + ext; while (skip > 0) { const can = Math.min(skip, end - p); p += can; skip -= can; if (skip > 0 && !hop()) break; } }
      }
    });
    const look = xf.map(i => kindOf(i, fm[i])), rk = x => { let n = x & 2 ? x >> 2 : (() => { const t = new DataView(new ArrayBuffer(8)); t.setInt32(4, x & ~3, true); return t.getFloat64(0, true); })(); return x & 1 ? n / 100 : n; };
    return sheets.map(s => { const rows = [], merges = [], put = (r, c, x) => { while (rows.length <= r) rows.push([]); const R = rows[r]; while (R.length < c) R.push(''); R[c] = x; }, num = (r, c, f, x) => put(r, c, styled(x, look[f] || '', b1904)); let i = recs.findIndex(r => r[1] - 4 === s.at), wait = null, deep = 0; if (i < 0) return { name: s.name, rows };
      for (i++; i < recs.length; i++) { const [id, o, n] = recs[i]; if (id === 0x809) deep++; if (id === 0x0a) { if (!deep) break; deep--; continue; } if (deep) continue; const r = n > 5 ? d.getUint16(o, true) : 0, c = n > 5 ? d.getUint16(o + 2, true) : 0, f = n > 5 ? d.getUint16(o + 4, true) : 0;
        if (id === 0xfd) put(r, c, sst[d.getUint32(o + 6, true)] ?? ''); else if (id === 0x203) num(r, c, f, d.getFloat64(o + 6, true)); else if (id === 0x27e) num(r, c, f, rk(d.getInt32(o + 6, true))); else if (id === 0xbd) for (let k = 0; k < (n - 6) / 6; k++) num(r, c + k, d.getUint16(o + 4 + k * 6, true), rk(d.getInt32(o + 6 + k * 6, true)));
        else if (id === 0x06) { if (d.getUint16(o + 12, true) !== 0xffff) num(r, c, f, d.getFloat64(o + 6, true)); else if (w[o + 6] === 0) wait = [r, c]; else if (w[o + 6] === 1) put(r, c, w[o + 8] ? 'Yes' : 'No'); } else if (id === 0x207 && wait) { put(wait[0], wait[1], uni(o + 3, d.getUint16(o, true), w[o + 2] & 1)); wait = null; }
        else if (id === 0x204) put(r, c, uni(o + 9, d.getUint16(o + 6, true), w[o + 8] & 1)); else if (id === 0x205 && !w[o + 7]) put(r, c, w[o + 6] ? 'Yes' : 'No'); else if (id === 0xe5) for (let k = 0; k < d.getUint16(o, true); k++) { const q = o + 2 + k * 8; merges.push({ r1: d.getUint16(q, true), r2: d.getUint16(q + 2, true), c1: d.getUint16(q + 4, true), c2: d.getUint16(q + 6, true) }); } }
      return { name: s.name, rows, merges }; }).filter(s => s.rows.some(got));
  }
  T.readXLS = readXLS;

  /* ---------- web pages saved as .xls, Excel 2003 XML, LibreOffice and JSON ---------- */
  function readHTML(s) {
    const out = [], strip = c => unxml(c.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
    if (/<Workbook\b/.test(s)) { s = s.replace(/<(\/?)ss:/g, '<$1'); for (const w of s.matchAll(/<Worksheet\b([^>]*)>([\s\S]*?)<\/Worksheet>/g)) { const rows = []; for (const r of w[2].matchAll(/<Row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/Row>)/g)) { const ix = attr(r[1], 'ss:Index'); if (ix) while (rows.length < ix - 1 && rows.length < 1e5) rows.push([]); const row = []; for (const c of (r[2] || '').matchAll(/<Cell\b([^>]*?)(?:\/>|>([\s\S]*?)<\/Cell>)/g)) { const k = attr(c[1], 'ss:Index'); if (k) while (row.length < k - 1) row.push(''); const d = /<Data\b([^>]*)>([\s\S]*?)<\/Data>/.exec(c[2] || ''); let x = d ? strip(d[2]) : ''; if (d && /DateTime/.test(d[1])) x = x.slice(0, 10); row.push(x); const m = attr(c[1], 'ss:MergeAcross'); for (let q = 0; q < (m || 0); q++) row.push(''); } rows.push(row); } if (rows.some(got)) out.push({ name: attr(w[1], 'ss:Name') || 'Sheet', rows }); } return out; }
    for (const t of s.matchAll(/<table\b[\s\S]*?<\/table>/gi)) { const rows = [], hold = [], merges = []; for (const r of t[0].matchAll(/<tr\b[^>]*>([\s\S]*?)(?=<tr\b|<\/tr>|<\/table>)/gi)) { const row = [], R = rows.length; let c = 0; for (const m of r[1].matchAll(/<t([dh])\b([^>]*)>([\s\S]*?)(?=<t[dh]\b|<\/t[dh]>|$)/gi)) { while (hold[c] > R) row[c++] = ''; const span = k => Math.min(200, +((new RegExp(k + '\\s*=\\s*["\']?(\\d+)', 'i').exec(m[2]) || [])[1]) || 1), cs = span('colspan'), rs = span('rowspan'); row[c] = strip(m[3]); if (cs > 1 || rs > 1) merges.push({ r1: R, r2: R + rs - 1, c1: c, c2: c + cs - 1 }); for (let q = 0; q < cs; q++) { if (q) row[c + q] = ''; if (rs > 1) hold[c + q] = R + rs; } c += cs; } for (let q = 0; q < row.length; q++) row[q] ??= ''; rows.push(row); } if (rows.filter(got).length > 1 && Math.max(...rows.slice(0, 200).map(r => r.length)) > 1) out.push({ name: '', rows, merges }); }
    return out.length > 1 ? out.sort((a, b) => b.rows.length - a.rows.length).filter((x, i) => i === 0 || x.rows.length > 3) : out;
  }
  function readODS(s) { const out = []; for (const t of s.matchAll(/<table:table\s([^>]*)>([\s\S]*?)<\/table:table>/g)) { const rows = [], merges = []; for (const r of t[2].matchAll(/<table:table-row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:table-row>)/g)) { const row = []; for (const c of (r[2] || '').matchAll(/<table:(?:covered-)?table-cell\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:(?:covered-)?table-cell>)/g)) { const ty = attr(c[1], 'office:value-type'), rep = +attr(c[1], 'table:number-columns-repeated') || 1, x = ty === 'date' ? (attr(c[1], 'office:date-value') || '').slice(0, 10) : ty === 'float' || ty === 'currency' || ty === 'percentage' ? +attr(c[1], 'office:value') : [...(c[2] || '').matchAll(/<text:p[^>]*>([\s\S]*?)<\/text:p>/g)].map(m => unxml(m[1].replace(/<[^>]+>/g, ''))).join(' '); const rs = +attr(c[1], 'table:number-rows-spanned') || 1, cs = +attr(c[1], 'table:number-columns-spanned') || 1; if (rs > 1 || cs > 1) merges.push({ r1: rows.length, r2: rows.length + rs - 1, c1: row.length, c2: row.length + cs - 1 }); for (let q = 0; q < (x === '' ? Math.min(rep, 200) : rep); q++) row.push(x); } while (row.length && !plain(row[row.length - 1])) row.pop(); const rr = +attr(r[1], 'table:number-rows-repeated') || 1; for (let q = 0; q < (row.length ? rr : Math.min(rr, 3)); q++) rows.push(row.slice()); } if (rows.some(got)) out.push({ name: attr(t[1], 'table:name'), rows, merges }); } return out; }
  /* a list of records becomes a table; what sits inside a record gets a joined name, like customer.name */
  function flat(o, pre, out, deep) { for (const k of Object.keys(o)) { const x = o[k], n = pre ? pre + ' ' + k : k; if (x && typeof x === 'object' && !Array.isArray(x) && deep < 4) flat(x, n, out, deep + 1); else out[n] = x === null || x === undefined ? '' : Array.isArray(x) ? x.map(y => (y && typeof y === 'object' ? JSON.stringify(y) : y)).join('; ') : typeof x === 'boolean' ? (x ? 'Yes' : 'No') : x; } return out; }
  function records(list) { const at = new Map(), rows = []; for (const o of list) { const f = flat(o && typeof o === 'object' && !Array.isArray(o) ? o : { value: o }, '', {}, 0), r = []; for (const k in f) { let i = at.get(k); if (i === undefined) at.set(k, i = at.size); r[i] = f[k]; } rows.push(r); } const h = [...at.keys()].map(k => k.replace(/_/g, ' ')); return [h].concat(rows.map(r => Array.from({ length: h.length }, (_, i) => r[i] ?? ''))); }
  function fromJSON(x) { if (x && Array.isArray(x.headers) && Array.isArray(x.rows)) return [x.headers.map(h => h.column || h.name || str(h))].concat(x.rows); if (Array.isArray(x)) return x.every(r => Array.isArray(r)) ? x : records(x); let best = null; const walk = (o, d) => { if (!o || typeof o !== 'object' || d > 4) return; for (const k of Object.keys(o)) { const y = o[k]; if (Array.isArray(y) && y.length && y[0] && typeof y[0] === 'object') { if (!best || y.length > best.length) best = y; } else walk(y, d + 1); } }; walk(x, 0); return best ? records(best) : records([x]); }
  T.fromJSON = fromJSON;

  /* ---------- opening any file. Long ones are read a piece at a time, so size is limited by the table, not by the file ---------- */
  const HEAD_ROWS = 5000;
  /* open(sink, tell) goes through the source once, and can be asked to do it again */
  async function gather(name, open, opt) {
    let buf = [], m = null, merges = null; const start = () => { const lay = layout(buf.slice(0, 400), opt); let w = lay.names.length; for (const r of buf) { let k = r.length; while (k > w && !plain(r[k - 1])) k--; if (k > w) w = k; } m = new Maker(name, lay, buf.slice(lay.low + 1), w, opt); for (let i = lay.low + 1; i < buf.length; i++) m.push(buf[i]); buf = null; };
    const end = await open(r => { if (m) m.push(r); else { buf.push(r); if (buf.length > HEAD_ROWS && buf.some(got)) start(); } }, opt.tell);
    if (!m) { if (end && end.merges) merges = end.merges; return buf.some(got) ? T.tablesIn(name, buf, { ...opt, merges }) : []; }
    const skip = m.lay.low + 1;
    for (let go = 0; go < 2; go++) { const keep = m.fill, n = m.n, w = m.wrong(); if (!w.size) break; const kept = { again: m.again, over: m.over, tail: m.tail }; m.open(n, w); let i = 0; await open(r => { if (i++ >= skip) m.push(r); }, opt.tell); w.forEach(j => (keep[j] = m.fill[j])); m.fill = keep; Object.assign(m, kept); }
    return [m.done()];
  }
  T.gather = gather;
  const inside = /\.(xlsx|xlsm|xls|csv|tsv|txt|json|jsonl|ods)$/i;
  T.load = async function (file, opt) {
    opt = opt || {}; const name = file.name || 'file', base = name.replace(/^.*\//, '').replace(/\.(gz|zip)$/i, '').replace(/\.[^.]+$/, ''), size = file.size, b = await bytesOf(file, 0, 8), is = (...x) => x.every((y, i) => b[i] === y);
    if (!size) throw new Error('"' + name + '" is empty.');
    let done = 0; const told = total => n => { done += n; if (opt.tell) opt.tell(Math.min(0.99, done / total)); };
    const pack = (list, sheet) => list.map(t => ({ name: t.name, sheet, table: t })), many = (list, multi) => list.flatMap(s => pack(T.tablesIn(multi ? s.name || base : base, s.rows, { ...opt, merges: s.merges }), s.name));
    if (is(0x1f, 0x8b)) { const u = await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).blob(); return T.load(Object.assign(u, { name: name.replace(/\.gz$/i, '') }), opt); }
    if (is(0xd0, 0xcf, 0x11, 0xe0)) { const s = readXLS(await file.arrayBuffer()); if (!s.length) throw new Error('This workbook has no filled sheets.'); return many(s, s.length > 1); }
    if (is(0x25, 0x50, 0x44, 0x46)) throw new Error('"' + name + '" is a PDF. Choose it from Import data, where bank statements in PDF are read.');
    if (is(0x50, 0x4b)) {
      const book = await openBook(file);
      if (book.sheets) {
        if (!book.sheets.length) throw new Error('This workbook has no filled sheets.');
        const total = book.wordSize + book.sheets.reduce((a, s) => a + s.part.size, 0), out = []; let got1 = 0;
        for (const s of book.sheets) { const list = await gather(book.sheets.length > 1 ? s.name : base, async (sink, tell) => { const rest = await sheetRows(book, s, sink, tell); return { merges: areas(rest) }; }, { ...opt, tell: told(total * 1.05) }); list.forEach(t => { if (list.length === 1) { t.name = book.sheets.length > 1 ? s.name : base; } out.push({ name: t.name, sheet: s.name, table: t }); got1++; }); }
        if (!got1) throw new Error('"' + name + '" has no table with headings and rows.'); if (book.sheets.length > 1 && out.length === 1) out[0].name = base; return out;
      }
      if (book.z['content.xml']) { const s = readODS(new TextDecoder().decode(await book.z['content.xml'].bytes())); return many(s, s.length > 1); }
      if (Object.keys(book.z).some(k => /\.bin$/i.test(k) && /^xl\//.test(k))) throw new Error('"' + name + '" is a binary .xlsb workbook. Save it as .xlsx first.');
      const L = Object.keys(book.z).filter(k => inside.test(k) && !/(^|\/)(__MACOSX|\.)/.test(k)); if (!L.length) throw new Error('"' + name + '" does not hold an Excel, CSV or JSON file.');
      const out = []; for (const k of L.slice(0, 60)) { const p = Object.assign(await new Response(await book.z[k].stream()).blob(), { name: k.replace(/^.*\//, '') }); out.push(...(await T.load(p, opt))); } return out;
    }
    /* words of some kind: work out how the letters were written */
    const head = await bytesOf(file, 0, 1 << 20); let enc = 'utf-8'; if (is(0xff, 0xfe)) enc = 'utf-16le'; else if (is(0xfe, 0xff)) enc = 'utf-16be'; else if (head.length > 3 && head[1] === 0 && head[3] === 0) enc = 'utf-16le'; else { let cut = head.length; if (size > cut) while (cut > 0 && (head[cut - 1] & 0xc0) === 0x80) cut--; if (size > head.length) cut = Math.max(0, cut - 1); try { new TextDecoder('utf-8', { fatal: true }).decode(head.subarray(0, cut)); } catch (_) { enc = 'windows-1252'; } }
    const look = new TextDecoder(enc).decode(head.subarray(0, 4096)).replace(/^\uFEFF/, '').trimStart(), whole = async () => new TextDecoder(enc).decode(await file.arrayBuffer()).replace(/^\uFEFF/, '');
    if (/^<(?!\d)/.test(look) && /<(!doctype|html|table|meta|head|div|\?xml|\w*:?workbook)/i.test(look)) { const s = readHTML(await whole()); if (!s.length) throw new Error('No table was found in "' + name + '".'); return many(s, s.length > 1); }
    if (/^[[{]/.test(look) && !/^\[[^"{[\d]/.test(look)) {
      if (/^\{[^\n]*\}\s*\n\s*\{/.test(look) || /\.(jsonl|ndjson)$/i.test(name)) { const L = []; let rest = ''; await pieces(file.stream(), new TextDecoder(enc), (s, n) => { told(size)(n); const x = (rest + s).split('\n'); rest = x.pop(); for (const l of x) if (l.trim()) L.push(JSON.parse(l)); }); if (rest.trim()) L.push(JSON.parse(rest)); return pack([T.makeTable(base, records(L), { ...opt, header: 0 })]); }
      let x; try { x = JSON.parse(await whole()); } catch (_) { x = undefined; } if (x !== undefined) { const r = fromJSON(x); if (r.length < 2) throw new Error('"' + name + '" has no list of records in it.'); return pack([T.makeTable(base, r, { ...opt, header: 0 })]); }
    }
    const list = await gather(base, async (sink, tell) => { const c = new CSV(sink); await pieces(file.stream(), new TextDecoder(enc), (s, n) => { tell(n); c.feed(s, false); }); c.feed('', true); }, { ...opt, tell: told(size * 1.02) });
    if (!list.length || !list.some(t => t.n)) throw new Error('"' + name + '" has headings but no rows.');
    return pack(list);
  };
  /* ---------- the same reading, away from the page, so the screen never freezes ---------- */
  const me = typeof document !== 'undefined' && document.currentScript, mine = me ? (me.src ? { src: me.src } : { text: me.textContent }) : null; let man = null, jobN = 0; const jobs = new Map();
  function worker() {
    if (man || !mine || typeof Worker === 'undefined') return man;
    try { man = new Worker(mine.src || URL.createObjectURL(new Blob([mine.text], { type: 'text/javascript' }))); } catch (_) { return (man = null); }
    man.onmessage = ({ data: d }) => { const j = jobs.get(d.id); if (!j) return; if (d.part !== undefined) return j.tell && j.tell(d.part); jobs.delete(d.id); d.error ? j.no(new Error(d.error)) : j.ok(d.out.map(x => ({ ...x, table: T.unpack(x.table) }))); };
    man.onerror = () => { const L = [...jobs.values()]; jobs.clear(); man = false; L.forEach(j => j.again()); }; return man;
  }
  T.readFile = (file, opt) => { opt = opt || {}; const here = () => T.load(file, opt), w = worker(); if (!w) return here(); return new Promise((ok, no) => { const id = ++jobN; jobs.set(id, { ok, no, tell: opt.tell, again: () => here().then(ok, no) }); w.postMessage({ id, file, name: file.name, types: opt.types }); }); };
  if (typeof document === 'undefined' && typeof WorkerGlobalScope !== 'undefined' && root instanceof WorkerGlobalScope && !root.InsightEngine) root.addEventListener('message', async ({ data: d }) => {
    let last = 0; const tell = x => { if (x - last > 0.01) { last = x; root.postMessage({ id: d.id, part: x }); } };
    try { const f = d.file.name ? d.file : Object.assign(d.file, { name: d.name }), out = (await T.load(f, { types: d.types, tell })).map(x => ({ ...x, table: T.pack(x.table) })), move = new Set(); out.forEach(x => x.table.data.forEach(c => move.add((c.c || c.v).buffer))); root.postMessage({ id: d.id, out }, [...move]); }
    catch (x) { root.postMessage({ id: d.id, error: /memory|allocation|Invalid (typed )?array length/i.test(x.message) ? 'This device does not have enough free memory for "' + d.name + '". Close other apps, or split the file.' : x.message }); }
  });

  /* ---------- understanding values ---------- */
  /* plain figures are by far the most common, so they are read digit by digit */
  function quick(s) {
    let i = 0, n = s.length, neg = false, m = 0, dg = 0, dot = -1;
    if (!n || n > 17) return NaN;
    if (s.charCodeAt(0) === 45) { neg = true; i = 1; }
    for (; i < n; i++) { const c = s.charCodeAt(i); if (c >= 48 && c <= 57) { m = m * 10 + c - 48; dg++; } else if (c === 46 && dot < 0) dot = i; else return NaN; }
    if (!dg || dg > 15) return NaN;
    if (dot >= 0) m /= 10 ** (n - dot - 1);
    return neg ? -m : m;
  }
  const TIMES = { k: 1e3, m: 1e6, mn: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9, thousand: 1e3 };
  T.toNumber = function (v, order) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    let s = String(v ?? '').trim();
    if (!s) return null;
    if (order !== 'eu') { const q = quick(s); if (q === q) return q; }
    if (!/\d/.test(s) || s.length > 60) return null;
    let neg = false;
    s = s.replace(/[\u2212\u2013]/g, '-').replace(/[\u00a0\u202f\u2009]/g, ' ');
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1).trim(); }
    if (/(\s|\d)(dr)$/i.test(s)) { neg = true; }
    s = s.replace(/\s*(cr|dr)$/i, '').replace(/^([-+]?)\s*(₦|NGN|N(?=\s?\d)|#(?=\s?\d)|\$|USD|£|GBP|€|EUR|GH₵|₵|KES|KSh|R(?=\s?\d))\s*/i, '$1').replace(/\s*(₦|NGN|naira|USD|GBP|EUR|€)$/i, '');
    if (/^\d[\d,.]*-$/.test(s)) { neg = true; s = s.slice(0, -1); } /* 1,200.00- as some ledgers print it */
    const pct = /%$/.test(s); let by = 1;
    s = s.replace(/%$/, '').trim();
    const big = /^([-+]?[\d.,]+)\s?(k|mn?|bn?|thousand|million|billion)$/i.exec(s);
    if (big) { s = big[1]; by = TIMES[big[2].toLowerCase()]; }
    if (order === 'eu') { if (/^[-+]?(\d{1,3}([. ]\d{3})+|\d+)(,\d+)?$/.test(s)) s = s.replace(/[. ]/g, '').replace(',', '.'); }
    else if (/^[-+]?\d{1,3}(,\d{2,3})*,\d{3}(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
    else if (/^[-+]?\d{1,3}( \d{3})+(\.\d+)?$/.test(s)) s = s.replace(/ /g, '');
    if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
    let n = Number(s) * by;
    if (by > 1) n = Math.round(n * 1e4) / 1e4;
    if (pct) n /= 100;
    return neg ? -Math.abs(n) : n;
  };
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const LONG = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  function dayIs(y, m, d) {
    if (y < 100) y += y < 70 ? 2000 : 1900;
    if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1 || d > LONG[m - 1]) return NODAY;
    const t = Date.UTC(y, m - 1, d) / DAY;
    return m === 2 && d === 29 && civil(t)[1] !== 2 ? NODAY : t;
  }
  const iso = (y, m, d) => isoOf(dayIs(y, m, d));
  /* order is 'dmy' (Nigeria) or 'mdy'; 'serial' is a date that Excel wrote as a plain number */
  function toDay(v, order) {
    const s = String(v ?? '').trim(), c = s.charCodeAt(0);
    if (s.length < 5 || s.length > 40) return NODAY;
    let m;
    if (c >= 48 && c <= 57) {
      if (order === 'serial') { const n = Number(s); return n > 10000 && n < 80000 ? Math.floor(n) - 25569 : toDay(v, 'dmy'); }
      if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(s))) return dayIs(+m[1], +m[2], +m[3]);
      if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?:[T ,].*)?$/.exec(s))) return order === 'mdy' ? dayIs(+m[3], +m[1], +m[2]) : dayIs(+m[3], +m[2], +m[1]);
      if ((m = /^(\d{1,2})(?:st|nd|rd|th)?[-\s/.,]+([a-z]{3})[a-z]*[-\s,/.]+(\d{4}|\d{2})(?:[ ,T].*)?$/i.exec(s)) && MON[m[2].toLowerCase()]) return dayIs(+m[3], MON[m[2].toLowerCase()], +m[1]);
      if (order === 'ymd8' && (m = /^((?:19|20)\d\d)(\d\d)(\d\d)$/.exec(s))) return dayIs(+m[1], +m[2], +m[3]);
      return NODAY;
    }
    if ((m = /^(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+)(.+)$/i.exec(s))) return toDay(m[1], order);
    if ((m = /^([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?:[ ,T].*)?$/i.exec(s)) && MON[m[1].toLowerCase()]) return dayIs(+m[3], MON[m[1].toLowerCase()], +m[2]);
    if ((m = /^([a-z]{3})[a-z]*[-\s,']+(\d{4})$/i.exec(s)) && MON[m[1].toLowerCase()]) return dayIs(+m[2], MON[m[1].toLowerCase()], 1);
    return NODAY;
  }
  T.toDate = (v, order) => isoOf(toDay(v, order));
  const NOTHING = /^(n\/?a|null|nil|none|nan|-|--|—|#n\/a|#value!|#ref!|#div\/0!|#num!|#name\?|#null!)$/i;
  const nothing = s => { const n = s.length; return n < 8 && NOTHING.test(s); };
  const EU = /^[-+]?(?:\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+,\d{1,2}|\d{1,3}(?:\.\d{3})+)$/, CODE = /\b(phone|account|acct|bvn|nin|tin|rc|code|id|no|number|ref|reference|invoice|gsm|mobile|postcode|zip)\b\.?$/i, WHEN = /\b(date|day|time|dob|birth|timestamp|when)\b/i;
  T.guessType = function (list, name) {
    let v = list;
    if (v.length > 20000) { const st = v.length / 20000; v = Array.from({ length: 20000 }, (_, i) => list[Math.floor(i * st)]); }
    v = v.filter(x => !isBlank(x)).map(x => String(x).trim()).filter(x => x !== '' && !nothing(x));
    const nm = String(name || '').replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2');
    if (!v.length) return { type: 'text', empty: true };
    let dmy = 0, mdy = 0;
    for (const x of v) { if (toDay(x, 'dmy') !== NODAY) dmy++; if (toDay(x, 'mdy') !== NODAY) mdy++; }
    if (Math.max(dmy, mdy) / v.length >= 0.9) {
      const order = mdy > dmy ? 'mdy' : 'dmy';
      const slash = v.some(x => /^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}/.test(x));
      return { type: 'date', order, unsure: slash && dmy === mdy };
    }
    if (WHEN.test(nm)) {
      const share = f => v.filter(f).length / v.length;
      if (share(x => /^\d{5}(\.\d+)?$/.test(x) && +x > 20000 && +x < 60000) >= 0.9) return { type: 'date', order: 'serial' };
      if (share(x => /^(19|20)\d{6}$/.test(x) && toDay(x, 'ymd8') !== NODAY) >= 0.9) return { type: 'date', order: 'ymd8' };
    }
    let num = 0, zero = false, long = 0, eu = 0, us = 0;
    for (const x of v) { if (T.toNumber(x) !== null) num++; if (x.length > 1 && x.charCodeAt(0) === 48 && /^0\d+$/.test(x)) zero = true; if (/^\d{10,}$/.test(x)) long++; const b = x.replace(/[₦€$£\s]/g, ''); if (EU.test(b)) eu++; if (/\.\d{1,2}$|\.\d{4,}$|,\d{3}(\.|$)/.test(b)) us++; }
    const code = zero || CODE.test(nm) || long / v.length > 0.5;
    if (eu / v.length > 0.3 && !us && v.some(x => /,\d{1,2}\s*€?$/.test(x)) && v.filter(x => T.toNumber(x, 'eu') !== null).length / v.length >= 0.9) return { type: 'number', order: 'eu' };
    if (num / v.length >= 0.9) return code ? { type: 'text', code: true } : v.filter(x => x.endsWith('%')).length / v.length >= 0.6 ? { type: 'number', pct: true } : { type: 'number' };
    return { type: 'text' };
  };
  T.convert = function (v, type, order) {
    if (isBlank(v)) return null;
    if (typeof v === 'string') { if (v.indexOf('\u00a0') >= 0) v = v.replace(/\u00a0/g, ' '); const s = v.trim(); if (s === '' || nothing(s)) return null; }
    if (type === 'number') return T.toNumber(v, order);
    if (type === 'date') return T.toDate(v, order);
    return String(v);
  };

  /* ---------- filling columns as rows arrive ---------- */
  const grow = (a, n) => { const b = new a.constructor(Math.max(n, a.length * 2)); b.set(a); return b; };
  class Fill {
    constructor(type, order, room) { this.type = type; this.order = order; this.n = 0; this.lost = 0; this.full = 0; this.zero = 0; this.miss = []; this.w = type === 'text' ? new Words() : null; this.v = type === 'number' ? new Float64Array(room) : new Int32Array(room); this.memo = type === 'date' ? new Map() : null; }
    push(raw) {
      if (this.n === this.v.length) this.v = grow(this.v, 1024);
      const i = this.n++, ty = this.type;
      if (raw === undefined || raw === null || raw === '') { this.v[i] = ty === 'number' ? NaN : ty === 'date' ? NODAY : -1; return; }
      if (ty === 'number') {
        if (typeof raw === 'number') { this.v[i] = raw; this.full++; return; }
        if (this.order !== 'eu') { const q = quick(raw); if (q === q) { this.v[i] = q; this.full++; if (raw.length > 1 && raw.charCodeAt(0) === 48 && raw.charCodeAt(1) !== 46) this.zero++; return; } }
        const x = T.convert(raw, 'number', this.order); this.v[i] = x === null ? NaN : x; if (x !== null) { this.full++; return; }
      } else if (ty === 'date') {
        let d = this.memo.get(raw); if (d === undefined) { const s = String(raw).replace(/\u00a0/g, ' ').trim(); d = s === '' || nothing(s) ? NODAY : toDay(s, this.order); if (this.memo.size < 1e5) this.memo.set(raw, d); }
        this.v[i] = d; if (d !== NODAY) { this.full++; return; }
      } else {
        if (typeof raw !== 'string') raw = String(raw);
        if (raw.length > 7 ? raw.charCodeAt(0) > 32 && raw.indexOf('\u00a0') < 0 : false) { this.v[i] = this.w.add(raw); this.full++; return; }
        const x = T.convert(raw, 'text'); this.v[i] = x === null ? -1 : this.w.add(x); if (x !== null) this.full++; return;
      }
      const s = String(raw).trim(); if (s && !nothing(s)) { this.lost++; if (this.miss.length < 2000) this.miss.push(s); }
    }
    /* the first rows only hint at what a column holds; the whole of it decides */
    wrong() {
      const all = this.full + this.lost; if (!all) return null;
      if (this.type === 'number' && (this.zero || this.lost / all > 0.1)) return { type: 'text', code: this.zero > 0 };
      if (this.type === 'date' && this.lost / all > 0.02) { const o = this.order === 'mdy' ? 'dmy' : 'mdy'; if (['dmy', 'mdy'].includes(this.order) && this.miss.filter(x => toDay(x, o) !== NODAY).length / this.miss.length > 0.8) return { type: 'date', order: o }; if (this.lost / all > 0.1) return { type: 'text' }; }
      return null;
    }
    done() { const v = this.n === this.v.length ? this.v : this.v.slice(0, this.n); return this.type === 'number' ? NUM(v) : this.type === 'date' ? DATE(v) : TXT(v, this.w.d); }
  }
  /* a column kept as words is read again as numbers or dates */
  function retype(c, n, type, order) {
    const f = new Fill(type, order, n || 1);
    if (c.k === 't') { /* each different word is read once */
      const g = new Fill(type, order, c.d.length || 1); c.d.forEach(x => g.push(x)); const m = g.done(); let bad = 0; const u = uses(c); c.d.forEach((x, i) => { if (u[i] && at(m, i) === null) bad += u[i]; });
      if (type === 'text') return { col: c, bad: 0 };
      const v = new m.v.constructor(n); for (let i = 0; i < n; i++) v[i] = c.c[i] < 0 ? (type === 'number' ? NaN : NODAY) : m.v[c.c[i]];
      return { col: { k: m.k, v }, bad };
    }
    let bad = 0; for (let i = 0; i < n; i++) { const x = at(c, i); f.push(x); if (x !== null && (type === 'number' ? f.v[i] !== f.v[i] : type === 'date' ? f.v[i] === NODAY : f.v[i] < 0)) bad++; }
    return { col: f.done(), bad };
  }

  /* ---------- describing ---------- */
  T.col = (t, n) => { const i = t.cols.findIndex(c => c.name === n); if (i < 0) throw new Error('There is no column called "' + n + '".'); return i; };
  T.profile = t => { t = tab(t); return known(t, 'profile', () => t.cols.map((c, i) => {
    const q = t.data[i], v = filled(q), p = { name: c.name, type: c.type, filled: v, blank: t.n - v, distinct: kinds(q) };
    if (!v) return p;
    if (q.k === 'n') {
      const e = ends(q), s = inOrder(q); let neg = 0; while (neg < v && s[neg] < 0) neg++;
      p.total = T.sum(values(q)); p.mean = p.total / v; p.median = pickQ(s, 0.5); p.min = e[0]; p.max = e[1]; p.negative = neg;
    } else if (q.k === 'd') { const e = ends(q); p.min = isoOf(e[0]); p.max = isoOf(e[1]); }
    else { const u = uses(q), top = []; for (let k = 0; k < u.length; k++) if (u[k] && (top.length < 5 || u[k] > top[4][1])) { top.push([q.d[k], u[k]]); top.sort((a, b) => b[1] - a[1]); if (top.length > 5) top.pop(); } p.top = top; }
    return p;
  })); };
  const loose = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const neat = s => String(s).replace(/\s+/g, ' ').trim();
  /* rows that hold the same in the chosen columns: for each row, the number of the first row like it */
  function alike(t, cs) {
    const n = t.n, h = new Int32Array(n).fill(17), D = cs.map(i => t.data[i]);
    for (const c of D) {
      if (c.k === 'n') { const b = new Int32Array(2), f = new Float64Array(b.buffer); for (let i = 0; i < n; i++) { const x = c.v[i]; f[0] = x === x ? x + 0 : 0.1234; h[i] = Math.imul(Math.imul(h[i] ^ b[0], 0x5bd1e995) ^ b[1] ^ (h[i] >>> 13), 0x1b873593); } }
      else { const v = c.k === 't' ? c.c : c.v; for (let i = 0; i < n; i++) h[i] = Math.imul(h[i] ^ v[i] ^ (h[i] >>> 15), 0x5bd1e995); }
    }
    const V = D.map(c => (c.k === 't' ? c.c : c.v)), same = (a, b) => { for (const v of V) { const x = v[a], y = v[b]; if (x !== y && (x === x || y === y)) return false; } return true; };
    let size = 16; while (size < n * 2) size *= 2; const at = new Int32Array(size).fill(-1), first = new Int32Array(n), m = size - 1;
    for (let i = 0; i < n; i++) { let k = h[i]; k = (k ^ k >>> 16) & m; while (at[k] >= 0 && !same(at[k], i)) k = (k + 1) & m; if (at[k] < 0) at[k] = i; first[i] = at[k]; }
    return first;
  }
  /* one letter wrong, missing, extra or swapped */
  function slip(a, b) {
    if (Math.abs(a.length - b.length) > 1 || a === b) return false; if (a.length > b.length) [a, b] = [b, a];
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    if (a.length < b.length) return a.slice(i) === b.slice(i + 1);
    return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }
  const MONTH = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?[\s\-']*(\d{2}|\d{4})?$/i, ACROSS = s => MONTH.test(s) || /^(19|20)\d\d$/.test(s) || /^(q[1-4]|week|wk|day|month)[\s\-]*\d*[\s\-]*((19|20)?\d\d)?$/i.test(s) || /^(19|20)\d\d[\s\-/]*q[1-4]$/i.test(s) || toDay(s, 'dmy') !== NODAY;
  /* "Jan", "Feb", "Mar", or "Sales Jan", "Sales Feb", "Sales Mar": the same figure at different times, written across the page */
  T.across = t => {
    const c = t.cols.filter(c => c.type === 'number'), a = c.filter(c => ACROSS(c.name.trim())).map(c => c.name); if (a.length >= 3) return a;
    const by = new Map(); for (const x of c) { const w = x.name.trim().split(/[\s_]+/); if (w.length < 2) continue; for (const [time, rest] of [[w[w.length - 1], w.slice(0, -1)], [w[0], w.slice(1)]]) if (MONTH.test(time) || /^(19|20)\d\d$/.test(time)) { const k = rest.join(' ').toLowerCase().replace(/\d+/g, '#'); by.set(k, (by.get(k) || []).concat(x.name)); break; } }
    return [...by.values()].filter(l => l.length >= 3).sort((x, y) => y.length - x.length)[0] || [];
  };
  /* the grouping worth showing first: the one whose groups differ the most, not the one that comes first */
  T.mainGroup = (t, value) => { t = tab(t); return known(t, 'group ' + value, () => { let best, top = -1; for (const by of T.groupers(t, 40).slice(0, 8)) { let v; try { v = T.summary(t, { by, value: value || undefined, how: value ? T.howFor(value) : 'count' }); } catch (_) { continue; } const x = v.series[0].values.filter((n, i) => n !== null && v.keys[i] !== '(blank)'), m = x.reduce((a, b) => a + b, 0) / x.length; if (x.length < 2 || !m) continue; const sd = Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / x.length) / Math.abs(m), w = Math.min(sd, 1.5) * (x.length > 12 ? .75 : 1) + .02; if (w > top) { top = w; best = by; } } return best; }); };
  /* the columns of words that divide a table into groups worth comparing, the best first: a few groups, and most rows filled */
  T.groupers = (t, most) => { t = tab(t); return t.cols.map((c, j) => ({ n: c.name, t: c.type, k: c.type === 'text' ? T.kinds(t, c.name) : 0, f: filled(t.data[j]) / (t.n || 1) })).filter(c => c.t === 'text' && c.k > 1 && c.k <= (most || 25) && c.f >= .6 && c.k < t.n).sort((a, b) => Math.abs(a.k - 8) - Math.abs(b.k - 8)).map(c => c.n); };
  const some = (n, w) => n.toLocaleString('en-GB') + ' ' + w + (n === 1 ? '' : 's');
  T.issues = t => { t = tab(t); return known(t, 'issues', () => {
    const out = [], n = t.n;
    if (!n) return out;
    const first = alike(t, t.cols.map((_, i) => i)); let dup = 0; for (let i = 0; i < n; i++) if (first[i] !== i) dup++;
    if (dup) out.push({ level: 'fix', text: some(dup, 'repeated row'), why: 'Rows that match in every column inflate your totals.', step: { do: 'dedupe', keys: [], keep: 'first' }, action: 'Remove repeats' });
    const wide = T.across(t);
    if (wide.length) out.push({ level: 'check', text: some(wide.length, 'column') + ' hold the same figure for different times', why: '"' + wide[0] + '" to "' + wide[wide.length - 1] + '" are easier to add up, chart and forecast as one column of times and one of figures.', step: { do: 'unpivot', cols: wide, name: 'Period', value: 'Amount' }, action: 'Turn into rows' });
    t.cols.forEach((c, i) => {
      const q = t.data[i], blank = n - filled(q);
      if (blank && blank < n) out.push({ level: blank / n > 0.2 ? 'fix' : 'check', text: '"' + c.name + '" has ' + some(blank, 'blank'), why: 'Averages leave blanks out. Decide if a blank means nothing, or not recorded.', col: c.name });
      if (q.k === 't') {
        const u = uses(q); let spaces = 0; const forms = new Map();
        for (let k = 0; k < u.length; k++) if (u[k]) { const x = q.d[k], y = neat(x); if (x !== y) spaces += u[k]; const f = loose(x); if (!f) continue; const m = forms.get(f); if (m) m.push(k); else forms.set(f, [k]); }
        if (spaces) out.push({ level: 'fix', text: '"' + c.name + '" has extra spaces in ' + some(spaces, 'row'), why: 'Hidden spaces split one name into two groups.', step: { do: 'trim', col: c.name }, action: 'Tidy spaces' });
        const map = {}; let k0 = 0;
        for (const m of forms.values()) if (m.length > 1 && new Set(m.map(k => neat(q.d[k]))).size > 1) { const best = neat(q.d[m.slice().sort((a, b) => u[b] - u[a])[0]]); for (const k of m) if (q.d[k] !== best) { map[q.d[k]] = best; k0++; } }
        if (k0) { const k = Object.keys(map)[0]; out.push({ level: 'fix', text: '"' + c.name + '" spells the same thing in different ways', why: 'For example "' + k + '" and "' + map[k] + '".', step: { do: 'map', col: c.name, map }, action: 'Use one spelling' }); }
        /* a rare word one letter away from a common one, in a column of a few groups */
        if (forms.size > 1 && forms.size <= 400 && !c.code) {
          const L = [...forms].map(([f, m]) => ({ f, k: m.slice().sort((a, b) => u[b] - u[a])[0], n: m.reduce((s, k) => s + u[k], 0) })), typo = {}; let any = 0;
          for (const a of L) if (a.f.length >= 5 && !/\d/.test(a.f)) { const b = L.filter(b => b.n >= Math.max(5, a.n * 20) && slip(a.f, b.f)).sort((x, y) => y.n - x.n)[0]; if (b) { typo[q.d[a.k]] = neat(q.d[b.k]); any += a.n; } }
          const w = Object.keys(typo); if (w.length) out.push({ level: 'check', text: '"' + c.name + '" may have ' + some(w.length, 'spelling slip') + ', in ' + some(any, 'row'), why: w.slice(0, 3).map(x => '"' + x + '" looks like "' + typo[x] + '"').join(', ') + '. Accept only if they are the same.', step: { do: 'map', col: c.name, map: typo }, action: 'Use the usual spelling' });
        }
      }
      if (q.k === 'n' && !c.code) { const o = T.outliers(t, c.name); if (o.length) out.push({ level: 'check', text: '"' + c.name + '" has ' + some(o.length, 'unusual value'), why: 'Far from the rest of the column. Check before you rely on an average.', col: c.name }); }
      if (q.k === 'd' && filled(q) >= 30) { const s = inOrder(q), lo = pickQ(s, 0.01) - 1826, hi = pickQ(s, 0.99) + 1826; let odd = 0; for (let k = 0; k < s.length && s[k] < lo; k++) odd++; for (let k = s.length - 1; k >= 0 && s[k] > hi; k--) odd++; if (odd) out.push({ level: 'check', text: '"' + c.name + '" has ' + some(odd, 'date') + ' far from the others', why: 'The first is ' + T.periodName(isoOf(s[0])) + ' and the last is ' + T.periodName(isoOf(s[s.length - 1])) + '. A wrong year stretches every chart.', col: c.name }); }
    });
    return out;
  }); };
  /* Robust: one huge value cannot hide another. Amounts that naturally run from very small to very large are judged by their size, not their distance. */
  T.outliers = function (t, name) {
    t = tab(t); const c = colOf(t, name); if (c.k !== 'n') return [];
    return known(c, 'outliers', () => {
      const s = inOrder(c), n = s.length; if (n < 12) return [];
      const judge = f => { const v = f ? s.map(f) : s, med = pickQ(v, 0.5), mad = pickQ(Float64Array.from(v, x => Math.abs(x - med)).sort(), 0.5); return mad ? { med, mad, f } : null; };
      const score = (z, x) => (0.6745 * ((z.f ? z.f(x) : x) - z.med)) / z.mad, many = z => { let k = 0; for (let i = 0; i < n && score(z, s[i]) < -6; i++) k++; for (let i = n - 1; i >= 0 && score(z, s[i]) > 6; i--) k++; return k; };
      let z = judge(); if (!z) return [];
      if (n >= 500 && s[0] > 0 && many(z) > n * 0.005) { const l = judge(Math.log); if (l && many(l) < many(z)) z = l; }
      const lo = s[0], hi = s[n - 1]; if (score(z, lo) >= -6 && score(z, hi) <= 6) return [];
      const out = []; for (let i = 0; i < c.v.length; i++) { const x = c.v[i]; if (x !== x) continue; const k = score(z, x); if (k > 6 || k < -6) out.push({ row: i, value: x, score: k }); }
      return out.sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
    });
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
    let p = 0; const used = new Set();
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
      if (t.c !== undefined) { const i = cols.findIndex(c => c.name.toLowerCase() === t.c.toLowerCase()); if (i < 0) throw new Error('There is no column called "' + t.c + '".'); used.add(i); return r => r[i]; }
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
    f.used = [...used];
    return f;
  };


  /* ---------- cleaning steps: a saved list that can run again on next month's file ---------- */
  T.test = function (f, v, type) { return tester(f, type)(v); };
  /* a rule is read once, then asked of every value */
  function tester(f, type) {
    if (f.op === 'blank') return isBlank;
    if (f.op === 'filled') return v => !isBlank(v);
    if (f.op === 'in') { const S = new Set(f.value); return v => S.has(isBlank(v) ? '' : v); }
    const wrap = g => v => (isBlank(v) ? f.op === 'isnot' : g(v));
    if (f.op === 'contains') { const y = String(f.value).toLowerCase(); return wrap(v => String(v).toLowerCase().includes(y)); }
    let y = f.value;
    if (type === 'number') { y = T.toNumber(y); if (y === null) throw new Error('"' + f.value + '" is not a number.'); }
    else if (type === 'date') { y = T.toDate(y); if (!y) throw new Error('"' + f.value + '" is not a date. Use day/month/year.'); }
    else y = String(y).toLowerCase();
    const as = type === 'number' || type === 'date' ? v => v : v => String(v).toLowerCase();
    return wrap({ is: v => as(v) === y, isnot: v => as(v) !== y, more: v => as(v) > y, less: v => as(v) < y, from: v => as(v) >= y, upto: v => as(v) <= y }[f.op]);
  }
  /* which rows pass a rule: 1 or 0 for each. Each different word or day is asked once. */
  function passes(t, f) {
    const c = colOf(t, f.col), ty = t.cols[T.col(t, f.col)].type, g = tester(f, ty), n = t.n, ok = new Uint8Array(n);
    if (c.k === 't') { const d = c.d.map(x => (g(x) ? 1 : 0)), b = g(null) ? 1 : 0; for (let i = 0; i < n; i++) ok[i] = c.c[i] < 0 ? b : d[c.c[i]]; }
    else if (c.k === 'd') { const m = new Map(); for (let i = 0; i < n; i++) { const x = c.v[i]; let r = m.get(x); if (r === undefined) m.set(x, r = g(isoOf(x)) ? 1 : 0); ok[i] = r; } }
    else for (let i = 0; i < n; i++) { const x = c.v[i]; ok[i] = g(x === x ? x : null) ? 1 : 0; }
    return ok;
  }
  const chosen = ok => { let n = 0; for (let i = 0; i < ok.length; i++) n += ok[i]; const ix = new Int32Array(n); let k = 0; for (let i = 0; i < ok.length; i++) if (ok[i]) ix[k++] = i; return ix; };
  T.rowsWhere = (t, filters) => { t = tab(t); let ok = new Uint8Array(t.n).fill(1); for (const f of filters || []) { const p = passes(t, f); for (let i = 0; i < ok.length; i++) ok[i] &= p[i]; } return chosen(ok); };
  /* the order of the rows by one column; blanks go last either way, and equal rows keep their order */
  T.orderBy = function (t, name, dir) {
    t = tab(t); const c = colOf(t, name), n = t.n, down = dir === 'down' ? -1 : 1; let key;
    if (c.k === 't') { const o = c.d.map((_, i) => i), L = new Intl.Collator('en', { numeric: true, sensitivity: 'base' }), D = c.d.map(String); o.sort((a, b) => L.compare(D[a], D[b])); const rank = new Int32Array(o.length); o.forEach((x, i) => (rank[x] = i > 0 && L.compare(D[x], D[o[i - 1]]) === 0 ? rank[o[i - 1]] : i)); key = i => (c.c[i] < 0 ? NaN : rank[c.c[i]]); }
    else key = c.k === 'd' ? i => (c.v[i] === NODAY ? NaN : c.v[i]) : i => c.v[i];
    const K = new Float64Array(n); for (let i = 0; i < n; i++) K[i] = key(i);
    return Int32Array.from({ length: n }, (_, i) => i).sort((a, b) => { const x = K[a], y = K[b]; return x !== x ? (y !== y ? a - b : 1) : y !== y ? -1 : (x - y) * down || a - b; });
  };
  const setCol = (t, i, c, extra) => { const q = new Table(t.name, t.cols.map(c => ({ ...c })), t.data.slice(), t.n, t.notes); q.data[i] = c; Object.assign(q.cols[i], extra); return q; };
  /* every different word is changed once; returns the new column and how many rows changed */
  function reword(c, f) { const w = new Words(), u = uses(c); let n = 0; const to = Int32Array.from(c.d, (x, k) => { if (!u[k]) return -1; const y = f(x); if (y !== x) n += u[k]; return isBlank(y) ? -1 : w.add(y); }); const v = new Int32Array(c.c.length); for (let i = 0; i < v.length; i++) v[i] = c.c[i] < 0 ? -1 : to[c.c[i]]; return [TXT(v, w.d), n]; }
  T.applyStep = function (t, s) {
    t = tab(t); const at0 = s.col !== undefined ? T.col(t, s.col) : -1, c = at0 >= 0 ? t.data[at0] : null, done = (table, note) => ({ table, note });
    const edit = f => { const [q, n] = c.k === 't' ? reword(c, f) : [c, 0]; return done(n ? setCol(t, at0, q) : t, some(n, 'value') + ' changed'); };
    const only = ix => done(ix.length === t.n ? t : take(t, ix), some(t.n - ix.length, 'row') + ' removed');
    switch (s.do) {
      case 'trim': return edit(v => (typeof v === 'string' ? neat(v) || null : v));
      case 'case': return edit(v => (typeof v !== 'string' ? v : s.to === 'upper' ? v.toUpperCase() : s.to === 'lower' ? v.toLowerCase() : v.toLowerCase().replace(/(^|[\s\-/(])\S/g, x => x.toUpperCase())));
      case 'map': { const has = v => Object.prototype.hasOwnProperty.call(s.map, v); if (c.k === 't') return edit(v => (has(v) ? s.map[v] : v)); const ty = t.cols[at0].type; let n = 0; const q = makeCol(ty, t.n, i => { const v = at(c, i); if (v === null || !has(v)) return v; n++; return T.convert(s.map[v], ty); }); return done(setCol(t, at0, q), some(n, 'value') + ' changed'); }
      case 'fill': {
        const k = t.cols[at0], v = T.convert(s.value, k.type, k.order); if (v === null) throw new Error('"' + s.value + '" does not fit a ' + k.type + ' column.');
        const n = t.n - filled(c); if (c.k === 't') { let j = c.d.indexOf(v), d = c.d; if (j < 0) { d = d.concat([v]); j = d.length - 1; } return done(setCol(t, at0, TXT(c.c.map(x => (x < 0 ? j : x)), d)), some(n, 'value') + ' changed'); }
        const y = c.k === 'd' ? dayOf(v) : v; return done(setCol(t, at0, { k: c.k, v: c.v.map(x => (c.k === 'd' ? (x === NODAY ? y : x) : x === x ? x : y)) }), some(n, 'value') + ' changed');
      }
      case 'down': { const v = (c.k === 't' ? c.c : c.v).slice(), none = c.k === 't' ? x => x < 0 : c.k === 'd' ? x => x === NODAY : x => x !== x; let on = false, last, n = 0; for (let i = 0; i < v.length; i++) if (!none(v[i])) { last = v[i]; on = true; } else if (on) { v[i] = last; n++; } return done(setCol(t, at0, c.k === 't' ? TXT(v, c.d) : { k: c.k, v }), some(n, 'value') + ' changed'); }
      case 'dropblank': return only(chosen(passes(t, { col: s.col, op: 'filled' })));
      case 'filter': return only(chosen(passes(t, s)));
      case 'sort': return done(take(t, T.orderBy(t, s.col, s.dir)), 'Sorted ' + some(t.n, 'row'));
      case 'dedupe': {
        const first = alike(t, s.keys.length ? s.keys.map(k => T.col(t, k)) : t.cols.map((_, i) => i)), by = s.by ? colOf(t, s.by) : null, kept = new Int32Array(t.n).fill(-1);
        const newer = (a, b) => { if (!by) return true; if (by.k === 't') return (at(by, a) ?? '') >= (at(by, b) ?? ''); const x = by.v[a], y = by.v[b]; return by.k === 'd' ? x >= y : (x === x ? x : 0) >= (y === y ? y : 0); };
        for (let i = 0; i < t.n; i++) { const g = first[i]; if (kept[g] < 0 || (s.keep === 'last' && newer(i, kept[g]))) kept[g] = i; }
        const ok = new Uint8Array(t.n); for (let i = 0; i < t.n; i++) if (kept[i] >= 0) ok[kept[i]] = 1; return only(chosen(ok));
      }
      case 'type': {
        let q, bad = 0;
        if (c.k === 'd' && s.to === 'date') { if (!s.order) q = c; else { q = DATE(c.v.map(d => { if (d === NODAY) return d; const [y, m, k] = civil(d), z = dayIs(y, k, m); if (z === NODAY) bad++; return z; })); } }
        else { const r = retype(c, t.n, s.to, s.order); q = r.col; bad = r.bad; }
        return done(setCol(t, at0, q, { type: s.to, order: s.order }), bad ? some(bad, 'value') + ' could not be changed and ' + (bad > 1 ? 'are' : 'is') + ' now blank' : 'Every value changed cleanly');
      }
      case 'rename': if (t.cols.some((k, i) => i !== at0 && k.name.toLowerCase() === s.to.toLowerCase())) throw new Error('Another column is already called "' + s.to + '".'); return done(setCol(t, at0, c, { name: s.to }), 'Renamed');
      case 'drop': return done(new Table(t.name, t.cols.filter((_, i) => i !== at0), t.data.filter((_, i) => i !== at0), t.n, t.notes), 'Column removed');
      case 'calc': {
        if (t.cols.some(k => k.name.toLowerCase() === s.name.toLowerCase())) throw new Error('Another column is already called "' + s.name + '".');
        const f = T.formula(s.formula, t.cols), v = new Array(t.n), r = []; let num = 0, full = 0, days = true;
        for (let i = 0; i < t.n; i++) { for (const j of f.used) r[j] = at(t.data[j], i); let x = f(r); x = x === true ? 'Yes' : x === false ? 'No' : typeof x === 'number' ? Math.round(x * 1e9) / 1e9 : isBlank(x) ? null : x; v[i] = x; if (x !== null) { full++; if (typeof x === 'number') num++; else if (days && !/^\d{4}-\d\d-\d\d$/.test(x)) days = false; } }
        const type = full && num === full ? 'number' : full && !num && days ? 'date' : 'text', b = t.n - full, q = makeCol(type, t.n, type === 'text' ? i => (v[i] === null ? null : String(v[i])) : i => v[i]);
        return done(new Table(t.name, t.cols.concat({ name: s.name, type }), t.data.concat(q), t.n, t.notes), 'Column added' + (b ? ', ' + b.toLocaleString('en-GB') + ' blank' : ''));
      }
      case 'unpivot': {
        const W = s.cols.map(x => T.col(t, x)), rest = t.cols.map((_, i) => i).filter(i => !W.includes(i)); for (const nm of [s.name, s.value]) if (rest.some(i => t.cols[i].name.toLowerCase() === nm.toLowerCase())) throw new Error('Another column is already called "' + nm + '".');
        const D = W.map(i => t.data[i]); if (D.some(d => d.k !== 'n')) throw new Error('Choose columns that hold numbers.');
        const row = [], which = []; for (let i = 0; i < t.n; i++) for (let j = 0; j < W.length; j++) if (D[j].v[i] === D[j].v[i]) { row.push(i); which.push(j); }
        const ix = Int32Array.from(row), nm = s.cols.map(x => { const y = /^(19|20)\d\d$/.test(x.trim()) ? x.trim() + '-01-01' : x; return toDay(y, 'dmy'); }), days = nm.every(x => x !== NODAY);
        const a = days ? DATE(Int32Array.from(which, j => nm[j])) : TXT(Int32Array.from(which), s.cols.slice()), b = NUM(Float64Array.from(which, (j, k) => D[j].v[row[k]]));
        return done(new Table(t.name, rest.map(i => ({ ...t.cols[i] })).concat({ name: s.name, type: days ? 'date' : 'text' }, { name: s.value, type: 'number' }), rest.map(i => takeCol(t.data[i], ix)).concat(a, b), ix.length, t.notes), some(t.n, 'row') + ' became ' + ix.length.toLocaleString('en-GB'));
      }
      default: throw new Error('Unknown step.');
    }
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
      rename: () => 'Rename ' + c + ' to "' + s.to + '"', drop: () => 'Remove column ' + c, unpivot: () => 'Turn ' + s.cols.length + ' columns into rows, as "' + s.name + '" and "' + s.value + '"', sort: () => 'Sort by ' + c + (s.dir === 'down' ? ', highest first' : ', lowest first'), calc: () => 'Add "' + s.name + '" = ' + s.formula
    }[s.do]();
  };

  /* ---------- combining two tables without double counting ---------- */
  const keyOf = v => (isBlank(v) ? null : typeof v === 'string' ? neat(v).toLowerCase() : String(v));
  /* the same key gets the same number in both tables */
  function keyIds(c, n, w) {
    const v = new Int32Array(n);
    if (c.k === 't') { const d = Int32Array.from(c.d, x => w.add(keyOf(x) ?? '')); for (let i = 0; i < n; i++) v[i] = c.c[i] < 0 ? -1 : d[c.c[i]]; }
    else if (c.k === 'd') { const m = new Map(); for (let i = 0; i < n; i++) { const x = c.v[i]; if (x === NODAY) { v[i] = -1; continue; } let k = m.get(x); if (k === undefined) m.set(x, k = w.add(isoOf(x))); v[i] = k; } }
    else for (let i = 0; i < n; i++) v[i] = c.v[i] === c.v[i] ? w.add(String(c.v[i])) : -1;
    return v;
  }
  /* the rows of each group, one group after another: from[g] to from[g + 1] in list */
  function byGroup(ids, count) { const from = new Int32Array(count + 1); let n = 0; for (let i = 0; i < ids.length; i++) if (ids[i] >= 0) { from[ids[i] + 1]++; n++; } for (let g = 0; g < count; g++) from[g + 1] += from[g]; const list = new Int32Array(n), p = from.slice(); for (let i = 0; i < ids.length; i++) if (ids[i] >= 0) list[p[ids[i]]++] = i; return { from, list }; }
  const pair = (a, b, ka, kb) => { const w = new Words(), A = keyIds(colOf(a, ka), a.n, w), B = keyIds(colOf(b, kb), b.n, w); return { A, B, G: byGroup(B, w.d.length), count: w.d.length }; };
  T.joinCheck = function (a, b, ka, kb) {
    a = tab(a); b = tab(b); const { A, G, count } = pair(a, b, ka, kb), left = new Uint8Array(count); let hit = 0, after = 0, extra = 0, repeats = 0;
    for (let i = 0; i < a.n; i++) { const k = A[i], n = k < 0 ? 0 : G.from[k + 1] - G.from[k]; if (n) hit++; after += Math.max(1, n); if (k >= 0) left[k] = 1; }
    for (let k = 0; k < count; k++) { const n = G.from[k + 1] - G.from[k]; if (n && !left[k]) extra++; if (n > 1) repeats++; }
    return { matched: hit, unmatched: a.n - hit, extra, repeats, rowsIfPlain: after, inflates: after > a.n };
  };
  const takeOr = (c, ix) => { const s = c.k === 't' ? c.c : c.v, none = c.k === 't' ? -1 : c.k === 'd' ? NODAY : NaN, v = new s.constructor(ix.length); for (let i = 0; i < ix.length; i++) v[i] = ix[i] < 0 ? none : s[ix[i]]; return c.k === 't' ? TXT(v, c.d) : { k: c.k, v }; };
  T.join = function (a, b, ka, kb, how) {
    a = tab(a); b = tab(b); const { A, G, count } = pair(a, b, ka, kb), ib = T.col(b, kb), bring = b.cols.map((c, i) => i).filter(i => i !== ib), names = new Set(a.cols.map(c => c.name.toLowerCase())), cols = a.cols.map(c => ({ ...c }));
    bring.forEach(i => { let n = b.cols[i].name; if (names.has(n.toLowerCase())) { const base = n + ' (' + b.name + ')'; n = base; let k = 2; while (names.has(n.toLowerCase())) n = base + ' ' + k++; } names.add(n.toLowerCase()); cols.push({ name: n, type: b.cols[i].type }); });
    const name = a.name + ' + ' + b.name;
    if (how === 'repeat') {
      let n = 0; for (let i = 0; i < a.n; i++) n += A[i] < 0 ? 1 : Math.max(1, G.from[A[i] + 1] - G.from[A[i]]);
      if (n > 2e7) throw new Error('This would make ' + n.toLocaleString('en-GB') + ' rows. Choose "Add them up" or "Use only the latest".');
      const x = new Int32Array(n), y = new Int32Array(n); let p = 0;
      for (let i = 0; i < a.n; i++) { const k = A[i], f = k < 0 ? 0 : G.from[k], e = k < 0 ? 0 : G.from[k + 1]; if (f === e) { x[p] = i; y[p++] = -1; } else for (let q = f; q < e; q++) { x[p] = i; y[p++] = G.list[q]; } }
      return new Table(name, cols, a.data.map(c => takeCol(c, x)).concat(bring.map(i => takeOr(b.data[i], y))), n, []);
    }
    let one; const pick = new Int32Array(count).fill(-1); /* one row of b for each key */
    if (how === 'latest') { const di = b.cols.findIndex(c => c.type === 'date'), D = di < 0 ? null : b.data[di].v; for (let k = 0; k < count; k++) for (let q = G.from[k]; q < G.from[k + 1]; q++) { const r = G.list[q]; if (pick[k] < 0 || !D || D[r] >= D[pick[k]]) pick[k] = r; } one = i => takeOr(b.data[i], pick); }
    else one = i => { const c = b.data[i], ty = b.cols[i].type; return makeCol(ty, count, k => {
      const f = G.from[k], e = G.from[k + 1]; if (f === e) return null; if (e - f === 1) return at(c, G.list[f]);
      if (c.k === 'n') { const v = []; for (let q = f; q < e; q++) { const x = c.v[G.list[q]]; if (x === x) v.push(x); } return v.length ? T.sum(v) : null; }
      if (c.k === 'd') { let m = NODAY; for (let q = f; q < e; q++) m = Math.max(m, c.v[G.list[q]]); return isoOf(m); }
      const u = new Set(); for (let q = f; q < e; q++) { const x = at(c, G.list[q]); if (x !== null) u.add(x); } const L = [...u]; return !L.length ? null : L.length === 1 ? L[0] : L.slice(0, 5).join('; ') + (L.length > 5 ? ' and more' : '');
    }); };
    return new Table(name, cols, a.data.concat(bring.map(i => takeOr(one(i), A))), a.n, []);
  };
  T.stack = function (list) {
    list = list.map(tab); const cols = [], place = {};
    list.forEach(t => t.cols.forEach(c => { const k = c.name.toLowerCase(); if (place[k] === undefined) { place[k] = cols.length; cols.push({ ...c }); } else if (cols[place[k]].type !== c.type) cols[place[k]].type = 'text'; }));
    let sn = 'Source file', k = 2; while (place[sn.toLowerCase()] !== undefined) sn = 'Source file ' + k++;
    const n = list.reduce((s, t) => s + t.n, 0);
    const data = cols.map((c, j) => {
      const w = c.type === 'text' ? new Words() : null, v = c.type === 'number' ? new Float64Array(n).fill(NaN) : new Int32Array(n).fill(w ? -1 : NODAY); let p = 0;
      for (const t of list) { const i = t.cols.findIndex(x => place[x.name.toLowerCase()] === j); if (i >= 0) { const q = t.data[i]; if (!w) v.set(q.v, p); else if (q.k === 't') { const u = uses(q), d = Int32Array.from(q.d, (x, z) => (u[z] ? w.add(String(x)) : -1)); for (let r = 0; r < t.n; r++) v[p + r] = q.c[r] < 0 ? -1 : d[q.c[r]]; } else for (let r = 0; r < t.n; r++) { const x = at(q, r); if (x !== null) v[p + r] = w.add(String(x)); } } p += t.n; }
      return w ? TXT(v, w.d) : c.type === 'number' ? NUM(v) : DATE(v);
    });
    const src = new Int32Array(n), w = new Words(); let p = 0; for (const t of list) { src.fill(w.add(t.name), p, p + t.n); p += t.n; }
    return new Table(list.map(t => t.name).join(' + '), cols.concat({ name: sn, type: 'text' }), data.concat(TXT(src, w.d)), n, []);
  };

  /* ---------- summarising ---------- */
  /* a period is counted as a whole number, so that the next one is always one more */
  const PERIOD = {
    year: { of: d => civil(d)[0], name: c => String(c) },
    quarter: { of: d => { const [y, m] = civil(d); return y * 4 + Math.floor((m - 1) / 3); }, name: c => Math.floor(c / 4) + '-Q' + (c % 4 + 1) },
    month: { of: d => { const [y, m] = civil(d); return y * 12 + m - 1; }, name: c => Math.floor(c / 12) + '-' + p2(c % 12 + 1) },
    week: { of: d => Math.floor((d + 3) / 7), name: c => isoOf(c * 7 - 3) },
    day: { of: d => d, name: c => isoOf(c) }
  };
  T.period = (d, by) => { if (!d) return null; const P = PERIOD[by] || PERIOD.day; return P.name(P.of(dayOf(d))); };
  T.nextPeriod = function (p, by) {
    if (by === 'year') return String(+p + 1);
    if (by === 'quarter') { const [y, q] = p.split('-Q').map(Number); return PERIOD.quarter.name(y * 4 + q); }
    if (by === 'month') { const [y, m] = p.split('-').map(Number); return PERIOD.month.name(y * 12 + m); }
    return isoOf(dayOf(p) + (by === 'week' ? 7 : 1));
  };
  T.bestPeriod = function (t, name) {
    const c = colOf(tab(t), name); if (c.k !== 'd' || !filled(c)) return 'month';
    /* one or two wrong years must not flatten the chart, so nearly all of the dates decide */
    const s = inOrder(c), days = s.length >= 200 ? pickQ(s, 0.998) - pickQ(s, 0.002) : s[s.length - 1] - s[0];
    return days <= 45 ? 'day' : days <= 200 ? 'week' : days <= 1830 ? 'month' : 'year';
  };
  T.agg = function (list, how) {
    if (how === 'count') return list.length;
    if (how === 'distinct') { const s = new Set(); for (const x of list) if (!isBlank(x)) s.add(x); return s.size; }
    const v = Float64Array.from(list.filter(x => typeof x === 'number'));
    if (!v.length) return null;
    if (how === 'sum') return T.sum(v);
    if (how === 'mean') return T.sum(v) / v.length;
    if (how === 'median') return T.quantile(v, 0.5);
    if (how === 'min') return v.reduce((a, b) => Math.min(a, b));
    if (how === 'max') return v.reduce((a, b) => Math.max(a, b));
    throw new Error('Unknown measure.');
  };
  T.AGG = { sum: 'Total', mean: 'Average', median: 'Middle value', count: 'Number of rows', distinct: 'Different values', min: 'Lowest', max: 'Highest' };
  /* each row's group as a small number, in the order the groups first appear. per: for days */
  function groupsOf(c, n, rows, per) {
    const id = new Int32Array(rows ? rows.length : n), keys = [], m = new Map(), N = id.length, P = per ? PERIOD[per] : null;
    const put = k => { let g = m.get(k); if (g === undefined) { g = keys.push(k) - 1; m.set(k, g); } return g; };
    if (c.k === 't') { const d = new Int32Array(c.d.length + 1).fill(-1); for (let i = 0; i < N; i++) { const k = c.c[rows ? rows[i] : i] + 1; let g = d[k]; if (g < 0) g = d[k] = put(k ? String(c.d[k - 1]) : '(blank)'); id[i] = g; } }
    else if (c.k === 'd') { const d = new Map(); for (let i = 0; i < N; i++) { const x = c.v[rows ? rows[i] : i]; let g = d.get(x); if (g === undefined) d.set(x, g = x === NODAY ? -1 : put(P.of(x))); id[i] = g; } }
    else for (let i = 0; i < N; i++) { const x = c.v[rows ? rows[i] : i]; id[i] = put(x === x ? x : '(blank)'); }
    return { id, keys };
  }
  /* running totals for each cell; decimals lost while adding are carried in e */
  class Cells {
    constructor(n, how) { this.how = how; this.all = new Float64Array(n); this.num = new Float64Array(n); this.s = new Float64Array(n); this.e = new Float64Array(n); if (how === 'min' || how === 'max') this.x = new Float64Array(n).fill(how === 'min' ? Infinity : -Infinity); }
    fill(id, c, rows) {
      const { how, all, num, s, e, x } = this, N = id.length;
      if (how === 'median' || how === 'distinct') { this.G = byGroup(id, all.length); for (let k = 0; k < all.length; k++) all[k] = this.G.from[k + 1] - this.G.from[k]; this.c = c; this.rows = rows; return this; }
      for (let i = 0; i < N; i++) {
        const k = id[i]; if (k < 0) continue; all[k]++; if (how === 'count' || !c) continue;
        const v = c.v[rows ? rows[i] : i]; if (v !== v) continue; num[k]++;
        if (x) { if (how === 'min' ? v < x[k] : v > x[k]) x[k] = v; continue; }
        const t = s[k] + v; e[k] += Math.abs(s[k]) >= Math.abs(v) ? (s[k] - t) + v : (v - t) + s[k]; s[k] = t;
      }
      return this;
    }
    /* the answer for one cell, or for several taken together */
    get(L) {
      const { how } = this; let n = 0, num = 0; for (const k of L) { n += this.all[k]; num += this.num[k]; }
      if (!n) return null; if (how === 'count') return n;
      if (this.G) { const c = this.c, { from, list } = this.G, src = c.k === 't' ? c.c : c.v; let v = new Float64Array(n), p = 0; for (const k of L) for (let q = from[k]; q < from[k + 1]; q++) { const i = list[q], x = src[this.rows ? this.rows[i] : i]; if (c.k === 'n' ? x === x : c.k === 'd' ? x !== NODAY : x >= 0) v[p++] = x; } v = v.subarray(0, p).sort(); if (how === 'median') return p ? pickQ(v, 0.5) : null; let d = p ? 1 : 0; for (let i = 1; i < p; i++) if (v[i] !== v[i - 1]) d++; return d; }
      if (!num) return null;
      if (this.x) { let b = how === 'min' ? Infinity : -Infinity; for (const k of L) b = how === 'min' ? Math.min(b, this.x[k]) : Math.max(b, this.x[k]); return b; }
      let s = 0, c = 0; for (const k of L) for (const x of [this.s[k], this.e[k]]) { const t = s + x; c += Math.abs(s) >= Math.abs(x) ? (s - t) + x : (x - t) + s; s = t; }
      s = Math.round((s + c) * 1e6) / 1e6; return how === 'mean' ? s / num : s;
    }
  }
  const words = new Intl.Collator();
  /* q: {by, per, split, value, how, filters, top} */
  T.summary = function (t, q) {
    t = tab(t); const box = known(t, 'summaries', () => new Map()), id = JSON.stringify([q.by, q.per, q.split, q.value, q.how, q.filters, q.top]); let r = box.get(id);
    if (!r) { r = summary(t, q); if (box.size > 60) box.clear(); box.set(id, r); }
    return { ...r, keys: r.keys.slice(), series: r.series.map(s => ({ name: s.name, values: s.values.slice() })) };
  };
  function summary(t, q) {
    const g = T.col(t, q.by), isDate = t.cols[g].type === 'date', per = isDate ? q.per || T.bestPeriod(t, q.by) : null;
    const s = q.split ? T.col(t, q.split) : -1, v = q.value ? T.col(t, q.value) : -1, how = q.how;
    if (v < 0 && how !== 'count') throw new Error('Choose what to measure.');
    if (v >= 0 && t.cols[v].type !== 'number' && !['count', 'distinct'].includes(how)) throw new Error('"' + q.value + '" is not a number column. Use Number of rows or Different values.');
    if (!T.AGG[how]) throw new Error('Unknown measure.');
    const rows = q.filters && q.filters.length ? T.rowsWhere(t, q.filters) : null, N = rows ? rows.length : t.n, val = v < 0 ? null : t.data[v];
    const G = groupsOf(t.data[g], t.n, rows, per), sper = s >= 0 && t.cols[s].type === 'date' ? 'year' : null, Z = s < 0 ? null : groupsOf(t.data[s], t.n, rows, sper);
    const ng = G.keys.length; let used = N, undated = 0, zk = Z ? Z.keys.map(k => (sper ? PERIOD.year.name(k) : String(k))) : [''];
    if (isDate) for (let i = 0; i < N; i++) if (G.id[i] < 0) undated++; used -= undated;
    if (Z && sper) { let none = -1; for (let i = 0; i < N; i++) if (Z.id[i] < 0) { if (none < 0) none = zk.push('(blank)') - 1; Z.id[i] = none; } }
    const nz = zk.length; let cell, cells, row;
    if (!Z) { cell = G.id; cells = new Cells(ng, how).fill(cell, val, rows); row = null; }
    else if (ng * nz <= 4e6) { cell = new Int32Array(N); for (let i = 0; i < N; i++) cell[i] = G.id[i] < 0 ? -1 : G.id[i] * nz + Z.id[i]; cells = new Cells(ng * nz, how).fill(cell, val, rows); }
    else throw new Error('"' + q.by + '" and "' + q.split + '" both have too many different values to show together. Choose a column with fewer.');
    row = Z ? new Cells(ng, how).fill(G.id, val, rows) : cells;
    let O = G.keys.map((k, i) => i); const tot = O.map(i => row.get([i]) ?? 0);
    if (isDate) {
      O.sort((a, b) => G.keys[a] - G.keys[b]);
      if (O.length > 1) { const at = new Map(O.map(i => [G.keys[i], i])), full = [], end = G.keys[O[O.length - 1]]; for (let k = G.keys[O[0]]; k <= end && full.length < 4000; k++) full.push({ k, i: at.has(k) ? at.get(k) : -1 }); O = full; } else O = O.map(i => ({ k: G.keys[i], i }));
    } else if (t.cols[g].type === 'number') O.sort((a, b) => (G.keys[a] === '(blank)' ? 1 : G.keys[b] === '(blank)' ? -1 : G.keys[a] - G.keys[b]));
    else O.sort((a, b) => tot[b] - tot[a] || words.compare(G.keys[a], G.keys[b]));
    if (!isDate) O = O.map(i => ({ k: G.keys[i], i }));
    /* the largest series are shown and the rest are put together as Other */
    let S = zk.map((n, i) => i); if (Z) { const zt = new Cells(nz, how).fill(isDate ? Z.id.map((z, i) => (G.id[i] < 0 ? -1 : z)) : Z.id, val, rows); S = S.filter(i => zt.all[i]); const w = S.map(i => zt.get([i]) ?? 0), m = new Map(S.map((i, k) => [i, w[k]])); S.sort((a, b) => m.get(b) - m.get(a)); }
    let L = S.map(i => ({ n: zk[i], ix: [i] })); if (L.length > 7) L = L.slice(0, 6).concat({ n: 'Other', ix: S.slice(6) }); if (sper) L.sort((a, b) => (a.n < b.n ? -1 : 1));
    let K = O.map(o => ({ k: isDate ? PERIOD[per].name(o.k) : String(o.k), ix: o.i < 0 ? [] : [o.i] })), folded = 0;
    if (!isDate && q.top && K.length > q.top) { folded = K.length - q.top; K = K.slice(0, q.top).concat({ k: 'Other', ix: O.slice(q.top).map(o => o.i) }); }
    const zero = isDate && ['sum', 'count', 'distinct'].includes(how) ? 0 : null;
    const one = (k, z) => { let ix = k.ix; if (Z) { ix = []; for (const a of k.ix) for (const b of z.ix) if (cells.all[a * nz + b]) ix.push(a * nz + b); } if (!ix.length) return zero; let n = 0; for (const i of ix) n += cells.all[i]; return n ? cells.get(ix) : zero; };
    return { keys: K.map(k => k.k), series: (used ? L : []).map(z => ({ name: z.n, values: K.map(k => one(k, z)) })), total: used ? row.get(G.keys.map((_, i) => i)) : T.agg([], how), rows: used, undated, per, isDate, how, value: q.value, folded };
  }

  /* ---------- findings ---------- */
  const pct = x => (Math.abs(x) >= 0.1 ? Math.round(x * 100) : Math.round(x * 1000) / 10) + '%';
  T.pct = pct;
  T.fmt = function (n, unit) {
    if (n === null || n === undefined) return ''; if (unit === '%') return (n < 0 ? '-' : '') + Math.abs(n * 100).toLocaleString('en-NG', { maximumFractionDigits: 2 }) + '%';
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
    t = tab(t); const A = colOf(t, a), B = colOf(t, b); if (A.k !== 'n' || B.k !== 'n') return null;
    const x = A.v, y = B.v; let n = 0, mx = 0, my = 0, xy = 0, xx = 0, yy = 0; /* the averages move with each row, so nothing is added twice */
    for (let i = 0; i < x.length; i++) { const p = x[i], q = y[i]; if (p !== p || q !== q) continue; n++; const dx = p - mx, dy = q - my; mx += dx / n; my += dy / n; xx += dx * (p - mx); yy += dy * (q - my); xy += dx * (q - my); }
    if (n < 8 || !xx || !yy) return null;
    return { r: xy / Math.sqrt(xx * yy), slope: xy / xx, start: my - (xy / xx) * mx, n };
  };
  /* some figures are never added up: a price, a rate, an age, a score */
  const RATE = /\b(rate|price|percent\w*|pct|age|ratio|score|marks?|temperature|average|avg|mean|coverage|height|weight|rating|interest|latitude|longitude|cgpa|gpa|bmi)\b|%/i;
  const plainName = s => String(s).replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2');
  T.isRate = name => RATE.test(plainName(name)) && !/\b(amount|total|paid|value|revenue|sales)\b/i.test(plainName(name));
  T.howFor = name => (T.isRate(name) ? 'mean' : 'sum');
  /* a number that only names a row, such as a serial number, is not worth studying */
  const label = (t, i) => { const c = t.data[i]; if (c.k !== 'n') return false; if (/\b(id|s\/?n|serial|code|row|index|sno)\b|^no\.?$/i.test(plainName(t.cols[i].name))) return true; const e = ends(c); return !!e && filled(c) === t.n && t.n > 20 && kinds(c) === t.n && e[1] - e[0] === t.n - 1; };
  T.isLabel = (t, name) => { t = tab(t); return label(t, T.col(t, name)); };
  T.findings = function (t, value, date, unit) {
    t = tab(t); const m = known(t, 'findings', () => new Map()), id = JSON.stringify([value, date, unit]); if (!m.has(id)) m.set(id, findings(t, value, date, unit)); return m.get(id).slice();
  };
  function findings(t, value, date, unit) {
    const out = [], n0 = t.n, money = n => T.fmt(n === null ? n : T.isRate(value) && unit !== '%' ? Math.round(n * 100) / 100 : n, unit), vc = colOf(t, value), nn = filled(vc); if (!nn) return out;
    const cats = t.cols.filter((c, i) => { if (c.type !== 'text') return false; const d = kinds(t.data[i]) + (filled(t.data[i]) < n0 ? 1 : 0); return d > 1 && d <= Math.max(60, Math.min(n0 * 0.2, 50000)) && d < n0 * 0.8; }).map(c => c.name);
    const how = T.howFor(value), rate = how === 'mean', total = T.sum(values(vc)), lowest = ends(vc)[0], ave = rate ? 'Average ' + value : value;
    if (date && filled(colOf(t, date))) {
      const per = T.bestPeriod(t, date), s = T.summary(t, { by: date, per, value, how }); let v = s.series[0] ? s.series[0].values : [], k = s.keys, n = v.length; const dc = colOf(t, date), last = ends(dc)[1], P = PERIOD[per];
      const word = { day: 'day', week: 'week', month: 'month', year: 'year' }[per], chart = { by: date, per, value, how, kind: 'line' };
      /* a period that has only just begun must not be compared with a full one */
      let part = ''; if (n >= 4 && per !== 'day') { const now = P.of(last); let a = last, b = last; while (P.of(a - 1) === now) a--; while (P.of(b + 1) === now) b++; if (P.name(now) === k[n - 1] && (last - a + 1) / (b - a + 1) < 0.85) { part = k[n - 1]; n--; v = v.slice(0, n); k = k.slice(0, n); } }
      const note = part ? T.periodName(part) + ' stops at ' + T.periodName(isoOf(last)) + ', so it is left out of this comparison.' : '';
      if (n >= 3) {
        const a = v[n - 2], b = v[n - 1];
        if (a && b !== null) {
          let best = null, why = ''; const pa = k[n - 2], pb = k[n - 1], sign = new Int8Array(dc.v.length), seen = new Map(); for (let i = 0; i < sign.length; i++) { const d = dc.v[i]; let z = seen.get(d); if (z === undefined) { const p = d === NODAY ? null : P.name(P.of(d)); seen.set(d, z = p === pb ? 1 : p === pa ? -1 : 0); } sign[i] = z; }
          if (!rate) for (const c of cats.slice(0, 8)) { const q = colOf(t, c), sum = new Float64Array(q.d.length + 1); for (let i = 0; i < n0; i++) if (sign[i] && vc.v[i] === vc.v[i]) sum[q.c[i] + 1] += sign[i] * vc.v[i]; for (let g = 0; g < sum.length; g++) if (sum[g] && Math.sign(sum[g]) === Math.sign(b - a) && (!best || Math.abs(sum[g]) > Math.abs(best.d))) best = { c, g: g ? q.d[g - 1] : '(blank)', d: Math.round(sum[g] * 1e6) / 1e6 }; }
          if (best && b !== a) why = ' The biggest part of the ' + (b > a ? 'rise' : 'fall') + ' is ' + best.g + ' (' + best.c + '), ' + (best.d > 0 ? 'up ' : 'down ') + money(Math.abs(best.d)) + '.';
          out.push({ kind: 'change', weight: Math.min(1, Math.abs(b - a) / Math.abs(a)) + 0.5, title: ave + (b === a ? ' did not change' : (b > a ? ' rose ' : ' fell ') + pct(Math.abs(b - a) / Math.abs(a))) + ' in the last ' + (part ? 'full ' : '') + word, text: T.periodName(pb) + ' was ' + money(b) + ', against ' + money(a) + ' the ' + word + ' before.' + why, check: note || 'If ' + T.periodName(pb) + ' is not finished, wait for the full ' + word + ' before you compare.', chart });
          const back = per === 'month' ? 12 : per === 'week' ? 52 : 0, y = back && n > back ? v[n - 1 - back] : null;
          if (y && y > 0 && Math.abs(b - y) / y >= 0.03) out.push({ kind: 'year', weight: 0.45 + Math.min(0.5, Math.abs(b - y) / y / 2), title: ave + ' is ' + pct(Math.abs(b - y) / y) + (b > y ? ' above' : ' below') + ' the same ' + word + ' last year', text: T.periodName(pb) + ' was ' + money(b) + ', against ' + money(y) + ' in ' + T.periodName(k[n - 1 - back]) + '.', check: 'The same ' + word + ' of the year before is the fairer comparison when a trade has seasons.', chart });
        }
        const real = v.map((x, i) => [x, i]).filter(x => x[0] !== null), hi = real.reduce((x, y) => (y[0] > x[0] ? y : x)), lo = real.reduce((x, y) => (y[0] < x[0] ? y : x));
        out.push({ kind: 'range', weight: 0.35, title: 'Best ' + word + ': ' + T.periodName(k[hi[1]]), text: 'It reached ' + money(hi[0]) + '. The weakest was ' + T.periodName(k[lo[1]]) + ' at ' + money(lo[0]) + '.', chart });
      }
    }
    if (!rate && lowest >= 0 && total > 0) for (const c of cats) {
      const s = T.summary(t, { by: c, value, how: 'sum' }), v = s.series[0].values, n = v.length; if (n < 3) continue;
      let run = 0, need = 0; while (need < n && run < total * 0.8) run += v[need++] || 0;
      const first = v[0] / total, fair = 1 / n;
      if (first > fair * 1.8 || need / n <= 0.35) out.push({ kind: 'share', weight: first + (1 - need / n) * 0.4, title: first >= 0.05 ? s.keys[0] + ' brings ' + pct(first) + ' of ' + value : T.fmt(need) + ' of ' + T.fmt(n) + ' in "' + c + '" bring ' + pct(run / total) + ' of ' + value, text: first >= 0.05 ? T.fmt(need) + ' of ' + T.fmt(n) + ' in "' + c + '" make up ' + pct(run / total) + ' of the total.' : 'The largest is ' + s.keys[0] + ' with ' + pct(first) + '.', check: first > 0.4 ? 'Relying this much on one is a risk worth raising.' : '', chart: { by: c, value, how: 'sum', kind: 'bar', top: 10 } });
    }
    /* a group whose average stands well away from everyone else */
    if (nn >= 60) { let mean = 0, m2 = 0, n = 0; for (const x of values(vc)) { n++; const d = x - mean; mean += d / n; m2 += d * (x - mean); } const sd = Math.sqrt(m2 / (n - 1)); let best = null;
      if (sd > 0) for (const c of cats) { const q = colOf(t, c); if (kinds(q) > 60) continue; const s = new Float64Array(q.d.length), k = new Int32Array(q.d.length); for (let i = 0; i < n0; i++) { const x = vc.v[i]; if (x === x && q.c[i] >= 0) { s[q.c[i]] += x; k[q.c[i]]++; } } for (let g = 0; g < s.length; g++) if (k[g] >= 20 && n - k[g] >= 20) { const mg = s[g] / k[g], mr = (mean * n - s[g]) / (n - k[g]), z = (mg - mr) / sd, sure = Math.abs(z) * Math.sqrt(k[g]); if (Math.abs(z) >= 0.3 && sure > 4 && (!best || Math.abs(z) > Math.abs(best.z))) best = { z, mg, mr, c, g: q.d[g], n: k[g] }; } }
      const r2 = x => Math.round(x * 100) / 100; if (best) out.push({ kind: 'gap', weight: 0.3 + Math.min(0.6, Math.abs(best.z) * 0.4), title: best.g + ' has a much ' + (best.z > 0 ? 'higher' : 'lower') + ' average ' + value, text: 'Its average is ' + T.fmt(r2(best.mg), unit) + ' over ' + T.fmt(best.n) + ' rows, against ' + T.fmt(r2(best.mr), unit) + ' for the rest of "' + best.c + '".', check: 'Find out what is different there before you act on it.', chart: { by: best.c, value, how: 'mean', kind: 'bar', top: 12 } }); }
    const o = T.outliers(t, value);
    if (o.length) out.push({ kind: 'unusual', weight: 0.7, title: T.fmt(o.length) + ' unusual ' + (o.length > 1 ? 'values' : 'value') + ' in ' + value, text: 'The furthest is ' + money(o[0].value) + ' on row ' + T.fmt(o[0].row + 1) + ', where the middle value is ' + money(pickQ(inOrder(vc), 0.5)) + '.', check: 'These may be true. Check them against the source before you remove anything.', rows: o.slice(0, 50).map(x => x.row) });
    t.cols.forEach((c, i) => { if (c.type !== 'number' || c.name === value || label(t, i)) return; const r = T.correlate(t, value, c.name); if (r && r.n >= 20 && Math.abs(r.r) >= 0.6 && Math.abs(r.r) < 0.9999) out.push({ kind: 'link', weight: Math.abs(r.r) * 0.6, title: value + ' and ' + c.name + ' move ' + (r.r > 0 ? 'together' : 'in opposite directions'), text: 'Strength ' + Math.abs(r.r).toFixed(2) + ' out of 1, over ' + T.fmt(r.n) + ' rows.', check: 'Moving together does not prove that one causes the other.', chart: { kind: 'scatter', x: c.name, y: value } }); });
    return out.sort((a, b) => b.weight - a.weight);
  }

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
    t = tab(t);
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
    if (q.how !== 'count') { const v = nums[0] ? nums[0].c.name : (T.mainMeasure(t) || {}).name; if (!v) q.how = 'count'; else { q.value = v; if (q.how === 'sum' && T.isRate(v)) q.how = 'mean'; } q.guessed = !nums[0]; }
    const top = /\b(?:top|best|first|biggest|largest)\s+(\d{1,2})\b/.exec(s); if (q.kind !== 'line') q.top = top ? +top[1] : 12;
    const f = [];
    for (const c of t.cols) if (c.type === 'text' && c.name !== q.by) { const q0 = colOf(t, c.name); if (kinds(q0) > 20000) continue; const u = uses(q0); let best = null; q0.d.forEach((v, k) => { const l = u[k] ? loose(v) : ''; if (l.length > 2 && s.includes(' ' + l + ' ') && (!best || l.length > best.l.length)) best = { v, l }; }); if (best) f.push({ col: c.name, op: 'is', value: best.v }); }
    if (dates.length) { const y = /\b(20\d\d)\b/.exec(s); if (y) f.push({ col: dates[0].name, op: 'from', value: y[1] + '-01-01' }, { col: dates[0].name, op: 'upto', value: y[1] + '-12-31' }); }
    if (f.length) q.filters = f;
    return q;
  };
  T.mainMeasure = function (t) {
    t = tab(t); const all = t.cols.filter(c => c.type === 'number'), n = all.filter(c => !label(t, T.col(t, c.name)));
    return n.find(c => /amount|total|sales|revenue|value|naira|₦/i.test(c.name)) || n.find(c => !T.isRate(c.name) && !/year|qty|quantity/i.test(c.name)) || n[0] || all[0] || null;
  };

  /* ---------- writing files ---------- */
  const csvCell = v => {
    let s = v === null || v === undefined ? '' : String(v);
    if (typeof v === 'string' && /^[=+\-@\t]/.test(s) && T.toNumber(s) === null) s = "'" + s; /* stops a spreadsheet running it */
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  /* the text of a table in pieces of a few thousand rows, so that a very large one never has to be one string */
  T.csvParts = function* (t) {
    t = tab(t); const D = t.data.map((c, j) => (c.k === 't' ? { c, w: c.d.map(csvCell) } : { c, p: t.cols[j].pct })); let s = '\uFEFF' + t.cols.map(c => csvCell(c.name)).join(',');
    for (let i = 0; i < t.n; i++) { s += '\r\n'; for (let j = 0; j < D.length; j++) { const { c, w, p } = D[j]; if (j) s += ','; if (w) { const x = c.c[i]; if (x >= 0) s += w[x]; } else { const x = at(c, i); if (x !== null) s += p ? +(x * 100).toPrecision(12) + '%' : x; } } if (i % 5000 === 4999) { yield s; s = ''; } }
    yield s;
  };
  T.toCSV = t => [...T.csvParts(t)].join('');
  T.csvBlob = t => { const p = []; let b = []; for (const s of T.csvParts(t)) { b.push(s); if (b.length === 40) { p.push(new Blob(b)); b = []; } } return new Blob(p.concat(b), { type: 'text/csv' }); };
  const CRC = (() => { const a = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; a[i] = c >>> 0; } return a; })();
  const crcOf = d => { let c = 0xffffffff; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  T.zip = function (files) {
    const enc = new TextEncoder(), parts = [], dir = []; let off = 0;
    for (const n in files) {
      const d = typeof files[n] === 'string' ? enc.encode(files[n]) : files[n], name = enc.encode(n);
      const c = crcOf(d);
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
  function bookParts(sheets) {
    const f = {}, used = new Set();
    const names = sheets.map((s, i) => { let n = s.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 28).trim() || 'Sheet ' + (i + 1); const b = n; let k = 2; while (used.has(n.toLowerCase())) n = b + ' ' + k++; used.add(n.toLowerCase()); return n; });
    f['[Content_Types].xml'] = HEAD + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>';
    f['_rels/.rels'] = HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
    f['xl/workbook.xml'] = HEAD + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + names.map((n, i) => '<sheet name="' + esc(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>';
    f['xl/_rels/workbook.xml.rels'] = HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((_, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
    f['xl/styles.xml'] = HEAD + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF062B4F"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    return f;
  }
  const inline = (ref, v, st) => '<c r="' + ref + '" t="inlineStr"' + (st ? ' s="' + st + '"' : '') + '><is><t xml:space="preserve">' + esc(String(v).slice(0, 32767)) + '</t></is></c>';
  /* one sheet as pieces of text */
  function* sheetParts(t, from, to) {
    const w = t.cols.map((c, j) => { let m = c.name.length + 2; for (let i = from; i < Math.min(to, from + 50); i++) m = Math.max(m, String(at(t.data[j], i) ?? '').length + 2); return Math.min(40, m); }), L = t.cols.map((_, j) => letters(j));
    let s = HEAD + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' + w.map((x, j) => '<col min="' + (j + 1) + '" max="' + (j + 1) + '" width="' + x + '" customWidth="1"/>').join('') + '</cols><sheetData><row r="1">' + t.cols.map((c, j) => inline(L[j] + 1, c.name, 1)).join('') + '</row>';
    for (let i = from; i < to; i++) {
      const k = i - from + 2; s += '<row r="' + k + '">';
      for (let j = 0; j < L.length; j++) {
        const c = t.data[j];
        if (c.k === 't') { const x = at(c, i); if (x !== null) s += typeof x === 'number' ? '<c r="' + L[j] + k + '"><v>' + x + '</v></c>' : inline(L[j] + k, x); }
        else if (c.k === 'n') { const x = c.v[i]; if (x === x) s += '<c r="' + L[j] + k + '"' + (t.cols[j].pct ? ' s="4"' : Number.isInteger(x) ? '' : ' s="3"') + '><v>' + x + '</v></c>'; }
        else if (c.v[i] !== NODAY) s += '<c r="' + L[j] + k + '" s="2"><v>' + (c.v[i] + 25569) + '</v></c>';
      }
      s += '</row>'; if (i % 2000 === 1999) { yield s; s = ''; }
    }
    yield s + '</sheetData></worksheet>';
  }
  T.toXLSX = function (sheets) { sheets = sheets.map(tab); const f = bookParts(sheets); sheets.forEach((t, i) => (f['xl/worksheets/sheet' + (i + 1) + '.xml'] = [...sheetParts(t, 0, t.n)].join(''))); return T.zip(f); };
  /* For large tables: written and squeezed piece by piece. Excel stops at 1,048,576 rows, so a longer table goes on to another sheet. */
  T.xlsxBlob = async function (sheets, tell) {
    const MAX = 1048575, pieces = []; sheets.map(tab).forEach(t => { for (let a = 0, k = 1; a < t.n || k === 1; a += MAX, k++) pieces.push({ t, a, b: Math.min(t.n, a + MAX), name: t.n > MAX ? t.name.slice(0, 18) + ' part ' + k : t.name }); });
    const files = bookParts(pieces), enc = new TextEncoder(), out = [], dir = [], all = pieces.reduce((s, x) => s + x.b - x.a, 0) || 1; let off = 0, rows = 0;
    const add = async (n, parts, big) => {
      const name = enc.encode(n), z = new CompressionStream('deflate-raw'), w = z.writable.getWriter(), got = []; let crc = 0xffffffff, raw = 0, size = 0;
      const read = (async () => { const r = z.readable.getReader(); for (;;) { const x = await r.read(); if (x.done) break; size += x.value.length; got.push(x.value); } })();
      for (const s of parts) { const d = enc.encode(s); for (let i = 0; i < d.length; i++) crc = CRC[(crc ^ d[i]) & 255] ^ (crc >>> 8); raw += d.length; await w.write(d); if (big) { rows += 2000; if (tell) tell(Math.min(1, rows / all)); } }
      await w.close(); await read; crc = (crc ^ 0xffffffff) >>> 0; if (raw >= 4294967295) throw new Error('This table is too large for one Excel file. Download it as CSV instead.');
      const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(8, 8, true); h.setUint16(12, 0x5021, true); h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, raw, true); h.setUint16(26, name.length, true);
      const e = new DataView(new ArrayBuffer(46)); e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true); e.setUint16(6, 20, true); e.setUint16(8, 0x800, true); e.setUint16(10, 8, true); e.setUint16(14, 0x5021, true); e.setUint32(16, crc, true); e.setUint32(20, size, true); e.setUint32(24, raw, true); e.setUint16(28, name.length, true); e.setUint32(42, off, true);
      out.push(h.buffer, name, new Blob(got)); dir.push(e.buffer, name); off += 30 + name.length + size;
    };
    for (const n in files) await add(n, [files[n]]);
    for (let i = 0; i < pieces.length; i++) await add('xl/worksheets/sheet' + (i + 1) + '.xml', sheetParts(pieces[i].t, pieces[i].a, pieces[i].b), true);
    const z = new DataView(new ArrayBuffer(22)), n = dir.length / 2; z.setUint32(0, 0x06054b50, true); z.setUint16(8, n, true); z.setUint16(10, n, true); z.setUint32(12, dir.reduce((a, b) => a + b.byteLength, 0), true); z.setUint32(16, off, true);
    return new Blob(out.concat(dir, [z.buffer]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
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

