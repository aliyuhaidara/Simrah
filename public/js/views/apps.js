// v2.45 Tools (was Apps): only standalone apps; sub-features live inside their app, settings live in Profile.
// v2.36 Apps: every Simrah tool in one tidy launcher (replacing the crowded Study, Grow, Simrah and Deen menus).
// Search, your pinned and recent apps, then clear categories. Learning tools appear for students only; Business and
// Research users see what their administrator allowed. Long-press (or the pin button) to pin an app.
import { go, state, learnerType, isSecondary } from "../main.js";
import { h, icon, toast } from "../ui.js";
import { envOf } from "../simrahFeatures.js";
import { APP_PARTS } from "../appSwitches.js";
import { appAllowed } from "../featureHub.js";
import { seesChristian, seesIslamic } from "../profileRules.js";
import { superAdmin } from "../navroles.js";

const on = (k) => superAdmin() || state.config?.features?.[k] !== false;
const student = () => ["secondary", "university", "tertiary", "both"].includes(learnerType());
/** [id, label, what it does, icon, path, flag, tone, only] — only: "student" | "business" | "research" | "admin" */
const CATALOG = [
  ["Chat, people & money", "Ask Simrah, talk to people, send and pay", [
    ["chat", "Simrah AI Chat", "Ask anything; Simrah opens the tools for you", "chat", "/chat", "chat", "#0b6e99"],
    ["gist", "Simchat", "Message, call and share with people on Simrah", "chat", "/messages", "gist", "#0e9f8e"],
    ["wallet", "Simrah Wallet", "Top up, pay bills and send money", "wallet", "/wallet", "wallet", "#b8860b"],
  ]],
  // v2.51.2 the player and the reader get their own section at the top (they were easy to miss under Your studies)
  ["Watch, listen & open", "Videos, music, free TV, radio and any document", [
    ["player", "Simrah Player", "Your videos, music and pictures", "play", "/player", "player", "#0b6e99"],
    ["livetv", "Live TV", "Free news, documentaries, kids and more", "tv", "/player?tab=tv", "liveTv", "#b91c1c"],
    ["hausatv", "Hausa & Arewa TV", "Arewa24, Saira Movies, Algaita TV", "film", "/player?tab=tv&shelf=hausa", "hausaTv", "#15803d"],
    ["sports", "Live sports", "Free sports channels and every league", "trophy", "/player?tab=sports", "liveSports", "#0f766e"],
    ["radio", "Radio", "Free stations, Nigeria first", "radio", "/player?tab=radio", "radio", "#7c3aed"],
    ["reader", "Open a document", "PDF, Word, Excel, PowerPoint, text", "file", "/open", "reader", "#1d4ed8"],
  ]],
  ["Everyday", "Translate, identify and the news", [
    ["translate", "Translate", "Type, speak or snap, 25 languages", "globe", "/translate", "translate", "#2563eb"],
    ["identify", "Identify", "Plants, insects, animals from a photo", "camera", "/identify", "identify", "#087f8c"],
    ["news", "Simrah News", "Nigeria and world headlines", "news", "/library/news", "news", "#b4235a"],
  ]],
  ["Documents", "Scan, sign, edit and convert", [
    ["docs", "Simrah Docs", "Scanner, PDF tools, sign, convert", "scan", "/docs", "docs", "#0891b2"],
    ["write", "Writer", "Word documents and letters", "paper", "/docs/write", "docWriter", "#2563eb"],
    ["sheet", "Sheets", "Spreadsheets and budgets", "calc", "/docs/sheet", "docSheets", "#16a34a"],
    ["slides", "Slides", "Presentations, 30 designs", "layers", "/docs/slides", "docSlides", "#ea580c"],
    ["pdf", "PDF reader", "Read, edit text, sign, watermark", "file", "/docs/pdf", "docPdf", "#dc2626"],
    ["image", "Image tools", "Compress, passport photo, crop", "image", "/docs/image", "docImage", "#7c3aed"],
    ["cv", "CV Studio", "CVs, cover letters, interviews", "file", "/cv", "cvStudio", "#0f4c5c"],
  ]],
  // v3.0 the applications by Haidar IT Solutions
  ["Analysis & audit", "By Haidar IT Solutions. They work with no internet", [
    ["insight", "Insight Studio", "Charts, forecasts, dashboards and reports from your data", "chart", "/insight", "insight", "#0b5d7a"],
    ["audit", "Audit House", "Audits, books, reconciliation and tax", "clipboard", "/audit", "audit", "#0b4a6f"],
  ]],
  ["Your studies", "Courses, exams and practice", [
    ["library", "Library", "Your courses, review, mistakes and new study packs", "library", "/library", "library", "#1f6fb2", "student"],
    ["notes", "Notes", "Your study notes", "paper", "/notes", "notes", "#0891b2", "student"],
    ["examkit", "Exam kit", "Past questions and exam practice", "target", "/exam-kit", "examKit", "#be123c", "student"],
    ["ijmb", "IJMB", "IJMB subjects and papers", "school", "/ijmb", "ijmb", "#7c3aed", "student"],
    ["mark", "Mark my work", "Get your answers marked", "check", "/mark", "marking", "#15803d", "student"],
    ["calculator", "Calculator", "Scientific calculator", "calc", "/calculator", "calculator", "#475569"],
    ["school", "School hub", "WAEC, NECO, JAMB by subject", "school", "/school", "school", "#7c3aed", "secondary"],
    ["unifind", "Find my courses", "Your department's courses", "search", "/find-courses", "uniCourses", "#0e7490", "uni"],
    ["solve", "Quick Solve", "Snap a question, get the working", "scan", "/solve", "quickSolve", "#be123c", "student"],
    ["gizmo", "Simrah Gizmo", "Flashcards, quizzes, live games", "bolt", "/recall", "recall", "#7c3aed"],
    ["records", "Study records", "Timetable, progress and saved questions", "paper", "/record", "records", "#334155", "student"],
    ["cgpa", "CGPA calculator", "Work out and plan your grade", "calc", "/cgpa", "cgpa", "#0f766e", "student"],
    ["certs", "Certificates", "Your certificates and achievements", "trophy", "/certs", "certsPage", "#b45309", "student"],
    ["focus", "Focus", "Study timer and a calmer reset", "target", "/focus", "focus", "#0b7a5a", "student"],
    ["reads", "Simrah Reads", "Books to read and save offline", "book", "/library/books", "reads", "#9a3412"],
    ["encyclopedia", "Encyclopedia", "Reliable reference articles", "encyclopedia", "/library/encyclopedia", "encyclopedia", "#1f4e79"],
    ["path", "Career tools", "Jobs, toolkit, CGPA and AI skills", "compass", "/toolkit", "career", "#6d28d9", "student"],
    ["skillhub", "Skill Hub", "Free courses to learn any skill", "bolt", "/skill-hub", "skillHub", "#c2410c"],
  ]],
  ["Create", "Pictures, video and code", [
    ["imagestudio", "Image Studio", "Generate or edit pictures with AI", "wand", "/image-studio", "images", "#6d28d9"],
    ["video", "Video Studio", "Short AI videos", "video", "/studio/video", "videoStudio", "#be123c"],
    ["code", "Coding Studio", "Web code with live preview", "code", "/code-studio", "coding", "#1e3a8a"],
    ["lab3d", "3D Lab", "3D models and labelled scenes", "cube", "/3d-lab", "threeDLab", "#4f46e5"],
    ["buildlab", "Build Lab", "Grow skills by building things", "wand", "/growth", "buildLab", "#6d28d9"],
    ["games", "Games", "Brain training and live games with friends", "puzzle", "/games", "games", "#7e22ce"],
  ]],
  ["Study & work kit", "No AI needed; most of it works with no internet", [
    ["classes", "Class Count", "How many classes you can still miss", "check", "/classes", "classCount", "#1d5f8a", "student"],
    ["logbook", "Logbook", "SIWES, NYSC, teaching practice, work diary", "book", "/logbook", "logbook", "#6b3f1d"],
    ["recorder", "Recorder", "Record a lecture or meeting, mark what matters", "mic", "/recorder", "recorder", "#a61e4d"],
    ["fieldwork", "Fieldwork", "Questionnaires with Chapter Four tables", "clipboard", "/fieldwork", "fieldwork", "#4b3a8f"],
    ["payslip", "Payslip Check", "Is your tax and pension right?", "coins", "/payslip", "payslip", "#0f6b5c"],
  ]],
  ["Safety & money", "Protection, agreements and saving together", [
    ["safe", "Simrah Safe", "Journeys that check on you, SOS", "shield", "/safe", "safe", "#b3261e"],
    ["scam", "Scam Shield", "Check a message before you act", "eye", "/scam", "scamShield", "#7a4b00"],
    ["handshake", "Handshake", "Agreements signed by two phones", "sign", "/handshake", "handshake", "#1f3a5f"],
    ["ajo", "Ajo", "Savings circles with fair turns", "group", "/ajo", "ajo", "#166534"],
    ["power", "Power Planner", "Inverter, battery and solar sizes", "bolt", "/power", "powerPlan", "#9a4a00"],
  ]],
  ["Help for life", "Health, law, money and home", [
    ["health", "Medical Desk", "Symptoms, medicines, lab results", "heart", "/health", "healthDesk", "#be123c"],
    ["law", "Simrah Law", "Your rights and legal letters", "scale", "/law", "law", "#0b2a45"],
    ["desk", "Simrah Desk", "Letters, applications, planners", "sparkle", "/helpers", "helpers", "#c9a227"],
    ["chef", "Chef Simrah", "Recipes, pantry cooking and meal plans", "flame", "/chef", "chef", "#c2410c"],
    ["pro", "Professional Center", "Certifications, licences and career skills", "award", "/pro", "proCentre", "#12343b", "adult"],
    ["promotion", "Promotion exams", "Civil service and job tests", "trend", "/promotion", "promotion", "#0e7490"],
    ["newlife", "Reset & Rise", "Private recovery support", "heart", "/new-life", "recovery", "#0f766e"],
  ]],
  ["Faith", "Scripture, prayer and learning", [
    ["faith", "My Faith", "Bible, devotions, prayer, plans and fellowship", "cross", "/faith", "myFaith", "#4a2c7a", "christian"],
    ["bible", "Bible", "Read, listen, highlight and search", "book", "/faith/bible", "bible", "#7a2f4a", "christian"],
    ["deen", "My Deen", "Prayer times, qibla, duas, hadith, zakat, Deen School", "crescent", "/deen", "myDeen", "#0b6b4f", "muslim"],
    ["quran", "Qur'an", "Read and listen", "quran", "/deen/quran", "quran", "#0b6b4f", "muslim"],
  ]],
  ["Workspaces", "Business and research", [
    ["business", "Business", "Sales, stock, money and brand", "briefcase", "/business", "businessApp", "#b45309", "business"],
    ["research", "Research", "Projects, papers, writing", "book", "/research", "research", "#1e3a8a", "research"],
    ["circles", "Study Circles", "Learn with others", "group", "/circles", "circles", "#0e7490", "student"],
  ]],
  ["Administration", "Run the app", [
    ["admin", "Administration", "Users, settings, the AI and developer tools", "shield", "/admin", null, "#7f1d1d", "admin"],
  ]],
];
/** Extra words an app is found by in the search box. */
export const FIND_BY = {
  insight: "data analysis analyse excel csv spreadsheet chart graph dashboard statistics regression forecast anova correlation kobo kobotoolbox dhis2 google sheets report powerpoint presentation power bi tableau spss",
  audit: "auditor auditing accounting accountant bookkeeping ledger trial balance reconciliation bank statement cash flow tax firs vat engagement working papers evidence benford sampling fraud financial statements oversight",
  classes: "attendance 75 percent lecture lectures present absent missed exam eligible",
  logbook: "siwes it industrial training nysc teaching practice housemanship internship diary supervisor daily record work appraisal cpd",
  recorder: "record audio voice lecture class meeting sound tape note",
  fieldwork: "questionnaire survey data collection chapter four 4 spss analysis chi square cronbach mean frequency project research form",
  payslip: "salary tax paye pension nhf take home pay net gross wage",
  safe: "safety emergency sos help danger police 112 siren journey trip travel kidnap location share tracker card blood genotype fake call",
  scam: "fraud scam 419 yahoo fake phishing link otp bvn job offer loan app investment ponzi alert check message suspicious",
  handshake: "agreement contract sign signature loan iou debt lend borrow owe sale rent tenancy receipt",
  ajo: "esusu adashe adashi savings contribution thrift cooperative circle group money rotating",
  power: "solar inverter battery batteries panel panels generator nepa light electricity fuel petrol appliance load",
  faith: "christian christianity church jesus christ pray prayer devotion devotional sermon gospel hymn hymns fellowship",
  bible: "scripture verse verses psalm psalms gospel kjv testament",
  player: "media video videos music audio song songs mp4 mp3 pictures photos gallery movie movies watch listen media player",
  livetv: "tv television channels channel news documentary documentaries live stream free to air",
  hausatv: "arewa arewa24 saira sairamovies algaita hausa kannywood northern nigeria tv movies film bbc hausa voa hausa",
  sports: "sport sports football soccer match live score scores league premier league la liga serie a bundesliga ligue champions league caf afcon npfl nba nfl cricket ipl rugby f1 formula tennis boxing ufc golf olympics fixtures results",
  radio: "fm am stations station music talk live",
  gist: "messages message messaging chat dm inbox text talk call calls voice video call friends people team support gist",
  wallet: "money pay payment bills airtime data electricity top up topup transfer send money naira balance utilities",
  chat: "ask simrah ai assistant assistant question questions chatbot",
  reader: "pdf word excel powerpoint doc docx xls xlsx ppt pptx txt csv rtf odt reader viewer open file files document documents",
};
const APP_FOR_ENV = { gist: "gist", wallet: "wallet", chat: "chat", docs: "docs", write: "docs", sheet: "docs", slides: "docs", pdf: "docs", image: "docs", cv: "cv", gizmo: "recall", deen: "deen", quran: "quran", faith: "faith", bible: "faith", imagestudio: "studio", video: "studio", code: "studio", insight: "insight", audit: "audit", health: "health", law: "studio", chef: "studio", translate: "studio", identify: "studio", news: "studio", reads: "library", encyclopedia: "library" };
const key = (k) => `simrah.apps.${k}.${state.user?.id || "guest"}`;
const read = (k) => { try { return JSON.parse(localStorage.getItem(key(k))) || []; } catch { return []; } };
const write = (k, v) => { try { localStorage.setItem(key(k), JSON.stringify(v.slice(0, 12))); } catch { /* private */ } };
export const noteAppUse = (id) => write("recent", [id, ...read("recent").filter((x) => x !== id)]);

/** The name of the app behind a switch. */
export const appLabelFor = (key) => APP_PARTS[key]?.label || CATALOG.flatMap(([, , items]) => items).find((a) => a[5] === key)?.[1] || "This app";
/** Every app in the launcher (for Administration → Features → Apps screen). */
export const appCatalogue = () => CATALOG.flatMap(([section, sectionSub, items]) => items.map((a) => ({ sectionSub, id: a[0], label: a[1], sub: a[2], icon: a[3], href: a[4], flag: a[5], tone: a[6], section, only: a[7] || "" })));

export function visibleApps() {
  const env = envOf(state.user?.profile), admin = superAdmin(), lt = learnerType();
  const ok = (a) => {
    const [, , , , , flag, , only] = a;
    if (a[0] === "gist" && state.config?.services?.messages === false) return false; // v2.88 switched off in Administration
    if (a[0] === "wallet" && state.config?.services?.wallet === false) return false;
    if (flag && !on(flag)) return false;
    if (flag && (state.config?.given || []).includes(flag)) return true; // given on their own page, whatever kind of user they are
    if (only === "admin") return state.user?.role === "admin";
    if (only === "student") return admin || student();
    if (only === "secondary") return admin || isSecondary();
    if (only === "adult") return admin || !isSecondary(); // v2.93
    if (only === "uni") return admin || ["university", "tertiary", "both"].includes(lt);
    if (only === "business") return admin || env === "business";
    if (only === "research") return admin || env === "research";
    if (only === "christian" && !seesChristian(state.user?.profile, admin ? "admin" : "")) return false; // v2.92
    if (only === "muslim" && !admin && !seesIslamic(state.user?.profile) && !(state.config?.given || []).includes("myDeen")) return false;
    if (env && !admin) { const id = APP_FOR_ENV[a[0]]; return !id || appAllowed(id); }
    if (a[0] === "newlife") return state.config?.features?.recovery === true || (state.config?.given || []).includes("recovery");
    return true;
  };
  // v2.88 the administrator's layout: hidden apps leave the screen (administrators still see everything), featured ones lead
  const screen = state.config?.appsScreen || {}, hidden = new Set(admin ? [] : screen.hidden || []);
  const groups = CATALOG.map(([t, s, items]) => [t, s, items.filter((a) => ok(a) && !hidden.has(a[0]))]).filter(([, , items]) => items.length);
  const feat = (screen.featured || []).map((id) => groups.flatMap(([, , items]) => items).find((a) => a[0] === id)).filter(Boolean);
  return feat.length ? [["Featured", "Picked for you by Simrah", feat], ...groups] : groups;
}

export async function apps({ main, setTitle }) {
  setTitle("Apps");
  if (!document.getElementById("apps-style")) document.head.append(h("link", { id: "apps-style", rel: "stylesheet", href: "/css/apps.css?v=2.95.0" }));
  main.className = "main ap-main";
  const groups = visibleApps(), all = groups.flatMap(([, , items]) => items), byId = new Map(all.map((a) => [a[0], a]));
  const q = h("input", { class: "input ap-search", type: "search", placeholder: "Search apps", "aria-label": "Search apps", autocomplete: "off" });
  const body = h("div", { class: "ap-body" });
  const tile = (a, { pinned = false } = {}) => {
    const [id, label, sub, ic, path, , tone] = a;
    const pin = h("button", { class: "ap-pin" + (pinned ? " on" : ""), type: "button", "aria-label": pinned ? `Unpin ${label}` : `Pin ${label}`, title: pinned ? "Unpin" : "Pin to the top" }, icon("star"));
    pin.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); const p = read("pins"); write("pins", p.includes(id) ? p.filter((x) => x !== id) : [id, ...p]); toast(p.includes(id) ? `${label} unpinned.` : `${label} pinned.`); draw(); });
    const t = h("a", { class: "ap-tile", href: path, "data-link": "", onclick: () => noteAppUse(id) }, h("span", { class: "ap-ic", style: { "--c": tone } }, icon(ic)), h("span", { class: "ap-tx" }, h("b", null, label), h("small", null, sub)), pin);
    let timer = null; t.addEventListener("touchstart", () => { timer = setTimeout(() => { pin.click(); navigator.vibrate?.(20); }, 600); }, { passive: true }); t.addEventListener("touchend", () => clearTimeout(timer)); t.addEventListener("touchmove", () => clearTimeout(timer));
    return t;
  };
  const draw = () => {
    const t = q.value.trim().toLowerCase(), pins = read("pins").filter((id) => byId.has(id));
    if (t) { const hits = all.filter((a) => `${a[1]} ${a[2]} ${FIND_BY[a[0]] || ""}`.toLowerCase().includes(t)); const everywhere = h("a", { class: "notice info small ap-find", href: `/find?q=${encodeURIComponent(q.value.trim())}`, "data-link": "" }, icon("search"), h("span", null, "Search your courses, documents and chats for ", h("b", null, `“${q.value.trim()}”`)), icon("next")); body.replaceChildren(everywhere, hits.length ? h("div", { class: "ap-grid" }, hits.map((a) => tile(a, { pinned: pins.includes(a[0]) }))) : h("div", { class: "ap-none" }, h("p", null, `No app called “${q.value}”.`), h("a", { class: "btn", href: `/chat?q=${encodeURIComponent(q.value)}`, "data-link": "" }, icon("chat"), "Ask Simrah instead"))); return; }
    const recent = read("recent").filter((id) => byId.has(id) && !pins.includes(id)).slice(0, 4);
    body.replaceChildren(
      pins.length ? h("section", { class: "ap-sec" }, h("h3", null, "Pinned"), h("div", { class: "ap-grid" }, pins.map((id) => tile(byId.get(id), { pinned: true })))) : null,
      recent.length ? h("section", { class: "ap-sec" }, h("h3", null, "Recently used"), h("div", { class: "ap-grid" }, recent.map((id) => tile(byId.get(id))))) : null,
      ...groups.map(([title, sub, items]) => h("section", { class: "ap-sec" }, h("div", { class: "ap-sh" }, h("h3", null, title), h("small", null, sub)), h("div", { class: "ap-grid" }, items.map((a) => tile(a, { pinned: pins.includes(a[0]) }))))));
  };
  q.addEventListener("input", draw);
  q.addEventListener("keydown", (e) => { if (e.key === "Enter") { const first = body.querySelector(".ap-tile"); if (first) { e.preventDefault(); first.click(); } } });
  main.replaceChildren(h("div", { class: "ap" }, h("div", { class: "ap-top" }, h("h2", { class: "page-title" }, "Apps"), h("small", { class: "muted" }, "Simrah's apps, one tap each. Press and hold an app to pin it."), h("button", { class: "btn small ghost ap-widget", type: "button", onclick: async () => (await import("../favDock.js")).editFavs() }, icon("star"), "Favourites widget")), q, body));
  draw();
}
