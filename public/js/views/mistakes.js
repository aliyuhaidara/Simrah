import { api } from "../api.js";
import { h, icon, scene, mdEl, plural, toast } from "../ui.js";

/*
 * v1.13 Mistake notebook: every question the learner got wrong and hasn't got right since, with their answer next to
 * the right one, Simrah's reason for the slip on request, and a repair drill per course. A question leaves the
 * notebook the moment it is answered right.
 */
const TYPE_TIPS = {
  concept: "Go back to the lesson before drilling: the idea itself needs another look.",
  misread: "Slow down on the question: underline what it actually asks before you answer.",
  confused: "Make a two-column note of the ideas you mix up and how they differ.",
  memory: "Flashcards every day will fix most of these.",
  careless: "Check your answer once before you move on.",
  guess: "When you're unsure, rule out the wrong options first.",
};

export async function mistakes({ main, setTitle, query }) {
  const pack = query.get("pack");
  const d = await api.get(`/api/mistakes${pack ? `?packId=${encodeURIComponent(pack)}` : ""}`);
  setTitle("Mistake notebook", pack ? `/pack/${pack}` : "/progress");
  main.className = "main";

  const noteEl = (n) => h("div", { class: "mk-note" },
    h("span", { class: `mk-type t-${n.type}` }, n.label),
    n.why ? h("p", null, n.why) : null,
    n.fix ? h("p", null, h("b", null, "Next time: "), n.fix) : null,
    n.hook ? h("p", { class: "mk-hook" }, icon("bulb"), " ", n.hook) : null);

  const item = (m) => {
    const why = d.ai && !m.note ? h("button", { class: "btn soft small", type: "button" }, icon("sparkle"), "Why did I get it wrong?") : null;
    const slot = h("div", null, m.note ? noteEl(m.note) : null);
    why?.addEventListener("click", async () => {
      why.disabled = true;
      why.replaceChildren(h("i", { class: "boot-mark small" }), " Simrah is looking…");
      try {
        slot.replaceChildren(noteEl(await api.post(`/api/mistakes/${m.questionId}/why`, {})));
        why.remove();
      } catch (e) {
        toast(e.message, "error");
        why.disabled = false;
        why.replaceChildren(icon("sparkle"), "Why did I get it wrong?");
      }
    });
    return h("div", { class: "card mk-item" },
      h("small", { class: "muted" }, `${m.packTitle} · ${m.topicTitle}`),
      h("p", { class: "mk-q" }, m.prompt),
      m.given ? h("p", { class: "mk-given" }, icon("x"), h("span", null, h("b", null, "You said: "), m.given)) : null,
      h("p", { class: "mk-right" }, icon("check"), h("span", null, h("b", null, "Right answer: "), m.correct)),
      m.explanation ? h("details", { class: "small" }, h("summary", null, "Explanation"), mdEl(m.explanation, "prose small")) : null,
      slot,
      h("div", { class: "row wrap", style: { gap: "8px", marginTop: "8px" } }, why,
        h("a", { class: "btn ghost small", href: `/topic/${m.topicId}`, "data-link": "" }, icon("book"), "The lesson")));
  };

  main.replaceChildren(
    h("h2", { class: "page-title" }, "Mistake notebook"),
    h("p", { class: "muted" }, "Every question you got wrong and haven't fixed yet. Get it right in a repair drill and it leaves the notebook."),
    h("div", { class: "stat-row" },
      h("div", { class: "stat" }, h("b", null, String(d.open)), h("span", null, "to fix")),
      h("div", { class: "stat" }, h("b", null, String(d.fixed)), h("span", null, "fixed so far"))),
    d.pattern ? h("div", { class: "notice info mk-pattern" }, icon("bulb"),
      h("span", null, h("b", null, `Your usual slip: ${d.pattern.label.toLowerCase()}`), ` (${d.pattern.n} of the ${d.pattern.of} mistakes Simrah looked at). ${TYPE_TIPS[d.pattern.type] || ""}`)) : null,
    d.byPack.length ? h("div", { class: "mk-drills" }, d.byPack.map((g) =>
      h("a", { class: "card mk-drill", href: `/play/quiz/${g.packId}?qs=${g.questionIds.join(",")}`, "data-link": "" },
        h("div", { class: "grow" }, h("b", null, g.title), h("small", { class: "muted" }, plural(g.n, "mistake"))),
        h("span", { class: "btn small" }, icon("refresh"), g.questionIds.length < g.n ? `Fix ${g.questionIds.length} now` : "Repair drill")))) : null,
    d.items.length
      ? h("div", { class: "mk-list" }, d.items.map(item))
      : h("div", { class: "empty" }, scene("done"), h("h3", null, d.fixed ? "Nothing left to fix" : "No mistakes yet"),
        h("p", { class: "muted" }, d.fixed ? `You've fixed all ${plural(d.fixed, "mistake")}. Keep practising and any new ones will appear here.` : "Questions you get wrong in quizzes and mock exams will appear here, so you can fix them.")),
  );
}
