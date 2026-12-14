// v2.81 Messages: private chat between people on Simrah, and with the Simrah team (every administrator sees the
// team conversations and any of them can answer, shown as "Simrah team"). Someone is found only by their exact email
// or phone number, never by browsing; anyone can switch off messages from other people, block a person, or report a
// message to the team. New messages arrive in the bell and as a phone notification (at most one every few minutes per
// conversation), and the open conversation refreshes itself every few seconds.

import { randomUUID } from "node:crypto";
import { db, now } from "./db.js";
import { HttpError } from "./http.js";
import { getSetting, putSetting } from "./settings.js";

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
}

export function messagesSettings() { return { on: true, people: true, ...(getSetting("messages", {}) || {}) }; }
export function saveMessagesSettings(b = {}) { const s = messagesSettings(); for (const k of ["on", "people"]) if (typeof b[k] === "boolean") s[k] = b[k]; putSetting("messages", s); return s; }

const isAdmin = (u) => u?.role === "admin";
const nameOf = (id) => (id === TEAM ? "Simrah team" : db.get("SELECT name FROM users WHERE id=?", id)?.name || "Simrah user");
const threadOf = (id) => { messageTables(); return db.get("SELECT * FROM dm_threads WHERE id=?", id); };
/** Who may read and write in a thread: its two people; for a team thread, the person and every administrator. */
function canSee(user, t) { return !!t && (t.a === user.id || t.b === user.id || (t.b === TEAM && isAdmin(user))); }
const otherOf = (user, t) => (t.b === TEAM ? (t.a === user.id ? TEAM : t.a) : t.a === user.id ? t.b : t.a);
const blocked = (from, to) => !!db.get("SELECT 1 FROM dm_blocks WHERE (user_id=? AND blocked_id=?) OR (user_id=? AND blocked_id=?)", to, from, from, to);

function findPerson(to) {
  const t = String(to || "").trim().toLowerCase();
  if (t.includes("@")) return db.get("SELECT id, name, email, role FROM users WHERE lower(email)=? AND COALESCE(suspended,0)=0", t);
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
    let t = db.get("SELECT * FROM dm_threads WHERE a=? AND b=?", user.id, TEAM);
    if (!t) { const id = "dm_" + randomUUID(); db.run("INSERT INTO dm_threads (id, kind, a, b, created_at) VALUES (?,?,?,?,?)", id, "support", user.id, TEAM, now()); t = threadOf(id); }
    return pubThread(user, t);
  }
  // administrators may open a conversation with anyone by id (from Users); everyone else by exact email or phone
  const p = userId && isAdmin(user) ? db.get("SELECT id, name, email, role FROM users WHERE id=?", userId) : findPerson(to);
  if (!p) throw new HttpError(404, "No Simrah account has that email or phone number.");
  if (p.id === user.id) throw new HttpError(400, "That's your own account.");
  if (!isAdmin(user) && !s.people) throw new HttpError(403, "Messages between people are switched off. You can still message the Simrah team.");
  if (!isAdmin(user) && blocked(user.id, p.id)) throw new HttpError(403, "You can't message this person.");
  if (!isAdmin(user) && db.get("SELECT open FROM dm_prefs WHERE user_id=?", p.id)?.open === 0) throw new HttpError(403, "This person isn't taking messages.");
  const [a, b] = [user.id, p.id].sort();
  let t = db.get("SELECT * FROM dm_threads WHERE a=? AND b=?", a, b);
  if (!t) { const id = "dm_" + randomUUID(); db.run("INSERT INTO dm_threads (id, kind, a, b, created_at) VALUES (?,?,?,?,?)", id, "direct", a, b, now()); t = threadOf(id); }
  return pubThread(user, t);
}

function unreadFor(user, t) {
  const r = db.get("SELECT read_at FROM dm_reads WHERE thread_id=? AND user_id=?", t.id, t.b === TEAM && isAdmin(user) && t.a !== user.id ? TEAM : user.id);
  const mineIds = t.b === TEAM && isAdmin(user) && t.a !== user.id ? null : user.id;
  return db.get(`SELECT COUNT(*) n FROM dm_messages WHERE thread_id=? AND deleted=0 AND created_at>? AND ${mineIds ? "sender_id<>?" : "sender_id=?"}`, t.id, r?.read_at || "", mineIds || t.a).n;
}
function pubThread(user, t) {
  const other = otherOf(user, t);
  return { id: t.id, kind: t.kind, other: { id: other, name: nameOf(other), team: other === TEAM }, person: t.b === TEAM && isAdmin(user) && t.a !== user.id ? { id: t.a, name: nameOf(t.a) } : null, last: t.last_text || "", at: t.last_at || t.created_at, unread: unreadFor(user, t), blocked: other !== TEAM && !!db.get("SELECT 1 FROM dm_blocks WHERE user_id=? AND blocked_id=?", user.id, other) };
}
export function listThreads(user) {
  messageTables();
  const rows = db.all(`SELECT * FROM dm_threads WHERE (a=? OR b=?${isAdmin(user) ? " OR b='team'" : ""}) AND (last_at IS NOT NULL OR a=?) ORDER BY COALESCE(last_at, created_at) DESC LIMIT 200`, user.id, user.id, user.id);
  return rows.map((t) => pubThread(user, t));
}
export const unreadTotal = (user) => listThreads(user).reduce((n, t) => n + t.unread, 0);

const pubMsg = (user, m) => ({ id: m.id, body: m.deleted ? "" : m.body, deleted: !!m.deleted, mine: m.sender_id === user.id, from: m.sender_id === user.id ? "me" : nameOf(m.sender_id), team: m.sender_id !== user.id && db.get("SELECT role FROM users WHERE id=?", m.sender_id)?.role === "admin", at: m.created_at });
export function readThread(user, id, { after = "" } = {}) {
  const t = threadOf(id);
  if (!canSee(user, t)) throw new HttpError(404, "That conversation wasn't found.");
  const list = after ? db.all("SELECT * FROM dm_messages WHERE thread_id=? AND created_at>? ORDER BY created_at LIMIT 200", id, after)
    : db.all("SELECT * FROM (SELECT * FROM dm_messages WHERE thread_id=? ORDER BY created_at DESC LIMIT 200) ORDER BY created_at", id);
  markRead(user, t);
  return { thread: pubThread(user, t), messages: list.map((m) => pubMsg(user, m)) };
}
function markRead(user, t) {
  const who = t.b === TEAM && isAdmin(user) && t.a !== user.id ? TEAM : user.id;
  db.run("INSERT INTO dm_reads (thread_id, user_id, read_at) VALUES (?,?,?) ON CONFLICT(thread_id, user_id) DO UPDATE SET read_at=excluded.read_at", t.id, who, now());
}

const recent = new Map(); // a simple flood guard: 20 messages a minute per person
export async function sendMessage(user, id, body) {
  const t = threadOf(id);
  if (!canSee(user, t)) throw new HttpError(404, "That conversation wasn't found.");
  if (!messagesSettings().on) throw new HttpError(404, "Messages aren't available right now.");
  const text = clip(body, 2000);
  if (!text) throw new HttpError(400, "Type a message.");
  const other = otherOf(user, t);
  if (other !== TEAM && !isAdmin(user) && t.kind === "direct" && blocked(user.id, other)) throw new HttpError(403, "You can't message this person.");
  const mine = (recent.get(user.id) || []).filter((x) => Date.now() - x < 60_000);
  if (mine.length >= 20) throw new HttpError(429, "You're sending messages very fast. Wait a moment.");
  mine.push(Date.now()); recent.set(user.id, mine);
  const m = { id: "dmm_" + randomUUID(), thread_id: id, sender_id: user.id, body: text, created_at: now(), deleted: 0 };
  db.run("INSERT INTO dm_messages (id, thread_id, sender_id, body, created_at) VALUES (?,?,?,?,?)", m.id, id, user.id, text, m.created_at);
  db.run("UPDATE dm_threads SET last_text=?, last_at=? WHERE id=?", clip(text, 120), m.created_at, id);
  markRead(user, t);
  // tell the other side: the person, or (for a team thread written by the person) every administrator
  const to = t.b === TEAM ? (user.id === t.a ? db.all("SELECT id FROM users WHERE role='admin' AND COALESCE(suspended,0)=0").map((r) => r.id) : [t.a]) : [other];
  const title = t.b === TEAM && user.id !== t.a ? "💬 The Simrah team replied" : `💬 ${user.name || "Someone"}${t.b === TEAM ? " (to the Simrah team)" : ""}`;
  for (const uid of to) await nudge(uid, t, title, text);
  return pubMsg(user, m);
}
async function nudge(uid, t, title, text) {
  try {
    const r = db.get("SELECT notified_at FROM dm_reads WHERE thread_id=? AND user_id=?", t.id, uid);
    if (r?.notified_at && Date.now() - Date.parse(r.notified_at) < 3 * 60_000) return; // one nudge every few minutes per conversation
    db.run("INSERT INTO dm_reads (thread_id, user_id, read_at, notified_at) VALUES (?,?,?,?) ON CONFLICT(thread_id, user_id) DO UPDATE SET notified_at=excluded.notified_at", t.id, uid, "", now());
    const { notifyUser } = await import("./inbox.js");
    await notifyUser(uid, { kind: "message", title, body: clip(text, 160), url: `/messages/${t.id}` });
  } catch { /* the message is saved; the nudge is a courtesy */ }
}

export function deleteMessage(user, mid) {
  messageTables();
  const m = db.get("SELECT * FROM dm_messages WHERE id=?", mid);
  if (!m || (m.sender_id !== user.id && !isAdmin(user))) throw new HttpError(404, "That message wasn't found.");
  db.run("UPDATE dm_messages SET deleted=1, body='' WHERE id=?", mid);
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
  if (action === "delete") db.run("UPDATE dm_messages SET deleted=1, body='' WHERE id=?", r.message_id);
  db.run("UPDATE dm_reports SET status=? WHERE id=?", action === "delete" ? "removed" : "dismissed", id);
  return { ok: true };
}

export function registerMessages(router, { requireUser, requireAdmin, adminLog, readJson }) {
  router.get("/api/messages", (ctx) => { const user = requireUser(ctx); return { on: messagesSettings().on, people: messagesSettings().people, threads: listThreads(user), prefs: prefsOf(user) }; });
  router.get("/api/messages/unread", (ctx) => ({ n: unreadTotal(requireUser(ctx)) }));
  router.post("/api/messages/start", async (ctx) => { const user = requireUser(ctx); return startThread(user, await readJson(ctx.req)); });
  router.put("/api/messages/prefs", async (ctx) => { const user = requireUser(ctx); return setPrefs(user, await readJson(ctx.req)); });
  router.post("/api/messages/block", async (ctx) => { const user = requireUser(ctx), b = await readJson(ctx.req); return setBlock(user, String(b.userId || ""), b.blocked !== false); });
  router.delete("/api/messages/m/:mid", (ctx) => deleteMessage(requireUser(ctx), ctx.params.mid));
  router.post("/api/messages/m/:mid/report", async (ctx) => { const user = requireUser(ctx), b = await readJson(ctx.req); return reportMessage(user, ctx.params.mid, b.reason); });
  router.get("/api/messages/:id", (ctx) => readThread(requireUser(ctx), ctx.params.id, { after: ctx.url.searchParams.get("after") || "" }));
  router.post("/api/messages/:id", async (ctx) => { const user = requireUser(ctx), b = await readJson(ctx.req); return { message: await sendMessage(user, ctx.params.id, b.body) }; });
  router.get("/api/admin/chats", (ctx) => adminChats(requireAdmin(ctx)));
  router.put("/api/admin/chats", async (ctx) => { const admin = requireAdmin(ctx), b = await readJson(ctx.req); adminLog?.(admin, "messages-settings", "", JSON.stringify(b).slice(0, 80)); return { settings: saveMessagesSettings(b) }; });
  router.post("/api/admin/chats/reports/:id", async (ctx) => { const admin = requireAdmin(ctx), b = await readJson(ctx.req); adminLog?.(admin, "message-report", ctx.params.id, b.action || "dismiss"); return adminReport(ctx.params.id, b.action); });
}
