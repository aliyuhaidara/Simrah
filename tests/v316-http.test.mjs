// 3.16 transformation HTTP integration: agent responses, conversations/messages, orchestrator stream, Project Library,
// project settings/overview/tasks/activity and admin architecture configuration with version history/rollback.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0, {});
const dataDir = mkdtempSync(join(tmpdir(), "simrah-v316-http-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "secret-key", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });

const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, closeDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { writeZip } = await import("../src/zip.js");
const { readZip } = await import("../src/extract/zip.js");

let server, base;
before(async () => {
  openDatabase();
  server = createServer(handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise((r) => server.close(r));
  mock.server.close();
  closeDatabase();
  try { rmSync(dataDir, { recursive: true, force: true }); } catch { /* windows temp lock */ }
});

async function person({ admin = false } = {}) {
  let cookie = "";
  const raw = async (method, path, { body, headers = {}, rawBody = null } = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { origin: base, ...(cookie ? { cookie } : {}), ...(rawBody != null ? headers : body !== undefined ? { "content-type": "application/json", ...headers } : headers) },
      body: rawBody != null ? rawBody : body !== undefined ? JSON.stringify(body) : undefined,
    });
    const setc = res.headers.get("set-cookie"); if (setc) cookie = setc.split(";")[0];
    const type = res.headers.get("content-type") || "";
    const data = type.includes("application/json") ? await res.json() : type.includes("zip") || type.includes("octet-stream") ? Buffer.from(await res.arrayBuffer()) : await res.text();
    return { status: res.status, data, headers: res.headers };
  };
  const call = (method, path, body) => raw(method, path, { body });
  db.run("DELETE FROM auth_attempts");
  const email = `t${Date.now()}${Math.random().toString(16).slice(2, 8)}@example.com`;
  const r = await call("POST", "/api/auth/signup", { email, name: "Projects Tester", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const id = db.get("SELECT id FROM users WHERE email=?", email).id;
  if (admin) db.run("UPDATE users SET role='admin' WHERE id=?", id);
  return { call, raw, id, email };
}
const lines = (text) => String(text || "").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));

test("HTTP: agents, project conversations, orchestrator streaming, tasks, activity and ownership", async () => {
  const owner = await person({ admin: true }), other = await person();
  // agents list
  let r = await owner.call("GET", "/api/agents");
  assert.equal(r.status, 200); assert.equal(r.data.automatic.id, "auto");
  assert.ok(r.data.agents.some((a) => a.id === "general")); assert.ok(r.data.agents.some((a) => a.id === "research"));
  r = await other.call("GET", "/api/agents");
  assert.equal(r.status, 200); assert.ok(!r.data.agents.some((a) => a.id === "research"), "research is not offered to non-researchers");
  // create project -> default conversation; upload a file through the project API
  r = await owner.call("POST", "/api/projects", { name: "HTTP Project", description: "For API tests", instructions: "Keep replies brief" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const pid = r.data.project.id, defaultConv = r.data.project.conversationId;
  assert.ok(defaultConv);
  r = await owner.call("PUT", `/api/projects/${pid}/file`, { path: "index.php", content: "<?php echo 'hello';" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  r = await owner.call("GET", `/api/projects/${pid}/conversations`);
  assert.equal(r.status, 200); assert.equal(r.data.conversations.length, 1); assert.equal(r.data.conversations[0].id, defaultConv);
  r = await owner.call("POST", `/api/projects/${pid}/conversations`, { title: "Coding chat", agentId: "coding" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const codeConv = r.data.conversation.id; assert.equal(r.data.conversation.agentId, "coding");
  r = await owner.call("POST", `/api/projects/${pid}/conversations`, { title: "Bad agent", agentId: "does-not-exist" });
  assert.equal(r.status, 400);
  r = await owner.call("PATCH", `/api/projects/${pid}/conversations/${codeConv}`, { title: "Renamed coding chat", agentId: "auto" });
  assert.equal(r.status, 200); assert.equal(r.data.conversation.title, "Renamed coding chat"); assert.equal(r.data.conversation.agentId, "auto");
  // a manual coding request streams through the orchestrator and edits the project with a real version
  r = await owner.call("POST", `/api/projects/${pid}/conversations/${codeConv}/messages/stream`, { message: "Fix index.php greeting", agent: "coding" });
  assert.equal(r.status, 200, typeof r.data === "string" ? r.data : JSON.stringify(r.data));
  const ev1 = lines(r.data);
  const end1 = ev1.find((e) => e.t === "end");
  assert.ok(end1, JSON.stringify(ev1)); assert.equal(end1.mode, "manual"); assert.deepEqual(end1.agents, ["coding"]);
  assert.match(end1.reply, /Updated index\.php/); assert.equal(end1.status, "completed");
  r = await owner.call("GET", `/api/projects/${pid}/file?path=index.php`);
  assert.equal(r.status, 200); assert.match(r.data.file.text, /hello again/); assert.equal(r.data.file.version, 2);
  r = await owner.call("GET", `/api/projects/${pid}/conversations/${codeConv}/messages`);
  assert.equal(r.status, 200); assert.equal(r.data.messages.length, 2); assert.equal(r.data.messages[0].role, "user"); assert.equal(r.data.messages[1].role, "assistant");
  assert.ok(r.data.messages[1].meta.taskList?.length >= 1);
  r = await owner.call("GET", `/api/projects/${pid}/tasks`);
  assert.equal(r.status, 200); assert.ok(r.data.tasks.length >= 1); assert.ok(r.data.tasks.some((t) => t.state === "completed"));
  // automatic routing: general question; then collaboration Research + Document
  const autoConv = (await owner.call("POST", `/api/projects/${pid}/conversations`, { title: "Auto chat" })).data.conversation;
  r = await owner.call("POST", `/api/projects/${pid}/conversations/${autoConv.id}/messages/stream`, { message: "Explain the project structure" });
  assert.equal(r.status, 200);
  const end2 = lines(r.data).find((e) => e.t === "end");
  assert.ok(end2); assert.equal(end2.mode, "auto"); assert.ok(end2.agents.length >= 1);
  r = await owner.call("POST", `/api/projects/${pid}/conversations/${autoConv.id}/messages/stream`, { message: "Compare research and write a report" });
  assert.equal(r.status, 200);
  const ev3 = lines(r.data), end3 = ev3.find((e) => e.t === "end");
  assert.ok(end3, JSON.stringify(ev3)); assert.deepEqual(end3.agents, ["research", "document"]); assert.equal(end3.plan.source, "model");
  r = await owner.call("GET", `/api/projects/${pid}/library?folder=Research Materials`);
  assert.equal(r.status, 200); assert.ok(r.data.items.length >= 1, "research material saved to library");
  // ordinary user cannot select research; ownership is enforced across endpoints
  r = await other.call("POST", `/api/projects/${pid}/conversations/${autoConv.id}/messages/stream`, { message: "hi" });
  assert.equal(r.status, 404);
  r = await owner.call("POST", `/api/projects/${pid}/conversations/${autoConv.id}/messages/stream`, { message: "hi" });
  const personal = await person();
  r = await personal.call("GET", `/api/agents?projectId=${pid}`);
  assert.equal(r.status, 404);
  // project settings, overview, archive
  r = await owner.call("PATCH", `/api/projects/${pid}`, { name: "HTTP Project Renamed", instructions: "Updated rules", defaultAgent: "general" });
  assert.equal(r.status, 200); assert.equal(r.data.project.name, "HTTP Project Renamed"); assert.equal(r.data.project.defaultAgent, "general");
  r = await owner.call("GET", `/api/projects/${pid}/overview`);
  assert.equal(r.status, 200); assert.ok(r.data.conversations.length >= 2); assert.ok(r.data.library.files >= 1); assert.ok(r.data.agents.length >= 1);
  r = await owner.call("GET", `/api/projects/${pid}/activity`);
  assert.equal(r.status, 200); assert.ok(r.data.audit.length > 0); assert.ok(r.data.runs.length > 0);
  r = await owner.call("PATCH", `/api/projects/${pid}`, { defaultAgent: "does-not-exist" });
  assert.equal(r.status, 400);
  r = await owner.call("POST", `/api/projects/${pid}/archive`, { archived: true });
  assert.equal(r.status, 200); assert.ok(r.data.project.archivedAt);
  r = await owner.call("GET", "/api/projects");
  assert.ok(!r.data.projects.some((p) => p.id === pid));
  await owner.call("POST", `/api/projects/${pid}/archive`, { archived: false });
});

test("HTTP: Project Library upload/download/version/restore/copy/export/import with isolation", async () => {
  const owner = await person({ admin: true }), other = await person();
  const pid = (await owner.call("POST", "/api/projects", { name: "Library HTTP" })).data.project.id;
  // upload raw text
  let r = await owner.raw("POST", `/api/projects/${pid}/library/upload?name=notes.md&folder=Uploaded%20Files`, { rawBody: Buffer.from("hello library"), headers: { "content-type": "text/markdown" } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const item = r.data.item; assert.equal(item.folder, "Uploaded Files"); assert.equal(item.extraction.status, "extracted");
  // list + search + preview + download
  r = await owner.call("GET", `/api/projects/${pid}/library?q=library`);
  assert.equal(r.status, 200); assert.ok(r.data.items.some((i) => i.id === item.id));
  r = await owner.call("GET", `/api/projects/${pid}/library/${item.id}?preview=1`);
  assert.equal(r.status, 200); assert.equal(r.data.preview, "text"); assert.equal(r.data.text, "hello library");
  r = await owner.raw("GET", `/api/projects/${pid}/library/${item.id}/download`);
  assert.equal(r.status, 200); assert.equal(r.data.toString(), "hello library"); assert.match(r.headers.get("content-disposition"), /attachment/);
  // replace creates a version; versions list; restore
  r = await owner.raw("POST", `/api/projects/${pid}/library/upload?name=notes.md&folder=Uploaded%20Files`, { rawBody: Buffer.from("hello library v2"), headers: { "content-type": "text/markdown" } });
  assert.equal(r.status, 200); assert.equal(r.data.item.version, 2);
  r = await owner.call("GET", `/api/projects/${pid}/library/${item.id}/versions`);
  assert.equal(r.status, 200); assert.equal(r.data.versions.length, 2);
  r = await owner.call("POST", `/api/projects/${pid}/library/${item.id}/restore`, { version: 1 });
  assert.equal(r.status, 200); assert.equal(r.data.item.version, 3);
  r = await owner.call("GET", `/api/projects/${pid}/library/${item.id}?preview=1`);
  assert.equal(r.data.text, "hello library");
  // folder, rename, move, copy
  r = await owner.call("POST", `/api/projects/${pid}/library/folder`, { folder: "Uploaded Files/2027" });
  assert.equal(r.status, 200); assert.ok(r.data.folders.includes("Uploaded Files/2027"));
  r = await owner.call("PATCH", `/api/projects/${pid}/library/${item.id}`, { name: "renamed.md", folder: "Uploaded Files/2027" });
  assert.equal(r.status, 200); assert.equal(r.data.item.name, "renamed.md"); assert.equal(r.data.item.folder, "Uploaded Files/2027");
  r = await owner.call("POST", `/api/projects/${pid}/library/${item.id}/copy`, { folder: "Working Documents", name: "copy.md" });
  assert.equal(r.status, 200); assert.notEqual(r.data.item.id, item.id); assert.equal(r.data.item.folder, "Working Documents");
  const copyId = r.data.item.id;
  // export ZIP (all) and selected
  r = await owner.raw("GET", `/api/projects/${pid}/library/export`);
  assert.equal(r.status, 200); const z = readZip(r.data); assert.ok(z.names.includes("Uploaded Files/2027/renamed.md")); assert.ok(z.names.includes("Working Documents/copy.md"));
  r = await owner.raw("GET", `/api/projects/${pid}/library/export?ids=${copyId}`);
  assert.equal(r.status, 200); assert.deepEqual(readZip(r.data).names, ["Working Documents/copy.md"]);
  // import ZIP skips secrets
  const zip = writeZip([{ path: "sources/a.txt", data: "source a" }, { path: ".env", data: "SECRET=1" }]);
  r = await owner.raw("POST", `/api/projects/${pid}/library/import?folder=Archives&filename=in.zip`, { rawBody: zip });
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.imported, 1); assert.ok(r.data.skipped.length >= 1);
  // delete + isolation
  r = await owner.call("DELETE", `/api/projects/${pid}/library/${copyId}`);
  assert.equal(r.status, 200);
  assert.equal((await owner.call("GET", `/api/projects/${pid}/library/${copyId}`)).status, 404);
  assert.equal((await other.call("GET", `/api/projects/${pid}/library`)).status, 404);
  assert.equal((await other.raw("GET", `/api/projects/${pid}/library/${item.id}/download`)).status, 404);
  assert.equal((await other.raw("POST", `/api/projects/${pid}/library/upload?name=x.txt`, { rawBody: Buffer.from("x") })).status, 404);
});

test("HTTP: admin architecture control centre enforces admin role, drafts/publishes/rolls back with audit", async () => {
  const admin = await person({ admin: true }), user = await person();
  let r = await user.call("GET", "/api/admin/architecture");
  assert.equal(r.status, 403);
  r = await admin.call("GET", "/api/admin/architecture");
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.providers.hasKey, true); assert.ok(!JSON.stringify(r.data.providers).includes("secret-key"));
  assert.ok(r.data.agents.some((a) => a.id === "research" && a.existing === "researchChat"));
  assert.ok(r.data.tools.some((t) => t.id === "project" && Array.isArray(t.agents)));
  assert.ok(r.data.history.length >= 1);
  // draft, publish, verify listing and rollback
  r = await admin.call("PUT", "/api/admin/architecture/agents", { agents: [{ id: "admin_added", name: "Admin Added", description: "Custom workflow agent", instructions: "Do custom work.", tools: ["builtin"], capabilities: ["custom"], limits: { maxRounds: 3, maxTokens: 2000, timeoutMs: 60000 } }] });
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.draft.dirty, true);
  r = await admin.call("POST", "/api/admin/architecture/agents/publish", { note: "add admin agent" });
  assert.equal(r.status, 200, JSON.stringify(r.data)); const publishedVersion = r.data.published.version;
  r = await admin.call("GET", "/api/admin/architecture/agents/admin_added");
  assert.equal(r.status, 200); assert.equal(r.data.agent.name, "Admin Added");
  assert.equal((await user.call("GET", "/api/admin/architecture/agents/admin_added")).status, 403);
  // invalid agent definitions rejected
  r = await admin.call("PUT", "/api/admin/architecture/agents", { agents: [{ id: "bad id", name: "Bad" }] });
  assert.equal(r.status, 400);
  // rollback to the previous version removes the custom agent
  r = await admin.call("POST", "/api/admin/architecture/agents/rollback", { version: 1 });
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.ok(r.data.published.version > publishedVersion);
  assert.equal((await admin.call("GET", "/api/admin/architecture/agents/admin_added")).status, 404);
  const auditRows = db.all("SELECT action FROM admin_log WHERE action LIKE 'architecture-%'");
  assert.ok(auditRows.length >= 2);
});

test("HTTP: explicit AI extraction reads images (OCR) and audio (transcription) from the Project Library", async () => {
  const owner = await person({ admin: true });
  const pid = (await owner.call("POST", "/api/projects", { name: "Media library" })).data.project.id;
  // image upload is honestly marked needs_ai until the user asks for AI reading
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  let r = await owner.raw("POST", `/api/projects/${pid}/library/upload?name=notes.png&folder=Uploaded%20Files`, { rawBody: png, headers: { "content-type": "image/png" } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const img = r.data.item;
  assert.equal(img.extraction.status, "needs_ai"); assert.match(img.extraction.reason, /OCR/);
  r = await owner.call("POST", `/api/projects/${pid}/library/${img.id}/extract`, { ai: true });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.item.extraction.status, "extracted"); assert.equal(r.data.item.extraction.kind, "image-ocr"); assert.equal(r.data.item.extraction.complete, true);
  assert.match(r.data.item.extraction.warning, /AI vision/);
  r = await owner.call("GET", `/api/projects/${pid}/library/${img.id}?preview=1`);
  assert.equal(r.status, 200); assert.equal(r.data.preview, "image"); assert.ok(r.data.text.length > 10);
  // audio transcription through the existing transcription helper
  const mp3 = Buffer.concat([Buffer.from("ID3"), Buffer.alloc(64)]);
  r = await owner.raw("POST", `/api/projects/${pid}/library/upload?name=lecture.mp3&folder=Uploaded%20Files`, { rawBody: mp3, headers: { "content-type": "audio/mpeg" } });
  assert.equal(r.status, 200, JSON.stringify(r.data)); const aud = r.data.item;
  assert.equal(aud.extraction.status, "needs_ai"); assert.match(aud.extraction.reason, /transcription/);
  r = await owner.call("POST", `/api/projects/${pid}/library/${aud.id}/extract`, { ai: true });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.item.extraction.status, "extracted"); assert.equal(r.data.item.extraction.kind, "audio-transcript"); assert.equal(r.data.item.extraction.complete, true);
  // ownership still enforced for AI extraction
  const other = await person();
  assert.equal((await other.call("POST", `/api/projects/${pid}/library/${img.id}/extract`, { ai: true })).status, 404);
});

test("HTTP: moving an ordinary chat into a Project preserves recent context with ownership intact", async () => {
  const owner = await person({ admin: true }), other = await person();
  let r = await owner.call("POST", "/api/projects/from-chat", { name: "Migrated chat", chatId: "c_chat_123", title: "My chat", messages: [{ role: "user", content: "First question", id: "m1" }, { role: "assistant", content: "First answer", id: "m2" }, { role: "user", content: "" }] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.importedMessages, 2); assert.equal(r.data.project.name, "Migrated chat"); assert.equal(r.data.project.source, "chat");
  const pid = r.data.project.id, cid = r.data.conversation.id;
  r = await owner.call("GET", `/api/projects/${pid}/conversations/${cid}/messages`);
  assert.equal(r.status, 200); assert.equal(r.data.messages.length, 2);
  assert.equal(r.data.messages[0].content, "First question"); assert.equal(r.data.messages[0].meta.importedFromChat, true);
  assert.equal(r.data.messages[1].role, "assistant"); assert.equal(r.data.messages[1].meta.originalId, "m2");
  assert.equal((await owner.call("GET", `/api/projects/${pid}/conversations`)).data.conversations[0].title, "My chat");
  assert.equal((await other.call("GET", `/api/projects/${pid}/conversations/${cid}/messages`)).status, 404);
  r = await owner.call("POST", "/api/projects/from-chat", { name: "Empty", messages: [] });
  assert.equal(r.status, 400);
});
