import { learnerType } from "./engine/profile.js";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { resolve } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { aiEnabled, config } from "./config.js";
import { db, json, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { getCatalogueMode } from "./settings.js";
import { SUBJECTS } from "./data/curriculum.js";
import { IJMB_ONLY } from "./data/ijmb.js";
import { suggestCourseFolders } from "./libraryFolders.js";

/*
 * The course catalogue.
 *
 * A finished course costs AI calls and minutes of waiting to build. The catalogue lets that work be done once:
 * a built course is saved as a snapshot (lessons, questions, flashcards, past questions — never anybody's progress),
 * and any learner can add their own copy of it in a second, with no upload and no AI calls.
 *
 * - A snapshot is a gzipped JSON file in DATA_DIR/catalogue, so the listing stays the same even if the course it
 *   was made from is later changed or deleted.
 * - Adding a course makes an ordinary course in the learner's library. From then on it is theirs: progress,
 *   flashcard schedule, tutor, offline copy and exam date all work exactly as for a course they uploaded.
 * - Nothing gets into the catalogue by itself: the owner offers it, or an administrator adds it, and the owner can
 *   mark a course private so it can never be offered.
 */

export const CATEGORIES = [
  ["accounting", "Accounting & Finance", /account|audit|tax|financ|bookkeep|ifrs|costing|banking|treasury|invest/i],
  ["business", "Business & Management", /business|manage|market|entrepren|human resource|\bhr\b|procure|supply chain|project|strateg|leadership|organi[sz]ation/i],
  ["economics", "Economics", /econom|macro|micro|national income/i],
  ["law", "Law", /\blaw\b|legal|contract|tort|constitution|jurisprud|company law/i],
  ["computing", "Computing & IT", /comput|programm|software|network|cyber|data ?base|\bit\b|information tech|python|java|algorithm|data science|cloud|security\+/i],
  ["maths", "Mathematics & Statistics", /math|statistic|calculus|algebra|probabilit|quantitative/i],
  ["science", "Science", /physic|chemist|biolog|biochem|microbio|geolog|environment/i],
  ["engineering", "Engineering", /engineer|mechanic|electric|electronic|thermodynam|civil|structur/i],
  ["health", "Health & Medicine", /health|nurs|medic|anatom|physiolog|pharmac|public health|clinical|epidemi/i],
  ["education", "Education", /educat|teaching|pedagog|curricul|classroom/i],
  ["social", "Social Sciences", /sociolog|psycholog|politic|international relations|criminolog|geograph|peace|conflict|mass comm|communication/i],
  ["humanities", "Arts & Humanities", /histor|philosoph|literatur|religio|\bart\b|music|theatre/i],
  ["languages", "Languages", /english|french|arabic|hausa|yoruba|igbo|language|grammar|linguist/i],
  ["other", "Other", null],
];
const CATEGORY_IDS = CATEGORIES.map((c) => c[0]);
export const categoryName = (id) => (CATEGORIES.find((c) => c[0] === id) || CATEGORIES.at(-1))[1];
export const guessCategory = (text) => (CATEGORIES.find(([, , re]) => re && re.test(text)) || CATEGORIES.at(-1))[0];
export const AUDIENCES = ["all", "student", "professional"];

/*
 * Sections. The catalogue is shown in three parts so a learner only sees what fits them:
 *   school       – subjects built from the Nigerian secondary curriculum (one entry per subject and class or exam)
 *   higher       – university, polytechnic and college courses
 *   professional – certification and career courses
 */
export const SECTIONS = [["school", "Secondary school"], ["higher", "University & college"], ["professional", "Professional"], ["islamic", "Islamic books"]];
/** Islamic books are grouped by these topics (stored in the entry's level). Only administrators add them. */
export const ISLAMIC_TOPICS = ["Aqeedah", "Qur'an and Tafsir", "Hadith", "Fiqh", "Seerah", "Companions and history", "Adab and character", "Duas and remembrance", "Islam basics", "Arabic"];
export const SCHOOL_GROUPS = [["core", "Core subjects"], ["science", "Sciences"], ["commercial", "Commercial"], ["art", "Arts"], ["language", "Languages"], ["religion", "Religious studies"], ["technical", "Technical"], ["trade", "Trade subjects"]];
export const TRACK_LABELS = { bece: "BECE prep", waec: "WAEC prep", neco: "NECO prep", jamb: "JAMB UTME prep", ijmb: "IJMB A-Level" };
const TRACK_ORDER = ["JSS 1", "JSS 2", "JSS 3", "SS 1", "SS 2", "SS 3", "bece", "waec", "neco", "jamb", "ijmb"];
export const sectionOf = (e) => (e.kind === "islamic" ? "islamic" : e.school_key ? "school" : e.audience === "professional" ? "professional" : "higher");
/** What a school entry is: the subject, its group, and the class or exam it covers. */
export function schoolInfo(key) {
  if (!key) return null;
  const [subjectId, track, cls] = key.split("|");
  const s = SUBJECTS.find((x) => x.id === subjectId) || IJMB_ONLY.find((x) => x.id === subjectId);
  const group = s?.group || "core";
  const label = track === "class" ? cls : TRACK_LABELS[track] || track;
  return {
    subject: subjectId, subjectName: s?.name || subjectId, emoji: s?.emoji || "", stage: s?.stage || "", group, groupName: (SCHOOL_GROUPS.find((g) => g[0] === group) || [, "Other subjects"])[1],
    track, cls: cls || null, label, order: TRACK_ORDER.indexOf(track === "class" ? cls : track),
  };
}
const WRITTEN = ["short", "scenario", "essay"];

const dir = () => resolve(config.dataDir, "catalogue");
const str = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const clipText = (s, n) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s);

/* ---------- what can be shared ---------- */

/** Why this course cannot go into the catalogue right now (null when it can). */
export function shareBlocker(pack) {
  if (pack.catalogue_id) return "This course came from the Library, so it is already there for everyone.";
  if (pack.status !== "ready") return "This course is still being prepared.";
  const lessons = db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0", pack.id).n;
  if (!lessons) return "This course has no lessons yet.";
  if (aiEnabled()) {
    const waiting = db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0 AND engine<>'ai'", pack.id).n;
    if (waiting) return `${waiting} lesson${waiting === 1 ? " is" : "s are"} still waiting to be written by the AI tutor. Share the course once every lesson is written in full.`;
  }
  if (db.get("SELECT 1 FROM jobs WHERE pack_id=? AND status IN ('queued','running','paused')", pack.id)) return "This course is being updated. Try again in a few minutes.";
  return null;
}

/** Sensible details to start from, so sharing is one tap for a well-named course. */
export function suggestDetails(pack, owner) {
  const titles = db.all("SELECT title FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord", pack.id).map((t) => t.title.replace(/\s*\(\+\d+ more\)$/, ""));
  const prof = parse(owner?.profile, {}) || {};
  const distinct = [...new Set(titles)];
  const first = distinct.slice(0, 4).map((t) => clipText(t, 60));
  const blurb = titles.length ? `${titles.length} lesson${titles.length === 1 ? "" : "s"} covering ${first.join("; ")}${distinct.length > first.length ? ", and more" : ""}.` : "";
  return {
    title: pack.title,
    blurb: clipText(blurb, 300),
    // The course name says most; lesson titles are only consulted when the name gives nothing away.
    category: guessCategory(pack.title) !== "other" ? guessCategory(pack.title) : guessCategory(titles.slice(0, 12).join(" ")),
    institution: str(learnerType(prof) === "professional" ? prof.awardingBody || prof.certification : prof.institution, 80),
    level: str(learnerType(prof) === "professional" ? prof.stage : learnerType(prof) === "secondary" ? prof.schoolClass : prof.level, 60),
    audience: learnerType(prof) === "professional" ? "professional" : learnerType(prof) && learnerType(prof) !== "both" ? "student" : "all",
  };
}

function cleanDetails(input, fallback) {
  const d = {
    title: str(input.title, 100) || fallback.title,
    blurb: str(input.blurb, 400) || fallback.blurb || "",
    category: CATEGORY_IDS.includes(input.category) ? input.category : fallback.category || "other",
    institution: input.institution === undefined ? fallback.institution || "" : str(input.institution, 80),
    level: input.level === undefined ? fallback.level || "" : str(input.level, 60),
    audience: AUDIENCES.includes(input.audience) ? input.audience : fallback.audience || "all",
  };
  if (!d.title) throw new HttpError(400, "Give the course a name.");
  return d;
}

/* ---------- snapshots ---------- */

/** Everything that makes up a course, and nothing about the person studying it. */
function snapshot(pack) {
  const topics = db.all("SELECT * FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord", pack.id);
  const keep = new Set(topics.map((t) => t.id));
  const questions = db.all("SELECT * FROM questions WHERE pack_id=? ORDER BY created_at, id", pack.id).filter((q) => keep.has(q.topic_id));
  const cards = db.all("SELECT topic_id, kind, front, back FROM cards WHERE pack_id=? AND user_id=? ORDER BY created_at, id", pack.id, pack.user_id).filter((c) => keep.has(c.topic_id));
  const sets = db.all("SELECT id, kind, title, hint, note, sources, count, shared_from FROM past_sets WHERE pack_id=? AND status='ready' ORDER BY created_at", pack.id);
  return {
    v: 1,
    title: pack.title,
    topics: topics.map((t) => ({
      key: t.id, title: t.title, source_text: t.source_text, word_count: t.word_count, summary: t.summary, explanation: t.explanation,
      key_points: t.key_points, terms: t.terms, analogy: t.analogy, example: t.example, bites: t.bites, deep: t.deep, engine: t.engine,
    })),
    questions: questions.map((q) => ({
      key: q.id, topic: q.topic_id, type: q.type, prompt: q.prompt, options: q.options, answer: q.answer, explanation: q.explanation,
      source_quote: q.source_quote, difficulty: q.difficulty, engine: q.engine, origin: q.origin || "lesson", meta: q.meta,
    })),
    cards: cards.map((c) => ({ topic: c.topic_id, kind: c.kind, front: c.front, back: c.back })),
    pastSets: sets.map((s) => ({ key: s.id, kind: s.kind, title: s.title, hint: s.hint, note: s.note, sources: s.sources, count: s.count, sharedFrom: s.shared_from || null })),
  };
}

/** The numbers and outline shown on a catalogue card, worked out from a snapshot. */
function describe(snap) {
  const words = snap.topics.reduce((n, t) => n + (t.word_count || 0), 0);
  return {
    lessons: snap.topics.length,
    questions: snap.questions.length,
    written: snap.questions.filter((q) => WRITTEN.includes(q.type)).length,
    past: snap.questions.filter((q) => q.origin === "past" || q.origin === "web").length,
    cards: snap.cards.length,
    minutes: snap.topics.reduce((n, t) => n + Math.max(2, Math.round((t.word_count || 0) / 120)), 0),
    words,
    outline: snap.topics.map((t) => ({ title: t.title, summary: clipText(t.summary || "", 260), minutes: Math.max(2, Math.round((t.word_count || 0) / 120)) })),
  };
}

function writeSnapshot(id, snap) {
  mkdirSync(dir(), { recursive: true, mode: 0o700 });
  const path = resolve(dir(), `${id}.json.gz`);
  const buf = gzipSync(Buffer.from(JSON.stringify(snap)), { level: 9 });
  writeFileSync(path, buf, { mode: 0o600 });
  return { path, bytes: buf.length };
}

function readSnapshot(entry) {
  try {
    return JSON.parse(gunzipSync(readFileSync(entry.stored_path)).toString("utf8"));
  } catch {
    throw new HttpError(410, "This course's files are missing from the Library. Please tell the administrator.");
  }
}

const snapshotTopic = (source) => ({
  key: source.id, title: source.title, source_text: source.source_text, word_count: source.word_count,
  summary: source.summary, explanation: source.explanation, key_points: source.key_points, terms: source.terms,
  analogy: source.analogy, example: source.example, bites: source.bites, deep: source.deep, engine: source.engine,
});

/** Saves (or refreshes) the snapshot of a course for a catalogue entry and updates the entry's numbers. */
function saveSnapshot(entryId, pack) {
  const snap = snapshot(pack);
  if (!snap.topics.length) throw new HttpError(409, "This course has no lessons to share.");
  const d = describe(snap);
  const file = writeSnapshot(entryId, snap);
  const shas = db.all("SELECT sha FROM sources WHERE pack_id=? AND sha IS NOT NULL AND status<>'failed'", pack.id).map((s) => s.sha);
  db.run(
    "UPDATE catalogue SET lessons=?, questions=?, written=?, past=?, cards=?, minutes=?, outline=?, shas=?, stored_path=?, bytes=?, version=version+1, updated_at=? WHERE id=?",
    d.lessons, d.questions, d.written, d.past, d.cards, d.minutes, json(d.outline), json(shas), file.path, file.bytes, now(), entryId,
  );
}

/* ---------- putting a course in ---------- */

const entryForPack = (packId) => db.get("SELECT * FROM catalogue WHERE pack_id=? ORDER BY created_at DESC LIMIT 1", packId);

/**
 * Offers a course to the catalogue (or lists it at once: an administrator's own course, an administrator adding a
 * learner's course, or when the catalogue is set to "open"). Offering again updates the same entry.
 */
export function shareCourse({ pack, actor, details = {}, credit = false }) {
  const mode = getCatalogueMode();
  const admin = actor.role === "admin";
  if (mode === "off") throw new HttpError(403, "The Library is switched off.");
  if (!admin && mode === "admin") throw new HttpError(403, "Only the administrator adds courses to the Library.");
  if (pack.private && pack.user_id !== actor.id) throw new HttpError(403, "The learner has marked this course as private.");
  const blocker = shareBlocker(pack);
  if (blocker) throw new HttpError(409, blocker);
  const owner = db.get("SELECT id, name, profile FROM users WHERE id=?", pack.user_id);
  const d = cleanDetails(details, suggestDetails(pack, owner));
  const status = admin || mode === "open" ? "listed" : "pending";
  const existing = entryForPack(pack.id);
  const id = existing?.id || "cat_" + randomUUID();
  const live = !!existing && ["listed", "hidden"].includes(existing.status);
  const keepStatus = live ? existing.status : status;
  // While offers are reviewed, the owner of a course that is already live can correct its details, but the lessons
  // others receive only change when an administrator refreshes them — so what was approved is what stays listed.
  const resnap = !live || admin || mode === "open";
  const name = owner && credit ? String(owner.name).split(" ")[0].slice(0, 40) : null;
  const addedBy = pack.user_id === actor.id ? null : actor.id;
  db.tx(() => {
    if (existing) {
      db.run("UPDATE catalogue SET title=?, blurb=?, category=?, institution=?, level=?, audience=?, credit=?, status=?, note=NULL, updated_at=?, listed_at=COALESCE(listed_at, ?) WHERE id=?",
        d.title, d.blurb, d.category, d.institution || null, d.level || null, d.audience, name, keepStatus, now(), keepStatus === "listed" ? now() : null, id);
    } else {
      db.run("INSERT INTO catalogue (id, pack_id, owner_id, added_by, title, blurb, category, institution, level, audience, credit, status, version, created_at, updated_at, listed_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,?)",
        id, pack.id, pack.user_id, addedBy, d.title, d.blurb, d.category, d.institution || null, d.level || null, d.audience, name, keepStatus, now(), now(), keepStatus === "listed" ? now() : null);
    }
    if (resnap) saveSnapshot(id, pack);
    if (pack.user_id === actor.id) db.run("UPDATE packs SET private=0 WHERE id=?", pack.id);
  });
  return db.get("SELECT * FROM catalogue WHERE id=?", id);
}

/**
 * Lists a finished school subject in the catalogue, without anyone having to offer it: the lessons are written for the
 * class from the syllabus (nothing personal in them), so they can serve every learner. Returns null while any lesson is
 * still a stand-in waiting for the AI tutor; the subject is listed when the last one is written.
 */
export function listSchoolEntry(pack, key, details) {
  const lessons = db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0", pack.id).n;
  if (!lessons || pack.private) return null;
  // Lessons still waiting for the AI hold it back; a stand-in the AI gave up on (after a few tries) does not.
  if (aiEnabled() && db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0 AND engine<>'ai' AND ai_pending=1", pack.id).n) return null;
  const id = "cat_" + randomUUID();
  db.tx(() => {
    db.run("INSERT INTO catalogue (id, pack_id, owner_id, added_by, title, blurb, category, institution, level, audience, credit, status, version, school_key, kind, created_at, updated_at, listed_at) VALUES (?,?,?,NULL,?,?,?,?,?,?,?,'listed',0,?,?,?,?,?)",
      id, pack.id, "system", details.title, details.blurb, details.category, details.institution, details.level, details.audience || "student", details.credit || null, key, details.kind || null, now(), now(), now());
    saveSnapshot(id, pack);
  });
  return db.get("SELECT * FROM catalogue WHERE id=?", id);
}

/** Takes a fresh snapshot of the course an entry was made from (after past questions were added, say). */
export function refreshEntry(entry) {
  const pack = entry.pack_id && db.get("SELECT * FROM packs WHERE id=?", entry.pack_id);
  if (!pack) throw new HttpError(409, "The course this was made from has been deleted, so it can't be refreshed. The Library copy is unchanged.");
  const blocker = shareBlocker(pack);
  // A syllabus runner calls finishPack while its job row still says "running". At that point the pack has already
  // returned to ready and all pending AI lessons have been checked, so its new shared snapshot is safe to refresh.
  const syllabusFinishing = pack.status === "ready"
    && !!db.get("SELECT 1 FROM jobs WHERE pack_id=? AND kind='syllabus' AND status='running'", pack.id)
    && !(aiEnabled() && db.get("SELECT 1 FROM topics WHERE pack_id=? AND skipped=0 AND engine<>'ai' AND ai_pending=1", pack.id));
  if (blocker && !syllabusFinishing) throw new HttpError(409, blocker);
  db.tx(() => saveSnapshot(entry.id, pack));
  return db.get("SELECT * FROM catalogue WHERE id=?", entry.id);
}

/** Updates one already-listed lesson without requiring unrelated unfinished lessons to be complete. */
export function refreshLessonEntry(entry, pack, topicId) {
  if (!entry?.stored_path || !pack) throw new HttpError(409, "This course has no saved Library copy to update.");
  const source = db.get("SELECT * FROM topics WHERE id=? AND pack_id=? AND skipped=0", topicId, pack.id);
  if (!source) throw new HttpError(409, "That lesson is no longer in this course.");
  const snap = readSnapshot(entry);
  const index = snap.topics.findIndex((t) => t.key === topicId);
  if (index < 0) throw new HttpError(409, "That lesson isn't in the current Library copy. Refresh the full course after all lessons are ready.");
  snap.topics[index] = snapshotTopic(source);
  const d = describe(snap), file = writeSnapshot(entry.id, snap);
  const shas = db.all("SELECT sha FROM sources WHERE pack_id=? AND sha IS NOT NULL AND status<>'failed'", pack.id).map((s) => s.sha);
  db.run("UPDATE catalogue SET lessons=?, questions=?, written=?, past=?, cards=?, minutes=?, outline=?, shas=?, stored_path=?, bytes=?, version=version+1, updated_at=? WHERE id=?",
    d.lessons, d.questions, d.written, d.past, d.cards, d.minutes, json(d.outline), json(shas), file.path, file.bytes, now(), entry.id);
}

/** Adds one new lesson to an existing Library snapshot without blocking on unrelated unfinished topics. */
export function appendLessonEntry(entry, pack, topicId) {
  if (!entry?.stored_path || !pack) throw new HttpError(409, "This course has no saved Library copy to update.");
  const source = db.get("SELECT * FROM topics WHERE id=? AND pack_id=? AND skipped=0", topicId, pack.id);
  if (!source) throw new HttpError(409, "That new lesson is no longer in this course.");
  const snap = readSnapshot(entry);
  const existing = new Set(snap.topics.map((t) => t.key));
  if (!existing.has(source.id)) snap.topics.push(snapshotTopic(source));
  const order = new Map(db.all("SELECT id,ord FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord", pack.id).map((t) => [t.id, t.ord]));
  snap.topics.sort((a, b) => (order.get(a.key) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.key) ?? Number.MAX_SAFE_INTEGER));
  const d = describe(snap), file = writeSnapshot(entry.id, snap);
  const shas = db.all("SELECT sha FROM sources WHERE pack_id=? AND sha IS NOT NULL AND status<>'failed'", pack.id).map((s) => s.sha);
  db.run("UPDATE catalogue SET lessons=?, questions=?, written=?, past=?, cards=?, minutes=?, outline=?, shas=?, stored_path=?, bytes=?, version=version+1, updated_at=? WHERE id=?",
    d.lessons, d.questions, d.written, d.past, d.cards, d.minutes, json(d.outline), json(shas), file.path, file.bytes, now(), entry.id);
  return db.get("SELECT * FROM catalogue WHERE id=?", entry.id);
}

export function editEntry(entry, input) {
  const d = cleanDetails(input, entry);
  db.run("UPDATE catalogue SET title=?, blurb=?, category=?, institution=?, level=?, audience=?, updated_at=? WHERE id=?", d.title, d.blurb, d.category, d.institution || null, d.level || null, d.audience, now(), entry.id);
  return db.get("SELECT * FROM catalogue WHERE id=?", entry.id);
}

/** An administrator's decision on an entry. */
export function reviewEntry(entry, action, note = "") {
  const set = (sql, ...p) => db.run(`UPDATE catalogue SET ${sql}, updated_at=? WHERE id=?`, ...p, now(), entry.id);
  if (action === "approve" || action === "show") {
    // Approving takes the newest version of the course if it is still there and still complete.
    const pack = entry.pack_id && db.get("SELECT * FROM packs WHERE id=?", entry.pack_id);
    if (action === "approve" && pack && !shareBlocker(pack)) db.tx(() => saveSnapshot(entry.id, pack));
    set("status='listed', note=NULL, listed_at=COALESCE(listed_at, ?)", now());
  } else if (action === "decline") set("status='declined', note=?", str(note, 300) || null);
  else if (action === "hide") set("status='hidden'");
  else if (action === "feature") set("featured=1");
  else if (action === "unfeature") set("featured=0");
  else throw new HttpError(400, "Unknown action.");
  return db.get("SELECT * FROM catalogue WHERE id=?", entry.id);
}

/** Takes a course out of the catalogue. Copies learners already added stay in their libraries. */
export async function removeEntry(entry) {
  db.tx(() => {
    db.run("DELETE FROM catalogue_adds WHERE catalogue_id=?", entry.id);
    db.run("DELETE FROM catalogue WHERE id=?", entry.id);
  });
  if (entry.stored_path) await rm(entry.stored_path, { force: true });
}

/* ---------- taking a course out: a copy in the learner's library ---------- */

/** The learner's copy of this catalogue course, if they added one and still have it. */
export function copyOf(userId, entryId) {
  const row = db.get("SELECT a.pack_id FROM catalogue_adds a JOIN packs p ON p.id=a.pack_id AND p.user_id=a.user_id WHERE a.catalogue_id=? AND a.user_id=?", entryId, userId);
  return row?.pack_id || null;
}

/**
 * Builds a course in the learner's library from a catalogue snapshot: new ids throughout, flashcards scheduled
 * from scratch, no AI calls. Returns the new course's id.
 */
export function addToLibrary(entry, user) {
  const have = copyOf(user.id, entry.id);
  if (have) return { packId: have, already: true };
  const snap = readSnapshot(entry);
  const packId = "p_" + randomUUID();
  const at = now();
  const topicId = new Map(snap.topics.map((t) => [t.key, "t_" + randomUUID()]));
  const questionId = new Map(snap.questions.map((q) => [q.key, "q_" + randomUUID()]));
  const setId = new Map((snap.pastSets || []).map((s) => [s.key, "ps_" + randomUUID()]));
  const color = db.get("SELECT COUNT(*) AS n FROM packs WHERE user_id=?", user.id).n % 6;
  const words = snap.topics.reduce((n, t) => n + (t.word_count || 0), 0);
  const engine = snap.topics.some((t) => t.engine === "ai") ? "ai" : "builtin";
  db.tx(() => {
    db.run("INSERT INTO packs (id, user_id, title, status, engine, word_count, color, catalogue_id, kind, created_at, updated_at) VALUES (?,?,?,'ready',?,?,?,?,?,?,?)", packId, user.id, entry.title, engine, words, color, entry.id, entry.kind || null, at, at);
    snap.topics.forEach((t, i) => {
      // Lesson steps point at questions by id; point them at this copy's questions.
      const bites = (parse(t.bites, []) || []).map((b) => (b && b.questionId ? { ...b, questionId: questionId.get(b.questionId) } : b)).filter((b) => !b || !("questionId" in b) || b.questionId);
      db.run(
        `INSERT INTO topics (id, pack_id, ord, title, source_text, word_count, summary, explanation, key_points, terms, analogy, example, bites, deep, engine, skipped, ai_pending, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,0,?)`,
        topicId.get(t.key), packId, i, t.title, t.source_text || "", t.word_count || 0, t.summary, t.explanation, t.key_points, t.terms, t.analogy, t.example, json(bites), t.deep, t.engine || "builtin", at,
      );
    });
    for (const q of snap.questions) {
      const meta = parse(q.meta, null);
      const newMeta = meta && meta.setId ? { ...meta, setId: setId.get(meta.setId) || null } : meta;
      db.run(
        "INSERT INTO questions (id, topic_id, pack_id, type, prompt, options, answer, explanation, source_quote, difficulty, engine, origin, meta, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        questionId.get(q.key), topicId.get(q.topic), packId, q.type, q.prompt, q.options, q.answer, q.explanation, q.source_quote, q.difficulty || 2, q.engine || "builtin", q.origin || "lesson", newMeta ? json(newMeta) : null, at,
      );
    }
    for (const c of snap.cards) {
      if (!topicId.has(c.topic)) continue;
      db.run("INSERT INTO cards (id, topic_id, pack_id, user_id, kind, front, back, created_at) VALUES (?,?,?,?,?,?,?,?)", "c_" + randomUUID(), topicId.get(c.topic), packId, user.id, c.kind, c.front, c.back, at);
    }
    for (const s of snap.pastSets || [])
      db.run("INSERT INTO past_sets (id, pack_id, user_id, kind, title, hint, status, note, sources, count, created_at, shared_from) VALUES (?,?,?,?,?,?,'ready',?,?,?,?,?)", setId.get(s.key), packId, user.id, s.kind, s.title, s.hint, s.note, s.sources, s.count || 0, at, s.sharedFrom || null);
    db.run("INSERT INTO catalogue_adds (catalogue_id, user_id, pack_id, version, created_at) VALUES (?,?,?,?,?) ON CONFLICT(catalogue_id, user_id) DO UPDATE SET pack_id=excluded.pack_id, version=excluded.version, created_at=excluded.created_at", entry.id, user.id, packId, entry.version, at);
    db.run("UPDATE catalogue SET adds=(SELECT COUNT(*) FROM catalogue_adds WHERE catalogue_id=?) WHERE id=?", entry.id, entry.id);
  });
  return { packId, already: false };
}

/** Copies an administrator's newly processed school paper into learner copies of the same catalogue course. */
export function syncSharedPastSet(sourceSetId) {
  const sourceSet = db.get("SELECT * FROM past_sets WHERE id=? AND status='ready'", sourceSetId);
  if (!sourceSet) return 0;
  const sourcePack = db.get("SELECT * FROM packs WHERE id=?", sourceSet.pack_id);
  const entry = sourcePack && entryForPack(sourcePack.id);
  if (!entry || entry.status !== "listed") return 0;
  const qs = db.all("SELECT * FROM questions WHERE pack_id=? AND origin IN ('past','web') ORDER BY created_at,id", sourcePack.id)
    .filter((q) => parse(q.meta, null)?.setId === sourceSet.id);
  const sourceTopics = new Map(db.all("SELECT id,title,source_text,ord FROM topics WHERE pack_id=? AND skipped=0", sourcePack.id).map((t) => [t.id, t]));
  let copied = 0;
  for (const target of db.all("SELECT user_id,pack_id FROM catalogue_adds WHERE catalogue_id=?", entry.id)) {
    if (db.get("SELECT 1 FROM past_sets WHERE pack_id=? AND shared_from=?", target.pack_id, sourceSet.id)) continue;
    const targetTopics = db.all("SELECT id,title,source_text,ord FROM topics WHERE pack_id=? AND skipped=0", target.pack_id);
    const localSetId = "ps_" + randomUUID(), at = now();
    db.tx(() => {
      let inserted = 0;
      db.run("INSERT INTO past_sets (id,pack_id,user_id,kind,title,hint,status,note,sources,count,created_at,shared_from) VALUES (?,?,?,?,?,?,'ready',?,?,?,?,?)",
        localSetId, target.pack_id, target.user_id, sourceSet.kind, sourceSet.title, sourceSet.hint, sourceSet.note, sourceSet.sources, 0, at, sourceSet.id);
      for (const q of qs) {
        const fromTopic = sourceTopics.get(q.topic_id);
        const topic = fromTopic && (targetTopics.find((t) => t.title === fromTopic.title && t.source_text === fromTopic.source_text)
          || targetTopics.find((t) => t.ord === fromTopic.ord));
        if (!topic) continue;
        const meta = parse(q.meta, null) || {};
        db.run("INSERT INTO questions (id,topic_id,pack_id,type,prompt,options,answer,explanation,source_quote,difficulty,engine,origin,meta,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
          "q_" + randomUUID(), topic.id, target.pack_id, q.type, q.prompt, q.options, q.answer, q.explanation, q.source_quote, q.difficulty, q.engine,
          q.origin, json({ ...meta, setId: localSetId, sourceQuestionId: q.id }), at);
        inserted++;
      }
      db.run("UPDATE past_sets SET count=? WHERE id=?", inserted, localSetId);
      db.run("UPDATE catalogue_adds SET version=? WHERE catalogue_id=? AND user_id=?", entry.version, entry.id, target.user_id);
    });
    copied++;
  }
  return copied;
}

/* ---------- reading the catalogue ---------- */

export function publicEntry(e, user, { full = false } = {}) {
  const outline = full ? parse(e.outline, []) : null;
  const shelf = suggestCourseFolders({ ...e, section: sectionOf(e), schoolSubject: e.school_key ? schoolInfo(e.school_key)?.subjectName : "" });
  return {
    id: e.id, title: e.title, blurb: e.blurb || "", section: sectionOf(e), school: schoolInfo(e.school_key), category: e.category, categoryName: categoryName(e.category), institution: e.institution || "", level: e.level || "",
    kind: e.kind || null, audience: e.audience, credit: e.credit || null, status: e.status, note: e.note || null, featured: !!e.featured,
    folder: shelf.folder, subfolder: shelf.subfolder,
    lessons: e.lessons, questions: e.questions, written: e.written, past: e.past, cards: e.cards, minutes: e.minutes, adds: e.adds,
    listedAt: e.listed_at, updatedAt: e.updated_at,
    own: !!user && e.owner_id === user.id,
    added: user ? copyOf(user.id, e.id) : null,
    ...(full ? { outline } : {}),
  };
}

const haystack = (e) => {
  const shelf = suggestCourseFolders({ ...e, section: sectionOf(e), schoolSubject: e.school_key ? schoolInfo(e.school_key)?.subjectName : "" });
  return `${e.kind === "islamic" ? "islamic book islam " : ""}${e.title} ${e.blurb || ""} ${e.institution || ""} ${e.level || ""} ${categoryName(e.category)} ${shelf.folder} ${shelf.subfolder} ${e.school_key ? `${schoolInfo(e.school_key).subjectName} ${schoolInfo(e.school_key).label} ${schoolInfo(e.school_key).groupName} secondary school` : ""} ${(parse(e.outline, []) || []).map((o) => o.title).join(" ")}`.toLowerCase();
};

/** Listed courses, filtered and sorted. Every word typed must appear somewhere in the course's details or outline. */
export function searchCatalogue({ q = "", category = "", audience = "", sort = "popular", section = "", islamic = true } = {}) {
  let rows = db.all("SELECT * FROM catalogue WHERE status='listed'");
  if (!islamic) rows = rows.filter((e) => e.kind !== "islamic"); // v1.12: a learner who chose Christianity
  const all = rows;
  const words = str(q, 100).toLowerCase().split(" ").filter(Boolean);
  if (words.length) rows = rows.filter((e) => { const hay = haystack(e); return words.every((w) => hay.includes(w)); });
  const sectionCounts = new Map();
  for (const e of rows) sectionCounts.set(sectionOf(e), (sectionCounts.get(sectionOf(e)) || 0) + 1);
  if (SECTIONS.some((s) => s[0] === section)) rows = rows.filter((e) => sectionOf(e) === section);
  const beforeCategory = rows;
  if (CATEGORY_IDS.includes(category)) rows = rows.filter((e) => e.category === category);
  if (audience === "student" || audience === "professional") rows = rows.filter((e) => e.audience === audience || e.audience === "all");
  const by = {
    popular: (a, b) => b.featured - a.featured || b.adds - a.adds || (b.listed_at || "").localeCompare(a.listed_at || ""),
    new: (a, b) => (b.listed_at || "").localeCompare(a.listed_at || ""),
    az: (a, b) => a.title.localeCompare(b.title),
  };
  rows = [...rows].sort(by[sort] || by.popular);
  const counts = new Map();
  for (const e of beforeCategory) counts.set(e.category, (counts.get(e.category) || 0) + 1);
  return {
    total: all.length,
    rows,
    categories: CATEGORIES.map(([id, name]) => ({ id, name, count: counts.get(id) || 0 })).filter((c) => c.count),
    sections: SECTIONS.filter(([id]) => islamic || id !== "islamic").map(([id, name]) => ({ id, name, count: sectionCounts.get(id) || 0 })),
  };
}

/** A listed course whose files match this upload (same file, byte for byte) — so the learner can just add it. */
export function matchUpload(sha, user) {
  if (!sha || getCatalogueMode() === "off") return null;
  const hit = db.all("SELECT * FROM catalogue WHERE status='listed' AND shas LIKE ?", `%${sha}%`).find((e) => (parse(e.shas, []) || []).includes(sha) && e.owner_id !== user.id);
  return hit ? { id: hit.id, title: hit.title, lessons: hit.lessons } : null;
}

/** Listed courses that look like the same material as this entry (same file, or the same name). */
export function lookalikes(entry) {
  const shas = new Set(parse(entry.shas, []) || []);
  const name = entry.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return db.all("SELECT id, title, shas FROM catalogue WHERE status='listed' AND id<>?", entry.id)
    .filter((e) => (parse(e.shas, []) || []).some((s) => shas.has(s)) || e.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() === name)
    .map((e) => ({ id: e.id, title: e.title }));
}

/** The first lesson of a snapshot, so a learner can see how the course teaches before adding it. */
export function sampleLesson(entry) {
  const snap = readSnapshot(entry);
  const t = snap.topics[0];
  if (!t) return null;
  return { title: t.title, summary: t.summary || "", explanation: clipText(t.explanation || "", 1800), keyPoints: (parse(t.key_points, []) || []).slice(0, 6) };
}

/* ---------- v1.32.1 copies of courses the app itself owns (Islamic books, school subjects) ---------- */

/** The stored snapshot of an entry, for bringing learners' copies up to date (see sharedCopies.js). */
export const entrySnapshot = (entry) => readSnapshot(entry);
/** Takes the snapshot again from the course it was made from, even with chapters still basic. Returns the entry. */
export function resnapshot(entry, pack) {
  db.tx(() => saveSnapshot(entry.id, pack));
  return db.get("SELECT * FROM catalogue WHERE id=?", entry.id);
}
