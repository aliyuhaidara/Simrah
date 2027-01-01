// 3.15 Phase 7: AI provider resilience (jittered retries, circuit breaker, fallback, cancellation), routing and context budgeting.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "simrah-v3150-ai-"));
Object.assign(process.env, {
  DATA_DIR: dataDir, AI_PROVIDER: "anthropic", AI_MODEL: "main-model", AI_FAST_MODEL: "fast-model", AI_SOLVE_MODEL: "solve-model",
  AI_API_KEY: "test-key", AI_RETRY_PAUSE_MS: "0", AI_BREAKER_THRESHOLD: "2", AI_BREAKER_COOLDOWN_MS: "60000",
});
const { config } = await import("../src/config.js");
const { openDatabase, closeDatabase, db } = await import("../src/db.js");
const ai = await import("../src/engine/ai.js");
const { isRetryableStatus, isRetryableError, isProviderOutage, retryDelayMs, createCircuitBreaker } = await import("../src/engine/resilience.js");
const { routeModel } = await import("../src/engine/routing.js");
const { estimateTokens, fitContext, messageTokens } = await import("../src/engine/context.js");
const { streamFull } = await import("../src/engine/stream.js");
const { readFileSync } = await import("node:fs");

before(() => openDatabase());
after(() => { closeDatabase(); try { rmSync(dataDir, { recursive: true, force: true }); } catch { /* sqlite file lock on Windows */ } });

const jsonRes = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
const anthropicOk = (text) => jsonRes({ content: [{ type: "text", text }], usage: { input_tokens: 10, output_tokens: 5 }, stop_reason: "end_turn" });
function mockFetch(handler) {
  const calls = []; const orig = globalThis.fetch;
  globalThis.fetch = async (url, init) => { calls.push({ url: String(url), body: init?.body && typeof init.body === "string" ? JSON.parse(init.body) : null, init }); return handler(String(url), init, calls.length - 1); };
  calls.restore = () => { globalThis.fetch = orig; };
  return calls;
}
function withConfig(patch, fn) { const saved = { ...config.ai }; Object.assign(config.ai, patch); ai.clearAiPause(); return Promise.resolve().then(fn).finally(() => { Object.assign(config.ai, saved); ai.clearAiPause(); }); }

/* ---------- pure resilience helpers ---------- */
test("retry backoff is bounded, exponential with jitter, respects retry-after and allows instant pause=0", () => {
  assert.equal(retryDelayMs({ attempt: 0, pauseMs: 0 }), 0);
  const lo = retryDelayMs({ attempt: 0, random: () => 0, pauseMs: 5000 }), hi = retryDelayMs({ attempt: 0, random: () => 1, pauseMs: 5000 });
  assert.equal(lo, 125); assert.equal(hi, 250);
  assert.ok(retryDelayMs({ attempt: 2, random: () => 0, pauseMs: 5000 }) > retryDelayMs({ attempt: 1, random: () => 0, pauseMs: 5000 }));
  assert.ok(retryDelayMs({ attempt: 20, random: () => 1, pauseMs: 5000 }) <= 4000, "bounded by maxMs");
  assert.equal(retryDelayMs({ attempt: 0, retryAfterSec: 2, random: () => 0.5, pauseMs: 5000 }), 2100);
  assert.ok(retryDelayMs({ attempt: 0, retryAfterSec: 60, random: () => 0.5, pauseMs: 5000 }) <= 20_000);
});

test("retryable classification and circuit breaker open, cooldown and reset", () => {
  for (const s of [429, 500, 502, 503, 504, 529]) assert.ok(isRetryableStatus(s), String(s));
  assert.ok(!isRetryableStatus(400)); assert.ok(!isRetryableStatus(401));
  assert.equal(isRetryableError(Object.assign(new Error("busy"), { status: 503 })), true);
  assert.equal(isRetryableError(new Error("The connection timed out")), true);
  assert.equal(isRetryableError(Object.assign(new Error("bad"), { status: 400 })), false);
  assert.equal(isRetryableError(Object.assign(new Error("limit"), { status: 429, allowance: true })), false);
  assert.equal(isRetryableError(Object.assign(new Error("Stopped"), { status: 499, cancelled: true })), false);
  assert.equal(isProviderOutage(Object.assign(new Error("anthropic API error 529: overloaded"), { status: 529 })), true);
  assert.equal(isProviderOutage(Object.assign(new Error("anthropic API error 401: bad key"), { status: 401 })), false);

  let t = 1000; const b = createCircuitBreaker({ threshold: 2, cooldownMs: 1000, now: () => t });
  assert.equal(b.allow("p:m"), true);
  b.recordFailure("p:m"); assert.equal(b.allow("p:m"), true); assert.equal(b.state("p:m").open, false);
  b.recordFailure("p:m"); assert.equal(b.state("p:m").open, true); assert.equal(b.allow("p:m"), false);
  t += 1001; assert.equal(b.state("p:m").open, false); assert.equal(b.allow("p:m"), true);
  b.recordFailure("p:m"); assert.equal(b.state("p:m").open, true, "a failed probe re-opens immediately");
  t += 1001; assert.equal(b.allow("p:m"), true); b.recordSuccess("p:m"); assert.equal(b.state("p:m").open, false); assert.equal(b.state("p:m").failures, 0);
  b.recordFailure("x:y"); b.recordFailure("x:y"); assert.equal(b.state("x:y").open, true); b.reset(); assert.equal(b.state("x:y").open, false);
});

/* ---------- routing ---------- */
test("model routing honours explicit, research, smart, fast, context size, images and availability fallbacks", () => {
  const base = { mainModel: "main", fastModel: "fast", solveModel: "solve", researchModel: "research" };
  assert.deepEqual(routeModel({ ...base, only: "pinned" }), { model: "pinned", reason: "explicit", unavailable: false });
  assert.equal(routeModel({ ...base, purpose: "research" }).model, "research");
  assert.equal(routeModel({ ...base, smart: true }).model, "solve");
  assert.equal(routeModel({ ...base, fast: true, contextChars: 1000 }).model, "fast");
  assert.equal(routeModel({ ...base, purpose: "chat", fastFor: ["chat"] }).model, "fast");
  assert.equal(routeModel({ ...base, fast: true, contextChars: 200_000 }).model, "main", "huge context stays on the main model");
  assert.equal(routeModel({ ...base, fast: true, images: true }).model, "main", "image requests stay on the main model");
  assert.equal(routeModel({ ...base, fast: true, unavailable: (m) => m === "fast" }).model, "main", "unavailable fast model falls back to main");
  assert.equal(routeModel({ ...base, unavailable: (m) => m === "main" }).model, "fast", "unavailable main falls back to another configured model");
  const none = routeModel({ ...base, unavailable: () => true });
  assert.equal(none.unavailable, true); assert.equal(none.model, "main");
  assert.equal(routeModel({ ...base, mainModel: "gone", fastModel: "fast", usable: (m) => m !== "gone" }).model, "fast", "unusable/missing model falls back");
});

/* ---------- context budgeting ---------- */
test("context budgeting estimates tokens, prunes oldest turns, trims older answers and keeps the newest message", () => {
  assert.equal(estimateTokens("12345678"), 2);
  assert.equal(messageTokens([{ role: "user", content: "1234" }, { role: "user", parts: [{ image: { mime: "image/png", data: "" } }] }]), 1 + 1500);
  const small = fitContext({ system: "sys", messages: [{ role: "user", content: "hi" }], maxTokens: 1000 });
  assert.equal(small.pruned, 0); assert.equal(small.messages.length, 1);
  const msgs = [];
  for (let i = 0; i < 20; i++) msgs.push({ role: i % 2 ? "assistant" : "user", content: `${i}:` + "x".repeat(1200) });
  const fitted = fitContext({ system: "s", messages: msgs, maxTokens: 2000 });
  assert.ok(fitted.pruned > 0, "old turns were pruned");
  assert.equal(fitted.messages.at(-1).content, msgs.at(-1).content, "newest message kept intact");
  assert.ok(fitted.tokens <= 2000);
  assert.equal(fitted.messages[0].role, "user", "pruned history starts on the person's turn");
  const bigAssistant = fitContext({ system: "s", messages: [{ role: "user", content: "q" }, { role: "assistant", content: "a".repeat(5000) }, { role: "user", content: "now" }], maxTokens: 400 });
  assert.ok(bigAssistant.trimmed >= 1 || bigAssistant.pruned >= 1);
  assert.equal(bigAssistant.messages.at(-1).content, "now");
  const huge = fitContext({ system: "s", messages: [{ role: "user", content: "z".repeat(20000) }], maxTokens: 1000 });
  assert.equal(huge.overBudget, true);
  const many = fitContext({ system: "s", messages: Array.from({ length: 50 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: "hi" })), maxTokens: 100000, maxMessages: 10 });
  assert.ok(many.messages.length <= 10);
});

/* ---------- provider calls: retries, fallback, breaker, cancellation ---------- */
test("transient provider failures are retried with bounded attempts, then succeed and log one successful use", async () => {
  await withConfig({ provider: "anthropic", model: "main-model", fastModel: "", solveModel: "" }, async () => {
    let n = 0; const before = db.get("SELECT COUNT(*) n FROM ai_usage").n;
    const calls = mockFetch(() => (++n === 1 ? jsonRes({ error: { message: "overloaded" } }, 503) : anthropicOk("Recovered answer")));
    try {
      const r = await ai.completeFull({ system: "s", messages: [{ role: "user", content: "hi" }], maxTokens: 100 });
      assert.equal(r.text, "Recovered answer");
      assert.equal(calls.length, 2, "one failed attempt and one retry");
      const rows = db.all("SELECT ok FROM ai_usage ORDER BY id DESC LIMIT 1");
      assert.equal(rows[0].ok, 1, "success logged once");
      assert.equal(db.get("SELECT COUNT(*) n FROM ai_usage").n - before, 1, "retried transport attempts inside one call are not logged as separate billable calls");
    } finally { calls.restore(); }
  });
});

test("fallback routing tries another configured model after a provider outage and keeps billing to actual attempts", async () => {
  await withConfig({ provider: "anthropic", model: "main-model", fastModel: "fast-model", solveModel: "" }, async () => {
    let mainCalls = 0, fastCalls = 0; const models = [];
    const calls = mockFetch((_u, init) => {
      const model = JSON.parse(init.body).model; models.push(model);
      if (model === "main-model") { mainCalls++; return jsonRes({ error: { message: "overloaded" } }, 529); }
      fastCalls++; return anthropicOk("Answered by fallback model");
    });
    try {
      const r = await ai.completeFull({ system: "s", messages: [{ role: "user", content: "hi" }], maxTokens: 100 });
      assert.equal(r.text, "Answered by fallback model");
      assert.ok(mainCalls >= 1 && fastCalls === 1, `main ${mainCalls}, fast ${fastCalls}`);
      assert.equal(models.at(-1), "fast-model");
      const rows = db.all("SELECT model, ok FROM ai_usage ORDER BY id DESC LIMIT 2");
      assert.equal(rows[0].model, "fast-model"); assert.equal(rows[0].ok, 1);
      assert.equal(rows[1].ok, 0, "the failed main-model attempt was logged as failed, not billed as success");
    } finally { calls.restore(); }
  });
});

test("circuit breaker opens after repeated provider failures and rejects quickly with a clear message", async () => {
  await withConfig({ provider: "anthropic", model: "main-model", fastModel: "", solveModel: "" }, async () => {
    const calls = mockFetch(() => jsonRes({ error: { message: "overloaded" } }, 503));
    try {
      const ask = () => ai.completeFull({ system: "s", messages: [{ role: "user", content: "hi" }], maxTokens: 100 });
      await assert.rejects(ask, /API error 503/);
      const afterFirst = calls.length;
      await assert.rejects(ask, /API error 503/);
      const afterSecond = calls.length;
      assert.equal(ai.aiBreaker.state("anthropic:main-model").open, true);
      await assert.rejects(ask, (e) => e.status === 503 && /cooling down/i.test(e.message));
      assert.equal(calls.length, afterSecond, "no provider request is made while the circuit is open");
      assert.ok(afterFirst >= 3 && afterSecond >= 6);
    } finally { calls.restore(); }
  });
});

test("cancellation stops an in-flight provider request with a stopped error and no retry loop", async () => {
  await withConfig({ provider: "anthropic", model: "main-model", fastModel: "", solveModel: "" }, async () => {
    const ctrl = new AbortController(); let fetchCalls = 0;
    const orig = globalThis.fetch;
    globalThis.fetch = (url, init) => { fetchCalls++; return new Promise((resolve, reject) => { init.signal.addEventListener("abort", () => reject(Object.assign(new Error("Aborted"), { name: "AbortError" }))); ctrl.abort(); }); };
    try {
      await assert.rejects(ai.completeFull({ system: "s", messages: [{ role: "user", content: "hi" }], maxTokens: 100, signal: ctrl.signal }), (e) => e.status === 499 && e.cancelled === true && /Stopped/.test(e.message));
      assert.equal(fetchCalls, 1);
      assert.equal(ai.aiBreaker.state("anthropic:main-model").open, false, "user cancellation does not trip the circuit");
    } finally { globalThis.fetch = orig; }
  });
});

/* ---------- streaming states and streaming fallback ---------- */
test("streaming exposes phases and retries a transient stream failure before any text arrives", async () => {
  await withConfig({ provider: "openai", model: "main-model", fastModel: "", solveModel: "", baseUrl: "" }, async () => {
    let n = 0;
    const calls = mockFetch(() => {
      n++;
      if (n === 1) return jsonRes({ error: { message: "busy" } }, 503);
      return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: "Hel" } }] })}\n\ndata: ${JSON.stringify({ choices: [{ delta: { content: "lo" }, finish_reason: "stop" }], usage: { prompt_tokens: 4, completion_tokens: 2 } })}\n\ndata: [DONE]\n\n`, { status: 200, headers: { "content-type": "text/event-stream" } });
    });
    try {
      const phases = []; let said = "";
      const r = await streamFull({ system: "s", messages: [{ role: "user", content: "hi" }], purpose: "chat", onDelta: (t) => { said += t; }, onState: (p) => phases.push(p) });
      assert.equal(said, "Hello"); assert.equal(r.text, "Hello"); assert.equal(r.streamed, true);
      assert.equal(calls.length, 2, "stream retried once after the 503");
      assert.deepEqual(phases, ["connecting", "thinking", "generating", "validating", "completed"]);
    } finally { calls.restore(); }
  });
});

test("streaming uses routing fallback when the main model's circuit is open", async () => {
  await withConfig({ provider: "openai", model: "main-model", fastModel: "fast-model", solveModel: "", baseUrl: "" }, async () => {
    ai.aiBreaker.recordFailure("openai:main-model"); ai.aiBreaker.recordFailure("openai:main-model");
    assert.equal(ai.aiBreaker.state("openai:main-model").open, true);
    const calls = mockFetch((_u, init) => {
      const body = JSON.parse(init.body);
      assert.equal(body.model, "fast-model");
      assert.equal(body.stream, true);
      return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: "Hello from fallback" } }] })}\n\ndata: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }], usage: { prompt_tokens: 3, completion_tokens: 4 } })}\n\ndata: [DONE]\n\n`, { status: 200, headers: { "content-type": "text/event-stream" } });
    });
    try {
      const phases = []; let said = "";
      const r = await streamFull({ system: "s", messages: [{ role: "user", content: "hi" }], purpose: "chat", onDelta: (t) => { said += t; }, onState: (p) => phases.push(p) });
      assert.equal(r.streamed, true); assert.equal(said, "Hello from fallback");
      assert.deepEqual(phases, ["connecting", "thinking", "generating", "validating", "completed"]);
      assert.equal(calls.length, 1);
    } finally { calls.restore(); }
  });
});

test("streaming cancellation before the first token rejects as Stopped without falling back", async () => {
  await withConfig({ provider: "openai", model: "main-model", fastModel: "", solveModel: "", baseUrl: "" }, async () => {
    const ctrl = new AbortController(); let fetchCalls = 0; const phases = [];
    const orig = globalThis.fetch;
    globalThis.fetch = (url, init) => { fetchCalls++; return new Promise((resolve, reject) => { init.signal.addEventListener("abort", () => reject(Object.assign(new Error("Aborted"), { name: "AbortError" }))); ctrl.abort(); }); };
    try {
      await assert.rejects(streamFull({ system: "s", messages: [{ role: "user", content: "hi" }], purpose: "chat", onDelta: () => {}, onState: (p) => phases.push(p), signal: ctrl.signal }), (e) => e.status === 499 && /Stopped/.test(e.message));
      assert.equal(fetchCalls, 1, "no fallback request after cancellation");
      assert.ok(phases.includes("connecting") && phases.includes("failed"));
    } finally { globalThis.fetch = orig; }
  });
});

test("chat streaming route wires phase labels and context budgeting is imported in the chat route", () => {
  const chat = readFileSync(new URL("../src/routes/chat.js", import.meta.url), "utf8");
  for (const label of ["Connecting…", "Thinking…", "Generating…", "Validating…", "Failed."]) assert.match(chat, new RegExp(label.replace("…", "…")));
  assert.match(chat, /fitContext\(/);
  assert.match(chat, /onState/);
});