import { featureOn } from "../control.js";
import { HttpError, readJson } from "../http.js";
import { readProfile, seesIslamic } from "../engine/profile.js";
import * as U from "../usrah.js";
import { subjectShelf } from "../academyShelf.js";
import { academySubject } from "../../public/js/deen/academy.js";

/*
 * v1.24 Nikah and Usrah (see src/usrah.js).
 *   GET  /api/usrah                         my circles and the invitations waiting for me
 *   POST /api/usrah                         { kind, name, role } start a circle
 *   GET  /api/usrah/join/:code              what an invitation link is for;  POST to accept it
 *   POST /api/usrah/invites/:id             { accept } answer an invitation sent to me in the app
 *   GET  /api/usrah/:id                     one circle
 *   PUT  /api/usrah/:id                     { name }
 *   POST /api/usrah/:id/invite              { role, to? }  ·  DELETE /api/usrah/:id/invite/:inviteId
 *   POST /api/usrah/:id/session             { lesson } start a session
 *   POST /api/usrah/session/:sid/attend     { status: present|absent, reason }
 *   POST /api/usrah/session/:sid/decide     { member, decision: accepted|rejected }
 *   POST /api/usrah/session/:sid/finish     { takeaway }  ·  POST /api/usrah/session/:sid/cancel
 *   GET  /api/usrah/:id/lesson/:lesson      v1.55 an academy lesson in full (?lang=ha|yo|ff); POST …/exam { lang } a paper
 *   POST /api/usrah/:id/paper/:sid          { answers } hand a paper in (the diploma comes with the last pass)
 *   GET  /api/usrah/:id/subject/:sid        a subject's shelf: videos, classic books, hadith chapters, Library books
 *   POST /api/usrah/:id/voice               { on } agree (or stop agreeing) to talking with Simrah in sessions
 *   POST /api/usrah/session/:sid/talk       { text, lang: en|ha, to?, ask } said aloud in a live session; Simrah answers
 *   POST /api/usrah/:id/talk/delete         { line } or { all } (a parent, or either spouse)
 *   POST /api/usrah/:id/leave               { reason }  ·  DELETE to withdraw  ·  POST /api/usrah/leave/:lid { approve }
 *   POST /api/usrah/:id/notes               { kind, text, to }  ·  PATCH /api/usrah/:id/notes/:nid { done, ameen, remove, react, reply, unreply, pin }
 *   POST /api/usrah/:id/khatm               { juz, action: take|release|done|new }
 */
export function registerUsrah(router, { requireUser, requireAdmin, assertBudget }) {
  const member = (ctx) => {
    const user = requireUser(ctx);
    if (!featureOn("myDeen", user)) throw new HttpError(403, "My Deen is switched off at the moment.");
    if (!seesIslamic(readProfile(user), user.role)) throw new HttpError(403, "Nikah and Usrah are part of My Deen, for learners who chose Islam in their profile.");
    return user;
  };
  const run = (fn) => async (ctx) => {
    try { return await fn(ctx); } catch (e) { throw e.status && !(e instanceof HttpError) ? new HttpError(e.status, e.message) : e; }
  };
  const body = (ctx) => readJson(ctx.req);

  router.get("/api/usrah", run((ctx) => U.myCircles(member(ctx))));
  router.post("/api/usrah", run(async (ctx) => { const user = member(ctx); const id = U.createGroup(user, await body(ctx)); return U.circle(user, id); }));
  router.get("/api/usrah/join/:code", run((ctx) => { member(ctx); return U.previewInvite(ctx.params.code); }));
  router.post("/api/usrah/join/:code", run(async (ctx) => { const user = member(ctx); const id = await U.acceptInvite(user, { code: ctx.params.code }); return U.circle(user, id); }));
  router.post("/api/usrah/invites/:id", run(async (ctx) => {
    const user = member(ctx);
    const b = await body(ctx);
    if (b.accept) { const id = await U.acceptInvite(user, { id: ctx.params.id }); return { group: id }; }
    U.declineInvite(user, ctx.params.id);
    return U.myCircles(user);
  }));
  router.post("/api/usrah/session/:sid/attend", run(async (ctx) => { const user = member(ctx); const b = await body(ctx); return { status: await U.respond(user, ctx.params.sid, b) }; }));
  router.post("/api/usrah/session/:sid/decide", run(async (ctx) => { const user = member(ctx); const b = await body(ctx); return { status: await U.decide(user, ctx.params.sid, String(b.member || ""), b.decision) }; }));
  router.post("/api/usrah/session/:sid/finish", run(async (ctx) => { const user = member(ctx); const r = U.finishSession(user, ctx.params.sid, await body(ctx)); return { ok: true, ...r }; }));
  router.post("/api/usrah/session/:sid/cancel", run((ctx) => { U.cancelSession(member(ctx), ctx.params.sid); return { ok: true }; }));
  router.post("/api/usrah/session/:sid/talk", run(async (ctx) => { const user = member(ctx); const b = await body(ctx); if (b.ask !== false) { try { assertBudget?.(); } catch { b.ask = false; } } return U.talk(user, ctx.params.sid, b); }));
  // v1.55 the academies: a lesson in full, its exam, a subject's shelf, and talking with Simrah.
  router.get("/api/usrah/:id/lesson/:lesson", run((ctx) => U.circleLesson(member(ctx), ctx.params.id, ctx.params.lesson, { assertBudget, lang: ctx.url.searchParams.get("lang") || "" })));
  router.post("/api/usrah/:id/lesson/:lesson/exam", run(async (ctx) => { const user = member(ctx); const b = await body(ctx).catch(() => ({})); return U.startCircleExam(user, ctx.params.id, ctx.params.lesson, { lang: String(b.lang || "") }); }));
  router.post("/api/usrah/:id/paper/:sid", run(async (ctx) => { const user = member(ctx); const b = await body(ctx); return U.submitCircleExam(user, ctx.params.id, ctx.params.sid, b.answers); }));
  router.get("/api/usrah/:id/subject/:sid", run((ctx) => {
    const user = member(ctx);
    const c = U.circle(user, ctx.params.id);
    const x = academySubject(ctx.params.sid);
    if (!x || x.academy.kind !== c.kind) throw new HttpError(404, "That subject isn't in your academy.");
    return subjectShelf(user, ctx.params.sid);
  }));
  router.post("/api/usrah/:id/voice", run(async (ctx) => { const user = member(ctx); U.setVoice(user, ctx.params.id, !!(await body(ctx)).on); return U.circle(user, ctx.params.id); }));
  router.post("/api/usrah/:id/talk/delete", run(async (ctx) => { const user = member(ctx); U.deleteTalk(user, ctx.params.id, await body(ctx)); return U.circle(user, ctx.params.id); }));
  router.post("/api/usrah/leave/:lid", run(async (ctx) => { const user = member(ctx); const b = await body(ctx); await U.decideLeave(user, ctx.params.lid, !!b.approve); return { ok: true }; }));

  router.get("/api/usrah/:id", run((ctx) => U.circle(member(ctx), ctx.params.id)));
  router.put("/api/usrah/:id", run(async (ctx) => { const user = member(ctx); U.renameGroup(user, ctx.params.id, (await body(ctx)).name); return U.circle(user, ctx.params.id); }));
  router.post("/api/usrah/:id/invite", run(async (ctx) => U.invite(member(ctx), ctx.params.id, await body(ctx))));
  router.delete("/api/usrah/:id/invite/:inviteId", run((ctx) => { const user = member(ctx); U.cancelInvite(user, ctx.params.id, ctx.params.inviteId); return U.circle(user, ctx.params.id); }));
  router.post("/api/usrah/:id/session", run(async (ctx) => { const user = member(ctx); await U.startSession(user, ctx.params.id, (await body(ctx)).lesson); return U.circle(user, ctx.params.id); }));
  router.post("/api/usrah/:id/leave", run(async (ctx) => { const user = member(ctx); return U.requestLeave(user, ctx.params.id, (await body(ctx)).reason); }));
  router.delete("/api/usrah/:id/leave", run((ctx) => { const user = member(ctx); U.withdrawLeave(user, ctx.params.id); return U.circle(user, ctx.params.id); }));
  router.post("/api/usrah/:id/notes", run(async (ctx) => { const user = member(ctx); await U.addNote(user, ctx.params.id, await body(ctx)); return U.circle(user, ctx.params.id); }));
  router.patch("/api/usrah/:id/notes/:nid", run(async (ctx) => { const user = member(ctx); U.updateNote(user, ctx.params.id, ctx.params.nid, await body(ctx)); return U.circle(user, ctx.params.id); }));
  router.post("/api/usrah/:id/khatm", run(async (ctx) => { const user = member(ctx); U.khatm(user, ctx.params.id, await body(ctx)); return U.circle(user, ctx.params.id); }));

  router.get("/api/admin/usrah", (ctx) => { requireAdmin(ctx); return U.usrahStats(); });
}
