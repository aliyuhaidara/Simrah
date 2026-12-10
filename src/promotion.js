import { randomUUID } from "node:crypto";
import { unlimited } from "./access.js";
import { aiEnabled } from "./config.js";
import { db, json, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { GRADES, PAPERS, SECTORS, SERVICES, paperById, serviceById } from "./data/promotion.js";
import { PROMO, cachedCount, existingCourse, promoSubject, syllabusFor } from "./school.js";
import { cleanProfile, readProfile } from "./engine/profile.js";
import { completeJsonFull } from "./engine/ai.js";
import { spend } from "./future.js";
import { assertPromoAllowance, promoPapersLeft } from "./plans.js";
import { enqueueSyllabus } from "./pipeline.js";

/*
 * v1.27 promotion exam prep for working learners: the learner picks their service or employer type (public sector,
 * health, education, the uniformed services, the private sector or NGOs), their grade or rank now and the one they
 * are going for, and the exam date. Simrah then gives them:
 *   - the papers that promotion exercise covers, each a course of lessons (built like a school subject: written by
 *     the AI once per topic and shared, see syllabusFor in school.js) with its own mock exam;
 *   - a full computer-based mock drawn from all their papers, on the clock, marked paper by paper;
 *   - interview board practice and memo, letter, minutes, report and essay practice, marked by Simrah;
 *   - a countdown with how many lessons a day keep them on track, and a readiness score.
 */

const MOCK_MAX = 60;      // questions in a full mock
const MOCK_MIN = 20;      // fewest questions a full mock can have
const MOCK_PER_DAY = 3;
const MOCK_PASS = 0.5;
const MAX_NEW_PER_DAY = 8; // papers started in a day (copies of shared lessons are quick; new ones cost AI)

const text = (v, max) => (typeof v === "string" ? v.trim().replace(/[ \t]+/g, " ").slice(0, max) : "");
const list = (v, n, fn) => (Array.isArray(v) ? v : []).map(fn).filter(Boolean).slice(0, n);
const str = (n) => (x) => text(x, n) || null;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));
const daysTo = (date) => (date ? Math.ceil((Date.parse(date + "T23:59:59Z") - Date.now()) / 86_400_000) : null);

export const promoSetup = (user) => readProfile(user).promotion || null;

/** Saves the learner's service, grades and exam date on their profile. */
export function savePromoSetup(user, input = {}) {
  if (!serviceById(input.service)) throw new HttpError(400, "Choose where you work.");
  const prev = readProfile(user);
  const p = cleanProfile({ promotion: input }, prev);
  db.run("UPDATE users SET profile=? WHERE id=?", json(p), user.id);
  user.profile = json(p);
  return p.promotion;
}

/** The learner's promotion papers (courses with track "promo"), keyed by paper id. */
function myPapers(userId) {
  const out = new Map();
  for (const p of db.all("SELECT id, title, status, syllabus FROM packs WHERE user_id=? AND syllabus LIKE '%\"track\":\"promo\"%' ORDER BY created_at", userId)) {
    const s = parse(p.syllabus, {}) || {};
    const paper = String(s.subject || "").replace(/^promo-/, "");
    if (!paperById(paper) || out.has(paper)) continue;
    const total = db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0", p.id).n;
    const learned = db.get("SELECT COUNT(*) AS n FROM topic_progress tp JOIN topics t ON t.id=tp.topic_id WHERE tp.user_id=? AND tp.pack_id=? AND t.skipped=0 AND tp.learned_at IS NOT NULL", userId, p.id).n;
    const best = db.get("SELECT score, total FROM cert_attempts WHERE user_id=? AND pack_id=? AND finished_at IS NOT NULL ORDER BY (score * 1.0 / total) DESC LIMIT 1", userId, p.id);
    out.set(paper, { packId: p.id, status: p.status, lessons: total, planned: s.count || total, learned, mock: best ? Math.round((best.score / best.total) * 100) : null });
  }
  return out;
}

const paperCard = (p, mine) => ({ id: p.id, name: p.name, emoji: p.emoji, blurb: p.blurb, topics: p.topics.length, ready: cachedCount(promoSubject(p.id)), course: mine.get(p.id) || null });

/** Everything the promotion page shows. */
export function promoOverview(user) {
  const setup = promoSetup(user);
  const service = setup && serviceById(setup.service);
  const mine = myPapers(user.id);
  const papers = service ? service.papers.map((id) => paperCard(paperById(id), mine)) : [];
  const extra = PAPERS.filter((p) => !service?.papers.includes(p.id)).map((p) => paperCard(p, mine));
  // Readiness: half for lessons learned, half for the best mock in each paper, across the service's papers.
  const parts = papers.map((p) => {
    const c = p.course;
    const lessons = c ? c.learned / Math.max(1, c.planned) : 0;
    return 0.5 * Math.min(1, lessons) + 0.5 * ((c?.mock ?? 0) / 100);
  });
  const byPaper = parts.length ? (parts.reduce((a, b) => a + b, 0) / parts.length) * 100 : 0;
  const left = papers.reduce((n, p) => n + Math.max(0, (p.course ? p.course.planned - p.course.learned : p.topics)), 0);
  const days = daysTo(setup?.date);
  const mocks = db.all("SELECT id, score, total, passed, started_at, finished_at FROM promo_mocks WHERE user_id=? ORDER BY started_at DESC LIMIT 6", user.id);
  // The latest full mock counts for 40%, once there is one: it is the closest thing to the real exam.
  const last = mocks.find((m) => m.finished_at);
  const readiness = Math.round(last ? 0.6 * byPaper + 0.4 * ((last.score / last.total) * 100) : byPaper);
  const open = mocks.find((m) => !m.finished_at && Date.now() - Date.parse(m.started_at) < 3 * 3_600_000);
  const today = db.get("SELECT COUNT(*) AS n FROM promo_mocks WHERE user_id=? AND started_at>=?", user.id, new Date(Date.now() - 86_400_000).toISOString()).n;
  const pool = mockPool(user.id).length;
  return {
    setup, service: service || null,
    sectors: SECTORS.map(([id, name]) => ({ id, name })),
    services: SERVICES.map(({ id, sector, name, short, rankOptions, organizations, rankNote }) => ({ id, sector, name, short, rankOptions, organizations, rankNote: rankNote || "" })),
    grades: GRADES,
    papers, extra,
    plan: { days, lessonsLeft: left, perDay: days && days > 0 ? Math.ceil(left / days) : null, readiness },
    mock: {
      canStart: pool >= MOCK_MIN && (today < MOCK_PER_DAY || unlimited(user)), pool, size: Math.min(MOCK_MAX, pool), needs: MOCK_MIN, triesLeft: Math.max(0, MOCK_PER_DAY - today), open: open?.id || null,
      history: mocks.filter((m) => m.finished_at).map((m) => ({ id: m.id, percent: Math.round((m.score / m.total) * 100), passed: !!m.passed, at: m.finished_at })),
    },
    papersLeft: promoPapersLeft(user) === Infinity ? null : promoPapersLeft(user),
    ai: aiEnabled(),
  };
}

/** Starts (or opens) one paper as a course. Lessons another learner already has are copied at no AI cost. */
export function startPaper(user, paperId, { assertBudget } = {}) {
  const p = paperById(paperId);
  if (!p) throw new HttpError(404, "That paper isn't listed.");
  const subject = promoSubject(p.id);
  const have = existingCourse(user.id, subject, PROMO);
  if (have) return { packId: have, already: true };
  const plan = syllabusFor(subject, PROMO);
  if (!unlimited(user)) {
    assertPromoAllowance(user);
    const today = db.get("SELECT COUNT(*) AS n FROM packs WHERE user_id=? AND syllabus LIKE '%\"track\":\"promo\"%' AND created_at>=?", user.id, new Date(Date.now() - 86_400_000).toISOString()).n;
    if (today >= MAX_NEW_PER_DAY) throw new HttpError(429, "That's plenty of new papers for one day. Start on the lessons you have, and add more tomorrow.");
  }
  const ready = cachedCount(subject);
  if (ready < plan.topics.length) {
    if (!aiEnabled()) throw new HttpError(400, "Promotion lessons are written by the AI tutor, which isn't switched on yet. Please try again later.");
    assertBudget?.();
  }
  const id = "p_" + randomUUID();
  const color = db.get("SELECT COUNT(*) AS n FROM packs WHERE user_id=?", user.id).n % 6;
  db.run("INSERT INTO packs (id, user_id, title, status, color, syllabus, created_at, updated_at) VALUES (?,?,?,'processing',?,?,?,?)",
    id, user.id, plan.title, color, json({ subject, track: PROMO, cls: null, count: plan.topics.length }), now(), now());
  enqueueSyllabus(id, user.id);
  return { packId: id, already: false, lessons: plan.topics.length };
}

/* ---------- the full computer-based mock ---------- */

/** Objective questions from every promotion paper the learner has, with the paper each comes from. */
function mockPool(userId) {
  return db.all(`SELECT q.id, q.pack_id, q.type, q.prompt, q.options, q.answer FROM questions q JOIN packs p ON p.id=q.pack_id
    WHERE p.user_id=? AND p.syllabus LIKE '%"track":"promo"%' AND q.type IN ('mcq','tf')`, userId)
    .map((q) => ({ ...q, options: parse(q.options, []) }))
    .filter((q) => Array.isArray(q.options) && q.options.length >= 2 && Number.isInteger(Number(q.answer)) && Number(q.answer) < q.options.length);
}
const shuffle = (a) => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
const paperOf = (title) => String(title || "").replace(/ · Promotion exam prep$/, "");

/** Starts a full mock (or reopens one in progress): questions spread evenly over the papers, one minute each. */
export function startMock(user) {
  const open = db.get("SELECT id FROM promo_mocks WHERE user_id=? AND finished_at IS NULL AND started_at>=? ORDER BY started_at DESC LIMIT 1", user.id, new Date(Date.now() - 3 * 3_600_000).toISOString());
  if (open) return mockPaper(user, open.id);
  const pool = mockPool(user.id);
  if (pool.length < MOCK_MIN) throw new HttpError(409, `A full mock needs at least ${MOCK_MIN} questions from your papers. Start your papers and learn a few lessons first.`);
  const tries = db.get("SELECT COUNT(*) AS n FROM promo_mocks WHERE user_id=? AND started_at>=?", user.id, new Date(Date.now() - 86_400_000).toISOString()).n;
  if (tries >= MOCK_PER_DAY && !unlimited(user)) throw new HttpError(429, `That's ${MOCK_PER_DAY} full mocks today. Revise the papers you found hard and try again tomorrow.`);
  const byPaper = new Map();
  for (const q of shuffle(pool)) (byPaper.get(q.pack_id) || byPaper.set(q.pack_id, []).get(q.pack_id)).push(q);
  const lists = shuffle([...byPaper.values()]);
  const picked = [];
  const size = Math.min(MOCK_MAX, pool.length);
  while (picked.length < size && lists.some((l) => l.length)) for (const l of lists) if (l.length && picked.length < size) picked.push(l.shift());
  const id = "pm_" + randomUUID();
  db.run("INSERT INTO promo_mocks (id, user_id, questions, total, minutes, started_at) VALUES (?,?,?,?,?,?)", id, user.id, json(shuffle(picked).map((q) => q.id)), picked.length, picked.length, now());
  return mockPaper(user, id);
}

export function mockPaper(user, id) {
  const m = db.get("SELECT * FROM promo_mocks WHERE id=? AND user_id=?", id, user.id);
  if (!m) throw new HttpError(404, "Mock not found.");
  if (m.finished_at) throw new HttpError(409, "This mock was already handed in.");
  const ids = parse(m.questions, []);
  const rows = new Map(db.all(`SELECT q.id, q.type, q.prompt, q.options, p.title FROM questions q JOIN packs p ON p.id=q.pack_id WHERE q.id IN (${ids.map(() => "?").join(",")})`, ...ids).map((q) => [q.id, q]));
  return {
    id: m.id, total: m.total, minutes: m.minutes, passMark: Math.round(MOCK_PASS * 100), startedAt: m.started_at,
    endsAt: new Date(Date.parse(m.started_at) + m.minutes * 60_000).toISOString(),
    questions: ids.map((q) => rows.get(q)).filter(Boolean).map((q) => ({ id: q.id, type: q.type, prompt: q.prompt, options: parse(q.options, []), paper: paperOf(q.title) })),
  };
}

/** Marks a full mock: the score, each paper's score, every question with the right answer, and what to revise. */
export function submitMock(user, id, answers = {}) {
  const m = db.get("SELECT * FROM promo_mocks WHERE id=? AND user_id=?", id, user.id);
  if (!m) throw new HttpError(404, "Mock not found.");
  if (m.finished_at) throw new HttpError(409, "This mock was already handed in.");
  const ids = parse(m.questions, []);
  const rows = new Map(db.all(`SELECT q.*, p.title AS pack_title FROM questions q JOIN packs p ON p.id=q.pack_id WHERE q.id IN (${ids.map(() => "?").join(",")})`, ...ids).map((q) => [q.id, q]));
  // Answers after the time ran out (with a little grace for a slow connection) don't count.
  const late = Date.now() > Date.parse(m.started_at) + (m.minutes + 2) * 60_000;
  const results = ids.map((q) => rows.get(q)).filter(Boolean).map((q) => {
    const given = late ? null : answers?.[q.id] ?? null;
    const correct = given !== null && given !== undefined && String(given) === String(q.answer);
    return { id: q.id, paper: paperOf(q.pack_title), packId: q.pack_id, topicId: q.topic_id, prompt: q.prompt, options: parse(q.options, []), answer: Number(q.answer), given, correct, explanation: q.explanation || "" };
  });
  const score = results.filter((r) => r.correct).length;
  const passed = score >= Math.ceil(m.total * MOCK_PASS);
  db.run("UPDATE promo_mocks SET score=?, passed=?, answers=?, finished_at=? WHERE id=?", score, passed ? 1 : 0, json(answers || {}), now(), m.id);
  const papers = new Map();
  for (const r of results) { const x = papers.get(r.paper) || papers.set(r.paper, { name: r.paper, packId: r.packId, score: 0, total: 0 }).get(r.paper); x.total++; if (r.correct) x.score++; }
  const weak = new Map();
  for (const r of results) if (!r.correct) weak.set(r.topicId, (weak.get(r.topicId) || 0) + 1);
  const titles = new Map(weak.size ? db.all(`SELECT id, title, pack_id FROM topics WHERE id IN (${[...weak.keys()].map(() => "?").join(",")})`, ...weak.keys()).map((t) => [t.id, t]) : []);
  return {
    score, total: m.total, percent: Math.round((score / m.total) * 100), passed, passMark: Math.round(MOCK_PASS * 100), late,
    papers: [...papers.values()].map((x) => ({ ...x, percent: Math.round((x.score / x.total) * 100) })).sort((a, b) => a.percent - b.percent),
    revise: [...weak.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([tid, n]) => ({ id: tid, packId: titles.get(tid)?.pack_id || null, title: titles.get(tid)?.title || "", missed: n })).filter((x) => x.title),
    results: results.map(({ packId, topicId, ...r }) => r),
  };
}

/* ---------- interview board and writing practice ---------- */

const COACH = `You are Simrah, a senior Nigerian public servant, HR leader and examiner who has sat on many promotion boards: in the federal and state civil service, local government, hospitals, schools, the uniformed services, banks, private companies and NGOs. You coach working Nigerians for promotion exams and interviews. Be frank, warm and specific. Use the right terms for their service (grade levels, ranks, cadres, the Public Service Rules, the Financial Regulations, circulars, APER, conditions of service) and for companies and NGOs (competencies, appraisals, KPIs, donors). Never invent a rule number, a section or a figure you are not sure of: name the document and tell them to check the current edition. British spelling. Plain text inside JSON strings.`;

function who(user) {
  const p = readProfile(user);
  const x = p.promotion || {};
  const s = serviceById(x.service);
  if (!s) throw new HttpError(400, "Tell Simrah where you work first.");
  const job = [p.jobTitle, x.employer || p.employer].filter(Boolean).join(" at ");
  return { service: s, line: `${job ? `${job}, ` : ""}in ${s.name} (${s.short})${x.from || x.to ? `, going from ${x.from || "their present grade"} to ${x.to || "the next grade"}` : ""}. The promotion exercise: ${s.board}.` };
}

async function ask(user, prompt, schema, maxTokens = 4000) {
  const { data } = await completeJsonFull({
    system: COACH, purpose: "promotion", userId: user.id, maxTokens,
    messages: [{ role: "user", parts: [{ text: `${prompt}\n\nReturn ONLY a JSON object with exactly these keys:\n${schema}` }] }],
  });
  return data || {};
}

/** The interview board: eight likely questions, or a score and a better answer for one of them. */
export async function boardPractice(user, input = {}, { assertBudget } = {}) {
  const w = who(user);
  const question = text(input.question, 600);
  const answer = text(input.answer, 3000);
  if (!aiEnabled()) throw new HttpError(400, "The AI coach isn't switched on yet.");
  assertBudget?.();
  spend(user);
  if (!answer) {
    const r = await ask(user, `List the questions a promotion interview board is most likely to ask this candidate: ${w.line}${input.focus ? `\nThey want to practise: ${text(input.focus, 200)}` : ""}\nMix questions on their schedule of duties, the rules of their service, leadership and handling staff, current affairs and a situation they must handle.`,
      `{"questions": [{"q": "the question as the board would ask it", "why": "what the board is really testing", "tip": "how to answer it well"}]}\nExactly 8 questions.`);
    return { questions: list(r.questions, 8, (x) => (text(x?.q, 400) ? { q: text(x.q, 400), why: text(x.why, 300), tip: text(x.tip, 300) } : null)) };
  }
  if (!question) throw new HttpError(400, "Choose the question you're answering.");
  const r = await ask(user, `Promotion interview practice for: ${w.line}\nThe board asked: ${question}\nThe candidate answered:\n${answer}\nScore it as a strict but fair board member would, then show a better answer in their voice.`,
    `{"score": 6, "verdict": "one or two sentences", "good": ["what worked"], "improve": ["what to change"], "betterAnswer": "a stronger answer, 120–220 words", "bodyLanguage": "one tip on delivery before a board"}\nscore is 0–10.`);
  return { score: clamp(r.score, 0, 10), verdict: text(r.verdict, 400), good: list(r.good, 5, str(300)), improve: list(r.improve, 5, str(300)), better: text(r.betterAnswer, 2500), delivery: text(r.bodyLanguage, 300) };
}

export const WRITING = [
  ["memo", "Internal memo"], ["letter", "Official letter"], ["minutes", "Minutes of a meeting"], ["report", "Report"], ["brief", "Brief for your boss"], ["essay", "Promotion exam essay"],
];

/** Writing practice: a task set for their service and grade, or the learner's answer marked out of 20. */
export async function writingPractice(user, input = {}, { assertBudget } = {}) {
  const w = who(user);
  const kind = WRITING.find((k) => k[0] === input.kind) || WRITING[0];
  const task = text(input.task, 2500);
  const answer = text(input.answer, 8000);
  if (!aiEnabled()) throw new HttpError(400, "The AI coach isn't switched on yet.");
  if (answer && answer.split(/\s+/).length < 40) throw new HttpError(400, "Write a little more first: at least a few short paragraphs.");
  assertBudget?.();
  spend(user);
  if (!answer) {
    const r = await ask(user, `Set one realistic "${kind[1]}" task, the kind a promotion exam sets, for: ${w.line}\nUse a believable situation in a Nigerian office or service with names, dates and figures.`,
      `{"title": "4–8 words", "situation": "the situation in 80–160 words", "instructions": "exactly what to write, to whom, and how long", "words": 350, "points": ["3–5 things a top answer covers, kept for marking"]}`);
    return { kind: kind[0], name: kind[1], title: text(r.title, 120), situation: text(r.situation, 1500), instructions: text(r.instructions, 500), words: clamp(r.words, 100, 800), points: list(r.points, 5, str(240)) };
  }
  const r = await ask(user, `Mark this "${kind[1]}" written for a promotion exam by: ${w.line}\nThe task:\n${task || "(the candidate's own topic)"}\nTheir answer:\n${answer}\nMark it out of 20 as a promotion exam examiner would: format and layout (5), content (8), language and tone (5), length and clarity (2).`,
    `{"score": 13, "format": 4, "content": 5, "language": 3, "clarity": 1, "verdict": "one or two sentences", "good": ["strengths"], "improve": ["what to fix"], "corrections": [{"wrong": "a phrase from the answer", "right": "the better phrase"}], "model": "a model answer, correctly laid out, in plain text with line breaks"}`, 6000);
  return {
    kind: kind[0], name: kind[1], score: clamp(r.score, 0, 20),
    parts: { format: clamp(r.format, 0, 5), content: clamp(r.content, 0, 8), language: clamp(r.language, 0, 5), clarity: clamp(r.clarity, 0, 2) },
    verdict: text(r.verdict, 400), good: list(r.good, 5, str(300)), improve: list(r.improve, 6, str(300)),
    corrections: list(r.corrections, 8, (x) => (text(x?.wrong, 200) && text(x?.right, 200) ? { wrong: text(x.wrong, 200), right: text(x.right, 200) } : null)),
    model: text(r.model, 6000),
  };
}
