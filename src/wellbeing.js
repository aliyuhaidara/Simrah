// v1.32 Care for the learner, not only their marks:
//   - How are you feeling? A check-in once a day. On a hard day the plan gets lighter and Simrah is gentler.
//   - Focus sessions: a calm study timer whose minutes count towards the week's study time.
//   - The Exam Day Kit: the nearest exam, the night before, what to bring, the hall, calm, and a du'a.
// Moods are private: they are never shown to administrators, parents or anyone else.
import { randomUUID } from "node:crypto";
import { db, now, parse } from "./db.js";
import { examKind } from "./books.js";
import { readProfile, seesIslamic } from "./engine/profile.js";
import { addDays, localDay } from "./study.js";

export const MOODS = {
  great: { label: "Great", heavy: false },
  okay: { label: "Okay", heavy: false },
  stressed: { label: "Stressed", heavy: true },
  overwhelmed: { label: "Overwhelmed", heavy: true },
  tired: { label: "Tired", heavy: true },
};
export const FOCUS_LENGTHS = [15, 25, 45, 60];

export function moodToday(userId) {
  const r = db.get("SELECT mood, lighter FROM moods WHERE user_id=? AND day=?", userId, localDay());
  return r ? { mood: r.mood, label: MOODS[r.mood]?.label || r.mood, lighter: !!r.lighter, heavy: !!MOODS[r.mood]?.heavy } : null;
}

export function saveMood(userId, mood, lighter = null, at = null) {
  if (!MOODS[mood]) throw new Error("Choose how you feel from the list.");
  const light = lighter == null ? MOODS[mood].heavy : !!lighter;
  db.run("INSERT OR REPLACE INTO moods (user_id, day, mood, lighter, at) VALUES (?,?,?,?,?)", userId, localDay(at ? new Date(at) : undefined), mood, light ? 1 : 0, at || now()); // v3.4 a check-in made offline belongs to its own day
  return moodToday(userId);
}

/** A line for Simrah's picture of the learner, so she is gentler on a hard day. */
export function moodBrief(userId) {
  const m = moodToday(userId);
  if (!m) return "";
  if (m.mood === "great") return "Today the learner said they feel great: match their energy.";
  if (m.mood === "okay") return "";
  return `Today the learner said they feel ${m.label.toLowerCase()}: be extra gentle and encouraging, keep answers short and clear, and suggest small steps.`;
}

/** Ends a focus session (1 to 120 minutes) and keeps it. */
export function logFocus(userId, { minutes, packId = null, startedAt = null, at = null }) {
  const m = Math.round(Number(minutes));
  if (!Number.isFinite(m) || m < 1 || m > 120) throw new Error("A focus session is between 1 and 120 minutes.");
  const pack = packId ? db.get("SELECT id FROM packs WHERE id=? AND user_id=?", String(packId), userId) : null;
  const end = at ? Date.parse(at) : Date.now(); // v3.4 when it ended, for one finished offline
  let start = Date.parse(startedAt || "");
  if (!Number.isFinite(start) || start > end || end - start > 3 * 3600_000) start = end - m * 60_000;
  const id = "f_" + randomUUID();
  db.run("INSERT INTO focus_sessions (id, user_id, pack_id, minutes, started_at, created_at) VALUES (?,?,?,?,?,?)", id, userId, pack?.id || null, m, new Date(start).toISOString(), at || now());
  return { id, minutes: m };
}

/** Focus sessions since a moment, as [start, end) in milliseconds with their minutes. */
export function focusSessions(userId, sinceIso) {
  return db.all("SELECT minutes, started_at FROM focus_sessions WHERE user_id=? AND created_at>=?", userId, sinceIso)
    .map((r) => { const s = Date.parse(r.started_at); return { start: s, end: s + r.minutes * 60_000, minutes: r.minutes }; })
    .filter((r) => Number.isFinite(r.start));
}

export function focusSummary(userId) {
  const today = localDay();
  const monday = addDays(today, -((new Date(today + "T12:00:00Z").getUTCDay() + 6) % 7));
  const since = new Date(Date.parse(monday + "T00:00:00Z") - 14 * 3600_000).toISOString();
  const rows = db.all("SELECT minutes, created_at FROM focus_sessions WHERE user_id=? AND created_at>=?", userId, since)
    .filter((r) => localDay(new Date(r.created_at)) >= monday);
  const todayMin = rows.filter((r) => localDay(new Date(r.created_at)) === today).reduce((n, r) => n + r.minutes, 0);
  return { todayMinutes: todayMin, weekMinutes: rows.reduce((n, r) => n + r.minutes, 0), weekSessions: rows.length };
}

/* ---------- the Exam Day Kit ---------- */

const PAPER = [
  "Your exam slip, admission or exam card",
  "A valid ID card",
  "Two black or blue pens, and a spare",
  "Two sharpened HB pencils, an eraser and a sharpener",
  "A ruler, and a mathematical set if the paper needs one",
  "A calculator that the exam allows (not a phone)",
  "A simple wristwatch (not a smart watch)",
  "A small bottle of water",
  "Leave your phone at home or switched off outside the hall",
];
const CBT = [
  "Your exam slip (printed), with your centre and time",
  "A valid ID, as the slip asks",
  "Arrive an hour early: the gate and the photo check take time",
  "Know your centre the day before: find it on a map or visit it",
  "A pen and pencil for rough work, if the centre allows",
  "No phone, smart watch or earpiece in the hall: leave them outside",
  "A small bottle of water and something light to eat before you go in",
];
const HALL = [
  "Breathe slowly and read every instruction first.",
  "Look through the whole paper, then start with a question you know well.",
  "Share your time by marks: a question worth twice the marks gets twice the time.",
  "Stuck? Mark it, move on, and come back. Never leave an objective question blank unless wrong answers lose marks.",
  "Keep ten minutes at the end to check your answers and your details.",
];
const NIGHT = [
  "Read your one-page summary once, slowly. No new topics tonight.",
  "Look again at the questions you got wrong: they are your best revision.",
  "Pack your bag tonight, using the list below.",
  "Eat a proper meal and sleep early. Sleep is when memory settles.",
];
// Mainstream du'as before an exam. Ta-Ha 20:25-28 (Musa, peace be upon him), and the du'a for ease (Ibn Hibban, sahih).
const DUAS = [
  { ar: "رَبِّ اشْرَحْ لِي صَدْرِي (٢٥) وَيَسِّرْ لِي أَمْرِي (٢٦) وَاحْلُلْ عُقْدَةً مِّن لِّسَانِي (٢٧) يَفْقَهُوا قَوْلِي (٢٨)", tr: "Rabbish-rah lī ṣadrī, wa yassir lī amrī, waḥlul ʿuqdatan min lisānī, yafqahū qawlī.", en: "My Lord, open my chest for me, make my task easy for me, and untie the knot from my tongue, so they understand my speech.", ref: "Surah Ta-Ha 20:25-28" },
  { ar: "اللَّهُمَّ لَا سَهْلَ إِلَّا مَا جَعَلْتَهُ سَهْلًا، وَأَنْتَ تَجْعَلُ الْحَزْنَ إِذَا شِئْتَ سَهْلًا", tr: "Allāhumma lā sahla illā mā jaʿaltahu sahlā, wa anta tajʿalul-ḥazna idhā shiʾta sahlā.", en: "O Allah, nothing is easy except what You make easy, and You make the difficult easy when You will.", ref: "Ibn Hibban (sahih)" },
];

/** The learner's nearest exam from their courses (or profile), with the kind of exam it is. */
export function nearestExam(user) {
  const today = localDay();
  const prof = readProfile(user);
  const packs = db.all("SELECT id, title, exam_date, syllabus FROM packs WHERE user_id=? AND status='ready'", user.id);
  let best = null;
  for (const p of packs) {
    const day = p.exam_date || user.exam_date || prof.examDate;
    if (!day || day < today) continue;
    if (!best || day < best.date) best = { date: day, pack: p };
  }
  if (!best && prof.examDate && prof.examDate >= today) best = { date: prof.examDate, pack: null };
  if (!best) return null;
  const daysLeft = Math.round((Date.parse(best.date) - Date.parse(today)) / 86_400_000);
  const ek = best.pack ? examKind(best.pack) : null;
  const exams = Array.isArray(prof.exams) ? prof.exams : [];
  // Computer-based: a promotion paper, JAMB alone, or a professional certification. Otherwise pen and paper.
  const cbt = ek?.kind === "promo" || (ek?.track === "jamb") || (exams.length === 1 && exams[0] === "JAMB") || (!ek && !!prof.certification);
  return { date: best.date, daysLeft, title: best.pack?.title || prof.certification || "your exam", packId: best.pack?.id || null, format: cbt ? "cbt" : "paper" };
}

export function examKit(user, { mistakes = [] } = {}) {
  const exam = nearestExam(user);
  const open = exam?.packId ? mistakes.filter((m) => m.packId === exam.packId) : mistakes;
  const byTopic = new Map();
  for (const m of open) byTopic.set(m.topicTitle, (byTopic.get(m.topicTitle) || 0) + 1);
  return {
    exam,
    lists: { paper: PAPER, cbt: CBT },
    night: NIGHT,
    hall: HALL,
    mistakes: { open: open.length, topics: [...byTopic.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([title, n]) => ({ title, n })) },
    duas: seesIslamic(readProfile(user)) ? DUAS : [],
    reflection: parse(db.get("SELECT value FROM settings WHERE key=?", `examReflect:${user.id}`)?.value, null),
  };
}

export const REFLECTIONS = ["well", "unsure", "hard"];
export function saveReflection(user, how, note = "", at = null) {
  if (!REFLECTIONS.includes(how)) throw new Error("Choose how it went.");
  const exam = nearestExam(user);
  const value = { how, note: String(note || "").slice(0, 500), at: at || now(), exam: exam?.title || null };
  db.run("INSERT OR REPLACE INTO settings (key, value) VALUES (?,?)", `examReflect:${user.id}`, JSON.stringify(value));
  return value;
}
