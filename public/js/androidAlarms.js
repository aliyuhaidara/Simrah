// v3.6 Simrah for Android (the standalone app): prayer alarms that the phone rings itself.
// The app's web view has no web push, so the next 14 days of prayer times (worked out on the phone, as My Deen does)
// are handed to the app, which sets Android alarms. They are set again each time My Deen opens, and the app sets them
// again after a restart. Does nothing in the browser or the other apps.
import { prayerTimes, zoneOffset, dayIn, PRAYERS, FIVE } from "./deen/prayer.js";

const DAYS = 14, BASE = 1000;
export const inAndroidApp = () => !!(window.SimrahAndroid && typeof window.SimrahAndroid.schedule === "function");

/** `d` is the My Deen data (settings, subscribed). Sets, or clears, the prayer alarms. */
export function syncAndroidAlarms(d) {
  if (!inAndroidApp() || !d?.settings) return;
  const B = window.SimrahAndroid;
  // Firebase gives the app a new token now and then: tell the server, which sends to the newest.
  const tok = B.pushToken?.() || "";
  if (tok && localStorage.getItem("simrah-android-fcm") === "1" && localStorage.getItem("simrah-android-fcm-token") !== tok) {
    import("./api.js").then(({ api }) => api.post("/api/push/native", { platform: "android", kind: "fcm", token: tok })).then(() => localStorage.setItem("simrah-android-fcm-token", tok)).catch(() => {});
  }
  for (let i = 0; i < DAYS * 5; i++) B.cancel(BASE + i);
  const s = d.settings, place = s.place;
  if (localStorage.getItem("simrah-android-fcm") === "1") return; // Firebase sends them instead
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
