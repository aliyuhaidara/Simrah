import { api } from "../api.js";
import { state } from "../main.js";
import { h, icon, plural, toast } from "../ui.js";
import { askCompanion } from "../companion.js";
import { breather } from "../breathe.js";

/*
 * v1.32 The Exam Day Kit: everything for the last days in one calm page. The countdown to the nearest exam, the night
 * before (the one-page summary and the mistakes still open), what to bring (pen and paper or computer-based, ticked
 * off on the phone), what to do in the hall, two minutes of calm breathing, a du'a for Muslim learners, and a moment
 * afterwards to say how it went.
 */
const KIND = {
  well: ["It went well", "Alhamdulillah, well done. Rest today: you earned it. Then thank the people who helped you."],
  unsure: ["Not sure", "That's normal: most people walk out unsure, and many do better than they feared. You did your part. Rest now."],
  hard: ["It was hard", "Hard papers are hard for everyone in the hall. One paper doesn't define you. Rest today, and we'll plan the next step together."],
};
const tickKey = (exam, kind) => `simrah-kit-${exam?.date || "any"}-${kind}`;
const readTicks = (k) => { try { return new Set(JSON.parse(localStorage.getItem(k) || "[]")); } catch { return new Set(); } };
const saveTicks = (k, s) => { try { localStorage.setItem(k, JSON.stringify([...s])); } catch { /* private window */ } };
const list = (items, cls = "") => h("ul", { class: "ek-list " + cls }, items.map((x) => h("li", null, x)));
const sec = (ic, title, ...body) => h("section", { class: "card ek-sec" }, h("h3", { class: "ek-head" }, h("span", { class: "ek-ico" }, icon(ic)), title), ...body);

export async function examKit({ main, setTitle }) {
  setTitle("Exam Day Kit", "/");
  main.className = "main exam-kit";
  const d = await api.get("/api/exam-kit");
  const who = state.config.assistantName;
  const e = d.exam;

  const when = !e ? null : e.daysLeft === 0 ? "Today is the day" : e.daysLeft === 1 ? "Tomorrow" : `${plural(e.daysLeft, "day")} to go`;
  const top = e
    ? h("section", { class: "ek-hero" },
        h("div", { class: "ek-count" }, h("b", null, String(e.daysLeft)), h("small", null, e.daysLeft === 1 ? "day" : "days")),
        h("div", null, h("small", null, when), h("h2", null, e.title),
          h("p", null, new Date(e.date + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }), " · ", e.format === "cbt" ? "Computer-based (CBT)" : "Pen and paper")))
    : h("div", { class: "notice info" }, icon("calendar"), h("span", null, h("b", null, "No exam date yet. "), "Add your exam date to a course (open the course and tap Exam date) and this kit counts down to it. Everything below still helps."));

  // The night before.
  const m = d.mistakes;
  const night = sec("moon", "The night before",
    list(d.night),
    h("div", { class: "ek-links" },
      e?.packId && state.config.features?.summary !== false ? h("a", { class: "card flat tt-link", href: `/pack/${e.packId}/summary`, "data-link": "" }, h("span", { class: "tt-ico" }, icon("summary")), h("span", null, h("b", null, "Your one-page summary"), h("small", { class: "muted", style: { display: "block" } }, e.title)), icon("next")) : null,
      m.open ? h("a", { class: "card flat tt-link", href: e?.packId ? `/mistakes?pack=${e.packId}` : "/mistakes", "data-link": "" }, h("span", { class: "tt-ico" }, icon("refresh")),
        h("span", null, h("b", null, `Fix ${plural(m.open, "mistake")}`), h("small", { class: "muted", style: { display: "block" } }, m.topics.length ? `Most in: ${m.topics.map((t) => t.title).join(", ")}` : "Questions you got wrong and haven't fixed yet")), icon("next")) : null));

  // What to bring, with ticks kept on this phone.
  let kind = e?.format || "paper";
  const bring = h("div");
  const drawBring = () => {
    const k = tickKey(e, kind);
    const ticks = readTicks(k);
    const items = d.lists[kind];
    const count = h("small", { class: "muted" });
    const sayCount = () => { const n = items.filter((_, i) => ticks.has(i)).length; count.textContent = n === items.length ? "All packed. Well done." : `${n} of ${items.length} packed`; };
    bring.replaceChildren(
      h("div", { class: "seg seg-even ek-seg", role: "tablist" }, [["paper", "Pen and paper"], ["cbt", "CBT"]].map(([id, label]) =>
        h("button", { class: id === kind ? "on" : null, type: "button", role: "tab", "aria-selected": String(id === kind), onclick: () => { kind = id; drawBring(); } }, label))),
      h("div", { class: "ek-checks" }, items.map((x, i) => {
        const box = h("input", { type: "checkbox", checked: ticks.has(i) });
        box.addEventListener("change", () => { box.checked ? ticks.add(i) : ticks.delete(i); saveTicks(k, ticks); sayCount(); });
        return h("label", { class: "ek-check" }, box, h("span", null, x));
      })),
      count);
    sayCount();
  };
  drawBring();

  const calm = sec("heart", "Two minutes of calm",
    h("p", { class: "muted small" }, "Nervous? That's your body getting ready. Do this the night before, on the way, or at your seat before the paper starts."),
    breather());

  const duas = d.duas?.length ? sec("hands", "A du'a before the exam",
    d.duas.map((x) => h("div", { class: "ek-dua" },
      h("p", { class: "ek-ar", lang: "ar", dir: "rtl" }, x.ar),
      h("p", { class: "ek-tr" }, x.tr),
      h("p", null, x.en),
      h("small", { class: "muted" }, x.ref)))) : null;

  // After the exam.
  const after = h("div");
  const drawAfter = (r) => {
    if (r) {
      after.replaceChildren(
        h("div", { class: "db-note ek-said" }, h("p", null, h("b", null, `${KIND[r.how][0]}. `), KIND[r.how][1])),
        h("div", { class: "row wrap", style: { gap: "8px" } },
          h("button", { class: "btn soft small", type: "button", onclick: () => askCompanion(`I just finished my exam${r.exam ? ` (${r.exam})` : ""}. ${KIND[r.how][0]}. ${r.note || ""} What should I do next?`) }, icon("chat"), `Talk to ${who}`),
          h("button", { class: "btn ghost small", type: "button", onclick: () => drawAfter(null) }, "Change")));
      return;
    }
    const note = h("textarea", { class: "input", rows: 2, maxlength: 500, placeholder: "Anything you want to remember? (optional)" });
    after.replaceChildren(
      h("p", { class: "muted small" }, "Once the paper is done, tell us how it went. Only you see this."),
      h("div", { class: "chip-row" }, Object.entries(KIND).map(([id, [label]]) => h("button", { class: "chip", type: "button", onclick: async () => {
        try { drawAfter((await api.post("/api/exam-kit/reflect", { how: id, note: note.value })).reflection); } catch (err) { toast(err.message, "error"); }
      } }, label))),
      note);
  };
  drawAfter(d.reflection && (!e || d.reflection.exam === e.title) ? d.reflection : null);

  main.replaceChildren(
    h("h2", { class: "page-title" }, "Exam Day Kit"),
    top,
    night,
    sec("briefcase", "What to bring", bring),
    sec("target", "In the hall", list(d.hall, "ek-num")),
    calm,
    duas,
    sec("check", "After the exam", after),
    h("p", { class: "muted small" }, "Always follow what your exam slip and the exam body say: rules can change from year to year."));
}
