// v3.4 A small language chooser: the phone's own list, behind a button that shows the language in use.
import { h } from "./ui.js";
import { TALK_BY, TALK_LANGS, langLabel } from "./talkLangs.js";

/** `long`: the button shows the language's name, not its short tag. `only`: a shorter list of codes. */
export function langPick({ value = "en", onChange, only = null, cls = "", long = false, label = "Language" }) {
  const list = TALK_LANGS.filter((l) => !only || only.includes(l.code)), face = h("span", { class: "lgp-face", "aria-hidden": "true" });
  const sel = h("select", { "aria-label": label }, list.map((l) => h("option", { value: l.code, selected: l.code === value }, langLabel(l))));
  const box = h("label", { class: `lgp ${cls}`, title: label }, face, sel);
  const draw = () => { const l = TALK_BY[sel.value] || TALK_LANGS[0]; face.textContent = long ? l.own : l.tag; box.classList.toggle("on", l.code !== "en"); };
  sel.value = value; draw();
  sel.addEventListener("change", () => { draw(); onChange?.(sel.value); });
  return box;
}
