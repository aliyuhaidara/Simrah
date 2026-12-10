// v2.60 Real-time AI usage. Every AI call announces itself here when it starts and when it finishes, so an administrator can
// watch who is using the AI, for which task, right now. In memory only: the permanent record is still the ai_usage table.
//   beginLive({ userId, task, model }) → { end() }   a call is in flight until end() (called in a finally, so it never sticks)
//   recordLive(row)                                  a call finished (success or failure); row is what was written to ai_usage
//   liveSnapshot() / subscribeLive(fn)               what is running now / be told about every start, stop and finished call
const MAX_AGE_MS = 15 * 60_000; // a call that never reported back is dropped from the list after this
const inflight = new Map(); const subs = new Set(); let seq = 0;

const publish = (e) => { for (const fn of subs) { try { fn(e); } catch { /* one bad listener must not stop the others */ } } };
const pub = (c) => ({ id: c.id, userId: c.userId, task: c.task, model: c.model, at: c.at });

export function beginLive({ userId = null, task = "", model = "" } = {}) {
  const c = { id: ++seq, userId: userId || null, task: String(task || "general").slice(0, 60), model: String(model || "").slice(0, 80), at: Date.now() };
  inflight.set(c.id, c); publish({ t: "start", call: pub(c) });
  let ended = false;
  return { id: c.id, end() { if (ended) return; ended = true; if (inflight.delete(c.id)) publish({ t: "stop", id: c.id }); } };
}
export function recordLive(row) {
  try { publish({ t: "call", call: { userId: row.userId || null, task: row.task, model: row.model, input: row.input || 0, cachedInput: row.cachedInput || 0, output: row.output || 0, searchRequests: row.searchRequests || 0, imageCount: row.imageCount || 0, ok: !!row.ok, error: row.error ? String(row.error).slice(0, 160) : "", ms: row.ms == null ? null : Math.round(row.ms), at: new Date().toISOString() } }); } catch { /* live view is optional */ }
}
export function liveSnapshot() {
  const cut = Date.now() - MAX_AGE_MS;
  for (const [id, c] of inflight) if (c.at < cut) inflight.delete(id);
  return [...inflight.values()].map(pub);
}
export function subscribeLive(fn) { subs.add(fn); return () => subs.delete(fn); }
export const liveListeners = () => subs.size;
