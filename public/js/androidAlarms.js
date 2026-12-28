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
  if (byFirebase()) return; // Firebase sends them instead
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
      const day = dayIn(place.zone, at), key = `${day.y}-${String(day.m).padStart(2, "0")}-${String(day.d).padStart(2, "0")}`;
      if (when > now + 1000) ring(B, BASE + n, when, `Time for ${names[id]}`, `It's ${names[id]} time. Tap "I've prayed" when you have.`, "/deen", prayerExtra(id, key));
      n++;
    }
  }
}

/** The prayer tick on the alarm itself. An older Android app has no buttons and takes the first five values only. */
const prayerExtra = (id, key) => JSON.stringify({ kind: "prayer", done: `/api/deen/prayed/${id}/${key}`, doneTitle: "Alhamdulillah", doneBody: "Ticked in My Deen. May Allah accept it.",
  actions: [{ action: "done", title: "I've prayed ✓" }, { action: "open", title: "Open My Deen" }] });
const ring = (B, id, at, title, body, path, extra) => (B.scheduleWith ? B.scheduleWith(id, at, title, body, path, extra || "") : B.schedule(id, at, title, body, path));

export const _test = { api: null };
const net = async () => _test.api || (await import("./api.js")).api;
const local = (k) => { try { return localStorage.getItem(k) || ""; } catch { return ""; } };
const byFirebase = () => local("simrah-android-fcm") === "1";
/** Reminders are on for this phone once the person has turned them on in the app. */
export const phoneAlarmsOn = () => { try { return inAndroidApp() && (byFirebase() || !!local("simrah-android-id")) && window.SimrahAndroid.canNotify(); } catch { return false; } };

const empty = () => { const B = window.SimrahAndroid; for (let i = 0; i < DAYS * 5; i++) B.cancel(BASE + i); for (let i = 0; i < MOST; i++) B.cancel(OTHERS + i); };
/** Puts this phone down for reminders. With Firebase in the app and its key on the server, the server sends them and the
 *  phone's own alarms are taken away, so nothing rings twice. Otherwise the phone rings by itself. */
export async function registerPhone(wait = 0) {
  const api = await net(), B = window.SimrahAndroid;
  let token = B.pushToken?.() || "";
  for (const end = Date.now() + wait; !token && B.pushToken && Date.now() < end;) { await new Promise((r) => setTimeout(r, 300)); token = B.pushToken() || ""; }
  if (token && (await api.post("/api/push/native", { platform: "android", kind: "fcm", token })).ready) {
    localStorage.setItem("simrah-android-fcm", "1"); localStorage.setItem("simrah-android-fcm-token", token); empty(); return "firebase";
  }
  const id = local("simrah-android-id") || Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
  localStorage.setItem("simrah-android-id", id); localStorage.removeItem("simrah-android-fcm");
  await api.post("/api/push/native", { platform: "android", token: id });
  return "phone";
}

/** Sets everything that is due in the next days on the phone itself, or keeps its Firebase address right. */
export async function syncAll() {
  if (!phoneAlarmsOn()) return 0;
  const api = await net(), r = await api.get("/api/push/upcoming", { quiet: true, noOffline: true });
  const B = window.SimrahAndroid, token = B.pushToken?.() || "";
  // The key was added or taken away in Administration, or Firebase gave the app a new token.
  if (byFirebase() ? !r.firebase || (token && token !== local("simrah-android-fcm-token")) : r.firebase && token) await registerPhone();
  if (byFirebase()) return 0;
  if (r.deen) syncAndroidAlarms(r.deen);
  for (let i = 0; i < MOST; i++) B.cancel(OTHERS + i);
  r.list.slice(0, MOST).forEach((n, i) => ring(B, OTHERS + i, n.at, n.title, n.body, n.path || "/", n.extra));
  return r.list.length;
}
/** Signing out: nothing of this person's rings on the phone afterwards. Call it while still signed in. */
export async function clearAlarms() {
  if (!inAndroidApp()) return;
  empty();
  const token = byFirebase() ? local("simrah-android-fcm-token") : "";
  try { for (const k of ["simrah-android-id", "simrah-android-fcm", "simrah-android-fcm-token"]) localStorage.removeItem(k); } catch { /* storage blocked */ }
  if (token) { await (await net()).post("/api/push/native", { platform: "android", kind: "fcm", token, off: true }).catch(() => {}); }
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
