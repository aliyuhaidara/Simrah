// v1.44 University courses from the web.
//
// A learner (or an administrator) names the university, the course of study, the level and, if they like, the
// semester. Simrah searches the web for that department's course list (course codes, titles, units) and keeps what she
// finds, so the next learner from the same department gets it with no AI call. Building one of those courses first
// finds its outline on the web (the topics the department teaches), then writes a lesson for each topic, the same way
// a school subject is built from the curriculum (src/pipeline.js runSyllabus, track "uni"). The lessons are written
// for the course, not for one learner, so a finished course goes into the catalogue and the next learner adds it free.
//
// Administrators can also build courses straight into the catalogue (Administration → University courses), either
// from the web or from their own uploaded material.
import { randomUUID } from "node:crypto";
import { aiEnabled, webSearchEnabled } from "./config.js";
import { db, json, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { completeJsonFull } from "./engine/ai.js";
import { isCredential, levelFromYear, parseCourseCode } from "./uniCodes.js";

export const UNI_PREFIX = "uni:";
const SEARCH_DAYS = 365; // v2.43 a department's course list rarely changes within a session: reused for a year
const text = (v, max) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : typeof v === "number" ? String(v) : "");
const norm = (v) => text(v, 160).toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").replace(/\b(the|of|federal|university|uni|nigeria)\b/g, " ").replace(/\s+/g, " ").trim();
const levelKey = (v) => (String(levelFromYear(v) || "").match(/\d{3}/)?.[0] || norm(v));
export const searchKey = ({ institution, programme, level, semester }) => [norm(institution), norm(programme), levelKey(level), norm(semester) || "all"].join("|");

export function ensureTables() {
  db.exec(`CREATE TABLE IF NOT EXISTS uni_courses (
    id TEXT PRIMARY KEY, search_key TEXT NOT NULL, institution TEXT NOT NULL, programme TEXT NOT NULL, level TEXT NOT NULL, semester TEXT,
    code TEXT, title TEXT NOT NULL, units TEXT, about TEXT, outline TEXT, outline_note TEXT, sources TEXT, catalogue_id TEXT, source TEXT NOT NULL DEFAULT 'web',
    created_by TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS uni_courses_key ON uni_courses(search_key);
  CREATE TABLE IF NOT EXISTS uni_searches (key TEXT PRIMARY KEY, institution TEXT, programme TEXT, level TEXT, semester TEXT, note TEXT, sources TEXT, web INTEGER NOT NULL DEFAULT 1, hits INTEGER NOT NULL DEFAULT 0, created_by TEXT, created_at TEXT NOT NULL);`);
}
let ready = false;
const tables = () => { if (!ready) { ensureTables(); ready = true; } };
// Other modules can inspect or add catalogue-backed university courses before a university route has run.
export const initializeUniversity = () => tables();

const SYSTEM = "You find the official course lists of Nigerian universities, polytechnics and colleges. You search the web for the department's own handbook, the university's academic Library or curriculum page, the NUC CCMAS / BMAS benchmark for the programme, and reliable student sites. You report only what you find or what the benchmark requires; you never invent course codes. Reply with JSON only.";

/** The course list for one department and level: from what was found before, or from a web search now. */
export async function findCourses(input, user) {
  tables();
  const q = { institution: text(input.institution, 120), programme: text(input.programme, 140), level: levelFromYear(text(input.level, 40)), semester: text(input.semester, 30) };
  if (!q.institution || !q.programme || !q.level) throw new HttpError(400, "Choose the university, the course of study and the level.");
  const key = searchKey(q);
  const seen = db.get("SELECT * FROM uni_searches WHERE key=?", key);
  if (seen && !input.fresh && Date.now() - Date.parse(seen.created_at) < SEARCH_DAYS * 86_400_000) {
    db.run("UPDATE uni_searches SET hits=hits+1 WHERE key=?", key);
    return listFor(key, seen);
  }
  if (!aiEnabled()) throw new HttpError(400, "Finding courses needs the AI, which isn't switched on yet.");
  const web = webSearchEnabled();
  const ask = `University or institution: ${q.institution}\nCourse of study (programme / department): ${q.programme}\nLevel: ${q.level}${q.semester ? `\nSemester: ${q.semester}` : " (both semesters)"}\n\n${web ? "Search the web for the courses a student of this programme takes at this level in this institution." : "From what you know, list the courses a student of this programme usually takes at this level in this institution (you cannot search the web now)."} Include compulsory, required and core elective courses, with their codes as the institution writes them (e.g. ECO 201), titles, credit units and semester. Where the institution's own list isn't published, use the NUC CCMAS (or BMAS) minimum for the programme and level and say so in "note".\n\nReturn ONLY JSON: {"found": true|false, "note": "one or two sentences: where the list comes from and anything to check with the department", "courses": [{"code": "ECO 201", "title": "Introductory Microeconomics", "units": "3", "semester": "First", "about": "one sentence on what it covers"}]}\nAt most 20 courses. Keep "about" under 20 words.`;
  let r;
  try {
    r = await completeJsonFull({ system: SYSTEM, messages: [{ role: "user", content: ask }], web, maxTokens: 3000, purpose: "uni-courses", userId: user?.id, timeoutMs: 150_000, maxSources: 10 });
  } catch (e) { throw new HttpError(502, `Simrah couldn't search for the courses just now (${e.message}). Please try again in a minute.`); }
  const list = (Array.isArray(r.data?.courses) ? r.data.courses : []).map((c) => ({ code: text(c.code, 20).toUpperCase(), title: text(c.title, 140), units: text(c.units, 6), semester: text(c.semester, 20), about: text(c.about, 300) }))
    .filter((c) => c.title.length > 2).slice(0, 24);
  const at = now();
  db.tx(() => {
    db.run("INSERT OR REPLACE INTO uni_searches (key, institution, programme, level, semester, note, sources, web, hits, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,0,?,?)",
      key, q.institution, q.programme, q.level, q.semester || null, text(r.data?.note, 400) || null, json(r.sources || []), web ? 1 : 0, user?.id || null, at);
    for (const c of list) {
      const same = db.get("SELECT id FROM uni_courses WHERE search_key=? AND ((code<>'' AND code=?) OR lower(title)=lower(?))", key, c.code, c.title);
      if (same) db.run("UPDATE uni_courses SET units=?, semester=COALESCE(?, semester), about=?, updated_at=? WHERE id=?", c.units || null, c.semester || null, c.about || null, at, same.id);
      else db.run("INSERT INTO uni_courses (id, search_key, institution, programme, level, semester, code, title, units, about, source, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,'web',?,?,?)",
        "uc_" + randomUUID(), key, q.institution, q.programme, q.level, c.semester || q.semester || null, c.code, c.title, c.units || null, c.about || null, user?.id || null, at, at);
    }
  });
  return listFor(key, db.get("SELECT * FROM uni_searches WHERE key=?", key));
}

/*
 * A web search can take two minutes or more (Meta's Muse Spark thinks, then searches), longer than a hosting proxy
 * waits for an answer. So a new search runs in the background and the phone asks every few seconds how it's going.
 */
const running = new Map(); // search key → { error, at }
export function startFind(input, user) {
  tables();
  const key = searchKey(input);
  const seen = db.get("SELECT * FROM uni_searches WHERE key=?", key);
  if (seen && !input.fresh && Date.now() - Date.parse(seen.created_at) < SEARCH_DAYS * 86_400_000) {
    db.run("UPDATE uni_searches SET hits=hits+1 WHERE key=?", key);
    return { key, ...listFor(key, seen) };
  }
  const job = running.get(key);
  if (!job || job.error || Date.now() - job.at > 6 * 60_000) {
    const j = { error: "", at: Date.now() };
    running.set(key, j);
    findCourses({ ...input, fresh: true }, user).then(() => running.delete(key), (e) => { j.error = e.message || "The search failed."; });
  }
  return { key, pending: true };
}
export function findStatus(key) {
  tables();
  const job = running.get(key);
  if (job?.error) { running.delete(key); return { key, error: job.error }; }
  if (job) return { key, pending: true };
  const seen = db.get("SELECT * FROM uni_searches WHERE key=?", key);
  return seen ? { key, ...listFor(key, seen) } : { key, error: "That search is no longer running. Search again." };
}

/** The courses kept for one search, each with whether it's already in the catalogue or being built. */
function listFor(key, search) {
  const rows = db.all("SELECT * FROM uni_courses WHERE search_key=? ORDER BY semester, code, title", key);
  return {
    key, institution: search.institution, programme: search.programme, level: search.level, semester: search.semester || "",
    note: search.note || "", web: !!search.web, sources: parse(search.sources, []), foundAt: search.created_at,
    courses: rows.map(publicCourse),
  };
}
export function publicCourse(c) {
  const cat = c.catalogue_id ? db.get("SELECT id, status, lessons FROM catalogue WHERE id=?", c.catalogue_id) : null;
  const building = db.get("SELECT id FROM packs WHERE syllabus LIKE ? AND status='processing' LIMIT 1", `%"subject":"${UNI_PREFIX}${c.id}"%`);
  return { id: c.id, code: c.code || "", title: c.title, units: c.units || "", semester: c.semester || "", about: c.about || "", institution: c.institution, programme: c.programme, level: c.level,
    topics: parse(c.outline, []).length, outlineNote: c.outline_note || "", catalogue: cat?.status === "listed" ? { id: cat.id, lessons: cat.lessons } : null, building: !!building, source: c.source };
}
export const courseById = (id) => { tables(); return db.get("SELECT * FROM uni_courses WHERE id=?", String(id || "")); };
export const courseName = (c) => [c.code, c.title].filter(Boolean).join(" ");

/** Adds one course by hand (an administrator with their own material, or a course the search missed). */
export function addCourse(input, user) {
  tables();
  const q = { institution: text(input.institution, 120), programme: text(input.programme, 140), level: levelFromYear(text(input.level, 40)), semester: text(input.semester, 30) };
  const title = text(input.title, 140);
  if (!q.institution || !q.programme || !q.level || !title) throw new HttpError(400, "Give the university, course of study, level and the course title.");
  const key = searchKey(q);
  const id = "uc_" + randomUUID();
  db.run("INSERT INTO uni_courses (id, search_key, institution, programme, level, semester, code, title, units, about, source, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    id, key, q.institution, q.programme, q.level, q.semester || null, text(input.code, 20).toUpperCase(), title, text(input.units, 6) || null, text(input.about, 300) || null, ["upload", "code"].includes(input.source) ? input.source : "manual", user?.id || null, now(), now());
  if (!db.get("SELECT 1 FROM uni_searches WHERE key=?", key))
    db.run("INSERT INTO uni_searches (key, institution, programme, level, semester, note, sources, web, hits, created_by, created_at) VALUES (?,?,?,?,?,?,?,0,0,?,?)", key, q.institution, q.programme, q.level, q.semester || null, input.source === "code" ? "Added from a course code." : "Added by the administrator.", "[]", user?.id || null, now());
  return courseById(id);
}

/** The course's outline (the topics the department teaches), found on the web once and kept. */
export async function ensureOutline(courseId, userId, { expand = false } = {}) {
  const c = courseById(courseId);
  if (!c) throw new Error("That course is no longer listed.");
  const have = parse(c.outline, []);
  if (have.length && !expand) return have;
  // v2.43 the same course at another institution (same title, or the same code and a similar title) already has an
  // outline: share it, free. Topics of "Introductory Microeconomics" do not change between universities.
  if (!expand) {
    const twin = outlineTwin(c);
    if (twin) {
      db.run("UPDATE uni_courses SET outline=?, outline_note=?, sources=?, updated_at=? WHERE id=?", twin.outline, `Shared from the same course at ${twin.institution}. ${twin.outline_note || ""}`.trim().slice(0, 500), twin.sources || "[]", now(), c.id);
      return parse(twin.outline, []);
    }
  }
  const web = webSearchEnabled();
  const professional = isCredential(c.level);
  const ask = professional
    ? `Professional credential: ${courseName(c)}\nAwarding body: ${c.institution}\nCredential details: ${c.about || "No candidate handbook details are on file."}\n\n${web ? "Search the awarding body's official site first for its current candidate handbook, exam syllabus, levels, papers, learning outcomes and official study guide. Use other reliable sources only to fill gaps." : "Use established subject knowledge, but do not claim you checked a current official syllabus."} Build a comprehensive exam-preparation course in teaching order. Preserve every official stage, level, part and paper/subject as a separate group. For each paper, create 3 to 6 focused lessons that cover its examinable knowledge and practical skills; increase that count when the official syllabus is broad. Aim for 20 to 60 lesson topics in total (each one a focused lesson; merge tiny points), and include every required paper and stage. Each item becomes a full Simrah lesson, so do not compress the whole credential into a short summary or list only broad headings. Prefix every lesson title with its exact stage/level and paper when known (for example, "Foundation · Paper 1 · ..."). Use concise descriptions of the lesson content. If the official scheme does not use stages or papers, use its official modules and learning outcomes instead. Name the sources, or clearly mark a provisional outline when the current official syllabus is unavailable. Never invent levels, papers, eligibility rules, fees, dates, or formal syllabus requirements. ${expand ? `This course already has ${have.length} short-outline topics. Replace that summary with full coverage; retain any valid official detail but expand it across all papers and stages.` : ""}\n\nReturn ONLY JSON: {"note": "official source or a clear provisional-outline notice", "topics": [{"t": "stage · paper · focused lesson title", "d": "what this lesson covers in one concise sentence"}]}`
    : `Course: ${courseName(c)}${c.units ? ` (${c.units} units)` : ""}\nInstitution: ${c.institution}\nProgramme: ${c.programme}, ${c.level}${c.semester ? `, ${c.semester} semester` : ""}\n${c.about ? `About: ${c.about}\n` : ""}\n${web ? "Search the web for this course's outline or course description in the institution's handbook, the NUC CCMAS / BMAS benchmark, or lecture notes for it." : "From what you know of this course in Nigerian universities,"} list the topics it covers in teaching order, as a lecturer would teach them across the semester: 8 to 14 topics, each with a one-sentence description of what it includes.\n\nReturn ONLY JSON: {"note": "where the outline comes from", "topics": [{"t": "topic title", "d": "what the topic covers, one or two sentences"}]}`;
  const r = await completeJsonFull({ system: professional ? "You research professional certification syllabi for Simrah. Prefer current official awarding-body material, distinguish verified syllabus details from a provisional study outline, and never invent exam rules. Reply with JSON only." : SYSTEM,
    messages: [{ role: "user", content: ask }], web, maxTokens: professional ? 9000 : 2500, purpose: professional ? "certification-outline" : "uni-outline", userId, timeoutMs: 180_000, maxSources: 12 });
  const seen = new Set();
  const topics = (Array.isArray(r.data?.topics) ? r.data.topics : []).map((t) => ({ t: text(t.t || t.title, 140), d: text(t.d || t.description, 400) }))
    .filter((t) => { const key = t.t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); if (!key || seen.has(key)) return false; seen.add(key); return true; })
    .slice(0, professional ? 80 : 16);
  if (topics.length < 3) throw new Error("No outline could be found for this course. Upload its material instead.");
  if (professional && expand && have.length && topics.length <= have.length + 4)
    throw new Error("The awarding body's outline did not return enough additional lessons to replace the short summary. Try again or add the current candidate handbook.");
  db.run("UPDATE uni_courses SET outline=?, outline_note=?, sources=?, updated_at=? WHERE id=?", json(topics), text(r.data?.note, 500), json(r.sources || []), now(), c.id);
  return topics;
}

/** The syllabus a uni course is built from (school.js syllabusFor, track "uni"). */
export function uniSyllabus(subjectId) {
  const c = courseById(String(subjectId).slice(UNI_PREFIX.length));
  if (!c) throw new Error("That university course is no longer listed.");
  const topics = parse(c.outline, []);
  return {
    subject: { id: UNI_PREFIX + c.id, name: courseName(c), uni: true, credential: isCredential(c.level), institution: c.institution, programme: c.programme, level: c.level, about: c.about || "", outlineNote: c.outline_note || "" },
    title: `${courseName(c)} · ${c.level}`.slice(0, 100), exams: "", topics,
  };
}
export const uniMaterial = (s, t) => [
  `# ${t.t}`, t.d || "",
  s.credential
    ? `This topic prepares a working learner for the professional credential "${s.name}" awarded by ${s.institution}. Explain the subject in plain, accurate language, teach the skills and knowledge described in the course outline, and use practical Nigerian workplace examples where they fit. Do not invent current exam rules, fees, eligibility or official syllabus details. Distinguish general study guidance from requirements that the learner must confirm in the current awarding body's handbook. Write practice questions in the style of a professional certification exam.`
    : `This is a topic in "${s.name}", a course taken by ${s.level} ${s.programme} students at ${s.institution}. Teach the whole topic accurately from sound subject knowledge at university level, the way a good lecturer would, with Nigerian examples where they help. Write questions in the style of that university's semester examinations.`,
].filter(Boolean).join("\n\n");
export const uniBrief = (s) => s.credential
  ? `Learner: a Nigerian working professional preparing for ${s.name}, awarded by ${s.institution}. Teach in clear, simple English at a professional standard. Base the study path on the saved outline, flag current exam details for confirmation with the awarding body, and keep lessons practical and exam-focused.`
  : `Reader: a ${s.level} ${s.programme} student at ${s.institution}, studying ${s.name} for the semester exam. Pitch it at their level and keep it exam-focused.`;

/** Links a finished course to the uni course it came from, and lists it in the catalogue for the next learner. */
export function catalogueDetails(c, lessons) {
  const credential = isCredential(c.level);
  return { title: `${courseName(c)} · ${credential ? "Exam prep" : c.level}`.slice(0, 100),
    blurb: (credential ? `${lessons} exam-preparation lessons for ${courseName(c)}, awarded by ${c.institution}. Check the current candidate handbook for formal requirements.${c.about ? ` ${c.about}` : ""}`
      : `${lessons} lessons for ${c.level} ${c.programme} at ${c.institution}${c.semester ? `, ${c.semester} semester` : ""}.${c.about ? ` ${c.about}` : ""}`).slice(0, 400),
    institution: c.institution.slice(0, 80), level: `${credential ? "Professional certification exam prep" : c.level}${c.semester ? ` · ${c.semester}` : ""}`.slice(0, 60), audience: "student" };
}
export const setCatalogue = (courseId, catalogueId) => db.run("UPDATE uni_courses SET catalogue_id=?, updated_at=? WHERE id=?", catalogueId, now(), courseId);

// v2.44 the part number stays ("Calculus I" and "Calculus II" are different courses): roman numerals become digits.
const ROMAN = { i: "1", ii: "2", iii: "3", iv: "4" };
const titleKey = (t) => norm(t).replace(/\b(introduction to|introduction|introductory|principles|elements|fundamentals|basic|general)\b/g, " ").replace(/\b(i|ii|iii|iv)\b/g, (m) => ROMAN[m]).replace(/\s+/g, " ").trim();
/** Another institution's copy of this course that already has an outline, or null. */
/** v2.44 Every course id that teaches the same course as this one (same title at the same level), itself first. */
export function twinIds(id) {
  tables();
  const c = db.get("SELECT id, title, level FROM uni_courses WHERE id=?", String(id || ""));
  if (!c) return [String(id || "")];
  const want = titleKey(c.title);
  return [c.id, ...db.all("SELECT id, title FROM uni_courses WHERE id<>? AND level=? LIMIT 600", c.id, c.level).filter((r) => want && titleKey(r.title) === want).map((r) => r.id)].slice(0, 40);
}

export function outlineTwin(c) {
  tables();
  const want = titleKey(c.title);
  if (!want) return null;
  const rows = db.all("SELECT * FROM uni_courses WHERE id<>? AND outline IS NOT NULL AND outline<>'[]' AND level=? ORDER BY updated_at DESC LIMIT 400", c.id, c.level);
  return rows.find((r) => titleKey(r.title) === want) || (c.code ? rows.find((r) => r.code === c.code && titleKey(r.title).split(" ").filter((w) => want.includes(w)).length >= 1) : null) || null;
}

/**
 * v2.43 One course straight from its code (and title if the learner knows it), with no web search: the year and
 * semester are read from the number, the course of study from the prefix, and the title from any institution that
 * already has that code. Returns { course } or { needTitle, guess } when the title must be typed.
 */
export function courseFromCode(input, user) {
  tables();
  const p = parseCourseCode(input.code);
  if (!p) throw new HttpError(400, "Type the course code the way it's written on your course form, for example CSC 201 or ECO 102.");
  const institution = text(input.institution, 120) || "Nigerian universities (general)";
  const title = text(input.title, 140) || p.title;
  const known = db.get("SELECT * FROM uni_courses WHERE code=? AND lower(institution)=lower(?) ORDER BY updated_at DESC LIMIT 1", p.code, institution)
    || (!title ? db.get("SELECT * FROM uni_courses WHERE code=? ORDER BY (outline IS NOT NULL) DESC, updated_at DESC LIMIT 1", p.code) : null);
  const finalTitle = title || known?.title || "";
  const guess = { code: p.code, level: text(input.level, 40) ? levelFromYear(input.level) : p.level, semester: text(input.semester, 20) || p.semester, programme: text(input.programme, 140) || known?.programme || p.programme };
  if (!finalTitle) return { needTitle: true, guess };
  if (known && known.institution.toLowerCase() === institution.toLowerCase() && (!title || titleKey(known.title) === titleKey(title))) return { course: publicCourse(known), guess };
  const c = addCourse({ institution, programme: guess.programme || p.prefix, level: guess.level, semester: guess.semester, code: p.code, title: finalTitle, about: known?.about || "", source: "code" }, user);
  return { course: publicCourse(c), guess };
}
