// v1.51 The Library: the Islamic books as a modern library, with proper book keeping.
// Learners browse shelves by subject (the subjects of Deen Academy), search by title, author or chapter, filter by
// language and sort; each book has its catalogue record (accession number, call number, author, language, edition) and
// its contents. The administrator keeps the register (Administration → My Deen → The Library): every book from its first
// upload, accession numbers given in order and never reused, call numbers by subject and author (editable), what each
// record is missing, likely duplicates, withdrawing and returning a book, a CSV of the register, and Simrah filling in
// blank details from the book itself.
import { randomUUID } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { aiEnabled, config } from "./config.js";
import { completeJsonFull } from "./engine/ai.js";
import { db, now } from "./db.js";
import { HttpError } from "./http.js";
import { getSetting, putSetting } from "./settings.js";
import { bookInfo, editBook } from "./books.js";
import { CATEGORIES, copyOf, schoolInfo } from "./catalogue.js";
import { bookPlace } from "./deenSchoolBooks.js";
import { FACULTIES, facultyById } from "../public/js/deen/faculties.js";
import { suggestCourseFolders } from "./libraryFolders.js";

let made = false;
function ensure() {
  if (made) return;
  db.exec(`CREATE TABLE IF NOT EXISTS library_register (
    pack_id TEXT PRIMARY KEY, accession TEXT NOT NULL UNIQUE, call_no TEXT NOT NULL DEFAULT '', language TEXT NOT NULL DEFAULT '', translator TEXT NOT NULL DEFAULT '',
    edition TEXT NOT NULL DEFAULT '', publisher TEXT NOT NULL DEFAULT '', year TEXT NOT NULL DEFAULT '', pages TEXT NOT NULL DEFAULT '', isbn TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '', filled_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS deen_book_done (user_id TEXT NOT NULL, lesson_id TEXT NOT NULL, score INTEGER NOT NULL, at TEXT NOT NULL, PRIMARY KEY (user_id, lesson_id));`);
  made = true;
}

// The classes of the Library, one per subject of Deen Academy.
export const CLASSES = { aqidah: ["200", "AQD"], quran: ["210", "QUR"], hadith: ["220", "HAD"], fiqh: ["230", "FIQ"], family: ["240", "FAM"], seerah: ["250", "SIR"], heart: ["260", "TAZ"], arabic: ["270", "ARB"], today: ["280", "MOD"] };
export const LANGUAGES = ["English", "Arabic", "Hausa", "Arabic and English", "Yoruba", "Igala", "French", "Other"];
const FIELDS = ["language", "translator", "edition", "publisher", "year", "pages", "isbn", "notes"];
const str = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

/** Three letters for the author, as on a spine label: "Imam Malik ibn Anas" → MAL. */
export function cutter(author = "", title = "") {
  const skip = /^(imam|al|ash|as|ad|an|ar|at|az|ibn|bin|abu|abi|abd|shaykh|sheikh|shaikh|sayyid|hafiz|dr|the|muhammad)$/i;
  const words = String(author || title).replace(/['’`]/g, "").split(/[\s-]+/).filter(Boolean);
  const w = words.find((x) => !skip.test(x) && /^[a-z]/i.test(x)) || words[0] || "ANO";
  return w.replace(/[^a-z]/gi, "").slice(0, 3).toUpperCase().padEnd(3, "X");
}
export const autoCallNo = (faculty, author, title) => {
  const [n, code] = CLASSES[faculty] || CLASSES.aqidah;
  const t = String(title || "").replace(/^(the|al-|an-|ash-|as-|ar-|at-|ad-)\s*/i, "").charAt(0).toLowerCase() || "x";
  return `${n} ${code} ${cutter(author, title)} ${t}`;
};

// The library's own copies: books the administrator made, and any pack an Islamic catalogue entry points at (not learners' copies).
const MASTER = "p.kind='islamic' AND (p.user_id='system' OR EXISTS (SELECT 1 FROM catalogue c WHERE c.pack_id=p.id AND c.kind='islamic'))";
const islamicPacks = () => db.all(`SELECT p.* FROM packs p WHERE ${MASTER} ORDER BY p.created_at, p.id`);
/** Gives every book its accession number, in the order the books came in. Numbers are never reused. */
function register() {
  ensure();
  const have = new Map(db.all("SELECT * FROM library_register").map((r) => [r.pack_id, r]));
  for (const p of islamicPacks()) {
    if (have.has(p.id)) continue;
    const seq = (Number(getSetting("libraryAccessionSeq", 0)) || 0) + 1;
    putSetting("libraryAccessionSeq", seq);
    const year = String(p.created_at || now()).slice(0, 4);
    const row = { pack_id: p.id, accession: `IB-${year}-${String(seq).padStart(4, "0")}`, created_at: now(), updated_at: now() };
    db.run("INSERT INTO library_register (pack_id, accession, created_at, updated_at) VALUES (?,?,?,?)", row.pack_id, row.accession, row.created_at, row.updated_at);
    have.set(p.id, { ...row, call_no: "", language: "", translator: "", edition: "", publisher: "", year: "", pages: "", isbn: "", notes: "", filled_by: "" });
  }
  return have;
}

const entryOf = (packId) => db.get("SELECT * FROM catalogue WHERE pack_id=? AND kind='islamic' ORDER BY created_at DESC LIMIT 1", packId);
const words = (t) => new Set(String(t).toLowerCase().replace(/['’`]/g, "").replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 2 && !["the", "and", "book", "kitab"].includes(w)));
const flat = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, "");

/** One book as the Library shows it (learner) or keeps it (administrator). */
function record(p, reg, e, { admin = false, user = null } = {}) {
  const info = bookInfo(p);
  const place = bookPlace(e?.id || "", p.title, info.topic);
  const f = facultyById(place.faculty);
  const chapters = db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND COALESCE(skipped,0)=0", p.id).n;
  const out = {
    id: e?.id || null, packId: p.id, title: p.title, author: info.author, topic: info.topic, blurb: str(info.blurb || e?.blurb || "", 400), ownBlurb: !!info.blurb,
    subject: place.faculty, subjectTitle: f?.title || "", tone: f?.tone || "emerald", ic: f?.ic || "book", inSchool: !!e && e.status === "listed" && place.inSchool,
    accession: reg.accession, callNo: reg.call_no || autoCallNo(place.faculty, info.author, p.title), callAuto: !reg.call_no,
    language: reg.language, translator: reg.translator, edition: reg.edition, publisher: reg.publisher, year: reg.year, pages: reg.pages, isbn: reg.isbn,
    licence: info.licence, source: info.url, teens: !!info.teens,
    chapters, minutes: e?.minutes || 0, readers: e?.adds || 0, listedAt: e?.listed_at || null, addedAt: p.created_at,
  };
  if (user) out.added = e ? copyOf(user.id, e.id) : null;
  if (admin) {
    Object.assign(out, {
      status: !e ? (p.status === "ready" ? "unlisted" : p.status) : e.status === "listed" ? "listed" : e.status === "hidden" ? "withdrawn" : e.status,
      buildStatus: p.status, notes: reg.notes, filledBy: reg.filled_by, updatedAt: reg.updated_at,
      waiting: db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND COALESCE(skipped,0)=0 AND ai_pending=1", p.id).n,
    });
  }
  return out;
}

/** What a record is missing, for the register's audit. */
function missing(r) {
  const m = [];
  if (!r.author) m.push("author");
  if (!r.ownBlurb) m.push("description");
  if (!r.language) m.push("language");
  if (!r.licence) m.push("licence or permission");
  if (!r.chapters) m.push("chapters");
  if (r.waiting) m.push(`${r.waiting} chapters still being written`);
  return m;
}

/* ---------- learners ---------- */
const SORTS = ["title", "author", "newest", "readers"];
export function libraryBooks(user, { q = "", subject = "", lang = "", sort = "title" } = {}) {
  const reg = register();
  const rows = db.all("SELECT * FROM catalogue WHERE kind='islamic' AND status='listed'").map((e) => {
    const p = db.get("SELECT * FROM packs WHERE id=?", e.pack_id);
    return p && reg.get(p.id) ? record(p, reg.get(p.id), e, { user }) : null;
  }).filter(Boolean);
  const all = rows;
  const ws = str(q, 80).toLowerCase().split(" ").filter(Boolean);
  const hay = (b) => `${b.title} ${b.author} ${b.topic} ${b.blurb} ${b.subjectTitle} ${b.callNo} ${b.accession} ${b.translator} ${b.publisher} ${db.all("SELECT title FROM topics WHERE pack_id=? AND COALESCE(skipped,0)=0", b.packId).map((t) => t.title).join(" ")}`.toLowerCase();
  let list = ws.length ? rows.filter((b) => { const s = hay(b); return ws.every((w) => s.includes(w)); }) : rows;
  if (subject) list = list.filter((b) => b.subject === subject);
  if (lang) list = list.filter((b) => (b.language || "English") === lang);
  const by = SORTS.includes(sort) ? sort : "title";
  list.sort(by === "author" ? (a, b) => (a.author || "~").localeCompare(b.author || "~") || a.title.localeCompare(b.title)
    : by === "newest" ? (a, b) => String(b.listedAt || "").localeCompare(String(a.listedAt || ""))
    : by === "readers" ? (a, b) => b.readers - a.readers || a.title.localeCompare(b.title)
    : (a, b) => a.title.replace(/^(the|al-)\s*/i, "").localeCompare(b.title.replace(/^(the|al-)\s*/i, "")));
  return {
    total: all.length, found: list.length, books: list,
    shelves: FACULTIES.map((f) => ({ id: f.id, title: f.title, ar: f.ar, ic: f.ic, tone: f.tone, code: CLASSES[f.id].join(" "), count: all.filter((b) => b.subject === f.id).length })).filter((s) => s.count),
    languages: [...new Set(all.map((b) => b.language || "English"))].sort(),
    stats: { chapters: all.reduce((n, b) => n + b.chapters, 0), readers: all.reduce((n, b) => n + b.readers, 0), authors: new Set(all.map((b) => b.author).filter(Boolean)).size },
  };
}

export function libraryBook(user, entryId) {
  const reg = register();
  const e = db.get("SELECT * FROM catalogue WHERE id=? AND kind='islamic'", String(entryId));
  if (!e || (e.status !== "listed" && user.role !== "admin")) throw new HttpError(404, "That book isn't in the Library.");
  const p = db.get("SELECT * FROM packs WHERE id=?", e.pack_id);
  if (!p) throw new HttpError(404, "That book isn't in the Library.");
  const r = record(p, reg.get(p.id) || register().get(p.id), e, { user });
  const contents = db.all("SELECT id, title, summary, word_count FROM topics WHERE pack_id=? AND COALESCE(skipped,0)=0 ORDER BY ord", p.id)
    .map((t, i) => ({ n: i + 1, topic: t.id, title: t.title, summary: str(t.summary || "", 200), mins: Math.max(3, Math.min(15, Math.round((Number(t.word_count) || 600) / 160))) }));
  const done = user ? new Set(db.all("SELECT lesson_id FROM deen_book_done WHERE user_id=? AND lesson_id LIKE ?", user.id, `${e.id}:%`).map((x) => x.lesson_id.split(":").slice(1).join(":"))) : new Set();
  const related = libraryBooks(user, { subject: r.subject }).books.filter((b) => b.id !== e.id).slice(0, 6);
  return { book: { ...r, contents: contents.map((c) => ({ ...c, done: done.has(c.topic) })) }, related };
}

/** A very short, attributed passage for a share card, taken from the book's imported source text. */
export function libraryPassage(user, entryId, topicId = "") {
  const e = db.get("SELECT * FROM catalogue WHERE id=? AND kind='islamic'", String(entryId));
  if (!e || (e.status !== "listed" && user.role !== "admin")) throw new HttpError(404, "That book isn't in the Library.");
  const p = db.get("SELECT * FROM packs WHERE id=?", e.pack_id);
  if (!p) throw new HttpError(404, "That book isn't in the Library.");
  const topic = topicId
    ? db.get("SELECT id, title, source_text FROM topics WHERE pack_id=? AND id=? AND skipped=0", p.id, String(topicId))
    : db.get("SELECT id, title, source_text FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord LIMIT 1", p.id);
  if (!topic) throw new HttpError(404, "That chapter isn't available.");
  const source = String(topic.source_text || "").replace(/\s+/g, " ").trim();
  const sentences = source.split(/(?<=[.!?؟])\s+/u).map((s) => s.replace(/^[\s•*-]+/, "").trim()).filter(Boolean);
  const countWords = (s) => s.trim().split(/\s+/u).filter(Boolean).length;
  const quote = sentences.find((s) => countWords(s) >= 5 && countWords(s) <= 25)
    || sentences.map((s) => s.trim()).find((s) => countWords(s) >= 5)?.split(/\s+/u).slice(0, 25).join(" ")
    || "";
  if (!quote) throw new HttpError(409, "This chapter has no readable passage for a share card yet.");
  return { quote, chapter: topic.title, title: p.title, author: bookInfo(p).author || "" };
}

/* ---------- searchable learner bookshelf: public domain and properly licensed books ---------- */
export const TEXT_CATEGORIES = [
  ["fiction", "Fiction & novels"], ["islamic", "Islamic learning"], ["education", "Learning & education"],
  ["career-skills", "Career & practical skills"], ["entrepreneurship", "Business & entrepreneurship"],
  ["personal-development", "Personal development"], ["history-biography", "History & biography"],
  ["science-technology", "Science & technology"], ["philosophy", "Ideas & philosophy"], ["language", "Language & communication"],
];
const TEXT_CATEGORY_IDS = new Set(TEXT_CATEGORIES.map(([id]) => id));
let textReady = false;
function ensureTextLibrary() {
  if (textReady) return;
  db.exec(`CREATE TABLE IF NOT EXISTS library_textbooks (
    id TEXT PRIMARY KEY, source_key TEXT NOT NULL UNIQUE, package_id TEXT NOT NULL, title TEXT NOT NULL, author TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL, subcategory TEXT NOT NULL DEFAULT '', language TEXT NOT NULL DEFAULT 'English', description TEXT NOT NULL DEFAULT '',
    source_url TEXT NOT NULL, source_name TEXT NOT NULL DEFAULT '', license TEXT NOT NULL, attribution TEXT NOT NULL DEFAULT '',
    external_pdf_url TEXT NOT NULL DEFAULT '', external_only INTEGER NOT NULL DEFAULT 0, link_verified INTEGER NOT NULL DEFAULT 0,
    rights_note TEXT NOT NULL DEFAULT '', review_notes TEXT NOT NULL DEFAULT '', rights_confirmed INTEGER NOT NULL DEFAULT 0, pdf_file TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'review',
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS library_textbooks_status_category ON library_textbooks(status, category, subcategory, title);
    CREATE TABLE IF NOT EXISTS library_text_sections (
      id TEXT PRIMARY KEY, book_id TEXT NOT NULL, ord INTEGER NOT NULL, title TEXT NOT NULL, text TEXT NOT NULL,
      FOREIGN KEY(book_id) REFERENCES library_textbooks(id) ON DELETE CASCADE);
    CREATE INDEX IF NOT EXISTS library_text_sections_book_order ON library_text_sections(book_id, ord);
    CREATE TABLE IF NOT EXISTS library_text_progress (
      user_id TEXT NOT NULL, book_id TEXT NOT NULL, section_id TEXT NOT NULL, read_at TEXT NOT NULL,
      PRIMARY KEY(user_id, book_id, section_id));`);
  const cols = new Set(db.all("PRAGMA table_info(library_textbooks)").map((c) => c.name));
  if (!cols.has("rights_confirmed")) db.exec("ALTER TABLE library_textbooks ADD COLUMN rights_confirmed INTEGER NOT NULL DEFAULT 0");
  if (!cols.has("external_pdf_url")) db.exec("ALTER TABLE library_textbooks ADD COLUMN external_pdf_url TEXT NOT NULL DEFAULT ''");
  if (!cols.has("external_only")) db.exec("ALTER TABLE library_textbooks ADD COLUMN external_only INTEGER NOT NULL DEFAULT 0");
  if (!cols.has("link_verified")) db.exec("ALTER TABLE library_textbooks ADD COLUMN link_verified INTEGER NOT NULL DEFAULT 0");
  if (!cols.has("pdf_file")) db.exec("ALTER TABLE library_textbooks ADD COLUMN pdf_file TEXT NOT NULL DEFAULT ''");
  textReady = true;
}
const textStr = (v, max = 240) => (typeof v === "string" ? v.replace(/\u0000/g, "").trim().slice(0, max) : "");
const slug = (v) => textStr(v, 100).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "book";
const bookSourceKey = (book) => (textStr(book.sourceUrl, 500).toLowerCase() || `package:${slug(book.id || book.title)}`);
function textBook(row, { sections = false, userId = "" } = {}) {
  const out = {
    id: row.id, title: row.title, author: row.author, category: row.category,
    categoryTitle: TEXT_CATEGORIES.find(([id]) => id === row.category)?.[1] || "Other", subcategory: row.subcategory,
    language: row.language, description: row.description, sourceUrl: row.source_url, sourceName: row.source_name,
    license: row.license, attribution: row.attribution, rightsNote: row.rights_note, rightsConfirmed: !!row.rights_confirmed,
    externalOnly: !!row.external_only, externalPdfUrl: row.external_pdf_url || "", linkVerified: !!row.link_verified, reviewNotes: row.review_notes,
    hasPdf: !!row.pdf_file, pdfUrl: row.pdf_file ? `/api/library/books/${encodeURIComponent(row.id)}/pdf` : "",
    status: row.status, updatedAt: row.updated_at,
  };
  if (sections) {
    const done = userId ? new Set(db.all("SELECT section_id FROM library_text_progress WHERE user_id=? AND book_id=?", userId, row.id).map((x) => x.section_id)) : new Set();
    out.sections = db.all("SELECT id, ord, title FROM library_text_sections WHERE book_id=? ORDER BY ord", row.id)
      .map((s) => ({ ...s, done: done.has(s.id) }));
  } else {
    out.sectionCount = db.get("SELECT COUNT(*) AS n FROM library_text_sections WHERE book_id=?", row.id).n;
    out.readers = db.get("SELECT COUNT(DISTINCT user_id) AS n FROM library_text_progress WHERE book_id=?", row.id).n;
  }
  return out;
}

/** Books are stored as plain text sections so search, reading, and highlighting never need an AI request. */
export function searchTextBooks(user, { q = "", category = "", subcategory = "" } = {}) {
  ensureTextLibrary();
  const query = textStr(q, 100).toLowerCase();
  const words = query.split(/\s+/).filter(Boolean).slice(0, 5);
  const rows = db.all("SELECT * FROM library_textbooks WHERE status='listed' ORDER BY category, subcategory, title");
  const eligible = rows.filter((b) => (!category || b.category === category) && (!subcategory || b.subcategory === subcategory));
  // Search the section table once per query word rather than once per book. Each word can match metadata or
  // original text, preserving multi-word search while keeping query count independent of the shelf size.
  const idsForWord = new Map();
  for (const word of words) {
    const ids = new Set(eligible.filter((b) => `${b.title} ${b.author} ${b.description} ${b.category} ${b.subcategory}`.toLowerCase().includes(word)).map((b) => b.id));
    if (ids.size < eligible.length) {
      const contentIds = db.all(`SELECT DISTINCT s.book_id FROM library_text_sections s JOIN library_textbooks b ON b.id=s.book_id
        WHERE b.status='listed' ${category ? "AND b.category=?" : ""} ${subcategory ? "AND b.subcategory=?" : ""}
        AND lower(s.title || ' ' || s.text) LIKE ?`, ...[...(category ? [category] : []), ...(subcategory ? [subcategory] : []), `%${word}%`]).map((r) => r.book_id);
      contentIds.forEach((id) => ids.add(id));
    }
    idsForWord.set(word, ids);
  }
  const matched = eligible.filter((b) => words.every((w) => idsForWord.get(w)?.has(b.id)));
  const books = matched.slice(0, 100).map((b) => textBook(b));
  const categories = TEXT_CATEGORIES.map(([id, title]) => ({ id, title, count: rows.filter((b) => b.category === id).length,
    subcategories: [...new Set(rows.filter((b) => b.category === id).map((b) => b.subcategory).filter(Boolean))].sort() })).filter((c) => c.count);
  return { books, total: rows.length, found: matched.length, query, categories, categoryOptions: TEXT_CATEGORIES.map(([id, title]) => ({ id, title })) };
}

export function textBookDetail(user, id) {
  ensureTextLibrary();
  const row = db.get("SELECT * FROM library_textbooks WHERE id=? AND status='listed'", String(id));
  if (!row) throw new HttpError(404, "That book isn't on the shelves.");
  return { book: textBook(row, { sections: true, userId: user.id }) };
}

/** Full plain-text export data, requested only when a learner chooses to save/share a whole text book. */
export function textBookExport(user, id) {
  ensureTextLibrary();
  const row = db.get("SELECT * FROM library_textbooks WHERE id=? AND status='listed'", String(id));
  if (!row) throw new HttpError(404, "That book isn't on the shelves.");
  if (row.external_only || row.pdf_file) throw new HttpError(409, "This edition is a PDF. Use Download for offline reading to save its complete original file.");
  const sections = db.all("SELECT ord, title, text FROM library_text_sections WHERE book_id=? ORDER BY ord", String(id));
  if (!sections.length) throw new HttpError(409, "This book has no text sections to export.");
  const chars = sections.reduce((n, s) => n + String(s.text || "").length, 0);
  if (chars > 2_000_000) throw new HttpError(413, "This book is too large for one phone-friendly PDF. Save or share a chapter at a time.");
  return { book: { title: row.title, author: row.author, sourceName: row.source_name, license: row.license, attribution: row.attribution }, sections, chars };
}

/** A verified library PDF is streamed from its single stored original. Review queue PDFs are admin-only. */
export function textBookPdfFile(user, id, { admin = false } = {}) {
  ensureTextLibrary();
  const row = db.get("SELECT pdf_file, status FROM library_textbooks WHERE id=?", String(id));
  if (!row?.pdf_file || (row.status !== "listed" && !(admin && user?.role === "admin"))) throw new HttpError(404, "That PDF isn't available.");
  const name = basename(row.pdf_file);
  if (!/^[a-f0-9-]{36}\.pdf$/i.test(name)) throw new HttpError(404, "That PDF isn't available.");
  return resolve(config.dataDir, "library-books", name);
}

/** The only remote PDF source proxied to learners is a listed, external-only OpenStax asset. */
export function textBookOpenStaxPdfSource(user, id) {
  ensureTextLibrary();
  if (!user) throw new HttpError(401, "Sign in to read this book.");
  const row = db.get("SELECT external_pdf_url, external_only, status FROM library_textbooks WHERE id=? AND status='listed'", String(id));
  if (!row?.external_only || !row.external_pdf_url) throw new HttpError(404, "That official OpenStax PDF isn't available.");
  let url;
  try { url = new URL(row.external_pdf_url); } catch { throw new HttpError(404, "That official OpenStax PDF isn't available."); }
  if (url.protocol !== "https:" || url.hostname !== "assets.openstax.org" || !url.pathname.toLowerCase().endsWith(".pdf")) throw new HttpError(404, "That official OpenStax PDF isn't available.");
  return url.toString();
}

export function textBookSection(user, id, sectionId) {
  ensureTextLibrary();
  const row = db.get("SELECT id FROM library_textbooks WHERE id=? AND status='listed'", String(id));
  if (!row) throw new HttpError(404, "That book isn't on the shelves.");
  const section = db.get("SELECT id, ord, title, text FROM library_text_sections WHERE book_id=? AND id=?", String(id), String(sectionId));
  if (!section) throw new HttpError(404, "That section isn't in this book.");
  return { section };
}

/** Search the original imported text without AI; only matching passages are returned to keep requests small. */
export function searchTextBookSections(user, id, q = "") {
  ensureTextLibrary();
  const row = db.get("SELECT id FROM library_textbooks WHERE id=? AND status='listed'", String(id));
  if (!row) throw new HttpError(404, "That book isn't on the shelves.");
  const query = textStr(q, 100).toLowerCase();
  if (query.length < 2) return { sections: [], query };
  const like = `%${query}%`;
  const rows = db.all("SELECT id, ord, title, text FROM library_text_sections WHERE book_id=? AND (lower(title) LIKE ? OR lower(text) LIKE ?) ORDER BY ord LIMIT 40", String(id), like, like);
  return { query, sections: rows.map((s) => {
    const at = s.text.toLowerCase().indexOf(query);
    const start = Math.max(0, at - 105), end = Math.min(s.text.length, Math.max(at, 0) + query.length + 150);
    return { id: s.id, ord: s.ord, title: s.title, excerpt: `${start ? "…" : ""}${s.text.slice(start, end)}${end < s.text.length ? "…" : ""}` };
  }) };
}

export function textBookProgress(user, id, sectionId) {
  ensureTextLibrary();
  const section = db.get("SELECT id FROM library_text_sections WHERE book_id=? AND id=?", String(id), String(sectionId));
  if (!section || !db.get("SELECT 1 FROM library_textbooks WHERE id=? AND status='listed'", String(id))) throw new HttpError(404, "That section isn't available.");
  db.run("INSERT INTO library_text_progress (user_id, book_id, section_id, read_at) VALUES (?,?,?,?) ON CONFLICT(user_id, book_id, section_id) DO UPDATE SET read_at=excluded.read_at", user.id, String(id), String(sectionId), now());
  return { saved: true };
}

/** Search within Deen Academy book chapters; callers fetch the text only when a learner chooses a section. */
export function searchIslamicBookSections(user, entryId, q = "") {
  const e = db.get("SELECT * FROM catalogue WHERE id=? AND kind='islamic'", String(entryId));
  if (!e || (e.status !== "listed" && user.role !== "admin")) throw new HttpError(404, "That book isn't in the Library.");
  const query = textStr(q, 120).toLowerCase();
  const where = query ? "AND (lower(title) LIKE ? OR lower(source_text) LIKE ?)" : "";
  const args = query ? [e.pack_id, `%${query}%`, `%${query}%`] : [e.pack_id];
  return { sections: db.all(`SELECT id, ord, title, source_text FROM topics WHERE pack_id=? AND COALESCE(skipped,0)=0 ${where} ORDER BY ord LIMIT 60`, ...args)
    .map((s, i) => ({ id: s.id, n: i + 1, title: s.title, text: String(s.source_text || "").slice(0, 24000) })) };
}

function validateTextBook(input, packageId, index) {
  if (!input || typeof input !== "object") throw new HttpError(400, `Book ${index + 1} must be an object.`);
  const title = textStr(input.title, 220), author = textStr(input.author, 180), sourceUrl = textStr(input.sourceUrl, 500);
  const license = textStr(input.license, 120), attribution = textStr(input.attribution, 500);
  const externalOnly = input.externalOnly === true;
  if (!title || !author) throw new HttpError(400, `Book ${index + 1} needs a title and author.`);
  if (!/^https:\/\//i.test(sourceUrl)) throw new HttpError(400, `“${title}” needs an HTTPS source or rights page.`);
  if (!license || !attribution || typeof input.rightsConfirmed !== "boolean") throw new HttpError(400, `“${title}” needs a licence, attribution, and a boolean rightsConfirmed field.`);
  if (!Array.isArray(input.sections) || input.sections.length > 2500 || (!externalOnly && !input.sections.length)) throw new HttpError(400, `“${title}” needs 1–2,500 sections, unless it is an external-only book link.`);
  if (externalOnly) {
    const source = new URL(sourceUrl), pdf = textStr(input.externalPdfUrl, 500);
    if (source.hostname !== "openstax.org" || !(source.pathname.startsWith("/books/") || source.pathname.startsWith("/details/books/"))) throw new HttpError(400, `“${title}” must link to an official OpenStax book page.`);
    if (input.sections.some((s) => String(s?.text || "").trim())) throw new HttpError(400, `“${title}” is marked as an external-only link, so it cannot contain copied book text.`);
    if (pdf && (!/^https:\/\//i.test(pdf) || new URL(pdf).hostname !== "assets.openstax.org")) throw new HttpError(400, `“${title}” PDF must link to the official OpenStax asset host.`);
  }
  const sections = input.sections.map((s, i) => ({
    id: slug(s?.id || `${index + 1}-${i + 1}-${s?.title || "section"}`),
    title: textStr(s?.title || `Section ${i + 1}`, 220),
    text: typeof s?.text === "string" ? s.text.replace(/\u0000/g, "").trim() : "",
  })).filter((s) => s.text);
  if ((!externalOnly && !sections.length) || sections.some((s) => s.text.length > 100000)) throw new HttpError(400, `“${title}” contains an empty book or a section over 100,000 characters.`);
  const category = TEXT_CATEGORY_IDS.has(input.category) ? input.category : "education";
  const sourceKey = bookSourceKey(input);
  return {
    id: slug(`${packageId}-${input.id || title}`), sourceKey, packageId, title, author, category,
    subcategory: textStr(input.subcategory || input.subject || "General", 100) || "General",
    language: textStr(input.language || "English", 80) || "English", description: textStr(input.description, 700),
    sourceUrl, externalPdfUrl: externalOnly ? textStr(input.externalPdfUrl, 500) : "", externalOnly,
    sourceName: textStr(input.sourceName || new URL(sourceUrl).hostname, 120), license,
    attribution, rightsNote: textStr(input.rightsNote, 1500), reviewNotes: textStr(input.reviewNotes, 500), rightsConfirmed: false, sections,
  };
}

/** Imported works always land in review. Publication is an explicit admin action after rights and classification review. */
export function importTextBookPackage(input) {
  ensureTextLibrary();
  if (input?.format !== "simrah-library-book-package" || input.version !== 1 || !Array.isArray(input.books) || input.books.length > 200) throw new HttpError(400, "Choose a Simrah Library book package (version 1) with no more than 200 books.");
  const packageId = slug(input.packageId || `library-package-${Date.now()}`);
  const books = input.books.map((b, i) => validateTextBook(b, packageId, i));
  const totalChars = books.reduce((n, b) => n + b.sections.reduce((m, s) => m + s.text.length, 0), 0);
  if (totalChars > 32 * 1048576) throw new HttpError(413, "The book package is too large to import (32 MB of text maximum). Split it into smaller packages.");
  let imported = 0, duplicates = 0;
  db.tx(() => {
    for (const b of books) {
      if (db.get("SELECT id FROM library_textbooks WHERE source_key=? OR id=?", b.sourceKey, b.id)) { duplicates++; continue; }
      const at = now();
      db.run("INSERT INTO library_textbooks (id, source_key, package_id, title, author, category, subcategory, language, description, source_url, source_name, license, attribution, external_pdf_url, external_only, link_verified, rights_note, review_notes, rights_confirmed, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,'review',?,?)",
        b.id, b.sourceKey, b.packageId, b.title, b.author, b.category, b.subcategory, b.language, b.description, b.sourceUrl, b.sourceName, b.license, b.attribution, b.externalPdfUrl, b.externalOnly ? 1 : 0, 0, b.rightsNote, b.reviewNotes, at, at);
      b.sections.forEach((s, ord) => db.run("INSERT INTO library_text_sections (id, book_id, ord, title, text) VALUES (?,?,?,?,?)", `${b.id}-${ord + 1}-${s.id}`, b.id, ord, s.title, s.text));
      imported++;
    }
  });
  return { imported, duplicates, reviewRequired: imported, packageId };
}

/** Store the one original PDF for the branded reader; no OCR, text extraction, thumbnails, or AI are used. */
export function importTextBookPdf(input = {}, buffer) {
  ensureTextLibrary();
  if (!Buffer.isBuffer(buffer) || buffer.length < 8 || buffer.subarray(0, 5).toString("latin1") !== "%PDF-") throw new HttpError(415, "Choose a valid PDF book file.");
  if (buffer.length > 30 * 1048576) throw new HttpError(413, "PDF books must be 30 MB or smaller. Compress a large file before uploading.");
  const title = textStr(input.title, 220), author = textStr(input.author, 180);
  const sourceUrl = textStr(input.sourceUrl, 500), license = textStr(input.license, 120), attribution = textStr(input.attribution, 500);
  if (!title || !author) throw new HttpError(400, "A PDF book needs a title and author.");
  let source;
  try { source = new URL(sourceUrl); } catch { throw new HttpError(400, "Enter the HTTPS source or rights page for this PDF."); }
  if (source.protocol !== "https:") throw new HttpError(400, "The source or rights page must use HTTPS.");
  if (!license || !attribution) throw new HttpError(400, "Add the exact licence or permission and its attribution before uploading.");
  const category = TEXT_CATEGORY_IDS.has(input.category) ? input.category : "education";
  const packageId = `pdf-${randomUUID()}`;
  const record = {
    id: `pdf-${randomUUID()}`, sourceKey: sourceUrl.toLowerCase(), packageId,
    title, author, category, subcategory: textStr(input.subcategory || input.subject || "General", 100) || "General",
    language: textStr(input.language || "English", 80) || "English", description: textStr(input.description || "PDF edition", 700),
    sourceUrl, sourceName: textStr(input.sourceName || "Uploaded PDF", 120), license, attribution,
    rightsNote: textStr(input.rightsNote, 1500),
  };
  if (!record.rightsNote) throw new HttpError(400, "Add a short rights review note explaining why Simrah may host this PDF.");
  if (db.get("SELECT id FROM library_textbooks WHERE source_key=? OR id=?", record.sourceKey, record.id)) throw new HttpError(409, "A book with this source or rights page is already in the Library.");
  const pdfName = `${randomUUID()}.pdf`;
  const pdfDir = resolve(config.dataDir, "library-books");
  const pdfPath = resolve(pdfDir, pdfName);
  mkdirSync(pdfDir, { recursive: true, mode: 0o700 });
  writeFileSync(pdfPath, buffer, { flag: "wx", mode: 0o600 });
  try {
    const at = now();
    db.tx(() => {
      db.run("INSERT INTO library_textbooks (id, source_key, package_id, title, author, category, subcategory, language, description, source_url, source_name, license, attribution, external_pdf_url, external_only, link_verified, rights_note, review_notes, rights_confirmed, pdf_file, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,0,?,?,0,?,'review',?,?)",
        record.id, record.sourceKey, record.packageId, record.title, record.author, record.category, record.subcategory, record.language, record.description, record.sourceUrl, record.sourceName, record.license, record.attribution, "", record.rightsNote, "Uploaded PDF; rights confirmation remains pending review.", pdfName, at, at);
    });
  } catch (error) {
    rmSync(pdfPath, { force: true });
    if (String(error?.message || "").includes("UNIQUE")) throw new HttpError(409, "A book with this source or rights page is already in the Library.");
    throw error;
  }
  return { imported: 1, duplicates: 0, reviewRequired: 1, packageId: record.packageId, title: record.title, pdfBytes: buffer.length, sections: 0 };
}

export function adminTextBooks() {
  ensureTextLibrary();
  return { categories: TEXT_CATEGORIES.map(([id, title]) => ({ id, title })), books: db.all("SELECT * FROM library_textbooks ORDER BY created_at DESC, title").map((r) => ({ ...textBook(r), sectionCount: db.get("SELECT COUNT(*) AS n FROM library_text_sections WHERE book_id=?", r.id).n })) };
}

/** Bulk status edits never supply or change a rights confirmation. Publication requires each book's existing checks to pass. */
export function bulkReviewTextBooks(input = {}) {
  ensureTextLibrary();
  if (!input || typeof input !== "object" || Array.isArray(input)) input = {};
  const action = String(input.action || "");
  if (!["mark-review", "approve", "set-status"].includes(action)) throw new HttpError(400, "Choose mark-review, approve, or set-status.");
  const targetStatus = action === "approve" ? "listed" : action === "mark-review" ? "review" : String(input.status || "");
  if (action === "set-status" && !["review", "listed", "hidden"].includes(targetStatus)) throw new HttpError(400, "Choose Needs review, On the shelves, or Hidden.");
  const attestReviewed = input.attestReviewed === true && targetStatus === "listed";
  const allReview = action === "approve" && input.allReview === true;
  if (!allReview && !Array.isArray(input.ids)) throw new HttpError(400, "Select one or more books first.");
  const ids = allReview ? db.all("SELECT id FROM library_textbooks WHERE status='review' ORDER BY created_at, title").map((r) => r.id)
    : [...new Set(input.ids.map((id) => textStr(id, 120)).filter(Boolean))];
  if (ids.length > 500 && !allReview) throw new HttpError(400, "Select no more than 500 books at a time.");
  if (!ids.length) return { action, total: 0, updated: 0, approved: 0, skipped: [] };

  const skipped = [];
  const eligible = [];
  for (const id of ids) {
    const row = db.get("SELECT * FROM library_textbooks WHERE id=?", id);
    if (!row) { skipped.push({ id, title: "Unknown book", reason: "This book is no longer in the register." }); continue; }
    if (targetStatus !== "listed") { eligible.push(row); continue; }
    if (action === "approve" && row.status !== "review") { skipped.push({ id, title: row.title, reason: "This book is not in the review queue." }); continue; }
    let sourceIsHttps = false;
    let officialExternalSource = false;
    try {
      const u = new URL(row.source_url);
      sourceIsHttps = u.protocol === "https:";
      officialExternalSource = sourceIsHttps && u.hostname === "openstax.org" && (u.pathname.startsWith("/books/") || u.pathname.startsWith("/details/books/"));
    } catch { /* reported below as a missing or invalid source */ }
    const missing = [];
    if (!row.title || !row.author) missing.push("title or author");
    if (!TEXT_CATEGORY_IDS.has(row.category)) missing.push("valid Library category");
    if (!sourceIsHttps) missing.push("HTTPS source");
    if (row.external_only) {
      if (!officialExternalSource) missing.push("official OpenStax book page");
      if (!row.link_verified && !attestReviewed) missing.push("verified reader link");
      if (!row.attribution) missing.push("attribution");
      if (!row.rights_note) missing.push("rights review note");
      if (row.external_pdf_url) {
        try {
          const pdf = new URL(row.external_pdf_url);
          if (pdf.protocol !== "https:" || pdf.hostname !== "assets.openstax.org") missing.push("official OpenStax PDF reader link");
        } catch { missing.push("official OpenStax PDF reader link"); }
      }
    } else {
      if (!row.rights_confirmed && !attestReviewed) missing.push("rights confirmation");
      if (!row.license) missing.push("licence");
      if (!row.attribution) missing.push("attribution");
      if (!row.rights_note) missing.push("rights review note");
    }
    if (missing.length) { skipped.push({ id, title: row.title, reason: `Complete: ${missing.join(", ")}.` }); continue; }
    eligible.push(row);
  }

  const attested = attestReviewed ? eligible.filter((row) => row.external_only ? !row.link_verified : !row.rights_confirmed).length : 0;
  if (eligible.length) db.tx(() => {
    const at = now();
    for (const row of eligible) db.run("UPDATE library_textbooks SET status=?, rights_confirmed=CASE WHEN external_only=0 AND ?=1 THEN 1 ELSE rights_confirmed END, link_verified=CASE WHEN external_only=1 AND ?=1 THEN 1 ELSE link_verified END, updated_at=? WHERE id=?", targetStatus, attestReviewed ? 1 : 0, attestReviewed ? 1 : 0, at, row.id);
  });
  const approvedBooks = targetStatus === "listed" ? eligible.map((row) => ({
    id: row.id, title: row.title,
    readerUrl: row.external_only ? (row.external_pdf_url || row.source_url) : `/library/books/${encodeURIComponent(row.id)}`,
    readerLabel: row.external_only ? (row.external_pdf_url ? "Official OpenStax PDF" : "OpenStax online reader") : "Open Simrah reader",
    attribution: row.attribution,
  })) : [];
  return { action, status: targetStatus, total: ids.length, updated: eligible.length, approved: approvedBooks.length, attested, approvedBooks, skipped };
}

export function updateTextBook(id, input = {}) {
  ensureTextLibrary();
  const row = db.get("SELECT * FROM library_textbooks WHERE id=?", String(id));
  if (!row) throw new HttpError(404, "That book isn't in the register.");
  const category = input.category === undefined ? row.category : String(input.category);
  if (!TEXT_CATEGORY_IDS.has(category)) throw new HttpError(400, "Choose a valid Library category.");
  const status = input.status === undefined ? row.status : String(input.status);
  if (!["review", "listed", "hidden"].includes(status)) throw new HttpError(400, "Choose Review, On the shelves or Hidden.");
  const title = input.title === undefined ? row.title : textStr(input.title, 220);
  const author = input.author === undefined ? row.author : textStr(input.author, 180);
  const language = input.language === undefined ? row.language : (textStr(input.language, 80) || "English");
  const description = input.description === undefined ? row.description : textStr(input.description, 700);
  const sourceUrl = input.sourceUrl === undefined ? row.source_url : textStr(input.sourceUrl, 500);
  const externalPdfUrl = input.externalPdfUrl === undefined ? (row.external_pdf_url || "") : textStr(input.externalPdfUrl, 500);
  const sourceKey = sourceUrl.toLowerCase() || `package:${slug(row.id)}`;
  const sourceName = input.sourceName === undefined ? row.source_name : textStr(input.sourceName, 120);
  const license = input.license === undefined ? row.license : textStr(input.license, 120);
  const attribution = input.attribution === undefined ? row.attribution : textStr(input.attribution, 500);
  const rightsNote = input.rightsNote === undefined ? row.rights_note : textStr(input.rightsNote, 1500);
  const rightsConfirmed = input.rightsConfirmed === undefined ? !!row.rights_confirmed : input.rightsConfirmed === true;
  const linkVerified = input.linkVerified === undefined ? !!row.link_verified : input.linkVerified === true;
  if (!title || !author) throw new HttpError(400, "A book needs a title and author.");
  if (!/^https:\/\//i.test(sourceUrl)) throw new HttpError(400, "The source or rights page must use HTTPS.");
  let source;
  try { source = new URL(sourceUrl); } catch { throw new HttpError(400, "Enter a complete HTTPS reader or source URL."); }
  if (row.external_only && (source.hostname !== "openstax.org" || !(source.pathname.startsWith("/books/") || source.pathname.startsWith("/details/books/")))) throw new HttpError(400, "An OpenStax link record must continue to point to an official OpenStax book page.");
  if (externalPdfUrl) {
    let pdf;
    try { pdf = new URL(externalPdfUrl); } catch { throw new HttpError(400, "Enter a complete HTTPS PDF reader URL."); }
    if (!row.external_only || pdf.protocol !== "https:" || pdf.hostname !== "assets.openstax.org") throw new HttpError(400, "The optional PDF reader URL must use the official OpenStax asset host.");
  }
  if (status === "listed" && row.external_only && (!linkVerified || !attribution || !rightsNote)) throw new HttpError(400, "Verify the official OpenStax reader link and attribution before listing this external-only record.");
  if (status === "listed" && !row.external_only && (!rightsConfirmed || !license || !attribution || !rightsNote)) throw new HttpError(400, "Before publishing, confirm that this exact edition may be redistributed in the learner regions, then add the licence, attribution and rights-review note.");
  if (db.get("SELECT 1 FROM library_textbooks WHERE source_key=? AND id<>?", sourceKey, row.id)) throw new HttpError(409, "Another book already uses that source link. Check for a duplicate before saving.");
  const subcategory = input.subcategory === undefined ? row.subcategory : textStr(input.subcategory, 100);
  const reviewNotes = input.reviewNotes === undefined ? row.review_notes : textStr(input.reviewNotes, 500);
  db.run("UPDATE library_textbooks SET title=?, author=?, category=?, subcategory=?, language=?, description=?, source_url=?, source_key=?, source_name=?, license=?, attribution=?, external_pdf_url=?, link_verified=?, rights_note=?, review_notes=?, rights_confirmed=?, status=?, updated_at=? WHERE id=?",
    title, author, category, subcategory || "General", language, description, sourceUrl, sourceKey, sourceName, license, attribution, externalPdfUrl, linkVerified ? 1 : 0, rightsNote, reviewNotes, rightsConfirmed ? 1 : 0, status, now(), row.id);
  return textBook(db.get("SELECT * FROM library_textbooks WHERE id=?", row.id));
}

/* ---------- the register ---------- */
export function adminLibrary() {
  const reg = register();
  const books = islamicPacks().map((p) => record(p, reg.get(p.id), entryOf(p.id), { admin: true }));
  // Likely duplicates: the same title, or nearly (the same words), by any author.
  const dup = new Map();
  books.forEach((a, i) => books.slice(i + 1).forEach((b) => {
    const A = words(a.title), B = words(b.title);
    const both = [...A].filter((w) => B.has(w)).length, union = new Set([...A, ...B]).size;
    if (flat(a.title) === flat(b.title) || (union > 1 && both / union >= 0.75)) { dup.set(a.packId, [...(dup.get(a.packId) || []), b.accession]); dup.set(b.packId, [...(dup.get(b.packId) || []), a.accession]); }
  }));
  for (const b of books) { b.missing = missing(b); b.duplicateOf = dup.get(b.packId) || []; }
  const job = getSetting("libraryFill", null);
  return {
    ai: aiEnabled(), languages: LANGUAGES, classes: FACULTIES.map((f) => ({ id: f.id, title: f.title, code: CLASSES[f.id].join(" ") })),
    books: books.sort((a, b) => a.accession.localeCompare(b.accession)),
    counts: {
      all: books.length, listed: books.filter((b) => b.status === "listed").length, withdrawn: books.filter((b) => b.status === "withdrawn").length,
      waiting: books.filter((b) => !["listed", "withdrawn"].includes(b.status)).length, incomplete: books.filter((b) => b.missing.length).length,
      duplicates: books.filter((b) => b.duplicateOf.length).length, chapters: books.reduce((n, b) => n + b.chapters, 0), readers: books.reduce((n, b) => n + b.readers, 0),
    },
    fill: fillJob.running ? { ...fillJob } : job,
  };
}

/** Saves a record: the book's details (title, author, topic, description, licence, source) and the register's. */
export function saveRecord(packId, input = {}) {
  const reg = register();
  const p = db.get(`SELECT p.* FROM packs p WHERE p.id=? AND ${MASTER}`, packId);
  if (!p) throw new HttpError(404, "That book isn't in the register.");
  const bookKeys = ["title", "author", "topic", "blurb", "licence", "url", "teens"];
  if (bookKeys.some((k) => input[k] !== undefined)) editBook(p, Object.fromEntries(bookKeys.filter((k) => input[k] !== undefined).map((k) => [k, input[k]])));
  const r = reg.get(p.id);
  const vals = Object.fromEntries(FIELDS.map((k) => [k, input[k] !== undefined ? str(input[k], k === "notes" ? 1000 : 160) : r[k]]));
  if (vals.language && !LANGUAGES.includes(vals.language)) throw new HttpError(400, `Choose the language: ${LANGUAGES.join(", ")}.`);
  const callNo = input.callNo !== undefined ? str(input.callNo, 40) : r.call_no;
  db.run(`UPDATE library_register SET call_no=?, ${FIELDS.map((k) => `${k}=?`).join(", ")}, updated_at=? WHERE pack_id=?`, callNo, ...FIELDS.map((k) => vals[k]), now(), p.id);
  return record(db.get("SELECT * FROM packs WHERE id=?", p.id), register().get(p.id), entryOf(p.id), { admin: true });
}

/** Withdraws a book from the Library (copies learners already have stay with them), or returns it to the shelves. */
export function setShelved(packId, on) {
  const e = entryOf(packId);
  if (!e) throw new HttpError(409, "This book isn't in the Library yet: it is listed when it finishes building.");
  db.run("UPDATE catalogue SET status=?, updated_at=?, listed_at=COALESCE(listed_at, ?) WHERE id=?", on ? "listed" : "hidden", now(), now(), e.id);
  return adminLibrary();
}

const csvCell = (v) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function registerCsv() {
  const d = adminLibrary();
  const cols = [["accession", "Accession no."], ["callNo", "Call no."], ["title", "Title"], ["author", "Author"], ["subjectTitle", "Subject"], ["topic", "Topic"], ["language", "Language"], ["translator", "Translator"],
    ["edition", "Edition"], ["publisher", "Publisher"], ["year", "Year"], ["pages", "Pages"], ["isbn", "ISBN"], ["chapters", "Chapters"], ["readers", "Readers"], ["status", "Status"], ["licence", "Licence"], ["source", "Source"],
    ["addedAt", "Received"], ["listedAt", "Listed"], ["missing", "Missing"], ["notes", "Notes"]];
  return [cols.map((c) => c[1]).join(","), ...d.books.map((b) => cols.map(([k]) => csvCell(Array.isArray(b[k]) ? b[k].join("; ") : b[k])).join(","))].join("\r\n") + "\r\n";
}

/* ---------- Simrah fills in blank details from the book itself ---------- */
let fillJob = { running: false, done: 0, total: 0, filled: 0, error: null, at: null };
const SYSTEM = `You are Simrah, the librarian of an Islamic library for Muslims in Nigeria. From a book's title and its opening pages, give the details a library catalogue needs. Only give what you are confident of; leave a field empty if unsure. Never invent an ISBN or a publisher. Return ONLY JSON.`;
const SCHEMA = `{"author": "the author's name as commonly written in English, with dates if well known, e.g. Imam Malik ibn Anas (d. 179 AH)", "language": "${LANGUAGES.join(" | ")}", "translator": "", "blurb": "two sentences describing the book for a reader", "edition": "", "year": ""}`;
export function startFill(admin) {
  if (fillJob.running) throw new HttpError(409, "Simrah is already filling in the register.");
  if (!aiEnabled()) throw new HttpError(400, "The AI is switched off, so Simrah can't read the books just now.");
  const reg = register();
  const todo = islamicPacks().filter((p) => { const i = bookInfo(p), r = reg.get(p.id); return !i.author || !i.blurb || !r.language; });
  fillJob = { running: true, done: 0, total: todo.length, filled: 0, error: null, at: now() };
  (async () => {
    for (const p of todo) {
      try {
        const text = db.all("SELECT source_text FROM topics WHERE pack_id=? AND COALESCE(skipped,0)=0 ORDER BY ord LIMIT 2", p.id).map((t) => t.source_text || "").join("\n\n").slice(0, 3500);
        const { data } = await completeJsonFull({ system: SYSTEM, purpose: "admin", userId: admin.id, maxTokens: 500,
          messages: [{ role: "user", parts: [{ text: `Title: ${p.title}\nOpening pages:\n${text || "(none)"}\n\nReturn ONLY a JSON object with exactly these keys:\n${SCHEMA}` }] }] });
        const i = bookInfo(p), r = register().get(p.id);
        const patch = {};
        if (!i.author && str(data?.author, 120)) patch.author = str(data.author, 120);
        if (!i.blurb && str(data?.blurb, 400)) patch.blurb = str(data.blurb, 400);
        if (!r.language && LANGUAGES.includes(data?.language)) patch.language = data.language;
        for (const k of ["translator", "edition", "year"]) if (!r[k] && str(data?.[k], 80)) patch[k] = str(data[k], 80);
        if (Object.keys(patch).length) {
          saveRecord(p.id, patch);
          db.run("UPDATE library_register SET filled_by=? WHERE pack_id=?", `Simrah: ${Object.keys(patch).join(", ")}`, p.id);
          fillJob.filled++;
        }
      } catch (e) { fillJob.error = e.message; }
      fillJob.done++;
    }
    fillJob.running = false;
    putSetting("libraryFill", { ...fillJob, running: false });
  })().catch((e) => { fillJob.running = false; fillJob.error = e.message; });
  return { ...fillJob };
}
export const fillState = () => ({ ...fillJob });

/* ---------- v1.52 the whole Library: every course on the shelves, with the same book keeping ---------- */
// Courses are classed by subject (numbers after the Dewey decimal classes most libraries use), school subjects by
// subject and class. Accession numbers: LB-YYYY-NNNNN for courses (the Islamic books keep their IB numbers).
export const COURSE_CLASSES = {
  accounting: ["657", "ACC"], business: ["658", "BUS"], economics: ["330", "ECO"], law: ["340", "LAW"], computing: ["005", "CMP"], maths: ["510", "MTH"],
  science: ["500", "SCI"], engineering: ["620", "ENG"], health: ["610", "MED"], education: ["370", "EDU"], social: ["300", "SOC"], humanities: ["900", "HUM"],
  languages: ["400", "LAN"], other: ["000", "GEN"],
};
const TONES = { accounting: "blue", business: "teal", economics: "gold", law: "rose", computing: "violet", maths: "blue", science: "emerald", engineering: "teal", health: "rose", education: "gold", social: "violet", humanities: "gold", languages: "emerald", other: "teal" };
const SCHOOL_TONES = { core: "blue", science: "emerald", commercial: "gold", art: "rose", language: "violet", religion: "teal", technical: "teal", trade: "gold" };
function ensureItems() {
  ensure();
  db.exec(`CREATE TABLE IF NOT EXISTS library_items (entry_id TEXT PRIMARY KEY, accession TEXT NOT NULL UNIQUE, call_no TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', folder TEXT NOT NULL DEFAULT '', subfolder TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`);
  const cols = new Set(db.all("PRAGMA table_info(library_items)").map((c) => c.name));
  if (!cols.has("folder")) db.exec("ALTER TABLE library_items ADD COLUMN folder TEXT NOT NULL DEFAULT ''");
  if (!cols.has("subfolder")) db.exec("ALTER TABLE library_items ADD COLUMN subfolder TEXT NOT NULL DEFAULT ''");
}
/** Gives every course in the Library its accession number, in the order they came in. */
function registerCourses() {
  ensureItems();
  const missingRows = db.all("SELECT c.id, c.created_at FROM catalogue c LEFT JOIN library_items i ON i.entry_id=c.id WHERE i.entry_id IS NULL AND COALESCE(c.kind,'')<>'islamic' ORDER BY c.created_at, c.id");
  for (const e of missingRows) {
    const seq = (Number(getSetting("libraryCourseSeq", 0)) || 0) + 1;
    putSetting("libraryCourseSeq", seq);
    db.run("INSERT OR IGNORE INTO library_items (entry_id, accession, created_at, updated_at) VALUES (?,?,?,?)", e.id, `LB-${String(e.created_at || now()).slice(0, 4)}-${String(seq).padStart(5, "0")}`, now(), now());
  }
  return new Map(db.all("SELECT * FROM library_items").map((r) => [r.entry_id, r]));
}
const schoolOf = (e) => { if (!e.school_key) return null; const [subject, track, cls] = e.school_key.split("|"); return { subject, track, cls }; };
export function courseCallNo(e) {
  const sc = schoolOf(e);
  if (sc) return `SCH ${sc.subject.replace(/[^a-z]/gi, "").slice(0, 3).toUpperCase()} ${(sc.track === "class" ? sc.cls || "" : sc.track).replace(/\s+/g, "").toUpperCase()}`.trim();
  const [n, code] = COURSE_CLASSES[e.category] || COURSE_CLASSES.other;
  return `${n} ${code} ${cutter(e.institution || "", e.title)}${e.audience === "professional" ? " P" : ""}`;
}
/** The shelf mark of a Library entry (course or Islamic book): accession, call number and the cover's colour. */
export function shelfMarks(entries) {
  const items = registerCourses();
  const books = entries.some((e) => e.kind === "islamic") ? register() : null;
  return new Map(entries.map((e) => {
    if (e.kind === "islamic") {
      const r = books.get(e.pack_id);
      const p = r && db.get("SELECT * FROM packs WHERE id=?", e.pack_id);
      const info = p ? bookInfo(p) : {};
      const place = bookPlace(e.id, e.title, info.topic);
      return [e.id, { accession: r?.accession || "", callNo: r?.call_no || autoCallNo(place.faculty, info.author, e.title), tone: facultyById(place.faculty)?.tone || "emerald" }];
    }
    const r = items.get(e.id);
    const sc = schoolOf(e);
    const suggested = suggestCourseFolders({ ...e, section: sectionOfEntry(e), schoolSubject: e.school_key ? schoolInfo(e.school_key)?.subjectName : "" });
    return [e.id, { accession: r?.accession || "", callNo: r?.call_no || courseCallNo(e), tone: sc ? SCHOOL_TONES[schoolInfo(e.school_key)?.group] || "blue" : TONES[e.category] || "teal",
      folder: r?.folder || suggested.folder, subfolder: r?.subfolder || suggested.subfolder }];
  }));
}

const catName = (id) => CATEGORIES.find((c) => c[0] === id)?.[1] || "General";
const SECTION_NAMES = { school: "Secondary school", higher: "University & college", professional: "Professional" };
const sectionOfEntry = (e) => (e.school_key ? "school" : e.audience === "professional" ? "professional" : "higher");
/** The register of courses: every entry from its first offer, what its record is missing, and likely duplicates. */
export function adminCourseRegister() {
  const items = registerCourses();
  const rows = db.all("SELECT c.*, u.name AS owner_name, u.email AS owner_email FROM catalogue c LEFT JOIN users u ON u.id=c.owner_id WHERE COALESCE(c.kind,'')<>'islamic' ORDER BY c.created_at, c.id");
  const courses = rows.map((e) => {
    const r = items.get(e.id) || {};
    const section = sectionOfEntry(e);
    const suggested = suggestCourseFolders({ ...e, section, schoolSubject: e.school_key ? schoolInfo(e.school_key)?.subjectName : "" });
    const folder = r.folder || suggested.folder, subfolder = r.subfolder || suggested.subfolder;
    const missing = [];
    if (!e.blurb) missing.push("description");
    if (section !== "school" && !e.institution) missing.push("school or exam body");
    if (section !== "school" && !e.level) missing.push("course code or level");
    if (section !== "school" && e.category === "other") missing.push("subject");
    if (!e.lessons) missing.push("lessons");
    return {
      id: e.id, accession: r.accession || "", callNo: r.call_no || courseCallNo(e), callAuto: !r.call_no, notes: r.notes || "",
      folder, subfolder, folderAuto: !r.folder && !r.subfolder, suggestedFolder: suggested.folder, suggestedSubfolder: suggested.subfolder, examBody: suggested.examBody, stage: suggested.stage,
      title: e.title, section, sectionName: SECTION_NAMES[section], category: section === "school" ? schoolInfo(e.school_key)?.subjectName || "School subject" : catName(e.category), institution: e.institution || "", level: e.level || "", audience: e.audience,
      status: e.status === "listed" ? "listed" : e.status === "hidden" ? "withdrawn" : e.status, lessons: e.lessons, questions: e.questions, past: e.past, readers: e.adds,
      owner: e.owner_id === "system" ? "Built by the school" : e.credit || e.owner_name || "", addedAt: e.created_at, listedAt: e.listed_at, missing,
    };
  });
  // Possible duplicates: listed courses with the same title for the same school (or none).
  const key = (c) => `${flat(c.title)}|${flat(c.institution)}|${flat(c.level)}`;
  const groups = new Map();
  for (const c of courses.filter((x) => x.status === "listed")) groups.set(key(c), [...(groups.get(key(c)) || []), c]);
  for (const c of courses) c.duplicateOf = (groups.get(key(c)) || []).filter((x) => x !== c && c.status === "listed").map((x) => x.accession);
  const by = (s) => courses.filter((c) => c.status === s).length;
  return {
    courses,
    counts: {
      all: courses.length, listed: by("listed"), withdrawn: by("withdrawn"), pending: by("pending"), declined: by("declined"),
      incomplete: courses.filter((c) => c.status === "listed" && c.missing.length).length, duplicates: courses.filter((c) => c.duplicateOf.length).length,
      lessons: courses.filter((c) => c.status === "listed").reduce((n, c) => n + c.lessons, 0), readers: courses.reduce((n, c) => n + c.readers, 0),
      bySection: Object.fromEntries(Object.keys(SECTION_NAMES).map((s) => [s, courses.filter((c) => c.section === s && c.status === "listed").length])),
    },
    classes: Object.entries(COURSE_CLASSES).map(([id, [n, code]]) => ({ id, code: `${n} ${code}`, name: catName(id) })),
  };
}

export function saveCourseRecord(entryId, input = {}) {
  registerCourses();
  const e = db.get("SELECT * FROM catalogue WHERE id=? AND COALESCE(kind,'')<>'islamic'", String(entryId));
  if (!e) throw new HttpError(404, "That course isn't in the Library.");
  const r = db.get("SELECT * FROM library_items WHERE entry_id=?", e.id);
  db.run("UPDATE library_items SET call_no=?, notes=?, folder=?, subfolder=?, updated_at=? WHERE entry_id=?",
    input.callNo !== undefined ? str(input.callNo, 40) : r.call_no,
    input.notes !== undefined ? str(input.notes, 1000) : r.notes,
    input.folder !== undefined ? str(input.folder, 100) : r.folder,
    input.subfolder !== undefined ? str(input.subfolder, 140) : r.subfolder, now(), e.id);
  return adminCourseRegister().courses.find((c) => c.id === e.id);
}

/** Withdraws a course from the shelves (learners keep their copies), or returns it. */
export function setCourseShelved(entryId, on) {
  const e = db.get("SELECT * FROM catalogue WHERE id=? AND COALESCE(kind,'')<>'islamic'", String(entryId));
  if (!e) throw new HttpError(404, "That course isn't in the Library.");
  if (!["listed", "hidden"].includes(e.status)) throw new HttpError(409, "Only a course on the shelves can be withdrawn, and only a withdrawn one returned.");
  db.run("UPDATE catalogue SET status=?, updated_at=?, listed_at=COALESCE(listed_at, ?) WHERE id=?", on ? "listed" : "hidden", now(), now(), e.id);
  return adminCourseRegister();
}

export function courseRegisterCsv() {
  const d = adminCourseRegister();
  const cols = [["accession", "Accession no."], ["callNo", "Call no."], ["folder", "Folder"], ["subfolder", "Subfolder"], ["title", "Title"], ["sectionName", "Wing"], ["category", "Subject"], ["institution", "School or exam body"], ["level", "Course code or level"],
    ["lessons", "Lessons"], ["questions", "Questions"], ["past", "Past questions"], ["readers", "Readers"], ["status", "Status"], ["owner", "Shared by"], ["addedAt", "Received"], ["listedAt", "Listed"], ["missing", "Missing"], ["notes", "Notes"]];
  return [cols.map((c) => c[1]).join(","), ...d.courses.map((b) => cols.map(([k]) => csvCell(Array.isArray(b[k]) ? b[k].join("; ") : b[k])).join(","))].join("\r\n") + "\r\n";
}
