// v4.0 Simrah Work: one row per task outcome — which route ran it, whether it finished, how long it took.
// This is the measurement layer under work_daily's totals: success rate, failure rate and average time per route,
// which the improvement recommendations read. It stores NO user content: an error message can echo what the person
// typed ("That tool couldn't read the task …"), so only the route and the outcome are kept.
import { db } from "../db.js";

const KEEP_DAYS = 90;
const today = () => new Date().toISOString().slice(0, 10);
let ready = false;
const table = () => {
  if (!ready) {
    db.run("CREATE TABLE IF NOT EXISTS work_route_log (day TEXT NOT NULL, user_id TEXT NOT NULL, route TEXT NOT NULL, outcome TEXT NOT NULL, ms INTEGER NOT NULL DEFAULT 0)");
    db.run("CREATE INDEX IF NOT EXISTS work_route_log_day ON work_route_log(day)");
    ready = true;
  }
};

/** One row per finished task from a runWork() result. Waiting/error-less tasks are ignored. Pure part below. */
export function routeRows(tasks, { userId = "", day = today() } = {}) {
  return (tasks || [])
    .filter((t) => t && t.via && (t.status === "done" || t.status === "error"))
    .map((t) => ({ day, userId: String(userId || ""), route: String(t.via).slice(0, 20), outcome: t.status === "done" ? "done" : "error", ms: Math.max(0, Math.round(Number(t.ms) || 0)) }));
}

/** Writes the rows for one run. Called from noteWorkRun with the run's tasks. */
export function noteRoutes(userId, tasks = []) {
  const rows = routeRows(tasks, { userId });
  if (!rows.length) return 0;
  table();
  for (const r of rows) db.run("INSERT INTO work_route_log (day, user_id, route, outcome, ms) VALUES (?,?,?,?,?)", r.day, r.userId, r.route, r.outcome, r.ms);
  if (Math.random() < 0.05) db.run("DELETE FROM work_route_log WHERE day < ?", new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString().slice(0, 10));
  return rows.length;
}

/**
 * Pure aggregation over rows [{ route, outcome, ms }]: per-route totals, failures and average time, plus honest
 * recommendations — a route is flagged only on the numbers in front of it. Returns {} shapes stable for tests.
 */
export function summarise(rows = []) {
  const by = {};
  let done = 0, failed = 0;
  for (const r of rows) {
    const b = (by[r.route] ||= { total: 0, done: 0, failed: 0, msSum: 0 });
    b.total++; b.msSum += Number(r.ms) || 0;
    if (r.outcome === "done") { b.done++; done++; } else { b.failed++; failed++; }
  }
  const routes = Object.entries(by).map(([route, b]) => ({ route, total: b.total, done: b.done, failed: b.failed, avgMs: b.total ? Math.round(b.msSum / b.total) : 0 }))
    .sort((a, b2) => b2.total - a.total);
  const recommendations = [];
  for (const r of routes) {
    if (r.total >= 3 && r.failed >= Math.max(2, r.total * 0.2)) recommendations.push({ route: r.route, issue: `failed ${r.failed} of ${r.total} times — check its matching or fix what breaks it` });
    if (r.avgMs >= 60_000) recommendations.push({ route: r.route, issue: `averages ${Math.round(r.avgMs / 1000)} s per task — look at what makes it slow` });
  }
  const aiDone = routes.find((r) => r.route === "ai")?.done || 0;
  if (done >= 20 && aiDone / done >= 0.7) recommendations.push({ route: "coverage", issue: `${Math.round((aiDone / done) * 100)}% of finished tasks needed the AI — more tool, skill or free-source coverage could save those calls` });
  return { total: rows.length, done, failed, routes, recommendations };
}

/** Per-route statistics since `days` ago, for the administration screen. */
export function routeStats(days = 30) {
  table();
  const since = new Date(Date.now() - (days - 1) * 86_400_000).toISOString().slice(0, 10);
  let rows = [];
  try { rows = db.all("SELECT route, outcome, ms FROM work_route_log WHERE day >= ?", since); } catch { /* empty */ }
  return { days, ...summarise(rows) };
}