// v1.45 Build ahead: an administrator has Simrah write shared lessons before any learner asks for them, so learners
// open them at once and nothing is paid twice. Only what is missing is written: a paper, lesson or Future-ready
// lesson that already exists is skipped, and learners who later open it get the saved copy free.
//   promotion   promotion exam papers (syllabus courses owned by "system"; their lessons land in syllabus_lessons)
//   deen        the Knowledge Library lessons in My Deen (deen_knowledge)
//   future      Future-ready lessons (and the "Is my job AI-proof?" plan) for a job, a course of study or school
// School subjects and university courses have their own pages (Administration → School subjects, University courses).
import { createHash, randomUUID } from "node:crypto";
import { aiEnabled } from "./config.js";
import { db, json, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { PAPERS, paperById } from "./data/promotion.js";
import { PROMO, cachedCount, existingCourse, promoSubject, syllabusFor, systemCourse } from "./school.js";
import { CREDENTIALS } from "./data/certifications.js";
import { UNI_PREFIX, addCourse, courseById, initializeUniversity } from "./university.js";
import { enqueueSyllabus } from "./pipeline.js";
import { ALL_KNOWLEDGE, SUBJECTS as DEEN_SUBJECTS } from "../public/js/deen/knowledge.js";
import { knowledgeLesson } from "./deenCampus.js";
import { DEEN_LANGS, buildDeep, deepExists, deepLessons, deepState, langExists, translateAhead } from "./deenDeep.js";
import { LESSON_LANGS } from "./languages.js";
import { CHEF_LANGS, chefState, getRecipe, recipeExists } from "./chef.js";
import { triviaState, writeTrivia } from "./games.js";
import { DISHES } from "../public/js/chef/dishes.js";
import { assessJob, futureLesson, industryKey, jobKey, persona } from "./future.js";
import { FULL, mendBoard, writeStoryboard } from "./engine/storyboard.js";
import { curriculumTopic, lessonKey } from "./school.js";
import { kernelStats } from "./engine/kernel.js";
import { langName } from "./answerLangs.js";

const SYSTEM = { id: "system", role: "admin", name: "Simrah (built ahead)" };
const MAX_ITEMS = 400;

/** The lessons written by the background runner (Knowledge Library and Future-ready), one at a time. */
let run = { running: false, kind: "", label: "", total: 0, done: 0, skipped: 0, failed: 0, current: "", errors: [], startedAt: null, finishedAt: null, stop: false };
export const runStatus = () => { const { stop, ...r } = run; return r; };
export function stopRun() { if (run.running) run.stop = true; return runStatus(); }

async function runQueue(kind, label, items) {
  if (run.running) throw new HttpError(409, `Simrah is already building (${run.label}). Wait for it to finish, or stop it first.`);
  run = { running: true, kind, label, total: items.length, done: 0, skipped: 0, failed: 0, current: "", errors: [], startedAt: now(), finishedAt: null, stop: false };
  (async () => {
    for (const it of items) {
      if (run.stop) break;
      run.current = it.title;
      try {
        if (it.exists()) { run.skipped++; continue; }
        await it.write();
        run.done++;
      } catch (e) {
        run.failed++;
        if (run.errors.length < 8) run.errors.push(`${it.title}: ${e.message}`);
        // The AI is paused or out of money: there's no point trying the rest now.
        if (/budget|paused|not configured|credit/i.test(e.message)) break;
      }
    }
    run.running = false; run.current = ""; run.finishedAt = now();
  })();
  return runStatus();
}

/* ---------- promotion exam papers ---------- */

function promoState(p) {
  const subject = promoSubject(p.id);
  const ready = cachedCount(subject);
  const building = !!db.get("SELECT 1 FROM packs WHERE user_id='system' AND status='processing' AND syllabus LIKE ?", `%"subject":"${subject}"%`);
  return { id: p.id, name: p.name, emoji: p.emoji || "", topics: p.topics.length, ready, building, state: ready >= p.topics.length ? "ready" : building ? "building" : ready ? "partial" : "none" };
}

/** Builds the chosen papers (only their missing lessons) through the normal build queue. */
export function buildPromo(ids = []) {
  if (!aiEnabled()) throw new HttpError(400, "Switch the AI on first: lessons are written by the AI.");
  const list = (Array.isArray(ids) ? ids : []).map(String).slice(0, PAPERS.length);
  if (!list.length) throw new HttpError(400, "Choose at least one paper.");
  let started = 0, skipped = 0;
  for (const id of list) {
    const p = paperById(id);
    if (!p) continue;
    const st = promoState(p);
    if (st.state === "ready" || st.state === "building") { skipped++; continue; }
    const subject = promoSubject(p.id);
    // An older finished copy held by "system" is rebuilt in place (the pipeline writes only the missing lessons).
    const have = existingCourse(SYSTEM.id, subject, PROMO);
    const plan = syllabusFor(subject, PROMO);
    const id2 = have || "p_" + randomUUID();
    if (!have) db.run("INSERT INTO packs (id, user_id, title, status, color, syllabus, created_at, updated_at) VALUES (?,?,?,'processing',0,?,?,?)",
      id2, SYSTEM.id, plan.title, json({ subject, track: PROMO, cls: null, count: plan.topics.length }), now(), now());
    enqueueSyllabus(id2, SYSTEM.id);
    started++;
  }
  return { started, skipped };
}

/* ---------- school and IJMB animated lessons ---------- */
export function buildSchoolStoryboards(keys = [], userId = SYSTEM.id) {
  if (!aiEnabled()) throw new HttpError(400, "Switch the AI on first: animated lessons are written by the AI.");
  const selected = new Set((Array.isArray(keys) ? keys : []).map(String).slice(0, 20));
  if (!selected.size) throw new HttpError(400, "Choose at least one listed school or IJMB course.");
  const items = [];
  for (const entry of db.all("SELECT * FROM catalogue WHERE status='listed' AND school_key IS NOT NULL ORDER BY title COLLATE NOCASE")) {
    if (!selected.has(String(entry.school_key))) continue;
    const pack = entry.pack_id ? db.get("SELECT * FROM packs WHERE id=?", entry.pack_id) : null;
    if (!pack) continue;
    for (const t of db.all("SELECT * FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord", pack.id)) {
      const cur = curriculumTopic(pack, t);
      if (!cur) continue;
      const key = lessonKey(cur.subject.id, cur.t);
      const stored = db.get("SELECT board,hidden FROM storyboards WHERE key=?", key);
      if (stored?.hidden || mendBoard(parse(stored?.board, null))?.full >= FULL) continue;
      const lesson = { title: t.title, summary: t.summary, explanation: t.explanation, keyPoints: parse(t.key_points, []), terms: parse(t.terms, []), analogy: t.analogy, example: t.example, deep: parse(t.deep, null), bites: parse(t.bites, []) };
      items.push({ title: `${entry.title}: ${t.title}`, exists: () => {
        const current = db.get("SELECT board,hidden FROM storyboards WHERE key=?", key);
        return !!current?.hidden || mendBoard(parse(current?.board, null))?.full >= FULL;
      }, write: async () => {
        const board = await writeStoryboard(lesson, { subjectName: cur.subject.name, cls: cur.t.cls, userId });
        db.run("INSERT INTO storyboards (key,subject,title,board,created_at) VALUES (?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET board=excluded.board,title=excluded.title,created_at=excluded.created_at WHERE storyboards.hidden=0", key, cur.subject.id, board.title, json(board), now());
      } });
      if (items.length >= 100) break;
    }
    if (items.length >= 100) break;
  }
  if (!items.length) throw new HttpError(409, "Those courses have no missing animated lessons to build.");
  return runQueue("storyboards", "School and IJMB animated lessons", items);
}

/* ---------- Knowledge Library (My Deen) ---------- */

const deenWritten = () => new Set(db.all("SELECT id FROM deen_knowledge").map((r) => r.id));
function deenState() {
  const have = deenWritten();
  return DEEN_SUBJECTS.map((s) => ({ id: s.id, name: s.title, total: s.lessons.length, written: s.lessons.filter((l) => have.has(l.id)).length }));
}
export function buildDeen(subjectIds = []) {
  if (!aiEnabled()) throw new HttpError(400, "Switch the AI on first: lessons are written by the AI.");
  const want = new Set((Array.isArray(subjectIds) ? subjectIds : []).map(String));
  if (!want.size) throw new HttpError(400, "Choose at least one subject.");
  const items = ALL_KNOWLEDGE.filter((l) => want.has(l.subject)).slice(0, MAX_ITEMS).map((l) => ({
    title: l.title,
    exists: () => !!db.get("SELECT 1 FROM deen_knowledge WHERE id=?", l.id),
    write: () => knowledgeLesson(SYSTEM, l.id),
  }));
  return runQueue("deen", "Knowledge Library lessons", items);
}

/* ---------- v1.53 Deen Academy in full ---------- */
export function buildDeepAhead(facultyIds = [], { lang = "" } = {}) {
  if (!aiEnabled()) throw new HttpError(400, "Switch the AI on first: lessons are written by the AI.");
  const want = (Array.isArray(facultyIds) ? facultyIds : []).map(String);
  if (!want.length) throw new HttpError(400, "Choose at least one subject.");
  if (lang && !DEEN_LANGS.includes(lang)) throw new HttpError(400, "Choose one of the languages shown.");
  // v1.54 or their translation into Hausa, Yoruba or Fulfulde (a lesson not written yet is written first).
  const items = want.flatMap((f) => deepLessons(f)).slice(0, MAX_ITEMS).map((l) => (lang
    ? { title: `${l.title} (${LESSON_LANGS[lang].name})`, exists: () => langExists(l.id, lang), write: () => translateAhead(SYSTEM, l.id, lang) }
    : { title: l.title, exists: () => deepExists(l.id), write: () => buildDeep(SYSTEM, l.id) }));
  return runQueue("deep", lang ? `Deen Academy lessons in ${LESSON_LANGS[lang].name}` : "Deen Academy lessons in full", items);
}

/* ---------- v1.59 Chef Simrah's recipes ---------- */
export function buildChef(cuisineIds = [], { lang = "" } = {}) {
  if (!aiEnabled()) throw new HttpError(400, "Switch the AI on first: recipes are written by the AI.");
  const want = new Set((Array.isArray(cuisineIds) ? cuisineIds : []).map(String));
  if (!want.size) throw new HttpError(400, "Choose at least one cuisine.");
  const l = CHEF_LANGS.includes(lang) ? lang : "en";
  const items = DISHES.filter((d) => want.has(d.cuisine)).slice(0, MAX_ITEMS).map((d) => ({
    title: l === "en" ? d.name : `${d.name} (${langName(l)})`,
    exists: () => recipeExists(d.id, l),
    write: () => getRecipe(SYSTEM, d.id, l),
  }));
  return runQueue("chef", l === "en" ? "Chef Simrah recipes" : `Chef Simrah recipes in ${langName(l)}`, items);
}

/* ---------- v1.61 Brain Games trivia ---------- */
export function buildTrivia(cats = [], rounds = 1) {
  if (!aiEnabled()) throw new HttpError(400, "Switch the AI on first: questions are written by the AI.");
  const want = (Array.isArray(cats) ? cats : []).map(String);
  if (!want.length) throw new HttpError(400, "Choose at least one category.");
  const n = Math.max(1, Math.min(10, Number(rounds) || 1));
  const items = [];
  for (const c of want) for (let i = 0; i < n; i++) items.push({ title: `${c}: 20 questions (${i + 1} of ${n})`, exists: () => false, write: () => writeTrivia(SYSTEM, c, 20) });
  return runQueue("trivia", "General Knowledge questions", items);
}

/* ---------- Future-ready lessons ---------- */

/** Who the lessons are for, as a profile Future-ready understands: a job, a course of study, or school. */
function audienceProfile(b = {}) {
  const who = String(b.who || "");
  if (who === "jss" || who === "ss") return { role: "secondary", schoolClass: who === "ss" ? "SS 1" : "JSS 1" };
  const name = String(b.name || "").trim().slice(0, 80);
  if (name.length < 2) throw new HttpError(400, who === "course" ? "Type the course of study, like Accounting." : "Type the job title, like Accountant.");
  if (who === "course") return { role: "university", programme: name };
  return { role: "professional", jobTitle: name, industry: String(b.industry || "").trim().slice(0, 60) };
}
const futureKey = (topic, n, key) => `lesson:${topic}:${n}:${key}`;
export function buildFuture(b = {}) {
  if (!aiEnabled()) throw new HttpError(400, "Switch the AI on first: lessons are written by the AI.");
  const profile = audienceProfile(b);
  const user = { ...SYSTEM, profile: json(profile) };
  const who = persona(user);
  const items = [];
  // A job's "Is my job AI-proof?" assessment and 30-day plan is shared too.
  if (who.group !== "school" && b.assess !== false) items.push({
    title: `Is my job AI-proof? (${who.role || who.field})`,
    exists: () => !!db.get("SELECT 1 FROM future_cache WHERE key=?", `assess:${who.group === "campus" ? "course-" : ""}${jobKey(profile.jobTitle || profile.programme)}:${industryKey(profile.industry || "")}`),
    write: () => assessJob(user, { jobTitle: profile.jobTitle || profile.programme, industry: profile.industry || "" }),
  });
  for (const t of who.topics) t.lessons.forEach((title, i) => items.push({
    title,
    exists: () => !!db.get("SELECT 1 FROM future_cache WHERE key=?", futureKey(t.id, i + 1, who.key)),
    write: () => futureLesson(user, t.id, i + 1),
  }));
  return runQueue("future", `Future-ready lessons for ${who.label}`, items.slice(0, MAX_ITEMS));
}

/* ---------- professional certification courses ---------- */
const credentialMarker = (id) => `[Simrah credential:${String(id).slice(0, 80)}]`;
function credentialCourse(credential, admin) {
  initializeUniversity();
  const marker = credentialMarker(credential.id);
  let course = db.get("SELECT * FROM uni_courses WHERE level='Professional certification' AND about LIKE ? ORDER BY created_at LIMIT 1", `%${marker}%`);
  if (course) return course;
  const details = [marker, credential.path || credential.why || "Check the awarding body's current candidate handbook.", credential.url ? `Official information: ${credential.url}` : ""].filter(Boolean).join(" ").slice(0, 300);
  course = addCourse({
    institution: credential.body || "Professional awarding body",
    programme: credential.name,
    level: "Professional certification",
    title: credential.name,
    about: details,
  }, admin);
  return courseById(course.id);
}

function credentialCourseState(credential) {
  initializeUniversity();
  const course = db.get("SELECT * FROM uni_courses WHERE level='Professional certification' AND about LIKE ? ORDER BY created_at LIMIT 1", `%${credentialMarker(credential.id)}%`);
  if (!course) return { id: credential.id, state: "none", lessons: 0, topics: 0 };
  const listing = course.catalogue_id ? db.get("SELECT status FROM catalogue WHERE id=?", course.catalogue_id) : null;
  const pack = systemCourse(UNI_PREFIX + course.id, "uni");
  const lessons = pack ? db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0", pack.id).n : 0;
  const state = listing?.status === "listed" ? "ready" : pack?.status === "processing" ? "building" : pack?.status === "ready" ? "ready" : lessons ? "partial" : "none";
  return { id: credential.id, state, lessons, topics: parse(course.outline, []).length, outlineNote: course.outline_note || "", courseId: course.id };
}

/** A database-free fallback for searching the professional credential directory. */
export function searchBuildAheadCredentialDirectory(query = "") {
  const q = String(query || "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 120);
  if (q.length < 2) return [];
  return CREDENTIALS.filter((credential) => [credential.id, credential.name, credential.body, credential.region,
    ...(credential.sectors || []), ...(credential.roles || [])].join(" ").toLowerCase().includes(q))
    .sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""))).slice(0, 40)
    .map((credential) => ({ id: credential.id, name: credential.name, body: credential.body, region: credential.region,
      kind: credential.kind, path: credential.path || credential.why || "", url: credential.url || "",
      state: "unknown", lessons: 0, topics: 0 }));
}

/** Search the existing professional credential directory without an AI call. */
export function searchBuildAheadCredentials(query = "") {
  const matches = searchBuildAheadCredentialDirectory(query);
  const results = matches.map((credential) => {
    let progress;
    try { progress = credentialCourseState(credential); }
    catch (error) {
      // Course-state metadata is only a badge; preserve the searchable credential and allow an admin to retry its build.
      console.error(`[build-ahead] Could not read certification status for ${credential.id}:`, error);
      progress = { id: credential.id, state: "unknown", lessons: 0, topics: 0 };
    }
    return { ...credential, ...progress, id: credential.id, name: credential.name, body: credential.body, region: credential.region,
      kind: credential.kind, path: credential.path || "", url: credential.url || "" };
  });
  return results.sort((a, b) => (a.state === "ready") - (b.state === "ready") || a.name.localeCompare(b.name)).slice(0, 40);
}

/** Create the official-syllabus outline and prepare its reusable lessons through the normal course pipeline. */
function buildCredentialAhead(credential, admin, { expand = false } = {}) {
  if (!aiEnabled()) throw new HttpError(400, "Switch the AI on first: certification courses are researched and written by the AI.");
  const course = credentialCourse(credential, admin);
  const outlineCount = parse(course.outline, []).length;
  if (expand && outlineCount > 24) return { started: 0, skipped: 1, state: "ready", name: credential.name, topics: outlineCount };
  const listed = course.catalogue_id && db.get("SELECT 1 FROM catalogue WHERE id=? AND status='listed'", course.catalogue_id);
  if (listed && !expand) return { started: 0, skipped: 1, state: "ready", name: credential.name, topics: outlineCount };
  const subject = UNI_PREFIX + course.id;
  const have = systemCourse(subject, "uni");
  if (have?.status === "processing") return { started: 0, skipped: 1, state: "building", name: credential.name };
  if (have?.status === "ready" && !expand) return { started: 0, skipped: 1, state: "ready", name: credential.name, topics: outlineCount };
  const id2 = have?.id || "p_" + randomUUID();
  const syllabus = have ? parse(have.syllabus, { subject, track: "uni" }) : { subject, track: "uni" };
  db.run("UPDATE packs SET syllabus=?, status='ready', updated_at=? WHERE id=?", json({ ...syllabus, count: null, ...(expand ? { expandOutline: true } : {}) }), now(), id2);
  if (!have) db.run("INSERT INTO packs (id, user_id, title, status, color, syllabus, created_at, updated_at) VALUES (?,?,?,'processing',0,?,?,?)",
    id2, SYSTEM.id, `${credential.name} · Exam prep`.slice(0, 100), json({ subject, track: "uni", count: null, ...(expand ? { expandOutline: true } : {}) }), now(), now());
  enqueueSyllabus(id2, admin.id);
  return { started: 1, skipped: 0, state: "building", name: credential.name, expanded: expand };
}

export function buildCertificationAhead(id, admin, options = {}) {
  const credential = CREDENTIALS.find((x) => x.id === String(id || ""));
  if (!credential) throw new HttpError(404, "That professional certification isn't in Simrah's directory.");
  return buildCredentialAhead(credential, admin, options);
}

/** Build a credential that is not already in the curated directory. Syllabus lookup starts when the course is queued. */
export function buildCustomCertificationAhead(input = {}, admin) {
  const name = String(input.name || "").trim().replace(/\s+/g, " ").slice(0, 120);
  const body = String(input.body || "Awarding body to verify").trim().replace(/\s+/g, " ").slice(0, 140);
  const path = String(input.details || "").trim().replace(/\s+/g, " ").slice(0, 80);
  let url = "";
  if (input.url) {
    try {
      const parsed = new URL(String(input.url).trim());
      if (parsed.protocol !== "https:") throw new Error();
      url = parsed.toString();
      if (url.length > 130) throw new Error();
    } catch { throw new HttpError(400, "Use a valid HTTPS link for the awarding body's official site, or leave the link blank."); }
  }
  if (name.length < 3 || body.length < 3) throw new HttpError(400, "Enter the professional certification name and its awarding body.");
  const id = `custom-${createHash("sha256").update(`${body.toLowerCase()}\n${name.toLowerCase()}`).digest("hex").slice(0, 24)}`;
  return buildCredentialAhead({ id, name, body, url, path, region: "Nigeria / international", kind: "professional certification" }, admin);
}

function futureBuilt() {
  const rows = db.all("SELECT key FROM future_cache WHERE kind='lesson'");
  const by = new Map();
  for (const r of rows) { const k = r.key.split(":").slice(3).join(":"); by.set(k, (by.get(k) || 0) + 1); }
  return [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([key, lessons]) => ({ key, lessons }));
}

export function buildAheadOverview() {
  initializeUniversity();
  const school = db.get("SELECT COUNT(*) AS n FROM catalogue WHERE school_key IS NOT NULL AND school_key NOT LIKE 'uni:%'").n;
  const uni = db.get("SELECT COUNT(*) AS n FROM uni_courses WHERE catalogue_id IS NOT NULL").n;
  return {
    ai: aiEnabled(),
    school: { listed: school }, uni: { listed: uni },
    promotion: PAPERS.map(promoState),
    deen: deenState(),
    deep: deepState(),
    chef: chefState(),
    trivia: triviaState(),
    future: futureBuilt(),
    kernels: (() => { try { return kernelStats(); } catch { return { kernels: 0, reused: 0 }; } })(), // v2.44 the shared lesson plans
    videos: (() => { try { return db.get("SELECT COUNT(*) AS n FROM deen_videos WHERE scope IN ('uni','cert','school') AND status='listed'").n; } catch { return 0; } })(),
    run: runStatus(),
  };
}
