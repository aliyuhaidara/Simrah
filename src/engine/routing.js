// v3.15 Model routing: deterministic choice from the administrator's configured models, task shape, context size and
// provider availability (circuit breaker / missing models). No new providers or models are introduced here.
export function routeModel({
  only = "", purpose = "", fast = false, smart = false, web = false, images = false, hasTools = false,
  contextChars = 0, researchModel = "", mainModel = "", fastModel = "", solveModel = "",
  fastFor = [], usable = () => true, unavailable = () => false,
} = {}) {
  if (only) return { model: only, reason: "explicit", unavailable: false };
  const available = (m) => !!m && usable(m) && !unavailable(m);
  const wantsCheap = fast || (!smart && Array.isArray(fastFor) && fastFor.includes(purpose));
  // Routine requests can use the fast model; huge contexts and image parts stay on the main model.
  const cheapAllowed = wantsCheap && fastModel && contextChars <= 120_000 && !images;
  const ordered = [];
  if (purpose === "research" && researchModel) ordered.push({ model: researchModel, reason: "research-model" });
  if (smart && solveModel) ordered.push({ model: solveModel, reason: "strong-reasoning" });
  if (cheapAllowed) ordered.push({ model: fastModel, reason: fast ? "fast-requested" : "purpose-fast" });
  ordered.push({ model: mainModel, reason: "main" });
  for (const c of ordered) if (available(c.model)) return { ...c, unavailable: false };
  // Chosen model unavailable (missing or circuit open): pick another configured model, preserving existing preference order.
  for (const [m, reason] of [[mainModel, "fallback-main"], [fastModel, "fallback-fast"], [solveModel, "fallback-solve"]]) {
    if (available(m)) return { model: m, reason, unavailable: false };
  }
  const first = ordered[0]?.model || mainModel || fastModel || solveModel || "";
  return { model: first, reason: "unavailable", unavailable: true };
}