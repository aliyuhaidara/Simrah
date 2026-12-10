import { completeJson } from "./ai.js";
import { clip } from "./text.js";

/*
 * v1.13 Oral exam (viva). Simrah examines the learner out loud on their own course, one question at a time, the way
 * a real oral examiner or interview panel does: she listens to the answer, says briefly what was good or missing,
 * probes a weak answer with a follow-up, then moves to the next topic. At the end she gives a short report.
 * One AI call per answer (the last one also writes the report), on the fast model so it feels like a conversation.
 */
export const VIVA_QUESTIONS = 5;

const EXAMINER = `You are Simrah, a warm but rigorous oral examiner. You are giving a student a short viva (oral exam) on their own course material, spoken out loud: your words are read aloud by the phone and the student answers by speaking (their answer arrives through speech-to-text) or by typing.
Rules:
- Ask ONE clear question at a time, the kind a real examiner asks aloud: "explain", "why", "what would happen if", "give an example from real life", "how is X different from Y". Never a list of questions, never multiple choice.
- Keep everything short and natural to hear: questions under 35 words, feedback under 45 words, no Markdown, no symbols, no LaTeX, no bullet points.
- Mark each answer out of 10 for understanding, not wording. Speech-to-text makes spelling and grammar slips; ignore them and judge the ideas. An answer that only repeats the question, or says "I don't know", gets 0 to 2.
- Feedback: first what was right, then the one most important thing missing or wrong, in plain words. Be encouraging and honest; never sarcastic.
- A follow-up probes the same topic more deeply or helps the student repair a weak answer. Ask at most one follow-up per topic.
- Base questions on the material given. You may ask how it applies in real life, at the student's level and in a Nigerian setting where it fits.
- Match the student: secondary school students get a friendly teacher's tone; university students a lecturer's; professionals get a panel interviewer's tone with workplace scenarios.`;

const material = (t) => `<topic title="${String(t.title).replace(/"/g, "'")}">\n${t.keyPoints?.length ? `Key points: ${t.keyPoints.join("; ")}\n` : ""}${clip(t.text || "", 2600)}\n</topic>`;
const transcriptOf = (turns) => turns.filter((t) => t.answer != null).map((t, i) => `Q${i + 1} (${t.topicTitle}): ${t.question}\nStudent: ${t.answer || "(no answer)"}\nMarks: ${t.marks}/10`).join("\n\n");

const text = (v, max) => (typeof v === "string" ? v.replace(/[*#_`>]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "");
const marksOf = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(10, Math.round(Number(v)))) : 0);
const list = (v, n, max = 160) => (Array.isArray(v) ? v : []).map((x) => text(String(x), max)).filter(Boolean).slice(0, n);

/** The opening question, on the first topic. */
export async function vivaOpen({ courseTitle, topic, student = "", userId }) {
  const raw = await completeJson({
    system: EXAMINER,
    messages: [{ role: "user", content: `${student ? `<student>\n${student}\n</student>\n` : ""}Course: ${courseTitle}\n${material(topic)}\n\nGreet the student in one short sentence (say this is a short oral exam of ${VIVA_QUESTIONS} questions), then ask your first question on this topic.\nReturn ONLY JSON: {"greeting": "one sentence", "question": "your question"}` }],
    maxTokens: 900, purpose: "viva", userId, fast: true,
  });
  const question = text(raw?.question, 400);
  if (!question) throw new Error("No question came back.");
  return { greeting: text(raw?.greeting, 200), question };
}

/**
 * Marks the latest answer and asks the next question, or (when `last`) marks it and writes the report.
 * turns: [{ topicTitle, question, answer, marks }] — the latest one holds the answer being marked.
 */
export async function vivaAnswer({ courseTitle, topic, nextTopic, turns, last, followUpUsed, student = "", userId }) {
  const current = turns.at(-1);
  const earlier = transcriptOf(turns.slice(0, -1));
  const nextAsk = last ? "" : !followUpUsed
    ? `Then ask the next question: if the answer scored 6 or less, a follow-up on the same topic; otherwise ${nextTopic ? "a new question on the next topic below" : "a harder question on the same topic"}.`
    : nextTopic ? "Then ask a question on the next topic below." : "Then ask one more question on the same topic, from a different angle.";
  const schema = last
    ? `{"marks": 0, "feedback": "on this answer", "report": {"verdict": "two sentences: how the student did overall, as a kind examiner would say it", "strengths": ["up to 3 short points"], "gaps": ["up to 3 short points to work on"], "tip": "one practical thing to do before the real exam"}}`
    : `{"marks": 0, "feedback": "on this answer", "followUp": true, "question": "the next question"}`;
  const raw = await completeJson({
    system: EXAMINER,
    messages: [{ role: "user", content: `${student ? `<student>\n${student}\n</student>\n` : ""}Course: ${courseTitle}\n${material(topic)}\n${!last && nextTopic ? `Next topic:\n${material(nextTopic)}\n` : ""}${earlier ? `\nSo far:\n${earlier}\n` : ""}\nLatest question: ${current.question}\nStudent's answer: ${current.answer || "(no answer)"}\n\nMark the latest answer and give your feedback. ${last ? `This was the last question: also write the student's report on the whole viva.` : nextAsk}\nReturn ONLY JSON: ${schema}` }],
    maxTokens: last ? 1600 : 900, purpose: "viva", userId, fast: true,
  });
  const out = { marks: marksOf(raw?.marks), feedback: text(raw?.feedback, 400) || "Thank you." };
  if (last) {
    const r = raw?.report || {};
    out.report = { verdict: text(r.verdict, 400), strengths: list(r.strengths, 3), gaps: list(r.gaps, 3), tip: text(r.tip, 300) };
  } else {
    out.question = text(raw?.question, 400);
    out.followUp = !!raw?.followUp && !followUpUsed;
    if (!out.question) throw new Error("No next question came back.");
  }
  return out;
}

/** v1.13 Mistake notebook: why a learner got one question wrong, and how not to again. */
export const MISTAKE_TYPES = {
  concept: "Didn't understand the idea",
  misread: "Misread the question",
  confused: "Mixed it up with a similar idea",
  memory: "Forgot a fact or step",
  careless: "Careless slip",
  guess: "Guessed",
};
export async function explainMistake({ question, options, correct, given, explanation, topicTitle, student = "", userId }) {
  const raw = await completeJson({
    system: `You are Simrah, a patient tutor who is very good at diagnosing why a student got a question wrong. Look at the question, the right answer and the student's answer, and work out the most likely reason. Be specific to THIS mistake, kind and brief. Plain text, no Markdown, no LaTeX.`,
    messages: [{ role: "user", content: `${student ? `<student>\n${student}\n</student>\n` : ""}Topic: ${topicTitle}\nQuestion: ${question}\n${options?.length ? `Options: ${options.map((o, i) => `${String.fromCharCode(65 + i)}. ${o}`).join("  ")}\n` : ""}Right answer: ${correct}\nStudent's answer: ${given || "(not recorded)"}\n${explanation ? `Explanation: ${clip(explanation, 600)}\n` : ""}\nReturn ONLY JSON: {"type": "one of ${Object.keys(MISTAKE_TYPES).join(", ")}", "why": "1–2 sentences: why the student's answer is wrong and what they were probably thinking", "fix": "1 sentence: how to get questions like this right next time", "hook": "a short memorable line, rhyme or picture to remember the right idea"}` }],
    maxTokens: 700, purpose: "mistake", userId, fast: true,
  });
  const type = Object.hasOwn(MISTAKE_TYPES, raw?.type) ? raw.type : "concept";
  return { type, label: MISTAKE_TYPES[type], why: text(raw?.why, 400), fix: text(raw?.fix, 300), hook: text(raw?.hook, 200) };
}
