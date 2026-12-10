// v2.30 Gap Finder. The researcher uploads one or more journal papers (or picks them from a project library). Simrah
// reviews each paper (design, findings, strengths, weaknesses, the gaps it leaves), consolidates them, compares them
// with similar published work (OpenAlex, and the web when the administrator allows it), names the gaps still open,
// and builds the research on the strongest one. If nothing similar is published, the gap is open and the research is
// built on it directly. Everything is saved in the project, and each paper's review is kept so it isn't paid for twice.
import { exportBar } from "../research/exportBar.js";
import { api } from "../api.js";
import { go } from "../main.js";
import { h, icon, toast, sheet, mdEl } from "../ui.js";

const clip = (s, n) => (String(s || "").length > n ? String(s || "").slice(0, n - 1) + "…" : String(s || ""));
const GAP_LABEL = { population: "Population", context: "Setting", method: "Method", theory: "Theory", variable: "Variable", time: "Time", measurement: "Measurement", practice: "Practice", evidence: "Evidence" };
const WEAK_LABEL = { design: "Design", sample: "Sample", measures: "Measures", analysis: "Analysis", theory: "Theory", context: "Context", reporting: "Reporting", bias: "Bias", generalisability: "Generalisability" };
const working = (t) => h("div", { class: "rs-working" }, h("span", { class: "rs-dots3" }, h("i"), h("i"), h("i")), t);
const fullText = (it) => String(it.body || "").length > 1500;

export async function researchGaps({ main, setTitle, query }) {
  setTitle("Gap Finder");
  main.className = "main rs-main rg";
  let projects = [];
  try { projects = (await api.get("/api/research/projects")).projects || []; } catch (e) { main.replaceChildren(h("p", { class: "rs-ai-err" }, e.message)); return; }
  let projId = query?.get("p") && projects.some((p) => p.id === query.get("p")) ? query.get("p") : projects[0]?.id || "new";
  let library = [], past = [];
  const uploads = []; // { name, title, text }
  const chosen = new Set();

  const wrap = h("div", { class: "rg-wrap" });
  main.replaceChildren(wrap);

  const intro = h("section", { class: "rg-intro" },
    h("div", { class: "rg-steps" }, ...[["upload", "Add papers", "Upload journal papers or pick them from your library"], ["eye", "Simrah reviews each", "Design, findings, weaknesses and the gaps each one leaves"], ["search", "Compared with published work", "Similar studies are found and reviewed too"], ["target", "Your research, built on the gap", "A sharper question, objectives and method"]]
      .map(([ic, t, s], i) => h("div", { class: "rg-step" }, h("span", { class: "rg-step-n" }, String(i + 1)), h("span", { class: "rg-step-ic" }, icon(ic)), h("b", null, t), h("small", null, s)))));

  const projSel = h("select", { class: "input", "aria-label": "Project" }, ...projects.map((p) => h("option", { value: p.id, selected: p.id === projId }, clip(p.title, 70))), h("option", { value: "new", selected: projId === "new" }, "+ A new project for this analysis"));
  const libBox = h("div", { class: "rg-lib" }), upBox = h("div", { class: "rg-ups" }), pastBox = h("div", { class: "rg-past" });
  const addToLib = h("input", { type: "checkbox", checked: true }), compare = h("input", { type: "checkbox", checked: true });
  const run = h("button", { class: "btn big rg-run", type: "button" }, icon("sparkle"), "Find the gaps");
  const progress = h("div", { class: "rg-progress", "aria-live": "polite" }), result = h("div", { class: "rg-result" });

  const pick = h("input", { type: "file", multiple: true, hidden: true, accept: ".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" });
  const drop = h("button", { type: "button", class: "rs-drop rg-drop" }, icon("upload"), h("b", null, "Upload journal papers"), h("small", null, "PDF or Word, one or many. They are read on this device; only the text is sent."));
  drop.addEventListener("click", () => pick.click());
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); readFiles([...e.dataTransfer.files]); });
  pick.addEventListener("change", () => { readFiles([...pick.files]); pick.value = ""; });

  async function readFiles(files) {
    const { readFileText } = await import("../research/fileText.js");
    for (const f of files.slice(0, 15)) {
      const row = h("div", { class: "rg-up" }, working(`Reading ${f.name}…`)); upBox.append(row);
      try {
        const r = await readFileText(f);
        const lines = r.text.split("\n").map((l) => l.replace(/^#+\s*/, "").trim()).filter(Boolean);
        const title = (r.title && r.title.length > 8 ? r.title : lines.find((l) => l.length > 15 && l.length < 260 && !/^(journal|vol|volume|issn|doi|received|accepted|copyright|http|www\.|original article|research article)/i.test(l))) || f.name.replace(/\.[a-z0-9]+$/i, "");
        if (r.text.trim().length < 300) throw new Error("there is almost no text in it (a scanned PDF?). Upload the Word file or a text PDF.");
        uploads.push({ name: f.name, title, text: r.text });
      } catch (e) { toast(`${f.name}: ${e.message}`); }
      row.remove();
    }
    drawUploads();
  }
  function drawUploads() {
    upBox.replaceChildren(...uploads.map((u, i) => h("div", { class: "rg-up" }, h("span", { class: "rg-up-ic" }, icon("file")), h("span", { class: "grow" }, h("b", null, clip(u.title, 110)), h("small", null, `${u.name} · ${u.text.split(/\s+/).length.toLocaleString("en-NG")} words`)),
      h("button", { class: "rs-icon-btn sm", type: "button", "aria-label": `Remove ${u.name}`, onclick: () => { uploads.splice(i, 1); drawUploads(); } }, icon("close")))));
    count();
  }
  const count = () => { const n = uploads.length + chosen.size; run.disabled = !n; run.replaceChildren(icon("sparkle"), n ? `Find the gaps in ${n} paper${n === 1 ? "" : "s"}` : "Add at least one paper"); };

  async function loadProject() {
    library = []; past = []; chosen.clear();
    if (projId !== "new") {
      try { const d = await api.get(`/api/research/projects/${projId}`); library = (d.items || []).filter((i) => i.kind === "source"); past = (d.items || []).filter((i) => i.kind === "review" && i.data?.gapAnalysis).reverse(); }
      catch (e) { toast(e.message); }
    }
    libBox.replaceChildren(...(library.length ? [h("p", { class: "small muted" }, "Or pick papers already in this project's library. Papers uploaded with their full text give the deepest review; ones with only an abstract get a lighter one."),
      h("div", { class: "rg-lib-list" }, ...library.map((it, i) => { const cb = h("input", { type: "checkbox" }); cb.addEventListener("change", () => { if (cb.checked) chosen.add(it.id); else chosen.delete(it.id); count(); });
        return h("label", { class: "rg-lib-row" + (fullText(it) ? "" : " thin") }, cb, h("span", { class: "rs-sn" }, `S${i + 1}`), h("span", { class: "grow" }, h("b", null, clip(it.title, 120)), h("small", null, [it.data?.authors?.slice(0, 2).join(", "), it.data?.year, fullText(it) ? "full text" : "abstract only", it.data?.gapReview ? "already reviewed" : ""].filter(Boolean).join(" · "))));
      }))] : [h("p", { class: "small muted" }, projId === "new" ? "A new project is made for this analysis, and the papers you upload go into its library." : "This project's library is empty. Upload papers above.")]));
    pastBox.replaceChildren(...(past.length ? [h("h3", null, "Earlier gap analyses in this project"), ...past.slice(0, 6).map((it) => h("button", { type: "button", class: "rs-act-row2", onclick: () => showResult({ id: it.id, title: it.title, text: it.body, ...(it.data || {}) }) }, h("span", { class: "rs-act-ic" }, icon("target")), h("span", { class: "rs-act-t" }, h("b", null, it.title), h("small", null, new Date(it.created_at).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" }))), h("span", { class: "rs-go" }, icon("next"))))] : []));
    count();
  }
  projSel.addEventListener("change", () => { projId = projSel.value; result.replaceChildren(); loadProject(); });

  run.addEventListener("click", async () => {
    const n = uploads.length + chosen.size; if (!n) return;
    run.disabled = true; result.replaceChildren();
    const rows = [];
    const row = (label) => { const r = { el: h("div", { class: "rg-prow" }, h("span", { class: "rg-pst" }, h("span", { class: "rs-dots3" }, h("i"), h("i"), h("i"))), h("span", { class: "grow" }, h("b", null, clip(label, 100)), h("small", null, "Waiting…"))) }; rows.push(r); progress.append(r.el); return r; };
    const set = (r, state, msg) => { r.el.className = "rg-prow " + state; r.el.firstChild.replaceChildren(icon(state === "done" ? "check" : state === "bad" ? "close" : "sparkle")); r.el.querySelector("small").textContent = msg; };
    progress.replaceChildren(h("h3", null, "Working on it"));
    try {
      if (projId === "new") {
        const p = await api.post("/api/research/projects", { title: `Gap analysis · ${new Date().toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}`, stage: "literature", meta: { kind: "research" } });
        projId = p.id; projects.unshift(p); projSel.prepend(h("option", { value: p.id, selected: true }, clip(p.title, 70)));
      }
      const targets = [...[...chosen].map((id) => ({ itemId: id, label: library.find((x) => x.id === id)?.title || "Library paper" })), ...uploads.map((u) => ({ upload: u, label: u.title }))];
      for (const t of targets) t.row = row(t.label);
      const analyses = [];
      for (const t of targets) {
        set(t.row, "busy", t.upload && addToLib.checked ? "Adding to your library…" : "Simrah is reading and reviewing it…");
        try {
          let body = t.itemId ? { itemId: t.itemId } : { title: t.upload.title, text: t.upload.text.slice(0, 2_400_000) };
          if (t.upload && addToLib.checked) {
            try { const up = await api.post(`/api/research/projects/${projId}/library/upload`, { fileName: t.upload.name, title: t.upload.title, text: t.upload.text.slice(0, 2_300_000) }); body = { itemId: up.id }; }
            catch (e) { if (!/already/i.test(e.message)) throw e; }
            set(t.row, "busy", "Simrah is reading and reviewing it…");
          }
          const r = await api.post(`/api/research/projects/${projId}/gaps/paper`, body);
          analyses.push(r.analysis);
          set(t.row, "done", `${r.cached ? "Reviewed before · " : ""}${r.analysis.weaknesses.length} weaknesses · ${r.analysis.gaps.length} gaps`);
        } catch (e) { set(t.row, "bad", e.message); }
      }
      if (!analyses.length) throw new Error("No paper could be reviewed. Check the messages above and try again.");
      const syn = row(compare.checked ? "Comparing with similar published research and building your study" : "Consolidating the gaps and building your study");
      set(syn, "busy", compare.checked ? "Searching the literature, then Simrah compares… (about a minute)" : "Simrah is consolidating… (about a minute)");
      const r = await api.post(`/api/research/projects/${projId}/gaps/synthesise`, { analyses, compare: compare.checked });
      set(syn, "done", r.external?.length ? `${r.external.length} similar works compared` : "Done");
      uploads.length = 0; drawUploads();
      await loadProject();
      showResult(r);
    } catch (e) { for (const r of rows) if (r.el.classList.contains("busy")) set(r, "bad", "Stopped"); progress.append(h("p", { class: "rs-ai-err" }, e.message)); }
    finally { count(); }
  });

  function showResult(r) {
    const plan = r.plan || null, papers = r.papers || [], external = r.external || [];
    const proj = () => `/research/p/${projId}`;
    const act = (ic, label, fn, cls = "btn soft small") => { const b = h("button", { class: cls, type: "button" }, icon(ic), label); b.addEventListener("click", async () => { b.disabled = true; try { await fn(b); } catch (e) { toast(e.message); } finally { b.disabled = false; } }); return b; };
    const useQ = plan?.question ? act("target", "Use this as my research question", async () => { await api.patch(`/api/research/projects/${projId}`, { question: plan.question, ...(plan.title ? { title: plan.title.slice(0, 200) } : {}) }); toast("Your project now has this title and question."); }, "btn small") : null;
    const build = act("bolt", "Build my whole research on this", async () => {
      const out = await aiSheet("Your research, built on the gap", "enhance", { context: r.text, nosave: true }, "Simrah is rebuilding your research plan on the gap…");
      void out;
    }, "btn small");
    const proposal = act("file", "Draft my full proposal", async () => { await aiSheet("Research proposal", "proposal", { context: `Use this gap analysis as the basis:\n${String(r.text).slice(0, 7000)}`, nosave: true }, "Simrah is drafting your proposal… (a minute or two)", "Research proposal"); });
    const ask = act("sparkle", "Ask about these papers", async () => { go(`${proj()}/library?ask=1`); });
    const dl = exportBar({ title: r.title || "Gap analysis", text: r.text, compact: true });
    const badge = plan ? h("div", { class: "rg-verdict" + (plan.similarExists ? " found" : " open") }, icon(plan.similarExists ? "layers" : "target"),
      h("span", null, h("b", null, plan.similarExists ? "Similar work already exists" : "No closely similar work was found"), h("small", null, plan.similarExists ? "Simrah reviewed it too and found the gaps still open. Your research is built on those." : "The gap is open. Simrah built your research directly on it."))) : null;
    const top = plan?.topGaps?.length ? h("div", { class: "rg-top" }, ...plan.topGaps.map((g, i) => h("article", { class: "rg-gap" }, h("span", { class: "rg-gap-n" }, String(i + 1)), h("div", null, h("b", null, g.gap), g.why ? h("small", null, g.why) : null)))) : null;
    const planCard = plan?.question ? h("section", { class: "rg-plan" }, h("small", null, "Your research, built on the gap"), plan.title ? h("h3", null, plan.title) : null, h("p", { class: "rg-q" }, plan.question),
      plan.objectives?.length ? h("ol", null, ...plan.objectives.map((o) => h("li", null, o))) : null, plan.design ? h("p", { class: "small" }, h("b", null, "Design: "), plan.design) : null, h("div", { class: "rs-acts-row" }, useQ, build, proposal)) : h("div", { class: "rs-acts-row" }, build, proposal);
    const paperCards = papers.length ? h("section", null, h("h3", null, `Each paper, reviewed · ${papers.length}`), ...papers.map((a, i) => h("details", { class: "rg-paper" },
      h("summary", null, h("span", { class: "rs-sn" }, `P${i + 1}`), h("span", { class: "grow" }, h("b", null, clip(a.title, 140)), h("small", null, [a.authors && clip(a.authors, 60), a.year, a.design && clip(a.design, 60)].filter(Boolean).join(" · "))), h("span", { class: "rg-counts" }, `${a.weaknesses.length} weak · ${a.gaps.length} gaps`)),
      a.aim ? h("p", null, h("b", null, "Aim: "), a.aim) : null, a.sample ? h("p", { class: "small" }, h("b", null, "Sample: "), a.sample, a.setting ? ` · ${a.setting}` : "") : null,
      a.keyFindings.length ? h("div", { class: "rg-blk" }, h("b", null, "Key findings"), h("ul", null, ...a.keyFindings.map((x) => h("li", null, x)))) : null,
      a.strengths.length ? h("div", { class: "rg-blk good" }, h("b", null, "Strengths"), h("ul", null, ...a.strengths.map((x) => h("li", null, x)))) : null,
      a.weaknesses.length ? h("div", { class: "rg-blk warn" }, h("b", null, "Weaknesses"), h("ul", null, ...a.weaknesses.map((w) => h("li", null, h("span", { class: "rg-tag" }, WEAK_LABEL[w.type] || w.type), w.detail)))) : null,
      a.gaps.length ? h("div", { class: "rg-blk gap" }, h("b", null, "Gaps it leaves"), h("ul", null, ...a.gaps.map((g) => h("li", null, h("span", { class: "rg-tag" }, GAP_LABEL[g.type] || g.type), g.gap, g.evidence ? h("small", null, ` (${g.evidence})`) : null)))) : null,
      a.futureWork.length ? h("div", { class: "rg-blk" }, h("b", null, "The authors' own suggestions"), h("ul", null, ...a.futureWork.map((x) => h("li", null, x)))) : null))) : null;
    const extCards = external.length ? h("section", null, h("h3", null, `Similar published work Simrah compared · ${external.length}`), h("p", { class: "small muted" }, "Found in OpenAlex. Add the ones you will cite to your library."), ...external.map((w, i) => {
      const add = act("plus", "Add to library", async (b) => { const it = await api.post(`/api/research/projects/${projId}/items`, { kind: "source", title: w.title, body: [w.abstract, w.authors?.join(", "), w.year].filter(Boolean).join("\n"), data: w }); b.replaceChildren(icon("check"), it.duplicate ? `In library · S${it.number}` : "Added"); b.disabled = true; setTimeout(() => (b.disabled = true)); });
      return h("article", { class: "rs-work" }, h("b", null, `E${i + 1}. ${w.title}`), h("small", null, [w.authors?.slice(0, 2).join(", "), w.year, w.venue, w.cited ? `${w.cited} citations` : ""].filter(Boolean).join(" · ")), w.abstract ? h("p", { class: "rs-work-abs" }, clip(w.abstract, 240)) : null,
        h("div", { class: "rs-acts-row" }, add, w.doi ? h("a", { class: "btn ghost small", href: `https://doi.org/${w.doi}`, target: "_blank", rel: "noopener" }, icon("eye"), "Open") : null));
    }), ...(r.webSources?.length || r.sources?.length ? [h("div", { class: "rs-sources" }, h("b", null, "Web sources"), ...(r.webSources || r.sources).map((x) => h("a", { class: "rs-src", href: x.url, target: "_blank", rel: "noopener" }, x.title || x.url)))] : [])) : null;
    result.replaceChildren(h("div", { class: "rg-res" }, h("div", { class: "rg-res-head" }, h("h2", null, r.title || "Gap analysis"), h("div", { class: "rs-acts-row" }, ask, dl, h("a", { class: "btn ghost small", href: proj(), "data-link": "" }, icon("folder"), "Open the project"))),
      badge, top, planCard, h("section", { class: "rg-report" }, h("h3", null, "The full report"), mdEl(r.text || "")), paperCards, extCards,
      h("p", { class: "small muted" }, "Saved in your project as a review. Check every claim against the papers before you cite it.")));
    result.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /** Runs a research tool on the project and shows the answer, with Save to Write / Save as note. */
  async function aiSheet(title, task, body, waitText, sectionTitle = null) {
    return sheet(title, (close) => {
      const out = h("div", { class: "rs-compose-out" }, working(waitText));
      api.post(`/api/research/projects/${projId}/ai`, { task, ...body }).then((r) => {
        const save = (kind) => async (e) => { e.currentTarget.disabled = true; try { await api.post(`/api/research/projects/${projId}/items`, { kind, title: sectionTitle || title, body: r.text, author: "simrah" }); toast(kind === "section" ? "Saved to Write." : "Saved to your notes."); close(); if (kind === "section") go(`/research/p/${projId}/write`); } catch (er) { toast(er.message); e.currentTarget.disabled = false; } };
        out.replaceChildren(mdEl(r.text), h("div", { class: "rs-acts-row" }, h("button", { class: "btn small", type: "button", onclick: save("section") }, icon("pen"), "Save to Write"), h("button", { class: "btn soft small", type: "button", onclick: save("note") }, icon("check"), "Save as note")));
      }).catch((e) => out.replaceChildren(h("p", { class: "rs-ai-err" }, e.message)));
      return h("div", { class: "stack" }, out);
    });
  }

  wrap.append(intro,
    h("section", { class: "rs-card2 rg-card" }, h("h3", null, "1. Which project is this for?"), projSel, h("p", { class: "small muted" }, "The papers, the review and the new research plan are saved in this project.")),
    h("section", { class: "rs-card2 rg-card" }, h("h3", null, "2. The papers"), pick, drop, upBox, libBox,
      h("label", { class: "rs-check" }, addToLib, h("span", null, "Add the uploaded papers to the project library (so you can cite them and ask Simrah about them)")),
      h("label", { class: "rs-check" }, compare, h("span", null, "Compare with similar published research (finds and reviews similar studies too)"))),
    run, progress, result, pastBox);
  await loadProject();
}
