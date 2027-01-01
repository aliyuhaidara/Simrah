// 3.15 Phase 4: first-class PHP support — detection/indexing, PHP analysis and honest static-only validation.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { openDatabase, closeDatabase } from "../src/db.js";
const service = await import("../src/projects.js");
const { buildPhpIndex, phpGuidance, validatePhp, lintPhpSource, findPhpBin } = await import("../src/php.js");
const { makeProjectTool, validateProject, projectBrief } = await import("../src/projectAgent.js");

const php = (files) => Object.entries(files).map(([path, text]) => ({ path, data: Buffer.from(text) }));

/* ---------- detection representative PHP projects ---------- */
test("PHP detection: plain PHP, PHP/MySQL CRUD, REST API and authentication app", () => {
  const plain = service.buildIndex(php({
    "index.php": "<?php require 'includes/db.php'; echo 'home';",
    "includes/db.php": "<?php $pdo = new PDO('mysql:host=localhost;dbname=shop', $user, $pass);",
    "login.php": "<?php $pdo = new PDO($dsn); session_start(); if (password_verify($pass, $hash)) { $_SESSION['user'] = $id; }",
  }));
  assert.ok(plain.frameworks.includes("PHP"));
  assert.equal(plain.php.phpFiles, 3);
  assert.ok(plain.php.databaseAccess.some((d) => d.kind === "pdo"));
  assert.ok(plain.php.databaseAccess.find((d) => d.kind === "pdo").files >= 2);

  const crud = buildPhpIndex(php({
    "items.php": "<?php $conn = new mysqli($host, $u, $p, 'shop'); $r = $conn->query('SELECT * FROM items');",
    "edit.php": "<?php $conn = new mysqli($host, $u, $p, 'shop'); $conn->query(\"UPDATE items SET name='x' WHERE id=1\");",
  }));
  assert.ok(crud.databaseAccess.some((d) => d.kind === "mysqli" && d.files === 2));

  const rest = buildPhpIndex(php({
    "api/index.php": "<?php header('Content-Type: application/json'); $pdo = new PDO($dsn); echo json_encode($pdo->query('SELECT 1')->fetchAll());",
    "api/users.php": "<?php switch ($_SERVER['REQUEST_METHOD']) { case 'GET': echo '[]'; break; case 'POST': echo '{}'; break; }",
  }));
  assert.ok(rest.phpFiles >= 2); assert.ok(rest.databaseAccess.some((d) => d.kind === "pdo"));
});

test("PHP detection: Composer app, Laravel, CodeIgniter with routes/controllers/models/views/db/configs", () => {
  const composer = service.buildIndex(php({
    "composer.json": JSON.stringify({ name: "acme/app", require: { php: "^8.2", "monolog/monolog": "^3.0" }, scripts: { test: "phpunit" } }),
    "src/App.php": "<?php namespace Acme; class App {}",
    "src/Database.php": "<?php $pdo = new PDO($dsn);",
  }));
  assert.equal(composer.php.composer.name, "acme/app");
  assert.equal(composer.php.composer.testScript, "phpunit");
  assert.equal(composer.php.version, "^8.2");
  assert.ok(composer.dependencies.some((d) => d.name === "monolog/monolog"));

  const laravel = service.buildIndex(php({
    "composer.json": JSON.stringify({ name: "acme/shop", require: { php: "^8.2", "laravel/framework": "^11.0" }, "require-dev": { "phpunit/phpunit": "^10" } }),
    "artisan": "#!/usr/bin/env php",
    "app/Http/Controllers/AuthController.php": "<?php class AuthController {}",
    "app/Http/Controllers/ItemController.php": "<?php class ItemController {}",
    "app/Models/User.php": "<?php class User {}",
    "app/Models/Item.php": "<?php class Item {}",
    "routes/web.php": "Route::get('/login', [AuthController::class, 'show']);\nRoute::post('/login', [AuthController::class, 'login']);\nRoute::resource('/items', ItemController::class);",
    "routes/api.php": "Route::get('/users', [UserController::class, 'index']);\nRoute::post('/users', [UserController::class, 'store']);",
    "database/migrations/2026_01_01_create_users.php": "<?php return [];",
    "config/app.php": "<?php return [];",
    "resources/views/login.blade.php": "<form></form>",
    "phpunit.xml": "<phpunit/>", "phpstan.neon": "parameters: {}",
    "tests/Feature/LoginTest.php": "<?php class LoginTest {}",
  }));
  assert.ok(laravel.frameworks.includes("Laravel"));
  assert.equal(laravel.php.phpFiles >= 6, true);
  assert.ok(laravel.php.controllers.includes("app/Http/Controllers/AuthController.php"));
  assert.ok(laravel.php.models.includes("app/Models/User.php"));
  assert.ok(laravel.php.views.includes("resources/views/login.blade.php"));
  assert.ok(laravel.php.migrations.includes("database/migrations/2026_01_01_create_users.php"));
  assert.ok(laravel.php.routes.some((r) => r.method === "GET" && r.path === "/login" && r.file === "routes/web.php"));
  assert.ok(laravel.php.routes.some((r) => r.method === "POST" && r.path === "/users" && r.file === "routes/api.php"));
  assert.ok(laravel.php.routes.some((r) => r.method === "RESOURCE" && r.path === "/items"));
  assert.ok(laravel.php.analyzers.phpunit.includes("phpunit.xml"));
  assert.ok(laravel.php.analyzers.phpstan.includes("phpstan.neon"));
  const desc = service.describeProject({ name: "Shop", description: "", fileCount: 10, bytes: 100, index: laravel });
  assert.match(desc, /PHP: /); assert.match(desc, /PHP routes: GET \/login/); assert.match(desc, /PHP controllers: app\/Http\/Controllers\/AuthController\.php/);
  assert.match(desc, /Migrations: database\/migrations\//);
  const guide = phpGuidance(laravel.php);
  assert.match(guide, /Laravel/); assert.match(guide, /validate action/); assert.match(guide, /NOT executed/);

  const ci = service.buildIndex(php({
    "application/config/config.php": "<?php $config = [];",
    "application/config/routes.php": "<?php $routes->get('home', 'Home::index');",
    "application/controllers/Home.php": "<?php class Home extends CI_Controller {}",
    "application/models/User_model.php": "<?php class User_model extends CI_Model {}",
    "application/views/home.php": "<h1>Home</h1>",
    "system/core/CodeIgniter.php": "<?php class CI_Controller {}",
  }));
  assert.ok(ci.frameworks.includes("CodeIgniter"));
  assert.ok(ci.php.controllers.includes("application/controllers/Home.php"));
  assert.ok(ci.php.models.includes("application/models/User_model.php"));
  assert.ok(ci.php.views.includes("application/views/home.php"));
  assert.ok(ci.php.config.includes("application/config/config.php"));
  assert.ok(ci.php.routes.some((r) => r.method === "GET" && r.path === "home"));
});

/* ---------- validation: static only, honest limits ---------- */
test("PHP validation with an injected linter: lint results, composer, tool configs, tests never run", () => {
  const files = php({
    "good.php": "<?php echo 'ok';",
    "bad.php": "<?php echo 'unterminated",
    "resources/views/x.blade.php": "@if(true) x @endif",
    "composer.json": JSON.stringify({ name: "acme/app", require: { php: "^8.2" }, scripts: { test: "phpunit" } }),
    "composer.lock": JSON.stringify({ packages: [{ name: "a/b", version: "1.0.0" }] }),
    "phpunit.xml": "<phpunit/>", "phpstan.neon": "parameters: {}", "psalm.xml": "<psalm/>", "phpcs.xml": "<ruleset/>",
    "tests/GoodTest.php": "<?php class GoodTest {}",
  });
  const seen = [];
  const runner = (path, text) => { seen.push(path); return path.endsWith("bad.php") ? { ok: false, error: "PHP Parse error: syntax error, unexpected end of file" } : { ok: true, error: "" }; };
  const report = validatePhp(files, { runner });
  assert.equal(report.ok, false);
  assert.equal(report.lint.ran, true); assert.equal(report.lint.checked, 3); assert.equal(report.lint.passed, 2);
  assert.equal(report.lint.failed.length, 1); assert.equal(report.lint.failed[0].path, "bad.php");
  assert.match(report.lint.failed[0].error, /Parse error/);
  assert.ok(!seen.some((p) => p.endsWith(".blade.php")), "Blade templates are not passed to php -l");
  assert.equal(report.composer.valid, true); assert.equal(report.composer.name, "acme/app"); assert.equal(report.composer.requirePhp, "^8.2");
  assert.equal(report.composer.packages, 1); assert.equal(report.composer.lockValid, true);
  for (const tool of ["phpunit", "phpstan", "psalm", "phpcs"]) assert.ok(report.tools.detected.includes(tool), tool);
  assert.deepEqual(report.tools.ran, []); assert.match(report.tools.notRun, /not executed/);
  assert.equal(report.tests.configured, true); assert.equal(report.tests.run, false);
  assert.match(report.tests.reason, /never run|not executed/i);
  assert.equal(report.execution.ran, false); assert.match(report.execution.note, /No uploaded PHP code was executed/);
  assert.equal(report.dependencies.vulnerabilityCheck.ran, false);
  assert.match(report.summary, /2 passed, 1 failed/); assert.match(report.summary, /NOT run/);
  assert.ok(!JSON.stringify(report).includes("unterminated"), "validation summary/output never carries source code");
});

test("PHP validation reports missing PHP CLI honestly, composer problems, PHP 7 advice and static observations", () => {
  const noBin = validatePhp(php({ "index.php": "<?php echo 1;" }), { phpBin: null });
  assert.equal(noBin.ok, true); assert.equal(noBin.lint.ran, false);
  assert.match(noBin.lint.reason, /switched off/);
  assert.equal(noBin.execution.ran, false);

  const badComposer = validatePhp(php({
    "index.php": "<?php shell_exec('ls'); eval('1;');",
    "composer.json": "{not json",
    "composer.lock": "nope",
  }), { phpBin: null });
  assert.equal(badComposer.ok, false);
  assert.ok(badComposer.issues.some((i) => /composer\.json isn't valid JSON/.test(i)));
  assert.ok(badComposer.issues.some((i) => /composer\.lock isn't valid JSON/.test(i)));
  assert.equal(badComposer.composer.valid, false);
  assert.ok(badComposer.observations.some((o) => /shell_exec\(\)/.test(o.message)) && badComposer.observations.some((o) => /eval\(\)/.test(o.message)));

  const php7 = validatePhp(php({ "index.php": "<?php echo 1;", "composer.json": JSON.stringify({ name: "a/b", require: { php: "^7.4" } }) }), { phpBin: null });
  assert.ok(php7.warnings.some((w) => /PHP 8\.0–8\.4/.test(w)));
  assert.equal(php7.composer.requirePhp, "^7.4");

  let calls = 0;
  const limited = validatePhp(php({ "a.php": "<?php", "b.php": "<?php", "c.php": "<?php" }), { maxLintFiles: 1, runner: () => { calls++; return { ok: true }; } });
  assert.equal(calls, 1); assert.equal(limited.lint.checked, 1); assert.equal(limited.lint.omitted, 2);

  const none = validatePhp(php({ "README.md": "# no php" }), { phpBin: null });
  assert.equal(none.ok, true); assert.equal(none.php, null); assert.match(none.lint.reason, /No PHP files/);
  assert.deepEqual(lintPhpSource("<?php", { bin: null }), { ok: null, error: "PHP CLI not available." });
});

// Real `php -l` only runs where a PHP CLI exists (this Windows test machine has none; CI/Linux may).
test("PHP lint parses real files when a PHP CLI is installed", { skip: !findPhpBin() }, () => {
  const ok = lintPhpSource("<?php echo 1;", { bin: findPhpBin() });
  assert.equal(ok.ok, true);
  const bad = lintPhpSource("<?php echo (", { bin: findPhpBin() });
  assert.equal(bad.ok, false); assert.match(bad.error, /error|parse/i);
});

/* ---------- project service/tool/API integration ---------- */
let user = { id: "u_php_tool" }, pid;
before(() => {
  openDatabase(":memory:");
  const p = service.createProject(user, { name: "PHP Shop" });
  pid = p.id;
  service.commitChanges(user, pid, [
    { type: "write", path: "composer.json", data: JSON.stringify({ name: "acme/shop", require: { php: "^8.2", "laravel/framework": "^11.0" } }) },
    { type: "write", path: "routes/web.php", data: "Route::get('/login', fn() => 'login');" },
    { type: "write", path: "app/Http/Controllers/AuthController.php", data: "<?php class AuthController {}" },
    { type: "write", path: "phpunit.xml", data: "<phpunit/>" },
  ], { label: "php fixture", action: "import" });
});
after(() => { closeDatabase(); });

test("project tool validate action and project brief carry PHP metadata; plan mode still allows validate only", async () => {
  assert.equal(service.getProject(user, pid).index.php.frameworks.includes("Laravel"), true);
  const brief = projectBrief(user, pid, { query: "login" });
  assert.match(brief.text, /PHP GUIDANCE: This project is Laravel/);
  assert.match(brief.text, /validate action/);
  const runner = (path) => ({ ok: true, error: "", path });
  const tool = makeProjectTool(user, pid, { validateOptions: { runner } });
  const r = await tool({ action: "validate" });
  assert.equal(r.ok, true);
  assert.equal(r.lint.ran, true); assert.equal(r.lint.checked, 2); assert.equal(r.lint.passed, 2);
  assert.equal(r.execution.ran, false); assert.equal(r.tests.run, false);
  assert.equal(r.php.frameworks.includes("Laravel"), true);
  const planner = makeProjectTool(user, pid, { planOnly: true, validateOptions: { runner } });
  assert.equal((await planner({ action: "validate" })).ok, true);
  const blocked = await planner({ action: "write", file: "x.php", content: "<?php" });
  assert.equal(blocked.ok, false); assert.match(blocked.error, /Plan mode/);
  const direct = validateProject(user, pid, { runner });
  assert.equal(direct.lint.passed, 2);
});