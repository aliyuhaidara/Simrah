// v1.51 Sahih al-Bukhari and Sahih Muslim in Deen Academy: each book (kitab) of the two collections is a lesson of
// the Hadith and the Sunnah subject at the Advanced stage. The lesson shows a selection of the book's hadith in full
// (spread through it), links to read the whole book in the library, and ends with an exam made from the hadith
// themselves: which hadith belongs to this book, and who narrated it. No AI is used, and nothing appears until the
// administrator has loaded the two books (Administration → My Deen).
import { db, now } from "./db.js";
import { HttpError } from "./http.js";
import { COLLECTIONS, booksLoaded } from "./hadithBooks.js";
import { choice, rng } from "../public/js/deen/exam.js";

let made = false;
function ensure() {
  if (made) return;
  db.exec(`CREATE TABLE IF NOT EXISTS deen_book_done (user_id TEXT NOT NULL, lesson_id TEXT NOT NULL, score INTEGER NOT NULL, at TEXT NOT NULL, PRIMARY KEY (user_id, lesson_id))`);
  made = true;
}

const CARDS = 8;
// Chapter 0 of the edition holds narrations without a book of their own (repeated from the others), so it is left out.
const chapterRows = (col) => db.all("SELECT n, title, count FROM hadith_chapters WHERE col=? AND count>0 AND n>0 ORDER BY n", col);
const titleOf = (col, ch) => (/^the book of/i.test(ch.title) ? ch.title : `The Book of ${ch.title}`);
const minsOf = (count) => Math.max(5, Math.min(15, 4 + Math.round(Math.min(count, CARDS) * 1.2)));
export const hadithLessonId = (col, n) => `hb:${col}:${n}`;

/** The two collections with their books as lessons, and which this learner has passed. Empty until they are loaded. */
export function hadithLessons(user) {
  if (!booksLoaded()) return [];
  ensure();
  const done = user?.id ? Object.fromEntries(db.all("SELECT lesson_id, score FROM deen_book_done WHERE user_id=? AND lesson_id LIKE 'hb:%'", user.id).map((r) => [r.lesson_id, r.score])) : {};
  // v2.24 only the two Sahihs are Academy lessons (the other collections are in the library to read, not required).
  return Object.values(COLLECTIONS).filter((c) => c.group === "sahih").map((c) => {
    const lessons = chapterRows(c.id).map((ch) => ({ id: hadithLessonId(c.id, ch.n), n: ch.n, title: titleOf(c.id, ch), count: ch.count, mins: minsOf(ch.count), done: done[hadithLessonId(c.id, ch.n)] ?? null }));
    return { id: c.id, title: c.name, ar: c.ar, author: c.author, lessons };
  }).filter((c) => c.lessons.length);
}

const tidy = (s) => String(s || "").replace(/`/g, "'").replace(/\s+/g, " ").trim();
const cut = (s, n) => { s = tidy(s); if (s.length <= n) return s; const i = s.lastIndexOf(" ", n); return s.slice(0, i > n * 0.6 ? i : n) + "…"; };
/** "Narrated Abu Dhar: …" (al-Bukhari) or "Ibn 'Abbas reported: …" (Muslim) → { narrator, body }. */
export function splitNarrator(en) {
  const t = tidy(en);
  const m = t.match(/^Narrated ([^:(]{2,60})(?:\([^)]*\))?\s*:\s*/) || t.match(/^It is (?:reported|narrated) on the authority of ([^:,;(]{3,50}?)(?: that\b|\s*:)\s*/) || t.match(/^([A-Z][^:.;"(]{2,50}?) (?:reported|narrated)(?: that)?[:,]?\s*/);
  if (!m || /^(it|this|that|he|she|they|we|i|the|a|on)\b/i.test(m[1])) return { narrator: "", body: t };
  const who = m[1].replace(/\s*\(.*$/, "").trim();
  return { narrator: who.split(" ").length <= 7 ? who : "", body: t.slice(m[0].length) || t };
}
const FAMOUS = ["Abu Huraira", "'Aisha", "Ibn 'Umar", "Ibn 'Abbas", "Anas bin Malik", "Jabir bin 'Abdullah", "Abu Sa'id al-Khudri", "'Abdullah bin Mas'ud", "Abu Musa", "'Umar bin Al-Khattab", "Abu Dhar", "Umm Salama"];
const plainName = (s) => s.replace(/\bb\.\s/g, "bin ").replace(/\s+/g, " ").trim();

/** The hadith shown in the lesson: spread evenly through the book, not too short or too long where there is a choice. */
function picks(col, n, count) {
  const rows = db.all("SELECT seq, ref, en, ar FROM hadith_books WHERE col=? AND chapter=? ORDER BY seq", col, n);
  const good = rows.filter((r) => tidy(r.en).length >= 80 && tidy(r.en).length <= 1500);
  const from = good.length >= Math.min(CARDS, rows.length) ? good : rows;
  if (from.length <= CARDS) return from;
  return Array.from({ length: CARDS }, (_, i) => from[Math.floor(((i + 0.5) * from.length) / CARDS)]);
}

/** One book of al-Bukhari or Muslim as a lesson in the school's format. */
export function hadithLesson(user, col, n) {
  if (!booksLoaded()) throw new HttpError(409, "The two Sahihs aren't loaded on this server yet.");
  ensure();
  const c = COLLECTIONS[col]?.group === "sahih" ? COLLECTIONS[col] : null;
  const ch = c && db.get("SELECT n, title, count FROM hadith_chapters WHERE col=? AND n=?", col, Number(n));
  if (!ch || ch.n === 0) throw new HttpError(404, "That book of the collection isn't in Deen Academy.");
  const all = chapterRows(col);
  const i = all.findIndex((x) => x.n === ch.n);
  const shown = picks(col, ch.n, ch.count).map((r) => ({ ...r, ...splitNarrator(r.en) }));
  const title = titleOf(col, ch);
  const cards = shown.map((r) => ({ h: `${c.name} ${r.ref}`, t: cut(r.narrator ? `${plainName(r.narrator)} narrated: ${r.body}` : r.body, 950) }));
  // The exam: three hadith to recognise among those of other books, and up to two narrators.
  const rand = rng(hadithLessonId(col, ch.n));
  const others = all.filter((x) => x.n !== ch.n);
  const otherSnippet = () => {
    const o = others[Math.floor(rand() * others.length)];
    const r = o && db.get("SELECT en FROM hadith_books WHERE col=? AND chapter=? ORDER BY seq LIMIT 1 OFFSET ?", col, o.n, Math.floor(rand() * o.count));
    return r ? cut(splitNarrator(r.en).body, 150) : "";
  };
  const quiz = [];
  for (const r of shown.filter((_, k) => k % 3 === 0).slice(0, 3)) {
    const q = choice(`Which of these hadith is in ${title}?`, cut(r.body, 150), Array.from({ length: 6 }, otherSnippet), rand, `It is ${c.name} ${r.ref}.`);
    if (q) quiz.push(q);
  }
  const names = [...new Set(shown.map((r) => plainName(r.narrator)).filter(Boolean))];
  for (const r of shown.filter((x) => x.narrator).slice(1, 3)) {
    const who = plainName(r.narrator);
    const q = choice(`Who narrated this hadith: “${cut(r.body, 120)}”?`, who, [...names, ...FAMOUS].filter((x) => x.toLowerCase() !== who.toLowerCase()), rand, `${who} narrated it (${c.name} ${r.ref}).`);
    if (q) quiz.push(q);
  }
  const id = hadithLessonId(col, ch.n);
  return {
    lesson: {
      id, kind: "hadith", subject: "hadith", collection: { id: c.id, name: c.name, author: c.author }, title, mins: minsOf(ch.count),
      intro: `${title} in ${c.name}, compiled by ${c.author}: ${ch.count} hadith. Read ${shown.length === ch.count ? "them all" : `${shown.length} of them, from across the book`}, then take its exam.`,
      cards, evidence: [{ ref: `${c.name}, ${title}`, text: `The whole book is in the library: all ${ch.count} hadith in Arabic and English.` }],
      read: { href: `/deen/books/${c.id}/${ch.n}`, label: `Read all ${ch.count} hadith` },
      practice: [], views: "", scholar: "", quiz,
      n: i + 1, of: all.length, next: all[i + 1] ? { n: all[i + 1].n, title: titleOf(col, all[i + 1]) } : null,
    },
    done: user?.id ? db.get("SELECT score FROM deen_book_done WHERE user_id=? AND lesson_id=?", user.id, id)?.score ?? null : null,
  };
}

export function markHadithLesson(user, col, n, score) {
  hadithLesson(null, col, n); // checks the collection and the book
  const pct = Math.max(1, Math.min(100, Math.round(Number(score) || 0)));
  db.run("INSERT INTO deen_book_done (user_id, lesson_id, score, at) VALUES (?,?,?,?) ON CONFLICT(user_id, lesson_id) DO UPDATE SET score=MAX(score, excluded.score), at=excluded.at", user.id, hadithLessonId(col, Number(n)), pct, now());
}
