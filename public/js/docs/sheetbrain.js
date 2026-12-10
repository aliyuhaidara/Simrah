// v2.40 Simrah's own spreadsheet skills: tell her what you want in plain words and she writes the formulas,
// sorts, cleans, highlights, formats and builds the template, on the phone, with no AI.
// sheetCommand(instruction, sheet, { sel, range }) edits the sheet in place and returns { say } (or null when only AI can do it).
import { workbook, colName, colIndex, parseRef, refName, formatValue } from "./sheetcalc.js";

const ref = refName;
const raw = (s, r, c) => s.cells[ref(r, c)];
const isNum = (v) => v !== "" && v != null && !Number.isNaN(Number(String(v).replace(/[₦$£€,%\s]/g, ""))) && /\d/.test(String(v));
const nz = (v) => Number(String(v).replace(/[₦$£€,%\s]/g, ""));
const set = (s, r, c, v) => { if (v === "" || v == null) delete s.cells[ref(r, c)]; else s.cells[ref(r, c)] = String(v); s.rows = Math.max(s.rows || 0, r + 6); s.cols = Math.max(s.cols || 0, c + 2); };
const fmtOf = (s, r, c) => ((s.fmt ||= {})[ref(r, c)] ||= {});
function bounds(s) {
  let R = -1, C = -1;
  for (const k of Object.keys(s.cells)) { const p = parseRef(k); if (p) { R = Math.max(R, p.r); C = Math.max(C, p.c); } }
  const header = R >= 1 && Array.from({ length: C + 1 }, (_, c) => raw(s, 0, c)).filter((v) => v !== undefined && v !== "").every((v) => !isNum(v) && !String(v).startsWith("="));
  return { R, C, header, first: header ? 1 : 0 };
}
const heads = (s, b) => (b.header ? Array.from({ length: b.C + 1 }, (_, c) => String(raw(s, 0, c) ?? "").trim()) : []);
/** A column named in the request (by its header or "column B"). */
function colIn(q, s, b, preferSel) {
  const h = heads(s, b).map((t, c) => ({ t: t.toLowerCase(), c })).filter((x) => x.t).sort((a, z) => z.t.length - a.t.length);
  for (const x of h) if (new RegExp(`(^|[^a-z0-9])${x.t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?([^a-z0-9]|$)`, "i").test(q)) return x.c;
  const m = /\bcolumn\s+([a-z]{1,2})\b/i.exec(q); if (m) return colIndex(m[1]);
  return preferSel ?? null;
}
const colsIn = (q, s, b) => { const h = heads(s, b).map((t, c) => ({ t: t.toLowerCase(), c })).filter((x) => x.t).sort((a, z) => z.t.length - a.t.length); const out = []; let rest = q; for (const x of h) { const re = new RegExp(`(^|[^a-z0-9])${x.t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?(?![a-z0-9])`, "i"); const m = re.exec(rest); if (m) { out.push({ c: x.c, at: m.index }); rest = rest.replace(re, (t) => t.replace(/[^\s]/g, "_")); } } return out.sort((a, z) => a.at - z.at).map((x) => x.c); };
const money = (n) => "₦" + Number(n).toLocaleString("en-NG", { maximumFractionDigits: 2 });

export const FN_HELP = {
  sumif: ["SUMIF(range, condition, sum_range)", "=SUMIF(A2:A20,\"Rice\",C2:C20)", "Adds the amounts in C where column A says Rice."],
  sumifs: ["SUMIFS(sum_range, range1, cond1, range2, cond2…)", "=SUMIFS(D2:D50,A2:A50,\"North\",B2:B50,\">1000\")", "Adds D where A is North and B is over 1000."],
  countif: ["COUNTIF(range, condition)", "=COUNTIF(B2:B30,\">=50\")", "Counts the cells that are 50 or more."],
  vlookup: ["VLOOKUP(find, table, column_number, FALSE)", "=VLOOKUP(A2,Prices!A:C,3,FALSE)", "Looks for A2 in the first column of the table and returns the 3rd column of that row. XLOOKUP is easier."],
  xlookup: ["XLOOKUP(find, look_in, return_from)", "=XLOOKUP(A2,Prices!A2:A50,Prices!C2:C50)", "Finds A2 in one column and returns the matching value from another."],
  if: ["IF(test, if_true, if_false)", "=IF(B2>=50,\"Pass\",\"Fail\")", "Shows Pass when B2 is 50 or more."],
  ifs: ["IFS(test1, value1, test2, value2, …)", "=IFS(B2>=70,\"A\",B2>=60,\"B\",TRUE,\"F\")", "Checks each test in order."],
  iferror: ["IFERROR(formula, value_if_error)", "=IFERROR(A2/B2,0)", "Shows 0 instead of an error."],
  index: ["INDEX(range, row, column)  with  MATCH(find, range)", "=INDEX(C2:C20,MATCH(\"Rice\",A2:A20))", "Finds the row of Rice, then returns the value from column C."],
  pmt: ["PMT(rate_per_period, number_of_periods, loan_amount)", "=PMT(0.02,12,-100000)", "The monthly payment on a ₦100,000 loan at 2% a month for 12 months."],
  text: ["TEXT(value, format)", "=TEXT(A2,\"dd mmm yyyy\")", "Shows a number or date the way you choose: \"0.0%\", \"#,##0.00\", \"dddd\"."],
  datedif: ["DATEDIF(start, end, \"Y\" | \"M\" | \"D\")", "=DATEDIF(B2,TODAY(),\"Y\")", "Years (or months, days) between two dates, such as an age."],
  sumproduct: ["SUMPRODUCT(range1, range2)", "=SUMPRODUCT(B2:B10,C2:C10)", "Multiplies row by row and adds: quantity × price in one formula."],
  round: ["ROUND(number, decimals)", "=ROUND(A2*0.075,2)", "Rounds to the number of decimals you give."],
  textjoin: ["TEXTJOIN(separator, ignore_empty, range)", "=TEXTJOIN(\", \",TRUE,A2:A10)", "Joins many cells into one with a separator."],
  large: ["LARGE(range, k)", "=LARGE(B2:B30,3)", "The 3rd biggest value. SMALL gives the smallest."],
  rank: ["RANK(value, range)", "=RANK(B2,B$2:B$30)", "Position of B2 among the values (1 is the highest)."],
  average: ["AVERAGE(range)", "=AVERAGE(B2:B30)", "The mean. MEDIAN gives the middle value."],
};

/* ---------- templates ---------- */
const T = (rows, o = {}) => ({ rows, ...o });
function templateFor(q) {
  const n = (re) => { const m = re.exec(q); return m ? Number(m[1].replace(/,/g, "")) : null; };
  if (/\b(loan|repayment|amortis|amortiz|instal?ment)\b/.test(q)) {
    const amt = n(/(?:₦|n|ngn|\$)?\s?(\d[\d,]*)(?:\s?(?:naira|ngn))?(?= (?:loan|at|over|for))/) || n(/(?:₦|\$)\s?(\d[\d,]*)/) || 100000, rate = n(/(\d+(?:\.\d+)?)\s?%/) || 2, months = n(/(\d+)\s?(?:months?|mos?)/) || 12;
    const rows = [["Loan amount (₦)", amt], ["Interest per month (%)", rate], ["Months", months], ["Monthly payment (₦)", "=-PMT(B2/100,B3,B1)"], [], ["Month", "Opening balance", "Interest", "Principal", "Closing balance"]];
    for (let i = 1; i <= months; i++) { const r = 7 + i - 1; rows.push([i, i === 1 ? "=B1" : `=E${r - 1}`, `=B${r}*$B$2/100`, `=$B$4-C${r}`, `=B${r}-D${r}`]); }
    return { title: "Loan schedule", ...T(rows, { money: ["B1", "B4", ...rows.slice(6).flatMap((_, i) => [`B${7 + i}`, `C${7 + i}`, `D${7 + i}`, `E${7 + i}`])], bold: ["A6", "B6", "C6", "D6", "E6"], widths: { 0: 190, 1: 130, 2: 100, 3: 100, 4: 130 } }) };
  }
  if (/\b(grade ?book|results?|scores?|marks?|class list|report card|student)/.test(q)) return { title: "Gradebook", ...T([["Student", "Test 1 (20)", "Test 2 (20)", "Exam (60)", "Total", "Grade", "Position"], ...Array.from({ length: 12 }, (_, i) => [`Student ${i + 1}`, "", "", "", `=SUM(B${i + 2}:D${i + 2})`, `=IF(E${i + 2}=0,"",IFS(E${i + 2}>=70,"A",E${i + 2}>=60,"B",E${i + 2}>=50,"C",E${i + 2}>=45,"D",TRUE,"F"))`, `=IF(E${i + 2}=0,"",RANK(E${i + 2},E$2:E$13))`]), [], ["Class average", "=AVERAGE(B2:B13)", "=AVERAGE(C2:C13)", "=AVERAGE(D2:D13)", "=AVERAGE(E2:E13)"]], { bold: ["A1", "B1", "C1", "D1", "E1", "F1", "G1", "A15"], widths: { 0: 140 } }) };
  if (/\b(sales|daily sales|sales log|sales record)\b/.test(q)) return { title: "Sales record", ...T([["Date", "Item", "Qty", "Unit price (₦)", "Amount (₦)", "Paid by"], ...Array.from({ length: 15 }, (_, i) => ["", "", "", "", `=IF(C${i + 2}="","",C${i + 2}*D${i + 2})`, ""]), [], ["Total", "", "=SUM(C2:C16)", "", "=SUM(E2:E16)"]], { money: ["D2:D16", "E2:E18"], bold: ["A1", "B1", "C1", "D1", "E1", "F1", "A18", "E18"], widths: { 1: 150, 3: 120, 4: 120 } }) };
  if (/\b(inventory|stock)\b/.test(q)) return { title: "Stock record", ...T([["Item", "Opening stock", "Bought", "Sold", "In stock", "Cost price (₦)", "Selling price (₦)", "Stock value (₦)", "Status"], ...Array.from({ length: 15 }, (_, i) => ["", "", "", "", `=B${i + 2}+C${i + 2}-D${i + 2}`, "", "", `=E${i + 2}*F${i + 2}`, `=IF(A${i + 2}="","",IF(E${i + 2}<=5,"Reorder","OK"))`])], { money: ["F2:H16"], bold: ["A1", "B1", "C1", "D1", "E1", "F1", "G1", "H1", "I1"], widths: { 0: 150, 5: 120, 6: 130, 7: 120 } }) };
  if (/\b(budget)\b/.test(q)) return { title: "Monthly budget", ...T([["Item", "Budget (₦)", "Spent (₦)", "Left (₦)"], ["Rent", 0, "", "=B2-C2"], ["Food", 0, "", "=B3-C3"], ["Transport", 0, "", "=B4-C4"], ["Data and airtime", 0, "", "=B5-C5"], ["Savings", 0, "", "=B6-C6"], ["Other", 0, "", "=B7-C7"], [], ["Total", "=SUM(B2:B7)", "=SUM(C2:C7)", "=SUM(D2:D7)"]], { money: ["B2:D9"], bold: ["A1", "B1", "C1", "D1", "A9", "B9", "C9", "D9"], widths: { 0: 170 } }) };
  if (/\b(expenses?|spending)\b/.test(q)) return { title: "Expense tracker", ...T([["Date", "Category", "Description", "Amount (₦)"], ...Array.from({ length: 20 }, () => ["", "", "", ""]), [], ["Total", "", "", "=SUM(D2:D21)"]], { money: ["D2:D23"], bold: ["A1", "B1", "C1", "D1", "A23", "D23"], widths: { 1: 130, 2: 200, 3: 120 } }) };
  if (/\b(attendance|register)\b/.test(q)) return { title: "Attendance register", ...T([["Name", ...Array.from({ length: 10 }, (_, i) => `Day ${i + 1}`), "Present", "Absent", "%"], ...Array.from({ length: 15 }, (_, i) => [`Name ${i + 1}`, ...Array(10).fill(""), `=COUNTIF(B${i + 2}:K${i + 2},"P")`, `=COUNTIF(B${i + 2}:K${i + 2},"A")`, `=IF(L${i + 2}+M${i + 2}=0,"",L${i + 2}/(L${i + 2}+M${i + 2}))`]), [], ["Mark P for present, A for absent."]], { pct: ["N2:N16"], bold: ["A1"], widths: { 0: 130 } }) };
  if (/\b(savings?|target|goal)\b/.test(q)) return { title: "Savings plan", ...T([["Goal", "Amount to save (₦)"], ["Target", n(/(?:₦|\$)?\s?(\d[\d,]{3,})/) || 500000], ["Months to save", n(/(\d+)\s?months?/) || 10], ["Save each month (₦)", "=B2/B3"], ["Save each week (₦)", "=B2/(B3*4.345)"]], { money: ["B2", "B4", "B5"], bold: ["A1", "B1"], widths: { 0: 180, 1: 150 } }) };
  if (/\b(invoice|quotation|bill)\b/.test(q)) return { title: "Invoice", ...T([["Description", "Qty", "Unit price (₦)", "Amount (₦)"], ...Array.from({ length: 8 }, (_, i) => ["", "", "", `=IF(B${i + 2}="","",B${i + 2}*C${i + 2})`]), [], ["Subtotal", "", "", "=SUM(D2:D9)"], ["VAT (7.5%)", "", "", "=D11*0.075"], ["Total", "", "", "=D11+D12"]], { money: ["C2:D13"], bold: ["A1", "B1", "C1", "D1", "A13", "D13"], widths: { 0: 220, 2: 120, 3: 120 } }) };
  if (/\b(time ?table|schedule|roster|rota)\b/.test(q)) return { title: "Timetable", ...T([["Time", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], ...["8:00", "9:00", "10:00", "11:00", "12:00", "1:00", "2:00", "3:00"].map((t) => [t, "", "", "", "", ""])], { bold: ["A1", "B1", "C1", "D1", "E1", "F1"], widths: { 1: 110, 2: 110, 3: 110, 4: 110, 5: 110 } }) };
  return null;
}
function applyTemplate(s, t) {
  s.cells = {}; s.fmt = {}; s.widths = t.widths || {};
  t.rows.forEach((row, r) => row.forEach((v, c) => { if (v !== "" && v != null) s.cells[ref(r, c)] = String(v); }));
  s.rows = Math.max(60, t.rows.length + 10); s.cols = Math.max(12, Math.max(...t.rows.map((r) => r.length)) + 1);
  const eachRef = (spec, fn) => { const [a, b] = String(spec).split(":"), A = parseRef(a), B = parseRef(b || a); for (let r = A.r; r <= B.r; r++) for (let c = A.c; c <= B.c; c++) fn(r, c); };
  for (const sp of t.money || []) eachRef(sp, (r, c) => { fmtOf(s, r, c).f = "money"; });
  for (const sp of t.pct || []) eachRef(sp, (r, c) => { fmtOf(s, r, c).f = "percent"; });
  for (const sp of t.bold || []) eachRef(sp, (r, c) => { fmtOf(s, r, c).b = 1; });
  for (let c = 0; c < (t.rows[0] || []).length; c++) if (t.rows[0].length > 1 && !/^(Loan amount)/.test(t.rows[0][0])) { const f = fmtOf(s, 0, c); f.bg = "#e0f2fe"; f.b = 1; }
}

/* ---------- commands ---------- */
const FUNC_WORDS = [[/\b(total|sum|add up)\b/, "SUM", "Total"], [/\b(average|mean)\b/, "AVERAGE", "Average"], [/\b(maximum|max|highest|largest|biggest)\b/, "MAX", "Highest"], [/\b(minimum|min|lowest|smallest)\b/, "MIN", "Lowest"], [/\b(count|how many)\b/, "COUNT", "Count"]];
const OPS = [[/\b(multiplied by|times|x|\*)\b/g, "*"], [/\b(divided by|over|\/)\b/g, "/"], [/\b(plus|added to|\+)\b/g, "+"], [/\b(minus|less|take away|subtract(?:ed)? by|-)\b/g, "-"]];

/**
 * Runs a spreadsheet request on the sheet. Returns { say, wrote?: true } or null when it needs AI.
 * `ctx.sel` is the current cell {r, c}; `ctx.range` the selected block or null.
 */
export function sheetCommand(instruction, s, ctx = {}) {
  const q = String(instruction).toLowerCase().replace(/\s+/g, " ").trim(); if (!q) return null;
  const b = bounds(s), sel = ctx.sel || { r: 0, c: 0 };
  const wb = () => workbook([s]), valAt = (r, c) => { const v = wb().value(0, ref(r, c)); return v; };
  const colVals = (c) => { const w = wb(), out = []; for (let r = b.first; r <= b.R; r++) { const v = w.value(0, ref(r, c)); if (typeof v === "number") out.push(v); else if (isNum(v)) out.push(nz(v)); } return out; };

  // help on a function
  const help = /\b(how (do|to|can) i|what is|what does|explain|teach me|show me how|syntax|use)\b/.exec(q) && Object.keys(FN_HELP).find((k) => new RegExp(`\\b${k}\\b`).test(q.replace(/[-_ ]/g, "")) || q.includes(k));
  if (help) { const [syn, ex, what] = FN_HELP[help]; return { say: `**${help.toUpperCase()}**: ${what}\n\nWrite: \`${syn}\`\n\nExample: \`${ex}\`\n\nTap a cell, type = and the formula. Or tell me the job in words and I'll write it.` }; }

  // templates
  if (/\b(make|create|build|set ?up|generate|new|start|give me|i need)\b/.test(q) && !/\bcolumn\b/.test(q)) {
    const t = templateFor(q);
    if (t && (b.R < 0 || /\b(new|template|blank|fresh|replace)\b/.test(q) || b.R < 2)) { applyTemplate(s, t); return { say: `Built a ${t.title.toLowerCase()} with the formulas already in. Fill in the blank cells.`, wrote: true, title: t.title }; }
    if (t && b.R >= 2) return { say: `This sheet already has data. Open a new sheet (+ at the bottom), then ask me for the ${t.title.toLowerCase()} there.` };
  }
  if (b.R < 0) return null;

  // questions answered without changing anything
  const askVal = /^(what('| i)?s|what is|how much|how many|tell me|show me|give me|find)\b/.test(q);
  const func = /\b(sort|order|arrange|rank|highlight|colou?r|mark|shade|flag)\b/.test(q) ? undefined : FUNC_WORDS.find(([re]) => re.test(q));
  const cols = colsIn(q, s, b);
  const byIdx = / by /.exec(q)?.index ?? -1;

  // totals, averages… by category (pivot-style summary)
  if (func && byIdx > 0 && cols.length >= 2) {
    const before = colsIn(q.slice(0, byIdx), s, b), after = colsIn(q.slice(byIdx), s, b);
    const vc = before[0], gc = after[0];
    if (vc !== undefined && gc !== undefined && vc !== gc) {
      const keys = []; const seen = new Set(); for (let r = b.first; r <= b.R; r++) { const k = String(valAt(r, gc) ?? "").trim(); if (k && !seen.has(k.toLowerCase())) { seen.add(k.toLowerCase()); keys.push(k); } }
      if (!keys.length) return { say: "I couldn't find any categories in that column." };
      const c0 = b.C + 2, h = heads(s, b), last = b.R + 1, G = `${colName(gc)}$${b.first + 1}:${colName(gc)}$${last}`, V = `${colName(vc)}$${b.first + 1}:${colName(vc)}$${last}`;
      set(s, 0, c0, h[gc] || "Category"); set(s, 0, c0 + 1, `${func[2]} of ${h[vc] || "value"}`);
      Object.assign(fmtOf(s, 0, c0), { b: 1, bg: "#e0f2fe" }); Object.assign(fmtOf(s, 0, c0 + 1), { b: 1, bg: "#e0f2fe" });
      keys.forEach((k, i) => { set(s, 1 + i, c0, k); set(s, 1 + i, c0 + 1, func[1] === "SUM" ? `=SUMIF(${G},${colName(c0)}${2 + i},${V})` : func[1] === "AVERAGE" ? `=AVERAGEIF(${G},${colName(c0)}${2 + i},${V})` : func[1] === "COUNT" ? `=COUNTIF(${G},${colName(c0)}${2 + i})` : func[1] === "MAX" ? `=MAXIFS(${V},${G},${colName(c0)}${2 + i})` : `=MINIFS(${V},${G},${colName(c0)}${2 + i})`); if (valAt(b.first, vc) !== undefined && isNum(raw(s, b.first, vc)) && /₦|money|price|amount|sales|cost|revenue/.test((h[vc] || "").toLowerCase() + "₦")) fmtOf(s, 1 + i, c0 + 1).f = fmtOf(s, b.first, vc).f; });
      s.widths ||= {}; s.widths[c0] = Math.max(s.widths[c0] || 100, 130); s.widths[c0 + 1] = Math.max(s.widths[c0 + 1] || 100, 140);
      return { say: `Added a summary of ${func[2].toLowerCase()} of ${h[vc]} by ${h[gc]} in columns ${colName(c0)}–${colName(c0 + 1)}.`, wrote: true };
    }
  }

  // totals, averages… of a column
  if (func && cols.length && !/\bcolumn\b.*=/.test(q) && !/\badd (a )?(new )?column\b/.test(q)) {
    const c = cols[0], v = colVals(c);
    const total = func[1] === "COUNT" ? v.length : v.length ? { SUM: v.reduce((a, z) => a + z, 0), AVERAGE: v.reduce((a, z) => a + z, 0) / v.length, MAX: Math.max(...v), MIN: Math.min(...v) }[func[1]] : 0;
    const label = `${func[2]} of ${heads(s, b)[c] || colName(c)}`;
    const shown = typeof total === "number" ? (Number.isInteger(total) ? total.toLocaleString() : total.toLocaleString(undefined, { maximumFractionDigits: 2 })) : total;
    if (askVal && !/\b(add|put|write|insert)\b/.test(q)) return { say: `${label}: **${shown}**.` };
    const r = b.R + 2, f = `=${func[1]}(${colName(c)}${b.first + 1}:${colName(c)}${b.R + 1})`;
    set(s, r, c, f); if (c > 0 && raw(s, r, c - 1) === undefined) set(s, r, 0, raw(s, r, 0) ?? func[2]); Object.assign(fmtOf(s, r, c), { b: 1, f: fmtOf(s, b.first, c).f }); if (c !== 0) fmtOf(s, r, 0).b = 1;
    return { say: `${label}: **${shown}**. Put the formula in ${ref(r, c)}.`, wrote: true, goto: { r, c } };
  }

  // total row for every number column
  if (/\b(add|insert|put)\b.*\b(total|totals|sum) (row|line)\b|\bgrand total\b/.test(q)) {
    const r = b.R + 2; let n = 0;
    for (let c = 0; c <= b.C; c++) if (colVals(c).length >= Math.max(1, (b.R - b.first + 1) / 2)) { set(s, r, c, `=SUM(${colName(c)}${b.first + 1}:${colName(c)}${b.R + 1})`); Object.assign(fmtOf(s, r, c), { b: 1, f: fmtOf(s, b.first, c).f }); n++; }
    if (!n) return { say: "I couldn't find number columns to total." };
    set(s, r, 0, raw(s, r, 0) ?? "Total"); fmtOf(s, r, 0).b = 1;
    return { say: `Added a total row under the data (${n} column${n === 1 ? "" : "s"}).`, wrote: true };
  }

  // a new calculated column: "add a column Profit = Sales - Cost"
  const nc = /\b(?:add|create|insert|make|new)\b (?:a |the )?(?:new )?(?:calculated )?column(?: called| named| for)? ["“']?([^"”'=:]+?)["”']?(?:\s*[=:]|\s(?:as|equals?|equal to|which is|that is|using|from|of)(?=\s))\s*(.+)$/.exec(q) || /\bcalculate ["“']?([^"”'=:]+?)["”']?(?:\s*=|\s(?:as|from)(?=\s))\s*(.+)$/.exec(q);
  if (nc && b.header) {
    const name = nc[1].trim(), expr0 = nc[2].trim();
    const hs = heads(s, b).map((t, c) => ({ t: t.toLowerCase(), c })).filter((x) => x.t).sort((a, z) => z.t.length - a.t.length);
    let e = " " + expr0 + " ", used = 0; const R = b.first + 1;
    for (const x of hs) { const re = new RegExp(`(?<![a-z0-9_])${x.t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?(?![a-z0-9_])`, "gi"); e = e.replace(re, () => { used++; return ` @${colName(x.c)} `; }); }
    OPS.forEach(([re, op]) => { e = e.replace(re, ` ${op} `); });
    e = e.replace(/\band\b/g, "+").replace(/(\d+(?:\.\d+)?)\s*%\s*of\s*@/gi, "$1/100*@").replace(/@([A-Z]+)/g, `$1${R}`).replace(/\s+/g, "");
    if (!used || !/^[-+*/().\dA-Z]+$/.test(e)) return null;
    const c0 = b.C + 1; set(s, 0, c0, name[0].toUpperCase() + name.slice(1)); Object.assign(fmtOf(s, 0, c0), { b: 1, bg: fmtOf(s, 0, 0).bg });
    for (let r = b.first; r <= b.R; r++) set(s, r, c0, `=${e.replace(/([A-Z]+)(\d+)/g, (m, col) => `${col}${r + 1}`)}`);
    const first = colsIn(expr0, s, b)[0]; if (first !== undefined && fmtOf(s, b.first, first).f) for (let r = b.first; r <= b.R; r++) fmtOf(s, r, c0).f = fmtOf(s, b.first, first).f;
    s.widths ||= {}; s.widths[c0] = Math.max(110, name.length * 11);
    return { say: `Added the column "${name}" with =${e.replace(/([A-Z]+)(\d+)/g, (m, col) => `${col}${R}`)} filled down ${b.R - b.first + 1} rows.`, wrote: true };
  }
  if (/\b(percent(age)?|share|proportion)\b.*\b(of the )?total\b|\bas a percent/.test(q) && cols.length) {
    const c = cols[0], c0 = b.C + 1, R = b.first + 1; set(s, 0, c0, `% of ${heads(s, b)[c] || "total"}`); Object.assign(fmtOf(s, 0, c0), { b: 1, bg: fmtOf(s, 0, 0).bg });
    for (let r = b.first; r <= b.R; r++) { set(s, r, c0, `=${colName(c)}${r + 1}/SUM(${colName(c)}$${R}:${colName(c)}$${b.R + 1})`); fmtOf(s, r, c0).f = "percent"; }
    return { say: `Added each row's share of the total as a percentage in column ${colName(c0)}.`, wrote: true };
  }
  if (/\b(serial|row) numbers?\b|\bnumber the rows\b|\badd (an? )?(sn|s\/n|no\.?|#) column\b/.test(q)) {
    s.cells = Object.fromEntries(Object.entries(s.cells).map(([k, v]) => { const p = parseRef(k); return [ref(p.r, p.c + 1), v]; })); s.fmt = Object.fromEntries(Object.entries(s.fmt || {}).map(([k, v]) => { const p = parseRef(k); return [ref(p.r, p.c + 1), v]; }));
    const w = {}; for (const [c, v] of Object.entries(s.widths || {})) w[Number(c) + 1] = v; s.widths = w; if (b.header) set(s, 0, 0, "S/N"); for (let r = b.first; r <= b.R; r++) set(s, r, 0, r - b.first + 1); s.cols = Math.max(s.cols, b.C + 3);
    return { say: "Added serial numbers in a new first column.", wrote: true };
  }

  // sort
  const so = /\b(sort|order|arrange|rank)\b/.test(q);
  if (so) {
    const c = colIn(q, s, b, ctx.range ? sel.c : sel.c), desc = /\b(desc|descending|z to a|largest|biggest|highest|high to low|latest|newest|top)\b/.test(q);
    const rows = []; for (let r = b.first; r <= b.R; r++) { const row = []; for (let k = 0; k <= b.C; k++) row.push({ v: raw(s, r, k), f: (s.fmt || {})[ref(r, k)] }); rows.push(row); }
    const key = (row) => { const v = row[c]?.v; if (v === undefined || v === "") return null; const x = String(v).startsWith("=") ? valAt(0, 0) : v; return isNum(v) ? nz(v) : String(v).toLowerCase(); };
    if (rows.some((row) => row.some((x) => String(x.v ?? "").startsWith("=")))) return { say: "This sheet has formulas that point at other rows, so sorting could break them. Sort on the formula-free columns, or copy the values first." };
    rows.sort((x, z) => { const a = key(x), y = key(z); if (a === null) return 1; if (y === null) return -1; return (a < y ? -1 : a > y ? 1 : 0) * (desc ? -1 : 1); });
    rows.forEach((row, i) => row.forEach((x, k) => { const rf = ref(b.first + i, k); if (x.v === undefined) delete s.cells[rf]; else s.cells[rf] = x.v; if (x.f) (s.fmt ||= {})[rf] = x.f; else if (s.fmt) delete s.fmt[rf]; }));
    return { say: `Sorted ${rows.length} rows by ${heads(s, b)[c] || `column ${colName(c)}`}, ${desc ? "largest/Z first" : "smallest/A first"}.`, wrote: true };
  }

  // remove duplicate / empty rows
  if (/\b(remove|delete|drop|clear)\b.*\bduplicates?\b|\bdedupe\b/.test(q)) {
    const seen = new Set(), keep = []; for (let r = b.first; r <= b.R; r++) { const row = Array.from({ length: b.C + 1 }, (_, c) => String(raw(s, r, c) ?? "").trim().toLowerCase()); const k = row.join("\u0001"); if (row.every((x) => !x) || !seen.has(k)) { seen.add(k); keep.push(r); } }
    const gone = b.R - b.first + 1 - keep.length; if (!gone) return { say: "No duplicate rows found." };
    const snap = keep.map((r) => Array.from({ length: b.C + 1 }, (_, c) => [raw(s, r, c), (s.fmt || {})[ref(r, c)]]));
    for (let r = b.first; r <= b.R; r++) for (let c = 0; c <= b.C; c++) { delete s.cells[ref(r, c)]; if (s.fmt) delete s.fmt[ref(r, c)]; }
    snap.forEach((row, i) => row.forEach(([v, f], c) => { if (v !== undefined) s.cells[ref(b.first + i, c)] = v; if (f) (s.fmt ||= {})[ref(b.first + i, c)] = f; }));
    return { say: `Removed ${gone} duplicate row${gone === 1 ? "" : "s"}.`, wrote: true };
  }
  if (/\b(remove|delete|drop)\b.*\b(empty|blank) rows\b/.test(q)) {
    const keep = []; for (let r = 0; r <= b.R; r++) if (Array.from({ length: b.C + 1 }, (_, c) => raw(s, r, c)).some((v) => v !== undefined && v !== "")) keep.push(r);
    const gone = b.R + 1 - keep.length; if (!gone) return { say: "No empty rows found." };
    const snap = keep.map((r) => Array.from({ length: b.C + 1 }, (_, c) => [raw(s, r, c), (s.fmt || {})[ref(r, c)]])); s.cells = {}; s.fmt = {}; snap.forEach((row, i) => row.forEach(([v, f], c) => { if (v !== undefined) s.cells[ref(i, c)] = v; if (f) s.fmt[ref(i, c)] = f; }));
    return { say: `Removed ${gone} empty row${gone === 1 ? "" : "s"}.`, wrote: true };
  }

  // highlight
  const hl = /\b(highlight|colou?r|mark|shade|flag)\b/.test(q);
  if (hl) {
    const colour = /\bred\b/.test(q) ? "#fecaca" : /\bgreen\b/.test(q) ? "#bbf7d0" : /\bblue\b/.test(q) ? "#bfdbfe" : /\borange\b/.test(q) ? "#fed7aa" : /\bpink\b/.test(q) ? "#fbcfe8" : "#fef08a";
    let test = null, what = "";
    const m = /\b(greater than|more than|above|over|bigger than|higher than|>=?|at least|less than|below|under|smaller than|lower than|<=?|at most|equal to|equals?|is|=|not equal to|contains|containing)\s*["“']?([^"”']+?)["”']?(?=\s+(?:in|with|colou?r|red|green|blue|yellow|orange|pink)\b|$)/.exec(q.replace(/\b(highlight|colou?r|mark|shade|flag)\b/, ""));
    if (/\bduplicates?\b/.test(q)) { const c = cols[0] ?? sel.c, cnt = new Map(); for (let r = b.first; r <= b.R; r++) { const k = String(valAt(r, c) ?? "").toLowerCase(); if (k) cnt.set(k, (cnt.get(k) || 0) + 1); } test = (r, c2) => c2 === c && cnt.get(String(valAt(r, c2) ?? "").toLowerCase()) > 1; what = "duplicates"; }
    else if (/\bnegative\b/.test(q)) { test = (r, c) => typeof valAt(r, c) === "number" && valAt(r, c) < 0; what = "negative numbers"; }
    else if (/\b(empty|blank)\b/.test(q)) { test = (r, c) => { const v = valAt(r, c); return v === "" || v == null; }; what = "empty cells"; }
    else if (m) {
      const op = m[1], x = m[2].trim(), n = isNum(x) ? nz(x) : null, c = cols[0] ?? null;
      const cmp = (v) => { const num = typeof v === "number" ? v : isNum(v) ? nz(v) : null; if (/greater|more|above|over|bigger|higher|^>$|^>=$|at least/.test(op) && n !== null) return num !== null && (/at least|>=/.test(op) ? num >= n : num > n); if (/less|below|under|smaller|lower|^<$|^<=$|at most/.test(op) && n !== null) return num !== null && (/at most|<=/.test(op) ? num <= n : num < n); if (/not equal/.test(op)) return String(v).toLowerCase() !== x.toLowerCase(); if (/contain/.test(op)) return String(v ?? "").toLowerCase().includes(x.toLowerCase()); return n !== null && num !== null ? num === n : String(v ?? "").toLowerCase() === x.toLowerCase(); };
      test = (r, c2) => (c === null ? c2 >= 0 : c2 === c) && cmp(valAt(r, c2)); what = `${op} ${x}`;
    }
    if (!test) return null;
    let n2 = 0; for (let r = b.first; r <= b.R; r++) for (let c = 0; c <= b.C; c++) if (raw(s, r, c) !== undefined && raw(s, r, c) !== "" && test(r, c)) { fmtOf(s, r, c).bg = colour; n2++; }
    if (/\bnegative|empty|blank\b/.test(q)) for (let r = b.first; r <= b.R; r++) for (let c = 0; c <= b.C; c++) if (test(r, c)) { fmtOf(s, r, c).bg = colour; n2 = n2 || 1; }
    return n2 ? { say: `Highlighted ${n2} cell${n2 === 1 ? "" : "s"} (${what}).`, wrote: true } : { say: `Nothing matched (${what}).` };
  }

  // number formats
  const fm = /\b(format|show|display|make|change|set|convert)\b.*\b(as|to|in)\b\s*(money|currency|naira|₦|percent(?:age)?|%|date|number|decimal|2 decimals?|plain|general|text)/.exec(q) || /\b(money|currency|naira|percent(?:age)?|date)s? (format|column)\b/.exec(q);
  if (fm) {
    const w = fm[3] || fm[1], f = /money|currency|naira|₦/.test(w) ? "money" : /percent|%/.test(w) ? "percent" : /date/.test(w) ? "date" : /number|decimal/.test(w) ? "number2" : undefined;
    const c = cols[0] ?? (ctx.range ? null : sel.c), set1 = (r, k) => { const x = fmtOf(s, r, k); if (f) x.f = f; else delete x.f; };
    let n = 0; if (ctx.range && c === null) { for (let r = ctx.range.r1; r <= ctx.range.r2; r++) for (let k = ctx.range.c1; k <= ctx.range.c2; k++) { set1(r, k); n++; } } else for (let r = b.first; r <= b.R; r++) { set1(r, c); n++; }
    return { say: `Formatted ${n} cell${n === 1 ? "" : "s"} as ${f ? ({ money: "naira money", percent: "percentages", date: "dates", number2: "numbers with 2 decimals" })[f] : "plain numbers"}.`, wrote: true };
  }
  if (/\b(style|format|bold|colou?r|design|pretty|beautify)\b.*\b(header|heading|top row|first row|table)\b|\b(make|turn) (this|it|the data) (into )?a (nice )?table\b|\bbanded|\bzebra\b/.test(q)) {
    for (let c = 0; c <= b.C; c++) Object.assign(fmtOf(s, 0, c), { b: 1, bg: "#0e7490", tc: "#ffffff" });
    if (/\btable\b|banded|zebra|stripe/.test(q)) for (let r = b.first; r <= b.R; r++) if ((r - b.first) % 2 === 1) for (let c = 0; c <= b.C; c++) if (!fmtOf(s, r, c).bg) fmtOf(s, r, c).bg = "#f1f5f9";
    return { say: "Styled the header row" + (/\btable|banded|zebra|stripe/.test(q) ? " and banded the rows." : "."), wrote: true };
  }
  if (/\b(auto ?fit|fit (the )?columns?|widen|resize (the )?columns?|column widths?)\b/.test(q)) {
    s.widths ||= {}; for (let c = 0; c <= b.C; c++) { let m = 4; for (let r = 0; r <= b.R; r++) { const v = r === 0 && b.header ? raw(s, r, c) : formatValue(valAt(r, c), fmtOf(s, r, c).f || "general"); m = Math.max(m, String(v ?? "").length); } s.widths[c] = Math.max(60, Math.min(320, m * 9 + 24)); }
    return { say: "Fitted every column to its content.", wrote: true };
  }

  // clean data
  if (/\b(clean|tidy|fix)\b.*\b(data|sheet|spaces|text|names)\b|\btrim\b|\bproper case\b|\btext to numbers?\b|\bconvert text\b/.test(q)) {
    let n = 0; const proper = /\bproper|names\b/.test(q), toNum = /\bnumbers?\b|clean|tidy/.test(q);
    for (let r = b.first; r <= b.R; r++) for (let c = 0; c <= b.C; c++) { const v = raw(s, r, c); if (typeof v !== "string" || v.startsWith("=")) continue; let t = v.replace(/\s+/g, " ").trim(); if (proper && !isNum(t)) t = t.toLowerCase().replace(/\b[a-z]/g, (x) => x.toUpperCase()); if (toNum && /^[₦$£€]?\s?[\d,]+(\.\d+)?$/.test(t)) t = String(nz(t)); if (t !== v) { s.cells[ref(r, c)] = t; n++; } }
    return { say: n ? `Cleaned ${n} cell${n === 1 ? "" : "s"}: extra spaces removed${proper ? ", names in Proper Case" : ""}${toNum ? ", text numbers turned into numbers" : ""}.` : "The data is already clean." };
  }
  // fill series
  const fs = /\b(fill|number|list|generate|create|add)\b.*?\b(\d+)\s*(?:to|-|through|until)\s*(\d+)\b/.exec(q) || /\b(?:fill|list|add)\b.*\b(months|days|weekdays)\b/.exec(q);
  if (fs && !/\bcolumn\b.*\bcalled\b/.test(q)) {
    const start = ctx.range ? { r: ctx.range.r1, c: ctx.range.c1 } : { r: sel.r, c: sel.c };
    if (/months|days|weekdays/.test(fs[1] || "")) { const L = fs[1] === "months" ? ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] : ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].slice(0, fs[1] === "weekdays" ? 5 : 7); L.forEach((t, i) => set(s, start.r + i, start.c, t)); return { say: `Filled ${L.length} ${fs[1]} down from ${ref(start.r, start.c)}.`, wrote: true }; }
    const a = Number(fs[2]), z = Number(fs[3]), step = a <= z ? 1 : -1, n = Math.min(500, Math.abs(z - a) + 1); for (let i = 0; i < n; i++) set(s, start.r + i, start.c, a + i * step);
    return { say: `Filled ${a} to ${z} down from ${ref(start.r, start.c)}.`, wrote: true };
  }
  // find and replace
  const rp = /\b(?:replace|change)\s+["“']?(.+?)["”']?\s+(?:with|to|by)\s+["“']?(.+?)["”']?\s*$/.exec(String(instruction).trim());
  if (rp) { const re = new RegExp(rp[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"); let n = 0; for (const [k, v] of Object.entries(s.cells)) if (!String(v).startsWith("=") && re.test(v)) { s.cells[k] = String(v).replace(re, rp[2]); n++; } return n ? { say: `Replaced in ${n} cell${n === 1 ? "" : "s"}.`, wrote: true } : { say: `I couldn't find "${rp[1]}".` }; }
  // split a column
  const sp = /\bsplit\b.*?\b(?:by|at|on)\s+(comma|space|dash|hyphen|slash|semicolon)/.exec(q);
  if (sp && cols.length) { const c = cols[0], d = { comma: ",", space: " ", dash: "-", hyphen: "-", slash: "/", semicolon: ";" }[sp[1]]; let w = 0; const parts = []; for (let r = b.first; r <= b.R; r++) { const p = String(raw(s, r, c) ?? "").split(d).map((x) => x.trim()); parts.push(p); w = Math.max(w, p.length); } const c0 = b.C + 1; parts.forEach((p, i) => p.forEach((x, k) => set(s, b.first + i, c0 + k, x))); if (b.header) for (let k = 0; k < w; k++) { set(s, 0, c0 + k, `${heads(s, b)[c]} ${k + 1}`); fmtOf(s, 0, c0 + k).b = 1; } return { say: `Split ${heads(s, b)[c] || `column ${colName(c)}`} into ${w} columns.`, wrote: true }; }
  // quick facts
  if (/\b(how many (rows|records|entries|items|people|students|customers)|number of (rows|records|entries))\b/.test(q)) return { say: `There are **${b.R - b.first + 1}** rows of data${b.header ? " (not counting the header)" : ""} and ${b.C + 1} columns.` };
  return null;
}
