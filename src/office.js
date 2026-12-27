// v3.4 Office Desk inside Simrah: what its pages (public/suite/) ask the server for, beyond the shared work in src/suites.js.
//   documents   PDF files with a route of people who review, approve, sign and stamp in order; versions, marks and seals
//   messages    one person, a group or the whole office, with files, voice notes, marks and answers
//   meetings    video and audio rooms, now or on a schedule, for colleagues and for guests by link and passcode
//   notices     each person's own list, the bell, a push to their phone, and an email for the kinds they chose
// The server decides who is acting, in what order they act and what time it was; it never trusts the page for any of those.
// Files are kept locked (AES-256-GCM) in the data folder. In a meeting, voice and pictures go straight between the people,
// locked from end to end; this only introduces them. The rules are those of Haidar IT Solutions' own site (desk.php, meet.php).
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { iceServers } from "./calls.js";
import { config } from "./config.js";
import { db, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { notifyUser, pushTo } from "./inbox.js";
import { letter, mailOrigin, plain } from "./notify/letter.js";
import { ADDRESS, mailEnabled } from "./notify/mailer.js";
import { sendOrQueue } from "./notify/outbox.js";
import { masterKey } from "./secretBox.js";
import { ensureSuites, goodId, house, limit, line, low, meOf, nextSeq, peopleOf, teamOf } from "./suites.js";

const DAY = 86_400, HERE = 25, SEATS = 16, FILE_MAX = 15_000_000, TEAM_MAX = 500_000_000, DOC_MAX = 1_500_000;
const EVERY = { no: "", day: "every working day", week: "every week", two: "every two weeks", month: "every month" };
const KINDS = ["doc", "task", "meet", "talk", "day"]; // what a person can switch off by email
const stop = (status, message) => { throw new HttpError(status, message); };
const secs = () => Math.floor(Date.now() / 1000);
const text = (s, n) => String(s ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim().slice(0, n);
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const sha = (b) => createHash("sha256").update(b).digest("hex");
const equal = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

let ready = false;
export function ensureOffice() {
  if (ready) return;
  ensureSuites();
  const cols = new Set(db.all("PRAGMA table_info(suite_teams)").map((c) => c.name));
  if (!cols.has("mail")) db.exec("ALTER TABLE suite_teams ADD COLUMN mail INTEGER NOT NULL DEFAULT 1");
  if (!cols.has("brief")) db.exec("ALTER TABLE suite_teams ADD COLUMN brief TEXT NOT NULL DEFAULT ''");
  db.exec(`CREATE TABLE IF NOT EXISTS office_docs (team TEXT NOT NULL, id TEXT NOT NULL, rev INTEGER NOT NULL, body TEXT NOT NULL, owner TEXT NOT NULL, moved INTEGER NOT NULL, seq INTEGER NOT NULL, gone INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(team, id));
    CREATE INDEX IF NOT EXISTS office_docs_seq ON office_docs(team, seq);
    CREATE TABLE IF NOT EXISTS office_files (team TEXT NOT NULL, doc TEXT NOT NULL, v INTEGER NOT NULL, sha TEXT NOT NULL, size INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(team, doc, v));
    CREATE TABLE IF NOT EXISTS office_alerts (id INTEGER PRIMARY KEY AUTOINCREMENT, team TEXT NOT NULL, email TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', url TEXT NOT NULL DEFAULT '', from_ TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0, k TEXT NOT NULL DEFAULT '');
    CREATE INDEX IF NOT EXISTS office_alerts_who ON office_alerts(team, email, id);
    CREATE TABLE IF NOT EXISTS office_prefs (team TEXT NOT NULL, email TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(team, email));
    CREATE TABLE IF NOT EXISTS office_rooms (team TEXT NOT NULL, id TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', by_ TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, moved INTEGER NOT NULL, gone INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(team, id));
    CREATE TABLE IF NOT EXISTS office_inroom (team TEXT NOT NULL, room TEXT NOT NULL, email TEXT NOT NULL, upto INTEGER NOT NULL DEFAULT 0, told INTEGER NOT NULL DEFAULT 0, quiet INTEGER NOT NULL DEFAULT 0, since INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(team, room, email));
    CREATE TABLE IF NOT EXISTS office_notes (id INTEGER PRIMARY KEY AUTOINCREMENT, team TEXT NOT NULL, room TEXT NOT NULL, email TEXT NOT NULL, name TEXT NOT NULL, at INTEGER NOT NULL, ch INTEGER NOT NULL DEFAULT 0, body TEXT NOT NULL, gone INTEGER NOT NULL DEFAULT 0);
    CREATE INDEX IF NOT EXISTS office_notes_room ON office_notes(team, room, id);
    CREATE TABLE IF NOT EXISTS office_clips (id TEXT PRIMARY KEY, team TEXT NOT NULL, room TEXT NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL, size INTEGER NOT NULL, by_ TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS office_meets (id TEXT PRIMARY KEY, team TEXT NOT NULL, title TEXT NOT NULL, about TEXT NOT NULL DEFAULT '', host TEXT NOT NULL, hostname TEXT NOT NULL, folk TEXT NOT NULL DEFAULT '[]', guests TEXT NOT NULL DEFAULT '[]', start INTEGER NOT NULL, len INTEGER NOT NULL, every TEXT NOT NULL DEFAULT 'no', pass TEXT NOT NULL DEFAULT '', lobby INTEGER NOT NULL DEFAULT 1, video INTEGER NOT NULL DEFAULT 1, place TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT '', locked INTEGER NOT NULL DEFAULT 0, began INTEGER NOT NULL DEFAULT 0, ended INTEGER NOT NULL DEFAULT 0, warned INTEGER NOT NULL DEFAULT 0, came TEXT NOT NULL DEFAULT '[]', at INTEGER NOT NULL, n INTEGER NOT NULL DEFAULT 1);
    CREATE INDEX IF NOT EXISTS office_meets_when ON office_meets(team, start);
    CREATE TABLE IF NOT EXISTS office_seats (id INTEGER PRIMARY KEY AUTOINCREMENT, meet TEXT NOT NULL, k TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', name TEXT NOT NULL, host INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL, st TEXT NOT NULL DEFAULT '{}', order_ TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, seen INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS office_seats_meet ON office_seats(meet, seen);
    CREATE TABLE IF NOT EXISTS office_wires (id INTEGER PRIMARY KEY AUTOINCREMENT, meet TEXT NOT NULL, to_ INTEGER NOT NULL, from_ INTEGER NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS office_wires_to ON office_wires(meet, to_, id);`);
  ready = true;
}

/* ---------- locked files ---------- */
const pathOf = (team, name) => { const d = join(config.dataDir, "office", sha(team).slice(0, 24)); mkdirSync(d, { recursive: true }); return join(d, `${name}.bin`); };
function keep(team, name, b) { const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", masterKey(config.dataDir), iv), x = Buffer.concat([c.update(b), c.final()]); writeFileSync(pathOf(team, name), Buffer.concat([iv, c.getAuthTag(), x]), { mode: 0o600 }); }
function open(team, name) {
  const f = pathOf(team, name); if (!existsSync(f)) stop(404, "That file could not be opened.");
  try { const b = readFileSync(f), d = createDecipheriv("aes-256-gcm", masterKey(config.dataDir), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]); } catch { return stop(404, "That file could not be opened."); }
}
const drop = (team, name) => rmSync(pathOf(team, name), { force: true });
const used = (team) => db.get("SELECT (SELECT COALESCE(SUM(size),0) FROM office_files WHERE team=?)+(SELECT COALESCE(SUM(size),0) FROM office_clips WHERE team=?) AS n", team, team).n;
const roomFor = (team, n) => { if (used(team) + n > TEAM_MAX) stop(413, "The shared space is full. Delete old documents first."); };

/* ---------- notices: the list in Office Desk, a push to the phone, and an email ---------- */
const DAYMAIL = (t) => new Date(t * 1000).toLocaleString("en-GB", { timeZone: "Africa/Lagos", weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).replace(/ at |, (?=\d{1,2}:)/, " at ") + " (Nigeria time)";
const prefsOf = (team, email) => { const p = parse(db.get("SELECT body FROM office_prefs WHERE team=? AND email=?", team, email)?.body, {}) || {}; return Object.fromEntries(KINDS.map((k) => [k, p[k] === 0 ? 0 : 1])); };
/** A page of Office Desk ("tasks.html#day") as an address of Simrah ("/office/tasks#day"). */
export const placeOf = (url) => (url.startsWith("../meeting.html") ? `/meeting${url.slice(15)}` : url ? `/office/${url.replace(/\.html/, "")}` : "/office");
const personOf = (team, email) => peopleOf(team).find((p) => low(p.email) === email);
const link = (path) => `${mailOrigin()}${path}`;
function ring(team, to, me, kind, title, body, url = "", { k = "", phone = true } = {}) {
  if (!to || to === me.email) return;
  if (k && db.get("SELECT 1 FROM office_alerts WHERE team=? AND email=? AND k=?", team, to, k)) return;
  const p = personOf(team, to); if (!p) return;
  db.run("INSERT INTO office_alerts (team,email,kind,title,body,url,from_,at,k) VALUES (?,?,?,?,?,?,?,?,?)", team, to, kind, String(title).slice(0, 200), String(body).slice(0, 600), url, me.name || "", secs(), k);
  if (k.startsWith("call:")) pushTo(p.id, { title, body, url: placeOf(url), tag: `office-${k}`, kind: "call", requireInteraction: true }, { ttl: 45, urgency: "high" }).catch(() => {});
  else if (phone) notifyUser(p.id, { kind: "office", title, body, url: placeOf(url), tag: `office-${kind}-${secs()}` }, { email: false }).catch(() => {});
}
/** An email about work, only to people of the same office, only when emails are on for the office and for that kind. */
function post(team, to, kind, { title, lines, facts = null, url = "", label = "Open it", attachments = [] }) {
  const p = to && mailEnabled() && personOf(team, to), t = p && db.get("SELECT mail FROM suite_teams WHERE id=?", team);
  if (!p || !t?.mail || !prefsOf(team, to)[kind]) return;
  try { limit(`office-mail ${team}`, 200, 3600); } catch { return; }
  const href = url ? link(placeOf(url)) : "", body = [`Hello ${String(p.name).split(" ")[0]},`, ...lines].filter(Boolean);
  sendOrQueue({ to: p.email, subject: title, text: [title, plain(body), ...(facts || []).map((f) => `${f[0]}: ${f[1]}`), href].filter(Boolean).join("\n\n"), html: letter({ title, lines: body, facts, link: href, label, tag: "Office Desk" }), attachments }, { userId: p.id, category: "office", priority: 2, expiresIn: 24 * 3_600_000 }).catch(() => {});
}
function tell(team, to, me, kind, title, said, url, more = {}) {
  try { ring(team, to, me, kind, title, said, url); if (to !== me.email) post(team, to, kind, { title, lines: [said], url, ...more }); } catch (e) { console.warn("[office]", e.message); }
}

/* ---------- documents ---------- */
const DO = ["review", "approve", "sign", "stamp"];
const folkOf = (b) => [...new Set([low(b.by_email), ...(b.route || []).map((s) => low(s.email)), ...(b.copy || []).map(low)].filter(Boolean))];
const list = (v) => (Array.isArray(v) ? v : []);
const turnOf = (route) => { for (let i = 0; i < route.length; i++) { if (route[i].state === "back") return -1; if (route[i].state === "") return i; } return null; };
/** A person approves only what the administrator allowed. With no roles set, the route alone decides. */
function mayApprove(team, email, amount) {
  const L = house(team, "roles")?.people || []; if (!L.length) return;
  const p = L.find((x) => low(x.email) === email) || stop(403, "An administrator has not given you an approval limit yet.");
  if (!p.may) stop(403, "Your role does not allow you to approve. Ask an administrator, or return the document.");
  if (p.max >= 0 && amount > p.max) stop(403, `This is above your approval limit of ₦${Number(p.max).toLocaleString("en-NG")}. Return it, and ask for someone with a higher limit on the route.`);
}
/** Checks a changed document against the saved one, and returns what is stored. */
export function checked(team, o, n, me) {
  const at = new Date().toISOString().replace(/\.\d+Z$/, "Z"); n = { ...n };
  for (const [k, m] of [["title", 200], ["kind", 60], ["due", 10], ["ref", 60], ["state", 20]]) n[k] = line(n[k], m);
  n.amount = Math.max(0, Math.min(1e13, Math.round((Number(n.amount) || 0) * 100) / 100)); n.spots = list(n.spots).filter((s) => s && typeof s === "object").slice(0, 20);
  if (!n.title) stop(400, "The document needs a title.");
  for (const k of ["route", "marks", "notes", "versions", "log", "copy", "rounds"]) n[k] = list(n[k]);
  if (n.route.length > 20 || n.marks.length > 300 || n.notes.length > 500 || n.versions.length > 60) stop(400, "This document has too many parts.");
  n.route = n.route.map((s) => { if (!s || !DO.includes(s.do)) stop(400, "That route was not understood."); const who = line(s.who, 120) || stop(400, "A name on the route is needed."); return { who, email: low(s.email), do: s.do, state: ["ok", "back"].includes(s.state) ? s.state : "", at: String(s.at || ""), note: line(s.note, 600) }; });
  let old = [], mine = true;
  if (!o) { Object.assign(n, { by: me.name, by_email: me.email, made: at, sealed: null, rounds: [] }); if (n.route.some((s) => s.state)) stop(400, "A new document cannot already be approved."); }
  else {
    if (o.sealed) stop(409, "This document is sealed. It cannot be changed.");
    mine = low(o.by_email) === me.email; for (const k of ["id", "ref", "by", "by_email", "made"]) n[k] = o[k] ?? ""; old = list(o.route);
    if (!mine && (!same(o.title, n.title) || !same(o.due, n.due) || !same(o.copy, n.copy))) stop(403, "Only the person who prepared this document can change its details.");
  }
  const begun = old.some((s) => s.state), again = o && mine && begun && !n.route.some((s) => s.state);
  if (o && begun && !again && (Number(o.amount || 0) !== n.amount || o.kind !== n.kind)) stop(409, "The amount and the kind cannot change after the route has started.");
  if (o && !mine && (Number(o.amount || 0) !== n.amount || !same(o.spots || [], n.spots))) stop(403, "Only the person who prepared this document can change its details.");
  if (again) {
    if (n.versions.length <= o.versions.length && !old.some((s) => s.state === "back")) stop(400, "Add a corrected copy before you send it round again.");
    n.rounds = [...list(o.rounds), old]; n.marks = [];
  } else if (o) {
    n.rounds = list(o.rounds); const plan = (r) => r.map((s) => [s.who, s.email, s.do]);
    if (begun && !same(plan(old), plan(n.route))) stop(400, "The route has started, so it cannot be changed. Return the document first.");
    if (!mine && !same(plan(old), plan(n.route))) stop(403, "Only the person who prepared this document can change its route.");
    const turn = turnOf(old);
    n.route = n.route.map((s, i) => {
      const was = old[i]?.state ?? ""; if (was === s.state) return old[i] ? { ...s, at: old[i].at, note: old[i].note } : s;
      if (was) stop(409, "A decision that was made cannot be changed."); if (i !== turn) stop(409, "It is not this person’s turn yet."); if (s.email !== me.email) stop(403, `Only ${s.who} can do this.`);
      if (mine && s.do === "approve") stop(403, "You cannot approve a document you prepared."); if (s.do === "approve" && s.state === "ok") mayApprove(team, me.email, n.amount);
      return { ...s, at, who: me.name };
    });
    // marks and notes: add your own, change your own, never another person's
    const bare = (x) => { const { done, reply, ...rest } = x; return rest; };
    for (const k of ["marks", "notes"]) for (const m of list(o[k])) if (low(m.email) !== me.email) { const x = n[k].find((y) => y?.id === m.id) || stop(403, "Another person’s mark cannot be removed."); if (!same(bare(x), bare(m))) stop(403, "Another person’s mark cannot be changed."); }
  }
  const had = new Set([...list(o?.marks), ...list(o?.notes)].map((m) => m.id));
  for (const k of ["marks", "notes"]) n[k] = n[k].map((m) => { if (!m || !/^[a-z0-9]{4,30}$/.test(String(m.id || ""))) stop(400, "That mark was not understood."); return had.has(m.id) ? m : { ...m, email: me.email, by: me.name, at }; });
  const st = n.route.map((s) => s.state); // a returned or finished document says so by itself
  n.state = st.includes("back") ? "back" : !st.length ? "draft" : !st.includes("") ? "done" : n.state === "draft" && !st.some(Boolean) ? "draft" : "moving";
  if (n.sealed) { if (n.state !== "done") stop(400, "A document is sealed after everyone has finished."); if (!/^[0-9a-f]{64}$/.test(n.sealed.sha || "")) stop(400, "The seal was not understood."); n.sealed = { sha: n.sealed.sha, v: Number(n.sealed.v) || 0, at, by: me.name }; } else n.sealed = null;
  const said = typeof n.said === "string" ? line(n.said, 300) : "", log = list(o?.log); delete n.said; delete n.rev; delete n.seq;
  n.log = [...log, ...(said ? [{ at, by: me.name, what: said }] : [])].slice(-500);
  if (JSON.stringify(n).length > DOC_MAX) stop(413, "This document has too many marks to save.");
  return n;
}
const docOf = (t, id, me, boss) => { const d = db.get("SELECT * FROM office_docs WHERE team=? AND id=? AND gone=0", t.id, goodId(id)) || stop(404, "No such document."), b = parse(d.body, {}); if (!boss && !folkOf(b).includes(me.email)) stop(404, "No such document."); return { d, b }; };
export const DOC_GET = new Set(["list", "file", "verify"]), DOC_POST = new Set(["save", "remove"]);
/** Answers for documents; { file } means bytes. */
export function docsGet(user, q) {
  ensureOffice(); const t = teamOf(user), me = meOf(user), boss = t.owner === user.id, what = q.get("do");
  if (!t.on_) stop(409, "Sharing is not switched on for this office.");
  if (what === "list") {
    const after = Number(q.get("after")) || 0; let last = after; const docs = [];
    for (const d of db.all("SELECT * FROM office_docs WHERE team=? AND seq>? ORDER BY seq LIMIT 400", t.id, after)) { last = d.seq; if (d.gone) { docs.push({ id: d.id, gone: 1 }); continue; } const b = parse(d.body, {}); if (boss || folkOf(b).includes(me.email)) docs.push({ rev: d.rev, ...b }); }
    return { docs, after: last };
  }
  if (what === "file") { const id = q.get("id") || "", v = Number(q.get("v")) || 0; docOf(t, id, me, boss); if (!db.get("SELECT 1 FROM office_files WHERE team=? AND doc=? AND v=?", t.id, id, v)) stop(404, "No such file."); return { file: open(t.id, `${id}-${v}`), type: "application/octet-stream", name: "document.pdf", save: true }; }
  const h = q.get("sha") || ""; if (!/^[0-9a-f]{64}$/.test(h)) stop(400, "That code was not understood."); limit(`office-verify ${user.id}`, 200, 3600);
  for (const d of db.all("SELECT d.body FROM office_files f JOIN office_docs d ON d.team=f.team AND d.id=f.doc WHERE f.team=? AND f.sha=? AND d.gone=0", t.id, h)) { const b = parse(d.body, {}); if (b.sealed?.sha === h) return { found: { ref: b.ref, title: b.title, sealed: b.sealed, route: b.route, by: b.by } }; }
  return { found: null };
}
export function docUpload(user, q, b) {
  ensureOffice(); const t = teamOf(user), me = meOf(user), boss = t.owner === user.id, id = goodId(q.get("id")), v = Number(q.get("v")) || 0;
  if (!t.on_) stop(409, "Sharing is not switched on."); if (v < 1 || v > 60) stop(400, "That request was not understood."); limit(`office-up ${user.id}`, 300, 3600);
  if (b.length > FILE_MAX) stop(413, "The file is over 15 MB. Make it smaller first."); if (b.subarray(0, 5).toString("latin1") !== "%PDF-") stop(400, "Only PDF documents can be kept.");
  if (db.get("SELECT 1 FROM office_docs WHERE team=? AND id=?", t.id, id)) docOf(t, id, me, boss);
  if (db.get("SELECT 1 FROM office_files WHERE team=? AND doc=? AND v=?", t.id, id, v)) stop(409, "That version is already kept.");
  roomFor(t.id, b.length); const h = sha(b); keep(t.id, `${id}-${v}`, b); db.run("INSERT INTO office_files VALUES (?,?,?,?,?,?)", t.id, id, v, h, b.length, secs()); return { sha: h };
}
export function docsPost(user, q, x) {
  ensureOffice(); const t = teamOf(user), me = meOf(user), boss = t.owner === user.id;
  if (!t.on_) stop(409, "Sharing is not switched on.");
  if (q.get("do") === "remove") {
    const id = goodId(x.id), { b } = docOf(t, id, me, boss); if (!boss && low(b.by_email) !== me.email) stop(403, "Only the person who prepared it, or an administrator, can delete it."); if (b.sealed && !boss) stop(403, "A sealed document can only be deleted by an administrator.");
    db.run("UPDATE office_docs SET gone=1, body='{}', seq=? WHERE team=? AND id=?", nextSeq(t.id), t.id, id); for (const f of db.all("SELECT v FROM office_files WHERE team=? AND doc=?", t.id, id)) drop(t.id, `${id}-${f.v}`); db.run("DELETE FROM office_files WHERE team=? AND doc=?", t.id, id); return { ok: true };
  }
  limit(`office-save ${user.id}`, 900, 3600); const n = x.doc && typeof x.doc === "object" ? x.doc : stop(400, "That request was not understood."), id = goodId(n.id);
  const r = db.tx(() => {
    const h = db.get("SELECT * FROM office_docs WHERE team=? AND id=?", t.id, id); if (h?.gone) stop(410, "This document was deleted.");
    const o = h ? docOf(t, id, me, boss).b : null; if (h && Number(x.rev || 0) !== h.rev) stop(409, "Someone else changed this document a moment ago. Open it again to see the change.");
    const b = checked(t.id, o, n, me);
    b.versions = b.versions.map((v) => { const f = db.get("SELECT sha, size FROM office_files WHERE team=? AND doc=? AND v=?", t.id, id, Number(v?.v) || 0) || stop(409, "The file has not reached the server yet. Try again."); return { ...v, sha: f.sha, size: f.size }; });
    if (b.sealed && !b.versions.some((v) => Number(v.v) === b.sealed.v && v.sha === b.sealed.sha)) stop(400, "The seal does not match the file.");
    const rev = (h?.rev || 0) + 1; db.run("INSERT INTO office_docs (team,id,rev,body,owner,moved,seq) VALUES (?,?,?,?,?,?,?) ON CONFLICT(team,id) DO UPDATE SET rev=excluded.rev, body=excluded.body, moved=excluded.moved, seq=excluded.seq", t.id, id, rev, JSON.stringify(b), low(b.by_email), secs(), nextSeq(t.id)); return { rev, ...b };
  });
  if (x.turned) {
    const next = r.route.find((s) => !s.state), url = `documents.html?id=${id}#library`, facts = [["Document", r.title], ["Number", r.ref], ...(r.due ? [["Needed by", dayName(r.due)]] : [])], more = { facts, label: "Open the document" };
    if (r.state === "moving" && next) tell(t.id, next.email, me, "doc", `Please ${next.do}: ${r.title}`, `${me.name} sent you a document to ${next.do}.`, url, more);
    if (r.state === "back") tell(t.id, low(r.by_email), me, "doc", `Returned for changes: ${r.title}`, `${me.name} returned your document.`, url, more);
    if (r.state === "done") tell(t.id, low(r.by_email), me, "doc", `Everyone has finished: ${r.title}`, "Your document went through its whole route.", url, more);
  }
  return { doc: r };
}
const dayName = (d) => (/^\d{4}-\d\d-\d\d$/.test(String(d || "")) ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "");

/* ---------- news about shared tasks, notices, comments and reviews (the work itself is saved by suites.js) ---------- */
export const itemBefore = (user, id) => { ensureOffice(); const h = db.get("SELECT whom, body FROM suite_items WHERE team=? AND id=?", teamOf(user).id, String(id || "")); return { whom: h?.whom || "", state: parse(h?.body, {})?.state || "" }; };
export function itemNews(user, was, r, { asked = false, said = "" } = {}) {
  const t = teamOf(user), me = meOf(user), T = line(r.what || r.title, 120), to = low(r.email), by = low(r.by_email), task = (...a) => tell(t.id, a[0], me, "task", a[1], a[2], a[3], { facts: [["Task", line(r.what, 300)], ["Importance", line(r.pri, 20) || "Normal"], ...(dayName(r.due) ? [["Due", dayName(r.due)]] : [])], label: a[3].includes("day") ? "Open my day" : "Open the task board" });
  if (said) { for (const m of new Set([by, to])) ring(t.id, m, me, r.kind === "task" ? "task" : "doc", `${me.name} wrote about: ${T}`, said, r.kind === "task" ? "tasks.html#board" : "tasks.html#notices"); return; }
  if (r.kind === "check" && asked) { const back = r.signed || r.state === "points"; tell(t.id, low(back ? r.prep_email : r.email), me, "doc", `${r.signed ? "Signed off: " : back ? "Review points: " : "Please review: "}${T}`, me.name + (r.signed ? " signed off this work." : back ? " has questions about this work." : " asks you to review this work."), "oversight.html#board", { label: "Open the review" }); }
  if (r.kind === "task" && !r.gone) {
    if (r.state !== "done" && was.whom !== to) task(to, `New task: ${T}`, `${me.name} gave you a task.`, "tasks.html#day");
    else if (was.whom === to && was.state !== (r.state || "")) {
      if (r.state === "review") task(by, `Please check: ${T}`, `${me.name} finished this task and asks you to check it.`, "tasks.html#board");
      else if (r.state === "done") task(by === me.email ? to : by, `Finished: ${T}`, `${me.name} closed this task.`, "tasks.html#board");
      else if (was.state === "review") task(to, `Sent back: ${T}`, `${me.name} sent this task back to you.`, "tasks.html#day");
    }
  }
  if (r.kind === "notice" && r.rev === 1) for (const p of peopleOf(t.id)) ring(t.id, low(p.email), me, "doc", `Notice: ${line(r.title, 150)}`, line(r.text, 300), "tasks.html#notices");
}

/* ---------- meetings: shared parts ---------- */
const codeOf = (v) => { v = String(v ?? "").toLowerCase().replace(/[^a-z0-9-]/g, ""); return /^[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(v) ? v : stop(404, "Check the meeting code. It looks like abc-defg-hij."); };
const meetOf = (id) => db.get("SELECT * FROM office_meets WHERE id=?", id) || stop(404, "There is no meeting with this code.");
const letters = (n) => Array.from({ length: n }, () => "abcdefghjkmnpqrstuvwxyz"[randomInt(23)]).join("");
const meetLink = (m) => `${mailOrigin()}/meeting?m=${m.id}${m.pass ? `&p=${m.pass}` : ""}`;
const inNow = (id) => db.get("SELECT COUNT(*) AS n FROM office_seats WHERE meet=? AND state='in' AND seen>?", id, secs() - HERE).n;
const shown = (m) => ({ id: m.id, title: m.title, about: m.about, host: m.host, hostName: m.hostname, start: m.start, len: m.len, every: m.every, video: m.video, lobby: m.lobby, place: m.place, state: m.state, folk: parse(m.folk, []), live: inNow(m.id), guests: parse(m.guests, []), pass: m.pass, link: meetLink(m), came: parse(m.came, []), began: m.began, ended: m.ended });
export function ics(m, off = false) {
  const e = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1"), d = (t) => new Date(t * 1000).toISOString().replace(/[-:]|\.\d+/g, ""), where = m.place || meetLink(m);
  const rule = { day: "RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", week: "RRULE:FREQ=WEEKLY", two: "RRULE:FREQ=WEEKLY;INTERVAL=2", month: "RRULE:FREQ=MONTHLY" }[m.every];
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Haidar//Office Desk//EN", `METHOD:${off ? "CANCEL" : "PUBLISH"}`, "BEGIN:VEVENT", `UID:${m.id}@office-desk`, `SEQUENCE:${m.n}`, `DTSTAMP:${d(secs())}`, `DTSTART:${d(m.start)}`, `DTEND:${d(m.start + m.len * 60)}`, rule, `SUMMARY:${e(m.title)}`, `LOCATION:${e(where)}`, `DESCRIPTION:${e(`${m.about}\n\nJoin: ${where}`.trim())}`, off ? "STATUS:CANCELLED" : "STATUS:CONFIRMED", "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${e(m.title)}`, "TRIGGER:-PT10M", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].filter(Boolean).join("\r\n") + "\r\n";
}
/** The next time of a meeting that repeats, by the clock in Nigeria (one hour ahead of UTC all year). */
export function nextTime(t, every) {
  const d = new Date((t + 3600) * 1000);
  if (every === "day") do d.setUTCDate(d.getUTCDate() + 1); while ([0, 6].includes(d.getUTCDay()));
  else if (every === "month") d.setUTCMonth(d.getUTCMonth() + 1); else d.setUTCDate(d.getUTCDate() + (every === "two" ? 14 : 7));
  return Math.floor(d / 1000) - 3600;
}
/** Tells everyone who is invited. what: new, moved, off or soon. */
function meetTell(m, what, me, only = null) {
  const [head, did] = { new: ["Meeting: ", " invites you to a meeting."], moved: ["Meeting changed: ", " changed this meeting."], off: ["Meeting cancelled: ", " cancelled this meeting."], soon: ["Starting soon: ", ""] }[what];
  const said = what === "soon" ? `Your meeting starts at ${new Date(m.start * 1000).toLocaleTimeString("en-GB", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", hour12: true })}.` : me.name + did, join = what === "off" ? "" : m.place ? "" : meetLink(m), attachments = what === "soon" ? [] : [{ filename: "meeting.ics", content: Buffer.from(ics(m, what === "off")), contentType: "text/calendar; charset=utf-8" }];
  const facts = [["Meeting", m.title], ["When", DAYMAIL(m.start)], ["Length", `${m.len} minutes`], ...(EVERY[m.every] ? [["Repeats", EVERY[m.every]]] : []), ["Host", m.hostname], ...(what === "off" ? [] : m.place ? [["Where", m.place]] : [["Meeting code", m.id], ...(m.pass ? [["Passcode", m.pass]] : [])])];
  const folk = [...new Set([...(only || parse(m.folk, [])), ...(what === "soon" ? [m.host] : [])])], url = what === "off" || m.place ? "meet.html#today" : `../meeting.html?m=${m.id}`;
  for (const to of folk) { ring(m.team, to, what === "soon" ? { email: "" } : me, "meet", head + m.title, (what === "off" ? "It was planned for " : "") + DAYMAIL(m.start), url); if (what === "soon" || to !== me.email) post(m.team, to, "meet", { title: head + m.title, lines: [said, m.about], facts, url, label: join ? "Join the meeting" : "Open my meetings", attachments }); }
  if (!only && mailEnabled()) for (const g of parse(m.guests, [])) { try { limit(`office-guests ${m.team}`, 200, DAY); } catch { break; } sendOrQueue({ to: g, subject: head + m.title, replyTo: ADDRESS.test(m.host) ? m.host : "", text: [head + m.title, "Hello,", said, m.about, ...facts.map((f) => `${f[0]}: ${f[1]}`), join].filter(Boolean).join("\n\n"), html: letter({ title: head + m.title, lines: ["Hello,", said, m.about].filter(Boolean), facts, link: join, label: "Join the meeting", tag: "Office Desk" }), attachments }, { category: "office", priority: 2, expiresIn: 24 * 3_600_000 }).catch(() => {}); }
}

/* ---------- the clock: once a minute from the server's own timer ---------- */
export function officeTick(t = secs()) {
  ensureOffice();
  for (const m of db.all("SELECT * FROM office_meets WHERE state='' AND warned=0 AND start BETWEEN ? AND ?", t - 120, t + 600)) if (db.run("UPDATE office_meets SET warned=1 WHERE id=? AND warned=0", m.id).changes) meetTell(m, "soon", { email: "", name: "" });
  for (const m of db.all("SELECT * FROM office_meets WHERE state='' AND start+len*60<?", t - 1800)) {
    if (db.get("SELECT 1 FROM office_seats WHERE meet=? AND state='in' AND seen>?", m.id, t - 60)) continue;
    const last = m.began ? db.get("SELECT MAX(seen) AS n FROM office_seats WHERE meet=?", m.id)?.n || t : 0;
    if (m.every === "no") { db.run("UPDATE office_meets SET state='over', ended=? WHERE id=?", last, m.id); continue; }
    if (m.began) { const o = { ...m, id: `${m.id}-${new Date(m.start * 1000).toISOString().slice(2, 10).replace(/-/g, "")}`, state: "over", every: "no", ended: last }; db.run(`INSERT OR IGNORE INTO office_meets (${Object.keys(o).join(",")}) VALUES (${Object.keys(o).map(() => "?").join(",")})`, ...Object.values(o)); }
    let n = m.start; while (n + m.len * 60 < t) n = nextTime(n, m.every);
    db.run("UPDATE office_meets SET start=?, warned=0, began=0, ended=0, came='[]', locked=0 WHERE id=?", n, m.id); db.run("DELETE FROM office_seats WHERE meet=?", m.id);
  }
  // messages nobody has read, ten minutes after they were written, to people who are away
  const away = new Date((t - 600) * 1000).toISOString();
  for (const u of db.all("SELECT i.team, i.email, COUNT(*) c, MAX(n.id) top, MAX(n.name) who FROM office_inroom i JOIN office_notes n ON n.team=i.team AND n.room=i.room AND n.id>i.upto AND n.id>i.told AND n.gone=0 AND n.email<>i.email WHERE i.quiet=0 AND n.at BETWEEN ? AND ? GROUP BY i.team, i.email LIMIT 60", t - 2 * DAY, t - 600)) {
    const p = personOf(u.team, u.email), s = p && db.get("SELECT seen_at FROM suite_people WHERE user_id=?", p.id); if (!s || s.seen_at > away) continue;
    db.run("UPDATE office_inroom SET told=? WHERE team=? AND email=?", u.top, u.team, u.email);
    post(u.team, u.email, "talk", { title: u.c === 1 ? `New message from ${u.who}` : `${u.c} new messages`, lines: [u.c === 1 ? `${u.who} wrote to you in Office Desk.` : `You have ${u.c} messages you have not read in Office Desk.`], url: "talk.html#chats", label: "Read and answer" });
  }
  morning(t);
  db.run("DELETE FROM office_wires WHERE at<?", t - 180); db.run("DELETE FROM office_alerts WHERE at<?", t - 120 * DAY);
}
/** One email a day, after six in the morning, to each person who has something late or due. */
function morning(t) {
  const lagos = new Date((t + 3600) * 1000), today = lagos.toISOString().slice(0, 10); if (lagos.getUTCHours() < 6 || lagos.getUTCHours() > 11 || !mailEnabled()) return;
  for (const team of db.all("SELECT id FROM suite_teams WHERE on_=1 AND mail=1 AND brief<>? LIMIT 50", today)) {
    db.run("UPDATE suite_teams SET brief=? WHERE id=?", today, team.id); const W = new Map(), add = (m, s) => m && W.set(m, [...(W.get(m) || []), s]);
    for (const r of db.all("SELECT body FROM suite_items WHERE team=? AND kind='task' AND gone=0", team.id)) { const b = parse(r.body, {}); if (b.state !== "done" && b.due && b.due <= today) add(low(b.email), `${b.due < today ? "Late" : "Today"}: ${line(b.what, 160)}`); }
    for (const r of db.all("SELECT body FROM office_docs WHERE team=? AND gone=0", team.id)) { const b = parse(r.body, {}), s = b.state === "moving" && b.route.find((x) => !x.state); if (s) add(low(s.email), `Document to ${s.do}: ${b.title}`); }
    for (const [m, L] of W) post(team.id, m, "day", { title: `Your work for today: ${L.length} thing${L.length > 1 ? "s" : ""}`, lines: ["This is waiting for you in Office Desk.", { list: L.slice(0, 25) }], url: "tasks.html#day", label: "Open my day" });
  }
}

/* ---------- the door and the room: a guest needs no account, only the link, or the code and its passcode ---------- */
export const ROOM = new Set(["door", "enter", "beat", "exit"]);
const inTeam = (user, m) => !!user && teamOf(user).id === m.team;
export function door(user, ip, code) {
  ensureOffice(); limit(`office-door ${ip}`, 240, 3600); const m = meetOf(codeOf(code)), mine = inTeam(user, m); if (m.state === "off") stop(410, "This meeting was cancelled.");
  return { meet: { id: m.id, title: m.title, hostName: m.hostname, start: m.start, len: m.len, video: m.video, state: m.state, place: m.place }, needPass: !mine && !!m.pass, me: user ? { name: line(user.name, 80) } : null, form: "simrah" };
}
export function enter(user, ip, x) {
  ensureOffice(); limit(`office-enter ${ip}`, 90, 3600); const m = meetOf(codeOf(x.m)), t = secs(); if (m.state === "off") stop(410, "This meeting was cancelled."); if (m.state === "over") stop(410, "This meeting has ended.");
  const mine = inTeam(user, m), mail = mine ? low(user.email) : "", name = line(x.name, 80) || (user ? line(user.name, 80) : ""), host = !!mail && mail === m.host; if (name.length < 2) stop(400, "Write your name first.");
  if (!mine && m.pass && !equal(m.pass, String(x.pass ?? "").replace(/\D/g, ""))) { limit(`office-pass ${ip} ${m.id}`, 12, 900); stop(403, "That passcode is not right. Look at the invitation again."); }
  if (inNow(m.id) >= SEATS) stop(409, `This room is full. It holds ${SEATS} people.`); if (m.locked && !host) stop(403, "The host has locked this meeting.");
  const known = mine && (host || parse(m.folk, []).includes(mail)) && !(!host && db.get("SELECT 1 FROM office_seats WHERE meet=? AND email=? AND state='out'", m.id, mail)), state = host || known || !m.lobby ? "in" : "wait", key = randomBytes(16).toString("hex");
  if (mail) db.run("UPDATE office_seats SET state='gone' WHERE meet=? AND email=?", m.id, mail);
  const seat = Number(db.run("INSERT INTO office_seats (meet,k,email,name,host,state,at,seen) VALUES (?,?,?,?,?,?,?,?)", m.id, sha(key), mail, name + (mine ? "" : " (guest)"), host ? 1 : 0, state, t, t).lastInsertRowid);
  if (!m.began && state === "in") db.run("UPDATE office_meets SET began=? WHERE id=?", t, m.id); if (mail) db.run("UPDATE office_alerts SET seen=1 WHERE team=? AND email=? AND k=?", m.team, mail, `call:${m.id}`);
  return { seat, key, state, name, ice: iceServers(), most: SEATS, staff: mine };
}
export function beat(x) {
  ensureOffice(); let m = meetOf(codeOf(x.m)); const t = secs(), me = db.get("SELECT * FROM office_seats WHERE id=? AND meet=?", Number(x.seat) || 0, m.id);
  if (!me || !equal(me.k, sha(String(x.key ?? "")))) stop(401, "You have left this meeting. Join again.");
  if (m.state || ["out", "no"].includes(me.state)) return { state: m.state ? "over" : me.state }; if (me.state === "gone") return { state: "else" };
  const s = x.st && typeof x.st === "object" ? x.st : {}, bit = (v) => (v ? 1 : 0), st = { mic: bit(s.mic), cam: bit(s.cam), hand: Math.max(0, Math.floor(Number(s.hand) || 0)), share: bit(s.share), rec: bit(s.rec), sid: line(s.sid, 60) };
  db.run("UPDATE office_seats SET seen=?, st=? WHERE id=?", t, JSON.stringify(st), me.id); const here = () => db.all("SELECT * FROM office_seats WHERE meet=? AND state IN ('in','wait') AND seen>? ORDER BY id", m.id, t - HERE); let L = here();
  if (me.state === "wait") return { state: "wait", host: L.some((y) => y.state === "in") };
  // the host leads; while the host is away, the first person of the office who came in does
  const room = L.filter((y) => y.state === "in"), lead = (room.find((y) => y.host) || room.find((y) => y.email))?.id || 0, boss = lead === me.id || !!me.host, ok = new Set(room.map((y) => y.id));
  for (const w of list(x.wires).slice(0, 80)) { if (!w || !ok.has(Number(w.to))) continue; const b = JSON.stringify(w.body ?? null); if (b.length < 60_000) db.run("INSERT INTO office_wires (meet,to_,from_,body,at) VALUES (?,?,?,?,?)", m.id, Number(w.to), me.id, b, t); }
  for (const v of list(x.say).slice(0, 5)) { const b = text(v, 2000); if (b) db.run("INSERT INTO office_notes (team,room,email,name,at,body) VALUES (?,?,?,?,?,?)", m.team, `m:${m.id}`, me.email, me.name, t, JSON.stringify({ text: b, seat: me.id })); }
  if (x.act && typeof x.act === "object") {
    if (!boss) stop(403, "Only the host can do this."); const to = Number(x.act.to) || 0, order = (o) => (to ? db.run("UPDATE office_seats SET order_=? WHERE id=? AND meet=?", `${o}:${t}`, to, m.id) : db.run("UPDATE office_seats SET order_=? WHERE meet=? AND state='in' AND id<>?", `${o}:${t}`, m.id, me.id));
    const acts = {
      admit: () => (to ? db.run("UPDATE office_seats SET state='in' WHERE id=? AND meet=? AND state='wait'", to, m.id) : db.run("UPDATE office_seats SET state='in' WHERE meet=? AND state='wait'", m.id)), deny: () => db.run("UPDATE office_seats SET state='no' WHERE id=? AND meet=? AND state='wait'", to, m.id),
      remove: () => db.run("UPDATE office_seats SET state='out' WHERE id=? AND meet=?", to, m.id), mute: () => order("mute"), lower: () => order("lower"), lead: () => db.run("UPDATE office_seats SET host=1 WHERE id=? AND meet=?", to, m.id), lock: () => db.run("UPDATE office_meets SET locked=1-locked WHERE id=?", m.id),
      end: () => { if (m.every === "no") db.run("UPDATE office_meets SET state='over', ended=? WHERE id=?", t, m.id); db.run("UPDATE office_seats SET state='out' WHERE meet=?", m.id); },
    };
    if (!Object.hasOwn(acts, x.act.do)) stop(400, "That request was not understood."); acts[x.act.do](); if (x.act.do === "end") return { state: "over" }; L = here(); m = meetOf(m.id);
  }
  const came = parse(m.came, []); if (!came.some((c) => c.name === me.name) && came.length < 200) db.run("UPDATE office_meets SET came=? WHERE id=?", JSON.stringify([...came, { name: me.name, email: me.email, at: t }]), m.id);
  let after = Number(x.after) || 0; const wires = db.all("SELECT * FROM office_wires WHERE meet=? AND to_=? AND id>? ORDER BY id LIMIT 200", m.id, me.id, after).map((w) => { after = w.id; return { from: w.from_, body: parse(w.body, null) }; });
  const lines = db.all("SELECT * FROM office_notes WHERE team=? AND room=? AND id>? AND at>=? ORDER BY id LIMIT 100", m.team, `m:${m.id}`, Number(x.line) || 0, Math.max(0, m.began - 60)).map((c) => ({ id: c.id, name: c.name, at: c.at, ...parse(c.body, {}) }));
  return { state: "in", lead, boss, locked: m.locked, title: m.title, began: m.began, order: db.get("SELECT order_ FROM office_seats WHERE id=?", me.id).order_, seats: L.filter((y) => y.state === "in").map((y) => ({ id: y.id, name: y.name, st: parse(y.st, {}) })), wait: boss ? L.filter((y) => y.state === "wait").map((y) => ({ id: y.id, name: y.name })) : [], wires, after, lines };
}
export function exit(x) { ensureOffice(); const s = db.get("SELECT * FROM office_seats WHERE id=?", Number(x.seat) || 0); if (s && equal(s.k, sha(String(x.key ?? "")))) db.run("UPDATE office_seats SET state='gone', seen=0 WHERE id=? AND state IN ('in','wait')", s.id); return { ok: true }; }

/* ---------- messages, notices and the calendar: for the people of one office ---------- */
function office(user) {
  ensureOffice(); const t = teamOf(user), me = meOf(user), at = secs(); if (!t.on_) return { t, me, boss: t.owner === user.id, on: false };
  db.run("UPDATE suite_people SET seen_at=? WHERE user_id=?", now(), user.id);
  db.run("INSERT OR IGNORE INTO office_rooms (team,id,kind,name,at,moved) VALUES (?,'all','all','Everyone',?,?)", t.id, at, at);
  if (!db.get("SELECT 1 FROM office_inroom WHERE team=? AND room='all' AND email=?", t.id, me.email)) db.run("INSERT OR IGNORE INTO office_inroom (team,room,email,upto,since) VALUES (?,'all',?,(SELECT COALESCE(MAX(id),0) FROM office_notes WHERE team=? AND room='all'),?)", t.id, me.email, t.id, at);
  const seat = (r) => db.get("SELECT i.*, r.kind, r.name, r.by_ FROM office_inroom i JOIN office_rooms r ON r.team=i.team AND r.id=i.room WHERE i.team=? AND i.room=? AND i.email=? AND r.gone=0", t.id, String(r || ""), me.email) || stop(403, "You are not in this conversation.");
  const person = (m) => { const p = personOf(t.id, low(m)) || stop(404, "That person is not in your office. Give them your office code first."); return { name: p.name, email: low(p.email) }; };
  const out = (n) => ({ id: n.id, ch: n.ch, email: n.email, name: n.name, at: n.at, mine: n.email === me.email, ...(n.gone ? { gone: 1 } : parse(n.body, {})) });
  return { t, me, boss: t.owner === user.id, on: true, seat, person, out, mail: !!t.mail && mailEnabled() };
}
const folkList = (t) => peopleOf(t.id).map((p) => ({ email: low(p.email), name: p.name, role: p.role })), seenOf = (t) => new Map(db.all("SELECT u.email, p.seen_at FROM suite_people p JOIN users u ON u.id=p.user_id WHERE p.team=?", t.id).map((p) => [low(p.email), Math.floor(Date.parse(p.seen_at) / 1000) || 0]));
export function meetGet(user, q) {
  const o = office(user), { t, me, boss } = o, what = q.get("do") || "", at = secs();
  if (!o.on) { if (what === "pulse") return { on: false, boss, alerts: 0, msgs: 0 }; stop(409, "Sharing is not switched on for this office."); }
  if (what === "pulse") {
    const c = db.get("SELECT * FROM office_alerts WHERE team=? AND email=? AND k LIKE 'call:%' AND seen=0 AND at>? ORDER BY id DESC LIMIT 1", t.id, me.email, at - 45);
    return { on: true, boss, alerts: db.get("SELECT COUNT(*) n FROM office_alerts WHERE team=? AND email=? AND seen=0", t.id, me.email).n, msgs: db.get("SELECT COUNT(*) n FROM office_inroom i JOIN office_notes n ON n.team=i.team AND n.room=i.room AND n.id>i.upto AND n.gone=0 AND n.email<>i.email WHERE i.team=? AND i.email=? AND i.quiet=0", t.id, me.email).n, top: db.get("SELECT COALESCE(MAX(id),0) n FROM office_alerts WHERE team=? AND email=?", t.id, me.email).n, call: c ? { id: c.id, m: c.k.slice(5), from: c.from_, title: c.body } : null };
  }
  if (what === "rooms") {
    const seen = seenOf(t), rooms = db.all("SELECT r.*, i.upto, i.quiet FROM office_inroom i JOIN office_rooms r ON r.team=i.team AND r.id=i.room WHERE i.team=? AND i.email=? AND r.gone=0 ORDER BY r.moved DESC LIMIT 200", t.id, me.email).map((r) => { const last = db.get("SELECT * FROM office_notes WHERE team=? AND room=? ORDER BY id DESC LIMIT 1", t.id, r.id); return { id: r.id, kind: r.kind, name: r.name, by: r.by_, folk: r.kind === "all" ? [] : db.all("SELECT email FROM office_inroom WHERE team=? AND room=?", t.id, r.id).map((x) => x.email), quiet: r.quiet, moved: r.moved, upto: r.upto, new: db.get("SELECT COUNT(*) n FROM office_notes WHERE team=? AND room=? AND id>? AND gone=0 AND email<>?", t.id, r.id, r.upto, me.email).n, last: last ? o.out(last) : null }; });
    return { rooms, me: { name: me.name, email: me.email }, boss, mail: o.mail, folk: folkList(t).map((p) => ({ ...p, seen: seen.get(p.email) || 0, on: (seen.get(p.email) || 0) > at - 90 ? 1 : 0 })) };
  }
  if (what === "notes") {
    const r = q.get("room") || "", b = Number(q.get("before")) || 0, c = Number(q.get("ch")) || 0, find = (q.get("q") || "").trim().slice(0, 100); o.seat(r);
    const L = find ? db.all("SELECT * FROM office_notes WHERE team=? AND room=? AND gone=0 AND body LIKE ? ESCAPE '!' ORDER BY id DESC LIMIT 60", t.id, r, `%${JSON.stringify(find).slice(1, -1).replace(/[!%_]/g, "!$&")}%`).reverse() : c ? db.all("SELECT * FROM office_notes WHERE team=? AND room=? AND ch>? ORDER BY ch LIMIT 200", t.id, r, c) : db.all("SELECT * FROM office_notes WHERE team=? AND room=? AND id<? ORDER BY id DESC LIMIT 50", t.id, r, b || Number.MAX_SAFE_INTEGER).reverse();
    return { notes: L.map(o.out), ch: db.get("SELECT COALESCE(MAX(ch),0) n FROM office_notes WHERE team=? AND room=?", t.id, r).n, read: Object.fromEntries(db.all("SELECT email, upto FROM office_inroom WHERE team=? AND room=? AND email<>?", t.id, r, me.email).map((x) => [x.email, x.upto])) };
  }
  if (what === "clip") { const c = db.get("SELECT * FROM office_clips WHERE id=? AND team=?", q.get("id") || "", t.id) || stop(404, "No such file."); o.seat(c.room); const safe = /^(image\/(png|jpeg|webp|gif)|audio\/[a-z0-9.+-]+|video\/(mp4|webm)|application\/pdf)$/.test(c.type); return { file: open(t.id, `c${c.id}`), type: safe ? c.type : "application/octet-stream", name: c.name, save: !safe || !!q.get("save") }; }
  if (what === "alerts") return { alerts: db.all("SELECT * FROM office_alerts WHERE team=? AND email=? AND id<? ORDER BY id DESC LIMIT 60", t.id, me.email, Number(q.get("before")) || Number.MAX_SAFE_INTEGER).map((a) => ({ id: a.id, kind: a.kind, title: a.title, body: a.body, url: a.url, from: a.from_, at: a.at, seen: a.seen })), prefs: prefsOf(t.id, me.email), mail: o.mail, boss };
  if (what === "meets") return { meets: db.all("SELECT * FROM office_meets WHERE team=? AND start>? ORDER BY start LIMIT 1000", t.id, at - 90 * DAY).filter((m) => m.host === me.email || parse(m.folk, []).includes(me.email)).slice(-300).map(shown), me: { name: me.name, email: me.email }, boss, mail: o.mail, folk: folkList(t) };
  if (what === "ics") { const m = meetOf(codeOf(q.get("m"))); if (m.team !== t.id) stop(404, "There is no meeting with this code."); return { file: Buffer.from(ics(m)), type: "text/calendar; charset=utf-8", name: "meeting.ics", save: true }; }
  return stop(404, "That request was not understood.");
}
const PROGRAM = /\.(exe|msi|bat|cmd|com|scr|vbs|js|jse|wsf|ps1|jar|apk|dll|lnk|hta|php\d?|phtml|sh)$/i;
export function clipPut(user, q, b) {
  const o = office(user); if (!o.on) stop(409, "Sharing is not switched on for this office."); const r = q.get("room") || "", { t, me } = o; o.seat(r); limit(`office-clip ${user.id}`, 200, 3600);
  if (b.length > FILE_MAX) stop(413, "The file is over 15 MB. Make it smaller first with Compress files."); if (!b.length) stop(400, "The file is empty."); const name = line(q.get("name"), 160) || stop(400, "A file name is needed."); if (PROGRAM.test(name)) stop(400, "Programs cannot be sent here."); roomFor(t.id, b.length);
  const id = randomBytes(8).toString("hex"), k = String(q.get("type") || "").toLowerCase().split(";")[0], type = /^[a-z]+\/[a-z0-9.+-]{1,80}$/.test(k) ? k : "application/octet-stream"; keep(t.id, `c${id}`, b); db.run("INSERT INTO office_clips VALUES (?,?,?,?,?,?,?,?)", id, t.id, r, name, type, b.length, me.email, secs()); return { clip: { id, name, type, size: b.length } };
}
export function meetPost(user, q, x) {
  const o = office(user), { t, me, boss } = o, what = q.get("do") || "", at = secs(), T = t.id; if (!o.on) stop(409, "Sharing is not switched on for this office.");
  const one = (id) => ({ note: o.out(db.get("SELECT * FROM office_notes WHERE id=?", id)) });
  if (what === "note") {
    const r = String(x.room || ""); o.seat(r); limit(`office-note ${user.id}`, 1200, 3600); const B = { text: text(x.text, 6000) };
    if (x.clip) B.clip = db.get("SELECT id, name, type, size FROM office_clips WHERE id=? AND team=? AND room=? AND by_=?", String(x.clip), T, r, me.email) || stop(409, "The file has not reached the server yet. Try again."); if (!B.text && !B.clip) stop(400, "Write a message first.");
    const re = x.re && db.get("SELECT * FROM office_notes WHERE id=? AND team=? AND room=? AND gone=0", Number(x.re) || 0, T, r); if (re) B.re = { id: re.id, name: re.name, text: String(parse(re.body, {}).text || "").slice(0, 140) };
    const id = db.tx(() => { const i = Number(db.run("INSERT INTO office_notes (team,room,email,name,at,ch,body) VALUES (?,?,?,?,?,?,?)", T, r, me.email, me.name, at, nextSeq(T), JSON.stringify(B)).lastInsertRowid); db.run("UPDATE office_rooms SET moved=? WHERE team=? AND id=?", at, T, r); db.run("UPDATE office_inroom SET upto=? WHERE team=? AND room=? AND email=?", i, T, r, me.email); return i; });
    // a person named with @ gets a notice at once; the others get a push, and an email if they stay away
    const all = /@everyone\b/i.test(B.text), kind = db.get("SELECT kind, name FROM office_rooms WHERE team=? AND id=?", T, r);
    for (const i of db.all("SELECT email, quiet FROM office_inroom WHERE team=? AND room=? AND email<>?", T, r, me.email)) { const p = personOf(T, i.email); if (!p) continue; const url = `talk.html?r=${r}#chats`;
      if (all || B.text.toLowerCase().includes(`@${String(p.name).toLowerCase()}`)) ring(T, i.email, me, "talk", `${me.name} mentioned you`, B.text.slice(0, 200), url);
      else if (!i.quiet) pushTo(p.id, { title: kind.kind === "one" ? me.name : `${me.name} in ${kind.name}`, body: B.text.slice(0, 160) || (B.clip ? `Sent ${B.clip.type.startsWith("audio") ? "a voice note" : B.clip.name}` : ""), url: placeOf(url), tag: `office-room-${r}`, kind: "chat" }).catch(() => {}); }
    return one(id);
  }
  if (what === "change") {
    const n = db.get("SELECT * FROM office_notes WHERE id=? AND team=? AND gone=0", Number(x.id) || 0, T) || stop(410, "That message was deleted."), B = parse(n.body, {}), own = n.email === me.email; o.seat(n.room);
    if (x.off) { if (!own && !boss) stop(403, "Only the person who wrote this, or an administrator, can delete it."); if (B.clip) { drop(T, `c${B.clip.id}`); db.run("DELETE FROM office_clips WHERE id=?", B.clip.id); } db.run("UPDATE office_notes SET gone=1, body='{}', ch=? WHERE id=?", nextSeq(T), n.id); }
    else if (x.mark !== undefined) { if (!["ok", "thanks", "done", "look", "happy", "sad"].includes(x.mark)) stop(400, "That request was not understood."); const M = B.marks || {}, was = M[me.email]?.[0]; delete M[me.email]; if (was !== x.mark) M[me.email] = [x.mark, me.name]; if (Object.keys(M).length) B.marks = M; else delete B.marks; db.run("UPDATE office_notes SET body=?, ch=? WHERE id=?", JSON.stringify(B), nextSeq(T), n.id); }
    else { if (!own) stop(403, "Only the person who wrote this can change it."); if (at - n.at > 7200) stop(409, "A message can be changed for two hours after it is sent."); B.text = text(x.text, 6000) || stop(400, "Write a message first."); B.edited = 1; db.run("UPDATE office_notes SET body=?, ch=? WHERE id=?", JSON.stringify(B), nextSeq(T), n.id); }
    return one(n.id);
  }
  if (what === "read") { const r = String(x.room || ""); o.seat(r); db.run("UPDATE office_inroom SET upto=MAX(upto,?) WHERE team=? AND room=? AND email=?", Number(x.upto) || 0, T, r, me.email); return { ok: true }; }
  if (what === "room") {
    limit(`office-room ${user.id}`, 60, 3600); const put = (r, m) => db.run("INSERT OR IGNORE INTO office_inroom (team,room,email,since) VALUES (?,?,?,?)", T, r, m, at);
    if (x.with) { const p = o.person(x.with); if (p.email === me.email) stop(400, "Choose another person."); const L = [me.email, p.email].sort(), id = `p${sha(L.join("|")).slice(0, 20)}`; db.run("INSERT OR IGNORE INTO office_rooms (team,id,kind,by_,at,moved) VALUES (?,?,'one',?,?,?)", T, id, me.email, at, at); for (const m of L) put(id, m); return { id }; }
    const F = [...new Set(list(x.folk).slice(0, 200).map((m) => o.person(m).email))], name = line(x.name, 80); if (name.length < 2) stop(400, "A name for the group is needed."); let id = String(x.id || ""), fresh = F.filter((m) => m !== me.email);
    if (id) { const s = o.seat(id); if (s.kind !== "group") stop(403, "This conversation cannot be changed."); if (s.by_ !== me.email && !boss) stop(403, "Only the person who made the group, or an administrator, can change it."); const was = db.all("SELECT email FROM office_inroom WHERE team=? AND room=?", T, id).map((i) => i.email); db.run("UPDATE office_rooms SET name=? WHERE team=? AND id=?", name, T, id); for (const m of was) if (!F.includes(m) && m !== s.by_ && m !== me.email) db.run("DELETE FROM office_inroom WHERE team=? AND room=? AND email=?", T, id, m); fresh = F.filter((m) => !was.includes(m)); }
    else { id = `g${randomBytes(8).toString("hex")}`; db.run("INSERT INTO office_rooms (team,id,kind,name,by_,at,moved) VALUES (?,?,'group',?,?,?,?)", T, id, name, me.email, at, at); put(id, me.email); }
    for (const m of fresh) { put(id, m); ring(T, m, me, "talk", `${me.name} added you to ${name}`, "Open the group to read and write.", `talk.html?r=${id}#chats`); } return { id };
  }
  if (what === "seat") { const r = String(x.room || ""), s = o.seat(r); if (x.quiet !== undefined) db.run("UPDATE office_inroom SET quiet=? WHERE team=? AND room=? AND email=?", x.quiet ? 1 : 0, T, r, me.email); if (x.leave) { if (s.kind !== "group") stop(403, "You can leave a group, not this conversation."); db.run("DELETE FROM office_inroom WHERE team=? AND room=? AND email=?", T, r, me.email); if (!db.get("SELECT 1 FROM office_inroom WHERE team=? AND room=?", T, r)) db.run("UPDATE office_rooms SET gone=1 WHERE team=? AND id=?", T, r); } return { ok: true }; }
  if (what === "seen") { if (x.all) db.run("UPDATE office_alerts SET seen=1 WHERE team=? AND email=? AND id<=?", T, me.email, Number(x.all) || 0); for (const i of list(x.ids).slice(0, 100)) db.run("UPDATE office_alerts SET seen=1 WHERE team=? AND email=? AND id=?", T, me.email, Number(i) || 0); return { ok: true }; }
  if (what === "prefs") { const p = Object.fromEntries(KINDS.map((k) => [k, x[k] ? 1 : 0])); db.run("INSERT INTO office_prefs VALUES (?,?,?) ON CONFLICT(team,email) DO UPDATE SET body=excluded.body", T, me.email, JSON.stringify(p)); return { prefs: p }; }
  if (what === "meet" || what === "call") {
    limit(`office-meet ${user.id}`, 80, 3600); const call = what === "call", F = [...new Set(list(x.folk).slice(0, 200).map((m) => o.person(m).email))].filter((m) => m !== me.email), G = [...new Set(list(x.guests).filter(Boolean).slice(0, 40).map((g) => (ADDRESS.test(String(g).trim()) ? low(g) : stop(400, `${line(g, 60)} is not a full email address.`))))];
    const title = line(x.title, 160) || (call ? `Call with ${me.name}` : stop(400, "A name for the meeting is needed.")), old = x.id ? meetOf(codeOf(x.id)) : null; if (old && (old.team !== T || (old.host !== me.email && !boss))) stop(403, "Only the host, or an administrator, can change this meeting.");
    const start = call ? at : Math.floor(Number(x.start) || 0); if (!call && (start < at - 300 || start > at + 730 * DAY) && old?.start !== start) stop(400, "Choose a date and time that has not passed.");
    const place = line(x.place, 300), V = { title, about: text(x.about, 2000), folk: JSON.stringify(F), guests: JSON.stringify(G), start, len: call ? 60 : Math.max(5, Math.min(720, Math.round(Number(x.len) || 30))), every: !call && Object.hasOwn(EVERY, x.every) ? x.every : "no", lobby: call || !x.lobby ? 0 : 1, video: x.video ? 1 : 0, place }; let m;
    if (old) { Object.assign(V, { warned: start !== old.start ? 0 : old.warned, n: old.n + 1, state: old.state === "over" && start > at ? "" : old.state }); db.run(`UPDATE office_meets SET ${Object.keys(V).map((k) => `${k}=?`).join(",")} WHERE id=?`, ...Object.values(V), old.id); m = meetOf(old.id); const was = parse(old.folk, []), fresh = F.filter((e) => !was.includes(e)); if (["start", "len", "place", "every"].some((k) => old[k] !== m[k])) meetTell(m, "moved", me); else if (fresh.length) meetTell(m, "new", me, fresh); return { meet: shown(m) }; }
    let id; do id = `${letters(3)}-${letters(4)}-${letters(3)}`; while (db.get("SELECT 1 FROM office_meets WHERE id=?", id));
    Object.assign(V, { id, team: T, host: me.email, hostname: me.name, pass: place ? "" : String(randomInt(100000, 1000000)), at, warned: call || start < at + 600 ? 1 : 0 }); db.run(`INSERT INTO office_meets (${Object.keys(V).join(",")}) VALUES (${Object.keys(V).map(() => "?").join(",")})`, ...Object.values(V)); m = meetOf(id);
    if (call) { const seen = seenOf(t); for (const to of F) { ring(T, to, me, "meet", `${me.name} is calling you`, title, `../meeting.html?m=${id}`, { k: `call:${id}` }); if ((seen.get(to) || 0) < at - 90) post(T, to, "meet", { title: `${me.name} is calling you`, lines: [`${me.name} started a call and is waiting for you.`], url: `../meeting.html?m=${id}`, label: "Join the call" }); } } else if (!x.silent) meetTell(m, "new", me);
    return { meet: shown(m) };
  }
  if (what === "meet_off") { const m = meetOf(codeOf(x.id)); if (m.team !== T || (m.host !== me.email && !boss)) stop(403, "Only the host, or an administrator, can cancel this meeting."); db.run("UPDATE office_meets SET state='off', n=n+1 WHERE id=?", m.id); if (m.start + m.len * 60 > at) meetTell({ ...m, n: m.n + 1 }, "off", me); return { ok: true }; }
  if (what === "decline") { const m = meetOf(codeOf(x.m)); db.run("UPDATE office_alerts SET seen=1 WHERE team=? AND email=? AND k=?", T, me.email, `call:${m.id}`); if (m.team === T) ring(T, m.host, me, "meet", `${me.name} cannot answer now`, m.title, "talk.html#chats"); return { ok: true }; }
  return stop(404, "That request was not understood.");
}
export const officeSpace = (team) => { ensureOffice(); return { used: used(team), most: TEAM_MAX }; };
