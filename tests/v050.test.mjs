// v0.5: AI lessons from the first upload (with automatic upgrade of stand-ins), written question types,
// past questions (upload + web), Quick Solve, offline bundles + sync, insights and the study record.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

let failAi = false;
const mock = await startMockAi(0, { fail: () => failAi });
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v050-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });

const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { startWorker, queueUpgrades } = await import("../src/pipeline.js");
const VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

let server, base;
before(async () => {
  openDatabase();
  // These tests are about the features themselves; the pilot's weekly allowance (tested in v090) is lifted out of the way.
  (await import("../src/settings.js")).saveAllowances({ courses: 50, solves: 200, assistantDay: 500 });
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
    return { status: res.status, headers: res.headers, data: res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text() };
  };
  return { call };
}
const until = async (fn, what = "condition", tries = 300) => {
  for (let i = 0; i < tries; i++) {
    const v = await fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error("timed out waiting for " + what);
};
const sentence = (n, topic) => Array.from({ length: n }, (_, i) => `${topic} is an important idea number ${i + 1}, because it means that people must understand and apply each rule, for example when planning a real project.`).join(" ");
const course = (name) => `# ${name}: Part One\n\n${sentence(10, name + " basics")}\n\n# ${name}: Part Two\n\n${sentence(10, name + " practice")}`;
const put = (c, path, text) => c.call("PUT", path, new Uint8Array(Buffer.from(text)), { "content-type": "application/octet-stream" });

async function learner(name = "Simrah A") {
  const c = client();
  db.run("DELETE FROM auth_attempts"); // this file signs up more learners from one address than the hourly limit allows
  const r = await c.call("POST", "/api/auth/signup", { email: `u${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`, name, password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return c;
}
async function build(c, title = "ACC 101") {
  const { data: { id } } = await c.call("POST", "/api/packs", { title });
  await put(c, `/api/packs/${id}/files?name=module.txt`, course(title));
  await c.call("POST", `/api/packs/${id}/build`, {});
  return until(async () => { const d = (await c.call("GET", `/api/packs/${id}`)).data; return d.status === "ready" || d.status === "failed" ? d : null; }, "the course to be built");
}
const questionOf = (packId, type) => db.get("SELECT * FROM questions WHERE pack_id=? AND type=? AND origin='lesson' LIMIT 1", packId, type);

test("every lesson is written by the AI, with written questions as well as multiple choice", async () => {
  const c = await learner();
  const p = await build(c);
  assert.equal(p.status, "ready", p.error);
  assert.ok(p.topics.length >= 2);
  assert.ok(p.topics.every((t) => t.engine === "ai"));
  assert.deepEqual(p.ai, { enabled: true, waiting: 0, upgrading: false, shared: false });
  assert.ok(p.questions.objective > 0 && p.questions.fill > 0 && p.questions.written >= 3, JSON.stringify(p.questions));
  for (const type of ["short", "scenario", "essay"]) assert.ok(questionOf(p.id, type), `has a ${type} question`);
  // The model is told to teach properly even when the material is only a list of outcomes.
  assert.ok(mock.calls.some((x) => /only headings, a syllabus outline, a list of learning outcomes/.test(x.body)));
  // Lesson steps only use tap-to-answer questions.
  const t = (await c.call("GET", `/api/topics/${p.topics[0].id}`)).data;
  for (const b of t.bites.filter((x) => x.type === "check")) assert.ok(["mcq", "tf"].includes(b.question.type));
});

test("written answers are marked against the marking points, with partial credit", async () => {
  const c = await learner();
  const p = await build(c);
  const q = questionOf(p.id, "short");
  // The answer key never leaves the server for a written question.
  const quiz = (await c.call("POST", "/api/quiz", { packId: p.id, style: "written", count: 3 })).data;
  assert.equal(quiz.questions.length, 3);
  for (const x of quiz.questions) { assert.ok(["short", "scenario", "essay"].includes(x.type)); assert.equal(x.options, null); assert.ok(x.marks >= 1); }
  const good = (await c.call("POST", "/api/check", { questionId: q.id, answer: "Because every asset was financed by the owner or a lender, so both sides balance." })).data;
  assert.equal(good.marks, 3);
  assert.equal(good.awarded, 2);
  assert.equal(good.correct, true);
  assert.ok(good.feedback && good.got.length && good.correctText && good.points.length === 2);
  assert.ok(good.xp > 0);
  const bad = (await c.call("POST", "/api/check", { questionId: q.id, answer: "I am not sure about this one." })).data;
  assert.equal(bad.awarded, 0);
  assert.equal(bad.correct, false);
  const rows = db.all("SELECT correct, score FROM attempts WHERE question_id=? ORDER BY id", q.id);
  assert.deepEqual(rows.map((r) => [r.correct, Math.round(r.score * 100)]), [[1, 67], [0, 0]]);
  // With the AI unavailable, marking falls back to the marking points rather than failing.
  failAi = true;
  try {
    const off = (await c.call("POST", "/api/check", { questionId: q.id, answer: "Every asset is financed by the owner or a lender, so assets equal liabilities plus equity." })).data;
    assert.equal(off.aiMarked, false);
    assert.equal(off.awarded, 3);
  } finally { failAi = false; }
});

test("a mixed quiz is not multiple choice only, and a mock exam marks written answers when handed in", async () => {
  const c = await learner();
  const p = await build(c);
  const quiz = (await c.call("POST", "/api/quiz", { packId: p.id, count: 10 })).data;
  const kinds = quiz.questions.map((q) => q.type);
  assert.ok(kinds.some((k) => ["short", "scenario", "essay"].includes(k)), kinds.join());
  assert.ok(kinds.some((k) => k === "mcq"));
  assert.ok(kinds.filter((k) => k === "essay").length <= 1);
  assert.ok(["short", "scenario", "essay"].includes(kinds.at(-1)), "written questions come last, like Section B");
  // Tap-only and speed rounds never include written questions.
  const obj = (await c.call("POST", "/api/quiz", { packId: p.id, style: "objective", count: 5 })).data;
  assert.ok(obj.questions.every((q) => ["mcq", "tf"].includes(q.type)));
  const speed = (await c.call("POST", "/api/quiz", { packId: p.id, mode: "speed" })).data;
  assert.ok(speed.questions.every((q) => ["mcq", "tf"].includes(q.type)));

  const exam = (await c.call("POST", "/api/quiz", { packId: p.id, mode: "exam", count: 8 })).data;
  assert.ok(exam.timeLimit >= 300);
  for (const q of exam.questions) {
    const answer = q.options ? "0" : q.type === "fill" ? "Equity" : "Every asset was financed by the owner or a lender so it will balance.";
    const r = (await c.call("POST", `/api/quiz/${exam.id}/answer`, { questionId: q.id, answer })).data;
    assert.deepEqual(r, { saved: true }); // no feedback during a mock exam
  }
  const result = (await c.call("POST", `/api/quiz/${exam.id}/finish`, {})).data;
  assert.equal(result.total, 8);
  assert.ok(result.marks.total > result.total, "written questions are worth several marks");
  const written = result.review.filter((q) => ["short", "scenario", "essay"].includes(q.type));
  assert.ok(written.length && written.every((q) => q.awarded > 0 && q.feedback && q.correctText && q.points.length));
  // Handing in twice changes nothing.
  const again = (await c.call("POST", `/api/quiz/${exam.id}/finish`, {})).data;
  assert.equal(again.score, result.score);
  assert.equal(db.get("SELECT COUNT(*) AS n FROM attempts WHERE session_id=?", exam.id).n, 8);
});

test("lessons the AI could not write get a stand-in and are upgraded automatically, keeping progress", async () => {
  const c = await learner();
  failAi = true;
  let p;
  try { p = await build(c, "Busy day"); } catch (e) { failAi = false; throw e; }
  assert.equal(p.status, "ready", p.error);
  assert.ok(p.topics.every((t) => t.engine === "builtin"));
  assert.equal(p.ai.waiting, p.topics.length);
  assert.match(p.error, /waiting for the AI tutor/);
  // Even the stand-in is not multiple choice only.
  assert.ok(db.get("SELECT COUNT(*) AS n FROM questions WHERE pack_id=? AND type IN ('short','essay')", p.id).n > 0);
  // The learner finishes a lesson on the stand-in.
  const t0 = (await c.call("GET", `/api/topics/${p.topics[0].id}`)).data;
  for (let i = 0; i < t0.bites.length; i++) await c.call("POST", `/api/topics/${t0.id}/bite`, { index: i });
  // The AI is back (only now, so the retry that follows a build cannot overtake the learner mid-lesson): the
  // background upgrade, normally on a timer, writes the lessons properly.
  await until(() => !db.get("SELECT 1 FROM jobs WHERE status IN ('queued','running')"), "the queue to empty");
  failAi = false;
  queueUpgrades();
  const done = await until(async () => { const d = (await c.call("GET", `/api/packs/${p.id}`)).data; return d.ai.waiting === 0 && !d.ai.upgrading ? d : null; }, "the upgrade");
  assert.ok(done.topics.every((t) => t.engine === "ai"));
  assert.equal(done.error, null);
  assert.equal(done.topics[0].title, "The Accounting Equation"); // the AI's own title replaces the stand-in's
  const t1 = (await c.call("GET", `/api/topics/${t0.id}`)).data;
  assert.equal(t1.progress.learned, true, "a finished lesson stays finished");
  assert.equal(t1.progress.bitesDone, t1.bites.length);
  assert.equal(db.get("SELECT COUNT(*) AS n FROM questions WHERE topic_id=? AND engine='builtin'", t0.id).n, 0);
});

test("the learner can ask for every basic lesson to be written by the AI", async () => {
  const c = await learner();
  failAi = true;
  let p;
  try { p = await build(c, "Later"); } finally { failAi = false; }
  await until(() => !db.get("SELECT 1 FROM jobs WHERE status IN ('queued','running')"), "the queue to empty");
  db.run("UPDATE topics SET ai_pending=0, ai_tries=9 WHERE pack_id=?", p.id); // the background upgrade had given up
  const r = await c.call("POST", `/api/packs/${p.id}/upgrade`, {});
  assert.equal(r.status, 200);
  assert.equal(r.data.waiting, p.topics.length);
  const done = await until(async () => { const d = (await c.call("GET", `/api/packs/${p.id}`)).data; return d.ai.waiting === 0 ? d : null; }, "the upgrade");
  assert.ok(done.topics.every((t) => t.engine === "ai"));
});

test("past questions: from an uploaded paper, and found on the web with sources", async () => {
  const c = await learner();
  const p = await build(c);
  const empty = (await c.call("GET", `/api/packs/${p.id}/past`)).data;
  assert.deepEqual([empty.ai, empty.web, empty.ready, empty.total], [true, true, true, 0]);
  assert.equal((await c.call("POST", "/api/quiz", { packId: p.id, origin: "past" })).status, 400);

  const up = await put(c, `/api/packs/${p.id}/past/file?name=ACC101-May-2023.txt`, "ACC 101 PRINCIPLES OF ACCOUNTING — MAY 2023\n\nSECTION A\n1. Which of the following is a current asset? A. Bank loan B. Inventory C. Share capital D. Retained earnings\n\nSECTION B\n2. State the accounting equation and explain each term. (4 marks)");
  assert.equal(up.status, 200, JSON.stringify(up.data));
  assert.ok(["queued", "working"].includes(up.data.status));
  let past = await until(async () => { const d = (await c.call("GET", `/api/packs/${p.id}/past`)).data; return d.sets[0].status === "ready" || d.sets[0].status === "failed" ? d : null; }, "the paper to be read");
  assert.equal(past.sets[0].status, "ready", past.sets[0].error);
  assert.equal(past.sets[0].count, 4); // the malformed one is dropped
  assert.equal(past.sets[0].title, "ACC 101 Principles of Accounting — May 2023");
  assert.equal(past.total, 4);
  const rows = db.all("SELECT * FROM questions WHERE pack_id=? AND origin='past'", p.id);
  assert.equal(rows.find((q) => q.type === "mcq").answer, "1"); // key "B" → second option
  assert.equal(rows.find((q) => q.type === "tf").answer, "1"); // "False"
  assert.ok(rows.every((q) => p.topics.some((t) => t.id === q.topic_id)), "each is filed under a lesson");
  assert.equal(db.get("SELECT stored_path FROM past_sets WHERE id=?", past.sets[0].id).stored_path, null); // the upload is not kept

  const quiz = (await c.call("POST", "/api/quiz", { packId: p.id, origin: "past", count: 10 })).data;
  assert.equal(quiz.questions.length, 4);
  assert.ok(quiz.questions.every((q) => q.origin === "past"));
  assert.ok(quiz.questions.some((q) => q.year === "2023"));

  const web = await c.call("POST", `/api/packs/${p.id}/past/search`, { hint: "ICAN Foundation" });
  assert.equal(web.status, 200, JSON.stringify(web.data));
  past = await until(async () => { const d = (await c.call("GET", `/api/packs/${p.id}/past`)).data; const s = d.sets.find((x) => x.kind === "web"); return s.status === "ready" || s.status === "failed" ? d : null; }, "the web search");
  const set = past.sets.find((x) => x.kind === "web");
  assert.equal(set.status, "ready", set.error);
  assert.equal(set.count, 3);
  assert.match(set.title, /ICAN Foundation/);
  assert.match(set.note, /pathfinders/);
  assert.deepEqual(set.sources.map((s) => s.url), ["https://icanig.org/students/pathfinder", "https://example.org/past-papers/ican-foundation-2023"]);
  // The search really used the provider's web search, and asked for the questions in its own words.
  const req = mock.calls.find((x) => /Search the web for PAST EXAM QUESTIONS/.test(x.body));
  assert.ok(JSON.parse(req.body).tools.some((t) => t.google_search));
  assert.match(req.body, /Do not copy passages/);
  const webQ = (await c.call("POST", "/api/quiz", { packId: p.id, origin: "past", setId: set.id, count: 5 })).data.questions;
  assert.ok(webQ.every((q) => q.origin === "web") && webQ.some((q) => /pathfinder/.test(q.basis)));

  // Removing a set removes its questions, and only those.
  assert.equal((await c.call("DELETE", `/api/packs/${p.id}/past/${set.id}`)).status, 200);
  assert.equal(db.get("SELECT COUNT(*) AS n FROM questions WHERE pack_id=? AND origin='web'", p.id).n, 0);
  assert.equal(db.get("SELECT COUNT(*) AS n FROM questions WHERE pack_id=? AND origin='past'", p.id).n, 4);
});

test("Quick Solve: typed or photographed questions, hints-only, follow-ups and history", async () => {
  const c = await learner();
  assert.equal((await c.call("POST", "/api/solve", { question: "x" })).status, 400);
  const first = await c.call("POST", "/api/solve", { question: "Solve 3x + 7 = 25" });
  assert.equal(first.status, 200, JSON.stringify(first.data));
  assert.equal(first.data.answer, "x = 6");
  assert.match(first.data.solution, /Divide both sides by 3/);
  assert.equal(first.data.similar, "Solve 5x − 4 = 21");
  assert.deepEqual(first.data.others, ["Solve 2y + 9 = 3"]);

  // A photo is sent to the model as a picture.
  const jpeg = "data:image/jpeg;base64," + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]).toString("base64");
  const snap = await c.call("POST", "/api/solve", { file: jpeg, mode: "hint" });
  assert.equal(snap.status, 200, JSON.stringify(snap.data));
  assert.equal(snap.data.hadImage, true);
  assert.equal(snap.data.answer, ""); // hints only: no final answer
  const sent = JSON.parse(mock.calls.filter((x) => /Do NOT give the final answer/.test(x.body)).at(-1).body);
  assert.equal(sent.contents[0].parts[0].inline_data.mime_type, "image/jpeg");
  assert.equal((await c.call("POST", "/api/solve", { file: "data:text/html;base64,PGI+" })).status, 400);

  const follow = await c.call("POST", `/api/solve/${first.data.id}/follow`, { message: "Why divide by 3?" });
  assert.match(follow.data.content, /dividing both sides by 3/);
  assert.equal((await c.call("GET", `/api/solve/${first.data.id}`)).data.thread.length, 2);
  const list = (await c.call("GET", "/api/solve")).data;
  assert.equal(list.recent.length, 2);
  assert.equal(list.left, list.quota.solves.weekly - 2); // the pilot counts Quick Solve per week
  // Someone else cannot read it.
  assert.equal((await (await learner("Other")).call("GET", `/api/solve/${first.data.id}`)).status, 404);
  assert.equal((await c.call("DELETE", `/api/solve/${first.data.id}`)).status, 200);
  assert.equal((await c.call("GET", "/api/solve")).data.recent.length, 1);
});

test("offline: a whole course in one download, and what was done offline is replayed", async () => {
  const c = await learner();
  const p = await build(c);
  const b = (await c.call("GET", `/api/packs/${p.id}/offline`)).data;
  assert.equal(b.packId, p.id);
  assert.equal(b.pack.offlineCopy, true);
  assert.equal(Object.keys(b.topics).length, p.topics.length);
  const tid = p.topics[0].id;
  assert.ok(b.topics[tid].bites.length && b.sources[tid].text.length > 100);
  assert.ok(b.cards.length > 0);
  // Questions come with their answers, so the phone can mark them with no connection.
  const mcq = b.questions.find((q) => q.type === "mcq");
  assert.ok(mcq.key.answer !== undefined && mcq.key.correctText && mcq.options.length === 4);
  const essay = b.questions.find((q) => q.type === "essay");
  assert.ok(essay.key.points.length && essay.key.marks === 10 && essay.options === null);
  assert.equal((await (await learner("Other")).call("GET", `/api/packs/${p.id}/offline`)).status, 404);

  const at = new Date(Date.now() - 3600_000).toISOString();
  const sync = await c.call("POST", "/api/sync", { events: [
    { type: "bite", topicId: tid, index: 0, at },
    { type: "answer", questionId: mcq.id, answer: mcq.key.answer, mode: "quiz", at },
    { type: "answer", questionId: essay.id, answer: "It states the equation and every transaction has two effects so both sides stay equal.", mode: "exam", at },
    { type: "card", cardId: b.cards[0].id, grade: "good", at },
    { type: "answer", questionId: "q_nope", answer: "0", at }, // unknown: skipped, not fatal
    { type: "bite", topicId: tid, index: 999, at },
  ] });
  assert.equal(sync.status, 200);
  assert.equal(sync.data.applied, 4);
  assert.ok(sync.data.xp > 0);
  assert.equal(db.get("SELECT bites_done FROM topic_progress WHERE topic_id=?", tid).bites_done, 1);
  const attempts = db.all("SELECT mode, correct, created_at FROM attempts WHERE pack_id=? ORDER BY id", p.id);
  assert.deepEqual(attempts.map((a) => a.mode), ["quiz", "exam"]);
  assert.equal(attempts[0].created_at, at, "kept with the time it really happened");
  assert.ok(db.get("SELECT due_at FROM cards WHERE id=?", b.cards[0].id).due_at);
});

test("the service worker is stamped with the version and the app's files are listed for offline use", async () => {
  const c = client();
  const sw = await c.call("GET", "/sw.js");
  assert.equal(sw.status, 200);
  assert.match(sw.headers.get("content-type"), /javascript/);
  assert.match(sw.data, new RegExp(`const VERSION = .*: "${VERSION.replaceAll(".", "\\.")}";`));
  assert.ok(!sw.data.includes("__VERSION__"));
  const m = (await c.call("GET", "/asset-manifest.json")).data;
  assert.equal(m.version, VERSION);
  for (const f of ["/", "/js/main.js", "/js/offline.js", "/js/views/solve.js", "/js/views/quiz.js", "/css/app.css", "/brand/mark.svg?v=3"]) assert.ok(m.files.includes(f), f);
  assert.ok(!m.files.includes("/sw.js"));
  for (const f of m.files) assert.equal((await fetch(base + f)).status, 200, f);
  const cfg = (await c.call("GET", "/api/config")).data;
  assert.equal(cfg.version, VERSION);
  assert.equal(cfg.ai.web, true);
  assert.ok(cfg.explainStyles.includes("brief") && cfg.solveModes.includes("hint"));
});

test("insights and the study record reflect what was done", async () => {
  const c = await learner("Haidar A");
  await c.call("PATCH", "/api/me", { profile: { role: "professional", certification: "ICAN", stage: "Foundation", studyHours: 6, onboarded: true } });
  const p = await build(c);
  const mcq = questionOf(p.id, "mcq");
  await c.call("POST", "/api/check", { questionId: mcq.id, answer: mcq.answer });
  await c.call("POST", "/api/check", { questionId: mcq.id, answer: "3" });
  await c.call("POST", "/api/check", { questionId: questionOf(p.id, "short").id, answer: "Assets are financed by the owner or a lender, so the sides balance." });
  const t = (await c.call("GET", `/api/topics/${p.topics[0].id}`)).data;
  for (let i = 0; i < t.bites.length; i++) await c.call("POST", `/api/topics/${t.id}/bite`, { index: i });

  const ins = (await c.call("GET", "/api/insights")).data;
  assert.equal(ins.role, "professional");
  assert.equal(ins.totals.answered, 3);
  assert.equal(ins.totals.lessons, 1);
  assert.equal(ins.totals.targetMinutes, 360);
  assert.ok(ins.totals.weekMinutes >= 1);
  assert.equal(ins.weeks.length, 8);
  assert.equal(ins.weeks.at(-1).answered, 3);
  assert.equal(ins.byType.find((x) => x.key === "objective").accuracy, 50);
  assert.equal(ins.byType.find((x) => x.key === "written").accuracy, 67);
  assert.equal(ins.courses[0].lessons, p.topics.length);
  assert.ok(ins.courses[0].covered > 0);

  const rec = (await c.call("GET", "/api/record?days=30")).data;
  assert.equal(rec.programme, "ICAN");
  assert.equal(rec.days.length, 1);
  assert.deepEqual([rec.days[0].lessons, rec.days[0].questions], [1, 3]);
  assert.deepEqual(rec.days[0].courses, ["ACC 101"]);
  assert.ok(rec.totals.minutes >= 1);
  const csv = await c.call("GET", "/api/record.csv?days=30");
  assert.match(csv.headers.get("content-type"), /text\/csv/);
  assert.match(csv.headers.get("content-disposition"), /attachment; filename="study-record-/);
  assert.match(csv.data, /"Date","Minutes studied","Lessons completed"/);
  assert.match(csv.data, /"Total"/);
  assert.equal((await client().call("GET", "/api/insights")).status, 401);
});
