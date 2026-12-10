import { config } from "./config.js";

/*
 * Study timetable: Simrah suggests weekly sessions from the learner's preferences, the learner edits them,
 * and the result drives the optional reminders and the calendar (.ics) feed.
 * Days: 0 = Sunday … 6 = Saturday. Times are "HH:MM" in the learner's own time zone.
 */

export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const TIMES_OF_DAY = {
  early: { label: "Early morning", start: "05:30" },
  morning: { label: "Morning", start: "08:00" },
  afternoon: { label: "Afternoon", start: "14:00" },
  evening: { label: "Evening", start: "19:00" },
  night: { label: "Late night", start: "21:30" },
};
export const SESSION_LENGTHS = [25, 45, 60, 90];

/**
 * v1.24.1 what a session is for. A course (the default), or another learning tool: Mastery flashcards, mistakes,
 * a mock exam, viva practice, Quick Solve, Deen Academy and its Qur'an course, Islamic books.
 * course: "any" lets the learner pick one of their courses, "exam" only courses with a mock or book exam.
 */
export const ACTIVITIES = [
  { id: "course", label: "Study a course", icon: "book", course: "any" },
  { id: "review", label: "Flashcards (Mastery)", icon: "cards" },
  { id: "mistakes", label: "Fix my mistakes", icon: "target" },
  { id: "mock", label: "Mock exam", icon: "award", course: "exam" },
  { id: "viva", label: "Viva practice", icon: "mic", course: "any" },
  { id: "solve", label: "Quick Solve practice", icon: "scan" },
  { id: "deen", label: "Deen Academy", icon: "cap", deen: true },
  { id: "quran", label: "Qur'an: tajweed and tafsir", icon: "quran", deen: true },
  { id: "islamic", label: "Islamic books", icon: "book", feature: "islamicBooks" },
];
export const activityOf = (s) => ACTIVITIES.find((a) => a.id === (s?.activity || "course")) || ACTIVITIES[0];

/** Where a session opens, and the words for it ("Mock exam: Mathematics", "Deen Academy"). */
export function activityLink(s) {
  const a = activityOf(s), pack = s.packId ?? s.pack_id;
  return { course: pack ? `/pack/${pack}` : "/", review: "/review", mistakes: "/mistakes", mock: pack ? `/pack/${pack}/exam` : "/school", viva: pack ? `/pack/${pack}/viva` : "/",
    solve: "/solve", deen: "/deen/school", quran: "/deen/school/quran", islamic: "/islamic" }[a.id] || "/";
}
export function slotLabel(s, packTitle = null) {
  const a = activityOf(s);
  if (a.id === "course") return packTitle || null;
  return packTitle && a.course ? `${a.label}: ${packTitle}` : a.label;
}

const pad = (n) => String(n).padStart(2, "0");
const toMin = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const toHHMM = (m) => `${pad(Math.floor(((m % 1440) + 1440) % 1440 / 60))}:${pad(((m % 60) + 60) % 60)}`;
export const validTime = (t) => typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

export function validZone(tz) {
  if (typeof tz !== "string" || !tz || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
export const zoneOf = (user) => (validZone(user?.timezone) ? user.timezone : config.timezone);

/** The learner's local weekday (0–6), minutes past midnight and date (YYYY-MM-DD) at an instant. */
export function localParts(date, tz) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date).map((p) => [p.type, p.value]));
  return { day: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday), minutes: Number(parts.hour) * 60 + Number(parts.minute), date: `${parts.year}-${parts.month}-${parts.day}` };
}

/**
 * Builds a weekly plan.
 * prefs: { days: [0..6], times: ["evening", …], minutes: 45, hoursPerWeek: 6 }
 * courses: [{ id, title, examDate?, weak? }]
 */
export function suggestTimetable(prefs, courses = [], now = new Date()) {
  const days = [...new Set((prefs.days || []).map(Number).filter((d) => d >= 0 && d <= 6))].sort();
  const useDays = days.length ? days : [1, 2, 3, 4, 6];
  const times = (prefs.times || []).filter((t) => TIMES_OF_DAY[t]);
  const useTimes = times.length ? times : ["evening"];
  const minutes = SESSION_LENGTHS.includes(Number(prefs.minutes)) ? Number(prefs.minutes) : 45;
  const hours = Math.max(1, Math.min(40, Number(prefs.hoursPerWeek) || 5));
  // At most two sessions a day, so the plan stays humane.
  const sessions = Math.min(useDays.length * 2, Math.max(1, Math.round((hours * 60) / minutes)));

  // Spread sessions across the chosen days as evenly as possible.
  const perDay = new Map(useDays.map((d) => [d, 0]));
  for (let i = 0; i < sessions; i++) {
    const d = useDays.reduce((best, x) => (perDay.get(x) < perDay.get(best) ? x : best), useDays[i % useDays.length]);
    perDay.set(d, perDay.get(d) + 1);
  }

  // Courses with a nearer exam (or weak topics) get more sessions.
  const weightOf = (c) => {
    let w = 1;
    if (c.examDate) {
      const days = (Date.parse(c.examDate) - now.getTime()) / 86400000;
      if (days >= 0) w += days <= 14 ? 3 : days <= 45 ? 2 : days <= 120 ? 1 : 0;
    }
    if (c.weak) w += 1;
    return w;
  };
  // Weighted round-robin: a course with weight 3 appears in three rounds, weight 1 in one.
  const ordered = [...courses].sort((a, b) => weightOf(b) - weightOf(a));
  const pool = [];
  const maxW = Math.max(0, ...ordered.map(weightOf));
  for (let round = 0; round < maxW; round++) for (const c of ordered) if (weightOf(c) > round) pool.push(c);
  const slots = [];
  let k = 0;
  for (const d of useDays) {
    for (let i = 0; i < perDay.get(d); i++) {
      const t = useTimes[i % useTimes.length];
      // A second session in the same time-of-day starts after the first one plus a 15-minute break.
      const sameBefore = slots.filter((s) => s.day === d && s.tod === t).length;
      const start = toMin(TIMES_OF_DAY[t].start) + sameBefore * (minutes + 15);
      const course = pool.length ? pool[k % pool.length] : null;
      const weekend = d === 0 || d === 6;
      const focus = weekend && i === 0 ? "Practice quiz or mock exam, then teach one idea back" : k % 3 === 2 ? "Flashcards, then fix your weakest topic" : "Flashcards first, then a new lesson";
      slots.push({ day: d, start: toHHMM(start), minutes, packId: course?.id || null, course: course?.title || null, focus, tod: t });
      k++;
    }
  }
  // v1.24.1: a weekly mock exam, in place of the first weekend session, for the course whose exam is nearest.
  const examCourses = courses.filter((c) => c.exam).sort((a, b) => (Date.parse(a.examDate) || Infinity) - (Date.parse(b.examDate) || Infinity));
  if (prefs.mocks && examCourses.length) {
    const s = slots.find((x) => x.day === 6 || x.day === 0) || slots[slots.length - 1];
    if (s) Object.assign(s, { activity: "mock", packId: examCourses[0].id, course: examCourses[0].title, minutes: Math.max(s.minutes, 60), focus: "A full mock exam, timed. Then revise what you missed." });
  }
  // v1.24.1: Deen Academy: three short sessions a week, and the week's Qur'an lesson on Friday, kept clear of study.
  if (prefs.deen) {
    const at = TIMES_OF_DAY[prefs.deenTime] ? prefs.deenTime : "early";
    const wanted = [[1, "deen"], [3, "deen"], [5, "quran"], [6, "deen"]];
    for (const [d, activity] of wanted) {
      let start = toMin(TIMES_OF_DAY[at].start);
      const len = activity === "quran" ? 25 : 20;
      while (slots.some((x) => x.day === d && toMin(x.start) < start + len && start < toMin(x.start) + x.minutes)) start += 30;
      slots.push({ day: d, start: toHHMM(start), minutes: len, packId: null, course: null, activity,
        focus: activity === "quran" ? "This week's Qur'an lesson, then recite what you learned" : "Today's lesson in Deen Academy", tod: at });
    }
  }
  return slots.sort((a, b) => a.day - b.day || a.start.localeCompare(b.start)).map(({ tod, ...s }) => s);
}

/** Cleans slots sent by the client. */
export function cleanSlots(input, ownPackIds, allowed = null) {
  if (!Array.isArray(input)) return [];
  return input.slice(0, 40).map((s) => {
    const a = ACTIVITIES.find((x) => x.id === s.activity && (!allowed || allowed.has(x.id))) || ACTIVITIES[0];
    return {
      day: Number(s.day),
      start: String(s.start || ""),
      minutes: Math.max(10, Math.min(240, Math.round(Number(s.minutes) || 45))),
      packId: a.course && s.packId && ownPackIds.has(s.packId) ? s.packId : null,
      focus: typeof s.focus === "string" ? s.focus.trim().slice(0, 120) : "",
      activity: a.id === "course" ? null : a.id,
    };
  }).filter((s) => s.day >= 0 && s.day <= 6 && validTime(s.start));
}

/** The next session after `now` (in the learner's zone), with the minutes until it starts. */
export function nextSlot(slots, tz, now = new Date()) {
  if (!slots.length) return null;
  const { day, minutes } = localParts(now, tz);
  let best = null;
  for (const s of slots) {
    let diff = (s.day - day) * 1440 + toMin(s.start) - minutes;
    if (diff < 0) diff += 7 * 1440;
    if (!best || diff < best.inMinutes) best = { ...s, inMinutes: diff };
  }
  return best;
}

/** Slots whose reminder is due now: start − lead is within the last `window` minutes (cron may run every 5–10 min). */
export function dueReminders(slots, tz, lead, now = new Date(), window = 15) {
  const { day, minutes, date } = localParts(now, tz);
  const out = [];
  for (const s of slots) {
    // Today's or tomorrow's (for early slots with a lead time that crosses midnight).
    for (const offset of [0, 1]) {
      if ((day + offset) % 7 !== s.day) continue;
      const target = offset * 1440 + toMin(s.start) - lead;
      const late = minutes - target;
      if (late >= 0 && late < window) out.push({ ...s, date: offset ? addDay(date) : date });
    }
  }
  return out;
}
const addDay = (d) => new Date(Date.parse(d + "T12:00:00Z") + 86400000).toISOString().slice(0, 10);

/* ---------- calendar feed (.ics) ---------- */

const icsText = (s) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const fold = (line) => line.length <= 74 ? line : line.match(/.{1,73}/g).join("\r\n ");

function offsetOf(tz, at = new Date()) {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" }).formatToParts(at).find((x) => x.type === "timeZoneName")?.value || "GMT";
  const m = /GMT([+-])(\d{2}):?(\d{2})?/.exec(p);
  return m ? `${m[1]}${m[2]}${m[3] || "00"}` : "+0000";
}

/** A weekly-repeating calendar of the learner's sessions, with an alarm `lead` minutes before. */
export function timetableIcs(slots, { tz, lead = 10, appName, origin, packTitles = new Map(), now = new Date() }) {
  const today = localParts(now, tz);
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const off = offsetOf(tz, now);
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:-//Haidar IT Solutions//${icsText(appName)}//EN`, "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${icsText(appName)} study timetable`, `X-WR-TIMEZONE:${tz}`, "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "BEGIN:VTIMEZONE", `TZID:${tz}`, "BEGIN:STANDARD", "DTSTART:19700101T000000", `TZOFFSETFROM:${off}`, `TZOFFSETTO:${off}`, "END:STANDARD", "END:VTIMEZONE",
  ];
  const byday = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
  for (const s of slots) {
    const ahead = (s.day - today.day + 7) % 7;
    const first = new Date(Date.parse(today.date + "T12:00:00Z") + ahead * 86400000).toISOString().slice(0, 10).replace(/-/g, "");
    const start = s.start.replace(":", "") + "00";
    const end = toHHMM(toMin(s.start) + s.minutes).replace(":", "") + "00";
    const endDay = toMin(s.start) + s.minutes >= 1440 ? new Date(Date.parse(today.date + "T12:00:00Z") + (ahead + 1) * 86400000).toISOString().slice(0, 10).replace(/-/g, "") : first;
    const packId = s.packId ?? s.pack_id;
    const title = activityOf(s).id === "course" ? `Study: ${packId && packTitles.get(packId) ? packTitles.get(packId) : "your courses"}` : slotLabel(s, packId ? packTitles.get(packId) : null);
    lines.push(
      "BEGIN:VEVENT", `UID:${s.id}@${(origin || "learn").replace(/^https?:\/\//, "")}`, `DTSTAMP:${stamp}`,
      `DTSTART;TZID=${tz}:${first}T${start}`, `DTEND;TZID=${tz}:${endDay}T${end}`, `RRULE:FREQ=WEEKLY;BYDAY=${byday[s.day]}`,
      `SUMMARY:${icsText(title)}`, `DESCRIPTION:${icsText((s.focus ? s.focus + ". " : "") + `Open ${appName}: ${origin || ""}${activityLink(s)}`)}`,
      ...(origin ? [`URL:${origin}${activityLink(s)}`] : []),
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsText(title)}`, `TRIGGER:-PT${Math.max(0, lead)}M`, "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
