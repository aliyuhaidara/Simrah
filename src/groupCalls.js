// v2.94 Group calls in Simchat: voice or video for up to eight people in a group. Each phone connects straight to every
// other (WebRTC, encrypted between the browsers); the server only introduces them, and who is in a call lives in memory.
//   POST /api/messages/:id/groupcall/join   { media }          → { me, peers, ice, seq }  (starts the call when there isn't one)
//   GET  /api/messages/:id/groupcall?after= → { on, peers, events, seq }   (asked every second; it also says "I'm still here")
//   POST /api/messages/:id/groupcall/signal { to, kind, data }     POST /api/messages/:id/groupcall/leave
import { db } from "./db.js";
import { HttpError, readJson } from "./http.js";
import { iceServers } from "./calls.js";
import { callHooks, flagsOf, isGroup, memberOf, membersOf, messagesSettings, rulesOf, sendMessage, signal } from "./messages.js";

export const CALL_MAX = 8;
const rooms = new Map(); // threadId → { media, by, at, seq, peers: Map(userId → { name, avatar, seen, mic, cam, events }) }
const pub = (r, not) => [...r.peers].filter(([id]) => id !== not).map(([id, p]) => ({ id, name: p.name, avatar: p.avatar, mic: p.mic, cam: p.cam }));
callHooks.groupCall = (id) => { sweep(id); const r = rooms.get(id); return r ? { media: r.media, n: r.peers.size, since: r.at } : null; };
function sweep(id) { const r = rooms.get(id); if (!r) return; for (const [uid, p] of r.peers) if (Date.now() - p.seen > 20_000) r.peers.delete(uid); if (!r.peers.size) end(id, r); }
function end(id, r) {
  rooms.delete(id); const by = db.get("SELECT id, name, email, role FROM users WHERE id=?", r.by), t = callHooks.threadOf(id);
  if (by && t && memberOf(id, r.by)) sendMessage(by, id, "", { kind: "call", media: r.media, secs: Math.min(6 * 3600, Math.round((Date.now() - r.at) / 1000)), outcome: "done" }, { free: true }).catch(() => {});
}
export function registerGroupCalls(router, { requireUser }) {
  const mine = (ctx) => { const user = requireUser(ctx), t = callHooks.threadOf(ctx.params.id); if (!callHooks.canSee(user, t) || !isGroup(t)) throw new HttpError(404, "That group wasn't found."); sweep(t.id); return { user, t, r: rooms.get(t.id) }; };
  router.post("/api/messages/:id/groupcall/join", async (ctx) => {
    let { user, t, r } = mine(ctx); const s = messagesSettings(), b = await readJson(ctx.req); if (!s.on || !s.calls) throw new HttpError(403, "Calls are switched off by the administrator.");
    if (rulesOf(t).channel) throw new HttpError(400, "Channels don't have calls.");
    r = rooms.get(t.id); const fresh = !r; if (fresh) { r = { media: b.media === "video" ? "video" : "audio", by: user.id, at: Date.now(), seq: 0, peers: new Map() }; rooms.set(t.id, r); }
    if (!r.peers.has(user.id) && r.peers.size >= CALL_MAX) throw new HttpError(409, `This call is full (${CALL_MAX} people).`);
    r.peers.delete(user.id); const peers = pub(r); for (const p of r.peers.values()) p.events.push({ seq: ++r.seq, from: user.id, kind: "hello" }); // someone who comes back after a drop starts afresh
    r.peers.set(user.id, { name: user.name || "Someone", avatar: callHooks.avatarOf(user.id), seen: Date.now(), mic: true, cam: b.media === "video", events: [] });
    if (fresh) { signal(t, user.id); import("./inbox.js").then(async ({ notifyUser }) => { for (const m of membersOf(t.id)) { const f = flagsOf(m.id, t.id); if (m.id !== user.id && !(f.muted && f.muted > new Date().toISOString())) await notifyUser(m.id, { kind: "message", title: `📞 ${t.title}`, body: `${user.name || "Someone"} started a group ${r.media === "video" ? "video" : "voice"} call. Tap to join.`, url: `/messages/${t.id}` }); } }).catch(() => {}); }
    return { me: user.id, peers, media: r.media, ice: iceServers(), seq: r.seq };
  });
  router.get("/api/messages/:id/groupcall", (ctx) => { const { user, r } = mine(ctx), p = r?.peers.get(user.id), after = Number(ctx.url.searchParams.get("after")) || 0; if (!r) return { on: false, peers: [], events: [], seq: 0 }; if (p) { p.seen = Date.now(); p.events = p.events.filter((e) => e.seq > after); } return { on: true, in: !!p, media: r.media, peers: pub(r, user.id), events: p?.events || [], seq: r.seq }; });
  router.post("/api/messages/:id/groupcall/signal", async (ctx) => {
    const { user, r } = mine(ctx), b = await readJson(ctx.req, 200_000), me = r?.peers.get(user.id); if (!me) throw new HttpError(404, "This call has ended.");
    if (b.kind === "state") { me.mic = b.data?.mic !== false; me.cam = !!b.data?.cam; return { ok: true }; }
    const to = r.peers.get(String(b.to || "")); if (!to) return { ok: false }; if (!["offer", "answer", "ice"].includes(b.kind) || JSON.stringify(b.data || null).length > 150_000) throw new HttpError(400, "That can't be sent.");
    if (to.events.length < 600) to.events.push({ seq: ++r.seq, from: user.id, kind: b.kind, data: b.data }); return { ok: true };
  });
  router.post("/api/messages/:id/groupcall/leave", (ctx) => { const { user, t, r } = mine(ctx); if (r?.peers.delete(user.id) && !r.peers.size) end(t.id, r); return { ok: true }; });
}
