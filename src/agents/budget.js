// v3.16.1 Aggregate run budget shared across model calls, tools, discovery and child agents/workflow nodes.
// Tracks tokens, estimated cost (only with configured pricing; never invented), call counts and elapsed time,
// and refuses an operation before it would exceed a configured limit.
import { priceOf } from "../cost.js";

export class BudgetExceededError extends Error {
  constructor(reason) { super(`Run budget reached: ${reason}.`); this.name = "BudgetExceededError"; this.code = "budget"; this.reason = reason; this.budget = true; }
}

const NUM = (v, fallback = null) => (v == null || v === "" || !Number.isFinite(Number(v)) ? fallback : Number(v));

/** Approximate token count (deterministic, conservative for mixed scripts). */
export const estimateTokens = (text) => Math.ceil(String(text ?? "").length / 4);

export const DEFAULT_LIMITS = {
  maxInputTokens: 120000, maxOutputTokens: 16000, maxTotalTokens: 140000,
  maxModelCalls: 12, maxToolCalls: 20, maxDiscoveryCalls: 2, maxElapsedMs: 600000, maxCostUsd: null,
};

export function normalizeBudgetLimits(limits = {}) {
  const out = {};
  for (const k of Object.keys(DEFAULT_LIMITS)) out[k] = (k in limits && limits[k] === null) ? null : NUM(limits[k], DEFAULT_LIMITS[k]);
  return out;
}

/**
 * Creates a budget object. A child budget (parent passed) draws from the parent's remaining allowance: every
 * check and record is forwarded to the root owner, and one shared usage object is kept so a workflow and its
 * child agents can never exceed the overall limit.
 */
export function createBudget({ limits = {}, parent = null } = {}) {
  if (parent) {
    const childLimits = normalizeBudgetLimits({ ...parent.limits, ...Object.fromEntries(Object.entries(limits).filter(([, v]) => v != null)) });
    return {
      limits: childLimits, root: parent.root || parent, childOf: true,
      check(kind, est = {}) { return parent.check(kind, est); },
      assert(kind, est = {}) { return parent.assert(kind, est); },
      record(kind, fields = {}) { return parent.record(kind, fields); },
      stop(reason) { parent.stop?.(reason); },
      snapshot() { return parent.snapshot(); },
    };
  }
  const lim = normalizeBudgetLimits(limits);
  const usage = {
    inputTokens: 0, outputTokens: 0, cachedInputTokens: 0, totalTokens: 0, costUsd: 0, costAvailable: true, costUnavailableModels: [],
    modelCalls: 0, toolCalls: 0, discoveryCalls: 0, elapsedMs: 0, toolMs: 0, modelMs: 0,
    cacheHits: 0, cacheMisses: 0, providers: [], models: [], usageSource: "estimated",
  };
  let completionReason = "";
  const started = Date.now();

  const check = (kind, est = {}) => {
    const elapsed = Date.now() - started;
    if (completionReason) return { ok: false, reason: completionReason };
    if (lim.maxElapsedMs != null && elapsed >= lim.maxElapsedMs) return { ok: false, reason: "time limit" };
    if (kind === "model") {
      if (lim.maxModelCalls != null && usage.modelCalls + 1 > lim.maxModelCalls) return { ok: false, reason: "model-call limit" };
      const tin = Math.max(0, Number(est.inputTokens) || 0), tout = Math.max(0, Number(est.outputTokens) || 0);
      if (lim.maxInputTokens != null && usage.inputTokens + tin > lim.maxInputTokens) return { ok: false, reason: "input-token limit" };
      if (lim.maxOutputTokens != null && usage.outputTokens + tout > lim.maxOutputTokens) return { ok: false, reason: "output-token limit" };
      if (lim.maxTotalTokens != null && usage.totalTokens + tin + tout > lim.maxTotalTokens) return { ok: false, reason: "total-token limit" };
      if (lim.maxCostUsd != null && usage.costAvailable && est.costUsd != null && usage.costUsd + Number(est.costUsd) > lim.maxCostUsd) return { ok: false, reason: "cost limit" };
    } else if (kind === "tool") {
      if (lim.maxToolCalls != null && usage.toolCalls + 1 > lim.maxToolCalls) return { ok: false, reason: "tool-call limit" };
    } else if (kind === "discovery") {
      if (lim.maxDiscoveryCalls != null && usage.discoveryCalls + 1 > lim.maxDiscoveryCalls) return { ok: false, reason: "discovery limit" };
    }
    return { ok: true };
  };

  const stop = (reason) => { if (!completionReason) completionReason = String(reason || "stopped"); };

  const assert = (kind, est = {}) => {
    const c = check(kind, est);
    if (!c.ok) { stop(c.reason); throw new BudgetExceededError(c.reason); }
  };

  const record = (kind, fields = {}) => {
    if (kind === "model") {
      usage.modelCalls++;
      const tin = Math.max(0, Number(fields.inputTokens) || 0), tout = Math.max(0, Number(fields.outputTokens) || 0);
      usage.inputTokens += tin; usage.outputTokens += tout; usage.totalTokens += tin + tout;
      usage.cachedInputTokens += Math.max(0, Number(fields.cachedInputTokens) || 0);
      usage.modelMs += Math.max(0, Number(fields.ms) || 0);
      if (fields.model && !usage.models.includes(fields.model)) usage.models.push(fields.model);
      if (fields.provider && !usage.providers.includes(fields.provider)) usage.providers.push(fields.provider);
      if (fields.cacheHit) usage.cacheHits++; else usage.cacheMisses++;
      if (fields.usageSource) usage.usageSource = fields.usageSource;
      const model = fields.model || "";
      const price = fields.model ? priceOf(fields.model) : null;
      if (fields.costUsd != null && Number.isFinite(Number(fields.costUsd))) usage.costUsd += Number(fields.costUsd);
      else if (price) usage.costUsd += (tin * price[0] + tout * price[1]) / 1_000_000;
      else if (model) { usage.costAvailable = false; if (!usage.costUnavailableModels.includes(model)) usage.costUnavailableModels.push(model); }
    } else if (kind === "tool") {
      usage.toolCalls++;
      usage.toolMs += Math.max(0, Number(fields.ms) || 0);
    } else if (kind === "discovery") {
      usage.discoveryCalls++;
    } else if (kind === "cacheHit") usage.cacheHits++;
    else if (kind === "cacheMiss") usage.cacheMisses++;
    usage.elapsedMs = Date.now() - started;
    // enforce configured limits after recording too, so the run stops before the next operation
    if (!completionReason) {
      if (lim.maxTotalTokens != null && usage.totalTokens > lim.maxTotalTokens) completionReason = "total-token limit";
      else if (lim.maxInputTokens != null && usage.inputTokens > lim.maxInputTokens) completionReason = "input-token limit";
      else if (lim.maxOutputTokens != null && usage.outputTokens > lim.maxOutputTokens) completionReason = "output-token limit";
      else if (lim.maxModelCalls != null && usage.modelCalls > lim.maxModelCalls) completionReason = "model-call limit";
      else if (lim.maxToolCalls != null && usage.toolCalls > lim.maxToolCalls) completionReason = "tool-call limit";
      else if (lim.maxCostUsd != null && usage.costAvailable && usage.costUsd > lim.maxCostUsd) completionReason = "cost limit";
      else if (lim.maxElapsedMs != null && usage.elapsedMs > lim.maxElapsedMs) completionReason = "time limit";
    }
    return snapshot();
  };

  const snapshot = () => ({
    limits: { ...lim },
    usage: { ...usage, elapsedMs: Date.now() - started, costUsd: usage.costAvailable ? Math.round(usage.costUsd * 1e8) / 1e8 : null, costAvailable: usage.costAvailable, costUnavailableModels: [...usage.costUnavailableModels], models: [...usage.models], providers: [...usage.providers] },
    remaining: {
      inputTokens: lim.maxInputTokens == null ? null : Math.max(0, lim.maxInputTokens - usage.inputTokens),
      outputTokens: lim.maxOutputTokens == null ? null : Math.max(0, lim.maxOutputTokens - usage.outputTokens),
      totalTokens: lim.maxTotalTokens == null ? null : Math.max(0, lim.maxTotalTokens - usage.totalTokens),
      modelCalls: lim.maxModelCalls == null ? null : Math.max(0, lim.maxModelCalls - usage.modelCalls),
      toolCalls: lim.maxToolCalls == null ? null : Math.max(0, lim.maxToolCalls - usage.toolCalls),
      elapsedMs: lim.maxElapsedMs == null ? null : Math.max(0, lim.maxElapsedMs - (Date.now() - started)),
      costUsd: lim.maxCostUsd == null || !usage.costAvailable ? null : Math.max(0, lim.maxCostUsd - usage.costUsd),
    },
    completionReason: completionReason || (lim.maxElapsedMs != null && Date.now() - started >= lim.maxElapsedMs ? "time limit" : ""),
  });

  return { limits: lim, root: null, childOf: false, check, assert, record, stop, snapshot, get usage() { return snapshot().usage; } };
}
