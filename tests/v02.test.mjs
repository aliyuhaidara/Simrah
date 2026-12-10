// v0.2: front-matter filtering, compression, student profile, teach-back, coach. Built-in engine, real server.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v02-"));
process.env.DATA_DIR = dataDir;
process.env.AI_PROVIDER = "";
const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { startWorker } = await import("../src/pipeline.js");

let server, base;
before(async () => {
  openDatabase();
  startWorker();
  server = createServer(handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); rmSync(dataDir, { recursive: true, force: true }); });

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
async function waitReady(c, packId) {
  for (let i = 0; i < 200; i++) {
    const r = await c.call("GET", `/api/packs/${packId}`);
    if (r.data.status === "ready" || r.data.status === "failed") return r.data;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("pack never became ready");
}
const sentence = (n, topic) => Array.from({ length: n }, (_, i) => `${topic} is an important idea number ${i + 1}, because it means that organisations must record and report each transaction, for example when goods are sold on credit.`).join(" ");
const book = [
  "# Preface", "This book grew out of many years of teaching and a wish to help students. " + sentence(3, "Writing"),
  "# About the Author", "Dr Jane Smith was born in Lagos and holds a PhD in Accounting. She is a professor at a university and has published widely. She lives in Abuja and is married with three children.",
  "# Acknowledgements", "I would like to thank my editor. I am grateful to my family and to the publisher for their support. Special thanks to my students.",
  "# Chapter 1: The Accounting Equation", sentence(8, "Assets") + "\n\n" + sentence(8, "Liabilities"),
  "# Chapter 2: Double Entry", sentence(8, "Debits") + "\n\n" + sentence(8, "Credits"),
  "# Index", "Assets 4, 12. Credits 20. Debits 18.",
].join("\n\n");

async function newLearner(c, email = "simrah@example.com") {
  const r = await c.call("POST", "/api/auth/signup", { email, name: "Simrah A", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
}

test("preface, author bio and acknowledgements are set aside, and can be included on request", async () => {
  const c = client();
  await newLearner(c);
  const { data: { id: packId } } = await c.call("POST", "/api/packs", { title: "ACC 101" });
  let r = await c.call("PUT", `/api/packs/${packId}/files?name=book.txt`, new Uint8Array(Buffer.from(book)), { "content-type": "application/octet-stream" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  // The same file twice is refused.
  r = await c.call("PUT", `/api/packs/${packId}/files?name=copy.txt`, new Uint8Array(Buffer.from(book)), { "content-type": "application/octet-stream" });
  assert.equal(r.status, 415);
  assert.match(r.data.error, /already added/);

  await c.call("POST", `/api/packs/${packId}/build`, {});
  const pack = await waitReady(c, packId);
  assert.equal(pack.status, "ready", pack.error);
  const titles = pack.topics.map((t) => t.title);
  assert.ok(titles.some((t) => /Accounting Equation/.test(t)) && titles.some((t) => /Double Entry/.test(t)), titles.join("|"));
  assert.ok(!titles.some((t) => /Preface|About the Author|Acknowledg|Index/i.test(t)), "front matter must not become lessons: " + titles.join("|"));
  const skippedTitles = pack.skipped.map((s) => s.title);
  for (const expected of [/Preface/, /About the Author/, /Acknowledg/]) assert.ok(skippedTitles.some((t) => expected.test(t)), `expected ${expected} in ${skippedTitles}`);
  assert.ok(pack.skipped.every((s) => s.reason));

  // Quizzes only draw from real lessons; a skipped section has no lesson to open.
  const quiz = (await c.call("POST", "/api/quiz", { packId, mode: "quiz", count: 5 })).data;
  assert.ok(quiz.questions.length > 0);
  r = await c.call("GET", `/api/topics/${pack.skipped[0].id}`);
  assert.equal(r.status, 409);

  // Including a section builds a lesson for it.
  const pref = pack.skipped.find((s) => /Preface/.test(s.title));
  r = await c.call("POST", `/api/topics/${pref.id}/include`, {});
  assert.equal(r.status, 200);
  for (let i = 0; i < 100; i++) {
    const st = (await c.call("GET", `/api/topics/${pref.id}/job`)).data;
    if (!st.skipped) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  const after = await waitReady(c, packId);
  assert.ok(after.topics.some((t) => /Preface/.test(t.title)));
  assert.ok(!after.skipped.some((s) => /Preface/.test(s.title)));
});

test("uploads are compressed, and originals are removed once lessons are built", async () => {
  const c = client();
  await newLearner(c, "storage@example.com");
  const { data: { id: packId } } = await c.call("POST", "/api/packs", { title: "Storage" });
  await c.call("PUT", `/api/packs/${packId}/files?name=notes.txt`, new Uint8Array(Buffer.from(book)), { "content-type": "application/octet-stream" });
  const row = db.get("SELECT * FROM sources WHERE pack_id=?", packId);
  assert.ok(row.stored_path.endsWith(".gz"), "text is stored gzip-compressed");
  assert.ok(row.stored_size < row.size);
  assert.ok(existsSync(row.stored_path));
  await c.call("POST", `/api/packs/${packId}/build`, {});
  const pack = await waitReady(c, packId);
  assert.equal(pack.status, "ready", pack.error);
  const after = db.get("SELECT * FROM sources WHERE id=?", row.id);
  assert.equal(after.original_removed, 1);
  assert.equal(after.stored_path, "");
  assert.ok(!existsSync(row.stored_path), "original file deleted after processing");
  assert.equal(pack.sources[0].compacted, 1);
  assert.ok(db.get("SELECT length(text) AS n FROM sources WHERE id=?", row.id).n > 100, "extracted text is kept");
  assert.equal(readdirSync(join(dataDir, "uploads")).filter((f) => f.startsWith(row.id)).length, 0);
});

test("student profile, teach-back and coach", async () => {
  const c = client();
  await newLearner(c, "profile@example.com");
  let me = (await c.call("GET", "/api/me")).data;
  assert.equal(me.profile.onboarded, undefined);
  const r = await c.call("PATCH", "/api/me", { profile: { institution: "The Open University", programme: "BSc Accounting", level: "Level 2 (Year 2)", gpa: "2:1", strengths: "Maths, Writing", weaknesses: ["Statistics"], styles: ["Examples and stories"], onboarded: true, evil: "<script>" } });
  assert.equal(r.status, 200);
  me = r.data;
  assert.equal(me.profile.institution, "The Open University");
  assert.deepEqual(me.profile.strengths, ["Maths", "Writing"]);
  assert.equal(me.profile.onboarded, true);
  assert.equal(me.profile.evil, undefined, "unknown profile fields are dropped");
  assert.equal((await c.call("GET", "/api/config")).data.user.profile.programme, "BSc Accounting");

  const { data: { id: packId } } = await c.call("POST", "/api/packs", { title: "ACC" });
  await c.call("PUT", `/api/packs/${packId}/files?name=book.txt`, new Uint8Array(Buffer.from(book)), { "content-type": "application/octet-stream" });
  await c.call("POST", `/api/packs/${packId}/build`, {});
  const pack = await waitReady(c, packId);
  const topic = (await c.call("GET", `/api/topics/${pack.topics[0].id}`)).data;
  const types = topic.bites.map((b) => b.type);
  assert.ok(types.includes("teachback") && types.includes("share"), types.join());
  assert.ok(topic.bites.find((b) => b.type === "teachback").checklist.length > 0);
  // Too short is refused; a real attempt gets feedback and XP.
  assert.equal((await c.call("POST", `/api/topics/${topic.id}/teachback`, { answer: "no" })).status, 400);
  const tb = await c.call("POST", `/api/topics/${topic.id}/teachback`, { answer: topic.keyPoints.join(" ") });
  assert.equal(tb.status, 200);
  assert.ok(tb.data.score >= 1 && tb.data.feedback && tb.data.xp > 0, JSON.stringify(tb.data));
  assert.equal((await c.call("POST", `/api/topics/${topic.id}/shared`)).data.xp, 10);
  assert.equal((await c.call("POST", `/api/topics/${topic.id}/shared`)).data.xp, 0, "sharing is rewarded once");
  const dash = (await c.call("GET", "/api/dashboard")).data;
  assert.ok(typeof dash.coach.message === "string" && dash.coach.message.length > 10);
});

test("profile picture: upload, serve, reject non-JPEG, remove", async () => {
  const c = client();
  const r = await c.call("POST", "/api/auth/signup", { email: `av${Date.now()}@example.com`, name: "Ava Pic", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200);
  assert.equal((await c.call("GET", "/api/me")).data.avatarUrl, null);
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(600, 7), Buffer.from([0xff, 0xd9])]);
  assert.equal((await c.call("POST", "/api/me/avatar", { image: "data:image/png;base64,AAAA" })).status, 400);
  const up = await c.call("POST", "/api/me/avatar", { image: "data:image/jpeg;base64," + jpeg.toString("base64") });
  assert.equal(up.status, 200);
  assert.match(up.data.avatarUrl, /^\/api\/me\/avatar\?v=/);
  const res = await fetch(base + up.data.avatarUrl, { headers: { cookie: (await c.call("GET", "/api/me")) && "" } });
  assert.equal(res.status, 401); // needs the session cookie
  const gone = await c.call("DELETE", "/api/me/avatar");
  assert.equal(gone.data.avatarUrl, null);
});

test("share card: og tags are absolute and image exists", async () => {
  const res = await fetch(base + "/");
  const html = await res.text();
  assert.match(html, /property="og:image" content="[^"]*\/brand\/og-(card|simrah|simrah-chat)-1200x630(-v\d+)?\.jpg/);
  assert.match(html, /twitter:card" content="summary_large_image"/);
  assert.equal((await fetch(base + "/brand/og-card-1200x630.jpg")).status, 200);
  // Cards that carried the app's previous name are gone.
  assert.equal((await fetch(base + "/brand/og-maryam-1200x1200.jpg")).status, 404);
});
