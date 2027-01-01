// 3.15 Phase 3: project-aware Chat — project tool, Work engine loop, chat helpers, upload/download and ownership.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0, {});
const dataDir = mkdtempSync(join(tmpdir(), "simrah-v3150-pchat-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });

const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, closeDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const service = await import("../src/projects.js");
const { makeProjectTool, projectBrief } = await import("../src/projectAgent.js");
const { runWork, availableTools } = await import("../src/work/engine.js");
const { writeZip } = await import("../src/zip.js");
const { readZip } = await import("../src/extract/zip.js");
const { compactProject, fetchProjectZip, isProjectZip, uploadProjectZip, wantsProjectDownload } = await import("../public/js/chat/projectChat.js");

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
  rmSync(dataDir, { recursive: true, force: true });
});

/* ---------- project tool ---------- */
test("the project tool lists, reads, greps, edits, applies, renames, deletes, diffs, restores and honours plan mode", async () => {
  const alice = { id: "u_agent_a" }, bob = { id: "u_agent_b" };
  const p = service.createProject(alice, { name: "Shop" });
  service.commitChanges(alice, p.id, [
    { type: "write", path: "index.php", data: "<?php echo 'hello';" },
    { type: "write", path: "routes/web.php", data: "Route::get('/hello', fn() => 'hi');" },
    { type: "write", path: "README.md", data: "# Shop\nhello world" },
  ], { label: "init", action: "import" });
  const tool = makeProjectTool(alice, p.id);
  let r = await tool({ action: "list" });
  assert.equal(r.ok, true); assert.equal(r.count, 3);
  r = await tool({ action: "read", file: "index.php" });
  assert.match(r.text, /hello/); assert.equal(r.version, 1);
  r = await tool({ action: "grep", pattern: "hello" });
  assert.ok(r.matches.some((m) => m.path === "index.php" && m.line === 1));
  assert.ok(r.matches.some((m) => m.path === "README.md"));
  r = await tool({ action: "edit", file: "index.php", old: "hello", new: "hello world" });
  assert.equal(r.ok, true); assert.equal(r.version, 2); assert.equal(r.file, "index.php");
  assert.equal(service.readFile(alice, p.id, "index.php").text, "<?php echo 'hello world';");
  r = await tool({ action: "edit", file: "README.md", old: "o", new: "0" });
  assert.equal(r.ok, false); assert.match(r.error, /appears/);
  r = await tool({ action: "edit", file: "README.md", old: "missing", new: "x" });
  assert.equal(r.ok, false); assert.match(r.error, /not found/);
  r = await tool({ action: "write", file: "new.txt", content: "brand new" });
  assert.equal(r.ok, true); assert.equal(r.version, 3);
  r = await tool({ action: "rename", file: "new.txt", to: "docs/new.txt" });
  assert.equal(r.ok, true); assert.equal(r.version, 4);
  r = await tool({ action: "apply", changes: [{ path: "docs/new.txt", content: "updated" }, { path: "routes/web.php", delete: true }, { path: "extra.php", content: "<?php echo 1;" }] });
  assert.equal(r.ok, true); assert.equal(r.version, 5); assert.deepEqual([...r.changed].sort(), ["docs/new.txt", "extra.php", "routes/web.php"]);
  r = await tool({ action: "diff", from: 4, to: 5 });
  assert.deepEqual(r.added, ["extra.php"]); assert.deepEqual(r.modified, ["docs/new.txt"]); assert.deepEqual(r.removed, ["routes/web.php"]);
  r = await tool({ action: "delete", file: "extra.php" });
  assert.equal(r.ok, true); assert.equal(r.version, 6);
  r = await tool({ action: "versions" });
  assert.equal(r.versions[0].version, 6);
  r = await tool({ action: "restore", version: 2 });
  assert.equal(r.ok, true); assert.equal(r.version, 7); assert.equal(r.restoredFrom, 2);
  assert.equal(service.readFile(alice, p.id, "index.php").text, "<?php echo 'hello world';");
  assert.throws(() => service.readFile(alice, p.id, "new.txt"), /isn't in this project/);
  // read-only plan mode
  const planner = makeProjectTool(alice, p.id, { planOnly: true });
  assert.equal((await planner({ action: "read", file: "index.php" })).ok, true);
  const blocked = await planner({ action: "write", file: "x.txt", content: "x" });
  assert.equal(blocked.ok, false); assert.match(blocked.error, /Plan mode/);
  assert.equal((await tool({ action: "explode" })).ok, false);
  // ownership
  assert.throws(() => makeProjectTool(bob, p.id), /Project not found/);
  assert.throws(() => projectBrief(bob, p.id), /Project not found/);
  const brief = projectBrief(alice, p.id, { query: "hello", maxBytes: 2000 });
  assert.match(brief.text, /UPLOADED PROJECT/);
  assert.match(brief.text, /<file path="index\.php">/);
  assert.ok(brief.files.some((f) => f.path === "index.php"));
});

/* ---------- Work engine project loop ---------- */
test("Work engine runs the project tool loop, saves the edit as a version and reports it; archive carries the change", async () => {
  const u = { id: "u_agent_engine" }, p = service.createProject(u, { name: "Greeter" });
  service.commitChanges(u, p.id, [{ type: "write", path: "index.php", data: "<?php echo 'hello';" }], { label: "init", action: "import" });
  const tool = makeProjectTool(u, p.id);
  assert.ok(availableTools(null, null, false, true).some((t) => t.key === "project"));
  const calls = [];
  const ai = {
    async text(o) {
      calls.push(o);
      if (calls.length === 1) return { text: '{"tool":"project","args":{"action":"edit","file":"index.php","old":"hello","new":"hello2"}}' };
      return { text: "Updated index.php in version 2." };
    },
    async json() { return {}; },
  };
  const out = await runWork({ message: "Fix index.php greeting", deps: { ai, project: tool, aiLeft: () => 10, spend: () => {} } });
  assert.equal(out.tasks.length, 1); assert.equal(out.tasks[0].via, "ai");
  assert.match(out.reply, /Updated index.php/);
  assert.equal(calls.length, 2);
  assert.match(calls[0].system, /uploaded project/);
  assert.match(calls[0].system, /- project:/);
  assert.ok(calls[1].messages.some((m) => m.role === "user" && /TOOL RESULTS/.test(m.content) && /"version":2/.test(m.content)));
  assert.equal(service.readFile(u, p.id, "index.php").text, "<?php echo 'hello2';");
  assert.equal(service.getProject(u, p.id).version, 2);
  const a = service.buildArchive(u, p.id);
  assert.match(readZip(a.buffer).text("index.php"), /hello2/);
});

/* ---------- client helpers ---------- */
test("chat project helpers: ZIP detection, download intent, upload and fresh ZIP download validation", async () => {
  assert.ok(isProjectZip({ name: "app.zip" }));
  assert.ok(isProjectZip({ name: "x", type: "application/zip" }));
  assert.ok(!isProjectZip({ name: "a.txt", type: "text/plain" }));
  for (const t of ["download the project", "export the project as a zip", "send me the zip", "save the project files"]) assert.ok(wantsProjectDownload(t), t);
  for (const t of ["fix the project", "explain the project", "download the file and fix the bug", "update dashboard", "review this project"]) assert.ok(!wantsProjectDownload(t), t);
  assert.deepEqual(compactProject({ id: "prj_1", name: "X", version: "3", fileCount: "2", bytes: "10" }), { id: "prj_1", name: "X", version: 3, fileCount: 2, bytes: 10, updatedAt: "" });

  const seen = [];
  const upFetch = async (url, opts) => {
    seen.push([url, opts]);
    return new Response(JSON.stringify({ project: { id: "prj_1", name: "app", version: 1, fileCount: 2, bytes: 10 }, skipped: [] }), { status: 200, headers: { "content-type": "application/json" } });
  };
  const up = await uploadProjectZip(upFetch, new Blob(["zip"]), { conversationId: "c1", name: "app.zip" });
  assert.equal(up.project.id, "prj_1"); assert.equal(seen[0][1].method, "POST");
  assert.match(seen[0][0], /\/api\/projects\/import\?/); assert.match(seen[0][0], /conversation=c1/); assert.match(seen[0][0], /source=chat/);
  await assert.rejects(uploadProjectZip(async () => new Response(JSON.stringify({ error: "too big" }), { status: 413, headers: { "content-type": "application/json" } }), new Blob(["x"])), /too big/);

  const zip = writeZip([{ path: "a.txt", data: "hi" }]);
  const dl = await fetchProjectZip(async (url) => {
    assert.match(url, /\/api\/projects\/prj_1\/archive$/);
    return new Response(zip, { status: 200, headers: { "content-disposition": "attachment; filename=\"x.zip\"; filename*=UTF-8''shop-v2.zip" } });
  }, "prj_1", "Project Name");
  assert.equal(dl.name, "shop-v2.zip");
  assert.ok(Buffer.from(await dl.blob.arrayBuffer()).equals(zip));
  const fallback = await fetchProjectZip(async () => new Response(zip, { status: 200 }), "prj_1", "Project Name");
  assert.equal(fallback.name, "Project-Name.zip");
  await assert.rejects(fetchProjectZip(async () => new Response("not a zip", { status: 200 }), "prj_1"), /did not return a ZIP/);
  await assert.rejects(fetchProjectZip(async () => new Response(JSON.stringify({ error: "Project not found." }), { status: 404, headers: { "content-type": "application/json" } }), "prj_1"), /Project not found/);
});

/* ---------- HTTP routes ---------- */
async function person({ admin = false } = {}) {
  let cookie = "";
  const call = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
    const setc = res.headers.get("set-cookie"); if (setc) cookie = setc.split(";")[0];
    const type = res.headers.get("content-type") || "";
    return { status: res.status, data: type.includes("application/json") ? await res.json() : await res.text() };
  };
  db.run("DELETE FROM auth_attempts");
  const email = `pc${Date.now()}${Math.random().toString(16).slice(2, 8)}@example.com`;
  const r = await call("POST", "/api/auth/signup", { email, name: "Project Chat", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const id = db.get("SELECT id FROM users WHERE email=?", email).id;
  if (admin) db.run("UPDATE users SET role='admin' WHERE id=?", id);
  return { call, id, email };
}
const lines = (text) => String(text || "").trim().split("\n").map((l) => JSON.parse(l));

test("HTTP: project-aware Work/Chat enforce ownership and return updated project metadata", async () => {
  const alice = await person({ admin: true }), bob = await person();
  const p = service.createProject(alice, { name: "HTTP Shop", conversationId: "conv-http" });
  service.commitChanges(alice, p.id, [{ type: "write", path: "index.php", data: "<?php echo 'hello';" }], { label: "init", action: "import" });
  // bob cannot use alice's project on either endpoint
  let r = await bob.call("POST", "/api/chat/work/stream", { messages: [{ role: "user", content: "Fix index.php" }], projectId: p.id });
  assert.equal(r.status, 404, JSON.stringify(r.data));
  r = await bob.call("POST", "/api/chat/stream", { messages: [{ role: "user", content: "Explain index.php" }], projectId: p.id });
  assert.equal(r.status, 404, JSON.stringify(r.data));
  // alice's project-aware Work request returns the project after the run (version unchanged: mock AI made no edit)
  r = await alice.call("POST", "/api/chat/work/stream", { messages: [{ role: "user", content: "Explain index.php" }], projectId: p.id });
  assert.equal(r.status, 200, typeof r.data === "string" ? r.data : JSON.stringify(r.data));
  const end = lines(r.data).find((e) => e.t === "end");
  assert.ok(end && end.reply, "the work stream ended with a reply");
  assert.equal(end.project?.id, p.id); assert.equal(end.project?.version, 1); assert.equal(end.project?.fileCount, 1);
  // alice's plain chat stream also accepts the project (context path) and streams an answer
  r = await alice.call("POST", "/api/chat/stream", { messages: [{ role: "user", content: "What does index.php print?" }], projectId: p.id });
  assert.equal(r.status, 200, typeof r.data === "string" ? r.data : JSON.stringify(r.data));
  assert.ok(lines(r.data).find((e) => e.t === "end")?.reply);
  // a missing project gives a clear 404, not a leak
  r = await alice.call("POST", "/api/chat/work/stream", { messages: [{ role: "user", content: "Fix it" }], projectId: "prj_00000000-0000-0000-0000-000000000000" });
  assert.equal(r.status, 404);
  // static validate route: ownership enforced, never executes PHP/tests
  r = await alice.call("POST", `/api/projects/${p.id}/validate`, { lint: false });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.project.id, p.id); assert.equal(r.data.execution.ran, false); assert.equal(r.data.tests.run, false);
  assert.equal(r.data.lint.ran, false); assert.match(r.data.lint.reason, /switched off/);
  assert.equal(r.data.php.phpFiles, 1); assert.ok(r.data.php.frameworks.includes("PHP"));
  r = await bob.call("POST", `/api/projects/${p.id}/validate`, { lint: false });
  assert.equal(r.status, 404);
  // content listing, conflict-safe changes, undo and diagnose routes
  r = await alice.call("GET", `/api/projects/${p.id}/files?content=1`);
  assert.equal(r.status, 200); assert.equal(r.data.version, 1);
  assert.equal(r.data.files.find((f) => f.path === "index.php")?.text, "<?php echo 'hello';");
  assert.equal((await bob.call("GET", `/api/projects/${p.id}/files?content=1`)).status, 404);
  r = await alice.call("POST", `/api/projects/${p.id}/changes`, { changes: [{ path: "index.php", content: "<?php echo 'x';" }], baseVersion: 0 });
  assert.equal(r.status, 409);
  r = await alice.call("POST", `/api/projects/${p.id}/changes`, { changes: [{ path: "index.php", content: "<?php echo 'x';" }], baseVersion: 1, label: "Edit" });
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.version, 2);
  r = await alice.call("POST", `/api/projects/${p.id}/undo`);
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.version, 3);
  assert.equal(service.readFile(alice, p.id, "index.php").text, "<?php echo 'hello';");
  r = await alice.call("POST", `/api/projects/${p.id}/diagnose`, { lint: false });
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.execution.ran, false);
  assert.equal((await bob.call("POST", `/api/projects/${p.id}/diagnose`, { lint: false })).status, 404);
});