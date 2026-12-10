import { completeJson, completeJsonFull } from "./ai.js";
import { searchPassages } from "./builtin.js";
import { normaliseQuestion } from "./teach.js";
import { clip } from "./text.js";
import { finishQuestion, fillPrompt, parsePaper, parsedWell } from "./pastParse.js";

/*
 * Past questions for a course, two ways:
 *  - from a paper the learner uploads (kept faithful to the paper, with worked answers added), and
 *  - from the web: the AI searches for real past papers for the exam and writes practice questions in their
 *    style, with links to what it found. Those are labelled "based on past papers" — they are not passed off
 *    as verbatim copies, and the learner can open the sources to see the originals.
 */

const EXAMINER = `You are an experienced examiner and tutor. You prepare students for real exams with accurate questions, correct answers and clear worked solutions.
- Be accurate. Work every answer out yourself and double-check it. Never invent facts, figures or sources.
- Plain text only (no LaTeX): use × ÷ √ ² ³ ½ π ≤ ≥ and write fractions like (a + b)/c.
- Explanations are worked solutions a student can learn from: show the reasoning, not just the result.`;

const SHAPES = `Each question is ONE of these shapes:
{"type":"mcq","prompt":"question","options":["first option","second","third","fourth"],"answer":0,"explanation":"worked solution","marks":1,"year":"2023","basis":""}
{"type":"tf","prompt":"True or false: statement","answer":true,"explanation":"...","marks":1,"year":null,"basis":""}
{"type":"fill","prompt":"sentence with _____ for the missing word(s)","answer":"missing words","explanation":"...","marks":1,"year":null,"basis":""}
{"type":"short","prompt":"question answered in 1–3 sentences or one calculation","answer":"model answer","points":["marking points"],"marks":3,"explanation":"worked solution","year":null,"basis":""}
{"type":"scenario","prompt":"the case/scenario, then what is required","answer":"model answer","points":["marking points"],"marks":8,"explanation":"...","year":null,"basis":""}
{"type":"essay","prompt":"discuss / explain / evaluate question","answer":"model answer","points":["marking points"],"marks":15,"explanation":"...","year":null,"basis":""}
"answer" for mcq is the 0-based index of the correct option (options without their letters). Use the paper's own mark allocation when it shows one.`;

const promptKey = (q) => q.prompt.toLowerCase().replace(/\W+/g, " ").trim().slice(0, 140);

/** Drops repeats (the same question found twice, e.g. in overlapping parts of a paper). */
function dedupe(questions) {
  const seen = new Set();
  return questions.filter((q) => !seen.has(promptKey(q)) && seen.add(promptKey(q)));
}

/** Validates the model's questions and keeps the year / "modelled on" note with each. */
function tidy(list) {
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const q = normaliseQuestion(raw);
    if (!q) continue;
    const year = /^(19|20)\d{2}$/.test(String(raw.year || "").trim()) ? String(raw.year).trim() : null;
    out.push({ ...q, year, basis: typeof raw.basis === "string" ? raw.basis.trim().slice(0, 200) : "" });
  }
  return dedupe(out);
}

/** Splits a long paper into pieces at paragraph breaks so each fits comfortably in one request. */
export function paperChunks(text, size = 12000, max = 4) {
  const paras = String(text).split(/\n\s*\n/);
  const chunks = [];
  let cur = "";
  for (const p of paras) {
    if (cur && cur.length + p.length > size) {
      chunks.push(cur);
      cur = "";
    }
    cur += (cur ? "\n\n" : "") + (p.length > size ? p.slice(0, size) : p);
  }
  if (cur.trim()) chunks.push(cur);
  return chunks.slice(0, max);
}

/** Turns the text of an uploaded past paper into practice questions with worked answers. */
export async function extractPastQuestions({ text, courseTitle, filename, userId, onProgress }) {
  const chunks = paperChunks(text);
  const questions = [];
  let title = "";
  let year = null;
  let lastError;
  for (const [i, chunk] of chunks.entries()) {
    onProgress?.(i / chunks.length);
    try {
      const raw = await completeJson({
        system: EXAMINER,
        messages: [{ role: "user", content: `Course: ${courseTitle}\nFile: ${filename}\n\n<paper part="${i + 1} of ${chunks.length}">\n${chunk}\n</paper>\n\nThis is a past question paper (it may include a marking guide) that the student uploaded. Pull out every distinct exam question in this part.\n- Keep each question's wording faithful to the paper; only fix obvious scanning errors.\n- Multiple-choice: keep the paper's options. If the paper gives the key, use it; otherwise work out the right answer yourself.\n- Sub-questions (a), (b), (c) become separate questions, each repeating enough of the shared scenario to stand alone.\n- Write a worked solution in "explanation" for every question, and marking points for written questions.\n- Skip instructions to candidates, cover pages and anything that is not a question.\n\nReturn ONLY JSON: {"paper": {"title": "what this paper is, e.g. ICAN Foundation – Business Law, May 2023", "year": "2023 or null"}, "questions": [ ... ]}\n${SHAPES}` }],
        maxTokens: 9000,
        purpose: "past-paper",
        userId,
      });
      title ||= typeof raw.paper?.title === "string" ? raw.paper.title.trim().slice(0, 140) : "";
      year ||= /^(19|20)\d{2}$/.test(String(raw.paper?.year || "")) ? String(raw.paper.year) : null;
      questions.push(...tidy(raw.questions).map((q) => ({ ...q, year: q.year || year })));
    } catch (error) {
      lastError = error;
    }
  }
  if (!questions.length) throw lastError || new Error("No questions could be found in this file. Is it a question paper?");
  return { title, year, questions: dedupe(questions) };
}

/** Searches the web for past papers for this course and writes practice questions in their style. */
export async function findPastQuestions({ courseTitle, hint, topicTitles = [], student = "", userId, count = 15 }) {
  const { data, sources } = await completeJsonFull({
    system: EXAMINER,
    web: true,
    messages: [{ role: "user", content: `${student ? `<student>\n${student}\n</student>\n` : ""}Course / paper: ${courseTitle}${hint ? `\nThe student says the exam is: ${hint}` : ""}\nTopics in the student's material:\n${topicTitles.slice(0, 30).map((t) => "- " + t).join("\n")}\n\nSearch the web for PAST EXAM QUESTIONS for this course or professional paper: official past papers, pilot/specimen papers, examiners' reports and reputable revision sites. Prefer the student's own exam body, country and level when they are known.\n\nThen write ${count} practice questions that mirror what those past papers really ask: the same topics, question style, difficulty and mark allocation, in the proportions the real exam uses (not multiple choice only unless the real exam is).\n- Write each question in your own words. Do not copy passages from the papers.\n- "basis" says briefly what each question is modelled on, e.g. "ICAN Foundation, Nov 2022, Q3 style" — only when you actually found it; otherwise "".\n- "year" only when it is modelled on a paper from that year.\n- Give a worked solution for every question and marking points for written ones.\n- If you could not find real past questions for this exact course, set "found" to false, say so honestly in "note", and base the questions on the published syllabus and the usual exam format instead.\n\nReturn ONLY JSON, no other text: {"found": true, "exam": "the exam these are modelled on", "note": "one or two sentences: what you found and from where", "questions": [ ... ]}\n${SHAPES}` }],
    maxTokens: 9000,
    purpose: "past-web",
    userId,
  }, 1);
  const questions = tidy(data.questions);
  if (!questions.length) throw new Error("The search did not return usable questions. Try again, or add the exam body and level (e.g. “ICAN Skills level”).");
  return {
    found: data.found !== false,
    exam: typeof data.exam === "string" ? data.exam.trim().slice(0, 140) : "",
    note: typeof data.note === "string" ? data.note.trim().slice(0, 500) : "",
    questions,
    sources,
  };
}

/** Files each past question under the lesson it best belongs to, so results feed that lesson's mastery. */
export function assignTopic(question, topics) {
  if (!topics.length) return null;
  const hit = searchPassages(clip(`${question.prompt} ${typeof question.answer === "string" ? question.answer : ""} ${question.explanation || ""}`, 1200), topics, 1)[0];
  return hit?.topicId || topics[0].id;
}

/**
 * v2.44 An uploaded past paper, the low-AI way. Simrah's own reader (pastParse.js) pulls out the questions, options,
 * marks and any answer key, so a paper with a key costs nothing. What the paper doesn't give is asked for in small
 * batches (~120 tokens a question); with the AI off or failing, a written question's answer comes from the matching
 * part of the learner's own course notes. A paper the reader can't follow (an unusual layout or a poor scan) falls
 * back to the AI reading it, with a smaller budget than before.
 * Returns { title, year, questions, engine: "builtin"|"mixed"|"ai", aiQuestions }.
 */
export async function readPaper({ text, courseTitle, filename, userId, onProgress, topics = [], useAi = true }) {
  const p = parsePaper(text, { filename });
  const words = String(text).split(/\s+/).length;
  if (!parsedWell(p, words)) {
    if (!useAi) throw new Error("Simrah couldn't find numbered questions in this file, and the AI is off. Try a clearer copy.");
    const r = await extractPastQuestions({ text, courseTitle, filename, userId, onProgress });
    return { ...r, engine: "ai", aiQuestions: r.questions.length };
  }
  const todo = p.questions.filter((q) => q.needs);
  let asked = 0;
  if (todo.length && useAi) {
    const batches = [];
    for (let i = 0; i < todo.length && batches.length < 6; i += 15) batches.push(todo.slice(i, i + 15));
    for (const [i, batch] of batches.entries()) {
      onProgress?.(i / batches.length);
      try {
        const raw = await completeJson({ system: EXAMINER, messages: [{ role: "user", content: fillPrompt(courseTitle, batch) }], maxTokens: 160 * batch.length + 400, purpose: "past-fill", userId, fast: true });
        asked += batch.length;
        const byN = new Map((Array.isArray(raw?.a) ? raw.a : []).map((x) => [Number(x?.n), x]));
        for (const q of batch) {
          const x = byN.get(q.n);
          if (!x) continue;
          if (q.type === "mcq" && Number.isInteger(x.k) && x.k >= 0 && x.k < q.options.length) { q.answer = x.k; q.explanation = typeof x.why === "string" ? x.why.slice(0, 600) : ""; q.needs = ""; }
          else if (q.type !== "mcq" && typeof x.ans === "string" && x.ans.trim()) { q.answer = x.ans.trim().slice(0, 1400); q.points = (Array.isArray(x.pts) ? x.pts : []).map((t) => String(t).slice(0, 200)).filter(Boolean).slice(0, 6); q.needs = ""; }
        }
      } catch { /* the rest still come from the paper and the notes */ }
    }
  }
  // Still missing: a written question's answer from the learner's own notes (free); an objective one without a key is
  // kept out rather than guessed.
  for (const q of p.questions) {
    if (q.needs !== "model" || !topics.length) continue;
    const hit = searchPassages(clip(q.prompt, 600), topics, 1)[0];
    const passage = hit?.text || "";
    if (passage) { q.answer = clip(String(passage), 900); q.explanation = "Model answer drawn from your course notes: add your own examples."; q.needs = ""; }
  }
  const questions = p.questions.filter((q) => !q.needs).map((q) => finishQuestion(q, p.year)).filter(Boolean);
  if (!questions.length) throw new Error("No questions could be prepared from this file. Is it a question paper?");
  return { title: p.title, year: p.year, questions: dedupe(questions), engine: asked ? "mixed" : "builtin", aiQuestions: asked };
}
