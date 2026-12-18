// v2.90.4 A reminder you asked Simrah for rings in the open app: a full-screen alarm with a tone, Stop and Snooze 10 min.
// (With the app closed, the same reminder rings through repeating notifications; see src/reminderRing.js.)
import { api } from "./api.js";
import { h, icon } from "./ui.js";

let timer = null, shown = null, ctx = null, tone = null;

function startTone() {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    ctx.resume?.();
    const beep = () => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = 880; g.gain.value = 0.0001;
      o.connect(g); g.connect(ctx.destination);
      const t = ctx.currentTime;
      g.gain.exponentialRampToValueAtTime(0.35, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      o.start(t); o.stop(t + 0.45);
    };
    beep(); tone = setInterval(() => { beep(); setTimeout(beep, 500); (navigator.userActivation?.hasBeenActive && navigator.vibrate?.([300, 150, 300])); }, 1600);
  } catch { /* no audio allowed yet: the visual alarm and the notification still work */ }
}
const stopTone = () => { clearInterval(tone); tone = null; };

function close() { stopTone(); document.querySelector(".rem-ring")?.remove(); shown = null; }

function show(r) {
  if (shown === r.id) return;
  close(); shown = r.id;
  if (!document.getElementById("simchat-style")) document.head.append(h("link", { id: "simchat-style", rel: "stylesheet", href: "/css/simchat.css?v=2.90.4" }));
  const end = async (what) => { close(); try { await api.post(`/api/chat/reminders/ring/${encodeURIComponent(r.id)}/${what}`, {}, { quiet: true }); } catch { /* offline */ } };
  document.body.append(h("div", { class: "rem-ring", role: "alertdialog", "aria-label": "Reminder" },
    h("div", { class: "rem-card" }, h("div", { class: "rem-bell" }, icon("bell")), h("small", null, "Reminder"), h("h2", null, r.text),
      h("div", { class: "row" }, h("button", { type: "button", class: "btn", onclick: () => end("snooze") }, "Snooze 10 min"), h("button", { type: "button", class: "btn primary", onclick: () => end("stop") }, "Stop")))));
  startTone();
}

async function tick() {
  if (document.hidden) return;
  try {
    const { rings = [] } = await api.get("/api/chat/reminders/ring", { quiet: true, noOffline: true });
    if (rings.length) show(rings[0]); else if (shown) close();
  } catch { /* offline or signed out */ }
}

export function initReminderRing() {
  if (timer) return;
  timer = setInterval(tick, 8000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
  navigator.serviceWorker?.addEventListener?.("message", (e) => { if (e.data?.type === "reminder-ring") tick(); });
  // a tap on the notification opens /chat?ring=…: ring straight away
  if (/[?&]ring=/.test(location.search)) tick();
  tick();
}
