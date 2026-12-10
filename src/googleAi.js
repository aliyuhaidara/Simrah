// Google's free Gemini API products used by the 3D Lab: natural-voice read-aloud (Gemini text-to-speech).
// Text lessons use the existing Gemini provider (AI_PROVIDER=gemini), including its free Google Search grounding.
// Image and video generation (Imagen, Gemini Image, Veo) have no free tier, so they are not used here.
import { createHash } from "node:crypto";
import { config } from "./config.js";

const key = () => (process.env.GOOGLE_AI_API_KEY || (config.ai.provider === "gemini" ? config.ai.apiKey : "") || "").trim().replace(/^["']+|["']+$/g, "");
const model = () => (process.env.GOOGLE_TTS_MODEL || "gemini-3.1-flash-tts-preview").trim();
const voice = () => (process.env.GOOGLE_TTS_VOICE || "Kore").trim();
export const googleVoiceEnabled = () => process.env.GOOGLE_TTS !== "0" && !!key();

const cache = new Map(); // text hash -> { wav, at }; small on purpose (a few MB)
const MAX_CACHE = 20;
const hits = new Map(); // user -> [timestamps] : stay well inside the free-tier rate limits
const PER_HOUR = 40;

export function speechAllowance(userId) {
  const now = Date.now(), list = (hits.get(userId) || []).filter((t) => now - t < 3_600_000);
  if (list.length >= PER_HOUR) return false;
  list.push(now); hits.set(userId, list); return true;
}

/** Wraps raw 16-bit mono PCM in a WAV header (used only if Google returns headerless audio). */
function wrapWav(pcm, rate = 24000) {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

/** Finds the base64 audio in either the Interactions API shape (steps[].content[].data) or the older candidates[].content.parts[].inlineData shape. */
export function findAudio(body) {
  const found = [];
  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    if (node.type === "audio" && typeof node.data === "string") found.push({ data: node.data, mime: node.mime_type || "" });
    if (node.inlineData?.data) found.push({ data: node.inlineData.data, mime: node.inlineData.mimeType || "" });
    for (const v of Array.isArray(node) ? node : Object.values(node)) if (v && typeof v === "object") walk(v);
  };
  walk(body);
  return found.at(-1) || null;
}

/** Speaks `text` and returns a WAV Buffer. Throws on any failure so the caller can fall back to the browser voice. */
export async function googleSpeech(text) {
  const clean = String(text || "").replace(/\s+/g, " ").trim().slice(0, 900);
  if (!clean) throw new Error("Nothing to say.");
  if (!googleVoiceEnabled()) throw new Error("Natural voice is not set up.");
  const id = createHash("sha256").update(`${model()}|${voice()}|${clean}`).digest("hex").slice(0, 24);
  const hit = cache.get(id);
  if (hit) return hit;
  const res = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key() },
    body: JSON.stringify({
      model: model(),
      input: [{ type: "user_input", content: [{ type: "text", text: clean, annotations: [{ type: "speech_metadata", style: "warm, clear and encouraging, like a good teacher" }] }] }],
      response_format: { type: "audio", mime_type: "audio/wav", sample_rate: 24000 },
      generation_config: { speech_config: [{ voice: voice() }] },
    }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`Google voice answered ${res.status}`);
  const audio = findAudio(await res.json());
  if (!audio) throw new Error("Google voice returned no audio.");
  let buf = Buffer.from(audio.data, "base64");
  if (!(buf.length > 44 && buf.toString("ascii", 0, 4) === "RIFF")) buf = wrapWav(buf);
  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
  cache.set(id, buf);
  return buf;
}

// Image generation (Gemini image model). Needs a billing-enabled Google project, so it is opt-in: GOOGLE_IMAGES=1.
export const googleKeySet = () => !!key();
export const googleTextKey = () => key();
export const googleImagesEnabled = () => process.env.GOOGLE_IMAGES === "1" && !!key();
const imageModel = () => (process.env.GOOGLE_IMAGE_MODEL || "gemini-2.5-flash-image").trim();
export const googleImageModel = imageModel;

/** Returns a data URL. `image` is an optional { dataUrl, mime } reference or picture to edit. Throws on failure. */
export async function googleImage({ prompt, image, force = false }) {
  if (!(force ? !!key() : googleImagesEnabled())) throw new Error("Google image generation is not switched on.");
  const parts = [{ text: String(prompt).slice(0, 1800) }];
  if (image?.dataUrl) { const m = /^data:(image\/[\w.+-]+);base64,(.+)$/.exec(image.dataUrl); if (m) parts.push({ inlineData: { mimeType: m[1], data: m[2] } }); }
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(imageModel())}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key() },
    body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { responseModalities: ["IMAGE"] } }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) { let m = ""; try { m = (await res.json())?.error?.message || ""; } catch { /* no body */ } throw new Error(m || `Google image service answered ${res.status}`); }
  const found = []; const walk = (n) => { if (!n || typeof n !== "object") return; if (n.inlineData?.data && /^image\//.test(n.inlineData.mimeType || "")) found.push(n.inlineData); for (const v of Array.isArray(n) ? n : Object.values(n)) if (v && typeof v === "object") walk(v); };
  walk(await res.json());
  const img = found.at(-1);
  if (!img || !/^[A-Za-z0-9+/=]+$/.test(img.data)) throw new Error("Google returned no image.");
  return `data:${img.mimeType};base64,${img.data}`;
}

/** Checks the key and that the chosen image model is visible to it. Free: it only lists models. */
export async function googleCheck() {
  if (!key()) return { ok: false, message: "Add the Google AI key first." };
  const get = (path) => fetch(`https://generativelanguage.googleapis.com/v1beta/${path}`, { headers: { "x-goog-api-key": key() }, signal: AbortSignal.timeout(15_000) });
  const r = await get("models?pageSize=1");
  if (!r.ok) { let m = ""; try { m = (await r.json())?.error?.message || ""; } catch { /* none */ } return { ok: false, message: `Google refused the key (${r.status}). ${m}`.slice(0, 280) }; }
  const notes = [];
  if (process.env.GOOGLE_IMAGES === "1") { const m = await get(`models/${encodeURIComponent(imageModel())}`); notes.push(m.ok ? `image model ${imageModel()} found` : `image model ${imageModel()} not found for this key (${m.status})`); }
  else notes.push("image generation is off");
  notes.push(googleVoiceEnabled() ? "voice on" : "voice off");
  return { ok: true, message: `Google accepted the key: ${notes.join(", ")}. Billing and credit are not checked here; confirm in Google Cloud → Billing.` };
}
