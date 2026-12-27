// v2.93 Professional Center: career growth, skills and certification preparation for working people. This file keeps the courses
// (a certifying body's papers → syllabus topics → lessons and questions with marking schemes) and what each person has done.
// Administrators build and check the courses (build.js); learn.js teaches, tests and works out how ready each person is.
import { createHash, randomUUID } from "node:crypto";
import { featureOn } from "../control.js";
import { db, json, now, parse } from "../db.js";
import { HttpError } from "../http.js";
import { learnerType, readProfile } from "../engine/profile.js";
import { SKILL_COURSES, SKILL_VERSION } from "../data/proSkills.js";

export const str = (v, n = 200) => (typeof v === "string" || typeof v === "number" ? String(v).replace(/\s+/g, " ").trim().slice(0, n) : "");
export const para = (v, n = 4000) => (typeof v === "string" ? v.replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, n) : "");
export const list = (v, n, fn) => (Array.isArray(v) ? v : []).map(fn).filter(Boolean).slice(0, n);
export const id = (p) => `${p}_${randomUUID()}`;
export const isDay = (d) => /^\d{4}-\d\d-\d\d$/.test(d || "") && Number.isFinite(Date.parse(`${d}T00:00:00Z`));
export const hash = (s) => createHash("sha256").update(String(s)).digest("hex");
const clamp = (v, lo, hi, or) => { const n = Math.round(Number(v)); return Number.isFinite(n) && v !== "" && v !== null ? Math.max(lo, Math.min(hi, n)) : or; };
export { clamp };
export const link = (u) => { try { const x = new URL(String(u || "").trim()); return x.protocol === "https:" || x.protocol === "http:" ? x.toString().slice(0, 500) : ""; } catch { return ""; } };

let made = false;
export function ensure() {
  if (made) return;
  db.exec(`CREATE TABLE IF NOT EXISTS pro_courses (id TEXT PRIMARY KEY, kind TEXT NOT NULL DEFAULT 'cert', cred TEXT NOT NULL DEFAULT '', name TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', about TEXT NOT NULL DEFAULT '', url TEXT NOT NULL DEFAULT '', icon TEXT NOT NULL DEFAULT 'award',
      status TEXT NOT NULL DEFAULT 'draft', basis TEXT NOT NULL DEFAULT 'none', note TEXT NOT NULL DEFAULT '', sources TEXT NOT NULL DEFAULT '[]', syllabus TEXT NOT NULL DEFAULT '', scheme TEXT NOT NULL DEFAULT '', auto INTEGER NOT NULL DEFAULT 0, created_by TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS pro_papers (id TEXT PRIMARY KEY, course_id TEXT NOT NULL, pos INTEGER NOT NULL, code TEXT NOT NULL DEFAULT '', name TEXT NOT NULL, exam TEXT NOT NULL DEFAULT '{}');
    CREATE INDEX IF NOT EXISTS pro_papers_course ON pro_papers (course_id, pos);
    CREATE TABLE IF NOT EXISTS pro_topics (id TEXT PRIMARY KEY, paper_id TEXT NOT NULL, course_id TEXT NOT NULL, pos INTEGER NOT NULL, title TEXT NOT NULL, weight REAL NOT NULL DEFAULT 0, outcomes TEXT NOT NULL DEFAULT '[]');
    CREATE INDEX IF NOT EXISTS pro_topics_paper ON pro_topics (paper_id, pos);
    CREATE TABLE IF NOT EXISTS pro_lessons (id TEXT PRIMARY KEY, topic_id TEXT NOT NULL, course_id TEXT NOT NULL, pos INTEGER NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', edited INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS pro_lessons_topic ON pro_lessons (topic_id, pos); CREATE INDEX IF NOT EXISTS pro_lessons_course ON pro_lessons (course_id);
    CREATE TABLE IF NOT EXISTS pro_questions (id TEXT PRIMARY KEY, course_id TEXT NOT NULL, paper_id TEXT NOT NULL, topic_id TEXT NOT NULL, kind TEXT NOT NULL, q TEXT NOT NULL, options TEXT NOT NULL DEFAULT '[]', a INTEGER, why TEXT NOT NULL DEFAULT '', scheme TEXT NOT NULL DEFAULT '[]', marks REAL NOT NULL DEFAULT 1,
      origin TEXT NOT NULL DEFAULT 'simrah', source TEXT NOT NULL DEFAULT '', year TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'live', checked INTEGER NOT NULL DEFAULT 0, sig TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE UNIQUE INDEX IF NOT EXISTS pro_questions_sig ON pro_questions (course_id, sig); CREATE INDEX IF NOT EXISTS pro_questions_topic ON pro_questions (topic_id, status); CREATE INDEX IF NOT EXISTS pro_questions_paper ON pro_questions (paper_id, status);
    CREATE TABLE IF NOT EXISTS pro_resources (id TEXT PRIMARY KEY, course_id TEXT NOT NULL, topic_id TEXT NOT NULL DEFAULT '', title TEXT NOT NULL, url TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', path TEXT NOT NULL DEFAULT '', mime TEXT NOT NULL DEFAULT '', bytes INTEGER NOT NULL DEFAULT 0, at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS pro_jobs (id TEXT PRIMARY KEY, course_id TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', data TEXT NOT NULL DEFAULT '{}', status TEXT NOT NULL DEFAULT 'waiting', tries INTEGER NOT NULL DEFAULT 0, error TEXT NOT NULL DEFAULT '', by_user TEXT, at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS pro_jobs_status ON pro_jobs (status, at); CREATE INDEX IF NOT EXISTS pro_jobs_course ON pro_jobs (course_id, status);
    CREATE TABLE IF NOT EXISTS pro_joined (user_id TEXT NOT NULL, course_id TEXT NOT NULL, exam_date TEXT NOT NULL DEFAULT '', papers TEXT NOT NULL DEFAULT '[]', minutes INTEGER NOT NULL DEFAULT 30, trail TEXT NOT NULL DEFAULT '{}', at TEXT NOT NULL, seen_at TEXT NOT NULL, PRIMARY KEY (user_id, course_id));
    CREATE TABLE IF NOT EXISTS pro_done (user_id TEXT NOT NULL, lesson_id TEXT NOT NULL, course_id TEXT NOT NULL, score INTEGER NOT NULL, at TEXT NOT NULL, PRIMARY KEY (user_id, lesson_id));
    CREATE TABLE IF NOT EXISTS pro_answers (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, course_id TEXT NOT NULL, paper_id TEXT NOT NULL, topic_id TEXT NOT NULL, question_id TEXT NOT NULL, score REAL NOT NULL, given TEXT NOT NULL DEFAULT '', mode TEXT NOT NULL DEFAULT '', at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS pro_answers_user ON pro_answers (user_id, course_id, at);
    CREATE TABLE IF NOT EXISTS pro_mocks (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, course_id TEXT NOT NULL, paper_id TEXT NOT NULL, questions TEXT NOT NULL, minutes INTEGER NOT NULL, started_at TEXT NOT NULL, finished_at TEXT, answers TEXT, marks TEXT NOT NULL DEFAULT '{}', percent INTEGER, marking INTEGER NOT NULL DEFAULT 0);
    CREATE INDEX IF NOT EXISTS pro_mocks_user ON pro_mocks (user_id, course_id, started_at);
    CREATE TABLE IF NOT EXISTS pro_wanted (user_id TEXT NOT NULL, k TEXT NOT NULL, name TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', at TEXT NOT NULL, PRIMARY KEY (user_id, k));
    CREATE TABLE IF NOT EXISTS pro_reports (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, course_id TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, note TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS pro_people (user_id TEXT PRIMARY KEY, map TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS pro_licences (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', number TEXT NOT NULL DEFAULT '', expires TEXT NOT NULL DEFAULT '', target REAL NOT NULL DEFAULT 0, unit TEXT NOT NULL DEFAULT 'hours', log TEXT NOT NULL DEFAULT '[]', at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS pro_licences_user ON pro_licences (user_id);
    CREATE TABLE IF NOT EXISTS pro_sent (user_id TEXT NOT NULL, k TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (user_id, k));`);
  // v2.95 lessons can be written when somebody first reaches them; answers to "explain this" are kept for the next person
  if (!db.all("PRAGMA table_info(pro_courses)").some((c) => c.name === "ondemand")) db.exec("ALTER TABLE pro_courses ADD COLUMN ondemand INTEGER NOT NULL DEFAULT 1");
  db.exec("CREATE TABLE IF NOT EXISTS pro_explained (k TEXT PRIMARY KEY, lesson_id TEXT NOT NULL, data TEXT NOT NULL, hits INTEGER NOT NULL DEFAULT 0, at TEXT NOT NULL); CREATE INDEX IF NOT EXISTS pro_explained_lesson ON pro_explained (lesson_id); CREATE TABLE IF NOT EXISTS pro_started (user_id TEXT NOT NULL, lesson_id TEXT NOT NULL, at TEXT NOT NULL); CREATE INDEX IF NOT EXISTS pro_started_user ON pro_started (user_id, at);");
  made = true; seedSkills();
}

/** Working people and older students. Secondary pupils have the School hub; administrators can always look. */
export function proUser(user) {
  if (!featureOn("proCentre", user)) throw new HttpError(403, "The Professional Center is switched off at the moment.");
  if (user.role !== "admin" && learnerType(readProfile(user)) === "secondary") throw new HttpError(403, "The Professional Center is for working people and older students. Your School hub has your subjects and exam practice.");
  ensure(); return user;
}

/* ---------- cleaning what is saved ---------- */
/** Four options in a fixed but mixed order, so the right one isn't always first. */
export function mix(right, wrong, key) { const all = [right, ...wrong].map((t) => [hash(`${key}|${t}`), t]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map((x) => x[1]); return { options: all, a: all.indexOf(right) }; }
export const sigOf = (q, options = []) => hash(`${String(q).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()}|${options.map((o) => String(o).toLowerCase().trim()).sort().join("|")}`).slice(0, 32);
const check = (x) => { const options = list(x?.options, 5, (o) => str(o, 300)), a = Number(x?.a), q = str(x?.q, 600); return q && options.length >= 2 && new Set(options.map((o) => o.toLowerCase())).size === options.length && Number.isInteger(a) && a >= 0 && a < options.length ? { q, options, a, why: str(x.why, 500) } : null; };
export function cleanLesson(b = {}) {
  return { why: str(b.why, 600), steps: list(b.steps, 9, (s) => { const t = para(s?.t, 1800), h = str(s?.h, 120); return t ? { h, t } : null; }), example: para(b.example?.t, 2400) ? { h: str(b.example.h, 120) || "Worked example", t: para(b.example.t, 2400) } : null,
    terms: list(b.terms, 12, (t) => (str(t?.w, 80) && str(t?.m, 300) ? { w: str(t.w, 80), m: str(t.m, 300) } : null)), remember: list(b.remember, 7, (t) => str(t, 220)), traps: list(b.traps, 6, (t) => str(t, 260)), exam: para(b.exam, 900), check: list(b.check, 6, check) };
}
export const goodLesson = (b) => b.steps.length >= 2 && b.check.length >= 2;
/** Rich enough to teach from: used to decide whether the economical model's lesson is good, or the main model writes it. */
export const richLesson = (b) => b.steps.length >= 4 && b.steps.reduce((n, s) => n + s.t.split(/\s+/).length, 0) >= 260 && b.steps.every((s) => s.t.split(/\s+/).length >= 25) && (b.example?.t || "").split(/\s+/).length >= 60 && b.check.length >= 4 && b.check.every((c) => c.why) && new Set(b.check.map((c) => c.a)).size >= 2 && b.remember.length >= 3 && !!b.why;
export const cleanExam = (e = {}) => ({ minutes: clamp(e.minutes, 10, 480, 60), pass: clamp(e.pass, 1, 100, 50), mcq: clamp(e.mcq, 0, 200, 40), written: clamp(e.written, 0, 12, 0), format: str(e.format, 400), est: !!e.est || !Number(e.minutes) || !Number(e.pass) }); // est: figures the source did not give
export function cleanQuestion(x = {}) {
  const q = para(x.q, 6000); if (q.length < 6) return null;
  if (x.kind === "written") { const scheme = list(x.scheme, 24, (s) => { const p = str(s?.p, 400), m = Math.max(0, Math.min(50, Math.round((Number(s?.m) || 0) * 2) / 2)); return p && m ? { p, m } : null; }); if (!scheme.length) return null; return { kind: "written", q, options: [], a: null, why: para(x.why, 6000), scheme, marks: scheme.reduce((n, s) => n + s.m, 0) }; }
  const c = check({ ...x, q: "x", why: "" }); return c ? { kind: "mcq", q, options: c.options, a: c.a, why: para(x.why, 1500), scheme: [], marks: 1 } : null;
}

/* ---------- courses ---------- */
export const course = (cid) => { const c = db.get("SELECT * FROM pro_courses WHERE id=?", String(cid || "")); if (!c) throw new HttpError(404, "That course isn't here any more."); return c; };
export const papersOf = (cid) => db.all("SELECT * FROM pro_papers WHERE course_id=? ORDER BY pos", cid).map((p) => ({ id: p.id, code: p.code, name: p.name, exam: cleanExam(parse(p.exam, {})) }));
export const topicsOf = (cid) => db.all("SELECT * FROM pro_topics WHERE course_id=? ORDER BY pos", cid).map((t) => ({ id: t.id, paper: t.paper_id, title: t.title, weight: t.weight, outcomes: parse(t.outcomes, []) }));
export const lessonsOf = (cid) => db.all("SELECT id, topic_id AS topic, title, body<>'' AS ready, edited FROM pro_lessons WHERE course_id=? ORDER BY pos", cid).map((l) => ({ ...l, ready: !!l.ready, edited: !!l.edited }));
/** Papers holding their topics holding their lessons. */
export function outline(cid) { const ls = lessonsOf(cid), ts = topicsOf(cid); return papersOf(cid).map((p) => ({ ...p, topics: ts.filter((t) => t.paper === p.id).map((t) => ({ ...t, lessons: ls.filter((l) => l.topic === t.id) })) })); }
export const questionOut = (q, answer = false) => ({ id: q.id, kind: q.kind, q: q.q, options: parse(q.options, []), marks: q.marks, topic: q.topic_id, paper: q.paper_id, origin: q.origin, source: q.source, year: q.year, ...(answer ? { a: q.a, why: q.why, scheme: parse(q.scheme, []), status: q.status, checked: !!q.checked } : {}) });
export function addQuestion(c, topic, x, { origin = "simrah", source = "", year = "", status = "live", checked = false } = {}) {
  const q = cleanQuestion(x); if (!q || !topic) return null; const sig = sigOf(q.q, q.options), qid = id("pq");
  return db.run("INSERT OR IGNORE INTO pro_questions (id,course_id,paper_id,topic_id,kind,q,options,a,why,scheme,marks,origin,source,year,status,checked,sig,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", qid, c.id, topic.paper_id || topic.paper, topic.id, q.kind, q.q, json(q.options), q.a, q.why, json(q.scheme), q.marks, origin, str(source, 160), str(year, 20), status, checked ? 1 : 0, sig, now()).changes ? qid : null;
}

function seedSkills() {
  const at = now(); let pos = 0;
  for (const s of SKILL_COURSES) {
    pos++; const mark = `built-in ${SKILL_VERSION}`, had = db.get("SELECT note FROM pro_courses WHERE id=?", s.id); if (had?.note === mark || had?.note === "removed") continue;
    db.run("INSERT OR REPLACE INTO pro_courses (id,kind,name,body,about,icon,status,basis,note,created_at,updated_at) VALUES (?,'skill',?,'Simrah',?,?,'live','simrah',?,?,?)", s.id, s.name, s.about, s.icon, mark, String(pos).padStart(2, "0"), at);
    const pid = `${s.id}-p`; db.run("INSERT OR REPLACE INTO pro_papers (id,course_id,pos,name,exam) VALUES (?,?,0,?,?)", pid, s.id, s.name, json({ minutes: 15, pass: 60, mcq: 12, written: 0, format: "12 questions in 15 minutes" }));
    s.lessons.forEach((l, i) => {
      const tid = `${s.id}-t${i + 1}`, lid = `${s.id}-l${i + 1}`; db.run("INSERT OR REPLACE INTO pro_topics (id,paper_id,course_id,pos,title,weight,outcomes) VALUES (?,?,?,?,?,25,'[]')", tid, pid, s.id, i, l.title);
      const checks = l.check.map(([q, a, w1, w2, why]) => ({ q, ...mix(a, [w1, w2], q), why }));
      if (!db.get("SELECT 1 AS x FROM pro_lessons WHERE id=? AND edited=1", lid)) db.run("INSERT OR REPLACE INTO pro_lessons (id,topic_id,course_id,pos,title,body,edited,updated_at) VALUES (?,?,?,0,?,?,0,?)", lid, tid, s.id, l.title,
        json(cleanLesson({ why: l.why, steps: l.steps.map(([h, t]) => ({ h, t })), example: { h: l.example[0], t: l.example[1] }, remember: l.remember, traps: l.traps, check: checks })), at);
      for (const q of checks) addQuestion({ id: s.id }, { id: tid, paper_id: pid }, { kind: "mcq", ...q }, { checked: true });
    });
  }
}

/** Everything about one person is removed with their account. */
export function forgetPro(uid) { ensure(); for (const t of ["joined", "done", "answers", "mocks", "wanted", "reports", "people", "licences", "sent", "started"]) db.run(`DELETE FROM pro_${t} WHERE user_id=?`, uid); }
