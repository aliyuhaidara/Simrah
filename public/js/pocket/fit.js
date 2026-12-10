// v2.62 Which messages suit the small on-phone model (pure, so it is tested in node).
/** Is this message a good fit for the small on-phone model? Short, one thing, nothing that needs the web, files or a long document. */
export function pocketFits(text, { files = 0, web = false } = {}) {
  const t = String(text || "").trim();
  if (!t || files || web || t.length > 300) return false;
  if (/\b(essay|report|proposal|assignment|dissertation|thesis|research|detailed|in detail|step by step|full|table|spreadsheet|excel|slides?|presentation|code|program|latest|news|today|current|price|weather|score|search|look up|website|http)\b/i.test(t)) return false;
  return true;
}
