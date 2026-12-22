import { assertWebSearch } from "../plans.js";
import { HttpError, readJson, requestOrigin } from "../http.js";
import { aiEnabled, config, webSearchEnabled } from "../config.js";
import { featureOn } from "../control.js";
import { db } from "../db.js";
import { decideInstitution, institutionOptions, listInstitutions, pendingInstitutions, requestInstitution, searchInstitutions } from "../institutions.js";
import { alertAdmins } from "../notify/alerts.js";
import * as C from "../circles.js";
import * as F from "../future.js";
import * as K from "../careerkit.js";

/*
 * v1.10 routes: the institutions list, the future-ready track for professionals, Study Circles, and the
 * administrators' Community page (reports, bans and institutions to approve).
 */
const sync = (fn) => async (ctx) => {
  try { return await fn(ctx); } catch (e) {
    if (e instanceof HttpError) throw e;
    if (e.status) throw new HttpError(e.status, e.message);
    throw e;
  }
};

export function registerCommunity(router, { requireUser, requireAdmin, assertBudget, adminLog }) {
  /* ---------- institutions ---------- */
  router.get("/api/institutions", (ctx) => {
    requireUser(ctx);
    const q = ctx.url.searchParams.get("q") || "";
    const type = ctx.url.searchParams.get("type") || "";
    return { institutions: q ? searchInstitutions(q, type, 30) : listInstitutions(type), ...institutionOptions() };
  });
  router.post("/api/institutions/request", sync(async (ctx) => {
    const user = requireUser(ctx);
    const b = await readJson(ctx.req);
    let r;
    try { r = requestInstitution(user, b); } catch (e) { throw new HttpError(400, e.message); }
    if (r.pending) alertAdmins("community", { title: "An institution is waiting to be added", lines: [`${user.name} asked for “${String(b.name).slice(0, 120)}” to be added to the list.`, "Approve or reject it in Administration → Community."], href: "/admin/community", key: "institution-request", every: 6 * 3600000 }).catch(() => {});
    return r;
  }));

  /* ---------- future-ready ---------- */
  const futureUser = (ctx) => {
    const user = requireUser(ctx);
    if (!featureOn("futureReady", user)) throw new HttpError(403, "Future-ready is switched off at the moment.");
    if (!F.futureEligible(user)) throw new HttpError(403, "Finish your study profile first (Profile → Edit profile), so Simrah knows whether you are at school, in higher education or working.");
    return user;
  };
  const needAi = () => { if (!aiEnabled()) throw new HttpError(400, "This uses the AI engine, which isn't switched on yet."); };
  const aiCall = async (fn) => {
    try { return await fn(); } catch (e) {
      if (e instanceof HttpError || e.status) throw e;
      throw new HttpError(502, "Simrah couldn't write that just now. Please try again in a moment.", { detail: e.message });
    }
  };
  router.get("/api/future", (ctx) => { const user = futureUser(ctx); return { ...F.futureHome(user), tools: F.toolList(user), passport: K.passportState(user, config.origin || requestOrigin(ctx.req)), ai: aiEnabled(), webSearch: webSearchEnabled() }; });
  router.post("/api/career/jobs", sync(async (ctx) => {
    const user = futureUser(ctx);
    if (!featureOn("career", user)) throw new HttpError(403, "Career opportunities are switched off at the moment.");
    if (!["work", "campus"].includes(F.persona(user).group)) throw new HttpError(403, "Job matching is for working professionals and higher-education students.");
    needAi();
    const b = await readJson(ctx.req);
    return F.startCareerJobSearch(user, b, { assertBudget, assertWeb: () => assertWebSearch(user) });
  }));
  router.get("/api/career/jobs/:id", sync((ctx) => {
    const user = futureUser(ctx);
    if (!featureOn("career", user)) throw new HttpError(403, "Career opportunities are switched off at the moment.");
    return F.careerJobSearchStatus(user, ctx.params.id);
  }));
  router.post("/api/future/assess", sync(async (ctx) => {
    const user = futureUser(ctx);
    needAi();
    const b = await readJson(ctx.req);
    return aiCall(() => F.assessJob(user, { jobTitle: b.jobTitle, industry: b.industry }, { assertBudget }));
  }));
  router.post("/api/future/plan/day", sync(async (ctx) => {
    const user = futureUser(ctx);
    const b = await readJson(ctx.req);
    return F.markDay(user, b.key, b.day, !!b.done);
  }));
  router.get("/api/future/lesson/:topic/:n", sync(async (ctx) => {
    const user = futureUser(ctx);
    needAi();
    return aiCall(() => F.futureLesson(user, ctx.params.topic, ctx.params.n, { assertBudget }));
  }));
  router.post("/api/future/lesson/:topic/:n/done", sync((ctx) => F.finishLesson(futureUser(ctx), ctx.params.topic, ctx.params.n)));
  router.post("/api/future/tool/:kind", sync(async (ctx) => {
    const user = futureUser(ctx);
    needAi();
    const b = await readJson(ctx.req);
    return aiCall(() => F.runTool(user, ctx.params.kind, b, { assertBudget }));
  }));
  /* ---------- v1.12 career kit: CV builder, CV files, CGPA planner, Skill Passport ---------- */
  const kit = { assertBudget, spend: F.spend };
  router.get("/api/career/cv", sync((ctx) => ({ ...K.getCv(futureUser(ctx)), templates: K.CV_TEMPLATES, ai: aiEnabled() })));
  router.put("/api/career/cv", sync(async (ctx) => K.saveCv(futureUser(ctx), (await readJson(ctx.req)).cv)));
  router.post("/api/career/cv/import", sync(async (ctx) => {
    const user = futureUser(ctx);
    needAi();
    const b = await readJson(ctx.req, 128 * 1024);
    return aiCall(() => K.importCv(user, b.text, kit));
  }));
  router.post("/api/career/cv/polish", sync(async (ctx) => {
    const user = futureUser(ctx);
    needAi();
    const b = await readJson(ctx.req);
    return aiCall(() => K.polishCv(user, b.cv, b.target, kit));
  }));
  // A CV as a PDF or Word file, read on the server without AI (so it costs nothing) and handed back as text.
  router.post("/api/career/cv-file", sync(async (ctx) => {
    futureUser(ctx);
    const b = await readJson(ctx.req, 7 * 1048576);
    return K.cvFileText(b.name, b.data);
  }));
  router.get("/api/career/cgpa", sync((ctx) => K.getCgpa(futureUser(ctx))));
  router.put("/api/career/cgpa", sync(async (ctx) => K.saveCgpa(futureUser(ctx), (await readJson(ctx.req)).cgpa)));
  router.get("/api/career/passport", sync((ctx) => K.passportState(futureUser(ctx), config.origin || requestOrigin(ctx.req))));
  router.put("/api/career/passport", sync(async (ctx) => K.setPassport(futureUser(ctx), !!(await readJson(ctx.req)).on, config.origin || requestOrigin(ctx.req))));
  router.get("/api/future/brief", sync(async (ctx) => {
    const user = futureUser(ctx);
    needAi();
    return aiCall(() => F.dailyBrief(user, { assertBudget }));
  }));

  /* ---------- Study Circles ---------- */
  const circleUser = (ctx) => {
    const user = requireUser(ctx);
    if (!featureOn("circles", user)) throw new HttpError(403, "Study Circles are switched off at the moment.");
    return user;
  };
  router.get("/api/circles", (ctx) => C.circlesHome(circleUser(ctx)));
  router.post("/api/circles/opt-in", sync(async (ctx) => {
    const user = circleUser(ctx);
    const b = await readJson(ctx.req);
    if (b.on && !b.agree) throw new HttpError(400, "Agree to the circle rules to join.");
    C.setCirclesOn(user, !!b.on);
    return C.circlesHome(db.get("SELECT * FROM users WHERE id=?", user.id));
  }));
  router.get("/api/circles/search", sync((ctx) => ({ circles: C.searchCircles(circleUser(ctx), ctx.url.searchParams.get("q") || "") })));
  router.post("/api/circles/start", sync(async (ctx) => {
    const user = circleUser(ctx);
    const b = await readJson(ctx.req);
    return C.startSubjectCircle(user, b.name);
  }));
  router.post("/api/circles/blocks/clear", sync((ctx) => { C.unblockAll(circleUser(ctx)); return { ok: true }; }));
  router.post("/api/circles/report", sync(async (ctx) => C.report(circleUser(ctx), await readJson(ctx.req))));
  router.post("/api/circles/block", sync(async (ctx) => C.blockAuthor(circleUser(ctx), await readJson(ctx.req))));
  router.get("/api/circles/post/:id", sync((ctx) => C.postThread(circleUser(ctx), ctx.params.id)));
  router.delete("/api/circles/post/:id", sync((ctx) => { C.deleteOwn(circleUser(ctx), "post", ctx.params.id); return { ok: true }; }));
  router.post("/api/circles/post/:id/replies", sync(async (ctx) => C.createReply(circleUser(ctx), ctx.params.id, await readJson(ctx.req))));
  router.delete("/api/circles/reply/:id", sync((ctx) => { C.deleteOwn(circleUser(ctx), "reply", ctx.params.id); return { ok: true }; }));
  router.post("/api/circles/reply/:id/helpful", sync((ctx) => C.toggleHelpful(circleUser(ctx), ctx.params.id)));
  // Circle ids hold a colon ("i:u-university-of-lagos"), so they travel encoded.
  router.get("/api/circles/c/:id", sync((ctx) => C.circleFeed(circleUser(ctx), decodeURIComponent(ctx.params.id), { kind: ctx.url.searchParams.get("kind") || "", before: ctx.url.searchParams.get("before") || "" })));
  router.post("/api/circles/c/:id/join", sync((ctx) => C.joinCircle(circleUser(ctx), decodeURIComponent(ctx.params.id))));
  router.delete("/api/circles/c/:id/join", sync((ctx) => { C.leaveCircle(circleUser(ctx), decodeURIComponent(ctx.params.id)); return { ok: true }; }));
  router.post("/api/circles/c/:id/posts", sync(async (ctx) => C.createPost(circleUser(ctx), decodeURIComponent(ctx.params.id), await readJson(ctx.req))));

  /* ---------- administrators: Community ---------- */
  router.get("/api/admin/community", (ctx) => {
    requireAdmin(ctx);
    return { reports: C.moderationQueue(), institutions: pendingInstitutions(), banned: C.bannedList(), circles: C.circleStats(), future: F.futureStats() };
  });
  router.post("/api/admin/community/moderate", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    if (!["keep", "remove", "ban"].includes(b.action) || !["post", "reply"].includes(b.target)) throw new HttpError(400, "Choose what to do.");
    C.moderate(admin, b);
    adminLog(admin, `circle-${b.action}`, b.id);
    return { ok: true };
  });
  router.post("/api/admin/community/unban", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    try { C.banUser(admin, String(b.userId || ""), false); } catch (e) { throw new HttpError(404, e.message); }
    adminLog(admin, "circle-unban", b.userId);
    return { ok: true };
  });
  router.post("/api/admin/community/institution/:id", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    let r;
    try { r = decideInstitution(ctx.params.id, !!b.approve, admin, b); } catch (e) { throw new HttpError(404, e.message); }
    adminLog(admin, b.approve ? "institution-approve" : "institution-reject", r.name);
    return { ok: true };
  });
}
