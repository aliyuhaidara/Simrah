// v2.85 Anchor papers on screen: the three recent journal articles Simrah chose for a Master's or PhD study, shown
// highlighted on the Plan page, at the top of the Library and on the Whole paper tab; the same flag marks them in the
// library list. The choice itself is made on the server (src/researchAnchors.js).
import { api } from "../api.js";
import { h, icon, toast } from "../ui.js";

const GRAD = /master|m\.?sc\b|mba\b|m\.?ed\b|m\.?phil|ph\.?d|doctor/i;
export const isGradProject = (proj) => GRAD.test(String(proj?.level || ""));
/** The library entries flagged as anchors, rank 1 to 3. */
export const anchorItems = (items) => items.filter((i) => i.kind === "source" && i.data?.anchor).sort((a, b) => a.data.anchor.rank - b.data.anchor.rank);
const DAY = 86_400_000;
const tried = (id) => Number(localStorage.getItem(`anchors-${id}`) || 0);

function ensureStyle() { if (!document.getElementById("apps-style")) document.head.append(h("link", { id: "apps-style", rel: "stylesheet", href: "/css/apps.css?v=2.95.0" })); }

/**
 * The card. `ctx` = { proj, items (array, current), reload(), redraw() }.
 * With nothing chosen yet, Simrah chooses by herself the first time the project is opened (once a day at most).
 */
export function anchorCard(ctx, { compact = false } = {}) {
  const { proj } = ctx;
  if (!isGradProject(proj)) return null;
  ensureStyle();
  const box = h("section", { class: `rs-anchors${compact ? " compact" : ""}`, "aria-label": "Anchor papers" });
  let busy = false;
  const choose = async (again) => {
    if (busy) return; busy = true; localStorage.setItem(`anchors-${proj.id}`, String(Date.now())); paint();
    try { await api.post(`/api/research/projects/${proj.id}/anchors`, { again: !!again }, { quiet: !again }); await ctx.reload(); busy = false; ctx.redraw?.(); if (again) toast("New anchor papers chosen."); }
    catch (e) { busy = false; paint(e.message); if (again) toast(e.message); }
  };
  function paint(err = "") {
    const a = anchorItems(ctx.items());
    const num = (it) => ctx.items().filter((i) => i.kind === "source").findIndex((x) => x.id === it.id) + 1;
    const head = h("div", { class: "rs-anchors-h" }, h("span", { class: "rs-anchors-star" }, icon("award")),
      h("span", { class: "grow" }, h("b", null, "Anchor papers"), h("small", null, "Three recent journal articles (last 3 years) your study is built around")));
    if (busy) { box.replaceChildren(head, h("div", { class: "rs-working" }, h("span", { class: "rs-dots3" }, h("i"), h("i"), h("i")), "Simrah is reading recent journals and choosing the three best for your study…")); return; }
    if (!a.length) {
      box.replaceChildren(head, h("p", { class: "small muted" }, err || "Simrah picks the three best journal articles from the last three years for your topic. They are kept in your library, marked as anchors, and cited throughout your work."),
        h("button", { class: "btn small", type: "button", onclick: () => choose(false) }, icon("sparkle"), "Choose my 3 anchor papers"));
      return;
    }
    box.replaceChildren(head, h("ol", { class: "rs-anchor-list" }, a.map((it) => h("li", { class: "rs-anchor" },
      h("span", { class: "rs-anchor-rank", "aria-label": `Anchor ${it.data.anchor.rank}` }, String(it.data.anchor.rank)),
      h("div", { class: "grow" },
        h("b", null, it.title),
        h("small", null, [(it.data.authors || []).slice(0, 2).join(", ") + ((it.data.authors || []).length > 2 ? " et al." : ""), it.data.year, it.data.venue].filter(Boolean).join(" · ")),
        h("span", { class: "rs-anchor-role" }, it.data.anchor.role || "Anchor paper"),
        compact ? null : h("p", { class: "small" }, it.data.anchor.why || ""),
        h("span", { class: "rs-anchor-acts" }, h("i", { class: "rs-anchor-s" }, `S${num(it)}`), it.data.doi ? h("a", { class: "small", href: `https://doi.org/${it.data.doi}`, target: "_blank", rel: "noopener" }, "Open paper") : null))))),
      err ? h("p", { class: "rs-ai-err small" }, err) : null,
      h("button", { class: "btn ghost small", type: "button", onclick: () => choose(true) }, icon("refresh"), "Choose again"));
  }
  paint();
  if (!anchorItems(ctx.items()).length && ctx.items().length >= 0 && (proj.title || proj.question) && Date.now() - tried(proj.id) > DAY) setTimeout(() => { if (box.isConnected) choose(false); }, 400);
  return box;
}
