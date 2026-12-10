// v1.32.1 Islamic books (and the school subjects) are written once, by the app, for everyone. A learner's copy of one
// must never be written again by the AI just for them: that spent each learner's allowance and the AI budget on the
// same chapters over and over. Instead:
//   - a chapter still basic in a learner's copy is brought up to date from the catalogue when the app's own book has
//     it written in full (when the learner opens the book or the chapter, at no AI cost);
//   - "Write them with AI" on a copy asks for the app's own book to be finished, once, for everyone;
//   - the catalogue's snapshot is taken again whenever the app's book gains chapters written in full.
import { randomUUID } from "node:crypto";
import { aiEnabled } from "./config.js";
import { db, json, now, parse } from "./db.js";
import { entrySnapshot, resnapshot } from "./catalogue.js";
import { enqueueUpgrade } from "./pipeline.js";
import { fixText } from "./extract/unshift.js";

const MAX_TRIES = 3;

/** The catalogue entry and the app's own course behind a learner's copy, or null when the copy isn't of one. */
export function sharedSource(pack) {
  if (!pack?.catalogue_id) return null;
  const entry = db.get("SELECT * FROM catalogue WHERE id=?", pack.catalogue_id);
  const master = entry?.pack_id && db.get("SELECT * FROM packs WHERE id=? AND user_id='system'", entry.pack_id);
  return master ? { entry, master } : null;
}

const aiCount = (packId) => db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0 AND engine='ai'", packId).n;

/** Takes the catalogue snapshot again when the app's own course has more chapters written in full than it holds. */
export function freshenSnapshot(entry, master) {
  let snap;
  try { snap = entrySnapshot(entry); } catch { return entry; }
  if (aiCount(master.id) <= snap.topics.filter((t) => t.engine === "ai").length) return entry;
  try { return resnapshot(entry, master); } catch (e) { console.error("[catalogue] refresh", e.message); return entry; }
}

/** The same chapter in two copies is the one with the same text (the AI may retitle it; v1.32.2 the text may have
 * been put right since, see extract/unshift.js). */
const textKey = (t) => fixText(t || "").replace(/\s+/g, " ").trim();

/**
 * Brings a learner's copy up to date with the catalogue, at no AI cost: each chapter the app's own book has written
 * in full (or written again) replaces the copy's, and text the app has put right is put right here too. Runs when
 * the copy has basic chapters or the catalogue has a newer snapshot. Returns how many chapters changed.
 */
export function syncCopy(pack) {
  const src = sharedSource(pack);
  if (!src) return 0;
  const basic = db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0 AND engine<>'ai'", pack.id).n;
  const entry = basic ? freshenSnapshot(src.entry, src.master) : src.entry;
  const had = db.get("SELECT version FROM catalogue_adds WHERE catalogue_id=? AND pack_id=?", entry.id, pack.id)?.version ?? -1;
  if (!basic && had >= entry.version) return 0;
  let snap;
  try { snap = entrySnapshot(entry); } catch { return 0; }
  const existing = db.all("SELECT * FROM topics WHERE pack_id=? ORDER BY ord", pack.id);
  const remaining = new Set(existing.map((t) => t.id));
  const activeByText = new Map();
  for (const t of existing.filter((x) => !x.skipped)) {
    const key = textKey(t.source_text), rows = activeByText.get(key) || [];
    rows.push(t); activeByText.set(key, rows);
  }
  const mapped = snap.topics.map((s, ord) => {
    const rows = activeByText.get(textKey(s.source_text)) || [];
    const old = rows.shift() || null;
    if (old) remaining.delete(old.id);
    return { source: s, old, ord };
  });
  const busy = !!db.get("SELECT 1 FROM quiz_sessions WHERE pack_id=? AND finished_at IS NULL", pack.id);
  const at = now();
  let n = 0;
  db.tx(() => {
    // Reserve a high range first, then place updated and added lessons in the snapshot's order.
    // This keeps the learner's progress attached to existing topic IDs while new certification topics arrive.
    for (const t of existing) db.run("UPDATE topics SET ord=? WHERE id=?", t.ord + 1_000_000, t.id);
    for (const { source: s, old: t, ord } of mapped) {
      if (!t) {
        const qRows = snap.questions.filter((q) => q.topic === s.key);
        const ids = new Map(qRows.map((q) => [q.key, "q_" + randomUUID()]));
        const bites = (parse(s.bites, []) || []).map((b) => (b && b.questionId ? { ...b, questionId: ids.get(b.questionId) } : b)).filter((b) => !b || !("questionId" in b) || b.questionId);
        const topicId = "t_" + randomUUID();
        db.run(`INSERT INTO topics (id, pack_id, ord, title, source_text, word_count, summary, explanation, key_points, terms, analogy, example, bites, deep, engine, skipped, ai_pending, created_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,0,?)`, topicId, pack.id, ord, s.title, s.source_text || "", s.word_count || 0, s.summary, s.explanation,
        s.key_points, s.terms, s.analogy, s.example, json(bites), s.deep, s.engine || "builtin", at);
        for (const q of qRows) {
          const meta = parse(q.meta, null);
          db.run("INSERT INTO questions (id, topic_id, pack_id, type, prompt, options, answer, explanation, source_quote, difficulty, engine, origin, meta, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            ids.get(q.key), topicId, pack.id, q.type, q.prompt, q.options, q.answer, q.explanation, q.source_quote, q.difficulty || 2, q.engine || "builtin", q.origin || "lesson", meta ? json(meta) : null, at);
        }
        for (const c of snap.cards.filter((x) => x.topic === s.key))
          db.run("INSERT INTO cards (id, topic_id, pack_id, user_id, kind, front, back, created_at) VALUES (?,?,?,?,?,?,?,?)", "c_" + randomUUID(), topicId, pack.id, pack.user_id, c.kind, c.front, c.back, at);
        n++;
        continue;
      }
      db.run("UPDATE topics SET ord=? WHERE id=?", ord, t.id);
      let changed = false;
      if (s.title !== t.title || (s.source_text || "") !== (t.source_text || "")) {
        db.run("UPDATE topics SET title=?, source_text=? WHERE id=?", s.title, s.source_text || "", t.id);
        changed = true;
      }
      if (s.engine === "ai" && (t.engine !== "ai" || s.explanation !== t.explanation || s.summary !== t.summary)) {
        // The chapter's questions come with it; the old ones go, unless the learner has answered them (their history
        // and mistakes point at them) or is in the middle of a quiz.
        const ids = new Map(snap.questions.filter((q) => q.topic === s.key).map((q) => [q.key, "q_" + randomUUID()]));
        const bites = (parse(s.bites, []) || []).map((b) => (b && b.questionId ? { ...b, questionId: ids.get(b.questionId) } : b)).filter((b) => !b || !("questionId" in b) || b.questionId);
        db.run("UPDATE topics SET summary=?, explanation=?, key_points=?, terms=?, analogy=?, example=?, bites=?, deep=?, engine='ai', ai_pending=0 WHERE id=?",
          s.summary, s.explanation, s.key_points, s.terms, s.analogy, s.example, json(bites), s.deep, t.id);
        if (!busy) db.run("DELETE FROM questions WHERE topic_id=? AND id NOT IN (SELECT question_id FROM attempts WHERE topic_id=?)", t.id, t.id);
        for (const q of snap.questions.filter((x) => x.topic === s.key))
          db.run("INSERT INTO questions (id, topic_id, pack_id, type, prompt, options, answer, explanation, source_quote, difficulty, engine, origin, meta, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            ids.get(q.key), t.id, pack.id, q.type, q.prompt, q.options, q.answer, q.explanation, q.source_quote, q.difficulty || 2, q.engine || "builtin", q.origin || "lesson", q.meta, at);
        changed = true;
      }
      if (changed) n++;
    }
    [...remaining].forEach((id, i) => db.run("UPDATE topics SET ord=? WHERE id=?", snap.topics.length + i, id));
    if (n) {
      const left = db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0 AND engine<>'ai'", pack.id).n;
      const words = db.get("SELECT COALESCE(SUM(word_count),0) AS n FROM topics WHERE pack_id=? AND skipped=0", pack.id).n;
      db.run("UPDATE packs SET title=?, word_count=?, engine=?, updated_at=? WHERE id=?", entry.title, words, left ? pack.engine : "ai", at, pack.id);
    }
    db.run("UPDATE catalogue_adds SET version=? WHERE catalogue_id=? AND pack_id=?", entry.version, entry.id, pack.id);
  });
  return n;
}

/** Whether the app is writing its own course's remaining chapters now. */
export const masterBusy = (master) => !!db.get("SELECT 1 FROM jobs WHERE pack_id=? AND kind IN ('upgrade','rebuild','build') AND status IN ('queued','running','paused')", master.id);

/** Asks for the app's own course to be finished (once, for everyone). Returns how many chapters are still basic. */
export function finishMaster(master) {
  if (!aiEnabled()) return 0;
  // A chapter the AI has already failed on a few times is left for an administrator to rebuild by hand, so learners
  // asking again and again can't spend the budget on it.
  db.run("UPDATE topics SET ai_pending=1 WHERE pack_id=? AND skipped=0 AND engine<>'ai' AND ai_tries<?", master.id, MAX_TRIES);
  const waiting = db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0 AND engine<>'ai' AND ai_pending=1", master.id).n;
  if (waiting && !masterBusy(master)) enqueueUpgrade(master.id, "system");
  return waiting;
}
