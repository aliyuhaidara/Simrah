// v3.16.1 Structured execution spans for trace inspection and admin observability. Stores references and
// redacted summaries only — never raw prompts, private file contents or credentials.
import { randomUUID } from "node:crypto";
import { db, now } from "../db.js";
import { redactSecrets } from "./guardrails.js";

const clip = (v, n) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, " ").slice(0, n);

export function classifyError(error) {
  if (!error) return "";
  if (error.code === "budget" || error.budget) return "budget";
  if (error.name === "TimeoutError" || /timed out/i.test(String(error.message || ""))) return "timeout";
  if (error.cancelled || /stopped|cancel/i.test(String(error.message || ""))) return "cancelled";
  if (/not allowed|permission|unauthori[sz]ed|forbidden/i.test(String(error.message || ""))) return "permission";
  if (/validat|required|must be/i.test(String(error.message || ""))) return "validation";
  if (/provider|unavailable|cooling|rate limit/i.test(String(error.message || ""))) return "provider";
  return "execution";
}

/** Starts a span; call end() exactly once. Safe if the DB is unavailable (tracing never breaks execution). */
export function startSpan({ runId = "", parentRunId = null, workflowId = null, nodeId = null, toolId = null, agentId = null, userId = null, kind = "agent", name = "", retry = 0 } = {}) {
  const id = `sp_${randomUUID()}`, started = Date.now(), at = now();
  try {
    db.run("INSERT INTO execution_spans (id,run_id,parent_run_id,workflow_id,node_id,tool_id,agent_id,user_id,kind,name,started_at,ended_at,duration_ms,status,retry,input_tokens,output_tokens,cost_usd,cost_available,cache_status,error_class,summary_json,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      id, clip(runId, 80), parentRunId, workflowId, nodeId, toolId, agentId, userId ? String(userId) : null, clip(kind, 20), clip(name, 120), at, "", 0, "running", Number(retry) || 0, 0, 0, null, 1, "", "", "{}", at);
  } catch { /* observability must not break work */ }
  let ended = false;
  return {
    id,
    end(patch = {}) {
      if (ended) return; ended = true;
      const summary = patch.summary ? redactSecrets(JSON.stringify(patch.summary).slice(0, 1200)).text.slice(0, 1200) : "{}";
      try {
        db.run("UPDATE execution_spans SET ended_at=?, duration_ms=?, status=?, retry=?, input_tokens=?, output_tokens=?, cost_usd=?, cost_available=?, cache_status=?, error_class=?, summary_json=? WHERE id=?",
          now(), Math.max(0, Date.now() - started), clip(patch.status || "completed", 20), Number(patch.retry) || 0,
          Math.max(0, Number(patch.inputTokens) || 0), Math.max(0, Number(patch.outputTokens) || 0),
          patch.costUsd == null ? null : Number(patch.costUsd), patch.costAvailable === false ? 0 : 1,
          clip(patch.cacheStatus || "", 20), clip(patch.errorClass || "", 30), summary, id);
      } catch { /* observability must not break work */ }
    },
  };
}

const rowToSpan = (r) => ({
  id: r.id, runId: r.run_id, parentRunId: r.parent_run_id || null, workflowId: r.workflow_id || null, nodeId: r.node_id || null,
  toolId: r.tool_id || null, agentId: r.agent_id || null, kind: r.kind, name: r.name || "", startedAt: r.started_at, endedAt: r.ended_at || "",
  durationMs: r.duration_ms, status: r.status, retry: r.retry, inputTokens: r.input_tokens, outputTokens: r.output_tokens,
  costUsd: r.cost_available ? r.cost_usd : null, costAvailable: !!r.cost_available, cacheStatus: r.cache_status || "",
  errorClass: r.error_class || "", summary: (() => { try { return JSON.parse(r.summary_json || "{}"); } catch { return {}; } })(),
});

/** Lists spans for one run (trace inspection; ownership checked by caller via the run). */
export function listRunSpans(runId, { limit = 200 } = {}) {
  try {
    return db.all("SELECT * FROM execution_spans WHERE run_id=? ORDER BY started_at, id LIMIT ?", String(runId || ""), Math.max(1, Math.min(500, Number(limit) || 200))).map(rowToSpan);
  } catch { return []; }
}

/** Recent spans for admin observability (aggregate-safe; summaries are already redacted). */
export function recentSpans({ since = null, limit = 100 } = {}) {
  try {
    const n = Math.max(1, Math.min(500, Number(limit) || 100));
    const rows = since
      ? db.all("SELECT * FROM execution_spans WHERE created_at >= ? ORDER BY created_at DESC LIMIT ?", since, n)
      : db.all("SELECT * FROM execution_spans ORDER BY created_at DESC LIMIT ?", n);
    return rows.map(rowToSpan);
  } catch { return []; }
}

/** Aggregate span statistics without prompts or content. */
export function spanStats({ since = null } = {}) {
  try {
    const where = since ? "WHERE created_at >= ?" : "";
    const args = since ? [since] : [];
    const totals = db.get(`SELECT COUNT(*) AS total, SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS ok, SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) AS failed, SUM(CASE WHEN status='cancelled' THEN 1 ELSE 0 END) AS cancelled, SUM(CASE WHEN status='waiting_approval' THEN 1 ELSE 0 END) AS waiting, COALESCE(SUM(input_tokens),0) AS inputTokens, COALESCE(SUM(output_tokens),0) AS outputTokens, AVG(duration_ms) AS avgMs FROM execution_spans ${where}`, ...args) || {};
    const byTool = db.all(`SELECT COALESCE(NULLIF(tool_id,''), NULLIF(node_id,''), name, kind) AS id, kind, COUNT(*) AS count, SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS ok, SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) AS failed, SUM(CASE WHEN cache_status='hit' THEN 1 ELSE 0 END) AS cacheHits, SUM(CASE WHEN cache_status='miss' THEN 1 ELSE 0 END) AS cacheMisses, SUM(CASE WHEN error_class='timeout' THEN 1 ELSE 0 END) AS timeouts, SUM(CASE WHEN error_class='permission' THEN 1 ELSE 0 END) AS permissionDenials, COALESCE(SUM(input_tokens),0) AS inputTokens, COALESCE(SUM(output_tokens),0) AS outputTokens, COALESCE(SUM(cost_usd),0) AS costUsd, AVG(duration_ms) AS avgMs FROM execution_spans ${where} GROUP BY id, kind ORDER BY count DESC LIMIT 50`, ...args);
    return { total: Number(totals.total) || 0, completed: Number(totals.ok) || 0, failed: Number(totals.failed) || 0, cancelled: Number(totals.cancelled) || 0, waiting: Number(totals.waiting) || 0, inputTokens: Number(totals.inputTokens) || 0, outputTokens: Number(totals.outputTokens) || 0, avgMs: Math.round(Number(totals.avgMs) || 0), byTool: byTool.map((r) => ({ id: r.id || r.kind, kind: r.kind, count: r.count, ok: r.ok || 0, failed: r.failed || 0, cacheHits: r.cacheHits || 0, cacheMisses: r.cacheMisses || 0, timeouts: r.timeouts || 0, permissionDenials: r.permissionDenials || 0, inputTokens: r.inputTokens || 0, outputTokens: r.outputTokens || 0, costUsd: Number(r.costUsd) || 0, avgMs: Math.round(Number(r.avgMs) || 0) })) };
  } catch { return { total: 0, completed: 0, failed: 0, cancelled: 0, waiting: 0, inputTokens: 0, outputTokens: 0, avgMs: 0, byTool: [] }; }
}
