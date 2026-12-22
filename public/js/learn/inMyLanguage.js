// v2.94 "In my language": any verse, meaning or message put into the reader's own language with Simrah Translate, for
// languages that have no published text inside the app (Igala, Tiv, Kanuri, Efik…). The language chosen is remembered.
import { api } from "../api.js";
import { h, icon, sheet, toast } from "../ui.js";
import { COURSES } from "./phrases.js";

const KEY = "simrah.mylang";
export const myLang = () => { try { return localStorage.getItem(KEY) || ""; } catch { return ""; } };
const setMyLang = (v) => { try { localStorage.setItem(KEY, v); } catch { /* private window */ } };
export const MY_LANGS = [["en", "English"], ...COURSES.map((c) => [c.code, c.own === c.name ? c.name : `${c.own} (${c.name})`])];
export const langPick = (value, onchange) => h("select", { class: "input", "aria-label": "Language", onchange: (e) => { setMyLang(e.target.value); onchange(e.target.value); } }, h("option", { value: "", selected: !value || null, disabled: true }, "Choose your language"), MY_LANGS.map(([c, n]) => h("option", { value: c, selected: c === value || null }, n)));

export function inMyLanguage(text, { title = "", bible = null, quran = false } = {}) {
  return sheet(title ? `${title} in my language` : "In my language", () => {
    const out = h("div", { "aria-live": "polite" }); let run = 0;
    const load = async (to) => {
      if (!to) return; const mine = ++run; out.replaceChildren(h("p", { class: "muted" }, "Translating…"));
      try {
        const r = await api.post("/api/translate", { text: String(text).slice(0, 2000), to, style: bible || quran ? "scripture" : "" }, { quiet: true, noOffline: true }); if (mine !== run) return;
        const note = bible ? "Translated by Simrah's AI to help you understand. It is not a published Bible." : quran ? "A translation of the English meaning by Simrah's AI, to help you understand. It is not the Qur'an, and not a scholar's translation: check it with your teacher." : "Translated by Simrah's AI.";
        out.replaceChildren(...[h("p", { class: "ml-out", lang: to, dir: "auto" }, r.translation), r.notes ? h("p", { class: "small muted" }, r.notes) : null, h("p", { class: "small muted" }, note),
          h("button", { class: "btn soft small", type: "button", onclick: () => navigator.clipboard?.writeText(r.translation).then(() => toast("Copied"), () => toast("Copying isn't allowed here.")) }, icon("copy"), "Copy"),
          bible && to === "igl" ? h("p", { class: "small" }, h("a", { href: `https://www.bible.com/audio-bible/2615/${bible.book}.${bible.chapter}.IGL70`, target: "_blank", rel: "noopener" }, "Read this chapter in the published Igala Bible (YouVersion)")) : null].filter(Boolean));
      } catch (e) { if (mine === run) out.replaceChildren(h("p", { class: "notice" }, e.message)); }
    };
    load(myLang());
    return h("div", { class: "stack" }, h("p", { class: "muted small", dir: "auto" }, String(text).slice(0, 600)), langPick(myLang(), load), out);
  });
}
