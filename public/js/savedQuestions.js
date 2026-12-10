// v1.64 Saved questions: any question from a quiz, a mock exam or a Deen Academy exam can be kept with its right
// answer and explanation, to go over again later. Kept on this phone, so the list opens with no connection.
import { h, icon, toast } from "./ui.js";

const KEY = "lwm-saved-q-v1";
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } };
const write = (l) => { try { localStorage.setItem(KEY, JSON.stringify(l.slice(-500))); } catch { toast("This phone's storage is full."); } };
const idOf = (s) => { let x = 2166136261; for (const ch of String(s)) x = Math.imul(x ^ ch.charCodeAt(0), 16777619) >>> 0; return x.toString(36); };

export const savedQuestions = () => read();
export const isSaved = (id) => read().some((x) => x.id === id);
export function removeSaved(id) { write(read().filter((x) => x.id !== id)); }

/**
 * A "Save" button for one question. item: { id?, q, answer, mine?, why?, from, href? }; with no id one is made from
 * the question and where it is from.
 */
export function saveQuestionButton(item) {
  const id = item.id || idOf(`${item.from}|${item.q}`);
  const b = h("button", { class: "chip sq-save no-export", type: "button" });
  const draw = () => {
    const on = isSaved(id);
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
    b.replaceChildren(icon(on ? "check" : "bookmark"), on ? "Saved" : "Save question");
  };
  b.addEventListener("click", () => {
    if (isSaved(id)) { removeSaved(id); toast("Taken out of your saved questions"); } else {
      write([...read().filter((x) => x.id !== id), { ...item, id, at: new Date().toISOString() }]);
      toast("Saved. Find it in Saved questions.");
    }
    draw();
  });
  draw();
  return b;
}
