import { recordLive } from "./aiLive.js";
import { NG_LANGS, NG_LANG_BY } from "./nigerianLanguages.js";
import { unlimited } from "./access.js";
import { aiEnabled, config } from "./config.js";
import { overBudget } from "./cost.js";
import { db, now } from "./db.js";
import { AiError, complete } from "./engine/ai.js";
import { activeVoice, cleanKey, voiceKey } from "./voice.js";

/*
 * v1.56 Hearing Hausa. Phones turn English speech into text themselves, but almost none can do Hausa, so in Hausa the
 * microphone records a short clip and the server writes it down with a speech service that knows Hausa:
 *   HEAR_API_KEY (Keys & services → Simrah's voice) with HEAR_PROVIDER, or guessed from the key
 *     (sk-… OpenAI, AIza… Gemini, anything else ElevenLabs);
 *   otherwise the AI engine itself when it is Gemini or OpenAI;
 *   otherwise GEMINI_API_KEY, OPENAI_API_KEY or ELEVENLABS_API_KEY, or the reading-aloud voice's own key.
 * The clip is only written down: it is never kept. HEAR_BASE_URL points every service at another address (tests).
 */

const env = process.env;
const trim = (v) => String(v || "").trim().replace(/^["']+|["']+$/g, "");
export const HEAR_PROVIDERS = { gemini: "Google Gemini", openai: "OpenAI (Whisper)", elevenlabs: "ElevenLabs (Scribe)" };
const WIDER = { ar: { name: "Arabic", scribe: "ara", whisper: "ar" }, fr: { name: "French", scribe: "fra", whisper: "fr" }, sw: { name: "Swahili", scribe: "swa", whisper: "sw" }, ur: { name: "Urdu", scribe: "urd", whisper: "ur" } }; // v3.5 captions in Simcut: these are heard on the server too
const SPOKEN = { ...NG_LANG_BY, ...WIDER };
const NAMES = { ...Object.fromEntries(Object.entries(SPOKEN).map(([k, l]) => [k, l.name])), pcm: "Nigerian Pidgin" };
export const HEAR_DAILY = Math.max(10, Number.parseInt(env.HEAR_DAILY || "", 10) || 150);
const MAX_BYTES = 4 * 1048576; // about four minutes of phone speech; a turn is usually under a minute
const guess = (key) => (/^AIza/.test(key) ? "gemini" : /^sk-/.test(key) ? "openai" : "elevenlabs");

/** The service that writes speech down: { provider, key, from, ai } or null. */
export function hearService() {
  const own = cleanKey(env.HEAR_API_KEY);
  if (own) {
    const p = trim(env.HEAR_PROVIDER).toLowerCase();
    return { provider: Object.hasOwn(HEAR_PROVIDERS, p) ? p : guess(own), key: own, from: "HEAR_API_KEY" };
  }
  if (aiEnabled() && config.ai.apiKey && (config.ai.provider === "gemini" || (config.ai.provider === "openai" && !config.ai.baseUrl))) {
    return { provider: config.ai.provider, key: config.ai.apiKey, from: "AI_API_KEY", ai: true };
  }
  for (const [p, k] of [["gemini", "GEMINI_API_KEY"], ["openai", "OPENAI_API_KEY"], ["elevenlabs", "ELEVENLABS_API_KEY"]]) if (cleanKey(env[k])) return { provider: p, key: cleanKey(env[k]), from: k };
  const v = activeVoice();
  if (Object.hasOwn(HEAR_PROVIDERS, v.provider)) { const k = voiceKey(v.provider); if (k.key) return { provider: v.provider, key: k.key, from: k.from }; }
  return null;
}
export const hearOn = () => !!hearService();
/** For Administration → Simrah → Voice: what hears Hausa, where its key comes from (never the key). */
export function hearState() {
  const s = hearService();
  return s ? { on: true, provider: s.provider, name: HEAR_PROVIDERS[s.provider], from: s.from, daily: HEAR_DAILY } : { on: false, daily: HEAR_DAILY };
}

const fail = (status, message) => Object.assign(new Error(message), { status });
const base = (u) => trim(env.HEAR_BASE_URL) || u;
const prompt = (lang) => `Write down exactly what is said in this short recording. The speaker talks ${NAMES[lang] || "Hausa"}, perhaps mixed with English or Arabic words. ${lang === "ha" ? "Write the Hausa in standard spelling (with ɓ, ɗ, ƙ and ƴ where they belong) and the English words in English. " : ""}Output only the words that were said, with normal punctuation: no translation, no notes, no quotation marks. If nothing is said, output nothing.`;

async function viaGemini(s, buf, mime, lang, userId) {
  if (s.ai) {
    return complete({ system: "You write down speech accurately.", messages: [{ role: "user", parts: [{ audio: { mime, data: buf.toString("base64") } }, { text: prompt(lang) }] }], maxTokens: 1500, purpose: "hear", userId, fast: true, fresh: true });
  }
  const model = trim(env.HEAR_MODEL) || "gemini-2.5-flash";
  const res = await fetch(`${base("https://generativelanguage.googleapis.com")}/v1beta/models/${model}:generateContent`, {
    method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": s.key }, signal: AbortSignal.timeout(60000),
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ inline_data: { mime_type: mime, data: buf.toString("base64") } }, { text: prompt(lang) }] }], generationConfig: { temperature: 0, maxOutputTokens: 1500 } }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new AiError(`Gemini couldn't hear the clip (${res.status}): ${String(j.error?.message || "").slice(0, 160)}`);
  return (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
}
async function viaOpenAi(s, buf, mime, lang) {
  const form = new FormData();
  form.append("file", new Blob([buf], { type: mime }), `speech.${/mp4|m4a|aac/.test(mime) ? "m4a" : /ogg/.test(mime) ? "ogg" : /wav/.test(mime) ? "wav" : "webm"}`);
  form.append("model", trim(env.HEAR_MODEL) || "whisper-1");
  const w = lang === "pcm" ? "en" : SPOKEN[lang]?.whisper; if (w) form.append("language", w); // v2.64.7 the other Nigerian languages: Whisper works the language out
  form.append("response_format", "text");
  const res = await fetch(`${base("https://api.openai.com")}/v1/audio/transcriptions`, { method: "POST", headers: { authorization: `Bearer ${s.key}` }, body: form, signal: AbortSignal.timeout(60000) });
  const text = await res.text();
  if (!res.ok) throw new AiError(`OpenAI couldn't hear the clip (${res.status}): ${text.slice(0, 160)}`);
  return text;
}
async function viaElevenLabs(s, buf, mime, lang) {
  const form = new FormData();
  form.append("file", new Blob([buf], { type: mime }), "speech");
  form.append("model_id", trim(env.HEAR_MODEL) || "scribe_v1");
  const sc = lang === "pcm" ? "eng" : lang === "en" ? "eng" : SPOKEN[lang]?.scribe; if (sc) form.append("language_code", sc);
  form.append("tag_audio_events", "false");
  const res = await fetch(`${base("https://api.elevenlabs.io")}/v1/speech-to-text`, { method: "POST", headers: { "xi-api-key": s.key }, body: form, signal: AbortSignal.timeout(60000) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new AiError(`ElevenLabs couldn't hear the clip (${res.status}): ${String(j.detail?.message || j.detail || "").slice(0, 160)}`);
  return j.text || "";
}

/** Writes down one spoken turn. `audio` is base64. Returns { text, provider }. */
export async function hear(user, { audio, mime, lang }) {
  const s = hearService();
  if (!s) throw fail(409, "Listening in Hausa and the other Nigerian languages isn't set up yet. The administrator adds a speech key in Keys & services → Simrah's voice. Until then, type in your language.");
  const type = String(mime || "").split(";")[0].trim().toLowerCase();
  if (!/^audio\/(webm|ogg|mp4|mpeg|aac|wav|x-m4a|m4a)$/.test(type)) throw fail(415, "That recording type can't be heard. Try Chrome, or type instead.");
  const buf = Buffer.from(String(audio || ""), "base64");
  if (buf.length < 800) return { text: "", provider: s.provider };
  if (buf.length > MAX_BYTES) throw fail(413, "That was a long one! Say it in shorter parts.");
  if (s.ai && overBudget()) throw fail(402, "This month's AI budget has been used up.");
  const day = now().slice(0, 10);
  if (!unlimited(user)) {
    const n = db.get("SELECT COUNT(*) AS n FROM ai_usage WHERE user_id=? AND purpose='hear' AND created_at>=?", user.id, day)?.n || 0;
    if (n >= HEAR_DAILY) throw fail(429, "That's a lot of talking today! listening rests until tomorrow; you can still type.");
  }
  const l = Object.hasOwn(SPOKEN, lang || "") ? lang : "ha"; // v2.64.7 voice chat hears every language in nigerianLanguages.js
  let text;
  try {
    text = s.provider === "gemini" ? await viaGemini(s, buf, type, l, user.id) : s.provider === "openai" ? await viaOpenAi(s, buf, type, l) : await viaElevenLabs(s, buf, type, l);
    if (!s.ai) note(user.id, s.provider, true);
  } catch (e) {
    if (!s.ai) note(user.id, s.provider, false, e.message);
    throw fail(502, e instanceof AiError ? e.message : "The speech service didn't answer. Try again, or type instead.");
  }
  return { text: String(text || "").replace(/^["'“]+|["'”]+$/g, "").replace(/\s+/g, " ").trim().slice(0, 1000), provider: s.provider };
}
// The AI engine logs its own use; a separate speech key is logged here so the daily limit and the admin's spend lists see it.
function note(userId, provider, ok, error = null) {
  try { recordLive({ userId, model: `${provider}-hear`, task: "hear", ok, error }); } catch { /* live view is optional */ }
  try { db.run("INSERT INTO ai_usage (user_id, provider, model, purpose, ok, error, created_at) VALUES (?,?,?,?,?,?,?)", userId, provider, `${provider}-hear`, "hear", ok ? 1 : 0, error ? String(error).slice(0, 300) : null, now()); } catch { /* the log is best-effort */ }
}
