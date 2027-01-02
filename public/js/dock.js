import { seesChristian, seesIslamic } from "./profileRules.js";
import { hrefOn } from "./appSwitches.js";
import { isPostgrad } from "./proTracks.js";
import { isPro, isSecondary, learnerType, state } from "./main.js";
import { h, icon } from "./ui.js";
import { growFrom } from "./craft.js";
import { DESK_NAME, superAdmin } from "./navroles.js";
import { appAllowed, openFeatureHub } from "./featureHub.js";

/*
 * v1.17: the phone navigation. v1.24 tidied it: five places at most, similar features merged under one name (each
 * merged place has tabs along its top, see sections.js), and My Deen in the bar itself for Muslim learners:
 *   students:      Home · Study ▴ · Solve (raised) · Grow ▴ · Deen (or Me)
 *   professionals: Home · Courses ▴ · Grow ▴ · Deen (or Insights) · Profile
 * Study:  Library · Simrah Reads · Simrah Encyclopedia · School hub · Study records (timetable, mastery and progress)
 * Grow:   My Path · Simrah News · Promotion exams · Simrah Desk · Simrah Law · Study Circles · Me
 * Me is always one tap away on the picture in the top bar. Administrators see every place, whatever their profile.
 */

/** The studio's one name for every learner: personal, and true for a JSS student and a chartered accountant alike. */
export const PATH_NAME = "Home"; // v2.50 My Path was retired; its tools are pages under Grow
export const pathBlurb = () => (isSecondary() ? "Careers, subjects to choose and using AI well"
  : isPro() ? "Certifications, AI-proof plan, CV and work tools"
  : "CV, CGPA, AI-proof plan and career tools");
export { DESK_NAME, superAdmin };

const f = () => state.config?.features || {};
const on = (key) => superAdmin() || f()[key] !== false;
// v1.65.2 a part an administrator gave this learner shows whatever kind of learner they are.
const gave = (...keys) => keys.some((k) => (state.config?.given || []).includes(k));

/** v3.0 The places in the bar and side bar, without the apps an administrator switched off. */
export function places() {
  const list = allPlaces(); if (superAdmin() || state.user?.organizationProgram) return list;
  const open = (x) => !x.href || hrefOn(x.href, f());
  return list.map((p) => (p.group ? { ...p, group: p.group.filter(open) } : p)).filter((p) => (p.group ? p.group.length : open(p)));
}
function allPlaces() {
  const all = superAdmin();
  // v2.17 an organization learner has a short bar of its own: Home, Courses, Services, AI credit and Profile.
  const org = state.user?.organizationProgram;
  if (org && !all) {
    const c = encodeURIComponent(org.code);
    return [
      { id: "home", href: `/p/${c}`, exact: true, also: [`/program/${c}`], label: "Home", ic: "home" },
      org.isIjmb ? { id: "ijmb", href: "/ijmb", also: ["/school", "/pack", "/topic", "/review", "/mistakes", "/play"], label: "IJMB", ic: "cap" }
        : { id: "library", href: "/library", also: ["/pack", "/topic", "/catalogue", "/school", "/review", "/mistakes", "/record", "/play"], label: "Courses", ic: "library" },
      { id: "services", href: `/p/${c}/services`, label: "Services", ic: "sparkle" },
      { id: "credit", href: "/plans", also: ["/billing"], label: "AI credit", ic: "card" },
      { id: "me", href: "/me", also: ["/settings", "/data", "/privacy", "/cert", "/certificates"], label: "Profile", ic: "user" },
    ];
  }
  // v2.18 the research environment has its own bar.
  const role = state.user?.profile?.role;
  if (role === "researcher" && !all) {
    const deenOn = appAllowed("deen");
    const appsBtn = { id: "apps", label: "Apps", ic: "apps", action: openFeatureHub };
    // v2.22 Inside a project the bar carries the project's own tabs AND a Menu tray with the way home, so a phone is
    // never trapped in a project (before, the bar lost Home and Projects entirely).
    const pm = /^\/research\/p\/([^/]+)/.exec(location.pathname);
    if (pm) {
      const b = `/research/p/${pm[1]}`;
      return [
        { id: "rmenu", label: "Menu", ic: "grid", group: [
          { id: "research", href: "/research", exact: true, label: "Research home", sub: "Your dashboard, deadlines and next step", ic: "home" },
          { id: "projects", href: "/research/projects", label: "All projects", sub: "Switch to another project", ic: "book" },
          { id: "discover", href: "/research/discover", label: "Discover papers", sub: "Search millions of papers", ic: "search" },
          { id: "lab", href: "/research/lab", label: "Research lab", sub: "Cite, stats and sampling tools", ic: "flask" },
          deenOn ? { id: "deen", href: "/deen", label: "My Deen", sub: "Prayer times, Qur'an, hadith and Deen Academy", ic: "crescent", tone: "gold" } : null,
          { id: "apps", label: "All Simrah features", sub: "Studio, books, tools and more", ic: "apps", action: openFeatureHub },
          { id: "me", href: "/me", label: "Profile", sub: "Account, plan and sign out", ic: "user" },
        ].filter(Boolean) },
        { id: "plan", href: b, exact: true, label: "Plan", ic: "target" },
        { id: "library", href: `${b}/library`, label: "Library", ic: "book" },
        { id: "write", href: `${b}/write`, label: "Write", ic: "pen", raised: true },
        { id: "analyse", href: `${b}/analyse`, label: "Analyse", ic: "chart" },
        { id: "simrah", href: `${b}/simrah`, label: "Simrah", ic: "sparkle" },
      ];
    }
    if (!location.pathname.startsWith("/research") && location.pathname !== "/me") return awayBar("research");
    return [
      // v2.45.1 the same five places as the research shell's tray.
      { id: "rchat", href: "/research/chat", label: "Chat", ic: "chat" },
      { id: "projects", href: "/research/projects", also: ["/research/discover", "/research/lab"], label: "Projects", ic: "book" },
      { id: "docs", href: "/docs", label: "Docs", ic: "scan", raised: true },
      appsBtn,
      { id: "rtools", href: "/research/more", also: ["/research/setup", "/research/apps"], label: "Tools", ic: "sliders" },
    ];
  }
  // v2.22 a business owner outside the business workspace (My Deen, Studio, a feature an administrator allowed).
  if (role === "self-employed" && !all) return awayBar("business");
  // Keep the professional navigation branch explicit; the tray builder uses this
  // value for its label, promotion tools, and final tab layout.
  const pro = isPro();
  const school = (isSecondary() || all || gave("school")) && on("school");
  // My Deen (prayer times, azkar, the Qur'an, Ramadan, Nikah and Usrah) for Muslim learners.
  const deen = all || (on("myDeen") && (seesIslamic(state.user?.profile) || gave("myDeen")));
  const faith = on("myFaith") && !all && seesChristian(state.user?.profile); // v2.92 My Faith, for Christians only
  const pathOn = (!!learnerType() || all || gave("career", "futureReady")) && (on("career") || on("futureReady"));
  const desk = (learnerType() || all || gave("helpers", "knowMe")) && (on("helpers") || on("knowMe"));
  const lawOn = (learnerType() || all || gave("law")) && on("law");
  const study = [
    { id: "library", href: "/library", also: ["/catalogue", "/exam-kit", "/notes", "/pack", "/topic", "/new"], label: "Library", sub: on("askNotes") ? "Courses, The Library and your study material" : "Courses, The Library and your study material", ic: "library" },
    { id: "reads", href: "/library/books", label: "Simrah Reads", sub: "Discover books, read and save for offline", ic: "book" },
    on("encyclopedia") ? { id: "encyclopedia", href: "/library/encyclopedia", label: "Simrah Encyclopedia", sub: "Explore reliable reference articles", ic: "encyclopedia" } : null,
    school ? { id: "school", href: "/school", label: "School hub", sub: "Subjects, WAEC, NECO, JAMB", ic: "school" } : null,
    // v1.44 a university, polytechnic or college learner's department courses, found on the web and built with no upload.
    on("uniCourses") && (["university", "tertiary", "both"].includes(learnerType()) || isPostgrad(state.user?.profile) || all || gave("uniCourses")) ? { id: "unifind", href: "/find-courses", label: "Find my courses", sub: "Your department's courses, ready to study", ic: "search" } : null,
    { id: "records", href: "/record", also: ["/timetable", "/review", "/mistakes", "/progress", "/saved-questions"], label: "Study records", sub: "Timetable, mastery, progress and saved work", ic: "paper" },
    // Focus stays available in Study. Exam Day Kit is a Library section.
    on("focus") ? { id: "focus", href: "/focus", label: "Focus", sub: "Study timer and a calmer reset", ic: "target" } : null,
    // v2.34 Simrah Docs: the scanner and document tools.
    on("docs") ? { id: "docs", href: "/docs", label: "Simrah Docs", sub: "Scan, sign, merge and convert documents", ic: "scan" } : null,
    // v2.51 Simrah Player (videos, music, pictures, free TV and radio) and the document reader.
    on("player") ? { id: "player", href: "/player", label: "Simrah Player", sub: "Videos, music, pictures, free live TV and radio", ic: "tv" } : null,
    on("reader") ? { id: "reader", href: "/open", label: "Open a document", sub: "Read and edit PDF, Word, Excel, PowerPoint and text", ic: "file" } : null,
    // v2.32 Simrah Gizmo: AI flashcards, quizzes and live group games.
    on("recall") ? { id: "recall", href: "/recall", label: "Simrah Gizmo", sub: "Flashcards, quizzes and live group games", ic: "bolt" } : null,
    // v1.43 Solve is in this tray for every learner (students had it as the raised button).
    on("quickSolve") || on("marking") ? { id: "solve", href: on("quickSolve") ? "/solve" : "/mark", also: ["/mark"], label: "Solve", sub: on("quickSolve") ? "Quick Solve and marking" : "Marking", ic: "scan" } : null,
    // v2.24 Translate, Identify and 3D Lab moved to the Simrah place.
    ...builtModules("study"),
  ].filter(Boolean);
  const grow = [
    // v2.50 My Path is retired: its tools are separate pages under Grow. Skill Hub is the new learn-anything place.
    on("skillHub") ? { id: "skillhub", href: "/skill-hub", label: "Skill Hub", sub: "Free courses and resources to learn any skill", ic: "bolt", tone: "path" } : null,
    // v2.24 News, Build Lab, the Desk, Law, Brain training, Health Desk, Chef and Reset & Rise moved to the Simrah place.
    // v1.27 promotion exam prep, for working learners.
    (pro || all || gave("promotion")) && on("promotion") ? { id: "promotion", href: "/promotion", label: "Promotion exams", sub: "Papers, CBT mocks, interview practice", ic: "trend", tone: "path" } : null,
    // v2.32 CV Studio.
    on("cvStudio") ? { id: "cv", href: "/cv", label: "CV Studio", sub: "Professional CVs, cover letters and interview prep", ic: "file" } : null,
    (!isSecondary() || all || gave("circles")) && on("circles") ? { id: "circles", href: "/circles", label: "Study Circles", sub: "Learn with others", ic: "group" } : null,
    ...builtModules("grow"),
    all ? { id: "admin", href: "/admin", label: "Administration", sub: "Everything, with full control", ic: "shield" } : null,
    all ? { id: "dev", href: "/admin/dev", label: "Developer", sub: "Console, jobs, view as", ic: "code" } : null,
  ].filter(Boolean);
  const home = { id: "home", href: "/", label: "Home", ic: "home" };
  const me = { id: "me", href: "/me", also: ["/settings", "/data", "/privacy"], label: "Profile", ic: "user" };
  const deenTab = deen ? { id: "deen", href: "/deen", also: ["/deen/knowledge", "/deen/school", "/deen/library"], label: "Deen", ic: "crescent", tone: "gold", featured: true } : null;
  const faithTab = faith ? { id: "faith", href: "/faith", label: "Faith", ic: "cross", tone: "gold", featured: true } : null;
  const studyTab = { id: "study", label: pro ? "Courses" : "Study", ic: "library", group: study };
  const growTab = { id: "grow", label: "Grow", ic: "compass", group: grow };
  // v2.24 "Simrah": Code, Image and Video, and every Simrah tool (3D Lab, Build Lab, Brain training, Translate,
  // Identify, News, Law, Desk, Health Desk, Chef, Reset & Rise) in one place.
  const studioTab = studioOn() ? { id: "studio", href: "/simrah", also: SIMRAH_ALSO, label: "Simrah", ic: "sparkle", tone: "studio" } : null;
  void home; void studyTab; void growTab; void studioTab; void pro;
  // v2.36 a short, clear bar. Chat first: Chat · Docs · Apps · Me. Classic app: Home · Chat · Apps · Docs · Me.
  // Everything else (courses, Deen, Studio, Medical Desk, Law…) is one tap away in Apps, with search and pins.
  const chatOn = on("chat"), chatFirst = chatOn && uiPref() === "chat";
  const chatTab = chatOn ? { id: "chat", href: chatFirst ? "/" : "/chat", also: ["/chat"], exact: chatFirst, label: "Chat", ic: "chat", raised: !chatFirst } : null;
  const docsTab = on("docs") ? { id: "docs", href: "/docs", label: "Docs", ic: "scan" } : null;
  // v2.45.1 the first tab follows the person: students get their Library (courses, review, practice), working
  // professionals get Grow (promotion exams, certifications, Law, Medical Desk…); everyone else keeps Home.
  const lt = learnerType();
  const libraryTab = { id: "library", href: "/library", also: ["/pack", "/topic", "/catalogue", "/exam-kit", "/notes", "/new", "/review", "/mistakes", "/record", "/find-courses", "/school"], label: "Library", ic: "library" }; // v2.47 no flashcard badge
  const growHome = { id: "home", href: "/home", also: ["/study", "/grow", "/pro", "/promotion", "/career", "/law", "/health", "/cv", "/toolkit", "/cgpa", "/jobs", "/ai-proof", "/ai-skills", "/certs", "/goal", "/brief", "/skill-hub", "/future", "/growth"], label: "Home", ic: "home" };
  // v2.50 students (secondary school, university, college) now have Grow where the Library was; the Library is in Apps and on their Grow home.
  const student = ["secondary", "university", "tertiary"].includes(lt);
  // v2.53 everyone has Home in the bar, and it is a different home for each kind of person.
  const first = growHome;
  const appsTab = { id: "apps", href: "/apps", also: ["/simrah", "/studio", "/deen", "/chef", "/translate", "/recall"].concat(!pro ? ["/library", "/school", "/record", "/health", "/law", "/find-courses", "/catalogue", "/exam-kit", "/notes", "/pack", "/topic", "/new", "/review", "/mistakes"] : []), label: "Apps", ic: "apps" };
  // v2.89 My Deen (with its Library and Academy) is a featured gold button in the middle of the bar for Muslims.
  if (chatFirst) return [first, chatTab, deenTab || faithTab, docsTab, appsTab, me].filter(Boolean);
  return [first, chatTab, deenTab || faithTab, appsTab, docsTab, me].filter(Boolean);
}

/** v2.24 the Simrah place shows when any of its tools is on. */
/** v2.36 "chat" or "app": how this person chose to use Simrah (Business and Research default to their workspace). */
export const uiPref = () => { const u = state.user?.id || "guest"; try { const v = localStorage.getItem(`simrah.ui.${u}`); if (v) return v; } catch { /* private */ } return "chat"; }; // v2.46 chat first for everyone, in every environment
export const studioOn = () => ["coding", "images", "threeDLab", "career", "games", "translate", "identify", "news", "law", "helpers", "knowMe", "healthDesk", "recall"].some(on);
const SIMRAH_ALSO = ["/studio", "/code-studio", "/image-studio", "/3d-lab", "/growth", "/games", "/translate", "/identify", "/library/news", "/law", "/helpers", "/know-me", "/history", "/health", "/chef", "/new-life", "/recall", "/gizmo", "/docs"];

/**
 * v2.22 the bar a Business or Research user sees outside their own workspace (in My Deen, Studio or another feature
 * an administrator allowed): the way home first, then Deen and Studio when allowed, All features, and Profile.
 */
function awayBar(env) {
  const homeItem = env === "business" ? { id: "envhome", href: "/business", label: "Business", ic: "briefcase" } : { id: "envhome", href: "/research", label: "Research", ic: "home" };
  return [
    homeItem,
    on("chat") && appAllowed("chat") ? { id: "chat", href: "/chat", label: "Chat", ic: "chat", raised: true } : null, // v2.36
    on("myFaith") && appAllowed("faith") && seesChristian(state.user?.profile) ? { id: "faith", href: "/faith", label: "Faith", ic: "cross", tone: "gold" } : null,
    appAllowed("deen") && seesIslamic(state.user?.profile) ? { id: "deen", href: "/deen", label: "Deen", ic: "crescent", tone: "gold" } : null,
    appAllowed("studio") ? { id: "studio", href: "/simrah", also: SIMRAH_ALSO, label: "Simrah", ic: "sparkle" } : null,
    { id: "apps", label: "Apps", ic: "apps", action: openFeatureHub },
    { id: "me", href: env === "business" ? "/business/profile" : "/me", label: "Profile", ic: "user" },
  ].filter(Boolean).slice(0, 6);
}

/** v1.34 modules an administrator built (Administration â†’ Modules) for this tray. */
export const MODULE_TONES = { teal: ["#0b7a5a", "#22b07d"], blue: ["#1f6fb2", "#38a3d1"], violet: ["#6a4fc4", "#9b7bf0"], gold: ["#b7791f", "#e0b44c"], rose: ["#b4466b", "#e07a9a"], slate: ["#334155", "#64748b"] };
function builtModules(place) {
  return (state.config?.modules || []).filter((m) => m.place === place).map((m) => ({ id: `mod-${m.slug}`, href: `/m/${m.slug}`, label: m.name, sub: m.draft ? `Draft · ${m.blurb || "only administrators see it"}` : m.blurb, ic: m.icon, colors: MODULE_TONES[m.tone] || MODULE_TONES.teal }));
}

// v1.29 each place in a tray has its own colours (start and end of its icon's gradient).
const TONES = {
  library: ["#1f6fb2", "#38a3d1"], reads: ["#11685c", "#52b99b"], school: ["#0b7a5a", "#22b07d"], mastery: ["#6a4fc4", "#9b7bf0"], records: ["#475569", "#7c8aa0"], solve: ["#c2410c", "#f59e0b"], focus: ["#0f766e", "#7c5cff"],
  encyclopedia: ["#2563eb", "#7c3aed"], news: ["#b4235a", "#f9735b"], unifind: ["#0e7490", "#38bdf8"], identify: ["#087f8c", "#3fc6ad"], translate: ["#2563eb", "#06b6d4"],
  games: ["#7e22ce", "#ec4899"], chef: ["#c2410c", "#fb923c"], newlife: ["#0f766e", "#65a30d"], buildlab: ["#6d28d9", "#0ea5e9"], lab3d: ["#4f46e5", "#06b6d4"], health: ["#be123c", "#f43f5e"],
  career: ["#7c5cff", "#0b9bb3"], promotion: ["#6b1b3d", "#b4466b"], desk: ["#0b2a45", "#1d6b5c"], timetable: ["#0b7f8a", "#3cc0b8"],
  circles: ["#d9480f", "#f08c3a"], record: ["#475569", "#7c8aa0"], "me-item": ["#334155", "#64748b"], admin: ["#111827", "#4b5563"],
  dev: ["#1e293b", "#0b9bb3"], default: ["#0b7a5a", "#1f6fb2"],
  studio: ["#6d28d9", "#ec4899"], apps: ["#0b2a45", "#c9a227"], deen: ["#0b6b4f", "#c9a227"], faith: ["#4a2c7a", "#c9a227"], research: ["#0b2a45", "#1f6fb2"], projects: ["#1f6fb2", "#38a3d1"], discover: ["#0e7490", "#38bdf8"], lab: ["#6a4fc4", "#9b7bf0"],
};

// Which place a screen belongs to (route tab ids), when its address doesn't say.
const OWNER = { studio: "studio", games: "studio", chef: "studio", newlife: "studio", identify: "studio", translate: "studio", organization: "home", services: "services", home: "home", library: "study", reads: "study", encyclopedia: "study", school: "study", records: "study", lab3d: "studio", health: "studio", review: "study", progress: "study", islamic: "deen", deen: "deen", solve: "solve", career: "grow", buildlab: "studio", news: "studio", law: "studio", helpers: "studio", me: "me", admin: "grow" };
const under = (path, href) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));
function ownerOf(tab, list) {
  const path = location.pathname;
  // v2.24 the most specific address wins (/library/news belongs to Simrah, not to the Study tray's /library).
  const score = (x) => Math.max(x.href && (x.exact ? path === x.href : under(path, x.href)) ? x.href.length : -1, ...(x.also || []).map((y) => (under(path, y) ? y.length : -1)));
  let best = null, len = -1;
  for (const p of list) {
    const s = Math.max(score(p), ...(p.group || []).map(score));
    if (s > len) { best = p.id; len = s; }
  }
  if (best && len >= 0) return best;
  const o = OWNER[tab] || tab;
  if (list.some((p) => p.id === o)) return o;
  if (o === "me") return list.find((p) => p.id === "home")?.id;
  return list.find((p) => p.id === "study")?.id || null;
}

let openTray = null; // closes whichever tray is open

export function dock(activeTab) {
  const list = places();
  const current = ownerOf(activeTab, list);
  const scrim = h("div", { class: "dock-scrim", "aria-hidden": "true" });
  const tray = h("div", { class: "dock-tray", id: "dock-tray", role: "menu", hidden: true });
  const bar = h("nav", { class: "dock", "aria-label": "Main" });
  const root = h("div", { class: "dock-root" }, scrim, tray, bar);
  let openId = null;
  const buttons = new Map();

  const close = ({ focus = false } = {}) => {
    if (!openId) return;
    const was = buttons.get(openId);
    openId = null;
    root.classList.remove("open", "swiping");
    tray.style.removeProperty("--pr-swipe");
    document.documentElement.classList.remove("dock-open");
    for (const b of buttons.values()) if (b.tagName === "BUTTON") b.setAttribute("aria-expanded", "false");
    setTimeout(() => { if (!openId) tray.hidden = true; }, 220);
    document.removeEventListener("keydown", onKey);
    if (focus) was?.focus();
  };
  const onKey = (e) => {
    if (e.key === "Escape") return close({ focus: true });
    const items = [...tray.querySelectorAll(".dock-item")];
    // v3.16.1 focus stays inside the More sheet while it is open (Tab/Shift+Tab cycle through trigger and destinations).
    if (e.key === "Tab") {
      const ring = [buttons.get(openId), ...items].filter(Boolean);
      if (!ring.length) return;
      const at = ring.indexOf(document.activeElement);
      e.preventDefault();
      ring[(at < 0 ? 0 : at + (e.shiftKey ? -1 : 1) + ring.length) % ring.length].focus();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const i = items.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1;
    items[(i + step + items.length) % items.length].focus();
  };
  const open = (p) => {
    if (openId === p.id) return close({ focus: true });
    openTray?.();
    openId = p.id;
    tray.setAttribute("aria-label", p.label);
    // v1.29 a fresher tray: a grab handle and a heading, the first place as a wide card, then tiles that each carry
    // their own colour, with an arrow and a mark on the place you are in now.
    tray.replaceChildren(
      h("span", { class: "dock-tray-handle", "aria-hidden": "true" }),
      h("div", { class: "dock-tray-head" }, h("b", { class: "dock-tray-title" }, p.label), h("small", null, `${p.group.length} places`)),
      h("div", { class: "dock-grid" }, p.group.map((x, i) => {
        const here = !!x.href && ((x.exact ? location.pathname === x.href : under(location.pathname, x.href)) || x.also?.some((y) => under(location.pathname, y)));
        const [t1, t2] = TONES[x.id] || x.colors || TONES.default;
        return h(x.action ? "button" : "a", {
          class: "dock-item" + (x.tone ? ` tone-${x.tone}` : "") + (i === 0 ? " lead" : "") + (here ? " here" : ""), ...(x.action ? { type: "button" } : { href: x.href, "data-link": "" }), role: "menuitem", "aria-current": here ? "page" : null, style: { "--i": i, "--t1": t1, "--t2": t2 },
          onclick: () => { close(); x.action?.(); },
        }, h("span", { class: "dock-item-ico" }, icon(x.ic), x.badge ? h("b", { class: "badge-dot" }, x.badge > 99 ? "99+" : x.badge) : null),
        h("span", { class: "dock-item-text" }, h("b", null, x.label), x.sub ? h("small", null, x.sub) : null),
        h("span", { class: "dock-item-go", "aria-hidden": "true" }, here ? h("i", { class: "dock-here" }, "Here") : icon("next")));
      })));
    tray.hidden = false;
    for (const [id, b] of buttons) if (b.tagName === "BUTTON") b.setAttribute("aria-expanded", String(id === p.id));
    document.documentElement.classList.add("dock-open");
    growFrom(tray); // v2.99 the tray rises out of the place that was tapped
    requestAnimationFrame(() => { root.classList.add("open"); tray.querySelector(".dock-item")?.focus({ preventScroll: true }); });
    document.addEventListener("keydown", onKey);
  };
  openTray = () => close();
  scrim.addEventListener("click", () => close());
  // v3.16.1 swipe down on the More sheet to dismiss (supplementary: scrim, Escape, arrow keys and Tab still work).
  let swipeY = null, swipeTop = 0;
  tray.addEventListener("pointerdown", (e) => { if (!openId || e.pointerType === "mouse" || tray.scrollTop > 0) return; swipeY = e.clientY; swipeTop = tray.scrollTop; root.classList.add("swiping"); });
  tray.addEventListener("pointermove", (e) => { if (!openId || swipeY == null || swipeTop > 0) return; const dy = e.clientY - swipeY; if (dy > 0) tray.style.setProperty("--pr-swipe", `${Math.min(140, dy)}px`); }, { passive: true });
  tray.addEventListener("pointerup", (e) => { if (swipeY == null) { root.classList.remove("swiping"); return; } const dy = e.clientY - swipeY, dismiss = swipeTop <= 0 && tray.scrollTop <= 0 && dy > 64; swipeY = null; root.classList.remove("swiping"); tray.style.removeProperty("--pr-swipe"); if (dismiss) close({ focus: true }); });
  tray.addEventListener("pointercancel", () => { swipeY = null; root.classList.remove("swiping"); tray.style.removeProperty("--pr-swipe"); });

  for (const p of list) {
    const inner = [h("span", { class: "dock-ico" }, icon(p.ic), p.badge ? h("b", { class: "badge-dot" }, p.badge > 99 ? "99+" : p.badge) : null),
      h("span", { class: "dock-label" }, p.label, p.group ? h("i", { class: "dock-caret", "aria-hidden": "true" }) : null)];
    const cls = `dock-btn d-${p.id}` + (p.id === current ? " active" : "") + (p.raised ? " raised" : "") + (p.featured ? " featured" : "") + (p.tone ? ` tone-${p.tone}` : "");
    const el = p.group
      ? h("button", { class: cls, type: "button", "aria-haspopup": "menu", "aria-expanded": "false", "aria-controls": "dock-tray", onclick: () => open(p) }, ...inner)
      : p.action ? h("button", { class: cls, type: "button", "aria-haspopup": "dialog", onclick: () => { close(); p.action(); } }, ...inner)
      : h("a", { class: cls, href: p.href, "data-link": "", "aria-current": p.id === current ? "page" : null, onclick: () => close() }, ...inner);
    buttons.set(p.id, el);
    bar.append(el);
  }
  return root;
}

/**
 * v2.21 the computer's side bar, built from the same places as the phone dock, so both show one structure:
 * Home, then each tray as a titled group (Study, Grow), My Deen, Administration, and Profile at the foot.
 * Before, the side bar listed every tab and sorted a few with CSS `order`, so most places landed above Dashboard.
 */
export function sideNav(activeTab, { brandEl = null, footer = null } = {}) {
  const list = places();
  // v3.16 Projects workspace in the desktop sidebar; mobile reaches it from Chat and project sheets.
  if (state.config?.features?.projects !== false && state.user && !list.some((p) => p.id === "projects")) {
    const i = list.findIndex((p) => p.id === "chat");
    list.splice(i >= 0 ? i + 1 : 0, 0, { id: "projects", href: "/projects", also: ["/projects"], label: "Projects", sub: "Persistent chats, shared Library and tasks", ic: "folder" });
  }
  const path = location.pathname;
  const owner = ownerOf(activeTab, list);
  const isHere = (x) => (x.exact ? path === x.href : under(path, x.href)) || x.also?.some((y) => under(path, y)) || x.id === activeTab;
  // Only one item is marked: the most specific match on the address, else the route's own tab.
  const flat = list.flatMap((p) => (p.group ? p.group : [p]));
  const byPath = flat.filter((x) => x.href && ((x.exact ? path === x.href : under(path, x.href)) || x.also?.some((y) => under(path, y))))
    .sort((a, b) => b.href.length - a.href.length)[0];
  const activeId = byPath?.id || flat.find((x) => x.id === activeTab)?.id || (owner && !list.find((p) => p.id === owner)?.group ? owner : null);
  const item = (x) => {
    const here = x.id === activeId;
    const [t1, t2] = TONES[x.id] || x.colors || TONES.default;
    if (x.action) return h("button", { type: "button", class: `sn-item t-${x.id}${x.tone ? ` tone-${x.tone}` : ""}`, title: x.sub || x.label, "data-tip": x.label, style: { "--t1": t1, "--t2": t2 }, onclick: x.action },
      h("span", { class: "icon sn-ico" }, icon(x.ic)), h("span", { class: "tab-label" }, x.label));
    return h("a", { class: `sn-item t-${x.id}${here ? " active" : ""}${x.tone ? ` tone-${x.tone}` : ""}`, href: x.href, "data-link": "", "aria-current": here ? "page" : null, title: x.sub || x.label, "data-tip": x.label, style: { "--t1": t1, "--t2": t2 } },
      h("span", { class: "icon sn-ico" }, icon(x.ic), x.badge ? h("b", { class: "badge-dot" }, x.badge > 99 ? "99+" : x.badge) : null),
      h("span", { class: "tab-label" }, x.label));
  };
  const groups = [], manage = [];
  const me = list.find((p) => p.id === "me");
  for (const p of list) {
    if (p.id === "me") continue;
    if (!p.group) { groups.push(item(p)); continue; }
    const admin = p.group.filter((x) => x.id === "admin" || x.id === "dev");
    const rest = p.group.filter((x) => x.id !== "admin" && x.id !== "dev");
    const open = (() => { try { return localStorage.getItem(`sn-${p.id}`) !== "0"; } catch { return true; } })() || rest.some((x) => x.id === activeId);
    const sec = h("details", { class: "sn-group", open },
      h("summary", { class: "sn-head" }, h("span", null, p.label), h("i", { class: "sn-caret", "aria-hidden": "true" })),
      h("div", { class: "sn-list" }, rest.map(item)));
    sec.addEventListener("toggle", () => { try { localStorage.setItem(`sn-${p.id}`, sec.open ? "1" : "0"); } catch { /* fine */ } });
    groups.push(sec);
    manage.push(...admin);
  }
  if (manage.length) groups.push(h("div", { class: "sn-group sn-admin" }, h("div", { class: "sn-head static" }, h("span", null, "Manage")), h("div", { class: "sn-list" }, manage.map(item))));
  // v3.6 a search row (Ctrl K), what was used lately, and a button that folds the menu to its icons (Ctrl B; searchPop.js)
  const folded = document.documentElement.classList.contains("side-folded"), key = /mac|iphone|ipad/i.test(navigator.platform || "") ? "⌘ K" : "Ctrl K";
  const find = state.user ? h("button", { type: "button", class: "sn-find", title: `Search (${key})`, "aria-haspopup": "dialog", onclick: (e) => { const b = e.currentTarget; import("./searchPop.js").then((m) => m.openSearch(b, { middle: true })); } }, icon("search"), h("span", { class: "tab-label" }, "Search"), h("kbd", null, key)) : null;
  const fold = h("button", { type: "button", class: "sn-fold", "aria-label": folded ? "Open the menu (Ctrl B)" : "Fold the menu (Ctrl B)", title: folded ? "Open the menu (Ctrl B)" : "Fold the menu (Ctrl B)", "aria-expanded": String(!folded), onclick: () => import("./searchPop.js").then((m) => m.foldSide()) }, icon("layout"));
  const late = h("div", { class: "sn-late" }), uid = state.user?.id; if (uid && innerWidth >= 900) import("./views/apps.js").then((A) => { let ids = []; try { ids = JSON.parse(localStorage.getItem(`simrah.apps.recent.${uid}`)) || []; } catch { /* nothing kept */ } if (!ids.length || !late.isConnected) return; const by = new Map(A.visibleApps().flatMap(([, , items]) => items).map((x) => [x[0], x])), there = new Set(flat.map((x) => x.href)); const L = ids.map((id) => by.get(id)).filter((x) => x && !there.has(x[4])).slice(0, 5); if (L.length) late.replaceChildren(h("div", { class: "sn-head static" }, h("span", null, "Used lately")), h("div", { class: "sn-list" }, L.map(([id, label, sub, ic, href, , tone]) => h("a", { class: `sn-item sn-small${path === href ? " active" : ""}`, href, "data-link": "", title: sub || label, "data-tip": label, style: { "--t1": tone || "var(--primary)", "--t2": tone || "var(--primary)" }, onclick: () => A.noteAppUse(id) }, h("span", { class: "icon sn-ico" }, icon(ic)), h("span", { class: "tab-label" }, label))))); }).catch(() => {});
  return h("nav", { class: "tabbar nav side-v3", "aria-label": "Main" },
    h("div", { class: "sn-top" }, brandEl, fold), find,
    h("div", { class: "sn-scroll" }, groups, late),
    h("div", { class: "sn-foot" }, me ? item(me) : null, footer));
}

/** Closes an open tray (for example when the page changes). */
export const closeDock = () => openTray?.();
