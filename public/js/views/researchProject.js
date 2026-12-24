// v2.18.2 Research project workspace: Plan, Library, Write (a real editor), Analyse and Simrah (chat + tools), with export.
import { api } from "../api.js";
import { go, state } from "../main.js";
import { h, icon, toast, sheet, confirmDialog, mdEl } from "../ui.js";
import { buildExport, download, fileSafe, printHtml, citeText, reference } from "../research/export.js";
import { PAPER_SLOTS, RESOURCE_SHELVES, slotOf, slotLabel, inPaper, resourceShelves, splitByHeadings, headings } from "../research/sections.js";
import { mdToHtml, htmlToMd } from "../research/editor.js";
import { summarise } from "../research/stats.js";
import { exportBar, mailFile, makeFile } from "../research/exportBar.js";
import { cleanPaper, cleanBody, describeReport } from "../research/cleanPaper.js";
import { layoutSheet, bars } from "../research/layout.js";
import { isPlain, hasCover } from "../research/layoutModel.js";
import { writerPage, writerPromo } from "../research/writerPage.js";
import { anchorCard, anchorItems } from "../research/anchors.js";

const clip = (s, n) => (String(s || "").length > n ? String(s || "").slice(0, n - 1) + "…" : String(s || ""));
const words = (t) => String(t || "").split(/\s+/).filter(Boolean).length;
/** v2.41.3 a section's opening words for its card: headings, table rules, list marks and emphasis removed. */
const plainPreview = (md) => String(md || "").split("\n").map((l) => l.trim()).filter((l) => l && !/^\|?\s*:?-{3,}/.test(l))
  .map((l) => (/^\|.*\|$/.test(l) ? l.replace(/^\||\|$/g, "").split("|").map((c) => c.trim()).filter(Boolean).join(" · ") : l))
  .join(" ").replace(/^#{1,6}\s+|(\s)#{1,6}\s+/g, "$1").replace(/(\*\*|__|\*|_|`)(.+?)\1/g, "$2").replace(/^\s*([-*+]|\d+[.)])\s+/gm, "").replace(/\[(S?\d+)\]/g, "[$1]").replace(/\s+/g, " ").trim();
const ago = (at) => { const m = Math.round((Date.now() - new Date(at)) / 60000); return isNaN(m) ? "" : m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(at).toLocaleDateString("en-NG", { day: "numeric", month: "short" }); };
let STAGES = [["idea", "Idea"], ["proposal", "Proposal"], ["literature", "Literature"], ["data", "Data"], ["analysis", "Analysis"], ["writing", "Writing"], ["revision", "Revision"], ["done", "Done"]];
const BASE_STAGES = STAGES;
// v2.77 a journal article or other publication has its own stages, sections and tools
const ARTICLE_STAGES = [["idea", "Idea"], ["proposal", "Study design"], ["literature", "Literature"], ["data", "Data"], ["analysis", "Analysis"], ["writing", "Drafting"], ["revision", "Check and revise"], ["done", "Submit and review"]];
const ARTICLE_TEMPLATES = ["Abstract", "Introduction", "Methods", "Results", "Discussion", "Conclusion", "Declarations"];
const ARTICLE_SKELETON = ["Abstract", "Introduction", "Methods", "Results", "Discussion", "Conclusion", "Declarations"];
// v2.78.6 the rest of a real thesis or article, one tap from "Other".
const THESIS_MORE = ["Title page and front pages", "Theoretical framework", "Recommendations", "Limitations", "Declarations", "References", "Appendices"];
const ARTICLE_MORE = ["Keywords", "Highlights", "Limitations", "Acknowledgements", "References", "Appendices"];
const TEMPLATES = ["Introduction", "Literature review", "Methodology", "Results", "Discussion", "Conclusion", "Abstract"];
const TABS = [["plan", "Plan", "target"], ["library", "Library", "book"], ["write", "Write", "pen"], ["writer", "Whole paper", "bolt"], ["analyse", "Analyse", "chart"], ["simrah", "Tools", "sparkle"]];
const WRITER_LINK = { link: ["Write my whole paper", "bolt", "@writer", "Plans the study, finds real papers, writes every section with citations and checks them. Set up its engine on its own page."] };
const ARTICLE_STAGE_TOOLS = {
  idea: ["topics", "question", "objectives", "plan", "journal", "vet"],
  proposal: ["framework", "strategy", "sampling", "ethics", "guideline", "dmp"],
  literature: ["deepsearch", "summarise", "matrix", "evidence", "claimcheck", "review", { link: ["Gap Finder", "target", "/research/gaps", "Review papers and find the gap your study fills."] }],
  data: ["instrument", "sampling", "ethics", "dmp", "method"],
  analysis: ["analysis", "results", "discussion", { link: ["Research lab", "flask", "/research/lab", "Statistics, sample size and citation tools."] }],
  writing: ["draft", "abstract", "conclusion", "limitations", "fromthesis", "keywords", WRITER_LINK, { link: ["Critique", "eye", "/research/critique", "Examiner-style scores and what to fix first."] }],
  revision: ["guideline", "submitcheck", "proofread", "rewrite", "refcheck", "declaration", { link: ["Plagiarism check", "shield", "/research/plagiarism", "Check your text against papers and your library."] }],
  done: ["vet", "journal", "cover", "response", "keywords", "submitcheck", "slides", "poster"],
};
const ARTICLE_BLURB = { idea: "A publishable question, and the right journal to aim at.", proposal: "Design the study and pick the reporting guideline it must follow.", literature: "Read, compare and find the gap the article fills.", data: "Collect and manage data properly.", analysis: "Analyse and report it.", writing: "Draft the article, section by section, or turn a thesis into articles.", revision: "Check it against the guideline and the journal's rules, then polish.", done: "Check the journal is genuine, submit, and reply to reviewers." };
const WHO = { learner: "You", simrah: "Simrah", both: "Together" };
// Where each Simrah tool files its answer in Write (v2.33).
const SLOT_BY_TASK = { review: "literature", method: "methodology", abstract: "abstract", framework: "framework", results: "results", discussion: "discussion", conclusion: "conclusion", limitations: "limitations", autopilot: "whole", proposal: "plan" };

/** Every Simrah tool: what it asks you for, and what comes back. `save` says where a good answer can go. */
const TOOLS = {
  question: { label: "Sharpen my research question", ic: "target", desc: "Tests focus, feasibility and originality, then gives three stronger versions.", fields: [["context", "Your current question or idea", "textarea"]] },
  plan: { label: "Build my research plan", ic: "list", desc: "Objectives, methods, timeline, ethics and expected contribution.", save: "note" },
  strategy: { label: "Search strategy", ic: "search", desc: "Keywords, Boolean strings, databases and inclusion rules.", save: "note" },
  deepsearch: { label: "Deep literature search", ic: "search", desc: "Reads the web for the state of knowledge, debates and gaps, with sources.", fields: [["context", "Narrow it down (optional)", "text"]], save: "note" },
  matrix: { label: "Compare my sources", ic: "layers", desc: "A table of design, sample, findings and limits across your library.", save: "note" },
  review: { label: "Write a literature review", ic: "book", desc: "A thematic review that synthesises your library with citations.", fields: [["length", "Length", "select", ["1000 words", "2000 words", "3000 words"]]], save: "section", title: "Literature review" },
  method: { label: "Write the methodology", ic: "layers", desc: "Paradigm, design, sampling, analysis, validity and ethics.", save: "section", title: "Methodology" },
  instrument: { label: "Design a questionnaire or guide", ic: "list", desc: "Items, scales, validity notes and how to administer it.", fields: [["type", "Type", "select", ["questionnaire", "interview guide", "focus group guide", "observation checklist"]]], save: "note" },
  draft: { label: "Draft a section for me", ic: "pen", desc: "Simrah writes the section from your question and library; you edit.", fields: [["section", "Which section?", "text", "e.g. Chapter 1: Introduction"]], save: "section" },
  analysis: { label: "Plan my data analysis", ic: "chart", desc: "Which methods, in what order, and the pitfalls to avoid.", fields: [["data", "Describe your data", "textarea"]], save: "note" },
  evidence: { label: "Weigh the evidence", ic: "check", desc: "Strength, conflicts and gaps across your sources.", save: "note" },
  critique: { label: "Critique my writing", ic: "eye", desc: "A specific, examiner-style read of your text.", fields: [["text", "Paste your text", "textarea"]], save: "note" },
  rewrite: { label: "Polish my writing", ic: "edit", desc: "Clearer, tighter academic prose in your meaning.", fields: [["text", "Paste your text", "textarea"]] },
  claimcheck: { label: "Check a claim", ic: "shield", desc: "Looks for evidence for and against, then gives a verdict.", fields: [["claim", "The claim", "textarea"]] },
  abstract: { label: "Write my abstract", ic: "file", desc: "Structured abstract from your project so far.", fields: [["style", "Length", "select", ["150 words", "250 words", "300 words"]]], save: "section", title: "Abstract" },
  defence: { label: "Prepare for my viva", ic: "quote", desc: "Likely examiner questions with model answers.", save: "note" },
  journal: { label: "Find target journals", ic: "send", desc: "Five journals that fit, with scope and submission tips.", save: "note" },
  humanize: { label: "Natural voice", ic: "user", desc: "Makes AI-sounding text read like you wrote it: varied rhythm, no stock phrases, same facts and citations.", fields: [["text", "Paste your text", "textarea"], ["voice", "Your voice (optional)", "text", "e.g. plain, confident, first person plural"]], save: "note" },
  outline: { label: "Outline my paper", ic: "list", desc: "Section-by-section plan for your thesis, article or report, with word budgets and sources.", save: "note" },
  keywords: { label: "Titles, keywords, highlights", ic: "send", desc: "Alternative titles, keywords, highlight bullets and a plain-language summary.", fields: [["text", "Paste your abstract", "textarea"]], save: "note" },
  cover: { label: "Cover letter to the editor", ic: "send", desc: "A short, confident submission letter for your target journal.", fields: [["venue", "Journal or outlet", "text"], ["text", "Paste your abstract", "textarea"]], save: "note" },
  response: { label: "Reply to reviewers", ic: "quote", desc: "Point-by-point response to reviewer comments, with what changed and where.", fields: [["text", "Paste the reviewers' comments", "textarea"]], save: "note" },
  proofread: { label: "Proofread", ic: "check", desc: "Fixes grammar, spelling and punctuation without changing your style.", fields: [["text", "Paste your text", "textarea"]] },
  fromthesis: { label: "Turn my thesis into articles", ic: "file", desc: "Shows how many articles your thesis can yield, then writes the main one in IMRaD form, condensed, not copied.", fields: [["venue", "Target journal (optional)", "text"], ["limit", "Word limit (optional)", "text"], ["text", "Paste the thesis text (leave empty to use this project's sections)", "textarea"]], save: "note" },
  guideline: { label: "Reporting-guideline checklist", ic: "check", desc: "Picks CONSORT, STROBE, PRISMA, COREQ or the one that fits, then checks your text item by item.", fields: [["design", "Study design (optional)", "text"], ["text", "Paste the text (leave empty to use this project's sections)", "textarea"]], save: "note" },
  vet: { label: "Check a journal is genuine", ic: "shield", desc: "Indexing, publisher, fees and waivers, predatory-journal warning signs, and whether it is likely to count at your university.", fields: [["venue", "Journal name or website", "text"]], save: "note" },
  submitcheck: { label: "Submission readiness check", ic: "check", desc: "Structure, length, references, ethics, funding, data availability, CRediT, AI disclosure and cover letter, with a readiness score.", fields: [["venue", "Target journal (optional)", "text"], ["limit", "Word limit (optional)", "text"], ["text", "Paste the manuscript (leave empty to use this project's sections)", "textarea"]], save: "note" },
  autopilot: { label: "Run the whole pipeline", ic: "bolt", desc: "Question, plan, strategy, literature, method and Chapters 1 to 3 in one run.", save: "section", title: "Autopilot draft" },
  // v2.30 the rest of the journey, start to finish.
  topics: { label: "Find a research topic", ic: "bulb", desc: "Eight original, researchable topics in your field, each with its gap and method.", fields: [["context", "Your interests or a rough idea (optional)", "textarea"]], save: "note" },
  objectives: { label: "Aim, objectives and hypotheses", ic: "target", desc: "SMART objectives, matching questions and hypotheses, mapped to data and analysis.", save: "note" },
  framework: { label: "Theoretical framework", ic: "layers", desc: "Theories that fit, and a conceptual framework of how your variables connect.", save: "section", title: "Theoretical and conceptual framework" },
  proposal: { label: "Write my full proposal", ic: "file", desc: "Background to work plan: a complete proposal ready for your supervisor.", fields: [["context", "Anything to include (optional)", "textarea"]], save: "section", title: "Research proposal" },
  sampling: { label: "Sampling and sample size", ic: "users", desc: "Population, technique and a step-by-step sample size calculation.", save: "note" },
  ethics: { label: "Ethics application and consent", ic: "shield", desc: "Ethics summary, participant information sheet and consent form.", save: "note" },
  dmp: { label: "Data management plan", ic: "lock", desc: "Storage, security, anonymity and sharing, in line with the NDPA 2023.", save: "note" },
  results: { label: "Write my results chapter", ic: "chart", desc: "From your own findings only, with statistics reported in full.", fields: [["data", "Paste or upload your findings and output (SPSS, R, tables)", "textarea"]], save: "section", title: "Results" },
  discussion: { label: "Write my discussion", ic: "quote", desc: "Your findings set against the literature, with implications.", fields: [["data", "Your key findings (optional if they are in Write)", "textarea"]], save: "section", title: "Discussion" },
  conclusion: { label: "Conclusion and recommendations", ic: "check", desc: "Summary, a conclusion per objective, contribution and recommendations.", save: "section", title: "Conclusion and recommendations" },
  limitations: { label: "Limitations and future research", ic: "alert", desc: "An honest limitations section and where research should go next.", save: "section", title: "Limitations and future research" },
  timeline: { label: "Work plan and timeline", ic: "calendar", desc: "Week-by-week Gantt plan with milestones and buffers to your deadline.", fields: [["deadline", "Deadline (optional)", "text", "e.g. 30 June 2027"]], save: "note" },
  budget: { label: "Research budget", ic: "coins", desc: "Itemised budget in Naira with justifications and contingency.", save: "note" },
  slides: { label: "Defence or conference slides", ic: "image", desc: "Slide-by-slide outline with speaker notes and likely questions.", fields: [["audience", "For", "select", ["proposal defence", "final defence / viva", "conference presentation", "seminar"]], ["length", "Length", "select", ["10-slide", "12-slide", "15-slide", "20-slide"]]], save: "note" },
  poster: { label: "Conference poster", ic: "image", desc: "Poster text in three columns with a suggested chart.", save: "note" },
  summarise: { label: "Summarise a paper", ic: "book", desc: "Aim, design, findings and limits of a paper, and how it relates to your question.", fields: [["text", "Paste or upload the paper", "textarea"]], save: "note" },
  refcheck: { label: "Check my reference list", ic: "quote", desc: "Corrects each reference to your citation style and flags missing details.", fields: [["text", "Paste or upload your reference list", "textarea"]], save: "note" },
  paraphrase: { label: "Paraphrase with citation", ic: "edit", desc: "Fresh academic wording of a passage, with the in-text citation.", fields: [["text", "The passage", "textarea"], ["source", "Its source (optional)", "text", "e.g. Okafor (2021), p. 14"]] },
  grant: { label: "Grant or funding proposal", ic: "coins", desc: "A funder-ready proposal, and funders that support this kind of work.", fields: [["funder", "Funder or call (optional)", "text", "e.g. TETFund IBR, Wellcome, Gates"]], save: "note" },
};
const GROUPS = [["Start", ["topics", "question", "objectives", "plan", "proposal", "timeline", "budget"]], ["Read", ["deepsearch", "summarise", "matrix", "evidence", "claimcheck", "framework"]], ["Method", ["strategy", "method", "sampling", "instrument", "ethics", "dmp"]], ["Analyse", ["analysis", "results", "discussion"]], ["Write", ["draft", "review", "abstract", "conclusion", "limitations", "rewrite", "humanize", "paraphrase", "critique", "proofread", "refcheck"]], ["Publish and present", ["outline", "fromthesis", "keywords", "journal", "vet", "guideline", "submitcheck", "cover", "response", "slides", "poster", "grant"]], ["Do it with me", ["defence", WRITER_LINK]]];

/* v2.64 each tool also sits at the stage of the research where it is needed (Simrah → Tools still lists them all).
   A link is a page of its own: [label, icon, path, description]. */
const STAGE_TOOLS = {
  idea: ["topics", "question", "objectives", "plan", WRITER_LINK],
  proposal: ["proposal", "framework", "strategy", "sampling", "ethics", "timeline", "budget"],
  literature: ["deepsearch", "summarise", "matrix", "evidence", "claimcheck", "review", { link: ["Gap Finder", "target", "/research/gaps", "Review papers and find the gap your study fills."] }],
  data: ["instrument", "sampling", "ethics", "dmp", "method"],
  analysis: ["analysis", "results", "discussion", { link: ["Research lab", "flask", "/research/lab", "Statistics, sample size and citation tools."] }],
  writing: ["draft", "abstract", "conclusion", "limitations", "humanize", { link: ["Critique", "eye", "/research/critique", "Examiner-style scores and what to fix first."] }],
  revision: ["proofread", "rewrite", "paraphrase", "refcheck", "response", { link: ["Plagiarism check", "shield", "/research/plagiarism", "Check your text against papers and your library."] }],
  done: ["journal", "vet", "fromthesis", "keywords", "cover", "slides", "poster", "defence", "grant"],
};
const STAGE_BLURB = { idea: "Find and sharpen your question.", proposal: "Turn the idea into a plan your supervisor can approve.", literature: "Read, compare and find the gap.", data: "Design your instrument and collect data properly.", analysis: "Analyse your data and report it.", writing: "Write the chapters with Simrah.", revision: "Polish, check and answer feedback.", done: "Publish, present and defend." };

let carry = null; // an item to open in the editor after the screen changes tab
export async function researchProject({ main, setTitle, params, onCleanup }) {
  main.className = "main rs-main";
  let proj, items, log;
  // v2.22 the open editor's "leave" step (save pending text, drop its listeners); also run when the screen changes.
  let leaveEditor = null;
  onCleanup?.(() => { leaveEditor?.({ save: true }); });
  const load = async () => { const d = await api.get(`/api/research/projects/${params.id}`); items = d.items || []; log = d.log || []; delete d.items; delete d.log; proj = d; };
  try { await load(); } catch (e) { main.replaceChildren(h("div", { class: "rs-empty" }, icon("book"), h("b", null, "Project not found"), h("span", null, e.message))); return; }
  // v2.69 tools the administrator switched off are not shown (administrators see every tool)
  let off = new Set(); if (state.user?.role !== "admin") { try { off = new Set((await api.get("/api/research/off")).off || []); } catch { /* show all */ } }
  setTitle(clip(proj.title, 30), "/research/projects");
  const profile = () => state.user?.profile || {};
  const style = () => proj.meta?.citeStyle || profile().researchStyle || "APA7";
  const sources = () => items.filter((i) => i.kind === "source");
  // v2.33 sections are filed: the paper's own sections here, Simrah's resources (searches, plans, whole-paper drafts) on shelves.
  const allDocs = () => items.filter((i) => i.kind === "section" || i.kind === "draft");
  const docs = () => allDocs().filter(inPaper);
  const resources = () => allDocs().filter((i) => !inPaper(i));
  const paperItems = () => items.filter((i) => !(i.kind === "section" || i.kind === "draft") || inPaper(i));
  let tab = ["plan", "library", "write", "writer", "analyse", "simrah"].includes(params.tab) ? params.tab : "plan", editing = carry,  simrahMode = new URLSearchParams(location.search).get("tools") ? "tools" : "chat", chat = []; carry = null;
  const toTab = (t, ed = null) => { carry = ed; go(t === "plan" ? `/research/p/${proj.id}` : `/research/p/${proj.id}/${t}`); };
  try { chat = JSON.parse(localStorage.getItem(`rs-chat-${proj.id}`) || "[]"); } catch { chat = []; }
  const saveChat = () => { try { localStorage.setItem(`rs-chat-${proj.id}`, JSON.stringify(chat.filter((m) => !m.err).slice(-40))); } catch { /* private mode */ } };

  const root = h("div", { class: "rs-proj-wrap" }), content = h("div", { class: "rs-content" });
  main.replaceChildren(root);

  /* ---------- shared pieces ---------- */
  const post = (path, body) => api.post(path, body);
  // A source that is already in the library comes back as { duplicate: true, number } and isn't added again.
  const addItem = async (kind, title, body, author = "learner", data = {}) => { const it = await post(`/api/research/projects/${proj.id}/items`, { kind, title, body, author, data }); if (it.duplicate) return it; if (it.merged) { const i = items.findIndex((x) => x.id === it.id); if (i >= 0) items[i] = { ...items[i], ...it }; else items.push(it); return it; } it.data = data; items.push(it); return it; };
  const reload = async () => { try { await load(); } catch { /* keep what is on screen; the next action reloads */ } };
  const patchProject = async (b) => { Object.assign(proj, await api.patch(`/api/research/projects/${proj.id}`, { ...proj, ...b })); };

  function header() {
    const si = STAGES.findIndex(([k]) => k === proj.stage);
    // v2.23 a breadcrumb back to the Research home and Projects, always in view (phones lost every way out before).
    const crumbs = h("nav", { class: "rs-crumbs", "aria-label": "Breadcrumb" },
      h("a", { href: "/research", "data-link": "", class: "rs-crumb" }, icon("home"), h("span", null, "Research home")),
      h("span", { class: "rs-crumb-sep", "aria-hidden": "true" }, "/"),
      h("a", { href: "/research/projects", "data-link": "", class: "rs-crumb" }, h("span", null, "Projects")),
      h("span", { class: "rs-crumb-sep", "aria-hidden": "true" }, "/"),
      h("span", { class: "rs-crumb cur", "aria-current": "page" }, clip(proj.title, 28)));
    return h("header", { class: "rs-proj-top" },
      crumbs,
      h("div", { class: "rs-proj-id" }, h("h1", { class: "rs-proj-title" }, proj.title),
        h("button", { class: "rs-stepper", type: "button", onclick: stageSheet, "aria-label": `Stage ${si + 1} of ${STAGES.length}: ${STAGES[si]?.[1] || proj.stage}. Change stage` },
          h("span", { class: "rs-stepper-bar", "aria-hidden": "true" }, ...STAGES.map((_, i) => h("i", { class: i < si ? "done" : i === si ? "on" : "" }))),
          h("span", { class: "rs-stepper-t" }, h("b", null, STAGES[si]?.[1] || proj.stage), ` · step ${si + 1} of ${STAGES.length}`, icon("next")))),
      h("div", { class: "rs-proj-btns" },
        h("button", { class: "rs-pill-btn", type: "button", onclick: exportSheet }, icon("download"), "Export"),
        h("button", { class: "rs-icon-btn", type: "button", "aria-label": "Project settings", onclick: settingsSheet }, icon("edit"))));
  }
  function tabs() {
    // On a phone the bottom bar carries these; the strip shows on larger screens.
    return h("nav", { class: "rs-seg", "aria-label": "Project sections" }, TABS.map(([id, label, ic]) =>
      h("a", { href: id === "plan" ? `/research/p/${proj.id}` : `/research/p/${proj.id}/${id}`, "data-link": "", class: "rs-seg-b" + (tab === id ? " on" : ""), "aria-current": tab === id ? "page" : null },
        icon(ic), h("span", null, label), id === "library" && sources().length ? h("i", { class: "rs-seg-n" }, String(sources().length)) : null)));
  }
  const isArticle = () => ["journal", "publication"].includes(proj.meta?.kind);
  function draw() { STAGES = isArticle() ? ARTICLE_STAGES : BASE_STAGES; root.replaceChildren(header(), tabs(), content); ({ plan: drawPlan, library: drawLibrary, write: drawWrite, writer: drawWriter, analyse: drawAnalyse, simrah: drawSimrah })[tab](); }

  // v2.85 the anchor papers (Master's and PhD): the same card on the Plan page, the Library and the Whole paper tab
  const anchors = (opts) => anchorCard({ proj, items: () => items, reload, redraw: () => draw() }, opts);
  function drawWriter() { content.replaceChildren(...[anchors({ compact: true }), writerPage(proj, { reload })].filter(Boolean)); }

  /* ---------- sheets: stage, settings, export ---------- */
  function stageSheet() {
    sheet("Where is your research?", (close) => h("div", { class: "rs-stage-list" }, STAGES.map(([k, l], i) => {
      const on = proj.stage === k;
      return h("button", { type: "button", class: "rs-stage-row" + (on ? " on" : ""), onclick: async () => { try { await patchProject({ stage: k }); close(); draw(); toast(`Stage: ${l}`); } catch (e) { toast(e.message); } } },
        h("span", { class: "rs-stage-n" }, on ? icon("check") : String(i + 1)), h("b", null, l));
    })));
  }
  function settingsSheet() {
    sheet("Project settings", (close) => {
      const title = h("input", { class: "input", value: proj.title, maxlength: 200 }), field = h("input", { class: "input", value: proj.field || "", maxlength: 120 });
      const st = h("select", { class: "input" }, ["APA7", "Harvard", "IEEE", "MLA", "Chicago", "Vancouver"].map((s) => h("option", { value: s, selected: style() === s }, s)));
      const kind = h("select", { class: "input" }, [["research", "Thesis or dissertation"], ["journal", "Journal article"], ["publication", "Other publication (chapter, paper, report)"]].map(([v, l]) => h("option", { value: v, selected: (proj.meta?.kind || "research") === v }, l)));
      const venue = h("input", { class: "input", value: proj.meta?.venue || "", maxlength: 160, placeholder: "Target journal or outlet (optional)" });
      const mode = h("select", { class: "input" }, [["guide", "Guide me"], ["coauthor", "Co-author with me"], ["full", "Do it with me, end to end"]].map(([v, l]) => h("option", { value: v, selected: proj.mode === v }, l)));
      const save = h("button", { class: "btn big", type: "button" }, icon("check"), "Save");
      save.addEventListener("click", async () => { save.disabled = true; try { await patchProject({ title: title.value.trim() || proj.title, field: field.value.trim(), mode: mode.value, meta: { ...(proj.meta || {}), citeStyle: st.value, kind: kind.value, venue: venue.value.trim() } }); close(); draw(); toast("Saved."); } catch (e) { toast(e.message); save.disabled = false; } });
      const del = h("button", { class: "btn ghost small bad", type: "button" }, icon("trash"), "Delete project");
      del.addEventListener("click", async () => { close(); if (!(await confirmDialog("Delete this project?", "The project and everything in it are deleted. This cannot be undone.", "Delete project", "hold"))) return; try { await api.delete(`/api/research/projects/${proj.id}`); go("/research", { replace: true }); } catch (e) { toast(e.message); } });
      return h("div", { class: "stack" }, h("label", { class: "field" }, h("span", null, "Title"), title), h("label", { class: "field" }, h("span", null, "Field"), field),
        h("label", { class: "field" }, h("span", null, "What are you writing?"), kind), h("label", { class: "field" }, h("span", null, "Target journal or outlet"), venue), h("label", { class: "field" }, h("span", null, "Citation style"), st), h("label", { class: "field" }, h("span", null, "How Simrah works with you"), mode), save, del);
    });
  }
  function declaration() {
    const s = log.filter((l) => l.actor === "simrah").length, u = log.filter((l) => l.actor !== "simrah").length, both = docs().filter((d) => d.author === "both").length, si = docs().filter((d) => d.author === "simrah").length, me = docs().filter((d) => d.author === "learner").length;
    const mode = { guide: "advice and feedback only", coauthor: "co-authoring", full: "end-to-end drafting under my direction" }[proj.mode] || "co-authoring";
    return `I used Simrah Research, an AI research assistant, in ${mode}. Simrah's contribution on this project: ${s} recorded steps (literature search, planning, drafting and feedback); my own recorded actions: ${u}. Of ${docs().length} written sections, ${me} are entirely mine, ${both} were written together with Simrah, and ${si} were first drafted by Simrah. I reviewed, edited and take responsibility for all content, and I checked every citation against its source.`;
  }
  function exportSheet() {
    sheet("Export your research", (close) => {
      const st = h("select", { class: "input" }, ["APA7", "Harvard", "IEEE", "MLA", "Chicago", "Vancouver"].map((s) => h("option", { value: s, selected: style() === s }, s)));
      const decl = h("input", { type: "checkbox", checked: true, id: "rs-decl" });
      const info = () => buildExport({ rtl: /^(Arabic|Urdu)$/.test(profile().researchLanguage || ""), project: proj, items: paperItems(), style: st.value, user: state.user?.name || "", declaration: decl.checked ? declaration() : "", layout });
      const c = info().counts, base = fileSafe(proj.title);
      const opt = (ic, title, sub, fn) => h("button", { type: "button", class: "rs-exp", onclick: async () => { try { await fn(info()); } catch (e) { toast(e.message); } } }, h("span", { class: "rs-act-ic" }, icon(ic)), h("span", { class: "rs-act-t" }, h("b", null, title), h("small", null, sub)));
      return h("div", { class: "stack" },
        h("p", { class: "small muted" }, `${c.sections} section${c.sections === 1 ? "" : "s"} · ${c.words.toLocaleString("en-NG")} words · ${c.sources} reference${c.sources === 1 ? "" : "s"}. [S1]-style citations become real in-text citations and a reference list.`),
        h("label", { class: "field" }, h("span", null, "Citation style"), st),
        h("label", { class: "rs-check" }, decl, h("span", null, "Include a declaration of AI use")),
        h("button", { type: "button", class: "rs-exp", onclick: () => { close(); editLayout(exportSheet); } }, h("span", { class: "rs-act-ic" }, icon("sliders")), h("span", { class: "rs-act-t" }, h("b", null, isPlain(layout) ? "Logo, header, footer, watermark" : "Paper layout: on"), h("small", null, isPlain(layout) ? "Add your institution's logo, headers, footers and a watermark" : [layout.logo ? "Logo" : "", layout.headerText ? "Header" : "", layout.footerText ? "Footer" : "", layout.watermark !== "none" ? "Watermark" : ""].filter(Boolean).join(" · ") || "Tap to change"))),
        opt("file", "Word document (.docx)", "A real Word file: opens in Word, Google Docs and phones", (e) => { download(`${base}.docx`, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", e.docx()); toast("Word file saved."); }),
        opt("download", "PDF", isPlain(layout) ? "Opens the print dialog; choose Save as PDF" : "Opens the print dialog; choose Save as PDF and turn on Background graphics so the header logo prints", (e) => printHtml(e.html)),
        opt("edit", "Markdown (.md)", "Plain text for notes, GitHub or Obsidian", (e) => { download(`${base}.md`, "text/markdown", e.md); toast("Markdown saved."); }),
        opt("quote", "References for Zotero or EndNote", "BibTeX (.bib) for LaTeX and Zotero", (e) => { if (!e.bib) return toast("Add sources to your library first."); download(`${base}.bib`, "application/x-bibtex", e.bib); }),
        opt("list", "References as RIS (.ris)", "For EndNote, Mendeley and RefWorks", (e) => { if (!e.ris) return toast("Add sources to your library first."); download(`${base}.ris`, "application/x-research-info-systems", e.ris); }),
        h("div", { class: "rs-mailrow" }, (() => { const f = h("select", { class: "input", "aria-label": "Format to email" }, [["docx", "Word (.docx)"], ["md", "Markdown (.md)"], ["txt", "Text (.txt)"], ["bib", "BibTeX (.bib)"], ["ris", "RIS (.ris)"]].map(([v, l]) => h("option", { value: v }, l)));
          return h("div", { class: "lv-row wrap" }, h("b", null, "Send to mail"), f, h("button", { type: "button", class: "btn small", onclick: async (ev) => { const b = ev.currentTarget; b.disabled = true; try { await mailFile(await makeFile(f.value, { title: proj.title, project: proj, items: paperItems(), style: st.value, user: state.user?.name || "", declaration: decl.checked ? declaration() : "" }), proj.title); } catch (er) { toast(er.message); } finally { b.disabled = false; } } }, icon("mail"), "Send")); })()));
    });
  }

  /* ---------- the tool composer: ask for what the tool needs, run it, decide what to keep ---------- */
  function compose(task, preset = {}) {
    const t = TOOLS[task];
    sheet(t.label, (close) => {
      const inputs = {};
      // v2.30 every box that takes text can also take a file (Word, PDF, text, CSV), read on this device.
      const LIMIT = { context: 8000, data: 24000, claim: 2000, evidence: 24000, sources: 24000 };
      const fields = (t.fields || []).map(([key, label, type, opt]) => {
        const pre = preset[key] ?? "";
        const el = type === "textarea" ? h("textarea", { class: "input", rows: 5, maxlength: LIMIT[key] || 24000, placeholder: typeof opt === "string" ? opt : "" }, pre) : type === "select" ? h("select", { class: "input" }, opt.map((o) => h("option", { value: o }, o))) : h("input", { class: "input", value: pre, placeholder: typeof opt === "string" ? opt : "", maxlength: 300 });
        inputs[key] = el;
        if (type !== "textarea") return h("label", { class: "field" }, h("span", null, label), el);
        const up = h("span", { class: "rs-up-slot" });
        import("../research/fileText.js").then(({ uploadInto }) => up.append(uploadInto(h, icon, toast, el)));
        return h("div", { class: "field" }, h("div", { class: "rs-field-top" }, h("span", null, label), up), el);
      });
      const instr = h("textarea", { class: "input", rows: 2, maxlength: 1500, placeholder: "Tell Simrah anything it should know or do differently (optional)" });
      const out = h("div", { class: "rs-compose-out" });
      const run = h("button", { class: "btn big", type: "button" }, icon("sparkle"), "Run");
      run.addEventListener("click", async () => {
        run.disabled = true; out.replaceChildren(h("div", { class: "rs-working" }, h("span", { class: "rs-dots3" }, h("i"), h("i"), h("i")), "Simrah is working on this…"));
        try {
          const body = { task, nosave: true, instruction: instr.value.trim() }; for (const [k, el] of Object.entries(inputs)) body[k] = el.value.trim();
          const r = await post(`/api/research/projects/${proj.id}/ai`, body);
          await reload();
          const acts = [h("button", { class: "btn soft small", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(r.text); toast("Copied."); } catch { toast("Select the text to copy it."); } } }, icon("copy"), "Copy")];
          // v2.30 the refined question can become the project's question in one tap.
          const finalQ = /FINAL QUESTION:\s*\**\s*(.+)/i.exec(r.text || "")?.[1]?.replace(/\*+$/g, "").trim();
          if (task === "question" && finalQ) acts.unshift(h("button", { class: "btn small", type: "button", onclick: async (e) => { e.currentTarget.disabled = true; try { await patchProject({ question: finalQ.slice(0, 3000) }); toast("That is now your research question."); close(); draw(); } catch (er) { toast(er.message); } } }, icon("target"), "Use as my research question"));
          if (r.text) r.text = r.text.replace(/\n?FINAL QUESTION:\s*\**\s*(.+)\s*$/i, "\n\n**Recommended research question:** $1");
          if (t.save) acts.unshift(h("button", { class: "btn small", type: "button", onclick: async (e) => { e.currentTarget.disabled = true;
            try { const ttl = task === "draft" ? (inputs.section?.value.trim() || "Draft") : t.title || t.label; const slot = t.save === "section" ? slotOf({ title: ttl, author: "simrah", body: r.text, data: { slot: SLOT_BY_TASK[task] } }) : undefined; const it = await addItem(t.save === "section" ? "section" : "note", ttl, r.text, "simrah", t.save === "section" ? { slot, task } : { task }); toast(t.save === "section" ? (inPaper(it) ? `Saved to Write, in ${slotLabel(slot) || "your paper"}.` : `Saved to Write, on the ${slotLabel(slot)} shelf.`) : it.how === "same" ? `Already in your notes: “${clip(it.title, 40)}”.` : it.merged ? `Updated “${clip(it.title, 40)}” in your notes.` : `Saved as “${clip(it.title, 40)}”.`); close(); if (t.save === "section") return toTab("write", it.id); draw(); } catch (er) { toast(er.message); } } }, icon("check"), t.save === "section" ? "Save to Write" : "Save as note"));
          out.replaceChildren(mdEl(r.text), r.sources?.length ? h("div", { class: "rs-sources" }, h("b", null, "Sources"), r.sources.map((x) => h("a", { class: "rs-src", href: x.url, target: "_blank", rel: "noopener" }, x.title || x.url))) : null, h("div", { class: "rs-acts-row" }, ...acts), exportBar({ title: t.title || t.label, text: r.text, kind: task === "slides" ? "slides" : task === "poster" ? "poster" : "doc", user: state.user?.name || "" }));
        } catch (e) { out.replaceChildren(h("p", { class: "rs-ai-err" }, e.message)); } finally { run.disabled = false; }
      });
      return h("div", { class: "stack" }, h("p", { class: "small muted" }, t.desc), ...fields, h("label", { class: "field" }, h("span", null, "Your instructions"), instr), run, out);
    });
  }
  const HUE = { humanize: 3, proofread: 3, outline: 1, keywords: 4, cover: 4, response: 4, question: 1, plan: 1, strategy: 1, evidence: 1, deepsearch: 2, matrix: 2, claimcheck: 2, draft: 3, review: 3, method: 3, abstract: 3, rewrite: 3, critique: 3, instrument: 4, analysis: 4, journal: 4, defence: 4, autopilot: 4,
    topics: 1, objectives: 1, proposal: 1, timeline: 1, budget: 1, summarise: 2, framework: 2, sampling: 3, ethics: 3, dmp: 3, results: 4, discussion: 4, conclusion: 3, limitations: 3, paraphrase: 3, refcheck: 3, slides: 4, poster: 4, grant: 4 };
  const toolTile = (task, preset) => { const t = TOOLS[task]; return h("button", { type: "button", class: `rx-tile hue${HUE[task] || 1}`, onclick: () => compose(task, preset) }, h("span", { class: "rx-tile-ic" }, icon(t.ic)), h("b", null, t.label), h("small", null, t.desc)); };
  const linkTile = ([label, ic, path, desc]) => h("a", { class: "rx-tile hue2 rx-tile-link", href: path === "@writer" ? `/research/p/${proj.id}/writer` : `${path}${path.includes("?") ? "&" : "?"}p=${proj.id}`, "data-link": "" }, h("span", { class: "rx-tile-ic" }, icon(ic)), h("b", null, label), h("small", null, desc));
  const toolGrid = (keys) => h("div", { class: "rx-tiles" }, keys.filter((k) => typeof k === "object" || !off.has(k)).map((k) => (typeof k === "object" ? linkTile(k.link) : toolTile(k))));
  /** v2.64 the tools for one stage, with the other stages one tap away (the project's stage is not changed). */
  function stageTools() {
    const ST = isArticle() ? ARTICLE_STAGE_TOOLS : STAGE_TOOLS; let at = ST[proj.stage] ? proj.stage : "idea";
    const box = h("section", { class: "rs-stagetools" });
    const paint = () => {
      const label = STAGES.find(([k]) => k === at)?.[1] || at;
      box.replaceChildren(
        h("div", { class: "rs-st-head" }, h("h4", null, at === proj.stage ? `Tools for your ${label.toLowerCase()} stage` : `Tools for the ${label.toLowerCase()} stage`), h("small", null, (isArticle() ? ARTICLE_BLURB : STAGE_BLURB)[at] || "")),
        h("div", { class: "rs-st-chips", role: "tablist", "aria-label": "Stages" }, ...STAGES.map(([k, l]) => h("button", { type: "button", role: "tab", "aria-selected": String(k === at), class: (k === at ? "on" : "") + (k === proj.stage ? " cur" : ""), onclick: () => { at = k; paint(); } }, l))),
        toolGrid(ST[at] || []),
        h("a", { class: "rs-st-all", href: `/research/p/${proj.id}/simrah?tools=1`, "data-link": "" }, icon("grid"), "All research tools"));
    };
    paint();
    return box;
  }
  const toolRow = (task, preset) => { const t = TOOLS[task]; return h("button", { type: "button", class: "rs-act-row2", onclick: () => compose(task, preset) }, h("span", { class: "rs-act-ic" }, icon(t.ic)), h("span", { class: "rs-act-t" }, h("b", null, t.label), h("small", null, t.desc)), h("span", { class: "rs-go" }, icon("next"))); };

  /* ---------- Plan ---------- */
  function drawPlan() {
    const q = h("div", { class: "rs-q" }), qBox = () => {
      if (!proj.question) return h("button", { type: "button", class: "rs-q-empty", onclick: editQ }, icon("pen"), h("span", null, h("b", null, "Write your research question"), h("small", null, "One sentence on what you want to find out. Simrah can sharpen it.")));
      return h("button", { type: "button", class: "rs-q-card", onclick: editQ }, h("small", null, "Research question"), h("p", null, proj.question), h("span", { class: "rs-q-edit" }, icon("edit"), "Edit"));
    };
    function editQ() {
      const ta = h("textarea", { class: "input", rows: 6, maxlength: 3000, placeholder: "Write your question, or your idea for one, in your own words and as long as you need. e.g. How does mobile learning affect the exam results of rural secondary school students in Kano State?" }, proj.question || "");
      const save = h("button", { class: "btn small", type: "button" }, icon("check"), "Save"), cancel = h("button", { class: "btn ghost small", type: "button" }, "Cancel"), ask = h("button", { class: "btn soft small", type: "button" }, icon("sparkle"), "Sharpen with Simrah");
      q.replaceChildren(h("div", { class: "rs-q-edit-box" }, ta, h("div", { class: "rs-acts-row" }, save, ask, cancel))); ta.focus();
      save.addEventListener("click", async () => { try { await patchProject({ question: ta.value.trim() }); draw(); toast("Question saved."); } catch (e) { toast(e.message); } });
      cancel.addEventListener("click", () => q.replaceChildren(qBox())); ask.addEventListener("click", () => compose("question", { context: ta.value.trim() || proj.question }));
    }
    q.append(qBox());
    const next = !proj.question ? ["Write your research question", "Everything else builds on it.", () => editQ(), "pen"]
      : !sources().length ? ["Find your first sources", "Search millions of papers and add the best to your library.", () => toTab("library"), "search"]
      : !docs().length ? ["Start writing", "Open the editor or let Simrah draft the first section.", () => toTab("write"), "pen"]
      : ["Ask Simrah to critique your work", "Get an examiner-style read of what you have so far.", () => toTab("simrah"), "eye"];
    const me = log.filter((l) => l.actor !== "simrah").length, sm = log.filter((l) => l.actor === "simrah").length, tot = Math.max(1, me + sm);
    // v2.64 on a computer the plan is two columns: the work on the left, the numbers and notes on the right
    content.replaceChildren(h("div", { class: "rs-plan-grid" },
      h("div", { class: "rs-stack rs-plan-main" }, q,
        h("button", { type: "button", class: "rs-next", onclick: next[2] }, h("span", { class: "rs-act-ic on" }, icon(next[3])), h("span", { class: "rs-act-t" }, h("small", null, "Next step"), h("b", null, next[0]), h("small", null, next[1])), h("span", { class: "rs-go" }, icon("next"))),
        anchors(),
        writerPromo(proj, {}),
        stageTools()),
      h("aside", { class: "rs-stack rs-plan-side" },
        h("div", { class: "rs-stats" }, [["Sources", sources().length, "library"], ["Sections", docs().length, "write"], ["Words", words(docs().map((d) => d.body).join(" ")), "write"]].map(([l, v, t]) => h("button", { type: "button", class: "rs-stat", onclick: () => toTab(t) }, h("b", null, v.toLocaleString("en-NG")), h("span", null, l)))),
        notesBlock(),
        h("details", { class: "rs-contrib-box" }, h("summary", null, icon("users"), `Who did what · You ${me} · Simrah ${sm}`),
          h("div", { class: "rs-contrib" }, h("div", { class: "rs-bar" }, h("i", { style: { width: `${Math.round((me / tot) * 100)}%` } })), h("div", { class: "rs-bar-l" }, h("span", null, `You · ${me}`), h("span", null, `Simrah · ${sm}`)),
            h("p", { class: "small muted" }, "Every step is logged so your AI-use declaration is honest. It is added when you export."))))));
  }
  /* v2.60 notes, section by section: one card for each place (a section of the paper, a tool, or general notes), in paper
     order. Simrah's notes from before are folded into one per place by "Tidy my notes", never losing what is written. */
  const placeOf = (it) => { const d = it.data || {}; if (d.key) return d.key; if (d.task) return `t:${d.task}`; return ""; };
  const placeLabel = (it) => { const k = placeOf(it); const slot = dat(it).slot; return k.startsWith("t:") ? slotLabel(slot) || "Tool" : slot === "general" || !slot ? "General" : slotLabel(slot) || "General"; };
  const dat = (it) => it.data || {};
  function notesBlock() {
    const notes = items.filter((i) => i.kind === "note");
    if (!notes.length) return null;
    const order = (it) => { const slot = dat(it).slot; const pi = PAPER_SLOTS.findIndex(([id]) => id === slot); return pi >= 0 ? pi : slot === "general" || !slot ? 99 : 50; };
    const sorted = notes.slice().sort((a, b) => order(a) - order(b) || String(a.created_at).localeCompare(String(b.created_at)));
    const keys = notes.filter((n) => n.author !== "learner").map(placeOf);
    // v2.64 also offered when a note still carries chat ("Sure! Here's…", "Let me know…")
    const chatty = notes.some((n) => n.author !== "learner" && (/^\s*(sure|certainly|of course|absolutely|here(?:'s| is| are))\b/i.test(n.body || "") || /(let me know|i hope this helps|would you like me to)[^\n]*\s*$/i.test(n.body || "")));
    const messy = chatty || keys.some((k) => !k) || new Set(keys).size < keys.length;
    const group = (it) => { const k = placeOf(it), slot = dat(it).slot; return it.author === "learner" && !k ? "mine" : PAPER_SLOTS.some(([id]) => id === slot) ? "paper" : k.startsWith("t:") ? "tools" : "general"; };
    const GROUP = [["paper", "Your paper, section by section"], ["tools", "From Simrah's tools"], ["general", "General notes"], ["mine", "Your own notes"]];
    const tidy = messy ? h("button", { type: "button", class: "rs-next rs-tidy", onclick: async (e) => { const b = e.currentTarget; if (!(await confirmDialog("Tidy my notes?", "Simrah’s notes are brought to one note for each section, with repeated text left out. Everything written in them is kept. Your own notes are not touched."))) return; b.disabled = true; try { const r = await api.post(`/api/research/projects/${proj.id}/notes/tidy`, {}); items = r.items; toast(r.removed ? `Tidied: ${r.removed} overlapping note${r.removed === 1 ? "" : "s"} folded in.` : "Notes are now one for each section."); draw(); } catch (er) { toast(er.message); b.disabled = false; } } },
      h("span", { class: "rs-act-ic on" }, icon("check")), h("span", { class: "rs-act-t" }, h("b", null, "Tidy my notes"), h("small", null, "Some notes overlap. Bring them to one note for each section."))) : null;
    return h("section", { class: "rs-stack rs-notes" }, h("h4", null, `Notes · ${notes.length}`), tidy,
      ...GROUP.flatMap(([g, label]) => { const list = sorted.filter((n) => group(n) === g); return list.length ? [h("h5", { class: "rs-notes-g" }, label), ...list.map(noteCard)] : []; }));
  }
  function noteCard(it) {
    const open = () => sheet(it.title || "Note", (close) => {
      const move = h("button", { class: "btn soft small", type: "button" }, icon("pen"), "Move to Write");
      move.addEventListener("click", async () => { try { const r = await api.post(`/api/research/items/${it.id}/to-write`, {}); items = items.filter((x) => x.id !== it.id); await reload(); close(); toast(r.section?.how === "same" ? "That is already in your paper." : `Moved into “${clip(r.section?.title, 40)}”.`); toTab("write", r.section?.id); } catch (e) { toast(e.message); } });
      const del = h("button", { class: "btn ghost small bad", type: "button" }, icon("trash"), "Delete");
      del.addEventListener("click", async () => { try { await api.delete(`/api/research/items/${it.id}`); items = items.filter((x) => x.id !== it.id); close(); draw(); } catch (e) { toast(e.message); } });
      return h("div", { class: "stack" }, mdEl(it.body || ""), h("div", { class: "rs-acts-row" }, move, del));
    });
    return h("button", { type: "button", class: "rs-note", onclick: open }, h("b", null, it.title || "Note"), h("small", null, `${placeLabel(it)} · ${WHO[it.author] || "You"} · ${ago(it.updated_at || it.created_at)}`), h("p", null, clip(plainPreview(it.body), 120)));
  }

  /* ---------- v2.30 Ask your library: questions answered from the papers themselves ---------- */
  const ASK_CHIPS = ["Summarise each paper in three lines", "What methods and samples did these studies use?", "What limitations do the authors state?", "Where do these papers agree and disagree?", "What gaps or future research do they mention?", "Which findings support my research question?"];
  function askSheet(only = null) {
    sheet(only?.length === 1 ? `Ask about S${sources().findIndex((s) => s.id === only[0]) + 1}` : "Ask your library", (close) => {
      const scope = h("select", { class: "input", "aria-label": "Which papers" }, h("option", { value: "" }, `All ${sources().length} papers in your library`), ...sources().map((s, i) => h("option", { value: s.id, selected: only?.[0] === s.id }, `S${i + 1} · ${clip(s.title, 70)}${String(s.body || "").length > 1500 ? "" : " (abstract only)"}`)));
      const q = h("textarea", { class: "input", rows: 3, maxlength: 2000, placeholder: "Ask anything about your papers: their methods, findings, definitions, limitations, where they disagree…" });
      const out = h("div", { class: "rs-compose-out" });
      const askBtn = h("button", { class: "btn big", type: "button" }, icon("sparkle"), "Ask");
      const ask = async (text) => { if (text) q.value = text; const query = q.value.trim(); if (!query) return toast("Type your question."); askBtn.disabled = true;
        out.replaceChildren(h("div", { class: "rs-working" }, h("span", { class: "rs-dots3" }, h("i"), h("i"), h("i")), "Simrah is reading your papers…"));
        try { const r = await post(`/api/research/projects/${proj.id}/ai`, { task: "askpaper", query, only: scope.value ? [scope.value] : null, nosave: true });
          out.replaceChildren(r.used?.length ? h("p", { class: "small muted" }, `Answered from ${r.used.map((n) => `S${n}`).join(", ")}`) : null, mdEl(r.text),
            h("div", { class: "rs-acts-row" }, h("button", { class: "btn small", type: "button", onclick: async (e) => { e.currentTarget.disabled = true; try { const it = await addItem("note", "From my library: " + clip(query, 50), `**Question:** ${query}\n\n${r.text}`, "simrah"); toast(it.how === "same" ? "Already in your notes." : `Saved in “${clip(it.title, 40)}”.`); } catch (er) { toast(er.message); } } }, icon("check"), "Save as note"),
              h("button", { class: "btn soft small", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(r.text); toast("Copied."); } catch { toast("Select the text to copy it."); } } }, icon("copy"), "Copy")));
        } catch (e) { out.replaceChildren(h("p", { class: "rs-ai-err" }, e.message)); } finally { askBtn.disabled = false; } };
      askBtn.addEventListener("click", () => ask());
      q.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) ask(); });
      if (!sources().length) return h("div", { class: "stack" }, h("p", null, "Your library is empty. Upload papers (PDF or Word) or add sources, then ask Simrah about them."), h("button", { class: "btn", type: "button", onclick: async () => { close(); const { uploadPapers } = await import("../research/importDraft.js"); uploadPapers(proj.id, { onDone: async () => { await reload(); draw(); } }); } }, icon("upload"), "Upload papers"));
      setTimeout(() => q.focus(), 50);
      return h("div", { class: "stack" }, h("p", { class: "small muted" }, "Simrah answers only from your papers (their full text when you uploaded them) and cites each point as [S#]."), scope, q,
        h("div", { class: "rs-chips" }, ASK_CHIPS.map((c) => h("button", { type: "button", class: "rs-chip", onclick: () => ask(c) }, c))), askBtn, out);
    });
  }

  /** v2.31 correct a source's title, authors, year, journal and DOI (or look them up). */
  function detailsSheet(it) {
    sheet("Source details", (close) => {
      const d = it.data || {};
      const t = h("input", { class: "input", value: it.title || "", maxlength: 300 }), a = h("input", { class: "input", value: (Array.isArray(d.authors) ? d.authors : [d.authors].filter(Boolean)).join("; "), placeholder: "Surname Initials; Surname Initials" }), y = h("input", { class: "input", value: d.year || "", inputmode: "numeric", maxlength: 4 }), v = h("input", { class: "input", value: d.venue || "", maxlength: 200, placeholder: "Journal or publisher" }), doi = h("input", { class: "input", value: d.doi || "", placeholder: "10.…" });
      const look = h("button", { class: "btn soft small", type: "button" }, icon("search"), "Look them up for me");
      look.onclick = async () => { look.disabled = true; try { const r = await post(`/api/research/items/${it.id}/details`, {}); if (r.changed) { it.data = r.data; a.value = (r.data.authors || []).join("; "); y.value = r.data.year || ""; v.value = r.data.venue || ""; doi.value = r.data.doi || ""; toast("Found the details."); } else toast("No match was found. Type them in."); } catch (e) { toast(e.message); } finally { look.disabled = false; } };
      const save = h("button", { class: "btn big", type: "button" }, icon("check"), "Save details");
      save.onclick = async () => { save.disabled = true; try { const r = await post(`/api/research/items/${it.id}/details`, { title: t.value, authors: a.value, year: y.value, venue: v.value, doi: doi.value }); it.data = r.data; it.title = t.value.trim() || it.title; close(); await reload(); draw(); toast("Saved."); } catch (e) { toast(e.message); save.disabled = false; } };
      return h("div", { class: "stack" }, h("label", { class: "field" }, h("span", null, "Title"), t), h("label", { class: "field" }, h("span", null, "Authors (separate with ;)"), a), h("div", { class: "hd-two" }, h("label", { class: "field" }, h("span", null, "Year"), y), h("label", { class: "field" }, h("span", null, "DOI"), doi)), h("label", { class: "field" }, h("span", null, "Journal or publisher"), v), look, save);
    });
  }

  /* ---------- Library ---------- */
  function drawLibrary() {
    const q = h("input", { class: "input", type: "search", placeholder: "Search papers or DOI", maxlength: 300, enterkeyhint: "search", "aria-label": "Search papers or paste a DOI" });
    const go2 = h("button", { class: "btn", type: "button" }, icon("search"), "Search"), found = h("div", { class: "rs-found" });
    const sortSel = h("select", { class: "input rs-sort", "aria-label": "Sort results" }, [["", "Most relevant"], ["cited", "Most cited"], ["recent", "Newest"]].map(([v, l]) => h("option", { value: v }, l)));
    const oaBox = h("input", { type: "checkbox", "aria-label": "Open access only" });
    // Which library number a paper already has (by DOI, OpenAlex id or title), so results say "In library · S3".
    const normT = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const inLibrary = (w) => { const s = sources(); const d = String(w.doi || "").toLowerCase(); const i = s.findIndex((x) => (d && String(x.data?.doi || "").toLowerCase() === d) || (w.id && x.data?.id === w.id) || (normT(w.title).length > 12 && normT(x.title) === normT(w.title))); return i + 1; };
    const markIn = (btn, n) => { btn.disabled = true; btn.classList.add("done"); btn.replaceChildren(icon("check"), document.createTextNode(`In library · S${n}`)); };
    const addWork = async (w, btn) => { btn.disabled = true; try {
      const it = await addItem("source", w.title, [w.abstract, w.authors?.join(", "), w.year].filter(Boolean).join("\n"), "learner", w);
      if (it.duplicate) { markIn(btn, it.number || inLibrary(w)); toast(`Already in your library as S${it.number || inLibrary(w)}.`); return; }
      markIn(btn, sources().length); toast(`Added as S${sources().length}.`); drawSaved(); } catch (e) { toast(e.message); btn.disabled = false; } };
    const workCard = (w) => { const add = h("button", { class: "btn soft small", type: "button" }, icon("plus"), "Add"); add.addEventListener("click", () => addWork(w, add));
      const n = inLibrary(w); if (n) markIn(add, n);
      return h("article", { class: "rs-work" }, h("b", null, w.title), h("small", null, [w.authors?.slice(0, 2).join(", ") + ((w.authors?.length || 0) > 2 ? " et al." : ""), w.year, w.venue, w.cited ? `${Number(w.cited).toLocaleString("en-NG")} citations` : "", w.openAccess ? "Open access" : ""].filter(Boolean).join(" · ")),
        w.abstract ? h("p", { class: "rs-work-abs" }, clip(w.abstract, 220)) : null, h("div", { class: "rs-acts-row" }, add, w.pdfUrl ? h("a", { class: "btn ghost small", href: w.pdfUrl, target: "_blank", rel: "noopener" }, icon("download"), "PDF") : w.doi ? h("a", { class: "btn ghost small", href: `https://doi.org/${w.doi}`, target: "_blank", rel: "noopener" }, icon("eye"), "DOI") : null)); };
    let page = 1, term = "", searching = false;
    const search = async (more = false) => { if (searching) return; if (!more) { term = q.value.trim(); page = 1; } if (!term) return toast("Type what you want to find.");
      searching = true; go2.disabled = true;
      const wait = h("div", { class: "rs-working" }, h("span", { class: "rs-dots3" }, h("i"), h("i"), h("i")), more ? "Loading more…" : "Searching the literature…");
      if (more) { found.querySelector(".rs-more")?.remove(); found.append(wait); } else found.replaceChildren(wait);
      try { const doi = /^(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)?(10\.\d{4,9}\/\S+)$/i.exec(term);
        const r = doi ? { works: [await api.get(`/api/research/work?doi=${encodeURIComponent(doi[1])}`)], meta: { count: 1 } }
          : await api.get(`/api/research/search?q=${encodeURIComponent(term)}&page=${page}${sortSel.value ? `&sort=${sortSel.value}` : ""}${oaBox.checked ? "&oa=1" : ""}`);
        wait.remove();
        const works = (r.works || []).filter(Boolean);
        if (!more) found.replaceChildren(works.length ? h("h4", null, r.meta?.count > works.length ? `About ${Number(r.meta.count).toLocaleString("en-NG")} papers` : `${works.length} result${works.length === 1 ? "" : "s"}`) : h("p", { class: "small muted" }, "Nothing found. Try fewer or different words, or turn off Open access only."));
        found.append(...works.map(workCard));
        if (r.meta?.more) found.append(h("button", { class: "btn ghost rs-more", type: "button", onclick: () => { page++; search(true); } }, icon("down"), "Load more results"));
      } catch (e) { wait.remove(); (more ? found.append.bind(found) : found.replaceChildren.bind(found))(h("p", { class: "rs-ai-err" }, e.message, " ", h("button", { class: "btn ghost small", type: "button", onclick: () => search(more) }, icon("refresh"), "Try again"))); if (more) page--; }
      finally { searching = false; go2.disabled = false; } };
    go2.addEventListener("click", () => search()); q.addEventListener("keydown", (e) => { if (e.key === "Enter") search(); });
    sortSel.addEventListener("change", () => { if (term) search(); }); oaBox.addEventListener("change", () => { if (term) search(); });
    const removeSource = async (it, n, close) => {
      const cited = docs().concat(items.filter((x) => x.kind === "note")).reduce((c, d) => c + (String(d.body || "").match(new RegExp(`\\bS${n}\\b(?![0-9])`, "g")) || []).length, 0);
      const later2 = sources().length - n;
      const msg = [cited ? `S${n} is cited ${cited} time${cited === 1 ? "" : "s"} in your writing; those become [citation needed].` : `S${n} isn't cited in your writing.`, later2 ? `S${n + 1} to S${n + later2} move down one number, and your text is updated to match.` : ""].filter(Boolean).join(" ");
      if (!(await confirmDialog(`Remove S${n} from your library?`, msg, "Remove", true))) return;
      try { const r = await api.delete(`/api/research/items/${it.id}`); close?.(); await reload(); draw(); toast(r?.renumbered ? `Removed. Citations updated in ${r.renumbered} item${r.renumbered === 1 ? "" : "s"}.` : "Removed."); } catch (e) { toast(e.message); }
    };
    const relatedTo = (it, box) => async (e) => { const b = e.currentTarget; b.disabled = true; box.replaceChildren(h("div", { class: "rs-working" }, h("span", { class: "rs-dots3" }, h("i"), h("i"), h("i")), "Finding related papers…"));
      try { const r = await api.get(`/api/research/related?id=${encodeURIComponent(it.data.id)}`); box.replaceChildren(...((r.works || []).length ? [h("h4", null, "Related papers"), ...r.works.map(workCard)] : [h("p", { class: "small muted" }, "No related papers were found for this one.")])); }
      catch (er) { box.replaceChildren(h("p", { class: "rs-ai-err" }, er.message)); } finally { b.disabled = false; } };
    const saved = h("div", { class: "rs-saved" });
    function drawSaved() { const s = sources();
      saved.replaceChildren(h("h4", null, `Your library · ${s.length}`), ...(s.length ? s.map((it, i) => h("article", { class: `rs-src-card${it.data?.anchor ? " is-anchor" : ""}` }, h("span", { class: "rs-sn" }, `S${i + 1}`),
        h("div", { class: "grow" }, h("b", null, it.title), it.data?.anchor ? h("span", { class: "rs-anchor-tag" }, icon("award"), `Anchor ${it.data.anchor.rank}`) : null, h("small", null, [it.data?.authors?.slice(0, 2).join(", "), it.data?.year, it.data?.venue].filter(Boolean).join(" · ") || "Added by you")),
        h("button", { class: "rs-icon-btn sm", type: "button", "aria-label": `Open source S${i + 1}`, onclick: () => sheet(`S${i + 1} · ${clip(it.title, 40)}`, (close) => { const rel = h("div", { class: "rs-related" });
          return h("div", { class: "stack" }, h("p", { class: "small muted" }, [it.data?.authors?.join(", "), it.data?.year, it.data?.venue, it.data?.doi ? `doi:${it.data.doi}` : ""].filter(Boolean).join(" · ")), mdEl(it.body || "No abstract saved."),
            h("div", { class: "rs-acts-row" }, it.data?.doi ? h("a", { class: "btn soft small", href: `https://doi.org/${it.data.doi}`, target: "_blank", rel: "noopener" }, icon("eye"), "Open paper") : null,
              h("button", { class: "btn small", type: "button", onclick: () => { close(); askSheet([it.id]); } }, icon("sparkle"), "Ask about this paper"),
              /^https:\/\/openalex\.org\/W\d+$/.test(it.data?.id || "") ? h("button", { class: "btn soft small", type: "button", onclick: relatedTo(it, rel) }, icon("layers"), "Related papers") : null,
              // v2.31 a source with no authors is looked up first (by DOI or title), so the reference isn't "Anonymous".
              h("button", { class: "btn small", type: "button", onclick: async () => { try { if (!(it.data?.authors || []).length) { const r = await post(`/api/research/items/${it.id}/details`, {}); if (r.data) it.data = r.data; } const ref = reference(it, style()).replace(/<[^>]+>/g, "").replace(/&amp;/g, "&"); await navigator.clipboard.writeText(ref); toast(/^Anonymous/.test(ref) ? "Copied, but the authors are unknown: tap Edit details to add them." : `Reference copied (${style()}).`); } catch (e) { toast(e.message || "Couldn't copy here."); } } }, icon("copy"), "Copy reference"),
              h("button", { class: "btn ghost small", type: "button", onclick: () => { close(); detailsSheet(it); } }, icon("edit"), "Edit details"),
              h("button", { class: "btn ghost small bad", type: "button", onclick: () => removeSource(it, i + 1, close) }, icon("trash"), "Remove")), rel); }) }, icon("next")))) : [h("p", { class: "small muted" }, "Nothing saved yet. Search above and tap Add. Simrah cites only what is in your library, as [S1], [S2]…")])); }
    drawSaved();
    const manual = h("button", { class: "btn ghost small", type: "button", onclick: () => sheet("Add a source yourself", (close) => { const t = h("input", { class: "input", maxlength: 300, placeholder: "Title" }), a = h("input", { class: "input", maxlength: 200, placeholder: "Authors, separated by commas" }), y = h("input", { class: "input", inputmode: "numeric", maxlength: 4, placeholder: "Year" }), n = h("textarea", { class: "input", rows: 4, maxlength: 6000, placeholder: "Abstract or your notes" });
      const ok = h("button", { class: "btn big", type: "button" }, icon("plus"), "Add to library"); ok.addEventListener("click", async () => { if (!t.value.trim()) return toast("Add a title."); const yr = Number(y.value); if (y.value.trim() && !(yr >= 1400 && yr <= new Date().getFullYear() + 1)) return toast("Check the year."); ok.disabled = true;
        try { const it = await addItem("source", t.value.trim(), n.value.trim(), "learner", { title: t.value.trim(), authors: a.value.split(",").map((x) => x.trim()).filter(Boolean), year: yr || null, abstract: n.value.trim() }); close(); draw(); toast(it.duplicate ? `Already in your library as S${it.number}.` : `Added as S${sources().length}.`); } catch (e) { toast(e.message); ok.disabled = false; } });
      return h("div", { class: "stack" }, t, a, y, n, ok); }) }, icon("plus"), "Add by hand");
    // v2.25 papers the researcher already has (PDF or Word) join the library with their full text.
    const uploadBtn = h("button", { class: "btn soft small", type: "button", onclick: async () => { const { uploadPapers } = await import("../research/importDraft.js"); uploadPapers(proj.id, { onDone: async () => { await reload(); draw(); } }); } }, icon("upload"), "Upload papers (PDF or Word)");
    // v2.30 the two big things to do with papers: ask them questions, and find the gaps they leave.
    const power = h("div", { class: "rs-lib-power" },
      h("button", { type: "button", class: "rs-power ask", onclick: () => askSheet() }, h("span", { class: "rs-power-ic" }, icon("sparkle")), h("span", null, h("b", null, "Ask your library"), h("small", null, "Questions answered from your papers, with [S#] citations"))),
      h("a", { class: "rs-power gap", href: `/research/gaps?p=${proj.id}`, "data-link": "" }, h("span", { class: "rs-power-ic" }, icon("target")), h("span", null, h("b", null, "Find the gaps"), h("small", null, "Review papers, compare with published work, build your study"))));
    content.replaceChildren(h("div", { class: "rs-stack" }, anchors(), power, h("div", { class: "rs-searchbar" }, q, go2),
      h("div", { class: "rs-filters" }, sortSel, h("label", { class: "rs-check" }, oaBox, h("span", null, "Open access only"))),
      h("p", { class: "small muted" }, "Search by topic, or paste a DOI. Results come from OpenAlex, with millions of papers. Or upload papers you already have."), found, saved, h("div", { class: "rs-acts-row" }, uploadBtn, manual),
      h("h4", null, "Work with your library"), toolGrid(["summarise", "matrix", "evidence", "deepsearch", "claimcheck", "refcheck", "paraphrase"])));
    if (new URLSearchParams(location.search).get("ask") === "1") { history.replaceState(history.state, "", location.pathname); setTimeout(() => askSheet(), 60); }
  }

  /* ---------- Write: list and a real editor ---------- */
  let writeView = "sections";
  function drawWrite() {
    if (editing) return drawEditor(items.find((i) => i.id === editing));
    const seg = h("div", { class: "rx-switch", role: "tablist" }, [["sections", "Sections", "pen"], ["paper", "Paper preview", "eye"]].map(([k, l, ic]) => h("button", { type: "button", role: "tab", "aria-selected": String(writeView === k), class: writeView === k ? "on" : "", onclick: () => { writeView = k; draw(); } }, icon(ic), l)));
    (writeView === "paper" ? drawPaper : drawDocs)(); content.prepend(seg);
  }
  const localDraft = (id) => { try { return !!localStorage.getItem(`rs-draft-${id}`); } catch { return false; } };
  let moving = false;
  async function move(list, i, step) {
    if (moving) return; moving = true;
    const ids = list.map((d) => d.id); [ids[i], ids[i + step]] = [ids[i + step], ids[i]];
    try { await post(`/api/research/projects/${proj.id}/order`, { ids }); await reload(); draw(); }
    catch (e) { toast(e.message); } finally { moving = false; }
  }
  function drawDocs() {
    const list = docs();
    const mk = async (title) => { try { const it = await addItem("section", title, "", "learner"); editing = it.id; draw(); } catch (e) { toast(e.message); } };
    content.replaceChildren(h("div", { class: "rs-stack" },
      h("div", { class: "rs-chips" }, (isArticle() ? ARTICLE_TEMPLATES : TEMPLATES).map((t) => h("button", { type: "button", class: "rs-chip", onclick: () => mk(t) }, icon("plus"), t)), isArticle() ? h("button", { type: "button", class: "rs-chip", onclick: async () => { const have = new Set(docs().map((d) => d.title.toLowerCase())); for (const t of ARTICLE_SKELETON) if (!have.has(t.toLowerCase())) await addItem("section", t, "", "learner"); draw(); toast("The article layout is ready."); } }, icon("list"), "Add all article sections") : null, h("button", { type: "button", class: "rs-chip", onclick: () => sheet("New section", (close) => { const have = new Set(docs().map((d) => d.title.toLowerCase())); const t = h("input", { class: "input", maxlength: 200, placeholder: "Or type your own title" }); const ok = h("button", { class: "btn big", type: "button" }, "Create"); ok.addEventListener("click", () => { close(); mk(t.value.trim() || "Untitled"); }); const more = (isArticle() ? ARTICLE_MORE : THESIS_MORE).filter((x) => !have.has(x.toLowerCase())); return h("div", { class: "stack" }, more.length ? h("div", { class: "rs-chips" }, more.map((x) => h("button", { type: "button", class: "rs-chip", onclick: () => { close(); mk(x); } }, icon("plus"), x))) : null, t, ok); }) }, icon("plus"), "Other"),
        // v2.25 a draft already written elsewhere: its sections land here, in order, and the work carries on.
        h("button", { type: "button", class: "rs-chip rs-chip-import", onclick: async () => { const { importDraftSheet } = await import("../research/importDraft.js"); importDraftSheet({ projectId: proj.id, kind: proj.meta?.kind || "research", onDone: async () => { await reload(); writeView = "sections"; draw(); } }); } }, icon("upload"), "Import my draft (Word or PDF)")),
      // v2.22 sections can be put in order (it is the order of the paper and of every export).
      list.length ? h("div", { class: "rs-docs" }, list.map((d, i) => h("div", { class: "rs-doc-row" },
        h("button", { type: "button", class: "rs-doc", onclick: () => { editing = d.id; draw(); } }, h("div", { class: "rs-doc-top" }, h("b", null, `${i + 1}. ${d.title || "Untitled"}`), h("span", { class: "rs-who " + d.author }, WHO[d.author] || "You")),
          h("p", null, clip(plainPreview(d.body), 130) || "Empty. Tap to start writing."), h("small", null, `${words(d.body).toLocaleString("en-NG")} words · ${ago(d.updated_at)}${localDraft(d.id) ? " · unsaved changes on this device" : ""}`)),
        list.length > 1 ? h("div", { class: "rs-doc-move" },
          h("button", { class: "rs-icon-btn sm", type: "button", "aria-label": `Move ${d.title || "section"} up`, disabled: i === 0, onclick: () => move(list, i, -1) }, icon("up")),
          h("button", { class: "rs-icon-btn sm", type: "button", "aria-label": `Move ${d.title || "section"} down`, disabled: i === list.length - 1, onclick: () => move(list, i, 1) }, icon("down"))) : null)))
        : h("div", { class: "rs-empty tight" }, icon("pen"), h("b", null, "Start your first section"), h("span", null, "Pick a section above, or let Simrah draft one for you.")),
      shelves(),
      h("h4", null, "Have Simrah write with you"), toolGrid(["draft", "review", "method", "abstract"]),
      // v2.33 check a section before it goes to a supervisor: critique, natural voice and plagiarism.
      h("h4", null, "Check your writing"),
      h("div", { class: "rs-check-row" }, [["critique", "Critique", "eye"], ["humanize", "Natural voice", "user"], ["plagiarism", "Plagiarism", "shield"]].map(([k, l, ic]) => h("a", { class: "btn soft small", href: `/research/${k}?p=${proj.id}${list[0] ? `&item=${list[0].id}` : ""}`, "data-link": "" }, icon(ic), l)))));
  }
  /* v2.33 Simrah's resources: everything she made that is not a section of the paper, filed on shelves. */
  async function fileItem(it, slot) {
    const patch = { data: { ...(it.data || {}), slot } };
    // v2.50 when Simrah's text moves into the paper, the cleaning engine takes her notes and placeholders out first.
    if (it.author !== "learner" && PAPER_SLOTS.some(([id]) => id === slot) && String(it.body || "").trim()) {
      const c = cleanBody(it.body, { title: it.title });
      if (c.removed.length && c.body) { patch.body = c.body; toast(`Tidied for your paper: ${c.removed.length} note${c.removed.length === 1 ? "" : "s"}, placeholder${c.removed.length === 1 ? "" : "s"} or repeat${c.removed.length === 1 ? "" : "s"} removed.`); }
    }
    const r = await api.patch(`/api/research/items/${it.id}`, patch);
    it.data = r.data; it.updated_at = r.updated_at; if (patch.body) it.body = r.body ?? patch.body;
  }
  function fileSheet(it) {
    sheet(`File “${clip(it.title || "Untitled", 36)}”`, (close) => {
      const now = slotOf(it);
      const pick = (id, label, ic, hint) => h("button", { type: "button", class: "rs-file-opt" + (now === id ? " on" : ""), onclick: async () => { try { await fileItem(it, id); close(); draw(); toast(inPaper(it) ? `Now in your paper as ${label}.` : `Filed on the ${label} shelf.`); } catch (e) { toast(e.message); } } }, icon(ic), h("span", null, h("b", null, label), h("small", null, hint)));
      return h("div", { class: "stack" }, h("p", { class: "small muted" }, "Choose where this belongs. Paper sections appear in Paper preview and in every export; shelves are Simrah's working material and are not exported."),
        h("h4", null, "Your paper"), ...PAPER_SLOTS.map(([id, label]) => pick(id, label, "pen", "A section of the paper")),
        h("h4", null, "Resources"), ...RESOURCE_SHELVES.map(([id, label, ic]) => pick(id, label, ic, "Working material, not exported")));
    });
  }
  async function splitItem(it) {
    const parts = splitByHeadings(it.body);
    if (parts.length < 2) return toast("This one has no separate sections to split.");
    const existing = docs();
    let filled = 0, made = 0;
    try {
      const seen = new Set(existing.flatMap((d) => cleanBody(d.body).body.split(/\n\n+/).map((x) => x.replace(/[^a-z0-9]/gi, "").toLowerCase()).filter((x) => x.length > 50)));
      for (const raw of parts) {
        // v2.50 Simrah's notes, placeholders and anything already in the paper are left out before filing.
        const c = cleanBody(raw.body, { title: raw.title });
        const body = c.body.split(/\n\n+/).filter((x) => { const k = x.replace(/[^a-z0-9]/gi, "").toLowerCase(); if (k.length > 50 && seen.has(k)) return false; if (k.length > 50) seen.add(k); return true; }).join("\n\n").trim();
        if (!body) continue;
        const p = { ...raw, body };
        const home = p.slot === "own" ? null : existing.find((d) => slotOf(d) === p.slot);
        if (home && !String(home.body || "").trim()) { const r = await api.patch(`/api/research/items/${home.id}`, { body: p.body, author: "simrah", data: { ...(home.data || {}), slot: p.slot, from: it.id } }); Object.assign(home, { body: r.body, author: r.author, updated_at: r.updated_at, data: r.data }); filled++; }
        else if (home) { const joined = `${home.body.trim()}\n\n${p.body}`; const r = await api.patch(`/api/research/items/${home.id}`, { body: joined, author: home.author === "learner" ? "both" : home.author }); Object.assign(home, { body: r.body, author: r.author, updated_at: r.updated_at }); filled++; }
        else { await addItem("section", p.title, p.body, "simrah", { slot: p.slot === "own" ? "other" : p.slot, from: it.id }); made++; }
      }
      await reload(); draw();
      toast(`Sorted into your paper: ${filled} added to a section you already have, ${made} new. Notes and repeats left out.`);
    } catch (e) { toast(e.message); }
  }
  function shelves() {
    const shelf = resourceShelves(allDocs());
    if (!shelf.length) return null;
    return h("div", { class: "rs-shelves" },
      h("h4", null, `Simrah's resources · ${resources().length}`),
      h("p", { class: "small muted" }, "Searches, plans and whole-paper drafts Simrah made are kept here, not among your paper's sections. Move any of them into the paper, or split a long draft into its sections."),
      ...shelf.map((sh) => h("details", { class: "rs-shelf", open: sh.items.length <= 3 }, h("summary", null, icon(sh.ic), h("b", null, sh.label), h("small", null, String(sh.items.length))),
        ...sh.items.map((d) => h("div", { class: "rs-res" },
          h("button", { type: "button", class: "rs-res-main", onclick: () => { editing = d.id; draw(); } }, h("b", null, d.title || "Untitled"), h("small", null, `${words(d.body).toLocaleString("en-NG")} words · ${ago(d.updated_at)}`)),
          h("div", { class: "rs-res-acts" },
            splitByHeadings(d.body).length >= 2 ? h("button", { type: "button", class: "btn soft small", onclick: () => splitItem(d) }, icon("layers"), "Split into sections") : null,
            h("button", { type: "button", class: "btn ghost small", onclick: () => fileSheet(d) }, icon("next"), "File under…")))))));
  }
  function drawEditor(it) {
    leaveEditor?.({ save: true });
    if (!it) { editing = null; return drawDocs(); }
    const title = h("input", { class: "rx-ed-title", value: it.title || "", maxlength: 300, placeholder: "Section title", "aria-label": "Section title" });
    const doc = h("div", { class: "rx-doc", dir: /^(Arabic|Urdu)$/.test(profile().researchLanguage || "") ? "rtl" : "auto", lang: { Arabic: "ar", Urdu: "ur", French: "fr", Hausa: "ha", Yoruba: "yo", Igbo: "ig", Igala: "igl" }[profile().researchLanguage] || null, contenteditable: "true", role: "textbox", "aria-multiline": "true", "aria-label": "Section text", spellcheck: "true", "data-ph": "Start writing. Select any sentence, then choose a Simrah tool to polish, shorten, expand or check it." });
    doc.innerHTML = mdToHtml(it.body || "");
    const status = h("button", { class: "rx-ed-status", type: "button", title: "Save now (Ctrl+S)" }, "Saved"), count = h("span", null);
    const result = h("div", { class: "rx-ed-result hidden" });
    const notice = h("div", { class: "rx-ed-notice", hidden: true, role: "status" });
    const value = () => htmlToMd(doc);
    const upd = () => { count.textContent = `${words(doc.innerText).toLocaleString("en-NG")} words`; doc.classList.toggle("empty", !doc.innerText.trim()); };

    /*
     * v2.22 saving you can trust:
     *  - one save at a time; typing during a save queues one more save with the newest text
     *  - every change is kept on this device until the server has it (restored when the section is opened again)
     *  - leaving the section, switching app or closing the tab saves first; closing with unsaved work asks first
     *  - a save over a newer copy from another device or tab is refused and you choose which version to keep
     */
    const draftKey = `rs-draft-${it.id}`;
    let base = it.updated_at, saving = null, again = false, t = 0, unsaved = false;
    const backup = () => { try { localStorage.setItem(draftKey, JSON.stringify({ title: title.value, body: value(), base, at: Date.now() })); } catch { /* storage full or private: the server save still runs */ } };
    const clearBackup = () => { try { localStorage.removeItem(draftKey); } catch { /* fine */ } };
    const setStatus = (text, tone = "") => { status.textContent = text; status.className = "rx-ed-status" + (tone ? ` ${tone}` : ""); };
    const stamp = () => new Date().toLocaleTimeString("en-NG", { hour: "numeric", minute: "2-digit" });
    async function persist(author, { force = false } = {}) {
      clearTimeout(t);
      if (saving) { again = true; return saving; }
      const body = value(), ttl = title.value;
      if (!force && !author && body === (it.body || "") && ttl === (it.title || "")) { unsaved = false; clearBackup(); setStatus("Saved"); return true; }
      setStatus("Saving…");
      saving = (async () => {
        try {
          const r = await api.patch(`/api/research/items/${it.id}`, { title: ttl, body, baseUpdatedAt: base, ...(force ? { force: true } : {}), ...(author ? { author } : {}) });
          it.title = r.title; it.body = r.body; if (r.author) it.author = r.author; it.updated_at = r.updated_at; base = r.updated_at;
          if (value() === body && title.value === ttl) { unsaved = false; clearBackup(); }
          setStatus(`Saved ${stamp()}`, "ok");
          return true;
        } catch (e) {
          backup();
          if (e.status === 409) { setStatus("Changed elsewhere", "bad"); conflict(); }
          else if (e.status === 404) { setStatus("Section deleted elsewhere", "bad"); notice.hidden = false; notice.replaceChildren(icon("shield"), h("span", null, "This section was deleted on another device. Your text is kept on this device."), h("button", { class: "btn small", type: "button", onclick: async () => { try { const n = await addItem("section", title.value || "Recovered section", value(), it.author); clearBackup(); editing = n.id; drawEditor(n); toast("Saved as a new section."); } catch (er) { toast(er.message); } } }, "Save as new section")); }
          else if (e.status === 413) { setStatus("Too long to save", "bad"); toast(e.message); }
          else setStatus(e.status === 0 ? "Offline · kept on this device" : "Not saved · tap to retry", "bad");
          return false;
        } finally {
          saving = null;
          if (again) { again = false; persist(); }
        }
      })();
      return saving;
    }
    const later = () => { unsaved = true; setStatus("Editing…"); clearTimeout(t); t = setTimeout(() => { backup(); persist(); }, 900); };
    async function conflict() {
      let theirs = null;
      try { const d = await api.get(`/api/research/projects/${proj.id}`); theirs = (d.items || []).find((x) => x.id === it.id); } catch { /* shown as unavailable */ }
      const mine = value();
      sheet("This section changed elsewhere", (close) => h("div", { class: "stack" },
        h("p", { class: "small muted" }, "It was saved on another device or tab after you opened it here. Choose what to keep; nothing is lost until you choose."),
        theirs ? h("details", { class: "rx-conflict" }, h("summary", null, `The other version · ${words(theirs.body).toLocaleString("en-NG")} words · ${ago(theirs.updated_at)}`), mdEl(clip(theirs.body || "", 3000))) : h("p", { class: "small muted" }, "The other version couldn't be loaded just now."),
        h("button", { class: "btn", type: "button", onclick: async () => { close(); await persist(undefined, { force: true }); } }, icon("check"), "Keep mine (replace the other)"),
        theirs ? h("button", { class: "btn soft", type: "button", onclick: () => { close(); it.body = theirs.body; it.title = theirs.title; base = it.updated_at = theirs.updated_at; doc.innerHTML = mdToHtml(theirs.body || ""); title.value = theirs.title || ""; unsaved = false; clearBackup(); upd(); setStatus("Loaded the other version", "ok"); } }, icon("download"), "Use the other version") : null,
        h("button", { class: "btn ghost", type: "button", onclick: async () => { close(); try { const copy = await addItem("section", `${title.value || "Untitled"} (my copy)`, mine, it.author); clearBackup(); if (theirs) { it.body = theirs.body; base = it.updated_at = theirs.updated_at; } unsaved = false; toast("Your version is saved as a new section."); editing = copy.id; drawEditor(copy); } catch (e) { toast(e.message); } } }, icon("layers"), "Keep both")));
    }
    // An unsaved copy on this device from last time: restore it (or ask, if the server copy changed since).
    try {
      const d = JSON.parse(localStorage.getItem(draftKey) || "null");
      if (d && typeof d.body === "string" && (d.body !== (it.body || "") || d.title !== (it.title || ""))) {
        const when = new Date(d.at).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
        if (d.base === it.updated_at) { doc.innerHTML = mdToHtml(d.body); title.value = d.title ?? title.value; unsaved = true; notice.hidden = false; notice.replaceChildren(icon("refresh"), h("span", null, `Restored changes you made on ${when} that hadn't been saved yet.`)); setTimeout(() => persist(), 50); }
        else { notice.hidden = false; notice.replaceChildren(icon("shield"), h("span", null, `This device has unsaved changes from ${when}, but the section has changed since.`),
          h("button", { class: "btn small", type: "button", onclick: () => { doc.innerHTML = mdToHtml(d.body); title.value = d.title ?? title.value; notice.hidden = true; upd(); persist(undefined, { force: true }); } }, "Use them"),
          h("button", { class: "btn ghost small", type: "button", onclick: () => { clearBackup(); notice.hidden = true; } }, "Discard")); }
      } else if (d) clearBackup();
    } catch { clearBackup(); }

    doc.addEventListener("input", () => { upd(); later(); }); title.addEventListener("input", later); status.addEventListener("click", () => persist());
    doc.addEventListener("paste", (e) => { const tx = e.clipboardData?.getData("text/plain"); if (tx == null) return; e.preventDefault(); document.execCommand("insertHTML", false, mdToHtml(tx).replace(/<p><br><\/p>$/, "")); });
    let saved = null; // the selection survives taps on the toolbar and on a phone's selection handles
    const onSel = () => { const sl = getSelection(); if (sl.rangeCount && doc.contains(sl.anchorNode)) saved = sl.getRangeAt(0).cloneRange(); };
    const onKey = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); backup(); persist(); } };
    const onHide = () => { if (document.visibilityState === "hidden" && unsaved) { backup(); persist(); } };
    const onLeavePage = (e) => { if (unsaved || saving) { backup(); persist(); e.preventDefault(); e.returnValue = ""; } };
    document.addEventListener("selectionchange", onSel);
    document.addEventListener("visibilitychange", onHide);
    addEventListener("beforeunload", onLeavePage);
    addEventListener("pagehide", onHide);
    doc.addEventListener("keydown", onKey); title.addEventListener("keydown", onKey);
    leaveEditor = ({ save = true } = {}) => {
      leaveEditor = null;
      document.removeEventListener("selectionchange", onSel);
      document.removeEventListener("visibilitychange", onHide);
      removeEventListener("beforeunload", onLeavePage);
      removeEventListener("pagehide", onHide);
      clearTimeout(t);
      if (save && unsaved) { backup(); return persist(); }
      return Promise.resolve(true);
    };
    const picked = () => (saved && !saved.collapsed ? saved.toString().trim() : "");
    const putHtml = (htm, mode) => {
      doc.focus(); const sl = getSelection(); sl.removeAllRanges();
      if (mode === "replace-all") { doc.innerHTML = htm; return; }
      if (!saved) { const r = document.createRange(); r.selectNodeContents(doc); r.collapse(false); saved = r; }
      const r = saved.cloneRange(); if (mode === "after") r.collapse(false); else r.deleteContents();
      const frag = r.createContextualFragment(htm); r.insertNode(frag); sl.addRange(r);
    };
    const fmt = (cmd, val) => { doc.focus(); if (saved) { const sl = getSelection(); sl.removeAllRanges(); sl.addRange(saved); } document.execCommand(cmd, false, val); upd(); later(); };
    const FM = [["B", "Bold", () => fmt("bold"), "b"], ["I", "Italic", () => fmt("italic"), "i"], ["H2", "Heading", () => fmt("formatBlock", "h2")], ["H3", "Subheading", () => fmt("formatBlock", "h3")], ["¶", "Paragraph", () => fmt("formatBlock", "p")],
      ["list", "Bullet list", () => fmt("insertUnorderedList")], ["1.", "Numbered list", () => fmt("insertOrderedList")], ["quote", "Quote", () => fmt("formatBlock", "blockquote")], ["undo", "Undo", () => fmt("undo")], ["redo", "Redo", () => fmt("redo")]];
    const citeBtn = h("button", { type: "button", class: "rx-fm cite", "aria-label": "Insert citation", onmousedown: (e) => e.preventDefault(), onclick: () => {
      const s = sources(); if (!s.length) return toast("Add sources in Library first.");
      sheet("Cite a source", (close) => h("div", { class: "rx-pick" }, s.map((x, i) => h("button", { type: "button", onclick: () => { close(); fmt("insertText", ` [S${i + 1}]`); } }, h("b", null, `S${i + 1} · ${clip(x.title, 60)}`), h("small", null, [x.data?.authors?.slice(0, 2).join(", "), x.data?.year].filter(Boolean).join(" · ") || "Your source"), icon("next")))));
    } }, icon("quote"), "Cite");
    const fmtBar = h("div", { class: "rx-fmt", role: "toolbar", "aria-label": "Formatting" }, FM.map(([l, name, fn, cls]) => h("button", { type: "button", class: "rx-fm " + (cls || ""), "aria-label": name, title: name, onmousedown: (e) => e.preventDefault(), onclick: fn }, ["list", "quote"].includes(l) ? icon(l) : l === "undo" ? "↶" : l === "redo" ? "↷" : l)), citeBtn);
    const AI = [["humanize", "Natural voice", "user", 1], ["rewrite", "Improve", "edit"], ["continue", "Continue", "next"], ["shorten", "Shorten", "list"], ["expand", "Expand", "plus"], ["proofread", "Proofread", "check"], ["cite", "Find citations", "quote"], ["critique", "Critique", "eye"]];
    const REPL = ["rewrite", "shorten", "expand", "humanize", "proofread"];
    const runAi = async (task) => {
      const part = picked(), text = part || value(); if (!text) return toast("Write a little first, or select some text.");
      const was = [...bar.querySelectorAll("button")]; was.forEach((b) => (b.disabled = true)); result.classList.remove("hidden"); result.replaceChildren(h("div", { class: "rs-working" }, h("span", { class: "rs-dots3" }, h("i"), h("i"), h("i")), part ? "Working on your selection…" : "Working on your section…"));
      try {
        const r = await post(`/api/research/projects/${proj.id}/ai`, { task, text, nosave: true, section: it.title });
        const done = (mode) => { if (mode === "replace") (part ? putHtml(mdToHtml(r.text).replace(/^<p>([\s\S]*)<\/p>$/, "$1"), "replace") : putHtml(mdToHtml(r.text), "replace-all")); else putHtml(mdToHtml(r.text), part ? "after" : "after"); upd(); result.classList.add("hidden"); persist(it.author === "learner" ? "both" : it.author); toast("Done. Read it over and make it yours."); };
        result.replaceChildren(h("div", { class: "rs-ed-res-h" }, h("b", null, AI.find((a) => a[0] === task)[1]), h("button", { class: "rs-icon-btn sm", type: "button", "aria-label": "Close", onclick: () => result.classList.add("hidden") }, icon("close"))), mdEl(r.text),
          h("div", { class: "rs-acts-row" }, REPL.includes(task) ? h("button", { class: "btn small", type: "button", onclick: () => done("replace") }, icon("check"), part ? "Replace selection" : "Replace text") : null,
            task === "continue" || REPL.includes(task) ? h("button", { class: "btn soft small", type: "button", onclick: () => done("after") }, icon("plus"), "Insert below") : null,
            h("button", { class: "btn ghost small", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(r.text); toast("Copied."); } catch { toast("Select the text to copy it."); } } }, icon("copy"), "Copy")));
      } catch (e) { result.replaceChildren(h("p", { class: "rs-ai-err" }, e.message)); } finally { was.forEach((b) => (b.disabled = false)); }
    };
    const bar = h("div", { class: "rx-ai", role: "toolbar", "aria-label": "Simrah writing tools" }, h("span", { class: "rx-ai-l" }, icon("sparkle"), "Simrah"), AI.map(([k, l, ic, hot]) => h("button", { type: "button", class: "rx-aichip" + (hot ? " hot" : ""), onmousedown: (e) => e.preventDefault(), onclick: () => runAi(k) }, icon(ic), l)));
    const back = h("button", { class: "rs-pill-btn", type: "button", onclick: async () => {
      back.disabled = true;
      const ok = await (leaveEditor ? leaveEditor({ save: true }) : true);
      if (ok === false) toast("Not saved to your account yet. The text is kept on this device and comes back when you open the section.");
      editing = null; draw();
    } }, icon("back"), "Sections");
    const del = h("button", { class: "rs-icon-btn sm", type: "button", "aria-label": "Delete section", onclick: async () => {
      if (!(await confirmDialog("Delete this section?", `“${clip(title.value || "Untitled", 60)}” and its ${words(doc.innerText).toLocaleString("en-NG")} words will be deleted. This can't be undone.`, "Delete", "hold"))) return;
      clearTimeout(t);
      try { await api.delete(`/api/research/items/${it.id}`); leaveEditor?.({ save: false }); clearBackup(); items = items.filter((x) => x.id !== it.id); editing = null; draw(); toast("Section deleted."); }
      catch (e) { toast(e.message); }
    } }, icon("trash"));
    content.replaceChildren(h("div", { class: "rx-editor" }, h("div", { class: "rs-ed-top" }, back, h("span", { class: "rs-who " + it.author }, WHO[it.author] || "You"), h("span", { class: "grow" }), count, status, del), notice, h("div", { class: "rx-tools" }, fmtBar, bar), result, h("div", { class: "rx-paperwrap" }, title, doc)));
    upd();
  }
  /* v2.79 the paper's logo, header, footer and watermark: loaded once, used by the preview and every export */
  let layout = null, layoutInherited = false;
  const loadLayout = async () => { try { const r = await api.get(`/api/research/projects/${proj.id}/layout`); layout = r.layout; layoutInherited = !!r.inherited; } catch { layout = null; } };
  const editLayout = (after) => layoutSheet({ projectId: proj.id, layout: layout || undefined, inherited: layoutInherited, title: proj.title, author: state.user?.name || "", onSave: (l) => { layout = l; layoutInherited = false; if (after) after(); else if (tab === "write") draw(); } });
  function drawPaper() {
    const raw = docs(), src = sources(), st = style();
    // v2.50 Paper preview shows the paper as it will be exported: clean, without repeats, in order.
    const tidy = cleanPaper(raw, { project: proj, sources: src }), list = tidy.sections, total = list.reduce((n, d) => n + words(d.body), 0);
    const KIND = { research: "Thesis or dissertation", journal: "Journal article", publication: "Publication" }[proj.meta?.kind || "research"];
    const sec = list.map((d) => h("section", { class: "rx-psec" }, h("h2", null, d.title || "Untitled"), h("div", { class: "rx-pbody", html: d.body ? mdToHtml(citeText(d.body, src, st)) : "<p>Empty section</p>" }), h("button", { type: "button", class: "rx-pedit", onclick: () => toTab("write", d.id) }, icon("edit"), "Edit")));
    const dropped = new Set(tidy.refs.dupes.map((d) => d.source)), flagged = new Map(tidy.refs.doubtful.map((d) => [d.source, d.why]));
    const refs = src.filter((x) => !dropped.has(x)).map((x) => reference(x, st) + (flagged.has(x) ? ` <span class="rx-flag">(check: ${flagged.get(x)})</span>` : ""));
    const changed = tidy.report.total > 0 && raw.some((d) => d.author !== "learner" || tidy.removed.length);
    const tidyCard = changed ? h("div", { class: "rx-tidy" }, h("span", null, icon("sparkle")), h("div", null, h("b", null, "Paper cleaner"), h("small", null, describeReport(tidy.report)),
      h("div", { class: "rs-check-row" }, h("button", { type: "button", class: "btn small", onclick: () => tidyNow(tidy, raw) }, icon("check"), "Apply to my sections"))))
      : (raw.length ? h("div", { class: "rx-tidy ok" }, h("span", null, icon("check")), h("div", null, h("b", null, "Paper cleaner"), h("small", null, "Clean: nothing to remove, sections in order."))) : null);
    const first = list[0] && (list[0].ids?.[0] || list[0].id);
    const lay = isPlain(layout) ? null : layout;
    const layoutBar = h("div", { class: "rx-layoutbar" }, h("span", { class: "t" }, h("b", null, lay ? "Logo, header, footer and watermark" : "Add your institution's logo"), lay ? "Shown below and in every Word and PDF export." : "Upload it once. Simrah places and aligns it on the title page, and adds headers, footers, page numbers and a watermark."), h("button", { type: "button", class: "btn small soft", onclick: () => editLayout() }, icon("sliders"), lay ? "Edit layout" : "Set up layout"));
    const checks = raw.length ? h("div", { class: "rs-check-row" }, [["critique", "Critique", "eye"], ["humanize", "Natural voice", "user"], ["plagiarism", "Plagiarism", "shield"]].map(([k, l, ic]) => h("a", { class: "btn soft small", href: `/research/${k}?p=${proj.id}${first ? `&item=${first}` : ""}`, "data-link": "" }, icon(ic), l))) : null;
    content.replaceChildren(h("div", { class: "rx-stack" }, tidyCard, checks,
      h("div", { class: "rx-paperhead" }, h("span", null, `${KIND}${proj.meta?.venue ? " · " + proj.meta.venue : ""}`), h("b", null, `${total.toLocaleString("en-NG")} words · ${list.length} section${list.length === 1 ? "" : "s"} · ${src.length} source${src.length === 1 ? "" : "s"}`)),
      layoutBar,
      h("article", { class: "rx-sheet" },
        ...(lay ? [lay.watermark === "text" ? h("div", { class: "pl-wm text " + lay.watermarkStrength }, lay.watermarkText || "DRAFT") : lay.watermark === "logo" && lay.logo ? h("img", { class: "pl-wm logo " + lay.watermarkStrength, src: lay.logo, alt: "" }) : null, ...(hasCover(lay) ? [] : bars(lay).filter((b) => b.className === "pl-hd"))] : []),
        lay && hasCover(lay) ? h("div", { class: "rx-cover" }, lay.logo && lay.titleLogo !== "off" ? h("img", { class: `pl-logo ${lay.titleLogo} ${lay.titleLogoSize}`, src: lay.logo, alt: "Logo" }) : null, lay.institution ? h("div", { class: "pl-inst" }, lay.institution) : null, lay.department ? h("div", { class: "pl-dept" }, lay.department) : null) : null,
        h("h1", null, proj.title), proj.question ? h("p", { class: "rx-q2" }, proj.question) : null,
        h("p", { class: "rx-by" }, [state.user?.name, proj.field].filter(Boolean).join(" · ")),
        ...(lay && hasCover(lay) ? bars(lay).filter((b) => b.className === "pl-hd") : []),
        ...(sec.length ? sec : [h("div", { class: "rs-empty tight" }, icon("pen"), h("b", null, "Your paper appears here"), h("span", null, "Write or draft a section and it shows up in the paper straight away, with citations and references in place."))]),
        refs.length ? h("section", { class: "rx-psec refs" }, h("h2", null, "References"), h("ol", { html: refs.map((r) => `<li>${r}</li>`).join("") })) : null,
        ...(lay ? bars(lay).filter((b) => b.className === "pl-ft") : [])),
      h("button", { type: "button", class: "btn big", onclick: exportSheet }, icon("download"), "Export (Word, PDF…)")));
  }

  /** v2.50 Write the cleaned paper back: first copy of each section is cleaned, extra copies are deleted, and the order is saved. */
  async function tidyNow(tidy, raw) {
    if (!(await confirmDialog("Apply the clean-up to your sections?", "Simrah's notes, placeholders and repeated parts are removed from your sections, extra copies are deleted and the sections are put in paper order."))) return;
    try {
      const keepIds = [];
      for (const s of tidy.all || tidy.sections) {
        const main = raw.find((d) => d.id === (s.ids || [s.id])[0]) || raw.find((d) => d.id === s.id);
        if (!main) continue;
        keepIds.push(main.id);
        // an empty section stays exactly as it is (the researcher may be about to write it)
        if (!s.dropped && (main.body !== s.body || main.title !== s.title)) { const r = await api.patch(`/api/research/items/${main.id}`, { body: s.body, title: s.title }); Object.assign(main, { body: r.body, title: r.title ?? s.title, updated_at: r.updated_at }); }
        for (const id of (s.ids || []).slice(1)) if (id !== main.id) { try { await api.delete(`/api/research/items/${id}`); } catch {} }
      }
      for (const d of raw) if (!keepIds.includes(d.id) && !(tidy.all || tidy.sections).some((s) => (s.ids || []).includes(d.id))) { try { await api.delete(`/api/research/items/${d.id}`); } catch {} }
      const rest = allDocs().filter((d) => !inPaper(d)).map((d) => d.id);
      await post(`/api/research/projects/${proj.id}/order`, { ids: [...keepIds, ...rest] });
      await reload(); draw(); toast("Paper cleaned.");
    } catch (e) { toast(e.message); }
  }

  /* ---------- Analyse ---------- */
  function drawAnalyse() {
    const ta = h("textarea", { class: "input rs-data", rows: 7, placeholder: "Paste numbers, one per line.\nOr two columns (comma or space) for correlation and a t-test:\n12, 15\n14, 18\n11, 13", "aria-label": "Your data" });
    const out = h("div", { class: "rs-calc" });
    const calc = () => { const s = summarise(ta.value);
      out.replaceChildren(...(s ? [h("table", { class: "rs-lab-table" }, h("tbody", null, s.rows.map(([k, v]) => h("tr", null, h("td", null, k), h("td", null, String(v)))))),
        h("div", { class: "rs-acts-row" }, h("button", { class: "btn small", type: "button", onclick: async () => { try { await addItem("finding", "Descriptive results", s.text, "learner", { data: ta.value.slice(0, 4000) }); toast("Saved to findings."); drawFindings(); } catch (e) { toast(e.message); } } }, icon("check"), "Save to findings"),
          h("button", { class: "btn soft small", type: "button", onclick: () => compose("analysis", { data: `Summary of my data:\n${s.text}` }) }, icon("sparkle"), "Ask Simrah what this means"))] : [h("p", { class: "small muted" }, "Enter at least two numbers to see results.")])); };
    ta.addEventListener("input", calc); calc();
    const dataUp = h("span"); import("../research/fileText.js").then(({ uploadInto }) => dataUp.append(uploadInto(h, icon, toast, ta, { label: "Upload data (CSV or text)", multiple: false, onText: (text) => { ta.value = text.split(/\r?\n/).filter((l) => /\d/.test(l)).map((l) => l.split(/[;\t]/).join(", ")).join("\n"); calc(); } })));
    const finds = h("div", { class: "rs-finds" });
    function drawFindings() { const f = items.filter((i) => i.kind === "finding" || i.kind === "analysis"); finds.replaceChildren(f.length ? h("h4", null, `Findings · ${f.length}`) : "", ...f.map((it) => h("article", { class: "rs-find" }, h("div", { class: "rs-doc-top" }, h("b", null, it.title), h("button", { class: "rs-icon-btn sm", type: "button", "aria-label": "Delete finding", onclick: async () => { try { await api.delete(`/api/research/items/${it.id}`); items = items.filter((x) => x.id !== it.id); drawFindings(); } catch (e) { toast(e.message); } } }, icon("trash"))), h("pre", null, it.body)))); }
    drawFindings();
    content.replaceChildren(h("div", { class: "rs-stack" }, h("div", { class: "rs-card2" }, h("h3", null, "Quick analysis"), h("p", { class: "small muted" }, "Instant, exact descriptive statistics on your own numbers. Nothing is sent anywhere."), dataUp, ta, out), finds,
      h("h4", null, "Get Simrah's help"), toolGrid(["analysis", "instrument", "evidence"]), h("a", { class: "rs-act-row2", href: "/research/lab", "data-link": "" }, h("span", { class: "rs-act-ic" }, icon("flask")), h("span", { class: "rs-act-t" }, h("b", null, "Research lab"), h("small", null, "Sample size, t-test and a citation formatter.")), h("span", { class: "rs-go" }, icon("next")))));
  }

  /* v2.31 downloads from the chat: one answer or the whole project, in every format. */
  const FMT = { docx: "Word (.docx)", pdf: "PDF", md: "Markdown (.md)", txt: "Text (.txt)", bib: "BibTeX (.bib)", ris: "RIS (.ris)" };
  function exportAs(scope, fmt, m) {
    try {
      const base = fileSafe(scope === "answer" ? clip(m?.q || "Simrah answer", 60) : proj.title);
      const e = scope === "answer"
        ? buildExport({ project: { ...proj, title: clip(m?.q || "Simrah", 120), question: "" }, items: [{ kind: "section", title: "Simrah", body: m.content, author: "simrah", data: {} }, ...sources()], style: style(), user: state.user?.name || "", declaration: "" })
        : buildExport({ rtl: /^(Arabic|Urdu)$/.test(profile().researchLanguage || ""), project: proj, items: paperItems(), style: style(), user: state.user?.name || "", declaration: declaration(), layout });
      if (fmt === "docx") download(`${base}.docx`, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", e.docx());
      else if (fmt === "pdf") printHtml(e.html);
      else if (fmt === "md") download(`${base}.md`, "text/markdown", e.md);
      else if (fmt === "txt") download(`${base}.txt`, "text/plain", String(e.md).replace(/^#+\s*/gm, "").replace(/\*\*/g, ""));
      else if (fmt === "bib") { if (!e.bib) return toast("Add sources first."); download(`${base}.bib`, "application/x-bibtex", e.bib); }
      else if (fmt === "ris") { if (!e.ris) return toast("Add sources first."); download(`${base}.ris`, "application/x-research-info-systems", e.ris); }
      if (fmt !== "pdf") toast(`${FMT[fmt]} saved.`);
    } catch (er) { toast(er.message); }
  }

  /* ---------- Simrah: chat and tools ---------- */
  function drawSimrah() {
    const nTools = GROUPS.reduce((n, g) => n + g[1].filter((k) => !off.has(k)).length, 0);
    // v2.69 one place to chat: the Research chat (it works in this project). Projects keep the tools.
    const toChat = h("button", { type: "button", class: "rs-next rs-tochat", onclick: () => { try { sessionStorage.setItem("simrah.research.chatProject", JSON.stringify({ id: proj.id, title: proj.title })); } catch { /* storage blocked */ } go("/research/chat"); } },
      h("span", { class: "rs-act-ic on" }, icon("chat")), h("span", { class: "rs-act-t" }, h("small", null, "Talk it through"), h("b", null, "Chat with Simrah about this project"), h("small", null, "Opens the Research chat, working in this project: she can read and write its sections and library.")), h("span", { class: "rs-go" }, icon("next")));
    const toAnalyse = h("a", { href: `/research/p/${proj.id}/analyse`, "data-link": "", class: "rs-next rs-tochat" },
      h("span", { class: "rs-act-ic on" }, icon("chart")), h("span", { class: "rs-act-t" }, h("small", null, "Numbers and data"), h("b", null, "Analyse your data"), h("small", null, "Clean, describe and test your data, then write it up.")), h("span", { class: "rs-go" }, icon("next")));
    return content.replaceChildren(h("div", { class: "rs-stack" }, toChat, toAnalyse, h("p", { class: "small muted" }, `${nTools} tools. Tap one to run it on this project.`), ...GROUPS.flatMap(([g, ks]) => { const list = ks.filter((k) => !off.has(k)); return list.length ? [h("h4", null, g), toolGrid(list)] : []; })));
  }

  draw();
  loadLayout().then(() => { if (tab === "write" && writeView === "paper") draw(); });
  // v2.30 a tool opened from the research journey (?tool=…) starts straight away.
  const wantTool = new URLSearchParams(location.search).get("tool");
  if (wantTool && TOOLS[wantTool]) { history.replaceState(history.state, "", location.pathname); setTimeout(() => compose(wantTool), 60); }
}
