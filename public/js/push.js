import { api } from "./api.js";
import { nativePushToken, shell } from "./native.js";

// Turning on push notifications for this device: study reminders (Timetable) and the azkar reminders (My Deen).
function b64ToBytes(s) {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Asks the browser for permission and registers this device for reminders. */
export async function enablePush(pushKey) {
  // v1.41 the iPhone app: Apple's push service instead of web push (Apple's web view has none).
  if (shell === "ios") {
    await api.post("/api/push/native", { platform: "ios", token: await nativePushToken() });
    return api.get("/api/timetable");
  }
  // v3.6 the standalone Android app: no web push in its web view; alarms are set on the phone itself (androidAlarms.js).
  if (window.SimrahAndroid?.schedule) {
    if (!window.SimrahAndroid.canNotify()) throw new Error("Notifications are off for Simrah. Open Android Settings → Apps → Simrah → Notifications, allow them, then try again.");
    // With Firebase the app has a token and the server sends the reminders; without it the app rings the prayer alarms itself.
    let fcm = ""; for (let i = 0; i < 20 && !fcm; i++) { fcm = window.SimrahAndroid.pushToken?.() || ""; if (!fcm) await new Promise((r) => setTimeout(r, 300)); }
    if (fcm) {
      await api.post("/api/push/native", { platform: "android", kind: "fcm", token: fcm });
      localStorage.setItem("simrah-android-fcm", "1"); localStorage.setItem("simrah-android-fcm-token", fcm);
    } else {
      const id = localStorage.getItem("simrah-android-id") || Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
      localStorage.setItem("simrah-android-id", id);
      localStorage.removeItem("simrah-android-fcm");
      await api.post("/api/push/native", { platform: "android", token: id });
    }
    return api.get("/api/timetable");
  }
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    const ios = /iphone|ipad/i.test(navigator.userAgent);
    throw new Error(ios ? "On iPhone, first add the app to your Home Screen (Share → Add to Home Screen), then open it from there and turn this on." : "This browser can't show notifications. Try Chrome, or use email reminders.");
  }
  if (!pushKey) throw new Error("Notifications aren't set up on the server yet. Please try again later.");
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("Notifications are blocked for this site. Allow them in your browser settings, then try again.");
  const reg = await navigator.serviceWorker.ready;
  // v2.89.1 a stale registration (made with another key, or half-broken) makes Chrome answer "push service error".
  // Drop it and register fresh, once more if the first try fails, before giving the person a plain explanation.
  const key = b64ToBytes(pushKey);
  const same = (sub) => { const k = sub?.options?.applicationServerKey; if (!k) return true; const a = new Uint8Array(k); return a.length === key.length && a.every((v, i) => v === key[i]); };
  let sub = await reg.pushManager.getSubscription();
  if (sub && !same(sub)) { await sub.unsubscribe().catch(() => {}); sub = null; }
  if (!sub) {
    for (let attempt = 0; !sub; attempt++) {
      try { sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); }
      catch (e) {
        const old = await reg.pushManager.getSubscription().catch(() => null); if (old) await old.unsubscribe().catch(() => {});
        if (attempt >= 1) throw new Error(/push service|registration failed/i.test(e.message) ? "This phone couldn't reach Google's notification service. Check that data or Wi-Fi is on (no VPN or data saver), that Google Play services is up to date, and that Chrome isn't restricted in battery settings. Then tap the button again." : e.message);
        await new Promise((r) => setTimeout(r, 1200));
      }
    }
  }
  return api.post("/api/push/subscribe", sub.toJSON());
}
