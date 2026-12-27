// v2.59.1: Work builds real files (Excel, Word, PowerPoint) with templates first and the AI second, has many more built-in
// tools, and the mode switch moved into the chat header.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0, {});
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v2591-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });

const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { matchBuiltin, runBuiltin, BUILTINS } = await import("../src/work/builtins.js");
const { runWork } = await import("../src/work/engine.js");
const { matchTemplate, buildTemplate, TEMPLATES, fileKind, cleanArtifact, formulaErrors, sheetFromRows } = await import("../src/work/files.js");
const { splitTasks } = await import("../src/work/planner.js");
const { workbook } = await import("../public/js/docs/sheetcalc.js");

let server, base;
before(async () => { openDatabase(); server = createServer(handle); await new Promise((r) => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}`; });
after(() => { server.close(); mock.server.close(); rmSync(dataDir, { recursive: true, force: true }); });

const NOW = new Date("2026-12-09T10:00:00Z");
const ask = (t, ctx = {}) => { const m = matchBuiltin(t, { now: NOW, ...ctx }); return m ? { tool: m.tool, ...runBuiltin(m.tool, m.args, { now: NOW, ...ctx }) } : null; };

const PHRASES = {
  finance: "Develop a finance workbook for Haidar IT solutions in Excel", budget: "create a budget spreadsheet", invoice: "make an invoice template in excel for Ade Stores", expenses: "build an expense tracker in excel",
  sales: "make a sales record spreadsheet for Mama Put", inventory: "create a stock control sheet", loan: "create a loan schedule in excel for 500000 at 10% for 12 months", savings: "make a savings plan spreadsheet for 1,000,000 at 8% for 24 months",
  timetable: "make a timetable in excel for maths, english, physics and chemistry", gradebook: "create a gradebook spreadsheet for Class 5A", attendance: "create an attendance register in excel", payroll: "build a payroll spreadsheet for Acme Ltd",
  cashflow: "create a cash flow forecast workbook", breakeven: "make a break even calculator spreadsheet", tracker: "build a project tracker in excel",
};

test("every workbook template builds, and none of its formulas gives an error in Simrah Sheets", async () => {
  assert.deepEqual(Object.keys(PHRASES).sort(), Object.keys(TEMPLATES).sort());
  for (const [id, phrase] of Object.entries(PHRASES)) {
    const m = matchTemplate(phrase, NOW); assert.equal(m?.id, id, phrase);
    const a = buildTemplate(m.id, m.co, m.o); assert.equal(a.kind, "sheet");
    assert.ok(a.sheets.length >= 1 && a.title.length > 2, id);
    assert.deepEqual(await formulaErrors(a.sheets), [], `${id} has formula errors`);
  }
});

test("the finance workbook is named after the business and its dashboard adds up", () => {
  const m = matchTemplate(PHRASES.finance, NOW); assert.equal(m.co, "Haidar IT Solutions");
  const a = buildTemplate("finance", m.co, m.o); assert.equal(a.title, "Haidar IT Solutions Finance Workbook");
  assert.deepEqual(a.sheets.map((s) => s.name), ["Dashboard", "Income", "Expenses", "Monthly P&L", "Budget", "Settings"]);
  const [dash, inc, exp] = a.sheets;
  assert.equal(dash.cells.A1, "Haidar IT Solutions");
  Object.assign(inc.cells, { A4: 46000, F4: 100000, I4: "Unpaid", A5: 46001, F5: 50000, I5: "Paid" }); Object.assign(exp.cells, { A4: 46010, C4: "Marketing", F4: 20000 });
  const wb = workbook(a.sheets), v = (r) => wb.value(0, r);
  assert.equal(v("B4"), 150000); assert.equal(v("B5"), 20000); assert.equal(v("B6"), 130000); assert.equal(v("B8"), 11250); // revenue, expenses, profit, VAT
  assert.equal(v("B9"), 107500); assert.equal(v("B10"), 33750); // unpaid with VAT; cash = paid with VAT minus expenses
});

test("templates read the loan figures and subjects from the request, and leave other requests alone", () => {
  const loan = buildTemplate("loan", "", matchTemplate(PHRASES.loan, NOW).o), wb = workbook(loan.sheets);
  assert.equal(wb.value(0, "B6"), 43957.94); assert.equal(wb.value(0, "F20"), 0); assert.equal(wb.value(0, "A21"), "");
  const tt = matchTemplate(PHRASES.timetable, NOW); assert.deepEqual(tt.o.subjects, ["Maths", "English", "Physics", "Chemistry"]);
  const ts = buildTemplate("timetable", tt.co, tt.o).sheets[0]; assert.ok(Object.values(ts.cells).includes("Physics"));
  for (const no of ["make a presentation about rice", "write a poem about the sea", "create a word document about leadership", "what is a budget?", "explain how a spreadsheet works", "make a budget"]) assert.equal(matchTemplate(no, NOW), null, no);
  assert.equal(fileKind("make a 6 slide presentation on rice"), "deck"); assert.equal(fileKind("create an excel sheet that tracks my gym sessions"), "sheet");
  assert.equal(fileKind("write a word document about leadership"), "doc"); assert.equal(fileKind("explain inflation"), null);
});

test("the new built-in tools", () => {
  const cases = [
    ["1250 in words", "numbers", "one thousand, two hundred and fifty"], ["write 1250.50 naira in words", "numbers", "fifty kobo"], ["roman numeral for 2026", "numbers", "MMXXVI"], ["XIV roman to number", "numbers", "14"],
    ["255 in binary", "numbers", "11111111"], ["ff hex to decimal", "numbers", "255"], ["gpa for A 3, B 4, C 2, D 2", "gpa", "3.73"], ["GPA on a 4.0 scale: A 3, B 3, C 2", "gpa", "3.13"],
    ["how old is someone born 4 May 2001", "age", "25 years, 7 months, 5 days"], ["age of a person born on 2010-03-15", "age", "16 years"],
    ["convert 3pm Lagos to London", "timezone", "14:00"], ["10:30 Dubai to New York", "timezone", "01:30"], ["#0f766e", "color", "rgb(15, 118, 110)"], ["rgb(15, 118, 110) to hex", "color", "#0f766e"],
    ["lorem ipsum 2 paragraphs", "lorem", "Lorem"], ["timestamp for 2026-12-09", "timestamp", "1796774400"], ["split 45000 among 4 people with 10% tip", "splitbill", "12,375.00"],
    ["save 20000 monthly at 8% for 3 years", "savings", "810,711"], ["how much to save to reach 1,000,000 in 12 months", "savings", "83,333.33"], ["break even fixed costs 500000, price 2500, cost 1500", "breakeven", "500"],
    ["ROI invested 200000 returned 260000 over 2 years", "roi", "30%"], ["loan schedule for 500000 at 10% for 6 months", "loansched", "85,780.70"],
    ["most common words in: the quick brown fox jumps over the lazy dog because the dog was lazy and the fox was quick and clever", "textinsight", "Reading ease"],
  ];
  for (const [text, tool, has] of cases) { const r = ask(text); assert.ok(r, `matches: ${text}`); assert.equal(r.tool, tool, text); assert.ok(r.summary.includes(has) || r.md.includes(has), `${text} → ${r.summary}`); }
  assert.ok(BUILTINS.length >= 25);
  for (const bad of ["1100 in words please explain why", "gpa is important", "what time is it in Lagos", "write a poem about numbers", "tell me about colours", "save my work"]) assert.equal(ask(bad), null, bad);
  assert.throws(() => runBuiltin("numbers", { op: "roman", n: 5000 }), /1 to 3999/); assert.throws(() => ask("break even fixed costs 500000, price 1000, cost 1500"), /higher than the cost/);
});

test("file tools: text to Word, CSV or JSON to Excel", () => {
  const doc = ask("put this in a Word document: # Meeting notes\nWe agreed to launch on Monday and review sales on Friday."); assert.equal(doc.files[0].kind, "doc"); assert.equal(doc.files[0].title, "Meeting notes");
  const csv = ask("convert this CSV to Excel:\nname,qty,price\nPen,10,150\nBook,5,500"); assert.equal(csv.files[0].kind, "sheet");
  const sh = csv.files[0].sheets[0]; assert.equal(sh.cells.A1, "name"); assert.equal(sh.cells.B2, 10); assert.equal(sh.cells.C3, 500);
  const js = ask('turn this json into an excel sheet: [{"item":"Pen","qty":2},{"item":"Book","qty":3}]'); assert.equal(js.files[0].sheets[0].cells.B3, 3);
  assert.equal(ask("write a word document about leadership"), null); assert.equal(ask("create an excel sheet about my gym"), null);
});

test("sheets from the AI are made safe: odd formulas become text, names are cleaned, bad shapes are refused", () => {
  const s = sheetFromRows([["Item", "Cost"], ["Pen", "=1+1"], ["Hack", "=cmd|' /C calc'!A0"], [null, Infinity]], { name: "My/Sheet?", money: ["B"] });
  assert.equal(s.name, "My Sheet"); assert.equal(s.cells.B2, "=1+1"); assert.ok(!String(s.cells.B3).startsWith("=")); assert.equal(s.fmt.B2.f, "money");
  assert.equal(cleanArtifact("sheet", { title: "x", sheets: [{ rows: [] }] }), null); assert.equal(cleanArtifact("deck", { slides: [{ title: "only one" }] }), null); assert.equal(cleanArtifact("doc", { markdown: "short" }), null);
  assert.equal(cleanArtifact("deck", { title: "T", slides: [{ title: "A", points: ["x"] }, { title: "B", bullets: ["y"] }] }).slides[1].points[0], "y");
});

/* ---------------- the engine ---------------- */
test("a request for a workbook is built from a template with no AI at all", async () => {
  let aiCalls = 0; const ai = { text: async () => { aiCalls++; return { text: "x" }; }, json: async () => { aiCalls++; return {}; } };
  const events = [];
  const out = await runWork({ message: PHRASES.finance, deps: { ai }, emit: (e) => events.push(e) });
  assert.equal(aiCalls, 0); assert.equal(out.stats.aiCalls, 0); assert.equal(out.files.length, 1); assert.equal(out.files[0].sheets.length, 6);
  assert.match(out.reply, /Haidar IT Solutions Finance Workbook/); assert.match(out.reply, /\*\*Income\*\*: Date, Month/);
  assert.ok(events.some((e) => e.t === "task" && e.task.files?.[0]?.kind === "sheet")); assert.ok(out.stats.ms >= 0 && out.stats.files === 1);
});

test("several jobs at once: a workbook, a sum and a conversion, all without the AI", async () => {
  let aiCalls = 0; const ai = { text: async () => { aiCalls++; return { text: "x" }; }, json: async () => { aiCalls++; return {}; } };
  const out = await runWork({ message: "1. Create a budget spreadsheet\n2. what is 15% of 2400\n3. convert 5 km to miles", deps: { ai } });
  assert.equal(aiCalls, 0); assert.equal(out.stats.tool, 3); assert.equal(out.files.length, 1); assert.match(out.reply, /15% of 2,400 = 360/);
  assert.equal(splitTasks("what is 15% of 2400\nsha256 of hello\nword count: the quick brown fox", { isJob: (l) => !!matchBuiltin(l, { now: NOW }) }).length, 3);
});

test("a file with no template is described by the AI in one request; broken formulas are repaired once, then emptied", async () => {
  const good = { title: "Gym log", sheets: [{ name: "Sessions", rows: [["Date", "Minutes", "Total"], ["", 45, "=SUM(B2:B4)"], ["", 30, ""]] }] };
  const bad = { title: "Gym log", sheets: [{ name: "Sessions", rows: [["Date", "Minutes", "Total"], ["", 45, "=SUM(B2:B4)"], ["", 30, "=Nope!A1+1"]] }] };
  const seen = []; const ai = { text: async () => ({ text: "x" }), json: async (o) => { seen.push(o); return seen.length === 1 ? bad : good; } };
  const out = await runWork({ message: "Create an excel sheet that tracks my gym sessions", deps: { ai } });
  assert.equal(seen.length, 2); assert.equal(out.stats.aiCalls, 2); assert.match(seen[1].messages.at(-1).content, /formulas give errors[\s\S]*Nope/);
  assert.equal(out.files[0].sheets[0].cells.C3, undefined); assert.deepEqual(await formulaErrors(out.files[0].sheets), []);
  const stubborn = { text: async () => ({ text: "x" }), json: async () => bad };
  const out2 = await runWork({ message: "Create an excel sheet that tracks my gym sessions", deps: { ai: stubborn } });
  assert.match(out2.reply, /left 1 calculated cell empty/); assert.deepEqual(await formulaErrors(out2.files[0].sheets), []);
});

test("a presentation and a Word document are made from the AI's description", async () => {
  const ai = { text: async () => ({ text: "x" }), json: async (o) => (/slide deck/.test(o.system) ? { title: "Rice", slides: [{ title: "Rice", points: ["A staple"] }, { title: "Cooking", points: ["Wash", "Boil"], notes: "Keep the lid on." }, { title: "Serving", points: ["Hot"] }] } : { title: "Leadership", markdown: "# Leadership\n\nLeaders listen first and decide second, then explain why they decided." }) };
  const deck = await runWork({ message: "Create a 3 slide presentation about rice", deps: { ai } });
  assert.equal(deck.files[0].kind, "deck"); assert.equal(deck.files[0].slides.length, 3); assert.match(deck.reply, /1\. Rice[\s\S]*3\. Serving/);
  const doc = await runWork({ message: "Write a word document about leadership", deps: { ai } });
  assert.equal(doc.files[0].kind, "doc"); assert.equal(doc.stats.aiCalls, 1);
  await assert.rejects(runWork({ message: "Create an excel sheet that tracks my gym sessions", deps: { ai: { text: async () => ({ text: "x" }), json: async () => ({ nope: 1 }) } } }), /couldn't build that file/);
});

test("the daily AI allowance also stops file building", async () => {
  const ai = { text: async () => ({ text: "x" }), json: async () => ({ title: "T", markdown: "# T\n\nSome longer body text here for the document." }) };
  await assert.rejects(runWork({ message: "Write a word document about leadership", deps: { ai, aiLeft: () => 0 } }), /today's AI messages/);
});

/* ---------------- the route ---------------- */
async function admin() {
  let cookie = "";
  const call = async (method, path, body) => { const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }); const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0]; const type = res.headers.get("content-type") || ""; return { status: res.status, data: type.includes("application/json") ? await res.json() : await res.text() }; };
  db.run("DELETE FROM auth_attempts"); const email = `a${Date.now()}@example.com`;
  const r = await call("POST", "/api/auth/signup", { email, name: "Admin", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) }); assert.equal(r.status, 200);
  db.run("UPDATE users SET role='admin' WHERE email=?", email); return { call };
}
test("the Work endpoint streams a workbook for an administrator, with the file in the last line", async () => {
  const who = await admin(); const r = await who.call("POST", "/api/chat/work/stream", { messages: [{ role: "user", content: PHRASES.finance }] });
  assert.equal(r.status, 200); const evs = r.data.trim().split("\n").map((l) => JSON.parse(l)), end = evs.find((e) => e.t === "end");
  assert.ok(end, r.data.slice(0, 300)); assert.equal(end.work.files.length, 1); assert.equal(end.work.files[0].sheets.length, 6); assert.equal(end.work.stats.aiCalls, 0);
  assert.ok(evs.some((e) => e.t === "plan")); assert.ok(evs.some((e) => e.t === "task" && e.task.status === "done"));
});

/* ---------------- the screens ---------------- */
test("how Simrah works is in the chat header, the placeholder is plain, and files made by a job are saved to Simrah Docs", () => {
  const chat = readFileSync(new URL("../public/js/views/chat.js", import.meta.url), "utf8");
  assert.ok(!/class: "ch-modes"/.test(chat) && !/Give Simrah work to do/.test(chat) && !/ch-modehint/.test(chat));
  assert.match(chat, /openModes/); assert.match(chat, /ch-who/); assert.match(chat, /buildWorkFiles/); assert.match(chat, /m\.offices/);
  assert.match(chat, /createOfficeFile\("sheet"/);
  const cards = readFileSync(new URL("../public/js/work/cards.js", import.meta.url), "utf8"); assert.match(cards, /Worked for/); assert.match(cards, /wk-live/);
  const css = readFileSync(new URL("../public/css/work.css", import.meta.url), "utf8"); assert.match(css, /\.ch-moderow/); assert.match(css, /\.wk-fin/);
});
