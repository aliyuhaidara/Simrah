// v2.65 The data mode the learner chose (no DOM needed: the chat and the service pages read it too).
// datameter.js re-exports all of this.
const PREFS = "lwm-data-prefs";
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window or full */ } };

export const dataPrefs = () => ({ meter: true, saver: "auto", ...read(PREFS, {}) });
export function setDataPrefs(patch) { write(PREFS, { ...dataPrefs(), ...patch }); window.dispatchEvent(new CustomEvent("data-prefs")); }

export const conn = () => navigator.connection || {};
/** True when the app should use less data: the learner turned the saver on, or (auto) the phone is on mobile data or asks to save data. */
export function lowData() {
  const s = dataPrefs().saver;
  if (s === "on" || s === "offline") return true;
  if (s === "off") return false;
  const c = conn();
  return !!c.saveData || c.type === "cellular" || ["slow-2g", "2g"].includes(c.effectiveType);
}
/**
 * v2.65 the data mode the learner chose, in one word:
 *   "full"     best quality, AI answers whenever needed;
 *   "saver"    lighter audio, fewer refreshes, and Simrah answers from the phone first (the AI only when nothing on the
 *              phone can answer, with shorter replies);
 *   "offline"  offline-first: nothing is fetched ahead, saved answers and the phone's own tools first, and the AI only
 *              when the learner taps "Ask the AI".
 * "auto" (the default) is "saver" on mobile data or when the phone asks to save data, else "full".
 */
export function dataMode() {
  if (dataPrefs().saver === "offline") return "offline";
  return lowData() ? "saver" : "full";
}
export const DATA_MODES = [
  { id: "auto", label: "Automatic", ic: "wand", note: "Saver on mobile data, full on Wi-Fi." },
  { id: "off", label: "Full", ic: "bolt", note: "Best quality. Simrah uses her AI whenever it helps." },
  { id: "on", label: "Data saver", ic: "drop", note: "Lighter audio, fewer refreshes, short AI answers, and answers from your phone first." },
  { id: "offline", label: "Offline first", ic: "wifioff", note: "Almost no data: nothing is fetched ahead, and the AI is used only when you tap Ask the AI." },
];
