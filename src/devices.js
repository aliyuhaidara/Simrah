// v3.6 Signed-in devices. Every sign-in is one row in `sessions`, with the device it came from and when it was last used,
// so a person can see where their account is open (Profile → Sign-in and devices) and close any of them.
//
// A device is known by a long random cookie (sl_device), stored only as a hash. It answers two questions: has this
// person signed in here before (if not, they get an email), and may this device skip the second step for 30 days.
import { createHash, randomBytes } from "node:crypto";
import { db, now } from "./db.js";
import { cookie, isHttps, parseCookies } from "./http.js";

export const SESSION_COOKIE = "sl_session";
export const DEVICE_COOKIE = "sl_device";
const DAY = 86_400_000, KEEP_DAYS = 30, SHORT_HOURS = 12;
const sha256 = (v) => createHash("sha256").update(v).digest("hex");
const later = (ms) => new Date(Date.now() + ms).toISOString();

/** "Chrome on Android phone", "Simrah app on Android phone", "Edge on Windows computer". Said from the browser's own words. */
export function deviceLabel(ua = "") {
  const s = String(ua);
  const app = /SimrahApp/i.test(s) ? "Simrah app" : /EdgA?\//.test(s) ? "Edge" : /OPR\/|Opera|OPT\//.test(s) ? "Opera" : /SamsungBrowser/.test(s) ? "Samsung Internet" : /Firefox|FxiOS/.test(s) ? "Firefox"
    : /UCBrowser/.test(s) ? "UC Browser" : /CriOS|Chrome\//.test(s) ? "Chrome" : /Safari\//.test(s) ? "Safari" : "A browser";
  const on = /iPad/.test(s) ? "iPad" : /iPhone|iPod/.test(s) ? "iPhone" : /Android/.test(s) ? (/Mobile/.test(s) ? "Android phone" : "Android tablet") : /Windows/.test(s) ? "Windows computer"
    : /CrOS/.test(s) ? "Chromebook" : /Macintosh|Mac OS X/.test(s) ? "Mac" : /Linux/.test(s) ? "Linux computer" : "";
  return on ? `${app} on ${on}` : app;
}
const kindOf = (label) => (/phone|iPhone/i.test(label) ? "phone" : /tablet|iPad/i.test(label) ? "tablet" : "computer");

/** Adds a cookie without dropping one that is already waiting to be sent. */
export function addCookie(res, line) {
  const have = res.getHeader("Set-Cookie"), name = line.split("=")[0] + "=";
  res.setHeader("Set-Cookie", [...(have ? [have].flat() : []).filter((x) => !String(x).startsWith(name)), line]);
}
const deviceToken = (req) => { const t = parseCookies(req)[DEVICE_COOKIE]; return t && /^[a-f0-9]{48}$/.test(t) ? t : ""; };

/** Opens a session. keep = false: it ends when the browser is closed, or after twelve hours. */
export function createSession(res, req, userId, { method = "password", keep = true, trust = false } = {}) {
  const token = randomBytes(32).toString("hex"), secure = isHttps(req), label = deviceLabel(req.headers["user-agent"]);
  const dev = deviceToken(req) || randomBytes(24).toString("hex"), devHash = sha256(dev);
  db.run("DELETE FROM sessions WHERE expires_at<=?", now());
  const known = db.get("SELECT 1 FROM signin_devices WHERE user_id=? AND dev_hash=?", userId, devHash);
  const others = !!db.get("SELECT 1 FROM signin_devices WHERE user_id=? AND dev_hash<>?", userId, devHash);
  // The same person signing in again on the same device replaces the old row, so the list has one line for each device.
  db.run("DELETE FROM sessions WHERE user_id=? AND dev_hash=? AND admin_id IS NULL", userId, devHash);
  db.run("INSERT INTO sessions (token_hash, user_id, expires_at, created_at, sid, device, dev_hash, method, last_at, keep) VALUES (?,?,?,?,?,?,?,?,?,?)",
    sha256(token), userId, later(keep ? KEEP_DAYS * DAY : SHORT_HOURS * 3600_000), now(), randomBytes(8).toString("hex"), label, devHash, method, now(), keep ? 1 : 0);
  db.run(`INSERT INTO signin_devices (user_id, dev_hash, label, first_at, last_at, trusted_until) VALUES (?,?,?,?,?,?)
    ON CONFLICT(user_id, dev_hash) DO UPDATE SET label=excluded.label, last_at=excluded.last_at, trusted_until=COALESCE(excluded.trusted_until, trusted_until)`, userId, devHash, label, now(), now(), trust ? later(30 * DAY) : null);
  const line = cookie(SESSION_COOKIE, token, { maxAge: KEEP_DAYS * 86400, secure });
  addCookie(res, keep ? line : line.replace(/; Max-Age=\d+/, ""));
  addCookie(res, cookie(DEVICE_COOKIE, dev, { maxAge: 400 * 86400, secure }));
  return { newDevice: !known && others, label };
}

/** May this device skip the second step for this person? */
export function trustedDevice(req, userId) {
  const dev = deviceToken(req);
  return !!dev && !!db.get("SELECT 1 FROM signin_devices WHERE user_id=? AND dev_hash=? AND trusted_until>?", userId, sha256(dev), now());
}
export const forgetTrust = (userId) => db.run("UPDATE signin_devices SET trusted_until=NULL WHERE user_id=?", userId);

const touched = new Map(); // token hash → when it was last written (at most every five minutes)
/** Notes that a session is in use, and keeps an "stay signed in" one from ever running out while it is used. */
export function touchSession(req, res) {
  const token = parseCookies(req)[SESSION_COOKIE]; if (!token) return;
  const hash = sha256(token), t = Date.now();
  if (t - (touched.get(hash) || 0) < 300_000) return;
  if (touched.size > 5000) touched.clear();
  touched.set(hash, t);
  const row = db.get("SELECT keep, expires_at, admin_id FROM sessions WHERE token_hash=?", hash); if (!row || row.admin_id) return;
  const renew = row.keep !== 0 && new Date(row.expires_at).getTime() - t < (KEEP_DAYS - 1) * DAY;
  db.run("UPDATE sessions SET last_at=?, device=COALESCE(device, ?), expires_at=? WHERE token_hash=?", now(), deviceLabel(req.headers["user-agent"]), renew ? later(KEEP_DAYS * DAY) : row.expires_at, hash);
  if (renew && res && !res.headersSent) addCookie(res, cookie(SESSION_COOKIE, token, { maxAge: KEEP_DAYS * 86400, secure: isHttps(req) }));
}

/** Where this account is open, this device first. */
export function listSessions(userId, req) {
  const mine = sha256(parseCookies(req)[SESSION_COOKIE] || "");
  db.run("UPDATE sessions SET sid=lower(hex(randomblob(8))) WHERE user_id=? AND sid IS NULL", userId);
  return db.all("SELECT token_hash, sid, device, method, created_at, last_at FROM sessions WHERE user_id=? AND admin_id IS NULL AND expires_at>? ORDER BY COALESCE(last_at, created_at) DESC LIMIT 60", userId, now())
    .map((r) => ({ id: r.sid, device: r.device || "An earlier sign-in", kind: kindOf(r.device || ""), method: r.method || "", since: r.created_at, last: r.last_at || r.created_at, current: r.token_hash === mine }))
    .sort((a, b) => Number(b.current) - Number(a.current));
}
export function endSession(userId, sid) {
  const row = db.get("SELECT dev_hash FROM sessions WHERE user_id=? AND sid=? AND admin_id IS NULL", userId, String(sid || ""));
  if (!row) return 0;
  if (row.dev_hash) db.run("UPDATE signin_devices SET trusted_until=NULL WHERE user_id=? AND dev_hash=?", userId, row.dev_hash);
  return Number(db.run("DELETE FROM sessions WHERE user_id=? AND sid=?", userId, String(sid)).changes || 0);
}
/** Signs the person out everywhere but here. */
export function endOthers(userId, req) {
  const mine = sha256(parseCookies(req)[SESSION_COOKIE] || "");
  const own = db.get("SELECT dev_hash FROM sessions WHERE token_hash=?", mine)?.dev_hash || "";
  db.run("UPDATE signin_devices SET trusted_until=NULL WHERE user_id=? AND dev_hash<>?", userId, own);
  return Number(db.run("DELETE FROM sessions WHERE user_id=? AND admin_id IS NULL AND token_hash<>?", userId, mine).changes || 0);
}
