import { ownImageSettings } from "./ownImage.js";
import { config } from "./config.js";
import { db } from "./db.js";
import { cacheSettings, cacheStats, savingsSettings } from "./aiCache.js";
import { getAiBudget, getAiGroundingRate, getSetting, getUsdNgn, liveUsdNgn, putSetting, usdNgnAuto } from "./settings.js";

/*
 * What the AI engine is costing. Every call is already logged with its token counts (ai_usage); this turns the
 * counts into an estimate in US dollars and enforces the optional spending cap an administrator can set.
 *
 * Prices are US dollars per million tokens [input, output], from the providers' public price lists (Gemini and Meta:
 * checked November 2026). Meta's cached input and web search grounding are metered separately. Tax is estimated from
 * the latest confirmed provider receipt when it includes both subtotal and tax. These remain estimates: the provider's
 * own billing page is the bill.
 */
// v2.18 an administrator can set the price of a model that is not on the list (e.g. one reached through OpenRouter for research).
const CUSTOM_PRICES = new Map();
export function setCustomPrice(model, inputUsd, outputUsd) {
  const name = String(model || "").toLowerCase().trim(); if (!name) return;
  if (Number.isFinite(inputUsd) && Number.isFinite(outputUsd) && (inputUsd > 0 || outputUsd > 0)) CUSTOM_PRICES.set(name, [inputUsd, outputUsd]); else CUSTOM_PRICES.delete(name);
}
const PRICES = {
  "gemini-3.1-flash-lite": [0.25, 1.5],
  "gemini-3.5-flash-lite": [0.3, 2.5],
  "gemini-3-flash-preview": [0.5, 3],
  "gemini-3.6-flash": [0.75, 3.75],
  "gemini-3.7-flash": [0.75, 3.75],
  "gemini-3.8-flash": [0.75, 3.75],
  "gemini-3.5-flash": [1.5, 9],
  "gemini-3.1-pro-preview": [2, 12],
  // Meta Model API: Standard tier, and the Contributor tier (cheaper; Meta may train on what is sent).
  "muse-spark-1.3": [1.25, 4.25],
  "muse-spark-1.2": [1.25, 4.25],
  "muse-spark-1.1": [1.25, 4.25],
  "muse-spark-1.3-contributor": [0.1, 0.2],
  "muse-spark-1.2-contributor": [0.1, 0.2],
  // Muse Image has a flat price per successful output image; its prompt and output are not token-billed here.
  "muse-image-1.0": [0, 0],
  // v2.74 Alibaba Cloud Model Studio, international (Singapore) list prices for the lowest input tier. Check the
  // console for your region and tier, and set AI_PRICE_INPUT / AI_PRICE_OUTPUT if they differ.
  "qwen-max": [1.6, 6.4],
  "qwen3-max": [1.2, 6],
  "qwen-plus": [0.4, 1.2],
  "qwen-flash": [0.05, 0.4],
  "qwen-turbo": [0.05, 0.2],
  "qwen3-235b-a22b-instruct-2507": [0.7, 2.8],
  // Through OpenRouter (its own price, checked October 2026).
  "qwen3.8-flash": [0.15, 0.47],
  "nemotron-3.5-super-vl": [0.1, 0.4],
  "nemotron-3-super-120b-a12b": [0.08, 0.45],
};
const CACHED_INPUT_PRICES = {
  "muse-spark-1.3": 0.15,
  "muse-spark-1.2": 0.15,
  "muse-spark-1.1": 0.15,
  "muse-spark-1.3-contributor": 0.002,
  "muse-spark-1.2-contributor": 0.002,
};
const modelKey = (model) => String(model || "").toLowerCase().split("/").pop().split(":")[0];

export function priceOf(model) {
  const i = Number(process.env.AI_PRICE_INPUT);
  const o = Number(process.env.AI_PRICE_OUTPUT);
  if (Number.isFinite(i) && Number.isFinite(o) && (i > 0 || o > 0)) return [i, o];
  // A proxy name such as OpenRouter's "meta/muse-spark-1.3-contributor" (or "...:free") is the same model.
  const name = String(model || "").toLowerCase();
  if (name.endsWith(":free")) return [0, 0];
  if (CUSTOM_PRICES.has(name)) return CUSTOM_PRICES.get(name);
  // NVIDIA's own API (build.nvidia.com) is free; the same model through OpenRouter is not.
  if (/(^|\.)api\.nvidia\.com/.test(config.ai.baseUrl.replace(/^https?:\/\//, ""))) return [0, 0];
  return PRICES[name] || PRICES[name.split("/").pop().split(":")[0]] || null;
}

/** Cached input tokens use the provider's discounted cached-input rate where one is published. */
export function cachedInputPriceOf(model) {
  const name = String(model || "").toLowerCase();
  // A free OpenRouter route and NVIDIA's own free API must stay free even when the model name
  // happens to match one of Meta's cached-input price entries.
  if (name.endsWith(":free") || /(^|\.)api\.nvidia\.com/.test(config.ai.baseUrl.replace(/^https?:\/\//, ""))) return 0;
  const i = Number(process.env.AI_PRICE_INPUT), o = Number(process.env.AI_PRICE_OUTPUT);
  if (Number.isFinite(i) && Number.isFinite(o) && (i > 0 || o > 0)) return i;
  return CACHED_INPUT_PRICES[modelKey(model)] ?? priceOf(model)?.[0] ?? null;
}

/** Latest confirmed receipt with a usable subtotal and tax amount. */
const taxReceipt = () => paidInfo().payments.find((p) => Number(p.subtotalNgn) > 0 && p.taxNgn != null) || null;
export const hasEstimatedTaxRate = () => !!taxReceipt();
/** Estimated tax rate based on the latest confirmed receipt. */
export function estimatedTaxRate() {
  const receipt = taxReceipt();
  if (!receipt) return 0;
  const stored = receipt.taxRate;
  const rate = stored != null && Number.isFinite(Number(stored)) && Number(stored) >= 0
    ? Number(stored)
    : Number(receipt.taxNgn) / Number(receipt.subtotalNgn);
  return Number.isFinite(rate) && rate >= 0 && rate <= 0.5 ? rate : 0;
}

/** Model-token charge, applying cached-input pricing where the provider reports cached tokens. */
function tokenCost({ model, input = 0, cachedInput = 0, output = 0 }) {
  const p = priceOf(model) || priceOf(config.ai.model);
  if (!p) return { usd: 0, priced: !(Number(input) + Number(output) > 0) };
  const totalInput = Math.max(0, Number(input) || 0);
  const cached = Math.min(totalInput, Math.max(0, Number(cachedInput) || 0));
  const cachedRate = cachedInputPriceOf(model) ?? cachedInputPriceOf(config.ai.model) ?? p[0];
  const usd = ((totalInput - cached) * p[0] + cached * cachedRate + Math.max(0, Number(output) || 0) * p[1]) / 1e6;
  return { usd, priced: true };
}

function usageCost(row) {
  // v2.88.1 a call logged with its cost keeps that cost whatever the provider, model or price is now.
  if (row.frozen) {
    const tokenUsd = Number(row.fToken) || 0, groundingUsd = Number(row.fGround) || 0, imageUsd = Number(row.fImage) || 0;
    const imageCount = Math.max(0, Number(row.imageCount ?? row.image_count) || 0);
    const searchRequests = Math.max(0, Number(row.searchRequests ?? row.search_requests) || 0);
    return { tokenUsd, groundingUsd, imageUsd, imageCount, usd: tokenUsd + groundingUsd + imageUsd, searchRequests, priced: true };
  }
  const token = tokenCost(row);
  const searchRequests = Math.max(0, Number(row.searchRequests ?? row.search_requests) || 0);
  const imageCount = Math.max(0, Number(row.imageCount ?? row.image_count) || 0);
  const groundingUsd = searchRequests * getAiGroundingRate() / 1000;
  // v2.68 a picture from the own image server costs the GPU rent: the administrator's estimate per picture (0 = free).
  const own = String(row.model || "").startsWith("own:");
  const imageUsd = imageCount * (own ? ownImageSettings().usd : 0.01);
  return { tokenUsd: token.usd, groundingUsd, imageUsd, imageCount, usd: token.usd + groundingUsd + imageUsd, searchRequests, priced: own || token.priced };
}

/** SQL pieces that carry the frozen cost through a GROUP BY (rows with and without one are kept in separate groups). */
export const FROZEN_SELECT = "(cost_token_usd IS NOT NULL) AS frozen, COALESCE(SUM(cost_token_usd),0) AS fToken, COALESCE(SUM(cost_ground_usd),0) AS fGround, COALESCE(SUM(cost_image_usd),0) AS fImage";
export const FROZEN_GROUP = "(cost_token_usd IS NOT NULL)";
/** The same, for one row on its own. */
export const FROZEN_ROW = "(cost_token_usd IS NOT NULL) AS frozen, cost_token_usd AS fToken, cost_ground_usd AS fGround, cost_image_usd AS fImage";
/** What to store with a call when it is logged, or nulls when the model has no known price (it is then priced later, as before). */
export function costToFreeze(row) {
  try {
    const c = usageCost({ model: row.model, input: row.input, cachedInput: row.cachedInput, output: row.output, searchRequests: row.searchRequests, imageCount: row.imageCount });
    if (!c.priced) return [null, null, null];
    const r = (n) => Math.round(n * 1e8) / 1e8;
    return [r(c.tokenUsd), r(c.groundingUsd), r(c.imageUsd)];
  } catch { return [null, null, null]; }
}

// Organization Simrah credits use a retail rate of three times estimated provider spend. The difference covers
// Paystack fees, currency movement and operating costs; cached answers and prebuilt lessons are still free.
export const USAGE_CREDIT_MULTIPLIER = 3;
/** v2.97 what one call cost in naira, with tax (null when the model has no known price). AI passes work from this. */
export function usageCostNgn(row) { const c = usageCost(row); return c.priced ? c.usd * getUsdNgn() * (1 + estimatedTaxRate()) : null; }
export const audioCostNgn = (minutes) => Math.max(0, Number(minutes) || 0) * 0.006 * getUsdNgn() * (1 + estimatedTaxRate());
export function usageCreditKobo(row) {
  const c = usageCost(row);
  if (!c.priced) return null;
  const ngn = c.usd * getUsdNgn() * (1 + estimatedTaxRate()) * USAGE_CREDIT_MULTIPLIER;
  return ngn > 0 ? Math.max(1, Math.ceil(ngn * 100)) : 0;
}
export function audioUsageCreditKobo(minutes) {
  const usd = Math.max(0, Number(minutes) || 0) * 0.006;
  return usd > 0 ? Math.max(1, Math.ceil(usd * getUsdNgn() * (1 + estimatedTaxRate()) * USAGE_CREDIT_MULTIPLIER * 100)) : 0;
}
/** Reserve the maximum likely charge for an uncached model call, then release the unused part when it finishes. */
export function estimateUsageHoldKobo({ model, provider = config.ai.provider, system = "", messages = [], maxTokens = 4000, web = false, reasoningEffort = config.ai.reasoningEffort || "low" }) {
  const prices = priceOf(model);
  if (!prices) return null;
  let input = Math.ceil(String(system || "").length / 3);
  for (const m of messages) for (const part of (m.parts || [{ text: m.content || "" }])) {
    if (part.text != null) input += Math.ceil(String(part.text).length / 3);
    else if (part.image) input += Math.max(4_000, Math.ceil(String(part.image.data || "").length / 16));
    else if (part.pdf) input += Math.ceil(String(part.pdf.data || "").length / 4);
    else if (part.audio) input += Math.max(10_000, Math.ceil(String(part.audio.data || "").length / 4));
  }
  // Leave room for provider-side reasoning and Gemini's larger request budget.
  const output = provider === "meta" ? Number(maxTokens) + ({ minimal: 1024, low: 4096, medium: 12000 }[reasoningEffort] || 24000)
    : provider === "gemini" ? Number(maxTokens) * 4 + 2048 : Number(maxTokens);
  const searches = web ? 3 : 0;
  const c = usageCost({ model, input, output, searchRequests: searches });
  if (!c.priced) return null;
  return Math.max(1, Math.ceil(c.usd * getUsdNgn() * (1 + estimatedTaxRate()) * USAGE_CREDIT_MULTIPLIER * 100));
}

/* ---------- AI cost period: only an administrator's payment confirmation resets it ----------
 * The usage rows stay in ai_usage forever unless an administrator explicitly removes another provider's history.
 * The unpaid total and cap run from the last "I've paid" timestamp. On upgrade, recover older unpaid usage from the
 * first retained call; persist that starting point so an empty/new database also has a stable period. */
const paidInfo = () => { const x = getSetting("aiPaid", null); return x && typeof x === "object" ? { at: x.at || null, payments: Array.isArray(x.payments) ? x.payments : [] } : { at: null, payments: [] }; };
export const paidSince = () => paidInfo().at;
const periodStart = () => {
  const paid = paidSince();
  if (paid) return paid;
  const saved = getSetting("aiCostTrackingStart", "");
  if (typeof saved === "string" && saved) return saved;
  const firstUse = db.get("SELECT MIN(created_at) AS at FROM ai_usage")?.at || new Date().toISOString();
  putSetting("aiCostTrackingStart", firstUse);
  return firstUse;
};
/** Records a provider payment and its receipt metadata, then starts a new unpaid-cost period. */
export function markPaid({ by = null, note = "", amountNgn = null, provider = "", invoiceDate = "", reference = "", subtotalNgn = null, taxNgn = null } = {}) {
  const s = spend();
  const info = paidInfo();
  const paidNgn = Number(amountNgn) > 0 ? Math.round(Number(amountNgn) * 100) / 100 : null;
  const subtotal = subtotalNgn != null && Number.isFinite(Number(subtotalNgn)) ? Math.round(Number(subtotalNgn) * 100) / 100 : null;
  const tax = taxNgn != null && Number.isFinite(Number(taxNgn)) ? Math.round(Number(taxNgn) * 100) / 100 : null;
  const taxRate = subtotal > 0 && tax != null ? tax / subtotal : null;
  const estimateTaxRate = taxRate ?? s.taxRate;
  const estimateTaxRateKnown = taxRate != null || s.taxRateKnown;
  const estimatedTaxNgn = Math.round(s.preTaxNgn * estimateTaxRate * 100) / 100;
  const estimateNgn = Math.round((s.preTaxNgn + estimatedTaxNgn) * 100) / 100;
  const pay = { at: new Date().toISOString(), from: periodStart(), ngn: estimateNgn, usd: Math.round(s.usd * 10000) / 10000, calls: s.calls,
    tokenUsd: Math.round(s.tokenUsd * 10000) / 10000, groundingUsd: Math.round(s.groundingUsd * 10000) / 10000,
    imageUsd: Math.round(s.imageUsd * 10000) / 10000, imageCount: s.imageCount,
    groundingNgn: Math.round(s.groundingNgn * 100) / 100, searchRequests: s.searchRequests, cachedInputTokens: s.cachedInput,
    estimatedTaxNgn, estimatedTaxRate: estimateTaxRate, estimatedTaxRateKnown: estimateTaxRateKnown,
    paidNgn, varianceNgn: paidNgn == null ? null : Math.round((paidNgn - estimateNgn) * 100) / 100,
    provider: String(provider || "").slice(0, 60), invoiceDate: String(invoiceDate || "").slice(0, 10), reference: String(reference || "").slice(0, 100),
    subtotalNgn: subtotal, taxNgn: tax, taxRate, note: String(note || "").slice(0, 200), by, before: info.at };
  putSetting("aiPaid", { at: pay.at, payments: [pay, ...info.payments].slice(0, 60) });
  resetBudgetCache();
  return pay;
}
/** Takes back the last "I've paid" (a tap by mistake): the count goes back to where it was. */
export function undoPaid() {
  const info = paidInfo();
  const [last, ...rest] = info.payments;
  if (!last) return null;
  putSetting("aiPaid", { at: last.before || null, payments: rest });
  resetBudgetCache();
  return last;
}
export const payments = () => paidInfo().payments;
export const monthKey = (at = new Date()) => at.toISOString().slice(0, 7);

/** Token, cached-input, Meta search-grounding and estimated tax costs since `since`. */
export function spend(since = periodStart()) {
  const rows = db.all(`SELECT model, purpose, COUNT(*) AS calls, COALESCE(SUM(input_tokens),0) AS input, COALESCE(SUM(cached_input_tokens),0) AS cachedInput, COALESCE(SUM(output_tokens),0) AS output, COALESCE(SUM(search_requests),0) AS searchRequests, COALESCE(SUM(image_count),0) AS imageCount, ${FROZEN_SELECT} FROM ai_usage WHERE created_at>=? AND settled=0 GROUP BY model, purpose, ${FROZEN_GROUP}`, since);
  const out = { usd: 0, tokenUsd: 0, groundingUsd: 0, groundingNgn: 0, preTaxNgn: 0, taxNgn: 0, taxRate: 0, taxRateKnown: false,
    input: 0, cachedInput: 0, output: 0, searchRequests: 0, imageCount: 0, imageUsd: 0, calls: 0, priced: true, byPurpose: {} };
  for (const r of rows) {
    const c = usageCost(r);
    if (!c.priced) out.priced = false;
    out.tokenUsd += c.tokenUsd;
    out.groundingUsd += c.groundingUsd;
    out.usd += c.usd;
    out.input += r.input;
    out.cachedInput += r.cachedInput;
    out.output += r.output;
    out.searchRequests += c.searchRequests;
    out.imageCount += c.imageCount;
    out.imageUsd += c.imageUsd;
    out.calls += r.calls;
    const b = (out.byPurpose[r.purpose] ??= { calls: 0, input: 0, cachedInput: 0, output: 0, searchRequests: 0, imageCount: 0, imageUsd: 0, tokenUsd: 0, groundingUsd: 0, usd: 0 });
    b.calls += r.calls; b.input += r.input; b.cachedInput += r.cachedInput; b.output += r.output; b.searchRequests += c.searchRequests;
    b.imageCount += c.imageCount; b.imageUsd += c.imageUsd; b.tokenUsd += c.tokenUsd; b.groundingUsd += c.groundingUsd; b.usd += c.usd;
  }
  // Priced in dollars (that is how providers quote), shown and capped in naira.
  out.rate = getUsdNgn();
  out.groundingRateUsdPer1000 = getAiGroundingRate();
  // v1.30: whether the rate follows the market by itself, and when it was last fetched.
  out.rateAuto = usdNgnAuto();
  out.rateAt = out.rateAuto ? liveUsdNgn()?.at || null : null;
  out.taxRate = estimatedTaxRate();
  out.taxRateKnown = hasEstimatedTaxRate();
  out.tokenNgn = out.tokenUsd * out.rate;
  out.groundingNgn = out.groundingUsd * out.rate;
  out.imageNgn = out.imageUsd * out.rate;
  out.preTaxNgn = out.usd * out.rate;
  out.taxNgn = out.preTaxNgn * out.taxRate;
  out.ngn = out.preTaxNgn + out.taxNgn;
  for (const b of Object.values(out.byPurpose)) {
    b.tokenNgn = b.tokenUsd * out.rate; b.groundingNgn = b.groundingUsd * out.rate; b.imageNgn = b.imageUsd * out.rate;
    b.preTaxNgn = b.usd * out.rate; b.taxNgn = b.preTaxNgn * out.taxRate; b.ngn = b.preTaxNgn + b.taxNgn;
  }
  return out;
}

let cached = { at: 0, over: false };
/** Has unpaid estimated spend reached the cap? (Checked at most every 30 seconds; no cap = never.) */
export function overBudget({ fresh = false } = {}) {
  const budget = getAiBudget();
  if (!budget) return false;
  if (!fresh && Date.now() - cached.at < 30_000) return cached.over;
  cached = { at: Date.now(), over: spend().ngn >= budget };
  return cached.over;
}
export const resetBudgetCache = () => { cached = { at: 0, over: false }; };

/** A cap is only meaningful when the model in use has a price. */
export const canCap = () => !!priceOf(config.ai.model);

export function budgetStatus() {
  const s = spend();
  const budget = getAiBudget();
  return { ...s, usd: Math.round(s.usd * 10000) / 10000, ngn: Math.round(s.ngn * 100) / 100, budget, over: !!budget && s.ngn >= budget, periodStart: periodStart(), model: config.ai.model || null, price: priceOf(config.ai.model),
    // Calls logged under a different provider than the one in use now (for example the free Gemini period).
    provider: config.ai.provider || null, other: config.ai.provider ? db.get("SELECT COUNT(*) AS n FROM ai_usage WHERE provider<>? AND settled=0", config.ai.provider).n : 0,
    paidAt: paidSince(), payments: payments().slice(0, 12), saved: savedByCache(),
    savings: { ...savingsSettings(), fastModel: config.ai.fastModel || null, mainModel: config.ai.model || null } }; // v1.45
}

/* ---------- v1.31 what each learner has cost ---------- */
const priced = (r) => usageCost(r);

/** What one AI call cost, in naira, estimated the same way as the spending lists (tokens, search, images, estimated tax). */
export function callCost(row) {
  const c = usageCost(row), pre = c.usd * getUsdNgn();
  return { usd: c.usd, ngn: pre * (1 + estimatedTaxRate()), priced: c.priced };
}
/** Estimated unpaid AI spend of every learner: Map of user id → { usd, ngn, calls, input, output }. */
export function spendByUser(since = periodStart()) {
  const rate = getUsdNgn();
  const taxRate = estimatedTaxRate();
  const out = new Map();
  for (const r of db.all(`SELECT user_id, model, COUNT(*) AS calls, COALESCE(SUM(input_tokens),0) AS input, COALESCE(SUM(cached_input_tokens),0) AS cachedInput, COALESCE(SUM(output_tokens),0) AS output, COALESCE(SUM(search_requests),0) AS searchRequests, COALESCE(SUM(image_count),0) AS imageCount, ${FROZEN_SELECT} FROM ai_usage WHERE created_at>=? AND settled=0 AND user_id IS NOT NULL GROUP BY user_id, model, ${FROZEN_GROUP}`, since)) {
    const c = priced(r);
    const x = out.get(r.user_id) || { usd: 0, tokenUsd: 0, groundingUsd: 0, imageUsd: 0, imageCount: 0, taxRate, taxRateKnown: hasEstimatedTaxRate(), taxNgn: 0, ngn: 0, calls: 0, input: 0, cachedInput: 0, output: 0, searchRequests: 0 };
    x.usd += c.usd; x.tokenUsd += c.tokenUsd; x.groundingUsd += c.groundingUsd; x.imageUsd += c.imageUsd; x.imageCount += c.imageCount; x.calls += r.calls;
    x.input += r.input; x.cachedInput += r.cachedInput; x.output += r.output; x.searchRequests += c.searchRequests;
    x.preTaxNgn = x.usd * rate; x.taxNgn = x.preTaxNgn * taxRate; x.ngn = x.preTaxNgn + x.taxNgn;
    out.set(r.user_id, x);
  }
  return out;
}

/** One learner's unpaid, 30-day and all-time cost, with grounding, cached tokens and estimated tax included. */
export function learnerSpend(userId) {
  const rate = getUsdNgn();
  const taxRate = estimatedTaxRate();
  const sum = (since, owedOnly = false) => {
    const t = { usd: 0, tokenUsd: 0, groundingUsd: 0, imageUsd: 0, imageCount: 0, calls: 0, input: 0, cachedInput: 0, output: 0, searchRequests: 0 };
    for (const r of db.all(`SELECT model, COUNT(*) AS calls, COALESCE(SUM(input_tokens),0) AS input, COALESCE(SUM(cached_input_tokens),0) AS cachedInput, COALESCE(SUM(output_tokens),0) AS output, COALESCE(SUM(search_requests),0) AS searchRequests, COALESCE(SUM(image_count),0) AS imageCount, ${FROZEN_SELECT} FROM ai_usage WHERE user_id=? AND created_at>=? ${owedOnly ? "AND settled=0" : ""} GROUP BY model, ${FROZEN_GROUP}`, userId, since)) {
      const c = priced(r);
      t.usd += c.usd; t.tokenUsd += c.tokenUsd; t.groundingUsd += c.groundingUsd; t.imageUsd += c.imageUsd; t.imageCount += c.imageCount; t.searchRequests += c.searchRequests;
      t.calls += r.calls; t.input += r.input; t.cachedInput += r.cachedInput; t.output += r.output;
    }
    const preTaxNgn = t.usd * rate, taxNgn = preTaxNgn * taxRate;
    return { ...t, preTaxNgn: Math.round(preTaxNgn * 100) / 100, taxNgn: Math.round(taxNgn * 100) / 100,
      ngn: Math.round((preTaxNgn + taxNgn) * 100) / 100, usd: Math.round(t.usd * 10000) / 10000,
      tokenUsd: Math.round(t.tokenUsd * 10000) / 10000, groundingUsd: Math.round(t.groundingUsd * 10000) / 10000,
      imageUsd: Math.round(t.imageUsd * 10000) / 10000, imageCount: t.imageCount, taxRate, taxRateKnown: hasEstimatedTaxRate() };
  };
  const byPurpose = {}, byModel = {};
  for (const r of db.all(`SELECT purpose, model, COUNT(*) AS calls, COALESCE(SUM(input_tokens),0) AS input, COALESCE(SUM(cached_input_tokens),0) AS cachedInput, COALESCE(SUM(output_tokens),0) AS output, COALESCE(SUM(search_requests),0) AS searchRequests, COALESCE(SUM(image_count),0) AS imageCount, ${FROZEN_SELECT} FROM ai_usage WHERE user_id=? AND created_at>=? AND settled=0 GROUP BY purpose, model, ${FROZEN_GROUP}`, userId, periodStart())) {
    const c = priced(r);
    const add = (b) => { b.calls += r.calls; b.input += r.input; b.cachedInput += r.cachedInput; b.output += r.output; b.searchRequests += c.searchRequests; b.imageCount += c.imageCount; b.imageUsd += c.imageUsd; b.tokenUsd += c.tokenUsd; b.groundingUsd += c.groundingUsd; b.usd += c.usd; };
    const b = (byPurpose[r.purpose] ??= { purpose: r.purpose, calls: 0, input: 0, cachedInput: 0, output: 0, searchRequests: 0, imageCount: 0, imageUsd: 0, tokenUsd: 0, groundingUsd: 0, usd: 0 });
    add(b);
    const m = (byModel[r.model] ??= { model: r.model, calls: 0, input: 0, cachedInput: 0, output: 0, searchRequests: 0, imageCount: 0, imageUsd: 0, tokenUsd: 0, groundingUsd: 0, usd: 0 });
    add(m);
  }
  const finishBucket = (b) => {
    const preTaxNgn = b.usd * rate, taxNgn = preTaxNgn * taxRate;
    return { ...b, preTaxNgn: Math.round(preTaxNgn * 100) / 100, taxNgn: Math.round(taxNgn * 100) / 100,
      ngn: Math.round((preTaxNgn + taxNgn) * 100) / 100, usd: Math.round(b.usd * 10000) / 10000,
      tokenUsd: Math.round(b.tokenUsd * 10000) / 10000, groundingUsd: Math.round(b.groundingUsd * 10000) / 10000, taxRate, taxRateKnown: hasEstimatedTaxRate() };
  };
  const unpaid = sum(periodStart(), true); // what is owed now; days30 and all below keep every call, whichever provider made it
  return {
    unpaid, month: unpaid, // `month` stays as an API alias for older clients; it is now the unpaid provider period.
    days30: sum(new Date(Date.now() - 30 * 86_400_000).toISOString()), all: sum("0000"),
    periodStart: periodStart(),
    byPurpose: Object.values(byPurpose).map(finishBucket).sort((a, b) => b.ngn - a.ngn || b.calls - a.calls),
    byModel: Object.values(byModel).map(finishBucket).sort((a, b) => b.ngn - a.ngn || b.calls - a.calls),
    rate, taxRate, taxRateKnown: hasEstimatedTaxRate(), groundingRateUsdPer1000: getAiGroundingRate(), priced: canCap(),
  };
}

/** v1.44 what the saved AI answers have saved since the last payment (or the 1st): calls not sent, and their price. */
export function savedByCache(since = periodStart()) {
  try {
    const st = cacheStats(since);
    const rate = getUsdNgn();
    const taxRate = estimatedTaxRate();
    let usd = 0, calls = 0, groundingRequests = 0;
    for (const r of st.hits) { const c = priced(r); usd += c.usd; groundingRequests += c.searchRequests; calls += r.calls; }
    const preTaxNgn = usd * rate, taxNgn = preTaxNgn * taxRate;
    return { ...cacheSettings(), answers: st.answers, bytes: st.bytes, calls, groundingRequests,
      usd: Math.round(usd * 10000) / 10000, taxNgn: Math.round(taxNgn * 100) / 100,
      ngn: Math.round((preTaxNgn + taxNgn) * 100) / 100, top: st.top };
  } catch { return null; }
}

/* ---------- v1.47 what one use of each allowance really costs (for the plans' profit check) ----------
 * From the last 60 days of AI calls when there are enough of them (at least 10 of a kind); otherwise an estimate for
 * Meta Muse Spark Contributor. In Naira. A course is about ten lessons; a web search adds the provider's search fee
 * ($2.50 per thousand on Meta) to the call. */
export const UNIT_DEFAULTS = { courses: 40, solves: 4, assistant: 0.5, past: 4.5, deen: 0.8, note: 0.15, web: 5, identify: 1.5, translate: 0.4, aiGame: 0.25 };
export function unitCosts() {
  const since = new Date(Date.now() - 60 * 86400000).toISOString();
  let byPurpose = {};
  try { byPurpose = spend(since).byPurpose; } catch { /* no usage table yet */ }
  const per = (purposes, min = 10) => {
    let calls = 0, ngn = 0;
    for (const p of purposes) { const b = byPurpose[p]; if (b) { calls += b.calls; ngn += b.ngn; } }
    return calls >= min ? ngn / calls : null;
  };
  const QUESTION = ["assistant", "tutor", "explain", "teachback", "helper", "notes", "law", "future", "viva", "mistake", "general", "module-ask", "language", "encyclopedia-explain"];
  const measured = {
    courses: per(["topic", "topic-deep"]) != null ? per(["topic", "topic-deep"]) * 10 : null,
    solves: per(["solve", "solve-followup"]),
    assistant: per(QUESTION),
    past: per(["past-paper"], 3),
    deen: per(["deen"]),
    note: per(["hadith"]),
    identify: per(["identify"], 5),
    translate: per(["translate", "translate-photo"], 5), // v1.61 // v1.60 one photo; the species facts are shared and mostly free
    aiGame: per(["games-ai"], 5), // v1.62 one short turn in Twenty Questions or Explain It
    // `spend(since).byPurpose` already includes each logged Meta search-grounding query and estimated tax.
    web: per(["past-web", "uni-courses"], 3),
  };
  const out = {};
  for (const [k, v] of Object.entries(UNIT_DEFAULTS)) out[k] = { ngn: measured[k] != null ? Math.round(measured[k] * 100) / 100 : v, measured: measured[k] != null };
  return out;
}
