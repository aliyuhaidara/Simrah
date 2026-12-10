import { createHash } from "node:crypto";
import { db, json, now, parse } from "./db.js";

/*
 * The answer bank: AI answers kept so the next learner who asks the same thing gets it instantly, at no AI cost.
 *  - Quick Solve: by the exact photo, and by the question's words (so a typed question finds an answer first
 *    worked out from someone's photo). Answers the AI was unsure about are never kept.
 *  - Past questions from the web: by course and exam, for 60 days.
 * School lessons and Islamic books were already written once and shared; this does the same for the rest.
 */
const KEEP = 20000; // entries of each kind; the least recently used go first
const PAST_DAYS = 180; // v2.44 exam styles change slowly: past questions found on the web are reused for six months

const sha = (s) => createHash("sha256").update(s).digest("hex").slice(0, 40);
/** The words of a question with case, spacing and punctuation taken away. */
export const normalise = (t) => String(t || "").toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}+\-×÷=<>%.^√²³]+/gu, " ").replace(/\s+/g, " ").trim();
const textKey = (kind, mode, t) => { const n = normalise(t); return n.length >= 12 ? `${kind}:${sha(`${mode}|${n}`)}` : null; };
const fileKey = (kind, mode, file) => (file?.data ? `${kind}:f:${sha(`${mode}|${file.data}`)}` : null);

function get(key, maxAgeDays = 0) {
  if (!key) return null;
  const row = db.get("SELECT * FROM answer_bank WHERE key=?", key);
  if (!row) return null;
  if (maxAgeDays && Date.now() - Date.parse(row.created_at) > maxAgeDays * 86400000) return null;
  db.run("UPDATE answer_bank SET hits=hits+1, used_at=? WHERE key=?", now(), key);
  return parse(row.data, null);
}
function put(key, kind, data) {
  if (!key) return;
  db.run("INSERT INTO answer_bank (key, kind, data, hits, created_at, used_at) VALUES (?,?,?,0,?,?) ON CONFLICT(key) DO UPDATE SET data=excluded.data, created_at=excluded.created_at, used_at=excluded.used_at",
    key, kind, json(data), now(), now());
}
function prune(kind) {
  db.run("DELETE FROM answer_bank WHERE kind=? AND key NOT IN (SELECT key FROM answer_bank WHERE kind=? ORDER BY used_at DESC LIMIT ?)", kind, kind, KEEP);
}

/** A kept Quick Solve answer for this photo or these words, or null. */
export function lookupSolve({ question = "", file = null, mode = "steps" }) {
  return get(fileKey("solve", mode, file)) || (file ? null : get(textKey("solve", mode, question)));
}
/** Keeps a Quick Solve answer under the photo, the typed words and the question as Simrah read it. */
export function rememberSolve({ question = "", file = null, mode = "steps" }, out) {
  if (!out?.solution || out.confidence === "low") return;
  const data = { question: out.question, subject: out.subject, answer: out.answer, solution: out.solution, check: out.check, similar: out.similar, confidence: out.confidence, others: out.others || [] };
  db.tx(() => {
    put(fileKey("solve", mode, file), "solve", data);
    if (!file) put(textKey("solve", mode, question), "solve", data);
    // A photo with several questions is only reusable as the same photo; a single clear question by its words too.
    if (!data.others.length) put(textKey("solve", mode, out.question), "solve", data);
  });
  prune("solve");
}

// v2.44 the course code is left out ("ECO 201 Introductory Microeconomics" and "Introductory Microeconomics" share).
const courseWords = (t) => normalise(String(t || "").replace(/^\s*[A-Za-z]{2,4}\s*-?\s*\d{3}[A-Za-z]?\s*[:\-–]?\s*/, "").replace(/\s*·.*$/, ""));
const pastKey = (courseTitle, hint) => (courseWords(courseTitle).length >= 3 ? `past:${sha(`${courseWords(courseTitle)}|${normalise(hint)}`)}` : null);
/** Web past questions already found for this course and exam (within 60 days), or null. */
export const lookupPast = (courseTitle, hint) => get(pastKey(courseTitle, hint), PAST_DAYS);
export function rememberPast(courseTitle, hint, result) {
  if (!result?.questions?.length) return;
  put(pastKey(courseTitle, hint), "past", result);
  prune("past");
}

/**
 * v2.44 An uploaded past paper, kept by its words: the next learner who uploads the same paper (any copy of it, any
 * course) gets the questions and answers at once, with no AI. Only the paper's own questions are kept.
 */
const paperKey = (text) => { const n = normalise(text); return n.length >= 200 ? `paper:${sha(n.slice(0, 20000))}` : null; };
export const lookupPaper = (text) => get(paperKey(text));
export function rememberPaper(text, result) {
  if (!result?.questions?.length) return;
  put(paperKey(text), "paper", { title: result.title, year: result.year, questions: result.questions });
  prune("paper");
}

/** For the command centre: how many answers are kept and how many AI calls reusing them saved. */
export function answerBankStats() {
  const r = db.get("SELECT COUNT(*) AS kept, COALESCE(SUM(hits),0) AS reused FROM answer_bank");
  return { kept: r.kept, reused: r.reused };
}
