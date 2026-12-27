/* HAIDAR file engine: reads bank rows from CSV, Excel and pasted text. Money is whole kobo. Same rules as the reconciliation engine. */
const RX = (() => {
const DAY = 864e5, MON = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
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
function kobo(s, eu) {
  s = String(s ?? '').replace(/[\u2212\u2013]/g, '-').replace(/₦|NGN|\bN(?=\d)|[\s\u00a0'’]/gi, ''); if (/^(-*|nil|n\/a)$/i.test(s)) return 0; let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); } let m = s.match(/^(.*?)(DR|CR)\.?$/i); if (m) { if (/DR/i.test(m[2])) neg = true; s = m[1]; }
  if (/^-|-$/.test(s)) { neg = true; s = s.replace(/^-|-$/, ''); } s = s.replace(/^\+/, ''); if (/^\d+(\.\d+)?E[+]?\d+$/i.test(s)) s = Number(s).toFixed(2);
  if (eu) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, ''); if (!(m = s.match(/^(\d*)(?:\.(\d*))?$/)) || !(m[1] + (m[2] || ''))) return null;
  const c = (m[2] || '') + '000', v = +(m[1] || 0) * 100 + +c.slice(0, 2) + (+c[2] >= 5 ? 1 : 0); return Number.isSafeInteger(v) ? (neg ? -v : v) : null;
}
const HD = { balance: /balance|^bal\b/i, date: /date/i, type: /^(type|dr\s*\/\s*cr|cr\s*\/\s*dr|d\s*\/\s*c|c\s*\/\s*d|indicator)$/i, ref: /\bref|reference|cheque|chq|doc.*no|voucher|instrument|session/i, debit: /debit|withdraw|^dr\b|money out|payments?$|paid out|outflow/i, credit: /credit|deposit|lodg|^cr\b|money in|receipts?$|paid in|inflow/i, amount: /^(net |transaction |trans\.? |txn )?(amount|amt)|^value$|^sum/i, currency: /^(currency|ccy|curr)$/i, desc: /narr|desc|detail|particular|remark|memo|payee|beneficiar|transaction/i };
function read(rows, kind) {
  let hi = -1, map = null;
  for (let i = 0; i < Math.min(rows.length, 60) && hi < 0; i++) { const m = {}; rows[i].forEach((h, j) => { h = String(h ?? '').trim(); if (h.length > 40) return; for (const k of Object.keys(HD)) if (HD[k].test(h)) { if (m[k] === undefined) { m[k] = j; break; } if (k === 'date') break; } }); if (m.date !== undefined && (m.amount !== undefined || m.debit !== undefined || m.credit !== undefined)) { hi = i; map = m; } }
  if (hi < 0) throw new Error('Could not find the columns.');
  const H = rows[hi].map(x => String(x ?? '').trim()), ix = H.findIndex(h => /trans|post|txn|entry/i.test(h) && /date/i.test(h)); if (ix >= 0) map.date = ix;
  const body = rows.slice(hi + 1), at = (r, k) => map[k] === undefined ? '' : String(r[map[k]] ?? '').trim();
  let dmy = 0, mdy = 0, slash = 0, euro = 0, dot = 0; for (const r of body) { const m = at(r, 'date').match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4}|\d{2})(?!\d)/); if (m) { slash++; if (+m[1] > 12) dmy++; if (+m[2] > 12) mdy++; } for (const k of ['amount', 'debit', 'credit']) { const v = at(r, k); if (/\d\.\d{3},\d{1,2}\D*$|^\D*\d+,\d{1,2}\D*$/.test(v)) euro++; if (/,\d{3}(\.|\D*$)|\d\.\d{1,2}\D*$/.test(v)) dot++; } }
  const us = mdy > 0 && !dmy, eu = euro > 0 && !dot, notes = [];
  const out = [], skipped = []; let open = null;
  body.forEach((r, i) => { if (!r.some(x => String(x ?? '').trim())) return; const line = hi + i + 2, text = r.map(x => String(x ?? '').trim()).filter(Boolean).join(' ').slice(0, 90), D = at(r, 'date'), d = date(D, us), bad = why => skipped.push({ line, why, text }), bal = map.balance === undefined || !at(r, 'balance') ? null : kobo(at(r, 'balance'), eu), split = map.debit !== undefined || map.credit !== undefined;
    const x = split ? [kobo(at(r, 'debit'), eu), kobo(at(r, 'credit'), eu)] : [kobo(at(r, 'amount'), eu)], money = x.some(v => v !== 0);
    if (/^(grand |sub ?)?totals?\b|^closing balance|^balance c\/?f/i.test(text)) return; if (/opening balance|balance b\/?f|brought forward/i.test(text)) { if (bal !== null) open = bal; return; }
    if (d === null) { if (/\d/.test(D) || money && D) bad(/\d/.test(D) ? 'The date "' + D.slice(0, 20) + '" is not a real date' : 'There is no date'); else if (money && at(r, 'desc')) bad('There is no date'); return; }
    if (x.some(v => v === null)) return bad('The amount cannot be read');
    let a = split ? (x[0] && x[1] && Math.sign(x[0]) === Math.sign(x[1]) && x[0] === x[1] ? 0 : Math.abs(x[1]) - Math.abs(x[0])) : x[0]; if (split && x[0] < 0 && !x[1] && kind === 'bank') a = -Math.abs(x[0]);
    if (!split && map.type !== undefined) { const t = at(r, 'type'); if (/^(d|w|out)/i.test(t)) a = -Math.abs(a); else if (/^(c|in|dep)/i.test(t)) a = Math.abs(a); } if (!a) return;
    out.push({ id: 'B' + out.length, date: d, amt: a, desc: at(r, 'desc') || '(no description)', ref: at(r, 'ref'), line, ...(bal === null ? {} : { bal }) }); });
  if (!out.length) throw new Error('No dated money lines were found under the header row.');
  return { rows: out, cols: [], skipped, notes, balance: balances(out, open) };
}
function balances(rows, open = null) {
  const L = rows.filter(r => r.bal !== undefined); if (L.length < 3 || L.length < rows.length * .9) return null; const run = A => { const br = []; let ok = 0, p = open; for (const r of A) { if (p !== null) { if (p + r.amt === r.bal) ok++; else br.push({ row: r, off: r.bal - p - r.amt }); } p = r.bal; } return { ok, br, close: p, order: A }; };
  const a = run(L), b = run([...L].reverse()), x = a.ok >= b.ok ? a : b; if (x.ok < L.length * .5) return null; return { checked: x.ok + x.br.length, breaks: x.br, closing: x.close, opening: x.order[0].bal - x.order[0].amt };
}

function csv(t) {
  t = t.replace(/^\uFEFF/, ''); const top = t.split(/\r?\n/, 15).join('\n'), d = [',', ';', '\t', '|'].map(c => [c, top.split(c).length]).sort((a, b) => b[1] - a[1])[0][0]; const out = []; let row = [], cell = '', q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; } else if (c === '"' && !cell.trim()) { q = true; cell = ''; } else if (c === d) { row.push(cell); cell = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cell); out.push(row); row = []; cell = ''; } else cell += c; }
  if (cell || row.length) { row.push(cell); out.push(row); } return out;
}
async function xlsx(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf); let e = buf.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('This is not a readable Excel file. Save it as .xlsx or CSV and try again.');
  const files = new Map(); let p = v.getUint32(e + 16, true); for (let i = 0, n = v.getUint16(e + 10, true); i < n; i++) { const nl = v.getUint16(p + 28, true), name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl)); files.set(name, [v.getUint16(p + 10, true), v.getUint32(p + 20, true), v.getUint32(p + 42, true), v.getUint32(p + 24, true)]); p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true); }
  const get = async n => { const f = files.get(n); if (!f) return null; if (f[3] > 3e8) throw new Error('This Excel file is too large. Save it as CSV and try again.'); const s = f[2] + 30 + v.getUint16(f[2] + 26, true) + v.getUint16(f[2] + 28, true), d = u8.subarray(s, s + f[1]); const t = f[0] === 0 ? new TextDecoder().decode(d) : await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text(); return new DOMParser().parseFromString(t, 'text/xml'); };
  const tag = (x, n) => [...x.getElementsByTagNameNS('*', n)], text = x => tag(x, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join(''), ss = await get('xl/sharedStrings.xml'), S = ss ? tag(ss, 'si').map(text) : [], out = [];
  for (const n of [...files.keys()].filter(n => /^xl\/worksheets\/[^\/]+\.xml$/.test(n))) { const x = await get(n), rows = []; for (const r of tag(x, 'row')) { const row = []; for (const c of tag(r, 'c')) { const ref = (c.getAttribute('r') || '').replace(/\d/g, ''); let j = 0; for (const ch of ref) j = j * 26 + ch.charCodeAt(0) - 64; j = ref ? j - 1 : row.length; if (j > 200) continue; const t = c.getAttribute('t'), val = tag(c, 'v')[0]?.textContent ?? ''; row[j] = t === 's' ? S[+val] ?? '' : t === 'inlineStr' ? text(c) : val; } rows.push(Array.from(row, z => z ?? '')); } if (rows.length) out.push(rows); }
  return out;
}
async function file(f, kind = 'bank') {
  if (/\.xls$/i.test(f.name)) throw new Error('This is an old Excel file (.xls). Open it in Excel, save it as .xlsx or CSV, and try again.');
  if (await HPDF.is(f)) return HPDF.read(f, kind, RX);
  if (!/\.xlsx$/i.test(f.name)) return read(csv(await f.text()), kind);
  let last; const got = []; for (const s of await xlsx(await f.arrayBuffer())) try { got.push(read(s, kind)); } catch (e) { last = e; } if (!got.length) throw last || new Error('The Excel file is empty.'); return got.sort((a, b) => b.rows.length - a.rows.length)[0];
}
/* Join statements for one account. Overlapping lines are kept once, and a break in the running balance shows missing days. */
function merge(files) {
  const old = R => { const a = R.reduce((n, r, i) => n + (i && R[i - 1].bal + r.amt === r.bal ? 1 : 0), 0), B = [...R].reverse(), b = B.reduce((n, r, i) => n + (i && B[i - 1].bal + r.amt === r.bal ? 1 : 0), 0); return b > a || a === b && R[0].date > R[R.length - 1].date ? B : R; };
  const L = files.map(f => ({ name: f.name, rows: old(f.rows) })).sort((a, b) => a.rows[0].date - b.rows[0].date || a.rows.length - b.rows.length), kept = new Map(), rows = []; let repeats = 0;
  for (const f of L) { const here = new Map(); for (const r of f.rows) { const k = r.date + '|' + r.amt + '|' + (r.bal ?? r.desc.toUpperCase().replace(/[^A-Z0-9]/g, '')), n = (here.get(k) || 0) + 1; here.set(k, n); if (n <= (kept.get(k) || 0)) { repeats++; continue; } kept.set(k, n); rows.push({ ...r, from: f.name }); } }
  const all = rows.every(r => r.bal !== undefined); if (!all) rows.sort((a, b) => a.date - b.date); const gaps = []; if (all) rows.forEach((r, i) => { const p = rows[i - 1]; if (p && p.bal + r.amt !== r.bal) gaps.push({ p, r, off: r.bal - p.bal - r.amt }); }); return { rows, repeats, gaps, all };
}
return { read, csv, xlsx, file, merge, balances, kobo, date };
})();
if (typeof module !== 'undefined') module.exports = RX;
