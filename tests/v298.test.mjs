// v2.98: the outbox, alerts that open and close, email to people and their say in it, Friday and Sunday, tokens per credit.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import { createServer } from "node:http";
import { mkdtempSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/* ---------- a stand-in mail server ---------- */
const MAIL = { got: [], mode: "ok" };
const smtp = net.createServer((s) => {
  let data = false, buf = "", to = ""; s.write("220 hi\r\n"); s.on("error", () => {});
  s.on("data", (d) => {
    buf += d;
    for (;;) {
      if (data) { const i = buf.indexOf("\r\n.\r\n"); if (i < 0) return; const raw = buf.slice(0, i); buf = buf.slice(i + 5); data = false; MAIL.got.push(read(raw, to)); s.write("250 ok\r\n"); continue; }
      const i = buf.indexOf("\r\n"); if (i < 0) return; const l = buf.slice(0, i); buf = buf.slice(i + 2);
      if (/^MAIL/.test(l) && MAIL.mode === "busy") s.write("451 try later\r\n");
      else if (/^RCPT/.test(l)) { to = l.slice(9, -1); s.write(to.startsWith("nobody") ? "550 no such user\r\n" : "250 ok\r\n"); }
      else if (l === "DATA") { data = true; s.write("354 go\r\n"); } else if (l === "QUIT") s.end("221 bye\r\n"); else s.write("250 ok\r\n");
    }
  });
});
const b64 = (x) => Buffer.from(x.replace(/\s/g, ""), "base64").toString("utf8");
function read(raw, to) {
  const head = raw.slice(0, raw.indexOf("\r\n\r\n")), part = (t) => { const m = new RegExp(`Content-Type: ${t}; charset=utf-8\\r\\nContent-Transfer-Encoding: base64\\r\\n\\r\\n([A-Za-z0-9+/=\\r\\n]+)`).exec(raw); return m ? b64(m[1]) : ""; };
  const s = /^Subject: (.*)$/m.exec(head)?.[1].trim() || "", e = /^=\?UTF-8\?B\?(.*)\?=$/.exec(s);
  return { to, head, subject: e ? b64(e[1]) : s, text: part("text/plain"), html: part("text/html") };
}
await new Promise((ok) => smtp.listen(0, "127.0.0.1", ok));
const dataDir = mkdtempSync(join(tmpdir(), "simrah-v298-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "", SMTP_HOST: "127.0.0.1", SMTP_PORT: String(smtp.address().port), SMTP_SECURE: "none", SMTP_USER: "", MAIL_FROM: "Simrah <simrah@example.com>", APP_ORIGIN: "https://study.example.com", PORT: "0", HOST: "127.0.0.1" });
const { handle } = await import("../src/app.js"), { openDatabase, db } = await import("../src/db.js"), { createInvite } = await import("../src/auth.js");
const box = await import("../src/notify/outbox.js"), notices = await import("../src/notify/notices.js"), greet = await import("../src/greetings.js"), inc = await import("../src/notify/incidents.js"), daily = await import("../src/notify/daily.js"), { notifyUser } = await import("../src/inbox.js"), { alertAdmins } = await import("../src/notify/alerts.js"), passes = await import("../src/passes.js"), { letter } = await import("../src/notify/letter.js"), { putSetting } = await import("../src/settings.js");
let srv, base, boss, aisha, john, plainOne;
const O = "https://study.example.com", settle = (ms = 120) => new Promise((r) => setTimeout(r, ms));
const until = async (f) => { for (let i = 0; i < 60; i++) { const v = f(); if (v) return v; await settle(50); } return f(); };
const last = (to) => MAIL.got.filter((m) => m.to === to).at(-1);
async function person(email, name, role = "student", religion = "") {
  db.run("DELETE FROM auth_attempts");
  const r = await fetch(base + "/api/auth/signup", { method: "POST", headers: { "content-type": "application/json", origin: O }, body: JSON.stringify({ email, name, password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) }) });
  assert.equal(r.status, 200); const cookie = r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  db.run("UPDATE users SET role=?, profile=?, timezone='Africa/Lagos' WHERE email=?", role, JSON.stringify({ role: "university", religion, onboarded: true }), email);
  const id = db.get("SELECT id FROM users WHERE email=?", email).id;
  return { id, email, call: async (method, path, body) => { const x = await fetch(base + path, { method, headers: { cookie, origin: O, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: x.status, body: await x.json().catch(() => null) }; } };
}
before(async () => {
  openDatabase(); srv = createServer(handle); await new Promise((r) => srv.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${srv.address().port}`;
  boss = await person("boss@example.com", "Musa Admin", "admin"); aisha = await person("aisha@example.com", "Aisha Bello", "student", "islam"); john = await person("john@example.com", "John Okoro", "student", "christianity"); plainOne = await person("sam@example.com", "Sam Ade");
  await settle(500); MAIL.got.length = 0;
});
after(() => { srv.close(); smtp.close(); rmSync(dataDir, { recursive: true, force: true }); });

test("the outbox sends once, waits when the server is busy, gives up on a bad address, and drops what is too late", async () => {
  assert.ok(box.queueMail({ to: "a@example.com", subject: "One", text: "x", dedupe: "k1" })); assert.equal(box.queueMail({ to: "a@example.com", subject: "One", text: "x", dedupe: "k1" }), null);
  assert.equal((await box.runOutbox()).sent, 1); assert.equal(MAIL.got.length, 1);
  MAIL.mode = "busy"; const id = box.queueMail({ to: "b@example.com", subject: "Later", text: "x" }); await box.runOutbox(); MAIL.mode = "ok";
  let r = db.get("SELECT * FROM mail_outbox WHERE id=?", id); assert.equal(r.status, "queued"); assert.ok(r.next_at > new Date().toISOString()); assert.match(r.error, /451/);
  assert.equal((await box.runOutbox()).sent, 0); box.retryAll(); assert.equal((await box.runOutbox()).sent, 1);
  const bad = box.queueMail({ to: "nobody@example.com", subject: "x", text: "x" }); await box.runOutbox(); assert.equal(db.get("SELECT status FROM mail_outbox WHERE id=?", bad).status, "failed");
  const late = box.queueMail({ to: "c@example.com", subject: "Friday", text: "x", expiresIn: 1 }); await settle(10); await box.runOutbox(); assert.equal(db.get("SELECT status FROM mail_outbox WHERE id=?", late).status, "expired");
  assert.ok(!MAIL.got.some((m) => m.to === "c@example.com")); assert.equal(box.queueMail({ to: "x@example.com\r\nBcc: y@example.com", subject: "x" }), null);
});
test("never more than the hourly limit", async () => {
  box.saveMailSettings({ perHour: Math.max(10, box.sentLastHour() + 2) });
  const room = box.roomNow(); for (let i = 0; i < room + 3; i++) box.queueMail({ to: `n${i}@example.com`, subject: "n", text: "x" });
  await box.runOutbox(); assert.equal(box.roomNow(), 0); assert.equal(db.get("SELECT COUNT(*) n FROM mail_outbox WHERE status='queued'").n, 3);
  box.saveMailSettings({ perHour: 5000 }); await box.runOutbox(); assert.throws(() => box.saveMailSettings({ perHour: 1 })); assert.throws(() => box.saveMailSettings({ alertsTo: "not-an-address" }));
});
test("administrators and extra addresses get alerts, and one that can't go now is kept", async () => {
  box.saveMailSettings({ alertsTo: "ops@example.com, BOSS@example.com" }); MAIL.got.length = 0;
  await alertAdmins("error", { title: "Something broke", lines: ["Details"], href: "/admin/live" });
  assert.deepEqual(MAIL.got.map((m) => m.to).sort(), ["boss@example.com", "ops@example.com"]); assert.match(MAIL.got[0].subject, /^\[Simrah Admin\] System error: Something broke/);
  MAIL.mode = "busy"; await alertAdmins("error", { title: "Second", lines: ["x"] }); MAIL.mode = "ok"; box.retryAll(); await box.runOutbox(); assert.match(last("ops@example.com").subject, /Second/);
});
test("an incident is announced once, not repeated, and closed when it's over", async () => {
  MAIL.got.length = 0; const item = (n) => [{ level: "warn", title: `${n} payments didn't go through this week`, detail: "d", href: "/admin/settings" }, { level: "info", title: "Quiet", detail: "" }];
  await inc.watch(item(1)); await inc.watch(item(2)); assert.equal(MAIL.got.filter((m) => m.to === "boss@example.com").length, 1); assert.equal(inc.openIncidents().length, 1);
  db.run("UPDATE incidents SET told_at='2020-01-01T00:00:00Z'"); await inc.watch(item(3)); assert.match(last("boss@example.com").subject, /Still going on/);
  await inc.watch([]); assert.equal(inc.openIncidents().length, 1); await inc.watch([]); assert.equal(inc.openIncidents().length, 0); assert.match(last("boss@example.com").subject, /Resolved: Over/);
});
test("three failures in a row raise the alarm in the app, and it closes when mail works", async () => {
  MAIL.mode = "busy"; for (let i = 0; i < 3; i++) await box.sendOrQueue({ to: "z@example.com", subject: "z", text: "z" });
  assert.ok(await until(() => inc.openIncidents().some((i) => i.key === "mail"))); assert.ok(await until(() => db.get("SELECT 1 FROM notifications WHERE user_id=? AND title LIKE '%Email isn''t going out%'", boss.id)));
  MAIL.mode = "ok"; box.retryAll(); await box.runOutbox(); assert.ok(await until(() => !inc.openIncidents().some((i) => i.key === "mail")));
});
test("after a crash or an update, the next start says so once", async () => {
  await inc.announceStart(); await settle(); MAIL.got.length = 0; const f = join(dataDir, "last-crash.json"); writeFileSync(f, JSON.stringify({ at: "2026-12-01T10:00:00Z", message: "boom", where: "x.js:1" }));
  putSetting("alertVersion", "2.90.0"); await inc.announceStart();
  const s = MAIL.got.filter((m) => m.to === "boss@example.com").map((m) => m.subject).join("|"); assert.match(s, /stopped by accident/); assert.match(s, /is running/); assert.ok(!existsSync(f));
  MAIL.got.length = 0; await inc.announceStart(); assert.equal(MAIL.got.length, 0);
});
test("the morning summary goes once a day, between 7 and noon", async () => {
  MAIL.got.length = 0; assert.equal(await daily.runDaily(new Date("2026-12-23T04:00:00Z")), false); assert.equal(await daily.runDaily(new Date("2026-12-23T06:05:00Z")), true); assert.equal(await daily.runDaily(new Date("2026-12-23T07:05:00Z")), false);
  assert.match(last("boss@example.com").html, /New people/);
});
test("money and support news is emailed at once; Reset & Rise never is", async () => {
  MAIL.got.length = 0; await notifyUser(aisha.id, { kind: "wallet", title: "💰 ₦500 received", body: "From John", url: "/wallet" }); await until(() => last(aisha.email));
  assert.equal(last(aisha.email).subject, "₦500 received"); assert.match(last(aisha.email).text, /example\.com\/wallet/);
  await notifyUser(aisha.id, { kind: "recovery", title: "Your private space is ready", body: "x" }); await notifyUser(aisha.id, { kind: "billing", title: "Own email", body: "x" }, { email: false }); await settle(); assert.equal(MAIL.got.filter((m) => m.to === aisha.email).length, 1);
});
test("unread messages become one email, not while the person is here, not twice, and not if they said no", async () => {
  MAIL.got.length = 0; const old = (m) => new Date(Date.now() - m * 60_000).toISOString();
  const msg = async (who, t) => { const n = await notifyUser(who.id, { kind: "message", title: `💬 ${t}`, body: "Are you there?", url: `/messages/${t}` }); db.run("UPDATE notifications SET created_at=? WHERE id=?", old(20), n.id); };
  await msg(aisha, "Ben"); await msg(aisha, "Chi"); db.run("UPDATE users SET last_seen=? WHERE id=?", old(1), aisha.id); assert.equal(notices.runNotices().queued, 0);
  db.run("UPDATE users SET last_seen=? WHERE id=?", old(60), aisha.id); assert.equal(notices.runNotices().queued, 1); await box.runOutbox();
  const m = last(aisha.email); assert.equal(m.subject, "You have 2 unread conversations"); assert.match(m.head, /List-Unsubscribe: <https:/); assert.match(m.head, /One-Click/); await msg(aisha, "Dan"); assert.equal(notices.runNotices().queued, 0);
  notices.setMailPrefs(john.id, { messages: false }); db.run("UPDATE users SET last_seen=? WHERE id=?", old(60), john.id); await msg(john, "Ben"); assert.equal(notices.runNotices().queued, 0);
});
test("the unsubscribe link: opening changes nothing, one click stops that kind, a forged link is refused", async () => {
  const link = notices.prefsLink(aisha.id, "greetings").replace(O, base), on = () => notices.mailPrefs(db.get("SELECT notify FROM users WHERE id=?", aisha.id));
  const page = await (await fetch(link)).text(); assert.match(page, /Friday and Sunday/); assert.equal(on().greetings, true);
  assert.equal((await fetch(link, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "List-Unsubscribe=One-Click" })).status, 200); assert.equal(on().greetings, false); assert.equal(on().news, true);
  await fetch(link, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "save=1&news=1&greetings=1" }); assert.deepEqual([on().greetings, on().news, on().winback], [true, true, false]);
  assert.equal((await fetch(link.replace(/t=.../, "t=AAA"))).status, 400); assert.equal((await fetch(link.replace(aisha.id, john.id), { method: "POST" })).status, 400);
  await aisha.call("PUT", "/api/me/emails", { winback: true }); assert.equal(on().winback, true);
});
test("Friday and Sunday: the right people, the right time, once, and new words each week", async () => {
  MAIL.got.length = 0; const at = (s) => greet.runGreetings(new Date(s)); // Lagos is UTC+1; 25 December 2026 is a Friday
  assert.deepEqual(await at("2026-12-25T07:59:00Z"), { sent: 0, mailed: 0 }); assert.deepEqual(await at("2026-12-25T08:00:00Z"), { sent: 1, mailed: 1 }); assert.equal((await at("2026-12-25T08:01:00Z")).sent, 0);
  assert.equal((await at("2026-12-25T11:00:00Z")).sent, 1); assert.equal((await at("2026-12-27T06:00:00Z")).sent, 1); assert.equal((await at("2026-12-28T08:00:00Z")).sent, 0); await box.runOutbox();
  const a = MAIL.got.filter((m) => m.to === aisha.email).map((m) => m.subject), j = MAIL.got.filter((m) => m.to === john.email); assert.equal(a.length, 2); assert.ok(a.includes("Jumu'at Mubarak, Aisha")); assert.equal(j.length, 1); assert.match(j[0].html, /King James Version/); assert.ok(!MAIL.got.some((m) => m.to === plainOne.email));
  assert.equal(db.get("SELECT COUNT(*) n FROM notifications WHERE user_id=? AND kind='greeting'", aisha.id).n, 2);
  const u = { name: "Aisha" }; const year = (k, d0) => new Set(Array.from({ length: 20 }, (_, i) => { const d = new Date(d0); d.setUTCDate(d.getUTCDate() + i * 7); return greet.greeting(k, d.toISOString().slice(0, 10), u).lines.map((l) => l.scripture || "").join("") || greet.greeting(k, d.toISOString().slice(0, 10), u).app; })).size;
  assert.deepEqual([year("friday", "2026-12-25"), year("sunday", "2026-12-27"), year("jumuah", "2026-12-25")], [20, 20, 20]);
  for (let i = 0; i < 60; i++) for (const k of ["friday", "jumuah", "sunday"]) { const d = new Date(k === "sunday" ? "2026-12-27" : "2026-12-25"); d.setUTCDate(d.getUTCDate() + i * 7); const m = greet.greetingMail(k, d.toISOString().slice(0, 10), u); assert.ok(!/undefined|null|\{name\}/.test(m.html + m.text), `${k} ${i}`); }
});
test("the administrator's own words are used once; switched off means nothing goes", async () => {
  const next = greet.nextDate("jumuah"); const r = await boss.call("PUT", "/api/admin/greetings", { jumuah: { own: { title: "Eid is near", text: "Hello {name}" } }, sunday: { on: false } }); assert.equal(r.status, 200);
  assert.equal(greet.greeting("jumuah", next, { name: "Aisha B" }).title, "Eid is near"); const w = new Date(`${next}T12:00:00Z`); w.setUTCDate(w.getUTCDate() + 7); assert.match(greet.greeting("jumuah", w.toISOString().slice(0, 10), { name: "Aisha B" }).title, /Mubarak/);
  assert.equal((await greet.runGreetings(new Date("2027-01-03T06:00:00Z"))).sent, 0); assert.equal((await boss.call("PUT", "/api/admin/greetings", { friday: { time: "25:00" } })).status, 400); assert.equal((await aisha.call("GET", "/api/admin/greetings")).status, 403);
});
test("an administrator writes to one person: email, app, history; unfinished text is stopped", async () => {
  MAIL.got.length = 0; box.saveMailSettings({ replyTo: "help@example.com" });
  assert.equal((await boss.call("POST", "/api/admin/emails/send", { to: aisha.id, subject: "About your payment", body: "Hello {name},\n\n[Say what you found, the amount and the date.]" })).status, 400);
  const r = await boss.call("POST", "/api/admin/emails/send", { to: aisha.id, subject: "It's fixed", body: "Hello {name},\n\nTwo things:\n- one <b>\n- two", link: "/wallet" }); assert.equal(r.body.status, "sent"); assert.equal(r.body.history[0].subject, "It's fixed");
  const m = last(aisha.email); assert.match(m.text, /Hello Aisha,/); assert.match(m.html, /one &lt;b&gt;/); assert.match(m.head, /Reply-To: help@example\.com/); assert.ok(db.get("SELECT 1 FROM notifications WHERE user_id=? AND title='It''s fixed'", aisha.id));
  assert.equal((await aisha.call("POST", "/api/admin/emails/send", { to: john.id, subject: "Hi", body: "Hello there" })).status, 403); assert.equal((await boss.call("GET", "/api/admin/emails/people?q=ais")).body.people[0].id, aisha.id);
});
test("tokens per AI credit fills the passes, and nobody's tokens change", async () => {
  const was = passes.passSettings().packs.learn; let r = await boss.call("PUT", "/api/admin/passes", { rate: { learn: 1000 }, fill: true }); assert.equal(r.status, 200);
  const now = passes.passSettings(); assert.equal(now.rate.learn, 1000); assert.equal(now.packs.learn[0].tokens, was[0].price * 1000); assert.equal(now.packs.learn[1].tokens, was[1].tokens * 2); assert.deepEqual(now.packs.research, passes.passSettings().packs.research); assert.ok(now.maxHold >= now.packs.learn[2].tokens);
  r = await boss.call("PUT", "/api/admin/passes", { rate: { learn: 700 }, fill: false }); assert.equal(passes.passSettings().packs.learn[0].tokens, was[0].price * 1000); assert.equal((await boss.call("PUT", "/api/admin/passes", { rate: { learn: 5 } })).status, 400);
});
test("every look of the letter escapes what people typed", () => { for (const tone of ["navy", "alert", "success", "message", "jumuah", "fajr", "sunday"]) { const h = letter({ title: "<script>", tone, lines: ["<img>", { quote: "<b>", from: "<i>" }, { list: ["<u>"] }, { scripture: "<s>", ref: "<r>" }], facts: [["<k>", "<v>"]] }); assert.ok(!/<script>|<b>|<i>|<u>|<s>|<r>|<k>|<v>/.test(h), tone); } });
