// v3.15 Static diagnosis for uploaded projects: PHP/composer checks, JSON/JS syntax parsing (JS via node --check in a
// separate process), duplicate routes, composer.lock consistency and suspected missing local references.
// Nothing is executed; runtime errors (SQL, API, auth, redirects) are reported as not observed.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildPhpIndex, validatePhp } from "./php.js";

const clip = (v, n) => String(v ?? "").slice(0, n);
const bufOf = (e) => (Buffer.isBuffer(e?.data) ? e.data : e?.data instanceof Uint8Array ? Buffer.from(e.data) : Buffer.from(String(e?.text ?? e?.data ?? ""), "utf8"));

/** Parses JavaScript as a module in a child process (`node --check`). Static parse only; no code is run. */
export function checkJsSyntax(source, { path = "file.js", nodeBin = process.execPath, timeoutMs = 5000 } = {}) {
  let dir = null;
  try {
    dir = mkdtempSync(join(tmpdir(), "simrah-js-check-"));
    const file = join(dir, "check.mjs");
    writeFileSync(file, String(source ?? ""), { mode: 0o600 });
    const env = { PATH: process.env.PATH || "", SystemRoot: process.env.SystemRoot || "", SYSTEMROOT: process.env.SYSTEMROOT || "" };
    const r = spawnSync(nodeBin, ["--check", file], { encoding: "utf8", timeout: timeoutMs, maxBuffer: 128 * 1024, shell: false, env, windowsHide: true });
    if (r.error) return { ok: false, error: clip(r.error.code === "ETIMEDOUT" ? "Timed out checking JavaScript syntax." : r.error.message, 300) };
    if (r.status === 0) return { ok: true, error: "" };
    const msg = `${r.stderr || ""}\n${r.stdout || ""}`.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^\s+at |^Node\.js v/.test(l)).join(" ").replaceAll(file, path);
    return { ok: false, error: clip(msg || `JavaScript syntax check stopped (exit ${r.status}).`, 300) };
  } catch (e) { return { ok: false, error: clip(e.message || "JavaScript syntax check failed to start.", 300) }; }
  finally { if (dir) rmSync(dir, { recursive: true, force: true }); }
}

const STATIC_EXT = /\.(?:css|js|mjs|cjs|png|jpe?g|gif|svg|webp|ico|woff2?|ttf|eot|json|xml|txt|pdf|mp3|mp4|webm|wasm)$/i;
const SKIP_DIRS = /(^|\/)(?:vendor|node_modules|\.git|dist|build|coverage)\//i;
const parseJsonText = (b) => { try { const v = JSON.parse(b); return v && typeof v === "object" ? v : null; } catch { return null; } };

function resolveRef(fromPath, ref) {
  const clean = ref.replace(/^\.\//, ""), baseParts = ref.startsWith("/") ? [] : fromPath.split("/").slice(0, -1), parts = [...baseParts];
  for (const seg of clean.replace(/^\/+/, "").split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") { if (!parts.length) return ""; parts.pop(); } else parts.push(seg);
  }
  return parts.join("/");
}

/** Static diagnosis report for a project's files. `runner` / `jsChecker` can be injected in tests. */
export function diagnoseProject(files, { runner, jsChecker, phpBin, maxJsFiles = 60 } = {}) {
  const list = (Array.isArray(files) ? files : []).map((e) => ({ path: String(e?.path || ""), data: bufOf(e), text: typeof e?.text === "string" && !e?.data ? e.text : undefined })).filter((e) => e.path).sort((a, b) => a.path.localeCompare(b.path));
  const paths = new Set(list.map((e) => e.path));
  const phpReport = validatePhp(list, { runner, phpBin });
  const phpIndex = buildPhpIndex(list, { frameworks: [] });
  const issues = [], warnings = [], observations = [...phpReport.observations];

  // JSON syntax
  const json = { checked: 0, failed: [] };
  for (const e of list) {
    if (!/\.json$/i.test(e.path) || e.path === "composer.json" || e.path === "composer.lock" || e.data.length > 512 * 1024) continue;
    json.checked++;
    try { JSON.parse(e.data.toString("utf8")); } catch (err) { json.failed.push({ path: e.path, error: clip(err.message, 200) }); issues.push(`${e.path} isn't valid JSON: ${clip(err.message, 120)}`); }
  }

  // JavaScript syntax via node --check (or injected checker)
  const jsFiles = list.filter((e) => /\.(?:js|mjs|cjs)$/i.test(e.path) && e.data.length <= 512 * 1024 && !SKIP_DIRS.test(e.path));
  const toCheck = jsFiles.slice(0, Math.max(0, maxJsFiles));
  const jsSyntax = { ran: false, checked: 0, passed: 0, failed: [], omitted: Math.max(0, jsFiles.length - toCheck.length), reason: "" };
  if (toCheck.length) {
    jsSyntax.ran = true;
    for (const e of toCheck) {
      const text = e.data.toString("utf8");
      let r; try { r = typeof jsChecker === "function" ? jsChecker(text, e.path) : checkJsSyntax(text, { path: e.path }); } catch (err) { r = { ok: false, error: clip(err.message, 300) }; }
      jsSyntax.checked++;
      if (r?.ok) jsSyntax.passed++; else { jsSyntax.failed.push({ path: e.path, error: clip(r?.error || "JavaScript syntax error.", 300) }); issues.push(`${e.path} has a JavaScript syntax error.`); }
    }
  } else jsSyntax.reason = "No JavaScript files to check.";

  // Duplicate PHP routes
  const routeMap = new Map();
  for (const r of phpIndex?.routes || []) { const key = `${r.method} ${r.path}`; routeMap.set(key, [...(routeMap.get(key) || []), r.file]); }
  const duplicateRoutes = [...routeMap].filter(([, f]) => f.length > 1).map(([route, f]) => ({ route, files: [...new Set(f)] }));
  for (const d of duplicateRoutes) warnings.push(`Route ${d.route} is declared more than once (${d.files.join(", ")}).`);

  // composer.lock consistency
  const cjEntry = list.find((e) => e.path === "composer.json"), clEntry = list.find((e) => e.path === "composer.lock");
  const cj = cjEntry && cjEntry.data.length <= 1024 * 1024 ? parseJsonText(cjEntry.data.toString("utf8")) : null;
  const cl = clEntry && clEntry.data.length <= 2 * 1024 * 1024 ? parseJsonText(clEntry.data.toString("utf8")) : null;
  const composerLock = { checked: false, missingFromLock: [] };
  if (cj?.require && typeof cj.require === "object" && cl && Array.isArray(cl.packages)) {
    composerLock.checked = true;
    const locked = new Set([...(cl.packages || []), ...(Array.isArray(cl["packages-dev"]) ? cl["packages-dev"] : [])].map((p) => String(p?.name || "").toLowerCase()));
    for (const name of Object.keys(cj.require)) { if (/^(?:php|hhvm|ext-|lib-|composer-plugin-api|composer-runtime-api)/i.test(name)) continue; if (!locked.has(name.toLowerCase())) composerLock.missingFromLock.push(name); }
    if (composerLock.missingFromLock.length) warnings.push(`composer.lock doesn't list: ${composerLock.missingFromLock.slice(0, 10).join(", ")}. The lock file may be out of date.`);
  }

  // Suspected missing local files referenced by HTML/PHP/CSS/JS includes (never proof: routes/generated paths look similar)
  const brokenReferences = [], seenRef = new Set(); let scannedRefFiles = 0;
  const addRef = (from, reference, kind) => {
    if (brokenReferences.length >= 50) return;
    const key = `${from}|${reference}`; if (seenRef.has(key)) return; seenRef.add(key);
    const resolved = resolveRef(from, reference);
    if (!resolved || paths.has(resolved)) return;
    if (kind === "php-include" && /^vendor\//i.test(resolved)) return; // dependencies are not uploaded with the project
    brokenReferences.push({ from, reference, resolved, kind });
    observations.push({ kind: "suspected-missing-file", path: from, reference, resolved, message: `${from} references "${reference}" (resolved to ${resolved}), which isn't in the project. Static check only; it may be a runtime route or generated later.` });
  };
  for (const e of list) {
    if (scannedRefFiles >= 300) break;
    if (e.data.length > 300 * 1024 || SKIP_DIRS.test(e.path) || /\.(?:lock|md|txt)$/i.test(e.path)) continue;
    const isHtml = /\.(?:html?|php)$/i.test(e.path), isCss = /\.css$/i.test(e.path), isJs = /\.(?:js|mjs|cjs)$/i.test(e.path);
    if (!isHtml && !isCss && !isJs) continue;
    scannedRefFiles++;
    const text = e.data.toString("utf8"); let m;
    if (isHtml || isJs) {
      const attrRe = /\b(src|href)\s*=\s*["']([^"']+)["']/gi;
      while ((m = attrRe.exec(text))) {
        const ref = m[2].trim(); if (!ref || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|data:)/i.test(ref) || /[<$@{]/.test(ref)) continue;
        const clean = ref.split(/[?#]/)[0];
        if (m[1].toLowerCase() === "href" && !STATIC_EXT.test(clean)) continue; // extension-less hrefs are usually app routes
        if (clean.startsWith("/") && STATIC_EXT.test(clean)) addRef(e.path, clean, "asset");
        else if (STATIC_EXT.test(clean) && !clean.startsWith("/")) addRef(e.path, clean, "asset");
      }
    }
    if (isCss || isJs) {
      const urlRe = /url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi;
      while ((m = urlRe.exec(text))) { const ref = m[2].trim(); if (ref && !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#|data:)/i.test(ref) && STATIC_EXT.test(ref.split(/[?#]/)[0])) addRef(e.path, ref.split(/[?#]/)[0], "asset"); }
    }
    if (isCss) {
      const impRe = /@import\s+(?:url\(\s*)?['"]([^'"]+)['"]/gi;
      while ((m = impRe.exec(text))) { const ref = m[1].trim(); if (ref && !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(ref) && /\.css$/i.test(ref.split(/[?#]/)[0])) addRef(e.path, ref.split(/[?#]/)[0], "asset"); }
    }
    if (isHtml && /\.php$/i.test(e.path)) {
      const incRe = /\b(?:require|include)(?:_once)?\s*\(?\s*(?:__DIR__\s*\.\s*)?['"]([^'"]+\.php)['"]/gi;
      while ((m = incRe.exec(text))) { const ref = m[1].trim(); if (ref && !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(ref) && !ref.startsWith("/")) addRef(e.path, ref, "php-include"); }
    }
  }

  const allIssues = [...new Set([...issues, ...phpReport.issues])];
  const allWarnings = [...new Set([...warnings, ...phpReport.warnings])];
  const execution = { ran: false, note: "Static checks only. No PHP, JavaScript, SQL or browser code was executed; runtime errors (SQL, API, auth, redirects, build tools) require a runtime environment and were not observed." };
  const summary = [
    phpReport.summary,
    `JSON files: ${json.checked} checked${json.failed.length ? `, ${json.failed.length} invalid` : ""}.`,
    jsSyntax.ran ? `JavaScript syntax: ${jsSyntax.passed} passed, ${jsSyntax.failed.length} failed${jsSyntax.omitted ? `, ${jsSyntax.omitted} not checked` : ""}.` : `JavaScript syntax: not checked (${jsSyntax.reason}).`,
    duplicateRoutes.length ? `Duplicate routes: ${duplicateRoutes.length}.` : "",
    brokenReferences.length ? `Possible missing local files: ${brokenReferences.length} (static; verify at runtime).` : "",
    composerLock.checked && composerLock.missingFromLock.length ? `composer.lock is missing ${composerLock.missingFromLock.length} required package(s).` : "",
    "No code was executed; runtime SQL/API/auth errors were not tested.",
  ].filter(Boolean).join(" ");
  return { ok: allIssues.length === 0, php: phpReport, json, jsSyntax, duplicateRoutes, brokenReferences, composerLock, observations, issues: allIssues, warnings: allWarnings, execution, summary };
}