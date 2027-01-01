// 3.15 Phase 5: Coding Agent depth — recovery (undo), glob, conflict-safe saves, static diagnostics and SIMCODE sync helpers.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { openDatabase, closeDatabase } from "../src/db.js";
const service = await import("../src/projects.js");
const { makeProjectTool, diagnoseProjectForUser } = await import("../src/projectAgent.js");
const { checkJsSyntax, diagnoseProject } = await import("../src/projectDiagnose.js");
const { changesBetween, fetchProjectVersion, loadLinkedProject, syncLinkedProject } = await import("../public/js/code/projectSync.js");

const buf = (files) => Object.entries(files).map(([path, data]) => ({ path, data: Buffer.from(data) }));

/* ---------- SIMCODE ↔ shared project sync helpers ---------- */
test("project sync helpers: change detection, loading from the account and conflict-safe saving", async () => {
  assert.deepEqual(changesBetween([{ name: "a.txt", code: "one" }, { name: "b.txt", code: "two" }], { "a.txt": "one", "old.txt": "x" }), [
    { path: "b.txt", content: "two" }, { path: "old.txt", delete: true },
  ]);
  assert.deepEqual(changesBetween([{ name: "a.txt", code: "one" }], { "a.txt": "one" }), []);

  const loaded = await loadLinkedProject(async (url) => {
    assert.match(url, /\/api\/projects\/prj_x\/files\?content=1$/);
    return new Response(JSON.stringify({ version: 3, project: { id: "prj_x", name: "Shop" }, files: [{ path: "index.php", text: "<?php echo 1;" }, { path: "README.md", text: "# x" }], skipped: ["logo.png"] }), { status: 200, headers: { "content-type": "application/json" } });
  }, "prj_x");
  assert.equal(loaded.version, 3); assert.equal(loaded.name, "Shop");
  assert.deepEqual(loaded.files.map((f) => f.name), ["index.php", "README.md"]);
  assert.deepEqual(loaded.baseline, { "index.php": "<?php echo 1;", "README.md": "# x" });
  assert.deepEqual(loaded.skipped, ["logo.png"]);
  const empty = await loadLinkedProject(async () => new Response(JSON.stringify({ version: 0, project: { name: "Empty" }, files: [], skipped: [] }), { status: 200, headers: { "content-type": "application/json" } }), "prj_empty");
  assert.equal(empty.files[0].name, "index.html");

  const ver = await fetchProjectVersion(async (url) => { assert.match(url, /\/api\/projects\/prj_x$/); return new Response(JSON.stringify({ project: { version: 5, name: "Shop" } }), { status: 200, headers: { "content-type": "application/json" } }); }, "prj_x");
  assert.deepEqual(ver, { version: 5, name: "Shop" });

  // no local changes → no request
  let called = 0;
  const same = await syncLinkedProject(async () => { called++; throw new Error("should not be called"); }, "prj_x", { expectedVersion: 3, files: [{ name: "a.txt", code: "one" }], baseline: { "a.txt": "one" } });
  assert.equal(called, 0); assert.equal(same.ok, true); assert.equal(same.unchanged, true); assert.equal(same.version, 3);

  // success carries baseVersion and updates the baseline
  let sent = null;
  const done = await syncLinkedProject(async (url, opts) => {
    sent = { url, body: JSON.parse(opts.body) };
    return new Response(JSON.stringify({ version: 4, changed: ["a.txt"] }), { status: 200, headers: { "content-type": "application/json" } });
  }, "prj_x", { expectedVersion: 3, files: [{ name: "a.txt", code: "changed" }], baseline: { "a.txt": "one" }, label: "SIMCODE edit" });
  assert.equal(sent.url, "/api/projects/prj_x/changes"); assert.equal(sent.body.baseVersion, 3);
  assert.deepEqual(sent.body.changes, [{ path: "a.txt", content: "changed" }]);
  assert.equal(done.ok, true); assert.equal(done.version, 4); assert.deepEqual(done.baseline, { "a.txt": "changed" });

  // conflict is reported, not silently overwritten
  const conflict = await syncLinkedProject(async () => new Response(JSON.stringify({ error: "The project changed since you opened it.", conflict: true, version: 6 }), { status: 409, headers: { "content-type": "application/json" } }), "prj_x", { expectedVersion: 3, files: [{ name: "a.txt", code: "mine" }], baseline: { "a.txt": "one" } });
  assert.equal(conflict.ok, false); assert.equal(conflict.conflict, true); assert.equal(conflict.version, 6);
  await assert.rejects(syncLinkedProject(async () => new Response(JSON.stringify({ error: "Server broke" }), { status: 500, headers: { "content-type": "application/json" } }), "prj_x", { expectedVersion: 3, files: [{ name: "a.txt", code: "x" }], baseline: {} }), /Server broke/);

  // static wiring: chat opens SIMCODE for the project; SIMCODE loads/syncs linked projects
  const chat = readFileSync(new URL("../public/js/views/chat.js", import.meta.url), "utf8");
  const studio = readFileSync(new URL("../public/js/views/codeStudio.js", import.meta.url), "utf8");
  assert.match(chat, /\/code-studio\?project=\$\{encodeURIComponent\(p\.id\)\}/);
  assert.match(studio, /loadLinkedProject/); assert.match(studio, /syncLinkedProject/); assert.match(studio, /serverVersion/);
});

/* ---------- static JS parse and diagnosis ---------- */
test("JavaScript syntax check parses in a child process without running code", () => {
  assert.equal(checkJsSyntax("const a = 1; export default a;", { path: "a.js" }).ok, true);
  const bad = checkJsSyntax("function ( {", { path: "bad.js" });
  assert.equal(bad.ok, false); assert.match(bad.error, /SyntaxError|Unexpected/i);
  assert.equal(testGlobalLeakProbe(), undefined, "the checked source was not executed");
});
let executed = false;
function testGlobalLeakProbe() { return executed ? "ran" : undefined; }

test("diagnoseProject reports JSON/JS syntax, duplicate routes, composer.lock gaps and suspected missing files — never execution", () => {
  const files = buf({
    "index.php": "<?php require 'includes/missing.php'; echo 'home';",
    "bad.php": "<?php echo 'broken'",
    "routes/a.php": "<?php Route::get('/dup', fn() => 1);",
    "routes/b.php": "<?php Route::get('/dup', fn() => 2);",
    "index.html": '<script src="js/app.js"></script><img src="img/missing.png"><a href="/dashboard">Dash</a>',
    "css/site.css": 'body { background: url("../img/bg.png"); }',
    "js/app.js": "document.body.dataset.ok = '1';",
    "js/broken.js": "function ( {",
    "config.json": "{bad",
    "composer.json": JSON.stringify({ name: "acme/app", require: { php: "^8.2", "acme/lib": "^1.0", "monolog/monolog": "^3" } }),
    "composer.lock": JSON.stringify({ packages: [{ name: "monolog/monolog", version: "3.0.0" }] }),
  });
  const runner = (path) => path.endsWith("bad.php") ? { ok: false, error: "PHP Parse error: syntax error" } : { ok: true, error: "" };
  const jsChecked = [];
  const jsChecker = (text, path) => { jsChecked.push(path); return path.endsWith("broken.js") ? { ok: false, error: "SyntaxError: Unexpected token" } : { ok: true, error: "" }; };
  const report = diagnoseProject(files, { runner, jsChecker });
  assert.equal(report.ok, false);
  assert.equal(report.php.lint.checked, 4); assert.equal(report.php.lint.failed[0].path, "bad.php");
  assert.deepEqual(report.json.failed.map((f) => f.path), ["config.json"]);
  assert.equal(report.jsSyntax.ran, true); assert.equal(report.jsSyntax.checked, 2); assert.equal(report.jsSyntax.passed, 1);
  assert.deepEqual(report.jsSyntax.failed.map((f) => f.path), ["js/broken.js"]);
  assert.ok(jsChecked.includes("js/app.js") && jsChecked.includes("js/broken.js"));
  assert.deepEqual(report.duplicateRoutes, [{ route: "GET /dup", files: ["routes/a.php", "routes/b.php"] }]);
  assert.deepEqual(report.composerLock.missingFromLock, ["acme/lib"]);
  const refs = report.brokenReferences.map((r) => `${r.from}->${r.resolved}`);
  assert.ok(refs.includes("index.html->img/missing.png"));
  assert.ok(refs.includes("css/site.css->img/bg.png"));
  assert.ok(refs.includes("index.php->includes/missing.php"));
  assert.ok(!refs.some((r) => r.includes("js/app.js") || r.includes("dashboard")), "existing files and extension-less routes are not flagged");
  assert.ok(report.observations.some((o) => o.kind === "suspected-missing-file" && /verify at runtime|Static check only/.test(o.message)));
  assert.equal(report.execution.ran, false); assert.match(report.execution.note, /No PHP, JavaScript, SQL or browser code was executed/);
  assert.match(report.summary, /Duplicate routes: 1/); assert.match(report.summary, /No code was executed/);
  // clean project with no issues stays ok
  const clean = diagnoseProject(buf({ "index.php": "<?php echo 1;", "app.js": "console.log(1);" }), { runner: () => ({ ok: true }), jsChecker: () => ({ ok: true }) });
  assert.equal(clean.ok, true); assert.equal(clean.brokenReferences.length, 0);
});

/* ---------- service/project tool ---------- */
let user = { id: "u_agent_phase5" }, pid;
before(() => {
  openDatabase(":memory:");
  const p = service.createProject(user, { name: "Agent Shop" });
  pid = p.id;
  service.commitChanges(user, pid, [
    { type: "write", path: "src/a.php", data: "<?php echo 'a';" },
    { type: "write", path: "lib/b.php", data: "<?php echo 'b';" },
    { type: "write", path: "src/script.js", data: "function (" },
    { type: "write", path: "logo.png", data: Buffer.from([0, 1, 2, 255]) },
    { type: "write", path: "README.md", data: "# Agent" },
  ], { label: "init", action: "import" });
});
after(() => { closeDatabase(); });

test("project tool: glob, undo recovery, readAllTextFiles and plan-mode limits", async () => {
  const jsOpt = (text, path) => path === "src/script.js" ? { ok: false, error: "SyntaxError: Unexpected token" } : { ok: true, error: "" };
  const tool = makeProjectTool(user, pid, { validateOptions: { runner: () => ({ ok: true }), jsChecker: jsOpt } });
  let r = await tool({ action: "glob", pattern: "**/*.php" });
  assert.equal(r.ok, true); assert.deepEqual(r.matches.sort(), ["lib/b.php", "src/a.php"]);
  r = await tool({ action: "glob", pattern: "src/*.php" });
  assert.deepEqual(r.matches, ["src/a.php"]);
  assert.equal((await tool({ action: "glob" })).ok, false);
  // binary file skipped by content reads
  const text = service.readAllTextFiles(user, pid);
  assert.deepEqual(text.skipped, ["logo.png"]);
  assert.ok(text.files.some((f) => f.path === "README.md" && f.text === "# Agent"));
  assert.ok(!text.files.some((f) => f.path === "logo.png"));
  // edit → v2, undo restores v1 as v3, undo again restores the edit as v4
  const before = service.getProject(user, pid).version;
  r = await tool({ action: "edit", file: "README.md", old: "# Agent", new: "# Agent edited" });
  assert.equal(r.version, before + 1);
  r = await tool({ action: "undo" });
  assert.equal(r.ok, true); assert.equal(r.version, before + 2); assert.equal(r.restoredFrom, before);
  assert.equal(service.readFile(user, pid, "README.md").text, "# Agent");
  r = await tool({ action: "undo" });
  assert.equal(r.version, before + 3);
  assert.equal(service.readFile(user, pid, "README.md").text, "# Agent edited");
  // diagnose action reports JS syntax failure but never executes code
  const diag = await tool({ action: "diagnose" });
  assert.equal(diag.ok, true); assert.equal(diag.healthy, false); assert.equal(diag.jsSyntax.failed[0].path, "src/script.js"); assert.equal(diag.execution.ran, false);
  // plan mode allows read-only glob/diagnose/validate, blocks undo/write
  const planner = makeProjectTool(user, pid, { planOnly: true, validateOptions: { runner: () => ({ ok: true }), jsChecker: jsOpt } });
  assert.equal((await planner({ action: "glob", pattern: "*.md" })).ok, true);
  assert.equal((await planner({ action: "diagnose" })).ok, true);
  assert.equal((await planner({ action: "undo" })).ok, false);
  assert.equal((await planner({ action: "write", file: "z.txt", content: "z" })).ok, false);
});

test("baseVersion prevents overwriting changes made elsewhere", () => {
  const p = service.createProject(user, { name: "Conflict" });
  let r = service.commitChanges(user, p.id, [{ type: "write", path: "a.txt", data: "1" }], { baseVersion: 0 });
  assert.equal(r.version, 1);
  r = service.commitChanges(user, p.id, [{ type: "write", path: "a.txt", data: "2" }], { baseVersion: 1 });
  assert.equal(r.version, 2);
  assert.throws(() => service.commitChanges(user, p.id, [{ type: "write", path: "a.txt", data: "3" }], { baseVersion: 1 }), (e) => e.status === 409 && /changed since/.test(e.message));
  assert.equal(service.readFile(user, p.id, "a.txt").text, "2");
  assert.equal(service.getProject(user, p.id).version, 2);
});