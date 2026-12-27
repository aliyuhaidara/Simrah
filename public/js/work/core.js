// v3.0 What Simrah Work can do with a table by itself: the skills of Insight Studio and Audit House, worked out here with no
// AI and no connection. A request in plain words becomes a list of jobs (plan), each job is worked out by the built-in
// engines of the two applications (engine/*.js, written by tools/suites/build.mjs from the applications themselves), and
// the results are written up in plain words. Pure functions: no page, no network, so Node can test them.
//
// The engines: T tables, summaries, findings, forecasts (Insight Studio); M statistics and audit tests; R matching two lists.
import { askTable, follow } from "./ask.js";
let engines = null;
export async function loadEngines() {
  if (engines) return engines;
  await import("./engine/insight-engine.js");
  await import("./engine/insight-models.js");
  const R = (await import("./engine/recon.js")).default, G = typeof window === "undefined" ? globalThis : window;
  return (engines = { T: G.InsightEngine, M: G.InsightModels, R });
}

/* ---------- is this a job for the analyst? (asked before any file is opened) ---------- */
export const SHEET_FILE = /\.(xlsx?|xlsm|csv|tsv)$/i;
const VERB = /\b(analy[sz]\w*|insights?|trends?|forecast\w*|predict\w*|project(?:ion|ed)?|compare\w*|breakdown|break down|summar\w+|overview|report|dashboard|presentation|slides?|power ?point|pptx?|charts?|graphs?|plot|visuali[sz]\w*|statistic\w*|correlat\w*|regress\w*|clusters?|segments?|outliers?|unusual|odd|strange|suspicious|anomal\w+|fraud|audit\w*|vouch\w*|benford|journal|duplicates?|repeat(?:s|ed)|reconcil\w*|match(?:es|ed|ing)?|unmatched|trial balance|income statement|profit (?:and|or|&) loss|balance sheet|financial statements?|accounts|materiality|sampl\w+|age(?:d|ing)|aging|overdue|receivables?|debtors?|creditors?|cash ?flow|runway|bank statement|running balance|clean\w*|tidy|missing|blank|errors?|mistakes?|check|review|top \d+|highest|lowest|best|worst|biggest|largest|total|average|mean|median|how many|how much|which|per (?:month|week|day|year|quarter)|by month|monthly|weekly|quarterly|yearly|growth|differ\w*|driv\w+|affect\w*|influenc\w*|why|what matters|join|combine|stack|merge)\b/i;
const ELSE = /\b(email|whatsapp|send|translate|post|publish|write (?:a|an|me a) (?:letter|email|essay|poem|song))\b/i;
/** Files and words that the analyst should look at first. */
export function forAnalyst(text, files = []) {
  const s = String(text || "").trim(), list = files.filter((f) => SHEET_FILE.test(f.name || "")), pdf = files.filter((f) => /\.pdf$/i.test(f.name || ""));
  if (!files.length || list.length + pdf.length !== files.length) return false;
  if (pdf.length) return /\b(reconcil\w*|match\w*|bank statement|statement|running balance)\b/i.test(s) && (list.length > 0 || pdf.length > 1 || /\b(bank )?statement|running balance\b/i.test(s)) && /\b(reconcil\w*|match\w*|check|review|analy[sz]\w*|cash ?flow|runway|forecast\w*|unusual|duplicates?|repeat\w*|audit)\b/i.test(s);
  return !s || VERB.test(s) || !ELSE.test(s);
}
/** The files a request asks for: a presentation, a report, a workbook. */
export function wantsFiles(text) {
  const s = String(text || "");
  const out = { slides: /\b(presentation|present|slides?|slide ?show|power ?point|pptx?|deck)\b/i.test(s), report: /\b(report|word (?:document|file|doc)|docx|write[- ]?up|board paper|memo)\b/i.test(s), sheet: /\b(excel|xlsx|workbook|spreadsheet|sheet)\b/i.test(s) && /\b(make|create|give|export|save|put|into|in|as|build|prepare|clean\w*|tidy|to)\b/i.test(s) };
  if (/\b(all (?:three|the files)|everything as files|word,? (?:excel|powerpoint).{0,20}(?:powerpoint|excel|word))\b/i.test(s)) out.slides = out.report = out.sheet = true;
  return out;
}

/* ---------- small helpers ---------- */
const low = (s) => String(s || "").toLowerCase(), plural = (n, w, many) => `${n.toLocaleString("en-NG")} ${n === 1 ? w : many || `${w}s`}`;
const naira = (kobo) => (kobo / 100).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
const nice = (iso) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(iso || ""); return m ? `${+m[3]} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m[2] - 1]} ${m[1]}` : String(iso || ""); };
const named = (t, re, type) => (t.cols.find((c) => re.test(c.name) && (!type || c.type === type)) || {}).name;
const colsOf = (t, type) => t.cols.filter((c) => c.type === type).map((c) => c.name);
const different = (T, t, c) => new Set(t.rows.map((r) => r[T.col(t, c)])).size;
const moneyOf = (v) => (typeof v === "number" ? v : 0);

/* ---------- opening a table ---------- */
/** sheets: [{ name, rows: [[…text]] }] → tables with typed columns. Sheets that hold no table are left out. */
export function tablesFrom(E, sheets) {
  const out = [];
  for (const s of sheets) {
    const rows = (s.rows || []).filter((r) => r.some((c) => String(c ?? "").trim())); if (rows.length < 2 || rows.reduce((m, r) => Math.max(m, r.length), 0) < 2) continue;
    try { let t = E.T.makeTable(s.name, rows.map((r) => r.map((c) => String(c ?? "")))); t = tidy(E, t); if (t.rows.length && t.cols.length > 1) out.push(Object.assign(t, { raw: rows })); } catch { /* not a table */ }
  }
  return out;
}

/** Hidden spaces and two spellings of one name split a group in two, so they are read as one. The file is not changed. */
function tidy(E, t) {
  const notes = t.notes || [], cols = new Set(); let u = t;
  for (let k = 0; k < 30; k++) { const x = E.T.issues(u).find((i) => i.step && (i.step.do === "trim" || i.step.do === "map") && !cols.has(i.step.do + i.step.col)); if (!x) break; cols.add(x.step.do + x.step.col); u = E.T.applyStep(u, x.step).table; }
  if (cols.size) notes.push(`${[...new Set([...cols].map((c) => `"${c.replace(/^(trim|map)/, "")}"`))].join(" and ")} had extra spaces or mixed spellings, which were read as one name.`);
  return Object.assign(u, { notes, asRead: t });
}

/* ---------- what kind of table is it ---------- */
const DR = /^(debit|debits|dr|withdrawals?|money out|paid out|payments?|debit amount|dr amount)\b/i, CR = /^(credit|credits|cr|deposits?|lodge?ments?|money in|paid in|receipts?|credit amount|cr amount)\b/i, BAL = /balance|\bbal\b/i;
export function shapeOf(E, t) {
  const n = colsOf(t, "number"), d = colsOf(t, "date"), x = colsOf(t, "text"), dr = n.find((c) => DR.test(c)), cr = n.find((c) => CR.test(c)), bal = n.find((c) => BAL.test(c));
  if (dr && cr && !d.length && x.some((c) => /account|ledger|particular|description|name|head|detail/i.test(c))) return "trial";
  if (d.length && bal && ((dr && cr) || n.some((c) => /amount/i.test(c)))) return "statement";
  if (named(t, /due|invoice date|bill date/i, "date") && n.length && x.length) return "debts";
  return "table";
}

/* ---------- the plan ---------- */
const JOBS = {
  reconcile: /\breconcil\w*|\b(match|compare|check)\w*\b.{0,40}\b(bank|cash ?book|books?|ledger|statement|two (?:lists|files|sheets))\b|\bunmatched\b/i,
  trial: /\btrial balance\b|\bincome statement\b|\bprofit (?:and|or|&) loss\b|\bbalance sheet\b|\bfinancial (?:statements?|position)\b|\bfinal accounts\b/i,
  statement: /\b(running )?balances?\b.{0,20}\b(right|correct|follow|agree|check)|\bcheck\b.{0,30}\b(statement|balance)|\b(bank )?statement\b.{0,30}\b(review|check|analy|genuine|edited|altered)|\b(review|check|analy[sz]e)\b.{0,30}\bstatement\b/i,
  cash: /\bcash ?flow\b|\brunway\b|\bcash (?:ahead|forecast|position)\b|\bhow long will (?:the|my|our) (?:money|cash)\b/i,
  ageing: /\bage(?:d|ing)\b|\baging\b|\boverdue\b|\bwho owes\b|\b(debtors?|receivables?|creditors?|payables?)\b/i,
  repeats: /\bduplicates?\b|\brepeat(?:s|ed)\b|\bpaid twice\b|\bdouble\b/i,
  sample: /\bsampl(?:e|es|ing)\b/i, materiality: /\bmaterial(?:ity)?\b/i, benford: /\bbenford\b|\bfirst digits?\b/i,
  journal: /\baudit\w*|\bvouch\w*|\bjournal\w*|\bfraud\w*|\bsuspicious\b|\bred flags?\b/i,
  clean: /\bclean\w*|\btidy\b|\bquality\b|\bmissing\b|\bblanks?\b|\bfix (?:the|this|my) (?:data|sheet|table|list)\b/i,
  combine: /\b(join|combine|stack|merge|put together|append)\b/i, forecast: /\bforecast\w*|\bpredict\w*|\bproject(?:ion|ions|ed)\b|\bnext (?:month|year|quarter|week|\d+ (?:months|weeks|quarters))\b|\bexpect\b|\bfuture\b/i,
  drivers: /\bwhy\b|\bcauses?\b|\bdriv\w+|\bexplain\w*|\baffect\w*|\binfluenc\w*|\bdepends?\b|\bmatters?\b/i, groups: /\bdiffer\w*|\bcompare\w*|\bversus\b|\bvs\.?\b|\bsignifican\w*/i,
  linked: /\blink\w*|\brelat\w*|\bassociat\w*|\bcorrelat\w*|\bconnect\w*|\btogether\b/i, clusters: /\bsegment\w*|\bcluster\w*|\bnatural groups?\b|\bkinds of\b|\btypes of\b/i, unusual: /\bunusual\b|\bodd\b|\bstrange\b|\boutliers?\b|\banomal\w*|\bwrong\b|\berrors?\b|\bmistakes?\b/i,
  whole: /\boverview\b|\bsummar\w*|\breport\b|\bdashboard\b|\bpresentation\b|\bpresent\b|\bslides?\b|\beverything\b|\banaly\w*|\bfull\b|\binsights?\b|\btell me about\b|\breview\b|\bfindings?\b/i,
};
/** A short follow-up ("and Kaduna?") after an earlier question about the same tables → the whole question. */
export const followed = (E, tables, before, text) => { for (const t of tables) { const q = follow(E, t, before, text); if (q) return q; } return ""; };
/** A request → the jobs to do on these tables. guess: the words said nothing about these tables, so this is a first look. */
export function plan(E, tables, text) {
  const { T } = E, s = String(text || ""), l = low(s);
  const score = (t) => t.cols.filter((c) => l.includes(low(c.name))).length * 3 + (t.name && l.includes(low(t.name)) ? 6 : 0) + Math.min(2, t.rows.length / 500);
  const t = tables.slice().sort((a, b) => score(b) - score(a))[0], shape = shapeOf(E, t), jobs = [], has = (k) => JOBS[k].test(s);
  const add = (kind, a = {}) => { if (!jobs.some((j) => j.kind === kind && JSON.stringify(j.q || j.a) === JSON.stringify(a.q || a.a))) jobs.push({ kind, t, ...a }); };
  const nums = colsOf(t, "number"), dates = colsOf(t, "date"), d = dates[0], small = colsOf(t, "text").filter((c) => { const k = different(T, t, c); return k > 1 && k <= 25; });
  const said = t.cols.filter((c) => l.includes(low(c.name))).map((c) => c.name), mm = said.find((c) => nums.includes(c)) || (T.mainMeasure(t) || {}).name, by = said.filter((c) => small.includes(c));
  const rest = [...nums, ...small].filter((c) => c !== mm && !(/amount/i.test(mm || "") && /^(debit|credit|balance)$/i.test(c)));
  if (tables.length > 1 && (has("reconcile") || (has("groups") && tables.every((x) => shapeOf(E, x) === "statement")))) { const two = tables.filter((x) => colsOf(x, "date").length && colsOf(x, "number").length); if (two.length > 1) add("reconcile", { pair: sides(two) }); }
  if (shape === "trial" && (has("trial") || has("whole") || has("journal") || !s)) add("trial");
  if (has("materiality")) add("materiality");
  if (tables.length > 1 && has("combine") && !has("reconcile")) add("combine", { list: tables });
  if (shape === "statement" && (has("statement") || has("whole") || !s) && !jobs.some((j) => j.kind === "reconcile")) add("statement");
  if (has("cash") && shape === "statement") add("cash");
  if (has("ageing") && (shape === "debts" || named(t, /date/i, "date"))) add("ageing");
  if (has("clean")) add("clean");
  if (has("repeats")) add("repeats");
  // the plain question: "total sales by branch", "monthly trend of amount", "top 5 customers by revenue"
  for (const x of s.split(/[.;\n?](?!\d)|,? and then | also |,? and (?=(?:who|what|which|how|list|show|why|when)\b)/i).map((v) => v.trim()).filter((v) => v.length > 3)) {
    // v3.4 a plain question gets its answer, not a first look at the whole table
    if (shape !== "trial" && !jobs.some((j) => j.kind !== "answer") && !(shape === "debts" && JOBS.ageing.test(x)) && !has("whole") && !JOBS.forecast.test(x)) { let r = null; try { r = askTable(E, t, x); } catch (e) { console.warn("[work] ask", e.message); } if (r) { add("answer", { a: x, r }); continue; } }
    let z = null; try { z = T.ask(t, x); } catch { z = null; }
    if (z && (!z.guessed || by.length || /trend|month|week|year|quarter|daily/i.test(x))) { delete z.guessed; if (!(z.how === "count" && z.kind === "line" && JOBS.forecast.test(x))) add("chart", { q: z }); }
  }
  if (has("forecast") && d && mm) { const a = /next (\d+) (month|week|quarter)/i.exec(s) || /(\d+)[- ](month|week|quarter)s?\b/i.exec(s), per = a ? a[2].toLowerCase() : /week/i.test(s) ? "week" : /quarter/i.test(s) ? "quarter" : "month"; add("forecast", { a: { value: mm, date: d, per, ahead: Math.max(1, Math.min(12, a ? +a[1] : 3)) } }); }
  const told = jobs.some((j) => j.kind === "answer"); // v3.4 the answer stands alone: no second, more general one under it
  if (!told && has("drivers") && mm && rest.length) add("model", { m: "drivers", a: { y: mm, xs: rest.slice(0, 8) } });
  if (!told && has("groups") && mm && (by[0] || small[0]) && !jobs.some((j) => j.kind === "reconcile")) add("model", { m: "groups", a: { y: mm, by: by[0] || small[0] } });
  if (!told && has("linked")) { if (by.length > 1) add("model", { m: "crosstab", a: { y: by[0], by: by[1] } }); else if (nums.length > 1) add("model", { m: "matrix", a: { xs: nums.slice(0, 10) } }); }
  if (!told && has("clusters") && nums.length > 1) add("model", { m: "clusters", a: { xs: nums.slice(0, 6) } });
  if (!told && has("unusual") && nums.length) add("model", { m: "unusual", a: { xs: nums.filter((c) => !BAL.test(c)).slice(0, 5) } });
  if (!told && has("journal") && !(has("sample") && !/fraud|vouch|suspicious|red flag|journal/i.test(s)) && mm && shape !== "trial") { const lim = /\blimit\w*\b\D{0,20}([\d,]{4,})/i.exec(s); add("model", { m: "journal", a: { y: mm, by: named(t, /name|vendor|supplier|payee|staff|beneficiary|customer|narration|description/i, "text"), date: d, ref: named(t, /ref|voucher|invoice|receipt|cheque/i), ...(lim ? { limit: lim[1].replace(/,/g, "") } : {}) } }); add("repeats"); }
  if ((has("benford") || (has("journal") && !has("sample"))) && mm && t.rows.length >= 100) add("model", { m: "benford", a: { y: mm } });
  if (has("sample") && mm) { const lim = /\b(?:error|limit|materiality|tolerable)\b\D{0,24}([\d,]{3,})/i.exec(s), lv = /\b(80|85|90|95|99) ?%/.exec(s); add("sample", { a: { y: mm, limit: lim ? +lim[1].replace(/,/g, "") : 0, level: lv && +lv[1] !== 85 ? +lv[1] : 95 } }); }
  const whole = !s || has("whole"); let guess = false;
  if (!jobs.length || (whole && !jobs.some((j) => ["reconcile", "trial", "combine"].includes(j.kind)))) {
    guess = !jobs.length && !whole; add("findings", { a: { value: mm, date: d } });
    if (d && mm && !jobs.some((j) => j.kind === "chart" && j.q.kind === "line")) add("chart", { q: { by: d, per: T.bestPeriod(t, d), value: mm, how: "sum", kind: "line" } });
    if (mm) small.filter((c) => !jobs.some((j) => j.kind === "chart" && j.q.by === c)).slice(0, 2).forEach((c) => add("chart", { q: { by: c, value: mm, how: "sum", kind: "bar", top: 10 } }));
    if (!mm && small[0]) add("chart", { q: { by: small[0], how: "count", kind: "bar", top: 10 } });
    if (mm && small[0] && t.rows.length >= 20) add("model", { m: "groups", a: { y: mm, by: small[0] } });
    if (mm && t.rows.length >= 60 && rest.length > 1) add("model", { m: "drivers", a: { y: mm, xs: rest.slice(0, 8) } });
    if (d && mm) add("forecast", { a: { value: mm, date: d, per: "month", ahead: 3 }, quiet: 1 });
    if (nums.length && t.rows.length >= 40) add("model", { m: "unusual", a: { xs: nums.filter((c) => !BAL.test(c)).slice(0, 5) }, quiet: 1 });
  }
  if (jobs.some((j) => j.kind === "findings")) jobs.sort((a, b) => (b.kind === "findings") - (a.kind === "findings"));
  return { t, shape, jobs: jobs.slice(0, 10), guess, asked: !!s.trim() };
}
/** Which of the two lists is the bank's: the one with a running balance, or with "bank"/"statement" in its name. */
function sides(two) {
  const w = (t) => (/bank|statement/i.test(t.name) ? 4 : 0) - (/cash ?book|ledger|books?\b/i.test(t.name) ? 4 : 0) + (t.cols.some((c) => BAL.test(c.name)) ? 2 : 0);
  const [bank, books] = two.slice().sort((a, b) => w(b) - w(a)); return { bank, books };
}

/* ---------- doing the jobs: each gives { title, lead, chart, table, sure, care, rows } ---------- */
const OTHER = { sum: "total", mean: "average", median: "middle value", count: "number of rows", distinct: "different values", min: "lowest", max: "highest" };
const perWord = { day: "day", week: "week", month: "month", quarter: "quarter", year: "year" };
const DO = {
  answer: (E, j) => j.r,
  findings(E, j) {
    const { T } = E, t = j.t, facts = [`${plural(t.rows.length, "row")} and ${plural(t.cols.length, "column")}`], v = j.a.value, d = j.a.date;
    const P = T.profile(t), F = v ? T.findings(t, v, d).slice(0, 6) : [], q = T.issues(t).slice(0, 4), p = P.find((x) => x.name === v), when = P.find((x) => x.name === d);
    if (p) facts.push(`${v} adds up to ${T.fmt(p.total)}, with an average of ${T.fmt(p.mean)}`); if (when?.min) facts.push(`Dates run from ${nice(when.min)} to ${nice(when.max)}`);
    return { title: "What stands out", lead: `${t.name} has ${facts.join(". ")}.`, points: F.map((x) => `**${x.title}.** ${x.text}`), care: F.map((x) => x.check).filter(Boolean)[0] || "", quality: q.map((x) => `${x.text}. ${x.why}`), figures: p ? [[`Total ${v}`, T.fmt(p.total)], [`Average ${v}`, T.fmt(p.mean)], ["Rows", T.fmt(t.rows.length)]] : [["Rows", T.fmt(t.rows.length)]] };
  },
  chart(E, j) {
    const { T } = E, q = j.q, s = T.summary(j.t, q); if (!s.keys.length) throw new Error("Nothing in the table fits that question.");
    const what = q.how === "count" ? "Number of rows" : `${q.how === "sum" ? "" : `${OTHER[q.how][0].toUpperCase()}${OTHER[q.how].slice(1)} `}${q.value}`, title = `${what} by ${s.isDate ? perWord[s.per] : q.by}${q.split ? ` and ${q.split}` : ""}`;
    const keys = s.isDate ? s.keys.map(T.periodName) : s.keys, all = keys.map((_, i) => s.series.reduce((a, x) => a + moneyOf(x.values[i]), 0));
    let lead;
    if (s.isDate) { const hi = all.indexOf(Math.max(...all)), lo = all.indexOf(Math.min(...all)), a = all[0], z = all[all.length - 1]; lead = `${what} was ${T.fmt(z)} in ${keys[keys.length - 1]}${all.length > 1 && a ? `, ${z >= a ? "up" : "down"} ${T.pct(Math.abs(z - a) / Math.abs(a))} from ${keys[0]}` : ""}. The highest was ${keys[hi]} at ${T.fmt(all[hi])} and the lowest was ${keys[lo]} at ${T.fmt(all[lo])}.`; }
    else { const top = keys[0], v = all[0], sum = s.total, share = q.how === "sum" || q.how === "count" ? v / sum : 0; lead = `${top} is first with ${T.fmt(v)}${share > 0 && share <= 1 ? `, ${T.pct(share)} of the total` : ""}.${keys[1] ? ` ${keys[1]} follows with ${T.fmt(all[1])}.` : ""}${q.how === "sum" || q.how === "count" ? ` The total is ${T.fmt(sum)}.` : ""}`; }
    if (q.filters?.length) lead += ` Only rows where ${q.filters.map((f) => `${f.col} ${f.op === "from" ? "is from" : f.op === "upto" ? "is up to" : "is"} ${f.value}`).join(" and ")} are counted.`;
    if (s.undated) lead += ` ${plural(s.undated, "row")} without a date ${s.undated === 1 ? "was" : "were"} left out.`;
    const kind = s.isDate ? (keys.length < 3 ? "bar" : "line") : q.split && s.series.length > 1 ? "stack" : "bar";
    return { title, lead, chart: { kind, keys, series: s.series.map((x) => ({ name: x.name || what, values: x.values })), y: what }, table: { cols: [s.isDate ? "Period" : q.by, ...(s.series.length > 1 ? s.series.map((x) => x.name) : [what])], rows: keys.map((k, i) => [k, ...s.series.map((x) => (x.values[i] === null ? "" : x.values[i]))]) } };
  },
  forecast(E, j) {
    const { T } = E, a = j.a, s = T.summary(j.t, { by: a.date, per: a.per, value: a.value, how: "sum" }), v = s.series[0].values.map(moneyOf), season = { month: 12, quarter: 4, week: 52 }[a.per];
    const f = T.forecast(v, a.ahead, season), keys = s.keys.slice(); for (let i = 0; i < a.ahead; i++) keys.push(T.nextPeriod(keys[keys.length - 1], a.per));
    const names = keys.map(T.periodName), n = v.length, next = f.points[0];
    return { title: `${a.value} for the next ${plural(a.ahead, a.per)}`, lead: `${names[n]} is likely to be about ${T.fmt(Math.round(next.value))}, and in 8 of 10 cases between ${T.fmt(Math.round(next.low))} and ${T.fmt(Math.round(next.high))}. ${a.ahead > 1 ? `The next ${a.ahead} together come to about ${T.fmt(Math.round(f.points.reduce((x, p) => x + p.value, 0)))}.` : ""}`.trim(),
      sure: `Method: ${low(f.method)}. It was chosen because it missed least when tested on the past, by ${T.pct(f.missRate)} on average.`, care: "A forecast carries the past forward. It does not know about a new price, a new branch or a lost customer.",
      chart: { kind: "forecast", keys: names.slice(-Math.min(names.length, 24 + a.ahead)), series: [{ name: a.value, values: v.slice(-24) }], points: f.points, y: a.value }, table: { cols: ["Period", "Likely", "Low", "High"], rows: f.points.map((p, i) => [names[n + i], Math.round(p.value), Math.round(p.low), Math.round(p.high)]) } };
  },
  model(E, j) { const r = E.M.run(j.m, j.t, j.a), k = r.chart?.kind; return { title: r.title, lead: r.lead, sure: [r.sure, r.test].filter(Boolean).map((x) => x.replace(/\.?$/, ".")).join(" "), care: (r.care || "").replace(/ Use What moves a number for that\./, ""), chart: ["bars", "range", "pairs"].includes(k) ? r.chart : k === "heat" ? { ...r.chart } : null, table: r.table, rows: r.rows, check: ["journal", "unusual"].includes(j.m) }; },
  repeats(E, j) {
    const { T } = E, t = j.t, v = (T.mainMeasure(t) || {}).name, who = named(t, /name|vendor|supplier|payee|beneficiary|customer|narration|description|staff/i, "text"), d = colsOf(t, "date")[0], ref = named(t, /ref|voucher|invoice|receipt|cheque/i);
    const keyed = (cols) => { const at = cols.map((c) => T.col(t, c)), m = new Map(); t.rows.forEach((r, i) => { if (at.some((k) => r[k] === null || r[k] === "")) return; const k = JSON.stringify(at.map((x) => (typeof r[x] === "string" ? low(r[x]).replace(/\s+/g, " ").trim() : r[x]))); (m.get(k) || m.set(k, []).get(k)).push(i); }); return [...m.values()].filter((x) => x.length > 1); };
    const seen = new Set(), rows = [], note = (sets, why) => { for (const g of sets) { const k = g.join(); if (seen.has(k)) continue; seen.add(k); g.forEach((i) => rows.push([i, why])); } };
    note(keyed(t.cols.map((c) => c.name)), "The whole row is repeated"); if (ref && v) note(keyed([ref, v]), `Same ${ref} and ${v}`); if (who && v && d) note(keyed([who, v, d]), `Same ${who}, ${v} and ${d}`); if (who && v) note(keyed([who, v]), `Same ${who} and ${v}`);
    const show = t.cols.slice(0, 6).map((c) => c.name), extra = v ? rows.reduce((s, [i]) => s + Math.abs(moneyOf(t.rows[i][T.col(t, v)])), 0) : 0;
    return { title: rows.length ? `${plural(rows.length, "entry", "entries")} may be repeated` : "No repeated entry was found", lead: rows.length ? `They fall into ${plural(seen.size, "set")}.${v ? ` Together they are worth ${T.fmt(extra)}.` : ""}` : `Every row was compared on ${[who, v, d, ref].filter(Boolean).join(", ") || "all its columns"}.`, care: rows.length ? "Some repeats are true, such as rent paid each month. Look at the document before you call it a double payment." : "", table: rows.length ? { cols: ["Row", "Reason", ...show], rows: rows.slice(0, 300).map(([i, why]) => [i + 1, why, ...show.map((c) => t.rows[i][T.col(t, c)] ?? "")]) } : null, rows: rows.map((x) => x[0]), check: true };
  },
  clean(E, j) {
    const { T } = E; const from = j.t.asRead || j.t; let t = { name: from.name, cols: from.cols, rows: from.rows, notes: [] }; // (rows of a big table are not the object's own, so they are named)
    const did = [], left = [];
    for (let k = 0; k < 40; k++) { const x = T.issues(t).find((i) => i.step); if (!x) break; const r = T.applyStep(t, x.step), n = r.table.rows.length; did.push([x.text, x.why]); if (JSON.stringify(r.table.rows) === JSON.stringify(t.rows) && n === t.rows.length) break; t = r.table; }
    for (const x of T.issues(t)) left.push([x.text, x.why]);
    return { title: did.length ? `${plural(did.length, "problem")} put right` : "The table is clean", lead: did.length ? `The table went from ${plural(j.t.rows.length, "row")} to ${plural(t.rows.length, "row")}. Your own file was not changed.` : "No repeated rows, hidden spaces or mixed spellings were found.", table: did.length ? { cols: ["Put right", "Why it matters"], rows: did } : null, points: left.map(([a, b]) => `**${a}.** ${b}`), pointsTitle: "For you to decide", cleaned: t };
  },
  combine(E, j) {
    const { T } = E, L = j.list, same = L.every((t) => t.cols.filter((c) => L[0].cols.some((x) => low(x.name) === low(c.name))).length >= Math.min(t.cols.length, L[0].cols.length) * 0.7);
    if (same) { const t = T.stack(L); return { title: `${plural(L.length, "table")} put one under the other`, lead: `The new table has ${plural(t.rows.length, "row")}. A column says which file each row came from.`, cleaned: t }; }
    const [a, b] = L; let best = null;
    for (const x of a.cols) for (const y of b.cols) { if (x.type !== y.type || x.type === "number") continue; const c = T.joinCheck(a, b, x.name, y.name), hit = c.hit ?? c.matched ?? 0; if (hit && (!best || hit > best.hit)) best = { hit, x: x.name, y: y.name }; }
    if (!best) throw new Error("The two tables share no column with the same values, so they cannot be joined.");
    const r = T.join(a, b, best.x, best.y, "left"), t = r.table || r; return { title: `${a.name} and ${b.name} joined`, lead: `They were joined on "${best.x}"${low(best.x) === low(best.y) ? "" : ` and "${best.y}"`}. ${plural(best.hit, "row")} of ${T.fmt(a.rows.length)} found a partner.`, cleaned: t };
  },
  reconcile(E, j) {
    const { R } = E, bank = R.read(j.pair.bank.raw, "bank"), books = R.read(j.pair.books.raw, "books"), m = R.match(bank.rows, books.rows), sum = (L) => L.reduce((s, r) => s + r.amt, 0);
    const pairs = m.pairs.filter((p) => !p.undone), okB = pairs.reduce((s, p) => s + p.bs.length, 0), row = (r) => [day(r.date), r.desc, r.ref || "", r.amt / 100], TYPE = { zero: "A zero too many or too few", swap: "Two digits changed places", net: "A charge was taken off", sign: "Recorded on the wrong side", differ: "The amounts differ" };
    const diffs = m.diffs.map((d) => [day(d.k.date), d.k.desc, d.k.amt / 100, d.b.amt / 100, (d.b.amt - d.k.amt) / 100, TYPE[d.type] || "The amounts differ"]);
    const looks = m.looks.map((x) => [x.how, x.ks.map((r) => `${day(r.date)} ${r.desc} ${naira(r.amt)}`).join("; "), x.bs.map((r) => `${day(r.date)} ${r.desc} ${naira(r.amt)}`).join("; "), `${x.conf}%`]);
    const undone = m.pairs.filter((p) => p.undone).length, B = sum(bank.rows), K = sum(books.rows), gap = B - K, proof = sum(m.bank) - sum(m.books) + m.diffs.reduce((s, d) => s + d.b.amt - d.k.amt, 0) + m.looks.reduce((s, x) => s + sum(x.bs) - sum(x.ks), 0) + m.pairs.reduce((s, p) => s + sum(p.bs) - sum(p.ks), 0);
    const notes = [...bank.notes, ...books.notes]; const br = bank.balance; if (br?.breaks?.length) notes.push(`${plural(br.breaks.length, "balance")} on the bank side ${br.breaks.length === 1 ? "does" : "do"} not follow from the line before.`);
    if (bank.skipped.length + books.skipped.length) notes.push(`${plural(bank.skipped.length + books.skipped.length, "line")} could not be read and ${bank.skipped.length + books.skipped.length === 1 ? "was" : "were"} left out.`);
    return { title: `${plural(okB, "bank line")} of ${bank.rows.length} matched`, lead: `Bank movements come to ${naira(B)} and book movements to ${naira(K)}, a difference of ${naira(gap)}. ${gap === proof ? "Every kobo of the difference is explained by the lines below." : ""} ${m.bank.length ? `${plural(m.bank.length, "bank line")} ${m.bank.length === 1 ? "is" : "are"} not in the books.` : ""} ${m.books.length ? `${plural(m.books.length, "book entry", "book entries")} ${m.books.length === 1 ? "is" : "are"} not on the statement.` : ""}`.replace(/\s+/g, " ").trim(),
      sure: undone ? `${plural(undone, "payment")} sent back or cancelled ${undone === 1 ? "was" : "were"} paired off.` : "", care: notes.join(" "), check: true,
      figures: [["Matched", String(pairs.length)], ["To look at", String(m.looks.length + m.diffs.length)], ["Difference", naira(gap)]],
      parts: [["On the statement, not in the books", ["Date", "Details", "Reference", "Amount"], m.bank.map(row)], ["In the books, not on the statement", ["Date", "Details", "Reference", "Amount"], m.books.map(row)], ["Same payment, different amount", ["Date", "Details", "Books", "Bank", "Difference", "Likely reason"], diffs], ["Possible matches to confirm", ["Why", "Books", "Bank", "How sure"], looks], ["Matched", ["Books", "Bank", "Amount", "How it was matched"], pairs.map((p) => [p.ks.map((r) => `${day(r.date)} ${r.desc}`).join("; "), p.bs.map((r) => `${day(r.date)} ${r.desc}`).join("; "), sum(p.bs) / 100, p.how]), "file"]].filter((p) => p[2].length) };
  },
  statement(E, j) {
    const { R, T } = E, b = R.read(j.t.raw, "bank"), L = b.rows, inn = L.filter((r) => r.amt > 0), out = L.filter((r) => r.amt < 0), sum = (x) => x.reduce((s, r) => s + r.amt, 0), months = new Map();
    for (const r of L) { const k = day(r.date).slice(0, 7), m = months.get(k) || months.set(k, [0, 0]).get(k); m[r.amt > 0 ? 0 : 1] += Math.abs(r.amt); }
    const keys = [...months.keys()].sort(), bl = b.balance, br = bl?.breaks || [], fees = out.filter((r) => /charge|\bfee|vat|levy|stamp|sms|commission|\bcot\b|maintenance/i.test(r.desc)), big = L.slice().sort((x, y) => Math.abs(y.amt) - Math.abs(x.amt)).slice(0, 10);
    return { title: bl ? (br.length ? `${plural(br.length, "balance")} on the statement ${br.length === 1 ? "does" : "do"} not follow` : "Every balance follows from the line before") : "The statement at a glance", lead: `${naira(sum(inn))} came in and ${naira(-sum(out))} went out over ${plural(L.length, "line")}, from ${nice(day(Math.min(...L.map((r) => r.date))))} to ${nice(day(Math.max(...L.map((r) => r.date))))}.${bl ? ` The closing balance is ${naira(bl.closing)}.` : ""}${fees.length ? ` Bank charges come to ${naira(-sum(fees))}.` : ""}`,
      sure: bl ? `${plural(bl.checked, "balance")} ${bl.checked === 1 ? "was" : "were"} worked out again from the amounts.` : "", care: br.length ? "A balance that does not follow means a line is missing, was changed, or was read wrongly. Compare those lines with the bank's own copy." : b.notes.join(" "), check: br.length > 0,
      figures: [["Came in", naira(sum(inn))], ["Went out", naira(-sum(out))], ["Net", naira(sum(L))]], chart: { kind: keys.length > 1 ? "group" : "bar", keys: keys.map(T.periodName), series: [{ name: "Came in", values: keys.map((k) => months.get(k)[0] / 100) }, { name: "Went out", values: keys.map((k) => months.get(k)[1] / 100) }], y: "Amount" },
      parts: [["Balances that do not follow", ["Date", "Details", "Amount", "Balance shown", "Out by"], br.slice(0, 100).map((x) => [day(x.row.date), x.row.desc, x.row.amt / 100, x.row.bal / 100, x.off / 100])], ["Largest movements", ["Date", "Details", "Amount"], big.map((r) => [day(r.date), r.desc, r.amt / 100])]].filter((p) => p[2].length) };
  },
  cash(E, j) {
    const { R, T } = E, b = R.read(j.t.raw, "bank"), L = b.rows, weeks = new Map(); for (const r of L) { const k = T.period(day(r.date), "week"); weeks.set(k, (weeks.get(k) || 0) + r.amt / 100); }
    const keys = []; let k = [...weeks.keys()].sort()[0]; const end = [...weeks.keys()].sort().pop(); while (k <= end && keys.length < 600) { keys.push(k); k = T.nextPeriod(k, "week"); }
    const v = keys.map((x) => weeks.get(x) || 0), now = (b.balance?.closing ?? L[L.length - 1]?.bal ?? 0) / 100, f = T.forecast(v, 13); let run = now; const line = f.points.map((p) => (run += p.value)), dry = line.findIndex((x) => x < 0), names = keys.slice(); for (let i = 0; i < 13; i++) names.push(T.nextPeriod(names[names.length - 1], "week"));
    const avg = v.slice(-8).reduce((s, x) => s + x, 0) / Math.min(8, v.length);
    return { title: dry >= 0 ? `Cash may run out in the week of ${T.periodName(names[keys.length + dry])}` : "Cash lasts through the next 13 weeks", lead: `You have ${T.fmt(now)} now. Over the last ${Math.min(8, v.length)} weeks, cash ${avg >= 0 ? "grew" : "fell"} by about ${T.fmt(Math.abs(Math.round(avg)))} a week. If that pattern holds, you will have about ${T.fmt(Math.round(line[12]))} in 13 weeks.`, sure: `Method: ${low(f.method)}, tested on the past weeks.`, care: "Add payments you already know about, such as salaries, rent, loans and tax. Cash ahead in Audit House does this week by week.",
      chart: { kind: "line", keys: ["Now", ...names.slice(keys.length).map(T.periodName)], series: [{ name: "Cash at the end of the week", values: [now, ...line.map(Math.round)] }], y: "Cash", zero: true }, table: { cols: ["Week of", "Change", "Cash left"], rows: f.points.map((p, i) => [T.periodName(names[keys.length + i]), Math.round(p.value), Math.round(line[i])]) } };
  },
  ageing(E, j) {
    const { T } = E, t = j.t, due = named(t, /due/i, "date"), d = due || named(t, /date/i, "date"), v = named(t, /outstanding|balance|unpaid|owed|amount due/i, "number") || (T.mainMeasure(t) || {}).name, who = named(t, /customer|client|debtor|supplier|vendor|creditor|name|account/i, "text"), paid = named(t, /^(status|paid)/i, "text"), part = /outstanding|balance|unpaid|owed|amount due/i.test(v || "") ? "" : named(t, /^(amount )?paid\b|\bpaid$|payment|received/i, "number"), bill = part && part === v ? named(t, /amount|total|bill|invoice|fee|value/i, "number") : v; // v3.4 what was already paid is taken off
    if (!d || !v) throw new Error("Ageing needs a date column and an amount column.");
    const D = T.col(t, d), V = T.col(t, bill || v), Q = part && part !== (bill || v) ? T.col(t, part) : -1, owed = (r) => moneyOf(r[V]) - (Q >= 0 ? moneyOf(r[Q]) : 0), W = who ? T.col(t, who) : -1, S = paid ? T.col(t, paid) : -1, now = j.now || new Date().toISOString().slice(0, 10), B = ["Not yet due", "1 to 30 days", "31 to 60 days", "61 to 90 days", "Over 90 days"], tot = B.map(() => 0), by = new Map(), rows = [];
    t.rows.forEach((r, i) => { if (!r[D] || !owed(r) || (S >= 0 && /^(paid|yes|settled|cleared)$/i.test(String(r[S]).trim()))) return; const n = Math.round((Date.parse(now) - Date.parse(r[D])) / 864e5), b = n <= 0 ? 0 : n <= 30 ? 1 : n <= 60 ? 2 : n <= 90 ? 3 : 4, w = W < 0 ? "All" : r[W] || "(blank)"; tot[b] += owed(r); (by.get(w) || by.set(w, B.map(() => 0)).get(w))[b] += owed(r); if (b > 0) rows.push(i); });
    const all = tot.reduce((a, b) => a + b, 0); if (!all) throw new Error("Nothing is owed in this table."); const late = all - tot[0], P = [...by].map(([w, x]) => [w, ...x, x.reduce((a, b) => a + b, 0)]).sort((a, b) => b[6] - a[6]);
    return { title: `${T.fmt(late)} of ${T.fmt(all)} is ${due ? "overdue" : "older than today"}`, lead: `${T.pct(tot[4] / all)} has waited more than 90 days.${W >= 0 ? ` ${P[0][0]} owes the most, ${T.fmt(P[0][6])}.` : ""}`, sure: `Counted from "${d}" to ${nice(now)}.${Q >= 0 ? ` "${part}" was taken off "${bill || v}".` : ""}`, care: due ? "" : `There is no due date column, so the age is counted from "${d}".`, chart: { kind: "bar", keys: B, series: [{ name: v, values: tot }], y: v }, table: { cols: [who || "All", ...B, "Total"], rows: P.slice(0, 200) }, rows };
  },
  materiality(E, j) {
    const { T } = E, t = j.t, A = shapeOf(E, t) === "trial" ? accounts(E, t) : null, v = (T.mainMeasure(t) || {}).name, base = [];
    if (A) { if (A.profit > 0) base.push(["Profit before tax", A.profit, 0.05]); if (A.income) base.push(["Income", A.income, 0.01]); if (A.assets) base.push(["Total assets", A.assets, 0.01]); }
    if (!base.length && v) base.push([`Total ${v}`, Math.abs(T.sum(t.rows.map((r) => moneyOf(r[T.col(t, v)])))), 0.01]);
    if (!base.length) throw new Error("Materiality needs a table with an amount column.");
    const rows = base.map(([n, a, p]) => [n, Math.round(a), `${p * 100}%`, Math.round(a * p), Math.round(a * p * 0.75), Math.round(a * p * 0.05)]), c = rows[0];
    return { title: `Materiality of ${T.fmt(c[3])}`, lead: `Based on ${low(c[0])} of ${T.fmt(c[1])} at ${c[2]}. Performance materiality is ${T.fmt(c[4])}, and differences under ${T.fmt(c[5])} can be treated as trivial.`, care: "These are the usual starting points. The auditor chooses the base and the percentage, and writes down why.", table: { cols: ["Base", "Amount", "Rate", "Materiality", "Performance materiality (75%)", "Clearly trivial (5%)"], rows } };
  },
  sample(E, j) { const { T, M } = E, tot = T.sum(j.t.rows.map((r) => Math.max(0, moneyOf(r[T.col(j.t, j.a.y)])))), limit = j.a.limit || Math.round(tot * 0.05), r = M.run("sample", j.t, { y: j.a.y, limit, level: j.a.level }); return { title: r.title, lead: r.lead, sure: `${r.sure}. ${r.test}.${j.a.limit ? "" : ` The largest error you can accept was set at 5% of the total, ${T.fmt(limit)}. Say another figure to change it.`}`, care: r.care, table: r.table, rows: r.rows, check: true }; },
  trial(E, j) {
    const { T } = E, A = accounts(E, j.t), off = A.dr - A.cr, ok = Math.abs(off) < 0.005, hint = ok ? "" : Math.abs(Math.round(off * 100)) % 9 === 0 ? " The difference divides by 9, so two digits may have changed places in one entry." : A.lines.some((x) => Math.abs(Math.abs(x.net) - Math.abs(off / 2)) < 0.005) ? ` Half of the difference is ${T.fmt(Math.abs(off / 2))}, the same as one of the balances, so it may sit on the wrong side.` : A.lines.some((x) => Math.abs(Math.abs(x.net) - Math.abs(off)) < 0.005) ? ` The difference is the same as one of the balances, so an entry may have only one side.` : "";
    const pick = (k) => A.lines.filter((x) => x.kind === k).map((x) => [x.name, k === "income" || k === "equity" || k === "liability" ? -x.net : x.net]), line = (n, v) => [`**${n}**`, v];
    const PL = [...pick("income"), line("Total income", A.income), ...pick("expense"), line("Total expenses", A.expense), line(A.profit >= 0 ? "Profit for the period" : "Loss for the period", A.profit)], FP = [...pick("asset"), line("Total assets", A.assets), ...pick("liability"), line("Total liabilities", A.liabilities), ...pick("equity"), ["Profit for the period", A.profit], line("Total equity", A.equity + A.profit), line("Liabilities and equity", A.liabilities + A.equity + A.profit)];
    return { title: ok ? "The trial balance agrees" : `The trial balance is out by ${T.fmt(Math.abs(off))}`, lead: `Debits are ${T.fmt(A.dr)} and credits are ${T.fmt(A.cr)}.${hint} Income is ${T.fmt(A.income)}, expenses are ${T.fmt(A.expense)}, and the ${A.profit >= 0 ? "profit" : "loss"} is ${T.fmt(Math.abs(A.profit))}.`, sure: "Each account was placed by its name.", care: A.unsure.length ? `Check where these were placed: ${A.unsure.slice(0, 8).join(", ")}.` : "Check that each account sits in the right place before you use the statements.", check: !ok,
      figures: [["Income", T.fmt(A.income)], ["Expenses", T.fmt(A.expense)], [A.profit >= 0 ? "Profit" : "Loss", T.fmt(Math.abs(A.profit))]], parts: [["Income statement", ["Account", "Amount"], PL, "", "statement"], ["Statement of financial position", ["Account", "Amount"], FP, "", "statement"]] };
  },
};
const PLACE = [["expense", /cost of (?:sales|goods)|purchases?|expenses?|salar|wages|\brent\b(?!.*(?:receiv|income))|electric|power|fuel|diesel|transport|travel|repairs?|maintenance|depreciation|insurance|advert|market|audit fee|professional fee|legal fee|bank charges?|interest (?:paid|expense|on loan)|stationer|printing|telephone|internet|bad debts?|carriage|discount allowed|donation|training|security|cleaning|subscription|utilities|pension cost|tax expense|entertain|impairment|amorti[sz]ation charge/i], ["asset", /accumulated depreciation|provision for (?:depreciation|doubtful|bad)|allowance for/i, -1], ["liability", /payables?|creditors?|loan|overdraft|accru|deferred|vat|withholding|\bpaye\b|tax (?:payable|liabilit)|pension payable|deposits? from|customer deposits?|liabilit|borrow|debenture|lease liabil/i], ["equity", /capital|equity|retained|reserves?|drawings?|dividend|shares?|accumulated fund|general fund/i], ["income", /sales|revenue|turnover|income|fees? (?:earned|received)|commission (?:received|earned)|interest received|discount received|gain|grants?|donations? received|rent received/i], ["asset", /cash|bank|receivables?|debtors?|stock|inventor|prepay|prepaid|equipment|furniture|fittings|vehicles?|motor|building|land|machin|plant|computer|property|goodwill|invest|asset|petty|advance|deposit/i]];
/** A trial balance → each account in its place, and the totals of the two statements. */
export function accounts(E, t) {
  const { T } = E, n = named(t, /account|ledger|particular|description|name|head|detail/i, "text") || colsOf(t, "text")[0], dr = T.col(t, colsOf(t, "number").find((c) => DR.test(c))), cr = T.col(t, colsOf(t, "number").find((c) => CR.test(c))), N = T.col(t, n), lines = [], unsure = []; let D = 0, C = 0;
  for (const r of t.rows) { const name = String(r[N] || "").trim(), a = moneyOf(r[dr]), b = moneyOf(r[cr]); if (!name || (!a && !b) || /^(grand |sub ?)?totals?\b/i.test(name)) continue; D += a; C += b; const net = a - b, hit = PLACE.find(([, re]) => re.test(name)); let kind = hit?.[0]; if (!kind) { kind = net > 0 ? "expense" : "income"; unsure.push(name); } if (/rent received|interest received|discount received|commission received|fees received/i.test(name)) kind = "income"; lines.push({ name, net, kind }); }
  if (!lines.length) throw new Error("No account balance was found in this table.");
  const sum = (k) => lines.filter((x) => x.kind === k).reduce((s, x) => s + x.net, 0), income = -sum("income"), expense = sum("expense"); return { lines, unsure, dr: D, cr: C, income, expense, profit: income - expense, assets: sum("asset"), liabilities: -sum("liability"), equity: -sum("equity") };
}

/** Does every job of the plan. A job that this table cannot carry is named in `left`, with the reason. */
export function work(E, P) {
  const items = [], left = [];
  for (const j of P.jobs) { try { items.push({ kind: j.kind, m: j.m, ...DO[j.kind](E, j) }); } catch (e) { if (!j.quiet && P.jobs.length < 12) left.push(e.message.replace(/\.?$/, ".")); } }
  return { items, left: [...new Set(left)], table: P.t, guess: P.guess, asked: P.asked, title: titleOf(P, items) };
}
const titleOf = (P, items) => { const k = items.find((x) => x.kind !== "findings" && x.kind !== "chart")?.kind, n = String(P.t.name || "Your table").replace(/\.[a-z]{3,4}$/i, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim(); return { reconcile: `Bank reconciliation`, trial: `${n}: accounts`, statement: `${n}: statement review`, ageing: `${n}: ageing`, clean: `${n}: cleaned` }[k] || `${n}: analysis`; };

/* ---------- in words, for the chat ---------- */
const cell = (v) => (typeof v === "number" ? v.toLocaleString("en-NG", Number.isInteger(v) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : String(v ?? "").replace(/\|/g, "/").replace(/\s+/g, " "));
export const mdTable = (cols, rows, max = 12) => `| ${cols.map(cell).join(" | ")} |\n| ${cols.map((_, i) => (rows.length && rows.every((r) => typeof r[i] === "number" || r[i] === "" || r[i] == null) ? "---:" : "---")).join(" | ")} |\n${rows.slice(0, max).map((r) => `| ${cols.map((_, i) => cell(r[i])).join(" | ")} |`).join("\n")}${rows.length > max ? `\n\n${(rows.length - max).toLocaleString("en-NG")} more in the Excel file.` : ""}`;
/** svg(item) → the drawing of an item's chart, or "". */
export function toMarkdown(W, svg = () => "") {
  const out = [];
  if (W.guess && W.asked && W.items.length) { const t = W.table, one = (y) => t.cols.find((c) => c.type === y)?.name, m = one("number"), c = one("text"), d = one("date"); out.push(`I couldn't tell which figure you want, so here is a first look at the table. You can ask, for example: ${[m && c && `"total ${m} by ${c}"`, m && c && `"top 5 ${c} by ${m}"`, m && d && `"${m} in March ${String(t.rows.find((r) => r[t.cols.findIndex((x) => x.name === d)])?.[t.cols.findIndex((x) => x.name === d)] || "2026").slice(0, 4)}"`].filter(Boolean).join(", ")}.`); }
  for (const it of W.items) {
    const pic = it.chart ? svg(it) : "", b = [`### ${it.title}`, it.lead];
    if (it.points?.length) b.push(`${it.pointsTitle ? `**${it.pointsTitle}**\n\n` : ""}${it.points.map((x) => `- ${x}`).join("\n")}`);
    if (pic) b.push("```svg\n" + pic + "\n```");
    if (it.table?.rows.length && (!pic || it.kind === "model")) b.push(mdTable(it.table.cols, it.table.rows, pic ? 6 : 10));
    for (const [name, cols, rows, only, how] of it.parts || []) if (only !== "file") b.push(`**${name}**`, mdTable(cols, rows, how === "statement" ? 60 : 10));
    if (it.quality?.length) b.push(`**Before you rely on it**\n\n${it.quality.map((x) => `- ${x}`).join("\n")}`);
    const small = [it.sure, it.care].filter(Boolean).join(" "); if (small) b.push(`*${small.replace(/[*_]/g, " ")}*`);
    out.push(b.filter(Boolean).join("\n\n"));
  }
  const notes = [...(W.table?.notes || []), ...W.left]; if (notes.length) out.push(`*${notes.join(" ").replace(/[*_]/g, " ")}*`);
  return out.join("\n\n");
}
/** The same results as slides: { title, text, layout, main, figs } for the engine's PowerPoint writer, with charts that can be edited. */
export function toSlides(W, { by = "", date = "" } = {}) {
  const plain = (s) => String(s || "").replace(/\*\*|_/g, ""), short = (s, n = 3) => plain(s).split(/(?<=[.!?])\s+/).slice(0, n).join("\n"), slides = [{ cover: true, title: W.title, text: [by, date].filter(Boolean).join("\n") }];
  for (const it of W.items) {
    if (it.kind === "findings") { if (it.figures?.length > 1) slides.push({ title: "The figures at a glance", layout: "figures", figs: it.figures.slice(0, 4).map(([k, v]) => ({ k, v, label: k, value: v })), text: "" }); slides.push({ title: it.points.length ? it.title : "The table at a glance", layout: "words", text: (it.points.length ? it.points.slice(0, 5) : [it.lead]).map((x) => plain(x)).join("\n") }); continue; }
    const c = it.chart, ed = c && (c.series ? { kind: c.kind === "forecast" ? "line" : c.kind === "group" ? "col" : c.kind, keys: c.keys, series: c.kind === "forecast" ? [{ name: c.series[0].name, values: [...c.series[0].values, ...c.points.map(() => null)] }, { name: "Likely", values: [...c.series[0].values.map((v, i, a) => (i === a.length - 1 ? v : null)), ...c.points.map((p) => Math.round(p.value))] }] : c.series } : c.kind === "bars" ? { kind: "bar", keys: c.items.map((x) => x.k), series: [{ name: "Share of the effect", values: c.items.map((x) => x.v) }], format: "0%" } : c.kind === "pairs" ? { kind: "col", keys: c.items.map((x) => x.k), series: [{ name: c.names?.[0] || "In your data", values: c.items.map((x) => x.a) }, { name: c.names?.[1] || "Expected", values: c.items.map((x) => x.b) }], format: "0%" } : c.kind === "range" ? { kind: "bar", keys: c.items.map((x) => x.k), series: [{ name: "Average", values: c.items.map((x) => x.m) }] } : null);
    const tb = it.table?.rows.length ? it.table : it.parts?.[0] ? { cols: it.parts[0][1], rows: it.parts[0][2] } : null, fit = tb && { cols: tb.cols.slice(0, 5), rows: tb.rows.slice(0, 11).map((r) => r.slice(0, 5).map((v) => cell(v).replace(/\*\*/g, "").slice(0, 46))), num: tb.cols.slice(0, 5).map((_, i) => tb.rows.every((r) => typeof r[i] === "number" || r[i] === "")) };
    if (ed) slides.push({ title: it.title, text: short(it.lead), main: { chart: ed }, notes: plain([it.sure, it.care].filter(Boolean).join(" ")) });
    else if (fit) slides.push({ title: it.title, text: "", layout: "full", main: { table: fit }, notes: plain(it.lead) }); else slides.push({ title: it.title, layout: "words", text: short(it.lead, 5) });
  }
  const care = [...new Set(W.items.map((x) => x.care).filter(Boolean))].slice(0, 5); if (care.length) slides.push({ title: "Before you decide", layout: "words", text: care.map(plain).join("\n") });
  return slides;
}
/** The workbook: the results on their own sheets, the rows that need a look, and the table itself. */
export function toSheets(E, W) {
  const { T } = E, S = [], typed = (name, cols, rows) => ({ name, cols: cols.map((c, i) => ({ name: String(c), type: rows.length && rows.every((r) => typeof r[i] === "number" || r[i] === "" || r[i] == null) ? "number" : "text" })), rows: rows.map((r) => cols.map((_, i) => (r[i] === "" || r[i] == null ? null : typeof r[i] === "string" ? r[i].replace(/\*\*/g, "") : r[i]))) });
  S.push(typed("Summary", ["Finding", "In words"], W.items.flatMap((it) => [[it.title, it.lead], ...(it.points || []).map((p) => { const m = /^\*\*(.+?)\.?\*\*\s*(.*)$/.exec(p); return m ? [m[1], m[2]] : ["", p]; })])));
  for (const it of W.items) { if (it.table?.rows.length) S.push(typed(it.title.replace(/[^\w ]+/g, " "), it.table.cols, it.table.rows)); for (const [n, cols, rows] of it.parts || []) S.push(typed(n, cols, rows)); if (it.cleaned) S.push({ ...it.cleaned, name: "Clean table" }); else if (it.rows?.length && it.kind === "model") S.push({ name: "Rows to look at", cols: W.table.cols, rows: it.rows.map((i) => W.table.rows[i]) }); }
  if (!W.items.some((x) => x.cleaned) && W.table) S.push({ name: "Your table", cols: W.table.cols, rows: W.table.rows.slice(0, 20000) });
  return T.toXLSX(S.slice(0, 20));
}
