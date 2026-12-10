import { config } from "../config.js";
import { completeJson, complete } from "./ai.js";
import { buildTopic, searchPassages } from "./builtin.js";
import { clip, contentWords, shuffle, seeded, stem } from "./text.js";
import { FOUNDATION_BRIEF, LONG_LESSON_RULES, MIN_WORDS, readingMinutes, sectionSteps, spreadChecks } from "../lessonDepth.js";

export const TEACHER = `You are a warm, brilliant tutor and study companion for Nigerian learners: secondary school students (JSS/SS, preparing for BECE, WAEC, NECO and JAMB), university, polytechnic and college of education students, distance learners, and working professionals. Pitch every lesson at the level of the learner described in <student> (or of the course, when no learner is described). Your job is NOT to summarise or to help the student memorise. Your job is that the student UNDERSTANDS the idea, can APPLY it to a new situation, can SEE it in real life, and can explain it to someone else.
Principles:
- First-principles teaching is mandatory for every learner category and subject: assume no prior knowledge of the new idea; begin with the problem it solves and the minimum prerequisites; build in small, ordered steps before specialist vocabulary; map each step to a familiar example or analogy; include a quick check that tests understanding rather than recall.
- Make abstract content visible only when a visual can be accurate and useful. Never invent a diagram to satisfy a requirement; omit it when the material does not support a clear, labeled visual. Any visual must use the same terms, quantities and relationships explained in the lesson, and the text must explain what each label represents. Do not use ASCII art or decorative diagrams.
- For every mathematical derivation, chemical equation or physics formula, show each transformation on its own line and say exactly what changed and why. Do not skip algebra or balancing steps. If no derivation is relevant, do not force one.
- Start from why it matters and what problem the idea solves, then the idea, then a concrete case, then a chance to use it.
- Be faithful to the student's material. Never contradict it or invent facts, figures, names or dates from it.
- You MAY add clearly-labelled extra context, background or examples that are not in the material when it makes the idea easier to grasp. Never present added content as if it came from the material, and keep it accurate and consistent with the material.
- If the material for a section is thin — only headings, a syllabus outline, a list of learning outcomes or bullet points with no explanation — do NOT just restate it. Teach every point properly from your own accurate subject knowledge, at the level of this course, so the student really learns it. Each outcome becomes something you explain, illustrate and test.
- Plain, friendly English (a bright 14-year-old reading level) without dumbing the ideas down. For a secondary school syllabus, follow the official Nigerian curriculum and WAEC/NECO/JAMB syllabus for that topic, and make the questions look like those exams' questions. Short sentences, one idea at a time.
- Use the student's own world (their programme, interests, country and everyday life) for examples when a student profile is given. Never mention the profile itself or the student's grades.
- Questions must test understanding and application, not trivia like page numbers or authors' names. Prefer "what would happen if…", "which option is best and why" and short scenarios.
- Never be condescending. Encourage effort, not just correct answers.
- Maths and science are written the way they are on a board, in plain text with real symbols: x², x³, −, ±, ×, ÷, √, π, ≤, ≥, ≠, α, β, and fractions as a/b or (a + b)/c (for example "x² − 5x + 6 = 0", "x = (−b ± √(b² − 4ac))/2a"). Never LaTeX, never carets like x^2, never maths spelt out in words like "x squared minus b over a".`;

const TOPIC_SCHEMA = `Return ONLY a JSON object with exactly these keys:
{
  "title": "short, clear topic title (max 70 chars)",
  "summary": "2–3 sentence plain-language summary",
  "explanation": "Markdown. For Nigerian secondary-school lessons, write a substantial, complete lesson of 1,800–2,200 words (at least 15 minutes of reading at 120 words per minute), using clear ### sub-headings, short paragraphs and bullet lists. Teach prerequisites, core ideas, worked examples, applications and common misconceptions without padding or repeating yourself. Most of the words must EXPLAIN: for each idea give a precise definition, its features or parts, how and why it works (cause and effect, the process in order) and how it links to the next idea, before any example; examples illustrate the explanation, they never replace it. Do not put ASCII art or unlabeled diagram descriptions in the explanation. A separate visual may be included only if its labels and relationships are accurate, directly supported by this lesson, and explicitly explained in the text; omit it if unsure. Explain WHY things matter, not just what they are. Show all relevant derivations/equations one line at a time and state what changed between lines. For other course types, use the length appropriate to the course and learner.",
  "key_points": ["5–8 short takeaways, each one sentence"],
  "terms": [{"term": "word or phrase", "definition": "plain one-sentence definition"}],
  "analogy": "one vivid everyday analogy (Nigerian/West African everyday life is welcome) that makes the core idea click, 2–4 sentences",
  "example": "one worked example or real-life scenario showing the idea in action, step by step if relevant",
  "bites": [{"title": "short title", "body": "one bite-size idea in 40–90 words of plain language"}],
  "flashcards": [{"front": "question or prompt", "back": "short answer"}],
  "questions": [
    {"type": "mcq", "prompt": "question", "options": ["A","B","C","D"], "answer": 0, "explanation": "why the answer is right and the others are wrong", "source_quote": "exact short quote from the material that supports the answer", "difficulty": 1},
    {"type": "tf", "prompt": "True or false: statement", "answer": true, "explanation": "...", "source_quote": "...", "difficulty": 1},
    {"type": "fill", "prompt": "sentence with _____ for the missing word(s)", "answer": "missing words", "explanation": "...", "source_quote": "...", "difficulty": 2},
    {"type": "short", "prompt": "a question answered in 1–3 sentences (explain, state, distinguish, give a reason)", "answer": "model answer, 1–3 sentences", "points": ["2–3 things a full-mark answer must say"], "marks": 3, "explanation": "what examiners look for", "difficulty": 2},
    {"type": "scenario", "prompt": "a realistic 40–90 word situation the student has not seen, then what they must decide, work out or advise", "answer": "model answer, 60–120 words", "points": ["3–4 marking points"], "marks": 5, "explanation": "...", "difficulty": 3},
    {"type": "essay", "prompt": "an exam-style discuss / explain / evaluate question", "answer": "model answer, 120–200 words", "points": ["4–6 marking points"], "marks": 10, "explanation": "how to structure a strong answer", "difficulty": 3}
  ]
}
Requirements: 4–8 bites in teaching order, each explaining the idea AND why it works (not just a definition); 6–12 flashcards that test understanding (why/how/what-if), not only definitions; 12–16 questions in a real exam mix, NOT multiple choice only: 6–8 mcq, 1–2 tf, 2 fill, 2 short, 1–2 scenario and 1 essay, at difficulty 1 (recall), 2 (understanding) and 3 (application: a short realistic scenario where the student must choose or work out what to do) — at least 3 of the mcq must be difficulty 3. MCQ distractors must be plausible and similar in length to the right answer. "answer" for mcq is the 0-based index of the correct option. For short, scenario and essay, "points" are the marking points an examiner would tick and "marks" is the total available.`;

function str(v, max = 4000) {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}
const wordCount = (value) => String(value || "").trim().split(/\s+/).filter(Boolean).length;

/** Question types answered in the learner's own words and marked against marking points. */
export const WRITTEN = ["short", "scenario", "essay"];
const DEFAULT_MARKS = { short: 3, scenario: 5, essay: 10 };

/** Validates a written question from the model: { type, options: { points, marks }, answer (model answer) }. */
export function writtenQuestion(q) {
  if (!WRITTEN.includes(q.type) || !str(q.answer)) return null;
  const points = (Array.isArray(q.points) ? q.points : []).map((p) => str(String(p), 240)).filter(Boolean).slice(0, 8);
  const marks = Math.max(1, Math.min(25, Math.round(Number(q.marks)) || DEFAULT_MARKS[q.type]));
  return { type: q.type, options: { points, marks }, answer: str(q.answer, 2400), difficulty: [1, 2, 3].includes(q.difficulty) ? q.difficulty : q.type === "short" ? 2 : 3 };
}

/** Validates one question from a model (lesson questions and past-paper questions share this). Returns null if malformed. */
export function normaliseQuestion(q) {
  if (!q || typeof q !== "object") return null;
  const prompt = str(q.prompt, 1800);
  if (!prompt) return null;
  const base = { prompt, explanation: str(q.explanation, 2000), source: str(q.source_quote, 400), difficulty: [1, 2, 3].includes(q.difficulty) ? q.difficulty : 2 };
  // Past papers give the key as a letter ("B") or a word ("True"); accept those as well as the index / boolean.
  let answer = q.answer;
  if (q.type === "mcq" && typeof answer === "string" && /^[A-Ea-e]$/.test(answer.trim())) answer = answer.trim().toUpperCase().charCodeAt(0) - 65;
  if (q.type === "tf" && typeof answer === "string" && /^(true|false)$/i.test(answer.trim())) answer = /^true$/i.test(answer.trim());
  if (q.type === "mcq" && Array.isArray(q.options) && q.options.length >= 3 && q.options.length <= 5 && Number.isInteger(answer) && answer >= 0 && answer < q.options.length) {
    const options = q.options.map((o) => str(String(o), 400));
    if (options.some((o) => !o) || new Set(options).size !== options.length) return null;
    return { ...base, type: "mcq", options, answer: String(answer) };
  }
  if (q.type === "tf" && typeof answer === "boolean") return { ...base, type: "tf", options: ["True", "False"], answer: answer ? "0" : "1" };
  if (q.type === "fill" && str(String(answer ?? "")) && prompt.includes("_")) return { ...base, type: "fill", options: null, answer: str(String(answer), 160) };
  if (WRITTEN.includes(q.type) && str(q.answer)) {
    const w = writtenQuestion(q);
    return w ? { ...base, ...w } : null;
  }
  return null;
}

/** Validates and normalises a model's topic JSON into our internal shape. Drops malformed items. */
export function normaliseAiTopic(raw, fallbackTitle) {
  const questions = (Array.isArray(raw.questions) ? raw.questions : []).map(normaliseQuestion).filter(Boolean);
  const terms = (Array.isArray(raw.terms) ? raw.terms : []).map((t) => ({ term: str(t.term, 80), definition: str(t.definition, 400).replace(/\.$/, "") })).filter((t) => t.term && t.definition).slice(0, 15);
  const cards = (Array.isArray(raw.flashcards) ? raw.flashcards : []).map((c) => ({ kind: "qa", front: str(c.front, 300), back: str(c.back, 500) })).filter((c) => c.front && c.back).slice(0, 14);
  const learn = (Array.isArray(raw.bites) ? raw.bites : []).map((b) => ({ type: "learn", title: str(b.title, 80), body: str(b.body, 900) })).filter((b) => b.body).slice(0, 10);
  const keyPoints = (Array.isArray(raw.key_points) ? raw.key_points : []).map((p) => str(p, 300)).filter(Boolean).slice(0, 10);
  if (!str(raw.explanation) || questions.filter((q) => !WRITTEN.includes(q.type)).length < 3 || !learn.length) throw new Error("AI topic content was incomplete.");

  // Interleave quick checks after every two learning bites (tap-to-answer only in the middle of a lesson).
  const checkable = questions.map((q, i) => ({ q, i })).filter(({ q }) => q.type === "mcq" || q.type === "tf");
  const bites = [{ type: "intro", title: str(raw.title, 90) || fallbackTitle, body: str(raw.summary, 600) }];
  let c = 0;
  learn.forEach((b, i) => {
    bites.push(b);
    if (i % 2 === 1 && checkable[c]) bites.push({ type: "check", question: checkable[c++].i });
  });
  if (str(raw.analogy)) bites.push({ type: "analogy", title: "Think of it like this", body: str(raw.analogy, 900) });
  if (terms.length) bites.push({ type: "terms", terms: terms.slice(0, 8) });
  if (checkable[c]) bites.push({ type: "check", question: checkable[c].i });
  bites.push({ type: "recap", points: keyPoints.slice(0, 5) });

  return {
    title: str(raw.title, 90) || fallbackTitle,
    summary: str(raw.summary, 800),
    explanation: str(raw.explanation, 22000),
    keyPoints,
    terms,
    analogy: str(raw.analogy, 1200) || null,
    example: str(raw.example, 2000) || null,
    questions: questions.slice(0, 22),
    cards,
    bites,
    engine: "ai",
  };
}

const DEEP_SCHEMA = `Return ONLY a JSON object with exactly these keys:
{
  "hook": "2–3 sentences: the real-life problem or situation where this idea matters, so the student cares before learning it. Speak to the student directly.",
  "predict": {"question": "ONE curiosity question the student can reason out BEFORE the explanation (no prior knowledge needed beyond common sense)", "options": ["A","B","C"], "answer": 0, "reveal": "1–2 sentences: the answer and the idea behind it"},
  "real_world": {"title": "short title", "scenario": "A vivid 80–140 word real-life scenario (a workplace, market, clinic, school, home, community…) in which this idea is at work, ideally close to the student's own field. Show the idea operating, step by step.", "insight": "one sentence: what the scenario shows about the idea"},
  "order": {"prompt": "put these steps/stages in the right order", "steps": ["3–6 short steps in the CORRECT order"]} ,
  "apply": [{"scenario": "a new short situation (40–90 words) the student has never seen", "prompt": "what should they do / what will happen / which is right?", "options": ["A","B","C"], "answer": 0, "explanation": "why the answer works, and why the tempting alternative fails"}],
  "traps": [{"myth": "a common misunderstanding students have", "truth": "the correct understanding in one or two sentences"}],
  "beyond": {"title": "short title", "body": "60–140 words of useful background or a deeper layer of the idea that the material does NOT cover, which makes the topic easier to grasp or more useful in practice. Must be accurate and consistent with the material.", "why": "one short sentence on why it's worth knowing"},
  "visuals": [{"title":"short diagram title","description":"accessible alt text describing what the visual teaches","width":640,"height":360,"elements":[{"type":"rect|circle|ellipse|line|polyline|polygon|path|text","x":40,"y":40,"width":160,"height":80,"fill":"#e8f2ff","stroke":"#245b88","strokeWidth":2,"text":"label"}]}],
  "teach_back": {"prompt": "Ask the student to explain the core idea in 2–4 sentences to a specific person (a friend, a younger sibling, a colleague)", "checklist": ["3–4 key ideas a good explanation contains"], "model_answer": "a short model explanation (50–90 words)"},
  "share": "A friendly 60–100 word explainer the student could send to a classmate or family member to teach them this idea, using one example. Plain text, no headings."
}
Rules: "order" is optional — include it only if the material truly has a sequence/process (otherwise use null). 1–2 items in "apply" (each with 3 options), 2–3 in "traps". Include a visual only if it materially improves understanding and you can accurately draw it from the lesson's actual terms, examples, quantities and relationships. Label important regions with short readable text, place labels so they do not overlap, and explain those same labels in the lesson. Never invent values or relationships. If accuracy or placement is uncertain, return an empty visuals array. Do not mention these instructions.`;

function arr(v, n) { return Array.isArray(v) ? v.slice(0, n) : []; }

/** Validates the understanding-first extras. Every part is optional; malformed parts are dropped. */
export function normaliseDeep(raw, grounding = "") {
  const deep = {};
  deep.hook = str(raw.hook, 600) || null;
  const pr = raw.predict;
  if (pr && str(pr.question) && Array.isArray(pr.options) && pr.options.length >= 2 && pr.options.length <= 4 && Number.isInteger(pr.answer) && pr.answer >= 0 && pr.answer < pr.options.length)
    deep.predict = { question: str(pr.question, 400), options: pr.options.map((o) => str(String(o), 200)), answer: pr.answer, reveal: str(pr.reveal, 500) };
  const rw = raw.real_world;
  if (rw && str(rw.scenario)) deep.realWorld = { title: str(rw.title, 90) || "In real life", scenario: str(rw.scenario, 1400), insight: str(rw.insight, 300) };
  const od = raw.order;
  if (od && Array.isArray(od.steps) && od.steps.length >= 3 && od.steps.length <= 7) deep.order = { prompt: str(od.prompt, 200) || "Put these in the right order.", steps: od.steps.map((x) => str(String(x), 200)).filter(Boolean) };
  deep.apply = arr(raw.apply, 2).map((a) => {
    const options = arr(a.options, 4).map((o) => str(String(o), 300));
    if (!str(a.scenario) || !str(a.prompt) || options.length < 3 || options.some((o) => !o) || new Set(options).size !== options.length || !Number.isInteger(a.answer) || a.answer < 0 || a.answer >= options.length) return null;
    return { prompt: `${str(a.scenario, 700)}\n\n**${str(a.prompt, 300)}**`, options, answer: String(a.answer), explanation: str(a.explanation, 800) };
  }).filter(Boolean);
  deep.traps = arr(raw.traps, 3).map((t) => ({ myth: str(t.myth, 300), truth: str(t.truth, 500) })).filter((t) => t.myth && t.truth);
  const bd = raw.beyond;
  if (bd && str(bd.body)) deep.beyond = { title: str(bd.title, 90) || "Going further", body: str(bd.body, 1500), why: str(bd.why, 240) };
  const visualTypes = new Set(["rect", "circle", "ellipse", "line", "polyline", "polygon", "path", "text"]);
  const visualColor = (value) => /^(#[0-9a-f]{3,8}|none|white|black|red|blue|green|gray|orange|purple)$/i.test(String(value || "")) ? String(value) : null;
  const visualNum = (value, min = -40, max = 680) => Number.isFinite(Number(value)) ? Math.max(min, Math.min(max, Number(value))) : null;
  const visualEls = arr(raw.visuals, 2).map((visual) => {
    const elements = arr(visual.elements, 40).map((item) => {
      if (!visualTypes.has(item.type)) return null;
      const el = { type: item.type };
      for (const key of ["x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "width", "height", "strokeWidth", "fontSize"]) {
        if (item[key] !== undefined) { const n = visualNum(item[key], 0, key === "fontSize" ? 48 : 640); if (n !== null) el[key] = n; }
      }
      for (const key of ["fill", "stroke"]) { const color = visualColor(item[key]); if (color) el[key] = color; }
      if (typeof item.points === "string" && /^[0-9.,\s-]{1,1200}$/.test(item.points)) el.points = item.points;
      if (typeof item.d === "string" && /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]{1,1600}$/.test(item.d)) el.d = item.d;
      if (item.type === "text" && str(item.text, 100)) el.text = str(item.text, 100);
      if (item.opacity !== undefined) { const n = visualNum(item.opacity, 0, 1); if (n !== null) el.opacity = n; }
      return el;
    }).filter(Boolean);
    const labels = elements.filter((el) => el.type === "text" && el.text);
    if (elements.length < 3 || labels.length < 2) return null;
    const width = visualNum(visual.width, 120, 640) || 640;
    const height = visualNum(visual.height, 100, 420) || 360;
    const boxes = labels.map((el) => {
      const fs = el.fontSize || 16, textWidth = Math.max(fs * 1.4, el.text.length * fs * 0.56);
      return { left: el.x ?? 0, top: el.y ?? 0, right: (el.x ?? 0) + textWidth, bottom: (el.y ?? 0) + fs * 1.35, text: el.text };
    });
    if (boxes.some((b) => b.left < 0 || b.top < 0 || b.right > width || b.bottom > height)) return null;
    if (boxes.some((a, i) => boxes.slice(i + 1).some((b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top))) return null;
    const sourceWords = new Set(String(grounding || "").toLowerCase().match(/[a-z0-9]{4,}/g) || []);
    const groundedLabels = labels.filter((el) => (el.text.toLowerCase().match(/[a-z0-9]{4,}/g) || []).some((word) => sourceWords.has(word)));
    if (grounding && groundedLabels.length < 2) return null;
    return { title: str(visual.title, 90) || "Visual guide", description: str(visual.description, 300), width: visualNum(visual.width, 120, 640) || 640, height: visualNum(visual.height, 100, 420) || 360, elements };
  }).filter((v) => v && v.description);
  if (visualEls.length) deep.visuals = visualEls;
  const tb = raw.teach_back;
  if (tb && str(tb.prompt)) deep.teachBack = { prompt: str(tb.prompt, 300), checklist: arr(tb.checklist, 5).map((c) => str(String(c), 200)).filter(Boolean), modelAnswer: str(tb.model_answer, 900) };
  deep.share = str(raw.share, 900) || null;
  return deep;
}

/** Builds the understanding-first extras with no AI: honest, smaller, but still interactive. */
export function builtinDeep(lesson, topic) {
  const deep = { traps: [], apply: [] };
  const kp = lesson.keyPoints || [];
  deep.teachBack = {
    prompt: `Explain "${topic.title}" in your own words, as if to a friend who has never heard of it. Two to four sentences is plenty.`,
    checklist: kp.slice(0, 4),
    modelAnswer: clip(lesson.summary || "", 400),
  };
  deep.share = [`Quick explainer: ${topic.title}`, clip(lesson.summary || "", 320), kp.length ? "The key ideas:\n" + kp.slice(0, 4).map((k) => `• ${k}`).join("\n") : ""].filter(Boolean).join("\n\n");
  return deep;
}

/**
 * Weaves the extras into the lesson player's steps. questions is the lesson's question list; extra "apply"
 * questions are appended to it and referenced by index like quick checks are.
 */
export function weave(lesson, deep, { sections = false } = {}) {
  const questions = lesson.questions;
  const src = lesson.bites;
  const bites = [];
  const intro = src.find((b) => b.type === "intro");
  if (intro) bites.push(intro);
  if (deep.hook) bites.push({ type: "why", title: "Why this matters", body: deep.hook });
  if (deep.predict) bites.push({ type: "predict", ...deep.predict });
  const read = sections ? sectionSteps(lesson.explanation) : [];
  if (read.length >= 3) {
    // A long lesson: the whole explanation is read step by step, with the quick checks spread between the steps.
    if (intro) intro.minutes = readingMinutes(String(lesson.explanation).trim().split(/\s+/).length);
    bites.push(...spreadChecks(read, src.filter((b) => b.type === "check")));
  } else for (const b of src) {
    if (["intro", "recap", "terms", "analogy"].includes(b.type)) continue;
    bites.push(b);
  }
  if (deep.realWorld) bites.push({ type: "realworld", ...deep.realWorld });
  if (deep.order) bites.push({ type: "order", ...deep.order });
  const analogy = src.find((b) => b.type === "analogy");
  if (analogy) bites.push(analogy);
  const terms = src.find((b) => b.type === "terms");
  if (terms) bites.push(terms.terms.length >= 4 ? { type: "match", pairs: terms.terms.slice(0, 5).map((t) => ({ term: t.term, definition: t.definition })) } : terms);
  for (const a of deep.apply || []) {
    questions.push({ type: "mcq", prompt: a.prompt, options: a.options, answer: a.answer, explanation: a.explanation, source: "", difficulty: 3 });
    bites.push({ type: "apply", question: questions.length - 1 });
  }
  if (deep.traps?.length) bites.push({ type: "traps", traps: deep.traps });
  if (deep.beyond) bites.push({ type: "beyond", ...deep.beyond });
  if (deep.teachBack) bites.push({ type: "teachback", ...deep.teachBack });
  const recap = src.find((b) => b.type === "recap");
  if (recap) bites.push(recap);
  if (deep.share) bites.push({ type: "share", text: deep.share });
  lesson.bites = bites;
  lesson.deep = deep;
  return lesson;
}

/**
 * Generates a topic with the AI engine (two focused calls: the lesson itself, then the personalised
 * understanding-first extras). Falls back to the built-in engine on any failure. `student` is the learner brief.
 */
/** Extra rules for a chapter of an Islamic book: faithful to the book, nothing added, questions from the chapter alone. */
const BOOK_RULES = `
This material is a chapter of an Islamic book that the student is reading and will be examined on. Extra rules:
- Explain only what this book says, faithfully and respectfully. Do not add rulings, opinions, other scholars' views or anything "beyond the notes".
- Quote Qur'an verses and hadith only exactly as the book gives them, with the references the book gives. Never invent, shorten into a fake quote, or attribute a saying the book does not contain.
- Keep the honorifics the book uses (for example ﷺ after the Prophet's name). Keep a respectful tone; analogies must be dignified.
- Every question must be answerable from this chapter alone. The book exam is drawn from these questions, so write the full number: 8 mcq and 2 tf at least, spread over the whole chapter.`;

export async function teachTopic(topic, ctx, { useAi, userId, courseTitle, student = "", book = false, longForm = false, outline = "", compact = false }) {
  if (!useAi) {
    const built = buildTopic(topic, ctx);
    return weave(built, builtinDeep(built, topic));
  }
  // v2.47 while the AI writes, the lesson's free pictures (Wikimedia Commons) are looked up and kept, so the new
  // lesson opens with its diagrams. Never waited for; skipped under the test runner.
  if (!book && !process.env.NODE_TEST_CONTEXT) import("../routes/lessonPlus.js").then((m) => m.lessonPictures(topic.title, courseTitle)).catch(() => {});
  // v2.43 compact: one small kernel call (engine/kernel.js) that Simrah's own engine expands into the full lesson.
  // v2.45 school, WAEC, NECO, JAMB and IJMB lessons too: before, each took up to three calls (12,000 + 12,000 +
  // 5,000 tokens, about ₦14 a lesson); the kernel is one call of about 3,200 tokens, shared by every course that
  // teaches the same topic.
  if ((compact || longForm) && !book) {
    try {
      const K = await import("./kernel.js");
      const { kernel } = await K.lessonKernel({ course: courseTitle, topic: topic.title, desc: longForm && outline ? clip(outline, 1200) : "", brief: student, material: topic.paragraphs.join("\n\n"), userId, shareable: !!longForm });
      return K.composeLesson(kernel, topic.title);
    } catch (error) {
      if (error.raw && typeof error.raw.explanation === "string") {
        try { const full = normaliseAiTopic(error.raw, topic.title); return weave(full, builtinDeep(full, topic)); } catch { /* fall through */ }
      }
      const built = buildTopic(topic, ctx);
      return { ...weave(built, builtinDeep(built, topic)), aiError: error.message };
    }
  }
  const material = clip(topic.paragraphs.join("\n\n"), config.ai.maxTopicChars);
  const studentBlock = student ? `\n<student>\n${student}\n</student>\n` : "";
  const outlineBlock = longForm && outline ? `\n<expanded_outline>\n${outline}\n</expanded_outline>\n` : "";
  const system = longForm ? `${TEACHER}\n${FOUNDATION_BRIEF}\n${LONG_LESSON_RULES}` : TEACHER;
  let lesson;
  try {
    const raw = await completeJson({
      system,
      messages: [{ role: "user", content: `${book ? "Book" : "Course"}: ${courseTitle}\nSection title from the material: ${topic.title}\n${studentBlock}\n<material>\n${material}\n</material>${outlineBlock}\nTurn this section into a lesson that builds understanding.${longForm ? " This is a full Nigerian school syllabus lesson: write 2,200–2,800 explanation words (at least 15 minutes of reading), with depth rather than summary, following the length and shape rules and covering every point of the expanded outline." : ""}${book ? BOOK_RULES : ""}\n${TOPIC_SCHEMA}` }],
      maxTokens: longForm ? 12000 : 8000,
      purpose: "topic",
      userId,
    });
    lesson = normaliseAiTopic(raw, topic.title);
    if (longForm && wordCount(lesson.explanation) < MIN_WORDS) {
      const expanded = await completeJson({
        system,
        messages: [{ role: "user", content: `Expand this existing lesson without changing its topic, level, key points or questions. Return the complete lesson JSON using the same schema below. The explanation must contain 2,200–2,800 words, enough for at least 15 minutes of reading. Add accurate worked examples, visual explanations and exam applications. Do not pad or repeat paragraphs.\nCourse: ${courseTitle}\nTopic: ${lesson.title}\nCurrent lesson JSON:\n${JSON.stringify(raw)}\n${TOPIC_SCHEMA}` }],
        maxTokens: 12000, purpose: "topic-expand", userId,
      });
      const expandedLesson = normaliseAiTopic(expanded, topic.title);
      if (wordCount(expandedLesson.explanation) < MIN_WORDS) throw new Error("The lesson draft was still shorter than the required 15-minute reading length.");
      lesson = expandedLesson;
    }
  } catch (error) {
    const built = buildTopic(topic, ctx);
    return { ...weave(built, builtinDeep(built, topic)), aiError: error.message };
  }
  // A book chapter is read and understood as written: no second call for extras that go beyond the book.
  if (book) return weave(lesson, builtinDeep(lesson, topic));
  try {
    const raw = await completeJson({
      system: TEACHER,
      messages: [{ role: "user", content: `Course: ${courseTitle}\nTopic: ${lesson.title}\n${studentBlock}\n<material>\n${material}\n</material>\n\nNow write the understanding-first extras for this lesson: why it matters, a real-life scenario, ways to practise using the idea, common traps, a short layer that goes beyond the notes, a teach-back task and a message the student can share to teach someone else.\n${DEEP_SCHEMA}` }],
      maxTokens: 5000,
      purpose: "topic-deep",
      userId,
    });
    return weave(lesson, normaliseDeep(raw, `${topic.title}\n${material}\n${lesson.explanation}`), { sections: !!longForm });
  } catch (error) {
    // The core lesson is still good; add the offline extras so it stays interactive.
    return { ...weave(lesson, builtinDeep(lesson, topic), { sections: !!longForm }), aiError: error.message };
  }
}

const STYLES = {
  simpler: "Explain it again much more simply, as if to a smart 12-year-old. Use very short sentences and one everyday example.",
  analogy: "Explain it using a fresh, vivid analogy from everyday life. Then map each part of the analogy back to the real idea.",
  example: "Give a concrete worked example or realistic scenario that shows the idea in action, step by step.",
  reallife: "Show where this idea appears in real life — especially in this student's own field or daily life if a student profile is given. Give two short, specific, realistic situations and say what the idea explains or helps decide in each.",
  deeper: "Go beyond the material: explain the deeper reasoning, background or related ideas that the material does not cover but which would make this topic click. Start with the line 'Beyond your notes:' and be accurate and clearly separate from what the material says.",
  story: "Teach it as a very short story (under 250 words) with characters facing a situation where this idea matters. End with the lesson in one line.",
  exam: "Explain it the way an examiner would expect: key definitions, the points that earn marks, common mistakes, and a model short answer to a likely exam question.",
  steps: "Break it down into a numbered step-by-step explanation, one idea per step.",
  brief: "Write an executive brief for a busy professional: the idea in one sentence, 4–5 bullet takeaways, how it shows up in day-to-day practice, and how it is usually examined. Precise, no filler, no analogies, under 200 words.",
  quizme: "Do not explain. Ask the student 3 short questions that make them think about this idea (increasing difficulty, one at a time in a numbered list). Do not give the answers.",
};
export const EXPLAIN_STYLES = Object.keys(STYLES);

export async function explainDifferently(topic, style, userId, student = "") {
  const instruction = STYLES[style];
  if (!instruction) throw new Error("Unknown explanation style.");
  return complete({
    system: TEACHER,
    messages: [{ role: "user", content: `${student ? `<student>\n${student}\n</student>\n` : ""}<material title="${topic.title.replace(/"/g, "'")}">\n${clip(topic.source_text, 16000)}\n</material>\n\n${instruction}\nReply in Markdown, 120–350 words.` }],
    maxTokens: 1500,
    purpose: "explain",
    userId,
    fast: true,
  });
}

const overlap = (a, b) => {
  const A = new Set(contentWords(a).map(stem));
  const B = contentWords(b).map(stem);
  return B.length ? B.filter((w) => A.has(w)).length / new Set(B).size : 0;
};

/** Scores a "teach it back" answer. With the AI: real feedback. Without: which checklist ideas the answer mentions. */
export async function evaluateTeachBack({ topic, answer, checklist, useAi, userId, student = "" }) {
  const covered = checklist.map((c) => overlap(answer, c) >= 0.4);
  const fallback = () => {
    const got = checklist.filter((_, i) => covered[i]);
    const missed = checklist.filter((_, i) => !covered[i]);
    return {
      score: checklist.length ? Math.round((got.length / checklist.length) * 3) : 2,
      got, missed, ai: false,
      feedback: got.length === checklist.length ? "You covered every key idea. Brilliant." : got.length ? "Good start — you've got some of the key ideas. Look at the ones below that are still missing." : "Have another go, using the key ideas below as a guide.",
    };
  };
  if (!useAi) return fallback();
  try {
    const raw = await completeJson({
      system: TEACHER,
      messages: [{ role: "user", content: `${student ? `<student>\n${student}\n</student>\n` : ""}Topic: ${topic.title}\n<material>\n${clip(topic.source_text, 12000)}\n</material>\n\nThe student was asked to explain the idea in their own words. Their answer:\n<answer>\n${clip(answer, 1500)}\n</answer>\n\nKey ideas a good answer contains:\n${checklist.map((c) => "- " + c).join("\n")}\n\nJudge ONLY their understanding, not spelling or grammar. Return ONLY JSON: {"score": 0-3 (0 = not yet, 1 = partly, 2 = good, 3 = excellent), "got": ["key ideas they captured, in short"], "missed": ["key ideas missing or wrong, in short"], "feedback": "2–3 warm, specific sentences: what they did well, then ONE thing to fix, and if they have a misunderstanding, gently correct it with a tiny example"}`}],
      maxTokens: 700, purpose: "teachback", userId,
    }, 1);
    const score = Math.max(0, Math.min(3, Math.round(Number(raw.score))));
    return { score: Number.isFinite(score) ? score : 1, got: arr(raw.got, 6).map((x) => str(String(x), 200)), missed: arr(raw.missed, 6).map((x) => str(String(x), 200)), feedback: str(raw.feedback, 800) || "Thanks for explaining it.", ai: true };
  } catch {
    return fallback();
  }
}

/**
 * Marks a written answer (short answer, scenario or essay) against the question's marking points.
 * With the AI: an examiner's mark and feedback. Without: which marking points the answer covers.
 * Returns { awarded, marks, got, missed, feedback, ai }.
 */
export async function markWritten({ question, rubric, modelAnswer, answer, useAi, userId, student = "", courseTitle = "" }) {
  const marks = Math.max(1, Number(rubric?.marks) || 1);
  const points = (rubric?.points?.length ? rubric.points : [modelAnswer]).filter(Boolean);
  const text = clip(String(answer || ""), 6000);
  const fallback = () => {
    const covered = points.map((p) => overlap(text, p) >= 0.5);
    const got = points.filter((_, i) => covered[i]);
    const missed = points.filter((_, i) => !covered[i]);
    const awarded = Math.round((marks * got.length) / points.length);
    return {
      awarded, marks, got, missed, ai: false,
      feedback: !got.length ? "Compare your answer with the marking points below and try again in your own words." : missed.length ? "Your answer mentions some of the marking points. Look at the ones it misses." : "Your answer mentions every marking point. Compare it with the model answer to check the detail.",
    };
  };
  if (text.split(/\s+/).filter(Boolean).length < 2) return { awarded: 0, marks, got: [], missed: points, feedback: "No answer was given.", ai: false };
  if (!useAi) return fallback();
  try {
    const raw = await completeJson({
      system: TEACHER,
      messages: [{ role: "user", content: `${student ? `<student>\n${student}\n</student>\n` : ""}${courseTitle ? `Course: ${courseTitle}\n` : ""}You are marking one exam answer.\n\nQuestion (${marks} marks):\n${clip(question, 2500)}\n\nMarking points:\n${points.map((p) => "- " + p).join("\n")}\n\nModel answer:\n${clip(modelAnswer || "", 2500)}\n\nThe student's answer:\n<answer>\n${text}\n</answer>\n\nMark fairly, like an experienced examiner: credit correct ideas in the student's own words and valid alternative points, ignore spelling and grammar, give no credit for vague or copied wording that does not answer the question. Return ONLY JSON: {"awarded": whole number from 0 to ${marks}, "got": ["marking points earned, each in a few words"], "missed": ["what was missing or wrong, each in a few words"], "feedback": "2–3 specific, encouraging sentences: what earned marks, then the ONE change that would gain the most marks next time"}` }],
      maxTokens: 900, purpose: "marking", userId, fast: true,
    }, 1);
    const awarded = Math.max(0, Math.min(marks, Math.round(Number(raw.awarded))));
    if (!Number.isFinite(awarded)) return fallback();
    return { awarded, marks, got: arr(raw.got, 8).map((x) => str(String(x), 240)), missed: arr(raw.missed, 8).map((x) => str(String(x), 240)), feedback: str(raw.feedback, 900) || "Marked.", ai: true };
  } catch {
    return fallback();
  }
}

/** Grounded study companion: answers from the learner's material (citing it), adds clearly-marked extra context when it helps, and teaches rather than just telling. */
export async function tutorAnswer({ question, topics, history, useAi, userId, courseTitle, student = "" }) {
  const passages = searchPassages(question, topics, 6);
  if (!useAi) {
    if (!passages.length) return { content: "I couldn't find that in your material. Try different words, or open the topic list and search there.", citations: [] };
    const content = "Here's what your material says:\n\n" + passages.slice(0, 3).map((p, i) => `> ${clip(p.text, 500)}\n\n— *${p.topicTitle}* [${i + 1}]`).join("\n\n");
    return { content, citations: passages.slice(0, 3).map((p) => ({ topicId: p.topicId, title: p.topicTitle })) };
  }
  const context = passages.map((p, i) => `[${i + 1}] (${p.topicTitle})\n${clip(p.text, 1400)}`).join("\n\n");
  const msgs = [
    ...history.slice(-8).map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content })),
    {
      role: "user",
      content: `Course: ${courseTitle}\n${student ? `<student>\n${student}\n</student>\n` : ""}Passages from my material that may be relevant:\n${context || "(none found)"}\n\nMy question: ${question}\n\nAnswer as my tutor and study companion, in friendly Markdown (under 280 words):\n1. Answer from the passages and cite them like [1].\n2. If something I need isn't in the passages, add it under the heading "Beyond your material:" — accurate and clearly separate.\n3. Where it helps, give one real-life example that fits my field.\n4. Finish with ONE short question that makes me apply or explain the idea (do not give its answer yet).\nIf I seem confused or discouraged, be kind and make the next step small.`,
    },
  ];
  const content = await complete({ system: TEACHER, messages: msgs, maxTokens: 1400, purpose: "tutor", userId, fast: true });
  const used = [...new Set([...content.matchAll(/\[(\d)\]/g)].map((m) => Number(m[1]) - 1))].filter((i) => passages[i]);
  return { content, citations: used.map((i) => ({ n: i + 1, topicId: passages[i].topicId, title: passages[i].topicTitle })) };
}

/** Picks a varied set of questions for a quiz or exam, weighted towards weak topics. */
export function pickQuestions(questions, weights, count, seed) {
  const rand = seeded(seed);
  const byTopic = new Map();
  for (const q of shuffle(questions, rand)) {
    if (!byTopic.has(q.topic_id)) byTopic.set(q.topic_id, []);
    byTopic.get(q.topic_id).push(q);
  }
  const picked = [];
  const topics = [...byTopic.keys()];
  while (picked.length < count && topics.some((t) => byTopic.get(t).length)) {
    // weighted draw of a topic
    const live = topics.filter((t) => byTopic.get(t).length);
    const total = live.reduce((s, t) => s + (weights.get(t) ?? 1), 0);
    let r = rand() * total;
    let chosen = live[0];
    for (const t of live) {
      r -= weights.get(t) ?? 1;
      if (r <= 0) { chosen = t; break; }
    }
    picked.push(byTopic.get(chosen).shift());
  }
  return picked;
}
