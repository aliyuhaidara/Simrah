// v1.19 Speech to text for every mic button (tool boxes, the oral exam). One place for what phones get wrong:
// Android Chrome repeats earlier words in "continuous" mode, so phones listen one phrase at a time and carry on
// after each pause; a voice that isn't installed falls back to another English; and every error gets a plain fix.
import { toast } from "./ui.js";
import { shell } from "./native.js";
import { api } from "./api.js";
import { HEARD_BY_PHONE, TALK_BY, TALK_LANGS, talkWords } from "./talkLangs.js";

/**
 * v1.41 The iPhone app's web view has no SpeechRecognition, so the app carries its own (SimrahSpeech, Apple's speech
 * recognizer). This gives it the same shape as the browser's, so everything below works unchanged.
 */
function appRecognition() {
  const cap = window.Capacitor;
  if (shell !== "ios" || !cap?.isPluginAvailable?.("SimrahSpeech")) return null;
  const Speech = cap.registerPlugin("SimrahSpeech");
  return class AppRecognition {
    constructor() { this.lang = "en-NG"; this.onresult = this.onerror = this.onend = null; }
    start() {
      let last = null, over = false;
      const subs = [];
      const say = (text, isFinal) => this.onresult?.({ results: [Object.assign([{ transcript: text }], { isFinal })] });
      const finish = (error) => {
        if (over) return;
        over = true;
        subs.forEach((s) => Promise.resolve(s).then((x) => x?.remove?.()));
        if (last && !last.final) say(last.text, true); // keep words heard before a stop or a pause
        if (error) this.onerror?.({ error });
        this.onend?.();
      };
      subs.push(Speech.addListener("result", (r) => { last = r; say(r.text, !!r.final); }));
      subs.push(Speech.addListener("end", (r) => finish(r?.error || null)));
      Speech.start({ lang: this.lang }).catch((e) => finish(e?.message || "audio-capture"));
    }
    stop() { Speech.stop().catch(() => {}); }
  };
}

export const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition || appRecognition();
const PHONE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
const LANGS = ["en-NG", "en-GB", "en-US"];
let langAt = 0; // remembered for the visit, so a phone without Nigerian English doesn't try it every time

const HOW = shell === "ios"
  ? "Open Settings → Simrah, allow Microphone and Speech Recognition, then try again."
  : PHONE
  ? "Tap the lock or ⓘ beside the web address, open Permissions, allow Microphone, then try again."
  : "Click the lock beside the web address, allow Microphone, then try again.";

/** Says why the mic can't start before trying, where the browser can tell (no secure page, permission blocked). */
async function blocked() {
  if (!window.isSecureContext) return "The microphone only works on the secure (https) address of this site.";
  try {
    const p = await navigator.permissions?.query({ name: "microphone" });
    if (p?.state === "denied") return `The microphone is blocked for this site. ${HOW}`;
  } catch { /* not every browser can be asked */ }
  return null;
}

/**
 * Starts listening. `onText(finalText, interim)` gets everything heard in this session so far; `onStop()` runs
 * once when listening ends for good (tap, error, or page gone). Returns { stop } or null when it can't start.
 */
// v1.55 `lang: "ha"` listens in Hausa (Nigerian, then any Hausa the phone has); if the phone has no Hausa, it says so.
const HAUSA = ["ha-NG", "ha"];
// v2.91 the other Nigerian languages too: heard on the server, with the phone's own code for when the server can't.
const ON_SERVER = Object.fromEntries(TALK_LANGS.filter((l) => l.code !== "en" && !HEARD_BY_PHONE.includes(l.code)).map((l) => [l.code, l.phone || ""]));
let hausaAt = 0;
export async function listen({ onText, onStop, alive = () => true, lang = "" }) {
  if (ON_SERVER[lang] !== undefined && canHearHausa()) return hearOnServer({ onText, onStop, alive, lang });
  const spoken = TALK_BY[lang];
  if (spoken && ON_SERVER[lang] === "" && lang !== "pcm") { toast(`Listening in ${spoken.name} isn't set up on the server yet, and phones can't write ${spoken.name} down. Type instead, and Simrah answers in ${spoken.name}.`, "error"); return null; }
  if (lang === "pcm" || lang === "en") lang = ""; else if (lang !== "ha" && spoken?.phone) lang = spoken.phone;
  if (!Recognition) { toast("This browser can't turn speech into text. Try Chrome, or type instead.", "error"); return null; }
  const why = await blocked();
  if (why) { toast(why, "error"); return null; }
  let keep = true, rec = null, done = "", fails = 0;
  const end = () => { if (!keep) return; keep = false; try { rec?.stop(); } catch { /* stopped */ } onStop?.(); };
  const run = () => {
    rec = new Recognition();
    rec.lang = lang === "ha" ? HAUSA[hausaAt] : lang && lang.includes("-") && !langAt ? lang : LANGS[langAt]; // v1.61 Translate passes any language (fr-FR, yo-NG…)
    rec.continuous = !PHONE;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let fin = "";
    rec.onresult = (e) => {
      fails = 0;
      let f = "", interim = "";
      for (let i = 0; i < e.results.length; i++) (e.results[i].isFinal ? (f += e.results[i][0].transcript + " ") : (interim += e.results[i][0].transcript));
      fin = f.trim();
      onText([done, fin].filter(Boolean).join(" "), interim.trim());
    };
    rec.onerror = (e) => {
      const err = e.error;
      if (err === "no-speech" || err === "aborted") return; // a pause: onend carries on
      if (err === "language-not-supported" && lang === "ha") {
        if (hausaAt < HAUSA.length - 1) { hausaAt++; return; }
        toast("This phone can't turn Hausa speech into text, and Hausa listening isn't set up on the server yet. Speak in English, or type in Hausa instead.", "error");
        return keep && (keep = false, onStop?.());
      }
      if (err === "language-not-supported" && spoken?.phone && lang === spoken.phone) { toast(`This phone can't turn ${spoken.name} speech into text. Type instead, and Simrah answers in ${spoken.name}.`, "error"); return keep && (keep = false, onStop?.()); }
      if (err === "language-not-supported" && langAt < LANGS.length - 1) { langAt++; return; }
      if (err === "not-allowed" || err === "service-not-allowed") toast(`Simrah can't hear you yet. ${HOW}`, "error");
      else if (err === "audio-capture") toast("No microphone was found, or another app is using it. Close that app and try again.", "error");
      else if (err === "network") toast("Speech to text needs the internet on this phone. Check your data, or type instead.", "error");
      else toast("The microphone stopped. Tap it to try again, or type instead.", "error");
      keep && (keep = false, onStop?.());
    };
    // Phones stop after each pause; carry on until the learner taps stop.
    rec.onend = () => {
      done = [done, fin].filter(Boolean).join(" ");
      if (!keep) return;
      if (!alive() || ++fails > 8) return end(); // eight silent restarts in a row: the learner has gone quiet
      try { run(); } catch { end(); }
    };
    rec.start();
  };
  try { run(); } catch { toast("The microphone isn't available right now. Type instead.", "error"); return null; }
  return { stop: end };
}

/* ---------- v1.56 Hausa, heard on the server ----------
 * Almost no phone can turn Hausa speech into text, so in Hausa the microphone records the turn (until the learner taps
 * stop, or goes quiet for a moment after speaking) and the server writes it down with a speech service that knows
 * Hausa. The clip is sent once and never kept. */
let hearing = false;
export const setHearing = (on) => { hearing = !!on; };
const TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus", "audio/aac"];
export const canHearHausa = () => hearing && typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
const toBase64 = (blob) => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(",")[1] || ""); r.onerror = reject; r.readAsDataURL(blob); });

async function hearOnServer({ onText, onStop, alive, lang }) {
  const why = await blocked();
  if (why) { toast(why, "error"); return null; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch (e) {
    toast(e?.name === "NotAllowedError" ? `Simrah can't hear you yet. ${HOW}` : "No microphone was found, or another app is using it. Close that app and try again.", "error");
    return null;
  }
  const type = TYPES.find((t) => MediaRecorder.isTypeSupported?.(t)) || "";
  let rec;
  try { rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined); } catch {
    stream.getTracks().forEach((t) => t.stop());
    toast("This browser can't record speech. Try Chrome, or type instead.", "error");
    return null;
  }
  const chunks = [];
  let over = false, spoke = false, quiet = Date.now(), meter = null, audio = null;
  const started = Date.now();
  // Listens for the learner going quiet: about two seconds of silence after speaking ends the turn.
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    meter = audio.createAnalyser();
    meter.fftSize = 1024;
    audio.createMediaStreamSource(stream).connect(meter);
  } catch { meter = null; }
  const level = new Uint8Array(1024);
  const stop = () => {
    if (over) return;
    over = true;
    clearInterval(tick);
    try { if (rec.state !== "inactive") rec.stop(); else rec.onstop?.(); } catch { rec.onstop?.(); }
  };
  const tick = setInterval(() => {
    if (!alive() || Date.now() - started > 90000) return stop();
    if (!meter) return;
    meter.getByteTimeDomainData(level);
    let peak = 0;
    for (const v of level) peak = Math.max(peak, Math.abs(v - 128));
    if (peak > 14) { spoke = true; quiet = Date.now(); } else if (spoke && Date.now() - quiet > 2000) stop();
  }, 120);
  rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
  rec.onstop = async () => {
    rec.onstop = null;
    stream.getTracks().forEach((t) => t.stop());
    audio?.close?.().catch?.(() => {});
    const blob = new Blob(chunks, { type: (rec.mimeType || type || "audio/webm").split(";")[0] });
    if (!alive() || blob.size < 1200) { onText("", ""); return onStop?.(); }
    onText("", talkWords(lang).down);
    try {
      const r = await api.post("/api/voice/hear", { audio: await toBase64(blob), mime: blob.type, lang });
      onText(r.text || "", "");
      if (!r.text) toast("I didn't catch that. Try again, a little closer to the phone.");
    } catch (e) {
      onText("", "");
      toast(e.message || "Simrah couldn't hear that. Try again, or type instead.", "error");
    }
    onStop?.();
  };
  rec.start(500);
  onText("", talkWords(lang).hear);
  return { stop };
}
