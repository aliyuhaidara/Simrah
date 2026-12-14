// v2.81.0: real reminders from chat, admin alerts in the bell, research chat photos, messages between people, the wallet.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0);
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v2810-"));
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


test("a reminder set in chat is kept, moved, listed and sent as a notification even with Simrah Next routines off", async () => {
  const { call, id } = await person();
  const at = new Date(Date.now() + 3 * 3600_000).toISOString();
  const r = await call("POST", "/api/chat/reminders", { text: "Tell my wife to call her mum", at, tz: "Africa/Lagos" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.ok(r.data.id);
  assert.equal(r.data.push, false, "no phone is subscribed yet, so the chat offers to turn notifications on");
  // the past is refused, not silently scheduled
  const past = await call("POST", "/api/chat/reminders", { text: "too late", at: new Date(Date.now() - 3600_000).toISOString() });
  assert.equal(past.status, 400);
  // "adjust the time to 7:30" keeps the day and takes the new time (in the reminder's own time zone)
  const moved = await call("PUT", `/api/chat/reminders/${r.data.id}`, { time: "23:59" });
  assert.equal(moved.status, 200, JSON.stringify(moved.data));
  assert.match(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "2-digit", minute: "2-digit" }).format(new Date(moved.data.next_at)), /23:59/);
  const list = await call("GET", "/api/chat/reminders");
  assert.equal(list.data.list.length, 1);
  // repeating ones need a time
  const bad = await call("POST", "/api/chat/reminders", { text: "pray", days: [1, 2, 3, 4, 5] });
  assert.equal(bad.status, 400);
  const daily = await call("POST", "/api/chat/reminders", { text: "pray", days: [0, 1, 2, 3, 4, 5, 6], time: "06:30" });
  assert.equal(daily.status, 200);
  // delivery: due now, sent to the bell (the inbox also pushes to phones)
  db.run("UPDATE next_routines SET next_at=? WHERE id=?", new Date(Date.now() - 60_000).toISOString(), r.data.id);
  const { runRoutines } = await import("../src/simrahNext.js");
  const sent = [];
  assert.equal(await runRoutines(new Date(), { deliver: async (u, row) => { sent.push([u.id, row.text]); } }), 1);
  assert.deepEqual(sent, [[id, "Tell my wife to call her mum"]]);
  // and the default delivery writes an in-app notification
  db.run("UPDATE next_routines SET next_at=?, active=1 WHERE id=?", new Date(Date.now() - 60_000).toISOString(), r.data.id);
  await runRoutines(new Date());
  assert.ok(db.get("SELECT 1 FROM notifications WHERE user_id=? AND kind='reminder'", id), "the reminder is in the bell");
  // someone else can't move it
  const other = await person();
  assert.equal((await other.call("PUT", `/api/chat/reminders/${daily.data.id}`, { time: "07:00" })).status, 404);
});

test("the chat understands reminders said naturally, and moving the time", async () => {
  const R = await import("../public/js/chat/remind.js");
  const now = new Date("2026-12-14T13:00:00");
  const p = await R.reminderPlan("Simba, please remind me tomorrow morning at 8:00 a.m. to tell my wife to call her mum", now);
  assert.equal(p.text, "tell my wife to call her mum");
  assert.equal(new Date(p.at).getHours(), 8);
  assert.equal(new Date(p.at).getDate(), 15);
  assert.ok(R.isReminder("Simrah, could you remind me in 2 hours to call mum"));
  assert.ok(!R.isReminder("Please remember that I am a nurse"));
  assert.deepEqual(R.adjustAsk("Adjust the time to 7:30 a.m."), { time: "07:30" });
  assert.deepEqual(R.adjustAsk("make it 6pm instead"), { time: "18:00" });
  assert.equal(R.adjustAsk("make a presentation on malaria"), null);
  assert.ok(R.listAsk("my reminders"));
  const chat = read("public/js/views/chat.js");
  assert.match(chat, /case "remind":/);
  assert.match(read("src/routes/chat.js"), /remind \{text, when\}/);
});

test("admin alerts and incidents also arrive in each administrator's bell, even with no email set up", async () => {
  const a = await person({ admin: true });
  const { alertAdmins } = await import("../src/notify/alerts.js");
  assert.equal(await alertAdmins("error", { title: "The server hit an error", lines: ["GET /api/x failed"], href: "/admin/control" }), true);
  const n = db.get("SELECT * FROM notifications WHERE user_id=? AND kind='admin-error'", a.id);
  assert.ok(n, "the alert is in the bell");
  assert.match(n.title, /Server|error/i);
  assert.equal(n.url, "/admin/control");
  const bell = await a.call("GET", "/api/notifications");
  assert.ok(JSON.stringify(bell.data).includes("The server hit an error"));
  // a learner gets nothing
  const l = await person();
  assert.equal(db.get("SELECT COUNT(*) n FROM notifications WHERE user_id=? AND kind LIKE 'admin-%'", l.id).n, 0);
});

test("with the data saver on, pictures come from free sources instead of a refusal", async () => {
  const { call } = await person();
  assert.equal((await call("GET", "/api/chat/free-pictures?q=")).status, 400);
  const chat = read("public/js/views/chat.js");
  assert.match(chat, /\/api\/chat\/free-pictures/);
  assert.match(chat, /ch-pics/);
  assert.doesNotMatch(read("src/simrahNext.js"), /no tables or images/);
});
