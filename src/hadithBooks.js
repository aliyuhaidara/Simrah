// v1.46 The two Sahihs, complete: Sahih al-Bukhari (7,580 hadith) and Sahih Muslim (7,360), Arabic and English, kept on
// the server so learners can read and search them, the daily hadith comes from them, and Simrah's citations of them
// can be checked. No AI is used for any of it.
//   Source: the public-domain hadith-api by Fawaz Ahmed (github.com/fawazahmed0/hadith-api), the same numbering as
//   sunnah.com: al-Bukhari by the Fath al-Bari number, Muslim by Muhammad Fu'ad 'Abd al-Baqi's number (8a, 8b ...).
//   The administrator loads them once (Administration → My Deen): the server downloads them itself, or the admin
//   uploads simrah-hadith-books.json.gz. Nothing big travels in the app update.
import { gunzipSync } from "node:zlib";
import { db, json, now, parse } from "./db.js";
import { getSetting, putSetting } from "./settings.js";
import { HttpError } from "./http.js";

// v2.22 the library grows from the two Sahihs to the major collections, in the same table, numbering, chapter
// navigation, search, reading progress and sharing. `src` says where each is downloaded from:
//   fawaz  github.com/fawazahmed0/hadith-api (public domain), the same source as the two Sahihs
//   baset  github.com/AhmedBaset/hadith-json (sunnah.com text), for Riyad as-Salihin and the other books it carries
// Each book is stored once on the server and read 20 hadith at a time, so phones never load a whole book.
export const COLLECTIONS = {
  bukhari: { id: "bukhari", group: "sahih", src: "fawaz", name: "Sahih al-Bukhari", ar: "صحيح البخاري", author: "Imam Muhammad ibn Isma'il al-Bukhari (d. 256 AH)" },
  muslim: { id: "muslim", group: "sahih", src: "fawaz", name: "Sahih Muslim", ar: "صحيح مسلم", author: "Imam Muslim ibn al-Hajjaj (d. 261 AH)" },
  abudawud: { id: "abudawud", group: "sunan", src: "fawaz", name: "Sunan Abi Dawud", ar: "سنن أبي داود", author: "Imam Abu Dawud Sulayman ibn al-Ash'ath (d. 275 AH)" },
  tirmidhi: { id: "tirmidhi", group: "sunan", src: "fawaz", name: "Jami` at-Tirmidhi", ar: "جامع الترمذي", author: "Imam Abu 'Isa Muhammad at-Tirmidhi (d. 279 AH)" },
  nasai: { id: "nasai", group: "sunan", src: "fawaz", name: "Sunan an-Nasa'i", ar: "سنن النسائي", author: "Imam Ahmad ibn Shu'ayb an-Nasa'i (d. 303 AH)" },
  ibnmajah: { id: "ibnmajah", group: "sunan", src: "fawaz", name: "Sunan Ibn Majah", ar: "سنن ابن ماجه", author: "Imam Muhammad ibn Yazid Ibn Majah (d. 273 AH)" },
  malik: { id: "malik", group: "sunan", src: "fawaz", name: "Muwatta Malik", ar: "موطأ مالك", author: "Imam Malik ibn Anas (d. 179 AH)" },
  riyad: { id: "riyad", group: "selected", src: "baset", file: "other_books/riyad_assalihin", name: "Riyad as-Salihin", ar: "رياض الصالحين", author: "Imam Yahya ibn Sharaf an-Nawawi (d. 676 AH)" },
  nawawi: { id: "nawawi", group: "selected", src: "fawaz", name: "40 Hadith an-Nawawi", ar: "الأربعون النووية", author: "Imam Yahya ibn Sharaf an-Nawawi (d. 676 AH)" },
  qudsi: { id: "qudsi", group: "selected", src: "fawaz", name: "40 Hadith Qudsi", ar: "الأحاديث القدسية", author: "Collected sacred hadith" },
  bulugh: { id: "bulugh", group: "selected", src: "baset", file: "other_books/bulugh_almaram", name: "Bulugh al-Maram", ar: "بلوغ المرام", author: "Imam Ibn Hajar al-'Asqalani (d. 852 AH)" },
  adab: { id: "adab", group: "selected", src: "baset", file: "other_books/aladab_almufrad", name: "Al-Adab al-Mufrad", ar: "الأدب المفرد", author: "Imam Muhammad ibn Isma'il al-Bukhari (d. 256 AH)" },
  shamail: { id: "shamail", group: "selected", src: "baset", file: "other_books/shamail_muhammadiyah", name: "Shama'il Muhammadiyah", ar: "الشمائل المحمدية", author: "Imam Abu 'Isa at-Tirmidhi (d. 279 AH)" },
  dehlawi: { id: "dehlawi", group: "selected", src: "fawaz", name: "40 Hadith of Shah Waliullah", ar: "الأربعون للدهلوي", author: "Shah Waliullah ad-Dehlawi (d. 1176 AH)" },
};
export const COLLECTION_GROUPS = [["sahih", "The two Sahihs"], ["sunan", "The Sunan and the Muwatta"], ["selected", "Selected collections"]];
const SOURCES = [
  "https://raw.githubusercontent.com/fawazahmed0/hadith-api/1/editions/",
  "https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/",
];
const BASET_SOURCES = [
  "https://cdn.jsdelivr.net/gh/AhmedBaset/hadith-json@main/db/by_book/",
  "https://raw.githubusercontent.com/AhmedBaset/hadith-json/main/db/by_book/",
];
const colOf = (c) => { const x = COLLECTIONS[String(c || "").toLowerCase()]; if (!x) throw new HttpError(404, "That book isn't in the library."); return x; };

let ready = false;
function ensure() {
  if (ready) return;
  db.exec(`CREATE TABLE IF NOT EXISTS hadith_books (
      col TEXT NOT NULL, seq REAL NOT NULL, base INTEGER, ref TEXT NOT NULL, chapter INTEGER NOT NULL,
      ar TEXT NOT NULL DEFAULT '', ar_plain TEXT NOT NULL DEFAULT '', en TEXT NOT NULL DEFAULT '', daily INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (col, seq));
    CREATE INDEX IF NOT EXISTS hadith_books_chapter ON hadith_books (col, chapter, seq);
    CREATE INDEX IF NOT EXISTS hadith_books_base ON hadith_books (col, base);
    CREATE INDEX IF NOT EXISTS hadith_books_daily ON hadith_books (col, daily, seq);
    CREATE TABLE IF NOT EXISTS hadith_chapters (col TEXT NOT NULL, n INTEGER NOT NULL, title TEXT NOT NULL, count INTEGER NOT NULL, first_ref TEXT, last_ref TEXT, PRIMARY KEY (col, n));`);
  ready = true;
}

/* ---------- loading the books ---------- */

const plainArabic = (s) => String(s || "").replace(/[ً-ْٰـۖ-ۭ]/g, "").replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");
// Repeated chains ("the same as above", "with the same chain") are kept in the book but never made the hadith of the day.
const NOT_DAILY = /same (chain|hadith|as above)|as above|similar (hadith|tradition|narration)|this hadith has been (narrated|transmitted|reported)|slight (variation|change)|rest of the hadith|through another chain|with a different chain|on the authority of the same|\(as in the previous|^\s*(narrated|reported)[^:]{0,80}:\s*(the same|similar)/i;
// The hadith of the day comes from the books a learner benefits from every day: belief, knowledge, worship, character,
// family, manners, remembrance, softening the heart. Rulings on booty, punishments, slaves and the like stay in the
// library to read, but aren't sent out as a daily reminder.
const DAILY_BOOKS = {
  bukhari: new Set([1, 2, 3, 4, 8, 9, 10, 11, 19, 23, 24, 30, 31, 32, 33, 51, 53, 59, 60, 61, 66, 69, 70, 75, 78, 79, 80, 81, 82, 96, 97]),
  muslim: new Set([1, 2, 4, 5, 12, 13, 24, 38, 39, 40, 43, 45, 46, 47, 48, 49, 50, 52, 53, 55]),
};
// v2.22 the selected collections were written to be read every day, so all their chapters may give the daily hadith.
const DAILY_ALL = new Set(["riyad", "nawawi", "qudsi", "adab"]);
const dailyOk = (col, en, chapter) => (!!DAILY_BOOKS[col]?.has(chapter) || DAILY_ALL.has(col)) && en.length >= 80 && en.length <= 650 && !NOT_DAILY.test(en);

/** The citation number as scholars write it: al-Bukhari 402 (and 402 (2) for a second narration), Muslim 8a. */
function refFor(col, seq, arabicnumber, chapter, inBook, bases) {
  if (col === "muslim") {
    if (arabicnumber == null || arabicnumber === "") return { base: null, ref: `Introduction ${inBook}` };
    const [b, f] = String(arabicnumber).split(".");
    const base = +b, part = f ? parseInt(f, 10) : 0;
    const letter = part && bases.get(base) > 1 ? String.fromCharCode(96 + Math.min(part, 26)) : "";
    return { base, ref: `${base}${letter}` };
  }
  const base = Math.floor(seq), part = Math.round((seq - base) * 10);
  if (col !== "bukhari") return { base, ref: part > 0 ? `${base} (${part + 1})` : String(base) };
  return { base, ref: part > 1 ? `${base} (${part})` : String(base) };
}

/** rows: [seq, arabicnumber, chapter, numberInChapter, arabic, english]. Replaces one collection in one go. */
function storeCollection(col, chapters, rows) {
  ensure();
  const clean = rows.filter((r) => r && Number.isFinite(+r[0]) && (String(r[4] || "").trim() || String(r[5] || "").trim()));
  // Al-Bukhari has no introduction: the source leaves a few hundred hadith without their book, so each takes the book
  // of the hadith before it (the numbering runs straight through the books).
  if (col === "bukhari") { clean.sort((x, y) => +x[0] - +y[0]); let last = 1; for (const r of clean) { if (+r[2] > 0) last = +r[2]; else r[2] = last; } }
  if (clean.length < (["nawawi", "qudsi", "dehlawi"].includes(col) ? 30 : 50)) throw new HttpError(400, `${COLLECTIONS[col].name} looks incomplete (${clean.length} hadith). Nothing was changed.`);
  const bases = new Map();
  if (col === "muslim") for (const r of clean) if (r[1] != null && r[1] !== "") { const b = Math.floor(+String(r[1]).split(".")[0]); bases.set(b, (bases.get(b) || 0) + 1); }
  db.exec("BEGIN");
  try {
    db.run("DELETE FROM hadith_books WHERE col=?", col);
    db.run("DELETE FROM hadith_chapters WHERE col=?", col);
    const per = new Map();
    for (const r of clean) {
      const seq = +r[0], chapter = Math.max(0, parseInt(r[2], 10) || 0), ar = String(r[4] || "").trim().slice(0, 40000), en = String(r[5] || "").trim().slice(0, 40000);
      const { base, ref } = refFor(col, seq, r[1], chapter, r[3], bases);
      db.run("INSERT OR REPLACE INTO hadith_books (col, seq, base, ref, chapter, ar, ar_plain, en, daily) VALUES (?,?,?,?,?,?,?,?,?)",
        col, seq, base, ref, chapter, ar, plainArabic(ar), en, dailyOk(col, en, chapter) ? 1 : 0);
      const c = per.get(chapter) || { count: 0, first: ref, last: ref };
      c.count++; c.last = ref; per.set(chapter, c);
    }
    for (const [n, c] of per) db.run("INSERT INTO hadith_chapters (col, n, title, count, first_ref, last_ref) VALUES (?,?,?,?,?,?)",
      col, n, String(chapters?.[n] || chapters?.[String(n)] || (n === 0 ? "Introduction" : `Book ${n}`)).trim().slice(0, 160), c.count, c.first, c.last);
    db.exec("COMMIT");
  } catch (e) { db.exec("ROLLBACK"); throw e; }
  poolCache.delete(col);
  return clean.length;
}

/** The compact file (simrah-hadith-books.json.gz, or the same JSON unzipped). */
export function importBundle(buf) {
  let text;
  try { text = (buf[0] === 0x1f && buf[1] === 0x8b ? gunzipSync(buf) : buf).toString("utf8"); } catch { throw new HttpError(400, "That file isn't the hadith books file (simrah-hadith-books.json.gz)."); }
  const data = parse(text, null);
  if (!data || data.format !== "simrah-hadith-books" || !data.books) throw new HttpError(400, "That file isn't the hadith books file (simrah-hadith-books.json.gz).");
  const out = {};
  for (const col of Object.keys(COLLECTIONS)) if (data.books[col]) out[col] = storeCollection(col, data.books[col].chapters || {}, data.books[col].hadith || []);
  if (!Object.keys(out).length) throw new HttpError(400, "There are no books in that file.");
  putSetting("hadithBooks", { ...(getSetting("hadithBooks", {}) || {}), loadedAt: now(), from: "file" });
  return out;
}

async function fetchEdition(name) {
  let last;
  for (const base of SOURCES) {
    try {
      const r = await fetch(`${base}${name}.min.json`, { signal: AbortSignal.timeout(180000) });
      if (!r.ok) throw new Error(`${r.status} from ${new URL(base).host}`);
      return await r.json();
    } catch (e) { last = e; }
  }
  throw new Error(`Couldn't download ${name}: ${last?.message || "no connection"}`);
}

/** Builds rows for one collection from the source's English and Arabic editions (they share the numbering). */
export function rowsFromEditions(en, ar) {
  const arBy = new Map((ar?.hadiths || []).map((x) => [x.hadithnumber, x]));
  return (en?.hadiths || []).map((x) => {
    const a = arBy.get(x.hadithnumber) || {};
    return [x.hadithnumber, a.arabicnumber ?? x.arabicnumber ?? null, x.reference?.book ?? 0, x.reference?.hadith ?? 0, a.text || "", x.text || ""];
  });
}

/** v2.22 rows from an AhmedBaset/hadith-json book: { chapters: [{id, english}], hadiths: [{idInBook, chapterId, arabic, english: {narrator, text}}] }. */
export function rowsFromBaset(book) {
  const chapters = Object.fromEntries((book?.chapters || []).map((c) => [c.id, String(c.english || c.arabic || "").trim()]));
  const rows = (book?.hadiths || []).map((x) => {
    const en = [x.english?.narrator, x.english?.text].map((s) => String(s || "").trim()).filter(Boolean).join(" ");
    return [x.idInBook ?? x.id, null, x.chapterId ?? 0, x.idInBook ?? 0, x.arabic || "", en];
  });
  return { chapters, rows };
}
async function fetchBaset(file) {
  let last;
  for (const base of BASET_SOURCES) {
    try {
      const r = await fetch(`${base}${file}.json`, { signal: AbortSignal.timeout(180000) });
      if (!r.ok) throw new Error(`${r.status} from ${new URL(base).host}`);
      return await r.json();
    } catch (e) { last = e; }
  }
  throw new Error(`Couldn't download ${file}: ${last?.message || "no connection"}`);
}

/**
 * Loading from the web runs in the background (the two Sahihs are about 26 MB; all fourteen books about 70 MB); the
 * admin page follows its status. v2.22 `cols` chooses which books (default: the ones not loaded yet), and a book that
 * fails no longer stops the others: each failure is listed and the rest are saved.
 */
let job = { running: false, step: "", error: "", startedAt: null, finishedAt: null, done: [], failed: [] };
export const loadStatus = () => ({ ...job });
export function loadFromWeb(cols = null) {
  if (job.running) return loadStatus();
  ensure();
  const have = new Set(db.all("SELECT DISTINCT col FROM hadith_books").map((r) => r.col));
  const list = (Array.isArray(cols) && cols.length ? cols.filter((c) => COLLECTIONS[c]) : Object.keys(COLLECTIONS).filter((c) => !have.has(c)));
  job = { running: true, step: "Starting", error: "", startedAt: now(), finishedAt: null, done: [], failed: [] };
  (async () => {
    for (const col of list) {
      const c = COLLECTIONS[col];
      try {
        if (c.src === "baset") {
          job.step = `Downloading ${c.name}`;
          const book = await fetchBaset(c.file);
          job.step = `Saving ${c.name}`;
          const { chapters, rows } = rowsFromBaset(book);
          storeCollection(col, chapters, rows);
        } else {
          job.step = `Downloading ${c.name} (English)`;
          const en = await fetchEdition(`eng-${col}`);
          job.step = `Downloading ${c.name} (Arabic)`;
          const ar = await fetchEdition(`ara-${col}`);
          job.step = `Saving ${c.name}`;
          storeCollection(col, en?.metadata?.sections || {}, rowsFromEditions(en, ar));
        }
        job.done.push(col);
      } catch (e) { job.failed.push({ col, error: e.message || String(e) }); }
    }
    if (job.done.length) putSetting("hadithBooks", { ...(getSetting("hadithBooks", {}) || {}), loadedAt: now(), from: "web" });
    job.error = job.failed.map((f) => `${COLLECTIONS[f.col].name}: ${f.error}`).join(" · ");
    job.step = job.failed.length ? `Done, ${job.failed.length} book${job.failed.length === 1 ? "" : "s"} failed` : "Done";
    job.running = false; job.finishedAt = now();
  })();
  return loadStatus();
}

// v2.22 a server that already has the two Sahihs fetches the new collections once by itself, a few minutes after it
// starts (quietly, in the background). The administrator can still load or reload any book by hand.
setTimeout(() => {
  try {
    if (getSetting("hadithBooks222", null) || process.env.NODE_ENV === "test") return;
    ensure();
    if (!db.get("SELECT 1 FROM hadith_books WHERE col='bukhari' LIMIT 1")) return;
    putSetting("hadithBooks222", { at: now() });
    loadFromWeb();
  } catch (e) { console.warn("[hadith books] auto-load", e.message); }
}, 3 * 60_000).unref?.();

/* ---------- reading ---------- */

export function booksStatus() {
  ensure();
  const counts = Object.fromEntries(db.all("SELECT col, COUNT(*) AS n FROM hadith_books GROUP BY col").map((r) => [r.col, r.n]));
  const books = Object.values(COLLECTIONS).map((c) => ({ ...c, hadith: counts[c.id] || 0, chapters: db.get("SELECT COUNT(*) AS n FROM hadith_chapters WHERE col=?", c.id).n }));
  // v2.22 "loaded" means at least one book can be read; each book says whether it is there (hadith > 0).
  return { loaded: books.some((b) => b.hadith > 0), allLoaded: books.every((b) => b.hadith > 0), groups: COLLECTION_GROUPS, books, ...(getSetting("hadithBooks", {}) || {}), job: loadStatus() };
}
export const booksLoaded = () => { try { ensure(); return !!db.get("SELECT 1 FROM hadith_books LIMIT 1"); } catch { return false; } };

// v2.25 some sources leave a hadith without English, or translate only the hadith and not the compiler's grading and
// sources that follow it in the Arabic (at-Tirmidhi's "Abu 'Isa said ...", Bulugh al-Maram's takhrij). Those are marked
// `untranslated`, and a full translation, once made, is kept for everyone (hadith_translations).
const untranslated = (ar, en) => !!ar && (!String(en || "").trim() || (ar.length > 260 && String(en).length < ar.length * 0.45));
function savedTranslation(col, seq) {
  try { return db.get("SELECT text FROM hadith_translations WHERE col=? AND seq=?", col, seq)?.text || ""; } catch { return ""; }
}
const shape = (col, r) => r && ({
  id: `${col}:${r.seq}`, col, book: COLLECTIONS[col].name, ref: r.ref, cite: `${COLLECTIONS[col].name} ${r.ref}`, chapter: r.chapter,
  chapterTitle: r.title || "", ar: r.ar, en: r.en, link: `/deen/books/${col}/h/${encodeURIComponent(r.ref)}`,
  untranslated: untranslated(r.ar, r.en), full: untranslated(r.ar, r.en) ? savedTranslation(col, r.seq) : "",
});

/** v2.25 The whole Arabic in English (the hadith, its grading and its sources), made once by Simrah and kept for everyone. */
export async function translateHadith(colId, ref, complete) {
  const c = colOf(colId); ensure();
  db.exec("CREATE TABLE IF NOT EXISTS hadith_translations (col TEXT NOT NULL, seq REAL NOT NULL, text TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (col, seq))");
  const x = hadithByRef(c.id, ref);
  if (!x) throw new HttpError(404, "There's no hadith with that number in this book.");
  const seq = +x.id.split(":")[1];
  const have = savedTranslation(c.id, seq);
  if (have) return { text: have, saved: true };
  if (!x.ar) throw new HttpError(400, "This hadith has no Arabic to translate.");
  const text = String(await complete({
    purpose: "deen", fast: true, maxTokens: 1800,
    system: "You translate classical hadith Arabic into clear, faithful English for Muslim learners. Translate ALL of the Arabic given: the chain if present, the words of the hadith, and every note after it (the compiler's grading such as hasan or sahih, who recorded it, editors' footnotes). Keep names in their usual English spelling, write ﷺ after the Prophet's name, keep reference numbers. Do not add commentary, do not explain, do not omit anything. Use short paragraphs: the hadith first, then a paragraph starting \"Notes:\" for grading and sources. Plain text only.",
    messages: [{ role: "user", content: `${c.name} ${x.ref}\n\nExisting English (may be partial):\n${x.en || "(none)"}\n\nArabic to translate in full:\n${x.ar.slice(0, 6000)}` }],
  })).trim().slice(0, 12000);
  if (text.length < 20) throw new HttpError(502, "Simrah couldn't translate this one just now. Try again in a moment.");
  db.run("INSERT OR REPLACE INTO hadith_translations (col, seq, text, at) VALUES (?,?,?,?)", c.id, seq, text, now());
  return { text, saved: false };
}

export function chapters(colId) {
  const c = colOf(colId); ensure();
  return { ...c, chapters: db.all("SELECT n, title, count, first_ref AS firstRef, last_ref AS lastRef FROM hadith_chapters WHERE col=? ORDER BY n", c.id) };
}
export function chapterHadith(colId, n, { page = 1, size = 20 } = {}) {
  const c = colOf(colId); ensure();
  const ch = db.get("SELECT n, title, count FROM hadith_chapters WHERE col=? AND n=?", c.id, +n);
  if (!ch) throw new HttpError(404, "That book of the collection isn't there.");
  const per = Math.min(50, Math.max(5, +size || 20)), pages = Math.max(1, Math.ceil(ch.count / per)), p = Math.min(pages, Math.max(1, +page || 1));
  const rows = db.all("SELECT h.*, c.title FROM hadith_books h JOIN hadith_chapters c ON c.col=h.col AND c.n=h.chapter WHERE h.col=? AND h.chapter=? ORDER BY h.seq LIMIT ? OFFSET ?", c.id, ch.n, per, (p - 1) * per);
  const prev = db.get("SELECT n, title FROM hadith_chapters WHERE col=? AND n<? ORDER BY n DESC LIMIT 1", c.id, ch.n), next = db.get("SELECT n, title FROM hadith_chapters WHERE col=? AND n>? ORDER BY n LIMIT 1", c.id, ch.n);
  return { collection: c, chapter: ch, page: p, pages, hadith: rows.map((r) => shape(c.id, r)), prev: prev || null, next: next || null };
}
/** One hadith by its citation ("1903", "8a", "402 (2)"); a bare number finds the first narration with that number. */
export function hadithByRef(colId, ref) {
  const c = colOf(colId); ensure();
  const q = String(ref || "").trim().slice(0, 30);
  const sql = "SELECT h.*, c.title FROM hadith_books h LEFT JOIN hadith_chapters c ON c.col=h.col AND c.n=h.chapter WHERE h.col=? AND ";
  const r = db.get(sql + "h.ref=?", c.id, q) || (/^\d+$/.test(q) ? db.get(sql + "h.base=? ORDER BY h.seq LIMIT 1", c.id, +q) : null);
  return shape(c.id, r);
}
export function hadithById(id) {
  const [col, seq] = String(id || "").split(":");
  if (!COLLECTIONS[col]) return null;
  ensure();
  return shape(col, db.get("SELECT h.*, c.title FROM hadith_books h LEFT JOIN hadith_chapters c ON c.col=h.col AND c.n=h.chapter WHERE h.col=? AND h.seq=?", col, +seq));
}
export function searchBooks(q, { col = "", limit = 30 } = {}) {
  ensure();
  const text = String(q || "").trim().slice(0, 80);
  if (text.length < 2) throw new HttpError(400, "Type at least two letters to search.");
  const cols = col && COLLECTIONS[col] ? [col] : Object.keys(COLLECTIONS);
  const arabic = /[؀-ۿ]/.test(text);
  const ref = text.match(/^(\d+)\s*([a-z])?$/i);
  const out = [];
  for (const c of cols) {
    if (ref) { const r = hadithByRef(c, ref[2] ? `${ref[1]}${ref[2].toLowerCase()}` : ref[1]); if (r) out.push(r); }
    const like = `%${(arabic ? plainArabic(text) : text).replace(/[%_]/g, "")}%`;
    const rows = db.all(`SELECT h.*, c.title FROM hadith_books h LEFT JOIN hadith_chapters c ON c.col=h.col AND c.n=h.chapter WHERE h.col=? AND ${arabic ? "h.ar_plain" : "h.en"} LIKE ? ORDER BY h.daily DESC, h.seq LIMIT ?`, c, like, limit);
    for (const r of rows) if (!out.some((x) => x.id === `${c}:${r.seq}`)) out.push(shape(c, r));
  }
  return { q: text, results: out.slice(0, limit * cols.length), total: out.length };
}

/* ---------- the hadith of the day ---------- */

const poolCache = new Map();
const poolSize = (col) => { if (!poolCache.has(col)) poolCache.set(col, db.get("SELECT COUNT(*) AS n FROM hadith_books WHERE col=? AND daily=1", col).n); return poolCache.get(col); };
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
/** The same hadith for everyone on a day: al-Bukhari and Muslim in turn, spread across their books (not in page order). */
export function dailyBookHadith(dayKey) {
  if (!booksLoaded()) return null;
  const n = Math.floor(Date.UTC(+dayKey.slice(0, 4), +dayKey.slice(5, 7) - 1, +dayKey.slice(8, 10)) / 86400000);
  const order = Object.keys(COLLECTIONS).filter((c) => poolSize(c) > 0);
  if (!order.length) return null;
  const col = order[((n % order.length) + order.length) % order.length];
  const size = poolSize(col), k = Math.floor(n / order.length);
  let step = 7919; while (gcd(step, size) !== 1) step++;
  const at = (((k * step) % size) + size) % size;
  const r = db.get("SELECT h.*, c.title FROM hadith_books h LEFT JOIN hadith_chapters c ON c.col=h.col AND c.n=h.chapter WHERE h.col=? AND h.daily=1 ORDER BY h.seq LIMIT 1 OFFSET ?", col, at);
  const x = shape(col, r);
  // The same shape as the built-in hadith (public/js/deen/hadith.js), plus where to read it in the book.
  return x && { id: x.id, theme: x.chapterTitle.replace(/^The Book of /i, "") || x.book, ar: x.ar, en: x.en, ref: x.cite, meaning: "", fromBook: true, col, chapter: x.chapter, chapterTitle: x.chapterTitle, link: x.link };
}

/* ---------- reading progress (Deen Academy's "Read the two Sahihs") ---------- */

const readMap = (userId) => { const d = parse(db.get("SELECT deen FROM users WHERE id=?", userId)?.deen, {}) || {}; return d.booksRead && typeof d.booksRead === "object" ? d.booksRead : {}; };
export function readingProgress(userId) {
  ensure();
  const read = readMap(userId);
  const books = Object.values(COLLECTIONS).map((c) => {
    const total = db.get("SELECT COUNT(*) AS n FROM hadith_chapters WHERE col=?", c.id).n;
    const done = Object.keys(read).filter((k) => k.startsWith(c.id + ":")).length;
    return { id: c.id, name: c.name, done: Math.min(done, total), total };
  });
  return { read, books, done: books.reduce((a, b) => a + b.done, 0), total: books.reduce((a, b) => a + b.total, 0) };
}
export function markChapterRead(userId, colId, n, on = true) {
  const c = colOf(colId); ensure();
  if (!db.get("SELECT 1 FROM hadith_chapters WHERE col=? AND n=?", c.id, +n)) throw new HttpError(404, "That book of the collection isn't there.");
  const d = parse(db.get("SELECT deen FROM users WHERE id=?", userId)?.deen, {}) || {};
  const read = d.booksRead && typeof d.booksRead === "object" ? d.booksRead : {};
  if (on) read[`${c.id}:${+n}`] = now().slice(0, 10); else delete read[`${c.id}:${+n}`];
  d.booksRead = read;
  db.run("UPDATE users SET deen=? WHERE id=?", json(d), userId);
  return readingProgress(userId);
}

/* ---------- checking Simrah's citations ---------- */

/** "Sahih al-Bukhari 1903" or "Muslim 1631": the real text from the book, when the books are loaded. */
export function checkCitation(refText) {
  if (!booksLoaded()) return null;
  const s = String(refText || "");
  // v2.22 the Sunan, the Muwatta and Riyad as-Salihin are checked too, when they are loaded.
  const NAMES = [[/abi?\s*dawu?d/i, "abudawud"], [/tirmidhi/i, "tirmidhi"], [/nasa'?i/i, "nasai"], [/ibn\s*majah/i, "ibnmajah"], [/muwatt?a|malik/i, "malik"], [/riyad/i, "riyad"]];
  for (const [re, col] of NAMES) {
    const n = s.match(new RegExp(re.source + "[^\\d]{0,14}(\\d{1,4})", "i"));
    if (n && !/musnad/i.test(s.slice(0, n.index))) {
      try { const x = hadithByRef(col, n[1]); if (x) return { col, ref: x.cite, en: x.en.length > 900 ? x.en.slice(0, x.en.lastIndexOf(" ", 880)) + "…" : x.en, link: x.link }; } catch { /* not loaded */ }
      return null;
    }
  }
  const m = s.match(/\b(?:sahih\s+(?:al-)?)?(bukhari|muslim)\b[^\d]{0,12}(\d{1,4})\s*([a-z])?\b/i);
  if (!m || /sunan|abi dawud|tirmidhi|nasa'?i|ibn majah|musnad|adab/i.test(s.slice(0, m.index))) return null;
  const col = m[1].toLowerCase();
  const x = hadithByRef(col, m[3] ? `${m[2]}${m[3].toLowerCase()}` : m[2]) || hadithByRef(col, m[2]);
  return x && { col, ref: x.cite, en: x.en.length > 900 ? x.en.slice(0, x.en.lastIndexOf(" ", 880)) + "…" : x.en, link: x.link };
}
