// v1.28 My Deen with no connection, and with less data.
//
// Already offline before 1.28: prayer times (worked out on the phone), the azkar and duas text, Deen Academy
// lessons (they are part of the app's files) and ticking prayers. Added here:
//   - the whole Qur'an text (Arabic, English, Hausa) saved on the phone in one go, or each surah once it is opened;
//   - the reciter's audio for the azkar, and for any surah the learner chooses, kept in Cache Storage "lwm-audio-v1"
//     (sw.js plays a saved recitation from the phone);
//   - the Arabic voice clips, kept after the first time they are heard instead of being fetched again;
//   - bookmarks, the Friday al-Kahf tick and finished Deen Academy lessons, kept on the phone while offline and sent
//     when the connection is back.
// With the data saver on, recitations stream at 64 kbps (about half the data) and fall back to 128 if needed.
import { lowData } from "./datameter.js";
import { state } from "./main.js";
import { ayahFile, reciterById } from "./deen/reciters.js";
import { SESSIONS } from "./deen/azkar.js";
import { DUA_GROUPS } from "./deen/duas.js";
import { SURAHS, fromGlobal, globalAyah } from "./deen/quran.js";
import { DEEN_LANG_NAMES } from "./talkLangs.js";

export const AUDIO = "lwm-audio-v1";
const DATA = "lwm-data-v1";
const REPLAY = "lwm-deen-replay";
const MARKS = "lwm-deen-offline";
const hasCaches = () => "caches" in window;
const RECITER = "https://cdn.islamic.network/quran/audio";

// v1.30: the reciter the administrator chose (state.config.reciter), at the lighter of its bitrates with the data
// saver on, else the fuller one.
// v2.22 a learner's own choice in the Qur'an reader wins (kept on this phone); a full-surah reciter is only for the
// reader, so the azkar, downloads and this helper use an ayah-by-ayah voice (the learner's, else the administrator's).
export const chosenReciterId = () => { try { return localStorage.getItem("quran-reciter") || ""; } catch { return ""; } };
export const readerReciter = () => reciterById(chosenReciterId() || state.config?.reciter);
const reciter = () => { const mine = readerReciter(); return mine.mode === "ayah" ? mine : reciterById(state.config?.reciter); };
/** The reciter's audio for one ayah (its number in the whole Qur'an). `kbps` 64 means "the lighter file", 128 "the fuller". */
export const recitationUrl = (g, kbps = lowData() ? 64 : 128) => { const r = reciter(); const { surah, ayah } = fromGlobal(g); return ayahFile(r.mode === "ayah" ? r : reciterById("ar.alafasy"), { g, surah, ayah, light: kbps <= 64 }); };
void RECITER;

/** If the lighter 64 kbps file can't be played, tries the 128 one once before the player's own error handling runs. */
export function withFallback(audio) {
  audio.addEventListener("error", (e) => {
    const src = audio.currentSrc || audio.src || "";
    const m = /islamic\.network\/quran\/audio\/(\d+)\//.exec(src);
    // Tries the reciter's other bitrate once (the lighter file may be missing for a verse).
    const other = m && (reciter().kbps || []).find((k) => String(k) !== m[1]);
    if (!other || audio.dataset.fellBack === src) return;
    e.stopImmediatePropagation();
    const next = src.replace(`/audio/${m[1]}/`, `/audio/${other}/`);
    audio.dataset.fellBack = next;
    audio.src = next;
    audio.play().catch(() => {});
  });
  return audio;
}

/* ---------- the Arabic voice clips ---------- */

const hash = (s) => {
  let a = 0x811c9dc5, b = 0x1505;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = (Math.imul(b, 33) + c) >>> 0; }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
};
const clipKey = (text) => `/offline/say/${hash(text)}`;

/** A clip saved on the phone, as a blob: address, or null. */
export async function savedClip(text) {
  if (!hasCaches()) return null;
  try { const r = await (await caches.open(AUDIO)).match(clipKey(text)); return r ? URL.createObjectURL(await r.blob()) : null; } catch { return null; }
}
export async function keepClip(text, blob) {
  if (!hasCaches()) return;
  try { await (await caches.open(AUDIO)).put(clipKey(text), new Response(blob, { headers: { "content-type": blob.type || "audio/mpeg", "x-wire-bytes": String(blob.size) } })); } catch { /* full */ }
}

/* ---------- what the learner did while offline ---------- */

const readReplay = () => { try { return JSON.parse(localStorage.getItem(REPLAY) || "[]"); } catch { return []; } };
const writeReplay = (l) => { try { localStorage.setItem(REPLAY, JSON.stringify(l.slice(-300))); } catch { /* full */ } };
export const pendingDeen = () => readReplay().length;

const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/** offline.js asks here first for My Deen requests made with no connection. Undefined: not one of ours. */
export function offlineDeenAnswer(method, path, body = {}) {
  if (method !== "POST") return undefined;
  const keep = () => writeReplay([...readReplay(), { path, body, at: new Date().toISOString() }]);
  if (path === "/api/deen/quran/read") {
    // Only the latest bookmark matters, so an older one waiting to be sent is replaced.
    writeReplay(readReplay().filter((x) => x.path !== path || x.body.day !== body.day));
    keep();
    return { offline: true, gained: 0 };
  }
  if (path === "/api/deen/kahf") { keep(); return { offline: true, day: localDay() }; }
  if (/^\/api\/deen\/school\/[^/]+$/.test(path)) { keep(); return { offline: true }; }
  return undefined;
}

let flushing = null;
/** Sends what was kept, oldest first. Anything the server turns down (say, al-Kahf after Friday has passed) is dropped. */
export function flushDeen() {
  if (navigator.onLine === false || !pendingDeen()) return Promise.resolve(0);
  return (flushing ??= (async () => {
    let sent = 0;
    try {
      for (const item of readReplay()) {
        const res = await fetch(item.path, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(item.body) });
        if (res.status === 401 || res.status >= 500) break;
        writeReplay(readReplay().filter((x) => x.at !== item.at || x.path !== item.path));
        if (res.ok) sent++;
      }
    } catch { /* still offline */ } finally { flushing = null; }
    if (sent) window.dispatchEvent(new CustomEvent("deen-synced", { detail: sent }));
    return sent;
  })());
}

/* ---------- saving My Deen on the phone ---------- */

const AZKAR_AYAHS = () => {
  const out = new Set([1]); // the basmala, said before a surah recited from its start
  const add = (q) => { if (q) for (let a = q.a[0]; a <= q.a[1]; a++) out.add(globalAyah(q.s, a)); };
  for (const s of Object.values(SESSIONS)) for (const it of s.items) add(it.quran);
  for (const g of DUA_GROUPS) for (const d of g.duas) add(d.quran);
  return [...out];
};
/** About 90 KB an ayah at 64 kbps (the reciter's whole Qur'an is roughly 550 MB at that rate). */
export const AYAH_BYTES = 90 * 1024;
export const surahAudioSize = (n) => (SURAHS[n - 1]?.ayahs || 0) * AYAH_BYTES;

async function fetchAudio(url) {
  try {
    const r = await fetch(url, { mode: "cors", credentials: "omit" });
    if (r.ok) return r;
  } catch { /* no CORS on the reciter's server: keep it the way the player would load it */ }
  const r = await fetch(url, { mode: "no-cors", credentials: "omit" });
  if (r.type === "opaque" || r.ok) return r;
  throw new Error("not saved");
}

/** Saves a list of recitations (64 kbps), skipping ones already saved. onProgress(done, total). */
async function saveAyahs(list, onProgress, signal) {
  const cache = await caches.open(AUDIO);
  let done = 0, failed = 0;
  for (const g of list) {
    if (signal?.aborted) break;
    const url = recitationUrl(g, 64);
    if (!(await cache.match(url)) && !(await cache.match(recitationUrl(g, 128)))) {
      try { await cache.put(url, await fetchAudio(url)); } catch { failed++; }
    }
    onProgress?.(++done, list.length);
  }
  return { done, failed };
}

/** The azkar recitations and the administrator's recordings, so every azkar session plays offline. */
export async function saveAzkarAudio({ map = {}, onProgress, signal } = {}) {
  if (!hasCaches()) throw new Error("This phone can't save files for offline use.");
  const recordings = Object.entries(map).flatMap(([key, langs]) => Object.keys(langs || {}).map((lang) => `/api/deen/audio/${encodeURIComponent(key)}/${lang}?v=${langs[lang]}`));
  const ayahs = AZKAR_AYAHS();
  const total = ayahs.length + recordings.length;
  const r = await saveAyahs(ayahs, (d) => onProgress?.(d, total), signal);
  const data = await caches.open(DATA);
  let i = ayahs.length;
  for (const url of recordings) {
    if (signal?.aborted) break;
    try { if (!(await data.match(url))) { const res = await fetch(url, { credentials: "same-origin" }); if (res.ok) await data.put(url, res); } } catch { r.failed++; }
    onProgress?.(++i, total);
  }
  markSaved("azkar");
  return r;
}

/** The text of all 114 surahs (Arabic, English and Hausa). */
export async function saveQuranText({ onProgress, signal } = {}) {
  if (!hasCaches()) throw new Error("This phone can't save files for offline use.");
  const cache = await caches.open(DATA);
  let failed = 0, inRow = 0;
  for (let n = 1; n <= 114; n++) {
    if (signal?.aborted) break;
    if (inRow >= 6) throw new Error("The Qur'an text couldn't be fetched just now. What was saved stays; try again later.");
    const path = `/api/deen/quran/${n}`;
    if (!(await cache.match(path))) {
      try {
        const res = await fetch(path, { credentials: "same-origin" });
        if (!res.ok) throw new Error(String(res.status));
        await cache.put(path, new Response(await res.text(), { headers: { "content-type": "application/json; charset=utf-8", "x-saved-at": new Date().toISOString() } }));
        inRow = 0;
      } catch { failed++; inRow++; }
    }
    onProgress?.(n, 114);
  }
  if (!failed) markSaved("quran");
  return { failed };
}

/** Every ayah of one surah, to listen to with no connection. */
export async function saveSurahAudio(n, { onProgress, signal } = {}) {
  if (!hasCaches()) throw new Error("This phone can't save files for offline use.");
  const count = SURAHS[n - 1]?.ayahs || 0;
  const list = Array.from({ length: count }, (_, i) => globalAyah(n, i + 1));
  if (n !== 1 && n !== 9) list.unshift(1);
  return saveAyahs(list, onProgress, signal);
}

export async function removeSurahAudio(n) {
  const cache = await caches.open(AUDIO);
  const count = SURAHS[n - 1]?.ayahs || 0;
  const keep = new Set(AZKAR_AYAHS());
  for (let a = 1; a <= count; a++) {
    const g = globalAyah(n, a);
    if (keep.has(g)) continue;
    await cache.delete(recitationUrl(g, 64));
    await cache.delete(recitationUrl(g, 128));
  }
}

/** Which surahs have all their recitation saved, which have their text, and how much the saved audio takes. */
export async function deenOfflineStatus() {
  const out = { text: 0, audioSurahs: [], audioFiles: 0, clips: 0, azkar: false, saved: savedMarks() };
  if (!hasCaches()) return out;
  try {
    const data = await caches.open(DATA);
    for (const req of await data.keys()) if (/\/api\/deen\/quran\/\d+$/.test(new URL(req.url).pathname)) out.text++;
    const have = new Set();
    for (const req of await (await caches.open(AUDIO)).keys()) {
      const u = new URL(req.url);
      const m = new RegExp(`/audio/\\d+/${reciter().id.replace(".", "\\.")}/(\\d+)\\.mp3$`).exec(u.pathname);
      if (m) { have.add(Number(m[1])); out.audioFiles++; } else if (u.pathname.startsWith("/offline/say/")) out.clips++;
    }
    out.azkar = AZKAR_AYAHS().every((g) => have.has(g));
    for (let n = 1; n <= 114; n++) {
      const count = SURAHS[n - 1]?.ayahs || 0;
      let all = count > 0;
      for (let a = 1; all && a <= count; a++) all = have.has(globalAyah(n, a));
      if (all) out.audioSurahs.push(n);
    }
  } catch { /* storage unavailable */ }
  return out;
}

/** Removes the saved recitations and voice clips (the Qur'an text is small and stays). */
export async function clearDeenAudio() {
  if (hasCaches()) await caches.delete(AUDIO).catch(() => {});
  const { school } = savedMarks();
  writeMarks(school ? { school } : {});
}

/** Removes this account's saved Deen audio and queued offline activity from a shared device. */
export async function clearDeenOffline() {
  try { localStorage.removeItem(REPLAY); localStorage.removeItem(MARKS); } catch { /* storage may be blocked */ }
  if (hasCaches()) await caches.delete(AUDIO).catch(() => {});
}

function savedMarks() { try { return JSON.parse(localStorage.getItem(MARKS) || "{}"); } catch { return {}; } }
function writeMarks(m) { try { localStorage.setItem(MARKS, JSON.stringify(m)); } catch { /* full */ } }
function markSaved(what) { writeMarks({ ...savedMarks(), [what]: new Date().toISOString() }); }

/* ---------- v1.64 Deen Academy on the phone ---------- */

const SCHOOL_LANG = () => { try { const v = localStorage.getItem("deen-lang") || ""; return v in DEEN_LANG_NAMES ? v : ""; } catch { return ""; } };
const keepJson = (cache, path, data) => cache.put(path, new Response(JSON.stringify(data), { headers: { "content-type": "application/json; charset=utf-8", "x-saved-at": new Date().toISOString() } }));

/** What saving Deen Academy would take: { items, pages, written, waiting, bytes } from the server. */
export async function deenSchoolPlan() {
  const lang = SCHOOL_LANG();
  const r = await fetch(`/api/deen/school/offline${lang ? `?lang=${lang}` : ""}`, { credentials: "same-origin" });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Deen Academy couldn't be prepared just now.");
  return r.json();
}

/**
 * Keeps the learner's whole Deen Academy on the phone: the school's pages, the transcript and report, and every lesson
 * that is written, in the language they read it in. Lessons are fetched 25 at a time. onProgress(done, total).
 */
export async function saveDeenSchool({ onProgress, signal } = {}) {
  if (!hasCaches()) throw new Error("This phone can't save files for offline use.");
  const plan = await deenSchoolPlan();
  const cache = await caches.open(DATA);
  const total = plan.pages.length + plan.items.length;
  let done = 0, failed = 0;
  for (const path of plan.pages) {
    if (signal?.aborted) break;
    try {
      const res = await fetch(path, { credentials: "same-origin" });
      if (!res.ok) throw new Error(String(res.status));
      await keepJson(cache, path, await res.json());
    } catch { failed++; }
    onProgress?.(++done, total);
  }
  for (let i = 0; i < plan.items.length; i += 25) {
    if (signal?.aborted) break;
    const paths = plan.items.slice(i, i + 25);
    try {
      const res = await fetch("/api/deen/school/offline", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ paths }) });
      if (!res.ok) throw new Error(String(res.status));
      const { data = {} } = await res.json();
      for (const p of paths) { if (data[p]) await keepJson(cache, p, data[p]); else failed++; }
    } catch { failed += paths.length; }
    done += paths.length;
    onProgress?.(done, total);
  }
  if (!signal?.aborted) writeMarks({ ...savedMarks(), school: { at: new Date().toISOString(), lessons: plan.items.length - Math.min(failed, plan.items.length), waiting: plan.waiting, lang: SCHOOL_LANG() } });
  return { failed, saved: plan.items.length, waiting: plan.waiting };
}

/** When Deen Academy was last saved on this phone, and how many lessons. Null when it never was. */
export const deenSchoolSaved = () => savedMarks().school || null;

/** Takes the saved Deen Academy lessons off the phone. */
export async function removeDeenSchool() {
  if (hasCaches()) {
    const cache = await caches.open(DATA);
    for (const req of await cache.keys()) if (/^\/api\/deen\/(deep\/|school\/(book|hadith)\/)/.test(new URL(req.url).pathname)) await cache.delete(req);
  }
  const m = savedMarks(); delete m.school; writeMarks(m);
}
