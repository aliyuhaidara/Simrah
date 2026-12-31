// v3.4 Simrah's mind: she reasons first, then looks through what she knows, then what she has been taught. No AI, no
// internet. The phone and the server both use this file, so an answer is the same in both places.
import { deskAnswer } from "./desk.js";
import { reason } from "./reason.js";
import { english } from "./english.js";
import { smallWords } from "./more.js";
import { loadWords, wordAnswer } from "./dict.js";
import { aboutIt, apart, askWhole, balance, concept, conceptAnswer, fullName, index, lands, nearest, nigeria, search, tableAnswer } from "./know.js";
import { readSkill } from "./skills.js";
import { phrase } from "./know.js";
import { tidy } from "./say.js";
import { greet, lineOf, plain, tongueOf } from "./tongue.js";
import { SIMRAH_APPS } from "../simrahFeatures.js";
import { careText, inDanger } from "../care.js";

export { loadWords };
/** What the server keeps for her (taught, learned, formulas) made ready for searching. */
export function ready(pack) {
  const skills = []; for (const s of pack?.skills || []) { try { skills.push(readSkill(s)); } catch { /* a formula that can't be read is left out */ } }
  const words = (pack?.words || []).map(([a, b]) => [new RegExp(`(?<![\\p{L}\\p{N}])(?:${String(a).split(/[,|]/).map((x) => x.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).filter(Boolean).join("|") || "\\b\\B"})(?![\\p{L}\\p{N}])`, "giu"), String(b)]);
  return { skills, words, extra: pack?.entries?.length ? index(pack.entries) : null, off: new Set(pack?.off || []) };
}
const NAMES = lands.flatMap((c) => c.names).sort((a, b) => b.length - a.length);
/** The thing a question is about: a concept, a country, or nothing. */
export function about(text) {
  const t = tidy(text), r = conceptAnswer(t, false); if (r?.topic) return r.topic; const c = NAMES.find((n) => new RegExp(`\\b${n.replace(/[^\w ]/g, ".")}\\b`).test(t)); return c || null;
}
/** "What about Ghana?", "and its causes?", "give examples": put back what the last question was about. */
export function follow(text, prev) {
  const t = tidy(text); if (!prev || t.split(" ").length > 9) return null; const p = tidy(prev), was = about(prev); let m;
  if ((m = /^(?:what about|how about|and|and for|what of|and what about|then|same for) (?:the |for |in )?(.+)$/.exec(t)) && !/^(?:its?|their|how|what|why|who|when|where)\b/.test(m[1])) {
    const x = m[1]; if (/^[₦$]?\d+(?:\.\d+)?%?$/.test(x)) { const pc = /%/.test(x), hits = [...p.matchAll(/[₦$]?\d+(?:\.\d+)?\s*%?/g)].filter((h) => /%/.test(h[0]) === pc); return hits.length === 1 || pc ? (hits[0] ? p.replace(hits[0][0].trim(), x) : null) : null; }
    if (was && p.includes(was) && (NAMES.includes(x) || NAMES.some((n) => n.length > 4 && apart(n, x, 1) <= 1) || concept(x))) return p.replace(was, x); if (!/^(?:the )?(?:causes?|effects?|symptoms?|signs?|types?|functions?|uses?|examples?|advantages?|disadvantages?|importance|formula|prevention|treatment|features?|parts?)$/.test(m[1])) return null;
  }
  if (!was) return null; const ref = /\b(it|its|them|their|this|that|these)\b/;
  if (/^(?:(?:give|list|state|mention|show|what are|what is|tell me|and|name|explain)\s+(?:me\s+)?)?(?:the |some |its |their |\d+ |more |two |three )*(?:causes?|effects?|symptoms?|signs?|prevention|treatment|cure|functions?|uses?|types?|kinds?|examples?|parts?|features?|characteristics|advantages?|disadvantages?|importance|formula|laws?|stages)(?: of (?:it|them|this|that))?$/.test(t)) return `${t.replace(/ of (?:it|them|this|that)$/, "").replace(/\b(its|their|and|more|me)\b/g, "").replace(/\s+/g, " ").trim()} of ${was}`;
  if (ref.test(t) && /^(?:what|how|why|explain|define|when|who|is|are|does|do)\b/.test(t)) return t.replace(/\bits\b|\btheir\b/, `${was}'s`).replace(/\b(it|them|this|that|these)\b/, was).replace(new RegExp(`^(what (?:is|are) )${was}'s (.+)$`), `$1the $2 of ${was}`);
  return null;
}
const plainName = (s) => s.toLowerCase().replace(/[’']/g, "").replace(/\b(simrah|the|app|my|page|tool)\b/g, " ").replace(/&/g, " ").replace(/\s+/g, " ").trim();
const APPS = [...SIMRAH_APPS.map((a) => [a.label, a.href, [plainName(a.label), plainName(a.id)]]), ["Calculator", "/calculator", ["calculator"]], ["Profile", "/me", ["profile", "account"]], ["Plans", "/plans", ["plans", "plan"]], ["Timetable", "/timetable", ["timetable"]], ["Notifications", "/inbox", ["notifications", "inbox"]], ["My data and offline", "/data", ["data", "offline"]], ["Make it yours", "/look", ["look", "theme", "settings"]], ["History", "/history", ["history"]], ["CGPA", "/cgpa", ["cgpa", "cgpa calculator", "gpa calculator"]], ["Simrah Maps", "/maps", ["maps", "map"]], ["Apps", "/apps", ["apps", "all apps"]], ["Help and support", "/support", ["support", "help and support"]]];
/** "open Chef Simrah", "take me to my wallet", "where is the calculator" → the app itself. */
export function openApp(t) {
  const m = /^(?:open|launch|start|go to|take me to|show me|bring up|where is|where can i find|how do i (?:open|find|get to|use)|i want to (?:use|open))\s+(.+?)(?: (?:app|page|in simrah|in the app|in this app))?$/.exec(t); if (!m) return null; const k = plainName(m[1]); if (k.length < 2) return null;
  const a = APPS.find(([, , n]) => n.includes(k)) || (k.length > 4 && APPS.find(([, , n]) => n.some((x) => x.length > 4 && apart(x, k, 1) <= 1))); return a ? { md: `**${a[0]}** is ready.`, how: "app", title: a[0], actions: [{ label: `Open ${a[0]}`, path: a[1] }], auto: /^(?:open|launch|go to|take me to)\b/.test(t), followups: [] } : null;
}
function single(text, o) {
  const e = english(text); if (e) return e;
  const r = reason(text, { now: o.now, skills: o.mind?.skills }); if (r) return { ...r, how: `reasoning: ${r.how}`, title: r.title || "Worked out" }; const t = tidy(text), rawT = String(text); if (t.length < 3) return null;
  const own = o.mind?.extra ? askWhole(t, { extra: o.mind.extra, relaxed: o.relaxed, now: o.now }) : null; if (own && (own.how === "admin" || own.id)) { if (!(o.mind.off?.has(own.id))) return own; }
  const a = openApp(t) || phrase(t) || fullName(t, rawT) || balance(rawT) || smallWords(t) || nigeria(t) || tableAnswer(t, rawT) || askWhole(t, { relaxed: false, now: o.now }) || conceptAnswer(t, false) || wordAnswer(t) || search(t, false) || (o.relaxed ? conceptAnswer(t, true) || askWhole(t, { relaxed: true, now: o.now }) || search(t, true) : null) || wordAnswer(t, true); return a && !(a.id && o.mind?.off?.has(a.id)) ? a : null;
}
/** Simrah's own answer to a question in any language she reads, or null. `lang` tells which language it came in. */
export function mindAnswer(text, o = {}) {
  const danger = inDanger(text); if (danger) { const l = tongueOf(text) || "en"; return { md: careText(danger, l), how: "care", title: "Help now", lang: l === "en" ? "" : l, followups: [], actions: [] }; }
  for (const [a, b] of o.mind?.words || []) text = String(text).replace(a, b); // words an administrator taught her
  if (o.reasonOnly) { const r = reason(text, { now: o.now, skills: o.mind?.skills }); return r ? { ...r, how: `reasoning: ${r.how}`, title: r.title || "Worked out" } : null; }
  const hi = greet(text, o.first); if (hi) return hi; const lang = tongueOf(text), en = lang ? plain(text, lang) : null;
  if (en && o.mind?.extra) { const x = askWhole(tidy(text), { extra: o.mind.extra, relaxed: o.relaxed, now: o.now }); if (x && x.how !== "built" && /^m_/.test(x.id || "") && x.score >= 0.75) return { ...x, lang }; } // learned in that language
  const r = en ? answer(en, o) : null;
  if (r) return { ...r, lang, read: en, md: /^(?:reasoning|fact|phrase|app)/.test(r.how) || !lineOf(lang, 1) ? r.md.replace(/^\*\*/, lineOf(lang, 2) ? `${lineOf(lang, 2)}: **` : "**") : `*${lineOf(lang, 1)}*\n\n${r.md}` };
  const a = answer(text, o); return a && lang ? { ...a, lang } : a;
}
/** Simrah's own answer, or null. `relaxed`: the AI can't be used, so a close match is better than nothing. */
function answer(text, { now = new Date(), prev = "", mind = null, relaxed = false } = {}) {
  const desk = deskAnswer(text); if (desk) return desk; // v3.8 formulas, regex, SQL, notes and starter documents (notes may be long)
  const s = String(text || "").trim(); if (!s || s.length > 900) return null; const o = { now, mind, relaxed };
  const pl = prev && tongueOf(prev), f = follow(s, (pl && plain(prev, pl)) || prev); if (f) { const r = single(f, o); if (r) return { ...r, read: f }; }
  const r = single(s, o); if (r) return r;
  // several questions in one message: each must be answered, or none is
  const parts = s.split(/\?\s+|\n+|;\s+|(?<=[a-z)])\.\s+(?=[A-Z0-9])|,? and (?=(?:what|who|when|where|how|define|state|list|give|explain|calculate|find|mention|name)\b)/i).map((x) => x.replace(/^\s*(?:\(?[a-z0-9]{1,2}[.)]\s+)/i, "").trim()).filter((x) => x.length > 2);
  if (parts.length < 2 || parts.length > 8) return relaxed ? aboutIt(tidy(s)) : null; const out = []; let last = ""; for (const p of parts) { const q = follow(p, last) || p, a = single(q, o); if (!a) return relaxed ? aboutIt(tidy(s)) : null; out.push([p, a]); last = q; }
  return { md: out.map(([q, a]) => `### ${q[0].toUpperCase() + q.slice(1)}\n\n${a.md}`).join("\n\n"), how: "several", title: out[0][1].title, followups: out[out.length - 1][1].followups };
}
/** Up to three questions close to this one that she can answer. */
export function near(text, mind = null) { const lang = tongueOf(text); return nearest(tidy((lang && plain(text, lang)) || text), mind?.extra); }
export { tidy, tongueOf };
