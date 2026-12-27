/* HAIDAR Audit House engine: analysis, audit and money maths with no outside library. Written fresh; the ideas are credited on the page.
   A table is { n, cols:[{ name, type:'num'|'date'|'text', v:[…] }] }. Blanks are null. Dates are whole days since 1970. */
const LAB = (() => {
  const DAY = 864e5, day = d => new Date(d * DAY), iso = d => day(d).toISOString().slice(0, 10);

  /* ---------- reading any table ---------- */
  function num(s, eu) {
    if (typeof s === 'number') return isFinite(s) ? s : null;
    s = String(s ?? '').replace(/[\u2212\u2013]/g, '-').replace(/₦|NGN|[$£€]|\bN(?=\d)|[\s\u00a0'’]/gi, ''); let k = 1, m;
    if (/^\(.*\)$/.test(s)) { k = -1; s = s.slice(1, -1); } if (/%$/.test(s)) { k /= 100; s = s.slice(0, -1); } if (/^\d.*-$/.test(s)) { k = -k; s = s.slice(0, -1); }
    if (eu) s = s.replace(/\.(?=\d{3})/g, '').replace(',', '.'); else if (/,/.test(s)) { if (!/^[-+]?\d{1,3}(,\d{2,3})*(\.\d*)?$/.test(s)) return null; s = s.replace(/,/g, ''); }
    return (m = s.match(/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i)) ? +s * k : null;
  }
  const IDS = /\b(no|nos|number|id|code|phone|mobile|account|acct|bvn|nin|tin|nuban|ref|reference|voucher|invoice|zip|rc)\b\.?$/i;
  function table(rows) {
    rows = rows.map(r => Array.from(r, x => String(x ?? '').trim())).filter(r => r.some(Boolean)); if (rows.length < 2) throw new Error('This file has no rows under its headings.');
    const full = r => r.filter(Boolean).length, w = Math.max(...rows.slice(0, 60).map(full)); let h = rows.slice(0, 25).findIndex(r => full(r) >= Math.max(1, w * .6) && r.filter(x => x && num(x) === null).length >= full(r) * .8); const made = h < 0; if (made) h = -1;
    const width = rows.reduce((a, r) => Math.max(a, r.length), 0), body = rows.slice(h + 1), seen = {}; if (!body.length) throw new Error('This file has no rows under its headings.'); let skipped = 0;
    const keep = body.filter(r => { if (/^(grand |sub ?)?totals?\b/i.test(r.find(Boolean)) && full(r) < w * .7) { skipped++; return false; } return true; }), cols = [];
    for (let j = 0; j < width; j++) {
      const raw = keep.map(r => r[j] || null), has = raw.filter(x => x !== null); let name = made ? '' : rows[h][j] || ''; if (!has.length && !name) continue; name = name.replace(/\s+/g, ' ') || 'Column ' + (j + 1); if (seen[name]) name += ' (' + ++seen[name] + ')'; else seen[name] = 1;
      const part = has.length > 4000 ? has.filter((_, i) => i % Math.ceil(has.length / 4000) === 0) : has, share = fn => part.length ? part.filter(x => fn(x) !== null).length / part.length : 0;
      const sep = x => /\d[-\/.]\d|[a-z]{3}/i.test(x) || /date/i.test(name) ? RX.date(x) ?? RX.date(x, true) : null, eu = part.some(x => /\d\.\d{3},\d{1,2}$|^\D*\d+,\d{1,2}$/.test(x)) && !part.some(x => /,\d{3}(\.|$)|\d\.\d{1,2}$/.test(x)), zero = part.filter(x => /^0\d{2,}$/.test(x)).length > part.length * .2;
      let mdy = 0, dmy = 0; for (const x of part) { const m = x.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.]\d{2,4}/); if (m) { if (+m[1] > 12) dmy++; if (+m[2] > 12) mdy++; } } const us = mdy > 0 && !dmy;
      const type = share(sep) >= .85 && !/amount|price|value|qty|quantity/i.test(name) ? 'date' : share(x => num(x, eu)) >= .85 && !zero && !IDS.test(name) ? 'num' : 'text'; const bad = [];
      const v = raw.map((x, i) => { if (x === null) return null; if (type === 'text') return x; const y = type === 'date' ? RX.date(x, us) : num(x, eu); if (y === null) bad.push([i, x]); return y; }); cols.push({ name, type, v, bad, us });
    }
    if (!cols.length) throw new Error('No columns were found in this file.'); return { n: keep.length, cols, skipped, made };
  }
  async function open(file) {
    if (/\.xls$/i.test(file.name)) throw new Error('This is an old Excel file (.xls). Open it in Excel, save it as .xlsx or CSV, and try again.');
    if (/\.xlsx$/i.test(file.name)) { const s = (await RX.xlsx(await file.arrayBuffer())).sort((a, b) => b.length - a.length); if (!s.length) throw new Error('The Excel file is empty.'); if (s[0].base) for (const r of s[0]) r.forEach((x, i) => { if (/^\d{5}$/.test(x)) r[i] = String(+x + s[0].base); }); return table(s[0]); }
    if (await HREAD.is(file)) return table((await HREAD.table(file)).rows); if (!/\.(csv|txt|tsv)$/i.test(file.name)) throw new Error('Choose a PDF, a picture, Excel (.xlsx) or CSV.'); return table(RX.csv(await file.text()));
  }

  /* ---------- basic statistics ---------- */
  function sum(a) { let c = 0, s = 0, whole = 0; let cents = true; for (const x of a) { if (cents) { const y = Math.round(x * 100); if (Math.abs(x * 100 - y) > 1e-4 || !Number.isSafeInteger(whole + y)) cents = false; else whole += y; } const t = s + x; c += Math.abs(s) >= Math.abs(x) ? s - t + x : x - t + s; s = t; } return cents ? whole / 100 : s + c; }
  const mean = a => sum(a.map(x => x)) / a.length, avg = a => { let m = 0, i = 0; for (const x of a) m += (x - m) / ++i; return m; };
  const variance = a => { const m = avg(a); let s = 0; for (const x of a) s += (x - m) ** 2; return a.length > 1 ? s / (a.length - 1) : 0; }, sd = a => Math.sqrt(variance(a));
  const sorted = a => Float64Array.from(a).sort(), quant = (s, q) => { const p = (s.length - 1) * q, i = Math.floor(p); return s[i] + (s[Math.min(i + 1, s.length - 1)] - s[i]) * (p - i); }, median = a => quant(sorted(a), .5);
  function lgam(x) { const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, .1208650973866179e-2, -.5395239384953e-5]; let y = x, t = x + 5.5; t -= (x + .5) * Math.log(t); let s = 1.000000000190015; for (const c of g) s += c / ++y; return -t + Math.log(2.5066282746310005 * s / x); }
  function ibeta(x, a, b) { // regularised incomplete beta, by continued fraction
    if (x <= 0) return 0; if (x >= 1) return 1; const f = Math.exp(lgam(a + b) - lgam(a) - lgam(b) + a * Math.log(x) + b * Math.log1p(-x)); if (x > (a + 1) / (a + b + 2)) return 1 - ibeta(1 - x, b, a);
    let c = 1, d = 1 - (a + b) * x / (a + 1); d = 1 / (Math.abs(d) < 1e-300 ? 1e-300 : d); let h = d; for (let m = 1; m < 5000; m++) { let k = m * (b - m) * x / ((a + 2 * m - 1) * (a + 2 * m)); d = 1 / (1 + k * d || 1e-300); c = 1 + k / c || 1e-300; h *= d * c; k = -(a + m) * (a + b + m) * x / ((a + 2 * m) * (a + 2 * m + 1)); d = 1 / (1 + k * d || 1e-300); c = 1 + k / c || 1e-300; const e = d * c; h *= e; if (Math.abs(e - 1) < 1e-14) break; } return f * h / a;
  }
  const tp = (t, df) => df > 0 ? ibeta(df / (df + t * t), df / 2, .5) : 1; // two-sided
  function line(x, y) { const n = x.length, mx = avg(x), my = avg(y); let xx = 0, xy = 0, yy = 0; for (let i = 0; i < n; i++) { xx += (x[i] - mx) ** 2; yy += (y[i] - my) ** 2; xy += (x[i] - mx) * (y[i] - my); } if (!xx || !yy) return null; const r = Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy))), b = xy / xx; return { n, r, b, a: my - b * mx, r2: r * r, p: n > 2 ? (r * r === 1 ? 0 : tp(r * Math.sqrt((n - 2) / (1 - r * r)), n - 2)) : 1 }; }
  function ranks(a) { const o = a.map((x, i) => [x, i]).sort((p, q) => p[0] - q[0]), r = []; for (let i = 0; i < o.length;) { let j = i; while (j < o.length && o[j][0] === o[i][0]) j++; for (let k = i; k < j; k++) r[o[k][1]] = (i + j + 1) / 2; i = j; } return r; }
  function welch(a, b) { const va = variance(a) / a.length, vb = variance(b) / b.length, d = avg(a) - avg(b); if (!(va + vb)) return { d, p: d ? 0 : 1 }; const t = d / Math.sqrt(va + vb), df = (va + vb) ** 2 / (va ** 2 / (a.length - 1) + vb ** 2 / (b.length - 1)); return { d, t, df, p: tp(t, df) }; }
  function rng(seed) { let s = seed >>> 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /* ---------- what is in the file ---------- */
  const has = c => c.v.filter(x => x !== null), uniq = c => new Set(has(c)).size;
  function roles(t) {
    const N = t.cols.filter(c => c.type === 'num'), X = t.cols.filter(c => c.type === 'text'), big = c => Math.abs(sum(has(c))), few = X.filter(c => { const u = uniq(c); return u > 1 && u < t.n * .75; });
    const amount = N.filter(c => /amount|amt|value|total|paid|cost|sales|debit|credit|balance|naira/i.test(c.name)).sort((a, b) => /unit|rate/i.test(a.name) - /unit|rate/i.test(b.name) || big(b) - big(a))[0] || [...N].sort((a, b) => big(b) - big(a))[0];
    return { amount, date: t.cols.find(c => c.type === 'date'), name: few.find(c => /supplier|customer|vendor|payee|beneficiar|client|name|party|borrower/i.test(c.name)) || [...few].sort((a, b) => uniq(b) - uniq(a))[0], id: X.find(c => has(c).length > t.n * .9 && uniq(c) >= has(c).length * .97 && (IDS.test(c.name) || uniq(c) === t.n)), groups: few.filter(c => uniq(c) <= Math.max(60, t.n / 4)) };
  }
  function profile(t) {
    return t.cols.map(c => {
      const v = has(c), o = { name: c.name, type: c.type, blank: t.n - v.length - c.bad.length, bad: c.bad.length, distinct: uniq(c), notes: [] };
      if (c.type === 'num' && v.length) { const s = sorted(v); Object.assign(o, { sum: sum(v), mean: mean(v), median: quant(s, .5), min: s[0], max: s[s.length - 1], sd: sd(v), neg: v.filter(x => x < 0).length, zero: v.filter(x => x === 0).length }); if (o.mean > 0 && o.median > 0 && o.mean / o.median > 3) o.notes.push('A few very large values pull the average up. The middle value is a better guide.'); if (o.neg && o.neg < v.length * .05) o.notes.push(o.neg + ' below zero'); }
      if (c.type === 'date' && v.length) { let a = Infinity, b = -Infinity; for (const x of v) { if (x < a) a = x; if (x > b) b = x; } o.min = a; o.max = b; if (c.us) o.notes.push('Read as month/day/year'); }
      if (c.type === 'text' && v.length) { const m = new Map(); v.forEach(x => m.set(x, (m.get(x) || 0) + 1)); o.top = [...m].sort((a, b) => b[1] - a[1]).slice(0, 3); }
      if (o.distinct === 1 && t.n > 1) o.notes.push('Same value in every row'); if (o.bad) o.notes.push(o.bad + ' could not be read as ' + (c.type === 'num' ? 'numbers' : 'dates') + ', for example "' + c.bad[0][1].slice(0, 24) + '"'); return o;
    });
  }

  /* ---------- cleaning: one thing written several ways, and repeated rows ---------- */
  const WORD = /\b(ltd|limited|plc|nig|nigeria|ent|enterprise|enterprises|co|company|and|the|mr|mrs|alhaji|malam|dr)\b/g;
  const print = s => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ɗ/g, 'd').replace(/ƙ/g, 'k').replace(/ɓ/g, 'b').replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  function spellings(c) {
    const m = new Map(); has(c).forEach(x => m.set(x, (m.get(x) || 0) + 1)); if (m.size > 6000) return []; const by = new Map(); for (const [x, n] of m) { const p = print(x), k = [...new Set(p.replace(WORD, ' ').split(' ').filter(Boolean))].sort().join(' ') || p; if (!k) continue; if (!by.has(k)) by.set(k, []); by.get(k).push([x, n]); }
    const K = [...by.keys()], up = new Map(K.map(k => [k, k])), root = k => { while (up.get(k) !== k) k = up.get(k); return k; }; let near = new Set(); const bl = new Map(); for (const k of K) { const b = k[0]; if (!bl.has(b)) bl.set(b, []); bl.get(b).push(k); }
    for (const L of bl.values()) if (L.length < 1500) for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j]; if (a.length < 6 || b.length < 6 || Math.abs(a.length - b.length) > 2 || a.replace(/\D/g, '') !== b.replace(/\D/g, '')) continue; if (edit(a, b) <= (Math.min(a.length, b.length) >= 12 ? 2 : 1)) { const x = root(a), y = root(b); if (x !== y) { up.set(x, y); } near.add(a); near.add(b); } }
    const g = new Map(); for (const k of K) { const r = root(k); if (!g.has(r)) g.set(r, { v: [], near: false }); g.get(r).v.push(...by.get(k)); if (near.has(k)) g.get(r).near = true; }
    return [...g.values()].filter(x => x.v.length > 1).map(x => ({ to: x.v.sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0][0], values: x.v, near: x.near })).sort((a, b) => a.near - b.near || b.values.length - a.values.length);
  }
  function edit(a, b, cap = 3) { let p = Array.from({ length: b.length + 1 }, (_, i) => i), pp; for (let i = 1; i <= a.length; i++) { const c = [i]; let lo = i; for (let j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); if (pp && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], pp[j - 2] + 1); lo = Math.min(lo, c[j]); } if (lo > cap) return lo; pp = p; p = c; } return p[b.length]; }
  function repeats(t, R = roles(t)) {
    const cols = t.cols.filter(c => c !== R.id), full = new Map(); for (let i = 0; i < t.n; i++) { const k = JSON.stringify(cols.map(c => c.v[i])); if (!full.has(k)) full.set(k, []); full.get(k).push(i); } const same = [...full.values()].filter(x => x.length > 1), near = [];
    if (R.amount && R.name && R.date) { const m = new Map(); for (let i = 0; i < t.n; i++) { const a = R.amount.v[i], n = R.name.v[i], d = R.date.v[i]; if (!a || !n || d === null) continue; const k = print(n).replace(WORD, '').replace(/\s+/g, ' ').trim() + '|' + a; if (!m.has(k)) m.set(k, []); m.get(k).push(i); } for (const g of m.values()) { g.sort((a, b) => R.date.v[a] - R.date.v[b]); for (let i = 1; i < g.length; i++) if (R.date.v[g[i]] - R.date.v[g[i - 1]] <= 10 && !same.some(s => s.includes(g[i]) && s.includes(g[i - 1]))) near.push([g[i - 1], g[i]]); } }
    return { same, near };
  }

  /* ---------- rules learned from the file, which can be changed and used again ---------- */
  const RULES = {
    filled: ['must not be blank', c => (x, i) => x !== null || c.bad.some(b => b[0] === i)], unique: ['must not repeat', c => { const m = new Map(); has(c).forEach(x => m.set(x, (m.get(x) || 0) + 1)); return x => x === null || m.get(x) === 1; }],
    between: ['must be between', (c, p) => x => x === null || x >= p[0] && x <= p[1]], positive: ['must be more than zero', () => x => x === null || x > 0], oneof: ['must be one of', (c, p) => { const s = new Set(p); return x => x === null || s.has(x); }],
    length: ['must have this many digits', (c, p) => x => x === null || /^\d+$/.test(x) && x.length === +p[0]], past: ['must not be in the future', (c, p) => x => x === null || x <= p[0]], readable: ['must be a real number or date', c => { const s = new Set(c.bad.map(b => b[0])); return (x, i) => !s.has(i); }]
  };
  const today = () => Math.floor(Date.now() / DAY);
  function learn(t) {
    const out = [], add = (c, k, p) => out.push({ col: c.name, k, p }); for (const c of t.cols) {
      const v = has(c), u = uniq(c); if (!v.length || t.n < 5) continue; if (v.length >= t.n * .9) add(c, 'filled'); if (c.bad.length) add(c, 'readable'); if (c.type === 'text' && v.length > t.n * .9 && u >= v.length * .95 && (IDS.test(c.name) || u === v.length) && t.n >= 20) add(c, 'unique');
      if (c.type === 'num' && v.filter(x => x > 0).length >= v.length * .97) add(c, 'positive'); if (c.type === 'date') add(c, 'past', [today()]);
      if (c.type === 'text') { const L = new Map(); v.forEach(x => { if (/^\d+$/.test(x)) L.set(x.length, (L.get(x.length) || 0) + 1); }); const top = [...L].sort((a, b) => b[1] - a[1])[0]; if (top && top[0] > 3 && top[1] >= v.length * .9) add(c, 'length', [top[0]]); const m = new Map(); v.forEach(x => m.set(x, (m.get(x) || 0) + 1)); const common = [...m].filter(x => x[1] >= Math.max(3, v.length * .01)); if (u <= 25 && t.n >= 50 && common.length >= 2 && common.reduce((a, x) => a + x[1], 0) >= v.length * .95) add(c, 'oneof', common.map(x => x[0])); }
    } return out;
  }
  function runRules(t, rules) { return rules.map(r => { const c = t.cols.find(c => c.name === r.col); if (!c || !RULES[r.k]) return { ...r, missing: true, fails: [] }; const ok = RULES[r.k][1](c, r.p || []), fails = []; c.v.forEach((x, i) => { if (!ok(x, i)) fails.push(i); }); return { ...r, fails }; }); }

  /* ---------- unusual rows: isolation forest, then the reason in words ---------- */
  function unusual(t, seed = 7) {
    const R = roles(t), F = [], put = (why, v) => { if (new Set(v).size > 1) F.push({ why, v }); }, lg = x => Math.sign(x) * Math.log1p(Math.abs(x)); if (t.n < 20) return { rows: [], used: [] };
    const zs = v => { const h = v.filter(x => x !== null), m = median(h), s = Math.max(median(h.map(x => Math.abs(x - m))) * 1.4826, sd(h) * .1, 1e-9); return v.map(x => x === null ? 0 : (x - m) / s); };
    /* each figure is judged against the same name when there are enough rows for it, and against the whole file when there are not */
    const own = new Map(); if (R.name) R.name.v.forEach((k, i) => { if (k !== null) (own.get(k) || own.set(k, []).get(k)).push(i); });
    for (const c of t.cols.filter(c => c.type === 'num')) {
      const h = has(c), m = h.length ? median(h) : 0; if (h.length < t.n * .5) continue; const z = zs(c.v.map(x => x === null ? null : lg(x))), to = Array(t.n).fill(null);
      if (R.name) for (const [k, I] of own) { const a = I.filter(i => c.v[i] !== null).map(i => lg(c.v[i])); if (a.length < 6) continue; const g = median(a), s = Math.max(median(a.map(x => Math.abs(x - g))) * 1.4826, .12); for (const i of I) if (c.v[i] !== null) { z[i] = (lg(c.v[i]) - g) / s; to[i] = [k, g]; } }
      const far = x => Math.round(x * 10) / 10; put(i => { if (!(Math.abs(z[i]) > (to[i] ? 4.5 : 3.5)) || c.v[i] === null) return ''; if (to[i]) { const r = Math.exp(Math.abs(lg(c.v[i])) - Math.abs(to[i][1])); return z[i] > 0 ? c.name + ' is about ' + far(r) + ' times what is normal for ' + to[i][0] : c.name + ' is far below what is normal for ' + to[i][0]; } return z[i] > 0 ? c.name + ' is ' + (m > 0 ? far(c.v[i] / m) + ' times the usual' : 'far above the usual') : c.name + ' is far below the usual'; }, z);
    }
    if (R.date) { const wd = R.date.v.map(d => d === null ? 0 : [0, 6].includes(day(d).getUTCDay()) ? 1 : 0), s = wd.reduce((a, x) => a + x, 0) / t.n; if (s > 0 && s < .12) put(i => wd[i] ? 'dated on a weekend, which is rare in this file' : '', wd.map(x => x * 4)); }
    for (const c of R.groups.slice(0, 5)) { const m = new Map(); has(c).forEach(x => m.set(x, (m.get(x) || 0) + 1)); if (m.size > t.n * .3) continue; const r = c.v.map(x => x === null ? 0 : Math.max(0, Math.log(t.n / m.size / m.get(x)))); put(i => c.v[i] !== null && m.get(c.v[i]) <= Math.max(1, t.n * .004) && m.get(c.v[i]) <= 2 ? '"' + c.v[i] + '" appears only ' + (m.get(c.v[i]) === 1 ? 'once' : 'twice') + ' under ' + c.name : '', r); }
    if (!F.length) return { rows: [], used: [] }; const rand = rng(seed), psi = Math.min(256, t.n), lim = Math.ceil(Math.log2(psi)), H = n => n > 2 ? 2 * (Math.log(n - 1) + .5772156649) - 2 * (n - 1) / n : n === 2 ? 1 : 0, dep = new Float64Array(t.n), T = 120;
    const grow = (idx, d) => { if (d >= lim || idx.length < 2) return { n: idx.length }; const o = F.map((_, i) => i); while (o.length) { const f = o.splice(Math.floor(rand() * o.length), 1)[0], v = F[f].v; let a = Infinity, b = -Infinity; for (const i of idx) { a = Math.min(a, v[i]); b = Math.max(b, v[i]); } if (a === b) continue; const c = a + rand() * (b - a); return { f, c, l: grow(idx.filter(i => v[i] < c), d + 1), r: grow(idx.filter(i => v[i] >= c), d + 1) }; } return { n: idx.length }; };
    for (let k = 0; k < T; k++) { const pick = new Set(); while (pick.size < psi) pick.add(Math.floor(rand() * t.n)); const tree = grow([...pick], 0); for (let i = 0; i < t.n; i++) { let q = tree, d = 0; while (q.l) { q = F[q.f].v[i] < q.c ? q.l : q.r; d++; } dep[i] += d + H(q.n); } }
    const out = []; for (let i = 0; i < t.n; i++) { const why = F.map(f => f.why(i)).filter(Boolean); if (why.length) out.push({ i, score: 2 ** (-dep[i] / T / H(psi)), why }); } return { rows: out.sort((a, b) => b.score - a.score || a.i - b.i), used: F.length };
  }

  /* ---------- first digits (Benford) ---------- */
  function benford(v) {
    const d = v.map(x => Math.abs(x)).filter(x => x > 0), s = sorted(d), two = d.length >= 1000, span = d.length ? Math.log10(quant(s, .99) / quant(s, .01)) : 0, lo = two ? 10 : 1, hi = two ? 99 : 9, n = Array(hi + 1).fill(0); for (const x of d) { const e = x.toExponential(12); n[two ? Math.floor(+(e[0] + e[2])) : +e[0]]++; }
    const rows = []; let mad = 0; for (let k = lo; k <= hi; k++) { const p = Math.log10(1 + 1 / k), o = n[k] / (d.length || 1), z = d.length ? Math.max(0, Math.abs(o - p) - 1 / (2 * d.length)) / Math.sqrt(p * (1 - p) / d.length) : 0; mad += Math.abs(o - p); rows.push({ k, p, o, n: n[k], z }); } mad /= rows.length; const L = two ? [.0012, .0018, .0022] : [.006, .012, .015];
    return { n: d.length, two, mad, rows, fits: d.length >= 300 && span >= 1.5, level: mad <= L[0] ? 0 : mad <= L[1] ? 1 : mad <= L[2] ? 2 : 3, odd: rows.filter(r => r.z > 3 && r.o > r.p).sort((a, b) => b.z - a.z) };
  }

  /* ---------- totals, links between columns, looking ahead ---------- */
  function totals(t, by, val, op = 'sum') { const g = new Map(), month = by.type === 'date'; for (let i = 0; i < t.n; i++) { const x = val ? val.v[i] : 1; if (x === null) continue; const k = by.v[i] === null ? '(blank)' : month ? iso(by.v[i]).slice(0, 7) : String(by.v[i]); (g.get(k) || g.set(k, []).get(k)).push(x); } const L = [...g].map(([k, a]) => ({ k, n: a.length, v: op === 'count' ? a.length : op === 'avg' ? mean(a) : op === 'max' ? a.reduce((x, y) => Math.max(x, y), -Infinity) : sum(a) })); return month ? L.sort((a, b) => a.k < b.k ? -1 : 1) : L.sort((a, b) => b.v - a.v); }
  function links(t) { const N = t.cols.filter(c => c.type === 'num' && uniq(c) > 4), out = []; for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) { const x = [], y = []; for (let k = 0; k < t.n; k++) if (N[i].v[k] !== null && N[j].v[k] !== null) { x.push(N[i].v[k]); y.push(N[j].v[k]); } if (x.length < 8) continue; const l = line(x, y), s = line(ranks(x), ranks(y)); if (l && s) out.push({ ...l, slope: l.b, a: N[i].name, b: N[j].name, rank: s.r, x, y }); } return out.sort((p, q) => Math.abs(q.rank) - Math.abs(p.rank)); }
  const M = {
    'last value': (y, h) => Array(h).fill(y[y.length - 1]), 'recent average': (y, h) => Array(h).fill(avg(y.slice(-6))),
    'same month last year': (y, h) => y.length < 12 ? null : Array.from({ length: h }, (_, i) => y[y.length - 12 + i % 12]),
    'trend and level': (y, h) => { if (y.length < 6) return null; const s = seas(y), z = y.map((v, i) => v - s[i % 12]), l = line(z.map((_, i) => i), z), b = l ? l.b / 2 : 0; let best, be = Infinity; for (let a = .05; a < 1; a += .05) { let L = z[0], e = 0; for (let i = 1; i < z.length; i++) { e += (z[i] - L) ** 2; L += a * (z[i] - L); } if (e < be) { be = e; best = [L, a]; } } const n = y.length; return Array.from({ length: h }, (_, i) => best[0] + b * (i + 1) + s[(n + i) % 12]); },
    'trend and season': (y, h) => { const n = y.length; if (n < 26) return null; const pos = y.every(v => v > 0), m1 = avg(y.slice(0, 12)), m2 = avg(y.slice(12, 24)); let best = null, be = Infinity; for (const mul of pos ? [0, 1] : [0]) for (const a of [.05, .15, .3, .5, .8]) for (const b of [.01, .05, .15]) for (const g of [.05, .2, .5]) { let L = m1, T = (m2 - m1) / 12, e = 0; const s = y.slice(0, 12).map((v, i) => mul ? v / (m1 + (i - 5.5) * T) : v - m1 - (i - 5.5) * T); L = m1 + 5.5 * T; for (let i = 12; i < n; i++) { const q = s[i % 12], f = mul ? (L + T) * q : L + T + q; e += (y[i] - f) ** 2; const P = L; L = a * (mul ? y[i] / (q || 1e-9) : y[i] - q) + (1 - a) * (L + T); T = b * (L - P) + (1 - b) * T; s[i % 12] = g * (mul ? y[i] / (L || 1e-9) : y[i] - L) + (1 - g) * q; } if (e < be) { be = e; best = { mul, L, T, s }; } } return Array.from({ length: h }, (_, i) => { const q = best.s[(n + i) % 12], z = best.L + best.T * (i + 1); return best.mul ? z * q : z + q; }); }
  };
  function seas(y) { const o = Array(12).fill(0); if (y.length < 24) return o; const n = y.length, d = [], c = Array(12).fill(0); for (let i = 6; i < n - 6; i++) { let s = (y[i - 6] + y[i + 6]) / 2; for (let j = i - 5; j <= i + 5; j++) s += y[j]; d.push([i % 12, y[i] - s / 12]); } d.forEach(([k, v]) => { o[k] += v; c[k]++; }); for (let k = 0; k < 12; k++) o[k] = c[k] ? o[k] / c[k] : 0; const m = avg(o), noise = sd(d.map(([k, v]) => v - o[k])), size = sd(o); return size < noise * .8 ? Array(12).fill(0) : o.map(v => v - m); }
  function forecast(y, h = 6) { // every method is tried on months it has not seen; the closest one is used
    const n = y.length; if (n < 8) return null; const from = Math.max(6, Math.min(n - 3, n > 30 ? n - 12 : Math.ceil(n * .6))), T = {}; for (const [k, fn] of Object.entries(M)) { const e = []; let ok = true; for (let o = from; o < n && ok; o++) { const p = fn(y.slice(0, o), Math.min(3, n - o)); if (!p || p.some(v => !isFinite(v))) { ok = false; break; } p.forEach((v, i) => e.push([i, Math.abs(v - y[o + i])])); } if (ok && e.length) T[k] = { mae: avg(e.map(x => x[1])), e }; }
    const best = Object.entries(T).sort((a, b) => a[1].mae - b[1].mae)[0], f = M[best[0]](y, h), er = sorted(best[1].e.filter(x => x[0] === 0).map(x => x[1])), q = quant(er, .8), all = sorted(best[1].e.map(x => x[1])), q2 = Math.max(q, quant(all, .8)); const base = avg(y.slice(from).map(Math.abs));
    return { method: best[0], f, lo: f.map((v, i) => v - q2 * Math.sqrt(1 + i / 3)), hi: f.map((v, i) => v + q2 * Math.sqrt(1 + i / 3)), miss: base ? best[1].mae / base : null, tried: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, base ? v.mae / base : v.mae])), tests: best[1].e.length };
  }
  function monthly(t, dc, val) { const g = new Map(); let hi = -Infinity; for (let i = 0; i < t.n; i++) { const d = dc.v[i], x = val.v[i]; if (d === null || x === null) continue; hi = Math.max(hi, d); const k = iso(d).slice(0, 7); (g.get(k) || g.set(k, []).get(k)).push(x); } if (!g.size) return { m: [], y: [], cut: '' }; const ks = [...g.keys()].sort(), m = []; let [Y, Mo] = ks[0].split('-').map(Number); const last = ks[ks.length - 1]; for (let i = 0; i < 1200; i++) { const k = Y + '-' + String(Mo).padStart(2, '0'); m.push(k); if (k === last) break; if (++Mo > 12) { Mo = 1; Y++; } } let cut = ''; const e = day(hi), end = new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth() + 1, 0)).getUTCDate(); if (m.length > 8 && e.getUTCDate() < end - 5) cut = m.pop(); return { m, y: m.map(k => sum(g.get(k) || [])), cut }; }

  /* ---------- two versions of one list ---------- */
  function compare(A, B, key, tol = 0) {
    const kc = [A.cols.find(c => c.name === key), B.cols.find(c => c.name.toLowerCase() === key.toLowerCase())]; if (!kc[0] || !kc[1]) throw new Error('Both files need a column called "' + key + '".'); const norm = x => x === null ? null : String(x).trim().toLowerCase(), map = (T, c) => { const m = new Map(), dup = new Set(); let blank = 0; c.v.forEach((x, i) => { const k = norm(x); if (k === null) { blank++; return; } if (m.has(k)) dup.add(k); else m.set(k, i); }); return { m, dup, blank }; }, a = map(A, kc[0]), b = map(B, kc[1]);
    const pairs = A.cols.filter(c => c !== kc[0]).map(c => [c, B.cols.find(d => d.name.toLowerCase() === c.name.toLowerCase())]).filter(p => p[1]), only = (T, U, c) => T.cols.filter(x => !U.cols.some(d => d.name.toLowerCase() === x.name.toLowerCase())).map(x => x.name); const changed = [], byCol = {}; let same = 0;
    for (const [k, i] of a.m) { if (!b.m.has(k) || a.dup.has(k) || b.dup.has(k)) continue; const j = b.m.get(k), ch = []; for (const [c, d] of pairs) { const x = c.v[i], y = d.v[j], eq = x === y || x !== null && y !== null && (c.type === 'num' && d.type === 'num' ? Math.abs(x - y) <= tol + 1e-9 : c.type === d.type ? c.type === 'text' && String(x).trim() === String(y).trim() : norm(x) === norm(y)); if (!eq) { ch.push({ col: c.name, type: c.type, from: x, to: y }); const q = byCol[c.name] ??= { n: 0, diff: 0 }; q.n++; if (c.type === 'num' && d.type === 'num') q.diff += (y ?? 0) - (x ?? 0); } } if (ch.length) changed.push({ key: kc[0].v[i], i, j, ch }); else same++; }
    return { same, changed, byCol, gone: [...a.m].filter(([k]) => !b.m.has(k)).map(x => x[1]), added: [...b.m].filter(([k]) => !a.m.has(k)).map(x => x[1]), dupA: [...a.dup], dupB: [...b.dup], blank: a.blank + b.blank, onlyA: only(A, B), onlyB: only(B, A), compared: pairs.map(p => p[0].name) };
  }

  /* ---------- audit sampling by money value ---------- */
  const binom = (k, n, p) => k >= n ? 1 : k < 0 ? 0 : 1 - ibeta(p, k + 1, n - k); // chance of k or fewer
  function upper(k, n, conf) { if (k >= n) return 1; let a = 0, b = 1; for (let i = 0; i < 100; i++) { const m = (a + b) / 2; if (binom(k, n, m) > 1 - conf) a = m; else b = m; } return (a + b) / 2; }
  function size(tolerable, expected, conf) { if (!(tolerable > 0 && tolerable < 1) || !(expected >= 0) || expected >= tolerable) throw new Error('The error you expect must be smaller than the error you can accept.'); for (let n = 1; n <= 20000; n++) if (binom(Math.ceil(n * expected - 1e-9), n, tolerable) <= 1 - conf + 1e-12) return n; throw new Error('This needs more than 20,000 items. Accept a larger error or expect a smaller one.'); }
  function draw(v, n, seed) { const idx = v.map((x, i) => i).filter(i => v[i] > 0), total = sum(idx.map(i => v[i])), step = total / n, pick = new Map(), start = rng(seed)() * step; let run = 0, k = 0; for (const i of idx) { const from = run; run += v[i]; if (v[i] >= step) { pick.set(i, 'all'); } while (start + k * step < run - 1e-9) { if (start + k * step >= from - 1e-9 && !pick.has(i)) pick.set(i, 'hit'); k++; if (k > n + 2) break; } } return { step, total, start, items: [...pick].map(([i, why]) => ({ i, book: v[i], why })), left: v.filter(x => x !== null && x <= 0).length }; }
  function judge(d, seen, conf, tolerable) { const S = d.items.filter(x => x.why === 'hit'), Tp = d.items.filter(x => x.why === 'all'), base = d.total - sum(Tp.map(x => x.book)), n = S.length, er = x => { const a = seen[x.i]; return a === undefined || a === null ? 0 : x.book - a; }, known = sum(Tp.map(er).filter(e => e > 0)), taint = S.map(x => er(x) / x.book).filter(t => t > 0).map(t => Math.min(1, t)).sort((a, b) => b - a), under = d.items.filter(x => er(x) < 0); let p = n ? upper(0, n, conf) : 0, ub = p; taint.forEach((t, j) => { const q = upper(j + 1, n, conf); ub += (q - p) * t; p = q; }); const likely = known + (n ? taint.reduce((a, t) => a + t, 0) / n * base : 0), most = known + (n ? ub * base : 0); return { likely, most, limit: tolerable * d.total, ok: most <= tolerable * d.total, errors: taint.length + Tp.filter(x => er(x) > 0).length, under, known, n: d.items.length }; }

  /* ---------- money maths ---------- */
  const pmt = (rate, n, pv) => rate ? pv * rate / -Math.expm1(-n * Math.log1p(rate)) : pv / n;
  function loan(pv, year, months, fee = 0, flat = false) { // whole kobo; the last payment clears the balance exactly
    let b = Math.round(pv * 100); const r = year / 12, P = b, rows = [], each = flat ? Math.round((P + P * r * months) / months) : Math.round(pmt(r, months, P)); let ti = 0; const fl = Math.round(P * r); for (let i = 1; i <= months; i++) { let int = flat ? fl : Math.round(b * r), pay = i === months ? b + int : Math.min(each, b + int); const pr = pay - int; b -= pr; ti += int; rows.push({ i, pay: pay / 100, int: int / 100, pr: pr / 100, bal: b / 100 }); } const got = P - Math.round(fee * 100), m = irr([got, ...rows.map(x => -Math.round(x.pay * 100))]); return { each: each / 100, interest: ti / 100, total: (ti + P) / 100, rows, month: m.rate, true: m.rate === null ? null : (1 + m.rate) ** 12 - 1 };
  }
  const npv = (r, cf) => cf.reduceRight((a, c) => a / (1 + r) + c, 0);
  function irr(cf) { const s = cf.filter(x => x).map(Math.sign), flips = s.filter((x, i) => i && x !== s[i - 1]).length; if (!flips) return { rate: null, flips }; const G = []; for (let r = -.95; r < 10; r += r < 1 ? .01 : .1) G.push(r); const roots = []; for (let i = 1; i < G.length; i++) { let a = G[i - 1], b = G[i], fa = npv(a, cf); if (fa === 0) { roots.push(a); continue; } if (fa * npv(b, cf) >= 0) continue; for (let k = 0; k < 200; k++) { const m = (a + b) / 2, fm = npv(m, cf); if (fa * fm <= 0) b = m; else { a = m; fa = fm; } } roots.push((a + b) / 2); } return { rate: roots.length ? roots.sort((a, b) => Math.abs(a) - Math.abs(b))[0] : null, flips, many: roots.length > 1 }; }
  return { num, table, open, iso, day, sum, mean, avg, sd, median, quant, sorted, tp, ibeta, line, ranks, welch, has, uniq, roles, profile, print, spellings, edit, repeats, RULES, learn, runRules, unusual, benford, totals, links, forecast, monthly, compare, binom, upper, size, draw, judge, pmt, loan, npv, irr, rng };
})();
