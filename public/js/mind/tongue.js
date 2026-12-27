// v3.4 Simrah is not limited to English (or to Hausa): she greets in the language she is greeted in, and reads questions put
// in Hausa, Yoruba, Igbo, Pidgin, Fulfulde, Kanuri, French, Arabic and Swahili, with or without their marks. Pure.
import { ASK, HELLO, LINES, MARKS, TONGUE, TOPICS } from "./data/tongues.js";

/** Small letters, no accents or under-dots, no apostrophe differences. Arabic keeps its letters and loses its vowel signs. */
export const bare = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f\u064b-\u0652]/g, "").normalize("NFC").replace(/[ɓ]/g, "b").replace(/[ɗ]/g, "d").replace(/[ƙ]/g, "k").replace(/[ƴ]/g, "y").replace(/[ŋṅ]/g, "n").replace(/[œ]/g, "oe").replace(/[’‘`ʼ]/g, "'").replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(/٪/g, "%").replace(/[؟?!.،]+\s*$/g, "").replace(/\s+/g, " ").trim();
const SETS = Object.entries(MARKS).map(([k, v]) => [k, v.split(" ").map((w) => w.replace(/-/g, " "))]);
/** Which language a message is in: a code from TONGUE, or "" for English and anything not sure. */
export function tongueOf(text) {
  const raw = String(text || ""); if (/[\u0600-\u06ff]{2}/.test(raw)) return "ar"; const t = ` ${bare(raw).replace(/[^\p{L}\p{N}% ]+/gu, " ").replace(/\s+/g, " ")} `, n = t.trim().split(" ").length; let best = "", top = 0;
  for (const [k, ws] of SETS) { const s = ws.reduce((a, w) => a + (t.includes(` ${w} `) ? (w.includes(" ") ? 2 : w.length < 3 ? 0.4 : 1) : 0), 0); if (s > top) { top = s; best = k; } }
  if (top < 1 || (top < 2 && n > 9)) return ""; const english = (t.match(/ (?:the|is|are|of|and|what|how|who|why|when|where|to|in|for|my|with|do|does|can|you)(?= )/g) || []).length; return english > top && best !== "pcm" ? "" : best;
}
const HI = new Map(); for (const [k, l] of Object.entries(HELLO)) for (const x of l) { const i = x.indexOf("="); for (const g of x.slice(0, i).split("|")) { const b = bare(g); if (!HI.has(b)) HI.set(b, [k, x.slice(i + 1)]); } }
/** A greeting, thanks or goodbye in another language → its answer in the same language, or null. */
export function greet(text, first = "") {
  const h = HI.get(bare(text).replace(/[,.]? (?:simrah|o)$/, "").replace(/[,.]+$/, "")); if (!h) return null; const [k, r] = h, bye = /jima|dabo|Ka ọ dị|revoir|السلامة|Kwaheri/.test(r), thanks = /Babu komai|Kò tọ́pẹ́|dịghị|prie|عفوا|Karibu/.test(r);
  return { md: `${r.replace("{n}", first ? `, ${first}` : "")}${bye || thanks ? "" : ` ${LINES[k]?.[0] || "What can I do for you?"}`}`, lang: k, how: "greeting", title: TONGUE[k], followups: [] };
}
const NAMES = Object.fromEntries(Object.entries(TOPICS).map(([k, v]) => [k, v.split(",").map((x) => x.split("=")).map(([a, b]) => [bare(a), b]).sort((a, b) => b[0].length - a[0].length)]));
/** The plain English question behind one in another language, or null when too little of it is understood. */
export function plain(text, lang = tongueOf(text)) {
  if (!lang || lang === "pcm" || !ASK[lang]) return null; let t = bare(text).replace(/^(?:don allah|biko|e jowo|jowo|s'il vous plait|من فضلك|tafadhali)[, ]*/, ""), hit = false;
  for (const [a, b] of ASK[lang]) if (a.test(t)) { t = t.replace(a, (...m) => `${/%/.test(a.source) ? "" : " "}${b.replace(/\$(\d)/g, (_, i) => m[i] ?? "")} `).replace(/\s+/g, " ").trim(); if (!/^ ?$/.test(b) && !/%/.test(b)) { hit = true; if (/between|capital|currency|causes|symptoms|types|functions|examples|uses|prevent|treatment/.test(b)) break; } else if (/%/.test(b)) hit = true; }
  if (!hit && !/\d/.test(t)) return null; const B = lang === "ar" ? ["", ""] : ["(?<![\\p{L}])", "(?![\\p{L}])"];
  for (const [a, b] of NAMES[lang] || []) if (a.length > 1 && t.includes(a)) t = t.replace(new RegExp(`${B[0]}${a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}${B[1]}`, "gu"), b);
  return t.replace(/\b(?:la|le|les|l'|un|une|du|des|ya) ?(?=[a-z])/g, lang === "fr" || lang === "sw" ? "" : "$&").replace(/\s+/g, " ").trim();
}
export const lineOf = (lang, i) => LINES[lang]?.[i] || "";
export { TONGUE };
