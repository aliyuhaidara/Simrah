import { copyFileSync, createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pipeline } from "node:stream/promises";
import { createGunzip } from "node:zlib";
import * as auth from "../auth.js";
import { aiEnabled, config } from "../config.js";
import { completeFull } from "../engine/ai.js";
import { HttpError, readJson, securityHeaders } from "../http.js";
import * as code from "../codeEditor.js";
import { envView, saveEnv } from "../serverEnv.js";
import { dismissRevert, protect, safeState } from "../safeStart.js";
import { restartApp, restartMode } from "./devTools.js";

/*
 * v1.42 the rest of the hosting panel, in Administration → Developer:
 *   POST   /api/admin/unlock                 { password } changes to code, server settings, packages and data files need
 *                                            the administrator's password once every 30 minutes (GET: until when)
 *   GET    /api/admin/env                    Server settings: every environment variable; PUT { values } saves them
 *   GET    /api/admin/code/tree              the app's files, what waits for a restart, and safe start's state
 *   GET    /api/admin/code/file?path=        one file; PUT { path, text } saves it (checked first), DELETE removes it
 *   POST   /api/admin/code/upload?path=      the file as the body (pictures, fonts, any file)
 *   GET    /api/admin/code/history[?path=]   changes made here; GET …/:id the file before it; POST …/:id/undo
 *   POST   /api/admin/code/ai                { path, instruction, text } the AI writes the changed file (nothing is saved)
 *   POST   /api/admin/code/publish           { note } raises the version (when pages changed) and restarts
 *   GET    /api/admin/code/packages          npm packages; POST { spec } adds one; DELETE ?name= removes it
 *   GET    /api/admin/data/files?dir=        the data folder; GET /api/admin/data/file?path= downloads a file
 *   POST   /api/admin/data/upload?path=      puts a file in the data folder; DELETE /api/admin/data/file?path=
 *   GET    /api/admin/data/backups           database copies kept on the server
 *   POST   /api/admin/data/restore[?from=]   a database copy (from the list, or the body) replaces the database at a restart
 */
const UNLOCK_MS = 30 * 60_000;
const unlocked = new Map();
const MAX_UPLOAD = 60 * 1048576;

function requireUnlocked(admin) {
  if ((unlocked.get(admin.id) || 0) < Date.now()) throw new HttpError(403, "Type your password to make changes here (it stays open for 30 minutes).");
}
async function body(req, max) {
  if (Number(req.headers["content-length"] || 0) > max) throw new HttpError(413, `That file is too large (limit ${Math.round(max / 1048576)} MB).`);
  const chunks = [];
  let size = 0;
  for await (const c of req) { size += c.length; if (size > max) throw new HttpError(413, `That file is too large (limit ${Math.round(max / 1048576)} MB).`); chunks.push(c); }
  return Buffer.concat(chunks);
}

/* ---------- the data folder ---------- */
const NO_TOUCH = /^(secrets\.key|app-env\.json|studyloop\.sqlite(-wal|-shm)?|safe(\/.*)?|restore(\/.*)?)$/;
function dataPath(rel, { write = false, read = false } = {}) {
  const p = String(rel || "").replace(/^\/+/, "").replace(/\/+$/, "");
  const target = resolve(config.dataDir, p);
  if (target !== resolve(config.dataDir) && !target.startsWith(resolve(config.dataDir) + sep)) throw new HttpError(400, "That isn't in the data folder.");
  const r = relative(config.dataDir, target).split(sep).join("/");
  if (read && /^secrets\.key$|^app-env\.json$/.test(r)) throw new HttpError(403, "That file holds the app's keys and isn't shown or downloaded.");
  if (write && NO_TOUCH.test(r)) throw new HttpError(403, "The app looks after that file itself. (The database: use a backup and Restore.)");
  return { target, rel: r };
}
function checkDatabase(file) {
  let d;
  try { d = new DatabaseSync(file, { readOnly: true }); } catch { throw new HttpError(400, "That isn't a database file."); }
  try {
    const tables = new Set(d.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r) => r.name));
    if (!tables.has("users") || !tables.has("settings")) throw new HttpError(400, "That database isn't one of this app's (it has no users and settings).");
    const ok = d.prepare("PRAGMA quick_check").get();
    if (Object.values(ok)[0] !== "ok") throw new HttpError(400, "That database is damaged.");
    return d.prepare("SELECT COUNT(*) AS n FROM users").get().n;
  } catch (e) {
    throw e instanceof HttpError ? e : new HttpError(400, "That isn't a database file, or it is damaged.");
  } finally { d.close(); }
}

export function registerDevPlus(router, { requireAdmin, adminLog }) {
  router.get("/api/admin/unlock", (ctx) => { const a = requireAdmin(ctx); return { until: Math.max(0, unlocked.get(a.id) || 0) }; });
  router.post("/api/admin/unlock", async (ctx) => {
    const admin = requireAdmin(ctx);
    const { password } = await readJson(ctx.req);
    if (!(await auth.checkPassword(admin.id, password))) throw new HttpError(400, "That isn't your password.");
    const until = Date.now() + UNLOCK_MS;
    unlocked.set(admin.id, until);
    adminLog(admin, "dev-unlock", null, "");
    return { until };
  });
  router.get("/api/admin/safe", (ctx) => { requireAdmin(ctx); return { ...safeState(config.dataDir), restart: restartMode() || "manual" }; });
  router.post("/api/admin/safe/dismiss", (ctx) => { const admin = requireAdmin(ctx); dismissRevert(config.dataDir); adminLog(admin, "safe-dismiss", null, ""); return { ok: true }; }); // v1.65.2

  /* Server settings */
  router.get("/api/admin/env", (ctx) => { requireAdmin(ctx); return { ...envView(), restart: restartMode() || "manual" }; });
  router.put("/api/admin/env", async (ctx) => {
    const admin = requireAdmin(ctx);
    requireUnlocked(admin);
    const b = await readJson(ctx.req);
    let changed;
    try { changed = saveEnv(b.values || {}, admin.email); } catch (e) { throw new HttpError(400, e.message); }
    adminLog(admin, "server-settings", null, changed.join(", ").slice(0, 300));
    const out = { ...envView(), restart: restartMode() || "manual", changed };
    return b.restart ? { ...out, ...restartApp() } : out;
  });

  /* Code */
  router.get("/api/admin/code/tree", (ctx) => {
    requireAdmin(ctx);
    return { files: code.tree(), pending: code.pendingChanges(), safe: safeState(config.dataDir), restart: restartMode() || "manual", ai: aiEnabled() };
  });
  router.get("/api/admin/code/file", (ctx) => { requireAdmin(ctx); return code.readCode(ctx.url.searchParams.get("path")); });
  router.get("/api/admin/code/raw", (ctx) => {
    requireAdmin(ctx);
    const p = code.checkPath(ctx.url.searchParams.get("path"));
    const file = resolve(config.root, p);
    if (!existsSync(file)) throw new HttpError(404, "That file isn't there.");
    ctx.res.writeHead(200, { ...securityHeaders(ctx.req), "Content-Type": "application/octet-stream", "Content-Length": statSync(file).size, "Content-Disposition": `attachment; filename="${p.split("/").pop().replace(/"/g, "")}"`, "Cache-Control": "no-store" });
    createReadStream(file).pipe(ctx.res);
  });
  router.put("/api/admin/code/file", async (ctx) => {
    const admin = requireAdmin(ctx);
    requireUnlocked(admin);
    const b = await readJson(ctx.req, 4 * 1048576);
    if (typeof b.text !== "string") throw new HttpError(400, "Nothing to save.");
    const r = code.saveCode(b.path, b.text, { by: admin.email, note: b.note || "" });
    if (!r.unchanged) adminLog(admin, "code-edit", null, r.path);
    return { ...r, pending: code.pendingChanges() };
  });
  router.post("/api/admin/code/upload", async (ctx) => {
    const admin = requireAdmin(ctx);
    requireUnlocked(admin);
    const r = code.saveCode(ctx.url.searchParams.get("path"), await body(ctx.req, 15 * 1048576), { by: admin.email, action: "upload" });
    adminLog(admin, "code-upload", null, r.path);
    return { ...r, pending: code.pendingChanges() };
  });
  router.delete("/api/admin/code/file", (ctx) => {
    const admin = requireAdmin(ctx);
    requireUnlocked(admin);
    const r = code.deleteCode(ctx.url.searchParams.get("path"), { by: admin.email });
    adminLog(admin, "code-delete", null, r.path);
    return { ...r, pending: code.pendingChanges() };
  });
  router.get("/api/admin/code/history", (ctx) => { requireAdmin(ctx); return { changes: code.history(ctx.url.searchParams.get("path") || "") }; });
  router.get("/api/admin/code/history/:id", (ctx) => { requireAdmin(ctx); return code.before(ctx.params.id); });
  router.post("/api/admin/code/history/:id/undo", (ctx) => {
    const admin = requireAdmin(ctx);
    requireUnlocked(admin);
    const r = code.undoChange(ctx.params.id, { by: admin.email });
    adminLog(admin, "code-undo", null, r.path);
    return { ...r, pending: code.pendingChanges() };
  });
  router.post("/api/admin/code/ai", async (ctx) => {
    const admin = requireAdmin(ctx);
    if (!aiEnabled()) throw new HttpError(503, "The AI engine isn't set up (Keys & services).");
    const b = await readJson(ctx.req, 1048576);
    const path = code.checkPath(b.path);
    const instruction = String(b.instruction || "").trim().slice(0, 4000);
    if (!instruction) throw new HttpError(400, "Say what to change.");
    const current = typeof b.text === "string" ? b.text : (existsSync(resolve(config.root, path)) ? code.readCode(path).text ?? "" : "");
    if (current.length > 150_000) throw new HttpError(400, "That file is too long for the AI to rewrite in one go. Ask for the change in a smaller file.");
    const system = [
      "You change one file of the Simrah web app at the administrator's request.",
      "The server is Node.js 22 with ES modules, node:sqlite and no npm dependencies unless package.json lists them; the browser app is plain ES modules in public/js that build the page with h() from ui.js.",
      "Keep everything the request doesn't mention exactly as it is: the same style, names, comments and behaviour. Never add secrets, tracking or calls to unknown addresses.",
      "Answer with the COMPLETE new file in one fenced code block, then one short line saying what you changed. If the request is unsafe or impossible here, answer with no code block and explain why in two sentences.",
    ].join("\n");
    const started = Date.now();
    let r;
    try {
      r = await completeFull({ system, messages: [{ role: "user", content: `File: ${path}\n\nRequest: ${instruction}\n\nCurrent file${current ? "" : " (new file, empty)"}:\n\`\`\`\n${current}\n\`\`\`` }], maxTokens: Math.min(32000, Math.ceil(current.length / 2.5) + 3000), purpose: "dev-code", userId: admin.id, test: true });
    } catch (e) { throw new HttpError(502, `The AI answered with an error: ${e.message}`.slice(0, 400)); }
    const m = /```[\w.+-]*\n([\s\S]*?)\n```/.exec(r.text);
    const summary = r.text.replace(/```[\s\S]*?```/g, "").trim().slice(0, 600);
    adminLog(admin, "code-ai", null, `${path}: ${instruction.slice(0, 200)}`);
    if (!m) return { text: null, summary: summary || "The AI didn't send a changed file.", ms: Date.now() - started };
    const text = m[1] + (current.endsWith("\n") ? "\n" : "");
    return { text, summary, problem: code.isText(path) ? code.syntaxError(path, text) : "", ms: Date.now() - started };
  });
  router.post("/api/admin/code/publish", async (ctx) => {
    const admin = requireAdmin(ctx);
    requireUnlocked(admin);
    const b = await readJson(ctx.req);
    const pend = code.pendingChanges();
    let version = null;
    if (pend.pages.length || b.bump) version = code.bumpVersion(b.note, { by: admin.email });
    adminLog(admin, "code-publish", null, `${version || "restart"}: ${[...pend.server, ...pend.pages].join(", ").slice(0, 250)}`);
    return { version, ...restartApp() };
  });
  router.get("/api/admin/code/packages", (ctx) => { requireAdmin(ctx); return code.packages(); });
  router.post("/api/admin/code/packages", async (ctx) => {
    const admin = requireAdmin(ctx);
    requireUnlocked(admin);
    const { spec } = await readJson(ctx.req);
    const log = await code.addPackage(spec, { by: admin.email });
    adminLog(admin, "package-add", null, String(spec).slice(0, 100));
    return { log, ...code.packages() };
  });
  router.delete("/api/admin/code/packages", async (ctx) => {
    const admin = requireAdmin(ctx);
    requireUnlocked(admin);
    const name = ctx.url.searchParams.get("name") || "";
    const log = await code.removePackage(name, { by: admin.email });
    adminLog(admin, "package-remove", null, name);
    return { log, ...code.packages() };
  });

  /* The data folder */
  router.get("/api/admin/data/files", (ctx) => {
    requireAdmin(ctx);
    const { target, rel } = dataPath(ctx.url.searchParams.get("dir") || "");
    if (!existsSync(target) || !statSync(target).isDirectory()) throw new HttpError(404, "That folder isn't there.");
    const items = readdirSync(target, { withFileTypes: true }).map((e) => {
      const p = rel ? `${rel}/${e.name}` : e.name;
      let st = null;
      try { st = statSync(resolve(target, e.name)); } catch { /* gone */ }
      return { name: e.name, path: p, dir: e.isDirectory(), size: st?.size || 0, at: st?.mtime?.toISOString() || null, locked: NO_TOUCH.test(p) };
    }).sort((a, b) => (b.dir - a.dir) || a.name.localeCompare(b.name));
    return { dir: rel, items };
  });
  router.get("/api/admin/data/file", (ctx) => {
    const admin = requireAdmin(ctx);
    const { target, rel } = dataPath(ctx.url.searchParams.get("path"), { read: true });
    if (/^studyloop\.sqlite/.test(rel)) throw new HttpError(400, "Download the database with Developer → Back up the database: that copy is consistent.");
    if (!existsSync(target) || !statSync(target).isFile()) throw new HttpError(404, "That file isn't there.");
    adminLog(admin, "data-download", null, rel);
    ctx.res.writeHead(200, { ...securityHeaders(ctx.req), "Content-Type": "application/octet-stream", "Content-Length": statSync(target).size, "Content-Disposition": `attachment; filename="${rel.split("/").pop().replace(/"/g, "")}"`, "Cache-Control": "no-store" });
    createReadStream(target).pipe(ctx.res);
  });
  router.post("/api/admin/data/upload", async (ctx) => {
    const admin = requireAdmin(ctx);
    requireUnlocked(admin);
    const { target, rel } = dataPath(ctx.url.searchParams.get("path"), { write: true });
    if (!rel || rel.endsWith("/")) throw new HttpError(400, "Name the file.");
    const buf = await body(ctx.req, MAX_UPLOAD);
    protect(config.dataDir, rel, { label: `Data folder: ${rel}`, base: "data" });
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, buf);
    adminLog(admin, "data-upload", null, `${rel} (${Math.round(buf.length / 1024)} KB)`);
    return { path: rel, size: buf.length };
  });
  router.delete("/api/admin/data/file", (ctx) => {
    const admin = requireAdmin(ctx);
    requireUnlocked(admin);
    const { target, rel } = dataPath(ctx.url.searchParams.get("path"), { write: true });
    if (!rel) throw new HttpError(400, "Choose a file.");
    if (!existsSync(target)) throw new HttpError(404, "That isn't there.");
    if (statSync(target).isDirectory()) {
      if (readdirSync(target).length) throw new HttpError(400, "Empty the folder first.");
      rmSync(target, { recursive: true });
    } else {
      if (statSync(target).size <= 15 * 1048576) protect(config.dataDir, rel, { label: `Data folder: deleted ${rel}`, base: "data" });
      rmSync(target);
    }
    adminLog(admin, "data-delete", null, rel);
    return { path: rel };
  });
  router.get("/api/admin/data/backups", (ctx) => {
    requireAdmin(ctx);
    const dir = resolve(config.dataDir, "backups");
    const list = existsSync(dir) ? readdirSync(dir).filter((f) => /\.(sqlite|db)(\.gz)?$/.test(f) && !f.startsWith("download-")).map((f) => { const s = statSync(resolve(dir, f)); return { name: f, path: `backups/${f}`, size: s.size, at: s.mtime.toISOString() }; }).sort((a, b) => b.at.localeCompare(a.at)) : [];
    return { backups: list, pending: existsSync(resolve(config.dataDir, "restore", "pending.sqlite")) };
  });
  router.post("/api/admin/data/restore", async (ctx) => {
    const admin = requireAdmin(ctx);
    requireUnlocked(admin);
    const dir = resolve(config.dataDir, "restore");
    mkdirSync(dir, { recursive: true });
    const pending = resolve(dir, "pending.sqlite");
    const tmp = resolve(dir, `upload-${Date.now()}.sqlite`);
    const from = ctx.url.searchParams.get("from");
    if (from) {
      const { target, rel } = dataPath(from);
      if (!/^backups\/[^/]+\.(sqlite|db)(\.gz)?$/.test(rel) || !existsSync(target)) throw new HttpError(404, "Choose a copy from the list.");
      if (rel.endsWith(".gz")) { // v3.4 a copy the tidy-up compressed
        try { await pipeline(createReadStream(target), createGunzip(), createWriteStream(tmp)); } catch { rmSync(tmp, { force: true }); throw new HttpError(400, "That copy is damaged and can't be opened."); }
      } else copyFileSync(target, tmp);
    } else writeFileSync(tmp, await body(ctx.req, 2048 * 1048576));
    let users;
    try { users = checkDatabase(tmp); } catch (e) { rmSync(tmp, { force: true }); throw e; }
    rmSync(pending, { force: true });
    copyFileSync(tmp, pending);
    rmSync(tmp, { force: true });
    adminLog(admin, "data-restore", null, `${from || "uploaded copy"} (${users} accounts)`);
    return { users, ...restartApp(), note: restartMode() ? `The database with ${users} accounts goes in as the app restarts. The one it replaces is kept in backups.` : "Restart the app to finish: the restored database goes in as it starts." };
  });
  router.delete("/api/admin/data/restore", (ctx) => {
    const admin = requireAdmin(ctx);
    rmSync(resolve(config.dataDir, "restore", "pending.sqlite"), { force: true });
    adminLog(admin, "data-restore-cancel", null, "");
    return { ok: true };
  });
}
