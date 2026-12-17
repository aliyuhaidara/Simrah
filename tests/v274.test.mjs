// v2.74: tools stay in their workspace (Research and Business tools elsewhere need that paid plan) and the Alibaba
// Cloud Model Studio (Qwen) AI provider, mocked at the fetch level.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v274-"));
Object.assign(process.env, { DATA_DIR: dataDir, PORT: "0", HOST: "127.0.0.1", AI_PROVIDER: "anthropic", AI_MODEL: "test-model", AI_API_KEY: "test-key" });
const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { config } = await import("../src/config.js");
const { canUseEnv, homeEnv, envAccessOf } = await import("../src/envAccess.js");
const { grantResearchPlan, researchPlans } = await import("../src/researchPlans.js");
const { completeFull, qwenExtra, ALIBABA_URL } = await import("../src/engine/ai.js");
const { streamFull } = await import("../src/engine/stream.js");
const { priceOf } = await import("../src/cost.js");

const realFetch = globalThis.fetch;
let server, base;
before(async () => { openDatabase(); server = createServer(handle); await new Promise((r) => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}`; });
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
  const email = `e${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`;
  assert.equal((await call("POST", "/api/auth/signup", { email, name: "Kabir Ade", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) })).status, 200);
  db.run("UPDATE users SET profile=? WHERE email=?", JSON.stringify({ role, onboarded: true }), email);
  const user = db.get("SELECT * FROM users WHERE email=?", email);
  return Object.assign(call, { user });
}

test("each account keeps to its own workspace; a paid plan opens another, admins open all", async () => {
  const student = await person("secondary"), researcher = await person("researcher"), trader = await person("self-employed");
  assert.equal(homeEnv(student.user), "learning"); assert.equal(homeEnv(researcher.user), "research"); assert.equal(homeEnv(trader.user), "business");
  assert.equal(canUseEnv(student.user, "research"), false); assert.equal(canUseEnv(student.user, "business"), false);
  assert.equal(canUseEnv(student.user, "learning"), true); assert.equal(canUseEnv(student.user, ""), true);
  assert.equal(canUseEnv(researcher.user, "research"), true); assert.equal(canUseEnv(researcher.user, "business"), false);
  assert.equal(canUseEnv(trader.user, "business"), true); assert.equal(canUseEnv(trader.user, "research"), false);
  grantResearchPlan(student.user.id, Object.keys(researchPlans())[0], { days: 30 }); // a paid Research plan opens Research tools
  assert.equal(canUseEnv(student.user, "research"), true); assert.equal(canUseEnv(student.user, "business"), false);
  assert.deepEqual(envAccessOf({ ...student.user, role: "admin" }), { home: "learning", research: true, business: true });
});

test("the chat refuses another workspace's tool without the plan, and says so; the phone is told what's locked", async () => {
  const student = await person("university");
  const prefs = await student("GET", "/api/chat/prefs");
  assert.equal(prefs.status, 200); assert.deepEqual(prefs.data.envs, { home: "learning", research: false, business: false });
  const ask = (persona) => student("POST", "/api/chat", { messages: [{ role: "user", content: "Find gaps on solar adoption in Kano" }], persona });
  for (const persona of ["gaps", "invoice"]) {
    const r = await ask(persona);
    assert.equal(r.status, 403, persona); assert.match(r.data.error || "", /plan/i);
  }
  // Their own workspace's tools and the everyday ones aren't refused (they reach the AI step; here the AI is mocked off).
  globalThis.fetch = async () => new Response(JSON.stringify({ content: [{ type: "text", text: "Here you go." }], usage: { input_tokens: 5, output_tokens: 5 }, stop_reason: "end_turn" }), { status: 200, headers: { "content-type": "application/json" } });
  try { for (const persona of ["tutor", "translate"]) assert.notEqual((await ask(persona)).status, 403, persona); } finally { globalThis.fetch = realFetch; }
});

test("Alibaba (Qwen): OpenAI-style request at Model Studio's address, thinking off for everyday work, priced", async () => {
  const saved = { ...config.ai };
  Object.assign(config.ai, { provider: "alibaba", model: "qwen-plus", fastModel: "", apiKey: "sk-test", baseUrl: "", reasoningEffort: "" });
  const calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init, body: JSON.parse(init.body) }); return new Response(JSON.stringify({ choices: [{ message: { content: "Sannu!" }, finish_reason: "stop" }], usage: { prompt_tokens: 12, completion_tokens: 3 } }), { status: 200, headers: { "content-type": "application/json" } }); };
  try {
    const r = await completeFull({ system: "Be brief.", messages: [{ role: "user", content: "Say hello in Hausa" }], purpose: "chat", userId: null, maxTokens: 200 });
    assert.equal(r.text, "Sannu!");
    assert.equal(calls[0].url, `${ALIBABA_URL}/chat/completions`); assert.match(ALIBABA_URL, /dashscope-intl\.aliyuncs\.com\/compatible-mode\/v1$/);
    assert.equal(calls[0].init.headers.authorization, "Bearer sk-test");
    assert.equal(calls[0].body.model, "qwen-plus"); assert.equal(calls[0].body.enable_thinking, false); assert.equal(calls[0].body.max_tokens, 200);
    assert.equal(calls[0].body.messages[0].role, "system");
    // A model that won't take the thinking switch is asked again without it.
    calls.length = 0; let n = 0;
    globalThis.fetch = async (url, init) => { calls.push({ body: JSON.parse(init.body) }); if (++n === 1) return new Response(JSON.stringify({ error: { message: "parameter.enable_thinking must be set to false for non-streaming calls" } }), { status: 400 }); return new Response(JSON.stringify({ choices: [{ message: { content: "OK" }, finish_reason: "stop" }], usage: { prompt_tokens: 1, completion_tokens: 1 } }), { status: 200 }); };
    config.ai.model = "qwen3-32b"; config.ai.reasoningEffort = "low";
    assert.equal((await completeFull({ system: "s", messages: [{ role: "user", content: "hi" }], purpose: "chat", maxTokens: 50 })).text, "OK");
    assert.equal(calls[0].body.enable_thinking, true); assert.equal(calls[1].body.enable_thinking, false);
    // A regional address (China, US) is used when set.
    config.ai.baseUrl = "https://dashscope.aliyuncs.com/compatible-mode/v1"; config.ai.reasoningEffort = ""; calls.length = 0; n = 1;
    await completeFull({ system: "s", messages: [{ role: "user", content: "hi" }], purpose: "chat", maxTokens: 50 });
    assert.equal(globalThis.fetch && calls.length, 1);
    // Streaming chat speaks the same dialect.
    config.ai.baseUrl = ""; config.ai.model = "qwen-flash";
    let streamed = null;
    globalThis.fetch = async (url, init) => { streamed = { url: String(url), body: JSON.parse(init.body) }; return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: "Hel" } }] })}\n\ndata: ${JSON.stringify({ choices: [{ delta: { content: "lo" }, finish_reason: "stop" }], usage: { prompt_tokens: 4, completion_tokens: 2 } })}\n\ndata: [DONE]\n\n`, { status: 200, headers: { "content-type": "text/event-stream" } }); };
    let said = ""; const s = await streamFull({ system: "s", messages: [{ role: "user", content: "hi" }], purpose: "chat", onDelta: (t) => { said += t; } });
    assert.equal(said, "Hello"); assert.equal((s.text || s.reply || said), "Hello");
    assert.equal(streamed.url, `${ALIBABA_URL}/chat/completions`); assert.equal(streamed.body.stream, true); assert.equal(streamed.body.enable_thinking, false);
  } finally { globalThis.fetch = realFetch; Object.assign(config.ai, saved); }
  assert.deepEqual(qwenExtra("qwen-max"), {}); assert.deepEqual(qwenExtra("qwq-plus"), {}); assert.deepEqual(qwenExtra("qwen3-max", true).enable_thinking, true);
  assert.deepEqual(priceOf("qwen-plus"), [0.4, 1.2]); assert.ok(priceOf("qwen-flash"));
});
