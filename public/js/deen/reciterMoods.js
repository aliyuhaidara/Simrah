// v2.90 Browsing reciters by mood, women's voices, and the reciters an administrator added.
// Kept in its own file on purpose: it only asks reciters.js for what every earlier version already had (RECITERS,
// reciterById), so a phone that still holds an older saved reciters.js never breaks the Qur'an reader; at worst the
// moods show fewer voices until the phone has the new list.
import { RECITERS, reciterById as baseById } from "./reciters.js";

/** v2.65 the moods and groups learners browse by (each matches reciters whose tags include it). */
export const MOODS = [
  ["all", "All"], ["emotional", "Emotional"], ["melodious", "Melodious"], ["calm", "Calm"], ["haram", "Imams of the Haramain"],
  ["mujawwad", "Mujawwad"], ["teaching", "For learning"], ["westafrica", "Africa"], ["warsh", "Warsh"], ["women", "Women's voices"], ["translation", "Meanings"],
];
export const isFemale = (r) => r.gender === "f";
/** True when a reciter belongs to a mood chip. */
export function inMood(r, mood) {
  if (!mood || mood === "all") return r.kind !== "translation";
  if (mood === "women") return isFemale(r);
  return ` ${r.tags || ""} `.includes(` ${mood} `);
}
/**
 * v2.65 reciters an administrator added (Administration → My Deen → Reciters): full-surah voices from any https folder of
 * 001.mp3 … 114.mp3 files, male or female. Validated on the server (src/deen.js); merged into the list here.
 */
let extra = [];
export function setExtraReciters(list) {
  extra = (Array.isArray(list) ? list : []).filter((x) => x && /^https:\/\//.test(x.server || "") && x.name).slice(0, 40).map((x, i) => ({
    id: `x.${x.id || i}`, src: "x", mode: "surah", server: x.server.endsWith("/") ? x.server : `${x.server}/`, timing: 0, name: String(x.name).slice(0, 80),
    ar: String(x.ar || "").slice(0, 80), note: String(x.note || "Added by the school").slice(0, 120), gender: x.gender === "f" ? "f" : "m",
    tags: `${String(x.tags || "melodious").slice(0, 60)}${x.gender === "f" ? " women" : ""}`, custom: true,
  }));
}
export const allReciters = () => [...RECITERS, ...extra];
/** A reciter by id, the administrator's own included. */
export const reciterById = (id) => extra.find((r) => r.id === id) || baseById(id);

