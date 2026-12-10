import { parse } from "../db.js";

/*
 * v1.21 What Simrah learnt about a learner in "Get to know me" (src/knowme.js), as lines for the AI prompts. Kept
 * apart from knowme.js so the profile brief can use it without pulling in the interview itself.
 */
export const readKnowMe = (user) => {
  const k = parse(user?.knowme, null) || {};
  return { answers: k.answers && typeof k.answers === "object" ? k.answers : {}, extra: Array.isArray(k.extra) ? k.extra : [], portrait: k.portrait || null, updatedAt: k.updatedAt || null };
};

export function knowBrief(user) {
  const k = readKnowMe(user);
  const lines = [];
  if (k.portrait?.summary) lines.push(`What Simrah has learnt about them in conversation: ${k.portrait.summary}`);
  if (k.portrait?.teach?.length) lines.push(`How to help them: ${k.portrait.teach.join("; ")}`);
  // Without a portrait yet, the answers themselves (short), so even a few answers make a difference.
  if (!k.portrait?.summary) {
    const said = Object.values(k.answers).filter((a) => a?.a).slice(0, 20).map((a) => `${a.short || a.q}: ${String(a.a).slice(0, 160)}`);
    if (said.length) lines.push(`They told Simrah: ${said.join(" | ")}`);
  }
  const call = k.answers.call?.a;
  if (call) lines.push(`Call them: ${String(call).slice(0, 40)}`);
  return lines.join("\n").slice(0, 1600);
}
