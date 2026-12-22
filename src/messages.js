// v2.81 Messages: private chat between people on Simrah, and with the Simrah team (every administrator sees the
// team conversations and any of them can answer, shown as "Simrah team"). Someone is found only by their exact email
// or phone number, never by browsing; anyone can switch off messages from other people, block a person, or report a
// message to the team. New messages arrive in the bell and as a phone notification (at most one every few minutes per
// conversation), and the open conversation refreshes itself every few seconds.

import { createHash, randomUUID } from "node:crypto";
import { copyFileSync, createReadStream, mkdirSync, openSync, readSync, closeSync, renameSync, rmSync, statSync } from "node:fs";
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
export const GROUP = "group"; // v2.94 a group or channel: its people are in dm_members, not in a and b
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
  // v2.94 groups and channels, replies, edits, reactions and the rest (src/simchat.js uses these)
  const add = (t, cols) => { const have = new Set(db.all(`PRAGMA table_info(${t})`).map((c) => c.name)); for (const c of cols) if (!have.has(c.split(" ")[0])) db.exec(`ALTER TABLE ${t} ADD COLUMN ${c}`); };
  add("dm_messages", ["reply_to TEXT", "edited_at TEXT", "fwd INTEGER NOT NULL DEFAULT 0", "once INTEGER NOT NULL DEFAULT 0", "expires_at TEXT", "rev TEXT", "sys INTEGER NOT NULL DEFAULT 0", "mentions TEXT", "cid TEXT"]);
  add("dm_threads", ["title TEXT", "about TEXT", "photo TEXT", "photo_at TEXT", "owner TEXT", "link TEXT", "rules TEXT", "disappear INTEGER NOT NULL DEFAULT 0", "pins TEXT"]);
  add("dm_prefs", ["about TEXT", "last_seen INTEGER NOT NULL DEFAULT 1", "receipts INTEGER NOT NULL DEFAULT 1", "groups TEXT", "status TEXT", "seen_at TEXT", "got_at TEXT", "lock_pin TEXT"]);
  db.exec(`CREATE TABLE IF NOT EXISTS dm_members (thread_id TEXT NOT NULL, user_id TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'member', joined_at TEXT NOT NULL, added_by TEXT, left_at TEXT, PRIMARY KEY (thread_id, user_id));
    CREATE INDEX IF NOT EXISTS dm_members_user ON dm_members(user_id, left_at);
    CREATE TABLE IF NOT EXISTS dm_reacts (message_id TEXT NOT NULL, user_id TEXT NOT NULL, emoji TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (message_id, user_id));
    CREATE TABLE IF NOT EXISTS dm_stars (message_id TEXT NOT NULL, user_id TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (message_id, user_id));
    CREATE TABLE IF NOT EXISTS dm_gone (message_id TEXT NOT NULL, user_id TEXT NOT NULL, PRIMARY KEY (message_id, user_id));
    CREATE TABLE IF NOT EXISTS dm_opened (message_id TEXT NOT NULL, user_id TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (message_id, user_id));
    CREATE TABLE IF NOT EXISTS dm_votes (message_id TEXT NOT NULL, user_id TEXT NOT NULL, option INTEGER NOT NULL, at TEXT NOT NULL, PRIMARY KEY (message_id, user_id, option));
    CREATE TABLE IF NOT EXISTS dm_flags (thread_id TEXT NOT NULL, user_id TEXT NOT NULL, pinned TEXT, archived INTEGER NOT NULL DEFAULT 0, muted TEXT, unread INTEGER NOT NULL DEFAULT 0, fav INTEGER NOT NULL DEFAULT 0, locked INTEGER NOT NULL DEFAULT 0, theme TEXT, PRIMARY KEY (thread_id, user_id));
    CREATE INDEX IF NOT EXISTS dm_messages_rev ON dm_messages(thread_id, rev);
    CREATE INDEX IF NOT EXISTS dm_messages_expiry ON dm_messages(expires_at) WHERE expires_at IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS dm_messages_cid ON dm_messages(sender_id, cid) WHERE cid IS NOT NULL;`);
  mergeAdminThreads();
}

/* ---- v2.94 members, presence, privacy ---- */
export const RULES = { send: "all", edit: "admins", add: "all", history: false, channel: false }; // what members of a group may do
export const isGroup = (t) => t?.b === GROUP;
export const rulesOf = (t) => { try { return { ...RULES, ...JSON.parse(t.rules || "{}") }; } catch { return { ...RULES }; } };
export const membersOf = (tid) => db.all("SELECT m.user_id id, m.role, m.joined_at, u.name FROM dm_members m JOIN users u ON u.id=m.user_id WHERE m.thread_id=? AND m.left_at IS NULL ORDER BY CASE m.role WHEN 'admin' THEN 0 ELSE 1 END, m.joined_at", tid);
export const memberOf = (tid, uid) => db.get("SELECT * FROM dm_members WHERE thread_id=? AND user_id=? AND left_at IS NULL", tid, uid);
export const flagsOf = (uid, tid) => db.get("SELECT * FROM dm_flags WHERE thread_id=? AND user_id=?", tid, uid) || {};
const EXTRA_PREFS = { about: "", last_seen: 1, receipts: 1, groups: "all", status: null, seen_at: "", got_at: "", lock_pin: null };
export const privacyOf = (uid) => ({ ...EXTRA_PREFS, ...Object.fromEntries(Object.entries(db.get("SELECT * FROM dm_prefs WHERE user_id=?", uid) || {}).filter(([, v]) => v != null)) });
const onlineAt = new Map(); // userId → when their Simchat screen last asked for news
/** Notes that this person's app was here: `screen` when Simchat itself is on their screen, otherwise only that messages reached them. */
export function touch(uid, screen = true) {
  const t = Date.now(), had = onlineAt.get(uid) || 0;
  if (screen) onlineAt.set(uid, t);
  if (onlineAt.size > 5000) for (const [k, v] of onlineAt) if (t - v > 3e5) onlineAt.delete(k);
  if (screen && t - had < 8000) return;
  const at = now();
  db.run(`INSERT INTO dm_prefs (user_id, got_at${screen ? ", seen_at" : ""}) VALUES (?,?${screen ? ",?" : ""}) ON CONFLICT(user_id) DO UPDATE SET got_at=excluded.got_at${screen ? ", seen_at=excluded.seen_at" : ""}`, ...(screen ? [uid, at, at] : [uid, at]));
}
export const isOnline = (uid) => Date.now() - (onlineAt.get(uid) || 0) < 26_000;
/** "online" or when they were last here; nothing when either of the two hides it (the same rule for both sides). */
export function presence(me, uid) {
  if (!uid || uid === TEAM || uid === GROUP || blocked(me, uid)) return null;
  const p = privacyOf(uid); if (!p.last_seen || !privacyOf(me).last_seen) return null;
  return isOnline(uid) ? { online: true } : p.seen_at ? { online: false, at: p.seen_at } : null;
}
// chat lock: a locked conversation opens only on the device that typed the PIN, for ten minutes at a time
const opened = new Map();
export const unlock = (user) => { opened.set(`${user.id}|${user.sid || ""}`, Date.now() + 10 * 60_000); if (opened.size > 2000) for (const [k, v] of opened) if (v < Date.now()) opened.delete(k); };
export const relock = (user) => { opened.delete(`${user.id}|${user.sid || ""}`); };
export const isUnlocked = (user) => (opened.get(`${user.id}|${user.sid || ""}`) || 0) > Date.now();
export const lockedOut = (user, t) => !!flagsOf(user.id, t.id).locked && !isUnlocked(user);
const mustOpen = (user, t) => { if (lockedOut(user, t)) throw Object.assign(new HttpError(423, "This chat is locked. Type your chat PIN to open it.")); };
export const sidOf = (ctx) => createHash("sha256").update(String(ctx.req.headers.cookie || "")).digest("hex").slice(0, 24);
/** Everyone who should hear about something in a conversation, apart from `not`. */
export const audience = (t, not = "") => (isGroup(t) ? membersOf(t.id).map((m) => m.id) : t.b === TEAM ? [t.a, ...db.all("SELECT id FROM users WHERE role='admin' AND COALESCE(suspended,0)=0").map((r) => r.id)] : [t.a, t.b]).filter((x) => x !== not);
const live = { signal: null }; // src/calls.js puts its live stream here, so an open Simchat hears of news at once
export const signal = (t, not = "") => { if (live.signal) for (const uid of audience(t, not)) live.signal(uid, "msg", { thread: t.id }); };
export const bump = (mid) => db.run("UPDATE dm_messages SET rev=? WHERE id=?", now(), mid);
const LIVE = "(m.expires_at IS NULL OR m.expires_at>?)";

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
const pubFile = (f) => (f && SPECIAL.has(f.kind) ? f : f?.kind === "invite" ? { kind: "invite", app: f.app, title: f.title, sub: f.sub, icon: f.icon, path: f.path, code: f.code || null, room: f.room || null, game: f.game || null, score: f.score ?? null } : f?.kind === "call" ? { kind: "call", media: f.media === "video" ? "video" : "audio", secs: Number(f.secs) || 0, outcome: f.outcome || "done" } : f?.kind === "money" ? { kind: "money", amount: f.amount, ref: f.ref, ...(f.to ? { to: f.to } : {}) } : f?.kind === "sticker" ? { kind: "sticker", id: f.id, name: STICKERS.find((x) => x.id === f.id)?.text || "Sticker", url: stickerUrl(f.id) } : f ? { id: f.id, name: f.name, type: f.type, kind: f.kind, size: f.size, url: `/api/messages/f/${f.id}`, ...(f.secs ? { secs: f.secs } : {}) } : null);
const SPECIAL = new Set(["poll", "event", "location", "contact"]); // v2.94 cards made of words, checked when they were sent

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
const groupPhoto = (t) => (t.photo_at ? `/api/messages/gphoto/${t.id}?v=${encodeURIComponent(t.photo_at)}` : null);
const nameOf = (id) => (id === TEAM ? "Simrah team" : db.get("SELECT name FROM users WHERE id=?", id)?.name || "Simrah user");
const threadOf = (id) => { messageTables(); return db.get("SELECT * FROM dm_threads WHERE id=?", id); };
/** Who may read and write in a thread: its two people; for a team thread, the person and every administrator. */
function canSee(user, t) { return isGroup(t) ? !!memberOf(t.id, user.id) : !!t && (t.a === user.id || t.b === user.id || (t.b === TEAM && isAdmin(user))); }
const otherOf = (user, t) => (isGroup(t) ? GROUP : t.b === TEAM ? (t.a === user.id ? TEAM : t.a) : t.a === user.id ? t.b : t.a);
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
  if (isGroup(t)) {
    const r = db.get("SELECT read_at FROM dm_reads WHERE thread_id=? AND user_id=?", t.id, user.id)?.read_at || "", h = hiddenAt(user, t);
    return db.get("SELECT COUNT(*) n FROM dm_messages m WHERE thread_id=? AND deleted=0 AND sys=0 AND created_at>? AND sender_id<>? AND " + LIVE, t.id, r > h ? r : h, user.id, now()).n;
  }
  const r0 = db.get("SELECT read_at FROM dm_reads WHERE thread_id=? AND user_id=?", t.id, t.b === TEAM && isAdmin(user) && t.a !== user.id ? TEAM : user.id);
  const hid = hiddenAt(user, t), r = { read_at: (r0?.read_at || "") > hid ? r0?.read_at : hid };
  const mineIds = t.b === TEAM && isAdmin(user) && t.a !== user.id ? null : user.id;
  return db.get(`SELECT COUNT(*) n FROM dm_messages m WHERE thread_id=? AND deleted=0 AND created_at>? AND ${mineIds ? "sender_id<>?" : "sender_id=?"} AND ${LIVE}`, t.id, r?.read_at || "", mineIds || t.a, now()).n;
}
const flagInfo = (user, t) => { const f = flagsOf(user.id, t.id); return { pinned: !!f.pinned, pinnedAt: f.pinned || "", archived: !!f.archived, muted: !!f.muted && f.muted > now(), mutedTo: f.muted && f.muted > now() ? f.muted : "", fav: !!f.fav, locked: !!f.locked, theme: f.theme || "", marked: !!f.unread, disappear: t.disappear || 0 }; };
function pubThread(user, t) {
  const other = otherOf(user, t);
  if (other === GROUP) {
    const me = memberOf(t.id, user.id), r = rulesOf(t), n = db.get("SELECT COUNT(*) n FROM dm_members WHERE thread_id=? AND left_at IS NULL", t.id).n, admin = me?.role === "admin";
    const mentioned = !!db.get(`SELECT 1 FROM dm_messages m WHERE thread_id=? AND deleted=0 AND created_at>? AND sender_id<>? AND (mentions LIKE ? OR mentions LIKE '%"all"%')`, t.id, [db.get("SELECT read_at FROM dm_reads WHERE thread_id=? AND user_id=?", t.id, user.id)?.read_at || "", hiddenAt(user, t)].sort().pop(), user.id, `%"${user.id}"%`);
    return { id: t.id, kind: "group", group: { title: t.title || "Group", about: t.about || "", members: n, channel: !!r.channel, admin, rules: r, canSend: admin || r.send !== "admins", canAdd: admin || (!r.channel && r.add !== "admins"), canEdit: admin || (!r.channel && r.edit === "all") }, other: { id: "", name: t.title || "Group", team: false, group: true, avatar: groupPhoto(t) }, person: null, last: t.last_text || "", at: t.last_at || t.created_at, unread: unreadFor(user, t), mentioned, blocked: false, ...flagInfo(user, t) };
  }
  return { id: t.id, kind: t.kind, other: { id: other, name: nameOf(other), team: other === TEAM, avatar: avatarOf(other) }, person: t.b === TEAM && isAdmin(user) && t.a !== user.id ? { id: t.a, name: nameOf(t.a), avatar: avatarOf(t.a) } : null, last: t.last_text || "", at: t.last_at || t.created_at, unread: unreadFor(user, t), blocked: other !== TEAM && !!db.get("SELECT 1 FROM dm_blocks WHERE user_id=? AND blocked_id=?", user.id, other), ...flagInfo(user, t) };
}
export function listThreads(user) {
  messageTables();
  const rows = db.all(`SELECT * FROM dm_threads WHERE (a=? OR b=?${isAdmin(user) ? " OR b='team'" : ""} OR (b='group' AND id IN (SELECT thread_id FROM dm_members WHERE user_id=? AND left_at IS NULL))) AND (last_at IS NOT NULL OR a=?) ORDER BY COALESCE(last_at, created_at) DESC LIMIT 300`, user.id, user.id, user.id, user.id);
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
export const unreadTotal = (user) => listThreads(user).reduce((n, t) => n + (t.archived || t.muted ? 0 : t.unread), 0);

const fileOf = (m) => { try { return m.file && !m.deleted ? JSON.parse(m.file) : null; } catch { return null; } };
/** A few words that stand for a message: in the list, in a notification, above a reply. */
export function labelOf(file, text = "") {
  if (!file) return text;
  const word = file.kind === "money" ? `💸 ₦${Number(file.amount).toLocaleString("en-NG")}` : file.kind === "call" ? callLabel(file) : file.kind === "invite" ? `${{ game: "🎮", challenge: "🏆", quran: "📖", study: "📚", link: "🔗" }[file.app] || "✨"} ${file.title}`
    : file.kind === "sticker" ? `Simrah sticker: ${STICKERS.find((x) => x.id === file.id)?.text || ""}` : file.kind === "poll" ? `📊 ${file.q}` : file.kind === "event" ? `📅 ${file.title}` : file.kind === "location" ? `📍 ${file.name || "Location"}` : file.kind === "contact" ? `👤 ${file.name}`
      : file.once ? `① ${file.kind === "video" ? "Video" : file.kind === "audio" ? "Voice note" : "Photo"} to view once` : { image: "📷 Photo", audio: "🎤 Audio", video: "🎬 Video" }[file.kind] || `📎 ${file.name}`;
  return `${word}${text ? `: ${text}` : ""}`;
}
function quoteOf(user, m) {
  if (!m.reply_to || m.deleted) return null;
  if (m.reply_to.startsWith("{")) { try { return JSON.parse(m.reply_to); } catch { return null; } } // a reply to a status, which won't be there tomorrow
  const q = db.get("SELECT * FROM dm_messages WHERE id=?", m.reply_to); if (!q || q.thread_id !== m.thread_id) return { id: m.reply_to, from: "", text: "Message not available" };
  if (q.expires_at && q.expires_at <= now()) return { id: q.id, from: "", text: "Message not available" };
  const f = fileOf(q);
  return { id: q.id, from: q.sender_id === user.id ? "You" : nameOf(q.sender_id), text: q.deleted ? "Message deleted" : clip(labelOf(f, q.body), 160), ...(f?.kind === "image" && !f.once ? { img: `/api/messages/f/${f.id}` } : {}) };
}
function votesOf(user, m, f) {
  const rows = db.all("SELECT v.user_id, v.option, u.name FROM dm_votes v JOIN users u ON u.id=v.user_id WHERE v.message_id=? ORDER BY v.at", m.id), n = f.kind === "poll" ? f.options.length : 3;
  return { votes: Array.from({ length: n }, (_, i) => rows.filter((r) => r.option === i).map((r) => (r.user_id === user.id ? "You" : r.name || "Someone"))), mine: rows.filter((r) => r.user_id === user.id).map((r) => r.option), voters: new Set(rows.map((r) => r.user_id)).size };
}
export function pubMsg(user, m) {
  const t = threadOf(m.thread_id), g = isGroup(t), f0 = fileOf(m); let file = pubFile(f0);
  if (file && m.once) { const mineIt = m.sender_id === user.id, seen = db.get(mineIt ? "SELECT 1 FROM dm_opened WHERE message_id=?" : "SELECT 1 FROM dm_opened WHERE message_id=? AND user_id=?", ...(mineIt ? [m.id] : [m.id, user.id])); file = { kind: file.kind, once: true, opened: !!seen, url: seen || mineIt ? "" : file.url }; }
  if (file && (file.kind === "poll" || file.kind === "event")) file = { ...file, ...votesOf(user, m, file) };
  const rx = m.deleted ? [] : db.all("SELECT r.emoji, r.user_id, u.name FROM dm_reacts r JOIN users u ON u.id=r.user_id WHERE r.message_id=? ORDER BY r.at", m.id), by = new Map();
  for (const r of rx) { const x = by.get(r.emoji) || { e: r.emoji, n: 0, mine: false, who: [] }; x.n++; if (r.user_id === user.id) x.mine = true; x.who.push(r.user_id === user.id ? "You" : r.name || "Someone"); by.set(r.emoji, x); }
  const ch = g && rulesOf(t).channel; // in a channel, readers see the channel's name and not each other's
  return { id: m.id, body: m.deleted ? "" : m.body, file, deleted: !!m.deleted, mine: m.sender_id === user.id, from: m.sender_id === user.id ? "me" : ch ? t.title : nameOf(m.sender_id), ...(g && m.sender_id !== user.id && !ch ? { fromId: m.sender_id, avatar: avatarOf(m.sender_id) } : {}),
    team: !g && m.sender_id !== user.id && db.get("SELECT role FROM users WHERE id=?", m.sender_id)?.role === "admin", at: m.created_at,
    ...(m.sys ? { sys: true } : {}), ...(m.edited_at && !m.deleted ? { edited: true } : {}), ...(m.fwd && !m.deleted ? { fwd: m.fwd } : {}), ...(m.reply_to ? { reply: quoteOf(user, m) } : {}), ...(m.expires_at ? { expires: m.expires_at } : {}),
    ...(by.size ? { reacts: [...by.values()].map((x) => ({ ...x, who: ch ? [] : x.who })) } : {}), ...(m.cid && m.sender_id === user.id ? { cid: m.cid } : {}), ...(m.mentions && !m.deleted ? { mentions: true } : {}),
    ...(db.get("SELECT 1 FROM dm_stars WHERE message_id=? AND user_id=?", m.id, user.id) ? { star: true } : {}) };
}
const PAGE = 120;
/**
 * A conversation, newest messages last. `after` asks only for what came since; `since` also brings the messages that
 * changed since then (edited, deleted, reacted to, voted on); `before` pages back; `from` starts at one message.
 */
export function readThread(user, id, { after = "", since = "", before = "", from = "", peek = false } = {}) {
  const t = threadOf(id);
  if (!canSee(user, t)) throw new HttpError(404, "That conversation wasn't found.");
  mustOpen(user, t);
  const asked = now(), hid = hiddenAt(user, t);
  const mine = `m.thread_id=? AND ${LIVE} AND m.created_at>? AND NOT EXISTS (SELECT 1 FROM dm_gone g WHERE g.message_id=m.id AND g.user_id=?)`, args = (low) => [id, asked, [low, hid].sort().pop() || "", user.id];
  let list, more = false;
  if (after) list = db.all(`SELECT * FROM dm_messages m WHERE ${mine} ORDER BY m.created_at LIMIT 200`, ...args(after));
  else {
    const at = from ? db.get("SELECT created_at FROM dm_messages WHERE id=? AND thread_id=?", from, id)?.created_at : "";
    if (at) list = db.all(`SELECT * FROM (SELECT * FROM dm_messages m WHERE ${mine} AND m.created_at<? ORDER BY m.created_at DESC LIMIT 15) UNION ALL SELECT * FROM (SELECT * FROM dm_messages m WHERE ${mine} AND m.created_at>=? ORDER BY m.created_at LIMIT 2000)`, ...args(""), at, ...args(""), at).sort((x, y) => (x.created_at < y.created_at ? -1 : x.created_at > y.created_at ? 1 : 0));
    else list = db.all(`SELECT * FROM dm_messages m WHERE ${mine}${before ? " AND m.created_at<?" : ""} ORDER BY m.created_at DESC LIMIT ${PAGE}`, ...args(""), ...(before ? [before] : [])).reverse();
    more = !!list.length && !!db.get(`SELECT 1 FROM dm_messages m WHERE ${mine} AND m.created_at<?`, ...args(""), list[0].created_at);
  }
  const changed = since ? db.all(`SELECT * FROM dm_messages m WHERE ${mine} AND m.rev>=? LIMIT 200`, ...args(""), since).filter((m) => !list.some((x) => x.id === m.id)) : [];
  const peerRead = peerReadAt(user, t), peerGot = peerGotAt(user, t); // read before marking, so opening a conversation doesn't tick your own messages
  if (!peek && !before) markRead(user, t);
  const other = otherOf(user, t), who = t.b === TEAM && isAdmin(user) && t.a !== user.id ? t.a : other;
  let pins = []; try { pins = JSON.parse(t.pins || "[]"); } catch { /* none */ }
  const out = (m) => ({ ...pubMsg(user, m), ...(m.sender_id === user.id ? { read: !!peerRead && peerRead >= m.created_at, got: !!peerGot && peerGot >= m.created_at } : {}) });
  return { thread: { ...pubThread(user, t), call: isGroup(t) ? callHooks.groupCall?.(t.id) || null : null, presence: presence(user.id, who), about: isGroup(t) || who === TEAM ? "" : privacyOf(who).about, pins: pins.filter((p) => !p.until || p.until > asked).map((p) => db.get("SELECT * FROM dm_messages WHERE id=? AND deleted=0", p.id)).filter((m) => m && m.created_at > hid && (!m.expires_at || m.expires_at > asked)).map((m) => ({ id: m.id, text: clip(labelOf(fileOf(m), m.body), 120) })) },
    messages: list.map(out), changed: changed.map(out), more, peerRead, peerGot, now: asked, typing: typingIn(user, t) };
}
const typing = new Map(); // threadId → { userId: [until, "typing" | "recording"] }
export function setTyping(user, id, kind) { const t = threadOf(id); if (!canSee(user, t)) throw new HttpError(404, "That conversation wasn't found."); const o = typing.get(id) || {}; if (kind) o[user.id] = [Date.now() + 7000, kind === "recording" ? "recording" : "typing"]; else delete o[user.id]; typing.set(id, o); if (typing.size > 3000) typing.delete(typing.keys().next().value); signal(t, user.id); return { ok: true }; }
const typingIn = (user, t) => Object.entries(typing.get(t.id) || {}).filter(([uid, [until]]) => uid !== user.id && until > Date.now() && !blocked(user.id, uid)).map(([uid, [, kind]]) => ({ name: t.b === TEAM && uid !== t.a ? "Simrah team" : nameOf(uid).split(" ")[0], kind }));
/** ✓✓ grey: the other side's app has picked the message up, though they haven't opened it. */
function peerGotAt(user, t) {
  if (isGroup(t)) { const all = membersOf(t.id).filter((m) => m.id !== user.id).map((m) => privacyOf(m.id).got_at || ""); return all.length ? all.sort()[0] : ""; }
  const peer = t.b === TEAM && isAdmin(user) && t.a !== user.id ? t.a : otherOf(user, t);
  return peer === TEAM ? "" : privacyOf(peer).got_at || "";
}
/** v2.87 When the other side last opened this conversation (a read receipt: ✓✓ on your messages up to that time). */
function peerReadAt(user, t) {
  if (isGroup(t)) { if (rulesOf(t).channel) return ""; const all = db.all("SELECT COALESCE(r.read_at,'') at FROM dm_members m LEFT JOIN dm_reads r ON r.thread_id=m.thread_id AND r.user_id=m.user_id WHERE m.thread_id=? AND m.left_at IS NULL AND m.user_id<>?", t.id, user.id).map((r) => r.at).sort(); return all[0] || ""; }
  if (t.kind === "direct" && (!privacyOf(user.id).receipts || !privacyOf(otherOf(user, t)).receipts)) return ""; // v2.94 read receipts switched off by either person
  const mine = t.b === TEAM && isAdmin(user) && t.a !== user.id ? TEAM : user.id;
  const peer = mine === TEAM ? t.a : t.b === TEAM ? TEAM : t.a === user.id ? t.b : t.a;
  return db.get("SELECT read_at FROM dm_reads WHERE thread_id=? AND user_id=?", t.id, peer)?.read_at || "";
}
export function markRead(user, t) {
  db.run("UPDATE dm_flags SET unread=0 WHERE thread_id=? AND user_id=? AND unread=1", t.id, user.id);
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
/** `x`: { reply, cid, mentions, once, fwd, sys, quiet, free (skips the flood guard), statusQuote } */
export async function sendMessage(user, id, body, file = null, x = {}) {
  const t = threadOf(id);
  if (!canSee(user, t)) throw new HttpError(404, "That conversation wasn't found.");
  if (!messagesSettings().on) throw new HttpError(404, "Messages aren't available right now.");
  if (!x.sys && file?.kind !== "call") mustOpen(user, t);
  const text = clip(body, 4000);
  if (!text && !file) throw new HttpError(400, "Type a message.");
  // v2.94 a message sent again after the connection dropped is the same message, not a second one
  const cid = /^[\w-]{8,60}$/.test(String(x.cid || "")) ? String(x.cid) : null;
  if (cid) { const same = db.get("SELECT * FROM dm_messages WHERE sender_id=? AND cid=?", user.id, cid); if (same) return pubMsg(user, same); }
  const other = otherOf(user, t), group = isGroup(t);
  if (group && !x.sys && rulesOf(t).send === "admins" && memberOf(id, user.id)?.role !== "admin") throw new HttpError(403, rulesOf(t).channel ? "Only the channel's admins can post here." : "Only admins can send messages in this group.");
  if (other !== TEAM && !isAdmin(user) && t.kind === "direct" && blocked(user.id, other)) throw new HttpError(403, "You can't message this person.");
  const mine = (recent.get(user.id) || []).filter((x) => Date.now() - x < 60_000);
  if (mine.length >= 20 && file?.kind !== "money" && !x.free) throw new HttpError(429, "You're sending messages very fast. Wait a moment.");
  mine.push(Date.now()); recent.set(user.id, mine);
  let reply = null;
  if (x.statusQuote) reply = JSON.stringify(x.statusQuote); else if (x.reply && db.get("SELECT 1 FROM dm_messages WHERE id=? AND thread_id=?", String(x.reply), id)) reply = String(x.reply);
  const people = group && Array.isArray(x.mentions) ? membersOf(id) : [];
  const tags = people.length ? [...new Set(x.mentions.map(String))].filter((u) => (u === "all" ? memberOf(id, user.id)?.role === "admin" || people.length <= 32 : people.some((p) => p.id === u))).slice(0, 50) : [];
  let at = now(); const lastAt = db.get("SELECT MAX(created_at) at FROM dm_messages WHERE thread_id=?", id)?.at || ""; if (at <= lastAt) at = new Date(Date.parse(lastAt) + 1).toISOString(); // two messages never share a time, so "what came after" never misses one
  const m = { id: "dmm_" + randomUUID(), thread_id: id, sender_id: user.id, body: text, created_at: at, deleted: 0, file: file ? JSON.stringify(x.once ? { ...file, once: true } : file) : null, reply_to: reply, fwd: Number(x.fwd) || 0, once: x.once ? 1 : 0, expires_at: t.disappear && !x.sys ? new Date(Date.parse(at) + t.disappear * 1000).toISOString() : null, sys: x.sys ? 1 : 0, mentions: tags.length ? JSON.stringify(tags) : null, cid };
  db.run("INSERT INTO dm_messages (id, thread_id, sender_id, body, created_at, file, reply_to, fwd, once, expires_at, sys, mentions, cid) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)", m.id, id, user.id, text, at, m.file, reply, m.fwd, m.once, m.expires_at, m.sys, m.mentions, cid);
  const label = labelOf(x.once ? { ...file, once: true } : file, text);
  db.run("UPDATE dm_threads SET last_text=?, last_at=? WHERE id=?", clip(group && !x.sys && !rulesOf(t).channel ? `${String(user.name || "Someone").split(" ")[0]}: ${label}` : label, 120), at, id);
  if (!x.sys && !x.free && file?.kind !== "call") touch(user.id);
  if (!x.sys) { markRead(user, t); const o = typing.get(id); if (o) delete o[user.id]; }
  signal(t, user.id);
  if (x.sys || x.quiet) return pubMsg(user, m);
  // tell the other side: the person, everyone in a group, or (for a team thread written by the person) every administrator
  const to = group ? people.length ? people.map((p) => p.id).filter((u) => u !== user.id) : audience(t, user.id) : t.b === TEAM ? (user.id === t.a ? db.all("SELECT id FROM users WHERE role='admin' AND COALESCE(suspended,0)=0").map((r) => r.id) : [t.a]) : [other];
  const title = group ? `💬 ${rulesOf(t).channel ? t.title : `${user.name || "Someone"} · ${t.title}`}` : t.b === TEAM && user.id !== t.a ? "💬 The Simrah team replied" : `💬 ${user.name || "Someone"}${t.b === TEAM ? " (to the Simrah team)" : ""}`;
  const tell = async () => { for (const uid of to) await nudge(uid, t, title, label, tags.includes(uid) || tags.includes("all")); };
  if (!(file?.kind === "call" && file.outcome === "done")) { if (group) tell().catch(() => {}); else await tell(); } // a call both sides took needs no notification
  return pubMsg(user, m);
}
/*
 * v2.84 Telling the other side. Every message reaches the person's phone (when phone notifications are on, with one
 * notification per conversation that the newest message replaces) and the bell (one unread entry per conversation,
 * refreshed with the latest message rather than a new one each time). Earlier versions stayed silent for three minutes
 * after a notification even when it had been read.
 */
async function nudge(uid, t, title, text, named = false) {
  try {
    const f = flagsOf(uid, t.id);
    if (((f.muted && f.muted > now()) || f.archived) && !named) return; // v2.94 muted or archived: it waits quietly in Simchat (being mentioned still gets through)
    if (f.locked) { title = "💬 New message"; text = "In a locked chat"; }

    const url = `/messages/${t.id}`, body = clip(text, 160);
    const open = db.get("SELECT id FROM notifications WHERE user_id=? AND kind='message' AND url=? AND read_at IS NULL", uid, url);
    const { notifyUser, pushTo } = await import("./inbox.js");
    if (open) {
      db.run("UPDATE notifications SET title=?, body=?, created_at=? WHERE id=?", String(title).slice(0, 140), body, now(), open.id);
      await pushTo(uid, { title, body, url, tag: messageTag(t.id) });
    } else await notifyUser(uid, { kind: "message", title, body, url, tag: messageTag(t.id) });
  } catch (e) { console.error("[messages] notification failed:", e.message); } // the message is saved; the notification is a courtesy
}

export function dropFile(m) { const f = m && fileOf(m); if (f?.id && /^dmf_[0-9a-f-]+$/.test(f.id)) rmSync(resolve(filesDir(), f.id), { force: true }); }

/** v2.82 a file or picture sent into a conversation: the raw file is the request body, ?name= its name, ?text= a caption. */
export async function sendFile(user, id, req, { name = "", text = "", once = false, reply = "", cid = "", secs = 0 } = {}) {
  const t = threadOf(id);
  if (!canSee(user, t)) throw new HttpError(404, "That conversation wasn't found.");
  if (!messagesSettings().on || messagesSettings().files === false) throw new HttpError(403, "Sharing files is switched off.");
  const other = otherOf(user, t);
  if (other !== TEAM && !isAdmin(user) && t.kind === "direct" && blocked(user.id, other)) throw new HttpError(403, "You can't message this person.");
  const file = await storeFile(req, name); if (secs > 0) file.secs = Math.min(3600, Math.round(secs));
  try { return await sendMessage(user, id, text, file, { reply, cid, once: once && ["image", "video", "audio"].includes(file.kind) }); } catch (e) { dropPath(file.id); throw e; }
}
export const dropPath = (fid) => { if (/^dmf_[0-9a-f-]+$/.test(String(fid))) rmSync(resolve(filesDir(), fid), { force: true }); };
/** Takes the raw request body into the message files, checked by its first bytes: { id, name, type, kind, size }. */
export async function storeFile(req, name = "") {
  mkdirSync(filesDir(), { recursive: true, mode: 0o700 });
  const fid = "dmf_" + randomUUID(), tmp = resolve(filesDir(), `${fid}.upload`), path = resolve(filesDir(), fid);
  let size = 0;
  try { size = await saveBody(req, tmp, FILE_MAX_MB * 1048576); } catch (e) { rmSync(tmp, { force: true }); throw e.status === 413 ? new HttpError(413, `Files can be up to ${FILE_MAX_MB} MB.`) : e; }
  const ext = size ? sniff(tmp, name) : null;
  if (!ext) { rmSync(tmp, { force: true }); throw new HttpError(400, "That kind of file can't be shared. Send a picture, voice note, video, PDF, Word, Excel, PowerPoint or text file."); }
  renameSync(tmp, path);
  return { id: fid, name: cleanName(name, ext), type: KINDS[ext][0], kind: /^voice-note/i.test(name) && ext === "webm" ? "audio" : KINDS[ext][1], size };
}
export function copyFile(f) { const id = "dmf_" + randomUUID(); try { copyFileSync(resolve(filesDir(), f.id), resolve(filesDir(), id)); } catch { throw new HttpError(404, "This file is no longer available."); } return { ...f, id }; }
/** v2.82 opens a shared file for someone in its conversation. */
export function serveFile(user, fid, ctx) {
  messageTables();
  const m = db.get("SELECT * FROM dm_messages WHERE file LIKE ? AND deleted=0", `%"${String(fid).replace(/[^a-z0-9_-]/gi, "")}"%`);
  const f = m && fileOf(m);
  if (!f || !/^dmf_/.test(String(fid)) || f.id !== fid || !canSee(user, threadOf(m.thread_id)) || (m.expires_at && m.expires_at <= now())) throw new HttpError(404, "This file is no longer available.");
  if (m.once) { // v2.94 opened once by each person it was sent to, then gone
    if (m.sender_id === user.id || db.get("SELECT 1 FROM dm_opened WHERE message_id=? AND user_id=?", m.id, user.id)) throw new HttpError(410, "This could be viewed only once.");
    if (ctx.req.method !== "HEAD") {
      db.run("INSERT OR IGNORE INTO dm_opened (message_id, user_id, at) VALUES (?,?,?)", m.id, user.id, now()); bump(m.id); signal(threadOf(m.thread_id), user.id);
      const left = audience(threadOf(m.thread_id), m.sender_id).filter((u) => !db.get("SELECT 1 FROM dm_opened WHERE message_id=? AND user_id=?", m.id, u));
      if (!left.length) ctx.res.on("close", () => dropPath(f.id));
    }
  }
  sendStored(f, ctx, m.once ? "no-store" : "private, max-age=86400");
}
/** Sends a stored file; parts of it when asked (iPhones play voice notes and videos only from servers that answer ranges). */
export function sendStored(f, ctx, cache = "private, max-age=86400") {
  const path = resolve(filesDir(), f.id);
  let size = 0; try { size = statSync(path).size; } catch { /* gone */ }
  if (!size) throw new HttpError(404, "This file is no longer available.");
  const inline = ["image", "audio", "video"].includes(f.kind) || f.type === "application/pdf";
  const r = cache !== "no-store" && /^bytes=(\d*)-(\d*)$/.exec(String(ctx.req.headers.range || "")); let start = 0, end = size - 1;
  if (r && (r[1] || r[2])) { start = r[1] ? Number(r[1]) : Math.max(0, size - Number(r[2])); end = r[1] && r[2] ? Math.min(size - 1, Number(r[2])) : size - 1; if (start > end || start >= size) { ctx.res.writeHead(416, { ...securityHeaders(ctx.req), "Content-Range": `bytes */${size}` }); return ctx.res.end(); } }
  const part = !!r && !!(r[1] || r[2]);
  ctx.res.writeHead(part ? 206 : 200, { ...securityHeaders(ctx.req), "Accept-Ranges": cache === "no-store" ? "none" : "bytes", ...(part ? { "Content-Range": `bytes ${start}-${end}/${size}` } : {}), "Content-Type": f.type, "Content-Length": end - start + 1, "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${f.name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "")}"`, "Cache-Control": cache, "X-Content-Type-Options": "nosniff", "Content-Security-Policy": `default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'${f.type === "application/pdf" ? "" : "; sandbox"}` });
  if (ctx.req.method === "HEAD") return ctx.res.end();
  createReadStream(path, { start, end }).pipe(ctx.res);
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
export async function sendMoney(user, id, { amount, note = "", pin, to = "" } = {}) {
  const t = threadOf(id);
  if (!canSee(user, t)) throw new HttpError(404, "That conversation wasn't found.");
  if (!messagesSettings().on) throw new HttpError(404, "Messages aren't available right now.");
  let other = otherOf(user, t);
  if (other === GROUP) { if (!memberOf(id, String(to)) || to === user.id) throw new HttpError(400, "Choose who in the group to send money to."); other = String(to); }
  if (other === TEAM) throw new HttpError(400, "Money can be sent to a person, not to the Simrah team.");
  if (!isAdmin(user) && blocked(user.id, other)) throw new HttpError(403, "You can't message this person.");
  const { sendToUser } = await import("./wallet.js");
  const r = await sendToUser(user, { toId: other, amount, note, pin });
  const message = await sendMessage(user, id, clip(note, 120), { kind: "money", amount: Math.round(Number(amount)), ref: r.ref, ...(isGroup(t) ? { to: nameOf(other) } : {}) });
  return { message, balance: r.balance };
}

/** The conversation's line in the list after its last message changed or went. */
export function refreshLast(t) {
  const m = db.get(`SELECT * FROM dm_messages m WHERE thread_id=? AND ${LIVE} ORDER BY created_at DESC LIMIT 1`, t.id, now()); if (!m) return void db.run("UPDATE dm_threads SET last_text='' WHERE id=?", t.id);
  const text = m.deleted ? "Message deleted" : labelOf(fileOf(m), m.body);
  db.run("UPDATE dm_threads SET last_text=? WHERE id=?", clip(isGroup(t) && !m.sys && !rulesOf(t).channel ? `${nameOf(m.sender_id).split(" ")[0]}: ${text}` : text, 120), t.id);
}
export function deleteMessage(user, mid) {
  messageTables();
  const m = db.get("SELECT * FROM dm_messages WHERE id=?", mid);
  const t = m && threadOf(m.thread_id), groupAdmin = isGroup(t) && memberOf(t.id, user.id)?.role === "admin";
  if (!m || m.sys || (m.sender_id !== user.id && !isAdmin(user) && !groupAdmin)) throw new HttpError(404, "That message wasn't found.");
  dropFile(m);
  db.run("UPDATE dm_messages SET deleted=1, body='', file=NULL, rev=? WHERE id=?", now(), mid);
  refreshLast(t); signal(t, user.id); // v2.94 it disappears from the other phone too, at once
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
  if (action === "delete") { dropFile(db.get("SELECT * FROM dm_messages WHERE id=?", r.message_id)); db.run("UPDATE dm_messages SET deleted=1, body='', file=NULL, rev=? WHERE id=?", now(), r.message_id); }
  db.run("UPDATE dm_reports SET status=? WHERE id=?", action === "delete" ? "removed" : "dismissed", id);
  return { ok: true };
}

export function registerMessages(router, { requireUser: signedIn, requireAdmin, adminLog, readJson }) {
  const requireUser = (ctx) => { const u = signedIn(ctx); u.sid = sidOf(ctx); return u; };
  // v2.88 whether this person's device gets notifications, and whether Simrah asks everyone to turn them on
  router.get("/api/push/state", (ctx) => { const user = requireUser(ctx); const p = pushState(user).push; return { required: messagesSettings().requireNotify !== false, on: p.on, key: p.key }; });
  router.get("/api/messages", (ctx) => { const user = requireUser(ctx); messageTables(); touch(user.id); const all = listThreads(user), shut = isUnlocked(user) ? [] : all.filter((t) => t.locked);
    return { on: messagesSettings().on, people: messagesSettings().people, files: messagesSettings().files, maxMb: FILE_MAX_MB, threads: all.filter((t) => !shut.includes(t)).map((t) => ({ ...t, ...(t.kind === "direct" ? { online: !!presence(user.id, t.other.id)?.online } : {}), typing: typingIn(user, { id: t.id, b: t.other.team || t.person ? TEAM : "", a: t.person?.id })[0] || null })), locked: all.filter((t) => t.locked).length, lockedUnread: shut.reduce((n, t) => n + t.unread, 0), unlocked: isUnlocked(user), prefs: prefsOf(user), ...pushState(user) }; });
  router.get("/api/messages/unread", (ctx) => { const user = requireUser(ctx); messageTables(); touch(user.id, false); return { n: unreadTotal(user) }; });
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
  router.put("/api/messages/:id/file", async (ctx) => { const user = requireUser(ctx); return { message: await sendFile(user, ctx.params.id, ctx.req, { name: ctx.url.searchParams.get("name") || "", text: ctx.url.searchParams.get("text") || "", once: ctx.url.searchParams.get("once") === "1", reply: ctx.url.searchParams.get("reply") || "", cid: ctx.url.searchParams.get("cid") || "", secs: Number(ctx.url.searchParams.get("secs")) || 0 }) }; });
  // v2.87 a profile picture is shown only to people who share a conversation with its owner (and to administrators)
  router.get("/api/messages/avatar/:uid", (ctx) => {
    const user = requireUser(ctx); messageTables();
    const id = ctx.params.uid;
    const ok = id === user.id || isAdmin(user) || db.get("SELECT role FROM users WHERE id=?", id)?.role === "admin" || db.get("SELECT 1 FROM dm_threads WHERE (a=? AND b=?) OR (a=? AND b=?)", user.id, id, id, user.id) || db.get("SELECT 1 FROM dm_members x JOIN dm_members y ON y.thread_id=x.thread_id AND y.user_id=? AND y.left_at IS NULL WHERE x.user_id=? AND x.left_at IS NULL", id, user.id);
    const row = ok ? db.get("SELECT avatar FROM users WHERE id=?", id) : null;
    if (!row?.avatar) throw new HttpError(404, "No picture.");
    const buf = Buffer.from(row.avatar, "base64");
    ctx.res.writeHead(200, { ...securityHeaders(ctx.req), "Content-Type": "image/jpeg", "Content-Length": buf.length, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" });
    ctx.res.end(buf);
  });
  router.get("/api/messages/:id", (ctx) => { const user = requireUser(ctx), g = (k) => ctx.url.searchParams.get(k) || ""; messageTables(); touch(user.id); return readThread(user, ctx.params.id, { after: g("after"), since: g("since"), before: g("before"), from: g("from") }); });
  router.post("/api/messages/:id", async (ctx) => { const user = requireUser(ctx), b = await readJson(ctx.req), x = { reply: b.reply, cid: b.cid, mentions: b.mentions }; // v2.84 a Simrah sticker instead of (or with) words
    if (b.sticker !== undefined) { if (!STICKER_IDS.has(String(b.sticker))) throw new HttpError(400, "That sticker isn't available."); return { message: await sendMessage(user, ctx.params.id, b.body, { kind: "sticker", id: String(b.sticker) }, x) }; }
    return { message: await sendMessage(user, ctx.params.id, b.body, null, x) }; });
  router.get("/api/admin/chats", (ctx) => adminChats(requireAdmin(ctx)));
  router.put("/api/admin/chats", async (ctx) => { const admin = requireAdmin(ctx), b = await readJson(ctx.req); adminLog?.(admin, "messages-settings", "", JSON.stringify(b).slice(0, 80)); return { settings: saveMessagesSettings(b) }; });
  router.post("/api/admin/chats/reports/:id", async (ctx) => { const admin = requireAdmin(ctx), b = await readJson(ctx.req); adminLog?.(admin, "message-report", ctx.params.id, b.action || "dismiss"); return adminReport(ctx.params.id, b.action); });
}

// v2.86 what src/calls.js needs to know about conversations
export const callHooks = { live, isGroup, membersOf, memberOf, pubThread, findPerson, hiddenAt, fileOf, avatarOf, TEAM, threadOf, canSee, otherOf, blocked, nameOf, isAdmin, sendMessage };
