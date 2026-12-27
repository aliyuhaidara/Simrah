// v2.69: the chat redesign. How Simrah answers is chosen in the message tray and sent with each message, she can
// reply in a chosen language (Arabic right to left), and Research has a cheaper "Quick task" mode.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0, {});
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v269-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });

const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { styleLine, replyLang } = await import("../src/routes/chat.js");
const { taskName } = await import("../public/js/aiTasks.js");

let server, base;
before(async () => { openDatabase(); server = createServer(handle); await new Promise((r) => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}`; });
after(() => { server.close(); mock.server.close(); rmSync(dataDir, { recursive: true, force: true }); });

async function admin() {
  let cookie = "";
  const call = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
    return { status: res.status, data: await res.text() };
  };
  db.run("DELETE FROM auth_attempts");
  const email = `u${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`;
  assert.equal((await call("POST", "/api/auth/signup", { email, name: "Aliyu Haidara", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) })).status, 200);
  db.run("UPDATE users SET role='admin' WHERE email=?", email);
  return { call };
}
const lastPrompt = () => mock.calls[mock.calls.length - 1].body;

test("four answer styles and a reply language become instructions", () => {
  for (const s of ["concise", "detailed", "formal"]) assert.ok(styleLine(s).length > 10, s);
  assert.equal(styleLine(""), "");
  assert.match(replyLang("ar"), /Arabic.*right-to-left/);
  assert.match(replyLang("yo"), /Yoruba/);
  assert.equal(replyLang("xx"), "");
  assert.equal(taskName("chat-research-quick"), "Research: quick tasks");
});

test("the style and language sent with a message reach the AI", async () => {
  const c = await admin();
  const r = await c.call("POST", "/api/chat/stream", { messages: [{ role: "user", content: "Explain photosynthesis for my notes please" }], style: "formal", lang: "ar" });
  assert.equal(r.status, 200, r.data);
  const sent = lastPrompt();
  assert.match(sent, /formal, professional tone/);
  assert.match(sent, /Always reply in Arabic/);
});

test("Research quick task uses the everyday chat, logged as a quick research task", async () => {
  const c = await admin();
  const r = await c.call("POST", "/api/chat/stream", { messages: [{ role: "user", content: "Reword this sentence in academic tone: the results was good" }], env: "research", quick: true });
  assert.equal(r.status, 200, r.data);
  assert.match(lastPrompt(), /quick research task/);
  assert.equal(db.get("SELECT purpose FROM ai_usage ORDER BY id DESC LIMIT 1").purpose, "chat-research-quick");
});

test("the chat screen carries the tray chip, the research desk and right-to-left text", () => {
  const js = readFileSync(new URL("../public/js/views/chat.js", import.meta.url), "utf8");
  assert.match(js, /class: "ch-style"/);
  assert.match(js, /"Deep work"/); assert.match(js, /"Quick task"/);
  assert.match(js, /"Pose a research question"/);
  assert.match(js, /\["formal", "Formal"/);
  assert.doesNotMatch(js, /card\("chat", "How Simrah answers"/, "moved out of settings into the tray");
  assert.match(js, /dir: "auto"/);
});
test("the feeling check-in is gone from the chat", () => { const js = readFileSync(new URL("../public/js/views/chat.js", import.meta.url), "utf8"); assert.doesNotMatch(js, /N\.checkinEl\(/); });

test("Research and Business sign-in and sign-up links carry their own preview cards", async () => {
  for (const [path, img, words] of [["/research/join", "og-research-1200x630", /Join Simrah Research/], ["/research/login", "og-research-1200x630", /Simrah Research/], ["/business/join", "og-business-1200x630", /Join Simrah Business/], ["/business/login", "og-business-1200x630", /Simrah Business/]]) {
    const html = await (await fetch(base + path)).text();
    assert.match(html, new RegExp(`<meta property="og:image" content="[^"]*${img}`), path);
    assert.match(html, /<meta property="og:image:width" content="1200">/);
    assert.match((/<meta property="og:title" content="([^"]*)">/.exec(html) || [])[1] || "", words, path);
  }
  assert.doesNotMatch(await (await fetch(base + "/login")).text(), /og-research/, "the general sign-in keeps the general card");
  const auth = readFileSync(new URL("../public/js/views/auth.js", import.meta.url), "utf8");
  assert.match(auth, /role: "researcher", home: "\/research"/); assert.match(auth, /role: "self-employed", home: "\/business"/);
  const main = readFileSync(new URL("../public/js/main.js", import.meta.url), "utf8");
  assert.ok(main.indexOf('["/business/join"') < main.indexOf('["/business/:page"'), "matched before /business/:page");
});

test("projects keep the tools; the chat lives in the Research chat (opened on the project)", () => {
  const js = readFileSync(new URL("../public/js/views/researchProject.js", import.meta.url), "utf8");
  assert.doesNotMatch(js, /task: "converse"/);
  assert.match(js, /simrah\.research\.chatProject/);
  const chat = readFileSync(new URL("../public/js/views/chat.js", import.meta.url), "utf8");
  assert.match(chat, /simrah\.research\.chatProject/);
});
