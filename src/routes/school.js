import { randomUUID } from "node:crypto";
import { mkdirSync, openSync, readSync, closeSync } from "node:fs";
import { rm } from "node:fs/promises";
import { resolve } from "node:path";
import { emitEvent } from "../webhooks.js";
import { unlimited } from "../access.js";
import { aiEnabled, config, webSearchEnabled } from "../config.js";
import { db, json, now } from "../db.js";
import { HttpError, readJson, saveBody } from "../http.js";
import { featureOn } from "../control.js";
import { getContact, getSetting, getUsdNgn, liveUsdNgn, putSetting } from "../settings.js";
import { notifyUser } from "../inbox.js";
import { mailEnabled, sendMail } from "../notify/mailer.js";
import { learnerType, readProfile } from "../engine/profile.js";
import { enqueuePast, enqueueSyllabus } from "../pipeline.js";
import { CREDENTIALS, QUALIFICATIONS, credentialPricing, suggestCredentials } from "../data/certifications.js";
import { canonicalCourse, TRACKS, cachedCount, combinationFor, ijmbCombinationFor, examDetail, existingCourse, publishSchoolCourse, schoolCourses, schoolEntry, schoolKey, schoolOptions, subjectDetail, syllabusFor, syllabusFromKey, systemCourse } from "../school.js";
import { addToLibrary, appendLessonEntry, refreshEntry, refreshLessonEntry, shareCourse } from "../catalogue.js";
import { assertSchoolAllowance } from "../plans.js";
import { detectKind } from "../extract/index.js";
import { completeJson } from "../engine/ai.js";
import { depthReport, lessonSteps, setDeepen } from "../lessonDepth.js";
import { queueUpgrades } from "../pipeline.js";
import { adminTextBooks } from "../library.js";

const str = (v, max) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");
const lessonWords = (v) => String(v || "").split(/\s+/).filter(Boolean).length;
const SCHOOL_LESSON_OUTLINE = `Use these exact section headings in this order so upgraded lessons follow one consistent teaching pattern:
### 1. Why this topic matters
### 2. What you need to know first
### 3. The core idea, step by step
### 4. Worked examples
### 5. A contextual visual guide (only when accurate and useful)
### 6. Common mistakes and how to avoid them
### 7. Applying it in WAEC, NECO, JAMB or IJMB questions
### 8. Summary and quick self-check
Use the correct pathway in section 7: SS/WAEC/NECO share the senior-secondary curriculum; JAMB and IJMB are separate pathways with their own depth and question style. For any visual, explain the context, every label, and how it connects to the worked example. Never invent a diagram, label, quantity or relationship. Do not use ASCII art or empty boxes. Omit the visual section's diagram if the topic has no suitable accurate visual, and write one sentence explaining why no diagram is needed.`;
async function lengthenSchoolLesson(lesson, { course, subject, track, userId, topicId = "" }) {
  const identity = topicId ? `topicId: ${topicId}` : `title: ${lesson?.title || "the supplied lesson"}`;
  let current = lesson;
  for (let attempt = 0; attempt < 2 && lessonWords(current?.content) < 1800; attempt++) {
    try {
      const generated = await completeJson({
        system: "You are Simrah, an expert Nigerian curriculum teacher. Expand the supplied lesson into a complete, accurate lesson with at least 1,800 words in its content. Return JSON only. Keep the exact topic, pathway, and facts. Never invent a diagram, label, value, or relationship; explain a visual only when it is accurate and connected to the worked example.",
        messages: [{ role: "user", content: `Course: ${course}\nSubject: ${subject}\nPathway: ${track}\nKeep ${identity} exactly. Preserve the topic, level, facts, and existing useful explanation. Expand to 1,800–2,200 words and use this shared section order:\n${SCHOOL_LESSON_OUTLINE}\nShow each equation or derivation one line at a time and say what changed. Every example and visual must use the stated pathway and this topic's context. Do not pad, repeat, or use ASCII art.\nCurrent lesson (${lessonWords(current?.content)} words):\n${JSON.stringify(current)}` }],
        maxTokens: 9000, purpose: "school-lesson-lengthen", userId,
      });
      current = { ...current, ...generated, ...(topicId ? { topicId } : {}) };
    } catch (error) {
      throw new HttpError(502, `Simrah couldn't expand the short lesson: ${error.message}`);
    }
  }
  if (lessonWords(current?.content) < 1800) throw new HttpError(502, `The lesson is still short after two expansion attempts (${lessonWords(current.content)} words; 1,800 required). Try this lesson again later.`);
  return current;
}
const MAX_SCHOOL_COURSES = 30;
const MAX_NEW_PER_DAY = 8;

/*
 * v1.5 route group:
 *   /api/school…   the secondary school hub (curriculum subjects, BECE / WAEC / NECO / JAMB tutorials)
 *   /api/career    certification and membership suggestions for working learners
 *   /api/support…  the help page: contact details and "report a problem", answered from Administration
 */
export function registerSchool(router, { requireUser, requireAdmin, assertBudget, adminLog }) {
  const schoolOn = (user) => { if (!featureOn("school", user)) throw new HttpError(404, "The school hub is switched off."); };

  router.get("/api/school/options", () => schoolOptions());

  /** The hub: the learner's class, subjects and exams, and the school courses they have started. */
  router.get("/api/school", (ctx) => {
    const user = requireUser(ctx);
    schoolOn(user);
    const p = readProfile(user);
    const opts = schoolOptions();
    const senior = /^SS|Finished|IJMB/.test(p.schoolClass || "");
    const ijmb = /IJMB/.test(p.schoolClass || "") || (p.exams || []).includes("IJMB");
    const mine = (p.subjects || []).map((id) => opts.subjects.find((s) => s.id === id)).filter(Boolean);
    return {
      profile: { schoolClass: p.schoolClass || null, stream: p.stream || null, exams: p.exams || [], examYear: p.examYear || null, dreamCourse: p.dreamCourse || null },
      subjects: mine.length ? mine : opts.subjects.filter((s) => s.core && (s.stage === "both" || s.stage === (senior ? "senior" : "junior"))),
      allSubjects: opts.subjects,
      exams: opts.exams,
      courses: schoolCourses(user.id),
      combination: ijmb && !(p.exams || []).includes("JAMB") ? null : combinationFor(p.dreamCourse),
      ijmbCombination: ijmb ? ijmbCombinationFor(p.dreamCourse) : null, // v1.63
      ijmb,
      ai: aiEnabled(),
    };
  });

  router.get("/api/school/subjects/:id", (ctx) => {
    const user = requireUser(ctx);
    schoolOn(user);
    const s = subjectDetail(ctx.params.id);
    if (!s) throw new HttpError(404, "That subject isn't in the curriculum list.");
    const instant = db.all("SELECT school_key FROM catalogue WHERE status='listed' AND school_key LIKE ?", `${s.id}|%`).map((e) => e.school_key.split("|").slice(1).join("|"));
    return { ...s, courses: schoolCourses(user.id).filter((c) => c.subject === s.id), ready: cachedCount(s.id), instant, ai: aiEnabled() };
  });

  router.get("/api/school/exams/:id", (ctx) => {
    const user = requireUser(ctx);
    schoolOn(user);
    const e = examDetail(ctx.params.id);
    if (!e) throw new HttpError(404, "That exam isn't listed.");
    return { ...e, courses: schoolCourses(user.id).filter((c) => c.track === e.id) };
  });

  /** Starts (or opens) a school course: a class's scheme of work, or BECE / WAEC / NECO / JAMB prep for one subject. */
  router.post("/api/school/start", async (ctx) => {
    const user = requireUser(ctx);
    schoolOn(user);
    const b = await readJson(ctx.req);
    return startSchool(user, b);
  });

  /**
   * Starts (or opens) one school course for a learner. A subject someone built before comes straight from the
   * catalogue (a copy, ready at once, no AI cost); otherwise Simrah builds it and it joins the catalogue when done.
   */
  function startSchool(user, b0, { forCatalogue = false } = {}) {
    const b = canonicalCourse(b0);
    const track = TRACKS.includes(b.track) ? b.track : "class";
    // An administrator building for the catalogue: the course belongs to the catalogue ("system"), not to their library.
    const owner = forCatalogue ? "system" : user.id;
    const have = forCatalogue ? systemCourse(String(b.subject || ""), track, b.cls)?.id : existingCourse(user.id, String(b.subject || ""), track, b.cls);
    if (have) return { packId: have, already: true };
    let plan;
    try { plan = syllabusFor(String(b.subject || ""), track, b.cls); } catch (e) { throw new HttpError(400, e.message); }
    const key = schoolKey(plan.subject.id, track, b.cls);
    const entry = schoolEntry(key);
    if (user.role !== "admin") {
      const count = db.get("SELECT COUNT(*) AS n FROM packs WHERE user_id=? AND syllabus IS NOT NULL", user.id).n;
      if (count >= MAX_SCHOOL_COURSES) throw new HttpError(409, `You have ${count} school courses. Delete one you've finished before starting another.`);
      assertSchoolAllowance(user, { ready: !!entry });
    }
    if (entry && forCatalogue) return { packId: null, already: true };
    if (entry) {
      const r = addToLibrary(entry, user);
      db.run("UPDATE packs SET syllabus=? WHERE id=?", json(syllabusFromKey(key, entry.lessons)), r.packId);
      return { packId: r.packId, already: false, ready: true, lessons: entry.lessons };
    }
    // Lessons another learner already has are free; anything new is written by the AI.
    const ready = cachedCount(plan.subject.id);
    if (!aiEnabled() && ready < plan.topics.length) throw new HttpError(400, "School lessons are written by the AI tutor, which isn't switched on yet. Please try again later.");
    if (ready < plan.topics.length) assertBudget();
    if (!unlimited(user)) {
      const today = db.get("SELECT COUNT(*) AS n FROM packs WHERE user_id=? AND syllabus IS NOT NULL AND catalogue_id IS NULL AND created_at>=?", user.id, new Date(Date.now() - 86_400_000).toISOString()).n;
      if (today >= MAX_NEW_PER_DAY) throw new HttpError(429, "That's plenty of new subjects for one day. Start on the lessons you have, and add more tomorrow.");
    }
    const id = "p_" + randomUUID();
    const color = db.get("SELECT COUNT(*) AS n FROM packs WHERE user_id=?", owner).n % 6;
    db.run("INSERT INTO packs (id, user_id, title, status, color, syllabus, created_at, updated_at) VALUES (?,?,?,'processing',?,?,?,?)",
      id, owner, plan.title, color, json({ subject: plan.subject.id, track, cls: track === "class" ? b.cls : null, count: plan.topics.length }), now(), now());
    enqueueSyllabus(id, user.id);
    return { packId: id, already: false, lessons: plan.topics.length };
  }

  /* ---------- administration: build subjects into the catalogue ---------- */

  /** Every subject with each class and exam it can be built for, and whether it is in the catalogue or being built. */
  router.get("/api/admin/school", (ctx) => {
    requireAdmin(ctx);
    const opts = schoolOptions();
    const entries = new Map(db.all("SELECT school_key, id, status, lessons, adds FROM catalogue WHERE school_key IS NOT NULL").map((e) => [e.school_key, e]));
    const building = new Map();
    // Being written now, or (for the catalogue's own courses) finished but with lessons still waiting for the AI.
    for (const p of db.all("SELECT id, syllabus FROM packs WHERE syllabus IS NOT NULL AND catalogue_id IS NULL AND (status='processing' OR (user_id='system' AND status='ready'))")) {
      const s = JSON.parse(p.syllabus);
      building.set(schoolKey(s.subject, s.track, s.cls), p.id);
    }
    const subjects = opts.subjects.map((s) => {
      const d = subjectDetail(s.id);
      const classes = Object.keys(d.topics || {}).filter((c) => d.topics[c]?.length);
      const junior = classes.some((c) => /^JSS/.test(c));
      const senior = classes.some((c) => /^SS/.test(c));
      const options = [
        ...classes.filter((c) => !/^(JSS|SS)\s*\d/.test(c)).map((c) => ({ track: "class", cls: c, label: c, topics: d.topics[c].length })),
        junior ? { track: "bece", cls: null, label: "BECE", topics: classes.filter((c) => /^JSS/.test(c)).reduce((n, c) => n + d.topics[c].length, 0) } : null,
        senior ? { track: "waec", cls: null, label: "WAEC", topics: classes.filter((c) => /^SS/.test(c)).reduce((n, c) => n + d.topics[c].length, 0) } : null,
        senior ? { track: "neco", cls: null, label: "NECO", topics: classes.filter((c) => /^SS/.test(c)).reduce((n, c) => n + d.topics[c].length, 0) } : null,
        d.jamb?.length || senior ? { track: "jamb", cls: null, label: "JAMB", topics: d.jamb?.length || classes.filter((c) => /^SS/.test(c)).reduce((n, c) => n + d.topics[c].length, 0) } : null,
        d.ijmb ? { track: "ijmb", cls: null, label: "IJMB", topics: d.ijmb.topics.length } : null, // v1.63
      ].filter(Boolean).map((o) => {
        const key = schoolKey(s.id, o.track, o.cls);
        const e = entries.get(key);
        return { ...o, key, state: e ? (e.status === "listed" ? "listed" : e.status) : building.has(key) ? "building" : "none", entryId: e?.id || null, adds: e?.adds || 0, lessonCount: e?.lessons || 0, packId: building.get(key) || null };
      });
      return { id: s.id, name: s.name, emoji: s.emoji, stage: s.stage, group: s.group, options };
    });
    const all = subjects.flatMap((s) => s.options);
    return { ai: aiEnabled(), subjects, totals: { options: all.length, listed: all.filter((o) => o.state === "listed").length, building: all.filter((o) => o.state === "building").length } };
  });

  /** Builds the chosen subjects (up to 20 at a time) in the administrator's library; each joins the catalogue when done. */
  router.post("/api/admin/school/build", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    // Classes first, then the exams: an exam course covers the same topics, so it is then copied, not written again.
    const order = { class: 0, bece: 1, waec: 1, neco: 2, jamb: 3, ijmb: 4 };
    const items = (Array.isArray(b.items) ? b.items : []).slice(0, 20).sort((x, y) => (order[x.track] ?? 0) - (order[y.track] ?? 0));
    if (!items.length) throw new HttpError(400, "Choose at least one subject to build.");
    if (!aiEnabled()) throw new HttpError(400, "Switch the AI tutor on first: school lessons are written by the AI.");
    let started = 0, skipped = 0;
    const errors = [];
    for (const it of items) {
      const { track, cls: itCls } = canonicalCourse(it);
      it.cls = itCls;
      const key = schoolKey(String(it.subject || ""), track, it.cls);
      if (db.get("SELECT 1 FROM catalogue WHERE school_key=?", key)) { skipped++; continue; }
      try {
        const r = startSchool(admin, { subject: it.subject, track, cls: it.cls }, { forCatalogue: true });
        if (r.already) {
          // Built before: if it is finished, list it now; otherwise it is still building.
          if (r.packId && publishSchoolCourse(r.packId)) started++; else skipped++;
        } else started++;
      } catch (e) { errors.push(`${it.subject} ${it.cls || track}: ${e.message}`); }
    }
    adminLog(admin, "school-build", String(started), items.map((i) => `${i.subject}/${i.cls || i.track}`).join(", ").slice(0, 200));
    return { started, skipped, errors };
  });

  const validateSchoolKey = (raw) => {
    const [subject, track, ...rest] = String(raw || "").split("|");
    if (!TRACKS.includes(track)) throw new HttpError(400, "Choose a valid school or IJMB course.");
    const cls = rest.join("|") || null;
    const plan = syllabusFor(subject, track, cls);
    const key = schoolKey(plan.subject.id, track, cls);
    const entry = db.get("SELECT * FROM catalogue WHERE school_key=? AND status='listed'", key);
    // The catalogue points to the exact source pack. Use it if the legacy system-course lookup misses a listed entry.
    const pack = systemCourse(plan.subject.id, track, cls) || (entry?.pack_id ? db.get("SELECT * FROM packs WHERE id=?", entry.pack_id) : null);
    if (!entry) throw new HttpError(409, "Build and publish this course before managing its lessons.");
    if (!pack) throw new HttpError(409, "This course's source lessons are unavailable. Rebuild the course from Administration → School subjects, then try again.");
    const stored = pack.syllabus ? JSON.parse(pack.syllabus) : null;
    if (stored?.subject && (stored.subject !== plan.subject.id || stored.track !== track || (track === "class" && stored.cls !== cls)))
      throw new HttpError(409, "The saved course source does not match this lesson list. Refresh the course list and try again.");
    return { key, subject: plan.subject, track, cls, plan, entry, pack };
  };
  const titleTerms = (value) => String(value || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim().split(/\s+/)
    .filter((word) => word.length > 2 && !new Set(["the", "and", "for", "with", "from", "into", "your", "made", "easy", "ways", "using", "how", "what", "solve", "solving", "maths", "mathematics"]).has(word))
    .map((word) => word.endsWith("ies") ? word.slice(0, -3) + "y" : word.endsWith("ing") ? word.slice(0, -3) : word.endsWith("ed") ? word.slice(0, -2) : word.endsWith("s") && word.length > 4 ? word.slice(0, -1) : word);
  const duplicateTopic = (target, title) => {
    const incoming = new Set(titleTerms(title));
    if (!incoming.size) return null;
    return db.all("SELECT id,title FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord", target.pack.id).map((topic) => {
      const existing = new Set(titleTerms(topic.title));
      const overlap = [...incoming].filter((word) => existing.has(word)).length;
      const coefficient = overlap / Math.min(incoming.size, existing.size || 1);
      const jaccard = overlap / new Set([...incoming, ...existing]).size;
      return { ...topic, overlap, coefficient, jaccard };
    }).filter((topic) => topic.overlap >= 2 && (topic.coefficient >= 0.68 || (topic.overlap >= 3 && topic.jaccard >= 0.42)))
      .sort((a, b) => b.coefficient - a.coefficient || b.jaccard - a.jaccard)[0] || null;
  };
  const stageLesson = (admin, item) => {
    const title = String(item.title || "").trim().replace(/\s+/g, " ").slice(0, 140);
    const summary = String(item.summary || "").trim().slice(0, 1200);
    const content = String(item.content || "").trim().slice(0, 30000);
    if (title.length < 3 || content.split(/\s+/).filter(Boolean).length < 40) throw new HttpError(400, "A lesson draft needs a title and at least 40 words of content.");
    const id = `sld_${randomUUID()}`;
    db.run(`INSERT INTO school_lesson_drafts (id,school_key,title,summary,content,mode,source,book_id,section_id,pages,created_by,created_at,topic_id,publish_mode)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, id, item.key, title, summary, content, item.mode || "detail", item.source || "manual", item.bookId || null, item.sectionId || null, item.pages || null, admin.id, now(), item.topicId || null, item.publishMode || "append");
    return id;
  };
  const autoPublishEnabled = () => true;
  const publishLessonDraft = (admin, draft) => {
    const target = validateSchoolKey(draft.school_key), at = now(), words = draft.content.split(/\s+/).filter(Boolean).length;
    const autoMatched = !draft.topic_id && draft.mode !== "beyond" && /ai/i.test(draft.source || "") ? duplicateTopic(target, draft.title) : null;
    const replaceId = draft.topic_id || autoMatched?.id;
    if ((draft.publish_mode === "replace" || autoMatched) && replaceId) {
      const topic = db.get("SELECT id,title,pack_id FROM topics WHERE id=? AND pack_id=? AND skipped=0", replaceId, target.pack.id);
      if (!topic) throw new HttpError(409, "The original lesson is no longer in this course. The draft was kept for review.");
      const bites = [{ type: "intro", title: topic.title, body: draft.summary || `Learn ${topic.title.toLowerCase()} from first principles.` }, ...lessonSteps(draft.content)];
      db.tx(() => {
        db.run("UPDATE topics SET word_count=?,summary=?,explanation=?,bites=?,engine='ai',ai_pending=0 WHERE id=? AND pack_id=?", words, draft.summary || null, draft.content, json(bites), topic.id, target.pack.id);
        db.run("UPDATE packs SET word_count=(SELECT COALESCE(SUM(word_count),0) FROM topics WHERE pack_id=? AND skipped=0),updated_at=? WHERE id=?", target.pack.id, at, target.pack.id);
        db.run("DELETE FROM school_lesson_drafts WHERE id=?", draft.id);
      });
      try { refreshLessonEntry(target.entry, target.pack, topic.id); }
      catch (error) { console.error("[school] refresh upgraded course snapshot", target.entry.id, error); }
      const mirroredCourses = mirrorSeniorLesson(target, topic.title, draft.summary, draft.content, at);
      adminLog(admin, "school-lesson-reteach-publish", topic.id, `Updated lesson content in place: ${topic.title}`);
      return { title: topic.title, updated: true, mirroredCourses, lessons: db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0", target.pack.id).n };
    }
    const ord = db.get("SELECT COALESCE(MAX(ord),-1)+1 AS n FROM topics WHERE pack_id=? AND skipped=0", target.pack.id).n;
    const topicId = `t_${randomUUID()}`;
    const title = draft.mode === "beyond" ? `Beyond syllabus: ${draft.title}` : draft.title;
    const bites = [{ type: "intro", title, body: draft.summary || `In this lesson, you will learn ${draft.title.toLowerCase()}.` }, ...lessonSteps(draft.content)];
    db.tx(() => {
      db.run(`INSERT INTO topics (id,pack_id,ord,title,source_text,word_count,summary,explanation,bites,engine,skipped,ai_pending,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,'builtin',0,0,?)`, topicId, target.pack.id, ord, title, draft.content, words, draft.summary || null, draft.content, json(bites), at);
      db.run("UPDATE packs SET updated_at=? WHERE id=?", at, target.pack.id);
      appendLessonEntry(target.entry, target.pack, topicId);
      db.run("DELETE FROM school_lesson_drafts WHERE id=?", draft.id);
    });
    adminLog(admin, "school-lesson-publish", target.entry.id, `Published ${title} to ${target.entry.title}`);
    return { title, updated: false, lessons: db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0", target.pack.id).n };
  };
  /** SS class courses and WAEC/NECO use one senior syllabus. Keep every existing course copy in sync by topic title. */
  const mirrorSeniorLesson = (target, title, summary, content, at) => {
    const seniorTrack = (info) => info?.track === "waec" || info?.track === "neco" || (info?.track === "class" && /^SS\s*[123]/i.test(info.cls || ""));
    let sourceInfo;
    try { sourceInfo = JSON.parse(target.pack.syllabus || "{}"); } catch { return 0; }
    if (!seniorTrack(sourceInfo)) return 0; // JAMB and IJMB have distinct syllabuses.
    const canonical = String(title || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const words = String(content || "").split(/\s+/).filter(Boolean).length;
    const allPacks = db.all("SELECT id,syllabus FROM packs WHERE user_id='system' AND syllabus IS NOT NULL");
    let mirrored = 0;
    for (const candidate of allPacks) {
      if (candidate.id === target.pack.id) continue;
      let info;
      try { info = JSON.parse(candidate.syllabus || "{}"); } catch { continue; }
      if (info.subject !== sourceInfo.subject || !seniorTrack(info)) continue;
      const topics = db.all("SELECT id,title FROM topics WHERE pack_id=? AND skipped=0", candidate.id)
        .filter((row) => String(row.title || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() === canonical);
      for (const sibling of topics) {
        const bites = [{ type: "intro", title: sibling.title, body: summary || `Learn ${sibling.title.toLowerCase()} from first principles.` }, ...lessonSteps(content)];
        db.tx(() => {
          db.run("UPDATE topics SET word_count=?,summary=?,explanation=?,bites=?,engine='ai',ai_pending=0 WHERE id=? AND pack_id=?", words, summary || null, content, json(bites), sibling.id, candidate.id);
          db.run("UPDATE packs SET word_count=(SELECT COALESCE(SUM(word_count),0) FROM topics WHERE pack_id=? AND skipped=0),updated_at=? WHERE id=?", candidate.id, at, candidate.id);
        });
        const key = `${info.subject}|${info.track}|${info.track === "class" ? info.cls || "" : ""}`;
        const entry = db.get("SELECT * FROM catalogue WHERE pack_id=? AND school_key=? AND status='listed'", candidate.id, key);
        if (entry) { try { refreshLessonEntry(entry, db.get("SELECT * FROM packs WHERE id=?", candidate.id), sibling.id); } catch (error) { console.error("[school] refresh mirrored lesson snapshot", entry.id, error); } }
        mirrored++;
      }
    }
    return mirrored;
  };
  const publishGeneratedIfEnabled = (admin, id) => {
    if (!autoPublishEnabled()) return false;
    const draft = db.get("SELECT * FROM school_lesson_drafts WHERE id=?", id);
    if (!draft || !/(ai|textbook)/i.test(draft.source)) return false;
    publishLessonDraft(admin, draft);
    return true;
  };
  // v2.13 how long the school and IJMB lessons are, and rewriting the short ones.
  router.get("/api/admin/school/depth", (ctx) => { requireAdmin(ctx); return depthReport(); });
  router.put("/api/admin/school/depth", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 1_000);
    setDeepen(b.on !== false);
    adminLog(admin, "school-deepen", "lessons", b.on === false ? "Stopped rewriting short lessons" : "Started rewriting short lessons");
    if (b.on !== false) { try { queueUpgrades(); } catch { /* the timer tries again */ } }
    return depthReport();
  });
  router.post("/api/admin/school/depth/run", (ctx) => {
    const admin = requireAdmin(ctx);
    if (!aiEnabled()) throw new HttpError(400, "The AI engine isn't switched on, so lessons can't be rewritten yet.");
    setDeepen(true);
    const queued = queueUpgrades();
    adminLog(admin, "school-deepen", "lessons", `Started rewriting short lessons (${queued} course${queued === 1 ? "" : "s"} queued)`);
    return { ...depthReport(), queued };
  });
  router.get("/api/admin/school/publish-policy", (ctx) => { requireAdmin(ctx); return { autoPublish: autoPublishEnabled() }; });
  router.put("/api/admin/school/publish-policy", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 2_000);
    if (b.autoPublish !== true) throw new HttpError(400, "New school and IJMB lessons publish automatically; publishing cannot be turned off here.");
    putSetting("schoolAutoPublish", true);
    adminLog(admin, "school-auto-publish", "lesson-drafts", "Confirmed automatic publication for new school and IJMB lessons");
    return { autoPublish: true };
  });
  router.get("/api/admin/school/drafts", (ctx) => {
    const admin = requireAdmin(ctx);
    const generated = db.all("SELECT * FROM school_lesson_drafts WHERE source LIKE '%ai%' OR source LIKE '%textbook%' ORDER BY created_at ASC LIMIT 300");
    let autoPublished = 0;
    for (const draft of generated) {
      try { publishLessonDraft(admin, draft); autoPublished++; }
      catch { /* keep a draft visible if its source course needs repair */ }
    }
    const drafts = db.all(`SELECT d.*, c.title AS course_title FROM school_lesson_drafts d LEFT JOIN catalogue c ON c.school_key=d.school_key ORDER BY d.created_at DESC LIMIT 300`);
    return { drafts, autoPublished };
  });
  router.get("/api/admin/school/lessons", (ctx) => {
    requireAdmin(ctx);
    const key = ctx.url.searchParams.get("key");
    try {
      const target = validateSchoolKey(key);
      const lessons = db.all("SELECT id,title,ord,summary,word_count FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord", target.pack.id)
        .map((lesson) => ({ ...lesson, minutes: Math.max(1, Math.round((lesson.word_count || 0) / 120)) }));
      if (!lessons.length) throw new HttpError(409, "This course has no available lessons to upgrade yet.");
      return { lessons, total: lessons.length, course: target.entry.title };
    } catch (error) {
      if (error instanceof HttpError) throw error;
      console.error("[school] load lesson list", error);
      throw new HttpError(503, "Simrah couldn't load this course's lessons. Refresh the School subjects page and try again.");
    }
  });
  router.post("/api/admin/school/drafts", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 40_000), target = validateSchoolKey(b.key);
    const id = stageLesson(admin, { ...b, key: target.key });
    adminLog(admin, "school-lesson-draft", id, `Drafted ${String(b.title).slice(0, 100)} for ${target.entry.title}`);
    return { ok: true, id, status: "draft" };
  });
  router.post("/api/admin/school/drafts/:id/publish", (ctx) => {
    const admin = requireAdmin(ctx), draft = db.get("SELECT * FROM school_lesson_drafts WHERE id=?", ctx.params.id);
    if (!draft) throw new HttpError(404, "That lesson draft was not found.");
    return { ok: true, ...publishLessonDraft(admin, draft) };
  });
  router.delete("/api/admin/school/drafts/:id", (ctx) => {
    const admin = requireAdmin(ctx), draft = db.get("SELECT id, school_key, title FROM school_lesson_drafts WHERE id=?", ctx.params.id);
    if (!draft) throw new HttpError(404, "That lesson draft was not found.");
    db.run("DELETE FROM school_lesson_drafts WHERE id=?", draft.id);
    adminLog(admin, "school-lesson-discard", draft.id, `Discarded ${draft.title}`);
    return { ok: true };
  });

  router.get("/api/admin/school/textbooks", (ctx) => {
    requireAdmin(ctx);
    const shelf = adminTextBooks();
    const books = shelf.books.filter((b) => b.status === "listed").map((b) => ({ ...b, sections: db.all("SELECT id,title,ord FROM library_text_sections WHERE book_id=? ORDER BY ord", b.id) }));
    return { books };
  });
  router.get("/api/admin/school/textbook-mappings", (ctx) => {
    requireAdmin(ctx);
    return { mappings: db.all(`SELECT m.*, b.title AS book_title, s.title AS section_title FROM school_textbook_mappings m
      LEFT JOIN library_textbooks b ON b.id=m.book_id LEFT JOIN library_text_sections s ON s.id=m.section_id ORDER BY m.created_at DESC LIMIT 500`) };
  });
  router.post("/api/admin/school/textbook-mappings", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 8_000), target = validateSchoolKey(b.key);
    const book = db.get("SELECT id FROM library_textbooks WHERE id=? AND status='listed'", String(b.bookId || ""));
    const section = book && db.get("SELECT id FROM library_text_sections WHERE id=? AND book_id=?", String(b.sectionId || ""), book.id);
    if (!section) throw new HttpError(400, "Choose a listed textbook section.");
    const subtopic = str(b.subtopic, 180); if (!subtopic) throw new HttpError(400, "Enter the syllabus subtopic this passage supports.");
    const id = `stm_${randomUUID()}`;
    db.run(`INSERT INTO school_textbook_mappings (id,school_key,subtopic,book_id,section_id,page_start,page_end,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?)`, id, target.key, subtopic, book.id, section.id, Number(b.pageStart) || null, Number(b.pageEnd) || null, admin.id, now());
    adminLog(admin, "school-textbook-map", id, `Mapped textbook section to ${subtopic}`);
    return { ok: true, id };
  });
  router.post("/api/admin/school/textbooks/search", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 4_000), q = str(b.q, 180);
    if (!q) throw new HttpError(400, "Enter a subject, qualification or textbook topic.");
    if (!webSearchEnabled()) throw new HttpError(400, "Enable web search for the configured AI provider first. You can still upload a PDF textbook from Library administration.");
    const result = await completeJson({ system: "Find authoritative, legally reusable or official secondary-school and IJMB textbook resources. Return JSON only. Never invent a title, author, publisher, URL, chapter or licence; give direct sources and mark missing rights for review.", messages: [{ role: "user", content: `Search for textbook references relevant to ${q} in the Nigerian BECE, WAEC, NECO, JAMB or IJMB curriculum. Return {\"items\":[{\"title\":\"\",\"author\":\"\",\"publisher\":\"\",\"url\":\"https://...\",\"chapter\":\"\",\"rightsNote\":\"\"}]}, up to 8 items. Prefer official, open access sources.` }], maxTokens: 1800, purpose: "school-textbook-search", userId: admin.id, web: true });
    return { items: Array.isArray(result?.items) ? result.items : [] };
  });
  router.post("/api/admin/school/textbooks/enrich", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 8_000), target = validateSchoolKey(b.key);
    if (!aiEnabled()) throw new HttpError(400, "Switch on the AI tutor to draft a textbook-enriched lesson.");
    const section = db.get(`SELECT s.id,s.title,s.text,b.title AS book_title,b.author,b.attribution,b.license FROM library_text_sections s JOIN library_textbooks b ON b.id=s.book_id WHERE s.id=? AND b.id=? AND b.status='listed'`, String(b.sectionId || ""), String(b.bookId || ""));
    if (!section) throw new HttpError(404, "Choose an approved, listed textbook passage first.");
    const subtopic = str(b.subtopic, 180); if (!subtopic) throw new HttpError(400, "Enter the matching syllabus subtopic.");
    const result = await completeJson({ system: "You are Simrah, a Nigerian curriculum teacher. Use only the supplied attributed textbook passage and syllabus context. Teach from first principles: define prerequisites, build concepts in small steps, explain every formula or derivation line by line, include one labeled-diagram description, worked example, recap and 3 exam questions. Never invent claims or copy long wording from the source. Return JSON only: {title,summary,content}.", messages: [{ role: "user", content: `Course: ${target.entry.title}\nSubject: ${target.subject.name} · ${target.track}\nSyllabus subtopic: ${subtopic}\nTextbook: ${section.book_title} by ${section.author}; ${section.attribution}; licence ${section.license}.\nSection: ${section.title}\nPassage (use as source, paraphrase):\n${section.text.slice(0, 9000)}` }], maxTokens: 3800, purpose: "school-textbook-enrichment", userId: admin.id });
    const id = stageLesson(admin, { key: target.key, ...result, mode: "detail", source: "textbook", bookId: b.bookId, sectionId: section.id, pages: b.pages || "" });
    const published = publishGeneratedIfEnabled(admin, id);
    db.run("INSERT INTO school_textbook_mappings (id,school_key,subtopic,book_id,section_id,page_start,page_end,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?)", `stm_${randomUUID()}`, target.key, subtopic, b.bookId, section.id, Number(b.pageStart) || null, Number(b.pageEnd) || null, admin.id, now());
    adminLog(admin, "school-textbook-enrich", id, `Prepared draft for ${subtopic}`);
    return { ok: true, id, title: result?.title || subtopic, status: published ? "published" : "draft" };
  });

  /** Adds an administrator-authored lesson to an already listed school or IJMB course and refreshes learner copies. */
  router.post("/api/admin/school/extra-lesson", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 30_000), target = validateSchoolKey(b.key);
    const id = stageLesson(admin, { ...b, key: target.key, source: "manual" });
    const result = publishLessonDraft(admin, db.get("SELECT * FROM school_lesson_drafts WHERE id=?", id));
    adminLog(admin, "school-extra-lesson-publish", target.entry.id, `Published lesson “${String(b.title).slice(0, 100)}”`);
    return { ok: true, id, title: result.title, status: "published", lessons: result.lessons };
  });

  /** Simrah can expand listed school/IJMB courses from their syllabus, or write optional extension lessons. */
  router.post("/api/admin/school/expand-lessons", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 8_000);
    if (!aiEnabled()) throw new HttpError(400, "Switch the AI tutor on first to write more lessons.");
    const target = validateSchoolKey(b.key), { key, track, plan, entry } = target;
    const minimumWords = 1800;
    const mode = b.mode === "beyond" ? "beyond" : "detail";
    const count = Math.max(1, Math.min(6, Number(b.count) || 3));
    const sourceUrl = str(b.sourceUrl, 500);
    if (sourceUrl && !webSearchEnabled()) throw new HttpError(400, "Enable web search for the configured AI provider to use a reference link. You can still add lessons without a link.");
    const existing = db.all("SELECT id,title,summary,word_count FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord", target.pack.id);
    const syllabus = plan.topics.map((t) => `${t.t}${t.d ? ` — ${t.d}` : ""}`).join("\n").slice(0, 12000);
    const system = `You are Simrah, a careful Nigerian ${track === "ijmb" ? "IJMB A-Level" : track === "jamb" ? "JAMB" : "senior-secondary"} teacher and curriculum engineer. Create complete, age-appropriate lessons. Return JSON only: {"lessons":[{"title":"...","summary":"...","content":"..."}]}. Begin at first principles for a learner with no assumed prior knowledge. Define prerequisites, build each idea in small steps before technical vocabulary, and use an intuitive analogy. Every derivation, formula or chemical equation must be worked line-by-line and say what changed at each line. Include worked examples, a recap and short exam-style checks. Use clear headings and compact paragraphs. Write 1,800–2,200 words per lesson, enough for at least 15 minutes of reading at 120 words per minute. Use the shared outline exactly:\n${SCHOOL_LESSON_OUTLINE}\nThe requested pathway is authoritative for content and exam style. Do not reuse SS/WAEC/NECO wording for IJMB or JAMB when the depth or syllabus differs. Diagrams must be accurate, labeled, explained in context and tied to the worked example; never invent values, labels, or relationships, and omit visuals when unsure. Never use ASCII art or invented image URLs. Never fabricate facts. Write lessons cleanly so each can be added to the learner course as soon as it is ready. ${mode === "beyond" ? "Clearly label optional extension lessons beyond the official syllabus." : "Fill missing syllabus details without repeating existing lessons."}`;
    let generated;
    try {
      generated = await completeJson({ system, messages: [{ role: "user", content: `Course: ${entry.title}\nSubject: ${plan.subject.name}\nTrack: ${track}\nSyllabus:\n${syllabus}\n\nExisting lessons (topicId, title, current reading minutes):\n${existing.map((x) => `- ${x.id} | ${x.title} | ${Math.max(1, Math.round((x.word_count || 0) / 120))} min`).join("\n").slice(0, 7000)}\n${sourceUrl ? `\nAdmin reference link: ${sourceUrl}\nUse web search to consult this reference, prioritize accurate syllabus details, paraphrase, and do not invent content if it cannot be verified.\n` : ""}\nFor each proposed lesson, first check whether its concept already exists under different wording. If it does, set topicId to that exact existing ID so this content upgrades that lesson in place. Only leave topicId blank for a genuinely new concept. Never add a duplicate lesson. Prefer refreshing a short existing lesson over appending another version of it. Write ${count} ${mode === "beyond" ? "optional extension" : "syllabus-detail"} lessons.` }], maxTokens: Math.min(18000, count * 6500), purpose: "school-extra-lessons", userId: admin.id, web: !!sourceUrl });
    } catch (e) { throw new HttpError(502, `Simrah couldn't write the extra lessons: ${e.message}`); }
    let lessons = Array.isArray(generated?.lessons) ? generated.lessons.slice(0, count) : [];
    if (!lessons.length) throw new HttpError(502, "Simrah returned no usable lessons. Try again.");
    lessons = await Promise.all(lessons.map((x) => lengthenSchoolLesson(x, { course: entry.title, subject: plan.subject.name, track, userId: admin.id })));
    const replacements = new Set(), acceptedTitles = [];
    const ids = lessons.filter((x) => lessonWords(x?.content) >= minimumWords).map((x) => {
      const repeatedInBatch = acceptedTitles.some((title) => {
        const a = new Set(titleTerms(title)), b = new Set(titleTerms(x.title));
        const overlap = [...a].filter((word) => b.has(word)).length;
        return overlap >= 2 && overlap / Math.min(a.size || 1, b.size || 1) >= 0.68;
      });
      if (repeatedInBatch) return null;
      acceptedTitles.push(x.title);
      const matched = mode === "detail" ? duplicateTopic(target, x.title) : null;
      if (!matched) return stageLesson(admin, { key, ...x, mode, source: "ai" });
      if (replacements.has(matched.id)) return null;
      replacements.add(matched.id);
      return stageLesson(admin, { key, ...x, title: matched.title, topicId: matched.id, publishMode: "replace", mode, source: "ai" });
    }).filter(Boolean);
    if (!ids.length) throw new HttpError(502, "Simrah could not prepare a lesson of at least 15 minutes. Try again with fewer lessons in this batch.");
    const published = ids.filter((id) => publishGeneratedIfEnabled(admin, id)).length;
    adminLog(admin, "school-expand-lessons-draft", entry.id, `Prepared ${ids.length} ${mode} lesson drafts for ${entry.title}`);
    return { ok: true, added: ids.length - replacements.size, replaced: replacements.size, published, totalLessons: db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0", target.pack.id).n, draftIds: ids, status: published ? "published" : "draft" };
  });

  /** Re-teaches existing lessons into staged first-principles drafts; publishing updates each same topic ID. */
  router.post("/api/admin/school/first-principles-drafts", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 8_000);
    if (!aiEnabled()) throw new HttpError(400, "Switch the AI tutor on first to refresh course lessons.");
    const target = validateSchoolKey(b.key);
    const minimumWords = 1800;
    const sourceUrl = str(b.sourceUrl, 500);
    if (sourceUrl && !webSearchEnabled()) throw new HttpError(400, "Enable web search for the configured AI provider to use a reference link. You can still upgrade lessons without a link.");
    const requestedIds = Array.isArray(b.topicIds) ? [...new Set(b.topicIds.map(String))].slice(0, 6) : [];
    const count = Math.max(1, Math.min(6, Number(b.count) || 3));
    const available = db.all("SELECT id,title,source_text,explanation,summary FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord", target.pack.id);
    const requested = new Set(requestedIds);
    const topics = requestedIds.length ? available.filter((topic) => requested.has(topic.id)) : available.slice(0, count);
    if (!topics.length) throw new HttpError(409, "This course has no lessons to refresh yet.");
    const system = `You are Simrah, an expert Nigerian curriculum teacher. Rewrite each supplied existing lesson in place using first-principles teaching. Return JSON only: {"lessons":[{"topicId":"the exact supplied topic id","summary":"...","content":"..."}]}. Keep the exact original topic focus, pathway and level. Assume no prior knowledge: explain the motivating problem, prerequisites, a familiar Nigerian example or analogy, and build in short steps. Write 1,800–2,200 words per lesson, enough for at least 15 minutes of reading at 120 words per minute. Use the shared section order exactly:\n${SCHOOL_LESSON_OUTLINE}\nThe pathway label in the request is authoritative. Do not flatten IJMB or JAMB into senior-secondary/WAEC/NECO content. Visuals must be accurate, fully labeled, explained in context, and tied to the worked example; omit them when unsure. Never use ASCII art or invented image URLs. Include worked examples, and explain every equation or derivation line by line, stating what changed between lines. Add a misconception check and exam-style application. Keep accuracy, use readable Markdown headings and lists, and retain all curriculum content. Each returned topicId must match exactly one supplied lesson so the existing lesson is replaced without changing the course lesson count.`;
    const existing = topics.map((t) => ({ topicId: t.id, title: t.title, syllabus: t.source_text, oldExplanation: String(t.explanation || "").slice(0, 2500) }));
    let generated;
    try { generated = await completeJson({ system, messages: [{ role: "user", content: `Course: ${target.entry.title}\nSubject: ${target.plan.subject.name}\nExam tier: ${target.track}\n${sourceUrl ? `Admin reference link: ${sourceUrl}\nUse web search to consult it, verify curriculum claims and paraphrase. If inaccessible, rely on established curriculum knowledge and do not fabricate citations.\n` : ""}Rewrite these existing lessons while preserving their IDs and topic focus. Update each supplied lesson in place; do not create extra lesson topics:\n${JSON.stringify(existing)}` }], maxTokens: Math.min(18000, topics.length * 7000), purpose: "school-first-principles-refresh", userId: admin.id, web: !!sourceUrl }); }
    catch (e) { throw new HttpError(502, `Simrah couldn't refresh these lesson drafts: ${e.message}`); }
    const byId = new Map(topics.map((t) => [t.id, t]));
    let lessons = Array.isArray(generated?.lessons) ? generated.lessons : [];
    lessons = await Promise.all(lessons.filter((x) => byId.has(String(x?.topicId))).map((x) => lengthenSchoolLesson(x, { course: target.entry.title, subject: target.plan.subject.name, track: target.track, userId: admin.id, topicId: String(x.topicId) })));
    const ids = lessons.filter((x) => byId.has(String(x?.topicId)) && lessonWords(x?.content) >= minimumWords).map((x) => {
      const topic = byId.get(String(x.topicId));
      return stageLesson(admin, { key: target.key, title: topic.title, summary: x.summary, content: x.content, mode: "retutor", source: "ai-retutor", topicId: topic.id, publishMode: "replace" });
    });
    if (!ids.length) throw new HttpError(502, "Simrah returned no lesson draft with the required 1800 words. Select one lesson per upgrade run and try again; each refreshed lesson replaces the original in place.");
    const published = ids.filter((id) => publishGeneratedIfEnabled(admin, id)).length;
    adminLog(admin, "school-first-principles-drafts", target.entry.id, `Prepared ${ids.length} first-principles refresh drafts`);
    return { ok: true, added: ids.length, published, totalLessons: db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0", target.pack.id).n, draftIds: ids, status: published ? "published" : "draft" };
  });

  /** Generates practical lessons as admin-only drafts; publishing is a separate, explicit action. */
  router.post("/api/admin/school/practical-drafts", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 8_000);
    if (!aiEnabled()) throw new HttpError(400, "Switch the AI tutor on first to draft practical lessons.");
    const target = validateSchoolKey(b.key), count = Math.max(1, Math.min(6, Number(b.count) || 3));
    const syllabus = target.plan.topics.map((t) => `${t.t}${t.d ? ` — ${t.d}` : ""}`).join("\n").slice(0, 10000);
    const existing = db.all("SELECT title FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord", target.pack.id).map((x) => x.title).join("\n").slice(0, 4000);
    const system = `You are Simrah, an expert Nigerian science practical teacher. Create ${count} accurate, distinct practical lessons for the specified ${target.track.toUpperCase()} course, based on its syllabus. Return JSON only: {"lessons":[{"title":"...","summary":"...","content":"..."}]}. Each lesson must include a purpose and first-principles concept, apparatus, numbered safe procedure, labelled setup described in words, observation/data table with units, formula/calculation shown step by step, expected result and interpretation, precautions, common sources of error, and one exam-style drill with answer guidance. Adapt to the exam tier: BECE foundations; WAEC/NECO alternative-to-practical observations; JAMB rapid diagram/error identification; IJMB multi-step analysis and data treatment. Do not recommend unsupervised hazardous experiments. Avoid existing lesson titles. Each lesson should be at least 220 words, complete and ready for immediate course publication.`;
    let generated;
    try { generated = await completeJson({ system, messages: [{ role: "user", content: `Course: ${target.entry.title}\nSubject: ${target.plan.subject.name}\nExam tier: ${target.track}\nSyllabus topics:\n${syllabus}\nExisting lessons to avoid:\n${existing}\nWrite ${count} practical lessons spanning distinct syllabus areas.` }], maxTokens: Math.min(9000, count * 1700), purpose: "school-practical-build-ahead", userId: admin.id }); }
    catch (e) { throw new HttpError(502, `Simrah couldn't write the practical lessons: ${e.message}`); }
    const lessons = Array.isArray(generated?.lessons) ? generated.lessons.slice(0, count) : [];
    const ids = lessons.filter((x) => String(x?.content || "").split(/\s+/).filter(Boolean).length >= 80).map((x) => stageLesson(admin, { ...x, key: target.key, mode: "practical", source: "practical-ai" }));
    if (!ids.length) throw new HttpError(502, "Simrah returned no usable practical drafts. Try again.");
    const published = ids.filter((id) => publishGeneratedIfEnabled(admin, id)).length;
    adminLog(admin, "school-practical-drafts", target.entry.id, `Prepared ${ids.length} practical lesson drafts for ${target.entry.title}`);
    return { ok: true, added: ids.length, published, totalLessons: db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0", target.pack.id).n, draftIds: ids, status: published ? "published" : "draft" };
  });

  /** Admin catalogue of school subjects that can receive exam papers ahead of time. */
  router.get("/api/admin/school/papers", (ctx) => {
    requireAdmin(ctx);
    const options = [];
    for (const s of schoolOptions().subjects) {
      const detail = subjectDetail(s.id);
      const classes = Object.keys(detail?.topics || {}).filter((cls) => detail.topics[cls]?.length);
      const junior = classes.some((cls) => /^JSS/.test(cls)), senior = classes.some((cls) => /^SS/.test(cls));
      const variants = [
        ...classes.filter((cls) => !/^(JSS|SS)\s*\d/.test(cls)).map((cls) => ({ track: "class", cls, label: cls })),
        junior ? { track: "bece", cls: null, label: "BECE" } : null,
        senior ? { track: "waec", cls: null, label: "WAEC" } : null,
        senior ? { track: "neco", cls: null, label: "NECO" } : null,
        detail?.jamb?.length || senior ? { track: "jamb", cls: null, label: "JAMB" } : null,
        detail?.ijmb ? { track: "ijmb", cls: null, label: "IJMB" } : null,
      ].filter(Boolean);
      for (const v of variants) {
        const key = schoolKey(s.id, v.track, v.cls), pack = systemCourse(s.id, v.track, v.cls);
        const topicCount = pack ? db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0", pack.id).n : 0;
        const sets = pack ? db.all("SELECT id,title,status,count,error,created_at FROM past_sets WHERE pack_id=? ORDER BY created_at DESC", pack.id) : [];
        options.push({ key, subject: s.id, subjectName: s.name, track: v.track, cls: v.cls, label: v.label,
          courseTitle: pack ? db.get("SELECT title FROM packs WHERE id=?", pack.id)?.title : null,
          packId: pack?.id || null, packStatus: pack?.status || "none", topics: topicCount, sets: sets.map((x) => ({ id: x.id, title: x.title, status: x.status, count: x.count, error: x.error, createdAt: x.created_at })) });
      }
    }
    // Every listed Library course can carry a past-paper bank: certifications, promotion exams,
    // professional training and custom institutional courses join the same builder.
    const schoolPackIds = new Set(options.map((o) => o.packId).filter(Boolean));
    for (const entry of db.all(`SELECT c.*,p.status AS pack_status FROM catalogue c JOIN packs p ON p.id=c.pack_id
      WHERE c.status='listed' ORDER BY c.title COLLATE NOCASE`)) {
      if (schoolPackIds.has(entry.pack_id)) continue;
      const pack = db.get("SELECT id,title,status FROM packs WHERE id=?", entry.pack_id);
      const topicCount = db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0", pack.id).n;
      const sets = db.all("SELECT id,title,status,count,error,created_at FROM past_sets WHERE pack_id=? ORDER BY created_at DESC", pack.id);
      options.push({ key: `course:${entry.id}`, courseId: entry.id, subjectName: entry.title,
        label: [entry.institution, entry.level, entry.category].filter(Boolean).join(" · ") || "Library course",
        courseTitle: pack.title, packId: pack.id, packStatus: pack.status, topics: topicCount,
        sets: sets.map((x) => ({ id: x.id, title: x.title, status: x.status, count: x.count, error: x.error, createdAt: x.created_at })) });
    }
    return { ai: aiEnabled(), uploadMb: config.maxUploadMb, options };
  });

  /** Admin-created target for a subject, certification, promotion exam or course absent from the Library. */
  router.post("/api/admin/school/papers/target", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 8_000);
    const title = str(b.title, 160), category = str(b.category, 80) || "Professional";
    if (!title) throw new HttpError(400, "Enter the subject, course, certification or promotion exam name.");
    const existing = db.get("SELECT c.*,p.id AS pack_id FROM catalogue c JOIN packs p ON p.id=c.pack_id WHERE c.status='listed' AND lower(c.title)=lower(?)", title);
    if (existing) return { key: `course:${existing.id}`, courseId: existing.id, packId: existing.pack_id, already: true };
    const at = now(), packId = `p_${randomUUID()}`, topicId = `t_${randomUUID()}`;
    db.tx(() => {
      db.run("INSERT INTO packs (id,user_id,title,status,color,created_at,updated_at) VALUES (?,'system',?,'ready',0,?,?)", packId, title, at, at);
      const text = `Past-paper practice for ${title}. Questions should follow the official syllabus, curriculum, professional standards or promotion examination scope.\n\nThis question-bank lesson organizes practice questions for ${title}.`;
      db.run("INSERT INTO topics (id,pack_id,ord,title,source_text,word_count,summary,explanation,bites,engine,skipped,ai_pending,created_at) VALUES (?,?,1,?,?,?,NULL,?,?,'builtin',0,0,?)",
        topicId, packId, `${title} past-question practice`, text, text.split(/\s+/).length, text, json([]), at);
    });
    const pack = db.get("SELECT * FROM packs WHERE id=?", packId);
    const entry = shareCourse({ pack, actor: admin, details: { title, blurb: `Past-question practice for ${title}.`, category, audience: "professional" } });
    adminLog(admin, "past-paper-target", entry.id, `Created question bank for ${title}`);
    return { key: `course:${entry.id}`, courseId: entry.id, packId, already: false };
  });

  router.post("/api/admin/school/papers/search", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 8_000);
    if (!webSearchEnabled()) throw new HttpError(400, "Enable web search for the configured AI provider to search online; uploading or entering a target remains available.");
    const key = str(b.key, 200), hint = str(b.hint, 160);
    let pack;
    if (key.startsWith("course:")) {
      const entry = db.get("SELECT * FROM catalogue WHERE id=? AND status='listed'", key.slice(7));
      pack = entry && db.get("SELECT * FROM packs WHERE id=?", entry.pack_id);
    } else {
      const [subject, rawTrack, cls] = key.split("|");
      const track = TRACKS.includes(rawTrack) ? rawTrack : "";
      try { const plan = syllabusFor(subject, track, cls || null); if (schoolKey(plan.subject.id, track, cls || null) === key) pack = systemCourse(subject, track, cls || null); } catch { /* invalid school target */ }
    }
    if (!pack || pack.status !== "ready" || !db.get("SELECT 1 FROM topics WHERE pack_id=? AND skipped=0", pack.id)) throw new HttpError(409, "Choose a ready course with at least one lesson first.");
    if (db.get("SELECT 1 FROM past_sets WHERE pack_id=? AND kind='web' AND status IN ('queued','working')", pack.id)) throw new HttpError(409, "A web search is already running for this course.");
    assertBudget();
    const id = `ps_${randomUUID()}`;
    db.run("INSERT INTO past_sets (id,pack_id,user_id,kind,title,hint,status,created_at) VALUES (?,?,?,'web',?,?,'queued',?)",
      id, pack.id, admin.id, `Past-paper practice: ${hint || pack.title}`.slice(0, 140), hint || null, now());
    enqueuePast(pack.id, id, admin.id);
    adminLog(admin, "past-paper-search", id, `Searched online for papers for ${pack.title}`);
    return db.get("SELECT id,title,status,count,created_at FROM past_sets WHERE id=?", id);
  });

  /** Upload and process an admin-owned past paper for a ready catalogue subject. */
  router.put("/api/admin/school/papers/file", async (ctx) => {
    const admin = requireAdmin(ctx);
    // v2.44 papers are read by Simrah's own engine; the AI (when on) only adds answers a paper doesn't give.
    let plan = null, pack = null;
    const targetKey = str(ctx.url.searchParams.get("key"), 200);
    if (targetKey.startsWith("course:")) {
      const entry = db.get("SELECT * FROM catalogue WHERE id=? AND status='listed'", targetKey.slice(7));
      pack = entry && db.get("SELECT * FROM packs WHERE id=?", entry.pack_id);
    } else {
      let subject, track, cls;
      try {
        [subject, track, cls] = targetKey.split("|"); track = TRACKS.includes(track) ? track : "";
        plan = syllabusFor(subject, track, cls || null);
      } catch (e) { throw new HttpError(400, e.message || "Choose a valid subject or course."); }
      const key = schoolKey(plan.subject.id, track, cls || null);
      if (key !== targetKey) throw new HttpError(400, "Choose a valid subject and exam level.");
      pack = systemCourse(subject, track, cls || null);
    }
    if (!pack) throw new HttpError(409, "Choose a listed course or build this subject first.");
    if (pack.status !== "ready" || !db.get("SELECT 1 FROM topics WHERE pack_id=? AND skipped=0", pack.id))
      throw new HttpError(409, "Wait until Simrah finishes building this course's lessons, then add its papers.");
    if (db.get("SELECT COUNT(*) AS n FROM past_sets WHERE pack_id=?", pack.id).n >= 40)
      throw new HttpError(400, "This subject already has 40 paper sets. Remove or review an existing set before adding another.");
    const filename = str(ctx.url.searchParams.get("name"), 180).replace(/[\\/:*?"<>|\x00-\x1f]/g, "_") || "past-paper";
    const uploads = resolve(config.dataDir, "uploads");
    mkdirSync(uploads, { recursive: true, mode: 0o700 });
    const id = "ps_" + randomUUID(), path = resolve(uploads, id);
    await saveBody(ctx.req, path, config.maxUploadMb * 1048576);
    const head = Buffer.alloc(16), fd = openSync(path, "r");
    readSync(fd, head, 0, 16, 0); closeSync(fd);
    const kind = detectKind(filename, head);
    if (!kind || kind.kind === "audio" || kind.kind === "legacy") {
      await rm(path, { force: true });
      throw new HttpError(415, "Upload a past paper as PDF, Word (.docx), PowerPoint (.pptx), text or a photo.");
    }
    try { assertBudget(); } catch (e) { await rm(path, { force: true }); throw e; }
    db.run("INSERT INTO past_sets (id,pack_id,user_id,kind,title,status,stored_path,filename,file_kind,mime,created_at) VALUES (?,?,?,'upload',?,'queued',?,?,?,?,?)",
      id, pack.id, admin.id, filename.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 140) || "Past paper", path, filename, kind.kind, kind.mime, now());
    enqueuePast(pack.id, id, admin.id);
    adminLog(admin, "school-past-paper", id, `Queued ${filename} for ${plan?.title || pack.title}`);
    return db.get("SELECT id,title,status,count,created_at FROM past_sets WHERE id=?", id);
  });

  /* ---------- certifications and memberships ---------- */

  router.get("/api/career", (ctx) => {
    const user = requireUser(ctx);
    if (!featureOn("career", user)) throw new HttpError(404, "Certification suggestions are switched off.");
    const p = readProfile(user);
    const input = { employer: p.employer, jobTitle: p.jobTitle, industry: p.industry, qualification: p.qualification, discipline: p.discipline || p.programme, experience: p.experience, certification: p.certification };
    const student = ["university", "tertiary"].includes(learnerType(p));
    const profile = { ...input, programme: p.programme || "", level: p.level || "", learnerType: learnerType(p) };
    const missing = (student ? ["programme", "qualification"] : ["employer", "jobTitle", "qualification"]).filter((k) => !profile[k]);
    const usdNgn = getUsdNgn();
    const rate = liveUsdNgn();
    const suggestions = suggestCredentials(input, { limit: CREDENTIALS.length, includeAll: true }).map((c) => ({
      id: c.id, name: c.name, body: c.body, kind: c.kind, region: c.region, required: !!c.required,
      why: c.why, path: c.path, url: c.url, score: c.score, reasons: c.reasons,
      pricing: credentialPricing(c, usdNgn),
    }));
    return { profile, missing, qualifications: QUALIFICATIONS, suggestions, catalogCount: CREDENTIALS.length, priceCurrency: "NGN", usdNgn, rateAt: rate?.at || null };
  });

  /* ---------- help and support ---------- */

  const TOPICS = ["Something isn't working", "A course didn't build", "Payments and plans", "My account", "A question about my lessons", "An idea or suggestion", "Something else"];

  router.get("/api/support", (ctx) => {
    const c = getContact();
    const mine = ctx.user ? db.all("SELECT id, topic, message, status, reply, replied_at, created_at FROM support_tickets WHERE user_id=? ORDER BY created_at DESC LIMIT 10", ctx.user.id) : [];
    return {
      contact: { company: c.company, phone: c.phone, whatsapp: c.whatsapp, email: c.email, website: c.website, address: c.address, hours: c.hours },
      topics: TOPICS,
      tickets: mine.map((t) => ({ id: t.id, topic: t.topic, message: t.message, status: t.status, reply: t.reply, repliedAt: t.replied_at, at: t.created_at })),
    };
  });

  router.post("/api/support", async (ctx) => {
    const b = await readJson(ctx.req);
    const user = ctx.user;
    const message = str(b.message, 2000);
    if (message.length < 10) throw new HttpError(400, "Tell us a little more about what happened (a sentence or two).");
    const email = user ? user.email : str(b.email, 120);
    if (!user && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "Enter your email so we can reply.");
    const recent = db.get("SELECT COUNT(*) AS n FROM support_tickets WHERE (user_id=? OR email=?) AND created_at>=?", user?.id || "-", email, new Date(Date.now() - 3_600_000).toISOString()).n;
    if (recent >= 5) throw new HttpError(429, "We've got your messages. Please give us a little time to reply.");
    const id = "s_" + randomUUID();
    const topic = TOPICS.includes(b.topic) ? b.topic : "Something else";
    db.run("INSERT INTO support_tickets (id, user_id, name, email, topic, message, page, device, status, created_at) VALUES (?,?,?,?,?,?,?,?,'open',?)",
      id, user?.id || null, user ? user.name : str(b.name, 80), email, topic, message, str(b.page, 200), str(b.device, 300), now());
    emitEvent("support.request", { id, topic, name: user ? user.name : str(b.name, 80), email, message, page: str(b.page, 200) }); // v1.34 webhooks
    // Every administrator hears about it in the app (and by email when email is set up).
    for (const a of db.all("SELECT id, email FROM users WHERE role='admin'"))
      notifyUser(a.id, { kind: "support", title: `Support: ${topic}`, body: `${user ? user.name : email}: ${message.slice(0, 160)}`, url: "/admin/support" }).catch(() => {});
    // v2.22 the email is the redesigned admin notification ("[Simrah Admin] Feedback: …"), sent in the background.
    void mailEnabled; void sendMail;
    import("../notify/alerts.js").then(({ notifyAdmin }) => notifyAdmin("feedback", { title: `${topic} from ${user ? user.name : email}`, lines: [message], facts: [["From", user ? `${user.name} <${user.email}>` : email], ["Topic", topic], ["Page", str(b.page, 200) || "-"], ["Device", str(b.device, 300) || "-"], ["Ticket", id]], href: "/admin/support" })).catch(() => {});
    return { ok: true, id };
  });

  router.get("/api/admin/support", (ctx) => {
    requireAdmin(ctx);
    const rows = db.all("SELECT * FROM support_tickets ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END, created_at DESC LIMIT 200");
    return { open: rows.filter((r) => r.status === "open").length, tickets: rows.map((t) => ({ id: t.id, name: t.name, email: t.email, topic: t.topic, message: t.message, page: t.page, device: t.device, status: t.status, reply: t.reply, repliedAt: t.replied_at, at: t.created_at, learner: !!t.user_id })) };
  });

  router.post("/api/admin/support/:id", async (ctx) => {
    const admin = requireAdmin(ctx);
    const t = db.get("SELECT * FROM support_tickets WHERE id=?", ctx.params.id);
    if (!t) throw new HttpError(404, "That request is no longer there.");
    const b = await readJson(ctx.req);
    const reply = str(b.reply, 2000);
    const status = b.status === "open" ? "open" : "closed";
    db.run("UPDATE support_tickets SET status=?, reply=COALESCE(?, reply), replied_by=COALESCE(?, replied_by), replied_at=COALESCE(?, replied_at) WHERE id=?", status, reply || null, reply ? admin.id : null, reply ? now() : null, t.id);
    if (reply) {
      if (t.user_id) notifyUser(t.user_id, { kind: "support", title: "We've replied to your message", body: reply.slice(0, 300), url: "/support" }, { email: false }).catch(() => {});
      if (mailEnabled() && t.email) import("../notify/adminMail.js").then((m) => m.supportReply(t, reply, admin)).catch(() => {}); // v2.98 the designed email, kept and retried if it can't go now
    }
    adminLog(admin, reply ? "support-reply" : `support-${status}`, t.id, t.topic);
    return { ok: true };
  });
  router.get("/api/admin/support/count", (ctx) => { requireAdmin(ctx); return { open: db.get("SELECT COUNT(*) AS n FROM support_tickets WHERE status='open'").n }; });
}

