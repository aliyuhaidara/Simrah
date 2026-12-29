// v2.41 Simrah Chat answers for free before she asks the AI:
//   • the free encyclopedia for "what is…", "who was…", "define…" (Wikipedia, cached);
//   • the dollar/naira rate the app already keeps, and conversions with it;
//   • news headlines from the app's own news feed;
//   • hadith from the app's hadith library;
//   • saved answers: a general first question (nothing personal in it) is answered by the AI once and then served
//     to everyone who asks the same thing, at no cost.
// The phone answers greetings, sums, dates, drafts and file jobs before any of this (public/js/chat/local.js).
import { matchBuiltin, runBuiltin } from "./work/builtins.js";
import { deskAnswer } from "../public/js/mind/desk.js";
import { createHash } from "node:crypto";
import { db, now } from "./db.js";
import { getUsdNgn, liveUsdNgn } from "./settings.js";
import { quickLookup } from "./routes/encyclopedia.js";
import { searchNews } from "./routes/news.js";
import { booksLoaded, searchBooks } from "./hadithBooks.js";
import { matchKnowledge } from "./engine/knowledge.js";
import { lookupSolve } from "./answerbank.js";
import { LANGUAGES, translateText } from "./translate.js";
import { getRecipe, recipeExists, searchDishes } from "./chef.js";
import { featureOn } from "./control.js";
import { learnFromAi, ownAnswer } from "./mind.js"; // v3.4

const norm = (s) => String(s || "").toLowerCase().replace(/[’']/g, "'").replace(/[^\p{L}\p{N}%₦$.,' ]+/gu, " ").replace(/\s+/g, " ").trim();
const naira = (v) => `₦${Math.round(v).toLocaleString("en-NG")}`;
const num = (s) => { const t = String(s).toLowerCase().replace(/[₦$,\s]/g, ""); const m = /^([\d.]+)(k|m|million|thousand)?$/.exec(t); if (!m) return NaN; return Number(m[1]) * ({ k: 1e3, thousand: 1e3, m: 1e6, million: 1e6 }[m[2]] || 1); };

/* ---------- the dollar rate ---------- */
export function fxAnswer(text) {
  const t = norm(text);
  if (!/\b(dollar|dollars|usd|naira|ngn|exchange rate|fx rate|black market|parallel market)\b|\$|₦/.test(t)) return null;
  if (/\b(euro|pound|gbp|eur|cedi|rand|yuan|cfa|bitcoin|btc|crypto)\b/.test(t)) return null; // only US$ ⇄ ₦ is kept
  const rate = getUsdNgn(), live = liveUsdNgn();
  if (!(rate > 0)) return null;
  const when = live?.at ? ` (updated ${new Date(live.at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })})` : "";
  const amt = "([\\d.,]+\\s*(?:k|m|million|thousand)?)";
  const usd = new RegExp(`(?:\\$\\s*${amt}|${amt}\\s*(?:usd|dollars?|\\$))`).exec(t);
  const ngn = new RegExp(`(?:₦\\s*${amt}|${amt}\\s*(?:ngn|naira))`).exec(t);
  const toNaira = /\b(to|in|into)\s+(naira|ngn)\b|naira equivalent/.test(t), toUsd = /\b(to|in|into)\s+(dollars?|usd)\b/.test(t);
  // v3.4 an amount on its own is not a question about the rate: "a wedding budget of 2 million naira", "I owe him 5,000 naira"
  const asks = /\b(convert|exchange|rate|worth|equivalent|equal|how much (?:is|are|in)|what(?:'s| is)|today|nawa)\b/.test(t) || t.split(/\s+/).length <= 3;
  if (usd && (toNaira || !toUsd && (asks || /\bnaira|ngn|₦/.test(t)))) { const v = num(usd[1] || usd[2]); if (Number.isFinite(v)) return `**$${v.toLocaleString("en-US")} ≈ ${naira(v * rate)}**\n\nAt ₦${rate.toLocaleString("en-NG")} per US$1${when}. Banks and bureaux de change differ a little.`; }
  if (ngn && (toUsd || /\b(dollars?|usd)\b|\$/.test(t) || t.split(/\s+/).length <= 3)) { const v = num(ngn[1] || ngn[2]); if (Number.isFinite(v)) return `**${naira(v)} ≈ $${(v / rate).toLocaleString("en-US", { maximumFractionDigits: 2 })}**\n\nAt ₦${rate.toLocaleString("en-NG")} per US$1${when}. Banks and bureaux de change differ a little.`; }
  if (/\b(rate|price of (the )?dollar|dollar (rate|price|today|now)|how much is (a |one |1 )?dollar|exchange)\b/.test(t)) return `**US$1 ≈ ₦${rate.toLocaleString("en-NG")}**${when}.\n\nBanks, apps and bureaux de change differ a little, and the parallel market can be higher.`;
  return null;
}

/* ---------- "what is…", "who was…" ---------- */
export function lookupTopic(text) {
  const t = String(text || "").trim().replace(/[?.!]+$/, "");
  const means = /^what (?:does|do) (?:an?\s+|the\s+)?(.+?) (?:mean|stand for)$/i.exec(t);
  const m = means || /^(?:(?:what|who)\s+(?:is|are|was|were)|what's|who's|define|definition of|meaning of|tell me about)\s+(?:an?\s+|the\s+)?(.+)$/i.exec(t);
  const topic = (m?.[1] || "").trim();
  if (!topic || topic.split(/\s+/).length > 6 || topic.length > 70) return null;
  // advice, opinions, comparisons, the person's own things and current events need Simrah herself
  if (/\b(my|your|our|me|i|you|we|best|better|good|bad|difference|between|vs|versus|how|why|should|cheapest|price|cost|today|now|latest|current|weather|time|date|happening|wrong|meaning of life)\b/i.test(topic)) return null;
  return topic;
}
async function encyclopedia(text) {
  const topic = lookupTopic(text); if (!topic) return null;
  let hit = null; try { hit = await quickLookup(topic); } catch { return null; }
  if (!hit) return null;
  const sentences = hit.extract.match(/[^.!?]+[.!?]+(\s|$)/g) || [hit.extract];
  const body = sentences.slice(0, 4).join("").trim();
  return { reply: `**${hit.title}**\n\n${body}`, sources: [{ url: hit.url, title: `Wikipedia: ${hit.title}` }], followups: [`Explain ${hit.title} simply`, `Give me an example of ${hit.title}`], title: hit.title.slice(0, 60), free: "encyclopedia" };
}

/* ---------- news ---------- */
export function newsQuery(text) {
  const t = norm(text);
  if (!/\b(news|headlines?|happening|what's going on)\b/.test(t) || /\b(write|draft|make|create|article for|press release)\b/.test(t)) return null;
  const about = /\b(?:news|headlines?)\s+(?:about|on|of|from|in)\s+(.{2,60})$/.exec(t)?.[1] || /\bhappening in\s+(.{2,40})$/.exec(t)?.[1] || "";
  const region = /\b(world|international|global|foreign)\b/.test(t) ? "world" : "nigeria";
  const topic = /\b(sport|football|premier league)\b/.test(t) ? "sports" : /\b(business|economy|market)\b/.test(t) ? "business" : /\b(tech|technology)\b/.test(t) ? "technology" : /\b(politic)/.test(t) ? "politics" : /\b(health)\b/.test(t) ? "health" : "all";
  return { region, topic, q: about.replace(/\b(today|now|please|nigeria)\b/g, "").trim() };
}
async function news(text) {
  const q = newsQuery(text); if (!q) return null;
  let r; try { r = await searchNews(q); } catch { return null; }
  const list = (r?.articles || []).slice(0, 6);
  if (!list.length) return null;
  const md = list.map((a, i) => `${i + 1}. **[${a.title}](${a.url})**${a.source ? `  \n${a.source}` : ""}${a.date ? ` · ${new Date(a.date).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : ""}`).join("\n\n");
  return { reply: `Here are the latest headlines${q.q ? ` on **${q.q}**` : q.topic !== "all" ? ` in **${q.topic}**` : q.region === "world" ? " from around the world" : " in Nigeria"}:\n\n${md}`, actions: [{ label: "Open Simrah News", path: "/library/news" }], followups: ["Summarise the top story", "Any business news?"], title: "Latest news", free: "news" };
}

/* ---------- hadith ---------- */
async function hadith(text) {
  const t = norm(text);
  const m = /\bhadiths?\s+(?:about|on|regarding|concerning|for)\s+(.{3,60})$/.exec(t) || /\bwhat did the prophet (?:say|teach) about\s+(.{3,60})$/.exec(t);
  if (!m || !booksLoaded()) return null;
  let r; try { r = searchBooks(m[1]); } catch { return null; }
  const list = (r?.results || []).filter((x) => x.en).slice(0, 3);
  if (!list.length) return null;
  const md = list.map((x) => `> ${String(x.en).replace(/\s+/g, " ").slice(0, 420)}${x.en.length > 420 ? "…" : ""}\n\n— **${x.cite}**`).join("\n\n");
  return { reply: `Hadith about **${m[1]}** from the library:\n\n${md}`, actions: [{ label: "Open the hadith library", path: "/deen/library" }], followups: [`Explain the first hadith`, `More hadith about ${m[1]}`], title: `Hadith: ${m[1]}`.slice(0, 60), free: "hadith" };
}

/* ---------- v2.41.2 Simrah's own engines ---------- */
/** Study methods and Nigerian exams, from her knowledge notes (and the administrators' own notes). */
const STUDY = /\b(study|studying|revise|revision|exams?|jamb|utme|waec|wassce|neco|bece|post[- ]?utme|ijmb|memori[sz]e|cram|focus|concentrat\w*|procrastinat\w*|note[- ]?taking|take notes|cgpa|gpa|lectures?|assignment|reading (faster|better)|learn (faster|better)|forget(ting)?|motivat\w*)\b/i;
export function knowledgeAnswer(text) {
  if (!STUDY.test(text) || String(text).length > 300) return null;
  const top = matchKnowledge(text, 1)[0];
  if (!top || top.score < 2.2 || !top.a) return null; // the study-word gate above keeps unrelated questions out
  return { reply: `${top.a}\n\n*From Simrah's study notes.*`, title: top.title, followups: ["Make me a study timetable", "Quiz me on a topic"], free: "knowledge" };
}
/** A question someone already had worked out in Quick Solve (kept in the answer bank). */
export function solvedAnswer(text) {
  const t = String(text || "").trim();
  if (t.length < 12 || t.length > 600) return null;
  let hit = null; try { hit = lookupSolve({ question: t, mode: "steps" }); } catch { return null; }
  if (!hit?.answer && !hit?.solution) return null;
  return { reply: `${hit.answer ? `**${hit.answer}**\n\n` : ""}${hit.solution || ""}${hit.check ? `\n\n**Check:** ${hit.check}` : ""}`, title: (hit.subject || "Solved").slice(0, 60), followups: hit.similar ? [hit.similar] : [], free: "answer-bank" };
}
const LANG = new Map(LANGUAGES.flatMap(([code, name, own]) => [[name.toLowerCase(), code], [String(own).toLowerCase(), code], [name.toLowerCase().replace(/ \(.*\)$/, ""), code]]));
LANG.set("pidgin", "pcm"); LANG.set("mandarin", "zh"); LANG.set("chinese", "zh");
/** "translate into Hausa: good morning", "translate good morning to Yoruba", "how do you say thank you in Igbo" */
export function translateAsk(text) {
  const t = String(text || "").trim();
  const names = [...LANG.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const m = new RegExp(`^(?:please\\s+)?translate\\s+(?:this\\s+|the following\\s+)?(?:in)?to\\s+(${names})\\s*[:\\-]\\s*([\\s\\S]{1,2000})$`, "i").exec(t)
    || new RegExp(`^(?:please\\s+)?translate\\s+["“]?([\\s\\S]{1,1500}?)["”]?\\s+(?:in)?to\\s+(${names})\\.?$`, "i").exec(t)
    || new RegExp(`^how (?:do (?:you|i)|to|can i) say\\s+["“]?(.{1,300}?)["”]?\\s+in\\s+(${names})\\??$`, "i").exec(t);
  if (!m) return null;
  const first = LANG.get(m[1].toLowerCase());
  return first ? { to: first, text: m[2].trim() } : { to: LANG.get(m[2].toLowerCase()), text: m[1].trim() };
}
async function translation(text, user, budget) {
  const ask = translateAsk(text); if (!ask?.to || !ask.text || !user) return null;
  if (!featureOn("translate", user)) return null;
  let r; try { r = await translateText(user, { text: ask.text, to: ask.to, kind: "text", limit: budget }); } catch { return null; }
  if (!r?.translation) return null;
  return { reply: `**${r.toName}:** ${r.translation}${r.pronunciation ? `\n\n*Say it:* ${r.pronunciation}` : ""}${r.notes ? `\n\n${r.notes}` : ""}`, title: `Translate to ${r.toName}`, followups: [`Translate it into Yoruba`, `Translate it into Igbo`], actions: [{ label: "Open Simrah Translate", path: "/translate" }], free: r.cached ? "translate-saved" : "translate", cached: r.cached };
}
/** "how to cook jollof rice", "recipe for egusi soup": Chef Simrah's kitchen (each recipe is written once for everyone). */
export function dishAsk(text) {
  const t = norm(text).replace(/[?.!]+$/, "");
  const m = /^(?:how (?:do (?:i|you)|to|can i|should i) (?:cook|make|prepare|fry|bake)|(?:give me |show me |what is |i need |send me )?(?:the |a )?recipe (?:for|of)|steps (?:to|for) (?:cook|mak)ing)\s+(?:a |an |some |the |nigerian )?(.{3,60})$/.exec(t) || /^(.{3,50}) recipe$/.exec(t);
  return m ? m[1].replace(/\b(at home|please|step by step|for (me|beginners|\d+ people))\b/g, "").trim() : null;
}
async function recipe(text, user) {
  const name = dishAsk(text); if (!name || !user || !featureOn("chef", user)) return null;
  const dish = searchDishes(name, 3)[0]; if (!dish) return null;
  const want = norm(name).split(" ").filter((w) => w.length > 2 && !/^(and|with|the)$/.test(w));
  if (want.some((w) => !norm(`${dish.name} ${dish.local || ""}`).includes(w.replace(/s$/, "")))) return null; // not this dish
  const had = recipeExists(dish.id, "en");
  let r; try { r = (await getRecipe(user, dish.id, "en", { ai: true })).recipe; } catch { return null; }
  const qty = (x) => [x.qty, x.unit].filter((v) => v !== null && v !== undefined && v !== "" && v !== 0).join(" ");
  const md = [`**${r.title}**${r.local_names ? ` (${r.local_names})` : ""} · serves ${r.serves} · about ${r.prep_mins + r.cook_mins} minutes`, r.intro,
    "### Ingredients", ...r.ingredients.flatMap((g) => [g.group ? `**${g.group}**` : "", ...g.items.map((x) => `- ${[qty(x), x.item].filter(Boolean).join(" ")}${x.local_name ? ` (${x.local_name})` : ""}`)]).filter(Boolean),
    "### Steps", ...r.steps.map((st, i) => `${i + 1}. **${st.title}.** ${st.text}${st.tip ? ` *Tip: ${st.tip}*` : ""}`),
    r.serve ? `**To serve:** ${r.serve}` : ""].filter(Boolean).join("\n\n");
  return { reply: md, title: r.title.slice(0, 60), actions: [{ label: "Cook it step by step", path: `/chef/cook/${dish.id}` }], followups: ["Make a shopping list for it", "What can I serve it with?"], free: had ? "recipe" : "recipe-new", cached: had };
}

/** The free answer for this message, or null when Simrah's AI is needed. */
// v3.8 the exact Work tools that need no file, used from Chat too (they cost no AI). Tools that make files are left to Work.
const CHAT_TOOLS = new Set(["percent", "calc", "stats", "units", "dates", "finance", "textstats", "textops", "data", "extract", "generate", "numbers", "gpa", "age", "timezone", "color", "textinsight", "lorem", "timestamp", "splitbill", "savings", "breakeven", "roi", "loansched"]);
export function toolAnswer(text) {
  const hit = matchBuiltin(text, { now: new Date(), files: [] });
  if (!hit || !CHAT_TOOLS.has(hit.tool)) return null;
  try { const r = runBuiltin(hit.tool, hit.args, { now: new Date(), files: [] }); return r.files?.length ? null : { reply: r.md, followups: [], actions: [], title: "", free: "own", how: `tool: ${hit.tool}` }; }
  catch { return null; } // a tool that can't finish hands the question on
}
/** Can Simrah answer this herself? Asked before spending an AI call on working out what was meant. */
export const answersAlone = (text) => !!(deskAnswer(text) || toolAnswer(text));

export async function freeAnswer(text, { freeSources = true, user = null, budget = () => {}, prev = "", lang = "" } = {}) {
  // v3.4 Simrah's own mind first: sums and reasoning, what she knows, and what she has been taught or has learned
  const own = !lang || lang === "en" ? ownAnswer(text, { prev, first: String(user?.name || "").split(" ")[0] }) : null;
  if (own && dishAsk(text)) { const r = await recipe(text, user); if (r) return r; } // Chef Simrah's full recipe, with amounts and a cook-along
  const asMine = (o) => o && ({ reply: o.md, followups: o.followups || [], actions: o.actions || [], title: String(o.title || "").slice(0, 60), free: "own", mind: o.id || "", how: o.how });
  if (own && !/^(?:greeting|joke|riddle|quote)/.test(own.how) || own && !freeSources) return asMine(own);
  if (!freeSources) return toolAnswer(text);
  const fx = fxAnswer(text);
  if (fx) return { reply: fx, followups: ["Convert $100 to naira", "Convert ₦50,000 to dollars"], title: "Dollar rate", free: "exchange-rate" };
  if (own) return asMine(own);
  return toolAnswer(text) || knowledgeAnswer(text) || solvedAnswer(text) || (await translation(text, user, budget)) || (await recipe(text, user)) || (await news(text)) || (await hadith(text)) || (await encyclopedia(text));
}

/* ---------- saved answers, shared ---------- */
let ready = false;
const table = () => { if (!ready) { db.run("CREATE TABLE IF NOT EXISTS chat_answers (key TEXT PRIMARY KEY, q TEXT NOT NULL, env TEXT NOT NULL DEFAULT '', reply TEXT NOT NULL, meta TEXT NOT NULL DEFAULT '{}', hits INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, last_hit TEXT)"); ready = true; } };
const TTL_DAYS = 14;
/** A first message with nothing personal, current or file-related in it: safe to answer once for everyone. */
export function shareable(b) {
  const msgs = Array.isArray(b.messages) ? b.messages : [];
  if (msgs.length !== 1 || b.summary || (Array.isArray(b.attachments) && b.attachments.length) || b.fresh) return false;
  const t = norm(msgs[0]?.content);
  if (t.length < 8 || t.length > 300) return false;
  if (/\b(i|i'm|i've|i'd|me|my|mine|we|our|us|myself|remember|you said|earlier|above|attached|file|photo|picture|pdf)\b/.test(t)) return false;
  if (/\b(today|tonight|now|latest|current|recent|this (week|month|year)|yesterday|tomorrow|news|price|rate|weather|score|who won|20\d\d)\b/.test(t)) return false;
  return true;
}
export const shareKey = (b, style = "") => createHash("sha256").update(`${norm(b.messages?.[0]?.content).replace(/[.,!?]+$/g, "")}|${b.env || ""}|${style}|v2`).digest("hex").slice(0, 40);
export function savedAnswer(key) {
  table();
  const r = db.get("SELECT reply, meta, created_at FROM chat_answers WHERE key=?", key);
  if (!r) return null;
  if (Date.now() - Date.parse(r.created_at) > TTL_DAYS * 86400_000) { db.run("DELETE FROM chat_answers WHERE key=?", key); return null; }
  db.run("UPDATE chat_answers SET hits=hits+1, last_hit=? WHERE key=?", now(), key);
  let meta = {}; try { meta = JSON.parse(r.meta); } catch { /* none */ }
  return { reply: r.reply, ...meta, free: "saved-answer" };
}
export function keepAnswer(key, q, env, out) {
  if (!out?.reply || out.reply.length < 20) return;
  table();
  const meta = { followups: out.followups || [], title: out.title || "", actions: out.actions || [], do: out.do || null };
  if (!out.do && !out.actions?.length) learnFromAi(q, out.reply); // v3.4 kept for good, if the administrator allows it
  db.run("INSERT INTO chat_answers (key, q, env, reply, meta, created_at) VALUES (?,?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET reply=excluded.reply, meta=excluded.meta, created_at=excluded.created_at", key, String(q).slice(0, 300), env || "", out.reply, JSON.stringify(meta), now());
  db.run("DELETE FROM chat_answers WHERE created_at < ?", new Date(Date.now() - TTL_DAYS * 86400_000).toISOString());
}
export function savedStats() { table(); return db.get("SELECT COUNT(*) AS answers, COALESCE(SUM(hits),0) AS hits FROM chat_answers"); }
export function clearSaved() { table(); return db.run("DELETE FROM chat_answers").changes; }

/** v2.42.1 the most-asked saved answers, for the phone's offline pack. */
export function topSaved(n = 40) {
  table();
  return db.all("SELECT q, reply, meta FROM chat_answers WHERE created_at >= ? ORDER BY hits DESC, created_at DESC LIMIT ?", new Date(Date.now() - TTL_DAYS * 86400_000).toISOString(), n)
    .map((r) => { let m = {}; try { m = JSON.parse(r.meta); } catch { /* none */ } return { q: r.q, reply: String(r.reply).slice(0, 4000), followups: m.followups || [], title: m.title || "" }; });
}
