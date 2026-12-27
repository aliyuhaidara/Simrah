// v1.53 Deen Academy in depth: every lesson of the school's own courses and of the Knowledge Library is written once
// by Simrah as a full lesson, the way an uploaded course is built, and kept for every learner (never per learner):
// objectives, a real-life opening, five to seven taught sections (each with its evidence and an example), the key
// terms, cases to think through, common misunderstandings, where the schools differ, what to do this week, a
// teach-back, the key points, and an exam of ten questions. The exam is mandatory: its answers stay on the server,
// it is marked here, and the lesson counts towards Deen Academy only when it is passed (PASS%).
// The short lesson stays as the outline the full one is written from, and is shown until the full one is written.
import { randomUUID } from "node:crypto";
import { aiEnabled, config } from "./config.js";
import { db, json, now, parse } from "./db.js";
import { completeJsonFull } from "./engine/ai.js";
import { HttpError } from "./http.js";
import { unlimited } from "./access.js";
import { checkCitation } from "./hadithBooks.js";
import { saveLesson } from "./deen.js";
import { HOW, markKnowledge } from "./deenCampus.js";
import { assertStageOpen, graduate, schoolOverview } from "./deenProgram.js";
import { lessonById, trackById } from "../public/js/deen/school.js";
import { knowledgeById, subjectById } from "../public/js/deen/knowledge.js";
import { FACULTIES, facultyOfSubject, facultyOfTrack, stageOf } from "../public/js/deen/faculties.js";
import { customLesson } from "./deenSubjects.js";
import { PASS } from "../public/js/deen/exam.js";
import { LESSON_LANGS } from "./languages.js";
import { ACADEMIES, academyLesson, academySubject } from "../public/js/deen/academy.js";

let made = false;
function ensure() {
  if (made) return;
  db.exec(`CREATE TABLE IF NOT EXISTS deen_deep (id TEXT PRIMARY KEY, kind TEXT NOT NULL, faculty TEXT, content TEXT NOT NULL, words INTEGER NOT NULL DEFAULT 0, by_user TEXT, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS deen_deep_exams (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, lesson_id TEXT NOT NULL, paper TEXT NOT NULL, score INTEGER, created_at TEXT NOT NULL, submitted_at TEXT);
    CREATE INDEX IF NOT EXISTS deen_deep_exams_user ON deen_deep_exams(user_id, lesson_id);
    CREATE TABLE IF NOT EXISTS deen_deep_lang (id TEXT NOT NULL, lang TEXT NOT NULL, content TEXT NOT NULL, by_user TEXT, created_at TEXT NOT NULL, PRIMARY KEY (id, lang));
    CREATE TABLE IF NOT EXISTS academy_scores (user_id TEXT NOT NULL, lesson_id TEXT NOT NULL, score INTEGER NOT NULL, at TEXT NOT NULL, PRIMARY KEY (user_id, lesson_id));`);
  made = true;
}

const NEW_PER_DAY = 8; // full lessons a learner may be the first to open in a day (the rest are already written, free)
const clip = (v, n) => (typeof v === "string" ? v.trim().replace(/[ \t]+/g, " ").slice(0, n) : "");
const words = (s) => String(s || "").split(/\s+/).filter(Boolean).length;
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** A lesson of the school (a course lesson or a Knowledge Library lesson), with what the full one is written from. */
export function deepSource(id) {
  const c = lessonById(id);
  if (c) {
    const tr = trackById(c.track), f = facultyOfTrack(c.track);
    return { id, kind: "course", stage: 1, title: c.title, faculty: f?.id || "", subjectTitle: f?.title || "", courseTitle: tr?.title || "", subject: c.track,
      outline: c.cards.map((x) => `- ${x.h}: ${x.t}`).join("\n"), others: (tr?.lessons || []).filter((x) => x.id !== id).map((x) => x.title), short: { ...c, refs: c.refs || [] } };
  }
  const k = knowledgeById(id);
  if (k) {
    const s = subjectById(k.subject), f = facultyOfSubject(k.subject);
    const had = parse(db.get("SELECT content FROM deen_knowledge WHERE id=?", id)?.content, null);
    return { id, kind: "library", stage: stageOf("library", k.subject), title: k.title, faculty: f?.id || "", subjectTitle: f?.title || s?.title || "", courseTitle: s?.title || "", subject: k.subject, surah: k.surah || null,
      outline: had?.cards?.length ? had.cards.map((x) => `- ${x.h}: ${x.t}`).join("\n") : "", others: (s?.lessons || []).filter((x) => x.id !== id).map((x) => x.title), short: had };
  }
  // v1.54 a lesson of a subject the administrator added: written from its title and the subject's other lessons.
  const x = customLesson(id);
  if (x) {
    return { id, kind: "custom", stage: x.subject.stage || 2, title: x.lesson.title, faculty: x.subject.id, subjectTitle: x.subject.title, courseTitle: x.subject.title, subject: x.subject.id,
      outline: x.subject.blurb ? `This subject is about: ${x.subject.blurb}` : "", others: x.subject.lessons.filter((l) => l.id !== id).map((l) => l.title), short: null };
  }
  // v1.55 a lesson of the Nikah or Usrah Academy, studied together by a couple or a family (kept here as kind "academy").
  const a = academyLesson(id);
  if (a) {
    return { id, kind: "academy", stage: null, circle: a.academy.kind, title: a.lesson.title, faculty: a.subject.id, subjectTitle: a.subject.title, courseTitle: a.academy.name, subject: a.subject.id,
      outline: a.subject.blurb ? `This subject covers: ${a.subject.blurb}` : "", others: a.subject.lessons.filter((l) => l.id !== id).map((l) => l.title), short: null };
  }
  return null;
}

/** Every lesson that has a full version, subject (faculty) by subject, in the school's order. */
export function deepLessons(facultyId = "") {
  // v1.55 a subject of the Nikah or Usrah Academy (Build ahead lists them after Deen Academy's)
  const a = facultyId && academySubject(facultyId);
  if (a) return a.subject.lessons.map((l) => ({ id: l.id, title: l.title, faculty: a.subject.id }));
  return FACULTIES.filter((f) => !facultyId || f.id === facultyId).flatMap((f) => [
    ...f.tracks.map(trackById).filter(Boolean).flatMap((t) => t.lessons.map((l) => ({ id: l.id, title: l.title, faculty: f.id }))),
    ...f.knowledge.map(subjectById).filter(Boolean).flatMap((s) => s.lessons.map((l) => ({ id: l.id, title: l.title, faculty: f.id }))),
    ...(f.custom || []).map((l) => ({ id: l.id, title: l.title, faculty: f.id })),
  ]);
}

const SYSTEM = `You are Simrah, a careful, learned and warm teacher of Islam for Muslims in Nigeria, writing ONE full lesson of Deen Academy, an online Islamic academy for adults: working men and women, parents, students and elders. The lesson must truly teach: a learner who reads it carefully should understand the topic well, know its evidence, and be able to act on it and explain it to someone else.
- Teach mainstream Sunni Islam (Ahl as-Sunnah wal-Jama'ah) from the Qur'an, the authentic Sunnah and the classical scholars.
- In fiqh, give the Maliki position first (the school most followed in northern Nigeria and West Africa) with its reasoning, and say briefly where the Hanafi, Shafi'i and Hanbali schools differ. Never call a valid view of the four schools wrong.
- Evidence: cite the Qur'an by surah and ayah (e.g. Qur'an 2:183) and hadith by collection and number only when you are sure (e.g. Sahih al-Bukhari 1, Sahih Muslim 2699, Muwatta Malik). Never invent a hadith, a number, a scholar's words or a ruling. If unsure of a number, name the book without one. Say when a narration is weak.
- Write for adults: respectful, mature and precise, never childish, no games, no exclamation-heavy cheerfulness. Plain English in short paragraphs; explain every Arabic term the first time; use ﷺ after the Prophet's name.
- Explain the WHY (the wisdom and the evidence) and the HOW (exactly what to do, step by step where it is practical), with examples from life in Nigeria and West Africa: work, the market, family, the mosque, travel.
- Where a matter is personal or disputed (a specific divorce, inheritance shares, a business deal, a medical case) give the general rule and advise asking a qualified scholar.
- Never mock or attack other Muslims, other faiths or anyone.
- Plain text inside JSON strings: no markdown symbols except "- " at the start of a line for a list item. Separate paragraphs with a blank line.`;

const SCHEMA = `{
  "title": "the lesson title",
  "summary": "2 or 3 sentences: what this lesson teaches and why it matters",
  "objectives": ["3 to 5 outcomes, each starting with a verb: Explain…, State…, Perform…, Distinguish…"],
  "hook": "2 or 3 sentences: a real situation in an adult Muslim's life where this knowledge matters",
  "predict": {"question": "one question the learner can reason about before reading", "options": ["three options"], "answer": 0, "reveal": "1 or 2 sentences: the answer and why"},
  "sections": [{"h": "a clear heading", "body": "180 to 320 words that teach this part fully: the meaning, the ruling or the belief, the wisdom, how it is done, the details people get wrong", "evidence": [{"ref": "Qur'an 2:183 or Sahih Muslim 8", "text": "the meaning in English"}], "example": "a worked example or real-life illustration of 40 to 100 words, or an empty string"}],
  "terms": [{"term": "an Arabic or technical term used in the lesson", "definition": "its meaning in one plain sentence"}],
  "cases": [{"s": "a realistic situation of 2 or 3 sentences", "q": "the question about it", "o": ["three possible responses"], "a": 0, "why": "why that response is right, from the lesson"}],
  "traps": [{"myth": "a common misunderstanding", "truth": "the correct understanding, with its basis"}],
  "views": "where the schools differ (Maliki first), or an empty string",
  "practice": ["3 to 5 concrete things to do this week"],
  "teach_back": {"prompt": "ask the learner to explain the core of the lesson to a specific person (a spouse, a child, a colleague)", "checklist": ["3 or 4 points a good explanation includes"], "model": "a model explanation of 60 to 110 words"},
  "key_points": ["5 to 8 one-sentence takeaways"],
  "scholar": "one sentence on when to ask a scholar, or an empty string",
  "exam": [{"q": "a question", "o": ["four options"], "a": 0, "why": "one or two sentences explaining the right answer", "level": 1}]
}`;
const RULES = `Requirements: 5 to 7 sections (about 1,300 to 2,000 words of teaching in all), building from the basics to the details, covering everything in the outline and going well beyond it; 1 to 3 pieces of evidence in each section that has evidence; 5 to 10 terms; 2 cases; 2 or 3 traps; exactly 10 exam questions: 3 at level 1 (recall), 4 at level 2 (understanding: why, what is the difference) and 3 at level 3 (application: a short new situation where the learner must decide what is right). Exam options must be plausible and similar in length; "a" is the 0-based index of the right option; vary its position.`;

// v1.55 the Nikah and Usrah Academies: the same full lesson, written for two spouses or a whole family studying it
// together, with a pause to talk at each part and a part for doing it together (roles, questions, an activity, what
// they agree to, and a du'a to close with).
const ACADEMY_WHO = {
  couple: `You are Simrah, a careful, learned and warm teacher of Islam for Muslims in Nigeria, writing ONE full lesson of the Nikah Academy: an online Islamic academy where a Muslim husband and wife study together, side by side, as one unit. They read the lesson together in one sitting, talk it over, and then each of them takes its exam. The lesson must truly teach: after it, both should understand the topic, know its evidence, and be able to live it in their marriage.
- Speak to both of them ("the two of you", "as a couple"). Be fair to both spouses and never take one side; where the duties of the husband and the wife differ, address each clearly and with equal respect.
- On intimacy and purity, state the rulings frankly and accurately, in modest and dignified words.`,
  family: `You are Simrah, a careful, learned and warm teacher of Islam for Muslims in Nigeria, writing ONE full lesson of the Usrah Academy: an online Islamic academy where a Muslim family (parents, children from about eight years old to teenagers, sometimes grandparents) study together as one unit. They read the lesson together in one sitting, talk it over, and then each member takes its exam. The lesson must truly teach: the parents learn it in depth, and the children understand its heart and can act on it.
- Speak to the whole family ("your family", "each of you"). Write the main teaching so that a twelve-year-old can follow it while adults still learn from it; explain harder points simply.
- Anything only the parents should hear (details of puberty, intimacy, abuse) goes in "parents_note", not in the sections.`,
};
const ACADEMY_RULES_TEXT = `- If a lesson touches harm, abuse or violence in the home, say plainly that Islam forbids it, that safety comes first, and that they should seek help from trusted elders, a scholar and the authorities (in Nigeria, the emergency number is 112).`;
const ACADEMY_SCHEMA = (circle) => `{
  "title": "the lesson title",
  "summary": "2 or 3 sentences: what this lesson teaches and why it matters for ${circle === "couple" ? "a marriage" : "a family"}",
  "objectives": ["3 to 5 outcomes, each starting with a verb"],
  "hook": "2 or 3 sentences: a real situation in ${circle === "couple" ? "a Nigerian Muslim couple's life" : "a Nigerian Muslim family's home"} where this knowledge matters",
  "predict": {"question": "one question they can reason about together before reading", "options": ["three options"], "answer": 0, "reveal": "1 or 2 sentences: the answer and why"},
  "sections": [{"h": "a clear heading", "body": "180 to 320 words that teach this part fully", "evidence": [{"ref": "Qur'an 30:21 or Sahih Muslim 1468", "text": "the meaning in English"}], "example": "a worked example from ${circle === "couple" ? "married" : "family"} life of 40 to 100 words, or an empty string", "pause": "one question for ${circle === "couple" ? "the two of them" : "the family"} to talk over together before going on"}],
  "terms": [{"term": "an Arabic or technical term used in the lesson", "definition": "its meaning in one plain sentence"}],
  "cases": [{"s": "a realistic situation of 2 or 3 sentences", "q": "the question about it", "o": ["three possible responses"], "a": 0, "why": "why that response is right"}],
  "traps": [{"myth": "a common misunderstanding", "truth": "the correct understanding, with its basis"}],
  "views": "where the schools differ (Maliki first), or an empty string",
  "practice": ["3 to 5 concrete things to do this week"],
  "teach_back": {"prompt": "ask them to explain the core of the lesson to ${circle === "couple" ? "each other, or to their children one day" : "someone outside the family, or a younger sibling"}", "checklist": ["3 or 4 points a good explanation includes"], "model": "a model explanation of 60 to 110 words"},
  "key_points": ["5 to 8 one-sentence takeaways"],
  "scholar": "one sentence on when to ask a scholar, or an empty string",
  "together": {
    "roles": ${circle === "couple" ? `{"husband": "2 to 4 sentences: what this lesson asks of the husband", "wife": "2 to 4 sentences: what this lesson asks of the wife"}` : `{"parents": "2 to 4 sentences: what this lesson asks of the parents", "children": "2 to 4 sentences: what it asks of the children", "elders": "1 or 2 sentences for grandparents or other elders at home"}`},
    "discuss": ["3 to 5 open questions to talk about together, honestly and kindly"],
    "activity": "one thing to do together this week, practical and specific",
    "agreement": ["2 to 4 short commitments, each starting with We will"],
    "dua": {"ar": "a du'a from the Qur'an or authentic Sunnah that fits the lesson, in Arabic", "en": "its meaning in English", "ref": "its source, e.g. Qur'an 25:74"}
  },${circle === "family" ? `
  "parents_note": "for the parents only: how to teach this to children of different ages, and anything sensitive; or an empty string",` : ""}
  "exam": [{"q": "a question", "o": ["four options"], "a": 0, "why": "one or two sentences explaining the right answer", "level": 1}]
}`;
function cleanTogether(t, circle) {
  if (!t || typeof t !== "object") return null;
  const roleKeys = circle === "couple" ? ["husband", "wife"] : ["parents", "children", "elders"];
  const roles = Object.fromEntries(roleKeys.map((k) => [k, clip(t.roles?.[k], 700)]).filter(([, v]) => v));
  const list = (x, n, m) => (Array.isArray(x) ? x : []).map((v) => clip(String(v ?? ""), m)).filter(Boolean).slice(0, n);
  const dua = t.dua && clip(t.dua.ar, 600) ? { ar: clip(t.dua.ar, 600), en: clip(t.dua.en, 600), ref: clip(t.dua.ref, 120) } : null;
  return { roles, discuss: list(t.discuss, 6, 300), activity: clip(t.activity, 600), agreement: list(t.agreement, 5, 200), dua };
}

function cleanDeep(r, src) {
  const choice = (x, n) => {
    const o = (Array.isArray(x?.o) ? x.o : x?.options || []).map((v) => clip(String(v ?? ""), 260)).filter(Boolean).slice(0, n);
    const a = Number(x?.a ?? x?.answer);
    return { o, a: Number.isInteger(a) && a >= 0 && a < o.length ? a : 0 };
  };
  const sections = (Array.isArray(r.sections) ? r.sections : []).map((s) => ({
    h: clip(s?.h, 120), t: clip(s?.body, 3200), ex: clip(s?.example, 900), ...(clip(s?.pause, 300) ? { pause: clip(s.pause, 300) } : {}),
    ev: (Array.isArray(s?.evidence) ? s.evidence : []).map((e) => ({ ref: clip(e?.ref, 160), text: clip(e?.text, 600) })).filter((e) => e.ref).slice(0, 4),
  })).filter((s) => s.h && words(s.t) >= 60).slice(0, 8);
  const exam = (Array.isArray(r.exam) ? r.exam : []).map((q) => ({ q: clip(q?.q, 500), ...choice(q, 4), why: clip(q?.why, 500), level: [1, 2, 3].includes(Number(q?.level)) ? Number(q.level) : 2 }))
    .filter((q) => q.q && q.o.length >= 3 && new Set(q.o).size === q.o.length).slice(0, 12);
  if (sections.length < 3 || exam.length < 6) throw new HttpError(502, "Simrah couldn't finish writing this lesson in full. Please try again in a moment.");
  const pr = r.predict && choice(r.predict, 4);
  const tb = r.teach_back || {};
  return {
    id: src.id, kind: src.kind, title: clip(r.title, 120) || src.title, summary: clip(r.summary, 700),
    objectives: (Array.isArray(r.objectives) ? r.objectives : []).map((x) => clip(String(x ?? ""), 240)).filter(Boolean).slice(0, 6),
    hook: clip(r.hook, 700),
    predict: pr && clip(r.predict.question, 400) && pr.o.length >= 2 ? { q: clip(r.predict.question, 400), o: pr.o, a: pr.a, why: clip(r.predict.reveal, 500) } : null,
    sections,
    terms: (Array.isArray(r.terms) ? r.terms : []).map((t) => ({ term: clip(t?.term, 80), def: clip(t?.definition, 300) })).filter((t) => t.term && t.def).slice(0, 12),
    cases: (Array.isArray(r.cases) ? r.cases : []).map((c) => ({ s: clip(c?.s, 700), q: clip(c?.q, 240) || "What should they do?", ...choice(c, 4), why: clip(c?.why, 600) })).filter((c) => c.s && c.o.length >= 2).slice(0, 3),
    traps: (Array.isArray(r.traps) ? r.traps : []).map((t) => ({ myth: clip(t?.myth, 300), truth: clip(t?.truth, 600) })).filter((t) => t.myth && t.truth).slice(0, 4),
    views: clip(r.views, 900),
    practice: (Array.isArray(r.practice) ? r.practice : []).map((x) => clip(String(x ?? ""), 240)).filter(Boolean).slice(0, 6),
    teach: clip(tb.prompt, 300) ? { prompt: clip(tb.prompt, 300), checklist: (Array.isArray(tb.checklist) ? tb.checklist : []).map((x) => clip(String(x ?? ""), 200)).filter(Boolean).slice(0, 5), model: clip(tb.model, 900) } : null,
    keyPoints: (Array.isArray(r.key_points) ? r.key_points : []).map((x) => clip(String(x ?? ""), 300)).filter(Boolean).slice(0, 8),
    scholar: clip(r.scholar, 400),
    ...(src.kind === "academy" ? { together: cleanTogether(r.together, src.circle), parentsNote: clip(r.parents_note, 900), circle: src.circle } : {}),
    exam,
  };
}

const writing = new Map();
async function writeDeep(user, src) {
  const s = src.kind === "library" ? src.subject : "";
  const academy = src.kind === "academy";
  const { data } = await completeJsonFull({
    system: academy ? `${ACADEMY_WHO[src.circle]}\n${SYSTEM.split("\n").slice(1).join("\n")}\n${ACADEMY_RULES_TEXT}` : SYSTEM, purpose: "deen", userId: user.id, maxTokens: 12000, timeoutMs: (config.ai.timeoutMs || 60_000) * 4,
    messages: [{ role: "user", parts: [{ text: [
      academy ? `Subject of the ${src.courseTitle}: ${src.subjectTitle}` : `Subject of Deen Academy: ${src.subjectTitle}`,
      `Course: ${src.courseTitle}`,
      `Lesson: "${src.title}"`,
      src.outline ? `The short version of this lesson covered (cover all of it, correct anything imprecise, and go much further):\n${src.outline}` : "",
      src.others.length ? `Other lessons of this course (don't repeat them; refer to them if needed): ${src.others.slice(0, 40).join("; ")}` : "",
      HOW[s] || "",
      `Write this lesson in full. ${RULES}${academy ? ` Every section has a "pause" question. The exam is taken by ${src.circle === "couple" ? "each spouse" : "each member of the family, children included"} on their own.` : ""}`,
      `Return ONLY a JSON object with exactly these keys:\n${academy ? ACADEMY_SCHEMA(src.circle) : SCHEMA}`,
    ].filter(Boolean).join("\n\n") }] }],
  });
  return cleanDeep(data || {}, src);
}

/** Writes (or rewrites) the full lesson and keeps it for everyone. One writing at a time per lesson. */
export function buildDeep(user, id, { rewrite = false } = {}) {
  ensure();
  const src = deepSource(id);
  if (!src) throw new HttpError(404, "That lesson isn't in Deen Academy.");
  if (user?.id && src.kind !== "academy") assertStageOpen(user, src.stage ?? stageOf(src.kind, src.subject));
  if (!rewrite && db.get("SELECT 1 FROM deen_deep WHERE id=?", id)) return Promise.resolve(readDeep(id));
  if (!writing.has(id)) {
    const p = writeDeep(user, src).then((lesson) => {
      db.run("INSERT INTO deen_deep (id, kind, faculty, content, words, by_user, created_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET content=excluded.content, words=excluded.words, by_user=excluded.by_user, created_at=excluded.created_at",
        id, src.kind, src.faculty, json(lesson), lesson.sections.reduce((n, x) => n + words(x.t) + words(x.ex), 0), user.id, now());
      failures.delete(id);
      return lesson;
    }).catch((e) => { failures.set(id, { at: Date.now(), error: e.message }); throw e; }).finally(() => writing.delete(id));
    writing.set(id, p);
  }
  return writing.get(id);
}
const failures = new Map();
const readDeep = (id) => { ensure(); return parse(db.get("SELECT content FROM deen_deep WHERE id=?", id)?.content, null); };
export const deepExists = (id) => { ensure(); return !!db.get("SELECT 1 FROM deen_deep WHERE id=?", id); };

/*
 * v1.54 a full lesson in Hausa, Yoruba or Fulfulde, with its exam: translated once per lesson and language and kept
 * for everyone, like the lesson itself. Only the teaching is translated: the Arabic (ayat, hadith, du'a, terms), the
 * references and the right answers stay exactly as they are.
 */
export const DEEN_LANGS = ["ha", "yo", "ff", "igl", "ig", "pcm", "fr"]; // the same list as DEEN_LANG_NAMES in public/js/talkLangs.js
const KEEP = new Set(["ref", "term", "id", "kind", "a", "level", "book"]);
/** The English lesson with every string the translation gave at the same place (anything missing stays English). */
function merge(en, tr) {
  if (Array.isArray(en)) return en.map((x, i) => merge(x, Array.isArray(tr) ? tr[i] : undefined));
  if (en && typeof en === "object") return Object.fromEntries(Object.entries(en).map(([k, v]) => [k, KEEP.has(k) ? v : merge(v, tr && typeof tr === "object" ? tr[k] : undefined)]));
  if (typeof en === "string") return typeof tr === "string" && tr.trim() ? clip(tr, Math.max(en.length * 3, 200)) : en;
  return en;
}
const translating = new Map(), langFailures = new Map();
const readLang = (id, lang) => { ensure(); return parse(db.get("SELECT content FROM deen_deep_lang WHERE id=? AND lang=?", id, lang)?.content, null); };
export const langExists = (id, lang) => { ensure(); return !!db.get("SELECT 1 FROM deen_deep_lang WHERE id=? AND lang=?", id, lang); };
export function translateDeep(user, id, lang) {
  ensure();
  const L = LESSON_LANGS[lang];
  if (!DEEN_LANGS.includes(lang) || !L) throw new HttpError(400, "Choose one of the languages shown.");
  const en = readDeep(id);
  if (!en) throw new HttpError(409, "The full lesson isn't written yet.");
  const key = `${id}|${lang}`;
  const have = readLang(id, lang);
  if (have) return Promise.resolve(have);
  if (!translating.has(key)) {
    const { id: _i, kind: _k, ...body } = en;
    const p = completeJsonFull({
      system: `You translate lessons of Deen Academy, an Islamic academy for adult Muslims in Nigeria, into ${L.name}. ${L.note}
- Translate the meaning faithfully and naturally, as a learned ${L.name}-speaking teacher would explain it to adults; never add, drop or change a ruling, a fact or a piece of evidence.
- Keep every word in Arabic script exactly as it is. Keep the names of Allah, the Prophet ﷺ, the Companions, scholars and books. Keep Islamic terms that ${L.name} speakers use as they are (e.g. salah, wudu, zakat, sunnah), adding a short ${L.name} meaning in brackets the first time where it helps.
- Do not translate the values of "ref" or "term". Keep every "a" and "level" number unchanged.
- Keep the JSON exactly the same shape: the same keys, the same arrays in the same order and the same lengths. Keep "- " list markers and blank lines between paragraphs.
Return ONLY the JSON.`,
      purpose: "language", userId: user.id, maxTokens: 16000, timeoutMs: (config.ai.timeoutMs || 60_000) * 4,
      messages: [{ role: "user", parts: [{ text: `Translate this lesson into ${L.name}:\n${JSON.stringify(body)}` }] }],
    }).then(({ data }) => {
      const out = { ...merge(body, data || {}), id, kind: en.kind, lang };
      const changed = out.sections.filter((x, i) => x.t !== en.sections[i].t).length;
      if (changed < Math.ceil(en.sections.length / 2)) throw new Error("The translation came back incomplete.");
      db.run("INSERT INTO deen_deep_lang (id, lang, content, by_user, created_at) VALUES (?,?,?,?,?) ON CONFLICT(id, lang) DO UPDATE SET content=excluded.content, by_user=excluded.by_user, created_at=excluded.created_at",
        id, lang, json(out), user.id, now());
      langFailures.delete(key);
      return out;
    }).catch((e) => { langFailures.set(key, { at: Date.now(), error: e.message }); throw e; }).finally(() => translating.delete(key));
    translating.set(key, p);
  }
  return translating.get(key);
}
/** For Build ahead: a lesson in a language (the lesson itself is written first if it isn't yet). */
export async function translateAhead(user, id, lang) {
  if (!deepExists(id)) await buildDeep(user, id);
  return translateDeep(user, id, lang);
}

/** The learner's best score on a lesson, wherever it is kept. */
function bestOf(user, src) {
  if (src.kind === "academy") return db.get("SELECT score FROM academy_scores WHERE user_id=? AND lesson_id=?", user.id, src.id)?.score ?? null;
  if (src.kind === "course" || src.kind === "custom") return parse(db.get("SELECT deen FROM users WHERE id=?", user.id)?.deen, {})?.learned?.[src.id] ?? null;
  return db.get("SELECT score FROM deen_knowledge_done WHERE user_id=? AND lesson_id=?", user.id, src.id)?.score ?? null;
}

/**
 * The full lesson for a learner: { status: "ready", lesson } (the exam's questions are not sent), or "writing" while
 * Simrah writes it (started now if no one has), "off" when it can't be written, with the short lesson to read meanwhile.
 */
export function deepLesson(user, id, { assertBudget, lang = "" } = {}) {
  ensure();
  const src = deepSource(id);
  if (!src) throw new HttpError(404, "That lesson isn't in Deen Academy.");
  if (src.kind !== "academy") assertStageOpen(user, src.stage ?? stageOf(src.kind, src.subject));
  const done = bestOf(user, src);
  const have = readDeep(id);
  // v1.54 in the learner's language: the translation when it's there, else it is started now (with the English to read).
  if (have && DEEN_LANGS.includes(lang)) {
    const tr = readLang(id, lang);
    if (tr) return { status: "ready", ...shown(tr, src, done) };
    const key = `${id}|${lang}`, fail = langFailures.get(key);
    if (translating.has(key)) return { status: "writing", translating: lang, done };
    const english = (why) => ({ status: "ready", ...shown(have, src, done), langNote: why });
    if (!aiEnabled()) return english("off");
    if (fail && Date.now() - fail.at < 120_000) return english("failed");
    if (!unlimited(user)) {
      const today = db.get("SELECT COUNT(*) AS n FROM deen_deep_lang WHERE by_user=? AND created_at>=?", user.id, new Date(Date.now() - 86_400_000).toISOString()).n;
      if (today >= NEW_PER_DAY) return english("later");
    }
    try { assertBudget?.(); } catch { return english("off"); }
    translateDeep(user, id, lang).catch(() => {});
    return { status: "writing", translating: lang, done };
  }
  if (have) return { status: "ready", ...shown(have, src, done) };
  if (writing.has(id)) return { status: "writing", done };
  if (!aiEnabled()) return { status: "off", done };
  const fail = failures.get(id);
  if (fail && Date.now() - fail.at < 120_000) return { status: "failed", done, error: "Simrah couldn't write the full lesson just now. Read the short version, and the full one will be tried again in a few minutes." };
  if (!unlimited(user)) {
    const today = db.get("SELECT COUNT(*) AS n FROM deen_deep WHERE by_user=? AND created_at>=?", user.id, new Date(Date.now() - 86_400_000).toISOString()).n;
    if (today >= NEW_PER_DAY) return { status: "later", done };
  }
  try { assertBudget?.(); } catch { return { status: "off", done }; }
  buildDeep(user, id).catch(() => {});
  return { status: "writing", done };
}

/**
 * v1.64 a full lesson for the phone to keep offline: what GET /api/deen/deep/:id answers, but only from what is already
 * written (never starts writing or translating). In the learner's language when that is ready, else English. Null when
 * the lesson isn't written yet.
 */
export function deepForOffline(user, id, lang = "") {
  ensure();
  const src = deepSource(id);
  const have = src && readDeep(id);
  if (!have) return null;
  const tr = DEEN_LANGS.includes(lang) ? readLang(id, lang) : null;
  return { status: "ready", ...shown(tr || have, src, bestOf(user, src)) };
}
/** Which of these lessons are written (one query for the lot). */
export function writtenOf(ids) {
  ensure();
  const have = new Set(db.all("SELECT id FROM deen_deep").map((r) => r.id));
  return ids.filter((id) => have.has(id));
}

/** What the learner's browser gets: the lesson without its exam's questions and answers. */
function shown(have, src, done) {
  const { exam, ...rest } = have;
  // The hadith it cites are checked against al-Bukhari and Muslim (when loaded) each time it is shown.
  const check = (e) => { let book = null; try { book = checkCitation(e.ref); } catch { /* not loaded */ } return book ? { ...e, book } : e; };
  return { done, pass: PASS, langs: DEEN_LANGS.map((c) => ({ code: c, name: LESSON_LANGS[c].name, ready: langExists(src.id, c) })),
    lesson: { ...rest, sections: rest.sections.map((x) => ({ ...x, ev: x.ev.map(check) })), surah: src.surah || null, examSize: exam.length } };
}

/** A fresh exam paper: every question, options shuffled; the answers stay here. v1.54 in the lesson's language. */
export function startDeepExam(user, id, { lang = "" } = {}) {
  ensure();
  const src = deepSource(id);
  if (!src) throw new HttpError(404, "That lesson isn't in Deen Academy.");
  if (src.kind !== "academy") assertStageOpen(user, src.stage ?? stageOf(src.kind, src.subject));
  const l = (DEEN_LANGS.includes(lang) && readLang(id, lang)) || readDeep(id);
  if (!l) throw new HttpError(409, "The full lesson isn't written yet.");
  const paper = shuffle(l.exam).map((q) => {
    const order = shuffle(q.o.map((_, i) => i));
    return { q: q.q, o: order.map((i) => q.o[i]), a: order.indexOf(q.a), why: q.why, level: q.level };
  });
  const sid = "dx_" + randomUUID();
  db.run("INSERT INTO deen_deep_exams (id, user_id, lesson_id, paper, created_at) VALUES (?,?,?,?,?)", sid, user.id, id, json(paper), now());
  return { id: sid, lesson: id, pass: PASS, questions: paper.map((q) => ({ q: q.q, o: q.o })) };
}

/** Marks a paper ({ answers: [index per question] }); a pass (or a better score) is saved to Deen Academy. */
export function submitDeepExam(user, sid, answers = []) {
  ensure();
  const row = db.get("SELECT * FROM deen_deep_exams WHERE id=? AND user_id=?", String(sid), user.id);
  if (!row) throw new HttpError(404, "That exam paper isn't there. Start the exam again.");
  if (row.submitted_at) throw new HttpError(409, "This paper has already been handed in. Start a fresh one to try again.");
  const paper = parse(row.paper, []);
  const picked = paper.map((_, i) => (Number.isInteger(Number(answers?.[i])) ? Number(answers[i]) : -1));
  const right = paper.filter((q, i) => picked[i] === q.a).length;
  const score = Math.round((right / paper.length) * 100);
  db.run("UPDATE deen_deep_exams SET score=?, submitted_at=? WHERE id=?", score, now(), row.id);
  const src = deepSource(row.lesson_id);
  if (src && src.kind !== "academy") assertStageOpen(user, src.stage ?? stageOf(src.kind, src.subject));
  let saved;
  // v1.55 an academy lesson: the member's best score is kept for the circle's diploma (checked by the caller).
  if (src.kind === "academy") {
    db.run("INSERT INTO academy_scores (user_id, lesson_id, score, at) VALUES (?,?,?,?) ON CONFLICT(user_id, lesson_id) DO UPDATE SET score=MAX(score, excluded.score), at=excluded.at", user.id, src.id, Math.max(1, score), now());
    saved = {};
  } else if (src.kind === "course") saved = saveLesson(user, src.id, Math.max(1, score));
  else {
    if (src.kind === "custom") { // v1.54 kept with the school's own lessons (users.deen.learned)
      const d = parse(db.get("SELECT deen FROM users WHERE id=?", user.id)?.deen, {}) || {};
      d.learned = d.learned && typeof d.learned === "object" ? d.learned : {};
      d.learned[src.id] = Math.max(d.learned[src.id] || 0, Math.max(1, score));
      db.run("UPDATE users SET deen=? WHERE id=?", json(d), user.id);
    } else markKnowledge(user, src.id, Math.max(1, score));
    const certificate = graduate(user);
    let program = null;
    try { program = schoolOverview(user); } catch { /* the score is saved */ }
    saved = { program, ...(certificate ? { certificate } : {}) };
  }
  return {
    score, right, n: paper.length, passed: score >= PASS, pass: PASS, best: bestOf(user, src),
    review: paper.map((q, i) => ({ q: q.q, o: q.o, a: q.a, picked: picked[i], why: q.why })),
    ...saved,
  };
}

/** For Build ahead: how many full lessons are written, subject by subject. */
export function deepState() {
  ensure();
  const have = new Set(db.all("SELECT id FROM deen_deep").map((r) => r.id));
  const tr = Object.fromEntries(DEEN_LANGS.map((c) => [c, new Set(db.all("SELECT id FROM deen_deep_lang WHERE lang=?", c).map((r) => r.id))]));
  const subjects = [...FACULTIES.map((f) => ({ id: f.id, name: f.title })), ...Object.values(ACADEMIES).flatMap((a) => a.subjects.map((x) => ({ id: x.id, name: `${a.name} · ${x.title}` })))];
  return subjects.map((f) => {
    const ls = deepLessons(f.id);
    return { id: f.id, name: f.name, total: ls.length, written: ls.filter((l) => have.has(l.id)).length,
      langs: Object.fromEntries(DEEN_LANGS.map((c) => [c, ls.filter((l) => tr[c].has(l.id)).length])) }; // v1.54 translations
  });
}
