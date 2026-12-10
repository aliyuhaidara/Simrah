import { db, json, now, parse } from "./db.js";
import { streak } from "./study.js";

/*
 * Achievements: small milestones that make progress visible (and worth sharing). Each one is worked out from what
 * the learner has actually done, so nothing has to be recorded twice. The first time one is seen as earned it is
 * stored with the date and marked "fresh", so the app can celebrate it once.
 */
export const BADGES = [
  { id: "first-course", emoji: "📚", title: "Builder", text: "Add your first course", test: (s) => s.courses >= 1 },
  { id: "first-lesson", emoji: "🌱", title: "First steps", text: "Finish your first lesson", test: (s) => s.lessons >= 1 },
  { id: "streak-3", emoji: "🔥", title: "On a roll", text: "Study 3 days in a row", test: (s) => s.bestStreak >= 3 },
  { id: "lessons-10", emoji: "🎯", title: "Ten down", text: "Finish 10 lessons", test: (s) => s.lessons >= 10 },
  { id: "questions-100", emoji: "💯", title: "Century", text: "Answer 100 practice questions", test: (s) => s.answered >= 100 },
  { id: "perfect", emoji: "⭐", title: "Perfect score", text: "Get every question right in a quiz of 5 or more", test: (s) => s.perfect },
  { id: "first-solve", emoji: "🧠", title: "Problem solver", text: "Solve your first question with Quick Solve", test: (s) => s.solves >= 1 },
  { id: "streak-7", emoji: "🏅", title: "One week strong", text: "Study 7 days in a row", test: (s) => s.bestStreak >= 7 },
  { id: "cards-100", emoji: "🃏", title: "Memory master", text: "Review 100 flashcards", test: (s) => s.cards >= 100 },
  { id: "lessons-50", emoji: "🚀", title: "Half a hundred", text: "Finish 50 lessons", test: (s) => s.lessons >= 50 },
  { id: "questions-500", emoji: "⚡", title: "Question machine", text: "Answer 500 practice questions", test: (s) => s.answered >= 500 },
  { id: "streak-30", emoji: "👑", title: "Unstoppable", text: "Study 30 days in a row", test: (s) => s.bestStreak >= 30 },
];

function stats(userId) {
  const one = (sql, ...p) => db.get(sql, ...p)?.n || 0;
  return {
    courses: one("SELECT COUNT(*) AS n FROM packs WHERE user_id=? AND status='ready'", userId),
    lessons: one("SELECT COUNT(*) AS n FROM topic_progress WHERE user_id=? AND learned_at IS NOT NULL", userId),
    answered: one("SELECT COUNT(*) AS n FROM attempts WHERE user_id=?", userId),
    solves: one("SELECT COUNT(*) AS n FROM solves WHERE user_id=?", userId),
    cards: one("SELECT COUNT(*) AS n FROM xp_events WHERE user_id=? AND reason='card'", userId),
    perfect: !!db.get("SELECT session_id FROM attempts WHERE user_id=? AND session_id IS NOT NULL GROUP BY session_id HAVING COUNT(*)>=5 AND SUM(correct)=COUNT(*) LIMIT 1", userId),
    bestStreak: streak(userId).best,
  };
}

/** Every achievement with whether it is earned (and when); newly earned ones are stored and marked fresh. */
export function badgesFor(userId) {
  const s = stats(userId);
  const row = db.get("SELECT badges, created_at FROM users WHERE id=?", userId);
  const have = parse(row?.badges, {}) || {};
  // The first look (a learner from before achievements existed): what they already earned is recorded quietly,
  // rather than celebrated all at once.
  const firstLook = row?.badges == null && Date.now() - Date.parse(row?.created_at || 0) > 86_400_000;
  const fresh = [];
  let changed = firstLook;
  const list = BADGES.map((b) => {
    const earned = b.test(s);
    if (earned && !have[b.id]) { have[b.id] = now(); changed = true; if (!firstLook) fresh.push(b.id); }
    return { id: b.id, emoji: b.emoji, title: b.title, text: b.text, earned, at: earned ? have[b.id] : null };
  });
  if (changed) db.run("UPDATE users SET badges=? WHERE id=?", json(have), userId);
  return { list, earned: list.filter((b) => b.earned).length, total: list.length, fresh: list.filter((b) => fresh.includes(b.id)) };
}
