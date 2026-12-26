// v3.4 Numbers for Simrah's own reasoning: a small, safe calculator (no eval), exact fractions, and numbers written the way
// people read them. Pure (phone and server).
export const near = (v) => { const r = Number(Number(v).toPrecision(12)); return Object.is(r, -0) ? 0 : r; };
export const round = (v, d = 2) => { const f = 10 ** d; return near(Math.round((v + Number.EPSILON * Math.sign(v)) * f) / f); };
/** 1234.5 → "1,234.5"; very small or very large numbers as powers of ten. */
export function say(v, d = 2) {
  v = near(v); if (!Number.isFinite(v)) return "not a number";
  const a = Math.abs(v);
  if (a && (a >= 1e15 || a < 10 ** -(d + 1))) { const e = Math.floor(Math.log10(a)); return `${say(v / 10 ** e, 3)} × 10${String(e).replace(/./g, (c) => "⁰¹²³⁴⁵⁶⁷⁸⁹⁻"["0123456789-".indexOf(c)])}`; }
  return v.toLocaleString("en-US", { maximumFractionDigits: a < 1 ? Math.max(d, 4) : d });
}
export const isRound = (v, d = 2) => Math.abs(v - round(v, Math.abs(v) < 1 ? Math.max(d, 4) : d)) < 1e-9 * Math.max(1, Math.abs(v));
/** "= 5" or "≈ 3.33" */
export const eq = (v, d = 2) => `${isRound(v, d) ? "=" : "≈"} ${say(v, d)}`;
export const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
export const lcm = (a, b) => (a && b ? Math.abs(a / gcd(a, b) * b) : 0);
export function factorise(n) { const out = []; let m = n; for (let p = 2; p * p <= m; p += p === 2 ? 1 : 2) { let k = 0; while (m % p === 0) { m /= p; k++; } if (k) out.push([p, k]); } if (m > 1) out.push([m, 1]); return out; }
export const isPrime = (n) => Number.isInteger(n) && n > 1 && factorise(n)[0][0] === n;
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
export const sup = (n) => String(n).replace(/[0-9-]/g, (c) => (c === "-" ? "⁻" : SUP[c]));

/* ---------- a safe calculator ---------- */
const FN = { sqrt: Math.sqrt, root: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, ln: Math.log, log: Math.log10, sin: (x) => near(Math.sin(x * Math.PI / 180)), cos: (x) => near(Math.cos(x * Math.PI / 180)), tan: (x) => near(Math.tan(x * Math.PI / 180)), round: Math.round, floor: Math.floor, ceil: Math.ceil, exp: Math.exp, min: Math.min, max: Math.max };
/** Text → a tree, or null when it isn't a clean expression. Names in `vars` are allowed as letters or words. */
export function parse(src, vars = []) {
  const s = String(src).replace(/[×✕]/g, "*").replace(/[÷]/g, "/").replace(/[−–]/g, "-").replace(/\*\*/g, "^").replace(/[²³⁴]/g, (c) => `^${"²³⁴".indexOf(c) + 2}`).replace(/√/g, "sqrt").replace(/π/g, "pi");
  const names = [...vars, ...Object.keys(FN), "pi"].sort((a, b) => b.length - a.length).map((n) => n.replace(/[^\w]/g, "\\$&"));
  const re = new RegExp(`\\s*(?:(\\d+(?:\\.\\d+)?|\\.\\d+)|(${names.join("|")})|([-+*/^(),!%]))`, "iy"); const toks = [];
  while (re.lastIndex < s.length) { const at = re.lastIndex, m = re.exec(s); if (!m) { if (!s.slice(at).trim()) break; return null; } toks.push(m[1] ? { n: Number(m[1]) } : m[2] ? { id: m[2].toLowerCase() } : { o: m[3] }); }
  if (!toks.length || toks.length > 200) return null;
  let i = 0; const op = (c) => toks[i]?.o === c, V = new Set(vars.map((v) => v.toLowerCase()));
  const atom = () => {
    const t = toks[i++]; if (!t) throw 0;
    if ("n" in t) return t;
    if (t.o === "(") { const e = sum(); if (!op(")")) throw 0; i++; return e; }
    if (t.o === "-") return { f: "neg", a: [power()] };
    if (t.o === "+") return power();
    if (t.id === "pi") return { n: Math.PI, pi: 1 };
    if (V.has(t.id)) return { v: t.id };
    if (t.id in FN) { if (op("(")) { i++; const a = [sum()]; while (op(",")) { i++; a.push(sum()); } if (!op(")")) throw 0; i++; return { f: t.id, a }; } return { f: t.id, a: [power()] }; }
    throw 0;
  };
  const post = () => { let e = atom(); for (;;) { if (op("!")) { i++; e = { f: "fact", a: [e] }; } else if (op("%")) { i++; e = { f: "/", a: [e, { n: 100 }] }; } else return e; } };
  const power = () => { const b = post(); if (op("^")) { i++; return { f: "^", a: [b, power()] }; } return b; };
  const term = () => { let e = power(); for (;;) { if (op("*") || op("/")) { const o = toks[i++].o; e = { f: o, a: [e, power()] }; } else if (toks[i] && ("id" in toks[i] || op("("))) e = { f: "*", a: [e, power()] }; else return e; } };
  const sum = () => { let e = term(); while (op("+") || op("-")) { const o = toks[i++].o; e = { f: o, a: [e, term()] }; } return e; };
  try { const e = sum(); return i === toks.length ? e : null; } catch { return null; }
}
export function run(t, vars = {}) {
  if ("n" in t) return t.n; if (t.v) { if (!(t.v in vars)) throw new Error(`no ${t.v}`); return vars[t.v]; }
  const a = t.a.map((x) => run(x, vars));
  switch (t.f) { case "+": return a[0] + a[1]; case "-": return a[0] - a[1]; case "*": return a[0] * a[1]; case "/": return a[1] === 0 ? NaN : a[0] / a[1]; case "^": return a[0] ** a[1]; case "neg": return -a[0]; case "fact": { if (!Number.isInteger(a[0]) || a[0] < 0 || a[0] > 170) return NaN; let r = 1; for (let k = 2; k <= a[0]; k++) r *= k; return r; } default: return FN[t.f](...a); }
}
/** The value of a sum, or null. calc("3/4 + 2/5") → 1.15 */
export function calc(src, vars) { const t = parse(src, vars ? Object.keys(vars) : []); if (!t) return null; try { const v = run(t, lower(vars)); return Number.isFinite(v) ? near(v) : null; } catch { return null; } }
const lower = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k.toLowerCase(), v]));
/** The same sum in exact fractions → [top, bottom], or null when it can't be exact. */
export function exact(src) {
  const t = parse(src); if (!t) return null;
  const fr = (n, d) => { if (!d) throw 0; const g = gcd(n, d) || 1, s = d < 0 ? -1 : 1; n = s * n / g; d = s * d / g; if (Math.abs(n) > 1e12 || d > 1e12) throw 0; return [n, d]; };
  const go = (e) => { if ("n" in e) { if (e.pi) throw 0; const p = 10 ** ((String(e.n).split(".")[1] || "").length); return fr(Math.round(e.n * p), p); } if (e.v) throw 0; const a = e.a.map(go);
    switch (e.f) { case "+": return fr(a[0][0] * a[1][1] + a[1][0] * a[0][1], a[0][1] * a[1][1]); case "-": return fr(a[0][0] * a[1][1] - a[1][0] * a[0][1], a[0][1] * a[1][1]); case "*": return fr(a[0][0] * a[1][0], a[0][1] * a[1][1]); case "/": return fr(a[0][0] * a[1][1], a[0][1] * a[1][0]); case "neg": return [-a[0][0], a[0][1]]; case "^": { const [p, q] = a[1]; if (q !== 1 || Math.abs(p) > 12) throw 0; let r = [1, 1]; for (let k = 0; k < Math.abs(p); k++) r = fr(r[0] * a[0][0], r[1] * a[0][1]); return p < 0 ? fr(r[1], r[0]) : r; } default: throw 0; } };
  try { return go(t); } catch { return null; }
}
export const frac = ([n, d]) => (d === 1 ? say(n) : `${n}/${d}`);
export const mixed = ([n, d]) => { if (d === 1 || Math.abs(n) < d) return frac([n, d]); const w = Math.trunc(n / d); return `${w} ${Math.abs(n) % d}/${d}`; };

/* ---------- numbers in words, Roman numerals ---------- */
const W1 = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" "), W10 = ", ,twenty,thirty,forty,fifty,sixty,seventy,eighty,ninety".split(",");
export function inWords(n) {
  if (n < 0) return `minus ${inWords(-n)}`; if (!Number.isInteger(n)) { const [a, b] = String(n).split("."); return `${inWords(Number(a))} point ${[...b].map((c) => W1[c]).join(" ")}`; }
  if (n < 20) return W1[n]; if (n < 100) return W10[Math.floor(n / 10)].trim() + (n % 10 ? `-${W1[n % 10]}` : ""); if (n < 1000) return `${W1[Math.floor(n / 100)]} hundred${n % 100 ? ` and ${inWords(n % 100)}` : ""}`;
  for (const [v, w] of [[1e12, "trillion"], [1e9, "billion"], [1e6, "million"], [1e3, "thousand"]]) if (n >= v) { const r = n % v; return `${inWords(Math.floor(n / v))} ${w}${r ? (r < 100 ? ` and ${inWords(r)}` : `, ${inWords(r)}`) : ""}`; }
  return String(n);
}
const ROM = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
export const toRoman = (n) => { let s = ""; for (const [v, r] of ROM) while (n >= v) { s += r; n -= v; } return s; };
export const fromRoman = (s) => { let t = s.toUpperCase(), n = 0; for (const [v, r] of ROM) while (t.startsWith(r)) { n += v; t = t.slice(r.length); } return t || toRoman(n) !== s.toUpperCase() ? null : n; };
