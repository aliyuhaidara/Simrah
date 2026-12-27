// v1.32 "In my language": the lesson explained in Hausa, Yoruba, Igbo or Nigerian Pidgin, technical terms kept in English.
import { api } from "../api.js";
import { state } from "../main.js";
import { h, icon, mdEl } from "../ui.js";
import { answerTools, mdBlocks } from "../export.js";

export const LANGS = [["ha", "Hausa"], ["yo", "Yorùbá"], ["ig", "Igbo"], ["pcm", "Pidgin"], ["ff", "Fulfulde"], ["igl", "Igala"], ["fr", "Français"], ["ar", "العربية"]]; // v1.54 Fulfulde, v3.4 French and Arabic
const NAMES = { ha: "Hausa", yo: "Yoruba", ig: "Igbo", pcm: "Nigerian Pidgin", ff: "Fulfulde", igl: "Igala", fr: "French", ar: "Arabic" };

/** The learner's own language first, when Get to know me or the profile says which it is. */
function ordered(t) {
  const said = String(t.homeLanguage || "").toLowerCase();
  const first = LANGS.find(([, n]) => said && (n.toLowerCase().startsWith(said.slice(0, 3)) || said.includes(n.toLowerCase().slice(0, 4))));
  return first ? [first, ...LANGS.filter((x) => x !== first)] : LANGS;
}

export function languageCard(t) {
  if (!t.canExplain || state.config?.features?.myLanguage === false) return null;
  const out = h("div");
  const chips = ordered(t).map(([code, label]) => {
    const chip = h("button", { class: "chip", type: "button", lang: code === "pcm" ? "en-NG" : code }, label);
    chip.addEventListener("click", async () => {
      chips.forEach((c) => c.classList.toggle("on", c === chip));
      out.replaceChildren(h("div", { class: "typing", style: { marginTop: "14px" } }, h("span"), h("span"), h("span")));
      try {
        const r = await api.post(`/api/topics/${t.id}/language`, { lang: code });
        out.replaceChildren(h("div", { class: "callout points my-lang", lang: code === "pcm" ? "en-NG" : code, style: { marginTop: "14px" } },
          h("h4", null, icon("globe"), `${t.title} · ${NAMES[code]}`), mdEl(r.markdown),
          answerTools(() => ({ title: `${t.title} (${NAMES[code]})`, kind: `Lesson in ${NAMES[code]}`, blocks: mdBlocks(r.markdown) }))));
      } catch (e) {
        out.replaceChildren(h("p", { class: "notice error" }, e.message));
      }
    });
    return chip;
  });
  return h("div", { class: "card flat my-lang-card", style: { marginTop: "14px" } },
    h("b", null, icon("globe"), " In my language"),
    h("p", { class: "small muted", style: { margin: "4px 0 0" } }, "Simrah explains this lesson in your language, and keeps the English terms you'll see in the exam."),
    h("div", { class: "explain-chips", style: { marginTop: "10px" } }, chips),
    out);
}
