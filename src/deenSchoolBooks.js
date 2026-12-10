// v1.47 Books of Deen Academy: Islamic books from the catalogue (Administration → Islamic books).
// v1.48 every listed Islamic book is part of the school by itself, placed under the subject it teaches (al-Muwatta under
// fiqh; see facultyFor). The administrator can move a book to another subject or leave it out. A book is taught the
// school's way: one lesson per chapter (cards, the book's own words, a short quiz), read from the catalogue copy, so
// learners don't need to add the course and nothing is written by the AI.
import { db, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { getSetting, putSetting } from "./settings.js";
import { FACULTY_IDS, facultyById, facultyFor } from "../public/js/deen/faculties.js";
import { choice, rng } from "../public/js/deen/exam.js";

let made = false;
function ensure() {
  if (made) return;
  db.exec(`CREATE TABLE IF NOT EXISTS deen_book_done (user_id TEXT NOT NULL, lesson_id TEXT NOT NULL, score INTEGER NOT NULL, at TEXT NOT NULL, PRIMARY KEY (user_id, lesson_id))`);
  made = true;
}

const listedIslamic = () => db.all(`SELECT c.id, c.title, c.blurb, c.lessons, c.minutes, c.pack_id, c.adds, p.book FROM catalogue c LEFT JOIN packs p ON p.id=c.pack_id
  WHERE c.kind='islamic' AND c.status='listed' ORDER BY c.title`);
const choices = () => {
  const s = getSetting("deenSchoolBooks", null) || {};
  return { exclude: Array.isArray(s.exclude) ? s.exclude : [], faculty: s.faculty && typeof s.faculty === "object" ? s.faculty : {} };
};
const shape = (e, c = choices()) => {
  const info = parse(e.book, null) || {};
  const auto = facultyFor({ title: e.title, topic: info.topic });
  const chosen = FACULTY_IDS.includes(c.faculty[e.id]) ? c.faculty[e.id] : null;
  return { id: e.id, title: e.title, author: info.author || "", topic: info.topic || "", blurb: String(e.blurb || info.blurb || "").slice(0, 300), packId: e.pack_id, faculty: chosen || auto, auto, moved: !!chosen && chosen !== auto, included: !c.exclude.includes(e.id), adds: e.adds };
};

/** v1.51 the subject a book is shelved under (the administrator's choice, else by what it teaches), and whether it is in the school. */
export function bookPlace(entryId, title, topic) {
  const c = choices();
  const chosen = FACULTY_IDS.includes(c.faculty[entryId]) ? c.faculty[entryId] : null;
  return { faculty: chosen || facultyFor({ title, topic }), inSchool: !c.exclude.includes(entryId) };
}

/** The books in the school (not left out), each with its subject. */
export function schoolBookList() {
  const c = choices();
  return listedIslamic().map((e) => shape(e, c)).filter((b) => b.included);
}
export const schoolBookIds = () => schoolBookList().map((b) => b.id);

export function adminSchoolBooks() {
  const books = listedIslamic().map((e) => ({ ...shape(e), lessons: lessonsOf(e.pack_id).length }));
  return { books, chosen: books.filter((b) => b.included).map((b) => b.id), subjects: FACULTY_IDS.map((id) => ({ id, title: facultyById(id).title })) };
}
/** { faculty: { bookId: subjectId }, exclude: [bookIds] } from the administrator. A book's own subject needs no entry. */
export function saveSchoolBooks(input = {}) {
  const listed = new Map(listedIslamic().map((e) => [e.id, e]));
  const c = choices();
  const faculty = { ...c.faculty };
  for (const [id, f] of Object.entries(input.faculty && typeof input.faculty === "object" ? input.faculty : {})) {
    if (!listed.has(id)) continue;
    if (f && !FACULTY_IDS.includes(f)) throw new HttpError(400, "Choose one of Deen Academy's subjects.");
    const e = listed.get(id);
    if (!f || f === facultyFor({ title: e.title, topic: (parse(e.book, null) || {}).topic })) delete faculty[id];
    else faculty[id] = f;
  }
  const exclude = Array.isArray(input.exclude) ? [...new Set(input.exclude.map(String))].filter((id) => listed.has(id)) : c.exclude;
  putSetting("deenSchoolBooks", { exclude, faculty });
  return adminSchoolBooks();
}

/* ---------- a book taught as Deen Academy lessons ---------- */
const lessonsOf = (packId) => (packId ? db.all("SELECT id, ord, title, word_count FROM topics WHERE pack_id=? AND COALESCE(skipped,0)=0 ORDER BY ord", packId) : []);
const minsOf = (words) => Math.max(3, Math.min(15, Math.round((Number(words) || 600) / 160)));
/** Each school book with its chapters as lessons, and which this learner has done. */
export function schoolBooks(user, list = schoolBookList()) {
  ensure();
  const done = user?.id ? Object.fromEntries(db.all("SELECT lesson_id, score FROM deen_book_done WHERE user_id=?", user.id).map((r) => [r.lesson_id, r.score])) : {};
  return list.map((b) => {
    const lessons = lessonsOf(b.packId).map((t) => ({ id: `${b.id}:${t.id}`, topic: t.id, title: t.title, mins: minsOf(t.word_count), done: done[`${b.id}:${t.id}`] ?? null }));
    return { id: b.id, title: b.title, author: b.author, blurb: b.blurb, faculty: b.faculty, lessons, done: lessons.filter((l) => l.done != null).length, total: lessons.length };
  });
}

const plain = (s) => String(s || "").replace(/\*\*|__|`/g, "").replace(/^\s*[-*]\s+/gm, "• ").replace(/[ \t]+/g, " ").trim();
const cut = (s, n) => { s = plain(s); if (s.length <= n) return s; const i = s.lastIndexOf(" ", n); return s.slice(0, i > n * 0.6 ? i : n) + "…"; };
/** The explanation's sections (### headings) as cards; long ones split by paragraph. */
function cardsFrom(text, title) {
  const out = [];
  const parts = String(text || "").split(/^#{1,4}\s+(.+)$/m);
  // parts: [before, heading1, body1, heading2, body2, …]
  const sections = [[title, parts[0]]];
  for (let i = 1; i < parts.length; i += 2) sections.push([parts[i], parts[i + 1] || ""]);
  for (const [hd, body] of sections) {
    const paras = String(body).split(/\n\s*\n/).map(plain).filter(Boolean);
    let buf = "";
    const push = () => { if (buf) out.push({ h: cut(hd, 90), t: buf }); buf = ""; };
    for (const p of paras) { if (buf && buf.length + p.length > 850) push(); buf = buf ? `${buf}\n\n${p}` : cut(p, 900); }
    push();
  }
  return out;
}

/** One chapter of a school book as a lesson in the school's format (as the Knowledge Library's). */
export function bookLesson(user, bookId, topicId) {
  ensure();
  const b = schoolBookList().find((x) => x.id === bookId);
  if (!b) throw new HttpError(404, "That book isn't in Deen Academy.");
  const t = db.get("SELECT * FROM topics WHERE id=? AND pack_id=? AND COALESCE(skipped,0)=0", topicId, b.packId);
  if (!t) throw new HttpError(404, "That chapter isn't in the book.");
  const all = lessonsOf(b.packId);
  const i = all.findIndex((x) => x.id === t.id);
  let cards = cardsFrom(t.explanation, t.title);
  if (cards.length < 2) cards = [...cards, ...cardsFrom(t.source_text, t.title)].slice(0, 6);
  cards = cards.slice(0, 8);
  const keys = (parse(t.key_points, []) || []).map((x) => plain(typeof x === "string" ? x : x?.point || "")).filter(Boolean).slice(0, 6);
  if (keys.length) cards.push({ h: "The key points", t: keys.map((k) => `• ${k.replace(/^•\s*/, "")}`).join("\n") });
  const terms = (parse(t.terms, []) || []).filter((x) => x?.term).slice(0, 6);
  if (terms.length) cards.push({ h: "Words to know", t: terms.map((x) => `${plain(x.term)}: ${plain(x.definition || x.meaning || "")}`).join("\n") });
  if (t.example) cards.push({ h: "An example", t: cut(t.example, 700) });
  const quiz = db.all("SELECT type, prompt, options, answer, explanation FROM questions WHERE topic_id=? AND type IN ('mcq','tf') ORDER BY CASE WHEN COALESCE(origin,'lesson')='lesson' THEN 0 ELSE 1 END, created_at LIMIT 12", t.id)
    .map((q) => { const o = (parse(q.options, []) || []).map((x) => plain(String(x ?? ""))).filter(Boolean).slice(0, 4); const a = Number(q.answer); return { q: plain(q.prompt), o, a: Number.isInteger(a) && a >= 0 && a < o.length ? a : 0, why: plain(q.explanation || "") }; })
    .filter((q) => q.q && q.o.length >= 2).slice(0, 5);
  // v1.49 every lesson ends with an exam: a chapter with few questions of its own gets more from its words to know
  // and its key points, with the other chapters' as the wrong answers.
  if (quiz.length < 3) {
    const rand = rng(t.id);
    const rest = db.all("SELECT key_points, terms FROM topics WHERE pack_id=? AND id<>? AND COALESCE(skipped,0)=0", b.packId, t.id);
    const defOf = (x) => plain(x.definition || x.meaning || "");
    const otherDefs = rest.flatMap((r) => (parse(r.terms, []) || []).map(defOf));
    const otherKeys = rest.flatMap((r) => (parse(r.key_points, []) || []).map((x) => plain(typeof x === "string" ? x : x?.point || "")));
    for (const x of terms) { if (quiz.length >= 3) break; const q = choice(`What does “${plain(x.term)}” mean?`, defOf(x), [...otherDefs, ...terms.filter((y) => y !== x).map(defOf)], rand, `${plain(x.term)}: ${defOf(x)}.`); if (q) quiz.push(q); }
    for (const k of keys) { if (quiz.length >= 3) break; const q = choice("Which of these does this chapter teach?", k, otherKeys, rand, k); if (q) quiz.push(q); }
  }
  const id = `${b.id}:${t.id}`;
  return {
    lesson: {
      id, book: { id: b.id, title: b.title, author: b.author }, subject: b.faculty, title: t.title, mins: minsOf(t.word_count),
      intro: cut(t.summary || "", 400), cards,
      evidence: t.source_text ? [{ ref: `From ${b.title}${b.author ? `, ${b.author}` : ""}`, text: cut(t.source_text, 700) }] : [],
      practice: [], views: "", quiz, scholar: "",
      n: i + 1, of: all.length, next: all[i + 1] ? { id: `${b.id}:${all[i + 1].id}`, topic: all[i + 1].id, title: all[i + 1].title } : null,
    },
    done: user?.id ? db.get("SELECT score FROM deen_book_done WHERE user_id=? AND lesson_id=?", user.id, id)?.score ?? null : null,
  };
}

export function markBookLesson(user, bookId, topicId, score) {
  ensure();
  bookLesson(null, bookId, topicId); // checks the book and the chapter
  const pct = Math.max(1, Math.min(100, Math.round(Number(score) || 0)));
  db.run("INSERT INTO deen_book_done (user_id, lesson_id, score, at) VALUES (?,?,?,?) ON CONFLICT(user_id, lesson_id) DO UPDATE SET score=MAX(score, excluded.score), at=excluded.at", user.id, `${bookId}:${topicId}`, pct, now());
}
