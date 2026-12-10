// Deen Academy (v1.24, a full year from v1.24.1): twelve monthly courses of 22 lessons on 'aqidah, the Shari'a and
// fiqh (the Maliki school first, the school most followed in northern Nigeria), the seerah and our history, plus a
// year-long Qur'an course of 52 weekly lessons on reading, tajweed and tafsir. The lessons live in ./year/.
// lesson: { id, title, mins, cards: [{ h, t }], quiz: [{ q, o: [options], a: index, why }], refs: [], track, part? }
// Lesson ids from v1.24.0 are kept, so what a learner finished then still counts.
import m01 from "./year/01.js";
import m02 from "./year/02.js";
import m03 from "./year/03.js";
import m04 from "./year/04.js";
import m05 from "./year/05.js";
import m06 from "./year/06.js";
import m07 from "./year/07.js";
import m08 from "./year/08.js";
import m09 from "./year/09.js";
import m10 from "./year/10.js";
import m11 from "./year/11.js";
import m12 from "./year/12.js";
import { LIVING, TAJWEED } from "./year/quran-a.js";
import { TAFSIR } from "./year/quran-b.js";

/** The Qur'an course in its weekly order: a start on reading, then tajweed and tafsir in turn. */
function quranOrder() {
  const [virtues, adab, memorise, tafsirHow] = LIVING;
  const taj = [...TAJWEED], taf = [...TAFSIR];
  const out = [virtues, adab, taj.shift(), tafsirHow];
  while (taj.length || taf.length) {
    if (out.length === 20) out.push(memorise);
    if (taf.length) out.push(taf.shift());
    if (taj.length) out.push(taj.shift());
  }
  return out;
}

const month = (m) => ({ ...m, kind: "month", lessons: m.lessons.map((l) => ({ ...l, track: m.id })) });

export const TRACKS = [
  ...[m01, m02, m03, m04, m05, m06, m07, m08, m09, m10, m11, m12].map(month),
  {
    id: "quran", n: 0, kind: "quran", title: "The Qur'an: reading, tajweed and tafsir", ar: "الْقُرْآن الْكَرِيم", ic: "quran", tone: "emerald",
    blurb: "One lesson a week all year: the Qur'an's rank and manners, tajweed from the makharij to stopping (Warsh and Hafs), and the tafsir of al-Fatihah, Juz 'Amma and great passages.",
    parts: ["Living with the Qur'an", "Tajweed", "Tafsir"],
    lessons: quranOrder().map((l) => ({ ...l, track: "quran" })),
  },
];

export const ALL_LESSONS = TRACKS.flatMap((t) => t.lessons);
const BY_ID = new Map(ALL_LESSONS.map((l) => [l.id, l]));
export const lessonById = (id) => BY_ID.get(id) || null;
// The eight tracks of v1.24.0 open the month that now holds their lessons, so old links still work.
const OLD = { shariah: "m02", taharah: "m03", salah: "m04", sawm: "m06", zakat: "m07", family: "m09", muamalat: "m10", akhlaq: "m11" };
export const trackById = (id) => TRACKS.find((t) => t.id === (OLD[id] || id)) || null;
/** Levels for Deen Academy, by lessons finished (the last one is every lesson of the year). */
export const LEVELS = [
  [0, "Seeker", "طَالِب"], [20, "Student", "تِلْمِيذ"], [60, "Learner of fiqh", "مُتَفَقِّه"], [120, "Diligent student", "مُثَابِر"],
  [200, "Advanced student", "مُتَقَدِّم"], [ALL_LESSONS.length, "Graduate of Deen Academy", "خِرِّيج"],
];
export const levelFor = (n) => [...LEVELS].reverse().find(([min]) => n >= min);
