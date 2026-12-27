// Reset & Rise: recovery information and support with Simrah, for learners who want support around substance use.
//
// Who has it: administrators, and learners an administrator gives it to (feature `recovery`, off for every learner
// unless access.features.recovery is true). A learner without it can ask for it; the request waits for an
// administrator on Administration → Reset & Rise and on the learner's own page.
//
// Privacy, on purpose:
//   - check-ins, the plan, the day counter and the chat are only ever returned to the learner themselves. No
//     administrator page shows them, and they are refused while an administrator is signed in as the learner;
//   - administrators see only who asked, who has access and who asked to be called;
//   - the chat is never kept in the saved AI answers (src/aiCache.js skips every "recovery" task);
//   - a learner can delete all of it at once.
//
// Kept cheap: everything except the chat is fixed text (public/js/recovery/). The chat is one short call on the
// fast model with the last few messages, and has its own daily cap instead of the plan's, so a learner in a
// craving is never told they have run out of questions to Simrah.
import { randomUUID } from "node:crypto";
import { db, json, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { complete } from "./engine/ai.js";
import { readAccess, saveAccess } from "./access.js";
import { getSetting, putSetting } from "./settings.js";
import { notifyUser } from "./inbox.js";
import { DRUGS, drugBriefFor } from "../public/js/recovery/drugs.js";
import { CRISIS, DEFAULT_CONTACTS } from "../public/js/recovery/guides.js";
import { answerIn, cleanLang } from "./answerLangs.js";
import { isCrisis } from "../public/js/care.js";
import { ownReply } from "../public/js/recovery/own.js";

export const CHAT_PER_DAY = 40;
const KEEP_CHAT = 200;
const str = (v, max) => (typeof v === "string" ? v.trim().replace(/[ \t]+/g, " ").slice(0, max) : "");
const list = (v, n = 12, max = 200) => (Array.isArray(v) ? v : []).map((x) => str(typeof x === "string" ? x : "", max)).filter(Boolean).slice(0, n);
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const validDay = (d) => DAY_RE.test(String(d || "")) && !Number.isNaN(Date.parse(d + "T12:00:00Z"));

let ready = false;
export function ensureRecovery() {
  if (ready) return;
  db.exec(`CREATE TABLE IF NOT EXISTS recovery_requests (user_id TEXT PRIMARY KEY, status TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL, decided_at TEXT, decided_by TEXT);
    CREATE TABLE IF NOT EXISTS recovery_profile (user_id TEXT PRIMARY KEY, start_day TEXT, longest INTEGER NOT NULL DEFAULT 0, restarts INTEGER NOT NULL DEFAULT 0, plan TEXT, updated_at TEXT NOT NULL, intake TEXT);
    CREATE TABLE IF NOT EXISTS recovery_checkins (user_id TEXT NOT NULL, day TEXT NOT NULL, mood INTEGER, craving INTEGER, used INTEGER NOT NULL DEFAULT 0, triggers TEXT, note TEXT, created_at TEXT NOT NULL, PRIMARY KEY (user_id, day));
    CREATE TABLE IF NOT EXISTS recovery_chat (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, role TEXT NOT NULL, text TEXT NOT NULL, crisis INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS recovery_chat_user ON recovery_chat (user_id, created_at);
    CREATE TABLE IF NOT EXISTS recovery_calls (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, phone TEXT, note TEXT, created_at TEXT NOT NULL, handled_at TEXT, handled_by TEXT);`);
  const profileCols = new Set(db.all("PRAGMA table_info(recovery_profile)").map((c) => c.name));
  if (!profileCols.has("intake")) db.exec("ALTER TABLE recovery_profile ADD COLUMN intake TEXT");
  ready = true;
}

/* ---------- access ---------- */

export const hasRecovery = (user) => !!user && (user.role === "admin" || readAccess(user).features.recovery === true);
const admins = () => db.all("SELECT id FROM users WHERE role='admin' AND COALESCE(suspended,0)=0");
const tellAdmins = (n) => { for (const a of admins()) notifyUser(a.id, n).catch(() => {}); };

export function requestOf(userId) {
  ensureRecovery();
  const r = db.get("SELECT status, note, created_at AS at, decided_at AS decided FROM recovery_requests WHERE user_id=?", userId);
  return r || null;
}
export function statusFor(user) {
  ensureRecovery();
  return { access: hasRecovery(user), request: requestOf(user.id), contacts: helpContacts() };
}

/** A learner asks for Reset & Rise. One open request at a time; asking again after a "not now" waits a day. */
export function askForAccess(user, note = "") {
  ensureRecovery();
  if (hasRecovery(user)) throw new HttpError(409, "You already have Reset & Rise. Open it from Grow.");
  const before = requestOf(user.id);
  if (before?.status === "pending") return { request: before, already: true };
  if (before?.status === "declined" && Date.now() - Date.parse(before.decided || before.at) < 86_400_000) throw new HttpError(429, "Your last request was answered less than a day ago. You can ask again tomorrow, and the helplines below are there for you now.");
  db.run("INSERT OR REPLACE INTO recovery_requests (user_id, status, note, created_at, decided_at, decided_by) VALUES (?,?,?,?,NULL,NULL)", user.id, "pending", str(note, 500) || null, now());
  tellAdmins({ kind: "recovery", title: "A learner asked for Reset & Rise", body: `${user.name} asked for access to Reset & Rise. Answer on Administration → Reset & Rise.`, url: "/admin/recovery" });
  return { request: requestOf(user.id), already: false };
}

/** Administrators: give, decline or remove. The learner is told in neutral words (a phone screen may be seen by others). */
export function decide(admin, userId, verdict) {
  ensureRecovery();
  const u = db.get("SELECT id, name, email, role FROM users WHERE id=?", userId);
  if (!u) throw new HttpError(404, "No such account.");
  if (verdict === "approve") {
    saveAccess(u.id, { features: { recovery: true } }, ["recovery"]);
    db.run("INSERT INTO recovery_requests (user_id, status, created_at, decided_at, decided_by) VALUES (?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET status=excluded.status, decided_at=excluded.decided_at, decided_by=excluded.decided_by", u.id, "approved", now(), now(), admin.id);
    notifyUser(u.id, { kind: "recovery", title: "Your private space is ready", body: "What you asked for is open now. Find Reset & Rise in Grow. Only you can see your private enrollment and recovery records in the app.", url: "/new-life" }).catch(() => {});
  } else if (verdict === "decline") {
    db.run("UPDATE recovery_requests SET status='declined', decided_at=?, decided_by=? WHERE user_id=?", now(), admin.id, u.id);
    notifyUser(u.id, { kind: "recovery", title: "About your request", body: "It isn't open for you yet. Help is still there: the NDLEA line 0800 1020 3040 is free, private and open 24 hours.", url: "/new-life" }).catch(() => {});
  } else if (verdict === "remove") {
    saveAccess(u.id, { features: { recovery: null } }, ["recovery"]);
    db.run("UPDATE recovery_requests SET status='removed', decided_at=?, decided_by=? WHERE user_id=?", now(), admin.id, u.id);
  } else throw new HttpError(400, "Choose approve, decline or remove.");
  return { user: { id: u.id, name: u.name }, request: requestOf(u.id), access: hasRecovery({ ...u, access: undefined }) };
}

/** What an administrator sees: requests, who has it, and who asked to be called. Never check-ins, plans or chats. */
export function adminOverview() {
  ensureRecovery();
  const who = (r) => ({ id: r.id, name: r.name, email: r.email, phone: parse(r.profile, {})?.phone || "", status: r.status, note: r.note, at: r.created_at, decided: r.decided_at });
  const rows = db.all(`SELECT u.id, u.name, u.email, u.profile, r.status, r.note, r.created_at, r.decided_at FROM recovery_requests r JOIN users u ON u.id=r.user_id ORDER BY r.created_at DESC LIMIT 500`);
  const granted = db.all("SELECT id, name, email, profile, access FROM users WHERE access LIKE '%\"recovery\":true%' AND role<>'admin' ORDER BY name LIMIT 1000")
    .filter((u) => readAccess(u).features.recovery === true).map((u) => ({ id: u.id, name: u.name, email: u.email, phone: parse(u.profile, {})?.phone || "", since: rows.find((r) => r.id === u.id)?.decided_at || null }));
  const calls = db.all(`SELECT c.id, c.phone, c.note, c.created_at AS at, c.handled_at AS handled, u.id AS user_id, u.name, u.email FROM recovery_calls c JOIN users u ON u.id=c.user_id ORDER BY c.handled_at IS NOT NULL, c.created_at DESC LIMIT 100`);
  return { pending: rows.filter((r) => r.status === "pending").map(who), answered: rows.filter((r) => r.status !== "pending").slice(0, 50).map(who), granted, calls, contacts: helpContacts() };
}

/* ---------- help contacts (editable by administrators) ---------- */

export function helpContacts() {
  const saved = getSetting("recoveryContacts", null);
  return Array.isArray(saved) && saved.length ? saved : DEFAULT_CONTACTS;
}
export function saveHelpContacts(input) {
  if (input === null) { putSetting("recoveryContacts", null); return helpContacts(); }
  const clean = (Array.isArray(input) ? input : []).map((c) => ({ name: str(c?.name, 120), phone: str(c?.phone, 40), note: str(c?.note, 400), ha: str(c?.ha, 300), kind: ["drugs", "crisis", "emergency", "centre", "other"].includes(c?.kind) ? c.kind : "other" }))
    .filter((c) => c.name && c.phone).slice(0, 30);
  if (!clean.length) throw new HttpError(400, "Keep at least one contact with a name and a phone number.");
  putSetting("recoveryContacts", clean);
  return helpContacts();
}

/** The learner asks a person to call them (they choose the number). Administrators are told; nothing else is shared. */
export function askForCall(user, { phone = "", note = "" } = {}) {
  ensureRecovery();
  const p = str(phone, 40) || parse(db.get("SELECT profile FROM users WHERE id=?", user.id)?.profile, {})?.phone || "";
  if (!/\d{7,}/.test(p.replace(/\D/g, ""))) throw new HttpError(400, "Add the phone number to call.");
  const open = db.get("SELECT id FROM recovery_calls WHERE user_id=? AND handled_at IS NULL", user.id);
  if (open) db.run("UPDATE recovery_calls SET phone=?, note=?, created_at=? WHERE id=?", p, str(note, 300) || null, now(), open.id);
  else db.run("INSERT INTO recovery_calls (id, user_id, phone, note, created_at) VALUES (?,?,?,?,?)", "rc_" + randomUUID(), user.id, p, str(note, 300) || null, now());
  tellAdmins({ kind: "recovery", title: "A learner asked to be called", body: `${user.name} asked someone to call them on ${p}. See Administration → Reset & Rise.`, url: "/admin/recovery" });
  return { ok: true, phone: p };
}
export function callHandled(admin, id) {
  ensureRecovery();
  return db.run("UPDATE recovery_calls SET handled_at=?, handled_by=? WHERE id=? AND handled_at IS NULL", now(), admin.id, String(id)).changes > 0;
}

/* ---------- the learner's own space ---------- */

const daysBetween = (a, b) => Math.max(0, Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86_400_000));
const cleanPlan = (p = {}) => ({
  substances: list(p.substances, 12, 80).filter((x) => DRUGS.some((d) => d.id === x) || x.length > 1),
  reasons: list(p.reasons), triggers: list(p.triggers), warnings: list(p.warnings), instead: list(p.instead), places: list(p.places),
  people: (Array.isArray(p.people) ? p.people : []).map((x) => ({ name: str(x?.name, 60), phone: str(x?.phone, 30) })).filter((x) => x.name).slice(0, 8),
  goal: str(p.goal, 400), lang: p.lang === "ha" ? "ha" : "en",
});

const INTAKE_AGE = new Set(["under18", "18-24", "25-34", "35plus", "prefer-not"]);
const INTAKE_FREQUENCY = new Set(["daily", "weekly", "sometimes", "stopped", "prefer-not"]);
const INTAKE_GOAL = new Set(["stop", "reduce", "unsure", "support"]);
const INTAKE_CARE = new Set(["connected", "looking", "not-yet", "prefer-not"]);
function cleanIntake(input = {}) {
  const substanceIds = new Set(DRUGS.map((d) => d.id));
  return {
    ageBand: INTAKE_AGE.has(input.ageBand) ? input.ageBand : "prefer-not",
    substances: list(input.substances, 12, 40).filter((id) => substanceIds.has(id)),
    frequency: INTAKE_FREQUENCY.has(input.frequency) ? input.frequency : "prefer-not",
    goal: INTAKE_GOAL.has(input.goal) ? input.goal : "support",
    care: INTAKE_CARE.has(input.care) ? input.care : "prefer-not",
    supporter: { name: str(input.supporter?.name, 60), phone: str(input.supporter?.phone, 30) },
    shareWithSimrah: input.shareWithSimrah === true,
    updatedAt: now(),
  };
}

export function mySpace(user, today) {
  ensureRecovery();
  const day = validDay(today) ? today : new Date().toISOString().slice(0, 10);
  const p = db.get("SELECT * FROM recovery_profile WHERE user_id=?", user.id);
  const days = p?.start_day ? daysBetween(p.start_day, day) : null;
  const checkins = db.all("SELECT day, mood, craving, used, triggers, note FROM recovery_checkins WHERE user_id=? ORDER BY day DESC LIMIT 60", user.id)
    .map((c) => ({ ...c, used: !!c.used, triggers: parse(c.triggers, []) }));
  return {
    start: p?.start_day || null, days, longest: Math.max(p?.longest || 0, days || 0), restarts: p?.restarts || 0,
    plan: cleanPlan(parse(p?.plan, {}) || {}), intake: parse(p?.intake, null), checkins, today: checkins.find((c) => c.day === day) || null, day,
  };
}
function upsertProfile(userId, patch) {
  const p = db.get("SELECT * FROM recovery_profile WHERE user_id=?", userId);
  const row = { start_day: p?.start_day || null, longest: p?.longest || 0, restarts: p?.restarts || 0, plan: p?.plan || json(cleanPlan()), intake: p?.intake || null, ...patch };
  db.run("INSERT OR REPLACE INTO recovery_profile (user_id, start_day, longest, restarts, plan, updated_at, intake) VALUES (?,?,?,?,?,?,?)", userId, row.start_day, row.longest, row.restarts, row.plan, now(), row.intake);
}
/** Enrollment is an optional support profile; it is returned only to the learner and never to adminOverview(). */
export function saveIntake(user, input = {}) {
  ensureRecovery();
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new HttpError(400, "Complete the recovery support form first.");
  upsertProfile(user.id, { intake: json(cleanIntake(input)) });
  return mySpace(user, input.day);
}
export function setStart(user, start, today) {
  ensureRecovery();
  if (!validDay(start)) throw new HttpError(400, "Choose the date you stopped (or will stop).");
  upsertProfile(user.id, { start_day: start });
  return mySpace(user, today);
}
/** "I used: start again." The stretch so far is kept as the longest if it was, and nothing is deleted. */
export function restart(user, start, today) {
  ensureRecovery();
  const day = validDay(today) ? today : new Date().toISOString().slice(0, 10);
  const from = validDay(start) ? start : day;
  const p = db.get("SELECT * FROM recovery_profile WHERE user_id=?", user.id);
  const sofar = p?.start_day ? daysBetween(p.start_day, day) : 0;
  upsertProfile(user.id, { start_day: from, longest: Math.max(p?.longest || 0, sofar), restarts: (p?.restarts || 0) + 1 });
  return mySpace(user, day);
}
export function savePlan(user, plan, today) {
  ensureRecovery();
  upsertProfile(user.id, { plan: json(cleanPlan(plan)) });
  return mySpace(user, today);
}
export function checkIn(user, b = {}) {
  ensureRecovery();
  if (!validDay(b.day)) throw new HttpError(400, "Which day is this check-in for?");
  const mood = Math.round(Number(b.mood)), craving = Math.round(Number(b.craving));
  if (!(mood >= 1 && mood <= 5)) throw new HttpError(400, "How are you feeling? Choose one.");
  db.run("INSERT OR REPLACE INTO recovery_checkins (user_id, day, mood, craving, used, triggers, note, created_at) VALUES (?,?,?,?,?,?,?,?)",
    user.id, b.day, mood, craving >= 0 && craving <= 10 ? craving : null, b.used ? 1 : 0, json(list(b.triggers, 12, 40)), str(b.note, 600) || null, now());
  return mySpace(user, b.day);
}
export function deleteEverything(user) {
  ensureRecovery();
  for (const t of ["recovery_profile", "recovery_checkins", "recovery_chat", "recovery_calls"]) db.run(`DELETE FROM ${t} WHERE user_id=?`, user.id);
  return { ok: true };
}

/* ---------- the chat ---------- */

export { isCrisis };
export const chatToday = (user) => { ensureRecovery(); return db.get("SELECT COUNT(*) AS n FROM recovery_chat WHERE user_id=? AND role='user' AND created_at>=?", user.id, new Date(Date.now() - 86_400_000).toISOString()).n; };
export function chatHistory(user) {
  ensureRecovery();
  return db.all("SELECT id, role, text, crisis, created_at AS at FROM recovery_chat WHERE user_id=? ORDER BY created_at DESC, rowid DESC LIMIT 60", user.id).reverse().map((m) => ({ ...m, crisis: !!m.crisis }));
}
export const clearChat = (user) => { ensureRecovery(); db.run("DELETE FROM recovery_chat WHERE user_id=?", user.id); return { ok: true }; };

const RULES = `You are Simrah, a warm, calm and non-judgemental digital recovery companion inside Reset & Rise, for people in Nigeria who want support around drugs or alcohol. You are not a doctor, therapist, human recovery sponsor, emergency monitor or treatment provider. You speak respectfully, without shame or stigma. No emojis.

What you know: recovery, cravings, triggers and relapse; motivational interviewing; coping skills (delaying, urge surfing, HALT, grounding, slow breathing, changing place, calling someone); family, money, work and stigma in Nigeria; and how to find treatment (NDLEA's free 24-hour helpline 0800 1020 3040, federal neuro-psychiatric hospitals, teaching hospitals). Use the compact reference below only for a substance actually named in the recent conversation; if you are unsure what the person means, ask instead of guessing.

Firm safety rules:
1. Never give doses, ways to take, prepare, buy, hide, test or combine any drug, or tapering or detox schedules, or advice on prescription medicines. Say a doctor who sees them must decide.
2. If they use alcohol, benzodiazepines (diazepam, Rohypnol, Lexotan, Exol-5, carisoprodol pills) or opioids (codeine, tramadol, tapentadol, heroin, pentazocine) daily and want to stop, warn clearly that stopping suddenly can be dangerous (fits, delirium, death with alcohol and sedatives; dehydration with opioids; fits with tramadol) and that they should stop with medical supervision.
3. After a break, tolerance falls: using the old amount can kill. Say so when they mention going back.
4. If there is any sign of overdose, a medical emergency, self-harm or suicidal thoughts, put safety first: tell them to call 112 or go to the nearest hospital now, or call SURPIN free on 0800 078 7746, stay with someone, and keep away from pills, drink and insecticide. Be warm and direct.
5. If they slipped, respond with no shame at all: they are still on the journey; help them stay safe and learn from it.
6. Never diagnose. Never promise a cure. Never suggest chaining, beating or forced "deliverance" as treatment; those are abuse.
7. Respect their faith; offer it as a source of strength when they bring it up, without preaching.
8. When the person says they are under 18, encourage them to involve a safe trusted adult and a qualified health professional. Never promise secrecy from a caregiver where someone may be in danger.
Keep answers short (under 180 words), practical, with one clear next step. Ask one question back when it helps them think.`;

export async function chat(user, { q, lang = "en", day = null, ai = true } = {}) {
  ensureRecovery();
  const question = str(q, 1200);
  if (question.length < 2) throw new HttpError(400, "Write what's on your mind.");
  const crisis = isCrisis(question);
  if (chatToday(user) >= CHAT_PER_DAY && !crisis) throw new HttpError(429, `That's ${CHAT_PER_DAY} messages in the last 24 hours. Simrah will be back soon. For now, open "Craving now" for tools, or call the NDLEA line free on 0800 1020 3040 to talk to a person.`);
  const history = db.all("SELECT role, text FROM recovery_chat WHERE user_id=? ORDER BY created_at DESC, rowid DESC LIMIT 6", user.id).reverse();
  const space = mySpace(user, day);
  const recentText = [...history.filter((m) => m.role === "user").map((m) => m.text), question].join("\n");
  const drugNote = drugBriefFor(recentText);
  const wantsPersonalContext = /\b(my|i|i'm|today|craving|trigger|slip|used|stopped|stop|withdraw|again)\b/i.test(question);
  const shareProfile = space.intake?.shareWithSimrah === true;
  const about = wantsPersonalContext && shareProfile
    ? `Learner-selected enrollment context (not a diagnosis): age group ${space.intake.ageBand}; substance categories ${space.intake.substances.map((id) => DRUGS.find((d) => d.id === id)?.name || id).join(", ") || "not shared"}; reported pattern ${space.intake.frequency}; goal ${space.intake.goal}.`.slice(0, 460)
    : "";
  const system = `${RULES}${drugNote ? `\n\nRelevant substance reference:\n${drugNote}` : ""}${about ? `\n\nPrivate support context (do not repeat unless useful): ${about}` : ""}\n${cleanLang(lang) === "en" ? "Answer in clear, simple English. If they write in another language, answer in that language." : answerIn(lang, { extra: "Keep drug names as people say them." })}${crisis ? "\nTHE LATEST MESSAGE MAY BE A CRISIS. Lead with safety as rule 4 says, then be with them." : ""}`;
  const messages = [...history.map((m) => ({ role: m.role === "user" ? "user" : "assistant", parts: [{ text: m.text }] })), { role: "user", parts: [{ text: question }] }];
  let answer = "";
  // v3.4 the AI off, over its budget or not answering: her own checked guides answer, so nobody is met with an error here
  if (ai) { try { answer = String(await complete({ system, messages, maxTokens: 420, purpose: "recovery-chat", userId: user.id, fast: true })).trim().slice(0, 2600); } catch (e) { console.warn("[recovery]", e.message); } }
  const own = !answer; if (own) answer = ownReply(question, cleanLang(lang)).answer;
  const t = now();
  db.run("INSERT INTO recovery_chat (id, user_id, role, text, crisis, created_at) VALUES (?,?,?,?,?,?)", "rm_" + randomUUID(), user.id, "user", question, crisis ? 1 : 0, t);
  if (answer) db.run("INSERT INTO recovery_chat (id, user_id, role, text, crisis, created_at) VALUES (?,?,?,?,?,?)", "rm_" + randomUUID(), user.id, "simrah", answer, 0, new Date(Date.parse(t) + 1).toISOString());
  db.run("DELETE FROM recovery_chat WHERE user_id=? AND id NOT IN (SELECT id FROM recovery_chat WHERE user_id=? ORDER BY created_at DESC LIMIT ?)", user.id, user.id, KEEP_CHAT);
  return { answer, own, crisis, safety: crisis ? CRISIS[lang === "ha" ? "ha" : "en"] : null, left: Math.max(0, CHAT_PER_DAY - chatToday(user)) };
}

/** For the Administration page's badge: requests and call-backs still waiting. */
export function recoveryWaiting() {
  ensureRecovery();
  return db.get("SELECT COUNT(*) AS n FROM recovery_requests WHERE status='pending'").n + db.get("SELECT COUNT(*) AS n FROM recovery_calls WHERE handled_at IS NULL").n;
}
