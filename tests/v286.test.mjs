// v2.86.0: voice and video calls in Messages (signalling, ringing, call records, settings).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0);
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v286-"));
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


const emailOf = (id) => db.get("SELECT email FROM users WHERE id=?", id).email;
const { _calls } = await import("../src/calls.js");
const OFFER = { type: "offer", sdp: "v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\n" };
const ANSWER = { type: "answer", sdp: "v=0\r\no=- 3 4 IN IP4 127.0.0.1\r\n" };

/** Listens to a person's live call events (Server-Sent Events) and collects them. */
async function listen(p) {
  const ctl = new AbortController(), got = [];
  const res = await fetch(base + "/api/calls/events", { headers: { cookie: p.cookie() }, signal: ctl.signal });
  assert.equal(res.status, 200); assert.match(res.headers.get("content-type"), /event-stream/);
  (async () => {
    const dec = new TextDecoder(); let buf = "";
    try { for await (const chunk of res.body) { buf += dec.decode(chunk); let i; while ((i = buf.indexOf("\n\n")) >= 0) { const blk = buf.slice(0, i); buf = buf.slice(i + 2); const ev = /event: (.+)/.exec(blk)?.[1], data = /data: (.+)/.exec(blk)?.[1]; if (ev) got.push({ ev, data: JSON.parse(data) }); } } } catch { /* closed */ }
  })();
  const wait = async (ev, n = 1) => { for (let i = 0; i < 100; i++) { const xs = got.filter((x) => x.ev === ev); if (xs.length >= n) return xs[n - 1].data; await new Promise((r) => setTimeout(r, 20)); } throw new Error(`no ${ev} event`); };
  await new Promise((r) => setTimeout(r, 50));
  return { got, wait, close: () => ctl.abort() };
}
async function pair() {
  const a = await person(), b = await person();
  for (const p of [a, b]) { const c = p.call; p.cookie = () => c.cookieValue(); }
  const t = (await a.call("POST", "/api/messages/start", { to: emailOf(b.id) })).data;
  return { a, b, t };
}
const lastMsg = (thread) => db.get("SELECT * FROM dm_messages WHERE thread_id=? ORDER BY rowid DESC LIMIT 1", thread);

test("calls: a voice call rings, is answered, passes connection details both ways and is written into the conversation", async () => {
  _calls.reset();
  const { a, b, t } = await pair();
  const cfg = (await a.call("GET", "/api/calls/config")).data;
  assert.equal(cfg.on, true); assert.ok(cfg.ice.some((s) => String(s.urls).startsWith("stun:")));
  const la = await listen(a), lb = await listen(b);
  const r = await a.call("POST", "/api/calls", { threadId: t.id, media: "audio", offer: OFFER });
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.reachable, true);
  const ring = await lb.wait("ring");
  assert.equal(ring.id, r.data.id); assert.equal(ring.offer.sdp, OFFER.sdp); assert.equal(ring.media, "audio");
  // the caller's connection candidates wait until someone answers
  await a.call("POST", `/api/calls/${r.data.id}/ice`, { candidate: { candidate: "candidate:1 1 udp 1 1.2.3.4 5 typ host", sdpMid: "0", sdpMLineIndex: 0 } });
  assert.equal((await a.call("POST", `/api/calls/${r.data.id}/answer`, { answer: ANSWER })).status, 400, "the caller can't answer their own call");
  const ans = await b.call("POST", `/api/calls/${r.data.id}/answer`, { answer: ANSWER });
  assert.equal(ans.status, 200); assert.equal(ans.data.ice.length, 1, "buffered candidates go to the answerer");
  const got = await la.wait("answered"); assert.equal(got.answer.sdp, ANSWER.sdp);
  await b.call("POST", `/api/calls/${r.data.id}/ice`, { candidate: { candidate: "candidate:2 1 udp 1 5.6.7.8 9 typ host", sdpMid: "0", sdpMLineIndex: 0 } });
  assert.match((await la.wait("ice")).candidate.candidate, /5\.6\.7\.8/);
  assert.equal((await a.call("POST", "/api/calls", { threadId: t.id, media: "audio", offer: OFFER })).status, 409, "already in a call");
  // a stranger can't touch the call
  const c = await person(); assert.equal((await c.call("POST", `/api/calls/${r.data.id}/end`, {})).status, 404);
  assert.equal((await b.call("POST", `/api/calls/${r.data.id}/end`, { secs: 125 })).status, 200);
  assert.equal((await la.wait("ended")).outcome, "done");
  const m = lastMsg(t.id); const f = JSON.parse(m.file);
  assert.equal(m.sender_id, a.id, "the record reads as from the caller"); assert.equal(f.kind, "call"); assert.equal(f.outcome, "done"); assert.equal(f.secs, 125);
  const conv = (await b.call("GET", `/api/messages/${t.id}`)).data;
  const last = conv.messages.at(-1); assert.equal(last.file.kind, "call"); assert.equal(last.file.secs, 125);
  const list = (await b.call("GET", "/api/messages")).data;
  assert.match(JSON.stringify(list), /Voice call · 2:05/);
  // a finished call doesn't leave a "new message" notification
  assert.ok(!db.get("SELECT id FROM notifications WHERE user_id=? AND kind='message' AND read_at IS NULL AND body LIKE '%call%'", b.id));
  la.close(); lb.close();
});

test("calls: declined, missed (caller hangs up) and a failed connection are recorded; a missed call notifies", async () => {
  _calls.reset();
  const { a, b, t } = await pair();
  const lb = await listen(b);
  let r = await a.call("POST", "/api/calls", { threadId: t.id, media: "video", offer: OFFER });
  await lb.wait("ring");
  assert.equal((await b.call("POST", `/api/calls/${r.data.id}/decline`, {})).status, 200);
  assert.equal(JSON.parse(lastMsg(t.id).file).outcome, "declined");
  r = await a.call("POST", "/api/calls", { threadId: t.id, media: "video", offer: OFFER });
  await lb.wait("ring", 2);
  await a.call("POST", `/api/calls/${r.data.id}/end`, {});
  assert.equal((await lb.wait("ended", 1)).outcome, "missed", "the decliner already closed their ring");
  const f = JSON.parse(lastMsg(t.id).file); assert.equal(f.outcome, "missed"); assert.equal(f.media, "video");
  assert.ok(db.get("SELECT id FROM notifications WHERE user_id=? AND kind='message' AND read_at IS NULL", b.id), "a missed call shows in the bell");
  const { callLabel } = await import("../src/messages.js");
  assert.equal(callLabel(f), "📹 Missed video call");
  r = await a.call("POST", "/api/calls", { threadId: t.id, media: "audio", offer: OFFER });
  await b.call("POST", `/api/calls/${r.data.id}/answer`, { answer: ANSWER });
  await a.call("POST", `/api/calls/${r.data.id}/end`, { failed: true });
  assert.equal(JSON.parse(lastMsg(t.id).file).outcome, "failed");
  assert.equal((await b.call("POST", `/api/calls/${r.data.id}/end`, {})).status, 404, "an ended call is gone");
  lb.close();
});

test("calls: an unanswered call stops ringing by itself and counts as missed", async () => {
  _calls.reset();
  const { a, b, t } = await pair();
  const r = await a.call("POST", "/api/calls", { threadId: t.id, media: "audio", offer: OFFER });
  assert.equal(r.data.reachable, false, "the other person's app is closed");
  void b;
  await _calls.expire(r.data.id); // what the 45-second ring timer does
  assert.equal(_calls.calls.get(r.data.id).state, "ended");
  assert.equal(JSON.parse(lastMsg(t.id).file).outcome, "missed");
});

test("calls: the Simrah team conversation rings every admin; the first to answer takes it", async () => {
  _calls.reset();
  const ann = await person(), ad1 = await person({ admin: true }), ad2 = await person({ admin: true });
  for (const p of [ann, ad1, ad2]) { const c = p.call; p.cookie = () => c.cookieValue(); }
  const team = (await ann.call("POST", "/api/messages/start", { team: true })).data;
  const l1 = await listen(ad1), l2 = await listen(ad2);
  const r = await ann.call("POST", "/api/calls", { threadId: team.id, media: "audio", offer: OFFER });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal((await l1.wait("ring")).id, r.data.id); assert.equal((await l2.wait("ring")).id, r.data.id);
  assert.equal((await ad1.call("POST", `/api/calls/${r.data.id}/answer`, { answer: ANSWER })).status, 200);
  assert.equal((await l2.wait("taken")).id, r.data.id);
  assert.equal((await ad2.call("POST", `/api/calls/${r.data.id}/answer`, { answer: ANSWER })).status, 404, "already taken");
  await ann.call("POST", `/api/calls/${r.data.id}/end`, { secs: 3 });
  assert.equal(JSON.parse(lastMsg(team.id).file).outcome, "done");
  l1.close(); l2.close();
});

test("calls: blocked people can't call, bad offers are refused, and the admin can switch calls off and set servers", async () => {
  _calls.reset();
  const { a, b, t } = await pair();
  const admin = await person({ admin: true });
  assert.equal((await a.call("POST", "/api/calls", { threadId: t.id, media: "audio", offer: { type: "answer", sdp: "x" } })).status, 400);
  assert.equal((await a.call("POST", "/api/calls", { threadId: "nope", media: "audio", offer: OFFER })).status, 404);
  await b.call("POST", "/api/messages/block", { userId: a.id, blocked: true });
  assert.equal((await a.call("POST", "/api/calls", { threadId: t.id, media: "audio", offer: OFFER })).status, 403);
  await b.call("POST", "/api/messages/block", { userId: a.id, blocked: false });
  let s = (await admin.call("PUT", "/api/admin/chats", { turn: "turn:relay.example.com:3478 javascript:alert(1)", turnUser: "u", turnPass: "p", stun: "http://evil" })).data.settings;
  assert.equal(s.turn, "turn:relay.example.com:3478"); assert.equal(s.stun, "");
  const cfg = (await a.call("GET", "/api/calls/config")).data;
  assert.equal(cfg.relay, true); assert.deepEqual(cfg.ice, [{ urls: ["turn:relay.example.com:3478"], username: "u", credential: "p" }]);
  s = (await admin.call("PUT", "/api/admin/chats", { calls: false, stun: "stun:stun.l.google.com:19302", turn: "" })).data.settings;
  assert.equal(s.calls, false);
  assert.equal((await a.call("GET", "/api/calls/config")).data.on, false);
  assert.equal((await a.call("POST", "/api/calls", { threadId: t.id, media: "audio", offer: OFFER })).status, 403);
  await admin.call("PUT", "/api/admin/chats", { calls: true });
  assert.equal((await a.call("PUT", "/api/admin/chats", { calls: false })).status, 403, "only admins");
});

test("calls: the screen side is wired in (header buttons, call records, service worker leaves calls alone)", () => {
  const v = read("public/js/views/messages.js") + read("public/js/simchat/conversation.js"), c = read("public/js/calls.js");
  assert.match(v, /"Voice call"/); assert.match(v, /"Video call"/); assert.match(v, /f\.kind === "call"/);
  assert.match(c, /RTCPeerConnection/); assert.match(c, /\/api\/calls\/events/);
  assert.match(read("public/sw.js"), /pocket\|calls\|suite\)/);
  assert.match(read("public/js/main.js"), /initCalls/);
});

// ---- v2.87: profile pictures in Messages, and admin-approved profile type changes ----
test("v2.87: a profile picture is shown to people in the conversation, and to nobody else", async () => {
  const { a, b, t } = await pair();
  const stranger = await person();
  db.run("UPDATE users SET avatar=?, avatar_at=? WHERE id=?", Buffer.from("fakejpegbytes").toString("base64"), "2026-01-01T00:00:00Z", b.id);
  const conv = (await a.call("GET", `/api/messages/${t.id}`)).data;
  assert.match(conv.thread.other.avatar, new RegExp(`^/api/messages/avatar/${b.id}\\?v=`));
  const ok = await a.call.fetch(conv.thread.other.avatar); assert.equal(ok.status, 200); assert.equal(ok.headers.get("content-type"), "image/jpeg");
  assert.equal((await stranger.call.fetch(conv.thread.other.avatar)).status, 404, "someone who never chatted with them can't see it");
  await a.call("POST", `/api/messages/${t.id}`, { body: "hello" });
  assert.equal((await b.call("GET", "/api/messages")).data.threads[0].other.avatar, null, "Ann has no picture, so the list shows initials");
  const admin = await person({ admin: true });
  const found = (await admin.call("GET", `/api/messages/people?q=${encodeURIComponent(emailOf(b.id))}`)).data;
  assert.ok(JSON.stringify(found).includes("/api/messages/avatar/"));
});

test("v2.87: moving between Learning, Research and Business needs an administrator's approval", async () => {
  const learner = await person(), admin = await person({ admin: true });
  const set = (role) => db.run("UPDATE users SET profile=? WHERE id=?", JSON.stringify({ onboarded: true, role, phone: "+2348030000009" }), learner.id);
  const roleOf = () => JSON.parse(db.get("SELECT profile FROM users WHERE id=?", learner.id).profile).role;
  set("university");
  // inside Learning is still free
  assert.equal((await learner.call("PATCH", "/api/me", { profile: { role: "professional" } })).status, 200); assert.equal(roleOf(), "professional");
  // into Research or Business is not
  for (const to of ["researcher", "self-employed"]) { const r = await learner.call("PATCH", "/api/me", { profile: { role: to } }); assert.equal(r.status, 403, to); assert.match(r.data.error || JSON.stringify(r.data), /approval/i); }
  assert.equal(roleOf(), "professional");
  assert.equal((await learner.call("POST", "/api/me/migration", { to: "professional" })).status, 400, "already that type");
  assert.equal((await learner.call("POST", "/api/me/migration", { to: "admin" })).status, 400);
  const req = await learner.call("POST", "/api/me/migration", { to: "researcher", reason: "I am starting my MSc" });
  assert.equal(req.status, 200, JSON.stringify(req.data));
  assert.equal((await learner.call("POST", "/api/me/migration", { to: "self-employed" })).status, 409, "one request at a time");
  assert.equal((await learner.call("GET", "/api/me/migration")).data.pending.to, "researcher");
  assert.equal((await learner.call("GET", "/api/admin/migrations")).status, 403);
  assert.equal((await learner.call("POST", `/api/admin/migrations/${req.data.request.id}`, { action: "approve" })).status, 403, "a learner can't approve themselves");
  const list = (await admin.call("GET", "/api/admin/migrations")).data; assert.equal(list.pending, 1); assert.equal(list.requests[0].toName, "Research");
  assert.equal(roleOf(), "professional", "nothing changes before approval");
  assert.equal((await admin.call("POST", `/api/admin/migrations/${req.data.request.id}`, { action: "approve" })).status, 200);
  assert.equal(roleOf(), "researcher");
  assert.equal((await admin.call("POST", `/api/admin/migrations/${req.data.request.id}`, { action: "approve" })).status, 409, "decided once");
  assert.ok(db.get("SELECT id FROM notifications WHERE user_id=? AND title LIKE 'You''re now in Research%'", learner.id), "the learner is told");
  // and back out again needs approval too; a decline changes nothing
  assert.equal((await learner.call("PATCH", "/api/me", { profile: { role: "university" } })).status, 403);
  const r2 = await learner.call("POST", "/api/me/migration", { to: "university" });
  await admin.call("POST", `/api/admin/migrations/${r2.data.request.id}`, { action: "decline", note: "Stay in Research for now" });
  assert.equal(roleOf(), "researcher");
  assert.match((await learner.call("GET", "/api/me/migration")).data.last.note, /Stay in Research/);
  // first-time setup is open
  const fresh = await person(); db.run("UPDATE users SET profile=? WHERE id=?", JSON.stringify({}), fresh.id);
  assert.equal((await fresh.call("PATCH", "/api/me", { profile: { role: "self-employed" } })).status, 200);
});

test("v2.87: Messages back goes to the previous page; photos open in a viewer", () => {
  const v = read("public/js/views/messages.js") + read("public/js/simchat/conversation.js");
  assert.match(v, /history\.back\(\)/); assert.doesNotMatch(v, /class: "icon-btn msg-back"[^)]*data-link/);
  assert.match(v, /lightbox\(f\)/); assert.doesNotMatch(v, /class: "msg-img", href: f\.url, target: "_blank"/);
});

test("v2.87: read receipts: a message shows as read once the other person opens the conversation", async () => {
  const { a, b, t } = await pair();
  await a.call("POST", `/api/messages/${t.id}`, { body: "Did you get the notes?" });
  let r = (await a.call("GET", `/api/messages/${t.id}`)).data;
  assert.equal(r.messages.at(-1).read, false, "sent, not read"); assert.equal(r.peerRead, "");
  const seen = (await b.call("GET", `/api/messages/${t.id}`)).data; assert.ok(!seen.messages.at(-1).read, "their own view of someone else's message carries no receipt");
  await new Promise((x) => setTimeout(x, 5));
  r = (await a.call("GET", `/api/messages/${t.id}?after=${encodeURIComponent(r.messages.at(-1).at)}`)).data;
  assert.ok(r.peerRead, "the poll reports when the other side last read");
  r = (await a.call("GET", `/api/messages/${t.id}`)).data; assert.equal(r.messages.at(-1).read, true);
  await a.call("POST", `/api/messages/${t.id}`, { body: "Great, thanks" });
  assert.equal((await a.call("GET", `/api/messages/${t.id}`)).data.messages.at(-1).read, false, "a newer message waits to be read");
  // the Simrah team conversation: read once any administrator opens it
  const ann = await person(), ad = await person({ admin: true });
  const team = (await ann.call("POST", "/api/messages/start", { team: true })).data;
  await ann.call("POST", `/api/messages/${team.id}`, { body: "Help please" });
  assert.equal((await ann.call("GET", `/api/messages/${team.id}`)).data.messages.at(-1).read, false);
  await ad.call("GET", `/api/messages/${team.id}`);
  assert.equal((await ann.call("GET", `/api/messages/${team.id}`)).data.messages.at(-1).read, true);
});

// ---- v2.88: Simrah Gist in Apps, and the notification request ----
test("v2.88: notifications are requested for everyone unless an administrator switches the request off", async () => {
  const p = await person(), admin = await person({ admin: true });
  const st = (await p.call("GET", "/api/push/state")).data;
  assert.equal(st.required, true); assert.equal(st.on, false);
  await admin.call("PUT", "/api/admin/chats", { requireNotify: false });
  assert.equal((await p.call("GET", "/api/push/state")).data.required, false);
  await admin.call("PUT", "/api/admin/chats", { requireNotify: true });
  assert.equal((await p.call("GET", "/api/push/state")).data.required, true);
  assert.match(read("public/js/main.js"), /notifyGate/);
});

test("v2.88: Apps lists Simrah Chat (messages), Wallet and Simrah AI; Business and Research stay for their own members", async () => {
  const a = read("public/js/views/apps.js");
  for (const href of ['"/messages"', '"/wallet"', '"/chat"']) assert.ok(a.includes(href), href);
  assert.match(a, /"Simchat"/);
  assert.match(a, /\["business", "Business"[^\]]*"business"\]/); assert.match(a, /\["research", "Research"[^\]]*"research"\]/);
  const { SIMRAH_APPS, APP_GROUPS } = await import("../public/js/simrahFeatures.js");
  for (const id of ["gist", "wallet", "chat"]) assert.ok(SIMRAH_APPS.some((x) => x.id === id), id);
  assert.ok(SIMRAH_APPS.every((x) => APP_GROUPS.some((g) => g[0] === x.group)), "every app is in a group");
  const s = await person(); const cfg = (await s.call("GET", "/api/config")).data;
  assert.deepEqual(cfg.services, { messages: true, wallet: true });
});

test("v2.88: an administrator chooses what shows on the Apps screen, and who may use Gist and the Wallet", async () => {
  const admin = await person({ admin: true }), p = await person();
  const lists = ({ hidden, featured }) => ({ hidden, featured }); // v3.7.4 added app folders beside these two
  assert.deepEqual(lists((await p.call("GET", "/api/config")).data.appsScreen), { hidden: [], featured: [] });
  assert.equal((await p.call("PUT", "/api/admin/control", { appsScreen: { hidden: ["gist"] } })).status, 403);
  const r = await admin.call("PUT", "/api/admin/control", { appsScreen: { hidden: ["gist", "bad id!", "chef"], featured: ["wallet", "chat"] } });
  assert.equal(r.status, 200); assert.deepEqual(lists(r.data.appsScreen), { hidden: ["gist", "chef"], featured: ["wallet", "chat"] });
  const cfg = (await p.call("GET", "/api/config")).data;
  assert.deepEqual(cfg.appsScreen.featured, ["wallet", "chat"]);
  // partial saves keep the other list
  assert.deepEqual(lists((await admin.call("PUT", "/api/admin/control", { appsScreen: { featured: [] } })).data.appsScreen), { hidden: ["gist", "chef"], featured: [] });
  // Gist and the Wallet are feature switches with the same who-sees-what controls as every other feature
  const list = r.data.featureList.map((f) => f.id); assert.ok(list.includes("gist") && list.includes("wallet"));
  await admin.call("PUT", "/api/admin/control", { features: { gist: false } });
  assert.equal((await p.call("GET", "/api/config")).data.features.gist, false);
  await admin.call("PUT", "/api/admin/control", { features: { gist: true }, appsScreen: { hidden: [] } });
});
