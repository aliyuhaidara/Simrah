// v2.42 What Simrah knows about each person, kept small on the server and learnt as she goes.
//
// One row per person (chat_profile): a compact profile of labelled facts ("work", "location", "style"…), each new
// fact replacing the old one with the same label, plus a short list of other notes, the tools they use most and the
// subjects they ask about. It is learnt from three places, none of which costs an extra AI call:
//   1. what people say plainly ("my name is…", "I run a…", "remember that…"), read on the server with a few patterns;
//   2. the notes the AI already returns with each answer ("remember": [{k, v}]);
//   3. which phone tools they use and what their chats are about (counted).
// Compression is structural: labels overwrite, notes are de-duplicated and capped, counts keep only the top few and
// fade. Reading and writing is one indexed row per message, so it costs shared hosting next to nothing.
// People see and delete every item (Simrah Chat → settings → What Simrah remembers, or Profile), or all of it.
// v2.95 the profile is compressed and encrypted with the person's own key (src/chatVault.js); older plain rows are locked
// the first time the server starts with this version. Notes are chosen by what the message is about, not sent every time.
import { db, now } from "./db.js";
import { lock, unlock, wordsOf } from "./chatVault.js";

const KEYS = { name: "Likes to be called", work: "Work", business: "Business", location: "Lives in", language: "Language", style: "Prefers", education: "Studies", goal: "Goal", family: "Family", faith: "Faith", health: "Health note", people: "People in their life", exam: "Exam or deadline", device: "Phone or computer" };
const NOTE_MAX = 80, TOP = 8, SECRET = /password|passcode|\bpin\b|card number|cvv|account number|\bbvn\b|\bnin\b|\botp\b|seed phrase|private key/i;
let ready = false;
const seal = (uid, p) => `b1:${lock(uid, "memory", p).toString("base64")}`;
const open = (uid, data) => (String(data).startsWith("b1:") ? unlock(uid, "memory", Buffer.from(String(data).slice(3), "base64")) : JSON.parse(data || "null"));
const table = () => {
  if (ready) return; db.run("CREATE TABLE IF NOT EXISTS chat_profile (user_id TEXT PRIMARY KEY, data TEXT NOT NULL DEFAULT '{}', updated_at TEXT NOT NULL)"); ready = true;
  for (const r of db.all("SELECT user_id, data FROM chat_profile WHERE data NOT LIKE 'b1:%'")) { try { db.run("UPDATE chat_profile SET data=? WHERE user_id=?", seal(r.user_id, JSON.parse(r.data)), r.user_id); } catch { /* a broken row starts afresh when it is next used */ } }
};
export const lockMemories = () => table();
const clip = (v, n) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const norm = (s) => clip(s, 300).toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, "").replace(/\s+/g, " ");

function load(userId) {
  table();
  let p = null; try { const row = db.get("SELECT data FROM chat_profile WHERE user_id=?", userId); p = row ? open(userId, row.data) : null; } catch (e) { console.warn("[chat memory] a profile couldn't be opened:", e.message); p = null; }
  p ||= { facts: {}, notes: [], tools: {}, topics: {}, v: 1 };
  // the notes kept before 2.42 (one row each) move into the profile once
  if (!p.migrated) {
    let old = [];
    try { old = db.all("SELECT text, created_at FROM chat_memory WHERE user_id=? ORDER BY created_at", userId); } catch { /* no old table */ }
    for (const r of old) { const k = labelOf(r.text); if (k) p.facts[k] = { v: clip(r.text, 160), at: r.created_at }; else addNote(p, r.text, r.created_at); }
    p.migrated = true;
    if (old.length) { save(userId, p); db.run("DELETE FROM chat_memory WHERE user_id=?", userId); } // saved first, then the old rows go
  }
  return p;
}
function save(userId, p) { table(); db.run("INSERT INTO chat_profile (user_id, data, updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at", userId, seal(userId, p), now()); }
function addNote(p, text, at = now()) {
  const t = clip(text, 200); if (t.length < 4 || SECRET.test(t)) return false;
  const n = norm(t);
  if (p.notes.some((x) => norm(x.t) === n || (n.length > 24 && norm(x.t).includes(n)))) return false;
  p.notes = [{ t, at }, ...p.notes.filter((x) => !(norm(x.t).length > 24 && n.includes(norm(x.t))))].slice(0, NOTE_MAX); // a longer version replaces a shorter one
  return true;
}
/** Sorts a fact into its label ("Runs a fabric shop" → business) when the AI or a pattern didn't say. */
function labelOf(text) {
  const t = text.toLowerCase();
  if (/^(likes to be called|name is|called)\b/.test(t)) return "name";
  if (/^(runs|owns)\b|\b(shop|business|store|company|restaurant|salon|startup)\b/.test(t)) return "business";
  if (/^(works|is a|is an)\b|\b(job|works as|profession)\b/.test(t)) return "work";
  if (/^(lives|based) in\b|\blives in\b/.test(t)) return "location";
  if (/^prefers\b|\b(answers|replies)\b/.test(t)) return "style";
  if (/\b(studies|student|studying|university|school)\b/.test(t)) return "education";
  if (/\b(goal|wants to|plans to|aims to|saving for)\b/.test(t)) return "goal";
  return "";
}
/** Learn facts: [{k, v}] or plain strings. Returns what was newly learnt (to show "Remembered: …"). */
export function learn(userId, facts = []) {
  if (!facts.length) return [];
  const p = load(userId), learnt = [];
  for (const f of facts.slice(0, 6)) {
    const raw = typeof f === "string" ? { v: f } : f || {};
    const v = clip(raw.v ?? raw.value ?? raw.text, 160); if (v.length < 3 || SECRET.test(v)) continue;
    const k = KEYS[raw.k] ? raw.k : labelOf(v);
    if (k) { if (norm(p.facts[k]?.v) === norm(v)) continue; p.facts[k] = { v, at: now() }; learnt.push(v); }
    else if (addNote(p, v)) learnt.push(v);
  }
  if (learnt.length) save(userId, p);
  return learnt;
}
/** A tool used, or a subject talked about: counted, the top few kept, old ones fading. */
export function noteUse(userId, { tool = "", topic = "" } = {}) {
  const p = load(userId);
  const bump = (map, key) => { if (!key) return; for (const k of Object.keys(map)) map[k] *= 0.97; map[key] = (map[key] || 0) + 1; const keep = Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, TOP); for (const k of Object.keys(map)) delete map[k]; for (const [k, n] of keep) map[k] = Math.round(n * 100) / 100; };
  bump(p.tools, clip(tool, 30).toLowerCase());
  bump(p.topics, clip(topic, 40).toLowerCase().replace(/^(how to|what is|about)\s+/, ""));
  save(userId, p);
}
/**
 * The few lines that go to the AI with each message. Who they are always goes (it is short); of the notes, those about
 * this message and the newest three. A person with 80 notes costs no more than one with eight.
 */
const ALWAYS = ["name", "work", "business", "education", "style", "language", "location", "goal", "exam"];
export function memoryBrief(userId, about = "") {
  const p = load(userId), lines = [], want = new Set(wordsOf(about)), hits = (t) => wordsOf(t).filter((w) => want.has(w)).length;
  for (const [k, f] of Object.entries(p.facts)) if (KEYS[k] && (!about || ALWAYS.includes(k) || hits(`${KEYS[k]} ${f.v}`))) lines.push(`${KEYS[k]}: ${f.v.replace(new RegExp(`^${KEYS[k]}\\s*:?\\s*`, "i"), "")}`);
  const pick = p.notes.map((n, i) => ({ n, i, h: hits(n.t) })), chosen = about ? [...pick.filter((x) => x.h).sort((a, b) => b.h - a.h || a.i - b.i).slice(0, 6), ...pick.filter((x) => !x.h).slice(0, 3)] : pick.slice(0, 15);
  for (const x of chosen) lines.push(x.n.t);
  const tools = Object.keys(p.tools).slice(0, 3), topics = Object.keys(p.topics).slice(0, 5);
  if (tools.length) lines.push(`Often uses: ${tools.join(", ")}`);
  if (topics.length) lines.push(`Often asks about: ${topics.join(", ")}`);
  return lines;
}
/** Everything, for the person to see and delete: [{ id, text, kind }]. */
export function memoryItems(userId) {
  const p = load(userId);
  return [
    ...Object.entries(p.facts).map(([k, f]) => ({ id: `f:${k}`, text: `${KEYS[k]}: ${f.v.replace(new RegExp(`^${KEYS[k]}\\s*:?\\s*`, "i"), "")}`, kind: "fact", created_at: f.at })),
    ...p.notes.map((n, i) => ({ id: `n:${i}:${norm(n.t).slice(0, 20)}`, text: n.t, kind: "note", created_at: n.at })),
    ...(Object.keys(p.tools).length ? [{ id: "u:tools", text: `Tools you use most: ${Object.keys(p.tools).slice(0, 5).join(", ")}`, kind: "usage" }] : []),
    ...(Object.keys(p.topics).length ? [{ id: "u:topics", text: `You often ask about: ${Object.keys(p.topics).slice(0, 6).join(", ")}`, kind: "usage" }] : []),
  ];
}
export function forget(userId, id) {
  const p = load(userId), s = String(id);
  if (s.startsWith("f:")) delete p.facts[s.slice(2)];
  else if (s.startsWith("n:")) { const [, i, tag] = s.split(":"); const at = Number(i); if (p.notes[at] && norm(p.notes[at].t).slice(0, 20) === tag) p.notes.splice(at, 1); else p.notes = p.notes.filter((n) => norm(n.t).slice(0, 20) !== tag); }
  else if (s === "u:tools") p.tools = {};
  else if (s === "u:topics") p.topics = {};
  save(userId, p);
}
export function forgetAll(userId) { table(); db.run("DELETE FROM chat_profile WHERE user_id=?", userId); try { db.run("DELETE FROM chat_memory WHERE user_id=?", userId); } catch { /* gone */ } }
export function memoryCount(userId) { return memoryItems(userId).length; }
export function memoryStats() { table(); return { people: db.get("SELECT COUNT(*) n FROM chat_profile").n, bytes: db.get("SELECT COALESCE(SUM(LENGTH(data)),0) n FROM chat_profile").n }; }
