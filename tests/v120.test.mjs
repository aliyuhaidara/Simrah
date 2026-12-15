// v1.2: the administrator's command centre — numbers, health, attention list and the app-wide switches.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0);
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v120-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");

let server, base;
before(async () => {
  openDatabase();
  server = createServer(handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); mock.server.close(); rmSync(dataDir, { recursive: true, force: true }); });

function client() {
  let cookie = "";
  return { call: async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
    return { status: res.status, data: res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text() };
  } };
}
async function user(admin = false) {
  const c = client();
  db.run("DELETE FROM auth_attempts");
  const email = `u${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`;
  const r = await c.call("POST", "/api/auth/signup", { email, name: "Aisha Bello", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  if (admin) db.run("UPDATE users SET role='admin' WHERE email=?", email);
  return c;
}

test("only administrators can open the command centre", async () => {
  const learner = await user();
  assert.equal((await learner.call("GET", "/api/admin/ops")).status, 403);
  assert.equal((await learner.call("PUT", "/api/admin/ops/controls", { aiPaused: true })).status, 403);
  assert.equal((await client().call("GET", "/api/admin/ops")).status, 401);
});

test("the command centre reports numbers, trends, health, attention and activity", async () => {
  const a = await user(true);
  await user();
  const r = await a.call("GET", "/api/admin/ops");
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const d = r.data;
  assert.ok(d.numbers.learners >= 1 && d.numbers.admins >= 1);
  assert.ok(d.numbers.signups7 >= 2);
  assert.equal(d.trends.signups.length, 14);
  assert.equal(d.trends.signups.at(-1).value >= 2, true);
  assert.ok(d.health.uptimeSec >= 0 && d.health.memory.rss > 0 && d.health.services.ai);
  assert.ok(Array.isArray(d.attention) && Array.isArray(d.feed) && Array.isArray(d.audit));
  assert.ok(d.feed.some((f) => f.kind === "signup"));
  assert.equal(d.controls.maintenance.on, false);
  const mine = await a.call("GET", "/api/admin/ops");
  assert.ok(mine.data.numbers.onlineNow >= 1, "people using the app now are counted");
});

test("maintenance mode shows learners a back-soon answer, but not administrators, and sign-in still works", async () => {
  const a = await user(true);
  const learner = await user();
  const on = await a.call("PUT", "/api/admin/ops/controls", { maintenance: { on: true, message: "Back at 9pm." } });
  assert.equal(on.data.controls.maintenance.on, true);
  const blocked = await learner.call("GET", "/api/packs");
  assert.equal(blocked.status, 503);
  assert.equal(blocked.data.maintenance, true);
  assert.match(blocked.data.error, /9pm/);
  const cfg = await learner.call("GET", "/api/config");
  assert.equal(cfg.status, 200);
  assert.deepEqual(cfg.data.maintenance, { on: true, message: "Back at 9pm." });
  assert.equal((await a.call("GET", "/api/packs")).status, 200, "administrators carry on");
  assert.ok((await a.call("GET", "/api/admin/ops")).data.attention.some((x) => /Maintenance/.test(x.title)));
  await a.call("PUT", "/api/admin/ops/controls", { maintenance: { on: false } });
  assert.equal((await learner.call("GET", "/api/packs")).status, 200);
});

test("pausing the AI turns it off for everyone and resuming brings it back", async () => {
  const a = await user(true);
  const { aiEnabled } = await import("../src/config.js");
  assert.equal(aiEnabled(), true);
  const r = await a.call("PUT", "/api/admin/ops/controls", { aiPaused: true });
  assert.equal(r.data.controls.aiPaused, true);
  assert.equal(aiEnabled(), false);
  assert.equal((await a.call("GET", "/api/config")).data.ai.enabled, false);
  await a.call("PUT", "/api/admin/ops/controls", { aiPaused: false });
  assert.equal(aiEnabled(), true);
});

test("pausing sign-ups closes registration and resuming puts the old mode back", async () => {
  const a = await user(true);
  const { saveSignupMode, signupMode } = await import("../src/control.js");
  saveSignupMode("open");
  const r = await a.call("PUT", "/api/admin/ops/controls", { signupsPaused: true });
  assert.equal(r.data.controls.signupsPaused, true);
  assert.equal(signupMode(), "closed");
  const nope = await client().call("POST", "/api/auth/signup", { email: "late@example.com", name: "Late Comer", password: "studyhard123", confirm: "studyhard123" });
  assert.notEqual(nope.status, 200);
  await a.call("PUT", "/api/admin/ops/controls", { signupsPaused: false });
  assert.equal(signupMode(), "open");
  saveSignupMode("invite");
});

test("signing everyone out ends their sessions but not the administrator's, and refresh stamps a time", async () => {
  const a = await user(true);
  const learner = await user();
  assert.equal((await learner.call("GET", "/api/me")).status, 200);
  const r = await a.call("POST", "/api/admin/ops/signout-all");
  assert.ok(r.data.ended >= 1);
  assert.equal((await learner.call("GET", "/api/me")).status, 401);
  assert.equal((await a.call("GET", "/api/me")).status, 200);
  const before = (await a.call("GET", "/api/config")).data.refreshAt;
  assert.equal(before ?? null, null);
  const f = await a.call("POST", "/api/admin/ops/refresh");
  assert.ok(f.data.at);
  assert.equal((await a.call("GET", "/api/config")).data.refreshAt, f.data.at);
  const log = (await a.call("GET", "/api/admin/ops")).data.audit.map((x) => x.action);
  assert.ok(log.includes("signout-all") && log.includes("force-refresh"));
});

test("things that need attention show up", async () => {
  const a = await user(true);
  const l = await user();
  db.run("INSERT INTO ai_usage (provider, model, purpose, ok, error, created_at) VALUES ('gemini','m','topic',0,'boom',?)", new Date().toISOString());
  for (let i = 0; i < 6; i++) db.run("INSERT INTO ai_usage (provider, model, purpose, ok, error, created_at) VALUES ('gemini','m','topic',0,'boom',?)", new Date().toISOString());
  const d = (await a.call("GET", "/api/admin/ops")).data;
  assert.ok(d.attention.some((x) => x.level === "crit" && /failing/.test(x.title)), JSON.stringify(d.attention));
  assert.equal(d.attention[0].level, "crit", "most serious first");
  assert.ok(d.feed.some((f) => f.kind === "failure"));
  void l;
});

test("AI spending is shown and capped in naira, using an editable exchange rate", async () => {
  const a = await user(true);
  const { priceOf } = await import("../src/cost.js");
  assert.deepEqual(priceOf("muse-spark-1.3-contributor"), [0.1, 0.2]);
  db.run("INSERT INTO ai_usage (provider, model, purpose, input_tokens, output_tokens, ok, created_at) VALUES ('meta','muse-spark-1.3-contributor','topic',1000000,1000000,1,?)", new Date().toISOString());
  let r = await a.call("PUT", "/api/admin/budget", { rate: 1330, monthlyNgn: 0 });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.rate, 1330);
  const base = r.data.ngn;
  assert.ok(base >= 399 - 1, "a million tokens each way on Muse Contributor is $0.30, about ₦399");
  r = await a.call("PUT", "/api/admin/budget", { rate: 1500 });
  assert.ok(Math.abs(r.data.ngn - base * 1500 / 1330) < 1, "the rate changes the naira figure");
  assert.equal((await a.call("PUT", "/api/admin/budget", { rate: 5 })).status, 400);
  process.env.AI_PRICE_INPUT = "0.1"; process.env.AI_PRICE_OUTPUT = "0.2"; // the model in this test has no listed price; a cap needs one
  r = await a.call("PUT", "/api/admin/budget", { monthlyNgn: 100 });
  assert.equal(r.data.budget, 100);
  assert.equal(r.data.over, true);
  assert.ok((await a.call("GET", "/api/admin/ops")).data.attention.some((x) => /₦/.test(x.detail)));
  await a.call("PUT", "/api/admin/budget", { monthlyNgn: 0, rate: 1330 });
  db.run("DELETE FROM ai_usage WHERE provider='meta'");
  delete process.env.AI_PRICE_INPUT; delete process.env.AI_PRICE_OUTPUT;
});

test("earlier spending from another provider is settled, not deleted, while the current provider's is kept", async () => {
  const a = await user(true);
  const t = new Date().toISOString();
  db.run("INSERT INTO ai_usage (provider, model, purpose, input_tokens, output_tokens, ok, created_at) VALUES ('openai','old','topic',10,10,1,?)", t);
  db.run("INSERT INTO ai_usage (provider, model, purpose, input_tokens, output_tokens, ok, created_at) VALUES ('gemini','test-model','topic',10,10,1,?)", t);
  const before = (await a.call("GET", "/api/admin/overview")).data.spend;
  assert.equal(before.provider, "gemini");
  assert.ok(before.other >= 1);
  const learner = await user();
  assert.equal((await learner.call("POST", "/api/admin/ai-usage/clear-others", {})).status, 403);
  const r = await a.call("POST", "/api/admin/ai-usage/clear-others", {});
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.other, 0, "nothing from another provider is still counted as owed");
  assert.ok(db.get("SELECT COUNT(*) AS n FROM ai_usage WHERE provider='openai'").n >= 1, "the other provider's records are kept, not deleted");
  assert.ok(db.get("SELECT COUNT(*) AS n FROM ai_usage WHERE provider='gemini'").n >= 1, "the current provider's records stay");
});

test("the test email says what is missing when email isn't set up", async () => {
  const a = await user(true);
  const r = await a.call("POST", "/api/admin/ops/test-email", {});
  assert.equal(r.status, 400);
  assert.match(r.data.error, /SMTP_HOST/);
  const d = (await a.call("GET", "/api/admin/ops")).data.health.services.email;
  assert.equal(d.on, false);
  assert.ok(d.missing.some((x) => /SMTP_HOST/.test(x)));
  assert.equal((await (await user()).call("POST", "/api/admin/ops/test-email", {})).status, 403);
});

test("one broken figure doesn't stop the command centre from opening", async () => {
  const a = await user(true);
  db.exec ? db.exec("ALTER TABLE solves RENAME TO solves_gone") : db.run("ALTER TABLE solves RENAME TO solves_gone");
  const r = await a.call("GET", "/api/admin/ops");
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.ok(r.data.problems.length >= 1 && /solves/.test(r.data.problems.join(" ")));
  assert.equal(r.data.trends.solves.length, 14);
  assert.ok(r.data.numbers.learners >= 1);
});
