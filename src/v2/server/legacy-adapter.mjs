import { DatabaseSync } from "node:sqlite";
import { createHash, scryptSync, timingSafeEqual } from "node:crypto";
/** Read-only compatibility adapter for the v1 source actually inspected. */
export function legacyAdapter({ databasePath, developerIds = [], legacyPlanFeatures = {} }) {
  const db = new DatabaseSync(databasePath, { readOnly: true });
  db.exec("PRAGMA query_only=ON; PRAGMA busy_timeout=5000;");
  const required = { users: ["id","email","role","password_hash","suspended","plan","plan_until"], sessions: ["token_hash","user_id","expires_at","admin_id"] };
  for (const [table, columns] of Object.entries(required)) {
    const found = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map(x => x.name));
    for (const column of columns) if (!found.has(column)) throw new Error(`v1 auth adapter: missing ${table}.${column}; configure your verified host adapter.`);
  }
  return {
    authenticate(req) {
      const match = /(?:^|;\s*)sl_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || "");
      if (!match) return null;
      const key = createHash("sha256").update(match[1]).digest("hex");
      const row = db.prepare(`SELECT u.id,u.email,u.name,u.role,u.plan,u.plan_until,s.expires_at,s.admin_id
        FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND COALESCE(u.suspended,0)=0`).get(key, new Date().toISOString());
      if (!row || row.admin_id) return null; // impersonation sessions cannot access v2 finances or controls
      return { id: row.id, email: row.email, name: row.name, role: row.role, sessionKey: key, expiresAt: Date.parse(row.expires_at), isDeveloper: developerIds.includes(row.id), subscription: { plan: row.plan, expiresAt: row.plan_until ? Date.parse(row.plan_until) : 0, features: legacyPlanFeatures[row.plan] || [] } };
    },
    verifyStepUp(user, password) {
      if (typeof password !== "string" || password.length < 8 || password.length > 128) return false;
      const row = db.prepare("SELECT password_hash FROM users WHERE id=? AND COALESCE(suspended,0)=0").get(user.id);
      const [salt, hash] = String(row?.password_hash || "").split(":");
      if (!/^[a-f0-9]{32}$/.test(salt || "") || !/^[a-f0-9]{128}$/.test(hash || "")) return false;
      return timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(hash, "hex"));
    },
    userExists(id) { return !!db.prepare("SELECT id FROM users WHERE id=? AND COALESCE(suspended,0)=0").get(id); },
    close() { db.close(); }
  };
}
