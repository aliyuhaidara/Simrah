import { randomUUID } from "node:crypto";
import { db, now, parse } from "./db.js";
import { sendPush } from "./notify/webpush.js";

/*
 * In-app notifications: study nudges, payment news, answers to requests and messages from the administrator.
 * Each one is kept in the learner's inbox (the bell in the top bar) and, when the learner has turned phone
 * notifications on, also sent to their devices.
 */

const KEEP = 100;

/** Saves a notification and (optionally) pushes it. Returns the stored row. */
export async function notifyUser(userId, { kind, title, body = "", url = "/", day = null, image = null, tag = "" }, { push = true, email } = {}) {
  const id = "n_" + randomUUID();
  // v1.21: a message from the administrator can carry a picture, shown in the inbox (a path on this site only).
  const pic = typeof image === "string" && /^\/api\/files\/bf_[0-9a-f-]{36}\//.test(image) ? image.slice(0, 300) : null;
  db.run("INSERT INTO notifications (id, user_id, kind, title, body, url, day, created_at, image) VALUES (?,?,?,?,?,?,?,?,?)", id, userId, kind, String(title).slice(0, 140), String(body || "").slice(0, 600), url || "/", day, now(), pic);
  db.run("DELETE FROM notifications WHERE user_id=? AND id NOT IN (SELECT id FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT ?)", userId, userId, KEEP);
  // v2.98 the same news by email: at once for money and support, gathered into one email for messages still unread (notices.js).
  // `email: false` when the caller sends its own email (or the administrator chose not to), `true` to always send it.
  try { (await import("./notify/notices.js")).onNotice(userId, { id, kind, title: String(title).slice(0, 140), body: String(body || "").slice(0, 600), url: url || "/" }, email); } catch (e) { console.warn("[notice]", e.message); }
  if (push) await pushTo(userId, { title, body, url, tag: tag || `${kind}-${id.slice(2, 10)}` });
  return db.get("SELECT * FROM notifications WHERE id=?", id);
}

/** Sends to every device the learner turned phone notifications on for (when they have that switched on). */
export async function pushTo(userId, data, opts = undefined) {
  const u = db.get("SELECT notify FROM users WHERE id=?", userId);
  if (!(parse(u?.notify, {}) || {}).push) return 0;
  let sent = 0;
  for (const s of db.all("SELECT * FROM push_subs WHERE user_id=?", userId)) {
    try {
      if ((await sendPush(s, data, opts)) === "gone") db.run("DELETE FROM push_subs WHERE endpoint=?", s.endpoint);
      else sent++;
    } catch { /* a notification that cannot be delivered must not break anything else */ }
  }
  return sent;
}

const pub = (r) => ({ id: r.id, kind: r.kind, title: r.title, body: r.body, url: r.url, image: r.image || null, createdAt: r.created_at, read: !!r.read_at });
export const listNotifications = (userId, limit = 40) => db.all("SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT ?", userId, limit).map(pub);
export const unreadCount = (userId) => db.get("SELECT COUNT(*) AS n FROM notifications WHERE user_id=? AND read_at IS NULL", userId).n;
/** The newest unread nudge from the last 20 hours, for the card on Today. */
export const freshNudge = (userId) => {
  const r = db.get("SELECT * FROM notifications WHERE user_id=? AND read_at IS NULL AND kind IN ('nudge','broadcast') AND created_at>? ORDER BY created_at DESC LIMIT 1", userId, new Date(Date.now() - 20 * 3600_000).toISOString());
  return r ? pub(r) : null;
};
export function markRead(userId, ids = null) {
  if (Array.isArray(ids) && ids.length) {
    for (const id of ids.slice(0, 100)) db.run("UPDATE notifications SET read_at=? WHERE id=? AND user_id=? AND read_at IS NULL", now(), String(id), userId);
  } else db.run("UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL", now(), userId);
  return unreadCount(userId);
}
