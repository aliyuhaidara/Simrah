// v1.55 each subject of the Nikah and Usrah Academies has its own shelf: the classic books to read on it, the chapters
// of Sahih al-Bukhari and Sahih Muslim on it (when the administrator has loaded them), books in the Islamic Library
// that match it, and the videos the administrator placed under it (Admin → Videos → Nikah & Usrah).
import { booksLoaded, chapters } from "./hadithBooks.js";
import { libraryBooks } from "./library.js";
import { subjectVideos } from "./videoHub.js";
import { academySubject } from "../public/js/deen/academy.js";

const B = {
  muwatta: { title: "Al-Muwatta'", author: "Imam Malik ibn Anas", note: "The Books of Marriage and of Divorce: the Maliki school's first source." },
  risalah: { title: "Ar-Risalah", author: "Ibn Abi Zayd al-Qayrawani", note: "Its chapters on marriage, divorce, the 'iddah and inheritance, in the Maliki school." },
  zifaf: { title: "Adab az-Zifaf (The Etiquette of Marriage)", author: "Shaykh Muhammad Nasir ad-Din al-Albani", note: "The Sunnah of the wedding and of life together, with its evidence." },
  ihya: { title: "Ihya' 'Ulum ad-Din: the Book on the Etiquette of Marriage", author: "Imam al-Ghazali", note: "Its benefits and harms, the rights of each spouse, and living together well." },
  riyad: { title: "Riyad as-Salihin", author: "Imam an-Nawawi", note: "The chapters on the rights of husband and wife, parents, kinship and orphans." },
  adab: { title: "Al-Adab al-Mufrad", author: "Imam al-Bukhari", note: "Hadith on parents, children, kinship, neighbours and manners at home." },
  mawdud: { title: "Tuhfat al-Mawdud bi Ahkam al-Mawlud", author: "Ibn Qayyim al-Jawziyyah", note: "The rulings and care of the newborn and of raising children." },
  adhkar: { title: "Al-Adhkar", author: "Imam an-Nawawi", note: "The remembrance and du'a of each part of the day and of family life." },
  hisn: { title: "Hisn al-Muslim (Fortress of the Muslim)", author: "Sa'id ibn Wahf al-Qahtani", note: "The daily adhkar and du'a, short enough to learn together." },
  kathir: { title: "Tafsir Ibn Kathir: Surat an-Nisa' and Surat an-Nur", author: "Ibn Kathir", note: "The ayat on marriage, rights, reconciliation and privacy at home, explained." },
  luqman: { title: "Tafsir Ibn Kathir: Surat Luqman", author: "Ibn Kathir", note: "Luqman's advice to his son (31:12-19): a whole curriculum of raising children." },
  rahbiyyah: { title: "Matn ar-Rahbiyyah", author: "Imam ar-Rahbi", note: "The classic short poem on the shares of inheritance." },
  kabair: { title: "Al-Kaba'ir (The Major Sins)", author: "Imam adh-Dhahabi", note: "On disobeying parents, cutting ties of kinship and wronging one's family." },
  sabirin: { title: "'Uddat as-Sabirin", author: "Ibn Qayyim al-Jawziyyah", note: "On patience and gratitude in every trial." },
};
// Each subject: its classic books, the hadith chapters (matched by their titles) and words to look for in the Library.
const SHELF = {
  "nk-meaning": { books: ["muwatta", "zifaf", "risalah"], hadith: /marriage|wedlock|nikah/i, words: ["marriage", "nikah", "zawaj", "wedding"] },
  "nk-rights": { books: ["ihya", "riyad", "kathir"], hadith: /marriage|wedlock|supporting the family/i, words: ["marriage", "husband", "wife", "rights"] },
  "nk-love": { books: ["zifaf", "ihya"], hadith: /marriage|wedlock|menstruation|bath|ghusl/i, words: ["marriage", "love", "husband", "wife"] },
  "nk-talk": { books: ["kathir", "riyad"], hadith: /good manners|virtue|adab/i, words: ["anger", "manners", "character", "marriage"] },
  "nk-worship": { books: ["adhkar", "hisn"], hadith: /night prayer|tahajjud|fasting|hajj/i, words: ["prayer", "dhikr", "du'a", "ramadan"] },
  "nk-money": { books: ["risalah"], hadith: /supporting the family|zakat|sales|trade/i, words: ["zakat", "wealth", "trade", "riba"] },
  "nk-parents": { books: ["mawdud", "luqman"], hadith: /aqiqa|suckling|breastfeeding/i, words: ["children", "parenting", "tarbiyah"] },
  "nk-family": { books: ["adab", "riyad", "kathir"], hadith: /good manners|virtue|kinship/i, words: ["family", "kinship", "neighbour"] },
  "nk-trials": { books: ["muwatta", "risalah", "rahbiyyah", "sabirin"], hadith: /divorce|li'an|invoking curses|inherit|wills|bequest|funeral/i, words: ["divorce", "talaq", "patience", "inheritance"] },
  "us-family": { books: ["riyad", "adab", "luqman"], hadith: /good manners|virtue|kinship/i, words: ["family", "home", "parents"] },
  "us-parents": { books: ["adab", "riyad", "kabair"], hadith: /good manners|virtue|kinship/i, words: ["parents", "mother", "birr"] },
  "us-worship": { books: ["hisn", "adhkar"], hadith: /^prayers?|times of the prayers|fasting|two festivals|eid|friday/i, words: ["prayer", "salah", "qur'an", "ramadan"] },
  "us-raising": { books: ["mawdud", "luqman", "adab"], hadith: /good manners|virtue/i, words: ["children", "tarbiyah", "parenting", "youth"] },
  "us-manners": { books: ["adab", "riyad", "kathir"], hadith: /good manners|asking permission|food|meals|drinks/i, words: ["manners", "adab", "character", "akhlaq"] },
  "us-kin": { books: ["adab", "riyad", "kabair"], hadith: /virtue|kinship|good manners/i, words: ["kinship", "orphan", "family", "relatives"] },
  "us-money": { books: ["rahbiyyah", "risalah"], hadith: /inherit|wills|bequest|gifts|zakat/i, words: ["inheritance", "zakat", "wealth", "will"] },
  "us-today": { books: ["adab", "luqman"], hadith: /good manners|virtue/i, words: ["youth", "children", "character"] },
  "us-trials": { books: ["sabirin", "riyad"], hadith: /funeral|janaiz|patients|sick|inherit/i, words: ["patience", "death", "funeral", "illness"] },
};

function hadithChapters(rx) {
  if (!rx || !booksLoaded()) return [];
  const out = [];
  for (const col of ["bukhari", "muslim"]) {
    try {
      const c = chapters(col);
      for (const ch of c.chapters) if (rx.test(ch.title || "")) out.push({ book: c.name, title: ch.title, count: ch.count, href: `/deen/books/${col}/${ch.n}` });
    } catch { /* not loaded */ }
  }
  return out.slice(0, 6);
}
function libraryMatches(user, words) {
  const seen = new Map();
  for (const w of words) {
    try { for (const b of libraryBooks(user, { q: w }).books) if (!seen.has(b.id)) seen.set(b.id, { title: b.title, author: b.author || "", href: `/islamic/${b.id}` }); } catch { /* no library yet */ }
    if (seen.size >= 6) break;
  }
  return [...seen.values()].slice(0, 6);
}

/** The shelf of one academy subject, for a learner. */
export function subjectShelf(user, subjectId) {
  const x = academySubject(subjectId);
  if (!x) return null;
  const s = SHELF[subjectId] || { books: [], words: [] };
  let videos = [];
  try { videos = subjectVideos(user, "family", subjectId, 12).videos; } catch { /* videos not set up */ }
  return { videos, books: s.books.map((k) => B[k]).filter(Boolean), hadith: hadithChapters(s.hadith), library: libraryMatches(user, s.words) };
}
