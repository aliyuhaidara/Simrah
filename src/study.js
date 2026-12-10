import { config } from "./config.js";
import { db, now } from "./db.js";

const dayFmt = () => new Intl.DateTimeFormat("en-CA", { timeZone: config.timezone, year: "numeric", month: "2-digit", day: "2-digit" });
export const localDay = (d = new Date()) => dayFmt().format(d);
export function addDays(day, n) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The 1st of this month, 00:00 in the app's timezone, as an instant. */
export function localMonthStart(at = new Date()) {
  const guess = Date.parse(localDay(at).slice(0, 8) + "01T00:00:00Z");
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: config.timezone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(guess)).map((p) => [p.type, p.value]));
  const wall = Date.parse(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}Z`);
  return new Date(guess - (wall - guess));
}

/* ---------- XP, levels and streaks ---------- */

export const XP = { bite: 2, topicDone: 20, check: 5, quiz: 5, speed: 3, exam: 6, card: 1, cardGood: 2 };

export function awardXp(userId, amount, reason) {
  if (amount <= 0) return 0;
  db.run("INSERT INTO xp_events (user_id, amount, reason, day, created_at) VALUES (?,?,?,?,?)", userId, amount, reason, localDay(), now());
  return amount;
}

export function levelFor(xp) {
  // Level n starts at 50·n·(n−1) XP: 0, 100, 300, 600, 1000…
  let level = 1;
  while (50 * (level + 1) * level <= xp) level++;
  const floor = 50 * level * (level - 1);
  const next = 50 * (level + 1) * level;
  return { level, xpIntoLevel: xp - floor, xpForLevel: next - floor };
}

export function streak(userId) {
  const days = new Set(db.all("SELECT DISTINCT day FROM xp_events WHERE user_id=? ORDER BY day DESC LIMIT 400", userId).map((r) => r.day));
  const today = localDay();
  let d = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  let best = 0, run = 0, prev = null;
  for (const day of [...days].sort()) {
    run = prev && addDays(prev, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    prev = day;
  }
  return { current: n, best, activeToday: days.has(today) };
}

/* ---------- Topic mastery ---------- */

export const MASTERY = ["new", "learning", "familiar", "mastered"];

export function topicMastery(userId, topicIds) {
  const out = new Map(topicIds.map((id) => [id, { level: "new", score: 0, attempts: 0, accuracy: null, learned: false, bitesDone: 0 }]));
  if (!topicIds.length) return out;
  const marks = topicIds.map(() => "?").join(",");
  for (const p of db.all(`SELECT topic_id, learned_at, bites_done FROM topic_progress WHERE user_id=? AND topic_id IN (${marks})`, userId, ...topicIds)) {
    const m = out.get(p.topic_id);
    m.learned = !!p.learned_at;
    m.bitesDone = p.bites_done;
    m.level = "learning";
  }
  const rows = db.all(
    `SELECT topic_id, correct FROM (
       SELECT topic_id, correct, ROW_NUMBER() OVER (PARTITION BY topic_id ORDER BY id DESC) AS rn
       FROM attempts WHERE user_id=? AND topic_id IN (${marks})) WHERE rn <= 12`,
    userId, ...topicIds,
  );
  const agg = new Map();
  for (const r of rows) {
    const a = agg.get(r.topic_id) || { n: 0, c: 0 };
    a.n++;
    a.c += r.correct;
    agg.set(r.topic_id, a);
  }
  for (const [id, m] of out) {
    const a = agg.get(id);
    if (a) {
      m.attempts = a.n;
      m.accuracy = a.c / a.n;
      if (m.level === "new") m.level = "learning";
      if (a.n >= 4 && m.accuracy >= 0.6) m.level = "familiar";
      if (a.n >= 8 && m.accuracy >= 0.85 && m.learned) m.level = "mastered";
    }
    m.score = Math.round((m.learned ? 20 : m.bitesDone ? 10 : 0) + (a ? (Math.min(a.n, 12) / 12) * m.accuracy * 80 : 0));
  }
  return out;
}

/* ---------- Spaced repetition (SM-2 variant) ---------- */

export const GRADES = { again: 0, hard: 1, good: 2, easy: 3 };

export function schedule(card, grade, at = new Date()) {
  let { ease, interval_days: interval, reps, lapses } = card;
  if (grade === 0) {
    if (reps > 0) lapses++;
    reps = 0;
    interval = 0;
    ease = Math.max(1.3, ease - 0.2);
    return { ease, interval_days: 0, reps, lapses, due_at: new Date(at.getTime() + 10 * 60_000).toISOString() };
  }
  if (grade === 1) {
    interval = reps === 0 ? 1 : Math.max(1, interval * 1.2);
    ease = Math.max(1.3, ease - 0.15);
  } else if (grade === 2) {
    interval = reps === 0 ? 1 : reps === 1 ? 3 : interval * ease;
  } else {
    interval = reps === 0 ? 3 : Math.max(4, interval * ease * 1.3);
    ease = Math.min(3.0, ease + 0.15);
  }
  reps++;
  interval = Math.min(interval, 365);
  return { ease, interval_days: interval, reps, lapses, due_at: new Date(at.getTime() + interval * 86_400_000).toISOString() };
}

export const NEW_CARDS_PER_DAY = 20;

/** Cards due now, plus a daily allowance of new cards from topics the learner has started. */
export function dueCards(userId, packId, limit = 30) {
  const packFilter = packId ? "AND c.pack_id=?" : "";
  const args = packId ? [packId] : [];
  const due = db.all(
    `SELECT c.*, t.title AS topic_title FROM cards c JOIN topics t ON t.id=c.topic_id
      WHERE c.user_id=? ${packFilter} AND c.suspended=0 AND c.due_at IS NOT NULL AND c.due_at<=? ORDER BY c.due_at LIMIT ?`,
    userId, ...args, now(), limit,
  );
  const introducedToday = db.get("SELECT COUNT(*) AS n FROM cards WHERE user_id=? AND first_reviewed_at>=?", userId, localDayStartIso()).n;
  const allowance = Math.max(0, Math.min(limit - due.length, NEW_CARDS_PER_DAY - introducedToday));
  const fresh = allowance
    ? db.all(
        `SELECT c.*, t.title AS topic_title FROM cards c JOIN topics t ON t.id=c.topic_id
          JOIN topic_progress p ON p.topic_id=c.topic_id AND p.user_id=c.user_id
          WHERE c.user_id=? ${packFilter} AND c.suspended=0 AND c.due_at IS NULL ORDER BY t.ord, c.created_at LIMIT ?`,
        userId, ...args, allowance,
      )
    : [];
  return { due, fresh };
}

export function dueCount(userId, packId) {
  const { due, fresh } = dueCards(userId, packId, 200);
  return due.length + fresh.length;
}

function localDayStartIso() {
  // Start of today in the app timezone, as an ISO instant (approximation via offset of now).
  const today = localDay();
  const offsetMin = tzOffsetMinutes(new Date());
  return new Date(Date.parse(today + "T00:00:00Z") - offsetMin * 60_000).toISOString();
}

function tzOffsetMinutes(date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: config.timezone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
      .formatToParts(date).map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
  return Math.round((asUtc - date.getTime()) / 60_000);
}

export function todayStart() {
  return localDayStartIso();
}
