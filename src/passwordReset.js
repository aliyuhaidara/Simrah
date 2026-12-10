import { randomBytes } from "node:crypto";
import { config } from "./config.js";
import { db, now } from "./db.js";
import { HttpError } from "./http.js";
import { hashPassword, normalizeEmail, sha256, validatePassword } from "./auth.js";
import { letter } from "./notify/letter.js";
import { mailEnabled, sendMail } from "./notify/mailer.js";
import { notifyUser } from "./inbox.js";

/*
 * v1.29 forgot password. A learner types their email on /forgot; if it belongs to an account, Simrah emails a link
 * to that address only. The link works once, for one hour, and opening it lets them choose a new password, which signs
 * them out everywhere else and signs them in here. The answer is the same whether or not the email has an account,
 * so nobody can use the page to find out who is registered. An administrator can also send the link to a learner.
 */
const HOUR = 3600_000;
const RULES = { ip: { max: 10, ms: HOUR }, email: { max: 3, ms: HOUR } };

const count = (bucket, ms) => db.get("SELECT COUNT(*) AS n FROM auth_attempts WHERE bucket=? AND at>?", bucket, new Date(Date.now() - ms).toISOString()).n;
const note = (bucket) => db.run("INSERT INTO auth_attempts (bucket, at) VALUES (?, ?)", bucket, now());
const first = (name) => String(name || "").trim().split(/\s+/)[0] || "there";

export const originOf = (req) => config.origin || (req ? `${req.headers["x-forwarded-proto"] === "https" ? "https" : "http"}://${req.headers.host || "localhost"}` : "");

/** A new link for this account (older unused ones stop working). Returns the address to open. */
export function createResetLink(userId, origin, { byAdmin = null } = {}) {
  const token = randomBytes(32).toString("hex");
  db.run("DELETE FROM password_resets WHERE user_id=? AND used_at IS NULL", userId);
  db.run("INSERT INTO password_resets (token_hash, user_id, created_at, expires_at, by_admin) VALUES (?,?,?,?,?)", sha256(token), userId, now(), new Date(Date.now() + HOUR).toISOString(), byAdmin);
  if (Math.random() < 0.05) db.run("DELETE FROM password_resets WHERE expires_at<?", new Date(Date.now() - 7 * 86_400_000).toISOString());
  return `${origin}/reset/${token}`;
}

export function resetMail(user, link, { byAdmin = false } = {}) {
  const title = "Choose a new password";
  const lines = [
    `Hello ${first(user.name)},`,
    byAdmin ? `An administrator of ${config.appName} sent you this link so you can choose a new password.` : `Someone (we hope you) asked to reset the password of your ${config.appName} account.`,
    "Tap the button to choose a new one. The link works once, for the next hour.",
    "If you didn't ask for this, you can ignore this email: your password stays as it is.",
  ];
  return {
    to: user.email,
    subject: `Reset your ${config.appName} password`,
    text: [...lines, link].join("\n\n"),
    html: letter({ title, lines, link, label: "Choose a new password", note: `${config.assistantName} sent this because a password reset was asked for on ${config.appName}. Never share this link.` }),
  };
}

/** The forgot-password form. Always answers the same way. */
export async function requestReset(email, req, ip) {
  const e = normalizeEmail(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new HttpError(400, "Enter the email address you signed up with.");
  if (ip) {
    if (count("reset-ip:" + ip, RULES.ip.ms) >= RULES.ip.max) throw new HttpError(429, "Too many requests from this connection. Please try again in an hour.");
    note("reset-ip:" + ip);
  }
  const bucket = "reset:" + sha256(e);
  const user = db.get("SELECT id, name, email, suspended FROM users WHERE email=?", e);
  if (user && !user.suspended && count(bucket, RULES.email.ms) < RULES.email.max) {
    note(bucket);
    const link = createResetLink(user.id, originOf(req));
    if (mailEnabled()) {
      try { await sendMail(resetMail(user, link)); } catch (err) { console.error("[reset-mail]", err.message); }
    } else {
      // No email set up: the administrator is told, so they can help the learner another way.
      for (const a of db.all("SELECT id FROM users WHERE role='admin' AND COALESCE(suspended,0)=0"))
        notifyUser(a.id, { kind: "admin", title: "A learner forgot their password", body: `${user.name} (${user.email}) asked for a reset link, but email isn't set up, so it couldn't be sent. Open Administration, tap them, and copy a reset link or give a temporary password.`, url: "/admin" }).catch(() => {});
    }
  }
  return { ok: true, email: e, mail: mailEnabled() };
}

function liveToken(token) {
  if (!/^[a-f0-9]{64}$/.test(String(token || ""))) throw new HttpError(404, "This link isn't right. Ask for a new one.");
  const r = db.get("SELECT r.user_id, r.expires_at, r.used_at, u.name, u.email, u.suspended FROM password_resets r JOIN users u ON u.id=r.user_id WHERE r.token_hash=?", sha256(token));
  if (!r) throw new HttpError(404, "This link isn't right, or a newer one was sent. Ask for a new one.");
  if (r.used_at) throw new HttpError(410, "This link was already used. If you still can't sign in, ask for a new one.");
  if (r.expires_at < now()) throw new HttpError(410, "This link has expired (they last an hour). Ask for a new one.");
  if (r.suspended) throw new HttpError(403, "This account is paused. Please contact support.");
  return r;
}

/** What the reset page shows before the new password is typed. */
export function checkReset(token) {
  const r = liveToken(token);
  const [name, domain] = r.email.split("@");
  return { name: first(r.name), email: `${name.slice(0, 2)}${"•".repeat(Math.max(1, name.length - 2))}@${domain}` };
}

/** Sets the new password. Signs them out everywhere; the caller signs them in on this device. */
export async function finishReset(token, { password, confirm }) {
  const r = liveToken(token);
  validatePassword(password);
  if (password !== confirm) throw new HttpError(400, "The two passwords don't match.");
  db.run("UPDATE users SET password_hash=? WHERE id=?", await hashPassword(password), r.user_id);
  db.run("UPDATE password_resets SET used_at=? WHERE token_hash=?", now(), sha256(token));
  db.run("DELETE FROM password_resets WHERE user_id=? AND used_at IS NULL", r.user_id);
  db.run("DELETE FROM sessions WHERE user_id=?", r.user_id);
  db.run("DELETE FROM auth_attempts WHERE bucket=?", "login:" + sha256(r.email));
  return r.user_id;
}
