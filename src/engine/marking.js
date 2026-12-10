import { completeJson } from "./ai.js";
import { clip } from "./text.js";

/*
 * Examiner marking: the learner photographs a theory, essay or working answer they wrote by hand, and Simrah marks
 * it the way a real examiner would: against the points a marking scheme rewards, with the marks shown, where marks
 * were lost, what was good, and a full-mark answer to compare with.
 */
export const MARK_EXAMS = {
  waec: "WAEC (WASSCE)",
  neco: "NECO (SSCE)",
  bece: "BECE (Junior WAEC)",
  university: "University, polytechnic or college exam",
  professional: "Professional exam (ICAN, ACCA, CIBN, CIPM and similar)",
  other: "Other / not sure",
};

const EXAMINER = `You are Simrah, an experienced chief examiner who has marked WAEC, NECO and BECE scripts, university exams and professional papers for years. You mark a student's handwritten answer fairly and exactly as a real examiner would, then help them earn every mark next time.
Rules:
- Read the student's handwriting carefully. Write what they actually wrote in "transcript" (tidy obvious spelling slips only). If a part is unreadable, say so; never invent what they wrote.
- Build the marking scheme first: the points, steps or features this question rewards, with the marks for each, using the real exam's conventions (method marks and accuracy marks for calculations; content, organisation, expression and mechanics for essays; one mark per valid, well-explained point for theory, and so on).
- Award marks strictly for what is on the page. Give credit for correct alternative methods and valid points the scheme did not list. Do not reward length, repetition or padding.
- If the question is not shown, work out from the answer what it most likely was, say so in "question", and mark against that.
- If total marks are given, mark out of that. Otherwise use the usual allocation for this kind of question in that exam.
- Grade: for WAEC, NECO or BECE give the grade the percentage would usually earn (A1 75–100, B2 70–74, B3 65–69, C4 60–64, C5 55–59, C6 50–54, D7 45–49, E8 40–44, F9 below 40). For other exams give a short band such as "Distinction", "Credit", "Pass" or "Fail".
- Be encouraging but honest. Plain text maths, never LaTeX. The model answer is in Markdown and is what a full-mark answer looks like in this exam, at the student's level.
- If what you were sent is not a written answer at all, set "notAnswer" to true and explain briefly in "verdict".`;

const SCHEMA = `Return ONLY a JSON object with exactly these keys:
{"notAnswer": false, "question": "the question as given or as you inferred it", "subject": "2–3 words", "transcript": "what the student wrote", "total": 10, "score": 6, "grade": "B3", "verdict": "two sentences: overall judgement, in the voice of a kind examiner", "scheme": [{"point": "what the scheme rewards", "max": 2, "awarded": 1, "comment": "why this mark, quoting the student where helpful"}], "lost": ["each specific reason marks were lost, most costly first"], "strengths": ["what the student did well"], "modelAnswer": "Markdown: a full-mark answer", "tips": ["2–4 exam tips for this kind of question"], "confidence": "high | medium | low"}`;

const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.round(Number(v) * 2) / 2) : 0);
const list = (v, max, n) => (Array.isArray(v) ? v : []).map((x) => text(String(x), max)).filter(Boolean).slice(0, n);

/** files: [{ mime, data (base64) }] — the answer pages (and the question, if photographed). */
export async function markAnswer({ question = "", files = [], exam = "other", subject = "", marks = 0, student = "", userId }) {
  const parts = files.map((f) => (f.mime === "application/pdf" ? { pdf: { data: f.data } } : { image: { mime: f.mime, data: f.data } }));
  parts.push({ text: `${student ? `<student>\n${student}\n</student>\n` : ""}Exam: ${MARK_EXAMS[exam] || MARK_EXAMS.other}\n${subject ? `Subject: ${clip(subject, 80)}\n` : ""}${marks ? `Total marks for this question: ${marks}\n` : ""}${question ? `The question:\n${clip(question, 4000)}\n` : "The question is not typed: it may be in the pictures, otherwise infer it.\n"}\nThe student's handwritten answer is in the attached picture${files.length > 1 ? "s (in page order)" : ""}. Mark it.\n\n${SCHEMA}` });
  const raw = await completeJson({ system: EXAMINER, messages: [{ role: "user", parts }], maxTokens: 7000, purpose: "marking", userId, smart: true });
  if (raw.notAnswer === true) return { notAnswer: true, verdict: text(raw.verdict, 600) || "That doesn't look like a written answer. Take a clear photo of the page you wrote." };
  const scheme = (Array.isArray(raw.scheme) ? raw.scheme : []).map((p) => ({ point: text(p?.point, 300), max: num(p?.max), awarded: num(p?.awarded), comment: text(p?.comment, 400) }))
    .filter((p) => p.point).map((p) => ({ ...p, awarded: Math.min(p.awarded, p.max || p.awarded) })).slice(0, 20);
  let total = num(raw.total) || num(marks) || scheme.reduce((n, p) => n + p.max, 0);
  let score = Math.min(num(raw.score), total || num(raw.score));
  if (!total) throw new Error("No marks came back. Please try again.");
  return {
    notAnswer: false,
    question: text(raw.question, 3000) || clip(question, 3000) || "Question from your picture",
    subject: text(raw.subject, 60) || text(subject, 60),
    transcript: text(raw.transcript, 6000),
    total, score,
    grade: text(raw.grade, 20),
    verdict: text(raw.verdict, 600),
    scheme,
    lost: list(raw.lost, 300, 10),
    strengths: list(raw.strengths, 300, 8),
    modelAnswer: text(raw.modelAnswer, 10000),
    tips: list(raw.tips, 300, 5),
    confidence: ["high", "medium", "low"].includes(raw.confidence) ? raw.confidence : "medium",
  };
}
