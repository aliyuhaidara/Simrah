// v1.62 AI brain training (src/aiGames.js) and fresh trivia. Each AI call a learner causes counts towards the plan's
// "AI brain-training turns a day"; answers already kept, for anyone, are free.
//   GET  /api/ai-games                          turns left today
//   POST /api/ai-games/secret                   start Guess the Secret → { id, category }
//   POST /api/ai-games/secret/:id/ask           { q }    a yes/no question
//   POST /api/ai-games/secret/:id/guess         { guess }
//   POST /api/ai-games/secret/:id/hint · POST /api/ai-games/secret/:id/give-up
//   GET  /api/ai-games/teach/topics · POST /api/ai-games/teach { topic, text }   Explain It
//   GET  /api/ai-games/puzzles?after= · POST /api/ai-games/puzzles/more { kind }  Riddles (shared batches)
//   POST /api/games/trivia/more                 { cat }  more shared trivia when a learner is running out
import { featureOn } from "../control.js";
import { HttpError, readJson } from "../http.js";
import { aiEnabled } from "../config.js";
import { assertAiGame, planOf } from "../plans.js";
import { aiGameTurnsToday, askSecret, canWriteBatch, ensureAiGames, explainIt, giveUpSecret, guessSecret, hintSecret, sharedPuzzles, startSecret, teachTopics, writePuzzles } from "../aiGames.js";
import { topUpTrivia } from "../games.js";

export function registerAiGames(router, { requireUser, assertBudget }) {
  const aUser = (ctx, needAi = true) => {
    const user = requireUser(ctx);
    if (!featureOn("games", user) || !featureOn("aiGames", user)) throw new HttpError(403, "AI brain training is switched off at the moment.");
    if (needAi && !aiEnabled()) throw new HttpError(409, "These games need the AI, which isn't switched on yet.");
    ensureAiGames();
    return user;
  };
  const left = (user) => { const p = planOf(user); return p.unlimited ? null : Math.max(0, (p.allow.aiGameDay ?? 0) - aiGameTurnsToday(user)); };
  const limit = (user) => () => { assertAiGame(user, aiGameTurnsToday(user)); assertBudget(); };

  router.get("/api/ai-games", (ctx) => { const user = aUser(ctx, false); return { ai: aiEnabled(), left: left(user) }; });
  router.post("/api/ai-games/secret", (ctx) => { const user = aUser(ctx); return { ...startSecret(user), left: left(user) }; });
  router.post("/api/ai-games/secret/:id/ask", async (ctx) => { const user = aUser(ctx); const b = await readJson(ctx.req); return { ...(await askSecret(user, ctx.params.id, b.q, { limit: limit(user) })), left: left(user) }; });
  router.post("/api/ai-games/secret/:id/guess", async (ctx) => { const user = aUser(ctx, false); const b = await readJson(ctx.req); return guessSecret(user, ctx.params.id, b.guess); });
  router.post("/api/ai-games/secret/:id/hint", (ctx) => hintSecret(aUser(ctx, false), ctx.params.id));
  router.post("/api/ai-games/secret/:id/give-up", (ctx) => giveUpSecret(aUser(ctx, false), ctx.params.id));
  router.get("/api/ai-games/teach/topics", (ctx) => { const user = aUser(ctx, false); return { ...teachTopics(user), left: left(user) }; });
  router.post("/api/ai-games/teach", async (ctx) => { const user = aUser(ctx); const b = await readJson(ctx.req); return { ...(await explainIt(user, b, { limit: limit(user) })), left: left(user) }; });
  router.get("/api/ai-games/puzzles", (ctx) => { aUser(ctx, false); return { puzzles: sharedPuzzles(ctx.url.searchParams.get("after")) }; });
  router.post("/api/ai-games/puzzles/more", async (ctx) => {
    aUser(ctx);
    const b = await readJson(ctx.req);
    if (!canWriteBatch(String(b.kind))) return { added: 0, later: true };
    assertBudget();
    return { added: await writePuzzles(String(b.kind)) };
  });
  router.post("/api/games/trivia/more", async (ctx) => {
    const user = requireUser(ctx);
    if (!featureOn("games", user)) throw new HttpError(403, "Brain training is switched off at the moment.");
    if (!aiEnabled()) return { added: 0 };
    assertBudget();
    const b = await readJson(ctx.req);
    return topUpTrivia(String(b.cat || ""));
  });
}
