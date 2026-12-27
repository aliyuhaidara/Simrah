// v3.4 The phone's side of Simrah's mind: loads it when first needed, answers with what the server has taught her, and tells
// the server (in small batches, when online) how it went: used, liked, wrong, or not known. Never who, never anything personal.
import { api } from "../api.js";
import { general } from "./general.js";

const BOX = "simrah.mind.notes"; let M = null, made = null, from = null, timer = 0;
const read = () => { try { return JSON.parse(localStorage.getItem(BOX)) || []; } catch { return []; } }, write = (l) => { try { localStorage.setItem(BOX, JSON.stringify(l.slice(-60))); } catch { /* private window */ } };
/** Simrah's own answer on this phone, or null. `pack` is what the server sent for offline (chat/offline.js). */
export async function own(text, { pack = null, prev = "", relaxed = false, first = "", reasonOnly = false } = {}) {
  const taught = pack?.mind; if (taught?.on === false) return null; M ||= await import("./index.js"); if (!made || from !== taught) { made = M.ready(taught); from = taught; }
  const words = M.loadWords(); if (/\b(?:mean\w*|define|definition|dictionary|synonyms?|antonyms?|opposites?|sentence|part of speech|another word)\b|^\s*what (?:is|are) (?:an? |the )?[a-z]+\??\s*$/i.test(text)) await Promise.race([words, new Promise((ok) => setTimeout(ok, 1500))]); // the dictionary: waited for only when the question is about a word
  const r = M.mindAnswer(text, { mind: made, prev, relaxed, first, reasonOnly }); return r;
}
/** The nearest questions she can answer, to offer when she has no answer. */
export async function close(text, pack = null) { M ||= await import("./index.js"); if (!made) { made = M.ready(pack?.mind); from = pack?.mind; } return M.near(text, made); }
export const canKeep = (q) => general(q);
export function note(kind, { id = "", q = "" } = {}) {
  if ((kind === "gap" || kind === "down") && q && !general(q)) q = ""; if (kind === "gap" && !q) return; write([...read(), { kind, ...(id ? { id } : {}), ...(q ? { q: q.slice(0, 300) } : {}) }]); clearTimeout(timer); timer = setTimeout(send, 4000);
}
export async function send() { const l = read(); if (!l.length || navigator.onLine === false) return; write([]); try { await api.post("/api/mind/log", { items: l }, { noOffline: true }); } catch { write([...l, ...read()]); } }
addEventListener("online", () => setTimeout(send, 3000));
