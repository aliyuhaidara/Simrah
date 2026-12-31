// The research gateway through the real server: who may use it, and what it refuses.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "sg-"));
Object.assign(process.env, { DATA_DIR: dir, NODE_ENV: "test", HOST: "127.0.0.1", PORT: "0", SIMRAH_ENV_FILE: join(dir, "none.env"), AI_PROVIDER: "openai", OPENAI_API_KEY: "" });
const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
let server, base;
before(async () => { openDatabase(); server = createServer(handle); await new Promise((r) => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}`; });
after(() => { server.closeAllConnections?.(); server.close(); rmSync(dir, { recursive: true, force: true }); });

async function person(admin = false) {
  let cookie = "";
  const call = async (method, path, body) => {
    const r = await fetch(base + path, { method, headers: { "content-type": "application/json", origin: base, ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    cookie = r.headers.get("set-cookie")?.split(";")[0] || cookie;
    return { status: r.status, data: await r.json().catch(() => null) };
  };
  db.run("DELETE FROM auth_attempts");
  const email = `p${Math.random().toString(36).slice(2)}@example.com`;
  await call("POST", "/api/auth/signup", { email, name: "Test Person", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  if (admin) db.run("UPDATE users SET role='admin' WHERE email=?", email);
  return call;
}

test("v3.8 SIMGRAB: researchers only, the server gateway off until an administrator switches it on", async () => {
  const admin = await person(true), p = await person();
  assert.equal((await p("GET", "/api/simgrab/access")).status, 403);
  await p("PATCH", "/api/me", { profile: { onboarded: true, role: "researcher" } });
  assert.equal((await p("GET", "/api/simgrab/access")).data.gateway, false);
  assert.equal((await p("POST", "/api/simgrab/retrieve", { url: "https://example.com/" })).status, 403);
  assert.equal((await p("PUT", "/api/admin/research/simgrab-gateway", { on: true })).status, 403);
  assert.equal((await admin("PUT", "/api/admin/research/simgrab-gateway", { on: true })).status, 200);
  assert.equal((await p("GET", "/api/simgrab/access")).data.gateway, true);
  const r = await p("POST", "/api/simgrab/retrieve", { url: "http://127.0.0.1/secret" });
  assert.equal(r.status, 403); assert.match(r.data.error, /non-public|blocked/i);
});
