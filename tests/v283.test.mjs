// v2.83.0: one conversation per person, "Delete conversation", money in a conversation, the simulated-data statement made once.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0);
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v283-"));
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
  db.run("DELETE FROM auth_attempts");
  const email = `u${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`;
  const r = await call("POST", "/api/auth/signup", { email, name: "Test Admin", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const id = db.get("SELECT id FROM users WHERE email=?", email).id;
  if (admin) db.run("UPDATE users SET role='admin' WHERE id=?", id);
  return { call, id };
}


const emailOf = (id) => db.get("SELECT email FROM users WHERE id=?", id).email;

test("messages: an administrator and a person have one conversation, and older private ones are folded into it", async () => {
  const admin = await person({ admin: true }), admin2 = await person({ admin: true }), ann = await person();
  // the person writes to the team; an admin "starting" a chat with them lands in the same conversation
  const team = (await ann.call("POST", "/api/messages/start", { team: true })).data;
  assert.equal((await ann.call("POST", `/api/messages/${team.id}`, { body: "Hello team" })).status, 200);
  const byId = (await admin.call("POST", "/api/messages/start", { userId: ann.id })).data;
  const byEmail = (await admin2.call("POST", "/api/messages/start", { to: emailOf(ann.id) })).data;
  assert.equal(byId.id, team.id); assert.equal(byEmail.id, team.id);
  // the person "starting" a chat with an admin's address lands there too
  assert.equal((await ann.call("POST", "/api/messages/start", { to: emailOf(admin.id) })).data.id, team.id);
  // the admin directory points at it
  const dir = (await admin.call("GET", "/api/messages/people?q=" + encodeURIComponent(emailOf(ann.id)))).data;
  assert.equal(dir.people[0].thread, team.id);
  // two admins still talk privately
  const aa = (await admin.call("POST", "/api/messages/start", { to: emailOf(admin2.id) })).data;
  assert.notEqual(aa.id, team.id); assert.equal(aa.kind, "direct");
  // an old private admin–person conversation (from 2.82) is merged on start-up
  const ben = await person();
  const { randomUUID } = await import("node:crypto");
  const [a, b] = [admin.id, ben.id].sort(), old = "dm_" + randomUUID();
  db.run("INSERT INTO dm_threads (id, kind, a, b, created_at, last_text, last_at) VALUES (?,?,?,?,?,?,?)", old, "direct", a, b, "2026-01-01T00:00:00.000Z", "old", "2026-01-01T00:00:01.000Z");
  db.run("INSERT INTO dm_messages (id, thread_id, sender_id, body, created_at) VALUES (?,?,?,?,?)", "dmm_" + randomUUID(), old, admin.id, "An older private note", "2026-01-01T00:00:01.000Z");
  const M = await import("../src/messages.js");
  M.mergeAdminThreads(); // runs once when the server starts; called here directly
  assert.ok(!db.get("SELECT 1 FROM dm_threads WHERE id=?", old), "the private one is gone");
  const bt = db.get("SELECT * FROM dm_threads WHERE a=? AND b='team'", ben.id);
  assert.ok(bt); assert.equal(db.get("SELECT body FROM dm_messages WHERE thread_id=?", bt.id).body, "An older private note");
  assert.equal((await ben.call("GET", "/api/messages")).data.threads.filter((t) => t.id === bt.id).length, 1);
});

test("messages: delete conversation hides it for me only, and a new message brings back only what is new", async () => {
  const ann = await person(), ben = await person();
  const t = (await ann.call("POST", "/api/messages/start", { to: emailOf(ben.id) })).data;
  await ann.call("POST", `/api/messages/${t.id}`, { body: "first" });
  await ben.call("POST", `/api/messages/${t.id}`, { body: "second" });
  assert.equal((await ann.call("DELETE", `/api/messages/${t.id}`)).status, 200);
  assert.ok(!(await ann.call("GET", "/api/messages")).data.threads.some((x) => x.id === t.id), "gone from my list");
  assert.equal((await ann.call("GET", `/api/messages/${t.id}`)).data.messages.length, 0, "my history is cleared");
  assert.equal((await ann.call("GET", "/api/messages/unread")).data.n, 0);
  assert.equal((await ben.call("GET", `/api/messages/${t.id}`)).data.messages.length, 2, "the other side keeps theirs");
  assert.equal((await ben.call("DELETE", `/api/messages/${t.id}x`)).status, 404);
  const eve = await person();
  assert.equal((await eve.call("DELETE", `/api/messages/${t.id}`)).status, 404, "a stranger can't");
  await new Promise((r) => setTimeout(r, 5));
  await ben.call("POST", `/api/messages/${t.id}`, { body: "third" });
  const back = (await ann.call("GET", "/api/messages")).data.threads.find((x) => x.id === t.id);
  assert.ok(back, "a new message brings it back"); assert.equal(back.unread, 1);
  assert.deepEqual((await ann.call("GET", `/api/messages/${t.id}`)).data.messages.map((m) => m.body), ["third"]);
});

test("messages: money from the wallet to the person in the conversation, with the PIN", async () => {
  const admin = await person({ admin: true }), ann = await person(), ben = await person();
  assert.equal((await admin.call("POST", `/api/admin/wallet/${ann.id}/adjust`, { amount: 3000, note: "test" })).status, 200);
  const t = (await ann.call("POST", "/api/messages/start", { to: emailOf(ben.id) })).data;
  assert.equal((await ann.call("POST", `/api/messages/${t.id}/money`, { amount: 500, pin: "2580" })).status, 409, "PIN first");
  assert.equal((await ann.call("POST", "/api/wallet/pin", { pin: "2580" })).status, 200);
  assert.equal((await ann.call("POST", `/api/messages/${t.id}/money`, { amount: 500, pin: "0000" })).status, 403, "wrong PIN");
  const r = await ann.call("POST", `/api/messages/${t.id}/money`, { amount: 500, note: "Books", pin: "2580" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.balance, 2500);
  assert.deepEqual(r.data.message.file, { kind: "money", amount: 500, ref: r.data.message.file.ref });
  assert.equal(r.data.message.body, "Books");
  assert.equal((await ben.call("GET", "/api/wallet")).data.balance, 500);
  const seen = (await ben.call("GET", `/api/messages/${t.id}`)).data.messages.at(-1);
  assert.equal(seen.file.kind, "money"); assert.equal(seen.file.amount, 500);
  assert.match((await ben.call("GET", "/api/messages")).data.threads.find((x) => x.id === t.id).last, /₦500/);
  assert.equal((await ann.call("POST", `/api/messages/${t.id}/money`, { amount: 99999, pin: "2580" })).status, 402, "not enough");
  // not to "the Simrah team"; an administrator can pay the person in the team conversation
  const team = (await ann.call("POST", "/api/messages/start", { team: true })).data;
  assert.equal((await ann.call("POST", `/api/messages/${team.id}/money`, { amount: 100, pin: "2580" })).status, 400);
  const eve = await person();
  assert.equal((await eve.call("POST", `/api/messages/${t.id}/money`, { amount: 100, pin: "2580" })).status, 404);
});

test("thesis: the simulated-data statement is asked for once, in Chapter Three", () => {
  const src = read("src/researchWriter.js");
  assert.match(src, /If this is Chapter Three \(the methodology\), state once/);
  assert.match(src, /In every other chapter do not repeat that statement/);
  assert.doesNotMatch(src, /including that the data are simulated/);
  const ui = read("public/js/views/messages.js") + read("public/js/simchat/conversation.js");
  for (const s of ["Delete conversation", "Share from Simrah Docs", "Share or send", "/money`", "officeBlob", "toPdf"]) assert.ok(ui.includes(s), s);
});
