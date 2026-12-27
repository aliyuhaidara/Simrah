// v2.92 My Faith: every reference is real, only Christians get in, and the Bible, plans, journal, groups, lessons and answers work.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { tmpdir } from "node:os";
import { join } from "node:path";

let aiCalls = 0, aiReply = () => ({}), bibleDown = false;
const fake = createServer(async (q, r) => {
  if (q.url.startsWith("/api/")) { // the open Bible service
    if (bibleDown) { r.writeHead(503); return r.end(); } if (q.url.includes("efi_nt/GEN")) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": "application/json" });
    if (q.url.includes("available")) return r.end(JSON.stringify({ translations: [{ id: "yor_test", name: "Bibeli", englishName: "Yoruba Bible", shortName: "YOR", language: "yor", numberOfBooks: 66, licenseUrl: "https://example.org/l" }, { id: "ikw_nc", name: "No trade", language: "yor", numberOfBooks: 27, license: { commercialUse: "not-allowed" } }, { id: "efi_nt", name: "Efik NT", language: "efi", numberOfBooks: 27 }, { id: "fra_x", name: "French", language: "fra", numberOfBooks: 66 }] }));
    return r.end(JSON.stringify({ chapter: { content: [{ type: "heading", text: "x" }, { type: "verse", number: 1, text: "Ní ìbẹ̀rẹ̀" }, { type: "verse", number: 3, text: "Kẹta" }] } }));
  }
  aiCalls++; const c = []; for await (const x of q) c.push(x); r.writeHead(200, { "content-type": "application/json" });
  r.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(aiReply(Buffer.concat(c).toString())) }] }, finishReason: "STOP" }], usageMetadata: {} }));
});
await new Promise((r) => fake.listen(0, "127.0.0.1", r)); const url = `http://127.0.0.1:${fake.address().port}`;
const dataDir = mkdtempSync(join(tmpdir(), "simrah-292-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "m", AI_API_KEY: "k", AI_BASE_URL: url, BIBLE_API: url, AI_RETRY_PAUSE_MS: "0", REQUIRE_INVITE: "false" });
const { handle } = await import("../src/app.js"), { openDatabase, db } = await import("../src/db.js"), { createInvite } = await import("../src/auth.js"), F = await import("../src/faith.js"), B = await import("../src/bible.js");
const { BOOKS, parseRef } = await import("../public/js/faith/books.js"), D = await import("../public/js/faith/daily.js"), P = await import("../public/js/faith/prayers.js"), G = await import("../public/js/faith/play.js"), S = await import("../public/js/faith/school.js"), { PLANS } = await import("../public/js/faith/plans.js");
let server, base; const day = new Date().toISOString().slice(0, 10);
before(async () => { openDatabase(); server = createServer(handle); await new Promise((r) => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}`; });
after(() => { server.close(); fake.close(); rmSync(dataDir, { recursive: true, force: true }); });
let n = 0;
async function learner(religion, { admin = false, name = "Ada Obi" } = {}) {
  db.run("DELETE FROM auth_attempts"); const email = `f${++n}@example.com`, r = await fetch(`${base}/api/auth/signup`, { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ email, name, password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) }) });
  assert.ok(r.ok, await r.clone().text()); const cookie = r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "); db.run("UPDATE users SET role=?, profile=? WHERE email=?", admin ? "admin" : "student", JSON.stringify({ role: "university", religion, onboarded: true }), email);
  const call = async (method, path, body) => { const x = await fetch(base + path, { method, headers: { "content-type": "application/json", origin: base, cookie }, body: body ? JSON.stringify(body) : undefined }); return { status: x.status, d: /json/.test(x.headers.get("content-type") || "") ? await x.json() : await x.arrayBuffer() }; };
  return { id: db.get("SELECT id FROM users WHERE email=?", email).id, get: (p) => call("GET", p), post: (p, b = {}) => call("POST", p, b), put: (p, b) => call("PUT", p, b), patch: (p, b) => call("PATCH", p, b), del: (p) => call("DELETE", p) };
}

test("every scripture reference exists in both Bibles, and the chapter counts are right", () => {
  const bibles = ["kjv", "web"].map((v) => JSON.parse(gunzipSync(B.packed(v))));
  for (const b of bibles) BOOKS.forEach((k, i) => assert.equal(b[i].length, k.chapters, k.name)); assert.equal(BOOKS.length, 66);
  const refs = [...D.VERSES, ...D.DEVOTIONS.map((d) => d[1]), ...D.feasts(2027).map((f) => f.ref).filter(Boolean), ...P.NEEDS.map((x) => x[3]), ...P.ACTS.map((a) => a[2]), ...Object.values(P.MYSTERIES).flatMap((m) => m[1].map((x) => x[1])), ...G.QUIZ.map((q) => q.ref), ...G.SAID.map((s) => s[1]), ...G.MEMORY, ...G.TIMELINE.map((t) => t[2]), ...G.PEOPLE.flatMap((p) => p[4]), ...S.LESSONS.flatMap((l) => l.refs), ...BOOKS.map((b) => `${b.name} ${b.key}`)];
  assert.ok(refs.length > 500); for (const r of refs) for (const v of ["kjv", "web"]) assert.ok(B.passage(r, v)?.text, `${r} in ${v}`);
  assert.equal(parseRef("3 John 40:2"), null); assert.match(B.passage("John 3:16").text, /^For God so loved the world/);
});
test("plans cover what they promise, and lessons and quizzes are sound", () => {
  const all = BOOKS.flatMap((b) => Array.from({ length: b.chapters }, (_, i) => `${b.id}.${i + 1}`)), year = PLANS.find((p) => p.id === "year");
  assert.equal(year.days.length, 365); assert.deepEqual(new Set(year.days.flat()), new Set(all)); assert.equal(year.days.flat().length, all.length); for (const p of PLANS) for (const d of p.days) { assert.ok(d.length, p.id); for (const c of d) assert.ok(all.includes(c), `${p.id} ${c}`); }
  assert.equal(S.LESSONS.length, 40); assert.equal(new Set(S.LESSONS.map((l) => l.id)).size, 40); for (const l of S.LESSONS) { assert.equal(l.quiz.length, 3); for (const q of l.quiz) { assert.equal(q.w.length, 2); assert.ok(!q.w.includes(q.a)); } } for (const q of G.QUIZ) { assert.equal(q.w.length, 3, q.q); assert.ok(!q.w.includes(q.a)); }
});
test("only Christians and administrators can open it", async () => {
  for (const [r, want] of [["islam", 403], ["personal", 403], ["christianity", 200]]) { const u = await learner(r); assert.equal((await u.get("/api/faith")).status, want, r); assert.equal((await u.get("/api/faith/bible/kjv/JHN/3")).status, want); assert.equal((await u.get("/api/faith/download/kjv")).status, want); assert.equal((await u.get("/api/videos?scope=faith&subject=general")).status, want); assert.equal((await u.get("/api/admin/faith")).status, 403); }
  const a = await learner("islam", { admin: true }); assert.equal((await a.get("/api/faith")).status, 200); assert.equal((await a.get("/api/admin/faith")).status, 200); assert.equal((await fetch(`${base}/api/faith`)).status, 401);
});
test("the Bible: chapters, search, highlights, and a Yoruba Bible that fails kindly", async () => {
  const u = await learner("christianity"), c = await u.get("/api/faith/bible/web/PSA/23"); assert.equal(c.d.verses.length, 6); assert.equal((await u.get("/api/faith/bible/kjv/PSA/151")).status, 404);
  assert.equal(JSON.parse(gunzipSync(Buffer.from((await u.get("/api/faith/download/web")).d))).length, 66);
  const s = await u.get("/api/faith/search?q=in%20the%20beginning&v=kjv"); assert.ok(s.d.hits.some((h) => h.ref === "Genesis 1:1")); assert.equal((await u.get("/api/faith/search?q=1%20cor%2013:4")).d.path.book, "1CO");
  await u.put("/api/faith/marks", { k: "JHN.3.16", color: "gold", note: "My verse" }); assert.equal((await u.get("/api/faith/marks/JHN/3")).d.marks[0].note, "My verse"); assert.match((await u.get("/api/faith/marks")).d.marks[0].text, /loved the world/); assert.equal((await u.put("/api/faith/marks", { k: "XXX.1.1", color: "gold" })).status, 400); await u.put("/api/faith/marks", { k: "JHN.3.16" }); assert.equal((await u.get("/api/faith/marks")).d.marks.length, 0);
  assert.deepEqual((await u.get("/api/faith/versions")).d.versions.map((v) => v.id), ["kjv", "web", "efi_nt", "yor_test"]); assert.deepEqual((await u.get("/api/faith/bible/yor_test/GEN/1")).d.verses, ["Ní ìbẹ̀rẹ̀", "", "Kẹta"]);
  bibleDown = true; assert.equal((await u.get("/api/faith/bible/yor_test/GEN/1")).status, 200, "a chapter read before is kept"); const no = await u.get("/api/faith/bible/yor_test/GEN/2"); assert.equal(no.status, 503); assert.match(no.d.error, /always work/); bibleDown = false;
  const nt = await u.get("/api/faith/bible/efi_nt/GEN/1"); assert.equal(nt.status, 404); assert.match(nt.d.error, /only the New Testament/); assert.equal((await u.get("/api/faith/bible/yor_test/GEN/1")).d.license, "https://example.org/l");
});
test("days, streak, plans, journal, notes, lessons, memory verses and games", async () => {
  const u = await learner("christianity"), other = await learner("christianity"); await u.put("/api/faith/settings", { setup: true, version: "web", tradition: "baptist", remind: { morning: { on: true, at: "06:00" } } });
  let h = (await u.get(`/api/faith?day=${day}`)).d; assert.equal(h.settings.version, "web"); assert.equal(h.streak, 0); assert.ok(h.verse.text && h.devotion.text && h.next.length);
  assert.equal((await u.post("/api/faith/day", { day, read: true })).d.streak, 1);
  await u.post("/api/faith/plans/peace", { action: "start", day }); let p = (await u.post("/api/faith/plans/peace", { index: 0, day })).d.plans[0]; assert.deepEqual([p.next, p.done.length, p.total], [1, 1, 7]); assert.deepEqual((await u.get(`/api/faith?day=${day}`)).d.today.chapters, ["PHP.4"]); assert.equal((await u.post("/api/faith/plans/peace", { index: 99, day })).status, 400);
  const pr = (await u.post("/api/faith/prayers", { text: "A job for my brother", about: "Emeka" })).d.prayers[0]; assert.equal((await other.patch(`/api/faith/prayers/${pr.id}`, { answered: true })).status, 404); assert.equal((await other.get("/api/faith/prayers")).d.prayers.length, 0);
  await u.patch(`/api/faith/prayers/${pr.id}`, { prayed: true, day }); await u.patch(`/api/faith/prayers/${pr.id}`, { prayed: true, day }); const done = (await u.patch(`/api/faith/prayers/${pr.id}`, { answered: true, story: "He starts Monday", day })).d.prayers[0]; assert.equal(done.prayed, 1); assert.equal(done.answered, day); assert.equal(done.text, "A job for my brother");
  const note = (await u.post("/api/faith/notes", { title: "Grace", body: "John 3:16", meta: { preacher: "Pastor Ben" } })).d; assert.equal((await other.del(`/api/faith/notes/${note.id}`)).status, 404); assert.equal((await u.patch(`/api/faith/notes/${note.id}`, { title: "Grace alone", body: "x" })).d.notes[0].title, "Grace alone");
  const c = S.COURSES[0]; let r; for (const l of c.lessons) r = await u.post(`/api/faith/lessons/${l.id}`, { score: 100, day }); assert.equal(r.d.courseDone, true); await u.post(`/api/faith/lessons/${c.lessons[0].id}`, { score: 0, day }); assert.equal((await u.get("/api/faith")).d.done[c.lessons[0].id], 100, "the best score stays"); assert.equal((await u.post("/api/faith/lessons/nope", { score: 1 })).status, 404);
  const t = Math.floor(Date.parse(`${day}T00:00:00Z`) / 864e5), mem = async (b) => (await u.post("/api/faith/memory", { ref: "john 3:16", day, ...b })).d.memory["John 3:16"]; assert.equal((await mem({})).due, t); assert.equal((await mem({ ok: true })).due, t + 1); assert.equal((await mem({ ok: true })).due, t + 2); assert.equal((await mem({ ok: false })).due, t + 1);
  assert.equal((await u.post("/api/faith/games/quiz", { score: 7 })).d.best.quiz, 7); assert.equal((await u.post("/api/faith/games/quiz", { score: 3 })).d.best.quiz, 7);
});
test("fellowship: join by code, private to members, pray, answer, and the leader's care", async () => {
  const a = await learner("christianity"), b = await learner("christianity", { name: "Bola Ade" }), out = await learner("christianity"), m = await learner("islam");
  const g = (await a.post("/api/faith/groups", { name: "Wednesday cell", plan: "peace" })).d; assert.match(g.code, /^[A-Z0-9]{7}$/); assert.equal((await out.get(`/api/faith/groups/${g.id}`)).status, 404); assert.equal((await out.post(`/api/faith/groups/${g.id}/posts`, { text: "Hello there" })).status, 404); assert.equal((await m.post("/api/faith/groups/join", { code: g.code })).status, 403); assert.equal((await b.post("/api/faith/groups/join", { code: "NOPE" })).status, 404);
  assert.equal((await b.post("/api/faith/groups/join", { code: g.code.toLowerCase() })).d.members.length, 2); const p = (await b.post(`/api/faith/groups/${g.id}/posts`, { kind: "prayer", text: "My mother is in hospital" })).d.posts[0];
  const seen = (await a.post(`/api/faith/posts/${p.id}/amen`, { day })).d.posts[0]; assert.deepEqual([seen.name, seen.amens, !!seen.mine], ["Bola", 1, true]); assert.equal(JSON.stringify(seen).includes("example.com"), false); assert.equal((await a.patch(`/api/faith/posts/${p.id}`, { answered: true })).status, 403); assert.equal((await b.patch(`/api/faith/posts/${p.id}`, { answered: true })).d.posts[0].answered, 1); assert.equal((await out.del(`/api/faith/posts/${p.id}`)).status, 404);
  assert.equal((await b.patch(`/api/faith/groups/${g.id}`, { name: "Mine" })).status, 403); assert.equal((await a.post(`/api/faith/groups/${g.id}/leave`, { who: b.id })).d.members.length, 1); assert.equal((await b.get(`/api/faith/groups/${g.id}`)).status, 404); await a.post(`/api/faith/groups/${g.id}/leave`); assert.equal(db.get("SELECT COUNT(*) AS n FROM faith_posts WHERE group_id=?", g.id).n, 0);
});
test("Simrah's answers quote the Bible's own words, invented verses are dropped, and notes are written once", async () => {
  const u = await learner("christianity"), v = await learner("christianity"); aiReply = () => ({ answer: "Yes, God forgives.", explain: "He is kind.", refs: ["1 John 1:9", "Hezekiah 4:2", "John 99:1"], do: ["Come to him"], prayer: "Lord, thank you.", more: ["How?"] });
  const r = (await u.post("/api/faith/ask", { question: "Does God forgive me?" })).d; assert.deepEqual(r.verses.map((x) => x.ref), ["1 John 1:9"]); assert.match(r.verses[0].text, /faithful and just/); assert.equal((await u.get("/api/faith/asked")).d.asked.length, 1);
  aiReply = () => ({ sum: "God loves the world.", context: "Night.", points: ["Love"], refs: ["Romans 5:8"], ask: ["Why?"] }); const before = aiCalls; await u.post("/api/faith/explain", { book: "JHN", chapter: 3, verse: 16 }); const again = await v.post("/api/faith/explain", { book: "JHN", chapter: 3, verse: 16 }); assert.equal(again.d.sum, "God loves the world."); assert.equal(aiCalls, before + 1); assert.equal((await u.post("/api/faith/explain", { book: "JHN", chapter: 99 })).status, 404);
  aiReply = () => ({ title: "Lost and found", aim: "See the Father", key: "Luke 15:20", open: "Ask", parts: [{ h: "He ran", t: "Text", ref: "Luke 15:20" }], talk: ["?"], do: ["Go"], prayer: "Amen" }); const s = (await u.post("/api/faith/study", { topic: "Luke 15", kind: "group" })).d; assert.match(s.key.text, /his father/); assert.equal(s.parts.length, 1);
  const left = (await u.get("/api/faith")).d.asksLeft; await u.post("/api/faith/study", { topic: "luke 15", kind: "group" }); assert.equal((await u.get("/api/faith")).d.asksLeft, left, "a study already written costs nothing");
  aiReply = () => ({ answer: "Yes." }); let last; for (let i = 0; i < 40; i++) { last = await u.post("/api/faith/ask", { question: `Question number ${i}?` }); if (last.status !== 200) break; } assert.equal(last.status, 402, "the plan's daily limit holds"); assert.match(last.d.error, /faith/);
});
test("a devotion the administrator wrote shows that day; reminders are due once; a deleted account leaves nothing", async () => {
  const a = await learner("personal", { admin: true }), u = await learner("christianity"); assert.equal((await a.put(`/api/admin/faith/devotions/${day}`, { title: "T", thought: "x", ref: "Nowhere 1:1" })).status, 400); await a.put(`/api/admin/faith/devotions/${day}`, { title: "Our own word", thought: "Hello", ref: "Psalm 23:1", prayer: "Amen" });
  assert.equal((await u.get(`/api/faith?day=${day}`)).d.devotion.title, "Our own word"); await a.del(`/api/admin/faith/devotions/${day}`); assert.notEqual((await u.get(`/api/faith?day=${day}`)).d.devotion.title, "Our own word");
  await u.put("/api/faith/settings", { zone: "Africa/Lagos", remind: { morning: { on: true, at: "06:30" }, night: { on: true, at: "21:30" } } }); const user = db.get("SELECT * FROM users WHERE id=?", u.id); assert.deepEqual(F.dueReminders(user, new Date("2026-03-01T05:35:00Z")).map((x) => x.kind), ["morning"]); assert.deepEqual(F.dueReminders(user, new Date("2026-03-01T12:00:00Z")), []); assert.deepEqual(F.dueReminders(user, new Date("2026-03-01T20:40:00Z")).map((x) => x.kind), ["night"]);
  await u.post("/api/faith/prayers", { text: "Private" }); await u.post("/api/faith/groups", { name: "Gone soon" }); F.forgetFaith(u.id); for (const t of ["users", "days", "prayers", "members"]) assert.equal(db.get(`SELECT COUNT(*) AS n FROM faith_${t} WHERE user_id=?`, u.id).n, 0, t); assert.equal(db.get("SELECT COUNT(*) AS n FROM faith_groups WHERE owner=?", u.id).n, 0);
});
