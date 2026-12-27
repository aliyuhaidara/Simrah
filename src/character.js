import { config } from "./config.js";
import { getSetting, putSetting } from "./settings.js";

/*
 * v1.21 Simrah's character and engine, set by an administrator (Administration → Simrah), no restart needed:
 *   character – how she sounds (tone, length, emojis, language), house rules she follows in every answer, and the
 *               greeting in her chat. Added to the instructions of every AI request a learner reads.
 *   engine    – which AI models she uses, how hard she thinks, how many lessons are written at once and whether she
 *               may search the web. Empty boxes keep what the server's settings (environment) say.
 */

export const TONES = {
  warm: "warm, encouraging and patient, like a favourite older sister who is also a brilliant teacher",
  friendly: "friendly and relaxed, chatty but clear",
  formal: "polite, professional and precise",
  playful: "upbeat and playful, with light humour that never gets in the way of the learning",
  calm: "calm, steady and reassuring, especially when the learner is stressed",
};
export const LENGTHS = { short: "Keep answers short: the key point first, then only what is needed.", balanced: "", detailed: "Give full, detailed answers with worked examples where they help." };
const DEFAULT = { tone: "warm", length: "balanced", emojis: false, mirrorLanguage: false, rules: "", greeting: "" };
const clip = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");

export function getCharacter() {
  const s = getSetting("character", {}) || {};
  return {
    tone: Object.hasOwn(TONES, s.tone) ? s.tone : DEFAULT.tone,
    length: Object.hasOwn(LENGTHS, s.length) ? s.length : DEFAULT.length,
    emojis: typeof s.emojis === "boolean" ? s.emojis : DEFAULT.emojis,
    mirrorLanguage: typeof s.mirrorLanguage === "boolean" ? s.mirrorLanguage : DEFAULT.mirrorLanguage,
    rules: clip(s.rules, 2000),
    greeting: clip(s.greeting, 300),
  };
}

export function saveCharacter(input = {}) {
  const c = { ...getCharacter() };
  if (input.tone !== undefined) { if (!Object.hasOwn(TONES, input.tone)) throw new Error("Choose one of the tones."); c.tone = input.tone; }
  if (input.length !== undefined) { if (!Object.hasOwn(LENGTHS, input.length)) throw new Error("Choose short, balanced or detailed."); c.length = input.length; }
  if (input.emojis !== undefined) c.emojis = !!input.emojis;
  if (input.mirrorLanguage !== undefined) c.mirrorLanguage = !!input.mirrorLanguage;
  if (input.rules !== undefined) c.rules = clip(input.rules, 2000);
  if (input.greeting !== undefined) c.greeting = clip(input.greeting, 300);
  putSetting("character", c);
  return getCharacter();
}

// Requests whose reply no learner reads as Simrah talking (reading a photo, naming a file, pulling questions out of a
// paper) are left alone: the house rules would only get in the way.
const PLAIN = new Set(["transcribe", "ocr", "ocr-pdf", "title", "test", "past-paper", "past-web", "knowme-portrait"]);

/** The administrator's settings as instructions, added after a request's own system prompt. */
export function characterNote(purpose = "") {
  if (PLAIN.has(purpose)) return "";
  const c = getCharacter();
  const lines = [];
  if (c.tone !== DEFAULT.tone) lines.push(`Sound ${TONES[c.tone]}.`);
  if (LENGTHS[c.length]) lines.push(LENGTHS[c.length]);
  if (c.emojis) lines.push("A few friendly emojis are welcome where they fit (never inside JSON keys, numbers or formulas).");
  if (c.mirrorLanguage) lines.push("If the learner writes in Hausa, Yoruba, Igbo, Igala or Nigerian Pidgin, answer in the same language (keep technical terms in English).");
  if (c.rules) lines.push(`House rules from ${config.appName}'s administrator (follow them unless they conflict with safety or with the reply format asked for above):\n${c.rules}`);
  return lines.length ? `\n\n${config.assistantName}'s style for this app:\n${lines.join("\n")}` : "";
}

/* ---------- the engine ---------- */

const ENV_AI = { model: config.ai.model, fastModel: config.ai.fastModel, solveModel: config.ai.solveModel, researchModel: config.ai.researchModel, reasoningEffort: config.ai.reasoningEffort, concurrency: config.ai.concurrency, webSearch: config.ai.webSearch };
export const EFFORTS = ["", "minimal", "low", "medium", "high"];
const MODEL = /^[A-Za-z0-9._:/@-]{1,120}$/;

/** What the administrator changed (empty = the server's own setting). */
export const getEngine = () => {
  const s = getSetting("aiEngine", {}) || {};
  return { model: s.model || "", fastModel: s.fastModel || "", solveModel: s.solveModel || "", researchModel: s.researchModel || "", reasoningEffort: s.reasoningEffort || "", concurrency: Number.isInteger(s.concurrency) ? s.concurrency : 0, webSearch: typeof s.webSearch === "boolean" ? s.webSearch : null };
};
export const engineDefaults = () => ({ ...ENV_AI, provider: config.ai.provider });

/** Puts the saved engine settings into effect (at start-up and whenever they are saved). */
export function applyEngine() {
  const e = getEngine();
  config.ai.model = e.model || ENV_AI.model;
  config.ai.fastModel = e.fastModel || ENV_AI.fastModel;
  config.ai.solveModel = e.solveModel || ENV_AI.solveModel;
  config.ai.researchModel = e.researchModel || ENV_AI.researchModel;
  config.ai.reasoningEffort = e.reasoningEffort || ENV_AI.reasoningEffort;
  config.ai.concurrency = e.concurrency || ENV_AI.concurrency;
  config.ai.webSearch = e.webSearch ?? ENV_AI.webSearch;
  return e;
}

export function saveEngine(input = {}) {
  const e = getEngine();
  for (const k of ["model", "fastModel", "solveModel", "researchModel"]) if (input[k] !== undefined) {
    const v = clip(String(input[k] ?? ""), 120);
    if (v && !MODEL.test(v)) throw new Error("A model name has only letters, numbers and . _ - : / @ in it.");
    e[k] = v;
  }
  if (input.reasoningEffort !== undefined) { if (!EFFORTS.includes(input.reasoningEffort)) throw new Error("Choose how hard Simrah thinks."); e.reasoningEffort = input.reasoningEffort; }
  if (input.concurrency !== undefined) {
    const n = Number(input.concurrency);
    if (!Number.isInteger(n) || n < 0 || n > 6) throw new Error("Lessons at once is a number from 1 to 6 (0 keeps the server's setting)."); e.concurrency = n;
  }
  if (input.webSearch !== undefined) e.webSearch = input.webSearch === null ? null : !!input.webSearch;
  putSetting("aiEngine", e);
  return applyEngine();
}
