import { randomUUID } from "node:crypto";
import { aiEnabled } from "./config.js";
import { db, json, now } from "./db.js";
import { HttpError } from "./http.js";
import { featureOn } from "./control.js";
import { studentBrief } from "./pipeline.js";
import * as quota from "./quota.js";
import { SOLVE_MODES, solveQuestion } from "./engine/solve.js";
import { lookupSolve, rememberSolve } from "./answerbank.js";

/**
 * One Quick Solve, from the app or from WhatsApp. An answer already in the answer bank comes back at once and
 * costs neither AI nor the learner's allowance. Returns the saved solves row and whether it was reused.
 * `assertBudget` is the route's monthly AI budget check (passed in to keep this file free of the routes).
 */
export async function runSolve(user, { question = "", file = null, mode = "steps" }, { assertBudget }) {
  if (!aiEnabled()) throw new HttpError(400, "Quick Solve uses the AI engine, which isn't switched on yet.");
  if (!featureOn("quickSolve", user)) throw new HttpError(403, "Quick Solve is switched off at the moment.");
  mode = Object.hasOwn(SOLVE_MODES, mode) ? mode : "steps";
  let out = lookupSolve({ question, file, mode });
  const reused = !!out;
  const weekly = quota.limited(user);
  if (!out) {
    assertBudget();
    const used = weekly ? quota.take(user, "solves") : null; // handed back below if no answer comes
    try {
      out = await solveQuestion({ question, file, mode, student: studentBrief(user.id), userId: user.id });
    } catch (error) {
      quota.giveBack(used);
      throw new HttpError(502, /declined/.test(error.message) ? "Simrah couldn't work on that one. Try rephrasing it, or take a clearer photo." : "Simrah couldn't solve that just now. Check your connection and try again in a moment.", { detail: error.message });
    }
    rememberSolve({ question, file, mode }, out);
  }
  const id = "v_" + randomUUID();
  db.run("INSERT INTO solves (id, user_id, question, subject, answer, solution, extra, thread, mode, had_image, created_at) VALUES (?,?,?,?,?,?,?,'[]',?,?,?)",
    id, user.id, out.question, out.subject, out.answer, out.solution, json({ check: out.check, similar: out.similar, confidence: out.confidence, others: out.others || [], reused }), mode, file ? 1 : 0, now());
  // Keep the newest 200 per learner.
  db.run("DELETE FROM solves WHERE user_id=? AND id NOT IN (SELECT id FROM solves WHERE user_id=? ORDER BY created_at DESC LIMIT 200)", user.id, user.id);
  return { row: db.get("SELECT * FROM solves WHERE id=?", id), reused, weekly };
}
