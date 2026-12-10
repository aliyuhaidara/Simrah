// v1.44 Saved AI answers. Every request the app sends to the AI is fingerprinted (provider, model, instructions,
// messages, pictures, JSON or not, web search or not). When the same request comes again, from any learner, the saved
// answer is used and nothing is paid. Answers that use the web are kept for a few hours (jobs and news change);
// everything else for 60 days by default. Administration → AI engine → Saved answers turns it off, changes how long
// answers are kept, chooses tasks that are never saved, shows what it has saved, and clears it.
import { createHash } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { config } from "./config.js";
import { db, now } from "./db.js";
import { getSetting, putSetting } from "./settings.js";

/** Tasks never saved by default: tests, the developer's own AI tools, and conversations that must stay fresh. */
export const NEVER_DEFAULT = ["test", "dev-console", "dev-code"];
// AI_CACHE=off starts with saving switched off until an administrator turns it on; the test runner does the same
// (older tests count every AI call), unless a test asks for AI_CACHE=on.
const startsOn = () => (process.env.AI_CACHE ? process.env.AI_CACHE !== "off" : !process.env.NODE_TEST_CONTEXT);
const DEFAULTS = { on: true, days: 60, webHours: 6, never: NEVER_DEFAULT };

export function cacheSettings() {
  const s = { ...DEFAULTS, on: startsOn(), ...(getSetting("aiCache", {}) || {}) };
  return { on: s.on !== false, days: clamp(s.days, 1, 365, 60), webHours: clamp(s.webHours, 0, 168, 6), never: Array.isArray(s.never) ? s.never.filter((x) => typeof x === "string").slice(0, 60) : NEVER_DEFAULT };
}
const clamp = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
export function saveCacheSettings(input = {}) {
  const cur = cacheSettings();
  const next = { on: input.on !== undefined ? !!input.on : cur.on, days: input.days !== undefined ? input.days : cur.days, webHours: input.webHours !== undefined ? input.webHours : cur.webHours,
    never: Array.isArray(input.never) ? [...new Set([...input.never.map(String), "test"])].slice(0, 60) : cur.never };
  putSetting("aiCache", next);
  return cacheSettings();
}

/** The fingerprint of one request, or "" when it must not be saved. */
export function cacheKey({ system, messages, json, web, maxTokens, model, purpose, test }) {
  const s = cacheSettings();
  if (!s.on || test || s.never.includes(purpose) || (web && !s.webHours)) return "";
  // Reset & Rise conversations are private: never saved in the reusable AI answer cache.
  if (String(purpose || "").startsWith("recovery")) return "";
  // Learner-written encyclopedia questions may include personal context. The generic, article-only explanation has no
  // personal prompt and can safely reuse one saved answer across learners.
  if (String(purpose || "").startsWith("encyclopedia") && purpose !== "encyclopedia-summary") return "";
  const h = createHash("sha256");
  h.update(JSON.stringify([config.ai.provider, model, !!json, !!web, maxTokens || 0, system || ""]));
  for (const m of messages || []) {
    h.update(`\u0000${m.role}\u0000`);
    for (const part of m.parts || [{ text: m.content }]) {
      if (part.text !== undefined) h.update(`t:${part.text}`);
      else if (part.inlineData) h.update(`d:${part.inlineData.mimeType}:`).update(part.inlineData.data || "");
      else h.update(`o:${JSON.stringify(part)}`);
    }
  }
  return h.digest("hex");
}

/** A saved answer still fresh enough to use, or null. Counts the hit (and the tokens it saved). */
export function cached(key, { userId, purpose }) {
  if (!key) return null;
  const row = db.get("SELECT * FROM ai_cache WHERE key=?", key);
  if (!row) return null;
  const s = cacheSettings();
  const ageMs = Date.now() - Date.parse(row.created_at);
  if (ageMs > (row.web ? s.webHours * 3_600_000 : s.days * 86_400_000)) { db.run("DELETE FROM ai_cache WHERE key=?", key); return null; }
  const at = now();
  db.run("UPDATE ai_cache SET hits=hits+1, used_at=? WHERE key=?", at, key);
  db.run("INSERT INTO ai_cache_hits (user_id, model, purpose, input_tokens, cached_input_tokens, output_tokens, search_requests, created_at) VALUES (?,?,?,?,?,?,?,?)",
    userId || null, row.model, purpose || row.purpose, row.input_tokens, row.cached_input_tokens || 0, row.output_tokens, row.search_requests || 0, at);
  let sources = [];
  try { sources = JSON.parse(row.sources || "[]"); } catch { /* none */ }
  return { text: row.text, sources, cached: true };
}

/** Keeps an answer for next time. Large stores are trimmed to the 20,000 most recently used answers. */
export function remember(key, { purpose, model, web, text, sources, input, cachedInput = 0, output, searchRequests = 0 }) {
  if (!key || !text) return;
  const at = now();
  db.run("INSERT OR REPLACE INTO ai_cache (key, purpose, model, web, text, sources, input_tokens, cached_input_tokens, output_tokens, search_requests, hits, created_at, used_at) VALUES (?,?,?,?,?,?,?,?,?,?,0,?,?)",
    key, purpose || "general", model || "", web ? 1 : 0, String(text), JSON.stringify(sources || []), input || 0, cachedInput || 0, output || 0, searchRequests || 0, at, at);
  if (Math.random() < 0.02) {
    const n = db.get("SELECT COUNT(*) AS n FROM ai_cache").n;
    if (n > 20_000) db.run("DELETE FROM ai_cache WHERE key IN (SELECT key FROM ai_cache ORDER BY used_at LIMIT ?)", n - 20_000);
  }
}
/** Drops one answer (it turned out unusable: bad JSON, say), so the next try asks the AI again. */
export const forget = (key) => { if (key) db.run("DELETE FROM ai_cache WHERE key=?", key); };

/** What the saved answers hold and what they have saved, since `since`. */
export function cacheStats(since) {
  const store = db.get("SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(text)),0) AS bytes, COALESCE(SUM(hits),0) AS hits FROM ai_cache");
  const hits = db.all("SELECT model, purpose, COUNT(*) AS calls, COALESCE(SUM(input_tokens),0) AS input, COALESCE(SUM(cached_input_tokens),0) AS cachedInput, COALESCE(SUM(output_tokens),0) AS output, COALESCE(SUM(search_requests),0) AS searchRequests FROM ai_cache_hits WHERE created_at>=? GROUP BY model, purpose", since);
  const top = db.all("SELECT purpose, COUNT(*) AS answers, COALESCE(SUM(hits),0) AS hits FROM ai_cache GROUP BY purpose ORDER BY hits DESC, answers DESC LIMIT 12");
  return { answers: store.n, bytes: store.bytes, reused: store.hits, hits, top };
}
/** Clears saved answers (all, or one task's), e.g. after changing how Simrah writes lessons. */
export function clearCache(purpose) {
  return purpose ? db.run("DELETE FROM ai_cache WHERE purpose=?", purpose).changes : db.run("DELETE FROM ai_cache").changes;
}

/** Runs `fn` with every AI request in it asked afresh (a lesson the learner asked to rebuild, "more questions"…). */
const freshScope = new AsyncLocalStorage();
export const freshly = (fn) => freshScope.run(true, fn);
export const inFresh = () => freshScope.getStore() === true;

/*
 * v1.45 ways to spend less, all off until an administrator turns them on (Administration → AI spending):
 *   fastFor   the tasks sent to the cheaper "fast model" (Administration → Simrah → Engine) instead of the main one
 *   webDepth  "standard", or "light": web searches read fewer pages (Meta and OpenAI-style search ask for a small
 *             search context; Anthropic searches at most twice instead of five times). Gemini has no such control.
 */
export const WEB_DEPTHS = ["standard", "light"];
export function savingsSettings() {
  const s = getSetting("aiSavings", {}) || {};
  return { fastFor: Array.isArray(s.fastFor) ? s.fastFor.filter((x) => typeof x === "string" && /^[a-z][a-z0-9-]{0,40}$/.test(x)).slice(0, 60) : [], webDepth: WEB_DEPTHS.includes(s.webDepth) ? s.webDepth : "standard" };
}
export function saveSavings(input = {}) {
  const cur = savingsSettings();
  putSetting("aiSavings", {
    fastFor: Array.isArray(input.fastFor) ? [...new Set(input.fastFor.map(String))].filter((x) => /^[a-z][a-z0-9-]{0,40}$/.test(x) && x !== "test").slice(0, 60) : cur.fastFor,
    webDepth: input.webDepth !== undefined ? (WEB_DEPTHS.includes(input.webDepth) ? input.webDepth : cur.webDepth) : cur.webDepth,
  });
  return savingsSettings();
}
