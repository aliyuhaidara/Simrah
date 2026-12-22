// v2.94: Simchat groups, reply/react/edit/forward, polls, view once, privacy, chat lock, status, broadcast, later; Igala.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";
const mock = await startMockAi(0), dataDir = mkdtempSync(join(tmpdir(), "studyloop-v294-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });
const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const S = await import("../src/simchat.js");
let server, base, n = 0;
before(async () => { openDatabase(); server = createServer(handle); await new Promise((r) => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}`; });
after(() => { server.closeAllConnections?.(); server.close(); mock.server.close(); rmSync(dataDir, { recursive: true, force: true }); });
async function person(name, admin) {
  let cookie = ""; const email = `p${++n}@example.com`;
  const call = async (method, path, body, headers = {}) => { const raw = Buffer.isBuffer(body), res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body && !raw ? { "content-type": "application/json" } : {}), ...headers }, body: body ? (raw ? body : JSON.stringify(body)) : undefined }); const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0]; const type = res.headers.get("content-type") || ""; return { status: res.status, headers: res.headers, data: type.includes("json") ? await res.json() : Buffer.from(await res.arrayBuffer()) }; };
  db.run("DELETE FROM auth_attempts"); const r = await call("POST", "/api/auth/signup", { email, name, password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) }); assert.equal(r.status, 200, JSON.stringify(r.data));
  const id = db.get("SELECT id FROM users WHERE email=?", email).id; if (admin) db.run("UPDATE users SET role='admin' WHERE id=?", id);
  const M = "/api/messages"; return { id, email, name, call, get: (p) => call("GET", M + p), post: (p, b = {}) => call("POST", M + p, b), patch: (p, b) => call("PATCH", M + p, b), put: (p, b) => call("PUT", M + p, b), del: (p) => call("DELETE", M + p) };
}
const ok = (r, s = 200) => { assert.equal(r.status, s, JSON.stringify(r.data).slice(0, 300)); return r.data; };
const chat = async (a, b, words = "Hello") => { const t = ok(await a.post("/start", { to: b.email })); ok(await a.post(`/${t.id}`, { body: words })); return t.id; };
const PNG = Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.alloc(400, 7)]);

test("reply, react, edit, star, delete for me, and changes that reach the other phone", async () => {
  const a = await person("Ada Obi"), b = await person("Musa Bello"), c = await person("Stranger One"), id = await chat(a, b, "Are you coming?");
  const seen = ok(await b.get(`/${id}`)), q = seen.messages[0]; assert.equal(seen.thread.presence.online, true, "Ada is here now");
  const r = ok(await b.post(`/${id}`, { body: "Yes, at 4", reply: q.id, cid: "abc-12345678" })).message; assert.deepEqual([r.reply.from, r.reply.text], ["Ada Obi", "Are you coming?"]);
  const twice = ok(await b.post(`/${id}`, { body: "Yes, at 4", cid: "abc-12345678" })).message; assert.equal(twice.id, r.id, "a message sent again after a dropped connection is not doubled");
  assert.equal(ok(await b.post(`/m/${q.id}/react`, { emoji: "👍" })).message.reacts[0].e, "👍"); assert.equal((await b.post(`/m/${q.id}/react`, { emoji: "<b>x</b>" })).status, 400);
  ok(await b.post(`/m/${r.id}/edit`, { body: "Yes, at 5" })); assert.equal((await a.post(`/m/${r.id}/edit`, { body: "no" })).status, 403);
  const upd = ok(await a.get(`/${id}?after=${r.at}&since=${seen.now}`)); assert.equal(upd.messages.length, 0); assert.deepEqual(upd.changed.map((m) => [m.body, !!m.edited, m.reacts?.[0]?.who[0] || ""]), [["Are you coming?", false, "Musa Bello"], ["Yes, at 5", true, ""]]);
  db.run("UPDATE dm_messages SET created_at=? WHERE id=?", new Date(Date.now() - 16 * 60_000).toISOString(), r.id); assert.equal((await b.post(`/m/${r.id}/edit`, { body: "late" })).status, 403);
  ok(await a.post(`/m/${q.id}/star`)); assert.equal(ok(await a.get("/starred")).messages[0].body, "Are you coming?"); assert.equal(ok(await b.get("/starred")).messages.length, 0);
  ok(await b.post(`/m/${q.id}/hide`)); assert.ok(!ok(await b.get(`/${id}`)).messages.some((m) => m.id === q.id)); assert.ok(ok(await a.get(`/${id}`)).messages.some((m) => m.id === q.id));
  const t0 = ok(await a.get(`/${id}`)).now; ok(await b.del(`/m/${r.id}`)); assert.equal(ok(await a.get(`/${id}?after=${new Date().toISOString()}&since=${t0}`)).changed.find((m) => m.id === r.id).deleted, true);
  for (const p of [`/m/${q.id}/react`, `/m/${q.id}/star`, `/m/${q.id}/forward`, `/m/${q.id}/pin`, `/m/${q.id}/vote`]) assert.equal((await c.post(p, { emoji: "👍", to: [id], picks: [0] })).status, 404, p);
  for (const p of [`/${id}`, `/${id}/info`, `/${id}/media`, `/${id}/export`, `/search?q=coming&thread=${id}`]) assert.equal((await c.get(p)).status, 404, p);
});

test("groups: made, joined, governed, left; strangers and removed people stay out", async () => {
  const a = await person("Ada Obi"), b = await person("Musa Bello"), c = await person("Chidi Eze"), d = await person("Dan Out"); await chat(a, b);
  const g = ok(await a.post("/groups", { title: "SS3 Science", about: "Exam prep", people: [b.id, c.email, "nobody@example.com", d.id] })); const id = g.thread.id;
  assert.equal(g.thread.group.members, 3); assert.equal(g.ask.length, 2, "an unknown email, and someone Ada has never talked to given by id");
  ok(await a.post(`/${id}`, { body: "Welcome @Musa Bello", mentions: [b.id] })); const list = ok(await b.get("")).threads.find((t) => t.id === id); assert.deepEqual([list.other.name, list.unread, list.mentioned, list.last], ["SS3 Science", 1, true, "Ada: Welcome @Musa Bello"]);
  const m = ok(await b.get(`/${id}`)).messages.at(-1); assert.equal(m.from, "Ada Obi"); assert.equal((await d.get(`/${id}`)).status, 404); assert.equal((await d.post(`/${id}`, { body: "x" })).status, 404); assert.equal((await d.get(`/gphoto/${id}`)).status, 404);
  assert.equal((await b.patch(`/${id}/group`, { title: "Mine" })).status, 403); assert.equal((await b.post(`/${id}/members/${c.id}`, { remove: true })).status, 403);
  ok(await a.patch(`/${id}/group`, { rules: { send: "admins" } })); assert.equal((await b.post(`/${id}`, { body: "hi" })).status, 403); ok(await a.post(`/${id}/members/${b.id}`, { role: "admin" })); ok(await b.post(`/${id}`, { body: "hi" }));
  assert.equal((await b.post(`/${id}/members/${a.id}`, { remove: true })).status, 403, "the maker can't be thrown out");
  const link = ok(await a.post(`/${id}/link`)).link; assert.equal(ok(await d.get(`/invite/${link}`)).title, "SS3 Science"); ok(await d.post(`/invite/${link}`));
  const late = ok(await d.get(`/${id}`)); assert.ok(!late.messages.some((x) => /Welcome/.test(x.body)), "someone new doesn't read what was said before"); assert.match(late.messages[0].body, /joined with the invitation link/); assert.equal((await d.get(`/search?q=Welcome`)).data.hits.length, 0);
  ok(await a.post(`/${id}/members/${d.id}`, { remove: true })); assert.equal((await d.get(`/${id}`)).status, 404); assert.equal((await d.post(`/invite/${link}`)).status, 403); const fresh = ok(await a.post(`/${id}/link`, { reset: true })).link; assert.notEqual(fresh, link); assert.equal((await d.get(`/invite/${link}`)).status, 404);
  assert.equal((await d.post(`/m/${m.id}/react`, { emoji: "👍" })).status, 404); const info = ok(await a.get(`/m/${m.id}/info`)); assert.deepEqual(info.people.map((p) => [p.name, p.state]).sort(), [["Chidi Eze", "sent"], ["Musa Bello", "read"]]);
  ok(await a.del(`/m/${ok(await b.post(`/${id}`, { body: "rude" })).message.id}`)); ok(await a.post(`/${id}/leave`)); ok(await b.post(`/${id}/leave`)); assert.equal(ok(await c.get(`/${id}`)).thread.group.admin, true, "a group is never left without an admin"); ok(await c.post(`/${id}/leave`)); assert.equal(db.get("SELECT COUNT(*) n FROM dm_messages WHERE thread_id=?", id).n, 0);
});

test("channels: only admins post, readers don't see each other", async () => {
  const a = await person("Owner"), b = await person("Reader One"), c = await person("Reader Two"), g = ok(await a.post("/groups", { title: "News", channel: true })), id = g.thread.id, link = ok(await a.get(`/${id}/info`)).link; ok(await a.post(`/${id}`, { body: "First post" }));
  for (const p of [b, c]) ok(await p.post(`/invite/${link}`)); const r = ok(await b.get(`/${id}`)); assert.ok(r.messages.some((m) => m.body === "First post" && m.from === "News" && !m.fromId)); assert.equal((await b.post(`/${id}`, { body: "x" })).status, 403); assert.equal(ok(await b.get(`/${id}/info`)).people.length, 0); assert.equal(ok(await a.get(`/${id}/info`)).people.length, 3);
});

test("files: view once, forward, and parts of a file for iPhones", async () => {
  const a = await person("Ada Obi"), b = await person("Musa Bello"), c = await person("Chidi Eze"), id = await chat(a, b), id2 = await chat(b, c);
  const once = ok(await a.put(`/${id}/file?name=s.png&once=1`, PNG)).message; assert.equal(once.file.url, ""); const got = ok(await b.get(`/${id}`)).messages.at(-1); assert.ok(got.file.url); assert.equal((await b.post(`/m/${got.id}/forward`, { to: [id2] })).status, 400);
  assert.equal((await b.call("GET", got.file.url)).data.length, PNG.length); assert.equal((await b.call("GET", got.file.url)).status, 410); assert.equal(ok(await b.get(`/${id}`)).messages.at(-1).file.opened, true); await new Promise((r) => setTimeout(r, 50)); assert.equal(readdirSync(join(dataDir, "message-files")).length, 0, "it is gone from the server");
  const pic = ok(await a.put(`/${id}/file?name=p.png`, PNG)).message; const part = await b.call("GET", pic.file.url, undefined, { range: "bytes=0-7" }); assert.deepEqual([part.status, part.data.length, part.headers.get("content-range")], [206, 8, `bytes 0-7/${PNG.length}`]);
  const f = ok(await b.post(`/m/${pic.id}/forward`, { to: [id2, "dm_nope"] })); assert.deepEqual([f.sent.length, f.failed.length, f.sent[0].message.fwd], [1, 1, 1]); ok(await a.del(`/m/${pic.id}`)); assert.equal((await c.call("GET", f.sent[0].message.file.url)).status, 200, "a forwarded photo is its own copy"); assert.equal((await a.call("GET", f.sent[0].message.file.url)).status, 404);
});

test("polls, events, location, contact", async () => {
  const a = await person("Ada Obi"), b = await person("Musa Bello"), id = await chat(a, b), p = ok(await a.post(`/${id}/card`, { kind: "poll", q: "Where?", options: ["Library", "Hall", "Library", " "] })).message; assert.deepEqual(p.file.options, ["Library", "Hall"]);
  ok(await b.post(`/m/${p.id}/vote`, { picks: [1, 0] })); const v = ok(await a.get(`/${id}`)).messages.at(-1).file; assert.deepEqual(v.votes, [[], ["Musa Bello"]]); ok(await b.post(`/m/${p.id}/vote`, { picks: [] })); assert.equal(ok(await a.get(`/${id}`)).messages.at(-1).file.voters, 0);
  for (const bad of [{ kind: "poll", q: "x", options: ["1"] }, { kind: "event", title: "Past", at: "2020-01-01" }, { kind: "location" }, { kind: "contact", name: "x", phone: "1" }, { kind: "money", amount: 5 }]) assert.equal((await a.post(`/${id}/card`, bad)).status, 400, JSON.stringify(bad));
  ok(await a.post(`/${id}/card`, { kind: "location", lat: 7.8, lng: 6.74, name: "Lokoja" })); ok(await a.post(`/${id}/card`, { kind: "event", title: "Revision", at: new Date(Date.now() + 864e5).toISOString() })); assert.equal(ok(await b.get("")).threads.find((t) => t.id === id).last, "📅 Revision");
});

test("privacy, mute, archive, chat lock", async () => {
  const a = await person("Ada Obi"), b = await person("Musa Bello"), id = await chat(a, b); ok(await b.get(`/${id}`)); assert.equal(ok(await a.get(`/${id}`)).messages[0].read, true);
  ok(await b.put("/privacy", { receipts: false, lastSeen: false, about: "At work" })); const r = ok(await a.get(`/${id}`)); assert.deepEqual([r.messages[0].read, r.messages[0].got, r.thread.presence, r.thread.about], [false, true, null, "At work"]); assert.equal(ok(await b.get(`/${id}`)).thread.presence, null, "hiding yours hides theirs from you");
  const bell = () => db.get("SELECT COUNT(*) n FROM notifications WHERE user_id=? AND url=? AND read_at IS NULL", b.id, `/messages/${id}`).n; ok(await b.patch(`/${id}/flags`, { mute: 8, pinned: true })); ok(await a.post(`/${id}`, { body: "quiet" })); assert.equal(bell(), 0); assert.equal(ok(await b.get("/unread")).n, 0); assert.equal(ok(await b.get("")).threads[0].unread, 1); ok(await b.patch(`/${id}/flags`, { mute: 0 }));
  assert.equal((await b.patch(`/${id}/flags`, { locked: true })).status, 409); assert.equal((await b.post("/lock", { pin: "12" })).status, 400); ok(await b.post("/lock", { pin: "4821" })); ok(await b.patch(`/${id}/flags`, { locked: true })); ok(await b.post("/lock", { shut: true }));
  assert.equal((await b.get(`/${id}`)).status, 423); const l = ok(await b.get("")); assert.deepEqual([l.threads.length, l.locked], [0, 1]); assert.equal(ok(await b.get("/search?q=quiet")).hits.length, 0); assert.equal((await b.get(`/${id}/export`)).status, 423); assert.equal((await b.patch(`/${id}/flags`, { locked: false })).status, 423);
  ok(await a.post(`/${id}`, { body: "secret plan" })); assert.equal(db.get("SELECT body FROM notifications WHERE user_id=? AND url=? ORDER BY created_at DESC", b.id, `/messages/${id}`).body, "In a locked chat");
  assert.equal((await b.post("/lock", { open: "0000" })).status, 403); ok(await b.post("/lock", { open: "4821" })); assert.equal(ok(await b.get(`/${id}`)).messages.at(-1).body, "secret plan"); ok(await b.post("/lock", { shut: true })); for (let i = 0; i < 5; i++) await b.post("/lock", { open: "0000" }); assert.equal((await b.post("/lock", { open: "4821" })).status, 429); ok(await b.post("/lock", { forget: true })); assert.ok(!ok(await b.get(`/${id}`)).messages.length, "forgetting the PIN never opens the chat");
});

test("status, broadcast, scheduled, disappearing", async () => {
  const a = await person("Ada Obi"), b = await person("Musa Bello"), c = await person("Chidi Eze"), x = await person("Stranger"); const id = await chat(a, b); await chat(a, c);
  ok(await a.post("/status", { body: "Exams begin Monday", look: "plum" })); const s = ok(await b.get("/status")).people[0]; assert.deepEqual([s.name, s.fresh, s.items[0].look], ["Ada Obi", true, "plum"]); assert.equal(ok(await x.get("/status")).people.length, 0); assert.equal((await x.post(`/status/${s.items[0].id}/seen`)).status, 404);
  ok(await b.post(`/status/${s.items[0].id}/seen`)); ok(await b.post(`/status/${s.items[0].id}/reply`, { text: "Good luck", emoji: true })); assert.deepEqual(ok(await a.get("/status")).mine.items[0].views.map((v) => [v.name, v.emoji]), [["Musa Bello", "❤️"]]); assert.match(ok(await a.get(`/${id}`)).messages.at(-1).reply.from, /Status/);
  ok(await a.put("/privacy", { status: { mode: "except", people: [b.id] } })); assert.equal(ok(await b.get("/status")).people.length, 0); assert.equal(ok(await c.get("/status")).people.length, 1); const pic = ok(await a.put("/status/file?name=p.png", PNG)).mine.items.at(-1); assert.equal((await c.call("GET", pic.url)).status, 200); assert.equal((await b.call("GET", pic.url)).status, 404);
  assert.equal((await a.post("/lists", { name: "Class", people: [b.id, x.id] })).status, 400); const l = ok(await a.post("/lists", { name: "Class", people: [b.id, c.id] })).lists[0]; assert.deepEqual(ok(await a.post(`/lists/${l.id}/send`, { body: "Meeting at 5" })), { sent: 2, missed: 0 });
  assert.equal((await a.post(`/${id}/schedule`, { body: "x", at: "2020-01-01" })).status, 400); ok(await a.post(`/${id}/schedule`, { body: "Happy birthday", at: new Date(Date.now() + 60_000).toISOString() })); db.run("UPDATE dm_scheduled SET at=?", new Date().toISOString()); await S.runSimchat(); await S.runSimchat(); assert.equal(ok(await b.get(`/${id}`)).messages.filter((m) => m.body === "Happy birthday").length, 1);
  ok(await a.patch(`/${id}/flags`, { disappear: 86400 })); const m = ok(await a.post(`/${id}`, { body: "gone soon" })).message; assert.ok(m.expires); db.run("UPDATE dm_messages SET expires_at=? WHERE id=?", new Date(Date.now() - 1).toISOString(), m.id); assert.ok(!ok(await b.get(`/${id}`)).messages.some((y) => y.id === m.id)); await S.runSimchat(); assert.ok(!db.get("SELECT 1 FROM dm_messages WHERE id=?", m.id));
});

test("group calls introduce everyone and leave a record", async () => {
  const a = await person("Ada Obi"), b = await person("Musa Bello"), x = await person("Stranger"); await chat(a, b); const id = ok(await a.post("/groups", { title: "Team", people: [b.id] })).thread.id;
  ok(await a.post(`/${id}/groupcall/join`, { media: "audio" })); assert.equal((await x.post(`/${id}/groupcall/join`)).status, 404); assert.equal(ok(await b.get(`/${id}`)).thread.call.n, 1); const j = ok(await b.post(`/${id}/groupcall/join`, { media: "audio" })); assert.deepEqual(j.peers.map((p) => p.id), [a.id]);
  ok(await b.post(`/${id}/groupcall/signal`, { to: a.id, kind: "offer", data: { type: "offer", sdp: "v=0" } })); const e = ok(await a.get(`/${id}/groupcall?after=0`)).events; assert.deepEqual(e.map((y) => y.kind), ["hello", "offer"]); assert.equal(ok(await a.get(`/${id}/groupcall?after=${e.at(-1).seq}`)).events.length, 0);
  ok(await a.post(`/${id}/groupcall/leave`)); ok(await b.post(`/${id}/groupcall/leave`)); await new Promise((r) => setTimeout(r, 30)); assert.equal(ok(await a.get(`/${id}`)).messages.at(-1).file.kind, "call"); assert.equal((await a.call("POST", "/api/calls", { threadId: id, media: "audio", offer: { type: "offer", sdp: "v=0" } })).status, 400);
});

test("Igala is offered everywhere a Nigerian language is", async () => {
  const [T, N, L, D, P, B, R] = await Promise.all(["../src/translate.js", "../src/nigerianLanguages.js", "../src/languages.js", "../src/deenDeep.js", "../public/js/learn/phrases.js", "../src/routes/docs.js", "../src/engine/profile.js"].map((x) => import(x)));
  assert.ok(T.LANGUAGES.some(([c, x]) => c === "igl" && x === "Igala")); assert.match(T.LANG_NOTES.igl, /never fill a gap with a Yoruba/); assert.ok(N.NG_LANG_BY.igl && !N.NG_LANG_BY.igl.speak); assert.equal(L.LESSON_LANGS.igl.name, "Igala"); assert.ok(D.DEEN_LANGS.includes("igl")); assert.ok(P.COURSES.find((c) => c.code === "igl").ng); assert.ok(P.COURSES.find((c) => c.code === "igl").ai, "no hand-written Igala lessons are claimed"); assert.ok(B.DOC_LANGS.includes("Igala")); assert.ok(R.RESEARCH_LANGUAGES.includes("Igala"));
  const X = await import("../src/simrahNext.js"), u = await person("Igala Reader"); X.savePrefs(u.id, { lang: "igl" }); assert.equal(X.prefsOf(u.id).lang, "igl", "the chosen reply language is remembered");
});

test("message words: bold, italic, links and names, and never inside other words", async () => {
  const { pieces, plain, onlyEmoji } = await import("../public/js/simchat/words.js");
  assert.deepEqual(pieces("a *b c* d"), ["a ", { tag: "strong", kids: ["b c"] }, " d"]); assert.deepEqual(pieces("2*3*4 and snake_case_name"), ["2*3*4 and snake_case_name"]); assert.deepEqual(pieces("* not bold *"), ["* not bold *"]);
  assert.deepEqual(pieces("see https://a.ng/x_y_z."), ["see ", { url: "https://a.ng/x_y_z" }, "."]); assert.deepEqual(pieces("hi @Musa Bello!", ["Musa Bello", "Musa"]), ["hi ", { at: "Musa Bello" }, "!"]); assert.equal(plain("*Hi* _you_ `x`"), "Hi you x");
  assert.ok(onlyEmoji("🎉👍")); assert.ok(!onlyEmoji("ok 👍")); assert.ok(!onlyEmoji("7"));
});

test("Simrah in a chat answers from that chat only, and never sees view-once items", async () => {
  const a = await person("Ada Obi"), b = await person("Musa Bello"), c = await person("Stranger"), id = await chat(a, b, "Bring the blue file"); ok(await a.put(`/${id}/file?name=p.png&once=1&text=hidden-words`, PNG));
  assert.equal((await c.post(`/${id}/ai`, { do: "catchup" })).status, 404); const n0 = mock.requests?.length || 0; const r = await b.post(`/${id}/ai`, { do: "catchup" }); assert.equal(r.status, 200, JSON.stringify(r.data)); assert.ok(r.data.text);
  if (mock.requests) assert.ok(!JSON.stringify(mock.requests.slice(n0)).includes("hidden-words"));
});

test("a deleted account leaves its groups with an admin, and takes its status with it", async () => {
  const a = await person("Ada Obi"), b = await person("Musa Bello"); await chat(a, b); const id = ok(await a.post("/groups", { title: "Team", people: [b.id] })).thread.id; ok(await a.post("/status", { body: "hello" }));
  const { removeAccount } = await import("../src/routes/control.js"); await removeAccount(db.get("SELECT * FROM users WHERE id=?", a.id), { force: true, deletePack: async () => {} });
  const g = ok(await b.get(`/${id}`)).thread.group; assert.deepEqual([g.members, g.admin], [1, true]); assert.equal(ok(await b.get("/status")).people.length, 0); ok(await b.get(""));
});
