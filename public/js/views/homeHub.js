// v2.53 Home: one mobile-first home per kind of person. It replaces Grow in the bar. Each home opens with a greeting and
// the ask box, four "start here" cards, then the apps and features that person uses, in short named groups; everything
// else is one tap away under "More". Administrators get their own home (the control room). Links only, so it opens fast.
import { api } from "../api.js";
import { go, isPro, isSecondary, learnerType, state } from "../main.js";
import { h, icon } from "../ui.js";
import { portrait } from "../portrait.js";
import { superAdmin } from "../navroles.js";
import { envOf } from "../simrahFeatures.js";
import { visibleApps, noteAppUse } from "./apps.js";

const on = (flag) => !flag || superAdmin() || state.config?.features?.[flag] !== false;
/** Tools that live outside the Apps catalogue: [id, label, sub, icon, path, flag, tone]. */
const EXTRA = Object.fromEntries([
  ["promotion", "Promotion exams", "Civil service, bank and job tests, timed mocks", "trend", "/promotion", "promotion", "#0e7490"],
  ["certs", "Certifications", "ICAN, ACCA, CIPM, Bar, NMCN and more", "award", "/certs", "career", "#7c3aed"],
  ["jobs", "Jobs and gigs", "Matched adverts, Nigeria and abroad", "search", "/jobs", "career", "#1d4ed8"],
  ["goal", "My goal", "Your pathway, steps and matched lessons", "compass", "/goal", "career", "#6d28d9"],
  ["toolkit", "Career toolkit", "Pitch, memo, minutes, interview practice", "briefcase", "/toolkit", "futureReady", "#0f766e"],
  ["aiproof", "AI-proof plan", "A 30-day plan for your job", "bolt", "/ai-proof", "futureReady", "#b45309"],
  ["aiskills", "AI-smart lessons", "Use AI well, honestly", "layers", "/ai-skills", "futureReady", "#6d28d9"],
  ["cgpa", "CGPA planner", "Plan the class of degree you want", "chart", "/cgpa", "career", "#7c3aed"],
  ["paths", "Career paths", "Courses and careers that fit you", "compass", "/toolkit?tool=careerPaths", "futureReady", "#6d28d9"],
  ["essay", "Essay coach", "Scholarship and admission essays", "pencil", "/toolkit?tool=essay", "futureReady", "#b45309"],
  ["interview", "Interview practice", "Scholarship and job interviews", "chat", "/toolkit?tool=interview", "futureReady", "#1d4ed8"],
  ["rhome", "Research home", "Projects, papers and writing", "book", "/research", null, "#1e3a8a"],
  ["rprojects", "Projects", "Your research projects", "book", "/research/projects", null, "#1f6fb2"],
  ["rdiscover", "Discover papers", "Find and read papers", "search", "/research/discover", null, "#0e7490"],
  ["rlab", "Research lab", "Cite, stats and sampling tools", "flask", "/research/lab", null, "#6a4fc4"],
  ["bhome", "Business home", "Sales, stock, money and brand", "briefcase", "/business", null, "#b45309"],
  ["bsell", "Sell", "Orders, customers and your shop", "store", "/business/sell", null, "#15803d"],
  ["bmoney", "Money", "Income, expenses and invoices", "coins", "/business/money", null, "#0f766e"],
  ["bgrow", "Grow", "Marketing and your brand", "rocket", "/business/grow", null, "#c2410c"],
  ["a-admin", "Administration", "Users, settings, the AI", "shield", "/admin", null, "#7f1d1d"],
  ["a-live", "Live", "Who is on now, TV and media picks", "chart", "/admin?tab=live", null, "#b91c1c"],
  ["a-support", "Support", "Messages from users", "chat", "/admin/support", null, "#0369a1"],
  ["a-apps", "Apps and features", "Switch tools on or off", "apps", "/admin/apps", null, "#6d28d9"],
  ["a-home", "Home screen", "Choose what learners see", "home", "/admin/home", null, "#0b7a5a"],
  ["a-custom", "Customize", "Name, colours and branding", "sparkle", "/admin/customize", null, "#c9a227"],
  ["a-modules", "Modules", "Pages you built", "layers", "/admin/modules", null, "#4f46e5"],
  ["a-library", "Library", "Courses, books and papers", "library", "/admin/library", null, "#1f6fb2"],
  ["a-research", "Research admin", "Researchers and their limits", "book", "/admin/research", null, "#1e3a8a"],
  ["a-business", "Business admin", "Shops and plans", "briefcase", "/admin/business", null, "#b45309"],
  ["a-dev", "Developer", "Console, jobs, view as", "code", "/admin/dev", null, "#1e293b"],
  ["a-chat", "Admin chat", "Ask Simrah about the app", "chat", "/admin/chat", null, "#0f766e"],
].map((a) => [a[0], a]));

/** Per kind of person: tone, greeting line, ask placeholder, four start cards, then named groups of app ids. */
const HOMES = {
  secondary: { k: "Secondary school", line: "Your subjects, exam practice and a clear head.", ask: "Ask about a subject, a past question or a career", tone: "teal",
    start: ["school", "library", "solve", "gizmo"],
    groups: [["Study", ["examkit", "records", "focus", "mark", "notes", "ijmb"]], ["Your future", ["paths", "aiskills", "essay", "interview", "skillhub"]], ["Read and make", ["reads", "docs", "write", "translate", "calculator", "encyclopedia"]], ["Watch and listen", ["livetv", "sports", "radio", "player"]], ["Faith and life", ["faith", "bible", "deen", "quran", "circles", "games", "chef"]]] },
  university: { k: "University and college", line: "Courses, CGPA, projects and your next step.", ask: "Ask about your course, project or career", tone: "indigo",
    start: ["library", "unifind", "solve", "cgpa"],
    groups: [["Study", ["gizmo", "examkit", "records", "focus", "notes", "mark", "circles"]], ["Write and present", ["write", "slides", "sheet", "docs", "pdf", "reads"]], ["Career", ["pro", "cv", "jobs", "toolkit", "certs", "aiproof", "skillhub", "buildlab"]], ["Watch and listen", ["livetv", "sports", "radio", "player"]], ["Everyday", ["translate", "faith", "bible", "deen", "health", "law", "chef"]]] },
  professional: { k: "Working professional", line: "Promotion exams, certifications and the tools for your work.", ask: "Ask about your work, an exam or your career", tone: "slate",
    start: ["pro", "promotion", "cv", "skillhub"],
    groups: [["At work", ["law", "health", "desk", "translate", "toolkit"]], ["Office", ["docs", "write", "sheet", "slides", "pdf", "image"]], ["Career", ["certs", "goal", "jobs", "aiproof", "circles", "reads", "buildlab"]], ["Watch and listen", ["livetv", "sports", "radio", "player"]], ["Life", ["faith", "bible", "deen", "chef", "news", "identify"]]] },
  research: { k: "Researcher", line: "Your projects, papers and writing in one place.", ask: "Ask about a paper, a method or your draft", tone: "navy",
    start: ["rhome", "rprojects", "rdiscover", "rlab"],
    groups: [["Write and present", ["write", "slides", "sheet", "docs", "pdf"]], ["Read and find", ["reader", "reads", "encyclopedia", "news"]], ["Make", ["translate", "imagestudio", "code", "lab3d"]], ["Watch and listen", ["livetv", "radio", "player"]]] },
  business: { k: "Business", line: "Sell, track your money and grow your brand.", ask: "Ask about pricing, a customer message or your books", tone: "amber",
    start: ["bhome", "bsell", "bmoney", "bgrow"],
    groups: [["Paperwork", ["docs", "write", "sheet", "slides", "pdf", "cv"]], ["Make", ["imagestudio", "video", "translate", "code"]], ["Help", ["law", "desk", "health"]], ["Watch and listen", ["livetv", "sports", "radio", "player"]]] },
  general: { k: "Simrah", line: "Ask, scan, write, watch and listen.", ask: "Ask Simrah anything, or say what you need done", tone: "teal",
    start: ["docs", "write", "translate", "player"],
    groups: [["Documents", ["sheet", "slides", "pdf", "image", "cv", "reader"]], ["Watch and listen", ["livetv", "hausatv", "sports", "radio"]], ["Help for life", ["health", "law", "desk", "chef", "news", "identify"]], ["Create", ["imagestudio", "video", "code", "lab3d", "games"]], ["Faith", ["faith", "bible", "deen", "quran"]]] },
  admin: { k: "Administrator", line: "The control room: people, content, the AI and the app itself.", ask: "Ask Simrah about the app, its users or its costs", tone: "crimson",
    start: ["a-admin", "a-live", "a-support", "a-apps"],
    groups: [["Run the app", ["a-home", "a-custom", "a-modules", "a-library"]], ["Workspaces", ["a-research", "a-business", "a-chat", "a-dev"]], ["Preview as a user", ["library", "docs", "player", "sports"]]] },
};

/** Which home this person sees. */
export function homeKind() {
  if (state.user?.role === "admin" && !state.viewAs) return "admin";
  const env = envOf(state.user?.profile);
  if (env === "research") return "research";
  if (env === "business") return "business";
  const lt = learnerType();
  if (isSecondary()) return "secondary";
  if (["university", "tertiary"].includes(lt)) return "university";
  if (isPro()) return "professional";
  return "general";
}

export async function homeHub({ main, setTitle }) {
  setTitle("");
  if (!document.getElementById("home2-style")) document.head.append(h("link", { id: "home2-style", rel: "stylesheet", href: "/css/home2.css?v=2.57.1" }));
  main.className = "main hx-main";
  const kind = homeKind(), H = HOMES[kind];
  const byId = new Map();
  for (const [, , items] of visibleApps()) for (const a of items) byId.set(a[0], a);
  for (const [id, a] of Object.entries(EXTRA)) if (!byId.has(id) && on(a[5])) byId.set(id, a);
  const placed = new Set(), pick = (ids) => ids.filter((id) => byId.has(id)).map((id) => { placed.add(id); return byId.get(id); });
  const first = String(state.user?.name || "").split(/\s+/)[0], hr = new Date().getHours();
  const hello = `${hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening"}${first ? `, ${first}` : ""}`;

  const ask = h("input", { class: "hx-ask", placeholder: H.ask, "aria-label": "Ask Simrah", enterkeyhint: "send" });
  const sendAsk = () => go(ask.value.trim() ? `/chat?q=${encodeURIComponent(ask.value.trim())}` : "/chat");
  ask.addEventListener("keydown", (e) => { if (e.key === "Enter") sendAsk(); });

  const card = ([id, label, sub, ic, path, , tone]) => h("a", { class: "hx-card", href: path, "data-link": "", style: { "--c": tone }, onclick: () => noteAppUse(id) },
    h("span", { class: "hx-ic" }, icon(ic)), h("b", null, label), h("small", null, sub));
  const row = ([id, label, sub, ic, path, , tone]) => h("a", { class: "hx-row", href: path, "data-link": "", style: { "--c": tone }, onclick: () => noteAppUse(id) },
    h("span", { class: "hx-ic sm" }, icon(ic)), h("span", { class: "hx-tx" }, h("b", null, label), h("small", null, sub)), icon("next"));

  const start = pick(H.start);
  const groups = H.groups.map(([title, ids]) => [title, pick(ids)]).filter(([, l]) => l.length);
  const rest = [...byId.values()].filter((a) => !placed.has(a[0]) && !a[0].startsWith("a-"));
  const chips = groups.map(([t]) => t);
  let sel = "All";
  const bar = h("div", { class: "hx-chips", role: "tablist", "aria-label": "Show" });
  const secs = groups.map(([title, list]) => h("section", { class: "hx-sec", "data-g": title }, h("h3", null, title, h("small", null, String(list.length))), h("div", { class: "hx-list" }, list.map(row))));
  const draw = () => {
    bar.replaceChildren(...["All", ...chips].map((t) => h("button", { type: "button", role: "tab", class: t === sel ? "on" : "", "aria-selected": String(t === sel), onclick: () => { sel = t; draw(); } }, t)));
    for (const s of secs) s.hidden = sel !== "All" && s.dataset.g !== sel;
  };
  draw();

  const mine = kind === "research" ? ["/research", "Open my research workspace", "book"] : kind === "business" ? ["/business", "Open my business workspace", "briefcase"] : kind === "admin" ? ["/admin", "Open Administration", "shield"] : null;
  const recent = h("div", { class: "hx-recent" });
  main.replaceChildren(h("div", { class: `hx hx-${H.tone} hx-k-${kind}` },
    h("header", { class: "hx-hero" }, h("span", { class: "hx-deco a", "aria-hidden": "true" }), h("span", { class: "hx-deco b", "aria-hidden": "true" }),
      h("div", { class: "hx-top" }, portrait({ size: 52 }), h("div", null, h("small", null, `${hello} · ${H.k}`), h("h1", null, H.line))),
      h("div", { class: "hx-askbox" }, icon("sparkle"), ask, h("button", { class: "hx-go", type: "button", "aria-label": "Ask Simrah", onclick: sendAsk }, icon("send"))),
      mine ? h("a", { class: "hx-mine", href: mine[0], "data-link": "" }, icon(mine[2]), h("span", null, mine[1]), icon("next")) : null),
    kind === "admin" ? h("div", { class: "hx-stats", id: "hx-stats" }) : null,
    start.length ? h("section", { class: "hx-start", "aria-label": "Start here" }, start.map(card)) : null,
    recent,
    h("div", { class: "hx-bar" }, h("h2", null, kind === "admin" ? "Control room" : "Your apps"), bar),
    ...secs,
    rest.length ? h("details", { class: "hx-more" }, h("summary", null, icon("apps"), h("span", null, `More from Simrah (${rest.length})`)), h("div", { class: "hx-list" }, rest.map(row))) : null,
    h("a", { class: "hx-all", href: "/apps", "data-link": "" }, icon("apps"), h("span", null, h("b", null, "All Simrah apps"), h("small", null, "Search everything and pin your favourites")), icon("next"))));

  // admin: a quick read of the app (plain numbers, quietly skipped if the call fails)
  if (kind === "admin") {
    try {
      const s = await api.get("/api/admin/overview", { quiet: true });
      const bits = [["Users", Array.isArray(s?.users) ? s.users.length : null], ["Open support", s?.support], ["Waiting approval", s?.catalogue?.pending]].filter(([, v]) => Number.isFinite(Number(v)) && v !== null);
      document.getElementById("hx-stats")?.replaceChildren(...bits.map(([l, v]) => h("div", { class: "hx-stat" }, h("b", null, String(v)), h("small", null, l))));
    } catch { /* no overview */ }
  }
  // what you were working on (this phone only)
  try {
    const items = [];
    const { docStore } = await import("../docs/store.js");
    for (const d of await docStore(state.user?.id || "guest").list()) items.push({ at: d.updated, ic: "scan", t: d.title, s: `Document · ${d.pages.length} page${d.pages.length === 1 ? "" : "s"}`, href: `/docs/${d.id}` });
    items.sort((a, b) => b.at - a.at);
    if (items.length) recent.replaceChildren(h("section", { class: "hx-sec" }, h("h3", null, "Pick up where you left off"), h("div", { class: "hx-list" }, items.slice(0, 3).map((x) => h("a", { class: "hx-row", href: x.href, "data-link": "" }, h("span", { class: "hx-ic sm" }, icon(x.ic)), h("span", { class: "hx-tx" }, h("b", null, x.t), h("small", null, x.s)), icon("next"))))));
  } catch { /* nothing yet */ }
}
