import { api } from "../api.js";
import { state } from "../main.js";
import { online } from "../offline.js";
import { h, icon, mdEl, toast } from "../ui.js";
import { askCompanion } from "../companion.js";
import { answerTools, heading, mdBlocks, para } from "../export.js";

/*
 * v1.15 Ask my notes: questions answered only from the learner's own courses, with the course and lesson behind
 * every point, and a plain "your notes don't cover this" (with a way to ask Simrah anyway) when they don't.
 */
export async function notes({ main, setTitle, query }) {
  setTitle("Ask my notes", "/library");
  main.className = "main";
  const d = await api.get("/api/notes");
  const who = state.config.assistantName;
  if (!d.courses.length) {
    main.replaceChildren(h("div", { class: "card empty" }, icon("search"), h("h3", null, "Ask my notes"),
      h("p", { class: "muted" }, `Once you have a finished course, ask anything and ${who} answers only from your own notes, showing the lesson each point came from.`),
      h("a", { class: "btn", href: "/new", "data-link": "" }, icon("plus"), "Add a course")));
    return;
  }
  const scope = h("select", { class: "input", "aria-label": "Which notes" },
    h("option", { value: "" }, `All my courses (${d.courses.length})`),
    d.courses.map((c) => h("option", { value: c.id, selected: query.get("pack") === c.id }, c.title)));
  const box = h("textarea", { class: "input", rows: 3, maxlength: 500, placeholder: "e.g. What is the difference between a debit and a credit?" });
  const ask = h("button", { class: "btn big block", type: "submit" }, icon("search"), "Search my notes");
  const out = h("div");

  const sourcesEl = (sources) => (sources?.length ? h("div", { class: "card notes-src" }, h("h3", { class: "section-title" }, "From your notes"),
    ...sources.map((s) => h("a", { class: "notes-cite", href: `/topic/${s.topicId}`, "data-link": "" },
      h("span", { class: "notes-n" }, String(s.n)),
      h("span", { class: "grow" }, h("b", null, s.title), s.course ? h("small", { class: "muted", style: { display: "block" } }, s.course) : null, s.quote ? h("small", { class: "notes-q" }, `“${s.quote}”`) : null),
      icon("next")))) : null);
  const answerEl = (q, r) => (r.found
    ? h("div", { class: "stack" }, h("div", { class: "card" }, h("p", { class: "fc-eyebrow" }, q), mdEl(r.content),
      answerTools(() => ({ title: q, kind: "Ask my notes", blocks: [...mdBlocks(r.content), ...(r.sources?.length ? [heading("From your notes", 3), ...r.sources.map((s) => para(`[${s.n}] ${s.course ? `${s.course} › ` : ""}${s.title}${s.quote ? `: “${s.quote}”` : ""}`))] : [])] }))), sourcesEl(r.sources))
    : h("div", { class: "card notes-miss" }, h("p", { class: "fc-eyebrow" }, q),
      h("p", null, h("b", null, "Your notes don't cover this. "), `${who} searched ${scope.value ? "this course" : "all your courses"} and found nothing that answers it.`),
      h("div", { class: "row wrap", style: { gap: "8px" } },
        h("button", { class: "btn soft small", type: "button", onclick: () => askCompanion(q) }, icon("chat"), `Ask ${who} anyway`),
        scope.value ? h("button", { class: "btn ghost small", type: "button", onclick: () => { scope.value = ""; run(q); } }, "Search all my courses") : null)));

  const run = async (q) => {
    if (q.trim().length < 3) return toast("Type your question.");
    if (!online()) return toast("You're offline. Ask my notes needs a connection.");
    ask.disabled = true;
    out.replaceChildren(h("div", { class: "card center future-wait" }, h("i", { class: "boot-mark" }), h("p", { class: "muted" }, `${who} is searching your notes…`)));
    try { out.replaceChildren(answerEl(q, await api.post("/api/notes", { question: q, packId: scope.value || null }))); } catch (e) { out.replaceChildren(); toast(e.message, "error"); }
    ask.disabled = false;
  };
  const form = h("form", { class: "card stack" },
    h("p", { class: "small muted", style: { margin: 0 } }, `${who} answers only from your own courses, and shows the lesson behind every point. Nothing is made up: if your notes don't say it, she tells you.`),
    h("label", { class: "field" }, h("span", null, "Search in"), scope),
    h("label", { class: "field" }, h("span", null, "Your question"), box),
    ask);
  form.addEventListener("submit", (e) => { e.preventDefault(); run(box.value); });

  main.replaceChildren(
    h("h2", { class: "page-title" }, "Ask my notes"),
    form, out,
    d.recent.length ? h("section", null, h("div", { class: "row between" }, h("h3", { class: "section-title" }, "Recent questions"), h("a", { class: "btn ghost small", href: "/history?kind=notes", "data-link": "" }, icon("history"), "Manage / delete")),
      ...d.recent.map((r) => h("details", { class: "card notes-recent" }, h("summary", null, h("b", null, r.question)), answerEl(r.question, { ...r, content: r.answer })))) : null);
  if (query.get("q")) { box.value = query.get("q"); run(box.value); }
}
