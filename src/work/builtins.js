// v2.59 Simrah Work: the built-in tools. Each one answers a kind of task exactly, on the server, with no AI call, so a
// task that one of them can do costs nothing. They are deliberately conservative: `match` returns arguments only when
// the task is clearly that kind of job, because a wrong exact answer is worse than handing the task to the AI.
//
//   match(text, ctx) → args | null     ctx = { now: Date, files: [{ name, text }] }
//   run(args, ctx)   → { summary, md }   summary is one short line for the task card, md is the answer in Markdown
import { ANALYST } from "./analyst.js";
import { MORE } from "./moreTools.js";
import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { MAX_TEXT, clip, ToolError, fmt, money, num, NUM, subjectOf, MONTHS, DAY_NAMES, DATE_RE, day0, parseDate, longDate, parseCsv, csvCell, mdTable, stripAsk } from "./util.js";
export { ToolError, fmt };



/* ---------- a safe calculator (no eval) ---------- */
const FUNCS = { sqrt: Math.sqrt, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil, ln: Math.log, log: Math.log10, sin: Math.sin, cos: Math.cos, tan: Math.tan, exp: Math.exp, min: Math.min, max: Math.max, pow: Math.pow };
export function evaluate(src) {
  const s = String(src).replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/(\d)\s*x\s*(?=[\d(])/gi, "$1*").replace(/\bpi\b/gi, String(Math.PI));
  let i = 0;
  const peek = () => s[i], ws = () => { while (s[i] === " " || s[i] === "\t") i++; };
  const fail = () => { throw new ToolError("I couldn't read that sum."); };
  function expr() { let v = term(); for (ws(); s[i] === "+" || s[i] === "-"; ws()) { const op = s[i++]; const r = term(); v = op === "+" ? v + r : v - r; } return v; }
  function term() { let v = power(); for (ws(); s[i] === "*" || s[i] === "/"; ws()) { const op = s[i++]; const r = power(); if (op === "/" && r === 0) throw new ToolError("That divides by zero."); v = op === "*" ? v * r : v / r; } return v; }
  function power() { const b = unary(); ws(); if (s[i] === "^") { i++; return Math.pow(b, power()); } return b; }
  function unary() { ws(); if (s[i] === "-") { i++; return -unary(); } if (s[i] === "+") { i++; return unary(); } return postfix(); }
  function postfix() { let v = atom(); ws(); while (s[i] === "%") { i++; v /= 100; ws(); } return v; }
  function atom() {
    ws();
    if (s[i] === "(") { i++; const v = expr(); ws(); if (s[i] !== ")") fail(); i++; return v; }
    const f = /^[a-z]+/i.exec(s.slice(i));
    if (f) {
      const name = f[0].toLowerCase(); if (!FUNCS[name]) fail();
      i += name.length; ws(); if (s[i] !== "(") fail(); i++;
      const args = [expr()]; for (ws(); s[i] === ","; ws()) { i++; args.push(expr()); }
      ws(); if (s[i] !== ")") fail(); i++;
      return FUNCS[name](...args);
    }
    const m = /^(\d{1,3}(,\d{3})+|\d+)(\.\d+)?|^\.\d+/.exec(s.slice(i)); if (!m) fail();
    i += m[0].length; return Number(m[0].replace(/,/g, ""));
  }
  const v = expr(); ws(); if (i < s.length) fail();
  if (!Number.isFinite(v)) throw new ToolError("That doesn't give a number.");
  return v;
}

/* ---------- units ---------- */
const UNITS = (() => {
  const T = {};
  const add = (kind, base, list) => { for (const [names, f] of list) for (const n of names.split("|")) T[n] = { kind, f, name: names.split("|")[0] }; void base; };
  add("length", "m", [["m|metre|metres|meter|meters", 1], ["km|kilometre|kilometres|kilometer|kilometers", 1000], ["cm|centimetre|centimetres|centimeter|centimeters", 0.01], ["mm|millimetre|millimetres|millimeter|millimeters", 0.001], ["mi|mile|miles", 1609.344], ["yd|yard|yards", 0.9144], ["ft|foot|feet", 0.3048], ["in|inch|inches", 0.0254]]);
  add("mass", "kg", [["kg|kilogram|kilograms|kilo|kilos", 1], ["g|gram|grams", 0.001], ["mg|milligram|milligrams", 1e-6], ["lb|lbs|pound|pounds", 0.45359237], ["oz|ounce|ounces", 0.028349523125], ["t|tonne|tonnes|ton|tons", 1000]]);
  add("volume", "l", [["l|litre|litres|liter|liters", 1], ["ml|millilitre|millilitres|milliliter|milliliters", 0.001], ["gal|gallon|gallons", 3.785411784], ["cup|cups", 0.2365882365], ["tbsp|tablespoon|tablespoons", 0.01478676478], ["tsp|teaspoon|teaspoons", 0.00492892159]]);
  add("speed", "m/s", [["m/s", 1], ["km/h|kmh|kph", 1 / 3.6], ["mph", 0.44704], ["knot|knots|kn", 0.514444]]);
  add("data", "b", [["b|byte|bytes", 1], ["kb|kilobyte|kilobytes", 1024], ["mb|megabyte|megabytes", 1048576], ["gb|gigabyte|gigabytes", 1073741824], ["tb|terabyte|terabytes", 1099511627776]]);
  add("area", "m2", [["m2|sqm", 1], ["km2|sqkm", 1e6], ["ha|hectare|hectares", 10000], ["acre|acres", 4046.8564224], ["ft2|sqft", 0.09290304]]);
  return T;
})();
const TEMP = { c: "c", celsius: "c", "°c": "c", f: "f", fahrenheit: "f", "°f": "f", k: "k", kelvin: "k" };
function convertUnit(v, from, to) {
  const a = TEMP[from], b = TEMP[to];
  if (a && b) { const c = a === "c" ? v : a === "f" ? (v - 32) * 5 / 9 : v - 273.15; return { value: b === "c" ? c : b === "f" ? c * 9 / 5 + 32 : c + 273.15, from: a.toUpperCase(), to: b.toUpperCase(), temp: true }; }
  const x = UNITS[from], y = UNITS[to];
  if (!x || !y) throw new ToolError("I don't know one of those units.");
  if (x.kind !== y.kind) throw new ToolError(`${from} is a unit of ${x.kind} and ${to} is a unit of ${y.kind}, so they can't be converted.`);
  return { value: v * x.f / y.f, from: x.name, to: y.name };
}

/* ---------- dates ---------- */


/* ---------- the tools ---------- */

const BASE = [
  {
    id: "percent", label: "Percentages, VAT and discounts", desc: "What is 15% of 2400, increase 50000 by 7.5%, 20% off 15000, VAT on 120000, percentage change from 200 to 250, profit margin.",
    match(text) {
      const t = stripAsk(text).replace(/[₦$£€]/g, "");
      let m;
      if ((m = new RegExp(`^(?:what(?:'s| is)\\s+)?(${NUM})\\s*%\\s*of\\s*(${NUM})$`, "i").exec(t))) return { op: "of", p: num(m[1]), v: num(m[2]) };
      if ((m = new RegExp(`^(?:add|apply|include)\\s+(${NUM})\\s*%\\s*(?:vat|tax|interest|markup|commission)?\\s*(?:to|on)\\s+(${NUM})$`, "i").exec(t))) return { op: "up", p: num(m[1]), v: num(m[2]) };
      if ((m = new RegExp(`^(?:take|deduct|subtract|remove)\\s+(${NUM})\\s*%\\s*(?:off|from)\\s+(${NUM})$`, "i").exec(t))) return { op: "down", p: num(m[1]), v: num(m[2]) };
      if ((m = new RegExp(`^(increase|raise|add|reduce|decrease|cut|deduct)\\s+(${NUM})\\s+by\\s+(${NUM})\\s*%$`, "i").exec(t))) return { op: /^(increase|raise|add)/i.test(m[1]) ? "up" : "down", v: num(m[2]), p: num(m[3]) };
      if ((m = new RegExp(`^(${NUM})\\s*%\\s*(?:off|discount(?: on| off)?)\\s*(${NUM})$`, "i").exec(t))) return { op: "down", p: num(m[1]), v: num(m[2]) };
      if ((m = new RegExp(`^(?:vat|tax)(?:\\s+at\\s+(${NUM})\\s*%)?\\s+(?:on|of)\\s+(${NUM})$`, "i").exec(t))) return { op: "vat", p: m[1] ? num(m[1]) : 7.5, v: num(m[2]) };
      if ((m = new RegExp(`^(?:percentage|percent|%)\\s+(?:change|increase|decrease|difference)\\s+(?:from|between)\\s+(${NUM})\\s+(?:to|and)\\s+(${NUM})$`, "i").exec(t))) return { op: "change", a: num(m[1]), b: num(m[2]) };
      if ((m = new RegExp(`^(?:what\\s+percent(?:age)?\\s+is|(?:what|how much)\\s*%\\s+is)\\s+(${NUM})\\s+of\\s+(${NUM})$`, "i").exec(t))) return { op: "ratio", a: num(m[1]), b: num(m[2]) };
      if ((m = new RegExp(`^profit\\s+margin\\s+(?:with\\s+|for\\s+)?cost\\s+(${NUM})\\s+(?:and\\s+)?(?:price|selling price|sell(?:ing)?(?: at)?)\\s+(${NUM})$`, "i").exec(t))) return { op: "margin", cost: num(m[1]), price: num(m[2]) };
      return null;
    },
    run(a) {
      switch (a.op) {
        case "of": { const r = a.v * a.p / 100; return { summary: `${fmt(a.p)}% of ${fmt(a.v)} = ${fmt(r)}`, md: `**${fmt(a.p)}% of ${fmt(a.v)} = ${fmt(r)}**` }; }
        case "up": case "down": { const d = a.v * a.p / 100, r = a.op === "up" ? a.v + d : a.v - d; return { summary: `${fmt(a.v)} ${a.op === "up" ? "+" : "−"} ${fmt(a.p)}% = ${fmt(r)}`, md: `**${fmt(r)}**\n\n${fmt(a.v)} ${a.op === "up" ? "plus" : "minus"} ${fmt(a.p)}% (${fmt(d)}).` }; }
        case "vat": { const v = a.v * a.p / 100; return { summary: `VAT ${fmt(a.p)}% on ${fmt(a.v)} = ${fmt(v)}`, md: `| | Amount |\n| --- | ---: |\n| Before tax | ${money(a.v)} |\n| VAT (${fmt(a.p)}%) | ${money(v)} |\n| **Total** | **${money(a.v + v)}** |` }; }
        case "change": { if (a.a === 0) throw new ToolError("A change from 0 has no percentage."); const r = (a.b - a.a) / Math.abs(a.a) * 100; return { summary: `${fmt(a.a)} → ${fmt(a.b)} is ${r >= 0 ? "+" : ""}${fmt(r, 2)}%`, md: `**${r >= 0 ? "An increase" : "A decrease"} of ${fmt(Math.abs(r), 2)}%** (from ${fmt(a.a)} to ${fmt(a.b)}).` }; }
        case "ratio": { if (a.b === 0) throw new ToolError("That divides by zero."); const r = a.a / a.b * 100; return { summary: `${fmt(a.a)} is ${fmt(r, 2)}% of ${fmt(a.b)}`, md: `**${fmt(a.a)} is ${fmt(r, 2)}% of ${fmt(a.b)}.**` }; }
        default: { if (a.price === 0) throw new ToolError("The price can't be 0."); const profit = a.price - a.cost; return { summary: `Margin ${fmt(profit / a.price * 100, 2)}%`, md: `| | |\n| --- | ---: |\n| Profit | ${money(profit)} |\n| Margin (on price) | ${fmt(profit / a.price * 100, 2)}% |\n| Markup (on cost) | ${a.cost ? `${fmt(profit / a.cost * 100, 2)}%` : "n/a"} |` }; }
      }
    },
  },
  {
    id: "calc", label: "Calculator", desc: "Sums and expressions: (12 + 8) × 3, 2^10, sqrt(144), 1,250 / 5.",
    match(text) {
      const t = stripAsk(text).replace(/^(?:calculate|compute|work out|what(?:'s| is)|solve|evaluate)\s+/i, "").replace(/\s*=\s*\??$/, "").replace(/[₦$£€]/g, "");
      if (!/\d/.test(t) || t.length > 200) return null;
      if (!/^[\d\s+\-*/^().,%×÷−xX]+$|^(?:[\d\s+\-*/^().,%×÷−]|(?:sqrt|abs|round|floor|ceil|ln|log|sin|cos|tan|exp|min|max|pow|pi)\b)+$/i.test(t)) return null;
      if (!/[+\-*/^×÷−%]|\b(?:sqrt|abs|round|floor|ceil|ln|log|sin|cos|tan|exp|min|max|pow)\b|\dx\d|\d\s+x\s+\d/i.test(t)) return null;
      return { expr: t };
    },
    run({ expr }) { const v = evaluate(expr); return { summary: `${clip(expr, 60)} = ${fmt(v)}`, md: `**${fmt(v)}**\n\n\`${clip(expr, 120)}\`` }; },
  },
  {
    id: "stats", label: "Sum, average, median", desc: "Sum, average, median, min or max of a list of numbers: average of 4, 8, 15.",
    match(text, ctx) {
      const t = stripAsk(text); const m = /^(?:what(?:'s| is)\s+)?(?:the\s+)?(sum|total|average|mean|median|min(?:imum)?|max(?:imum)?|smallest|largest|biggest|range|count)\s+(?:of|for)\s+(?:these\s+|the\s+)?(?:numbers\s+)?(.+)$/i.exec(t);
      let list = m ? m[2] : "";
      if (!m) { const k = /^(sum|total|average|mean|median|min(?:imum)?|max(?:imum)?|range)\b[^:]*:\s*([\s\S]+)$/i.exec(t); if (!k) return null; list = k[2]; return finish(k[1], list); }
      return finish(m[1], list);
      function finish(op, l) {
        const nums = (l.match(new RegExp(NUM, "g")) || []).map(num).filter(Number.isFinite);
        if (nums.length < 2 || nums.length > 5000) return null;
        const rest = l.replace(new RegExp(NUM, "g"), "").replace(/[\s,;+and&]/gi, "");
        if (rest.length > 2) return null;
        void ctx; return { op: op.toLowerCase(), nums };
      }
    },
    run({ op, nums }) {
      const s = [...nums].sort((a, b) => a - b), sum = nums.reduce((x, y) => x + y, 0), n = nums.length;
      const median = n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
      const all = { Count: n, Sum: sum, Average: sum / n, Median: median, Smallest: s[0], Largest: s[n - 1], Range: s[n - 1] - s[0] };
      const pick = /^(sum|total)/.test(op) ? "Sum" : /^(average|mean)/.test(op) ? "Average" : /^median/.test(op) ? "Median" : /^(min|smallest)/.test(op) ? "Smallest" : /^(max|largest|biggest)/.test(op) ? "Largest" : /^range/.test(op) ? "Range" : "Count";
      return { summary: `${pick} of ${n} numbers = ${fmt(all[pick])}`, md: `**${pick}: ${fmt(all[pick])}**\n\n| | |\n| --- | ---: |\n${Object.entries(all).map(([k, v]) => `| ${k} | ${fmt(v)} |`).join("\n")}` };
    },
  },
  {
    id: "units", label: "Unit conversion", desc: "Convert lengths, weights, volumes, speeds, temperatures and data sizes: 5 km to miles, 72 F to C.",
    match(text) {
      const t = stripAsk(text).replace(/^convert\s+/i, "").replace(/^how many\s+/i, "");
      const m = new RegExp(`^(${NUM})\\s*(°?[a-z]+(?:/[a-z]+)?\\d?)\\s+(?:to|in|into|as)\\s+(°?[a-z]+(?:/[a-z]+)?\\d?)$`, "i").exec(t);
      if (!m) return null;
      const from = m[2].toLowerCase(), to = m[3].toLowerCase();
      if (!((UNITS[from] || TEMP[from]) && (UNITS[to] || TEMP[to]))) return null;
      return { v: num(m[1]), from, to };
    },
    run({ v, from, to }) { const r = convertUnit(v, from, to); return { summary: `${fmt(v)} ${from} = ${fmt(r.value)} ${to}`, md: `**${fmt(v)} ${r.from} = ${fmt(r.value)} ${r.to}**` }; },
  },
  {
    id: "dates", label: "Date calculator", desc: "Days between two dates, what day a date falls on, add days to a date, days until a date.",
    match(text, ctx) {
      const t = stripAsk(text); let m;
      const D = `(${DATE_RE})`;
      if ((m = new RegExp(`^(?:how many\\s+)?days?\\s+(?:are there\\s+)?between\\s+${D}\\s+and\\s+${D}$`, "i").exec(t))) return { op: "between", a: m[1], b: m[2] };
      if ((m = new RegExp(`^(?:how many\\s+)?days?\\s+(?:until|till|to|left until|remaining until)\\s+${D}$`, "i").exec(t))) return { op: "between", a: "today", b: m[1] };
      if ((m = new RegExp(`^(?:how many\\s+)?days?\\s+since\\s+${D}$`, "i").exec(t))) return { op: "between", a: m[1], b: "today" };
      if ((m = new RegExp(`^what\\s+day\\s+(?:of the week\\s+)?(?:is|was|will be)\\s+${D}$`, "i").exec(t))) return { op: "weekday", a: m[1] };
      if ((m = new RegExp(`^(?:add|plus)\\s+(\\d+)\\s+(day|week|month)s?\\s+to\\s+${D}$`, "i").exec(t))) return { op: "add", n: +m[1], unit: m[2].toLowerCase(), a: m[3], sign: 1 };
      if ((m = new RegExp(`^(?:subtract|minus)\\s+(\\d+)\\s+(day|week|month)s?\\s+from\\s+${D}$`, "i").exec(t))) return { op: "add", n: +m[1], unit: m[2].toLowerCase(), a: m[3], sign: -1 };
      if ((m = new RegExp(`^(?:what(?:'s| is)\\s+the\\s+date|what\\s+date\\s+is\\s+it|what(?:'s| is)\\s+today(?:'s date)?|what day is it(?: today)?)$`, "i").exec(t))) { void ctx; return { op: "weekday", a: "today" }; }
      return null;
    },
    run(a, ctx) {
      const now = ctx?.now || new Date(), A = parseDate(a.a, now); if (!A) throw new ToolError("I couldn't read that date.");
      if (a.op === "weekday") return { summary: longDate(A), md: `**${longDate(A)}**` };
      if (a.op === "add") {
        const d = new Date(+A); if (a.unit === "month") d.setUTCMonth(d.getUTCMonth() + a.sign * a.n); else d.setUTCDate(d.getUTCDate() + a.sign * a.n * (a.unit === "week" ? 7 : 1));
        return { summary: longDate(d), md: `**${longDate(d)}**\n\n${a.sign > 0 ? "Added" : "Subtracted"} ${a.n} ${a.unit}${a.n === 1 ? "" : "s"} ${a.sign > 0 ? "to" : "from"} ${longDate(A)}.` };
      }
      const B = parseDate(a.b, now); if (!B) throw new ToolError("I couldn't read the second date.");
      const days = Math.round((+B - +A) / 864e5), w = Math.floor(Math.abs(days) / 7), r = Math.abs(days) % 7;
      return { summary: `${Math.abs(days).toLocaleString("en-US")} days${days < 0 ? " (earlier)" : ""}`, md: `**${Math.abs(days).toLocaleString("en-US")} day${Math.abs(days) === 1 ? "" : "s"}**${days < 0 ? " (the second date is earlier)" : ""}\n\nThat is ${w} week${w === 1 ? "" : "s"} and ${r} day${r === 1 ? "" : "s"}, from ${longDate(A)} to ${longDate(B)}.` };
    },
  },
  {
    id: "finance", label: "Loans and interest", desc: "Monthly loan payment, simple and compound interest: loan 500000 at 10% for 12 months; compound 100000 at 8% for 5 years.",
    match(text) {
      const t = stripAsk(text).replace(/[₦$£€]/g, ""); let m;
      if ((m = new RegExp(`^(?:monthly payment on\\s+|loan(?: of)?\\s+)(${NUM})\\s+at\\s+(${NUM})\\s*%(?:\\s+(?:a year|per year|per annum|pa|annual))?\\s+for\\s+(\\d+)\\s*(month|year)s?$`, "i").exec(t))) return { op: "loan", p: num(m[1]), r: num(m[2]), n: +m[3] * (/year/i.test(m[4]) ? 12 : 1) };
      if ((m = new RegExp(`^(simple|compound)\\s+interest(?: on)?\\s+(${NUM})\\s+at\\s+(${NUM})\\s*%(?:\\s+(?:a year|per year|per annum|pa|annual))?\\s+for\\s+(${NUM})\\s*(month|year)s?$`, "i").exec(t)) || (m = new RegExp(`^(simple|compound)\\s+(${NUM})\\s+at\\s+(${NUM})\\s*%(?:\\s+(?:a year|per year|per annum|pa|annual))?\\s+for\\s+(${NUM})\\s*(month|year)s?$`, "i").exec(t))) return { op: m[1].toLowerCase(), p: num(m[2]), r: num(m[3]), years: num(m[4]) / (/month/i.test(m[5]) ? 12 : 1) };
      return null;
    },
    run(a) {
      if (a.op === "loan") {
        if (a.n < 1 || a.n > 600) throw new ToolError("Choose a loan of 1 to 600 months.");
        const i = a.r / 1200, pay = i === 0 ? a.p / a.n : a.p * i / (1 - Math.pow(1 + i, -a.n)), total = pay * a.n;
        return { summary: `Monthly payment ${money(pay)}`, md: `| | |\n| --- | ---: |\n| **Monthly payment** | **${money(pay)}** |\n| Months | ${a.n} |\n| Total paid | ${money(total)} |\n| Total interest | ${money(total - a.p)} |\n\n_Equal monthly payments on a reducing balance, at ${fmt(a.r)}% a year._` };
      }
      const simple = a.op === "simple", total = simple ? a.p * (1 + a.r / 100 * a.years) : a.p * Math.pow(1 + a.r / 100, a.years);
      return { summary: `${simple ? "Simple" : "Compound"} interest: ${money(total - a.p)}`, md: `| | |\n| --- | ---: |\n| Principal | ${money(a.p)} |\n| Interest (${simple ? "simple" : "compounded yearly"}) | ${money(total - a.p)} |\n| **Total** | **${money(total)}** |` };
    },
  },
  {
    id: "textstats", label: "Count words and characters", desc: "Words, characters, sentences and reading time of a text or an attached file.",
    match(text, ctx) {
      if (!/\b(count|how many|word count|character count|reading time)\b/i.test(text) || !/\b(words?|characters?|letters?|sentences?|reading time)\b/i.test(text)) return null;
      const body = subjectOf(text, ctx); return body.length >= 2 ? { body: clip(body, MAX_TEXT) } : null;
    },
    run({ body }) {
      const words = (body.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length, chars = body.length, noSpace = body.replace(/\s/g, "").length, sentences = (body.match(/[^.!?]+[.!?]+(\s|$)/g) || [body.trim() ? body : ""]).filter((x) => x.trim()).length, paras = body.split(/\n\s*\n/).filter((x) => x.trim()).length;
      const mins = Math.max(1, Math.round(words / 230));
      return { summary: `${words.toLocaleString("en-US")} words, ${chars.toLocaleString("en-US")} characters`, md: `| | |\n| --- | ---: |\n| Words | ${words.toLocaleString("en-US")} |\n| Characters | ${chars.toLocaleString("en-US")} |\n| Characters without spaces | ${noSpace.toLocaleString("en-US")} |\n| Sentences | ${sentences} |\n| Paragraphs | ${paras} |\n| Reading time | about ${mins} min |` };
    },
  },
  {
    id: "textops", label: "Tidy and transform text", desc: "Upper or lower case, title case, sort lines, remove duplicate lines, number lines, reverse, make a slug.",
    match(text, ctx) {
      const t = text.toLowerCase(); let op = "";
      if (/\b(uppercase|upper case|capital letters|all caps)\b/.test(t)) op = "upper";
      else if (/\b(lowercase|lower case)\b/.test(t)) op = "lower";
      else if (/\btitle case\b/.test(t)) op = "title";
      else if (/\b(remove|delete|drop)\s+(the\s+)?duplicate(s| lines)?\b|\bdedupe\b|\bde-duplicate\b/.test(t)) op = "dedupe";
      else if (/\bsort\b.*\b(lines?|alphabetical(ly)?|list|a-z|z-a)\b/.test(t)) op = /z-a|descending|reverse/.test(t) ? "sortdesc" : "sort";
      else if (/\bnumber\s+(the\s+|these\s+|each\s+)?lines\b|\badd line numbers\b/.test(t)) op = "number";
      else if (/\breverse\s+(the\s+)?(text|lines|order|this)\b/.test(t)) op = /lines|order/.test(t) ? "revlines" : "reverse";
      else if (/\b(slug|url[- ]friendly)\b/.test(t)) op = "slug";
      else if (/\b(trim|clean up)\s+(the\s+)?(whitespace|spaces|blank lines)\b/.test(t)) op = "trim";
      if (!op) return null;
      const body = subjectOf(text, ctx); return body.length >= 1 ? { op, body: clip(body, MAX_TEXT) } : null;
    },
    run({ op, body }) {
      const lines = body.split(/\r?\n/);
      const out = {
        upper: () => body.toUpperCase(), lower: () => body.toLowerCase(), title: () => body.toLowerCase().replace(/(^|[\s(\-"“])([\p{L}])/gu, (m, a, b) => a + b.toUpperCase()),
        dedupe: () => { const seen = new Set(); return lines.filter((l) => { const k = l.trim().toLowerCase(); if (!k || seen.has(k)) return !k; seen.add(k); return true; }).join("\n"); },
        sort: () => [...lines].filter((l) => l.trim()).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true })).join("\n"),
        sortdesc: () => [...lines].filter((l) => l.trim()).sort((a, b) => b.localeCompare(a, undefined, { sensitivity: "base", numeric: true })).join("\n"),
        number: () => lines.map((l, i) => `${i + 1}. ${l}`).join("\n"), reverse: () => [...body].reverse().join(""), revlines: () => [...lines].reverse().join("\n"),
        slug: () => body.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""),
        trim: () => lines.map((l) => l.trim().replace(/\s{2,}/g, " ")).filter((l, i, a) => l || (i && a[i - 1])).join("\n").trim(),
      }[op]();
      const label = { upper: "Uppercase", lower: "Lowercase", title: "Title case", dedupe: "Duplicates removed", sort: "Sorted A–Z", sortdesc: "Sorted Z–A", number: "Numbered", reverse: "Reversed", revlines: "Lines reversed", slug: "Slug", trim: "Tidied" }[op];
      return { summary: `${label} (${out.length.toLocaleString("en-US")} characters)`, md: `${label}:\n\n\`\`\`\n${out.replace(/```/g, "'''")}\n\`\`\``, text: out };
    },
  },
  {
    id: "data", label: "JSON and CSV", desc: "Format or check JSON, turn JSON into CSV, CSV into JSON, or CSV into a table.",
    match(text, ctx) {
      const t = text.toLowerCase(); let op = "";
      if (/\bcsv\b.*\b(to|into|as)\b.*\bjson\b/.test(t)) op = "csv2json";
      else if (/\bjson\b.*\b(to|into|as)\b.*\bcsv\b/.test(t)) op = "json2csv";
      else if (/\bcsv\b.*\b(to|into|as)\b.*\btable\b|\btable\b.*\bfrom\b.*\bcsv\b/.test(t)) op = "csv2table";
      else if (/\b(format|pretty[- ]?print|beautify|validate|check|minify|lint|prettify)\b.*\bjson\b|\bjson\b.*\b(format|validate|minify|valid)\b/.test(t)) op = /minify/.test(t) ? "minify" : "format";
      if (!op) return null;
      const body = subjectOf(text, ctx); return body.length >= 2 ? { op, body: clip(body, MAX_TEXT) } : null;
    },
    run({ op, body }) {
      if (op === "csv2json" || op === "csv2table") {
        const rows = parseCsv(body); if (rows.length < 1) throw new ToolError("There is no CSV to read.");
        if (op === "csv2table") return { summary: `Table of ${rows.length - 1} rows`, md: mdTable(rows) };
        const head = rows[0].map((h2, i) => h2.trim() || `column${i + 1}`), objs = rows.slice(1).map((r) => Object.fromEntries(head.map((h2, i) => [h2, r[i] ?? ""])));
        return { summary: `${objs.length} records`, md: `\`\`\`json\n${JSON.stringify(objs, null, 2)}\n\`\`\``, text: JSON.stringify(objs, null, 2) };
      }
      let j; try { j = JSON.parse(body.replace(/^```json\s*|```$/g, "")); } catch (e) { throw new ToolError(`That isn't valid JSON: ${clip(e.message, 140)}`); }
      if (op === "json2csv") {
        const arr = Array.isArray(j) ? j : [j]; if (!arr.every((x) => x && typeof x === "object" && !Array.isArray(x))) throw new ToolError("JSON to CSV needs a list of objects.");
        const cols = [...new Set(arr.flatMap((x) => Object.keys(x)))], csv = [cols.map(csvCell).join(","), ...arr.map((x) => cols.map((c) => csvCell(x[c])).join(","))].join("\n");
        return { summary: `${arr.length} rows, ${cols.length} columns`, md: `\`\`\`csv\n${csv}\n\`\`\``, text: csv };
      }
      const out = op === "minify" ? JSON.stringify(j) : JSON.stringify(j, null, 2);
      return { summary: "Valid JSON", md: `Valid JSON.\n\n\`\`\`json\n${out}\n\`\`\``, text: out };
    },
  },
  {
    id: "extract", label: "Pull out emails, links, numbers", desc: "List the emails, links, phone numbers, dates or numbers in a text or file.",
    match(text, ctx) {
      const m = /\b(extract|find|list|pull out|get)\b[^.:\n]{0,30}\b(e-?mail addresses|emails?|urls?|links?|phone numbers?|numbers|dates|hashtags|mentions)\b/i.exec(text); if (!m) return null;
      const body = subjectOf(text, ctx); return body.length >= 3 ? { kind: m[2].toLowerCase().replace(/[- ]/g, ""), body: clip(body, MAX_TEXT) } : null;
    },
    run({ kind, body }) {
      const re = /^email/.test(kind) ? /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g : /^(url|link)/.test(kind) ? /https?:\/\/[^\s<>"')\]]+/g : /^phone/.test(kind) ? /(?:\+\d{1,3}[\s-]?)?(?:\(?\d{2,4}\)?[\s-]?)?\d{3}[\s-]?\d{3,4}(?:[\s-]?\d{2,4})?/g : /^date/.test(kind) ? new RegExp(DATE_RE, "gi") : /^hashtag/.test(kind) ? /#[\p{L}\p{N}_]+/gu : /^mention/.test(kind) ? /@[\w]+/g : /\d[\d,]*(?:\.\d+)?/g;
      const found = [...new Set((body.match(re) || []).map((x) => x.trim().replace(/[.,;]+$/, "")))].filter((x) => !/^phone/.test(kind) || x.replace(/\D/g, "").length >= 7);
      return { summary: `${found.length} found`, md: found.length ? `**${found.length} found**\n\n${found.slice(0, 300).map((x) => `- ${x}`).join("\n")}` : "Nothing like that was found in the text.", text: found.join("\n") };
    },
  },
  {
    id: "generate", label: "Generate: UUID, password, hash, random", desc: "A UUID, a random password, a random number, a coin flip or dice roll, SHA-256 of a text, Base64 encode or decode.",
    match(text) {
      const t = stripAsk(text); let m;
      if (/^(?:generate|make|create|give me)?\s*(?:a\s+)?(?:new\s+)?(?:uuid|guid)$/i.test(t)) return { op: "uuid" };
      if ((m = /^(?:generate|make|create|give me)\s+(?:a\s+)?(?:strong\s+|secure\s+|random\s+)*password(?:\s+(?:(?:of|with)\s+)?(\d{1,3})\s*(?:characters|chars|letters))?$/i.exec(t)) || (m = /^(?:strong |random |secure )password(?:\s+(?:(?:of|with)\s+)?(\d{1,3})\s*(?:characters|chars))?$/i.exec(t))) return { op: "password", n: m[1] ? +m[1] : 16 };
      if ((m = /^(?:pick|give me|generate)\s+(?:a\s+)?random\s+number\s+(?:between|from)\s+(-?\d+)\s+(?:and|to)\s+(-?\d+)$/i.exec(t))) return { op: "random", a: +m[1], b: +m[2] };
      if (/^(?:flip|toss)\s+a\s+coin$/i.test(t)) return { op: "coin" };
      if ((m = /^roll\s+(?:a\s+|(\d{1,2})\s+)?(?:dice|die|d(\d{1,3}))s?$/i.exec(t))) return { op: "dice", n: m[1] ? +m[1] : 1, sides: m[2] ? +m[2] : 6 };
      if ((m = /^(sha-?256|sha-?1|md5|sha-?512)\s+(?:hash\s+)?(?:of\s+)?(.+)$/i.exec(t)) || (m = /^hash\s+(.+?)\s+with\s+(sha-?256|sha-?1|md5|sha-?512)$/i.exec(t))) { const alg = /^(sha|md)/i.test(m[1]) ? m[1] : m[2], body = /^(sha|md)/i.test(m[1]) ? m[2] : m[1]; return { op: "hash", alg: alg.toLowerCase().replace("-", ""), body: body.replace(/^["“']|["”']$/g, "") }; }
      if ((m = /^base64\s+(encode|decode)\s+(.+)$/i.exec(t))) return { op: `b64${m[1].toLowerCase()}`, body: m[2].replace(/^["“']|["”']$/g, "") };
      return null;
    },
    run(a) {
      switch (a.op) {
        case "uuid": { const u = randomUUID(); return { summary: u, md: `\`${u}\`` }; }
        case "password": { const n = Math.max(8, Math.min(128, a.n)), set = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_=+"; let p = ""; for (let i = 0; i < n; i++) p += set[randomInt(set.length)]; return { summary: `Password of ${n} characters`, md: `\`${p}\`\n\n_Made on the server just now and not kept. Save it in a password manager._` }; }
        case "random": { const lo = Math.min(a.a, a.b), hi = Math.max(a.a, a.b); if (hi - lo > 2 ** 40) throw new ToolError("That range is too wide."); const v = randomInt(lo, hi + 1); return { summary: `${v}`, md: `**${v}**` }; }
        case "coin": { const v = randomInt(2) ? "Heads" : "Tails"; return { summary: v, md: `**${v}**` }; }
        case "dice": { const n = Math.max(1, Math.min(20, a.n)), s = Math.max(2, Math.min(1000, a.sides)), r = Array.from({ length: n }, () => randomInt(1, s + 1)); return { summary: `${r.join(", ")}${n > 1 ? ` (total ${r.reduce((x, y) => x + y, 0)})` : ""}`, md: `**${r.join(", ")}**${n > 1 ? `\n\nTotal ${r.reduce((x, y) => x + y, 0)}` : ""}` }; }
        case "hash": { const alg = { sha256: "sha256", sha1: "sha1", md5: "md5", sha512: "sha512" }[a.alg]; if (!alg) throw new ToolError("I can hash with SHA-256, SHA-512, SHA-1 or MD5."); const hx = createHash(alg).update(a.body).digest("hex"); return { summary: `${alg.toUpperCase()}: ${hx.slice(0, 16)}…`, md: `**${alg.toUpperCase()}**\n\n\`${hx}\`` }; }
        case "b64encode": return { summary: "Base64 encoded", md: `\`${Buffer.from(a.body, "utf8").toString("base64")}\`` };
        default: { if (!/^[A-Za-z0-9+/_-]+={0,2}$/.test(a.body)) throw new ToolError("That isn't valid Base64."); return { summary: "Base64 decoded", md: `\`\`\`\n${Buffer.from(a.body, "base64").toString("utf8").replace(/```/g, "'''")}\n\`\`\`` }; }
      }
    },
  },
];

/** The file tools come first (they look for "make … in Excel"), then the everyday tools, then the small ones. */
export const BUILTINS = [...MORE.slice(0, 2), ANALYST, ...MORE.slice(2, 3), ...BASE, ...MORE.slice(3)]; // v3.0 the analyst before "text to a sheet": it reads the table first
export const BUILTIN_BY_ID = Object.fromEntries(BUILTINS.map((t) => [t.id, t]));
export const builtinCatalogue = (deny = null) => BUILTINS.map(({ id, label, desc }) => ({ id, label, desc, ...(deny?.tools?.has(id) ? { locked: deny.env } : {}) }));

/** The first built-in that clearly fits this task, with its arguments; null when none does. */
export function matchBuiltin(text, ctx = {}) {
  const t = clip(text, 20_000).trim(); if (!t) return null;
  for (const tool of BUILTINS) {
    if (ctx.deny?.tools?.has(tool.id)) continue; // v2.76 another workspace's tool
    let args = null; try { args = tool.match(t, ctx); } catch { args = null; }
    if (args && tool.id === "workbook" && ctx.deny?.templates?.has(args.id)) continue; // an invoice, payroll… workbook is a Business tool
    if (args) return { tool: tool.id, args };
  }
  return null;
}
export function runBuiltin(id, args, ctx = {}) {
  const tool = BUILTIN_BY_ID[id]; if (!tool) throw new ToolError("Unknown tool.");
  const r = tool.run(args, ctx); return { summary: clip(r.summary, 160), md: clip(r.md, 60_000), ...(r.text !== undefined ? { text: clip(r.text, MAX_TEXT) } : {}), ...(r.files?.length ? { files: r.files } : {}) };
}
