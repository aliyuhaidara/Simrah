import { config } from "./config.js";
import { db, now, parse } from "./db.js";
import { featureOn } from "./control.js";
import { getSetting, putSetting } from "./settings.js";
import { notifyUser } from "./inbox.js";
import { dueCount, streak } from "./study.js";
import { localParts, zoneOf } from "./timetable.js";

/*
 * Study nudges: one short, encouraging message a day for learners who have not studied yet, at the time they chose
 * (7pm unless they said otherwise), plus a recap on Sunday evening. The message is built from where the learner
 * really is — an exam coming up, a streak about to break, cards waiting, the next lesson — so it never reads like
 * spam. A learner who studied today gets nothing; one who has gone quiet is nudged on days 1, 2, 4, 7, 14 and 30
 * after they stopped, and then left alone.
 *
 * Every nudge goes to the learner's inbox (the bell, and a card on Today). It is also sent to their phone when they
 * have turned phone notifications on. Learners can switch nudges off or change the time on the Timetable screen;
 * an administrator can switch them off for everyone and edit the encouraging lines.
 */

export const DEFAULT_LINES = [
  "Ten focused minutes today beat two panicked hours later.",
  "Small steps every day add up to big results.",
  "You don't have to be great to start, but you have to start to be great.",
  "Every lesson you finish is one less thing to worry about in the exam hall.",
  "Your future self will thank you for the work you do today.",
  "Consistency beats intensity. Show up for a few minutes.",
  "One lesson now, and tonight you can rest knowing you moved forward.",
];
export const DEFAULT_NUDGE = { on: true, time: "19:00" };
const QUIET_DAYS = [1, 2, 4, 7, 14, 30];

export function getNudgeSettings() {
  const s = getSetting("nudges", {}) || {};
  const lines = Array.isArray(s.lines) && s.lines.length ? s.lines : DEFAULT_LINES;
  return { time: /^([01]\d|2[0-3]):[0-5]\d$/.test(s.time || "") ? s.time : DEFAULT_NUDGE.time, recap: s.recap !== false, lines };
}
export function saveNudgeSettings(input = {}) {
  const cur = getNudgeSettings();
  const next = { ...cur };
  if (input.time !== undefined) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(input.time))) throw new Error("Enter a time like 19:00.");
    next.time = input.time;
  }
  if (input.recap !== undefined) next.recap = !!input.recap;
  if (input.lines !== undefined) {
    const lines = (Array.isArray(input.lines) ? input.lines : String(input.lines).split("\n")).map((l) => String(l).trim().slice(0, 160)).filter(Boolean).slice(0, 30);
    next.lines = lines.length ? lines : DEFAULT_LINES;
  }
  putSetting("nudges", next);
  return getNudgeSettings();
}

/** A learner's own choice (stored with their other notification settings). */
export function nudgePrefs(user) {
  const n = parse(user?.notify, {}) || {};
  return { on: n.nudges !== false, time: /^([01]\d|2[0-3]):[0-5]\d$/.test(n.nudgeTime || "") ? n.nudgeTime : getNudgeSettings().time };
}

const first = (name) => String(name || "").trim().split(/\s+/)[0] || "there";
const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const pick = (list, seed) => list[Math.abs([...seed].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)) % list.length];

function nextLesson(userId) {
  return db.get(
    `SELECT t.id, t.title, p.title AS course FROM topics t JOIN packs p ON p.id=t.pack_id LEFT JOIN topic_progress tp ON tp.topic_id=t.id AND tp.user_id=?
     WHERE p.user_id=? AND p.status='ready' AND t.skipped=0 AND tp.learned_at IS NULL ORDER BY p.updated_at DESC, t.ord LIMIT 1`, userId, userId);
}
const daysBetween = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86_400_000);

/** The words of today's nudge for this learner, or null when there is nothing worth saying. */
export function nudgeFor(user, today) {
  const name = first(user.name);
  const s = streak(user.id);
  if (s.activeToday) return null;
  const line = pick(getNudgeSettings().lines, user.id + today);
  const lastDay = db.get("SELECT MAX(day) AS d FROM xp_events WHERE user_id=?", user.id)?.d || null;
  const quiet = lastDay ? daysBetween(lastDay, today) : null;
  const courses = db.get("SELECT COUNT(*) AS n FROM packs WHERE user_id=?", user.id).n;
  const next = courses ? nextLesson(user.id) : null;
  const due = courses ? dueCount(user.id) : 0;
  const profile = parse(user.profile, {}) || {};
  const exam = profile.examDate || user.exam_date;
  const toExam = exam && /^\d{4}-\d{2}-\d{2}$/.test(exam) ? daysBetween(today, exam) : null;
  const go = next ? `/topic/${next.id}/learn` : courses ? "/library" : "/new"; // v2.47 no flashcard reminders

  // Never studied, or no course yet: invite them to the first upload (on their first few days only).
  if (!courses) {
    // The sign-up day in the learner's own time zone (a UTC date is a day behind for late-night sign-ups in Lagos).
    const age = daysBetween(localParts(new Date(user.created_at), zoneOf(user)).date, today);
    if (![1, 3, 7].includes(age)) return null;
    return { title: `Your first lesson is one upload away, ${name}`, body: "Add a module, slides or a photo of your notes and Simrah turns it into short lessons, diagrams and practice questions.", url: "/new" };
  }
  // Gone quiet: a few gentle reminders, then silence.
  if (quiet !== null && quiet >= 2 && !QUIET_DAYS.includes(quiet)) return null;
  if (quiet !== null && quiet > 30) return null;
  if (toExam !== null && toExam >= 0 && toExam <= 60) {
    return { title: toExam === 0 ? `Exam day, ${name}. You've got this 💪` : `${toExam} day${toExam === 1 ? "" : "s"} to your exam`, body: toExam === 0 ? "A quick look over your key points, then go and show them what you know." : `${next ? `Next up: “${next.title}”. ` : ""}${line}`, url: go };
  }
  if (s.current >= 2 && next) {
    return { title: `Ready for the next one, ${name}?`, body: `“${next.title}” is next in ${next.course} (about 6 minutes). ${line}`, url: go };
  }
  if (quiet !== null && quiet >= 2) {
    return { title: `We miss you, ${name} 👋`, body: next ? `Pick up where you left off: “${next.title}” (about 6 minutes).` : `Your courses are right where you left them. ${line}`, url: go };
  }
  if (next) return { title: `Next up: ${next.title}`, body: `${next.course} · about 6 minutes. ${line}`, url: go };
  return { title: `Time for a quick practice, ${name}`, body: line, url: go };
}

/** Sunday evening: what the week added up to, for anyone who studied this week. */
function recapFor(user, today) {
  const since = new Date(Date.parse(today + "T00:00:00Z") - 6 * 86_400_000).toISOString().slice(0, 10);
  const days = db.get("SELECT COUNT(DISTINCT day) AS n FROM xp_events WHERE user_id=? AND day>=?", user.id, since).n;
  if (!days) return null;
  const lessons = db.get("SELECT COUNT(*) AS n FROM topic_progress WHERE user_id=? AND learned_at>=?", user.id, since).n;
  const answered = db.get("SELECT COUNT(*) AS n FROM attempts WHERE user_id=? AND created_at>=?", user.id, since).n;
  const bits = [`${days} day${days === 1 ? "" : "s"} of study`, lessons ? `${lessons} lesson${lessons === 1 ? "" : "s"} finished` : null, answered ? `${answered} question${answered === 1 ? "" : "s"} answered` : null].filter(Boolean);
  return { title: `Your week with Simrah 🎉`, body: `${bits.join(", ")}. ${days >= 5 ? "That's real consistency — be proud of it." : "Let's make next week even better."}`, url: "/progress" };
}

let running = false;
/** Looks at every learner and sends what is due. Safe to run as often as you like: one nudge per learner per day. */
export async function runNudges(at = new Date()) {
  if (running || !featureOn("nudges")) return { sent: 0 };
  running = true;
  let sent = 0;
  try {
    const settings = getNudgeSettings();
    for (const user of db.all("SELECT * FROM users WHERE role<>'admin' AND COALESCE(suspended,0)=0")) {
      const prefs = nudgePrefs(user);
      if (!prefs.on) continue;
      const { minutes, date, day } = localParts(at, zoneOf(user));
      // Weekly recap: Sunday from 18:00.
      if (settings.recap && day === 0 && minutes >= 18 * 60 && !db.get("SELECT 1 FROM notifications WHERE user_id=? AND kind='recap' AND day=?", user.id, date)) {
        const r = recapFor(user, date);
        if (r) { await notifyUser(user.id, { kind: "recap", ...r, day: date }); sent++; continue; }
      }
      if (minutes < toMin(prefs.time) || minutes > toMin(prefs.time) + 180) continue; // within three hours of their time
      if (db.get("SELECT 1 FROM notifications WHERE user_id=? AND kind='nudge' AND day=?", user.id, date)) continue;
      // A study session from their timetable today already reminds them.
      if (db.get("SELECT 1 FROM study_slots WHERE user_id=? AND day=?", user.id, day) && (parse(user.notify, {}) || {}).push) continue;
      const msg = nudgeFor(user, date);
      if (!msg) continue;
      await notifyUser(user.id, { kind: "nudge", ...msg, day: date });
      sent++;
    }
  } finally {
    running = false;
  }
  return { sent };
}

/** Administration → Notifications → "Send a message": to everyone (or learners only), in the app and by push. */
export async function broadcast({ title, body, url }, { includeAdmins = false } = {}) {
  const t = String(title || "").trim().slice(0, 120);
  if (!t) throw new Error("Write a title for the message.");
  const users = db.all(`SELECT id FROM users WHERE COALESCE(suspended,0)=0 ${includeAdmins ? "" : "AND role<>'admin'"}`);
  for (const u of users) await notifyUser(u.id, { kind: "broadcast", title: t, body: String(body || "").trim().slice(0, 500), url: /^\/[^/]/.test(url || "") ? url : "/" });
  return { sent: users.length, at: now(), app: config.appName };
}
