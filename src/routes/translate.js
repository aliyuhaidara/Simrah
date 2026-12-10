// v1.61 Simrah Translate (src/translate.js).
//   GET    /api/translate            languages, today's allowance, history and phrasebook
//   POST   /api/translate            { text, to, from?, kind? ("text" | "voice") } → the translation
//   POST   /api/translate/photo      { image (data URL, shrunk on the phone), to }
//   PATCH  /api/translate/:id        { saved } keep it in the phrasebook
//   DELETE /api/translate/:id
import { aiEnabled } from "../config.js";
import { featureOn } from "../control.js";
import { HttpError, readJson } from "../http.js";
import { assertTranslate, planOf } from "../plans.js";
import { LANGUAGES, ensureTranslate, history, removeHistory, saveHistory, trToday, translatePhoto, translateText } from "../translate.js";

export function registerTranslate(router, { requireUser, assertBudget }) {
  const trUser = (ctx) => {
    const user = requireUser(ctx);
    if (!featureOn("translate", user)) throw new HttpError(403, "Simrah Translate is switched off at the moment.");
    ensureTranslate();
    return user;
  };
  const left = (user) => { const p = planOf(user); return p.unlimited ? null : Math.max(0, (p.allow.trDay ?? 0) - trToday(user)); };
  const needAi = () => { if (!aiEnabled()) throw new HttpError(409, "Translating needs the AI, which isn't switched on yet."); };
  const limit = (user) => () => { assertTranslate(user, trToday(user)); assertBudget(); };

  router.get("/api/translate", (ctx) => {
    const user = trUser(ctx);
    return { ai: aiEnabled(), languages: LANGUAGES.map(([code, name, own, speech]) => ({ code, name, own, speech })), left: left(user), history: history(user) };
  });
  router.post("/api/translate", async (ctx) => {
    const user = trUser(ctx);
    needAi();
    const b = await readJson(ctx.req);
    const r = await translateText(user, { text: b.text, to: String(b.to || ""), from: String(b.from || ""), kind: b.kind === "voice" ? "voice" : "text", limit: limit(user) });
    return { ...r, left: left(user) };
  });
  router.post("/api/translate/photo", async (ctx) => {
    const user = trUser(ctx);
    needAi();
    const b = await readJson(ctx.req, 3 * 1048576);
    const r = await translatePhoto(user, { image: b.image, to: String(b.to || ""), limit: limit(user) });
    return { ...r, left: left(user) };
  });
  router.patch("/api/translate/:id", async (ctx) => { const user = trUser(ctx); const b = await readJson(ctx.req); return saveHistory(user, ctx.params.id, !!b.saved); });
  router.delete("/api/translate/:id", (ctx) => removeHistory(trUser(ctx), ctx.params.id));
}
