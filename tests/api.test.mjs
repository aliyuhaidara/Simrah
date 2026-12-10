// End-to-end API test: real HTTP server, real SQLite, real document extraction. No AI key (built-in engine).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "studyloop-test-"));
process.env.DATA_DIR = dataDir;
process.env.AI_PROVIDER = "";
process.env.PORT = "0";
process.env.HOST = "127.0.0.1";

const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite, hashPassword } = await import("../src/auth.js");
const { startWorker } = await import("../src/pipeline.js");

let server, base;
before(async () => {
  openDatabase();
  startWorker();
  server = createServer(handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
  server.close();
  rmSync(dataDir, { recursive: true, force: true });
});

function client() {
  let cookie = "";
  const call = async (method, path, body, headers = {}) => {
    const isRaw = body instanceof Uint8Array;
    const res = await fetch(base + path, {
      method,
      headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body && !isRaw ? { "content-type": "application/json" } : {}), ...headers },
      body: body ? (isRaw ? body : JSON.stringify(body)) : undefined,
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const data = res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text();
    return { status: res.status, data, headers: res.headers };
  };
  return { call, get cookie() { return cookie; } };
}

async function waitReady(c, packId) {
  for (let i = 0; i < 200; i++) {
    const r = await c.call("GET", `/api/packs/${packId}`);
    if (r.data.status === "ready" || r.data.status === "failed") return r.data;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("pack never became ready");
}

test("security basics", async () => {
  const c = client();
  const shell = await fetch(base + "/");
  assert.equal(shell.status, 200);
  assert.match(shell.headers.get("content-security-policy"), /default-src 'self'/);
  assert.equal(shell.headers.get("x-frame-options"), "DENY");
  // Cross-site POST is refused.
  const r = await fetch(base + "/api/auth/login", { method: "POST", headers: { origin: "https://evil.example", "content-type": "application/json" }, body: "{}" });
  assert.equal(r.status, 403);
  // API needs a session.
  assert.equal((await c.call("GET", "/api/packs")).status, 401);
  // Sign-up needs a valid invitation.
  const s = await c.call("POST", "/api/auth/signup", { email: "x@example.com", name: "X Person", password: "longenough1", confirm: "longenough1", invite: "AAAAA-BBBBB" });
  assert.equal(s.status, 400);
  // Path traversal on static files.
  assert.equal((await fetch(base + "/../src/config.js")).status !== 200 || !(await (await fetch(base + "/../src/config.js")).text()).includes("process.env"), true);
});

test("full learner journey with built-in engine", async () => {
  const code = createInvite({ note: "test", maxUses: 1 });
  const amina = client();
  let r = await amina.call("POST", "/api/auth/signup", { email: "Amina@Example.com", name: "Amina", password: "studyhard123", confirm: "studyhard123", invite: code.toLowerCase().replace("-", "") });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.match(r.headers.get("set-cookie"), /HttpOnly/);
  // Invitation is single-use.
  const other = client();
  r = await other.call("POST", "/api/auth/signup", { email: "b@example.com", name: "Bee", password: "studyhard123", confirm: "studyhard123", invite: code });
  assert.equal(r.status, 400);

  r = await amina.call("POST", "/api/packs", { title: "ACC 101" });
  const packId = r.data.id;
  for (const f of ["accounting.pdf", "psychology.docx", "research-methods.pptx"]) {
    r = await amina.call("PUT", `/api/packs/${packId}/files?name=${encodeURIComponent(f)}`, new Uint8Array(readFileSync(new URL(`./fixtures/${f}`, import.meta.url))), { "content-type": "application/octet-stream" });
    assert.equal(r.status, 200, JSON.stringify(r.data));
  }
  // A disguised executable is rejected by content sniffing.
  r = await amina.call("PUT", `/api/packs/${packId}/files?name=notes.pdf`, new Uint8Array(Buffer.from("MZ\x90\x00 this is not a pdf")), { "content-type": "application/octet-stream" });
  assert.equal(r.status, 415);

  r = await amina.call("POST", `/api/packs/${packId}/build`, {});
  assert.equal(r.status, 200);
  const pack = await waitReady(amina, packId);
  assert.equal(pack.status, "ready", pack.error);
  assert.ok(pack.topics.length >= 6, `expected topics, got ${pack.topics.length}`);
  assert.ok(pack.topics.some((t) => /Accounting Equation/.test(t.title)));

  // Another learner cannot see this pack.
  const bee = client();
  const code2 = createInvite({});
  await bee.call("POST", "/api/auth/signup", { email: "bee@example.com", name: "Bee", password: "studyhard123", confirm: "studyhard123", invite: code2 });
  assert.equal((await bee.call("GET", `/api/packs/${packId}`)).status, 404);
  assert.equal((await bee.call("GET", `/api/topics/${pack.topics[0].id}`)).status, 404);

  // Learn a topic through its bites, answering the checks.
  const topicId = pack.topics.find((t) => /Accounting Equation/.test(t.title)).id;
  const topic = (await amina.call("GET", `/api/topics/${topicId}`)).data;
  assert.ok(topic.explanation.includes("Words to know"));
  assert.ok(topic.terms.some((t) => /asset/i.test(t.term)));
  let xp = 0;
  for (const [i, b] of topic.bites.entries()) {
    if (b.type === "check") {
      const res = await amina.call("POST", "/api/check", { questionId: b.question.id, answer: "0" });
      assert.equal(res.status, 200);
      assert.ok("correct" in res.data && res.data.explanation);
    }
    const step = await amina.call("POST", `/api/topics/${topicId}/bite`, { index: i });
    xp += step.data.xp;
    if (i === topic.bites.length - 1) assert.equal(step.data.finished, true);
  }
  assert.ok(xp >= 20);

  // Flashcards for the learned topic are now due.
  const review = (await amina.call("GET", `/api/review?packId=${packId}`)).data;
  assert.ok(review.cards.length > 0);
  r = await amina.call("POST", `/api/cards/${review.cards[0].id}/grade`, { grade: "good" });
  assert.equal(r.status, 200);
  assert.ok(r.data.intervalDays >= 1);

  // Quiz: answer everything correctly using the revealed answers from a first pass.
  const quiz = (await amina.call("POST", "/api/quiz", { packId, mode: "quiz", count: 8 })).data;
  assert.equal(quiz.questions.length, 8);
  assert.ok(!("answer" in quiz.questions[0]), "answers must not be sent with questions");
  for (const q of quiz.questions) {
    const a = await amina.call("POST", `/api/quiz/${quiz.id}/answer`, { questionId: q.id, answer: q.type === "fill" ? "x" : "0" });
    assert.equal(a.status, 200);
  }
  const result = (await amina.call("POST", `/api/quiz/${quiz.id}/finish`)).data;
  assert.equal(result.total, 8);
  assert.equal(result.review.length, 8);

  // Mock exam stores answers silently and scores at the end.
  const exam = (await amina.call("POST", "/api/quiz", { packId, mode: "exam", count: 6, minutes: 10 })).data;
  assert.equal(exam.timeLimit, 600);
  const first = await amina.call("POST", `/api/quiz/${exam.id}/answer`, { questionId: exam.questions[0].id, answer: "1" });
  assert.deepEqual(first.data, { saved: true });
  const examResult = (await amina.call("POST", `/api/quiz/${exam.id}/finish`)).data;
  assert.equal(examResult.total, 6);

  // Offline tutor finds passages.
  const tutor = (await amina.call("POST", `/api/packs/${packId}/tutor`, { question: "What is a trial balance used for?" })).data;
  assert.match(tutor.content, /trial balance/i);
  assert.ok(tutor.citations.length > 0);

  // Dashboard shows XP, streak and a plan.
  const dash = (await amina.call("GET", "/api/dashboard")).data;
  assert.ok(dash.xp.total > 0);
  assert.equal(dash.streak.current, 1);
  assert.ok(dash.plan.length > 0);

  // Deleting the pack removes everything.
  r = await amina.call("DELETE", `/api/packs/${packId}`);
  assert.equal(r.status, 200);
  assert.equal(db.get("SELECT COUNT(*) AS n FROM questions WHERE pack_id=?", packId).n, 0);
});

test("login throttling", async () => {
  const c = client();
  const hash = await hashPassword("rightpassword");
  db.run("INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES ('u_t','t@example.com','T','" + hash + "','learner','2026-01-01')");
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push((await c.call("POST", "/api/auth/login", { email: "t@example.com", password: "wrong" + i })).status);
  assert.deepEqual(codes, [400, 400, 400, 400, 400, 429]);
});
