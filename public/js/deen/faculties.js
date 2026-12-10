// v1.48 the subjects of Deen Academy. Every part of the school sits under one of them: the courses (school.js),
// the Knowledge Library (knowledge.js) and the Islamic books from the catalogue, each book placed by what it teaches
// (Imam Malik's al-Muwatta under fiqh). There is no timeline: a learner covers every lesson of every subject, in any
// order, and the certificate is issued when the last one is done. Shared by the server and the browser.

export const ACADEMY_NAME = "Deen Academy";
export const ACADEMY_SHORT_NAME = "Deen Academy";
export const ACADEMY_AR_NAME = "أكاديمية الدِّين";
export const ACADEMY_CODE = "DA";

export const FACULTIES = [
  { id: "aqidah", title: "'Aqidah: what we believe", ar: "العَقِيدَة", ic: "star", tone: "emerald", blurb: "Knowing Allah, His Names, the angels, the books, the messengers, the Last Day and the decree.", tracks: ["m01"], knowledge: ["aqidah"], topics: ["Aqeedah", "Islam basics"] },
  { id: "quran", title: "The Qur'an and tafsir", ar: "القُرْآن وَالتَّفْسِير", ic: "quran", tone: "gold", blurb: "Reading with tajweed, the meanings of the surahs, and the sciences of the Qur'an.", tracks: ["quran"], knowledge: ["quran", "tajweed", "tafsir"], topics: ["Qur'an and Tafsir"] },
  { id: "hadith", title: "Hadith and the Sunnah", ar: "الحَدِيث", ic: "scroll", tone: "teal", blurb: "The words and way of the Prophet ﷺ, the great collections, and how hadith are checked.", tracks: [], knowledge: ["hadith"], topics: ["Hadith"] },
  { id: "fiqh", title: "Fiqh: the rulings", ar: "الفِقْه", ic: "scale", tone: "blue", blurb: "The Shari'a, purification, prayer, fasting, zakat, Hajj, halal and haram, money and the funeral, the Maliki school first.", tracks: ["m02", "m03", "m04", "m05", "m06", "m07", "m08", "m10"], knowledge: ["taharah", "salah", "sawm", "zakat", "hajj", "halal", "finance", "janazah"], topics: ["Fiqh"] },
  { id: "family", title: "Marriage and family", ar: "الأُسْرَة", ic: "family", tone: "rose", blurb: "Marriage, rights in the home, raising children and keeping family ties.", tracks: ["m09"], knowledge: ["family"], topics: [] },
  { id: "seerah", title: "Seerah and history", ar: "السِّيرَة وَالتَّارِيخ", ic: "compass", tone: "gold", blurb: "The life of the Prophet ﷺ, his Companions, and the history of the Ummah.", tracks: ["m12"], knowledge: ["seerah", "sahabah", "history"], topics: ["Seerah", "Companions and history"] },
  { id: "heart", title: "The heart, character and dua", ar: "التَّزْكِيَة وَالأَخْلَاق", ic: "heart", tone: "violet", blurb: "Purifying the heart, good character, manners, and remembering Allah.", tracks: ["m11"], knowledge: ["akhlaq", "tazkiyah", "dua"], topics: ["Adab and character", "Duas and remembrance"] },
  { id: "arabic", title: "Arabic", ar: "اللُّغَة العَرَبِيَّة", ic: "book", tone: "violet", blurb: "The language of the Qur'an: letters, words and grammar.", tracks: [], knowledge: ["arabic"], topics: ["Arabic"] },
  { id: "today", title: "Islam in today's world", ar: "الإِسْلَام اليَوْم", ic: "globe", tone: "teal", blurb: "Sharing Islam well, and living it at school, at work and online.", tracks: [], knowledge: ["dawah", "modern"], topics: [] },
];
export const facultyById = (id) => FACULTIES.find((f) => f.id === id) || null;
/**
 * v1.54 the administrator adds subjects of their own (each with its lessons, written in full by Simrah) and can take
 * a built-in one out. The server puts the list in place here at start-up and after each change; the browser adds the
 * administrator's own subjects so their pages find them (applyFaculties(list, { keep: true }) keeps the built-in ones).
 */
export function applyFaculties(list, { keep = false } = {}) {
  const next = keep ? [...FACULTIES.filter((f) => !f.custom), ...list.filter((f) => f.custom && !FACULTIES.some((x) => x.id === f.id && !x.custom))] : list;
  FACULTIES.splice(0, FACULTIES.length, ...next);
  FACULTY_IDS.splice(0, FACULTY_IDS.length, ...next.map((f) => f.id));
}
export const FACULTY_IDS = FACULTIES.map((f) => f.id);
export const facultyOfTrack = (trackId) => FACULTIES.find((f) => f.tracks.includes(trackId)) || null;
export const facultyOfSubject = (subjectId) => FACULTIES.find((f) => f.knowledge.includes(subjectId)) || null;

// What a book teaches, from its title first (the catalogue topic is often broader), then from its topic.
const BY_TITLE = [
  ["fiqh", /muwat+a|risal+a|akhdar|ashmawi|mukhtasar|mujtahid|mudaw+ana|\bfiqh|ahkam|ibadat/i],
  ["quran", /tafs[ei]+r|tajw[ei]+d|qur['’]?an|ul[ou]m al/i],
  ["hadith", /hadith|ahadith|sahih|sunan|tirmidh|ab[ui] dawud|nasa['’]?i|ibn majah|riyad|arba['’]?[ie]+n|forty|bulugh|mishkat|musnad|nawaw/i],
  ["aqidah", /aq[ei]+dah|tawh[ei]+d|creed|tahaw|three fundamentals|usul al-?thalath|pillars of (faith|iman)/i],
  ["seerah", /s[ei]+rah|raheeq|shama['’]?il|companions|sahab|khulafa|caliph|tarikh|history/i],
  ["family", /marriage|nikah|family|wife|husband|wives|raising (children|kids)|parenting|tarbiy/i],
  ["heart", /adab|akhlaq|tazkiy|ihya|heart|character|manners|du['’]?a|adhkar|azkar|hisn|fortress/i],
  ["arabic", /arabic|nahw|sarf|ajurr?um|grammar/i],
];
const BY_TOPIC = Object.fromEntries(FACULTIES.flatMap((f) => f.topics.map((t) => [t, f.id])));
/** The subject a book goes under: { title, topic } where topic is its Islamic books topic (Aqeedah, Fiqh, …). */
export function facultyFor(book = {}) {
  const title = String(book.title || "");
  for (const [id, re] of BY_TITLE) if (re.test(title)) return id;
  return BY_TOPIC[book.topic] || "aqidah";
}

// The learner's rank, by how much of the whole school they have covered.
export const RANKS = [[0, "Seeker", "طَالِب"], [0.05, "Student", "تِلْمِيذ"], [0.2, "Learner of fiqh", "مُتَفَقِّه"], [0.4, "Diligent student", "مُثَابِر"], [0.7, "Advanced student", "مُتَقَدِّم"], [1, "Graduate of Deen Academy", "خِرِّيج"]];
export function rankFor(done, total) {
  const share = total ? done / total : 0;
  let r = RANKS[0];
  for (const x of RANKS) if (share >= x[0] && (x[0] < 1 || done >= total)) r = x;
  return { level: r[1], levelAr: r[2] };
}

/*
 * v1.51 Deen Academy as an academy in three stages, each subject taught at every stage it has lessons for:
 *   1 Foundation    the school's own courses (and the first steps of hadith, Arabic and du'a)
 *   2 Intermediate  the Knowledge Library, with tajweed and tafsir
 *   3 Advanced      the classic books and the two Sahihs, chapter by chapter
 * A subject at one stage is a module. When every lesson of a module is passed, its module exam opens (questions from all
 * its lessons, marked by the server); the diploma needs every module exam passed.
 */
export const STAGES = [
  { n: 1, id: "foundation", title: "Foundation", ar: "المَرْحَلَة التَّمْهِيدِيَّة", blurb: "The essentials of every subject, in the school's own short lessons." },
  { n: 2, id: "intermediate", title: "Intermediate", ar: "المَرْحَلَة المُتَوَسِّطَة", blurb: "Deeper study in the Knowledge Library, with tajweed and the tafsir of the surahs." },
  { n: 3, id: "advanced", title: "Advanced", ar: "المَرْحَلَة المُتَقَدِّمَة", blurb: "The classic books and Sahih al-Bukhari and Sahih Muslim, chapter by chapter." },
];
const FIRST_STEPS = ["hadith", "arabic", "dua"]; // Knowledge Library subjects taught at the Foundation stage
/** The stage of a lesson: kind is course, library, book or hadith; subject is its Knowledge Library subject. */
export const stageOf = (kind, subject = "") => (kind === "custom" ? [1, 2, 3].includes(Number(subject)) ? Number(subject) : 2 : kind === "course" ? 1 : kind === "library" ? (FIRST_STEPS.includes(subject) ? 1 : 2) : 3);
export const moduleId = (faculty, stage) => `${faculty}-${stage}`;
export const MODULE_PASS = 60;
/** A grade for a percentage, as on a transcript. */
export const gradeOf = (pct) => (pct == null ? "" : pct >= 85 ? "A" : pct >= 70 ? "B" : pct >= 60 ? "C" : "F");
export const GRADE_WORDS = { A: "Excellent (mumtaz)", B: "Very good (jayyid jiddan)", C: "Good (jayyid)", F: "Not passed yet" };
