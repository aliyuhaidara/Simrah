// v2.24 The Islamic Library (src/deenLibrary.js).
//   GET /api/deen/library                    every shelf, with its books and a few videos
//   GET /api/deen/library/search?q=          books, hadith chapters and videos that match
//   GET /api/deen/library/for?q=&subject=    what a Deen Academy lesson should point to
//   GET /api/deen/library/topic/:id          a topic book: its chapters from every collection
//   GET /api/deen/library/tafsir/:book       a tafsir's surah list
//   GET /api/deen/library/tafsir/:book/:n    one surah of a tafsir
//   GET /api/deen/library/shelf/:id          one shelf in full, with every video of the subject
import { featureOn } from "../control.js";
import { HttpError } from "../http.js";
import { readProfile, seesIslamic } from "../engine/profile.js";
import { libraryFor, libraryOverview, librarySearch, libraryShelf, tafsirBook, tafsirSurah, topicBook } from "../deenLibrary.js";

export function registerDeenLibrary(router, { requireUser }) {
  const reader = (ctx) => {
    const user = requireUser(ctx);
    if (user.role === "admin") return user;
    if (!featureOn("myDeen", user)) throw new HttpError(403, "My Deen is switched off at the moment.");
    if (!seesIslamic(readProfile(user), user.role)) throw new HttpError(403, "The Islamic Library is part of My Deen, for learners who chose Islam in their profile.");
    return user;
  };
  router.get("/api/deen/library", (ctx) => libraryOverview(reader(ctx)));
  router.get("/api/deen/library/search", (ctx) => librarySearch(reader(ctx), String(ctx.url.searchParams.get("q") || "").slice(0, 120)));
  router.get("/api/deen/library/for", (ctx) => { reader(ctx); return libraryFor({ q: String(ctx.url.searchParams.get("q") || "").slice(0, 200), subject: String(ctx.url.searchParams.get("subject") || "").slice(0, 40) }); });
  router.get("/api/deen/library/topic/:id", (ctx) => { reader(ctx); return topicBook(ctx.params.id); });
  router.get("/api/deen/library/tafsir/:book", (ctx) => { reader(ctx); return tafsirBook(ctx.params.book); });
  router.get("/api/deen/library/tafsir/:book/:n", async (ctx) => { reader(ctx); ctx.res.setHeader("Cache-Control", "private, max-age=604800"); return tafsirSurah(ctx.params.book, ctx.params.n); });
  router.get("/api/deen/library/shelf/:id", (ctx) => libraryShelf(reader(ctx), ctx.params.id));
}
