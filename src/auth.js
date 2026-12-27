import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { emitEvent } from "./webhooks.js";
import { config } from "./config.js";
import { featureOn, signupMode } from "./control.js";
import { assertPhoneFree, claimPhone } from "./phones.js";
import { cleanPhone, missingGender, missingPathProfile, missingPhone, missingProfile } from "./engine/profile.js";
import { organizationAdminForUser, organizationForUser } from "./organizationAccess.js";
import { db, memberId, now } from "./db.js";
import { myAccess } from "./adminAccess.js";
import { HttpError, cookie, isHttps, parseCookies } from "./http.js";
import { SESSION_COOKIE, addCookie, createSession, endOthers } from "./devices.js";
import { findAccount, finishPassword, open } from "./signin.js";
import { alertAdmins, notifyAdmin, whoFacts } from "./notify/alerts.js";
import { creditWalletTx, SEAT_PRICE_NGN } from "./usageWallet.js";

export { SESSION_COOKIE };

const LIMITS = {
  failedPerEmail: { max: 5, windowMs: 15 * 60_000 },
  attemptsPerIp: { max: 40, windowMs: 15 * 60_000 },
  signupsPerIp: { max: 5, windowMs: 60 * 60_000 },
  invitePerIp: { max: 10, windowMs: 60 * 60_000 },
};

export const sha256 = (v) => createHash("sha256").update(v).digest("hex");
export const normalizeEmail = (e) => String(e || "").trim().toLowerCase();

export async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${((scryptSync(password, salt, 64))).toString("hex")}`;
}

async function passwordMatches(password, stored) {
  const [salt, expected] = String(stored).split(":");
  if (!salt || !expected) return false;
  const actual = scryptSync(password, salt, 64);
  const exp = Buffer.from(expected, "hex");
  return exp.length === actual.length && timingSafeEqual(exp, actual);
}

// A real hash used when the email is unknown, so response time does not reveal which emails exist.
const DUMMY_HASH = "00000000000000000000000000000000:" + "0".repeat(128);

function countSince(bucket, windowMs) {
  return db.get("SELECT COUNT(*) AS n FROM auth_attempts WHERE bucket=? AND at>?", bucket, new Date(Date.now() - windowMs).toISOString()).n;
}
function record(bucket) {
  db.run("INSERT INTO auth_attempts (bucket, at) VALUES (?, ?)", bucket, now());
  if (Math.random() < 0.02) db.run("DELETE FROM auth_attempts WHERE at<?", new Date(Date.now() - 86_400_000).toISOString());
}
function limit(bucket, rule, message = "Too many attempts. Please wait a few minutes and try again.") {
  if (countSince(bucket, rule.windowMs) >= rule.max) throw new HttpError(429, message);
}

export function validatePassword(password) {
  if (typeof password !== "string" || password.length < 8 || password.length > 128)
    throw new HttpError(400, "Use a password between 8 and 128 characters.");
}

/**
 * v1.24 Developer tools: an administrator signs in as a learner to see exactly what they see. The session remembers the
 * administrator (admin_id) and lasts two hours; "Back to my account" swaps it for a fresh session of the administrator.
 */
export function actAs(res, req, admin, userId) {
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + 2 * 3600_000);
  db.run("INSERT INTO sessions (token_hash, user_id, expires_at, created_at, admin_id) VALUES (?,?,?,?,?)", sha256(token), userId, expires.toISOString(), now(), admin.id);
  const old = parseCookies(req)[SESSION_COOKIE];
  if (old) db.run("DELETE FROM sessions WHERE token_hash=?", sha256(old));
  addCookie(res, cookie(SESSION_COOKIE, token, { maxAge: 2 * 3600, secure: isHttps(req) }));
}
export function stopActing(res, req, user) {
  if (!user?.acting_admin) return false;
  const admin = db.get("SELECT id FROM users WHERE id=? AND role='admin' AND COALESCE(suspended,0)=0", user.acting_admin);
  const token = parseCookies(req)[SESSION_COOKIE];
  if (token) db.run("DELETE FROM sessions WHERE token_hash=?", sha256(token));
  if (!admin) { res.setHeader("Set-Cookie", cookie(SESSION_COOKIE, "", { clear: true, secure: isHttps(req) })); return false; }
  createSession(res, req, admin.id, { method: "admin" });
  return true;
}

export function currentUser(req) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  return db.get(
    `SELECT u.id, u.email, u.name, u.role, u.daily_goal, u.exam_date, u.profile, u.avatar_at, u.created_at, u.parent, u.wa_phone, u.wa, u.timezone, u.circles, u.knowme, u.deen, u.access, u.member_no, s.admin_id AS acting_admin
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash=? AND s.expires_at>? AND COALESCE(u.suspended,0)=0`,
    sha256(token), now(),
  );
}

/** v1.21: how many Get to know me questions the learner has answered (the dashboard invites them until a few are). */
const knownCount = (u) => { try { return Object.values(JSON.parse(u.knowme || "{}")?.answers || {}).filter((a) => a?.a).length; } catch { return 0; } };
export function publicUser(u) {
  if (!u) return u;
  const out = publicUserBase(u);
  // v2.65 an administrator's access (super, full or chosen areas), so Administration shows only what they can open.
  if (u.role === "admin" && out) { try { out.adminAccess = myAccess(u); } catch { /* settings not ready */ } }
  return out;
}
function publicUserBase(u) {
  const profile = (() => { try { return JSON.parse(u.profile || "{}") || {}; } catch { return {}; } })();
  // v1.11: the key details still missing (empty for administrators, or when Required profile details is off).
  // v1.23: male or female is asked of everyone (administrators too), even with Required profile details switched off.
  // v1.43: and every learner must give a phone number (administrators aren't held up by it).
  const organizationProgram = organizationForUser(u);
  if (organizationProgram) {
    const assignedRole = organizationProgram.isIjmb || organizationProgram.modules.includes("school") ? "secondary"
      : organizationProgram.modules.includes("university") ? "university"
        : organizationProgram.modules.some((m) => ["career", "promotion"].includes(m)) ? "professional" : "secondary";
    profile.role = assignedRole;
    profile.institution = "";
    if (organizationProgram.isIjmb) {
      profile.schoolClass = profile.schoolClass || "IJMB A-Level (after SS 3)";
      profile.exams = [...new Set([...(profile.exams || []), "IJMB"])];
    }
  }
  const organizationAdmin = organizationProgram ? null : organizationAdminForUser(u);
  if (organizationAdmin) { profile.onboarded = true; profile.role = "organization-admin"; }
  const profileMissing = organizationAdmin ? [] : organizationProgram
    ? [...missingGender(profile), ...missingPhone(profile), ...(organizationProgram.isIjmb && !(profile.subjects || []).length ? [{ key: "subjects", label: "Your IJMB subjects" }] : [])]
    : u.role !== "admin"
    ? ["self-employed", "researcher"].includes(profile.role)
      ? [...(featureOn("requiredProfile") ? missingProfile(profile) : [...missingPhone(profile)])]
      : [...(featureOn("requiredProfile") ? missingProfile(profile) : [...missingGender(profile), ...missingPhone(profile)]), ...missingPathProfile(profile)]
    : missingGender(profile);
  return { id: u.id, userId: memberId(u.member_no), email: u.email, name: u.name, role: u.role, dailyGoal: u.daily_goal, examDate: u.exam_date, avatarUrl: u.avatar_at ? `/api/me/avatar?v=${encodeURIComponent(u.avatar_at)}` : null, parentSet: !!u.parent, deenSetup: /"setupAt"/.test(u.deen || ""), profile, profileMissing, organizationProgram, organizationAdmin, knowMe: knownCount(u), actingAdmin: u.acting_admin ? db.get("SELECT name FROM users WHERE id=?", u.acting_admin)?.name || "An administrator" : undefined };
}

/** Seconds until the oldest counted try falls out of the window, for "try again in 9 minutes". */
function waitFor(bucket, windowMs) {
  const at = db.get("SELECT MIN(at) AS at FROM auth_attempts WHERE bucket=? AND at>?", bucket, new Date(Date.now() - windowMs).toISOString())?.at;
  return Math.max(60, Math.ceil((windowMs - (Date.now() - new Date(at || Date.now()).getTime())) / 1000));
}

/** Signs in with an email address, phone number or user ID and the password. May answer { step: "code" } (src/signin.js). */
export async function login(req, res, { email, who, password, keep }, ip) {
  const typed = normalizeEmail(who ?? email);
  const pw = String(password || "").slice(0, 256);
  if (ip) {
    limit("ip:" + ip, LIMITS.attemptsPerIp);
    record("ip:" + ip);
  }
  const user = findAccount(typed);
  const emailBucket = "login:" + sha256(user ? normalizeEmail(user.email) : typed), rule = LIMITS.failedPerEmail;
  if (countSince(emailBucket, rule.windowMs) >= rule.max) {
    const wait = waitFor(emailBucket, rule.windowMs), min = Math.ceil(wait / 60);
    throw new HttpError(429, `Too many wrong passwords for this account. Try again in ${min} minute${min === 1 ? "" : "s"}.`, { wait });
  }
  const ok = await passwordMatches(pw, user?.password_hash || DUMMY_HASH);
  if (!user || !ok) {
    record(emailBucket);
    const fails = countSince(emailBucket, rule.windowMs), left = Math.max(0, rule.max - fails);
    // v2.22 repeated failures on one account are a security alert (once an hour per account at most).
    try {
      if (user && fails >= Math.max(3, rule.max - 1)) notifyAdmin("security", { title: "Repeated failed sign-ins", lines: [`${fails} wrong passwords were tried for one account in the last few minutes. Sign-in for it is paused for 15 minutes.`, "If this keeps happening, consider resetting the password from the learner's page."], facts: [["Account", user.email], ["From", ip ? ip.replace(/\.\d+$/, ".x") : "unknown"], ["Time", new Date().toISOString()]], href: "/admin/learners", key: `sec:${emailBucket}`, every: 3_600_000 });
    } catch { /* never block sign-in */ }
    throw new HttpError(400, `Those details don't match an account. ${left ? `${left} ${left === 1 ? "try" : "tries"} left before a 15 minute wait.` : "Sign-in is paused for 15 minutes."}`, { left });
  }
  if (user.suspended) throw new HttpError(403, "This account is paused. Please contact support.");
  db.run("DELETE FROM auth_attempts WHERE bucket=?", emailBucket);
  const done = await finishPassword(req, res, user, { keep: keep !== false });
  if (done.step) return done;
  // v2.22 sign-ins reach the administrators, at most once a day per person, after the answer is sent.
  try {
    const u = db.get("SELECT id, name, email, role, profile, plan FROM users WHERE id=?", user.id);
    if (u && u.role !== "admin") notifyAdmin("login", { title: `${u.name || u.email} signed in`, lines: [`${u.name || "A user"} signed in to ${config.appName}.`], facts: [...whoFacts(u), ["Time", new Date().toISOString()]], href: "/admin/learners", key: `login:${u.id}`, every: 24 * 3_600_000 });
  } catch { /* never block sign-in */ }
  return done;
}

/** Sign in with a programme ID; enrolled learners and scoped organization admins share this form. */
export async function loginOrganization(req, res, { organization, username, password }, ip) {
  const code = String(organization || "").trim().toUpperCase().slice(0, 20);
  const name = String(username || "").trim().toLowerCase().slice(0, 40);
  const bucket = "login-org:" + sha256(`${code}:${name}`);
  if (ip) { limit("ip:" + ip, LIMITS.attemptsPerIp); record("ip:" + ip); }
  limit(bucket, LIMITS.failedPerEmail, "Too many sign-in attempts for this account. Please wait 15 minutes.");
  const user = db.get(`WITH target AS (
      SELECT * FROM training_programs WHERE code=? AND status<>'deleted'
      UNION ALL
      SELECT p.* FROM training_program_code_aliases a JOIN training_programs p ON p.id=a.program_id
        WHERE a.code=? AND p.code<>? AND p.status<>'deleted'
    ) SELECT * FROM (
      SELECT u.id,u.password_hash,u.suspended,u.role,0 AS portal_access FROM target p
        JOIN training_program_enrollments e ON e.program_id=p.id JOIN users u ON u.id=e.user_id
        WHERE p.status='published' AND (lower(COALESCE(e.username,''))=? OR lower(u.email)=?)
      UNION ALL
      SELECT u.id,u.password_hash,u.suspended,u.role,1 AS portal_access FROM target p
        JOIN training_program_admins a ON a.program_id=p.id JOIN users u ON u.id=a.user_id
        WHERE (lower(a.username)=? OR lower(u.email)=?)
      UNION ALL
      SELECT u.id,u.password_hash,u.suspended,u.role,1 AS portal_access FROM target p
        JOIN users u ON u.role='admin' WHERE lower(u.email)=?
    ) ORDER BY portal_access DESC LIMIT 1`, code, code, code, name, name, name, name, name);
  const ok = await passwordMatches(String(password || "").slice(0, 256), user?.password_hash || DUMMY_HASH);
  if (!user || !ok) { record(bucket); throw new HttpError(400, "Organization ID, username or password is incorrect."); }
  if (user.suspended) throw new HttpError(403, "This account is paused. Please contact support.");
  db.run("DELETE FROM auth_attempts WHERE bucket=?", bucket);
  open(req, res, user, { method: "organisation" });
  return { portal: !!user.portal_access };
}

/** Sign-up needs a valid invitation code during the pilot. Admins are created only with the server tool. */
export async function signup(req, res, { email, name, password, confirm, invite, ref, phone, organization, username, organizationSignupCode }, ip) {
  if (ip) {
    limit("signup:" + ip, LIMITS.signupsPerIp, "Too many sign-ups from this connection. Please try later.");
    record("signup:" + ip);
  }
  const e = normalizeEmail(email);
  const n = String(name || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 200) throw new HttpError(400, "Enter a valid email address.");
  if (n.length < 2 || n.length > 80) throw new HttpError(400, "Enter your name.");
  // v1.43: the phone number is part of signing up. The form requires it; an account made without one (an older app)
  // is asked for it before anything else (publicUser's profileMissing).
  const tel = cleanPhone(phone);
  if (String(phone ?? "").trim() && !tel) throw new HttpError(400, "Enter your phone number like 0803 123 4567, or with the country code: +234 803 123 4567.");
  validatePassword(password);
  // Typed twice, so a slip of the finger doesn't lock someone out of a brand-new account.
  if (typeof confirm !== "string" || confirm !== password) throw new HttpError(400, confirm ? "The two passwords don't match. Type the same password in both boxes." : "Type your password again to confirm it.");

  let inviteHash = null;
  const mode = signupMode();
  const orgCode = String(organization || "").trim().toUpperCase().slice(0, 32);
  if (mode === "closed" && !orgCode) throw new HttpError(403, "New accounts are closed at the moment. Please check back soon.");
  const orgUsername = String(username || "").trim().toLowerCase();
  let orgProgram = null, orgCodeRow = null;
  if (orgCode) {
    if (!/^[a-z0-9_.-]{3,32}$/.test(orgUsername)) throw new HttpError(400, "Choose a username with 3–32 letters, numbers, dots, dashes or underscores.");
    if (!tel) throw new HttpError(400, "Enter a valid phone number to join an organization programme.");
    orgProgram = db.get(`SELECT p.id,p.code,p.name,p.organization,p.status FROM training_programs p WHERE p.code=? AND p.status='published'
      UNION ALL SELECT p.id,p.code,p.name,p.organization,p.status FROM training_program_code_aliases a JOIN training_programs p ON p.id=a.program_id
        WHERE a.code=? AND p.status='published' LIMIT 1`, orgCode, orgCode);
    if (!orgProgram) throw new HttpError(400, "That organization ID isn't listed. Check the ID or choose your organization from the list.");
    const raw = String(organizationSignupCode || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20);
    const codeHash = raw ? sha256(raw) : "";
    orgCodeRow = codeHash && db.get("SELECT * FROM training_program_signup_codes WHERE code_hash=? AND program_id=? AND status='active'", codeHash, orgProgram.id);
    if (!orgCodeRow || orgCodeRow.expires_at <= now()) throw new HttpError(400, "That organization sign-up code is invalid or expired. Ask your organization for a new code, or pay directly during sign-up.");
    if (db.get("SELECT 1 FROM training_program_enrollments WHERE program_id=? AND lower(username)=?", orgProgram.id, orgUsername)) throw new HttpError(400, "That username is already in use by a learner in this organization.");
  } else if (organizationSignupCode || username) throw new HttpError(400, "Choose an organization before entering its sign-up code or username.");
  if (mode !== "open" && !orgProgram) {
    if (ip) {
      limit("invite:" + ip, LIMITS.invitePerIp, "Too many invitation attempts. Please try later.");
      record("invite:" + ip);
    }
    const raw = String(invite || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    inviteHash = sha256(raw.slice(0, 5) + "-" + raw.slice(5));
    const inv = db.get("SELECT * FROM invites WHERE code_hash=?", inviteHash);
    if (!inv || inv.uses >= inv.max_uses || (inv.expires_at && inv.expires_at < now()))
      throw new HttpError(400, "That invitation code is not valid. Ask the person who invited you for a new one.");
  }
  if (db.get("SELECT 1 FROM users WHERE email=?", e)) throw new HttpError(400, "An account with this email already exists. Sign in instead.");
  if (tel) assertPhoneFree(tel); // v2.89 one phone number, one account

  const id = "u_" + randomUUID();
  const hash = await hashPassword(password);
  db.tx(() => {
    if (inviteHash) {
      const r = db.run("UPDATE invites SET uses=uses+1 WHERE code_hash=? AND uses<max_uses", inviteHash);
      if (r.changes !== 1) throw new HttpError(400, "That invitation code has just been used up.");
    }
    // Invited by a friend's link ("Invite friends"): remembered so both get a reward once the newcomer studies.
    const by = typeof ref === "string" && /^[A-Z0-9]{4,12}$/i.test(ref) ? db.get("SELECT id FROM users WHERE ref_code=?", ref.toUpperCase())?.id || null : null;
    db.run("INSERT INTO users (id, email, name, password_hash, role, plan, referred_by, created_at) VALUES (?,?,?,?, 'learner', 'free', ?, ?)", id, e, n, hash, by, now());
    if (tel) { db.run("UPDATE users SET profile=? WHERE id=?", JSON.stringify({ phone: tel, phoneShare: "admin" }), id); claimPhone(id, tel); }
    if (orgProgram) {
      const redeemed = db.run("UPDATE training_program_signup_codes SET status='redeemed',redeemed_by=?,redeemed_at=? WHERE code_hash=? AND program_id=? AND status='active' AND expires_at>?",
        id, now(), orgCodeRow.code_hash, orgProgram.id, now()).changes;
      if (redeemed !== 1) throw new HttpError(400, "That organization sign-up code has just been used or expired. Ask for a new one.");
      db.run("INSERT INTO training_program_enrollments (program_id,user_id,joined_at,username) VALUES (?,?,?,?)", orgProgram.id, id, now(), orgUsername);
      if (!orgCodeRow.is_free) creditWalletTx(id, SEAT_PRICE_NGN * 100, { programId: orgProgram.id, reference: `seat:${orgProgram.id}:${id}`, kind: "organization-seat" });
      else db.run("INSERT OR IGNORE INTO usage_wallets (user_id,balance_kobo,updated_at) VALUES (?,0,?)", id, now());
    }
  });
  createSession(res, req, id, { method: "signup" });
  const total = db.get("SELECT COUNT(*) AS n FROM users WHERE role='learner'").n;
  emitEvent("learner.signup", { id, name: n, email: e, invited: !!inviteHash }); // v1.34 webhooks
  alertAdmins("signup", { title: `New learner: ${n}`, lines: [`${n} (${e}) has just joined ${config.appName}.`, inviteHash ? "They used an invitation code." : "They signed up on their own.", `You now have ${total} learner${total === 1 ? "" : "s"}.`], href: "/admin" });
  return id;
}

/** Create a learner from an organization's private portal. The generated initial password is returned only once. */
export async function createOrganizationLearner(program, { name, email, username, phone } = {}) {
  const n = String(name || "").trim(), e = normalizeEmail(email), handle = String(username || "").trim().toLowerCase();
  const tel = cleanPhone(phone);
  if (n.length < 2 || n.length > 80) throw new HttpError(400, "Enter the learner's full name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 200) throw new HttpError(400, "Enter a valid learner email address.");
  if (!/^[a-z0-9_.-]{3,32}$/.test(handle)) throw new HttpError(400, "Choose a username with 3–32 letters, numbers, dots, dashes or underscores.");
  if (!tel) throw new HttpError(400, "Enter a valid learner phone number.");
  assertPhoneFree(tel);
  if (db.get("SELECT 1 FROM users WHERE email=?", e)) throw new HttpError(409, "That email already has a Simrah account. Ask the learner to sign in or use an organization sign-up code.");
  const temporaryPassword = randomBytes(9).toString("base64url");
  const passwordHash = await hashPassword(temporaryPassword);
  const id = "u_" + randomUUID(), at = now();
  db.tx(() => {
    const hasSeat = db.run("UPDATE training_programs SET seat_credits=seat_credits-1,updated_at=? WHERE id=? AND seat_credits>0", at, program.id).changes;
    if (!hasSeat) throw new HttpError(402, "There are no prepaid learner seats available. Buy a seat first.");
    if (db.get("SELECT 1 FROM users WHERE email=?", e)) throw new HttpError(409, "That email has just been used by another account.");
    if (db.get("SELECT 1 FROM training_program_enrollments WHERE program_id=? AND lower(username)=?", program.id, handle))
      throw new HttpError(409, "That username is already in use by a learner in this organization.");
    db.run("INSERT INTO users (id,email,name,password_hash,role,plan,created_at) VALUES (?,?,?,?,'learner','free',?)", id, e, n, passwordHash, at);
    db.run("UPDATE users SET profile=? WHERE id=?", JSON.stringify({ phone: tel, phoneShare: "admin" }), id);
    claimPhone(id, tel);
    db.run("INSERT INTO training_program_enrollments (program_id,user_id,joined_at,username) VALUES (?,?,?,?)", program.id, id, at, handle);
    creditWalletTx(id, SEAT_PRICE_NGN * 100, { programId: program.id, reference: `seat:${program.id}:${id}`, kind: "organization-seat" });
  });
  return { name: n, email: e, username: handle, organizationId: program.code, temporaryPassword };
}

/** Give an existing account scoped organization-admin access, or create an account with a one-time password. */
export async function createOrganizationAdmin(program, { name, email, username } = {}, createdBy) {
  const n = String(name || "").trim(), e = normalizeEmail(email), handle = String(username || "").trim().toLowerCase();
  if (n.length < 2 || n.length > 80) throw new HttpError(400, "Enter the organization administrator's full name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 200) throw new HttpError(400, "Enter a valid email address.");
  if (!/^[a-z0-9_.-]{3,32}$/.test(handle)) throw new HttpError(400, "Choose a username with 3–32 letters, numbers, dots, dashes or underscores.");
  const generatedPassword = randomBytes(9).toString("base64url");
  const passwordHash = await hashPassword(generatedPassword);
  const proposedId = "u_" + randomUUID(), at = now();
  let userId = "", existingAccount = false;
  db.tx(() => {
    const existing = db.get("SELECT id,name,suspended FROM users WHERE email=?", e);
    if (existing?.suspended) throw new HttpError(403, "That account is paused. Contact Simrah support before assigning organization access.");
    userId = existing?.id || proposedId;
    existingAccount = !!existing;
    if (db.get(`SELECT 1 FROM training_program_enrollments WHERE program_id=? AND lower(username)=? AND user_id<>?`, program.id, handle, userId) ||
        db.get(`SELECT 1 FROM training_program_admins WHERE program_id=? AND lower(username)=? AND user_id<>?`, program.id, handle, userId))
      throw new HttpError(409, "That username is already in use in this organization.");
    if (db.get("SELECT 1 FROM training_program_admins WHERE program_id=? AND user_id=?", program.id, userId))
      throw new HttpError(409, "This account is already an administrator for this organization.");
    if (!existing) db.run("INSERT INTO users (id,email,name,password_hash,role,plan,created_at,profile) VALUES (?,?,?,?,'learner','free',?,?)", userId, e, n, passwordHash, at, JSON.stringify({ onboarded: true, role: "organization-admin" }));
    db.run("INSERT INTO training_program_admins (program_id,user_id,username,created_by,created_at) VALUES (?,?,?,?,?)", program.id, userId, handle, createdBy, at);
  });
  const user = db.get("SELECT id,email,name FROM users WHERE id=?", userId);
  return { id: userId, name: user.name, email: user.email, username: handle, existingAccount, ...(!existingAccount ? { temporaryPassword: generatedPassword } : {}) };
}

/** Complete a direct-payment organization sign-up after Paystack has confirmed the one-off programme seat. */
export async function completeOrganizationSignup(req, res, { reference, password, confirm } = {}, ip) {
  if (ip) {
    limit("signup:" + ip, LIMITS.signupsPerIp, "Too many sign-ups from this connection. Please try later.");
    record("signup:" + ip);
  }
  const ref = String(reference || "");
  const order = db.get(`SELECT o.*,p.code,p.name AS programme_name,p.organization,p.status AS programme_status,
      pay.status AS payment_status,pay.amount,pay.kind,pay.plan,pay.interval
    FROM organization_signup_orders o JOIN training_programs p ON p.id=o.program_id
    JOIN payments pay ON pay.reference=o.reference WHERE o.reference=?`, ref);
  if (!order || order.kind !== "organization-signup" || order.amount !== SEAT_PRICE_NGN || order.payment_status !== "success" || order.status !== "paid")
    throw new HttpError(402, "We haven't confirmed the ₦2,000 programme payment yet. Check the receipt or try again in a moment.");
  if (order.programme_status !== "published") throw new HttpError(409, "This organization programme is no longer open for sign-up. Contact your organization.");
  if (order.completed_at) throw new HttpError(409, "This paid sign-up has already been completed. Sign in with your organization ID and username.");
  validatePassword(password);
  if (typeof confirm !== "string" || confirm !== password) throw new HttpError(400, "The two passwords don't match. Type the same password in both boxes.");
  if (db.get("SELECT 1 FROM users WHERE email=?", order.email)) throw new HttpError(409, "That email already has a Simrah account. Sign in with your account and ask the organization to link you to this programme.");
  if (db.get("SELECT 1 FROM training_program_enrollments WHERE program_id=? AND lower(username)=?", order.program_id, order.username))
    throw new HttpError(409, "That username has just been taken. Start sign-up again with a different username.");
  const id = "u_" + randomUUID(), at = now(), passwordHash = await hashPassword(password);
  db.tx(() => {
    const current = db.get("SELECT status,completed_at FROM organization_signup_orders WHERE reference=?", ref);
    if (!current || current.status !== "paid" || current.completed_at) throw new HttpError(409, "This paid sign-up has already been completed or changed.");
    if (db.get("SELECT 1 FROM users WHERE email=?", order.email)) throw new HttpError(409, "That email has just been used by another Simrah account.");
    if (db.get("SELECT 1 FROM training_program_enrollments WHERE program_id=? AND lower(username)=?", order.program_id, order.username))
      throw new HttpError(409, "That username has just been taken. Start sign-up again with a different username.");
    db.run("INSERT INTO users (id,email,name,password_hash,role,plan,created_at) VALUES (?,?,?,?,'learner','free',?)", id, order.email, order.name, passwordHash, at);
    db.run("UPDATE users SET profile=? WHERE id=?", JSON.stringify({ phone: order.phone, phoneShare: "admin" }), id);
    db.run("INSERT INTO training_program_enrollments (program_id,user_id,joined_at,username) VALUES (?,?,?,?)", order.program_id, id, at, order.username);
    creditWalletTx(id, SEAT_PRICE_NGN * 100, { programId: order.program_id, reference: `direct-seat:${ref}`, kind: "organization-seat" });
    db.run("UPDATE organization_signup_orders SET status='completed',completed_at=? WHERE reference=?", at, ref);
    db.run("UPDATE payments SET user_id=? WHERE reference=?", id, ref);
  });
  createSession(res, req, id, { method: "signup" });
  emitEvent("learner.signup", { id, name: order.name, email: order.email, invited: false, organization: order.organization });
  alertAdmins("signup", { title: `New organization learner: ${order.name}`, lines: [`${order.name} (${order.email}) joined ${order.organization} · ${order.programme_name}.`, `Their one-off ₦${SEAT_PRICE_NGN.toLocaleString("en-NG")} fee covers this full programme${/IJMB/i.test(order.programme_name) ? " and the entire IJMB period" : ""}.`], href: "/admin/training-programs" });
  return id;
}

export function logout(req, res) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (token) db.run("DELETE FROM sessions WHERE token_hash=?", sha256(token));
  res.setHeader("Set-Cookie", cookie(SESSION_COOKIE, "", { clear: true, secure: isHttps(req) }));
}

export async function changePassword(user, { current, next, confirm }, req = null) {
  const row = db.get("SELECT password_hash FROM users WHERE id=?", user.id);
  if (!(await passwordMatches(String(current || ""), row.password_hash))) throw new HttpError(400, "Your current password is incorrect.");
  validatePassword(next);
  if (confirm !== undefined && confirm !== next) throw new HttpError(400, "The two new passwords don't match.");
  db.run("UPDATE users SET password_hash=? WHERE id=?", await hashPassword(next), user.id);
  return req ? endOthers(user.id, req) : 0; // v3.6 a changed password signs every other device out
}

/** v1.41 Checks a signed-in learner's password before something that can't be undone (deleting the account). */
export async function checkPassword(userId, password) {
  const row = db.get("SELECT password_hash FROM users WHERE id=?", userId);
  limit(`pw:${userId}`, { max: 8, windowMs: 15 * 60_000 });
  if (!row || !(await passwordMatches(String(password || ""), row.password_hash))) { record(`pw:${userId}`); return false; }
  return true;
}

/** Invitation codes: 10 readable characters, stored only as a hash. */
export function createInvite({ note = "", maxUses = 1, days = 30 } = {}) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(10);
  const code = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  const formatted = code.slice(0, 5) + "-" + code.slice(5);
  db.run(
    "INSERT INTO invites (code_hash, note, max_uses, uses, expires_at, created_at) VALUES (?,?,?,0,?,?)",
    sha256(formatted), String(note).slice(0, 120), Math.max(1, Math.min(100, maxUses)),
    days ? new Date(Date.now() + days * 86_400_000).toISOString() : null, now(),
  );
  return formatted;
}

/** A temporary password an administrator gives a learner who is locked out (they change it from Me afterwards). */
export async function temporaryPassword(userId) {
  const letters = "abcdefghjkmnpqrstuvwxyz23456789";
  const pick = randomBytes(10);
  const temp = Array.from(pick, (b) => letters[b % letters.length]).join("").replace(/(.{5})/, "$1-");
  db.run("UPDATE users SET password_hash=? WHERE id=?", await hashPassword(temp), userId);
  db.run("DELETE FROM sessions WHERE user_id=?", userId);
  return temp;
}

/** v1.29: signs someone in (after they set a new password from a reset link). */
export const startSession = (res, req, userId, method = "reset") => open(req, res, { id: userId }, { method });
