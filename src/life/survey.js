// v2.96 Fieldwork: questionnaires people answer by link, by code, or on the researcher's own phone with no internet. Answers are anonymous and sealed;
// nothing about who answered or from where is kept. Uses no AI: the statistics are worked out on the researcher's phone.
import { db, now } from "../db.js";
import { HttpError } from "../http.js";
import { id, lock, need, open, secret, str } from "./store.js";

export const TYPES = ["one", "many", "scale", "num", "text", "head"];
const MAX_Q = 120, MAX_ANSWERS = 5000, MAX_SURVEYS = 60;
let made = false;
export function ensureSurveys() {
  if (made) return; db.exec(`CREATE TABLE IF NOT EXISTS surveys (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, key TEXT NOT NULL UNIQUE, title TEXT NOT NULL, data TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL); CREATE INDEX IF NOT EXISTS surveys_user ON surveys (user_id);
    CREATE TABLE IF NOT EXISTS survey_answers (id TEXT PRIMARY KEY, survey_id TEXT NOT NULL, data TEXT NOT NULL, by TEXT NOT NULL, at TEXT NOT NULL); CREATE INDEX IF NOT EXISTS survey_answers_survey ON survey_answers (survey_id);`); made = true;
}
const me = (u) => { need(u, "fieldwork", "Fieldwork"); ensureSurveys(); return u; };
const count = (sid) => db.get("SELECT COUNT(*) n FROM survey_answers WHERE survey_id=?", sid).n;
const mine = (u, sid) => { me(u); const s = db.get("SELECT * FROM surveys WHERE id=? AND user_id=?", sid, u.id); if (!s) throw new HttpError(404, "That questionnaire isn't here."); return s; };

/** Keeps only what a questionnaire may hold, and gives each question a steady id. */
export function clean(b) {
  const scale = (Array.isArray(b?.scale) ? b.scale : []).map((x) => str(x, 40)).filter(Boolean).slice(0, 7), qs = (Array.isArray(b?.questions) ? b.questions : []).slice(0, MAX_Q), seen = new Set(), out = [];
  for (const q of qs) {
    const t = TYPES.includes(q?.t) ? q.t : "text", text = str(q?.q, 500); if (!text) continue; let qid = /^[a-z0-9]{2,12}$/.test(q.id || "") ? q.id : ""; while (!qid || seen.has(qid)) qid = `q${Math.random().toString(36).slice(2, 8)}`; seen.add(qid);
    const o = ["one", "many"].includes(t) ? (Array.isArray(q.o) ? q.o : []).map((x) => str(x, 160)).filter(Boolean).slice(0, 30) : undefined; if (o && o.length < 2) throw new HttpError(400, `Give at least two answers to choose from: "${text.slice(0, 60)}"`);
    out.push({ id: qid, t, q: text, ...(o ? { o } : {}), ...(t === "head" ? {} : { need: q.need !== false }), ...(t === "scale" && q.rev ? { rev: true } : {}) });
  }
  return { intro: str(b?.intro, 3000), scale: scale.length >= 3 ? scale : ["Strongly disagree", "Disagree", "Undecided", "Agree", "Strongly agree"], questions: out };
}
const view = (s) => ({ id: s.id, key: s.key, title: s.title, status: s.status, ...open(s.data), answers: count(s.id), at: s.updated_at });
export function list(u) { me(u); return { surveys: db.all("SELECT * FROM surveys WHERE user_id=? ORDER BY updated_at DESC", u.id).map((s) => ({ id: s.id, key: s.key, title: s.title, status: s.status, questions: (open(s.data)?.questions || []).filter((q) => q.t !== "head").length, answers: count(s.id), at: s.updated_at })) }; }
export const one = (u, sid) => view(mine(u, sid));
export function create(u, b) {
  me(u); if (db.get("SELECT COUNT(*) n FROM surveys WHERE user_id=?", u.id).n >= MAX_SURVEYS) throw new HttpError(400, "You have many questionnaires already. Delete one you no longer need."); const title = str(b.title, 160); if (!title) throw new HttpError(400, "Give the questionnaire a title.");
  const sid = id("sv"); db.run("INSERT INTO surveys (id,user_id,key,title,data,status,created_at,updated_at) VALUES (?,?,?,?,?,'draft',?,?)", sid, u.id, secret(), title, lock(clean(b)), now(), now()); return one(u, sid);
}
/** The questions are fixed once somebody has answered: changing them would change what the answers mean. */
export function save(u, sid, b) {
  const s = mine(u, sid); let data = open(s.data), title = b.title === undefined ? s.title : str(b.title, 160) || s.title;
  if (b.questions || b.scale || b.intro !== undefined) { const next = clean({ ...data, ...b }); if (count(sid) && JSON.stringify([next.questions, next.scale]) !== JSON.stringify([data.questions, data.scale])) throw new HttpError(409, "People have answered already, so the questions can't change. Make a copy to change them."); data = next; }
  let status = ["draft", "open", "closed"].includes(b.status) ? b.status : s.status; if (status === "open" && !data.questions.some((q) => q.t !== "head")) throw new HttpError(400, "Add at least one question first."); if (status === "draft" && count(sid)) status = "closed";
  db.run("UPDATE surveys SET title=?, data=?, status=?, updated_at=? WHERE id=?", title, lock(data), status, now(), sid); return one(u, sid);
}
export function copyOf(u, sid) { const s = mine(u, sid); return create(u, { ...open(s.data), title: `${s.title.slice(0, 150)} (copy)` }); }
export function drop(u, sid) { mine(u, sid); db.tx(() => { db.run("DELETE FROM survey_answers WHERE survey_id=?", sid); db.run("DELETE FROM surveys WHERE id=?", sid); }); return { ok: true }; }

const byKey = (key) => { ensureSurveys(); const s = db.get("SELECT * FROM surveys WHERE key=?", String(key || "")); if (!s) throw new HttpError(404, "This questionnaire is no longer here."); return s; };
/** What a person answering sees. */
export function form(key) { const s = byKey(key), d = open(s.data); if (s.status !== "open") return { title: s.title, closed: true }; return { title: s.title, intro: d.intro, scale: d.scale, questions: d.questions, by: db.get("SELECT name FROM users WHERE id=?", s.user_id)?.name || "" }; }
export function check(d, given) {
  const out = {};
  for (const q of d.questions) {
    if (q.t === "head") continue; const v = given?.[q.id]; let ok = null;
    if (q.t === "one" && Number.isInteger(v) && v >= 0 && v < q.o.length) ok = v;
    else if (q.t === "many" && Array.isArray(v)) { const a = [...new Set(v.filter((x) => Number.isInteger(x) && x >= 0 && x < q.o.length))].sort((x, y) => x - y); if (a.length) ok = a; }
    else if (q.t === "scale" && Number.isInteger(v) && v >= 1 && v <= d.scale.length) ok = v;
    else if (q.t === "num" && v !== "" && v != null && Number.isFinite(Number(v)) && Math.abs(Number(v)) < 1e12) ok = Number(v);
    else if (q.t === "text") { const t = str(v, 2000); if (t) ok = t; }
    if (ok === null) { if (q.need) throw new HttpError(400, `Please answer: "${q.q.slice(0, 80)}"`); continue; } out[q.id] = ok;
  }
  return out;
}
function keep(s, b, by) {
  const aid = String(b?.id || ""); if (!/^[0-9a-f-]{36}$/.test(aid)) throw new HttpError(400, "Please open the questionnaire again.");
  const had = db.get("SELECT survey_id FROM survey_answers WHERE id=?", aid); if (had) { if (had.survey_id !== s.id) throw new HttpError(409, "Please open the questionnaire again."); return { ok: true, again: true }; } // the same answers sent twice count once
  if (count(s.id) >= MAX_ANSWERS) throw new HttpError(409, "This questionnaire has all the answers it can hold."); db.run("INSERT INTO survey_answers (id,survey_id,data,by,at) VALUES (?,?,?,?,?)", aid, s.id, lock(check(open(s.data), b.answers)), by, now()); return { ok: true };
}
export function answer(key, b) { const s = byKey(key); if (s.status !== "open") throw new HttpError(409, "This questionnaire is closed. Thank you."); if (!b?.agree) throw new HttpError(400, "Tick that you agree to take part."); return keep(s, b, "link"); }
/** Answers the researcher collected in person; ones gathered before it was closed still come in. */
export function collect(u, sid, b) { const s = mine(u, sid); if (s.status === "draft") throw new HttpError(409, "Open the questionnaire first."); const out = []; for (const a of (Array.isArray(b?.items) ? b.items : []).slice(0, 100)) { try { keep(s, a, "field"); out.push({ id: a.id, ok: true }); } catch (e) { out.push({ id: a?.id, ok: false, error: e instanceof HttpError ? e.message : "Could not be saved." }); } } return { items: out, answers: count(sid) }; }
export function answers(u, sid) { const s = mine(u, sid); return { ...view(s), rows: db.all("SELECT id,data,by,at FROM survey_answers WHERE survey_id=? ORDER BY at, id", sid).map((r) => ({ id: r.id, by: r.by, at: r.at.slice(0, 10), a: open(r.data) || {} })) }; }
export function dropAnswer(u, sid, aid) { mine(u, sid); db.run("DELETE FROM survey_answers WHERE id=? AND survey_id=?", aid, sid); return { ok: true }; }
export function forgetSurveys(uid) { ensureSurveys(); db.run("DELETE FROM survey_answers WHERE survey_id IN (SELECT id FROM surveys WHERE user_id=?)", uid); db.run("DELETE FROM surveys WHERE user_id=?", uid); }
