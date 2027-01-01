// 3.15 Phase 2: shared project and file infrastructure — indexing, versions, quota, ownership, safe ZIP import/export.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "simrah-v3150-proj-"));
Object.assign(process.env, { DATA_DIR: dataDir, PROJECT_QUOTA_MB: "0.2", PORT: "0", HOST: "127.0.0.1" });

const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, closeDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const service = await import("../src/projects.js");
const { writeZip, crc32 } = await import("../src/zip.js");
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
  closeDatabase();
  rmSync(dataDir, { recursive: true, force: true });
});

const at = (path, data) => ({ path, data: Buffer.from(data) });

/* ---------- ZIP writer / hardened reader ---------- */
test("ZIP writer round-trips UTF-8 paths and content through the hardened reader", () => {
  const buf = writeZip([{ path: "src/app.php", data: "<?php echo 'héllo';" }, { path: "README.md", data: "# Demo" }]);
  const z = readZip(buf);
  assert.deepEqual(z.names.sort(), ["README.md", "src/app.php"]);
  assert.equal(z.text("src/app.php"), "<?php echo 'héllo';");
  assert.equal(crc32(Buffer.from("hello")), 0x3610a686);
});

/* ---------- indexing ---------- */
test("project indexing recognises PHP, Laravel, dependencies, entry points, routes, tests, docs, database and config", () => {
  const files = [
    ["composer.json", JSON.stringify({ require: { php: "^8.2", "laravel/framework": "^11.0", "guzzlehttp/guzzle": "^7.8" }, "require-dev": { "phpunit/phpunit": "^10" } })],
    ["artisan", "#!/usr/bin/env php\n"], ["public/index.php", "<?php require __DIR__.'/../vendor/autoload.php';"],
    ["routes/web.php", "Route::get('/login', [AuthController::class, 'show']);\nRoute::post('/login', [AuthController::class, 'login']);\n"],
    ["app/Http/Controllers/AuthController.php", "<?php class AuthController {}"],
    ["database/migrations/2026_01_01_create_users.php", "<?php return [];"],
    ["resources/views/login.blade.php", "<form></form>"],
    ["tests/Feature/LoginTest.php", "<?php class LoginTest {}"], ["phpunit.xml", "<phpunit/>"],
    ["README.md", "# Demo app"], [".env.example", "APP_KEY="],
  ].map(([path, data]) => at(path, data));
  const ix = service.buildIndex(files);
  assert.equal(ix.fileCount, files.length);
  assert.ok(ix.languages.some((l) => l.name === "php" && l.files >= 4));
  assert.ok(ix.frameworks.includes("Laravel") && ix.frameworks.includes("PHP"));
  assert.ok(ix.dependencies.some((d) => d.name === "laravel/framework" && d.source === "composer"));
  assert.ok(!ix.dependencies.some((d) => d.name === "php"));
  assert.ok(ix.entryPoints.includes("public/index.php") && ix.entryPoints.includes("artisan"));
  assert.equal(ix.routeCount, 2);
  assert.equal(ix.routeFiles[0].file, "routes/web.php");
  assert.ok(ix.database.some((p) => p.startsWith("database/migrations/")));
  assert.ok(ix.tests.includes("tests/Feature/LoginTest.php") && ix.tests.includes("phpunit.xml"));
  assert.ok(ix.docs.includes("README.md"));
  assert.ok(ix.configuration.includes("composer.json") && ix.configuration.includes(".env.example"));
  assert.ok(!JSON.stringify(ix).includes("APP_KEY"));
  assert.match(service.describeProject({ name: "Shop", description: "", fileCount: 3, bytes: 10, index: ix }), /Frameworks: Laravel/);
  const ci = service.buildIndex([at("application/config/config.php", "<?php"), at("system/core/CodeIgniter.php", "<?php")]);
  assert.ok(ci.frameworks.includes("CodeIgniter"));
  const wp = service.buildIndex([at("wp-config.php", "<?php"), at("wp-content/themes/a/style.css", "body{}")]);
  assert.ok(wp.frameworks.includes("WordPress"));
});

/* ---------- store, versions, diffs, restore, ownership ---------- */
test("projects store files privately, record versions, diff, rename, delete and restore", () => {
  const alice = { id: "u_unit_projects_a" }, bob = { id: "u_unit_projects_b" };
  const p = service.createProject(alice, { name: "Shop app", description: "PHP shop", conversationId: "conv_1", source: "chat" });
  assert.match(p.id, /^prj_[0-9a-f-]{36}$/); assert.equal(p.version, 0);
  assert.equal(p.conversationId, "conv_1"); assert.equal(p.source, "chat");
  const w1 = service.commitChanges(alice, p.id, [
    { type: "write", path: "public/index.php", data: "<?php echo 'home';" },
    { type: "write", path: "src/app.php", data: "<?php class App {}" },
    { type: "write", path: "README.md", data: "# Shop" },
  ], { label: "Initial files", action: "import" });
  assert.equal(w1.unchanged, false); assert.equal(w1.version, 1); assert.equal(w1.project.fileCount, 3);
  assert.ok(w1.project.index.entryPoints.includes("public/index.php"));
  assert.deepEqual(service.listFiles(alice, p.id).map((f) => f.path), ["README.md", "public/index.php", "src/app.php"]);
  assert.equal(service.readFile(alice, p.id, "src/app.php").text, "<?php class App {}");
  const same = service.commitChanges(alice, p.id, [{ type: "write", path: "README.md", data: "# Shop" }]);
  assert.equal(same.unchanged, true); assert.equal(same.version, 1, "saving identical content does not create a version");
  const w2 = service.commitChanges(alice, p.id, [
    { type: "rename", from: "src/app.php", to: "src/main.php" },
    { type: "write", path: "README.md", data: "# Shop — updated" },
    { type: "delete", path: "public/index.php" },
    { type: "write", path: "tests/AppTest.php", data: "<?php class AppTest {}" },
  ], { label: "Rename and tidy", action: "save" });
  assert.equal(w2.version, 2);
  const diff = service.versionChanges(alice, p.id, 1, 2);
  assert.deepEqual(diff.added, ["src/main.php", "tests/AppTest.php"]);
  assert.deepEqual(diff.modified, ["README.md"]);
  assert.deepEqual(diff.removed, ["public/index.php", "src/app.php"]);
  assert.equal(service.readFile(alice, p.id, "README.md").text, "# Shop — updated");
  assert.equal(service.readFile(alice, p.id, "src/app.php", { version: 1 }).text, "<?php class App {}");
  const restored = service.restoreVersion(alice, p.id, 1);
  assert.equal(restored.version, 3); assert.equal(restored.versionInfo.action, "restore");
  assert.deepEqual(service.listFiles(alice, p.id).map((f) => f.path), ["README.md", "public/index.php", "src/app.php"]);
  assert.equal(service.readFile(alice, p.id, "README.md").text, "# Shop");
  assert.deepEqual(service.listVersions(alice, p.id).map((v) => v.version), [3, 2, 1]);
  // ownership: another person sees nothing and cannot read, edit or export it
  assert.throws(() => service.getProject(bob, p.id), /Project not found/);
  assert.throws(() => service.readFile(bob, p.id, "README.md"), /Project not found/);
  assert.throws(() => service.commitChanges(bob, p.id, [{ type: "write", path: "x.txt", data: "x" }]), /Project not found/);
  assert.throws(() => service.buildArchive(bob, p.id), /Project not found/);
  assert.equal(service.listProjects(bob).length, 0);
});

test("invalid paths, secrets and ignored folders are refused, and failed multi-file changes roll back", () => {
  const u = { id: "u_unit_validation" };
  const p = service.createProject(u, { name: "Safe" });
  assert.equal(service.commitChanges(u, p.id, [{ type: "write", path: "src/index.js", data: "console.log(1)" }]).version, 1);
  for (const bad of ["../x.txt", "/etc/passwd", "a/../../b", "a/./b", "", "C:\\secret.txt", "a\0b"]) {
    assert.throws(() => service.commitChanges(u, p.id, [{ type: "write", path: bad, data: "x" }]), /path|allowed|valid/i, bad);
  }
  assert.throws(() => service.commitChanges(u, p.id, [{ type: "write", path: ".env", data: "API_KEY=secret" }]), /Secret files/);
  assert.throws(() => service.commitChanges(u, p.id, [{ type: "write", path: "config/server.key", data: "PRIVATE" }]), /Secret files/);
  assert.throws(() => service.commitChanges(u, p.id, [{ type: "write", path: "node_modules/x/index.js", data: "x" }]), /isn't kept/);
  assert.throws(() => service.commitChanges(u, p.id, [
    { type: "write", path: "ok.txt", data: "fine" },
    { type: "write", path: "src/index.js", data: "changed" },
    { type: "delete", path: "missing.txt" },
  ]), /isn't in this project/);
  assert.equal(service.readFile(u, p.id, "src/index.js").text, "console.log(1)");
  assert.deepEqual(service.listFiles(u, p.id).map((f) => f.path), ["src/index.js"]);
  assert.equal(service.listVersions(u, p.id).length, 1);
});

test("project quota is enforced atomically across a user's projects", () => {
  const q = { id: "u_unit_quota" };
  const p = service.createProject(q, { name: "Big" });
  assert.ok(service.LIMITS.userBytes > 100_000 && service.LIMITS.userBytes < 300_000, `quota bytes ${service.LIMITS.userBytes}`);
  const big = "a".repeat(150_000);
  assert.equal(service.commitChanges(q, p.id, [{ type: "write", path: "one.txt", data: big }]).version, 1);
  assert.throws(() => service.commitChanges(q, p.id, [{ type: "write", path: "two.txt", data: "b".repeat(100_000) }]), (e) => e.status === 413 && /storage is full/.test(e.message));
  assert.equal(service.listVersions(q, p.id).length, 1);
  assert.deepEqual(service.listFiles(q, p.id).map((f) => f.path), ["one.txt"]);
  const p2 = service.createProject(q, { name: "Second" });
  assert.throws(() => service.commitChanges(q, p2.id, [{ type: "write", path: "x.txt", data: big }]), /storage is full/);
});

test("version history keeps the latest 50 and cleanup removes orphaned rows", () => {
  const u = { id: "u_unit_versions" }, p = service.createProject(u, { name: "Many" });
  for (let i = 1; i <= 52; i++) service.commitChanges(u, p.id, [{ type: "write", path: "counter.txt", data: `v${i}` }], { label: `Edit ${i}` });
  const versions = service.listVersions(u, p.id);
  assert.equal(versions.length, 50); assert.equal(versions[0].version, 52); assert.equal(versions.at(-1).version, 3);
  assert.equal(service.readFile(u, p.id, "counter.txt").text, "v52");
  assert.equal(service.readFile(u, p.id, "counter.txt", { version: 52 }).text, "v52");
  assert.throws(() => service.readFile(u, p.id, "counter.txt", { version: 1 }), /isn't in its history/);
  db.run("INSERT INTO project_files (project_id,path,user_id,content,size,sha256,is_text,language,updated_at) VALUES ('prj_00000000-0000-0000-0000-000000000000','x.txt','ghost',?,1,'','1','text',?)", Buffer.from("x"), new Date().toISOString());
  assert.ok(service.cleanupOrphans().files >= 1);
});

/* ---------- ZIP import/export security ---------- */
test("ZIP import extracts safely, strips a wrapper folder, and skips secrets and junk", () => {
  const u = { id: "u_unit_zip" };
  const zip = writeZip([
    { path: "my-app/index.php", data: "<?php echo 'hello';" },
    { path: "my-app/routes/web.php", data: "Route::get('/home', fn() => 'ok');" },
    { path: "my-app/composer.json", data: JSON.stringify({ require: { "laravel/framework": "^11.0" } }) },
    { path: "my-app/.env", data: "APP_KEY=super-secret-value\nAPI_TOKEN=abc" },
    { path: "my-app/config/.env.example", data: "APP_KEY=\n" },
    { path: "my-app/node_modules/lib/index.js", data: "module.exports = 1;" },
    { path: "my-app/storage/app.key", data: "-----BEGIN PRIVATE KEY-----" },
  ]);
  const res = service.importArchive(u, { zip, name: "", conversationId: "conv_zip", source: "chat" });
  assert.equal(res.unchanged, false); assert.equal(res.version, 1);
  assert.equal(res.project.name, "my-app"); assert.equal(res.project.conversationId, "conv_zip"); assert.equal(res.project.source, "chat");
  assert.deepEqual(service.listFiles(u, res.project.id).map((f) => f.path), ["composer.json", "config/.env.example", "index.php", "routes/web.php"]);
  assert.ok(res.skipped.some((s) => s.path === ".env" && s.reason === "secret"));
  assert.ok(res.skipped.some((s) => s.path === "storage/app.key" && s.reason === "secret"));
  assert.ok(res.skipped.some((s) => s.path === "node_modules/lib/index.js" && s.reason === "ignored"));
  assert.ok(res.project.index.frameworks.includes("Laravel"));
  assert.equal(res.project.index.routeCount, 1);
  assert.throws(() => service.readFile(u, res.project.id, ".env"), /Secret files/);
  const stored = db.all("SELECT content FROM project_files WHERE project_id=?", res.project.id).map((r) => Buffer.from(r.content).toString("utf8")).join("\n");
  assert.ok(!/super-secret-value|API_TOKEN|PRIVATE KEY/.test(stored));
  const a = service.buildArchive(u, res.project.id);
  assert.equal(a.filename, "my-app.zip"); assert.equal(a.fileCount, 4);
  const z = readZip(a.buffer);
  assert.deepEqual(z.names.sort(), ["composer.json", "config/.env.example", "index.php", "routes/web.php"]);
  assert.match(z.text("index.php"), /hello/);
  // importing into the same project merges and records another version
  const more = service.importArchive(u, { zip: writeZip([{ path: "extra/readme.txt", data: "more" }]), projectId: res.project.id });
  assert.equal(more.version, 2);
  assert.ok(service.listFiles(u, res.project.id).some((f) => f.path === "extra/readme.txt"));
});

test("unsafe archives are rejected: traversal, duplicates, links, zip bombs and empty archives", () => {
  const u = { id: "u_unit_unsafe" };
  assert.throws(() => service.extractZip(writeZip([{ path: "../evil.txt", data: "x" }])), /unsafe file path/);
  assert.throws(() => service.extractZip(writeZip([{ path: "pkg/../evil.txt", data: "x" }])), /unsafe file path/);
  assert.throws(() => service.extractZip(writeZip([{ path: "pkg/a.txt", data: "1" }, { path: "pkg/a.txt", data: "2" }])), /duplicate|same file path twice/i);
  assert.throws(() => service.extractZip(writeZip([])), /no files/);
  assert.throws(() => service.extractZip(Buffer.from("not a zip")), /readable ZIP/);
  const link = writeZip([{ path: "pkg/link.txt", data: "target" }]);
  const cd = link.readUInt32LE(link.length - 22 + 16);
  link.writeUInt16LE(3 << 8, cd + 4);
  link.writeUInt32LE((0o120777 << 16) >>> 0, cd + 38);
  assert.throws(() => service.extractZip(link), /link/i);
  const bomb = writeZip([{ path: "pkg/huge.txt", data: "tiny" }]);
  const cd1 = bomb.readUInt32LE(bomb.length - 22 + 16);
  bomb.writeUInt32LE(11 * 1024 * 1024, cd1 + 24);
  assert.throws(() => service.extractZip(bomb), /too large|unpacks/);
  assert.equal(service.listProjects(u).length, 0);
});

/* ---------- HTTP routes ---------- */
async function person() {
  let cookie = "";
  const call = async (method, path, body, opts = {}) => {
    const headers = { origin: base, ...(cookie ? { cookie } : {}) };
    let payload;
    if (opts.raw) { headers["content-type"] = opts.type || "application/zip"; payload = opts.raw; }
    else if (body !== undefined) { headers["content-type"] = "application/json"; payload = JSON.stringify(body); }
    const res = await fetch(base + path, { method, headers, body: payload });
    const setc = res.headers.get("set-cookie"); if (setc) cookie = setc.split(";")[0];
    const type = res.headers.get("content-type") || "";
    const data = opts.binary ? Buffer.from(await res.arrayBuffer()) : type.includes("application/json") ? await res.json() : await res.text();
    return { status: res.status, data, headers: res.headers };
  };
  db.run("DELETE FROM auth_attempts");
  const email = `p${Date.now()}${Math.random().toString(16).slice(2, 8)}@example.com`;
  const r = await call("POST", "/api/auth/signup", { email, name: "Project Person", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const id = db.get("SELECT id FROM users WHERE email=?", email).id;
  return { call, id, email };
}

test("HTTP project routes enforce authentication and ownership, import, edit, download and clean up", async () => {
  const alice = await person(), bob = await person();
  assert.equal((await fetch(base + "/api/projects")).status, 401);
  let r = await alice.call("POST", "/api/projects", { name: "Chat app", conversationId: "c-http" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const pid = r.data.project.id;
  r = await alice.call("PUT", `/api/projects/${pid}/file`, { path: "index.php", content: "<?php echo 'v1';", label: "first" });
  assert.equal(r.status, 200); assert.equal(r.data.version, 1); assert.equal(r.data.file.text, "<?php echo 'v1';");
  r = await alice.call("POST", `/api/projects/${pid}/changes`, { label: "two files", changes: [{ path: "index.php", content: "<?php echo 'v2';" }, { path: "README.md", content: "# App" }] });
  assert.equal(r.status, 200); assert.equal(r.data.version, 2);
  r = await alice.call("GET", `/api/projects/${pid}`);
  assert.equal(r.data.project.version, 2); assert.equal(r.data.files.length, 2); assert.equal(r.data.versions.length, 2);
  r = await alice.call("GET", `/api/projects/${pid}/file?path=index.php&version=1`);
  assert.equal(r.data.file.text, "<?php echo 'v1';");
  r = await alice.call("GET", `/api/projects/${pid}/diff?from=1&to=2`);
  assert.deepEqual(r.data.modified, ["index.php"]); assert.deepEqual(r.data.added, ["README.md"]);
  r = await alice.call("GET", `/api/projects/${pid}/context?q=index`);
  assert.ok(r.data.files.some((f) => f.path === "index.php")); assert.match(r.data.summary, /Project: Chat app/);
  r = await alice.call("POST", `/api/projects/${pid}/rename`, { from: "README.md", to: "docs/README.md" });
  assert.equal(r.data.version, 3);
  r = await alice.call("POST", `/api/projects/${pid}/restore`, { version: 2 });
  assert.equal(r.data.version, 4);
  r = await alice.call("GET", `/api/projects/${pid}/archive`, undefined, { binary: true });
  assert.equal(r.status, 200); assert.equal(r.headers.get("content-type"), "application/zip");
  assert.match(r.headers.get("content-disposition"), /attachment/);
  const z = readZip(r.data); assert.deepEqual(z.names.sort(), ["README.md", "index.php"]);
  r = await alice.call("GET", `/api/projects/${pid}/file?path=index.php&download=1`, undefined, { binary: true });
  assert.equal(r.data.toString("utf8"), "<?php echo 'v2';");
  assert.match(r.headers.get("content-disposition"), /attachment/);
  // bob cannot read, edit, export or delete alice's project
  for (const [method, path, body, opts] of [
    ["GET", `/api/projects/${pid}`], ["GET", `/api/projects/${pid}/file?path=index.php`], ["GET", `/api/projects/${pid}/archive`, undefined, { binary: true }],
    ["PUT", `/api/projects/${pid}/file`, { path: "hack.php", content: "<?php" }], ["DELETE", `/api/projects/${pid}`],
    ["POST", `/api/projects/${pid}/restore`, { version: 1 }], ["GET", `/api/projects/${pid}/audit`],
  ]) {
    r = await bob.call(method, path, body, opts);
    assert.equal(r.status, 404, `${method} ${path}`);
  }
  assert.equal((await alice.call("GET", `/api/projects/${pid}`)).data.project.version, 4);
  // raw ZIP import via HTTP with name and conversation
  const zip = writeZip([{ path: "site/index.php", data: "<?php echo 'zip';" }, { path: "site/.env", data: "SECRET=1" }]);
  r = await alice.call("POST", "/api/projects/import?name=Imported&conversation=conv-h", undefined, { raw: zip, type: "application/zip" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.project.name, "Imported"); assert.equal(r.data.project.conversationId, "conv-h");
  assert.deepEqual(r.data.imported, ["index.php"]); assert.equal(r.data.skipped[0].path, ".env");
  const pid2 = r.data.project.id;
  r = await alice.call("GET", "/api/projects");
  assert.ok(r.data.projects.some((p) => p.id === pid2)); assert.ok(r.data.usage.bytes > 0);
  r = await alice.call("DELETE", `/api/projects/${pid2}`);
  assert.equal(r.status, 200); assert.equal(r.data.deleted.files, 1);
  assert.equal(db.get("SELECT COUNT(*) AS n FROM project_files WHERE project_id=?", pid2).n, 0);
  assert.equal(db.get("SELECT COUNT(*) AS n FROM project_versions WHERE project_id=?", pid2).n, 0);
  assert.equal((await alice.call("GET", `/api/projects/${pid2}`)).status, 404);
  r = await alice.call("GET", `/api/projects/${pid}/audit`);
  assert.ok(r.data.audit.some((a) => a.action === "project.create") && r.data.audit.some((a) => a.action === "project.export"));
  assert.ok(!JSON.stringify(r.data.audit).includes("echo 'v2'"), "audit carries metadata, not file contents");
});