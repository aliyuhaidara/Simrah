import { api } from "../api.js";
import { state } from "../main.js";
import { localReview, online } from "../offline.js";
import { bar, confetti, h, icon, mdInline, plural } from "../ui.js";

const fmtInterval = (days) => (days < 1 ? "10 min" : days < 1.5 ? "1 day" : days < 30 ? `${Math.round(days)} days` : days < 365 ? `${Math.round(days / 30)} mo` : "1 yr");

export async function review({ main, setTitle, query, onCleanup }) {
  setTitle("Review");
  const packId = query.get("pack");
  // With no connection, the cards come from the courses saved on this device and the grades are sent later.
  const data = online()
    ? await api.get("/api/review" + (packId ? `?packId=${packId}` : ""), { noOffline: true }).catch((e) => { if (e.status !== 0) throw e; return localReview(packId); })
    : await localReview(packId);
  let cards = data.cards;
  let i = 0, done = 0, earned = 0;
  state.dueBadge = 0; // v2.47 no flashcard badge

  if (!cards.length) {
    main.replaceChildren(h("div", { class: "card flat empty" }, icon("cards"), h("h3", null, "All caught up!"),
      h("p", { class: "muted" }, "No cards are due right now. Cards appear here after you learn a lesson, and come back just before you'd forget them."),
      h("a", { class: "btn soft", href: "/library", "data-link": "" }, "Learn a new lesson")));
    return;
  }

  const progress = bar(0);
  const counter = h("span", { class: "small muted" });
  const stage = h("div");
  main.replaceChildren(
    h("div", { class: "row between" }, h("h2", { class: "page-title" }, "Flashcards"), counter),
    progress,
    h("p", { class: "muted small" }, "Try to recall the answer before you flip. Be honest — it makes the schedule work for you."),
    stage);

  const show = () => {
    if (i >= cards.length) {
      confetti();
      state.dueBadge = 0;
      stage.replaceChildren(h("div", { class: "celebrate" }, h("div", { class: "trophy" }, icon("cards")), h("h2", null, "Review done!"),
        h("p", { class: "muted" }, `${plural(done, "card")} reviewed. ${data.offline ? "Saved on your phone — it syncs when you're back online." : "See you tomorrow!"}`),
        h("a", { class: "btn", href: "/study", "data-link": "", style: { marginTop: "12px" } }, "Back to the study plan")));
      return;
    }
    const c = cards[i];
    counter.textContent = `${i + 1} / ${cards.length}`;
    progress.firstChild.style.width = (i / cards.length) * 100 + "%";
    const flash = h("div", { class: "flash", tabindex: "0", role: "button", "aria-label": "Flip card" },
      h("div", { class: "flash-face front" }, h("small", null, c.isNew ? `New · ${c.topic}` : c.topic), mdInline(c.front)),
      h("div", { class: "flash-face back" }, h("small", null, "Answer"), mdInline(c.back)));
    const grades = h("div", { class: "grades", hidden: true },
      [["again", "Again", 0], ["hard", "Hard", 1], ["good", "Good", 2], ["easy", "Easy", 3]].map(([g, label]) => {
        const b = h("button", { class: `g-${g}` }, label, h("span", null, hint(c, g)));
        b.addEventListener("click", () => grade(c, g));
        return b;
      }));
    const flipBtn = h("button", { class: "btn block big", style: { marginTop: "18px" } }, "Show answer");
    const flip = () => {
      flash.classList.add("flipped");
      flipBtn.hidden = true;
      grades.hidden = false;
    };
    flash.addEventListener("click", flip);
    flipBtn.addEventListener("click", flip);
    stage.replaceChildren(h("div", { class: "flash-wrap" }, flash), flipBtn, grades);
  };

  function hint(c, g) {
    // Rough preview of the next interval (the server computes the real one).
    const reps = c.isNew ? 0 : 1;
    return { again: "10 min", hard: fmtInterval(reps ? 2 : 1), good: fmtInterval(reps ? 4 : 1), easy: fmtInterval(reps ? 7 : 3) }[g];
  }

  async function grade(c, g) {
    stage.querySelectorAll(".grades button").forEach((b) => (b.disabled = true));
    try {
      const r = await api.post(`/api/cards/${c.id}/grade`, { grade: g });
      earned += r.xp || 0;
      done++;
      if (g === "again") cards.push({ ...c, isNew: false }); // see it again this session
    } catch { /* keep going */ }
    i++;
    show();
  }

  const onKey = (e) => {
    if (e.key === " " || e.key === "Enter") {
      const f = stage.querySelector(".flash");
      if (f && !f.classList.contains("flipped")) { e.preventDefault(); f.click(); }
    }
    const idx = ["1", "2", "3", "4"].indexOf(e.key);
    if (idx >= 0) stage.querySelectorAll(".grades:not([hidden]) button")[idx]?.click();
  };
  document.addEventListener("keydown", onKey);
  onCleanup(() => document.removeEventListener("keydown", onKey));
  show();
}
