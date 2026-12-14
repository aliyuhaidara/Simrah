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
  const res = await fetch(`${base}/brand/stickers/thanks.webp?v=1`);
  assert.equal(res.status, 200); assert.match(res.headers.get("content-type") || "", /webp/);
});

test("stickers: sent in Messages, shown to the other person, unknown ones refused", async () => {
  const ann = await person(), ben = await person();
  const t = (await ann.call("POST", "/api/messages/start", { to: emailOf(ben.id) })).data;
  const r = await ann.call("POST", `/api/messages/${t.id}`, { sticker: "thanks" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.deepEqual(r.data.message.file, { kind: "sticker", id: "thanks", name: "Thank you", url: "/brand/stickers/thanks.webp?v=1" });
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
  assert.match(read("public/js/views/messages.js"), /Simrah stickers/);
});
