import { config } from "./config.js";
import { getContact, getSetting, putSetting } from "./settings.js";
import { cleanLook } from "../public/js/look.js";
import { cleanHomeLayout } from "../public/js/homeLayout.js";
import { readAccess } from "./access.js";
import { APP_PARTS, closeParts, partsOf } from "../public/js/appSwitches.js";
import { rolledOut, rolloutRules } from "./rollout.js";
import { organizationForUser } from "./organizationAccess.js";
import { APP_GROUPS, APP_IDS, ENVIRONMENTS, SIMRAH_APPS, cleanEnvApps, envOf } from "../public/js/simrahFeatures.js";
import { DEFAULT_APP_FOLDERS } from "../public/js/appFolders.js";

/*
 * What an administrator controls from Administration → App settings, without a restart or a change to the server's
 * environment: whether learners pay, which parts of the app are switched on, who can sign up, and an announcement
 * shown to everyone. The environment still provides the starting values (BILLING, OPEN_SIGNUP).
 */

/** Are learners charged (paid plans), or is this the free pilot with weekly allowances? */
export function billingOn() {
  const saved = getSetting("billing", null);
  return typeof saved?.enabled === "boolean" ? saved.enabled : config.billing.enabled;
}
export function saveBilling(enabled) {
  if (typeof enabled !== "boolean") throw new Error("Choose whether learners pay.");
  putSetting("billing", { enabled });
  return billingOn();
}

/**
 * v2.88 How the Apps screen is laid out for everyone: `hidden` apps are taken off the screen (they still work from
 * links and search), `featured` apps are shown in a "Featured" row at the top. Who can use each app is set with the
 * feature switches, Who sees what, plans and per-person access.
 */
export function getAppsScreen() {
  const s = getSetting("appsScreen", {}) || {}, ids = (a) => (Array.isArray(a) ? [...new Set(a.map((x) => String(x).slice(0, 40)).filter((x) => /^[a-z0-9-]+$/i.test(x)))].slice(0, 120) : []);
  const taken = new Set(), folders = [];
  for (const f of (Array.isArray(s.folders) ? s.folders : []).slice(0, 24)) {
    const id = String(f?.id || "").toLowerCase().slice(0, 40), name = String(f?.name || "").trim().slice(0, 36);
    if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(id) || !name || folders.some((x) => x.id === id || x.name.toLowerCase() === name.toLowerCase())) continue;
    const apps = ids(f?.apps).filter((app) => !taken.has(app));
    apps.forEach((app) => taken.add(app)); folders.push({ id, name, apps });
  }
  return { hidden: ids(s.hidden), featured: ids(s.featured).slice(0, 8), folders: Array.isArray(s.folders) ? folders : structuredClone(DEFAULT_APP_FOLDERS) };
}
export function saveAppsScreen(input = {}) {
  const cur = getAppsScreen(), pick = (k) => (Array.isArray(input[k]) ? input[k] : cur[k]);
  putSetting("appsScreen", { hidden: pick("hidden"), featured: pick("featured"), folders: pick("folders") });
  return getAppsScreen();
}

/** Parts of the app an administrator can switch off for everyone (administrators still see them). */
export const FEATURES = {
  cvStudio: { label: "CV Studio", note: "Professional CVs in 14 designs, AI writing, job tailoring, ATS checks, cover letters and interview prep; Word and PDF export." },
  dailyBriefLearners: { label: "Daily brief for learners", off: true, note: "Off by default since 2.36: no daily AI brief is written or sent to learners. Switch on to bring back the Dashboard card and daily notification." },
  adminFab: { label: "Administration shortcut", note: "A floating button on every page that only administrators see, with quick links to Administration, Developer, AI spending and more. Each administrator can also hide it on their own phone." }, // v2.42
  gist: { label: "Simchat (messages and calls)", note: "Chat, share files, send money and call people on Simrah and the Simrah team. Choose who sees it under Who sees what, and by plan. The hard switch for messages and calls is in Administration → People → Chats." }, // v2.88
  wallet: { label: "Simrah Wallet", note: "Top up, pay bills and send money. Choose who sees it under Who sees what, and by plan. Limits and bill payments are in Administration → Wallet." }, // v2.88
  chat: { label: "Simrah AI", note: "The all-in-one chat: tools first (no AI), Simrah's AI when nothing fits; memory, files and pictures, offline queue. Rules in Administration → Simrah AI." },
  projects: { label: "Projects workspace", note: "Persistent projects with multiple conversations, a shared Project Library, tasks, agents and activity. Work and coding for substantial jobs happen inside projects." },
  // v2.59 per-person access: Administration → Learners → a person → Access. Administrators always have all of these.
  // v3.6 Chat and Work are one chat: Simrah sees for herself when a message holds several jobs.
  work: { label: "Work", note: "In the Simrah AI chat, one message can hold several jobs. Simrah does them as Work, side by side, with her built-in tools and installed plugins first (no AI) and the AI only for what is left. AI requests count towards the person's daily messages. Off: she answers a list as one message. Settings: Administration → Jobs and data in Simrah AI." },
  codingAgent: { label: "Coding Agent in Simrah AI", off: true, note: "Adds an optional Coding Agent mode to Simrah AI for code explanations, reviews, debugging and writing app or website code. Uses enabled Chat plugins and matching skill playbooks. Off by default; switch it here under Administration → Apps and features." },
  pocketAi: { label: "Pocket Simrah (offline model on the phone)", off: true, note: "A small language model (SmolLM2 360M) that learners can download to their own phone and use with no connection and no AI request: short answers, rewrites and summaries. It runs in the learner's browser, so it costs the server nothing but the one-off download (about 390 MB). Off by default. Download the model to the server in Administration → Jobs and data in Simrah AI → Pocket Simrah." },
  unrestrictedChat: { label: "Unrestricted chat", off: true, note: "Simrah AI without the everyday limits: no daily message cap, no plan limits on files, web or documents, no blocked-topic list, full-length answers, much more conversation and file context, and the main model. Simrah's own safety rules still apply. Off by default; the monthly AI budget cap still applies." },
  docsImageAi: { label: "AI in Image tools", off: true, note: "Off by default: every image tool works on the phone with no AI. Switch on to add Simrah's optional picture actions (describe a picture, read its text) to the Image tools." },
  // v3.0 apps that had no switch of their own (Live TV, Writer, Notes, Calculator and more)
  ...APP_PARTS,
  analystInChat: { label: "Data analysis in Simrah AI", note: "Attach a sheet and Simrah analyses it: findings, charts, forecasts, reconciliation, audit checks, and Excel, Word and PowerPoint files. Works offline and uses no AI." },
  insight: { label: "Insight Studio", note: "Data analysis on the phone, by Haidar IT Solutions: open Excel, CSV, Google Sheets, KoboToolbox or DHIS2, clean the data, get findings, charts, forecasts and statistical tests, and make dashboards, PowerPoint and Word reports. The built-in engine works without internet and uses no AI; an optional question to the AI counts as one of the day's questions." },
  audit: { label: "Audit House", note: "Audit and accounting work, by Haidar IT Solutions: engagements, working papers, evidence, bookkeeping, reconciliation, cash flow, tax audit, supervision and an audit assistant. Records stay on the phone, or are shared inside a practice when its owner turns sharing on. The built-in engine uses no AI." },
  office: { label: "Office Desk", note: "The office on the phone, by Haidar IT Solutions: letters on the office's letterhead, documents that go round for review, approval, signature and stamp, tasks and automations, staff, leave and pay, messages, and video and audio meetings with a calendar. People join an office with its code. Work is shared only after the person who set the office up turns sharing on. News comes to the phone, and by email." }, // v3.4
  simcut: { label: "Simcut", note: "The video editor: cut, join, music, captions, titles, transitions, green screen, follow a face, ready-made videos and editing by words. The built-in engine works on the phone with no internet and no AI. Videos are never uploaded, and there is no watermark." }, // v3.5
  simcutAi: { label: "AI in Simcut", off: true, note: "Off by default: Simcut does everything on the phone with no AI. Switch on to add four optional helps: captions written from the speech (uses the listening service and its daily limit), captions put in another language, words read aloud by Simrah (uses the voice service and its daily limit), and orders Simcut's own words do not know. Only sound or text is sent, never the picture." },
  docs: { label: "Simrah Docs", note: "Document scanner and PDF/Office tools on the phone: scan, crop, clean, sign, merge, split, compress, convert any file; Simrah reads, explains, translates and answers questions." },
  recall: { label: "Simrah Gizmo", note: "AI flashcards and quizzes from notes, files or a topic, spaced repetition, exam mode, live group quizzes and shared decks." },
  healthDesk: { label: "Simrah Medical Desk", note: "Symptom checks, medicines and interactions, lab results, nursing tools, clinical calculators, first aid, and a clinician mode for health workers." },
  threeDLab: { label: "AI 3D Lab", note: "Interactive scene building and animation in Build Lab, guided by Simrah." },
  research: { label: "Academic research", note: "A research environment: literature search, planning, analysis, writing and defence, with Simrah co-authoring or carrying the work.", aiRequired: true },
  quickSolve: { label: "Quick Solve", note: "Snap or type a question and get a worked answer." },
  pastQuestions: { label: "Past questions", note: "Upload past papers or let Simrah search the web for them." },
  tutor: { label: "Course tutor and Simrah chat", note: "Questions answered from the learner's own material." },
  photos: { label: "Photos of notes", note: "Course material from photos (read by the AI)." },
  recordings: { label: "Lecture recordings", note: "Course material from audio (transcribed by the AI)." },
  share: { label: "Share pictures", note: "Learners can share a Quick Solve answer as a picture." },
  nudges: { label: "Study nudges", note: "Encouraging notifications that bring learners back to study." },
  uniCourses: { label: "Find my university courses", note: "Simrah searches the web for a department's courses by university, course of study and level, and builds any of them into lessons with no upload. Built courses go into the Library for the next learner." }, // v1.44
  school: { label: "Secondary school hub", note: "Subjects from the Nigerian curriculum with WAEC, NECO, BECE, JAMB and IJMB A-Level tutorials, no upload needed." },
  player: { label: "Simrah Player", note: "Play videos, music and pictures from the phone, and free live TV and radio channels. Uses no AI." },
  reader: { label: "Document reader", note: "Opens PDF, Word, Excel, PowerPoint and text files as they are, with editing and saving. Uses no AI." },
  skillHub: { label: "Skill Hub", note: "A free library of courses and resources to learn any skill, with search across open course catalogues." },
  career: { label: "Career tools", note: "Jobs, goals, the career toolkit, the CGPA planner and Build Lab. Certifications and memberships suggested to working learners from their workplace, role and qualifications." },
  watch: { label: "Animated lessons", note: "A Watch button on lessons: short animated scenes read aloud by the phone. School lessons are written by the AI once and shared; others are made from the lesson at no cost." },
  summary: { label: "Course summaries", note: "A summary of a whole course for learners with an exam soon, with an optional one-page cram sheet from the AI." },
  invites: { label: "Invite friends", note: "Each learner gets an invitation link; when a friend joins and finishes a lesson, both get an extra course upload." },
  challenges: { label: "Quiz challenges", note: "Learners send a 5-question challenge on a lesson to friends, who can play it without an account." },
  myFaith: { label: "My Faith", note: "For learners who chose Christianity (nobody else sees it): the Bible with highlights, notes and audio, daily devotions, guided prayer and a prayer journal, reading plans, the School of Faith, Bible games, fellowship groups and Ask Simrah. Manage it in Administration → My Faith." },
  myDeen: { label: "My Deen", note: "For learners who chose Islam (or Personal): prayer times for their town, the qibla, morning, afternoon, evening and bedtime azkar with Simrah saying exactly what to recite (and a notification at each), the Qur'an with a reciter and Hausa and English meanings, duas, a prayer and fasting tracker that knows brothers from sisters, tasbih, Zakat, the Hijri calendar, learning to pray, and questions about the deen answered with the evidence (one AI call each, on the daily allowance of questions to Simrah). Everything else uses no AI." },
  islamicBooks: { label: "Islamic books", note: "Islamic books in the Library, built by administrators: learners read each chapter with Simrah, then sit the book exam." },
  certificates: { label: "Digital certificates", note: "The BECE certificate, the WAEC, NECO and JAMB certificate, the IJMB certificate, Deen Academy certificate and the Nikah and Usrah year certificates." },
  proCentre: { label: "Professional Center", note: "For working people and older students: certification, licence and membership courses built from the body's own syllabus and marking scheme, lessons, past questions, timed mocks, how ready they are, career skills courses, a career map, and licence and CPD reminders. Build the courses in Administration → Professional Center." },
  safe: { label: "Simrah Safe", note: "Trusted people who agreed are told if someone doesn't arrive from a journey or presses SOS, with their last known place. Also an emergency card, a siren and a pretend call. Uses no AI." },
  scamShield: { label: "Scam Shield", note: "Checks a message, link, job offer or phone call for the signs of a scam, on the phone itself. Uses no AI and sends nothing." },
  handshake: { label: "Handshake", note: "Agreements two people sign on their own phones (a loan, a sale, rent, a job), sealed so any later change shows, with payments confirmed by both. Uses no AI." },
  ajo: { label: "Ajo", note: "Savings circles (ajo, esusu, adashe) with a fair draw for the turns, payments confirmed by the person who receives them, reminders and a history that shows tampering. Simrah never holds the money. Uses no AI." },
  powerPlan: { label: "Power Planner", note: "Works out the inverter, batteries and solar panels for a home or shop, and compares the cost with a generator. Works without internet and uses no AI." },
  fieldwork: { label: "Fieldwork", note: "Questionnaires answered by link, by code or on the researcher's phone with no internet, with the tables and tests for Chapter Four. Answers are anonymous. Uses no AI." },
  logbook: { label: "Logbook", note: "A daily record for SIWES, teaching practice, NYSC, housemanship or work, signed each week by the supervisor on the phone, ready to print. Uses no AI." },
  classCount: { label: "Class Count", note: "Counts classes attended and missed, and says how many more a student can miss before falling below the attendance rule. Uses no AI." },
  payslip: { label: "Payslip Check", note: "Checks the tax, pension and housing fund on a payslip against the Nigerian rules from January 2026. Uses no AI." },
  recorder: { label: "Recorder", note: "Records lectures and meetings with marks to jump back to. The sound stays on the phone. Uses no AI." },
  promotion: { label: "Promotion exam prep", note: "For working learners in the public sector, health, education, the uniformed services, the private sector and NGOs: the papers their promotion exam covers (lessons written by the AI once and shared), a mock exam for each paper, a full computer-based mock, interview board practice and memo and essay marking. Each AI answer counts towards the daily limit of new pieces." },
  marking: { label: "Examiner marking", note: "Learners photograph a written theory or essay answer and Simrah marks it like a WAEC, NECO or university examiner, with the marks lost and a full-mark answer." },
  requiredProfile: { label: "Required profile details", note: "Learners must give the key details Simrah needs to understand them (their school or work, class or level, course, exams or certification, and goal) before they carry on. Learners who signed up earlier are asked once for anything missing." },
  parentReports: { label: "Weekly parent reports", note: "Learners can add a parent or guardian, who gets a short report every Sunday: what was studied, weak topics and mock scores. Uses no AI." },
  whatsapp: { label: "Simrah on WhatsApp", note: "Learners connect their WhatsApp number, send photos of questions to Simrah's WhatsApp and get the answer back, plus a short morning quiz. Needs the WhatsApp settings." },
  futureReady: { label: "Future-ready (professionals)", note: "For working learners: “Is my job AI-proof?” with a 30-day plan, short future-skills lessons and a daily “AI in your field” brief, generated once per field or course and shared." },
  circles: { label: "Study Circles", note: "Tertiary students and professionals who opt in ask questions and share notes with learners at the same institution, on the same course or subject. First names only, no private messages, report and block on every post. Never shown to secondary school learners." },
  viva: { label: "Oral exams", note: "Simrah examines a learner out loud on their course, like a viva or interview panel: she reads each question aloud, the learner answers by speaking or typing, and gets marks, follow-ups and a short report. Uses the AI, one call per answer." },
  mistakes: { label: "Why did I get it wrong?", note: "In the mistake notebook, Simrah explains why the learner got a question wrong and how to get it right next time. The notebook itself and repair drills use no AI." },
  welcomeMail: { label: "Welcome email", note: "When a new learner finishes their profile, Simrah emails them once: what she understood about them, what she can do for their kind of learner, and how she gets better the more they study. Needs email settings. Uses no AI." },
  helpers: { label: "Simrah Helpers", note: "Ready-made helpers for life around study and work: assignment planner, letters and emails, scholarship and admission applications, budget, side-hustle plan, life balance, fitness routine and decisions. Each is shaped by the learner's profile and counts towards the same 8 a day as the Career Studio tools. Uses the AI." },
  links: { label: "Link to lesson", note: "Learners paste a web article, a YouTube video (with captions) or a link to a PDF, and it becomes a course like any upload. Reading the link uses no AI; it counts as one course upload. What a link gave is kept for a week and shared, so the same link isn't fetched twice." },
  askNotes: { label: "Ask my notes", note: "Questions answered only from the learner's own courses, with the course and lesson each point came from, and a plain “your notes don't cover this” when they don't. One short AI call per question, on the daily allowance of questions to Simrah; without the AI it quotes the notes." },
  law: { label: "Simrah Law (legal assistant)", note: "Questions about Nigerian law answered in plain words: the law and section behind each point, what to do next, free help (Legal Aid, NHRC, FCCPC and others) and when to see a lawyer. Uses the law library (the full texts you add under Law library) and, where the AI can search the web, checks for recent changes. One AI call per question, on the daily allowance of questions to Simrah. Legal information, not a lawyer's advice." },
  knowMe: { label: "Get to know me", note: "Simrah chats with the learner, one question at a time, about how they learn, what worries them, what they love and how they like to be corrected, then writes how she will teach them. Everything she learns shapes her lessons, Quick Solve, chat, marking and Simrah Law answers. Asking uses no AI; her portrait and \u201cAsk me more\u201d are one AI call each. Learners can see, change and delete it all." },
  support: { label: "Support page", note: "The help button in the top bar: contact details and a form to report a problem." },
  // v1.32
  myLanguage: { label: "Lessons in Nigerian languages", note: "An “In my language” row on every lesson: Simrah explains it in Hausa, Yoruba, Igbo, Fulfulde, Igala or Nigerian Pidgin, with the English terms kept. Written by the AI once per lesson and language and kept for everyone, so a shared course costs one AI call per language. The first time counts as one question to Simrah." },
  talk: { label: "Talk to Simrah", note: "A microphone in Simrah's chat: learners ask by voice, and the answer is read aloud. Uses the phone's own speech to text in English (no AI cost beyond the question itself); v1.56 in Hausa a short recording is written down on the server (Keys & services → Simrah's voice)." },
  checkIn: { label: "How are you feeling?", note: "A one-tap check-in on the Dashboard. On a stressed, overwhelmed or tired day the plan gets lighter, Simrah is gentler, and a two-minute breathing exercise is offered. Moods are private: nobody else sees them. Uses no AI." },
  focus: { label: "Focus sessions", note: "A calm study timer (15 to 60 minutes) that keeps the phone awake and adds the minutes to the week's study time. No sounds, no points. Uses no AI." },
  // v1.61
  translate: { label: "Simrah Translate", note: "Type, speak or snap text and Simrah translates it into Hausa, Yoruba, Igbo, Pidgin, Fulfulde, Igala, Arabic, French and 17 more languages, reads it aloud and keeps a phrasebook. Also language lessons (built in for Hausa, Yoruba, Igbo and Pidgin) and gisting with Simrah in the language (two gist messages for each new translation the plan allows). One short AI call per new text or photo on the fast model; a translation anyone made before is free. Limited per plan (New translations a day)." },
  games: { label: "Brain training", note: "20+ adult-friendly board games, puzzles and quick exercises for memory, reasoning, numeracy, language, focus, strategy and general knowledge. New offline games: Odd One Out and Pattern Pulse. A shared, accessible start screen explains each game, rules and whether it needs a connection or AI. Each game can be switched off for everyone in Administration → Brain training games, or for one learner on their page. Includes a short daily session, a brain profile by skill and a weekly table, with no coins, crowns or badges. Learners can challenge each other or join live sessions by code (plan limits apply to starting a challenge; accepting is free). Offline games run on the phone and use no AI; administrators can add shared General Knowledge questions in Build ahead (one AI call per 20 questions)." },
  aiGames: { label: "AI brain training", note: "Three exercises that use the AI, kept cheap: Twenty Questions (yes/no questions to find what Simrah has in mind), Explain It (explain a topic, Simrah scores it and shows a better version) and Reasoning Puzzles (word links and reasoning questions written ahead in shared batches of 20). Every call is short, on the fast model, and every answer is kept for everyone, so repeats are free. Limited per plan (AI brain-training turns a day); Reasoning Puzzles cost nothing to use." },
  // v1.60
  identify: { label: "Identify with Simrah", note: "Learners snap or upload a photo of a plant, insect, fish, bird, animal or mushroom: Simrah gives its common, scientific and Hausa, Yoruba and Igbo names, how sure she is, lookalikes, safety (stings, venom, poison, edible or not) and study facts for Biology and Agric, with links to their own lessons, and keeps every find in their collection. One short AI call per new photo on the fast model (the same photo again is free); study facts are written once per species for everyone. Limited per plan (Photo identifications a day)." },
  // v1.65
  recovery: { label: "Reset & Rise", note: "A private recovery learning and support space with optional enrollment, daily check-ins, an offline activity planner, craving plans, practical guides and a chat companion that answers in the person's own language. Enrollment is visible only in the learner's space; selected substance, goal and frequency context reaches Simrah only after opt-in. Named supporters are never sent to AI. Crisis contacts and low-data tools remain available. Administrators see access and call requests, never enrollment, check-ins, plans or chats." },
  // v1.59
  chef: { label: "Chef Simrah", note: "Simrah as a cook: Nigerian dishes from every region and food from around the world, each with a detailed step-by-step recipe, local ingredient names and substitutes, servings that scale, naira cost, timers and a hands-free cook-along that reads each step aloud (English, Hausa, Yoruba, Igbo, Pidgin, Fulfulde, Arabic or French). Also: what can I cook with what I have, a week's meal plan, a shopping list and Ask Chef Simrah. For women and administrators; give anyone else access on their learner page. Each recipe is written by the AI once and kept for everyone; the first time counts as one question to Simrah." },
  examKit: { label: "Exam Day Kit", note: "For the learner's nearest exam: a countdown, what to do the night before, what to bring (paper or computer-based), how to use the time in the hall, a two-minute calm, a du'a for Muslim learners, and how it went afterwards. Uses no AI." },
  encyclopedia: { label: "Simrah Encyclopedia", note: "Search the reference library and ask Simrah for a clear, detailed explanation of a topic. Explanations may use AI; saved references and exports are free." },
  reads: { label: "Simrah Reads", note: "Read and save books and public-domain texts, including Project Gutenberg. Reading, bookmarks and downloads use no AI." },
  videos: { label: "Videos in lessons", note: "Play admin-approved lesson videos. Administrators add links or ask Simrah to search and approve suggestions; watching uses no AI." },
  coding: { label: "Coding Studio", note: "An interactive coding workspace with examples and an AI coding tutor. Running code in the local editor uses no AI; asking the tutor does." },
  images: { label: "Image Studio", note: "Generate, edit or enhance images. A successful image request uses the image model and AI credit; selecting and resizing a local image is free." },
};
const AI_REQUIRED_FEATURES = new Set([
  "quickSolve", "pastQuestions", "tutor", "photos", "recordings", "uniCourses", "school", "career", "watch", "summary",
  "myDeen", "myFaith", "promotion", "proCentre", "marking", "futureReady", "viva", "helpers", "askNotes", "law", "myLanguage", "translate",
  "aiGames", "identify", "chef", "encyclopedia", "coding", "codingAgent", "images", "unrestrictedChat",
]);
for (const [id, feature] of Object.entries(FEATURES)) feature.aiRequired = AI_REQUIRED_FEATURES.has(id);
/** v3.6 Chat and Work became one. An app that saved its switches before then holds "off" for both, so they are switched on once. */
export function oneChat() {
  if (getSetting("oneChat", 0)) return; const saved = getSetting("features", null);
  if (saved && (saved.work === false || saved.analystInChat === false)) putSetting("features", { ...saved, work: true, analystInChat: true });
  putSetting("oneChat", 360);
}
export function getFeatures() {
  const saved = getSetting("features", {}) || {};
  // v2.35 a feature marked `off: true` stays off until an administrator switches it on.
  return Object.fromEntries(Object.keys(FEATURES).map((k) => [k, saved[k] === undefined ? !FEATURES[k].off : saved[k] !== false]));
}
export function saveFeatures(input = {}) {
  const next = getFeatures();
  for (const k of Object.keys(FEATURES)) if (typeof input[k] === "boolean") next[k] = input[k];
  putSetting("features", next);
  return next;
}
/**
 * v1.28 who sees each part of the app: { feature: ["secondary", "university", ...] }. A feature with no list (or all
 * five kinds) is for everyone; otherwise learners of another kind see it as switched off.
 */
export const AUDIENCE_TYPES = ["secondary", "university", "tertiary", "professional", "both"];
export function featureAudience() {
  const saved = getSetting("featureAudience", {}) || {};
  const out = {};
  for (const k of Object.keys(FEATURES)) {
    const list = Array.isArray(saved[k]) ? AUDIENCE_TYPES.filter((t) => saved[k].includes(t)) : [];
    if (list.length && list.length < AUDIENCE_TYPES.length) out[k] = list;
  }
  return out;
}
export function saveFeatureAudience(input = {}) {
  const next = featureAudience();
  for (const [k, list] of Object.entries(input || {})) {
    if (!FEATURES[k]) continue;
    const clean = Array.isArray(list) ? AUDIENCE_TYPES.filter((t) => list.includes(t)) : [];
    if (!clean.length || clean.length === AUDIENCE_TYPES.length) delete next[k];
    else next[k] = clean;
  }
  putSetting("featureAudience", next);
  return next;
}
/**
 * v2.49 which plans each part of the app is in: { feature: ["plus", "pro", ...] }. A feature with no list is in every
 * plan. Applies only while learners pay (billing on); the pilot, administrators, people given "unlimited" and
 * sponsored (organisation) learners are never held back by it. A learner's own access (their page) still wins.
 */
export const PLAN_KEYS = ["free", "plus", "school", "pro", "team"];
let planIdOf = () => null; // set by plans.js (it imports this file, so it registers itself instead of being imported)
export const setPlanResolver = (fn) => { planIdOf = fn; };
export function featurePlans() {
  const saved = getSetting("featurePlans", {}) || {}, out = {};
  for (const k of Object.keys(FEATURES)) {
    const list = Array.isArray(saved[k]) ? PLAN_KEYS.filter((t) => saved[k].includes(t)) : [];
    if (list.length && list.length < PLAN_KEYS.length) out[k] = list;
  }
  return out;
}
export function saveFeaturePlans(input = {}) {
  const next = featurePlans();
  for (const [k, list] of Object.entries(input || {})) {
    if (!FEATURES[k]) continue;
    const clean = Array.isArray(list) ? PLAN_KEYS.filter((t) => list.includes(t)) : [];
    if (!clean.length || clean.length === PLAN_KEYS.length) delete next[k]; else next[k] = clean;
  }
  putSetting("featurePlans", next);
  return next;
}
const planLocks = new WeakMap(); // user → Set of features their plan doesn't include
const lastLock = new WeakMap();  // user → the last plan-locked feature a route asked about
/** The plan-locked feature a request just ran into (for an "upgrade" answer instead of "switched off"). */
export function planLockHit(user) {
  if (!user || typeof user !== "object") return null;
  const k = lastLock.get(user); if (!k) return null;
  const plans = featurePlans()[k] || [];
  return { feature: k, label: FEATURES[k]?.label || k, plans };
}
/** The features this person's plan leaves out (after featuresFor has looked). */
export const planLocksOf = (user) => { if (!user || user.role === "admin") return []; const f = featuresFor(user); return [...(planLocks.get(user) || [])].filter((k) => f[k] === false); };
const typeOfUser = (user) => {
  let role = "";
  try { role = (typeof user?.profile === "string" ? JSON.parse(user.profile || "{}") : user?.profile || {})?.role || ""; } catch { /* unreadable */ }
  return role === "student" ? "university" : role;
};
/** The switches as this person sees them: off for everyone, or off because the feature is for other kinds of learner. */
export function featuresFor(user = null) {
  const f = getFeatures();
  if (!user) return closeParts(f);
  // An administrator's own session is a safe preview space. This only shapes that account's
  // navigation/config response; the saved switches remain unchanged for learners and settings.
  if (user.role === "admin") { for (const key of Object.keys(f)) f[key] = true; return f; }
  const organization = organizationForUser(user);
  if (organization && !organization.hasExtraCredit) {
    for (const key of Object.keys(f)) f[key] = false;
    if (organization.modules.includes("school") || organization.isIjmb) f.school = true;
    if (organization.modules.includes("ijmb") || organization.isIjmb) f.ijmb = true;
    f.library = f.records = f.notes = true; // v3.0 these had no switch before; the programme's own page rules still decide
    f.videos = true; // Curated videos are available in organization lessons; admins control what is built and approved.
    for (const id of organization.featureIds || []) if (FEATURES[id] && (!FEATURES[id].aiRequired || organization.hasAllowance)) f[id] = true;
    return f;
  }
  const type = typeOfUser(user);
  if (type) for (const [k, list] of Object.entries(featureAudience())) if (!list.includes(type)) f[k] = false;
  // v2.49 parts of the app that are not in this person's plan
  let pid = null; try { pid = planIdOf(user); } catch { pid = null; }
  if (pid) {
    const locked = new Set();
    for (const [k, list] of Object.entries(featurePlans())) if (k in f && f[k] && !list.includes(pid)) { f[k] = false; locked.add(k); }
    if (typeof user === "object") planLocks.set(user, locked);
  }
  // v2.33 Chef Simrah is open to everyone (it was women only); an administrator can still switch it off, for all or for one person.
  // Reset & Rise access is granted to individual learners by an administrator (below).
  const recoveryOn = f.recovery !== false;
  f.recovery = false;
  // v1.34 a feature being rolled out (beta testers, a share of learners, or between two dates).
  for (const [k, rule] of Object.entries(rolloutRules())) if (k in f && f[k] && !rolledOut(rule, user, k)) f[k] = false;
  // v1.29: what an administrator gave or took away from this learner comes last, so it always wins.
  for (const [k, on] of Object.entries(readAccess(user).features)) if (k in f) f[k] = on;
  if (!recoveryOn) f.recovery = false;
  return closeParts(f, readAccess(user).features); // v3.0 Live TV goes with the Player, Writer with Docs, and so on
}
/**
 * v2.22 which Simrah features Business and Academic Research users can open from their "All Simrah features" drawer
 * (Administration → Features → Business & Research access). { business: { appId: bool }, research: {...} }.
 */
export const getEnvApps = () => cleanEnvApps(getSetting("envApps", {}) || {});
export function saveEnvApps(input = {}) {
  const next = getEnvApps();
  for (const env of Object.keys(ENVIRONMENTS)) for (const id of APP_IDS) if (typeof input?.[env]?.[id] === "boolean") next[env][id] = input[env][id];
  putSetting("envApps", next);
  return next;
}
/** The apps this person's environment allows, after the global feature switches. Null for standard learners. */
export function envAppsFor(user) {
  let profile = {};
  try { profile = typeof user?.profile === "string" ? JSON.parse(user.profile || "{}") : user?.profile || {}; } catch { /* unreadable */ }
  const env = envOf(profile);
  if (!env && user?.role !== "admin") return null;
  const all = getEnvApps(), flags = featuresFor(user), given = readAccess(user).features;
  const list = env ? all[env] : Object.fromEntries(APP_IDS.map((id) => [id, true]));
  return { env: env || "admin", apps: Object.fromEntries(SIMRAH_APPS.map((a) => [a.id, user?.role === "admin" || ((!!list[a.id] || (a.flag && given[a.flag] === true)) && (!a.flag || flags[a.flag] !== false))])) };
}
globalThis.__simrahEnvApps = getEnvApps; // read by the v2 business layer (a separate database)
export const ENV_APP_CATALOGUE = () => ({ groups: APP_GROUPS, apps: SIMRAH_APPS.map(({ id, group, label, sub, href, icon }) => ({ id, group, label, sub, href, icon })), environments: ENVIRONMENTS });

/** Is this part of the app on for this person? Administrators always have everything, so they can try it out. */
export const featureOn = (key, user = null) => {
  if (user?.role === "admin") return true;
  const on = featuresFor(user)[key] !== false;
  if (!on && user && typeof user === "object" && planLocks.get(user)?.has(key) && readAccess(user).features[key] !== false) lastLock.set(user, key);
  return on;
};

/** The app, or a part of it an administrator gave this person (Radio without the rest of the Player). */
export const appOrPartOn = (key, user) => featureOn(key, user) || partsOf(key).some((k) => featureOn(k, user) || partsOf(k).some((x) => featureOn(x, user)));

/** Who can create an account: anyone ("open"), people with an invitation ("invite"), or nobody for now ("closed"). */
export const SIGNUP_MODES = ["open", "invite", "closed"];
export function signupMode() {
  const m = getSetting("signupMode", null);
  return SIGNUP_MODES.includes(m) ? m : config.openSignup ? "open" : "invite";
}
export function saveSignupMode(mode) {
  if (!SIGNUP_MODES.includes(mode)) throw new Error("Choose who can sign up.");
  putSetting("signupMode", mode);
  return mode;
}

/** A message shown at the top of every learner's Today screen (an exam timetable, a new feature, a holiday). */
const TONES = ["info", "celebrate", "warning"];
export function getAnnouncement() {
  const a = getSetting("announcement", null);
  if (!a || !a.text) return { on: false, text: "", link: "", label: "", tone: "info", id: "" };
  return { on: !!a.on, text: a.text, link: a.link || "", label: a.label || "", tone: TONES.includes(a.tone) ? a.tone : "info", id: a.id || "" };
}
const clip = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
export function saveAnnouncement(input = {}) {
  const text = clip(input.text, 280);
  let link = clip(input.link, 300);
  if (link && !/^(https?:\/\/|\/)/.test(link)) link = "https://" + link;
  const before = getAnnouncement();
  const a = { on: !!input.on && !!text, text, link, label: clip(input.label, 40), tone: TONES.includes(input.tone) ? input.tone : "info" };
  // A changed message is shown again to people who closed the old one.
  a.id = before.text === a.text && before.link === a.link ? before.id || Date.now().toString(36) : Date.now().toString(36);
  putSetting("announcement", a);
  return getAnnouncement();
}

/** The company behind the app (certificates, Simrah's answers). The sticker is shown in place of the old "A product of …" text. */
export const companyName = () => (getContact().company || "Haidar IT Solutions").trim();
export const companySlogan = () => getContact().slogan;

/**
 * The look new visitors start with (colour skin, wallpaper, layout style). Learners can still change it for
 * themselves; this is only the starting point, so the whole app can wear the company's colours.
 */
/** v1.43 what learners see on Home, and in what order (Administration → Home screen; public/js/homeLayout.js). */
export const getHomeLayout = () => cleanHomeLayout(getSetting("homeLayout", {}) || {});
export function saveHomeLayout(input = {}) {
  putSetting("homeLayout", cleanHomeLayout(input));
  return getHomeLayout();
}
export function getDefaultLook() {
  const l = cleanLook(getSetting("defaultLook", {}) || {});
  return { skin: l.skin, wall: l.wall === "photo" ? "none" : l.wall, corners: l.corners, cards: l.cards, density: l.density, font: l.font, c1: l.c1, a: l.a };
}
export function saveDefaultLook(input = {}) {
  const l = cleanLook({ ...getDefaultLook(), ...input });
  putSetting("defaultLook", { skin: l.skin, wall: l.wall === "photo" ? "none" : l.wall, corners: l.corners, cards: l.cards, density: l.density, font: l.font, c1: l.c1, a: l.a });
  return getDefaultLook();
}
