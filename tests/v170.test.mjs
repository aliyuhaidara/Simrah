// v1.7: animated lessons (storyboards), course summaries, invitations and quiz challenges.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0);
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v170-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");

let server, base;
before(async () => {
  openDatabase();
  server = createServer(handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); mock.server.close(); rmSync(dataDir, { recursive: true, force: true }); });

function client() {
  let cookie = "";
  return { call: async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
    return { status: res.status, data: res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text() };
  } };
}
async function user(admin = false) {
  const c = client();
  db.run("DELETE FROM auth_attempts");
  const email = `u${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`;
  const r = await c.call("POST", "/api/auth/signup", { email, name: "Aisha Bello", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  if (admin) db.run("UPDATE users SET role='admin' WHERE email=?", email);
  c.email = email;
  return c;
}
async function ready(c, id) {
  for (let i = 0; i < 200; i++) {
    const p = (await c.call("GET", `/api/packs/${id}`)).data;
    if (p.status !== "processing") return p;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error("course never finished");
}
const { config } = await import("../src/config.js");
const { normaliseBoard } = await import("../src/engine/storyboard.js");

/** A course from an upload, made directly in the database: one AI lesson with a few quiz questions. */
function uploadedCourse(email) {
  const uid = db.get("SELECT id FROM users WHERE email=?", email).id;
  const pid = "p_test" + Math.random().toString(16).slice(2, 8);
  db.run("INSERT INTO packs (id, user_id, title, status, engine, created_at, updated_at) VALUES (?,?,?,'ready','ai',?,?)", pid, uid, "ACC 101", new Date().toISOString(), new Date().toISOString());
  const tid = "t_" + pid;
  db.run("INSERT INTO topics (id, pack_id, ord, title, source_text, word_count, summary, explanation, key_points, terms, analogy, example, bites, engine, skipped, created_at) VALUES (?,?,0,?,?,?,?,?,?,?,?,?,?,'ai',0,?)",
    tid, pid, "The accounting equation", "Assets = liabilities + equity.", 400, "Assets always equal liabilities plus equity.", "Every business owns things (assets) paid for by lenders or owners.",
    JSON.stringify(["Assets = liabilities + equity", "Every transaction has two sides", "The equation always balances"]),
    JSON.stringify([{ term: "Asset", definition: "something the business owns" }, { term: "Liability", definition: "something it owes" }]),
    "Like a see-saw that always stays level.", "A shop buys stock for 500 on credit. Assets rise by 500. Liabilities rise by 500.", JSON.stringify([{ type: "hook", text: "Why it matters" }, { type: "recap", text: "Remember" }]), new Date().toISOString());
  for (let i = 0; i < 4; i++)
    db.run("INSERT INTO questions (id, topic_id, pack_id, type, prompt, options, answer, explanation, difficulty, engine, origin, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
      `q_${pid}_${i}`, tid, pid, "mcq", `Question ${i + 1}?`, JSON.stringify(["Right", "Wrong", "Also wrong"]), "0", "Because.", 1, "ai", "lesson", new Date().toISOString());
  return { pid, tid };
}

test("storyboards: only drawable scenes survive, and uploaded lessons get a free one made from the lesson", async () => {
  const b = normaliseBoard({ title: "X", scenes: [{ kind: "title", heading: "Hi", say: "Hello" }, { kind: "video", say: "no" }, { kind: "cycle", items: ["a", "b"], say: "too short" }, { kind: "points", items: ["one"], say: "ok" }, { kind: "chart", items: [{ label: "a", value: 2 }], say: "c" }], check: { q: "Q?", options: ["a"], answer: 0 } });
  assert.deepEqual(b.scenes.map((s) => s.kind), ["title", "points", "chart"]);
  assert.equal(b.check, null, "a check needs at least two options");
  assert.equal(normaliseBoard({ scenes: [{ kind: "title", heading: "only one" }] }), null);

  const a = await user();
  const { tid } = uploadedCourse(a.email);
  const calls = db.get("SELECT COUNT(*) AS n FROM ai_usage").n;
  const r = await a.call("GET", `/api/topics/${tid}/storyboard`);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.source, "lesson");
  assert.ok(r.data.board.scenes.length >= 4);
  assert.ok(r.data.board.scenes.some((s) => s.kind === "chat"), "the analogy becomes a conversation with Simrah");
  assert.equal(r.data.board.check.q, "Question 1?");
  assert.equal(db.get("SELECT COUNT(*) AS n FROM ai_usage").n, calls, "no AI call for an uploaded lesson");
});

test("school storyboards are written by the AI once and shared; an administrator can hide one", async () => {
  const a = await user();
  const r = await a.call("POST", "/api/school/start", { subject: "physics", track: "class", cls: "SS 1" });
  const p = await ready(a, r.data.packId);
  const tid = p.topics[0].id;
  const first = await a.call("GET", `/api/topics/${tid}/storyboard`);
  assert.equal(first.status, 200, JSON.stringify(first.data));
  assert.equal(first.data.source, "new");
  assert.deepEqual(first.data.board.scenes.map((s) => s.kind), ["title", "cycle", "chart", "points"]);
  assert.equal(first.data.board.scenes[2].items.length, 1, "a bar with no number is dropped");
  // Another learner with the same subject (a copy from the catalogue) gets the same storyboard without a new call.
  const b = await user();
  const r2 = await b.call("POST", "/api/school/start", { subject: "physics", track: "class", cls: "SS 1" });
  const p2 = (await b.call("GET", `/api/packs/${r2.data.packId}`)).data;
  const calls = db.get("SELECT COUNT(*) AS n FROM ai_usage WHERE purpose='storyboard'").n;
  const second = await b.call("GET", `/api/topics/${p2.topics[0].id}/storyboard`);
  assert.equal(second.data.source, "shared");
  assert.equal(db.get("SELECT COUNT(*) AS n FROM ai_usage WHERE purpose='storyboard'").n, calls);
  const admin = await user(true);
  assert.equal((await admin.call("POST", `/api/admin/storyboards/${tid}`, { action: "hide" })).status, 200);
  assert.equal((await b.call("GET", `/api/topics/${p2.topics[0].id}/storyboard`)).data.source, "lesson", "hidden: learners get the free version");
});

test("course summary: instant outline from the lessons, and a cram sheet written once", async () => {
  const a = await user();
  const { pid } = uploadedCourse(a.email);
  const s = (await a.call("GET", `/api/packs/${pid}/summary`)).data;
  assert.equal(s.lessons, 1);
  assert.equal(s.topics[0].keyPoints.length, 3);
  assert.equal(s.cram, null);
  const c = await a.call("POST", `/api/packs/${pid}/summary/cram`, {});
  assert.equal(c.status, 200, JSON.stringify(c.data));
  assert.match(c.data.markdown, /The course in 5 sentences/);
  const calls = db.get("SELECT COUNT(*) AS n FROM ai_usage WHERE purpose='summary'").n;
  await a.call("POST", `/api/packs/${pid}/summary/cram`, {});
  assert.equal(db.get("SELECT COUNT(*) AS n FROM ai_usage WHERE purpose='summary'").n, calls, "kept, not written again");
  assert.ok((await a.call("GET", `/api/packs/${pid}/summary`)).data.cram.markdown);
  const other = await user();
  assert.equal((await other.call("GET", `/api/packs/${pid}/summary`)).status, 404, "only the owner's course");
});

test("invite friends: a link per learner, and both get an extra upload when the friend finishes a lesson", async () => {
  const a = await user();
  const ref = (await a.call("GET", "/api/referral")).data;
  assert.match(ref.code, /^[A-Z2-9]{6}$/);
  assert.ok(ref.link.endsWith(`/join?ref=${ref.code}`));
  const friend = client();
  db.run("DELETE FROM auth_attempts");
  const email = `f${Date.now()}@example.com`;
  assert.equal((await friend.call("POST", "/api/auth/signup", { email, name: "Tunde Ade", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}), ref: ref.code })).status, 200);
  const inviterId = db.get("SELECT id FROM users WHERE email=?", a.email).id;
  assert.equal(db.get("SELECT referred_by FROM users WHERE email=?", email).referred_by, inviterId);
  const before = (await a.call("GET", "/api/quota")).data.courses.left;
  const { tid } = uploadedCourse(email);
  const t = (await friend.call("GET", `/api/topics/${tid}`)).data;
  for (let i = 0; i < t.bites.length; i++) await friend.call("POST", `/api/topics/${tid}/bite`, { index: i });
  assert.equal((await a.call("GET", "/api/quota")).data.courses.left, before + 1);
  assert.equal((await a.call("GET", "/api/referral")).data.studying, 1);
  // Only once.
  for (let i = 0; i < t.bites.length; i++) await friend.call("POST", `/api/topics/${tid}/bite`, { index: i });
  assert.equal((await a.call("GET", "/api/quota")).data.courses.left, before + 1);
});

test("quiz challenges: anyone can play without an account, the link previews the challenge, the sender hears back", async () => {
  const a = await user();
  const { tid } = uploadedCourse(a.email);
  const c = await a.call("POST", `/api/topics/${tid}/challenge`, {});
  assert.equal(c.status, 200, JSON.stringify(c.data));
  assert.equal((await a.call("POST", `/api/topics/${tid}/challenge`, {})).data.id, c.data.id, "same lesson this week: same link");
  const mine = await a.call("POST", `/api/challenge/${c.data.id}/play`, { answers: [0, 0, 1, 0] });
  assert.equal(mine.data.score, 3);
  const guest = client();
  const g = (await guest.call("GET", `/api/challenge/${c.data.id}`)).data;
  assert.equal(g.total, 4);
  assert.equal(g.ownerScore, 3);
  assert.equal(g.from, "Aisha");
  assert.ok(!JSON.stringify(g.questions).includes('"answer"'), "no answers sent before playing");
  const played = await guest.call("POST", `/api/challenge/${c.data.id}/play`, { answers: [0, 0, 0, 0], name: "Chidi" });
  assert.equal(played.data.score, 4);
  assert.equal(played.data.results[0].answer, 0);
  const uid = db.get("SELECT id FROM users WHERE email=?", a.email).id;
  assert.ok(db.get("SELECT 1 FROM notifications WHERE user_id=? AND kind='challenge'", uid));
  const page = await guest.call("GET", `/c/${c.data.id}`);
  assert.match(page.data, /Can you beat Aisha\? 4 quick questions on The accounting equation/);
  assert.equal((await guest.call("GET", "/api/challenge/NOPE1234")).status, 404);
});
