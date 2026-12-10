// v1.45 Administration → Build ahead: promotion papers, Knowledge Library lessons and Future-ready lessons written
// before learners ask, skipping whatever already exists (src/buildAhead.js).
//   GET  /api/admin/build-ahead               what is written, what is being built, and the runner's progress
//   POST /api/admin/build-ahead/promotion     { ids }   papers, through the build queue (Administration → Builds)
//   POST /api/admin/build-ahead/deen          { subjects }
//   POST /api/admin/build-ahead/deep          { subjects }  v1.53 Deen Academy's lessons in full (subjects = the school's nine)
//   POST /api/admin/build-ahead/future        { who: "job"|"course"|"jss"|"ss", name, industry }
//   POST /api/admin/build-ahead/chef          { cuisines, lang? }  v1.59 Chef Simrah's recipes (lang "ha" for Hausa)
//   POST /api/admin/build-ahead/trivia        { cats, rounds }  v1.61 Brain Games questions, 20 per round
//   POST /api/admin/build-ahead/stop          stops the runner after the lesson it is writing
import { readJson } from "../http.js";
import { buildAheadOverview, buildChef, buildTrivia, buildDeen, buildDeepAhead, buildFuture, buildPromo, buildSchoolStoryboards, buildCertificationAhead, buildCustomCertificationAhead, searchBuildAheadCredentials, searchBuildAheadCredentialDirectory, runStatus, stopRun } from "../buildAhead.js";

export function registerBuildAhead(router, { requireAdmin, adminLog }) {
  router.get("/api/admin/build-ahead", (ctx) => { requireAdmin(ctx); return buildAheadOverview(); });
  router.get("/api/admin/build-ahead/certifications", (ctx) => {
    requireAdmin(ctx);
    const query = ctx.url.searchParams.get("q") || "";
    try { return { results: searchBuildAheadCredentials(query) }; }
    catch (error) {
      // A failed progress/status lookup must never prevent an administrator from finding and building a credential.
      console.error("[build-ahead] Certification search fell back to directory-only results:", error);
      return { results: searchBuildAheadCredentialDirectory(query), warning: "Saved course progress could not be read. Search still works, and you can start or retry this course build." };
    }
  });
  router.post("/api/admin/build-ahead/certification", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const r = buildCertificationAhead(b.id, admin, { expand: !!b.expand });
    adminLog(admin, "build-ahead", "certification", `${r.state}: ${r.name}`.slice(0, 200));
    return { ...r, ...buildAheadOverview() };
  });
  router.post("/api/admin/build-ahead/certification/custom", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req, 8_000);
    const r = buildCustomCertificationAhead(b, admin);
    adminLog(admin, "build-ahead", "certification", `${r.state}: ${r.name}`.slice(0, 200));
    return { ...r, ...buildAheadOverview() };
  });
  router.post("/api/admin/build-ahead/promotion", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const r = buildPromo(b.ids);
    adminLog(admin, "build-ahead", "promotion", `${r.started} papers started, ${r.skipped} already written or building`);
    return { ...r, ...buildAheadOverview() };
  });
  router.post("/api/admin/build-ahead/storyboards", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 8_000);
    const run = buildSchoolStoryboards(b.keys, admin.id);
    adminLog(admin, "build-ahead", "storyboards", `${run.total} school/IJMB animated lessons queued`);
    return { ...buildAheadOverview(), run };
  });
  router.post("/api/admin/build-ahead/deen", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const run = await buildDeen(b.subjects);
    adminLog(admin, "build-ahead", "deen", `${run.total} Knowledge Library lessons checked: ${(b.subjects || []).join(", ")}`.slice(0, 200));
    return buildAheadOverview();
  });
  router.post("/api/admin/build-ahead/deep", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const run = await buildDeepAhead(b.subjects, { lang: String(b.lang || "") });
    adminLog(admin, "build-ahead", "deep", `${run.total} Deen Academy lessons in full checked: ${(b.subjects || []).join(", ")}`.slice(0, 200));
    return buildAheadOverview();
  });
  router.post("/api/admin/build-ahead/future", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const run = await buildFuture(b);
    adminLog(admin, "build-ahead", "future", run.label.slice(0, 200));
    return buildAheadOverview();
  });
  router.post("/api/admin/build-ahead/chef", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const run = await buildChef(b.cuisines, { lang: String(b.lang || "") });
    adminLog(admin, "build-ahead", "chef", `${run.total} recipes checked: ${(b.cuisines || []).join(", ")}`.slice(0, 200));
    return buildAheadOverview();
  });
  router.post("/api/admin/build-ahead/trivia", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const run = await buildTrivia(b.cats, b.rounds);
    adminLog(admin, "build-ahead", "trivia", `${run.total} rounds of 20 trivia questions: ${(b.cats || []).join(", ")}`.slice(0, 200));
    return buildAheadOverview();
  });
  router.post("/api/admin/build-ahead/stop", (ctx) => { requireAdmin(ctx); stopRun(); return runStatus(); });
}
