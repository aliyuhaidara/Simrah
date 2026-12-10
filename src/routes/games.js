// v1.61 Brain Games (src/games.js). Playing uses no AI; the games run on the phone and work offline.
//   GET  /api/games                 brain profile, streak days, best scores, this week's league
//   POST /api/games/sync            { plays: [...], hidden? } plays made on the phone (also offline ones, later)
//   GET  /api/games/trivia?after=   trivia written ahead by administrators, to keep on the phone
//   GET  /api/games/mine            questions from the learner's own lessons for the trivia wheel
//   GET  /api/games/challenges      sent and received challenges, wins and losses, and who can be challenged
//   POST /api/games/challenges      { game, seed, level, score, to? } → { code }  (the same puzzle for the other player)
//   GET  /api/games/challenges/:code · POST /api/games/challenges/:code { score }  play it and see who won
//   POST /api/games/rooms           { game, level } a live game; the friend joins with its code
//   POST /api/games/rooms/:code/join · GET /api/games/rooms/:code · POST /api/games/rooms/:code { score, done } | { move } | { over }
import { featureOn } from "../control.js";
import { HttpError, readJson } from "../http.js";
import { GAME_IDS, GAME_NAMES, answerChallenge, challengeOf, createChallenge, createRoom, ensureGames, gameSwitches, gameUse, gamesFor, joinRoom, lessonTrivia, myChallenges, opponents, overview, roomOf, saveGameSwitches, sharedTrivia, syncPlays, updateRoom } from "../games.js";

// v1.64 GET /api/admin/games (each game: on for everyone or not, plays in 30 days); PUT /api/admin/games { id: true|false }
export function registerGames(router, { requireUser, requireAdmin, adminLog }) {
  const gUser = (ctx) => {
    const user = requireUser(ctx);
    if (!featureOn("games", user)) throw new HttpError(403, "Brain training is switched off at the moment.");
    ensureGames();
    return user;
  };
  router.get("/api/games", (ctx) => { const user = gUser(ctx); return { ...overview(user), games: gamesFor(user) }; });
  router.get("/api/admin/games", (ctx) => { requireAdmin(ctx); const on = gameSwitches(), use = gameUse(); return { games: GAME_IDS.map((id) => ({ id, name: GAME_NAMES[id] || id, on: on[id], ...(use[id] || { plays: 0, people: 0 }) })) }; });
  router.put("/api/admin/games", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const on = saveGameSwitches(b.games || b);
    const off = GAME_IDS.filter((g) => !on[g]);
    adminLog?.(admin, "games", "", off.length ? `Games off for everyone: ${off.map((g) => GAME_NAMES[g]).join(", ")}` : "Every game on");
    return { games: on };
  });
  router.post("/api/games/sync", async (ctx) => {
    const user = gUser(ctx);
    const b = await readJson(ctx.req, 512 * 1024);
    const r = syncPlays(user, b.plays, { hidden: typeof b.hidden === "boolean" ? b.hidden : undefined });
    return { ...r, ...overview(user), games: gamesFor(user) };
  });
  router.get("/api/games/trivia", (ctx) => { gUser(ctx); return { questions: sharedTrivia(ctx.url.searchParams.get("after")) }; });
  router.get("/api/games/challenges", (ctx) => { const user = gUser(ctx); return { ...myChallenges(user), opponents: opponents(user) }; });
  router.post("/api/games/challenges", async (ctx) => { const user = gUser(ctx); return createChallenge(user, await readJson(ctx.req)); });
  router.get("/api/games/challenges/:code", (ctx) => challengeOf(gUser(ctx), ctx.params.code));
  router.post("/api/games/challenges/:code", async (ctx) => { const user = gUser(ctx); const b = await readJson(ctx.req); return answerChallenge(user, ctx.params.code, b.score); });
  router.post("/api/games/rooms", async (ctx) => { const user = gUser(ctx); return createRoom(user, await readJson(ctx.req)); });
  router.post("/api/games/rooms/:code/join", (ctx) => joinRoom(gUser(ctx), ctx.params.code));
  router.get("/api/games/rooms/:code", (ctx) => roomOf(gUser(ctx), ctx.params.code));
  router.post("/api/games/rooms/:code", async (ctx) => { const user = gUser(ctx); return updateRoom(user, ctx.params.code, await readJson(ctx.req)); });
  router.get("/api/games/mine", (ctx) => ({ questions: lessonTrivia(gUser(ctx)) }));
}
