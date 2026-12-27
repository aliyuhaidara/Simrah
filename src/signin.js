// v3.6 Signing in, made stronger. Besides the password there are three things here:
//   a code by email       six digits, ten minutes, five tries: for anyone who forgot the password or never made one
//   two-step sign-in      chosen by the person (Profile → Sign-in and devices): the password, then an emailed code or one of
//                         eight backup codes. A device can be remembered for 30 days
//   a note by email       when an account is opened on a device it has not been opened on before
// Fingerprint and face sign-in is in passkeys.js, the list of devices in devices.js. An administrator chooses which of
// these people are offered (Administration → App → Sign-in). No answer here ever says whether an account exists.
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { config } from "./config.js";
import { db, memberNoOf, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { createSession, forgetTrust, trustedDevice } from "./devices.js";
import { getSetting, putSetting } from "./settings.js";
import { letter } from "./notify/letter.js";
import { mailEnabled, sendMail } from "./notify/mailer.js";
import { notifyUser } from "./inbox.js";
import { normalizePhone } from "./phoneKey.js";

const sha256 = (v) => createHash("sha256").update(v).digest("hex");
const MIN = 60_000, HOUR = 60 * MIN, CODE_LIFE = 10 * MIN, TRIES = 5;
const since = (ms) => new Date(Date.now() - ms).toISOString(), later = (ms) => new Date(Date.now() + ms).toISOString();
const count = (bucket, ms) => db.get("SELECT COUNT(*) AS n FROM auth_attempts WHERE bucket=? AND at>?", bucket, since(ms)).n;
const note = (bucket) => db.run("INSERT INTO auth_attempts (bucket, at) VALUES (?, ?)", bucket, now());
const first = (name) => String(name || "").trim().split(/\s+/)[0] || "there";
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/* ---------- what an administrator allows ---------- */
export const signinSettings = () => ({ code: true, passkey: true, alerts: true, ...(getSetting("signin", {}) || {}) });
export function saveSigninSettings(b) {
  const next = signinSettings();
  for (const k of ["code", "passkey", "alerts"]) if (typeof b?.[k] === "boolean") next[k] = b[k];
  putSetting("signin", next);
  return next;
}
/** What the sign-in page may offer. A code needs the site's email to be set up. */
export const signinOffers = () => { const s = signinSettings(); return { code: s.code && mailEnabled(), passkey: s.passkey }; };

/* ---------- who is it ---------- */
/** The account for an email address, a phone number in any spelling, or a user ID (SIM-00042). Null when there is none. */
export function findAccount(who) {
  const w = String(who || "").trim().slice(0, 200), cols = "id, name, email, role, suspended, password_hash";
  if (!w) return null;
  if (w.includes("@")) return db.get(`SELECT ${cols} FROM users WHERE email=?`, w.toLowerCase());
  if (/^sim/i.test(w)) { const no = memberNoOf(w); return no > 0 ? db.get(`SELECT ${cols} FROM users WHERE member_no=?`, no) : null; }
  const tel = normalizePhone(w);
  return tel ? db.get(`SELECT ${cols} FROM users WHERE phone_key=?`, tel) : null;
}
export const masked = (email) => { const [n, d] = String(email).split("@"); return `${n.slice(0, 2)}${"•".repeat(Math.max(1, Math.min(6, n.length - 2)))}@${d}`; };

/* ---------- codes ---------- */
function newCode(userId, purpose, keep = true) {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0"), ticket = randomBytes(24).toString("hex");
  db.run("DELETE FROM signin_codes WHERE expires_at<? OR (user_id=? AND user_id<>'' AND purpose=?)", now(), userId, purpose);
  db.run("INSERT INTO signin_codes (ticket, user_id, purpose, code_hash, tries, keep, expires_at) VALUES (?,?,?,?,0,?,?)", sha256(ticket), userId, purpose, sha256(ticket + code), keep ? 1 : 0, later(CODE_LIFE));
  return { ticket, code };
}
function codeMail(user, code, purpose) {
  const two = purpose !== "code", title = `${code.slice(0, 3)} ${code.slice(3)}`;
  const lines = [`Hello ${first(user.name)},`, purpose === "setup" ? "Type this code in Simrah to turn on two-step sign-in." : two ? "Your password was right. Type this code to finish signing in." : "Type this code to sign in. You don't need your password.",
    "It works once, for the next ten minutes.", "Nobody from our team will ever ask you for it. If you didn't try to sign in, ignore this email" + (two ? " and change your password." : ".")];
  return { to: user.email, subject: `${code} is your ${config.appName} code`, text: [title, ...lines].join("\n\n"), html: letter({ title, lines, preheader: `Your code is ${code}. It works for ten minutes.`, note: `Sent because someone asked to sign in to ${config.appName} with this email address.` }) };
}
const send = async (user, code, purpose) => { try { await sendMail(codeMail(user, code, purpose)); return true; } catch (e) { console.error("[signin-code]", e.message); return false; } };

/** Asks for a code. The answer is the same, and as quick, whether or not there is such an account. */
export function askCode(who, ip, { keep = true } = {}) {
  if (!signinOffers().code) throw new HttpError(400, "Codes by email aren't set up on this site. Use your password.");
  const w = String(who || "").trim(); if (w.length < 5) throw new HttpError(400, "Type your email address, phone number or user ID first.");
  if (ip) { if (count("code-ip:" + ip, HOUR) >= 20) throw new HttpError(429, "Too many codes were asked for from this connection. Try again in an hour, or use your password."); note("code-ip:" + ip); }
  const user = findAccount(w), bucket = "code:" + sha256((user?.email || w).toLowerCase());
  if (count(bucket, HOUR) >= 5) throw new HttpError(429, "Five codes were asked for in the last hour. Use the newest one, or your password.", { wait: 900 });
  note(bucket);
  const good = user && !user.suspended ? user : null, { ticket, code } = newCode(good?.id || "", "code", keep);
  if (good) send(good, code, "code");
  return { ok: true, ticket, minutes: 10, again: 45 };
}
/** Checks a code. Returns the row it belongs to, and uses it up. */
function useCode(ticket, code, purposes) {
  const t = sha256(String(ticket || "").slice(0, 100)), c = String(code || "").replace(/\D/g, "");
  const row = db.get("SELECT * FROM signin_codes WHERE ticket=?", t);
  if (!row || !purposes.includes(row.purpose) || row.expires_at < now()) throw new HttpError(410, "This code has run out. Ask for a new one.");
  if (row.tries >= TRIES) throw new HttpError(429, "Too many wrong codes. Ask for a new one.");
  if (c.length !== 6) throw new HttpError(400, "The code has six digits.");
  if (!row.user_id || !same(sha256(String(ticket) + c), row.code_hash)) {
    db.run("UPDATE signin_codes SET tries=tries+1 WHERE ticket=?", t); const left = TRIES - row.tries - 1;
    throw new HttpError(400, left > 0 ? `That code isn't right. ${left} ${left === 1 ? "try" : "tries"} left.` : "That code isn't right. Ask for a new one.", { left });
  }
  db.run("DELETE FROM signin_codes WHERE ticket=?", t);
  return row;
}

/* ---------- two steps ---------- */
export const twoStepOf = (userId) => { const r = db.get("SELECT two_step, backup FROM signin_prefs WHERE user_id=?", userId); return { on: !!r?.two_step, backup: (parse(r?.backup, []) || []).length }; };
export function backupCodes(userId) {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", codes = Array.from({ length: 8 }, () => Array.from({ length: 10 }, () => A[randomInt(A.length)]).join("").replace(/(.{5})/, "$1-"));
  db.run("INSERT INTO signin_prefs (user_id, two_step, backup, updated_at) VALUES (?,1,?,?) ON CONFLICT(user_id) DO UPDATE SET two_step=1, backup=excluded.backup, updated_at=excluded.updated_at", userId, JSON.stringify(codes.map((c) => sha256(userId + c))), now());
  return codes;
}
export function stopTwoStep(userId) { db.run("DELETE FROM signin_prefs WHERE user_id=?", userId); forgetTrust(userId); }
export async function startTwoStep(user) {
  if (!mailEnabled()) throw new HttpError(400, "Two-step sign-in sends codes by email, and email isn't set up on this site yet.");
  if (count("two:" + user.id, HOUR) >= 6) throw new HttpError(429, "Too many codes in the last hour. Try again later."); note("two:" + user.id);
  const { ticket, code } = newCode(user.id, "setup");
  if (!(await send(user, code, "setup"))) throw new HttpError(502, "The email couldn't be sent. Try again in a few minutes.");
  return { ticket, email: masked(user.email), again: 45 };
}
export function confirmTwoStep(user, { ticket, code }) {
  const row = useCode(ticket, code, ["setup"]); if (row.user_id !== user.id) throw new HttpError(400, "That code isn't right.");
}

/** Called once the password is right. Either opens the account, or asks for the second step. */
export async function finishPassword(req, res, user, { keep = true } = {}) {
  // Without the site's email there is no way to send a code, so the second step waits until it is set up again.
  if (!twoStepOf(user.id).on || !mailEnabled() || trustedDevice(req, user.id)) { open(req, res, user, { method: "password", keep }); return { ok: true }; }
  if (count("two:" + user.id, HOUR) >= 6) throw new HttpError(429, "Too many codes in the last hour. Use a backup code, or try again later.", { wait: 900 });
  note("two:" + user.id);
  const { ticket, code } = newCode(user.id, "two", keep), sent = await send(user, code, "two");
  return { ok: true, step: "code", ticket, sent, email: masked(user.email), again: 45 };
}
export async function resendTwoStep(ticket) {
  const row = db.get("SELECT user_id, keep, expires_at FROM signin_codes WHERE ticket=? AND purpose='two'", sha256(String(ticket || "")));
  if (!row || row.expires_at < now()) throw new HttpError(410, "This has run out. Sign in again with your password.");
  const user = db.get("SELECT id, name, email FROM users WHERE id=?", row.user_id);
  if (count("two:" + user.id, HOUR) >= 6) throw new HttpError(429, "Too many codes in the last hour. Use a backup code, or try again later."); note("two:" + user.id);
  const next = newCode(user.id, "two", !!row.keep), sent = await send(user, next.code, "two");
  return { ok: true, ticket: next.ticket, sent, email: masked(user.email), again: 45 };
}

/** Finishes a sign-in with an emailed code, or a backup code when it is the second step. */
export function finishCode(req, res, { ticket, code, trust = false } = {}, ip) {
  if (ip) { if (count("code-try:" + ip, 15 * MIN) >= 40) throw new HttpError(429, "Too many attempts. Please wait a few minutes and try again."); note("code-try:" + ip); }
  const typed = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const row = typed.length === 10 ? useBackup(ticket, typed) : useCode(ticket, code, ["code", "two"]);
  const user = db.get("SELECT id, name, email, role, suspended FROM users WHERE id=?", row.user_id);
  if (!user || user.suspended) throw new HttpError(403, "This account is paused. Please contact support.");
  // Someone who can read the account's email has proved it is theirs, so a code alone is enough, as with a reset link. With
  // two steps on, the password must come first: a code asked for on its own then leads to the password.
  if (row.purpose === "code" && twoStepOf(user.id).on && !trustedDevice(req, user.id)) throw new HttpError(409, "You turned on two-step sign-in, so type your password first. A code follows.", { password: true });
  db.run("DELETE FROM auth_attempts WHERE bucket=?", "login:" + sha256(user.email));
  open(req, res, user, { method: row.purpose === "two" ? "two-step" : "code", keep: !!row.keep, trust: row.purpose === "two" && !!trust });
  return { ok: true, name: first(user.name) };
}
function useBackup(ticket, typed) {
  const t = sha256(String(ticket || "").slice(0, 100)), row = db.get("SELECT * FROM signin_codes WHERE ticket=? AND purpose='two'", t);
  if (!row || row.expires_at < now()) throw new HttpError(410, "This has run out. Sign in again with your password.");
  if (row.tries >= TRIES) throw new HttpError(429, "Too many wrong codes. Sign in again with your password.");
  const p = db.get("SELECT backup FROM signin_prefs WHERE user_id=?", row.user_id), list = parse(p?.backup, []) || [], hash = sha256(row.user_id + typed.replace(/(.{5})/, "$1-"));
  if (!list.includes(hash)) { db.run("UPDATE signin_codes SET tries=tries+1 WHERE ticket=?", t); throw new HttpError(400, "That backup code isn't right, or was used before."); }
  db.run("UPDATE signin_prefs SET backup=? WHERE user_id=?", JSON.stringify(list.filter((x) => x !== hash)), row.user_id);
  db.run("DELETE FROM signin_codes WHERE ticket=?", t);
  return row;
}

/* ---------- opening the account ---------- */
/** Opens a session, keeps a line in the person's own sign-in list, and writes to them when the device is new. */
export function open(req, res, user, { method = "password", keep = true, trust = false } = {}) {
  const s = createSession(res, req, user.id, { method, keep, trust });
  db.run("INSERT INTO signin_log (user_id, at, method, device) VALUES (?,?,?,?)", user.id, now(), method, s.label);
  if (Math.random() < 0.02) db.run("DELETE FROM signin_log WHERE at<?", since(180 * 24 * HOUR));
  if (s.newDevice && signinSettings().alerts) { try { tellNewDevice(user, s.label); } catch (e) { console.error("[signin-note]", e.message); } }
  return s;
}
function tellNewDevice(user, label) {
  const u = user.email ? user : db.get("SELECT id, name, email FROM users WHERE id=?", user.id), title = "Your account was opened on a new device";
  notifyUser(u.id, { kind: "security", title, body: `${label}. If this wasn't you, open Sign-in and devices, sign it out and change your password.`, href: "/me/signin" });
  if (!mailEnabled()) return;
  const at = new Date().toLocaleString("en-GB", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" });
  const lines = [`Hello ${first(u.name)},`, `Your ${config.appName} account was just opened on a device it hasn't been used on before.`, "If this was you, there is nothing to do.", "If it wasn't, open Sign-in and devices, sign that device out, and change your password."];
  sendMail({ to: u.email, subject: title, text: [...lines, `${label}, ${at} (Lagos time)`, `${config.origin}/me/signin`].join("\n\n"), html: letter({ title, lines, facts: [["Device", label], ["When", `${at} (Lagos time)`]], link: config.origin ? `${config.origin}/me/signin` : "", label: "Sign-in and devices" }) }).catch((e) => console.error("[signin-note]", e.message));
}
export const recentSignins = (userId) => db.all("SELECT at, method, device FROM signin_log WHERE user_id=? ORDER BY at DESC LIMIT 12", userId);
