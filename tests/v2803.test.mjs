// v2.80.3: AI & agent control is easier to use, and the AI engine tries model names before saving them.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

// The mock provider refuses any request for a model called "no-such-model".
const mock = await startMockAi(0, { fail: (_words, url = "") => /no-such-model/.test(url) });
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v2803-"));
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

test("AI & agent control also returns what tiers fall back to in Chat rules", async () => {
  const { call } = await person({ admin: true });
  const r = await call("GET", "/api/admin/agent");
  assert.equal(r.status, 200);
  assert.equal(typeof r.data.chat.maxHistory, "number");
  assert.equal(typeof r.data.chat.web, "boolean");
  assert.equal(r.data.fastModel, false);
  assert.ok(r.data.defaults.tiers.standard, "tier defaults are there for Reset to default");
  // saving still answers with the same shape
  const put = await call("PUT", "/api/admin/agent", { envs: { general: { tier: "lite" } } });
  assert.equal(put.status, 200);
  assert.equal(put.data.envs.general.tier, "lite");
  assert.equal(typeof put.data.chat.maxHistory, "number");
  // Chat rules web off is reported, so the page can warn that a tier can't search
  await call("PUT", "/api/admin/chat", { web: false });
  assert.equal((await call("GET", "/api/admin/agent")).data.chat.web, false);
  await call("PUT", "/api/admin/chat", { web: true });
});

test("model names are tried before saving: a good one passes, a wrong one is reported, nothing is saved", async () => {
  const { call } = await person({ admin: true });
  const good = await call("POST", "/api/admin/simrah/engine/check", { model: "", fastModel: "test-model" });
  assert.equal(good.status, 200, JSON.stringify(good.data));
  assert.equal(good.data.ok, true);
  assert.equal(good.data.tests.length, 1, "an empty main box is the server's model; the same name is tried once");
  assert.deepEqual(good.data.tests[0].roles, ["main", "fast"]);

  const bad = await call("POST", "/api/admin/simrah/engine/check", { model: "no-such-model" });
  assert.equal(bad.status, 200);
  assert.equal(bad.data.ok, false);
  assert.equal(bad.data.tests[0].model, "no-such-model");
  assert.equal(bad.data.tests[0].ok, false);
  assert.equal((await call("GET", "/api/admin/simrah")).data.engine.model, "", "checking never saves");
});

test("only administrators can check models or read agent control", async () => {
  const { call } = await person();
  assert.equal((await call("POST", "/api/admin/simrah/engine/check", { model: "test-model" })).status, 403);
  assert.equal((await call("GET", "/api/admin/agent")).status, 403);
});

test("the agent page: what applies where, summaries, reset, one tier everywhere, a save bar and a leave warning", () => {
  const page = read("public/js/views/adminAgent.js");
  assert.match(page, /What applies where/);
  assert.match(page, /Reset to default/);
  assert.match(page, /Use one tier everywhere/);
  assert.match(page, /ag-savebar/);
  assert.match(page, /beforeunload/);
  assert.match(page, /Web search is switched off in Chat rules/);
  assert.match(read("public/js/views/adminSimrah.js"), /\/api\/admin\/simrah\/engine\/check/);
  assert.match(read("public/css/apps.css"), /\.ag-savebar \{/);
});
