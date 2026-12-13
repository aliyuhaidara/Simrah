// v2.76: Simrah Work follows the workspace rule. The business-flavoured tools (invoice, payroll, cash-flow, stock, sales and
// expense workbooks, break-even, ROI) need Business access; everything else in Work stays open.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v276-"));
Object.assign(process.env, { DATA_DIR: dataDir, PORT: "0", HOST: "127.0.0.1", AI_PROVIDER: "anthropic", AI_MODEL: "test-model", AI_API_KEY: "test-key" });
const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { saveFeatures } = await import("../src/control.js");
const { workDeny, WORK_BUSINESS } = await import("../src/envAccess.js");
const { matchBuiltin, builtinCatalogue } = await import("../src/work/builtins.js");
const { availableTools } = await import("../src/work/engine.js");

const realFetch = globalThis.fetch;
let server, base;
before(async () => { openDatabase(); saveFeatures({ work: true }); server = createServer(handle); await new Promise((r) => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}`; });
after(() => { globalThis.fetch = realFetch; server.close(); rmSync(dataDir, { recursive: true, force: true }); });

async function person(role) {
  let cookie = "";
  const call = async (method, path, body) => {
    const res = await realFetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
    const text = await res.text(); let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data };
  };
  db.run("DELETE FROM auth_attempts");
  const email = `w${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`;
  assert.equal((await call("POST", "/api/auth/signup", { email, name: "Kabir Ade", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) })).status, 200);
  db.run("UPDATE users SET profile=? WHERE email=?", JSON.stringify({ role, onboarded: true }), email);
  return Object.assign(call, { user: db.get("SELECT * FROM users WHERE email=?", email) });
}
const plan = (data) => { const l = String(data).split("\n").filter(Boolean).map((x) => JSON.parse(x)).find((e) => e.t === "plan"); return l?.tasks || []; };

test("workDeny: only people without Business access are held back; admins and traders are not", async () => {
  const student = await person("secondary"), trader = await person("self-employed");
  assert.equal(workDeny(trader.user), null);
  assert.equal(workDeny({ ...student.user, role: "admin" }), null);
  const d = workDeny(student.user);
  assert.equal(d.env, "business"); assert.ok(d.tools.has("roi") && d.tools.has("breakeven")); assert.ok(d.templates.has("invoice") && d.templates.has("payroll"));
  assert.ok(!d.templates.has("budget") && !d.templates.has("gradebook") && !d.templates.has("loan")); // school and everyday workbooks stay open
  assert.deepEqual([...d.tools].sort(), [...WORK_BUSINESS.tools].sort());
});

test("Work's planner, the tools the AI may call and the catalogue all leave the Business tools out", () => {
  const deny = { env: "business", tools: new Set(WORK_BUSINESS.tools), templates: new Set(WORK_BUSINESS.templates) };
  assert.equal(matchBuiltin("make an invoice workbook in Excel for Kano Foods")?.tool, "workbook");
  assert.equal(matchBuiltin("make an invoice workbook in Excel for Kano Foods", { deny }), null);
  assert.equal(matchBuiltin("make a class gradebook in Excel for Maths, English and Biology", { deny })?.tool, "workbook"); // everyday workbooks stay
  assert.equal(matchBuiltin("ROI invested 200000 returned 260000 over 2 years", { deny }), null);
  assert.equal(matchBuiltin("what is 15% of 2400", { deny })?.tool, "percent");
  assert.ok(!availableTools(null, deny).some((t) => t.key === "roi" || t.key === "breakeven"));
  assert.ok(availableTools(null).some((t) => t.key === "roi"));
  const cat = builtinCatalogue(deny); assert.equal(cat.find((t) => t.id === "roi").locked, "business"); assert.equal(cat.find((t) => t.id === "calc").locked, undefined);
});

test("the Work stream: a learner's invoice workbook goes to the AI step, a trader's is built by Simrah's own tool", async () => {
  const student = await person("university"), trader = await person("self-employed");
  globalThis.fetch = async () => new Response(JSON.stringify({ content: [{ type: "text", text: "Here is an invoice layout." }], usage: { input_tokens: 5, output_tokens: 5 }, stop_reason: "end_turn" }), { status: 200, headers: { "content-type": "application/json" } });
  try {
    const ask = (p, content) => p("POST", "/api/chat/work/stream", { messages: [{ role: "user", content }] });
    const a = await ask(student, "make an invoice workbook in Excel for Kano Foods"), b = await ask(trader, "make an invoice workbook in Excel for Kano Foods");
    assert.equal(a.status, 200); assert.equal(b.status, 200);
    assert.equal(plan(a.data)[0]?.via, "ai"); assert.equal(plan(b.data)[0]?.via, "tool"); assert.equal(plan(b.data)[0]?.tool, "workbook");
    const c = await ask(student, "make a savings plan workbook in Excel"); // an everyday workbook is still Simrah's own tool
    assert.equal(plan(c.data)[0]?.via, "tool");
  } finally { globalThis.fetch = realFetch; }
});

test("version 2.76.0", () => {
  assert.ok(JSON.parse(readFileSync("package.json", "utf8")).version >= "2.76.0");
});
