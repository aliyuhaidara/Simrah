import { randomUUID } from "node:crypto";
import { closeSync, mkdirSync, openSync, readSync } from "node:fs";
import { readFile, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { aiEnabled, config, webSearchEnabled } from "../config.js";
import { featureOn } from "../control.js";
import { db, json, now, parse } from "../db.js";
import { HttpError, readJson, saveBody } from "../http.js";
import { assertCanAsk } from "../plans.js";
import * as quota from "../quota.js";
import { persona } from "../future.js";
import { readScannedPdf } from "../engine/ai.js";
import { blocksToText, detectKind, extractDocument, textToBlocks } from "../extract/index.js";
import { LinkError, readLink } from "../links.js";
import { LAW_HISTORY, STATES, addLawText, askLaw, lawAnswerText, lawLibrary, likelyLaws, readLawText, removeLawText } from "../law.js";
import { LAWS } from "../data/nigerian-laws.js";

/*
 * v1.20 Simrah Law (see src/law.js).
 *   GET    /api/law                       the library by area, states, recent questions
 *   POST   /api/law/ask                   { question, history?, state? } → the answer
 *   GET    /api/law/texts/:id             ?q=&from= → sections of one law, to read and search
 *   GET    /api/admin/law                 the library with what's loaded
 *   PUT    /api/admin/law/:lawId/file     raw file body (?name=&title=) → the text added
 *   POST   /api/admin/law/:lawId/link     { url, title? } → the text added
 *   POST   /api/admin/law/:lawId/text     { text, title? } → the text added
 *   DELETE /api/admin/law/texts/:id
 */
export function registerLaw(router, { requireUser, requireAdmin, adminLog, assertBudget }) {
  const lawUser = (ctx) => {
    const user = requireUser(ctx);
    if (!featureOn("law", user)) throw new HttpError(403, "Simrah Law is switched off at the moment.");
    return user;
  };
  const recent = (userId) => {
    const rows = db.all("SELECT id, role, content, citations, created_at FROM tutor_messages WHERE user_id=? AND pack_id=? ORDER BY id DESC LIMIT 10", userId, LAW_HISTORY).reverse();
    const out = [];
    for (const m of rows) {
      if (m.role === "user") out.push({ id: m.id, question: m.content, at: m.created_at, answer: null }); // v1.21: the id lets the learner delete it
      else if (out.length) out[out.length - 1].answer = parse(m.citations, null);
    }
    return out.filter((x) => x.answer).reverse().slice(0, 5);
  };

  router.get("/api/law", (ctx) => {
    const user = lawUser(ctx);
    return { ai: aiEnabled(), web: webSearchEnabled(), states: STATES, ...lawLibrary(), recent: recent(user.id) };
  });

  router.post("/api/law/ask", async (ctx) => {
    const user = lawUser(ctx);
    const b = await readJson(ctx.req);
    const question = String(b.question || "").trim().slice(0, 1200);
    if (question.length < 8) throw new HttpError(400, "Tell Simrah a little more: what happened, or what you want to know.");
    const history = (Array.isArray(b.history) ? b.history : []).slice(-3).map((h) => ({ q: String(h?.q || "").slice(0, 400), a: String(h?.a || "").slice(0, 600) }));
    const useAi = aiEnabled();
    if (useAi) { assertCanAsk(user); assertBudget(); }
    let who = "";
    try { who = persona(user).label; } catch { /* no profile yet */ }
    let r;
    try {
      r = await askLaw(user, { question, history, state: String(b.state || ""), web: webSearchEnabled(), who, useAi });
    } catch (e) {
      if (e.status) throw new HttpError(e.status, e.message);
      r = await askLaw(user, { question, history, state: String(b.state || ""), useAi: false }); // AI hiccup: the laws and sections instead
      r.hiccup = true;
    }
    if (r.ai) quota.noteAsk(user.id);
    db.run("INSERT INTO tutor_messages (user_id, pack_id, role, content, created_at) VALUES (?,?,?,?,?)", user.id, LAW_HISTORY, "user", question, now());
    db.run("INSERT INTO tutor_messages (user_id, pack_id, role, content, citations, created_at) VALUES (?,?,?,?,?,?)", user.id, LAW_HISTORY, "assistant", lawAnswerText(r), json(r), now());
    return r;
  });

  router.get("/api/law/texts/:id", (ctx) => {
    lawUser(ctx);
    const p = ctx.url.searchParams;
    const r = readLawText(ctx.params.id, { q: p.get("q") || "", from: Number(p.get("from")) || 0 });
    if (!r) throw new HttpError(404, "That law isn't in the library any more.");
    return r;
  });

  /* ---------- administrators: the law library ---------- */
  router.get("/api/admin/law", (ctx) => {
    requireAdmin(ctx);
    return { ai: aiEnabled(), ...lawLibrary(), laws: LAWS.map((l) => ({ id: l.id, name: l.name })) };
  });

  const added = (admin, r, how) => { adminLog(admin, "law-text", r.id, `${r.title} · ${how} · ${r.sections} sections`); return r; };
  const fail = (e) => { throw e.status ? new HttpError(e.status, e.message) : e; };

  /** Reads an uploaded or downloaded file into plain text: PDF (scans with the AI), Word, PowerPoint or text. */
  async function fileText(path, filename, adminId) {
    const head = Buffer.alloc(16);
    const fd = openSync(path, "r");
    readSync(fd, head, 0, 16, 0);
    closeSync(fd);
    const kind = detectKind(filename, head)?.kind;
    const buf = await readFile(path);
    if (!["pdf", "docx", "pptx", "text"].includes(kind)) throw new HttpError(415, "Use a PDF, a Word file (.docx) or a text file. For photos of pages, make them into one PDF first.");
    const result = await extractDocument(kind, buf);
    if (kind === "pdf" && result.scanned) {
      if (!aiEnabled()) throw new HttpError(400, "This PDF is a scan (pictures of pages). Scans are read by the AI, which isn't switched on. Find a PDF with selectable text if you can.");
      return blocksToText(textToBlocks(await readScannedPdf(buf, result.pages, adminId, null, { maxPages: Infinity })).blocks);
    }
    return blocksToText(result.blocks || []);
  }

  router.put("/api/admin/law/:lawId/file", async (ctx) => {
    const admin = requireAdmin(ctx);
    const dir = resolve(config.dataDir, "uploads");
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const path = resolve(dir, "law_" + randomUUID());
    try {
      await saveBody(ctx.req, path, Math.max(config.maxUploadMb, 60) * 1048576);
      const name = String(ctx.url.searchParams.get("name") || "law.pdf").slice(0, 180);
      const text = await fileText(path, name, admin.id);
      const r = (() => { try { return addLawText({ lawId: ctx.params.lawId, title: ctx.url.searchParams.get("title") || "", text, source: name, by: admin.id }); } catch (e) { return fail(e); } })();
      return added(admin, r, "file");
    } finally {
      await rm(path, { force: true });
    }
  });

  router.post("/api/admin/law/:lawId/link", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    let link;
    try { link = await readLink(b.url); } catch (e) {
      if (e instanceof LinkError) throw new HttpError(e.status, e.message);
      throw e;
    }
    let text = link.text || "";
    if (link.kind === "pdf") {
      const dir = resolve(config.dataDir, "uploads");
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      const path = resolve(dir, "law_" + randomUUID());
      const { writeFile } = await import("node:fs/promises");
      await writeFile(path, link.pdf, { mode: 0o600 });
      try { text = await fileText(path, "law.pdf", admin.id); } finally { await rm(path, { force: true }); }
    }
    try { return added(admin, addLawText({ lawId: ctx.params.lawId, title: b.title || "", text, source: link.url, by: admin.id }), "link"); } catch (e) { return fail(e); }
  });

  router.post("/api/admin/law/:lawId/text", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req, 8 * 1048576);
    try { return added(admin, addLawText({ lawId: ctx.params.lawId, title: b.title || "", text: String(b.text || ""), source: "pasted", by: admin.id }), "pasted"); } catch (e) { return fail(e); }
  });

  router.delete("/api/admin/law/texts/:id", (ctx) => {
    const admin = requireAdmin(ctx);
    const row = db.get("SELECT title FROM law_texts WHERE id=?", ctx.params.id);
    if (!row || !removeLawText(ctx.params.id)) throw new HttpError(404, "Not found.");
    adminLog(admin, "law-text-removed", ctx.params.id, row.title);
    return { ok: true };
  });

  // For Simrah's chat: which laws a question touches (no AI).
  router.get("/api/law/which", (ctx) => {
    lawUser(ctx);
    return { laws: likelyLaws(ctx.url.searchParams.get("q") || "").map((l) => ({ id: l.id, name: l.name, about: l.about })) };
  });
}
