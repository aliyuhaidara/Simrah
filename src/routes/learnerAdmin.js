import { db, now } from "../db.js";
import { randomUUID } from "node:crypto";
import { HttpError, clientIp, readJson } from "../http.js";
import { twoStepOf } from "../signin.js";
import { hashPassword, normalizeEmail, sha256, startSession, validatePassword } from "../auth.js";
import { FEATURES, featuresFor, getFeatures } from "../control.js";
import { readAccess, saveAccess } from "../access.js";
import { GAME_IDS, GAME_NAMES, gameSwitches, gamesFor } from "../games.js";
import { mailEnabled, sendMail } from "../notify/mailer.js";
import { config } from "../config.js";
import { certDesign } from "../books.js";
import { companyName } from "../control.js";
import { checkReset, createResetLink, finishReset, originOf, requestReset, resetMail } from "../passwordReset.js";
import { learnerSpend } from "../cost.js";
import { whoForLearner, whoList, whoOverview } from "../who.js";
import { hasRecovery, requestOf } from "../recovery.js";
import { readProfile } from "../engine/profile.js";
import { pathwayForProfile } from "../../public/js/proPathways.js";
import { creditWallet, walletPayload } from "../usageWallet.js";

/*
 * v1.29 forgot password, and more of what an administrator can do for one learner (Administration → tap a learner):
 *
 *   POST /api/auth/forgot                       { email } emails a reset link if the address has an account
 *   GET  /api/auth/reset/:token                 is the link still good (first name, masked email)
 *   POST /api/auth/reset                        { token, password, confirm } sets it and signs them in
 *
 *   GET  /api/admin/users/:id/detail            access, every feature as they see it, numbers, sign-ins, lock
 *   PUT  /api/admin/users/:id/access            { unlimited, features: { key: true | false | null }, note }
 *   POST /api/admin/users/:id/reset-link        emails them a reset link (and shows it, to send another way)
 *   POST /api/admin/users/:id/set-password      { password } a password the administrator chooses
 *   POST /api/admin/users/:id/signout           signs them out on every device
 *   POST /api/admin/users/:id/unlock            clears the sign-in lock after too many wrong tries
 *
 *   GET  /api/admin/who                         v1.33 every module with how many learners use it
 *   GET  /api/admin/who/:key                    v1.33 the learners behind one number (name, email, phone, dates)
 *
 *   GET  /api/certificates/preview/deen         Deen Academy certificate's wording, to draw a preview with the
 *                                               learner's own name before it is earned
 */
export function registerLearnerAdmin(router, { requireAdmin, adminLog }) {
  router.post("/api/auth/forgot", async (ctx) => {
    const b = await readJson(ctx.req);
    return requestReset(b.email, ctx.req, clientIp(ctx.req));
  });
  router.get("/api/auth/reset/:token", (ctx) => checkReset(ctx.params.token));
  router.post("/api/auth/reset", async (ctx) => {
    const b = await readJson(ctx.req);
    const userId = await finishReset(String(b.token || ""), { password: b.password, confirm: b.confirm });
    startSession(ctx.res, ctx.req, userId);
    return { ok: true };
  });

  router.get("/api/certificates/preview/deen", (ctx) => {
    if (!ctx.user) throw new HttpError(401, "Please sign in.");
    return { design: certDesign().deen, app: config.appName, company: companyName(), name: ctx.user.name };
  });

  const learner = (id) => {
    const u = db.get("SELECT id, name, email, role, suspended, profile, access, created_at, last_seen, plan, plan_until FROM users WHERE id=?", id);
    if (!u) throw new HttpError(404, "No such account.");
    return u;
  };

  router.get("/api/admin/learner-paths", (ctx) => {
    requireAdmin(ctx);
    const fields = [
      "role", "schoolClass", "stream", "exams", "subjects", "examYear", "dreamCourse",
      "institution", "institutionType", "award", "programme", "level", "gpa",
      "employer", "jobTitle", "industry", "experience", "qualification", "discipline",
      "track", "certification", "awardingBody", "stage", "skillFocus", "targetRole", "examDate", "goal", "studyHours",
      "strengths", "weaknesses", "styles", "religion", "gender",
    ];
    const rows = db.all("SELECT id, name, email, role, profile, created_at, last_seen FROM users WHERE role<>'admin' ORDER BY created_at DESC");
    return {
      learners: rows.map((u) => {
        const full = readProfile(u);
        const profile = Object.fromEntries(fields.filter((key) => full[key] !== undefined && full[key] !== null && full[key] !== "").map((key) => [key, full[key]]));
        const path = pathwayForProfile(profile);
        return {
          id: u.id, name: u.name, email: u.email, role: profile.role || u.role,
          createdAt: u.created_at, lastSeen: u.last_seen || null,
          profile, pathTitle: path?.title || "",
        };
      }),
    };
  });

  router.get("/api/admin/who", (ctx) => { requireAdmin(ctx); const only = ctx.url.searchParams.get("keys"); return whoOverview(only ? only.split(",") : null); });
  router.get("/api/admin/who/:key", (ctx) => {
    requireAdmin(ctx);
    const r = whoList(ctx.params.key);
    if (!r) throw new HttpError(404, "There is no such list.");
    return r;
  });
  router.get("/api/admin/users/:id/detail", (ctx) => {
    requireAdmin(ctx);
    const u = learner(ctx.params.id);
    const access = readAccess(u);
    const everyone = getFeatures();
    const theirs = featuresFor(u);
    const since30 = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const n = (sql, ...p) => db.get(sql, ...p)?.n || 0;
    return {
      access,
      features: Object.entries(FEATURES).map(([id, f]) => ({ id, label: f.label, note: f.note, everyone: everyone[id] !== false, theirs: u.role === "admin" || theirs[id] !== false, set: id in access.features ? access.features[id] : null })),
      // v1.64 each brain-training game, switched on or off for this learner alone
      games: (() => { const all = gameSwitches(), mine = gamesFor(u); return GAME_IDS.map((id) => ({ id, label: GAME_NAMES[id] || id, everyone: all[id], theirs: mine[id], set: typeof access.features[`game:${id}`] === "boolean" ? access.features[`game:${id}`] : null })); })(),
      stats: {
        courses: n("SELECT COUNT(*) AS n FROM packs WHERE user_id=?", u.id),
        lessons: n("SELECT COUNT(*) AS n FROM topic_progress WHERE user_id=? AND learned_at IS NOT NULL", u.id),
        answers30: n("SELECT COUNT(*) AS n FROM attempts WHERE user_id=? AND created_at>=?", u.id, since30),
        ai30: n("SELECT COUNT(*) AS n FROM ai_usage WHERE user_id=? AND created_at>=?", u.id, since30),
        certificates: n("SELECT COUNT(*) AS n FROM certificates WHERE user_id=? AND revoked=0", u.id),
        xp: n("SELECT COALESCE(SUM(amount),0) AS n FROM xp_events WHERE user_id=?", u.id),
      },
      // v1.30: the names of their courses, newest first, with how far they are.
      courses: db.all(`SELECT p.id, p.title, p.status, p.created_at AS created, p.exam_date AS exam,
          (SELECT COUNT(*) FROM topics t WHERE t.pack_id=p.id) AS topics,
          (SELECT COUNT(*) FROM topic_progress g WHERE g.pack_id=p.id AND g.user_id=p.user_id AND g.learned_at IS NOT NULL) AS learned
        FROM packs p WHERE p.user_id=? ORDER BY p.created_at DESC LIMIT 200`, u.id),
      // v1.31: what they have cost in AI, estimated from their tokens.
      spend: learnerSpend(u.id),
      wallet: walletPayload(u.id),
      // v1.33: every part of the app they have signed up to or used.
      modules: whoForLearner(u.id),
      sessions: n("SELECT COUNT(*) AS n FROM sessions WHERE user_id=? AND expires_at>? AND admin_id IS NULL", u.id, now()),
      locked: n("SELECT COUNT(*) AS n FROM auth_attempts WHERE bucket=? AND at>?", "login:" + sha256(normalizeEmail(u.email)), new Date(Date.now() - 15 * 60_000).toISOString()) >= 5,
      twoStep: twoStepOf(u.id).on, passkeys: n("SELECT COUNT(*) AS n FROM passkeys WHERE user_id=?", u.id), // v3.6
      mail: mailEnabled(),
      // Reset & Rise: only whether they asked and whether they have access, never their private records
      recovery: { has: hasRecovery(u), request: requestOf(u.id) },
      lastSeen: u.last_seen || null,
    };
  });

  router.post("/api/admin/users/:id/ai-credit", async (ctx) => {
    const admin = requireAdmin(ctx);
    const u = learner(ctx.params.id);
    if (u.role === "admin") throw new HttpError(400, "AI credit grants are for learner accounts.");
    const b = await readJson(ctx.req, 2_000);
    const amountNgn = Number(b.amountNgn);
    if (!Number.isFinite(amountNgn) || amountNgn < 1 || amountNgn > 1_000_000 || Math.abs(Math.round(amountNgn * 100) - amountNgn * 100) > 1e-6)
      throw new HttpError(400, "Enter an AI credit amount from ₦1 to ₦1,000,000, up to two decimal places.");
    const amountKobo = Math.round(amountNgn * 100);
    creditWallet(u.id, amountKobo, { reference: `admin-credit:${u.id}:${randomUUID()}`, kind: "admin-credit" });
    adminLog(admin, "learner-ai-credit", u.id, `Granted ₦${amountNgn.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} AI credit to ${u.email}`);
    return { wallet: walletPayload(u.id) };
  });

  router.put("/api/admin/users/:id/access", async (ctx) => {
    const admin = requireAdmin(ctx);
    const u = learner(ctx.params.id);
    const b = await readJson(ctx.req);
    const next = saveAccess(u.id, b, [...Object.keys(FEATURES), ...GAME_IDS.map((g) => `game:${g}`)]);
    // The activity log never names who has Reset & Rise access.
    const given = Object.entries(next.features).filter(([k]) => k !== "recovery").map(([k, v]) => `${k}:${v ? "on" : "off"}`).join(", ");
    adminLog(admin, "learner-access", u.id, `${u.email}${next.unlimited ? " · unlimited" : ""}${given ? ` · ${given}` : ""}`.slice(0, 280));
    return { access: next };
  });

  router.post("/api/admin/users/:id/reset-link", async (ctx) => {
    const admin = requireAdmin(ctx);
    const u = learner(ctx.params.id);
    if (u.suspended) throw new HttpError(409, "This account is paused. Let them sign in again first.");
    const link = createResetLink(u.id, originOf(ctx.req), { byAdmin: admin.id });
    let emailed = false;
    if (mailEnabled()) {
      try { await sendMail(resetMail(u, link, { byAdmin: true })); emailed = true; } catch (e) { console.error("[reset-mail]", e.message); }
    }
    adminLog(admin, "reset-link", u.id, `${u.email}${emailed ? " · emailed" : ""}`);
    return { link, emailed, expiresInMinutes: 60 };
  });

  router.post("/api/admin/users/:id/set-password", async (ctx) => {
    const admin = requireAdmin(ctx);
    const u = learner(ctx.params.id);
    const b = await readJson(ctx.req);
    validatePassword(b.password);
    db.run("UPDATE users SET password_hash=? WHERE id=?", await hashPassword(b.password), u.id);
    db.run("DELETE FROM sessions WHERE user_id=? AND admin_id IS NULL", u.id);
    db.run("DELETE FROM auth_attempts WHERE bucket=?", "login:" + sha256(normalizeEmail(u.email)));
    adminLog(admin, "set-password", u.id, u.email);
    return { ok: true };
  });

  router.post("/api/admin/users/:id/signout", (ctx) => {
    const admin = requireAdmin(ctx);
    const u = learner(ctx.params.id);
    if (u.id === admin.id) throw new HttpError(409, "That would sign you out too. Use Sign out on your own account.");
    const r = db.run("DELETE FROM sessions WHERE user_id=?", u.id);
    adminLog(admin, "signout-all", u.id, u.email);
    return { ended: Number(r.changes || 0) };
  });

  router.post("/api/admin/users/:id/unlock", (ctx) => {
    const admin = requireAdmin(ctx);
    const u = learner(ctx.params.id);
    db.run("DELETE FROM auth_attempts WHERE bucket=?", "login:" + sha256(normalizeEmail(u.email)));
    adminLog(admin, "unlock", u.id, u.email);
    return { ok: true };
  });
}
