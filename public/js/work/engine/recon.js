// Written by tools/suites/build.mjs from the applications in public/suite. Change it there, not here.
/* HAIDAR reconciliation engine. Money is whole kobo, never decimals. Same files in, same answer out.
   Every line ends in exactly one place, so the difference between bank and books can be proved to the kobo.
   Methods (written fresh here): evidence scoring as in Fellegi-Sunter record linkage (Splink), Jaro-Winkler
   names (Moov Watchman), staged passes with reservations and a proof (bank-reconciliation-engine),
   chance check on group matches (yoraito-recon). */
const RX = (() => {
  const DAY = 864e5, MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

  /* ---------- names and references ---------- */
  const STOP = new Set('NIP TRF TRSF TRANSFER TO FRM FROM PAYMENT PAYMENTS PAY PAID RECEIPT CR DR INV INVOICE LTD LIMITED PLC NIG NIGERIA AND THE OF FOR BY PV RV FT REF CHQ CHEQUE MOB MOBILE WEB NXG ONLINE INTERNET BANKING USSD NEFT RTGS BEING IFO VIA ACCT TRANSACTION REVERSAL REVERSED RVSL REV NO MR MRS ALH ALHAJI HAJIYA'.split(' '));
  const plain = s => String(s || '').toUpperCase().replace(/[ƘƁƊƳ]/g, c => ({ 'Ƙ': 'K', 'Ɓ': 'B', 'Ɗ': 'D', 'Ƴ': 'Y' }[c])).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const words = s => [...new Set(plain(s).replace(/['’]/g, '').replace(/[^A-Z]+/g, ' ').split(' ').filter(w => w.length > 1 && !STOP.has(w)))];
  const REVERSED = /\b(REVERSAL|REVERSED|REVERSE|RVSL|RVRSL|REV|RETURNED|RTN|FAILED)\b/;
  const FEE = /\b(CHARGES?|FEES?|LEVY|EMTL|STAMP DUTY|VAT|SMS|COT|COMMISSION|MAINTENANCE|CARD ISSUANCE|TOKEN)\b/;
  function codes(r) {
    const out = new Set(), D = plain(r.desc), F = plain(r.ref), whole = String(Math.round(Math.abs(r.amt) / 100));
    const add = (raw, chq) => {
      const seg = raw.split(/[^A-Z0-9]+/).filter(Boolean).map(x => x.replace(/^([A-Z]*)0+(?=\d)/, '$1'));
      let c = seg.join('').replace(/^(CHEQUE|CHECK|CHQ|CK)(NO)?/, 'CHQ');
      const d = (c.match(/\d+/g) || []).join('');
      if (!d || d.length < 3 || d === whole) return;
      if (/^\d+$/.test(c)) { if (/^(19|20)\d\d$/.test(c) || /^20\d\d[01]\d[0-3]\d$/.test(c)) return; if (chq) c = 'CHQ' + c; else if (c.length < 5) return; }
      out.add(c); if (/^\d{5,}$/.test(d) && !/^\d+$/.test(c)) out.add('#' + d); else if (/^\d+$/.test(c)) out.add('#' + c);
    };
    const chq = /\b(CHQ|CHEQUE)\b/.test(D + ' ' + F);
    if (/\d/.test(F)) add(F.trim(), chq);
    for (const m of D.match(/\b(?:CHEQUE|CHQ|[A-Z]{1,6})?[ \-\/]?(?:NO\.? ?)?\d[\dA-Z]*(?:[-\/]\d+)*/g) || []) {
      const t = m.trim(); if (/^(INV|INVOICE|NO)\b/.test(t) || /^[A-Z]+ \d/.test(t) && !/^(CHQ|CHEQUE|PV|RV|FT)\b/.test(t)) { const n = t.match(/\d[\dA-Z\-\/]*$/)[0]; if (n.replace(/\D/g, '').length >= 6) add(n, false); } else add(t, chq);
    }
    return out;
  }
  function jw(a, b) {
    if (a === b) return 1; const n = a.length, m = b.length, w = Math.max(0, (Math.max(n, m) >> 1) - 1), A = new Uint8Array(n), B = new Uint8Array(m); let c = 0;
    for (let i = 0; i < n; i++) for (let j = Math.max(0, i - w); j < Math.min(m, i + w + 1); j++) if (!B[j] && a[i] === b[j]) { A[i] = B[j] = 1; c++; break; }
    if (!c) return 0; let k = 0, t = 0; for (let i = 0; i < n; i++) if (A[i]) { while (!B[k]) k++; if (a[i] !== b[k]) t++; k++; }
    const s = (c / n + c / m + (c - t / 2) / c) / 3; let p = 0; while (p < 4 && a[p] && a[p] === b[p]) p++; return s + p * .1 * (1 - s);
  }
  const alike = (x, y) => x === y ? 1 : Math.min(x.length, y.length) >= 2 && (x.startsWith(y) || y.startsWith(x)) ? .96 : Math.min(x.length, y.length) >= 4 ? jw(x, y) : 0;

  /* ---------- best overall pairing (Hungarian method) ---------- */
  function assign(W) { // W[i][j] = gain; returns j for each i or -1. Gains of 0 mean "leave alone".
    const n = Math.max(W.length, W[0].length), u = new Float64Array(n + 1), v = new Float64Array(n + 1), p = new Int32Array(n + 1), way = new Int32Array(n + 1);
    const cost = (i, j) => -((W[i] && W[i][j]) || 0);
    for (let i = 1; i <= n; i++) {
      p[0] = i; let j0 = 0; const minv = new Float64Array(n + 1).fill(Infinity), used = new Uint8Array(n + 1);
      do {
        used[j0] = 1; const i0 = p[j0]; let d = Infinity, j1 = 0;
        for (let j = 1; j <= n; j++) if (!used[j]) { const c = cost(i0 - 1, j - 1) - u[i0] - v[j]; if (c < minv[j]) { minv[j] = c; way[j] = j0; } if (minv[j] < d) { d = minv[j]; j1 = j; } }
        for (let j = 0; j <= n; j++) if (used[j]) { u[p[j]] += d; v[j] -= d; } else minv[j] -= d;
        j0 = j1;
      } while (p[j0]);
      do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
    }
    const out = Array(W.length).fill(-1); for (let j = 1; j <= n; j++) if (p[j] <= W.length && j <= W[0].length && W[p[j] - 1][j - 1] > 0) out[p[j] - 1] = j - 1; return out;
  }

  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
  const sum = a => a.reduce((t, x) => t + x.amt, 0);
  /* Find rows that add up to t exactly. Fewest parts first; also reports whether another answer exists. */
  function subset(t, C, max = 8) {
    t = Math.abs(t); const c = C.map(r => [Math.abs(r.amt), r]).filter(x => x[0] < t).sort((a, b) => b[0] - a[0] || a[1].date - b[1].date).slice(0, 28), n = c.length;
    const tail = Array(n + 1).fill(0); for (let i = n - 1; i >= 0; i--) tail[i] = tail[i + 1] + c[i][0];
    let budget = 250000; const g = c.reduce((a, x) => gcd(a, x[0]), t) || 1; let ways = 0;
    for (let k = 2; k <= Math.min(max, n); k++) {
      const found = [], keys = new Set(), pick = [];
      const go = (i, left, need) => {
        if (found.length > 1 || --budget < 0) return; if (!need) { if (!left) { const key = pick.map(x => x[0]).join(); if (!keys.has(key)) { keys.add(key); found.push(pick.map(x => x[1])); } else found.same = true; } return; }
        for (let j = i; j <= n - need; j++) { if (c[j][0] > left) continue; if (tail[j] < left || c[j][0] * need < left) return; pick.push(c[j]); go(j + 1, left - c[j][0], need - 1); pick.pop(); }
      };
      let comb = 1; for (let i = 0; i < k; i++) comb = comb * (n - i) / (i + 1); ways += comb;
      go(0, t, k); if (found.length) return { rows: found[0], only: found.length === 1 && !found.same && budget > 0, chance: k === n ? 0 : ways * g / t }; if (budget < 0) return null;
    }
    return null;
  }

  /* ---------- the built-in engine ---------- */
  function match(bank, books, opt = {}) {
    const done = new Set(), pairs = [], maybe = [], diffs = [], all = [...bank, ...books], N = Math.max(all.length, 2), side = new Map();
    bank.forEach(x => side.set(x, 'b')); books.forEach(x => side.set(x, 'k'));
    const free = x => !done.has(x), pair = (ks, bs, how, conf, x = {}) => { ks.forEach(r => done.add(r)); bs.forEach(r => done.add(r)); pairs.push({ ks, bs, how, conf, ...x }); };
    const df = new Map(), W = new Map(), K = new Map(), at = { b: new Map(), k: new Map() };
    for (const r of all) { const w = words((r.party ? r.party + ' ' : '') + r.desc), c = codes(r); W.set(r, w); K.set(r, c); for (const t of w) df.set(t, (df.get(t) || 0) + 1); const m = at[side.get(r)]; for (const t of c) { if (!m.has(t)) m.set(t, []); m.get(t).push(r); } }
    const idf = t => Math.log2(N / (df.get(t) || 1));
    const MANY = 12, usable = c => { const b = at.b.get(c), k = at.k.get(c); return !!b && !!k && b.length <= MANY && k.length <= MANY; };
    const held = new Set(); for (const r of all) for (const c of K.get(r)) if (usable(c)) { held.add(r); break; }
    const shared = (a, b) => { if (!held.has(a) || !held.has(b)) return null; for (const c of K.get(a)) if (K.get(b).has(c) && ((at.b.get(c) || []).length <= MANY && (at.k.get(c) || []).length <= MANY)) return c; return null; };
    const clash = (a, b) => { for (const x of K.get(a)) { const p = x.match(/^[A-Z]+/); if (!p || p[0] === 'FT') continue; for (const y of K.get(b)) { const q = y.match(/^[A-Z]+/); if (q && q[0] === p[0] && x !== y) return true; } } return false; };
    const memo = new Map(), SAME = .72;
    const name = (a, b) => { // { s: how alike 0..1, bits } or null when one side carries no name
      const A = W.get(a), B = W.get(b); if (!A.length || !B.length) return null; const key = A.join(' ') + '|' + B.join(' '); if (memo.has(key)) return memo.get(key);
      const [x, y] = A.length <= B.length ? [A, B] : [B, A]; let hit = 0, miss = 0, top = 0; const taken = new Set();
      for (const t of x) { let m = 0, who = null; for (const v of y) { if (taken.has(v)) continue; const s = alike(t, v); if (s > m) { m = s; who = v; } } const w = Math.max(.3, idf(t)); if (m >= .9) { taken.add(who); hit += w * m; top = Math.max(top, Math.min(idf(t), idf(who))); } else miss += w; }
      let other = 0; for (const v of y) if (!taken.has(v)) other += Math.max(.3, idf(v)); // words left over on both sides mean two different names
      const s = hit ? hit / (hit + Math.min(miss, other)) : 0, r = { s, bits: s >= SAME ? Math.min(6, Math.max(1, top)) * s : s >= .35 ? -1.5 : -4 }; if (memo.size > 2e5) memo.clear(); memo.set(key, r); return r;
    };

    /* what you already decided */
    const byId = new Map(all.map(r => [r.id, r])), apart = new Set(opt.apart || []), key = (ks, bs) => ks.map(x => x.id).sort() + '|' + bs.map(x => x.id).sort();
    for (const d of opt.same || []) { const ks = d.k.map(i => byId.get(i)), bs = d.b.map(i => byId.get(i)); if ([...ks, ...bs].every(x => x && free(x)) && sum(ks) === sum(bs)) pair(ks, bs, d.how || 'You confirmed this match', 100, { you: true }); }

    /* sent back by the bank, or cancelled in the books: they cancel out on one side */
    const undone = [];
    for (const [rows, s] of [[bank, 'b'], [books, 'k']]) {
      const by = new Map(); for (const r of rows) if (free(r)) { if (!by.has(r.amt)) by.set(r.amt, []); by.get(r.amt).push(r); }
      for (const r of rows) { if (!free(r) || !REVERSED.test(plain(r.desc))) continue; let best = null, bs = -1;
        for (const o of by.get(-r.amt) || []) { if (!free(o) || o === r || REVERSED.test(plain(o.desc)) || r.date - o.date < 0 || r.date - o.date > 10) continue; const c = shared(r, o) || [...K.get(r)].some(x => K.get(o).has(x)), n = name(r, o); if (!c && n && n.s < .5) continue; const v = (c ? 10 : 0) + (n ? n.s * 3 : 0) - (r.date - o.date) * .2; if (v > bs) { bs = v; best = o; } }
        if (best) { pair(s === 'k' ? [best, r] : [], s === 'b' ? [best, r] : [], s === 'b' ? 'Sent and returned by the bank' : 'Recorded and cancelled in the books', 97, { undone: true }); if (s === 'b') undone.push([best, r]); } }
    }

    /* learn how long the bank normally takes, from entries that share a reference */
    const lagN = new Map(); let anchors = 0; const byAmt = new Map();
    for (const b of bank) if (free(b)) { if (!byAmt.has(b.amt)) byAmt.set(b.amt, [[], []]); byAmt.get(b.amt)[0].push(b); }
    for (const k of books) if (free(k) && byAmt.has(k.amt)) byAmt.get(k.amt)[1].push(k);
    for (const [bs, ks] of byAmt.values()) if (bs.length <= 30 && ks.length <= 30) for (const k of ks) for (const b of bs) if (held.has(k) && shared(k, b)) { const d = b.date - k.date; lagN.set(d, (lagN.get(d) || 0) + 1); anchors++; }
    const prior = d => d >= 0 ? (d < 1 ? .34 : d < 2 ? .24 : d < 3 ? .12 : d < 4 ? .08 : d < 6 ? .035 : d < 11 ? .012 : d < 31 ? .002 : .0002) : (d > -2 ? .03 : d > -4 ? .01 : d > -8 ? .002 : .0002);
    const dates = all.map(r => r.date); let lo = Infinity, hi = -Infinity; for (const d of dates) { if (d < lo) lo = d; if (d > hi) hi = d; } const span = Math.min(60, Math.max(14, hi - lo + 1));
    const lag = d => Math.max(-6, Math.min(5, Math.log2(((lagN.get(d) || 0) + 12 * prior(d)) / (anchors + 12) * span)));
    const sig = a => { const s = String(Math.abs(a)).replace(/0+$/, '').length; return s > 3 ? Math.min(3, (s - 3) * .6) : 0; };
    const bits = (k, b, fb) => { const c = shared(k, b), n = name(k, b); let s = 3 - Math.log2(fb) + lag(b.date - k.date) + sig(k.amt) + (n ? n.bits : -1.5);
      if (c) s += 9; else { if (held.has(k) || held.has(b)) s -= 4; if (clash(k, b)) s -= 5; } return { s, c, n }; };
    const pct = s => Math.max(50, Math.min(99, Math.round(100 / (1 + 2 ** -s)))), days = d => d === 0 ? 'same day' : Math.abs(d) + ' day' + (Math.abs(d) > 1 ? 's' : '') + (d > 0 ? ' later' : ' earlier') + ' at the bank';

    /* one to one: best overall pairing among equal amounts */
    const OK = 3, LOOK = -1;
    for (const [amt, [bs0, ks0]] of byAmt) {
      const bs = bs0.filter(free), ks = ks0.filter(free); if (!bs.length || !ks.length) continue;
      const big = ks.length * bs.length > 3600, M = ks.map(k => bs.map(b => { const d = b.date - k.date; if (big && (d < -3 || d > 7) && !shared(k, b)) return null; return apart.size && apart.has(k.id + '|' + b.id) ? null : bits(k, b, bs.length); })); let got;
      if (Math.max(ks.length, bs.length) <= 60) got = assign(M.map(r => r.map(x => x ? Math.max(0, x.s - LOOK) : 0)));
      else { got = Array(ks.length).fill(-1); const L = [], ub = new Set(); M.forEach((r, i) => r.forEach((x, j) => { if (x && x.s > LOOK) L.push([x.s, i, j]); })); L.sort((a, b) => b[0] - a[0] || a[1] - b[1] || a[2] - b[2]); for (const [, i, j] of L) if (got[i] < 0 && !ub.has(j)) { got[i] = j; ub.add(j); } }
      const taken = new Set(got), lone = M.map((q, i) => i).filter(i => got[i] < 0);
      got.forEach((j, i) => { if (j < 0) return; const k = ks[i], b = bs[j], x = M[i][j], gap = days(b.date - k.date);
        const rival = M[i].findIndex((y, q) => q !== j && y && !y.c === !x.c && y.s > x.s - 1 && (bs[q].desc !== b.desc || bs[q].date !== b.date)), riv2 = lone.findIndex(q => M[q][j] && !M[q][j].c === !x.c && M[q][j].s > x.s - 1);
        const how = x.c ? 'Same reference and amount, ' + gap : x.n && x.n.s >= SAME ? 'Same amount and name, ' + gap : 'Same amount, ' + gap + (x.n && x.n.s < .35 ? ', but the names differ' : '');
        if (x.s < OK || !x.c && x.n && x.n.s < .35) { maybe.push({ ks: [k], bs: [b], conf: pct(x.s), how }); return; }
        const unsure = rival >= 0 && !taken.has(rival) || riv2 >= 0;
        pair([k], [b], how + (unsure ? '; another entry has the same amount' : rival >= 0 ? '; ' + ks.length + ' entries share this amount' : ''), x.c ? 100 : unsure ? Math.min(74, pct(x.s)) : pct(x.s), unsure ? { check: true } : {}); });
    }

    /* one to many, many to one, many to many */
        const groups = (T, O, s) => {
      const L = new Map(); for (const o of O) if (free(o)) { const q = Math.sign(o.amt) + ':' + o.date; if (!L.has(q)) L.set(q, []); L.get(q).push(o); }
      for (const t of T.filter(free).sort((a, b) => Math.abs(b.amt) - Math.abs(a.amt) || a.date - b.date)) {
        if (!free(t)) continue; const seen = new Set(); for (let d = -3; d <= 7; d++) for (const o of L.get(Math.sign(t.amt) + ':' + (s === 'k' ? t.date + d : t.date - d)) || []) seen.add(o);
        for (const c of K.get(t)) if (usable(c)) for (const o of at[s === 'k' ? 'b' : 'k'].get(c)) seen.add(o); const near_ = [...seen].filter(o => free(o) && Math.sign(o.amt) === Math.sign(t.amt) && Math.abs(o.amt) < Math.abs(t.amt));
        if (near_.length < 2) continue; const put = (rows, how, conf) => { const ks = s === 'k' ? [t] : rows, bs = s === 'k' ? rows : [t]; if (apart.has(key(ks, bs))) return; pair(ks, bs, how, conf); }, say = n => s === 'k' ? 'Paid in ' + n + ' parts at the bank' : n + ' book entries paid as one at the bank';
        const code = near_.filter(o => shared(t, o)); if (code.length > 1 && sum(code) === t.amt) { put(code, say(code.length) + ', same reference', 99); continue; }
        const named = near_.filter(o => { if (shared(t, o)) return true; if (held.has(o) && [...K.get(o)].some(c => usable(c) && at[side.get(t)].get(c).some(free))) return false; const n = name(t, o); return n && n.s >= SAME; });
        if (named.length > 1) { const same = named.every(p => p.date === named[0].date) ? named : []; if (same.length > 1 && sum(same) === t.amt) { put(same, say(same.length), 95); continue; }
          const r = subset(t.amt, named); if (r) { const ds = r.rows.map(x => x.date), wide = Math.max(...ds) - Math.min(...ds) > (s === 'k' ? 3 : 1); if (r.only && r.chance < .005 && !wide) { put(r.rows, say(r.rows.length), Math.round(95 - r.chance * 1000)); continue; } maybe.push({ ks: s === 'k' ? [t] : r.rows, bs: s === 'k' ? r.rows : [t], conf: 60, how: say(r.rows.length) + (r.only ? ', but it could be chance' : ', but other combinations also fit') }); continue; } }
        const day = near_.filter(o => o.date === t.date && !held.has(o)); if (day.length > 1 && day.length <= 40 && sum(day) === t.amt) { if (!W.get(t).length && day.every(o => W.get(o).join() === W.get(day[0]).join())) { put(day, say(day.length) + ', the whole day added up', 88); continue; } maybe.push({ ks: s === 'k' ? [t] : day, bs: s === 'k' ? day : [t], conf: 70, how: say(day.length) + ', but the names differ' }); continue; }
        const soft = near_.filter(o => !W.get(o).length && !held.has(o)); if (named.length && soft.length && named.length + soft.length > 1) { const r = subset(t.amt, named.concat(soft), 4); if (r && r.only && r.chance < .02 && r.rows.some(o => named.includes(o))) { maybe.push({ ks: s === 'k' ? [t] : r.rows, bs: s === 'k' ? r.rows : [t], conf: 68, how: say(r.rows.length) + ', but a part has no name' }); continue; } }
        if (near_.length <= 14) { const r = subset(t.amt, near_.filter(o => !held.has(o)), 4); if (r && r.only && r.chance < .02) maybe.push({ ks: s === 'k' ? [t] : r.rows, bs: s === 'k' ? r.rows : [t], conf: 65, how: say(r.rows.length) + ', but the names differ' }); }
      }
    };
    groups(books, bank, 'k'); groups(bank, books, 'b');
    const daily = rows => { const m = new Map(); for (const x of rows) { if (!m.has(x.date)) m.set(x.date, []); m.get(x.date).push(x); } return (d, a, z) => { const out = []; for (let i = a; i <= z; i++) for (const x of m.get(d + i) || []) out.push(x); return out; }; };
    { const LK = books.filter(free), inB = daily(bank.filter(free)), inK = daily(LK), kin = (a, b) => { const n = name(a, b); return !!n && n.s >= .8; }; const tried = new Set(); for (const k of LK) { if (tried.has(k)) continue; const B = inB(k.date, -3, 7).filter(b => Math.sign(b.amt) === Math.sign(k.amt) && kin(k, b)); if (B.length < 2) continue;
      const Ks = inK(k.date, -3, 3).filter(o => Math.sign(o.amt) === Math.sign(k.amt) && (o === k || kin(k, o))); if (Ks.length > 1 && Ks.length <= 12 && B.length <= 12 && sum(Ks) === sum(B)) { Ks.forEach(o => tried.add(o)); maybe.push({ ks: Ks, bs: B, conf: 72, how: Ks.length + ' book entries equal ' + B.length + ' bank entries with the same name' }); } } }

    /* same payment, different amount */
    const digits = a => String(Math.abs(a)).replace(/0+$/, ''), swap = (a, b) => { const x = String(Math.abs(a)), y = String(Math.abs(b)); return x.length === y.length && x !== y && (Math.abs(a) - Math.abs(b)) % 9 === 0 && [...x].sort().join() === [...y].sort().join(); };
    { const C = [], inB = daily(bank.filter(free)); for (const k of books.filter(free)) { const near = new Set(inB(k.date, -3, 7)); for (const c of K.get(k)) if (usable(c)) for (const b of at.b.get(c)) if (free(b) && Math.abs(b.date - k.date) <= 45) near.add(b);
      for (const b of near) {  if (apart.has(k.id + '|' + b.id)) continue; const c = shared(k, b), d = b.date - k.date; if (!c && (d < -3 || d > 7)) continue; const n = name(k, b); if (!c && (!n || n.s < SAME || clash(k, b))) continue;
        const A = Math.abs(k.amt), Z = Math.abs(b.amt), diff = Math.abs(A - Z), same = Math.sign(k.amt) === Math.sign(b.amt); let type = '';
        if (!same) { if (diff) continue; if (!c && d !== 0 && Math.abs(d) > 3) continue; type = 'sign'; } else if (!diff) continue;
        else if (Math.max(A, Z) % Math.min(A, Z) === 0 && [10, 100, 1000].includes(Math.max(A, Z) / Math.min(A, Z))) type = 'zero'; else if (swap(A, Z)) type = 'swap';
        else if (k.amt > 0 && A > Z && diff <= A * .025) type = 'net'; else if (k.amt < 0 && Z > A && diff <= 20000 && diff < A * .1) type = 'net'; else if (c || diff <= A * .12) type = 'differ'; else continue;
        C.push([(c ? 10 : 0) + (n ? n.s * 3 : 0) + (type === 'differ' ? 0 : 3) - diff / Math.max(A, Z) * 6 - Math.abs(d) * .3, k, b, type]); } }
      C.sort((a, b) => b[0] - a[0] || a[1].date - b[1].date); for (const [, k, b, type] of C) if (free(k) && free(b)) { done.add(k); done.add(b); diffs.push({ k, b, type }); } }

    const open = maybe.filter(m => [...m.ks, ...m.bs].every(free) && !apart.has(key(m.ks, m.bs))), used = new Set(), looks = [];
    for (const m of open.sort((a, b) => b.conf - a.conf)) if ([...m.ks, ...m.bs].every(x => !used.has(x))) { [...m.ks, ...m.bs].forEach(x => { used.add(x); done.add(x); }); looks.push(m); }
    return { pairs, diffs, looks, undone, bank: bank.filter(free), books: books.filter(free), name, shared, words: r => W.get(r), lag: { anchors, lagN }, FEE, REVERSED };
  }

  /* A suggested match is only allowed if the arithmetic and the lines are right. Used for AI suggestions too. */
  function check(ks, bs, isFree) {
    if (!ks.length || !bs.length) return 'It needs at least one line from each side.';
    if ([...ks, ...bs].some(x => !x)) return 'A line in the suggestion does not exist.';
    if (new Set([...ks, ...bs]).size !== ks.length + bs.length) return 'A line is used twice.';
    if (isFree && ![...ks, ...bs].every(isFree)) return 'A line is already matched.';
    if (sum(ks) !== sum(bs)) return 'The amounts do not add up: books ' + (sum(ks) / 100).toFixed(2) + ', bank ' + (sum(bs) / 100).toFixed(2) + '.';
    const d = [...ks, ...bs].map(x => x.date); if (Math.max(...d) - Math.min(...d) > 60) return 'The dates are more than 60 days apart.'; return '';
  }

  /* ---------- reading files ---------- */
  function csv(t) {
    t = t.replace(/^\uFEFF/, ''); const head = t.split(/\r?\n/, 15).join('\n'), d = [',', ';', '\t', '|'].map(c => [c, head.split(c).length]).sort((a, b) => b[1] - a[1])[0][0]; const out = []; let row = [], cell = '', q = false;
    for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; } else if (c === '"' && !cell.trim()) { q = true; cell = ''; } else if (c === d) { row.push(cell); cell = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cell); out.push(row); row = []; cell = ''; } else cell += c; }
    if (cell || row.length) { row.push(cell); out.push(row); } return out;
  }
  const serial = (y, m, d) => { const t = Date.UTC(y, m, d), x = new Date(t); return x.getUTCFullYear() === y && x.getUTCMonth() === m && x.getUTCDate() === d ? Math.round(t / DAY) : null; };
  const year = y => y.length === 2 ? 2000 + +y : +y;
  function date(s, us) {
    s = String(s ?? '').trim(); let m;
    if (/^\d{5}(\.\d+)?$/.test(s) && +s > 20000 && +s < 80000) return Math.floor(+s) - 25569;
    if (m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?!\d)/)) return serial(+m[1], m[2] - 1, +m[3]);
    if (m = s.match(/^(\d{4})(\d\d)(\d\d)$/)) return serial(+m[1], m[2] - 1, +m[3]);
    if (m = s.match(/^(\d{1,2})[-\/. ]*([A-Za-z]{3})[A-Za-z]*[-\/. ,]*(\d{4}|\d{2})(?!\d)/)) { const i = MON.indexOf(m[2].toLowerCase()); return i < 0 ? null : serial(year(m[3]), i, +m[1]); }
    if (m = s.match(/^([A-Za-z]{3})[A-Za-z]*[-\/. ]+(\d{1,2})[-\/. ,]+(\d{4}|\d{2})(?!\d)/)) { const i = MON.indexOf(m[1].toLowerCase()); return i < 0 ? null : serial(year(m[3]), i, +m[2]); }
    if (m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4}|\d{2})(?!\d)/)) return us ? serial(year(m[3]), m[1] - 1, +m[2]) : serial(year(m[3]), m[2] - 1, +m[1]);
    return null;
  }
  function kobo(s, eu) { // exact, digit by digit; null when it is not an amount
    s = String(s ?? '').replace(/[\u2212\u2013]/g, '-').replace(/₦|NGN|\bN(?=\d)|[\s\u00a0'’]/gi, ''); if (/^(-*|nil|n\/a)$/i.test(s)) return 0; let neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); } let m = s.match(/^(.*?)(DR|CR)\.?$/i); if (m) { if (/DR/i.test(m[2])) neg = true; s = m[1]; }
    if (/^-|-$/.test(s)) { neg = true; s = s.replace(/^-|-$/, ''); } s = s.replace(/^\+/, ''); if (/^\d+(\.\d+)?E[+]?\d+$/i.test(s)) s = Number(s).toFixed(2);
    if (eu) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, ''); if (!(m = s.match(/^(\d*)(?:\.(\d*))?$/)) || !(m[1] + (m[2] || ''))) return null;
    const c = (m[2] || '') + '000', v = +(m[1] || 0) * 100 + +c.slice(0, 2) + (+c[2] >= 5 ? 1 : 0); return Number.isSafeInteger(v) ? (neg ? -v : v) : null;
  }
  const HD = { balance: /balance|^bal\b/i, date: /date/i, type: /^(type|dr\s*\/\s*cr|cr\s*\/\s*dr|d\s*\/\s*c|c\s*\/\s*d|indicator)$/i, ref: /\bref|reference|cheque|chq|doc.*no|voucher|instrument|session/i, debit: /debit|withdraw|^dr\b|money out|payments?$|paid out|outflow/i, credit: /credit|deposit|lodg|^cr\b|money in|receipts?$|paid in|inflow/i, amount: /^(net |transaction |trans\.? |txn )?(amount|amt)|^value$|^sum/i, currency: /^(currency|ccy|curr)$/i, desc: /narr|desc|detail|particular|remark|memo|payee|beneficiar|transaction/i };
  function read(rows, kind) {
    if (typeof rows === 'string') rows = csv(rows); let hi = -1, map = null;
    for (let i = 0; i < Math.min(rows.length, 60) && hi < 0; i++) { const m = {}; rows[i].forEach((h, j) => { h = String(h ?? '').trim(); if (h.length > 40) return; for (const k of Object.keys(HD)) if (HD[k].test(h)) { if (m[k] === undefined) { m[k] = j; break; } if (k === 'date') break; } }); if (m.date !== undefined && (m.amount !== undefined || m.debit !== undefined || m.credit !== undefined)) { hi = i; map = m; } }
    if (hi < 0) throw new Error('Could not find the columns. The file needs a date column and either an amount column or debit and credit columns.');
    const H = rows[hi].map(x => String(x ?? '').trim()), ix = H.findIndex(h => /trans|post|txn|entry/i.test(h) && /date/i.test(h)); if (ix >= 0) map.date = ix;
    const body = rows.slice(hi + 1), at = (r, k) => map[k] === undefined ? '' : String(r[map[k]] ?? '').trim();
    let dmy = 0, mdy = 0, slash = 0, euro = 0, dot = 0; for (const r of body) { const m = at(r, 'date').match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4}|\d{2})(?!\d)/); if (m) { slash++; if (+m[1] > 12) dmy++; if (+m[2] > 12) mdy++; } for (const k of ['amount', 'debit', 'credit']) { const v = at(r, k); if (/\d\.\d{3},\d{1,2}\D*$|^\D*\d+,\d{1,2}\D*$/.test(v)) euro++; if (/,\d{3}(\.|\D*$)|\d\.\d{1,2}\D*$/.test(v)) dot++; } }
    const us = mdy > 0 && !dmy, eu = euro > 0 && !dot, notes = []; if (dmy && mdy) notes.push('Some dates are day/month and some are month/day. Lines that do not fit day/month were left out.'); else if (slash && !dmy && !mdy) notes.push('Every date could be read two ways. They were read as day/month/year.'); else if (us) notes.push('Dates were read as month/day/year.');
    const book = kind === 'books' && map.debit !== undefined && !/receipt|money in|paid in|inflow|deposit|lodg/i.test(H[map.credit] ?? ''), out = [], skipped = [], cur = new Map(); if (map.currency !== undefined) for (const r of body) { const c = at(r, 'currency').toUpperCase(); if (c) cur.set(c, (cur.get(c) || 0) + 1); } const main = [...cur].sort((a, b) => b[1] - a[1])[0]; let open = null;
    body.forEach((r, i) => { if (!r.some(x => String(x ?? '').trim())) return; const line = hi + i + 2, text = r.map(x => String(x ?? '').trim()).filter(Boolean).join(' ').slice(0, 90), D = at(r, 'date'), d = date(D, us), bad = why => skipped.push({ line, why, text }), bal = map.balance === undefined || !at(r, 'balance') ? null : kobo(at(r, 'balance'), eu), split = map.debit !== undefined || map.credit !== undefined;
      const x = split ? [kobo(at(r, 'debit'), eu), kobo(at(r, 'credit'), eu)] : [kobo(at(r, 'amount'), eu)], money = x.some(v => v !== 0);
      if (/^(grand |sub ?)?totals?\b|^closing balance|^balance c\/?f/i.test(text)) return; if (/opening balance|balance b\/?f|brought forward/i.test(text)) { if (bal !== null) open = bal; return; }
      if (d === null) { if (/\d/.test(D) || money && D) bad(/\d/.test(D) ? 'The date "' + D.slice(0, 20) + '" is not a real date' : 'There is no date'); else if (money && at(r, 'desc')) bad('There is no date'); return; }
      if (x.some(v => v === null)) return bad('The amount cannot be read'); if (main && at(r, 'currency') && at(r, 'currency').toUpperCase() !== main[0]) return bad('It is in ' + at(r, 'currency') + ', not ' + main[0]);
      let a = split ? (x[0] && x[1] && Math.sign(x[0]) === Math.sign(x[1]) && x[0] === x[1] ? 0 : book ? Math.abs(x[0]) - Math.abs(x[1]) : Math.abs(x[1]) - Math.abs(x[0])) : x[0]; if (split && x[0] < 0 && !x[1] && kind === 'bank') a = -Math.abs(x[0]);
      if (!split && map.type !== undefined) { const t = at(r, 'type'); if (/^(d|w|out)/i.test(t)) a = -Math.abs(a); else if (/^(c|in|dep)/i.test(t)) a = Math.abs(a); } if (!a) return;
      out.push({ id: (kind === 'bank' ? 'B' : 'K') + out.length, date: d, amt: a, desc: at(r, 'desc') || '(no description)', ref: at(r, 'ref'), line, ...(bal === null ? {} : { bal }) }); });
    if (!out.length) throw new Error('No dated money lines were found under the header row.');
    return { rows: out, cols: ['date', 'desc', 'ref', 'debit', 'credit', 'amount', 'balance'].filter(k => map[k] !== undefined).map(k => H[map[k]]), skipped, notes, balance: balances(out, open) };
  }
  /* Does each balance on the statement follow from the line before it? Missing or edited lines show up here. */
  function balances(rows, open = null) {
    const L = rows.filter(r => r.bal !== undefined); if (L.length < 3 || L.length < rows.length * .9) return null; const run = A => { const br = []; let ok = 0, p = open; for (const r of A) { if (p !== null) { if (p + r.amt === r.bal) ok++; else br.push({ row: r, off: r.bal - p - r.amt }); } p = r.bal; } return { ok, br, close: p, order: A }; };
    const a = run(L), b = run([...L].reverse()), x = a.ok >= b.ok ? a : b; if (x.ok < L.length * .5) return null; return { checked: x.ok + x.br.length, breaks: x.br, closing: x.close, opening: x.order[0].bal - x.order[0].amt };
  }

  /* Excel files (.xlsx), read in the browser without any outside library. */
  async function xlsx(buf) {
    const v = new DataView(buf), u8 = new Uint8Array(buf); let e = buf.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('This is not a readable Excel file. Save it as .xlsx or CSV and try again.');
    const files = new Map(); let p = v.getUint32(e + 16, true); for (let i = 0, n = v.getUint16(e + 10, true); i < n; i++) { const nl = v.getUint16(p + 28, true), name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl)); files.set(name, [v.getUint16(p + 10, true), v.getUint32(p + 20, true), v.getUint32(p + 42, true), v.getUint32(p + 24, true)]); p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true); }
    const get = async n => { const f = files.get(n); if (!f) return null; if (f[3] > 3e8) throw new Error('This Excel file is too large. Save it as CSV and try again.'); const s = f[2] + 30 + v.getUint16(f[2] + 26, true) + v.getUint16(f[2] + 28, true), d = u8.subarray(s, s + f[1]); const t = f[0] === 0 ? new TextDecoder().decode(d) : await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text(); return new DOMParser().parseFromString(t, 'text/xml'); };
    const tag = (x, n) => [...x.getElementsByTagNameNS('*', n)], text = x => tag(x, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join(''); const ss = await get('xl/sharedStrings.xml'), S = ss ? tag(ss, 'si').map(text) : []; const wb = await get('xl/workbook.xml'); const base = wb && tag(wb, 'workbookPr')[0]?.getAttribute('date1904') === '1' ? 1462 : 0;
    const sheets = [...files.keys()].filter(n => /^xl\/worksheets\/[^\/]+\.xml$/.test(n)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })), out = [];
    for (const n of sheets) { const x = await get(n), rows = []; for (const r of tag(x, 'row')) { const row = []; for (const c of tag(r, 'c')) { const ref = (c.getAttribute('r') || '').replace(/\d/g, ''); let j = 0; for (const ch of ref) j = j * 26 + ch.charCodeAt(0) - 64; j = ref ? j - 1 : row.length; if (j > 200) continue; const t = c.getAttribute('t'), val = tag(c, 'v')[0]?.textContent ?? ''; row[j] = t === 's' ? S[+val] ?? '' : t === 'inlineStr' ? text(c) : val; } rows.push(Array.from(row, z => z ?? '')); } if (rows.length) out.push(rows); }
    if (base) for (const s of out) s.base = base; return out;
  }
  async function file(f, kind) {
    if (/\.xls$/i.test(f.name)) throw new Error('This is an old Excel file (.xls). Open it in Excel, save it as .xlsx or CSV, and try again.');
    if (!/\.xlsx$/i.test(f.name)) return read(await f.text(), kind);
    let last; const got = []; for (const s of await xlsx(await f.arrayBuffer())) { try { got.push(read(s, kind)); } catch (e) { last = e; } } if (!got.length) throw last || new Error('The Excel file is empty.'); return got.sort((a, b) => b.rows.length - a.rows.length)[0];
  }
  return { match, check, read, file, csv, xlsx, kobo, date, balances, subset, assign, words, codes, jw, sum };
})();

export default RX;
