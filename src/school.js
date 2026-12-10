import { createHash } from "node:crypto";
import { FOUNDATION_BRIEF, wordsIn } from "./lessonDepth.js";
import { CLASSES, EXAMS as SCHOOL_EXAMS, JAMB_COMBINATIONS, STREAMS, SUBJECTS } from "./data/curriculum.js";
import { IJMB, IJMB_COMBINATIONS, IJMB_GRADES, IJMB_ONLY, IJMB_POINTS, IJMB_POINTS_NOTE, IJMB_STEPS, IJMB_SYLLABUS } from "./data/ijmb.js";
import { db, json, now, parse } from "./db.js";
import { TRACK_LABELS, guessCategory, listSchoolEntry, refreshEntry, shareBlocker, shareCourse } from "./catalogue.js";
import { paperById } from "./data/promotion.js";
import { UNI_PREFIX, catalogueDetails, courseById, setCatalogue, uniBrief, uniMaterial, uniSyllabus } from "./university.js";

const FIRST_PRINCIPLES = `Teach from first principles for a learner with no assumed prior knowledge. Start with the problem the idea solves, a familiar Nigerian-life analogy and the smallest prerequisites. Build the concept in short steps before dense terminology. Include a clear, labelled visual aid (a diagram, schematic, structure or process map) and explain how each label relates to the text. Show every mathematical derivation, chemical equation and physics formula line by line, stating exactly what changed and why. Include a worked example, common misconception, quick understanding check and exam or workplace application.`;

/*
 * The secondary school hub: subjects from the Nigerian curriculum (JSS 1 – SS 3) with BECE, WAEC, NECO and JAMB
 * tutorials, built without an upload. A "school course" is an ordinary course whose lessons are written from the
 * syllabus topic list instead of a file.
 *
 * Lessons from the syllabus are the same for every learner in that class, so each one is written by the AI once and
 * kept (syllabus_lessons); the next learner who starts that subject gets it straight away, at no AI cost.
 */

export const TRACKS = ["class", "bece", "waec", "neco", "jamb", "ijmb"];
/** v1.63 IJMB (A-Level, after SS 3) sits beside the school exams. */
const EXAMS = [...SCHOOL_EXAMS, IJMB];
const IJMB_TAG = "IJMB";
const JUNIOR = ["JSS 1", "JSS 2", "JSS 3"];
const SENIOR = ["SS 1", "SS 2", "SS 3"];
/** Subjects every learner in that stage takes, ticked for them at sign-up. */
const CORE = new Set(["english-language", "english-studies", "mathematics", "basic-science", "social-studies", "civic-education", "biology"]);

export const subjectById = (id) => SUBJECTS.find((s) => s.id === id) || IJMB_ONLY.find((s) => s.id === id) || null;
/** v1.63 the subject's IJMB papers and A-Level topics, when IJMB examines it. */
const ijmbOf = (id) => IJMB_SYLLABUS[id] || null;

/*
 * v1.27 promotion exam papers (src/data/promotion.js) are built the same way: track "promo", subject "promo-<paper>".
 * Their lessons are written once for working learners and shared, but they never go into the school catalogue.
 */
export const PROMO = "promo";
export const promoSubject = (paperId) => `promo-${paperId}`;
export const isPromo = (info) => info?.track === PROMO;
function promoSyllabus(subjectId) {
  const p = paperById(String(subjectId || "").replace(/^promo-/, ""));
  if (!p) throw new Error("That promotion exam paper isn't listed.");
  return {
    subject: { id: promoSubject(p.id), name: p.name, emoji: p.emoji || "", promo: true },
    title: `${p.name} · Promotion exam prep`,
    exams: "promotion exams",
    topics: p.topics.map((t) => ({ ...t, cls: "PROMO" })),
  };
}

/** The short lists the sign-up screen and the hub need (no topic lists). */
export function schoolOptions() {
  return {
    classes: CLASSES,
    streams: STREAMS,
    subjects: [...SUBJECTS, ...IJMB_ONLY].map((s) => ({ id: s.id, name: s.name, stage: s.stage, group: s.group, emoji: s.emoji || "", exams: examsOf(s), core: CORE.has(s.id) })),
    exams: EXAMS.map(({ id, name, full, forClasses }) => ({ id, name, full, forClasses })),
  };
}

/** The exams a subject is examined in, IJMB included (v1.63). */
const examsOf = (s) => [...(s.exams || []), ...(ijmbOf(s.id) && !(s.exams || []).includes(IJMB_TAG) ? [IJMB_TAG] : [])];

/** One subject in full: its topics by class and, where JAMB examines it, the JAMB syllabus. */
export function subjectDetail(id) {
  const s = subjectById(id);
  if (!s) return null;
  const ij = ijmbOf(s.id);
  return { id: s.id, name: s.name, stage: s.stage, group: s.group, emoji: s.emoji || "", exams: examsOf(s), topics: s.topics || {}, jamb: s.jamb || [],
    ijmb: ij ? { papers: ij.papers, topics: ij.topics } : null };
}

export const examDetail = (id) => {
  const e = EXAMS.find((x) => x.id === id);
  if (!e) return null;
  const code = e.id.toUpperCase();
  if (e.id === "ijmb") {
    // v1.63 every subject with an IJMB syllabus, sciences first, and the guide to the year and its points.
    const subjects = Object.keys(IJMB_SYLLABUS).map(subjectById).filter(Boolean).map((s) => ({ id: s.id, name: s.name, emoji: s.emoji || "", group: s.group, papers: IJMB_SYLLABUS[s.id].papers }));
    return { ...e, subjectsText: e.subjects, subjects, combinations: IJMB_COMBINATIONS.map((c) => ({ ...c, subjects: c.subjects })), ijmb: { grades: IJMB_GRADES, steps: IJMB_STEPS, points: IJMB_POINTS, pointsNote: IJMB_POINTS_NOTE } };
  }
  const subjects = SUBJECTS.filter((s) => (s.exams || []).includes(code) || (code === "JAMB" && s.jamb?.length)).map((s) => ({ id: s.id, name: s.name, emoji: s.emoji || "" }));
  return { ...e, subjectsText: e.subjects, subjects, combinations: e.id === "jamb" ? JAMB_COMBINATIONS : [] };
};

/** The JAMB subject combination for a course name, when we know it (loose match). */
export function combinationFor(course) {
  const q = String(course || "").toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
  if (!q) return null;
  return JAMB_COMBINATIONS.find((c) => c.course.toLowerCase() === q) || JAMB_COMBINATIONS.find((c) => c.course.toLowerCase().includes(q) || q.includes(c.course.toLowerCase())) || null;
}
/** v1.63 the IJMB combination for a course name (loose match on the words of the course). */
export function ijmbCombinationFor(course) {
  const q = String(course || "").toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
  if (!q) return null;
  const words = (x) => x.toLowerCase().replace(/[^a-z ]/g, " ").split(/\s+/).filter((w) => w.length > 3 && !["and", "with", "all", "courses"].includes(w));
  return IJMB_COMBINATIONS.find((c) => c.course.toLowerCase() === q) || IJMB_COMBINATIONS.find((c) => c.course.toLowerCase().includes(q))
    || IJMB_COMBINATIONS.find((c) => words(c.course).some((w) => words(q).includes(w))) || null;
}

const normTitle = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/**
 * v2.15 One course per exam, never one per class: JSS 1-3 are the BECE course; SS 1-3 are the WAEC course (NECO has the
 * same syllabus and shares every lesson with it). Only IJMB and JAMB stand apart. Existing class courses still open.
 */
export function canonicalCourse(b = {}) {
  const track = TRACKS.includes(b.track) ? b.track : "class";
  if (track !== "class") return { ...b, track, cls: null };
  if (JUNIOR.includes(b.cls)) return { ...b, track: "bece", cls: null };
  if (SENIOR.includes(b.cls)) return { ...b, track: "waec", cls: null };
  return { ...b, track };
}
/**
 * What a school course covers: its title and the topics, in teaching order.
 *   class – one class's scheme of work          bece – JSS 1 to 3
 *   waec / neco – SS 1 to 3 (the SSCE syllabus)   jamb – the JAMB UTME syllabus (or SS 1–3 where there is none)
 */
export function syllabusFor(subjectId, track, cls) {
  if (track === PROMO) return promoSyllabus(subjectId);
  if (String(subjectId || "").startsWith(UNI_PREFIX)) return uniSyllabus(subjectId); // v1.44 a university course from the web
  const s = subjectById(subjectId);
  if (!s) throw new Error("That subject isn't in the curriculum list.");
  if (!TRACKS.includes(track)) throw new Error("Choose a class or an exam.");
  const byClass = (list) => list.flatMap((c) => (s.topics?.[c] || []).map((t) => ({ ...t, cls: c })));
  // v2.15 a combined course (BECE, WAEC, NECO, JAMB) teaches a topic once, even where JSS 1-3 or SS 1-3 list it again.
  const once = (list) => { const seen = new Set(); return list.filter((t) => { const k = normTitle(t?.t); if (!k || seen.has(k)) return false; seen.add(k); return true; }); };
  let topics;
  let title;
  if (track === "class") {
    if (!CLASSES.includes(cls) || !s.topics?.[cls]?.length) throw new Error(`${s.name} has no topics listed for ${cls || "that class"}.`);
    topics = byClass([cls]);
    title = `${s.name} · ${cls}`;
  } else if (track === "bece") {
    topics = once(byClass(JUNIOR));
    title = `${s.name} · BECE prep`;
  } else if (track === "ijmb") {
    const ij = ijmbOf(s.id);
    if (!ij) throw new Error(`IJMB doesn't examine ${s.name}.`);
    topics = ij.topics.map((t) => ({ ...t, cls: IJMB_TAG }));
    title = `${s.name} · IJMB A-Level`;
  } else if (track === "jamb") {
    topics = s.jamb?.length ? s.jamb.map((t) => ({ ...t, cls: "JAMB" })) : once(byClass(SENIOR));
    title = `${s.name} · JAMB UTME prep`;
  } else {
    topics = once(byClass(SENIOR));
    title = `${s.name} · ${track.toUpperCase()} prep`;
  }
  topics = topics.filter((t) => t && t.t);
  if (!topics.length) throw new Error(`There is no ${track === "class" ? cls : track.toUpperCase()} syllabus for ${s.name} yet.`);
  const exams = track === "class" ? (s.exams || []).join(", ") : track.toUpperCase();
  return { subject: s, title, exams, topics };
}

/** The text a syllabus lesson is taught from: the topic, what it covers, and where it sits in the curriculum. */
export function topicMaterial(subject, t, exams) {
  if (subject.uni) return `${uniMaterial(subject, t)}\n\n${FIRST_PRINCIPLES}`;
  if (subject.promo) return [
    `# ${t.t}`,
    t.d || "",
    `This is a topic in "${subject.name}", a paper Nigerian public servants and other working professionals study for their promotion examinations and interviews. Teach the whole topic accurately, at an adult professional level, with examples from Nigerian offices and services. Name the law, rule book or policy each point comes from. Where a figure, rule number or date may have changed in a newer edition or circular, say so and tell the learner to check the current one. Write questions in the style of a computer-based promotion exam. ${FIRST_PRINCIPLES}`,
  ].filter(Boolean).join("\n\n");
  if (t.cls === IJMB_TAG) return [
    `# ${t.t}`,
    t.d || "",
    `This is a topic from the IJMB A-Level syllabus in ${subject.name}${t.p ? `, examined mostly in ${t.p}` : ""}. IJMB is the one-year Advanced Level programme moderated by Ahmadu Bello University, Zaria, that leads to direct entry into 200 level at Nigerian universities. Teach the whole topic accurately at A-Level standard, beyond the WAEC syllabus and close to a first-year university course: definitions, derivations or worked examples where the subject has them, and Nigerian examples. Write questions in the style of IJMB theory papers, where answers must define, explain and show every step. ${firstPrinciples}`,
  ].filter(Boolean).join("\n\n");
  return [
    `# ${t.t}`,
    t.d || "",
    `This is a topic from the Nigerian ${subject.name} curriculum${t.cls && t.cls !== "JAMB" ? ` for ${t.cls}` : ""}${t.cls === "JAMB" ? " (JAMB UTME syllabus)" : ""}${exams ? `, examined in ${exams}` : ""}. Teach the whole topic from accurate subject knowledge, at that level, with Nigerian examples, and write questions in the style of those exams. ${FIRST_PRINCIPLES}`,
  ].filter(Boolean).join("\n\n");
}

/** The learner description used for syllabus lessons: the class, not the person (so one lesson suits everyone). */
export const schoolBrief = (subject, t, exams) => {
  const audience = subject.uni ? uniBrief(subject) : subject.promo
    ? `Learner type: Nigerian working professional preparing for a promotion examination or interview. Paper: ${subject.name}. Teach accurately at an adult professional level with Nigerian office examples and current-source awareness.`
    : t.cls === IJMB_TAG ? `Learner type: Nigerian school leaver in the IJMB A-Level programme. Subject: ${subject.name}. Teach at A-Level depth, beyond WAEC, with Nigerian examples.`
      : `Learner type: Nigerian secondary school student${t.cls && t.cls !== "JAMB" ? ` in ${t.cls}` : " preparing for JAMB UTME"}. Subject: ${subject.name}${exams ? `\nPreparing for: ${exams}` : ""}. Teach at the appropriate level with Nigerian examples.`;
  return `${audience}${subject.uni || subject.promo ? "" : `\n\n${FOUNDATION_BRIEF}`}\n\nTeaching method: ${FIRST_PRINCIPLES}`;
};

export const lessonKey = (subjectId, t) => createHash("sha1").update(`${subjectId}|${t.cls === "JAMB" || t.cls === IJMB_TAG ? t.cls : "class"}|${t.t.toLowerCase()}`).digest("hex");

/** A lesson kept from earlier. With minWords, one shorter than that is not reused, so it gets written again, longer. */
export function cachedLesson(subjectId, t, { minWords = 0 } = {}) {
  const row = db.get("SELECT lesson FROM syllabus_lessons WHERE key=?", lessonKey(subjectId, t));
  const lesson = row ? parse(row.lesson, null) : null;
  if (lesson && minWords && wordsIn(lesson.explanation) < minWords) return null;
  return lesson;
}
export function keepLesson(subjectId, t, lesson) {
  if (lesson?.engine !== "ai") return; // only finished AI lessons are kept for others
  const { aiError, ...clean } = lesson;
  db.run("INSERT INTO syllabus_lessons (key, subject, cls, title, lesson, created_at) VALUES (?,?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET lesson=excluded.lesson, created_at=excluded.created_at",
    lessonKey(subjectId, t), subjectId, t.cls || null, t.t, json(clean), now());
}
export const cachedCount = (subjectId) => db.get("SELECT COUNT(*) AS n FROM syllabus_lessons WHERE subject=?", subjectId).n;

/** A learner's existing course for this subject and track (and class), if they started one before. */
export function existingCourse(userId, subjectId, track, cls) {
  return db.all("SELECT id, syllabus FROM packs WHERE user_id=? AND syllabus IS NOT NULL", userId)
    .find((p) => { const s = parse(p.syllabus, {}); return s.subject === subjectId && s.track === track && (track !== "class" || s.cls === cls); })?.id || null;
}

/** The catalogue's own course (built by an administrator, owned by "system") for this subject, track and class. */
export function systemCourse(subjectId, track, cls) {
  return db.all("SELECT id, status, syllabus FROM packs WHERE user_id='system' AND syllabus IS NOT NULL")
    .find((p) => { const s = parse(p.syllabus, {}); return s.subject === subjectId && s.track === track && (track !== "class" || s.cls === cls); }) || null;
}

/** The curriculum topic a school lesson was written for, so a rewritten lesson can be shared and a shared one reused. */
export function curriculumTopic(pack, topicRow) {
  const info = pack?.syllabus ? parse(pack.syllabus, null) : null;
  if (!info?.subject) return null;
  let plan;
  try { plan = syllabusFor(info.subject, info.track, info.cls); } catch { return null; }
  const t = plan.topics.find((x) => topicMaterial(plan.subject, x, plan.exams) === topicRow.source_text);
  return t ? { subject: plan.subject, t } : null;
}

/** The learner's school courses, keyed "subject|track|class", for the hub to show what they have already started. */
export function schoolCourses(userId) {
  return db.all(`SELECT p.id,p.title,p.status,p.syllabus,p.catalogue_id,c.school_key FROM packs p
    LEFT JOIN catalogue c ON c.id=p.catalogue_id
    WHERE p.user_id=? AND (p.syllabus IS NOT NULL OR c.school_key IS NOT NULL) ORDER BY p.created_at DESC`, userId).map((p) => {
    const [subject, track, cls] = String(p.school_key || "").split("|");
    const s = parse(p.syllabus, p.school_key ? { subject, track, cls: cls || null } : {});
    if (!s.subject || !s.track) return null;
    const total = db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0", p.id).n;
    const learned = db.get("SELECT COUNT(*) AS n FROM topic_progress tp JOIN topics t ON t.id=tp.topic_id WHERE tp.pack_id=? AND t.skipped=0 AND tp.learned_at IS NOT NULL", p.id).n;
    const past = db.get("SELECT COUNT(*) AS n FROM questions WHERE pack_id=? AND origin IN ('past','web')", p.id).n;
    return { id: p.id, title: p.title, status: p.status, subject: s.subject, track: s.track, cls: s.cls || null, lessons: total, planned: s.count || total, learned, past };
  }).filter(Boolean);
}

/* ---------- the catalogue: each subject is built once, then shared ---------- */

export const schoolKey = (subjectId, track, cls) => `${subjectId}|${track}|${track === "class" ? cls || "" : ""}`;
/** What the pack's `syllabus` column holds, for a catalogue key. */
export function syllabusFromKey(key, count) {
  const [subject, track, cls] = String(key).split("|");
  return { subject, track, cls: track === "class" ? cls : null, count };
}
/** The listed catalogue copy of this subject and class (or exam), if one was built before. */
export const schoolEntry = (key) => db.get("SELECT * FROM catalogue WHERE school_key=? AND status='listed' ORDER BY lessons DESC, listed_at LIMIT 1", key);

/**
 * Puts a finished school subject into the catalogue (called when a course finishes building or upgrading). Only one
 * entry per subject and class or exam; one an administrator hid or removed by hand is not added back while hidden.
 */
export function publishSchoolCourse(packId) {
  const pack = db.get("SELECT * FROM packs WHERE id=?", packId);
  if (!pack?.syllabus || pack.status !== "ready") return null;
  const info = parse(pack.syllabus, null);
  if (!info?.subject || isPromo(info)) return null;
  if (String(info.subject).startsWith(UNI_PREFIX)) return publishUniCourse(pack, info.subject.slice(UNI_PREFIX.length));
  if (pack.catalogue_id) return null;
  const key = schoolKey(info.subject, info.track, info.cls);
  if (db.get("SELECT 1 FROM catalogue WHERE school_key=?", key)) return null;
  let plan;
  try { plan = syllabusFor(info.subject, info.track, info.cls); } catch { return null; }
  const s = plan.subject;
  const label = info.track === "class" ? info.cls : TRACK_LABELS[info.track];
  const lessons = db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0", pack.id).n;
  const first = plan.topics.slice(0, 4).map((t) => t.t).join("; ");
  return listSchoolEntry(pack, key, {
    title: `${s.name} · ${label}`,
    blurb: `${lessons} lessons from the Nigerian ${s.name} curriculum${info.track === "class" ? ` for ${info.cls}` : `, the full ${info.track === "bece" ? "JSS 1 to 3" : info.track === "jamb" ? "JAMB UTME" : info.track === "ijmb" ? "IJMB A-Level" : "SS 1 to 3"} syllabus`}: ${first}${plan.topics.length > 4 ? ", and more" : ""}.`.slice(0, 400),
    category: guessCategory(s.name),
    institution: info.track === "ijmb" ? "IJMB A-Level (after secondary school)" : "Nigerian secondary school",
    level: label,
  });
}

/**
 * v1.44 a university course built from its outline goes into the catalogue's University & college section once every
 * lesson is written, so the next learner from that department adds it free.
 */
export function publishUniCourse(pack, courseId) {
  const c = courseById(courseId);
  if (!c) return null;
  const lessons = db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0", pack.id).n;
  const d = catalogueDetails(c, lessons);
  const existingId = c.catalogue_id || pack.catalogue_id;
  const existing = existingId && db.get("SELECT * FROM catalogue WHERE id=?", existingId);
  if (existing?.status === "listed") {
    // A professional course whose stage-by-stage outline was expanded should update its shared Library copy too.
    if (existing.pack_id !== pack.id) return null;
    try { refreshEntry(existing); } catch { return null; }
    db.run("UPDATE catalogue SET title=?, blurb=?, category=?, institution=?, level=?, updated_at=? WHERE id=?",
      d.title, d.blurb, guessCategory(`${c.title} ${c.programme}`), d.institution, d.level, now(), existing.id);
    return db.get("SELECT * FROM catalogue WHERE id=?", existing.id);
  }
  if (existing) return null; // A hidden entry is not silently listed again.
  const e = listSchoolEntry(pack, null, { ...d, category: guessCategory(`${c.title} ${c.programme}`) });
  if (e) setCatalogue(c.id, e.id);
  return e;
}

/** v1.44 an administrator's own material for a university course: listed in the catalogue once it is built. */
export function publishUniUpload(packId) {
  const pack = db.get("SELECT * FROM packs WHERE id=?", packId);
  if (!pack?.uni_course || pack.status !== "ready" || pack.catalogue_id) return null;
  const admin = db.get("SELECT * FROM users WHERE id=? AND role='admin'", pack.user_id);
  const c = courseById(pack.uni_course);
  if (!admin || !c || shareBlocker(pack)) return null;
  if (db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0 AND engine<>'ai' AND ai_pending=1", pack.id).n) return null;
  const lessons = db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0", pack.id).n;
  const e = shareCourse({ pack, actor: admin, details: { ...catalogueDetails(c, lessons), category: guessCategory(`${c.title} ${c.programme}`) } });
  if (e) setCatalogue(c.id, e.id);
  return e;
}
