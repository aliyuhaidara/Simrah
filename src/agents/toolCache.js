// v3.16.1 Safe durable tool-result cache. Only tools whose manifest declares a reusable cache policy are cached;
// keys bind tool id/version, canonical validated arguments, user scope, project, source file/config version.
// External state-changing and destructive tools are never generically cached. A hit never implies a new side effect.
import { db, now } from "../db.js";
import { sha256 } from "./schema.js";

const SHORT_TTL_MS = 10 * 60_000;
const REUSABLE_TTL_MS = 30 * 24 * 60 * 60_000;

/** Resolves the manifest cache policy into a concrete plan. */
export function cachePlan(manifest) {
  const p = manifest?.cachePolicy || manifest?.cache || { reusability: "never" };
  const side = manifest?.sideEffect || "read-only";
  if (side === "destructive" || side === "external-communication" || side === "financial" || side === "external-mutation") return { reusable: false, ttlMs: 0 };
  if (p.reusability === "reusable") return { reusable: true, ttlMs: REUSABLE_TTL_MS };
  if (p.reusability === "short") return { reusable: true, ttlMs: SHORT_TTL_MS };
  return { reusable: false, ttlMs: 0 };
}

export function toolCacheKey({ toolId, toolVersion = "1", argsHash, userId = "", projectId = null, fileVersion = null, configVersion = null }) {
  return sha256(JSON.stringify([String(toolId), String(toolVersion), String(argsHash), String(userId || ""), projectId || "", fileVersion ?? "", configVersion ?? ""]));
}

/** Looks up a committed success result. Returns { hit, entry } and updates hit counters. */
export function cacheGet({ key }) {
  try {
    const row = db.get("SELECT * FROM tool_cache WHERE key=?", String(key));
    if (!row) return { hit: false, entry: null };
    if (row.expires_at && row.expires_at <= now()) { try { db.run("DELETE FROM tool_cache WHERE key=?", row.key); } catch { /* ignore */ } return { hit: false, entry: null }; }
    try { db.run("UPDATE tool_cache SET hits=hits+1, last_hit_at=? WHERE key=?", now(), row.key); } catch { /* counters best effort */ }
    let result = null; try { result = JSON.parse(row.result_json); } catch { result = null; }
    if (!result) return { hit: false, entry: null };
    return { hit: true, entry: { key: row.key, toolId: row.tool_id, toolVersion: row.tool_version, argsHash: row.args_hash, result, originalExecutionAt: row.created_at, createdAt: row.created_at, expiresAt: row.expires_at || "", hits: (row.hits || 0) + 1, reuseReason: "identical validated arguments and unchanged scope/source version" } };
  } catch { return { hit: false, entry: null }; }
}

/** Stores a successful result. Only call for tools with a reusable cache plan. */
export function cachePut({ key, manifest, argsHash, userId = "", projectId = null, fileVersion = null, configVersion = null, result, plan = null }) {
  const p = plan || cachePlan(manifest);
  if (!p.reusable || !result?.ok) return false;
  const at = now(), expires = p.ttlMs ? new Date(Date.now() + p.ttlMs).toISOString() : "";
  try {
    db.run("INSERT INTO tool_cache (key,tool_id,tool_version,args_hash,user_id,project_id,file_version,config_version,result_json,ok,created_at,expires_at,hits,last_hit_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET result_json=excluded.result_json, ok=excluded.ok, created_at=excluded.created_at, expires_at=excluded.expires_at",
      key, String(manifest.id), String(manifest.version || "1"), String(argsHash), String(userId || ""), projectId || null, fileVersion ?? null, configVersion ?? null, JSON.stringify({ ok: true, text: result.text ?? "", data: result.data ?? null }), 1, at, expires, 0, at);
    return true;
  } catch { return false; }
}

/** Invalidates cached results for a project/file version change (source freshness). */
export function invalidateToolCache({ projectId = null, toolId = null } = {}) {
  try {
    if (projectId) db.run("DELETE FROM tool_cache WHERE project_id=?", projectId);
    else if (toolId) db.run("DELETE FROM tool_cache WHERE tool_id=?", toolId);
    else db.run("DELETE FROM tool_cache");
  } catch { /* best effort */ }
}

export function cacheStats() {
  try {
    const r = db.get("SELECT COUNT(*) AS entries, COALESCE(SUM(hits),0) AS hits FROM tool_cache") || {};
    const expired = db.get("SELECT COUNT(*) AS n FROM tool_cache WHERE expires_at IS NOT NULL AND expires_at <> '' AND expires_at <= ?", now())?.n || 0;
    return { entries: Number(r.entries) || 0, hits: Number(r.hits) || 0, expired: Number(expired) || 0 };
  } catch { return { entries: 0, hits: 0, expired: 0 }; }
}
