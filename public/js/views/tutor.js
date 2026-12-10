import { api } from "../api.js";
import { confirmDialog, h, icon, mdEl } from "../ui.js";
import { answerTools, chatBlocks, exportButton } from "../export.js";

export async function tutor({ main, setTitle, params, query }) {
  const [pack, hist] = await Promise.all([api.get(`/api/packs/${params.id}`), api.get(`/api/packs/${params.id}/tutor`)]);
  setTitle("Tutor · " + pack.title, `/pack/${params.id}`);
  const chat = h("div", { class: "chat" });
  const input = h("input", { class: "input", placeholder: "Ask anything about this course…", maxlength: 1000, "aria-label": "Your question" });
  const suggestedQuestion = query?.get("q") || "";
  if (suggestedQuestion) input.value = suggestedQuestion.slice(0, 1000);
  const send = h("button", { class: "btn", type: "submit", "aria-label": "Send" }, icon("next"));
  const form = h("form", null, input, send);

  // v1.14 every answer can be copied or saved as a Simrah PDF or Word file, and so can the whole conversation.
  const history = hist.messages.map((m) => ({ role: m.role, content: m.content }));
  const bubble = (m, question = null) =>
    h("div", { class: "msg " + m.role },
      m.role === "assistant" ? mdEl(m.content) : m.content,
      m.citations?.length ? h("div", { class: "cites" }, m.citations.map((c) => h("a", { href: `/topic/${c.topicId}`, "data-link": "" }, (c.n ? `[${c.n}] ` : "") + c.title))) : null,
      m.role === "assistant" && m.content ? answerTools(() => ({
        title: question ? (question.length > 80 ? question.slice(0, 78).trimEnd() + "…" : question) : `Tutor · ${pack.title}`,
        kind: `Tutor · ${pack.title}`,
        blocks: chatBlocks([...(question ? [{ role: "user", content: question }] : []), { role: "assistant", content: m.content }]),
      })) : null);

  const suggestions = [
    "Explain the most important idea in this course simply",
    `Where would I actually use ${pack.topics[0]?.title || "this"} in real life?`,
    `What's the difference between ${pack.topics[0]?.title || "the first two topics"} and ${pack.topics[1]?.title || "the next one"}?`,
    "Quiz me with a scenario, not a definition",
    "What do my notes leave out that I should know?",
    "I'm confused — where should I start?",
  ];
  const intro = h("div", { class: "card tint" },
    h("b", null, hist.ai ? "Your tutor and study partner" : "Search your material"),
    h("p", { class: "small muted", style: { margin: "4px 0 10px" } }, hist.ai
      ? "I answer from your own course material, add background it leaves out (clearly marked), and ask you a question back so you actually use the idea."
      : "Ask a question and I'll show you the passages in your material that answer it."),
    h("div", { class: "explain-chips" }, (hist.ai ? suggestions : pack.topics.slice(0, 3).map((t) => `What does my material say about ${t.title}?`)).map((s) => {
      const c = h("button", { class: "chip" }, s);
      c.addEventListener("click", () => ask(s));
      return c;
    })));

  async function ask(q) {
    q = q.trim();
    if (!q) return;
    intro.remove();
    chat.append(bubble({ role: "user", content: q }));
    const typing = h("div", { class: "msg assistant" }, h("span", { class: "typing" }, h("span"), h("span"), h("span")));
    chat.append(typing);
    input.value = "";
    send.disabled = true;
    typing.scrollIntoView({ behavior: "smooth", block: "end" });
    try {
      const r = await api.post(`/api/packs/${params.id}/tutor`, { question: q });
      typing.replaceWith(bubble(r, q));
      history.push({ role: "user", content: q }, { role: "assistant", content: r.content });
    } catch (e) {
      typing.replaceWith(h("div", { class: "msg assistant" }, h("span", { style: { color: "var(--bad)" } }, e.message)));
    } finally {
      send.disabled = false;
      input.focus();
      chat.lastChild.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }
  form.addEventListener("submit", (e) => { e.preventDefault(); ask(input.value); });

  const clear = h("button", { class: "btn ghost small" }, "Clear chat");
  clear.addEventListener("click", async () => {
    if (await confirmDialog("Clear this conversation?", "Your questions and answers for this course will be deleted.", "Clear")) {
      await api.del(`/api/packs/${params.id}/tutor`);
      history.length = 0;
      chat.replaceChildren(intro);
    }
  });
  main.replaceChildren(
    h("div", { class: "row between" }, h("h2", { class: "page-title" }, "Ask the tutor"),
      h("div", { class: "row", style: { gap: "6px" } }, exportButton(() => ({ title: `${pack.title}: my tutor chat`, kind: "Course tutor", blocks: chatBlocks(history) }), { label: "Save chat", cls: "btn ghost small" }), hist.messages.length ? clear : null)),
    suggestedQuestion ? h("p", { class: "notice info small tutor-context-note" }, "Simrah has prepared a practical question for this course. Review it, then tap Send when you’re ready.") : null,
    chat,
    h("div", { class: "composer" }, form));
  if (hist.messages.length) hist.messages.forEach((m, i) => chat.append(bubble(m, hist.messages[i - 1]?.role === "user" ? hist.messages[i - 1].content : null)));
  else chat.append(intro);
  chat.lastChild?.scrollIntoView({ block: "end" });
}
