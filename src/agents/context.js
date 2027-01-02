// v3.16.1 Deterministic context assembly and budgeting. Every context source is recorded with an approximate
// token count, priority, truncation/compression status and reason. Current request, security rules, exact code,
// tool arguments, citations and critical errors are preserved; lower-priority history is compressed/omitted first.
// Compressible sources use deterministic extractive summarising only (no extra AI calls).
import { estimateTokens } from "./budget.js";

export const PRIORITY = {
  security: 100, currentRequest: 100, exactCode: 95, toolArgs: 95, criticalError: 95,
  agentInstructions: 95, toolSchemas: 90, citations: 85, recentTurns: 80,
  projectInstructions: 70, projectBrief: 60, library: 50, research: 50, history: 40, other: 30,
};

/** Deterministic extractive summary: keeps headings, first/last lines and bounded excerpts. */
export function extractiveSummary(text, maxChars) {
  const s = String(text ?? "");
  if (s.length <= maxChars) return s;
  if (maxChars <= 40) return s.slice(0, maxChars);
  const lines = s.split(/\r?\n/);
  const keep = [];
  let used = 0;
  const budgetHead = Math.floor(maxChars * 0.6), budgetTail = maxChars - budgetHead - 24;
  for (const line of lines) {
    const t = line.trim();
    if (!t) continue;
    const important = /^#{1,6}\s|^(?:[-*]|\d+\.)\s|^```|^\s*(?:export |import |function |class |def |const |let |var |SELECT|CREATE)\b/.test(line);
    if (!important && keep.length > 4) continue;
    if (used + line.length + 1 > budgetHead) break;
    keep.push(line); used += line.length + 1;
  }
  let out = keep.join("\n");
  const rest = s.slice(Math.max(0, s.length - budgetTail)).replace(/^[^\n]*\n/, "");
  out += `\n[… ${s.length - out.length - rest.length > 0 ? "compressed" : "truncated"} …]\n` + rest;
  return out.slice(0, maxChars);
}

/**
 * Assembles sections within a token budget.
 * sections: [{ source, text, priority?, preserve?, order? }]
 * Returns { text, tokens, maxTokens, sections: [{source, priority, approxTokens, originalTokens, status, reason}] }
 */
export function assembleContext({ sections = [], maxTokens = 8000 } = {}) {
  const limit = Math.max(64, Number(maxTokens) || 8000);
  const items = sections
    .filter((s) => s && s.text != null && String(s.text).trim() !== "")
    .map((s, i) => ({
      source: String(s.source || `section_${i}`), text: String(s.text), priority: Number.isFinite(s.priority) ? s.priority : PRIORITY.other,
      preserve: s.preserve === true, order: Number.isFinite(s.order) ? s.order : i,
    }));
  const records = new Map();
  let remaining = limit;
  // preserve (highest priority first) always kept; exact content is never compressed
  const kept = [];
  const byPriority = [...items].sort((a, b) => b.priority - a.priority || b.order - a.order);
  for (const s of items) if (s.preserve) {
    const toks = estimateTokens(s.text);
    if (toks <= remaining) { kept.push({ ...s, out: s.text, status: "included", reason: "preserved" }); remaining -= toks; }
    else { kept.push({ ...s, out: s.text.slice(0, Math.max(0, remaining * 4)), status: "truncated", reason: "preserve content exceeded budget; hard-truncated" }); remaining = 0; }
    records.set(s, { approxTokens: estimateTokens(kept.at(-1).out), originalTokens: toks });
  }
  for (const s of byPriority) {
    if (s.preserve) continue;
    const original = estimateTokens(s.text);
    if (remaining <= 0) { kept.push({ ...s, out: "", status: "omitted", reason: "budget exhausted" }); records.set(s, { approxTokens: 0, originalTokens: original }); continue; }
    if (original <= remaining) {
      kept.push({ ...s, out: s.text, status: "included", reason: "within budget" }); remaining -= original;
      records.set(s, { approxTokens: original, originalTokens: original }); continue;
    }
    const roomChars = remaining * 4;
    if (roomChars >= 160) {
      const summary = extractiveSummary(s.text, roomChars);
      const toks = estimateTokens(summary);
      kept.push({ ...s, out: summary, status: "compressed", reason: "trimmed to remaining budget" });
      remaining = Math.max(0, remaining - toks);
      records.set(s, { approxTokens: toks, originalTokens: original });
    } else {
      kept.push({ ...s, out: "", status: "omitted", reason: "insufficient remaining budget" });
      records.set(s, { approxTokens: 0, originalTokens: original });
    }
  }
  const ordered = kept.sort((a, b) => a.order - b.order);
  const text = ordered.filter((s) => s.out).map((s) => s.out).join("\n\n");
  const accounting = ordered.map((s) => ({
    source: s.source, priority: s.priority, originalTokens: records.get(s)?.originalTokens ?? estimateTokens(s.text),
    approxTokens: records.get(s)?.approxTokens ?? estimateTokens(s.out), status: s.status, reason: s.reason,
  }));
  return { text, tokens: estimateTokens(text), maxTokens: limit, sections: accounting };
}

/** History turns kept newest-first inside a token budget, preserving exact content of the turns kept. */
export function budgetHistory(history, { maxTokens = 2000 } = {}) {
  const list = Array.isArray(history) ? history : [];
  const kept = [];
  let used = 0, omitted = 0;
  for (let i = list.length - 1; i >= 0; i--) {
    const m = list[i];
    const toks = estimateTokens(m?.content || "");
    if (used + toks > maxTokens) { omitted = i + 1; break; }
    kept.unshift({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content ?? "") });
    used += toks;
  }
  return { messages: kept, tokens: used, omitted, status: omitted ? "compressed" : "included" };
}
