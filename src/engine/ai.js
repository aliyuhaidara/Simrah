import { aiEnabled, config, webSearchEnabled } from "../config.js";
import { db, now } from "../db.js";
import { costToFreeze, overBudget } from "../cost.js";
import { reserveAudioUsage, reserveUsage, settleUsage } from "../usageWallet.js";
import { HttpError } from "../http.js";
import { alertAdmins } from "../notify/alerts.js";
import { characterNote } from "../character.js";
import { researchComplete, researchRouted } from "./researchAi.js";
import { beginLive, recordLive } from "../aiLive.js";
import { cacheKey, cached, forget, inFresh, remember, savingsSettings } from "../aiCache.js";
import { createCircuitBreaker, isProviderOutage, isRetryableError, isRetryableStatus, retryDelayMs } from "./resilience.js";
import { routeModel } from "./routing.js";

/*
 * Provider adapters (no SDKs — plain fetch) for Anthropic, OpenAI, Google Gemini, Meta (Model API: OpenAI-style chat, and its
 * Responses API for web search), BytePlus ModelArk (OpenAI-style chat), GitHub Models (OpenAI-style, retired) and Morph
 * (Anthropic Messages-style).
 * Every call is logged to ai_usage with token counts so running costs stay visible.
 */

export class AiError extends Error {}

/** The name an AI call is filed under in the spending ledger: the family (purpose) plus the exact job (task). */
export function ledgerTask(purpose = "general", task = "") {
  const p = String(purpose || "general").slice(0, 40), t = String(task || "").toLowerCase().replace(/[^a-z0-9:-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  if (!t || t === p) return p;
  return t.startsWith(`${p}-`) ? t : `${p}-${t}`;
}

function logUsage({ userId, provider = "", model, purpose, input = 0, cachedInput = 0, output = 0, searchRequests = 0, imageCount = 0, ok, error, partial = false, walletHoldId = null, ms = null, firstMs = null }) {
  try {
    const [fToken, fGround, fImage] = costToFreeze({ model, input, cachedInput, output, searchRequests, imageCount });
    db.run(
      "INSERT INTO ai_usage (user_id, provider, model, purpose, input_tokens, cached_input_tokens, output_tokens, search_requests, image_count, ok, error, created_at, duration_ms, first_ms, cost_token_usd, cost_ground_usd, cost_image_usd) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      userId || null, provider || config.ai.provider, model, purpose, input, cachedInput, output, searchRequests, imageCount, ok ? 1 : 0, error ? String(error).slice(0, 300) : null, now(), ms == null ? null : Math.round(ms), firstMs == null ? null : Math.round(firstMs), fToken, fGround, fImage,
    );
  } catch { /* usage logging must never break a request */ }
  recordLive({ userId, model, task: purpose, input, cachedInput, output, searchRequests, imageCount, ok, error, ms });
  try { settleUsage(walletHoldId, { model, input, cachedInput, output, searchRequests, imageCount, ok, partial, purpose }); } catch { /* metering must not hide the AI reply */ }
}

/** v2.41 shared with the streaming chat (src/engine/stream.js) so streamed answers land in the same ledger. */
export const logAiUsage = (row) => logUsage(row);

/** Logs a separate image endpoint in the same cost ledger as chat model usage. */
export function logImageUsage({ userId, model = "muse-image-1.0", provider = "", ok, images = 0, error = "", walletHoldId = null }) {
  logUsage({ userId, provider, model, purpose: "image-studio", imageCount: images, ok, error, walletHoldId });
}

async function post(url, body, headers, timeoutMs = config.ai.timeoutMs, retryLimit = 2, signal = null) {
  const stopped = () => Object.assign(new AiError("Stopped."), { status: 499, cancelled: true, retryable: false });
  for (let attempt = 0; ; attempt++) {
    if (signal?.aborted) throw stopped();
    const timeout = AbortSignal.timeout(timeoutMs);
    const sig = signal ? AbortSignal.any([signal, timeout]) : timeout;
    let res;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
        signal: sig,
      });
    } catch (error) {
      if (signal?.aborted) throw stopped();
      const retryable = isRetryableError(error);
      if (retryable && attempt < retryLimit) {
        await new Promise((r) => setTimeout(r, retryDelayMs({ attempt, pauseMs: config.ai.retryPauseMs })));
        continue;
      }
      const err = new AiError(error.name === "TimeoutError" ? "The AI service took too long to respond." : (error.message || "The AI provider could not be reached."));
      err.retryable = retryable; err.cause = error; if (error.name === "TimeoutError") err.status = 504;
      throw err;
    }
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
    if (!res.ok) {
      // Busy, rate-limited or temporarily down: bounded retries with jittered exponential backoff (retry-after respected).
      if (isRetryableStatus(res.status) && attempt < retryLimit) {
        await new Promise((r) => setTimeout(r, retryDelayMs({ attempt, retryAfterSec: Number(res.headers.get("retry-after")) || null, pauseMs: config.ai.retryPauseMs })));
        continue;
      }
      const msg = data?.error?.message || data?.error?.status || (typeof data?.message === "string" && data.message) || text.slice(0, 200);
      // The model's name goes on the end, so "model not found" says which one (the main, fast or Quick Solve model).
      const err = new AiError(`${config.ai.provider} API error ${res.status}: ${msg}${body?.model ? ` [model ${body.model}]` : ""}`);
      err.status = res.status; err.retryable = isRetryableStatus(res.status);
      throw err;
    }
    // A success reply that is not JSON (a proxy's web page, an empty body, a wrong address) used to surface as
    // "Cannot read properties of null". Say what actually came back instead.
    if (!data || typeof data !== "object") {
      const shown = text.replace(/\s+/g, " ").trim().slice(0, 160);
      const err = new AiError(`${config.ai.provider} answered with something that is not JSON (HTTP ${res.status} from ${new URL(url).host}${shown ? `: ${shown}` : ", empty reply"}). Check AI_BASE_URL (it should be empty) and AI_MODEL.`);
      err.retryable = false; throw err;
    }
    return data;
  }
}

/** parts: [{text}] | [{image:{mime,data}}] | [{audio:{mime,data}}] */
function toProviderContent(provider, parts) {
  if (provider === "anthropic" || provider === "morph")
    return parts.map((p) =>
      p.text != null ? { type: "text", text: p.text }
        : p.image ? { type: "image", source: { type: "base64", media_type: p.image.mime, data: p.image.data } }
        : p.pdf ? (() => { if (provider === "morph") throw new AiError("Morph cannot read scanned PDFs. Upload photos of the pages, or use a text PDF."); return { type: "document", source: { type: "base64", media_type: "application/pdf", data: p.pdf.data } }; })()
        : (() => { throw new AiError(`Audio is not supported by ${provider === "morph" ? "Morph" : "the Anthropic API"}. Use OpenAI or Gemini for lecture recordings.`); })(),
    );
  if (provider === "openai" || provider === "github" || provider === "meta" || provider === "byteplus" || provider === "alibaba")
    return parts.map((p) =>
      p.text != null ? { type: "text", text: p.text }
        : p.image ? { type: "image_url", image_url: { url: `data:${p.image.mime};base64,${p.image.data}` } }
        : p.pdf ? (() => { if (provider === "github" || provider === "byteplus" || provider === "alibaba") throw new AiError(provider === "github" ? "GitHub Models cannot read scanned PDFs. Upload photos of the pages, or use a text PDF." : provider === "alibaba" ? "Alibaba Qwen cannot read PDF pages as pictures here. Use photos of the pages instead, or a text PDF." : "The BytePlus engine cannot read PDF pages as pictures. Use photos of the pages instead (for course material, a PDF with real text also works)."); return { type: "file", file: { filename: "material.pdf", file_data: `data:application/pdf;base64,${p.pdf.data}` } }; })()
        : (() => { throw new AiError(provider === "github" ? "GitHub Models cannot transcribe audio. Use OpenAI or Gemini for lecture recordings." : provider === "meta" ? "Lecture recordings are not supported with the Meta Model API. Use OpenAI or Gemini for recordings." : provider === "byteplus" ? "Lecture recordings are not supported with BytePlus. Use OpenAI or Gemini for recordings." : "Use the transcription endpoint for audio with OpenAI."); })(),
    );
  return parts.map((p) =>
    p.text != null ? { text: p.text }
      : p.pdf ? { inline_data: { mime_type: "application/pdf", data: p.pdf.data } }
      : { inline_data: { mime_type: (p.image || p.audio).mime, data: (p.image || p.audio).data } });
}

/** The same parts in the layout Meta's Responses API takes (used for web search, which only that API offers). */
const toResponsesContent = (role, parts) => parts.map((p) =>
  p.text != null ? { type: role === "assistant" ? "output_text" : "input_text", text: p.text }
    : p.image ? { type: "input_image", image_url: `data:${p.image.mime};base64,${p.image.data}` }
    : p.pdf ? { type: "input_file", filename: "material.pdf", file_data: `data:application/pdf;base64,${p.pdf.data}` }
    : (() => { throw new AiError("Lecture recordings are not supported with the Meta Model API. Use OpenAI or Gemini for recordings."); })());

// What this Meta model has turned out not to accept, remembered while the app runs so a refusal costs one request, once.
const metaSkips = new Set();
// The same for BytePlus models, plus `cap`: the largest answer length a model said it accepts.
const arkSkips = new Set();
// A compatible server (AI_BASE_URL) that fails JSON mode with a 500: "off" once leaving it out worked, "server" once
// leaving it out failed too (the server itself is down, so later failures aren't asked twice).
const jsonOff = new Map();
// v2.74 Alibaba Cloud Model Studio (DashScope) in OpenAI-compatible mode. The international (Singapore) address is the
// default; AI_BASE_URL switches region (China: https://dashscope.aliyuncs.com/compatible-mode/v1, US:
// https://dashscope-us.aliyuncs.com/compatible-mode/v1). Keys only work in the region that issued them.
export const ALIBABA_URL = "https://dashscope-intl.aliyuncs.com/compatible-mode/v1";
/** Qwen's hybrid models (Qwen3, qwen-plus/flash/turbo) can think before answering, billed as output. Thinking stays off
 *  for everyday work and is switched on for Quick Solve or when AI_REASONING_EFFORT is set, with a budget to match. */
export function qwenExtra(model, think = false) {
  const m = String(model || "").toLowerCase();
  if (!/^(qwen3|qwen-plus|qwen-flash|qwen-turbo)/.test(m) || /thinking|instruct|qwq|-vl|coder/.test(m)) return {};
  const effort = config.ai.reasoningEffort;
  if (!think && !effort) return { enable_thinking: false };
  return { enable_thinking: true, thinking_budget: { minimal: 1024, low: 4096, medium: 12000, high: 24000, xhigh: 32000, max: 38000 }[effort || "medium"] };
}
const arkCaps = new Map();
/** Room for thinking on top of the answer: Muse Spark's thinking is counted against the same output limit. */
const META_THINKING_ROOM = { minimal: 1024, low: 4096, medium: 12000 };

const uniqueSources = (list, limit = 12) => {
  const seen = new Set();
  return list.filter((s) => s?.url && /^https?:\/\//.test(s.url) && !seen.has(s.url) && seen.add(s.url)).slice(0, Math.max(1, Math.min(60, Number(limit) || 12))).map((s) => ({ url: String(s.url).slice(0, 600), title: String(s.title || "").slice(0, 160) }));
};

/**
 * One chat completion. messages: [{role:'user'|'assistant', parts:[...]}] or [{role, content:'text'}]
 * Returns { text, sources } — sources are the web pages used when `web` is on (otherwise []).
 */
// A wrong model name or key fails every request the same way. After one such refusal the app stops calling for a
// while instead of sending thousands of requests that cannot work (each would also count against the lesson).
let aiPause = { until: 0, reason: "" };
const PAUSE_MS = 5 * 60_000;
export const aiPaused = () => (Date.now() < aiPause.until ? aiPause.reason : "");
export const aiBreaker = createCircuitBreaker({ threshold: Number(process.env.AI_BREAKER_THRESHOLD) || 5, cooldownMs: Number(process.env.AI_BREAKER_COOLDOWN_MS) || 60_000 });
export const clearAiPause = () => { aiPause = { until: 0, reason: "" }; missingModels.clear(); aiBreaker.reset(); };

// v2.47 A model the key cannot use (404 "model not found") is set aside for six hours and the next configured model
// (main, fast, Quick Solve) answers instead, so one wrong name no longer fails every lesson (474 of 492 had failed).
const missingModels = new Map();
const modelMissing = (e) => /API error 404\b/.test(e?.message || "") && /model/i.test(e?.message || "");
const usable = (m) => !!m && !((missingModels.get(m) || 0) > Date.now());
const nextModel = () => [config.ai.model, config.ai.fastModel, config.ai.solveModel].find(usable) || "";
export const missingModelList = () => [...missingModels].filter(([, t]) => t > Date.now()).map(([m]) => m);

export async function completeFull(opts) {
  // v2.60 announced to the live AI usage view (src/aiLive.js) for as long as it runs; a call made on behalf of a stream that is already announced says so
  const live = opts?._noLive ? null : beginLive({ userId: opts?.userId, task: ledgerTask(opts?.purpose || "general", opts?.task), model: opts?.model || "" });
  try { return await completeFullInner(opts); } finally { live?.end(); }
}
async function completeFullInner(opts) {
  const tried = [];
  let current = opts;
  for (let hop = 0; hop < 2; hop++) {
    try { return await completeOnce(current); }
    catch (e) {
      const attempted = e?.attemptedModel || current?.model || "";
      if (attempted) tried.push(attempted);
      if (opts?.model || opts?.test || e?.cancelled || e?.status === 499) throw e;
      const missing = modelMissing(e), outage = !missing && isProviderOutage(e);
      if (!missing && !outage) throw e;
      // A missing model is set aside above; ask again so the next configured model is chosen.
      if (missing && nextModel()) return completeOnce(opts); // the model that failed is now skipped
      // Fallback routing: provider outage and another configured, usable model exists.
      let next = outage ? [config.ai.model, config.ai.fastModel, config.ai.solveModel].find((m) => m && !tried.includes(m) && usable(m) && !aiBreaker.state(`${config.ai.provider}:${m}`).open) || "" : "";
      if (!next || tried.includes(next)) throw e;
      current = { ...opts, model: next };
    }
  }
  throw new AiError("The AI provider is unavailable right now. Try again in a moment.");
}

async function completeOnce({ system, messages, json = false, maxTokens = 4000, purpose = "general", userId, fast = false, smart = false, web = false, model: only = "", test = false, maxSources = 12, timeoutMs: requestedTimeoutMs = null, rateLimitRetries = 2, fresh = false, reasoningEffort: requestedReasoningEffort = "", task = "", onDelta = null, signal = null }) {
  // v2.41 `purpose` still decides routing (research → its own provider, fast-model choices, character notes); `task`
  // names the exact job for the AI spending ledger ("research-gaps", "business-pitch-deck", "chat-slides"...).
  const ledger = ledgerTask(purpose, task);
  // v2.18 Simrah Research can run on its own provider (OpenRouter), chosen in Administration → Research.
  if (purpose === "research" && researchRouted()) {
    if (aiPaused() && !test) throw new AiError(aiPaused());
    return researchComplete({ system, messages, json, maxTokens, userId, web, fast, test, model: only, purpose: ledger, timeoutMs: requestedTimeoutMs, reasoningEffort: requestedReasoningEffort, AiError });
  }
  if (!aiEnabled()) throw new AiError("The AI engine is not configured.");
  // The monthly spending cap an administrator set (Administration → AI spending): nothing is sent once it is reached.
  if (overBudget()) throw new AiError("This month's AI budget has been used up.");
  if (aiPaused() && !test) throw new AiError(aiPaused());
  const { provider, apiKey } = config.ai;
  // v1.21: how the administrator wants Simrah to sound, and their house rules (Administration → Simrah).
  try { system = (system || "") + characterNote(purpose); } catch { /* settings unreadable: answer as usual */ }
  if (web && !webSearchEnabled()) throw new AiError("Searching the web needs the Gemini, Anthropic or Meta AI engine.");
  // v1.45 an administrator may send chosen tasks to the cheaper fast model, and ask web searches to read less.
  let savings = { fastFor: [], webDepth: "standard" };
  try { savings = savingsSettings(); } catch { /* settings unreadable: as before */ }
  const light = web && savings.webDepth === "light";
  const msgs = messages.map((m) => ({ role: m.role, parts: m.parts || [{ text: m.content }] }));
  const contextChars = String(system || "").length + msgs.reduce((n, m) => n + m.parts.reduce((k, p) => k + (p.text != null ? String(p.text).length : 4000), 0), 0);
  const hasImages = msgs.some((m) => m.parts.some((p) => p.text == null && !!p.image));
  const route = routeModel({
    only, purpose, fast, smart, web, images: hasImages, contextChars,
    researchModel: config.ai.researchModel, mainModel: config.ai.model, fastModel: config.ai.fastModel, solveModel: config.ai.solveModel,
    fastFor: savings.fastFor || [], usable,
    unavailable: (m) => aiBreaker.state(`${provider}:${m}`).open,
  });
  const model = route.model;
  const breakerKey = `${provider}:${model}`;
  // v1.44 the same request again (from anyone) is answered from the saved answers, at no cost (src/aiCache.js).
  // `fresh` asks the AI anyway (a retry after an unusable answer, "try again", a different explanation).
  let key = "";
  try { key = cacheKey({ system, messages: msgs, json, web, maxTokens, model, purpose, test }); } catch { key = ""; }
  if (key && !fresh && !inFresh()) { try { const hit = cached(key, { userId, purpose: ledger }); if (hit) return { ...hit, sources: uniqueSources(hit.sources, maxSources), cacheKey: key, cacheHit: true, model: hit.model || model }; } catch { /* the store is unreadable: ask the AI */ } }
  // v2.47 research gets up to three times the usual time, and thinks hard unless told otherwise.
  const defaultTimeout = (web ? config.ai.timeoutMs * 2 : config.ai.timeoutMs) * (purpose === "research" ? 3 : 1);
  if (purpose === "research" && !requestedReasoningEffort) requestedReasoningEffort = fast ? "medium" : "high";
  const timeout = Number.isFinite(Number(requestedTimeoutMs)) && Number(requestedTimeoutMs) > 0
    ? Math.max(1000, Math.min(defaultTimeout, Number(requestedTimeoutMs)))
    : defaultTimeout;
  // Declared out here so a reply that is then rejected (cut off, declined) is still logged with what it cost.
  let text, input = 0, cachedInput = 0, output = 0, searchRequests = 0, sources = [];
  const t0 = performance.now();
  if (!test && !aiBreaker.allow(breakerKey)) {
    const st = aiBreaker.state(breakerKey), wait = Math.max(1, Math.ceil(st.retryInMs / 1000));
    const err = new AiError(`The AI provider (${provider}) is cooling down for about ${wait} second${wait === 1 ? "" : "s"} after repeated failures. Try again shortly.`);
    err.status = 503; err.retryable = false; err.attemptedModel = model; throw err;
  }
  const walletHoldId = test ? null : reserveUsage(userId, { model, provider, system, messages: msgs, maxTokens, web, reasoningEffort: requestedReasoningEffort || config.ai.reasoningEffort || (smart ? "medium" : "low") });
  try {
    if (provider === "anthropic" || provider === "morph") {
      // Morph serves its chat models through the Anthropic Messages format (it takes the system prompt as a separate field).
      const data = await post(
        `${config.ai.baseUrl || (provider === "morph" ? "https://api.morphllm.com" : "https://api.anthropic.com")}/v1/messages`,
        { model, max_tokens: maxTokens, system, messages: msgs.map((m) => ({ role: m.role, content: toProviderContent(provider, m.parts) })), ...(web && provider === "anthropic" ? { tools: [{ type: "web_search_20250305", name: "web_search", max_uses: light ? 2 : 5 }] } : {}) },
        { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
        timeout,
        rateLimitRetries,
        signal,
      );
      text = (data.content || []).filter((c) => c.type === "text").map((c) => c.text).join("");
      for (const c of data.content || []) if (c.type === "web_search_tool_result" && Array.isArray(c.content)) sources.push(...c.content.filter((r) => r.type === "web_search_result"));
      input = data.usage?.input_tokens || 0;
      output = data.usage?.output_tokens || 0;
      if (data.stop_reason === "max_tokens") throw new AiError("The AI reply was cut off (max tokens).");
    } else if (provider === "openai" || provider === "github" || provider === "alibaba") {
      // GitHub Models, and an OpenAI-compatible proxy such as OpenRouter set with AI_BASE_URL, speak the same
      // chat-completions dialect at their own address. Models differ on two details, so the request adapts if one
      // objects: some want max_completion_tokens instead of max_tokens (or the reverse, as OpenRouter's models do),
      // and some refuse a forced JSON reply (the JSON is then parsed from the text).
      const gh = provider === "github";
      // v2.74 Alibaba Cloud Model Studio (Qwen) speaks the same dialect at its "compatible mode" address; see qwenExtra.
      const ali = provider === "alibaba";
      const custom = ali || (!gh && !!config.ai.baseUrl); // a compatible proxy, not api.openai.com itself
      const url = gh ? `${config.ai.baseUrl || "https://models.github.ai/inference"}/chat/completions` : ali ? `${config.ai.baseUrl || ALIBABA_URL}/chat/completions` : `${config.ai.baseUrl || "https://api.openai.com"}/v1/chat/completions`;
      const qx = ali ? qwenExtra(model, smart) : {};
      const headers = gh ? { authorization: `Bearer ${apiKey}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" } : { authorization: `Bearer ${apiKey}`, ...config.attribution(config.ai.baseUrl) };
      const opt = { limitKey: gh || custom ? "max_tokens" : "max_completion_tokens", json: json && jsonOff.get(model) !== "off" };
      let droppedJson = false;
      // A custom proxy can be routing to a model that always reasons before answering (Muse Spark, o-series,
      // DeepSeek R1, …), with its hidden thinking billed out of the same limit and no reasoning-effort field of
      // this app's own to turn it down. One retry with generous extra room (as Gemini gets) covers that; the
      // model's own choices are respected otherwise, so this never fires for a plain cut-off answer twice.
      const limits = custom ? [maxTokens, Math.min(65536, maxTokens * 4 + 2048)] : [maxTokens];
      let data, limitIndex = 0;
      for (let tries = 0; ; tries++) {
        try {
          data = await post(
            url,
            {
              model,
              [opt.limitKey]: limits[limitIndex],
              ...(opt.json ? { response_format: { type: "json_object" } } : {}), ...qx,
              messages: [{ role: "system", content: system }, ...msgs.map((m) => ({ role: m.role, content: toProviderContent(provider, m.parts) }))],
            },
            headers,
            timeout,
            rateLimitRetries,
            signal,
          );
          if (droppedJson) jsonOff.set(model, "off");
          if (data.choices?.[0]?.finish_reason === "length" && limitIndex < limits.length - 1) { limitIndex++; continue; }
          break;
        } catch (error) {
          // Some OpenAI-compatible servers (NVIDIA's, for one) answer JSON mode they can't do with a 500, not a 400.
          if (custom && tries < 2 && opt.json && jsonOff.get(model) !== "server" && /API error 500/.test(error.message)) { opt.json = false; droppedJson = true; continue; }
          if (droppedJson && /API error 5\d\d/.test(error.message)) jsonOff.set(model, "server");
          // Some Qwen models think only when streamed, or not at all: ask again with thinking off, then without the field.
          if (ali && tries < 3 && "enable_thinking" in qx && /API error 400/.test(error.message) && /enable_thinking|thinking|stream/i.test(error.message)) { if (qx.enable_thinking) { qx.enable_thinking = false; delete qx.thinking_budget; } else delete qx.enable_thinking; continue; }
          if (!(gh || custom) || tries >= 2 || !/API error 400/.test(error.message)) throw error;
          if (opt.limitKey === "max_tokens" && /max_completion_tokens/i.test(error.message)) opt.limitKey = "max_completion_tokens";
          else if (opt.limitKey === "max_completion_tokens" && /\bmax_tokens\b/i.test(error.message)) opt.limitKey = "max_tokens";
          else if (opt.json && /response_format|json_object|json mode/i.test(error.message)) opt.json = false;
          else throw error;
        }
      }
      text = data.choices?.[0]?.message?.content || "";
      input = data.usage?.prompt_tokens || 0;
      output = data.usage?.completion_tokens || 0;
      if (data.choices?.[0]?.finish_reason === "length") throw new AiError("The AI reply was cut off (max tokens).");
    } else if (provider === "meta") {
      // Meta Model API (api.meta.ai), Muse Spark models. Ordinary calls use Chat Completions, the plainest of its three
      // dialects; "find past questions on the web" uses the Responses API, the only one with search grounding.
      // The models always think first; `reasoning_effort` says how hard, and the limit leaves room for it. If a model
      // refuses one of the optional fields, the request is repeated without it and the refusal is remembered.
      const base = `${config.ai.baseUrl || "https://api.meta.ai"}/v1`;
      const headers = { authorization: `Bearer ${apiKey}` };
      const effort = requestedReasoningEffort || config.ai.reasoningEffort || (smart ? "medium" : "low");
      const roomy = Math.min(65536, maxTokens + (META_THINKING_ROOM[effort] ?? 24000));
      let data;
      for (let tries = 0; ; tries++) {
        const limit = metaSkips.has(`${model}:room`) ? maxTokens : roomy;
        const reasoning = !metaSkips.has(`${model}:effort`);
        try {
          data = web
            ? await post(`${base}/responses`, {
                model, max_output_tokens: limit,
                ...(metaSkips.has(`${model}:store`) ? {} : { store: false }), // nothing is kept on Meta's side between requests
                ...(reasoning ? { reasoning: { effort } } : {}),
                tools: [{ type: "web_search", ...(light && !metaSkips.has(`${model}:context`) ? { search_context_size: "low" } : {}) }],
                // The system prompt goes first as a "developer" message, the form Meta's own examples use.
                input: [{ role: "developer", content: [{ type: "input_text", text: system }] }, ...msgs.map((m) => ({ role: m.role, content: toResponsesContent(m.role, m.parts) }))],
              }, headers, timeout, rateLimitRetries, signal)
            : await post(`${base}/chat/completions`, {
                model, max_completion_tokens: limit,
                ...(reasoning ? { reasoning_effort: effort } : {}),
                ...(json && !metaSkips.has(`${model}:json`) ? { response_format: { type: "json_object" } } : {}),
                messages: [{ role: "system", content: system }, ...msgs.map((m) => ({ role: m.role, content: toProviderContent(provider, m.parts) }))],
              }, headers, timeout, rateLimitRetries, signal);
          break;
        } catch (error) {
          if (tries >= 3 || !/API error 400/.test(error.message)) throw error;
          const skip = /response_format|json_object|json mode/i.test(error.message) && json && !web ? "json"
            : /\bstore\b/i.test(error.message) && web && !metaSkips.has(`${model}:store`) ? "store"
            : /search_context/i.test(error.message) && light && !metaSkips.has(`${model}:context`) ? "context"
            : /reasoning/i.test(error.message) && reasoning ? "effort"
            : /max_(completion|output)_tokens|max.?tokens|output tokens?/i.test(error.message) && limit !== maxTokens ? "room" : null;
          if (!skip) throw error;
          metaSkips.add(`${model}:${skip}`);
        }
      }
      if (web) {
        searchRequests = (Array.isArray(data.output) ? data.output : []).filter((item) => item?.type === "web_search_call").length;
        const said = (data.output || []).filter((o) => o.type === "message").flatMap((o) => o.content || []).filter((c) => c.type === "output_text");
        text = said.map((c) => c.text || "").join("") || (typeof data.output_text === "string" ? data.output_text : "");
        sources = said.flatMap((c) => c.annotations || []).filter((a) => a.type === "url_citation");
        input = data.usage?.input_tokens || 0;
        cachedInput = data.usage?.input_tokens_details?.cached_tokens || 0;
        output = data.usage?.output_tokens || 0;
        if (data.status === "failed") throw new AiError(`meta API error: ${data.error?.message || "the request failed"}`);
        if (data.status === "incomplete" && /max_output_tokens|length/.test(data.incomplete_details?.reason || "")) throw new AiError("The AI reply was cut off (max tokens).");
        if (!text && data.status === "incomplete") throw new AiError(`The AI declined to answer (${data.incomplete_details?.reason || "incomplete"}).`);
      } else {
        const choice = data.choices?.[0];
        text = choice?.message?.content || "";
        input = data.usage?.prompt_tokens || 0;
        cachedInput = data.usage?.prompt_tokens_details?.cached_tokens || 0;
        output = data.usage?.completion_tokens || 0; // thinking is included in this figure, as it is in the bill
        if (choice?.finish_reason === "length") throw new AiError("The AI reply was cut off (max tokens).");
        if (!text && choice?.finish_reason === "content_filter") throw new AiError("The AI declined to answer (content_filter).");
      }
    } else if (provider === "byteplus") {
      // BytePlus ModelArk (ByteDance's Seed models, and others it hosts): OpenAI-style chat completions at a regional
      // address. Keys only work in the region that issued them, so AI_BASE_URL switches region (Europe:
      // https://ark.eu-west.bytepluses.com/api/v3). Seed models think before answering unless told not to, and the
      // thinking is billed as output, so it is switched off except for Quick Solve; AI_REASONING_EFFORT turns it on
      // everywhere. `max_tokens` limits the answer only. There is no forced-JSON mode: JSON is parsed from the text.
      const url = `${config.ai.baseUrl || "https://ark.ap-southeast.bytepluses.com/api/v3"}/chat/completions`;
      const effort = { xhigh: "high", max: "high" }[config.ai.reasoningEffort] || config.ai.reasoningEffort;
      let data;
      for (let tries = 0; ; tries++) {
        const limit = Math.min(maxTokens, arkCaps.get(model) || Infinity);
        const think = arkSkips.has(`${model}:think`) ? {}
          : effort && !arkSkips.has(`${model}:effort`) ? { reasoning_effort: effort }
          : effort || smart ? {} : { thinking: { type: "disabled" } };
        try {
          data = await post(url, {
            model, max_tokens: limit, ...think,
            messages: [{ role: "system", content: system }, ...msgs.map((m) => ({ role: m.role, content: toProviderContent(provider, m.parts) }))],
          }, { authorization: `Bearer ${apiKey}` }, timeout, rateLimitRetries, signal);
          break;
        } catch (error) {
          if (tries >= 3 || !/API error 400/.test(error.message)) throw error;
          // A model that does not take one of the optional fields says so; ask again without it and remember.
          if (think.reasoning_effort && /reasoning_effort/i.test(error.message)) arkSkips.add(`${model}:effort`);
          else if (think.thinking && /thinking/i.test(error.message)) arkSkips.add(`${model}:think`);
          else if (/max_tokens/i.test(error.message) && limit > 1024) {
            // "max_tokens must be at most 8192": use the figure it names if there is one, otherwise half.
            const named = (error.message.match(/\d{3,7}/g) || []).map(Number).filter((n) => n >= 1024 && n < limit);
            arkCaps.set(model, named.length ? Math.max(...named) : Math.floor(limit / 2));
          } else throw error;
        }
      }
      const choice = data.choices?.[0];
      text = choice?.message?.content || "";
      input = data.usage?.prompt_tokens || 0;
      output = data.usage?.completion_tokens || 0; // includes any thinking, as the bill does
      if (choice?.finish_reason === "length") throw new AiError("The AI reply was cut off (max tokens).");
      if (!text && choice?.finish_reason === "content_filter") throw new AiError("The AI declined to answer (content_filter).");
    } else {
      // Gemini 2.5+ models "think" before answering and the thinking is paid for out of maxOutputTokens, which used
      // to cut lessons off half-way. So the limit is given generous headroom; if this model rejects a limit that
      // high, the request is repeated once with the plain figure.
      const url = `${config.ai.baseUrl || "https://generativelanguage.googleapis.com"}/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const budgets = [Math.min(65536, maxTokens * 4 + 2048), maxTokens];
      // Gemini sometimes refuses to transcribe text that closely matches its training data (finishReason RECITATION) —
      // common on well-known books. Google's own advice is to raise the temperature and try again; it usually
      // answers the second time, so this is tried before giving up (https://ai.google.dev/gemini-api/docs/troubleshooting).
      let data, cand;
      for (let recited = 0; ; recited++) {
        for (const [i, limit] of budgets.entries()) {
          try {
            data = await post(
              url,
              {
                systemInstruction: { parts: [{ text: system }] },
                contents: msgs.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: toProviderContent(provider, m.parts) })),
                // Google Search grounding cannot be combined with a forced JSON response type; the JSON is parsed from the text instead.
                generationConfig: { maxOutputTokens: limit, ...(json && !web ? { responseMimeType: "application/json" } : {}), ...(config.ai.thinkingBudget != null ? { thinkingConfig: { thinkingBudget: config.ai.thinkingBudget } } : {}), ...(recited ? { temperature: 1 } : {}) },
                ...(web ? { tools: [{ google_search: {} }] } : {}),
              },
              { "x-goog-api-key": apiKey },
              timeout,
              rateLimitRetries,
              signal,
            );
            break;
          } catch (error) {
            if (i === budgets.length - 1 || !/API error 400/.test(error.message) || !/max.?output.?tokens|output token/i.test(error.message)) throw error;
          }
        }
        cand = data.candidates?.[0];
        if (cand?.finishReason !== "RECITATION" || recited >= 2) break;
      }
      text = (cand?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("");
      sources = (cand?.groundingMetadata?.groundingChunks || []).map((c) => c.web && { url: c.web.uri, title: c.web.title }).filter(Boolean);
      input = data.usageMetadata?.promptTokenCount || 0;
      output = (data.usageMetadata?.candidatesTokenCount || 0) + (data.usageMetadata?.thoughtsTokenCount || 0);
      if (cand?.finishReason === "MAX_TOKENS") throw new AiError("The AI reply was cut off (max tokens).");
      if (!text && cand?.finishReason === "RECITATION") throw new AiError("The AI declined to transcribe this because the text closely matches a known published work (RECITATION), even after retrying. Try a smaller part of the file, or a different AI provider for this upload.");
      if (!text && cand?.finishReason) throw new AiError(`The AI declined to answer (${cand.finishReason}).`);
      if (!text && data.promptFeedback?.blockReason) throw new AiError(`The AI declined to answer (${data.promptFeedback.blockReason}).`);
    }
    if (!test) aiBreaker.recordSuccess(breakerKey);
    logUsage({ userId, model, purpose: ledger, input, cachedInput, output, searchRequests, ok: true, walletHoldId, ms: performance.now() - t0 });
    try { remember(key, { purpose: ledger, model, web, text, sources: uniqueSources(sources, 60), input, cachedInput, output, searchRequests }); } catch { /* saving must never break a request */ }
    return { text, sources: uniqueSources(sources, maxSources), cacheKey: key, model, provider, usage: { inputTokens: input, cachedInputTokens: cachedInput, outputTokens: output } };
  } catch (error) {
    logUsage({ userId, model, purpose: ledger, input, cachedInput, output, searchRequests, ok: false, error: error.message, walletHoldId, ms: performance.now() - t0 });
    if (signal?.aborted) {
      if (!test) aiBreaker.recordSuccess(breakerKey);
      throw Object.assign(new AiError("Stopped."), { status: 499, cancelled: true, retryable: false, attemptedModel: model });
    }
    const wasPaused = !!aiPaused();
    const rawMessage = String(error?.message || "");
    if (!test && /API error 402\b/.test(rawMessage))
      aiPause = { until: Date.now() + PAUSE_MS, reason: `AI paused for 5 minutes: the AI provider says the account is out of credit (${rawMessage.slice(0, 120)}). Add credit, or raise the API key's spending limit, on the provider's website. Lessons carry on by themselves once it answers again.` };
    else if (!test && !only && modelMissing(error) && (missingModels.set(model, Date.now() + 6 * 3600_000), nextModel())) {
      if (!wasPaused) alertAdmins("ai", { title: `The AI model ${model} isn't available`, lines: [`${rawMessage.slice(0, 200)}`, `Simrah is using ${nextModel()} instead for the next six hours. Fix AI_MODEL (or the key's access) to use ${model} again.`] });
    }
    else if (!test && /API error (401|403|404)\b/.test(rawMessage))
      aiPause = { until: Date.now() + PAUSE_MS, reason: `AI paused for 5 minutes after: ${rawMessage.slice(0, 160)} Check AI_MODEL and the API key, then restart the app.` };
    if (!test && !wasPaused && aiPaused())
      alertAdmins("ai", { title: /API error 402\b/.test(rawMessage) ? "The AI is out of credit" : "The AI has stopped answering", lines: [aiPaused(), "Until it is fixed, lessons use the built-in engine and AI answers are off. Lessons waiting for the AI are tried again by themselves.", "Administration → AI engine → Test the AI says exactly what is wrong."], href: "/admin", key: "ai-pause", every: 6 * 3_600_000 });
    const err = error instanceof AiError || error instanceof HttpError ? error : new AiError(error?.name === "TimeoutError" ? "The AI service took too long to respond." : (error?.message || "The AI request failed."));
    if (err.status == null) {
      const m = /API error (\d{3})\b/.exec(String(err.message || ""));
      if (m) err.status = Number(m[1]);
      else if (error?.name === "TimeoutError") err.status = 504;
      else if (error?.status) err.status = error.status;
    }
    if (err.retryable == null) err.retryable = isRetryableError(err);
    err.attemptedModel = model;
    if (!test) { if (isProviderOutage(err)) aiBreaker.recordFailure(breakerKey); else if (!err.cancelled && err.status !== 499) aiBreaker.recordSuccess(breakerKey); }
    throw err;
  }
}

export const complete = async (opts) => (await completeFull(opts)).text;

/*
 * v1.8.5 — "Test the AI" in Administration. Asks the provider which models this key can use (Meta and OpenAI list
 * them at /v1/models), then sends a one-word request to each model the app is set to use (main, fast, Quick Solve),
 * so a 404 says exactly which name is wrong. Nothing about the key is shown except its length and whether it has
 * stray spaces or quotes. A main model that answers lifts the 5-minute pause.
 */
async function listModels() {
  const { provider, apiKey, baseUrl } = config.ai;
  const url = provider === "meta" ? `${baseUrl || "https://api.meta.ai"}/v1/models`
    : provider === "openai" ? `${baseUrl || "https://api.openai.com"}/v1/models`
    : provider === "alibaba" ? `${baseUrl || ALIBABA_URL}/models` : "";
  if (!url) return { ids: null, error: "" };
  try {
    const res = await fetch(url, { headers: { authorization: `Bearer ${apiKey}`, ...config.attribution(url) }, signal: AbortSignal.timeout(20_000) });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch { /* reported below */ }
    if (!res.ok) return { ids: null, error: `HTTP ${res.status}: ${data?.error?.message || text.replace(/\s+/g, " ").slice(0, 160)}` };
    const list = Array.isArray(data?.data) ? data.data : Array.isArray(data?.models) ? data.models : [];
    return { ids: list.map((m) => m.id || m.name).filter(Boolean), error: "" };
  } catch (error) {
    return { ids: null, error: error.name === "TimeoutError" ? "no answer within 20 seconds" : error.message };
  }
}

// Chat models worth trying first, best for writing lessons first; anything for pictures, speech, search or safety
// checks is skipped.
const PREFERRED = [/nemotron.*super/, /llama-3\.3-70b/, /qwen3.*(instruct|a\d+b)/, /deepseek-v3/, /gpt-oss-120b/, /mistral.*(large|medium)/, /llama-3\.1-70b/, /instruct/];
const NOT_CHAT = /embed|rerank|guard|safety|reward|retriever|parse|clip|vision|-vl|vila|whisper|tts|asr|ocr|detector|paddle|nv-?yolo|pii|content|translate|coder|math/i;
async function tryAlternatives(available, skip, limit = 5) {
  const rank = (id) => { const i = PREFERRED.findIndex((re) => re.test(id.toLowerCase())); return i < 0 ? 99 : i; };
  const picks = available.filter((id) => !skip.includes(id) && !NOT_CHAT.test(id) && rank(id) < 99).sort((a, b) => rank(a) - rank(b)).slice(0, limit);
  return Promise.all(picks.map(async (model) => {
    const started = Date.now();
    try {
      const reply = completeFull({ system: "Reply with the single word OK.", messages: [{ role: "user", content: "Say OK." }], maxTokens: 2000, purpose: "test", model, test: true });
      const { text } = await Promise.race([reply, new Promise((_, no) => setTimeout(() => no(new Error("no answer within 40 seconds")), 40_000))]);
      return { model, ok: true, ms: Date.now() - started, reply: String(text).slice(0, 40) };
    } catch (error) {
      return { model, ok: false, ms: Date.now() - started, error: error.message.slice(0, 160) };
    }
  }));
}

export async function diagnoseAi() {
  const { provider, apiKey, baseUrl } = config.ai;
  const messy = (v = "") => v !== v.trim().replace(/^["']+|["']+$/g, "");
  const key = { set: !!apiKey, length: apiKey.length, trimmed: messy(process.env.AI_API_KEY) };
  const roles = [["Main", "AI_MODEL", config.ai.model], ["Fast tasks", "AI_FAST_MODEL", config.ai.fastModel], ["Quick Solve", "AI_SOLVE_MODEL", config.ai.solveModel]]
    .filter(([, , m]) => m).map(([label, env, model]) => ({ label, env, model, trimmed: messy(process.env[env]) }));
  const out = { provider: provider || null, baseUrl: baseUrl || null, key, roles, available: null, listError: "", tests: [], advice: [] };
  if (!aiEnabled()) {
    out.advice.push("The AI is off: AI_PROVIDER, AI_MODEL and AI_API_KEY must all be set, then restart the app.");
    return out;
  }
  const listed = await listModels();
  out.available = listed.ids;
  out.listError = listed.error;
  for (const model of [...new Set(roles.map((r) => r.model))]) {
    const started = Date.now();
    try {
      // A generous budget: a model that always reasons before answering (Muse Spark, o-series, DeepSeek R1 and
      // others, many of them reached through a proxy like OpenRouter where the app has no reasoning-effort control
      // of its own) spends part of this on hidden thinking before the one visible word, and 20 tokens is not enough.
      const { text } = await completeFull({ system: "Reply with the single word OK.", messages: [{ role: "user", content: "Say OK." }], maxTokens: 2000, purpose: "test", model, test: true });
      out.tests.push({ model, ok: true, ms: Date.now() - started, reply: String(text).slice(0, 40) });
    } catch (error) {
      out.tests.push({ model, ok: false, ms: Date.now() - started, error: error.message.slice(0, 300) });
    }
  }
  // Plain advice for what the results say.
  if (key.trimmed) out.advice.push("AI_API_KEY had spaces, a line break or quotes around it in the environment. The app now strips them, but correct it in Setup Node.js App.");
  for (const r of out.roles) if (r.trimmed) out.advice.push(`${r.env} had spaces or quotes around it ("${r.model}"). The app now strips them, but correct it in Setup Node.js App.`);
  if (/^(401|403)\b/.test(listed.error.replace(/^HTTP /, ""))) out.advice.push("The provider refused the key itself. Create a new key, put it in AI_API_KEY, and restart.");
  for (const t of out.tests.filter((x) => !x.ok)) {
    const r = out.roles.find((x) => x.model === t.model);
    if (out.available && !out.available.includes(t.model))
      out.advice.push(`${r.env} is "${t.model}", which this key cannot use. Models this key can use: ${out.available.slice(0, 12).join(", ") || "none"}. Change ${r.env} to one of them and restart.`);
    else if (/API error 404/.test(t.error) && /not found for account/i.test(t.error))
      // v1.12.5: NVIDIA lists models a free account can't always call ("Function … Not found for account"). The
      // address is right (removing it would send the key to OpenAI); another model from the list is the way out.
      out.advice.push(`${t.model} is listed for this key, but the provider says it isn't available to your account right now (it may have been paused or moved). Change ${r.env} to a model that answers below and restart.`);
    else if (/API error 404/.test(t.error))
      out.advice.push(`${t.model} answered 404 although ${out.available ? "the key lists it" : "the model list could not be read"}. ${baseUrl && provider !== "openai" ? `AI_BASE_URL is set to ${baseUrl}; remove it so the app uses the provider's own address.` : "Check the model name exactly as the provider's dashboard shows it."}`);
    else if (/API error 402/.test(t.error)) out.advice.push("The provider says this account is out of credit, or the key has reached its spending limit. Add credit (or raise the key's limit) on the provider's website, then test again.");
    else if (/API error (401|403)/.test(t.error)) out.advice.push(`${t.model} was refused (${t.error.slice(0, 80)}). The key may not have access to it, or may be wrong.`);
    else if (/cut off/.test(t.error)) out.advice.push(`${t.model} ran out of room before answering, even with 2000 tokens here — it may spend most of its budget on hidden "thinking" before replying. Real lessons use a larger budget and are less likely to be cut off, but if they are too, try a non-reasoning model or ask the proxy to disable reasoning for this model.`);
  }
  const main = out.tests.find((t) => t.model === config.ai.model);
  // v1.12.5: the main model failed but the key lists others: try a few likely chat models, so the advice can name
  // one that works now instead of leaving the administrator to guess from a long list.
  if (main && !main.ok && out.available?.length) {
    out.alternatives = await tryAlternatives(out.available, out.tests.map((t) => t.model));
    const good = out.alternatives.filter((a) => a.ok).map((a) => a.model);
    out.advice.push(good.length ? `These models answered just now: ${good.join(", ")}. Put one of them in AI_MODEL (the first is the best fit for lessons) and restart.` : "None of the other models tried answered either. The provider may be having trouble; test again later.");
  }
  if (main?.ok) {
    clearAiPause();
    if (!out.advice.length) out.advice.push("Every model answered. The AI is working, and lessons that were waiting will be written on the next retry.");
  }
  return out;
}

/**
 * v2.80.3 Check model names before they are saved (Voice & rules → AI engine): lists the models the key can use and
 * sends a one-word request to each name given, so a typo is caught before it stops lessons for everyone. Nothing is
 * saved and the live engine is not touched. `models` is { role: name }; empty names are skipped.
 */
export async function checkModels(models = {}) {
  const out = { enabled: aiEnabled(), provider: config.ai.provider || null, available: null, listError: "", tests: [] };
  if (!out.enabled) return { ...out, ok: true };
  const listed = await listModels();
  out.available = listed.ids;
  out.listError = listed.error;
  const byModel = new Map();
  for (const [role, raw] of Object.entries(models)) {
    const model = String(raw || "").trim();
    if (!model) continue;
    if (!byModel.has(model)) byModel.set(model, []);
    byModel.get(model).push(role);
  }
  for (const [model, roles] of [...byModel].slice(0, 6)) {
    const started = Date.now();
    try {
      const { text } = await completeFull({ system: "Reply with the single word OK.", messages: [{ role: "user", content: "Say OK." }], maxTokens: 2000, purpose: "test", model, test: true });
      out.tests.push({ model, roles, ok: true, ms: Date.now() - started, reply: String(text).slice(0, 40) });
    } catch (error) {
      const unknown = out.available && !out.available.includes(model);
      out.tests.push({ model, roles, ok: false, ms: Date.now() - started, error: unknown ? `This key can't use "${model}".` : String(error.message || error).slice(0, 300) });
    }
  }
  out.ok = out.tests.every((t) => t.ok);
  return out;
}

/** Parses JSON from a model reply, tolerating code fences or surrounding prose. */
export function parseJsonReply(text) {
  const cleaned = String(text).trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
    throw new AiError("The AI reply was not valid JSON.");
  }
}

export async function completeJson(opts, attempts = 2) {
  return (await completeJsonFull(opts, attempts)).data;
}

/** Like completeJson, but also returns the web pages used ({ data, sources }) — for answers grounded in a web search. */
export async function completeJsonFull(opts, attempts = 2) {
  let lastError;
  for (let i = 0; i < attempts; i++) {
    let key = "";
    try {
      // v1.44 a saved answer that can't be read is dropped, and the next try asks the AI afresh.
      const r = await completeFull({ ...opts, json: true, fresh: opts.fresh || i > 0 });
      key = r.cacheKey;
      return { data: parseJsonReply(r.text), sources: r.sources };
    } catch (error) {
      try { forget(key); } catch { /* ignore */ }
      lastError = error;
      if (!(error instanceof AiError) || /API error 4(0[0-4]|1\d)|AI paused/.test(error.message)) break;
    }
  }
  throw lastError;
}

/** Reads text from a photo of notes or a textbook page. */
export async function readImage(buf, mime, userId) {
  if (["anthropic", "morph", "meta", "byteplus", "alibaba"].includes(config.ai.provider) && !["image/jpeg", "image/png", "image/gif", "image/webp"].includes(mime))
    throw new AiError("This photo format isn't supported by the configured AI. Please upload JPG or PNG.");
  if (["openai", "github"].includes(config.ai.provider) && mime === "image/heic") throw new AiError("HEIC photos aren't supported by the configured AI. Please upload JPG or PNG.");
  return complete({
    system: "You transcribe study material from images accurately. Output only the transcribed content as Markdown.",
    messages: [{
      role: "user",
      parts: [
        { image: { mime, data: buf.toString("base64") } },
        { text: "Transcribe all readable text in this image of study material. Keep headings (as #/##), lists and the reading order. Describe any diagram, chart or table briefly in square brackets, e.g. [Diagram: …]. If handwriting is unclear, give your best reading followed by (?)." },
      ],
    }],
    maxTokens: 4000,
    purpose: "ocr",
    userId,
  });
}

/** Transcribes a lecture recording (OpenAI or Gemini). */
export async function transcribe(buf, mime, filename, userId) {
  const { provider, apiKey } = config.ai;
  if (!aiEnabled()) throw new AiError("Recordings need the AI engine. Ask your administrator to configure it.");
  if (overBudget()) throw new AiError("This month's AI budget has been used up.");
  // (Meta has a transcription service, but it only takes ten-minute WAV files, which is not what a phone records.)
  if (["anthropic", "github", "morph", "meta", "byteplus", "alibaba"].includes(provider)) throw new AiError(`Recordings need an OpenAI or Gemini key — ${{ github: "GitHub Models", morph: "Morph", meta: "the Meta Model API", alibaba: "Alibaba Qwen", byteplus: "BytePlus" }[provider] || "the Anthropic API"} cannot transcribe lecture recordings.`);
  if (provider === "openai") {
    if (buf.length > 25 * 1048576) throw new AiError("Recordings must be under 25 MB for transcription. Split the lecture into parts.");
    const model = config.ai.transcribeModel || "whisper-1";
    const form = new FormData();
    form.append("file", new Blob([buf], { type: mime }), filename);
    form.append("model", model);
    form.append("response_format", "text");
    const walletHoldId = reserveAudioUsage(userId, buf.length);
    try {
      const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
        method: "POST", headers: { authorization: `Bearer ${apiKey}` }, body: form, signal: AbortSignal.timeout(config.ai.timeoutMs * 3),
      });
      const text = await res.text();
      if (!res.ok) throw new AiError(`openai transcription error ${res.status}: ${text.slice(0, 200)}`);
      logUsage({ userId, model, purpose: "transcribe", ok: true, walletHoldId });
      return text;
    } catch (error) {
      logUsage({ userId, model, purpose: "transcribe", ok: false, error: error.message, walletHoldId });
      throw error instanceof AiError ? error : new AiError(error.message);
    }
  }
  if (buf.length > 19 * 1048576) throw new AiError("Recordings must be under 19 MB for transcription with Gemini. Split the lecture into parts.");
  return complete({
    system: "You transcribe lecture recordings accurately for students.",
    messages: [{ role: "user", parts: [{ audio: { mime, data: buf.toString("base64") } }, { text: "Transcribe this lecture verbatim but drop filler words (um, uh). Start a new paragraph whenever the speaker changes topic, and add a short ## heading before each new topic." }] }],
    maxTokens: 16000,
    purpose: "transcribe",
    userId,
  });
}

/** Scanned PDFs are read this many pages per AI call, so a long scan never overflows one answer. */
export const SCAN_BATCH_PAGES = 12;
export const SCAN_MAX_PAGES = 150; // for learners; administrators (building Islamic books, say) have no page limit

/**
 * Reads a scanned PDF (images of pages, no text layer) with the provider's native PDF support. Short scans go in one
 * call; longer ones are read a batch of pages at a time (the whole file is sent each time, and the AI is told which
 * pages to transcribe), so a 48- or 150-page scan works instead of being turned away.
 */
export async function readScannedPdf(buf, pages, userId, onProgress, { maxPages = SCAN_MAX_PAGES } = {}) {
  if (pages > maxPages) throw new AiError(`This PDF is scanned (no text layer) and has ${pages} pages. Scanned PDFs up to ${maxPages} pages can be read — split it into parts, or upload photos of the pages you need.`);
  if (buf.length > 30 * 1048576) throw new AiError("This scanned PDF is too large to read (over 30 MB). Split it into smaller parts, or save it at a lower quality.");
  const data = buf.toString("base64");
  const rules = "Keep headings as #/## and lists. Describe diagrams or tables briefly in square brackets. Skip page numbers and running headers.";
  const read = (ask) => complete({
    system: "You transcribe study material accurately. Output only the transcribed content as Markdown.",
    messages: [{ role: "user", parts: [{ pdf: { data } }, { text: ask }] }],
    maxTokens: 16000,
    purpose: "ocr-pdf",
    userId,
  });
  if (pages <= SCAN_BATCH_PAGES + 4) return read(`Transcribe all the text in this scanned document in reading order. ${rules}`);
  const parts = [];
  for (let from = 1; from <= pages; from += SCAN_BATCH_PAGES) {
    const to = Math.min(pages, from + SCAN_BATCH_PAGES - 1);
    onProgress?.((from - 1) / pages);
    const text = await read(`This scanned document has ${pages} pages. Transcribe ONLY pages ${from} to ${to} (counting the first page of the file as page 1), in reading order. Do not include text from any other page and do not summarise. ${rules} If those pages are blank, reply with nothing.`);
    if (text?.trim()) parts.push(text.trim());
  }
  onProgress?.(1);
  return parts.join("\n\n");
}
