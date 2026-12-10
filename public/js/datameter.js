// v1.28 the data meter and the data saver.
//
// Mobile data is dear and power is unreliable, so the app tells learners how much data it used today (and how much it
// saved them by keeping things on the phone), and can use less. Everything here stays on the phone.
//
// What is counted:
//   - the service worker reports every download it makes (bytes over the network) and every file it answered from the
//     phone instead (bytes saved): see "data-used" in sw.js;
//   - api.js reports what goes past the service worker (sending answers, uploads);
//   - Qur'an recitations streamed from the reciter's server are estimated from how long they played.
// The data saver ("auto" by default) is on when the phone asks to save data or is on mobile data rather than Wi-Fi.
import { h, icon } from "./ui.js";

const PREFS = "lwm-data-prefs";
const LOG = "lwm-data-log";
const KEEP_DAYS = 40;

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window or full */ } };

export const dataPrefs = () => ({ meter: true, saver: "auto", ...read(PREFS, {}) });
export function setDataPrefs(patch) { write(PREFS, { ...dataPrefs(), ...patch }); window.dispatchEvent(new CustomEvent("data-prefs")); }

const conn = () => navigator.connection || {};
/** True when the app should use less data: the learner turned the saver on, or (auto) the phone is on mobile data or asks to save data. */
export function lowData() {
  const s = dataPrefs().saver;
  if (s === "on") return true;
  if (s === "off") return false;
  const c = conn();
  return !!c.saveData || c.type === "cellular" || ["slow-2g", "2g"].includes(c.effectiveType);
}
/** On Wi-Fi or a wired line (as far as the phone says). */
export const onWifi = () => ["wifi", "ethernet"].includes(conn().type);

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/** Adds to today's count. kind: app, updates, study, deen, audio, uploads, simrah. */
export function countData(net = 0, saved = 0, kinds = {}) {
  if (!net && !saved) return;
  const log = read(LOG, { days: {} });
  const k = today();
  const d = (log.days[k] ||= { net: 0, saved: 0, kinds: {} });
  d.net += Math.max(0, Math.round(net));
  d.saved += Math.max(0, Math.round(saved));
  for (const [x, n] of Object.entries(kinds)) d.kinds[x] = (d.kinds[x] || 0) + Math.max(0, Math.round(n));
  const keys = Object.keys(log.days).sort();
  for (const old of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS))) delete log.days[old];
  write(LOG, log);
  window.dispatchEvent(new CustomEvent("data-counted"));
}

/** Today, the last 7 days and the last 30, with what each kind of use took. */
export function dataSummary() {
  const log = read(LOG, { days: {} });
  const sum = (n) => {
    const out = { net: 0, saved: 0, kinds: {} };
    for (let i = 0; i < n; i++) {
      const d = new Date(Date.now() - i * 86_400_000);
      const x = log.days[`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`];
      if (!x) continue;
      out.net += x.net; out.saved += x.saved;
      for (const [k, v] of Object.entries(x.kinds || {})) out.kinds[k] = (out.kinds[k] || 0) + v;
    }
    return out;
  };
  const days = Object.entries(log.days).sort(([a], [b]) => a.localeCompare(b)).slice(-14).map(([day, x]) => ({ day, net: x.net, saved: x.saved }));
  return { today: sum(1), week: sum(7), month: sum(30), days };
}

export function fmtData(bytes) {
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1000 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1048576).toFixed(bytes < 10 * 1048576 ? 1 : 0)} MB`;
}

/* ---------- what the page itself downloads ---------- */

/** Called by api.js for requests the service worker doesn't see (sending, uploading) or when there is none. */
export function countRequest(path, sentBytes, res) {
  const got = Number(res?.headers?.get?.("content-length")) || 0;
  const kind = /^\/api\/deen/.test(path) ? "deen" : /\/(upload|files|photo|record)/.test(path) ? "uploads" : /\/(ask|tutor|solve|mark|assistant|helpers|law|future|promotion)/.test(path) ? "simrah" : "study";
  const n = (sentBytes || 0) + got + 700;
  countData(n, 0, { [kind]: n });
}

/** Recitations from the reciter's server: about 8 KB a second at 64 kbps, 16 KB at 128 kbps. */
function watchMedia() {
  const proto = window.HTMLMediaElement?.prototype;
  if (!proto || proto.__dataMeter) return;
  proto.__dataMeter = true;
  const play = proto.play;
  proto.play = function (...args) {
    if (!this.__dataMeter) {
      this.__dataMeter = true;
      let last = 0;
      const tick = () => {
        const src = this.currentSrc || this.src || "";
        if (!/^https:\/\/cdn\.islamic\.network\//.test(src) || this.__savedCopy) return;
        const t = this.currentTime || 0;
        const step = t - last;
        last = t;
        if (step > 0 && step < 30) { const rate = /\/64\//.test(src) ? 8000 : 16000; countData(step * rate, 0, { audio: step * rate }); }
      };
      this.addEventListener("timeupdate", tick);
      this.addEventListener("emptied", () => (last = 0));
      this.addEventListener("loadstart", () => {
        last = 0;
        this.__savedCopy = false;
        const src = this.currentSrc || this.src || "";
        if (/^https:\/\/cdn\.islamic\.network\//.test(src) && "caches" in window) caches.open("lwm-audio-v1").then((c) => c.match(src)).then((r) => (this.__savedCopy = !!r)).catch(() => {});
      });
    }
    return play.apply(this, args);
  };
}

/* ---------- the message on screen ---------- */

let shownAt = 0;
function showPill() {
  if (!dataPrefs().meter || document.hidden) return;
  const t = dataSummary().today;
  if (t.net < 1024 && t.saved < 1024) return;
  document.querySelector(".data-pill")?.remove();
  shownAt = Date.now();
  const close = h("button", { class: "data-pill-x", type: "button", "aria-label": "Hide" }, icon("close"));
  const pill = h("a", { class: "data-pill", href: "/data", "data-link": "", role: "status" },
    icon("wifi"),
    h("span", null, h("b", null, `Today: ${fmtData(t.net)}`), t.saved >= 50 * 1024 ? ` used · ${fmtData(t.saved)} saved` : " of data used"),
    close);
  close.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); pill.remove(); });
  document.body.append(pill);
  setTimeout(() => pill.classList.add("in"), 20);
  setTimeout(() => { pill.classList.remove("in"); setTimeout(() => pill.remove(), 400); }, 6500);
}

let started = false;
/** Starts counting, and shows today's use a moment after the app opens (once per opening), then after every 5 MB more. */
export function startDataMeter() {
  if (started) return;
  started = true;
  watchMedia();
  navigator.serviceWorker?.addEventListener("message", (e) => {
    if (e.data?.type !== "data-used") return;
    countData(e.data.net, e.data.saved, e.data.kinds || {});
  });
  navigator.serviceWorker?.ready.then(() => navigator.serviceWorker.controller?.postMessage("data-pending")).catch(() => {});
  let mark = dataSummary().today.net;
  window.addEventListener("data-counted", () => {
    const now = dataSummary().today.net;
    if (now - mark >= 5 * 1048576 && Date.now() - shownAt > 60_000) { mark = now; showPill(); }
  });
  setTimeout(showPill, 3500);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - shownAt > 30 * 60_000) setTimeout(showPill, 1500); });
}
