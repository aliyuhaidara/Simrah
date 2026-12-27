// v2.96 the addresses for Simrah Safe, Handshake, Ajo, Fieldwork and the personal books.
import { clientIp, HttpError, readJson } from "../http.js";
import { need } from "../life/store.js";
import * as safe from "../life/safe.js";
import * as deals from "../life/deals.js";
import * as ajo from "../life/ajo.js";
import * as survey from "../life/survey.js";
import { syncBook } from "../life/books.js";

const hits = new Map(); // public pages: a few tries a minute per visitor, so links can't be guessed
function calm(ip, max = 40) { const t = Math.floor(Date.now() / 6e4), k = `${ip}|${t}`; if (hits.size > 5000) hits.clear(); hits.set(k, (hits.get(k) || 0) + 1); if (hits.get(k) > max) throw new HttpError(429, "Please wait a minute and try again."); }

export function registerEveryday(router, { requireUser }) {
  const S = (ctx) => need(requireUser(ctx), "safe", "Simrah Safe"), D = (ctx) => need(requireUser(ctx), "handshake", "Handshake"), A = (ctx) => need(requireUser(ctx), "ajo", "Ajo");
  const body = (ctx) => readJson(ctx.req);
  router.get("/api/safe", (ctx) => safe.home(S(ctx)));
  router.post("/api/safe/people", async (ctx) => { const u = S(ctx); return safe.addPerson(u, await body(ctx)); });
  router.delete("/api/safe/people/:id", (ctx) => safe.dropPerson(S(ctx), ctx.params.id));
  router.post("/api/safe/people/:id/answer", async (ctx) => { const u = S(ctx); return safe.answer(u, ctx.params.id, !!(await body(ctx)).yes); });
  router.put("/api/safe/card", async (ctx) => { const u = S(ctx); return safe.saveCard(u, await body(ctx)); });
  router.post("/api/safe/trip", async (ctx) => { const u = S(ctx); return safe.startTrip(u, await body(ctx)); });
  router.post("/api/safe/more", async (ctx) => { const u = S(ctx); return safe.moreTime(u, (await body(ctx)).minutes); });
  router.post("/api/safe/spot", async (ctx) => { const u = S(ctx); return safe.moved(u, await body(ctx)); });
  // SOS and "I'm safe" keep working even if the feature is switched off while someone is on a journey
  router.post("/api/safe/sos", async (ctx) => { const u = requireUser(ctx); return safe.sos(u, await body(ctx)); });
  router.post("/api/safe/ok", (ctx) => safe.safeNow(requireUser(ctx)));
  router.get("/api/safe/see/:key", (ctx) => { calm(clientIp(ctx.req)); return safe.see(ctx.params.key); });
  router.get("/api/safe/agree/:token", (ctx) => { calm(clientIp(ctx.req)); return safe.invitation(ctx.params.token); });
  router.post("/api/safe/agree/:token", async (ctx) => { calm(clientIp(ctx.req)); return safe.answerInvitation(ctx.params.token, !!(await body(ctx)).yes); });

  router.get("/api/deals", (ctx) => deals.list(D(ctx)));
  router.post("/api/deals", async (ctx) => { const u = D(ctx); return deals.create(u, await body(ctx)); });
  router.get("/api/deals/key/:key", (ctx) => deals.byKey(D(ctx), ctx.params.key));
  router.get("/api/deals/check/:key", (ctx) => { calm(clientIp(ctx.req)); return deals.check(ctx.params.key); });
  router.post("/api/deals/key/:key/sign", async (ctx) => { const u = D(ctx); return deals.sign(u, ctx.params.key, await body(ctx)); });
  router.post("/api/deals/key/:key/refuse", (ctx) => deals.refuse(D(ctx), ctx.params.key));
  router.post("/api/deals/:id/pay", async (ctx) => { const u = D(ctx); return deals.pay(u, ctx.params.id, await body(ctx)); });
  router.post("/api/deals/:id/pay/:pid", async (ctx) => { const u = D(ctx); return deals.answerPay(u, ctx.params.id, ctx.params.pid, !!(await body(ctx)).yes); });

  router.get("/api/ajo", (ctx) => ajo.list(A(ctx)));
  router.post("/api/ajo", async (ctx) => { const u = A(ctx); return ajo.create(u, await body(ctx)); });
  router.get("/api/ajo/join/:key", (ctx) => ajo.invitation(A(ctx), ctx.params.key));
  router.post("/api/ajo/join/:key", async (ctx) => { const u = A(ctx); return ajo.join(u, ctx.params.key, (await body(ctx)).person); });
  router.get("/api/ajo/:id", (ctx) => ajo.view(A(ctx), ctx.params.id));
  router.delete("/api/ajo/:id", (ctx) => ajo.close(A(ctx), ctx.params.id));
  router.post("/api/ajo/:id/people", async (ctx) => { const u = A(ctx); return ajo.addPerson(u, ctx.params.id, (await body(ctx)).name); });
  router.delete("/api/ajo/:id/people/:pid", (ctx) => ajo.removePerson(A(ctx), ctx.params.id, ctx.params.pid));
  router.post("/api/ajo/:id/people/:pid/answer", async (ctx) => { const u = A(ctx); return ajo.answer(u, ctx.params.id, ctx.params.pid, !!(await body(ctx)).yes); });
  router.post("/api/ajo/:id/begin", async (ctx) => { const u = A(ctx); return ajo.begin(u, ctx.params.id, await body(ctx)); });
  router.post("/api/ajo/:id/mark", async (ctx) => { const u = A(ctx); return ajo.mark(u, ctx.params.id, await body(ctx)); });

  router.post("/api/books/:app", async (ctx) => { const u = requireUser(ctx); return syncBook(u, ctx.params.app, await readJson(ctx.req, 4_000_000)); });

  router.get("/api/surveys", (ctx) => survey.list(requireUser(ctx)));
  router.post("/api/surveys", async (ctx) => { const u = requireUser(ctx); return survey.create(u, await readJson(ctx.req, 400_000)); });
  // many people in one hall share one address, so this limit is wide
  router.get("/api/surveys/form/:key", (ctx) => { calm(`f${clientIp(ctx.req)}`, 400); return survey.form(ctx.params.key); });
  router.post("/api/surveys/form/:key", async (ctx) => { calm(`f${clientIp(ctx.req)}`, 400); return survey.answer(ctx.params.key, await readJson(ctx.req, 300_000)); });
  router.get("/api/surveys/:id", (ctx) => survey.one(requireUser(ctx), ctx.params.id));
  router.put("/api/surveys/:id", async (ctx) => { const u = requireUser(ctx); return survey.save(u, ctx.params.id, await readJson(ctx.req, 400_000)); });
  router.delete("/api/surveys/:id", (ctx) => survey.drop(requireUser(ctx), ctx.params.id));
  router.post("/api/surveys/:id/copy", (ctx) => survey.copyOf(requireUser(ctx), ctx.params.id));
  router.get("/api/surveys/:id/answers", (ctx) => survey.answers(requireUser(ctx), ctx.params.id));
  router.post("/api/surveys/:id/answers", async (ctx) => { const u = requireUser(ctx); return survey.collect(u, ctx.params.id, await readJson(ctx.req, 3_000_000)); });
  router.delete("/api/surveys/:id/answers/:aid", (ctx) => survey.dropAnswer(requireUser(ctx), ctx.params.id, ctx.params.aid));
}
