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
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    const ios = /iphone|ipad/i.test(navigator.userAgent);
    throw new Error(ios ? "On iPhone, first add the app to your Home Screen (Share → Add to Home Screen), then open it from there and turn this on." : "This browser can't show notifications. Try Chrome, or use email reminders.");
  }
  if (!pushKey) throw new Error("Notifications aren't set up on the server yet. Please try again later.");
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("Notifications are blocked for this site. Allow them in your browser settings, then try again.");
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(pushKey) });
  return api.post("/api/push/subscribe", sub.toJSON());
}
