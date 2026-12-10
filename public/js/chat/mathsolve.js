// v2.42.6 Simrah's maths engine on the phone: math.js (Apache-2.0, github.com/josdejong/mathjs), served from this site
// so it works offline with no AI. Solves equations (linear, quadratic, cubic, and systems of linear equations),
// differentiates, simplifies and expands, converts units, works with matrices, statistics, combinations, and
// evaluates any expression (sin 30°, log, roots, fractions). Answers come with the working, in Markdown.
// Used by the chat (before the AI) and by Quick Solve (an instant answer while typing).

const SRC = "/vendor/mathjs/math.min.js";
let libP = null;
/** Loads math.js once (a classic script that sets window.math). In Node tests, set globalThis.math first. */
export function loadMath() {
  if (globalThis.math?.evaluate) return Promise.resolve(globalThis.math);
  return (libP ||= new Promise((ok, no) => {
    const sc = document.createElement("script"); sc.src = SRC; sc.async = true;
    sc.onload = () => (globalThis.math?.evaluate ? ok(globalThis.math) : no(new Error("The maths engine didn't load.")));
    sc.onerror = () => { libP = null; no(new Error("The maths engine isn't on this phone yet.")); };
    document.head.appendChild(sc);
  }));
}

const VERB = /^(?:please\s+)?(?:can you\s+)?(?:solve|calculate|compute|evaluate|work out|find|what(?:'s| is)|simplify|expand|factori[sz]e|differentiate|derive|integrate)\b/i;
/** Does this message look like maths the engine should try? Pure and cheap: used before loading anything. */
export function looksMath(text) {
  const t = String(text || "").trim();
  if (t.length < 3 || t.length > 400) return false;
  if (/\b(differentiate|derivative|d\/dx|simplify|expand|solve|determinant|det|inverse|transpose|matrix|mean|median|mode|standard deviation|std|variance|factorial|combinations?|permutations?|ncr|npr|gcd|hcf|lcm|prime factors?|roots? of)\b/i.test(t) && /[\dxyz]/.test(t)) return true;
  if (/\d\s*(km\/h|m\/s|mph|kph|°?[cfk]\b|kg|lbs?|ft|inch(es)?|cm|mm|ml|litres?|liters?|gallons?|kwh|joules?|calories?|hours?|minutes?|seconds?)\s+(to|in|into)\s+[a-z°/]+/i.test(t)) return true;
  if (/^\s*\d+\s*[cp]\s*\d+\s*\??$/i.test(t)) return true;
  if (/=/.test(t) && /[a-z]/i.test(t.replace(/\b(solve|for|and|find)\b/gi, "")) && /\d/.test(t)) return true;
  // a plain expression with functions or powers the quick calculator doesn't do
  return /\b(sin|cos|tan|asin|acos|atan|log|ln|log10|sqrt|cbrt|exp|abs|pi|nthroot)\b|\^|\d!|√/.test(t) && /\d/.test(t) && !/[a-z]{4,}/i.test(t.replace(/\b(sin|cos|tan|asin|acos|atan|log|ln|log10|sqrt|cbrt|exp|abs|pi|deg|degrees?|nthroot|of|what|is|the|calculate|evaluate|compute|work|out|find)\b/gi, ""));
}

/** Plain-language maths → math.js syntax. Pure. */
export function tidyExpr(s) {
  return String(s)
    .replace(/[×✕]/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/²/g, "^2").replace(/³/g, "^3")
    .replace(/√\s*\(/g, "sqrt(").replace(/√\s*(\d+(\.\d+)?)/g, "sqrt($1)")
    .replace(/\bln\s*\(/g, "log(").replace(/\bln\s+(\d+(\.\d+)?)/g, "log($1)").replace(/\blog\s+(\d+(\.\d+)?)/g, "log10($1)")
    .replace(/\b(sin|cos|tan)\s+(-?\d+(\.\d+)?)\s*(°|deg(rees?)?)/g, "$1($2 deg)").replace(/\b(sin|cos|tan)\s*\(\s*(-?\d+(\.\d+)?)\s*(°|degrees?)\s*\)/g, "$1($2 deg)").replace(/(\d)\s*°(?!\s*[cfk]\b)/gi, "$1 deg")
    .replace(/\bsquare root of\s*/gi, "sqrt ").replace(/\bsqrt\s+(\d+(\.\d+)?)/g, "sqrt($1)")
    .replace(/(\d),(\d{3})\b/g, "$1$2")
    .replace(/\?+\s*$/, "").trim();
}

const fmtNum = (math, v) => {
  if (typeof v === "number") return Number.isInteger(v) ? v.toLocaleString("en-GB") : String(Number(v.toPrecision(10)));
  try { return math.format(v, { precision: 10 }); } catch { return String(v); }
};

/** Coefficients of a polynomial in one variable (highest power last), or null. */
function polyCoeffs(math, expr, v) {
  try {
    const r = math.rationalize(expr, {}, true);
    if (r.variables.length !== 1 || r.variables[0] !== v || !r.coefficients?.length) return null;
    return r.coefficients.map(Number);
  } catch { return null; }
}
/** x ^ 2 * y → x²·y, for reading. Pure. */
export const pretty = (s) => String(s).replace(/\s*\^\s*2(?![\d.])/g, "²").replace(/\s*\^\s*3(?![\d.])/g, "³").replace(/\s*\^\s*/g, "^").replace(/(\d)\s*\*\s*([a-z(])/gi, "$1$2").replace(/\s*\*\s*/g, "·");
const clean = (x) => (Math.abs(x) < 1e-10 ? 0 : Number(x.toPrecision(10)));

function solveOne(math, lhs, rhs) {
  const f = `(${lhs}) - (${rhs})`;
  const node = math.parse(f);
  const vars = [...new Set(node.filter((n) => n.isSymbolNode && !math[n.name]).map((n) => n.name))];
  if (vars.length !== 1) return null;
  const v = vars[0], c = polyCoeffs(math, f, v);
  const simp = (() => { try { return c ? math.rationalize(f).toString() : math.simplify(f).toString(); } catch { return math.simplify(f).toString(); } })(); // powers in order: x² − 5x + 6
  const steps = [`Move everything to one side: **${pretty(simp)} = 0**`];
  if (!c) { // not a polynomial: look for roots numerically between -1000 and 1000
    const g = math.compile(f), roots = [];
    let px = -1000, py = g.evaluate({ [v]: px });
    for (let x = -1000 + 0.05; x <= 1000; x += 0.05) {
      const y = g.evaluate({ [v]: x });
      if (typeof y === "number" && typeof py === "number" && Number.isFinite(y) && Number.isFinite(py) && Math.sign(y) !== Math.sign(py)) {
        let a = px, b = x; for (let i = 0; i < 60; i++) { const m = (a + b) / 2, ym = g.evaluate({ [v]: m }); if (Math.sign(ym) === Math.sign(g.evaluate({ [v]: a }))) a = m; else b = m; }
        const r = clean((a + b) / 2); if (Math.abs(g.evaluate({ [v]: r })) < 1e-6 && !roots.some((q) => Math.abs(q - r) < 1e-6)) roots.push(r);
        if (roots.length >= 6) break;
      }
      px = x; py = y;
    }
    if (!roots.length) return null;
    return { v, roots, steps: [...steps, "Found where the two sides are equal, to 10 significant figures."] };
  }
  const deg = c.length - 1;
  if (deg === 1) {
    const [b, a] = c; const r = clean(-b / a);
    return { v, roots: [r], steps: [...steps, `This is linear: **${fmtNum(math, a)}${v} ${b < 0 ? "−" : "+"} ${fmtNum(math, Math.abs(b))} = 0**`, `So ${v} = ${fmtNum(math, -b)} ÷ ${fmtNum(math, a)}`] };
  }
  if (deg === 2) {
    const [C, B, A] = c, D = B * B - 4 * A * C;
    const st = [...steps, `Quadratic with a = ${fmtNum(math, A)}, b = ${fmtNum(math, B)}, c = ${fmtNum(math, C)}`, `Discriminant b² − 4ac = ${fmtNum(math, clean(D))}`, `${v} = (−b ± √(b² − 4ac)) ÷ 2a`];
    if (D < 0) { const re = clean(-B / (2 * A)), im = clean(Math.sqrt(-D) / (2 * A)); return { v, roots: [], complex: [`${re} + ${Math.abs(im)}i`, `${re} − ${Math.abs(im)}i`], steps: [...st, "The discriminant is negative, so there are no real solutions."] }; }
    const r1 = clean((-B + Math.sqrt(D)) / (2 * A)), r2 = clean((-B - Math.sqrt(D)) / (2 * A));
    return { v, roots: r1 === r2 ? [r1] : [r2, r1].sort((p, q) => p - q), steps: st };
  }
  if (deg >= 3 && deg <= 6) { // real roots numerically, then checked
    const g = (x) => c.reduce((s, k, i) => s + k * x ** i, 0), roots = [];
    for (let x = -1000; x <= 1000; x += 0.01) {
      const y0 = g(x), y1 = g(x + 0.01);
      if (y0 === 0 || Math.sign(y0) !== Math.sign(y1)) {
        let a = x, b = x + 0.01; for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (Math.sign(g(m)) === Math.sign(g(a))) a = m; else b = m; }
        const r = clean((a + b) / 2); if (!roots.some((q) => Math.abs(q - r) < 1e-6)) roots.push(r);
      }
    }
    return roots.length ? { v, roots, steps: [...steps, `A polynomial of degree ${deg}: its real roots, found numerically and checked.`] } : null;
  }
  return null;
}

/** "x + y = 10, x - y = 2" → the solution of a system of linear equations, or null. */
function solveSystem(math, eqs) {
  const fs = eqs.map(([l, r]) => `(${l}) - (${r})`);
  const vars = [...new Set(fs.flatMap((f) => math.parse(f).filter((n) => n.isSymbolNode && !math[n.name]).map((n) => n.name)))].sort();
  if (vars.length !== fs.length || vars.length < 2 || vars.length > 6) return null;
  const A = [], b = [];
  for (const f of fs) {
    const row = [];
    for (const v of vars) { const d = math.derivative(f, v); if (d.filter((n) => n.isSymbolNode && vars.includes(n.name)).length) return null; row.push(Number(d.evaluate())); }
    A.push(row); b.push(-Number(math.evaluate(f, Object.fromEntries(vars.map((v) => [v, 0])))));
  }
  if (Math.abs(math.det(A)) < 1e-12) return { vars, none: true };
  const x = math.lusolve(A, b).map((r) => clean(Number(r[0])));
  return { vars, x };
}

/**
 * Works the message out. Returns { md, kind } or null when it isn't maths the engine can do (then the AI answers).
 * Never throws.
 */
export async function solveMath(text) {
  if (!looksMath(text)) return null;
  let math; try { math = await loadMath(); } catch { return null; }
  try { return work(math, String(text)); } catch { return null; }
}

/** The engine itself, given math.js. Exported for tests. */
export function work(math, raw) {
  const t = raw.trim();
  const low = t.toLowerCase();
  let m;
  // derivative
  if ((m = /(?:differentiate|derivative of|d\/d([a-z])\s*(?:of)?)\s*(.+?)(?:\s+with respect to ([a-z]))?$/i.exec(t))) {
    const e0 = m[2].trim(), expr = tidyExpr(/^\((?:[^()]|\([^()]*\))*\)$/.test(e0) ? e0.slice(1, -1) : e0), v = m[3] || m[1] || (/[x]/.test(expr) ? "x" : (/[a-z]/.exec(expr.replace(/sin|cos|tan|log|sqrt|exp/g, "")) || ["x"])[0]);
    const d = math.simplify(math.derivative(expr, v));
    return { kind: "derivative", md: `**d/d${v} of ${pretty(expr)} = ${pretty(d.toString())}**\n\n*Worked out on your phone with Simrah's maths engine, no AI used.*` };
  }
  if ((m = /^(?:simplify|expand)\s+(.+)$/i.exec(t))) {
    const expr = tidyExpr(m[1]), out = (() => { try { return math.rationalize(expr).toString(); } catch { return math.simplify(expr).toString(); } })();
    return { kind: "simplify", md: `**${pretty(expr)} = ${pretty(out)}**\n\n*Worked out on your phone, no AI used.*` };
  }
  // statistics on a list of numbers
  if ((m = /\b(mean|average|median|mode|range|standard deviation|std|variance|sum)\b.*?((?:-?\d+(?:\.\d+)?\s*(?:,|and|\s)\s*){2,}-?\d+(?:\.\d+)?)/i.exec(low))) {
    const xs = m[2].split(/\s*(?:,|and|\s)\s*/).filter(Boolean).map(Number);
    const r = { mean: math.mean(xs), median: math.median(xs), mode: math.mode(xs), range: math.max(xs) - math.min(xs), sd: math.std(xs), sdp: math.std(xs, "uncorrected"), variance: math.variance(xs), sum: math.sum(xs) };
    const want = m[1];
    const lead = /mean|average/.test(want) ? `Mean = **${fmtNum(math, r.mean)}**` : /median/.test(want) ? `Median = **${fmtNum(math, r.median)}**` : /mode/.test(want) ? `Mode = **${r.mode.join(", ")}**` : /range/.test(want) ? `Range = **${fmtNum(math, r.range)}**` : /variance/.test(want) ? `Variance (sample) = **${fmtNum(math, r.variance)}**` : /sum/.test(want) ? `Sum = **${fmtNum(math, r.sum)}**` : `Standard deviation (sample) = **${fmtNum(math, r.sd)}**`;
    return { kind: "stats", md: `${lead}\n\nFor the ${xs.length} numbers ${xs.join(", ")}:\n\n| | |\n|---|---|\n| Mean | ${fmtNum(math, r.mean)} |\n| Median | ${fmtNum(math, r.median)} |\n| Mode | ${r.mode.join(", ")} |\n| Range | ${fmtNum(math, r.range)} |\n| Standard deviation (sample) | ${fmtNum(math, r.sd)} |\n| Standard deviation (population) | ${fmtNum(math, r.sdp)} |\n| Sum | ${fmtNum(math, r.sum)} |\n\n*Worked out on your phone, no AI used.*` };
  }
  // combinations, permutations, factorial, gcd/lcm, prime factors
  if ((m = /(\d+)\s*(?:c|ncr|choose)\s*(\d+)|combinations? of (\d+)\D+(\d+)/i.exec(low))) { const n = Number(m[1] || m[3]), k = Number(m[2] || m[4]); if (k <= n && n <= 1000) return { kind: "comb", md: `**${n}C${k} = ${fmtNum(math, math.combinations(n, k))}**\n\nWays to choose ${k} from ${n} when order doesn't matter: n! ÷ (k!(n − k)!).` }; }
  if ((m = /(\d+)\s*(?:p|npr)\s*(\d+)|permutations? of (\d+)\D+(\d+)/i.exec(low))) { const n = Number(m[1] || m[3]), k = Number(m[2] || m[4]); if (k <= n && n <= 1000) return { kind: "perm", md: `**${n}P${k} = ${fmtNum(math, math.permutations(n, k))}**\n\nWays to arrange ${k} from ${n} when order matters: n! ÷ (n − k)!.` }; }
  if ((m = /\b(gcd|hcf|lcm)\b\D*((?:\d+\D+)+\d+)/i.exec(low))) { const xs = m[2].match(/\d+/g).map(Number), f = /lcm/i.test(m[1]) ? "lcm" : "gcd"; return { kind: f, md: `**${f === "lcm" ? "LCM" : "HCF"} of ${xs.join(", ")} = ${math[f](...xs)}**` }; }
  if ((m = /prime factors? of (\d+)/i.exec(low))) { let n = Number(m[1]); const out = []; for (let p = 2; p * p <= n; p++) while (n % p === 0) { out.push(p); n /= p; } if (n > 1) out.push(n); return { kind: "primes", md: `**${m[1]} = ${out.join(" × ")}**` }; }
  // matrices: "determinant of [[1,2],[3,4]]", "inverse of [[...]]"
  if ((m = /(determinant|det|inverse|transpose)\b[^[]*(\[\[.+\]\])/i.exec(t))) {
    const M = math.evaluate(m[2]), op = m[1].toLowerCase();
    const out = op.startsWith("det") ? fmtNum(math, math.det(M)) : math.format(op === "inverse" ? math.inv(M) : math.transpose(M), { precision: 8 });
    return { kind: "matrix", md: `**${op.startsWith("det") ? "Determinant" : op === "inverse" ? "Inverse" : "Transpose"} = ${out}**\n\n*Worked out on your phone, no AI used.*` };
  }
  // equations
  const body = t.replace(/^(?:please\s+)?(?:can you\s+)?(?:solve|find|work out)\s*(?:for\s+[a-z]\s*)?[:,]?\s*/i, "").replace(/\s*(?:,\s*)?(?:find|solve for)\s+[a-z](?:\s+and\s+[a-z])*\s*\.?$/i, "");
  if (/=/.test(body)) {
    const eqs = body.split(/\s*(?:,|;|\band\b|\n)\s*/i).filter((s) => /=/.test(s)).map((s) => s.split("=").map((x) => tidyExpr(x).replace(/(\d)([a-z(])/gi, "$1*$2")));
    if (eqs.some((e) => e.length !== 2 || !e[0] || !e[1])) return null;
    if (eqs.length === 1) {
      const r = solveOne(math, eqs[0][0], eqs[0][1]);
      if (!r) return null;
      const ans = r.complex ? r.complex.map((z) => `${r.v} = ${z.replace(/^0 \+ /, "").replace(/^0 − /, "−").replace(/\b1i/, "i")}`).join(" or ") : r.roots.map((x) => `${r.v} = ${fmtNum(math, x)}`).join(" or ");
      const check = r.roots.length ? `\n\nCheck: putting ${r.v} = ${fmtNum(math, r.roots[0])} back in, both sides equal ${fmtNum(math, clean(math.evaluate(eqs[0][0], { [r.v]: r.roots[0] })))}.` : "";
      return { kind: "equation", md: `**${ans}**\n\n${r.steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}${check}\n\n*Worked out on your phone with Simrah's maths engine, no AI used.*` };
    }
    const s = solveSystem(math, eqs);
    if (!s) return null;
    if (s.none) return { kind: "system", md: "**These equations have no single solution** (they are parallel or the same line)." };
    return { kind: "system", md: `**${s.vars.map((v, i) => `${v} = ${fmtNum(math, s.x[i])}`).join(", ")}**\n\nSolved as a system of ${s.vars.length} linear equations (by elimination).\n\n*Worked out on your phone, no AI used.*` };
  }
  // units: "60 km/h to m/s", "5 feet in cm"
  if ((m = /^(?:convert\s+)?(-?\d+(?:\.\d+)?)\s*(.+?)\s+(?:to|in|into)\s+(.+?)\??$/i.exec(t))) {
    const U = { "km/h": "km/h", kph: "km/h", mph: "mi/h", "°c": "degC", c: "degC", celsius: "degC", "°f": "degF", f: "degF", fahrenheit: "degF", k: "K", kelvin: "K", feet: "ft", foot: "ft", miles: "mi", mile: "mi", litres: "L", litre: "L", liters: "L", liter: "L", l: "L", gallons: "gal", gallon: "gal", pounds: "lb", pound: "lb", lbs: "lb", hours: "hour", minutes: "minute", seconds: "second", calories: "cal", calorie: "cal", joules: "J", joule: "J" };
    const u = (s) => U[s.toLowerCase().trim()] || s.trim();
    try {
      const r = math.unit(Number(m[1]), u(m[2])).to(u(m[3]));
      return { kind: "units", md: `**${m[1]} ${m[2].trim()} = ${fmtNum(math, Number(r.toNumber(u(m[3])).toPrecision(8)))} ${m[3].trim()}**` };
    } catch { /* not units */ }
  }
  // a plain expression
  const expr = tidyExpr(t.replace(VERB, "").replace(/^\s*(?:the\s+)?(?:value of\s+)?/i, ""));
  if (!/\d/.test(expr) || /[a-z]{2,}/i.test(expr.replace(/\b(sin|cos|tan|asin|acos|atan|log|log10|sqrt|cbrt|exp|abs|pi|deg|nthroot|e)\b/g, ""))) return null;
  const v = math.evaluate(expr);
  if (typeof v === "function" || v == null) return null;
  return { kind: "expression", md: `**${expr.replace(/\*/g, "×")} = ${fmtNum(math, v)}**` };
}
