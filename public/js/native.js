// v1.41 Running inside the phone apps from Google Play and the App Store.
//   Android: a Trusted Web Activity, which is Chrome showing this site full screen, so web push, offline and the mic work as
//            they do in Chrome. The app opens /?source=twa; links it opens carry source=twa too.
//   iPhone:  a Capacitor app that shows this site in Apple's web view, with Capacitor's bridge on window.Capacitor. Apple's
//            web view has no web push and no speech recognition, so notifications go through Apple's push service and the
//            mic through the app's own SimrahSpeech plugin (listen.js).
// The page tells the server which app it is in (X-Simrah-Shell, see api.js), so the stores' rule about selling plans can
// be kept (Administration → Phone apps).

const cap = window.Capacitor;
const KEY = "simrah-shell";

export const shell = (() => {
  if (cap?.isNativePlatform?.() && cap.getPlatform?.() === "ios") return "ios";
  const fromApp = new URLSearchParams(location.search).get("source") === "twa" || document.referrer.startsWith("android-app://");
  // Chrome shares this site's storage between the app and the browser, so the mark lives in this tab's session only.
  try {
    if (fromApp) sessionStorage.setItem(KEY, "android");
    return sessionStorage.getItem(KEY) || "";
  } catch { return fromApp ? "android" : ""; }
})();

if (shell) document.documentElement.classList.add("in-app", `in-${shell}-app`);

/** Whether plans can be bought here: always on the website; in an app only when the administrator allowed it. */
export const sellsHere = (config) => !shell || !!(shell === "ios" ? config?.apps?.sellInIos : config?.apps?.sellInAndroid);

/* ---------- iPhone ---------- */

const plugin = (name) => (shell === "ios" && cap?.isPluginAvailable?.(name) ? cap.registerPlugin(name) : null);
const PUSH_ON = "simrah-ios-push";

/** True once this iPhone has registered for notifications (Notification.permission doesn't exist in the app). */
export const nativePushOn = () => { try { return shell === "ios" && localStorage.getItem(PUSH_ON) === "1"; } catch { return false; } };

/** Asks for permission, registers with Apple's push service and returns the token. */
export async function nativePushToken() {
  const Push = plugin("PushNotifications");
  if (!Push) throw new Error("Notifications aren't available in this version of the app. Update Simrah from the App Store.");
  let perm = await Push.checkPermissions();
  if (perm.receive !== "granted" && perm.receive !== "denied") perm = await Push.requestPermissions();
  if (perm.receive !== "granted") throw new Error("Notifications are off for Simrah. Open Settings → Simrah → Notifications, allow them, then try again.");
  const token = await new Promise((ok, fail) => {
    const subs = [];
    const done = () => { clearTimeout(timer); subs.forEach((s) => Promise.resolve(s).then((x) => x?.remove?.())); };
    const timer = setTimeout(() => { done(); fail(new Error("Apple didn't answer. Check the internet and try again.")); }, 20000);
    subs.push(Push.addListener("registration", (t) => { done(); ok(t.value); }));
    subs.push(Push.addListener("registrationError", () => { done(); fail(new Error("This iPhone couldn't register for notifications. Try again in a minute.")); }));
    Push.register().catch((e) => { done(); fail(e); });
  });
  try { localStorage.setItem(PUSH_ON, "1"); } catch { /* private mode */ }
  return token;
}

/** Notification taps and shared links open the right page inside the app. `go` is main.js's navigate. */
let started = false;
export function startNative(go) {
  if (shell !== "ios" || started) return;
  started = true;
  const open = (href) => {
    try {
      const u = new URL(href, location.origin);
      if (u.origin === location.origin) go(u.pathname + u.search + u.hash);
    } catch { /* not a link */ }
  };
  plugin("PushNotifications")?.addListener("pushNotificationActionPerformed", (a) => open(a?.notification?.data?.url || "/"));
  plugin("App")?.addListener("appUrlOpen", (e) => open(e?.url));
  // A notification that arrives while the app is open still shows; the page's own inbox picks it up too.
}
