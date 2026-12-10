import { aiEnabled } from "./config.js";
import { db, json, now, parse } from "./db.js";
import { completeJsonFull } from "./engine/ai.js";
import { HttpError } from "./http.js";
import { getSetting, putSetting } from "./settings.js";
import { unlimited } from "./access.js";
import { ALL_KNOWLEDGE, SUBJECTS, knowledgeById, subjectById } from "../public/js/deen/knowledge.js";
import { ACADEMY_AR_NAME, ACADEMY_CODE, ACADEMY_NAME } from "../public/js/deen/faculties.js";
import { PASS } from "../public/js/deen/exam.js";

/*
 * Deen Academy (أكاديمية الدِّين): enrolment and the Knowledge Library.
 *
 * Enrolment: each learner enrols once (including learners from older versions; what they had
 * already learned is kept). They choose how they will learn (on their own, as a couple, as a family; any or all),
 * where they are with their faith, their goals, what they want to improve, and their time. Each gets a student number.
 *
 * The Knowledge Library: 21 subjects covering every area of the deen (v1.48 part of the school's subjects). A lesson is
 * written by Simrah the first time anyone opens it, then kept and shared with everyone, so it costs once.
 */

/* ---------- enrolment ---------- */
export const PATHS = ["individual", "couple", "family"];
export const LEVELS = ["new", "basics", "practising", "studied"];
export const QURAN_LEVELS = ["none", "slow", "well", "memorising"];
export const PRAYER_LEVELS = ["working", "five", "sunnah"];
export const GOALS = ["prayer", "quran", "understand", "aqidah", "fiqh", "character", "heart", "family", "children", "money", "arabic", "seerah", "dawah"];
export const STRUGGLES = ["time", "consistency", "understanding", "arabic", "environment", "doubts", "teacher"];
export const MINUTES = [5, 10, 20, 30, 45];
export const TIMES = ["fajr", "morning", "afternoon", "maghrib", "night"];

const pick = (v, list, d) => (list.includes(v) ? v : d);
const some = (v, list) => [...new Set((Array.isArray(v) ? v : []).filter((x) => list.includes(x)))];
const clip = (v, n) => (typeof v === "string" ? v.trim().replace(/[ \t]+/g, " ").slice(0, n) : "");

const rawDeen = (user) => parse(db.get("SELECT deen FROM users WHERE id=?", user.id)?.deen, {}) || {};
/** The learner's enrolment, or null if they haven't enrolled yet. */
export function readEnrol(user) {
  const e = (user.deen !== undefined ? parse(user.deen, {}) || {} : rawDeen(user)).enrol;
  return e?.at ? e : null;
}

export function enrol(user, input = {}) {
  const paths = some(input.paths, PATHS);
  if (!paths.length) throw new HttpError(400, "Choose how you'll learn: on your own, as a couple, as a family, or more than one.");
  const goals = some(input.goals, GOALS);
  if (!goals.length) throw new HttpError(400, "Choose at least one thing you'd like to achieve.");
  const d = rawDeen(user);
  const was = d.enrol?.at ? d.enrol : null;
  let no = was?.no;
  if (!no) {
    const n = (Number(getSetting("deenStudentSeq", 0)) || 0) + 1;
    putSetting("deenStudentSeq", n);
    no = `${ACADEMY_CODE}-${new Date().getUTCFullYear()}-${String(n).padStart(5, "0")}`;
  }
  d.enrol = {
    at: was?.at || now(), updatedAt: now(), no, academyName: ACADEMY_NAME, academyArabicName: ACADEMY_AR_NAME,
    paths, goals,
    level: pick(input.level, LEVELS, "basics"), quran: pick(input.quran, QURAN_LEVELS, "slow"), prayer: pick(input.prayer, PRAYER_LEVELS, "five"),
    struggles: some(input.struggles, STRUGGLES), improve: clip(input.improve, 500), hope: clip(input.hope, 300),
    minutes: MINUTES.includes(Number(input.minutes)) ? Number(input.minutes) : 10, time: pick(input.time, TIMES, "morning"),
    lang: pick(input.lang, ["en", "ha", "both"], "en"), pledge: !!input.pledge,
    welcomed: was?.welcomed || null,
  };
  db.run("UPDATE users SET deen=? WHERE id=?", json(d), user.id);
  return { enrol: d.enrol, fresh: !was };
}
export function markWelcomed(user) {
  const d = rawDeen(user);
  if (!d.enrol?.at) throw new HttpError(409, "Enrol first.");
  d.enrol.welcomed = d.enrol.welcomed || now();
  db.run("UPDATE users SET deen=? WHERE id=?", json(d), user.id);
  return d.enrol;
}
export const enrolStats = () => ({
  enrolled: db.get("SELECT COUNT(*) AS n FROM users WHERE deen LIKE '%\"enrol\":{\"at\"%'")?.n || 0,
  knowledgeReady: db.get("SELECT COUNT(*) AS n FROM deen_knowledge")?.n || 0,
  knowledgeTotal: ALL_KNOWLEDGE.length,
  knowledgeDone: db.get("SELECT COUNT(*) AS n FROM deen_knowledge_done")?.n || 0,
});

/** Rename saved academy records once while preserving enrolment dates, learner progress and certificate IDs. */
export function migrateAcademyBrand() {
  const version = "deen-academy-3";
  if (getSetting("deenAcademyBrandVersion", "") === version) return;
  try {
    db.exec("BEGIN IMMEDIATE");
    for (const row of db.all("SELECT id, deen FROM users WHERE deen IS NOT NULL AND deen<>''")) {
      const d = parse(row.deen, {}) || {};
      const e = d.enrol;
      if (!e || typeof e !== "object") continue;
      const nextNo = typeof e.no === "string" ? e.no.replace(/^(?:DS|BIA)-/i, `${ACADEMY_CODE}-`) : e.no;
      if (e.academyName !== ACADEMY_NAME || e.academyArabicName !== ACADEMY_AR_NAME || nextNo !== e.no) {
        e.academyName = ACADEMY_NAME;
        e.academyArabicName = ACADEMY_AR_NAME;
        if (nextNo) e.no = nextNo;
        db.run("UPDATE users SET deen=? WHERE id=?", json(d), row.id);
      }
    }
    for (const row of db.all("SELECT id, title FROM certificates WHERE kind='deen'")) {
      if (/deen\s+(?:school|academy)|bayān institute|bayan institute/i.test(String(row.title || ""))) db.run("UPDATE certificates SET title=? WHERE id=?", ACADEMY_NAME, row.id);
    }
    const designs = getSetting("certDesign", {}) || {};
    if (designs.deen && typeof designs.deen === "object") {
      let changed = false;
      for (const key of ["kicker", "presented", "body", "signName", "signRole", "note"]) {
        if (typeof designs.deen[key] !== "string") continue;
        const next = designs.deen[key]
          .replace(/(?:the\s+)?deen\s+school/gi, ACADEMY_NAME)
          .replace(/bayān institute(?: of islamic learning)?/gi, ACADEMY_NAME)
          .replace(/bayan institute(?: of islamic learning)?/gi, ACADEMY_NAME);
        if (next !== designs.deen[key]) { designs.deen[key] = next; changed = true; }
      }
      if (changed) putSetting("certDesign", designs);
    }
    putSetting("deenAcademyBrandVersion", version);
    db.exec("COMMIT");
  } catch (e) {
    try { db.exec("ROLLBACK"); } catch { /* the transaction may already have ended */ }
    console.error("[academy-brand-migration]", e.message || e);
  }
}

migrateAcademyBrand();

/* ---------- the Knowledge Library ---------- */
/** How many Knowledge Library lessons this learner has finished, for the Deen Academy card. */
export const knowledgeCount = (user) => ({ done: db.get("SELECT COUNT(*) AS n FROM deen_knowledge_done WHERE user_id=? AND score>=?", user.id, PASS)?.n || 0, total: ALL_KNOWLEDGE.length });
const NEW_PER_DAY = 10; // lessons a learner may be the first to open in a day (others are already written and free)

export function knowledgeOverview(user) {
  const ready = new Set(db.all("SELECT id FROM deen_knowledge").map((r) => r.id));
  const done = Object.fromEntries(db.all("SELECT lesson_id, score FROM deen_knowledge_done WHERE user_id=?", user.id).map((r) => [r.lesson_id, r.score]));
  return {
    ai: aiEnabled(),
    subjects: SUBJECTS.map((s) => ({ ...s, lessons: s.lessons.map((l) => ({ id: l.id, title: l.title, ready: ready.has(l.id), done: done[l.id] ?? null })) })),
    done: Object.values(done).filter((x) => x >= PASS).length, total: ALL_KNOWLEDGE.length, pass: PASS,
  };
}

const SYSTEM = `You are Simrah, a warm and careful teacher of Islam for Muslims in Nigeria, writing one short lesson for Deen Academy's Knowledge Library.
- Teach mainstream Sunni Islam (Ahl as-Sunnah wal-Jama'ah) from the Qur'an, the authentic Sunnah and the classical scholars.
- In fiqh, give the Maliki position first (the school most followed in northern Nigeria and West Africa), and briefly name where the other three schools differ. Never call a valid view of the four schools wrong.
- Cite evidence precisely: Qur'an by surah and ayah (e.g. Qur'an 2:255) and hadith by collection and number where you are sure (e.g. Sahih Muslim 2699, Muwatta Malik). Never invent a reference; if unsure, name the book without a number.
- Be gentle, encouraging and practical, for a busy learner on a phone. Many learners are adults: write for grown-ups, respectful and mature, never childish. Plain English, short sentences, Arabic terms explained the first time. Use ﷺ after the Prophet's name.
- Where a matter is personal or disputed (for example a specific case of divorce, inheritance shares in a real estate, or a health question), give the general rule and advise asking a qualified scholar.
- Never mock or attack other Muslims, other faiths or anyone; stay respectful and calm on sensitive subjects.
- Plain text inside JSON strings: no markdown.`;

const SCHEMA = `{"title": "the lesson title", "minutes": 5, "intro": "one or two sentences: why this matters", "cards": [{"h": "a short heading", "t": "60 to 120 words of teaching"}], "evidence": [{"ref": "Qur'an 2:255 or Sahih al-Bukhari 1", "text": "the meaning in English, briefly"}], "practice": ["2 to 4 things to do this week"], "views": "one or two sentences on where the schools differ (Maliki first), or an empty string", "quiz": [{"q": "a question", "o": ["four options"], "a": 0, "why": "one sentence explaining the right answer"}], "case": {"s": "a short real-life situation (2 or 3 sentences) an adult Muslim might face at work, at home, with money or in worship, where this lesson decides what to do", "q": "the question about it", "o": ["three possible responses"], "a": 0, "why": "one or two sentences on why that response is right, from the lesson"}, "scholar": "one sentence on when to ask a scholar, or an empty string"}`;

// v1.52 a case to think through, shown in the lesson before the evidence (lessons written before 1.52 have none).
const cleanCase = (c) => {
  const o = (Array.isArray(c?.o) ? c.o : []).map((x) => clip(String(x ?? ""), 240)).filter(Boolean).slice(0, 4);
  const a = Number(c?.a);
  const s = clip(c?.s, 600);
  return s && o.length >= 2 ? { s, q: clip(c?.q, 200) || "What should they do?", o, a: Number.isInteger(a) && a >= 0 && a < o.length ? a : 0, why: clip(c?.why, 500) } : null;
};
const writing = new Map(); // lesson id → the promise of it being written (so two learners don't pay twice)
const cleanLesson = (r, l) => {
  const cards = (Array.isArray(r.cards) ? r.cards : []).map((c) => ({ h: clip(c?.h, 90), t: clip(c?.t, 900) })).filter((c) => c.h && c.t).slice(0, 8);
  const quiz = (Array.isArray(r.quiz) ? r.quiz : []).map((q) => {
    const o = (Array.isArray(q?.o) ? q.o : []).map((x) => clip(String(x ?? ""), 200)).filter(Boolean).slice(0, 4);
    const a = Number(q?.a);
    return { q: clip(q?.q, 300), o, a: Number.isInteger(a) && a >= 0 && a < o.length ? a : 0, why: clip(q?.why, 400) };
  }).filter((q) => q.q && q.o.length >= 2).slice(0, 4);
  if (cards.length < 2 || !quiz.length) throw new HttpError(502, "Simrah couldn't finish writing this lesson. Please try again in a moment.");
  return {
    id: l.id, subject: l.subject, title: l.title, mins: Math.max(3, Math.min(15, Math.round(Number(r.minutes) || 5))), intro: clip(r.intro, 400), cards,
    evidence: (Array.isArray(r.evidence) ? r.evidence : []).map((e) => ({ ref: clip(e?.ref, 160), text: clip(e?.text, 500) })).filter((e) => e.ref).slice(0, 6),
    practice: (Array.isArray(r.practice) ? r.practice : []).map((x) => clip(String(x ?? ""), 240)).filter(Boolean).slice(0, 5),
    views: clip(r.views, 600), quiz, scholar: clip(r.scholar, 400), case: cleanCase(r.case),
  };
};

// v1.51 how to write the Qur'an subjects of the academy.
export const HOW = {
  tafsir: `This is a tafsir lesson. Start with when and why the surah was revealed (Makki or Madani, and the reason for revelation where it is known), then go through the surah passage by passage in order, giving the meaning of each passage with its ayah numbers in the heading (for example "Ayahs 1 to 14: the Day the sun is folded up"), from the classical tafsirs (Ibn Kathir, at-Tabari, al-Qurtubi, al-Jalalayn) and the authentic hadith about it. End with the lessons for our lives. Evidence: the key ayahs (e.g. Qur'an 81:1-3) with their meaning in English, and any hadith on the surah's virtue only if authentic. Quiz on what the surah says and teaches.`,
  tajweed: `This is a tajweed lesson. Explain the rule simply, then how to pronounce it, with examples from the Qur'an written in Arabic script with a transliteration and the surah and ayah (e.g. مِن رَّبِّهِم min-rabbihim, Qur'an 2:5). Teach it in the reading of Warsh 'an Nafi' (most read in Nigeria and West Africa) and say where Hafs 'an 'Asim differs. Give the common mistakes and how to practise, and remind that tajweed is learned by reciting to a teacher. Quiz on the rule and on recognising it in examples.`,
};

async function write(user, l) {
  const s = subjectById(l.subject);
  const { data } = await completeJsonFull({
    system: SYSTEM, purpose: "deen", userId: user.id, maxTokens: l.subject === "tafsir" ? 5000 : 3500,
    messages: [{ role: "user", parts: [{ text: `Subject: ${s.title} (${s.blurb})\nLesson: "${l.title}"\nOther lessons in this subject (don't repeat them): ${s.lessons.filter((x) => x.id !== l.id).map((x) => x.title).join("; ")}\n\n${HOW[l.subject] ? `${HOW[l.subject]}\n\n` : ""}Write this lesson: ${l.subject === "tafsir" ? "5 to 8" : "4 to 6"} cards, 2 to 5 pieces of evidence, and 3 quiz questions with four options each, and one case.\n\nReturn ONLY a JSON object with exactly these keys:\n${SCHEMA}` }] }],
  });
  return cleanLesson(data || {}, l);
}

/** One lesson: the shared copy, or written now if this learner is the first to open it. */
export async function knowledgeLesson(user, id, { assertBudget, rewrite = false } = {}) {
  const l = knowledgeById(id);
  if (!l) throw new HttpError(404, "That lesson isn't in the Knowledge Library.");
  const done = db.get("SELECT score FROM deen_knowledge_done WHERE user_id=? AND lesson_id=?", user.id, id)?.score ?? null;
  const have = rewrite ? null : db.get("SELECT content FROM deen_knowledge WHERE id=?", id);
  if (have) return { lesson: { ...parse(have.content, null), surah: l.surah || null }, done };
  if (!aiEnabled()) throw new HttpError(400, "This lesson hasn't been written yet, and the AI that writes it isn't switched on. Please try again later.");
  if (!writing.has(id)) {
    if (!rewrite && !unlimited(user)) {
      const today = db.get("SELECT COUNT(*) AS n FROM deen_knowledge WHERE by_user=? AND created_at>=?", user.id, new Date(Date.now() - 86_400_000).toISOString()).n;
      if (today >= NEW_PER_DAY) throw new HttpError(429, "You've opened plenty of brand-new lessons today. Try the ones already written (they have a tick of readiness), and this one tomorrow.");
    }
    assertBudget?.();
    writing.set(id, write(user, l).then((lesson) => {
      db.run("INSERT INTO deen_knowledge (id, subject, content, created_at, by_user) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET content=excluded.content, created_at=excluded.created_at, by_user=excluded.by_user",
        id, l.subject, json(lesson), now(), user.id);
      return lesson;
    }).finally(() => writing.delete(id)));
  }
  try { return { lesson: { ...(await writing.get(id)), surah: l.surah || null }, done, fresh: true }; } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(e.status === 429 ? 429 : 502, "Simrah couldn't write this lesson just now. Please try again in a moment.", { detail: e.message });
  }
}

export function markKnowledge(user, id, score) {
  if (!knowledgeById(id)) throw new HttpError(404, "That lesson isn't in the Knowledge Library.");
  const pct = Math.max(1, Math.min(100, Math.round(Number(score) || 0)));
  db.run("INSERT INTO deen_knowledge_done (user_id, lesson_id, score, at) VALUES (?,?,?,?) ON CONFLICT(user_id, lesson_id) DO UPDATE SET score=MAX(score, excluded.score), at=excluded.at", user.id, id, pct, now());
  const n = db.get("SELECT COUNT(*) AS n FROM deen_knowledge_done WHERE user_id=? AND score>=?", user.id, PASS).n;
  return { done: n, total: ALL_KNOWLEDGE.length, score: pct, passed: pct >= PASS };
}
