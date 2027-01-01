// v3.15 Shared project and file infrastructure for Simrah Chat, Work, Coding Agent and SIMCODE.
// One private store per owner: projects + files (current), snapshots (project_versions), indexing and audit.
// All operations check ownership by joining the project row to the signed-in user; paths are validated and secrets
// (.env, keys, certificates, credentials) are never stored, indexed, put in prompts or included in downloads.
import { createHash, randomUUID } from "node:crypto";
import { config } from "./config.js";
import { db, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { readZip } from "./extract/zip.js";
import { writeZip } from "./zip.js";
import { readTarball, writeTarball } from "./tarball.js";
import { buildPhpIndex } from "./php.js";

const MB = 1048576;
const envNum = (name, fallback) => { const n = Number(process.env[name]); return Number.isFinite(n) && n > 0 ? n : fallback; };
export const LIMITS = {
  files: 2000, depth: 20, pathLength: 300,
  fileBytes: 10 * MB, projectBytes: 40 * MB, archiveBytes: 60 * MB, zipEntries: 5000, versions: 50,
  userBytes: Math.floor(MB * Math.min(envNum("PROJECT_QUOTA_MB", Math.min(config.userQuotaMb || 200, 200)), config.userQuotaMb || 200)),
};

const normRaw = (p) => String(p ?? "").replace(/\\/g, "/").trim();
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const newId = (prefix) => `${prefix}_${randomUUID()}`;
const cleanText = (v, max) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);

const IGNORED = /(^|\/)(?:node_modules|\.git|\.hg|\.svn|__MACOSX|\.DS_Store|Thumbs\.db)(\/|$)/i;
const SECRET_FILE = /(^|\/)(?:\.env(?:\.[^/]+)?|\.npmrc|\.pypirc|\.netrc|\.htpasswd|id_(?:rsa|dsa|ecdsa|ed25519)|credentials(?:\.[^/]+)?\.json|secrets?(?:\.[^/]+)?\.json|service[-_]?account[^/]*\.json|api[-_]?keys?\.(?:json|txt|ya?ml)|tokens?\.(?:json|txt|ya?ml))$/i;
const SECRET_EXT = /\.(?:pem|key|p12|pfx|jks|keystore|crt|cer|der|ppk)$/i;
/** True for files that must never be stored, indexed, prompted or downloaded. `.env.example` and friends stay usable. */
export function isSecretPath(p) {
  const s = normRaw(p), base = s.split("/").pop() || "";
  if (/^\.env\.(?:example|sample|template|dist)$/i.test(base)) return false;
  return SECRET_FILE.test(s) || SECRET_EXT.test(s);
}
export const isIgnoredPath = (p) => IGNORED.test(normRaw(p));

/** Validates a project-relative path and returns it normalized. Throws 400 on traversal, absolute paths or junk. */
export function safePath(raw) {
  const s = normRaw(raw);
  if (!s || s.length > LIMITS.pathLength || s.includes("\0") || /[\u0000-\u001f]/.test(s)) throw new HttpError(400, "That file path isn't valid.");
  if (s.startsWith("/") || /^[A-Za-z]:\//.test(s)) throw new HttpError(400, "That file path isn't allowed.");
  const parts = s.split("/").filter((x) => x !== "");
  if (!parts.length || parts.length > LIMITS.depth || parts.some((x) => x === "." || x === "..")) throw new HttpError(400, "That file path isn't allowed.");
  return parts.join("/");
}
function writablePath(raw) {
  const p = safePath(raw);
  if (isSecretPath(p)) throw new HttpError(403, "Secret files (like .env, keys or certificates) are not stored in projects.");
  if (isIgnoredPath(p)) throw new HttpError(400, "That folder isn't kept in projects (for example node_modules or .git).");
  return p;
}

/* ---------- languages and text detection ---------- */
const LANGUAGE = {
  ".php": "php", ".phtml": "php", ".js": "javascript", ".mjs": "javascript", ".cjs": "javascript", ".jsx": "javascript",
  ".ts": "typescript", ".tsx": "typescript", ".py": "python", ".html": "html", ".htm": "html", ".css": "css", ".scss": "scss",
  ".sass": "sass", ".less": "less", ".sql": "sql", ".json": "json", ".jsonc": "json", ".md": "markdown", ".markdown": "markdown",
  ".yml": "yaml", ".yaml": "yaml", ".xml": "xml", ".svg": "xml", ".sh": "shell", ".bash": "shell", ".zsh": "shell", ".rb": "ruby",
  ".go": "go", ".java": "java", ".kt": "kotlin", ".cs": "csharp", ".c": "c", ".h": "c", ".cpp": "cpp", ".cc": "cpp", ".rs": "rust",
  ".txt": "text", ".ini": "ini", ".cfg": "ini", ".conf": "conf", ".csv": "csv", ".tsv": "csv", ".csproj": "xml", ".vue": "vue", ".svelte": "svelte",
};
const TEXT_EXT = new Set([...Object.keys(LANGUAGE), ".blade.php", ".lock", ".htaccess", ".example", ".dist", ".env"]);
const TEXT_NAME = /(^|\/)(?:readme|license|licence|changelog|contributing|makefile|dockerfile|procfile|gemfile|rakefile|composer\.lock|package-lock\.json|yarn\.lock|pnpm-lock\.yaml)(?:\.|$)/i;
const extOf = (p) => { const b = (normRaw(p).split("/").pop() || "").toLowerCase(); if (b === ".htaccess" || b.endsWith(".blade.php")) return b.endsWith(".blade.php") ? ".php" : b; const i = b.lastIndexOf("."); return i > 0 ? b.slice(i) : b.startsWith(".") ? b : ""; };
export const langOf = (p) => LANGUAGE[extOf(p)] || (extOf(p) && extOf(p) !== "." ? extOf(p).slice(1) : "");
function isTextName(p, buf) {
  if (TEXT_EXT.has(extOf(p)) || TEXT_NAME.test(normRaw(p))) return true;
  if (!Buffer.isBuffer(buf) || !buf.length) return false;
  if (buf.length > 512 * 1024) return false;
  const head = buf.subarray(0, Math.min(buf.length, 2048));
  if (head.includes(0)) return false;
  let bad = 0; for (const b of head) if (b < 9 || (b > 13 && b < 32)) bad++;
  return bad / head.length < 0.02;
}

/* ---------- ownership and shapes ---------- */
const uidOf = (user) => { if (!user?.id) throw new HttpError(401, "Please sign in."); return user.id; };
function ownRow(user, id) {
  const uid = uidOf(user), pid = String(id || "").trim();
  if (!/^prj_[a-f0-9-]{36}$/i.test(pid)) throw new HttpError(404, "Project not found.");
  const row = db.get("SELECT * FROM projects WHERE id=? AND user_id=?", pid, uid);
  if (!row) {
    if (db.get("SELECT 1 AS x FROM projects WHERE id=?", pid)) audit(uid, pid, "project.denied", "");
    throw new HttpError(404, "Project not found.");
  }
  return row;
}
/** Records a failed project operation for admin observability (never any file content). */
export function noteProjectFailure(user, projectId, action, error) {
  try { audit(uidOf(user), /^prj_[a-f0-9-]{36}$/i.test(String(projectId || "")) ? projectId : null, action, String(error?.message || error || "failed").slice(0, 200)); } catch { /* best effort */ }
}
const projectOut = (r) => ({ id: r.id, name: r.name, description: r.description || "", instructions: r.instructions || "", defaultAgent: r.default_agent || "auto", conversationId: r.conversation_id || null, source: r.source, version: r.version, fileCount: r.file_count, bytes: r.bytes, index: parse(r.index_json, {}) || {}, archivedAt: r.archived_at || null, createdAt: r.created_at, updatedAt: r.updated_at });
const versionOut = (r) => ({ id: r.id, version: r.version, label: r.label || "", action: r.action || "", fileCount: r.file_count, bytes: r.bytes, createdAt: r.created_at });

function audit(userId, projectId, action, detail = "") {
  try { db.run("INSERT INTO project_audit (user_id, project_id, action, detail, created_at) VALUES (?,?,?,?,?)", userId, projectId || null, cleanText(action, 60), cleanText(detail, 300), now()); } catch { /* audit must never break a request */ }
}

function createRow(user, { name = "", description = "", instructions = "", defaultAgent = "auto", source = "manual", conversationId = null } = {}) {
  const uid = uidOf(user), id = newId("prj"), at = now();
  const nm = cleanText(name, 80) || "Untitled project";
  const src = /^[a-z][a-z0-9_-]{1,24}$/i.test(String(source || "")) ? String(source) : "manual";
  const legacy = cleanText(conversationId, 120);
  const convId = legacy && /^[A-Za-z0-9_-]{3,120}$/.test(legacy) && !db.get("SELECT 1 AS x FROM project_conversations WHERE id=?", legacy) ? legacy : newId("pcn");
  const agent = /^[a-z][a-z0-9_-]{1,40}$/i.test(String(defaultAgent || "")) ? String(defaultAgent).toLowerCase() : "auto";
  db.run("INSERT INTO projects (id,user_id,name,description,instructions,default_agent,conversation_id,source,version,file_count,bytes,index_json,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,0,0,0,'{}',?,?)",
    id, uid, nm, cleanText(description, 400), cleanText(instructions, 4000), agent, convId, src, at, at);
  db.run("INSERT INTO project_conversations (id,project_id,user_id,title,agent_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)", convId, id, uid, "Main chat", "auto", at, at);
  audit(uid, id, "project.create", nm);
  return id;
}

export function createProject(user, opts = {}) {
  return db.tx(() => projectOut(db.get("SELECT * FROM projects WHERE id=?", createRow(user, opts))));
}
export function getProject(user, id) { return projectOut(ownRow(user, id)); }
export function listProjects(user, { includeArchived = false } = {}) {
  const uid = uidOf(user);
  const rows = includeArchived ? db.all("SELECT * FROM projects WHERE user_id=? ORDER BY updated_at DESC LIMIT 100", uid) : db.all("SELECT * FROM projects WHERE user_id=? AND archived_at IS NULL ORDER BY updated_at DESC LIMIT 100", uid);
  return rows.map(projectOut);
}
/** Updates project settings (name, description, instructions, default agent) with ownership enforced. */
export function updateProject(user, projectId, patch = {}) {
  const uid = uidOf(user);
  return db.tx(() => {
    const row = ownRow(user, projectId);
    const name = patch.name != null ? cleanText(patch.name, 80) : row.name;
    if (!name) throw new HttpError(400, "Give the project a name.");
    const description = patch.description != null ? cleanText(patch.description, 400) : row.description;
    const instructions = patch.instructions != null ? cleanText(patch.instructions, 4000) : row.instructions;
    const defaultAgent = patch.defaultAgent != null ? (/^[a-z][a-z0-9_-]{1,40}$/i.test(String(patch.defaultAgent)) ? String(patch.defaultAgent).toLowerCase() : "auto") : row.default_agent;
    db.run("UPDATE projects SET name=?, description=?, instructions=?, default_agent=?, updated_at=? WHERE id=? AND user_id=?", name, description || "", instructions || "", defaultAgent || "auto", now(), row.id, uid);
    audit(uid, row.id, "project.update", name);
    return projectOut(db.get("SELECT * FROM projects WHERE id=?", row.id));
  });
}
export function archiveProject(user, projectId, archived = true) {
  const uid = uidOf(user), row = ownRow(user, projectId);
  db.run("UPDATE projects SET archived_at=?, updated_at=? WHERE id=? AND user_id=?", archived ? now() : null, now(), row.id, uid);
  audit(uid, row.id, archived ? "project.archive" : "project.unarchive", row.name);
  return projectOut(db.get("SELECT * FROM projects WHERE id=?", row.id));
}
export function projectUsage(user) {
  const uid = uidOf(user);
  const r = db.get("SELECT COUNT(*) AS projects, COALESCE(SUM(file_count),0) AS files, COALESCE(SUM(bytes),0) AS bytes FROM projects WHERE user_id=?", uid);
  const historyBytes = db.get("SELECT COALESCE(SUM(LENGTH(snapshot)),0) AS n FROM project_versions WHERE user_id=?", uid)?.n || 0;
  const usedBytes = r.bytes + historyBytes;
  return { projects: r.projects, files: r.files, bytes: r.bytes, historyBytes, usedBytes, quotaBytes: LIMITS.userBytes, remainingBytes: Math.max(0, LIMITS.userBytes - usedBytes) };
}
export function projectAudit(user, projectId) {
  const proj = ownRow(user, projectId), uid = uidOf(user);
  return db.all("SELECT id, action, detail, created_at FROM project_audit WHERE user_id=? AND project_id=? ORDER BY id DESC LIMIT 100", uid, proj.id).map((r) => ({ id: r.id, action: r.action, detail: r.detail, createdAt: r.created_at }));
}

/* ---------- indexing ---------- */
const STANDARD_TOP = new Set(["src", "app", "public", "tests", "test", "docs", "doc", "config", "routes", "database", "vendor", "assets", "css", "js", "lib", "libs", "includes", "resources", "templates", "views", "migrations", "storage", "bin", ".github", "mobile", "api", "server", "components", "pages", "styles", "scripts", "www", "html", "web", "core", "modules", "plugins", "themes", "admin", "controllers", "models", "helpers", "middleware", "services", "spec", "features"]);
const INDEX_SKIP = /(^|\/)(?:vendor|node_modules|dist|build|coverage|\.git|\.next|\.nuxt)\//i;

/** Metadata about a project's files: languages, frameworks, dependencies, entry points, routes, database, config, tests, docs. */
export function buildIndex(input) {
  const list = input instanceof Map
    ? [...input].map(([path, f]) => ({ path, data: Buffer.isBuffer(f?.data) ? f.data : Buffer.from(f?.data ?? "") }))
    : (Array.isArray(input) ? input : []).map((f) => ({ path: safePath(f.path), data: Buffer.isBuffer(f.data) ? f.data : f.data instanceof Uint8Array ? Buffer.from(f.data) : Buffer.from(String(f.data ?? ""), "utf8") }));
  const paths = list.map((f) => f.path).sort();
  const pathSet = new Set(paths);
  const text = (p, cap = 300_000) => { const e = list.find((x) => x.path === p); if (!e || e.data.length > cap || !isTextName(p, e.data)) return null; return e.data.toString("utf8"); };

  // languages (skip dependency/build folders so vendored code does not decide the project's languages)
  const counts = new Map();
  for (const e of list) {
    if (INDEX_SKIP.test(e.path) || !isTextName(e.path, e.data)) continue;
    const name = langOf(e.path); if (!name || name === "json" && e.data.length > 500_000) continue;
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  const languages = [...counts].map(([name, files]) => ({ name, files })).sort((a, b) => b.files - a.files || a.name.localeCompare(b.name));

  // dependencies
  const deps = [], depKeys = new Set();
  const addDep = (name, version, source) => {
    const n = cleanText(name, 80); if (!n || depKeys.has(`${source}:${n}`) || deps.length >= 80) return;
    depKeys.add(`${source}:${n}`); deps.push({ name: n, version: cleanText(version, 40), source });
  };
  const safeJson = (t) => { if (!t) return null; try { const j = JSON.parse(t); return j && typeof j === "object" && !Array.isArray(j) ? j : null; } catch { return null; } };
  const composer = safeJson(text("composer.json"));
  if (composer) for (const [sec, kind] of [["require", "composer"], ["require-dev", "composer-dev"]]) {
    for (const [n, v] of Object.entries(composer[sec] && typeof composer[sec] === "object" ? composer[sec] : {})) {
      if (/^(?:php|hhvm|ext-|lib-|composer-plugin-api|composer-runtime-api)/i.test(n)) continue;
      addDep(n, v, kind);
    }
  }
  const pkg = safeJson(text("package.json"));
  if (pkg) for (const [sec, kind] of [["dependencies", "npm"], ["devDependencies", "npm-dev"]]) {
    for (const [n, v] of Object.entries(pkg[sec] && typeof pkg[sec] === "object" ? pkg[sec] : {})) addDep(n, v, kind);
  }
  const req = text("requirements.txt");
  if (req) for (const line of req.split(/\r?\n/).slice(0, 120)) {
    const m = /^\s*([A-Za-z0-9_.-]+)(?:\[[^\]]*\])?\s*(.*?)\s*(?:#.*)?$/.exec(line);
    if (m && !/^-(?:r|e|i|f|c|index-url|extra-index-url)/i.test(line.trim()) && m[1] !== "python") addDep(m[1], m[2] || "", "pip");
  }

  // frameworks
  const fw = [];
  const addFw = (x) => { if (!fw.includes(x)) fw.push(x); };
  const depHas = (name) => deps.some((d) => d.name.toLowerCase() === name.toLowerCase());
  const hasPath = (re) => paths.some((p) => re.test(p));
  if (pathSet.has("artisan") || depHas("laravel/framework")) addFw("Laravel");
  if (depHas("symfony/framework-bundle") || depHas("symfony/console") || pathSet.has("bin/console")) addFw("Symfony");
  if (depHas("codeigniter4/framework") || (hasPath(/^application\/config\//i) && hasPath(/^system\/core\//i))) addFw("CodeIgniter");
  if (pathSet.has("wp-config.php") || hasPath(/^wp-content\//i)) addFw("WordPress");
  if (depHas("slim/slim")) addFw("Slim");
  if (depHas("cakephp/cakephp")) addFw("CakePHP");
  if (depHas("react") || depHas("react-dom")) addFw("React");
  if (depHas("next")) addFw("Next.js");
  if (depHas("express")) addFw("Express");
  if (depHas("vue")) addFw("Vue");
  if (depHas("svelte") || depHas("@sveltejs/kit")) addFw("Svelte");
  if (depHas("django")) addFw("Django");
  if (depHas("flask")) addFw("Flask");
  if (depHas("fastapi")) addFw("FastAPI");
  if (languages.some((l) => l.name === "php")) addFw("PHP");

  // entry points
  const ENTRY = new Set(["index.php", "public/index.php", "index.html", "public/index.html", "app.js", "server.js", "index.js", "src/index.js", "src/main.js", "src/app.js", "src/index.ts", "src/main.ts", "main.py", "app.py", "manage.py", "artisan", "wp-config.php", "public/index.html", "server/index.js"]);
  const entryPoints = paths.filter((p) => ENTRY.has(p.toLowerCase())).slice(0, 20);

  // routes: files in routes folders, plus PHP/JS/Python/Java route declarations in small text files
  const ROUTE_FILE = /(^|\/)routes\.(?:php|js|mjs|ts)$|^(?:routes|router)\/|^config\/routes\//i;
  const ROUTE_DECL = /(?:Route\s*::\s*(?:get|post|put|patch|delete|any|resource|apiResource)\s*\(|(?:app|router|server)\s*\.\s*(?:get|post|put|patch|delete|all|use)\s*\(\s*["'`]\/|@(?:Get|Post|Put|Patch|Delete)Mapping\b)/g;
  const routeFiles = []; let routeCount = 0, scanned = 0;
  for (const e of list) {
    if (INDEX_SKIP.test(e.path) || !isTextName(e.path, e.data)) continue;
    const likely = ROUTE_FILE.test(e.path);
    if (!likely && (scanned >= 400 || e.data.length > 100_000)) continue;
    if (e.data.length > 300_000) continue;
    if (!likely) scanned++;
    const t = e.data.toString("utf8"); let c = 0, m; ROUTE_DECL.lastIndex = 0;
    while ((m = ROUTE_DECL.exec(t)) && c < 500) c++;
    if (!c && !likely) continue;
    if (c) { routeFiles.push({ file: e.path, count: c }); routeCount += c; }
  }
  routeFiles.sort((a, b) => b.count - a.count || a.file.localeCompare(b.file));

  const database = paths.filter((p) => /\.(?:sql|sqlite|sqlite3|db)$/i.test(p) || /^(?:database\/(?:migrations|seeds|schema|factories)|migrations|db\/migrations)\//i.test(p)).slice(0, 50);
  const configNames = /(^|\/)(?:composer\.(?:json|lock)|package\.json|package-lock\.json|yarn\.lock|pnpm-lock\.yaml|tsconfig\.json|jsconfig\.json|phpunit\.xml(?:\.dist)?|phpstan\.neon|psalm\.xml|\.htaccess|web\.config|nginx\.conf|dockerfile|docker-compose[^/]*|makefile|\.env\.example|vite\.config\.[^/]+|webpack\.config\.[^/]+|next\.config\.[^/]+)$/i;
  const configuration = paths.filter((p) => configNames.test(p) || /^config\//i.test(p) || /^\.github\/workflows\//i.test(p)).slice(0, 60);
  const tests = paths.filter((p) => /^(?:tests?|__tests__|spec)\//i.test(p) || /(^|\/)(?:phpunit\.xml(?:\.dist)?|pytest\.ini|jest\.config\.[^/]+|vitest\.config\.[^/]+)$/i.test(p) || /\.(?:test|spec)\.[^/]+$/i.test(p)).slice(0, 60);
  const docs = paths.filter((p) => /^(?:docs?|documentation)\//i.test(p) || /(^|\/)(?:readme|license|licence|changelog|contributing|authors)[^/]*$/i.test(p) || /\.(?:md|markdown|rst)$/i.test(p)).filter((p) => !INDEX_SKIP.test(p)).slice(0, 60);
  const dirs = [...new Set(paths.filter((p) => p.includes("/")).map((p) => p.split("/")[0]))].sort().slice(0, 60);
  const bytes = list.reduce((n, e) => n + e.data.length, 0);
  const php = buildPhpIndex(list, { frameworks: fw });
  return {
    version: 1, fileCount: list.length, bytes,
    languages, frameworks: fw, dependencies: deps, entryPoints,
    routeFiles: routeFiles.slice(0, 30), routeCount, database, configuration, tests, docs,
    ...(php ? { php } : {}),
    structure: { dirs, tree: paths.slice(0, 200) },
  };
}

/** A short text summary of a project for prompts and admin views (metadata only, never file contents). */
export function describeProject(project) {
  const ix = project.index || {}, lines = [`Project: ${project.name}${project.description ? ` — ${project.description}` : ""}`, `Files: ${project.fileCount} (${project.bytes} bytes)`];
  if (ix.languages?.length) lines.push(`Languages: ${ix.languages.map((l) => `${l.name} (${l.files})`).join(", ")}`);
  if (ix.frameworks?.length) lines.push(`Frameworks: ${ix.frameworks.join(", ")}`);
  if (ix.dependencies?.length) lines.push(`Dependencies: ${ix.dependencies.slice(0, 30).map((d) => d.name).join(", ")}`);
  if (ix.entryPoints?.length) lines.push(`Entry points: ${ix.entryPoints.join(", ")}`);
  if (ix.routeCount) lines.push(`Routes found: ${ix.routeCount} in ${ix.routeFiles.slice(0, 6).map((r) => r.file).join(", ")}`);
  if (ix.database?.length) lines.push(`Database files: ${ix.database.slice(0, 12).join(", ")}`);
  if (ix.tests?.length) lines.push(`Tests: ${ix.tests.slice(0, 12).join(", ")}`);
  if (ix.docs?.length) lines.push(`Documentation: ${ix.docs.slice(0, 12).join(", ")}`);
  if (ix.configuration?.length) lines.push(`Configuration: ${ix.configuration.slice(0, 12).join(", ")}`);
  if (ix.structure?.dirs?.length) lines.push(`Top folders: ${ix.structure.dirs.join(", ")}`);
  if (ix.php) {
    const p = ix.php;
    lines.push(`PHP: ${p.phpFiles} files${p.bladeFiles ? ` + ${p.bladeFiles} Blade templates` : ""}${p.version ? `, composer requires PHP ${p.version}` : ""}${p.frameworks?.length ? `, ${p.frameworks.join("/")}` : ""}`);
    if (p.controllers?.length) lines.push(`PHP controllers: ${p.controllers.slice(0, 15).join(", ")}`);
    if (p.models?.length) lines.push(`PHP models: ${p.models.slice(0, 15).join(", ")}`);
    if (p.routes?.length) lines.push(`PHP routes: ${p.routes.slice(0, 25).map((r) => `${r.method} ${r.path} (${r.file})`).join("; ")}`);
    if (p.databaseAccess?.length) lines.push(`Database access: ${p.databaseAccess.map((d) => `${d.kind} (${d.files} file${d.files === 1 ? "" : "s"})`).join(", ")}`);
    if (p.migrations?.length) lines.push(`Migrations: ${p.migrations.slice(0, 12).join(", ")}`);
    const tools = [...(p.analyzers?.phpunit || []), ...(p.analyzers?.phpstan || []), ...(p.analyzers?.psalm || []), ...(p.analyzers?.phpcs || [])];
    if (tools.length) lines.push(`PHP tool configs: ${tools.slice(0, 10).join(", ")}`);
  }
  return lines.join("\n");
}

/* ---------- file reads, lists and history ---------- */
function versionRow(proj, uid, version) {
  const v = Number(version);
  if (!Number.isInteger(v) || v < 1) throw new HttpError(400, "That version number isn't valid.");
  const row = db.get("SELECT * FROM project_versions WHERE project_id=? AND user_id=? AND version=?", proj.id, uid, v);
  if (!row) throw new HttpError(404, "That version of the project isn't in its history.");
  return row;
}
function tarFiles(snapshot) {
  let entries; try { entries = readTarball(Buffer.from(snapshot)); } catch { throw new HttpError(500, "That saved version couldn't be read."); }
  const out = new Map();
  for (const e of entries) if (e.type === "file") out.set(e.path, Buffer.from(e.data));
  return out;
}
function fileEntry(user, projectId, rawPath, version = null) {
  const proj = ownRow(user, projectId), uid = uidOf(user), p = safePath(rawPath);
  if (isSecretPath(p)) throw new HttpError(403, "Secret files are not stored in projects.");
  if (version != null && version !== "") {
    const row = versionRow(proj, uid, version), data = tarFiles(row.snapshot).get(p);
    if (!data) throw new HttpError(404, "That file isn't in that version of the project.");
    return { project: proj, path: p, data, size: data.length, sha256: sha256(data), isText: isTextName(p, data), language: langOf(p), updatedAt: row.created_at };
  }
  const row = db.get("SELECT * FROM project_files WHERE project_id=? AND user_id=? AND path=?", proj.id, uid, p);
  if (!row) throw new HttpError(404, "That file isn't in this project.");
  return { project: proj, path: p, data: Buffer.from(row.content), size: row.size, sha256: row.sha256, isText: !!row.is_text, language: row.language, updatedAt: row.updated_at };
}
export function readFile(user, projectId, path, { version = null } = {}) {
  const e = fileEntry(user, projectId, path, version);
  return { path: e.path, size: e.size, sha256: e.sha256, isText: e.isText, language: e.language, ...(e.isText ? { text: e.data.toString("utf8") } : { base64: e.data.toString("base64") }), updatedAt: e.updatedAt, version: version != null && version !== "" ? Number(version) : e.project.version };
}
export function readFileRaw(user, projectId, path, { version = null } = {}) {
  const e = fileEntry(user, projectId, path, version);
  return { path: e.path, data: e.data, size: e.size, sha256: e.sha256, isText: e.isText, language: e.language, updatedAt: e.updatedAt };
}
export function listFiles(user, projectId, { version = null } = {}) {
  const proj = ownRow(user, projectId), uid = uidOf(user);
  if (version != null && version !== "") {
    const row = versionRow(proj, uid, version);
    return [...tarFiles(row.snapshot)].sort(([a], [b]) => a.localeCompare(b)).map(([path, data]) => ({ path, size: data.length, sha256: sha256(data), isText: isTextName(path, data), language: langOf(path), updatedAt: row.created_at }));
  }
  return db.all("SELECT path, size, sha256, is_text, language, updated_at FROM project_files WHERE project_id=? AND user_id=? ORDER BY path", proj.id, uid).map((r) => ({ path: r.path, size: r.size, sha256: r.sha256, isText: !!r.is_text, language: r.language, updatedAt: r.updated_at }));
}
export function listVersions(user, projectId) {
  const proj = ownRow(user, projectId), uid = uidOf(user);
  return db.all("SELECT id, version, label, action, file_count, bytes, created_at FROM project_versions WHERE project_id=? AND user_id=? ORDER BY version DESC", proj.id, uid).map(versionOut);
}
export function versionChanges(user, projectId, from, to) {
  const proj = ownRow(user, projectId), uid = uidOf(user);
  const load = (v) => (Number(v) === 0 ? new Map() : tarFiles(versionRow(proj, uid, v).snapshot));
  const a = load(from), b = load(to), added = [], removed = [], modified = []; let unchanged = 0;
  for (const [p, data] of b) {
    if (!a.has(p)) added.push(p);
    else if (sha256(data) !== sha256(a.get(p))) modified.push(p);
    else unchanged++;
  }
  for (const p of a.keys()) if (!b.has(p)) removed.push(p);
  return { from: Number(from), to: Number(to), added: added.sort(), modified: modified.sort(), removed: removed.sort(), unchanged };
}

/* ---------- atomic edits and versions ---------- */
/**
 * Applies ops atomically and records one version: { type:"write", path, data } | { type:"delete", path } | { type:"rename", from, to }.
 * Returns { unchanged, project, version, changed, versionInfo? }. Nothing is reported saved until the transaction commits.
 */
export function commitChanges(user, projectId, ops, { label = "", action = "change", baseVersion } = {}) {
  const uid = uidOf(user);
  if (!Array.isArray(ops) || !ops.length || ops.length > 200) throw new HttpError(400, "That change isn't valid.");
  return db.tx(() => {
    const proj = ownRow(user, projectId);
    if (baseVersion != null && Number(baseVersion) !== proj.version) throw new HttpError(409, `The project changed since you opened it (now version ${proj.version}). Reload before saving.`, { conflict: true, version: proj.version });
    const rows = db.all("SELECT path, content, size, sha256, is_text, language FROM project_files WHERE project_id=? AND user_id=?", proj.id, uid);
    const files = new Map(rows.map((r) => [r.path, { data: Buffer.from(r.content), size: r.size, sha256: r.sha256, isText: !!r.is_text, language: r.language }]));
    const cur = new Map([...files].map(([p, f]) => [p, { sha256: f.sha256, size: f.size }]));
    for (const op of ops) {
      const type = op?.type || (op?.delete ? "delete" : op?.from && op?.to ? "rename" : "write");
      if (type === "write") {
        const p = writablePath(op.path);
        const conflict = [...files.keys()].find((x) => x !== p && x.toLowerCase() === p.toLowerCase());
        if (conflict) throw new HttpError(409, `A different file already uses that name (${conflict}).`);
        const data = op.data == null ? Buffer.alloc(0) : Buffer.isBuffer(op.data) ? op.data : op.data instanceof Uint8Array ? Buffer.from(op.data) : Buffer.from(String(op.data), "utf8");
        if (data.length > LIMITS.fileBytes) throw new HttpError(413, `A file can be up to ${LIMITS.fileBytes / MB} MB.`);
        files.set(p, { data, size: data.length, sha256: sha256(data), isText: isTextName(p, data), language: langOf(p) });
      } else if (type === "delete") {
        const p = safePath(op.path);
        if (!files.has(p)) throw new HttpError(404, `That file isn't in this project (${p}).`);
        files.delete(p);
      } else if (type === "rename") {
        const from = safePath(op.from), to = writablePath(op.to);
        if (!files.has(from)) throw new HttpError(404, `That file isn't in this project (${from}).`);
        if (from === to) continue;
        const conflict = [...files.keys()].find((x) => x !== from && x.toLowerCase() === to.toLowerCase());
        if (conflict) throw new HttpError(409, "That file name is already used in this project.");
        const f = files.get(from); files.delete(from);
        files.set(to, { ...f, isText: isTextName(to, f.data), language: langOf(to) });
      } else throw new HttpError(400, "That file change isn't supported.");
    }
    let totalBytes = 0, count = 0;
    for (const f of files.values()) { totalBytes += f.size; count++; }
    if (count > LIMITS.files) throw new HttpError(413, `A project can hold up to ${LIMITS.files} files.`);
    if (totalBytes > LIMITS.projectBytes) throw new HttpError(413, `A project can be up to ${LIMITS.projectBytes / MB} MB.`);
    const deletes = [...cur.keys()].filter((p) => !files.has(p));
    const upserts = [...files].filter(([p, f]) => { const old = cur.get(p); return !old || old.sha256 !== f.sha256 || old.size !== f.size; });
    if (!deletes.length && !upserts.length) return { unchanged: true, project: projectOut(proj), version: proj.version, changed: [] };

    const snapshot = writeTarball([...files].map(([p, f]) => ({ path: p, data: f.data })));
    const other = db.get("SELECT COALESCE(SUM(bytes),0) AS n FROM projects WHERE user_id=? AND id<>?", uid, proj.id)?.n || 0;
    const history = db.get("SELECT COALESCE(SUM(LENGTH(snapshot)),0) AS n FROM project_versions WHERE user_id=?", uid)?.n || 0;
    const used = other + totalBytes + history + snapshot.length;
    if (used > LIMITS.userBytes) throw new HttpError(413, "Your project storage is full. Delete a project, some files or old versions to free space.", { quota: true, quotaBytes: LIMITS.userBytes, usedBytes: used });

    for (const p of deletes) db.run("DELETE FROM project_files WHERE project_id=? AND user_id=? AND path=?", proj.id, uid, p);
    const at = now();
    for (const [p, f] of upserts) {
      db.run(`INSERT INTO project_files (project_id,path,user_id,content,size,sha256,is_text,language,updated_at) VALUES (?,?,?,?,?,?,?,?,?)
        ON CONFLICT(project_id,path) DO UPDATE SET user_id=excluded.user_id, content=excluded.content, size=excluded.size, sha256=excluded.sha256, is_text=excluded.is_text, language=excluded.language, updated_at=excluded.updated_at`,
        proj.id, p, uid, f.data, f.size, f.sha256, f.isText ? 1 : 0, f.language, at);
    }
    const version = proj.version + 1;
    const vid = newId("pv"), vlabel = cleanText(label, 120), vaction = cleanText(action, 30) || "change";
    db.run("INSERT INTO project_versions (id,project_id,user_id,version,label,action,snapshot,file_count,bytes,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
      vid, proj.id, uid, version, vlabel, vaction, snapshot, count, totalBytes, at);
    const cutoff = db.get("SELECT version FROM project_versions WHERE project_id=? AND user_id=? ORDER BY version DESC LIMIT 1 OFFSET ?", proj.id, uid, Math.max(0, LIMITS.versions - 1));
    if (cutoff) db.run("DELETE FROM project_versions WHERE project_id=? AND user_id=? AND version < ?", proj.id, uid, cutoff.version);
    const idx = buildIndex(files);
    db.run("UPDATE projects SET version=?, file_count=?, bytes=?, index_json=?, updated_at=? WHERE id=? AND user_id=?", version, count, totalBytes, JSON.stringify(idx), at, proj.id, uid);
    const changed = [...new Set([...deletes, ...upserts.map(([p]) => p)])];
    audit(uid, proj.id, `project.${vaction}`, `${changed.length} changed, ${count} files, ${totalBytes} bytes${vlabel ? ` — ${vlabel}` : ""}`);
    return { unchanged: false, project: projectOut(db.get("SELECT * FROM projects WHERE id=?", proj.id)), version, changed, versionInfo: { id: vid, version, label: vlabel, action: vaction, fileCount: count, bytes: totalBytes, createdAt: at } };
  });
}

export function restoreVersion(user, projectId, version) {
  const proj = ownRow(user, projectId), uid = uidOf(user), row = versionRow(proj, uid, version);
  const target = tarFiles(row.snapshot);
  for (const p of target.keys()) writablePath(p);
  const current = db.all("SELECT path FROM project_files WHERE project_id=? AND user_id=?", proj.id, uid).map((r) => r.path);
  const ops = [];
  for (const p of current) if (!target.has(p)) ops.push({ type: "delete", path: p });
  for (const [p, data] of target) ops.push({ type: "write", path: p, data });
  const res = commitChanges(user, projectId, ops, { label: `Restored version ${row.version}`, action: "restore" });
  return res;
}

/* ---------- retrieval for prompts ---------- */
/** Relevant-file retrieval with a byte budget, so whole projects are never sent to an AI provider. */
export function projectContext(user, projectId, { query = "", maxBytes = 60_000, maxFiles = 8 } = {}) {
  const proj = ownRow(user, projectId), uid = uidOf(user);
  const budget = Math.max(500, Math.min(200_000, Number(maxBytes) || 60_000)), capFiles = Math.max(1, Math.min(20, Number(maxFiles) || 8));
  const tokens = [...new Set(String(query || "").toLowerCase().split(/[^a-z0-9_]+/).filter((w) => w.length >= 3))].slice(0, 12);
  const rows = db.all("SELECT path, content, size, is_text FROM project_files WHERE project_id=? AND user_id=? ORDER BY path", proj.id, uid);
  const candidates = rows.filter((r) => r.is_text && r.size <= 200_000 && !isSecretPath(r.path)).map((r) => {
    const text = Buffer.from(r.content).toString("utf8"), lowerPath = r.path.toLowerCase(), lowerText = text.toLowerCase();
    let score = 0;
    for (const t of tokens) {
      if (lowerPath.includes(t)) score += 4;
      let at = -1, n = 0; while (n < 4 && (at = lowerText.indexOf(t, at + 1)) >= 0) n++;
      score += n;
    }
    return { path: r.path, text, size: r.size, score };
  });
  let picked;
  if (tokens.length) {
    const hit = candidates.filter((c) => c.score > 0).sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
    picked = hit.length ? hit : [];
  } else picked = [];
  if (!picked.length) {
    const priority = (p) => /^(?:composer\.json|package\.json|requirements\.txt)$/i.test(p) ? 0 : /(^|\/)readme[^/]*$/i.test(p) ? 1 : 2;
    picked = [...candidates].sort((a, b) => priority(a.path) - priority(b.path) || a.path.localeCompare(b.path));
  }
  const files = []; let used = 0, truncated = false;
  for (const c of picked) {
    if (files.length >= capFiles) { truncated = true; break; }
    const remaining = budget - used;
    if (remaining < 64) { truncated = true; break; }
    const bytes = Buffer.byteLength(c.text, "utf8");
    let text = c.text;
    if (bytes > remaining) {
      text = Buffer.from(c.text, "utf8").subarray(0, remaining).toString("utf8");
      if (text.length === c.text.length) text = text.slice(0, Math.max(0, remaining - 1));
      truncated = true;
    }
    files.push({ path: c.path, text });
    used += Buffer.byteLength(text, "utf8");
  }
  const out = projectOut(proj);
  return { project: out, summary: describeProject(out), files, truncated, totalFiles: rows.length, bytesUsed: used };
}

/** Every text file (for clients like SIMCODE); binary files are listed as skipped. */
export function readAllTextFiles(user, projectId, { version = null } = {}) {
  const proj = ownRow(user, projectId), uid = uidOf(user);
  const meta = listFiles(user, projectId, { version });
  const files = [], skipped = [];
  for (const f of meta) {
    if (!f.isText) { skipped.push(f.path); continue; }
    const raw = readFileRaw(user, projectId, f.path, { version });
    files.push({ path: raw.path, text: raw.data.toString("utf8"), size: raw.size });
  }
  return { files, skipped, version: version != null && version !== "" ? Number(version) : proj.version, project: { id: proj.id, name: proj.name } };
}

/** Case-insensitive text search across a project's text files (bounded scan). → { matches, count, truncated }. */
export function searchProject(user, projectId, pattern, { max = 40 } = {}) {
  const proj = ownRow(user, projectId), uid = uidOf(user), q = cleanText(pattern, 80);
  if (!q) throw new HttpError(400, "Give words to search for.");
  const needle = q.toLowerCase(), limit = Math.max(1, Math.min(100, Number(max) || 40));
  const rows = db.all("SELECT path, content, size, is_text FROM project_files WHERE project_id=? AND user_id=? ORDER BY path", proj.id, uid);
  const matches = []; let scanned = 0;
  for (const r of rows) {
    if (!r.is_text || r.size > 500_000 || isSecretPath(r.path)) continue;
    if (r.path.toLowerCase().includes(needle)) matches.push({ path: r.path, line: 0, text: r.path });
    if (matches.length >= limit) break;
    scanned += r.size; if (scanned > 8 * 1024 * 1024) break;
    const text = Buffer.from(r.content).toString("utf8"), lower = text.toLowerCase();
    let at = -1, count = 0;
    while (count < 5 && (at = lower.indexOf(needle, at + 1)) >= 0) {
      count++;
      if (matches.length >= limit) break;
      const start = text.lastIndexOf("\n", at) + 1, end = text.indexOf("\n", at);
      matches.push({ path: r.path, line: text.slice(0, at).split("\n").length, text: text.slice(start, end < 0 ? text.length : end).trim().slice(0, 240) });
    }
    if (matches.length >= limit) break;
  }
  return { matches, count: matches.length, truncated: matches.length >= limit };
}

/* ---------- archives and export ---------- */
const zipName = (name, suffix = "") => { const base = cleanText(name, 60).replace(/[^A-Za-z0-9._ -]+/g, "").trim().replace(/\s+/g, "-") || "project"; return `${base}${suffix}.zip`; };
/** Builds a fresh ZIP of the latest (or chosen) version, excluding secret and ignored paths. Returns the bytes; never a stale link. */
export function buildArchive(user, projectId, { version = null } = {}) {
  const proj = ownRow(user, projectId), uid = uidOf(user);
  let entries;
  if (version != null && version !== "") {
    const row = versionRow(proj, uid, version);
    entries = [...tarFiles(row.snapshot)].map(([path, data]) => ({ path, data }));
  } else {
    entries = db.all("SELECT path, content FROM project_files WHERE project_id=? AND user_id=? ORDER BY path", proj.id, uid).map((r) => ({ path: r.path, data: Buffer.from(r.content) }));
  }
  const safe = entries.filter((e) => { try { const p = safePath(e.path); return p === e.path && !isSecretPath(p) && !isIgnoredPath(p); } catch { return false; } });
  const buffer = writeZip(safe);
  if (buffer.length > LIMITS.archiveBytes) throw new HttpError(413, "That project is too large to download as one archive.");
  try {
    const z = readZip(buffer, { maxEntryBytes: LIMITS.fileBytes, maxTotalBytes: LIMITS.projectBytes + MB, maxEntries: LIMITS.zipEntries });
    if (z.names.length !== safe.length) throw new Error("entry count");
  } catch { throw new HttpError(500, "The project archive couldn't be verified, so no download was made. Try again."); }
  const vNum = version != null && version !== "" ? Number(version) : proj.version;
  audit(uid, proj.id, "project.export", `${safe.length} files, version ${vNum}`);
  return { buffer, filename: zipName(proj.name, version != null && version !== "" ? `-v${vNum}` : ""), bytes: buffer.length, fileCount: safe.length, version: vNum };
}

/* ---------- ZIP import ---------- */
const archiveError = (e) => { const msg = String(e?.message || e || ""); if (/too large|too many entries/i.test(msg)) return new HttpError(413, "That archive is too large or unpacks to more than Simrah allows."); if (/link|duplicate/i.test(msg)) return new HttpError(400, `That archive can't be accepted: ${msg.slice(0, 160)}`); return new HttpError(400, "That file isn't a readable ZIP archive."); };

/** Validated extraction of a project ZIP. Secrets and junk folders are skipped and reported; unsafe entries reject the archive. */
export function extractZip(buf, limits = LIMITS) {
  if (!Buffer.isBuffer(buf) || !buf.length) throw new HttpError(400, "The archive is empty.");
  if (buf.length > limits.archiveBytes) throw new HttpError(413, `That archive is larger than ${limits.archiveBytes / MB} MB.`);
  let zip; try { zip = readZip(buf, { maxEntryBytes: limits.fileBytes, maxTotalBytes: limits.projectBytes, maxEntries: limits.zipEntries }); } catch (e) { throw archiveError(e); }
  const names = zip.names.filter((n) => n && !n.endsWith("/"));
  if (!names.length) throw new HttpError(400, "That archive has no files in it.");
  const normalized = names.map((n) => n.replace(/\\/g, "/"));
  // Validate every entry path before any wrapper-folder stripping, so "../x" can never be rewritten into a safe name.
  for (const n of normalized) { try { safePath(n); } catch { throw new HttpError(400, "The archive contains an unsafe file path."); } }
  const tops = new Set(normalized.map((n) => n.split("/")[0]));
  const first = [...tops][0] || "";
  const MARKER = /^(?:composer\.(?:json|lock)|package\.json|requirements\.txt|pyproject\.toml|manage\.py|artisan|wp-config\.php|index\.php|index\.html|public\/index\.php|go\.mod|cargo\.toml|gemfile|pom\.xml|build\.gradle)$/i;
  const nested = normalized.every((n) => n.includes("/")) ? normalized.map((n) => n.slice(first.length + 1)) : [];
  // Strip a single wrapper folder (like a GitHub download) only when it clearly wraps a project root.
  const wrapper = tops.size === 1 && nested.length && !STANDARD_TOP.has(first.toLowerCase()) && nested.some((p) => MARKER.test(p)) ? first : "";
  const files = new Map(), lower = new Set(), skipped = []; let total = 0;
  for (let i = 0; i < names.length; i++) {
    let raw = normalized[i];
    if (wrapper) { raw = raw.slice(wrapper.length + 1); if (!raw) continue; }
    let rel; try { rel = safePath(raw); } catch { throw new HttpError(400, "The archive contains an unsafe file path."); }
    if (isIgnoredPath(rel)) { skipped.push({ path: rel, reason: "ignored" }); continue; }
    if (isSecretPath(rel)) { skipped.push({ path: rel, reason: "secret" }); continue; }
    const key = rel.toLowerCase();
    if (lower.has(key)) throw new HttpError(400, "The archive contains the same file path twice.");
    if (files.size >= limits.files) throw new HttpError(413, `A project can hold up to ${limits.files} files.`);
    let data; try { data = zip.read(names[i]); } catch (e) { throw archiveError(e); }
    if (!data) continue;
    if (data.length > limits.fileBytes) throw new HttpError(413, `A file can be up to ${limits.fileBytes / MB} MB.`);
    total += data.length;
    if (total > limits.projectBytes) throw new HttpError(413, `A project can be up to ${limits.projectBytes / MB} MB.`);
    lower.add(key); files.set(rel, data);
  }
  if (!files.size) throw new HttpError(400, "No project files were found in that archive (only secrets or ignored folders).");
  return { files: [...files].map(([path, data]) => ({ path, data })), skipped, bytes: total, wrapper };
}

/** Creates a project from a ZIP or imports into an existing one, atomically (one version). */
export function importArchive(user, { zip, projectId = null, name = "", conversationId = null, source = "zip", label = "" } = {}) {
  uidOf(user);
  const ex = extractZip(zip);
  const ops = ex.files.map((f) => ({ type: "write", path: f.path, data: f.data }));
  return db.tx(() => {
    let pid = projectId;
    if (pid == null || pid === "") pid = createRow(user, { name: name || ex.wrapper || "Uploaded project", source: source || "zip", conversationId });
    else ownRow(user, pid);
    const res = commitChanges(user, pid, ops, { label: label || `Uploaded ${ex.files.length} files`, action: "import" });
    return { ...res, skipped: ex.skipped, imported: ex.files.map((f) => f.path) };
  });
}

/** Imports already-extracted files into a project (one version). Paths are validated; secrets are refused. */
export function importFiles(user, projectId, files, { label = "", action = "import" } = {}) {
  const ops = [];
  for (const f of files || []) {
    const p = writablePath(f.path);
    const data = Buffer.isBuffer(f.data) ? f.data : f.data instanceof Uint8Array ? Buffer.from(f.data) : Buffer.from(String(f.data ?? ""), "utf8");
    ops.push({ type: "write", path: p, data });
  }
  if (!ops.length) throw new HttpError(400, "No files were given.");
  return commitChanges(user, projectId, ops, { label: label || `Imported ${ops.length} files`, action });
}

/* ---------- cleanup ---------- */
export function deleteProject(user, projectId) {
  const uid = uidOf(user);
  return db.tx(() => {
    const proj = ownRow(user, projectId);
    const versions = db.get("SELECT COUNT(*) AS n FROM project_versions WHERE project_id=? AND user_id=?", proj.id, uid)?.n || 0;
    db.run("DELETE FROM project_library_folders WHERE project_id=? AND user_id=?", proj.id, uid);
    db.run("DELETE FROM project_library_versions WHERE project_id=? AND user_id=?", proj.id, uid);
    db.run("DELETE FROM project_library_items WHERE project_id=? AND user_id=?", proj.id, uid);
    db.run("DELETE FROM project_messages WHERE project_id=? AND user_id=?", proj.id, uid);
    db.run("DELETE FROM project_conversations WHERE project_id=? AND user_id=?", proj.id, uid);
    db.run("DELETE FROM project_tasks WHERE project_id=? AND user_id=?", proj.id, uid);
    db.run("DELETE FROM agent_runs WHERE project_id=? AND user_id=?", proj.id, uid);
    db.run("DELETE FROM project_files WHERE project_id=? AND user_id=?", proj.id, uid);
    db.run("DELETE FROM project_versions WHERE project_id=? AND user_id=?", proj.id, uid);
    db.run("DELETE FROM projects WHERE id=? AND user_id=?", proj.id, uid);
    audit(uid, proj.id, "project.delete", `${proj.file_count} files, ${versions} versions, ${proj.bytes} bytes`);
    return { deleted: { projectId: proj.id, files: proj.file_count, versions, bytes: proj.bytes } };
  });
}
/** Removes rows left behind by a crash or a manual database edit. */
export function cleanupOrphans() {
  const files = Number(db.run("DELETE FROM project_files WHERE project_id NOT IN (SELECT id FROM projects)").changes || 0);
  const versions = Number(db.run("DELETE FROM project_versions WHERE project_id NOT IN (SELECT id FROM projects)").changes || 0);
  const library = Number(db.run("DELETE FROM project_library_items WHERE project_id NOT IN (SELECT id FROM projects)").changes || 0);
  const libraryVersions = Number(db.run("DELETE FROM project_library_versions WHERE project_id NOT IN (SELECT id FROM projects)").changes || 0);
  const conversations = Number(db.run("DELETE FROM project_conversations WHERE project_id NOT IN (SELECT id FROM projects)").changes || 0);
  const messages = Number(db.run("DELETE FROM project_messages WHERE project_id NOT IN (SELECT id FROM projects)").changes || 0);
  return { files, versions, library, libraryVersions, conversations, messages };
}