// v2.18 Simrah Research AI: a provider of its own (OpenRouter), independent of the app's main AI.
// Used by completeFull when purpose is "research" and an administrator chose OpenRouter in Administration → Research.
import { config } from "../config.js";
import { db, now } from "../db.js";
import { HttpError } from "../http.js";
import { recordLive } from "../aiLive.js";
import { reserveUsage, settleUsage } from "../usageWallet.js";
import { costToFreeze } from "../cost.js";

export const researchRouted = () => config.researchAi.provider === "openrouter" && !!config.researchAi.apiKey && !!config.researchAi.model;

function log({ userId, model, purpose, input = 0, output = 0, searchRequests = 0, ok, error, walletHoldId = null, costUsd = null, ms = null }) {
  try {
    // OpenRouter reports what the call really cost; use that when it did, otherwise price it from the tokens now.
    let [fToken, fGround, fImage] = costToFreeze({ model, input, cachedInput: 0, output, searchRequests, imageCount: 0 });
    if (costUsd != null && Number.isFinite(Number(costUsd)) && Number(costUsd) >= 0) { fToken = Number(costUsd); fGround = 0; fImage = 0; }
    db.run("INSERT INTO ai_usage (user_id, provider, model, purpose, input_tokens, cached_input_tokens, output_tokens, search_requests, image_count, ok, error, created_at, duration_ms, cost_token_usd, cost_ground_usd, cost_image_usd) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      userId || null, "openrouter", model, purpose, input, 0, output, searchRequests, 0, ok ? 1 : 0, error ? String(error).slice(0, 300) : (costUsd != null ? `cost_usd=${costUsd}` : null), now(), ms == null ? null : Math.round(ms), fToken, fGround, fImage);
  } catch { /* usage logging must never break a request */ }
  recordLive({ userId, model, task: purpose, input, output, searchRequests, ok, error, ms });
  try { settleUsage(walletHoldId, { model, input, cachedInput: 0, output, searchRequests, imageCount: 0, ok, purpose: "research" }); } catch { /* metering must not hide the reply */ }
}

export async function researchComplete({ system = "", messages = [], json = false, maxTokens = 4000, userId, web = false, fast = false, test = false, model: only = "", timeoutMs = null, reasoningEffort = "", AiError, purpose = "research" }) {
  const r = config.researchAi;
  if (!researchRouted()) throw new AiError("Research AI is not set up: add the OpenRouter key and a model in Administration → Research.");
  const model = only || (fast && r.fastModel) || r.model;
  const useWeb = web && r.web;
  const t0 = performance.now();
  const chat = [];
  if (system) chat.push({ role: "system", content: system });
  for (const m of messages) chat.push({ role: m.role === "model" ? "assistant" : m.role, content: m.content ?? (m.parts || []).map((p) => p.text || "").join("") });
  const walletHoldId = test ? null : reserveUsage(userId, { model, provider: "openrouter", system, messages: chat.map((m) => ({ role: m.role, content: m.content })), maxTokens, web: useWeb, reasoningEffort: reasoningEffort || "medium" });
  // Reasoning models (DeepSeek V4, R1, o-series...) spend part of max_tokens on thinking; with a tight cap the visible
  // answer comes back empty. So: leave room for the thinking, keep it modest, and retry once more plainly if still empty.
  // v2.47 more room to think (research answers were being squeezed): 16,000 tokens of thinking on top of the answer.
  const room = (n) => Math.min(64000, Math.max(Number(n) || 0, 0) + 16000);
  const mk = (retry) => {
    const b = { model, messages: chat, max_tokens: retry ? room(maxTokens) * 2 : room(maxTokens), usage: { include: true } };
    if (json && !retry) b.response_format = { type: "json_object" };
    b.reasoning = { effort: retry ? "low" : (["low", "medium", "high"].includes(reasoningEffort) ? reasoningEffort : (fast ? "low" : "high")) };
    if (useWeb) b.plugins = [{ id: "web", max_results: 6 }];
    return b;
  };
  let data;
  const call = async (body) => {
    const res = await fetch(`${r.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${r.apiKey}`, ...config.attribution(r.baseUrl || "https://openrouter.ai", "Research") },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(Math.max(20_000, Number(timeoutMs) || (useWeb ? 360_000 : 300_000))), // v2.47 up to five or six minutes to reason
    });
    const raw = await res.text();
    let d; try { d = JSON.parse(raw); } catch { throw new AiError(`OpenRouter answered with something that is not JSON (HTTP ${res.status}).`); }
    if (!res.ok || d.error) {
      const msg = d.error?.message || `HTTP ${res.status}`;
      throw new AiError(res.status === 401 ? "OpenRouter rejected the API key. Check it in Administration → Research."
        : res.status === 402 ? "OpenRouter says the account is out of credit. Add credit at openrouter.ai."
        : res.status === 404 ? `OpenRouter has no model called "${model}". Check the name in Administration → Research.`
        : `OpenRouter error: ${String(msg).slice(0, 240)}`);
    }
    return d;
  };
  const textOf = (d) => { const m = d.choices?.[0]?.message; return (typeof m?.content === "string" ? m.content : (m?.content || []).map((c) => c.text || "").join("")).trim(); };
  // v2.49 a model with a smaller output limit than the thinking room asked for: ask again with a smaller budget.
  const tooBig = (e) => /max_?tokens|max_completion|output tokens|context length|context_length|too (many|large)|maximum context/i.test(String(e?.message || ""));
  const shrink = async (body) => {
    try { return await call(body); }
    catch (e) {
      if (!tooBig(e)) throw e;
      try { return await call({ ...body, max_tokens: Math.max(2000, Math.min(16000, Number(maxTokens) || 4000)) }); }
      catch (e2) { if (!tooBig(e2)) throw e2; return call({ ...body, max_tokens: Math.min(8000, Math.max(1500, Number(maxTokens) || 4000)), reasoning: { effort: "low" } }); }
    }
  };
  try {
    data = await shrink(mk(false));
    let text = textOf(data);
    if (!text) { const first = data; data = await shrink(mk(true)); text = textOf(data); if (data.usage && first.usage) data.usage = { ...data.usage, prompt_tokens: (data.usage.prompt_tokens || 0) + (first.usage.prompt_tokens || 0), completion_tokens: (data.usage.completion_tokens || 0) + (first.usage.completion_tokens || 0) }; }
    if (!text) throw new AiError(`The research model returned an empty answer${data.choices?.[0]?.finish_reason ? ` (${data.choices[0].finish_reason})` : ""}. Try again or choose another model in Administration → Research.`);
    const msg = data.choices?.[0]?.message;
    const sources = [...new Map((msg?.annotations || []).filter((a) => a.type === "url_citation" && a.url_citation?.url).map((a) => [a.url_citation.url, { title: a.url_citation.title || a.url_citation.url, url: a.url_citation.url }])).values()];
    log({ userId, model, purpose, ms: performance.now() - t0, input: data.usage?.prompt_tokens || 0, output: data.usage?.completion_tokens || 0, searchRequests: useWeb ? 1 : 0, ok: true, walletHoldId, costUsd: data.usage?.cost ?? null });
    return { text, sources, model, provider: "openrouter" };
  } catch (e) {
    log({ userId, model, purpose, ok: false, error: e.message, walletHoldId, ms: performance.now() - t0 });
    if (e instanceof HttpError || e instanceof AiError) throw e;
    throw new AiError(e.name === "TimeoutError" ? "The research model took too long. Try again." : `Could not reach OpenRouter: ${e.message}`);
  }
}
