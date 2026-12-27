// v3.4 Changes made with no internet are sent when it is back (public/js/outboxSend.js), and a line that drops halfway
// means the same change can arrive twice. Each carries an id of its own: the first answer is kept for a month and
// given again, so a prayer, a shopping item or a focus session is never counted twice.
import { db, now } from "./db.js";

const KEEP_DAYS = 30, MOST = 200_000;
let ready = false, lastSweep = 0;
function table() {
  if (!ready) { db.exec("CREATE TABLE IF NOT EXISTS offline_done (user_id TEXT NOT NULL, id TEXT NOT NULL, answer TEXT, at TEXT NOT NULL, PRIMARY KEY (user_id, id)) WITHOUT ROWID"); ready = true; }
  if (Date.now() - lastSweep > 6 * 3600_000) { lastSweep = Date.now(); db.run("DELETE FROM offline_done WHERE at<?", new Date(Date.now() - KEEP_DAYS * 864e5).toISOString()); }
}

/** The id of a change that was made offline, or null for an ordinary request. */
export const offlineId = (req) => { const id = req.headers["x-offline-id"]; return req.method !== "GET" && typeof id === "string" && /^[a-z0-9-]{16,40}$/i.test(id) ? id : null; };

/** When it was really done: within the last month and not in the future. Null for an ordinary request. */
export function doneAt(req) {
  if (!offlineId(req)) return null;
  const t = Date.parse(String(req.headers["x-offline-at"] || "")), age = Date.now() - t;
  return Number.isFinite(t) && age >= -5 * 60_000 && age < KEEP_DAYS * 864e5 ? new Date(Math.min(t, Date.now())).toISOString() : null;
}

/** The answer already given to this change: { answer }, or null when it is new. */
export function answered(userId, id) {
  table();
  const r = db.get("SELECT answer FROM offline_done WHERE user_id=? AND id=?", userId, id);
  return r ? { answer: r.answer ? JSON.parse(r.answer) : { ok: true } } : null;
}

export function remember(userId, id, answer) {
  table();
  const text = JSON.stringify(answer ?? { ok: true });
  db.run("INSERT OR IGNORE INTO offline_done (user_id, id, answer, at) VALUES (?,?,?,?)", userId, id, text.length > MOST ? null : text, now());
}
