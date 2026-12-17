// v2.65 Simrah chat with less AI and less data.
// 1. Answers the AI already gave on this phone are kept (about 150, newest first) and reused for the same question
//    in Data saver and Offline first modes, or when there is no connection. No request, no data, no AI.
// 2. Islamic questions are answered from the Encyclopedia of Islam on the phone before any AI.
// 3. In "Offline first" the AI is never called on its own: Simrah answers from the phone and offers a one-tap AI answer.
import { dataMode } from "../dataMode.js";

const KEY = (uid) => `simrah.answers.${uid || "anon"}`;
const MAX = 150, MAX_LEN = 6000;
const STOP = new Set("a an the is are was were be to of in on for and or what whats how why who when where which can could would should do does did i me my you your it its please tell explain about simrah abeg".split(" "));

/** The words that matter in a question, sorted: "What is zakat?" and "zakat, what is it" give the same key. */
export function normQ(q) {
  const w = String(q || "").toLowerCase().replace(/[’']/g, "").replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((x) => x && !STOP.has(x));
  return [...new Set(w)].sort().join(" ").slice(0, 200);
}
const read = (uid) => { try { return JSON.parse(localStorage.getItem(KEY(uid)) || "[]"); } catch { return []; } };
const write = (uid, list) => { try { localStorage.setItem(KEY(uid), JSON.stringify(list.slice(0, MAX))); } catch { /* storage full: keep going */ } };

/** Personal or time-bound questions are never reused: they change from day to day. */
const PERSONAL = /\b(my|mine|me|i|today|tonight|tomorrow|yesterday|now|current|latest|news|price|rate|weather|score|this week|remind|schedule)\b/i;
export const cacheable = (q, md) => !!q && !!md && normQ(q).split(" ").length >= 2 && !PERSONAL.test(q) && md.length <= MAX_LEN && !/\*Stopped\.\*/.test(md);

/** `scope` keeps answers apart that were given in a different setting (tool persona, language, style, environment). */
export function remember(uid, q, md, scope = "") {
  if (!cacheable(q, md)) return false;
  const k = normQ(q), sc = String(scope || ""), list = read(uid).filter((x) => !(x.k === k && (x.s || "") === sc));
  list.unshift({ k, s: sc, q: String(q).slice(0, 200), md, at: Date.now() });
  write(uid, list); return true;
}
/** A saved answer for the same question (same important words), at most 60 days old. */
export function recall(uid, q, scope = "") {
  const k = normQ(q), sc = String(scope || ""); if (!k || k.split(" ").length < 2) return null;
  const hit = read(uid).find((x) => x.k === k && (x.s || "") === sc && Date.now() - x.at < 60 * 86400000);
  return hit || null;
}
export const savedCount = (uid) => read(uid).length;
export const forgetAnswers = (uid) => { try { localStorage.removeItem(KEY(uid)); } catch { /* ignore */ } };

/** Should the phone try its own answers before the AI? (saver, offline first, or no connection) */
export const phoneFirst = () => dataMode() !== "full" || navigator.onLine === false;
/** Offline first: never call the AI without the person asking. */
export const aiOnTap = () => dataMode() === "offline";
/** Data saver: ask the server for a shorter answer with fewer earlier messages. */
export const liteAi = () => dataMode() !== "full";
