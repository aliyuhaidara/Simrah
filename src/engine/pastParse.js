// v2.44 Past papers read by Simrah's own engine (no AI). Most question papers have a clear shape: numbered
// questions ("1.", "Q1", "Question 2"), lettered options ("A.", "(b)", "C)"), sometimes an answer key at the end
// ("ANSWERS: 1. B 2. D …") and mark allocations ("(5 marks)"). This reads that shape directly, so a paper with an
// answer key costs nothing at all, and the AI is asked only for what the paper does not give (the answer to an
// objective question without a key, or a model answer for a written one), in one small batched request.
import { normaliseQuestion } from "./teach.js";

const NUM = /^\s*(?:Q(?:uestion)?\s*\.?\s*)?(\d{1,3})\s*[.):]\s+(\S.*)$/i;
const NUM_ALONE = /^\s*(?:Q(?:uestion)?\s*\.?\s*)(\d{1,3})\s*[.):]?\s*$/i;
const OPT = /^\s*\(?([A-Ea-e])\s*[.)]\s+(\S.*)$/;
const INLINE_OPTS = /(?:^|\s)\(?([A-Ea-e])[.)]\s+(.+?)(?=\s+\(?[A-Ea-e][.)]\s+|$)/g;
const KEY_HEAD = /^\s*(?:answers?(?:\s+key)?|key|marking\s+(?:scheme|guide)|solutions?)\s*[:.\-–]?\s*$/i;
const KEY_PAIR = /(\d{1,3})\s*[.):\-–]?\s*\(?([A-Ea-e])\)?(?=[\s,;]|$)/g;
const MARKS = /\(\s*(\d{1,2})\s*(?:marks?|mks?|pts?|points?)\s*\)|\[\s*(\d{1,2})\s*(?:marks?|mks?)?\s*\]/i;
const YEAR = /\b(19[89]\d|20[0-4]\d)\b/;
const SKIP = /^\s*(?:instructions?|time allowed|duration|answer\s+(?:all|any|question)|candidates?\s|do not|section\s+[a-z0-9]+\s*[:.-]?\s*$|page\s+\d+|turn over|\d+\s*$)/i;

const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();

/** The answer key at the end of a paper, if any: { 1: 1, 2: 3, … } (0-based option index). Pure. */
export function answerKey(lines) {
  const at = lines.findIndex((l) => KEY_HEAD.test(l));
  // A key is a run of "n. X" pairs: after a heading, or a final block that is nothing but pairs.
  const tail = at >= 0 ? lines.slice(at + 1) : lines.slice(-12).filter((l) => /^(\s*\d{1,3}\s*[.):\-–]?\s*\(?[A-Ea-e]\)?[\s,;]*)+$/.test(l));
  const key = {};
  for (const l of tail) for (const m of l.matchAll(KEY_PAIR)) key[Number(m[1])] = "abcde".indexOf(m[2].toLowerCase());
  return { key, start: at >= 0 ? at : tail.length >= 1 && Object.keys(key).length >= 3 ? lines.length - 12 : -1 };
}

/**
 * Reads a past paper's text: { title, year, questions: [{ n, type, prompt, options, answer, marks, explanation,
 * needs }], read: n, keyed: n }. `needs` says what the AI must still add: "answer" (objective, no key) or "model"
 * (written question: a model answer and marking points). Pure.
 */
export function parsePaper(text, { filename = "" } = {}) {
  // Options run together on one line ("A. Lagos B. Abuja C. Kano D. Ibadan", as extracted text often has them) are
  // put back on lines of their own, after the question's words.
  const lines = [];
  for (const raw of String(text || "").replace(/\r/g, "").split("\n").map((l) => l.replace(/\s+$/, "")).filter((l) => l.trim())) {
    const inline = [...raw.matchAll(INLINE_OPTS)];
    if (inline.length >= 3 && inline.every((x, i) => "abcde".indexOf(x[1].toLowerCase()) === i)) {
      const lead = raw.slice(0, inline[0].index).trim();
      if (lead) lines.push(lead);
      lines.push(...inline.map((x) => `${x[1].toUpperCase()}. ${x[2].trim()}`));
    } else lines.push(raw);
  }
  const { key, start } = answerKey(lines);
  const body = start >= 0 ? lines.slice(0, start) : lines;
  const firstQ = body.findIndex((l) => NUM.test(l) || NUM_ALONE.test(l));
  const head = clean(body.slice(0, firstQ >= 0 ? Math.min(firstQ, 4) : 3).filter((l) => !SKIP.test(l)).slice(0, 2).join(" · ")).slice(0, 140);
  // Extracted text joins a paper's opening lines into one: the title ends where the instructions begin.
  const titleText = head.split(/\s*\b(?:instructions?|time allowed|duration|answer\s+(?:all|any|question))\b/i)[0].trim().replace(/[\s·:,-]+$/, "");
  const year = (YEAR.exec(head) || YEAR.exec(filename) || [])[1] || null;

  // Blocks: each numbered question with the lines under it, until the next number.
  const blocks = [];
  let cur = null, expect = 1;
  for (let i = 0; i < body.length; i++) {
    const l = body[i];
    let m = NUM.exec(l), n = m ? Number(m[1]) : null, first = m ? m[2] : "";
    if (!m && NUM_ALONE.test(l)) { n = Number(NUM_ALONE.exec(l)[1]); first = ""; m = true; }
    // A number counts as a new question when it continues the sequence (so "2. Explain…" inside a question's own
    // list of points is not mistaken for question 2 when we are already at question 7).
    if (m && (n === expect || (n > expect && n <= expect + 3) || (!cur && n <= 3))) {
      cur = { n, lines: first ? [first] : [] }; blocks.push(cur); expect = n + 1; continue;
    }
    if (cur && !SKIP.test(l)) cur.lines.push(l);
  }

  const questions = [];
  for (const b of blocks) {
    const stem = [], options = [];
    for (const l of b.lines) {
      const o = OPT.exec(l);
      if (o && (options.length || stem.length) && "abcde".indexOf(o[1].toLowerCase()) === options.length) options.push(clean(o[2]));
      else if (options.length && !o) options[options.length - 1] += " " + clean(l);
      else stem.push(l);
    }
    // Options written on one line: "A. Lagos  B. Abuja  C. Kano  D. Ibadan".
    if (options.length < 2 && stem.length) {
      const last = stem[stem.length - 1];
      const inline = [...last.matchAll(INLINE_OPTS)];
      if (inline.length >= 3 && inline.every((x, i) => "abcde".indexOf(x[1].toLowerCase()) === i)) { options.push(...inline.map((x) => clean(x[2]))); const lead = last.slice(0, inline[0].index).trim(); if (lead) stem[stem.length - 1] = lead; else stem.pop(); }
    }
    let prompt = clean(stem.join(" "));
    const mk = MARKS.exec(prompt);
    const marks = mk ? Number(mk[1] || mk[2]) : null;
    if (prompt.length < 6) continue;
    if (options.length >= 3 && options.length <= 5) {
      const a = key[b.n];
      questions.push({ n: b.n, type: "mcq", prompt, options, answer: Number.isInteger(a) && a >= 0 && a < options.length ? a : null, marks: marks || 1, explanation: "", needs: Number.isInteger(a) && a >= 0 && a < options.length ? "" : "answer" });
    } else {
      prompt = prompt.slice(0, 1600);
      questions.push({ n: b.n, type: (marks || 0) >= 10 || prompt.length > 420 || /\b(discuss|evaluate|critically|examine|explain in detail|describe in detail)\b/i.test(prompt) ? "essay" : "short", prompt, options: [], answer: null, marks: marks || null, explanation: "", needs: "model" });
    }
  }
  return { title: titleText || clean(filename.replace(/\.[a-z0-9]+$/i, "")), year, questions, read: questions.length, keyed: questions.filter((q) => q.type === "mcq" && q.answer !== null).length };
}

/** Is this a paper the built-in reader understood well enough to use (instead of AI extraction)? Pure. */
export const parsedWell = (p, words) => p.read >= 3 && p.read >= Math.min(8, Math.floor(words / 120));

/** A parsed question as the app's question shape (normaliseQuestion), once it has its answer. Pure. */
export function finishQuestion(q, year) {
  const raw = q.type === "mcq"
    ? { type: "mcq", prompt: q.prompt, options: q.options, answer: q.answer, explanation: q.explanation || "Answer from the paper's own key.", marks: q.marks || 1 }
    : { type: q.type, prompt: q.prompt, answer: q.answer || "", points: q.points || [], marks: q.marks || (q.type === "essay" ? 15 : 5), explanation: q.explanation || "Marks go to each point stated clearly with an example." };
  const n = normaliseQuestion(raw);
  return n ? { ...n, year: year || null, basis: "" } : null;
}

/** The compact request for what the paper doesn't give: ~120 tokens per question instead of a full rewrite. */
export function fillPrompt(courseTitle, qs) {
  return `Course: ${courseTitle}
These questions come from a real past paper. For each, give ONLY what is asked, briefly and accurately (plain text, no LaTeX; symbols like × ÷ √ ² π ≤ ≥).
${qs.map((q) => q.type === "mcq" ? `#${q.n} [objective] ${q.prompt}\n${q.options.map((o, i) => `${"ABCDE"[i]}. ${o}`).join("\n")}` : `#${q.n} [written, ${q.marks || "?"} marks] ${q.prompt}`).join("\n\n")}

Return ONLY JSON: {"a":[{"n":1,"k":0,"why":"one-sentence reason"} for objective (k = 0-based index of the right option), {"n":2,"ans":"model answer, at most 120 words","pts":["3–5 short marking points"]} for written]}`;
}
