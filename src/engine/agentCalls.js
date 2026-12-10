// v2.45 Tool calls written by the research agent. Models do not always use the requested `ACTION {...}` line: some
// write `<tool> {...} </tool>` (several on one line), a ```json fence, or a bare `{"tool": ...}` line. Every form is
// found here, so the call runs instead of being shown to the researcher as raw text, and none of it is left in the reply.

/** The balanced JSON object that starts at s[i] ("{"), or null. Strings and escapes are respected. */
function objectAt(s, i) {
  let depth = 0, inStr = false, esc = false;
  for (let k = i; k < s.length; k++) {
    const c = s[k];
    if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return s.slice(i, k + 1);
  }
  return null;
}

/**
 * Finds the tool calls in a reply. `known` is the set (or object) of tool names allowed.
 * Returns { calls: [{tool, args}], text } where text is the reply with every call (and empty wrappers) removed.
 */
export function extractToolCalls(reply, known) {
  const has = (t) => (known instanceof Set ? known.has(t) : !!known?.[t]);
  const src = String(reply || "");
  const calls = [], cut = [];
  const re = /\{\s*"tool"\s*:/g;
  let m;
  while ((m = re.exec(src))) {
    const json = objectAt(src, m.index);
    if (!json) continue;
    let obj = null; try { obj = JSON.parse(json); } catch { /* not a call */ }
    re.lastIndex = m.index + json.length;
    if (!obj || typeof obj.tool !== "string") continue;
    cut.push([m.index, m.index + json.length]);
    if (has(obj.tool)) calls.push({ tool: obj.tool, args: obj.args && typeof obj.args === "object" ? obj.args : {} });
  }
  let text = src;
  for (const [a, b] of cut.reverse()) text = text.slice(0, a) + text.slice(b);
  text = text
    .replace(/<\/?\s*(tool|tool_call|tool_use|function_call|action)\b[^>]*>/gi, "")
    .replace(/^\s*ACTION\s*:?\s*$/gim, "")
    .replace(/```(?:json|tool)?\s*```/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { calls, text };
}
