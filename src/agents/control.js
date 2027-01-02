// v3.16.1 Global administrator controls: emergency stop, agent/tool/workflow enable-disable, maximum concurrency,
// token/cost/runtime budgets and provider fallback policy. A kill switch blocks new work from starting while active
// work finishes safely (irreversible operations are never silently terminated).
import { HttpError } from "../http.js";
import { getSetting, putSetting } from "../settings.js";

const KEY = "agentControls";
export const DEFAULT_CONTROLS = {
  emergencyStop: false, disabledAgents: [], disabledTools: [], disabledWorkflows: [],
  maxConcurrency: 6,
  budget: { maxModelCalls: null, maxToolCalls: null, maxTotalTokens: null, maxCostUsd: null, maxElapsedMs: null },
  providerFallback: "default",
};

const cleanList = (v, max = 100) => (Array.isArray(v) ? [...new Set(v.map((x) => String(x || "").trim().slice(0, 60)).filter(Boolean))].slice(0, max) : []);
const numOrNull = (v, min, max) => { if (v == null || v === "") return null; const n = Number(v); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : null; };

export function getAgentControls() {
  let saved = null;
  try { saved = getSetting(KEY, null); } catch { saved = null; }
  const s = saved && typeof saved === "object" ? saved : {};
  const b = s.budget && typeof s.budget === "object" ? s.budget : {};
  return {
    emergencyStop: s.emergencyStop === true,
    disabledAgents: cleanList(s.disabledAgents), disabledTools: cleanList(s.disabledTools), disabledWorkflows: cleanList(s.disabledWorkflows),
    maxConcurrency: numOrNull(s.maxConcurrency, 1, 100) ?? DEFAULT_CONTROLS.maxConcurrency,
    budget: {
      maxModelCalls: numOrNull(b.maxModelCalls, 1, 1000), maxToolCalls: numOrNull(b.maxToolCalls, 1, 1000),
      maxTotalTokens: numOrNull(b.maxTotalTokens, 1, 5_000_000), maxCostUsd: numOrNull(b.maxCostUsd, 0, 10000),
      maxElapsedMs: numOrNull(b.maxElapsedMs, 1000, 86_400_000),
    },
    providerFallback: ["default", "local-only", "disabled"].includes(s.providerFallback) ? s.providerFallback : "default",
    updatedAt: s.updatedAt || "", updatedBy: s.updatedBy || "",
  };
}

export function saveAgentControls(patch = {}, byAdmin = "") {
  const cur = getAgentControls();
  const next = {
    ...cur,
    ...(patch.emergencyStop != null ? { emergencyStop: patch.emergencyStop === true } : {}),
    ...(patch.disabledAgents != null ? { disabledAgents: cleanList(patch.disabledAgents) } : {}),
    ...(patch.disabledTools != null ? { disabledTools: cleanList(patch.disabledTools) } : {}),
    ...(patch.disabledWorkflows != null ? { disabledWorkflows: cleanList(patch.disabledWorkflows) } : {}),
    ...(patch.maxConcurrency != null ? { maxConcurrency: numOrNull(patch.maxConcurrency, 1, 100) ?? cur.maxConcurrency } : {}),
    ...(patch.providerFallback != null && ["default", "local-only", "disabled"].includes(patch.providerFallback) ? { providerFallback: patch.providerFallback } : {}),
    ...(patch.budget && typeof patch.budget === "object" ? {
      budget: {
        maxModelCalls: patch.budget.maxModelCalls !== undefined ? numOrNull(patch.budget.maxModelCalls, 1, 1000) : cur.budget.maxModelCalls,
        maxToolCalls: patch.budget.maxToolCalls !== undefined ? numOrNull(patch.budget.maxToolCalls, 1, 1000) : cur.budget.maxToolCalls,
        maxTotalTokens: patch.budget.maxTotalTokens !== undefined ? numOrNull(patch.budget.maxTotalTokens, 1, 5_000_000) : cur.budget.maxTotalTokens,
        maxCostUsd: patch.budget.maxCostUsd !== undefined ? numOrNull(patch.budget.maxCostUsd, 0, 10000) : cur.budget.maxCostUsd,
        maxElapsedMs: patch.budget.maxElapsedMs !== undefined ? numOrNull(patch.budget.maxElapsedMs, 1000, 86_400_000) : cur.budget.maxElapsedMs,
      },
    } : {}),
    updatedAt: new Date().toISOString(), updatedBy: String(byAdmin || "").slice(0, 120),
  };
  putSetting(KEY, next);
  return next;
}

export const isEmergencyStopped = () => getAgentControls().emergencyStop;

/** Throws when the emergency stop is active, before any new work starts. */
export function assertWorkAllowed() {
  if (isEmergencyStopped()) throw new HttpError(503, "Simrah's agents are paused by the administrator (emergency stop). New work can't start until it is lifted.");
}

const ACTIVE_RUNS = new Set();

/** Registers an active run and enforces the global maximum concurrency; returns a release function. */
export function enterRun(runKey = "") {
  const controls = getAgentControls();
  if (activeRunCount() >= Math.max(1, controls.maxConcurrency || 6)) throw new HttpError(429, "Simrah is handling the maximum number of runs right now. Try again shortly.");
  const key = runKey || `run_${Math.random().toString(36).slice(2)}`;
  ACTIVE_RUNS.add(key);
  let released = false;
  return () => { if (!released) { released = true; ACTIVE_RUNS.delete(key); } };
}
export const activeRunCount = () => ACTIVE_RUNS.size;

/** Budget limits from global controls, applied to every new agent run/workflow unless overridden. */
export function globalBudgetLimits() {
  const b = getAgentControls().budget || {};
  const out = {};
  for (const k of Object.keys(b)) if (b[k] != null) out[k] = b[k];
  return out;
}
