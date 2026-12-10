// v1.65.3 Maths as it is written, not as it is said. Animated lessons used to put the narration's words on the
// cards ("x squared minus S x plus P equals 0", "minus b over a"); cards now show x² − Sx + P = 0 and a stacked
// −b/a, while the voice still reads words (voice.js forSpeech turns the symbols back into speech). Boards saved
// before are converted as they are drawn, so nothing has to be written again.
//
// Two passes, both plain functions with no DOM so the server and the tests can use them too:
// - tidyMath: what AI models type for maths in plain text (x^2, sqrt(…), \frac{a}{b}, \pm, <=) as real symbols.
// - toNotation: spoken maths as symbols, only on lines that are clearly maths, and only where both sides of a word
//   like "plus", "times" or "over" are maths, so ordinary sentences ("plus a free gift", "over the years") stay.

const SUP = { 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹", "+": "⁺", "-": "⁻", "−": "⁻", "=": "⁼", "(": "⁽", ")": "⁾", n: "ⁿ", i: "ⁱ", x: "ˣ", y: "ʸ", a: "ᵃ", b: "ᵇ", c: "ᶜ", d: "ᵈ", e: "ᵉ", k: "ᵏ", m: "ᵐ", p: "ᵖ", r: "ʳ", t: "ᵗ" };
/** A short exponent as superscript characters, or null when one of its characters has no superscript. */
export const sup = (s) => { const c = [...String(s)]; return c.length && c.every((x) => SUP[x]) ? c.map((x) => SUP[x]).join("") : null; };
const SUPS = "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱˣʸᵃᵇᶜᵈᵉᵏᵐᵖʳᵗ";

const GREEK = { alpha: "α", beta: "β", gamma: "γ", delta: "Δ", theta: "θ", lambda: "λ", mu: "μ", pi: "π", sigma: "σ", omega: "ω", phi: "φ" };
const NUM = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, hundred: 100 };

/* ---------- typed maths (carets, LaTeX) ---------- */

const LATEX = { times: "×", div: "÷", pm: "±", mp: "∓", le: "≤", leq: "≤", ge: "≥", geq: "≥", ne: "≠", neq: "≠", approx: "≈", cdot: "·", infty: "∞", degree: "°", circ: "°", to: "→", rightarrow: "→", Rightarrow: "⇒", therefore: "∴", sum: "Σ", Delta: "Δ", ...GREEK };
/** Carets, sqrt() and LaTeX as symbols: x^2 → x², x^(n+1) → xⁿ⁺¹, \frac{a}{b} → a/b, \sqrt{x} → √x. Leaves other text alone. */
export function tidyMath(text) {
  let t = String(text ?? "");
  if (!/[\\^]|sqrt|<=|>=|!=|\+-|\+\/-|\s=\s/.test(t)) return t;
  t = t.replace(/\$\$?([^$\n]*[\\^][^$\n]*)\$\$?/g, "$1") // $x^2$ → x^2 (a lone "$5" stays money)
    .replace(/\\left|\\right|\\displaystyle|\\,|\\;|\\!/g, "")
    .replace(/\\(?:d|t)?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_, a, b) => `${wrap(a)}/${wrap(b)}`)
    .replace(/\\sqrt\s*\[3\]\s*\{([^{}]*)\}/g, (_, a) => `∛${wrap(a)}`)
    .replace(/\\sqrt\s*\{([^{}]*)\}/g, (_, a) => `√${wrap(a)}`)
    .replace(/\\text\s*\{([^{}]*)\}/g, "$1")
    .replace(/\\([A-Za-z]+)/g, (m, w) => LATEX[w] ?? m)
    .replace(/\bsqrt\s*\(/g, "√(")
    .replace(/\bcbrt\s*\(/g, "∛(")
    .replace(/\^\s*\{([^{}]{1,8})\}|\^\s*\(([^()]{1,8})\)|\^\s*(-?[0-9]{1,3}|[a-z](?![a-z]))/g, (m, a, b, c) => {
      const raw = (a ?? b ?? c).replace(/\s+/g, "");
      return sup(raw) ?? m;
    })
    .replace(/<=/g, "≤").replace(/>=/g, "≥").replace(/!=/g, "≠").replace(/\+\/-|\+-(?=\s|\d|[a-z])/g, "±")
    .replace(/[{}]/g, "");
  // In an equation a hyphen is a minus sign: "x² - 5x = 0" → "x² − 5x = 0", "= -3" → "= −3".
  if (/=|[²³]/.test(t)) t = t.replace(new RegExp(String.raw`(${L})\s+-\s+(?=${R})`, "g"), "$1 − ").replace(/(^|[\s(=,])-(?=[\dA-Za-zα-ω(√])/g, "$1−");
  return t;
}
const wrap = (s) => (/^-?[\w.²³]+$/.test(s.trim()) ? s.trim() : `(${s.trim()})`);

/* ---------- spoken maths ---------- */

// A line is maths when it uses words only maths uses, next to numbers, single-letter names or Greek letters.
const MATH_WORDS = /\b(squared|cubed|equals|is equal to|minus|square root|cube root|to the power|divided by|multiplied by|open bracket|close bracket|plus or minus|greater than|less than)\b/i;
const GREEK_WORD = /\b(?:alpha|beta|gamma|delta|theta|lambda|sigma)\b/gi;
const MATH_THINGS = /\d|(?:^|[\s(])[A-Za-z](?=$|[\s),.;:])|\b(?:alpha|beta|gamma|delta|theta|lambda|pi|sigma)\b/i;
export const isSpokenMath = (t) => (MATH_WORDS.test(t) && MATH_THINGS.test(t)) || (String(t).match(GREEK_WORD) || []).length >= 2; // "alpha and beta"

// What can stand on either side of an operator: a number, a single-letter name, a Greek letter, a closing bracket or
// an exponent; on the right also a sign, a root or an opening bracket.
const L = String.raw`(?:\d|(?<![A-Za-z])[A-Za-z]|[α-ωΔπ)%°${SUPS}])`;
const NUMW = Object.keys(NUM).join("|");
const R = String.raw`(?:\d|[A-Za-z](?![A-Za-z])|[α-ωΔπ(√∛−]|(?:${NUMW})\b)`;
const OPS = "=+−×÷±<>≤≥≠≈";

/** Spoken maths on a line as notation: "minus b over a equals minus 3" → "−b/a = −3". Lines that are not maths come back as they were. */
export function toNotation(text) {
  let t = String(text ?? "");
  if (!isSpokenMath(t)) return t;
  const bin = (words, sym) => { t = t.replace(new RegExp(String.raw`(${L})\s+(?:${words})\s+(?=${R})`, "gi"), `$1 ${sym} `); };
  t = t.replace(/\b(alpha|beta|gamma|delta|theta|lambda|sigma|omega|phi|pi)\b/gi, (w) => GREEK[w.toLowerCase()])
    .replace(/\b(?:open(?:ing)?|left) brackets?\s*/gi, "(")
    .replace(/\s*\b(?:close|closing|right) brackets?\b/gi, ")")
    .replace(/\bplus or minus\b|\bplus minus\b/gi, "±")
    .replace(/\b(?:is |are )?(?:greater than or equal to|more than or equal to)\b/gi, "≥")
    .replace(/\b(?:is |are )?less than or equal to\b/gi, "≤")
    .replace(/\b(?:is not equal to|are not equal to|not equal to|does not equal)\b/gi, "≠")
    .replace(/\b(?:is |are )?approximately(?: equal to)?\b/gi, "≈")
    .replace(/\b(?:is |are )?equal to\b|\bequals\b/gi, "=")
    .replace(/\b(?:the )?square root of\s+/gi, "√").replace(/\b(?:the )?cube root of\s+/gi, "∛")
    .replace(/\s+(?:raised )?to the power(?: of)?\s+(\w+)/gi, (m, p) => sup(NUM[p.toLowerCase()] ?? p) ?? m)
    .replace(/\s+squared\b/gi, "²").replace(/\s+cubed\b/gi, "³")
    .replace(/(\d)\s*(?:per ?cent)\b/gi, "$1%")
    .replace(/(=\s*)([^=]+?)\s+all over\s+(\S+)/gi, "$1($2) over $3"); // "x = −b ± … all over 2a": the whole top is the numerator
  bin("is greater than|greater than", ">");
  bin("is less than|less than", "<");
  // A minus between two things takes away; anywhere else it is the sign of what follows ("equals minus 3" → "= −3").
  t = t.replace(new RegExp(String.raw`(${L})\s+minus\s+(?=${R})`, "gi"), "$1 − ")
    .replace(new RegExp(String.raw`\b(?:minus|negative)\s+(?=${R})`, "gi"), "−");
  bin("plus", "+");
  bin("times|multiplied by", "×");
  bin("divided by", "÷");
  t = t.replace(new RegExp(String.raw`(${L})\s+over\s+(?=${R})`, "gi"), "$1/");
  // Number words next to a symbol: "= zero" → "= 0", "−three" → "−3".
  const nw = new RegExp(String.raw`(?<=[${OPS}(/]\s?)(${NUMW})\b|\b(${NUMW})(?=\s?[${OPS}/)])`, "gi");
  t = t.replace(nw, (w) => String(NUM[w.toLowerCase()]));
  // Names written side by side multiply: "2 x" → "2x", "S x" → "Sx", "4 a c" → "4ac" (only before a symbol, the end, or another name).
  const side = new RegExp(String.raw`((?:^|[\s(${OPS}/])(?:\d+(?:\.\d+)?[A-Za-zα-ωΔπ]?|[A-Za-zα-ωΔπ])[${SUPS}]*)\s+([A-Za-zα-ω])(?=[${SUPS}]|$|[\s,.;:)/](?![A-Za-z]{2}))`, "g");
  for (let i = 0; i < 4; i++) { const was = t; t = t.replace(side, "$1$2"); if (t === was) break; }
  return t.replace(/\(\s+/g, "(").replace(/\s+\)/g, ")").replace(/\s+([²³])/g, "$1").replace(/[ \t]{2,}/g, " ").trim();
}

/** The two passes together, with a thin no-break space after each operator so a line breaks before a sign, never after it. */
export function mathText(text) {
  const t = toNotation(tidyMath(text));
  return t.replace(new RegExp(String.raw` ([${OPS}]) `, "g"), " $1 ");
}

/** Text split into strings and {num, den} fractions for drawing a stacked fraction: "−b/a = −3" → ["−", {num:"b", den:"a"}, " = −3"]. */
export function mathParts(text) {
  const t = String(text ?? "");
  if (!t.includes("/") || !/[=+−×÷±√²³]/.test(t)) return [t];
  const part = String.raw`(?:\((?:[^()]|\([^()]*\)){1,60}\)|\d+(?:\.\d+)?[A-Za-zα-ω]{0,3}[${SUPS}]*|[A-Za-zα-ωΔπ]{1,2}[${SUPS}]*)`;
  const re = new RegExp(String.raw`(?<![\w/:.])(${part})\/(${part})(?![\w/])`, "g");
  const out = [];
  let at = 0, m;
  while ((m = re.exec(t))) {
    if (m.index > at) out.push(t.slice(at, m.index));
    const bare = (s) => (/^\(.*\)$/.test(s) ? s.slice(1, -1) : s);
    out.push({ num: bare(m[1]), den: bare(m[2]) });
    at = m.index + m[0].length;
  }
  if (at < t.length) out.push(t.slice(at));
  return out;
}
