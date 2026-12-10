import { api } from "../api.js";
import { columns, fmtMinutes, meters, minutesCeil, percentLine, stat } from "../charts.js";
import { isPro } from "../main.js";
import { MASTERY_LABEL, bar, companionFace, h, icon, plural } from "../ui.js";

const companionNote = (n) => h("div", { class: "row", style: { gap: "12px", alignItems: "center" } }, companionFace(44),
  h("p", { class: "small", style: { margin: 0 } }, n.enough ? "Keep studying: nothing stands out yet, which usually means you're doing well." : `Answer ${Math.max(1, 12 - (n.answered || 0))} more questions and I'll start telling you how you learn best: the time of day your brain works best, what you're forgetting, and where you lose marks.`));
const weekLabel = (day) => new Date(day + "T12:00").toLocaleDateString(undefined, { day: "numeric", month: "short" });

export async function progress({ main, setTitle }) {
  const pro = isPro();
  setTitle(pro ? "Insights" : "Progress");
  const [d, packs, ins, noticed] = await Promise.all([api.get("/api/dashboard"), api.get("/api/packs"), api.get("/api/insights"), api.get("/api/noticed").catch(() => ({ items: [], enough: false }))]);
  const max = Math.max(1, ...d.heat.map((x) => x.xp));
  const level = (xp) => (xp === 0 ? "" : xp < max * 0.25 ? "l1" : xp < max * 0.5 ? "l2" : xp < max * 0.8 ? "l3" : "l4");
  // Pad so columns start on Monday.
  const firstDow = (new Date(d.heat[0].day + "T12:00").getDay() + 6) % 7;
  const cells = [...Array(firstDow).fill(null), ...d.heat];
  const activeDays = d.heat.filter((x) => x.xp > 0).length;
  const packDetail = await Promise.all(packs.filter((p) => p.topicCount).map((p) => api.get(`/api/packs/${p.id}`)));
  const t = ins.totals;
  const weeks = ins.weeks.map((w) => ({ label: weekLabel(w.week), long: `Week of ${weekLabel(w.week)}`, ...w }));
  const anyAnswers = weeks.some((w) => w.answered);

  main.className = "main wide";
  main.replaceChildren(
    h("div", { class: "row between wrap" },
      h("h2", { class: "page-title" }, pro ? "Performance insights" : "Your progress"),
      h("div", { class: "row wrap", style: { gap: "8px" } },
        h("a", { class: "btn soft small", href: "/mistakes", "data-link": "" }, icon("refresh"), "Mistake notebook"),
        h("a", { class: "btn soft small", href: "/record", "data-link": "" }, icon("paper"), pro ? "Study record (CPD log)" : "Study record"))),

    // Headline numbers first: the answer to "how am I doing?" is a number, not a chart.
    h("div", { class: "stat-row" },
      stat("Study time this week", fmtMinutes(t.weekMinutes), t.targetMinutes ? `of your ${fmtMinutes(t.targetMinutes)} target` : "active time in lessons and questions"),
      stat("Accuracy, last 8 weeks", t.accuracy == null ? "–" : t.accuracy + "%", t.accuracy == null ? "answer some questions to see this" : "share of marks earned"),
      stat("Lessons completed", String(t.lessons), `${plural(t.answered, "question")} answered`),
      stat("Active days", String(activeDays), "in the last 12 weeks")),

    // v1.13: what Simrah has noticed about how this learner studies, in plain sentences.
    h("h3", { class: "section-title" }, "What Simrah has noticed", h("small", null, "from your last 90 days")),
    noticed.items.length
      ? h("div", { class: "noticed" }, noticed.items.map((n) => h("div", { class: `card noticed-item n-${n.key}` },
        h("span", { class: "noticed-ic" }, icon(n.icon)),
        h("div", { class: "grow" }, h("b", null, n.title), h("p", null, n.text), n.action ? h("a", { class: "btn soft small", href: n.action.href, "data-link": "" }, n.action.label) : null))))
      : h("div", { class: "card flat noticed-empty" }, companionNote(noticed)),

    h("div", { class: "grid two viz-pair" },
      columns("Study time each week", "Minutes of active study, last 8 weeks", weeks.map((w) => ({ label: w.label, long: w.long, value: w.minutes })), { fmt: fmtMinutes, unit: "Study time", ceil: minutesCeil }),
      anyAnswers
        ? percentLine("Accuracy each week", "Share of marks earned on the questions you answered", weeks.map((w) => ({ label: w.label, long: w.long, value: w.accuracy, note: plural(w.answered, "question") })))
        : h("div", { class: "card flat empty" }, icon("trend"), h("h3", null, "Accuracy trend"), h("p", { class: "muted" }, "Answer a few questions and your week-by-week accuracy appears here."))),

    anyAnswers ? h("div", { class: "grid two viz-pair" },
      meters("By kind of thinking", "Recalling a fact is easier than applying it — the gap shows where to practise", ins.byDifficulty.map((x) => ({ label: x.label, value: x.accuracy, note: plural(x.answered, "question") }))),
      meters("By kind of question", "Tap-to-answer, fill in the blank and written answers", [...ins.byType, ...(ins.past?.answered ? [ins.past] : [])].map((x) => ({ label: x.label, value: x.accuracy, note: plural(x.answered, "question") })))) : null,

    ins.weakest.length ? h("h3", { class: "section-title" }, "Where you're losing marks", h("small", null, "lowest accuracy first")) : null,
    ins.weakest.length ? h("div", { class: "card weak-list" }, ins.weakest.map((w) =>
      h("div", { class: "weak-row" },
        h("div", { class: "grow", style: { minWidth: 0 } }, h("b", null, w.title), h("small", null, `${w.course} · ${plural(w.attempts, "answer")}`)),
        h("span", { class: "weak-pct" }, w.accuracy + "%"),
        h("a", { class: "btn soft small", href: `/play/quiz/${w.packId}?topic=${w.topicId}&count=8`, "data-link": "" }, "Drill")))) : null,

    h("h3", { class: "section-title" }, pro ? "Exam readiness by course" : "Mastery by course"),
    packDetail.length ? packDetail.map((p) => {
      const counts = { new: 0, learning: 0, familiar: 0, mastered: 0 };
      for (const x of p.topics) counts[x.mastery.level]++;
      const total = p.topics.length || 1;
      const c = ins.courses.find((x) => x.id === p.id);
      return h("a", { class: "card course-ready", href: `/pack/${p.id}`, "data-link": "" },
        h("div", { class: "row between" }, h("b", null, p.title), h("span", { class: "small muted" }, c?.daysLeft != null ? `${plural(c.daysLeft, "day")} to exam` : "")),
        h("div", { class: "cr-nums" },
          h("span", null, h("b", null, `${p.progress}%`), " ready"),
          h("span", null, h("b", null, `${c?.covered ?? 0}%`), " lessons covered"),
          h("span", null, h("b", null, c?.accuracy == null ? "–" : c.accuracy + "%"), " accuracy")),
        h("div", { class: "mbar", style: { margin: "10px 0 8px" } }, ["mastered", "familiar", "learning", "new"].map((l) => h("i", { class: `m-${l}`, style: { width: (counts[l] / total) * 100 + "%" } }))),
        h("div", { class: "legend" }, ["mastered", "familiar", "learning", "new"].map((l) => h("span", { class: `m-${l}` }, `${MASTERY_LABEL[l]} ${counts[l]}`))));
    }) : h("p", { class: "muted" }, "Upload a course to start tracking mastery."),

    h("h3", { class: "section-title" }, "Study calendar", h("small", null, "last 12 weeks")),
    h("div", { class: "card" }, h("div", { class: "heat", role: "img", "aria-label": `${activeDays} active days in the last 12 weeks` },
      cells.map((c) => (c ? h("i", { class: level(c.xp), title: `${c.day}: ${c.xp ? "studied" : "no study"}` }) : h("i", { style: { visibility: "hidden" } }))))),
    d.recentQuizzes.length ? h("h3", { class: "section-title" }, "Recent quizzes") : null,
    d.recentQuizzes.length ? h("div", { class: "card" }, d.recentQuizzes.map((q) =>
      h("div", { style: { marginBottom: "10px" } }, h("div", { class: "row between small" }, h("span", null, `${{ quiz: "Quiz", speed: "Speed round", exam: "Mock exam" }[q.mode]} · ${q.title}`), h("b", null, `${q.score}/${q.total}`)), bar(q.total ? (q.score / q.total) * 100 : 0, q.score / q.total >= 0.7 ? "good" : "accent")))) : null,
    h("p", { class: "tiny muted", style: { marginTop: "18px" } }, icon("shield"), " Readiness rises as you finish lessons and answer questions correctly over time. Study time counts active minutes in lessons, quizzes and flashcards."),
  );
}
