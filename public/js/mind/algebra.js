// v3.4 Algebra with letters: put numbers in for letters, collect like terms, expand, factorise, differentiate, integrate.
// A polynomial is a Map from powers ("x2y1") to a number. Pure.
import { exact, frac, gcd, near, say } from "./num.js";

const out = (head, steps = [], extra = {}) => ({ used: -1, md: `**${head}**${steps.length ? `\n\n${steps.map((s) => `- ${s}`).join("\n")}` : ""}`, ...extra });
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹", up = (n) => (n === 1 ? "" : String(n).replace(/\d/g, (d) => SUP[d]).replace("-", "⁻")), low = (s) => s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (d) => `^${[...d].map((c) => SUP.indexOf(c)).join("")}`);
const key = (p) => Object.keys(p).filter((v) => p[v]).sort().map((v) => `${v}${p[v]}`).join(""), un = (k) => Object.fromEntries([...k.matchAll(/([a-z])(\d+)/g)].map((m) => [m[1], Number(m[2])]));
const add = (a, b, s = 1) => { const r = new Map(a); for (const [k, v] of b) { const x = near((r.get(k) || 0) + s * v); if (Math.abs(x) < 1e-12) r.delete(k); else r.set(k, x); } return r; };
const mul = (a, b) => { let r = new Map(); for (const [k, v] of a) for (const [j, w] of b) { const p = un(k), q = un(j); for (const x in q) p[x] = (p[x] || 0) + q[x]; r = add(r, new Map([[key(p), v * w]])); } return r; };
/** "3x^2 - 2(x+1)" → a polynomial, or null when it isn't one. */
export function poly(src) {
  const s = low(src).replace(/\s+/g, "").replace(/[×·*]/g, "*").replace(/−/g, "-").replace(/÷/g, "/"); let i = 0; if (!s || s.length > 120 || !/^[a-z\d+\-*/^().]+$/.test(s)) return null;
  const prim = () => { if (s[i] === "(") { i++; const e = sum(); if (s[i++] !== ")") throw 0; return e; } let m = /^\d+(?:\.\d+)?/.exec(s.slice(i)); if (m) { i += m[0].length; return new Map(Number(m[0]) ? [["", Number(m[0])]] : []); } m = /^[a-z]/.exec(s.slice(i)); if (m) { i++; return new Map([[`${m[0]}1`, 1]]); } throw 0; };
  const pow = () => { let b = prim(); while (s[i] === "^") { i++; const m = /^\d+/.exec(s.slice(i)); if (!m || Number(m[0]) > 8) throw 0; i += m[0].length; let r = new Map([["", 1]]); for (let n = 0; n < Number(m[0]); n++) r = mul(r, b); b = r; } return b; };
  const term = () => { let a = s[i] === "-" ? (i++, mul(new Map([["", -1]]), pow())) : pow(); for (;;) { if (s[i] === "*") { i++; a = mul(a, pow()); } else if (s[i] === "/") { i++; const d = pow(); if (d.size !== 1 || !d.has("")) throw 0; a = mul(a, new Map([["", 1 / d.get("")]])); } else if (i < s.length && /[a-z\d(]/.test(s[i])) a = mul(a, pow()); else return a; } };
  const sum = () => { if (s[i] === "+") i++; let a = term(); while (s[i] === "+" || s[i] === "-") { const g = s[i++] === "-" ? -1 : 1; a = add(a, term(), g); } return a; };
  try { const r = sum(); return i === s.length ? r : null; } catch { return null; }
}
const deg = (k) => Object.values(un(k)).reduce((a, b) => a + b, 0), order = (p) => [...p].sort((a, b) => deg(b[0]) - deg(a[0]) || (a[0] < b[0] ? -1 : 1));
const num = (v) => (Number.isInteger(v) ? String(v) : (() => { const f = [2, 3, 4, 5, 6, 7, 8, 9, 10, 12].find((d) => Math.abs(v * d - Math.round(v * d)) < 1e-9); return f ? `${Math.round(v * f)}/${f}` : say(v); })());
const mono = (k) => { const p = un(k); return Object.keys(p).map((v) => v + up(p[v])).join(""); };
export const show = (p) => { const l = order(p); if (!l.length) return "0"; return l.map(([k, v], i) => { const a = Math.abs(v), n = num(a), c = k && a === 1 ? "" : /\//.test(n) && k ? `(${n})` : n; return `${i ? (v < 0 ? " − " : " + ") : v < 0 ? "−" : ""}${c}${mono(k)}`; }).join(""); };
const letters = (p) => [...new Set([...p.keys()].flatMap((k) => Object.keys(un(k))))];

/** Common factor, difference of two squares, and ax² + bx + c with whole-number answers. */
export function factorise(p) {
  const l = order(p); if (!l.length || l.some(([, v]) => !Number.isInteger(v))) return null; const steps = []; let g = l.map(([, v]) => Math.abs(v)).reduce(gcd), common = un(l[0][0]); for (const [k] of l) { const q = un(k); for (const v in common) common[v] = Math.min(common[v], q[v] || 0); } const ck = key(common); if (l[0][1] < 0) g = -g;
  const inner = new Map(l.map(([k, v]) => { const q = un(k); for (const x in common) q[x] -= common[x]; return [key(q), v / g]; })), front = g === 1 && !ck ? "" : `${g === 1 ? "" : g === -1 ? "−" : String(g).replace("-", "−")}${mono(ck)}`; if (front) steps.push(`Take out what is common, ${front}: ${front}(${show(inner)})`);
  const V = letters(inner), T = order(inner); let body = null;
  if (V.length === 1 && deg(T[0][0]) === 2) { const x = V[0], a = inner.get(`${x}2`), b = inner.get(`${x}1`) || 0, c = inner.get("") || 0, D = b * b - 4 * a * c, r = Math.sqrt(D); if (D >= 0 && Number.isInteger(r)) { const f = (top) => { const bot = 2 * a, h = gcd(Math.abs(top), Math.abs(bot)) || 1, u = bot / h, w = -top / h; return [u < 0 ? -u : u, u < 0 ? -w : w]; }, A = f(-b + r), B = f(-b - r), br = ([u, w]) => `(${u === 1 ? "" : u}${x} ${w < 0 ? "−" : "+"} ${Math.abs(w)})`; if (A[0] * B[0] === Math.abs(a) && A[1] && B[1]) { body = A[0] === B[0] && A[1] === B[1] ? `${br(A)}²` : br(B) + br(A); steps.push(b ? `Two numbers that multiply to ${a * c} and add to ${b}: ${say((b - r) / 2)} and ${say((b + r) / 2)}` : "This is a difference of two squares: a² − b² = (a − b)(a + b)"); } } }
  if (!body && T.length === 2 && T[0][1] > 0 && T[1][1] < 0) { const rt = ([k, v]) => { const q = un(k), s = Math.sqrt(Math.abs(v)); if (!Number.isInteger(s) || Object.values(q).some((n) => n % 2)) return null; for (const x in q) q[x] /= 2; return `${s === 1 && k ? "" : s}${mono(key(q))}`; }, A = rt(T[0]), B = rt(T[1]); if (A && B) { body = `(${A} − ${B})(${A} + ${B})`; steps.push("This is a difference of two squares: a² − b² = (a − b)(a + b)"); } }
  if (!front && !body) return null; const head = body ? `${front}${body}` : `${front}(${show(inner)})`; return { head, steps };
}
const EXPR = "[\\da-z+\\-−*×/÷^().⁰¹²³⁴⁵⁶⁷⁸⁹ ]+";
export function algebra({ t }) {
  if (t.length > 200 || !/[a-z]/.test(t)) return null; let m;
  // values for letters: "if x is 4 and y is 7, what is 3x + 2y"
  const vals = [...t.matchAll(/\b([a-z])\s*(?:=|is|equals|to be)\s*(-?\d+(?:\.\d+)?)(?![a-z\d^(])/g)];
  if (vals.length && vals.length <= 5 && (m = new RegExp(`(?:what is|find|evaluate|calculate|work out|determine|value of|then|solve)(?: the value of)? (${EXPR}?)(?: (?:if|when|where|given|for)\\b.*)?$`).exec(t.replace(/\b(?:the value of|value of) /g, "")))) {
    const p = poly(m[1].replace(/\b(?:if|when|where|given|for)\b.*/, "")), S = Object.fromEntries(vals.map((x) => [x[1], Number(x[2])])); if (p && letters(p).length && letters(p).every((v) => v in S) && letters(p).length === vals.length) { const shown = low(m[1].trim()).replace(/\s+/g, " "); let r = 0; for (const [k, v] of p) { const q = un(k); r += v * Object.keys(q).reduce((a, x) => a * S[x] ** q[x], 1); } return out(num(near(r)), [`Put ${vals.map((x) => `${x[1]} = ${x[2]}`).join(", ")} into ${show(p) === shown ? shown : m[1].trim()}`, `${order(p).map(([k, w], i) => [k, i ? Math.abs(w) : w, i ? (w < 0 ? " − " : " + ") : ""]).map(([k, v, sg]) => sg + (k ? `${v === 1 ? "" : `${num(v)} × `}${Object.entries(un(k)).map(([x, n]) => `${S[x] < 0 ? `(${S[x]})` : S[x]}${up(n)}`).join(" × ")}` : num(v))).join("")} = **${num(near(r))}**`]); }
  }
  if ((m = new RegExp(`^(?:please )?(?:(factori[sz]e|factor|expand|simplify|collect like terms(?: in)?|open the brackets?(?: in)?|remove the brackets?(?: in)?)|(differentiate|find dy/dx(?: (?:if|of|when))?|derivative of|find the derivative of|what is the derivative of|d/dx(?: of)?)|(integrate|find the integral of|integral of|what is the integral of))(?: completely| fully| the expression)?:? (?:y ?= ?|f\\(x\\) ?= ?)?(${EXPR})$`).exec(t))) {
    const src = m[4].replace(/ (?:with respect to|w\.?r\.?t\.?) [a-z]$/, "").replace(/\bd ?x$/, "").trim(), p = poly(src); if (!p || !letters(p).length) return null;
    if (m[1] && /^factor/.test(m[1])) { const f = factorise(p); return f ? out(f.head, [...f.steps, "Check by multiplying the brackets out again"]) : letters(p).length === 1 ? out(`${show(p)} does not factorise with whole numbers`, ["No pair of whole numbers multiplies and adds to what is needed. For its roots, use the quadratic formula."]) : null; }
    if (m[1]) return out(show(p), [/\(/.test(src) ? "Multiply everything inside the bracket by what is outside it" : "Put terms with the same letters and powers together", `${src} = **${show(p)}**`]);
    const x = letters(p).includes("x") ? "x" : letters(p)[0]; let r = new Map(); const steps = [];
    for (const [k, v] of order(p)) { const q = un(k), n = q[x] || 0; if (m[2]) { if (!n) { steps.push(`${show(new Map([[k, v]]))} is constant, so it becomes 0`); continue; } q[x] = n - 1; const one = new Map([[key(q), v * n]]); steps.push(`${show(new Map([[k, v]]))} becomes ${show(one)}`); r = add(r, one); } else { q[x] = n + 1; const one = new Map([[key(q), v / (n + 1)]]); steps.push(`${show(new Map([[k, v]]))} becomes ${show(one)}`); r = add(r, one); } }
    return out(m[2] ? `dy/d${x} = ${show(r)}` : `${show(r)} + C`, [m[2] ? `Rule: ${x}ⁿ becomes n${x}ⁿ⁻¹` : `Rule: ${x}ⁿ becomes ${x}ⁿ⁺¹ ÷ (n + 1)`, ...steps]);
  }
  return null;
}
