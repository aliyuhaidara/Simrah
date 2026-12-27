// v0.3.1: study timetable, calendar feed, optional reminders by Web Push and email.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createDecipheriv, createECDH, hkdfSync, randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer as createTcp } from "node:net";
import { createServer as createHttp } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v031-"));
process.env.DATA_DIR = dataDir;
process.env.AI_PROVIDER = "";

// A fake SMTP server that records messages.
const mails = [];
const smtp = createTcp((sock) => {
  let data = false, body = "", buf = "";
  sock.write("220 test ESMTP\r\n");
  sock.on("data", (d) => {
    buf += d.toString();
    let i;
    while ((i = buf.indexOf("\r\n")) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 2);
      if (data) {
        if (line === ".") { data = false; mails.push(body); body = ""; sock.write("250 queued\r\n"); } else body += line + "\r\n";
        continue;
      }
      if (/^EHLO/i.test(line)) sock.write("250-test\r\n250 AUTH PLAIN LOGIN\r\n");
      else if (/^AUTH PLAIN/i.test(line)) sock.write("235 ok\r\n");
      else if (/^(MAIL|RCPT)/i.test(line)) sock.write("250 ok\r\n");
      else if (/^DATA/i.test(line)) { data = true; sock.write("354 go\r\n"); }
      else if (/^QUIT/i.test(line)) { sock.write("221 bye\r\n"); sock.end(); }
      else sock.write("500 ?\r\n");
    }
  });
});
await new Promise((r) => smtp.listen(0, "127.0.0.1", r));
Object.assign(process.env, { SMTP_HOST: "127.0.0.1", SMTP_PORT: String(smtp.address().port), SMTP_SECURE: "none", SMTP_USER: "simrah@example.com", SMTP_PASS: "x", MAIL_FROM: "Simrah <simrah@example.com>" });

// A fake push service.
const pushes = [];
const pushSvc = createHttp((req, res) => { const c = []; req.on("data", (d) => c.push(d)); req.on("end", () => { pushes.push({ headers: req.headers, body: Buffer.concat(c), url: req.url }); res.writeHead(req.url.includes("gone") ? 410 : 201); res.end(); }); });
await new Promise((r) => pushSvc.listen(0, "127.0.0.1", r));

const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { suggestTimetable, dueReminders, nextSlot, localParts, timetableIcs } = await import("../src/timetable.js");
const { encryptPayload } = await import("../src/notify/webpush.js");
const { runReminders } = await import("../src/reminders.js");

let server, base;
before(async () => {
  openDatabase();
  server = createServer(handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); smtp.close(); pushSvc.close(); rmSync(dataDir, { recursive: true, force: true }); });

function client() {
  let cookie = "";
  const call = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    return { status: res.status, data: res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text(), headers: res.headers };
  };
  return { call };
}
async function learner(c) {
  const email = `u${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`;
  assert.equal((await c.call("POST", "/api/auth/signup", { email, name: "Simrah A", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) })).status, 200);
  return db.get("SELECT * FROM users WHERE email=?", email);
}

test("suggested timetable respects days, times, session length and weekly hours; nearer exams get more sessions", () => {
  const soon = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  const s = suggestTimetable({ days: [1, 3, 5], times: ["evening"], minutes: 60, hoursPerWeek: 4 }, [{ id: "a", title: "Soon", examDate: soon }, { id: "b", title: "Later" }]);
  assert.equal(s.length, 4);
  assert.ok(s.every((x) => [1, 3, 5].includes(x.day) && x.minutes === 60));
  assert.ok(s.every((x) => x.start === "19:00" || x.start === "20:15"));
  assert.ok(s.filter((x) => x.packId === "a").length > s.filter((x) => x.packId === "b").length);
  // Never more than two a day, even if asked for 40 hours.
  const many = suggestTimetable({ days: [2], times: ["morning"], minutes: 45, hoursPerWeek: 40 }, []);
  assert.equal(many.length, 2);
});

test("reminder timing: due within the window before a session, in the learner's time zone", () => {
  // Monday 2026-10-05 18:52 in Lagos (UTC+1) = 17:52 UTC.
  const at = new Date("2026-10-05T17:52:00Z");
  assert.deepEqual(localParts(at, "Africa/Lagos"), { day: 1, minutes: 18 * 60 + 52, date: "2026-10-05" });
  const slots = [{ id: "x", day: 1, start: "19:00", minutes: 45 }, { id: "y", day: 2, start: "19:00", minutes: 45 }];
  assert.deepEqual(dueReminders(slots, "Africa/Lagos", 10, at).map((s) => s.id), ["x"]);
  assert.equal(dueReminders(slots, "Africa/Lagos", 10, new Date("2026-10-05T17:30:00Z")).length, 0, "too early");
  assert.equal(dueReminders(slots, "Africa/Lagos", 10, new Date("2026-10-05T18:20:00Z")).length, 0, "too late");
  // A 00:05 session with a 30-minute lead is reminded the evening before.
  const early = dueReminders([{ id: "z", day: 2, start: "00:05", minutes: 30 }], "Africa/Lagos", 30, new Date("2026-10-05T22:36:00Z"));
  assert.equal(early[0]?.date, "2026-10-06");
  assert.equal(nextSlot(slots, "Africa/Lagos", at).id, "x");
});

test("web push payload decrypts correctly (RFC 8291)", () => {
  const ua = createECDH("prime256v1");
  ua.generateKeys();
  const auth = randomBytes(16);
  const sub = { p256dh: ua.getPublicKey().toString("base64url"), auth: auth.toString("base64url") };
  const msg = JSON.stringify({ title: "Time to study", body: "Depreciation · 45 min" });
  const out = encryptPayload(msg, sub);
  const salt = out.subarray(0, 16);
  assert.equal(out.readUInt32BE(16), 4096);
  const idlen = out[20];
  const asPublic = out.subarray(21, 21 + idlen);
  const ct = out.subarray(21 + idlen);
  const shared = ua.computeSecret(asPublic);
  const ikm = Buffer.from(hkdfSync("sha256", shared, auth, Buffer.concat([Buffer.from("WebPush: info\0"), ua.getPublicKey(), asPublic]), 32));
  const cek = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  const d = createDecipheriv("aes-128-gcm", cek, nonce);
  d.setAuthTag(ct.subarray(ct.length - 16));
  const plain = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  assert.equal(plain.at(-1), 2);
  assert.equal(plain.subarray(0, -1).toString(), msg);
});

test("timetable API: suggest, save, calendar feed; reminders stay off until switched on", async () => {
  const c = client();
  const u = await learner(c);
  const sug = await c.call("POST", "/api/timetable/suggest", { prefs: { days: [1, 3], times: ["evening"], minutes: 45, hoursPerWeek: 3 } });
  assert.equal(sug.status, 200);
  assert.ok(sug.data.slots.length >= 2);
  const saved = await c.call("PUT", "/api/timetable", { slots: [...sug.data.slots, { day: 9, start: "25:00" }], prefs: sug.data.prefs, timezone: "Africa/Lagos" });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.slots.length, sug.data.slots.length, "invalid slots are dropped");
  assert.deepEqual(saved.data.notify, { push: false, email: false, lead: 10, news: true, dailyBriefs: true, emailTo: null, emailPending: null });
  assert.equal(saved.data.channels.email, true);
  assert.ok(saved.data.next);
  const ics = await fetch(base + saved.data.calendar.path);
  assert.equal(ics.status, 200);
  assert.match(ics.headers.get("content-type"), /text\/calendar/);
  const text = await ics.text();
  assert.equal((text.match(/BEGIN:VEVENT/g) || []).length, saved.data.slots.length);
  assert.match(text, /RRULE:FREQ=WEEKLY;BYDAY=(MO|WE)/);
  assert.match(text, /TRIGGER:-PT10M/);
  assert.equal((await fetch(base + "/cal/" + "0".repeat(32) + ".ics")).status, 404);
  // Off by default: nothing is sent.
  const before = mails.length;
  await runReminders(new Date());
  assert.equal(mails.length, before);
  const test = await c.call("POST", "/api/notify/test");
  assert.equal(test.status, 400);
  // Simrah knows about the timetable.
  const m = await c.call("POST", "/api/assistant", { message: "Can you make me a study timetable?" });
  assert.equal(m.data.actions[0].href, "/timetable");
});

test("opted-in learners get one email and one push per session, never twice", async () => {
  const c = client();
  const u = await learner(c);
  // Session: Monday 19:00 Lagos.
  await c.call("PUT", "/api/timetable", { slots: [{ day: 1, start: "19:00", minutes: 45, focus: "Flashcards first" }], timezone: "Africa/Lagos" });
  const on = await c.call("PATCH", "/api/notify", { email: true, lead: 10 });
  assert.equal(on.data.notify.email, true);
  // Register a push subscription for a fake push service (directly, since the API only accepts https endpoints).
  const ua = createECDH("prime256v1"); ua.generateKeys();
  db.run("INSERT INTO push_subs (endpoint, user_id, p256dh, auth, created_at) VALUES (?,?,?,?,?)", `http://127.0.0.1:${pushSvc.address().port}/push/abc`, u.id, ua.getPublicKey().toString("base64url"), randomBytes(16).toString("base64url"), new Date().toISOString());
  db.run("INSERT INTO push_subs (endpoint, user_id, p256dh, auth, created_at) VALUES (?,?,?,?,?)", `http://127.0.0.1:${pushSvc.address().port}/push/gone`, u.id, ua.getPublicKey().toString("base64url"), randomBytes(16).toString("base64url"), new Date().toISOString());
  await c.call("PATCH", "/api/notify", { push: true });
  // The subscriptions were removed when... no: push stays registered once on.
  assert.equal(db.get("SELECT COUNT(*) AS n FROM push_subs WHERE user_id=?", u.id).n, 2);

  const at = new Date("2026-10-05T17:51:00Z"); // Monday 18:51 Lagos
  const m0 = mails.length, p0 = pushes.length;
  await runReminders(at);
  await runReminders(new Date("2026-10-05T17:55:00Z")); // a second run (cron) must not resend
  await new Promise((r) => setTimeout(r, 200));
  const mine = mails.slice(m0).filter((m) => m.includes(`To: ${u.email}`));
  assert.equal(mine.length, 1);
  assert.match(mine[0], /Subject: =\?UTF-8\?B\?/);
  assert.match(Buffer.from(/Content-Type: text\/plain[\s\S]*?\r\n\r\n([\s\S]*?)\r\n--/.exec(mine[0])[1].replace(/\r\n/g, ""), "base64").toString(), /starts in 10 minutes/);
  const sent = pushes.slice(p0);
  assert.equal(sent.length, 2);
  assert.match(sent[0].headers.authorization, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]{87}$/);
  assert.equal(sent[0].headers["content-encoding"], "aes128gcm");
  assert.equal(db.get("SELECT COUNT(*) AS n FROM push_subs WHERE user_id=?", u.id).n, 1, "an expired subscription (410) is removed");
  // Turning everything off stops reminders.
  await c.call("PATCH", "/api/notify", { push: false, email: false });
  const m1 = mails.length;
  await runReminders(new Date("2026-10-12T17:51:00Z"));
  assert.equal(mails.length, m1);
  assert.equal(db.get("SELECT COUNT(*) AS n FROM push_subs WHERE user_id=?", u.id).n, 0);
});

test("ics times are local with weekly repeat and line folding", () => {
  const ics = timetableIcs([{ id: "s1", day: 3, start: "21:30", minutes: 90, pack_id: "p", focus: "A very long focus line that should be folded because calendar lines must stay under seventy-five octets" }], { tz: "Africa/Lagos", lead: 15, appName: "Learn with Simrah", origin: "https://study.example", packTitles: new Map([["p", "ACC 101"]]), now: new Date("2026-10-05T10:00:00Z") });
  assert.match(ics, /DTSTART;TZID=Africa\/Lagos:20261007T213000/);
  assert.match(ics, /DTEND;TZID=Africa\/Lagos:20261007T230000/);
  assert.match(ics, /SUMMARY:Study: ACC 101/);
  assert.ok(ics.split("\r\n").every((l) => l.length <= 75));
});

test("a different reminder email is used only after it is confirmed from the link", async () => {
  const c = client();
  const u = await learner(c);
  await c.call("PUT", "/api/timetable", { slots: [{ day: 1, start: "19:00", minutes: 45 }], timezone: "Africa/Lagos" });
  await c.call("PATCH", "/api/notify", { email: true, lead: 10 });
  assert.equal((await c.call("POST", "/api/notify/email", { address: "not-an-email" })).status, 400);
  const m0 = mails.length;
  const r = await c.call("POST", "/api/notify/email", { address: "Simrah.Personal@Gmail.com" });
  assert.equal(r.status, 200);
  assert.equal(r.data.notify.emailPending, "simrah.personal@gmail.com");
  assert.equal(r.data.notify.emailTo, null);
  assert.equal(r.data.notify.emailToken, undefined, "the token is never sent to the browser");
  assert.equal((await c.call("POST", "/api/notify/email", { address: "other@gmail.com" })).status, 429, "one confirmation a minute");
  const confirm = mails.slice(m0).find((m) => m.includes("To: simrah.personal@gmail.com"));
  const text = Buffer.from(/Content-Type: text\/plain[\s\S]*?\r\n\r\n([\s\S]*?)\r\n--/.exec(confirm)[1].replace(/\r\n/g, ""), "base64").toString();
  const token = /verify-email\?t=([a-f0-9]{48})/.exec(text)[1];
  // Before confirming, reminders still go to the sign-in email.
  const m1 = mails.length;
  await runReminders(new Date("2026-10-19T17:51:00Z"));
  assert.ok(mails.slice(m1).some((m) => m.includes(`To: ${u.email}`)));
  // Wrong token: nothing changes.
  const bad = await fetch(base + "/verify-email?t=" + "a".repeat(48), { redirect: "manual" });
  assert.match(bad.headers.get("location"), /email=invalid/);
  const good = await fetch(base + "/verify-email?t=" + token, { redirect: "manual" });
  assert.equal(good.status, 302);
  assert.match(good.headers.get("location"), /email=confirmed/);
  const after = (await c.call("GET", "/api/timetable")).data.notify;
  assert.equal(after.emailTo, "simrah.personal@gmail.com");
  assert.equal(after.emailPending, null);
  // Reused link fails.
  assert.match((await fetch(base + "/verify-email?t=" + token, { redirect: "manual" })).headers.get("location"), /email=invalid/);
  const m2 = mails.length;
  await runReminders(new Date("2026-10-26T17:51:00Z"));
  assert.ok(mails.slice(m2).some((m) => m.includes("To: simrah.personal@gmail.com")));
  // Back to the sign-in email.
  const reset = await c.call("POST", "/api/notify/email", { address: "" });
  assert.equal(reset.data.notify.emailTo, null);
});
