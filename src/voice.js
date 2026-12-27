import { createHash } from "node:crypto";
import { unlimited } from "./access.js";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { config } from "./config.js";
import { getSetting, putSetting } from "./settings.js";

/*
 * v1.22 Simrah's voice. Animated lessons, oral exams and "read aloud" used the phone's own text-to-speech, and on many
 * phones the voice it picked was the robotic built-in one. The browser side (public/js/voice.js) now picks the most
 * natural voice the phone has and paces it sentence by sentence. On top of that an administrator can switch on a
 * natural voice from a speech service (Administration → Simrah → Voice). Clips are made once per line and kept on
 * disk, so a shared lesson costs the same however many learners watch it.
 *
 * Providers (the key stays in the server's settings, never in the app):
 *   azure       Microsoft Azure Speech. Free tier of 500,000 characters a month, Nigerian voices (en-NG Ezinne, Abeo).
 *               TTS_API_KEY (or AZURE_SPEECH_KEY) and the region from the Azure portal.
 *   gemini      Google Gemini speech. Uses GEMINI_API_KEY first, then AI_API_KEY when the AI provider is Gemini,
 *               then TTS_API_KEY. The dedicated key is editable in Administration → Developer → Keys & services.
 *   openai      OpenAI speech. Uses AI_API_KEY when the AI provider is OpenAI itself, otherwise TTS_API_KEY / OPENAI_API_KEY.
 *   elevenlabs  ElevenLabs. TTS_API_KEY (or ELEVENLABS_API_KEY) and a voice id from the voice library.
 * TTS_BASE_URL points every provider at another address (only the tests change it).
 */

const env = process.env;
const trim = (v) => String(v || "").trim().replace(/^["']+|["']+$/g, "");

export const PROVIDERS = {
  device: { name: "The phone's own voice", voices: [], model: "" },
  azure: {
    name: "Microsoft Azure Speech",
    model: "",
    voices: ["en-NG-EzinneNeural", "en-NG-AbeoNeural", "en-GB-SoniaNeural", "en-GB-LibbyNeural", "en-US-AvaMultilingualNeural", "en-US-JennyNeural", "en-US-AndrewMultilingualNeural", "en-ZA-LeahNeural", "en-KE-AsiliaNeural"],
  },
  gemini: {
    name: "Google Gemini speech",
    model: "gemini-2.5-flash-preview-tts",
    voices: ["Sulafat", "Aoede", "Kore", "Leda", "Despina", "Achernar", "Vindemiatrix", "Callirrhoe", "Achird", "Puck", "Charon", "Algieba"],
  },
  openai: { name: "OpenAI speech", model: "gpt-4o-mini-tts", voices: ["coral", "nova", "shimmer", "sage", "alloy", "ballad", "verse", "ash", "echo", "onyx", "fable"] },
  elevenlabs: { name: "ElevenLabs", model: "eleven_flash_v2_5", voices: ["21m00Tcm4TlvDq8ikWAM"] },
};
/** v1.57 Languages ElevenLabs only speaks with its wide models (Eleven v4, then v3). */
export const ELEVEN_WIDE = ["ha", "yo", "ig", "ff"];
/** v2.91 The ones it accepts as a language_code. It refuses "ig" outright ("does not support language_code 'ig'"), which
 * made every Igbo line fail; Igbo is sent to the same model without a code. */
export const ELEVEN_CODES = ["ha", "yo", "ff"];
const KEY_ENV = { azure: "AZURE_SPEECH_KEY", gemini: "GEMINI_API_KEY", openai: "OPENAI_API_KEY", elevenlabs: "ELEVENLABS_API_KEY" };
export const DEFAULT_STYLE = "Speak warmly and naturally, like a kind Nigerian teacher explaining to one student: a relaxed pace, clear words, small pauses between ideas, and a smile in your voice.";
const DEFAULT = { provider: "", voice: "", model: "", region: "", style: "", rate: 0, arabicOn: true, arabicVoice: "", byLang: {} };

/* ---------- v1.44 a voice for each language ----------
 * The administrator loads the voices their speech key offers (every language the service has) and picks one for each
 * language the app speaks. A line in that language is then read by its own voice; anything else uses the main voice. */
export const APP_LANGS = [["en", "English"], ["ha", "Hausa"], ["yo", "Yoruba"], ["ig", "Igbo"], ["pcm", "Nigerian Pidgin"], ["ff", "Fulfulde"], ["ar", "Arabic"], ["fr", "French"]]; // v1.54 Fulfulde
const LANG_IDS = APP_LANGS.map(([id]) => id);
const words = (t) => ` ${String(t).toLowerCase().replace(/[^\p{L}' -]+/gu, " ")} `;
const hits = (w, list) => list.reduce((n, x) => n + (w.split(` ${x} `).length - 1), 0);
/** The language a line is most likely in (a guess from its letters and common words; English when unsure). */
export function detectLang(text) {
  const t = String(text || "");
  const letters = t.replace(/[^\p{L}]/gu, "");
  if (!letters) return "en";
  if ((t.match(/[\u0600-\u06FF]/g) || []).length > letters.length * 0.5) return "ar";
  const w = words(t);
  const n = Math.max(1, w.trim().split(/\s+/).length);
  const score = {
    ha: hits(w, ["da", "kuma", "wannan", "shi", "ita", "suna", "akwai", "ne", "ce", "yana", "tana", "domin", "amma", "zai", "za", "mu", "ku", "su", "wato", "sosai"]) + (t.match(/[ƙɗɓƘƊƁ]/g) || []).length * 2,
    yo: hits(w, ["ni", "ti", "ati", "awọn", "jẹ", "pẹlu", "fun", "si", "kan", "wa", "o", "lati", "ninu", "ṣe", "bi"]) + (t.match(/[ẹṣẸṢ]/g) || []).length * 2,
    ig: hits(w, ["nke", "ndị", "bụ", "na", "ka", "ya", "ma", "gị", "anyị", "ọ", "ihe", "maka", "dị", "nwere"]) + (t.match(/[ịụṅỊỤṄ]/g) || []).length * 2,
    pcm: hits(w, ["dey", "wetin", "una", "abeg", "dem", "sabi", "wey", "pikin", "don", "go", "wan", "make", "no", "na", "comot", "oya"]) * 1.2,
    fr: hits(w, ["le", "la", "les", "est", "et", "vous", "nous", "une", "des", "du", "dans", "pour", "c'est", "avec", "qui"]) + (t.match(/[éèêàçù]/g) || []).length,
  };
  // English words count against the others, so an English line with "no" or "go" stays English.
  const en = hits(w, ["the", "and", "is", "are", "of", "to", "in", "it", "you", "that", "this", "with", "for", "was", "be", "have", "will", "can"]);
  const [best, top] = Object.entries(score).sort((a, b) => b[1] - a[1])[0];
  return top >= 2 && top > en * 1.2 && top / n >= 0.12 ? best : "en";
}

/* The voices a speech key offers, in every language. Azure and ElevenLabs are asked; Gemini's and OpenAI's voices
 * are fixed lists that speak any language. Kept for 12 hours. */
const GEMINI_VOICES = ["Zephyr", "Puck", "Charon", "Kore", "Fenrir", "Leda", "Orus", "Aoede", "Callirrhoe", "Autonoe", "Enceladus", "Iapetus", "Umbriel", "Algieba", "Despina", "Erinome", "Algenib", "Rasalgethi", "Laomedeia", "Achernar", "Alnilam", "Schedar", "Gacrux", "Pulcherrima", "Achird", "Zubenelgenubi", "Vindemiatrix", "Sadachbia", "Sadaltager", "Sulafat"];
const OPENAI_VOICES = ["alloy", "ash", "ballad", "coral", "echo", "fable", "nova", "onyx", "sage", "shimmer", "verse", "marin", "cedar"];
const listCache = new Map();
export async function listVoices(provider, region = "") {
  if (!Object.hasOwn(PROVIDERS, provider) || provider === "device") throw Object.assign(new Error("Choose a voice service first."), { status: 400 });
  const ck = `${provider}:${region}`;
  const c = listCache.get(ck);
  if (c && Date.now() - c.at < 12 * 3_600_000) return c.voices;
  const multi = (id, name, gender = "") => ({ id, name, lang: "multi", langName: "Any language", gender, multilingual: true });
  let voices;
  if (provider === "gemini") voices = GEMINI_VOICES.map((x) => multi(x, x));
  else if (provider === "openai") voices = OPENAI_VOICES.map((x) => multi(x, x));
  else {
    const key = voiceKey(provider).key;
    if (!key) throw Object.assign(new Error(`No key for ${PROVIDERS[provider].name} yet. Add it in Developer → Keys & services → Voice.`), { status: 409 });
    if (provider === "azure") {
      const r = String(region || activeVoice().region || "").toLowerCase();
      if (!r && !env.TTS_BASE_URL) throw Object.assign(new Error("Type the Azure region first (for example westeurope)."), { status: 400 });
      const base = env.TTS_BASE_URL || `https://${r}.tts.speech.microsoft.com`;
      const { buf } = await call(`${base}/cognitiveservices/voices/list`, { headers: { "Ocp-Apim-Subscription-Key": key } }, "Azure Speech");
      voices = JSON.parse(buf.toString("utf8")).map((x) => ({ id: x.ShortName, name: `${x.LocalName || x.DisplayName}${x.LocalName && x.DisplayName && x.LocalName !== x.DisplayName ? ` (${x.DisplayName})` : ""}`, lang: x.Locale, langName: x.LocaleName || x.Locale, gender: x.Gender || "",
        multilingual: Array.isArray(x.SecondaryLocaleList) && x.SecondaryLocaleList.length > 0, also: x.SecondaryLocaleList || [] }));
    } else {
      const base = env.TTS_BASE_URL || "https://api.elevenlabs.io";
      const { buf } = await call(`${base}/v1/voices`, { headers: { "xi-api-key": key } }, "ElevenLabs");
      voices = (JSON.parse(buf.toString("utf8")).voices || []).map((x) => {
        const v = (x.verified_languages || [])[0];
        const lang = v?.locale || v?.language || x.labels?.language || "multi";
        return { id: x.voice_id, name: `${x.name}${x.labels?.accent ? ` · ${x.labels.accent}` : ""}`, lang, langName: lang === "multi" ? "Any language" : lang, gender: x.labels?.gender || "", multilingual: lang === "multi" || (x.verified_languages || []).length > 1, also: (x.verified_languages || []).map((l) => l.locale || l.language) };
      });
    }
  }
  voices.sort((a, b) => a.langName.localeCompare(b.langName) || a.name.localeCompare(b.name));
  listCache.set(ck, { at: Date.now(), voices });
  return voices;
}
/** The voices that suit one of the app's languages (by locale), with the ones that speak any language after them. */
export const voicesFor = (voices, lang) => {
  const own = voices.filter((v) => v.lang.toLowerCase().split("-")[0] === lang || (v.also || []).some((x) => String(x).toLowerCase().split("-")[0] === lang));
  return [...own, ...voices.filter((v) => v.multilingual && !own.includes(v))];
};
/** v1.24.1 female Arabic neural voices on Azure's free tier (used by My Deen until the administrator's own recordings are there). */
export const ARABIC_VOICES = ["ar-SA-ZariyahNeural", "ar-EG-SalmaNeural", "ar-AE-FatimaNeural", "ar-KW-NouraNeural", "ar-QA-AmalNeural", "ar-JO-SanaNeural", "ar-MA-MounaNeural", "ar-OM-AyshaNeural"];
const MAX_CHARS = 900;
const DAILY_CLIPS = Math.max(20, Number.parseInt(env.VOICE_DAILY_CLIPS || "", 10) || 400);
const CACHE_MB = Math.max(50, Number.parseInt(env.VOICE_CACHE_MB || "", 10) || 1000);

const clip = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");

/** What the administrator chose (empty = the server's settings: TTS_PROVIDER, TTS_VOICE, TTS_MODEL, TTS_REGION). */
export function getVoiceSettings() {
  const s = getSetting("voice", {}) || {};
  return {
    provider: Object.hasOwn(PROVIDERS, s.provider) ? s.provider : "",
    voice: clip(s.voice, 80), model: clip(s.model, 80), region: clip(s.region, 40), style: clip(s.style, 400),
    rate: Number.isFinite(s.rate) ? Math.max(-20, Math.min(20, Math.round(s.rate))) : 0,
    arabicOn: s.arabicOn !== false,
    arabicVoice: /^ar-[A-Z]{2}-[A-Za-z]+Neural$/.test(s.arabicVoice || "") ? s.arabicVoice : "",
    byLang: Object.fromEntries(Object.entries(s.byLang && typeof s.byLang === "object" ? s.byLang : {}).filter(([k, v]) => LANG_IDS.includes(k) && typeof v === "string" && /^[A-Za-z0-9._:/@-]{1,80}$/.test(v))),
  };
}

/** The voice in use: the admin's choice over the environment over the defaults. */
export function activeVoice() {
  const s = getVoiceSettings();
  const envProvider = trim(env.TTS_PROVIDER).toLowerCase();
  const provider = s.provider || (Object.hasOwn(PROVIDERS, envProvider) ? envProvider : "device");
  const p = PROVIDERS[provider];
  return {
    provider,
    voice: s.voice || trim(env.TTS_VOICE) || p.voices[0] || "",
    model: s.model || trim(env.TTS_MODEL) || p.model,
    region: (s.region || trim(env.TTS_REGION) || "").toLowerCase(),
    style: s.style || DEFAULT_STYLE,
    rate: s.rate,
  };
}

/** v1.58.1 ElevenLabs' refusals in plain words, with the fix, and which key was used (never the key itself). */
function elevenWords(status, code, msg) {
  const k = voiceKey("elevenlabs");
  const which = k.key ? `the key ending ${k.key.slice(-4)} (from ${k.from})` : "no key";
  if (code === "invalid_api_key" || (status === 401 && /invalid api key/i.test(msg))) return `ElevenLabs says ${which} isn't valid. On elevenlabs.io → Developers → API keys, make a new key (give it access to Text to Speech, Speech to Text and Voices: Write), then paste it in Keys & services → Simrah's voice → ElevenLabs key.`;
  if (code === "missing_permissions" || /missing the permission/i.test(msg)) {
    const perm = /permission (\w+)/i.exec(msg)?.[1] || "";
    const plain = { voices_write: "Voices: Write", voices_read: "Voices: Read", speech_to_text: "Speech to Text", text_to_speech: "Text to Speech", user_read: "User: Read", models_read: "Models: Read" }[perm] || perm;
    return `${which[0].toUpperCase()}${which.slice(1)} works, but isn't allowed to do this${plain ? ` (it needs ${plain})` : ""}. On elevenlabs.io → Developers → API keys, edit the key and turn that on. (ElevenLabs: ${status} ${code || ""}: ${String(msg).slice(0, 160)})`;
  }
  // v1.58.2 only ElevenLabs' own "can't clone" answer means the plan; everything else is named for what it is
  const said = ` (ElevenLabs: ${status}${code ? ` ${code}` : ""}${msg ? `: ${String(msg).slice(0, 160)}` : ""})`;
  if (/can_not_use_instant_voice_cloning|cannot_use_instant_voice_cloning/i.test(`${code} ${msg}`)) return `ElevenLabs says this account can't use instant voice cloning. If you're on Starter or higher, check you're signed in to the same account the key belongs to.${said}`;
  if (/voice_limit_reached|voice_add_edit_limit/i.test(`${code} ${msg}`)) return `Your ElevenLabs account has no free voice slots. Delete a voice you don't use on elevenlabs.io → Voices (library voices added for Hausa count too), then try again.${said}`;
  if (code === "quota_exceeded" || /quota/i.test(msg)) return `Your ElevenLabs characters for this month are used up. Top up or wait for the monthly reset.${said}`;
  if (code === "voice_not_found") return `ElevenLabs can't find that voice on this account. Load the list again and pick another.${said}`;
  return `ElevenLabs said ${status}${code ? ` (${code})` : ""}: ${msg}`;
}

/** v1.58.1 Test key: who the ElevenLabs key belongs to, its plan and characters, and what it's allowed to do. */
export async function testElevenKey() {
  const k = voiceKey("elevenlabs");
  if (!k.key) return { ok: false, from: "", message: "There's no ElevenLabs key yet. Add it in Keys & services → Simrah's voice." };
  const base = env.TTS_BASE_URL || "https://api.elevenlabs.io";
  const h = { "xi-api-key": k.key };
  const tryIt = async (name, url) => { try { const { buf } = await call(url, { headers: h }, "ElevenLabs"); return { name, ok: true, data: JSON.parse(buf.toString("utf8") || "{}") }; } catch (e) { return { name, ok: false, message: e.message, code: e.code || "", status: e.status }; } };
  const [sub, voices, lib] = await Promise.all([tryIt("Account and plan", `${base}/v1/user/subscription`), tryIt("Read your voices", `${base}/v1/voices`), tryIt("Voice library", `${base}/v1/shared-voices?page_size=1`)]);
  const invalid = [sub, voices, lib].find((x) => !x.ok && (x.code === "invalid_api_key" || /isn't valid/.test(x.message || "")));
  const s = sub.ok ? sub.data : null;
  return {
    ok: !invalid && voices.ok, from: k.from, last4: k.key.slice(-4),
    message: invalid ? invalid.message : voices.ok ? "The key works." : voices.message,
    plan: s?.tier || null, characters: s ? { used: s.character_count ?? null, limit: s.character_limit ?? null, resets: s.next_character_count_reset_unix ? new Date(s.next_character_count_reset_unix * 1000).toISOString() : null } : null,
    cloning: typeof s?.can_use_instant_voice_cloning === "boolean" ? s.can_use_instant_voice_cloning : null,
    slots: s && Number.isFinite(s.voice_limit) ? { used: s.voice_slots_used ?? null, limit: s.voice_limit } : null,
    planNote: sub.ok ? "" : /User: Read|user_read/i.test(sub.message || "") ? "The key can't read the plan (it needs User: Read). Everything else can still work." : sub.message,
    checks: [sub, voices, lib].map((x) => ({ name: x.name, ok: x.ok, message: x.ok ? (x.name === "Read your voices" ? `${(x.data.voices || []).length} voices` : "OK") : x.message })),
  };
}

/** The key for a provider, and where it came from (shown to the admin, never the key itself). */
// v1.58.1 a key pasted with a space, line break or invisible character in it is cleaned, and the provider's own key
// (ELEVENLABS_API_KEY…) wins over the shared TTS_API_KEY, which may belong to another service.
export const cleanKey = (v) => trim(v).replace(/[\s\u200B-\u200D\u2060\uFEFF]+/g, "");
export function voiceKey(provider) {
  const mine = cleanKey(env[KEY_ENV[provider]]), shared = cleanKey(env.TTS_API_KEY);
  if (mine) return { key: mine, from: KEY_ENV[provider] };
  if (provider === "gemini" && config.ai.provider === "gemini" && config.ai.apiKey) return { key: config.ai.apiKey, from: "AI_API_KEY" };
  if (provider === "openai" && config.ai.provider === "openai" && !config.ai.baseUrl && config.ai.apiKey) return { key: config.ai.apiKey, from: "AI_API_KEY" };
  if (shared) return { key: shared, from: "TTS_API_KEY" };
  return { key: "", from: "" };
}

/** Why the service voice can't be used (empty when it can). */
export function voiceProblem(v = activeVoice()) {
  if (v.provider === "device") return "";
  if (!voiceKey(v.provider).key) return v.provider === "gemini"
    ? "No Gemini key yet: add a Google Gemini API key in Administration → Developer → Keys & services → Simrah's voice, or set GEMINI_API_KEY in Setup Node.js App."
    : `No key for ${PROVIDERS[v.provider].name}: add TTS_API_KEY in Setup Node.js App and restart.`;
  if (v.provider === "azure" && !v.region && !env.TTS_BASE_URL) return "Azure needs its region (for example westeurope), shown next to the key in the Azure portal.";
  if (!v.voice) return "Choose a voice.";
  return "";
}
export const serverVoiceOn = () => { const v = activeVoice(); return v.provider !== "device" && !voiceProblem(v); };

export function saveVoiceSettings(input = {}) {
  const s = { ...DEFAULT, ...getVoiceSettings() };
  if (input.provider !== undefined) {
    if (input.provider !== "" && !Object.hasOwn(PROVIDERS, input.provider)) throw new Error("Choose one of the voice services.");
    if (input.provider !== s.provider) { s.voice = ""; s.model = ""; } // another service's voice names mean nothing here
    s.provider = input.provider;
  }
  for (const k of ["voice", "model", "region"]) if (input[k] !== undefined) {
    const v = clip(String(input[k] ?? ""), k === "region" ? 40 : 80);
    if (v && !/^[A-Za-z0-9._:/@-]+$/.test(v)) throw new Error(`The ${k} has only letters, numbers and . _ - : / @ in it.`);
    s[k] = v;
  }
  if (input.arabicOn !== undefined) s.arabicOn = !!input.arabicOn;
  if (input.arabicVoice !== undefined) {
    const v = clip(String(input.arabicVoice ?? ""), 60);
    if (v && !/^ar-[A-Z]{2}-[A-Za-z]+Neural$/.test(v)) throw new Error("Choose an Arabic voice such as ar-SA-ZariyahNeural.");
    s.arabicVoice = v;
  }
  if (input.style !== undefined) s.style = clip(String(input.style ?? ""), 400);
  if (input.byLang !== undefined) {
    const next = {};
    for (const [k, v] of Object.entries(input.byLang && typeof input.byLang === "object" ? input.byLang : {})) {
      const x = clip(String(v ?? ""), 80);
      if (!LANG_IDS.includes(k) || !x) continue;
      if (!/^[A-Za-z0-9._:/@-]+$/.test(x)) throw new Error("A voice name has only letters, numbers and . _ - : / @ in it.");
      next[k] = x;
    }
    s.byLang = next;
  }
  if (input.provider !== undefined && input.provider !== getVoiceSettings().provider && input.byLang === undefined) s.byLang = {}; // another service's voices mean nothing here
  if (input.rate !== undefined) { const n = Number(input.rate); if (!Number.isFinite(n)) throw new Error("Speed is a number."); s.rate = Math.max(-20, Math.min(20, Math.round(n))); }
  putSetting("voice", s);
  return getVoiceSettings();
}

/* ---------- making clips ---------- */

/** Text as it should be spoken: no markdown, no emoji, one line. The browser has already said symbols in words. */
export function cleanForVoice(text) {
  return String(text || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^>\s?/gm, "")
    .replace(/[*_`#|~]/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_CHARS);
}

const xml = (s) => s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]);

/** 16-bit mono PCM (what Gemini sends) in a WAV wrapper, so every browser can play it. */
export function wav(pcm, rate = 24000) {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVE", 8);
  h.write("fmt ", 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write("data", 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

async function call(url, init, what) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(45_000) });
  const buf = Buffer.from(await res.arrayBuffer());
  if (!res.ok) {
    let msg = buf.toString("utf8").slice(0, 300), code = "";
    try { const j = JSON.parse(msg); code = j.detail?.status || j.detail?.code || ""; msg = j.error?.message || j.detail?.message || (typeof j.detail === "string" ? j.detail : "") || j.message || msg; } catch { /* plain text */ }
    const e = new Error(what === "ElevenLabs" ? elevenWords(res.status, code, msg) : `${what} said ${res.status}: ${msg || res.statusText}`);
    e.status = res.status;
    e.code = code;
    throw e;
  }
  return { buf, type: (res.headers.get("content-type") || "").split(";")[0] };
}

const PROVIDE = {
  async azure(text, v, key) {
    const pct = v.rate - 4; // a touch slower than Azure's default reads more like a teacher
    const lang = /^[a-z]{2}-[A-Z]{2}/.exec(v.voice)?.[0] || "en-NG";
    const body = text.split(/(?<=[.!?؟])\s+/).map(xml).join(' <break time="280ms"/> ');
    const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${lang}"><voice name="${xml(v.voice)}"><prosody rate="${pct >= 0 ? "+" : ""}${pct}%">${body}</prosody></voice></speak>`;
    const base = env.TTS_BASE_URL || `https://${v.region}.tts.speech.microsoft.com`;
    const { buf } = await call(`${base}/cognitiveservices/v1`, {
      method: "POST",
      headers: { "Ocp-Apim-Subscription-Key": key, "Content-Type": "application/ssml+xml", "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3", "User-Agent": "learn-with-simrah" },
      body: ssml,
    }, "Azure Speech");
    return { buf, type: "audio/mpeg", ext: "mp3" };
  },
  async gemini(text, v, key) {
    const base = env.TTS_BASE_URL || "https://generativelanguage.googleapis.com";
    const { buf } = await call(`${base}/v1beta/models/${encodeURIComponent(v.model)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: `${v.style}${v.rate ? (v.rate > 0 ? " Speak a little faster than usual." : " Speak a little slower than usual.") : ""}\n\nSay:\n${text}` }] }],
        generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: v.voice } } } },
      }),
    }, "Gemini");
    const data = JSON.parse(buf.toString("utf8"));
    const part = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
    if (!part) throw new Error("Gemini sent no audio back.");
    const mime = part.inlineData.mimeType || "";
    const pcm = Buffer.from(part.inlineData.data, "base64");
    if (/wav|mpeg|mp3|ogg/.test(mime)) return { buf: pcm, type: mime, ext: /wav/.test(mime) ? "wav" : /ogg/.test(mime) ? "ogg" : "mp3" };
    return { buf: wav(pcm, Number(/rate=(\d+)/.exec(mime)?.[1]) || 24000), type: "audio/wav", ext: "wav" };
  },
  async openai(text, v, key) {
    const base = env.TTS_BASE_URL || "https://api.openai.com";
    const steer = /tts-1/.test(v.model) ? {} : { instructions: v.style };
    const { buf } = await call(`${base}/v1/audio/speech`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: v.model, voice: v.voice, input: text, response_format: "mp3", speed: 1 + v.rate / 100, ...steer }),
    }, "OpenAI");
    return { buf, type: "audio/mpeg", ext: "mp3" };
  },
  async elevenlabs(text, v, key) {
    const base = env.TTS_BASE_URL || "https://api.elevenlabs.io";
    const ask = (model, langCode) => call(`${base}/v1/text-to-speech/${encodeURIComponent(v.voice)}?output_format=mp3_44100_64`, {
      method: "POST",
      headers: { "content-type": "application/json", "xi-api-key": key },
      body: JSON.stringify({ text, model_id: model, ...(langCode ? { language_code: langCode } : {}), voice_settings: { stability: 0.45, similarity_boost: 0.75, style: 0.25, use_speaker_boost: true, speed: 1 + v.rate / 100 } }),
    }, "ElevenLabs");
    // v2.91 a language code the model doesn't take is dropped, not fatal: the words are still read in Simrah's own voice
    const say = async (model) => { try { return await ask(model, v.langCode); } catch (e) { if (!v.langCode || !/unsupported_language|language_code/i.test(`${e.code} ${e.message}`)) throw e; return ask(model); } };
    let r;
    try { r = await say(v.model); } catch (e) {
      // v1.57 an account that can't use Eleven v4 yet: Eleven v3 speaks Hausa too
      if (v.model !== "eleven_v4" || !(e.status >= 400 && e.status < 500) || e.status === 429 || e.status === 401) throw e;
      r = await say("eleven_v3");
    }
    return { buf: r.buf, type: "audio/mpeg", ext: "mp3" };
  },
};

const TYPES = { mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg" };
const dir = () => { const d = join(config.dataDir, "voice"); if (!existsSync(d)) mkdirSync(d, { recursive: true }); return d; };
const stats = { day: "", made: 0, cached: 0, failed: 0, chars: 0, lastError: "" };
const perUser = new Map();
let writes = 0;
const today = () => new Date().toISOString().slice(0, 10);
const tally = () => { if (stats.day !== today()) Object.assign(stats, { day: today(), made: 0, cached: 0, failed: 0, chars: 0 }); perUser.size > 5000 && perUser.clear(); return stats; };
export const voiceStats = () => ({ ...tally(), dailyClips: DAILY_CLIPS });

/** Keeps the clip store under VOICE_CACHE_MB by removing the clips heard least recently. */
function prune() {
  try {
    const d = dir();
    const files = readdirSync(d).map((f) => { const st = statSync(join(d, f)); return { f, size: st.size, at: st.atimeMs || st.mtimeMs }; });
    let total = files.reduce((n, x) => n + x.size, 0);
    const limit = CACHE_MB * 1024 * 1024;
    if (total <= limit) return;
    for (const x of files.sort((a, b) => a.at - b.at)) { if (total <= limit * 0.85) break; unlinkSync(join(d, x.f)); total -= x.size; }
  } catch (e) { console.warn("[voice] prune:", e.message); }
}

// v2.91 A busy moment at the speech service (429, 5xx, a dropped line, Gemini's occasional empty answer) used to hand the
// line to the phone's voice at once. It is tried again, at most four are made at a time, and two people asking for the
// same line share one request.
const making = new Map();
let active = 0; const queue = [];
const slot = async () => { if (active < 4) { active++; return; } await new Promise((ok) => queue.push(ok)); };
const free = () => { const next = queue.shift(); if (next) next(); else active--; };
const passing = (e) => !e.status || e.status === 408 || e.status === 429 || e.status >= 500;
const spent = (e) => /quota|insufficient|credit/i.test(`${e.code || ""} ${e.message || ""}`); // trying again can't help
async function provide(text, voice) {
  await slot();
  try {
    for (let n = 0; ; n++) {
      try {
        const out = await PROVIDE[voice.provider](text, voice, voiceKey(voice.provider).key);
        if (!out.buf?.length || out.buf.length < 64) throw new Error("The speech service sent back an empty clip.");
        return out;
      } catch (e) {
        if (n >= 2 || !passing(e) || spent(e) || e.name === "TimeoutError") throw e;
        await new Promise((ok) => setTimeout(ok, (n ? 1400 : 500) * RETRY_PACE));
      }
    }
  } finally { free(); }
}
const RETRY_PACE = env.TTS_BASE_URL ? 0.02 : 1; // the tests don't wait

/**
 * The clip for one line of narration: from the store when it was made before, otherwise from the speech service.
 * `user` is counted against the daily limit only when a new clip is made. Returns { buf, type, cached }.
 */
export async function speechClip(text, { user = null, voice = null, lang = "" } = {}) {
  const clean = cleanForVoice(text);
  if (!clean) throw Object.assign(new Error("Nothing to say."), { status: 400 });
  const l = LANG_IDS.includes(lang) ? lang : detectLang(clean);
  // v1.44 a line in a language that has its own voice is read by that voice.
  if (!voice) {
    voice = activeVoice();
    const own = getVoiceSettings().byLang[l];
    if (own && voice.provider !== "device") voice = { ...voice, voice: own };
  }
  // v1.57 ElevenLabs' fast model has no Hausa (or Yoruba, Igbo, Fulfulde): those lines go to Eleven v4, which speaks them
  // with a real accent instead of reading the words as English. Any ElevenLabs voice can speak them this way.
  if (voice.provider === "elevenlabs" && ELEVEN_WIDE.includes(l) && !/^eleven_v[34]/.test(voice.model)) voice = { ...voice, model: "eleven_v4", ...(ELEVEN_CODES.includes(l) ? { langCode: l } : {}) };
  const problem = voice.provider === "device" ? "The natural voice is switched off: the phone's own voice reads aloud." : voiceProblem(voice);
  if (problem) throw Object.assign(new Error(problem), { status: 409 });
  const id = createHash("sha256").update([voice.provider, voice.model, voice.voice, voice.region, voice.style, voice.rate, clean].join("\n")).digest("hex").slice(0, 40);
  const d = dir();
  for (const ext of ["mp3", "wav", "ogg"]) {
    const path = join(d, `${id}.${ext}`);
    if (existsSync(path)) { tally().cached++; return { buf: readFileSync(path), type: TYPES[ext], cached: true, id }; }
  }
  const k = user && !unlimited(user) ? `${user.id}:${today()}` : "";
  if (k) {
    const n = perUser.get(k) || 0;
    if (n >= DAILY_CLIPS) throw Object.assign(new Error("That's a lot of listening today! The natural voice rests until tomorrow; the phone's own voice carries on."), { status: 429 });
  }
  try {
    if (!making.has(id)) making.set(id, provide(clean, voice).then((out) => {
      writeFileSync(join(d, `${id}.${out.ext}`), out.buf);
      const s = tally(); s.made++; s.chars += clean.length;
      if (++writes % 200 === 0) prune();
      return out;
    }).finally(() => making.delete(id)));
    const out = await making.get(id);
    if (k) perUser.set(k, (perUser.get(k) || 0) + 1); // v2.91 only a clip that was really made counts towards the day
    return { buf: out.buf, type: out.type, cached: false, id };
  } catch (e) {
    tally().failed++;
    stats.lastError = `${new Date().toISOString().slice(0, 16).replace("T", " ")} ${e.message}`.slice(0, 300);
    throw Object.assign(e, { status: 502 }); // the learner's phone voice takes over
  }
}

/* ---------- v1.57 real Hausa voices from the ElevenLabs voice library ----------
 * The account's own voices are mostly English. The shared library has voices made by Hausa speakers: the administrator
 * hears them, picks one, and it is added to the account and set as the Hausa voice. */
const LIB_LANG = { ha: ["ha", "Hausa"], yo: ["yo", "Yoruba"], ig: ["ig", "Igbo"], ff: ["ff", "Fulah"], pcm: ["en", "Nigerian"], en: ["en", "Nigerian"] };
export async function libraryVoices(lang = "ha") {
  const key = voiceKey("elevenlabs").key;
  if (!key) throw Object.assign(new Error("Add your ElevenLabs key in Keys & services first."), { status: 409 });
  const [code, word] = LIB_LANG[lang] || LIB_LANG.ha;
  const base = env.TTS_BASE_URL || "https://api.elevenlabs.io";
  const errors = [];
  const get = async (q) => {
    try {
      const { buf } = await call(`${base}/v1/shared-voices?${new URLSearchParams({ page_size: "40", ...q })}`, { headers: { "xi-api-key": key } }, "ElevenLabs");
      return JSON.parse(buf.toString("utf8")).voices || [];
    } catch (e) { errors.push(e); return []; }
  };
  // v1.57.1 asked several ways: the library's language tags are patchy, so a Hausa speaker may be tagged only by accent,
  // or only in the name or description. Nigerian and other African voices come next: with Eleven v4 any voice speaks Hausa.
  const searches = code === "en" ? [{ accent: "nigerian" }, { search: "nigerian" }, { search: "naija" }]
    : [{ language: code }, { locale: `${code}-NG` }, { search: word }, { search: word.toLowerCase() }, { accent: word.toLowerCase() }, { accent: "nigerian" }, { search: "nigerian" }, { search: "african" }];
  const lists = await Promise.all(searches.map(get));
  const words = new RegExp(`\\b(${word}|${code === "ha" ? "hausa|kano|kaduna|arewa|northern nigeria" : word})\\b`, "i");
  const seen = new Set(), out = [];
  for (const x of lists.flat()) {
    if (!x?.voice_id || seen.has(x.voice_id)) continue;
    seen.add(x.voice_id);
    const own = (x.verified_languages || []).find((v) => String(v.language || "").toLowerCase() === code || String(v.locale || "").toLowerCase().startsWith(`${code}-`)) || null;
    const match = code !== "en" && (!!own || String(x.language || "").toLowerCase() === code || words.test(`${x.name} ${x.accent} ${x.description}`));
    out.push({ id: x.voice_id, owner: x.public_owner_id, name: String(x.name || "").slice(0, 60), gender: x.gender || "", age: x.age || "", accent: own?.accent || x.accent || "",
      language: x.language || "", about: String(x.description || "").slice(0, 200), preview: own?.preview_url || x.preview_url || "", used: x.usage_character_count_1y || 0, match });
  }
  if (!out.length && errors.length) {
    const e = errors[0];
    const why = e.status === 401 || /permission|missing_permissions|voices_read/i.test(e.message)
      ? "Your ElevenLabs key isn't allowed to read voices. On elevenlabs.io → Developers → API keys, edit the key and set Voices to Read (or Access), then try again."
      : `ElevenLabs didn't answer the search: ${e.message}`;
    throw Object.assign(new Error(why), { status: 502 });
  }
  return out.sort((a, b) => Number(b.match) - Number(a.match) || b.used - a.used).slice(0, 40);
}
/** Adds a library voice to the account and makes it the voice for `lang`. Returns its id in the account. */
export async function useLibraryVoice({ owner, id, name, lang = "ha", pasted = false }) {
  const key = voiceKey("elevenlabs").key;
  if (!key) throw Object.assign(new Error("Add your ElevenLabs key in Keys & services first."), { status: 409 });
  // v1.57.1 a voice ID pasted from elevenlabs.io (after "Add to my voices" there) is used as it is
  if (pasted) {
    const v = String(id || "").trim();
    if (!/^[A-Za-z0-9]{10,40}$/.test(v)) throw Object.assign(new Error("A voice ID is 20 letters and numbers, like 21m00Tcm4TlvDq8ikWAM."), { status: 400 });
    if (!LANG_IDS.includes(lang)) throw Object.assign(new Error("Unknown language."), { status: 400 });
    saveVoiceSettings({ byLang: { ...getVoiceSettings().byLang, [lang]: v } });
    return v;
  }
  if (!/^[A-Za-z0-9]{6,80}$/.test(String(owner || "")) || !/^[A-Za-z0-9]{6,80}$/.test(String(id || ""))) throw Object.assign(new Error("Pick a voice from the list."), { status: 400 });
  if (!LANG_IDS.includes(lang)) throw Object.assign(new Error("Unknown language."), { status: 400 });
  const base = env.TTS_BASE_URL || "https://api.elevenlabs.io";
  let voiceId = id;
  try {
    const { buf } = await call(`${base}/v1/voices/add/${owner}/${id}`, { method: "POST", headers: { "content-type": "application/json", "xi-api-key": key }, body: JSON.stringify({ new_name: `${String(name || "Voice").slice(0, 40)} (Simrah ${lang})` }) }, "ElevenLabs");
    voiceId = JSON.parse(buf.toString("utf8")).voice_id || id;
  } catch (e) {
    if (!/already|exists/i.test(e.message)) throw Object.assign(e, { status: e.status === 422 || e.status === 400 ? 400 : 502 });
  }
  saveVoiceSettings({ byLang: { ...getVoiceSettings().byLang, [lang]: voiceId } });
  listCache.clear?.();
  return voiceId;
}

/* ---------- v1.58 Simrah's own voice: an ElevenLabs instant voice clone ----------
 * The administrator uploads or records a few minutes of the speaker reading aloud, confirms the speaker agreed, and the
 * recordings go once to their own ElevenLabs account (POST /v1/voices/add), which makes the voice. It then becomes
 * Simrah's main voice and, if chosen, her Hausa voice (spoken through Eleven v4). The recordings are not kept here. */
const CLONE_TYPES = /^audio\/(mpeg|mp3|mp4|m4a|x-m4a|aac|wav|x-wav|wave|webm|ogg|flac)$/;
export async function cloneVoice({ name, speaker, files, consent, main = true, hausa = true, cleanNoise = false }, admin = null) {
  const key = voiceKey("elevenlabs").key;
  if (!key) throw Object.assign(new Error("Add your ElevenLabs key in Keys & services first."), { status: 409 });
  const who = String(speaker || "").trim().slice(0, 60);
  if (!who) throw Object.assign(new Error("Write the name of the person whose voice this is."), { status: 400 });
  if (consent !== true) throw Object.assign(new Error(`Tick the box to confirm ${who} agreed to their voice being used.`), { status: 400 });
  const list = (Array.isArray(files) ? files : []).slice(0, 5).map((f) => ({ type: String(f?.mime || "").split(";")[0].trim().toLowerCase(), buf: Buffer.from(String(f?.data || ""), "base64"), name: String(f?.name || "sample").replace(/[^\w. -]+/g, "").slice(0, 60) || "sample" }));
  if (!list.length) throw Object.assign(new Error("Add at least one recording."), { status: 400 });
  for (const f of list) {
    if (!CLONE_TYPES.test(f.type)) throw Object.assign(new Error(`${f.name}: use an audio file (MP3, M4A, WAV, WebM or OGG).`), { status: 400 });
    if (f.buf.length < 20000) throw Object.assign(new Error(`${f.name} is too short. Record at least 30 seconds of clear speech.`), { status: 400 });
    if (f.buf.length > 11 * 1048576) throw Object.assign(new Error(`${f.name} is over 10 MB. Use a shorter clip or MP3.`), { status: 400 });
  }
  if (list.reduce((n, f) => n + f.buf.length, 0) > 25 * 1048576) throw Object.assign(new Error("The recordings come to more than 25 MB. Use fewer or shorter ones."), { status: 400 });
  const form = new FormData();
  form.append("name", String(name || `Simrah (${who})`).slice(0, 80));
  form.append("description", `Simrah's voice, recorded by ${who}, who agreed to its use in the app.`.slice(0, 300));
  form.append("remove_background_noise", cleanNoise ? "true" : "false");
  form.append("labels", JSON.stringify({ use: "Simrah", consent: "speaker agreed" }));
  for (const f of list) form.append("files", new Blob([f.buf], { type: f.type }), f.name);
  const base = env.TTS_BASE_URL || "https://api.elevenlabs.io";
  // v1.58.2 ask the account first: a clear answer when cloning is off or every voice slot is used
  try {
    const { buf } = await call(`${base}/v1/user/subscription`, { headers: { "xi-api-key": key } }, "ElevenLabs");
    const sub = JSON.parse(buf.toString("utf8"));
    if (sub.can_use_instant_voice_cloning === false) throw Object.assign(new Error(`ElevenLabs says this account (plan: ${sub.tier || "unknown"}) can't use instant voice cloning. If you pay for Starter or higher, make the API key on that same account.`), { status: 400, plan: true });
    if (Number.isFinite(sub.voice_limit) && Number.isFinite(sub.voice_slots_used) && sub.voice_slots_used >= sub.voice_limit) throw Object.assign(new Error(`All ${sub.voice_limit} voice slots on your ElevenLabs account are used. Delete a voice you don't use on elevenlabs.io → Voices (library voices added for Hausa count too), then try again.`), { status: 400, plan: true });
  } catch (e) { if (e.plan) throw e; /* the key may not read the plan: try the clone anyway */ }
  let out;
  try {
    const { buf } = await call(`${base}/v1/voices/add`, { method: "POST", headers: { "xi-api-key": key }, body: form }, "ElevenLabs");
    out = JSON.parse(buf.toString("utf8"));
  } catch (e) {
    throw Object.assign(new Error(e.message), { status: e.status === 422 || e.status === 400 ? 400 : 502 }); // v1.58.1 already in plain words
  }
  const id = out.voice_id;
  if (!id) throw Object.assign(new Error("ElevenLabs didn't send back the new voice."), { status: 502 });
  const s = getVoiceSettings();
  saveVoiceSettings({ ...(main ? { provider: "elevenlabs", voice: id } : {}), byLang: { ...s.byLang, ...(hausa ? { ha: id } : {}) } });
  const clones = (getSetting("voiceClones", []) || []).filter((c) => c.id !== id);
  putSetting("voiceClones", [{ id, name: String(name || "").slice(0, 80) || `Simrah (${who})`, speaker: who, at: new Date().toISOString(), by: admin?.name || "", verify: !!out.requires_verification }, ...clones].slice(0, 10));
  listCache.clear();
  return { id, requiresVerification: !!out.requires_verification };
}
export const voiceClones = () => getSetting("voiceClones", []) || [];

/* ---------- v1.24.1 Arabic for My Deen ---------- */

/** The Azure Arabic voice, or null when it can't be used. It needs only an Azure key and region, whatever the main voice is. */
export function arabicVoice() {
  const s = getVoiceSettings();
  const base = activeVoice();
  const v = { provider: "azure", voice: s.arabicVoice || ARABIC_VOICES[0], model: "", region: base.region, style: "", rate: -6 };
  return { on: s.arabicOn, voice: v, problem: s.arabicOn ? voiceProblem(v) : "Switched off." };
}
const ARABIC_RE = /[\u0600-\u06FF]/;
/** True for a line that is Arabic with at most a little punctuation around it: the only thing the Arabic endpoint will say. */
export const isArabicLine = (t) => { const x = String(t || "").trim(); return x.length > 1 && x.length <= 600 && ARABIC_RE.test(x) && !/[A-Za-z]{3,}/.test(x); };

/** One Arabic line (a dua, a dhikr, a hadith, a Name) in the female Arabic voice, made once and kept for every learner. */
export async function arabicClip(text, { user = null } = {}) {
  if (!isArabicLine(text)) throw Object.assign(new Error("That isn't Arabic text."), { status: 400 });
  const a = arabicVoice();
  if (a.problem) throw Object.assign(new Error(a.problem), { status: 409 });
  return speechClip(text, { user, voice: a.voice });
}

/** For Administration → Simrah → Voice. */
export function voiceState() {
  const v = activeVoice();
  return {
    settings: getVoiceSettings(), active: v, on: serverVoiceOn(), problem: voiceProblem(v), keyFrom: v.provider === "device" ? "" : voiceKey(v.provider).from,
    providers: Object.fromEntries(Object.entries(PROVIDERS).map(([id, p]) => [id, { name: p.name, voices: p.voices, model: p.model, key: id === "device" ? true : !!voiceKey(id).key }])),
    arabic: { ...(({ on, problem, voice }) => ({ on, problem, voice: voice.voice }))(arabicVoice()), voices: ARABIC_VOICES, ready: !arabicVoice().problem },
    langs: APP_LANGS, clones: voiceClones(), defaultStyle: DEFAULT_STYLE, env: { provider: trim(env.TTS_PROVIDER), region: trim(env.TTS_REGION) }, stats: voiceStats(),
  };
}
