import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "../config.js";
import { db, now, parse } from "../db.js";
import { HttpError, readJson } from "../http.js";
import { companyName, featureOn } from "../control.js";
import { ISLAMIC_TOPICS } from "../catalogue.js";
import { XP, awardXp } from "../study.js";
import { SUGGESTED_BOOKS } from "../data/islamic-books.js";
import { CERT_COLOURS, allCertificates, certDesign, certSamples, saveCertDesign } from "../books.js";
import { finishBook } from "../books.js";
import { enqueueUpgrade } from "../pipeline.js";
import { overBudget } from "../cost.js";
import { aiEnabled } from "../config.js";
import { adminBooks, bookPack, createBook, downloadBook, editBook, examStatus, issueExamCertificates, myCertificates, publicCertificate, stageProgress, startExam, submitExam } from "../books.js";

/*
 * v1.8 route group:
 *   /api/admin/books…            administrators add and build Islamic books (straight into the catalogue)
 *   /api/topics/:id/read         "Mark as read" for a book chapter
 *   /api/packs/:id/certificate…  the book exam, or a mock WAEC / NECO / JAMB exam, marked on the server
 *   /api/certificates, /api/cert/:code   the learner's certificates, and the public page that checks one
 */
export function registerBooks(router, { requireUser, requireAdmin, ownTopic, ownPack, adminLog, addSourceFile, deletePack }) {
  const on = (key, user) => { if (!featureOn(key, user)) throw new HttpError(404, "That part of the app is switched off."); };
  const uploadsDir = () => resolve(config.dataDir, "uploads");
  const book = (id) => { const p = bookPack(id); if (!p) throw new HttpError(404, "Book not found."); return p; };

  /* ---------- administration ---------- */

  router.get("/api/admin/books", (ctx) => {
    requireAdmin(ctx);
    const books = adminBooks();
    const have = new Set(books.map((b) => b.title.toLowerCase()));
    return { topics: ISLAMIC_TOPICS, books, suggested: SUGGESTED_BOOKS.map((s) => ({ ...s, added: have.has(s.title.toLowerCase()) })), maxMb: config.maxUploadMb };
  });

  /** A new book: its details, and (optionally) the link to download it from. */
  router.post("/api/admin/books", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const { id } = createBook(b);
    adminLog(admin, "book.create", id, b.title);
    let file = null;
    let fetchError = null;
    if (b.fetch && b.url) {
      try { file = await fetchInto(admin, book(id), b.url); } catch (e) { fetchError = e.message; db.run("UPDATE packs SET error=? WHERE id=?", `Download failed: ${e.message}`, id); }
    }
    return { id, file, fetchError };
  });

  router.patch("/api/admin/books/:id", async (ctx) => {
    requireAdmin(ctx);
    editBook(book(ctx.params.id), await readJson(ctx.req));
    return { ok: true };
  });

  /** Downloads the book from a direct link (PDF, Word or text) and adds it as the book's file. */
  router.post("/api/admin/books/:id/fetch", async (ctx) => {
    const admin = requireAdmin(ctx);
    const p = book(ctx.params.id);
    const b = await readJson(ctx.req);
    try { return await fetchInto(admin, p, b.url); } catch (e) {
      db.run("UPDATE packs SET error=? WHERE id=?", `Download failed: ${e.message}`, p.id);
      throw e;
    }
  });

  async function fetchInto(admin, p, url) {
    if (p.status === "processing") throw new HttpError(409, "Please wait until this book has finished building.");
    mkdirSync(uploadsDir(), { recursive: true, mode: 0o700 });
    const id = "s_" + randomUUID();
    const path = resolve(uploadsDir(), id);
    const { filename, size } = await downloadBook(url, path, config.maxUploadMb * 1048576);
    const r = await addSourceFile(admin, p, { id, path, size, filename });
    db.run("UPDATE packs SET error=NULL WHERE id=?", p.id);
    adminLog(admin, "book.fetch", p.id, url);
    return r;
  }

  /** v1.32.2 Finish the book: put right unreadable text, and have the remaining chapters written once, for everyone. */
  router.post("/api/admin/books/:id/finish", (ctx) => {
    const admin = requireAdmin(ctx);
    const p = book(ctx.params.id);
    if (p.status !== "ready") throw new HttpError(409, "The book is still being built.");
    const r = finishBook(p, { enqueueUpgrade, aiOn: aiEnabled() && !overBudget() });
    adminLog(admin, "book.finish", p.id, `${p.title}: ${r.repaired} chapters put right, ${r.waiting} to write`);
    return r;
  });

  /** Removes a book that was never listed, or one an administrator wants gone (copies learners added stay with them). */
  router.delete("/api/admin/books/:id", async (ctx) => {
    const admin = requireAdmin(ctx);
    const p = book(ctx.params.id);
    await deletePack(p.id);
    adminLog(admin, "book.delete", p.id, p.title);
    return { ok: true };
  });

  /** The certificate designs, sample certificates to preview them, and every certificate issued. */
  router.get("/api/admin/certificates", (ctx) => {
    requireAdmin(ctx);
    return { design: certDesign(), colours: CERT_COLOURS, samples: certSamples(), issued: allCertificates(), app: config.appName, company: companyName() };
  });

  router.put("/api/admin/certificates/design", async (ctx) => {
    const admin = requireAdmin(ctx);
    const design = saveCertDesign(await readJson(ctx.req));
    adminLog(admin, "cert.design", null, null);
    return { design };
  });

  router.post("/api/admin/certificates/:code/revoke", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const r = db.run("UPDATE certificates SET revoked=? WHERE id=?", b.undo ? 0 : 1, String(ctx.params.code).toUpperCase());
    if (!r.changes) throw new HttpError(404, "Certificate not found.");
    adminLog(admin, b.undo ? "cert.restore" : "cert.revoke", ctx.params.code, null);
    return { ok: true };
  });

  /* ---------- reading ---------- */

  /** A book chapter is finished by reading it: "Mark as read" (and "Mark as unread", to go back over it). */
  router.post("/api/topics/:id/read", async (ctx) => {
    const user = requireUser(ctx);
    const t = ownTopic(user, ctx.params.id);
    const b = await readJson(ctx.req);
    db.run("INSERT INTO topic_progress (user_id, topic_id, pack_id, last_seen_at) VALUES (?,?,?,?) ON CONFLICT(user_id, topic_id) DO UPDATE SET last_seen_at=excluded.last_seen_at", user.id, t.id, t.pack_id, now());
    if (b.unread) {
      db.run("UPDATE topic_progress SET learned_at=NULL WHERE user_id=? AND topic_id=?", user.id, t.id);
      return { read: false, xp: 0 };
    }
    const r = db.run("UPDATE topic_progress SET learned_at=? WHERE user_id=? AND topic_id=? AND learned_at IS NULL", now(), user.id, t.id);
    const xp = r.changes ? awardXp(user.id, XP.topicDone, "topic") : 0;
    const left = db.get("SELECT COUNT(*) AS n FROM topics t LEFT JOIN topic_progress tp ON tp.topic_id=t.id AND tp.user_id=? WHERE t.pack_id=? AND t.skipped=0 AND tp.learned_at IS NULL", user.id, t.pack_id).n;
    return { read: true, xp, left };
  });

  /* ---------- certificate exams ---------- */

  const examOn = (user, pack) => {
    on("certificates", user);
    if (pack.kind === "islamic") on("islamicBooks", user);
  };

  router.get("/api/packs/:id/certificate", (ctx) => {
    const user = requireUser(ctx);
    const p = ownPack(user, ctx.params.id);
    if (!featureOn("certificates", user)) return { available: false };
    return examStatus(user, p);
  });

  router.post("/api/packs/:id/certificate/start", (ctx) => {
    const user = requireUser(ctx);
    const p = ownPack(user, ctx.params.id);
    examOn(user, p);
    return startExam(user, p);
  });

  router.post("/api/packs/:id/certificate/submit", async (ctx) => {
    const user = requireUser(ctx);
    const p = ownPack(user, ctx.params.id);
    examOn(user, p);
    const b = await readJson(ctx.req);
    const r = submitExam(user, p, String(b.attemptId || ""), b.answers && typeof b.answers === "object" ? b.answers : {});
    if (r.passed) awardXp(user.id, 50, "exam");
    return r;
  });

  /* ---------- certificates ---------- */

  /** The learner's certificates, and (v1.26) how far they are towards the BECE and the WAEC, NECO and JAMB ones. */
  router.get("/api/certificates", (ctx) => {
    const user = requireUser(ctx);
    if (!featureOn("certificates", user)) return { on: false, certificates: [], school: [] };
    issueExamCertificates(user); // earned by finishing a last lesson after the mocks were passed
    const school = ["bece", "senior", "ijmb"].map((s) => stageProgress(user, s)).filter((p) => p.subjects.length || p.certificate);
    return { on: true, certificates: myCertificates(user.id), school };
  });

  /** v1.26 progress towards the BECE ("bece") or the WAEC, NECO and JAMB ("senior") certificate. */
  router.get("/api/school/certificate/:stage", (ctx) => {
    const user = requireUser(ctx);
    on("certificates", user);
    const stage = String(ctx.params.stage);
    if (!["bece", "senior", "ijmb"].includes(stage)) throw new HttpError(404, "Choose bece, senior or ijmb.");
    issueExamCertificates(user);
    return stageProgress(user, stage);
  });

  /** Anyone with the code can open a certificate and see that it is real (no sign-in). */
  router.get("/api/cert/:code", (ctx) => {
    const c = publicCertificate(ctx.params.code);
    if (!c) throw new HttpError(404, "No certificate has that code. Check it and try again.");
    const design = c.kind === "training"
      ? { kicker: c.certificateKicker || "Certificate of completion", presented: c.certificatePresented || "This certifies that", body: c.certificateBody || "has completed the learning programme", signName: c.certificateSignName || c.issuer || c.organization || "Programme issuer", signRole: c.certificateSignRole || c.organization || "", note: c.certificateNote || "", colour: CERT_COLOURS.includes(c.certificateColour) ? c.certificateColour : "teal", showScore: false, showAuthor: false }
      : certDesign()[c.kind] || certDesign().book;
    return { ...c, design, app: config.appName, company: companyName(), mine: !!ctx.user && db.get("SELECT 1 FROM certificates WHERE id=? AND user_id=?", c.id, ctx.user.id) != null, link: `${config.origin || ""}/cert/${c.id}` };
  });
}
