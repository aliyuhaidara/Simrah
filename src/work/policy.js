// v2.59 Simrah Work: the administrator's settings, the installed plugins, and the daily counts.
import { join } from "node:path";
import { config } from "../config.js";
import { db } from "../db.js";
import { getSetting, putSetting } from "../settings.js";
import { WORK_DEFAULTS } from "./engine.js";
import { createPluginManager } from "./plugins.js";
import { noteRoutes } from "./routelog.js";

const today = () => new Date().toISOString().slice(0, 10);
const int = (v, lo, hi, d) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };

export const POLICY = { ...WORK_DEFAULTS, githubInstall: true, codingModel: config.ai.model || "" };
export const workPolicy = () => {
  const saved = getSetting("workPolicy", {}) || {};
  const codingModel = typeof saved.codingModel === "string" && /^[a-zA-Z0-9._:/-]{1,160}$/.test(saved.codingModel) ? saved.codingModel : POLICY.codingModel;
  return { ...POLICY, ...saved, codingModel };
};
export function saveWorkPolicy(input = {}) {
  const p = workPolicy();
  if (input.maxTasks !== undefined) p.maxTasks = int(input.maxTasks, 1, 20, p.maxTasks);
  if (input.maxParallel !== undefined) p.maxParallel = int(input.maxParallel, 1, 8, p.maxParallel);
  if (input.agentRounds !== undefined) p.agentRounds = int(input.agentRounds, 0, 6, p.agentRounds);
  if (input.taskRetries !== undefined) p.taskRetries = int(input.taskRetries, 0, 3, p.taskRetries);
  if (input.dailyAiCalls !== undefined) p.dailyAiCalls = int(input.dailyAiCalls, 0, 5000, p.dailyAiCalls); // 0 = no cap
  for (const k of ["batchAi", "freeFirst", "plugins", "githubInstall"]) if (typeof input[k] === "boolean") p[k] = input[k];
  if (typeof input.codingModel === "string") {
    const model = input.codingModel.trim();
    if (!model || /^[a-zA-Z0-9._:/-]{1,160}$/.test(model)) p.codingModel = model || config.ai.model || "";
  }
  putSetting("workPolicy", p);
  return p;
}

let manager = null;
/** The plugin manager (one per process): files under DATA_DIR/work-plugins, the list in the settings table. */
export function pluginManager() {
  if (!manager) manager = createPluginManager({
    dir: join(config.dataDir, "work-plugins"),
    store: { get: () => getSetting("workPlugins", {}) || {}, set: (v) => putSetting("workPlugins", v) },
  });
  return manager;
}
/** For tests: replace the manager. */
export const setPluginManager = (m) => { manager = m; };

/* ---------- counts ---------- */
export const workAiToday = (userId) => db.get("SELECT ai_calls n FROM work_daily WHERE day=? AND user_id=?", today(), userId)?.n || 0;
export function noteWorkRun(userId, stats, { unrestricted = false, tasks = null } = {}) {
  const local = (stats.tool || 0) + (stats.plugin || 0);
  db.run(`INSERT INTO work_daily (day, user_id, runs, tasks, tool, plugin, free, ai, ai_calls, saved) VALUES (?,?,1,?,?,?,?,?,?,?)
    ON CONFLICT(day, user_id) DO UPDATE SET runs=runs+1, tasks=tasks+excluded.tasks, tool=tool+excluded.tool, plugin=plugin+excluded.plugin, free=free+excluded.free, ai=ai+excluded.ai, ai_calls=ai_calls+excluded.ai_calls, saved=saved+excluded.saved`,
  today(), userId, stats.tasks || 0, stats.tool || 0, stats.plugin || 0, stats.free || 0, stats.ai || 0, stats.aiCalls || 0, stats.saved || 0);
  // the chat dashboard keeps counting too: AI calls as AI answers, everything done without the AI as tool answers
  db.run(`INSERT INTO chat_daily (day, user_id, asks, tools${unrestricted ? ", unrestricted" : ""}) VALUES (?,?,?,?${unrestricted ? ",1" : ""})
    ON CONFLICT(day, user_id) DO UPDATE SET asks=asks+excluded.asks, tools=tools+excluded.tools${unrestricted ? ", unrestricted=unrestricted+1" : ""}`, today(), userId, stats.aiCalls || 0, local + (stats.free || 0));
  // v4.0 the per-route measurement under the totals: one row per finished task, no user content in it
  if (tasks) { try { noteRoutes(userId, tasks); } catch { /* counts are optional */ } }
}
export function noteUnrestricted(userId) {
  db.run("INSERT INTO chat_daily (day, user_id, unrestricted) VALUES (?,?,1) ON CONFLICT(day, user_id) DO UPDATE SET unrestricted=unrestricted+1", today(), userId);
}
export function workSummary(days = 30) {
  const since = new Date(Date.now() - (days - 1) * 86_400_000).toISOString().slice(0, 10);
  const t = db.get("SELECT COALESCE(SUM(runs),0) runs, COALESCE(SUM(tasks),0) tasks, COALESCE(SUM(tool),0) tool, COALESCE(SUM(plugin),0) plugin, COALESCE(SUM(free),0) free, COALESCE(SUM(ai),0) ai, COALESCE(SUM(ai_calls),0) ai_calls, COALESCE(SUM(saved),0) saved, COUNT(DISTINCT user_id) people FROM work_daily WHERE day >= ?", since);
  const top = db.all("SELECT u.name, u.email, SUM(w.runs) runs, SUM(w.tasks) tasks, SUM(w.ai_calls) ai_calls FROM work_daily w JOIN users u ON u.id=w.user_id WHERE w.day >= ? GROUP BY w.user_id ORDER BY tasks DESC LIMIT 10", since);
  const unrestricted = db.get("SELECT COALESCE(SUM(unrestricted),0) n FROM chat_daily WHERE day >= ?", since)?.n || 0;
  return { days, ...t, unrestricted, top };
}
