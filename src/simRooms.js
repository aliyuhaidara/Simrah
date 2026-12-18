// v2.90.4 Simchat apps: things two people do together from a conversation.
//
//   POST /api/messages/:id/invite   { app, ... } puts a card in the conversation that opens the activity
//        app "game"      { game }            a live game (Chess, Ludo, Draughts, Whot, Ayo, Word Grid and the races) → card with the join code
//        app "challenge" { code }            a Brain Games challenge already made by this person
//        app "quran"     { surah, mode }     a shared Qur'an room: listen, read or recite together, ayah by ayah
//        app "study"     { topic, mins }     a shared study room: one timer for both, each person's task, "done" ticks
//        app "link"      { path, label }     any Simrah page ("open this together")
//   GET  /api/rooms/:rid?v=                  the room (only { v } when nothing changed since v); also marks this person as present
//   POST /api/rooms/:rid                     { action, ... } an action in the room
//
// A room belongs to a conversation: only the people who can see that conversation can open it. Rooms are small JSON
// states kept in the database for a week; the phones ask every two seconds (no sockets, so it works on any host).
import { randomUUID } from "node:crypto";
import { db, json, now, parse } from "./db.js";
import { HttpError, readJson } from "./http.js";
import { callHooks } from "./messages.js";
import { GAME_NAMES, challengeOf, createRoom } from "./games.js";
import { SURAHS } from "../public/js/deen/quran.js";

const clip = (s, n) => String(s ?? "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
let made = false;
function tables() {
  if (made) return; made = true;
  db.exec("CREATE TABLE IF NOT EXISTS sim_rooms (id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, app TEXT NOT NULL, state TEXT NOT NULL, v INTEGER NOT NULL DEFAULT 1, created_by TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)");
  db.exec("CREATE INDEX IF NOT EXISTS sim_rooms_thread ON sim_rooms(thread_id)");
}

export const QURAN_MODES = ["listen", "read", "recite", "together"];
const MODE_NAME = { listen: "Listen together", read: "Read together", recite: "Take turns reciting", together: "Recite or read together, at the same time" };
const surahName = (n) => SURAHS[n - 1]?.name || `Surah ${n}`;
const ayahCount = (n) => SURAHS[n - 1]?.ayahs || 1;
const seen = new Map(); // roomId → { userId: lastSeenMs } (presence changes nothing in the room, so it never bumps the version)

function newState(app, b, user) {
  if (app === "quran") {
    const surah = Math.max(1, Math.min(114, Math.round(Number(b.surah) || 1))), mode = QURAN_MODES.includes(b.mode) ? b.mode : "listen";
    return { surah, ayah: 1, mode, reciter: clip(b.reciter, 40) || "", playing: false, order: [user.id], names: { [user.id]: user.name || "Someone" }, done: 0 };
  }
  return { topic: clip(b.topic, 80), mins: Math.max(5, Math.min(120, Math.round(Number(b.mins) || 25))), phase: "idle", start: 0, rounds: 0, members: { [user.id]: { name: user.name || "Someone", task: "", done: false } } };
}

function roomOf(rid) {
  tables();
  const r = db.get("SELECT * FROM sim_rooms WHERE id=?", String(rid || ""));
  if (!r) throw new HttpError(404, "This room has closed.");
  return r;
}
function mine(user, rid) {
  const r = roomOf(rid), t = callHooks.threadOf(r.thread_id);
  if (!callHooks.canSee(user, t)) throw new HttpError(404, "This room has closed.");
  return { r, t };
}
const pub = (r, user) => {
  const s = parse(r.state, {}), at = seen.get(r.id) || {};
  const here = Object.fromEntries(Object.entries(at).filter(([, ms]) => Date.now() - ms < 12_000).map(([id]) => [id, true]));
  return { id: r.id, app: r.app, thread: r.thread_id, v: r.v, state: s, here, me: user.id, now: Date.now() };
};
const save = (r, s) => { db.run("UPDATE sim_rooms SET state=?, v=v+1, updated_at=? WHERE id=?", json(s), now(), r.id); return db.get("SELECT * FROM sim_rooms WHERE id=?", r.id); };

/** An action in a room. Every action is small and can be repeated safely (two phones that both finish an ayah move on once). */
export function act(user, rid, b = {}) {
  const { r } = mine(user, rid);
  const s = parse(r.state, {}), a = String(b.action || "");
  if (r.app === "quran") {
    if (!s.order.includes(user.id)) { s.order.push(user.id); s.names[user.id] = user.name || "Someone"; }
    const max = ayahCount(s.surah);
    if (a === "advance") { if (Number(b.from) === s.ayah) { if (s.ayah < max) s.ayah++; else { s.playing = false; s.done = (s.done || 0) + 1; } } else return pub(r, user); } // ignored when the other phone already moved on
    else if (a === "goto") s.ayah = Math.max(1, Math.min(max, Math.round(Number(b.ayah) || 1)));
    else if (a === "back") s.ayah = Math.max(1, s.ayah - 1);
    else if (a === "surah") { s.surah = Math.max(1, Math.min(114, Math.round(Number(b.surah) || 1))); s.ayah = 1; s.playing = false; s.done = 0; }
    else if (a === "mode") { if (QURAN_MODES.includes(b.mode)) { s.mode = b.mode; s.playing = false; } }
    else if (a === "reciter") s.reciter = clip(b.reciter, 40);
    else if (a === "play") s.playing = !!b.playing;
    else if (a === "join") { /* added above */ }
    else throw new HttpError(400, "Unknown action.");
  } else if (r.app === "study") {
    s.members ||= {};
    const me = (s.members[user.id] ||= { name: user.name || "Someone", task: "", done: false });
    if (a === "start") { s.mins = Math.max(1, Math.min(120, Math.round(Number(b.mins) || s.mins || 25))); s.phase = b.phase === "break" ? "break" : "focus"; s.start = Date.now(); for (const m of Object.values(s.members)) m.done = false; }
    else if (a === "stop") { if (s.phase === "focus" && Date.now() - s.start > 60_000) s.rounds = (s.rounds || 0) + 1; s.phase = "idle"; s.start = 0; }
    else if (a === "task") me.task = clip(b.text, 80);
    else if (a === "done") me.done = b.done !== false;
    else if (a === "topic") s.topic = clip(b.text, 80);
    else if (a === "join") { /* added above */ }
    else throw new HttpError(400, "Unknown action.");
  } else throw new HttpError(400, "This room can't take actions.");
  return pub(save(r, s), user);
}

export function openRoom(user, rid, v = 0) {
  const { r } = mine(user, rid);
  const at = seen.get(r.id) || {}; at[user.id] = Date.now(); seen.set(r.id, at);
  if (seen.size > 2000) seen.delete(seen.keys().next().value);
  // the first visit of a second person adds them to the room
  const s = parse(r.state, {});
  const missing = r.app === "quran" ? !s.order?.includes(user.id) : !s.members?.[user.id];
  if (missing) return act(user, rid, { action: "join" });
  const p = pub(r, user);
  return Number(v) === r.v ? { id: r.id, v: r.v, same: true, here: p.here, now: p.now } : p;
}

const GAME_BLURB = { chess: "Chess", ludo: "Ludo", draughts: "Draughts", whot: "Whot", wordgrid: "Word Grid", ayo: "Ayo" };
/** Builds the card for an invite and puts it into the conversation. */
export async function invite(user, threadId, b = {}) {
  tables();
  const t = callHooks.threadOf(threadId);
  if (!callHooks.canSee(user, t)) throw new HttpError(404, "That conversation wasn't found.");
  const app = String(b.app || "");
  let file, text = "";
  if (app === "game") {
    const room = createRoom(user, { game: String(b.game || ""), level: 1 });
    file = { kind: "invite", app, game: room.game, code: room.code, icon: "game", title: `${GAME_NAMES[room.game] || GAME_BLURB[room.game] || "A game"}`, sub: `${user.name || "Someone"} wants to play. Tap to join.`, path: `/games/live/${room.code}` };
  } else if (app === "challenge") {
    const c = challengeOf(user, String(b.code || ""));
    if (!c.mine) throw new HttpError(403, "You can only send your own challenge.");
    file = { kind: "invite", app, game: c.game, code: c.code, score: c.fromScore, icon: "trophy", title: `Challenge: beat ${c.fromScore}`, sub: `${GAME_NAMES[c.game] || "A Brain Game"}. Same puzzle for both of you.`, path: `/games/challenge/${c.code}` };
  } else if (app === "quran" || app === "study") {
    const id = "room_" + randomUUID().slice(0, 12);
    const state = newState(app, b, user);
    db.run("DELETE FROM sim_rooms WHERE updated_at < ?", new Date(Date.now() - 7 * 86400_000).toISOString());
    db.run("INSERT INTO sim_rooms (id, thread_id, app, state, v, created_by, created_at, updated_at) VALUES (?,?,?,?,1,?,?,?)", id, threadId, app, json(state), user.id, now(), now());
    file = app === "quran"
      ? { kind: "invite", app, room: id, icon: "quran", title: `${MODE_NAME[state.mode]}: ${surahName(state.surah)}`, sub: "Open the Qur'an room together.", path: `/room/${id}` }
      : { kind: "invite", app, room: id, icon: "book", title: state.topic ? `Study together: ${state.topic}` : "Study together", sub: `${state.mins}-minute focus timer for both of you.`, path: `/room/${id}` };
  } else if (app === "link") {
    const path = String(b.path || "");
    if (!/^\/[A-Za-z0-9/_\-.?=&%]{0,160}$/.test(path) || path.startsWith("//") || /^\/(admin|api)(\/|$)/.test(path)) throw new HttpError(400, "That page can't be shared.");
    file = { kind: "invite", app, icon: clip(b.icon, 12) || "link", title: clip(b.label, 60) || "Open this in Simrah", sub: "Tap to open it together.", path };
    text = clip(b.text, 200);
  } else throw new HttpError(400, "Choose what to do together.");
  return { message: await callHooks.sendMessage(user, threadId, text, file), room: file.room || null, code: file.code || null };
}

export function registerSimRooms(router, { requireUser }) {
  router.post("/api/messages/:id/invite", async (ctx) => { const user = requireUser(ctx); return invite(user, ctx.params.id, await readJson(ctx.req)); });
  router.get("/api/rooms/:rid", (ctx) => openRoom(requireUser(ctx), ctx.params.rid, ctx.url.searchParams.get("v") || 0));
  router.post("/api/rooms/:rid", async (ctx) => { const user = requireUser(ctx); return act(user, ctx.params.rid, await readJson(ctx.req, 4000)); });
}
