// v1.47 What an administrator can record (Administration → My Deen → Recordings), and which items share a recording.
// The same Arabic is said in many places: Ayat al-Kursi after prayer and at night, "Rabbi zidni 'ilma" in the azkar,
// the duas and the family circle, the iftar du'a in Duas and Ramadan. Items whose Arabic is the same (ignoring vowel
// marks and punctuation) share one recording: it is listed once, under the first place it appears, and whichever of
// them was recorded plays for all of them. Used by the admin page and by the server (src/deenAudio.js).
import { SESSIONS, SESSION_ORDER } from "./azkar.js";
import { DUA_GROUPS } from "./duas.js";
import { NAMES } from "./names.js";
import { HADITH } from "./hadith.js";
import { RAMADAN_DUAS } from "./ramadan.js";
import { ALL_LESSONS } from "./school.js";
import { curriculum } from "./togetherYear.js";
import { FAJR_CALL, SOUNDS } from "./alarmSounds.js";
import { azkarKey } from "./audio.js";

export const RECORD_GROUPS = [
  { id: "azkar", name: "Azkar", items: () => SESSION_ORDER.flatMap((sid) => SESSIONS[sid].items.map((x) => ({ key: azkarKey(sid, x), title: x.title, ar: x.ar, sub: SESSIONS[sid].name }))) },
  { id: "dua", name: "Duas", items: () => DUA_GROUPS.flatMap((g) => g.duas.map((x) => ({ key: `dua:${x.id}`, title: x.title, ar: x.ar, sub: g.name }))) },
  { id: "ramadan", name: "Ramadan", items: () => RAMADAN_DUAS.map((x) => ({ key: `ramadan:${x.id}`, title: x.title, ar: x.ar, sub: x.when })) },
  { id: "name", name: "99 Names", items: () => NAMES.map((x) => ({ key: `name:${x.n}`, title: `${x.n}. ${x.tr}`, ar: x.ar, sub: x.en })) },
  { id: "hadith", name: "Hadith", items: () => HADITH.map((x) => ({ key: `hadith:${x.id}`, title: x.en.slice(0, 80), ar: x.ar || "", sub: x.ref })) },
  { id: "lesson", name: "Deen Academy", items: () => ALL_LESSONS.map((x) => ({ key: `lesson:${x.id}`, title: x.title, ar: "", sub: "A Hausa explanation of the lesson" })) },
  // v1.30 the alarm calls learners can choose (a man's voice, as in the adhan, works best for the prayer calls).
  { id: "alarm", name: "Alarm calls", items: () => [...SOUNDS.filter((x) => x.kind === "voice"), FAJR_CALL].map((x) => ({ key: `alarm:${x.id}`, title: x.name, ar: x.ar, sub: x.en })) },
  { id: "together", name: "Nikah & Usrah", items: () => [...curriculum("couple"), ...curriculum("family")].map((x) => ({ key: `together:${x.id}`, title: x.title, ar: x.ar, sub: x.ref })) },
];

/** The Arabic letters only: no vowel marks, no ayah numbers, one form of alif, ya and ta marbuta. */
export const plainArabic = (s) => String(s || "").replace(/[ً-ْٰـۖ-ۭ]/g, "").replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[^ء-ي]/g, "");

let built = null;
/** { list: every item once (by key), each with `group` and `also` (the other places it is used), and `canon` (key → the listed key). } */
export function recordables() {
  if (built) return built;
  const seen = new Set(), byText = new Map(), canon = new Map(), list = [];
  for (const g of RECORD_GROUPS) for (const it of g.items()) {
    if (seen.has(it.key)) continue;
    seen.add(it.key);
    const text = plainArabic(it.ar);
    const first = text.length >= 8 ? byText.get(text) : null;
    if (first) { canon.set(it.key, first.key); first.also.push({ key: it.key, title: it.title, where: g.name }); continue; }
    const row = { ...it, group: g.id, where: g.name, also: [] };
    if (text.length >= 8) byText.set(text, row);
    canon.set(it.key, it.key);
    list.push(row);
  }
  built = { list, canon };
  return built;
}
/** Every key that plays the same recording as this one (itself first). */
export function sharedKeys(key) {
  const { list, canon } = recordables();
  const c = canon.get(key);
  if (!c) return [key];
  const row = list.find((x) => x.key === c);
  return [key, ...[c, ...(row?.also || []).map((x) => x.key)].filter((k) => k !== key)];
}
