// v1.60 Identify with Simrah (src/identify.js).
//   GET    /api/identify             the collection (?kind=), today's allowance
//   POST   /api/identify             { image (data URL, shrunk on the phone), thumb, place?, hint? } → the find
//   GET    /api/identify/:id         one find with its study facts
//   GET    /api/identify/:id/reference-image  a cached, attributed Wikimedia Commons reference photo
//   POST   /api/identify/:id/ask     { q } a short follow-up question
//   DELETE /api/identify/:id
import { aiEnabled } from "../config.js";
import { featureOn } from "../control.js";
import { HttpError, readJson } from "../http.js";
import { assertCanAsk, assertIdentify, planOf } from "../plans.js";
import * as quota from "../quota.js";
import { KINDS, askAboutFind, ensureIdentify, findOf, finds, identify, idsToday, referenceImageFor, removeFind } from "../identify.js";

export function registerIdentify(router, { requireUser, assertBudget }) {
  const idUser = (ctx) => {
    const user = requireUser(ctx);
    if (!featureOn("identify", user)) throw new HttpError(403, "Identify with Simrah is switched off at the moment.");
    ensureIdentify();
    return user;
  };
  const left = (user) => { const p = planOf(user); return p.unlimited ? null : Math.max(0, (p.allow.idDay ?? 0) - idsToday(user)); };

  router.get("/api/identify", (ctx) => {
    const user = idUser(ctx);
    const kind = ctx.url.searchParams.get("kind") || "";
    return { ai: aiEnabled(), kinds: KINDS, left: left(user), ...finds(user, { kind: Object.hasOwn(KINDS, kind) ? kind : "" }) };
  });
  router.post("/api/identify", async (ctx) => {
    const user = idUser(ctx);
    if (!aiEnabled()) throw new HttpError(409, "Identifying needs the AI, which isn't switched on yet.");
    const b = await readJson(ctx.req, 3 * 1048576);
    const r = await identify(user, {
      image: b.image, thumb: b.thumb, place: String(b.place || ""), hint: String(b.hint || ""),
      limit: () => { assertIdentify(user, idsToday(user)); assertBudget(); },
    });
    return { ...r, left: left(user) };
  });
  router.get("/api/identify/:id", (ctx) => findOf(idUser(ctx), ctx.params.id));
  router.get("/api/identify/:id/reference-image", async (ctx) => {
    const user = idUser(ctx);
    const find = findOf(user, ctx.params.id);
    return { image: await referenceImageFor(find.result) };
  });
  router.post("/api/identify/:id/ask", async (ctx) => {
    const user = idUser(ctx);
    const b = await readJson(ctx.req);
    if (!aiEnabled()) throw new HttpError(409, "The AI isn't switched on yet.");
    assertCanAsk(user); assertBudget();
    const r = await askAboutFind(user, ctx.params.id, b.q);
    quota.noteAsk(user.id);
    return r;
  });
  router.delete("/api/identify/:id", (ctx) => {
    const user = idUser(ctx);
    if (!removeFind(user, ctx.params.id)) throw new HttpError(404, "Not found.");
    return { ok: true };
  });
}
