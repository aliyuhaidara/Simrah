// v3.0 The addresses Insight Studio and Audit House use (src/suites.js does the work, public/suite/ has the pages).
//   GET  /api/suite/gate?do=status|users|logo   whose books these are, and whether AI is available
//   POST /api/suite/gate?do=ai                  one question, with the page's own lookups
//        and what the Connections page asks: partners, packs, the record, and lines from a payment provider or bank
//   GET  POST /api/suite/partner?do=partner_…   a partner's own system, by signed request, with no Simrah account
//   GET  POST /api/suite/desk                   work shared by a practice
//   GET  POST /api/suite/data                   figures read from Google Sheets, KoboToolbox, DHIS2 and others
//   GET  PUT /api/suite/practice, POST …/join, …/leave
import { aiEnabled } from "../config.js";
import { featureOn } from "../control.js";
import { completeFull } from "../engine/ai.js";
import { HttpError, readBody, readJson } from "../http.js";
import { PARTNER_ASKS, linksOf, partnerAsk, partnerCall } from "../suitePartners.js";
import { aiAllowed, aiReply, aiRequest, deskGet, deskPost, joinPractice, leavePractice, linkList, linkPost, logoOf, practice, savePractice, status, usersOf } from "../suites.js";

const TURNS = 24; // one question may look things up this many times before it has to be asked again
export function registerSuites(router, { requireUser, assertCanAsk, assertBudget, noteAsk }) {
  /** Somebody signed in, with at least one of the two applications switched on. */
  const may = (ctx) => {
    const user = requireUser(ctx);
    if (!featureOn("insight", user) && !featureOn("audit", user)) throw new HttpError(403, "This application is not switched on for your account.");
    return user;
  };
  const what = (ctx) => ctx.url.searchParams.get("do") || "";
  const asked = new Map(); // person and question -> how many times it has gone round
  const ready = (user) => aiEnabled() && aiAllowed(user);

  router.get("/api/suite/gate", (ctx) => {
    const user = may(ctx);
    if (what(ctx) === "status") return { ...status(user, ready(user)), links: linksOf(user) };
    if (what(ctx) === "users") return usersOf(user);
    if (what(ctx) === "logo") return logoOf(user);
    if (PARTNER_ASKS.has(what(ctx))) return partnerAsk(user, what(ctx), ctx.url.searchParams.get("id"), null);
    throw new HttpError(404, "That request was not understood.");
  });
  router.post("/api/suite/gate", async (ctx) => {
    const user = may(ctx);
    if (PARTNER_ASKS.has(what(ctx))) return partnerAsk(user, what(ctx), ctx.url.searchParams.get("id"), await readJson(ctx.req, what(ctx) === "send" ? 6_000_000 : 400_000));
    if (what(ctx) !== "ai") throw new HttpError(404, "That request was not understood.");
    if (!aiEnabled()) throw new HttpError(503, "AI is not available now. The built-in engine still works.");
    if (!aiAllowed(user)) throw new HttpError(403, "AI is switched off for this practice.");
    const b = await readJson(ctx.req, 1_500_000), ask = aiRequest(b), key = `${user.id} ${String(b.session || "").slice(0, 60)}`;
    assertBudget();
    const round = b.session ? asked.get(key) || 0 : 0;
    if (!round) assertCanAsk(user); // the lookups inside one question are not counted as more questions
    if (round >= TURNS) throw new HttpError(429, "That question needed too many lookups. Ask for one part of it at a time.");
    if (asked.size > 4000) asked.clear();
    const full = await completeFull({ system: ask.system, messages: ask.messages, maxTokens: Math.min(6000, Math.max(800, Number(b.max_tokens) || 3000)), purpose: "suite", userId: user.id });
    if (b.session) asked.set(key, round + 1);
    if (!round) noteAsk(user.id);
    return aiReply(full, ask.known);
  });

  const signed = async (ctx) => partnerCall(ctx.req, what(ctx), ctx.url.searchParams.get("id") || "", await readBody(ctx.req, 6_000_000));
  router.get("/api/suite/partner", signed);
  router.post("/api/suite/partner", signed);

  router.get("/api/suite/desk", (ctx) => deskGet(may(ctx), ctx.url.searchParams));
  router.post("/api/suite/desk", async (ctx) => {
    const user = may(ctx), house = what(ctx) === "house";
    const b = await readJson(ctx.req, house ? 6_400_000 : 400_000);
    return deskPost(user, ctx.url.searchParams, b, house ? JSON.stringify(b).length : 0);
  });
  router.get("/api/suite/data", (ctx) => linkList(may(ctx)));
  router.post("/api/suite/data", async (ctx) => { const user = may(ctx); return linkPost(user, what(ctx), await readJson(ctx.req, 60_000)); });

  router.get("/api/suite/practice", (ctx) => practice(may(ctx)));
  router.put("/api/suite/practice", async (ctx) => { const user = may(ctx); return savePractice(user, await readJson(ctx.req, 1_200_000)); });
  router.post("/api/suite/practice/join", async (ctx) => { const user = may(ctx); return joinPractice(user, (await readJson(ctx.req)).code); });
  router.post("/api/suite/practice/leave", async (ctx) => { const user = may(ctx); return leavePractice(user, String((await readJson(ctx.req)).who || "")); });
}
