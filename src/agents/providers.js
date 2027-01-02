// v3.16 Provider adapter layer for the unified runtime. Wraps the existing provider-independent AI engine
// (src/engine/ai.js: routing, retries, circuit breaker, ledger, budgets) without adding providers or changing contracts.
import { config, aiEnabled } from "../config.js";
import { completeFull, completeJsonFull } from "../engine/ai.js";
import { streamFull } from "../engine/stream.js";
import { estimateTokens } from "./budget.js";

export const SUPPORTED_PROVIDERS = ["anthropic", "openai", "gemini", "meta", "byteplus", "alibaba", "morph"];

/** Safe, secret-free description of configured providers/models for the administration centre. */
export function describeProviders() {
  const ai = config.ai || {};
  const modelList = [...new Set([ai.model, ai.fastModel, ai.solveModel, ai.researchModel].filter(Boolean))];
  return {
    enabled: aiEnabled(),
    primary: ai.provider || "none",
    supported: SUPPORTED_PROVIDERS,
    models: modelList,
    assignments: { main: ai.model || "", fast: ai.fastModel || "", solve: ai.solveModel || "", research: ai.researchModel || "" },
    features: { webSearch: typeof ai.webSearch === "boolean" ? ai.webSearch : null, timeoutMs: ai.timeoutMs || null },
    hasKey: !!ai.apiKey,
  };
}

/**
 * Builds the common internal interface used by the agent runtime and orchestrator.
 * opts: { user, assertBudget?, budget?, coding?, fast?, signal?, purpose?, maxTokens? }
 * → { text(o), json(o), stream(o) } delegating to the existing engine. When a shared run budget is supplied,
 * each model call is checked against the remaining allowance before dispatch and recorded afterwards.
 */
/** Wraps any existing AI adapter so its model calls are checked against and recorded in a shared run budget. */
export function wrapAiWithBudget(ai, budget) {
  if (!ai || !budget) return ai;
  const estOf = (o) => ({ inputTokens: estimateTokens(`${o?.system || ""}\n${(o?.messages || []).map((m) => `${m?.role || ""}:${m?.content || ""}`).join("\n")}`), outputTokens: Math.min(2000, Math.max(0, Number(o?.maxTokens) || 1000)) });
  const settle = (est, r, started, o) => budget.record("model", {
    model: r?.model || o?.model || "", provider: config.ai.provider || "",
    inputTokens: r?.usage ? Number(r.usage.inputTokens) || 0 : est.inputTokens, outputTokens: r?.usage ? Number(r.usage.outputTokens) || 0 : estimateTokens(JSON.stringify(r?.text ?? r?.data ?? "")),
    cachedInputTokens: r?.usage ? Number(r.usage.cachedInputTokens) || 0 : 0, ms: Date.now() - started, cacheHit: !!r?.cacheHit, usageSource: r?.usage ? "provider-reported" : "estimated",
  });
  const wrap = (fn) => async (o = {}) => {
    const est = estOf(o); budget.assert("model", est); const started = Date.now();
    const r = await fn(o); settle(est, r, started, o); return r;
  };
  return {
    text: typeof ai.text === "function" ? wrap((o) => ai.text(o)) : undefined,
    json: typeof ai.json === "function" ? wrap((o) => ai.json(o)) : undefined,
    stream: typeof ai.stream === "function" ? (o) => ai.stream(o) : undefined,
  };
}

export function makeAiAdapter(opts = {}) {
  const { user, assertBudget = null, budget = null, coding = false, fastPref = true, signal } = opts;
  const taskTag = (task) => (coding ? `coding-agent-${task || "work"}` : task || "work");
  const preflight = (o) => {
    if (assertBudget) assertBudget();
    if (!budget) return null;
    const promptText = `${o.system || ""}\n${(o.messages || []).map((m) => `${m.role}:${m.content}`).join("\n")}`;
    const est = { inputTokens: estimateTokens(promptText), outputTokens: Math.max(0, Number(o.maxTokens) || 4000) };
    budget.assert("model", est);
    return est;
  };
  const settle = (model, est, r, started) => {
    if (!budget) return;
    const u = r?.usage;
    budget.record("model", {
      model: r?.model || model || "", provider: config.ai.provider || "",
      inputTokens: u ? Number(u.inputTokens) || 0 : est.inputTokens,
      outputTokens: u ? Number(u.outputTokens) || 0 : est.outputTokens,
      cachedInputTokens: u ? Number(u.cachedInputTokens) || 0 : 0,
      ms: Date.now() - started, cacheHit: !!r?.cacheHit,
      usageSource: u ? "provider-reported" : "estimated",
    });
  };
  return {
    async text(o = {}) {
      const est = preflight(o); const started = Date.now();
      const model = coding && o.model ? o.model : (o.model || "");
      const r = await completeFull({
        purpose: opts.purpose || "chat", task: taskTag(o.task), userId: user?.id, maxTokens: o.maxTokens,
        model,
        fast: !coding && fastPref && o.fast !== false && !!config.ai.fastModel,
        system: o.system, messages: o.messages, reasoningEffort: o.reasoningEffort ?? (fastPref ? "minimal" : ""),
        signal: o.signal || signal,
      });
      settle(model, est, r, started);
      return { text: String(r?.text || ""), sources: r?.sources || [], model: r?.model || model, usage: r?.usage || null, cacheHit: !!r?.cacheHit };
    },
    async json(o = {}) {
      const est = preflight(o); const started = Date.now();
      const r = await completeJsonFull({
        purpose: opts.purpose || "chat", task: taskTag(o.task), userId: user?.id, maxTokens: o.maxTokens,
        fast: !coding && fastPref && o.fast !== false && !!config.ai.fastModel,
        system: o.system, messages: o.messages, reasoningEffort: o.reasoningEffort ?? (fastPref ? "minimal" : ""),
        timeoutMs: o.timeoutMs || (o.maxTokens > 4000 ? 150_000 : 60_000), signal: o.signal || signal,
      }, 1);
      settle(o.model || "", est, r, started);
      return r?.data ?? {};
    },
    async stream(o = {}) {
      return streamFull({ ...o, purpose: opts.purpose || "chat", task: taskTag(o.task), userId: user?.id, signal: o.signal || signal });
    },
  };
}
