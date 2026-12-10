// v1.48 Deen Academy as one programme of subjects, with no timeline. Each subject (public/js/deen/faculties.js)
// gathers its courses (users.deen.learned), its Knowledge Library lessons (deen_knowledge_done) and its books
// (deen_book_done). A learner covers them in any order at their own pace; when every lesson of every subject is done,
// Deen Academy certificate is issued (graduate). Hadith reading in the two Sahihs stays optional.
import { db, parse } from "./db.js";
import { HttpError } from "./http.js";
import { featureOn } from "./control.js";
import { issue } from "./books.js";
import { schoolBooks } from "./deenSchoolBooks.js";
import { ACADEMY_NAME, FACULTIES, MODULE_PASS, STAGES, facultyById, gradeOf, moduleId, rankFor, stageOf } from "../public/js/deen/faculties.js";
import { trackById } from "../public/js/deen/school.js";
import { subjectById } from "../public/js/deen/knowledge.js";
import { PASS } from "../public/js/deen/exam.js";
import { issueCircleCertificates } from "./usrah.js";
import { cleanTitle, reviewMaps } from "./deenReview.js";
import { hadithLessons } from "./deenHadithLessons.js";

/* v1.51 module exams: one per subject per stage (see STAGES), the best score kept. */
let made = false;
export function ensureModules() {
  if (made) return;
  db.exec(`CREATE TABLE IF NOT EXISTS deen_module_exams (user_id TEXT NOT NULL, module TEXT NOT NULL, best INTEGER NOT NULL, last INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 1, at TEXT NOT NULL, passed_at TEXT, PRIMARY KEY (user_id, module));
    CREATE TABLE IF NOT EXISTS deen_exam_sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, module TEXT NOT NULL, paper TEXT NOT NULL, created_at TEXT NOT NULL, score INTEGER, submitted_at TEXT);`);
  made = true;
}
const moduleScores = (userId) => { ensureModules(); return Object.fromEntries(db.all("SELECT module, best, attempts, passed_at AS passedAt FROM deen_module_exams WHERE user_id=?", userId).map((r) => [r.module, r])); };

function progress(user) {
  const learned = parse(db.get("SELECT deen FROM users WHERE id=?", user.id)?.deen, {})?.learned || {};
  const known = Object.fromEntries(db.all("SELECT lesson_id, score FROM deen_knowledge_done WHERE user_id=?", user.id).map((r) => [r.lesson_id, r.score]));
  const books = schoolBooks(user);
  const rv = reviewMaps();
  // v1.50 one score per lesson whatever its source, and a lesson kept for a topic takes the best of its duplicates.
  const score = { ...learned, ...known, ...Object.fromEntries(books.flatMap((b) => b.lessons).filter((l) => l.done != null).map((l) => [l.id, l.done])) };
  const best = { ...score };
  for (const [drop, keep] of Object.entries(rv.merged)) if (score[drop] != null) best[keep] = Math.max(Number(best[keep] ?? 0), Number(score[drop]));
  const hadith = hadithLessons(user);
  for (const l of hadith.flatMap((c) => c.lessons)) if (l.done != null) score[l.id] = best[l.id] = l.done;
  return { learned, known, books, hadith, rv, best, exams: moduleScores(user.id) };
}

/** v1.49 a lesson counts (done) only when its exam is passed; a lower best score shows as "retake". */
const mark = (l, score) => {
  const n = score == null ? null : Number(score);
  return { ...l, done: n != null && n >= PASS ? n : null, retake: n != null && n < PASS ? n : null };
};
/** One subject with everything in it, each lesson ticked when this learner has passed its exam. */
function build(f, p) {
  const { merged, titles } = p.rv;
  // v1.50 a lesson the review found covered by another is listed (it can still be read) but not required.
  const one = (l, kind, group, from = "") => {
    const x = mark({ ...l, title: titles[l.id] || (kind === "book" ? cleanTitle(l.title) : l.title), subject: f.id, subjectTitle: f.title, group, kind, stage: stageOf(kind, from) }, p.best[l.id]);
    if (merged[l.id]) { x.covered = merged[l.id]; x.done = null; x.retake = null; }
    return x;
  };
  const courses = f.tracks.map(trackById).filter(Boolean).map((t) => ({
    id: t.id, title: t.title, ic: t.ic, tone: t.tone,
    lessons: t.lessons.map((l) => one({ id: l.id, title: l.title, mins: l.mins, href: `/deen/school/lesson/${l.id}` }, "course", t.title)),
  }));
  const library = f.knowledge.map(subjectById).filter(Boolean).map((s) => ({
    id: s.id, title: s.title, ic: s.ic, tone: s.tone,
    stage: stageOf("library", s.id),
    lessons: s.lessons.map((l) => one({ id: l.id, title: l.title, href: `/deen/knowledge/lesson/${l.id}` }, "library", s.title, s.id)),
  }));
  const books = p.books.filter((b) => b.faculty === f.id).map((b) => ({
    ...b, lessons: b.lessons.map((l) => one({ id: l.id, book: b.id, topic: l.topic, title: l.title, mins: l.mins, href: `/deen/school/book/${b.id}/${l.topic}` }, "book", b.title)),
  })).map((b) => ({ ...b, done: b.lessons.filter((l) => l.done != null).length, total: b.lessons.filter((l) => !l.covered).length }));
  // v1.51 the two Sahihs, book by book, in Hadith and the Sunnah.
  const hadith = f.id === "hadith" ? p.hadith.map((c) => ({
    id: c.id, title: c.title, ar: c.ar, author: c.author, ic: "scroll", tone: f.tone,
    lessons: c.lessons.map((l) => one({ id: l.id, col: c.id, n: l.n, title: l.title, mins: l.mins, count: l.count, href: `/deen/school/hadith/${c.id}/${l.n}` }, "hadith", c.title)),
  })) : [];
  // v1.54 a subject the administrator added: its own lessons, written in full by Simrah.
  const own = f.custom?.length ? [{ id: f.id, title: f.title, ic: f.ic, tone: f.tone, lessons: f.custom.map((l) => one({ id: l.id, title: l.title, href: `/deen/school/custom/${l.id}` }, "custom", f.title, String(f.stage || 2))) }] : [];
  const every = [...courses, ...library, ...books, ...hadith, ...own].flatMap((g) => g.lessons);
  const titleOf = Object.fromEntries(every.map((l) => [l.id, l.title]));
  for (const l of every) if (l.covered) l.coveredBy = titles[l.covered] || titleOf[l.covered] || null;
  // Required: everything not covered, stage by stage (v1.51), each stage in the subject's own order.
  const all = [...courses, ...library, ...books, ...hadith, ...own].flatMap((g) => g.lessons).filter((l) => !l.covered).sort((a, b) => a.stage - b.stage);
  // A module: the subject at one stage. Its exam opens when all its lessons are passed.
  const modules = STAGES.map((st) => {
    const ls = all.filter((l) => l.stage === st.n);
    if (!ls.length) return null;
    const id = moduleId(f.id, st.n), ex = p.exams[id];
    const done = ls.filter((l) => l.done != null).length;
    return { id, subject: f.id, subjectTitle: f.title, stage: st.n, stageTitle: st.title, done, total: ls.length, open: done >= ls.length,
      exam: ex ? ex.best : null, attempts: ex?.attempts || 0, passed: !!ex && ex.best >= MODULE_PASS, grade: ex ? gradeOf(ex.best) : "",
      average: done ? Math.round(ls.reduce((n, l) => n + (Number(l.done) || 0), 0) / done) : null };
  }).filter(Boolean);
  const next = all.find((l) => l.done == null);
  const exam = modules.find((m) => m.open && !m.passed);
  return {
    id: f.id, title: f.title, ar: f.ar, ic: f.ic, tone: f.tone, blurb: f.blurb, courses, library, books, hadith, own, custom: !!f.custom, required: all, modules,
    done: all.length - all.filter((l) => l.done == null).length, total: all.length, scores: all.map((l) => Number(l.done) || 0),
    covered: every.length - all.length,
    examsPassed: modules.filter((m) => m.passed).length, exams: modules.length,
    next: exam && (!next || next.stage > exam.stage) ? { title: `Module exam: ${f.title}, ${exam.stageTitle}`, href: `/deen/school/exam/${exam.id}`, exam: true } : next ? { title: next.title, href: next.href } : null,
  };
}

/**
 * v1.50 one path through the whole school with the subjects mixed: each subject's lessons are spread evenly along it,
 * so a learner moves between 'aqidah, fiqh, seerah, the Qur'an and the rest instead of one subject for weeks.
 */
function mixed(subjects) {
  // v1.51 stage by stage: the Foundation of every subject first, mixed, then the Intermediate, then the Advanced.
  return STAGES.flatMap((st) => {
    const order = [];
    subjects.forEach((s, si) => { const ls = s.required.filter((l) => l.stage === st.n); ls.forEach((l, i) => order.push({ l, k: i, si })); });
    return order.sort((a, b) => a.k - b.k || a.si - b.si).map((x) => x.l);
  });
}
const brief = (l) => ({ id: l.id, title: l.title, href: l.href, subject: l.subject, subjectTitle: l.subjectTitle, group: l.group, kind: l.kind, stage: l.stage, retake: l.retake ?? null });
const examItem = (m) => ({ id: m.id, title: `Module exam: ${m.subjectTitle}`, href: `/deen/school/exam/${m.id}`, subject: m.subject, subjectTitle: `${m.stageTitle} stage`, group: "Module exam", kind: "exam", stage: m.stage, retake: m.exam ?? null });
/** Where the learner is in the three stages, and each stage's modules. */
function stagesOf(subjects) {
  const mods = subjects.flatMap((s) => s.modules);
  return STAGES.map((st) => {
    const ms = mods.filter((m) => m.stage === st.n);
    const done = ms.reduce((n, m) => n + m.done, 0), total = ms.reduce((n, m) => n + m.total, 0);
    return { n: st.n, id: st.id, title: st.title, ar: st.ar, blurb: st.blurb, done, total, modules: ms.length, passed: ms.filter((m) => m.passed).length, complete: ms.length > 0 && ms.every((m) => m.passed) };
  }).filter((st) => st.modules);
}
const currentStageOf = (subjects) => stagesOf(subjects).find((st) => !st.complete) || null;
export function currentAcademyStage(user) {
  if (user?.role === "admin") return null;
  const p = progress(user);
  return currentStageOf(FACULTIES.map((f) => build(f, p)))?.n || null;
}
export function assertStageOpen(user, target) {
  if (user?.role === "admin") return;
  const requested = Number(target);
  const current = currentAcademyStage(user);
  if (current == null || requested <= current) return;
  const here = STAGES.find((st) => st.n === current);
  const there = STAGES.find((st) => st.n === requested);
  throw new HttpError(409, `Finish the ${here?.title || "current"} stage and pass its module exams before opening ${there?.title || "the next"}. You can choose any subject within your current stage.`);
}
const finished = (subjects) => subjects.some((s) => s.total) && subjects.every((s) => s.done >= s.total && s.modules.every((m) => m.passed));

/** Every subject with its numbers (not each lesson), the learner's rank, and where to carry on. */
export function schoolOverview(user) {
  const p = progress(user);
  const subjects = FACULTIES.map((f) => build(f, p));
  const done = subjects.reduce((n, s) => n + s.done, 0), total = subjects.reduce((n, s) => n + s.total, 0);
  const cert = db.get("SELECT id, score, issued_at AS issuedAt FROM certificates WHERE user_id=? AND kind='deen' AND revoked=0", user.id) || null;
  // Continue inside the current stage, switching subjects in lesson order. Its module exams close the stage.
  const path = mixed(subjects);
  const stages = stagesOf(subjects);
  const currentStage = currentStageOf(subjects);
  const left = path.filter((l) => l.done == null && (!currentStage || l.stage === currentStage.n));
  const exams = subjects.flatMap((s) => s.modules).filter((m) => m.open && !m.passed && (!currentStage || m.stage === currentStage.n)).sort((a, b) => a.stage - b.stage).map(examItem);
  const upNext = [...exams, ...left.filter((l) => l.retake == null).map(brief), ...left.filter((l) => l.retake != null).map(brief)].slice(0, 6);
  return {
    subjects: subjects.map((s) => ({ id: s.id, title: s.title, ar: s.ar, ic: s.ic, tone: s.tone, blurb: s.blurb, done: s.done, total: s.total, books: s.books.length, hadith: s.hadith.length, exams: s.exams, examsPassed: s.examsPassed, next: s.next })),
    done, total, ...rankFor(done, total), complete: finished(subjects),
    stages, stage: currentStage?.n || null, currentStage: currentStage?.n || null, stageTitle: currentStage?.title || "Complete",
    examsOpen: exams.length, examsPassed: subjects.reduce((n, s) => n + s.examsPassed, 0), examsTotal: subjects.reduce((n, s) => n + s.exams, 0),
    next: upNext[0] ? { ...upNext[0], subjectTitle: upNext[0].subjectTitle } : null, upNext,
    retakes: left.filter((l) => l.retake != null).length,
    covered: subjects.reduce((n, s) => n + s.covered, 0),
    books: p.books.length, certificate: cert,
  };
}

export function subjectDetail(user, id) {
  const f = facultyById(id);
  if (!f) return null;
  const p = progress(user);
  const all = FACULTIES.map((x) => build(x, p));
  const s = all.find((x) => x.id === f.id);
  const current = currentStageOf(all)?.n || null;
  s.currentStage = current;
  // The subject's suggested action stays inside the learner's current stage. Other lessons remain selectable there.
  const exam = s.modules.find((m) => m.stage === current && m.open && !m.passed);
  const next = s.required.find((l) => l.stage === current && l.done == null);
  s.next = exam ? examItem(exam) : next ? brief(next) : null;
  delete s.scores; delete s.required;
  return s;
}

/** v1.51 every subject built, with its lessons (for the module exams and the transcript). */
export const schoolSubjects = (user) => { const p = progress(user); return { p, subjects: FACULTIES.map((f) => build(f, p)) }; };

/** Issues the Deen Academy certificate once every lesson of every subject is done. Returns it, or null. */
export function graduate(user) {
  if (!featureOn("certificates", user)) return null;
  const p = progress(user);
  const subjects = FACULTIES.map((f) => build(f, p));
  const total = subjects.reduce((n, s) => n + s.total, 0);
  // v1.51 the diploma needs every lesson and every module exam passed; its mark is the average of the module exams.
  if (!finished(subjects)) return null;
  const mods = subjects.flatMap((s) => s.modules);
  const average = Math.round(mods.reduce((a, m) => a + m.exam, 0) / mods.length);
  const c = issue(user, "deen", "year", ACADEMY_NAME, { lessons: total, subjects: subjects.length, books: p.books.length, modules: mods.length, stages: STAGES.length, grade: gradeOf(average) }, average);
  // v1.49 a couple's or family's certificate also waits for every subject: finishing the school may complete it.
  try { issueCircleCertificates(user.id); } catch { /* the school certificate stands */ }
  return c;
}

/** True when this learner has passed every lesson of every subject (for the Nikah and Usrah certificates). */
export function schoolComplete(userId) {
  const p = progress({ id: userId });
  return finished(FACULTIES.map((f) => build(f, p)));
}
