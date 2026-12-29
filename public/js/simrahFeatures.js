// v2.22 Every Simrah feature in one catalogue, shared by the server (src/control.js), Administration → Features and
// the "All Simrah features" drawer that Business and Academic Research users open from their own navigation.
// Pure data: no imports, so the server can load it as it loads look.js.
//
//   id       stable key (saved in the "envApps" setting)
//   flag     the global feature switch it depends on (Administration → Features), if any
//   paths    address prefixes that belong to it (used to keep Business / Research users inside what they were given)
//   env      the default for each environment when an administrator hasn't chosen: { business, research }

export const APP_GROUPS = [
  ["media", "Watch, listen & open", "Videos, music, free TV, radio and any document"],
  ["deen", "Faith", "My Deen for Muslims, My Faith for Christians"],
  ["create", "Studio & making", "Code, images, video and building your goals"],
  ["study", "Study & knowledge", "Courses, books, references and exam prep"],
  ["people", "People & money", "Messages, calls and your wallet"],
  ["grow", "Grow & life", "Career, news, law, health and brain training"],
];

export const SIMRAH_APPS = [
  { id: "gist", group: "people", label: "Simchat", sub: "Message, call and share with people on Simrah", href: "/messages", icon: "chat", flag: "gist", paths: ["/messages"], env: { business: true, research: true } },
  { id: "wallet", group: "people", label: "Simrah Wallet", sub: "Top up, pay bills and send money", href: "/wallet", icon: "wallet", flag: "wallet", paths: ["/wallet"], env: { business: true, research: true } },
  // Deen: the same experience standard learners have.
  { id: "deen", group: "deen", label: "My Deen", sub: "Prayer times, azkar, duas and daily faith", href: "/deen", icon: "crescent", flag: "myDeen", paths: ["/deen/settings", "/deen/calendar", "/deen/fasting", "/deen/names", "/deen/cycle", "/deen/qada", "/deen/khatm", "/deen/ramadan", "/deen/learn"], exact: ["/deen"], env: { business: true, research: true } },
  { id: "quran", group: "deen", label: "The Qur'an", sub: "Uthmani & IndoPak script, 100+ reciters", href: "/deen/quran", icon: "quran", flag: "quran", paths: ["/deen/quran"], env: { business: true, research: true } },
  { id: "academy", group: "deen", label: "Deen Academy", sub: "Structured Islamic learning with certificates", href: "/deen/school", icon: "cap", flag: "myDeen", paths: ["/deen/school", "/deen/knowledge", "/deen/together"], env: { business: true, research: true } },
  { id: "library", group: "deen", label: "Islamic Library", sub: "Books on every subject, tafsir and videos, by subject", href: "/deen/library", icon: "library", flag: "myDeen", paths: ["/deen/library", "/islamic"], env: { business: true, research: true } },
  { id: "hadith", group: "deen", label: "Hadith Collections", sub: "Bukhari, Muslim, the Sunan, Muwatta, Riyad as-Salihin, 40 Nawawi", href: "/deen/books", icon: "book", flag: "myDeen", paths: ["/deen/books", "/deen/hadith"], env: { business: true, research: true } },
  { id: "deentools", group: "deen", label: "Deen tools", sub: "Qibla, Zakat, tasbih, duas and Ask about Islam", href: "/deen/zakat", icon: "compass", flag: "myDeen", paths: ["/deen/qibla", "/deen/zakat", "/deen/tasbih", "/deen/duas", "/deen/azkar", "/deen/ask"], env: { business: true, research: true } },
  { id: "faith", group: "deen", label: "My Faith", sub: "For Christians: the Bible, prayer, devotions, plans and fellowship", href: "/faith", icon: "cross", flag: "myFaith", paths: ["/faith"], env: { business: true, research: true } },
  { id: "deenvideos", group: "deen", label: "Islamic videos", sub: "Lectures and reminders you can share", href: "/deen/videos", icon: "play", flag: "myDeen", paths: ["/deen/videos"], env: { business: true, research: true } },
  // Studio
  { id: "studio", group: "create", label: "Simrah", sub: "Code, image and video, and every Simrah tool in one place", href: "/simrah", icon: "sparkle", paths: ["/studio", "/simrah"], env: { business: true, research: true } },
  { id: "simbrowse", group: "create", label: "SIMBROWSE", sub: "Search, read and carry useful links into your Simrah apps", href: "/simbrowse", icon: "globe", paths: ["/simbrowse"], env: { business: true, research: true } },
  { id: "code", group: "create", label: "SIMCODE", sub: "AI coding workspace, live preview and GitHub playbooks", href: "/code-studio", icon: "code", flag: "coding", paths: ["/code-studio", "/studio/code"], env: { business: true, research: true } },
  { id: "image", group: "create", label: "Image Studio", sub: "Generate, edit and enhance pictures", href: "/image-studio", icon: "image", flag: "images", paths: ["/image-studio", "/studio/image"], env: { business: true, research: true } },
  { id: "simcut", group: "create", label: "Simcut", sub: "Edit videos on your phone, with no watermark", href: "/simcut", icon: "scissors", flag: "simcut", paths: ["/simcut"], env: { business: true, research: true } }, // v3.5
  { id: "video", group: "create", label: "Video Studio", sub: "Short AI videos from a prompt", href: "/studio/video", icon: "video", flag: "videoStudio", paths: ["/studio/video"], env: { business: true, research: true } },
  { id: "buildlab", group: "create", label: "Build Lab", sub: "Goals, ideas, sprints, habits and a portfolio", href: "/growth", icon: "layers", flag: "buildLab", paths: ["/growth"], env: { business: false, research: true } },
  // Study
  { id: "library", group: "study", label: "My courses", sub: "Turn any material into lessons and quizzes", href: "/library", icon: "library", flag: "library", paths: ["/library", "/pack", "/topic", "/new", "/catalogue", "/play", "/review", "/mistakes", "/record", "/progress", "/notes", "/exam-kit"], exact: ["/library"], env: { business: false, research: true } },
  { id: "reads", group: "study", label: "Simrah Reads", sub: "Books and public-domain texts, offline", href: "/library/books", icon: "book", flag: "reads", paths: ["/library/books"], env: { business: true, research: true } },
  { id: "encyclopedia", group: "study", label: "Simrah Encyclopedia", sub: "Reliable reference articles explained", href: "/library/encyclopedia", icon: "encyclopedia", flag: "encyclopedia", paths: ["/library/encyclopedia"], env: { business: true, research: true } },
  { id: "school", group: "study", label: "School hub & JAMB", sub: "WAEC, NECO, JAMB with diagrams in every lesson", href: "/school", icon: "school", flag: "school", paths: ["/school"], env: { business: false, research: false } },
  { id: "ijmb", group: "study", label: "IJMB A-Level", sub: "IJMB lessons, mocks and certificates", href: "/ijmb", icon: "cap", flag: "ijmb", paths: ["/ijmb"], env: { business: false, research: false } },
  { id: "practicals", group: "study", label: "Practical Hub", sub: "Real lab diagrams, procedures and observations", href: "/school/practicals", icon: "flask", flag: "school", paths: ["/school/practicals"], env: { business: false, research: true } },
  { id: "lab3d", group: "study", label: "3D Lab", sub: "Explore 3D models and labelled scenes", href: "/3d-lab", icon: "cube", flag: "threeDLab", paths: ["/3d-lab"], env: { business: false, research: true } },
  { id: "solve", group: "study", label: "Quick Solve", sub: "Snap a question, get a worked answer", href: "/solve", icon: "scan", flag: "quickSolve", paths: ["/solve", "/mark", "/calculator"], env: { business: false, research: true } },
  { id: "translate", group: "study", label: "Simrah Translate", sub: "25 languages, by text, voice or photo", href: "/translate", icon: "globe", flag: "translate", paths: ["/translate"], env: { business: true, research: true } },
  { id: "identify", group: "study", label: "Identify", sub: "Snap a plant, insect or animal", href: "/identify", icon: "camera", flag: "identify", paths: ["/identify"], env: { business: false, research: true } },
  { id: "chat", group: "study", label: "Simrah AI Chat", sub: "Ask anything; Simrah uses the tools for you", href: "/chat", icon: "chat", flag: "chat", paths: ["/chat"], env: { business: true, research: true } },
  { id: "docs", group: "study", label: "Simrah Docs", sub: "Scan, convert, sign, merge and understand any document", href: "/docs", icon: "scan", flag: "docs", paths: ["/docs"], env: { business: true, research: true } },
  { id: "player", group: "media", label: "Simrah Player", sub: "Videos, music, pictures, free live TV and radio", href: "/player", icon: "tv", flag: "player", paths: ["/player"], env: { business: true, research: true } },
  { id: "reader", group: "media", label: "Document reader", sub: "Open, edit and save PDF, Word, Excel, PowerPoint and text", href: "/open", icon: "file", flag: "reader", paths: ["/open"], env: { business: true, research: true } },
  // v3.0 by Haidar IT Solutions
  { id: "insight", group: "study", label: "Insight Studio", sub: "Data analysis, charts, forecasts, dashboards and reports", href: "/insight", icon: "chart", flag: "insight", paths: ["/insight"], env: { business: true, research: true } },
  { id: "audit", group: "grow", label: "Audit House", sub: "Engagements, evidence, bookkeeping, reconciliation and tax", href: "/audit", icon: "clipboard", flag: "audit", paths: ["/audit"], env: { business: true, research: true } },
  { id: "office", group: "grow", label: "Office Desk", sub: "Letters, approvals, tasks, staff, messages and meetings", href: "/office", icon: "briefcase", flag: "office", paths: ["/office"], env: { business: true, research: true } },
  { id: "recall", group: "study", label: "Simrah Gizmo", sub: "AI flashcards, quizzes and live games from anything", href: "/recall", icon: "bolt", flag: "recall", paths: ["/recall"], env: { business: true, research: true } },
  { id: "focus", group: "study", label: "Focus", sub: "A calm timer for deep work", href: "/focus", icon: "target", flag: "focus", paths: ["/focus", "/methods"], env: { business: true, research: true } },
  // Grow
  { id: "pro", group: "grow", label: "Professional Center", sub: "Certifications, licences, career skills and how ready you are", href: "/pro", icon: "award", flag: "proCentre", paths: ["/pro"], env: { business: true, research: true } },
  { id: "career", group: "grow", label: "Career tools", sub: "Jobs, certifications, toolkit and an AI-proof plan", href: "/toolkit", icon: "compass", flag: "career", paths: ["/career", "/future", "/promotion", "/toolkit", "/cgpa", "/jobs", "/ai-proof", "/ai-skills", "/certs", "/goal", "/brief"], env: { business: true, research: true } },
  { id: "skillHub", group: "grow", label: "Skill Hub", sub: "Free courses and resources to learn any skill", href: "/skill-hub", icon: "bolt", flag: "skillHub", paths: ["/skill-hub"], env: { business: true, research: true } },
  { id: "cv", group: "grow", label: "CV Studio", sub: "Professional CVs, cover letters and ATS checks", href: "/cv", icon: "file", flag: "cvStudio", paths: ["/cv"], env: { business: true, research: true } },
  { id: "news", group: "grow", label: "Simrah News", sub: "Nigeria and international headlines", href: "/library/news", icon: "news", flag: "news", paths: ["/library/news"], env: { business: true, research: true } },
  { id: "desk", group: "grow", label: "Simrah Desk", sub: "Letters, applications, budgets and planners", href: "/helpers", icon: "sparkle", flag: "helpers", paths: ["/helpers", "/know-me", "/history"], env: { business: true, research: true } },
  { id: "law", group: "grow", label: "Simrah Law", sub: "Your rights and legal letters in plain words", href: "/law", icon: "scale", flag: "law", paths: ["/law"], env: { business: true, research: true } },
  // v2.96 everyday protection and money between people
  { id: "safe", group: "grow", label: "Simrah Safe", sub: "Journeys that check on you, SOS and an emergency card", href: "/safe", icon: "shield", flag: "safe", paths: ["/safe"], env: { business: true, research: true } },
  { id: "scam", group: "grow", label: "Scam Shield", sub: "Check a message, link or offer before you act", href: "/scam", icon: "eye", flag: "scamShield", paths: ["/scam"], env: { business: true, research: true } },
  { id: "power", group: "grow", label: "Power Planner", sub: "Inverter, battery and solar sizes for your home or shop", href: "/power", icon: "bolt", flag: "powerPlan", paths: ["/power"], env: { business: true, research: true } },
  // v2.96 for students and working people, with no AI
  { id: "fieldwork", group: "study", label: "Fieldwork", sub: "Questionnaires, answers offline, and Chapter Four tables", href: "/fieldwork", icon: "clipboard", flag: "fieldwork", paths: ["/fieldwork"], env: { business: true, research: true } },
  { id: "logbook", group: "study", label: "Logbook", sub: "SIWES, teaching practice, NYSC or a work diary, signed weekly", href: "/logbook", icon: "book", flag: "logbook", paths: ["/logbook"], env: { business: true, research: true } },
  { id: "classes", group: "study", label: "Class Count", sub: "How many classes you can still miss", href: "/classes", icon: "check", flag: "classCount", paths: ["/classes"], env: { research: true } },
  { id: "recorder", group: "study", label: "Recorder", sub: "Record a lecture or meeting and mark what matters", href: "/recorder", icon: "mic", flag: "recorder", paths: ["/recorder"], env: { business: true, research: true } },
  { id: "payslip", group: "grow", label: "Payslip Check", sub: "Is your tax and pension right?", href: "/payslip", icon: "coins", flag: "payslip", paths: ["/payslip"], env: { business: true, research: true } },
  { id: "handshake", group: "people", label: "Handshake", sub: "Agreements two people sign on their phones", href: "/handshake", icon: "sign", flag: "handshake", paths: ["/handshake"], env: { business: true, research: true } },
  { id: "ajo", group: "people", label: "Ajo", sub: "Savings circles with fair turns and clear records", href: "/ajo", icon: "group", flag: "ajo", paths: ["/ajo"], env: { business: true, research: true } },
  { id: "health", group: "grow", label: "Medical Desk", sub: "Symptoms, medicines, lab results, nursing and calculators", href: "/health", icon: "heart", flag: "healthDesk", paths: ["/health", "/medical-desk"], env: { business: true, research: true } },
  { id: "games", group: "grow", label: "Brain training", sub: "Memory, reasoning and strategy games", href: "/games", icon: "puzzle", flag: "games", paths: ["/games"], env: { business: true, research: true } },
  { id: "circles", group: "grow", label: "Study Circles", sub: "Learn with people on your course", href: "/circles", icon: "group", flag: "circles", paths: ["/circles"], env: { business: false, research: true } },
  { id: "chef", group: "grow", label: "Chef Simrah", sub: "Recipes step by step", href: "/chef", icon: "flame", flag: "chef", paths: ["/chef"], env: { business: true, research: true } },
  { id: "simgrab", group: "study", label: "SIMGRAB Research", sub: "HTTP retrieval and media protocol experiments for approved researchers", href: "/research/simgrab", icon: "download", paths: ["/research/simgrab"], env: { research: true } },
];

export const APP_IDS = SIMRAH_APPS.map((a) => a.id);
export const ENVIRONMENTS = { business: "Business environment", research: "Academic Research environment" };

/** The environment a profile belongs to: "business", "research" or "" (a standard learner). */
export const envOf = (profile) => (profile?.role === "self-employed" ? "business" : profile?.role === "researcher" ? "research" : "");

/** { business: { appId: bool }, research: {...} } with the defaults filled in. `saved` is the stored setting. */
export function cleanEnvApps(saved = {}) {
  const out = {};
  for (const env of Object.keys(ENVIRONMENTS)) {
    out[env] = {};
    for (const a of SIMRAH_APPS) {
      const v = saved?.[env]?.[a.id];
      out[env][a.id] = typeof v === "boolean" ? v : !!a.env[env];
    }
  }
  return out;
}

const under = (path, p) => path === p || path.startsWith(p + "/");
/** Which catalogue app an address belongs to (the most specific match), or null. */
export function appForPath(path) {
  let best = null, len = -1;
  for (const a of SIMRAH_APPS) {
    for (const p of a.exact || []) if (path === p && p.length > len) { best = a; len = p.length; }
    for (const p of a.paths) if (under(path, p) && p.length > len) { best = a; len = p.length; }
  }
  return best;
}
