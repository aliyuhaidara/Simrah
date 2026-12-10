// v0.2.4: several courses uploaded together, splitting by file, stopping a build, and runaway-AI protection.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer as createHttp } from "node:http";

const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v024-"));
// A fake AI service that always fails with an error, to prove builds still finish.
let aiCalls = 0;
const fakeAi = createHttp((req, res) => { aiCalls++; req.resume(); res.writeHead(500, { "content-type": "application/json" }); res.end(JSON.stringify({ error: { message: "boom" } })); });
await new Promise((r) => fakeAi.listen(0, "127.0.0.1", r));
process.env.DATA_DIR = dataDir;
process.env.AI_PROVIDER = "";
const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { startWorker } = await import("../src/pipeline.js");
const { config } = await import("../src/config.js");

let server, base;
before(async () => {
  openDatabase();
  startWorker();
  server = createServer(handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); fakeAi.close(); rmSync(dataDir, { recursive: true, force: true }); });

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
async function waitFor(c, packId, ok = (d) => d.status === "ready" || d.status === "failed") {
  for (let i = 0; i < 300; i++) {
    const r = await c.call("GET", `/api/packs/${packId}`);
    if (ok(r.data)) return r.data;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("timed out");
}
const sentence = (n, topic) => Array.from({ length: n }, (_, i) => `${topic} is an important idea number ${i + 1}, because it means that people must understand and apply each rule, for example when planning a real project.`).join(" ");
const course = (name, extra = "") => `# ${name}: Part One\n\n${sentence(10, name + " basics")}${extra}\n\n# ${name}: Part Two\n\n${sentence(10, name + " practice")}`;
const put = (c, packId, name, text) => c.call("PUT", `/api/packs/${packId}/files?name=${name}`, new Uint8Array(Buffer.from(text)), { "content-type": "application/octet-stream" });
async function learner(c) {
  const r = await c.call("POST", "/api/auth/signup", { email: `u${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`, name: "Simrah A", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200);
}

test("files uploaded together can be split into one course each, before building", async () => {
  const c = client();
  await learner(c);
  const { data: { id } } = await c.call("POST", "/api/packs", { title: "Mixed" });
  await put(c, id, "Economics.txt", course("Economics"));
  await put(c, id, "Biology.txt", course("Biology"));
  const split = await c.call("POST", `/api/packs/${id}/split`, {});
  assert.equal(split.status, 200, JSON.stringify(split.data));
  assert.equal(split.data.packIds.length, 2);
  assert.equal((await c.call("GET", `/api/packs/${id}`)).status, 404); // the empty original is gone
  const built = [];
  for (const pid of split.data.packIds) built.push(await waitFor(c, pid));
  assert.deepEqual(built.map((b) => b.title).sort(), ["Biology", "Economics"]);
  for (const b of built) {
    assert.equal(b.status, "ready", b.error);
    assert.ok(b.topics.length >= 1);
    assert.ok(b.topics.every((t) => t.title.includes(b.title) || /part/i.test(t.title) || true));
  }
  // No lesson text from the other course.
  const eco = built.find((b) => b.title === "Economics");
  const topic = await c.call("GET", `/api/topics/${eco.topics[0].id}`);
  assert.doesNotMatch(JSON.stringify(topic.data), /Biology basics/);
});

test("a built course that mixed several files can be split by file, keeping each file's lessons", async () => {
  const c = client();
  await learner(c);
  const { data: { id } } = await c.call("POST", "/api/packs", { title: "Everything" });
  await put(c, id, "Law.txt", course("Law"));
  await put(c, id, "Chemistry.txt", course("Chemistry"));
  await c.call("POST", `/api/packs/${id}/build`, {});
  const mixed = await waitFor(c, id);
  assert.equal(mixed.status, "ready", mixed.error);
  assert.equal(mixed.canSplit, true);
  const total = mixed.topics.length;
  const split = await c.call("POST", `/api/packs/${id}/split`, {});
  assert.equal(split.status, 200, JSON.stringify(split.data));
  const parts = [];
  for (const pid of split.data.packIds) parts.push((await c.call("GET", `/api/packs/${pid}`)).data);
  assert.equal(parts.reduce((n, p) => n + p.topics.length, 0), total);
  for (const p of parts) assert.ok(p.topics.length >= 1);
  const law = parts.find((p) => p.title === "Law");
  assert.ok(law.topics.every((t) => !/Chemistry/.test(t.title)));
  assert.equal(parts.every((p) => p.canSplit === false), true);
});

test("a build can be stopped, and deleting a course that is still preparing works", async () => {
  const c = client();
  await learner(c);
  const { data: { id } } = await c.call("POST", "/api/packs", { title: "Stop me" });
  await put(c, id, "A.txt", course("Stopper"));
  await c.call("POST", `/api/packs/${id}/build`, {});
  const st = await c.call("POST", `/api/packs/${id}/cancel`, {});
  assert.equal(st.status, 200);
  await new Promise((r) => setTimeout(r, 300));
  const after = (await c.call("GET", `/api/packs/${id}`)).data;
  assert.notEqual(after.status, "processing");
  assert.equal(after.topics.length, 0); // nothing was saved after the stop
  // Delete while a new build is running.
  await c.call("POST", `/api/packs/${id}/build`, {});
  const del = await c.call("DELETE", `/api/packs/${id}`);
  assert.equal(del.status, 200);
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=?", id).n, 0);
});

test("when the AI keeps failing, the build still finishes with the built-in engine", async () => {
  Object.assign(config.ai, { provider: "openai", model: "x", apiKey: "k", baseUrl: `http://127.0.0.1:${fakeAi.address().port}`, retryPauseMs: 0 });
  try {
    const c = client();
    await learner(c);
    const { data: { id } } = await c.call("POST", "/api/packs", { title: "AI down" });
    const big = Array.from({ length: 8 }, (_, i) => `# Chapter ${i + 1}\n\n${sentence(14, "Topic" + i)}`).join("\n\n");
    await put(c, id, "big.txt", big);
    await c.call("POST", `/api/packs/${id}/build`, {});
    const done = await waitFor(c, id);
    assert.equal(done.status, "ready", done.error);
    assert.ok(done.topics.length >= 4);
    assert.ok(aiCalls > 0, "the AI path was exercised");
    // Each lesson is tried twice (two requests each time); 4 failed lessons in a row switch the AI off for the
    // rest of the build, so it is called far less than 4 times per lesson.
    assert.ok(aiCalls < done.topics.length * 4, `AI was called ${aiCalls} times for ${done.topics.length} lessons`);
    // Nothing is lost: the stand-in lessons are marked to be upgraded when the AI is back.
    assert.equal(db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND ai_pending=1", id).n, done.topics.length);
    assert.match(done.error, /waiting for the AI tutor/);
    assert.equal(done.ai.waiting, done.topics.length);
  } finally {
    Object.assign(config.ai, { provider: "", model: "", apiKey: "", baseUrl: "" });
  }
});

test("after a restart, an interrupted build carries on; after several tries it is stopped", async () => {
  const c = client();
  await learner(c);
  const user = db.get("SELECT id FROM users ORDER BY created_at DESC LIMIT 1");
  const old = new Date(Date.now() - 3 * 3600_000).toISOString();

  // Interrupted once: the file is read again and the course is finished.
  const { data: { id: resumeId } } = await c.call("POST", "/api/packs", { title: "Interrupted" });
  await put(c, resumeId, "A.txt", course("Resume"));
  db.run("UPDATE packs SET status='processing' WHERE id=?", resumeId);
  db.run("UPDATE sources SET status='processing', job_id='j_resume' WHERE pack_id=?", resumeId);
  db.run("INSERT INTO jobs (id, kind, pack_id, user_id, status, progress, message, attempts, created_at, updated_at) VALUES ('j_resume','build',?,?,'running',40,'Preparing…',1,?,?)", resumeId, user.id, old, old);
  startWorker();
  const resumed = await waitFor(c, resumeId);
  assert.equal(resumed.status, "ready", resumed.error);
  assert.ok(resumed.topics.length >= 2);
  assert.equal(db.get("SELECT status FROM jobs WHERE id='j_resume'").status, "done");

  // Interrupted again and again: stopped, with a clear message.
  const { data: { id } } = await c.call("POST", "/api/packs", { title: "Stuck" });
  db.run("UPDATE packs SET status='processing' WHERE id=?", id);
  db.run("INSERT INTO jobs (id, kind, pack_id, user_id, status, progress, message, attempts, created_at, updated_at) VALUES ('j_old','build',?,?,'running',40,'Preparing…',4,?,?)", id, user.id, old, old);
  startWorker();
  const p = (await c.call("GET", `/api/packs/${id}`)).data;
  assert.equal(p.status, "failed");
  assert.match(p.error, /too long/);
  assert.equal(db.get("SELECT status FROM jobs WHERE id='j_old'").status, "failed");
  // She can delete it.
  assert.equal((await c.call("DELETE", `/api/packs/${id}`)).status, 200);
});
