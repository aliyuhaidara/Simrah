// v2.86 Voice and video calls in Messages. The sound and picture go directly between the two phones or computers
// (WebRTC, encrypted end to end by the browsers); the server only introduces them: it rings the other side, passes the
// connection details back and forth, and writes the call into the conversation ("📞 Voice call · 2:05", "Missed …").
//
//   GET  /api/calls/events          a live stream of call events for the signed-in person (Server-Sent Events)
//   GET  /api/calls/config          { on, ice: [...] } the STUN/TURN servers to connect through
//   POST /api/calls                 { threadId, media: "audio"|"video", offer } → { id }  (rings the other side)
//   GET  /api/calls/:id             a call still ringing (opened from a notification)
//   POST /api/calls/:id/answer      { answer } → { ice: caller's candidates so far }
//   POST /api/calls/:id/ice         { candidate }  passed to the other side
//   POST /api/calls/:id/media       { video, share }  my camera or screen went on or off
//   POST /api/calls/:id/decline | /end   { secs?, failed? }
//
// A conversation with the Simrah team rings every administrator; the first to answer takes the call.
// Calls live in memory: a server restart ends calls in progress (each side sees "Call ended").
import { randomUUID } from "node:crypto";
import { db } from "./db.js";
import { HttpError, readJson, securityHeaders } from "./http.js";
import { callHooks, messagesSettings } from "./messages.js";

const RING_MS = 45_000;
const calls = new Map();   // id → call
const streams = new Map(); // userId → Set of open responses
const recent = new Map();  // userId → times calls were started (a flood guard)

// v2.90.4 Every call event is numbered and kept for two minutes, so a phone whose live stream is cut or held back by a proxy
// (common on cPanel hosting and mobile networks) still gets the ring, the answer and the connection details by asking
// GET /api/calls/poll?after=<number>. The live stream and the polling give the same numbered events; a phone ignores repeats.
let seq = 1; // never 0, so "after=0" always means "first ask"
const queues = new Map(); // userId → [{ seq, event, data, t }]
function send(uid, event, data) {
  const item = { seq: ++seq, event, data, t: Date.now() };
  const q = queues.get(uid) || []; q.push(item);
  while (q.length && (q.length > 200 || item.t - q[0].t > 120_000)) q.shift();
  queues.set(uid, q);
  for (const res of streams.get(uid) || []) { try { res.write(`id: ${item.seq}\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`); } catch { /* closed */ } }
}
// v2.94 "something new in this conversation" goes to open screens only (never queued: the screen asks for the messages itself)
callHooks.live.signal = (uid, event, data) => { for (const res of streams.get(uid) || []) { try { res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); } catch { /* closed */ } } };
const online = (uid) => (streams.get(uid)?.size || 0) > 0;
/** Someone already in a call (ringing out, ringing in after answering elsewhere, or talking). */
const busy = (uid) => [...calls.values()].some((c) => c.state !== "ended" && (c.from === uid || c.answeredBy === uid));

export function iceServers() {
  const s = messagesSettings(), out = [];
  if (s.stun) out.push({ urls: s.stun.split(" ") });
  if (s.turn) out.push({ urls: s.turn.split(" "), username: s.turnUser || undefined, credential: s.turnPass || undefined });
  return out;
}

function ringOf(c) { return { id: c.id, thread: c.thread, media: c.media, from: { id: c.from, name: c.fromName, avatar: c.fromAvatar || null }, offer: c.offer, team: c.team }; }

/** Ends a call once: tells both sides and writes it into the conversation (by the caller, so it reads from them). */
async function finish(c, outcome, by = null, secs = 0) {
  if (c.state === "ended") return;
  const was = c.state; c.state = "ended"; clearTimeout(c.timer); clearInterval(c.pushTimer);
  const out = outcome === "done" && was !== "active" ? (c.declinedAll ? "declined" : "missed") : outcome;
  const peers = new Set([c.from, ...(c.answeredBy ? [c.answeredBy] : c.to)]);
  for (const uid of peers) if (uid !== by) send(uid, "ended", { id: c.id, outcome: out });
  setTimeout(() => calls.delete(c.id), 60_000);
  // the ringing notification on the phones is replaced, so it doesn't keep ringing after the call is over
  if (was !== "active") import("./inbox.js").then(({ pushTo }) => { for (const uid of c.to) pushTo(uid, { title: out === "missed" ? `Missed ${c.media === "video" ? "video" : "voice"} call` : "Call ended", body: out === "missed" ? `From ${c.fromName}` : "", url: `/messages/${c.thread}`, tag: `call-${c.id.slice(5, 13)}`, silent: true, closeAfter: out === "missed" ? 0 : 3 }, { ttl: 300 }).catch(() => {}); }).catch(() => {});
  const caller = db.get("SELECT id, name, email, role FROM users WHERE id=?", c.from);
  const talked = out === "done" ? Math.max(0, Math.min(6 * 3600, Math.round(secs || (c.answeredAt ? (Date.now() - c.answeredAt) / 1000 : 0)))) : 0;
  if (caller) { try { await callHooks.sendMessage(caller, c.thread, "", { kind: "call", media: c.media, secs: talked, outcome: out }); } catch { /* the conversation may be gone */ } }
}

export function registerCalls(router, { requireUser }) {
  const mine = (ctx) => {
    const user = requireUser(ctx), c = calls.get(ctx.params.id);
    if (!c || c.state === "ended") throw new HttpError(404, "This call has ended.");
    const party = c.from === user.id || c.answeredBy === user.id || (!c.answeredBy && c.to.includes(user.id));
    if (!party) throw new HttpError(404, "This call has ended.");
    return { user, c };
  };
  const allowed = () => { const s = messagesSettings(); if (!s.on || !s.calls) throw new HttpError(403, "Calls are switched off by the administrator."); };

  router.get("/api/calls/config", (ctx) => { requireUser(ctx); const s = messagesSettings(); return { on: !!(s.on && s.calls), ice: iceServers(), relay: !!s.turn }; });

  router.get("/api/calls/events", (ctx) => {
    const user = requireUser(ctx);
    ctx.res.writeHead(200, { ...securityHeaders(ctx.req), "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" });
    ctx.res.write("retry: 3000\n\n");
    if (!streams.has(user.id)) streams.set(user.id, new Set());
    streams.get(user.id).add(ctx.res);
    // a call that started ringing before this page connected (the app was just opened from the notification)
    for (const c of calls.values()) if (c.state === "ringing" && c.to.includes(user.id) && !c.declined.has(user.id)) send(user.id, "ring", ringOf(c));
    // a real event (not a comment) every 15 s, so the page can tell the live stream is alive and otherwise falls back to polling
    const ping = setInterval(() => { try { ctx.res.write(`event: hb\ndata: ${seq}\n\n`); } catch { /* closed */ } }, 15_000);
    ctx.res.write(`event: hb\ndata: ${seq}\n\n`);
    const bye = () => { clearInterval(ping); streams.get(user.id)?.delete(ctx.res); if (!streams.get(user.id)?.size) streams.delete(user.id); };
    ctx.req.on("close", bye); ctx.res.on("error", bye);
  });

  // the same events without the live stream: { seq, events: [{ seq, event, data }] } for everything after `after`
  router.get("/api/calls/poll", (ctx) => {
    const user = requireUser(ctx), after = Number(ctx.url.searchParams.get("after")) || 0;
    if (!after) { // first ask: only what is happening now (calls still ringing), not history
      const events = [];
      for (const c of calls.values()) if (c.state === "ringing" && c.to.includes(user.id) && !c.declined.has(user.id)) events.push({ seq: 0, event: "ring", data: ringOf(c) });
      return { seq, events };
    }
    const events = (queues.get(user.id) || []).filter((x) => x.seq > after).map(({ seq: n, event, data }) => ({ seq: n, event, data }));
    return { seq, events };
  });

  router.post("/api/calls", async (ctx) => {
    const user = requireUser(ctx); allowed();
    const b = await readJson(ctx.req, 200_000);
    const { TEAM, threadOf, canSee, otherOf, blocked, nameOf, isAdmin } = callHooks;
    const t = threadOf(String(b.threadId || ""));
    if (!canSee(user, t)) throw new HttpError(404, "That conversation wasn't found.");
    const offer = b.offer && typeof b.offer === "object" && b.offer.type === "offer" && typeof b.offer.sdp === "string" && b.offer.sdp.length < 150_000 ? { type: "offer", sdp: b.offer.sdp } : null;
    if (!offer) throw new HttpError(400, "The call couldn't be set up on this device.");
    if (callHooks.isGroup(t)) throw new HttpError(400, "Start a group call from the group itself.");
    const other = otherOf(user, t);
    const to = other === TEAM ? db.all("SELECT id FROM users WHERE role='admin' AND COALESCE(suspended,0)=0 AND id<>?", user.id).map((r) => r.id) : [other];
    if (!to.length) throw new HttpError(409, "There's nobody to call right now.");
    if (other !== TEAM && !isAdmin(user) && blocked(user.id, other)) throw new HttpError(403, "You can't call this person.");
    const times = (recent.get(user.id) || []).filter((x) => Date.now() - x < 10 * 60_000);
    if (times.length >= 12) throw new HttpError(429, "You've started a lot of calls. Wait a few minutes.");
    times.push(Date.now()); recent.set(user.id, times);
    if (busy(user.id)) throw new HttpError(409, "You're already in a call.");
    if (to.length === 1 && busy(to[0])) throw new HttpError(409, `${nameOf(to[0])} is on another call. Try again soon.`);
    const media = b.media === "video" ? "video" : "audio";
    const c = { id: "call_" + randomUUID(), thread: t.id, media, from: user.id, fromName: t.b === TEAM && user.id !== t.a ? "Simrah team" : user.name || "Someone", fromAvatar: callHooks.avatarOf(user.id), team: t.b === TEAM, to: to.filter((u) => !busy(u)), declined: new Set(), state: "ringing", offer, callerIce: [], created: Date.now() };
    if (!c.to.length) throw new HttpError(409, "Everyone on the Simrah team is on another call. Try again soon.");
    calls.set(c.id, c);
    for (const uid of c.to) send(uid, "ring", ringOf(c));
    c.timer = setTimeout(() => finish(c, "missed"), RING_MS);
    // v2.89 a phone with the app closed (or in the background) rings through a notification: sent to every device whether or not
    // the app looks open (an app in the background keeps a dead connection for a while), short-lived (a call that is over must
    // not arrive an hour later), at high urgency, and repeated while it rings so it keeps alerting like a call.
    const ringPush = async () => {
      const { pushTo } = await import("./inbox.js");
      for (const uid of c.to) if (!c.declined.has(uid)) pushTo(uid, { title: `${media === "video" ? "📹 Video" : "📞 Voice"} call from ${c.fromName}`, body: "Tap to answer", url: `/messages/${t.id}?call=${c.id}`, tag: `call-${c.id.slice(5, 13)}`, requireInteraction: true, vibrate: [500, 250, 500, 250, 500, 250, 500], actions: [{ action: "answer", title: "Answer" }, { action: "decline", title: "Decline" }], decline: `/api/calls/${c.id}/decline` }, { ttl: 45, urgency: "high" }).catch(() => {});
    };
    ringPush();
    c.pushTimer = setInterval(() => { if (c.state !== "ringing") return clearInterval(c.pushTimer); ringPush(); }, 11_000);
    return { id: c.id, ringing: c.to.length, reachable: c.to.some(online) };
  });

  router.get("/api/calls/:id", (ctx) => { const { user, c } = mine(ctx); return { ...ringOf(c), state: c.state, mine: c.from === user.id }; });

  router.post("/api/calls/:id/answer", async (ctx) => {
    const { user, c } = mine(ctx); const b = await readJson(ctx.req, 200_000);
    if (c.from === user.id) throw new HttpError(400, "You started this call.");
    if (c.state !== "ringing") throw new HttpError(409, "Someone else answered this call.");
    const answer = b.answer && b.answer.type === "answer" && typeof b.answer.sdp === "string" && b.answer.sdp.length < 150_000 ? { type: "answer", sdp: b.answer.sdp } : null;
    if (!answer) throw new HttpError(400, "The call couldn't be answered on this device.");
    c.state = "active"; c.answeredBy = user.id; c.answeredAt = Date.now(); clearTimeout(c.timer); clearInterval(c.pushTimer);
    import("./inbox.js").then(({ pushTo }) => { for (const uid of c.to) pushTo(uid, { title: "Call answered", body: "", url: `/messages/${c.thread}`, tag: `call-${c.id.slice(5, 13)}`, silent: true, closeAfter: 2 }, { ttl: 60 }).catch(() => {}); }).catch(() => {});
    send(c.from, "answered", { id: c.id, answer, by: { id: user.id, name: c.team && user.role === "admin" ? `${user.name || "Simrah team"} (Simrah team)` : user.name || "Someone" } });
    for (const uid of c.to) if (uid !== user.id) send(uid, "taken", { id: c.id });
    for (const x of c.calleeIce || []) if (x.uid === user.id) send(c.from, "ice", { id: c.id, candidate: x.cand });
    c.calleeIce = [];
    send(user.id, "taken", { id: c.id, here: true }); // the same person's other tabs and devices stop ringing
    return { ice: c.callerIce.splice(0) };
  });

  router.post("/api/calls/:id/ice", async (ctx) => {
    const { user, c } = mine(ctx); const b = await readJson(ctx.req, 20_000);
    const cand = b.candidate && typeof b.candidate.candidate === "string" && b.candidate.candidate.length < 2000 ? { candidate: b.candidate.candidate, sdpMid: b.candidate.sdpMid ?? null, sdpMLineIndex: b.candidate.sdpMLineIndex ?? null } : null;
    if (!cand) return { ok: true };
    if (user.id === c.from) { if (c.answeredBy) send(c.answeredBy, "ice", { id: c.id, candidate: cand }); else if (c.callerIce.length < 60) c.callerIce.push(cand); }
    else if (user.id === c.answeredBy) send(c.from, "ice", { id: c.id, candidate: cand });
    // v2.90.4 the answering phone starts sending its connection details a moment before the server has recorded the answer:
    // those were being thrown away, which is what stopped many calls from connecting. They are kept and passed on with the answer.
    else if (c.state === "ringing" && c.to.includes(user.id) && (c.calleeIce ||= []).length < 80) c.calleeIce.push({ uid: user.id, cand });
    return { ok: true };
  });

  /** v2.95 a camera or shared screen went on or off during the call: the other side changes its screen to match. */
  router.post("/api/calls/:id/media", async (ctx) => {
    const { user, c } = mine(ctx); const b = await readJson(ctx.req, 2000), to = user.id === c.from ? c.answeredBy : user.id === c.answeredBy ? c.from : null;
    if (b.video) c.media = "video"; // written into the conversation as a video call
    if (to) send(to, "media", { id: c.id, video: !!b.video, share: !!b.share });
    return { ok: true };
  });

  router.post("/api/calls/:id/decline", async (ctx) => {
    const { user, c } = mine(ctx);
    if (c.from === user.id) { await finish(c, "missed", user.id); return { ok: true }; }
    c.declined.add(user.id);
    send(user.id, "taken", { id: c.id, here: true });
    if (c.to.every((u) => c.declined.has(u))) { c.declinedAll = true; await finish(c, "declined", user.id); }
    return { ok: true };
  });

  router.post("/api/calls/:id/end", async (ctx) => {
    const { user, c } = mine(ctx); const b = await readJson(ctx.req, 2000).catch(() => ({}));
    await finish(c, b.failed ? "failed" : c.state === "active" ? "done" : "missed", user.id, Number(b.secs) || 0);
    return { ok: true };
  });
}

/** For tests: forget every call. */
export const _calls = { calls, streams, expire: (id) => finish(calls.get(id), "missed"), reset: () => { for (const c of calls.values()) clearTimeout(c.timer); calls.clear(); } };
