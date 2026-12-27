// v1.61 Simrah Translate: type, speak or snap text and Simrah translates it into Nigerian and world languages.
// Kept cheap like Identify (src/identify.js):
//   - one short call on the fast model per new text or photo, no web search;
//   - every translation is kept for everyone by its text and target language, so "good morning" into Hausa, or the
//     same notice photographed by two students, is paid for once;
//   - speech is written down on the phone (Hausa on the server, as in Talk to Simrah), so speaking costs nothing extra;
//   - photos are shrunk on the phone to 1280 px; the text is read and translated in the same call;
//   - a daily number of new translations per plan (Plans → "New translations a day").
import { createHash, randomUUID } from "node:crypto";
import { db, json, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { completeJson } from "./engine/ai.js";

// [code, English name, own name, speech code for the phone]
export const LANGUAGES = [
  ["en", "English", "English", "en-NG"], ["ha", "Hausa", "Hausa", "ha-NG"], ["yo", "Yoruba", "Yorùbá", "yo-NG"], ["ig", "Igbo", "Igbo", "ig-NG"],
  ["pcm", "Nigerian Pidgin", "Naijá", "en-NG"], ["ff", "Fulfulde", "Fulfulde", "ff"], ["kr", "Kanuri", "Kanuri", "kr"], ["efi", "Efik", "Efik", "efi"],
  ["tiv", "Tiv", "Tiv", "tiv"], ["ar", "Arabic", "العربية", "ar-SA"], ["fr", "French", "Français", "fr-FR"], ["es", "Spanish", "Español", "es-ES"],
  ["pt", "Portuguese", "Português", "pt-PT"], ["de", "German", "Deutsch", "de-DE"], ["zh", "Chinese (Mandarin)", "中文", "zh-CN"], ["hi", "Hindi", "हिन्दी", "hi-IN"],
  ["sw", "Swahili", "Kiswahili", "sw-KE"], ["tw", "Twi", "Twi", "ak-GH"], ["tr", "Turkish", "Türkçe", "tr-TR"], ["ru", "Russian", "Русский", "ru-RU"],
  ["it", "Italian", "Italiano", "it-IT"], ["ja", "Japanese", "日本語", "ja-JP"], ["ko", "Korean", "한국어", "ko-KR"], ["ur", "Urdu", "اردو", "ur-PK"],
];
const NAME = Object.fromEntries(LANGUAGES.map(([c, n]) => [c, n]));
const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const MAX_TEXT = 2000;
const MAX_IMAGE = 2.2 * 1048576;

let ready = false;
export function ensureTranslate() {
  if (ready) return;
  db.exec(`CREATE TABLE IF NOT EXISTS translate_cache (key TEXT PRIMARY KEY, result TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS translate_history (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, src TEXT, result TEXT NOT NULL, to_lang TEXT NOT NULL, saved INTEGER NOT NULL DEFAULT 0, paid INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS translate_history_user ON translate_history (user_id, created_at);`);
  ready = true;
}

const SYSTEM = `You are Simrah, an expert translator for Nigerian learners. You translate accurately and naturally between English, Nigerian languages (Hausa, Yoruba, Igbo, Nigerian Pidgin, Fulfulde, Kanuri, Efik, Tiv) and world languages. Use standard spelling (Hausa with ɓ, ɗ, ƙ, ƴ; Yoruba and Igbo with their tone marks and dots). Keep names, numbers and formatting. Translate the meaning, not word for word, but don't add or leave out anything. If something can't be translated well (an idiom, a technical word), keep it understandable and explain in notes.`;
const SCHEMA = (to) => `{
 "detected": "the language of the original, in English (e.g. Hausa)",
 "original": "the original text exactly as read (for a photo: all the readable text in reading order)",
 "translation": "the translation into ${NAME[to]}",
 "pronunciation": "${["ar", "zh", "hi", "ja", "ko", "ru", "ur"].includes(to) ? "how to say the translation in Latin letters" : "empty"}",
 "notes": "at most 2 short notes on idioms, formal/informal or words with no exact match (empty if none)"
}`;
const clean = (r, original = "") => ({
  detected: str(r?.detected, 40), original: str(r?.original, 4000) || original, translation: str(r?.translation, 6000),
  pronunciation: str(r?.pronunciation, 3000), notes: str(r?.notes, 400),
});

const dayStart = () => new Date(Date.now() - 24 * 3600_000).toISOString();
export const trToday = (user) => { ensureTranslate(); return db.get("SELECT COUNT(*) AS n FROM translate_history WHERE user_id=? AND paid=1 AND created_at>=?", user.id, dayStart()).n; };

function remember(user, kind, src, result, to, paid) {
  const id = "tr_" + randomUUID();
  db.run("INSERT INTO translate_history (id, user_id, kind, src, result, to_lang, saved, paid, created_at) VALUES (?,?,?,?,?,?,0,?,?)", id, user.id, kind, src, json(result), to, paid ? 1 : 0, now());
  // Keep the last 150 (saved ones stay).
  db.run("DELETE FROM translate_history WHERE user_id=? AND saved=0 AND id NOT IN (SELECT id FROM translate_history WHERE user_id=? ORDER BY created_at DESC LIMIT 150)", user.id, user.id);
  return id;
}

/** `limit` runs only before a translation that has to be paid for. */
export async function translateText(user, { text, to, from = "", kind = "text", limit = () => {} }) {
  ensureTranslate();
  const t = str(text, MAX_TEXT + 1);
  if (!t) throw new HttpError(400, "Type, say or snap something to translate.");
  if (t.length > MAX_TEXT) throw new HttpError(400, `That's a lot! Translate up to ${MAX_TEXT.toLocaleString()} characters at a time.`);
  if (!NAME[to]) throw new HttpError(400, "Choose the language to translate into.");
  const key = createHash("sha256").update(`t|${from}|${to}|${t.replace(/\s+/g, " ").toLowerCase()}`).digest("hex");
  let result = parse(db.get("SELECT result FROM translate_cache WHERE key=?", key)?.result, null);
  const paid = !result;
  if (!result) {
    limit();
    const raw = await completeJson({
      system: SYSTEM, purpose: "translate", userId: user.id, fast: true, maxTokens: Math.min(3000, 250 + Math.ceil(t.length * 1.4)),
      messages: [{ role: "user", parts: [{ text: `Translate into ${NAME[to]}${from && NAME[from] ? ` from ${NAME[from]}` : ""}.\n<text>\n${t}\n</text>\nReturn ONLY a JSON object with these keys:\n${SCHEMA(to)}` }] }],
    });
    result = clean(raw || {}, t);
    if (!result.translation) throw new HttpError(502, "The translation came back empty. Try again.");
    db.run("INSERT OR REPLACE INTO translate_cache (key, result, created_at) VALUES (?,?,?)", key, json(result), now());
  }
  result = { ...result, original: result.original || t, to, toName: NAME[to] };
  return { id: remember(user, kind, t.slice(0, 600), result, to, paid), ...result, cached: !paid };
}

/** Text in a photo (a notice, a page, a label), read and translated in one call. */
export async function translatePhoto(user, { image, to, limit = () => {} }) {
  ensureTranslate();
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(image || ""));
  if (!m) throw new HttpError(400, "Send a photo (JPG or PNG).");
  if (m[2].length > MAX_IMAGE) throw new HttpError(413, "That photo is too large. Take it again from the app so it can be made smaller.");
  if (!NAME[to]) throw new HttpError(400, "Choose the language to translate into.");
  const key = createHash("sha256").update(`p|${to}|`).update(m[2]).digest("hex");
  let result = parse(db.get("SELECT result FROM translate_cache WHERE key=?", key)?.result, null);
  const paid = !result;
  if (!result) {
    limit();
    const raw = await completeJson({
      system: SYSTEM, purpose: "translate-photo", userId: user.id, fast: true, maxTokens: 2500,
      messages: [{ role: "user", parts: [{ image: { mime: m[1], data: m[2] } }, { text: `Read all the text in this photo and translate it into ${NAME[to]}. If there is no readable text, return {"translation": ""}.\nReturn ONLY a JSON object with these keys:\n${SCHEMA(to)}` }] }],
    });
    result = clean(raw || {});
    if (!result.translation) throw new HttpError(422, "Simrah couldn't find any text to read in that photo. Get closer, in good light.");
    db.run("INSERT OR REPLACE INTO translate_cache (key, result, created_at) VALUES (?,?,?)", key, json(result), now());
  }
  result = { ...result, to, toName: NAME[to] };
  return { id: remember(user, "photo", result.original.slice(0, 600), result, to, paid), ...result, cached: !paid };
}

export function history(user) {
  ensureTranslate();
  return db.all("SELECT id, kind, to_lang, saved, result, created_at FROM translate_history WHERE user_id=? ORDER BY saved DESC, created_at DESC LIMIT 100", user.id)
    .map((r) => ({ id: r.id, kind: r.kind, to: r.to_lang, toName: NAME[r.to_lang], saved: !!r.saved, at: r.created_at, ...parse(r.result, {}) }));
}
export function saveHistory(user, id, saved) {
  ensureTranslate();
  if (!db.run("UPDATE translate_history SET saved=? WHERE id=? AND user_id=?", saved ? 1 : 0, String(id), user.id).changes) throw new HttpError(404, "Not found.");
  return { ok: true };
}
export function removeHistory(user, id) { ensureTranslate(); db.run("DELETE FROM translate_history WHERE id=? AND user_id=?", String(id), user.id); return { ok: true }; }
