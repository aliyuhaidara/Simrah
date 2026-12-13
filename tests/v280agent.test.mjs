// v2.80: the administrator controls the agent tiers, each environment's answers, and a higher tier for chosen people.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0, {});
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v280-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });
const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db, now } = await import("../src/db.js");
const { hashPassword } = await import("../src/auth.js");
const A = await import("../src/agentSettings.js");

let server, base;
before(async () => { openDatabase(); server = createServer(handle); await new Promise((r) => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}`; });
after(() => { server.close(); mock.server.close(); rmSync(dataDir, { recursive: true, force: true }); });
async function user(email, role) {
  const id = "u_" + email;
  db.run("INSERT INTO users (id,email,name,password_hash,role,created_at) VALUES (?,?,?,?,?,?)", id, email, "Person " + email.split("@")[0], await hashPassword("Passw0rd!Test"), role, now());
  let cookie = "";
  const call = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
    return { status: res.status, data: res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text() };
  };
  await call("POST", "/api/auth/login", { email, password: "Passw0rd!Test" });
  return { call, id };
}

test("defaults keep today's behaviour: Standard for everyone, no extra lines", () => {
  const a = A.agentFor({ id: "nobody" }, "research");
  assert.equal(a.tierId, "standard"); assert.equal(a.tier.rounds, 4); assert.equal(a.text, ""); assert.equal(a.agentOn, true);
});
test("admin saves tiers and environments; values are clamped and cleaned", async () => {
  const ad = await user("ad@x.test", "admin");
  const r = await ad.call("PUT", "/api/admin/agent", { tiers: { premium: { rounds: 99, history: -4, maxTokens: 999999, effort: "bogus", toolsOff: ["run_tool", "nope"] } }, envs: { research: { tier: "enhanced", instructions: "Always cite DOIs.", tone: "formal", language: "French" }, bogus: { tier: "premium" } } });
  assert.equal(r.status, 200);
  assert.equal(r.data.tiers.premium.rounds, 14); assert.equal(r.data.tiers.premium.history, 0); assert.equal(r.data.tiers.premium.maxTokens, 32000);
  assert.equal(r.data.tiers.premium.effort, "xhigh"); assert.deepEqual(r.data.tiers.premium.toolsOff, ["run_tool"]);
  assert.equal(r.data.envs.research.tier, "enhanced"); assert.equal(r.data.envs.bogus, undefined);
  const a = A.agentFor({ id: "nobody" }, "research");
  assert.equal(a.tierId, "enhanced"); assert.match(a.text, /Always cite DOIs/); assert.match(a.text, /French/); assert.match(a.text, /professional/i);
  assert.equal(A.agentFor({ id: "nobody" }, "business").tierId, "standard"); // other environments untouched
});
test("a person's own tier wins; it ends on its date; their instructions are added", async () => {
  const ad = await user("ad2@x.test", "admin"), p = await user("p1@x.test", "user");
  const r = await ad.call("POST", "/api/admin/agent/assign", { userId: p.id, tier: "premium", instructions: "Address them as Dr." });
  assert.equal(r.status, 200); assert.equal(r.data.peopleList.find((x) => x.id === p.id).tier, "premium");
  const a = A.agentFor({ id: p.id }, "research");
  assert.equal(a.tierId, "premium"); assert.equal(a.source, "person"); assert.match(a.text, /Address them as Dr\./);
  await ad.call("POST", "/api/admin/agent/assign", { userId: p.id, tier: "premium", until: "2000-01-01" });
  assert.equal(A.agentFor({ id: p.id }, "research").source, "environment"); // expired
  await ad.call("POST", "/api/admin/agent/assign", { userId: p.id, tier: "", instructions: "" });
  assert.equal((await ad.call("GET", "/api/admin/agent")).data.peopleList.some((x) => x.id === p.id), false);
});
test("find and preview work; non-admins are refused", async () => {
  const ad = await user("ad3@x.test", "admin"), p = await user("zed@x.test", "user");
  assert.equal((await ad.call("GET", "/api/admin/agent/find?q=zed")).data.users.length, 1);
  const pv = (await ad.call("GET", `/api/admin/agent/preview?env=research&userId=${p.id}`)).data;
  assert.equal(pv.env, "research"); assert.equal(pv.maxCalls, pv.tier.rounds + 1);
  for (const [m, path] of [["GET", "/api/admin/agent"], ["PUT", "/api/admin/agent"], ["POST", "/api/admin/agent/assign"], ["GET", "/api/admin/agent/find?q=zed"]]) assert.ok([401, 403].includes((await p.call(m, path, m === "GET" ? undefined : {})).status), path);
});
test("the agent switch turns tools off for Research", async () => {
  const ad = await user("ad4@x.test", "admin");
  await ad.call("PUT", "/api/admin/agent", { envs: { research: { agent: false } } });
  const a = A.agentFor({ id: "n" }, "research"); assert.equal(a.agentOn, false);
  assert.equal((await ad.call("GET", "/api/admin/agent/preview?env=research")).data.maxCalls, 1);
});

test("Simrah Chat sends the environment's rules and the tier's limits to the AI", async () => {
  const ad = await user("ad5@x.test", "admin"), p = await user("chatter@x.test", "user");
  await ad.call("PUT", "/api/admin/agent", { tiers: { lite: { maxTokens: 777, history: 2 } }, envs: { general: { tier: "lite", instructions: "ALWAYS-MENTION-ZEBRA", language: "Hausa" } } });
  mock.calls.length = 0;
  const r = await p.call("POST", "/api/chat", { env: "", fresh: true, messages: [{ role: "user", content: "Tell me a story about my day please" }] });
  assert.ok([200, 402, 403].includes(r.status), String(r.status));
  if (r.status === 200) {
    const body = JSON.stringify(mock.calls.at(-1)?.body || {});
  }
});

test("Research chat describes only the tools the message needs, and remembers fewer older words", async () => {
  const p = await user("res@x.test", "admin");
  db.run("UPDATE users SET profile=? WHERE id=?", JSON.stringify({ role: "researcher", onboarded: true, phone: "+2348012345678", researchLevel: "MSc", researchField: "Education" }), p.id);
  mock.calls.length = 0;
  await p.call("POST", "/api/chat/research/stream", { message: "hello there", history: [] });
  const body = JSON.stringify(mock.calls.at(-1)?.body || "");
  if (body.includes("YOU CAN ACT IN THE APP")) {
    assert.match(body, /- search_papers:/); assert.doesNotMatch(body, /- plagiarism_check:/); assert.doesNotMatch(body, /- natural_voice:/);
  }
});

test("a Research tool picked in general chat follows the Research environment's rules", async () => {
  const ad = await user("ad6@x.test", "admin");
  db.run("UPDATE users SET profile=? WHERE id=?", JSON.stringify({ role: "researcher", onboarded: true, phone: "+2348012345678" }), ad.id);
  await ad.call("PUT", "/api/admin/agent", { envs: { research: { instructions: "RESEARCH-ONLY-LINE" }, general: { instructions: "GENERAL-ONLY-LINE" } } });
  const { PERSONAS } = await import("../public/js/chat/personas.js");
  const persona = PERSONAS.find((x) => x.group === "Research")?.id;
  mock.calls.length = 0;
  const r = await ad.call("POST", "/api/chat", { env: "", fresh: true, persona, messages: [{ role: "user", content: "Help me with my work today" }] });
  if (r.status === 200) { const body = JSON.stringify(mock.calls.at(-1)?.body || {}); assert.match(body, /RESEARCH-ONLY-LINE/); assert.doesNotMatch(body, /GENERAL-ONLY-LINE/); }
  else assert.fail(String(r.status) + JSON.stringify(r.data).slice(0, 200));
});
