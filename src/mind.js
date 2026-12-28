// v3.4 What Simrah learns, on top of what ships with her (public/js/mind). v3.7: what she learns is used at once, without
// waiting for approval, and administrators are emailed what was added. An administrator can still change all of it:
//   • Taught: answers, formulas and words an administrator gives her. They win over everything else.
//   • Lessons: the meanings and summaries in the lessons Simrah has already written for learners.
//   • AI answers: a general question the AI answered can be kept, so nobody pays for it twice.
//   • Gaps: questions she had no answer for. The administrator can answer them, or let the AI write each one once.
// Each source is Off, Ask me first, or Use at once. Nothing personal is kept: a question about someone's own life, or one
// whose answer changes with time, is never stored. Phones carry the most used part of this for offline (phonePack).
import { randomUUID } from "node:crypto";
import { aiEnabled, config } from "./config.js";
import { db, now, parse } from "./db.js";
import { completeJson } from "./engine/ai.js";
import { HttpError, readJson } from "./http.js";
import { letter } from "./notify/letter.js";
import { mailEnabled } from "./notify/mailer.js";
import { mailSettings, queueMail } from "./notify/outbox.js";
import { overBudget } from "./cost.js";
import { getSetting, putSetting } from "./settings.js";
import { loadWords, mindAnswer, ready, tidy, tongueOf } from "../public/js/mind/index.js";
import { wordCount } from "../public/js/mind/dict.js";
import { builtEntries, concept, size } from "../public/js/mind/know.js";
import { general } from "../public/js/mind/general.js";
import { readSkill, SKILLS } from "../public/js/mind/skills.js";
import { TONGUE } from "../public/js/mind/tongue.js";

let made = false;
function table() {
  if (made) return; made = true;
  db.exec(`CREATE TABLE IF NOT EXISTS mind_entries (id TEXT PRIMARY KEY, kind TEXT NOT NULL DEFAULT 'answer', q TEXT NOT NULL, also TEXT NOT NULL DEFAULT '[]', a TEXT NOT NULL, topic TEXT NOT NULL DEFAULT '', lang TEXT NOT NULL DEFAULT '',
      origin TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'wait', source TEXT NOT NULL DEFAULT '', as_of TEXT, uses INTEGER NOT NULL DEFAULT 0, up INTEGER NOT NULL DEFAULT 0, down INTEGER NOT NULL DEFAULT 0, key TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE UNIQUE INDEX IF NOT EXISTS mind_entries_key ON mind_entries(kind, key); CREATE INDEX IF NOT EXISTS mind_entries_status ON mind_entries(status, origin);
    CREATE TABLE IF NOT EXISTS mind_gaps (key TEXT PRIMARY KEY, q TEXT NOT NULL, lang TEXT NOT NULL DEFAULT '', n INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'open', first_at TEXT NOT NULL, last_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS mind_days (day TEXT NOT NULL, how TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, how));
    CREATE TABLE IF NOT EXISTS mind_undo (n INTEGER PRIMARY KEY AUTOINCREMENT, what TEXT NOT NULL, before TEXT NOT NULL, at TEXT NOT NULL);`);
}
export const SOURCES = { ai: "Answers the AI has given", lesson: "Lessons already written in Simrah", gap: "Questions she could not answer (the AI writes each one once)" };
const DEFAULTS = { on: true, ai: "use", lesson: "use", gap: "use", perDay: 10, off: [], mail: true };
export function mindRules() { const s = getSetting("mind", {}) || {}, pick = (v, d) => (["off", "ask", "use"].includes(v) ? v : d); return { on: s.on !== false, ai: pick(s.ai, DEFAULTS.ai), lesson: pick(s.lesson, DEFAULTS.lesson), gap: pick(s.gap, DEFAULTS.gap), perDay: Math.max(0, Math.min(200, Number(s.perDay ?? 10) || 0)), off: Array.isArray(s.off) ? s.off.slice(0, 500) : [], mail: s.mail !== false }; }
const saveRules = (p) => { putSetting("mind", { ...mindRules(), ...p }); forget(); return mindRules(); };

/* ---------- using it ---------- */
let kept = null; const forget = () => { kept = null; };
const keyOf = (q) => tidy(q).replace(/[^\p{L}\p{N}%+\-*/=. ]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 300);
const row = (r) => ({ id: r.id, qs: [r.q, ...parse(r.also, [])], a: r.a, topic: r.topic, origin: r.origin, title: r.q, ...(r.lang ? { lang: r.lang } : {}), ...(r.as_of ? { asof: r.as_of } : {}) });
const packOf = (rows, off) => ({ entries: rows.filter((r) => r.kind === "answer").map(row), skills: rows.filter((r) => r.kind === "formula").map((r) => r.a), words: rows.filter((r) => r.kind === "word").map((r) => [r.q, r.a]), off });
function mind() {
  if (kept) return kept; table(); const r = mindRules();
  return (kept = ready(packOf(db.all("SELECT * FROM mind_entries WHERE status='on'"), r.off)));
}
const count = (how, n = 1) => { try { table(); db.run("INSERT INTO mind_days (day, how, n) VALUES (?,?,?) ON CONFLICT(day, how) DO UPDATE SET n=n+excluded.n", now().slice(0, 10), how, n); } catch { /* counting never stops an answer */ } };
const used = (id) => { if (/^m_/.test(id || "")) db.run("UPDATE mind_entries SET uses=uses+1 WHERE id=?", id); };
/** Simrah's own answer on the server, or null. */
export function ownAnswer(text, { prev = "", relaxed = !aiEnabled(), first = "", quiet = false } = {}) {
  if (!mindRules().on) return null; let r = null; try { r = mindAnswer(text, { mind: mind(), prev, relaxed, first }); } catch (e) { console.warn("[mind]", e.message); return null; }
  if (r && !quiet) { if (r.how === "near") noteGap(text); else { count("own"); used(r.id); } } return r;
}
/** What a phone carries: every taught thing, then what is used most, up to about 250 KB. */
export function phonePack() {
  table(); const r = mindRules(); if (!r.on) return { on: false }; let left = 250_000; const rows = [];
  for (const x of db.all("SELECT * FROM mind_entries WHERE status='on' ORDER BY origin='admin' DESC, uses DESC, updated_at DESC LIMIT 900")) { left -= x.a.length + x.q.length + x.also.length + 60; if (left < 0) break; rows.push(x); }
  return { on: true, ...packOf(rows, r.off) };
}

/* ---------- learning ---------- */
/** Keeps one answer. Returns its id, or "" when she already knows it or it should not be kept. */
export function keep({ kind = "answer", q, also = [], a, topic = "", origin, status, source = "", asOf = null, lang = "" }) {
  table(); const key = keyOf(q); if (!key || !a) return ""; const have = db.get("SELECT id, origin, status FROM mind_entries WHERE kind=? AND key=?", kind, key), at = now();
  if (have) { if (origin !== "admin") return ""; db.run("UPDATE mind_entries SET q=?, also=?, a=?, topic=?, origin='admin', status='on', source=?, as_of=?, lang=?, updated_at=? WHERE id=?", q, JSON.stringify(also), a, topic, source, asOf, lang, at, have.id); forget(); return have.id; }
  const id = `m_${randomUUID().slice(0, 13)}`; db.run("INSERT INTO mind_entries (id, kind, q, also, a, topic, lang, origin, status, source, as_of, key, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)", id, kind, String(q).trim().slice(0, 300), JSON.stringify(also.slice(0, 30)), a, topic, lang, origin, status, source, asOf, key, at, at); if (status === "on") forget(); return id;
}
const statusFor = (mode) => (mode === "use" ? "on" : "wait");
/** Called when the AI has answered a general first question (chatFree.js keepAnswer decides which are general). */
export function learnFromAi(q, reply) {
  try {
    const r = mindRules(); if (!r.on || r.ai === "off" || !general(q) || String(reply).length < 60 || String(reply).length > 6000) return "";
    if (/\b(I'?m not sure|I don'?t know|as an AI|I can'?t (?:help|access|browse)|sorry,)\b/i.test(reply) || ownAnswer(q, { relaxed: false, quiet: true })) return "";
    const id = keep({ q: String(q).trim().replace(/\s+/g, " "), a: String(reply).trim(), origin: "ai", status: statusFor(r.ai), source: "Simrah Chat", lang: tongueOf(q) }); if (id) { count("learned"); db.run("UPDATE mind_gaps SET status='done' WHERE key=?", keyOf(q)); } return id;
  } catch (e) { console.warn("[mind]", e.message); return ""; }
}
/** A question she had no answer for. Only its words are kept: never who asked. */
export function noteGap(q) {
  try { const t = String(q || "").trim().replace(/\s+/g, " ").slice(0, 300); if (!general(t) || t.split(" ").length < 2) return false; const key = keyOf(t); if (key.length < 5) return false; table(); const at = now();
    db.run("INSERT INTO mind_gaps (key, q, lang, first_at, last_at) VALUES (?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET n=n+1, last_at=excluded.last_at", key, t, tongueOf(t), at, at); count("gap");
    db.run("DELETE FROM mind_gaps WHERE key IN (SELECT key FROM mind_gaps ORDER BY status='open' DESC, n DESC, last_at DESC LIMIT -1 OFFSET 1500)"); return true;
  } catch { return false; }
}
const clean = (s, n) => String(s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
/** Reads the lessons written since last time: each topic's meaning and its key words become things she can answer. */
export function learnFromLessons({ limit = 400 } = {}) {
  const r = mindRules(); if (!r.on || r.lesson === "off") return { read: 0, learned: 0 }; table(); const mark = getSetting("mindLessons", {}) || {}, st = statusFor(r.lesson); let read = 0, learned = 0; const next = { ...mark };
  const add = (term, def, src) => { term = clean(term, 70); def = clean(def, 700); if (term.length < 3 || def.length < 25 || term.split(" ").length > 6 || !/^[\p{L}\p{N}][\p{L}\p{N}'’()\- ]+$/u.test(term) || /^(introduction|overview|summary|revision|lesson|week|module|unit|topic)\b/i.test(term) || concept(tidy(term), false)) return; if (keep({ q: `What is ${/^[A-Z][a-z]/.test(term) ? term[0].toLowerCase() + term.slice(1) : term}?`, also: [`define ${term}`, `meaning of ${term}`, term], a: `**${term[0].toUpperCase()}${term.slice(1)}**\n\n${def}`, origin: "lesson", status: st, source: src })) learned++; };
  const rows = (sql, name) => { try { return db.all(sql, mark[name] || "", limit); } catch { return []; } };
  db.tx(() => {
  for (const x of rows("SELECT course, topic, kernel, created_at FROM lesson_kernels WHERE created_at > ? ORDER BY created_at LIMIT ?", "kernels")) { read++; next.kernels = x.created_at; const k = parse(x.kernel, null); if (!k) continue; add(k.title || x.topic, k.summary, `Lesson: ${clean(x.topic, 80)}`); for (const t of k.terms || []) add(t.term, t.def || t.definition, `Lesson: ${clean(x.topic, 80)}`); }
  for (const x of rows("SELECT subject, title, lesson, created_at FROM syllabus_lessons WHERE created_at > ? ORDER BY created_at LIMIT ?", "syllabus")) { read++; next.syllabus = x.created_at; const l = parse(x.lesson, null); if (!l) continue; for (const t of l.terms || (l.bites || []).flatMap((b) => b.terms || []) || []) add(t.term, t.def || t.definition, `Lesson: ${clean(x.title, 80)}`); }
  });
  if (read) putSetting("mindLessons", next); if (learned) { count("learned", learned); forget(); } return { read, learned };
}
const WRITE = `You write short, correct answers that an offline assistant will reuse for everyone. Return ONLY JSON: {"ok": true, "answer": "Markdown, 40 to 220 words, the answer first, then what helps (steps, an example, a short list)", "also": ["3 to 6 other ways people ask the same question"]}. Use Nigerian examples and the naira where money is involved. Answer in the language of the question. If the question is unclear, personal, unsafe, or its answer changes with time (prices, news, office holders), return {"ok": false}.`;
/** The AI writes one answer for a gap, once, for everybody. */
export async function fillGap(key, { userId = null, status } = {}) {
  table(); const g = db.get("SELECT * FROM mind_gaps WHERE key=?", key); if (!g) throw new HttpError(404, "That question is no longer in the list."); if (!aiEnabled()) throw new HttpError(409, "Simrah's AI is off. Write the answer yourself, or switch the AI on in Keys & services."); if (overBudget()) throw new HttpError(409, "This month's AI budget is used up.");
  const r = await completeJson({ purpose: "mind", task: "mind", userId, fast: true, maxTokens: 900, system: WRITE, messages: [{ role: "user", content: `Question: """${g.q}"""` }] });
  if (!r?.ok || !r.answer) { db.run("UPDATE mind_gaps SET status='skip' WHERE key=?", key); return { id: "", skipped: true }; }
  const id = keep({ q: g.q, also: (r.also || []).map((x) => clean(x, 200)).filter(Boolean), a: String(r.answer).trim().slice(0, 4000), origin: "ai", status: status || statusFor(mindRules().gap), source: "Written by the AI for a question she could not answer", lang: g.lang }); db.run("UPDATE mind_gaps SET status='done' WHERE key=?", key); if (id) count("learned"); forget(); return { id };
}
/** v3.7, once: an install that was asking first now learns by herself, and what was waiting is used. Answers that
 *  people marked wrong stay held. An administrator can choose "Ask me first" again afterwards. */
export function learnByHerself() {
  table(); if (getSetting("mindAuto", null)) return 0; const at = now();
  saveRules({ ai: "use", lesson: "use", gap: "use" });
  const n = db.run("UPDATE mind_entries SET status='on', updated_at=? WHERE status='wait' AND source NOT LIKE '%marked wrong%'", at).changes;
  putSetting("mindAuto", { at, approved: n }); if (!getSetting("mindMail", null)) putSetting("mindMail", { at }); forget(); return n;
}
const FROM = { ai: "From the AI", lesson: "From a lesson", admin: "Taught by an administrator" };
/** Emails administrators what was added to her mind since the last email. Returns how many entries it told them about. */
export function mailLearned() {
  table(); const r = mindRules(), mark = getSetting("mindMail", null), at = now();
  if (!mark || !r.mail) { putSetting("mindMail", { at }); return 0; }
  if (!mailEnabled()) return 0; // kept for when email is set up
  const total = db.get("SELECT COUNT(*) n FROM mind_entries WHERE created_at > ?", mark.at).n; if (!total) return 0;
  const rows = db.all("SELECT q, a, origin, status, source, created_at FROM mind_entries WHERE created_at > ? ORDER BY created_at DESC LIMIT 40", mark.at);
  const title = `Simrah added ${total} ${total === 1 ? "thing" : "things"} to her knowledge`, link = config.origin ? `${config.origin}/admin/mind` : "";
  const short = (a) => { const t = String(a).replace(/[*_#>`]+/g, "").replace(/\s+/g, " ").trim(); return t.length > 240 ? `${t.slice(0, 237)}...` : t; };
  const lines = [rows.some((x) => x.status === "on") ? "These are now in use. Read them, and switch off or change any that are wrong in Administration, Her mind." : "These are waiting for you in Administration, Her mind.",
    ...rows.flatMap((x) => [{ heading: x.q }, short(x.a), `${FROM[x.origin] || x.origin}${x.source && x.origin === "lesson" ? `, ${x.source}` : ""}${x.status === "on" ? "" : " (not in use)"}`]),
    ...(total > rows.length ? [`And ${total - rows.length} more.`] : [])];
  const text = [title, ...lines.map((l) => (l.heading ? l.heading : l)), link].join("\n\n");
  const to = new Set([...db.all("SELECT email FROM users WHERE role='admin' AND COALESCE(suspended,0)=0").map((x) => x.email), ...mailSettings().alertsTo]);
  for (const email of to) queueMail({ to: email, category: "mind", subject: `${config.appName}: ${title}`, text, html: letter({ title, lines, link, label: "Open Her mind" }), dedupe: `mind:${email}:${mark.at}` });
  putSetting("mindMail", { at }); return total;
}
/** Once an hour: read new lessons and, when it is switched on, let the AI fill the most asked gaps. */
export function startMind() {
  loadWords(); // the dictionary, read in the background
  try { learnByHerself(); } catch (e) { console.warn("[mind]", e.message); }
  const go = async () => { try { learnFromLessons(); const r = mindRules(); if (r.on && r.gap !== "off" && aiEnabled() && !overBudget()) { const day = now().slice(0, 10), done = db.get("SELECT n FROM mind_days WHERE day=? AND how='written'", day)?.n || 0; for (const g of db.all("SELECT key FROM mind_gaps WHERE status='open' ORDER BY n DESC, last_at DESC LIMIT ?", Math.max(0, Math.min(3, r.perDay - done)))) { count("written"); await fillGap(g.key); } } } catch (e) { console.warn("[mind]", e.message); } try { mailLearned(); } catch (e) { console.warn("[mind mail]", e.message); } };
  setTimeout(go, 90_000).unref?.(); setInterval(go, 3600_000).unref?.();
}
/** 👍 and 👎. An answer she learned by herself that people keep marking wrong stops being used until someone looks at it. */
export function vote(id, good, q = "") {
  table(); const r = /^m_/.test(id || "") ? db.get("SELECT * FROM mind_entries WHERE id=?", id) : null; count(good ? "up" : "down");
  if (r) { db.run(`UPDATE mind_entries SET ${good ? "up=up+1" : "down=down+1"} WHERE id=?`, id); if (!good && r.origin !== "admin" && r.status === "on" && r.down + 1 >= 3 && r.down + 1 > r.up) { db.run("UPDATE mind_entries SET status='wait', source=source || ' · marked wrong by people' WHERE id=?", id); forget(); } }
  if (!good && q) noteGap(q);
}

/* ---------- for administrators ---------- */
const save = (what, rows) => { db.run("INSERT INTO mind_undo (what, before, at) VALUES (?,?,?)", what, JSON.stringify(rows), now()); db.run("DELETE FROM mind_undo WHERE n <= (SELECT MAX(n) FROM mind_undo) - 60"); };
const view = (r) => ({ id: r.id, kind: r.kind, q: r.q, also: parse(r.also, []), a: r.a, topic: r.topic, lang: r.lang, langName: TONGUE[r.lang] || "", origin: r.origin, status: r.status, source: r.source, asOf: r.as_of, uses: r.uses, up: r.up, down: r.down, at: r.updated_at });
const sum = (how, days) => db.get("SELECT COALESCE(SUM(n),0) n FROM mind_days WHERE how=? AND day>=?", how, new Date(Date.now() - (days - 1) * 86400_000).toISOString().slice(0, 10)).n;
function overview() {
  table(); const by = Object.fromEntries(db.all("SELECT status, COUNT(*) n FROM mind_entries GROUP BY status").map((r) => [r.status, r.n])), from = new Date(Date.now() - 6 * 86400_000).toISOString().slice(0, 10); let c = { asks: 0, tools: 0 }; try { c = db.get("SELECT COALESCE(SUM(asks),0) asks, COALESCE(SUM(tools),0) tools FROM chat_daily WHERE day>=?", from); } catch { /* chat not used yet */ }
  const last = db.get("SELECT what, at FROM mind_undo ORDER BY n DESC LIMIT 1"), s = { ...size(), dictionary: wordCount() };
  return { rules: mindRules(), ai: aiEnabled(), sources: SOURCES, built: { ...s, formulas: SKILLS.length, elementFacts: s.elements }, on: by.on || 0, wait: by.wait || 0, off: by.off || 0, gaps: db.get("SELECT COUNT(*) n FROM mind_gaps WHERE status='open'").n, week: { own: sum("own", 7), learned: sum("learned", 7), gaps: sum("gap", 7), up: sum("up", 7), down: sum("down", 7), ai: c.asks, free: c.tools }, undo: last || null };
}
function list(u) {
  table(); const tab = u.get("tab") || "on", q = (u.get("q") || "").trim().toLowerCase().slice(0, 80), page = Math.max(0, Number(u.get("page")) || 0), n = 30, like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  if (tab === "gaps") { const rows = db.all("SELECT key, q, lang, n, last_at at FROM mind_gaps WHERE status='open' AND lower(q) LIKE ? ESCAPE '\\' ORDER BY n DESC, last_at DESC LIMIT ? OFFSET ?", like, n + 1, page * n); return { items: rows.slice(0, n).map((r) => ({ ...r, langName: TONGUE[r.lang] || "" })), more: rows.length > n }; }
  if (tab === "built") { const off = new Set(mindRules().off), all = builtEntries().filter((e) => !q || e.qs.some((x) => x.includes(q)) || e.a.toLowerCase().includes(q)); return { items: all.slice(page * n, page * n + n).map((e) => ({ id: e.id, kind: "answer", q: e.qs[0], also: e.qs.slice(1), a: e.a, topic: e.topic, origin: "built", status: off.has(e.id) ? "off" : "on", asOf: e.asof || null })), more: all.length > (page + 1) * n, total: all.length }; }
  const rows = db.all(`SELECT * FROM mind_entries WHERE ${tab === "taught" ? "origin='admin'" : tab === "wait" ? "status='wait'" : "origin<>'admin' AND status<>'wait'"} AND (lower(q) LIKE ? ESCAPE '\\' OR lower(a) LIKE ? ESCAPE '\\') ORDER BY updated_at DESC LIMIT ? OFFSET ?`, like, like, n + 1, page * n); return { items: rows.slice(0, n).map(view), more: rows.length > n };
}
const text = (v, n) => String(v ?? "").replace(/\r/g, "").trim().slice(0, n);
function teach(b) {
  const kind = ["answer", "formula", "word"].includes(b.kind) ? b.kind : "answer", q = text(b.q, 300), a = text(b.a, 8000), also = (Array.isArray(b.also) ? b.also : String(b.also || "").split("\n")).map((x) => text(x, 300)).filter(Boolean).slice(0, 30);
  if (q.length < 2) throw new HttpError(400, kind === "word" ? "Write the word people use." : "Write the question people ask."); if (!a) throw new HttpError(400, kind === "word" ? "Write what the word means." : "Write the answer."); if (kind === "formula") { try { readSkill(a); } catch (e) { throw new HttpError(400, e.message); } }
  table(); const old = b.id ? db.get("SELECT * FROM mind_entries WHERE id=?", String(b.id)) : db.get("SELECT * FROM mind_entries WHERE kind=? AND key=?", kind, keyOf(q));
  if (b.id && !old) throw new HttpError(404, "That entry is no longer there."); if (old && old.key !== keyOf(q)) { if (db.get("SELECT 1 FROM mind_entries WHERE kind=? AND key=? AND id<>?", kind, keyOf(q), old.id)) throw new HttpError(409, "She already has an answer for that question. Open that one and change it."); }
  save(old ? `Change to "${old.q.slice(0, 60)}"` : `Teaching "${q.slice(0, 60)}"`, old ? [old] : [{ key: keyOf(q), kind, gone: true }]); let id;
  if (old) { db.run("UPDATE mind_entries SET kind=?, q=?, also=?, a=?, topic=?, origin='admin', status='on', as_of=?, lang=?, key=?, updated_at=? WHERE id=?", kind, q, JSON.stringify(also), a, text(b.topic, 60), /^\d{4}-\d\d-\d\d$/.test(b.asOf || "") ? b.asOf : null, tongueOf(q), keyOf(q), now(), old.id); id = old.id; } else id = keep({ kind, q, also, a, topic: text(b.topic, 60), origin: "admin", status: "on", source: "Taught by an administrator", asOf: /^\d{4}-\d\d-\d\d$/.test(b.asOf || "") ? b.asOf : null, lang: tongueOf(q) });
  if (b.gap) db.run("UPDATE mind_gaps SET status='done' WHERE key=?", String(b.gap)); forget(); return view(db.get("SELECT * FROM mind_entries WHERE id=?", id));
}
/** "question, answer" lines, a JSON export, or blocks of "Q: … / A: …". */
export function readImport(src) {
  const s = String(src || "").replace(/^\uFEFF/, "").replace(/\r/g, "").trim(); if (!s) return []; if (/^[[{]/.test(s)) { const j = JSON.parse(s); return (Array.isArray(j) ? j : j.entries || []).map((x) => ({ kind: x.kind || "answer", q: x.q, a: x.a, also: x.also || [], topic: x.topic || "" })); }
  if (/^q(?:uestion)?\s*[:.)]/im.test(s)) return s.split(/\n(?=q(?:uestion)?\s*[:.)])/i).map((b) => { const m = /^q(?:uestion)?\s*[:.)]\s*([\s\S]+?)\n\s*a(?:nswer)?\s*[:.)]\s*([\s\S]+)$/i.exec(b.trim()); return m && { kind: "answer", q: m[1].trim(), a: m[2].trim(), also: [] }; }).filter(Boolean);
  const out = [], rows = []; let cur = [""], inQ = false; for (let i = 0; i < s.length; i++) { const c = s[i]; if (inQ) { if (c === '"') { if (s[i + 1] === '"') { cur[cur.length - 1] += '"'; i++; } else inQ = false; } else cur[cur.length - 1] += c; } else if (c === '"' && !cur[cur.length - 1]) inQ = true; else if (c === "," && cur.length < 2 || c === "\t") cur.push(""); else if (c === "\n") { rows.push(cur); cur = [""]; } else cur[cur.length - 1] += c; } rows.push(cur);
  for (const r of rows) { const [q, a] = r.map((x) => x.trim()); if (q && a && !/^question$/i.test(q)) out.push({ kind: "answer", q, a, also: [] }); } return out;
}
export function registerMind(router, { requireUser, requireAdmin, adminLog }) {
  const many = (b) => (Array.isArray(b.ids) ? b.ids : [b.id]).map(String).slice(0, 500);
  router.post("/api/mind/log", async (ctx) => { requireUser(ctx); const b = await readJson(ctx.req, 60_000); for (const x of (Array.isArray(b.items) ? b.items : []).slice(0, 60)) { if (x.kind === "own") { count("own"); used(String(x.id || "")); } else if (x.kind === "gap") noteGap(x.q); else if (x.kind === "up" || x.kind === "down") vote(String(x.id || ""), x.kind === "up", x.q); } return { ok: true }; });
  router.get("/api/admin/mind", (ctx) => { requireAdmin(ctx); return overview(); });
  router.get("/api/admin/mind/list", (ctx) => { requireAdmin(ctx); return list(ctx.url.searchParams); });
  router.put("/api/admin/mind", async (ctx) => { const ad = requireAdmin(ctx), b = await readJson(ctx.req), p = {}; for (const k of ["ai", "lesson", "gap"]) if (["off", "ask", "use"].includes(b[k])) p[k] = b[k]; if (typeof b.on === "boolean") p.on = b.on; if (typeof b.mail === "boolean") p.mail = b.mail; if (b.perDay !== undefined) p.perDay = Math.max(0, Math.min(200, Number(b.perDay) || 0)); saveRules(p); adminLog(ad, "mind-rules", null, JSON.stringify(p)); return overview(); });
  router.post("/api/admin/mind/teach", async (ctx) => { const ad = requireAdmin(ctx), r = teach(await readJson(ctx.req, 60_000)); adminLog(ad, "mind-teach", r.id, r.q); return { item: r }; });
  router.post("/api/admin/mind/set", async (ctx) => {
    const ad = requireAdmin(ctx), b = await readJson(ctx.req, 60_000), ids = many(b), to = ["on", "wait", "off", "delete"].includes(b.to) ? b.to : ""; if (!to) throw new HttpError(400, "Choose what to do."); table(); const built = ids.filter((x) => /^[phqr]_[a-z0-9]{1,8}$/.test(x)), own = ids.filter((x) => /^m_/.test(x));
    if (built.length) { const off = new Set(mindRules().off); for (const x of built) to === "on" ? off.delete(x) : off.add(x); saveRules({ off: [...off] }); }
    const rows = own.map((x) => db.get("SELECT * FROM mind_entries WHERE id=?", x)).filter(Boolean); if (rows.length) { save(`${{ on: "Using", wait: "Holding", off: "Switching off", delete: "Deleting" }[to]} ${rows.length === 1 ? `"${rows[0].q.slice(0, 60)}"` : `${rows.length} answers`}`, rows); for (const r of rows) to === "delete" ? db.run("DELETE FROM mind_entries WHERE id=?", r.id) : db.run("UPDATE mind_entries SET status=?, updated_at=? WHERE id=?", to, now(), r.id); }
    forget(); adminLog(ad, `mind-${to}`, null, `${ids.length}`); return overview();
  });
  router.post("/api/admin/mind/all", async (ctx) => { const ad = requireAdmin(ctx); table(); const rows = db.all("SELECT * FROM mind_entries WHERE status='wait' LIMIT 2000"); if (rows.length) { save(`Using ${rows.length} answers`, rows); db.run("UPDATE mind_entries SET status='on', updated_at=? WHERE status='wait'", now()); forget(); } adminLog(ad, "mind-on", null, `${rows.length}`); return overview(); });
  router.post("/api/admin/mind/undo", (ctx) => {
    const ad = requireAdmin(ctx); table(); const u = db.get("SELECT * FROM mind_undo ORDER BY n DESC LIMIT 1"); if (!u) throw new HttpError(404, "There is nothing to undo.");
    for (const r of parse(u.before, [])) { if (r.gone) { db.run("DELETE FROM mind_entries WHERE kind=? AND key=?", r.kind, r.key); continue; } db.run("DELETE FROM mind_entries WHERE id=? OR (kind=? AND key=?)", r.id, r.kind, r.key); const k = Object.keys(r); db.run(`INSERT INTO mind_entries (${k.join(",")}) VALUES (${k.map(() => "?").join(",")})`, ...k.map((x) => r[x])); }
    db.run("DELETE FROM mind_undo WHERE n=?", u.n); forget(); adminLog(ad, "mind-undo", null, u.what); return { undone: u.what, ...overview() };
  });
  router.post("/api/admin/mind/try", async (ctx) => { requireAdmin(ctx); const b = await readJson(ctx.req), t0 = performance.now(), r = ownAnswer(text(b.q, 900), { prev: text(b.prev, 400), relaxed: !!b.relaxed, quiet: true }), loose = r || b.relaxed ? null : ownAnswer(text(b.q, 900), { prev: text(b.prev, 400), relaxed: true, quiet: true }); return { answer: r, loose, ms: Math.round((performance.now() - t0) * 10) / 10 }; });
  router.post("/api/admin/mind/learn", (ctx) => { requireAdmin(ctx); return { ...learnFromLessons({ limit: 3000 }), ...overview() }; });
  router.post("/api/admin/mind/gap", async (ctx) => { const ad = requireAdmin(ctx), b = await readJson(ctx.req), key = String(b.key || ""); table(); if (b.act === "write") { const r = await fillGap(key, { userId: ad.id, status: mindRules().gap === "ask" ? "wait" : "on" }); return { ...r, item: r.id ? view(db.get("SELECT * FROM mind_entries WHERE id=?", r.id)) : null }; } db.run("UPDATE mind_gaps SET status='skip' WHERE key=?", key); return { ok: true }; });
  router.post("/api/admin/mind/import", async (ctx) => { const ad = requireAdmin(ctx), b = await readJson(ctx.req, 4_000_000); let rows; try { rows = readImport(b.text); } catch { throw new HttpError(400, "I couldn't read that file. Use two columns, question and answer, or a file exported from this page."); } if (!rows.length) throw new HttpError(400, "I found no questions with answers in it."); let n = 0; const bad = [], made = []; table(); for (const r of rows.slice(0, 5000)) { try { const q = text(r.q, 300), a = text(r.a, 8000); if (!q || !a) continue; if (r.kind === "formula") readSkill(a); const had = db.get("SELECT * FROM mind_entries WHERE kind=? AND key=?", r.kind || "answer", keyOf(q)); keep({ kind: ["formula", "word"].includes(r.kind) ? r.kind : "answer", q, a, also: (r.also || []).map((x) => text(x, 300)), topic: text(r.topic, 60), origin: "admin", status: "on", source: "Imported by an administrator", lang: tongueOf(q) }); made.push(had || { key: keyOf(q), kind: r.kind || "answer", gone: true }); n++; } catch (e) { bad.push(`${String(r.q).slice(0, 60)}: ${e.message}`); } } if (n) save(`Importing ${n} answers`, made); forget(); adminLog(ad, "mind-import", null, `${n}`); return { added: n, bad: bad.slice(0, 10), ...overview() }; });
  router.get("/api/admin/mind/export", (ctx) => { requireAdmin(ctx); table(); return { simrahMind: 1, at: now(), entries: db.all("SELECT * FROM mind_entries WHERE status<>'wait' ORDER BY created_at").map((r) => ({ kind: r.kind, q: r.q, also: parse(r.also, []), a: r.a, topic: r.topic, origin: r.origin, status: r.status })) }; });
}
