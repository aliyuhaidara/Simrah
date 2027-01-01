// 3.15 Phase 9: consolidated analytics (estimated vs confirmed cost, organization/provider/model/feature),
// chargeable idempotency, performance reporting and local measurements.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0, {});
const dataDir = mkdtempSync(join(tmpdir(), "simrah-v3150-analytics-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });

const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, closeDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { analyticsReport, featureOf } = await import("../src/analytics.js");
const { markPaid } = await import("../src/cost.js");
const { percentile, summariseLatencies, performanceReport } = await import("../src/performance.js");
const { clearIdempotent, getIdempotent, idempotencyKey, putIdempotent } = await import("../src/engine/idempotency.js");
const service = await import("../src/projects.js");
const { noteRoutes } = await import("../src/work/routelog.js");

let server, base;
before(async () => {
  openDatabase();
  server = createServer(handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise((r) => server.close(r));
  mock.server.close();
  closeDatabase();
  try { rmSync(dataDir, { recursive: true, force: true }); } catch { /* sqlite file lock on Windows */ }
});

const person = async () => {
  let cookie = "";
  const call = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
    const setc = res.headers.get("set-cookie"); if (setc) cookie = setc.split(";")[0];
    const type = res.headers.get("content-type") || "";
    return { status: res.status, data: type.includes("application/json") ? await res.json() : await res.text() };
  };
  db.run("DELETE FROM auth_attempts");
  const email = `an${Date.now()}${Math.random().toString(16).slice(2, 8)}@example.com`;
  const r = await call("POST", "/api/auth/signup", { email, name: "Analytics Person", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const id = db.get("SELECT id FROM users WHERE email=?", email).id;
  return { call, id, email };
};
const lines = (text) => String(text || "").trim().split("\n").map((l) => JSON.parse(l));

test("analytics aggregates AI usage by provider/model/feature/organization and separates estimated vs confirmed cost", () => {
  assert.equal(featureOf("chat"), "Chat");
  assert.equal(featureOf("chat-work-task"), "Work");
  assert.equal(featureOf("chat-coding-agent-work"), "Coding Agent");
  assert.equal(featureOf("research-review"), "Research");
  const nowIso = new Date().toISOString(), uid1 = "u_an_1", uid2 = "u_an_2";
  // Organization + member
  db.run("INSERT INTO training_programs (id,code,name,organization_type,organization,certificate_title,certificate_issuer,certificate_body,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)", "tp_an", "org-an", "Org An", "school", "Org An", "Cert", "Org An", "Body", "admin", nowIso, nowIso);
  db.run("INSERT INTO training_program_enrollments (program_id,user_id,joined_at) VALUES (?,?,?)", "tp_an", uid1, nowIso);
  // AI usage rows with frozen costs: chat, work, coding and research; one failed provider call.
  const add = (userId, provider, model, purpose, ok, input, output, usd, ms, firstMs) => db.run(
    "INSERT INTO ai_usage (user_id,provider,model,purpose,input_tokens,cached_input_tokens,output_tokens,search_requests,image_count,ok,error,created_at,duration_ms,first_ms,cost_token_usd,cost_ground_usd,cost_image_usd) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    userId, provider, model, purpose, input, 0, output, 0, 0, ok, ok ? null : "provider overloaded", nowIso, ms, firstMs, usd, 0, 0,
  );
  add(uid1, "openai", "gpt-x", "chat", 1, 1000, 500, 0.01, 1200, 300);
  add(uid1, "openai", "gpt-x", "chat-work-task", 1, 500, 200, 0.005, 900, 250);
  add(uid1, "anthropic", "claude-x", "chat-coding-agent-work", 0, 100, 0, 0.001, 100, null);
  add(uid2, "anthropic", "claude-x", "research-review", 1, 800, 400, 0.007, 2000, null);
  db.run("INSERT INTO usage_wallets (user_id,balance_kobo,updated_at) VALUES (?,?,?)", uid1, 1000, nowIso);
  db.run("INSERT INTO usage_wallet_holds (id,user_id,amount_kobo,created_at) VALUES (?,?,?,?)", "wh_an", uid1, 200, nowIso);
  db.run("INSERT INTO chat_daily (day,user_id,asks,blocked) VALUES (?,?,?,?) ON CONFLICT(day,user_id) DO UPDATE SET blocked=excluded.blocked", nowIso.slice(0, 10), uid1, 0, 2);
  db.run("INSERT INTO work_daily (day,user_id,runs,tasks,tool,plugin,free,ai,ai_calls,saved) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(day,user_id) DO UPDATE SET tasks=excluded.tasks", nowIso.slice(0, 10), uid1, 1, 2, 1, 0, 0, 1, 1, 0);
  noteRoutes(uid1, [{ id: "t1", via: "tool", status: "done", ms: 10 }, { id: "t2", via: "ai", status: "error", ms: 50 }]);
  // Projects, PHP file, failed upload, denied access.
  const alice = { id: uid1 }, bob = { id: uid2 };
  const p = service.createProject(alice, { name: "Analytics project" });
  service.commitChanges(alice, p.id, [{ type: "write", path: "index.php", data: "<?php echo 'SECRET_MARKER_CONTENT';" }], { label: "seed", action: "import" });
  service.noteProjectFailure(alice, null, "project.import.failed", new Error("bad archive"));
  assert.throws(() => service.getProject(bob, p.id), /Project not found/);
  markPaid({ amountNgn: 1234.5, provider: "openai", reference: "INV-AN", by: "admin" });

  const r = analyticsReport();
  assert.equal(r.ai.calls, 4); assert.equal(r.ai.failed, 1);
  assert.ok(Math.abs(r.costs.estimated.usd - 0.023) < 1e-6, JSON.stringify(r.costs.estimated));
  assert.ok(r.costs.estimated.ngn > 0);
  assert.equal(r.costs.confirmed.payments, 1); assert.equal(r.costs.confirmed.paidNgn, 1234.5);
  assert.notEqual(r.costs.estimated.basis, r.costs.confirmed.basis);
  const feature = (name) => r.ai.byFeature.find((f) => f.feature === name);
  assert.ok(feature("Chat").calls === 1 && feature("Work").calls === 1 && feature("Coding Agent").calls === 1 && feature("Research").calls === 1);
  assert.ok(r.ai.byProvider.some((x) => x.provider === "openai" && x.calls === 2));
  assert.ok(r.ai.byModel.some((x) => /claude-x/.test(x.model)));
  assert.ok(r.ai.byOrganization.some((o) => o.name === "Org An" && o.calls === 3 && o.users === 1));
  assert.ok(r.ai.byOrganization.some((o) => o.name === "Unassigned" && o.calls === 1));
  assert.ok(r.ai.providerErrors.some((e) => /claude-x/.test(e.model) && e.failed === 1));
  assert.ok(r.projects.total >= 1 && r.projects.owners >= 1 && r.php.projectsWithPhp >= 1);
  assert.ok(r.projects.uploadFailures >= 1);
  assert.ok(r.observability.security.deniedProjectAccess >= 1);
  assert.equal(r.observability.security.blockedChatMessages, 2);
  assert.equal(r.observability.credits.wallets, 1); assert.equal(r.observability.credits.balanceNgn, 10); assert.equal(r.observability.credits.heldNgn, 2);
  assert.ok(r.work.tasks >= 2 && r.work.routes.total >= 2 && r.work.routes.failed >= 1);
  assert.ok(r.php.aiCalls >= 1);
  assert.ok(!JSON.stringify(r).includes("SECRET_MARKER_CONTENT"), "analytics never includes project file contents");
});

test("performance reporting computes first-token and provider latency percentiles from the ledger separately", () => {
  assert.equal(percentile([], 0.5), null);
  assert.equal(percentile([100, 200, 300, 400, 1000], 0.5), 300);
  assert.equal(percentile([100, 200, 300, 400, 1000], 0.95), 1000);
  assert.deepEqual(summariseLatencies([]), { samples: 0, p50: null, p95: null, avg: null, max: null });
  const nowIso = new Date().toISOString();
  for (const ms of [100, 200, 300, 400, 1000]) {
    db.run("INSERT INTO ai_usage (user_id,provider,model,purpose,input_tokens,output_tokens,ok,created_at,duration_ms,first_ms,cost_token_usd,cost_ground_usd,cost_image_usd) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
      "u_perf_report", "openai", "gpt-x", "chat", 10, 10, 1, nowIso, ms * 6, ms, 0.001, 0, 0);
  }
  const r = performanceReport({ days: 1 });
  assert.ok(r.chat.firstToken.samples >= 5);
  assert.equal(r.chat.firstToken.p50, 300); assert.equal(r.chat.firstToken.p95, 1000);
  assert.equal(r.chat.withinTarget.p50, true); assert.equal(r.chat.withinTarget.p95, true);
  assert.equal(r.chat.targets.firstTokenP50Ms, 2000); assert.equal(r.chat.targets.firstTokenP95Ms, 5000);
  assert.ok(r.providerLatency.samples >= 5);
  assert.match(r.providerLatency.note, /duration_ms/); assert.match(r.chat.note, /first_ms/);
  assert.equal(performanceReport({ days: 9999 }).range.days, 365, "days are clamped to a bounded range");
});

test("idempotency store: scoped hashed keys, replay lookup, TTL and clear", () => {
  const a = idempotencyKey("request-1", "chat"), b = idempotencyKey("request-1", "work"), c = idempotencyKey("request-1", "chat");
  assert.equal(a, c); assert.notEqual(a, b); assert.match(a, /^chat:[a-f0-9]{64}$/);
  assert.equal(idempotencyKey("", "chat"), ""); assert.equal(idempotencyKey("x".repeat(300), "chat"), "");
  assert.equal(getIdempotent("u_idem", a), null);
  putIdempotent("u_idem", a, { final: { reply: "stored" } });
  assert.deepEqual(getIdempotent("u_idem", a), { final: { reply: "stored" } });
  assert.equal(getIdempotent("u_other", a), null, "keys are per user");
  assert.equal(getIdempotent("u_idem", a, { ttlMs: 0 }), null, "stale entries expire");
  clearIdempotent("u_idem", a); assert.equal(getIdempotent("u_idem", a), null);
});

test("chargeable HTTP routes replay idempotent requests without calling the provider or charging again", async () => {
  const alice = await person(), bob = await person();
  const usage = (uid) => db.get("SELECT COUNT(*) AS n FROM ai_usage WHERE user_id=?", uid).n;
  // Plain chat
  const key1 = "chat-idem-" + Date.now();
  let before = usage(alice.id);
  let r = await alice.call("POST", "/api/chat", { messages: [{ role: "user", content: "Write a short reflection about the night sky please." }], fresh: true, idempotencyKey: key1 });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const reply1 = r.data.reply; assert.ok(reply1);
  const afterFirst = usage(alice.id);
  assert.ok(afterFirst > before, "first request called the provider and logged usage");
  r = await alice.call("POST", "/api/chat", { messages: [{ role: "user", content: "Write a short reflection about the night sky please." }], fresh: true, idempotencyKey: key1 });
  assert.equal(r.status, 200); assert.equal(r.data.reply, reply1);
  assert.equal(usage(alice.id), afterFirst, "replayed request wrote no new usage row");
  // Per-user scoping: another user with the same key still calls the provider.
  before = usage(bob.id);
  r = await bob.call("POST", "/api/chat", { messages: [{ role: "user", content: "Write a short reflection about the night sky please." }], fresh: true, idempotencyKey: key1 });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.ok(usage(bob.id) > before, "idempotency keys are per user");
  // Streaming chat
  const key2 = "stream-idem-" + Date.now();
  before = usage(alice.id);
  let s1 = await alice.call("POST", "/api/chat/stream", { messages: [{ role: "user", content: "Tell me something interesting about astronomy." }], fresh: true, idempotencyKey: key2 });
  assert.equal(s1.status, 200, typeof s1.data === "string" ? s1.data : JSON.stringify(s1.data));
  const e1 = lines(s1.data).find((e) => e.t === "end"); assert.ok(e1 && e1.reply && !e1.replayed);
  const afterStream = usage(alice.id); assert.ok(afterStream > before);
  let s2 = await alice.call("POST", "/api/chat/stream", { messages: [{ role: "user", content: "Tell me something interesting about astronomy." }], fresh: true, idempotencyKey: key2 });
  const ev2 = lines(s2.data), e2 = ev2.find((e) => e.t === "end");
  assert.equal(e2.replayed, true); assert.equal(e2.reply, e1.reply);
  assert.equal(ev2.filter((e) => e.t === "d").map((e) => e.v).join(""), e1.reply);
  assert.equal(usage(alice.id), afterStream, "replayed stream wrote no new usage row");
  // Work stream
  const key3 = "work-idem-" + Date.now();
  before = usage(alice.id);
  let w1 = await alice.call("POST", "/api/chat/work/stream", { messages: [{ role: "user", content: "Write a short poem about the river at dawn." }], idempotencyKey: key3 });
  assert.equal(w1.status, 200, typeof w1.data === "string" ? w1.data : JSON.stringify(w1.data));
  const end1 = lines(w1.data).find((e) => e.t === "end"); assert.ok(end1 && end1.reply);
  const afterWork = usage(alice.id);
  let w2 = await alice.call("POST", "/api/chat/work/stream", { messages: [{ role: "user", content: "Write a short poem about the river at dawn." }], idempotencyKey: key3 });
  const end2 = lines(w2.data).find((e) => e.t === "end");
  assert.equal(end2.replayed, true); assert.equal(end2.reply, end1.reply);
  assert.equal(usage(alice.id), afterWork, "replayed Work request wrote no new usage row and did not re-run tasks");
  // Client sends a stable per-message idempotency key and refreshes it only on an explicit retry.
  const chat = readFileSync(new URL("../public/js/views/chat.js", import.meta.url), "utf8");
  assert.match(chat, /idempotencyKey/); assert.match(chat, /reqId/);
});