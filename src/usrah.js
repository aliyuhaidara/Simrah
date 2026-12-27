import { randomBytes, randomUUID } from "node:crypto";
import { db, json, now, parse } from "./db.js";
import { notifyUser } from "./inbox.js";
import { readProfile } from "./engine/profile.js";
import { normalizeEmail } from "./auth.js";
import { ABSENCE_REASONS, COUPLE_ROLES, FAMILY_ROLES, KINDS, NOTE_KINDS, ROLES } from "../public/js/deen/together.js";
import { sessionById } from "../public/js/deen/togetherYear.js";
import { issue } from "./books.js";
import { PASS } from "../public/js/deen/exam.js";
import { ACADEMIES, academyLesson, academyLessons } from "../public/js/deen/academy.js";
import { deepExists, deepLesson, startDeepExam, submitDeepExam } from "./deenDeep.js";
import { complete } from "./engine/ai.js";
import { aiEnabled } from "./config.js";
import { unlimited } from "./access.js";
import { answerIn, cleanLang } from "./answerLangs.js";

/*
 * v1.24 Nikah and Usrah: a couple, or a whole family, learning the deen together in My Deen.
 *
 * - A circle is a couple (husband and wife) or a family (father, mother, sons, daughters, grandparents, a guardian).
 *   A role must match the member's gender. A wife is in one couple circle; a husband may be in up to four.
 * - Members join by an invitation: a link to share, or straight to someone who already has an account (by their email
 *   or WhatsApp number), who then sees it in My Deen and gets a notification.
 * - A session starts "gathering": each member confirms they are present, or gives a reason they can't be; another
 *   member must accept the reason. When everyone is present or excused, the session is live. Then it's finished.
 * - Leaving needs another member's approval (it is approved by itself after seven days if no one answers).
 * - Members share gratitude, du'a requests, ideas and goals, and share out the Qur'an for a family khatm.
 * In a family the parents, grandparents and a guardian lead (invite and start sessions); in a couple both do.
 */
const err = (status, message) => Object.assign(new Error(message), { status });
const str = (v, n) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, n) : "");
const first = (name) => String(name || "").split(" ")[0] || "Someone";
const MAX_FAMILY = 20;
const MAX_FAMILIES = 3;
const MAX_COUPLES_HUSBAND = 4;
const INVITE_DAYS = 14;
const LEAVE_AUTO_DAYS = 7;

export const normPhone = (v) => {
  let d = String(v || "").replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("0")) d = "234" + d.slice(1);
  return d.length >= 10 && d.length <= 15 ? d : "";
};
const genderOf = (u) => readProfile(u).gender || "";
const userRow = (id) => db.get("SELECT id, name, email, role, profile, avatar_at, wa_phone FROM users WHERE id=? AND COALESCE(suspended,0)=0", id);

function checkRole(user, kind, role) {
  const r = ROLES[role];
  if (!r || r.kind !== kind) throw err(400, kind === "couple" ? "In Nikah you are the husband or the wife." : "Choose your role in the family.");
  const g = genderOf(user);
  if (r.gender && g && g !== r.gender) throw err(400, `${r.name} is for a ${r.gender === "male" ? "brother" : "sister"}. Choose the role that fits you.`);
  if (r.gender && !g) throw err(400, "Set male or female in your profile first.");
}
function checkLimits(user, kind, role) {
  if (kind === "couple") {
    const n = db.get("SELECT COUNT(*) AS n FROM usrah_members m JOIN usrah_groups g ON g.id=m.group_id WHERE m.user_id=? AND g.kind='couple'", user.id).n;
    if (role === "wife" && n >= 1) throw err(409, "You are already in a Nikah circle.");
    if (role === "husband" && n >= MAX_COUPLES_HUSBAND) throw err(409, "You can be in at most four Nikah circles.");
  } else {
    const n = db.get("SELECT COUNT(*) AS n FROM usrah_members m JOIN usrah_groups g ON g.id=m.group_id WHERE m.user_id=? AND g.kind='family'", user.id).n;
    if (n >= MAX_FAMILIES) throw err(409, `You can be in up to ${MAX_FAMILIES} family circles.`);
  }
}

const groupRow = (id) => db.get("SELECT * FROM usrah_groups WHERE id=?", id);
const membersOf = (groupId) => db.all("SELECT m.user_id, m.role, m.joined_at, u.name, u.avatar_at FROM usrah_members m JOIN users u ON u.id=m.user_id WHERE m.group_id=? ORDER BY m.joined_at", groupId);
const memberOf = (groupId, userId) => db.get("SELECT * FROM usrah_members WHERE group_id=? AND user_id=?", groupId, userId);
const isLead = (role) => !!ROLES[role]?.lead;

/** The circle, if the user is in it (administrators may look into any). */
function mine(user, groupId) {
  const g = groupRow(groupId);
  const m = g && memberOf(groupId, user.id);
  if (!g || (!m && user.role !== "admin")) throw err(404, "That circle isn't one of yours.");
  return { g, m };
}
function mustLead(user, g, m) {
  if (user.role === "admin") return;
  if (!m || (g.kind === "family" && !isLead(m.role))) throw err(403, "In a family circle, the parents (or a grandparent or guardian) do this.");
}
async function tell(userIds, msg) {
  for (const id of new Set(userIds)) await notifyUser(id, { kind: "usrah", ...msg }).catch(() => {});
}
const others = (groupId, userId) => membersOf(groupId).map((x) => x.user_id).filter((id) => id !== userId);

/* ---------- circles ---------- */
export function createGroup(user, { kind, name, role }) {
  if (!KINDS[kind]) throw err(400, "Nikah or Usrah?");
  checkRole(user, kind, role);
  checkLimits(user, kind, role);
  const id = randomUUID();
  const title = str(name, 60) || (kind === "couple" ? `${first(user.name)}'s Nikah circle` : `The ${String(user.name || "").split(" ").at(-1) || first(user.name)} family`);
  db.tx(() => {
    db.run("INSERT INTO usrah_groups (id, kind, name, created_by, data, created_at) VALUES (?,?,?,?,?,?)", id, kind, title, user.id, json({}), now());
    db.run("INSERT INTO usrah_members (group_id, user_id, role, joined_at) VALUES (?,?,?,?)", id, user.id, role, now());
  });
  return id;
}

export function renameGroup(user, groupId, name) {
  const { g, m } = mine(user, groupId);
  mustLead(user, g, m);
  const n = str(name, 60);
  if (n.length < 2) throw err(400, "Give the circle a name.");
  db.run("UPDATE usrah_groups SET name=? WHERE id=?", n, groupId);
}

/** My circles and the invitations waiting for me. */
export function myCircles(user) {
  autoLeave();
  const groups = db.all("SELECT g.*, m.role FROM usrah_members m JOIN usrah_groups g ON g.id=m.group_id WHERE m.user_id=? ORDER BY g.created_at", user.id).map((g) => {
    const open = db.get("SELECT id, lesson_id, status FROM usrah_sessions WHERE group_id=? AND status IN ('gathering','live') ORDER BY created_at DESC LIMIT 1", g.id);
    const mineAtt = open && db.get("SELECT status, decision FROM usrah_attendance WHERE session_id=? AND user_id=?", open.id, user.id);
    return {
      id: g.id, kind: g.kind, name: g.name, role: g.role, members: membersOf(g.id).map((x) => ({ name: first(x.name), role: x.role })),
      done: academyDone(g.id, g.kind).size, total: academyLessons(g.kind).length,
      open: open ? { id: open.id, lesson: open.lesson_id, status: open.status, needsMe: open.status === "gathering" && (!mineAtt || (mineAtt.status === "absent" && mineAtt.decision === "rejected")) } : null,
    };
  });
  const invites = db.all("SELECT i.id, i.role, i.group_id, g.name, g.kind, u.name AS from_name FROM usrah_invites i JOIN usrah_groups g ON g.id=i.group_id JOIN users u ON u.id=i.invited_by WHERE i.to_user=? AND i.status='open' AND i.expires_at>?", user.id, now())
    .map((i) => ({ id: i.id, role: i.role, group: i.group_id, name: i.name, kind: i.kind, from: i.from_name }));
  return { groups, invites };
}

/* ---------- invitations ---------- */
export async function invite(user, groupId, { role, to = "" }) {
  const { g, m } = mine(user, groupId);
  mustLead(user, g, m);
  if (!ROLES[role] || ROLES[role].kind !== g.kind) throw err(400, "Choose the role of the person you're inviting.");
  const members = membersOf(groupId);
  if (g.kind === "couple") {
    if (members.length >= 2) throw err(409, "Your Nikah circle already has a husband and a wife.");
    if (members.some((x) => x.role === role)) throw err(400, `The circle already has a ${ROLES[role].name.toLowerCase()}. Invite your ${role === "husband" ? "wife" : "husband"}.`);
  } else if (members.length >= MAX_FAMILY) throw err(409, `A family circle can have up to ${MAX_FAMILY} members.`);
  // Someone who already has an account: found by their email or WhatsApp number, and told in the app.
  const t = String(to || "").trim();
  let target = null;
  if (t) {
    const phone = /@/.test(t) ? "" : normPhone(t);
    target = /@/.test(t) ? db.get("SELECT id, name, profile FROM users WHERE email=? AND COALESCE(suspended,0)=0", normalizeEmail(t)) : phone ? db.get("SELECT id, name, profile FROM users WHERE wa_phone=? AND COALESCE(suspended,0)=0", phone) : null;
    if (target?.id === user.id) throw err(400, "That's you.");
    if (target && memberOf(groupId, target.id)) throw err(409, "They're already in this circle.");
  }
  const code = randomBytes(6).toString("base64url").replace(/[-_]/g, "x").slice(0, 8).toUpperCase();
  const id = randomUUID();
  db.run("INSERT INTO usrah_invites (id, group_id, code, role, invited_by, to_user, status, created_at, expires_at) VALUES (?,?,?,?,?,?,?,?,?)",
    id, groupId, code, role, user.id, target?.id || null, "open", now(), new Date(Date.now() + INVITE_DAYS * 86400000).toISOString());
  if (target) await tell([target.id], { title: `${first(user.name)} invited you to ${g.kind === "couple" ? "a Nikah circle 💍" : `"${g.name}" 🏡`}`, body: `As ${ROLES[role].name.toLowerCase()}. Open My Deen → Together to accept.`, url: "/deen/together" });
  // The same words whether or not an account was found, so this can't be used to check who has an account.
  return { code, role, path: `/deen/together/join/${code}`, expires: INVITE_DAYS };
}

export function inviteInfo(code) {
  const i = db.get("SELECT i.*, g.name, g.kind, u.name AS from_name FROM usrah_invites i JOIN usrah_groups g ON g.id=i.group_id JOIN users u ON u.id=i.invited_by WHERE i.code=?", String(code || "").toUpperCase());
  if (!i || i.status !== "open" || i.expires_at < now()) throw err(404, "This invitation has expired or was already used. Ask for a new one.");
  return i;
}
export function previewInvite(code) {
  const i = inviteInfo(code);
  return { code: i.code, role: i.role, kind: i.kind, name: i.name, from: first(i.from_name), members: membersOf(i.group_id).map((x) => ({ name: first(x.name), role: x.role })) };
}

export async function acceptInvite(user, { code, id }) {
  const i = id ? db.get("SELECT i.*, g.name, g.kind FROM usrah_invites i JOIN usrah_groups g ON g.id=i.group_id WHERE i.id=? AND i.to_user=?", id, user.id) : inviteInfo(code);
  if (!i || i.status !== "open" || i.expires_at < now()) throw err(404, "This invitation has expired or was already used.");
  if (i.to_user && i.to_user !== user.id) throw err(403, "This invitation is for someone else.");
  if (memberOf(i.group_id, user.id)) throw err(409, "You're already in this circle.");
  checkRole(user, i.kind, i.role);
  checkLimits(user, i.kind, i.role);
  const members = membersOf(i.group_id);
  if (i.kind === "couple" && (members.length >= 2 || members.some((x) => x.role === i.role))) throw err(409, "This Nikah circle is already complete.");
  if (i.kind === "family" && members.length >= MAX_FAMILY) throw err(409, "This family circle is full.");
  db.tx(() => {
    db.run("INSERT INTO usrah_members (group_id, user_id, role, joined_at) VALUES (?,?,?,?)", i.group_id, user.id, i.role, now());
    db.run("UPDATE usrah_invites SET status='accepted', to_user=? WHERE id=?", user.id, i.id);
  });
  await tell(members.map((x) => x.user_id), { title: i.kind === "couple" ? `${first(user.name)} joined your Nikah circle 💍` : `${first(user.name)} joined ${i.name} 🏡`, body: `As ${ROLES[i.role].name.toLowerCase()}. Start your first session together.`, url: `/deen/together/${i.group_id}` });
  return i.group_id;
}
export function declineInvite(user, id) {
  const r = db.run("UPDATE usrah_invites SET status='declined' WHERE id=? AND to_user=? AND status='open'", id, user.id);
  if (!r.changes) throw err(404, "That invitation isn't waiting any more.");
}
export function cancelInvite(user, groupId, inviteId) {
  const { g, m } = mine(user, groupId);
  mustLead(user, g, m);
  db.run("UPDATE usrah_invites SET status='cancelled' WHERE id=? AND group_id=? AND status='open'", inviteId, groupId);
}

/* ---------- sessions, with attendance ---------- */
const openSession = (groupId) => db.get("SELECT * FROM usrah_sessions WHERE group_id=? AND status IN ('gathering','live') ORDER BY created_at DESC LIMIT 1", groupId);
const attendance = (sessionId) => db.all("SELECT * FROM usrah_attendance WHERE session_id=?", sessionId);

/** Live when every member is present, or absent with a reason another member accepted (and someone is present). */
function maybeLive(s) {
  if (s.status !== "gathering") return s.status;
  const att = new Map(attendance(s.id).map((a) => [a.user_id, a]));
  const members = membersOf(s.group_id);
  const ok = members.every((x) => { const a = att.get(x.user_id); return a && (a.status === "present" || (a.status === "absent" && a.decision === "accepted")); });
  const present = members.filter((x) => att.get(x.user_id)?.status === "present").length;
  if (ok && present >= (members.length > 1 ? 2 : 1)) {
    db.run("UPDATE usrah_sessions SET status='live', live_at=? WHERE id=?", now(), s.id);
    return "live";
  }
  if (ok && present < 2 && members.length > 1) {
    // Everyone else is excused: there's no one to learn with, so the session waits for another day.
    db.run("UPDATE usrah_sessions SET status='cancelled', done_at=? WHERE id=?", now(), s.id);
    return "cancelled";
  }
  return "gathering";
}

export async function startSession(user, groupId, lessonId) {
  const { g, m } = mine(user, groupId);
  mustLead(user, g, m);
  if (!m) throw err(403, "Only members start sessions.");
  if (membersOf(groupId).length < 2) throw err(409, g.kind === "couple" ? "Invite your spouse first: Nikah sessions are for the two of you." : "Invite at least one family member first.");
  if (openSession(groupId)) throw err(409, "A session is already open. Finish or cancel it first.");
  // v1.55 each session is a lesson of the circle's academy.
  const a = academyLesson(lessonId);
  if (!a || a.academy.kind !== g.kind) throw err(400, "Choose a lesson of your academy.");
  const lesson = a.lesson;
  const id = randomUUID();
  db.run("INSERT INTO usrah_sessions (id, group_id, lesson_id, status, started_by, created_at, data) VALUES (?,?,?,?,?,?,?)", id, groupId, lessonId, "gathering", user.id, now(), json({}));
  db.run("INSERT INTO usrah_attendance (session_id, user_id, status, at) VALUES (?,?,?,?)", id, user.id, "present", now());
  await tell(others(groupId, user.id), { title: `${lesson.title}: ${first(user.name)} started a session`, body: "Tap to say you're here, or tell them why you can't be.", url: `/deen/together/${groupId}` });
  return id;
}

export async function respond(user, sessionId, { status, reason }) {
  const s = db.get("SELECT * FROM usrah_sessions WHERE id=?", sessionId);
  if (!s || !memberOf(s.group_id, user.id)) throw err(404, "That session isn't in one of your circles.");
  if (s.status !== "gathering") throw err(409, s.status === "live" ? "The session has already started." : "That session is over.");
  if (!["present", "absent"].includes(status)) throw err(400, "Present or absent?");
  const why = str(reason, 200);
  if (status === "absent" && why.length < 3) throw err(400, "Say why you can't be there: someone in the circle will accept it.");
  db.run("INSERT INTO usrah_attendance (session_id, user_id, status, reason, decided_by, decision, at) VALUES (?,?,?,?,NULL,NULL,?) ON CONFLICT(session_id, user_id) DO UPDATE SET status=excluded.status, reason=excluded.reason, decided_by=NULL, decision=NULL, at=excluded.at",
    sessionId, user.id, status, status === "absent" ? why : null, now());
  if (status === "absent") await tell(others(s.group_id, user.id), { title: `${first(user.name)} can't make it`, body: `“${why}”. Accept the reason, or ask them to join.`, url: `/deen/together/${s.group_id}` });
  return maybeLive(s);
}

export async function decide(user, sessionId, memberId, decision) {
  const s = db.get("SELECT * FROM usrah_sessions WHERE id=?", sessionId);
  if (!s || !memberOf(s.group_id, user.id)) throw err(404, "That session isn't in one of your circles.");
  if (memberId === user.id) throw err(403, "Someone else in the circle accepts your reason.");
  if (!["accepted", "rejected"].includes(decision)) throw err(400, "Accept or not?");
  const a = db.get("SELECT * FROM usrah_attendance WHERE session_id=? AND user_id=?", sessionId, memberId);
  if (!a || a.status !== "absent") throw err(404, "There's no reason waiting for an answer.");
  db.run("UPDATE usrah_attendance SET decided_by=?, decision=? WHERE session_id=? AND user_id=?", user.id, decision, sessionId, memberId);
  await tell([memberId], decision === "accepted"
    ? { title: `${first(user.name)} accepted your reason`, body: "You're excused from this session. We'll miss you.", url: `/deen/together/${s.group_id}` }
    : { title: `${first(user.name)} would like you to join`, body: "Your reason wasn't accepted this time. Join the session, or give another reason.", url: `/deen/together/${s.group_id}` });
  return maybeLive(s);
}

/* ---------- v1.55 the academy: lessons studied together, each member's exams, and the diploma ---------- */
/** The academy lessons this circle has studied together (each counted once). */
function academyDone(groupId, kind) {
  const ids = new Set(academyLessons(kind).map((x) => x.id));
  return new Set(db.all("SELECT DISTINCT lesson_id FROM usrah_sessions WHERE group_id=? AND status='done'", groupId).map((r) => r.lesson_id).filter((id) => ids.has(id)));
}
const DIPLOMA = { couple: "nikahdip", family: "usrahdip" };
/** A member's best academy exam scores: { lessonId: score }. */
export function academyScores(userId) {
  deepExists(""); // makes sure the table is there
  return Object.fromEntries(db.all("SELECT lesson_id, score FROM academy_scores WHERE user_id=?", userId).map((r) => [r.lesson_id, r.score]));
}
function memberNeeds(userId, g) {
  const scores = academyScores(userId);
  const list = academyLessons(g.kind);
  return { examsPassed: list.filter((x) => (scores[x.id] ?? -1) >= PASS).length, exams: list.length };
}
function lessonOf(g, lessonId) {
  const a = academyLesson(lessonId);
  if (!a || a.academy.kind !== g.kind) throw err(404, "That lesson isn't in your academy.");
  return a;
}
/** The full lesson for a member of the circle (written once for every circle; { status: "writing" } meanwhile). */
export function circleLesson(user, groupId, lessonId, { assertBudget, lang = "" } = {}) {
  const { g, m } = mine(user, groupId);
  lessonOf(g, lessonId);
  const r = deepLesson(user, lessonId, { assertBudget, lang });
  const done = academyDone(groupId, g.kind).has(lessonId);
  return { ...r, together: done, best: m ? academyScores(user.id)[lessonId] ?? null : null };
}
/** A member's exam paper. The circle must have studied the lesson together: reaching the exam in a live session for it finishes the session. */
export function startCircleExam(user, groupId, lessonId, { lang = "" } = {}) {
  const { g, m } = mine(user, groupId);
  if (!m) throw err(403, "Only members of the circle take its exams.");
  lessonOf(g, lessonId);
  if (!academyDone(groupId, g.kind).has(lessonId)) {
    const s = openSession(groupId);
    if (s && s.lesson_id === lessonId && maybeLive(s) === "live") db.run("UPDATE usrah_sessions SET status='done', done_at=? WHERE id=?", now(), s.id);
    else throw err(409, "Study this lesson together first, then each of you takes its exam.");
  }
  return startDeepExam(user, lessonId, { lang });
}
export function submitCircleExam(user, groupId, paperId, answers) {
  const { g, m } = mine(user, groupId);
  if (!m) throw err(403, "Only members of the circle take its exams.");
  const r = submitDeepExam(user, paperId, answers);
  const issued = r.passed ? issueDiploma(groupId) : null;
  const cert = issued?.[user.id];
  if (cert?.fresh) for (const [uid, c] of Object.entries(issued)) if (c.fresh) tell([uid], { title: g.kind === "couple" ? "Your Nikah Academy diploma is ready 💍" : "Your Usrah Academy diploma is ready 🏡", body: "Every lesson studied together and every exam passed. Alhamdulillah!", url: `/cert/${c.id}` }).catch(() => {});
  return { ...r, certificate: cert || null, needs: memberNeeds(user.id, g) };
}

/**
 * Each member gets their own copy of the academy's diploma once the circle has studied every lesson together and that
 * member has passed every lesson's exam. It doesn't depend on Deen Academy.
 */
export function issueDiploma(groupId) {
  const g = groupRow(groupId);
  if (!g) return null;
  const list = academyLessons(g.kind);
  if (academyDone(g.id, g.kind).size < list.length) return null;
  const A = ACADEMIES[g.kind];
  const members = membersOf(g.id);
  const out = {};
  for (const x of members) {
    const scores = academyScores(x.user_id);
    if (list.some((l) => (scores[l.id] ?? -1) < PASS)) continue;
    const avg = Math.round(list.reduce((n, l) => n + scores[l.id], 0) / list.length);
    const detail = { circle: g.name, members: members.map((y) => ({ name: y.name, role: y.role })), lessons: list.length, subjects: A.subjects.length, since: g.created_at, circleKind: g.kind, academy: A.name,
      transcript: A.subjects.map((sub) => ({ title: sub.title, score: Math.round(sub.lessons.reduce((n, l) => n + scores[l.id], 0) / sub.lessons.length) })) };
    const r = issue({ id: x.user_id }, DIPLOMA[g.kind], g.id, A.diploma, detail, avg);
    if (r) out[x.user_id] = r;
  }
  return out;
}
/** Kept for old links: before 1.55 the circles' year needed Deen Academy. Nothing waits on it now. */
export function issueCircleCertificates() {}
/** Kept for circles that took a session exam before 1.55 (the old 52-session year). */
export function sessionScores(userId) {
  db.exec("CREATE TABLE IF NOT EXISTS usrah_exams (user_id TEXT NOT NULL, lesson_id TEXT NOT NULL, score INTEGER NOT NULL, at TEXT NOT NULL, PRIMARY KEY (user_id, lesson_id))");
  return Object.fromEntries(db.all("SELECT lesson_id, score FROM usrah_exams WHERE user_id=?", userId).map((r) => [r.lesson_id, r.score]));
}

export function finishSession(user, sessionId, { takeaway } = {}) {
  const s = db.get("SELECT * FROM usrah_sessions WHERE id=?", sessionId);
  if (!s || !memberOf(s.group_id, user.id)) throw err(404, "That session isn't in one of your circles.");
  const t = str(takeaway, 300);
  const data = parse(s.data, {}) || {};
  if (t) data.takeaways = { ...(data.takeaways || {}), [user.id]: t };
  if (s.status === "live") db.run("UPDATE usrah_sessions SET status='done', done_at=?, data=? WHERE id=?", now(), json(data), sessionId);
  else if (s.status === "done") db.run("UPDATE usrah_sessions SET data=? WHERE id=?", json(data), sessionId);
  else throw err(409, "The session hasn't started yet: everyone needs to confirm first.");
  // Each member now takes the lesson's exam on their own (v1.55 the diploma is issued when the last one is passed).
  const issued = issueDiploma(s.group_id);
  return { certificate: issued?.[user.id]?.id || null, exam: { group: s.group_id, lesson: s.lesson_id } };
}
export function cancelSession(user, sessionId) {
  const s = db.get("SELECT * FROM usrah_sessions WHERE id=?", sessionId);
  if (!s || !memberOf(s.group_id, user.id)) throw err(404, "That session isn't in one of your circles.");
  const g = groupRow(s.group_id);
  if (s.started_by !== user.id) mustLead(user, g, memberOf(s.group_id, user.id));
  if (!["gathering", "live"].includes(s.status)) throw err(409, "That session is already closed.");
  db.run("UPDATE usrah_sessions SET status='cancelled', done_at=? WHERE id=?", now(), sessionId);
}

/* ---------- leaving, with another member's approval ---------- */
function removeMember(groupId, userId) {
  db.tx(() => {
    db.run("DELETE FROM usrah_members WHERE group_id=? AND user_id=?", groupId, userId);
    if (!db.get("SELECT 1 FROM usrah_members WHERE group_id=?", groupId)) {
      for (const t of ["usrah_invites", "usrah_leave", "usrah_notes"]) db.run(`DELETE FROM ${t} WHERE group_id=?`, groupId);
    ensureTalk(); db.run("DELETE FROM usrah_talk WHERE group_id=?", groupId);
      db.run("DELETE FROM usrah_attendance WHERE session_id IN (SELECT id FROM usrah_sessions WHERE group_id=?)", groupId);
      db.run("DELETE FROM usrah_sessions WHERE group_id=?", groupId);
      db.run("DELETE FROM usrah_groups WHERE id=?", groupId);
    }
  });
}
/** Requests that waited a week with no answer are approved. */
export function autoLeave() {
  const old = new Date(Date.now() - LEAVE_AUTO_DAYS * 86400000).toISOString();
  for (const r of db.all("SELECT * FROM usrah_leave WHERE status='pending' AND created_at<?", old)) {
    db.run("UPDATE usrah_leave SET status='approved', decided_by='auto', decided_at=? WHERE id=?", now(), r.id);
    removeMember(r.group_id, r.user_id);
  }
}
export async function requestLeave(user, groupId, reason) {
  const { g, m } = mine(user, groupId);
  if (!m) throw err(404, "You're not in this circle.");
  const rest = others(groupId, user.id);
  if (!rest.length) { removeMember(groupId, user.id); return { left: true }; }
  if (db.get("SELECT 1 FROM usrah_leave WHERE group_id=? AND user_id=? AND status='pending'", groupId, user.id)) throw err(409, "You've already asked to leave. Someone in the circle will answer.");
  const why = str(reason, 300);
  if (why.length < 3) throw err(400, "Say why you'd like to leave.");
  db.run("INSERT INTO usrah_leave (id, group_id, user_id, reason, status, created_at) VALUES (?,?,?,?,?,?)", randomUUID(), groupId, user.id, why, "pending", now());
  await tell(rest, { title: `${first(user.name)} asked to leave ${g.kind === "couple" ? "your Nikah circle" : g.name}`, body: `“${why}”. Approve or talk it over together.`, url: `/deen/together/${groupId}` });
  return { pending: true };
}
export async function decideLeave(user, leaveId, approve) {
  const r = db.get("SELECT * FROM usrah_leave WHERE id=? AND status='pending'", leaveId);
  if (!r) throw err(404, "That request isn't waiting any more.");
  if (user.role !== "admin" && (!memberOf(r.group_id, user.id) || r.user_id === user.id)) throw err(403, "Another member of the circle answers this.");
  db.run("UPDATE usrah_leave SET status=?, decided_by=?, decided_at=? WHERE id=?", approve ? "approved" : "rejected", user.id, now(), leaveId);
  if (approve) removeMember(r.group_id, r.user_id);
  await tell([r.user_id], approve ? { title: "You've left the circle", body: `${first(user.name)} approved your request. May Allah keep you well.`, url: "/deen/together" } : { title: `${first(user.name)} would like you to stay`, body: "Your request to leave wasn't approved. Talk it over together.", url: `/deen/together/${r.group_id}` });
}
export function withdrawLeave(user, groupId) {
  db.run("UPDATE usrah_leave SET status='withdrawn', decided_at=? WHERE group_id=? AND user_id=? AND status='pending'", now(), groupId, user.id);
}

/* ---------- notes: gratitude, du'a requests, ideas and goals ---------- */
// v1.55.1 the wall: notes can be for one member ("to"), get reactions and short replies, and be pinned by a parent
// (or either spouse). The reactions are a fixed set; ameen is the du'a request's own.
export const REACTIONS = ["heart", "ameen", "mashallah", "smile", "strong"];
export async function addNote(user, groupId, { kind, text, to = "" }) {
  const { m } = mine(user, groupId);
  if (!m) throw err(403, "Only members post here.");
  if (!NOTE_KINDS[kind]) throw err(400, "Gratitude, du'a, idea or goal?");
  const t = str(text, 400);
  if (t.length < 2) throw err(400, "Write something first.");
  if (db.get("SELECT COUNT(*) AS n FROM usrah_notes WHERE group_id=? AND user_id=? AND created_at>?", groupId, user.id, new Date(Date.now() - 86400000).toISOString()).n >= 30) throw err(429, "That's a lot for one day. Come back tomorrow.");
  const toId = to && to !== user.id && memberOf(groupId, String(to)) ? String(to) : null;
  db.run("INSERT INTO usrah_notes (id, group_id, user_id, kind, text, data, created_at) VALUES (?,?,?,?,?,?,?)", randomUUID(), groupId, user.id, kind, t, json(toId ? { to: toId } : {}), now());
  if (kind === "dua") await tell(others(groupId, user.id), { title: `${first(user.name)} asked for your du'a 🤲`, body: t.slice(0, 140), url: `/deen/together/${groupId}#wall` });
  else if (toId) await tell([toId], { title: `${first(user.name)} wrote something for you 💌`, body: t.slice(0, 140), url: `/deen/together/${groupId}#wall` });
}
export function updateNote(user, groupId, noteId, { done, ameen, remove, react, reply, unreply, pin }) {
  const { g, m } = mine(user, groupId);
  const n = db.get("SELECT * FROM usrah_notes WHERE id=? AND group_id=?", noteId, groupId);
  if (!n || !m) throw err(404, "That note is gone.");
  if (remove) {
    if (n.user_id !== user.id && !(isLead(m.role) && membersOf(groupId).length)) throw err(403, "Only the person who wrote it (or a parent) can remove it.");
    db.run("DELETE FROM usrah_notes WHERE id=?", noteId);
    return;
  }
  const data = parse(n.data, {}) || {};
  if (done !== undefined && n.kind === "goal") data.done = done ? now() : undefined;
  if (ameen) data.ameen = [...new Set([...(data.ameen || []), user.id])];
  if (react) {
    if (!REACTIONS.includes(react)) throw err(400, "That reaction isn't one of the wall's.");
    if (react === "ameen") data.ameen = (data.ameen || []).includes(user.id) ? data.ameen.filter((x) => x !== user.id) : [...(data.ameen || []), user.id];
    else {
      const r = { ...(data.reactions || {}) };
      const list = r[react] || [];
      r[react] = list.includes(user.id) ? list.filter((x) => x !== user.id) : [...list, user.id];
      if (!r[react].length) delete r[react];
      data.reactions = r;
    }
  }
  if (reply !== undefined) {
    const t = str(reply, 300);
    if (t.length < 1) throw err(400, "Write a reply first.");
    data.replies = [...(data.replies || []), { id: randomUUID().slice(0, 12), by: user.id, text: t, at: now() }].slice(-30);
    if (n.user_id !== user.id) tell([n.user_id], { title: `${first(user.name)} replied on the wall`, body: t.slice(0, 140), url: `/deen/together/${groupId}#wall` }).catch(() => {});
  }
  if (unreply) data.replies = (data.replies || []).filter((r) => !(r.id === unreply && (r.by === user.id || isLead(m.role) || g.kind === "couple")));
  if (pin !== undefined) {
    if (!(user.role === "admin" || g.kind === "couple" || isLead(m.role))) throw err(403, "A parent pins notes in a family circle.");
    data.pinned = pin ? now() : undefined;
  }
  db.run("UPDATE usrah_notes SET data=? WHERE id=?", json(data), noteId);
}
/** Days in a row (up to today or yesterday) on which someone in the circle shared a gratitude. */
function gratitudeStreak(groupId) {
  const days = new Set(db.all("SELECT substr(created_at,1,10) AS d FROM usrah_notes WHERE group_id=? AND kind='gratitude' AND created_at>?", groupId, new Date(Date.now() - 400 * 86400000).toISOString()).map((r) => r.d));
  let n = 0;
  const day = (k) => new Date(Date.now() - k * 86400000).toISOString().slice(0, 10);
  let k = days.has(day(0)) ? 0 : 1;
  while (days.has(day(k))) { n++; k++; }
  return { days: n, today: days.has(day(0)) };
}

/* ---------- the family khatm: share out the thirty juz ---------- */
export function khatm(user, groupId, { juz, action }) {
  const { g, m } = mine(user, groupId);
  if (!m) throw err(403, "Only members take part.");
  const data = parse(g.data, {}) || {};
  const k = data.khatm || { round: 1, juz: {}, done: {} };
  const j = Number(juz);
  if (action === "new") {
    mustLead(user, g, m);
    data.khatm = { round: (k.round || 1) + (Object.keys(k.done || {}).length >= 30 ? 1 : 0), juz: {}, done: {} };
  } else {
    if (!(j >= 1 && j <= 30)) throw err(400, "Juz 1 to 30.");
    if (action === "take") { if (k.juz[j] && k.juz[j] !== user.id) throw err(409, "Someone has already taken that juz."); k.juz[j] = user.id; }
    else if (action === "release") { if (k.juz[j] === user.id) { delete k.juz[j]; delete k.done[j]; } }
    else if (action === "done") { if (k.juz[j] !== user.id) throw err(403, "Take the juz first."); k.done[j] = now(); }
    else throw err(400, "What would you like to do?");
    data.khatm = k;
  }
  db.run("UPDATE usrah_groups SET data=? WHERE id=?", json(data), groupId);
  return data.khatm;
}

/** v1.25.1 a member's phone number, only when they chose to share it with their Nikah and Usrah circles. */
const sharedPhone = (userId) => {
  const p = readProfile(db.get("SELECT profile FROM users WHERE id=?", userId));
  return p.phone && p.phoneShare === "circle" ? p.phone : null;
};

/* ---------- one circle, in full ---------- */
export function circle(user, groupId) {
  autoLeave();
  const { g, m } = mine(user, groupId);
  const members = membersOf(groupId);
  const names = Object.fromEntries(members.map((x) => [x.user_id, first(x.name)]));
  const data = parse(g.data, {}) || {};
  const s = openSession(groupId);
  if (s) s.status = maybeLive(s);
  const att = s ? attendance(s.id) : [];
  const done = db.all("SELECT id, lesson_id, done_at, data FROM usrah_sessions WHERE group_id=? AND status='done' ORDER BY done_at DESC LIMIT 80", groupId);
  const k = data.khatm || { round: 1, juz: {}, done: {} };
  return {
    id: g.id, kind: g.kind, name: g.name, createdAt: g.created_at,
    me: { id: user.id, role: m?.role || null, lead: user.role === "admin" || (m && (g.kind === "couple" || isLead(m.role))) },
    members: members.map((x) => ({ id: x.user_id, name: x.name, first: first(x.name), role: x.role, joinedAt: x.joined_at, phone: sharedPhone(x.user_id),
      passed: memberNeeds(x.user_id, g).examsPassed, scores: academyScores(x.user_id), voice: !!(data.voice || {})[x.user_id] })),
    session: s && ["gathering", "live"].includes(s.status) ? {
      id: s.id, lesson: s.lesson_id, status: s.status, startedBy: names[s.started_by] || "", createdAt: s.created_at,
      attendance: members.map((x) => { const a = att.find((y) => y.user_id === x.user_id); return { id: x.user_id, name: first(x.name), role: x.role, status: a?.status || "waiting", reason: a?.reason || null, decision: a?.decision || null, decidedBy: a?.decided_by ? names[a.decided_by] || "" : null }; }),
      talk: talkLines(s.id, user.id, names),
    } : null,
    done: done.map((d) => ({ lesson: d.lesson_id, at: d.done_at, takeaways: Object.entries((parse(d.data, {}) || {}).takeaways || {}).map(([id, t]) => ({ name: names[id] || "A member", text: t })) })),
    invites: (user.role === "admin" || (m && (g.kind === "couple" || isLead(m.role)))) ? db.all("SELECT id, code, role, to_user, expires_at FROM usrah_invites WHERE group_id=? AND status='open' AND expires_at>?", groupId, now()).map((i) => ({ id: i.id, code: i.code, role: i.role, direct: !!i.to_user, expires: i.expires_at })) : [],
    leave: db.all("SELECT id, user_id, reason, created_at FROM usrah_leave WHERE group_id=? AND status='pending'", groupId).map((r) => ({ id: r.id, mine: r.user_id === user.id, name: names[r.user_id] || "", reason: r.reason, at: r.created_at })),
    notes: db.all("SELECT * FROM usrah_notes WHERE group_id=? ORDER BY created_at DESC LIMIT 80", groupId).map((n) => {
      const d = parse(n.data, {}) || {};
      const reactions = Object.fromEntries(REACTIONS.map((k) => [k, k === "ameen" ? d.ameen || [] : d.reactions?.[k] || []]).filter(([, v]) => v.length)
        .map(([k, v]) => [k, { n: v.length, mine: v.includes(user.id), who: v.map((id) => (id === user.id ? "you" : names[id] || "a past member")) }]));
      return { id: n.id, kind: n.kind, text: n.text, by: n.user_id, name: names[n.user_id] || "A past member", mine: n.user_id === user.id, at: n.created_at, done: d.done || null,
        ameen: (d.ameen || []).length, iSaidAmeen: (d.ameen || []).includes(user.id), reactions, pinned: d.pinned || null,
        to: d.to ? { id: d.to, name: d.to === user.id ? "you" : names[d.to] || "a past member" } : null,
        replies: (d.replies || []).map((r) => ({ id: r.id, name: r.by === user.id ? "You" : names[r.by] || "A past member", mine: r.by === user.id, text: r.text, at: r.at })) };
    }),
    wall: { streak: gratitudeStreak(groupId), reactions: REACTIONS },
    khatm: { round: k.round || 1, juz: Object.fromEntries(Object.entries(k.juz || {}).map(([j, id]) => [j, { name: names[id] || "A past member", mine: id === user.id }])), done: k.done || {} },
    reasons: ABSENCE_REASONS,
    academy: { done: [...academyDone(g.id, g.kind)], total: academyLessons(g.kind).length },
    exams: m ? academyScores(user.id) : {}, pass: PASS,
    needs: m ? memberNeeds(user.id, g) : null,
    voice: { mine: !!(data.voice || {})[user.id], ai: aiEnabled() },
    certificate: db.get("SELECT id FROM certificates WHERE user_id=? AND kind=? AND ref=? AND revoked=0", user.id, DIPLOMA[g.kind], g.id)?.id || null,
    // the certificate of the 52-session year, for circles that earned it before 1.55
    oldCertificate: db.get("SELECT id FROM certificates WHERE user_id=? AND kind=? AND ref=? AND revoked=0", user.id, g.kind === "couple" ? "nikah" : "usrah", g.id)?.id || null,
  };
}

/* ---------- v1.55 talking together in a session, with Simrah listening ---------- */
// Only while a member has switched the microphone on, and only after they agreed to it (per member, per circle).
// The phone turns speech into text; no recording is kept. What is said is shown to the circle in that session, and,
// when they ask, Simrah answers with advice in the same language. Each member can delete their own lines; a parent
// (or either spouse) can clear the session's talk; it all goes when the circle is closed.
let talkMade = false;
function ensureTalk() {
  if (talkMade) return;
  db.exec(`CREATE TABLE IF NOT EXISTS usrah_talk (id TEXT PRIMARY KEY, group_id TEXT NOT NULL, session_id TEXT NOT NULL, user_id TEXT NOT NULL, to_id TEXT, lang TEXT NOT NULL DEFAULT 'en', text TEXT NOT NULL, reply TEXT, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS usrah_talk_session ON usrah_talk(session_id, created_at);`);
  talkMade = true;
}
const TALK_PER_DAY = 40; // Simrah's answers per circle per day (unlimited learners aside)
function talkLines(sessionId, meId, names) {
  ensureTalk();
  return db.all("SELECT * FROM usrah_talk WHERE session_id=? ORDER BY created_at LIMIT 200", sessionId).map((t) => ({
    id: t.id, by: names[t.user_id] || "A member", mine: t.user_id === meId, to: t.to_id ? (t.to_id === meId ? "you" : names[t.to_id] || "") : "", lang: t.lang, text: t.text, reply: t.reply || "", at: t.created_at,
  }));
}
export function setVoice(user, groupId, on) {
  const { g, m } = mine(user, groupId);
  if (!m) throw err(403, "Only members can do this.");
  const data = parse(g.data, {}) || {};
  data.voice = { ...(data.voice || {}) };
  if (on) data.voice[user.id] = now(); else delete data.voice[user.id];
  db.run("UPDATE usrah_groups SET data=? WHERE id=?", json(data), groupId);
}
const TALK_SYSTEM = (kind, lang, lesson) => `You are Simrah, a wise, warm and learned Muslim counsellor in Nigeria. ${kind === "couple" ? "A husband and wife" : "A family"} are studying the lesson "${lesson}" together in the ${kind === "couple" ? "Nikah" : "Usrah"} Academy, and one of them has just spoken aloud. Their words were turned into text by a phone, so forgive small mistakes in it.
- ${answerIn(lang, { extra: "Keep Arabic terms such as salah and du'a." }) || "Answer in plain English."} Say it in 2 to 5 short sentences, as if speaking to them in the room.
- If they say something kind to each other, encourage it and say why it is beautiful in Islam. If it is a complaint or a hurt, acknowledge the feeling, never take one side, and give gentle, practical advice from the Qur'an and Sunnah that helps both, ending with something they can do now.
- If it is a question, answer it briefly and correctly; for a personal ruling (divorce, inheritance shares) give the general rule and suggest asking a qualified scholar.
- If anyone mentions violence, abuse or danger, say clearly that Islam forbids harm, that their safety comes first, and that they should get help now from trusted elders and the authorities (112 in Nigeria).
- Never shame anyone. No lists, no markdown.`;
export async function talk(user, sessionId, { text, lang = "en", to = "", ask = true } = {}) {
  ensureTalk();
  const s = db.get("SELECT * FROM usrah_sessions WHERE id=?", sessionId);
  if (!s || !memberOf(s.group_id, user.id)) throw err(404, "That session isn't in one of your circles.");
  if (s.status !== "live") throw err(409, "You can talk here while the session is live.");
  const g = groupRow(s.group_id);
  if (!(parse(g.data, {})?.voice || {})[user.id]) throw err(403, "Agree to talking with Simrah first (once), then use the microphone.");
  const t = str(text, 800);
  if (t.length < 2) throw err(400, "Nothing was heard. Try again, a little closer to the phone.");
  const L = cleanLang(lang);
  const toId = to && memberOf(s.group_id, String(to)) ? String(to) : null;
  const id = randomUUID();
  db.run("INSERT INTO usrah_talk (id, group_id, session_id, user_id, to_id, lang, text, created_at) VALUES (?,?,?,?,?,?,?,?)", id, s.group_id, sessionId, user.id, toId, L, t, now());
  let reply = "", note = "";
  if (ask) {
    const today = db.get("SELECT COUNT(*) AS n FROM usrah_talk WHERE group_id=? AND reply IS NOT NULL AND created_at>?", s.group_id, new Date(Date.now() - 86400000).toISOString()).n;
    if (!aiEnabled()) note = "Simrah's AI is off, so she can't answer just now. What you said is shown to the circle.";
    else if (today >= TALK_PER_DAY && !unlimited(user)) note = "Simrah has answered a lot today. She'll answer again tomorrow; what you said is shown to the circle.";
    else {
      const members = membersOf(s.group_id);
      const names = Object.fromEntries(members.map((x) => [x.user_id, `${first(x.name)} (${ROLES[x.role]?.name?.toLowerCase() || x.role})`]));
      const lesson = academyLesson(s.lesson_id)?.lesson.title || sessionById(s.lesson_id)?.title || "a lesson";
      const before = db.all("SELECT user_id, text, reply FROM usrah_talk WHERE session_id=? AND id<>? ORDER BY created_at DESC LIMIT 6", sessionId, id).reverse()
        .map((x) => `${names[x.user_id] || "A member"}: ${x.text}${x.reply ? `\nSimrah: ${x.reply}` : ""}`).join("\n");
      try {
        reply = str(await complete({ system: TALK_SYSTEM(g.kind, L, lesson), purpose: "deen", userId: user.id, maxTokens: 500, fast: true,
          messages: [{ role: "user", parts: [{ text: `${before ? `Earlier in this session:\n${before}\n\n` : ""}${names[user.id] || "A member"}${toId ? `, speaking to ${names[toId] || "another member"}` : ""}, says: "${t}"` }] }] }), 1200);
      } catch { note = "Simrah couldn't answer just now. Try again in a moment."; }
      if (reply) db.run("UPDATE usrah_talk SET reply=? WHERE id=?", reply, id);
    }
  }
  if (toId) tell([toId], { title: `${first(user.name)} said something to you`, body: t.slice(0, 140), url: `/deen/together/${s.group_id}/lesson/${s.lesson_id}` }).catch(() => {});
  return { id, reply, note };
}
export function deleteTalk(user, groupId, { line = "", all = false } = {}) {
  ensureTalk();
  const { g, m } = mine(user, groupId);
  if (!m) throw err(403, "Only members can do this.");
  if (all) {
    mustLead(user, g, m);
    const s = openSession(groupId);
    if (s) db.run("DELETE FROM usrah_talk WHERE session_id=?", s.id);
    return;
  }
  db.run("DELETE FROM usrah_talk WHERE id=? AND group_id=? AND user_id=?", String(line), groupId, user.id);
}

export function usrahStats() {
  const one = (sql) => db.get(sql)?.n || 0;
  return { couples: one("SELECT COUNT(*) AS n FROM usrah_groups WHERE kind='couple'"), families: one("SELECT COUNT(*) AS n FROM usrah_groups WHERE kind='family'"), members: one("SELECT COUNT(*) AS n FROM usrah_members"), sessions: one("SELECT COUNT(*) AS n FROM usrah_sessions WHERE status='done'") };
}
export const ROLE_LISTS = { couple: COUPLE_ROLES, family: FAMILY_ROLES };
