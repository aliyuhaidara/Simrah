// v3.0 The addresses Insight Studio and Audit House use (src/suites.js does the work, public/suite/ has the pages).
//   GET  /api/suite/gate?do=status|users|logo   whose books these are, and whether AI is available
//   POST /api/suite/gate?do=ai                  one question, with the page's own lookups
//        and what the Connections page asks: partners, packs, the record, and lines from a payment provider or bank
//   GET  POST /api/suite/partner?do=partner_…   a partner's own system, by signed request, with no Simrah account
//   GET  POST /api/suite/desk                   work and documents shared by a practice or office
//   GET  POST /api/suite/meet                   v3.4 messages, notices and meetings of an office (src/office.js)
//   GET  POST /api/suite/data                   figures read from Google Sheets, KoboToolbox, DHIS2 and others
//   GET  PUT /api/suite/practice, POST …/join, …/leave
import { aiEnabled } from "../config.js";
import { featureOn } from "../control.js";
import { parse } from "../db.js";
import { completeFull } from "../engine/ai.js";
import { HttpError, clientIp, readBody, readJson, securityHeaders } from "../http.js";
import { DOC_GET, DOC_POST, ROOM, beat, clipPut, docUpload, docsGet, docsPost, door, ensureOffice, enter, exit, itemBefore, itemNews, meetGet, meetPost, officeSpace } from "../office.js";
import { PARTNER_ASKS, linksOf, partnerAsk, partnerCall } from "../suitePartners.js";
import { aiAllowed, aiReply, aiRequest, deskGet, deskPost, joinPractice, leavePractice, linkList, linkPost, logoOf, practice, savePractice, status, teamOf, usersOf } from "../suites.js";

const TURNS = 24; // one question may look things up this many times before it has to be asked again
export function registerSuites(router, { requireUser, assertCanAsk, assertBudget, noteAsk }) {
  /** Somebody signed in, with at least one of the three applications switched on. */
  const may = (ctx) => {
    const user = requireUser(ctx);
    if (!featureOn("insight", user) && !featureOn("audit", user) && !featureOn("office", user)) throw new HttpError(403, "This application is not switched on for your account.");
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

  /** A file from the office: shown only as what it is, never run. */
  const answer = (ctx, r) => {
    if (!r?.file) return r;
    ctx.res.writeHead(200, { ...securityHeaders(ctx.req), "Content-Type": r.type, "Content-Length": r.file.length, "Cache-Control": r.save ? "no-store" : "private, max-age=604800", "Content-Disposition": `${r.save ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(r.name)}`, "Content-Security-Policy": "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self'", "X-Frame-Options": "SAMEORIGIN" });
    ctx.res.end(r.file);
  };
  const staff = (ctx) => { const user = may(ctx); if (!featureOn("office", user)) throw new HttpError(403, "Office Desk is not switched on for your account."); return user; };
  router.get("/api/suite/desk", (ctx) => {
    const user = may(ctx), q = ctx.url.searchParams; ensureOffice();
    if (DOC_GET.has(what(ctx))) return featureOn("office", user) ? answer(ctx, docsGet(user, q)) : { docs: [], after: Number(q.get("after")) || 0 };
    const r = deskGet(user, q); return what(ctx) === "state" ? { ...r, ...officeSpace(teamOf(user).id) } : r;
  });
  router.post("/api/suite/desk", async (ctx) => {
    const user = may(ctx), q = ctx.url.searchParams, w = what(ctx), house = w === "house"; ensureOffice();
    if (w === "upload") return docUpload(staff(ctx), q, await readBody(ctx.req, 15_100_000));
    const b = await readJson(ctx.req, house ? 6_400_000 : DOC_POST.has(w) ? 3_000_000 : 400_000);
    if (DOC_POST.has(w)) return docsPost(staff(ctx), q, b);
    const was = w === "item" ? itemBefore(user, b.item?.id) : null, r = deskPost(user, q, b, house ? JSON.stringify(b).length : 0);
    if (was) itemNews(user, was, r.item, { asked: !!b.tell }); else if (w === "talk" && String(b.text || "").trim()) itemNews(user, null, r.item, { said: String(b.text).trim().slice(0, 300) });
    return r;
  });
  // v3.4 messages, notices and meetings. The door and the room are open to a guest who has the link or the code.
  router.get("/api/suite/meet", (ctx) => (what(ctx) === "door" ? door(ctx.user, clientIp(ctx.req), ctx.url.searchParams.get("m")) : answer(ctx, meetGet(staff(ctx), ctx.url.searchParams))));
  router.post("/api/suite/meet", async (ctx) => {
    const w = what(ctx), q = ctx.url.searchParams;
    if (ROOM.has(w)) { if (w === "exit") return exit(parse(String(await readBody(ctx.req, 4000)), null) || {}); // sent as the page closes, with no content type
      const x = await readJson(ctx.req, 400_000); return w === "enter" ? enter(ctx.user, clientIp(ctx.req), x) : beat(x); }
    const user = staff(ctx); return w === "clip" ? clipPut(user, q, await readBody(ctx.req, 15_100_000)) : meetPost(user, q, await readJson(ctx.req, 400_000));
  });
  router.get("/api/suite/data", (ctx) => linkList(may(ctx)));
  router.post("/api/suite/data", async (ctx) => { const user = may(ctx); return linkPost(user, what(ctx), await readJson(ctx.req, 60_000)); });

  router.get("/api/suite/practice", (ctx) => practice(may(ctx)));
  router.put("/api/suite/practice", async (ctx) => { const user = may(ctx); return savePractice(user, await readJson(ctx.req, 1_200_000)); });
  router.post("/api/suite/practice/join", async (ctx) => { const user = may(ctx); return joinPractice(user, (await readJson(ctx.req)).code); });
  router.post("/api/suite/practice/leave", async (ctx) => { const user = may(ctx); return leavePractice(user, String((await readJson(ctx.req)).who || "")); });
}
