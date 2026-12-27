import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { aiEnabled, config } from "../config.js";
import { featureOn } from "../control.js";
import { db, json, now, parse } from "../db.js";
import { HttpError, readJson } from "../http.js";
import { assertCanAsk } from "../plans.js";
import * as quota from "../quota.js";
import { futureEligible } from "../future.js";
import { helperList, isLawHelper, runHelper } from "../helpers.js";
import { LinkError, linkDocument, linkFilename, readLink } from "../links.js";
import { askNotes } from "../engine/notes.js";

/*
 * v1.15 routes: Simrah Helpers, Link to lesson and Ask my notes.
 *   GET  /api/helpers              the helpers this learner can open, by area
 *   POST /api/helpers/:kind        { text, extra } → { name, sections }
 *   GET  /api/law/helpers          v1.30 the legal helpers, now inside Simrah Law (document decoder, legal letter)
 *   POST /api/packs/:id/link       { url } → the link's text added to the course as a file, ready to build
 *   GET  /api/notes                courses that can be searched, and the last few questions
 *   POST /api/notes                { question, packId? } → { found, content, sources }
 */
const NOTES = "_notes";

export function registerLife(router, { requireUser, editablePack, assertBudget, addSourceFile }) {
  const on = (key, user, what) => { if (!featureOn(key, user)) throw new HttpError(403, `${what} is switched off at the moment.`); };
  const aiCall = async (fn) => {
    try { return await fn(); } catch (e) {
      if (e instanceof HttpError) throw e;
      if (e.status) throw new HttpError(e.status, e.message);
      throw new HttpError(502, "Simrah couldn't write that just now. Please try again in a moment.", { detail: e.message });
    }
  };

  /* ---------- Simrah Helpers ---------- */
  // v1.30: the legal helpers moved into Simrah Law, so they follow the Law switch, not the Helpers one.
  const helperUser = (ctx, law = false) => {
    const user = requireUser(ctx);
    if (law) on("law", user, "Simrah Law"); else on("helpers", user, "Simrah Helpers");
    if (!futureEligible(user)) throw new HttpError(403, "Finish your study profile first (Profile → Edit profile), so Simrah knows who she's helping.");
    return user;
  };
  router.get("/api/helpers", (ctx) => ({ ai: aiEnabled(), areas: helperList(helperUser(ctx)).filter((a) => a.id !== "law") }));
  router.get("/api/law/helpers", (ctx) => ({ ai: aiEnabled(), helpers: helperList(helperUser(ctx, true)).find((a) => a.id === "law")?.helpers || [] }));
  router.post("/api/helpers/:kind", async (ctx) => {
    const user = helperUser(ctx, isLawHelper(ctx.params.kind));
    if (!aiEnabled()) throw new HttpError(400, "The helpers use the AI engine, which isn't switched on yet.");
    const b = await readJson(ctx.req);
    return aiCall(() => runHelper(user, ctx.params.kind, b, { assertBudget }));
  });

  /* ---------- Link to lesson ---------- */
  router.post("/api/packs/:id/link", async (ctx) => {
    const user = requireUser(ctx);
    on("links", user, "Building from a link");
    const p = editablePack(user, ctx.params.id);
    if (p.status === "processing") throw new HttpError(409, "Please wait until this course has finished preparing.");
    quota.assertAvailable(user, "courses");
    if (db.get("SELECT COUNT(*) AS n FROM sources WHERE pack_id=?", p.id).n >= 30) throw new HttpError(400, "A course can hold up to 30 files.");
    const b = await readJson(ctx.req);
    let r;
    try { r = await readLink(b.url); } catch (e) {
      if (e instanceof LinkError) throw new HttpError(e.status, e.message);
      throw e;
    }
    mkdirSync(resolve(config.dataDir, "uploads"), { recursive: true, mode: 0o700 });
    const id = "s_" + randomUUID();
    const path = resolve(config.dataDir, "uploads", id);
    const body = r.kind === "pdf" ? r.pdf : Buffer.from(linkDocument(r), "utf8");
    writeFileSync(path, body, { mode: 0o600 });
    const added = await addSourceFile(user, p, { id, path, size: body.length, filename: linkFilename(r, r.kind === "pdf" ? ".pdf" : ".txt") });
    // A course nobody named takes the article's or video's title (the build may still improve on it).
    if (p.title_auto && r.title) db.run("UPDATE packs SET title=?, updated_at=? WHERE id=? AND title_auto=1", String(r.title).slice(0, 100), now(), p.id);
    return { ...added, from: r.kind, title: r.title, url: r.url };
  });

  /* ---------- Ask my notes ---------- */
  const notesUser = (ctx) => { const user = requireUser(ctx); on("askNotes", user, "Ask my notes"); return user; };
  const notesTopics = (userId, packId) => db.all(
    `SELECT t.id, t.title, t.source_text, p.id AS pack_id, p.title AS pack_title FROM topics t JOIN packs p ON p.id=t.pack_id
      WHERE p.user_id=? AND p.status='ready' AND t.skipped=0 ${packId ? "AND p.id=?" : ""} ORDER BY p.updated_at DESC, t.ord LIMIT 800`,
    ...(packId ? [userId, packId] : [userId]),
  ).map((t) => ({ id: t.id, title: t.title, packId: t.pack_id, packTitle: t.pack_title, paragraphs: String(t.source_text || "").split("\n\n") }));
  router.get("/api/notes", (ctx) => {
    const user = notesUser(ctx);
    const courses = db.all("SELECT p.id, p.title, (SELECT COUNT(*) FROM topics t WHERE t.pack_id=p.id AND t.skipped=0) AS lessons FROM packs p WHERE p.user_id=? AND p.status='ready' ORDER BY p.updated_at DESC", user.id).filter((c) => c.lessons);
    const rows = db.all("SELECT role, content, citations, created_at FROM tutor_messages WHERE user_id=? AND pack_id=? ORDER BY id DESC LIMIT 12", user.id, NOTES).reverse();
    const recent = [];
    for (const m of rows) {
      if (m.role === "user") recent.push({ question: m.content, at: m.created_at, answer: null });
      else if (recent.length) Object.assign(recent[recent.length - 1], { answer: m.content, ...(parse(m.citations, {}) || {}) });
    }
    return { ai: aiEnabled(), courses, recent: recent.filter((x) => x.answer !== null).reverse().slice(0, 5) };
  });
  router.post("/api/notes", async (ctx) => {
    const user = notesUser(ctx);
    const b = await readJson(ctx.req);
    const question = String(b.question || "").trim().slice(0, 500);
    if (question.length < 3) throw new HttpError(400, "Type your question.");
    const packId = b.packId ? db.get("SELECT id FROM packs WHERE id=? AND user_id=?", String(b.packId), user.id)?.id : null;
    if (b.packId && !packId) throw new HttpError(404, "Course not found.");
    const topics = notesTopics(user.id, packId);
    if (!topics.length) throw new HttpError(400, "You don't have any finished courses yet. Add one from your files, a link or the Library, then ask away.");
    const useAi = aiEnabled() && featureOn("tutor", user);
    if (useAi) { assertCanAsk(user); assertBudget(); }
    let r;
    try { r = await askNotes({ question, topics, useAi, userId: user.id }); } catch {
      r = await askNotes({ question, topics, useAi: false, userId: user.id }); // AI hiccup: quote the notes instead
    }
    if (r.ai) quota.noteAsk(user.id);
    db.run("INSERT INTO tutor_messages (user_id, pack_id, role, content, created_at) VALUES (?,?,?,?,?)", user.id, NOTES, "user", question, now());
    db.run("INSERT INTO tutor_messages (user_id, pack_id, role, content, citations, created_at) VALUES (?,?,?,?,?,?)", user.id, NOTES, "assistant", r.content, json({ found: r.found, sources: r.sources }), now());
    return r;
  });
}
