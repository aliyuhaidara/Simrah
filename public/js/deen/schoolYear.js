// v1.24.1 Deen Academy year: the 52-week plan. Each week has about five lessons from the month's course and one
// Qur'an lesson. The learner's week is the first one with a lesson still to do, so it moves at the learner's pace.
import { ALL_LESSONS, TRACKS } from "./school.js";

export const WEEKS_IN_YEAR = 52;
export const MONTHS = TRACKS.filter((t) => t.kind !== "quran");
export const QURAN = TRACKS.find((t) => t.kind === "quran") || null;
const monthLessons = MONTHS.flatMap((t) => t.lessons);

/** The year's weeks: [{ n, month, lessons }], lessons in the order to take them. */
export const WEEKS = Array.from({ length: WEEKS_IN_YEAR }, (_, w) => {
  const from = Math.floor((w * monthLessons.length) / WEEKS_IN_YEAR), to = Math.floor(((w + 1) * monthLessons.length) / WEEKS_IN_YEAR);
  const lessons = monthLessons.slice(from, to);
  const q = QURAN?.lessons[w];
  return { n: w + 1, month: MONTHS.find((m) => m.id === lessons[0]?.track) || null, lessons: q ? [...lessons, q] : lessons };
});

/** Where the learner is: the current week, today's lesson, and how much is done. */
export function yearStatus(learned = {}) {
  const done = ALL_LESSONS.filter((l) => learned[l.id]).length;
  const week = WEEKS.find((w) => w.lessons.some((l) => !learned[l.id])) || null;
  const today = week ? week.lessons.find((l) => !learned[l.id]) : null;
  const scores = ALL_LESSONS.map((l) => learned[l.id]).filter(Boolean);
  return {
    done, total: ALL_LESSONS.length, complete: done >= ALL_LESSONS.length, week, today,
    weekDone: week ? week.lessons.filter((l) => learned[l.id]).length : 0,
    average: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
  };
}

/** A lesson's place in the year: its week, and the lesson after it in the plan. */
export function placeOf(id) {
  const w = WEEKS.find((x) => x.lessons.some((l) => l.id === id));
  const flat = WEEKS.flatMap((x) => x.lessons);
  const i = flat.findIndex((l) => l.id === id);
  return { week: w?.n || null, next: i >= 0 ? flat[i + 1] || null : null };
}
