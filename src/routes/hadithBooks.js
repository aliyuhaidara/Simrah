// v1.46 Sahih al-Bukhari and Sahih Muslim, complete (src/hadithBooks.js).
//   GET  /api/deen/books                          both books: how many hadith, their books (chapters), the learner's reading
//   GET  /api/deen/books/search?q=&col=           search the English (or the Arabic), or a number like 1903 or 8a
//   GET  /api/deen/books/:col                     one collection's books (chapters)
//   GET  /api/deen/books/:col/h/:ref              one hadith by its citation
//   GET  /api/deen/books/:col/:n?page=            one book (chapter), 20 hadith a page
//   POST /api/deen/books/:col/:n/read             { read: true|false } Deen Academy's reading progress
//   GET  /api/admin/hadith-books                  loaded or not, and the download's progress
//   POST /api/admin/hadith-books/load             the server downloads both books itself (about 26 MB)
//   PUT  /api/admin/hadith-books/upload           or the administrator uploads simrah-hadith-books.json.gz
import { readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "../config.js";
import { featureOn } from "../control.js";
import { HttpError, readJson, saveBody } from "../http.js";
import { readProfile, seesIslamic } from "../engine/profile.js";
import { booksStatus, chapterHadith, chapters, hadithByRef, importBundle, loadFromWeb, markChapterRead, readingProgress, searchBooks, translateHadith } from "../hadithBooks.js";
import { AiError, complete } from "../engine/ai.js";

export function registerHadithBooks(router, { requireUser, requireAdmin, adminLog }) {
  const reader = (ctx) => {
    const user = requireUser(ctx);
    if (user.role === "admin") return user;
    if (!featureOn("myDeen", user)) throw new HttpError(403, "My Deen is switched off at the moment.");
    if (!seesIslamic(readProfile(user), user.role)) throw new HttpError(403, "My Deen is for learners who chose Islam in their profile. You can change it in Me → Edit profile.");
    return user;
  };
  const loaded = () => { const s = booksStatus(); if (!s.books.some((b) => b.hadith)) throw new HttpError(404, "The hadith books aren't loaded yet. An administrator loads them in Administration → My Deen."); return s; };

  router.get("/api/deen/books", (ctx) => { const user = reader(ctx); const s = booksStatus(); return { loaded: s.loaded, books: s.books, reading: readingProgress(user.id) }; });
  router.get("/api/deen/books/search", (ctx) => { reader(ctx); loaded(); return searchBooks(ctx.url.searchParams.get("q"), { col: ctx.url.searchParams.get("col") || "" }); });
  router.get("/api/deen/books/:col", (ctx) => { const user = reader(ctx); loaded(); return { ...chapters(ctx.params.col), reading: readingProgress(user.id) }; });
  router.get("/api/deen/books/:col/h/:ref", (ctx) => {
    reader(ctx); loaded();
    const x = hadithByRef(ctx.params.col, decodeURIComponent(ctx.params.ref));
    if (!x) throw new HttpError(404, "There's no hadith with that number in this book.");
    return { hadith: x };
  });
  // v2.25 the full Arabic in English, made once and kept for everyone (a learner may ask for 40 a day).
  const asked = new Map();
  router.post("/api/deen/books/:col/h/:ref/translate", async (ctx) => {
    const user = reader(ctx); loaded();
    const day = new Date().toISOString().slice(0, 10), key = `${user.id}:${day}`, n = asked.get(key) || 0;
    if (n >= 40 && user.role !== "admin") throw new HttpError(429, "That's enough translations for today. More tomorrow, in sha Allah.");
    if (asked.size > 5000) asked.clear();
    try {
      const out = await translateHadith(ctx.params.col, decodeURIComponent(ctx.params.ref), (o) => complete({ ...o, userId: user.id }));
      if (!out.saved) asked.set(key, n + 1);
      return out;
    } catch (e) {
      if (e instanceof HttpError) throw e;
      if (e instanceof AiError) throw new HttpError(503, `Simrah can't translate right now: ${e.message}`);
      console.warn("[hadith translate]", e?.message || e);
      throw new HttpError(503, "Simrah can't translate right now. Please try again later.");
    }
  });
  router.get("/api/deen/books/:col/:n", (ctx) => {
    const user = reader(ctx); loaded();
    const r = chapterHadith(ctx.params.col, ctx.params.n, { page: ctx.url.searchParams.get("page") });
    return { ...r, read: !!readingProgress(user.id).read[`${r.collection.id}:${r.chapter.n}`] };
  });
  router.post("/api/deen/books/:col/:n/read", async (ctx) => {
    const user = reader(ctx);
    const b = await readJson(ctx.req);
    return markChapterRead(user.id, ctx.params.col, ctx.params.n, b.read !== false);
  });

  router.get("/api/admin/hadith-books", (ctx) => { requireAdmin(ctx); return booksStatus(); });
  router.post("/api/admin/hadith-books/load", async (ctx) => {
    const admin = requireAdmin(ctx);
    // v2.22 { cols: ["abudawud", ...] } chooses books; without it every book not loaded yet is downloaded.
    const b = await readJson(ctx.req).catch(() => ({}));
    const job = loadFromWeb(Array.isArray(b?.cols) ? b.cols : null);
    adminLog(admin, "hadith-books", "load", Array.isArray(b?.cols) && b.cols.length ? `Downloading ${b.cols.join(", ")}` : "Downloading every hadith book not loaded yet");
    return { ...booksStatus(), job };
  });
  router.put("/api/admin/hadith-books/upload", async (ctx) => {
    const admin = requireAdmin(ctx);
    const path = resolve(config.dataDir, `hadith-upload-${Date.now()}.tmp`);
    try {
      await saveBody(ctx.req, path, 40 * 1048576);
      const out = importBundle(readFileSync(path));
      adminLog(admin, "hadith-books", "upload", Object.entries(out).map(([k, n]) => `${k} ${n}`).join(", "));
      return { imported: out, ...booksStatus() };
    } finally { rmSync(path, { force: true }); }
  });
}
