// v2.41 Streamed AI answers for Simrah Chat: words appear as the model writes them instead of after the whole answer
// (the chat used to wait 7–9 seconds for a reply in one piece). Same providers as src/engine/ai.js (Anthropic, OpenAI
// and compatible proxies, Meta chat completions, BytePlus, Gemini), same spending ledger, wallet hold, budget cap and
// pause. Anything that can't stream — web search, the research provider, a provider that refuses `stream` — falls back
// to the ordinary call in ai.js and is delivered in one piece, so the chat never breaks because of streaming.
import { aiEnabled, config } from "../config.js";
import { overBudget } from "../cost.js";
import { reserveUsage } from "../usageWallet.js";
import { characterNote } from "../character.js";
import { beginLive } from "../aiLive.js";
import { AiError, ALIBABA_URL, aiBreaker, aiPaused, completeFull, ledgerTask, logAiUsage, qwenExtra } from "./ai.js";
import { researchRouted } from "./researchAi.js";
import { isProviderOutage, isRetryableError, isRetryableStatus, retryDelayMs } from "./resilience.js";
import { routeModel } from "./routing.js";

const STREAMABLE = new Set(["anthropic", "morph", "openai", "github", "meta", "byteplus", "alibaba", "gemini", "google"]);

/** Reads a Server-Sent Events body and calls onData(json) for every `data:` line. */
async function readSse(res, onData) {
  const reader = res.body.getReader(), dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).replace(/\r$/, ""); buf = buf.slice(i + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      let j; try { j = JSON.parse(data); } catch { continue; }
      onData(j);
    }
  }
}

const parts = (m) => m.parts || [{ text: m.content }];
const textOnly = (m) => parts(m).every((p) => p.text != null);
const anthropicContent = (ps) => ps.map((p) => (p.text != null ? { type: "text", text: p.text } : { type: "image", source: { type: "base64", media_type: p.image.mime, data: p.image.data } }));
const openaiContent = (ps) => (ps.length === 1 && ps[0].text != null ? ps[0].text : ps.map((p) => (p.text != null ? { type: "text", text: p.text } : { type: "image_url", image_url: { url: `data:${p.image.mime};base64,${p.image.data}` } })));
const geminiContent = (ps) => ps.map((p) => (p.text != null ? { text: p.text } : { inline_data: { mime_type: p.image.mime, data: p.image.data } }));

/**
 * streamFull({ system, messages, maxTokens, purpose, task, userId, fast, web, reasoningEffort, onDelta, signal })
 * → { text, sources, streamed }. onDelta(textPiece) is called as the answer arrives.
 */
export async function streamFull(opts) {
  const live = beginLive({ userId: opts?.userId, task: ledgerTask(opts?.purpose || "chat", opts?.task) });
  try { return await streamFullInner(opts); } finally { live.end(); }
}
async function streamFullInner(opts) {
  const { system: sys0 = "", messages = [], maxTokens = 2500, purpose = "chat", task = "", userId, fast = false, smart = false, web = false, reasoningEffort = "", onDelta = () => {}, signal, onState = () => {} } = opts;
  const notify = (phase) => { try { onState(phase); } catch { /* state hints must never break a stream */ } };
  const provider = config.ai.provider;
  const images = messages.some((m) => !textOnly(m));
  // Not streamable here: hand over to the ordinary call and deliver the answer in one piece.
  if (web || (purpose === "research" && researchRouted()) || !STREAMABLE.has(provider) || (images && !["anthropic", "openai", "meta", "gemini", "google", "byteplus", "alibaba"].includes(provider))) {
    notify("connecting"); notify("thinking");
    const r = await completeFull({ _noLive: true, system: sys0, messages, maxTokens, purpose, task, userId, fast, smart, web, reasoningEffort, maxSources: 6, signal });
    notify("generating"); onDelta(r.text); notify("validating"); notify("completed");
    return { text: r.text, sources: r.sources || [], streamed: false };
  }
  if (!aiEnabled()) { notify("failed"); throw new AiError("The AI engine is not configured."); }
  if (overBudget()) { notify("failed"); throw new AiError("This month's AI budget has been used up."); }
  if (aiPaused()) { notify("failed"); throw new AiError(aiPaused()); }
  let system = sys0;
  try { system += characterNote(purpose); } catch { /* answer as usual */ }
  const ledger = ledgerTask(purpose, task);
  const msgs = messages.map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", parts: parts(m) }));
  const contextChars = String(system || "").length + msgs.reduce((n, m) => n + m.parts.reduce((k, p) => k + (p.text != null ? String(p.text).length : 4000), 0), 0);
  const route = routeModel({ purpose, fast, smart, web, images, contextChars, mainModel: config.ai.model, fastModel: config.ai.fastModel, solveModel: config.ai.solveModel, unavailable: (m) => aiBreaker.state(`${provider}:${m}`).open });
  const model = route.model, breakerKey = `${provider}:${model}`;
  if (!aiBreaker.allow(breakerKey)) {
    notify("connecting");
    const r = await completeFull({ _noLive: true, system: sys0, messages, maxTokens, purpose, task, userId, fast, smart, web, reasoningEffort, maxSources: 6, signal });
    notify("generating"); onDelta(r.text); notify("validating"); notify("completed");
    return { text: r.text, sources: r.sources || [], streamed: false };
  }
  const walletHoldId = reserveUsage(userId, { model, provider, system, messages: msgs, maxTokens, web: false, reasoningEffort: reasoningEffort || config.ai.reasoningEffort || "low" });
  let text = "", input = 0, cachedInput = 0, output = 0, said = false, cut = false;
  const t0 = performance.now(); let firstAt = 0;
  const emit = (t) => { if (!t) return; if (!said) notify("generating"); if (!firstAt) firstAt = performance.now() - t0; text += t; said = true; onDelta(t); };
  const go = async (url, body, headers) => {
    for (let attempt = 0; ; attempt++) {
      if (signal?.aborted) throw Object.assign(new AiError("Stopped."), { status: 499, cancelled: true, retryable: false });
      const timeout = AbortSignal.timeout(config.ai.timeoutMs);
      const sig = signal ? AbortSignal.any([signal, timeout]) : timeout;
      let res;
      try { res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", accept: "text/event-stream", ...headers }, body: JSON.stringify(body), signal: sig }); }
      catch (e) {
        if (signal?.aborted) throw Object.assign(new AiError("Stopped."), { status: 499, cancelled: true, retryable: false });
        if (attempt < 2 && isRetryableError(e)) { await new Promise((r) => setTimeout(r, retryDelayMs({ attempt, pauseMs: config.ai.retryPauseMs }))); continue; }
        throw e;
      }
      if (!res.ok || !res.body) {
        const t = await res.text().catch(() => "");
        if (res.ok) throw new AiError(`${provider} returned an empty stream [model ${model}]`);
        if (attempt < 2 && isRetryableStatus(res.status) && !signal?.aborted) {
          await new Promise((r) => setTimeout(r, retryDelayMs({ attempt, retryAfterSec: Number(res.headers.get("retry-after")) || null, pauseMs: config.ai.retryPauseMs })));
          continue;
        }
        const err = new AiError(`${provider} API error ${res.status}: ${t.replace(/\s+/g, " ").slice(0, 200)} [model ${model}] (stream)`);
        err.status = res.status; err.retryable = isRetryableStatus(res.status); throw err;
      }
      return res;
    }
  };
  notify("connecting"); notify("thinking");
  try {
    if (provider === "anthropic" || provider === "morph") {
      const res = await go(`${config.ai.baseUrl || (provider === "morph" ? "https://api.morphllm.com" : "https://api.anthropic.com")}/v1/messages`,
        { model, max_tokens: maxTokens, system, stream: true, messages: msgs.map((m) => ({ role: m.role, content: anthropicContent(m.parts) })) },
        { "x-api-key": config.ai.apiKey, "anthropic-version": "2023-06-01" });
      await readSse(res, (j) => {
        if (j.type === "message_start") input = j.message?.usage?.input_tokens || 0;
        else if (j.type === "content_block_delta" && j.delta?.type === "text_delta") emit(j.delta.text);
        else if (j.type === "message_delta") { output = j.usage?.output_tokens || output; if (j.delta?.stop_reason === "max_tokens") cut = true; }
        else if (j.type === "error") throw new AiError(`${provider} API error: ${j.error?.message || "stream failed"}`);
      });
    } else if (provider === "gemini" || provider === "google") {
      const res = await go(`${config.ai.baseUrl || "https://generativelanguage.googleapis.com"}/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
        { systemInstruction: { parts: [{ text: system }] }, contents: msgs.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: geminiContent(m.parts) })),
          generationConfig: { maxOutputTokens: Math.min(65536, maxTokens * 4 + 2048), ...(config.ai.thinkingBudget != null ? { thinkingConfig: { thinkingBudget: config.ai.thinkingBudget } } : {}) } },
        { "x-goog-api-key": config.ai.apiKey });
      await readSse(res, (j) => {
        const c = j.candidates?.[0];
        for (const p of c?.content?.parts || []) if (!p.thought && p.text) emit(p.text);
        if (j.usageMetadata) { input = j.usageMetadata.promptTokenCount || input; output = (j.usageMetadata.candidatesTokenCount || 0) + (j.usageMetadata.thoughtsTokenCount || 0); }
        if (c?.finishReason === "MAX_TOKENS") cut = true;
      });
    } else {
      // OpenAI chat completions and everything that speaks it (GitHub Models, OpenRouter-style proxies, Meta, BytePlus).
      const url = provider === "github" ? `${config.ai.baseUrl || "https://models.github.ai/inference"}/chat/completions`
        : provider === "meta" ? `${config.ai.baseUrl || "https://api.meta.ai"}/v1/chat/completions`
        : provider === "byteplus" ? `${config.ai.baseUrl || "https://ark.ap-southeast.bytepluses.com/api/v3"}/chat/completions`
        : provider === "alibaba" ? `${config.ai.baseUrl || ALIBABA_URL}/chat/completions`
        : `${config.ai.baseUrl || "https://api.openai.com"}/v1/chat/completions`;
      const body = { model, stream: true, stream_options: { include_usage: true }, messages: [{ role: "system", content: system }, ...msgs.map((m) => ({ role: m.role, content: openaiContent(m.parts) }))] };
      if (provider === "meta") {
        const effort = reasoningEffort || config.ai.reasoningEffort || "low";
        Object.assign(body, { max_completion_tokens: Math.min(65536, maxTokens + ({ minimal: 1024, low: 4096, medium: 12000 }[effort] ?? 24000)), reasoning_effort: effort });
      } else if (provider === "alibaba") Object.assign(body, { max_tokens: maxTokens, ...qwenExtra(model) });
      else if (provider === "byteplus") Object.assign(body, { max_tokens: maxTokens, ...(config.ai.reasoningEffort ? {} : { thinking: { type: "disabled" } }) });
      else if (provider === "openai" && !config.ai.baseUrl) body.max_completion_tokens = maxTokens;
      else body.max_tokens = maxTokens;
      // OpenRouter: real token counts at the end of the stream, and brief thinking for everyday messages on models that
      // reason before answering (their thinking is billed as output).
      if (/openrouter\.ai/i.test(config.ai.baseUrl || "")) { body.usage = { include: true }; if (reasoningEffort === "minimal") body.reasoning = { effort: "low" }; }
      const headers = { authorization: `Bearer ${config.ai.apiKey}`, ...config.attribution(config.ai.baseUrl), ...(provider === "github" ? { accept: "text/event-stream", "x-github-api-version": "2022-11-28" } : {}) };
      let res;
      try { res = await go(url, body, headers); }
      catch (e) { // some servers refuse stream_options or reasoning_effort: one plain retry
        if (!/API error 400/.test(e.message)) throw e;
        delete body.stream_options; delete body.reasoning_effort; delete body.reasoning; delete body.enable_thinking; delete body.thinking_budget; res = await go(url, body, headers);
      }
      await readSse(res, (j) => {
        if (j.error) throw new AiError(`${provider} API error: ${j.error.message || "stream failed"}`);
        const ch = j.choices?.[0];
        if (ch?.delta?.content) emit(typeof ch.delta.content === "string" ? ch.delta.content : ch.delta.content.map((c) => c.text || "").join(""));
        if (ch?.finish_reason === "length") cut = true;
        if (j.usage) { input = j.usage.prompt_tokens || input; cachedInput = j.usage.prompt_tokens_details?.cached_tokens || cachedInput; output = j.usage.completion_tokens || output; }
      });
    }
    // Some proxies leave out usage on streams: estimate it (about 4 characters a token) so the ledger isn't blank.
    if (!input) input = Math.ceil((system.length + msgs.reduce((n, m) => n + m.parts.reduce((k, p) => k + (p.text?.length || 3000), 0), 0)) / 4);
    if (!output) output = Math.ceil(text.length / 4);
    if (!text.trim()) throw new AiError("The AI returned an empty answer.");
    aiBreaker.recordSuccess(breakerKey);
    logAiUsage({ userId, model, purpose: ledger, input, cachedInput, output, ok: true, walletHoldId, ms: performance.now() - t0, firstMs: firstAt ? Math.round(firstAt) : null });
    notify("validating"); notify("completed");
    return { text, sources: [], streamed: true, cut, firstMs: Math.round(firstAt), ms: Math.round(performance.now() - t0) };
  } catch (error) {
    const stopped = !!signal?.aborted && text.trim().length > 0; // v2.97 an answer stopped half way still used what was read and written
    if (stopped && !input) input = Math.ceil((system.length + msgs.reduce((n, m) => n + m.parts.reduce((k, p) => k + (p.text?.length || 3000), 0), 0)) / 4);
    logAiUsage({ userId, model, purpose: ledger, input, cachedInput, output: output || Math.ceil(text.length / 4), ok: false, partial: stopped, error: error.message, walletHoldId, ms: performance.now() - t0, firstMs: firstAt ? Math.round(firstAt) : null });
    if (signal?.aborted) { aiBreaker.recordSuccess(breakerKey); notify("failed"); throw Object.assign(new AiError("Stopped."), { status: 499, cancelled: true, retryable: false }); }
    // Nothing was shown yet: answer the ordinary way, in one piece (a proxy that won't stream, a network blip).
    if (!said && !/API error (401|402|403|404)\b/.test(error.message)) {
      if (isProviderOutage(error)) aiBreaker.recordFailure(breakerKey); else aiBreaker.recordSuccess(breakerKey);
      const r = await completeFull({ _noLive: true, system: sys0, messages, maxTokens, purpose, task, userId, fast, smart, reasoningEffort, fresh: true, signal });
      notify("generating"); onDelta(r.text); notify("validating"); notify("completed");
      return { text: r.text, sources: r.sources || [], streamed: false };
    }
    if (isProviderOutage(error)) aiBreaker.recordFailure(breakerKey); else aiBreaker.recordSuccess(breakerKey);
    notify("failed");
    const err = error instanceof AiError ? error : new AiError(error.name === "TimeoutError" ? "The AI service took too long to respond." : error.message);
    if (err.status == null) { const m = /API error (\d{3})\b/.exec(String(err.message || "")); if (m) err.status = Number(m[1]); }
    if (err.retryable == null) err.retryable = isRetryableError(err);
    throw err;
  }
}
