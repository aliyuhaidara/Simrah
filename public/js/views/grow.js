// v2.45.1 Grow: the home for working professionals. Promotion exams, certifications and the Library sit up front,
// then the Simrah apps a professional reaches for at work (Law, Medical Desk, CV Studio, Docs and more). All links,
// no AI, so it opens instantly and works offline for whatever is cached.
import { api } from "../api.js";
import { isPro, isSecondary, state } from "../main.js";
import { h, icon } from "../ui.js";
import { portrait } from "../portrait.js";
import { superAdmin } from "../navroles.js";

const on = (flag) => !flag || superAdmin() || state.config?.features?.[flag] !== false;

// v2.50 Grow serves three kinds of learner. Professionals keep their work apps; university and secondary students get their
// own Grow home (courses, career tools, skills) now that My Path is retired and its tools live here as separate pages.
const PRO = {
  hero: ["Grow your career", "Pass the next promotion exam, earn a certification and keep the tools for your work in one place.", "Ask Simrah about your work, exam or career", "Your work apps"],
  spotlight: [
    ["promotion", "Promotion exams", "Civil service, bank and job tests, timed mocks", "trend", "/promotion", "promotion", "#0e7490"],
    ["cert", "Certifications", "ICAN, ACCA, CIPM, Bar, NMCN and more", "award", "/certs", "career", "#7c3aed"],
    ["cv", "CV Studio", "CVs, cover letters and interview practice", "file", "/cv", "cvStudio", "#0f4c5c"],
    ["skillhub", "Skill Hub", "Free courses and resources to learn any skill", "bolt", "/skill-hub", "skillHub", "#c2410c"],
  ],
  groups: [
    ["At work", [
      ["law", "Simrah Law", "Rights, contracts, legal letters", "scale", "/law", "law", "#0b2a45"],
      ["health", "Medical Desk", "Symptoms, medicines, lab results", "heart", "/health", "healthDesk", "#be123c"],
      ["desk", "Simrah Desk", "Letters, applications, planners", "sparkle", "/helpers", "helpers", "#c9a227"],
      ["translate", "Translate", "Type, speak or snap", "globe", "/translate", "translate", "#2563eb"],
    ]],
    ["Career", [
      ["goal", "My goal", "Your pathway, steps and matched lessons", "compass", "/goal", "career", "#6d28d9"],
      ["toolkit", "Career toolkit", "Pitch, memo, minutes, negotiation", "briefcase", "/toolkit", "futureReady", "#0f766e"],
      ["jobs", "Jobs and gigs", "Matched adverts, Nigeria and abroad", "search", "/jobs", "career", "#1d4ed8"],
      ["aiproof", "AI-proof plan", "A 30-day plan for your job", "bolt", "/ai-proof", "futureReady", "#b45309"],
      ["circles", "Circles", "Learn with colleagues", "group", "/circles", "circles", "#0e7490"],
      ["reads", "Reads", "Books to read offline", "book", "/library/books", "reads", "#9a3412"],
    ]],
    ["Office", [
      ["docs", "Docs", "Scan, sign, convert", "scan", "/docs", "docs", "#0891b2"],
      ["write", "Writer", "Memos and letters", "paper", "/docs/write", "docWriter", "#2563eb"],
      ["sheet", "Sheets", "Budgets and tables", "calc", "/docs/sheet", "docSheets", "#16a34a"],
      ["slides", "Slides", "Presentations", "layers", "/docs/slides", "docSlides", "#ea580c"],
    ]],
  ],
};
const UNI = {
  hero: ["Grow beyond the lecture hall", "Plan your CGPA, build your CV, find internships and pick up the skills employers ask for.", "Ask Simrah about your course, project or career", "Your student apps"],
  spotlight: [
    ["library", "Library", "Your courses, reviews and study packs", "library", "/library", null, "#1f6fb2"],
    ["cgpa", "CGPA planner", "Plan the class of degree you want", "chart", "/cgpa", "career", "#7c3aed"],
    ["cv", "CV Studio", "A graduate CV, cover letters, interviews", "file", "/cv", "cvStudio", "#0f4c5c"],
    ["skillhub", "Skill Hub", "Free courses and resources to learn any skill", "bolt", "/skill-hub", "skillHub", "#c2410c"],
  ],
  groups: [
    ["Study", [
      ["find", "Find my courses", "Your department's courses, ready to study", "search", "/find-courses", "uniCourses", "#0b7a5a"],
      ["gizmo", "Gizmo", "Flashcards, quizzes and live games", "bolt", "/recall", "recall", "#6a4fc4"],
      ["solve", "Quick Solve", "Snap a question, get a worked answer", "scan", "/solve", "quickSolve", "#c2410c"],
      ["records", "Study records", "Timetable, mastery and progress", "paper", "/record", null, "#475569"],
      ["focus", "Focus", "A calm study timer", "target", "/focus", "focus", "#0f766e"],
    ]],
    ["Career", [
      ["jobs", "Jobs and internships", "Matched adverts, Nigeria and abroad", "search", "/jobs", "career", "#1d4ed8"],
      ["toolkit", "Career toolkit", "Interview, essay, project, prompt lab", "briefcase", "/toolkit", "futureReady", "#0f766e"],
      ["aiproof", "Is my course AI-proof?", "What employers want now", "bolt", "/ai-proof", "futureReady", "#b45309"],
      ["aiskills", "AI-smart lessons", "Short lessons on using AI well", "layers", "/ai-skills", "futureReady", "#6d28d9"],
      ["certs", "Certifications", "Credentials that fit your field", "award", "/certs", "career", "#7c3aed"],
      ["circles", "Study Circles", "Learn with others", "group", "/circles", "circles", "#0e7490"],
    ]],
    ["Write and present", [
      ["docs", "Docs", "Scan, sign, convert", "scan", "/docs", "docs", "#0891b2"],
      ["write", "Writer", "Reports and letters", "paper", "/docs/write", "docWriter", "#2563eb"],
      ["slides", "Slides", "Presentations", "layers", "/docs/slides", "docSlides", "#ea580c"],
      ["reads", "Reads", "Books to read offline", "book", "/library/books", "reads", "#9a3412"],
      ["build", "Build Lab", "Turn a goal into a plan", "wand", "/growth", "buildlab", "#be185d"],
    ]],
  ],
};
const SCHOOL = {
  hero: ["Discover your future", "Find the courses and careers that fit you, learn to use AI well and pick up a new skill.", "Ask Simrah about a subject, a career or a skill", "Your apps"],
  spotlight: [
    ["school", "School hub", "Subjects, WAEC, NECO, JAMB", "school", "/school", "school", "#0b7a5a"],
    ["library", "Library", "Your courses, reviews and study packs", "library", "/library", null, "#1f6fb2"],
    ["paths", "Career paths", "Courses and careers that fit you", "compass", "/toolkit?tool=careerPaths", "futureReady", "#6d28d9"],
    ["skillhub", "Skill Hub", "Free courses to learn any skill", "bolt", "/skill-hub", "skillHub", "#c2410c"],
  ],
  groups: [
    ["School", [
      ["gizmo", "Gizmo", "Flashcards, quizzes and live games", "bolt", "/recall", "recall", "#6a4fc4"],
      ["solve", "Quick Solve", "Snap a question, get a worked answer", "scan", "/solve", "quickSolve", "#c2410c"],
      ["records", "Study records", "Timetable and progress", "paper", "/record", null, "#475569"],
      ["focus", "Focus", "A calm study timer", "target", "/focus", "focus", "#0f766e"],
    ]],
    ["Your future", [
      ["skills", "AI-smart lessons", "Use AI to learn faster, honestly", "layers", "/ai-skills", "futureReady", "#6d28d9"],
      ["prompt", "Prompt lab", "Learn the key AI skill", "wand", "/toolkit?tool=promptLab", "futureReady", "#0e7490"],
      ["essay", "Essay coach", "Scholarship and admission essays", "pencil", "/toolkit?tool=essay", "futureReady", "#b45309"],
      ["interview", "Interview practice", "Scholarship and leadership interviews", "chat", "/toolkit?tool=interview", "futureReady", "#1d4ed8"],
      ["brief", "Daily AI brief", "One useful AI idea each day", "sparkle", "/brief", "futureReady", "#be185d"],
    ]],
    ["Read and make", [
      ["reads", "Reads", "Books to read offline", "book", "/library/books", "reads", "#9a3412"],
      ["docs", "Docs", "Scan and convert", "scan", "/docs", "docs", "#0891b2"],
      ["translate", "Translate", "Type, speak or snap", "globe", "/translate", "translate", "#2563eb"],
    ]],
  ],
};
const audience = () => (isSecondary() ? SCHOOL : isPro() ? PRO : UNI);

// v2.47 Grow, redesigned: a decorated hero with Simrah and the ask bar, the course to continue, four spotlight cards,
// a sticky filter bar (All · At work · Career · Office) and app cards that fit a phone's width.
const tile = ([id, label, sub, ic, href, , tone]) => h("a", { class: `gw2-spot gw-${id}`, href, "data-link": "", style: { "--tone": tone } },
  h("span", { class: "gw2-spot-ic" }, icon(ic)), h("span", { class: "gw2-spot-t" }, h("b", null, label), h("small", null, sub)), h("span", { class: "gw2-arrow" }, icon("next")));

const app = ([id, label, sub, ic, href, , tone]) => h("a", { class: `gw2-app gw-${id}`, href, "data-link": "", title: sub, style: { "--tone": tone } },
  h("span", { class: "gw2-app-ic" }, icon(ic)), h("span", { class: "gw2-app-t" }, h("b", null, label), h("small", null, sub)));

export async function grow({ main, setTitle }) {
  setTitle("Grow");
  main.className = "main wide gw gw2";
  const name = String(state.user?.name || "").split(/\s+/)[0];
  const hour = new Date().getHours();
  const hi = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const next = h("div", { class: "gw2-next" });
  const A = audience(), SPOTLIGHT = A.spotlight, GROUPS = A.groups;
  const groups = GROUPS.map(([title, list]) => [title, list.filter((t) => on(t[5]))]).filter(([, l]) => l.length);
  const sections = groups.map(([title, list]) => h("section", { class: "gw2-group", "data-group": title }, h("h3", null, title, h("small", null, `${list.length} app${list.length === 1 ? "" : "s"}`)), h("nav", { class: "gw2-apps", "aria-label": title }, list.map(app))));
  let pick = "All";
  const filters = h("div", { class: "gw2-filter", role: "tablist", "aria-label": "Show apps" });
  const drawFilters = () => {
    filters.replaceChildren(...["All", ...groups.map(([t]) => t)].map((t) => h("button", { type: "button", role: "tab", class: t === pick ? "on" : "", "aria-selected": String(t === pick), onclick: () => { pick = t; drawFilters(); } }, t)));
    for (const sec of sections) sec.hidden = pick !== "All" && sec.dataset.group !== pick;
  };
  drawFilters();
  main.replaceChildren(
    h("header", { class: "gw2-hero" },
      h("span", { class: "gw2-deco a", "aria-hidden": "true" }), h("span", { class: "gw2-deco b", "aria-hidden": "true" }),
      h("div", { class: "gw2-hero-top" }, portrait({ size: 56, cls: "gw2-face" }), h("div", null, h("small", null, hi + (name ? `, ${name}` : "")), h("h1", null, A.hero[0]))),
      h("p", null, A.hero[1]),
      h("a", { class: "gw2-ask", href: "/chat", "data-link": "" }, icon("chat"), h("span", null, A.hero[2]), h("span", { class: "gw2-ask-go" }, icon("next")))),
    next,
    h("section", { class: "gw2-spots", "aria-label": "Start here" }, SPOTLIGHT.filter((t) => on(t[5])).map(tile)),
    h("div", { class: "gw2-bar" }, h("h2", null, A.hero[3]), filters),
    ...sections,
    h("a", { class: "gw2-all", href: "/apps", "data-link": "" }, icon("apps"), h("span", null, h("b", null, "All Simrah apps"), h("small", null, "Search every app and pin your favourites")), icon("next")));
  // Continue the course they were last on (plain data, no AI); quietly skipped offline.
  try {
    const all = await api.get("/api/packs", { quiet: true });
    const packs = (Array.isArray(all) ? all : []).filter((p) => p.status === "ready" && p.topicCount);
    const p = packs.sort((x, y) => String(y.updatedAt || "").localeCompare(String(x.updatedAt || "")))[0];
    if (p) next.replaceChildren(h("a", { class: "gw2-cont", href: `/pack/${p.id}`, "data-link": "" }, h("span", { class: "gw2-cont-ic" }, icon("play")), h("span", { class: "gw2-cont-t" }, h("small", null, "Continue learning"), h("b", null, p.title), h("span", { class: "gw2-cont-bar" }, h("i", { style: { width: `${Math.round(p.progress || 0)}%` } }))), h("span", { class: "gw2-pct" }, `${Math.round(p.progress || 0)}%`)));
  } catch { /* offline: no continue card */ }
}
