// v2.96 Class Count: how many more classes can I miss? One tap after each class; works with no internet.
import { confirmDialog, h, icon, sheet, toast } from "../ui.js";
import { state } from "../main.js";
import { openBook, whereFoot } from "../everyday/book.js";
import { standing } from "../everyday/classRules.js";
import { act, day, field, frame, localDay, wait } from "../everyday/kit.js";

const num = (attrs) => h("input", { class: "input", inputmode: "numeric", autocomplete: "off", ...attrs });
const whole = (i, max = 500) => Math.min(max, Math.max(0, parseInt(i.value, 10) || 0));
const times = (n, w = "class") => `${n} ${n === 1 ? w : w === "class" ? "classes" : `${w}s`}`;
export async function classes({ main, setTitle, onCleanup }) {
  setTitle("Class Count", "/apps"); frame(main, "classes"); main.replaceChildren(wait());
  const book = openBook(state.user.id, "classes"); let list = [], alive = true; onCleanup?.(() => { alive = false; });
  const counts = (c) => ({ went: (c.went0 || 0) + c.log.filter((x) => x[1]).length, missed: (c.missed0 || 0) + c.log.filter((x) => !x[1]).length });
  const save = async (c) => { const { id, ...data } = c; await book.put(id, data); draw(); };

  function edit(c) {
    const name = h("input", { class: "input", maxlength: 60, placeholder: "GST 101", value: c?.name || "" }), rule = num({ value: c?.rule || 75 }), total = num({ value: c?.total || "", placeholder: "Not sure" }), went = num({ value: c ? c.went0 || "" : "", placeholder: "0" }), missed = num({ value: c ? c.missed0 || "" : "", placeholder: "0" });
    sheet(c ? "Change this course" : "Add a course", (close) => h("div", { class: "ev-form" }, field("Course", name), h("div", { class: "ev-two" }, field("Attendance needed, %", rule), field("Classes in the semester", total)), h("small", null, "Most schools ask for 75%. Your handbook has the figure for yours. If you know how many classes the course will have, the count is exact."),
      h("div", { class: "ev-two" }, field(c ? "Attended before you started here" : "Attended so far", went), field(c ? "Missed before you started here" : "Missed so far", missed)),
      act("Save", async () => { if (!name.value.trim()) return toast("Type the course first."); const next = { ...(c || { id: crypto.randomUUID(), log: [], made: Date.now() }), name: name.value.trim(), rule: Math.min(100, Math.max(1, whole(rule, 100) || 75)), total: whole(total), went0: whole(went), missed0: whole(missed) }; if (!c) list.push(next); else Object.assign(c, next); await save(c || next); close(); }, { cls: "ev-main" }),
      c ? act("Delete this course", async () => { if (!(await confirmDialog("Delete this course?", `${c.name} and its count will be removed.`, "Delete", true))) return; list = list.filter((x) => x !== c); await book.remove(c.id); draw(); close(); }, { cls: "ghost ev-danger" }) : null), { cls: "ev-sheet" });
  }
  function card(c) {
    const n = counts(c), s = standing({ ...n, total: c.total, rule: c.rule }), held = s.held, risk = s.lost ? "bad" : s.must > 0 && !s.known || (s.known && s.canMiss === 0) || (held && !s.known && s.canMiss === 0) ? "care" : "ok";
    const big = !held && !s.known ? "Not started" : s.lost ? "Below the rule" : s.known ? (s.canMiss ? `Can miss ${s.canMiss} more` : s.left ? "Can't miss any more" : "Finished") : s.must ? `Attend the next ${s.must}` : s.canMiss ? `Can miss ${s.canMiss} now` : "Don't miss the next one";
    const why = !held ? "Tap after your first class." : s.lost ? `Even if you attend all ${times(s.left)} left, you reach ${Math.floor(s.best)}%. See your lecturer or course adviser now.` : s.known ? `${times(s.left)} left. Attend at least ${s.must} of them to keep ${c.rule}%.` : s.must ? `Attend them all and you are back to ${c.rule}%.` : `You stay at ${c.rule}% or more.`;
    const mark = (yes) => act(yes ? "I went" : "I missed", async () => { if (c.total && held >= c.total) return toast(`You've counted all ${c.total} classes. Change the number if there are more.`); const today = c.log.filter((x) => x[0] === localDay()).length; c.log.push([localDay(), yes ? 1 : 0]); await save(c); toast(today ? `Added. That's ${today + 1} today for ${c.name}.` : "Added."); }, { cls: yes ? "" : "soft", ic: yes ? "check" : "x" });
    const dots = [...Array.from({ length: c.went0 || 0 }, () => 1), ...Array.from({ length: c.missed0 || 0 }, () => 0), ...c.log.map((x) => x[1])], show = dots.slice(-60), last = c.log.at(-1);
    return h("article", { class: `cc-card ${risk}` }, h("div", { class: "cc-top" }, h("h2", null, c.name), h("button", { type: "button", class: "icon-btn", "aria-label": `Change ${c.name}`, onclick: () => edit(c) }, icon("edit"))),
      h("p", { class: "cc-big" }, big), h("p", null, why), held ? h("div", { class: "cc-dots", role: "img", "aria-label": `Attended ${n.went}, missed ${n.missed}` }, show.map((x) => h("i", { class: x ? "" : "off" })), c.total ? Array.from({ length: Math.min(60 - show.length, Math.max(0, c.total - held)) }, () => h("i", { class: "next" })) : null) : null,
      held ? h("p", { class: "cc-sum" }, `${n.went} of ${held} attended, ${Math.floor(s.now * 10) / 10}%`) : null, h("div", { class: "ev-row" }, mark(true), mark(false)),
      last ? h("button", { type: "button", class: "ev-link", onclick: async () => { c.log.pop(); await save(c); toast("Taken back."); } }, `Undo: ${last[1] ? "went" : "missed"}, ${day(last[0])}`) : null);
  }
  const box = h("div", { class: "ev-sec" }), foot = whereFoot(book);
  function draw() {
    list.sort((a, b) => a.made - b.made); 
    box.replaceChildren(...(list.length ? list.map(card) : [h("div", { class: "ev-ask" }, h("p", null, "Add a course, then tap once after each class. You'll always know where you stand before exams."))]));
  }
  list = await book.all(); if (!alive) return;
  main.replaceChildren(h("header", { class: "ev-head" }, h("h1", null, "Can I miss this class?"), h("p", null, "Keep count as you go, so attendance never stops you from writing an exam.")), box, act("Add a course", () => edit(null), { cls: "soft", ic: "plus" }), h("p", { class: "ev-note" }, "This is your own count. The lecturer's attendance sheet is what the school uses, so sign it each time."), foot); draw();
  book.sync().then(async (fresh) => { if (!alive) return; if (fresh) list = await book.all(); draw(); }).catch(() => {});
}
