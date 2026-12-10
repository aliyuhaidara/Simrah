// Summarise the course: the whole course on one page for a learner with an exam at short notice. The outline comes
// straight from the lessons (instant, no AI); the one-page cram sheet is written once by Simrah and kept.
import { api } from "../api.js";
import { h, icon, mdEl, plural, toast } from "../ui.js";
import { exportButton, heading, mdBlocks, openExport, para } from "../export.js";
import { shareText } from "./share.js";

export async function summary({ main, setTitle, params }) {
  const s = await api.get(`/api/packs/${params.id}/summary`);
  setTitle("Course summary", `/pack/${s.id}`);
  const cramBox = h("div");

  const drawCram = (c) => {
    if (c) {
      cramBox.replaceChildren(h("div", { class: "card sum-cram" },
        h("div", { class: "row between wrap", style: { gap: "8px" } }, h("h3", { style: { margin: 0 } }, icon("bolt"), " One-page cram sheet"),
          h("span", { class: "tiny muted" }, "Written by Simrah from your lessons")),
        mdEl(c.markdown, "prose small"),
        h("div", { class: "row wrap export-row" },
          h("button", { class: "btn small", type: "button", onclick: () => openExport(cramDoc, { only: "pdf" }) }, icon("download"), "Simrah PDF"),
          exportButton(cramDoc, { label: "Word or copy", cls: "btn ghost small" })),
        c.stale ? h("p", { class: "tiny muted" }, "Lessons were added since this was written. ", cramBtn("Write it again")) : null));
      return;
    }
    if (!s.canCram) return cramBox.replaceChildren();
    cramBox.replaceChildren(h("div", { class: "card sum-cram-cta" },
      h("div", { class: "grow" }, h("b", null, "Short on time?"), h("p", { class: "small muted", style: { margin: "4px 0 0" } }, "Simrah can turn the whole course into one page: the must-know ideas, key terms, likely questions and what to revise first tonight.")),
      cramBtn("Make my cram sheet")));
  };
  function cramBtn(label) {
    const b = h("button", { class: "btn small", type: "button" }, icon("sparkle"), label);
    b.addEventListener("click", async () => {
      b.disabled = true;
      b.replaceChildren(icon("sparkle"), "Writing… about a minute");
      try { const r = await api.post(`/api/packs/${s.id}/summary/cram`, {}); s.cram = { markdown: r.markdown, at: r.at, stale: false }; drawCram(s.cram); }
      catch (e) { toast(e.message); b.disabled = false; b.replaceChildren(icon("sparkle"), label); }
    });
    return b;
  }
  // v1.14 the one-page cram sheet, and the whole summary, as Simrah-designed PDFs (or Word, or text to paste).
  const cramDoc = () => ({ title: `${s.title}: one-page summary`, kind: "One-page summary", subtitle: "Written by Simrah from your lessons", onePage: true, blocks: mdBlocks(s.cram.markdown) });
  const summaryDoc = () => ({
    title: s.title,
    kind: "Course summary",
    subtitle: `${plural(s.lessons, "lesson")} · about ${s.minutes} minutes to read`,
    blocks: [
      ...(s.cram ? [heading("One-page summary"), ...mdBlocks(s.cram.markdown), { t: "hr" }] : []),
      heading("Lesson by lesson"),
      ...s.topics.flatMap((t, i) => [
        heading(`${i + 1}. ${t.title}`, 3),
        ...(t.summary ? [para(t.summary)] : []),
        ...t.keyPoints.map((k) => ({ t: "li", ordered: false, n: 1, depth: 0, runs: [{ text: k }] })),
        ...(t.terms.length ? [{ t: "p", runs: t.terms.flatMap((x, j) => [...(j ? [{ br: true }] : []), { text: x.term + ": ", b: true }, { text: x.definition }]) }] : []),
      ]),
    ],
  });
  drawCram(s.cram);

  const plain = () => [`${s.title}: course summary`, ...s.topics.map((t, i) => `${i + 1}. ${t.title}${t.keyPoints.length ? "\n- " + t.keyPoints.join("\n- ") : ""}`)].join("\n\n");
  main.replaceChildren(
    h("div", { class: "sum-head" },
      h("span", { class: "crumb" }, `${plural(s.lessons, "lesson")} · about ${s.minutes} minutes to read`),
      h("h2", { class: "page-title" }, s.title),
      h("p", { class: "lead" }, "The whole course on one page. Read it top to bottom, then quiz yourself on anything that feels shaky."),
      h("div", { class: "row wrap no-print", style: { gap: "8px" } },
        h("a", { class: "btn", href: `/play/exam/${s.id}?count=20`, "data-link": "" }, icon("clock"), "Mock exam"),
        h("button", { class: "btn soft", type: "button", onclick: () => openExport(summaryDoc) }, icon("download"), "Save as PDF or Word"),
        h("button", { class: "btn ghost", type: "button", onclick: () => shareText(plain().slice(0, 3500), "", "Share the summary") }, icon("share"), "Share"))),
    cramBox,
    h("h3", { class: "section-title" }, "Lesson by lesson"),
    h("ol", { class: "sum-list" }, s.topics.map((t) => h("li", { class: "card flat" },
      h("a", { class: "sum-title", href: `/topic/${t.id}`, "data-link": "" }, t.title),
      t.summary ? h("p", { class: "small", style: { margin: "6px 0" } }, t.summary) : null,
      t.keyPoints.length ? h("ul", { class: "small sum-points" }, t.keyPoints.map((k) => h("li", null, k))) : null,
      t.terms.length ? h("p", { class: "tiny muted", style: { margin: "6px 0 0" } }, t.terms.map((x) => `${x.term}: ${x.definition}`).join(" · ")) : null))),
  );
}
