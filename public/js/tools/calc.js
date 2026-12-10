// v1.64 the scientific calculator's arithmetic: an expression read by a small parser (never eval), in degrees or
// radians. Shared by the calculator page and the tests.
import { sup } from "../mathText.js";

const FN = {
  sin: (x, d) => Math.sin(d ? (x * Math.PI) / 180 : x), cos: (x, d) => Math.cos(d ? (x * Math.PI) / 180 : x), tan: (x, d) => Math.tan(d ? (x * Math.PI) / 180 : x),
  asin: (x, d) => (d ? (Math.asin(x) * 180) / Math.PI : Math.asin(x)), acos: (x, d) => (d ? (Math.acos(x) * 180) / Math.PI : Math.acos(x)), atan: (x, d) => (d ? (Math.atan(x) * 180) / Math.PI : Math.atan(x)),
  ln: (x) => Math.log(x), log: (x) => Math.log10(x), sqrt: (x) => Math.sqrt(x), cbrt: (x) => Math.cbrt(x), abs: (x) => Math.abs(x), exp: (x) => Math.exp(x),
};
function fact(n) {
  if (n < 0 || !Number.isInteger(n)) throw new Error("Factorial needs a whole number");
  if (n > 170) return Infinity;
  let r = 1; for (let i = 2; i <= n; i++) r *= i; return r;
}
/** Tokens: numbers, names, operators and brackets. The symbols on the keys (×, ÷, −, √, π) are read too. */
export function tokens(src) {
  const s = String(src).replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/√/g, "sqrt").replace(/π/g, "pi").replace(/\s+/g, "");
  const out = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    const num = /^(\d+\.?\d*|\.\d+)(E[+-]?\d+)?/i.exec(s.slice(i));
    if (num) { out.push({ t: "n", v: Number(num[0]) }); i += num[0].length; continue; }
    const name = /^[a-z]+/i.exec(s.slice(i));
    if (name) { out.push({ t: "w", v: name[0].toLowerCase() }); i += name[0].length; continue; }
    if ("+-*/^()!%,".includes(c)) { out.push({ t: c }); i++; continue; }
    throw new Error(`“${c}” isn't something the calculator reads`);
  }
  return out;
}
/** The value of an expression. ans: the last answer; deg: angles in degrees. */
export function evaluate(src, { ans = 0, deg = true } = {}) {
  // Brackets left open at the end are closed, as on a hand-held calculator: "√(16" is √(16).
  const open = (String(src).match(/\(/g) || []).length - (String(src).match(/\)/g) || []).length;
  const tk = tokens(String(src) + ")".repeat(Math.max(0, open)));
  let i = 0;
  const peek = () => tk[i], take = (t) => (tk[i]?.t === t ? tk[i++] : null);
  const need = (t) => { if (!take(t)) throw new Error(t === ")" ? "A bracket isn't closed" : "The expression isn't finished"); };
  const startsValue = (x) => x && (x.t === "n" || x.t === "w" || x.t === "(");
  function expr() { let v = term(); for (;;) { if (take("+")) v += term(); else if (take("-")) v -= term(); else return v; } }
  function term() {
    let v = unary();
    for (;;) {
      if (take("*")) v *= unary();
      else if (take("/")) { const d = unary(); v /= d; }
      else if (startsValue(peek())) v *= unary(); // 2π, 3(4+1), 2sin(30)
      else return v;
    }
  }
  function unary() { if (take("-")) return -unary(); if (take("+")) return unary(); return power(); }
  function power() { const b = postfix(); if (take("^")) return b ** unary(); return b; }
  function postfix() {
    let v = atom();
    for (;;) { if (take("!")) v = fact(v); else if (take("%")) v /= 100; else return v; }
  }
  function atom() {
    const x = tk[i++];
    if (!x) throw new Error("The expression isn't finished");
    if (x.t === "n") return x.v;
    if (x.t === "(") { const v = expr(); need(")"); return v; }
    if (x.t === "w") {
      if (x.v === "pi") return Math.PI;
      if (x.v === "e") return Math.E;
      if (x.v === "ans") return ans;
      const f = FN[x.v];
      if (!f) throw new Error(`“${x.v}” isn't a function the calculator knows`);
      if (take("(")) { const v = expr(); need(")"); return f(v, deg); }
      return f(power(), deg); // sin 30, √9
    }
    throw new Error("Something is missing before “" + x.t + "”");
  }
  const v = expr();
  if (i < tk.length) throw new Error(tk[i].t === ")" ? "There's a closing bracket too many" : "The expression isn't finished");
  if (Number.isNaN(v)) throw new Error("No answer (outside what the function accepts)");
  return v;
}
/** The typed sum as it is written: 2^3 → 2³, cbrt( → ∛(. Only for showing; the sum itself keeps what was typed. */
export const pretty = (e) => String(e).replace(/\^(\d{1,3})(?![\d.])/g, (m, d) => sup(d) ?? m).replace(/\^\(1÷/g, "^(1/").replace(/cbrt\(/g, "∛(").replace(/\*/g, "×");

/** A result as people write it: up to 12 significant figures, tiny rounding errors removed. */
export function show(v) {
  if (!Number.isFinite(v)) return v > 0 ? "∞" : v < 0 ? "−∞" : "No answer";
  if (Math.abs(v) < 1e-12) return "0";
  const a = Math.abs(v);
  if (a >= 1e12 || a < 1e-6) return v.toExponential(8).replace(/\.?0+e/, "e").replace(/e([+-])(\d+)/, (_, s, d) => `×10${s === "-" ? "⁻" : ""}${sup(d)}`); // v1.65.3 ×10¹⁴, not ×10^14
  return String(Number(v.toPrecision(12)));
}
