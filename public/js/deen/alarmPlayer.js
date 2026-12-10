// v1.30 plays the alarm sounds of ./alarmSounds.js: previews in the sound picker, and the chosen sound when a prayer
// alarm or azkar reminder arrives while the app is open (sw.js passes the sound on). A voice call comes from the
// server (the administrator's recording or the male Arabic voice) and is kept on the phone after the first time;
// without it the phone's own Arabic voice says it, and failing that the "Dawn" tone plays.
import { soundById, toneUrl } from "./alarmSounds.js";
import { keepClip, savedClip } from "../deenOffline.js";
import { phoneArabic } from "./arabicVoice.js";

let current = null;
export function stopSound() {
  if (current) { try { current.pause(); } catch { /* gone */ } current = null; }
  try { speechSynthesis?.cancel(); } catch { /* no speech */ }
}

const clipText = (id) => `alarm:${id}`;
async function voiceUrl(id) {
  const kept = await savedClip(clipText(id));
  if (kept) return kept;
  const r = await fetch(`/api/deen/alarm-sound/${id}`, { credentials: "same-origin" });
  if (!r.ok) throw new Error(`alarm ${r.status}`);
  const blob = await r.blob();
  keepClip(clipText(id), blob);
  return URL.createObjectURL(blob);
}
function sayOnPhone(ar) {
  const v = phoneArabic();
  if (!v || typeof SpeechSynthesisUtterance === "undefined") return false;
  const u = new SpeechSynthesisUtterance(ar);
  u.voice = v; u.lang = v.lang; u.rate = 0.85;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
  return true;
}
const play = (url) => { stopSound(); const a = new Audio(url); current = a; return a.play().then(() => a); };

/** Plays a sound by id. Resolves once it has started (or fallen back). `buzz` also vibrates the phone. */
export async function playSound(id, { buzz = false } = {}) {
  const s = soundById(id);
  if (!s) return;
  if (buzz && navigator.vibrate) navigator.vibrate(s.buzz);
  if (s.kind === "phone") return;
  if (s.kind === "tone") return play(toneUrl(s.id)).catch(() => {});
  try { return await play(await voiceUrl(s.id)); } catch {
    if (!sayOnPhone(s.ar)) return play(toneUrl("dawn")).catch(() => {});
  }
}

/** A file of the sound, to set as the phone's notification sound. */
export async function soundFile(id) {
  const s = soundById(id);
  if (!s || s.kind === "phone") return null;
  const name = `simrah-${s.id}.mp3`;
  if (s.kind === "tone") return { url: toneUrl(s.id), name };
  const r = await fetch(`/api/deen/alarm-sound/${s.id}`, { credentials: "same-origin" });
  if (!r.ok) throw new Error(r.status === 409 ? "This voice isn't ready on the server yet. Choose a tone to save, or ask the administrator to record it." : "Couldn't fetch the sound just now.");
  const blob = await r.blob();
  return { url: URL.createObjectURL(blob), name: name.replace(".mp3", /ogg/.test(blob.type) ? ".ogg" : /wav/.test(blob.type) ? ".wav" : ".mp3") };
}

let listening = false;
/** Plays the chosen sound when sw.js says an alarm has just arrived. Called once when the app starts. */
export function listenForAlarms() {
  if (listening || !("serviceWorker" in navigator)) return;
  listening = true;
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (e.data?.type !== "deen-sound") return;
    playSound(String(e.data.sound)).catch(() => {});
  });
}
