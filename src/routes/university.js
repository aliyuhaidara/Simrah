// v1.44 University courses: learners find their department's courses on the web and build any of them into lessons;
// administrators do the same straight into the catalogue, or upload their own material for a course.
//   GET  /api/uni/prefill                     the learner's university, course of study and level from their profile
//   POST /api/uni/find                        { institution, programme, level, semester } → the course list
//   POST /api/uni/courses/:id/add             adds it from the catalogue, or builds it from its outline
//   GET  /api/admin/uni                       recent searches and what is in the catalogue
//   POST /api/admin/uni/find                  the same search ({ fresh: true } searches again)
//   POST /api/admin/uni/build                 { ids } builds courses into the catalogue
//   POST /api/admin/uni/courses               adds a course by hand
//   POST /api/admin/uni/courses/:id/upload    a draft course for the administrator's own files, listed when built
import { assertUniAllowance, assertWebSearch } from "../plans.js";
import { randomUUID } from "node:crypto";
import { unlimited } from "../access.js";
import { aiEnabled, webSearchEnabled } from "../config.js";
import { featureOn } from "../control.js";
import { db, json, now, parse } from "../db.js";
import { HttpError, readJson } from "../http.js";
import { readProfile } from "../engine/profile.js";
import { enqueueSyllabus } from "../pipeline.js";
import { addToLibrary } from "../catalogue.js";
import { UNI_PREFIX, addCourse, courseById, courseFromCode, courseName, findStatus, publicCourse, searchKey, startFind } from "../university.js";
import { CREDENTIAL_LEVELS } from "../uniCodes.js";

const MAX_SEARCHES_PER_DAY = 10; // new web searches by one learner (a list found before is free)
const MAX_BUILDS_PER_DAY = 4;
const dayAgo = () => new Date(Date.now() - 86_400_000).toISOString();

export function registerUniversity(router, { requireUser, requireAdmin, assertBudget, adminLog }) {
  const learner = (ctx) => {
    const user = requireUser(ctx);
    if (!featureOn("uniCourses", user)) throw new HttpError(403, "Finding university courses is switched off at the moment.");
    return user;
  };

  router.get("/api/uni/prefill", (ctx) => {
    const p = readProfile(learner(ctx));
    return { institution: p.institution || "", programme: p.programme || "", level: p.level || "", web: webSearchEnabled(), ai: aiEnabled() };
  });

  router.post("/api/uni/find", async (ctx) => {
    const user = learner(ctx);
    const b = await readJson(ctx.req);
    const key = searchKey(b);
    const known = db.get("SELECT 1 FROM uni_searches WHERE key=?", key);
    if (!known || b.fresh) {
      if (!unlimited(user) && db.get("SELECT COUNT(*) AS n FROM uni_searches WHERE created_by=? AND created_at>=?", user.id, dayAgo()).n >= MAX_SEARCHES_PER_DAY)
        throw new HttpError(429, "That's plenty of searches for today. Try again tomorrow.");
      assertWebSearch(user); // v1.47 the plan's new web searches a day
      assertBudget();
    }
    return startFind({ ...b, fresh: !!b.fresh && unlimited(user) }, user);
  });
  router.get("/api/uni/find/:key", (ctx) => { learner(ctx); return findStatus(decodeURIComponent(ctx.params.key)); });

  // v2.43 one course by its code (no web search, no AI): "CSC 201", plus the title if Simrah doesn't know it yet.
  router.post("/api/uni/code", async (ctx) => courseFromCode(await readJson(ctx.req), learner(ctx)));
  // v2.43 a professional certification or licensing exam by name and awarding body (its outline is found when built).
  router.post("/api/uni/credential", async (ctx) => {
    const user = learner(ctx);
    const b = await readJson(ctx.req);
    const name = String(b.name || "").trim().slice(0, 140), body = String(b.body || "").trim().slice(0, 120);
    const level = CREDENTIAL_LEVELS[b.kind === "licence" ? 1 : 0];
    if (name.length < 2 || body.length < 2) throw new HttpError(400, "Type the certification or licence and the body that awards it.");
    const same = db.get("SELECT * FROM uni_courses WHERE level=? AND lower(title)=lower(?) AND lower(institution)=lower(?) LIMIT 1", level, name, body);
    return { course: publicCourse(same || addCourse({ institution: body, programme: b.kind === "licence" ? "Licensing exam" : "Professional certification", level, title: name, about: String(b.about || "").slice(0, 300), source: "code" }, user)) };
  });

  router.post("/api/uni/courses/:id/add", async (ctx) => {
    const user = learner(ctx);
    const c = courseById(ctx.params.id);
    if (!c) throw new HttpError(404, "That course is no longer listed. Search again.");
    // In the catalogue already: a copy, free and at once.
    const entry = c.catalogue_id && db.get("SELECT * FROM catalogue WHERE id=? AND status='listed'", c.catalogue_id);
    if (entry) { const r = addToLibrary(entry, user); return { packId: r.packId, already: r.already, ready: true }; }
    const subject = UNI_PREFIX + c.id;
    const mine = db.get("SELECT id FROM packs WHERE user_id=? AND syllabus LIKE ?", user.id, `%"subject":"${subject}"%`);
    if (mine) return { packId: mine.id, already: true };
    if (!aiEnabled()) throw new HttpError(400, "Courses are written by the AI tutor, which isn't switched on yet.");
    assertUniAllowance(user); // v1.47 the plan's university courses a month
    assertBudget();
    if (!unlimited(user)) {
      const today = db.get("SELECT COUNT(*) AS n FROM packs WHERE user_id=? AND syllabus LIKE '%\"track\":\"uni\"%' AND created_at>=?", user.id, dayAgo()).n;
      if (today >= MAX_BUILDS_PER_DAY) throw new HttpError(429, "That's plenty of new courses for one day. Start on the lessons you have, and add more tomorrow.");
    }
    if (db.get("SELECT COUNT(*) AS n FROM packs WHERE user_id=?", user.id).n >= 50) throw new HttpError(400, "You have reached the limit of 50 courses. Delete one you've finished first.");
    const id = "p_" + randomUUID();
    const color = db.get("SELECT COUNT(*) AS n FROM packs WHERE user_id=?", user.id).n % 6;
    db.run("INSERT INTO packs (id, user_id, title, status, color, syllabus, created_at, updated_at) VALUES (?,?,?,'processing',?,?,?,?)",
      id, user.id, `${courseName(c)} · ${c.level}`.slice(0, 100), color, json({ subject, track: "uni", count: parse(c.outline, []).length || null }), now(), now());
    enqueueSyllabus(id, user.id);
    return { packId: id, already: false };
  });

  /* ---------- administration ---------- */
  router.get("/api/admin/uni", (ctx) => {
    requireAdmin(ctx);
    const searches = db.all("SELECT s.*, (SELECT COUNT(*) FROM uni_courses c WHERE c.search_key=s.key) AS courses, (SELECT COUNT(*) FROM uni_courses c WHERE c.search_key=s.key AND c.catalogue_id IS NOT NULL) AS listed FROM uni_searches s ORDER BY s.created_at DESC LIMIT 60");
    const listed = db.get("SELECT COUNT(*) AS n FROM uni_courses WHERE catalogue_id IS NOT NULL").n;
    return { web: webSearchEnabled(), ai: aiEnabled(), listed, searches: searches.map((s) => ({ key: s.key, institution: s.institution, programme: s.programme, level: s.level, semester: s.semester || "", courses: s.courses, listed: s.listed, hits: s.hits, at: s.created_at })) };
  });
  router.post("/api/admin/uni/find", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    if (!db.get("SELECT 1 FROM uni_searches WHERE key=?", searchKey(b)) || b.fresh) assertBudget();
    return startFind(b, admin);
  });
  router.get("/api/admin/uni/find/:key", (ctx) => { requireAdmin(ctx); return findStatus(decodeURIComponent(ctx.params.key)); });
  router.post("/api/admin/uni/build", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const ids = (Array.isArray(b.ids) ? b.ids : []).map(String).slice(0, 40);
    if (!ids.length) throw new HttpError(400, "Choose the courses to build.");
    if (!aiEnabled()) throw new HttpError(400, "Courses are written by the AI tutor, which isn't switched on yet.");
    assertBudget();
    let started = 0, skipped = 0;
    for (const cid of ids) {
      const c = courseById(cid);
      if (!c) { skipped++; continue; }
      const subject = UNI_PREFIX + c.id;
      if ((c.catalogue_id && db.get("SELECT 1 FROM catalogue WHERE id=? AND status='listed'", c.catalogue_id)) || db.get("SELECT 1 FROM packs WHERE user_id='system' AND syllabus LIKE ?", `%"subject":"${subject}"%`)) { skipped++; continue; }
      const id = "p_" + randomUUID();
      db.run("INSERT INTO packs (id, user_id, title, status, color, syllabus, created_at, updated_at) VALUES (?,?,?,'processing',?,?,?,?)",
        id, "system", `${courseName(c)} · ${c.level}`.slice(0, 100), started % 6, json({ subject, track: "uni", count: parse(c.outline, []).length || null }), now(), now());
      enqueueSyllabus(id, admin.id);
      started++;
    }
    adminLog(admin, "uni-build", String(started), ids.join(", ").slice(0, 200));
    return { started, skipped };
  });
  router.post("/api/admin/uni/courses", async (ctx) => {
    const admin = requireAdmin(ctx);
    const c = addCourse(await readJson(ctx.req), admin);
    adminLog(admin, "uni-course", c.id, `${courseName(c)} (${c.institution}, ${c.level})`);
    return publicCourse(c);
  });
  router.post("/api/admin/uni/courses/:id/upload", (ctx) => {
    const admin = requireAdmin(ctx);
    const c = courseById(ctx.params.id);
    if (!c) throw new HttpError(404, "That course is no longer listed.");
    const id = "p_" + randomUUID();
    db.run("INSERT INTO packs (id, user_id, title, status, color, uni_course, created_at, updated_at) VALUES (?,?,?,'draft',0,?,?,?)", id, admin.id, `${courseName(c)} · ${c.level}`.slice(0, 100), c.id, now(), now());
    adminLog(admin, "uni-upload", c.id, courseName(c));
    return { packId: id };
  });
  router.get("/api/admin/uni/list", (ctx) => {
    requireAdmin(ctx);
    const key = String(ctx.url.searchParams.get("key") || "");
    const s = db.get("SELECT * FROM uni_searches WHERE key=?", key);
    if (!s) throw new HttpError(404, "That search is no longer kept.");
    return { key, institution: s.institution, programme: s.programme, level: s.level, semester: s.semester || "", note: s.note || "", web: !!s.web, sources: parse(s.sources, []),
      courses: db.all("SELECT * FROM uni_courses WHERE search_key=? ORDER BY semester, code, title", key).map(publicCourse) };
  });
}
