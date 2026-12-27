// v2.60 Administration → Live AI usage: who is using the AI, for which task, as it happens. Administrators only.
//   GET /api/admin/ai-live?window=15m|1h|24h|7d|30d&user=<id>   totals, what is running now, by person (with their tasks), by task, recent calls, calls a minute
//   GET /api/admin/ai-live/stream                                NDJSON: { t: "hello" | "start" | "stop" | "call" | "k" } for every call as it starts and finishes
// Costs are estimates made the same way as the spending lists (tokens, search, images, estimated tax).
import { db } from "../db.js";
import { callCost, budgetStatus, FROZEN_GROUP, FROZEN_ROW, FROZEN_SELECT } from "../cost.js";
import { aiEnabled, config } from "../config.js";
import { aiPaused } from "../engine/ai.js";
import { liveSnapshot, subscribeLive } from "../aiLive.js";

const WINDOWS = { "15m": 15 * 60_000, "1h": 3600_000, "24h": 24 * 3600_000, "7d": 7 * 86_400_000, "30d": 30 * 86_400_000 };
const MIN = 60_000;

/** A short label for a ledger task such as "chat-work-task": the family and the job. */
export function taskParts(task) { const t = String(task || "general"), i = t.indexOf("-"); return i > 0 ? { family: t.slice(0, i), job: t.slice(i + 1) } : { family: t, job: "" }; }

function people(ids) {
  const out = new Map(); const list = [...new Set(ids.filter(Boolean))];
  for (let i = 0; i < list.length; i += 400) {
    const part = list.slice(i, i + 400);
    for (const u of db.all(`SELECT id, name, email, role FROM users WHERE id IN (${part.map(() => "?").join(",")})`, ...part)) out.set(u.id, { id: u.id, name: u.name || "", email: u.email || "", role: u.role || "" });
  }
  return out;
}
const who = (map, id) => (id ? map.get(id) || { id, name: "Removed account", email: "", role: "" } : { id: null, name: "System", email: "", role: "" });

let bcache = { at: 0, v: null };
/** The monthly cap and what is spent against it (looked up at most every 10 seconds: the screen asks often). */
function budgetNow() {
  if (Date.now() - bcache.at < 10_000) return bcache.v;
  let v = null; try { const b = budgetStatus(); v = { cap: b.budget || null, used: Math.round(b.ngn || 0), over: !!b.over }; } catch { /* optional */ }
  bcache = { at: Date.now(), v }; return v;
}

export function aiLiveReport({ window = "1h", user = "" } = {}) {
  const span = WINDOWS[window] || WINDOWS["1h"], since = new Date(Date.now() - span).toISOString();
  const groups = db.all(`SELECT user_id, purpose, model, COUNT(*) AS calls, COALESCE(SUM(CASE WHEN ok=0 THEN 1 ELSE 0 END),0) AS failed, COALESCE(SUM(input_tokens),0) AS input, COALESCE(SUM(cached_input_tokens),0) AS cachedInput, COALESCE(SUM(output_tokens),0) AS output, COALESCE(SUM(search_requests),0) AS searchRequests, COALESCE(SUM(image_count),0) AS imageCount, COALESCE(SUM(duration_ms),0) AS ms, COUNT(duration_ms) AS timed, MAX(created_at) AS lastAt, ${FROZEN_SELECT} FROM ai_usage WHERE created_at >= ? GROUP BY user_id, purpose, model, ${FROZEN_GROUP}`, since);
  const byUser = new Map(), byTask = new Map(), tot = { calls: 0, failed: 0, input: 0, output: 0, ngn: 0, priced: true };
  for (const g of groups) {
    const c = callCost(g); if (!c.priced) tot.priced = false;
    tot.calls += g.calls; tot.failed += g.failed; tot.input += g.input; tot.output += g.output; tot.ngn += c.ngn;
    const key = g.user_id || "", u = byUser.get(key) || { userId: g.user_id || null, calls: 0, failed: 0, input: 0, output: 0, ngn: 0, lastAt: "", tasks: new Map() };
    u.calls += g.calls; u.failed += g.failed; u.input += g.input; u.output += g.output; u.ngn += c.ngn; if (g.lastAt > u.lastAt) u.lastAt = g.lastAt;
    const ut = u.tasks.get(g.purpose) || { task: g.purpose, calls: 0, failed: 0, input: 0, output: 0, ngn: 0, lastAt: "" };
    ut.calls += g.calls; ut.failed += g.failed; ut.input += g.input; ut.output += g.output; ut.ngn += c.ngn; if (g.lastAt > ut.lastAt) ut.lastAt = g.lastAt; u.tasks.set(g.purpose, ut); byUser.set(key, u);
    const t = byTask.get(g.purpose) || { task: g.purpose, calls: 0, failed: 0, input: 0, output: 0, ngn: 0, ms: 0, timed: 0, people: new Set(), lastAt: "" };
    t.calls += g.calls; t.failed += g.failed; t.input += g.input; t.output += g.output; t.ngn += c.ngn; t.ms += g.ms; t.timed += g.timed; t.people.add(key); if (g.lastAt > t.lastAt) t.lastAt = g.lastAt; byTask.set(g.purpose, t);
  }
  const recentRows = db.all(`SELECT user_id, purpose, model, ok, error, duration_ms AS ms, input_tokens AS input, cached_input_tokens AS cachedInput, output_tokens AS output, search_requests AS searchRequests, image_count AS imageCount, created_at AS at, ${FROZEN_ROW} FROM ai_usage ${user ? "WHERE user_id = ?" : ""} ORDER BY id DESC LIMIT 60`, ...(user ? [user] : []));
  const inflight = liveSnapshot();
  const names = people([...byUser.keys(), ...recentRows.map((r) => r.user_id), ...inflight.map((c) => c.userId)]);
  const shape = (r) => ({ at: r.at, userId: r.user_id || null, user: who(names, r.user_id), task: r.purpose, ...taskParts(r.purpose), model: r.model, ok: !!r.ok, ms: r.ms, input: r.input, output: r.output, error: r.ok ? "" : String(r.error || "").slice(0, 160), ngn: callCost(r).ngn });
  const buckets = new Map();
  for (const r of db.all("SELECT substr(created_at,1,16) AS m, COUNT(*) AS n FROM ai_usage WHERE created_at >= ? GROUP BY m", new Date(Date.now() - 30 * MIN).toISOString())) buckets.set(r.m, r.n);
  const series = Array.from({ length: 30 }, (_, i) => { const m = new Date(Date.now() - (29 - i) * MIN).toISOString().slice(0, 16); return { m, calls: buckets.get(m) || 0 }; });
  const lastMin = series.slice(-5).reduce((n, x) => n + x.calls, 0) / 5;
  const budget = budgetNow();
  return {
    now: new Date().toISOString(), window: WINDOWS[window] ? window : "1h", since, enabled: aiEnabled(), paused: aiPaused() || "", provider: config.ai.provider || "", model: config.ai.model || "",
    totals: { calls: tot.calls, failed: tot.failed, input: tot.input, output: tot.output, ngn: tot.ngn, priced: tot.priced, people: [...byUser.keys()].filter(Boolean).length, perMinute: Math.round(lastMin * 10) / 10 },
    budget,
    inflight: inflight.map((c) => ({ ...c, user: who(names, c.userId), ...taskParts(c.task) })),
    byUser: [...byUser.values()].sort((a, b) => b.ngn - a.ngn).slice(0, 100).map((u) => ({ ...u, user: who(names, u.userId), tasks: [...u.tasks.values()].sort((a, b) => b.ngn - a.ngn).map((t) => ({ ...t, ...taskParts(t.task) })) })),
    byTask: [...byTask.values()].sort((a, b) => b.ngn - a.ngn).slice(0, 80).map((t) => ({ task: t.task, ...taskParts(t.task), calls: t.calls, failed: t.failed, input: t.input, output: t.output, ngn: t.ngn, avgMs: t.timed ? Math.round(t.ms / t.timed) : null, people: [...t.people].filter(Boolean).length, lastAt: t.lastAt })),
    recent: recentRows.map(shape), series,
  };
}

/** One finished call, ready for the screen. */
export function liveCall(c) {
  const names = people([c.userId]);
  return { ...c, user: who(names, c.userId), ...taskParts(c.task), ngn: callCost({ model: c.model, input: c.input, cachedInput: c.cachedInput, output: c.output, searchRequests: c.searchRequests, imageCount: c.imageCount }).ngn };
}

export function registerAiLive(router, { requireAdmin }) {
  router.get("/api/admin/ai-live", (ctx) => { requireAdmin(ctx); return aiLiveReport({ window: ctx.url.searchParams.get("window") || "1h", user: String(ctx.url.searchParams.get("user") || "").slice(0, 60) }); });
  router.get("/api/admin/ai-live/stream", (ctx) => {
    requireAdmin(ctx);
    const res = ctx.res;
    res.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no", "X-Content-Type-Options": "nosniff" });
    const line = (o) => { if (!res.writableEnded) res.write(JSON.stringify(o) + "\n"); };
    const names = () => people(liveSnapshot().map((c) => c.userId));
    const n0 = names();
    line({ t: "hello", inflight: liveSnapshot().map((c) => ({ ...c, user: who(n0, c.userId), ...taskParts(c.task) })) });
    const off = subscribeLive((e) => {
      if (e.t === "start") { const n = people([e.call.userId]); line({ t: "start", call: { ...e.call, user: who(n, e.call.userId), ...taskParts(e.call.task) } }); }
      else if (e.t === "call") line({ t: "call", call: liveCall(e.call) }); else line(e);
    });
    const beat = setInterval(() => line({ t: "k" }), 15_000);
    const stop = () => { clearInterval(beat); off(); };
    res.once("close", stop); res.once("finish", stop);
  });
}
