// v2.65: Administration → Simrah AI & agents. One tabbed hub, status for the Overview, model names tried before
// they are saved, and ready-made settings for the Work agent.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

// The mock provider refuses any request for a model called "no-such-model".
const mock = await startMockAi(0, { fail: (_words, url = "") => /no-such-model/.test(url) });
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v2650-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });

const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

let server, base;
before(async () => {
  openDatabase();
  server = createServer(handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.closeAllConnections?.(); server.close(); mock.server.close(); rmSync(dataDir, { recursive: true, force: true }); });

async function person({ admin = false } = {}) {
  let cookie = "";
  const call = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
    const type = res.headers.get("content-type") || "";
    return { status: res.status, data: type.includes("json") ? await res.json() : await res.text() };
  };
  db.run("DELETE FROM auth_attempts");
  const email = `u${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`;
  const r = await call("POST", "/api/auth/signup", { email, name: "Test Admin", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const id = db.get("SELECT id FROM users WHERE email=?", email).id;
  if (admin) db.run("UPDATE users SET role='admin' WHERE id=?", id);
  return { call, id };
}

test("the hub's state carries the AI status and the agent's settings and presets", async () => {
  const { call } = await person({ admin: true });
  const r = await call("GET", "/api/admin/simrah");
  assert.equal(r.status, 200);
  const s = r.data.status;
  assert.equal(s.enabled, true);
  assert.equal(s.provider, "gemini");
  assert.equal(s.models.model, "test-model");
  assert.equal(typeof s.today.calls, "number");
  assert.deepEqual(Object.keys(r.data.agent.presets), ["careful", "balanced", "powerful"]);
  assert.equal(r.data.agent.preset, "balanced"); // the shipped defaults are the Balanced preset
  assert.equal(r.data.agent.everyone.work, false);
});

test("model names are tried before saving: a good one passes, a wrong one is reported, nothing is saved", async () => {
  const { call } = await person({ admin: true });
  const good = await call("POST", "/api/admin/simrah/engine/check", { model: "", fastModel: "test-model" });
  assert.equal(good.status, 200, JSON.stringify(good.data));
  assert.equal(good.data.ok, true);
  // an empty main box is the server's own model; the same name in two boxes is tried once
  assert.equal(good.data.tests.length, 1);
  assert.deepEqual(good.data.tests[0].roles, ["main", "fast"]);

  const bad = await call("POST", "/api/admin/simrah/engine/check", { model: "no-such-model" });
  assert.equal(bad.status, 200);
  assert.equal(bad.data.ok, false);
  assert.equal(bad.data.tests[0].ok, false);
  assert.equal(bad.data.tests[0].model, "no-such-model");

  const after = await call("GET", "/api/admin/simrah");
  assert.equal(after.data.engine.model, "", "checking never saves");
  assert.equal(after.data.status.models.model, "test-model");
});

test("only administrators can check models", async () => {
  const { call } = await person();
  const r = await call("POST", "/api/admin/simrah/engine/check", { model: "test-model" });
  assert.equal(r.status, 403);
});

test("a preset sets the Work agent's numbers in one go and is recognised again", async () => {
  const { call } = await person({ admin: true });
  const { data } = await call("GET", "/api/admin/simrah");
  const careful = data.agent.presets.careful.policy;
  const put = await call("PUT", "/api/admin/work", { policy: careful });
  assert.equal(put.status, 200);
  for (const [k, v] of Object.entries(careful)) assert.equal(put.data.policy[k], v, k);
  assert.equal((await call("GET", "/api/admin/simrah")).data.agent.preset, "careful");
  await call("PUT", "/api/admin/work", { policy: { maxTasks: 7 } });
  assert.equal((await call("GET", "/api/admin/simrah")).data.agent.preset, "custom");
  await call("PUT", "/api/admin/work", { policy: data.agent.presets.balanced.policy });
  assert.equal((await call("GET", "/api/admin/simrah")).data.agent.preset, "balanced");
});

test("the hub page has its tabs, keeps old links working and the voice section lives in its own file", () => {
  const page = read("public/js/views/adminSimrah.js");
  for (const tab of ["overview", "personality", "engine", "agent", "features", "voice"]) assert.match(page, new RegExp(`\\["${tab}", "`));
  assert.match(page, /const OLD = \{ character: "personality", add: "features", switches: "features"/);
  assert.match(page, /\/api\/admin\/simrah\/engine\/check/);
  assert.doesNotMatch(page, /function voice\(\)/);
  assert.match(read("public/js/views/adminSimrahVoice.js"), /export function voiceSection\(ctx\)/);
});
