import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "./config.js";
import { now } from "./db.js";
import { getSetting, putSetting } from "./settings.js";
import { recordables, sharedKeys } from "../public/js/deen/audioGroups.js";

/*
 * v1.24 recordings for My Deen. An administrator records (or uploads) the Arabic, and a Hausa explanation, for an
 * azkar item, a du'a, a Name of Allah, a Ramadan du'a, a hadith or a Deen Academy lesson. The page squeezes each one
 * before it is sent (mono, 16 kHz, Opus at about 24 kbit/s: a minute is about 180 KB), and the server checks it is
 * really audio and keeps it in DATA_DIR/deen-audio. Learners hear it in place of the reciter or the phone's voice.
 */
export const AUDIO_LANGS = { ar: "Arabic", ha: "Hausa" };
export const AUDIO_GROUPS = ["azkar", "dua", "name", "ramadan", "hadith", "lesson", "together", "alarm"]; // v1.30 alarm: the alarm calls
export const MAX_AUDIO = 2 * 1048576; // 2 MB: about ten minutes at the page's setting

const dir = () => resolve(config.dataDir, "deen-audio");
/** "azkar:kursi" → safe for a file name; anything else is refused. */
export function audioKey(key) {
  const m = /^([a-z]+):([a-z0-9-]{1,60})$/.exec(String(key || ""));
  return m && AUDIO_GROUPS.includes(m[1]) ? `${m[1]}:${m[2]}` : null;
}
const fileOf = (key, lang) => resolve(dir(), `${key.replace(":", "__")}.${lang}`);

/** What the bytes are, from their first bytes (the browser's label is not trusted). */
export function sniffAudio(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return "audio/webm";
  if (buf.toString("ascii", 0, 4) === "OggS") return "audio/ogg";
  if (buf.toString("ascii", 4, 8) === "ftyp") return "audio/mp4";
  if (buf.toString("ascii", 0, 3) === "ID3" || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) return "audio/mpeg";
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WAVE") return "audio/wav";
  return null;
}

export const audioIndex = () => getSetting("deenAudio", {}) || {};
/** For learners: { "azkar:kursi": { ar: "v", ha: "v" } } (v changes with each new recording, for caching). */
// v1.47 a recording also plays for every item with the same Arabic (public/js/deen/audioGroups.js).
export const audioMap = () => {
  const map = Object.fromEntries(Object.entries(audioIndex()).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([l, x]) => [l, x.v]))]));
  for (const row of recordables().list) {
    if (!row.also.length) continue;
    const keys = [row.key, ...row.also.map((x) => x.key)];
    for (const lang of Object.keys(AUDIO_LANGS)) {
      const from = keys.find((k) => map[k]?.[lang]);
      if (from) for (const k of keys) if (!map[k]?.[lang]) map[k] = { ...(map[k] || {}), [lang]: map[from][lang] };
    }
  }
  return map;
};

export function saveAudio(key, lang, buf, { secs = 0, by = "" } = {}) {
  const k = audioKey(key);
  if (!k) throw Object.assign(new Error("Which recording is this for?"), { status: 400 });
  if (!AUDIO_LANGS[lang]) throw Object.assign(new Error("Arabic or Hausa?"), { status: 400 });
  if (buf.length > MAX_AUDIO) throw Object.assign(new Error("That recording is too long (limit 2 MB, about ten minutes once squeezed)."), { status: 413 });
  const type = sniffAudio(buf);
  if (!type) throw Object.assign(new Error("That file isn't a recording the app can play. Record again, or upload an MP3, M4A, OGG or WebM."), { status: 415 });
  if (type === "audio/wav" && buf.length > 600 * 1024) throw Object.assign(new Error("WAV files are very large. Let the page squeeze it first (it does this for you), or upload an MP3."), { status: 413 });
  mkdirSync(dir(), { recursive: true });
  writeFileSync(fileOf(k, lang), buf, { mode: 0o600 });
  const index = audioIndex();
  index[k] = { ...(index[k] || {}), [lang]: { type, bytes: buf.length, secs: Math.round(Number(secs) || 0), v: Date.now().toString(36), by, at: now() } };
  putSetting("deenAudio", index);
  return index[k][lang];
}

export function readAudio(key, lang) {
  const index = audioIndex();
  const k = audioKey(key) && sharedKeys(audioKey(key)).find((x) => index[x]?.[lang]);
  const meta = k && index[k]?.[lang];
  if (!meta) return null;
  const file = fileOf(k, lang);
  if (!existsSync(file)) return null;
  return { file, type: meta.type, size: statSync(file).size, v: meta.v };
}
export const audioBytes = (key, lang) => { const a = readAudio(key, lang); return a ? readFileSync(a.file) : null; };

export function deleteAudio(key, lang) {
  const k = audioKey(key);
  if (!k) return false;
  const index = audioIndex();
  if (!index[k]?.[lang]) return false;
  rmSync(fileOf(k, lang), { force: true });
  delete index[k][lang];
  if (!Object.keys(index[k]).length) delete index[k];
  putSetting("deenAudio", index);
  return true;
}

export function audioStats() {
  const index = audioIndex();
  let count = 0, bytes = 0;
  for (const v of Object.values(index)) for (const x of Object.values(v)) { count++; bytes += x.bytes || 0; }
  return { count, bytes };
}
