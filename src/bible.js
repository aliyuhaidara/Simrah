// v2.92 the Bible for My Faith. Two public-domain translations ship with the app (King James, World English Bible), so
// reading, search and every reference work with no outside service. Bibles in Nigerian languages (free and open ones) are
// offered as well when the Free Use Bible API (bible.helloao.org) answers; each chapter read is kept, so it is asked once.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { db, now, parse, json } from "./db.js";
import { BOOKS, bookById, parseRef, refText } from "../public/js/faith/books.js";

const file = (v) => new URL(`./data/bible/${v}.json.gz`, import.meta.url);
export const BUILT_IN = [{ id: "kjv", name: "King James Version", short: "KJV", lang: "en", language: "English" }, { id: "web", name: "World English Bible", short: "WEB", lang: "en", language: "English" }];
const texts = {};
const bible = (v) => (texts[v] ??= JSON.parse(gunzipSync(readFileSync(file(v)))));
/** The packed file as it is on disk, for keeping a whole Bible on the phone. */
export const packed = (v) => (BUILT_IN.some((b) => b.id === v) ? readFileSync(file(v)) : null);
const fail = (status, message) => Object.assign(new Error(message), { status });

let made = false;
function ensure() { if (made) return; db.exec("CREATE TABLE IF NOT EXISTS faith_chapters (version TEXT NOT NULL, book TEXT NOT NULL, chapter INTEGER NOT NULL, verses TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (version, book, chapter))"); made = true; }

const api = () => (process.env.BIBLE_API || "https://bible.helloao.org").replace(/\/+$/, "");
const LOCAL = { yor: ["yo", "Yoruba"], ibo: ["ig", "Igbo"], hau: ["ha", "Hausa"], pcm: ["pcm", "Nigerian Pidgin"], efi: ["efi", "Efik"], tiv: ["tiv", "Tiv"], ful: ["ff", "Fulfulde"], fuv: ["ff", "Fulfulde"], ibb: ["ibb", "Ibibio"], bin: ["bin", "Edo"], igl: ["igl", "Igala"], urh: ["urh", "Urhobo"], ijc: ["ijw", "Izon"], gbr: ["gbr", "Gbagyi"], yer: ["yer", "Tarok"] };
let remote = { at: 0, list: [] };
async function getJson(path) { const r = await fetch(`${api()}/api/${path}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(12000), redirect: "error" }); if (!r.ok) throw Object.assign(new Error(`Bible service ${r.status}`), { missing: r.status === 404 }); return r.json(); }
/** Every translation on offer: the built-in two, then open ones in Nigerian languages. Looked up once a day. */
export async function versions() {
  if (Date.now() - remote.at > (remote.list.length ? 864e5 : 6e5)) {
    const before = remote.list; remote = { at: Date.now(), list: before };
    try {
      const d = await getJson("available_translations.json");
      remote.list = (d.translations || []).filter((t) => LOCAL[t.language] && t.license?.commercialUse !== "not-allowed" && /^[\w-]{2,40}$/.test(t.id)).map((t) => ({ id: t.id, name: String(t.name || t.englishName).slice(0, 90), short: String(t.shortName || t.id).slice(0, 14), lang: LOCAL[t.language][0], language: LOCAL[t.language][1], license: /^https:\/\//.test(t.licenseUrl || "") ? t.licenseUrl : "", books: Number(t.numberOfBooks) || 0 })).sort((a, b) => a.language.localeCompare(b.language) || b.books - a.books).slice(0, 40);
    } catch { /* the built-in Bibles are always there */ }
  }
  return [...BUILT_IN, ...remote.list];
}

/** One chapter: { version, book, chapter, verses: ["…"] } (index 0 is verse 1). */
export async function chapter(version, bookId, n) {
  const book = bookById[bookId]; const c = Number(n);
  if (!book || !Number.isInteger(c) || c < 1 || c > book.chapters) throw fail(404, "That chapter isn't in the Bible.");
  if (BUILT_IN.some((b) => b.id === version)) return { version, book: book.id, chapter: c, verses: bible(version)[book.i][c - 1] };
  const v = (await versions()).find((x) => x.id === version); if (!v) throw fail(404, "That translation isn't available just now.");
  ensure(); const had = db.get("SELECT verses FROM faith_chapters WHERE version=? AND book=? AND chapter=?", version, book.id, c);
  const about = { name: v.name, language: v.language, lang: v.lang, license: v.license };
  if (had) return { ...about, version, book: book.id, chapter: c, verses: parse(had.verses, []) };
  let d; try { d = await getJson(`${encodeURIComponent(version)}/${book.id}/${c}.simple.json`); } catch (e) { if (e.missing) throw fail(404, v.books === 27 && book.i < 39 ? `This ${v.language} Bible has only the New Testament.` : `This ${v.language} Bible doesn't have that chapter yet.`); throw fail(503, `The ${v.language} Bible couldn't be reached just now. The King James and World English Bibles always work.`); }
  const verses = []; for (const x of d?.chapter?.content || []) if (x.type === "verse" && Number.isInteger(x.number) && x.number > 0 && x.number < 200) verses[x.number - 1] = String(x.text || "").replace(/\s+/g, " ").trim();
  if (!verses.some(Boolean)) throw fail(404, `This ${v.language} Bible doesn't have that chapter.`);
  const out = Array.from(verses, (x) => x || ""); db.run("INSERT OR REPLACE INTO faith_chapters (version, book, chapter, verses, at) VALUES (?,?,?,?,?)", version, book.id, c, json(out), now());
  return { ...about, version, book: book.id, chapter: c, verses: out };
}

/** The words of a reference from a built-in Bible: { ref, text, key } or null. */
export function passage(ref, version = "kjv", max = 12) {
  const r = typeof ref === "string" ? parseRef(ref) : ref; if (!r) return null; const list = bible(version === "web" ? "web" : "kjv")[r.book.i][r.c - 1]; if (!list) return null;
  const from = r.v || 1, to = Math.min(r.v ? r.to : list.length, from + max - 1, list.length); const verses = list.slice(from - 1, to); if (!verses.length || !verses[0]) return null;
  return { ref: refText(r.v ? { ...r, to } : r), text: verses.filter(Boolean).join(" "), book: r.book.id, chapter: r.c, verse: from, to };
}

const fold = (s) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
let folded = {};
/** Search the whole Bible: a reference goes straight there; otherwise an exact phrase first, then every word. */
export function search(q, version = "kjv", limit = 60) {
  const v = version === "web" ? "web" : "kjv", at = parseRef(q); if (at) return { ref: refText(at), path: { book: at.book.id, c: at.c, v: at.v, to: at.to }, total: 0, hits: [] };
  const f = fold(String(q || "").slice(0, 120)); if (f.length < 3) return { total: 0, hits: [] };
  const rows = (folded[v] ??= bible(v).flatMap((b, i) => b.flatMap((c, j) => c.map((t, k) => [i, j + 1, k + 1, ` ${fold(t)} `])))), words = f.split(" ").filter((w) => w.length > 1);
  const exact = [], all = []; for (const r of rows) { if (r[3].includes(` ${f} `) || (f.length > 5 && r[3].includes(` ${f}`))) exact.push(r); else if (words.length > 1 && words.every((w) => r[3].includes(` ${w}`))) all.push(r); }
  const hits = [...exact, ...all]; const books = {}; for (const h of hits) books[BOOKS[h[0]].id] = (books[BOOKS[h[0]].id] || 0) + 1;
  return { total: hits.length, books, hits: hits.slice(0, limit).map(([i, c, k]) => ({ book: BOOKS[i].id, c, v: k, ref: refText({ book: BOOKS[i], c, v: k, to: k }), text: bible(v)[i][c - 1][k - 1] })) };
}
