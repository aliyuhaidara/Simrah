// v3.15 Idempotency for chargeable requests: a repeated request with the same key replays the stored answer instead of
// calling the provider or charging again. Stored per user, scoped by route, pruned after 24 hours. No user content is
// logged beyond the answer record itself (same as the conversation).
import { createHash } from "node:crypto";
import { db, now } from "../db.js";

const TTL_MS = 24 * 60 * 60 * 1000;
let ready = false;
const table = () => {
  if (ready) return;
  db.run("CREATE TABLE IF NOT EXISTS ai_idempotency (user_id TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (user_id, key))");
  db.run("CREATE INDEX IF NOT EXISTS ai_idempotency_at ON ai_idempotency(created_at)");
  ready = true;
};

/** Stable bounded key from a client request id + route scope; empty when no usable key was supplied. */
export function idempotencyKey(raw, scope = "") {
  const s = String(raw || "").trim();
  if (!s || s.length > 200) return "";
  return `${scope ? `${scope}:` : ""}${createHash("sha256").update(s).digest("hex")}`;
}

export function getIdempotent(userId, key, { ttlMs = TTL_MS } = {}) {
  if (!key) return null;
  try {
    table();
    const row = db.get("SELECT value, created_at FROM ai_idempotency WHERE user_id=? AND key=?", String(userId || ""), key);
    if (!row) return null;
    if (Date.parse(row.created_at) <= Date.now() - ttlMs) return null;
    return JSON.parse(row.value);
  } catch { return null; }
}

export function putIdempotent(userId, key, value) {
  if (!key) return false;
  try {
    table();
    db.run("INSERT INTO ai_idempotency (user_id, key, value, created_at) VALUES (?,?,?,?) ON CONFLICT(user_id, key) DO UPDATE SET value=excluded.value, created_at=excluded.created_at", String(userId || ""), key, JSON.stringify(value), now());
    if (Math.random() < 0.05) db.run("DELETE FROM ai_idempotency WHERE created_at < ?", new Date(Date.now() - TTL_MS).toISOString());
    return true;
  } catch { return false; }
}

export function clearIdempotent(userId, key) {
  try { table(); if (key) db.run("DELETE FROM ai_idempotency WHERE user_id=? AND key=?", String(userId || ""), key); else db.run("DELETE FROM ai_idempotency WHERE user_id=?", String(userId || "")); return true; } catch { return false; }
}