// "Get the app": installs the web app on Android/desktop (one tap) and shows the steps on iPhone/iPad.
import { h, icon, modal, toast } from "./ui.js";
import { state } from "./main.js";

let deferred = null;
const waiters = new Set();
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferred = e;
  document.documentElement.classList.add("can-install");
  for (const ok of waiters) ok(e);
  waiters.clear();
});
/** Waits up to `ms` for Chrome's install prompt (it can arrive a moment after the page opens). */
const waitForPrompt = (ms) => deferred ? Promise.resolve(deferred) : new Promise((ok) => { waiters.add(ok); setTimeout(() => { waiters.delete(ok); ok(null); }, ms); });

/** WhatsApp, Facebook, Instagram and other apps open links in their own browser, which can't install apps. */
export const inAppBrowser = () => /\bwv\b|FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Snapchat|Twitter|Line\//i.test(navigator.userAgent);
/** Opens this site's install page in Chrome (Android), straight from an in-app browser. */
export function openInChrome(path = "/install?get=1") {
  const fallback = encodeURIComponent(location.origin + path);
  location.href = `intent://${location.host}${path}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${fallback};end`;
}
window.addEventListener("appinstalled", () => {
  deferred = null;
  document.documentElement.classList.remove("can-install");
  toast("Installed! Open Simrah from your home screen.");
});

export const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
export const platform = () => {
  const ua = navigator.userAgent;
  if (/iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "ios";
  if (/android/i.test(ua)) return "android";
  return "desktop";
};

const step = (n, text, ic) => h("li", null, h("span", { class: "st-n" }, n), h("span", null, text), ic ? h("span", { class: "st-ic" }, ic) : null);
const shareGlyph = () => h("span", { class: "ios-share", "aria-label": "Share icon" }, icon("share"));

const TITLES = { ios: "Add Simrah to your iPhone or iPad", android: "Install on Android", desktop: "Install on your computer" };

function stepsFor(p) {
  const inSafari = /safari/i.test(navigator.userAgent) && !/crios|fxios|edgios|chrome|android/i.test(navigator.userAgent);
  if (p === "ios")
    return h("div", { class: "install-steps" },
      platform() === "ios" && !inSafari ? h("p", { class: "notice small" }, "On iPhone and iPad, open this page in Safari first — then follow these steps.") : null,
      h("ol", null,
        step(1, h("span", null, "Tap the ", h("b", null, "Share"), " button at the bottom of Safari"), shareGlyph()),
        step(2, h("span", null, "Scroll down and tap ", h("b", null, "Add to Home Screen"))),
        step(3, h("span", null, "Tap ", h("b", null, "Add"), ". Simrah appears on your home screen like any other app."))),
      h("p", { class: "tiny muted" }, "Tip: open it from the home screen to get study reminders on iPhone (iOS 16.4 or later)."));
  if (p === "android")
    return h("div", { class: "install-steps" },
      platform() === "android" && (!/Chrome\/\d/.test(navigator.userAgent) || inAppBrowser())
        ? h("button", { class: "btn block", type: "button", style: { marginBottom: "12px" }, onclick: () => openInChrome() }, icon("download"), "Open in Chrome to install") : null,
      h("p", { class: "small muted", style: { margin: "0 0 8px" } }, "If the install box didn't appear:"),
      h("ol", null,
      step(1, h("span", null, "Open this page in ", h("b", null, "Chrome"))),
      step(2, h("span", null, "Tap the menu ", h("b", null, "⋮"), " at the top right")),
      step(3, h("span", null, "Tap ", h("b", null, "Install app"), " (or ", h("b", null, "Add to Home screen"), ")"))));
  return h("div", { class: "install-steps" }, h("ol", null,
    step(1, h("span", null, "Open this site in ", h("b", null, "Chrome"), " or ", h("b", null, "Edge"), " (Windows, Mac, Linux or Chromebook)")),
    step(2, h("span", null, "Click the ", h("b", null, "install icon"), " at the right of the address bar")),
    step(3, h("span", null, "Or open the browser menu and choose ", h("b", null, "Install Simrah"), ". It then opens in its own window and from your Start menu or desktop."))));
}

/** Installs for `target` (ios | android | desktop; this device's kind when omitted). */
export async function installApp(target) {
  if (typeof target !== "string") target = platform();
  const links = state.config?.appLinks || {};
  if (links[target]) return void window.open(links[target], "_blank", "noopener");
  const here = platform();
  if (target === here) {
    if (isStandalone()) return toast("You're already using the app 🎉");
    // v1.12.3 Android: one tap. From WhatsApp or another app's browser, jump to Chrome; in Chrome, wait a moment
    // for the install prompt rather than showing the menu steps straight away.
    if (here === "android" && !deferred && inAppBrowser()) return openInChrome();
    if (!deferred && here !== "ios") {
      toast("Getting the app ready…");
      await waitForPrompt(3500);
    }
    if (deferred) {
      deferred.prompt();
      const { outcome } = await deferred.userChoice.catch(() => ({}));
      deferred = null;
      document.documentElement.classList.remove("can-install");
      if (outcome === "accepted") toast("Installing… Simrah will be on your home screen in a moment.");
      return;
    }
  }
  const link = `${location.origin}/install`;
  const other = target !== here ? h("div", { class: "notice small", style: { margin: "0 0 12px" } },
    `This is for ${target === "desktop" ? "a computer" : target === "ios" ? "an iPhone or iPad" : "an Android phone"}. Open this link on that device: `, h("b", null, link), " ",
    h("button", { class: "linklike", type: "button", onclick: () => navigator.clipboard?.writeText(link).then(() => toast("Link copied"), () => toast(link)) }, "Copy link")) : null;
  await modal(TITLES[target], h("div", null,
    h("div", { class: "install-hero" }, h("img", { src: "/icons/icon-192.png?v=3", alt: "", width: 64, height: 64 }), h("div", null, h("b", null, state.config?.appName || "Simrah"), h("small", null, "Free · works offline for your lessons · no app store needed"))),
    other, stepsFor(target)), [{ label: "Got it", value: true }]);
}

const TARGETS = [["desktop", "laptop", "Computer", "Windows · Mac · Linux"], ["android", "phone", "Android", "Phones and tablets"], ["ios", "apple", "iPhone & iPad", "Add to Home Screen"]];
/** Three download buttons — one per kind of device — with this device's one first and highlighted. */
export function downloadButtons(cls = "") {
  const here = platform();
  const order = [...TARGETS].sort((a, b) => (b[0] === here) - (a[0] === here));
  return h("div", { class: "dl-row " + cls }, order.map(([id, ic, label, sub]) =>
    h("button", { class: "dl-btn" + (id === here ? " here" : ""), type: "button", onclick: () => installApp(id) },
      icon(ic), h("span", null, h("small", null, id === here ? "Download for this device" : "Download for"), h("b", null, label), h("em", null, sub)))));
}

/** A slim, dismissible banner for phones that aren't using the installed app yet. */
export function installBanner() {
  if (isStandalone() || platform() === "desktop") return null;
  try { if (localStorage.getItem("install-dismissed")) return null; } catch { /* ignore */ }
  const el = h("div", { class: "install-banner" },
    h("img", { src: "/icons/icon-192.png?v=3", alt: "", width: 40, height: 40 }),
    h("div", { class: "grow" }, h("b", null, "Get the app"), h("small", null, platform() === "ios" ? "Add to your Home Screen — 3 taps" : "Install in one tap — no app store")),
    h("button", { class: "btn small", type: "button", onclick: installApp }, "Install"),
    h("button", { class: "icon-btn", type: "button", "aria-label": "Not now", onclick: () => { try { localStorage.setItem("install-dismissed", "1"); } catch { /* ignore */ } el.remove(); } }, icon("close")));
  return el;
}
