// v3.15 PHP support: project analysis metadata and static validation.
// Uploaded PHP is never executed in the app process. Syntax checking uses `php -l` (parse only) in a separate child
// process with php.ini disabled, a timeout and a clean environment, and only when a PHP CLI is actually available.
// PHPUnit/PHPStan/Psalm/PHP_CodeSniffer are detected but not executed; the report says plainly what was checked.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const clip = (v, n) => String(v ?? "").slice(0, n);
const isBlade = (p) => /\.blade\.php$/i.test(String(p || ""));
const isPhp = (p) => /\.(?:php|phtml)$/i.test(String(p || ""));
const bufOf = (e) => (Buffer.isBuffer(e?.data) ? e.data : e?.data instanceof Uint8Array ? Buffer.from(e.data) : Buffer.from(String(e?.text ?? e?.data ?? ""), "utf8"));
const textOf = (e, cap = 512 * 1024) => {
  if (typeof e?.text === "string" && !e.data) return e.text;
  const b = bufOf(e); if (b.length > cap || b.includes(0)) return null;
  return b.toString("utf8");
};

const PHP_FRAMEWORKS = ["Laravel", "Symfony", "CodeIgniter", "WordPress", "Slim", "CakePHP", "PHP"];
const ROUTE_PATTERNS = [
  { re: /Route\s*::\s*(get|post|put|patch|delete|any|options|match|resource|apiResource)\s*\(\s*(['"])([^'"]+)\2/gi, method: 1, url: 3 },
  { re: /#\[\s*Route\s*\(\s*(['"])([^'"]+)\1[^\]]*\]/gi, method: null, url: 2, fixed: "ROUTE" },
  { re: /\$(?:router|app|routes)\s*->\s*(get|post|put|patch|delete|any|options|match|resource)\s*\(\s*(['"])([^'"]+)\2/gi, method: 1, url: 3 },
];

/** Metadata about PHP files (frameworks, controllers, models, routes, database access, configs). Pure; no fs or exec. */
export function buildPhpIndex(files, { frameworks = [] } = {}) {
  const list = (Array.isArray(files) ? files : []).map((e) => ({ path: String(e?.path || ""), data: bufOf(e), text: typeof e?.text === "string" && !e?.data ? e.text : undefined })).filter((e) => e.path);
  const paths = list.map((e) => e.path).sort();
  const phpPaths = paths.filter(isPhp), bladePaths = paths.filter(isBlade);
  if (!phpPaths.length && !bladePaths.length) return null;
  const controllers = [], models = [], views = [...bladePaths], migrations = [], config = [];
  for (const p of paths) {
    if (isPhp(p) && /(^|\/)(?:controllers?|http\/controllers|models?|entities|repositories|eloquent)(\/|$)/i.test(p)) {
      if (/controllers?|http\/controllers/i.test(p)) controllers.push(p); else models.push(p);
    }
    if (/^(?:database\/migrations|migrations)\//i.test(p)) migrations.push(p);
    if (/^config\//i.test(p) || /^application\/config\//i.test(p) || /\.config\.php$/i.test(p)) config.push(p);
    if (isPhp(p) && !isBlade(p) && /(^|\/)(?:views|templates)\/[^/]+\.php$/i.test(p)) views.push(p);
  }
  const routes = []; let scanned = 0;
  const access = { pdo: 0, mysqli: 0, mysql: 0, wpdb: 0, sqlite: 0 }, risky = new Map();
  for (const e of list) {
    if (!isPhp(e.path)) continue;
    const t = textOf(e); if (t == null) continue;
    if (scanned >= 300) break;
    scanned++;
    if (!isBlade(e.path)) {
      for (const pat of ROUTE_PATTERNS) {
        pat.re.lastIndex = 0; let m;
        while ((m = pat.re.exec(t)) && routes.length < 100) {
          const method = pat.fixed || String(m[pat.method] || "GET").toUpperCase(), path = clip(m[pat.url], 200);
          if (path && !routes.some((r) => r.file === e.path && r.method === method && r.path === path)) routes.push({ method, path, file: e.path });
        }
      }
    }
    if (/\bnew\s+PDO\s*\(|\bPDO\s*::/.test(t)) access.pdo++;
    if (/\bmysqli_|\bnew\s+mysqli\b|\bmysqli\s*::/.test(t)) access.mysqli++;
    if (/\bmysql_(?:connect|query|fetch|result|escape)/.test(t)) access.mysql++;
    if (/\$wpdb\b/.test(t)) access.wpdb++;
    if (/\bSQLite3\b/.test(t)) access.sqlite++;
    for (const fn of ["eval", "exec", "shell_exec", "system", "passthru", "proc_open", "popen"]) {
      const c = (t.match(new RegExp(`\\b${fn}\\s*\\(`, "g")) || []).length; if (c) risky.set(fn, (risky.get(fn) || 0) + c);
    }
  }
  const found = (re) => paths.filter((p) => re.test(p)).slice(0, 50);
  let composer = null; const ce = list.find((e) => e.path === "composer.json");
  if (ce) { const t = textOf(ce, 1024 * 1024); if (t != null) { try { const j = JSON.parse(t); composer = j && typeof j === "object" && !Array.isArray(j) ? j : null; } catch { composer = null; } } }
  const reqPhp = composer ? (typeof composer.require?.php === "string" ? composer.require.php : typeof composer.config?.platform?.php === "string" ? composer.config.platform.php : "") : "";
  const requires = Object.keys(composer?.require && typeof composer.require === "object" ? composer.require : {}).map((n) => n.toLowerCase());
  const pathHas = (re) => paths.some((p) => re.test(p));
  const fw = new Set(PHP_FRAMEWORKS.filter((f) => f !== "PHP" && frameworks.includes(f)));
  if (requires.includes("laravel/framework") || paths.includes("artisan")) fw.add("Laravel");
  if (requires.some((n) => n.startsWith("symfony/")) || paths.includes("bin/console")) fw.add("Symfony");
  if (requires.includes("codeigniter4/framework") || (pathHas(/^application\/config\//i) && pathHas(/^system\/core\//i))) fw.add("CodeIgniter");
  if (paths.includes("wp-config.php") || pathHas(/^wp-content\//i)) fw.add("WordPress");
  if (requires.includes("slim/slim")) fw.add("Slim");
  if (requires.includes("cakephp/cakephp")) fw.add("CakePHP");
  fw.add("PHP");
  return {
    phpFiles: phpPaths.length, bladeFiles: bladePaths.length, frameworks: [...fw], version: clip(reqPhp, 40),
    composer: composer ? { name: clip(composer.name, 80), testScript: typeof composer.scripts?.test === "string" ? clip(composer.scripts.test, 120) : "" } : null,
    controllers: controllers.slice(0, 80), models: models.slice(0, 80), views: views.slice(0, 80),
    migrations: migrations.slice(0, 80), config: config.slice(0, 80),
    routes: routes.slice(0, 80), routeFiles: [...new Set(routes.map((r) => r.file))].slice(0, 30),
    databaseAccess: Object.entries(access).filter(([, n]) => n > 0).map(([kind, files]) => ({ kind, files })),
    riskyCalls: [...risky].map(([name, count]) => ({ name, count })).slice(0, 12),
    analyzers: {
      phpunit: found(/(^|\/)phpunit\.xml(?:\.dist)?$/i), phpstan: found(/(^|\/)(?:phpstan\.neon(?:\.dist)?|phpstan\.dist\.neon)$/i),
      psalm: found(/(^|\/)psalm\.xml(?:\.dist)?$/i), phpcs: found(/(^|\/)(?:phpcs\.xml(?:\.dist)?|\.phpcs\.xml)$/i),
      php_cs_fixer: found(/(^|\/)\.php-cs-fixer(?:\.dist)?\.php$/i),
    },
  };
}

/** Short PHP working guidance appended to project prompts. */
export function phpGuidance(php) {
  if (!php) return "";
  const fw = php.frameworks.filter((f) => f !== "PHP").join(", ") || "plain PHP";
  const ver = php.version ? `composer.json requires PHP ${php.version}` : "no PHP version constraint found (aim for PHP 8.0–8.4 compatible code)";
  return [
    `PHP GUIDANCE: This project is ${fw} (${php.phpFiles} PHP files${php.bladeFiles ? `, ${php.bladeFiles} Blade templates` : ""}; ${ver}).`,
    "Follow Composer/autoload conventions where composer.json exists and keep framework conventions (routes, controllers, models, views, migrations, config). Prefer PDO prepared statements and parameterised queries; escape output; never hardcode secrets.",
    "Use the project tool's validate action before claiming PHP syntax is correct: it runs static php -l lint only where the server has a PHP CLI and checks composer/tooling metadata. PHPUnit and PHPStan/Psalm/PHP_CodeSniffer are NOT executed here, and uploaded PHP is never run in the app process — say exactly what was checked statically and what was not run.",
  ].join(" ");
}

let detectedPhp; // undefined = not probed yet
function probePhp(bin) { try { const r = spawnSync(bin, ["-v"], { timeout: 3000, stdio: "ignore", shell: false, windowsHide: true }); return r.status === 0; } catch { return false; } }
/** The PHP CLI to use (PHP_BIN or `php` on PATH), or null when unavailable. */
export function findPhpBin() {
  if (detectedPhp !== undefined) return detectedPhp;
  const bin = process.env.PHP_BIN || "php";
  detectedPhp = probePhp(bin) ? bin : null;
  return detectedPhp;
}

/** Parses one PHP source in a separate process with php.ini disabled and a timeout. No project code is run. */
export function lintPhpSource(source, { bin, timeoutMs = 5000 } = {}) {
  if (!bin) return { ok: null, error: "PHP CLI not available." };
  let dir = null;
  try {
    dir = mkdtempSync(join(tmpdir(), "simrah-php-lint-"));
    const file = join(dir, "check.php");
    writeFileSync(file, String(source ?? ""), { mode: 0o600 });
    const env = { PATH: process.env.PATH || "", SystemRoot: process.env.SystemRoot || "", SYSTEMROOT: process.env.SYSTEMROOT || "" };
    const r = spawnSync(bin, ["-n", "-d", "display_errors=stderr", "-d", "log_errors=0", "-d", "html_errors=0", "-l", file], { encoding: "utf8", timeout: timeoutMs, maxBuffer: 128 * 1024, shell: false, env, windowsHide: true });
    if (r.error) return { ok: false, error: clip(r.error.code === "ETIMEDOUT" ? "Timed out checking PHP syntax." : r.error.message, 300) };
    if (r.status === 0) return { ok: true, error: "" };
    const msg = `${r.stderr || ""}\n${r.stdout || ""}`.split(/\r?\n/).map((l) => l.trim())
      .filter((l) => l && !/^Errors parsing|^No syntax errors|^PHP \d/.test(l) && !/^Copyright|^$/.test(l))
      .join(" ").replaceAll(file, "the file");
    return { ok: false, error: clip(msg || `PHP lint stopped (exit ${r.status}).`, 400) };
  } catch (e) { return { ok: false, error: clip(e.message || "PHP lint failed to start.", 300) }; }
  finally { if (dir) rmSync(dir, { recursive: true, force: true }); }
}

/**
 * Static validation for a project's files. `runner(path, text) -> { ok, error }` can replace the real php -l call in tests.
 * → { ok, php, lint, composer, tools, tests, execution, dependencies, observations, issues, warnings, summary }
 */
export function validatePhp(files, { phpBin, runner, maxLintFiles = 120, timeoutMs = 5000 } = {}) {
  const list = (Array.isArray(files) ? files : []).map((e) => ({ path: String(e?.path || ""), data: bufOf(e), text: typeof e?.text === "string" && !e?.data ? e.text : undefined })).filter((e) => e.path).sort((a, b) => a.path.localeCompare(b.path));
  const paths = list.map((e) => e.path);
  const phpIndex = buildPhpIndex(list, { frameworks: [] });
  const parseJsonFile = (name) => {
    const e = list.find((x) => x.path === name); if (!e) return { present: false, value: null, error: "" };
    try { const v = JSON.parse(e.data.toString("utf8")); return { present: true, value: v && typeof v === "object" ? v : null, error: "" }; }
    catch (err) { return { present: true, value: null, error: clip(err.message, 160) }; }
  };
  const cj = parseJsonFile("composer.json"), cl = parseJsonFile("composer.lock");
  const issues = [], warnings = [];
  let requirePhp = "";
  if (cj.present && cj.error) issues.push(`composer.json isn't valid JSON: ${cj.error}`);
  else if (cj.present && !cj.value) issues.push("composer.json must be a JSON object.");
  const cjv = cj.value || null;
  if (cjv) {
    if (typeof cjv.name !== "string" || !/^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(cjv.name)) warnings.push("composer.json has no valid package name (vendor/name).");
    if (cjv.require != null && (typeof cjv.require !== "object" || Array.isArray(cjv.require))) issues.push("composer.json require must be an object.");
    requirePhp = typeof cjv.require?.php === "string" ? cjv.require.php : typeof cjv.config?.platform?.php === "string" ? cjv.config.platform.php : "";
    if (requirePhp && /(?:^|[^\d])(?:7\.|<\s*8|<=?\s*7)/.test(requirePhp)) warnings.push(`composer.json requires PHP ${requirePhp}, which may not match PHP 8.0–8.4; review compatibility.`);
  }
  if (cl.present && cl.error) issues.push(`composer.lock isn't valid JSON: ${cl.error}`);
  const composer = {
    present: cj.present, valid: cj.present && !cj.error && !!cj.value, name: typeof cjv?.name === "string" ? cjv.name : "", requirePhp,
    packages: Array.isArray(cl.value?.packages) ? cl.value.packages.length : 0, lockPresent: cl.present,
    lockValid: cl.present ? (!cl.error && !!cl.value) : null, testScript: typeof cjv?.scripts?.test === "string" ? clip(cjv.scripts.test, 120) : "",
  };

  const lintTargets = list.filter((e) => isPhp(e.path) && !isBlade(e.path));
  const toLint = lintTargets.slice(0, Math.max(0, maxLintFiles));
  const baseOmitted = Math.max(0, lintTargets.length - toLint.length);
  const lint = { ran: false, tool: "", checked: 0, passed: 0, failed: [], omitted: baseOmitted, reason: "" };
  let bin = null, run = typeof runner === "function" ? runner : null;
  if (!lintTargets.length) lint.reason = "No PHP files to check.";
  else if (!run) {
    if (phpBin === null) bin = null;
    else if (phpBin) bin = probePhp(phpBin) ? phpBin : null;
    else bin = findPhpBin();
  }
  if (lintTargets.length && (run || bin)) {
    lint.ran = true; lint.tool = run ? "php -l (injected checker)" : "php -l";
    const deadline = Date.now() + Math.max(5_000, Math.min(45_000, timeoutMs * Math.min(8, toLint.length)));
    for (const e of toLint) {
      if (Date.now() > deadline) break;
      const text = textOf(e, 2 * 1024 * 1024);
      if (text == null) continue;
      const r = run ? run(e.path, text) : lintPhpSource(text, { bin, timeoutMs });
      lint.checked++;
      if (r?.ok) lint.passed++; else lint.failed.push({ path: e.path, error: clip(r?.error || "Syntax error.", 400) });
    }
    lint.omitted = baseOmitted + (toLint.length - lint.checked);
  } else if (lintTargets.length) {
    lint.reason = phpBin === null ? "PHP syntax was not checked: PHP CLI checking is switched off for this call." : "PHP CLI is not available on this server, so PHP syntax was not checked. Composer and project metadata checks still ran.";
  }

  const found = (re) => paths.filter((p) => re.test(p)).slice(0, 10);
  const analyzers = {
    phpunit: found(/(^|\/)phpunit\.xml(?:\.dist)?$/i), phpstan: found(/(^|\/)(?:phpstan\.neon(?:\.dist)?|phpstan\.dist\.neon)$/i),
    psalm: found(/(^|\/)psalm\.xml(?:\.dist)?$/i), phpcs: found(/(^|\/)(?:phpcs\.xml(?:\.dist)?|\.phpcs\.xml)$/i),
    php_cs_fixer: found(/(^|\/)\.php-cs-fixer(?:\.dist)?\.php$/i),
  };
  const detected = Object.entries(analyzers).filter(([, v]) => v.length).map(([k]) => k);
  const testFiles = [...new Set([...found(/(^|\/)tests?\/.*\.php$/i), ...found(/(^|\/)[^/]*Test\.php$/i)])].slice(0, 30);
  const tests = {
    configured: !!(analyzers.phpunit.length || testFiles.length || composer.testScript), files: testFiles, run: false,
    reason: "Tests are not executed here: uploaded PHP is never run inside the app process and no isolated test worker is configured.",
  };
  const tools = {
    detected, ran: [], phpunit: analyzers.phpunit, phpstan: analyzers.phpstan, psalm: analyzers.psalm, phpcs: analyzers.phpcs,
    notRun: "PHPUnit, PHPStan, Psalm and PHP_CodeSniffer are not executed: no isolated worker is configured.",
  };
  const execution = {
    ran: false,
    note: "No uploaded PHP code was executed. When available, php -l only parses one file for syntax errors in a separate process with php.ini disabled, a timeout and a clean environment.",
  };
  const observations = (phpIndex?.riskyCalls || []).map((r) => ({ kind: "review", message: `Calls to ${r.name}() appear ${r.count} time(s) in the project; review whether shell/code execution is intended and safe.` }));
  const summary = [
    lint.ran ? `PHP syntax lint: ${lint.passed} passed, ${lint.failed.length} failed${lint.omitted ? `, ${lint.omitted} not checked` : ""}.` : `PHP syntax lint: not checked (${lint.reason})`,
    cj.present ? `composer.json: ${cj.error ? "invalid JSON" : "valid"}${composer.name ? ` (${composer.name})` : ""}${requirePhp ? `, requires PHP ${requirePhp}` : ""}.` : "No composer.json in the project.",
    detected.length ? `Configured tools detected: ${detected.join(", ")} (not executed).` : "No PHPUnit/PHPStan/Psalm/PHP_CodeSniffer configuration found.",
    tests.configured ? "PHP tests are configured but were NOT run." : "No PHP test suite was detected.",
    "No PHP code or tests were executed.",
  ].join(" ");
  return {
    ok: issues.length === 0 && lint.failed.length === 0,
    php: phpIndex ? { phpFiles: phpIndex.phpFiles, bladeFiles: phpIndex.bladeFiles, frameworks: phpIndex.frameworks, version: phpIndex.version, routes: phpIndex.routes.length, controllers: phpIndex.controllers.length, models: phpIndex.models.length, databaseAccess: phpIndex.databaseAccess } : null,
    checkedFiles: lintTargets.length, lint, composer, tools, tests, execution,
    dependencies: { lockPackages: composer.packages, vulnerabilityCheck: { ran: false, reason: "Dependency vulnerability checking is not available offline on this server; no network audit was run." } },
    observations, issues, warnings, summary,
  };
}