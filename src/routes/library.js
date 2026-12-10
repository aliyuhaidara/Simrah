// v1.51 The Library (see src/library.js).
//   GET  /api/library?q=&subject=&lang=&sort=   the Islamic books on their shelves
//   GET  /api/library/:id                       one book: its catalogue record, contents and related books
//   GET  /api/library/:id/passage?topic=         up to 25 attributed words from that book chapter for a share card
//   GET  /api/admin/library                     the register: every book, what it is missing, likely duplicates
//   PUT  /api/admin/library/:pack               a record's details;  POST /api/admin/library/:pack/shelve { on } withdraw or return it
//   GET  /api/admin/library/register.csv        the register as a spreadsheet
//   GET  /api/admin/library/courses             v1.52 the register of courses; PUT …/courses/:id { callNo, notes }; POST …/courses/:id/shelve { on }; GET …/courses.csv
//   POST /api/admin/library/fill                Simrah fills in blank details from each book (in the background)
import { featureOn } from "../control.js";
import { HttpError, readJson, securityHeaders, serveStatic } from "../http.js";
import { gunzipSync } from "node:zlib";
import { relative } from "node:path";
import { Readable } from "node:stream";
import { config } from "../config.js";
import { readProfile, seesIslamic } from "../engine/profile.js";
import { adminCourseRegister, adminLibrary, adminTextBooks, bulkReviewTextBooks, courseRegisterCsv, importTextBookPackage, importTextBookPdf, libraryBook, libraryBooks, libraryPassage, registerCsv, saveCourseRecord, saveRecord, searchIslamicBookSections, searchTextBookSections, searchTextBooks, setCourseShelved, setShelved, startFill, textBookDetail, textBookExport, textBookOpenStaxPdfSource, textBookPdfFile, textBookProgress, textBookSection, updateTextBook } from "../library.js";

async function readBookPackage(req) {
  const type = String(req.headers["content-type"] || "").toLowerCase();
  if (type.includes("application/json")) return readJson(req, 40 * 1048576);
  if (!/(application\/gzip|application\/x-gzip)/.test(type)) throw new HttpError(415, "Upload a JSON or gzip-compressed JSON package.");
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 16 * 1048576) throw new HttpError(413, "The compressed book package is too large (16 MB maximum).");
    chunks.push(chunk);
  }
  let decoded;
  try { decoded = gunzipSync(Buffer.concat(chunks), { maxOutputLength: 40 * 1048576 }); }
  catch { throw new HttpError(400, "That .json.gz file isn't a valid gzip-compressed JSON package."); }
  let body;
  try { body = JSON.parse(decoded.toString("utf8") || "{}"); }
  catch { throw new HttpError(400, "That .json.gz file doesn't contain valid JSON."); }
  if (body === null || typeof body !== "object") throw new HttpError(400, "Invalid book package JSON.");
  return body;
}

async function readBookPdf(req) {
  const type = String(req.headers["content-type"] || "").toLowerCase();
  if (!type.includes("application/octet-stream") && !type.includes("application/pdf")) throw new HttpError(415, "Upload one PDF file.");
  const max = 30 * 1048576;
  if (Number(req.headers["content-length"] || 0) > max) throw new HttpError(413, "PDF books must be 30 MB or smaller.");
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > max) throw new HttpError(413, "PDF books must be 30 MB or smaller.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function registerLibrary(router, { requireUser, requireAdmin, adminLog }) {
  const reader = (ctx) => {
    const user = requireUser(ctx);
    if (user.role === "admin") return user;
    if (!featureOn("islamicBooks", user)) throw new HttpError(403, "The Islamic books are switched off at the moment.");
    if (!seesIslamic(readProfile(user), user.role)) throw new HttpError(403, "The Library is for learners who chose Islam in their profile. You can change it in Me → Edit profile.");
    return user;
  };
  const sp = (ctx, k) => ctx.url.searchParams.get(k) || "";
  // General reading shelves are open to every learner; the Deen course library below keeps its faith preference gate.
  router.get("/api/library/books", (ctx) => searchTextBooks(requireUser(ctx), { q: sp(ctx, "q"), category: sp(ctx, "category"), subcategory: sp(ctx, "subcategory") }));
  router.get("/api/library/books/:id/search", (ctx) => searchTextBookSections(requireUser(ctx), ctx.params.id, sp(ctx, "q")));
  router.get("/api/library/books/:id/export", (ctx) => textBookExport(requireUser(ctx), ctx.params.id));
  router.get("/api/library/books/:id/pdf", (ctx) => {
    const user = requireUser(ctx);
    const file = textBookPdfFile(user, ctx.params.id);
    if (!serveStatic(ctx.req, ctx.res, config.dataDir, relative(config.dataDir, file), { contentType: "application/pdf", cacheControl: "private, max-age=3600", frameable: true })) throw new HttpError(404, "That PDF isn't available.");
  });
  router.get("/api/library/books/:id/openstax-pdf", async (ctx) => {
    const user = requireUser(ctx);
    const source = textBookOpenStaxPdfSource(user, ctx.params.id);
    const range = String(ctx.req.headers.range || "");
    if (range && !/^bytes=\d*-\d*$/.test(range)) throw new HttpError(416, "The PDF reader requested an unsupported byte range.");
    const headers = { Accept: "application/pdf,*/*", "Accept-Encoding": "identity", "User-Agent": "LearnWithSimrah/1.68 OpenStaxReader" };
    if (range) headers.Range = range;
    if (ctx.req.headers["if-range"]) headers["If-Range"] = String(ctx.req.headers["if-range"]).slice(0, 200);
    let upstream;
    const signal = AbortSignal.timeout(45_000);
    try {
      upstream = await fetch(source, { headers, redirect: "manual", signal });
      for (let i = 0; i < 3 && upstream.status >= 300 && upstream.status < 400; i++) {
        const location = upstream.headers.get("location");
        if (!location) break;
        const next = new URL(location, source);
        if (next.protocol !== "https:" || next.hostname !== "assets.openstax.org") throw new HttpError(502, "OpenStax redirected this PDF to an unsupported address. Open the official book page instead.");
        upstream = await fetch(next, { headers, redirect: "manual", signal });
      }
    } catch (error) {
      if (error instanceof HttpError) throw error;
      throw new HttpError(502, "OpenStax couldn't provide the PDF just now. Retry, or open the official book page.");
    }
    if (![200, 206, 416].includes(upstream.status)) throw new HttpError(502, "OpenStax couldn't provide the PDF just now. Retry, or open the official book page.");
    const upstreamType = String(upstream.headers.get("content-type") || "").toLowerCase();
    if (upstream.status !== 416 && !upstreamType.includes("application/pdf") && !upstreamType.includes("application/octet-stream")) throw new HttpError(502, "OpenStax returned a page instead of a PDF. Open the official book page instead.");
    const responseHeaders = {
      ...securityHeaders(ctx.req),
      "Content-Type": "application/pdf",
      "Content-Disposition": "inline; filename=\"openstax-book.pdf\"",
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "frame-ancestors 'self'",
      "X-Frame-Options": "SAMEORIGIN",
    };
    for (const name of ["content-length", "content-range", "accept-ranges", "last-modified", "etag"]) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders[name.replace(/(^|-)([a-z])/g, (_m, dash, letter) => `${dash}${letter.toUpperCase()}`)] = value;
    }
    ctx.res.writeHead(upstream.status, responseHeaders);
    if (!upstream.body || upstream.status === 416) { ctx.res.end(); return; }
    Readable.fromWeb(upstream.body).on("error", () => ctx.res.destroy()).pipe(ctx.res);
  });
  router.get("/api/library/books/:id", (ctx) => textBookDetail(requireUser(ctx), ctx.params.id));
  router.get("/api/library/books/:id/sections/:sid", (ctx) => textBookSection(requireUser(ctx), ctx.params.id, ctx.params.sid));
  router.post("/api/library/books/:id/sections/:sid/read", (ctx) => textBookProgress(requireUser(ctx), ctx.params.id, ctx.params.sid));
  router.get("/api/admin/library/books", (ctx) => { requireAdmin(ctx); return adminTextBooks(); });
  router.put("/api/admin/library/books/pdf", async (ctx) => {
    const admin = requireAdmin(ctx);
    const q = ctx.url.searchParams;
    const out = importTextBookPdf({
      title: q.get("title"), author: q.get("author"), category: q.get("category"), subcategory: q.get("subcategory"),
      language: q.get("language"), description: q.get("description"), sourceUrl: q.get("sourceUrl"), sourceName: q.get("sourceName"),
      license: q.get("license"), attribution: q.get("attribution"), rightsNote: q.get("rightsNote"),
    }, await readBookPdf(ctx.req));
    adminLog(admin, "library-books", out.packageId, `PDF uploaded for review: ${out.title} (${Math.ceil(out.pdfBytes / 1048576)} MB)`);
    return out;
  });
  router.get("/api/admin/library/books/:id/pdf", (ctx) => {
    const admin = requireAdmin(ctx);
    const file = textBookPdfFile(admin, ctx.params.id, { admin: true });
    if (!serveStatic(ctx.req, ctx.res, config.dataDir, relative(config.dataDir, file), { contentType: "application/pdf", cacheControl: "private, no-store", frameable: true })) throw new HttpError(404, "That PDF isn't available.");
  });
  router.post("/api/admin/library/books/import", async (ctx) => {
    const admin = requireAdmin(ctx);
    const out = importTextBookPackage(await readBookPackage(ctx.req));
    adminLog(admin, "library-books", out.packageId, `${out.imported} books imported for rights and category review`);
    return out;
  });
  router.post("/api/admin/library/books/bulk", async (ctx) => {
    const admin = requireAdmin(ctx);
    const body = await readJson(ctx.req);
    const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
    const out = bulkReviewTextBooks(input);
    const statusLabel = { review: "Needs review", listed: "On the shelves", hidden: "Hidden" }[out.status] || out.status;
    const verb = input.action === "approve" ? `${out.approved} books approved` : input.action === "set-status" ? `${out.updated} books set to ${statusLabel}` : `${out.updated} books marked for review`;
    adminLog(admin, "library-books", "bulk", `${verb}; ${out.attested || 0} rights/reader-link checks attested; ${out.skipped.length} skipped`);
    return out;
  });
  router.patch("/api/admin/library/books/:id", async (ctx) => {
    const admin = requireAdmin(ctx);
    const out = updateTextBook(ctx.params.id, await readJson(ctx.req));
    adminLog(admin, "library-books", ctx.params.id, `Book set to ${out.status} · ${out.category}/${out.subcategory}`);
    return { book: out };
  });
  router.get("/api/library", (ctx) => libraryBooks(reader(ctx), { q: sp(ctx, "q"), subject: sp(ctx, "subject"), lang: sp(ctx, "lang"), sort: sp(ctx, "sort") || "title" }));
  router.get("/api/admin/library", (ctx) => { requireAdmin(ctx); return adminLibrary(); });
  router.get("/api/admin/library/register.csv", (ctx) => {
    requireAdmin(ctx);
    const body = Buffer.from("﻿" + registerCsv(), "utf8");
    ctx.res.writeHead(200, { ...securityHeaders(ctx.req), "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="library-register-${new Date().toISOString().slice(0, 10)}.csv"`, "Content-Length": body.length, "Cache-Control": "no-store" });
    ctx.res.end(body);
  });
  // v1.52 the register of courses (the rest of the Library).
  router.get("/api/admin/library/courses", (ctx) => { requireAdmin(ctx); return adminCourseRegister(); });
  router.get("/api/admin/library/courses.csv", (ctx) => {
    requireAdmin(ctx);
    const body = Buffer.from("\uFEFF" + courseRegisterCsv(), "utf8");
    ctx.res.writeHead(200, { ...securityHeaders(ctx.req), "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="library-courses-${new Date().toISOString().slice(0, 10)}.csv"`, "Content-Length": body.length, "Cache-Control": "no-store" });
    ctx.res.end(body);
  });
  router.put("/api/admin/library/courses/:id", async (ctx) => {
    const admin = requireAdmin(ctx);
    const out = saveCourseRecord(ctx.params.id, await readJson(ctx.req));
    adminLog(admin, "library", ctx.params.id, `Record ${out.accession} updated`);
    return { course: out };
  });
  router.post("/api/admin/library/courses/:id/shelve", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const out = setCourseShelved(ctx.params.id, b.on !== false);
    adminLog(admin, "library", ctx.params.id, b.on !== false ? "Returned to the shelves" : "Withdrawn");
    return out;
  });
  router.post("/api/admin/library/fill", (ctx) => {
    const admin = requireAdmin(ctx);
    adminLog(admin, "library", "", "Simrah fills in the register");
    return startFill(admin);
  });
  router.put("/api/admin/library/:pack", async (ctx) => {
    const admin = requireAdmin(ctx);
    const out = saveRecord(ctx.params.pack, await readJson(ctx.req));
    adminLog(admin, "library", ctx.params.pack, `Record ${out.accession} updated`);
    return { book: out };
  });
  router.post("/api/admin/library/:pack/shelve", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const out = setShelved(ctx.params.pack, b.on !== false);
    adminLog(admin, "library", ctx.params.pack, b.on !== false ? "Returned to the shelves" : "Withdrawn");
    return out;
  });
  router.get("/api/library/:id/sections", (ctx) => searchIslamicBookSections(reader(ctx), ctx.params.id, sp(ctx, "q")));
  router.get("/api/library/:id/passage", (ctx) => libraryPassage(reader(ctx), ctx.params.id, sp(ctx, "topic")));
  router.get("/api/library/:id", (ctx) => libraryBook(reader(ctx), ctx.params.id));
}
