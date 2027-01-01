// v3.15 Context budgeting helpers: estimate tokens and prune older conversation turns so prompts stay bounded.
// Pure; callers pass system + messages and get back the fitted prompt plus what was pruned.
export const estimateTokens = (text) => Math.ceil(String(text ?? "").length / 4);

export function messageTokens(messages = []) {
  let n = 0;
  for (const m of messages || []) {
    if (Array.isArray(m.parts)) {
      for (const p of m.parts) {
        if (p.text != null) n += estimateTokens(p.text);
        else if (p.image) n += 1500; // count images roughly as a fixed token cost
        else if (p.pdf) n += 2500;
        else if (p.audio) n += 2000;
      }
    } else n += estimateTokens(m.content);
  }
  return n;
}

/**
 * Fits system + messages into an input token budget. Keeps the newest message intact, drops the oldest turns first,
 * then trims long older assistant messages. → { system, messages, pruned, trimmed, tokens, overBudget }.
 */
export function fitContext({ system = "", messages = [], maxTokens = 48_000, maxMessages = 40 } = {}) {
  const list = Array.isArray(messages) ? messages.map((m) => ({ ...m })) : [];
  const sysText = String(system || "");
  const budget = Math.max(1000, Number(maxTokens) || 48_000);
  let pruned = 0, trimmed = 0;
  let tokens = estimateTokens(sysText) + messageTokens(list);
  // 1. Trim long older assistant messages (never the newest message).
  for (let i = 0; i < list.length - 1 && tokens > budget; i++) {
    const m = list[i];
    if (m.role === "assistant" && typeof m.content === "string" && m.content.length > 600) {
      const before = estimateTokens(m.content);
      m.content = `${m.content.slice(0, 500)}…`;
      tokens -= before - estimateTokens(m.content); trimmed++;
    }
  }
  // 2. Drop the oldest messages while keeping the newest intact.
  while (tokens > budget && list.length > 1) {
    const removed = list.shift();
    tokens -= estimateTokens(removed?.content ?? JSON.stringify(removed?.parts ?? ""));
    pruned++;
  }
  while (list.length > 1 && list[0].role !== "user") {
    const r = list.shift(); tokens -= estimateTokens(r?.content ?? JSON.stringify(r?.parts ?? "")); pruned++;
  }
  // 3. Keep the message count bounded too.
  while (list.length > Math.max(2, Number(maxMessages) || 40)) { const r = list.shift(); tokens -= estimateTokens(JSON.stringify(r?.content ?? "")); pruned++; }
  tokens = Math.max(0, estimateTokens(sysText) + messageTokens(list));
  const overBudget = tokens > budget;
  return { system: sysText, messages: list, pruned, trimmed, tokens, overBudget };
}