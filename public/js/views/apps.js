// v2.45 Tools (was Apps): only standalone apps; sub-features live inside their app, settings live in Profile.
// v2.36 Apps: every Simrah tool in one tidy launcher (replacing the crowded Study, Grow, Simrah and Deen menus).
// Search, your pinned and recent apps, then clear categories. Learning tools appear for students only; Business and
// Research users see what their administrator allowed. Long-press (or the pin button) to pin an app.
import { go, state, learnerType, isSecondary } from "../main.js";
import { h, icon, toast } from "../ui.js";
import { calm } from "../scenes.js";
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
    ["compress", "Compress files", "Smaller PDFs, photos, Word files", "shrink", "/docs/compress", "docCompress", "#0f766e"],
    ["image", "Image tools", "Compress, passport photo, crop", "image", "/docs/image", "docImage", "#7c3aed"],
    ["cv", "CV Studio", "CVs, cover letters, interviews", "file", "/cv", "cvStudio", "#0f4c5c"],
  ]],
  // v3.0 the applications by Haidar IT Solutions
  ["Office, analysis & audit", "By Haidar IT Solutions. They work with no internet", [
    ["office", "Office Desk", "Letters, approvals, tasks, messages and meetings", "briefcase", "/office", "office", "#4a2468"], // v3.4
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
    ["simbrowse", "SIMBROWSE", "A lightweight browser with saved links and Simrah AI handoff", "globe", "/simbrowse", null, "#0e7490"],
    ["creator", "Creator Workspace", "Connect images, Simcut, Player, documents, captions and publishing", "layers", "/creator", null, "#4326a8"],
    ["automations", "Automations", "Build reusable study, business, admin and personal workflows", "bolt", "/automations", null, "#0f766e"],
    ["simgrab", "SIMGRAB", "Download public direct links to video, audio and files", "download", "/simgrab", null, "#b45309"],
    ["simfiles", "SIMFILES", "Manage files and folders you choose on this device", "folder", "/simfiles", null, "#155e75"],
    ["simcut", "Simcut", "Edit videos: cut, music, captions, no watermark", "scissors", "/simcut", "simcut", "#1b1b21"], // v3.5
    ["imagestudio", "Image Studio", "Generate or edit pictures with AI", "wand", "/image-studio", "images", "#6d28d9"],
    ["video", "Video Studio", "Short AI videos", "video", "/studio/video", "videoStudio", "#be123c"],
    ["code", "SIMCODE", "AI coding workspace with live preview, project tools and GitHub playbooks", "code", "/code-studio", "coding", "#1e3a8a"],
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
    ["deen", "My Deen", "Prayer times, qibla, duas, hadith, zakat, Rawdatul Ilm Academy", "crescent", "/deen", "myDeen", "#0b6b4f", "muslim"],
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
  simcut: "video editor edit cut trim join merge split clip reel reels tiktok whatsapp status short shorts youtube capcut inshot kinemaster caption captions subtitle subtitles transition effects music slideshow slow motion reverse speed green screen voice over voiceover record camera teleprompter advert invitation compress video",
  creator: "creator workspace content creation image studio simcut player docs captions publish checklist social media",
  automations: "automation workflow recurring routine schedule study business admin personal tasks",
  simgrab: "simgrab downloader download url link video audio file save",
  simfiles: "simfiles file manager folder organize search preview rename trash recycle bin share export import sort",
  insight: "data analysis analyse excel csv spreadsheet chart graph dashboard statistics regression forecast anova correlation kobo kobotoolbox dhis2 google sheets report powerpoint presentation power bi tableau spss",
  office: "office letter memo letterhead approval approve sign signature stamp document workflow task assign staff leave payroll payslip meeting video call zoom teams conference schedule calendar message chat minutes noticeboard",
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
const APP_FOR_ENV = { gist: "gist", wallet: "wallet", chat: "chat", docs: "docs", write: "docs", sheet: "docs", slides: "docs", pdf: "docs", image: "docs", cv: "cv", gizmo: "recall", deen: "deen", quran: "quran", faith: "faith", bible: "faith", imagestudio: "studio", video: "studio", simcut: "simcut", code: "studio", insight: "insight", audit: "audit", health: "health", law: "studio", chef: "studio", translate: "studio", identify: "studio", news: "studio", reads: "library", encyclopedia: "library" };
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
  const available = CATALOG.flatMap(([, , items]) => items).filter((a) => ok(a) && !hidden.has(a[0]));
  const screenFolders = (screen.folders || []).filter((f) => f && f.id && f.name), assigned = new Set(screenFolders.flatMap((f) => f.apps || []));
  const groups = [
    ...screenFolders.map((f) => [f.name, `${(f.apps || []).filter((id) => available.some((a) => a[0] === id)).length} selected apps`, available.filter((a) => (f.apps || []).includes(a[0]))]).filter(([, , items]) => items.length),
    ...CATALOG.map(([t, s, items]) => [t, s, items.filter((a) => !assigned.has(a[0]) && ok(a) && !hidden.has(a[0]))]).filter(([, , items]) => items.length),
  ];
  const feat = (screen.featured || []).map((id) => groups.flatMap(([, , items]) => items).find((a) => a[0] === id)).filter(Boolean);
  return feat.length ? [["Featured", "Picked for you by Simrah", feat], ...groups] : groups;
}

/* ---------- the page ---------- */
/** The short name and picture each group carries on the rail. */
const RAIL = { Featured: ["Featured", "award"], "Chat, people & money": ["People & money", "chat"], "Watch, listen & open": ["Watch & listen", "play"], Everyday: ["Everyday", "globe"], Documents: ["Documents", "scan"], "Analysis & audit": ["Analysis", "chart"], "Your studies": ["Studies", "library"], Create: ["Create", "wand"], "Study & work kit": ["Work kit", "clipboard"], "Safety & money": ["Safety", "shield"], "Help for life": ["Life", "heart"], Faith: ["Faith", "book"], Workspaces: ["Workspaces", "briefcase"], Administration: ["Admin", "sliders"] };
const LOOK = "simrah.apps.look";
const lookNow = () => { try { const v = localStorage.getItem(LOOK); if (v === "icons" || v === "list") return v; } catch { /* private */ } return innerWidth < 760 ? "icons" : "list"; };
/** Best answer first: the name itself, then a word of the name, then what it does, then what people call it. */
export function rankApps(all, words) {
  const t = String(words).trim().toLowerCase(); if (!t) return [];
  const score = (a) => { const n = a[1].toLowerCase(); return n.startsWith(t) ? 4 : n.split(/[^a-z0-9']+/).some((w) => w.startsWith(t)) ? 3 : n.includes(t) || a[2].toLowerCase().includes(t) ? 2 : (FIND_BY[a[0]] || "").split(" ").some((w) => w.startsWith(t)) || (FIND_BY[a[0]] || "").includes(t) ? 1 : 0; };
  const seen = new Set();
  return all.map((a, i) => ({ a, i, n: score(a) })).filter((x) => x.n && !seen.has(x.a[0]) && seen.add(x.a[0])).sort((x, y) => y.n - x.n || x.i - y.i).map((x) => x.a);
}

// v3.2 one rail for every group. Its marker follows the page as you scroll, and slides to the group you tap; search opens
// out of its own icon; press and hold (or right-click) an app for its menu, which grows from the app.
export async function apps({ main, setTitle }) {
  setTitle("Apps");
  if (!document.getElementById("apps-style")) document.head.append(h("link", { id: "apps-style", rel: "stylesheet", href: "/css/apps.css?v=3.2.0" }));
  main.className = "main ap-main";
  const groups = visibleApps(), all = groups.flatMap(([, , items]) => items), byId = new Map(all.map((a) => [a[0], a]));
  let look = lookNow(), menu = null, still = 0; // still: until when the marker ignores scrolling, because a tap is moving the page
  const smooth = () => (calm() ? "auto" : "smooth");

  /* what an app offers when it is held */
  const shut = (back) => { if (!menu) return; const m = menu; menu = null; m.el.remove(); m.tile.classList.remove("held"); if (back) m.tile.focus({ preventScroll: true }); };
  const pinIt = (id) => { const p = read("pins"), had = p.includes(id); write("pins", had ? p.filter((x) => x !== id) : [id, ...p]); toast(`${byId.get(id)[1]} ${had ? "unpinned" : "pinned"}.`); draw(); };
  const openMenu = (a, tile) => {
    shut(); const [id, label, sub, ic, path, , tone] = a, pinned = read("pins").includes(id);
    const line = (name, text, run) => h("button", { type: "button", role: "menuitem", onclick: () => { shut(); run(); } }, icon(name), text);
    const el = h("div", { class: "ap-menu apn-menu", role: "menu", "aria-label": label }, h("div", { class: "apn-mh" }, h("span", { class: "ap-ic", style: { "--c": tone } }, icon(ic)), h("span", null, h("b", null, label), h("small", null, sub))),
      line("next", "Open", () => { noteAppUse(id); go(path); }), line("star", pinned ? "Unpin from the top" : "Pin to the top", () => pinIt(id)));
    main.append(el); tile.classList.add("held"); menu = { el, tile };
    const r = tile.getBoundingClientRect(), w = el.offsetWidth, hgt = el.offsetHeight, below = r.bottom + 8 + hgt < innerHeight - 90;
    const x = Math.max(10, Math.min(innerWidth - w - 10, r.left + r.width / 2 - w / 2)), y = below ? r.bottom + 8 : Math.max(70, r.top - hgt - 8);
    el.style.left = `${x}px`; el.style.top = `${y}px`; el.style.transformOrigin = `${r.left + r.width / 2 - x}px ${below ? 0 : hgt}px`;
    if (!calm()) el.animate([{ opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1 }], { duration: 220, easing: "cubic-bezier(.3, 1.3, .45, 1)" });
    el.querySelector("button").focus({ preventScroll: true });
    el.addEventListener("keydown", (e) => { const b = [...el.querySelectorAll("button")], k = b.indexOf(document.activeElement); if (e.key === "Escape") { e.stopPropagation(); shut(true); } else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); b[(k + (e.key === "ArrowDown" ? 1 : b.length - 1)) % b.length].focus(); } else if (e.key === "Tab") shut(); });
  };
  const tile = (a) => {
    const [id, label, sub, ic, path, , tone] = a;
    const t = h("a", { class: "ap-tile apn-t", href: path, "data-link": "", title: label, onclick: () => noteAppUse(id) }, h("span", { class: "ap-ic", style: { "--c": tone } }, icon(ic)), h("span", { class: "ap-tx" }, h("b", null, label), h("small", null, sub)));
    let timer = 0, held = false; const off = () => clearTimeout(timer);
    t.addEventListener("touchstart", () => { held = false; timer = setTimeout(() => { held = true; navigator.vibrate?.(18); openMenu(a, t); }, 480); }, { passive: true });
    t.addEventListener("touchend", (e) => { off(); if (held) e.preventDefault(); }); t.addEventListener("touchmove", off, { passive: true }); t.addEventListener("touchcancel", off);
    t.addEventListener("contextmenu", (e) => { e.preventDefault(); off(); if (!held) openMenu(a, t); });
    const more = h("button", { class: "apn-more", type: "button", "aria-label": `More about ${label}`, "aria-haspopup": "menu", onclick: () => openMenu(a, t) }, icon("star"));
    more.classList.toggle("on", read("pins").includes(id));
    return h("div", { class: "apn-i" }, t, more);
  };

  /* the rail */
  const q = h("input", { class: "apn-q", type: "search", placeholder: "Search apps", "aria-label": "Search apps", autocomplete: "off", enterkeyhint: "go" });
  const mark = h("i", { class: "apn-mark", "aria-hidden": "true" }), list = h("div", { class: "apn-list cx-no" }, mark), body = h("div", { class: "apn-body" });
  const find = h("div", { class: "apn-find" }, h("button", { class: "apn-fb", type: "button", "aria-label": "Search apps", onclick: () => { if (rail.classList.contains("finding") && !q.value) return closeFind(); rail.classList.add("finding"); q.focus(); } }, icon("search")), q, h("button", { class: "apn-fx", type: "button", "aria-label": "Close search", onclick: () => closeFind() }, icon("x")));
  const rail = h("nav", { class: "apn-rail", "aria-label": "Groups of apps" }, find, list);
  function closeFind() { q.value = ""; rail.classList.remove("finding"); draw(); }
  const place = (b, quick) => {
    if (!b) { mark.style.opacity = "0"; return; }
    if (quick) mark.style.transition = "none";
    Object.assign(mark.style, { opacity: "1", width: `${b.offsetWidth}px`, height: `${b.offsetHeight}px`, transform: `translate(${b.offsetLeft}px, ${b.offsetTop}px)` });
    if (quick) { void mark.offsetWidth; mark.style.transition = ""; }
  };
  let current = "";
  const choose = (key, quick) => {
    if (key === current && !quick) return; current = key; let on = null;
    for (const b of list.querySelectorAll("button")) { const y = b.dataset.g === key; b.setAttribute("aria-current", y ? "true" : "false"); if (y) on = b; }
    place(on, quick);
    if (on && list.scrollWidth > list.clientWidth) list.scrollTo({ left: on.offsetLeft - (list.clientWidth - on.offsetWidth) / 2, behavior: quick ? "auto" : smooth() });
  };
  const topOf = () => rail.getBoundingClientRect().bottom, wide = () => getComputedStyle(rail).flexDirection === "column";
  const line = () => (wide() ? 150 : topOf() + 40);
  const follow = () => {
    if (!main.isConnected || !body.isConnected) return stop();
    shut(); if (performance.now() < still) return;
    const secs = [...body.querySelectorAll("[data-sec]")]; if (!secs.length) return;
    const end = Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight - 4, at = line();
    let hit = secs[0]; for (const s of secs) if (s.getBoundingClientRect().top <= at) hit = s;
    choose((end && scrollY > 40 ? secs.at(-1) : hit).dataset.sec);
  };
  const jump = (key) => {
    const s = body.querySelector(`[data-sec="${CSS.escape(key)}"]`); if (!s) return; choose(key); still = performance.now() + 900;
    const y = scrollY + s.getBoundingClientRect().top - (wide() ? 84 : topOf() + 14); scrollTo({ top: Math.max(0, y), behavior: smooth() });
    const hd = s.querySelector("h3"); if (hd) { hd.tabIndex = -1; hd.focus({ preventScroll: true }); }
  };
  const outside = (e) => { if (menu && !menu.el.contains(e.target)) shut(); }, size = () => { if (body.isConnected) choose(current, true); else stop(); };
  const stop = () => { removeEventListener("scroll", follow); removeEventListener("resize", size); document.removeEventListener("pointerdown", outside, true); };
  addEventListener("scroll", follow, { passive: true }); addEventListener("resize", size); document.addEventListener("pointerdown", outside, true);

  /* icons or details */
  const views = h("div", { class: "apn-look", role: "group", "aria-label": "How apps are shown" }, [["icons", "grid", "Icons"], ["list", "list", "Details"]].map(([k, ic, label]) => h("button", { type: "button", "data-k": k, "aria-pressed": String(look === k), onclick: () => { if (look === k) return; look = k; try { localStorage.setItem(LOOK, k); } catch { /* private */ } for (const b of views.children) b.setAttribute("aria-pressed", String(b.dataset.k === k)); const keep = current; draw(true); choose(keep, true); } }, icon(ic), label)));

  const section = (key, title, sub, items) => h("section", { class: "apn-sec", "data-sec": key }, h("div", { class: "apn-sh" }, h("h3", null, title), sub ? h("small", null, sub) : null), h("div", { class: "apn-grid" }, items.map(tile)));
  function draw(moving) {
    const t = q.value.trim(), pins = read("pins").filter((id) => byId.has(id)), recent = read("recent").filter((id) => byId.has(id) && !pins.includes(id));
    shut(); body.className = `apn-body ${t || look === "list" ? "list" : "icons"}`; rail.classList.toggle("asked", !!t);
    if (t) {
      const hits = rankApps(all, t);
      body.replaceChildren(h("section", { class: "apn-sec" }, h("p", { class: "apn-count", role: "status" }, hits.length ? `${hits.length} ${hits.length === 1 ? "app" : "apps"} found` : "No app has that name. Try a word for what you want to do."), h("div", { class: "apn-grid" }, hits.map(tile))),
        h("a", { class: "apn-else", href: `/find?q=${encodeURIComponent(t)}`, "data-link": "" }, icon("search"), h("span", null, "Search your courses, documents and chats for ", h("b", null, `“${t}”`)), icon("next")));
      return;
    }
    const mine = [...pins, ...recent].slice(0, 8), rows = [...(mine.length ? [["mine", "Your apps", "Pinned, then the ones you opened last", mine.map((id) => byId.get(id))]] : []), ...groups.map(([title, sub, items]) => [title, title, sub, items])];
    body.replaceChildren(...rows.map((r) => section(...r)));
    list.replaceChildren(mark, ...rows.map(([key, title, , items]) => { const [short, ic] = RAIL[title] || [title, key === "mine" ? "star" : "grid"]; return h("button", { type: "button", "data-g": key, "aria-current": "false", onclick: () => jump(key) }, icon(ic), h("span", null, short), h("em", { "aria-label": `${items.length} apps` }, String(items.length))); }));
    current = ""; choose(rows[0][0], true); requestAnimationFrame(() => { if (body.isConnected) { const k = current; current = ""; follow(); if (!current) choose(k, true); } });
    if (moving && !calm()) [...body.querySelectorAll(".apn-i")].slice(0, 28).forEach((n, i) => n.animate([{ opacity: 0, scale: 0.92 }, { opacity: 1, scale: 1 }], { duration: 240, delay: i * 9, easing: "cubic-bezier(.2, .8, .2, 1)", fill: "backwards" }));
  }
  q.addEventListener("input", () => { draw(); if (q.value && scrollY > 200) scrollTo({ top: 0 }); });
  q.addEventListener("keydown", (e) => { if (e.key === "Enter") { const first = body.querySelector(".ap-tile"); if (first) { e.preventDefault(); first.click(); } } else if (e.key === "Escape") closeFind(); });
  main.replaceChildren(h("div", { class: "apn" }, h("header", { class: "apn-top" }, h("div", null, h("h2", { class: "page-title" }, "Apps"), h("small", null, `${all.length} apps in ${groups.length} groups. Press and hold an app to pin it.`)), h("div", { class: "apn-acts" }, views, h("button", { class: "apn-fav", type: "button", title: "Favourites widget at the edge of the screen", onclick: async () => (await import("../favDock.js")).editFavs() }, icon("star"), h("span", null, "Favourites")))), h("div", { class: "apn-cols" }, rail, body)));
  draw();
}
