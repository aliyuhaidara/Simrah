import { readdirSync, readFileSync, statfsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { config, aiEnabled, webSearchEnabled } from "./config.js";
import { db, now } from "./db.js";
import { getAiBudget, getCatalogueMode, getSetting, putSetting } from "./settings.js";
import { budgetStatus } from "./cost.js";
import { billingOn, getAnnouncement, signupMode, saveSignupMode } from "./control.js";
import { paystackMode, paystackReady, paymentsSummary } from "./paystack.js";
import { mailEnabled } from "./notify/mailer.js";
import { pendingRequests } from "./quota.js";

/*
 * The administrator's command centre: one picture of how the app is doing right now (numbers, trends, health, what
 * needs attention, what just happened) and the switches that act on the whole app at once (maintenance mode, pausing
 * AI or sign-ups, signing everyone out, making every phone reload). Everything here is read from the app's own data,
 * so nothing extra is collected beyond a "last seen" time, saved at most once a minute per person.
 */

const STARTED = Date.now();
const VERSION = JSON.parse(readFileSync(resolve(config.root, "package.json"), "utf8")).version;
const DAY = 86_400_000;
const naira = (n) => "₦" + Math.round(Number(n) || 0).toLocaleString("en-NG");

/* ---------- what the server itself is doing ---------- */

const req = { total: 0, errors: 0, slow: 0, ms: [], recent: [] };
export function recordRequest(status, ms) {
  req.total++;
  if (status >= 500) req.errors++;
  if (ms > 2000) req.slow++;
  req.ms.push(ms);
  if (req.ms.length > 400) req.ms.shift();
  const minute = Math.floor(Date.now() / 60_000);
  const last = req.recent[req.recent.length - 1];
  if (last && last.minute === minute) { last.n++; if (status >= 500) last.e++; }
  else { req.recent.push({ minute, n: 1, e: status >= 500 ? 1 : 0 }); if (req.recent.length > 60) req.recent.shift(); }
}

let lag = 0;
let lastTick = Date.now();
setInterval(() => { const t = Date.now(); lag = Math.max(0, t - lastTick - 1000); lastTick = t; }, 1000).unref();

/**
 * Other running copies of this same app. Some hosts (LiteSpeed's "lsnode") leave the old copy running after a restart,
 * and every copy costs the account the slots of its threads. `entries` are { pid, cmd } of the account's processes;
 * a copy is another process whose command line is identical to ours. Pure, so it can be tested without /proc.
 */
export function findCopies(selfPid, selfCmd, entries) {
  const mine = String(selfCmd || "").trim();
  if (!mine) return [];
  return (entries || []).filter((e) => e.pid !== selfPid && String(e.cmd || "").trim() === mine).map((e) => e.pid);
}

/** The command that stops every copy (the host starts one fresh copy on the next visit). */
export function stopCopiesCommand(selfCmd) {
  const pattern = String(selfCmd || "").trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/'/g, "'\\''");
  return `pkill -TERM -u $(whoami) -f '${pattern}'`;
}

/** Threads in this app and processes on the account that the hosting limit counts (Linux only). */
function threadInfo() {
  try {
    const me = readFileSync("/proc/self/status", "utf8");
    const threads = Number(/^Threads:\s*(\d+)/m.exec(me)?.[1]) || 0;
    const uid = /^Uid:\s*(\d+)/m.exec(me)?.[1];
    const cmdOf = (d) => { try { return readFileSync(`/proc/${d}/cmdline`, "utf8").replace(/\0+/g, " ").trim(); } catch { return ""; } };
    const selfCmd = cmdOf("self");
    let procs = 0, all = 0, children = 0;
    const entries = [];
    for (const d of readdirSync("/proc")) {
      if (!/^\d+$/.test(d)) continue;
      try {
        const st = readFileSync(`/proc/${d}/status`, "utf8");
        if (/^Uid:\s*(\d+)/m.exec(st)?.[1] !== uid) continue;
        procs++; all += Number(/^Threads:\s*(\d+)/m.exec(st)?.[1]) || 1;
        if (Number(/^PPid:\s*(\d+)/m.exec(st)?.[1]) === process.pid) children++;
        entries.push({ pid: Number(d), cmd: cmdOf(d) });
      } catch { /* a process ended while counting */ }
    }
    const copies = findCopies(process.pid, selfCmd, entries);
    return {
      mine: threads, processes: procs, accountTotal: all, children, pool: Number(process.env.UV_THREADPOOL_SIZE) || 4,
      copies: copies.length, copyPids: copies.slice(0, 20), ...(copies.length ? { stopCommand: stopCopiesCommand(selfCmd) } : {}),
    };
  } catch { return null; }
}

const seenAt = new Map();
/** Remembers when someone was last using the app (written at most once a minute per person). */
export function touchSeen(user) {
  if (!user) return;
  const t = Date.now();
  if (t - (seenAt.get(user.id) || 0) < 60_000) return;
  seenAt.set(user.id, t);
  if (seenAt.size > 5000) seenAt.clear();
  try { db.run("UPDATE users SET last_seen=? WHERE id=?", new Date(t).toISOString(), user.id); } catch { /* never block a request on this */ }
}

/* ---------- the switches ---------- */

export const maintenance = () => {
  const m = getSetting("maintenance", null);
  return { on: !!m?.on, message: m?.message || "", since: m?.since || null };
};
export function setMaintenance({ on, message }) {
  const prev = maintenance();
  const text = typeof message === "string" ? message.trim().slice(0, 240) : prev.message;
  putSetting("maintenance", { on: !!on, message: text, since: on ? (prev.on ? prev.since : now()) : null });
  return maintenance();
}

export const aiPaused = () => !!getSetting("aiPaused", false);
export function loadSwitches() {
  config.aiPaused = aiPaused();
}
export function setAiPaused(on) {
  putSetting("aiPaused", !!on);
  config.aiPaused = !!on;
  return !!on;
}

/** Pausing sign-ups closes registration and remembers how it was, so resuming puts it back. */
export const signupsPaused = () => signupMode() === "closed" && !!getSetting("signupBefore", null);
export function setSignupsPaused(on) {
  if (on) {
    if (signupMode() !== "closed") putSetting("signupBefore", signupMode());
    saveSignupMode("closed");
  } else {
    const before = getSetting("signupBefore", null);
    if (before) { saveSignupMode(before); putSetting("signupBefore", null); }
  }
  return signupsPaused();
}

export const refreshAt = () => getSetting("refreshAt", null);
export function forceRefresh() {
  const at = now();
  putSetting("refreshAt", at);
  return at;
}

/** Ask clients already open during an upgrade to reload once when a new server version starts. */
export function noteServerVersion() {
  const previous = getSetting("serverVersion", null);
  if (previous !== VERSION) forceRefresh();
  putSetting("serverVersion", VERSION);
  return { previous, version: VERSION, changed: previous !== VERSION };
}

export function signOutEveryone(exceptUserId) {
  const n = db.get("SELECT COUNT(*) AS n FROM sessions WHERE user_id<>?", exceptUserId).n;
  db.run("DELETE FROM sessions WHERE user_id<>?", exceptUserId);
  return n;
}

/* ---------- the picture ---------- */

/** One failing query must not take the whole screen down: it is noted, the figure shows as empty, and the screen says so. */
let problems = [];
const note = (what, e) => { problems.push(`${what}: ${String(e?.message || e).slice(0, 140)}`); };
const q = {
  get: (sql, ...a) => { try { return db.get(sql, ...a); } catch (e) { note(sql.replace(/\s+/g, " ").slice(0, 60), e); return undefined; } },
  all: (sql, ...a) => { try { return db.all(sql, ...a); } catch (e) { note(sql.replace(/\s+/g, " ").slice(0, 60), e); return []; } },
};
const guard = (what, fn, fallback) => { try { return fn(); } catch (e) { note(what, e); return fallback; } };

const dayKey = (t) => new Date(t).toISOString().slice(0, 10);
const days = (n) => Array.from({ length: n }, (_, i) => dayKey(Date.now() - (n - 1 - i) * DAY));
const series = (labels, rows, key = "n") => { const m = new Map(rows.map((r) => [r.d, r[key] || 0])); return labels.map((d) => ({ day: d, value: m.get(d) || 0 })); };
const one = (sql, ...a) => q.get(sql, ...a) || {};

function numbers() {
  const t = Date.now();
  const iso = (ms) => new Date(t - ms).toISOString();
  const today = dayKey(t);
  const week = iso(7 * DAY), prevWeek = iso(14 * DAY);
  const learners = one("SELECT COUNT(*) AS n FROM users WHERE role<>'admin'").n;
  const signups7 = one("SELECT COUNT(*) AS n FROM users WHERE created_at>=?", week).n;
  const signupsPrev = one("SELECT COUNT(*) AS n FROM users WHERE created_at>=? AND created_at<?", prevWeek, week).n;
  const active7 = one("SELECT COUNT(DISTINCT user_id) AS n FROM xp_events WHERE day>=?", dayKey(t - 6 * DAY)).n;
  const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString();
  const lastMonthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 1, 1)).toISOString();
  const pay = guard("payments", paymentsSummary, { subscribers: 0, month: { n: 0, total: 0 } });
  return {
    learners,
    admins: one("SELECT COUNT(*) AS n FROM users WHERE role='admin'").n,
    paused: one("SELECT COUNT(*) AS n FROM users WHERE COALESCE(suspended,0)=1").n,
    onlineNow: one("SELECT COUNT(*) AS n FROM users WHERE last_seen>=?", iso(5 * 60_000)).n,
    activeToday: one("SELECT COUNT(DISTINCT user_id) AS n FROM xp_events WHERE day=?", today).n,
    active7,
    signupsToday: one("SELECT COUNT(*) AS n FROM users WHERE created_at>=?", today).n,
    signups7, signupsPrev,
    courses: one("SELECT COUNT(*) AS n FROM packs").n,
    courses7: one("SELECT COUNT(*) AS n FROM packs WHERE created_at>=?", week).n,
    lessons: one("SELECT COUNT(*) AS n FROM topics WHERE skipped=0").n,
    solves: one("SELECT COUNT(*) AS n FROM solves").n,
    solves7: one("SELECT COUNT(*) AS n FROM solves WHERE created_at>=?", week).n,
    answers7: one("SELECT COUNT(*) AS n FROM attempts WHERE created_at>=?", week).n,
    tutor7: one("SELECT COUNT(*) AS n FROM tutor_messages WHERE role='user' AND created_at>=?", week).n,
    billing: guard("billing", billingOn, false),
    subscribers: pay.subscribers,
    paidMonth: pay.month.total, paymentsMonth: pay.month.n,
    paidLastMonth: one("SELECT COALESCE(SUM(amount),0) AS n FROM payments WHERE status='success' AND paid_at>=? AND paid_at<?", lastMonthStart, monthStart).n,
    paidTotal: one("SELECT COALESCE(SUM(amount),0) AS n FROM payments WHERE status='success'").n,
    aiCallsToday: one("SELECT COUNT(*) AS n FROM ai_usage WHERE created_at>=?", today).n,
  };
}

function trends() {
  const labels = days(14);
  const from = labels[0];
  const rows = (sql, ...a) => q.all(sql, ...a);
  return {
    signups: series(labels, rows("SELECT substr(created_at,1,10) AS d, COUNT(*) AS n FROM users WHERE created_at>=? GROUP BY d", from)),
    active: series(labels, rows("SELECT day AS d, COUNT(DISTINCT user_id) AS n FROM xp_events WHERE day>=? GROUP BY d", from)),
    solves: series(labels, rows("SELECT substr(created_at,1,10) AS d, COUNT(*) AS n FROM solves WHERE created_at>=? GROUP BY d", from)),
    courses: series(labels, rows("SELECT substr(created_at,1,10) AS d, COUNT(*) AS n FROM packs WHERE created_at>=? GROUP BY d", from)),
    aiCalls: series(labels, rows("SELECT substr(created_at,1,10) AS d, COUNT(*) AS n FROM ai_usage WHERE created_at>=? GROUP BY d", from)),
    aiFailed: series(labels, rows("SELECT substr(created_at,1,10) AS d, COUNT(*) AS n FROM ai_usage WHERE ok=0 AND created_at>=? GROUP BY d", from)),
    revenue: series(labels, rows("SELECT substr(paid_at,1,10) AS d, SUM(amount) AS n FROM payments WHERE status='success' AND paid_at>=? GROUP BY d", from)),
  };
}

function dirBytes(path) {
  try { return statSync(path).size; } catch { return 0; }
}

function health() {
  const mem = process.memoryUsage();
  let disk = null;
  try { const s = statfsSync(config.dataDir); disk = { free: s.bavail * s.bsize, total: s.blocks * s.bsize }; } catch { /* not supported here */ }
  const since24 = new Date(Date.now() - DAY).toISOString();
  const ai24 = one("SELECT COUNT(*) AS calls, COALESCE(SUM(1-ok),0) AS failed FROM ai_usage WHERE created_at>=?", since24);
  const lastAi = one("SELECT ok, error, created_at, purpose FROM ai_usage ORDER BY id DESC LIMIT 1");
  const lastOk = one("SELECT created_at FROM ai_usage WHERE ok=1 ORDER BY id DESC LIMIT 1");
  const sorted = [...req.ms].sort((a, b) => a - b);
  const pct = (p) => (sorted.length ? Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]) : 0);
  const jobs = {
    queued: one("SELECT COUNT(*) AS n FROM jobs WHERE status='queued'").n,
    running: one("SELECT COUNT(*) AS n FROM jobs WHERE status='running'").n,
    failed24: one("SELECT COUNT(*) AS n FROM jobs WHERE status='failed' AND updated_at>=?", since24).n,
    oldestQueued: one("SELECT MIN(created_at) AS t FROM jobs WHERE status='queued'").t || null,
  };
  const recentErrors = q.all("SELECT purpose, error, created_at FROM ai_usage WHERE ok=0 ORDER BY id DESC LIMIT 5");
  return {
    version: VERSION,
    node: process.version,
    uptimeSec: Math.round(process.uptime()),
    startedAt: new Date(STARTED).toISOString(),
    memory: { rss: mem.rss, heapUsed: mem.heapUsed, heapTotal: mem.heapTotal },
    eventLoopLagMs: Math.round(lag),
    threads: threadInfo(),
    db: { bytes: ["", "-wal"].reduce((n, x) => n + dirBytes(resolve(config.dataDir, "studyloop.sqlite" + x)), 0) },
    uploadsBytes: one("SELECT COALESCE(SUM(stored_size),0) AS n FROM sources").n,
    disk,
    requests: { total: req.total, errors: req.errors, slow: req.slow, p50: pct(0.5), p95: pct(0.95), perMinute: req.recent.slice(-30).map((r) => r.n), errorsPerMinute: req.recent.slice(-30).map((r) => r.e) },
    jobs,
    services: {
      ai: { on: guard("ai", aiEnabled, false), paused: !!config.aiPaused, provider: config.ai.provider || null, model: config.ai.model || null, web: guard("web search", webSearchEnabled, false), calls24: ai24.calls, failed24: ai24.failed, lastOkAt: lastOk.created_at || null, lastError: lastAi.ok === 0 ? { at: lastAi.created_at, purpose: lastAi.purpose, error: String(lastAi.error || "").slice(0, 160) } : null },
      paystack: { ready: guard("paystack", paystackReady, false), mode: guard("paystack", paystackMode, ""), billing: guard("billing", billingOn, false) },
      email: (() => {
        const on = guard("email", mailEnabled, false);
        const missing = [];
        if (!config.mail.host) missing.push("SMTP_HOST");
        if (!config.mail.from) missing.push("MAIL_FROM (or SMTP_USER)");
        if (config.mail.host && !config.mail.user) missing.push("SMTP_USER and SMTP_PASS (without them the mail server may refuse to send)");
        return { on, missing, host: config.mail.host || null, from: config.mail.from || null };
      })(),
      origin: config.origin || null,
    },
    recentErrors,
  };
}

/** Things that are waiting on the administrator, or about to go wrong, most serious first. */
function attention(h) {
  const out = [];
  const add = (level, title, detail, href) => out.push({ level, title, detail, href: href || null });
  const spend = guard("ai budget", budgetStatus, { over: false, ngn: 0, budget: 0 });
  if (spend.over) add("crit", "AI budget used up", `About ${naira(spend.ngn)} of ${naira(spend.budget)}. New lessons, Quick Solve and AI answers are paused for everyone.`, "/admin");
  else if (spend.budget && spend.ngn >= spend.budget * 0.8) add("warn", "AI budget nearly used", `${naira(spend.ngn)} of ${naira(spend.budget)} used this month.`, "/admin");
  if (maintenance().on) add("warn", "Maintenance mode is on", "Learners see a \"back soon\" screen until you switch it off.", null);
  if (aiPaused()) add("warn", "AI is paused", "Lessons use the built-in engine and AI answers are off.", null);
  if (signupsPaused()) add("info", "Sign-ups are paused", "Nobody new can create an account.", null);
  if (h.disk && h.disk.free < h.disk.total * 0.1) add("crit", "Disk space is low", `${(h.disk.free / 1073741824).toFixed(1)} GB free.`, "/admin/uploads");
  if (h.services.ai.on && h.services.ai.calls24 >= 5 && h.services.ai.failed24 / h.services.ai.calls24 > 0.25) add("crit", "The AI is failing often", `${h.services.ai.failed24} of ${h.services.ai.calls24} calls failed in the last day.${h.services.ai.lastError ? " Latest: " + h.services.ai.lastError.error : ""}`, "/admin");
  if (billingOn() && !h.services.paystack.ready) add("crit", "Learners are asked to pay but Paystack isn't connected", "Set PAYSTACK_SECRET_KEY in the server's environment.", "/admin/settings");
  const stuck = one("SELECT COUNT(*) AS n FROM jobs WHERE status='running' AND updated_at<?", new Date(Date.now() - 30 * 60_000).toISOString()).n;
  if (stuck) add("crit", `${stuck} build${stuck === 1 ? "" : "s"} look stuck`, "Running for over half an hour with no progress.", "/admin");
  if (h.jobs.failed24) add("warn", `${h.jobs.failed24} course build${h.jobs.failed24 === 1 ? "" : "s"} failed today`, "Open Learners' uploads to see why.", "/admin/uploads");
  const pendingCat = one("SELECT COUNT(*) AS n FROM catalogue WHERE status='pending'").n;
  if (pendingCat && getCatalogueMode() !== "off") add("info", `${pendingCat} course${pendingCat === 1 ? "" : "s"} waiting for approval`, "Learners offered these to the Library.", "/admin/catalogue");
  const reqs = guard("requests", pendingRequests, 0);
  if (reqs) add("info", `${reqs} request${reqs === 1 ? "" : "s"} for more allowance`, "Learners asked for extra uploads or Quick Solves.", "/admin/allowances");
  const failedPay = one("SELECT COUNT(*) AS n FROM payments WHERE status IN ('failed','abandoned') AND created_at>=?", new Date(Date.now() - 7 * DAY).toISOString()).n;
  if (failedPay) add("warn", `${failedPay} payment${failedPay === 1 ? "" : "s"} didn't go through this week`, "Failed or abandoned checkouts.", "/admin/settings");
  const oldPlan = one("SELECT COUNT(*) AS n FROM payments WHERE kind='old-plan' AND created_at>=?", new Date(Date.now() - 30 * 86_400_000).toISOString()).n;
  if (oldPlan) add("warn", `${oldPlan} payment${oldPlan === 1 ? "" : "s"} on an old plan`, "These may need a refund in Paystack.", "/admin/settings");
  // v2.98 people waiting for an answer, and how much of the disk the app itself can still use
  const waiting = one("SELECT COUNT(*) AS n FROM support_tickets WHERE status='open' AND created_at<?", new Date(Date.now() - DAY).toISOString()).n;
  if (waiting) add("warn", `${waiting} support message${waiting === 1 ? " has" : "s have"} waited over a day`, "Someone wrote and hasn't had an answer yet.", "/admin/support");
  const order = { crit: 0, warn: 1, info: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}

/** Latest happenings across the app, newest first. */
function feed() {
  const items = [];
  const push = (at, kind, text, who) => at && items.push({ at, kind, text, who: who || null });
  for (const u of q.all("SELECT name, role, created_at FROM users ORDER BY created_at DESC LIMIT 12")) push(u.created_at, "signup", `${u.name} joined`, null);
  for (const p of q.all("SELECT p.title, p.created_at, u.name FROM packs p LEFT JOIN users u ON u.id=p.user_id ORDER BY p.created_at DESC LIMIT 12")) push(p.created_at, "course", `Course started: ${p.title}`, p.name);
  for (const s of q.all("SELECT s.created_at, u.name FROM solves s LEFT JOIN users u ON u.id=s.user_id ORDER BY s.created_at DESC LIMIT 10")) push(s.created_at, "solve", "Used Quick Solve", s.name);
  for (const p of q.all("SELECT p.amount, p.plan, p.status, p.kind, p.paid_at, p.created_at, u.name FROM payments p LEFT JOIN users u ON u.id=p.user_id ORDER BY p.created_at DESC LIMIT 10"))
    push(p.paid_at || p.created_at, p.status === "success" ? "payment" : "payment-bad", p.status === "success" ? `Paid ₦${Math.round(p.amount).toLocaleString("en-NG")} for ${p.plan}${p.kind === "renewal" ? " (renewal)" : ""}` : `Payment ${p.status} for ${p.plan}`, p.name);
  for (const j of q.all("SELECT j.status, j.updated_at, p.title FROM jobs j JOIN packs p ON p.id=j.pack_id WHERE j.status='failed' ORDER BY j.updated_at DESC LIMIT 8")) push(j.updated_at, "failure", `Build failed: ${j.title}`, null);
  for (const e of q.all("SELECT purpose, error, created_at FROM ai_usage WHERE ok=0 ORDER BY id DESC LIMIT 6")) push(e.created_at, "failure", `AI error (${e.purpose}): ${String(e.error || "").slice(0, 90)}`, null);
  for (const r of q.all("SELECT r.kind, r.amount, r.created_at, u.name FROM quota_requests r LEFT JOIN users u ON u.id=r.user_id ORDER BY r.created_at DESC LIMIT 6")) push(r.created_at, "request", `Asked for ${r.amount} more ${r.kind}`, r.name);
  return items.sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 40);
}

function audit() {
  return q.all("SELECT l.action, l.target, l.detail, l.created_at, u.name AS admin FROM admin_log l LEFT JOIN users u ON u.id=l.admin_id ORDER BY l.id DESC LIMIT 40");
}

/** The command centre's "needs attention" list on its own (for the email alerts). */
export const attentionList = () => attention(health());

export function opsState() {
  problems = [];
  const h = health();
  const sp = guard("ai budget", budgetStatus, { usd: 0, ngn: 0, over: false, priced: false });
  const out = {
    at: now(),
    numbers: numbers(),
    trends: trends(),
    health: h,
    ai: { budget: guard("budget", getAiBudget, 0), usd: sp.usd, ngn: sp.ngn, rate: sp.rate, over: sp.over, priced: sp.priced },
    attention: guard("attention", () => attention(h), []),
    feed: guard("feed", feed, []),
    audit: guard("log", audit, []),
    controls: {
      maintenance: guard("maintenance", maintenance, { on: false, message: "", since: null }),
      aiPaused: guard("ai pause", aiPaused, false),
      aiAvailable: guard("ai", () => aiEnabled() || aiPaused(), false),
      signupMode: guard("signups", signupMode, "invite"),
      signupsPaused: guard("signups", signupsPaused, false),
      refreshAt: guard("refresh", refreshAt, null),
      announcement: guard("announcement", getAnnouncement, { on: false, text: "" }),
      sessions: one("SELECT COUNT(*) AS n FROM sessions WHERE expires_at>?", now()).n || 0,
    },
  };
  out.problems = problems;
  return out;
}
