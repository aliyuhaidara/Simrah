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

// Models often slip when a call carries code: real line breaks or lone backslashes inside a string, or a trailing comma.
function repair(json) {
  let out = "", inStr = false;
  for (let i = 0; i < json.length; i++) {
    const c = json[i];
    if (!inStr) { if (c === "," && /^\s*[}\]]/.test(json.slice(i + 1))) continue; if (c === '"') inStr = true; out += c; continue; }
    if (c === "\\") { const n = json[i + 1] || ""; if (/["\\/bfnrt]/.test(n) || (n === "u" && /^[0-9a-f]{4}/i.test(json.slice(i + 2)))) { out += c + n; i++; } else out += "\\\\"; continue; }
    if (c === '"') inStr = false;
    out += c < " " ? JSON.stringify(c).slice(1, -1) : c;
  }
  return out;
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
    let obj = null; try { obj = JSON.parse(json); } catch { try { obj = JSON.parse(repair(json)); } catch { /* not a call */ } }
    re.lastIndex = m.index + json.length;
    if (!obj || typeof obj.tool !== "string") continue;
    cut.push([m.index, m.index + json.length]);
    // some models put the fields beside "tool" instead of inside "args"; they are the arguments, not something to drop
    const { tool, args, ...flat } = obj;
    if (has(tool)) calls.push({ tool, args: args && typeof args === "object" ? args : flat });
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
