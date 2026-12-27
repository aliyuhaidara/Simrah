// v0.9: the pilot's weekly allowance (course uploads and Quick Solve), requests for more and the administrator's
// answer, the monthly AI budget, password confirmation at sign-up, and the rename to Learn with Simrah.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

let failAi = false;
const mock = await startMockAi(0, { fail: () => failAi });
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v090-"));
// The server was set up under the old name: the rename must not depend on anyone editing these.
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_SOLVE_MODEL: "smart-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1",
  APP_NAME: "Learn with Maryam", APP_SHORT_NAME: "Maryam", ASSISTANT_NAME: "Maryam", AI_PRICE_INPUT: "1", AI_PRICE_OUTPUT: "10" });

const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { startWorker } = await import("../src/pipeline.js");
const { weekStart, nextReset } = await import("../src/quota.js");
const { config } = await import("../src/config.js");

let server, base;
before(async () => {
  openDatabase();
  startWorker();
  server = createServer(handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); mock.server.close(); rmSync(dataDir, { recursive: true, force: true }); });

function client() {
  let cookie = "";
  const call = async (method, path, body, headers = {}) => {
    const raw = body instanceof Uint8Array;
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body && !raw ? { "content-type": "application/json" } : {}), ...headers }, body: body ? (raw ? body : JSON.stringify(body)) : undefined });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    return { status: res.status, data: res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text() };
  };
  return { call };
}
const until = async (fn, what = "condition", tries = 400) => {
  for (let i = 0; i < tries; i++) { const v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 50)); }
  throw new Error("timed out waiting for " + what);
};
const sentence = (n, topic) => Array.from({ length: n }, (_, i) => `${topic} is an important idea number ${i + 1}, because it means that people must understand and apply each rule, for example when planning a real project.`).join(" ");
const course = (name) => `# ${name}: Part One\n\n${sentence(10, name + " basics")}\n\n# ${name}: Part Two\n\n${sentence(10, name + " practice")}`;
const put = (c, path, text) => c.call("PUT", path, new Uint8Array(Buffer.from(text)), { "content-type": "application/octet-stream" });

async function learner(name = "Aisha Bello", { admin = false } = {}) {
  const c = client();
  db.run("DELETE FROM auth_attempts");
  c.email = `u${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`;
  const r = await c.call("POST", "/api/auth/signup", { email: c.email, name, password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  c.id = db.get("SELECT id FROM users WHERE email=?", c.email).id;
  if (admin) db.run("UPDATE users SET role='admin' WHERE id=?", c.id);
  return c;
}
const ready = (c, id) => until(async () => { const d = (await c.call("GET", `/api/packs/${id}`)).data; return d.status === "ready" || d.status === "failed" ? d : null; }, "the course to be built");
async function build(c, title, text = course(title)) {
  const made = await c.call("POST", "/api/packs", { title });
  if (made.status !== 200) return made;
  const id = made.data.id;
  await put(c, `/api/packs/${id}/files?name=module.txt`, text);
  const b = await c.call("POST", `/api/packs/${id}/build`, {});
  if (b.status !== 200) return b;
  return { status: 200, data: await ready(c, id) };
}
const quota = async (c) => (await c.call("GET", "/api/quota")).data;

test("the app is Simrah, even where the server still has an older name in its settings", async () => {
  assert.equal(config.appName, "Simrah");
  assert.equal(config.shortName, "Simrah");
  assert.equal(config.assistantName, "Simrah");
  const cfg = (await client().call("GET", "/api/config")).data;
  assert.equal(cfg.appName, "Simrah");
  assert.equal(cfg.assistantName, "Simrah");
  const html = await (await fetch(base + "/")).text();
  assert.match(html, /<title>Simrah: [^<]+<\/title>/);
  assert.doesNotMatch(html, /Maryam/);
  const manifest = await (await fetch(base + "/manifest.webmanifest")).json();
  assert.equal(manifest.name, "Simrah");
  assert.equal(manifest.short_name, "Simrah");
  for (const f of ["/brand/mark.svg", "/brand/favicon.png", "/icons/icon-512.png", "/brand/companion-256.jpg", "/brand/og-card-1200x630.jpg"]) assert.equal((await fetch(base + f)).status, 200, f);
  assert.equal((await fetch(base + "/brand/maryam-256.jpg")).status, 404);
  assert.equal((await client().call("GET", "/api/assistant")).data.name, "Simrah");
});

test("creating an account asks for the password twice", async () => {
  const c = client();
  db.run("DELETE FROM auth_attempts");
  const body = { email: "twice@example.com", name: "Twice Typed", password: "studyhard123", invite: createInvite({ maxUses: 5 }) };
  let r = await c.call("POST", "/api/auth/signup", body);
  assert.equal(r.status, 400);
  assert.match(r.data.error, /again to confirm/);
  r = await c.call("POST", "/api/auth/signup", { ...body, confirm: "studyhard124" });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /don't match/);
  assert.equal(db.get("SELECT COUNT(*) AS n FROM users WHERE email='twice@example.com'").n, 0);
  r = await c.call("POST", "/api/auth/signup", { ...body, confirm: "studyhard123" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  // Changing a password later is checked the same way when the app sends the second box.
  r = await c.call("POST", "/api/me/password", { current: "studyhard123", next: "evenbetter456", confirm: "evenbetter457" });
  assert.equal(r.status, 400);
  r = await c.call("POST", "/api/me/password", { current: "studyhard123", next: "evenbetter456", confirm: "evenbetter456" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
});

test("two course uploads a week: the third is refused, and the catalogue stays free", async () => {
  const c = await learner();
  let q = await quota(c);
  assert.equal(q.limited, true);
  assert.deepEqual([q.courses.weekly, q.courses.used, q.courses.left, q.solves.weekly, q.solves.left], [2, 0, 2, 2, 2]);
  assert.equal(q.resetsAt, nextReset().toISOString());

  const a = await build(c, "ACC 101 Accounting");
  assert.equal(a.data.status, "ready");
  assert.ok(a.data.topics.length >= 2);
  assert.ok(a.data.topics.every((t) => t.engine === "ai"), "every lesson is written by the AI");
  const b = await build(c, "ECO 101 Economics");
  assert.equal(b.data.status, "ready");
  q = await quota(c);
  assert.deepEqual([q.courses.used, q.courses.left], [2, 0]);

  // Refused before a single file is sent — and the answer says how to get more.
  const third = await c.call("POST", "/api/packs", { title: "LAW 101" });
  assert.equal(third.status, 402);
  assert.equal(third.data.quota, "courses");
  assert.match(third.data.error, /this week's 2 course uploads/);
  assert.match(third.data.error, /Ask for extra/);
  // Adding more files to a course already built is an upload too.
  assert.equal((await put(c, `/api/packs/${a.data.id}/files?name=more.txt`, course("More"))).status, 402);
  // Studying what is there is never limited.
  assert.equal((await c.call("GET", `/api/topics/${a.data.topics[0].id}`)).status, 200);

  // A course from the catalogue costs nothing to add, so it does not count.
  const admin = await learner("Admin Person", { admin: true });
  const shared = await build(admin, "MKT 101 Marketing");
  const entry = await admin.call("POST", "/api/admin/catalogue", { packId: shared.data.id });
  assert.equal(entry.status, 200, JSON.stringify(entry.data));
  const added = await c.call("POST", `/api/catalogue/${entry.data.id}/add`, {});
  assert.equal(added.status, 200, JSON.stringify(added.data));
  assert.deepEqual([(await quota(c)).courses.used, (await quota(c)).courses.left], [2, 0]);

  // Administrators are never limited.
  for (const t of ["One", "Two"]) assert.equal((await build(admin, "Extra " + t)).data.status, "ready");
  assert.equal((await quota(admin)).limited, false);

  // A new week starts on Monday: last week's uploads no longer count.
  db.run("UPDATE quota_events SET created_at=? WHERE user_id=?", new Date(weekStart().getTime() - 3600_000).toISOString(), c.id);
  q = await quota(c);
  assert.deepEqual([q.courses.used, q.courses.left], [0, 2]);
});

test("an upload that builds nothing is handed back", async () => {
  const c = await learner();
  const { data: { id } } = await c.call("POST", "/api/packs", { title: "Empty" });
  await put(c, `/api/packs/${id}/files?name=tiny.txt`, "Too short to teach.");
  assert.equal((await c.call("POST", `/api/packs/${id}/build`, {})).status, 200);
  assert.equal((await ready(c, id)).status, "failed");
  assert.deepEqual([(await quota(c)).courses.used, (await quota(c)).courses.left], [0, 2]);
  // Pressing Build twice while it is running does not use two.
  const { data: p2 } = await c.call("POST", "/api/packs", { title: "Twice" });
  await put(c, `/api/packs/${p2.id}/files?name=m.txt`, course("Twice"));
  const [x, y] = await Promise.all([c.call("POST", `/api/packs/${p2.id}/build`, {}), c.call("POST", `/api/packs/${p2.id}/build`, {})]);
  assert.equal(x.data.jobId, y.data.jobId);
  await ready(c, p2.id);
  assert.equal((await quota(c)).courses.used, 1);
});

test("three files as three separate courses need three uploads", async () => {
  const c = await learner();
  const { data: { id } } = await c.call("POST", "/api/packs", { title: "Mixed" });
  for (const n of ["Law", "Biology", "History"]) assert.equal((await put(c, `/api/packs/${id}/files?name=${n}.txt`, course(n))).status, 200);
  const split = await c.call("POST", `/api/packs/${id}/split`, {});
  assert.equal(split.status, 402);
  assert.equal(split.data.quota, "courses");
  assert.match(split.data.error, /needs 3 course uploads and you have 2 left/);
  assert.equal((await quota(c)).courses.used, 0);
  // As one course it is one upload.
  assert.equal((await c.call("POST", `/api/packs/${id}/build`, {})).status, 200);
  assert.equal((await ready(c, id)).status, "ready");
  assert.deepEqual([(await quota(c)).courses.used, (await quota(c)).courses.left], [1, 1]);
});

test("two Quick Solve questions a week; one that fails is handed back; the stronger model is used", async () => {
  const c = await learner();
  const before = mock.calls.length;
  const one = await c.call("POST", "/api/solve", { question: "Solve 3x + 6 = 21" });
  assert.equal(one.status, 200, JSON.stringify(one.data));
  assert.deepEqual([one.data.quota.used, one.data.quota.left], [1, 1]);
  assert.ok(mock.calls.slice(before).some((x) => /models\/smart-model:generateContent/.test(x.url)), "Quick Solve went to AI_SOLVE_MODEL");
  failAi = true;
  const bad = await c.call("POST", "/api/solve", { question: "What is 12 squared?" });
  failAi = false;
  assert.equal(bad.status, 502);
  assert.equal((await quota(c)).solves.left, 1);
  assert.equal((await c.call("POST", "/api/solve", { question: "What is 12 squared?" })).status, 200);
  const third = await c.call("POST", "/api/solve", { question: "And 13 squared?" });
  assert.equal(third.status, 402);
  assert.equal(third.data.quota, "solves");
  const info = (await c.call("GET", "/api/solve")).data;
  assert.equal(info.left, 0);
  assert.deepEqual([info.quota.solves.weekly, info.quota.solves.used], [2, 2]);
  // Follow-up questions on an answer already given still work.
  assert.equal((await c.call("POST", `/api/solve/${one.data.id}/follow`, { message: "Why divide by 3?" })).status, 200);
});

test("a learner asks for more; the administrator decides how many, once or every week, or declines", async () => {
  const c = await learner("Zainab Musa");
  const admin = await learner("Admin Person", { admin: true });
  await build(c, "BIO 101");
  await build(c, "BIO 102");
  assert.equal((await c.call("POST", "/api/packs", { title: "BIO 103" })).status, 402);

  // Asking.
  assert.equal((await c.call("POST", "/api/quota/requests", { kind: "courses", amount: 0 })).status, 400);
  assert.equal((await c.call("POST", "/api/quota/requests", { kind: "money", amount: 1 })).status, 400);
  const asked = await c.call("POST", "/api/quota/requests", { kind: "courses", amount: 5, reason: "Exams start next week and I have three modules left." });
  assert.equal(asked.status, 200, JSON.stringify(asked.data));
  assert.equal(asked.data.request.status, "pending");
  assert.equal((await c.call("POST", "/api/quota/requests", { kind: "courses", amount: 1 })).status, 409); // one at a time
  assert.equal((await c.call("GET", "/api/admin/quota")).status, 403);
  assert.equal((await c.call("POST", `/api/admin/quota/requests/${asked.data.request.id}`, { action: "approve" })).status, 403);

  // The administrator sees it, with where the learner stands.
  let board = (await admin.call("GET", "/api/admin/quota")).data;
  assert.equal(board.pending.length, 1);
  assert.equal(board.pending[0].user.name, "Zainab Musa");
  assert.equal(board.pending[0].amount, 5);
  assert.match(board.pending[0].reason, /Exams start/);
  assert.deepEqual([board.pending[0].standing.courses.used, board.pending[0].standing.courses.left], [2, 0]);
  assert.equal((await admin.call("GET", "/api/admin/overview")).data.quota.pending, 1);

  // …and gives fewer than was asked for, as a one-off.
  const yes = await admin.call("POST", `/api/admin/quota/requests/${asked.data.request.id}`, { action: "approve", amount: 1, mode: "once", note: "One more for now." });
  assert.equal(yes.status, 200, JSON.stringify(yes.data));
  assert.equal(yes.data.pending.length, 0);
  assert.deepEqual([yes.data.recent[0].status, yes.data.recent[0].granted, yes.data.recent[0].mode], ["approved", 1, "once"]);
  assert.equal((await admin.call("POST", `/api/admin/quota/requests/${asked.data.request.id}`, { action: "decline" })).status, 409); // answered once

  // The learner is told once, and can upload again — exactly one more.
  let q = await quota(c);
  assert.deepEqual([q.courses.extra, q.courses.left], [1, 1]);
  assert.equal(q.news.length, 1);
  assert.deepEqual([q.news[0].status, q.news[0].granted, q.news[0].note], ["approved", 1, "One more for now."]);
  await c.call("POST", "/api/quota/seen", {});
  assert.equal((await quota(c)).news.length, 0);
  assert.equal((await build(c, "BIO 103")).data.status, "ready");
  q = await quota(c);
  assert.deepEqual([q.courses.used, q.courses.extra, q.courses.left], [2, 0, 0]);
  assert.equal((await c.call("POST", "/api/packs", { title: "BIO 104" })).status, 402);

  // Declined, with a note.
  const again = (await c.call("POST", "/api/quota/requests", { kind: "courses", amount: 2 })).data.request;
  await admin.call("POST", `/api/admin/quota/requests/${again.id}`, { action: "decline", note: "Please wait for Monday." });
  q = await quota(c);
  assert.deepEqual([q.news[0].status, q.news[0].note, q.courses.left], ["declined", "Please wait for Monday.", 0]);

  // More every week: the learner's own weekly allowance goes up and stays up.
  const solves = (await c.call("POST", "/api/quota/requests", { kind: "solves", amount: 3 })).data.request;
  await admin.call("POST", `/api/admin/quota/requests/${solves.id}`, { action: "approve", amount: 4, mode: "weekly" });
  q = await quota(c);
  assert.deepEqual([q.solves.weekly, q.solves.extra, q.solves.left, q.solves.custom], [6, 0, 6, true]);
  // Someone else is still on the default.
  assert.equal((await quota(await learner("Someone Else"))).solves.weekly, 2);

  // The administrator can also set a learner's allowance directly, and change the default for everyone.
  board = (await admin.call("PUT", `/api/admin/users/${c.id}/quota`, { weekly: { courses: 5 }, extra: { solves: 2 } })).data;
  const mine = board.learners.find((l) => l.id === c.id);
  assert.deepEqual([mine.courses.weekly, mine.courses.left, mine.solves.extra], [5, 3, 2]);
  assert.equal((await admin.call("PUT", "/api/admin/quota/defaults", { courses: -1 })).status, 400);
  board = (await admin.call("PUT", "/api/admin/quota/defaults", { courses: 3, solves: 4, assistantDay: 10 })).data;
  assert.deepEqual(board.defaults, { courses: 3, solves: 4, assistantDay: 10, past: 2, deenDay: 5 });
  assert.equal((await quota(await learner("New Person"))).courses.weekly, 3);
  assert.equal((await quota(c)).courses.weekly, 5); // a learner's own figure wins
  board = (await admin.call("PUT", `/api/admin/users/${c.id}/quota`, { weekly: { courses: null } })).data; // back to the default
  assert.equal(board.learners.find((l) => l.id === c.id).courses.weekly, 3);
  await admin.call("PUT", "/api/admin/quota/defaults", { courses: 2, solves: 2, assistantDay: 30 });
  // Everything an administrator did is in the activity log.
  const log = (await admin.call("GET", "/api/admin/log")).data;
  assert.ok(JSON.stringify(log).includes("allowance-approve"));
});

test("questions to Simrah have a daily limit the administrator sets", async () => {
  const c = await learner();
  const admin = await learner("Admin Person", { admin: true });
  await admin.call("PUT", "/api/admin/quota/defaults", { assistantDay: 2 });
  for (let i = 0; i < 2; i++) assert.equal((await c.call("POST", "/api/assistant", { message: "How do flashcards work? " + i })).status, 200);
  const r = await c.call("POST", "/api/assistant", { message: "One more?" });
  assert.equal(r.status, 402);
  assert.match(r.data.error, /asked 2 questions today/);
  await admin.call("PUT", "/api/admin/quota/defaults", { assistantDay: 30 });
  assert.equal((await c.call("POST", "/api/assistant", { message: "One more?" })).status, 200);
});

test("a monthly AI budget pauses new AI work when it is reached", async () => {
  const c = await learner();
  const admin = await learner("Admin Person", { admin: true });
  assert.equal((await c.call("PUT", "/api/admin/budget", { monthlyNgn: 1 })).status, 403);
  let spend = (await admin.call("GET", "/api/admin/overview")).data.spend;
  assert.equal(spend.budget, 0);
  assert.equal(spend.over, false);
  assert.ok(spend.usd > 0, "earlier tests used the AI, and AI_PRICE_* prices it");
  assert.ok(spend.byPurpose["lesson-kernel"].calls > 0, "lessons are priced");
  // A cap below what has been spent: building and solving stop, with a reason, and nothing is used up.
  assert.equal((await admin.call("PUT", "/api/admin/budget", { monthlyNgn: "abc" })).status, 400);
  spend = (await admin.call("PUT", "/api/admin/budget", { monthlyNgn: 1 })).data;
  assert.equal(spend.over, true);
  const { data: { id } } = await c.call("POST", "/api/packs", { title: "CHM 101" });
  await put(c, `/api/packs/${id}/files?name=m.txt`, course("Chemistry"));
  const calls = mock.calls.length;
  const b = await c.call("POST", `/api/packs/${id}/build`, {});
  assert.equal(b.status, 402);
  assert.equal(b.data.budget, true);
  assert.match(b.data.error, /AI spending cap has been reached/);
  assert.equal((await c.call("POST", "/api/solve", { question: "What is 7 times 8?" })).status, 402);
  assert.equal(mock.calls.length, calls, "nothing was sent to the AI");
  assert.deepEqual([(await quota(c)).courses.used, (await quota(c)).solves.used], [0, 0]);
  // Raising it (or removing it) carries on.
  await admin.call("PUT", "/api/admin/budget", { monthlyNgn: 0 });
  assert.equal((await c.call("POST", `/api/packs/${id}/build`, {})).status, 200);
  assert.equal((await ready(c, id)).status, "ready");
});

/* ---------- things a learner could otherwise use to get more AI work than the allowance ---------- */

test("past-paper sets have their own weekly allowance, and deleting one does not hand it back", async () => {
  const c = await learner();
  const p = (await build(c, "PAS 101")).data;
  const add = (n) => put(c, `/api/packs/${p.id}/past/file?name=paper${n}.txt`, `Past paper ${n}\n\n1. State the accounting equation and explain each term. (5 marks)\n2. Which of the following is a current asset? A. Bank loan B. Inventory`);
  const done = (id) => until(async () => { const s = (await c.call("GET", `/api/packs/${p.id}/past`)).data.sets.find((x) => x.id === id); return s && s.status !== "queued" && s.status !== "working" ? s : null; }, "the paper to be read");
  const one = await add(1);
  assert.equal(one.status, 200, JSON.stringify(one.data));
  assert.equal((await done(one.data.id)).status, "ready");
  // A paper the AI could not read is handed back.
  failAi = true;
  const bad = await add(2);
  const failed = await done(bad.data.id);
  failAi = false;
  assert.equal(failed.status, "failed");
  const two = await add(3);
  assert.equal(two.status, 200);
  await done(two.data.id);
  const three = await add(4);
  assert.equal(three.status, 402);
  assert.match(three.data.error, /this week's 2 sets of past questions/);
  assert.equal((await c.call("POST", `/api/packs/${p.id}/past/search`, { hint: "ICAN" })).status, 402);
  assert.equal((await c.call("DELETE", `/api/packs/${p.id}/past/${one.data.id}`)).status, 200);
  assert.equal((await add(5)).status, 402);
});

test("every way of asking the AI counts towards the day's questions, and clearing a chat does not reset it", async () => {
  const c = await learner();
  const admin = await learner("Admin Person", { admin: true });
  const p = (await build(c, "ASK 101")).data;
  await admin.call("PUT", "/api/admin/quota/defaults", { assistantDay: 4 });
  const solved = await c.call("POST", "/api/solve", { question: "Solve 3x + 6 = 21" });
  assert.equal((await c.call("POST", "/api/assistant", { message: "How do flashcards work?" })).status, 200);
  assert.equal((await c.call("POST", `/api/packs/${p.id}/tutor`, { question: "What is equity?" })).status, 200);
  assert.equal((await c.call("POST", `/api/solve/${solved.data.id}/follow`, { message: "Why divide by 3?" })).status, 200);
  assert.equal((await c.call("POST", `/api/topics/${p.topics[0].id}/explain`, { style: "simpler" })).status, 200);
  // Four used. Clearing both chats changes nothing.
  assert.equal((await c.call("DELETE", "/api/assistant")).status, 200);
  assert.equal((await c.call("DELETE", `/api/packs/${p.id}/tutor`)).status, 200);
  for (const [path, body] of [["/api/assistant", { message: "One more?" }], [`/api/packs/${p.id}/tutor`, { question: "And another?" }], [`/api/solve/${solved.data.id}/follow`, { message: "Again?" }], [`/api/topics/${p.topics[0].id}/explain`, { style: "analogy" }]])
    assert.equal((await c.call("POST", path, body)).status, 402, path);
  // Explaining a lesson back still works: the built-in check answers when the AI's share for the day is used.
  const calls = mock.calls.length;
  const tb = await c.call("POST", `/api/topics/${p.topics[0].id}/teachback`, { answer: "Assets equal liabilities plus equity because everything owned was financed by someone." });
  assert.equal(tb.status, 200);
  assert.equal(mock.calls.length, calls);
  await admin.call("PUT", "/api/admin/quota/defaults", { assistantDay: 30 });
});

test("a lesson the AI has already written is not written again on request", async () => {
  const c = await learner();
  const p = (await build(c, "REB 101")).data;
  const r = await c.call("POST", `/api/topics/${p.topics[0].id}/rebuild`, {});
  assert.equal(r.status, 409);
  assert.match(r.data.error, /already been written/);
});

test("stopping a build after the AI has started does not hand the upload back, and the file can still be built", async () => {
  const c = await learner();
  const { data: { id } } = await c.call("POST", "/api/packs", { title: "STOP 101" });
  await put(c, `/api/packs/${id}/files?name=m.txt`, course("Stopping"));
  process.env.MOCK_DELAY_MS = "250"; // the stand-in AI answers slowly, so there is time to stop
  try {
    assert.equal((await c.call("POST", `/api/packs/${id}/build`, {})).status, 200);
    // The AI has answered once (as it does when it plans a course), and no lesson is written yet.
    db.run("INSERT INTO ai_usage (user_id, provider, model, purpose, ok, created_at) VALUES (?,'gemini','test-model','lesson-kernel',1,?)", c.id, new Date().toISOString());
    assert.equal(db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=?", id).n, 0);
    assert.equal((await c.call("POST", `/api/packs/${id}/cancel`, {})).status, 200);
  } finally { delete process.env.MOCK_DELAY_MS; }
  await until(() => !db.get("SELECT 1 FROM jobs WHERE status IN ('queued','running')"), "the queue to empty");
  assert.deepEqual([(await quota(c)).courses.used, (await quota(c)).courses.left], [1, 1]);
  assert.equal(db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=?", id).n, 0, "an answer that comes after Stop is not kept");
  // Not stuck: the file is back to "ready to build", and building it again finishes (using the second upload).
  assert.equal(db.get("SELECT status FROM sources WHERE pack_id=?", id).status, "uploaded");
  assert.equal((await c.call("POST", `/api/packs/${id}/build`, {})).status, 200);
  assert.equal((await ready(c, id)).status, "ready");
  // Stopping before the AI was asked for anything is handed back.
  const c2 = await learner();
  const { data: p2 } = await c2.call("POST", "/api/packs", { title: "STOP 102" });
  await put(c2, `/api/packs/${p2.id}/files?name=m.txt`, course("Queued"));
  db.run("INSERT INTO jobs (id, kind, pack_id, user_id, status, progress, message, created_at, updated_at) VALUES ('j_block','upgrade','none','none','running',0,'',?,?)", new Date().toISOString(), new Date().toISOString()); // something ahead of it in the queue
  db.exec("UPDATE jobs SET status='done' WHERE id='j_block'");
  process.env.MOCK_DELAY_MS = "400";
  try {
    const other = await learner();
    const { data: p3 } = await other.call("POST", "/api/packs", { title: "Ahead" });
    await put(other, `/api/packs/${p3.id}/files?name=m.txt`, course("Ahead"));
    await other.call("POST", `/api/packs/${p3.id}/build`, {}); // keeps the single worker busy
    await c2.call("POST", `/api/packs/${p2.id}/build`, {});
    assert.equal((await quota(c2)).courses.used, 1);
    await c2.call("POST", `/api/packs/${p2.id}/cancel`, {});
    assert.equal((await quota(c2)).courses.used, 0);
    await other.call("POST", `/api/packs/${p3.id}/cancel`, {});
  } finally { delete process.env.MOCK_DELAY_MS; }
  await until(() => !db.get("SELECT 1 FROM jobs WHERE status IN ('queued','running')"), "the queue to empty");
});

test("new files that cannot be read do not use an upload, and failed builds are only handed back a few times", async () => {
  const c = await learner();
  const p = (await build(c, "ADD 101")).data;
  assert.equal((await quota(c)).courses.used, 1);
  const added = await put(c, `/api/packs/${p.id}/files?name=tiny.txt`, "Too short to teach anything.");
  assert.equal(added.status, 200, JSON.stringify(added.data));
  assert.equal((await c.call("POST", `/api/packs/${p.id}/build`, {})).status, 200);
  const after = await ready(c, p.id);
  assert.equal(after.status, "ready");
  assert.match(after.error, /tiny\.txt/);
  assert.equal((await quota(c)).courses.used, 1);
  // The fourth failed build in a week is not handed back.
  const d = await learner();
  for (let i = 1; i <= 4; i++) {
    const { data: { id } } = await d.call("POST", "/api/packs", { title: "Bad " + i });
    await put(d, `/api/packs/${id}/files?name=tiny.txt`, "Too short to teach anything.");
    await d.call("POST", `/api/packs/${id}/build`, {});
    await ready(d, id);
    assert.equal((await quota(d)).courses.used, i <= 3 ? 0 : 1, `failed build ${i}`);
  }
});

test("a weekly bonus sits on top of what everyone gets; odd input is refused cleanly", async () => {
  const c = await learner();
  const admin = await learner("Admin Person", { admin: true });
  for (let i = 0; i < 2; i++) await c.call("POST", "/api/solve", { question: "Solve 3x + 6 = 21" });
  const r = (await c.call("POST", "/api/quota/requests", { kind: "solves", amount: 2 })).data.request;
  await admin.call("POST", `/api/admin/quota/requests/${r.id}`, { action: "approve", amount: 3, mode: "weekly" });
  assert.equal((await quota(c)).solves.weekly, 5);
  await admin.call("PUT", "/api/admin/quota/defaults", { solves: 6 }); // everyone gets more: the bonus still counts
  assert.equal((await quota(c)).solves.weekly, 9);
  await admin.call("PUT", "/api/admin/quota/defaults", { solves: 2 });
  // Bodies and fields of the wrong shape are 400s, not crashes.
  assert.equal((await c.call("POST", "/api/quota/requests", { kind: ["courses"], amount: 1 })).status, 400);
  assert.equal((await c.call("POST", "/api/quota/requests", { kind: "courses", amount: "2" })).status, 400);
  const raw = await fetch(base + "/api/quota/requests", { method: "POST", headers: { origin: base, "content-type": "application/json" }, body: "null" });
  assert.ok([400, 401].includes(raw.status));
  assert.equal((await admin.call("PUT", "/api/admin/quota/defaults", { courses: "" })).status, 400);
  assert.equal((await admin.call("PUT", "/api/admin/quota/defaults", { solves: null })).status, 400);
  assert.equal((await admin.call("PUT", `/api/admin/users/${c.id}/quota`, { weekly: { courses: "many" } })).status, 400);
  assert.deepEqual((await admin.call("GET", "/api/admin/quota")).data.defaults, { courses: 2, solves: 2, assistantDay: 30, past: 2, deenDay: 5 });
});

test("a cap needs a price, and waiting lessons are left alone while the budget is used up", async () => {
  const admin = await learner("Admin Person", { admin: true });
  const { queueUpgrades } = await import("../src/pipeline.js");
  const prices = [process.env.AI_PRICE_INPUT, process.env.AI_PRICE_OUTPUT];
  delete process.env.AI_PRICE_INPUT; delete process.env.AI_PRICE_OUTPUT;
  try {
    const r = await admin.call("PUT", "/api/admin/budget", { monthlyNgn: 5 }); // "test-model" has no listed price
    assert.equal(r.status, 400);
    assert.match(r.data.error, /No price is known/);
  } finally { [process.env.AI_PRICE_INPUT, process.env.AI_PRICE_OUTPUT] = prices; }
  // Stand-in lessons waiting for the AI…
  const c = await learner();
  failAi = true;
  const p = (await build(c, "WAIT 101")).data;
  await until(() => !db.get("SELECT 1 FROM jobs WHERE status IN ('queued','running')"), "the queue to empty");
  failAi = false;
  assert.ok(p.topics.every((t) => t.engine === "builtin"));
  const tries = () => db.get("SELECT COALESCE(SUM(ai_tries),0) AS n, SUM(ai_pending) AS waiting FROM topics WHERE pack_id=?", p.id);
  const before = tries();
  // …are not touched while the month's budget is used up,
  await admin.call("PUT", "/api/admin/budget", { monthlyNgn: 1 });
  assert.equal(queueUpgrades(), 0);
  assert.deepEqual(tries(), before);
  // and are written once there is budget again.
  await admin.call("PUT", "/api/admin/budget", { monthlyNgn: 0 });
  assert.ok(queueUpgrades() >= 1);
  const done = await until(async () => { const d = (await c.call("GET", `/api/packs/${p.id}`)).data; return d.ai.waiting === 0 && !d.ai.upgrading ? d : null; }, "the upgrade");
  assert.ok(done.topics.every((t) => t.engine === "ai"));
});

test("the study record is a report: who it is for, their picture, a reference, each course and study time by week or month", async () => {
  const c = await learner("Aliyu Yakubu");
  await c.call("PATCH", "/api/me", { profile: { onboarded: true, role: "professional", certification: "ICAN", awardingBody: "Institute of Chartered Accountants of Nigeria", stage: "Foundation" } });
  const p = (await build(c, "REC 101")).data;
  // Study on two days: ten days ago and today, four questions each (three right), and one lesson finished today.
  const qs = db.all("SELECT id, topic_id FROM questions WHERE pack_id=? LIMIT 4", p.id);
  assert.equal(qs.length, 4);
  for (const back of [10, 0]) {
    qs.forEach((q, i) => db.run("INSERT INTO attempts (user_id, question_id, topic_id, pack_id, correct, mode, created_at) VALUES (?,?,?,?,?,?,?)",
      c.id, q.id, q.topic_id, p.id, i < 3 ? 1 : 0, "quiz", new Date(Date.now() - back * 86400_000 - (4 - i) * 60_000).toISOString()));
  }
  const nowIso = new Date().toISOString();
  db.run("INSERT OR REPLACE INTO topic_progress (user_id, topic_id, pack_id, bites_done, learned_at, last_seen_at) VALUES (?,?,?,?,?,?)", c.id, p.topics[0].id, p.id, 5, nowIso, nowIso);

  const r = (await c.call("GET", "/api/record?days=90")).data;
  assert.deepEqual([r.learner.name, r.learner.email, r.learner.professional], ["Aliyu Yakubu", c.email, true]);
  assert.deepEqual(r.learner.lines, ["ICAN", "Institute of Chartered Accountants of Nigeria", "Foundation"]);
  assert.equal(r.learner.avatarUrl, null, "no picture yet: the report shows initials");
  assert.match(r.reference, /^LWS-\d{8}-[0-9A-F]{6}$/);
  assert.equal(r.totals.activeDays, 2);
  assert.equal(r.accuracy, 75);
  assert.deepEqual(r.courses, [{ title: "REC 101", lessons: 1, lessonsEver: 1, lessonsTotal: p.topics.length, questions: 8, accuracy: 75 }]);
  // The chart covers the whole period, quiet weeks included, and adds up to the total.
  assert.equal(r.seriesBy, "week");
  assert.ok(r.series.length >= 13 && r.series.length <= 14, `13 or 14 weeks, got ${r.series.length}`);
  assert.equal(r.series.reduce((n, s) => n + s.minutes, 0), r.totals.minutes);
  assert.ok(r.series.at(-1).minutes > 0 && r.series.every((s) => s.label && s.long.startsWith("Week of ")));
  assert.equal(r.sinceIso, undefined);

  // The same learner and period give the same reference; another period or another learner does not.
  assert.equal((await c.call("GET", "/api/record?days=90")).data.reference, r.reference);
  const year = (await c.call("GET", "/api/record?days=365")).data;
  assert.notEqual(year.reference, r.reference);
  assert.equal(year.seriesBy, "month");
  assert.ok(year.series.length >= 12 && year.series.length <= 13);
  assert.match(year.series[0].label, /’\d\d$/, "the first month says which year it is");
  assert.equal(year.series.reduce((n, s) => n + s.minutes, 0), year.totals.minutes);
  const other = await learner("Zainab Bello");
  const theirs = (await other.call("GET", "/api/record?days=90")).data;
  assert.notEqual(theirs.reference, r.reference);
  assert.deepEqual([theirs.courses, theirs.days, theirs.accuracy, theirs.learner.lines], [[], [], null, []], "an empty record is still a report");
  assert.equal(theirs.series.reduce((n, s) => n + s.minutes, 0), 0);

  // A profile picture is carried into the report.
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400, 7)]).toString("base64");
  assert.equal((await c.call("POST", "/api/me/avatar", { image: "data:image/jpeg;base64," + jpeg })).status, 200);
  const withPic = (await c.call("GET", "/api/record?days=90")).data;
  assert.match(withPic.learner.avatarUrl, /^\/api\/me\/avatar/);
  assert.equal((await client().call("GET", "/api/record")).status, 401);
});

test("a file an older version left stuck after Stop can be built again once the server restarts", async () => {
  const c = await learner();
  const { data: { id } } = await c.call("POST", "/api/packs", { title: "STUCK 101" });
  await put(c, `/api/packs/${id}/files?name=m.txt`, course("Stuck"));
  db.run("UPDATE sources SET status='done' WHERE pack_id=?", id);
  assert.equal((await c.call("POST", `/api/packs/${id}/build`, {})).status, 400);
  const built = db.get("SELECT s.id FROM sources s WHERE s.status='done' AND EXISTS (SELECT 1 FROM topics t WHERE t.pack_id=s.pack_id)").id;
  startWorker();
  assert.equal(db.get("SELECT status FROM sources WHERE pack_id=?", id).status, "uploaded");
  assert.equal(db.get("SELECT status FROM sources WHERE id=?", built).status, "done", "files with lessons are left alone");
  assert.equal((await c.call("POST", `/api/packs/${id}/build`, {})).status, 200);
  assert.equal((await ready(c, id)).status, "ready");
});
