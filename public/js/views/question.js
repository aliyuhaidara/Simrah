import { h, icon, mdEl, mdInline } from "../ui.js";

const KEYS = ["A", "B", "C", "D", "E"];
export const WRITTEN = ["short", "scenario", "essay"];
const KIND = { short: ["Short answer", "pencil"], scenario: ["Scenario", "briefcase"], essay: ["Essay", "paper"], fill: ["Fill in the blank", "pencil"] };
const GUIDE = { short: "One to three sentences.", scenario: "Say what you would do and why — a short paragraph.", essay: "Plan it, then write a structured answer. Aim for the marking points an examiner would look for." };
const words = (s) => (s.trim().match(/\S+/g) || []).length;

/** Where a past question came from: an uploaded paper, or practice modelled on papers found online. */
export function originTag(q) {
  if (!q.origin) return null;
  const label = q.origin === "past" ? `Past question${q.year ? " · " + q.year : ""}` : `Past-paper style${q.year ? " · " + q.year : ""}`;
  return h("span", { class: "q-origin", title: q.basis || "" }, icon("paper"), label, q.basis && q.origin === "web" ? h("em", null, ` · ${q.basis}`) : null);
}

/** Marks, what was earned, what was missed and the model answer for a written question. */
export function writtenFeedback(r, { heading = true } = {}) {
  const pct = r.marks ? r.awarded / r.marks : 0;
  return h("div", { class: "feedback written " + (pct >= 0.5 ? "good" : "bad"), role: "status" },
    // Without the AI (offline, or the AI is busy) the mark only counts which marking points the answer mentions,
    // so it is called what it is: a rough mark.
    heading ? h("div", { class: "marks-row" }, h("b", { class: "marks" }, `${r.awarded} / ${r.marks}`),
      r.aiMarked === false
        ? h("span", null, "Rough mark")
        : h("span", null, pct >= 0.8 ? "Strong answer" : pct >= 0.5 ? "Good — a few marks left on the table" : r.awarded ? "Partly there" : "Not yet — see what the examiner wants"),
      r.aiMarked === false ? h("small", null, "counts the marking points your answer mentions — compare it with the model answer") : null) : null,
    r.feedback ? h("p", { class: "fb-text" }, r.feedback) : null,
    r.got?.length ? h("div", { class: "fb-list ok" }, h("b", null, "You earned marks for"), h("ul", null, r.got.map((x) => h("li", null, icon("check"), mdInline(x))))) : null,
    r.missed?.length ? h("div", { class: "fb-list no" }, h("b", null, "To gain more marks"), h("ul", null, r.missed.map((x) => h("li", null, icon("plus"), mdInline(x))))) : null,
    r.correctText ? h("details", { class: "model" }, h("summary", null, "See a model answer"), mdEl(r.correctText, "prose small"),
      r.points?.length ? h("div", { class: "fb-list" }, h("b", null, "Marking points"), h("ul", null, r.points.map((x) => h("li", null, icon("target"), mdInline(x))))) : null) : null,
    r.explanation && r.explanation !== r.correctText ? mdEl(r.explanation, "prose small") : null);
}

/**
 * Renders a question. `submit(answer)` must return {correct, correctAnswer, correctText, explanation, source}
 * (plus {awarded, marks, got, missed, feedback} for written answers) or null (exam mode: no feedback).
 * Calls onDone(result) after answering.
 */
export function questionView(q, { submit, onDone, given = null, examMode = false }) {
  const wrap = h("div", { class: "question q-" + q.type });
  const tag = KIND[q.type];
  wrap.append(
    tag || q.origin ? h("div", { class: "q-tags" }, tag ? h("span", { class: "q-kind" }, icon(tag[1]), tag[0], q.marks ? ` · ${q.marks} mark${q.marks === 1 ? "" : "s"}` : "") : null, originTag(q)) : null,
    h("div", { class: "q-prompt" }, mdInline(q.prompt)));
  let answered = false;

  const showFeedback = (r, chosen) => {
    if (!r) return;
    if (WRITTEN.includes(q.type)) return wrap.append(writtenFeedback(r));
    const opts = wrap.querySelectorAll(".option");
    opts.forEach((o, i) => {
      o.disabled = true;
      if (String(i) === String(r.correctAnswer)) o.classList.add("right");
      else if (String(i) === String(chosen)) o.classList.add("wrong");
    });
    const praise = ["Nice!", "Correct!", "Exactly right!", "Well done!", "You got it!"];
    wrap.append(h("div", { class: "feedback " + (r.correct ? "good" : "bad"), role: "status" },
      h("h4", null, r.correct ? praise[Math.floor(Math.random() * praise.length)] : q.type === "fill" ? `Answer: ${r.correctText}` : "Not quite"),
      r.explanation ? mdEl(r.explanation, "prose small") : null,
      r.source && r.source !== r.explanation ? h("p", { class: "src" }, "From your material: “", r.source.length > 300 ? r.source.slice(0, 300) + "…" : r.source, "”") : null));
  };

  const answer = async (value, btn) => {
    if (answered && !examMode) return;
    answered = true;
    if (examMode) {
      wrap.querySelectorAll(".option").forEach((o) => o.classList.toggle("picked", o === btn));
      await submit(value);
      onDone?.(null, value);
      return;
    }
    wrap.querySelectorAll(".option").forEach((o) => (o.disabled = true));
    btn?.classList.add("picked");
    try {
      const r = await submit(value);
      showFeedback(r, value);
      onDone?.(r, value);
    } catch (e) {
      answered = false;
      wrap.querySelectorAll(".option, .q-write textarea, .q-write button, form input, form button").forEach((o) => (o.disabled = false));
      btn?.classList.remove("picked");
      wrap.querySelector(".marking")?.remove();
      wrap.append(h("p", { class: "form-error" }, e.message));
    }
  };

  if (WRITTEN.includes(q.type)) {
    // Written answers: typed in the learner's own words, then marked against the marking points.
    const text = h("textarea", { class: "input", rows: q.type === "short" ? 3 : q.type === "scenario" ? 6 : 9, maxlength: 6000, placeholder: "Write your answer here…", "aria-label": "Your answer" }, given ?? "");
    const count = h("span", { class: "tiny muted" }, "");
    const btn = h("button", { class: "btn", type: "button" }, examMode ? "Save answer" : "Mark my answer");
    const saved = h("span", { class: "tiny saved-note", hidden: true }, icon("check"), "Saved");
    const drawCount = () => (count.textContent = `${words(text.value)} word${words(text.value) === 1 ? "" : "s"}`);
    text.addEventListener("input", () => { drawCount(); saved.hidden = true; });
    drawCount();
    btn.addEventListener("click", async () => {
      wrap.querySelector(".form-error")?.remove();
      if (words(text.value) < 2) return text.focus();
      if (examMode) {
        await answer(text.value.trim());
        saved.hidden = false;
        return;
      }
      text.disabled = btn.disabled = true;
      wrap.append(h("div", { class: "marking" }, h("div", { class: "typing" }, h("span"), h("span"), h("span")), h("span", null, "Marking your answer…")));
      await answer(text.value.trim());
      wrap.querySelector(".marking")?.remove();
    });
    // In a mock exam, moving on without pressing Save still keeps what was typed.
    if (examMode) text.addEventListener("blur", () => { if (words(text.value) >= 2 && text.value.trim() !== (given ?? "")) { given = text.value.trim(); answer(given).then(() => (saved.hidden = false)); } });
    wrap.append(h("div", { class: "q-write" }, h("p", { class: "muted small", style: { margin: "0 0 8px" } }, GUIDE[q.type]), text, h("div", { class: "row between", style: { marginTop: "8px" } }, h("span", { class: "row", style: { gap: "10px" } }, count, saved), btn)));
  } else if (q.type === "fill") {
    const input = h("input", { class: "input", placeholder: "Type your answer", autocomplete: "off", autocapitalize: "off", spellcheck: "false", value: given ?? "" });
    const form = h("form", { class: "row" }, input, h("button", { class: "btn", type: "submit" }, examMode ? "Save" : "Check"));
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!input.value.trim()) return input.focus();
      if (!examMode) { input.disabled = true; form.querySelector("button").disabled = true; }
      answer(input.value.trim());
    });
    wrap.append(form);
    setTimeout(() => input.focus(), 50);
  } else {
    const options = q.options || [];
    wrap.append(h("div", { class: "options", role: "group", "aria-label": "Answer options" },
      options.map((o, i) => {
        const b = h("button", { class: "option" + (String(given) === String(i) ? " picked" : ""), "data-i": i }, h("span", { class: "key" }, q.type === "tf" ? (i === 0 ? icon("check") : icon("x")) : KEYS[i]), mdInline(o));
        b.addEventListener("click", () => answer(String(i), b));
        return b;
      })));
  }
  // Keyboard: A–D or 1–4 to answer.
  wrap.keyHandler = (e) => {
    if (q.type === "fill" || WRITTEN.includes(q.type) || ["INPUT", "TEXTAREA"].includes(e.target.tagName)) return;
    const idx = "abcde".indexOf(e.key.toLowerCase()) >= 0 ? "abcde".indexOf(e.key.toLowerCase()) : "12345".indexOf(e.key);
    const btn = wrap.querySelectorAll(".option")[idx];
    if (btn && !btn.disabled) btn.click();
  };
  return wrap;
}
