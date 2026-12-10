// v2.41 Administration → Developer, live: the server's health right now, every request as it happens, how fast and
// how reliable each AI task is (so a slow chat can be traced to the model, the task or the network), and the
// database's shape. Read-only; administrators only.
//
//   GET /api/admin/dev/live          CPU, memory, event-loop delay, requests a minute, errors, the latest requests
//   GET /api/admin/dev/ai-monitor    per AI task: calls, failures, typical and slow times, tokens; recent calls; chat routing
//   GET /api/admin/dev/schema        tables with column types, keys, indexes and row counts
import { db } from "../db.js";
import { config, aiEnabled } from "../config.js";
import { liveReport } from "../perf.js";
import { aiPaused } from "../engine/ai.js";

const pct = (arr, p) => (arr.length ? arr[Math.min(arr.length - 1, Math.floor((p / 100) * arr.length))] : null);

export function aiMonitor(hours = 24) {
  const since = new Date(Date.now() - Math.max(1, Math.min(24 * 30, Number(hours) || 24)) * 3600_000).toISOString();
  const rows = db.all("SELECT purpose, model, ok, duration_ms AS ms, input_tokens AS input, output_tokens AS output, error, created_at FROM ai_usage WHERE created_at >= ? ORDER BY id DESC LIMIT 20000", since);
  const by = new Map();
  for (const r of rows) {
    const t = by.get(r.purpose) || { task: r.purpose, calls: 0, failed: 0, ms: [], input: 0, output: 0, models: new Set(), lastError: null, lastAt: null };
    t.calls++; if (!r.ok) { t.failed++; if (!t.lastError) t.lastError = { at: r.created_at, error: String(r.error || "").slice(0, 200) }; }
    if (r.ms != null && r.ok) t.ms.push(r.ms);
    t.input += r.input || 0; t.output += r.output || 0; t.models.add(r.model); t.lastAt ??= r.created_at;
    by.set(r.purpose, t);
  }
  const tasks = [...by.values()].map((t) => { const s = t.ms.sort((a, b) => a - b); return { task: t.task, calls: t.calls, failed: t.failed, failRate: t.calls ? Math.round((t.failed / t.calls) * 1000) / 10 : 0, p50: pct(s, 50), p95: pct(s, 95), max: s.length ? s[s.length - 1] : null, timed: s.length, input: t.input, output: t.output, models: [...t.models].slice(0, 3), lastError: t.lastError, lastAt: t.lastAt }; })
    .sort((a, b) => b.calls - a.calls);
  const all = rows.filter((r) => r.ok && r.ms != null).map((r) => r.ms).sort((a, b) => a - b);
  // Simrah Chat: how messages were answered (phone tools vs the interpreter vs the AI)
  const day = since.slice(0, 10);
  const chat = db.get("SELECT COALESCE(SUM(asks),0) asks, COALESCE(SUM(tools),0) tools, COALESCE(SUM(web),0) web FROM chat_daily WHERE day >= ?", day) || { asks: 0, tools: 0, web: 0 };
  const routed = rows.filter((r) => r.purpose === "chat-route").length;
  return {
    since, provider: config.ai.provider || null, model: config.ai.model || null, fastModel: config.ai.fastModel || null, enabled: aiEnabled(), paused: aiPaused() || "",
    totals: { calls: rows.length, failed: rows.filter((r) => !r.ok).length, p50: pct(all, 50), p95: pct(all, 95) },
    tasks,
    recent: rows.slice(0, 40).map((r) => ({ at: r.created_at, task: r.purpose, model: r.model, ok: !!r.ok, ms: r.ms, input: r.input, output: r.output, error: r.ok ? "" : String(r.error || "").slice(0, 160) })),
    chat: { ...chat, routed, phoneShare: chat.asks + chat.tools ? Math.round((chat.tools / (chat.asks + chat.tools)) * 100) : null },
  };
}

export function schema() {
  const q = (name) => `"${String(name).replace(/"/g, "")}"`;
  return db.all("SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").map(({ name }) => {
    let rows = null; try { rows = db.get(`SELECT COUNT(*) AS n FROM ${q(name)}`).n; } catch { /* skip */ }
    const columns = db.all(`PRAGMA table_info(${q(name)})`).map((c) => ({ name: c.name, type: c.type || "", pk: !!c.pk, notnull: !!c.notnull, default: c.dflt_value }));
    const indexes = db.all(`PRAGMA index_list(${q(name)})`).map((i) => ({ name: i.name, unique: !!i.unique, columns: db.all(`PRAGMA index_info(${q(i.name)})`).map((c) => c.name) }));
    return { name, rows, columns, indexes };
  });
}

export function registerDevMonitor(router, { requireAdmin }) {
  router.get("/api/admin/dev/live", (ctx) => { requireAdmin(ctx); return liveReport({ limit: Number(ctx.url.searchParams.get("limit")) || 80 }); });
  router.get("/api/admin/dev/ai-monitor", (ctx) => { requireAdmin(ctx); return aiMonitor(ctx.url.searchParams.get("hours")); });
  router.get("/api/admin/dev/schema", (ctx) => { requireAdmin(ctx); return { tables: schema() }; });
}
