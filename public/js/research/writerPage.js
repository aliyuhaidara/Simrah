// v2.77 The whole-paper writer page: its own tab in a project. It never touches the Write tab or the paper preview;
// "Send to Write" is a button. Engine settings are the researcher's, the administrator sets the ceilings.
import { api } from "../api.js";
import { state } from "../main.js";
import { h, icon, toast, sheet, confirmDialog, mdEl } from "../ui.js";
import { citeText } from "./export.js";
import { makeFile, saveFile, mailFile } from "./exportBar.js";

const label = (t, ...kids) => h("label", { class: "wr-f" }, h("b", null, t), ...kids);
const opt = (v, l, cur) => h("option", { value: v, selected: v === cur }, l);
const statusIc = { done: "check", writing: "bolt", todo: "dot" };
const kb = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

export function writerPage(proj, { reload } = {}) {
  const root = h("div", { class: "wr" });
  let v = null, cat = null, ms = null, timer = null, err = "", busy = false, open = new Set(["what"]);
  const base = `/api/research/projects/${proj.id}/writer`;
  const article = () => !!v?.article;
  const noun = () => (article() ? "article" : "thesis");

  const poll = async () => {
    clearTimeout(timer);
    try { v = await api.get(base); err = ""; } catch (e) { err = e.message; v = v || null; if (/switched off/.test(e.message)) { root.replaceChildren(h("div", { class: "rs-empty" }, h("b", null, "Not available on your account"), h("p", { class: "muted" }, e.message))); return; } }
    if (!cat) { try { cat = await api.get("/api/research/writer/structures"); } catch { cat = { structures: [], levels: [], depths: [], qualities: [], datasets: [] }; } }
    draw();
    if (v?.run?.status === "running" && document.body.contains(root)) timer = setTimeout(poll, 3500);
    else if (ms) ms = null;
  };
  const save = async (patch) => { // settings are saved as they change
    try { v = await api.put(`${base}/settings`, patch); err = ""; } catch (e) { toast(e.message); }
    draw();
  };
  const start = async (extra = {}) => {
    busy = true; draw();
    try { v = await api.post(`${base}/start`, extra); ms = null; toast("Simrah is writing. You can leave this page; it carries on."); timer = setTimeout(poll, 2500); }
    catch (e) { toast(e.message); }
    busy = false; draw();
  };
  const stop = async () => { try { await api.post(`${base}/stop`, {}); toast("Stopping after the part being written."); poll(); } catch (e) { toast(e.message); } };
  const loadMs = async () => { if (!ms) ms = await api.get(`${base}/manuscript`); return ms; };

  /* ---------- reading, editing, rewriting one part ---------- */
  async function readSheet(key) {
    let m; try { m = await loadMs(); } catch (e) { return toast(e.message); }
    const row = m.rows.find((r) => r.key === key); if (!row) return;
    const srcItems = m.sources.map((s) => ({ kind: "source", title: s.title, data: s.data }));
    const style = proj.meta?.citeStyle || "APA7";
    sheet(row.title, (close) => {
      const view = h("div", { class: "wr-read" });
      const ta = h("textarea", { class: "input", rows: 18, "aria-label": "Edit this part" }, row.body);
      const note = h("input", { class: "input", maxlength: 300, placeholder: "Tell Simrah what to change when she rewrites it (optional)" });
      const showView = () => view.replaceChildren(row.key === "references" ? mdEl(m.references.map((r) => `- ${r}`).join("\n") || "*The library is empty.*") : mdEl(citeText(row.body || "*Not written yet.*", srcItems, style)),
        row.review?.length ? h("div", { class: "wr-review" }, h("b", null, "What an examiner might say"), h("ul", null, row.review.map((x) => h("li", null, h("b", null, x.where ? `${x.where}: ` : ""), x.problem, h("br"), h("small", { class: "muted" }, `Fix: ${x.fix}`))))) : null);
      showView();
      const acts = h("div", { class: "rs-acts-row" },
        row.auto === "refs" ? null : h("button", { class: "btn ghost", type: "button", onclick: () => { view.hidden = true; ta.hidden = false; saveB.hidden = false; editB.hidden = true; } }, icon("edit"), "Edit"),
        row.auto === "refs" ? null : h("button", { class: "btn ghost", type: "button", onclick: async () => { close(); await start({ only: [key], instruction: note.value.trim() }); } }, icon("bolt"), "Rewrite this part"),
        h("button", { class: "btn ghost", type: "button", onclick: async () => { try { const r = await api.post(`${base}/send`, { keys: [key] }); toast(r.added ? "Added to Write." : "Replaced in Write."); reload?.(); } catch (e) { toast(e.message); } } }, icon("pen"), "Send to Write"),
        h("button", { class: "btn ghost", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(row.body); toast("Copied."); } catch { toast("Couldn't copy."); } } }, icon("copy"), "Copy"));
      const editB = acts.children[0];
      const saveB = h("button", { class: "btn", type: "button", hidden: true, onclick: async () => { try { await api.put(`${base}/section/${key}`, { body: ta.value }); row.body = ta.value; ms = null; toast("Saved. Your edit is kept when the rest is written again."); close(); poll(); } catch (e) { toast(e.message); } } }, "Save my edit");
      ta.hidden = true;
      return h("div", { class: "stack" }, acts, row.auto === "refs" ? null : note, saveB, view, ta); // the buttons first: a long chapter would push them off a phone screen
    });
  }

  /* ---------- the whole paper: read it, download it ---------- */
  async function fileItems() {
    const m = await loadMs();
    const items = [...m.rows.filter((r) => r.body && r.key !== "references").map((r) => ({ kind: "section", title: r.title, body: r.body, author: "simrah", data: {} })),
      ...m.sources.map((s) => ({ kind: "source", title: s.title, data: s.data, body: "" }))];
    return { m, items };
  }
  async function download(fmt, mail) {
    try {
      const { items } = await fileItems();
      const f = await makeFile(fmt, { title: proj.title, items, project: { title: proj.title, field: proj.field, question: proj.question }, style: proj.meta?.citeStyle || "APA7", user: state.user?.name || "" });
      if (mail) await mailFile(f, proj.title); else await saveFile(f);
    } catch (e) { toast(e.message); }
  }
  async function readAll() {
    let m; try { m = await loadMs(); } catch (e) { return toast(e.message); }
    const srcItems = m.sources.map((s) => ({ kind: "source", title: s.title, data: s.data })), style = proj.meta?.citeStyle || "APA7";
    sheet(`${proj.title}`, () => h("div", { class: "wr-read" }, m.rows.filter((r) => r.body).map((r) => h("section", null, h("h2", null, r.title), mdEl(citeText(r.body, srcItems, style)))),
      h("section", null, h("h2", null, "References"), mdEl(m.references.map((r) => `- ${r}`).join("\n") || "*The library is empty.*"))), { cls: "wr-wide" });
  }
  async function sendAll() {
    const n = v.rows.filter((r) => r.status === "done" && r.words).length;
    if (!(await confirmDialog("Send the written parts to Write?", `${n} parts are added to the Write tab. A part with the same title as one you already have there replaces it, so your other sections are not touched.`, "Send to Write"))) return;
    try { const r = await api.post(`${base}/send`, {}); toast(`${r.added} added, ${r.replaced} replaced in Write.`); reload?.(); } catch (e) { toast(e.message); }
  }

  /* ---------- the settings, as sections that open ---------- */
  const group = (id, title, sub, body) => h("details", { class: "wr-grp", open: open.has(id) || null, ontoggle: (e) => { e.currentTarget.open ? open.add(id) : open.delete(id); } }, h("summary", null, h("b", null, title), h("small", null, sub)), h("div", { class: "wr-grp-b" }, body));
  const S = () => v.settings;
  function settingsUi() {
    const s = S(), lim = v.limits, locked = v.run.status === "running";
    const sel = (name, list, cur, on) => h("select", { class: "input", disabled: locked || null, onchange: (e) => on(e.target.value) }, list.map((x) => opt(x.id ?? x, x.label ?? x, cur)));
    const chk = (t, cur, on, hint) => h("label", { class: "wr-chk" }, h("input", { type: "checkbox", checked: cur || null, disabled: locked || null, onchange: (e) => on(e.target.checked) }), h("span", null, h("b", null, t), hint ? h("small", null, hint) : null));
    const num = (cur, min, max, on) => h("input", { class: "input", type: "number", min, max, value: cur, disabled: locked || null, onchange: (e) => on(Number(e.target.value)) });
    const txt = (cur, ph, on, rows) => rows ? h("textarea", { class: "input", rows, value: cur, placeholder: ph, disabled: locked || null, onchange: (e) => on(e.target.value) }) : h("input", { class: "input", value: cur, placeholder: ph, disabled: locked || null, onchange: (e) => on(e.target.value.trim()) });
    const structs = (cat?.structures || []).filter((x) => (v.kind === "research" ? x.kind === "thesis" : x.kind === "article") || x.id === s.structure);
    const info = (cat?.structures || []).find((x) => x.id === s.structure);
    const isArt = article(), maxD = ["concise", "standard", "thorough", "exhaustive"].indexOf(lim.maxDepth);
    const dsets = cat?.datasets || [];
    const dsel = s.data.dataset || {};
    const front = (k, t, ph) => label(t, txt(s.front[k] || "", ph || "", (x) => save({ front: { [k]: x } })));

    const what = [
      label("Layout", sel("structure", structs, s.structure, (x) => save({ structure: x }))), info ? h("p", { class: "small muted" }, info.about) : null,
      isArt ? null : label("Level", sel("level", cat.levels, s.level, (x) => save({ level: x }))),
      label("How long and deep", sel("depth", (cat.depths || []).filter((d, i) => i <= maxD || state.user?.role === "admin"), s.depth, (x) => save({ depth: x })), h("small", { class: "muted" }, (cat.depths || []).find((d) => d.id === s.depth)?.about || "")),
      isArt ? label("Word limit of the journal (0 = no limit)", num(s.wordLimit, 0, 20000, (x) => save({ wordLimit: x }))) : null,
      isArt ? chk("Include a literature review section", s.includeLit, (x) => save({ includeLit: x }), "Many journals fold this into the Introduction. Switch it off for those.") : null,
      label("Language", sel("language", ["", "English", "Arabic", "French", "Hausa", "Yoruba", "Igbo", "Igala", "Spanish", "Portuguese"].map((x) => ({ id: x, label: x || "My profile language" })), s.language, (x) => save({ language: x }))),
      label("Your own objectives or research questions (optional)", txt(s.objectives, "Leave empty and Simrah drafts them. Paste yours and she keeps them.", (x) => save({ objectives: x }), 3)),
      h("div", { class: "wr-two" }, label("Study area or setting (optional)", txt(s.studyArea || "", "e.g. Kano metropolis; secondary schools in Ibadan", (x) => save({ studyArea: x }))), label("Population and sample (optional)", txt(s.population || "", "e.g. 320 nurses in three teaching hospitals", (x) => save({ population: x })))),
      h("div", { class: "wr-two" }, label("Theory or framework (optional)", txt(s.theory || "", "e.g. Technology Acceptance Model", (x) => save({ theory: x }))), label("Analysis you want (optional)", txt(s.analysis || "", "e.g. regression, chi-square, thematic analysis", (x) => save({ analysis: x })))),
      label("Notes for Simrah (optional)", txt(s.notes, "Anything she should know: your study area, theory, population, supervisor's preferences…", (x) => save({ notes: x }), 3))];

    const styles = v.citeStyles || ["APA7", "Harvard", "IEEE", "MLA", "Chicago", "Vancouver"];
    const styleName = { APA7: "APA 7th edition", Harvard: "Harvard", IEEE: "IEEE (numbered)", MLA: "MLA 9th edition", Chicago: "Chicago (author-date)", Vancouver: "Vancouver (numbered)" };
    const sources = [
      label("Reference style", sel("citeStyle", styles.map((x) => ({ id: x, label: styleName[x] || x })), s.citeStyle || proj.meta?.citeStyle || "APA7", (x) => { proj.meta = { ...(proj.meta || {}), citeStyle: x }; save({ citeStyle: x }); }), h("small", { class: "muted" }, "In-text citations and the reference list use this style in the preview, Write and the Word and PDF files.")),
      label("Where the evidence comes from", sel("mode", [{ id: "library", label: "My library only" }, { id: "library+search", label: "My library, plus real papers found in the literature database" }, ...(lim.allowWeb ? [{ id: "library+search+web", label: "Library, literature database and a web search" }] : [])], s.sources.mode, (x) => save({ sources: { mode: x } }))),
      h("p", { class: "small muted" }, `Your library has ${v.library} papers. Everything Simrah cites comes from it, so every reference is a real paper you can open. Papers she finds are added to your library.`),
      s.sources.mode === "library" ? null : label(`New papers to add (up to ${lim.maxNewSources})`, num(s.sources.maxNew, 0, lim.maxNewSources, (x) => save({ sources: { maxNew: x } }))),
      label("Works to cite in each 600 words", num(s.sources.perSection, 2, 14, (x) => save({ sources: { perSection: x } }))),
      s.sources.mode === "library" ? null : label("Only papers from this year on (0 = any)", num(s.sources.fromYear, 0, 2100, (x) => save({ sources: { fromYear: x } }))),
      s.sources.mode === "library" ? null : chk("Search for Nigerian and African studies too", s.sources.nigeria, (x) => save({ sources: { nigeria: x } }), "Adds Nigeria and Africa to the searches, and asks for local examples."),
      s.sources.mode === "library" ? null : chk("Open-access papers only", s.sources.openOnly, (x) => save({ sources: { openOnly: x } }))];

    const data = [
      h("p", { class: "small muted" }, isArt ? "How the Results section is written." : "How Chapter Four is written."),
      label("Your data", sel("dmode", [{ id: "shell", label: "I have no data yet: write the chapter as a shell with [Insert Table…] placeholders" }, { id: "findings", label: "I have findings: use only what I paste" }, { id: "simulate", label: "Let Simrah simulate the data for my study and analyse it (complete chapter)" }, ...(lim.allowExperiment ? [{ id: "experiment", label: "Run a machine-learning experiment on a public dataset or my CSV" }] : [])], s.data.mode, (x) => save({ data: { mode: x } }))),
      s.data.mode === "simulate" ? h("div", { class: "stack" },
        h("p", { class: "small muted" }, "Simrah designs the dataset your study would collect (its variables, scales, sample and the relationships your hypotheses expect), generates it with a fixed seed and analyses it for real: profile of respondents, descriptive statistics, tests of each hypothesis with p-values, and a model comparison. Every number in the chapter comes from that analysis, and the thesis says the data are simulated, so you know to replace them with your field data before you submit."),
        h("div", { class: "wr-two" }, label("Sample size (0 = Simrah decides)", num(s.data.sampleSize || 0, 0, 1500, (x) => save({ data: { sampleSize: x } }))), v.simulated ? h("p", { class: "small" }, `Current simulated data: ${v.simulated.n} rows, ${v.simulated.variables} variables, outcome “${v.simulated.outcome}”. “Start again” designs new data.`) : null),
        label("What the data should include (optional)", txt(s.data.design || "", "e.g. a 5-point Likert questionnaire on pay, leadership and job satisfaction; age, gender and years of service", (x) => save({ data: { design: x } }), 3))) : null,
      s.data.mode === "findings" ? label("Your findings (tables, test results, quotes, themes)", txt(s.data.findings, "Paste your results exactly as you have them. Simrah writes them up and never adds a number.", (x) => save({ data: { findings: x } }), 8)) : null,
      s.data.mode === "experiment" ? h("div", { class: "stack" },
        label("Dataset", h("select", { class: "input", disabled: locked || null, onchange: (e) => { const d = dsets.find((x) => x.id === e.target.value); save({ data: { dataset: { id: e.target.value, target: d?.target || "", csv: "" } } }); } }, [h("option", { value: "" }, "Choose a free public dataset"), ...dsets.map((d) => opt(d.id, d.title, dsel.id || v.suggested))])),
        h("label", { class: "wr-f" }, h("b", null, "Or your own CSV file"), h("input", { type: "file", accept: ".csv,text/csv,.tsv,.txt", class: "input", onchange: async (e) => { const f = e.target.files[0]; if (!f) return; const t = await f.text(); const cols = t.split(/\r?\n/, 1)[0].split(/[,;\t]/).map((c) => c.replace(/^"|"$/g, "").trim()); const tgt = prompt(`Which column should be predicted?\n${cols.join(", ")}`, cols[cols.length - 1] || ""); if (tgt) save({ data: { dataset: { csv: t, name: f.name, target: tgt.trim(), id: "" } } }); } })),
        dsel.csv ? h("p", { class: "small" }, `Your file: ${dsel.name || "data.csv"} · predicting “${dsel.target}”`) : null) : null];

    const bodyOut = (v.outline || []).filter((o) => o.group === "body" && o.sections?.length);
    const words = [
      h("p", { class: "small muted" }, `Leave a box empty and Simrah uses the length from “How long and deep”. Type a number to set the words for that ${isArt ? "section" : "chapter"}; its sections share them in proportion.`),
      ...bodyOut.map((o) => { const cur = (s.words || {})[o.key] || ""; const auto = o.sections.reduce((n, x) => n + (x.words || 0), 0);
        return label(o.title, h("input", { class: "input", type: "number", min: 0, max: 40000, step: 50, value: cur, placeholder: `${auto} (automatic)`, disabled: locked || null, onchange: (e) => save({ words: { [o.key]: Number(e.target.value) || 0 } }) })); })];
    const steps = [
      chk("Plan the study first", s.steps.brief, (x) => save({ steps: { brief: x } }), "Drafts the aim, objectives, questions, hypotheses and search queries."),
      chk("Find papers", s.steps.harvest, (x) => save({ steps: { harvest: x } })),
      chk("Group the studies into themes", s.steps.themes, (x) => save({ steps: { themes: x } }), "The empirical review is written theme by theme, not paper by paper."),
      chk(isArt ? "Title page and declarations" : "Title page, declaration, certification, acknowledgements, contents and lists", s.steps.front, (x) => save({ steps: { front: x } })),
      chk("Write the abstract last", s.steps.abstract, (x) => save({ steps: { abstract: x } })),
      chk("Examiner's read of every chapter", s.steps.review, (x) => save({ steps: { review: x } }), "Needs “Maximum” quality. Lists what an examiner would raise; it never rewrites your text."),
      chk("Check every citation", s.steps.citecheck, (x) => save({ steps: { citecheck: x } }), "Removes any [S#] that is not in your library and lists papers that were never cited."),
      label("Quality", sel("quality", cat.qualities, s.quality, (x) => save({ quality: x })))];

    const me = [
      isArt ? null : h("p", { class: "small muted" }, "These fill the title page, declaration and certification. Empty ones are left as [blanks] for you."),
      front("author", "Your full name", state.user?.name || ""), isArt ? front("affiliation", "Affiliation") : front("regNo", "Registration or matriculation number"),
      isArt ? front("corresponding", "Corresponding author email") : front("institution", "University"), isArt ? front("orcid", "ORCID iD") : front("faculty", "Faculty"), isArt ? null : front("department", "Department"),
      isArt ? null : front("degree", "Degree", "e.g. Master of Science (M.Sc.) in Public Health"), isArt ? null : front("supervisor", "Supervisor"),
      isArt ? null : h("div", { class: "wr-two" }, front("month", "Month"), front("year", "Year")),
      isArt ? null : label("Dedication", txt(s.front.dedication, "", (x) => save({ front: { dedication: x } }), 2)),
      label("Use of AI tools (for the declaration)", txt(s.front.aiUse, "e.g. Simrah drafted the text; I reviewed and edited every part and take responsibility for it.", (x) => save({ front: { aiUse: x } }), 2)),
      isArt ? h("div", { class: "stack" }, front("ethics", "Ethics approval"), front("funding", "Funding"), front("competing", "Competing interests"), front("dataAvailability", "Data availability")) : null];

    return h("div", { class: "wr-settings" },
      group("what", "What to write", `${(cat.structures.find((x) => x.id === s.structure)?.label || "").split("(")[0]} · ${cat.depths.find((d) => d.id === s.depth)?.label}`, what),
      group("sources", "Sources and references", `${s.citeStyle || proj.meta?.citeStyle || "APA7"} · ${s.sources.mode === "library" ? "library only" : `library + ${s.sources.maxNew} new papers`}`, sources),
      group("data", isArt ? "Results and data" : "Chapter Four and data", { shell: "no data yet (shell)", findings: "your findings", experiment: "experiment", simulate: "simulated by Simrah" }[s.data.mode], data),
      group("words", isArt ? "Words per section" : "Words per chapter", Object.keys(s.words || {}).length ? `${Object.keys(s.words).length} set by you` : "automatic", words),
      group("steps", "Steps and quality", cat.qualities.find((q) => q.id === s.quality)?.label.split(":")[0], steps),
      group("me", isArt ? "Authors and declarations" : "Front pages", "name, school, supervisor", me));
  }

  /* ---------- the page ---------- */
  function draw() {
    if (!v) { root.replaceChildren(h("p", { class: "muted" }, err || "Loading…")); return; }
    const run = v.run, running = run.status === "running", bodyRows = v.rows.length ? v.rows : v.outline.map((o, i) => ({ key: o.key, grp: o.group, ord: i, title: o.title, status: "todo", words: 0, auto: o.auto }));
    const finished = ["done"].includes(run.status), canResume = ["stopped", "paused", "interrupted", "error"].includes(run.status);
    const written = v.rows.some((r) => r.status === "done" && r.words);
    const pct = run.total ? Math.min(100, Math.round((run.done / run.total) * 100)) : 0;
    const eta = `about ${v.estimate} research AI requests · ${kb(v.targetWords)} words`;
    const hero = h("div", { class: "th-card wr-hero" },
      h("div", { class: "th-head" }, h("span", { class: "th-ic" }, icon("bolt")), h("span", null, h("b", null, article() ? "Write my whole article" : "Write my whole thesis"),
        h("small", null, running ? run.stepLabel || "Working…" : finished ? `Written ${run.finished ? new Date(run.finished).toLocaleDateString("en-NG", { day: "numeric", month: "short" }) : ""}. Read it, edit it, then send it to Write when you are happy.` : `Plans the study, finds real papers, writes every ${article() ? "section" : "chapter"} with citations from your library, and checks every citation. ${eta}.`))),
      running ? h("div", { class: "wr-prog" }, h("div", { class: "wr-bar" }, h("i", { style: { width: `${pct}%` } })), h("small", null, `${run.done} of ${run.total} parts · ${run.calls || 0} requests used`), h("ul", { class: "wr-log" }, (run.log || []).slice(-4).map((l) => h("li", null, l)))) : null,
      run.note ? h("p", { class: "small wr-note" }, run.note) : null, run.error ? h("p", { class: "small wr-bad" }, run.error) : null,
      v.callsLeft < 6 && state.user?.role !== "admin" ? h("p", { class: "small wr-note" }, `You have ${v.callsLeft} research AI requests left today. A paper needs about ${v.estimate}; it pauses and can be resumed tomorrow.`) : null,
      h("div", { class: "wr-btns" },
        running ? h("button", { class: "btn", type: "button", onclick: stop }, icon("close"), "Stop") : null,
        !running && canResume ? h("button", { class: "btn", type: "button", disabled: busy || null, onclick: () => start({}) }, icon("bolt"), "Resume") : null,
        !running && !canResume && !finished ? h("button", { class: "btn", type: "button", disabled: busy || null, onclick: () => start({}) }, icon("bolt"), "Start writing") : null,
        !running && (finished || canResume || written) ? h("button", { class: "btn ghost", type: "button", onclick: async () => { if (await confirmDialog("Write everything again?", "Every part is rewritten with the settings below. Parts you edited yourself are kept.", "Write again")) start({ force: true }); } }, "Write again") : null,
        written ? h("button", { class: "btn ghost", type: "button", onclick: readAll }, icon("eye"), "Read it all") : null,
        written ? h("button", { class: "btn ghost", type: "button", onclick: sendAll }, icon("pen"), "Send to Write") : null));

    const dl = written ? h("div", { class: "wr-dl" }, h("b", null, "Download"), ["docx", "pdf", "md", "bib", "ris"].map((f) => h("button", { class: "rs-chip", type: "button", onclick: () => download(f, false) }, { docx: "Word", pdf: "PDF", md: "Markdown", bib: "BibTeX", ris: "RIS" }[f])), h("button", { class: "rs-chip", type: "button", onclick: () => download("docx", true) }, icon("mail"), "Email me the Word file")) : null;

    const rep = run.report || {};
    const report = run.status === "done" && rep.library != null ? h("div", { class: "wr-report" }, h("b", null, "Citation check"),
      h("p", { class: "small" }, `${rep.cited ?? 0} of ${rep.library} papers in your library are cited${rep.added ? ` · ${rep.added} new papers were added to your library` : ""}${rep.removedMarkers ? ` · ${rep.removedMarkers} citations to papers not in the library were removed` : ""}.`),
      rep.uncited?.length ? h("details", null, h("summary", null, `${rep.uncited.length} papers in the library were not cited`), h("ul", { class: "small" }, rep.uncited.map((u) => h("li", null, `[S${u.n}] ${u.title}`)))) : null) : null;

    const grpName = { front: "Front pages", body: article() ? "The article" : "Chapters", back: "End matter" };
    const outline = h("div", { class: "wr-outline" }, ["front", "body", "back"].map((g) => {
      const rs = bodyRows.filter((r) => r.grp === g); if (!rs.length) return null;
      return h("div", { class: "wr-og" }, h("h3", null, grpName[g]), rs.map((r) => {
        const o = v.outline.find((x) => x.key === r.key), now = running && run.step === r.key;
        return h("div", { class: "wr-row " + (r.status === "done" ? "ok" : now || r.status === "writing" ? "now" : "") },
          h("span", { class: "wr-st" }, (r.status === "done" && r.words ? icon("check") : now ? icon("bolt") : h("i", { class: "wr-dot" }))),
          h("button", { type: "button", class: "wr-t", onclick: () => (r.status === "done" || r.words) ? readSheet(r.key) : null, "aria-label": r.title }, h("b", null, r.title), h("small", null, r.status === "done" && !r.words ? "Nothing to list yet. Add papers to your library." : r.status === "done" ? `${kb(r.words)} words${r.edited ? " · edited by you" : ""}${r.review?.length ? ` · ${r.review.length} examiner notes` : ""}` : now ? "writing…" : o?.sections?.length ? `${o.sections.length} sections · about ${kb(o.sections.reduce((n, s) => n + s.words, 0))} words` : o?.auto === "template" ? "filled from your details" : o?.auto === "refs" ? "built from your library" : "")),
          !running && r.status === "done" && r.grp === "body" ? h("button", { class: "rs-chip", type: "button", onclick: () => start({ only: [r.key] }) }, "Rewrite") : null);
      }));
    }));
    root.replaceChildren(hero, report, dl, h("div", { class: "wr-cols" }, h("div", { class: "stack" }, h("h2", { class: "wr-h" }, "Your engine"), settingsUi()), h("div", { class: "stack" }, h("h2", { class: "wr-h" }, "Outline"), outline)));
  }

  poll();
  return root;
}

/** The small card on the Plan tab: leads to the page, and hides itself when the administrator has switched the writer off for this person. */
export function writerPromo(proj, { go }) {
  const box = h("div");
  api.get(`/api/research/projects/${proj.id}/writer`).then((v) => {
    const run = v.run, running = run.status === "running", have = v.rows.some((r) => r.status === "done");
    box.replaceChildren(h("a", { class: "th-card wr-promo", href: `/research/p/${proj.id}/writer`, "data-link": "" },
      h("div", { class: "th-head" }, h("span", { class: "th-ic" }, icon("bolt")), h("span", null, h("b", null, v.article ? "Write my whole article" : "Write my whole thesis"),
        h("small", null, running ? `Working now: ${run.stepLabel || "…"}` : have ? "Open your written paper, change the engine or write it again." : `Set up the engine and let Simrah write the ${v.article ? "article" : "thesis"} with real references.`))), icon("next")));
  }).catch(() => {});
  return box;
}
