// v2.18.3 The research home (a working dashboard) and the projects list.
import { proposalPicker, sendProposal } from "../research/proposal.js";
import { activityText } from "./researchShell.js";
import { api } from "../api.js";
import { go, state } from "../main.js";
import { h, icon, toast, sheet } from "../ui.js";
import { FIELD_GROUPS, groupedPicker } from "../research/catalog.js";

const clip = (s, n) => String(s || "").length > n ? String(s || "").slice(0, n - 1) + "…" : String(s || "");
export const STAGE_ORDER = ["idea", "proposal", "literature", "data", "analysis", "writing", "revision", "done"];
export const STAGE_LABELS = { idea: "Idea", proposal: "Proposal", literature: "Literature review", data: "Data collection", analysis: "Analysis", writing: "Writing up", revision: "Revision", done: "Completed" };
const MODE_LABELS = { guide: "Guide", coauthor: "Co-author", full: "Full partner" };
export const progressOf = (p) => Math.round(((Math.max(0, STAGE_ORDER.indexOf(p.stage)) + (p.stage === "done" ? 0 : 0.5)) / STAGE_ORDER.length) * 100);
export function ago(at) {
  const d = new Date(at); if (isNaN(d)) return "";
  const m = Math.round((Date.now() - d) / 60000);
  if (m < 1) return "just now"; if (m < 60) return `${m} min ago`; if (m < 1440) return `${Math.round(m / 60)} h ago`;
  if (m < 10080) return `${Math.round(m / 1440)} d ago`; return d.toLocaleDateString("en-NG", { day: "numeric", month: "short" });
}
const ring = (pct, cls = "") => h("span", { class: "rx-ring " + cls, style: { "--p": String(pct) }, role: "img", "aria-label": `${pct}% through the research journey` }, h("b", null, `${pct}%`));
const num = (n) => Number(n || 0).toLocaleString("en-NG");

/** The new-project sheet, shared by Home, Projects and Discover.
 *  v2.64 one question, not two: the topic from the research profile is filled in (when no project uses it yet), the
 *  working title is suggested from it and only needs a change if the researcher wants one, and the field comes from the
 *  profile (with "change" for another). The approved proposal is under "More options". */
export function newProjectSheet(after, { proposal: openProposal = false } = {}) {
  const p = state.user?.profile || {};
  return sheet("New research project", (close) => {
    const topic = h("textarea", { class: "input rx3-topic", rows: 4, maxlength: 3000, placeholder: "What is your research about? Your topic, question or idea, in your own words. Simrah will sharpen it.", "aria-label": "What is your research about?" });
    const from = h("small", { class: "rx3-from", hidden: true }, icon("check"), " From your research profile. Change it if this project is about something else.");
    const title = h("input", { class: "input", placeholder: "Working title (suggested from your topic)", maxlength: 200, "aria-label": "Working title" });
    let titleTouched = false;
    title.addEventListener("input", () => { titleTouched = !!title.value.trim(); });
    let titleFrom = null;
    const suggest = async () => { if (titleTouched) return; titleFrom ||= (await import("../research/titles.js")).titleFromTopic; title.value = titleFrom(topic.value); };
    topic.addEventListener("input", suggest);
    // the profile's topic, unless a project already has it
    if (p.researchTopic) api.get("/api/research/projects").then((r) => {
      const list = r.projects || r || [], used = (Array.isArray(list) ? list : []).some((x) => String(x.question || "").trim() === String(p.researchTopic).trim());
      if (!used && !topic.value) { topic.value = p.researchTopic; from.hidden = false; suggest(); }
    }).catch(() => {});
    const fieldPick = groupedPicker(h, FIELD_GROUPS, p.researchField || "", { label: "Field of research", otherLabel: "Other (type my field)", placeholder: "Your field" });
    const fieldWrap = h("div", { hidden: !!p.researchField }, fieldPick.el);
    const fieldLine = p.researchField ? h("p", { class: "rx3-field" }, icon("microscope"), ` Field: ${p.researchField} `, h("button", { type: "button", class: "btn ghost small", onclick: (e) => { fieldWrap.hidden = false; e.currentTarget.parentElement.remove(); } }, "Change")) : null;
    let kind = "research";
    const venue = h("input", { class: "input", placeholder: "Target journal or outlet (optional)", maxlength: 160, "aria-label": "Target journal or outlet" });
    const kinds = h("div", { class: "rx-kinds", role: "group", "aria-label": "What are you writing?" });
    const KINDS = [["research", "Thesis", "cap"], ["journal", "Journal article", "file"], ["publication", "Other publication", "book"]];
    const drawKinds = () => { kinds.replaceChildren(...KINDS.map(([k, l, ic]) => h("button", { type: "button", class: kind === k ? "on" : "", "aria-pressed": String(kind === k), onclick: () => { kind = k; drawKinds(); venue.style.display = k === "research" ? "none" : ""; } }, icon(ic), l))); };
    drawKinds(); venue.style.display = "none";
    const prop = proposalPicker(); // v2.43 optional: the approved proposal becomes the foundation
    const create = h("button", { class: "btn big", type: "button" }, icon("plus"), "Create project");
    create.addEventListener("click", async () => {
      if (!titleTouched && !title.value.trim()) await suggest();
      if (!title.value.trim() && prop.file()) title.value = prop.file().name.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ");
      if (!title.value.trim() && !topic.value.trim()) return toast("Write what your research is about (a few words are enough).");
      create.disabled = true;
      try {
        const proj = await api.post("/api/research/projects", { title: title.value.trim() || "Untitled project", question: topic.value.trim(), field: fieldPick.value().trim() || p.researchField || "", level: p.researchLevel || "", mode: p.researchMode || "coauthor", stage: "idea", meta: { kind, ...(venue.value.trim() ? { venue: venue.value.trim() } : {}) } });
        if (prop.file()) { try { await sendProposal(proj.id, prop.file(), { analyse: prop.analyse() }); } catch (e) { toast(`Project created. The proposal couldn't be read: ${e.message}`); } }
        close(); if (after) after(proj); else go(`/research/p/${proj.id}`);
      } catch (e) { toast(e.message); create.disabled = false; }
    });
    return h("div", { class: "stack" }, h("p", { class: "rx-hint" }, "What are you writing?"), kinds,
      h("label", { class: "field" }, h("span", null, "What is your research about?"), topic, from),
      h("label", { class: "field" }, h("span", null, "Working title"), title),
      fieldLine, fieldWrap, venue,
      h("details", { class: "rx3-moreopts", open: openProposal }, h("summary", null, "Have an approved proposal? Add it here"), prop.el),
      create);
  });
}

function daysTo(date) { if (!date) return null; const d = new Date(date + "T23:59:59"); return isNaN(d) ? null : Math.ceil((d - Date.now()) / 86400000); }
function greeting() { const hr = new Date().getHours(); return hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening"; }
const ACT = { simrah: "Simrah", learner: "You" };

function hero(proj, p) {
  const pct = progressOf(proj), left = daysTo(p.researchDeadline);
  return h("section", { class: "rx-hero" },
    h("div", { class: "rx-hero-top" },
      h("span", { class: "rx-stage-tag" }, STAGE_LABELS[proj.stage] || proj.stage),
      left != null ? h("span", { class: "rx-due" + (left < 14 ? " soon" : "") }, left < 0 ? "Deadline passed" : left === 0 ? "Due today" : `${left} day${left === 1 ? "" : "s"} to deadline`) : null),
    h("a", { class: "rx-hero-q", href: `/research/p/${proj.id}`, "data-link": "" }, proj.question ? `“${clip(proj.question, 170)}”` : clip(proj.title, 90)),
    h("div", { class: "rx-hero-meta" }, ring(pct, "on-ink"),
      h("div", { class: "rx-hero-nums" }, [["Sources", proj.sources], ["Sections", proj.sections], ["Words", proj.words]].map(([l, v]) => h("span", null, h("b", null, num(v)), l)))),
    h("div", { class: "rx-hero-acts" },
      h("a", { class: "rx-btn gold", href: `/research/p/${proj.id}`, "data-link": "" }, "Continue", icon("next")),
      h("a", { class: "rx-btn ghost", href: `/research/p/${proj.id}/simrah`, "data-link": "" }, icon("sparkle"), "Ask Simrah")));
}

function projectRow(proj) {
  return h("a", { class: "rx-prow", href: `/research/p/${proj.id}`, "data-link": "" },
    ring(progressOf(proj), "sm"),
    h("span", { class: "rx-prow-t" }, h("b", null, proj.title), h("small", null, `${STAGE_LABELS[proj.stage] || proj.stage} · ${num(proj.sources)} source${proj.sources === 1 ? "" : "s"} · ${ago(proj.updated_at)}`)),
    icon("next"));
}

export async function researchHome({ main, setTitle }) {
  setTitle("Research");
  main.className = "main rs-main";
  const p = state.user?.profile || {};
  const name = (state.user?.name || "Researcher").split(" ")[0];
  let data;
  try { data = await api.get("/api/research/home"); }
  catch (e) { main.replaceChildren(h("div", { class: "rs-empty" }, icon("flask"), h("b", null, "Research is unavailable"), h("span", null, e.message))); return; }
  const projs = data.projects || [], active = projs.find((x) => x.stage !== "done") || projs[0];
  const totals = { p: projs.length, s: projs.reduce((n, x) => n + x.sources, 0), w: projs.reduce((n, x) => n + x.words, 0) };

  const importDraft = async () => { const { importDraftSheet } = await import("../research/importDraft.js"); importDraftSheet(); };
  const head = h("header", { class: "rx-greet" }, h("p", null, new Date().toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long" })), h("h1", null, `${greeting()}, ${name}`));
  const quick = h("nav", { class: "rx-quick", "aria-label": "Quick actions" },
    [["search", "Find papers", "/research/discover"], ["sparkle", "Ask Simrah", active ? `/research/p/${active.id}/simrah` : "/research/discover"], ["quote", "Cite", "/research/lab"], ["chart", "Stats", "/research/lab"]]
      .map(([ic, l, href]) => h("a", { href, "data-link": "", class: "rx-q" }, h("span", null, icon(ic)), l)));

  if (!active) {
    const start = h("button", { class: "rx-btn gold", type: "button" }, icon("plus"), "Start a project");
    start.addEventListener("click", () => newProjectSheet());
    main.replaceChildren(h("div", { class: "rx-page" }, head,
      h("section", { class: "rx-hero empty" },
        h("p", { class: "rx-hero-q" }, "Every study starts with one clear question."),
        h("p", { class: "rx-hero-sub" }, `Simrah works as your ${(MODE_LABELS[p.researchMode] || "co-author").toLowerCase()}: finds papers, builds the plan, drafts with you and keeps the references straight.`),
        h("div", { class: "rx-hero-acts" }, start, h("a", { class: "rx-btn ghost", href: "/research/discover", "data-link": "" }, icon("search"), "Find papers first")),
        h("button", { class: "rx-import", type: "button", onclick: importDraft }, icon("upload"), h("span", null, h("b", null, "Already started? Upload your draft"), h("small", null, "Thesis, journal article or publication (Word or PDF). Simrah finds its sections and references, reviews it, and you carry on.")))),
      quick,
      h("a", { class: "rx-link", href: "/research/setup?edit=1", "data-link": "" }, icon("edit"), "Edit your research profile", icon("next"))));
    return;
  }

  const next = !active.question ? ["Write your research question", `/research/p/${active.id}`] : !active.sources ? ["Find your first sources", `/research/p/${active.id}/library`] : !active.sections ? ["Start writing a section", `/research/p/${active.id}/write`] : ["Ask Simrah to critique your draft", `/research/p/${active.id}/simrah`];
  const feed = (data.activity || []).slice(0, 6);
  main.replaceChildren(h("div", { class: "rx-page" }, head, hero(active, p),
    h("a", { class: "rx-next", href: next[1], "data-link": "" }, h("span", { class: "rx-next-ic" }, icon("target")), h("span", null, h("small", null, "Next step"), h("b", null, next[0])), icon("next")),
    quick,
    h("button", { class: "rx-import", type: "button", onclick: importDraft }, icon("upload"), h("span", null, h("b", null, "Upload a draft you already have"), h("small", null, "A thesis, journal article or publication in Word or PDF becomes a new project you can continue."))),
    h("section", { class: "rx-totals" }, [["Projects", totals.p], ["Sources", totals.s], ["Words", totals.w]].map(([l, v]) => h("div", null, h("b", null, num(v)), h("span", null, l)))),
    projs.length > 1 ? h("section", { class: "rx-sec" }, h("div", { class: "rx-sec-h" }, h("h2", null, "Your projects"), h("a", { href: "/research/projects", "data-link": "" }, "See all")), h("div", { class: "rx-list" }, projs.filter((x) => x.id !== active.id).slice(0, 3).map(projectRow))) : null,
    feed.length ? h("section", { class: "rx-sec" }, h("h2", null, "Recent activity"), h("ul", { class: "rx-feed" }, feed.map((l) =>
      h("li", null, h("i", { class: l.actor === "simrah" ? "s" : "" }), h("span", null, h("b", null, ACT[l.actor] || "You"), ` ${activityText(l)}`, h("small", null, `${clip(l.title, 36)} · ${ago(l.at)}`)))))) : null,
    h("div", { class: "rx-foot" },
      h("a", { href: "/library", "data-link": "" }, icon("library"), "Study library"),
      h("a", { href: "/research/apps", "data-link": "" }, icon("search"), "Compare apps"),
      h("a", { href: "/research/setup?edit=1", "data-link": "" }, icon("edit"), "Research profile"))));
}

/* v2.64 Projects, rebuilt: your projects come first (they were at the bottom, under five "ways in"), each card shows
   where it is on the journey and opens where you left off; one New project button, with the other ways to start
   (upload a draft, an approved proposal) in its menu; Discover and the Lab are a slim row at the end. Cards sit in a
   grid on a computer. */
export async function researchProjects({ main, setTitle }) {
  setTitle("Projects");
  main.className = "main rs-main";
  let data;
  try { data = await api.get("/api/research/home"); }
  catch (e) { main.replaceChildren(h("div", { class: "rs-empty" }, icon("flask"), h("b", null, "Projects are unavailable"), h("span", null, e.message))); return; }
  const all = data.projects || []; let filter = "all", q = "", sort = "recent";
  const search = h("input", { class: "rx-search", type: "search", placeholder: "Search your projects", "aria-label": "Search projects" });
  const chips = h("div", { class: "rx-chips", role: "group", "aria-label": "Filter" });
  const list = h("div", { class: "rx3-grid" });
  const steps = (p) => { const i = Math.max(0, STAGE_ORDER.indexOf(p.stage)); return h("span", { class: "rx3-steps", "aria-hidden": "true" }, ...STAGE_ORDER.map((_, k) => h("i", { class: k < i || p.stage === "done" ? "done" : k === i ? "on" : "" }))); };
  const card = (x) => {
    const base = `/research/p/${x.id}`;
    const resume = !x.question ? base : !x.sources ? `${base}/library` : `${base}/write`;
    return h("article", { class: "rx3-card" },
      h("a", { class: "rx3-main", href: base, "data-link": "" },
        h("div", { class: "rx3-top" }, h("span", { class: "rx-stage-tag lt" }, STAGE_LABELS[x.stage] || x.stage), h("small", null, ago(x.updated_at))),
        h("b", { class: "rx3-title" }, x.title),
        x.question ? h("p", { class: "rx3-q" }, x.question) : h("p", { class: "rx3-q muted" }, "No research question yet."),
        steps(x),
        h("div", { class: "rx3-meta" }, h("span", null, icon("book"), `${num(x.sources)} source${x.sources === 1 ? "" : "s"}`), h("span", null, icon("pencil"), `${num(x.words)} words`), x.field ? h("span", null, x.field) : null)),
      h("div", { class: "rx3-acts" },
        h("a", { class: "rx3-go", href: resume, "data-link": "" }, x.stage === "done" ? "Open" : "Continue", icon("next")),
        h("a", { class: "rx3-ask", href: `${base}/simrah`, "data-link": "", "aria-label": `Ask Simrah about ${x.title}` }, icon("sparkle"), "Ask Simrah")));
  };
  const draw = () => {
    const n = { all: all.length, active: all.filter((x) => x.stage !== "done").length, done: all.filter((x) => x.stage === "done").length };
    chips.replaceChildren(...[["all", "All"], ["active", "In progress"], ["done", "Completed"]].map(([k, l]) => h("button", { type: "button", class: filter === k ? "on" : "", "aria-pressed": String(filter === k), onclick: () => { filter = k; draw(); } }, l, h("i", null, String(n[k])))),
      h("select", { class: "rx3-sort", "aria-label": "Sort", onchange: (e) => { sort = e.target.value; draw(); } }, [["recent", "Recently updated"], ["progress", "Furthest along"], ["title", "A to Z"]].map(([v, l]) => h("option", { value: v, selected: sort === v }, l))));
    const rows = all.filter((x) => (filter === "all" || (filter === "done") === (x.stage === "done")) && (!q || `${x.title} ${x.question} ${x.field}`.toLowerCase().includes(q)))
      .sort((a, b) => sort === "title" ? a.title.localeCompare(b.title) : sort === "progress" ? STAGE_ORDER.indexOf(b.stage) - STAGE_ORDER.indexOf(a.stage) : String(b.updated_at).localeCompare(String(a.updated_at)));
    list.replaceChildren(...(rows.length ? rows.map(card) : [h("div", { class: "rx-none" }, icon("book"), h("b", null, all.length ? "Nothing matches" : "No projects yet"), h("span", null, all.length ? "Try a different search or filter." : "Start one: Simrah uses the topic from your research profile, so there is nothing to type twice."), all.length ? null : newBtn("rx-btn gold"))]));
  };
  search.addEventListener("input", () => { q = search.value.trim().toLowerCase(); draw(); });
  function newBtn(cls = "rx3-new") { const b = h("button", { class: cls, type: "button" }, icon("plus"), "New project"); b.addEventListener("click", () => newProjectSheet()); return b; }
  const more = h("button", { class: "rx3-more", type: "button", "aria-label": "Other ways to start a project", "aria-haspopup": "true" }, icon("more"));
  more.addEventListener("click", () => sheet("Start a project", (close) => h("div", { class: "stack" },
    ...[["plus", "New project", "From your topic or a new idea", () => newProjectSheet()], ["upload", "Upload a draft", "Continue a thesis or paper you already started (Word or PDF)", async () => { const { importDraftSheet } = await import("../research/importDraft.js"); importDraftSheet(); }], ["file", "Approved proposal", "Simrah builds the foundation from your proposal", () => newProjectSheet(null, { proposal: true })]]
      .map(([ic, t, sub, fn]) => h("button", { type: "button", class: "rs-exp", onclick: () => { close(); fn(); } }, h("span", { class: "rs-act-ic" }, icon(ic)), h("span", { class: "rs-act-t" }, h("b", null, t), h("small", null, sub)))))));
  draw();
  main.replaceChildren(h("div", { class: "rx-page rx3" },
    h("header", { class: "rx3-head" }, h("div", null, h("h1", null, "Projects"), h("p", null, all.length ? `${all.length} project${all.length === 1 ? "" : "s"} · ${all.filter((x) => x.stage !== "done").length} in progress` : "Theses, journal articles and publications")), h("div", { class: "rx3-head-acts" }, newBtn(), more)),
    all.length > 2 ? h("div", { class: "rx3-tools" }, search, chips) : null,
    list,
    h("nav", { class: "rx3-also", "aria-label": "More research places" },
      h("a", { href: "/research/discover", "data-link": "" }, icon("search"), "Discover papers"),
      h("a", { href: "/research/gaps", "data-link": "" }, icon("target"), "Gap Finder"),
      h("a", { href: "/research/lab", "data-link": "" }, icon("flask"), "Research lab"),
      h("a", { href: "/research/more", "data-link": "" }, icon("grid"), "All tools"))));
}
