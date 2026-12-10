// v2.35 Simrah Sheets: a small spreadsheet formula engine (no eval, so it works under the app's security policy).
// Numbers, text "…", TRUE/FALSE, cell refs (A1, $B$2, Sheet2!C3), ranges (A1:B9), + - * / ^ & = <> < > <= >=, %,
// and functions: SUM AVERAGE MIN MAX COUNT COUNTA COUNTIF SUMIF AVERAGEIF IF IFERROR AND OR NOT ROUND ROUNDUP ROUNDDOWN
// INT ABS SQRT POWER MOD PI LEN UPPER LOWER PROPER TRIM CONCAT CONCATENATE LEFT RIGHT MID TEXT VALUE TODAY NOW YEAR
// MONTH DAY VLOOKUP HLOOKUP INDEX MATCH MEDIAN PRODUCT RAND.

export const colName = (i) => { let s = ""; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
export const colIndex = (s) => { let n = 0; for (const ch of s.toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
export const parseRef = (ref) => { const m = /^\$?([A-Za-z]{1,3})\$?(\d{1,6})$/.exec(ref); return m ? { c: colIndex(m[1]), r: Number(m[2]) - 1 } : null; };
export const refName = (r, c) => `${colName(c)}${r + 1}`;
export class FormulaError extends Error { constructor(code) { super(code); this.code = code; } }
const ERR = (c) => { throw new FormulaError(c); };

function tokenize(src) {
  const t = []; let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '"') { let j = i + 1, s = ""; while (j < src.length) { if (src[j] === '"') { if (src[j + 1] === '"') { s += '"'; j += 2; continue; } break; } s += src[j++]; } t.push({ k: "str", v: s }); i = j + 1; continue; }
    const num = /^\d+(\.\d+)?([eE][+-]?\d+)?|^\.\d+/.exec(src.slice(i)); if (num) { t.push({ k: "num", v: Number(num[0]) }); i += num[0].length; continue; }
    const ref = /^(?:([A-Za-z_][\w ]*|'[^']+')!)?\$?[A-Za-z]{1,3}\$?\d{1,6}(?::\$?[A-Za-z]{1,3}\$?\d{1,6})?/.exec(src.slice(i));
    const word = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(src.slice(i));
    if (ref && !(word && src[i + word[0].length] === "(" && word[0].length >= ref[0].length)) { t.push({ k: "ref", v: ref[0] }); i += ref[0].length; continue; }
    if (word) { t.push({ k: "id", v: word[0].toUpperCase() }); i += word[0].length; continue; }
    const two = src.slice(i, i + 2); if (["<=", ">=", "<>"].includes(two)) { t.push({ k: "op", v: two }); i += 2; continue; }
    if ("+-*/^&=<>(),:%;".includes(ch)) { t.push({ k: ch === "(" || ch === ")" || ch === "," || ch === ";" ? ch : "op", v: ch }); i++; continue; }
    ERR("#NAME?");
  }
  return t;
}
/** Parses into a small tree. */
export function parse(src) {
  const t = tokenize(src); let p = 0;
  const peek = () => t[p], next = () => t[p++];
  const expect = (k) => { if (peek()?.k !== k) ERR("#ERROR!"); return next(); };
  const bin = (ops, sub) => () => { let l = sub(); while (peek()?.k === "op" && ops.includes(peek().v)) { const op = next().v; l = { k: "bin", op, l, r: sub() }; } return l; };
  const prim = () => {
    const x = next(); if (!x) ERR("#ERROR!");
    if (x.k === "num") return { k: "num", v: x.v };
    if (x.k === "str") return { k: "str", v: x.v };
    if (x.k === "ref") return { k: "ref", v: x.v };
    if (x.k === "op" && (x.v === "-" || x.v === "+")) return { k: "neg", sign: x.v, e: unary() };
    if (x.k === "(") { const e = cmp(); expect(")"); return e; }
    if (x.k === "id") {
      if (x.v === "TRUE" || x.v === "FALSE") return { k: "bool", v: x.v === "TRUE" };
      if (peek()?.k === "(") { next(); const args = []; if (peek()?.k !== ")") { do { args.push(peek()?.k === "," || peek()?.k === ";" || peek()?.k === ")" ? { k: "empty" } : cmp()); } while ((peek()?.k === "," || peek()?.k === ";") && next()); } expect(")"); return { k: "fn", name: x.v, args }; }
      ERR("#NAME?");
    }
    ERR("#ERROR!");
  };
  const post = () => { let e = prim(); while (peek()?.k === "op" && peek().v === "%") { next(); e = { k: "bin", op: "/", l: e, r: { k: "num", v: 100 } }; } return e; };
  const pow = () => { let l = post(); while (peek()?.k === "op" && peek().v === "^") { next(); l = { k: "bin", op: "^", l, r: post() }; } return l; };
  const unary = () => pow();
  const mul = bin(["*", "/"], unary), add = bin(["+", "-"], mul), cat = bin(["&"], add), cmp = bin(["=", "<>", "<", ">", "<=", ">="], cat);
  const e = cmp(); if (p < t.length) ERR("#ERROR!"); return e;
}

const num = (v) => { if (typeof v === "number") return v; if (typeof v === "boolean") return v ? 1 : 0; if (v === "" || v == null) return 0; const n = Number(String(v).replace(/,/g, "").replace(/^₦/, "")); if (Number.isNaN(n)) ERR("#VALUE!"); return n; };
const str = (v) => (v == null ? "" : typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : String(v));
const flat = (args) => args.flat(Infinity);
const nums = (args) => flat(args).filter((v) => typeof v === "number" || (typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v.replace(/,/g, ""))))).map(num);
const crit = (c) => { const m = /^(<=|>=|<>|=|<|>)?(.*)$/.exec(str(c)); const op = m[1] || "=", rhs = m[2]; const n = Number(rhs); return (v) => { const a = rhs !== "" && !Number.isNaN(n) && v !== "" && !Number.isNaN(Number(v)) ? Number(v) : str(v).toLowerCase(), b = rhs !== "" && !Number.isNaN(n) ? n : rhs.toLowerCase(); return op === "=" ? (typeof b === "string" && b.includes("*") ? new RegExp("^" + b.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$").test(String(a)) : a === b) : op === "<>" ? a !== b : op === "<" ? a < b : op === ">" ? a > b : op === "<=" ? a <= b : a >= b; }; };
const serial = (d) => Math.floor((d - Date.UTC(1899, 11, 30)) / 86400000);
const fromSerial = (s) => new Date(Date.UTC(1899, 11, 30) + num(s) * 86400000);
const FN = {
  SUM: (a) => nums(a).reduce((s, x) => s + x, 0), AVERAGE: (a) => { const n = nums(a); if (!n.length) ERR("#DIV/0!"); return n.reduce((s, x) => s + x, 0) / n.length; },
  MIN: (a) => (nums(a).length ? Math.min(...nums(a)) : 0), MAX: (a) => (nums(a).length ? Math.max(...nums(a)) : 0), COUNT: (a) => nums(a).length, COUNTA: (a) => flat(a).filter((v) => v !== "" && v != null).length,
  MEDIAN: (a) => { const n = nums(a).sort((x, y) => x - y); if (!n.length) ERR("#NUM!"); const m = n.length >> 1; return n.length % 2 ? n[m] : (n[m - 1] + n[m]) / 2; }, PRODUCT: (a) => nums(a).reduce((s, x) => s * x, 1),
  COUNTIF: ([r, c]) => flat([r]).filter(crit(c)).length,
  SUMIF: ([r, c, s]) => { const R = flat([r]), S = s ? flat([s]) : R, f = crit(c); return R.reduce((t, v, i) => t + (f(v) ? num(S[i] ?? 0) : 0), 0); },
  AVERAGEIF: ([r, c, s]) => { const R = flat([r]), S = s ? flat([s]) : R, f = crit(c); const v = R.map((x, i) => (f(x) ? num(S[i] ?? 0) : null)).filter((x) => x !== null); if (!v.length) ERR("#DIV/0!"); return v.reduce((t, x) => t + x, 0) / v.length; },
  IF: null, IFERROR: null, AND: (a) => flat(a).every((v) => !!num(v)), OR: (a) => flat(a).some((v) => !!num(v)), NOT: ([v]) => !num(v),
  ROUND: ([v, d = 0]) => { const k = 10 ** num(d); return Math.round(num(v) * k) / k; }, ROUNDUP: ([v, d = 0]) => { const k = 10 ** num(d); return Math.sign(num(v)) * Math.ceil(Math.abs(num(v)) * k) / k; }, ROUNDDOWN: ([v, d = 0]) => { const k = 10 ** num(d); return Math.sign(num(v)) * Math.floor(Math.abs(num(v)) * k) / k; },
  INT: ([v]) => Math.floor(num(v)), ABS: ([v]) => Math.abs(num(v)), SQRT: ([v]) => { if (num(v) < 0) ERR("#NUM!"); return Math.sqrt(num(v)); }, POWER: ([a, b]) => num(a) ** num(b), MOD: ([a, b]) => { if (!num(b)) ERR("#DIV/0!"); return ((num(a) % num(b)) + num(b)) % num(b); }, PI: () => Math.PI, RAND: () => Math.random(),
  LEN: ([v]) => str(v).length, UPPER: ([v]) => str(v).toUpperCase(), LOWER: ([v]) => str(v).toLowerCase(), PROPER: ([v]) => str(v).toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()), TRIM: ([v]) => str(v).trim().replace(/\s+/g, " "),
  CONCAT: (a) => flat(a).map(str).join(""), CONCATENATE: (a) => flat(a).map(str).join(""), LEFT: ([v, n = 1]) => str(v).slice(0, num(n)), RIGHT: ([v, n = 1]) => (num(n) ? str(v).slice(-num(n)) : ""), MID: ([v, s, n]) => str(v).substr(num(s) - 1, num(n)),
  TEXT: ([v, f]) => textFmt(v, str(f)), VALUE: ([v]) => num(v),
  TODAY: () => serial(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())), NOW: () => (Date.now() - Date.UTC(1899, 11, 30)) / 86400000,
  YEAR: ([v]) => fromSerial(v).getUTCFullYear(), MONTH: ([v]) => fromSerial(v).getUTCMonth() + 1, DAY: ([v]) => fromSerial(v).getUTCDate(),
  VLOOKUP: ([k, t, c, exact = false]) => { const rows = t.rows; const col = num(c) - 1; for (const r of rows) { const v = r[0]; if (num(exact) === 0 && exact !== false ? str(v).toLowerCase() === str(k).toLowerCase() : str(v).toLowerCase() === str(k).toLowerCase()) return r[col] ?? ERR("#REF!"); } return ERR("#N/A"); },
  HLOOKUP: ([k, t, r]) => { const top = t.rows[0] || []; const i = top.findIndex((v) => str(v).toLowerCase() === str(k).toLowerCase()); if (i < 0) ERR("#N/A"); return (t.rows[num(r) - 1] || [])[i] ?? ERR("#REF!"); },
  INDEX: ([t, r, c = 1]) => { const row = t.rows ? t.rows[num(r) - 1] : null; if (!row) ERR("#REF!"); return row[num(c) - 1] ?? ERR("#REF!"); },
  MATCH: ([k, t]) => { const i = flat([t]).findIndex((v) => str(v).toLowerCase() === str(k).toLowerCase()); if (i < 0) ERR("#N/A"); return i + 1; },
  /* v2.40 advanced functions */
  SUMIFS: ([s, ...p]) => { const S = flat([s]); const ok = matchAll(S.length, p); return S.reduce((t, v, j) => t + (ok[j] ? num(v) : 0), 0); },
  COUNTIFS: (p) => { const n = flat([p[0]]).length; return matchAll(n, p).filter(Boolean).length; },
  AVERAGEIFS: ([s, ...p]) => { const S = flat([s]), ok = matchAll(S.length, p), v = S.filter((_, j) => ok[j]).map(num); if (!v.length) ERR("#DIV/0!"); return v.reduce((t, x) => t + x, 0) / v.length; },
  MAXIFS: ([s, ...p]) => { const S = flat([s]), ok = matchAll(S.length, p), v = S.filter((_, j) => ok[j]).map(num); return v.length ? Math.max(...v) : 0; },
  MINIFS: ([s, ...p]) => { const S = flat([s]), ok = matchAll(S.length, p), v = S.filter((_, j) => ok[j]).map(num); return v.length ? Math.min(...v) : 0; },
  SUMPRODUCT: (a) => { const L = a.map((r) => flat([r])), n = L[0].length; let t = 0; for (let i = 0; i < n; i++) t += L.reduce((p, r) => p * (typeof r[i] === "number" || r[i] === "" || r[i] == null || !Number.isNaN(Number(String(r[i]).replace(/,/g, ""))) ? num(r[i] ?? 0) : 0), 1); return t; },
  LARGE: ([r, k]) => { const n = nums([r]).sort((x, y) => y - x); return n[num(k) - 1] ?? ERR("#NUM!"); },
  SMALL: ([r, k]) => { const n = nums([r]).sort((x, y) => x - y); return n[num(k) - 1] ?? ERR("#NUM!"); },
  RANK: ([v, r, o = 0]) => { const n = nums([r]), x = num(v); if (!n.includes(x)) ERR("#N/A"); return 1 + n.filter((y) => (num(o) ? y < x : y > x)).length; },
  STDEV: (a) => Math.sqrt(variance(nums(a), 1)), "STDEV.S": (a) => Math.sqrt(variance(nums(a), 1)), "STDEV.P": (a) => Math.sqrt(variance(nums(a), 0)), VAR: (a) => variance(nums(a), 1), "VAR.S": (a) => variance(nums(a), 1), "VAR.P": (a) => variance(nums(a), 0),
  COUNTBLANK: (a) => flat(a).filter((v) => v === "" || v == null).length,
  XLOOKUP: ([k, look, ret, nf]) => { const L = flat([look]), R = flat([ret]), i = L.findIndex((v) => str(v).toLowerCase() === str(k).toLowerCase()); if (i < 0) { if (nf !== undefined && nf !== "") return nf; ERR("#N/A"); } return R[i] ?? ERR("#REF!"); },
  LOOKUP: ([k, look, ret]) => { const L = flat([look]), R = ret ? flat([ret]) : L; let hit = -1; L.forEach((v, i) => { if (typeof v === typeof k && v <= k) hit = i; else if (str(v).toLowerCase() === str(k).toLowerCase()) hit = i; }); if (hit < 0) ERR("#N/A"); return R[hit]; },
  CHOOSE: ([i, ...o]) => o[num(i) - 1] ?? ERR("#VALUE!"),
  IFS: (a) => { for (let i = 0; i + 1 < a.length; i += 2) if (num(a[i])) return a[i + 1]; ERR("#N/A"); },
  SWITCH: ([v, ...r]) => { for (let i = 0; i + 1 < r.length; i += 2) if (str(r[i]).toLowerCase() === str(v).toLowerCase()) return r[i + 1]; return r.length % 2 ? r[r.length - 1] : ERR("#N/A"); },
  TEXTJOIN: ([d, ig, ...r]) => flat(r).filter((v) => !num2(ig) || (v !== "" && v != null)).map(str).join(str(d)),
  SUBSTITUTE: ([t, a, b, n]) => { const s = str(t), f = str(a); if (!f) return s; if (n === undefined || n === "") return s.split(f).join(str(b)); let c = 0; return s.replace(new RegExp(f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"), (m) => (++c === num(n) ? str(b) : m)); },
  FIND: ([a, t, s = 1]) => { const i = str(t).indexOf(str(a), num(s) - 1); return i < 0 ? ERR("#VALUE!") : i + 1; },
  SEARCH: ([a, t, s = 1]) => { const i = str(t).toLowerCase().indexOf(str(a).toLowerCase(), num(s) - 1); return i < 0 ? ERR("#VALUE!") : i + 1; },
  REPLACE: ([t, s, n, x]) => str(t).slice(0, num(s) - 1) + str(x) + str(t).slice(num(s) - 1 + num(n)),
  REPT: ([t, n]) => str(t).repeat(Math.max(0, Math.min(1000, num(n)))), EXACT: ([a, b]) => str(a) === str(b), CLEAN: ([t]) => str(t).replace(/[\x00-\x1f]/g, ""),
  ISBLANK: ([v]) => v === "" || v == null, ISNUMBER: ([v]) => typeof v === "number", ISTEXT: ([v]) => typeof v === "string" && v !== "", ISEVEN: ([v]) => num(v) % 2 === 0, ISODD: ([v]) => Math.abs(num(v) % 2) === 1,
  CEILING: ([v, s = 1]) => (num(s) ? Math.ceil(num(v) / num(s)) * num(s) : 0), FLOOR: ([v, s = 1]) => (num(s) ? Math.floor(num(v) / num(s)) * num(s) : 0), SIGN: ([v]) => Math.sign(num(v)), EXP: ([v]) => Math.exp(num(v)), LN: ([v]) => (num(v) > 0 ? Math.log(num(v)) : ERR("#NUM!")), LOG10: ([v]) => (num(v) > 0 ? Math.log10(num(v)) : ERR("#NUM!")), LOG: ([v, b = 10]) => (num(v) > 0 ? Math.log(num(v)) / Math.log(num(b)) : ERR("#NUM!")),
  DATE: ([y, m, d]) => serial(Date.UTC(num(y), num(m) - 1, num(d))), DAYS: ([e, s]) => Math.floor(num(e)) - Math.floor(num(s)),
  EDATE: ([s, m]) => { const d = fromSerial(s); return serial(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + num(m), d.getUTCDate())); },
  EOMONTH: ([s, m]) => { const d = fromSerial(s); return serial(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + num(m) + 1, 0)); },
  WEEKDAY: ([s, t = 1]) => { const w = fromSerial(s).getUTCDay(); return num(t) === 2 ? (w + 6) % 7 + 1 : w + 1; },
  DATEDIF: ([s, e, u]) => { const a = fromSerial(s), b = fromSerial(e), U = str(u).toUpperCase(); if (b < a) ERR("#NUM!"); const months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth() - (b.getUTCDate() < a.getUTCDate() ? 1 : 0); return U === "D" ? Math.floor(num(e)) - Math.floor(num(s)) : U === "M" ? months : U === "Y" ? Math.floor(months / 12) : ERR("#NUM!"); },
  NETWORKDAYS: ([s, e]) => { let n = 0; for (let d = Math.floor(num(s)); d <= Math.floor(num(e)); d++) { const w = fromSerial(d).getUTCDay(); if (w && w !== 6) n++; } return n; },
  HOUR: ([v]) => Math.floor((num(v) % 1) * 24), MINUTE: ([v]) => Math.floor(((num(v) % 1) * 1440) % 60),
  PMT: ([r, n, pv, fv = 0, t = 0]) => { const R = num(r), N = num(n); if (!R) return -(num(pv) + num(fv)) / N; const k = (1 + R) ** N; return -(R * (num(pv) * k + num(fv))) / ((k - 1) * (1 + R * num(t))); },
  FV: ([r, n, p, pv = 0, t = 0]) => { const R = num(r), N = num(n); if (!R) return -(num(pv) + num(p) * N); const k = (1 + R) ** N; return -(num(pv) * k + num(p) * (1 + R * num(t)) * (k - 1) / R); },
  PV: ([r, n, p, fv = 0, t = 0]) => { const R = num(r), N = num(n); if (!R) return -(num(fv) + num(p) * N); const k = (1 + R) ** N; return -(num(fv) + num(p) * (1 + R * num(t)) * (k - 1) / R) / k; },
  NPV: ([r, ...v]) => flat(v).map(num).reduce((t, x, i) => t + x / (1 + num(r)) ** (i + 1), 0),
  IRR: ([v, g = 0.1]) => { const c = flat([v]).map(num); let r = num(g); for (let i = 0; i < 100; i++) { let f = 0, d = 0; c.forEach((x, k) => { f += x / (1 + r) ** k; d -= (k * x) / (1 + r) ** (k + 1); }); if (!d) break; const n = r - f / d; if (Math.abs(n - r) < 1e-9) return n; r = n; } return r; },
};
function matchAll(n, p) { let ok = Array(n).fill(true); for (let i = 0; i + 1 < p.length; i += 2) { const R = flat([p[i]]), f = crit(p[i + 1]); ok = ok.map((o, j) => o && f(R[j] ?? "")); } return ok; }
function variance(n, d) { if (n.length - d <= 0) ERR("#DIV/0!"); const m = n.reduce((s, x) => s + x, 0) / n.length; return n.reduce((s, x) => s + (x - m) ** 2, 0) / (n.length - d); }
const num2 = (v) => v === true || (typeof v === "number" && v !== 0) || /^true$/i.test(String(v));
const DAYN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], MONN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function textFmt(v, f) {
  const n = typeof v === "number" ? v : Number(String(v).replace(/,/g, ""));
  if (Number.isNaN(n)) return str(v);
  if (/[ymd]/i.test(f.replace(/\[.*?\]/g, "")) && !/^[#0,.%₦$ ]+$/.test(f)) { const d = fromSerial(n), p2 = (x) => String(x).padStart(2, "0"); return f.replace(/yyyy|yy|mmmm|mmm|mm|m|dddd|ddd|dd|d/gi, (t) => ({ yyyy: d.getUTCFullYear(), yy: p2(d.getUTCFullYear() % 100), mmmm: MONN[d.getUTCMonth()], mmm: MONN[d.getUTCMonth()].slice(0, 3), mm: p2(d.getUTCMonth() + 1), m: d.getUTCMonth() + 1, dddd: DAYN[d.getUTCDay()], ddd: DAYN[d.getUTCDay()].slice(0, 3), dd: p2(d.getUTCDate()), d: d.getUTCDate() })[t.toLowerCase()]); }
  const pct = f.includes("%"), dec = (/\.(0+)/.exec(f) || ["", ""])[1].length, x = pct ? n * 100 : n;
  const body = x.toLocaleString("en-NG", { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: f.includes(",") });
  return f.replace(/[#0,.]+%?/, body.replace(/%?$/, "") + (pct ? "%" : "")).replace(/^(.*?)(₦|\$)(.*)$/, (m) => m);
}
export const FUNCTIONS = Object.keys(FN).sort();

/* ---------- v2.42.4 about 400 more Excel functions, on the phone ----------
   Formula.js (MIT, github.com/formulajs/formulajs, public/vendor/formulajs) is loaded only when a sheet uses a function
   this engine doesn't have (CORREL, FORECAST, STDEV.S, NETWORKDAYS.INTL, XNPV, …). No AI, no server, works offline. */
let MORE = null;
export const hasMoreFunctions = () => !!MORE;
export function useMoreFunctions(lib) { MORE = lib && typeof lib === "object" ? lib : null; }
function moreFn(name) {
  if (!MORE) return null;
  let f = MORE[name];
  if (typeof f !== "function" && name.includes(".")) f = name.split(".").reduce((o, k) => (o == null ? o : o[k]), MORE);
  return typeof f === "function" ? f : null;
}
/** Function names used in these sheets that this engine doesn't know itself. */
export function unknownFunctions(sheets) {
  const out = new Set();
  for (const sh of sheets || []) for (const v of Object.values(sh.cells || {})) {
    if (typeof v !== "string" || v[0] !== "=") continue;
    for (const m of v.toUpperCase().replace(/"[^"]*"/g, "").matchAll(/([A-Z][A-Z0-9.]*)\s*\(/g)) if (!(m[1] in FN) && m[1] !== "IF" && m[1] !== "IFERROR") out.add(m[1]);
  }
  return [...out];
}
let loading = null;
/** Loads Formula.js once (a plain script from this site, allowed by the security policy). Resolves true when ready. */
export function loadMoreFunctions() {
  if (MORE) return Promise.resolve(true);
  if (typeof document === "undefined") return Promise.resolve(false);
  return (loading ||= new Promise((ok) => {
    if (globalThis.formulajs) { useMoreFunctions(globalThis.formulajs); return ok(true); }
    const sc = document.createElement("script"); sc.src = "/vendor/formulajs/formula.min.js"; sc.async = true;
    sc.onload = () => { useMoreFunctions(globalThis.formulajs); ok(!!MORE); };
    sc.onerror = () => { loading = null; ok(false); };
    document.head.appendChild(sc);
  }));
}
const fromMore = (r) => {
  if (r instanceof Error) ERR(/^#[A-Z/0!?]+/.test(r.message) ? r.message.match(/^#[A-Z/0!?]+/)[0] : "#VALUE!");
  if (r instanceof Date) return Number.isNaN(r.getTime()) ? ERR("#VALUE!") : serial(Date.UTC(r.getFullYear(), r.getMonth(), r.getDate())) + (r.getHours() * 3600 + r.getMinutes() * 60 + r.getSeconds()) / 86400;
  if (Array.isArray(r)) return fromMore(r.flat(Infinity)[0] ?? "");
  if (r === undefined || r === null) return "";
  if (typeof r === "number" && !Number.isFinite(r)) ERR("#NUM!");
  return r;
};

/**
 * Evaluates a workbook. sheets: [{ name, cells: { "A1": "raw text or =formula" } }]. Returns a function
 * value(sheetIndex, ref) → computed value (number | string | boolean | FormulaError).
 */
export function workbook(sheets) {
  const cache = new Map(), stack = new Set();
  const sheetIdx = (name) => { const n = name.replace(/^'|'$/g, "").toLowerCase(); const i = sheets.findIndex((s) => s.name.toLowerCase() === n); if (i < 0) ERR("#REF!"); return i; };
  const raw = (si, ref) => sheets[si]?.cells?.[ref] ?? "";
  const literal = (s) => { const t = String(s).trim(); if (t === "") return ""; if (/^(true|false)$/i.test(t)) return /^true$/i.test(t); const n = Number(t.replace(/,/g, "")); if (!Number.isNaN(n) && /^[-+]?[\d,]*\.?\d+(e[-+]?\d+)?$/i.test(t)) return n; if (/^-?\d+(\.\d+)?%$/.test(t)) return Number(t.slice(0, -1)) / 100; return s; };
  const value = (si, ref) => {
    const key = `${si}!${ref}`; if (cache.has(key)) return cache.get(key);
    const r = raw(si, ref);
    if (typeof r !== "string" || !r.startsWith("=")) { const v = literal(r); cache.set(key, v); return v; }
    if (stack.has(key)) return new FormulaError("#CIRC!");
    stack.add(key);
    let v; try { v = ev(parse(r.slice(1)), si); if (v && v.rows) v = v.rows[0]?.[0] ?? ""; } catch (e) { v = e instanceof FormulaError ? e : new FormulaError("#ERROR!"); }
    stack.delete(key); cache.set(key, v); return v;
  };
  const range = (si, a, b) => { const A = parseRef(a), B = parseRef(b); if (!A || !B) ERR("#REF!"); const rows = []; for (let r = Math.min(A.r, B.r); r <= Math.max(A.r, B.r); r++) { const row = []; for (let c = Math.min(A.c, B.c); c <= Math.max(A.c, B.c); c++) { const v = value(si, refName(r, c)); if (v instanceof FormulaError) throw v; row.push(v); } rows.push(row); } return { rows }; };
  const refVal = (txt, si) => {
    let s = si, body = txt; const bang = txt.lastIndexOf("!"); if (bang > 0) { s = sheetIdx(txt.slice(0, bang)); body = txt.slice(bang + 1); }
    if (body.includes(":")) { const [a, b] = body.split(":"); return range(s, a, b); }
    const p = parseRef(body); if (!p) ERR("#REF!"); const v = value(s, refName(p.r, p.c)); if (v instanceof FormulaError) throw v; return v;
  };
  const ev = (n, si) => {
    switch (n.k) {
      case "num": case "str": case "bool": return n.v;
      case "empty": return "";
      case "ref": return refVal(n.v, si);
      case "neg": { const v = num(scalar(ev(n.e, si))); return n.sign === "-" ? -v : v; }
      case "bin": {
        const a = scalar(ev(n.l, si)), b = scalar(ev(n.r, si));
        switch (n.op) {
          case "+": return num(a) + num(b); case "-": return num(a) - num(b); case "*": return num(a) * num(b);
          case "/": if (num(b) === 0) ERR("#DIV/0!"); return num(a) / num(b);
          case "^": return num(a) ** num(b); case "&": return str(a) + str(b);
          default: { const x = typeof a === "string" || typeof b === "string" ? str(a).toLowerCase() : num(a), y = typeof a === "string" || typeof b === "string" ? str(b).toLowerCase() : num(b); return n.op === "=" ? x === y : n.op === "<>" ? x !== y : n.op === "<" ? x < y : n.op === ">" ? x > y : n.op === "<=" ? x <= y : x >= y; }
        }
      }
      case "fn": {
        if (n.name === "IF") { const c = scalar(ev(n.args[0], si)); return num(c) ? (n.args[1] ? scalar(ev(n.args[1], si)) : true) : n.args[2] ? scalar(ev(n.args[2], si)) : false; }
        if (n.name === "IFERROR") { try { return scalar(ev(n.args[0], si)); } catch (e) { if (e instanceof FormulaError) return scalar(ev(n.args[1], si)); throw e; } }
        const f = FN[n.name];
        if (!f) { const g = moreFn(n.name); if (!g) ERR("#NAME?"); return fromMore(g(...n.args.map((a) => { const v = ev(a, si); return v && v.rows ? v.rows : v; }))); }
        const args = n.args.map((a) => { const v = ev(a, si); return n.name === "VLOOKUP" || n.name === "HLOOKUP" || n.name === "INDEX" ? v : v && v.rows ? v.rows : v; });
        return f(args);
      }
    }
    ERR("#ERROR!");
  };
  const scalar = (v) => (v && v.rows ? v.rows[0]?.[0] ?? "" : v);
  return { value, reset: () => cache.clear() };
}

/** How a value shows in a cell. fmt: general | number2 | money | percent | date | text */
export function formatValue(v, fmt = "general") {
  if (v instanceof FormulaError) return v.code;
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v !== "number") return String(v ?? "");
  if (fmt === "number2") return v.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (fmt === "money") return "₦" + v.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (fmt === "percent") return (v * 100).toLocaleString("en-NG", { maximumFractionDigits: 2 }) + "%";
  if (fmt === "date") { const d = fromSerial(v); return Number.isNaN(d.getTime()) ? String(v) : d.toISOString().slice(0, 10); }
  return Number.isInteger(v) ? String(v) : String(Math.round(v * 1e10) / 1e10);
}
