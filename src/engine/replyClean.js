// v2.49 What the person sees is only the answer, never the machinery behind it.
// Simrah Chat sometimes ended a reply with "backend language": the hidden notes for the app written with a slightly
// wrong marker ("<<META", "META:", a ```json block, or the bare JSON), a reasoning model's <think> block, tool-call
// tags, "[Done with a phone tool …]" notes, or the agent's tool names. This finds and removes all of them.

const META_KEYS = /"(title|remember|actions|followups|do)"\s*:/;
// The hidden-notes marker as written correctly and the ways models misspell it.
const MARKERS = [/<{2,}\s*META\b/i, /\n[ \t]*\**META\**[ \t]*[:{]/i, /\n[ \t]*```(?:json)?[ \t]*\n?\s*\{\s*"title"\s*:/i, /\n[ \t]*\{\s*"title"\s*:\s*"[^"\n]{0,80}"\s*,\s*"(remember|actions|followups|do)"/];

/** The position the hidden notes start at, or -1. */
export function metaStart(s) {
  let at = -1;
  for (const re of MARKERS) { const m = re.exec(s); if (m && (at < 0 || m.index < at)) at = m.index; }
  return at;
}

/** Reads the notes after the marker (any spelling), tolerating fences and text around the JSON. */
export function readMeta(tail) {
  const t = String(tail || "").replace(/^[\s\S]*?(?=\{)/, "").replace(/```[\s\S]*$/, (x) => x.replace(/```/g, ""));
  const a = t.indexOf("{"), z = t.lastIndexOf("}");
  if (a < 0 || z <= a) return {};
  try { const j = JSON.parse(t.slice(a, z + 1)); return j && typeof j === "object" ? j : {}; } catch { return {}; }
}

/** Removes everything that is for the app or the model, not for the person. */
export function scrub(text) {
  let s = String(text || "");
  s = s.replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, ""); // reasoning shown by some models
  s = s.replace(/^[\s\S]{0,40000}?<\/think(?:ing)?>/i, (m) => (/<think/i.test(m) ? m : "")); // a closing tag with the opening cut off
  s = s.replace(/<\|[a-z_]{2,40}\|>/gi, ""); // chat-template tokens
  s = s.replace(/<(tool_call|function_call|tool_use|tool_result|invoke|function_calls|parameter)\b[\s\S]*?<\/\1>/gi, "");
  s = s.replace(/<\/?(tool_call|function_call|tool_use|tool_result|invoke|function_calls|antml:[a-z_]+)[^>]*>/gi, "");
  s = s.replace(/^\s*\[(?:done with a phone tool|tool(?: result| output)?|function(?: call)?|system|internal)[^\]\n]{0,200}\]\s*/gim, "");
  s = s.replace(/^\s*(?:TOOL|ACTION|OBSERVATION|FUNCTION)(?:_CALL)?\s*[:=].*$/gm, "");
  s = s.replace(/^\s*```(?:json)?\s*\{\s*"(?:tool|name|function|action)"\s*:[\s\S]*?```\s*$/gim, ""); // a tool call printed as JSON
  s = s.replace(/^\s*\{\s*"(?:tool|function|action)"\s*:\s*"[a-z_]+"[\s\S]{0,2000}?\}\s*$/gim, "");
  s = s.replace(/^\s*(?:FINAL QUESTION|FINAL ANSWER)\s*:\s*/gim, "");
  s = s.replace(/^\s*TOOL RESULTS?\b.*$/gim, "").replace(/^\s*Continue: use more tools.*$/gim, "");
  return s.replace(/\n{3,}/g, "\n\n").trim();
}

/** Splits a chat reply into the answer and the notes for the app, whatever marker the model used. */
export function splitReply(text) {
  const raw = String(text || "");
  // A reply given entirely in the JSON shape.
  const t = raw.trim();
  if (/^\{[\s\S]*"reply"[\s\S]*\}$/.test(t)) { try { const j = JSON.parse(t); return { reply: scrub(String(j.reply || "")), meta: j }; } catch { /* plain text */ } }
  const at = metaStart(raw);
  if (at >= 0) {
    const meta = readMeta(raw.slice(at));
    return { reply: scrub(raw.slice(0, at)), meta };
  }
  // Notes at the very end with no marker at all: a final JSON object with the notes' keys.
  const m = /\n\s*(\{[^{}]*(?:\{[^{}]*\}[^{}]*|\[[^\]]*\][^{}]*)*\})\s*$/.exec(raw);
  if (m && META_KEYS.test(m[1])) { let meta = {}; try { meta = JSON.parse(m[1]); } catch { meta = {}; } return { reply: scrub(raw.slice(0, m.index)), meta }; }
  return { reply: scrub(raw), meta: {} };
}

/**
 * While streaming: which part of the text so far is safe to show. `from` skips a reasoning block at the start,
 * `upto` stops before hidden notes or before a tail that may be the start of a marker or tag.
 */
export function safeRange(all) {
  let from = 0;
  const open = /^\s*<think(?:ing)?>/i.exec(all);
  if (open) { const close = /<\/think(?:ing)?>/i.exec(all); if (!close) return { from: 0, upto: 0, hidden: false }; from = close.index + close[0].length; while (/\s/.test(all[from] || "")) from++; }
  const rest = all.slice(from), at = metaStart(rest);
  if (at >= 0) return { from, upto: from + at, hidden: true };
  const tail = rest.slice(-12), off = rest.length - tail.length;
  const marks = [tail.indexOf("<"), tail.indexOf("`"), tail.indexOf("\n{"), /\n[^\n]*$/.test(tail) && /\n[ \t]*[*<`{]*M?E?T?A?[ \t]*$/.test(tail) ? tail.lastIndexOf("\n") : -1].filter((x) => x >= 0);
  const k = marks.length ? Math.min(...marks) : -1;
  return { from, upto: from + (k >= 0 ? off + k : rest.length), hidden: false };
}
