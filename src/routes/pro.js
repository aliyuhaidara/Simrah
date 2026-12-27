// v2.93 /api/pro: the Professional Center for learners, and /api/admin/pro: the course builder.
import { createReadStream, existsSync } from "node:fs";
import { resolve } from "node:path";
import { aiEnabled, config } from "../config.js";
import { db } from "../db.js";
import { HttpError, readJson } from "../http.js";
import { spend } from "../future.js";
import * as B from "../pro/build.js";
import * as L from "../pro/learn.js";
import { ensure, proUser } from "../pro/store.js";

export function registerPro(router, { requireUser, requireAdmin, adminLog, assertBudget }) {
  B.setBudget(assertBudget); setTimeout(() => { try { B.resumeJobs(); } catch (e) { console.warn("[pro]", e.message); } }, 3000).unref?.();
  const me = (ctx) => proUser(requireUser(ctx)), get = (p, fn) => router.get(`/api/pro${p}`, (ctx) => fn(me(ctx), ctx)), write = (m, p, fn) => router[m](`/api/pro${p}`, async (ctx) => { const u = me(ctx); return fn(u, m === "delete" ? {} : await readJson(ctx.req), ctx); });
  const withAi = async (user, fn) => { if (!aiEnabled()) throw new HttpError(503, "This needs the AI, which isn't switched on. Lessons, questions and mocks still work."); assertBudget(); try { spend(user); } catch (e) { throw new HttpError(e.status || 429, e.message); } try { return await fn(); } catch (e) { if (e instanceof HttpError) throw e; console.warn("[pro]", e.message); throw new HttpError(503, "Simrah couldn't finish that just now. Please try again in a moment."); } };
  const q = (ctx, k) => ctx.url.searchParams.get(k) || "";
  get("", (u) => L.hub(u)); get("/catalogue", (u, ctx) => L.catalogue(u, q(ctx, "q"))); write("post", "/want", (u, b) => L.want(u, b));
  get("/courses/:id", (u, ctx) => L.courseHome(u, ctx.params.id)); write("post", "/courses/:id/join", (u, b, ctx) => L.join(u, ctx.params.id, b)); write("delete", "/courses/:id/join", (u, _b, ctx) => L.leave(u, ctx.params.id));
  get("/courses/:id/practice", (u, ctx) => L.practice(u, ctx.params.id, Object.fromEntries(ctx.url.searchParams)));
  get("/lessons/:id", (u, ctx) => L.openLesson(u, ctx.params.id)); write("post", "/lessons/:id/done", (u, b, ctx) => L.lessonDone(u, ctx.params.id, b.score)); write("post", "/lessons/:id/ask", (u, b, ctx) => withAi(u, () => L.explain(u, ctx.params.id, b.question)));
  write("post", "/answers", (u, b) => L.answer(u, b)); write("post", "/mark", (u, b) => withAi(u, () => L.markAnswer(u, b))); write("post", "/report", (u, b) => L.report(u, b));
  write("post", "/courses/:id/mock", (u, b, ctx) => L.startMock(u, ctx.params.id, b.paper)); get("/mocks/:id", (u, ctx) => { const m = L.mock(u, ctx.params.id); return m.finished ? { ...m, busy: L.isMarking(m.id) } : { ...m, saved: L.savedAnswers(u, m.id) }; });
  write("put", "/mocks/:id", (u, b, ctx) => L.saveMock(u, ctx.params.id, b.answers)); write("post", "/mocks/:id", (u, b, ctx) => { let mark = true; try { assertBudget(); } catch { mark = false; } const m = L.submitMock(u, ctx.params.id, b.answers, { mark }); return { ...m, busy: L.isMarking(m.id) }; }); write("post", "/mocks/:id/self", (u, b, ctx) => L.selfMark(u, ctx.params.id, b));
  get("/map", (u) => L.careerMap(u)); write("post", "/map", (u, b) => withAi(u, () => L.drawMap(u, b))); write("patch", "/map", (u, b) => L.tickMap(u, b));
  get("/licences", (u) => ({ licences: L.licences(u) })); write("post", "/licences", (u, b) => L.saveLicence(u, "", b)); write("patch", "/licences/:id", (u, b, ctx) => L.saveLicence(u, ctx.params.id, b)); write("delete", "/licences/:id", (u, _b, ctx) => L.dropLicence(u, ctx.params.id));
  router.get("/api/pro/resources/:id/file", (ctx) => {
    const u = me(ctx), r = db.get("SELECT r.*, c.status FROM pro_resources r JOIN pro_courses c ON c.id=r.course_id WHERE r.id=?", ctx.params.id); if (!r?.path || (r.status !== "live" && u.role !== "admin")) throw new HttpError(404, "That file isn't here any more."); const file = resolve(config.dataDir, "uploads", r.path); if (!existsSync(file)) throw new HttpError(404, "That file isn't here any more.");
    const ext = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "text/plain": "txt" }[r.mime] || (/word/.test(r.mime) ? "docx" : /presentation/.test(r.mime) ? "pptx" : "bin"), name = `${r.title.replace(/[^\w .-]+/g, "").replace(/\.\w{2,4}$/, "").trim() || "document"}.${ext}`;
    ctx.res.writeHead(200, { "Content-Type": r.mime || "application/octet-stream", "Content-Length": r.bytes, "Content-Disposition": `attachment; filename="${name}"`, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=3600" }); createReadStream(file).pipe(ctx.res);
  });

  const admin = (ctx) => { const a = requireAdmin(ctx); ensure(); return a; }, A = (m, p, fn) => router[m](`/api/admin/pro${p}`, async (ctx) => { const a = admin(ctx); return fn(ctx, a, m === "get" || m === "delete" ? {} : await readJson(ctx.req, 3 * 1048576)); });
  A("get", "", () => ({ courses: B.adminList(), wanted: L.wanted(), reports: L.reports(), importable: B.importable(), ai: aiEnabled() }));
  A("post", "", (ctx, a, b) => { const r = B.createCourse(a, b); adminLog(a, "pro-course", r.id, b.name || b.cred); if (b.auto && !r.already) B.startMap(r.id, a, { auto: true }); return r; });
  A("post", "/import", (ctx, a, b) => { const r = B.importCourse(a, b.id); adminLog(a, "pro-import", r.id); return r; }); A("post", "/reports/:rid/close", (ctx) => ({ reports: L.closeReport(ctx.params.rid) }));
  A("get", "/:id", (ctx) => B.courseAdmin(ctx.params.id)); A("patch", "/:id", (ctx, a, b) => { const r = B.editCourse(ctx.params.id, b); if (b.status) adminLog(a, `pro-${b.status}`, r.id, r.name); return r; }); A("delete", "/:id", (ctx, a) => { const name = B.deleteCourse(ctx.params.id); adminLog(a, "pro-delete", ctx.params.id, name); return { ok: true }; });
  A("get", "/:id/text/:which", (ctx) => B.sourceText(ctx.params.id, ctx.params.which)); A("get", "/:id/people", (ctx) => ({ people: L.people(ctx.params.id), hardest: L.hardest(ctx.params.id) })); A("get", "/:id/progress", (ctx) => B.progress(ctx.params.id));
  A("post", "/:id/map", (ctx, a, b) => B.startMap(ctx.params.id, a, { auto: !!b.auto })); A("put", "/:id/outline", (ctx, _a, b) => B.saveOutline(ctx.params.id, b.papers)); A("post", "/:id/build", (ctx, a, b) => B.build(ctx.params.id, a, b)); A("post", "/:id/stop", (ctx) => B.stopJobs(ctx.params.id)); A("post", "/:id/past", (ctx, a, b) => B.addPast(ctx.params.id, a, b));
  A("get", "/:id/questions", (ctx) => B.adminQuestions(ctx.params.id, Object.fromEntries(ctx.url.searchParams))); A("post", "/:id/questions", (ctx, _a, b) => B.saveQuestion(ctx.params.id, "", b)); A("post", "/:id/questions/approve", (ctx, a) => { const n = B.approveAll(ctx.params.id); adminLog(a, "pro-approve", ctx.params.id, `${n} questions`); return { approved: n }; }); A("put", "/:id/questions/:qid", (ctx, _a, b) => B.saveQuestion(ctx.params.id, ctx.params.qid, b)); A("delete", "/:id/questions/:qid", (ctx) => { B.dropQuestion(ctx.params.id, ctx.params.qid); return { ok: true }; });
  A("get", "/:id/lessons/:lid", (ctx) => B.lessonAdmin(ctx.params.id, ctx.params.lid)); A("put", "/:id/lessons/:lid", (ctx, _a, b) => B.saveLesson(ctx.params.id, ctx.params.lid, b)); A("post", "/:id/resources", (ctx, _a, b) => ({ resources: B.addResource(ctx.params.id, b) })); A("delete", "/:id/resources/:rid", (ctx) => ({ resources: B.dropResource(ctx.params.id, ctx.params.rid) }));
  router.put("/api/admin/pro/:id/file", async (ctx) => { const a = admin(ctx); return B.takeFile(ctx.params.id, a, ctx.req, Object.fromEntries(ctx.url.searchParams)); });
}
