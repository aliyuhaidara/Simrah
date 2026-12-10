// v2.42.1 Simrah offline. The phone keeps a small pack from the server (study notes, the dollar rate, the most-asked
// saved answers and what Simrah knows about you), refreshed at most twice a day while online. With no connection she
// answers from it, on top of everything the phone already does by itself (sums, dates, drafts, rewrites, files,
// pictures, slides from notes, documents). Only what really needs her AI waits for the connection.
// The answering functions are pure (no DOM), so they are tested in tests/v241.test.mjs.

const STALE = 12 * 3600e3;
const keyOf = (uid) => `simrah.chat.offline.${uid || "guest"}`;
export function loadPack(uid) { try { return JSON.parse(localStorage.getItem(keyOf(uid))) || null; } catch { return null; } }
export function savePack(uid, pack) { try { localStorage.setItem(keyOf(uid), JSON.stringify(pack)); } catch { /* storage full or private: offline answers just get fewer */ } }
/** Fetches a fresh pack when online and the saved one is older than 12 hours. Never throws. */
export async function refreshPack(uid, get, { force = false } = {}) {
  const have = loadPack(uid);
  if (!force && have?.at && Date.now() - Date.parse(have.at) < STALE) return have;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return have;
  try { const p = await get("/api/chat/offline-pack"); if (p && p.at) { savePack(uid, p); return p; } } catch { /* keep the old one */ }
  return have;
}

const norm = (s) => String(s || "").toLowerCase().replace(/[’']/g, "'").replace(/[^\p{L}\p{N}%₦$.,' ]+/gu, " ").replace(/\s+/g, " ").trim();
const words = (s) => norm(s).replace(/[.,]/g, " ").split(" ").filter((w) => w.length > 2 && !STOP.has(w)).map(stem);
const stem = (w) => { const x = w.replace(/(ations?|ating|ates?|ing|ed|es|e|s)$/, ""); return x.length > 6 ? x.slice(0, 6) : x; };
const STOP = new Set(["the", "and", "for", "with", "you", "your", "what", "how", "can", "does", "are", "was", "this", "that", "from", "about", "have", "has", "will", "would", "should", "could", "please", "tell", "me", "my", "is", "do", "a", "an", "to", "of", "in", "on", "it", "be", "when", "why", "who", "which", "where", "get", "best", "way", "some", "any", "good", "really", "just", "stop", "start", "keep", "make", "help", "need", "want", "know", "much", "many", "more", "very", "explain", "tell", "tip", "tips"]);
const naira = (v) => `₦${Math.round(v).toLocaleString("en-NG")}`;
const num = (s) => { const t = String(s).toLowerCase().replace(/[₦$,\s]/g, ""); const m = /^([\d.]+)(k|m|million|thousand)?$/.exec(t); return m ? Number(m[1]) * ({ k: 1e3, thousand: 1e3, m: 1e6, million: 1e6 }[m[2]] || 1) : NaN; };

/** Dollars and naira with the rate the pack carries (the same answers as online, marked with the rate's date). */
export function fxOffline(text, fx) {
  const rate = Number(fx?.rate); if (!(rate > 0)) return null;
  const t = norm(text);
  if (!/\b(dollar|dollars|usd|naira|ngn|exchange rate)\b|\$|₦/.test(t) || /\b(euro|pound|gbp|eur|cedi|bitcoin|btc)\b/.test(t)) return null;
  const when = fx.at ? ` (rate saved ${new Date(fx.at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })})` : " (last saved rate)";
  const amt = "([\\d.,]+\\s*(?:k|m|million|thousand)?)";
  const usd = new RegExp(`(?:\\$\\s*${amt}|${amt}\\s*(?:usd|dollars?|\\$))`).exec(t), ngn = new RegExp(`(?:₦\\s*${amt}|${amt}\\s*(?:ngn|naira))`).exec(t);
  const toUsd = /\b(to|in|into)\s+(dollars?|usd)\b/.test(t);
  if (usd && !toUsd) { const v = num(usd[1] || usd[2]); if (Number.isFinite(v)) return `**$${v.toLocaleString("en-US")} ≈ ${naira(v * rate)}**\n\nAt ₦${rate.toLocaleString("en-NG")} per US$1${when}.`; }
  if (ngn) { const v = num(ngn[1] || ngn[2]); if (Number.isFinite(v)) return `**${naira(v)} ≈ $${(v / rate).toLocaleString("en-US", { maximumFractionDigits: 2 })}**\n\nAt ₦${rate.toLocaleString("en-NG")} per US$1${when}.`; }
  if (/\b(rate|dollar (rate|price|today|now)|how much is (a |one |1 )?dollar|exchange)\b/.test(t)) return `**US$1 ≈ ₦${rate.toLocaleString("en-NG")}**${when}. You're offline, so this is the last rate Simrah saved.`;
  return null;
}
/** A question someone asked before, answered from the saved answers (same words, or nearly). */
export function savedOffline(text, saved = []) {
  const q = norm(text).replace(/[.,!?]+$/g, ""), w = new Set(words(text));
  if (q.length < 8 || !saved.length) return null;
  let best = null, score = 0;
  for (const s of saved) {
    if (norm(s.q).replace(/[.,!?]+$/g, "") === q) return s;
    const sw = new Set(words(s.q)), inter = [...w].filter((x) => sw.has(x)).length, j = inter / (new Set([...w, ...sw]).size || 1);
    if (j > score) { score = j; best = s; }
  }
  return score >= 0.75 ? best : null;
}
const STUDY = /\b(study|studying|revise|revision|exams?|jamb|utme|waec|wassce|neco|bece|ijmb|memori[sz]e|cram|focus|concentrat\w*|procrastinat\w*|notes?|cgpa|gpa|lectures?|assignment|forget(ting)?|motivat\w*|timetable|read(ing)?)\b/i;
const GENERIC = new Set(["study", "studi", "exam", "read", "note", "lectur", "revis", "learn"]);
/** Study methods and Nigerian exams from Simrah's notes. */
export function knowledgeOffline(text, notes = []) {
  if (!STUDY.test(text) || !notes.length) return null;
  const w = words(text); if (!w.length) return null;
  let best = null, bestScore = 0, bestHits = 0;
  for (const n of notes) {
    const nw = new Set(words(`${n.t} ${n.q}`)), tw = new Set(words(n.t));
    const hits = w.filter((x) => nw.has(x) && !GENERIC.has(x)).length; // "study" alone matches every note
    const s = w.reduce((k, x) => k + (nw.has(x) ? (tw.has(x) ? 1.6 : 1) : 0), 0) / Math.sqrt(w.length);
    if (hits && s > bestScore) { bestScore = s; best = n; bestHits = hits; }
  }
  return bestScore >= 0.55 && bestHits >= 1 ? best : null;
}
/** Everything the pack can answer: { md, kind, followups } or null. */
export function offlineAnswer(text, pack) {
  if (!pack) return null;
  const t = String(text || "").trim();
  if (/^(what do you (remember|know) about me|what have you (remembered|saved|learnt|learned)( about me)?|show (me )?(my|your) memor(y|ies))\??$/i.test(t)) {
    const items = pack.memory || [];
    return { kind: "memory", md: items.length ? `Here's what I remember about you:\n\n${items.slice(0, 30).map((m) => `- ${m.text}`).join("\n")}` : "I haven't saved anything about you yet." };
  }
  const fx = fxOffline(t, pack.fx); if (fx) return { kind: "rate", md: fx };
  const s = savedOffline(t, pack.saved); if (s) return { kind: "saved", md: s.reply, followups: s.followups };
  const k = knowledgeOffline(t, pack.knowledge); if (k) return { kind: "notes", md: `${k.a}\n\n*From Simrah's study notes.*` };
  return null;
}
/** What she can do with no connection (shown when a message has to wait). */
export const OFFLINE_SKILLS = ["Compress a photo to 100 KB", "Make it a passport photo", "What is 15% of 85,000?", "Draft a leave letter", "Make slides from my notes", "Add VAT to 50,000"];
