// v1.24.1 hearing the fixed Arabic of My Deen (azkar, duas, hadith, the Names) when the administrator hasn't recorded it:
// a female Arabic neural voice from the server (made once per line and kept), else the phone's own Arabic voice,
// preferring a woman's. Qur'anic verses never come through here: they use the real reciter.
import { playUrl, stopAll } from "./audio.js";
import { keepClip, savedClip } from "../deenOffline.js";

const synth = typeof speechSynthesis !== "undefined" ? speechSynthesis : null;
const clips = new Map(); // text → Promise of a blob: address
let serverOff = false; // the server said "switched off" or "limit reached": the phone's voice from now on

const MALE = /maged|majed|tarik|tareq|naayf|hamed|shakir|fahed|bassel|omar|ismail|jamal|salem|taim/i;
const FEMALE = /laila|leila|zeina|hoda|salma|zariyah|fatima|noura|amal|sana|mouna|aysha|mariam|female|العربية/i;

/** The phone's best Arabic voice (a woman's if it has one), or null. */
export function phoneArabic() {
  const list = (synth?.getVoices?.() || []).filter((v) => /^ar(-|_|$)/i.test(v.lang || ""));
  const score = (v) => (FEMALE.test(v.name) ? 40 : 0) - (MALE.test(v.name) ? 60 : 0) + (/natural|neural|google|premium|enhanced|online/i.test(v.name) ? 30 : 0) + (/ar-SA/i.test((v.lang || "").replace("_", "-")) ? 6 : 0);
  return list.sort((a, b) => score(b) - score(a))[0] || null;
}
export const phoneHasArabic = () => !!phoneArabic();

function fetchClip(text) {
  if (!clips.has(text)) {
    // v1.28: a clip heard once is kept on the phone, so it plays offline and isn't downloaded again.
    const p = savedClip(text).then((kept) => kept || fetch("/api/deen/say", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) })
      .then(async (r) => {
        if (!r.ok) { const e = new Error(`voice ${r.status}`); e.status = r.status; throw e; }
        const blob = await r.blob();
        keepClip(text, blob);
        return URL.createObjectURL(blob);
      }));
    p.catch((e) => { clips.delete(text); if (e.status === 409 || e.status === 429 || e.status === 403) serverOff = true; });
    clips.set(text, p);
  }
  return clips.get(text);
}

function onPhone(text, { onEnd, onError }) {
  const v = phoneArabic();
  if (!synth || !v) { onError?.("This phone has no Arabic voice. Ask your teacher for the recording, or install Arabic text-to-speech in the phone's settings."); return () => {}; }
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = v; u.lang = v.lang; u.rate = 0.8; u.pitch = 1.05;
  u.onend = () => onEnd?.();
  u.onerror = (e) => { if (e.error !== "canceled" && e.error !== "interrupted") onError?.(); };
  synth.speak(u);
  return () => synth.cancel();
}

/**
 * Says an Arabic line. `server` says whether the server has the Arabic voice (hub data `arabicVoice`). Returns a function
 * that stops it. `onEnd` runs when it finished, `onError(message?)` when it could not be said.
 */
export function playArabic(text, { server = true, onEnd, onError } = {}) {
  stopAll();
  synth?.cancel();
  let stopped = false, stopNow = () => {};
  const stop = () => { stopped = true; stopNow(); };
  const fallback = () => { if (!stopped) stopNow = onPhone(text, { onEnd, onError }); };
  if (!server || serverOff) fallback();
  else fetchClip(text).then((url) => { if (!stopped) stopNow = playUrl(url, { onEnd, onError: fallback }); }, fallback);
  return stop;
}

/** True when there is any Arabic voice to offer for a line: the server's, or the phone's. */
export const canSayArabic = (server) => !!server || phoneHasArabic();
