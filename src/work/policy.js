// v2.59 Simrah Work: the administrator's settings, the installed plugins, and the daily counts.
import { join } from "node:path";
import { config } from "../config.js";
import { db } from "../db.js";
import { getSetting, putSetting } from "../settings.js";
import { WORK_DEFAULTS } from "./engine.js";
import { createPluginManager } from "./plugins.js";

const today = () => new Date().toISOString().slice(0, 10);
const int = (v, lo, hi, d) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };

export const POLICY = { ...WORK_DEFAULTS, githubInstall: true };
export const workPolicy = () => {
  const saved = getSetting("workPolicy", {}) || {};
  return { ...POLICY, ...saved };
};
export function saveWorkPolicy(input = {}) {
  const p = workPolicy();
  if (input.maxTasks !== undefined) p.maxTasks = int(input.maxTasks, 1, 20, p.maxTasks);
  if (input.maxParallel !== undefined) p.maxParallel = int(input.maxParallel, 1, 8, p.maxParallel);
  if (input.agentRounds !== undefined) p.agentRounds = int(input.agentRounds, 0, 6, p.agentRounds);
  if (input.dailyAiCalls !== undefined) p.dailyAiCalls = int(input.dailyAiCalls, 0, 5000, p.dailyAiCalls); // 0 = no cap
  for (const k of ["batchAi", "freeFirst", "plugins", "githubInstall"]) if (typeof input[k] === "boolean") p[k] = input[k];
  putSetting("workPolicy", p);
  return p;
}

/**
 * v2.65 Ready-made settings for the Work agent, so an administrator picks one instead of tuning six numbers.
 * "balanced" is the shipped default. Anything else the administrator types by hand shows as "custom".
 */
export const WORK_PRESETS = {
  careful: { label: "Careful", note: "Fewer, smaller jobs and a tight daily cap. Lowest AI spend.", policy: { maxTasks: 4, maxParallel: 1, agentRounds: 1, dailyAiCalls: 30, batchAi: true, freeFirst: true } },
  balanced: { label: "Balanced", note: "The recommended setting: several jobs at once, free sources first.", policy: { maxTasks: WORK_DEFAULTS.maxTasks, maxParallel: WORK_DEFAULTS.maxParallel, agentRounds: WORK_DEFAULTS.agentRounds, dailyAiCalls: WORK_DEFAULTS.dailyAiCalls, batchAi: true, freeFirst: true } },
  powerful: { label: "Powerful", note: "Big jobs, more running at once and a high daily cap. Can cost much more.", policy: { maxTasks: 20, maxParallel: 6, agentRounds: 5, dailyAiCalls: 400, batchAi: true, freeFirst: true } },
};
/** Which preset the saved settings match, or "custom". */
export function workPresetOf(p = workPolicy()) {
  for (const [id, x] of Object.entries(WORK_PRESETS)) if (Object.entries(x.policy).every(([k, v]) => p[k] === v)) return id;
  return "custom";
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
export function noteWorkRun(userId, stats, { unrestricted = false } = {}) {
  const local = (stats.tool || 0) + (stats.plugin || 0);
  db.run(`INSERT INTO work_daily (day, user_id, runs, tasks, tool, plugin, free, ai, ai_calls, saved) VALUES (?,?,1,?,?,?,?,?,?,?)
    ON CONFLICT(day, user_id) DO UPDATE SET runs=runs+1, tasks=tasks+excluded.tasks, tool=tool+excluded.tool, plugin=plugin+excluded.plugin, free=free+excluded.free, ai=ai+excluded.ai, ai_calls=ai_calls+excluded.ai_calls, saved=saved+excluded.saved`,
  today(), userId, stats.tasks || 0, stats.tool || 0, stats.plugin || 0, stats.free || 0, stats.ai || 0, stats.aiCalls || 0, stats.saved || 0);
  // the chat dashboard keeps counting too: AI calls as AI answers, everything done without the AI as tool answers
  db.run(`INSERT INTO chat_daily (day, user_id, asks, tools${unrestricted ? ", unrestricted" : ""}) VALUES (?,?,?,?${unrestricted ? ",1" : ""})
    ON CONFLICT(day, user_id) DO UPDATE SET asks=asks+excluded.asks, tools=tools+excluded.tools${unrestricted ? ", unrestricted=unrestricted+1" : ""}`, today(), userId, stats.aiCalls || 0, local + (stats.free || 0));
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
