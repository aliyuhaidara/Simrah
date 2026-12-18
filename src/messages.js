// v2.81 Messages: private chat between people on Simrah, and with the Simrah team (every administrator sees the
// team conversations and any of them can answer, shown as "Simrah team"). Someone is found only by their exact email
// or phone number, never by browsing; anyone can switch off messages from other people, block a person, or report a
// message to the team. New messages arrive in the bell and as a phone notification (at most one every few minutes per
// conversation), and the open conversation refreshes itself every few seconds.

import { randomUUID } from "node:crypto";
import { createReadStream, mkdirSync, openSync, readSync, closeSync, renameSync, rmSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "./config.js";
import { normalizePhone } from "./phoneKey.js";
import { db, now } from "./db.js";
import { HttpError, saveBody, securityHeaders } from "./http.js";
import { getSetting, putSetting } from "./settings.js";
import { vapidKeys } from "./notify/webpush.js";
import { STICKERS, STICKER_IDS, stickerUrl } from "../public/js/stickers.js";

const clip = (s, n) => String(s ?? "").replace(/\r/g, "").trim().slice(0, n);
const TEAM = "team";
let made = false;
export function messageTables() {
  if (made) return; made = true;
  db.exec(`CREATE TABLE IF NOT EXISTS dm_threads (id TEXT PRIMARY KEY, kind TEXT NOT NULL, a TEXT NOT NULL, b TEXT NOT NULL, last_text TEXT, last_at TEXT, created_at TEXT NOT NULL, UNIQUE(a, b));
    CREATE TABLE IF NOT EXISTS dm_messages (id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, sender_id TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0);
    CREATE INDEX IF NOT EXISTS dm_messages_thread ON dm_messages(thread_id, created_at);
    CREATE TABLE IF NOT EXISTS dm_reads (thread_id TEXT NOT NULL, user_id TEXT NOT NULL, read_at TEXT NOT NULL, notified_at TEXT, PRIMARY KEY (thread_id, user_id));
    CREATE TABLE IF NOT EXISTS dm_blocks (user_id TEXT NOT NULL, blocked_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (user_id, blocked_id));
    CREATE TABLE IF NOT EXISTS dm_prefs (user_id TEXT PRIMARY KEY, open INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS dm_reports (id TEXT PRIMARY KEY, message_id TEXT NOT NULL, reporter_id TEXT NOT NULL, reason TEXT, status TEXT NOT NULL DEFAULT 'open', created_at TEXT NOT NULL);`);
  try { db.exec("ALTER TABLE dm_messages ADD COLUMN file TEXT"); } catch { /* already there */ } // v2.82 a shared file or picture
  db.exec("CREATE TABLE IF NOT EXISTS dm_hidden (thread_id TEXT NOT NULL, user_id TEXT NOT NULL, hidden_at TEXT NOT NULL, PRIMARY KEY (thread_id, user_id))"); // v2.83 "Delete conversation"
  mergeAdminThreads();
}

/*
 * v2.83 One conversation per person. Between an administrator and anyone else, the conversation is always that
 * person's conversation with the Simrah team (every administrator sees it), never a second private one. Private ones
 * made by earlier versions are folded into it, oldest messages first.
 */
const roleOf = (id) => db.get("SELECT role FROM users WHERE id=?", id)?.role;
function teamThreadFor(personId) {
  let t = db.get("SELECT * FROM dm_threads WHERE a=? AND b=?", personId, TEAM);
  if (!t) { const id = "dm_" + randomUUID(); db.run("INSERT INTO dm_threads (id, kind, a, b, created_at) VALUES (?,?,?,?,?)", id, "support", personId, TEAM, now()); t = db.get("SELECT * FROM dm_threads WHERE id=?", id); }
  return t;
}
export function mergeAdminThreads() {
  for (const t of db.all("SELECT * FROM dm_threads WHERE kind='direct'")) {
    const aAdmin = roleOf(t.a) === "admin", bAdmin = roleOf(t.b) === "admin";
    if (aAdmin === bAdmin) continue;
    const team = teamThreadFor(aAdmin ? t.b : t.a);
    db.tx(() => {
      db.run("UPDATE dm_messages SET thread_id=? WHERE thread_id=?", team.id, t.id);
      const last = db.get("SELECT body, file, created_at FROM dm_messages WHERE thread_id=? AND deleted=0 ORDER BY created_at DESC LIMIT 1", team.id);
      if (last) db.run("UPDATE dm_threads SET last_text=?, last_at=? WHERE id=?", clip(last.body || (last.file ? "📎 File" : ""), 120), last.created_at, team.id);
      for (const tb of ["dm_reads", "dm_hidden"]) db.run(`DELETE FROM ${tb} WHERE thread_id=?`, t.id);
      db.run("DELETE FROM dm_threads WHERE id=?", t.id);
    });
  }
}

/*
 * v2.82 Files and media in Messages: pictures, voice notes and videos, PDFs, Word, Excel and PowerPoint files, up to
 * 15 MB. The type is read from the file's first bytes (not trusted from the name), so nothing that a browser would run
 * (web pages, SVG, scripts) can be shared. Only the two people (or, for team conversations, the administrators) can
 * open a file; deleting the message deletes the file.
 */
export const FILE_MAX_MB = 15;
const filesDir = () => resolve(config.dataDir, "message-files");
const KINDS = {
  jpg: ["image/jpeg", "image"], png: ["image/png", "image"], gif: ["image/gif", "image"], webp: ["image/webp", "image"],
  pdf: ["application/pdf", "file"], mp3: ["audio/mpeg", "audio"], m4a: ["audio/mp4", "audio"], ogg: ["audio/ogg", "audio"], wav: ["audio/wav", "audio"],
  mp4: ["video/mp4", "video"], webm: ["video/webm", "video"], docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "file"],
  xlsx: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "file"], pptx: ["application/vnd.openxmlformats-officedocument.presentationml.presentation", "file"],
  txt: ["text/plain; charset=utf-8", "file"], csv: ["text/csv; charset=utf-8", "file"],
};
/** The real type of a saved file, from its first bytes; the name only chooses between look-alikes (zip-based Office files, text). */
export function sniff(path, name = "") {
  const fd = openSync(path, "r"); const b = Buffer.alloc(16); const n = readSync(fd, b, 0, 16, 0); closeSync(fd);
  const ext = String(name).toLowerCase().split(".").pop();
  const at = (o, hex) => b.subarray(o, o + hex.length / 2).toString("hex") === hex;
  if (at(0, "ffd8ff")) return "jpg";
  if (at(0, "89504e47")) return "png";
  if (at(0, "47494638")) return "gif";
  if (at(0, "52494646") && b.subarray(8, 12).toString() === "WEBP") return "webp";
  if (at(0, "52494646") && b.subarray(8, 12).toString() === "WAVE") return "wav";
  if (at(0, "25504446")) return "pdf";
  if (at(0, "4f676753")) return "ogg";
  if (at(0, "1a45dfa3")) return "webm";
  if (at(0, "494433") || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return "mp3";
  if (b.subarray(4, 8).toString() === "ftyp") return /^(m4a|aac)$/.test(ext) || /M4A/.test(b.subarray(8, 12).toString()) ? "m4a" : "mp4";
  if (at(0, "504b0304") && ["docx", "xlsx", "pptx"].includes(ext)) return ext;
  if (["txt", "csv"].includes(ext) && n && !b.subarray(0, n).includes(0) && !/^\s*</.test(b.subarray(0, n).toString())) return ext;
  return null;
}
const cleanName = (name, ext) => { const base = clip(name, 80).replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").replace(/\.[^.]*$/, "") || "file"; return `${base}.${ext}`; };
const pubFile = (f) => (f?.kind === "invite" ? { kind: "invite", app: f.app, title: f.title, sub: f.sub, icon: f.icon, path: f.path, code: f.code || null, room: f.room || null, game: f.game || null, score: f.score ?? null } : f?.kind === "call" ? { kind: "call", media: f.media === "video" ? "video" : "audio", secs: Number(f.secs) || 0, outcome: f.outcome || "done" } : f?.kind === "money" ? { kind: "money", amount: f.amount, ref: f.ref } : f?.kind === "sticker" ? { kind: "sticker", id: f.id, name: STICKERS.find((x) => x.id === f.id)?.text || "Sticker", url: stickerUrl(f.id) } : f ? { id: f.id, name: f.name, type: f.type, kind: f.kind, size: f.size, url: `/api/messages/f/${f.id}` } : null);

export function messagesSettings() { return { on: true, people: true, files: true, calls: true, requireNotify: true, stun: "stun:stun.l.google.com:19302 stun:stun1.l.google.com:19302 stun:stun.cloudflare.com:3478", turn: "", turnUser: "", turnPass: "", ...(getSetting("messages", {}) || {}) }; }
export function saveMessagesSettings(b = {}) {
  const s = messagesSettings(); for (const k of ["on", "people", "files", "calls", "requireNotify"]) if (typeof b[k] === "boolean") s[k] = b[k];
  // v2.86 the servers calls connect through: STUN finds the way; TURN relays when a network blocks a direct path
  const urls = (v) => String(v || "").split(/[\s,]+/).filter((u) => /^(stun|turns?):[\w.\-\[\]:]+(\?transport=(udp|tcp))?$/i.test(u)).slice(0, 4).join(" ");
  if (typeof b.stun === "string") s.stun = urls(b.stun);
  if (typeof b.turn === "string") s.turn = urls(b.turn);
  if (typeof b.turnUser === "string") s.turnUser = clip(b.turnUser, 200);
  if (typeof b.turnPass === "string") s.turnPass = clip(b.turnPass, 200);
  putSetting("messages", s); return s;
}

const isAdmin = (u) => u?.role === "admin";
/** v2.86 a call's line in the conversation: "📞 Voice call · 2:05", "📹 Missed video call". */
export function callLabel(f) {
  const what = f.media === "video" ? "video call" : "voice call", ic = f.media === "video" ? "📹" : "📞";
  if (f.outcome === "missed") return `${ic} Missed ${what}`;
  if (f.outcome === "declined") return `${ic} Declined ${what}`;
  if (f.outcome === "failed") return `${ic} ${what[0].toUpperCase() + what.slice(1)} couldn't connect`;
  const s = Math.max(0, Math.round(Number(f.secs) || 0));
  return `${ic} ${what[0].toUpperCase() + what.slice(1)} · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
/** v2.87 A person's profile picture, when they have one (the team uses Simrah's portrait). Served by /api/messages/avatar/:id. */
const avatarOf = (id) => { if (!id || id === TEAM) return null; const r = db.get("SELECT avatar_at FROM users WHERE id=? AND avatar IS NOT NULL", id); return r?.avatar_at ? `/api/messages/avatar/${id}?v=${encodeURIComponent(r.avatar_at)}` : null; };
const nameOf = (id) => (id === TEAM ? "Simrah team" : db.get("SELECT name FROM users WHERE id=?", id)?.name || "Simrah user");
const threadOf = (id) => { messageTables(); return db.get("SELECT * FROM dm_threads WHERE id=?", id); };
/** Who may read and write in a thread: its two people; for a team thread, the person and every administrator. */
function canSee(user, t) { return !!t && (t.a === user.id || t.b === user.id || (t.b === TEAM && isAdmin(user))); }
const otherOf = (user, t) => (t.b === TEAM ? (t.a === user.id ? TEAM : t.a) : t.a === user.id ? t.b : t.a);
const blocked = (from, to) => !!db.get("SELECT 1 FROM dm_blocks WHERE (user_id=? AND blocked_id=?) OR (user_id=? AND blocked_id=?)", to, from, from, to);

function findPerson(to) {
  const t = String(to || "").trim().toLowerCase();
  if (t.includes("@")) return db.get("SELECT id, name, email, role FROM users WHERE lower(email)=? AND COALESCE(suspended,0)=0", t);
  const key = normalizePhone(t, "234");
  if (key) { const hit = db.get("SELECT id, name, email, role FROM users WHERE phone_key=? AND COALESCE(suspended,0)=0", key); if (hit) return hit; }
  const digits = t.replace(/\D/g, "");
  if (digits.length >= 10) { const tail = digits.slice(-10); return db.get("SELECT id, name, email, role FROM users WHERE COALESCE(suspended,0)=0 AND (replace(replace(COALESCE(wa_phone,''),'+',''),' ','') LIKE ? OR json_extract(profile,'$.phone') LIKE ?)", `%${tail}`, `%${tail}`); }
  return null;
}

/** Opens (or finds) a conversation: with the Simrah team, or with one person found by exact email or phone. */
export function startThread(user, { to = "", team = false, userId = "" } = {}) {
  messageTables();
  const s = messagesSettings();
  if (!s.on) throw new HttpError(404, "Messages aren't available right now.");
  if (team && !isAdmin(user)) {
    return pubThread(user, teamThreadFor(user.id));
  }
  // administrators may open a conversation with anyone by id (from Users); everyone else by exact email or phone
  const p = userId && isAdmin(user) ? db.get("SELECT id, name, email, role FROM users WHERE id=?", userId) : findPerson(to);
  if (!p) throw new HttpError(404, "No Simrah account has that email or phone number.");
  if (p.id === user.id) throw new HttpError(400, "That's your own account.");
  // v2.83 an administrator and a person always talk in the person's one conversation with the Simrah team
  if (isAdmin(user) !== (p.role === "admin")) return pubThread(user, teamThreadFor(isAdmin(user) ? p.id : user.id));
  if (!isAdmin(user) && !s.people) throw new HttpError(403, "Messages between people are switched off. You can still message the Simrah team.");
  if (!isAdmin(user) && blocked(user.id, p.id)) throw new HttpError(403, "You can't message this person.");
  if (!isAdmin(user) && db.get("SELECT open FROM dm_prefs WHERE user_id=?", p.id)?.open === 0) throw new HttpError(403, "This person isn't taking messages.");
  const [a, b] = [user.id, p.id].sort();
  let t = db.get("SELECT * FROM dm_threads WHERE a=? AND b=?", a, b);
  if (!t) { const id = "dm_" + randomUUID(); db.run("INSERT INTO dm_threads (id, kind, a, b, created_at) VALUES (?,?,?,?,?)", id, "direct", a, b, now()); t = threadOf(id); }
  return pubThread(user, t);
}

const hiddenAt = (user, t) => db.get("SELECT hidden_at FROM dm_hidden WHERE thread_id=? AND user_id=?", t.id, user.id)?.hidden_at || "";
function unreadFor(user, t) {
  const r0 = db.get("SELECT read_at FROM dm_reads WHERE thread_id=? AND user_id=?", t.id, t.b === TEAM && isAdmin(user) && t.a !== user.id ? TEAM : user.id);
  const hid = hiddenAt(user, t), r = { read_at: (r0?.read_at || "") > hid ? r0?.read_at : hid };
  const mineIds = t.b === TEAM && isAdmin(user) && t.a !== user.id ? null : user.id;
  return db.get(`SELECT COUNT(*) n FROM dm_messages WHERE thread_id=? AND deleted=0 AND created_at>? AND ${mineIds ? "sender_id<>?" : "sender_id=?"}`, t.id, r?.read_at || "", mineIds || t.a).n;
}
function pubThread(user, t) {
  const other = otherOf(user, t);
  return { id: t.id, kind: t.kind, other: { id: other, name: nameOf(other), team: other === TEAM, avatar: avatarOf(other) }, person: t.b === TEAM && isAdmin(user) && t.a !== user.id ? { id: t.a, name: nameOf(t.a), avatar: avatarOf(t.a) } : null, last: t.last_text || "", at: t.last_at || t.created_at, unread: unreadFor(user, t), blocked: other !== TEAM && !!db.get("SELECT 1 FROM dm_blocks WHERE user_id=? AND blocked_id=?", user.id, other) };
}
export function listThreads(user) {
  messageTables();
  const rows = db.all(`SELECT * FROM dm_threads WHERE (a=? OR b=?${isAdmin(user) ? " OR b='team'" : ""}) AND (last_at IS NOT NULL OR a=?) ORDER BY COALESCE(last_at, created_at) DESC LIMIT 200`, user.id, user.id, user.id);
  return rows.filter((t) => { const h = hiddenAt(user, t); return !h || (t.last_at || t.created_at) > h; }).map((t) => pubThread(user, t)); // a deleted conversation comes back with a new message
}
/** v2.89 Simchat "Calls" tab: the voice and video calls in this person's conversations, newest first. */
export function callLog(user) {
  messageTables();
  const rows = db.all(`SELECT m.id, m.thread_id, m.sender_id, m.created_at, m.file FROM dm_messages m JOIN dm_threads t ON t.id=m.thread_id
    WHERE m.deleted=0 AND m.file LIKE '%"kind":"call"%' AND (t.a=? OR t.b=?${isAdmin(user) ? " OR t.b='team'" : ""}) ORDER BY m.created_at DESC LIMIT 120`, user.id, user.id);
  const out = [];
  for (const m of rows) {
    const t = threadOf(m.thread_id); if (!t || !canSee(user, t)) continue;
    const hid = hiddenAt(user, t); if (hid && m.created_at <= hid) continue;
    const f = fileOf(m); if (f?.kind !== "call") continue;
    const p = pubThread(user, t), who = p.person || p.other;
    out.push({ id: m.id, thread: t.id, name: who.name, avatar: who.avatar || null, team: !!p.other.team && !p.person, media: f.media === "video" ? "video" : "audio", outgoing: m.sender_id === user.id, outcome: f.outcome || "done", secs: Number(f.secs) || 0, at: m.created_at });
  }
  return out;
}
export const unreadTotal = (user) => listThreads(user).reduce((n, t) => n + t.unread, 0);

const fileOf = (m) => { try { return m.file && !m.deleted ? JSON.parse(m.file) : null; } catch { return null; } };
const pubMsg = (user, m) => ({ id: m.id, body: m.deleted ? "" : m.body, file: pubFile(fileOf(m)), deleted: !!m.deleted, mine: m.sender_id === user.id, from: m.sender_id === user.id ? "me" : nameOf(m.sender_id), team: m.sender_id !== user.id && db.get("SELECT role FROM users WHERE id=?", m.sender_id)?.role === "admin", at: m.created_at });
export function readThread(user, id, { after = "" } = {}) {
  const t = threadOf(id);
  if (!canSee(user, t)) throw new HttpError(404, "That conversation wasn't found.");
  const from = [after, hiddenAt(user, t)].sort().pop() || ""; // after "Delete conversation", only what came later
  const list = from ? db.all("SELECT * FROM dm_messages WHERE thread_id=? AND created_at>? ORDER BY created_at LIMIT 200", id, from)
    : db.all("SELECT * FROM (SELECT * FROM dm_messages WHERE thread_id=? ORDER BY created_at DESC LIMIT 200) ORDER BY created_at", id);
  const peerRead = peerReadAt(user, t); // read before marking, so opening a conversation doesn't tick your own messages
  markRead(user, t);
  return { thread: pubThread(user, t), messages: list.map((m) => ({ ...pubMsg(user, m), read: m.sender_id === user.id && !!peerRead && peerRead >= m.created_at })), peerRead };
}
/** v2.87 When the other side last opened this conversation (a read receipt: ✓✓ on your messages up to that time). */
function peerReadAt(user, t) {
  const mine = t.b === TEAM && isAdmin(user) && t.a !== user.id ? TEAM : user.id;
  const peer = mine === TEAM ? t.a : t.b === TEAM ? TEAM : t.a === user.id ? t.b : t.a;
  return db.get("SELECT read_at FROM dm_reads WHERE thread_id=? AND user_id=?", t.id, peer)?.read_at || "";
}
function markRead(user, t) {
  const who = t.b === TEAM && isAdmin(user) && t.a !== user.id ? TEAM : user.id;
  db.run("INSERT INTO dm_reads (thread_id, user_id, read_at) VALUES (?,?,?) ON CONFLICT(thread_id, user_id) DO UPDATE SET read_at=excluded.read_at", t.id, who, now());
  const url = `/messages/${t.id}`;
  const had = db.get("SELECT COUNT(*) n FROM notifications WHERE user_id=? AND kind='message' AND url=? AND read_at IS NULL", user.id, url).n;
  db.run("UPDATE notifications SET read_at=? WHERE user_id=? AND kind='message' AND url=? AND read_at IS NULL", now(), user.id, url); // opening it clears its bell entry
  // v2.90.4 ...and the notification on the phone's lock screen / notification shade (this device closes its own from the page;
  // this replaces it on any other device with a silent one that closes itself, so nothing stays "unread" after it was read)
  if (had) import("./inbox.js").then(({ pushTo }) => pushTo(user.id, { title: "Read", body: "", url, tag: messageTag(t.id), silent: true, closeAfter: 1 }, { ttl: 120 })).catch(() => {});
}
/** The notification tag of a conversation (one notification per conversation, replaced by the newest message). */
export const messageTag = (threadId) => `message-${String(threadId).slice(3, 11)}`;

/** v2.84 whether this person's phone is set up to be notified, and the key a device needs to sign up. */
function pushState(user) {
  const subs = db.get("SELECT COUNT(*) n FROM push_subs WHERE user_id=?", user.id).n;
  let on = false; try { on = !!JSON.parse(db.get("SELECT notify FROM users WHERE id=?", user.id)?.notify || "{}").push; } catch { /* none */ }
  let pushKey = ""; if (!(subs && on)) { try { pushKey = vapidKeys().publicKey; } catch { /* push isn't set up on this server */ } }
  return { push: { on: !!(subs && on), key: pushKey } };
}

const recent = new Map(); // a simple flood guard: 20 messages a minute per person
export async function sendMessage(user, id, body, file = null) {
  const t = threadOf(id);
  if (!canSee(user, t)) throw new HttpError(404, "That conversation wasn't found.");
  if (!messagesSettings().on) throw new HttpError(404, "Messages aren't available right now.");
  const text = clip(body, 2000);
  if (!text && !file) throw new HttpError(400, "Type a message.");
  const other = otherOf(user, t);
  if (other !== TEAM && !isAdmin(user) && t.kind === "direct" && blocked(user.id, other)) throw new HttpError(403, "You can't message this person.");
  const mine = (recent.get(user.id) || []).filter((x) => Date.now() - x < 60_000);
  if (mine.length >= 20 && file?.kind !== "money") throw new HttpError(429, "You're sending messages very fast. Wait a moment.");
  mine.push(Date.now()); recent.set(user.id, mine);
  const m = { id: "dmm_" + randomUUID(), thread_id: id, sender_id: user.id, body: text, created_at: now(), deleted: 0, file: file ? JSON.stringify(file) : null };
  db.run("INSERT INTO dm_messages (id, thread_id, sender_id, body, created_at, file) VALUES (?,?,?,?,?,?)", m.id, id, user.id, text, m.created_at, m.file);
  const label = file ? `${file.kind === "money" ? `💸 ₦${Number(file.amount).toLocaleString("en-NG")}` : file.kind === "call" ? callLabel(file) : file.kind === "invite" ? `${{ game: "🎮", challenge: "🏆", quran: "📖", study: "📚", link: "🔗" }[file.app] || "✨"} ${file.title}` : file.kind === "sticker" ? `Simrah sticker: ${STICKERS.find((x) => x.id === file.id)?.text || ""}` : { image: "📷 Photo", audio: "🎤 Audio", video: "🎬 Video" }[file.kind] || `📎 ${file.name}`}${text ? `: ${text}` : ""}` : text;
  db.run("UPDATE dm_threads SET last_text=?, last_at=? WHERE id=?", clip(label, 120), m.created_at, id);
  markRead(user, t);
  // tell the other side: the person, or (for a team thread written by the person) every administrator
  const to = t.b === TEAM ? (user.id === t.a ? db.all("SELECT id FROM users WHERE role='admin' AND COALESCE(suspended,0)=0").map((r) => r.id) : [t.a]) : [other];
  const title = t.b === TEAM && user.id !== t.a ? "💬 The Simrah team replied" : `💬 ${user.name || "Someone"}${t.b === TEAM ? " (to the Simrah team)" : ""}`;
  if (!(file?.kind === "call" && file.outcome === "done")) for (const uid of to) await nudge(uid, t, title, label); // a call both sides took needs no notification

  return pubMsg(user, m);
}
/*
 * v2.84 Telling the other side. Every message reaches the person's phone (when phone notifications are on, with one
 * notification per conversation that the newest message replaces) and the bell (one unread entry per conversation,
 * refreshed with the latest message rather than a new one each time). Earlier versions stayed silent for three minutes
 * after a notification even when it had been read.
 */
async function nudge(uid, t, title, text) {
  try {
    const url = `/messages/${t.id}`, body = clip(text, 160);
    const open = db.get("SELECT id FROM notifications WHERE user_id=? AND kind='message' AND url=? AND read_at IS NULL", uid, url);
    const { notifyUser, pushTo } = await import("./inbox.js");
    if (open) {
      db.run("UPDATE notifications SET title=?, body=?, created_at=? WHERE id=?", String(title).slice(0, 140), body, now(), open.id);
      await pushTo(uid, { title, body, url, tag: messageTag(t.id) });
    } else await notifyUser(uid, { kind: "message", title, body, url, tag: messageTag(t.id) });
  } catch (e) { console.error("[messages] notification failed:", e.message); } // the message is saved; the notification is a courtesy
}

function dropFile(m) { const f = m && fileOf(m); if (f?.id && /^dmf_[0-9a-f-]+$/.test(f.id)) rmSync(resolve(filesDir(), f.id), { force: true }); }

/** v2.82 a file or picture sent into a conversation: the raw file is the request body, ?name= its name, ?text= a caption. */
export async function sendFile(user, id, req, { name = "", text = "" } = {}) {
  const t = threadOf(id);
  if (!canSee(user, t)) throw new HttpError(404, "That conversation wasn't found.");
  if (!messagesSettings().on || messagesSettings().files === false) throw new HttpError(403, "Sharing files is switched off.");
  const other = otherOf(user, t);
  if (other !== TEAM && !isAdmin(user) && t.kind === "direct" && blocked(user.id, other)) throw new HttpError(403, "You can't message this person.");
  mkdirSync(filesDir(), { recursive: true, mode: 0o700 });
  const fid = "dmf_" + randomUUID(), tmp = resolve(filesDir(), `${fid}.upload`), path = resolve(filesDir(), fid);
  let size = 0;
  try { size = await saveBody(req, tmp, FILE_MAX_MB * 1048576); } catch (e) { rmSync(tmp, { force: true }); throw e.status === 413 ? new HttpError(413, `Files can be up to ${FILE_MAX_MB} MB.`) : e; }
  const ext = size ? sniff(tmp, name) : null;
  if (!ext) { rmSync(tmp, { force: true }); throw new HttpError(400, "That kind of file can't be shared. Send a picture, voice note, video, PDF, Word, Excel, PowerPoint or text file."); }
  renameSync(tmp, path);
  const file = { id: fid, name: cleanName(name, ext), type: KINDS[ext][0], kind: KINDS[ext][1], size };
  try { return await sendMessage(user, id, text, file); } catch (e) { rmSync(path, { force: true }); throw e; }
}
/** v2.82 opens a shared file for someone in its conversation. */
export function serveFile(user, fid, ctx) {
  messageTables();
  const m = db.get("SELECT * FROM dm_messages WHERE file LIKE ? AND deleted=0", `%"${String(fid).replace(/[^a-z0-9_-]/gi, "")}"%`);
  const f = m && fileOf(m);
  if (!f || !/^dmf_/.test(String(fid)) || f.id !== fid || !canSee(user, threadOf(m.thread_id))) throw new HttpError(404, "This file is no longer available.");
  const path = resolve(filesDir(), f.id);
  let size = 0; try { size = statSync(path).size; } catch { /* gone */ }
  if (!size) throw new HttpError(404, "This file is no longer available.");
  const inline = ["image", "audio", "video"].includes(f.kind) || f.type === "application/pdf";
  ctx.res.writeHead(200, { ...securityHeaders(ctx.req), "Content-Type": f.type, "Content-Length": size, "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${f.name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "")}"`, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": `default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'${f.type === "application/pdf" ? "" : "; sandbox"}` });
  if (ctx.req.method === "HEAD") return ctx.res.end();
  createReadStream(path).pipe(ctx.res);
}

/** v2.82 administrators see everyone on Simrah and can open a conversation with any of them. */
export function people(admin, { q = "", page = 0 } = {}) {
  messageTables();
  const term = `%${clip(q, 80).toLowerCase()}%`, size = 50, off = Math.max(0, Number(page) || 0) * size;
  const where = "COALESCE(suspended,0)=0 AND id<>? AND (lower(name) LIKE ? OR lower(email) LIKE ? OR COALESCE(wa_phone,'') LIKE ?)";
  const total = db.get(`SELECT COUNT(*) n FROM users WHERE ${where}`, admin.id, term, term, term).n;
  const rows = db.all(`SELECT id, name, email, role, created_at FROM users WHERE ${where} ORDER BY lower(name) LIMIT ${size} OFFSET ${off}`, admin.id, term, term, term);
  const threadWith = (id, role) => { if (role !== "admin") return db.get("SELECT id FROM dm_threads WHERE a=? AND b=?", id, TEAM)?.id || null; const [a, b] = [admin.id, id].sort(); return db.get("SELECT id FROM dm_threads WHERE a=? AND b=?", a, b)?.id || null; };
  return { total, page: Math.floor(off / size), more: off + rows.length < total, people: rows.map((u) => ({ id: u.id, name: u.name || u.email, email: u.email, admin: u.role === "admin", avatar: avatarOf(u.id), since: u.created_at, thread: threadWith(u.id, u.role) })) };
}

/** v2.83 "Delete conversation": gone from this person's list and history; the other side keeps theirs. A new message brings it back. */
export function deleteThread(user, id) {
  const t = threadOf(id);
  if (!canSee(user, t)) throw new HttpError(404, "That conversation wasn't found.");
  db.run("INSERT INTO dm_hidden (thread_id, user_id, hidden_at) VALUES (?,?,?) ON CONFLICT(thread_id, user_id) DO UPDATE SET hidden_at=excluded.hidden_at", id, user.id, now());
  return { ok: true };
}

/** v2.83 money from the sender's Simrah wallet to the other person in the conversation, with a PIN. */
export async function sendMoney(user, id, { amount, note = "", pin } = {}) {
  const t = threadOf(id);
  if (!canSee(user, t)) throw new HttpError(404, "That conversation wasn't found.");
  if (!messagesSettings().on) throw new HttpError(404, "Messages aren't available right now.");
  const other = otherOf(user, t);
  if (other === TEAM) throw new HttpError(400, "Money can be sent to a person, not to the Simrah team.");
  if (!isAdmin(user) && blocked(user.id, other)) throw new HttpError(403, "You can't message this person.");
  const { sendToUser } = await import("./wallet.js");
  const r = await sendToUser(user, { toId: other, amount, note, pin });
  const message = await sendMessage(user, id, clip(note, 120), { kind: "money", amount: Math.round(Number(amount)), ref: r.ref });
  return { message, balance: r.balance };
}

export function deleteMessage(user, mid) {
  messageTables();
  const m = db.get("SELECT * FROM dm_messages WHERE id=?", mid);
  if (!m || (m.sender_id !== user.id && !isAdmin(user))) throw new HttpError(404, "That message wasn't found.");
  dropFile(m);
  db.run("UPDATE dm_messages SET deleted=1, body='', file=NULL WHERE id=?", mid);
  return { ok: true };
}
export async function reportMessage(user, mid, reason) {
  messageTables();
  const m = db.get("SELECT * FROM dm_messages WHERE id=?", mid);
  if (!m || !canSee(user, threadOf(m.thread_id)) || m.sender_id === user.id) throw new HttpError(404, "That message wasn't found.");
  db.run("INSERT INTO dm_reports (id, message_id, reporter_id, reason, created_at) VALUES (?,?,?,?,?)", "dmr_" + randomUUID(), mid, user.id, clip(reason, 300), now());
  try { const { notifyAdmin } = await import("./notify/alerts.js"); notifyAdmin("community", { title: "A message was reported", lines: [`${user.name || user.email} reported a message from ${nameOf(m.sender_id)}: “${clip(m.body, 200)}”`, reason ? `Reason: ${clip(reason, 200)}` : ""].filter(Boolean), href: "/admin/chats" }); } catch { /* the report is saved */ }
  return { ok: true };
}
export function setBlock(user, otherId, on) {
  messageTables();
  if (!otherId || otherId === user.id || otherId === TEAM) throw new HttpError(400, "Choose a person.");
  if (on) db.run("INSERT OR IGNORE INTO dm_blocks (user_id, blocked_id, created_at) VALUES (?,?,?)", user.id, otherId, now());
  else db.run("DELETE FROM dm_blocks WHERE user_id=? AND blocked_id=?", user.id, otherId);
  return { blocked: !!on };
}
export function prefsOf(user) { messageTables(); return { open: db.get("SELECT open FROM dm_prefs WHERE user_id=?", user.id)?.open !== 0 }; }
export function setPrefs(user, b = {}) { messageTables(); if (typeof b.open === "boolean") db.run("INSERT INTO dm_prefs (user_id, open) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET open=excluded.open", user.id, b.open ? 1 : 0); return prefsOf(user); }

export function adminChats(admin) {
  messageTables();
  const n = (sql, ...a) => db.get(sql, ...a)?.n || 0;
  return {
    settings: messagesSettings(),
    stats: { threads: n("SELECT COUNT(*) n FROM dm_threads WHERE last_at IS NOT NULL"), messages: n("SELECT COUNT(*) n FROM dm_messages"), today: n("SELECT COUNT(*) n FROM dm_messages WHERE created_at>=?", new Date(Date.now() - 86_400_000).toISOString()), openReports: n("SELECT COUNT(*) n FROM dm_reports WHERE status='open'") },
    support: db.all("SELECT * FROM dm_threads WHERE b='team' AND last_at IS NOT NULL ORDER BY last_at DESC LIMIT 100").map((t) => pubThread(admin, t)),
    reports: db.all("SELECT r.*, m.body, m.sender_id, m.thread_id, m.deleted FROM dm_reports r LEFT JOIN dm_messages m ON m.id=r.message_id WHERE r.status='open' ORDER BY r.created_at DESC LIMIT 100")
      .map((r) => ({ id: r.id, messageId: r.message_id, threadId: r.thread_id, reason: r.reason, body: r.deleted ? "(deleted)" : r.body, from: nameOf(r.sender_id), fromId: r.sender_id, by: nameOf(r.reporter_id), at: r.created_at })),
  };
}
export function adminReport(id, action) {
  messageTables();
  const r = db.get("SELECT * FROM dm_reports WHERE id=?", id); if (!r) throw new HttpError(404, "That report wasn't found.");
  if (action === "delete") { dropFile(db.get("SELECT * FROM dm_messages WHERE id=?", r.message_id)); db.run("UPDATE dm_messages SET deleted=1, body='', file=NULL WHERE id=?", r.message_id); }
  db.run("UPDATE dm_reports SET status=? WHERE id=?", action === "delete" ? "removed" : "dismissed", id);
  return { ok: true };
}

export function registerMessages(router, { requireUser, requireAdmin, adminLog, readJson }) {
  // v2.88 whether this person's device gets notifications, and whether Simrah asks everyone to turn them on
  router.get("/api/push/state", (ctx) => { const user = requireUser(ctx); const p = pushState(user).push; return { required: messagesSettings().requireNotify !== false, on: p.on, key: p.key }; });
  router.get("/api/messages", (ctx) => { const user = requireUser(ctx); return { on: messagesSettings().on, people: messagesSettings().people, files: messagesSettings().files, maxMb: FILE_MAX_MB, threads: listThreads(user), prefs: prefsOf(user), ...pushState(user) }; });
  router.get("/api/messages/unread", (ctx) => ({ n: unreadTotal(requireUser(ctx)) }));
  router.post("/api/messages/start", async (ctx) => { const user = requireUser(ctx); return startThread(user, await readJson(ctx.req)); });
  router.put("/api/messages/prefs", async (ctx) => { const user = requireUser(ctx); return setPrefs(user, await readJson(ctx.req)); });
  router.post("/api/messages/block", async (ctx) => { const user = requireUser(ctx), b = await readJson(ctx.req); return setBlock(user, String(b.userId || ""), b.blocked !== false); });
  router.delete("/api/messages/m/:mid", (ctx) => deleteMessage(requireUser(ctx), ctx.params.mid));
  router.post("/api/messages/m/:mid/report", async (ctx) => { const user = requireUser(ctx), b = await readJson(ctx.req); return reportMessage(user, ctx.params.mid, b.reason); });
  router.get("/api/messages/calls", (ctx) => ({ calls: callLog(requireUser(ctx)) }));
  router.get("/api/messages/people", (ctx) => people(requireAdmin(ctx), { q: ctx.url.searchParams.get("q") || "", page: ctx.url.searchParams.get("page") || 0 }));
  router.get("/api/messages/f/:fid", (ctx) => serveFile(requireUser(ctx), ctx.params.fid, ctx));
  router.delete("/api/messages/:id", (ctx) => deleteThread(requireUser(ctx), ctx.params.id));
  router.post("/api/messages/:id/money", async (ctx) => { const user = requireUser(ctx); return sendMoney(user, ctx.params.id, await readJson(ctx.req)); });
  router.put("/api/messages/:id/file", async (ctx) => { const user = requireUser(ctx); return { message: await sendFile(user, ctx.params.id, ctx.req, { name: ctx.url.searchParams.get("name") || "", text: ctx.url.searchParams.get("text") || "" }) }; });
  // v2.87 a profile picture is shown only to people who share a conversation with its owner (and to administrators)
  router.get("/api/messages/avatar/:uid", (ctx) => {
    const user = requireUser(ctx); messageTables();
    const id = ctx.params.uid;
    const ok = id === user.id || isAdmin(user) || db.get("SELECT role FROM users WHERE id=?", id)?.role === "admin" || db.get("SELECT 1 FROM dm_threads WHERE (a=? AND b=?) OR (a=? AND b=?)", user.id, id, id, user.id);
    const row = ok ? db.get("SELECT avatar FROM users WHERE id=?", id) : null;
    if (!row?.avatar) throw new HttpError(404, "No picture.");
    const buf = Buffer.from(row.avatar, "base64");
    ctx.res.writeHead(200, { ...securityHeaders(ctx.req), "Content-Type": "image/jpeg", "Content-Length": buf.length, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" });
    ctx.res.end(buf);
  });
  router.get("/api/messages/:id", (ctx) => readThread(requireUser(ctx), ctx.params.id, { after: ctx.url.searchParams.get("after") || "" }));
  router.post("/api/messages/:id", async (ctx) => { const user = requireUser(ctx), b = await readJson(ctx.req); // v2.84 a Simrah sticker instead of (or with) words
    if (b.sticker !== undefined) { if (!STICKER_IDS.has(String(b.sticker))) throw new HttpError(400, "That sticker isn't available."); return { message: await sendMessage(user, ctx.params.id, b.body, { kind: "sticker", id: String(b.sticker) }) }; }
    return { message: await sendMessage(user, ctx.params.id, b.body) }; });
  router.get("/api/admin/chats", (ctx) => adminChats(requireAdmin(ctx)));
  router.put("/api/admin/chats", async (ctx) => { const admin = requireAdmin(ctx), b = await readJson(ctx.req); adminLog?.(admin, "messages-settings", "", JSON.stringify(b).slice(0, 80)); return { settings: saveMessagesSettings(b) }; });
  router.post("/api/admin/chats/reports/:id", async (ctx) => { const admin = requireAdmin(ctx), b = await readJson(ctx.req); adminLog?.(admin, "message-report", ctx.params.id, b.action || "dismiss"); return adminReport(ctx.params.id, b.action); });
}

// v2.86 what src/calls.js needs to know about conversations
export const callHooks = { avatarOf, TEAM, threadOf, canSee, otherOf, blocked, nameOf, isAdmin, sendMessage };
