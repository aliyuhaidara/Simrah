// v2.89.0: unique phone numbers, contact matching and invites, the calls log, azkar reminder wording, the world places list.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0);
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v289-"));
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
  call.upload = async (path, type, body) => { const res = await fetch(base + path, { method: "PUT", headers: { origin: base, cookie, "content-type": type }, body }); return { status: res.status, data: await res.json().catch(() => null) }; };
  call.fetch = (path) => fetch(base + path, { headers: { cookie } });
  call.cookieValue = () => cookie;
  db.run("DELETE FROM auth_attempts");
  const email = `u${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`;
  const r = await call("POST", "/api/auth/signup", { email, name: "Test Admin", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const id = db.get("SELECT id FROM users WHERE email=?", email).id;
  if (admin) db.run("UPDATE users SET role='admin' WHERE id=?", id);
  return { call, id };
}



const { normalizePhone } = await import("../src/phoneKey.js");
const { reminderWords } = await import("../public/js/deen/azkar.js");
const { WORLD, COUNTRIES, placeById } = await import("../public/js/deen/places.js");

test("phone numbers normalise to one key", () => {
  assert.equal(normalizePhone("08031234567"), "+2348031234567");
  assert.equal(normalizePhone("+234 803 123 4567"), "+2348031234567");
  assert.equal(normalizePhone("0803-123-4567"), normalizePhone("2348031234567"));
});

test("no two accounts can share a phone number", async () => {
  const a = await person(), b = await person();
  const ok = await a.call.call ? null : null; void ok;
  const set = await a.call("PATCH", "/api/me", { profile: { phone: "0803 555 0101" } });
  assert.equal(set.status, 200, JSON.stringify(set.data));
  const dup = await b.call("PATCH", "/api/me", { profile: { phone: "+234 803 555 0101" } });
  assert.equal(dup.status, 409, JSON.stringify(dup.data));
  // their own number is still fine to save again
  assert.equal((await a.call("PATCH", "/api/me", { profile: { phone: "08035550101" } })).status, 200);
});

test("contact matching finds people on Simrah and gives an invite link", async () => {
  const a = await person(), b = await person();
  assert.equal((await b.call("PATCH", "/api/me", { profile: { phone: "08035550202" } })).status, 200);
  const m = await a.call("POST", "/api/contacts/match", { numbers: ["0803 555 0202", "08099999999"] });
  assert.equal(m.status, 200, JSON.stringify(m.data));
  assert.equal(m.data.matches.length, 1);
  const inv = await a.call("GET", "/api/contacts/invite");
  assert.equal(inv.status, 200);
  assert.match(inv.data.link, /\/join\?ref=/);
});

test("the calls log answers", async () => {
  const a = await person();
  const r = await a.call("GET", "/api/messages/calls");
  assert.equal(r.status, 200, JSON.stringify(r.data));
});

test("azkar reminders have no Arabic, carry the reward and the two buttons", () => {
  for (const id of ["morning", "afternoon", "evening", "night"]) {
    const w = reminderWords(id, "Amina");
    assert.ok(!/[\u0600-\u06FF]/.test(JSON.stringify(w)), `${id} has Arabic`);
    assert.match(w.body, /Reward:/);
    assert.deepEqual(w.actions.map((x) => x.action), ["together", "done"]);
    assert.equal(w.done, `/api/deen/azkar/${id}/done`);
    assert.ok(w.doneMsg.body.includes("Ameen"));
  }
});

test("the places list covers the world and every id is unique", () => {
  assert.ok(WORLD.length > 80 && COUNTRIES.length > 50);
  assert.equal(new Set(WORLD.map((p) => p.id)).size, WORLD.length);
  assert.equal(placeById("w-united-kingdom-london").zone, "Europe/London");
});

test("the azkar done button ticks the session in My Deen", async () => {
  const a = await person();
  await a.call("PATCH", "/api/me", { profile: { religion: "islam" } });
  const r = await a.call("POST", "/api/deen/azkar/morning/done", {});
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.log.azkar.morning, true);
});
