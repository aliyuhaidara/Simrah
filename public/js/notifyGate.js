// v2.88 Simrah asks every signed-in person to turn on phone notifications (messages, calls, reminders, the bell).
// A browser only allows notifications after a tap, so Simrah can't switch them on by itself: this shows a card on
// every visit (once per visit) until they are on. "Not now" works for that visit only. Administrators can switch the
// request off in Administration → People → Chats.
import { api } from "./api.js";
import { h, icon } from "./ui.js";
import { enablePush } from "./push.js";

// v2.89 "Not now" is not forever: the card comes back after a while (10 minutes), until notifications are on.
// v4.0 "Not now" finally means now: the choice is remembered on this phone (it used to pop up again after every
// reload, which is how it became the card everyone complains about), and a browser that has blocked Simrah outright
// is not asked again — its button cannot fix that, only the browser's own site settings can.
const AGAIN_MS = 10 * 60_000, LATER_KEY = "simrah.notifyLater";
let shown = false, wired = false, timer = null;
const dismissedAt = () => { try { return Number(localStorage.getItem(LATER_KEY) || 0); } catch { return 0; } };
export async function notifyGate() {
  if (!wired) { wired = true; document.addEventListener("visibilitychange", () => { if (!document.hidden && !shown && dismissedAt() && Date.now() - dismissedAt() >= AGAIN_MS) notifyGate(); }); }
  if (shown) return;
  if (document.documentElement.classList.contains("sc-root-off")) { clearTimeout(timer); timer = setTimeout(notifyGate, 60_000); return; } // v3.5 never over a video that is being cut or recorded; it asks later
  let st; try { st = await api.get("/api/push/state", { quiet: true, noOffline: true }); } catch { return; }
  if (window.SimrahAndroid?.schedule) st = { ...st, on: (await import("./androidAlarms.js")).phoneAlarmsOn() }; // v3.6 this phone rings by itself, so another device being on says nothing about it
  if (!st.required || st.on) return;
  if (document.documentElement.classList.contains("sc-root-off")) return notifyGate(); // opened while the answer was on its way
  if ("Notification" in window && Notification.permission === "denied") return; // v4.0 blocked at the browser: asking again changes nothing
  try { const f = Number(localStorage.getItem("simrah.pushfail") || 0); if (f && Date.now() - f < 6 * 3600_000) return; } catch {}
  if (Date.now() - dismissedAt() < AGAIN_MS) return; // v4.0 said "Not now" recently on this phone, reload or not
  shown = true;
  const ios = /iphone|ipad/i.test(navigator.userAgent) && !matchMedia("(display-mode: standalone)").matches && !navigator.standalone;
  const note = h("p", { class: "muted small", role: "status" }, ios ? "On iPhone: tap Share, then “Add to Home Screen”, open Simrah from there, and turn this on."
    : "You'll hear about new messages, calls and reminders even when Simrah is closed.");
  const box = h("div", { class: "ng-back", role: "dialog", "aria-modal": "true", "aria-label": "Turn on notifications" });
  const close = () => { box.remove(); shown = false; };
  const later = () => { close(); try { localStorage.setItem(LATER_KEY, String(Date.now())); } catch { /* private */ } clearTimeout(timer); timer = setTimeout(notifyGate, AGAIN_MS); };
  const go = h("button", { class: "btn", type: "button", onclick: async (e) => {
    e.target.disabled = true;
    try { await enablePush(st.key); close(); clearTimeout(timer); try { localStorage.removeItem(LATER_KEY); } catch { /* private */ } } catch (x) { note.textContent = x.message; e.target.disabled = false; if (/Google.s notification service/.test(x.message)) { try { localStorage.setItem("simrah.pushfail", String(Date.now())); } catch {} } }
  } }, icon("bell"), "Turn on notifications");
  box.append(h("div", { class: "ng-card" }, h("div", { class: "ng-ic" }, icon("bell")), h("h2", null, "Don't miss a message or a call"), note, go, h("button", { class: "ng-skip", type: "button", onclick: later }, "Not now")));
  document.body.append(box);
}
