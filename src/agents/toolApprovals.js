// v3.16.1 Explicit approval binding for destructive/external tools. An approval is bound to the exact tool,
// exact arguments (stable hash), user, project, run and an expiry. Any changed argument invalidates it, and an
// approval is single-use. Approval ids come from the application, never from model output.
import { randomUUID } from "node:crypto";
import { db, now } from "../db.js";
import { argsHash } from "./schema.js";

const DEFAULT_TTL_MS = 15 * 60_000;

/** Whether a tool call requires explicit user approval (manifest policy + per-action rules). */
export function requiresToolApproval(manifest, args = {}) {
  const a = manifest?.approvalRequirements || manifest?.approval || null;
  if (!a) return false;
  if (a.required === true) return true;
  const action = String(args?.action || "").toLowerCase();
  return Array.isArray(a.when) && !!action && a.when.includes(action);
}

/** Records an explicit, user-issued approval for one exact call. */
export function grantToolApproval({ user, projectId = null, runId = "", toolId, args = {}, ttlMs = DEFAULT_TTL_MS } = {}) {
  if (!user?.id) throw new Error("An authenticated user is required to approve a tool call.");
  const id = `ta_${randomUUID()}`, at = now(), expiresAt = new Date(Date.now() + Math.max(1000, Math.min(24 * 3600_000, Number(ttlMs) || DEFAULT_TTL_MS))).toISOString();
  db.run("INSERT INTO tool_approvals (id,user_id,project_id,run_id,tool_id,args_hash,created_at,expires_at,used_at) VALUES (?,?,?,?,?,?,?,?,?)",
    id, String(user.id), projectId || null, String(runId || ""), String(toolId || ""), argsHash(args), at, expiresAt, "");
  return { id, toolId: String(toolId || ""), argsHash: argsHash(args), expiresAt, runId: String(runId || ""), projectId: projectId || null };
}

/** Consumes an approval if it matches this exact call; returns { ok, reason }. */
export function consumeToolApproval({ approvalId, user, projectId = null, runId = "", toolId, args = {} } = {}) {
  const id = String(approvalId || "");
  if (!id || !user?.id) return { ok: false, reason: "No explicit approval was provided for this action." };
  const row = db.get("SELECT * FROM tool_approvals WHERE id=?", id);
  if (!row) return { ok: false, reason: "That approval doesn't exist." };
  if (row.user_id !== String(user.id)) return { ok: false, reason: "That approval belongs to another user." };
  if (row.tool_id !== String(toolId || "")) return { ok: false, reason: "That approval is for a different tool." };
  if ((row.project_id || null) !== (projectId || null)) return { ok: false, reason: "That approval is for a different project." };
  if (row.run_id && runId && row.run_id !== String(runId)) return { ok: false, reason: "That approval is for a different run." };
  if (row.used_at) return { ok: false, reason: "That approval was already used." };
  if (row.expires_at <= now()) return { ok: false, reason: "That approval has expired. Ask again." };
  if (row.args_hash !== argsHash(args)) return { ok: false, reason: "The arguments changed after approval, so the approval is invalid." };
  db.run("UPDATE tool_approvals SET used_at=? WHERE id=? AND used_at=''", now(), id);
  const used = db.get("SELECT used_at FROM tool_approvals WHERE id=?", id)?.used_at;
  return used ? { ok: true, reason: "Approved." } : { ok: false, reason: "That approval was already used." };
}
