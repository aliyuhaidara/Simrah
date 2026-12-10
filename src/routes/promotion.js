import { featureOn } from "../control.js";
import { HttpError, readJson } from "../http.js";
import { isWorking, readProfile } from "../engine/profile.js";
import { WRITING, boardPractice, mockPaper, promoOverview, savePromoSetup, startMock, startPaper, submitMock, writingPractice } from "../promotion.js";

/*
 * v1.27 promotion exam prep (see src/promotion.js).
 *   GET  /api/promotion                 the page: setup, papers, plan, full mock history
 *   PUT  /api/promotion/setup           { service, employer?, from?, to?, date? }
 *   POST /api/promotion/papers/:id      starts (or opens) a paper → { packId }
 *   POST /api/promotion/mock            starts (or reopens) the full mock → the paper, without answers
 *   GET  /api/promotion/mock/:id        the paper again (after a reload)
 *   POST /api/promotion/mock/:id        { answers } → marked
 *   POST /api/promotion/board           { question?, answer?, focus? } → questions, or a scored answer
 *   POST /api/promotion/writing         { kind, task?, answer? } → a task, or a marked answer
 */
export function registerPromotion(router, { requireUser, assertBudget }) {
  const promoUser = (ctx) => {
    const user = requireUser(ctx);
    if (!featureOn("promotion", user)) throw new HttpError(404, "Promotion exam prep is switched off at the moment.");
    // For working learners; a student can still open it (some study while working), so only secondary is kept out.
    if (user.role !== "admin" && readProfile(user).role === "secondary") throw new HttpError(403, "Promotion exam prep is for working learners.");
    return user;
  };
  // The daily limit throws a plain error with a status; anything else from the AI becomes a friendly 502.
  const aiCall = async (fn) => {
    try { return await fn(); } catch (e) {
      if (e instanceof HttpError) throw e;
      if (e?.status) throw new HttpError(e.status, e.message);
      throw new HttpError(502, "Simrah couldn't write that just now. Please try again in a moment.", { detail: e?.message });
    }
  };

  router.get("/api/promotion", (ctx) => {
    const user = promoUser(ctx);
    return { ...promoOverview(user), working: isWorking(readProfile(user)), writing: WRITING.map(([id, name]) => ({ id, name })) };
  });
  router.put("/api/promotion/setup", async (ctx) => {
    const user = promoUser(ctx);
    savePromoSetup(user, await readJson(ctx.req));
    return promoOverview(user);
  });
  router.post("/api/promotion/papers/:id", (ctx) => startPaper(promoUser(ctx), ctx.params.id, { assertBudget }));
  router.post("/api/promotion/mock", (ctx) => startMock(promoUser(ctx)));
  router.get("/api/promotion/mock/:id", (ctx) => mockPaper(promoUser(ctx), ctx.params.id));
  router.post("/api/promotion/mock/:id", async (ctx) => {
    const user = promoUser(ctx);
    const b = await readJson(ctx.req);
    return submitMock(user, ctx.params.id, b.answers && typeof b.answers === "object" ? b.answers : {});
  });
  router.post("/api/promotion/board", async (ctx) => { const user = promoUser(ctx); const b = await readJson(ctx.req); return aiCall(() => boardPractice(user, b, { assertBudget })); });
  router.post("/api/promotion/writing", async (ctx) => { const user = promoUser(ctx); const b = await readJson(ctx.req); return aiCall(() => writingPractice(user, b, { assertBudget })); });
}
