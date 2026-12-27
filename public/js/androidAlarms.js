// v3.6 Simrah for Android (the standalone app): prayer alarms that the phone rings itself.
// The app's web view has no web push, so the next 14 days of prayer times (worked out on the phone, as My Deen does)
// are handed to the app, which sets Android alarms. They are set again each time My Deen opens, and the app sets them
// again after a restart. Does nothing in the browser or the other apps.
// The other reminders (azkar, study sessions, reminders asked for in chat, My Faith) come from the server a week at a time
// (src/upcoming.js) and are set again whenever Simrah is opened, left, or a reminder changes.
import { prayerTimes, zoneOffset, dayIn, PRAYERS, FIVE } from "./deen/prayer.js";

const DAYS = 14, BASE = 1000, OTHERS = 2000, MOST = 160;
export const inAndroidApp = () => !!(window.SimrahAndroid && typeof window.SimrahAndroid.schedule === "function");

/** `d` is the My Deen data (settings, subscribed). Sets, or clears, the prayer alarms. */
export function syncAndroidAlarms(d) {
  if (!inAndroidApp() || !d?.settings) return;
  const B = window.SimrahAndroid;
  for (let i = 0; i < DAYS * 5; i++) B.cancel(BASE + i);
  const s = d.settings, place = s.place;
  if (!d.subscribed || s.notify?.prayers === false || !place || !isFinite(place.lat) || !B.canNotify()) return;
  const names = Object.fromEntries(PRAYERS.map((p) => [p.id, p.name]));
  const now = Date.now();
  let n = 0;
  for (let k = 0; k < DAYS; k++) {
    const at = new Date(now + k * 86400000);
    const offset = zoneOffset(place.zone, at);
    const times = prayerTimes(dayIn(place.zone, at), place.lat, place.lng, { method: s.method, asr: s.asr, adjust: s.adjust, offset });
    const midnightUtc = Date.UTC(dayIn(place.zone, at).y, dayIn(place.zone, at).m - 1, dayIn(place.zone, at).d) - offset * 60000;
    for (const id of FIVE) {
      const when = midnightUtc + Math.round(times[id] * 60000);
      if (when > now + 1000) B.schedule(BASE + n, when, `Time for ${names[id]}`, `It's ${names[id]} time. Open Simrah to pray.`, "/deen");
      n++;
    }
  }
}

/** Reminders are on for this phone once the person has turned them on in the app. */
export const phoneAlarmsOn = () => { try { return inAndroidApp() && !!localStorage.getItem("simrah-android-id") && window.SimrahAndroid.canNotify(); } catch { return false; } };

/** Sets everything that is due in the next days on the phone itself. */
export async function syncAll() {
  if (!phoneAlarmsOn()) return 0;
  const { api } = await import("./api.js"), r = await api.get("/api/push/upcoming", { quiet: true, noOffline: true });
  const B = window.SimrahAndroid; if (r.deen) syncAndroidAlarms(r.deen);
  for (let i = 0; i < MOST; i++) B.cancel(OTHERS + i);
  r.list.slice(0, MOST).forEach((n, i) => B.schedule(OTHERS + i, n.at, n.title, n.body, n.path || "/"));
  return r.list.length;
}
/** Signing out: nothing of this person's rings on the phone afterwards. */
export function clearAlarms() {
  if (!inAndroidApp()) return;
  for (let i = 0; i < DAYS * 5; i++) window.SimrahAndroid.cancel(BASE + i);
  for (let i = 0; i < MOST; i++) window.SimrahAndroid.cancel(OTHERS + i);
  try { localStorage.removeItem("simrah-android-id"); } catch { /* storage blocked */ }
}
let kept = false, last = 0;
/** Called on every page: keeps the phone's alarms right while Simrah is used. */
export function keepAlarms() {
  if (kept || !inAndroidApp()) return; kept = true;
  const go = (least) => { if (Date.now() - last < least) return; last = Date.now(); syncAll().catch(() => { last = 0; }); };
  document.addEventListener("visibilitychange", () => go(document.hidden ? 20_000 : 300_000));
  window.addEventListener("simrah:reminders", () => setTimeout(() => go(0), 400));
  go(0);
}
