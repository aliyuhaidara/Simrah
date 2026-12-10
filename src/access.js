import { db, json, parse } from "./db.js";

/*
 * v1.29 what an administrator has given or taken away from one learner (Administration → a learner → Access):
 *   unlimited  no allowance or daily limit applies to them, as for an administrator
 *   features   { feature: true | false }: true gives them a part of the app even when it is off for everyone (or not
 *              meant for their kind of learner); false takes it away from them alone. A feature not listed follows
 *              the app-wide setting.
 *   note       a private note for administrators
 *   companion  v1.58 Simrah's chat is a companion for them, for friendship and support, not for studies
 * Administrators themselves always have everything, without limits.
 */
export function readAccess(user) {
  if (!user) return { unlimited: false, features: {}, note: "" };
  const raw = user.access !== undefined ? user.access : user.id ? db.get("SELECT access FROM users WHERE id=?", user.id)?.access : null;
  const a = (typeof raw === "string" ? parse(raw, {}) : raw) || {};
  const features = {};
  for (const [k, v] of Object.entries(a.features || {})) if (typeof v === "boolean") features[k] = v;
  const bonus = a.bonus && typeof a.bonus === "object" ? { assistantDay: Math.max(0, Math.min(5000, Number(a.bonus.assistantDay) || 0)), chatDay: Math.max(0, Math.min(5000, Number(a.bonus.chatDay) || 0)), until: /^\d{4}-\d{2}-\d{2}$/.test(a.bonus.until || "") ? a.bonus.until : "" } : null;
  return { unlimited: !!a.unlimited, companion: !!a.companion, features, bonus, note: String(a.note || "").slice(0, 1000) };
}

export function saveAccess(userId, patch = {}, known = []) {
  const now = readAccess({ id: userId });
  const next = { ...now };
  if (typeof patch.unlimited === "boolean") next.unlimited = patch.unlimited;
  if (typeof patch.companion === "boolean") next.companion = patch.companion;
  if (typeof patch.note === "string") next.note = patch.note.trim().slice(0, 1000);
  // v2.50 extra daily AI questions: { assistantDay, chatDay, days } (days 0 = until removed); null takes it away
  if (patch.bonus === null) delete next.bonus;
  else if (patch.bonus && typeof patch.bonus === "object") {
    const n = (v) => Math.max(0, Math.min(5000, Math.floor(Number(v) || 0)));
    const days = Math.max(0, Math.min(365, Math.floor(Number(patch.bonus.days) || 0)));
    next.bonus = { assistantDay: n(patch.bonus.assistantDay), chatDay: n(patch.bonus.chatDay), until: days ? new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10) : "" };
    if (!next.bonus.assistantDay && !next.bonus.chatDay) delete next.bonus;
  }
  if (patch.features && typeof patch.features === "object") {
    next.features = { ...now.features };
    for (const [k, v] of Object.entries(patch.features)) {
      if (known.length && !known.includes(k)) continue;
      if (v === true || v === false) next.features[k] = v;
      else delete next.features[k];
    }
  }
  db.run("UPDATE users SET access=? WHERE id=?", json(next), userId);
  return next;
}

/** No allowances or daily limits: administrators, and learners an administrator made unlimited. */
/** v1.58 Simrah is only a companion for this learner (Administration → a learner → Access). */
export const companionOnly = (user) => !!user && readAccess(user).companion;
export const unlimited = (user) => !!user && (user.role === "admin" || readAccess(user).unlimited);
