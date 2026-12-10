import { randomUUID } from "node:crypto";
import { aiEnabled } from "../config.js";
import { db, json, now, parse } from "../db.js";
import { HttpError, readJson } from "../http.js";
import { featureOn } from "../control.js";
import { studentBrief } from "../pipeline.js";
import * as quota from "../quota.js";
import { MARK_EXAMS, markAnswer } from "../engine/marking.js";

/*
 * v1.9 Examiner marking.
 *   GET    /api/mark          recent markings and the exam choices
 *   POST   /api/mark          { files: [data URLs], question?, exam, subject?, marks? } → the marked answer
 *   GET    /api/mark/:id      one marking
 *   DELETE /api/mark/:id
 * Each marking uses one Quick Solve from the learner's allowance (it is the same size of AI job).
 */
const DATA_URL = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/;

export const markPublic = (r, full = true) => ({
  id: r.id, question: r.question, subject: r.subject, exam: r.exam, score: r.score, total: r.total, createdAt: r.created_at,
  ...(full ? parse(r.result, {}) : { grade: parse(r.result, {}).grade || "" }),
});

/** Marks an answer for a learner and saves it. Shared with WhatsApp. */
export async function runMarking(user, { files, question = "", exam = "other", subject = "", marks = 0 }, { assertBudget }) {
  if (!aiEnabled()) throw new HttpError(400, "Marking uses the AI engine, which isn't switched on yet.");
  if (!featureOn("marking", user)) throw new HttpError(403, "Examiner marking is switched off at the moment.");
  if (!files.length) throw new HttpError(400, "Add a photo of the answer you wrote.");
  assertBudget();
  const used = quota.limited(user) ? quota.take(user, "solves") : null;
  let out;
  try {
    out = await markAnswer({ question, files, exam: Object.hasOwn(MARK_EXAMS, exam) ? exam : "other", subject, marks, student: studentBrief(user.id), userId: user.id });
  } catch (error) {
    quota.giveBack(used);
    throw new HttpError(502, "Simrah couldn't mark that just now. Check the photo is clear and try again in a moment.", { detail: error.message });
  }
  if (out.notAnswer) {
    quota.giveBack(used);
    throw new HttpError(400, out.verdict);
  }
  const id = "m_" + randomUUID();
  const { question: q, subject: s, total, score, ...rest } = out;
  db.run("INSERT INTO markings (id, user_id, question, subject, exam, score, total, result, created_at) VALUES (?,?,?,?,?,?,?,?,?)",
    id, user.id, q, s, exam, score, total, json(rest), now());
  db.run("DELETE FROM markings WHERE user_id=? AND id NOT IN (SELECT id FROM markings WHERE user_id=? ORDER BY created_at DESC LIMIT 100)", user.id, user.id);
  return db.get("SELECT * FROM markings WHERE id=?", id);
}

export function registerMarking(router, { requireUser, assertBudget }) {
  router.get("/api/mark", (ctx) => {
    const user = requireUser(ctx);
    const q = quota.limited(user) ? quota.quotaPayload(user) : null;
    return {
      ai: aiEnabled(), on: featureOn("marking", user),
      exams: Object.entries(MARK_EXAMS).map(([id, name]) => ({ id, name })),
      left: q ? q.solves.left : null, quota: q,
      recent: db.all("SELECT * FROM markings WHERE user_id=? ORDER BY created_at DESC LIMIT 30", user.id).map((r) => markPublic(r, false)),
    };
  });

  router.post("/api/mark", async (ctx) => {
    const user = requireUser(ctx);
    const b = await readJson(ctx.req, 14 * 1048576);
    const files = [];
    for (const f of (Array.isArray(b.files) ? b.files : []).slice(0, 4)) {
      const m = DATA_URL.exec(String(f));
      if (!m) throw new HttpError(400, "Send photos (JPG or PNG) or a PDF of your answer.");
      files.push({ mime: m[1], data: m[2] });
    }
    if (files.reduce((n, f) => n + f.data.length, 0) > 12 * 1048576) throw new HttpError(413, "Those photos are too large together. Use up to four clear photos.");
    const row = await runMarking(user, {
      files, question: String(b.question || "").trim().slice(0, 4000), exam: String(b.exam || "other"),
      subject: String(b.subject || "").trim().slice(0, 80), marks: Math.max(0, Math.min(100, Number(b.marks) || 0)),
    }, { assertBudget });
    return { ...markPublic(row), ...(quota.limited(user) ? { quota: quota.allowance(user).solves } : {}) };
  });

  const own = (user, id) => {
    const r = db.get("SELECT * FROM markings WHERE id=? AND user_id=?", id, user.id);
    if (!r) throw new HttpError(404, "Not found.");
    return r;
  };
  router.get("/api/mark/:id", (ctx) => markPublic(own(requireUser(ctx), ctx.params.id)));
  router.delete("/api/mark/:id", (ctx) => {
    const user = requireUser(ctx);
    db.run("DELETE FROM markings WHERE id=? AND user_id=?", ctx.params.id, user.id);
    return { ok: true };
  });
}
