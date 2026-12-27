// v1.3: greetings and announcements for special occasions: sent now or scheduled, in the app and by email.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer as createTcp } from "node:net";
import { createServer as createHttp } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v130-"));
process.env.DATA_DIR = dataDir;
process.env.AI_PROVIDER = "";
process.env.BROADCAST_EMAIL_GAP_MS = "0";
process.env.APP_ORIGIN = "https://study.example.com";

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


const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { runBroadcasts } = await import("../src/broadcasts.js");
const { upcomingOccasions } = await import("../src/occasions.js");

let server, base;
before(async () => {
  openDatabase();
  server = createHttp(handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); smtp.close(); rmSync(dataDir, { recursive: true, force: true }); });

/** What was sent since `from`, without the alerts administrators get about new people (they arrive in their own time). */
const subjectOf = (m) => { const s = /^Subject: (.*)$/m.exec(m)?.[1] || "", e = /B\?(.*?)\?=/.exec(s); return e ? Buffer.from(e[1], "base64").toString("utf8") : s; };
const sentSince = (from) => mails.slice(from).filter((m) => !subjectOf(m).startsWith("[Simrah Admin]"));

function client() {
  let cookie = "";
  return { call: async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
    return { status: res.status, data: res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text() };
  } };
}
async function user(name, admin = false) {
  const c = client();
  db.run("DELETE FROM auth_attempts");
  const email = `${name.split(" ")[0].toLowerCase()}${Math.random().toString(16).slice(2, 6)}@example.com`;
  const r = await c.call("POST", "/api/auth/signup", { email, name, password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  if (admin) db.run("UPDATE users SET role='admin' WHERE email=?", email);
  c.email = email;
  return c;
}
const inbox = async (c) => (await c.call("GET", "/api/notifications")).data;
const until = async (fn, what) => { for (let i = 0; i < 80; i++) { const v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 50)); } assert.fail("timed out waiting for " + what); };

test("the next special days are suggested, with moon-dependent ones marked approximate", () => {
  const list = upcomingOccasions(new Date("2026-10-11T00:00:00Z"), 20);
  const by = Object.fromEntries(list.map((o) => [o.id, o]));
  assert.equal(by.christmas.date, "2026-12-25");
  assert.equal(by["new-year"].date, "2027-01-01");
  assert.equal(by["eid-fitr"].date, "2027-03-10");
  assert.equal(by["eid-fitr"].approx, true);
  assert.equal(by.christmas.approx, false);
  assert.ok(list.every((o, i) => i === 0 || list[i - 1].date <= o.date), "soonest first");
  assert.ok(!list.some((o) => o.date < "2026-10-11"));
});

test("only administrators can use occasions", async () => {
  const l = await user("Ngozi Eze");
  assert.equal((await l.call("GET", "/api/admin/occasions")).status, 403);
  assert.equal((await l.call("POST", "/api/admin/occasions", { title: "Hi" })).status, 403);
});

test("a greeting sent now reaches learners in the app and by email, personalised, and respects opt-outs", async () => {
  const admin = await user("Haidar Admin", true);
  const aisha = await user("Aisha Bello");
  const tunde = await user("Tunde Ade");
  const paused = await user("Paused Person");
  db.run("UPDATE users SET suspended=1 WHERE email=?", paused.email);
  assert.equal((await tunde.call("PATCH", "/api/notify", { news: false })).status, 200);
  const before = mails.length;
  const r = await admin.call("POST", "/api/admin/occasions", { title: "Eid Mubarak, {name}! 🌙", body: "Wishing you a joyful Eid.", url: "/", email: true });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  await until(async () => (await admin.call("GET", "/api/admin/occasions")).data.history.length >= 1, "the message to go out");
  const h = (await admin.call("GET", "/api/admin/occasions")).data.history[0];
  assert.equal(h.status, "sent");
  assert.ok(h.appCount >= 2, "everyone active gets it in the app");
  const a = (await inbox(aisha)).items?.find?.((n) => n.kind === "broadcast") || (await inbox(aisha)).find?.((n) => n.kind === "broadcast");
  assert.ok(a, JSON.stringify(await inbox(aisha)));
  assert.equal(a.title, "Eid Mubarak, Aisha! 🌙");
  const t = (await inbox(tunde)).items?.find?.((n) => n.kind === "broadcast") || (await inbox(tunde)).find?.((n) => n.kind === "broadcast");
  assert.ok(t, "an opted-out learner still gets it in the app");
  const sent = sentSince(before).join("\n");
  assert.match(sent, /aisha/i);
  assert.ok(!new RegExp(tunde.email, "i").test(sent), "the learner who opted out of emails gets none");
  assert.ok(!new RegExp(paused.email, "i").test(sent), "paused accounts get none");
  assert.ok(!new RegExp(admin.email, "i").test(sent), "administrators are left out unless included");
  assert.equal(h.emailCount, sentSince(before).length);
  assert.match(sent, /Simrah/);
});

test("a scheduled greeting waits for its time, goes out once, and can be cancelled", async () => {
  const admin = await user("Haidar Admin", true);
  const when = new Date(Date.now() + 3 * 86_400_000).toISOString();
  let r = await admin.call("POST", "/api/admin/occasions", { title: "Merry Christmas, {name}", body: "Joy and peace.", sendAt: when, occasion: "christmas" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const row = r.data.scheduled.find((x) => x.occasion === "christmas");
  assert.ok(row && row.status === "scheduled" && row.sendAt === when);
  await runBroadcasts();
  assert.equal(db.get("SELECT status FROM broadcasts WHERE id=?", row.id).status, "scheduled", "not yet");
  db.run("UPDATE broadcasts SET send_at=? WHERE id=?", new Date(Date.now() - 1000).toISOString(), row.id);
  await runBroadcasts();
  const done = db.get("SELECT status, app_count FROM broadcasts WHERE id=?", row.id);
  assert.equal(done.status, "sent");
  const count = done.app_count;
  await runBroadcasts();
  assert.equal(db.get("SELECT app_count FROM broadcasts WHERE id=?", row.id).app_count, count, "not sent twice");
  // cancelling
  r = await admin.call("POST", "/api/admin/occasions", { title: "Never mind", sendAt: new Date(Date.now() + 86_400_000).toISOString() });
  const id = r.data.scheduled.find((x) => x.title === "Never mind").id;
  assert.equal((await admin.call("POST", `/api/admin/occasions/${id}/cancel`)).status, 200);
  assert.equal(db.get("SELECT status FROM broadcasts WHERE id=?", id).status, "cancelled");
  assert.equal((await admin.call("POST", `/api/admin/occasions/${id}/cancel`)).status, 409);
});

test("a banner can go with it, and bad input is refused", async () => {
  const admin = await user("Haidar Admin", true);
  assert.equal((await admin.call("POST", "/api/admin/occasions", { title: "" })).status, 400);
  assert.equal((await admin.call("POST", "/api/admin/occasions", { title: "x", sendAt: "not a date" })).status, 400);
  const r = await admin.call("POST", "/api/admin/occasions", { title: "Happy New Year, {name}! 🎉", body: "A fresh start.", banner: true, tone: "celebrate" });
  assert.equal(r.status, 200);
  const cfg = await until(async () => { const c = (await admin.call("GET", "/api/admin/control")).data; return c.announcement.on ? c : null; }, "the banner");
  assert.match(cfg.announcement.text, /^Happy New Year! 🎉 A fresh start\.$/);
  assert.equal(cfg.announcement.tone, "celebrate");
});

test("an administrator can preview a message to themselves first", async () => {
  const admin = await user("Haidar Admin", true);
  const before = mails.length;
  const r = await admin.call("POST", "/api/admin/occasions/preview", { title: "Preview for {name}", body: "Just checking.", email: true });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.emailed, true);
  assert.equal(sentSince(before).length, 1);
  assert.match(sentSince(before)[0], /Haidar/);
});
