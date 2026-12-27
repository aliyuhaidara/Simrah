// v2.43 Which requests are "Simrah is working" jobs (see simrahBusy.js). No imports, so api.js can load it at once.
/** Which kind of job a request is, from its address, or null when it isn't one that needs the animation. Pure. */
export function kindFor(method, path) {
  if (method !== "POST") return null;
  const p = String(path).split("?")[0];
  // v3.1 jobs with a scene of their own
  if (/\/api\/(billing\/checkout|passes\/(checkout|wallet)|research\/plans\/checkout|wallet\/(pay|send|topup))$/.test(p)) return "payment";
  if (/\/api\/admin\/dev\/update\/(apply|rollback\/[^/]+)$/.test(p)) return "update";
  if (/\/api\/admin\/(broadcast|emails\/send)$/.test(p)) return "send";
  if (/\/api\/(wallet\/pin|me\/password)$/.test(p)) return "secure";
  if (/\/api\/(chat|assistant|companion|auth|telemetry|progress|presence|push|data-meter|ledger)\b|\/stream\b|\/(attempts?|answer|answers|progress|seen|read|heartbeat|save|autosave|like|vote|react)$/.test(p)) return null;
  if (/\/api\/(research|thesis|proposal|methods|gaps|lit|citations)/.test(p)) return "research";
  if (/\/api\/uni\//.test(p)) return "course";
  if (/\/api\/(topics\/[^/]+\/(rebuild|explain|deeper)|lessons|school|syllabus|catalogue\/build)/.test(p)) return "lesson";
  if (/\/api\/(docs|writer|office|translate|summar|rewrite|cv)/.test(p)) return "docs";
  if (/\/api\/(image|images|photo|passport|vision)/.test(p)) return "image";
  if (/\/api\/(packs|uploads?|sources)\b/.test(p) && method === "POST") return "upload";
  if (/\/api\/(business|finance|invoice|plan-writer)/.test(p)) return "business";
  // v2.51 the same animation in every other place Simrah's AI does a job (Deen, Chef, Law, Identify, Code Studio, Study Lab…).
  if (/\/api\/(deen\/(ask|books\/.+\/translate|deep\/.+\/(exam|paper)|school\/(exam|paper)\/)|usrah\/.+\/(exam|paper)\/?)/.test(p)) return "deen";
  if (/\/api\/chef\/(ask|request|plan\/auto)$/.test(p)) return "food";
  if (/\/api\/law\/ask$/.test(p)) return "law";
  if (/\/api\/identify(\/[^/]+\/ask)?$/.test(p)) return "image";
  if (/\/api\/code-studio\//.test(p)) return "code";
  if (/\/api\/(3d-lab\/(lesson|scene)|topics\/[^/]+\/(bite|challenge|language|teachback)|study-lab\/|recall\/(generate|explain)|encyclopedia\/explain|mistakes\/[^/]+\/why|m\/[^/]+\/[^/]+$|quiz$|games\/trivia\/more)/.test(p)) return "lesson";
  if (/\/api\/(future\/(assess|tool\/|plan\/day)|growth$|knowme\/(more|portrait)|timetable\/suggest|helpers\/|promotion\/(mock|writing|board)$|mark$)/.test(p)) return "work";
  if (/\/api\/(solve|tools|ai|generate|write|career|medical|health|exam|past|viva|storyboard|video|build)/.test(p)) return "work";
  return null;
}
