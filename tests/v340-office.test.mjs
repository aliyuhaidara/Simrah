// v3.4: Office Desk inside Simrah: who may use it, documents on a route, tasks that tell people, messages, meetings with guests, and the clock.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/* ---------- a stand-in mail server ---------- */
const MAIL = [], b64 = (x) => Buffer.from(x.replace(/\s/g, ""), "base64").toString("utf8");
const smtp = net.createServer((s) => {
  let data = false, buf = "", to = ""; s.write("220 hi\r\n"); s.on("error", () => {});
  s.on("data", (d) => {
    buf += d;
    for (;;) {
      if (data) { const i = buf.indexOf("\r\n.\r\n"); if (i < 0) return; const raw = buf.slice(0, i); buf = buf.slice(i + 5); data = false; const sub = /^Subject: (.*(?:\r\n[ \t].*)*)/m.exec(raw)[1]; MAIL.push({ to, raw, subject: sub.replace(/=\?UTF-8\?B\?(.*?)\?=\s*/g, (m, x) => b64(x)).trim(), text: b64(/Content-Type: text\/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n([A-Za-z0-9+/=\r\n]+)/.exec(raw)?.[1] || "") }); s.write("250 ok\r\n"); continue; }
      const i = buf.indexOf("\r\n"); if (i < 0) return; const l = buf.slice(0, i); buf = buf.slice(i + 2);
      if (/^RCPT/.test(l)) { to = l.slice(9, -1); s.write("250 ok\r\n"); } else if (l === "DATA") { data = true; s.write("354 go\r\n"); } else if (l === "QUIT") s.end("221 bye\r\n"); else s.write("250 ok\r\n");
    }
  });
});
await new Promise((ok) => smtp.listen(0, "127.0.0.1", ok));
const dataDir = mkdtempSync(join(tmpdir(), "simrah-v340o-")), O = "https://study.example.com", root = new URL("..", import.meta.url).pathname;
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "", APP_ORIGIN: O, SMTP_HOST: "127.0.0.1", SMTP_PORT: String(smtp.address().port), SMTP_SECURE: "none", SMTP_USER: "", MAIL_FROM: "Simrah <simrah@example.com>" });
const { handle } = await import("../src/app.js"), { openDatabase, db } = await import("../src/db.js"), { createInvite } = await import("../src/auth.js"), office = await import("../src/office.js");
let srv, base, ada, bola, chidi, code; const post = (fn, ms = 2000) => new Promise(async (r) => { for (let i = 0; i < ms / 25; i++) { const x = MAIL.find(fn); if (x) return r(x); await new Promise((k) => setTimeout(k, 25)); } r(null); });
async function person(email, name) {
  db.run("DELETE FROM auth_attempts");
  const r = await fetch(base + "/api/auth/signup", { method: "POST", headers: { "content-type": "application/json", origin: O }, body: JSON.stringify({ email, name, password: "studyhard123", confirm: "studyhard123", invite: createInvite({ maxUses: 1 }), accept: true }) });
  assert.equal(r.status, 200, await r.clone().text()); const cookie = r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  db.run("UPDATE users SET profile=? WHERE email=?", JSON.stringify({ role: "professional", onboarded: true }), email);
  const call = async (path, body, raw) => { const x = await fetch(base + path, { method: body === undefined ? "GET" : "POST", headers: { cookie, origin: O, ...(body === undefined ? {} : { "content-type": raw ? "application/octet-stream" : "application/json" }) }, body: body === undefined ? undefined : raw ? body : JSON.stringify(body) }); const b = Buffer.from(await x.arrayBuffer()); let j = null; try { j = JSON.parse(b); } catch { /* a file */ } return { status: x.status, body: j, raw: b, type: x.headers.get("content-type") }; };
  return { email, id: db.get("SELECT id FROM users WHERE email=?", email).id, call, desk: (q, b, raw) => call(`/api/suite/desk?do=${q}`, b, raw), meet: (q, b, raw) => call(`/api/suite/meet?do=${q}`, b, raw) };
}
const guest = (q, b) => fetch(`${base}/api/suite/meet?do=${q}`, b ? { method: "POST", headers: { "content-type": "application/json", origin: O }, body: JSON.stringify(b) } : undefined).then(async (r) => ({ status: r.status, body: await r.json() }));
before(async () => {
  openDatabase(); srv = createServer(handle); await new Promise((r) => srv.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${srv.address().port}`;
  ada = await person("ada@example.com", "Ada Obi"); bola = await person("bola@example.com", "Bola Ade"); chidi = await person("chidi@example.com", "Chidi Eze");
  code = (await ada.call("/api/suite/practice")).body.code;
  for (const p of [bola, chidi]) assert.equal((await p.call("/api/suite/practice/join", { code })).status, 200);
  assert.equal((await ada.desk("switch", { on: 1 })).status, 200);
});
after(() => { srv?.close(); smtp.close(); rmSync(dataDir, { recursive: true, force: true }); });

test("the office opens for its own people, and an administrator can close it for everyone or give it to one", async () => {
  assert.equal((await fetch(`${base}/api/suite/meet?do=pulse`)).status, 401);
  const s = (await bola.desk("state")).body; assert.equal(s.on, true); assert.equal(s.mail, true); assert.equal(s.mailReady, true); assert.equal(s.folk.length, 3); assert.equal(s.used, 0);
  const { featureOn, saveFeatures } = await import("../src/control.js"), of = (p) => db.get("SELECT * FROM users WHERE id=?", p.id);
  saveFeatures({ office: false }); assert.equal(featureOn("office", of(bola)), false); assert.equal((await bola.meet("pulse")).status, 403); assert.equal((await bola.desk("save", { doc: {} })).status, 403);
  db.run("UPDATE users SET access=? WHERE id=?", JSON.stringify({ features: { office: true } }), bola.id); assert.equal((await bola.meet("pulse")).status, 200, "given to one person from their own page"); assert.equal((await ada.meet("pulse")).status, 403);
  db.run("UPDATE users SET access=NULL WHERE id=?", bola.id); saveFeatures({ office: true });
});

const pdf = (t) => Buffer.from(`%PDF-1.4\n${t}\n%%EOF`), sha = (b) => createHash("sha256").update(b).digest("hex");
test("a document goes round in order, each person acts only in their own turn, and it can be sealed", async () => {
  const f = pdf("first"), id = "docone01"; assert.equal((await ada.desk(`upload&id=${id}&v=1`, Buffer.from("hello"), true)).status, 400);
  assert.deepEqual((await ada.desk(`upload&id=${id}&v=1`, f, true)).body, { sha: sha(f) }); assert.equal((await ada.desk(`upload&id=${id}&v=1`, f, true)).status, 409);
  const doc = { id, ref: "LTR/001", title: "Letter to the bank", kind: "Letter", state: "moving", amount: 50000, due: "2027-01-05", versions: [{ v: 1 }], marks: [], notes: [], route: [{ who: "Bola Ade", email: "bola@example.com", do: "review" }, { who: "Chidi Eze", email: "chidi@example.com", do: "approve" }] };
  MAIL.length = 0; let d = (await ada.desk("save", { doc, rev: 0, turned: 1 })).body.doc; assert.equal(d.rev, 1); assert.equal(d.by_email, "ada@example.com"); assert.equal(d.versions[0].sha, sha(f));
  const m = await post((x) => x.to === "bola@example.com" && /Please review: Letter to the bank/.test(x.subject)); assert.ok(m, "an email goes to the next person"); assert.match(m.text, /study\.example\.com\/office\/documents\?id=docone01#library/);
  assert.equal((await bola.meet("alerts")).body.alerts[0].title, "Please review: Letter to the bank"); assert.ok(db.get("SELECT 1 FROM notifications WHERE user_id=? AND kind='office'", bola.id), "and one inside Simrah");
  // not yet Chidi's turn; Bola cannot answer for Chidi; the file is kept locked
  const act = (x, i, state) => ({ ...x, route: x.route.map((s, k) => (k === i ? { ...s, state } : s)) });
  assert.equal((await chidi.desk("save", { doc: act(d, 1, "ok"), rev: d.rev })).status, 409); assert.equal((await bola.desk("save", { doc: act(act(d, 0, "ok"), 1, "ok"), rev: d.rev })).status, 409);
  d = (await bola.desk("save", { doc: { ...act(d, 0, "ok"), said: "Reviewed" }, rev: d.rev, turned: 1 })).body.doc; assert.equal(d.state, "moving"); assert.equal(d.log.at(-1).by, "Bola Ade"); assert.equal((await bola.desk("save", { doc: { ...d, title: "Changed" }, rev: d.rev })).status, 403);
  d = (await chidi.desk("save", { doc: act(d, 1, "ok"), rev: d.rev, turned: 1 })).body.doc; assert.equal(d.state, "done"); assert.ok(await post((x) => x.to === "ada@example.com" && /Everyone has finished/.test(x.subject)));
  d = (await ada.desk("save", { doc: { ...d, sealed: { v: 1, sha: sha(f) } }, rev: d.rev })).body.doc; assert.equal(d.sealed.by, "Ada Obi"); assert.equal((await ada.desk("save", { doc: d, rev: d.rev })).status, 409);
  assert.equal((await bola.desk(`verify&sha=${sha(f)}`)).body.found.title, "Letter to the bank"); assert.deepEqual((await bola.desk(`file&id=${id}&v=1`)).raw, f);
  const dir = join(dataDir, "office", readdirSync(join(dataDir, "office"))[0]); assert.ok(!readFileSync(join(dir, `${id}-1.bin`)).includes("first"), "the file on the disk cannot be read without the key");
  const list = (await chidi.desk("list")).body; assert.equal(list.docs.length, 1);
  await ada.desk(`upload&id=doctwo02&v=1`, f, true); await ada.desk("save", { doc: { ...doc, id: "doctwo02", ref: "LTR/002", route: [], state: "draft" }, rev: 0 }); assert.equal((await chidi.desk("list")).body.docs.length, 1, "a draft is seen only by its writer and the administrator");
  assert.equal((await chidi.desk("file&id=doctwo02&v=1")).status, 404); assert.equal((await chidi.desk("remove", { id: "doctwo02" })).status, 404); assert.equal((await ada.desk("remove", { id: "doctwo02" })).status, 200);
});

test("a task tells the person who receives it, and the person who gave it", async () => {
  MAIL.length = 0; const t = { id: "taskone1", kind: "task", what: "Count the store", who: "Bola Ade", email: "bola@example.com", state: "todo", due: "2027-01-10", pri: "High" };
  let r = (await ada.desk("item", { item: t })).body.item; assert.equal(r.rev, 1); const m = await post((x) => x.to === "bola@example.com" && /New task: Count the store/.test(x.subject)); assert.ok(m); assert.match(m.text, /Due: 10 January 2027/);
  r = (await bola.desk("item", { item: { ...r, state: "review" } })).body.item; assert.ok(await post((x) => x.to === "ada@example.com" && /Please check: Count the store/.test(x.subject)));
  await ada.desk("item", { item: { ...r, state: "doing" } }); assert.equal((await bola.meet("alerts")).body.alerts[0].title, "Sent back: Count the store");
  await bola.meet("prefs", { doc: 1, task: 0, meet: 1, talk: 1, day: 1 }); MAIL.length = 0; await ada.desk("item", { item: { ...t, id: "tasktwo2", what: "Clean the store" } }); assert.equal(await post((x) => /Clean the store/.test(x.subject), 250), null, "the person switched emails about tasks off"); assert.equal((await bola.meet("alerts")).body.alerts[0].title, "New task: Clean the store");
  await bola.meet("prefs", { doc: 1, task: 1, meet: 1, talk: 1, day: 1 });
});

test("messages reach only the people of the conversation, with files, marks and answers", async () => {
  const one = (await ada.meet("room", { with: "bola@example.com" })).body.id; assert.equal((await bola.meet("room", { with: "ada@example.com" })).body.id, one, "the same two people always have the same conversation");
  const n = (await ada.meet("note", { room: one, text: "Good morning. @Bola Ade look at the list." })).body.note; assert.equal(n.mine, true); assert.equal((await bola.meet("pulse")).body.msgs, 1); assert.equal((await bola.meet("alerts")).body.alerts[0].title, "Ada Obi mentioned you");
  assert.equal((await chidi.meet(`notes&room=${one}`)).status, 403); assert.equal((await chidi.meet("note", { room: one, text: "x" })).status, 403);
  assert.deepEqual((await bola.meet("change", { id: n.id, mark: "ok" })).body.note.marks, { "bola@example.com": ["ok", "Bola Ade"] }); assert.equal((await bola.meet("change", { id: n.id, text: "Changed" })).status, 403); await bola.meet("read", { room: one, upto: n.id }); assert.equal((await bola.meet("pulse")).body.msgs, 0);
  const g = (await ada.meet("room", { name: "Store team", folk: ["bola@example.com"] })).body.id, c = (await ada.meet(`clip&room=${g}&name=list.txt&type=text/html`, Buffer.from("<script>1</script>"), true)).body.clip; assert.equal((await ada.meet(`clip&room=${g}&name=run.exe&type=x/y`, Buffer.from("x"), true)).status, 400);
  await ada.meet("note", { room: g, text: "", clip: c.id }); const got = await bola.meet(`clip&id=${c.id}`); assert.equal(got.type, "application/octet-stream", "a page is never shown as a page"); assert.equal(got.raw.toString(), "<script>1</script>"); assert.equal((await chidi.meet(`clip&id=${c.id}`)).status, 403);
  assert.equal((await bola.meet(`notes&room=${g}&q=${encodeURIComponent("100%")}`)).body.notes.length, 0); const rooms = (await bola.meet("rooms")).body; assert.deepEqual(rooms.rooms.map((r) => r.kind).sort(), ["all", "group", "one"]); assert.equal(rooms.folk.length, 3);
});

test("a meeting: invited people walk in, a guest waits with the right passcode, and only the host decides", async () => {
  MAIL.length = 0; const start = Math.floor(Date.now() / 1000) + 7200, m = (await ada.meet("meet", { title: "Store review", folk: ["bola@example.com"], guests: ["guest@example.org"], start, len: 30, every: "two", lobby: 1, video: 1 })).body.meet;
  assert.match(m.id, /^[a-z]{3}-[a-z]{4}-[a-z]{3}$/); assert.equal(m.link, `${O}/meeting?m=${m.id}&p=${m.pass}`);
  const a = await post((x) => x.to === "bola@example.com"), b = await post((x) => x.to === "guest@example.org"); assert.match(a.subject, /Meeting: Store review/); assert.match(b.text, new RegExp(`Passcode: ${m.pass}`)); assert.match(b.raw, /meeting\.ics/); assert.match(b.raw, /Reply-To: ada@example\.com/);
  assert.match((await bola.meet(`ics&m=${m.id}`)).raw.toString(), /RRULE:FREQ=WEEKLY;INTERVAL=2/); assert.equal((await ada.meet("meet", { title: "Late", start: 1000, len: 30 })).status, 400);
  const door = (await guest(`door&m=${m.id}`)).body; assert.equal(door.needPass, true); assert.equal(door.meet.title, "Store review"); assert.ok(!JSON.stringify(door).includes(m.pass)); assert.equal((await guest("door&m=abc-defg-hij")).status, 404);
  assert.equal((await guest("enter", { m: m.id, pass: "1", name: "Guest One" })).status, 403);
  const h = (await ada.meet("enter", { m: m.id })).body, s = (await bola.meet("enter", { m: m.id })).body, g = (await guest("enter", { m: m.id, pass: m.pass, name: "Guest One" })).body, c = (await chidi.meet("enter", { m: m.id })).body; assert.deepEqual([h.state, s.state, g.state, c.state], ["in", "in", "wait", "wait"], "Chidi was not invited, so Chidi waits too"); assert.ok(h.ice.length);
  const beat = (p, x, more = {}) => (p ? p.meet("beat", { m: m.id, seat: x.seat, key: x.key, st: { mic: 1 }, ...more }) : guest("beat", { m: m.id, seat: x.seat, key: x.key, ...more })).then((r) => r.body);
  assert.equal((await beat(null, g)).state, "wait"); const hb = await beat(ada, h, { wires: [{ to: s.seat, body: { sdp: "x" } }, { to: g.seat, body: 1 }], say: ["Welcome"] }); assert.equal(hb.boss, true); assert.equal(hb.wait.length, 2); assert.equal(hb.seats.length, 2);
  const sb = await beat(bola, s); assert.deepEqual(sb.wires, [{ from: h.seat, body: { sdp: "x" } }]); assert.equal(sb.lines[0].text, "Welcome"); assert.deepEqual(sb.wait, []); assert.equal((await bola.meet("beat", { m: m.id, seat: s.seat, key: s.key, act: { do: "end" } })).status, 403); assert.equal((await guest("beat", { m: m.id, seat: s.seat, key: "no" })).status, 401);
  await beat(ada, h, { act: { do: "admit", to: g.seat } }); const gb = await beat(null, g); assert.equal(gb.state, "in"); assert.equal(gb.wires.length, 0, "nothing was passed to a person who was still waiting"); await beat(ada, h, { act: { do: "deny", to: c.seat } }); assert.equal((await beat(chidi, c)).state, "no");
  await beat(ada, h, { act: { do: "mute", to: s.seat } }); assert.match((await beat(bola, s)).order, /^mute:/); await beat(ada, h, { act: { do: "remove", to: g.seat } }); assert.equal((await beat(null, g)).state, "out");
  assert.equal((await beat(ada, h, { act: { do: "end" } })).state, "over"); assert.equal((await beat(bola, s)).state, "out"); assert.deepEqual((await bola.meet("meets")).body.meets[0].came.map((x) => x.name), ["Ada Obi", "Bola Ade", "Guest One (guest)"]);
  MAIL.length = 0; assert.equal((await bola.meet("meet_off", { id: m.id })).status, 403); await ada.meet("meet_off", { id: m.id }); const off = await post((x) => x.to === "guest@example.org"); assert.match(off.subject, /Meeting cancelled/); assert.equal((await guest(`door&m=${m.id}`)).status, 410);
});

test("a call rings at once, and stops when it is answered or refused", async () => {
  const c = (await ada.meet("call", { folk: ["bola@example.com"], video: 0 })).body.meet, p = (await bola.meet("pulse")).body.call; assert.equal(p.m, c.id); assert.equal(p.from, "Ada Obi");
  await bola.meet("decline", { m: c.id }); assert.equal((await bola.meet("pulse")).body.call, null); assert.equal((await ada.meet("alerts")).body.alerts[0].title, "Bola Ade cannot answer now");
});

test("the clock: a reminder ten minutes before, the next date of a repeating meeting, unread messages, and one list each morning", async () => {
  const t = Math.floor(Date.now() / 1000), m = (await ada.meet("meet", { title: "Weekly review", folk: ["bola@example.com"], start: t + 1200, len: 30, every: "week" })).body.meet; MAIL.length = 0;
  office.officeTick(t); assert.equal(await post((x) => /Starting soon/.test(x.subject), 150), null); office.officeTick(t + 700); assert.ok(await post((x) => x.to === "bola@example.com" && /Starting soon: Weekly review/.test(x.subject))); assert.ok(await post((x) => x.to === "ada@example.com" && /Starting soon/.test(x.subject)), "the host is told as well"); const n = MAIL.length; office.officeTick(t + 720); await new Promise((r) => setTimeout(r, 100)); assert.equal(MAIL.length, n, "once only");
  office.officeTick(t + 1200 + 1800 + 1900); assert.equal((await bola.meet("meets")).body.meets.find((x) => x.id === m.id).start, m.start + 7 * 86400);
  assert.equal(new Date(office.nextTime(Date.UTC(2027, 0, 1, 9) / 1000, "day") * 1000).toISOString(), "2027-01-04T09:00:00.000Z", "Friday is followed by Monday");
  const one = (await ada.meet("room", { with: "chidi@example.com" })).body.id; await ada.meet("note", { room: one, text: "Are you there?" }); db.run("UPDATE suite_people SET seen_at='2026-01-01T00:00:00.000Z' WHERE user_id=?", chidi.id); MAIL.length = 0; office.officeTick(t + 900); const u = await post((x) => x.to === "chidi@example.com" && /message/.test(x.subject)); assert.ok(u); assert.ok(!u.text.includes("Are you there?"), "the words of a message stay in the office");
  const six = Math.floor(Date.UTC(2027, 0, 11, 6) / 1000); MAIL.length = 0; office.officeTick(six); const d = await post((x) => x.to === "bola@example.com" && /Your work for today/.test(x.subject)); assert.ok(d); assert.match(d.text, /Late: Count the store/); const k = MAIL.length; office.officeTick(six + 60); await new Promise((r) => setTimeout(r, 100)); assert.equal(MAIL.filter((x) => /Your work for today/.test(x.subject)).length, MAIL.slice(0, k).filter((x) => /Your work for today/.test(x.subject)).length);
});

test("the pages of Office Desk are Simrah's own copies, and the meeting room opens by itself for a guest", async () => {
  const list = JSON.parse(readFileSync(join(root, "public/suite/files.json"), "utf8")); assert.ok(list.office.length > 20); for (const f of list.office) assert.ok(readFileSync(join(root, "public", f.split("?")[0])).length, f);
  for (const p of ["office-desk", "tasks", "documents", "letters", "talk", "meet"]) { const h = readFileSync(join(root, `public/suite/apps/${p}.html`), "utf8"); assert.match(h, /<script src="simrah\.js/); assert.ok(!/googleapis|haidar\.com\.ng\/apps/.test(h), p); }
  const r = await fetch(`${base}/meeting?m=abc-defg-hij`), h = await r.text(); assert.equal(r.status, 200); assert.match(h, /\/suite\/apps\/room\.js/); assert.ok(!/__(APP|ORIGIN)__/.test(h)); assert.match(h, new RegExp(`${O}/brand/og-meeting`)); assert.match(r.headers.get("content-security-policy"), /connect-src 'self'/);
  const sw = readFileSync(join(root, "public/sw.js"), "utf8"); assert.match(sw, /pathname === "\/meeting"\) return/); assert.match(sw, /calls\|suite\)/, "messages are never kept by the service worker");
});
