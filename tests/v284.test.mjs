// v2.84.0: Simrah stickers in Messages and in her own chat replies.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0);
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v284-"));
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

test("stickers: every sticker has its picture, made from Simrah's portrait", async () => {
  const { STICKERS, STICKER_IDS } = await import("../public/js/stickers.js");
  assert.ok(STICKERS.length >= 16); assert.equal(STICKER_IDS.size, STICKERS.length, "ids are unique");
  for (const s of STICKERS) {
    const b = readFileSync(new URL(`../public/brand/stickers/${s.id}.webp`, import.meta.url));
    assert.equal(b.subarray(0, 4).toString(), "RIFF"); assert.equal(b.subarray(8, 12).toString(), "WEBP", s.id);
    assert.ok(b.length < 80_000, `${s.id} is small enough for mobile data`);
    assert.ok(s.text && s.emoji);
  }
  const res = await fetch(`${base}/brand/stickers/thanks.webp?v=2`);
  assert.equal(res.status, 200); assert.match(res.headers.get("content-type") || "", /webp/);
});

test("stickers: sent in Messages, shown to the other person, unknown ones refused", async () => {
  const ann = await person(), ben = await person();
  const t = (await ann.call("POST", "/api/messages/start", { to: emailOf(ben.id) })).data;
  const r = await ann.call("POST", `/api/messages/${t.id}`, { sticker: "thanks" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.deepEqual(r.data.message.file, { kind: "sticker", id: "thanks", name: "Thank you", url: "/brand/stickers/thanks.webp?v=2" });
  assert.equal(r.data.message.body, "");
  assert.equal((await ann.call("POST", `/api/messages/${t.id}`, { sticker: "../../etc" })).status, 400);
  assert.equal((await ann.call("POST", `/api/messages/${t.id}`, { sticker: "nope" })).status, 400);
  const seen = (await ben.call("GET", `/api/messages/${t.id}`)).data.messages.at(-1);
  assert.equal(seen.file.kind, "sticker"); assert.equal(seen.file.id, "thanks");
  assert.match((await ben.call("GET", "/api/messages")).data.threads.find((x) => x.id === t.id).last, /Simrah sticker: Thank you/);
  assert.equal((await ben.call.fetch("/api/messages/f/thanks")).status, 404, "a sticker isn't a stored file");
  // with words too
  const both = await ann.call("POST", `/api/messages/${t.id}`, { sticker: "congrats", body: "You passed!" });
  assert.equal(both.data.message.body, "You passed!");
});

test("stickers: Simrah is told when (and when not) to use one in her replies, and the chat shows them", () => {
  const vis = read("src/chatVisuals.js"), ui = read("public/js/chat/visuals.js");
  assert.match(vis, /\[\[sticker: id\]\]/); assert.match(vis, /Never in serious, sad, medical/);
  assert.match(ui, /sticker\\s\*:/); assert.match(ui, /ch-sticker/);
  assert.match(read("public/js/simchat/conversation.js"), /Simrah stickers/);
});

test("notifications: a message reaches the bell once per conversation, refreshed by newer ones, cleared on opening; push is offered", async () => {
  const ann = await person(), ben = await person();
  const t = (await ann.call("POST", "/api/messages/start", { to: emailOf(ben.id) })).data;
  await ann.call("POST", `/api/messages/${t.id}`, { body: "first" });
  const mine = () => db.all("SELECT * FROM notifications WHERE user_id=? AND kind='message'", ben.id);
  assert.equal(mine().length, 1, "the first message makes a bell entry");
  assert.equal(mine()[0].body, "first"); assert.equal(mine()[0].url, `/messages/${t.id}`);
  // not silent for three minutes any more: later messages update the entry (and would push again)
  await ann.call("POST", `/api/messages/${t.id}`, { body: "second" });
  assert.equal(mine().length, 1); assert.equal(mine()[0].body, "second");
  assert.equal((await ben.call("GET", "/api/notifications/count")).data.unread, 1);
  // opening the conversation clears it; the next message makes a fresh one
  await ben.call("GET", `/api/messages/${t.id}`);
  assert.equal((await ben.call("GET", "/api/notifications/count")).data.unread, 0);
  await ann.call("POST", `/api/messages/${t.id}`, { body: "third" });
  assert.equal(mine().length, 2); assert.equal((await ben.call("GET", "/api/notifications/count")).data.unread, 1);
  // a sticker and a file say what they are
  await ann.call("POST", `/api/messages/${t.id}`, { sticker: "hello" });
  assert.match(mine().find((n) => !n.read_at).body, /Simrah sticker: Hello/);
  // phone notifications: offered (with the key) until this person turns them on
  const list = (await ben.call("GET", "/api/messages")).data;
  assert.equal(list.push.on, false); assert.ok(list.push.key.length > 60);
  // a device registered by this person makes the message push (the push service is stubbed by recording the call)
  db.run("INSERT INTO push_subs (endpoint, user_id, p256dh, auth, created_at) VALUES (?,?,?,?,?)", "https://push.example/x", ben.id, "p".repeat(87), "a".repeat(22), new Date().toISOString());
  db.run("UPDATE users SET notify=? WHERE id=?", JSON.stringify({ push: true }), ben.id);
  assert.equal((await ben.call("GET", "/api/messages")).data.push.on, true);
  // the team reaches every administrator
  const admin = await person({ admin: true });
  const team = (await ben.call("POST", "/api/messages/start", { team: true })).data;
  await ben.call("POST", `/api/messages/${team.id}`, { body: "Help please" });
  assert.ok(db.get("SELECT 1 FROM notifications WHERE user_id=? AND kind='message' AND url=?", admin.id, `/messages/${team.id}`));
  await admin.call("POST", `/api/messages/${team.id}`, { body: "On it" });
  assert.match(db.get("SELECT title FROM notifications WHERE user_id=? AND kind='message' ORDER BY created_at DESC", ben.id).title, /team replied/);
  const main = read("public/js/main.js");
  assert.match(main, /watchMessages/); assert.match(main, /msg-banner/);
  assert.match(read("public/js/views/messages.js"), /Get notified of new messages/);
});
