import { aiPaused, diagnoseAi } from "./engine/ai.js";
import { randomUUID } from "node:crypto";
import { mkdirSync, openSync, readFileSync, readSync, closeSync } from "node:fs";
import { readFile, rm } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { resolve } from "node:path";
import { aiEnabled, config, webSearchEnabled } from "./config.js";
import { db, json, memberId, now, parse } from "./db.js";
import { HttpError, Router, clientIp, readJson, saveBody, securityHeaders } from "./http.js";
import { sendPlanMail } from "./planmail.js";
import * as auth from "./auth.js";
import { detectKind } from "./extract/index.js";
import { activeBuild, cancelBuilds, enqueueBuild, enqueueInclude, enqueuePast, enqueueRebuild, enqueueUpgrade, queueUpgrades, studentBrief } from "./pipeline.js";
import { EXPLAIN_STYLES, WRITTEN, evaluateTeachBack, explainDifferently, markWritten, pickQuestions, tutorAnswer } from "./engine/teach.js";
import { SOLVE_MODES, solveFollowUp } from "./engine/solve.js";
import { runSolve } from "./solving.js";
import { PROFILE_OPTIONS, RELIGIONS, cleanPhone, cleanProfile, isWorking, learnerType, profileBrief, readProfile, seesIslamic } from "./engine/profile.js";
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, statSync } from "node:fs";
import { pipeline as streamPipeline } from "node:stream/promises";
import { createGzip } from "node:zlib";
import { answersMatch } from "./engine/text.js";
import { assistantAnswer, helpTopics } from "./engine/assistant.js";
import { listGaps, resolveGap } from "./engine/gaps.js";
import { ACTIVITIES, DAY_NAMES, SESSION_LENGTHS, TIMES_OF_DAY, activityLink, cleanSlots, nextSlot, slotLabel, suggestTimetable, validZone, zoneOf } from "./timetable.js";
import { examKind } from "./books.js";
import { DEFAULT_NOTIFY, deliver, readNotify, runReminders } from "./reminders.js";
import { runNudges } from "./nudges.js";
import { freshNudge, unreadCount } from "./inbox.js";
import { mailEnabled, sendMail } from "./notify/mailer.js";
import { vapidKeys } from "./notify/webpush.js";
import { createHash as _hash, randomBytes } from "node:crypto";
import { CATALOGUE_MODES, SHARE_CARDS, getAiBudget, getAiGroundingRate, getAllowances, getCatalogueMode, getContact, getFaq, getFlag, getKnowledge, saveKnowledge, getShareCard, getUsdNgn, saveAiBudget, saveAiGroundingRate, saveUsdNgn, saveUsdNgnAuto, saveAllowances, saveCatalogueMode, saveContact, saveFaq, saveShareCard, setFlag, getSetting } from "./settings.js";
import * as quota from "./quota.js";
import { organizationForUser, organizationAiAllowed } from "./organizationAccess.js";
import { maintenance, refreshAt } from "./ops.js";
import { letter as emailLetter } from "./notify/letter.js";
import { notifyAdmin, whoFacts } from "./notify/alerts.js";
import { welcomeIfReady } from "./welcome.js";
import { assertPhoneFree, phoneTaken, claimPhone, registerContacts } from "./phones.js";
import { budgetStatus, canCap, markPaid, overBudget, paidSince, resetBudgetCache, spendByUser, undoPaid } from "./cost.js";
import { NEVER_DEFAULT, clearCache, saveCacheSettings, saveSavings } from "./aiCache.js";
import { AUDIENCES, CATEGORIES, addToLibrary, editEntry, lookalikes, matchUpload, publicEntry, refreshEntry, removeEntry, reviewEntry, sampleLesson, searchCatalogue, shareBlocker, shareCourse, suggestDetails } from "./catalogue.js";
const sha256hex = (t) => _hash("sha256").update(t).digest("hex");
import { lessonTick } from "./passes.js";
import { registerPasses } from "./routes/passes.js";
import { PLAN_IDS, aiLessonsLeft, assertCanAsk, assertCanUploadMedia, assertSchoolAllowance, getPlans, lessonsTimed, planOf, publicPlans } from "./plans.js";
import { existingCourse, syllabusFromKey } from "./school.js";
import { getAppsScreen, billingOn, featureOn, getAnnouncement, getDefaultLook, getFeatures, getHomeLayout, featuresFor, signupMode, companyName, envAppsFor, planLocksOf } from "./control.js";
import { GRADES, MASTERY, XP, addDays, awardXp, dueCards, dueCount, levelFor, localDay, schedule, streak, todayStart, topicMastery } from "./study.js";
import { lookupPast } from "./answerbank.js";

export const router = new Router();
const VERSION = JSON.parse(readFileSync(resolve(config.root, "package.json"), "utf8")).version;
const uploadsDir = () => resolve(config.dataDir, "uploads");

/* ---------- helpers ---------- */

function requireUser(ctx) {
  if (!ctx.user) throw new HttpError(401, "Please sign in.");
  return ctx.user;
}
function requireAdmin(ctx) {
  const u = requireUser(ctx);
  if (u.role !== "admin") throw new HttpError(403, "Administrator access required.");
  return u;
}
/**
 * Stops new AI work once the unpaid spending cap is reached, with a message that says why. The cap remains in force
 * across calendar months until an administrator records payment. Administrators are told once per payment period.
 */
export function assertBudget() {
  if (!overBudget({ fresh: true })) return;
  const cycle = paidSince() || "first-recorded-use";
  if (getFlag("budgetAlert") !== cycle) {
    setFlag("budgetAlert", cycle);
    const s = budgetStatus();
    console.warn(`[budget] AI spending cap reached: about ₦${Math.round(s.ngn).toLocaleString("en-NG")} of ₦${s.budget.toLocaleString("en-NG")} since the last provider payment.`);
    if (mailEnabled())
      for (const a of db.all("SELECT email FROM users WHERE role='admin'"))
        sendMail({ to: a.email, subject: `${config.appName}: AI spending cap reached`, text: `About ₦${Math.round(s.ngn).toLocaleString("en-NG")} of the ₦${s.budget.toLocaleString("en-NG")} AI spending cap has been used since the last provider payment, so new course builds, Quick Solve and AI answers are paused for everyone (administrators included).\n\nTo carry on, raise the cap or mark the provider invoice as paid in Administration → AI spending.\n${config.origin}/admin`, html: emailLetter({ title: "AI spending cap reached", lines: [`About ₦${Math.round(s.ngn).toLocaleString("en-NG")} of the ₦${s.budget.toLocaleString("en-NG")} AI spending cap has been used since the last provider payment.`, "New course builds, Quick Solve and AI answers are paused for everyone.", "To carry on, raise the cap or mark the provider invoice as paid in Administration → AI spending."], link: config.origin ? `${config.origin}/admin` : "", label: "Open Administration" }) }).catch(() => {});
  }
  throw new HttpError(402, "The AI spending cap has been reached, so new lessons and answers are paused. The administrator has been told.", { budget: true });
}
function ownPack(user, id) {
  const pack = db.get("SELECT * FROM packs WHERE id=? AND user_id=?", id, user.id);
  if (!pack) throw new HttpError(404, "Study pack not found.");
  return pack;
}
function ownTopic(user, id) {
  const t = db.get("SELECT t.* FROM topics t JOIN packs p ON p.id=t.pack_id WHERE t.id=? AND p.user_id=?", id, user.id);
  if (!t) throw new HttpError(404, "Topic not found.");
  return t;
}
const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

const isWritten = (q) => WRITTEN.includes(q.type);
const PASS = 0.5; // a written answer counts as "right" for mastery when it earns at least half the marks

function publicQuestion(q) {
  const opts = parse(q.options);
  const meta = parse(q.meta, null) || {};
  return {
    id: q.id, topicId: q.topic_id, type: q.type, prompt: q.prompt, difficulty: q.difficulty,
    options: isWritten(q) ? null : opts,
    ...(isWritten(q) ? { marks: opts?.marks || 1 } : {}),
    ...(q.origin && q.origin !== "lesson" ? { origin: q.origin, year: meta.year || null, basis: meta.basis || "" } : {}),
  };
}
/** Marks an answer. Tap and fill-in answers are right or wrong; written answers earn a share of the marks. */
async function gradeAnswer(q, answer, user, { useAi = aiEnabled() && organizationAiAllowed(user) } = {}) {
  if (isWritten(q)) {
    const r = await markWritten({ question: q.prompt, rubric: parse(q.options, {}) || {}, modelAnswer: q.answer, answer: String(answer ?? "").slice(0, 6000), useAi, userId: user.id, student: useAi ? studentBrief(user.id) : "" });
    const score = r.awarded / r.marks;
    return { correct: score >= PASS, score, awarded: r.awarded, marks: r.marks, got: r.got, missed: r.missed, feedback: r.feedback, aiMarked: r.ai };
  }
  const correct = q.type === "fill" ? answersMatch(String(answer ?? "").slice(0, 200), q.answer) : String(answer) === String(q.answer);
  return { correct, score: correct ? 1 : 0 };
}
function reveal(q) {
  const options = parse(q.options);
  if (isWritten(q)) return { correctAnswer: null, correctText: q.answer, points: options?.points || [], explanation: q.explanation, source: q.source_quote };
  return {
    correctAnswer: q.answer,
    correctText: q.type === "fill" ? q.answer.split("|")[0] : options?.[Number(q.answer)],
    explanation: q.explanation,
    source: q.source_quote,
  };
}
const recordAttempt = (user, q, g, mode, sessionId = null, at = now()) =>
  db.run("INSERT INTO attempts (user_id, question_id, topic_id, pack_id, correct, score, mode, session_id, created_at) VALUES (?,?,?,?,?,?,?,?,?)", user.id, q.id, q.topic_id, q.pack_id, g.correct ? 1 : 0, g.score ?? (g.correct ? 1 : 0), mode, sessionId, at);
/** XP for an answer: the usual amount when right; written answers earn in proportion to the marks. */
const answerXp = (q, g, base) => (isWritten(q) ? Math.round((base + (parse(q.options)?.marks || 3)) * (g.score || 0)) : g.correct ? base : 0);
function touchTopic(user, topic) {
  db.run(
    `INSERT INTO topic_progress (user_id, topic_id, pack_id, last_seen_at) VALUES (?,?,?,?)
     ON CONFLICT(user_id, topic_id) DO UPDATE SET last_seen_at=excluded.last_seen_at`,
    user.id, topic.id, topic.pack_id, now(),
  );
}

/* ---------- config & auth ---------- */

// v1.12.3: open apps ask this every minute, so an update (or an administrator's "make everyone reload") reaches them.
router.get("/api/version", (ctx) => {
  ctx.res.setHeader("Cache-Control", "no-store");
  return { version: VERSION, refreshAt: refreshAt() };
});
/**
 * v2.45.3 "Update everyone now", in seconds: an open app on screen asks here and the answer waits (up to 25 s) until
 * an administrator forces an update or a new version starts, then it comes back at once. The database is read every
 * 1.5 s, so it works however many server processes the host runs.
 */
router.get("/api/version/wait", async (ctx) => {
  ctx.res.setHeader("Cache-Control", "no-store");
  const q = ctx.url.searchParams, since = String(q.get("since") || ""), have = String(q.get("v") || "");
  let gone = false;
  ctx.req.once("close", () => { gone = true; });
  const until = Date.now() + 25_000;
  while (!gone && Date.now() < until) {
    const at = refreshAt();
    if ((at && at > since) || (have && have !== VERSION)) break;
    await new Promise((ok) => setTimeout(ok, 1500));
  }
  return { version: VERSION, refreshAt: refreshAt() };
});

router.get("/api/config", (ctx) => ({
  version: VERSION,
  portrait: portraitSetting(), // v2.39 Simrah's portrait design
  appName: getCustom().on && getCustom().brand.name ? getCustom().brand.name : config.appName,
  origin: config.origin || "", // v2.22 share links use the public address
  assistantName: config.assistantName,
  slogan: getContact().slogan, // v3.0 shown under the Haidar IT Solutions logo
  billing: billingOn(),
  appLinks: Object.fromEntries(Object.entries({ ...config.appLinks, ...Object.fromEntries(Object.entries(appsForPage().links).filter(([, v]) => v)) }).filter(([, v]) => /^https?:\/\//.test(v))),
  apps: appsForPage(), // v1.41 whether the Android and iPhone apps may sell plans, and their store links
  support: (({ whatsapp, email, phone, website }) => ({ whatsapp, email, phone, website }))(getContact()),
  ai: aiEnabled() ? { enabled: true, provider: config.ai.provider, audio: config.aiAudio(), web: webSearchEnabled(), trains: config.aiTrainsOnData() } : { enabled: false },
  solveModes: Object.keys(SOLVE_MODES),
  catalogue: getCatalogueMode() === "off" ? { on: false, count: 0 } : { on: true, count: db.get("SELECT COUNT(*) AS n FROM catalogue WHERE status='listed'").n },
  openSignup: signupMode() === "open",
  signup: signupMode(),
  maintenance: (({ on, message }) => ({ on, message }))(maintenance()),
  refreshAt: refreshAt(),
  company: companyName(),
  look: getDefaultLook(),
  homeLayout: getHomeLayout(), // v1.43 what learners see on Home (Administration → Home screen)
  appsScreen: getAppsScreen(), // v2.88 hidden and featured apps
  services: { messages: messagesSettings().on !== false, wallet: walletSettings().on !== false }, // v2.88 Gist and the wallet can be switched off by an administrator
  features: featuresFor(ctx.user), // v1.28: with who each feature is for (Developer → Who sees what)
  planLocks: planLocksOf(ctx.user), // v3.0 switched off because their plan leaves it out
  envApps: ctx.user ? envAppsFor(ctx.user) : null, // v2.22 what a Business or Research user can open from "All Simrah features"
  // v1.65.2 parts an administrator gave this learner: shown even when they are meant for another kind of learner
  given: ctx.user ? Object.entries(readAccess(ctx.user).features).filter(([, v]) => v === true).map(([k]) => k) : [],
  reciter: getDeenAdmin().reciter, // v1.30: the Qur'an reciter the administrator chose
  extraReciters: getDeenAdmin().extraReciters || [], // v2.65 reciters the school added (male and female voices)
  voice: { natural: serverVoiceOn(), hear: hearOn() }, // v1.22: lines are spoken by the speech service the administrator chose; v1.56 Hausa is heard on the server
  simcut: simcutState(ctx.user), // v3.5 which of Simcut's optional AI helps this person has
  greeting: getCharacter().greeting, // v1.21: Simrah's chat greeting, set in Administration → Simrah
  maxUploadMb: config.maxUploadMb,
  maxAudioMb: config.maxAudioMb,
  profileOptions: { ...PROFILE_OPTIONS, religions: RELIGIONS },
  explainStyles: EXPLAIN_STYLES,
  signin: signinOffers(), // v3.6 what the sign-in page may offer besides the password
  user: auth.publicUser(ctx.user),
  modules: modulesFor(ctx.user), // v1.34 pages an administrator built (Administration → Modules)
  custom: customForClient(), // v1.34 the administrator's stylesheet and word changes (Administration → Customise)
}));

router.post("/api/auth/login", async (ctx) => {
  const body = await readJson(ctx.req);
  return auth.login(ctx.req, ctx.res, body, clientIp(ctx.req));
});
router.post("/api/auth/organization-login", async (ctx) => {
  const body = await readJson(ctx.req);
  return { ok: true, ...(await auth.loginOrganization(ctx.req, ctx.res, body, clientIp(ctx.req))) };
});
router.post("/api/auth/signup", async (ctx) => {
  const body = await readJson(ctx.req);
  await auth.signup(ctx.req, ctx.res, body, clientIp(ctx.req));
  return { ok: true };
});
router.post("/api/auth/logout", (ctx) => {
  auth.logout(ctx.req, ctx.res);
  return { ok: true };
});

router.get("/api/me", (ctx) => auth.publicUser(requireUser(ctx)));
router.patch("/api/me", async (ctx) => {
  const user = requireUser(ctx);
  const b = await readJson(ctx.req);
  // v2.93.3 everything is saved together or not at all: a refused phone number no longer leaves the name half-changed.
  let savedProfile = false;
  db.tx(() => {
    if (b.name !== undefined) {
      const name = str(b.name, 80);
      if (name.length < 2) throw new HttpError(400, "Enter your name.");
      db.run("UPDATE users SET name=? WHERE id=?", name, user.id);
    }
    if (b.dailyGoal !== undefined) {
      if (![30, 60, 100, 150].includes(b.dailyGoal)) throw new HttpError(400, "Choose a daily goal.");
      db.run("UPDATE users SET daily_goal=? WHERE id=?", b.dailyGoal, user.id);
    }
    if (b.examDate !== undefined) {
      if (b.examDate !== null && !isDay(b.examDate)) throw new HttpError(400, "Choose a valid exam date.");
      db.run("UPDATE users SET exam_date=? WHERE id=?", b.examDate, user.id);
    }
    if (b.profile !== undefined && b.profile && typeof b.profile === "object") {
      if (typeof b.profile.phone === "string" && b.profile.phone.trim() && !cleanPhone(b.profile.phone)) throw new HttpError(400, "Enter a phone number like 0803 123 4567, or with the country code: +234 803 123 4567.");
      // v1.43: a learner's phone number is required, so it can be changed but not cleared.
      if ("phone" in b.profile && !String(b.profile.phone ?? "").trim() && user.role !== "admin" && readProfile(user).phone) throw new HttpError(400, "Your phone number is needed. Type a new one to change it.");
      if ("role" in b.profile && !organizationForUser(user)) assertMayChange(user, b.profile.role); // v2.87
      const merged = cleanProfile(b.profile, readProfile(user));
      const organizationProgram = organizationForUser(user);
      if (organizationProgram) {
        merged.role = organizationProgram.isIjmb || organizationProgram.modules.includes("school") ? "secondary"
          : organizationProgram.modules.includes("university") ? "university"
            : organizationProgram.modules.some((m) => ["career", "promotion"].includes(m)) ? "professional" : "secondary";
        merged.institution = "";
        merged.institutionId = "";
        if (organizationProgram.isIjmb) {
          merged.schoolClass = "IJMB A-Level (after SS 3)";
          merged.stream = null;
          merged.exams = [...new Set([...(Array.isArray(merged.exams) ? merged.exams : []), "IJMB"])];
        }
      }
      // v2.89 one phone number, one account: a number someone else already uses is refused, and the account's number is kept in step.
      // v2.93.3 only a changed number is checked: accounts from before 2.89 may share one, and must still be able to edit the rest.
      const phoneChanged = "phone" in b.profile && (merged.phone || "") !== cleanPhone(readProfile(user).phone || "");
      if (phoneChanged && merged.phone) assertPhoneFree(merged.phone, user.id);
      db.run("UPDATE users SET profile=? WHERE id=?", json(merged), user.id);
      if (phoneChanged) claimPhone(user.id, merged.phone || "");
      else if (merged.phone && !phoneTaken(merged.phone, user.id)) claimPhone(user.id, merged.phone); // its earlier owner has let it go
      savedProfile = true;
    }
  });
  if (savedProfile) welcomeIfReady(user.id);
  // v2.22 a real profile change (not the colours a phone saves as you browse) reaches the administrators,
  // at most every six hours per person, after the answer is sent.
  const changedKeys = [...(b.name !== undefined ? ["name"] : []), ...(b.examDate !== undefined ? ["exam date"] : []), ...Object.keys(b.profile && typeof b.profile === "object" ? b.profile : {}).filter((k) => !["look", "onboarded", "seen", "tips"].includes(k))];
  if (changedKeys.length && user.role !== "admin" && !user.acting_admin) {
    const fresh = db.get("SELECT id, name, email, role, profile, plan FROM users WHERE id=?", user.id);
    notifyAdmin("profile", { title: `${fresh?.name || "A user"} updated their profile`, lines: [`Changed: ${changedKeys.slice(0, 12).join(", ")}.`], facts: whoFacts(fresh), href: `/admin/learners`, key: `profile:${user.id}`, every: 6 * 3_600_000 });
  }
  return auth.publicUser(db.get("SELECT * FROM users WHERE id=?", user.id));
});
router.get("/api/me/avatar", (ctx) => {
  const user = requireUser(ctx);
  const row = db.get("SELECT avatar FROM users WHERE id=?", user.id);
  if (!row?.avatar) throw new HttpError(404, "No picture.");
  const buf = Buffer.from(row.avatar, "base64");
  ctx.res.writeHead(200, { "Content-Type": "image/jpeg", "Content-Length": buf.length, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" });
  ctx.res.end(buf);
});
router.post("/api/me/avatar", async (ctx) => {
  const user = requireUser(ctx);
  const b = await readJson(ctx.req, 400 * 1024);
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(b.image || ""));
  if (!m) throw new HttpError(400, "Please choose a photo.");
  const buf = Buffer.from(m[1], "base64");
  if (buf.length < 200 || buf.length > 250 * 1024 || buf[0] !== 0xff || buf[1] !== 0xd8) throw new HttpError(400, "That photo couldn't be used. Try another.");
  db.run("UPDATE users SET avatar=?, avatar_at=? WHERE id=?", m[1], now(), user.id);
  return auth.publicUser(db.get("SELECT * FROM users WHERE id=?", user.id));
});
router.delete("/api/me/avatar", (ctx) => {
  const user = requireUser(ctx);
  db.run("UPDATE users SET avatar=NULL, avatar_at=NULL WHERE id=?", user.id);
  return auth.publicUser(db.get("SELECT * FROM users WHERE id=?", user.id));
});
router.post("/api/me/password", async (ctx) => {
  const user = requireUser(ctx);
  return { ok: true, ended: await auth.changePassword(user, await readJson(ctx.req), ctx.req) };
});

/* ---------- packs & uploads ---------- */

function packSummary(user, p) {
  // v2.44 the lesson titles too (one query), for the Library's "Next lesson" and "Continue" button.
  const rows = db.all("SELECT id, title FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord", p.id);
  const topics = rows.map((t) => t.id);
  const m = topicMastery(user.id, topics);
  const scores = [...m.values()];
  const nextRow = rows.find((t) => m.get(t.id)?.level !== "mastered");
  return {
    next: nextRow ? { id: nextRow.id, title: nextRow.title } : null,
    started: scores.some((s) => s.level !== "new"),
    learned: scores.filter((s) => s.learned || s.level === "mastered").length,
    id: p.id, title: p.title, status: p.status, error: p.error, engine: p.engine, color: p.color, examDate: p.exam_date,
    words: p.word_count, topicCount: topics.length,
    mastered: scores.filter((s) => s.level === "mastered").length,
    progress: topics.length ? Math.round(scores.reduce((n, s) => n + s.score, 0) / topics.length) : 0,
    due: dueCount(user.id, p.id),
    updatedAt: p.updated_at,
    fromCatalogue: !!p.catalogue_id,
    kind: p.kind || null,
  };
}

function packCatalogue(user, p) {
  const mode = getCatalogueMode();
  if (mode === "off") return { on: false, from: p.catalogue_id || null, private: !!p.private };
  const e = p.catalogue_id ? null : db.get("SELECT id, status, note, adds FROM catalogue WHERE pack_id=? ORDER BY created_at DESC LIMIT 1", p.id);
  return { on: true, from: p.catalogue_id || null, private: !!p.private, canOffer: !p.catalogue_id && (user.role === "admin" || mode !== "admin"), entry: e ? { id: e.id, status: e.status, note: e.note, adds: e.adds } : null };
}

// v2.44 the Library's learning strip: the day streak and what is due today (no AI, two small queries).
router.get("/api/library/stats", (ctx) => {
  const user = requireUser(ctx);
  return { streak: streak(user.id).current || 0, due: dueCount(user.id) };
});

router.get("/api/packs", (ctx) => {
  const user = requireUser(ctx);
  const organizationProgram = organizationForUser(user);
  return db.all("SELECT * FROM packs WHERE user_id=? ORDER BY updated_at DESC", user.id)
    .filter((p) => !organizationProgram || organizationProgram.hasExtraCredit || organizationProgram.courseIds.includes(p.catalogue_id))
    .map((p) => packSummary(user, p));
});

router.post("/api/packs", async (ctx) => {
  const user = requireUser(ctx);
  const b = await readJson(ctx.req);
  const title = str(b.title, 100) || "My course";
  if (db.get("SELECT COUNT(*) AS n FROM packs WHERE user_id=?", user.id).n >= 50) throw new HttpError(400, "You have reached the limit of 50 study packs.");
  quota.assertAvailable(user, "courses"); // say so before any file is sent, not after
  const id = "p_" + randomUUID();
  const color = db.get("SELECT COUNT(*) AS n FROM packs WHERE user_id=?", user.id).n % 6;
  // auto: the learner typed no name, so Simrah names the course from the file when it is built.
  db.run("INSERT INTO packs (id, user_id, title, status, color, title_auto, created_at, updated_at) VALUES (?,?,?,'draft',?,?,?,?)", id, user.id, title, color, b.auto || !str(b.title, 100) ? 1 : 0, now(), now());
  return { id };
});

router.get("/api/packs/:id", (ctx) => {
  const user = requireUser(ctx);
  let p = ownPack(user, ctx.params.id);
  // v1.32.1 a copy of an Islamic book or school subject catches up with the catalogue, at no AI cost.
  const shared = sharedSource(p);
  if (shared) { try { if (syncCopy(p)) p = ownPack(user, p.id); } catch (e) { console.error("[catalogue] sync", e.message); } }
  const topics = db.all("SELECT id, ord, title, summary, word_count, engine, ai_pending FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord", p.id);
  const mastery = topicMastery(user.id, topics.map((t) => t.id));
  const jobRow = db.get("SELECT status, progress, message, stats, created_at FROM jobs WHERE pack_id=? AND kind IN ('build','include','syllabus') ORDER BY created_at DESC LIMIT 1", p.id);
  const jobStats = parse(jobRow?.stats, null);
  const job = jobRow && { status: jobRow.status, progress: jobRow.progress, message: jobRow.message, done: jobStats?.done ?? null, total: jobStats?.total ?? null, startedAt: jobRow.created_at };
  const kinds = Object.fromEntries(db.all("SELECT type, COUNT(*) AS n FROM questions WHERE pack_id=? GROUP BY type", p.id).map((r) => [r.type, r.n]));
  return {
    ...packSummary(user, p),
    job,
    school: p.syllabus ? parse(p.syllabus, null) : null, // a school course, built from the curriculum
    // Lessons the AI has not written yet (it was busy, or the course is older than the AI engine), and whether it is working on them now.
    ai: {
      enabled: aiEnabled(),
      waiting: aiEnabled() ? topics.filter((t) => t.engine !== "ai").length : 0,
      upgrading: shared ? masterBusy(shared.master) : !!db.get("SELECT 1 FROM jobs WHERE pack_id=? AND kind IN ('upgrade','rebuild') AND status IN ('queued','running','paused')", p.id),
      shared: !!shared, // written once by the app for everyone, never again for one learner
    },
    questions: { objective: (kinds.mcq || 0) + (kinds.tf || 0), fill: kinds.fill || 0, written: (kinds.short || 0) + (kinds.scenario || 0) + (kinds.essay || 0), past: db.get("SELECT COUNT(*) AS n FROM questions WHERE pack_id=? AND origin IN ('past','web')", p.id).n },
    cards: db.get("SELECT COUNT(*) AS n FROM cards WHERE pack_id=? AND user_id=?", p.id, user.id).n,
    canSplit: db.get("SELECT COUNT(*) AS n FROM sources WHERE pack_id=? AND status<>'failed'", p.id).n >= 2,
    // Where this course stands with the catalogue: a copy that came from it, or the learner's own course and whether it is shared.
    catalogue: packCatalogue(user, p),
    sources: db.all("SELECT id, filename, kind, size, status, error, original_removed AS compacted FROM sources WHERE pack_id=? ORDER BY created_at", p.id),
    skipped: db.all("SELECT t.id, t.title, t.skip_reason AS reason, t.word_count AS words, (SELECT status FROM jobs j WHERE j.topic_id=t.id ORDER BY j.created_at DESC LIMIT 1) AS job FROM topics t WHERE t.pack_id=? AND t.skipped=1 ORDER BY t.ord", p.id),
    topics: topics.map((t) => ({ id: t.id, ord: t.ord, title: t.title, summary: t.summary, words: t.word_count, minutes: Math.max(2, Math.round(t.word_count / 120)), engine: t.engine, mastery: mastery.get(t.id) })),
  };
});

/** Asks the AI tutor to (re)write every lesson of this course that it has not written yet. */
router.post("/api/packs/:id/upgrade", (ctx) => {
  const user = requireUser(ctx);
  const p = ownPack(user, ctx.params.id);
  if (!aiEnabled()) throw new HttpError(400, "The AI engine isn't switched on yet.");
  if (p.status !== "ready") throw new HttpError(409, "This course is still being prepared.");
  // v1.32.1 a copy of an Islamic book or school subject: the app's own course is finished once, for everyone.
  const shared = sharedSource(p);
  if (shared) {
    syncCopy(p);
    const left = db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0 AND engine<>'ai'", p.id).n;
    return { waiting: left ? finishMaster(shared.master) : 0, shared: true };
  }
  if (aiLessonsLeft(user) <= 0) throw new HttpError(402, "You've used this month's AI lessons on your plan.", { upgrade: true });
  const r = db.run("UPDATE topics SET ai_pending=1, ai_tries=0 WHERE pack_id=? AND skipped=0 AND engine<>'ai'", p.id);
  if (!r.changes) return { waiting: 0 };
  return { waiting: Number(r.changes), jobId: enqueueUpgrade(p.id, user.id) };
});

router.patch("/api/packs/:id", async (ctx) => {
  const user = requireUser(ctx);
  const p = ownPack(user, ctx.params.id);
  const b = await readJson(ctx.req);
  if (b.title !== undefined) {
    const t = str(b.title, 100);
    if (!t) throw new HttpError(400, "Enter a title.");
    db.run("UPDATE packs SET title=?, title_auto=0, updated_at=? WHERE id=?", t, now(), p.id);
  }
  if (b.examDate !== undefined) {
    if (b.examDate !== null && !isDay(b.examDate)) throw new HttpError(400, "Choose a valid exam date.");
    db.run("UPDATE packs SET exam_date=? WHERE id=?", b.examDate, p.id);
  }
  if (b.private !== undefined) {
    // Private = never offered for the catalogue. A course that is already shared has to be withdrawn first.
    if (b.private && db.get("SELECT 1 FROM catalogue WHERE pack_id=? AND status IN ('listed','hidden')", p.id)) throw new HttpError(409, "This course is in the Library. Withdraw it first, then make it private.");
    if (b.private) for (const e of db.all("SELECT * FROM catalogue WHERE pack_id=?", p.id)) await removeEntry(e);
    db.run("UPDATE packs SET private=? WHERE id=?", b.private ? 1 : 0, p.id);
  }
  return { ok: true };
});

/** Removes a course and everything in it (lessons, cards, history, files). */
async function deletePack(packId) {
  cancelBuilds(packId); // a course that is still being prepared is stopped first
  const files = [...db.all("SELECT stored_path FROM sources WHERE pack_id=?", packId), ...db.all("SELECT stored_path FROM past_sets WHERE pack_id=?", packId)];
  db.tx(() => {
    for (const t of ["cards", "questions", "attempts", "topic_progress", "tutor_messages", "quiz_sessions", "topics", "sources", "jobs", "past_sets"]) db.run(`DELETE FROM ${t} WHERE pack_id=?`, packId);
    db.run("DELETE FROM study_slots WHERE pack_id=?", packId);
    db.run("DELETE FROM packs WHERE id=?", packId);
  });
  for (const f of files) if (f.stored_path) await rm(f.stored_path, { force: true });
}

router.delete("/api/packs/:id", async (ctx) => {
  const user = requireUser(ctx);
  const p = ownPack(user, ctx.params.id);
  await deletePack(p.id);
  return { ok: true };
});

router.post("/api/packs/:id/cancel", (ctx) => {
  const user = requireUser(ctx);
  const p = ownPack(user, ctx.params.id);
  cancelBuilds(p.id);
  return { ok: true };
});

/** Turns a course that mixes several files into one course per file (before or after it was built). */
router.post("/api/packs/:id/split", (ctx) => {
  const user = requireUser(ctx);
  const p = ownPack(user, ctx.params.id);
  if (db.get("SELECT 1 FROM jobs WHERE pack_id=? AND status IN ('queued','running','paused')", p.id)) throw new HttpError(409, "This course is still being prepared. Stop it first, or wait until it's ready.");
  const sources = db.all("SELECT * FROM sources WHERE pack_id=? AND status<>'failed' ORDER BY created_at", p.id);
  if (sources.length < 2) throw new HttpError(400, "There is only one file in this course.");
  if (db.get("SELECT 1 FROM topics WHERE pack_id=? AND skipped=0 AND source_id IS NULL", p.id))
    throw new HttpError(409, "This course was built before splitting was possible. Delete it and add each course on its own.");
  const count = db.get("SELECT COUNT(*) AS n FROM packs WHERE user_id=?", user.id).n;
  if (count - 1 + sources.length > 50) throw new HttpError(400, "That would go over the limit of 50 courses.");
  // Each file that still has to be built becomes its own course, so each one uses an upload from the week's allowance.
  const fresh = sources.filter((x) => x.status === "uploaded").length;
  if (fresh) { assertBudget(); quota.assertAvailable(user, "courses", fresh); }
  const ids = [];
  const toBuild = [];
  db.tx(() => {
    sources.forEach((src, i) => {
      const id = "p_" + randomUUID();
      const title = str(src.filename.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "), 100) || `Course ${i + 1}`;
      db.run("INSERT INTO packs (id, user_id, title, status, color, title_auto, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)", id, user.id, title, src.status === "uploaded" ? "draft" : "ready", (count + i) % 6, src.status === "uploaded" ? 1 : 0, now(), now());
      db.run("UPDATE sources SET pack_id=? WHERE id=?", id, src.id);
      for (const t of db.all("SELECT id FROM topics WHERE source_id=?", src.id)) {
        db.run("UPDATE topics SET pack_id=? WHERE id=?", id, t.id);
        for (const tb of ["cards", "questions", "attempts", "topic_progress"]) db.run(`UPDATE ${tb} SET pack_id=? WHERE topic_id=?`, id, t.id);
      }
      const w = db.get("SELECT COALESCE(SUM(word_count),0) AS w FROM topics WHERE pack_id=? AND skipped=0", id).w;
      db.run("UPDATE packs SET word_count=?, exam_date=? WHERE id=?", w, p.exam_date, id);
      if (src.status === "uploaded") toBuild.push(id);
      ids.push(id);
    });
    if (!db.get("SELECT 1 FROM sources WHERE pack_id=?", p.id) && !db.get("SELECT 1 FROM topics WHERE pack_id=?", p.id)) {
      for (const t of ["tutor_messages", "quiz_sessions", "jobs", "past_sets"]) db.run(`DELETE FROM ${t} WHERE pack_id=?`, p.id);
      db.run("DELETE FROM packs WHERE id=?", p.id);
    }
  });
  for (const id of toBuild) enqueueBuild(id, user.id, quota.take(user, "courses", id));
  return { packIds: ids, building: toBuild.length };
});

/**
 * A course this person may add files to and build: their own, or (for an administrator) an Islamic book, which
 * belongs to the catalogue ("system") rather than to anyone's library.
 */
function editablePack(user, id) {
  if (user.role === "admin") {
    const book = db.get("SELECT * FROM packs WHERE id=? AND user_id='system' AND kind='islamic'", id);
    if (book) return book;
  }
  return ownPack(user, id);
}

router.put("/api/packs/:id/files", async (ctx) => {
  const user = requireUser(ctx);
  const p = editablePack(user, ctx.params.id);
  if (p.status === "processing") throw new HttpError(409, "Please wait until this pack has finished preparing.");
  quota.assertAvailable(user, "courses");
  if (db.get("SELECT COUNT(*) AS n FROM sources WHERE pack_id=?", p.id).n >= 30) throw new HttpError(400, "A study pack can hold up to 30 files.");
  const filename = str(ctx.url.searchParams.get("name"), 180).replace(/[\\/:*?"<>|\x00-\x1f]/g, "_") || "upload";
  mkdirSync(uploadsDir(), { recursive: true, mode: 0o700 });
  const id = "s_" + randomUUID();
  const path = resolve(uploadsDir(), id);
  const size = await saveBody(ctx.req, path, Math.max(config.maxUploadMb, config.maxAudioMb) * 1048576);
  return addSourceFile(user, p, { id, path, size, filename });
});

/** Checks, compresses and records a file saved at `path` as one of the course's sources. */
async function addSourceFile(user, p, { id, path, size, filename }) {
  const head = Buffer.alloc(16);
  const fd = openSync(path, "r");
  readSync(fd, head, 0, 16, 0);
  closeSync(fd);
  const kind = detectKind(filename, head);
  const fail = async (msg) => {
    await rm(path, { force: true });
    throw new HttpError(415, msg);
  };
  if (!kind) await fail("This file type isn't supported. Upload PDF, Word (.docx), PowerPoint (.pptx), text, photos (JPG/PNG) or audio.");
  if (kind.kind !== "audio" && size > config.maxUploadMb * 1048576) await fail(`Files must be under ${config.maxUploadMb} MB.`);
  if (kind.kind === "audio" || kind.kind === "image") {
    try { assertCanUploadMedia(user, kind.kind); } catch (e) { await fail(e.message); }
  }
  if (kind.kind === "audio" && !config.aiAudio()) await fail("Lecture recordings need the AI engine with audio support (OpenAI or Gemini), which isn't switched on.");
  if (kind.kind === "image" && !aiEnabled()) await fail("Photos are read by the AI engine, which isn't switched on yet. Upload a PDF, Word or PowerPoint file instead.");
  // Same file twice in this pack? Keep one.
  const sha = await new Promise((ok, no) => { const h = createHash("sha256"); createReadStream(path).on("data", (d) => h.update(d)).on("end", () => ok(h.digest("hex"))).on("error", no); });
  if (db.get("SELECT 1 FROM sources WHERE pack_id=? AND sha=?", p.id, sha)) await fail("You've already added this file to this course.");
  // Compress what compresses (PDF, text); Office files, photos and audio are already compressed.
  let storedPath = path;
  let storedSize = size;
  if (kind.kind === "pdf" || kind.kind === "text" || /\.(txt|md|csv)$/i.test(filename)) {
    try {
      await streamPipeline(createReadStream(path), createGzip({ level: 9 }), createWriteStream(path + ".gz", { mode: 0o600 }));
      const gz = statSync(path + ".gz").size;
      if (gz < size) { storedPath = path + ".gz"; storedSize = gz; await rm(path, { force: true }); }
      else await rm(path + ".gz", { force: true });
    } catch { await rm(path + ".gz", { force: true }); }
  }
  const used = user.role === "admin" ? 0 : db.get("SELECT COALESCE(SUM(stored_size),0) AS n FROM sources WHERE user_id=?", user.id).n;
  if (used + storedSize > config.userQuotaMb * 1048576) {
    await rm(storedPath, { force: true });
    throw new HttpError(413, `Your account's storage is full (${config.userQuotaMb} MB). Build lessons from your current files first — originals are removed after that to free space.`);
  }
  db.run(
    "INSERT INTO sources (id, pack_id, user_id, filename, mime, kind, size, stored_path, status, sha, stored_size, created_at) VALUES (?,?,?,?,?,?,?,?,'uploaded',?,?,?)",
    id, p.id, user.id, filename, kind.mime, kind.kind, size, storedPath, sha, storedSize, now(),
  );
  db.run(`UPDATE packs SET updated_at=?${p.kind === "islamic" ? ", error=NULL" : ""} WHERE id=?`, now(), p.id);
  // The very same file is already a finished course in the catalogue? Say so — adding that is instant.
  return { id, filename, kind: kind.kind, size, catalogue: matchUpload(sha, user) };
}

router.delete("/api/packs/:id/files/:fileId", async (ctx) => {
  const user = requireUser(ctx);
  const p = editablePack(user, ctx.params.id);
  const s = db.get("SELECT * FROM sources WHERE id=? AND pack_id=? AND status IN ('uploaded','failed')", ctx.params.fileId, p.id);
  if (!s) throw new HttpError(404, "File not found, or it is already part of your lessons.");
  db.run("DELETE FROM sources WHERE id=?", s.id);
  if (s.stored_path) await rm(s.stored_path, { force: true });
  return { ok: true };
});

router.post("/api/packs/:id/build", (ctx) => {
  const user = requireUser(ctx);
  const p = editablePack(user, ctx.params.id);
  const running = activeBuild(p.id); // pressing Build twice must not start, or count, two builds
  if (running) return { jobId: running };
  // An Islamic book whose file failed to read (a scan over the page limit, the AI paused): Build tries the same file again.
  if (p.kind === "islamic" && !db.get("SELECT 1 FROM sources WHERE pack_id=? AND status='uploaded'", p.id))
    db.run("UPDATE sources SET status='uploaded', error=NULL WHERE pack_id=? AND status='failed'", p.id);
  if (!db.get("SELECT 1 FROM sources WHERE pack_id=? AND status='uploaded'", p.id)) throw new HttpError(400, "Add at least one file first.");
  assertBudget();
  // One build = one course upload from the week's allowance, however many files it reads. It is handed back if the
  // build fails or is stopped before it has written a lesson.
  return { jobId: enqueueBuild(p.id, user.id, quota.take(user, "courses", p.id)), quota: quota.allowance(user).courses };
});

/* ---------- topics & learning ---------- */

/** Everything the lesson page and the lesson player need for one topic. */
function topicPayload(user, t, packTitle) {
  const pack = db.get("SELECT title, syllabus FROM packs WHERE id=?", t.pack_id);
  const siblings = db.all("SELECT id, title FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord", t.pack_id);
  const idx = siblings.findIndex((s) => s.id === t.id);
  const bites = parse(t.bites, []);
  const qIds = bites.filter((b) => b.type === "check" || b.type === "apply").map((b) => b.questionId);
  const qs = qIds.length ? db.all(`SELECT * FROM questions WHERE id IN (${qIds.map(() => "?").join(",")})`, ...qIds) : [];
  const qMap = new Map(qs.map((q) => [q.id, publicQuestion(q)]));
  const progress = db.get("SELECT bites_done, learned_at FROM topic_progress WHERE user_id=? AND topic_id=?", user.id, t.id);
  return {
    id: t.id, packId: t.pack_id, title: t.title, summary: t.summary, explanation: t.explanation,
    keyPoints: parse(t.key_points, []), terms: parse(t.terms, []), analogy: t.analogy, example: t.example, engine: t.engine, aiPending: !!t.ai_pending,
    minutes: Math.max(2, Math.round(t.word_count / 120)),
    bites: bites.map((b) => (b.type === "check" || b.type === "apply" ? { type: b.type, question: qMap.get(b.questionId) } : b)).filter((b) => (b.type !== "check" && b.type !== "apply") || b.question),
    deep: parse(t.deep, null),
    progress: { bitesDone: progress?.bites_done || 0, learned: !!progress?.learned_at },
    mastery: topicMastery(user.id, [t.id]).get(t.id),
    index: idx, count: siblings.length,
    prev: siblings[idx - 1] || null,
    next: siblings[idx + 1] || null,
    packTitle: packTitle ?? pack?.title ?? "Course",
    school: parse(pack?.syllabus, null),
    canExplain: aiEnabled(),
    shared: !!db.get("SELECT 1 FROM packs p JOIN catalogue c ON c.id=p.catalogue_id JOIN packs m ON m.id=c.pack_id AND m.user_id='system' WHERE p.id=?", t.pack_id), // v1.32.1 written once for everyone
    admin: user.role === "admin",
    homeLanguage: (() => { const a = readKnowMe(user).answers?.language?.a; return a && a !== "English" ? String(a) : null; })(), // v1.32 offered first under "In my language"
    book: db.get("SELECT kind FROM packs WHERE id=?", t.pack_id)?.kind === "islamic", // an Islamic book: read, then the book exam
  };
}

router.get("/api/topics/:id", (ctx) => {
  const user = requireUser(ctx);
  const t = ownTopic(user, ctx.params.id);
  if (t.skipped) throw new HttpError(409, "This section was set aside as not core course content. Include it from the course page if you want a lesson for it.");
  if (db.get("SELECT 1 FROM packs WHERE id=? AND syllabus IS NOT NULL", t.pack_id) && lessonsTimed(user)) t.lessonTime = lessonTick(user.id, t.id, { open: true }); // v2.97
  touchTopic(user, t);
  // v1.32.1 a chapter of a shared course catches up with the catalogue first.
  { const p = db.get("SELECT * FROM packs WHERE id=?", t.pack_id); if (sharedSource(p)) { try { if (syncCopy(p)) return { ...topicPayload(user, ownTopic(user, t.id)), ...(t.lessonTime ? { lessonTime: t.lessonTime } : {}) }; } catch (e) { console.error("[catalogue] sync", e.message); } } }
  return { ...topicPayload(user, t), ...(t.lessonTime ? { lessonTime: t.lessonTime } : {}) };
});

router.get("/api/topics/:id/source", (ctx) => {
  const user = requireUser(ctx);
  const t = ownTopic(user, ctx.params.id);
  return { title: t.title, text: t.source_text };
});

/** Records that the learner reached a step of a lesson (and finished it, on the last step). */
function recordBite(user, t, index) {
  const total = parse(t.bites, []).length;
  if (!Number.isInteger(index) || index < 0 || index >= total) throw new HttpError(400, "Invalid step.");
  touchTopic(user, t);
  const prev = db.get("SELECT bites_done, learned_at FROM topic_progress WHERE user_id=? AND topic_id=?", user.id, t.id);
  let xp = 0;
  if (index + 1 > prev.bites_done) {
    db.run("UPDATE topic_progress SET bites_done=? WHERE user_id=? AND topic_id=?", index + 1, user.id, t.id);
    xp += awardXp(user.id, XP.bite, "bite");
  }
  let finished = false;
  if (index === total - 1 && !prev.learned_at) {
    db.run("UPDATE topic_progress SET learned_at=? WHERE user_id=? AND topic_id=?", now(), user.id, t.id);
    xp += awardXp(user.id, XP.topicDone, "topic");
    finished = true;
    try { rewardReferral(user.id); } catch (e) { console.error("[referral]", e.message); }
  }
  return { xp, finished };
}

router.post("/api/topics/:id/bite", async (ctx) => {
  const user = requireUser(ctx);
  const t = ownTopic(user, ctx.params.id);
  const b = await readJson(ctx.req);
  return recordBite(user, t, Number(b.index));
});

router.post("/api/topics/:id/explain", async (ctx) => {
  const user = requireUser(ctx);
  const t = ownTopic(user, ctx.params.id);
  if (!aiEnabled()) throw new HttpError(400, "Alternative explanations need the AI engine, which isn't switched on yet.");
  const b = await readJson(ctx.req);
  if (!EXPLAIN_STYLES.includes(String(b.style))) throw new HttpError(400, "Unknown explanation style.");
  assertCanAsk(user); // "explain it another way" is a question to the companion, and counts as one
  assertBudget();
  try {
    const markdown = await explainDifferently(t, String(b.style), user.id, studentBrief(user.id));
    quota.noteAsk(user.id);
    return { markdown };
  } catch (error) {
    throw new HttpError(502, "The AI tutor is unavailable right now. Please try again in a minute.", { detail: error.message });
  }
});

router.post("/api/topics/:id/include", (ctx) => {
  const user = requireUser(ctx);
  const t = ownTopic(user, ctx.params.id);
  if (!t.skipped) return { ok: true };
  return { jobId: enqueueInclude(t.pack_id, t.id, user.id) };
});

/** Rebuilds a lesson with the AI engine — for a lesson the built-in engine prepared (a big upload that ran
 * past the time budget, or a month's AI quota that ran out), which only extracts from the material rather
 * than actually explaining it. */
router.post("/api/topics/:id/rebuild", (ctx) => {
  const user = requireUser(ctx);
  const t = ownTopic(user, ctx.params.id);
  if (t.skipped) throw new HttpError(409, "Include this section first before rebuilding it.");
  if (!aiEnabled()) throw new HttpError(400, "Rebuilding with AI needs the AI engine, which isn't switched on yet.");
  // This is for a lesson the AI has not written yet. One it has already written is not written again on request.
  if (t.engine === "ai" && user.role !== "admin") throw new HttpError(409, "This lesson has already been written in full.");
  const shared = sharedSource(db.get("SELECT * FROM packs WHERE id=?", t.pack_id));
  if (shared) {
    syncCopy(db.get("SELECT * FROM packs WHERE id=?", t.pack_id));
    if (db.get("SELECT engine FROM topics WHERE id=?", t.id)?.engine === "ai") return { done: true };
    finishMaster(shared.master);
    throw new HttpError(409, "Simrah writes this chapter once, for everyone who has it. It will appear here by itself when it's ready.");
  }
  assertBudget();
  if (aiLessonsLeft(user) <= 0) throw new HttpError(402, "You've used this month's AI lessons on your plan.", { upgrade: true });
  db.run("UPDATE topics SET ai_tries=0 WHERE id=?", t.id);
  return { jobId: enqueueRebuild(t.pack_id, t.id, user.id) };
});

router.get("/api/topics/:id/job", (ctx) => {
  const user = requireUser(ctx);
  const t = ownTopic(user, ctx.params.id);
  const j = db.get("SELECT status, message FROM jobs WHERE topic_id=? ORDER BY created_at DESC LIMIT 1", t.id);
  return { skipped: !!t.skipped, job: j };
});

/** "Teach it back": the student explains the idea in their own words and gets feedback. */
router.post("/api/topics/:id/teachback", async (ctx) => {
  const user = requireUser(ctx);
  const t = ownTopic(user, ctx.params.id);
  const b = await readJson(ctx.req);
  const answer = str(b.answer, 1500);
  if (answer.split(/\s+/).length < 5) throw new HttpError(400, "Write a few sentences in your own words first.");
  const deep = parse(t.deep, {}) || {};
  const checklist = deep.teachBack?.checklist?.length ? deep.teachBack.checklist : parse(t.key_points, []).slice(0, 4);
  // Feedback from the AI counts as a question to the companion; past the day's limit (or the month's budget) the
  // built-in check answers instead, so the lesson can always be finished.
  let useAi = aiEnabled() && !overBudget();
  if (useAi) { try { assertCanAsk(user); } catch { useAi = false; } }
  const result = await evaluateTeachBack({ topic: t, answer, checklist, useAi, userId: user.id, student: studentBrief(user.id) });
  if (useAi) quota.noteAsk(user.id);
  const xp = awardXp(user.id, 4 + result.score * 4, "teachback");
  return { ...result, xp, modelAnswer: deep.teachBack?.modelAnswer || parse(t.key_points, []).slice(0, 3).join(" ") };
});

/** Marks that the learner shared a lesson explainer with someone (rewarded once per topic). */
router.post("/api/topics/:id/shared", (ctx) => {
  const user = requireUser(ctx);
  const t = ownTopic(user, ctx.params.id);
  const done = db.get("SELECT 1 FROM xp_events WHERE user_id=? AND reason=?", user.id, "share:" + t.id);
  return { xp: done ? 0 : awardXp(user.id, 10, "share:" + t.id) };
});

/** Quick check inside a lesson. */
router.post("/api/check", async (ctx) => {
  const user = requireUser(ctx);
  const b = await readJson(ctx.req);
  const q = ownQuestion(user, b.questionId);
  const g = await gradeAnswer(q, b.answer, user);
  recordAttempt(user, q, g, "check");
  const xp = awardXp(user.id, answerXp(q, g, XP.check), "check");
  return { ...g, xp, ...reveal(q) };
});

function ownQuestion(user, id) {
  const q = db.get("SELECT q.* FROM questions q JOIN packs p ON p.id=q.pack_id WHERE q.id=? AND p.user_id=?", String(id), user.id);
  if (!q) throw new HttpError(404, "Question not found.");
  return q;
}

/* ---------- quizzes, speed rounds and mock exams ---------- */

const STYLES = { mixed: null, objective: ["mcq", "tf"], fill: ["fill"], written: WRITTEN };

router.post("/api/quiz", async (ctx) => {
  const user = requireUser(ctx);
  const b = await readJson(ctx.req);
  const p = ownPack(user, String(b.packId));
  const mode = ["quiz", "speed", "exam"].includes(b.mode) ? b.mode : "quiz";
  const style = Object.hasOwn(STYLES, b.style) ? b.style : "mixed"; // mixed | objective | fill | written
  const past = b.origin === "past"; // only past questions (uploaded papers and ones found online)
  let topicIds = Array.isArray(b.topicIds) ? b.topicIds.map(String).slice(0, 200) : null;
  const allTopics = db.all("SELECT id FROM topics WHERE pack_id=? AND skipped=0", p.id).map((t) => t.id);
  if (topicIds) topicIds = topicIds.filter((id) => allTopics.includes(id));
  if (!topicIds?.length) topicIds = allTopics;
  if (!topicIds.length) throw new HttpError(400, "This pack has no lessons yet.");
  let questions = db.all(`SELECT * FROM questions WHERE topic_id IN (${topicIds.map(() => "?").join(",")})`, ...topicIds);
  if (past) {
    questions = questions.filter((q) => q.origin === "past" || q.origin === "web");
    if (b.setId) questions = questions.filter((q) => parse(q.meta, {})?.setId === String(b.setId));
    if (!questions.length) throw new HttpError(400, "This course has no past questions yet. Upload a past paper, or let Simrah find some online.");
  }
  // v1.13: a repair drill from the mistake notebook asks exactly the questions given.
  const only = Array.isArray(b.questionIds) ? new Set(b.questionIds.map(String).slice(0, 30)) : null;
  if (only) {
    questions = questions.filter((q) => only.has(q.id));
    if (!questions.length) throw new HttpError(400, "Those questions aren't in this course any more.");
  }
  if (mode === "speed") questions = questions.filter((q) => (q.type === "mcq" || q.type === "tf") && q.difficulty <= 2);
  else if (STYLES[style]) questions = questions.filter((q) => STYLES[style].includes(q.type));
  if (!questions.length) throw new HttpError(400, style === "written" ? "There are no written questions for this selection yet. Let the AI tutor upgrade this course's lessons, or add past questions." : "No questions available for this selection.");
  // Weak and unseen topics come up more often.
  const mastery = topicMastery(user.id, topicIds);
  const weights = new Map(topicIds.map((id) => [id, { new: 1.2, learning: 1.6, familiar: 1, mastered: 0.5 }[mastery.get(id).level]]));
  const count = Math.min(questions.length, mode === "speed" ? 40 : Math.max(style === "written" ? 1 : 5, Math.min(mode === "exam" ? 60 : 20, Number(b.count) || (mode === "exam" ? 30 : style === "written" ? 4 : 10))));
  let picked;
  if (only) picked = questions.slice(0, 30);
  else if (mode !== "speed" && style === "mixed") {
    // A real paper is not multiple choice only: about a quarter written (short answer, scenario, essay), at the
    // end like Section B — and no more than one long essay in ten questions, so a quick quiz stays quick.
    const written = questions.filter(isWritten);
    const objective = questions.filter((q) => !isWritten(q));
    const nWritten = Math.min(written.length, objective.length ? Math.max(1, Math.round(count * 0.25)) : count);
    const essays = Math.max(1, Math.round(count / 10));
    const wPick = pickQuestions(written, weights, written.length, randomUUID()).filter((q, _i, a) => q.type !== "essay" || a.filter((x) => x.type === "essay").indexOf(q) < essays).slice(0, nWritten);
    picked = [...pickQuestions(objective, weights, Math.min(objective.length, count - wPick.length), randomUUID()), ...wPick];
    // A small bank (a short past paper, say): make up the number with whatever is left.
    if (picked.length < count) picked.push(...written.filter((q) => !picked.includes(q)).slice(0, count - picked.length));
  } else picked = pickQuestions(questions, weights, count, randomUUID());
  // Time for a mock exam: about a minute per tap question and two minutes a mark for written answers, unless chosen.
  const suggested = Math.round(picked.reduce((n, q) => n + (isWritten(q) ? Math.min(20, (parse(q.options)?.marks || 3) * 1.5) : 1.2), 0));
  const timeLimit = mode === "speed" ? 60 : mode === "exam" ? Math.max(5, Math.min(180, Number(b.minutes) || suggested)) * 60 : null;
  const id = "z_" + randomUUID();
  db.run("INSERT INTO quiz_sessions (id, user_id, pack_id, mode, question_ids, time_limit_s, started_at, total) VALUES (?,?,?,?,?,?,?,?)", id, user.id, p.id, mode, json(picked.map((q) => q.id)), timeLimit, now(), picked.length);
  return { id, mode, timeLimit, packTitle: p.title, questions: picked.map(publicQuestion) };
});

function ownSession(user, id) {
  const s = db.get("SELECT * FROM quiz_sessions WHERE id=? AND user_id=?", id, user.id);
  if (!s) throw new HttpError(404, "Quiz not found.");
  return s;
}
function expired(s) {
  return s.time_limit_s && Date.now() > Date.parse(s.started_at) + (s.time_limit_s + 15) * 1000;
}

router.post("/api/quiz/:id/answer", async (ctx) => {
  const user = requireUser(ctx);
  const s = ownSession(user, ctx.params.id);
  if (s.finished_at) throw new HttpError(409, "This quiz is already finished.");
  if (expired(s)) throw new HttpError(409, "Time is up for this round.");
  const b = await readJson(ctx.req);
  const ids = parse(s.question_ids, []);
  if (!ids.includes(String(b.questionId))) throw new HttpError(400, "That question isn't part of this quiz.");
  const answers = parse(s.answers, {});
  if (s.mode !== "exam" && answers[b.questionId] !== undefined) throw new HttpError(409, "Already answered.");
  const q = db.get("SELECT * FROM questions WHERE id=?", String(b.questionId));
  const given = String(b.answer ?? "").slice(0, isWritten(q) ? 6000 : 200);
  // Marking a written answer takes a moment, so the answers are read again just before saving (another answer may have arrived).
  const save = (entry) => {
    const fresh = parse(db.get("SELECT answers FROM quiz_sessions WHERE id=?", s.id)?.answers, {});
    fresh[q.id] = entry;
    db.run("UPDATE quiz_sessions SET answers=? WHERE id=?", json(fresh), s.id);
  };
  if (s.mode === "exam") {
    // No feedback in a mock exam; written answers are marked when the paper is handed in.
    if (isWritten(q)) save({ answer: given, pending: true });
    else save({ answer: given, ...(await gradeAnswer(q, given, user)) });
    return { saved: true };
  }
  const g = await gradeAnswer(q, given, user);
  save({ answer: given, ...g });
  recordAttempt(user, q, g, s.mode, s.id);
  const xp = awardXp(user.id, answerXp(q, g, s.mode === "speed" ? XP.speed : XP.quiz), s.mode);
  return { ...g, xp, ...reveal(q) };
});

router.post("/api/quiz/:id/finish", async (ctx) => {
  const user = requireUser(ctx);
  const s = ownSession(user, ctx.params.id);
  const ids = parse(s.question_ids, []);
  let answers = parse(s.answers, {});
  const qs = db.all(`SELECT q.*, t.title AS topic_title FROM questions q JOIN topics t ON t.id=q.topic_id WHERE q.id IN (${ids.map(() => "?").join(",")})`, ...ids);
  const byId = new Map(qs.map((q) => [q.id, q]));
  let xp = 0;
  if (!s.finished_at) {
    // Mock exam: written answers are marked now, a few at a time.
    const pending = ids.filter((id) => answers[id]?.pending && byId.get(id));
    if (pending.length) {
      const queue = [...pending];
      const marked = {};
      await Promise.all(Array.from({ length: 3 }, async () => {
        for (let id; (id = queue.shift()); ) marked[id] = { answer: answers[id].answer, ...(await gradeAnswer(byId.get(id), answers[id].answer, user)) };
      }));
      answers = { ...parse(db.get("SELECT answers FROM quiz_sessions WHERE id=?", s.id)?.answers, {}), ...marked };
      db.run("UPDATE quiz_sessions SET answers=? WHERE id=?", json(answers), s.id);
    }
    if (db.get("SELECT finished_at FROM quiz_sessions WHERE id=?", s.id)?.finished_at) return finishPayload(s, ids, byId, answers, 0); // handed in twice
    const score = ids.filter((id) => answers[id]?.correct).length;
    db.run("UPDATE quiz_sessions SET finished_at=?, score=? WHERE id=?", now(), score, s.id);
    if (s.mode === "exam") {
      let earned = 0;
      for (const id of ids) {
        const q = byId.get(id);
        if (!q) continue;
        const g = { correct: !!answers[id]?.correct, score: answers[id]?.score ?? 0 };
        recordAttempt(user, q, g, "exam", s.id);
        earned += answerXp(q, g, XP.exam);
      }
      xp += awardXp(user.id, earned, "exam");
    }
    const pct = ids.length ? score / ids.length : 0;
    if (pct === 1 && ids.length >= 5) xp += awardXp(user.id, 15, "perfect");
    s.score = score;
    s.finished_at = now();
  }
  return finishPayload(s, ids, byId, answers, xp);
});

function finishPayload(s, ids, byId, answers, xp) {
  const byTopic = new Map();
  let awarded = 0, marks = 0;
  for (const id of ids) {
    const q = byId.get(id);
    if (!q) continue;
    const a = answers[id];
    const worth = isWritten(q) ? parse(q.options)?.marks || 1 : 1;
    marks += worth;
    awarded += isWritten(q) ? Math.round((a?.score || 0) * worth) : a?.correct ? 1 : 0;
    const e = byTopic.get(q.topic_id) || { topicId: q.topic_id, title: q.topic_title, correct: 0, total: 0 };
    e.total++;
    if (a?.correct) e.correct++;
    byTopic.set(q.topic_id, e);
  }
  return {
    id: s.id, mode: s.mode, score: s.score ?? ids.filter((id) => answers[id]?.correct).length, total: ids.length, xp,
    marks: { awarded, total: marks }, // differs from score/total when the paper has written questions worth several marks
    seconds: Math.round(((s.finished_at ? Date.parse(s.finished_at) : Date.now()) - Date.parse(s.started_at)) / 1000),
    topics: [...byTopic.values()].sort((a, b) => a.correct / a.total - b.correct / b.total),
    review: ids.map((id) => byId.get(id)).filter(Boolean).map((q) => {
      const a = answers[q.id] || {};
      return { ...publicQuestion(q), topicTitle: q.topic_title, given: a.answer ?? null, correct: !!a.correct, ...(isWritten(q) ? { awarded: a.awarded ?? 0, got: a.got || [], missed: a.missed || [], feedback: a.feedback || "" } : {}), ...reveal(q) };
    }),
  };
}

/* ---------- flashcards ---------- */

router.get("/api/review", (ctx) => {
  const user = requireUser(ctx);
  const packId = ctx.url.searchParams.get("packId");
  if (packId) ownPack(user, packId);
  const { due, fresh } = dueCards(user.id, packId || null, 30);
  const card = (c, isNew) => ({ id: c.id, front: c.front, back: c.back, kind: c.kind, topic: c.topic_title, isNew });
  return { cards: [...due.map((c) => card(c, false)), ...fresh.map((c) => card(c, true))] };
});

function recordCard(user, cardId, grade, at = new Date()) {
  const c = db.get("SELECT * FROM cards WHERE id=? AND user_id=?", cardId, user.id);
  if (!c) throw new HttpError(404, "Card not found.");
  const g = GRADES[grade];
  if (g === undefined) throw new HttpError(400, "Invalid grade.");
  const next = schedule(c, g, at);
  const when = at.toISOString();
  db.run("UPDATE cards SET ease=?, interval_days=?, reps=?, lapses=?, due_at=?, last_reviewed_at=?, first_reviewed_at=COALESCE(first_reviewed_at, ?) WHERE id=?",
    next.ease, next.interval_days, next.reps, next.lapses, next.due_at, when, when, c.id);
  const xp = awardXp(user.id, g >= 2 ? XP.cardGood : XP.card, "card");
  return { xp, dueAt: next.due_at, intervalDays: next.interval_days };
}

router.post("/api/cards/:id/grade", async (ctx) => {
  const user = requireUser(ctx);
  const b = await readJson(ctx.req);
  return recordCard(user, ctx.params.id, b.grade);
});

/* ---------- Simrah: assistant & study companion ---------- */

const ASSISTANT = "_assistant";
const assistantTopics = (userId, packId) =>
  db.all(
    `SELECT t.id, t.title, t.source_text FROM topics t JOIN packs p ON p.id=t.pack_id WHERE p.user_id=? AND t.skipped=0 ${packId ? "AND p.id=?" : ""} ORDER BY p.updated_at DESC, t.ord LIMIT 400`,
    ...(packId ? [userId, packId] : [userId]),
  ).map((t) => ({ ...t, paragraphs: t.source_text.split("\n\n") }));
const ipAsks = new Map();

/** What Simrah knows about the learner's day: cards due, the next lesson, the weakest topic, the latest course. */
function todayContext(user, packId) {
  const packs = db.all("SELECT id, title FROM packs WHERE user_id=? AND status='ready' ORDER BY updated_at DESC", user.id);
  const slots = db.all("SELECT day, start, minutes FROM study_slots WHERE user_id=?", user.id);
  const ns = nextSlot(slots, zoneOf(db.get("SELECT timezone FROM users WHERE id=?", user.id)));
  const timetable = { slots: slots.length, nextSlot: ns ? `${DAY_NAMES[ns.day]} at ${ns.start}` : null };
  if (!packs.length) return { courses: 0, ...timetable };
  const focus = (packId && packs.find((p) => p.id === packId)) || packs[0];
  let next = null;
  for (const p of [focus, ...packs.filter((x) => x.id !== focus.id)]) {
    const t = db.get("SELECT t.id, t.title FROM topics t LEFT JOIN topic_progress tp ON tp.topic_id=t.id AND tp.user_id=? WHERE t.pack_id=? AND t.skipped=0 AND tp.learned_at IS NULL ORDER BY t.ord LIMIT 1", user.id, p.id);
    if (t) { next = { ...t, course: p.title }; break; }
  }
  const coach = coachFor(user, packs, null);
  return { courses: packs.length, due: dueCount(user.id), next, weak: coach.weak[0] || null, course: focus, ...timetable };
}

router.get("/api/assistant", (ctx) => {
  const user = ctx.user;
  const name = config.assistantName;
  const quick = user && companionOnly(user) ? ["How are you, Simrah?", "I had a long day", "Tell me something nice", "I need some encouragement"] // v1.58 companion only
    : user
    ? ["What should I study today?", "Build my study timetable", "Quiz me on my course", "How does this work?", "How do I add a new course?"]
    : ["How does it work?", "Is it for professionals too?", "How do I contact you?", "How much does it cost?"];
  return {
    name,
    ai: aiEnabled() && !!user,
    companion: !!user && companionOnly(user),
    quick,
    messages: user ? db.all("SELECT role, content, citations, created_at FROM tutor_messages WHERE user_id=? AND pack_id=? ORDER BY id DESC LIMIT 40", user.id, ASSISTANT).reverse().map((m) => ({ ...m, citations: parse(m.citations, []) })) : [],
  };
});

router.post("/api/assistant", async (ctx) => {
  const user = ctx.user;
  const b = await readJson(ctx.req);
  const question = str(b.message, 1000);
  if (question.length < 2) throw new HttpError(400, "Type a message.");
  if (!user) {
    // Visitors get help answers only (no AI), with a simple per-address limit.
    const ip = clientIp(ctx.req) || "?";
    const hits = (ipAsks.get(ip) || []).filter((t) => t > Date.now() - 3600_000);
    if (hits.length >= 30) throw new HttpError(429, "Let's continue after you sign in — I'll be able to help with your own course too.");
    ipAsks.set(ip, [...hits, Date.now()]);
    if (ipAsks.size > 5000) ipAsks.clear();
    return assistantAnswer({ question, user: null, useAi: false });
  }
  assertCanAsk(user);
  const packId = b.packId && db.get("SELECT id FROM packs WHERE id=? AND user_id=?", b.packId, user.id)?.id;
  const history = db.all("SELECT role, content FROM tutor_messages WHERE user_id=? AND pack_id=? ORDER BY id DESC LIMIT 8", user.id, ASSISTANT).reverse();
  let answer;
  try {
    // With the chat switched off, Simrah still answers questions about the app — without the AI.
    const companion = companionOnly(user);
    answer = await assistantAnswer({ question, user, topics: companion ? [] : assistantTopics(user.id, packId), history: companion ? db.all("SELECT role, content FROM tutor_messages WHERE user_id=? AND pack_id=? ORDER BY id DESC LIMIT 12", user.id, ASSISTANT).reverse() : history, useAi: aiEnabled() && (companion || featureOn("tutor", user)), student: studentBrief(user.id), today: companion ? null : todayContext(user, packId), lang: cleanLang(b.lang), companion });
  } catch {
    // AI hiccup: fall back to the offline answer rather than failing.
    answer = await assistantAnswer({ question, user, topics: assistantTopics(user.id, packId), history, useAi: false, today: todayContext(user, packId) });
  }
  quota.noteAsk(user.id);
  db.run("INSERT INTO tutor_messages (user_id, pack_id, role, content, created_at) VALUES (?,?,?,?,?)", user.id, ASSISTANT, "user", question, now());
  db.run("INSERT INTO tutor_messages (user_id, pack_id, role, content, citations, created_at) VALUES (?,?,?,?,?,?)", user.id, ASSISTANT, "assistant", answer.content, json([...(answer.citations || []), ...(answer.actions || []).map((a) => ({ action: true, ...a }))]), now());
  return answer;
});

router.delete("/api/assistant", (ctx) => {
  const user = requireUser(ctx);
  db.run("DELETE FROM tutor_messages WHERE user_id=? AND pack_id=?", user.id, ASSISTANT);
  return { ok: true };
});

router.get("/api/help", () => ({ topics: helpTopics().map(({ id, q, a }) => ({ id, title: q, answer: a })) }));

/* ---------- timetable & reminders ---------- */

const userRow = (id) => db.get("SELECT * FROM users WHERE id=?", id);
/** v1.24.1 the learning tools a learner can put in their timetable: Deen Academy only where My Deen is theirs. */
function timetableTools(user, prof = readProfile(user)) {
  const enabled = (key) => featureOn(key, user);
  const deen = enabled("myDeen") && prof.religion !== "christianity";
  return ACTIVITIES.filter((a) => (!a.deen || deen) && (!a.feature || enabled(a.feature)) && (a.id !== "mock" || enabled("certificates")));
}
function timetablePayload(userId) {
  const user = userRow(userId);
  const prof = readProfile(user);
  if (!user.cal_token) db.run("UPDATE users SET cal_token=? WHERE id=?", (user.cal_token = randomBytes(16).toString("hex")), user.id);
  const packs = db.all("SELECT id, title, exam_date, kind, catalogue_id, syllabus FROM packs WHERE user_id=? AND status IN ('ready','processing') ORDER BY updated_at DESC", user.id);
  const titles = new Map(packs.map((p) => [p.id, p.title]));
  const slots = db.all("SELECT id, day, start, minutes, pack_id AS packId, focus, activity FROM study_slots WHERE user_id=? ORDER BY day, start", user.id)
    .map((s) => ({ ...s, course: slotLabel(s, titles.get(s.packId) || null), href: activityLink(s) }));
  const tz = zoneOf(user);
  const origin = config.origin || "";
  const tools = timetableTools(user, prof);
  const hasDeen = tools.some((a) => a.deen);
  const hasExams = packs.some((p) => examKind(p));
  return {
    slots,
    prefs: { days: [1, 2, 3, 4, 6], times: ["evening"], minutes: 45, hoursPerWeek: prof.studyHours || 5, ...(prof.timetable || {}),
      deen: prof.timetable?.deen ?? (hasDeen && (!!user.deen || prof.religion === "islam")), mocks: prof.timetable?.mocks ?? hasExams },
    notify: (({ emailToken, emailTokenAt, ...n }) => ({ ...n, emailTo: n.emailTo || null, emailPending: n.emailPending || null }))(readNotify(user)),
    timezone: tz,
    next: nextSlot(slots, tz),
    courses: packs.map((p) => ({ id: p.id, title: p.title, exam: !!examKind(p) })),
    options: { days: DAY_NAMES, times: Object.entries(TIMES_OF_DAY).map(([id, t]) => ({ id, ...t })), lengths: SESSION_LENGTHS, activities: tools, deen: hasDeen, exams: hasExams },
    channels: { push: !!origin.startsWith("https://") || !config.production, email: mailEnabled(), pushKey: vapidKeys().publicKey, subscribed: db.get("SELECT COUNT(*) AS n FROM push_subs WHERE user_id=?", user.id).n },
    calendar: { path: `/cal/${user.cal_token}.ics`, url: origin ? `${origin}/cal/${user.cal_token}.ics` : null },
  };
}

function cleanPrefs(p = {}) {
  return {
    days: [...new Set((Array.isArray(p.days) ? p.days : []).map(Number).filter((d) => d >= 0 && d <= 6))].slice(0, 7),
    times: (Array.isArray(p.times) ? p.times : []).filter((t) => TIMES_OF_DAY[t]).slice(0, 5),
    minutes: SESSION_LENGTHS.includes(Number(p.minutes)) ? Number(p.minutes) : 45,
    hoursPerWeek: Math.max(1, Math.min(40, Math.round(Number(p.hoursPerWeek) || 5))),
    deen: !!p.deen, mocks: !!p.mocks, deenTime: TIMES_OF_DAY[p.deenTime] ? p.deenTime : "early",
  };
}

router.get("/api/timetable", (ctx) => timetablePayload(requireUser(ctx).id));

router.post("/api/timetable/suggest", async (ctx) => {
  const user = requireUser(ctx);
  const prefs = cleanPrefs((await readJson(ctx.req)).prefs);
  const weak = new Set(coachFor(user, db.all("SELECT id, title FROM packs WHERE user_id=? AND status='ready'", user.id), null).weak.map((w) => w.packId));
  const prof = readProfile(userRow(user.id));
  const tools = new Set(timetableTools(userRow(user.id), prof).map((a) => a.id));
  const courses = db.all("SELECT id, title, exam_date, kind, catalogue_id, syllabus FROM packs WHERE user_id=? AND status='ready' ORDER BY updated_at DESC LIMIT 12", user.id)
    .map((p) => ({ id: p.id, title: p.title, examDate: p.exam_date || user.exam_date || prof.examDate || null, weak: weak.has(p.id), exam: !!examKind(p) }));
  return { prefs, slots: suggestTimetable({ ...prefs, deen: prefs.deen && tools.has("deen"), mocks: prefs.mocks && tools.has("mock") }, courses) };
});

router.put("/api/timetable", async (ctx) => {
  const user = requireUser(ctx);
  const b = await readJson(ctx.req);
  const own = new Set(db.all("SELECT id FROM packs WHERE user_id=?", user.id).map((p) => p.id));
  const slots = cleanSlots(b.slots, own, new Set(timetableTools(userRow(user.id)).map((a) => a.id)));
  db.tx(() => {
    db.run("DELETE FROM study_slots WHERE user_id=?", user.id);
    for (const s of slots) db.run("INSERT INTO study_slots (id, user_id, day, start, minutes, pack_id, focus, activity, created_at) VALUES (?,?,?,?,?,?,?,?,?)", "s_" + randomUUID(), user.id, s.day, s.start, s.minutes, s.packId, s.focus || null, s.activity, now());
    if (b.prefs) {
      const prof = readProfile(userRow(user.id));
      db.run("UPDATE users SET profile=? WHERE id=?", json({ ...prof, timetable: cleanPrefs(b.prefs) }), user.id);
    }
    if (validZone(b.timezone)) db.run("UPDATE users SET timezone=? WHERE id=?", b.timezone, user.id);
  });
  return timetablePayload(user.id);
});

router.patch("/api/notify", async (ctx) => {
  const user = requireUser(ctx);
  const b = await readJson(ctx.req);
  const cur = readNotify(userRow(user.id));
  const next = {
    ...cur,
    push: b.push !== undefined ? !!b.push : cur.push,
    email: b.email !== undefined ? !!b.email && mailEnabled() : cur.email,
    news: b.news !== undefined ? !!b.news : cur.news !== false,
    dailyBriefs: b.dailyBriefs !== undefined ? !!b.dailyBriefs : cur.dailyBriefs !== false,
    lead: b.lead !== undefined ? ([0, 5, 10, 15, 30, 60].includes(Number(b.lead)) ? Number(b.lead) : cur.lead) : cur.lead,
  };
  db.run("UPDATE users SET notify=? WHERE id=?", json(next), user.id);
  if (validZone(b.timezone)) db.run("UPDATE users SET timezone=? WHERE id=?", b.timezone, user.id);
  if (!next.push) db.run("DELETE FROM push_subs WHERE user_id=?", user.id);
  return timetablePayload(user.id);
});

/** A different address for reminders. It is only used after the learner clicks the link we email to it. */
router.post("/api/notify/email", async (ctx) => {
  const user = userRow(requireUser(ctx).id);
  const b = await readJson(ctx.req);
  const cur = readNotify(user);
  const addr = String(b.address || "").trim().toLowerCase().slice(0, 254);
  if (!addr || addr === user.email) {
    const { emailTo, emailPending, emailToken, emailTokenAt, ...rest } = cur;
    db.run("UPDATE users SET notify=? WHERE id=?", json(rest), user.id);
    return timetablePayload(user.id);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(addr)) throw new HttpError(400, "Enter a valid email address.");
  if (!mailEnabled()) throw new HttpError(400, "Email isn't set up on this site yet.");
  if (cur.emailTokenAt && Date.now() - Date.parse(cur.emailTokenAt) < 60_000) throw new HttpError(429, "We just sent a confirmation email. Please wait a minute before trying again.");
  const token = randomBytes(24).toString("hex");
  const link = `${config.origin || ""}/verify-email?t=${token}`;
  try {
    await sendMail({
      to: addr,
      subject: `Confirm your reminder email for ${config.appName}`,
      text: `Hi ${String(user.name).split(" ")[0]},\n\nPlease confirm that study reminders from ${config.appName} should be sent to this address:\n${link}\n\nIf you didn't ask for this, ignore this email — nothing will be sent.`,
      html: emailLetter({ title: "Confirm your reminder email", lines: [`Hi ${String(user.name).split(" ")[0]},`, `Please confirm that study reminders from ${config.appName} should be sent to this address.`], link, label: "Yes, send my reminders here", note: "If you didn't ask for this, ignore this email. Nothing will be sent." }),
    });
  } catch {
    throw new HttpError(502, "We couldn't send the confirmation email. Check the address and try again.");
  }
  db.run("UPDATE users SET notify=? WHERE id=?", json({ ...cur, emailPending: addr, emailToken: sha256hex(token), emailTokenAt: now() }), user.id);
  return timetablePayload(user.id);
});

router.post("/api/push/subscribe", async (ctx) => {
  const user = requireUser(ctx);
  const b = await readJson(ctx.req);
  const endpoint = str(b.endpoint, 1000);
  const p256dh = str(b.keys?.p256dh, 200);
  const auth = str(b.keys?.auth, 100);
  if (!/^https:\/\//.test(endpoint) || !/^[A-Za-z0-9_-]{80,100}$/.test(p256dh) || !/^[A-Za-z0-9_-]{16,32}$/.test(auth)) throw new HttpError(400, "That notification subscription isn't valid.");
  if (db.get("SELECT COUNT(*) AS n FROM push_subs WHERE user_id=?", user.id).n >= 10) db.run("DELETE FROM push_subs WHERE endpoint=(SELECT endpoint FROM push_subs WHERE user_id=? ORDER BY created_at LIMIT 1)", user.id);
  db.run("INSERT OR REPLACE INTO push_subs (endpoint, user_id, p256dh, auth, created_at) VALUES (?,?,?,?,?)", endpoint, user.id, p256dh, auth, now());
  const cur = readNotify(userRow(user.id));
  db.run("UPDATE users SET notify=? WHERE id=?", json({ ...cur, push: true }), user.id);
  return timetablePayload(user.id);
});

router.post("/api/notify/test", async (ctx) => {
  const user = userRow(requireUser(ctx).id);
  const prefs = readNotify(user);
  if (!prefs.push && !prefs.email) throw new HttpError(400, "Turn on phone notifications or email reminders first.");
  const slot = db.get("SELECT * FROM study_slots WHERE user_id=? ORDER BY day, start LIMIT 1", user.id) || { id: "test", day: 1, start: "19:00", minutes: 45, focus: "This is a test reminder" };
  const result = await deliver(user, { ...slot, lead: prefs.lead });
  if (!result.push && !result.email) throw new HttpError(502, result.pushError || result.emailError || "Nothing could be sent. On iPhone, add the app to your Home Screen first.");
  return result;
});

router.get("/api/cron/reminders", async (ctx) => {
  if (!config.cronKey || ctx.url.searchParams.get("key") !== config.cronKey) throw new HttpError(404, "Not found.");
  // The same wake-up call also lets the AI carry on with any lessons it still has to write.
  let upgrades = 0;
  try { upgrades = queueUpgrades(); } catch { /* never block reminders */ }
  let nudges = 0;
  try { nudges = (await runNudges()).sent; } catch (e) { console.error("[nudges]", e); }
  let dailyBriefs = 0;
  try { dailyBriefs = (await (await import("./future.js")).runDailyBriefNotifications()).sent; } catch (e) { console.error("[daily briefs]", e); }
  let deen = 0;
  try { await (await import("./faith.js")).runFaithReminders(); } catch (e) { console.error("[faith]", e); }
  try { await (await import("./life/safe.js")).runSafe(); await (await import("./life/deals.js")).runDeals(); await (await import("./life/ajo.js")).runAjo(); } catch (e) { console.error("[life]", e); } // v2.96
  try { await (await import("./pro/learn.js")).runProReminders(); } catch (e) { console.error("[pro]", e); }
  try { deen = (await (await import("./deen.js")).runDeenReminders()).sent || 0; } catch (e) { console.error("[deen]", e); }
  let winback = 0; try { winback = (await runWinback()).sent || 0; } catch (e) { console.error("[winback]", e); }
  let routines = 0; try { routines = await (await import("./simrahNext.js")).runRoutines(); } catch { /* v2.64 optional */ }
  return { ...(await runReminders()), upgrades, nudges, dailyBriefs, deen, routines, winback };
});

/* ---------- plans ---------- */


router.post("/api/admin/users/:id/plan", async (ctx) => {
  requireAdmin(ctx);
  const b = await readJson(ctx.req);
  if (!PLAN_IDS.includes(b.plan)) throw new HttpError(400, "Choose a plan.");
  const months = Math.max(0, Math.min(36, Number(b.months) || 0));
  let until = b.plan === "free" || !months ? null : new Date(Date.now() + months * 30.44 * 86400_000).toISOString();
  // v1.63.1 or a specific end date: the plan runs to the end of that day (Nigeria, UTC+1)
  if (b.plan !== "free" && b.until != null && b.until !== "") {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(b.until));
    const t = m ? Date.UTC(+m[1], +m[2] - 1, +m[3], 22, 59, 59) : NaN;
    if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== String(b.until)) throw new HttpError(400, "Choose a valid date for the plan to end.");
    if (t <= Date.now()) throw new HttpError(400, "The end date must be after today.");
    if (t > Date.now() + 5 * 366 * 86400_000) throw new HttpError(400, "Choose an end date within five years.");
    until = new Date(t).toISOString();
  }
  const before = db.get("SELECT plan, plan_until FROM users WHERE id=?", ctx.params.id);
  if (!before) throw new HttpError(404, "No such learner.");
  db.run("UPDATE users SET plan=?, plan_until=? WHERE id=?", b.plan, until, ctx.params.id);
  // v1.17: the learner hears about an upgrade by email (not about a move back to Starter).
  const emailed = b.plan !== "free" && b.email !== false && (before.plan !== b.plan || before.plan_until !== until);
  if (emailed) sendPlanMail(ctx.params.id, b.plan, { until, by: "admin" });
  return { ok: true, plan: b.plan, until, emailed: emailed && mailEnabled() };
});

/* ---------- tutor ---------- */

router.get("/api/packs/:id/tutor", (ctx) => {
  const user = requireUser(ctx);
  const p = ownPack(user, ctx.params.id);
  return {
    ai: aiEnabled(),
    messages: db.all("SELECT role, content, citations, created_at FROM tutor_messages WHERE user_id=? AND pack_id=? ORDER BY id DESC LIMIT 60", user.id, p.id)
      .reverse().map((m) => ({ role: m.role, content: m.content, citations: parse(m.citations, []), at: m.created_at })),
  };
});

router.post("/api/packs/:id/tutor", async (ctx) => {
  if (!featureOn("tutor", ctx.user)) throw new HttpError(403, "The course tutor is switched off at the moment.");
  const user = requireUser(ctx);
  const p = ownPack(user, ctx.params.id);
  const b = await readJson(ctx.req);
  const question = str(b.question, 1000);
  if (question.length < 2) throw new HttpError(400, "Type a question.");
  const recent = db.get("SELECT COUNT(*) AS n FROM tutor_messages WHERE user_id=? AND role='user' AND created_at>?", user.id, new Date(Date.now() - 3600_000).toISOString()).n;
  if (recent >= 60) throw new HttpError(429, "That's a lot of questions this hour — take a short break and try again soon.");
  assertCanAsk(user);
  const topics = db.all("SELECT id, title, source_text FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord", p.id).map((t) => ({ ...t, paragraphs: t.source_text.split("\n\n") }));
  const history = db.all("SELECT role, content FROM tutor_messages WHERE user_id=? AND pack_id=? ORDER BY id DESC LIMIT 8", user.id, p.id).reverse();
  let answer;
  try {
    answer = await tutorAnswer({ question, topics, history, useAi: aiEnabled(), userId: user.id, courseTitle: p.title, student: studentBrief(user.id) });
  } catch (error) {
    throw new HttpError(502, "The AI tutor is unavailable right now. Please try again in a minute.", { detail: error.message });
  }
  quota.noteAsk(user.id);
  db.run("INSERT INTO tutor_messages (user_id, pack_id, role, content, created_at) VALUES (?,?,?,?,?)", user.id, p.id, "user", question, now());
  db.run("INSERT INTO tutor_messages (user_id, pack_id, role, content, citations, created_at) VALUES (?,?,?,?,?,?)", user.id, p.id, "assistant", answer.content, json(answer.citations), now());
  return { role: "assistant", content: answer.content, citations: answer.citations };
});

router.delete("/api/packs/:id/tutor", (ctx) => {
  const user = requireUser(ctx);
  const p = ownPack(user, ctx.params.id);
  db.run("DELETE FROM tutor_messages WHERE user_id=? AND pack_id=?", user.id, p.id);
  return { ok: true };
});

/* ---------- dashboard & plan ---------- */

router.get("/api/dashboard", (ctx) => {
  const user = requireUser(ctx);
  const totalXp = db.get("SELECT COALESCE(SUM(amount),0) AS x FROM xp_events WHERE user_id=?", user.id).x;
  const today = localDay();
  const todayXp = db.get("SELECT COALESCE(SUM(amount),0) AS x FROM xp_events WHERE user_id=? AND day=?", user.id, today).x;
  const start = addDays(today, -83);
  const days = new Map(db.all("SELECT day, SUM(amount) AS x FROM xp_events WHERE user_id=? AND day>=? GROUP BY day", user.id, start).map((r) => [r.day, r.x]));
  const heat = Array.from({ length: 84 }, (_, i) => {
    const d = addDays(start, i);
    return { day: d, xp: days.get(d) || 0 };
  });
  const packs = db.all("SELECT * FROM packs WHERE user_id=? ORDER BY updated_at DESC", user.id);
  const ready = packs.filter((p) => p.status === "ready");

  // Today's plan: due cards, the next lesson, and the weakest started topic to quiz.
  const plan = [];
  const due = dueCount(user.id, null);
  void due; // v2.47 flashcards are no longer part of the day's plan
  let examInfo = null;
  for (const p of ready) {
    const topics = db.all("SELECT id, title, ord FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord", p.id);
    const m = topicMastery(user.id, topics.map((t) => t.id));
    const next = topics.find((t) => !m.get(t.id).learned);
    const examDay = p.exam_date || user.exam_date || readProfile(user).examDate; // a professional's exam date comes from their profile
    let perDay = 1;
    if (examDay) {
      const left = Math.max(1, Math.round((Date.parse(examDay) - Date.parse(today)) / 86_400_000));
      const remaining = topics.filter((t) => !m.get(t.id).learned).length;
      perDay = Math.max(1, Math.ceil(remaining / left));
      if (!examInfo || Date.parse(examDay) < Date.parse(examInfo.date))
        examInfo = { date: examDay, daysLeft: left, pack: p.title, packId: p.id, remaining, perDay, readiness: topics.length ? Math.round([...m.values()].reduce((n, s) => n + s.score, 0) / topics.length) : 0 };
    }
    if (next && plan.filter((x) => x.kind === "learn").length < 2)
      plan.push({ kind: "learn", label: `Learn: ${next.title}`, topicId: next.id, pack: p.title, minutes: 6, perDay });
    const weak = topics.map((t) => ({ t, s: m.get(t.id) })).filter((x) => x.s.level === "learning" && x.s.attempts > 0).sort((a, b) => (a.s.accuracy ?? 0) - (b.s.accuracy ?? 0))[0];
    if (weak && !plan.some((x) => x.kind === "quiz"))
      plan.push({ kind: "quiz", label: `Strengthen: ${weak.t.title}`, packId: p.id, topicId: weak.t.id, minutes: 4 });
  }
  if (ready.length && !plan.some((x) => x.kind === "quiz")) plan.push({ kind: "speed", label: "Speed round — 60 seconds", packId: ready[0].id, minutes: 1 });
  // v1.32 on a hard day the learner can ask for a lighter plan: the two most useful things, nothing more.
  const mood = moodToday(user.id);
  if (mood?.lighter && plan.length > 2) plan.splice(2);

  const recentQuizzes = db.all("SELECT q.mode, q.score, q.total, q.finished_at, p.title FROM quiz_sessions q JOIN packs p ON p.id=q.pack_id WHERE q.user_id=? AND q.finished_at IS NOT NULL ORDER BY q.finished_at DESC LIMIT 5", user.id);
  return {
    coach: coachFor(user, ready, examInfo),
    nextSession: (() => {
      const u = db.get("SELECT timezone FROM users WHERE id=?", user.id);
      const slots = db.all("SELECT s.day, s.start, s.minutes, s.activity, p.title AS course FROM study_slots s LEFT JOIN packs p ON p.id=s.pack_id WHERE s.user_id=?", user.id).map((s) => ({ ...s, course: slotLabel(s, s.course) }));
      return slots.length ? nextSlot(slots, zoneOf(u)) : null;
    })(),
    user: auth.publicUser(user),
    xp: { total: totalXp, today: todayXp, goal: user.daily_goal, ...levelFor(totalXp) },
    streak: streak(user.id),
    heat,
    plan,
    mood,
    exam: examInfo,
    packs: packs.slice(0, 6).map((p) => packSummary(user, p)),
    recentQuizzes,
    masteryLevels: MASTERY,
    quota: quota.quotaPayload(user),
    // Achievements (just the counts and anything newly earned, to celebrate once), the latest study nudge,
    // unread notifications and the administrator's announcement.
    badges: null, // points, streaks and badges were taken out in 1.5
    nudge: freshNudge(user.id),
    unread: unreadCount(user.id),
    announcement: (({ on, ...a }) => (on ? a : null))(getAnnouncement()),
    planName: billingOn() ? planOf(user).name : null,
    // What the learner's very first course gave them — shown once, right after it is built.
    counts: { lessons: db.get("SELECT COUNT(*) AS n FROM topics t JOIN packs p ON p.id=t.pack_id WHERE p.user_id=? AND t.skipped=0", user.id).n, learned: db.get("SELECT COUNT(*) AS n FROM topic_progress WHERE user_id=? AND learned_at IS NOT NULL", user.id).n },
  };
});

/* ---------- weekly allowance (pilot) and requests for more ---------- */

router.get("/api/quota", (ctx) => quota.quotaPayload(requireUser(ctx)));
router.post("/api/quota/requests", async (ctx) => {
  const user = requireUser(ctx);
  const b = await readJson(ctx.req);
  const request = quota.createRequest(user, { kind: b.kind, amount: b.amount, reason: b.reason });
  return { request, ...quota.quotaPayload(user) };
});
/** The learner has now been shown the administrator's answers. */
router.post("/api/quota/seen", (ctx) => {
  quota.markSeen(requireUser(ctx));
  return { ok: true };
});

router.get("/api/admin/quota", (ctx) => {
  requireAdmin(ctx);
  return quota.adminQuota();
});
router.put("/api/admin/quota/defaults", async (ctx) => {
  const admin = requireAdmin(ctx);
  const b = await readJson(ctx.req);
  let saved;
  try { saved = saveAllowances({ courses: b.courses, solves: b.solves, assistantDay: b.assistantDay, past: b.past, deenDay: b.deenDay }); } catch (e) { throw new HttpError(400, e.message); }
  adminLog(admin, "allowance-defaults", null, `courses=${saved.courses} solves=${saved.solves} questions/day=${saved.assistantDay} past/week=${saved.past} deen/day=${saved.deenDay}`);
  return quota.adminQuota();
});
router.post("/api/admin/quota/requests/:id", async (ctx) => {
  const admin = requireAdmin(ctx);
  const b = await readJson(ctx.req);
  const r = quota.decideRequest(admin, ctx.params.id, { action: b.action, amount: b.amount, mode: b.mode, note: b.note });
  adminLog(admin, r.status === "approved" ? "allowance-approve" : "allowance-decline", r.user_id, r.status === "approved" ? `${r.kind} +${r.granted} ${r.mode}` : r.kind);
  return quota.adminQuota();
});
router.put("/api/admin/users/:id/quota", async (ctx) => {
  const admin = requireAdmin(ctx);
  const b = await readJson(ctx.req);
  const q = quota.setUserQuota(ctx.params.id, { weekly: b.weekly || {}, extra: b.extra || {} });
  adminLog(admin, "allowance-set", ctx.params.id, `weekly=${JSON.stringify(q.weekly)} extra=${JSON.stringify(q.extra)}`);
  return quota.adminQuota();
});
/** v1.44 "I've paid the provider": the AI cost starts again from zero (the call records are kept). */
router.post("/api/admin/ai-usage/paid", async (ctx) => {
  const admin = requireAdmin(ctx);
  const b = await readJson(ctx.req);
  const moneyField = (value, label) => {
    if (value == null || value === "") return null;
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0 || n > 1_000_000_000_000) throw new HttpError(400, `${label} must be a valid amount in naira.`);
    return Math.round(n * 100) / 100;
  };
  const invoiceDate = b.invoiceDate ? str(b.invoiceDate, 10) : "";
  if (invoiceDate && !isDay(invoiceDate)) throw new HttpError(400, "Enter a valid receipt date.");
  const pay = markPaid({ by: admin.name, note: str(b.note, 200), amountNgn: moneyField(b.amountNgn, "Amount paid"),
    provider: str(b.provider, 60), invoiceDate, reference: str(b.reference, 100),
    subtotalNgn: moneyField(b.subtotalNgn, "Subtotal"), taxNgn: moneyField(b.taxNgn, "Tax") });
  setFlag("budgetAlert", null);
  adminLog(admin, "ai-paid", null, `AI cost cleared: ₦${pay.ngn.toLocaleString("en-NG")} estimated (${pay.calls} calls)${pay.paidNgn ? `, ₦${pay.paidNgn.toLocaleString("en-NG")} paid` : ""}${pay.reference ? `, receipt ${pay.reference}` : ""}${pay.note ? `: ${pay.note}` : ""}`);
  return budgetStatus();
});
router.post("/api/admin/ai-usage/paid/undo", (ctx) => {
  const admin = requireAdmin(ctx);
  const last = undoPaid();
  if (!last) throw new HttpError(400, "There is no payment to take back.");
  adminLog(admin, "ai-paid-undo", null, `Payment of ${last.at.slice(0, 10)} taken back`);
  return budgetStatus();
});
/** v1.44 saved AI answers: on or off, how long they're kept, tasks never saved, and clearing them. */
router.put("/api/admin/ai-cache", async (ctx) => {
  const admin = requireAdmin(ctx);
  const b = await readJson(ctx.req);
  const s = saveCacheSettings({ on: b.on, days: b.days, webHours: b.webHours, never: b.never });
  adminLog(admin, "ai-cache", null, `${s.on ? "on" : "off"}, ${s.days} days, web ${s.webHours} h, never: ${s.never.join(", ")}`);
  return { ...budgetStatus(), neverDefault: NEVER_DEFAULT };
});
/** v1.45 ways to spend less (all off by default): tasks sent to the fast model, and lighter web searches. */
router.put("/api/admin/ai-savings", async (ctx) => {
  const admin = requireAdmin(ctx);
  const b = await readJson(ctx.req);
  const s = saveSavings({ fastFor: b.fastFor, webDepth: b.webDepth });
  adminLog(admin, "ai-savings", null, `fast model for: ${s.fastFor.join(", ") || "none"}; web searches: ${s.webDepth}`);
  return budgetStatus();
});
router.post("/api/admin/ai-cache/clear", async (ctx) => {
  const admin = requireAdmin(ctx);
  const b = await readJson(ctx.req);
  const n = clearCache(b.purpose ? str(b.purpose, 40) : null);
  adminLog(admin, "ai-cache-clear", null, `${n} saved answers cleared${b.purpose ? ` (${b.purpose})` : ""}`);
  return { cleared: n, ...budgetStatus() };
});
/** Settles the AI calls logged under other providers (say, a free trial on another service) so they stop counting as owed to
 *  the current provider. Nothing is deleted: every call, its tokens and its cost stay in each learner's own usage history. */
router.post("/api/admin/ai-usage/clear-others", (ctx) => {
  const admin = requireAdmin(ctx);
  if (!config.ai.provider) throw new HttpError(400, "No AI provider is set up, so there is nothing to keep.");
  const r = db.run("UPDATE ai_usage SET settled=1 WHERE provider<>? AND settled=0", config.ai.provider);
  resetBudgetCache();
  setFlag("budgetAlert", null);
  adminLog(admin, "ai-usage-clear", null, `${r.changes ?? 0} calls from other providers settled (history kept); ${config.ai.provider} is now the one counted`);
  return budgetStatus();
});
router.put("/api/admin/budget", async (ctx) => {
  const admin = requireAdmin(ctx);
  const b = await readJson(ctx.req);
  // A cap counts money, so it needs a price: without one it would never be reached and would only look like protection.
  if (Number(b.monthlyNgn) > 0 && !canCap()) throw new HttpError(400, `No price is known for the model in use (${config.ai.model || "none"}), so a cap cannot work yet. Set AI_PRICE_INPUT and AI_PRICE_OUTPUT (US dollars per million tokens) in the app's environment, then set the cap.`);
  try {
    // v1.30: rateAuto true follows today's rate; false keeps the figure typed.
    if (b.rateAuto !== undefined) saveUsdNgnAuto(b.rateAuto);
    if (b.rate !== undefined && b.rateAuto !== true) saveUsdNgn(b.rate);
    if (b.monthlyNgn !== undefined) saveAiBudget(b.monthlyNgn);
    if (b.groundingUsdPer1000 !== undefined) saveAiGroundingRate(b.groundingUsdPer1000);
  } catch (e) { throw new HttpError(400, e.message); }
  if (b.rateAuto === true) await import("./fxRate.js").then((m) => m.refreshFx({ force: true }));
  resetBudgetCache();
  if (b.monthlyNgn !== undefined) setFlag("budgetAlert", null);
  adminLog(admin, "ai-budget", null, `₦${getAiBudget().toLocaleString("en-NG")} a month at ₦${getUsdNgn()} to the dollar; Meta grounding $${getAiGroundingRate()} per 1,000 searches`);
  return budgetStatus();
});

/** Short, personal nudges from the companion — computed from the learner's own results, no AI cost. */
function coachFor(user, readyPacks, exam) {
  const prof = readProfile(user);
  const first = String(user.name).split(" ")[0];
  const weak = [];
  const strong = [];
  for (const p of readyPacks) {
    const topics = db.all("SELECT id, title FROM topics WHERE pack_id=? AND skipped=0", p.id);
    const m = topicMastery(user.id, topics.map((t) => t.id));
    for (const t of topics) {
      const s = m.get(t.id);
      if (s.attempts >= 3 && s.accuracy != null) (s.accuracy < 0.6 ? weak : s.accuracy >= 0.85 ? strong : []).push({ topicId: t.id, packId: p.id, title: t.title, accuracy: Math.round(s.accuracy * 100) });
    }
  }
  weak.sort((a, b) => a.accuracy - b.accuracy);
  strong.sort((a, b) => b.accuracy - a.accuracy);
  let message;
  if (!readyPacks.length) message = prof.programme ? `Upload a module for ${prof.programme} and I'll turn it into lessons we can work through together.` : "Upload a module or your notes and I'll turn them into lessons we can work through together.";
  else if (weak.length) message = `${first}, "${weak[0].title}" is where you're losing marks (${weak[0].accuracy}% right). Let's fix that first — I'll explain it a different way.`;
  else if (exam && exam.daysLeft <= 14) message = `${exam.daysLeft} days to your exam. Mix a speed round with the lessons you haven't opened yet.`;
  else if (strong.length) message = `You're strong on "${strong[0].title}". Try teaching it to someone — explaining is the best test of understanding.`;
  else message = prof.weaknesses?.length ? `Today let's look at ${prof.weaknesses[0]} — you said it's a tough one, so we'll go slowly.` : "Learn one lesson, then try to explain it in your own words. That's how it sticks.";
  return { message, weak: weak.slice(0, 3), strong: strong.slice(0, 3) };
}

/* ---------- past questions ---------- */

const pastSet = (r) => ({ id: r.id, kind: r.kind, title: r.title, hint: r.hint, status: r.status, error: r.error, note: r.note, sources: parse(r.sources, []), count: r.count, createdAt: r.created_at });

router.get("/api/packs/:id/past", (ctx) => {
  const user = requireUser(ctx);
  const p = ownPack(user, ctx.params.id);
  const sets = db.all("SELECT * FROM past_sets WHERE pack_id=? ORDER BY created_at DESC", p.id);
  const types = Object.fromEntries(db.all("SELECT type, COUNT(*) AS n FROM questions WHERE pack_id=? AND origin IN ('past','web') GROUP BY type", p.id).map((r) => [r.type, r.n]));
  const prof = readProfile(user);
  return {
    packId: p.id, title: p.title, ready: p.status === "ready" && !!db.get("SELECT 1 FROM topics WHERE pack_id=? AND skipped=0", p.id),
    ai: aiEnabled(), web: webSearchEnabled(),
    total: Object.values(types).reduce((n, x) => n + x, 0),
    written: (types.short || 0) + (types.scenario || 0) + (types.essay || 0),
    hint: [prof.certification, prof.stage, prof.awardingBody].filter(Boolean).join(" · ") || [prof.institution, prof.programme, prof.level].filter(Boolean).join(" · "),
    sets: sets.map(pastSet),
  };
});

/** Upload a past question paper (PDF, Word, PowerPoint, text or a photo). The AI pulls out the questions and works out the answers. */
router.put("/api/packs/:id/past/file", async (ctx) => {
  const user = requireUser(ctx);
  if (!featureOn("pastQuestions", user)) throw new HttpError(403, "Past questions are switched off at the moment.");
  const p = ownPack(user, ctx.params.id);
  // v2.44 no AI check: Simrah's own engine reads the paper; the AI only fills in answers the paper doesn't give.
  if (!db.get("SELECT 1 FROM topics WHERE pack_id=? AND skipped=0", p.id)) throw new HttpError(409, "Build this course's lessons first, then add past questions.");
  if (db.get("SELECT COUNT(*) AS n FROM past_sets WHERE pack_id=?", p.id).n >= 40) throw new HttpError(400, "This course already has 40 sets of past questions. Remove one first.");
  const filename = str(ctx.url.searchParams.get("name"), 180).replace(/[\\/:*?"<>|\x00-\x1f]/g, "_") || "past-paper";
  mkdirSync(uploadsDir(), { recursive: true, mode: 0o700 });
  const id = "ps_" + randomUUID();
  const path = resolve(uploadsDir(), id);
  await saveBody(ctx.req, path, config.maxUploadMb * 1048576);
  const head = Buffer.alloc(16);
  const fd = openSync(path, "r");
  readSync(fd, head, 0, 16, 0);
  closeSync(fd);
  const kind = detectKind(filename, head);
  if (!kind || kind.kind === "audio" || kind.kind === "legacy") {
    await rm(path, { force: true });
    throw new HttpError(415, "Upload the past paper as a PDF, Word (.docx), PowerPoint (.pptx), text file or a photo.");
  }
  if (kind.kind === "image") {
    try { assertCanUploadMedia(user, "image"); } catch (e) { await rm(path, { force: true }); throw e; }
  }
  // Reading a paper and working out its answers is AI work: it is within the month's budget and the week's allowance.
  try { assertBudget(); quota.takePast(user, id); } catch (e) { await rm(path, { force: true }); throw e; }
  db.run("INSERT INTO past_sets (id, pack_id, user_id, kind, title, status, stored_path, filename, file_kind, mime, created_at) VALUES (?,?,?,'upload',?,'queued',?,?,?,?,?)",
    id, p.id, user.id, filename.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 140) || "Past paper", path, filename, kind.kind, kind.mime, now());
  enqueuePast(p.id, id, user.id);
  return pastSet(db.get("SELECT * FROM past_sets WHERE id=?", id));
});

/** Let the AI search the web for past papers for this course and build practice questions in their style. */
router.post("/api/packs/:id/past/search", async (ctx) => {
  const user = requireUser(ctx);
  const p = ownPack(user, ctx.params.id);
  if (!featureOn("pastQuestions", user)) throw new HttpError(403, "Past questions are switched off at the moment.");
  const b = await readJson(ctx.req);
  const hint = str(b.hint, 160);
  // v2.44 the same course and exam found before (by anyone, any institution): reused free, with no web search,
  // no AI and nothing taken from the learner's allowance.
  const known = !!lookupPast(p.title, hint);
  if (!known && !webSearchEnabled()) throw new HttpError(400, aiEnabled() ? "Searching the web for past questions needs the Gemini, Anthropic or Meta AI engine." : "This needs the AI engine, which isn't switched on yet.");
  if (!db.get("SELECT 1 FROM topics WHERE pack_id=? AND skipped=0", p.id)) throw new HttpError(409, "Build this course's lessons first, then add past questions.");
  if (db.get("SELECT 1 FROM past_sets WHERE pack_id=? AND kind='web' AND status IN ('queued','working')", p.id)) throw new HttpError(409, "A search is already running for this course.");
  const today = db.get("SELECT COUNT(*) AS n FROM past_sets WHERE user_id=? AND kind='web' AND created_at>?", user.id, new Date(Date.now() - 86400_000).toISOString()).n;
  if (!known && today >= 8) throw new HttpError(429, "That's enough searching for one day — practise the questions you have, and search again tomorrow.");
  const id = "ps_" + randomUUID();
  if (!known) { assertBudget(); quota.takePast(user, id); }
  db.run("INSERT INTO past_sets (id, pack_id, user_id, kind, title, hint, status, created_at) VALUES (?,?,?,'web',?,?,'queued',?)", id, p.id, user.id, `Past-paper practice: ${hint || p.title}`.slice(0, 140), hint || null, now());
  enqueuePast(p.id, id, user.id);
  return pastSet(db.get("SELECT * FROM past_sets WHERE id=?", id));
});

router.delete("/api/packs/:id/past/:setId", async (ctx) => {
  const user = requireUser(ctx);
  const p = ownPack(user, ctx.params.id);
  const set = db.get("SELECT * FROM past_sets WHERE id=? AND pack_id=?", ctx.params.setId, p.id);
  if (!set) throw new HttpError(404, "Not found.");
  db.tx(() => {
    for (const q of db.all("SELECT id, meta FROM questions WHERE pack_id=? AND origin IN ('past','web')", p.id)) {
      if (parse(q.meta, {})?.setId !== set.id) continue;
      db.run("DELETE FROM attempts WHERE question_id=?", q.id);
      db.run("DELETE FROM questions WHERE id=?", q.id);
    }
    db.run("UPDATE jobs SET status='cancelled', message='Removed', updated_at=? WHERE ref=? AND status IN ('queued','running','paused')", now(), set.id);
    db.run("DELETE FROM past_sets WHERE id=?", set.id);
  });
  if (set.stored_path) await rm(set.stored_path, { force: true });
  return { ok: true };
});

/* ---------- Quick Solve: snap, upload or type any question ---------- */

const solvePublic = (r, full = true) => ({
  id: r.id, question: r.question, subject: r.subject, answer: r.answer, mode: r.mode || "steps", hadImage: !!r.had_image, createdAt: r.created_at,
  ...(full ? { solution: r.solution, ...(parse(r.extra, {}) || {}), thread: parse(r.thread, []) } : {}),
});

router.get("/api/solve", (ctx) => {
  const user = requireUser(ctx);
  const q = quota.limited(user) ? quota.quotaPayload(user) : null;
  return {
    ai: aiEnabled(),
    on: featureOn("quickSolve", user),
    share: featureOn("share", user),
    modes: Object.keys(SOLVE_MODES),
    left: q ? q.solves.left : null,
    // The allowance is per week in the pilot and per month on a plan; a learner can ask for more.
    quota: q,
    recent: db.all("SELECT id, question, subject, answer, mode, had_image, created_at FROM solves WHERE user_id=? ORDER BY created_at DESC LIMIT 30", user.id).map((r) => solvePublic(r, false)),
  };
});

router.post("/api/solve", async (ctx) => {
  const user = requireUser(ctx);
  if (!aiEnabled()) throw new HttpError(400, "Quick Solve uses the AI engine, which isn't switched on yet.");
  const b = await readJson(ctx.req, 7 * 1048576);
  const question = str(b.question, 6000);
  let file = null;
  if (b.file) {
    const m = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(String(b.file));
    if (!m) throw new HttpError(400, "Send a photo (JPG or PNG) or a PDF of the question.");
    if (m[2].length > 6.5 * 1048576) throw new HttpError(413, "That file is too large. Take a closer photo of just the question.");
    file = { mime: m[1], data: m[2] };
  }
  if (!file && question.length < 3) throw new HttpError(400, "Type your question, or add a photo of it.");
  const { row, reused, weekly } = await runSolve(user, { question, file, mode: b.mode }, { assertBudget });
  if (!reused) awardXp(user.id, 2, "solve");
  return { ...solvePublic(row), ...(weekly ? { quota: quota.allowance(user).solves } : {}) };
});

function ownSolve(user, id) {
  const r = db.get("SELECT * FROM solves WHERE id=? AND user_id=?", id, user.id);
  if (!r) throw new HttpError(404, "Not found.");
  return r;
}
router.get("/api/solve/:id", (ctx) => solvePublic(ownSolve(requireUser(ctx), ctx.params.id)));

router.post("/api/solve/:id/follow", async (ctx) => {
  const user = requireUser(ctx);
  const r = ownSolve(user, ctx.params.id);
  if (!aiEnabled()) throw new HttpError(400, "Quick Solve uses the AI engine, which isn't switched on yet.");
  if (!featureOn("quickSolve", user)) throw new HttpError(403, "Quick Solve is switched off at the moment.");
  const b = await readJson(ctx.req);
  const message = str(b.message, 2000);
  if (message.length < 2) throw new HttpError(400, "Type your follow-up question.");
  const thread = parse(r.thread, []);
  if (thread.length >= 40) throw new HttpError(400, "This thread is getting long — start a new question.");
  assertCanAsk(user);
  let reply;
  try {
    reply = await solveFollowUp({ solve: r, thread, message, student: studentBrief(user.id), userId: user.id });
  } catch (error) {
    throw new HttpError(502, "Simrah couldn't answer just now. Please try again in a moment.", { detail: error.message });
  }
  quota.noteAsk(user.id); // a follow-up is a question to the companion like any other
  thread.push({ role: "user", content: message }, { role: "assistant", content: reply });
  db.run("UPDATE solves SET thread=? WHERE id=?", json(thread), r.id);
  return { role: "assistant", content: reply };
});

router.delete("/api/solve/:id", (ctx) => {
  const user = requireUser(ctx);
  db.run("DELETE FROM solves WHERE id=? AND user_id=?", ctx.params.id, user.id);
  return { ok: true };
});

/* ---------- offline: a whole course in one download, and syncing what was done offline ---------- */

/**
 * Everything needed to study a course with no connection: the course page, every lesson, the original text,
 * all questions WITH their answers (so the app can mark offline) and the flashcards. It is the learner's own
 * material, so there is nothing to hide from them.
 */
router.get("/api/packs/:id/offline", (ctx) => {
  const user = requireUser(ctx);
  const p = ownPack(user, ctx.params.id);
  const rows = db.all("SELECT * FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord", p.id);
  const mastery = topicMastery(user.id, rows.map((t) => t.id));
  const topics = {};
  const sources = {};
  for (const t of rows) {
    topics[t.id] = topicPayload(user, t, p.title);
    sources[t.id] = { title: t.title, text: t.source_text.length > 60000 ? t.source_text.slice(0, 60000) + "\n\n…" : t.source_text };
  }
  const key = (q) => ({ ...publicQuestion(q), key: { answer: q.answer, ...reveal(q), ...(isWritten(q) ? { marks: parse(q.options)?.marks || 1 } : {}) } });
  return {
    savedAt: now(), packId: p.id, updatedAt: p.updated_at,
    pack: {
      ...packSummary(user, p), job: null, canSplit: false, sources: [], skipped: [], offlineCopy: true,
      ai: { enabled: false, waiting: 0, upgrading: false },
      questions: null,
      topics: rows.map((t) => ({ id: t.id, title: t.title, summary: t.summary, words: t.word_count, minutes: Math.max(2, Math.round(t.word_count / 120)), engine: t.engine, mastery: mastery.get(t.id) })),
    },
    topics, sources,
    questions: db.all("SELECT * FROM questions WHERE pack_id=?", p.id).filter((q) => topics[q.topic_id]).map(key),
    cards: db.all("SELECT c.id, c.front, c.back, c.kind, c.topic_id, c.due_at, t.title AS topic FROM cards c JOIN topics t ON t.id=c.topic_id WHERE c.pack_id=? AND c.user_id=? AND c.suspended=0 ORDER BY t.ord, c.created_at", p.id, user.id)
      .map((c) => ({ id: c.id, front: c.front, back: c.back, kind: c.kind, topicId: c.topic_id, topic: c.topic, dueAt: c.due_at })),
  };
});

/** Replays what the learner did while offline: lesson steps, answers and flashcard grades, in order. */
router.post("/api/sync", async (ctx) => {
  const user = requireUser(ctx);
  const b = await readJson(ctx.req, 2 * 1048576);
  const events = Array.isArray(b.events) ? b.events.slice(0, 500) : [];
  let applied = 0, xp = 0;
  for (const e of events) {
    try {
      // The time it really happened (not more than 30 days ago, never in the future).
      const t = Date.parse(e.at);
      const at = new Date(Number.isFinite(t) ? Math.min(Date.now(), Math.max(Date.now() - 30 * 86400_000, t)) : Date.now());
      if (e.type === "bite") xp += recordBite(user, ownTopic(user, String(e.topicId)), Number(e.index)).xp;
      else if (e.type === "card") xp += recordCard(user, String(e.cardId), e.grade, at).xp;
      else if (e.type === "answer") {
        const q = ownQuestion(user, e.questionId);
        // Offline answers were already marked on the device; they are marked again here without the AI, for the record.
        const g = await gradeAnswer(q, e.answer, user, { useAi: false });
        const mode = ["check", "quiz", "speed", "exam"].includes(e.mode) ? e.mode : "quiz";
        recordAttempt(user, q, g, mode, null, at.toISOString());
        xp += awardXp(user.id, answerXp(q, g, XP[mode] || XP.quiz), mode);
      } else if (e.type === "bookRead") textBookProgress(user, String(e.bookId || ""), String(e.sectionId || ""));
      else continue;
      applied++;
    } catch { /* a lesson or card that no longer exists: skip it */ }
  }
  return { applied, xp };
});

/* ---------- insights and the study record ---------- */

/** Active study minutes per day: bursts of activity, where gaps of up to six minutes count as still studying. */
function studyMinutes(userId, sinceIso) {
  const stamps = [
    ...db.all("SELECT created_at AS t FROM xp_events WHERE user_id=? AND created_at>=?", userId, sinceIso),
    ...db.all("SELECT created_at AS t FROM attempts WHERE user_id=? AND created_at>=?", userId, sinceIso),
  ].map((r) => Date.parse(r.t)).filter(Number.isFinite).sort((a, b) => a - b);
  const days = new Map();
  // v1.32 a focus session counts in full; anything done during it is already inside those minutes.
  const focus = focusSessions(userId, sinceIso);
  for (const f of focus) { const day = localDay(new Date(f.start)); days.set(day, (days.get(day) || 0) + f.minutes); }
  let prev = null;
  for (const t of stamps) {
    if (focus.some((f) => t >= f.start && t < f.end)) continue;
    const gap = prev == null ? Infinity : t - prev;
    const add = gap <= 6 * 60_000 ? gap / 60_000 : 1; // an isolated action counts as one minute
    const day = localDay(new Date(t));
    days.set(day, (days.get(day) || 0) + add);
    prev = t;
  }
  return days;
}

router.get("/api/insights", (ctx) => {
  const user = requireUser(ctx);
  const today = localDay();
  const since = new Date(Date.now() - 56 * 86400_000).toISOString();
  const rows = db.all("SELECT a.correct, a.score, a.created_at, q.type, q.difficulty, q.origin FROM attempts a LEFT JOIN questions q ON q.id=a.question_id WHERE a.user_id=? AND a.created_at>=?", user.id, since);
  const credit = (r) => (r.score == null ? r.correct : r.score);
  const group = (keyOf, labels) => {
    const m = new Map();
    for (const r of rows) {
      const k = keyOf(r);
      if (k == null) continue;
      const e = m.get(k) || { n: 0, c: 0 };
      e.n++; e.c += credit(r);
      m.set(k, e);
    }
    return labels.map(([k, label]) => ({ key: k, label, answered: m.get(k)?.n || 0, accuracy: m.get(k)?.n ? Math.round((m.get(k).c / m.get(k).n) * 100) : null }));
  };
  // Eight weeks, oldest first; each starts on a Monday in the app's timezone.
  const monday = (day) => addDays(day, -((new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7));
  const thisWeek = monday(today);
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(thisWeek, -7 * (7 - i)));
  const minutes = studyMinutes(user.id, since);
  const byWeek = group((r) => monday(localDay(new Date(r.created_at))), weeks.map((w) => [w, w])).map((w) => ({
    week: w.key, answered: w.answered, accuracy: w.accuracy,
    minutes: Math.round(Array.from({ length: 7 }, (_, d) => minutes.get(addDays(w.key, d)) || 0).reduce((a, x) => a + x, 0)),
  }));
  const packs = db.all("SELECT * FROM packs WHERE user_id=? AND status='ready' ORDER BY updated_at DESC", user.id);
  const weak = [];
  const courses = packs.map((p) => {
    const topics = db.all("SELECT id, title FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord", p.id);
    const m = topicMastery(user.id, topics.map((t) => t.id));
    const vals = [...m.values()];
    for (const t of topics) {
      const s = m.get(t.id);
      if (s.attempts >= 3) weak.push({ topicId: t.id, packId: p.id, title: t.title, course: p.title, accuracy: Math.round(s.accuracy * 100), attempts: s.attempts });
    }
    const tested = vals.filter((v) => v.attempts > 0);
    const examDay = p.exam_date || user.exam_date || readProfile(user).examDate || null;
    return {
      id: p.id, title: p.title, lessons: topics.length,
      covered: topics.length ? Math.round((vals.filter((v) => v.learned).length / topics.length) * 100) : 0,
      accuracy: tested.length ? Math.round((tested.reduce((n, v) => n + v.accuracy, 0) / tested.length) * 100) : null,
      readiness: topics.length ? Math.round(vals.reduce((n, v) => n + v.score, 0) / topics.length) : 0,
      mastered: vals.filter((v) => v.level === "mastered").length,
      examDate: examDay, daysLeft: examDay ? Math.max(0, Math.round((Date.parse(examDay) - Date.parse(today)) / 86_400_000)) : null,
      due: dueCount(user.id, p.id),
    };
  });
  weak.sort((a, b) => a.accuracy - b.accuracy);
  const weekMinutes = Math.round(Array.from({ length: 7 }, (_, d) => minutes.get(addDays(thisWeek, d)) || 0).reduce((a, x) => a + x, 0));
  const prof = readProfile(user);
  return {
    role: learnerType(prof) || "university",
    totals: {
      answered: db.get("SELECT COUNT(*) AS n FROM attempts WHERE user_id=?", user.id).n,
      lessons: db.get("SELECT COUNT(*) AS n FROM topic_progress WHERE user_id=? AND learned_at IS NOT NULL", user.id).n,
      cards: db.get("SELECT COUNT(*) AS n FROM xp_events WHERE user_id=? AND reason='card'", user.id).n,
      weekMinutes, targetMinutes: (prof.studyHours || 0) * 60 || null,
      accuracy: rows.length ? Math.round((rows.reduce((n, r) => n + credit(r), 0) / rows.length) * 100) : null,
    },
    weeks: byWeek,
    byDifficulty: group((r) => r.difficulty, [[1, "Recall"], [2, "Understanding"], [3, "Application"]]),
    byType: group((r) => (r.type == null ? null : WRITTEN.includes(r.type) ? "written" : r.type === "fill" ? "fill" : "objective"), [["objective", "Multiple choice"], ["fill", "Fill in the blank"], ["written", "Written answers"]]),
    past: group((r) => (r.origin === "past" || r.origin === "web" ? "past" : null), [["past", "Past questions"]])[0],
    weakest: weak.filter((w) => w.accuracy < 70).slice(0, 6),
    strongest: weak.filter((w) => w.accuracy >= 85).reverse().slice(0, 4),
    courses,
    streak: streak(user.id),
  };
});

/** A dated record of study activity (for a CPD log, a sponsor or simply to see the hours). */
function studyRecord(user, days) {
  const today = localDay();
  const start = addDays(today, -(days - 1));
  const sinceIso = new Date(Date.parse(start + "T00:00:00Z") - 14 * 3600_000).toISOString();
  const minutes = studyMinutes(user.id, sinceIso);
  const tally = (list) => { const m = new Map(); for (const r of list) { const d = localDay(new Date(r.t)); m.set(d, (m.get(d) || 0) + 1); } return m; };
  const answered = tally(db.all("SELECT created_at AS t FROM attempts WHERE user_id=? AND created_at>=?", user.id, sinceIso));
  const lessons = tally(db.all("SELECT learned_at AS t FROM topic_progress WHERE user_id=? AND learned_at>=?", user.id, sinceIso));
  const cards = tally(db.all("SELECT created_at AS t FROM xp_events WHERE user_id=? AND reason='card' AND created_at>=?", user.id, sinceIso));
  const courses = new Map();
  for (const r of db.all("SELECT a.created_at AS t, p.title FROM attempts a JOIN packs p ON p.id=a.pack_id WHERE a.user_id=? AND a.created_at>=? UNION ALL SELECT tp.last_seen_at AS t, p.title FROM topic_progress tp JOIN packs p ON p.id=tp.pack_id WHERE tp.user_id=? AND tp.last_seen_at>=?", user.id, sinceIso, user.id, sinceIso)) {
    const d = localDay(new Date(r.t));
    if (!courses.has(d)) courses.set(d, new Set());
    courses.get(d).add(r.title);
  }
  const rows = [];
  for (let i = 0; i < days; i++) {
    const day = addDays(today, -i);
    const mins = Math.round(minutes.get(day) || 0);
    if (!mins && !answered.get(day) && !lessons.get(day) && !cards.get(day)) continue;
    rows.push({ day, minutes: Math.max(mins, 1), lessons: lessons.get(day) || 0, questions: answered.get(day) || 0, cards: cards.get(day) || 0, courses: [...(courses.get(day) || [])] });
  }
  const sum = (k) => rows.reduce((n, r) => n + r[k], 0);
  return { from: start, to: today, sinceIso, days: rows, totals: { minutes: sum("minutes"), lessons: sum("lessons"), questions: sum("questions"), cards: sum("cards"), activeDays: rows.length } };
}

/**
 * What the printed report adds to the day-by-day log: who it is for, each course's share of the work, the
 * share of marks earned, and study time grouped for a chart (by week for shorter periods, by month for longer).
 */
function recordReport(user, rec, days) {
  const prof = readProfile(user);
  const pro = isWorking(prof);
  const since = rec.sinceIso;
  const acc = db.get("SELECT COUNT(*) AS n, AVG(COALESCE(score, correct)) AS a FROM attempts WHERE user_id=? AND created_at>=?", user.id, since);
  const courses = db.all("SELECT id, title FROM packs WHERE user_id=? AND status='ready' ORDER BY title", user.id).map((p) => {
    const a = db.get("SELECT COUNT(*) AS n, AVG(COALESCE(score, correct)) AS a FROM attempts WHERE user_id=? AND pack_id=? AND created_at>=?", user.id, p.id, since);
    return {
      title: p.title,
      lessons: db.get("SELECT COUNT(*) AS n FROM topic_progress tp JOIN topics t ON t.id=tp.topic_id WHERE tp.user_id=? AND tp.pack_id=? AND t.skipped=0 AND tp.learned_at>=?", user.id, p.id, since).n,
      lessonsEver: db.get("SELECT COUNT(*) AS n FROM topic_progress tp JOIN topics t ON t.id=tp.topic_id WHERE tp.user_id=? AND tp.pack_id=? AND t.skipped=0 AND tp.learned_at IS NOT NULL", user.id, p.id).n,
      lessonsTotal: db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0", p.id).n,
      questions: a.n,
      accuracy: a.n ? Math.round(a.a * 100) : null,
    };
  }).filter((c) => c.lessons || c.questions);
  // Study time for the chart: weeks (Monday first) up to 90 days, calendar months beyond that.
  const byDay = new Map(rec.days.map((d) => [d.day, d.minutes]));
  const byMonth = days > 90;
  const monday = (day) => addDays(day, -((new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7));
  const keyOf = (day) => (byMonth ? day.slice(0, 7) : monday(day));
  const buckets = new Map();
  for (let i = days - 1; i >= 0; i--) {
    const day = addDays(rec.to, -i);
    const k = keyOf(day);
    buckets.set(k, (buckets.get(k) || 0) + (byDay.get(day) || 0));
  }
  const fmt = (iso, opts) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...opts }).format(new Date(iso + (iso.length === 7 ? "-01" : "") + "T12:00:00Z"));
  const series = [...buckets].map(([k, minutes], i) => byMonth
    // The first month and each January carry the year, so two Octobers a year apart cannot be confused.
    ? { label: fmt(k, { month: "short" }) + (i === 0 || k.endsWith("-01") ? ` ’${k.slice(2, 4)}` : ""), long: fmt(k, { month: "long", year: "numeric" }), minutes }
    : { label: fmt(k, { day: "numeric", month: "short" }), long: `Week of ${fmt(k, { day: "numeric", month: "long", year: "numeric" })}`, minutes });
  const contact = getContact();
  return {
    learner: {
      name: user.name, email: user.email, avatarUrl: auth.publicUser(user).avatarUrl, professional: pro,
      // What they are studying, where, and at what stage: whichever of these the learner has filled in.
      lines: (learnerType(prof) === "professional" ? [prof.certification || prof.track, prof.awardingBody, prof.stage]
        : learnerType(prof) === "secondary" ? [prof.schoolClass, prof.institution, prof.exams?.join(", ")]
        : learnerType(prof) === "both" ? [prof.programme, prof.institution, prof.jobTitle && `${prof.jobTitle}${prof.employer ? `, ${prof.employer}` : ""}`]
        : [prof.programme, prof.institution, prof.level]).filter(Boolean),
      since: user.created_at,
    },
    // A reference to quote when the record is shown to someone; it identifies the learner and the period, nothing more.
    reference: `LWS-${rec.to.replaceAll("-", "")}-${sha256hex(`${user.id}:${rec.from}:${rec.to}`).slice(0, 6).toUpperCase()}`,
    issuedAt: now(),
    accuracy: acc.n ? Math.round(acc.a * 100) : null,
    streak: streak(user.id),
    courses,
    series,
    seriesBy: byMonth ? "month" : "week",
    site: (config.origin || "").replace(/^https?:\/\//, ""),
    company: contact.company,
  };
}

router.get("/api/record", (ctx) => {
  const user = requireUser(ctx);
  const days = [30, 90, 180, 365].includes(Number(ctx.url.searchParams.get("days"))) ? Number(ctx.url.searchParams.get("days")) : 90;
  const prof = readProfile(user);
  const { sinceIso, ...rec } = studyRecord(user, days);
  return { name: user.name, programme: prof.certification || prof.programme || "", body: prof.awardingBody || prof.institution || "", ...rec, ...recordReport(user, { ...rec, sinceIso }, days) };
});

router.get("/api/record.csv", (ctx) => {
  const user = requireUser(ctx);
  const days = [30, 90, 180, 365].includes(Number(ctx.url.searchParams.get("days"))) ? Number(ctx.url.searchParams.get("days")) : 90;
  const rec = studyRecord(user, days);
  const cell = (v) => `"${String(v).replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`; // quoted, and never read as a spreadsheet formula
  const lines = [["Date", "Minutes studied", "Lessons completed", "Questions answered", "Flashcards reviewed", "Courses"], ...rec.days.map((r) => [r.day, r.minutes, r.lessons, r.questions, r.cards, r.courses.join("; ")]), ["Total", rec.totals.minutes, rec.totals.lessons, rec.totals.questions, rec.totals.cards, `${rec.totals.activeDays} active days`]];
  const body = "﻿" + lines.map((l) => l.map(cell).join(",")).join("\r\n") + "\r\n";
  ctx.res.writeHead(200, { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="study-record-${rec.from}-to-${rec.to}.csv"`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  ctx.res.end(body);
});

/* ---------- course catalogue: finished courses anyone can add without uploading ---------- */

const adminLog = (admin, action, target, detail) =>
  db.run("INSERT INTO admin_log (admin_id, action, target, detail, created_at) VALUES (?,?,?,?,?)", admin.id, action, target, detail ? String(detail).slice(0, 300) : null, now());

const catEntry = (id) => {
  const e = db.get("SELECT * FROM catalogue WHERE id=?", id);
  if (!e) throw new HttpError(404, "That course is no longer in the Library.");
  return e;
};
const canOffer = (user) => { const m = getCatalogueMode(); return m !== "off" && (user.role === "admin" || m !== "admin"); };
const categoryList = () => CATEGORIES.map(([id, name]) => ({ id, name }));

router.get("/api/catalogue", (ctx) => {
  const user = requireUser(ctx);
  const mode = getCatalogueMode();
  const sp = ctx.url.searchParams;
  const off = mode === "off" && user.role !== "admin";
  const r = off ? { total: 0, rows: [], categories: [] } : searchCatalogue({ q: sp.get("q") || "", category: sp.get("category") || "", audience: sp.get("audience") || "", sort: sp.get("sort") || "popular", section: sp.get("section") || "", islamic: seesIslamic(readProfile(user), user.role) });
  const organizationProgram = organizationForUser(user);
  const scopedRows = organizationProgram && !organizationProgram.hasExtraCredit ? r.rows.filter((e) => organizationProgram.courseIds.includes(e.id)) : r.rows;
  return {
    on: !off, mode, canOffer: canOffer(user), total: organizationProgram && !organizationProgram.hasExtraCredit ? scopedRows.length : r.total, found: scopedRows.length,
    categories: organizationProgram && !organizationProgram.hasExtraCredit ? categoryList().filter((c) => scopedRows.some((e) => e.category === c.id)) : r.categories,
    sections: (organizationProgram && !organizationProgram.hasExtraCredit ? [...new Set(scopedRows.map((e) => sectionOf(e)))].map((id) => ({ id, name: id })) : (r.sections || [])).filter((x) => x.id !== "islamic" || featureOn("islamicBooks", user)),
    // v1.52 the Library: each course with its accession and call numbers and the colour of its cover.
    items: (() => { const rows = scopedRows.filter((e) => e.kind !== "islamic" || featureOn("islamicBooks", user)).slice(0, 300); const marks = shelfMarks(rows); return rows.map((e) => ({ ...publicEntry(e, user), ...marks.get(e.id) })); })(),
    stats: off ? null : db.get("SELECT COUNT(*) AS courses, COALESCE(SUM(lessons),0) AS lessons, COALESCE(SUM(adds),0) AS readers FROM catalogue WHERE status='listed'"),
    // What this learner has offered, with where each one stands.
    mine: organizationProgram && !organizationProgram.hasExtraCredit ? [] : db.all("SELECT * FROM catalogue WHERE owner_id=? ORDER BY updated_at DESC", user.id).map((e) => publicEntry(e, user)),
    toReview: user.role === "admin" ? db.get("SELECT COUNT(*) AS n FROM catalogue WHERE status='pending'").n : 0,
  };
});

router.get("/api/catalogue/:id", (ctx) => {
  const user = requireUser(ctx);
  const e = catEntry(ctx.params.id);
  const mine = e.owner_id === user.id || user.role === "admin";
  if (!mine && (e.status !== "listed" || getCatalogueMode() === "off")) throw new HttpError(404, "That course is no longer in the Library.");
  return { ...publicEntry(e, user, { full: true }), ...shelfMarks([e]).get(e.id), sample: sampleLesson(e), admin: user.role === "admin" };
});

/** Puts a copy of a catalogue course in the learner's library. No upload, no waiting, no AI calls. */
router.post("/api/catalogue/:id/add", (ctx) => {
  const user = requireUser(ctx);
  const e = catEntry(ctx.params.id);
  if (getCatalogueMode() === "off" && user.role !== "admin") throw new HttpError(404, "The Library is switched off.");
  if (e.status !== "listed" && user.role !== "admin") throw new HttpError(404, "That course is no longer in the Library.");
  if (e.pack_id && db.get("SELECT 1 FROM packs WHERE id=? AND user_id=?", e.pack_id, user.id)) return { packId: e.pack_id, already: true, own: true };
  const have = db.get("SELECT a.pack_id FROM catalogue_adds a JOIN packs p ON p.id=a.pack_id AND p.user_id=a.user_id WHERE a.catalogue_id=? AND a.user_id=?", e.id, user.id);
  if (!have) {
    if (db.get("SELECT COUNT(*) AS n FROM packs WHERE user_id=?", user.id).n >= 50) throw new HttpError(400, "You have reached the limit of 50 courses. Delete one you no longer need first.");
  }
  if (e.school_key) {
    // A school subject: the same as starting it from the School hub (it counts as one of the month's subjects).
    const info = syllabusFromKey(e.school_key, e.lessons);
    const mine = existingCourse(user.id, info.subject, info.track, info.cls);
    if (mine) return { packId: mine, already: true };
    if (!have && user.role !== "admin") assertSchoolAllowance(user, { ready: true });
    const r = addToLibrary(e, user);
    db.run("UPDATE packs SET syllabus=? WHERE id=?", json(info), r.packId);
    return r;
  }
  return addToLibrary(e, user);
});

/** The owner withdraws a course, or an administrator removes it. Copies already added stay with their learners. */
router.delete("/api/catalogue/:id", async (ctx) => {
  const user = requireUser(ctx);
  const e = catEntry(ctx.params.id);
  if (e.owner_id !== user.id && user.role !== "admin") throw new HttpError(403, "Only the person who shared this course, or an administrator, can remove it.");
  await removeEntry(e);
  if (user.role === "admin" && e.owner_id !== user.id) adminLog(user, "catalogue-remove", e.id, e.title);
  // An owner who takes out a course the administrator added is saying "not this one": it is not offered again.
  const madePrivate = e.owner_id === user.id && !!e.added_by && e.added_by !== user.id && !!e.pack_id && db.run("UPDATE packs SET private=1 WHERE id=? AND user_id=?", e.pack_id, user.id).changes > 0;
  return { ok: true, madePrivate };
});

router.get("/api/packs/:id/share", (ctx) => {
  const user = requireUser(ctx);
  const p = ownPack(user, ctx.params.id);
  const e = db.get("SELECT * FROM catalogue WHERE pack_id=? ORDER BY created_at DESC LIMIT 1", p.id);
  return {
    mode: getCatalogueMode(), canOffer: canOffer(user) && !p.catalogue_id, admin: user.role === "admin",
    blocker: shareBlocker(p), private: !!p.private,
    entry: e ? publicEntry(e, user) : null,
    suggested: suggestDetails(p, db.get("SELECT id, name, profile FROM users WHERE id=?", user.id)),
    categories: categoryList(), audiences: AUDIENCES,
  };
});

router.post("/api/packs/:id/share", async (ctx) => {
  const user = requireUser(ctx);
  const p = ownPack(user, ctx.params.id);
  const b = await readJson(ctx.req);
  if (b.agree !== true) throw new HttpError(400, "Please confirm that you have the right to share this material and that it holds nothing private.");
  const e = shareCourse({ pack: p, actor: user, details: b, credit: b.credit === true });
  return publicEntry(e, user);
});

/* ----- catalogue: administration ----- */

const adminEntry = (e) => {
  const owner = db.get("SELECT name, email FROM users WHERE id=?", e.owner_id);
  return { ...publicEntry(e, null), owner: owner ? { name: owner.name, email: owner.email } : null, addedByAdmin: !!e.added_by, sourceGone: !e.pack_id || !db.get("SELECT 1 FROM packs WHERE id=?", e.pack_id), bytes: e.bytes, version: e.version, similar: e.status === "pending" ? lookalikes(e) : [] };
};

router.get("/api/admin/catalogue", (ctx) => {
  requireAdmin(ctx);
  const all = db.all("SELECT * FROM catalogue ORDER BY updated_at DESC");
  // Finished courses that could be added: built, complete, not private, not already in (or copied from) the catalogue.
  const eligible = db.all(
    `SELECT p.*, u.name AS owner_name, u.email AS owner_email, u.profile AS owner_profile FROM packs p JOIN users u ON u.id=p.user_id
      WHERE p.status='ready' AND p.catalogue_id IS NULL AND p.private=0 AND NOT EXISTS (SELECT 1 FROM catalogue c WHERE c.pack_id=p.id)
      ORDER BY p.updated_at DESC LIMIT 200`)
    .filter((p) => !shareBlocker(p))
    .map((p) => ({ packId: p.id, title: p.title, owner: { name: p.owner_name, email: p.owner_email }, lessons: db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0", p.id).n, updatedAt: p.updated_at, suggested: suggestDetails(p, { profile: p.owner_profile }) }));
  return {
    mode: getCatalogueMode(), modes: CATALOGUE_MODES, categories: categoryList(), audiences: AUDIENCES, ai: aiEnabled(),
    pending: all.filter((e) => e.status === "pending").map(adminEntry),
    listed: all.filter((e) => e.status === "listed").map(adminEntry),
    other: all.filter((e) => e.status === "hidden" || e.status === "declined").map(adminEntry),
    eligible,
    privateCourses: db.get("SELECT COUNT(*) AS n FROM packs WHERE private=1").n,
    stats: { adds: db.get("SELECT COUNT(*) AS n FROM catalogue_adds").n, bytes: all.reduce((n, e) => n + (e.bytes || 0), 0) },
  };
});

router.put("/api/admin/catalogue/mode", async (ctx) => {
  const admin = requireAdmin(ctx);
  const b = await readJson(ctx.req);
  let mode;
  try { mode = saveCatalogueMode(b.mode); } catch (e) { throw new HttpError(400, e.message); }
  adminLog(admin, "catalogue-mode", mode);
  return { mode };
});

/** An administrator adds a learner's finished course (or one of their own) straight to the catalogue. */
router.post("/api/admin/catalogue", async (ctx) => {
  const admin = requireAdmin(ctx);
  const b = await readJson(ctx.req);
  const p = db.get("SELECT * FROM packs WHERE id=?", str(b.packId, 80));
  if (!p) throw new HttpError(404, "Course not found.");
  const e = shareCourse({ pack: p, actor: admin, details: b });
  adminLog(admin, "catalogue-add", e.id, e.title);
  return adminEntry(e);
});

router.patch("/api/admin/catalogue/:id", async (ctx) => {
  requireAdmin(ctx);
  return adminEntry(editEntry(catEntry(ctx.params.id), await readJson(ctx.req)));
});

router.post("/api/admin/catalogue/:id/review", async (ctx) => {
  const admin = requireAdmin(ctx);
  const b = await readJson(ctx.req);
  const before = catEntry(ctx.params.id);
  const e = reviewEntry(before, str(b.action, 20), b.note);
  adminLog(admin, "catalogue-" + str(b.action, 20), e.id, e.title);
  return adminEntry(e);
});

router.post("/api/admin/catalogue/:id/refresh", (ctx) => {
  const admin = requireAdmin(ctx);
  const e = refreshEntry(catEntry(ctx.params.id));
  adminLog(admin, "catalogue-refresh", e.id, e.title);
  return adminEntry(e);
});

/* ---------- admin ---------- */

// v1.8.5: "Test the AI" — which models the key can use, and a one-word request to each model the app uses.
router.post("/api/admin/ai/test", async (ctx) => {
  const admin = requireAdmin(ctx);
  const result = await diagnoseAi();
  adminLog(admin, "ai-test", null, result.tests.map((t) => `${t.model} ${t.ok ? "ok" : "failed"}`).join(", ") || "no models");
  return result;
});

router.get("/api/admin/overview", (ctx) => {
  requireAdmin(ctx);
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const aiLearnerSpend = spendByUser(); // Estimated unpaid AI spend and call count for each learner.
  return {
    recoveryWaiting: recoveryWaiting(), // Reset & Rise access requests and call-backs waiting
    users: db.all("SELECT u.id, u.name, u.email, u.role, u.plan, u.plan_until, u.profile, u.created_at, u.member_no, COALESCE(u.suspended,0) AS suspended, (SELECT COUNT(*) FROM packs p WHERE p.user_id=u.id) AS packs, (SELECT MAX(day) FROM xp_events x WHERE x.user_id=u.id) AS last_active FROM users u ORDER BY u.created_at").map(({ profile, member_no, ...u }) => ({ ...u, userId: memberId(member_no), learnerType: parse(profile, {})?.role || null, aiNgn: Math.round((aiLearnerSpend.get(u.id)?.ngn || 0) * 100) / 100, aiCalls: aiLearnerSpend.get(u.id)?.calls || 0 })),
    billing: billingOn(),
    plans: PLAN_IDS.map((id) => ({ id, name: getPlans()[id].name })),
    invites: db.all("SELECT note, max_uses, uses, expires_at, created_at FROM invites ORDER BY created_at DESC LIMIT 30"),
    ai: {
      enabled: aiEnabled(), provider: config.ai.provider || null, model: config.ai.model || null,
      fastModel: config.ai.fastModel || null, solveModel: config.ai.solveModel || null, paused: aiPaused() || null,
      last30: db.all("SELECT purpose, COUNT(*) AS calls, SUM(input_tokens) AS input, SUM(output_tokens) AS output, SUM(1-ok) AS failures FROM ai_usage WHERE created_at>? GROUP BY purpose", since),
      recentErrors: db.all("SELECT purpose, error, created_at FROM ai_usage WHERE ok=0 ORDER BY id DESC LIMIT 5"),
      // Lessons the AI has not written yet (the background upgrade keeps working through them).
      waiting: db.get("SELECT COUNT(*) AS n FROM topics WHERE skipped=0 AND engine<>'ai'").n,
      lessons: db.get("SELECT COUNT(*) AS n FROM topics WHERE skipped=0").n,
      web: webSearchEnabled(),
    },
    jobs: db.all("SELECT j.status, j.message, j.updated_at, p.title FROM jobs j JOIN packs p ON p.id=j.pack_id ORDER BY j.updated_at DESC LIMIT 10"),
    catalogue: { mode: getCatalogueMode(), pending: db.get("SELECT COUNT(*) AS n FROM catalogue WHERE status='pending'").n, listed: db.get("SELECT COUNT(*) AS n FROM catalogue WHERE status='listed'").n },
    quota: { limited: !billingOn(), pending: quota.pendingRequests(), defaults: getAllowances() },
    support: db.get("SELECT COUNT(*) AS n FROM support_tickets WHERE status='open'").n,
    community: db.get("SELECT (SELECT COUNT(DISTINCT target_id) FROM circle_reports WHERE status='open') + (SELECT COUNT(*) FROM institution_requests WHERE status='pending') AS n").n,
    spend: budgetStatus(),
    storage: { uploadsBytes: db.get("SELECT COALESCE(SUM(stored_size),0) AS n FROM sources").n, originalsRemoved: db.get("SELECT COUNT(*) AS n FROM sources WHERE original_removed=1").n, keepOriginals: config.keepOriginals, quotaMb: config.userQuotaMb },
  };
});

/* ---------- admin: learners' uploads (view, download, delete) ---------- */


router.get("/api/admin/uploads", (ctx) => {
  requireAdmin(ctx);
  const userId = ctx.url.searchParams.get("user");
  const q = str(ctx.url.searchParams.get("q") || "", 100).toLowerCase();
  const rows = db.all(
    `SELECT s.id, s.filename, s.kind, s.size, s.stored_size, s.status, s.error, s.original_removed, s.created_at, plain_len(s.text) AS chars,
            p.id AS packId, p.title AS course, u.id AS userId, u.name, u.email,
            (SELECT COUNT(*) FROM topics t WHERE t.source_id=s.id AND t.skipped=0) AS lessons
       FROM sources s JOIN packs p ON p.id=s.pack_id JOIN users u ON u.id=p.user_id
      ${userId ? "WHERE u.id=?" : ""} ORDER BY s.created_at DESC LIMIT 300`, ...(userId ? [userId] : []));
  const list = q ? rows.filter((r) => `${r.filename} ${r.course} ${r.name} ${r.email}`.toLowerCase().includes(q)) : rows;
  return {
    uploads: list.map((r) => ({ ...r, hasOriginal: !r.original_removed })),
    courses: db.all(`SELECT p.id, p.title, p.status, p.updated_at, u.name, u.email, (SELECT COUNT(*) FROM topics t WHERE t.pack_id=p.id AND t.skipped=0) AS lessons, (SELECT COUNT(*) FROM sources s WHERE s.pack_id=p.id) AS files
      FROM packs p JOIN users u ON u.id=p.user_id ${userId ? "WHERE u.id=?" : ""} ORDER BY p.updated_at DESC LIMIT 200`, ...(userId ? [userId] : [])),
  };
});

router.get("/api/admin/sources/:id/text", (ctx) => {
  const admin = requireAdmin(ctx);
  const s = db.get("SELECT s.id, s.filename, s.text, s.status, s.error FROM sources s WHERE s.id=?", ctx.params.id);
  if (!s) throw new HttpError(404, "File not found.");
  adminLog(admin, "view-text", s.id, s.filename);
  const text = s.text || "";
  return { filename: s.filename, status: s.status, error: s.error, chars: text.length, text: text.slice(0, 60000), truncated: text.length > 60000 };
});

router.get("/api/admin/sources/:id/file", async (ctx) => {
  const admin = requireAdmin(ctx);
  const s = db.get("SELECT * FROM sources WHERE id=?", ctx.params.id);
  if (!s) throw new HttpError(404, "File not found.");
  if (s.original_removed || !s.stored_path) throw new HttpError(410, "The original file was removed after the lessons were built (to save space). You can still view its text.");
  let buf;
  try { buf = await readFile(s.stored_path); } catch { throw new HttpError(410, "The original file is no longer on the server."); }
  if (s.stored_path.endsWith(".gz")) buf = gunzipSync(buf);
  adminLog(admin, "download", s.id, s.filename);
  const safe = s.filename.replace(/[^\w.\- ()]+/g, "_").slice(0, 120) || "upload";
  ctx.res.writeHead(200, { "Content-Type": "application/octet-stream", "Content-Length": buf.length, "Content-Disposition": `attachment; filename="${safe}"`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  ctx.res.end(buf);
});

/** Deletes one uploaded file: the stored file, its text, and the lessons made from it. */
router.delete("/api/admin/sources/:id", async (ctx) => {
  const admin = requireAdmin(ctx);
  const s = db.get("SELECT * FROM sources WHERE id=?", ctx.params.id);
  if (!s) throw new HttpError(404, "File not found.");
  if (db.get("SELECT 1 FROM jobs WHERE pack_id=? AND status IN ('queued','running','paused')", s.pack_id)) cancelBuilds(s.pack_id);
  const topicIds = db.all("SELECT id FROM topics WHERE source_id=?", s.id).map((t) => t.id);
  db.tx(() => {
    for (const id of topicIds) for (const t of ["cards", "questions", "attempts", "topic_progress"]) db.run(`DELETE FROM ${t} WHERE topic_id=?`, id);
    for (const id of topicIds) db.run("DELETE FROM topics WHERE id=?", id);
    db.run("DELETE FROM sources WHERE id=?", s.id);
    const left = db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0", s.pack_id).n;
    db.run("UPDATE packs SET word_count=(SELECT COALESCE(SUM(word_count),0) FROM topics WHERE pack_id=? AND skipped=0), status=CASE WHEN ?>0 THEN status ELSE 'draft' END, updated_at=? WHERE id=?", s.pack_id, left, now(), s.pack_id);
  });
  if (s.stored_path) await rm(s.stored_path, { force: true });
  adminLog(admin, "delete-file", s.id, `${s.filename} (${topicIds.length} lessons)`);
  return { ok: true, lessonsRemoved: topicIds.length };
});

router.delete("/api/admin/packs/:id", async (ctx) => {
  const admin = requireAdmin(ctx);
  const p = db.get("SELECT id, title FROM packs WHERE id=?", ctx.params.id);
  if (!p) throw new HttpError(404, "Course not found.");
  await deletePack(p.id);
  adminLog(admin, "delete-course", p.id, p.title);
  return { ok: true };
});

router.get("/api/admin/settings", (ctx) => {
  requireAdmin(ctx);
  return { contact: getContact(), faq: getFaq(), knowledge: getKnowledge(), gaps: listGaps(), shareCard: getShareCard(), shareCards: Object.entries(SHARE_CARDS).map(([id, c]) => ({ id, ...c })), origin: config.origin || "" };
});

router.put("/api/admin/settings", async (ctx) => {
  const admin = requireAdmin(ctx);
  const b = await readJson(ctx.req);
  let contact, faq, knowledge;
  try {
    if (b.contact) contact = saveContact(b.contact);
    if (b.faq) faq = saveFaq(b.faq);
    if (b.knowledge) knowledge = saveKnowledge(b.knowledge);
    if (b.shareCard !== undefined) saveShareCard(b.shareCard);
  } catch (e) {
    throw new HttpError(400, e.message);
  }
  adminLog(admin, "settings", b.shareCard !== undefined ? "share-card" : "companion", `${b.contact ? "contact" : ""}${b.faq ? ` faq(${(faq || []).length})` : ""}${b.knowledge ? ` notes(${(knowledge || []).length})` : ""}${b.shareCard !== undefined ? ` card=${b.shareCard}` : ""}`);
  return { contact: contact || getContact(), faq: faq || getFaq(), knowledge: knowledge || getKnowledge(), shareCard: getShareCard() };
});

router.post("/api/admin/assistant-gaps/resolve", async (ctx) => {
  requireAdmin(ctx);
  const b = await readJson(ctx.req);
  resolveGap(String(b.key || ""));
  return { gaps: listGaps() };
});

function adminAuditRows(search, limit = 50) {
  const clauses = [], params = [];
  const q = String(search.get("q") || "").trim().slice(0, 100);
  const action = String(search.get("action") || "").slice(0, 80);
  const admin = String(search.get("admin") || "").slice(0, 100);
  const before = Number(search.get("before"));
  if (q) { clauses.push("instr(lower(COALESCE(l.action,'')||' '||COALESCE(l.target,'')||' '||COALESCE(l.detail,'')||' '||COALESCE(u.name,'')), lower(?))>0"); params.push(q); }
  if (action) { clauses.push("l.action=?"); params.push(action); }
  if (admin) { clauses.push("l.admin_id=?"); params.push(admin); }
  if (Number.isSafeInteger(before) && before > 0) { clauses.push("l.id<?"); params.push(before); }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const rows = db.all(`SELECT l.id, l.action, l.target, l.detail, l.created_at, l.admin_id, COALESCE(u.name,'Former administrator') AS admin
    FROM admin_log l LEFT JOIN users u ON u.id=l.admin_id ${where} ORDER BY l.id DESC LIMIT ?`, ...params, limit);
  return rows;
}

router.get("/api/admin/log", (ctx) => {
  requireAdmin(ctx);
  const search = ctx.url.searchParams;
  const requested = Number(search.get("limit"));
  const limit = Math.max(1, Math.min(200, Number.isInteger(requested) && requested > 0 ? requested : 50));
  const rows = adminAuditRows(search, limit + 1);
  const more = rows.length > limit;
  const log = rows.slice(0, limit);
  return {
    log, more, nextBefore: more && log.length ? log[log.length - 1].id : null,
    actions: db.all("SELECT action, COUNT(*) AS count FROM admin_log GROUP BY action ORDER BY action"),
    admins: db.all("SELECT DISTINCT l.admin_id AS id, COALESCE(u.name,'Former administrator') AS name FROM admin_log l LEFT JOIN users u ON u.id=l.admin_id ORDER BY name"),
  };
});

router.get("/api/admin/log.csv", (ctx) => {
  requireAdmin(ctx);
  const rows = adminAuditRows(ctx.url.searchParams, 5000);
  const cell = (v) => {
    let text = String(v ?? "");
    if (/^\s*[=+@-]/.test(text)) text = "'" + text;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const body = "\uFEFF" + [["ID", "When", "Administrator", "Action", "Target", "Detail"], ...rows.map((r) => [r.id, r.created_at, r.admin, r.action, r.target, r.detail])]
    .map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
  ctx.res.writeHead(200, { ...securityHeaders(ctx.req), "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="learn-with-simrah-activity-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" });
  ctx.res.end(body);
});

router.post("/api/admin/invites", async (ctx) => {
  requireAdmin(ctx);
  const b = await readJson(ctx.req);
  const code = auth.createInvite({ note: str(b.note, 120), maxUses: Number(b.maxUses) || 1, days: Number(b.days) || 30 });
  return { code };
});

export { todayStart };

/* ---------- route groups kept in their own files ---------- */
import { registerBilling } from "./routes/billing.js";
import { registerControl } from "./routes/control.js";
import { registerLive } from "./routes/live.js";
import { registerExportMail } from "./routes/exportMail.js";
import { registerSkillHub } from "./routes/skillHub.js";
import { registerMedia } from "./routes/media.js";
import { registerEngage } from "./routes/engage.js";
registerBilling(router, { requireUser, requireAdmin });
registerControl(router, { requireAdmin, adminLog, deletePack });
registerLive(router, { requireAdmin, adminLog }); // v2.49 Administration → Live
registerExportMail(router, { requireUser });
registerSkillHub(router, { requireUser }); // v2.50 Skill Hub
registerMedia(router, { requireUser, requireAdmin, adminLog }); // v2.51 Simrah Player: free TV and radio // v2.50 send an export to your own email
registerEngage(router, { requireUser });
import { registerSchool } from "./routes/school.js";
registerSchool(router, { requireUser, requireAdmin, assertBudget, adminLog });
registerUniversity(router, { requireUser, requireAdmin, assertBudget, adminLog }); // v1.44 university courses from the web
registerBuildAhead(router, { requireAdmin, assertBudget, adminLog }); // v1.45 build lessons before learners ask
registerHadithBooks(router, { requireUser, requireAdmin, adminLog }); // v1.46 Sahih al-Bukhari and Sahih Muslim
registerQuranPlus(router, { requireUser }); // v2.22 IndoPak script, recitation timings and Qur'an fonts
registerEvents(router, { requireUser }); // v2.22 Studio, Practical Hub and Deen events for administrator emails
registerDeenLibrary(router, { requireUser }); // v2.24 the Islamic Library
registerLessonPlus(router, { requireUser }); // v2.24 free encyclopedia depth and pictures for lessons
registerLibrary(router, { requireUser, requireAdmin, adminLog }); // v1.51 the Library and its register
import { registerEncyclopedia } from "./routes/encyclopedia.js";
registerEncyclopedia(router, { requireUser, assertBudget }); // v1.68.15 free, cached encyclopedia search; optional metered AI explanation
import { registerNews } from "./routes/news.js";
registerNews(router, { requireUser }); // v1.68.17 free GDELT + RSS fallback, cached local and international news
import { registerGrow, rewardReferral } from "./routes/grow.js";
registerGrow(router, { requireUser, requireAdmin, ownTopic, ownPack, assertBudget, adminLog });
import { registerBooks } from "./routes/books.js";
registerBooks(router, { requireUser, requireAdmin, ownTopic, ownPack, adminLog, addSourceFile, deletePack });
import { registerMarking } from "./routes/marking.js";
registerMarking(router, { requireUser, assertBudget });
import { registerConnect } from "./routes/connect.js";
registerConnect(router, { requireUser, requireAdmin, adminLog });
import { registerReports } from "./routes/reports.js";
registerReports(router, { requireAdmin, adminLog }); // v2.65 usage and cost reports, admin access
import { configureWhatsApp } from "./whatsapp.js";
configureWhatsApp({ assertBudget });
import { registerCommunity } from "./routes/community.js";
registerCommunity(router, { requireUser, requireAdmin, assertBudget, adminLog });
import { registerGrowth } from "./routes/growth.js";
registerGrowth(router, { requireUser, assertBudget });
import { registerInsight } from "./routes/insight.js";
registerInsight(router, { requireUser, ownPack, assertBudget });
import { registerLife } from "./routes/life.js";
registerLife(router, { requireUser, editablePack, assertBudget, addSourceFile });
import { registerLaw } from "./routes/law.js";
registerLaw(router, { requireUser, requireAdmin, adminLog, assertBudget });
import { registerChef } from "./routes/chef.js";
registerChef(router, { requireUser, requireAdmin, adminLog, assertBudget });
import { registerRecovery } from "./routes/recovery.js";
import { recoveryWaiting } from "./recovery.js";
registerRecovery(router, { requireUser, requireAdmin, adminLog, assertBudget }); // Reset & Rise recovery support
import { registerIdentify } from "./routes/identify.js";
registerIdentify(router, { requireUser, assertBudget });
import { registerTranslate } from "./routes/translate.js";
registerTranslate(router, { requireUser, assertBudget });
import { registerSimcut } from "./routes/simcut.js"; // v3.5
import { simcutState } from "./simcut.js";
registerSimcut(router, { requireUser, assertBudget });
import { registerGames } from "./routes/games.js";
registerGames(router, { requireUser, requireAdmin, adminLog, assertBudget });
import { registerAiGames } from "./routes/aiGames.js";
registerAiGames(router, { requireUser, assertBudget });
import { registerPromotion } from "./routes/promotion.js";
registerPromotion(router, { requireUser, assertBudget });
import { registerSimrah } from "./routes/simrah.js";
import { serverVoiceOn } from "./voice.js";
import { hear, hearOn } from "./hear.js";
import { companionOnly, readAccess } from "./access.js";
import { getCharacter } from "./character.js";
registerSimrah(router, { requireUser, requireAdmin, adminLog, assertBudget });
import { registerDeen } from "./routes/deen.js";
import { registerFaith } from "./routes/faith.js";
import { registerPro } from "./routes/pro.js";
import { registerEveryday } from "./routes/everyday.js";
import { getDeenAdmin } from "./deen.js";
registerDeen(router, { requireUser, requireAdmin, adminLog, assertBudget });
registerFaith(router, { requireUser, requireAdmin, adminLog, assertBudget }); // v2.92 My Faith
registerPro(router, { requireUser, requireAdmin, adminLog, assertBudget }); // v2.93 Professional Center
registerEveryday(router, { requireUser }); // v2.96 Simrah Safe, Handshake and Ajo
import { registerVideos } from "./routes/videos.js";
registerVideos(router, { requireUser, requireAdmin, adminLog, assertBudget }); // v1.54
import { registerUsrah } from "./routes/usrah.js";
registerUsrah(router, { requireUser, requireAdmin, adminLog, assertBudget });
import { registerDev } from "./routes/dev.js";
import { registerDevTools } from "./routes/devTools.js";
import { registerDevMonitor } from "./routes/devMonitor.js";
import { registerAiLive } from "./routes/aiLive.js";
import { registerLearnerAdmin } from "./routes/learnerAdmin.js";
registerDev(router, { requireUser, requireAdmin, adminLog, version: VERSION });
registerDevTools(router, { requireAdmin, adminLog, version: VERSION }); // v1.28 updates, rollback, restart, logs, backups
registerDevMonitor(router, { requireAdmin }); // v2.41 live health, AI task latency, schema
registerAiLive(router, { requireAdmin }); // v2.60 real-time AI usage by person and task
registerLearnerAdmin(router, { requireAdmin, adminLog }); // v1.29 forgot password, and what an administrator can do for one learner
import { registerWellbeing } from "./routes/wellbeing.js";
import { registerAiStudio } from "./routes/aiStudio.js";
import { registerHealthDesk } from "./routes/healthDesk.js";
import { registerCvStudio } from "./routes/cvStudio.js";
import { registerRecall } from "./routes/recall.js";
import { registerDocs } from "./routes/docs.js";
import { registerSuites } from "./routes/suites.js";
import { registerChat, portraitSetting } from "./routes/chat.js";
import { registerNext } from "./routes/next.js";
import { registerWallet, walletSettings } from "./wallet.js";
import { registerGroupCalls } from "./groupCalls.js";
import { registerSimchat } from "./simchat.js";
import { registerMessages, messagesSettings } from "./messages.js";
import { registerCalls } from "./calls.js";
import { registerSimRooms } from "./simRooms.js"; // v2.90.4 Simchat apps
import { registerWinback, runWinback } from "./winback.js"; // v2.90.4 come-back emails
import { registerNotices } from "./notify/notices.js"; // v2.98 emails: preferences, outbox, writing to one person, greetings
import { registerAdminMail } from "./notify/adminMail.js";
import { registerLinkCard } from "./linkCard.js"; // v3.4
import { registerStorage } from "./storage.js"; // v3.4
import { registerMind } from "./mind.js"; // v3.4
import { registerGreetings } from "./greetings.js";
import { registerProfileMigration, assertMayChange } from "./profileMigration.js";
import { registerSignin } from "./routes/signin.js";
import { registerUpcoming } from "./upcoming.js";
import { signinOffers } from "./signin.js";
import { registerOAuth } from "./routes/oauth.js";
import { registerTrainingPrograms } from "./routes/trainingPrograms.js";
import { registerResearchAdmin } from "./routes/researchAdmin.js";
import { registerAgentAdmin } from "./agentSettings.js";
import { registerResearch } from "./routes/research.js";
import { registerSimgrab } from "./routes/simgrab.js";
import { registerWork } from "./routes/work.js";
import { registerProjects } from "./routes/projects.js"; // v3.15 shared project and file store
import { registerAgents } from "./routes/agents.js"; // v3.16 orchestrator, conversations, Project Library, admin architecture
import { registerPocket } from "./routes/pocket.js";
import { registerPortfolio } from "./routes/portfolio.js";
import { registerLessonReport } from "./routes/lessonReport.js";
import { readKnowMe } from "./engine/knowbrief.js";
import { focusSessions, moodToday } from "./wellbeing.js";
import { finishMaster, masterBusy, sharedSource, syncCopy } from "./sharedCopies.js";
import { registerAdvanced } from "./routes/advanced.js";
import { registerUniversity } from "./routes/university.js";
import { registerBuildAhead } from "./routes/buildAhead.js";
import { registerHadithBooks } from "./routes/hadithBooks.js";
import { registerQuranPlus } from "./routes/quranPlus.js";
import { registerEvents } from "./routes/events.js";
import { registerDeenLibrary } from "./routes/deenLibrary.js";
import { registerLessonPlus } from "./routes/lessonPlus.js";
import { registerLibrary } from "./routes/library.js";
import { shelfMarks, textBookProgress } from "./library.js";
import { modulesFor } from "./modules.js";
import { customForClient, getCustom } from "./customize.js";
import { registerApps } from "./routes/apps.js";
import { registerServices } from "./routes/services.js";
import { appsForPage } from "./nativeApps.js";
import { registerDevPlus } from "./routes/devPlus.js";
import { cleanLang } from "./answerLangs.js"; // v3.4
registerDevPlus(router, { requireAdmin, adminLog }); // v1.42 server settings, code, packages, data folder, database restore
registerServices(router, { requireAdmin, adminLog }); // v1.41 AI provider, models and keys, voice, Paystack, email and WhatsApp set in the app
registerApps(router, { requireUser, requireAdmin, adminLog, deletePack }); // v1.41 the Android and iPhone apps, deleting your own account
registerAdvanced(router, { requireUser, requireAdmin, adminLog, assertBudget }); // v1.34 modules, customise, integrations, saved reports, speed, blueprint
registerWellbeing(router, { requireUser, ownTopic, assertBudget }); // v1.32 lessons in Nigerian languages, the check-in, focus sessions, the Exam Day Kit
registerHealthDesk(router, { requireUser, assertCanAsk, assertBudget, noteAsk: quota.noteAsk });
registerCvStudio(router, { requireUser, assertCanAsk, assertBudget, noteAsk: quota.noteAsk }); // v2.32 CV Studio
registerRecall(router, { requireUser, assertCanAsk, assertBudget, noteAsk: quota.noteAsk }); // v2.32 Simrah Gizmo
registerDocs(router, { requireUser, assertCanAsk, assertBudget, noteAsk: quota.noteAsk }); // v2.34 Simrah Docs
registerSuites(router, { requireUser, assertCanAsk, assertBudget, noteAsk: quota.noteAsk }); // v3.0 Insight Studio and Audit House
registerChat(router, { requireUser, assertCanAsk, assertBudget, noteAsk: quota.noteAsk }); // v2.36 Simrah AI
registerWork(router, { requireUser, requireAdmin, adminLog, assertBudget }); // v2.59 Simrah Work in the chat, plugins from GitHub, Unrestricted chat
registerProjects(router, { requireUser }); // v3.15 shared projects: upload, edit, versions, archives, context
registerWallet(router, { requireUser, requireAdmin, adminLog, readJson });
registerLinkCard(router, { requireAdmin, adminLog }); registerStorage(router, { requireAdmin, adminLog }); registerMind(router, { requireUser, requireAdmin, adminLog }); registerGroupCalls(router, { requireUser }); registerSimchat(router, { requireUser, readJson, assertCanAsk, assertBudget, noteAsk: quota.noteAsk }); /* v2.94, before the general /api/messages/:id */ registerMessages(router, { requireUser, requireAdmin, adminLog, readJson }); registerCalls(router, { requireUser }); registerSimRooms(router, { requireUser }); registerNotices(router, { requireUser, readJson }); registerAdminMail(router, { requireAdmin, adminLog }); registerGreetings(router, { requireAdmin, adminLog }); registerWinback(router, { requireAdmin, adminLog }); registerContacts(router, { requireUser });
registerProfileMigration(router, { requireUser, requireAdmin, adminLog }); // v2.87 moving between Learning, Research and Business needs an administrator // v2.86 voice and video calls // v2.81 messages between people and the Simrah team // v2.81 the Simrah wallet: top up, pay bills, send money
registerNext(router, { requireUser, requireAdmin, adminLog }); // v2.64 Simrah Next: built in, live only when an administrator switches it on
registerPocket(router, { requireUser, requireAdmin, adminLog }); // v2.62 Pocket Simrah: a small language model that runs on the phone
registerPortfolio(router, { requireUser, requireAdmin, adminLog }); // v3.12.2 learner portfolios and portfolio items
registerOAuth(router, { requireUser }); registerSignin(router, { requireUser, requireAdmin, adminLog }); registerUpcoming(router, { requireUser }); // v2.37 Sign in with Google or Microsoft // Simrah Health Desk: doctor, nurse and pharmacist lenses
registerPasses(router, { requireUser, requireAdmin, adminLog }); // v2.97
registerAiStudio(router, { requireUser, requireAdmin, adminLog, assertCanAsk, assertBudget, noteAsk: quota.noteAsk }); // coding tutor and metered Muse Image studio
registerTrainingPrograms(router, { requireUser, requireAdmin, adminLog });
registerResearch(router, { requireUser, assertCanAsk, assertBudget, noteAsk: quota.noteAsk }); // v2.18 academic research
registerAgents(router, { requireUser, requireAdmin, adminLog, assertBudget, noteAsk: quota.noteAsk }); // v3.16 transformation APIs
registerSimgrab(router, { requireUser, requireAdmin }); // SIMGRAB researcher-only access gate
registerResearchAdmin(router, { requireAdmin, adminLog });
registerAgentAdmin(router, { requireAdmin, adminLog }); // v2.80 the agent and AI answers, in the administrator's hands
registerLessonReport(router, { requireAdmin }); // institution and employer learning programmes
