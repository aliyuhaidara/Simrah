// v2.53 Home: one mobile-first home per kind of person. It replaces Grow in the bar. Each home opens with a greeting and
// the ask box, four "start here" cards, then the apps and features that person uses, in short named groups; everything
// else is one tap away under "More". Administrators get their own home (the control room). Links only, so it opens fast.
import { api } from "../api.js";
import { go, isPro, isSecondary, learnerType, setUnread, state } from "../main.js";
import { h, icon } from "../ui.js";
import { maybeShowGuideOnce } from "../guide.js";
import { showNews } from "../quota.js";
import { superAdmin } from "../navroles.js";
import { envOf } from "../simrahFeatures.js";
import { visibleApps, noteAppUse } from "./apps.js";

const on = (flag) => !flag || superAdmin() || state.config?.features?.[flag] !== false;
/** Tools that live outside the Apps catalogue: [id, label, sub, icon, path, flag, tone]. */
const EXTRA = Object.fromEntries([
  ["promotion", "Promotion exams", "Civil service, bank and job tests, timed mocks", "trend", "/promotion", "promotion", "#0e7490"],
  ["certs", "Certifications", "ICAN, ACCA, CIPM, Bar, NMCN and more", "award", "/certs", "certsPage", "#7c3aed"],
  ["jobs", "Jobs and gigs", "Matched adverts, Nigeria and abroad", "search", "/jobs", "career", "#1d4ed8"],
  ["goal", "My goal", "Your pathway, steps and matched lessons", "compass", "/goal", "career", "#6d28d9"],
  ["toolkit", "Career toolkit", "Pitch, memo, minutes, interview practice", "briefcase", "/toolkit", "futureReady", "#0f766e"],
  ["aiproof", "AI-proof plan", "A 30-day plan for your job", "bolt", "/ai-proof", "futureReady", "#b45309"],
  ["aiskills", "AI-smart lessons", "Use AI well, honestly", "layers", "/ai-skills", "futureReady", "#6d28d9"],
  ["cgpa", "CGPA planner", "Plan the class of degree you want", "chart", "/cgpa", "cgpa", "#7c3aed"],
  ["paths", "Career paths", "Courses and careers that fit you", "compass", "/toolkit?tool=careerPaths", "futureReady", "#6d28d9"],
  ["essay", "Essay coach", "Scholarship and admission essays", "pencil", "/toolkit?tool=essay", "futureReady", "#b45309"],
  ["interview", "Interview practice", "Scholarship and job interviews", "chat", "/toolkit?tool=interview", "futureReady", "#1d4ed8"],
  ["rhome", "Research home", "Projects, papers and writing", "book", "/research", "research", "#1e3a8a"],
  ["rprojects", "Projects", "Your research projects", "book", "/research/projects", "research", "#1f6fb2"],
  ["rdiscover", "Discover papers", "Find and read papers", "search", "/research/discover", "research", "#0e7490"],
  ["rlab", "Research lab", "Cite, stats and sampling tools", "flask", "/research/lab", "research", "#6a4fc4"],
  ["bhome", "Business home", "Sales, stock, money and brand", "briefcase", "/business", "businessApp", "#b45309"],
  ["bsell", "Sell", "Orders, customers and your shop", "store", "/business/sell", "businessApp", "#15803d"],
  ["bmoney", "Money", "Income, expenses and invoices", "coins", "/business/money", "businessApp", "#0f766e"],
  ["bgrow", "Grow", "Marketing and your brand", "rocket", "/business/grow", "businessApp", "#c2410c"],
  ["a-admin", "Administration", "Users, settings, the AI", "shield", "/admin", null, "#7f1d1d"],
  ["a-live", "Live", "Who is on now, TV and media picks", "chart", "/admin?tab=live", null, "#b91c1c"],
  ["a-support", "Support", "Messages from users", "chat", "/admin/support", null, "#0369a1"],
  ["a-apps", "Apps and features", "Switch each one on or off", "apps", "/admin/features", null, "#6d28d9"],
  ["a-home", "Study plan page", "Choose what learners see there", "home", "/admin/home", null, "#0b7a5a"],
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
  secondary: { k: "Secondary school", line: "Your subjects, exam practice and a clear head.", ask: "Ask about a subject, a past question or a career",
    start: ["school", "library", "solve", "gizmo"],
    groups: [["Study", ["examkit", "records", "focus", "mark", "notes", "ijmb"]], ["Your future", ["paths", "aiskills", "essay", "interview", "skillhub"]], ["Read and make", ["reads", "docs", "write", "simcut", "translate", "calculator", "encyclopedia"]], ["Watch and listen", ["livetv", "sports", "radio", "player"]], ["Faith and life", ["faith", "bible", "deen", "quran", "circles", "games", "chef"]]] },
  university: { k: "University and college", line: "Courses, CGPA, projects and your next step.", ask: "Ask about your course, project or career",
    start: ["library", "unifind", "solve", "cgpa"],
    groups: [["Study", ["gizmo", "examkit", "records", "focus", "notes", "mark", "circles"]], ["Write and present", ["write", "slides", "sheet", "simcut", "insight", "docs", "pdf", "reads"]], ["Career", ["pro", "cv", "jobs", "toolkit", "certs", "aiproof", "skillhub", "buildlab"]], ["Watch and listen", ["livetv", "sports", "radio", "player"]], ["Everyday", ["translate", "faith", "bible", "deen", "health", "law", "chef"]]] },
  professional: { k: "Working professional", line: "Promotion exams, certifications and the tools for your work.", ask: "Ask about your work, an exam or your career",
    start: ["pro", "promotion", "cv", "skillhub"],
    groups: [["At work", ["office", "insight", "audit", "law", "health", "desk", "translate", "toolkit"]], ["Office", ["docs", "write", "sheet", "slides", "pdf", "image", "simcut"]], ["Career", ["certs", "goal", "jobs", "aiproof", "circles", "reads", "buildlab"]], ["Watch and listen", ["livetv", "sports", "radio", "player"]], ["Life", ["faith", "bible", "deen", "chef", "news", "identify"]]] },
  research: { k: "Researcher", line: "Your projects, papers and writing in one place.", ask: "Ask about a paper, a method or your draft",
    start: ["rhome", "rprojects", "rdiscover", "rlab"],
    groups: [["Write and present", ["insight", "write", "slides", "sheet", "docs", "pdf"]], ["Read and find", ["reader", "reads", "encyclopedia", "news"]], ["Make", ["translate", "simcut", "imagestudio", "code", "lab3d"]], ["Watch and listen", ["livetv", "radio", "player"]]] },
  business: { k: "Business", line: "Sell, track your money and grow your brand.", ask: "Ask about pricing, a customer message or your books",
    start: ["bhome", "bsell", "bmoney", "bgrow"],
    groups: [["Paperwork", ["office", "insight", "audit", "docs", "write", "sheet", "slides", "pdf", "cv"]], ["Make", ["simcut", "imagestudio", "video", "translate", "code"]], ["Help", ["law", "desk", "health"]], ["Watch and listen", ["livetv", "sports", "radio", "player"]]] },
  general: { k: "Simrah", line: "Ask, scan, write, watch and listen.", ask: "Ask Simrah anything, or say what you need done",
    start: ["docs", "write", "translate", "player"],
    groups: [["Documents", ["sheet", "slides", "insight", "pdf", "image", "cv", "reader"]], ["Watch and listen", ["livetv", "hausatv", "sports", "radio"]], ["Help for life", ["health", "law", "desk", "chef", "news", "identify"]], ["Create", ["simcut", "imagestudio", "video", "code", "lab3d", "games"]], ["Faith", ["faith", "bible", "deen", "quran"]]] },
  admin: { k: "Administrator", line: "The control room: people, content, the AI and the app itself.", ask: "Ask Simrah about the app, its users or its costs",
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

const css = (id, href) => { if (!document.getElementById(id)) document.head.append(h("link", { id, rel: "stylesheet", href })); };
const phoneNow = () => matchMedia("(max-width: 900px)").matches;

/** v3.0 The one thing to study next, for people with courses. The rest of the day is on the Study plan (/study). */
async function studyNext(box) {
  const d = await api.get("/api/dashboard", { quiet: true });
  setUnread(d.unread);
  showNews(d.quota);
  if (!box.isConnected) return;
  const { stepWords, planHref, topNotes } = await import("./today.js");
  const notes = topNotes(d); // an administrator's announcement, until it is closed
  if (!d.packs?.length) return box.replaceChildren(...notes);
  const lead = d.plan.find((x) => x.kind === "learn") || d.plan[0] || null, words = lead ? stepWords(d, lead) : null;
  const days = d.exam?.daysLeft;
  box.replaceChildren(...notes, h("section", { class: "hh-next", "aria-label": "Your studies" },
    h("div", null, h("small", null, words ? words[0] : "All caught up"), h("h2", null, words ? words[1] : "Nothing is due today"), h("p", null, words ? words[2] : "Open a course to learn something new."),
      Number.isFinite(days) && days >= 0 ? h("p", null, `The exam for ${d.exam.pack} is in ${days} day${days === 1 ? "" : "s"}.`) : null),
    h("div", { class: "hh-acts" }, h("a", { class: "hh-btn", href: words ? planHref(lead) : "/library", "data-link": "" }, words ? words[3] : "Open my courses"), h("a", { class: "hh-more", href: "/study", "data-link": "" }, "Today's study plan"))));
}

export async function homeHub({ main, setTitle }) {
  setTitle("");
  css("portal-fonts", "/css/portal-fonts.css?v=300"); css("front-css", "/css/front.css?v=330");
  main.className = "main hh";
  const kind = homeKind(), H = HOMES[kind], who = state.config?.assistantName || "Simrah";
  const byId = new Map();
  for (const [, , items] of visibleApps()) for (const a of items) byId.set(a[0], a);
  for (const [id, a] of Object.entries(EXTRA)) if (!byId.has(id) && on(a[5])) byId.set(id, a);
  const placed = new Set(), pick = (ids) => ids.filter((id) => byId.has(id)).map((id) => { placed.add(id); return byId.get(id); });
  const first = String(state.user?.name || "").split(/\s+/)[0], hr = new Date().getHours();
  const hello = `${hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening"}${first ? `, ${first}` : ""}`;

  const ask = h("input", { type: "text", placeholder: H.ask, "aria-label": `Ask ${who}`, enterkeyhint: "send", autocomplete: "off" });
  const sendAsk = () => go(ask.value.trim() ? `/chat?q=${encodeURIComponent(ask.value.trim())}` : "/chat");
  ask.addEventListener("keydown", (e) => { if (e.key === "Enter") sendAsk(); });

  const row = ([id, label, sub, ic, path, , tone]) => h("a", { class: "hh-row", href: path, "data-link": "", style: { "--c": tone }, onclick: () => noteAppUse(id) },
    h("span", { class: "fp-ic" }, icon(ic)), h("span", null, h("b", null, label), h("small", null, sub)));

  const start = pick(H.start);
  const groups = H.groups.map(([title, ids]) => [title, pick(ids)]).filter(([, l]) => l.length);
  const rest = [...byId.values()].filter((a) => !placed.has(a[0]) && !a[0].startsWith("a-"));
  if (rest.length) groups.push(["Everything else", rest]);

  // v3.0 the board: each group is a sign. Beside its panel on a wide screen; opens in place, under itself, on a phone.
  const board = h("div", { class: "fp-board hh-board" }), signs = [], rooms = [];
  const choose = (i, wanted) => signs.forEach((s, n) => { const yes = n === i && wanted; s.firstChild.setAttribute("aria-expanded", String(yes)); rooms[n].classList.toggle("on", yes); });
  groups.forEach(([title, list], i) => {
    const sign = h("h3", { class: "fp-sign", style: { "--c": list[0][6] || "#062a4a" } }, h("button", { type: "button", "aria-expanded": "false", "aria-controls": `hh-r-${i}`, onclick: (e) => {
      const was = e.currentTarget.getAttribute("aria-expanded") === "true", top = e.currentTarget.getBoundingClientRect().top;
      if (!phoneNow()) return choose(i, true);
      choose(i, !was);
      scrollBy({ top: sign.getBoundingClientRect().top - top, behavior: "instant" });
    } }, h("span", { class: "fp-ic" }, icon(title === "Everything else" ? "apps" : list[0][3])), h("span", null, title), h("i", { "aria-hidden": "true" })));
    const room = h("div", { class: "fp-room", id: `hh-r-${i}`, style: { "--c": list[0][6] || "#062a4a" } }, h("div", { class: "hh-list" }, list.map(row)));
    signs.push(sign); rooms.push(room); board.append(sign, room);
  });
  if (groups.length) choose(0, true);

  const mine = kind === "research" ? ["/research", "Open my research workspace"] : kind === "business" ? ["/business", "Open my business workspace"] : kind === "admin" ? ["/admin", "Open Administration"] : null;
  const recent = h("div"), study = h("div"), modules = h("div", { class: "hh-mods" }), stats = kind === "admin" ? h("div", { class: "hh-stats" }) : null;
  main.replaceChildren(
    h("header", { class: "hh-say" }, h("h1", null, hello), h("p", null, H.line),
      h("div", { class: "hh-ask" }, ask, h("button", { class: "hh-btn", type: "button", onclick: sendAsk }, "Ask")),
      mine ? h("a", { class: "hh-more", href: mine[0], "data-link": "" }, mine[1]) : null),
    ...[stats, study, modules,
      start.length ? h("section", { class: "hh-start", "aria-label": "Start here" }, start.map(([id, label, sub, ic, path, , tone]) => h("a", { href: path, "data-link": "", style: { "--c": tone }, onclick: () => noteAppUse(id) }, h("span", { class: "fp-ic" }, icon(ic)), h("b", null, label), h("small", null, sub)))) : null,
      recent,
      h("h2", { class: "hh-h" }, kind === "admin" ? "Control room" : "Your apps"), board,
      h("a", { class: "hh-all", href: "/apps", "data-link": "" }, h("b", null, "All Simrah apps"), h("span", null, "Search everything and pin your favourites."))].filter(Boolean));
  maybeShowGuideOnce();
  if ((state.config?.modules || []).some((m) => m.place === "home")) import("./today.js").then((m) => modules.replaceChildren(...m.moduleCards())).catch(() => {}); // pages an administrator built for Home

  if (["secondary", "university", "professional", "general"].includes(kind)) studyNext(study).catch(() => { /* Home still works with no internet */ });
  // admin: a quick read of the app (plain numbers, quietly skipped if the call fails)
  if (stats) {
    try {
      const s = await api.get("/api/admin/overview", { quiet: true });
      const bits = [["Users", Array.isArray(s?.users) ? s.users.length : null], ["Open support", s?.support], ["Waiting approval", s?.catalogue?.pending]].filter(([, v]) => Number.isFinite(Number(v)) && v !== null);
      stats.replaceChildren(...bits.map(([l, v]) => h("div", null, h("b", null, String(v)), h("small", null, l))));
    } catch { /* no overview */ }
  }
  // what you were working on (this phone only)
  try {
    const items = [];
    const { docStore } = await import("../docs/store.js");
    for (const d of await docStore(state.user?.id || "guest").list()) items.push({ at: d.updated, t: d.title, s: `${d.pages.length} page${d.pages.length === 1 ? "" : "s"}, ${new Date(d.updated).toLocaleDateString(undefined, { day: "numeric", month: "long" })}`, href: `/docs/${d.id}` });
    items.sort((a, b) => b.at - a.at);
    if (items.length) recent.replaceChildren(h("h2", { class: "hh-h" }, "Pick up where you left off"), h("div", { class: "hh-list hh-recent" }, items.slice(0, 3).map((x) => h("a", { class: "hh-row", href: x.href, "data-link": "", style: { "--c": "#0a5a9c" } }, h("span", { class: "fp-ic" }, icon("scan")), h("span", null, h("b", null, x.t), h("small", null, x.s))))));
  } catch { /* nothing yet */ }
}
