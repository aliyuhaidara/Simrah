// v3.5 The optional AI of Simcut (src/simcut.js).
//   POST /api/simcut/hear       { audio (base64), mime, lang } → { text }: up to 20 seconds of speech, written down and not kept
//   POST /api/simcut/plan       { text, about } → { list, lost }: an order in the person's own words as edits
//   POST /api/simcut/translate  { to, lines } → { lines }: captions in another language
import { HttpError, readJson } from "../http.js";
import { simcutHear, simcutPlan, simcutTranslate } from "../simcut.js";

export function registerSimcut(router, { requireUser, assertBudget }) {
  router.post("/api/simcut/hear", async (ctx) => { const user = requireUser(ctx), b = await readJson(ctx.req, 3 * 1048576); try { return await simcutHear(user, b); } catch (e) { throw e instanceof HttpError ? e : new HttpError(e.status || 502, e.message); } });
  router.post("/api/simcut/plan", async (ctx) => { const user = requireUser(ctx); return simcutPlan(user, await readJson(ctx.req, 65536), assertBudget); });
  router.post("/api/simcut/translate", async (ctx) => { const user = requireUser(ctx); return simcutTranslate(user, await readJson(ctx.req, 65536), assertBudget); });
}
