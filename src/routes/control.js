import { forgetSimchat, settleGroups } from "../simchat.js";
import { forgetChats } from "../chatVault.js";
import { forgetLife } from "../life/store.js";
import { forgetBooks } from "../life/books.js";
import { forgetSurveys } from "../life/survey.js";
import { forgetFaith } from "../faith.js";
import { forgetPro } from "../pro/store.js";
import { forgetSuites } from "../suites.js";
import { config } from "../config.js";
import { db, memberNoOf, now, parse } from "../db.js";
import { createReadStream, statSync } from "node:fs";
import { HttpError, readJson, requestOrigin, saveBody, securityHeaders } from "../http.js";
import * as auth from "../auth.js";
import { ENV_APP_CATALOGUE, getAppsScreen, saveAppsScreen, getEnvApps, saveEnvApps, FEATURES, SIGNUP_MODES, billingOn, companyName, companySlogan, getAnnouncement, getDefaultLook, getHomeLayout, saveHomeLayout, getFeatures, saveAnnouncement, saveDefaultLook, saveBilling, saveFeatures, saveSignupMode, signupMode } from "../control.js";
import { ALLOW_KEYS, PLAN_IDS, featuresOf, getPlans, resetPlans, savePlans } from "../plans.js";
import { unitCosts } from "../cost.js";
import { cancelSubscription, checkConnection, paymentsSummary, paystackMode, paystackReady } from "../paystack.js";
import { broadcast, getNudgeSettings, saveNudgeSettings } from "../nudges.js";
import { getContact, saveContact } from "../settings.js";
import { mailEnabled, sendMail } from "../notify/mailer.js";
import { letter } from "../notify/letter.js";
import { ALERT_KINDS, alertSettings, saveAlertSettings } from "../notify/alerts.js";
import { FILE_MAX_MB, FILE_TYPES, audience, cancelBroadcast, checkFile, cleanFileName, createBroadcast, deliver, filePath, fileType, listBroadcasts, newFilePath, preview } from "../broadcasts.js";
import { upcomingOccasions } from "../occasions.js";
import { forceRefresh, opsState, setAiPaused, setMaintenance, setSignupsPaused, signOutEveryone } from "../ops.js";

/*
 * Administration → App settings: everything an administrator can change without touching the server — whether
 * learners pay, the plans and prices, Paystack, which features are on, who can sign up, the announcement, study
 * nudges and the company shown as "A product of …". Plus full control over accounts: role, plan, pause, a
 * temporary password, and deletion.
 */
/**
 * Deletes an account and everything in it (v1.41: shared by Administration and the learner's own "Delete my account",
 * which the app stores require). Payment and AI records stay for the accounts, without the person.
 */
export async function removeAccount(u, { force = false, deletePack }) {
  // A paid subscription is stopped first, so nobody is charged for an account that no longer exists.
  if (!(await cancelSubscription(u.id)) && !force) throw new HttpError(409, "The Paystack subscription couldn't be cancelled just now. Cancel it in Paystack first, then try again.");
  for (const p of db.all("SELECT id FROM packs WHERE user_id=?", u.id)) await deletePack(p.id);
  let groups = [];
  db.tx(() => {
    groups = forgetSimchat(u.id); // v2.94
    for (const t of ["sessions", "signin_devices", "signin_codes", "signin_prefs", "signin_log", "passkeys", "sources", "jobs", "cards", "quiz_sessions", "attempts", "topic_progress", "xp_events", "tutor_messages", "study_slots", "push_subs", "reminder_log", "past_sets", "solves", "catalogue_adds", "quota_events", "quota_requests", "notifications", "moods", "focus_sessions", "module_entries", "module_views", "growth_plans"])
      db.run(`DELETE FROM ${t} WHERE user_id=?`, u.id);
    db.run("DELETE FROM settings WHERE key=?", `examReflect:${u.id}`); // v1.32
    // v2.42 Simrah Chat's memory, preferences and daily counts go with the account
    for (const t of ["chat_profile", "chat_memory", "chat_prefs", "chat_daily"]) { try { db.run(`DELETE FROM ${t} WHERE user_id=?`, u.id); } catch { /* table not created yet */ } }
    forgetChats(u.id); // v2.95
    forgetFaith(u.id); // v2.92
    forgetPro(u.id); // v2.93
    forgetLife(u.id); forgetBooks(u.id); forgetSurveys(u.id); // v2.96
    forgetSuites(u.id); // v3.0
    // Payment and AI records stay for the accounts, without the person.
    db.run("UPDATE payments SET user_id=NULL, email=NULL WHERE user_id=?", u.id);
    db.run("UPDATE ai_usage SET user_id=NULL WHERE user_id=?", u.id);
    db.run("DELETE FROM users WHERE id=?", u.id);
  });
  settleGroups(groups);
}

export function registerControl(router, { requireAdmin, adminLog, deletePack }) {
  // v1.43 Administration → Home screen: which Home sections show, in what order, for everyone or per learner type.
  router.get("/api/admin/home", (ctx) => { requireAdmin(ctx); return { layout: getHomeLayout() }; });
  router.put("/api/admin/home", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const layout = saveHomeLayout(b.layout || {});
    adminLog(admin, "home-layout", null, `Home screen for ${Object.keys(layout).join(", ")}`);
    return { layout };
  });
  const state = (req) => ({
    billing: billingOn(),
    signup: signupMode(),
    signupModes: SIGNUP_MODES,
    features: getFeatures(),
    featureList: Object.entries(FEATURES).map(([id, f]) => ({ id, ...f })),
    appsScreen: getAppsScreen(), // v2.88
    envApps: getEnvApps(), // v2.22 Business & Research access to every Simrah feature
    envCatalogue: ENV_APP_CATALOGUE(),
    announcement: getAnnouncement(),
    plans: PLAN_IDS.map((id) => ({ ...getPlans()[id], features: featuresOf(getPlans()[id]) })),
    allowKeys: Object.entries(ALLOW_KEYS).map(([id, k]) => ({ id, ...k })),
    unitCosts: unitCosts(), // v1.47 the profit check uses what each use really costs

    nudges: getNudgeSettings(),
    company: companyName(),
    slogan: companySlogan(),
    look: getDefaultLook(),
    contact: getContact(),
    paystack: {
      ready: paystackReady(),
      mode: paystackMode(),
      webhook: `${config.origin || requestOrigin(req)}/paystack/webhook`,
      callback: `${config.origin || requestOrigin(req)}/billing/return`,
      payments: paymentsSummary(),
    },
  });

  router.get("/api/admin/control", (ctx) => {
    requireAdmin(ctx);
    return state(ctx.req);
  });

  router.put("/api/admin/control", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req, 128 * 1024);
    const changed = [];
    try {
      db.tx(() => {
      if (b.billing !== undefined) { saveBilling(!!b.billing); changed.push(`billing=${!!b.billing}`); }
      if (b.signup !== undefined) { saveSignupMode(b.signup); changed.push(`signup=${b.signup}`); }
      if (b.features) { saveFeatures(b.features); changed.push("features: " + Object.entries(b.features).filter(([, v]) => typeof v === "boolean").slice(0, 12).map(([k, v]) => `${k} ${v ? "on" : "off"}`).join(", ")); }
      if (b.appsScreen && typeof b.appsScreen === "object") { saveAppsScreen(b.appsScreen); changed.push("appsScreen"); }
      if (b.envApps && typeof b.envApps === "object") { saveEnvApps(b.envApps); changed.push("envApps"); }
      if (b.announcement) { saveAnnouncement(b.announcement); changed.push("announcement"); }
      if (b.plans) { savePlans(b.plans); changed.push("plans"); }
      if (b.nudges) { saveNudgeSettings(b.nudges); changed.push("nudges"); }
      if (b.look && typeof b.look === "object") { saveDefaultLook(b.look); changed.push("look"); }
      if (typeof b.company === "string") {
        const name = b.company.trim().slice(0, 80);
        if (!name) throw new Error("Enter the company name.");
        saveContact({ ...getContact(), company: name, ...(typeof b.slogan === "string" ? { slogan: b.slogan } : {}) });
        changed.push("company");
      }
      });
    } catch (e) {
      throw new HttpError(400, e.message);
    }
    adminLog(admin, "app-settings", null, changed.join(" "));
    return state(ctx.req);
  });

  /* ---------- occasions and announcements ---------- */

  const occasionsState = (includeAdmins = false) => ({
    ...listBroadcasts(),
    suggestions: upcomingOccasions(new Date(), 12),
    audience: audience(includeAdmins),
    emailReady: mailEnabled(),
    nowAt: now(),
  });
  router.get("/api/admin/occasions", (ctx) => {
    requireAdmin(ctx);
    return occasionsState(ctx.url.searchParams.get("admins") === "1");
  });
  router.post("/api/admin/occasions", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    let row;
    try { row = createBroadcast(b, admin); } catch (e) { throw new HttpError(400, e.message); }
    const immediate = Date.parse(row.send_at) <= Date.now() + 1000;
    adminLog(admin, immediate ? "broadcast" : "broadcast-schedule", row.id, `${row.title.slice(0, 80)}${immediate ? "" : " · " + row.send_at}${row.email ? " · email" : ""}`);
    if (immediate) deliver(row.id).catch((e) => console.error("[broadcast]", e)); // in the background: a long list should not hold the page
    return occasionsState(!!b.includeAdmins);
  });
  // v1.12: the learners an administrator can choose from when messaging some of them.
  router.get("/api/admin/occasions/learners", (ctx) => {
    requireAdmin(ctx);
    return {
      learners: db.all("SELECT id, name, email, role, plan, profile, last_seen, created_at FROM users WHERE COALESCE(suspended,0)=0 ORDER BY name COLLATE NOCASE")
        .map(({ profile, ...u }) => { const p = parse(profile, {}) || {}; return { id: u.id, name: u.name, email: u.email, admin: u.role === "admin", plan: u.plan || "free", type: p.role === "student" ? "university" : p.role || "", lastSeen: u.last_seen || null, joined: u.created_at }; }),
      emailReady: mailEnabled(),
    };
  });
  router.post("/api/admin/occasions/preview", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    if (!String(b.title || "").trim()) throw new HttpError(400, "Write a title first.");
    try { return await preview({ title: String(b.title).slice(0, 120), body: String(b.body || "").slice(0, 500), url: /^\/[^/]/.test(b.url || "") ? b.url : "/", email: !!b.email, file: b.file || null, files: Array.isArray(b.files) ? b.files : [] }, admin); } catch (e) { throw new HttpError(400, e.message); }
  });
  // v1.16: a PDF (a flyer) to send with a message; v1.21: or a picture. The raw file is the request body; ?name= is its name.
  router.put("/api/admin/occasions/file", async (ctx) => {
    const admin = requireAdmin(ctx);
    const { id, path } = newFilePath();
    const size = await saveBody(ctx.req, path, FILE_MAX_MB * 1048576);
    let ext;
    try { ext = await checkFile(path); } catch (e) { throw new HttpError(400, e.message); }
    const name = cleanFileName(ctx.url.searchParams.get("name"), ext);
    adminLog(admin, "broadcast-file", id, `${name} · ${Math.round(size / 1024)} KB`);
    return { id, name, size, type: FILE_TYPES[ext] };
  });
  // The file itself, for the link in the email and the app. Anyone with the link can open it, like an attachment.
  router.get("/api/files/:id/:name", (ctx) => {
    const path = filePath(ctx.params.id);
    let size = 0;
    try { size = path ? statSync(path).size : 0; } catch { /* gone */ }
    if (!size) throw new HttpError(404, "This file is no longer available.");
    const type = fileType(path);
    ctx.res.writeHead(200, {
      ...securityHeaders(ctx.req), "Content-Type": type, "Content-Length": size,
      "Content-Disposition": `inline; filename="${cleanFileName(ctx.params.name, path.split(".").pop()).replace(/[^\x20-\x7e]/g, "_")}"`,
      "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff",
    });
    if (ctx.req.method === "HEAD") return ctx.res.end();
    createReadStream(path).pipe(ctx.res);
  });
  router.post("/api/admin/occasions/:id/cancel", (ctx) => {
    const admin = requireAdmin(ctx);
    try { cancelBroadcast(ctx.params.id); } catch (e) { throw new HttpError(409, e.message); }
    adminLog(admin, "broadcast-cancel", ctx.params.id, "");
    return occasionsState();
  });

  /* ---------- command centre ---------- */

  router.get("/api/admin/ops", (ctx) => {
    requireAdmin(ctx);
    return opsState();
  });

  router.put("/api/admin/ops/controls", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const did = [];
    if (b.maintenance && typeof b.maintenance === "object") {
      const m = setMaintenance({ on: !!b.maintenance.on, message: b.maintenance.message });
      did.push(["maintenance", m.on ? "on" : "off"]);
    }
    if (b.aiPaused !== undefined) { setAiPaused(!!b.aiPaused); did.push(["ai-pause", b.aiPaused ? "paused" : "resumed"]); }
    if (b.signupsPaused !== undefined) { setSignupsPaused(!!b.signupsPaused); did.push(["signups-pause", b.signupsPaused ? "paused" : "resumed"]); }
    for (const [action, detail] of did) adminLog(admin, action, null, detail);
    return opsState();
  });

  router.post("/api/admin/ops/signout-all", async (ctx) => {
    const admin = requireAdmin(ctx);
    const n = signOutEveryone(admin.id);
    adminLog(admin, "signout-all", null, `${n} sessions ended`);
    return { ended: n };
  });

  router.post("/api/admin/ops/test-email", async (ctx) => {
    const admin = requireAdmin(ctx);
    if (!mailEnabled()) throw new HttpError(400, "Email isn't set up yet. Add SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and MAIL_FROM in Setup Node.js App, then restart the app.");
    try {
      const first = String(admin.name || "").split(" ")[0] || "there";
      await sendMail({ to: admin.email, subject: `${config.appName}: test email`, text: `Hi ${first}, this is a test from ${config.assistantName}. If you can read it, email reminders and alerts are working.`, html: letter({ title: "Email is working", lines: [`Hi ${first}, this is a test from ${config.assistantName}.`, "If you can read this, study reminders, allowance decisions and alerts will reach people by email, looking just like this."], link: config.origin || "", label: `Open ${config.appName}` }) });
    } catch (e) {
      throw new HttpError(400, `The mail server said: ${String(e.message).slice(0, 220)}`);
    }
    adminLog(admin, "test-email", null, admin.email);
    return { sentTo: admin.email };
  });

  router.get("/api/admin/ops/alerts", async (ctx) => {
    requireAdmin(ctx);
    return { kinds: ALERT_KINDS, on: alertSettings(), email: mailEnabled() };
  });
  router.put("/api/admin/ops/alerts", async (ctx) => {
    const admin = requireAdmin(ctx);
    const on = saveAlertSettings(await readJson(ctx.req));
    adminLog(admin, "alerts", null, Object.entries(on).filter(([, v]) => !v).map(([k]) => k).join(" ") || "all on");
    return { kinds: ALERT_KINDS, on, email: mailEnabled() };
  });

  router.post("/api/admin/ops/refresh", async (ctx) => {
    const admin = requireAdmin(ctx);
    const at = forceRefresh();
    adminLog(admin, "force-refresh", null, "");
    return { at };
  });

  router.post("/api/admin/plans/reset", (ctx) => {
    const admin = requireAdmin(ctx);
    resetPlans();
    adminLog(admin, "plans-reset", null, "");
    return state(ctx.req);
  });

  router.post("/api/admin/paystack/check", async (ctx) => {
    requireAdmin(ctx);
    return checkConnection();
  });

  router.post("/api/admin/broadcast", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    try {
      const r = await broadcast({ title: b.title, body: b.body, url: b.url }, { includeAdmins: !!b.includeAdmins });
      adminLog(admin, "broadcast", null, `${r.sent}: ${String(b.title).slice(0, 80)}`);
      return r;
    } catch (e) {
      throw new HttpError(400, e.message);
    }
  });

  /* ---------- accounts ---------- */

  const target = (id) => {
    // v2.31 Business and Research accounts are addressed by their email address too.
    const u = db.get("SELECT id, name, email, role, suspended, profile FROM users WHERE id=? OR email=? OR member_no=?", id, String(id || "").toLowerCase(), /^sim-?\d+$/i.test(id) ? memberNoOf(id) : -1);
    if (!u) throw new HttpError(404, "No such account.");
    return u;
  };
  const otherAdmins = (id) => db.get("SELECT COUNT(*) AS n FROM users WHERE role='admin' AND id<>? AND COALESCE(suspended,0)=0", id).n;

  router.patch("/api/admin/users/:id", async (ctx) => {
    const admin = requireAdmin(ctx);
    const u = target(ctx.params.id);
    const b = await readJson(ctx.req);
    // v2.31 two more roles: Business (the business environment) and Researcher (the research environment). They are
    // learner accounts whose profile category is set; the person finishes their own profile on next sign-in.
    if (b.role === "business" || b.role === "researcher") {
      if (u.role === "admin" && !otherAdmins(u.id)) throw new HttpError(409, "Keep at least one administrator.");
      const prof = (() => { try { return JSON.parse(u.profile || "{}") || {}; } catch { return {}; } })();
      db.run("UPDATE users SET role='learner', profile=? WHERE id=?", JSON.stringify({ ...prof, role: b.role === "business" ? "self-employed" : "researcher", onboarded: true }), u.id);
      adminLog(admin, "role", u.id, `${u.email} → ${b.role}`);
    } else if (b.role !== undefined) {
      if (!["learner", "admin"].includes(b.role)) throw new HttpError(400, "Choose a role.");
      if (u.role === "admin" && b.role !== "admin" && !otherAdmins(u.id)) throw new HttpError(409, "Keep at least one administrator.");
      db.run("UPDATE users SET role=? WHERE id=?", b.role, u.id);
      // Back to a plain learner from Business or Research: they choose their learner category again on next sign-in.
      if (b.role === "learner") { const prof = (() => { try { return JSON.parse(u.profile || "{}") || {}; } catch { return {}; } })(); if (["self-employed", "researcher"].includes(prof.role)) { delete prof.role; prof.onboarded = false; db.run("UPDATE users SET profile=? WHERE id=?", JSON.stringify(prof), u.id); } }
      adminLog(admin, "role", u.id, `${u.email} → ${b.role}`);
    }
    if (b.suspended !== undefined) {
      if (u.id === admin.id) throw new HttpError(409, "You can't pause your own account.");
      db.run("UPDATE users SET suspended=? WHERE id=?", b.suspended ? 1 : 0, u.id);
      if (b.suspended) db.run("DELETE FROM sessions WHERE user_id=?", u.id);
      adminLog(admin, b.suspended ? "pause" : "unpause", u.id, u.email);
    }
    // v1.16: fix an email address typed wrongly at sign-up. They sign in with the new one; the password stays.
    if (b.email !== undefined) {
      const email = auth.normalizeEmail(b.email);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) throw new HttpError(400, "Enter a valid email address.");
      if (email !== u.email) {
        if (db.get("SELECT 1 FROM users WHERE email=? AND id<>?", email, u.id)) throw new HttpError(409, "Another account already uses that email address.");
        db.run("UPDATE users SET email=? WHERE id=?", email, u.id);
        adminLog(admin, "email", u.id, `${u.email} → ${email}`);
        if (mailEnabled() && b.tell !== false) sendMail({
          to: email, subject: `Your ${config.appName} email address was updated`,
          text: `Hello ${String(u.name).split(/\s+/)[0]},\n\nAn administrator corrected the email address on your ${config.appName} account to ${email}. From now on, sign in with this address and your usual password.${config.origin ? `\n\n${config.origin}/login` : ""}\n\nIf you didn't ask for this, reply to this email.`,
        }).catch((e) => console.error("[email-change]", e.message));
      }
    }
    if (b.name !== undefined) {
      const name = String(b.name).trim();
      if (name.length < 2 || name.length > 80) throw new HttpError(400, "Enter a name.");
      db.run("UPDATE users SET name=? WHERE id=?", name, u.id);
    }
    return db.get("SELECT id, name, email, role, suspended FROM users WHERE id=?", u.id);
  });

  router.post("/api/admin/users/:id/password", async (ctx) => {
    const admin = requireAdmin(ctx);
    const u = target(ctx.params.id);
    const temp = await auth.temporaryPassword(u.id);
    adminLog(admin, "temp-password", u.id, u.email);
    return { password: temp };
  });

  router.delete("/api/admin/users/:id", async (ctx) => {
    const admin = requireAdmin(ctx);
    const u = target(ctx.params.id);
    if (u.id === admin.id) throw new HttpError(409, "You can't delete your own account here.");
    if (u.role === "admin" && !otherAdmins(u.id)) throw new HttpError(409, "Keep at least one administrator.");
    const b = await readJson(ctx.req).catch(() => ({}));
    if (String(b.confirm || "").trim().toLowerCase() !== u.email.toLowerCase()) throw new HttpError(400, "Type the account's email address to confirm.");
    await removeAccount(u, { force: !!b.force, deletePack });
    adminLog(admin, "delete-account", u.id, u.email);
    return { ok: true, at: now() };
  });
}
