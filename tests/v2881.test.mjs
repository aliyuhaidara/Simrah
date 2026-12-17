// v2.88.1: choosing a live paid provider never costs a learner their history. Usage and cost stay on each person's pages.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0);
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v2881-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "gemini-3.7-flash", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { config } = await import("../src/config.js");
const { learnerSpend, spend, spendByUser, costToFreeze } = await import("../src/cost.js");
const { logAiUsage } = await import("../src/engine/ai.js");
const { userUsage } = await import("../src/usageReport.js");

let server, base;
before(async () => { openDatabase(); server = createServer(handle); await new Promise((r) => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}`; });
after(() => { server.close(); mock.server.close(); rmSync(dataDir, { recursive: true, force: true }); });

function client() {
  let cookie = "";
  return { id: null, call: async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
    return { status: res.status, data: res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text() };
  } };
}
async function user(admin = false) {
  const c = client(); db.run("DELETE FROM auth_attempts");
  const email = `u${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`;
  const r = await c.call("POST", "/api/auth/signup", { email, name: "Aisha Bello", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  if (admin) db.run("UPDATE users SET role='admin' WHERE email=?", email);
  c.id = db.get("SELECT id FROM users WHERE email=?", email).id;
  return c;
}

test("a call's cost is frozen when it is logged, so a later provider or model change cannot rewrite it", async () => {
  const l = await user();
  logAiUsage({ userId: l.id, provider: "gemini", model: "gemini-3.7-flash", purpose: "topic", input: 1_000_000, output: 1_000_000, ok: true });
  const row = db.get("SELECT cost_token_usd FROM ai_usage WHERE user_id=?", l.id);
  assert.ok(Math.abs(row.cost_token_usd - 4.5) < 1e-6, "$0.75 in + $3.75 out per million");
  const before = learnerSpend(l.id).all;
  // The admin moves to another live provider with a very different price.
  const was = { ...config.ai };
  Object.assign(config.ai, { provider: "meta", model: "muse-spark-1.3", baseUrl: "https://api.example.com/v1" });
  process.env.AI_PRICE_INPUT = "50"; process.env.AI_PRICE_OUTPUT = "50";
  try {
    const after = learnerSpend(l.id).all;
    assert.equal(after.calls, before.calls);
    assert.equal(after.usd, before.usd, "the earlier call still costs what it cost");
    assert.ok(Math.abs(after.usd - 4.5) < 1e-4);
  } finally { Object.assign(config.ai, was); delete process.env.AI_PRICE_INPUT; delete process.env.AI_PRICE_OUTPUT; }
});

test("an older call with no stored cost is still priced from its tokens as before", async () => {
  const l = await user();
  db.run("INSERT INTO ai_usage (user_id, provider, model, purpose, input_tokens, output_tokens, ok, created_at) VALUES (?,?,?,?,?,?,1,?)", l.id, "gemini", "gemini-3.7-flash", "topic", 1_000_000, 0, new Date().toISOString());
  assert.ok(Math.abs(learnerSpend(l.id).all.usd - 0.75) < 1e-4);
});

test("a model with no known price is not frozen at zero, so it can still be priced later", () => {
  const was = config.ai.model; config.ai.model = "nobody-knows-this";
  try { assert.deepEqual(costToFreeze({ model: "nobody-knows-this", input: 100, output: 100 }), [null, null, null]); } finally { config.ai.model = was; }
});

test("settling another provider's calls removes them from what is owed but keeps every learner's history", async () => {
  const admin = await user(true), l = await user();
  const at = new Date().toISOString();
  logAiUsage({ userId: l.id, provider: "openai", model: "gemini-3.5-flash", purpose: "solve", input: 200_000, output: 100_000, ok: true });
  logAiUsage({ userId: l.id, provider: "gemini", model: "gemini-3.7-flash", purpose: "topic", input: 100_000, output: 100_000, ok: true });
  const owedBefore = spendByUser().get(l.id);
  assert.equal(owedBefore.calls, 2);
  const histBefore = learnerSpend(l.id).all;

  const r = await admin.call("POST", "/api/admin/ai-usage/clear-others", {});
  assert.equal(r.status, 200, JSON.stringify(r.data));

  assert.equal(db.get("SELECT COUNT(*) AS n FROM ai_usage WHERE user_id=?", l.id).n, 2, "no call is deleted");
  const owedAfter = spendByUser().get(l.id);
  assert.equal(owedAfter.calls, 1, "only the current provider's call is still owed");
  const h = learnerSpend(l.id);
  assert.equal(h.unpaid.calls, 1);
  assert.equal(h.all.calls, 2, "all-time history keeps both");
  assert.equal(h.all.usd, histBefore.usd, "and its cost is unchanged");
  assert.equal(h.days30.calls, 2);
  assert.ok(spend().calls >= 1);
  void at;
});

test("each learner's usage report and the admin learner page show the whole history after the switch", async () => {
  const admin = await user(true), l = await user();
  logAiUsage({ userId: l.id, provider: "openai", model: "gemini-3.5-flash", purpose: "solve", input: 10_000, output: 10_000, ok: true });
  await admin.call("POST", "/api/admin/ai-usage/clear-others", {});
  logAiUsage({ userId: l.id, provider: "gemini", model: "gemini-3.7-flash", purpose: "topic", input: 10_000, output: 10_000, ok: true });
  const rep = userUsage(l.id, {});
  assert.equal(rep.totals.calls, 2);
  const page = await admin.call("GET", `/api/admin/users/${l.id}/detail`);
  assert.equal(page.status, 200, JSON.stringify(page.data).slice(0, 200));
  assert.equal(page.data.spend.all.calls, 2);
  assert.equal(page.data.spend.unpaid.calls, 1);
});

test("requests to OpenRouter name the app, so its Activity page does not say Unknown; other providers get nothing extra", () => {
  const h = config.attribution("https://openrouter.ai/api/v1");
  assert.ok(h["HTTP-Referer"] && h["X-Title"]);
  assert.equal(config.attribution("https://openrouter.ai/api/v1", "Research")["X-Title"], `${config.appName} Research`);
  assert.deepEqual(config.attribution("https://api.openai.com/v1"), {});
  assert.deepEqual(config.attribution(""), {});
  assert.deepEqual(config.attribution("https://my-own-server.example/v1"), {});
});
