import { createHash } from "node:crypto";
import { aiEnabled } from "./config.js";
import { db, json, now } from "./db.js";
import { completeJson } from "./engine/ai.js";
import { getSetting, putSetting } from "./settings.js";

/*
 * v2.13 — long, foundation-first school lessons.
 *  - A lesson for a school or IJMB topic is at least 15 minutes of reading (1,800 words at 120 words a minute).
 *  - The curriculum gives one line per topic, which is too thin for 15 minutes. Before a lesson is written, Simrah
 *    expands that line into a detailed outline (prerequisites, sub-topics, local examples, exam focus, common
 *    mistakes), keeps it, and the lesson is written from it.
 *  - The tap-through player shows the whole lesson section by section instead of a few short cards.
 */

// v2.45 school lessons come from the compact kernel (about 700–1,200 words, 6–10 minutes); only lessons far shorter
// than that are rewritten.
export const MIN_WORDS = 600;
export const LONG_TRACKS = ["class", "bece", "waec", "neco", "jamb", "ijmb"];
export const isLongTrack = (track) => LONG_TRACKS.includes(track);
export const wordsIn = (text) => String(text || "").trim().split(/\s+/).filter(Boolean).length;
export const readingMinutes = (words) => Math.max(1, Math.round((Number(words) || 0) / 120));

/** The background Simrah teaches to: many learners here are rebuilding gaps from earlier classes. */
export const FOUNDATION_BRIEF = `Learner background: many of these learners come from Northern Nigerian schools where earlier classes were thin (large classes, few teachers and laboratories, lost school days). Never assume an earlier topic was learned: re-teach each prerequisite briefly and kindly before using it. Use short sentences, explain every technical word the first time it appears, and move in small steps. Take examples from life they know: farming (millet, sorghum, groundnuts, cattle, irrigation), markets and trading, tailoring, building, mobile money, solar power, the harmattan, Sallah and Ramadan, school, mosque and church. Use a mix of names (Hauwa, Musa, Aisha, Ibrahim, Chinedu, Grace) and Nigerian money (₦). Do not translate into Hausa unless you are certain of the word.`;

/** What the lesson writer is told about length and structure. */
export const LONG_LESSON_RULES = `Length and shape: the explanation is a complete lesson of 2,200–2,800 words (a learner reads it in 18–23 minutes at 120 words per minute). Never summarise: teach. Use ### headings, short paragraphs and lists. Use these sections in order: Why this matters; What you need to know first (re-teach the prerequisites); The core idea, step by step (several ### sub-sections, one idea each); Worked example (calculation topics only); Common mistakes and how to avoid them; How examiners ask it (WAEC, NECO, JAMB or IJMB style, with one model answer); Summary and quick self-check. Cover every point of the expanded outline when one is given.
Balance (v2.24): this is a lesson that EXPLAINS, not a set of examples. At least two-thirds of the words belong to the explanation sections. For every sub-topic of "The core idea", teach in this order: (1) a precise definition in plain words, with the technical term in bold; (2) the features, parts, types or stages, each explained in a full sentence or two, not listed bare; (3) how and why it works, the cause and the effect, the process in order; (4) how it connects to the idea before it and the one after it; (5) where the learner meets it in real life. Only then give an example. Worked examples: none for descriptive topics; ONE short worked example only for calculation topics (mathematics, physics, chemistry calculations, accounting), showing its working. Never a substitute for explaining. Do not tell stories or scenarios in the explanation; the separate "example" and "analogy" fields carry those.`;

let ready = false;
function table() {
  if (ready) return;
  db.exec("CREATE TABLE IF NOT EXISTS syllabus_outlines (key TEXT PRIMARY KEY, outline TEXT NOT NULL, created_at TEXT NOT NULL)");
  ready = true;
}
const keyOf = (subjectId, t) => createHash("sha1").update(`${subjectId}|${t.cls || ""}|${String(t.t).toLowerCase()}`).digest("hex");
const clean = (v, n = 220) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, n) : "");
const list = (v, n, m = 220) => (Array.isArray(v) ? v : []).map((x) => clean(String(x), m)).filter(Boolean).slice(0, n);

function format(o) {
  const lines = [];
  const pre = list(o.prerequisites, 8);
  if (pre.length) lines.push(`Prerequisites to re-teach first: ${pre.join("; ")}.`);
  (Array.isArray(o.sections) ? o.sections : []).slice(0, 14).forEach((s, i) => {
    const pts = list(s?.points, 8);
    if (clean(s?.heading, 120)) lines.push(`${i + 1}. ${clean(s.heading, 120)}${pts.length ? ` — ${pts.join("; ")}` : ""}`);
  });
  const ex = list(o.local_examples, 6);
  if (ex.length) lines.push(`Examples from learners' own lives: ${ex.join("; ")}.`);
  const exam = list(o.exam_focus, 6);
  if (exam.length) lines.push(`What examiners ask: ${exam.join("; ")}.`);
  const bad = list(o.mistakes, 6);
  if (bad.length) lines.push(`Common mistakes: ${bad.join("; ")}.`);
  return lines.join("\n");
}

/** The detailed outline for one curriculum topic. Written once, kept, and shared by everyone. "" when it can't be made. */
export async function outlineFor(subject, t, { level = "", userId } = {}) {
  try {
    table();
    const key = keyOf(subject.id, t);
    const row = db.get("SELECT outline FROM syllabus_outlines WHERE key=?", key);
    if (row?.outline) return row.outline;
    // v2.45 lessons are planned by the compact kernel, which needs no separate outline: a saved outline is still used,
    // but a new one is written only when an administrator switches long outlines back on.
    if (!aiEnabled() || getSetting("syllabusOutlines", false) !== true) return "";
    const raw = await completeJson({
      system: "You are a Nigerian curriculum designer who knows the NERDC curriculum and the WAEC, NECO, JAMB and IJMB (ABU Zaria) syllabuses. Expand a one-line syllabus topic into a detailed teaching outline. Be accurate; do not invent facts, figures or syllabus items.",
      messages: [{ role: "user", content: `Subject: ${subject.name}\nLevel: ${level || t.cls || "senior secondary"}\nTopic: ${t.t}\nSyllabus line: ${t.d || "(none)"}\n${FOUNDATION_BRIEF}\n\nReturn ONLY JSON: {"prerequisites":["3–6 earlier ideas a learner with weak foundations may be missing"],"sections":[{"heading":"sub-topic","points":["2–5 specific things to teach: definitions, rules, steps, formulas, cases"]}],"local_examples":["3–5 Northern-Nigerian everyday examples"],"exam_focus":["3–5 ways this topic is asked in the exam"],"mistakes":["3–5 common student errors"]}. Give 8–12 sections in teaching order that together cover the whole topic at this level.` }],
      maxTokens: 3500, purpose: "topic-outline", userId,
    });
    const text = format(raw || {});
    if ((raw?.sections || []).length < 4 || !text) return "";
    db.run("INSERT OR REPLACE INTO syllabus_outlines (key, outline, created_at) VALUES (?,?,?)", key, text, now());
    return text;
  } catch { return ""; }
}

/** Splits a lesson into reading steps: one step per ### section, long sections cut at a paragraph (~230 words). */
export function sectionSteps(explanation) {
  const text = String(explanation || "").replace(/\r/g, "").trim();
  if (!text) return [];
  const parts = text.split(/^#{2,4}\s+/m);
  const out = [];
  const chunk = (title, body) => {
    const paras = body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    const groups = [];
    let cur = [], n = 0;
    for (const p of paras) {
      if (n > 0 && n + wordsIn(p) > 230) { groups.push(cur); cur = []; n = 0; }
      cur.push(p); n += wordsIn(p);
    }
    if (cur.length) groups.push(cur);
    groups.forEach((g, i) => out.push({ type: "learn", sec: true, title: groups.length > 1 ? `${title} (${i + 1}/${groups.length})` : title, body: g.join("\n\n") }));
  };
  if (parts[0].trim()) chunk("Introduction", parts[0].trim());
  for (const p of parts.slice(1)) {
    const nl = p.indexOf("\n");
    const title = (nl < 0 ? p : p.slice(0, nl)).replace(/^\d+[.)]\s*/, "").trim().slice(0, 90) || "Lesson";
    const body = nl < 0 ? "" : p.slice(nl + 1).trim();
    if (body) chunk(title, body);
  }
  return out;
}

/** Spreads the quick checks evenly between the reading steps. */
export function spreadChecks(steps, checks) {
  if (!checks.length) return steps;
  const gap = Math.max(1, Math.floor(steps.length / (checks.length + 1)));
  const out = [];
  let c = 0;
  steps.forEach((s, i) => { out.push(s); if ((i + 1) % gap === 0 && c < checks.length && i < steps.length - 1) out.push(checks[c++]); });
  while (c < checks.length) out.push(checks[c++]);
  return out;
}

/** Rebuilds a stored lesson's steps so the full explanation is read in the player (no AI, no cost). */
export function resection(stepsIn, explanation) {
  const steps = Array.isArray(stepsIn) ? stepsIn : [];
  if (steps.some((b) => b.sec)) return null;
  const read = sectionSteps(explanation);
  if (read.length < 3) return null;
  const intro = steps.find((b) => b.type === "intro");
  const checks = steps.filter((b) => b.type === "check");
  const head = steps.filter((b) => ["why", "predict"].includes(b.type));
  const tail = steps.filter((b) => !["intro", "why", "predict", "check", "learn"].includes(b.type));
  const body = spreadChecks(read, checks);
  const next = [...(intro ? [{ ...intro, minutes: readingMinutes(wordsIn(explanation)) }] : []), ...head, ...body, ...tail];
  return next;
}

/** Once, at start-up: every school lesson that is long enough but still shows short cards gets its reading steps. */
export function resectionAll() {
  if (getSetting("lessonSectionsV1", false)) return 0;
  let n = 0;
  try {
    const rows = db.all("SELECT t.id, t.explanation, t.bites FROM topics t JOIN packs p ON p.id=t.pack_id WHERE t.skipped=0 AND t.explanation IS NOT NULL AND plain_len(t.explanation)>6000 AND (p.syllabus IS NOT NULL OR p.user_id='system')");
    for (const r of rows) {
      let steps;
      try { steps = JSON.parse(r.bites || "[]"); } catch { continue; }
      const next = resection(steps, r.explanation);
      if (!next) continue;
      db.run("UPDATE topics SET bites=? WHERE id=?", json(next), r.id);
      n++;
    }
    putSetting("lessonSectionsV1", true);
  } catch (e) { console.error("[lessons] sections", e.message); }
  return n;
}

// v2.45 off unless an administrator switches it on: rewriting lessons only to make them longer was the biggest AI cost.
export const deepenOn = () => getSetting("deepenShort", false) === true;
export const setDeepen = (on) => putSetting("deepenShort", !!on);

/** Where the school lessons stand on length (for the administrator). */
export function depthReport() {
  const rows = db.all("SELECT t.word_count AS w, t.engine AS e, t.ai_pending AS pending FROM topics t JOIN packs p ON p.id=t.pack_id WHERE t.skipped=0 AND p.syllabus IS NOT NULL AND p.user_id='system'");
  const short = rows.filter((r) => r.w < MIN_WORDS - 300);
  return {
    on: deepenOn(), total: rows.length, short: short.length, waiting: rows.filter((r) => r.pending).length,
    averageMinutes: rows.length ? Math.round(rows.reduce((n, r) => n + readingMinutes(r.w), 0) / rows.length) : 0,
    ai: aiEnabled(),
  };
}

/** Reading steps for a lesson written outside the player pipeline (an administrator's draft). */
export function lessonSteps(content) {
  const steps = sectionSteps(content);
  return steps.length >= 3 ? steps : [{ type: "learn", title: "Lesson", body: String(content || "") }];
}
