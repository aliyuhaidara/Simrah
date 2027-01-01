// v3.15 Work task lifecycle: explicit states with guarded transitions, legacy status compatibility and retry policy.
export const TASK_STATE_LIST = ["pending", "planning", "running", "waiting", "validating", "completed", "failed", "cancelled"];
export const TASK_STATES = Object.fromEntries(TASK_STATE_LIST.map((s) => [s.toUpperCase(), s]));
const NEXT = {
  pending: ["planning", "waiting", "running", "validating", "completed", "failed", "cancelled"],
  planning: ["waiting", "running", "validating", "completed", "failed", "cancelled"],
  waiting: ["waiting", "running", "validating", "completed", "failed", "cancelled"],
  running: ["waiting", "validating", "completed", "failed", "cancelled"],
  validating: ["completed", "failed", "cancelled"],
  completed: [],
  failed: ["waiting", "running", "cancelled"],
  cancelled: [],
};
const STATUS_OF = { pending: "waiting", planning: "waiting", waiting: "waiting", running: "running", validating: "running", completed: "done", failed: "error", cancelled: "error" };
export const isTerminalState = (s) => s === "completed" || s === "failed" || s === "cancelled";

/** Moves a task to `state` (rejecting impossible transitions) and keeps the legacy `status` field in sync. */
export function setTaskState(t, state, patch) {
  if (!TASK_STATE_LIST.includes(state)) throw new Error(`Unknown Work task state: ${state}`);
  const from = TASK_STATE_LIST.includes(t.state) ? t.state : "pending";
  if (from !== state && !NEXT[from].includes(state)) throw new Error(`Work task cannot move from ${from} to ${state}`);
  t.state = state;
  if (patch && typeof patch === "object") Object.assign(t, patch);
  if (!patch || !Object.hasOwn(patch, "status")) t.status = STATUS_OF[state];
  return t;
}
export const taskStateOf = (t) => (TASK_STATE_LIST.includes(t?.state) ? t.state : t?.status === "done" ? "completed" : t?.status === "error" ? "failed" : t?.status === "running" ? "running" : "pending");
export const isTerminalTask = (t) => isTerminalState(taskStateOf(t));

/** Whether a task error is worth one bounded retry (transient/AI-provider style, never allowance/cancel/permission). */
export function retryableWorkError(e) {
  if (!e || e.allowance || e.cancelled || e.status === 499) return false;
  if (e.status != null) return [408, 425, 429, 500, 502, 503, 504].includes(Number(e.status));
  return /timeout|timed out|network|fetch|socket|econn|etimedout|busy|unavailable|temporar|overload|rate limit|cut off|incomplete|try again/i.test(String(e.message || ""));
}
export function nextRetryPause(attempt, override) {
  if (override != null) return Math.max(0, Number(override) || 0);
  return Math.min(1500, 200 * 2 ** Math.max(0, attempt));
}