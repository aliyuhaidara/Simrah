// v2.59.1 Simrah Work: more built-in tools, all exact and free. Three of them make files (an Excel workbook from a template,
// a Word document from text, an Excel sheet from a CSV or JSON table); the rest are the small jobs people do all day:
// number to words, Roman numerals, number bases, GPA, age, time zones, colours, word counts and readability, lorem ipsum,
// Unix timestamps, splitting a bill, savings goals, break-even, ROI and loan schedules.
// Same shape as builtins.js: match(text, ctx) → args | null, run(args, ctx) → { summary, md, files? }.
import { ToolError, DATE_RE, NUM, clip, fmt, longDate, money, num, parseCsv, parseDate, stripAsk, subjectOf } from "./util.js";
import { buildTemplate, cleanArtifact, describeArtifact, matchTemplate, sheetFromRows } from "./files.js";

const table = (rows) => `| ${rows[0].join(" | ")} |\n|${rows[0].map((_, i) => (i === 0 ? " --- |" : " ---: |")).join("")}\n${rows.slice(1).map((r) => `| ${r.join(" | ")} |`).join("\n")}`;
const kv = (pairs) => `| | |\n| --- | ---: |\n${pairs.map(([k, v]) => `| ${k} | ${v} |`).join("\n")}`;

/* ---------- numbers in words, Roman numerals, bases ---------- */
const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const SCALE = ["", "thousand", "million", "billion", "trillion", "quadrillion"];
function below1000(n) { const p = []; if (n >= 100) { p.push(`${ONES[Math.floor(n / 100)]} hundred`); n %= 100; if (n) p.push("and"); } if (n >= 20) { p.push(TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : "")); } else if (n || !p.length) p.push(ONES[n]); return p.join(" "); }
export function toWords(n) {
  if (!Number.isInteger(n) || Math.abs(n) > 999_999_999_999_999) throw new ToolError("I can spell whole numbers up to 999 trillion.");
  if (n === 0) return "zero"; if (n < 0) return `minus ${toWords(-n)}`;
  const groups = []; for (let i = 0; n > 0; i++, n = Math.floor(n / 1000)) { const g = n % 1000; if (g) groups.unshift(`${below1000(g)}${SCALE[i] ? ` ${SCALE[i]}` : ""}`); }
  return groups.join(", ").replace(/, ([^,]*)$/, (m, last) => (/\band\b/.test(last) || groups.length === 1 ? `, ${last}` : ` and ${last}`)).replace(/^, /, "");
}
const ROMAN = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
const toRoman = (n) => ROMAN.reduce((s, [v, r]) => { while (n >= v) { s += r; n -= v; } return s; }, "");
const fromRoman = (s) => { let n = 0; const v = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 }; for (let i = 0; i < s.length; i++) { const a = v[s[i]], b = v[s[i + 1]] || 0; n += a < b ? -a : a; } return n; };
const BASES = { binary: 2, bin: 2, octal: 8, oct: 8, hex: 16, hexadecimal: 16, decimal: 10 };

/* ---------- time zones ---------- */
const ZONES = { lagos: "Africa/Lagos", abuja: "Africa/Lagos", kano: "Africa/Lagos", nigeria: "Africa/Lagos", accra: "Africa/Accra", ghana: "Africa/Accra", nairobi: "Africa/Nairobi", kenya: "Africa/Nairobi", cairo: "Africa/Cairo", egypt: "Africa/Cairo", johannesburg: "Africa/Johannesburg", "south africa": "Africa/Johannesburg", casablanca: "Africa/Casablanca", addis: "Africa/Addis_Ababa", "addis ababa": "Africa/Addis_Ababa",
  london: "Europe/London", uk: "Europe/London", paris: "Europe/Paris", berlin: "Europe/Berlin", madrid: "Europe/Madrid", rome: "Europe/Rome", istanbul: "Europe/Istanbul", moscow: "Europe/Moscow", dubai: "Asia/Dubai", riyadh: "Asia/Riyadh", makkah: "Asia/Riyadh", mecca: "Asia/Riyadh", madinah: "Asia/Riyadh", doha: "Asia/Qatar", karachi: "Asia/Karachi", delhi: "Asia/Kolkata", mumbai: "Asia/Kolkata", india: "Asia/Kolkata", dhaka: "Asia/Dhaka", singapore: "Asia/Singapore", "kuala lumpur": "Asia/Kuala_Lumpur", beijing: "Asia/Shanghai", shanghai: "Asia/Shanghai", china: "Asia/Shanghai", tokyo: "Asia/Tokyo", seoul: "Asia/Seoul", sydney: "Australia/Sydney",
  "new york": "America/New_York", toronto: "America/Toronto", chicago: "America/Chicago", denver: "America/Denver", "los angeles": "America/Los_Angeles", "san francisco": "America/Los_Angeles", houston: "America/Chicago", "sao paulo": "America/Sao_Paulo", utc: "UTC", gmt: "UTC" };
const zoneName = (k) => k.replace(/\b\w/g, (c) => c.toUpperCase());
const offsetMin = (tz, at) => { const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" }).formatToParts(at).find((x) => x.type === "timeZoneName")?.value || "GMT"; const m = /GMT([+-])(\d{2}):?(\d{2})?/.exec(p); return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] || 0)) : 0; };
const ZRE = Object.keys(ZONES).sort((a, b) => b.length - a.length).join("|");
const clock = (h, m, ap) => { let H = Number(h); const M = Number(m || 0); if (ap) { const pm = /p/i.test(ap); if (H < 1 || H > 12) return null; H = (H % 12) + (pm ? 12 : 0); } if (H > 23 || M > 59) return null; return [H, M]; };

/* ---------- colours ---------- */
const hex2 = (n) => Math.round(n).toString(16).padStart(2, "0");
function toHsl(r, g, b) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0; const l = (mx + mn) / 2; if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; } return [Math.round(h), Math.round(s * 100), Math.round(l * 100)]; }
const lum = (r, g, b) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };

/* ---------- words ---------- */
const STOP = new Set("the a an and or but of to in on at for with is are was were be been it its this that these those as by from not no so if then than too very can will just i you he she we they my your his her our their me him them us do does did have has had which who what when where how also into about over more most some any all each".split(" "));
const syll = (w) => { w = w.toLowerCase().replace(/[^a-z]/g, ""); if (w.length <= 3) return 1; const m = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "").match(/[aeiouy]{1,2}/g); return Math.max(1, m ? m.length : 1); };
const LOREM = "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua ut enim ad minim veniam quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt in culpa qui officia deserunt mollit anim id est laborum".split(" ");
const loremSentence = (i) => { const n = 8 + (i * 5) % 9, w = Array.from({ length: n }, (_, k) => LOREM[(i * 7 + k * 3) % LOREM.length]); const s = w.join(" "); return `${s[0].toUpperCase()}${s.slice(1)}.`; };

const GRADE5 = { A: 5, B: 4, C: 3, D: 2, E: 1, F: 0 }, GRADE4 = { A: 4, B: 3, C: 2, D: 1, E: 0, F: 0 };

export const MORE = [
  {
    id: "workbook", label: "Excel workbooks from templates", desc: "Build a ready Excel workbook with working formulas and no AI: finance workbook, budget, invoice, expense tracker, sales record, stock control, loan schedule, savings plan, timetable, class results, attendance, payroll, cash flow, break-even, task tracker. Say who it is for: \"finance workbook for Haidar IT Solutions\".",
    match(text, ctx) { const m = matchTemplate(text, ctx?.now); return m ? { id: m.id, co: m.co, o: m.o } : null; },
    run(a) { const art = buildTemplate(a.id, a.co, a.o); if (!art) throw new ToolError("I don't have that template."); return { summary: `Built ${art.title} (${art.sheets.length} sheet${art.sheets.length === 1 ? "" : "s"})`, md: describeArtifact(art), files: [art] }; },
  },
  {
    id: "todoc", label: "Text to a Word document", desc: "Put a text into a Word document: \"put this in a Word document: …\" (or the answer of the task before).",
    match(text, ctx) {
      const t = text.trim(); if (!/\b(word (?:document|doc|file)|docx|in word)\b/i.test(t) || !/\b(put|turn|save|convert|make|export|type|paste)\b/i.test(t) || /\b(about|on the topic|write me|write a|draft a|research)\b/i.test(t.split(/[:\n]/)[0])) return null;
      const body = subjectOf(t, ctx); return body.length >= 20 ? { body } : null;
    },
    run(a, ctx) {
      const body = a.body === "(the earlier answer)" ? String(ctx.prev || a.body) : a.body, first = body.split("\n").find((l) => l.trim()) || "Document";
      const title = first.replace(/^#+\s*/, "").replace(/[*_`>]/g, "").trim().slice(0, 80) || "Document";
      const art = { kind: "doc", title, markdown: clip(body, 60_000) };
      return { summary: `Made a Word document: ${title}`, md: describeArtifact(art), files: [art] };
    },
  },
  {
    id: "tosheet", label: "CSV or JSON table to Excel", desc: "Turn a pasted CSV, tab-separated table or JSON list into an Excel file: \"convert this CSV to Excel: …\".",
    match(text, ctx) {
      if (!/\b(excel|spreadsheet|xlsx|sheet)\b/i.test(text) || !/\b(put|turn|save|convert|make|export|paste|change)\b/i.test(text) || /\b(about|write me|research|workbook for|template)\b/i.test(text.split(/[:\n]/)[0])) return null;
      const body = subjectOf(text, ctx); if (body.length < 5 || body === "(the earlier answer)") return null;
      let rows = null;
      try { const j = JSON.parse(body); const arr = Array.isArray(j) ? j : Array.isArray(j?.data) ? j.data : null; if (arr?.length && arr.every((x) => x && typeof x === "object" && !Array.isArray(x))) { const keys = [...new Set(arr.flatMap((o) => Object.keys(o)))].slice(0, 26); rows = [keys, ...arr.slice(0, 500).map((o) => keys.map((k) => (o[k] == null ? "" : typeof o[k] === "object" ? JSON.stringify(o[k]) : o[k])))]; } } catch { /* not JSON */ }
      if (!rows) { const md = body.split("\n").filter((l) => /^\s*\|.*\|\s*$/.test(l)); if (md.length >= 2) rows = md.filter((l) => !/^\s*\|[\s:|-]+\|\s*$/.test(l)).map((l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim())); }
      if (!rows) { const c = parseCsv(body); if (c.length >= 2 && c.every((r) => r.length >= 2 && r.length <= 26)) rows = c.map((r) => r.map((x) => x.trim())); }
      return rows && rows.length >= 2 ? { rows } : null;
    },
    run(a) {
      const rows = a.rows.map((r, i) => r.map((v) => (i > 0 && typeof v === "string" && /^-?\d[\d,]*(?:\.\d+)?$/.test(v.trim()) ? Number(v.replace(/,/g, "")) : v)));
      const art = { kind: "sheet", title: "Table", sheets: [sheetFromRows(rows, { name: "Sheet1" })] };
      return { summary: `Made an Excel sheet: ${rows.length - 1} rows`, md: `Your Excel file is ready: ${rows.length - 1} rows and ${rows[0].length} columns, with the first row as the header.`, files: [art] };
    },
  },
  {
    id: "numbers", label: "Numbers in words, Roman numerals, binary and hex", desc: "1250 in words, naira in words, Roman numeral for 2026, XIV to a number, 255 to binary, ff hex to decimal.",
    match(text) {
      const t = stripAsk(text).replace(/,/g, ""); let m;
      if ((m = /^(?:write |spell(?: out)? |convert )?(-?\d+(?:\.\d{1,2})?)\s*(?:naira|ngn|₦)?\s+(?:in|into|to|as)\s+words$/i.exec(t)) || (m = /^(?:write|spell(?: out)?)\s+(-?\d+(?:\.\d{1,2})?)(?:\s+in words)?$/i.exec(t))) return { op: "words", n: m[1], naira: /naira|₦|ngn/i.test(text) };
      if ((m = /^(?:the\s+)?roman\s+numerals?\s+(?:for|of)\s+(\d{1,4})$/i.exec(t)) || (m = /^(\d{1,4})\s+(?:in|to|as)\s+roman(?:\s+numerals?)?$/i.exec(t))) return { op: "roman", n: +m[1] };
      if ((m = /^(?:roman\s+)?([ivxlcdm]{1,12})\s+(?:roman(?:\s+numerals?)?\s+)?(?:in|to|as)\s+(?:a\s+)?(?:decimal|numbers?|arabic)$/i.exec(t)) && /roman/i.test(t)) return { op: "unroman", s: m[1].toUpperCase() };
      if ((m = /^(\d+)\s+(?:in|to|as)\s+(binary|hex|hexadecimal|octal)$/i.exec(t))) return { op: "base", n: m[1], to: BASES[m[2].toLowerCase()] };
      if ((m = /^(?:(binary|hex|hexadecimal|octal)\s+)?(?:0x|0b)?([0-9a-f]+)\s*(?:(binary|hex|hexadecimal|octal)\s+)?(?:in|to|as)\s+decimal$/i.exec(t)) && (m[1] || m[3] || /^0[xb]/i.test(t))) return { op: "frombase", s: m[2], from: BASES[(m[1] || m[3] || (/^0x/i.test(t) ? "hex" : "binary")).toLowerCase()] };
      return null;
    },
    run(a) {
      switch (a.op) {
        case "words": {
          const [w, c] = String(a.n).split("."), n = Number(w), words = toWords(n), cents = c ? Number(c.padEnd(2, "0")) : 0;
          const out = a.naira ? `${words} naira${cents ? ` and ${toWords(cents)} kobo` : ""} only` : `${words}${c ? ` point ${[...c].map((d) => ONES[+d]).join(" ")}` : ""}`;
          return { summary: out.slice(0, 120), md: `**${out[0].toUpperCase()}${out.slice(1)}.**`, text: out };
        }
        case "roman": if (a.n < 1 || a.n > 3999) throw new ToolError("Roman numerals go from 1 to 3999."); return { summary: `${a.n} = ${toRoman(a.n)}`, md: `**${a.n} = ${toRoman(a.n)}**` };
        case "unroman": { if (!/^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(a.s)) throw new ToolError("That isn't a valid Roman numeral."); return { summary: `${a.s} = ${fromRoman(a.s)}`, md: `**${a.s} = ${fromRoman(a.s)}**` }; }
        case "base": { const n = BigInt(a.n); if (n > 2n ** 64n) throw new ToolError("That number is too big."); return { summary: `${a.n} = ${n.toString(a.to)} (base ${a.to})`, md: `**${a.n} in ${a.to === 2 ? "binary" : a.to === 8 ? "octal" : "hexadecimal"} = ${n.toString(a.to).toUpperCase()}**` }; }
        default: { const digits = "0123456789abcdef".slice(0, a.from); if (![...a.s.toLowerCase()].every((c) => digits.includes(c))) throw new ToolError(`That isn't a valid base-${a.from} number.`); const v = [...a.s.toLowerCase()].reduce((s, c) => s * BigInt(a.from) + BigInt(digits.indexOf(c)), 0n); return { summary: `${a.s} (base ${a.from}) = ${v}`, md: `**${a.s} in decimal = ${v}**` }; }
      }
    },
  },
  {
    id: "gpa", label: "GPA and CGPA", desc: "GPA from grades and credit units on a 5-point (default) or 4-point scale: GPA for A 3, B 4, C 2.",
    match(text) {
      if (!/\bc?gpa\b|grade point average/i.test(text)) return null;
      const pairs = [...text.matchAll(/(?<![A-Za-z])([A-F])\s*[:(=\-]?\s*(\d{1,2})\s*\)?(?:\s*(?:units?|credits?|cu)\b)?/g)].map((m) => [m[1], Number(m[2])]);
      return pairs.length >= 2 && pairs.length <= 60 ? { pairs, four: /\b4(?:\.0)?\s*(?:point\s*)?scale\b|\b4\.0\b/i.test(text) } : null;
    },
    run(a) {
      const scale = a.four ? GRADE4 : GRADE5, units = a.pairs.reduce((s, [, u]) => s + u, 0); if (!units) throw new ToolError("The credit units add up to 0.");
      const pts = a.pairs.reduce((s, [g, u]) => s + scale[g] * u, 0), gpa = pts / units;
      const cls = a.four ? "" : gpa >= 4.5 ? "First class" : gpa >= 3.5 ? "Second class upper" : gpa >= 2.4 ? "Second class lower" : gpa >= 1.5 ? "Third class" : gpa >= 1 ? "Pass" : "Fail";
      return { summary: `GPA ${gpa.toFixed(2)}${cls ? ` (${cls})` : ""}`, md: `${table([["Grade", "Units", "Points"], ...a.pairs.map(([g, u]) => [g, u, scale[g] * u])])}\n\n**GPA = ${pts} ÷ ${units} = ${gpa.toFixed(2)}** on a ${a.four ? 4 : 5}-point scale${cls ? ` — ${cls}` : ""}.` };
    },
  },
  {
    id: "age", label: "Age from a birth date", desc: "Age in years, months and days, and days to the next birthday: age of someone born 4 May 2001.",
    match(text, ctx) {
      if (!/\b(age|how old|years old)\b/i.test(text)) return null;
      const m = new RegExp(`(?:born|dob|date of birth|birth ?date)(?:\\s+on)?[^\\dA-Za-z]*(${DATE_RE})`, "i").exec(text); if (!m) return null;
      const d = parseDate(m[1], ctx?.now || new Date()); return d ? { born: d.toISOString().slice(0, 10) } : null;
    },
    run(a, ctx) {
      const now = ctx?.now || new Date(), b = new Date(`${a.born}T00:00:00Z`), t = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      if (b > t) throw new ToolError("That date is in the future.");
      let y = t.getUTCFullYear() - b.getUTCFullYear(), mo = t.getUTCMonth() - b.getUTCMonth(), d = t.getUTCDate() - b.getUTCDate();
      if (d < 0) { mo--; d += new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 0)).getUTCDate(); } if (mo < 0) { y--; mo += 12; }
      let next = new Date(Date.UTC(t.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate())); if (next < t) next = new Date(Date.UTC(t.getUTCFullYear() + 1, b.getUTCMonth(), b.getUTCDate()));
      const days = Math.round((t - b) / 864e5), to = Math.round((next - t) / 864e5);
      return { summary: `${y} years, ${mo} months, ${d} days`, md: kv([["Born", longDate(b)], ["Age", `**${y} years, ${mo} months, ${d} days**`], ["Days lived", fmt(days)], ["Next birthday", `${longDate(next)} (${to === 0 ? "today" : `in ${to} days`})`]]) };
    },
  },
  {
    id: "timezone", label: "Time zones", desc: "What time it is somewhere else: convert 3pm Lagos to London, 10:30 Dubai to New York.",
    match(text) {
      const m = new RegExp(`^(?:convert\\s+|what(?:'s| is)\\s+)?(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)?\\s+(?:in\\s+)?(${ZRE})(?:\\s+time)?\\s+(?:to|in|into)\\s+(${ZRE})(?:\\s+time)?$`, "i").exec(stripAsk(text));
      if (!m) return null; const c = clock(m[1], m[2], m[3]); return c ? { h: c[0], m: c[1], from: m[4].toLowerCase(), to: m[5].toLowerCase() } : null;
    },
    run(a, ctx) {
      const now = ctx?.now || new Date(), A = ZONES[a.from], B = ZONES[a.to];
      const probe = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), a.h, a.m));
      const at = new Date(probe.getTime() - offsetMin(A, probe) * 60_000);
      const f = (tz) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(at);
      const hh = String(a.h).padStart(2, "0"), mm = String(a.m).padStart(2, "0");
      return { summary: `${hh}:${mm} ${zoneName(a.from)} = ${f(B).replace(/^\w+,?\s*/, "")} ${zoneName(a.to)}`, md: kv([[zoneName(a.from), `${hh}:${mm}`], [`**${zoneName(a.to)}**`, `**${f(B)}**`]]) + `\n\n_Daylight saving is taken into account for today's date._` };
    },
  },
  {
    id: "color", label: "Colour converter", desc: "Convert a colour between hex, RGB and HSL, and check its contrast: #0f766e, rgb(15,118,110).",
    match(text) {
      const t = stripAsk(text); let m;
      if ((m = /^(?:convert\s+)?#([0-9a-f]{3}|[0-9a-f]{6})(?:\s+(?:to|in|as)\s+(?:rgb|hex|hsl|colou?rs?))?$/i.exec(t))) { const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1]; return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4), 16) }; }
      if ((m = /^(?:convert\s+)?rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)(?:\s+(?:to|in|as)\s+(?:hex|hsl|colou?rs?))?$/i.exec(t)) && [m[1], m[2], m[3]].every((v) => +v <= 255)) return { r: +m[1], g: +m[2], b: +m[3] };
      return null;
    },
    run({ r, g, b }) {
      const [h, s, l] = toHsl(r, g, b), L = lum(r, g, b), cw = 1.05 / (L + 0.05), cb = (L + 0.05) / 0.05, hex = `#${hex2(r)}${hex2(g)}${hex2(b)}`;
      return { summary: `${hex} = rgb(${r}, ${g}, ${b})`, md: kv([["Hex", `**${hex}**`], ["RGB", `rgb(${r}, ${g}, ${b})`], ["HSL", `hsl(${h}, ${s}%, ${l}%)`], ["Contrast with white", `${cw.toFixed(2)}:1 ${cw >= 4.5 ? "(good for text)" : "(too low for small text)"}`], ["Contrast with black", `${cb.toFixed(2)}:1 ${cb >= 4.5 ? "(good for text)" : "(too low for small text)"}`]]) };
    },
  },
  {
    id: "textinsight", label: "Common words and readability", desc: "The most common words in a text, and how easy it is to read (Flesch score and grade level): most common words in: …; readability of: …",
    match(text, ctx) {
      if (!/\b(most (?:common|frequent|used)|top \d* ?words|word frequency|readability|reading (?:level|ease|grade)|flesch)\b/i.test(text)) return null;
      const body = subjectOf(text, ctx); return body.split(/\s+/).filter(Boolean).length >= 8 ? { body: clip(body, 200_000) } : null;
    },
    run({ body }) {
      const words = body.toLowerCase().match(/[a-z][a-z'’-]*/g) || [], sentences = Math.max(1, (body.match(/[.!?]+(\s|$)/g) || []).length), syl = words.reduce((s, w) => s + syll(w), 0);
      if (words.length < 5) throw new ToolError("I need a longer text for that.");
      const freq = new Map(); for (const w of words) if (!STOP.has(w) && w.length > 2) freq.set(w, (freq.get(w) || 0) + 1);
      const top = [...freq].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 10);
      const ease = 206.835 - 1.015 * (words.length / sentences) - 84.6 * (syl / words.length), grade = 0.39 * (words.length / sentences) + 11.8 * (syl / words.length) - 15.59;
      const level = ease >= 90 ? "very easy" : ease >= 70 ? "easy" : ease >= 60 ? "plain English" : ease >= 50 ? "fairly difficult" : ease >= 30 ? "difficult" : "very difficult";
      return { summary: `Reading ease ${Math.round(ease)} (${level})`, md: `**Reading ease ${ease.toFixed(0)} — ${level}.** About grade ${Math.max(0, grade).toFixed(1)}. ${words.length} words in ${sentences} sentence${sentences === 1 ? "" : "s"} (${(words.length / sentences).toFixed(1)} words each).\n\n${table([["Common word", "Times"], ...top.map(([w, n]) => [w, n])])}` };
    },
  },
  {
    id: "lorem", label: "Placeholder text", desc: "Lorem ipsum paragraphs, sentences or words: lorem ipsum 3 paragraphs.",
    match(text) { const t = stripAsk(text); const m = /^(?:generate |give me |write |make )?(?:(\d+)\s+(paragraphs?|sentences?|words?)\s+of\s+)?lorem ipsum(?:\s+(\d+)\s+(paragraphs?|sentences?|words?))?$/i.exec(t); return m ? { n: Math.min(50, Math.max(1, +(m[1] || m[3] || 3))), unit: (m[2] || m[4] || "paragraphs").toLowerCase().replace(/s$/, "") } : null; },
    run({ n, unit }) {
      let out;
      if (unit === "word") out = Array.from({ length: n }, (_, i) => LOREM[i % LOREM.length]).join(" ");
      else if (unit === "sentence") out = Array.from({ length: n }, (_, i) => loremSentence(i)).join(" ");
      else out = Array.from({ length: n }, (_, p) => Array.from({ length: 4 }, (_, i) => loremSentence(p * 4 + i)).join(" ")).join("\n\n");
      return { summary: `${n} ${unit}${n === 1 ? "" : "s"} of placeholder text`, md: out, text: out };
    },
  },
  {
    id: "timestamp", label: "Unix timestamps", desc: "A date to a Unix timestamp, or a timestamp to a date: timestamp for 2026-12-09; 1765238400 to date.",
    match(text, ctx) {
      const t = stripAsk(text); let m;
      if ((m = new RegExp(`^(?:unix\\s+)?timestamp\\s+(?:for|of)\\s+(${DATE_RE})$`, "i").exec(t))) { const d = parseDate(m[1], ctx?.now || new Date()); return d ? { op: "to", ms: d.getTime() } : null; }
      if ((m = /^(?:convert\s+)?(?:unix\s+)?(?:timestamp\s+)?(\d{10}|\d{13})\s+(?:to|as|in)\s+(?:a\s+)?(?:date|time)$/i.exec(t))) return { op: "from", ms: m[1].length === 10 ? +m[1] * 1000 : +m[1] };
      return null;
    },
    run(a) { const d = new Date(a.ms); if (Number.isNaN(d.getTime())) throw new ToolError("That isn't a valid time."); return a.op === "to" ? { summary: `${Math.floor(a.ms / 1000)} (seconds)`, md: kv([["Seconds", `**${Math.floor(a.ms / 1000)}**`], ["Milliseconds", String(a.ms)], ["Date (UTC)", d.toISOString()]]) } : { summary: d.toISOString(), md: kv([["UTC", `**${d.toISOString()}**`], ["Lagos (WAT)", new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", dateStyle: "full", timeStyle: "medium" }).format(d)]]) }; },
  },
  {
    id: "splitbill", label: "Split a bill", desc: "Share a bill between people, with an optional tip or service charge: split 45000 among 4 people with 10% tip.",
    match(text) { const t = stripAsk(text).replace(/[₦$£€]/g, ""); const m = new RegExp(`^split\\s+(${NUM})\\s+(?:among|between|by|with|for)\\s+(\\d+)(?:\\s+(?:people|persons|friends|ways))?(?:\\s+(?:with|plus|and)\\s+(${NUM})\\s*%\\s*(?:tip|service(?:\\s+charge)?|vat))?$`, "i").exec(t); return m && +m[2] >= 1 ? { total: num(m[1]), n: +m[2], tip: m[3] ? num(m[3]) : 0 } : null; },
    run(a) { const tip = a.total * a.tip / 100, all = a.total + tip; return { summary: `${money(all / a.n)} each`, md: kv([["Bill", money(a.total)], ...(a.tip ? [[`Tip (${fmt(a.tip)}%)`, money(tip)], ["Total", money(all)]] : []), ["People", String(a.n)], ["**Each pays**", `**${money(all / a.n)}**`]]) }; },
  },
  {
    id: "savings", label: "Savings goals", desc: "How much to save each month to reach a goal, or what regular saving grows to: save 20000 monthly at 8% for 3 years; save to reach 1,000,000 in 12 months.",
    match(text) {
      const t = stripAsk(text).replace(/[₦$£€]/g, ""); let m;
      if ((m = new RegExp(`^(?:how much (?:to )?save|monthly saving|save)\\s+(?:each month\\s+|monthly\\s+)?(?:to reach|for|to get|towards)\\s+(?:a goal of\\s+)?(${NUM})\\s+in\\s+(\\d+)\\s*(month|year)s?(?:\\s+(?:at|with)\\s+(${NUM})\\s*%(?:\\s+(?:a year|per year|yearly|interest))?)?$`, "i").exec(t))) return { op: "goal", goal: num(m[1]), n: +m[2] * (/year/i.test(m[3]) ? 12 : 1), r: m[4] ? num(m[4]) : 0 };
      if ((m = new RegExp(`^save\\s+(${NUM})\\s+(?:a |each |every |per )?month(?:ly)?(?:\\s+(?:at|with)\\s+(${NUM})\\s*%(?:\\s+(?:a year|per year|yearly|interest))?)?\\s+for\\s+(\\d+)\\s*(month|year)s?$`, "i").exec(t))) return { op: "fv", pay: num(m[1]), r: m[2] ? num(m[2]) : 0, n: +m[3] * (/year/i.test(m[4]) ? 12 : 1) };
      return null;
    },
    run(a) {
      if (a.n < 1 || a.n > 600) throw new ToolError("Choose 1 to 600 months.");
      const i = a.r / 1200;
      if (a.op === "goal") { const pay = i === 0 ? a.goal / a.n : a.goal * i / (((1 + i) ** a.n) - 1); return { summary: `Save ${money(pay)} a month`, md: kv([["Goal", money(a.goal)], ["Months", String(a.n)], ["Yearly return", `${fmt(a.r)}%`], ["**Save each month**", `**${money(pay)}**`], ["You put in", money(pay * a.n)]]) }; }
      const fv = i === 0 ? a.pay * a.n : a.pay * (((1 + i) ** a.n) - 1) / i; return { summary: `Grows to ${money(fv)}`, md: kv([["Each month", money(a.pay)], ["Months", String(a.n)], ["Yearly return", `${fmt(a.r)}%`], ["You put in", money(a.pay * a.n)], ["Growth", money(fv - a.pay * a.n)], ["**Total**", `**${money(fv)}**`]]) };
    },
  },
  {
    id: "breakeven", label: "Break-even", desc: "Units and sales needed to break even: break even fixed costs 500000, price 2500, cost 1500.",
    match(text) {
      if (!/break[- ]?even/i.test(text)) return null; const t = text.replace(/[₦$£€,]/g, "");
      const fixed = /fixed(?:\s+costs?)?\D{0,8}(\d+(?:\.\d+)?)/i.exec(t), price = /(?:selling\s+)?price(?:\s+per\s+unit)?\D{0,8}(\d+(?:\.\d+)?)/i.exec(t), cost = /(?:variable|unit|per unit)\s+cost\D{0,8}(\d+(?:\.\d+)?)|cost(?:\s+per\s+unit|\s+to make(?: one)?)\D{0,8}(\d+(?:\.\d+)?)|\bcost\D{0,8}(\d+(?:\.\d+)?)(?=.*)/i.exec(t.replace(fixed?.[0] || "\u0000", " "));
      const c = cost && Number(cost[1] ?? cost[2] ?? cost[3]); return fixed && price && Number.isFinite(c) ? { fixed: +fixed[1], price: +price[1], cost: c } : null;
    },
    run(a) { const cm = a.price - a.cost; if (cm <= 0) throw new ToolError("The price must be higher than the cost of one unit, or you can never break even."); const units = Math.ceil(a.fixed / cm); return { summary: `Break even at ${fmt(units)} units`, md: kv([["Profit on each unit", money(cm)], ["**Units to break even**", `**${fmt(units)}**`], ["Sales to break even", money(units * a.price)], ["Margin on each sale", `${fmt(cm / a.price * 100, 1)}%`]]) }; },
  },
  {
    id: "roi", label: "Return on investment", desc: "ROI and gain: ROI invested 200000 returned 260000 over 2 years.",
    match(text) {
      if (!/\b(roi|return on investment)\b/i.test(text)) return null; const t = text.replace(/[₦$£€,]/g, "");
      const inv = /invest(?:ed|ment)?\D{0,12}(\d+(?:\.\d+)?)|cost\D{0,8}(\d+(?:\.\d+)?)/i.exec(t), out = /(?:return(?:ed|s)?|gain(?:ed)?|worth|now|sold(?:\s+for)?|revenue|made)\D{0,12}(\d+(?:\.\d+)?)/i.exec(t), yrs = /(?:over|in|for)\s+(\d+(?:\.\d+)?)\s*years?/i.exec(t);
      let a = inv && Number(inv[1] ?? inv[2]), b = out && Number(out[1]); if (!(a > 0 && b >= 0)) { const n = [...t.matchAll(/\d+(?:\.\d+)?/g)].map((x) => +x[0]); if (n.length >= 2) [a, b] = n; else return null; }
      return a > 0 ? { a, b, years: yrs ? +yrs[1] : 0 } : null;
    },
    run(a) { const gain = a.b - a.a, roi = gain / a.a * 100; return { summary: `ROI ${fmt(roi, 2)}%`, md: kv([["Invested", money(a.a)], ["Returned", money(a.b)], ["Gain", money(gain)], ["**ROI**", `**${fmt(roi, 2)}%**`], ...(a.years > 0 ? [["Per year (compound)", `${fmt(((a.b / a.a) ** (1 / a.years) - 1) * 100, 2)}%`]] : [])]) }; },
  },
  {
    id: "loansched", label: "Loan repayment schedule", desc: "The month-by-month schedule of a loan: loan schedule for 500000 at 10% for 12 months.",
    match(text) { const t = stripAsk(text).replace(/[₦$£€]/g, ""); const m = new RegExp(`^(?:loan|amorti[sz]ation|repayment)\\s+schedule\\s+(?:for|of)\\s+(${NUM})\\s+at\\s+(${NUM})\\s*%(?:\\s+(?:a year|per year|yearly|annual))?\\s+for\\s+(\\d+)\\s*(month|year)s?$`, "i").exec(t); return m ? { p: num(m[1]), r: num(m[2]), n: +m[3] * (/year/i.test(m[4]) ? 12 : 1) } : null; },
    run(a) {
      if (a.n < 1 || a.n > 120) throw new ToolError("Choose a loan of 1 to 120 months for a schedule.");
      const i = a.r / 1200, pay = i === 0 ? a.p / a.n : a.p * i / (1 - (1 + i) ** -a.n); let bal = a.p, tot = 0; const rows = [["No.", "Interest", "Principal", "Balance"]];
      for (let k = 1; k <= a.n; k++) { const int = bal * i, pr = pay - int; bal = k === a.n ? 0 : bal - pr; tot += int; rows.push([k, money(int), money(pr), money(Math.max(0, bal))]); }
      return { summary: `${money(pay)} a month for ${a.n} months`, md: `**Monthly payment ${money(pay)}** · total interest ${money(tot)}\n\n${table(rows.length > 37 ? [...rows.slice(0, 25), ["…", "", "", ""], ...rows.slice(-11)] : rows)}${rows.length > 37 ? `\n\n_Rows in the middle are left out. Ask for a loan schedule in Excel to get every month._` : ""}` };
    },
  },
];
