// v2.89 Phone numbers: one number, one account; finding the people in someone's contacts who are on Simrah; and the
// invitation link for the ones who are not.
//
//   POST /api/contacts/match   { numbers: ["0803…", "+44 7700 …"] } → { matches: [{ key, name, avatar }], others: n }
//                              Numbers are matched, never stored. Only people who allow messages from others are returned.
//   GET  /api/contacts/invite  { link, message }  the signed-in person's own sign-up link (their referral code in it)
import { randomBytes } from "node:crypto";
import { db } from "./db.js";
import { config } from "./config.js";
import { HttpError, readJson } from "./http.js";
import { callingCodeOf, normalizePhone } from "./phoneKey.js";

export const PHONE_TAKEN = "That phone number is already used by another Simrah account. If it is yours, sign in to that account (or recover it) instead of making a second one.";

/** Is this number (any spelling) used by an account other than `exceptId`? */
export function phoneTaken(tel, exceptId = null) {
  const key = normalizePhone(tel);
  if (!key) return false;
  return !!db.get("SELECT 1 FROM users WHERE phone_key=? AND id<>?", key, exceptId || "");
}
export function assertPhoneFree(tel, exceptId = null) { if (phoneTaken(tel, exceptId)) throw new HttpError(409, PHONE_TAKEN); }
/** Records the number on the account (the database refuses a second account with the same one). */
export function claimPhone(userId, tel) {
  const key = normalizePhone(tel);
  try { db.run("UPDATE users SET phone_key=? WHERE id=?", key || null, userId); }
  catch (e) { if (/UNIQUE/i.test(String(e?.message))) throw new HttpError(409, PHONE_TAKEN); throw e; }
  return key;
}

const hits = new Map(); // userId → times (a guard against walking through every number)
function guard(uid) {
  const t = Date.now(), list = (hits.get(uid) || []).filter((x) => t - x < 3_600_000);
  if (list.length >= 8) throw new HttpError(429, "You've checked your contacts a few times already. Try again in an hour.");
  list.push(t); hits.set(uid, list);
}
function refCode(user) {
  const have = db.get("SELECT ref_code FROM users WHERE id=?", user.id)?.ref_code;
  if (have) return have;
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let i = 0; i < 6; i++) {
    const c = Array.from(randomBytes(6), (b) => A[b % A.length]).join("");
    try { db.run("UPDATE users SET ref_code=? WHERE id=? AND ref_code IS NULL", c, user.id); } catch { continue; }
    return db.get("SELECT ref_code FROM users WHERE id=?", user.id).ref_code;
  }
  throw new HttpError(500, "Couldn't make your invitation link. Please try again.");
}

export function registerContacts(router, { requireUser }) {
  router.post("/api/contacts/match", async (ctx) => {
    const user = requireUser(ctx), b = await readJson(ctx.req);
    const raw = Array.isArray(b.numbers) ? b.numbers.slice(0, 1500) : [];
    guard(user.id);
    db.exec("CREATE TABLE IF NOT EXISTS dm_prefs (user_id TEXT PRIMARY KEY, open INTEGER NOT NULL DEFAULT 1)");
    const mine = db.get("SELECT phone_key FROM users WHERE id=?", user.id)?.phone_key || "";
    const cc = callingCodeOf(mine) || "234";
    const keys = [...new Set(raw.map((n) => normalizePhone(n, cc)).filter((k) => k && k !== mine))];
    const matches = [];
    for (let i = 0; i < keys.length; i += 400) {
      const part = keys.slice(i, i + 400);
      for (const r of db.all(`SELECT u.id, u.name, u.phone_key, u.avatar_at, COALESCE(p.open,1) AS open FROM users u LEFT JOIN dm_prefs p ON p.user_id=u.id WHERE COALESCE(u.suspended,0)=0 AND u.phone_key IN (${part.map(() => "?").join(",")})`, ...part)) {
        if (r.open === 0) continue;
        matches.push({ key: r.phone_key, name: r.name, avatar: r.avatar_at ? `/api/messages/avatar/${r.id}` : null });
      }
    }
    return { matches, others: keys.length - matches.length };
  });
  router.get("/api/contacts/invite", (ctx) => {
    const user = requireUser(ctx), c = refCode(user);
    const origin = config.origin || `https://${ctx.req.headers.host || "localhost"}`;
    const link = `${origin}/join?ref=${c}`;
    const first = String(user.name || "").split(" ")[0];
    return { link, message: `${first ? `${first} here. ` : ""}Come and chat with me on ${config.appName || "Simrah"}: messages, calls, study help and more, free to start. Sign up with my link: ${link}` };
  });
}
