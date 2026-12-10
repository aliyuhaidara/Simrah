// v1.51 Deen Academy as an academy: module exams and the transcript.
// A module is one subject at one stage (Foundation, Intermediate, Advanced: STAGES in public/js/deen/faculties.js).
// When every lesson of a module is passed its exam opens: ten questions drawn from all its lessons, a fresh paper each
// time, the answers kept on the server and marked there. The best score is kept; MODULE_PASS or more passes, graded
// A (85+), B (70+), C (60+). The diploma (Deen Academy certificate) needs every module exam passed.
import { randomUUID } from "node:crypto";
import { db, json, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { assertStageOpen, ensureModules, graduate, schoolOverview, schoolSubjects } from "./deenProgram.js";
import { bookLesson } from "./deenSchoolBooks.js";
import { hadithLesson } from "./deenHadithLessons.js";
import { readEnrol } from "./deenCampus.js";
import { lessonById } from "../public/js/deen/school.js";
import { academyLesson } from "../public/js/deen/academy.js";
import { ACADEMY_AR_NAME, ACADEMY_NAME, GRADE_WORDS, MODULE_PASS, STAGES, gradeOf } from "../public/js/deen/faculties.js";

export const PAPER = 10;
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function findModule(user, id) {
  const { subjects } = schoolSubjects(user);
  for (const s of subjects) {
    const m = s.modules.find((x) => x.id === id);
    if (m) return { s, m, lessons: s.required.filter((l) => l.stage === m.stage) };
  }
  throw new HttpError(404, "That module isn't in Deen Academy.");
}

/** The questions of one lesson, wherever it comes from (an empty list when it has none). */
function quizOf(l) {
  try {
    if (l.kind === "course") return lessonById(l.id)?.quiz || [];
    if (l.kind === "library") return parse(db.get("SELECT content FROM deen_knowledge WHERE id=?", l.id)?.content, null)?.quiz || [];
    if (l.kind === "book") return bookLesson(null, l.book, l.topic).lesson.quiz;
    if (l.kind === "hadith") return hadithLesson(null, l.col, l.n).lesson.quiz;
    if (l.kind === "custom") return parse(db.get("SELECT content FROM deen_deep WHERE id=?", l.id)?.content, null)?.exam || []; // v1.54
  } catch { /* a lesson that can't be opened just gives no questions */ }
  return [];
}

/** A module's state for its exam page: what it covers, whether it is open, the learner's best. */
export function moduleInfo(user, id) {
  const { s, m, lessons } = findModule(user, id);
  assertStageOpen(user, m.stage);
  const st = STAGES.find((x) => x.n === m.stage);
  return {
    module: { ...m, ar: s.ar, ic: s.ic, tone: s.tone, stageAr: st.ar, questions: PAPER, pass: MODULE_PASS },
    lessons: lessons.map((l) => ({ id: l.id, title: l.title, href: l.href, done: l.done, group: l.group })),
    left: lessons.filter((l) => l.done == null).length,
  };
}

/** A fresh paper: ten questions spread across the module's lessons, options shuffled. Answers stay on the server. */
export function startModuleExam(user, id) {
  ensureModules();
  const { m, lessons } = findModule(user, id);
  assertStageOpen(user, m.stage);
  if (!m.open) throw new HttpError(409, `Pass every lesson of this module first (${m.total - m.done} to go).`);
  // One question from each lesson in turn (lessons shuffled), round after round, until the paper is full.
  const banks = shuffle(lessons.map((l) => ({ l, qs: shuffle([...quizOf(l)].filter((q) => q?.q && Array.isArray(q.o) && q.o.length >= 2)) })).filter((b) => b.qs.length));
  const paper = [];
  while (paper.length < PAPER && banks.some((b) => b.qs.length)) {
    for (const b of banks) {
      if (paper.length >= PAPER) break;
      const q = b.qs.shift();
      if (!q) continue;
      const order = shuffle(q.o.map((_, i) => i));
      paper.push({ q: q.q, o: order.map((i) => q.o[i]), a: order.indexOf(Number(q.a) || 0), why: q.why || "", from: b.l.title });
    }
  }
  if (paper.length < 3) throw new HttpError(409, "This module's lessons don't have enough questions for an exam yet. Please try again later.");
  const sid = "mx_" + randomUUID();
  db.run("INSERT INTO deen_exam_sessions (id, user_id, module, paper, created_at) VALUES (?,?,?,?,?)", sid, user.id, id, json(paper), now());
  return { id: sid, module: id, title: `${m.subjectTitle}: ${m.stageTitle} stage`, pass: MODULE_PASS, questions: paper.map((q) => ({ q: q.q, o: q.o, from: q.from })) };
}

/** Marks a paper ({ answers: [index per question] }), keeps the best score, and may complete the diploma. */
export function submitModuleExam(user, sid, answers = []) {
  ensureModules();
  const row = db.get("SELECT * FROM deen_exam_sessions WHERE id=? AND user_id=?", String(sid), user.id);
  if (!row) throw new HttpError(404, "That exam paper isn't there. Start the exam again.");
  const { m } = findModule(user, row.module);
  assertStageOpen(user, m.stage);
  if (row.submitted_at) throw new HttpError(409, "This paper has already been handed in. Start a fresh one to try again.");
  const paper = parse(row.paper, []);
  const picked = paper.map((_, i) => (Number.isInteger(Number(answers?.[i])) ? Number(answers[i]) : -1));
  const right = paper.filter((q, i) => picked[i] === q.a).length;
  const score = Math.round((right / paper.length) * 100);
  db.run("UPDATE deen_exam_sessions SET score=?, submitted_at=? WHERE id=?", score, now(), row.id);
  const passed = score >= MODULE_PASS;
  db.run(`INSERT INTO deen_module_exams (user_id, module, best, last, attempts, at, passed_at) VALUES (?,?,?,?,1,?,?)
    ON CONFLICT(user_id, module) DO UPDATE SET best=MAX(best, excluded.best), last=excluded.last, attempts=attempts+1, at=excluded.at, passed_at=COALESCE(passed_at, excluded.passed_at)`,
    user.id, row.module, score, score, now(), passed ? now() : null);
  const best = db.get("SELECT best FROM deen_module_exams WHERE user_id=? AND module=?", user.id, row.module).best;
  const certificate = passed ? graduate(user) : null;
  return {
    score, right, n: paper.length, passed, best, grade: gradeOf(score), gradeWords: GRADE_WORDS[gradeOf(score)],
    review: paper.map((q, i) => ({ q: q.q, o: q.o, a: q.a, picked: picked[i], why: q.why, from: q.from })),
    program: schoolOverview(user), certificate: certificate || null,
  };
}

/** The transcript: every module by stage with its lessons, its exam and its grade, and the overall result. */
function transcriptRef(id, no, mods) {
  let x = 2166136261;
  for (const ch of `${id}|${no}|${mods.map((m) => `${m.id}:${m.exam ?? ""}:${m.done}`).join(",")}`) x = Math.imul(x ^ ch.charCodeAt(0), 16777619) >>> 0;
  return `DA-${(no || String(id)).replace(/[^A-Z0-9]/gi, "").slice(-6).toUpperCase()}-${x.toString(36).toUpperCase().padStart(7, "0").slice(0, 7)}`;
}

export function transcript(user) {
  const { subjects } = schoolSubjects(user);
  const enrol = readEnrol(user);
  const u = db.get("SELECT name, avatar FROM users WHERE id=?", user.id) || {};
  const name = u.name || "";
  const cert = db.get("SELECT id, score, issued_at AS issuedAt FROM certificates WHERE user_id=? AND kind='deen' AND revoked=0", user.id) || null;
  const mods = subjects.flatMap((s) => s.modules.map((m) => ({ ...m, ic: s.ic, tone: s.tone })));
  const stages = STAGES.map((st) => ({ ...st, modules: mods.filter((m) => m.stage === st.n) })).filter((st) => st.modules.length);
  const sat = mods.filter((m) => m.exam != null);
  const average = sat.length ? Math.round(sat.reduce((n, m) => n + m.exam, 0) / sat.length) : null;
  return {
    name, number: enrol?.no || "", enrolled: enrol?.at || null, academyName: ACADEMY_NAME, academyArabicName: ACADEMY_AR_NAME, stages, pass: MODULE_PASS, grades: GRADE_WORDS,
    lessons: { done: subjects.reduce((n, s) => n + s.done, 0), total: subjects.reduce((n, s) => n + s.total, 0) },
    modules: { passed: mods.filter((m) => m.passed).length, total: mods.length, sat: sat.length },
    average, grade: average == null ? "" : gradeOf(average), certificate: cert,
    // v1.64 the redesigned transcript: the learner's photo, each subject's progress, the date it was made and a
    // reference that changes when the record changes.
    photo: u.avatar ? `data:image/jpeg;base64,${u.avatar}` : null,
    subjects: subjects.map((s) => ({ id: s.id, title: s.title, ar: s.ar || "", ic: s.ic, tone: s.tone, done: s.done, total: s.total, examsPassed: s.examsPassed, exams: s.exams })),
    at: new Date().toISOString(),
    ref: transcriptRef(user.id, enrol?.no || "", mods),
  };
}

/**
 * v1.58 the learner's report: every lesson they've passed (subject, course or book, score, date where known), each
 * subject's progress, the module exams, the Nikah or Usrah Academy lessons they passed, and a short summary written
 * from the numbers (no AI). The page turns it into a PDF or Word document.
 */
export function schoolReport(user) {
  const t = transcript(user);
  const { subjects } = schoolSubjects(user);
  const dates = Object.fromEntries(db.all("SELECT lesson_id, at FROM deen_knowledge_done WHERE user_id=?", user.id).map((r) => [r.lesson_id, r.at]));
  const kindName = { course: "Course", library: "Knowledge Library", book: "Book", hadith: "Hadith", custom: "Lesson" };
  const per = subjects.map((s) => {
    const done = s.required.filter((l) => l.done != null);
    return {
      id: s.id, title: s.title, done: s.done, total: s.total, examsPassed: s.examsPassed, exams: s.exams,
      average: done.length ? Math.round(done.reduce((n, l) => n + Number(l.done), 0) / done.length) : null,
      retakes: s.required.filter((l) => l.retake != null).length,
      lessons: done.map((l) => ({ title: l.title, from: `${kindName[l.kind] || ""}${l.group ? `: ${l.group}` : ""}`, score: Number(l.done), at: dates[l.id] || null })),
    };
  });
  let together = [];
  try {
    together = db.all("SELECT lesson_id, score, at FROM academy_scores WHERE user_id=? ORDER BY at", user.id).map((r) => {
      const a = academyLesson(r.lesson_id);
      return a ? { academy: a.academy.name, subject: a.subject.title, title: a.lesson.title, score: r.score, at: r.at } : null;
    }).filter(Boolean);
  } catch { /* no academy lessons yet */ }
  const lessons = per.reduce((n, s) => n + s.lessons.length, 0);
  const scored = per.flatMap((s) => s.lessons.map((l) => l.score));
  const average = scored.length ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length) : null;
  const started = per.filter((s) => s.done);
  const strong = started.filter((s) => s.average != null).sort((a, b) => b.average - a.average)[0] || null;
  const grow = started.filter((s) => s.average != null && s !== strong).sort((a, b) => a.average - b.average)[0] || null;
  const pct = t.lessons.total ? Math.round((t.lessons.done / t.lessons.total) * 100) : 0;
  const summary = [
    lessons ? `${t.name || "The student"} has passed ${lessons} lesson${lessons === 1 ? "" : "s"} of ${t.academyName || ACADEMY_NAME} (${pct}% of the ${t.lessons.total}), across ${started.length} of ${per.length} subjects${average != null ? `, with an average score of ${average}%` : ""}.` : `${t.name || "The student"} has enrolled in ${t.academyName || ACADEMY_NAME} and has not passed a lesson yet.`,
    strong ? `Strongest subject so far: ${strong.title} (${strong.average}% on ${strong.done} lesson${strong.done === 1 ? "" : "s"}).` : "",
    grow && grow.average < 85 ? `To work on: ${grow.title} (${grow.average}%).` : "",
    t.modules.passed ? `Module exams passed: ${t.modules.passed} of ${t.modules.total}${t.average != null ? `, average ${t.average}% (grade ${t.grade})` : ""}.` : "",
    per.reduce((n, s) => n + s.retakes, 0) ? `Lessons waiting for a retake: ${per.reduce((n, s) => n + s.retakes, 0)}.` : "",
    together.length ? `Studied together in ${[...new Set(together.map((x) => x.academy))].join(" and ")}: ${together.length} lesson${together.length === 1 ? "" : "s"} passed.` : "",
    t.certificate ? `${t.academyName || ACADEMY_NAME} diploma has been awarded. MashaAllah.` : "",
  ].filter(Boolean);
  return { name: t.name, number: t.number, enrolled: t.enrolled, academyName: ACADEMY_NAME, academyArabicName: ACADEMY_AR_NAME, at: new Date().toISOString(), summary, lessons, total: t.lessons.total, average, modules: t.modules, grade: t.grade, examAverage: t.average, subjects: per, stages: t.stages, together, certificate: t.certificate };
}
