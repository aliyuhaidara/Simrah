import { unpackRow } from "../packing.js";
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { config, aiEnabled } from "../config.js";
import { db } from "../db.js";
import { HttpError, readJson } from "../http.js";
import { actAs, stopActing } from "../auth.js";
import { getFeatures } from "../control.js";
import { completeFull } from "../engine/ai.js";
import { researchRouted } from "../engine/researchAi.js";
import { forceRefresh } from "../ops.js";
import { runReminders } from "../reminders.js";
import { runDeenReminders } from "../deen.js";
import { runFaithReminders } from "../faith.js";
import { runProReminders } from "../pro/learn.js";
import { runNudges } from "../nudges.js";
import { runBroadcasts } from "../broadcasts.js";
import { audioStats } from "../deenAudio.js";
import { cleanLabel } from "../perf.js";

/*
 * v1.24 Developer tools (Administration → Developer): everything an administrator needs to look under the bonnet
 * without a terminal. System and data sizes, the configuration (secrets masked), every table and how big it is, a
 * read-only SQL console, every API route, background jobs run on demand, and signing in as a learner to see the app
 * exactly as they do. Nothing here can change or delete data except running a job; every action is in the admin log.
 *
 *   GET  /api/admin/dev                   system, configuration, tables, routes, jobs
 *   POST /api/admin/dev/sql               { sql } SELECT, WITH or PRAGMA only, on a read-only connection, 200 rows at most
 *   POST /api/admin/dev/jobs/:job         reminders · deen · nudges · broadcasts · reload
 *   POST /api/admin/dev/act               { user } sign in as a learner (two hours);  POST /api/dev/return to come back
 */
const SECRET = /key|secret|pass|token|private|pem|vapid/i;
const SENSITIVE_COLUMNS = /^(password_hash|token_hash|code_hash|p256dh|auth|endpoint|secret|paystack_auth|authorization|wa_token)$/i;
const MAX_ROWS = 200;

function mask(v, key = "") {
  if (v && typeof v === "object" && !Array.isArray(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, mask(x, k)]));
  if (SECRET.test(key)) return v ? "•••••• (set)" : "(not set)";
  return v;
}
function dirSize(dir, depth = 0) {
  let bytes = 0, files = 0;
  try {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = resolve(dir, e.name);
      if (e.isDirectory() && depth < 4) { const s = dirSize(p, depth + 1); bytes += s.bytes; files += s.files; }
      else if (e.isFile()) { bytes += statSync(p).size; files++; }
    }
  } catch { /* missing */ }
  return { bytes, files };
}
const dbFile = () => resolve(config.dataDir, "studyloop.sqlite");

/** A query for the console: one statement that only reads. */
export function checkSql(sql) {
  const q = String(sql || "").trim().replace(/;\s*$/, "");
  if (!q) throw new HttpError(400, "Write a query first.");
  if (q.length > 4000) throw new HttpError(400, "That query is too long.");
  if (q.includes(";")) throw new HttpError(400, "One statement at a time.");
  const head = q.replace(/^(\s|--[^\n]*\n|\/\*[\s\S]*?\*\/)+/, "").slice(0, 10).toUpperCase();
  if (!/^(SELECT|WITH|PRAGMA|EXPLAIN)\b/.test(head)) throw new HttpError(400, "The console only reads: start with SELECT, WITH, PRAGMA or EXPLAIN.");
  if (/^PRAGMA/.test(head) && /=/.test(q)) throw new HttpError(400, "PRAGMA here can only read a setting, not change it.");
  if (/\b(ATTACH|DETACH|VACUUM|load_extension|writefile|readfile)\b/i.test(q)) throw new HttpError(400, "That isn't allowed in the console.");
  return q;
}
export function runSql(sql) {
  const q = checkSql(sql);
  if (!dbFileExists()) throw new HttpError(503, "The database file wasn't found.");
  const ro = new DatabaseSync(dbFile(), { readOnly: true });
  try {
    const started = performance.now();
    const stmt = ro.prepare(q);
    const rows = [];
    for (const row of stmt.iterate()) { rows.push(unpackRow(row)); if (rows.length > MAX_ROWS) break; }
    const more = rows.length > MAX_ROWS;
    const out = rows.slice(0, MAX_ROWS).map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, SENSITIVE_COLUMNS.test(k) && v ? "•••" : typeof v === "string" && v.length > 2000 ? v.slice(0, 2000) + "…" : typeof v === "bigint" ? Number(v) : v])));
    return { columns: out.length ? Object.keys(out[0]) : [], rows: out, more, ms: Math.round(performance.now() - started) };
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, String(e.message || e).replace(/^.*?:\s*/, ""));
  } finally {
    ro.close();
  }
}
const dbFileExists = () => { try { return statSync(dbFile()).isFile(); } catch { return false; } };

export function registerDev(router, { requireUser, requireAdmin, adminLog, version }) {
  router.get("/api/admin/dev", (ctx) => {
    requireAdmin(ctx);
    const tables = db.all("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").map(({ name }) => {
      let rows = null;
      try { rows = db.get(`SELECT COUNT(*) AS n FROM "${name.replace(/"/g, "")}"`).n; } catch { /* skip */ }
      const cols = db.all(`PRAGMA table_info("${name.replace(/"/g, "")}")`).map((c) => c.name);
      return { name, rows, cols };
    });
    const mem = process.memoryUsage();
    let pkg = {};
    try { pkg = JSON.parse(readFileSync(resolve(config.root, "package.json"), "utf8")); } catch { /* skip */ }
    return {
      system: {
        version, node: process.version, platform: `${process.platform} ${process.arch}`, pid: process.pid,
        uptime: Math.round(process.uptime()), memory: { rss: mem.rss, heap: mem.heapUsed }, started: new Date(Date.now() - process.uptime() * 1000).toISOString(),
        ai: aiEnabled(), provider: config.ai?.provider || "", model: config.ai?.model || "", name: pkg.name,
      },
      storage: {
        database: (() => { try { return statSync(dbFile()).size + (dbFileExists() ? (() => { try { return statSync(dbFile() + "-wal").size; } catch { return 0; } })() : 0); } catch { return 0; } })(),
        data: dirSize(config.dataDir), audio: audioStats(),
      },
      config: mask(JSON.parse(JSON.stringify(config))),
      features: getFeatures(),
      tables,
      routes: router.routes.map((r) => ({ method: r.method, path: cleanLabel(r.regex.source.replace(/^\^|\/\?\$$/g, "").replace(/\(\[\^\/\]\+\)/g, ":x").replace(/\\\//g, "/")) })),
      jobs: JOBS.map(({ id, name, note }) => ({ id, name, note })),
    };
  });

  router.post("/api/admin/dev/sql", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const out = runSql(b.sql);
    adminLog(admin, "dev-sql", null, String(b.sql).slice(0, 280));
    return out;
  });

  router.post("/api/admin/dev/jobs/:job", async (ctx) => {
    const admin = requireAdmin(ctx);
    const job = JOBS.find((j) => j.id === ctx.params.job);
    if (!job) throw new HttpError(404, "There's no such job.");
    const started = Date.now();
    const result = await job.run();
    adminLog(admin, "dev-job", job.id, JSON.stringify(result || {}).slice(0, 200));
    return { job: job.id, result: result || { ok: true }, ms: Date.now() - started };
  });

  router.post("/api/admin/dev/act", async (ctx) => {
    const admin = requireAdmin(ctx);
    if (admin.acting_admin) throw new HttpError(400, "Come back to your own account first.");
    const b = await readJson(ctx.req);
    const target = db.get("SELECT id, name, role FROM users WHERE id=? AND COALESCE(suspended,0)=0", String(b.user || ""));
    if (!target) throw new HttpError(404, "That learner wasn't found (or is suspended).");
    if (target.role === "admin") throw new HttpError(403, "You can't sign in as another administrator.");
    adminLog(admin, "dev-act-as", target.id, `Signed in as ${target.name} to see what they see`);
    actAs(ctx.res, ctx.req, admin, target.id);
    return { ok: true, name: target.name };
  });
  router.post("/api/dev/return", (ctx) => {
    const user = requireUser(ctx);
    if (!user.acting_admin) throw new HttpError(400, "You're already on your own account.");
    const back = stopActing(ctx.res, ctx.req, user);
    return { ok: back };
  });
}

const JOBS = [
  { id: "reminders", name: "Study reminders", note: "Sends any study reminders due now.", run: () => runReminders() },
  { id: "faith", name: "My Faith notifications", note: "Morning verse, midday pause and night prayer due now.", run: () => runFaithReminders() },
  { id: "pro", name: "Professional Center reminders", note: "Licences about to run out and exams coming up.", run: () => runProReminders() },
  { id: "deen", name: "My Deen notifications", note: "Azkar, prayer, Ramadan and Surah al-Kahf notifications due now.", run: () => runDeenReminders() },
  { id: "nudges", name: "Nudges", note: "Friendly nudges for learners who have gone quiet.", run: () => runNudges() },
  { id: "broadcasts", name: "Scheduled messages", note: "Sends announcements whose time has come.", run: () => runBroadcasts() },
  { id: "research-ai", name: "Research AI check", note: "Asks the Academic research model one short question and reports the provider, model and speed.", run: async () => {
      const t0 = Date.now();
      const r = await completeFull({ system: "Answer in one short sentence.", messages: [{ role: "user", content: "What is a systematic review?" }], maxTokens: 80, purpose: "research", task: "test", test: true, fresh: true, smart: true });
      return { ok: true, provider: r.provider || config.ai.provider, routed: researchRouted(), model: r.model || config.researchAi.model || config.ai.researchModel || config.ai.model, ms: Date.now() - t0 };
    } },
  { id: "research-stats", name: "Research summary", note: "Counts research projects, items and researchers.", run: () => ({
      projects: db.get("SELECT COUNT(*) n FROM research_projects").n, items: db.get("SELECT COUNT(*) n FROM research_items").n,
      researchers: db.get("SELECT COUNT(*) n FROM users WHERE profile LIKE '%\"role\":\"researcher\"%'").n }) },
  { id: "reload", name: "Update everyone now", note: "Every app open on a screen switches to the newest version within seconds; the rest when they are next opened.", run: () => ({ refreshAt: forceRefresh() }) },
];
