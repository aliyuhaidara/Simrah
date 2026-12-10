// v0.4.5: a lesson the built-in engine had to prepare (because the AI call failed, ran past the time
// budget, or used up the month's quota) can be rebuilt with the AI engine from the topic page.
// Also covers the garbled "first … last" merged-section-title bug that the fallback engine could produce.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "studyloop-test-"));
process.env.DATA_DIR = dataDir;
process.env.AI_PROVIDER = "gemini";
process.env.AI_MODEL = "test-model";
process.env.AI_API_KEY = "test-key";
process.env.PORT = "0";
process.env.HOST = "127.0.0.1";

const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { startWorker } = await import("../src/pipeline.js");
const { segment } = await import("../src/engine/segment.js");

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
  return { call };
}

async function signup(c, email) {
  const invite = createInvite();
  const r = await c.call("POST", "/api/auth/signup", { name: "Simrah", email, password: "hunter2222", confirm: "hunter2222", invite });
  assert.equal(r.status, 200, JSON.stringify(r.data));
}

const AI_LESSON = {
  title: "Communications in Business",
  summary: "Clear communication keeps a business running smoothly.",
  explanation: "### Why it matters\nBusinesses rely on clear messages between people and teams.",
  key_points: ["Communication can be verbal or written.", "Feedback closes the loop."],
  terms: [{ term: "Feedback", definition: "A response that shows a message was understood." }],
  analogy: "Like a relay race — the baton (message) must pass cleanly from hand to hand.",
  example: "A manager emails a deadline; the team replies to confirm, avoiding a missed delivery.",
  bites: [{ title: "Sending", body: "A sender encodes an idea into words or a message." }, { title: "Receiving", body: "A receiver decodes it and may act on it." }, { title: "Feedback", body: "A reply confirms the message landed." }],
  flashcards: [{ front: "What closes the communication loop?", back: "Feedback from the receiver." }],
  questions: [
    { type: "mcq", prompt: "What confirms a message was understood?", options: ["Feedback", "Noise", "Silence", "A memo"], answer: 0, explanation: "Feedback closes the loop.", source_quote: "Feedback closes the loop.", difficulty: 1 },
    { type: "tf", prompt: "True or false: feedback is optional for communication to occur.", answer: false, explanation: "Without feedback you can't confirm understanding.", source_quote: "Feedback closes the loop.", difficulty: 2 },
    { type: "fill", prompt: "A receiver _____ a message before acting on it.", answer: "decodes", explanation: "Decoding turns words back into meaning.", source_quote: "A receiver decodes it", difficulty: 2 },
  ],
};

function mockAi(shouldFail) {
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes("generativelanguage.googleapis.com")) {
      if (shouldFail()) return new Response(JSON.stringify({ error: { message: "mock failure" } }), { status: 400, headers: { "content-type": "application/json" } });
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(AI_LESSON) }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 20 } }), { status: 200, headers: { "content-type": "application/json" } });
    }
    return realFetch(url, init); // our own test server
  };
}
const realFetch = globalThis.fetch;

test("segment(): a merged group of many small sections gets a clean title, not a confusing first…last span", () => {
  const blocks = [];
  // Several tiny numbered learning-outcome headings, like a syllabus document — each with barely any body text.
  for (const [n, title] of [["3.3", "Communications in business"], ["3.4", "Organisational culture"], ["4.5", "Fiscal policy"], ["4.6", "National income accounting"]]) {
    blocks.push({ kind: "h", level: 2, text: `${n} ${title}` });
    blocks.push({ kind: "p", text: "Explain the basic elements of this outcome." });
  }
  const out = segment([{ title: "Business Environment", blocks }]);
  assert.ok(out.length >= 1);
  for (const t of out) {
    assert.ok(!/ … /.test(t.title), `title should not be a first…last span: "${t.title}"`);
  }
});

test("a built-in-engine lesson can be rebuilt with the AI engine from the topic page", async () => {
  const c = client();
  let failAi = true;
  mockAi(() => failAi);

  await signup(c, "simrah@example.com");
  const { data: pack } = await c.call("POST", "/api/packs", { title: "Business Environment" });
  const text = "3.3 Communications in business\n\n" + "Explain the basic elements of report writing. ".repeat(10) +
    "\n\n4.6 National income accounting\n\n" + "Identify and explain market failure and intervention. ".repeat(10);
  await c.call("PUT", `/api/packs/${pack.id}/files?name=module.txt`, new Uint8Array(Buffer.from(text)), { "content-type": "application/octet-stream" });
  await c.call("POST", `/api/packs/${pack.id}/build`, {});
  for (let i = 0; i < 200; i++) {
    if ((await c.call("GET", `/api/packs/${pack.id}`)).data.status === "ready") break;
    await new Promise((r) => setTimeout(r, 100));
  }
  const before_ = await c.call("GET", `/api/packs/${pack.id}`);
  assert.equal(before_.data.status, "ready");
  const topicId = before_.data.topics[0].id;
  const beforeTopic = await c.call("GET", `/api/topics/${topicId}`);
  assert.equal(beforeTopic.data.engine, "builtin"); // the mocked AI call failed, so the build fell back

  // Now let the AI succeed, and ask to rebuild this one lesson.
  failAi = false;
  const rebuild = await c.call("POST", `/api/topics/${topicId}/rebuild`, {});
  assert.equal(rebuild.status, 200, JSON.stringify(rebuild.data));
  assert.ok(rebuild.data.jobId);
  let done = false;
  for (let i = 0; i < 200; i++) {
    const st = await c.call("GET", `/api/topics/${topicId}/job`);
    if (st.data.job?.status === "done") { done = true; break; }
    if (st.data.job?.status === "failed") throw new Error(st.data.job.message);
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.ok(done, "rebuild job should finish");

  const afterTopic = await c.call("GET", `/api/topics/${topicId}`);
  assert.equal(afterTopic.data.engine, "ai");
  assert.equal(afterTopic.data.title, AI_LESSON.title); // the garbled builtin title is replaced by the AI's own
  assert.match(afterTopic.data.explanation, /Why it matters/);
});
