import { randomUUID } from "node:crypto";
import { aiEnabled } from "../config.js";
import { db, json, now, parse } from "../db.js";
import { HttpError, readJson } from "../http.js";
import { featureOn } from "../control.js";
import { studentBrief } from "../pipeline.js";
import { assertCanAsk } from "../plans.js";
import * as quota from "../quota.js";
import { topicMastery } from "../study.js";
import { localParts, zoneOf } from "../timetable.js";
import { MISTAKE_TYPES, VIVA_QUESTIONS, explainMistake, vivaAnswer, vivaOpen } from "../engine/viva.js";

/*
 * v1.13 — four new ways Simrah helps a learner understand themselves:
 *   Oral exam (viva)      GET/POST /api/packs/:id/viva, GET /api/viva/:id, POST /api/viva/:id/answer
 *   Mistake notebook      GET /api/mistakes, POST /api/mistakes/:questionId/why
 *   Brain map             GET /api/packs/:id/map
 *   What Simrah noticed   GET /api/noticed
 * The map and the insights use no AI; the viva and "why did I get this wrong?" do, on the fast model.
 */
const VIVAS_A_DAY = 5;
const STOP = new Set("the and for with from into that this what when where which while your their about between under over than then them they have has had are was were will would should could does did not but how why who its also more most less such each other some many much very just only same like used uses using use make made".split(" "));

const keyPoints = (t) => (parse(t.key_points, []) || []).map((k) => (typeof k === "string" ? k : k?.point || k?.text || "")).filter(Boolean).slice(0, 6);
const vivaTopic = (t) => t && { id: t.id, title: t.title, keyPoints: keyPoints(t), text: [t.explanation, t.source_text].filter(Boolean).join("\n\n") };

function optionText(q, answer) {
  if (answer == null || answer === "") return "";
  const opts = parse(q.options);
  if ((q.type === "mcq" || q.type === "tf") && Array.isArray(opts)) return opts[Number(answer)] ?? String(answer);
  return String(answer);
}
function correctText(q) {
  const opts = parse(q.options);
  if (q.type === "fill") return q.answer.split("|")[0];
  if (Array.isArray(opts) && /^\d+$/.test(String(q.answer))) return opts[Number(q.answer)] ?? q.answer;
  return q.answer;
}

/** The learner's open mistakes: every question whose most recent answer was wrong. */
export function mistakesOf(userId, packId = null) {
  const latest = db.all(
    `SELECT a.question_id, a.correct, a.session_id, a.created_at FROM attempts a
       JOIN (SELECT question_id, MAX(id) AS mid FROM attempts WHERE user_id=? ${packId ? "AND pack_id=?" : ""} GROUP BY question_id) l ON l.mid=a.id`,
    ...(packId ? [userId, packId] : [userId]),
  );
  const everWrong = new Set(db.all(`SELECT DISTINCT question_id FROM attempts WHERE user_id=? AND correct=0 ${packId ? "AND pack_id=?" : ""}`, ...(packId ? [userId, packId] : [userId])).map((r) => r.question_id));
  const open = latest.filter((r) => !r.correct).sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, 200);
  const fixed = latest.filter((r) => r.correct && everWrong.has(r.question_id)).length;
  if (!open.length) return { items: [], fixed };
  const ids = open.map((r) => r.question_id);
  const qs = new Map(db.all(
    `SELECT q.*, t.title AS topic_title, p.title AS pack_title FROM questions q JOIN topics t ON t.id=q.topic_id JOIN packs p ON p.id=q.pack_id
      WHERE p.user_id=? AND q.id IN (${ids.map(() => "?").join(",")})`, userId, ...ids,
  ).map((q) => [q.id, q]));
  const sessions = new Map();
  const givenFor = (r) => {
    if (!r.session_id) return "";
    if (!sessions.has(r.session_id)) sessions.set(r.session_id, parse(db.get("SELECT answers FROM quiz_sessions WHERE id=? AND user_id=?", r.session_id, userId)?.answers, {}) || {});
    return sessions.get(r.session_id)[r.question_id]?.answer ?? "";
  };
  const items = [];
  for (const r of open) {
    const q = qs.get(r.question_id);
    if (!q) continue;
    const given = optionText(q, givenFor(r));
    const note = parse(db.get("SELECT result FROM mistake_notes WHERE user_id=? AND question_id=? AND answer=?", userId, q.id, given)?.result, null);
    const opts = parse(q.options);
    items.push({
      questionId: q.id, packId: q.pack_id, packTitle: q.pack_title, topicId: q.topic_id, topicTitle: q.topic_title, type: q.type,
      prompt: q.prompt, options: Array.isArray(opts) ? opts : null, given, correct: correctText(q), explanation: q.explanation || "", at: r.created_at, note,
    });
  }
  return { items, fixed };
}

/** Topics linked by the words and key terms they share, for the brain map. */
function linksBetween(topics) {
  const words = topics.map((t) => {
    const terms = (parse(t.terms, []) || []).map((x) => String(x?.term || "").toLowerCase()).filter(Boolean);
    const title = String(t.title).toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !STOP.has(w));
    return new Set([...terms, ...title]);
  });
  const links = [];
  for (let i = 0; i < topics.length; i++) {
    const near = [];
    for (let j = 0; j < topics.length; j++) {
      if (i === j) continue;
      let shared = 0;
      for (const w of words[i]) if (words[j].has(w)) shared++;
      if (shared) near.push({ j, w: shared });
    }
    for (const { j, w } of near.sort((a, b) => b.w - a.w).slice(0, 3)) links.push({ a: topics[i].id, b: topics[j].id, w });
  }
  // Each topic also leads to the next one, the way the course runs.
  for (let i = 0; i + 1 < topics.length; i++) links.push({ a: topics[i].id, b: topics[i + 1].id, w: 0, path: true });
  const seen = new Set();
  return links.filter((l) => { const k = [l.a, l.b].sort().join("|") + (l.path ? "p" : ""); return !seen.has(k) && seen.add(k); });
}

const pct = (x) => Math.round(x * 100);
const BUCKETS = [["morning", "in the morning", 5, 12], ["afternoon", "in the afternoon", 12, 17], ["evening", "in the evening", 17, 21], ["night", "late at night", 21, 29]];

/** What Simrah has noticed about how this learner studies: plain sentences, each only when the numbers support it. */
export function insightsFor(user) {
  const since = new Date(Date.now() - 90 * 86_400_000).toISOString();
  const rows = db.all("SELECT a.question_id, a.topic_id, a.pack_id, a.correct, a.created_at, q.type FROM attempts a LEFT JOIN questions q ON q.id=a.question_id WHERE a.user_id=? AND a.created_at>=? ORDER BY a.id", user.id, since);
  const items = [];
  if (rows.length < 12) return { items, answered: rows.length, enough: false };
  const tz = zoneOf(user);
  const local = rows.map((r) => ({ ...r, at: localParts(new Date(r.created_at), tz) }));

  // 1. The time of day the learner answers best.
  const byBucket = BUCKETS.map(([key, label, from, to]) => {
    const rs = local.filter((r) => { const hr = r.at.minutes / 60; const hh = hr < 5 ? hr + 24 : hr; return hh >= from && hh < to; });
    return { key, label, n: rs.length, acc: rs.length ? rs.filter((r) => r.correct).length / rs.length : 0 };
  }).filter((b) => b.n >= 10);
  if (byBucket.length >= 2) {
    const best = byBucket.reduce((a, b) => (b.acc > a.acc ? b : a));
    const worst = byBucket.reduce((a, b) => (b.acc < a.acc ? b : a));
    if (best.acc - worst.acc >= 0.1)
      items.push({ key: "time", icon: "clock", title: `Your brain works best ${best.label}`, text: `You get ${pct(best.acc)}% right ${best.label}, but ${pct(worst.acc)}% ${worst.label}. Put your hardest topics ${best.label}, and keep ${worst.label} for light revision.`, action: { label: "Plan my timetable", href: "/timetable" } });
  }

  // 2. How well right answers last: the same question answered right, then again three or more days later.
  const firstRight = new Map();
  let kept = 0, tested = 0;
  for (const r of rows) {
    const t = Date.parse(r.created_at);
    const prev = firstRight.get(r.question_id);
    if (prev && t - prev >= 3 * 86_400_000) { tested++; if (r.correct) kept++; firstRight.delete(r.question_id); }
    else if (r.correct && !prev) firstRight.set(r.question_id, t);
  }
  if (tested >= 6) {
    const rate = kept / tested;
    items.push(rate >= 0.75
      ? { key: "memory", icon: "bulb", title: "What you learn, you keep", text: `When you meet a question again days later, you still get ${pct(rate)}% of them right. Your revision is working.` }
      : { key: "memory", icon: "bulb", title: "Some of what you learn is fading", text: `Days later, you get only ${pct(rate)}% of questions right that you had right before. Ten minutes of flashcards a day locks them in.`, action: { label: "Review flashcards", href: "/review" } });
  }

  // 3. Tap questions against written answers (exams reward writing).
  const objective = rows.filter((r) => r.type === "mcq" || r.type === "tf");
  const written = rows.filter((r) => r.type && !["mcq", "tf", "fill"].includes(r.type));
  if (objective.length >= 10 && written.length >= 4) {
    const o = objective.filter((r) => r.correct).length / objective.length;
    const w = written.filter((r) => r.correct).length / written.length;
    if (o - w >= 0.15) items.push({ key: "written", icon: "pencil", title: "Writing it out is your next level", text: `You get ${pct(o)}% of multiple-choice questions right, but ${pct(w)}% of written ones. Real exams give the most marks for written answers, so practise explaining in full sentences.` });
    else if (w >= o) items.push({ key: "written", icon: "pencil", title: "You explain things well", text: `Your written answers (${pct(w)}%) are as strong as your multiple-choice (${pct(o)}%). That's rare, and examiners reward it.` });
  }

  // 4. The topic that improved most, and the one that needs help.
  const byTopic = new Map();
  for (const r of rows) (byTopic.get(r.topic_id) || byTopic.set(r.topic_id, []).get(r.topic_id)).push(r);
  const titles = (ids) => new Map(ids.length ? db.all(`SELECT id, title FROM topics WHERE id IN (${ids.map(() => "?").join(",")})`, ...ids).map((t) => [t.id, t.title]) : []);
  const stats = [...byTopic].filter(([, rs]) => rs.length >= 6).map(([id, rs]) => {
    const half = Math.floor(rs.length / 2);
    const acc = (xs) => xs.filter((r) => r.correct).length / xs.length;
    return { id, n: rs.length, first: acc(rs.slice(0, half)), last: acc(rs.slice(half)), all: acc(rs) };
  });
  const names = titles(stats.map((s) => s.id));
  const grew = stats.filter((s) => s.last - s.first >= 0.2).sort((a, b) => (b.last - b.first) - (a.last - a.first))[0];
  if (grew && names.get(grew.id)) items.push({ key: "growth", icon: "trend", title: "Your biggest comeback", text: `${names.get(grew.id)}: from ${pct(grew.first)}% to ${pct(grew.last)}% right. Proof that practice works for you.`, action: { label: "Open the lesson", href: `/topic/${grew.id}` } });
  const weak = stats.filter((s) => s.all < 0.55).sort((a, b) => a.all - b.all)[0];
  if (weak && names.get(weak.id)) items.push({ key: "weak", icon: "target", title: "The topic holding you back", text: `${names.get(weak.id)}: ${pct(weak.all)}% right over ${weak.n} questions. One focused lesson and a short quiz on it would lift your average more than anything else.`, action: { label: "Learn it again", href: `/topic/${weak.id}/learn` } });

  // 5. Rhythm: the days the learner studies.
  const days = new Set(local.filter((r) => Date.parse(r.created_at) >= Date.now() - 14 * 86_400_000).map((r) => r.at.date));
  const weekday = [0, 0, 0, 0, 0, 0, 0];
  for (const d of new Set(local.map((r) => `${r.at.date}|${r.at.day}`))) weekday[Number(d.split("|")[1])]++;
  const top = weekday.indexOf(Math.max(...weekday));
  const DAY = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
  if (days.size >= 9) items.push({ key: "rhythm", icon: "calendar", title: "You're building a real habit", text: `You studied on ${days.size} of the last 14 days, most often on ${DAY[top]}. Little and often is exactly how memory works best.` });
  else if (days.size >= 1 && days.size <= 4) items.push({ key: "rhythm", icon: "calendar", title: "Short and often beats long and rare", text: `You studied on ${days.size} of the last 14 days. Fifteen minutes on most days will help you remember more than one long session a week.`, action: { label: "Set study times", href: "/timetable" } });

  // 6. Mistakes fixed.
  const { items: open, fixed } = mistakesOf(user.id);
  if (fixed >= 3) items.push({ key: "fixed", icon: "check", title: `You've fixed ${fixed} mistakes`, text: `Questions you once got wrong, you now get right${open.length ? `. ${open.length} more are waiting in your mistake notebook` : ""}.`, action: open.length ? { label: "Open my mistakes", href: "/mistakes" } : null });
  return { items: items.slice(0, 6), answered: rows.length, enough: true };
}

export function registerInsight(router, { requireUser, ownPack, assertBudget }) {
  /* ---------- Oral exam ---------- */
  const vivaPublic = (s) => {
    const turns = parse(s.turns, []);
    return { id: s.id, packId: s.pack_id, total: VIVA_QUESTIONS, n: turns.length, turns: turns.map(({ topicId, topicTitle, question, answer, marks, feedback, followUp }) => ({ topicId, topicTitle, question, answer, marks, feedback, followUp })), score: s.score, report: parse(s.report, null), createdAt: s.created_at, finished: !!s.finished_at };
  };
  router.get("/api/packs/:id/viva", (ctx) => {
    const user = requireUser(ctx);
    const p = ownPack(user, ctx.params.id);
    const history = db.all("SELECT id, score, created_at, finished_at FROM viva_sessions WHERE user_id=? AND pack_id=? ORDER BY created_at DESC LIMIT 8", user.id, p.id)
      .map((s) => ({ id: s.id, score: s.score, createdAt: s.created_at, finished: !!s.finished_at }));
    return { ai: aiEnabled(), on: featureOn("viva", user), title: p.title, questions: VIVA_QUESTIONS, history };
  });
  router.post("/api/packs/:id/viva", async (ctx) => {
    const user = requireUser(ctx);
    if (!featureOn("viva", user)) throw new HttpError(403, "Oral exams are switched off at the moment.");
    if (!aiEnabled()) throw new HttpError(400, "Oral exams use the AI engine, which isn't switched on yet.");
    const p = ownPack(user, ctx.params.id);
    const b = await readJson(ctx.req).catch(() => ({}));
    if (user.role !== "admin" && db.get("SELECT COUNT(*) AS n FROM viva_sessions WHERE user_id=? AND created_at>?", user.id, new Date(Date.now() - 86_400_000).toISOString()).n >= VIVAS_A_DAY)
      throw new HttpError(429, `You've had ${VIVAS_A_DAY} oral exams today. Rest your voice, and try again tomorrow.`);
    assertCanAsk(user);
    assertBudget();
    const topics = db.all("SELECT * FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord", p.id);
    if (!topics.length) throw new HttpError(400, "This course has no lessons yet.");
    // One chosen topic, or up to three: the weakest of those already studied, else the first lessons.
    let chosen = b.topicId ? topics.filter((t) => t.id === String(b.topicId)) : [];
    if (!chosen.length) {
      const m = topicMastery(user.id, topics.map((t) => t.id));
      const studied = topics.filter((t) => m.get(t.id).level !== "new").sort((x, y) => m.get(x.id).score - m.get(y.id).score);
      chosen = (studied.length ? studied : topics).slice(0, 3);
    }
    let open;
    try {
      open = await vivaOpen({ courseTitle: p.title, topic: vivaTopic(chosen[0]), student: studentBrief(user.id), userId: user.id });
    } catch (error) {
      throw new HttpError(502, "Simrah couldn't start the oral exam just now. Please try again in a minute.", { detail: error.message });
    }
    quota.noteAsk(user.id);
    const id = "v_" + randomUUID();
    const turns = [{ topicId: chosen[0].id, topicTitle: chosen[0].title, question: open.question, followUp: false }];
    db.run("INSERT INTO viva_sessions (id, user_id, pack_id, topic_ids, turns, created_at) VALUES (?,?,?,?,?,?)", id, user.id, p.id, json(chosen.map((t) => t.id)), json(turns), now());
    return { ...vivaPublic(db.get("SELECT * FROM viva_sessions WHERE id=?", id)), greeting: open.greeting };
  });
  const ownViva = (user, id) => {
    const s = db.get("SELECT * FROM viva_sessions WHERE id=? AND user_id=?", id, user.id);
    if (!s) throw new HttpError(404, "Oral exam not found.");
    return s;
  };
  router.get("/api/viva/:id", (ctx) => vivaPublic(ownViva(requireUser(ctx), ctx.params.id)));
  const answering = new Set();
  router.post("/api/viva/:id/answer", async (ctx) => {
    const user = requireUser(ctx);
    const s = ownViva(user, ctx.params.id);
    if (s.finished_at) throw new HttpError(409, "This oral exam is already finished.");
    if (answering.has(s.id)) throw new HttpError(409, "Simrah is still thinking about your last answer.");
    const b = await readJson(ctx.req);
    const answer = String(b.answer ?? "").replace(/\s+/g, " ").trim().slice(0, 3000);
    const turns = parse(s.turns, []);
    const current = turns.at(-1);
    if (current.answer != null) throw new HttpError(409, "That question has already been answered.");
    const p = db.get("SELECT title FROM packs WHERE id=?", s.pack_id);
    const order = parse(s.topic_ids, []);
    const topics = new Map(db.all(`SELECT * FROM topics WHERE id IN (${order.map(() => "?").join(",")})`, ...order).map((t) => [t.id, t]));
    const asked = new Set(turns.map((t) => t.topicId));
    const nextId = order.find((id) => !asked.has(id) && topics.has(id));
    const last = turns.length >= VIVA_QUESTIONS;
    answering.add(s.id);
    let out;
    try {
      assertBudget();
      out = await vivaAnswer({
        courseTitle: p?.title || "", topic: vivaTopic(topics.get(current.topicId)), nextTopic: vivaTopic(topics.get(nextId)),
        turns: [...turns.slice(0, -1), { ...current, answer }], last, followUpUsed: turns.some((t) => t.topicId === current.topicId && t.followUp),
        student: studentBrief(user.id), userId: user.id,
      });
    } catch (error) {
      if (error instanceof HttpError) throw error;
      throw new HttpError(502, "Simrah didn't catch that because the AI is busy. Please send your answer again.", { detail: error.message });
    } finally {
      answering.delete(s.id);
    }
    Object.assign(current, { answer, marks: out.marks, feedback: out.feedback });
    if (last) {
      const score = Math.round((turns.reduce((n, t) => n + (t.marks || 0), 0) / (turns.length * 10)) * 100);
      // Topics to go back to: any where the answers averaged under 6 out of 10.
      const per = new Map();
      for (const t of turns) per.set(t.topicId, [...(per.get(t.topicId) || []), t.marks || 0]);
      const revisit = [...per].filter(([, ms]) => ms.reduce((a, c) => a + c, 0) / ms.length < 6).map(([id]) => ({ topicId: id, title: topics.get(id)?.title || "" })).filter((x) => x.title);
      db.run("UPDATE viva_sessions SET turns=?, score=?, report=?, finished_at=? WHERE id=?", json(turns), score, json({ ...out.report, revisit }), now(), s.id);
    } else {
      const topicId = out.followUp || !nextId ? current.topicId : nextId;
      turns.push({ topicId, topicTitle: topics.get(topicId)?.title || "", question: out.question, followUp: topicId === current.topicId && out.followUp });
      db.run("UPDATE viva_sessions SET turns=? WHERE id=?", json(turns), s.id);
    }
    return vivaPublic(db.get("SELECT * FROM viva_sessions WHERE id=?", s.id));
  });

  /* ---------- Mistake notebook ---------- */
  router.get("/api/mistakes", (ctx) => {
    const user = requireUser(ctx);
    const packId = ctx.url.searchParams.get("packId");
    if (packId) ownPack(user, packId);
    const { items, fixed } = mistakesOf(user.id, packId || null);
    const byPack = [];
    for (const m of items) {
      const g = byPack.find((x) => x.packId === m.packId) || (byPack.push({ packId: m.packId, title: m.packTitle, n: 0, questionIds: [] }), byPack.at(-1));
      g.n++;
      if (g.questionIds.length < 15) g.questionIds.push(m.questionId);
    }
    const kinds = {};
    for (const m of items) if (m.note?.type) kinds[m.note.type] = (kinds[m.note.type] || 0) + 1;
    const topKind = Object.entries(kinds).sort((a, b) => b[1] - a[1])[0];
    return {
      items, fixed, open: items.length, byPack, ai: aiEnabled() && featureOn("mistakes", user),
      pattern: topKind && topKind[1] >= 3 ? { type: topKind[0], label: MISTAKE_TYPES[topKind[0]], n: topKind[1], of: Object.values(kinds).reduce((a, c) => a + c, 0) } : null,
    };
  });
  router.post("/api/mistakes/:questionId/why", async (ctx) => {
    const user = requireUser(ctx);
    if (!featureOn("mistakes", user)) throw new HttpError(403, "Mistake explanations are switched off at the moment.");
    if (!aiEnabled()) throw new HttpError(400, "Explanations use the AI engine, which isn't switched on yet.");
    const m = mistakesOf(user.id).items.find((x) => x.questionId === ctx.params.questionId);
    if (!m) throw new HttpError(404, "That question isn't in your mistake notebook any more.");
    if (m.note) return m.note;
    assertCanAsk(user);
    assertBudget();
    let note;
    try {
      note = await explainMistake({ question: m.prompt, options: m.options, correct: m.correct, given: m.given, explanation: m.explanation, topicTitle: m.topicTitle, student: studentBrief(user.id), userId: user.id });
    } catch (error) {
      throw new HttpError(502, "Simrah couldn't look at this one just now. Please try again in a minute.", { detail: error.message });
    }
    quota.noteAsk(user.id);
    db.run("INSERT OR REPLACE INTO mistake_notes (user_id, question_id, answer, result, created_at) VALUES (?,?,?,?,?)", user.id, m.questionId, m.given, json(note), now());
    return note;
  });

  /* ---------- Brain map ---------- */
  router.get("/api/packs/:id/map", (ctx) => {
    const user = requireUser(ctx);
    const p = ownPack(user, ctx.params.id);
    const topics = db.all("SELECT id, title, ord, terms FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord", p.id);
    const m = topicMastery(user.id, topics.map((t) => t.id));
    const nodes = topics.map((t) => ({ id: t.id, title: t.title, ord: t.ord, ...m.get(t.id) }));
    const open = mistakesOf(user.id, p.id).items;
    for (const n of nodes) n.mistakes = open.filter((x) => x.topicId === n.id).length;
    // The next best step: the weakest topic already started, else the first not started.
    const started = nodes.filter((n) => n.level !== "new" && n.level !== "mastered").sort((a, b) => a.score - b.score);
    const next = started[0] || nodes.find((n) => n.level === "new") || null;
    return { title: p.title, nodes, links: linksBetween(topics), next: next && { id: next.id, title: next.title, level: next.level } };
  });

  /* ---------- What Simrah noticed ---------- */
  router.get("/api/noticed", (ctx) => insightsFor(db.get("SELECT * FROM users WHERE id=?", requireUser(ctx).id)));
}
