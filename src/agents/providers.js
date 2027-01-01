// v3.16 Provider adapter layer for the unified runtime. Wraps the existing provider-independent AI engine
// (src/engine/ai.js: routing, retries, circuit breaker, ledger, budgets) without adding providers or changing contracts.
import { config, aiEnabled } from "../config.js";
import { completeFull, completeJsonFull } from "../engine/ai.js";
import { streamFull } from "../engine/stream.js";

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
 * opts: { user, assertBudget?, coding?, fast?, signal?, purpose?, maxTokens? }
 * → { text(o), json(o), stream(o) } delegating to the existing engine.
 */
export function makeAiAdapter(opts = {}) {
  const { user, assertBudget = null, coding = false, fastPref = true, signal } = opts;
  const taskTag = (task) => (coding ? `coding-agent-${task || "work"}` : task || "work");
  return {
    async text(o = {}) {
      if (assertBudget) assertBudget();
      const r = await completeFull({
        purpose: opts.purpose || "chat", task: taskTag(o.task), userId: user?.id, maxTokens: o.maxTokens,
        model: coding && o.model ? o.model : (o.model || ""),
        fast: !coding && fastPref && o.fast !== false && !!config.ai.fastModel,
        system: o.system, messages: o.messages, reasoningEffort: o.reasoningEffort ?? (fastPref ? "minimal" : ""),
        signal: o.signal || signal,
      });
      return { text: String(r?.text || ""), sources: r?.sources || [] };
    },
    async json(o = {}) {
      if (assertBudget) assertBudget();
      const r = await completeJsonFull({
        purpose: opts.purpose || "chat", task: taskTag(o.task), userId: user?.id, maxTokens: o.maxTokens,
        fast: !coding && fastPref && o.fast !== false && !!config.ai.fastModel,
        system: o.system, messages: o.messages, reasoningEffort: o.reasoningEffort ?? (fastPref ? "minimal" : ""),
        timeoutMs: o.timeoutMs || (o.maxTokens > 4000 ? 150_000 : 60_000), signal: o.signal || signal,
      }, 1);
      return r?.data ?? {};
    },
    async stream(o = {}) {
      return streamFull({ ...o, purpose: opts.purpose || "chat", task: taskTag(o.task), userId: user?.id, signal: o.signal || signal });
    },
  };
}
