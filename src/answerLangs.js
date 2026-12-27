// v3.4 One instruction for every place where Simrah answers in the person's own language (her small chat window, Chef
// Simrah, the Nikah and Usrah lessons, Reset & Rise). The list is shared with the phone: public/js/talkLangs.js.
import { TALK_BY, talkLang } from "../public/js/talkLangs.js";
import { LESSON_LANGS } from "./languages.js";

const NOTES = {
  ar: "Clear Modern Standard Arabic that any Arabic speaker understands.",
  fr: "Clear, everyday French as spoken in West Africa.",
  sw: "Standard Swahili.", ur: "Everyday Urdu in the Urdu script.",
  kr: "Kanuri (Yerwa) as spoken in Borno and Yobe, in Latin script.", tiv: "Tiv as spoken in Benue State.",
  ibb: "Ibibio as spoken in Akwa Ibom State.", efi: "Efik as spoken in Calabar.", bin: "Edo (Bini) as spoken in Benin City.",
  ijw: "Izon (Ijaw) as spoken in Bayelsa State.", nup: "Nupe as spoken in Niger State, in Latin script.",
};
// languages with little written text: a guess can sound right and be wrong
const THIN = new Set(["ff", "kr", "tiv", "ibb", "efi", "bin", "ijw", "igl", "nup"]);
export const cleanLang = (v) => talkLang(String(v || ""));
export const langName = (v) => TALK_BY[cleanLang(v)].name;
/** What to tell the AI so that it answers in this language. Empty for English. */
export function answerIn(code, { extra = "" } = {}) {
  const c = cleanLang(code); if (c === "en") return "";
  const name = LESSON_LANGS[c]?.name || TALK_BY[c].name, note = LESSON_LANGS[c]?.note || NOTES[c] || "";
  return `Answer in ${name}, in short, natural sentences that sound right read aloud. ${note}${THIN.has(c) ? ` If you are not sure of a word in ${name}, use the plain English word; never invent one or borrow from a neighbouring language.` : ""} Keep names, numbers and technical terms exact, in English where there is no common ${name} word.${extra ? ` ${extra}` : ""}`;
}
