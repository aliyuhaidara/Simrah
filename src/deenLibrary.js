// v2.24 The Islamic Library: one independent library for every subject of the deen, opened from the Deen home page.
// Its shelves are the subjects of Deen Academy (public/js/deen/faculties.js), and every book on them is real text:
//   - full collections: the hadith collections (src/hadithBooks.js), placed on the shelf they teach
//     (the Muwatta and Bulugh al-Maram on Fiqh, Shama'il on Seerah, Riyad as-Salihin and al-Adab al-Mufrad on Character…)
//   - topic books: the same subject's chapters gathered from every loaded collection, e.g. "The Book of Prayer" is the
//     prayer chapters of al-Bukhari, Muslim, the Sunan, the Muwatta and Bulugh al-Maram, read in the hadith reader
//   - tafsir: Tafsir Ibn Kathir (abridged) and Ma'arif al-Qur'an in English, fetched once per surah from Quran.com's
//     public API and kept on the server
//   - the Islamic books an administrator built (catalogue, kind "islamic"), under the subject Deen Academy gave them
//   - the Islamic videos, sorted by the same subjects
// Lessons of Deen Academy show "From the Library" (libraryFor) so learners go from a lesson to the sources.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "./config.js";
import { db } from "./db.js";
import { HttpError } from "./http.js";
import { COLLECTIONS, booksStatus, readingProgress } from "./hadithBooks.js";
import { FACULTIES, facultyById } from "../public/js/deen/faculties.js";
import { SURAHS } from "../public/js/deen/quran.js";

/** Which full collections sit on which shelf (a collection can sit on one shelf only). */
const COLLECTION_SHELF = { bukhari: "hadith", muslim: "hadith", abudawud: "hadith", tirmidhi: "hadith", nasai: "hadith", ibnmajah: "hadith", malik: "fiqh", bulugh: "fiqh", shamail: "seerah", riyad: "heart", adab: "heart", nawawi: "aqidah", qudsi: "aqidah", dehlawi: "hadith" };

/**
 * Topic books: each gathers the chapters ("books", kutub) of every loaded collection whose title matches. The
 * patterns are tested on the chapter titles of the editions (e.g. "Prayers (Salat)", "The Book of Fasting").
 */
export const TOPIC_BOOKS = [
  { id: "iman", shelf: "aqidah", title: "The Book of Faith (Iman)", ar: "كتاب الإيمان", blurb: "What faith is, its branches, and what increases and decreases it.", rx: /\b(belief|faith|iman)\b/i },
  { id: "tawhid", shelf: "aqidah", title: "The Book of Tawhid", ar: "كتاب التوحيد", blurb: "The oneness of Allah, His Names and Attributes, and the creed of the Companions.", rx: /\b(oneness|tawhid|unity|tauhid)\b/i },
  { id: "qadar", shelf: "aqidah", title: "The Divine Decree (Qadar)", ar: "كتاب القدر", blurb: "Belief in the decree, its good and its bad.", rx: /\b(qadar|decree|predestination|divine will)\b/i },
  { id: "hereafter", shelf: "aqidah", title: "The Last Day, Paradise and the Fire", ar: "اليوم الآخر", blurb: "The trials before the Hour, the Resurrection, Paradise and the Fire.", rx: /\b(tribulation|fitan|afflictions|resurrection|paradise|hell|signs of the hour|last hour|the hour|end of the world|day of judgement)\b/i },
  { id: "tafsir-hadith", shelf: "quran", title: "Hadith on Tafsir and the Qur'an", ar: "التفسير وفضائل القرآن", blurb: "The Prophet's ﷺ explanation of ayat, and the virtues of the Qur'an and its recitation.", rx: /\b(tafsir|commentary|virtues of the qur|qur'?an|recitation)\b/i },
  { id: "taharah", shelf: "fiqh", title: "The Book of Purification", ar: "كتاب الطهارة", blurb: "Water, wudu, ghusl, tayammum, and what breaks purity.", rx: /\b(purification|purity|ablution|wudu|bath|ghusl|tayammum|menstr|water)\b/i },
  { id: "salah", shelf: "fiqh", title: "The Book of Prayer", ar: "كتاب الصلاة", blurb: "The times, the adhan, how to pray, congregation, Jumu'ah, Eid, the traveller's prayer.", rx: /\b(prayer|salat|salah|adhan|call to prayer|mosque|friday|jumu|witr|tahajjud|night prayer|eid|eclipse|rain|traveller|shortening|qasr|times of)\b/i },
  { id: "janaiz", shelf: "fiqh", title: "The Book of Funerals", ar: "كتاب الجنائز", blurb: "Visiting the sick, washing, shrouding and praying over the dead, and burial.", rx: /\b(funeral|janaiz|jana'iz|burial|the dead)\b/i },
  { id: "zakah", shelf: "fiqh", title: "The Book of Zakat", ar: "كتاب الزكاة", blurb: "Who pays, on what, how much, and who receives it; zakat al-fitr and charity.", rx: /\b(zakat|zakah|alms|charity|sadaqa)\b/i },
  { id: "sawm", shelf: "fiqh", title: "The Book of Fasting", ar: "كتاب الصيام", blurb: "Ramadan, what breaks the fast, voluntary fasts, i'tikaf and Laylat al-Qadr.", rx: /\b(fasting|fast|sawm|siyam|ramadan|i'?tikaf|night of qadr|tarawih)\b/i },
  { id: "hajj", shelf: "fiqh", title: "The Book of Hajj and 'Umrah", ar: "كتاب الحج", blurb: "Ihram, tawaf, sa'i, 'Arafah, the stoning and the sacrifice.", rx: /\b(hajj|pilgrimage|umrah|'umra|ihram|mina|arafat)\b/i },
  { id: "muamalat", shelf: "fiqh", title: "The Book of Trade and Transactions", ar: "كتاب البيوع", blurb: "Buying and selling, riba, loans, partnership, hire and fair dealing.", rx: /\b(sales|selling|trade|buying|transaction|business|usury|riba|loan|debt|mortgage|partnership|hiring|wages|rent|lease|pledge|surety|bankrupt|agency|sharecropping|gifts?)\b/i },
  { id: "food", shelf: "fiqh", title: "Food, Drink, Hunting and Sacrifice", ar: "الأطعمة والأشربة", blurb: "What is halal to eat and drink, slaughter, hunting and the Eid sacrifice.", rx: /\b(food|foods|meals|drinks?|hunting|slaughter|sacrifice|adahi|udhiyah|aqiqa|game)\b/i },
  { id: "inheritance", shelf: "fiqh", title: "Inheritance and Wills", ar: "الفرائض والوصايا", blurb: "The shares of the heirs and the rules of the will.", rx: /\b(inheritance|laws of inheritance|faraid|fara'id|wills?|bequest|testament)\b/i },
  { id: "qada", shelf: "fiqh", title: "Judgements, Oaths and Penalties", ar: "الأقضية والحدود", blurb: "Judging, witnesses, oaths and vows, and the prescribed penalties.", rx: /\b(judg|oaths?|vows?|witness|testimon|punishment|hudud|legal punishments|blood money|diyat|retaliation|qasas)\b/i },
  { id: "nikah", shelf: "family", title: "The Book of Marriage", ar: "كتاب النكاح", blurb: "Proposing, the contract, the mahr, the wedding and living together well.", rx: /\b(marriage|wedlock|nikah|wedding)\b/i },
  { id: "talaq", shelf: "family", title: "Divorce, Khul' and the 'Iddah", ar: "كتاب الطلاق", blurb: "Divorce done rightly, khul', li'an and the waiting period.", rx: /\b(divorce|talaq|khul|li'?an|iddah|'idda|zihar|suckling|foster|nursing)\b/i },
  { id: "kinship", shelf: "family", title: "Parents, Children and Kinship", ar: "بر الوالدين وصلة الرحم", blurb: "Honouring parents, raising children and keeping the ties of the womb.", rx: /\b(parents|kinship|children|orphans?|ties of|relatives|dutifulness)\b/i },
  { id: "maghazi", shelf: "seerah", title: "The Prophet's ﷺ Campaigns (al-Maghazi)", ar: "كتاب المغازي", blurb: "Badr, Uhud, the Trench, Hudaybiyah, Khaybar, the conquest of Makkah and the last days.", rx: /\b(maghazi|military expeditions|expeditions|battles?|campaigns?)\b/i },
  { id: "prophets", shelf: "seerah", title: "The Prophets and the Beginning of Creation", ar: "بدء الخلق والأنبياء", blurb: "The creation, and the stories of the Prophets before Muhammad ﷺ.", rx: /\b(beginning of creation|creation|prophets|anbiya|stories of)\b/i },
  { id: "sahabah", shelf: "seerah", title: "The Virtues of the Prophet ﷺ and his Companions", ar: "المناقب وفضائل الصحابة", blurb: "The Prophet's ﷺ description and character, and the merits of the Companions and the Ansar.", rx: /\b(virtues|merits)\b(?!\s+of\s+(the\s+)?(qur|prayer|ablution|fasting|jihad|knowledge|charity|zakat|dhikr|remembrance|madinah|medina))|\b(manaqib|companions|ansar|description of the prophet|characteristics|qualities)\b/i },
  { id: "riqaq", shelf: "heart", title: "Softening the Heart (ar-Riqaq)", ar: "كتاب الرقاق", blurb: "Zuhd, the reality of this world, repentance, hope and fear.", rx: /\b(riqaq|heart|asceticism|zuhd|piety|softening|repentance|tawba|hope|fear|patience)\b/i },
  { id: "adab", shelf: "heart", title: "Good Manners and Character", ar: "كتاب الأدب", blurb: "Character, speech, greeting, visiting, dress and the etiquette of daily life.", rx: /\b(good manners|manners|etiquette|adab|character|courtesy|greeting|salam|dress|clothing|permission|speech|righteousness|virtue)\b/i },
  { id: "dua", shelf: "heart", title: "Du'a and Remembrance", ar: "الدعوات والأذكار", blurb: "The supplications of the Prophet ﷺ and the remembrance of Allah.", rx: /\b(supplication|invocation|du'?a|dhikr|remembrance|seeking forgiveness|istighfar)\b/i },
  { id: "knowledge", shelf: "today", title: "The Book of Knowledge", ar: "كتاب العلم", blurb: "Seeking knowledge, teaching it and acting on it.", rx: /\b(knowledge|ilm|learning)\b/i },
  { id: "leadership", shelf: "today", title: "Leadership, Society and Good Governance", ar: "الإمارة والأحكام", blurb: "Leaders and the led, justice, consultation and advising rulers.", rx: /\b(government|leadership|imara|rulers?|governors?|emirate|judgments|caliph)\b/i },
];

const TAFSIR = {
  "ibn-kathir": { id: "ibn-kathir", resource: 169, title: "Tafsir Ibn Kathir (abridged)", ar: "تفسير ابن كثير", author: "Hafiz Ibn Kathir (d. 774 AH), abridged English", blurb: "The classic commentary from the Qur'an, the Sunnah and the Companions." },
  "maarif": { id: "maarif", resource: 168, title: "Ma'arif al-Qur'an", ar: "معارف القرآن", author: "Mufti Muhammad Shafi' (d. 1396 AH)", blurb: "A detailed modern commentary with rulings and lessons from every passage." },
};

const loadedChapters = () => {
  try { return db.all("SELECT c.col, c.n, c.title, c.count FROM hadith_chapters c WHERE c.count>0 AND c.n>0 ORDER BY c.col, c.n"); } catch { return []; }
};
const colName = (id) => COLLECTIONS[id]?.name || id;

/** The chapters a topic book gathers, from every loaded collection (in the order of COLLECTIONS). */
function topicChapters(tb, all = loadedChapters()) {
  const order = Object.keys(COLLECTIONS);
  return all.filter((c) => tb.rx.test(c.title)).sort((a, b) => order.indexOf(a.col) - order.indexOf(b.col) || a.n - b.n)
    .map((c) => ({ col: c.col, collection: colName(c.col), n: c.n, title: c.title, count: c.count, href: `/deen/books/${c.col}/${c.n}` }));
}

function videoRows(faculty = "", limit = 60) {
  try {
    const rows = db.all(`SELECT id, title, channel, thumb, faculty, topic, speaker, summary, provider, vid FROM deen_videos WHERE scope='deen' AND status='listed'${faculty ? " AND faculty=?" : ""} ORDER BY ord DESC, created_at DESC LIMIT ?`, ...(faculty ? [faculty, limit] : [limit]));
    return rows.map((v) => ({ id: v.id, title: v.title || "A video", channel: v.channel, speaker: v.speaker, topic: v.topic, summary: v.summary, subject: v.faculty, thumb: v.thumb || (v.provider === "youtube" && v.vid ? `https://i.ytimg.com/vi/${v.vid}/hqdefault.jpg` : ""), href: `/deen/videos/${v.id}` }));
  } catch { return []; }
}

async function catalogueBooks() {
  try {
    const { schoolBooks } = await import("./deenSchoolBooks.js");
    return schoolBooks(null).map((b) => ({ id: b.id, title: b.title, author: b.author, blurb: b.blurb, faculty: b.faculty, lessons: b.total, href: b.lessons[0] ? `/deen/school/book/${encodeURIComponent(b.id)}/${encodeURIComponent(b.lessons[0].topic)}` : "/deen/school" }));
  } catch { return []; }
}

/** Every shelf of the library, with its books, for the library's home. */
export async function libraryOverview(user) {
  const status = booksStatus();
  const all = loadedChapters();
  const cat = await catalogueBooks();
  const vids = videoRows("", 400);
  const reading = user?.id ? readingProgress(user.id) : null;
  const shelves = FACULTIES.map((f) => {
    const collections = status.books.filter((b) => COLLECTION_SHELF[b.id] === f.id && b.hadith).map((b) => ({ kind: "collection", id: b.id, title: b.name, ar: b.ar, author: b.author, count: b.hadith, units: b.chapters, href: `/deen/books/${b.id}` }));
    const topics = TOPIC_BOOKS.filter((t) => t.shelf === f.id).map((t) => ({ kind: "topic", id: t.id, title: t.title, ar: t.ar, blurb: t.blurb, units: topicChapters(t, all).length, href: `/deen/library/topic/${t.id}` })).filter((t) => t.units);
    const tafsir = f.id === "quran" ? Object.values(TAFSIR).map((t) => ({ kind: "tafsir", id: t.id, title: t.title, ar: t.ar, author: t.author, blurb: t.blurb, units: 114, href: `/deen/library/tafsir/${t.id}` })) : [];
    const built = cat.filter((b) => b.faculty === f.id).map((b) => ({ kind: "book", ...b }));
    const videos = vids.filter((v) => v.subject === f.id);
    return { id: f.id, title: f.title, ar: f.ar, ic: f.ic, tone: f.tone, blurb: f.blurb, books: [...tafsir, ...collections, ...built, ...topics], videos: videos.slice(0, 6), videoCount: videos.length };
  }).filter((s) => s.books.length || s.videoCount);
  return {
    shelves,
    stats: { books: shelves.reduce((n, s) => n + s.books.length, 0), hadith: status.books.reduce((n, b) => n + (b.hadith || 0), 0), videos: vids.length, collections: status.books.filter((b) => b.hadith).length },
    loaded: status.loaded, reading: reading ? { done: reading.done, total: reading.total } : null,
  };
}

/** One shelf in full: books, topic books with their chapter counts, and every video of the subject. */
export async function libraryShelf(user, id) {
  const f = facultyById(id);
  if (!f) throw new HttpError(404, "That shelf isn't in the library.");
  const o = await libraryOverview(user);
  const s = o.shelves.find((x) => x.id === id) || { id: f.id, title: f.title, ar: f.ar, ic: f.ic, tone: f.tone, blurb: f.blurb, books: [], videos: [] };
  return { ...s, videos: videoRows(id, 200), shelves: o.shelves.map(({ id: sid, title, ic, tone }) => ({ id: sid, title, ic, tone })) };
}

/** A topic book: its chapters from every loaded collection, in reading order. */
export function topicBook(id) {
  const tb = TOPIC_BOOKS.find((t) => t.id === id);
  if (!tb) throw new HttpError(404, "That book isn't in the library.");
  const chapters = topicChapters(tb);
  const f = facultyById(tb.shelf);
  return { id: tb.id, title: tb.title, ar: tb.ar, blurb: tb.blurb, shelf: { id: f.id, title: f.title }, chapters, hadith: chapters.reduce((n, c) => n + c.count, 0), videos: videoRows(tb.shelf, 6) };
}

/* ---------- tafsir: one surah at a time, fetched once and kept ---------- */
const tafsirDir = () => { const d = resolve(config.dataDir, "tafsir"); mkdirSync(d, { recursive: true }); return d; };
const inflight = new Map();
/** Keeps only safe, simple markup from the source: paragraphs, headings, bold and italics. */
export function cleanTafsirHtml(html) {
  return String(html || "")
    .replace(/<(script|style|iframe|object)[\s\S]*?<\/\1>/gi, "")
    .replace(/<(\/?)(h[1-6])[^>]*>/gi, (_, c) => `<${c}h4>`)
    .replace(/<(\/?)(p|b|strong|i|em|br|ul|ol|li|blockquote)(?:\s[^>]*)?>/gi, (_, c, t) => `<${c}${t.toLowerCase()}>`)
    .replace(/<(?!\/?(?:p|h4|b|strong|i|em|br|ul|ol|li|blockquote)>)[^>]*>/gi, "")
    .replace(/\s+on\w+="[^"]*"/gi, "")
    .trim();
}
export async function tafsirSurah(bookId, n) {
  const t = TAFSIR[bookId];
  const s = SURAHS[Number(n) - 1];
  if (!t || !s) throw new HttpError(404, "That tafsir isn't in the library.");
  const file = resolve(tafsirDir(), `${t.id}-${s.n}.json`);
  if (existsSync(file)) { try { return JSON.parse(readFileSync(file, "utf8")); } catch { /* fetch again */ } }
  const key = `${t.id}:${s.n}`;
  if (inflight.has(key)) return inflight.get(key);
  const job = (async () => {
    const items = [];
    for (let page = 1; page <= 20; page++) {
      const r = await fetch(`https://api.quran.com/api/v4/tafsirs/${t.resource}/by_chapter/${s.n}?per_page=50&page=${page}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new HttpError(503, "The tafsir couldn't be fetched just now. Try again in a minute.");
      const d = await r.json();
      for (const x of d.tafsirs || []) {
        const html = cleanTafsirHtml(x.text);
        // The source repeats one commentary over a group of ayat: keep the first, note the range on it.
        const a = Number(String(x.verse_key).split(":")[1]);
        if (html) items.push({ a, html }); else if (items.length) items[items.length - 1].to = a;
      }
      if (!d.pagination?.next_page) break;
    }
    const out = { book: { id: t.id, title: t.title, ar: t.ar, author: t.author }, surah: { n: s.n, name: s.name, en: s.en, ar: s.ar, ayahs: s.ayahs }, items, source: "Quran.com" };
    if (items.length) writeFileSync(file, JSON.stringify(out));
    return out;
  })().finally(() => inflight.delete(key));
  inflight.set(key, job);
  return job;
}
export const tafsirBook = (id) => { const t = TAFSIR[id]; if (!t) throw new HttpError(404, "That tafsir isn't in the library."); return { ...t, surahs: SURAHS.map((s) => ({ n: s.n, name: s.name, en: s.en, ar: s.ar, ayahs: s.ayahs })) }; };

/* ---------- search, and what a lesson should point to ---------- */
const words = (q) => String(q || "").toLowerCase().replace(/[^\p{L}\p{N}' ]+/gu, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).slice(0, 8);
const STOP = new Set(["the", "and", "for", "with", "from", "that", "this", "what", "how", "why", "who", "its", "his", "her", "their", "into", "your", "you", "our", "are", "was", "were", "lesson", "part", "introduction", "book", "chapter", "islam", "islamic", "allah"]);

export async function librarySearch(user, q) {
  const w = words(q);
  if (!w.length) return { q, books: [], chapters: [], videos: [] };
  const o = await libraryOverview(user);
  const hit = (text) => w.filter((x) => String(text).toLowerCase().includes(x)).length;
  const books = o.shelves.flatMap((s) => s.books.map((b) => ({ ...b, shelf: s.title, score: hit(`${b.title} ${b.blurb || ""} ${b.author || ""}`) }))).filter((b) => b.score).sort((a, b) => b.score - a.score).slice(0, 12);
  const chapters = loadedChapters().map((c) => ({ col: c.col, collection: colName(c.col), n: c.n, title: c.title, count: c.count, href: `/deen/books/${c.col}/${c.n}`, score: hit(c.title) })).filter((c) => c.score).sort((a, b) => b.score - a.score).slice(0, 15);
  const videos = videoRows("", 400).map((v) => ({ ...v, score: hit(`${v.title} ${v.topic} ${v.speaker} ${v.summary}`) })).filter((v) => v.score).sort((a, b) => b.score - a.score).slice(0, 10);
  return { q, books, chapters, videos };
}

/**
 * For a Deen Academy lesson: the topic books and chapters that match its title, the shelf of its subject, and its
 * subject's videos. `subject` is a faculty id when the caller knows it.
 */
export function libraryFor({ q = "", subject = "" } = {}) {
  const w = words(q);
  const text = ` ${String(q).toLowerCase()} `;
  const topics = TOPIC_BOOKS.map((t) => ({ t, score: (t.rx.test(text) ? 3 : 0) + w.filter((x) => `${t.title} ${t.blurb}`.toLowerCase().includes(x)).length + (subject && t.shelf === subject ? 1 : 0) }))
    .filter((x) => x.score >= 2).sort((a, b) => b.score - a.score).slice(0, 3)
    .map(({ t }) => ({ id: t.id, title: t.title, ar: t.ar, blurb: t.blurb, href: `/deen/library/topic/${t.id}`, chapters: topicChapters(t).length })).filter((t) => t.chapters);
  const chapters = w.length ? loadedChapters().map((c) => ({ col: c.col, collection: colName(c.col), n: c.n, title: c.title, count: c.count, href: `/deen/books/${c.col}/${c.n}`, score: w.filter((x) => c.title.toLowerCase().includes(x)).length }))
    .filter((c) => c.score).sort((a, b) => b.score - a.score || a.col.localeCompare(b.col)).slice(0, 4) : [];
  const fac = facultyById(subject) ? subject : TOPIC_BOOKS.find((t) => topics[0]?.id === t.id)?.shelf || "";
  const vids = (fac ? videoRows(fac, 30) : videoRows("", 200)).map((v) => ({ ...v, score: w.filter((x) => `${v.title} ${v.topic}`.toLowerCase().includes(x)).length })).sort((a, b) => b.score - a.score);
  const shelf = facultyById(fac);
  return { topics, chapters, videos: vids.filter((v) => v.score || fac).slice(0, 3), shelf: shelf ? { id: shelf.id, title: shelf.title, href: `/deen/library/${shelf.id}` } : null };
}
