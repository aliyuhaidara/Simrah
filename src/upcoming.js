// v3.6 What is about to come, for a phone that rings by itself. The standalone Android app has no web push, so it asks for
// the next week of reminders whenever Simrah is open and sets them as the phone's own alarms (public/js/androidAlarms.js).
// The times and words are the ones the server would have sent: azkar, Friday's al-Kahf, Ramadan, study sessions, reminders
// asked for in chat, and My Faith. Prayer times themselves are worked out on the phone, for two weeks.
//
//   GET /api/push/upcoming   → { list: [{ at, title, body, path, extra }], deen: { settings, subscribed } | null, firebase }   firebase: the server sends them itself
import { db, parse } from "./db.js";
import { featureOn } from "./control.js";
import { fcmReady, phoneExtra } from "./notify/fcm.js";
import { polishPush } from "./notify/pushStyle.js";
import { dueNotices, readDeen } from "./deen.js";
import { canFaith, dueReminders as faithDue, settingsOf as faithSettings } from "./faith.js";
import { readNotify, reminderContent } from "./reminders.js";
import { readProfile } from "./engine/profile.js";
import { nextRun } from "./simrahNext.js";
import { zoneOf } from "./timetable.js";

const MIN = 60_000, DAY = 86_400_000, STEP = 10, MOST = 160;
const inIslam = (user) => { const r = readProfile(user).religion; return r !== "christianity" && (!!user.deen || r === "islam"); };

/** Every notice of My Deen in the days ahead, each at its own minute. Prayers are left to the phone, and "you missed" to push. */
function deenAhead(user, from, days) {
  const out = new Map(), start = Math.ceil(from / MIN) * MIN, end = from + days * DAY;
  for (let t = start; t < end; t += STEP * MIN) {
    for (const n of dueNotices(user, new Date(t + (STEP - 1) * MIN), STEP)) {
      const key = `${n.day}:${n.kind}`; if (/^[pm]-/.test(n.kind) || out.has(key)) continue;
      let at = t; for (let m = 0; m < STEP; m++) if (dueNotices(user, new Date(t + m * MIN), 1).some((x) => x.kind === n.kind && x.day === n.day)) { at = t + m * MIN; break; }
      out.set(key, { at, title: n.title, body: n.body, path: n.url, src: { ...n, tag: `deen-${n.kind}` } });
    }
  }
  return [...out.values()];
}
function studyAhead(user, from, days) {
  const prefs = readNotify(user); if (!prefs.push) return [];
  return db.all("SELECT * FROM study_slots WHERE user_id=? LIMIT 80", user.id).flatMap((slot) => {
    const first = nextRun(slot.start, [slot.day], zoneOf(user), new Date(from + prefs.lead * MIN)); if (!first) return [];
    const at = first.getTime() - prefs.lead * MIN; if (at > from + days * DAY) return [];
    const m = reminderContent(user, { ...slot, lead: prefs.lead }); return [{ at, title: m.title, body: m.body, path: m.url }];
  });
}
function askedAhead(user, from, days) {
  const end = from + days * DAY, out = [];
  let rows = []; try { rows = db.all("SELECT * FROM next_routines WHERE user_id=? AND active=1 AND next_at<=? LIMIT 60", user.id, new Date(end).toISOString()); } catch { /* nobody has asked for one yet */ }
  for (const r of rows) for (let at = Date.parse(r.next_at), i = 0; at <= end && i < 8; i++) {
    if (at > from) out.push({ at, title: "Reminder", body: String(r.text).slice(0, 240), path: "/chat" });
    const n = r.once_at ? null : nextRun(r.time, parse(r.days, []), r.tz || "Africa/Lagos", new Date(at + MIN)); if (!n) break; at = n.getTime();
  }
  return out;
}
function faithAhead(user, from, days) {
  if (!canFaith(user) || !featureOn("myFaith", user) || !db.get("SELECT 1 FROM faith_users WHERE user_id=?", user.id)) return [];
  const s = faithSettings(user), all = [0, 1, 2, 3, 4, 5, 6], out = [];
  for (const k of ["morning", "noon", "night"]) if (s.remind?.[k]?.on) for (let d = 0, t = from; d < days; d++) { const at = nextRun(s.remind[k].at, all, s.zone, new Date(t)); if (!at || at.getTime() > from + days * DAY) break;
    const n = faithDue(user, new Date(at.getTime() + 1000)).find((x) => x.kind === k); if (n) out.push({ at: at.getTime(), title: n.title, body: n.body, path: n.url }); t = at.getTime() + MIN; }
  return out;
}

export function upcoming(user, { from = Date.now(), days = 7 } = {}) {
  const muslim = featureOn("myDeen", user) && inIslam(user), list = [];
  for (const part of [() => (muslim ? deenAhead(user, from, days) : []), () => studyAhead(user, from, days), () => askedAhead(user, from, days), () => faithAhead(user, from, days)]) try { list.push(...part()); } catch (e) { console.warn("[upcoming]", e.message); }
  // Each one carries its portrait kind and buttons, so a phone ringing by itself looks like one the server rang.
  const dressed = list.filter((x) => x.at > from).sort((a, b) => a.at - b.at).slice(0, MOST)
    .map(({ src, ...x }) => ({ ...x, extra: phoneExtra(polishPush(src || { title: x.title, body: x.body, url: x.path })) }));
  return { list: dressed, deen: muslim ? { settings: readDeen(user), subscribed: 1 } : null };
}
export function registerUpcoming(router, { requireUser }) {
  router.get("/api/push/upcoming", (ctx) => ({ ...upcoming(db.get("SELECT * FROM users WHERE id=?", requireUser(ctx).id)), firebase: fcmReady() }));
}
