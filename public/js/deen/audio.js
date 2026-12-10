// v1.24 the administrator's recordings in My Deen (Arabic, and a Hausa explanation): which key each thing uses, the
// address to play it from, a small player, and (for Administration) squeezing a recording before it is sent.
import { SESSIONS } from "./azkar.js";

const MORNING = new Map(SESSIONS.morning.items.map((x) => [x.id, x.ar]));
/** An azkar item's key. Items whose morning and evening words differ (asbahna / amsayna) have one each. */
export function azkarKey(sessionId, item) {
  const differs = (sessionId === "morning" || sessionId === "evening") && MORNING.has(item.id) && SESSIONS.evening.items.some((x) => x.id === item.id && x.ar !== MORNING.get(item.id));
  return `azkar:${item.id}${differs ? (sessionId === "evening" ? "-e" : "-m") : ""}`;
}
export const LANG_NAMES = { ar: "Arabic", ha: "Hausa" };

/** Where to play a recording from, or null when there isn't one. `map` is { key: { ar: v, ha: v } } from the server. */
export const audioUrl = (map, key, lang) => (map?.[key]?.[lang] ? `/api/deen/audio/${encodeURIComponent(key)}/${lang}?v=${map[key][lang]}` : null);
export const hasAudio = (map, key) => !!(map?.[key]?.ar || map?.[key]?.ha);

let current = null;
/** Plays one recording; returns a function that stops it. Only one plays at a time. */
export function playUrl(url, { onEnd, onError } = {}) {
  current?.();
  const a = new Audio(url);
  const stop = () => { a.pause(); a.removeAttribute("src"); if (current === stop) current = null; };
  a.addEventListener("ended", () => { stop(); onEnd?.(); });
  a.addEventListener("error", () => { stop(); onError?.(); });
  a.play().catch(() => { stop(); onError?.(); });
  current = stop;
  return stop;
}
export const stopAll = () => current?.();

/**
 * Squeezes a recording for the server: mono, 16 kHz, quiet ends trimmed, levelled, then Opus at about 24 kbit/s
 * (a minute is roughly 180 KB). Falls back to the original file if this browser can't. `onProgress(0..1)`.
 */
export async function compressAudio(blob, { onProgress = () => {}, kbps = 24 } = {}) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC || !window.MediaRecorder || !window.OfflineAudioContext) return { blob, secs: 0, squeezed: false };
  const ctx = new AC();
  let decoded;
  try { decoded = await ctx.decodeAudioData(await blob.arrayBuffer()); } catch { ctx.close(); return { blob, secs: 0, squeezed: false }; }
  const rate = 16000;
  const len = Math.ceil(decoded.duration * rate);
  const off = new OfflineAudioContext(1, len, rate);
  const src = off.createBufferSource();
  src.buffer = decoded;
  src.connect(off.destination);
  src.start();
  const mono = await off.startRendering();
  // Trim silence at both ends and level the volume.
  const data = mono.getChannelData(0);
  let peak = 0, a = 0, b = data.length - 1;
  for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  const gate = Math.max(0.01, peak * 0.04);
  while (a < b && Math.abs(data[a]) < gate) a++;
  while (b > a && Math.abs(data[b]) < gate) b--;
  a = Math.max(0, a - rate * 0.15); b = Math.min(data.length - 1, b + rate * 0.25);
  const gain = peak > 0 ? Math.min(4, 0.9 / peak) : 1;
  const trimmed = ctx.createBuffer(1, Math.max(1, b - a + 1), rate);
  const out = trimmed.getChannelData(0);
  for (let i = 0; i < out.length; i++) out[i] = data[a + i] * gain;
  const secs = trimmed.duration;
  // Record it again through Opus, in real time (the page shows progress).
  const type = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported?.(t));
  if (!type) { ctx.close(); return { blob, secs, squeezed: false }; }
  const dest = ctx.createMediaStreamDestination();
  const play = ctx.createBufferSource();
  play.buffer = trimmed;
  play.connect(dest);
  const rec = new MediaRecorder(dest.stream, { mimeType: type, audioBitsPerSecond: kbps * 1000 });
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((ok) => { rec.onstop = ok; });
  rec.start(250);
  play.start();
  const began = ctx.currentTime;
  const tick = setInterval(() => onProgress(Math.min(1, (ctx.currentTime - began) / secs)), 200);
  await new Promise((ok) => { play.onended = ok; });
  clearInterval(tick);
  rec.stop();
  await done;
  ctx.close();
  onProgress(1);
  const small = new Blob(chunks, { type: type.split(";")[0] });
  return small.size && small.size < blob.size ? { blob: small, secs, squeezed: true } : { blob, secs, squeezed: false };
}
