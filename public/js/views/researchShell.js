// v2.27 The research environment, in the same design as the business environment: a quiet header with the round
// actions, the indigo-and-gold "Adire" system, a floating dock on phones that becomes a rail on computers, a hero
// home, "needs your attention", four hub places and tile pages, with research icons (microscope, folder,
// magnifier, flask, quote, chart). Every research page (home, projects, a project, Discover, Lab, apps, setup)
// opens inside this shell; the pages themselves are unchanged and render into its content column.
import { api } from "../api.js";
import { state, go } from "../main.js";
import { h, icon, avatar, productOf } from "../ui.js";
import { seesIslamic } from "../profileRules.js";
import { appAllowed } from "../featureHub.js";
import { placeCompanion } from "../companion.js";

const VIEWS = {
  projects: () => import("./research.js").then((m) => m.researchProjects),
  project: () => import("./researchProject.js").then((m) => m.researchProject),
  discover: () => import("./researchDiscover.js").then((m) => m.researchDiscover),
  lab: () => import("./researchLab.js").then((m) => m.researchLab),
  simgrab: () => import("./simgrab.js").then((m) => m.simgrabResearch),
  apps: () => import("./researchLab.js").then((m) => m.researchApps),
  setup: () => import("./researchSetup.js").then((m) => m.researchSetup),
  me: () => import("./me.js").then((m) => m.me),
  gaps: () => import("./researchGaps.js").then((m) => m.researchGaps),
  journey: () => import("./researchJourney.js").then((m) => m.researchJourney),
  resources: () => import("./researchJourney.js").then((m) => m.researchResources),
  plans: () => import("./researchPlans.js").then((m) => m.researchPlans),
  critique: () => import("./researchTools.js").then((m) => m.researchCritique),
  humanize: () => import("./researchTools.js").then((m) => m.researchHumanize),
  plagiarism: () => import("./researchTools.js").then((m) => m.researchPlagiarism),
};
// v2.28 Deen sits in the main bar for researchers who see the Islamic sections (and where an administrator allows it).
const deenInNav = () => seesIslamic(state.user?.profile || {}, state.user?.role) && appAllowed("deen");
// Business-style page heads for the places, and where the floating Simrah helps (not inside a project, which has
// its own Simrah tab, nor in setup or the profile).
const HEADS = { projects: ["Projects", "Every thesis, journal article and publication you are writing.", "folder"], discover: ["Discover", "Search millions of papers and save the best to a project.", "search"], lab: ["Research lab", "Cite sources, run statistics, plan samples and check claims.", "flask"], apps: ["Research apps", "Every research tool in one place.", "atom"], me: ["Your profile", "Your account, plan, notifications and settings.", "user"], setup: ["Research profile", "Your field, level, deadline and how Simrah works with you.", "microscope"],
  gaps: ["Gap Finder", "Upload journal papers. Simrah reviews each one, compares them with published work and builds your research on the gap.", "target"],
  journey: ["Your research journey", "Everything a study needs, from first idea to defence and publication, with the tool for each step.", "route"],
  resources: ["Research resources", "Trusted databases, reference managers, statistics tools, journals and funders.", "globe"],
  plans: ["Research passes", "Your tokens, and what a pass opens.", "crown"] };
const COMPANION_ON = new Set(["home", "projects", "discover", "lab", "apps", "more", "journey", "resources"]);
const portrait = (cls = "") => h("img", { class: "rw-portrait " + cls, src: "/brand/companion-512.jpg", alt: "", width: 40, height: 40, decoding: "async" });
/** v2.41.3 "Added source" → "added a source: <title>" (the log keeps short labels; people read sentences). */
export function activityText(l) {
  const a = String(l.action || "").trim(), d = String(l.detail || "").trim();
  const SAY = { "chat with simrah": "chatted with Simrah", critique: "ran a critique", "natural voice": "rewrote text in a natural voice", "plagiarism check": "ran a plagiarism check", "imported a draft": "imported a draft" };
  const m = /^added (\w+)$/i.exec(a);
  const said = m ? `added ${/^[aeiou]/i.test(m[1]) ? "an" : "a"} ${m[1].toLowerCase()}` : SAY[a.toLowerCase()] || (a ? a.charAt(0).toLowerCase() + a.slice(1) : "worked on the project");
  return `${said}${m && d ? `: ${d.length > 60 ? `${d.slice(0, 60)}…` : d}` : ""}`;
}
// v2.45 a shorter bar: Home, Chat, Projects, Tools. Discover and Lab moved onto the Projects page.
// v2.45.1 the phone tray is Chat, Projects, Docs, Apps, Tools. Home stays on the computer's rail (and the brand
// in the header always leads home). Apps opens every Simrah app; Tools is the research tools page.
// v2.46 Apps moved into Tools, and the last tab is the researcher's own Profile (field, level, deadline, how Simrah helps).
const NAV = [["home", "/research", "Home", "home", "desk"], ["chat", "/research/chat", "Chat", "chat"], ["projects", "/research/projects", "Projects", "folder"], ["docs", "/docs", "Docs", "scan"], ["more", "/research/more", "Tools", "sliders"], ["profile", "/research/setup?edit=1", "Profile", "user"]];
const hubOf = (p) => (p.startsWith("/deen") ? "deen" : p.startsWith("/docs") ? "docs" : p === "/research" ? "home" : p === "/research/chat" ? "chat" : /^\/research\/(projects|p\/|discover|lab)/.test(p) ? "projects" : /^\/research\/(setup|me|plans)/.test(p) ? "profile" : "more");

// v2.45 two places: Projects (with Discover and the Lab) and Tools.
const HUBS = {
  projects: { name: "Projects", blurb: "Your theses and papers, Discover papers and the Lab.", icon: "folder" },
  more: { name: "Tools", blurb: "Every research tool and Simrah app, in one place.", icon: "apps" },
};
const TOOLS = {
  newProject: ["New project", "Start a thesis, journal article or publication", "plus", { act: "new" }],
  importDraft: ["Upload a draft", "Continue a thesis or paper you already started", "upload", { act: "import" }],
  proposal: ["Approved proposal", "Upload it (Word, PDF, PowerPoint); Simrah builds your foundation", "file", { act: "proposal" }],
  projects: ["All projects", "Open, compare and continue your work", "folder", "/research/projects"],
  discover: ["Discover papers", "Search OpenAlex and save to a project library", "search", "/research/discover"],
  fieldwork: ["Fieldwork", "Questionnaires, answers offline and Chapter Four tables", "clipboard", "/fieldwork"],
  lab: ["Research lab", "Citation builder, statistics and sampling", "flask", "/research/lab"],
  apps: ["Which tool do I need?", "Start from the job in front of you", "atom", "/research/apps"],
  cite: ["Cite a source", "APA, Harvard, IEEE, MLA, Chicago, Vancouver", "quote", "/research/lab"],
  stats: ["Statistics", "Describe data, test and interpret results", "chart", "/research/lab"],
  setup: ["Research profile", "Field, level, deadline and how Simrah helps", "microscope", "/research/setup?edit=1"],
  me: ["Your profile", "Account, plan, notifications and settings", "user", "/research/me"],
  deen: ["My Deen", "Prayer times, the Qur'an and the Islamic Library", "moon", "/deen"],
  library: ["Study library", "Courses, books and the encyclopedia", "library", "/library"],
  simrah: ["All Simrah apps", "Search and open every Simrah app", "apps", { act: "features" }],
  support: ["Help", "Guidance and support", "lifebuoy", "/support"],
  gaps: ["Gap Finder", "Upload papers; Simrah finds their weaknesses and gaps", "target", "/research/gaps"],
  journey: ["Research journey", "Every step from idea to publication", "route", "/research/journey"],
  resources: ["Research resources", "Databases, statistics, journals and funders", "globe", "/research/resources"],
  plans: ["Passes", "Your tokens and prices", "crown", "/research/plans"],
  thesis: ["Write my whole thesis", "Chapters 1–5 with a real experiment on data, references and appendices", "cap", { act: "thesis" }],
  critique: ["Critique", "Examiner-style feedback, scores and the questions you will face", "eye", "/research/critique"],
  humanize: ["Natural voice", "Make a draft read like you wrote it", "user", "/research/humanize"],
  plagiarism: ["Plagiarism check", "Library, projects, pasted text and open scholarly papers", "shield", "/research/plagiarism"],
  simgrab: ["SIMGRAB Research", "HTTP retrieval, streaming and media protocol experiments", "download-cloud", "/research/simgrab"],
  cv: ["Academic CV", "CV Studio: academic and professional CVs with your publications", "file", "/cv"],
  recall: ["Simrah Gizmo", "Flashcards and quizzes from your papers and notes", "bolt", "/recall"],
  docs: ["Simrah Docs", "Scan papers and forms; merge, split, sign and convert PDFs and Word", "scan", "/docs"],
};
// v2.45 Tools lists apps only. Starting a project, a draft or a proposal is on the Projects page; your profile, plan
// and help are in the header.
const MORE_GROUPS = [["Write", ["thesis"]], ["Find and read", ["discover", "gaps", "resources", "journey"]], ["Collect and analyse", ["fieldwork", "lab"]], ["Check your writing", ["critique", "humanize", "plagiarism"]], ["Simrah apps", ["simrah", "docs", "cv", "recall", "library", "deen", "simgrab"]]];

function loadStyles() {
  for (const [id, href] of [["business-style", "/css/business.css?v=2.3.0"], ["business-plus", "/css/business-plus.css?v=2.3.0"], ["business-v3", "/css/business-v3.css?v=2.96.0"]])
    if (!document.getElementById(id)) document.head.append(h("link", { id, rel: "stylesheet", href }));
}
async function run(act) {
  if (act === "new") { const { newProjectSheet } = await import("./research.js"); newProjectSheet(); }
  else if (act === "proposalNew") { const { newProjectSheet } = await import("./research.js"); newProjectSheet(null, { proposal: true }); }
  else if (act === "thesis") { // v2.69 it runs inside a project: the latest one, or a new one first
    const list = await api.get("/api/research/projects").then((r) => r.projects || r || []).catch(() => []);
    if (Array.isArray(list) && list.length) go(`/research/p/${list[0].id}`); else { const { newProjectSheet } = await import("./research.js"); newProjectSheet(); }
  }
  else if (act === "import") { const { importDraftSheet } = await import("../research/importDraft.js"); importDraftSheet(); }
  else if (act === "proposal") {
    const list = await api.get("/api/research/projects").then((r) => r.projects || r || []).catch(() => []);
    const latest = Array.isArray(list) ? list[0] : null;
    if (!latest) { const { newProjectSheet } = await import("./research.js"); newProjectSheet(); }
    else { const { proposalSheet } = await import("../research/proposal.js"); proposalSheet(latest.id, { onDone: () => go(`/research/p/${latest.id}/write`) }); }
  }
  else if (act === "features") { const { openFeatureHub } = await import("../featureHub.js"); openFeatureHub(); }
}
function tile(key) {
  const [name, sub, ic, to] = TOOLS[key];
  const inner = [h("span", { class: "bw3-tile-ic" }, icon(ic)), h("span", { class: "bw3-tile-tx" }, h("b", null, name), h("small", null, sub))];
  return typeof to === "string" ? h("a", { href: to, "data-link": "", class: "bw3-tile" }, ...inner) : h("button", { type: "button", class: "bw3-tile", onclick: () => run(to.act) }, ...inner);
}
const pagehead = (name, blurb, ic) => h("section", { class: "bw3-pagehead" }, h("span", { class: "bw3-pagehead-ic" }, icon(ic)), h("div", null, h("h1", null, name), blurb ? h("p", null, blurb) : null));

/** The research header and navigation, shared by the shell and by pages hosted in it (Deen, Simrah features). */
function chrome(path, root) {
  const p = state.user?.profile || {};
  const brand = h("a", { href: "/research", "data-link": "", class: "bw-link" }, h("span", { class: "bw-brand" }, h("b", { class: "bw-monogram rw-mono" }, portrait()), h("span", null, h("strong", null, "Simrah Research"), h("small", null, [p.researchField, p.researchLevel].filter(Boolean).join(" · ") || "Academic research"))));
  // v2.30 the plan's own icon (a crown during the trial), like the business header; it opens Plans.
  const planBtn = h("a", { href: "/research/plans", "data-link": "", class: "bw-avatar rw-plan", "aria-label": "Your research plan", title: "Your research plan" }, icon("crown"));
  const header = h("header", { class: "bw-header" }, brand, h("div", { class: "bw-header-actions" },
    state.user?.role === "admin" ? h("a", { href: "/admin/research", "data-link": "", class: "bw-header-admin", "aria-label": "Administration", title: "Administration" }, icon("sliders")) : null,
    quickSlot("research", path),
    planBtn,
    h("a", { href: "/inbox", "data-link": "", class: "bw-avatar", "aria-label": "Notifications", title: "Notifications" }, icon("bell"), state.unread ? h("b", { class: "bw-notification-count" }, state.unread > 9 ? "9+" : state.unread) : null),
    h("a", { href: "/support", "data-link": "", class: "bw-avatar rw-help", "aria-label": "Help and support", title: "Help and support" }, icon("lifebuoy")),
    h("button", { type: "button", class: "bw-avatar bw-apps", "aria-label": "All Simrah features", title: "All Simrah features", onclick: () => run("features") }, icon("apps")),
    h("a", { href: "/research/me", "data-link": "", class: "bw-avatar bw-me", "aria-label": "Your profile", title: state.user?.name || "Profile" }, avatar(state.user, 30))));
  const here = hubOf(path);
  const items = NAV.filter(([k]) => k !== "deen" || deenInNav());
  const nav = h("nav", { class: "bw-nav rw-nav rw-tray", "aria-label": "Research navigation" }, ...items.map(([k, href, label, ic, extra]) => href
    ? h("a", { href, "data-link": "", class: (k === here ? "active" : "") + (extra === "desk" ? " rw-deskonly" : ""), "aria-current": k === here ? "page" : null }, h("span", { class: "rw-ti" }, icon(ic)), h("span", null, label))
    : h("button", { type: "button", class: "rw-tbtn", onclick: () => run(extra) }, h("span", { class: "rw-ti" }, icon(ic)), h("span", null, label))));
  // v2.29 on phones a project has its own bar (as before): the way home first, then the project's tabs. Computers
  // keep the research rail and the tabs at the top of the page.
  const pm = /^\/research\/p\/([^/]+)(?:\/([a-z]+))?/.exec(path);
  let projNav = null;
  if (pm) {
    const b = `/research/p/${pm[1]}`, cur = pm[2] === "analyse" ? "simrah" : ["library", "write", "writer", "simrah"].includes(pm[2]) ? pm[2] : "plan";
    root.classList.add("rw-inproject");
    projNav = h("nav", { class: "bw-nav rw-projnav six", "aria-label": "Project navigation" },
      h("a", { href: "/research", "data-link": "", class: "rw-home-btn", "aria-label": "Back to Research home" }, icon("home"), h("span", null, "Research")),
      ...[["plan", b, "Plan", "target"], ["library", `${b}/library`, "Library", "book"], ["write", `${b}/write`, "Write", "pen"], ["writer", `${b}/writer`, "Paper", "bolt"], ["simrah", `${b}/simrah`, "Simrah", "sparkle"]]
        .map(([k, href, label, ic]) => h("a", { href, "data-link": "", class: k === cur ? "active" : "", "aria-current": k === cur ? "page" : null }, icon(ic), h("span", null, label))));
  }
  return { header, nav, projNav, planBtn };
}

/** Builds the shell and returns its content column. */
function shell(main) {
  loadStyles();
  const path = location.pathname;
  const root = h("div", { class: "bw rw" }), content = h("div", { class: "bw-content" });
  root.dataset.hub = hubOf(path);
  const { header, nav, projNav, planBtn } = chrome(path, root);
  root.append(header, content, nav, projNav);
  main.className = "main main-bw";
  main.replaceChildren(root);
  trialBanner = null; planStatus(planBtn, content, path);
  return content;
}

/**
 * v2.33 Pages that belong to other parts of Simrah (My Deen, the Qur'an, Studio...) used to open in the learner's
 * layout when a researcher visited them: the learner top bar, tabs and bottom bar. They now open inside the research
 * shell: the same header and navigation, a slim back-and-title bar, and the page in the content column.
 * Returns the frame; `main` (the page's own element) sits inside it.
 */
export function researchFrame(main) {
  loadStyles();
  const path = location.pathname;
  const root = h("div", { class: "bw rw rw-hosted" });
  root.dataset.hub = hubOf(path);
  const { header, nav, planBtn } = chrome(path, root);
  const bar = h("div", { class: "rw-host-bar", hidden: true });
  const content = h("div", { class: "bw-content rw-hosted-content" }, bar, main);
  main.classList.add("main-hosted");
  root.append(header, content, nav);
  trialBanner = null; planStatus(planBtn, content, path);
  return root;
}
/** The back-and-title bar of a hosted page (called by main.js setTitle). */
export function hostedTitle(text, back, goBack) {
  const bar = document.querySelector(".rw-host-bar");
  if (!bar) return false;
  // the Deen home page has no title bar of its own in Research (its own greeting is the heading); inner pages keep Back and the title
  const deenHome = /^\/deen\/?$/.test(location.pathname);
  bar.hidden = !back || deenHome;
  bar.replaceChildren(...(back && !deenHome ? [h("button", { class: "rw-host-back", type: "button", "aria-label": "Back", onclick: goBack }, icon("back")), h("h1", null, text)] : []));
  if (text) document.title = `${text} · ${state.config.appName}`;
  return true;
}

/* v2.30 the trial and the plan: the header icon, a trial notice on the main pages (gone once subscribed), and a clear
   notice everywhere when the trial has ended without a plan. Fetched once and kept for a few minutes. */
let accessCache = null, trialBanner = null;
export const forgetResearchAccess = () => { accessCache = null; };
async function planStatus(btn, content, path) {
  try {
    if (!accessCache || Date.now() - accessCache.at > 5 * 60_000) accessCache = { at: Date.now(), data: await api.get("/api/research/access") };
    const a = accessCache.data;
    if (a.subscription?.active) {
      btn.replaceChildren(icon(a.subscription.icon || "crown")); btn.classList.add("on"); if (a.subscription.color) btn.style.setProperty("--rp", a.subscription.color);
      btn.title = `${a.subscription.name} plan`; btn.setAttribute("aria-label", `Your plan: ${a.subscription.name}`);
      return;
    }
    if (a.exempt || !a.enforce) return;
    if (path === "/research/plans") return;
    if (a.pass) { btn.classList.add("on"); btn.title = "Your research pass"; btn.setAttribute("aria-label", "Your research pass"); return; }
    const ended = !a.full; if (ended && !["/research", "/research/more", "/research/projects"].includes(path)) return; // v2.97 the tools stay open; only the day's AI is limited
    if (!ended && !(a.trial?.active && ["/research", "/research/more", "/research/projects"].includes(path))) return;
    btn.classList.add(ended ? "ended" : "trial");
    content.prepend(trialBanner = h("div", { class: "bw-banner rw-trial" + (ended ? " ended" : "") }, icon(ended ? "sparkle" : "clock"),
      h("span", null, ended ? `Every research tool is open. You have ${a.freeDaily} free requests to Simrah a day.` : (a.trial.daysLeft <= 1 ? `${a.trial.hoursLeft || 1} hour${(a.trial.hoursLeft || 1) === 1 ? "" : "s"} of your free trial left` : `${a.trial.daysLeft} days of your free trial left`)),
      h("a", { href: "/research/plans", "data-link": "", class: "bw-link" }, ended ? "Get a pass" : "See passes")));
  } catch { /* the header keeps its crown */ }
}

/** v2.44 the quick "Chat" switch in the header on phones (not on the chat itself, which has Chat | Interactive). */
function quickSlot(env, path) {
  if (/\/chat$/.test(path || "")) return null;
  const slot = h("span", { class: "ws-quick-slot" });
  import("../wsMode.js").then((W) => { const b = W.quickSwitch(env, { go, cls: "bw-quick" }); if (b) slot.replaceWith(b); }).catch(() => {});
  return slot;
}

/** Route handler: the research shell around one research page. */
export function inResearch(key) {
  return async (ctx) => {
    const content = shell(ctx.main);
    const setTitle = (text) => { document.title = text ? `${text} · ${state.config?.appName || "Simrah"}` : state.config?.appName || "Simrah"; };
    if (key === "home") { placeCompanion(true, true); const r = await researchHomeBw({ content, setTitle }); content.append(productOf(state.config.company, { cls: "ws-by", size: 128 })); return r; }
    if (key === "more") { placeCompanion(true, true); await researchMore({ content, setTitle }); content.append(productOf(state.config.company, { cls: "ws-by", size: 128 })); return; }
    placeCompanion(COMPANION_ON.has(key), true);
    const view = await VIEWS[key]();
    // v2.64 the Projects page has its own compact head, with the projects first (the five "ways in" are now its New menu)
    if (HEADS[key] && key !== "projects") { const [n, b, ic] = HEADS[key]; content.append(pagehead(n, b, ic)); content.classList.add("rw-hashead"); }
    const inner = h("div", { class: "rw-page" }, h("div", { class: "rw-wait", role: "status", "aria-label": "Loading" }, h("i"), h("i"), h("i"))); content.append(inner);
    return view({ ...ctx, main: inner, setTitle });
  };
}

/* ---------------- More (the tile page) ---------------- */
async function researchMore({ content, setTitle }) {
  setTitle("Tools");
  // v2.69 tools the administrator switched off are not listed
  let off = new Set(); if (state.user?.role !== "admin") { try { off = new Set((await api.get("/api/research/off")).off || []); } catch { /* list all */ } }
  content.append(pagehead(HUBS.more.name, HUBS.more.blurb, HUBS.more.icon),
    ...MORE_GROUPS.map(([g, keys]) => [g, keys.filter((k) => (k !== "deen" || deenInNav()) && !off.has(k))]).filter(([, keys]) => keys.length).map(([g, keys]) => h("section", { class: "bw3-group" }, h("h2", null, g), h("div", { class: "bw3-tiles" }, ...keys.map(tile)))));
}

/* ---------------- Home ---------------- */
const STAGE = { idea: "Idea", proposal: "Proposal", literature: "Literature review", data: "Data collection", analysis: "Analysis", writing: "Writing up", revision: "Revision", done: "Completed" };
const ORDER = ["idea", "proposal", "literature", "data", "analysis", "writing", "revision", "done"];
const num = (n) => Number(n || 0).toLocaleString("en-NG");
const ago = (at) => { const d = new Date(at); if (isNaN(d)) return ""; const m = Math.round((Date.now() - d) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : m < 10080 ? `${Math.round(m / 1440)} d ago` : d.toLocaleDateString("en-NG", { day: "numeric", month: "short" }); };

async function researchHomeBw({ content, setTitle }) {
  setTitle("Research");
  const p = state.user?.profile || {}, first = (state.user?.name || "Researcher").split(" ")[0];
  content.append(h("section", { class: "bw3-hero" }, h("div", { class: "bw3-hero-head" }, h("p", { class: "bw3-date" }, "Opening your research…"))));
  let data;
  try { data = await api.get("/api/research/home"); }
  catch (e) { content.replaceChildren(pagehead("Research", e.message, "microscope")); return; }
  const projs = data.projects || [], active = projs.find((x) => x.stage !== "done") || projs[0];
  const hr = new Date().getHours(), greet = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening";
  const left = p.researchDeadline ? Math.ceil((new Date(p.researchDeadline + "T23:59:59") - Date.now()) / 864e5) : null;
  const pct = active ? Math.round(((Math.max(0, ORDER.indexOf(active.stage)) + (active.stage === "done" ? 1 : .5)) / ORDER.length) * 100) : 0;
  const act = (label, to, ic) => typeof to === "string" ? h("a", { href: to, "data-link": "" }, icon(ic), label) : h("a", { href: "#", onclick: (e) => { e.preventDefault(); run(to.act); } }, icon(ic), label);
  const hero = h("section", { class: "bw3-hero" },
    h("div", { class: "bw3-hero-head" }, h("p", { class: "bw3-date" }, new Date().toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long" })), h("h1", null, h("span", null, greet + ","), h("b", { class: "bw-home-business-name" }, first))),
    active ? h("a", { href: `/research/p/${active.id}`, "data-link": "", class: "bw3-ledger", "aria-label": "Continue your project" },
      h("span", { class: "bw3-ledger-label" }, `${STAGE[active.stage] || active.stage}${left != null ? ` · ${left < 0 ? "deadline passed" : left === 0 ? "due today" : `${left} day${left === 1 ? "" : "s"} to deadline`}` : ""}`),
      h("strong", { class: "bw3-ledger-num" }, num(active.words), h("small", { class: "rw-unit" }, " words")),
      h("span", { class: "bw3-bar rw-bar", "aria-hidden": "true" }, h("i", { style: { width: pct + "%" } })),
      h("span", { class: "bw3-ledger-sub" }, `${active.title.length > 70 ? active.title.slice(0, 69) + "…" : active.title} · ${num(active.sources)} source${active.sources === 1 ? "" : "s"} · ${num(active.sections)} section${active.sections === 1 ? "" : "s"}`))
      : h("button", { type: "button", class: "bw3-ledger", onclick: () => run("new") }, h("span", { class: "bw3-ledger-label" }, "No project yet"), h("strong", { class: "bw3-ledger-num" }, "Start"), h("span", { class: "bw3-ledger-sub" }, "Every study starts with one clear question. Simrah helps with the rest.")),
    h("div", { class: "bw3-actions" }, active ? act("Continue writing", `/research/p/${active.id}/write`, "pen") : act("New project", { act: "new" }, "plus"), act("Chat with Simrah", "/research/chat", "sparkles"), act("Find the gaps", "/research/gaps", "target"), act("Upload a draft", { act: "import" }, "upload")));
  // What needs doing next, like business's "Needs your attention".
  const attention = [];
  if (left != null && left >= 0 && left <= 30) attention.push(["clock", `${left === 0 ? "Your deadline is today" : `${left} day${left === 1 ? "" : "s"} to your deadline`}`, "Plan", active ? `/research/p/${active.id}` : "/research/setup?edit=1"]);
  if (active && !active.question) attention.push(["target", "Write your research question", "Write", `/research/p/${active.id}`]);
  if (active && !active.sources) attention.push(["search", "Your library is empty: find your first sources", "Discover", `/research/p/${active.id}/library`]);
  if (active && active.sources && !active.sections) attention.push(["pen", "Start writing your first section", "Write", `/research/p/${active.id}/write`]);
  if (active && active.sections && active.stage !== "done") attention.push(["eye", "Get an examiner-style critique of your writing", "Critique", `/research/critique?p=${active.id}`]);
  const feed = (data.activity || []).slice(0, 5);
  content.replaceChildren(hero,
    h("section", { class: "bw3-group" }, h("h2", null, "Needs your attention"), attention.length ? h("div", { class: "bw3-attn" }, ...attention.slice(0, 4).map(([ic, tx, cta, to]) => h("a", { href: to, "data-link": "", class: "bw3-attn-row" }, h("span", { class: "bw3-attn-ic" }, icon(ic)), h("span", null, tx), h("em", null, cta))))
      : h("div", { class: "bw3-allgood" }, icon("check"), h("span", null, h("b", null, "You’re all caught up."), h("small", null, "Start a new project or upload a draft you already have.")))),
    h("div", { class: "bw3-stats" }, ...[["Projects", projs.length, "/research/projects"], ["Sources", projs.reduce((n, x) => n + (x.sources || 0), 0), "/research/discover"], ["Words written", projs.reduce((n, x) => n + (x.words || 0), 0), active ? `/research/p/${active.id}/write` : "/research/projects"]].map(([l, v, to]) => h("a", { href: to, "data-link": "", class: "bw3-stat" }, h("small", null, l), h("strong", null, num(v))))),
    h("section", { class: "bw3-group" }, h("h2", null, "Where your work lives"), h("div", { class: "bw3-hubs" }, ...Object.entries(HUBS).map(([k, H]) => h("a", { href: k === "projects" ? "/research/projects" : `/research/${k}`, "data-link": "", class: "bw3-hub rw-hub-" + k }, h("span", { class: "bw3-hub-ic" }, icon(H.icon)), h("b", null, H.name), h("small", null, H.blurb))))),
    projs.length ? h("section", { class: "bw3-group" }, h("div", { class: "bw-row" }, h("h2", null, "Your projects"), h("a", { href: "/research/projects", "data-link": "", class: "bw-link" }, "See all")),
      h("div", { class: "bw3-docs" }, ...projs.slice(0, 4).map((x) => h("a", { href: `/research/p/${x.id}`, "data-link": "", class: "bw3-doc rw-doc" }, h("span", { class: "bw3-doc-kind" }, STAGE[x.stage] || x.stage), h("b", null, x.title), h("small", null, `${num(x.sources)} sources · updated ${ago(x.updated_at)}`), h("strong", null, `${num(x.words)} words`))))) : null,
    feed.length ? h("section", { class: "bw3-group" }, h("h2", null, "Recent activity"), h("div", { class: "bw3-attn" }, ...feed.map((l) => h("a", { href: `/research/p/${l.project_id}`, "data-link": "", class: "bw3-attn-row" }, h("span", { class: "bw3-attn-ic rw-act" + (l.actor === "simrah" ? " s" : "") }, icon(l.actor === "simrah" ? "sparkles" : "user")), h("span", null, `${l.actor === "simrah" ? "Simrah" : "You"} ${activityText(l)}`), h("em", null, ago(l.at)))))) : null,
    h("section", { class: "bw3-group" }, h("h2", null, "Research tools"), h("div", { class: "bw3-tiles" }, ...["gaps", "critique", "plagiarism", "humanize", "journey", "discover", "importDraft", "cite", "stats", "resources"].map(tile))),
    h("a", { href: "/research/more", "data-link": "", class: "bw3-findtool" }, icon("grid"), h("span", null, "All research tools")));
  if (trialBanner) content.prepend(trialBanner);
  void go;
}
