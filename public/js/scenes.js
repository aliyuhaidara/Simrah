// v3.1 The moving scenes: the man from the Haidar IT Solutions badge at work, one scene for each kind of wait or message.
// They are drawings that play by themselves (public/brand/scenes, made by tools/brand/make-scenes.mjs), each loaded only
// when it is shown. With "reduce motion" on the phone, or Smooth mode switched on by the person, the still version is shown.
// Smooth mode that turned itself on for a slower phone (Auto) does not stop them: they are the only sign that work goes on.
// Imports nothing, so every screen can use it.
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.hasAttribute("data-lite");
export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.hasAttribute("data-smooth");
export const SCENES = ["welcome", "loading", "processing", "uploading", "downloading", "searching", "offline", "saving", "analysing", "writing", "thinking", "checking", "scanning", "sending", "payment", "securing", "updating", "done", "problem", "empty"];
export const sceneUrl = (name) => `/brand/scenes/${still() ? "still/" : ""}${SCENES.includes(name) ? name : "loading"}.svg?v=330`;
/** The scene that suits a line such as "Saving…" or "Confirming your payment…". */
export const sceneFor = (words) => [[/pay|wallet/i, "payment"], [/sav/i, "saving"], [/upload/i, "uploading"], [/download/i, "downloading"], [/send/i, "sending"], [/search|find|look/i, "searching"], [/scan|read/i, "scanning"], [/writ|prepar|build|mak/i, "writing"], [/mark|check/i, "checking"], [/think/i, "thinking"]].find(([re]) => re.test(words))?.[1] || "loading";
const kept = new Map();
/** The same picture each time it is asked for, for a card that is drawn again and again while a job runs: the scene plays on. */
export function keptScene(name, o) { const k = sceneUrl(name) + (o?.cls || ""); if (!kept.has(k)) kept.set(k, scene(name, o)); return kept.get(k); }
/** One scene as a picture. It is decoration: the words beside it say what is happening. */
export function scene(name, { cls = "", size = 240 } = {}) {
  const i = document.createElement("img");
  i.className = `scene ${cls}`.trim(); i.alt = ""; i.width = size; i.height = Math.round(size * 0.75); i.decoding = "async"; i.src = sceneUrl(name);
  i.addEventListener("error", () => i.remove(), { once: true }); // offline and never seen before: the words are enough
  return i;
}
