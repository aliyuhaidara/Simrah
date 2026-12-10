import { db, parse } from "./db.js";
import { LAW_HISTORY } from "./law.js";
import { DEEN_HISTORY } from "./deen.js";

/*
 * v1.21 My history: everything a learner has asked Simrah, in one place, and theirs to delete, one item at a time,
 * a whole kind at once, or everything. Deleting is for good: the question and Simrah's answer are removed from the
 * database (a Quick Solve picture someone shared stops opening too). Lessons, courses and progress are not touched.
 */

const preview = (s, n = 160) => { const t = String(s || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };

/** A conversation kept in tutor_messages as question/answer pairs (Simrah's chat, Simrah Law, Ask my notes). */
const pairs = (pack) => ({
  list: (userId) => {
    const rows = db.all("SELECT id, role, content, created_at FROM tutor_messages WHERE user_id=? AND pack_id=? ORDER BY id DESC LIMIT 400", userId, pack).reverse();
    const out = [];
    for (const m of rows) {
      if (m.role === "user") out.push({ id: String(m.id), title: preview(m.content, 140), detail: "", at: m.created_at });
      else if (out.length && !out[out.length - 1].detail) out[out.length - 1].detail = preview(m.content, 220);
    }
    return out.reverse();
  },
  remove: (userId, id) => {
    const q = db.get("SELECT id FROM tutor_messages WHERE id=? AND user_id=? AND pack_id=? AND role='user'", Number(id), userId, pack);
    if (!q) return 0;
    const next = db.get("SELECT id FROM tutor_messages WHERE user_id=? AND pack_id=? AND id>? ORDER BY id LIMIT 1", userId, pack, q.id);
    const answerId = next && db.get("SELECT role FROM tutor_messages WHERE id=?", next.id)?.role === "assistant" ? next.id : -1;
    return db.run("DELETE FROM tutor_messages WHERE user_id=? AND pack_id=? AND id IN (?, ?)", userId, pack, q.id, answerId).changes;
  },
  clear: (userId) => db.run("DELETE FROM tutor_messages WHERE user_id=? AND pack_id=?", userId, pack).changes,
});

export const HISTORY = {
  solve: {
    name: "Quick Solve", icon: "bolt", href: "/solve",
    list: (userId) => db.all("SELECT id, question, subject, answer, had_image, created_at FROM solves WHERE user_id=? ORDER BY created_at DESC LIMIT 300", userId)
      .map((r) => ({ id: r.id, title: preview(r.question || (r.had_image ? "A question from a photo" : "A question"), 140), detail: [r.subject, r.answer && `Answer: ${preview(r.answer, 120)}`].filter(Boolean).join(" · "), at: r.created_at, href: `/solve/${r.id}` })),
    remove: (userId, id) => db.run("DELETE FROM solves WHERE id=? AND user_id=?", id, userId).changes,
    clear: (userId) => db.run("DELETE FROM solves WHERE user_id=?", userId).changes,
  },
  law: { name: "Simrah Law", icon: "scale", href: "/law", ...pairs(LAW_HISTORY) },
  deen: { name: "My Deen questions", icon: "crescent", href: "/deen/ask", ...pairs(DEEN_HISTORY) },
  chat: { name: "Chats with Simrah", icon: "chat", href: "/", ...pairs("_assistant") },
  notes: { name: "Ask my notes", icon: "search", href: "/notes", ...pairs("_notes") },
  tutor: {
    name: "Course tutor chats", icon: "book",
    list: (userId) => db.all("SELECT m.pack_id, COUNT(*) AS n, MAX(m.created_at) AS at, p.title, (SELECT content FROM tutor_messages x WHERE x.user_id=m.user_id AND x.pack_id=m.pack_id AND x.role='user' ORDER BY x.id DESC LIMIT 1) AS last FROM tutor_messages m LEFT JOIN packs p ON p.id=m.pack_id WHERE m.user_id=? AND m.pack_id NOT LIKE '\\_%' ESCAPE '\\' GROUP BY m.pack_id ORDER BY at DESC", userId)
      .map((r) => ({ id: r.pack_id, title: r.title || "A course you removed", detail: `${Math.ceil(r.n / 2)} question${r.n > 2 ? "s" : ""}${r.last ? ` · last: ${preview(r.last, 100)}` : ""}`, at: r.at, href: r.title ? `/pack/${r.pack_id}/tutor` : "" })),
    remove: (userId, id) => (String(id).startsWith("_") ? 0 : db.run("DELETE FROM tutor_messages WHERE user_id=? AND pack_id=?", userId, id).changes),
    clear: (userId) => db.run("DELETE FROM tutor_messages WHERE user_id=? AND pack_id NOT LIKE '\\_%' ESCAPE '\\'", userId).changes,
  },
  marking: {
    name: "Examiner marking", icon: "mark", href: "/mark",
    list: (userId) => db.all("SELECT id, question, subject, exam, score, total, created_at FROM markings WHERE user_id=? ORDER BY created_at DESC LIMIT 300", userId)
      .map((r) => ({ id: r.id, title: preview(r.question, 140), detail: [r.subject, r.exam && r.exam.toUpperCase(), r.total ? `${r.score} / ${r.total}` : ""].filter(Boolean).join(" · "), at: r.created_at, href: `/mark/${r.id}` })),
    remove: (userId, id) => db.run("DELETE FROM markings WHERE id=? AND user_id=?", id, userId).changes,
    clear: (userId) => db.run("DELETE FROM markings WHERE user_id=?", userId).changes,
  },
  viva: {
    name: "Oral exams", icon: "mic",
    list: (userId) => db.all("SELECT v.id, v.score, v.created_at, v.turns, p.title FROM viva_sessions v LEFT JOIN packs p ON p.id=v.pack_id WHERE v.user_id=? ORDER BY v.created_at DESC LIMIT 200", userId)
      .map((r) => ({ id: r.id, title: `Oral exam${r.title ? `: ${r.title}` : ""}`, detail: [`${(parse(r.turns, []) || []).filter((t) => t?.answer).length} answers`, r.score != null ? `${r.score}%` : "not finished"].join(" · "), at: r.created_at })),
    remove: (userId, id) => db.run("DELETE FROM viva_sessions WHERE id=? AND user_id=?", id, userId).changes,
    clear: (userId) => db.run("DELETE FROM viva_sessions WHERE user_id=?", userId).changes,
  },
  mistakes: {
    name: "Why did I get it wrong?", icon: "bulb", href: "/mistakes",
    list: (userId) => db.all("SELECT m.rowid AS id, m.created_at, m.answer, q.prompt FROM mistake_notes m LEFT JOIN questions q ON q.id=m.question_id WHERE m.user_id=? ORDER BY m.created_at DESC LIMIT 300", userId)
      .map((r) => ({ id: String(r.id), title: preview(r.prompt || "A question", 140), detail: r.answer ? `Your answer: ${preview(r.answer, 100)}` : "", at: r.created_at })),
    remove: (userId, id) => db.run("DELETE FROM mistake_notes WHERE rowid=? AND user_id=?", Number(id), userId).changes,
    clear: (userId) => db.run("DELETE FROM mistake_notes WHERE user_id=?", userId).changes,
  },
};

export function historyOverview(userId, { kind = "", limit = 60 } = {}) {
  const kinds = Object.entries(HISTORY).map(([id, h]) => {
    const items = h.list(userId);
    return { id, name: h.name, icon: h.icon, href: h.href || "", count: items.length, items: !kind || kind === id ? items.slice(0, kind ? 300 : limit) : [] };
  });
  return { kinds, total: kinds.reduce((n, k) => n + k.count, 0) };
}

const kindOf = (kind) => {
  if (!Object.hasOwn(HISTORY, kind)) throw Object.assign(new Error("There's no history of that kind."), { status: 404 });
  return HISTORY[kind];
};
export const removeHistory = (userId, kind, id) => kindOf(kind).remove(userId, String(id));
export const clearHistory = (userId, kind) => kindOf(kind).clear(userId);
/** Everything Simrah was asked, and (with `knowMe`) what she learnt in Get to know me. */
export function clearAllHistory(userId, { knowMe = false } = {}) {
  let n = 0;
  for (const h of Object.values(HISTORY)) n += h.clear(userId);
  if (knowMe) db.run("UPDATE users SET knowme=NULL WHERE id=?", userId);
  return n;
}
