// v1.30 the period and purity guide for sisters: where she is, and what her school says to do. The Maliki school
// first (the school of most sisters in northern Nigeria), with the Hanafi, Shafi'i and Hanbali limits when she follows
// one of them. These are the general rules; an unusual pattern is a question for a scholar (and a doctor).
//
//   Maliki: a period has no minimum for worship (even a little blood is hayd, and ghusl is due when it ends).
//   A first period lasts at most 15 days. A sister with a habit waits up to three days past it (istizhar), never past
//   15; blood after that is istihadah: she makes ghusl, prays and fasts. Purity between two periods is at least 15
//   days. Nifas (after birth) is at most 60 days.
export const RULES = {
  maliki: { name: "Maliki", min: 0, max: 15, istizhar: 3, tuhr: 15, nifasMax: 60 },
  hanafi: { name: "Hanafi", min: 3, max: 10, istizhar: 0, tuhr: 15, nifasMax: 40 },
  shafii: { name: "Shafi'i", min: 1, max: 15, istizhar: 0, tuhr: 15, nifasMax: 60 },
  hanbali: { name: "Hanbali", min: 1, max: 15, istizhar: 0, tuhr: 13, nifasMax: 40 },
};
export const rulesFor = (madhhab) => RULES[madhhab] || RULES.maliki;

const D = 86_400_000;
const ms = (day) => Date.parse(`${day}T00:00:00Z`);
export const daysBetween = (a, b) => Math.round((ms(b) - ms(a)) / D);
export const addDays = (day, n) => new Date(ms(day) + n * D).toISOString().slice(0, 10);

/** Her habit ('adah): the usual length of her last three finished periods, or null for a first period. */
export function habitOf(cycles) {
  const done = cycles.filter((c) => c.kind === "hayd" && c.end).slice(0, 3).map((c) => daysBetween(c.start, c.end) + 1);
  if (!done.length) return null;
  // The Maliki school takes her most recent habit; the average of the last three is a fair guide when they vary.
  return Math.round(done.reduce((a, b) => a + b, 0) / done.length);
}
/** Days from one start to the next, on average, from her last few periods. */
export function cycleLength(cycles) {
  const starts = cycles.filter((c) => c.kind === "hayd").map((c) => c.start).slice(0, 4);
  if (starts.length < 2) return null;
  const gaps = starts.slice(0, -1).map((s, i) => daysBetween(starts[i + 1], s)).filter((g) => g >= 15 && g <= 90);
  return gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : null;
}

/**
 * Where she is today. Returns { state, day, ... }:
 *   period   bleeding within the limits: no prayer or fasting; day N; waitUntil (the last day it can still be hayd)
 *   istizhar Maliki only: past her habit, waiting up to three days
 *   beyond   past the limit: istihadah, make ghusl and pray
 *   nifas    after birth, day N of at most nifasMax
 *   pure     not bleeding: next expected start, if known
 */
export function whereNow(cycles, madhhab, today = new Date().toISOString().slice(0, 10)) {
  const r = rulesFor(madhhab);
  const open = cycles.find((c) => !c.end);
  const habit = habitOf(cycles);
  const length = cycleLength(cycles);
  const last = cycles.find((c) => c.kind === "hayd");
  if (!open) {
    const next = last && length ? addDays(last.start, length) : null;
    return { state: "pure", habit, length, next, inDays: next ? daysBetween(today, next) : null };
  }
  const day = daysBetween(open.start, today) + 1;
  if (open.kind === "nifas") {
    return day <= r.nifasMax ? { state: "nifas", day, max: r.nifasMax, until: addDays(open.start, r.nifasMax - 1), open } : { state: "beyond", day, nifas: true, open };
  }
  // A new start too soon after the last period is still istihadah (not enough days of purity in between).
  const before = cycles.find((c) => c !== open && c.kind === "hayd" && c.end);
  const gap = before ? daysBetween(before.end, open.start) - 1 : null;
  if (gap !== null && gap < r.tuhr) return { state: "tooSoon", day, gap, tuhr: r.tuhr, open };
  const maliki = !RULES[madhhab] || madhhab === "maliki";
  const limit = habit && maliki ? Math.min(habit + r.istizhar, r.max) : r.max;
  if (habit && maliki && day > habit && day <= limit) return { state: "istizhar", day, habit, until: addDays(open.start, limit - 1), open };
  if (day > limit) return { state: "beyond", day, habit, limit, open };
  return { state: "period", day, habit, until: addDays(open.start, limit - 1), max: limit, open };
}

/**
 * When the bleeding stops: which prayers she must pray (Maliki: if she is pure with time, after her ghusl, for five
 * rak'ahs before sunset she prays Dhuhr and 'Asr, for one rak'ah only 'Asr; before Fajr, time for four rak'ahs means
 * Maghrib and 'Isha, for one only 'Isha). `times` are minutes after midnight; `at` is now in minutes.
 */
export function prayersOnPurity(times, at, madhhab = "maliki") {
  const rak = 4; // minutes, roughly, for one rak'ah after ghusl
  const before = (end, n) => at + n * rak <= end;
  if (at >= times.fajr && at < times.sunrise) return before(times.sunrise, 1) ? ["fajr"] : [];
  if (at >= times.dhuhr && at < times.maghrib) {
    if (madhhab === "hanafi") return at < times.asr ? ["dhuhr"] : ["asr"];
    return before(times.maghrib, 5) ? (at < times.asr ? ["dhuhr"] : ["dhuhr", "asr"]) : ["asr"];
  }
  if (at >= times.maghrib || at < times.fajr) {
    const end = times.fajr + (at < times.fajr ? 0 : 1440);
    const t = at < times.fajr ? at + 1440 : at;
    if (madhhab === "hanafi") return t < times.isha ? ["maghrib"] : ["isha"];
    return t + 4 * rak <= end ? (t < times.isha ? ["maghrib"] : ["maghrib", "isha"]) : ["isha"];
  }
  return [];
}
