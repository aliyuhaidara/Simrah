// A quiz challenge (/c/CODE): five questions on one lesson, sent by a learner to friends. Anyone can play it, no
// account needed; the result invites them to learn the topic with Simrah (with the sender's invitation link).
import { api } from "../api.js";
import { state } from "../main.js";
import { brand, h, icon, toast } from "../ui.js";
import { shareText } from "./share.js";

export async function challenge({ main, setTitle, params }) {
  setTitle("Challenge");
  main.className = "main ch-main";
  const c = await api.get(`/api/challenge/${params.id}`);
  const answers = [];
  let name = "";

  const frame = (...kids) => main.replaceChildren(h("div", { class: "ch" },
    !state.user ? h("div", { class: "ch-brand" }, brand(c.app)) : null,
    ...kids));

  const sendMsg = () => `Can you beat ${c.mine ? "me" : c.from}? ${c.total} quick questions on "${c.title}" on ${c.app}. No account needed:`;

  function intro() {
    const nameBox = !state.user ? h("input", { class: "input", placeholder: "Your first name (optional)", maxlength: 40, autocomplete: "given-name" }) : null;
    const start = h("button", { class: "btn block big", type: "button" }, icon("play"), c.mine ? (c.ownerScore == null ? "Set your score first" : "Play it again") : "Start the challenge");
    start.addEventListener("click", () => { name = nameBox?.value || ""; ask(0); });
    frame(
      h("div", { class: "ch-card" },
        h("div", { class: "ch-emoji" }, "🏆"),
        h("p", { class: "crumb" }, c.mine ? "Your challenge" : `${c.from} challenged you`),
        h("h2", null, c.title),
        h("p", { class: "muted" }, `${c.total} quick questions. Under a minute.`),
        c.ownerScore != null ? h("p", { class: "ch-beat" }, c.mine ? `Your score: ${c.ownerScore}/${c.total}` : `Score to beat: ${c.ownerScore}/${c.total}`) : null,
        nameBox, start,
        c.mine && c.ownerScore != null ? h("button", { class: "btn soft block", type: "button", style: { marginTop: "8px" }, onclick: () => shareText(sendMsg(), c.link, "Send the challenge") }, icon("whatsapp"), "Send it to friends") : null),
      board());
  }

  function board() {
    if (!c.best?.length) return c.plays ? h("p", { class: "center small muted" }, `${c.plays} played so far`) : null;
    return h("div", { class: "ch-board" }, h("b", null, "Top scores"), h("ol", null, c.best.map((b) => h("li", null, h("span", null, b.name), h("b", null, `${b.score}/${c.total}`)))));
  }

  function ask(i) {
    const q = c.questions[i];
    frame(h("div", { class: "ch-card" },
      h("div", { class: "segs" }, c.questions.map((_, k) => h("i", { class: k < i ? "done" : k === i ? "on" : "" }))),
      h("p", { class: "crumb" }, `Question ${i + 1} of ${c.total}`),
      h("h3", { class: "ch-q" }, q.prompt),
      h("div", { class: "ch-opts" }, q.options.map((o, k) => h("button", { class: "ch-opt", type: "button", onclick: () => { answers[i] = k; i + 1 < c.total ? ask(i + 1) : finish(); } }, h("b", null, String.fromCharCode(65 + k)), h("span", null, o))))));
  }

  async function finish() {
    frame(h("div", { class: "ch-card" }, h("div", { class: "typing" }, h("span"), h("span"), h("span"))));
    let r;
    try { r = await api.post(`/api/challenge/${c.id}/play`, { answers, name }); } catch (e) { toast(e.message); return intro(); }
    if (c.mine) c.ownerScore = r.ownerScore;
    const beat = r.ownerScore != null && !c.mine ? (r.score > r.ownerScore ? `You beat ${r.from}! 🎉` : r.score === r.ownerScore ? `A draw with ${r.from}.` : `${r.from} wins this one, ${r.ownerScore}/${r.total}.`) : "";
    const cta = c.mine
      ? h("button", { class: "btn block big", type: "button", onclick: () => shareText(sendMsg(), c.link, "Send the challenge") }, icon("whatsapp"), "Send it to friends")
      : state.user
        ? h("a", { class: "btn block big", href: "/", "data-link": "" }, icon("home"), "Back to my studies")
        : h("a", { class: "btn block big", href: `/join${c.ref ? "?ref=" + c.ref : ""}` }, icon("sparkle"), "Learn this free with Simrah");
    frame(
      h("div", { class: "ch-card" },
        h("div", { class: "ch-score" }, h("b", null, `${r.score}/${r.total}`), h("span", null, r.score === r.total ? "Perfect!" : r.score >= r.total * 0.6 ? "Nice work!" : "Keep going!")),
        beat ? h("p", { class: "ch-beat" }, beat) : null,
        cta,
        !c.mine && !state.user ? h("p", { class: "tiny muted center", style: { marginTop: "8px" } }, `${c.app} turns your notes into simple lessons, quizzes and exam prep. Joining with this link gives you and ${c.from} an extra course upload.`) : null,
        !c.mine ? h("button", { class: "btn ghost block", type: "button", style: { marginTop: "8px" }, onclick: () => shareText(`I scored ${r.score}/${r.total} on "${c.title}". Can you beat me?`, c.link, "Pass it on") }, icon("share"), "Pass it on") : null),
      h("div", { class: "ch-review" }, h("h3", { class: "section-title" }, "The answers"),
        c.questions.map((q, i) => h("div", { class: "card flat ch-ans " + (r.results[i].correct ? "right" : "wrong") },
          h("p", { class: "small", style: { margin: 0 } }, icon(r.results[i].correct ? "check" : "x"), " ", q.prompt),
          h("p", { class: "small", style: { margin: "6px 0 0" } }, h("b", null, "Answer: "), q.options[r.results[i].answer]),
          r.results[i].why ? h("p", { class: "tiny muted", style: { margin: "4px 0 0" } }, r.results[i].why) : null))));
  }

  intro();
}
