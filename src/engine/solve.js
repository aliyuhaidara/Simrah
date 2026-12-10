import { complete, completeJson } from "./ai.js";
import { clip } from "./text.js";

/*
 * Quick Solve: the learner snaps, uploads or types any question — maths, a puzzle, an exam question, a general
 * question — and gets the answer with the working. "Hints only" keeps the thinking with the learner.
 */

const SOLVER = `You are Simrah, a brilliant and patient tutor. Learners bring you any question — maths, science, accounting, economics, law, programming, statistics, puzzles, riddles, essay questions, general knowledge — and you solve it so they understand the solution.
Rules:
- Read the question carefully, from the picture or file if there is one. If there are several questions, solve the one that is marked or clearest (otherwise the first) and list the rest in "others".
- Work it out properly and re-check the final answer before you give it. If the question is unreadable or ambiguous, say what is unclear and solve the most likely reading.
- Plain text only, never LaTeX: use × ÷ √ ² ³ ½ π ≤ ≥ ≠ and write fractions like (a + b)/c. Put each line of working on its own line.
- The solution is Markdown: numbered steps, short sentences, **bold** the result of each step. A learner on a phone must be able to follow it.
- Be accurate. If you are not sure, say so and set confidence to "low" rather than guessing.
- If the learner profile is given, pitch the explanation at their level. Never mention the profile.
- If what you were given is not a question at all, say so briefly in "solution" and leave "answer" empty.`;

export const SOLVE_MODES = {
  steps: "Solve it step by step and give the final answer.",
  answer: "Give the final answer first, then the shortest working that justifies it (3–5 lines).",
  explain: "Solve it and explain every step as if to someone meeting this topic for the first time: say why each step is done, define any term, and use one everyday comparison.",
  hint: "Do NOT give the final answer. Give three graded hints that lead the learner to solve it themselves: (1) what the question is really asking, (2) the method or rule to use, (3) the first step worked out. Leave \"answer\" as an empty string.",
};

const SCHEMA = `Return ONLY a JSON object with exactly these keys:
{"question": "the question exactly as you read it (tidy up scanning errors)", "subject": "2–3 words, e.g. Algebra, Company law, Logic puzzle", "answer": "the final answer in one or two lines", "solution": "Markdown as described", "check": "one line: how to check the answer, or the mistake people usually make", "similar": "one similar question for the learner to try next (no answer)", "confidence": "high | medium | low", "others": ["any other questions you could see but did not solve, shortened"]}`;

const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** file: { mime, data (base64) } for a photo or a PDF; question: typed text. At least one is needed. */
export async function solveQuestion({ question = "", file = null, mode = "steps", student = "", userId }) {
  const parts = [];
  if (file) parts.push(file.mime === "application/pdf" ? { pdf: { data: file.data } } : { image: { mime: file.mime, data: file.data } });
  parts.push({ text: `${student ? `<student>\n${student}\n</student>\n` : ""}${question ? `The learner wrote:\n${clip(question, 6000)}\n\n` : ""}${file ? "The question is in the attached picture or file.\n\n" : ""}${SOLVE_MODES[mode] || SOLVE_MODES.steps}\n\n${SCHEMA}` });
  const raw = await completeJson({ system: SOLVER, messages: [{ role: "user", parts }], maxTokens: 6000, purpose: "solve", userId, smart: true });
  const solution = text(raw.solution, 12000);
  if (!solution) throw new Error("No solution came back. Please try again.");
  return {
    question: text(raw.question, 4000) || clip(question, 4000) || "Question from your picture",
    subject: text(raw.subject, 60),
    answer: mode === "hint" ? "" : text(raw.answer, 1200),
    solution,
    check: text(raw.check, 500),
    similar: text(raw.similar, 800),
    confidence: ["high", "medium", "low"].includes(raw.confidence) ? raw.confidence : "medium",
    others: (Array.isArray(raw.others) ? raw.others : []).map((o) => text(String(o), 300)).filter(Boolean).slice(0, 6),
  };
}

/** A follow-up about a solved question ("why step 3?", "explain simpler", "check my answer"). */
export async function solveFollowUp({ solve, thread = [], message, student = "", userId }) {
  return complete({
    system: SOLVER,
    messages: [
      { role: "user", content: `${student ? `<student>\n${student}\n</student>\n` : ""}Question:\n${clip(solve.question, 4000)}` },
      { role: "assistant", content: `${solve.answer ? `Answer: ${solve.answer}\n\n` : ""}${clip(solve.solution, 8000)}` },
      ...thread.slice(-8).map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: clip(m.content, 3000) })),
      { role: "user", content: `${clip(message, 2000)}\n\n(Reply in friendly Markdown, under 250 words, plain-text maths. If I gave my own answer or working, check it and show me exactly where it went right or wrong.)` },
    ],
    maxTokens: 1800,
    purpose: "solve-followup",
    userId,
    fast: true,
  });
}
