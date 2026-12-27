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
  assert.match(n.url, /^\/admin\/alerts\/al_/, "the bell opens the full details in the app"); // v3.4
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

test("the wallet: top up once, PIN, send to a Simrah user, pay a bill with refund, limits and admin hold", async () => {
  const W = await import("../src/wallet.js");
  const paid = new Set();
  W.setWalletPaystack(async (method, path, body) => {
    if (path === "/transaction/initialize") return { authorization_url: `https://checkout.paystack.test/${body.reference}` };
    if (path.startsWith("/transaction/verify/")) { const ref = decodeURIComponent(path.split("/").pop()); return paid.has(ref) ? { status: "success", amount: 500000, channel: "card" } : { status: "abandoned" }; }
    if (path.startsWith("/bank")) return [{ code: "058", name: "GTBank" }];
    throw new Error("unexpected " + path);
  });
  const a = await person(), b = await person(), admin = await person({ admin: true });
  const v0 = await a.call("GET", "/api/wallet");
  assert.equal(v0.status, 200); assert.equal(v0.data.balance, 0); assert.equal(v0.data.hasPin, false);
  const t = await a.call("POST", "/api/wallet/topup", { amount: 5000 });
  assert.equal(t.status, 200, JSON.stringify(t.data)); assert.match(t.data.url, /checkout\.paystack/);
  assert.equal((await a.call("GET", `/api/wallet/topup/${t.data.reference}`)).data.status, "abandoned");
  paid.add(t.data.reference);
  assert.equal((await a.call("GET", `/api/wallet/topup/${t.data.reference}`)).data.balance, 5000);
  // the webhook reporting it again credits nothing more
  const { handleEvent } = await import("../src/paystack.js");
  await handleEvent({ event: "charge.success", data: { reference: t.data.reference } });
  assert.equal((await a.call("GET", "/api/wallet")).data.balance, 5000);
  assert.equal((await b.call("GET", `/api/wallet/topup/${t.data.reference}`)).status, 404, "someone else's top-up");
  // PIN
  assert.equal((await a.call("POST", "/api/wallet/send", { to: "x@y.z", amount: 100, pin: "1357" })).status, 404, "no such person first");
  assert.equal((await a.call("POST", "/api/wallet/pin", { pin: "1234" })).status, 400, "too easy");
  assert.equal((await a.call("POST", "/api/wallet/pin", { pin: "2580" })).status, 200);
  const bEmail = db.get("SELECT email FROM users WHERE id=?", b.id).email;
  const look = await a.call("GET", `/api/wallet/lookup?to=${encodeURIComponent(bEmail)}`);
  assert.equal(look.status, 200); assert.match(look.data.email, /•/);
  assert.equal((await a.call("POST", "/api/wallet/send", { to: bEmail, amount: 1500, pin: "0000" })).status, 403, "wrong PIN");
  const sent = await a.call("POST", "/api/wallet/send", { to: bEmail, amount: 1500, note: "For lunch", pin: "2580" });
  assert.equal(sent.status, 200, JSON.stringify(sent.data)); assert.equal(sent.data.balance, 3500);
  const bv = (await b.call("GET", "/api/wallet")).data;
  assert.equal(bv.balance, 1500); assert.equal(bv.history[0].kind, "receive");
  assert.ok(db.get("SELECT 1 FROM notifications WHERE user_id=? AND kind='wallet'", b.id), "the receiver is told in the bell");
  assert.equal((await a.call("POST", "/api/wallet/send", { to: bEmail, amount: 99999, pin: "2580" })).status, 402, "not enough money");
  // a transfer that can't be delivered is refunded straight into the wallet
  const { config } = await import("../src/config.js");
  const keep = config.paystack?.secretKey; config.paystack = { ...(config.paystack || {}), secretKey: "sk_test_x" };
  const N = await import("../src/simrahNext.js");
  N.setPaystackCall(async (method, path) => { if (path.startsWith("/bank/resolve")) return { account_name: "AMINA BELLO" }; throw new Error("Transfers are down"); });
  const q = await a.call("POST", "/api/wallet/quote", { kind: "transfer", account: "0123456789", bank: "058", amount: 1000 });
  assert.equal(q.status, 200, JSON.stringify(q.data)); assert.equal(q.data.quote.name, "AMINA BELLO");
  const tr = await a.call("POST", "/api/wallet/pay", { kind: "transfer", account: "0123456789", bank: "058", amount: 1000, pin: "2580", confirm: true });
  assert.equal(tr.status, 200, JSON.stringify(tr.data)); assert.equal(tr.data.refunded, true);
  const hist = (await a.call("GET", "/api/wallet")).data;
  assert.equal(hist.balance, 3500, "the money came back");
  assert.deepEqual(hist.history.slice(0, 2).map((x) => x.kind), ["refund", "bank"]);
  config.paystack.secretKey = keep;
  // admin: hold, adjust
  assert.equal((await a.call("GET", "/api/admin/wallet")).status, 403);
  await admin.call("POST", `/api/admin/wallet/${a.id}/freeze`, { frozen: true });
  assert.equal((await a.call("POST", "/api/wallet/send", { to: bEmail, amount: 100, pin: "2580" })).status, 423);
  await admin.call("POST", `/api/admin/wallet/${a.id}/freeze`, { frozen: false });
  assert.equal((await admin.call("POST", `/api/admin/wallet/${a.id}/adjust`, { amount: 200 })).status, 400, "a reason is required");
  assert.equal((await admin.call("POST", `/api/admin/wallet/${a.id}/adjust`, { amount: 200, note: "Goodwill credit" })).status, 200);
  const ad = (await admin.call("GET", "/api/admin/wallet")).data;
  assert.ok(ad.totals.wallets >= 2); assert.ok(ad.recent.some((x) => x.kind === "adjust"));
  // the limits are the administrator's
  await admin.call("PUT", "/api/admin/wallet", { maxSend: 100 });
  assert.equal((await a.call("POST", "/api/wallet/send", { to: bEmail, amount: 150, pin: "2580" })).status, 400);
  // five wrong PINs lock spending
  for (let i = 0; i < 5; i++) await a.call("POST", "/api/wallet/send", { to: bEmail, amount: 60, pin: "9999" });
  assert.equal((await a.call("POST", "/api/wallet/send", { to: bEmail, amount: 60, pin: "2580" })).status, 423);
});

test("messages: people find each other by exact email, talk, block, report; the Simrah team answers; admins see reports", async () => {
  const ann = await person(), ben = await person(), boss = await person({ admin: true });
  const benEmail = db.get("SELECT email FROM users WHERE id=?", ben.id).email;
  const missing = await ann.call("POST", "/api/messages/start", { to: "nobody-here@example.com" });
  assert.equal(missing.status, 404);
  const t = await ann.call("POST", "/api/messages/start", { to: benEmail.toUpperCase() });
  assert.equal(t.status, 200, JSON.stringify(t.data));
  const again = await ben.call("POST", "/api/messages/start", { to: db.get("SELECT email FROM users WHERE id=?", ann.id).email });
  assert.equal(again.data.id, t.data.id, "one conversation per pair");
  const sent = await ann.call("POST", `/api/messages/${t.data.id}`, { body: "Hello Ben" });
  assert.equal(sent.status, 200, JSON.stringify(sent.data));
  assert.equal((await ann.call("POST", `/api/messages/${t.data.id}`, { body: "   " })).status, 400);
  assert.equal((await ben.call("GET", "/api/messages/unread")).data.n, 1);
  assert.ok(db.get("SELECT 1 FROM notifications WHERE user_id=? AND kind='message'", ben.id), "Ben gets a bell notification");
  const read = await ben.call("GET", `/api/messages/${t.data.id}`);
  assert.equal(read.data.messages[0].body, "Hello Ben");
  assert.equal((await ben.call("GET", "/api/messages/unread")).data.n, 0);
  // strangers can't read it
  const eve = await person();
  assert.equal((await eve.call("GET", `/api/messages/${t.data.id}`)).status, 404);
  // report reaches the administrators
  const rep = await ben.call("POST", `/api/messages/m/${sent.data.message.id}/report`, { reason: "spam" });
  assert.equal(rep.status, 200, JSON.stringify(rep.data));
  const chats = await boss.call("GET", "/api/admin/chats");
  assert.equal(chats.status, 200);
  assert.ok(chats.data.reports?.length >= 1);
  // block stops new messages
  await ben.call("POST", "/api/messages/block", { userId: ann.id, blocked: true });
  assert.equal((await ann.call("POST", `/api/messages/${t.data.id}`, { body: "hi again" })).status, 403);
  // closed inbox
  await eve.call("PUT", "/api/messages/prefs", { open: false });
  assert.equal((await ann.call("POST", "/api/messages/start", { to: db.get("SELECT email FROM users WHERE id=?", eve.id).email })).status, 403);
  // the Simrah team
  const team = await ann.call("POST", "/api/messages/start", { team: true });
  assert.equal(team.data.other.team, true);
  await ann.call("POST", `/api/messages/${team.data.id}`, { body: "I need help with my wallet" });
  const inbox = await boss.call("GET", "/api/messages");
  const seen = inbox.data.threads.find((x) => x.id === team.data.id);
  assert.ok(seen && seen.unread === 1, "every administrator sees the team conversation");
  const reply = await boss.call("POST", `/api/messages/${team.data.id}`, { body: "On it" });
  assert.equal(reply.status, 200);
  const back = await ann.call("GET", `/api/messages/${team.data.id}`);
  assert.equal(back.data.messages.at(-1).team, true);
  // people-to-people off: the team still works
  await boss.call("PUT", "/api/admin/chats", { people: false });
  assert.equal((await eve.call("POST", "/api/messages/start", { to: benEmail })).status, 403);
  assert.equal((await eve.call("POST", "/api/messages/start", { team: true })).status, 200);
  await boss.call("PUT", "/api/admin/chats", { people: true });
});

test("the document template: no title in the header; the footer carries the Haidar line and the slogan, not 'Learn with Simrah'", async () => {
  const { headerBandXml, footerBandXml, SLOGAN } = await import("../public/js/docs/brand.js");
  assert.equal(SLOGAN, "Ask. Create. Done.");
  assert.doesNotMatch(headerBandXml("Resignation Letter - Head of IT", {}), /Resignation Letter/);
  const f = footerBandXml();
  assert.match(f, /Powered by Haidar IT Solutions/);
  assert.match(f, /Ask\. Create\. Done\./); assert.match(f, /Solve it right\. Live it well\./); // v3.0 the company's slogan beside Simrah's own
  assert.doesNotMatch(f, /Learn with Simrah/);
  assert.doesNotMatch(read("public/js/docs/imaging.js"), /Learn with Simrah/);
});
