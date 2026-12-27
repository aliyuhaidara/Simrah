// v2.90.4 Reminders you ask Simrah for ("remind me at 7 to call my wife") now ring.
// - they reach every phone the person has subscribed, even when "phone notifications" was never switched on in settings
//   (they asked for this reminder, so it is delivered);
// - the push repeats every 12 seconds for about 90 seconds, at high urgency with vibration, until it is stopped;
// - an open app shows a full-screen alarm with a tone (public/js/reminderRing.js), with Stop and Snooze 10 min.
import { randomUUID } from "node:crypto";
import { db, now } from "./db.js";
import { sendPush } from "./notify/webpush.js";

const rings = new Map(); // id -> { id, userId, text, at, timer, stopped }
const RING_MS = 90_000, EVERY_MS = 12_000;

const subsOf = (userId) => db.all("SELECT * FROM push_subs WHERE user_id=?", userId);

async function pushRing(r, last) {
  for (const s of subsOf(r.userId)) {
    try {
      const out = await sendPush(s, { title: "⏰ Reminder", body: r.text, url: `/chat?ring=${r.id}`, tag: `ring-${r.id.slice(5, 13)}`, kind: "study", requireInteraction: true, vibrate: [400, 200, 400, 200, 400, 200, 600],
        actions: [{ action: "done", title: "Stop" }, { action: "open", title: "Open" }], done: `/api/chat/reminders/ring/${r.id}/stop`, doneMsg: { title: "Reminder stopped", body: r.text } }, { ttl: 60, urgency: "high" });
      if (out === "gone") db.run("DELETE FROM push_subs WHERE endpoint=?", s.endpoint);
    } catch { /* one phone failing must not stop the others */ }
  }
  if (last) rings.delete(r.id);
}

/** Starts ringing for a reminder that is due. Returns the ring id. */
export function startRing(userId, text) {
  const r = { id: "ring_" + randomUUID(), userId, text: String(text).slice(0, 140), at: Date.now(), stopped: false };
  rings.set(r.id, r);
  const t0 = Date.now();
  pushRing(r, false);
  r.timer = setInterval(() => {
    if (r.stopped || Date.now() - t0 > RING_MS) { clearInterval(r.timer); rings.delete(r.id); return; }
    pushRing(r, false);
  }, EVERY_MS);
  r.timer.unref?.();
  return r.id;
}

export const activeRings = (userId) => [...rings.values()].filter((r) => r.userId === userId && !r.stopped && Date.now() - r.at < RING_MS).map((r) => ({ id: r.id, text: r.text, at: r.at }));

export function stopRing(userId, id) {
  const r = rings.get(id);
  if (!r || r.userId !== userId) return false;
  r.stopped = true; clearInterval(r.timer); rings.delete(id);
  return true;
}

/** Stops the ring and sets the same reminder again after `minutes`. */
export async function snoozeRing(user, id, minutes = 10) {
  const r = rings.get(id);
  if (!r || r.userId !== user.id) return null;
  const text = r.text;
  stopRing(user.id, id);
  const N = await import("./simrahNext.js");
  const at = new Date(Date.now() + Math.max(1, Math.min(120, minutes)) * 60_000).toISOString();
  return N.routineAdd(user, { text, at, source: "chat" }, { tz: "Africa/Lagos" });
}
void now;
