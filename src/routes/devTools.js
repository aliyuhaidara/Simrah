import { accessSync, constants as FS, createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statfsSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { aiEnabled, config } from "../config.js";
import { db } from "../db.js";
import { HttpError, readJson, securityHeaders } from "../http.js";
import { AUDIENCE_TYPES, FEATURES, featureAudience, saveFeatureAudience } from "../control.js";
import { completeFull } from "../engine/ai.js";
import { clearLog, readLog } from "../serverLog.js";
import { readTarball, writeTarball } from "../tarball.js";
import { flushTraffic, trafficReport } from "../traffic.js";
import { protect } from "../safeStart.js";
import { packTexts } from "../storage.js";

/*
 * v1.28 more developer tools (Administration → Developer), so the administrator can run the app from a phone:
 *
 *   GET    /api/admin/dev/logs            the server log (console output, failed and slow requests); DELETE clears it
 *   GET    /api/admin/dev/traffic         the data dashboard: what the server sent, by kind, and what compression saved
 *   GET    /api/admin/dev/backup          downloads a copy of the whole database (a consistent snapshot)
 *   POST   /api/admin/dev/sql-write       { sql, apply, confirm:"APPLY" } INSERT, UPDATE, DELETE or REPLACE: tried first
 *                                         and undone (dry run); applied only with confirm, after a database backup
 *   POST   /api/admin/dev/ai              { prompt, fast } a test prompt to the AI engine, with time and tokens
 *   GET    /api/admin/dev/ai              the last 30 AI calls
 *   GET    /api/admin/dev/audience        who sees each part of the app; PUT { feature: [types] } to change it
 *   GET    /api/admin/dev/update          version, updates installed from here, backups to roll back to
 *   POST   /api/admin/dev/update          the update .tar.gz as the body: checked and held, nothing changes yet
 *   POST   /api/admin/dev/update/apply    installs the held update (keeping a copy of every file it replaces), restarts
 *   POST   /api/admin/dev/update/rollback/:id   puts the files back as they were before that update, restarts
 *   POST   /api/admin/dev/diagnostics     read-only database, disk, data-folder, queue and configuration checks
 *   POST   /api/admin/dev/restart         restarts the app (cPanel's Passenger or LiteSpeed starts it again at once)
 *
 * Everything that changes something is in the administrators' log.
 */
const MAX_UPDATE = 60 * 1048576;
const KEEP_BACKUPS = 5;
// What an update may contain: the app's code and its notes. Never the data folder, settings or anything outside.
export const ALLOWED = /^(public|src|tools|vendor|tests)\/[^\0\\]+$|^(CHANGELOG\.md|MONETIZATION\.md|README\.md|PLAN\.md|package\.json|server\.js|\.env\.example)$/;

const updatesDir = () => resolve(config.dataDir, "updates");
const backupsDir = () => resolve(config.dataDir, "backups");
const readHistory = () => { try { return JSON.parse(readFileSync(resolve(updatesDir(), "history.json"), "utf8")); } catch { return []; } };
const writeHistory = (h) => { mkdirSync(updatesDir(), { recursive: true }); writeFileSync(resolve(updatesDir(), "history.json"), JSON.stringify(h.slice(-40), null, 1)); };
const stamp = () => new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const appVersion = () => { try { return JSON.parse(readFileSync(resolve(config.root, "package.json"), "utf8")).version; } catch { return "?"; } };
const cmpVersion = (a, b) => { const x = String(a).split(".").map(Number), y = String(b).split(".").map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };

/** The files of an update, checked: [{ rel, data }], its version and the top of its changelog. */
export function checkUpdate(buf) {
  let entries;
  try { entries = readTarball(buf); } catch (e) { throw new HttpError(400, e.message.startsWith("This isn't") ? e.message : "That file couldn't be opened. Send the .tar.gz update file exactly as it was given to you."); }
  const files = entries.filter((e) => e.type === "file");
  if (!files.length) throw new HttpError(400, "That file is empty.");
  const odd = entries.find((e) => e.type !== "file" && e.type !== "dir");
  if (odd) throw new HttpError(400, `The update contains a link or special file (${odd.path}), which isn't allowed.`);
  // The update's files sit in a "studyloop/" folder (or another single top folder): that folder is the app's folder.
  const tops = new Set(files.map((f) => f.path.replace(/^\.\//, "").split("/")[0]));
  const strip = tops.size === 1 && !files.some((f) => !f.path.replace(/^\.\//, "").includes("/")) ? [...tops][0] + "/" : "";
  const out = [];
  for (const f of files) {
    const rel = f.path.replace(/^\.\//, "").slice(strip.length);
    if (!rel || rel.split("/").some((p) => p === ".." || p === "") || rel.startsWith("/")) throw new HttpError(400, `The update has a file outside the app's folder (${f.path}).`);
    if (!ALLOWED.test(rel)) throw new HttpError(400, `The update has a file that isn't part of the app's code (${rel}). Nothing was changed.`);
    out.push({ rel, data: f.data });
  }
  const pkg = out.find((f) => f.rel === "package.json");
  let version = null;
  try { version = pkg ? JSON.parse(pkg.data.toString("utf8")).version : null; } catch { /* unreadable */ }
  if (!version) throw new HttpError(400, "This doesn't look like a Simrah update: it has no package.json with a version.");
  if (!out.some((f) => f.rel.startsWith("src/")) && !out.some((f) => f.rel.startsWith("public/"))) throw new HttpError(400, "This update has no app code in it.");
  const log = out.find((f) => f.rel === "CHANGELOG.md")?.data.toString("utf8") || "";
  const firstHeading = log.search(/^## /m);
  const nextHeading = firstHeading < 0 ? -1 : log.slice(firstHeading + 1).search(/^## /m);
  const notesEnd = nextHeading < 0 ? log.length : firstHeading + 1 + nextHeading;
  return { files: out, version, notes: firstHeading < 0 ? "" : log.slice(firstHeading, notesEnd).trim().slice(0, 3000) };
}

export const inRoot = (rel) => {
  const target = resolve(config.root, rel);
  if (!target.startsWith(resolve(config.root) + sep)) throw new HttpError(400, `Refused: ${rel}`);
  return target;
};
export function writeAtomic(target, data) {
  mkdirSync(dirname(target), { recursive: true });
  const tmp = `${target}.lws-${process.pid}.tmp`;
  writeFileSync(tmp, data);
  renameSync(tmp, target);
}
function pruneBackups() {
  try {
    const list = readdirSync(updatesDir()).filter((f) => /^backup-.*\.tar\.gz$/.test(f)).sort();
    for (const f of list.slice(0, Math.max(0, list.length - KEEP_BACKUPS))) rmSync(resolve(updatesDir(), f), { force: true });
  } catch { /* none yet */ }
}

/** Puts the update's files in place. A copy of every file it replaces (and a list of the ones it adds) is kept first. */
export function installFiles(update, { by = "" } = {}) {
  const from = appVersion();
  const replaced = [], added = [], same = [];
  for (const f of update.files) {
    const target = inRoot(f.rel);
    if (!existsSync(target)) { added.push(f.rel); continue; }
    const old = readFileSync(target);
    if (old.equals(f.data)) same.push(f.rel);
    else replaced.push({ path: f.rel, data: old });
  }
  mkdirSync(updatesDir(), { recursive: true });
  const id = `${stamp()}-${from}-to-${update.version}`;
  const backup = `backup-${id}.tar.gz`;
  writeFileSync(resolve(updatesDir(), backup), writeTarball([...replaced, { path: ".rollback.json", data: JSON.stringify({ from, to: update.version, added, at: new Date().toISOString() }) }]));
  const sameSet = new Set(same);
  for (const f of update.files) if (!sameSet.has(f.rel)) protect(config.dataDir, f.rel, { label: `Update ${from} → ${update.version}` }); // v1.42 safe start
  for (const f of update.files) if (!sameSet.has(f.rel)) writeAtomic(inRoot(f.rel), f.data);
  const entry = { id, kind: "update", from, to: update.version, at: new Date().toISOString(), by, changed: replaced.length, added: added.length, unchanged: same.length, backup };
  writeHistory([...readHistory(), entry]);
  pruneBackups();
  return entry;
}

/** Puts back the files an update replaced and removes the ones it added. */
export function rollbackFiles(id, { by = "" } = {}) {
  const entry = readHistory().find((h) => h.id === id && h.kind === "update");
  if (!entry) throw new HttpError(404, "That update isn't in the list.");
  const file = resolve(updatesDir(), entry.backup);
  if (!existsSync(file)) throw new HttpError(410, "The copy kept before that update has been removed (only the last five are kept).");
  const files = readTarball(readFileSync(file)).filter((e) => e.type === "file");
  const meta = JSON.parse(files.find((f) => f.path === ".rollback.json")?.data.toString("utf8") || "{}");
  let restored = 0, removed = 0;
  for (const f of files) {
    if (f.path === ".rollback.json" || !ALLOWED.test(f.path)) continue;
    protect(config.dataDir, f.path, { label: `Rollback to ${entry.from}` });
    writeAtomic(inRoot(f.path), f.data);
    restored++;
  }
  for (const rel of meta.added || []) {
    if (!ALLOWED.test(rel)) continue;
    protect(config.dataDir, rel, { label: `Rollback to ${entry.from}` });
    try { rmSync(inRoot(rel), { force: true }); removed++; } catch { /* already gone */ }
  }
  const back = { id: `${stamp()}-rollback`, kind: "rollback", of: id, from: entry.to, to: entry.from, at: new Date().toISOString(), by, restored, removed };
  writeHistory([...readHistory(), back]);
  return back;
}

/** How this server is started again once the app stops. */
export function restartMode() {
  const argv = process.argv.join(" ");
  if (typeof globalThis.PhusionPassenger !== "undefined" || process.env.PASSENGER_APP_ENV || process.env.PASSENGER_BASE_URI || /passenger|node-loader/i.test(argv)) return "passenger";
  if (/lsnode/i.test(argv) || process.env.LSNODE_ROOT) return "litespeed";
  if (process.env.pm_id !== undefined) return "pm2";
  if (process.env.RESTART_BY_EXIT === "1") return "supervisor";
  return "";
}
/** Restarts the app: tmp/restart.txt (read by Passenger and LiteSpeed) and, where something starts it again, a clean exit. */
export function restartApp() {
  if (!process.env.NODE_TEST_CONTEXT) try { mkdirSync(resolve(config.root, "tmp"), { recursive: true }); writeFileSync(resolve(config.root, "tmp", "restart.txt"), new Date().toISOString()); } catch { /* read-only: the exit below still works */ }
  const mode = restartMode();
  if (mode && !process.env.NODE_TEST_CONTEXT) {
    setTimeout(() => { try { flushTraffic(); } catch { /* closing */ } process.exit(0); }, 1500);
    return { restarting: true, mode, note: "The app is restarting. It will be back in a few seconds." };
  }
  return { restarting: false, mode: mode || "manual", note: "The files are in place. To finish, restart the app: cPanel → Setup Node.js App → Restart." };
}

/** A query that changes rows: one INSERT, UPDATE, DELETE or REPLACE. */
export function checkWriteSql(sql) {
  const q = String(sql || "").trim().replace(/;\s*$/, "");
  if (!q) throw new HttpError(400, "Write a statement first.");
  if (q.length > 8000) throw new HttpError(400, "That statement is too long.");
  if (q.includes(";")) throw new HttpError(400, "One statement at a time.");
  const head = q.replace(/^(\s|--[^\n]*\n|\/\*[\s\S]*?\*\/)+/, "").slice(0, 10).toUpperCase();
  if (!/^(INSERT|UPDATE|DELETE|REPLACE|WITH)\b/.test(head)) throw new HttpError(400, "Changes here are INSERT, UPDATE, DELETE or REPLACE. To read, use the console above.");
  if (/\b(ATTACH|DETACH|VACUUM|PRAGMA|DROP|ALTER|CREATE|load_extension|writefile|readfile)\b/i.test(q)) throw new HttpError(400, "That isn't allowed here: tables and settings can't be dropped or altered from the app.");
  if (/^\s*(DELETE\s+FROM|UPDATE)\s+\S+\s*$/i.test(q) || (/^\s*UPDATE\b/i.test(q) && !/\bWHERE\b/i.test(q)) || (/^\s*DELETE\b/i.test(q) && !/\bWHERE\b/i.test(q))) throw new HttpError(400, "Add a WHERE so it changes only the rows you mean (an UPDATE or DELETE without one changes every row).");
  return q;
}
export function backupDatabase(name) {
  mkdirSync(backupsDir(), { recursive: true });
  const file = resolve(backupsDir(), name);
  rmSync(file, { force: true });
  db.run("VACUUM INTO ?", file);
  const list = readdirSync(backupsDir()).filter((f) => f.startsWith("before-sql-")).sort();
  for (const f of list.slice(0, Math.max(0, list.length - KEEP_BACKUPS))) rmSync(resolve(backupsDir(), f), { force: true });
  return file;
}

export function registerDevTools(router, { requireAdmin, adminLog, version }) {
  router.post("/api/admin/dev/diagnostics", (ctx) => {
    const admin = requireAdmin(ctx);
    const started = Date.now();
    const checks = [];
    let quick = "unavailable", foreignKeys = null;
    try {
      const rows = db.all("PRAGMA quick_check");
      quick = rows.length === 1 ? String(rows[0].quick_check || "unavailable") : `${rows.length} issue(s)`;
      foreignKeys = db.all("PRAGMA foreign_key_check").length;
      checks.push({ id: "database", label: "Database integrity", status: quick === "ok" && foreignKeys === 0 ? "ok" : "fail", detail: quick === "ok" ? `Quick check passed · ${foreignKeys} foreign-key issues` : quick });
    } catch (e) { checks.push({ id: "database", label: "Database integrity", status: "fail", detail: String(e.message || e).slice(0, 180) }); }

    let dataAccess = true;
    try { accessSync(config.dataDir, FS.R_OK | FS.W_OK); }
    catch { dataAccess = false; }
    checks.push({ id: "data", label: "Application data folder", status: dataAccess ? "ok" : "fail", detail: dataAccess ? "Readable and writable" : "The app cannot read and write its data folder" });

    const memory = process.memoryUsage();
    const uptimeMinutes = Math.floor(process.uptime() / 60);
    checks.push({ id: "runtime", label: "Node process", status: "info", detail: `Node ${process.version} · running ${Math.floor(uptimeMinutes / 60)}h ${uptimeMinutes % 60}m · memory RSS ${Math.round(memory.rss / 1048576)} MB · heap ${Math.round(memory.heapUsed / 1048576)} of ${Math.round(memory.heapTotal / 1048576)} MB` });

    try {
      const s = statfsSync(config.dataDir);
      const freeBytes = s.bavail * s.bsize, totalBytes = s.blocks * s.bsize;
      const freePercent = totalBytes ? Math.round(freeBytes / totalBytes * 100) : null;
      const low = freeBytes < 512 * 1048576 || (freePercent !== null && freePercent < 10);
      checks.push({ id: "disk", label: "Underlying filesystem space", status: low ? "warn" : "ok", freeBytes, totalBytes, freePercent, detail: `${Math.round(freePercent ?? 0)}% free on the server volume. This is not the cPanel account quota.` });
    } catch { checks.push({ id: "disk", label: "Underlying filesystem space", status: "info", detail: "The host does not report volume space to the app. Check the cPanel account quota for your package limit." }); }

    try {
      const queued = db.get("SELECT COUNT(*) AS n, MIN(created_at) AS oldest FROM jobs WHERE status='queued'");
      const running = db.get("SELECT COUNT(*) AS n, MIN(updated_at) AS oldest FROM jobs WHERE status='running'");
      const queueAge = (stamp) => stamp ? Math.max(0, Math.round((Date.now() - Date.parse(stamp)) / 60_000)) : 0;
      const queuedMinutes = queueAge(queued.oldest), runningMinutes = queueAge(running.oldest);
      const stuck = (queued.n > 0 && queuedMinutes > 20) || (running.n > 0 && runningMinutes > 30);
      const failed24h = db.get("SELECT COUNT(*) AS n FROM jobs WHERE status='failed' AND updated_at>=?", new Date(Date.now() - 86_400_000).toISOString()).n;
      checks.push({ id: "jobs", label: "Background jobs", status: stuck ? "warn" : "ok", queued: queued.n, running: running.n, failed24h, detail: `${queued.n} queued${queued.n ? ` · oldest ${queuedMinutes} min` : ""} · ${running.n} running${running.n ? ` · oldest update ${runningMinutes} min ago` : ""}` });
    } catch (e) { checks.push({ id: "jobs", label: "Background jobs", status: "fail", detail: `Could not read the job queue: ${String(e.message || e).slice(0, 150)}` }); }

    checks.push({ id: "origin", label: "Public app address", status: config.production && !config.origin ? "warn" : "ok", detail: config.origin ? "Configured" : config.production ? "APP_ORIGIN is not set in production" : "Using the request address" });
    checks.push({ id: "ai", label: "AI engine", status: aiEnabled() ? "ok" : "info", detail: aiEnabled() ? `${config.ai.provider} · ${config.ai.model}` : "Not configured; the built-in study engine remains available" });
    checks.push({ id: "email", label: "Email", status: config.mail.host && config.mail.from ? "ok" : "info", detail: config.mail.host && config.mail.from ? "SMTP settings are present" : "Not configured (optional)" });

    const beforeLog = { failed: checks.filter((x) => x.status === "fail").length, warnings: checks.filter((x) => x.status === "warn").length, passed: checks.filter((x) => x.status === "ok").length };
    try { adminLog(admin, "dev-diagnostics", null, `${beforeLog.failed} failed · ${beforeLog.warnings} warnings · ${beforeLog.passed} passed`); }
    catch { checks.push({ id: "audit-log", label: "Administrator activity log", status: "fail", detail: "The check could not be recorded. Database writes may be unavailable." }); }
    const summary = { failed: checks.filter((x) => x.status === "fail").length, warnings: checks.filter((x) => x.status === "warn").length, passed: checks.filter((x) => x.status === "ok").length };
    return { checkedAt: new Date().toISOString(), elapsedMs: Date.now() - started, summary, checks };
  });

  router.get("/api/admin/dev/logs", (ctx) => {
    requireAdmin(ctx);
    const p = ctx.url.searchParams;
    const requestedLimit = Math.floor(Number(p.get("limit")) || 300);
    const limit = Math.max(1, Math.min(600, requestedLimit));
    return readLog({ level: p.get("level") || "all", q: p.get("q") || "", after: Number(p.get("after")) || 0, limit });
  });
  router.delete("/api/admin/dev/logs", (ctx) => {
    const admin = requireAdmin(ctx);
    clearLog();
    adminLog(admin, "dev-log-clear", null, "");
    return { ok: true };
  });

  router.get("/api/admin/dev/traffic", (ctx) => { requireAdmin(ctx); return trafficReport(); });

  router.get("/api/admin/dev/backup", (ctx) => {
    const admin = requireAdmin(ctx);
    mkdirSync(backupsDir(), { recursive: true });
    const file = resolve(backupsDir(), `download-${process.pid}-${Date.now()}.sqlite`);
    db.run("VACUUM INTO ?", file);
    const size = statSync(file).size;
    adminLog(admin, "dev-backup", null, `${Math.round(size / 1024)} KB`);
    ctx.res.writeHead(200, { ...securityHeaders(ctx.req), "Content-Type": "application/vnd.sqlite3", "Content-Length": size, "Content-Disposition": `attachment; filename="learn-with-simrah-${new Date().toISOString().slice(0, 10)}.sqlite"`, "Cache-Control": "no-store" });
    const s = createReadStream(file);
    const done = () => rmSync(file, { force: true });
    s.on("close", done); s.on("error", done);
    s.pipe(ctx.res);
  });

  router.post("/api/admin/dev/sql-write", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const q = checkWriteSql(b.sql);
    const apply = b.apply === true;
    if (apply && b.confirm !== "APPLY") throw new HttpError(400, 'Type APPLY to confirm.');
    let changes = 0, backup = null;
    try {
      if (apply) backup = backupDatabase(`before-sql-${stamp()}.sqlite`);
      db.exec("BEGIN IMMEDIATE");
      try {
        changes = Number(db.run(q).changes || 0);
        db.exec(apply ? "COMMIT" : "ROLLBACK");
      } catch (e) { try { db.exec("ROLLBACK"); } catch { /* already undone */ } throw e; }
    } catch (e) {
      if (e instanceof HttpError) throw e;
      throw new HttpError(400, String(e.message || e).replace(/^.*?:\s*/, ""));
    }
    if (apply) adminLog(admin, "dev-sql-write", null, `${changes} row(s): ${q.slice(0, 240)}`);
    return { applied: apply, changes, backup: backup ? backup.split(sep).pop() : null };
  });

  router.get("/api/admin/dev/ai", (ctx) => {
    requireAdmin(ctx);
    return {
      on: aiEnabled(), provider: config.ai?.provider || "", model: config.ai?.model || "", fast: config.ai?.fastModel || "",
      recent: db.all("SELECT purpose, model, input_tokens, output_tokens, ok, error, created_at FROM ai_usage ORDER BY id DESC LIMIT 30"),
      today: db.get("SELECT COUNT(*) AS calls, COALESCE(SUM(ok=0),0) AS failed, COALESCE(SUM(input_tokens),0) AS tin, COALESCE(SUM(output_tokens),0) AS tout FROM ai_usage WHERE created_at>=?", new Date().toISOString().slice(0, 10)),
    };
  });
  router.post("/api/admin/dev/ai", async (ctx) => {
    const admin = requireAdmin(ctx);
    if (!aiEnabled()) throw new HttpError(503, "The AI engine isn't set up.");
    const b = await readJson(ctx.req);
    const prompt = String(b.prompt || "").trim().slice(0, 6000);
    if (!prompt) throw new HttpError(400, "Write a prompt first.");
    const started = Date.now();
    try {
      const r = await completeFull({ system: String(b.system || "You are helping the administrator test the app's AI engine. Answer briefly.").slice(0, 3000), messages: [{ role: "user", content: prompt }], maxTokens: Math.min(4000, Number(b.maxTokens) || 1200), purpose: "dev-console", userId: admin.id, fast: !!b.fast, test: true });
      return { text: r.text, ms: Date.now() - started, model: b.fast ? config.ai.fastModel || config.ai.model : config.ai.model };
    } catch (e) {
      throw new HttpError(502, `The AI answered with an error: ${e.message}`.slice(0, 400));
    }
  });

  router.get("/api/admin/dev/audience", (ctx) => {
    requireAdmin(ctx);
    return { types: AUDIENCE_TYPES, features: Object.entries(FEATURES).map(([id, f]) => ({ id, label: f.label, note: f.note })), audience: featureAudience() };
  });
  router.put("/api/admin/dev/audience", async (ctx) => {
    const admin = requireAdmin(ctx);
    const audience = saveFeatureAudience(await readJson(ctx.req));
    adminLog(admin, "dev-audience", null, JSON.stringify(audience).slice(0, 280));
    return { audience };
  });

  router.get("/api/admin/dev/update", (ctx) => {
    requireAdmin(ctx);
    let pending = null;
    try { pending = JSON.parse(readFileSync(resolve(updatesDir(), "pending.json"), "utf8")); } catch { /* none */ }
    const backups = new Set((() => { try { return readdirSync(updatesDir()); } catch { return []; } })());
    return {
      running: version, onDisk: appVersion(), restart: restartMode() || "manual", pending,
      history: readHistory().reverse().map((h) => ({ ...h, canRollback: h.kind === "update" && backups.has(h.backup) })),
    };
  });
  router.post("/api/admin/dev/update", async (ctx) => {
    const admin = requireAdmin(ctx);
    if (Number(ctx.req.headers["content-length"] || 0) > MAX_UPDATE) throw new HttpError(413, "That file is too large for an update (limit 60 MB).");
    const chunks = [];
    let size = 0;
    for await (const c of ctx.req) { size += c.length; if (size > MAX_UPDATE) throw new HttpError(413, "That file is too large for an update (limit 60 MB)."); chunks.push(c); }
    const buf = Buffer.concat(chunks);
    const u = checkUpdate(buf);
    let changed = 0, added = 0;
    for (const f of u.files) {
      const target = inRoot(f.rel);
      if (!existsSync(target)) added++;
      else if (!readFileSync(target).equals(f.data)) changed++;
    }
    mkdirSync(updatesDir(), { recursive: true });
    writeFileSync(resolve(updatesDir(), "pending.tar.gz"), buf);
    const pending = { version: u.version, current: appVersion(), files: u.files.length, changed, added, bytes: buf.length, notes: u.notes, older: cmpVersion(u.version, appVersion()) < 0, at: new Date().toISOString() };
    writeFileSync(resolve(updatesDir(), "pending.json"), JSON.stringify(pending));
    adminLog(admin, "dev-update-check", null, `${pending.current} → ${pending.version}: ${changed} changed, ${added} new`);
    return { pending };
  });
  router.post("/api/admin/dev/update/apply", async (ctx) => {
    const admin = requireAdmin(ctx);
    const file = resolve(updatesDir(), "pending.tar.gz");
    if (!existsSync(file)) throw new HttpError(404, "Choose the update file first.");
    const u = checkUpdate(readFileSync(file));
    const entry = installFiles(u, { by: admin.name || admin.email || "" });
    rmSync(file, { force: true });
    rmSync(resolve(updatesDir(), "pending.json"), { force: true });
    adminLog(admin, "dev-update", null, `${entry.from} → ${entry.to}: ${entry.changed} changed, ${entry.added} new`);
    return { entry, ...restartApp() };
  });
  router.post("/api/admin/dev/update/cancel", (ctx) => {
    requireAdmin(ctx);
    rmSync(resolve(updatesDir(), "pending.tar.gz"), { force: true });
    rmSync(resolve(updatesDir(), "pending.json"), { force: true });
    return { ok: true };
  });
  router.post("/api/admin/dev/update/rollback/:id", async (ctx) => {
    const admin = requireAdmin(ctx);
    const to = readHistory().find((h) => h.id === ctx.params.id && h.kind === "update")?.from || "";
    const [a, b] = to.split(".").map(Number);
    if (a < 3 || (a === 3 && b < 4)) await packTexts({ back: true }); // v3.4 a release before 3.4 can't open packed texts
    const entry = rollbackFiles(ctx.params.id, { by: admin.name || admin.email || "" });
    adminLog(admin, "dev-rollback", null, `${entry.from} → ${entry.to}`);
    return { entry, ...restartApp() };
  });
  router.post("/api/admin/dev/restart", (ctx) => {
    const admin = requireAdmin(ctx);
    adminLog(admin, "dev-restart", null, "");
    return restartApp();
  });
}
