import { randomBytes, timingSafeEqual } from "node:crypto";
import { Fault, now } from "./store.mjs";
import { canOpen } from "../../adminAccess.js";
export const FEATURES = Object.freeze(["cv_review", "exam_sprint", "business_kit", "grant_studio", "business_suite"]);
export const text = (value, name, max = 240) => {
  if (typeof value !== "string" || !value.trim() || value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) throw new Fault(400, `Invalid ${name}.`);
  return value.trim();
};
export function feature(value) { if (!FEATURES.includes(value)) throw new Fault(400, "Unknown tool."); return value; }
export const isAdmin = user => user?.role === "admin";
export const isDeveloper = user => user?.isDeveloper === true;
export function requireAdmin(user) {
  if (!isAdmin(user)) throw new Fault(403, "Administrator access required.");
  // v2.65 administrators with chosen areas need "Business" for these.
  let ok = true; try { ok = canOpen(user, "business"); } catch { /* main app not loaded (tests of v2 alone) */ }
  if (!ok) throw new Fault(403, "Your administrator access doesn't include \"Business\". A super admin can add it in Administration → Admin access.");
}
export function requireDeveloper(user) { if (!isDeveloper(user)) throw new Fault(403, "Developer access required."); }
export function rateLimit(store, bucket, max = 120, interval = 60_000) {
  const result = store.run(`INSERT INTO v2_rate(bucket,count,until_ms) VALUES(?,1,?)
    ON CONFLICT(bucket) DO UPDATE SET count=CASE WHEN until_ms<=? THEN 1 ELSE count+1 END,
    until_ms=CASE WHEN until_ms<=? THEN excluded.until_ms ELSE until_ms END`, bucket, now()+interval, now(), now());
  const count = store.get("SELECT count FROM v2_rate WHERE bucket=?", bucket).count;
  if (count > max) throw new Fault(429, "Too many requests. Try again later.");
  return result;
}
export function session(store, user) {
  if (!user?.id || !user.sessionKey || !Number.isFinite(user.expiresAt) || user.expiresAt <= now()) throw new Fault(401, "Please sign in again.");
  store.run("INSERT INTO v2_sessions(session_key,user_id,csrf,expires_at) VALUES(?,?,?,?) ON CONFLICT(session_key) DO UPDATE SET expires_at=excluded.expires_at WHERE user_id=excluded.user_id", user.sessionKey, user.id, randomBytes(32).toString("hex"), user.expiresAt);
  const row = store.get("SELECT * FROM v2_sessions WHERE session_key=? AND user_id=?", user.sessionKey, user.id);
  if (!row || row.expires_at <= now()) throw new Fault(401, "Session expired.");
  return row;
}
export function requireStepUp(row) {
  if (!row.step_up_at || now() - row.step_up_at > 5*60_000) throw new Fault(403, "Confirm your password for this operation.", { code: "STEP_UP_REQUIRED" });
}
/** The page's own origin: the configured address, or the host the request came to (any scheme: a proxy may hide https). */
export function originOk(req, origin) {
  const o = req.headers.origin;
  if (!o) return false;
  if (o === origin) return true;
  const first = v => String(v || "").split(",")[0].trim().toLowerCase();
  const host = first(req.headers["x-forwarded-host"]) || first(req.headers.host);
  try { return !!host && new URL(o).host.toLowerCase() === host; } catch { return false; }
}
export function sameOriginMutation(req, origin, sessionRow) {
  if (!originOk(req, origin) || req.headers["sec-fetch-site"] === "cross-site") throw new Fault(403, "Same-origin request required.");
  const token = req.headers["x-v2-csrf"];
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token) || !timingSafeEqual(Buffer.from(token), Buffer.from(sessionRow.csrf))) throw new Fault(403, "Invalid CSRF token.");
}
export async function readBody(req, limit = 64*1024, raw = false) {
  let size = 0; const chunks = [];
  for await (const chunk of req) { size += chunk.length; if (size > limit) throw new Fault(413, "Request too large."); chunks.push(chunk); }
  const bytes = Buffer.concat(chunks);
  if (raw) return bytes;
  if (!(req.headers["content-type"] || "").startsWith("application/json")) throw new Fault(415, "Use application/json.");
  try { const value = JSON.parse(bytes.toString("utf8")); if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(); return value; }
  catch { throw new Fault(400, "Invalid JSON object."); }
}
export function reply(res, status, value, headers = {}) {
  res.writeHead(status, { "Content-Type":"application/json; charset=utf-8", "Cache-Control":"no-store", "X-Content-Type-Options":"nosniff", ...headers });
  res.end(JSON.stringify(value));
}
