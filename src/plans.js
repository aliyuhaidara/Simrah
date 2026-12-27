import { config } from "./config.js";
import { db, parse } from "./db.js";
import { HttpError } from "./http.js";
import { getAllowances, getContact, getSetting, putSetting } from "./settings.js";
import { billingOn, featureOn, setPlanResolver } from "./control.js";
import { localMonthStart } from "./study.js";
import { unlimited, readAccess } from "./access.js";
import { hasUsageWallet, walletPayload } from "./usageWallet.js";
import { trialDays } from "./trials.js";
import { livePass, passSettings, timed } from "./passes.js";
import { activeResearchSub, researchPlans, researchTrial } from "./researchPlans.js";

/*
 * Plans. Each plan gives a monthly allowance of the things that cost AI money (course uploads, Quick Solve
 * questions, sets of past questions), a daily number of questions to Simrah, and whether photos and lecture
 * recordings can be used as course material. Studying what has been built is never limited, and courses from the
 * catalogue are free.
 *
 * The figures below are the defaults (October 2026, "balanced"): an AI-built course costs about ₦270 in AI fees, a
 * Quick Solve ₦8–25 and a question to Simrah ₦2–3, so a typical learner's AI cost is roughly 30–45% of the price.
 * An administrator can change every plan in Administration → App settings (stored in the settings table).
 *
 * While learners are not charged (the pilot), everyone has the pilot allowance instead, counted per week.
 */
export const PLAN_IDS = ["free", "plus", "school", "pro", "team"];
export const ALLOW_KEYS = {
  courses: { label: "Course uploads a month", max: 500 },
  solves: { label: "Quick Solve questions a month", max: 5000 },
  past: { label: "Sets of past questions a month", max: 500 },
  school: { label: "School subjects a month (secondary)", max: 500 },
  promo: { label: "Promotion exam papers a month (working learners)", max: 500 },
  assistantDay: { label: `Questions to the companion a day`, max: 2000 },
  deenDay: { label: "My Deen or My Faith questions a day", max: 500 },
  // v1.47 the two that used to have no plan limit: university courses written by the AI (Find my courses), and new web
  // searches (Find my courses and Jobs & gigs). A course or search someone else already made is free and not counted.
  uni: { label: "University courses built a month (Find my courses)", max: 500 },
  webDay: { label: "New web searches a day (jobs, university courses)", max: 200 },
  // v1.60 Identify with Simrah: new photos a day (the same photo again is free).
  idDay: { label: "Photo identifications a day (plants, insects, fish…)", max: 200 },
  // v1.61 Simrah Translate: new translations a day (one already made by anyone is free).
  trDay: { label: "New translations a day (Simrah Translate)", max: 500 },
  // v1.61.1 Brain Games: challenges sent and live games started a day. They cost no AI; accepting a challenge or
  // joining a friend's game is never limited, so every learner can still be invited.
  chalDay: { label: "Brain training challenges and live sessions started a day", max: 200 },
  // v1.62 the AI brain games (Twenty Questions, Explain It): new AI turns a day. Answers already kept are free.
  aiGameDay: { label: "AI brain-training turns a day (Twenty Questions, Explain It)", max: 500 },
  // v2.38 Simrah Chat by plan: AI messages a day, web searches a day, and the tool level (1 everyday tools, 2 adds
  // documents: PDF, Word and Docs, 3 adds everything: presentations written by Simrah and every background tool).
  chatDay: { label: "Simrah AI messages a day", max: 5000 },
  chatWebDay: { label: "Web searches in Simrah AI a day", max: 500 },
  chatTools: { label: "Chat tool level (1 everyday, 2 + documents, 3 everything)", max: 3 },
};
// v1.24: My Deen is on every plan. What costs AI money in it is limited by plan: questions to Simrah about the deen
// (a day, counted apart from the companion's) and Simrah's personal note on the daily hadith (deenNote). Prayer times,
// azkar, the Qur'an, Ramadan, Deen Academy, Nikah and Usrah cost nothing to run and are open to everyone.
const DEFAULTS = {
  free: {
    id: "free", name: "Starter", price: 0, yearly: 0, tagline: "Try it out. No card needed.", visible: true, highlight: false,
    allow: { courses: 2, solves: 8, past: 1, assistantDay: 5, school: 1, promo: 2, deenDay: 3, uni: 1, webDay: 1, idDay: 2, trDay: 5, chalDay: 3, aiGameDay: 10, chatDay: 15, chatWebDay: 0, chatTools: 1, chatFiles: false, photos: true, recordings: false, deenNote: false },
    extras: ["Every course in the Library, free", "Lessons with labelled diagrams, flashcards, quizzes and mock exams", "My Deen: the Qur'an with 100+ reciters and the hadith library", "Simrah Reads and the public-domain book collection"],
  },
  plus: {
    id: "plus", name: "Plus", price: 3500, yearly: 35000, tagline: "For students in exam season.", visible: true, highlight: true,
    allow: { courses: 8, solves: 40, past: 4, assistantDay: 25, school: 2, promo: 3, deenDay: 10, uni: 4, webDay: 4, idDay: 8, trDay: 25, chalDay: 25, aiGameDay: 30, chatDay: 60, chatWebDay: 5, chatTools: 2, chatFiles: true, photos: true, recordings: true, deenNote: true },
    extras: ["Everything in Starter", "Studio: Coding and Image Studio (images use AI credit)", "Practical Hub with real lab diagrams", "Simrah Encyclopedia and detailed explanations"],
  },
  school: {
    id: "school", name: "Secondary School", price: 5000, yearly: 50000, tagline: "For JSS and SS students: every subject, with BECE, WAEC, NECO and JAMB prep. IJMB has its own section.", visible: true, highlight: false,
    allow: { courses: 4, solves: 60, past: 6, assistantDay: 30, school: 40, promo: 1, deenDay: 10, uni: 1, webDay: 3, idDay: 8, trDay: 25, chalDay: 25, aiGameDay: 30, chatDay: 60, chatWebDay: 3, chatTools: 2, chatFiles: true, photos: true, recordings: false, deenNote: true },
    extras: ["Every JSS 1 to SS 3 subject in the School hub", "BECE, WAEC, NECO and JAMB tutorials with diagrams", "Practical Hub: lab workbench for every science", "Homework help with Quick Solve"],
  },
  pro: {
    id: "pro", name: "Professional", price: 6000, yearly: 60000, tagline: "For certifications and career exams.", visible: true, highlight: false,
    allow: { courses: 20, solves: 100, past: 10, assistantDay: 60, school: 2, promo: 12, deenDay: 20, uni: 6, webDay: 8, idDay: 10, trDay: 40, chalDay: 50, aiGameDay: 40, chatDay: 200, chatWebDay: 20, chatTools: 3, chatFiles: true, photos: true, recordings: true, deenNote: true },
    extras: ["Everything in Plus", "Studio: code, images and video generation", "My Path plans follow the work goal you choose", "Promotion exam prep: papers, CBT mocks, interview and memo practice", "Build professional certificates and skill paths ahead", "Priority support on WhatsApp"],
  },
  team: {
    id: "team", name: "Teams & Institutions", price: null, yearly: null, contact: true, tagline: "For schools, training firms and employers.", visible: true, highlight: false,
    allow: { courses: 20, solves: 100, past: 10, assistantDay: 60, school: 40, promo: 12, deenDay: 20, uni: 6, webDay: 8, idDay: 10, trDay: 40, chalDay: 50, aiGameDay: 40, chatDay: 200, chatWebDay: 20, chatTools: 3, chatFiles: true, photos: true, recordings: true, deenNote: true },
    extras: ["One-off prepaid seat: ₦3,000 per learner for the full programme or IJMB period", "Each seat includes ₦300 AI credit for tutor help, written feedback and mistake notes", "Quizzes, mocks, flashcards and progress are saved; reopening uses no AI credit", "Organization portal to buy seats, manage learners and view cohort progress", "One branded platform with selected modules and Library subjects", "Your logo, learner link and completion certificate", "Learners can top up; AI credit is charged at 3× estimated provider cost"],
  },
};

const whole = (v, max) => (Number.isInteger(v) && v >= 0 && v <= max ? v : null);
const clip = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");

/** Carry plan copy and feature additions through to installations that already saved plan settings. */
function migratePlanCopy() {
  if (Number(getSetting("planCopyVersion", 0)) >= 5) return; // v2.22: 5 adds Studio, Practical Hub, diagrams and the Deen library
  const saved = getSetting("plans", {}) || {};
  const oldSchoolTagline = "For JSS, SS and IJMB students: every subject, with WAEC, NECO, JAMB and IJMB prep.";
  for (const id of PLAN_IDS) {
    const s = saved[id];
    if (!s) continue;
    if (id === "school" && s.tagline === oldSchoolTagline) s.tagline = DEFAULTS.school.tagline;
    let extras = Array.isArray(s.extras) ? s.extras.map((x) => clip(x, 90)).filter(Boolean) : [];
    if (id === "school") extras = extras.filter((x) => !/IJMB A-Level tutorials/i.test(x));
    if (id === "team") {
      // These details define the new prepaid offer. Keep one organization-specific line, but make sure the
      // full-period IJMB price, included AI credit, saved-study behaviour and portal are always visible on older plans.
      const custom = extras.filter((x) => !/per learner a month|prepaid seat|learner seat|simrah ai credit|organization portal|branded platform|completion certificate|estimated provider cost/i.test(x))
        .slice(0, 1);
      extras = [...DEFAULTS.team.extras, ...custom].slice(0, 8);
    } else {
      for (const extra of DEFAULTS[id].extras) if (!extras.some((x) => x.toLowerCase() === extra.toLowerCase()) && extras.length < 8) extras.push(extra);
    }
    if (Array.isArray(s.extras)) s.extras = extras;
  }
  putSetting("plans", saved);
  putSetting("planCopyVersion", 5);
}

/** Every plan, with the administrator's changes applied. */
export function getPlans() {
  migratePlanCopy();
  const saved = getSetting("plans", {}) || {};
  const out = {};
  for (const id of PLAN_IDS) {
    const d = DEFAULTS[id];
    const s = saved[id] || {};
    const allow = { ...d.allow };
    for (const k of Object.keys(ALLOW_KEYS)) if (whole(s.allow?.[k], ALLOW_KEYS[k].max) !== null) allow[k] = s.allow[k];
    for (const k of ["photos", "recordings", "deenNote", "chatFiles"]) if (typeof s.allow?.[k] === "boolean") allow[k] = s.allow[k];
    out[id] = {
      ...d,
      name: clip(s.name, 40) || d.name,
      tagline: typeof s.tagline === "string" ? clip(s.tagline, 140) : d.tagline,
      price: d.contact ? null : whole(s.price, 10_000_000) ?? d.price,
      yearly: d.contact ? null : whole(s.yearly, 100_000_000) ?? d.yearly,
      visible: typeof s.visible === "boolean" ? s.visible : d.visible,
      highlight: typeof s.highlight === "boolean" ? s.highlight : d.highlight,
      allow,
      extras: Array.isArray(s.extras) ? s.extras.map((x) => clip(x, 90)).filter(Boolean).slice(0, 8) : d.extras,
    };
    if (id === "free") out[id].price = out[id].yearly = 0;
  }
  return out;
}
export const getPlan = (id) => getPlans()[id] || null;

/** Administration → App settings → Plans. Only the fields given are changed; the rest keep their values. */
export function savePlans(input = {}) {
  const saved = getSetting("plans", {}) || {};
  for (const id of PLAN_IDS) {
    const p = input[id];
    if (!p || typeof p !== "object") continue;
    const s = { ...(saved[id] || {}) };
    if (p.name !== undefined) { if (!clip(p.name, 40)) throw new Error("Every plan needs a name."); s.name = clip(p.name, 40); }
    if (p.tagline !== undefined) s.tagline = clip(p.tagline, 140);
    if (id !== "free" && id !== "team") {
      for (const k of ["price", "yearly"]) if (p[k] !== undefined) {
        const n = typeof p[k] === "number" ? p[k] : Number(String(p[k]).replace(/[,\s₦]/g, ""));
        if (!Number.isInteger(n) || n < 100 || n > (k === "price" ? 10_000_000 : 100_000_000)) throw new Error(`${s.name || DEFAULTS[id].name}: enter a ${k === "price" ? "monthly" : "yearly"} price in whole Naira (at least ₦100).`);
        s[k] = n;
      }
    }
    if (p.visible !== undefined) s.visible = !!p.visible;
    if (p.highlight !== undefined) s.highlight = !!p.highlight;
    if (p.allow && typeof p.allow === "object") {
      s.allow = { ...(s.allow || {}) };
      for (const [k, spec] of Object.entries(ALLOW_KEYS)) if (p.allow[k] !== undefined) {
        const n = typeof p.allow[k] === "number" ? p.allow[k] : Number(p.allow[k]);
        if (!Number.isInteger(n) || n < 0 || n > spec.max) throw new Error(`${spec.label}: enter a whole number from 0 to ${spec.max}.`);
        s.allow[k] = n;
      }
      for (const k of ["photos", "recordings", "deenNote", "chatFiles"]) if (p.allow[k] !== undefined) s.allow[k] = !!p.allow[k];
    }
    if (p.extras !== undefined) s.extras = (Array.isArray(p.extras) ? p.extras : String(p.extras).split("\n")).map((x) => clip(x, 90)).filter(Boolean).slice(0, 8);
    saved[id] = s;
  }
  // One plan at most carries "Most popular".
  const hot = PLAN_IDS.filter((id) => (saved[id]?.highlight ?? DEFAULTS[id].highlight));
  if (hot.length > 1) {
    const keep = PLAN_IDS.find((id) => input[id]?.highlight === true) || hot[0];
    for (const id of PLAN_IDS) if (id !== keep) saved[id] = { ...(saved[id] || {}), highlight: false };
  }
  putSetting("plans", saved);
  return getPlans();
}
export function resetPlans() {
  putSetting("plans", {});
  return getPlans();
}

/** The lines a plan card shows, made from its allowances so they can never disagree with what is enforced. */
export function featuresOf(p) {
  if (p.contact) return p.extras;
  const n = (x, one, many) => `${x.toLocaleString("en-NG")} ${x === 1 ? one : many}`;
  const a = p.allow;
  const school = a.school ? `${n(a.school, "school subject", "school subjects")} a month from the School hub` : null;
  return [
    p.id === "school" ? school : null,
    `${n(a.courses, "course upload", "course uploads")} a month, turned into lessons`,
    `${n(a.solves, "Quick Solve question", "Quick Solve questions")} a month`,
    a.chatDay ? `${n(a.chatDay, "Simrah AI message", "Simrah AI messages")} a day${a.chatWebDay ? `, with ${n(a.chatWebDay, "web search", "web searches")}` : ""}` : null, // v2.38
    a.chatTools ? ["", "Chat tools: calculations, photo compress and convert, scan, budgets and new files", "Chat tools plus documents: PDF, Word and Simrah Docs from the chat", "Every chat tool, including presentations written by Simrah"][a.chatTools] : null,
    a.chatFiles ? "Simrah reads your files and photos in chat" : null,
    `${n(a.assistantDay, "question", "questions")} to ${config.assistantName} a day`,
    a.past ? `${n(a.past, "set", "sets")} of past questions a month` : null,
    a.photos && a.recordings ? "Photos of notes and lecture recordings" : a.photos ? "Photos of your notes" : null,
    p.id !== "school" && school && a.school > 1 ? school : null,
    p.id !== "school" && a.promo > 1 ? `${n(a.promo, "promotion exam paper", "promotion exam papers")} a month, with CBT mocks` : null,
    a.uni ? `${n(a.uni, "university course", "university courses")} a month built from your department's list` : null,
    a.webDay ? `${n(a.webDay, "new web search", "new web searches")} a day for jobs, gigs and courses` : null,
    a.trDay ? `${n(a.trDay, "new translation", "new translations")} a day (type, speak or snap)` : null,
    featureOn("insight") || featureOn("audit") ? `${[featureOn("insight") ? "Insight Studio for data analysis" : "", featureOn("audit") ? "Audit House for accounts and audit" : ""].filter(Boolean).join(", and ")}, with or without a connection` : null, // v3.0
    featureOn("office") ? "Office Desk for letters, approvals, tasks, messages, and video and audio meetings" : null, // v3.4
    featureOn("simcut") ? "Simcut, the video editor: music, captions, ready-made videos and no watermark, on your own phone" : null, // v3.5
    featureOn("games") ? "Brain training: 20+ games and puzzles, a daily workout and the weekly league" : null,
    featureOn("games") && a.chalDay ? `${n(a.chalDay, "challenge or live session", "challenges or live sessions")} to start a day (accepting is free)` : null,
    featureOn("games") && featureOn("aiGames") && a.aiGameDay ? `${n(a.aiGameDay, "AI brain-training turn", "AI brain-training turns")} a day (Twenty Questions, Explain It)` : null,
    a.idDay ? `Identify ${n(a.idDay, "plant, insect or animal", "plants, insects, fish or animals")} a day from a photo` : null,
    `My Deen: prayer times, azkar, the Qur'an, Ramadan, Deen Academy, Nikah and Usrah`,
    a.deenDay ? `${n(a.deenDay, "question", "questions")} about Islam to ${config.assistantName} a day${a.deenNote ? ", and a daily hadith with a note for you" : ""}` : null,
    ...p.extras,
  ].filter(Boolean);
}

/* v1.47 What every plan includes, grouped, for the Plans page: the plan cards show the allowances, this shows the rest.
 * Only features the administrator has on are listed. Everything here uses the plan's allowance where it uses the AI
 * (most count as questions to Simrah), and is otherwise free to use. */
const INCLUDED = [
  ["Study", [["", "Lessons, flashcards, quizzes and mock exams from every course"], ["watch", "Animated lessons you can watch, with Up next"], ["summary", "Course summaries"], ["tutor", "The course tutor and Simrah chat"], ["askNotes", "Ask my notes"], ["links", "Link to lesson"], ["marking", "Examiner marking of written answers"], ["viva", "Oral exams (viva)"], ["mistakes", "Why did I get it wrong?"], ["examKit", "Exam Day Kit"], ["focus", "Focus sessions"], ["", "Study timetable, reminders and study record"], ["myLanguage", "Lessons in Hausa, Yoruba, Igbo and Pidgin"], ["challenges", "Quiz challenges with friends"], ["circles", "Study Circles"], ["certificates", "Digital certificates"]]],
  ["Courses", [["", "Every course in the Library, free to add"], ["school", "Secondary school: JSS, SS, BECE, WAEC, NECO and JAMB"], ["school", "IJMB A-Level: a dedicated section with subjects, combinations and exam preparation"], ["school", "Labelled diagrams in every lesson: biology, physics, chemistry, geography, maths and economics"], ["school", "Practical Hub: a split-screen lab workbench on computers and a phone lab bench, with real diagrams and an observation log"], ["uniCourses", "Find my university courses"], ["promotion", "Promotion exam prep with CBT mocks"], ["pastQuestions", "Past questions"]]],
  ["Professional Center", [["proCentre", "Certification, licence and membership courses built from the body's own syllabus, with past questions and timed mocks"], ["proCentre", "How ready you are, topic by topic, and a plan to your exam date"], ["proCentre", "Career skills courses, a career map, and licence and CPD reminders"]]],
  ["Grow", [["futureReady", "Future-ready: skills, jobs and gigs, career kit"], ["career", "Career tools, certifications and a My Path matched to your goal"], ["law", "Simrah Law, the legal assistant"], ["helpers", "Simrah Helpers"], ["", "Build Lab: goals, ideas, sprints, habits and a portfolio"], ["coding", "Studio · Coding Studio with a code tutor"], ["images", "Studio · Image Studio and Video Studio (generation uses AI credit)"], ["talk", "Talk to Simrah"], ["knowMe", "Get to know me"], ["checkIn", "How are you feeling? check-ins"]]],
  ["Read and reference", [["encyclopedia", "Simrah Encyclopedia: simple, detailed explanations you can save as PDF"], ["", "Simrah Reads, including public-domain books from Project Gutenberg"], ["", "Save supported materials as PDF, Word or image"], ["", "Reading settings, bookmarks and saved reading progress"]]],
  ["Brain training and tools", [["games", "20+ games, with clear rules and an accessible game start screen"], ["games", "Offline puzzles and exercises including Odd One Out, Pattern Pulse, Picture Words, Code Breaker, Nonogram, Sudoku and more"], ["games", "Challenges and live sessions with colleagues, and a weekly table"], ["aiGames", "AI brain training: Twenty Questions, Explain It, Reasoning Puzzles"], ["translate", "Simrah Translate: type, speak or snap, 24 languages"], ["identify", "Identify with Simrah: plants, insects and fish"]]],
  ["My Faith", [["myFaith", "The whole Bible in the King James and World English versions, with highlights, notes, audio and search, offline too"], ["myFaith", "Daily devotion, guided prayer, prayer journal, reading plans, the School of Faith and fellowship groups"]]],
  ["My Deen", [["myDeen", "Prayer times, alarms, azkar and duas"], ["myDeen", "The Qur'an in Uthmani or IndoPak script, Mushaf and verse modes, 100+ world-renowned reciters"], ["myDeen", "Hadith library: Bukhari, Muslim, the four Sunan, Muwatta Malik, Riyad as-Salihin, the Forty and more"], ["myDeen", "Deen Academy, Knowledge Library and certificates"], ["myDeen", "Ramadan, Nikah and Usrah circles"], ["islamicBooks", "Islamic books explained by Simrah"]]],
  ["Also", [["whatsapp", "Simrah on WhatsApp"], ["parentReports", "Weekly reports for parents"], ["share", "Share pictures of your progress"], ["", "Works offline, with a data saver"]]],
];
export function includedFeatures(user = null) {
  return INCLUDED.map(([group, items]) => ({ group, items: [...new Set(items.filter(([f]) => !f || featureOn(f, user)).map(([, t]) => t))] })).filter((g) => g.items.length);
}

/** The pilot "plan": everything on; the weekly allowance (Administration → Allowances) limits AI use. */
const PILOT = { id: "pilot", name: "Pilot", price: 0, yearly: 0, pilot: true };
const ADMIN = { id: "admin", name: "Administrator", price: 0, yearly: 0, unlimited: true };

/** The plan in force for a user. An expired paid plan falls back to Starter. Administrators are never limited. */
export function planOf(user) {
  const base = basePlanOf(user);
  return bonusOverlay(user, passOverlay(user, researchOverlay(user, base) || base));
}

/** v2.97 what an AI pass opens. AI is then measured in tokens, so these counts are only there to stop a runaway script. */
const PASS_ALLOW = { courses: 60, solves: 3000, past: 200, assistantDay: 1000, school: 60, promo: 60, deenDay: 200, uni: 60, webDay: 60, idDay: 100, trDay: 300, chalDay: 200, aiGameDay: 300, chatDay: 1000, chatWebDay: 100, chatTools: 3 };
function passOverlay(user, base) {
  if (!user || base.unlimited || base.organizationWallet) return base;
  const pass = livePass(user);
  if (!pass) return base;
  const allow = { ...base.allow, photos: true, recordings: true, deenNote: true, chatFiles: true };
  for (const [k, v] of Object.entries(PASS_ALLOW)) allow[k] = Math.max(base.allow?.[k] || 0, v);
  return { ...base, name: `${{ learn: "Learn", research: "Research", business: "Business" }[pass.env]} pass`, pass, allow };
}

/** v2.50 an administrator can add AI questions a day for one person (Administration → Live → People), for a few days or until removed. */
function bonusOverlay(user, plan) {
  if (!user || plan.unlimited || plan.organizationWallet) return plan;
  const b = readAccess(user).bonus;
  if (!b || (!b.assistantDay && !b.chatDay)) return plan;
  if (b.until && b.until < new Date().toISOString().slice(0, 10)) return plan;
  return { ...plan, bonus: b, allow: { ...plan.allow, assistantDay: (plan.allow.assistantDay || 0) + (b.assistantDay || 0), chatDay: (plan.allow.chatDay ?? 15) + (b.chatDay || 0) } };
}

/**
 * v2.47 A researcher's own research plan (or their research trial) is the plan that counts: it names the plan they
 * see and sets how many questions Simrah answers a day. Before, they were shown as "Starter" and stopped at 5.
 */
function researchOverlay(user, base) {
  if (!user?.id || base.unlimited || base.organizationWallet) return null;
  const prof = typeof user.profile === "string" ? parse(user.profile, {}) : user.profile || {};
  if (prof?.role !== "researcher") return null;
  const sub = activeResearchSub(user.id);
  const plan = sub ? researchPlans()[sub.plan] : null;
  let calls = plan?.dailyCalls, name = plan?.name;
  if (!plan) {
    if (!researchTrial(user.id, { start: false }).active) return null;
    calls = Number((getSetting("researchAdmin", {}) || {}).dailyCalls) || 60; name = "Research trial";
  }
  if (!calls) calls = 1e6; // 0 means no daily limit in Administration → Research
  return { ...base, id: `research-${sub?.plan || "trial"}`, name, research: true, allow: { ...base.allow, assistantDay: Math.max(base.allow?.assistantDay || 0, calls) } };
}

function basePlanOf(user) {
  if (unlimited(user)) return { ...ADMIN, ...(user.role === "admin" ? {} : { id: "unlimited", name: "Unlimited (given by an administrator)" }), allow: { courses: 1e6, solves: 1e6, past: 1e6, assistantDay: 1e6, school: 1e6, promo: 1e6, deenDay: 1e6, uni: 1e6, webDay: 1e6, idDay: 1e6, trDay: 1e6, chalDay: 1e6, aiGameDay: 1e6, chatDay: 1e6, chatWebDay: 1e6, chatTools: 3, chatFiles: true, photos: true, recordings: true, deenNote: true } };
  if (billingOn() && hasUsageWallet(user?.id)) return { ...getPlans().team, id: "team", name: "Sponsored learner", organizationWallet: true,
    allow: { courses: 500, solves: 5000, past: 500, assistantDay: 2000, school: 500, promo: 500, deenDay: 500, uni: 500, webDay: 200, idDay: 200, trDay: 500, chalDay: 200, aiGameDay: 500, chatDay: 300, chatWebDay: 30, chatTools: 3, chatFiles: true, photos: true, recordings: true, deenNote: true } };
  if (!billingOn()) {
    const a = getAllowances();
    return { ...PILOT, allow: { courses: a.courses, solves: a.solves, past: a.past, assistantDay: a.assistantDay, school: 30, deenDay: a.deenDay, uni: 1e6, webDay: 10, idDay: 10, trDay: 30, chalDay: 25, aiGameDay: 30, chatDay: Math.max(30, a.assistantDay || 0), chatWebDay: 5, chatTools: 3, chatFiles: true, photos: true, recordings: true, deenNote: true } };
  }
  const plans = getPlans();
  const row = user && db.get("SELECT plan, plan_until FROM users WHERE id=?", user.id);
  let id = row?.plan && plans[row.plan] ? row.plan : "free";
  if (id !== "free" && row.plan_until && row.plan_until < new Date().toISOString()) id = "free";
  // v2.33 an optional free taste of Plus for new learners (Administration → Free trials → Learners).
  if (id === "free" && plans.plus) {
    const days = trialDays("learners");
    const made = days > 0 && user ? db.get("SELECT created_at FROM users WHERE id=?", user.id)?.created_at : null;
    if (made && Date.parse(made) + days * 86_400_000 > Date.now()) return { ...plans.plus, trial: true, name: `${plans.plus.name} (free trial)` };
  }
  return plans[id];
}

const monthStart = () => localMonthStart().toISOString();
const dayStart = () => new Date(Date.now() - 24 * 3600_000).toISOString();

/**
 * A safety net under the upload allowance: one very large upload must not turn into hundreds of AI lessons. Each
 * upload may produce up to 30 AI lessons on average over the month (the pilot: up to 2,000 a month).
 */
export function aiLessonsLeft(user) {
  const p = planOf(user);
  if (p.unlimited || p.organizationWallet) return Infinity;
  const cap = p.pilot ? 2000 : Math.max(30, p.allow.courses * 30);
  const used = db.get("SELECT COUNT(*) AS n FROM topics t JOIN packs p ON p.id=t.pack_id WHERE p.user_id=? AND p.catalogue_id IS NULL AND t.engine='ai' AND t.created_at>=?", user.id, monthStart()).n;
  return Math.max(0, cap - used);
}

/** School subjects started this month (built or added from the catalogue). The pilot is limited per day instead. */
const roleOf = (user) => parse(db.get("SELECT profile FROM users WHERE id=?", user?.id)?.profile, {})?.role;
export const lessonsTimed = (user) => timed(user, planOf(user));
export function schoolSubjectsLeft(user) {
  const p = planOf(user);
  if (p.unlimited || p.pilot || p.organizationWallet) return Infinity;
  const used = db.get(`SELECT COUNT(*) AS n FROM packs WHERE user_id=? AND syllabus IS NOT NULL AND ${NOT_PROMO}${roleOf(user) === "secondary" ? " AND catalogue_id IS NULL" : ""} AND created_at>=?`, user.id, monthStart()).n;
  return Math.max(0, (p.allow.school ?? 0) - used);
}

/* v1.27 promotion exam papers are counted apart from school subjects. */
const NOT_PROMO = `syllabus NOT LIKE '%"track":"promo"%'`;
export function promoPapersLeft(user) {
  const p = planOf(user);
  if (p.unlimited || p.pilot || p.organizationWallet) return Infinity;
  const used = db.get(`SELECT COUNT(*) AS n FROM packs WHERE user_id=? AND syllabus LIKE '%"track":"promo"%' AND created_at>=?`, user.id, monthStart()).n;
  return Math.max(0, (p.allow.promo ?? 0) - used);
}
export function assertPromoAllowance(user) {
  if (promoPapersLeft(user) > 0) return;
  const p = planOf(user);
  const pro = getPlans().pro;
  const n = p.allow.promo ?? 0;
  throw new HttpError(402, `${n ? `Your ${p.name} plan includes ${n} promotion paper${n === 1 ? "" : "s"} a month, and you've started ${n === 1 ? "it" : "them all"}.` : `Promotion exam papers aren't part of your ${p.name} plan.`}${!passSettings().sellPlans ? " A Simrah pass opens more now." : p.id !== "pro" && pro.visible ? ` The ${pro.name} plan (₦${pro.price.toLocaleString("en-NG")} a month) covers ${pro.allow.promo} papers a month.` : " More open up next month."}`, { upgrade: billingOn() });
}
/** v2.97 `ready`: the lessons are already written. Those are free for secondary students (their lesson time is what counts). */
export function assertSchoolAllowance(user, { ready = false } = {}) {
  if (ready && roleOf(user) === "secondary") return;
  if (schoolSubjectsLeft(user) > 0) return;
  const p = planOf(user);
  const school = getPlans().school;
  const n = p.allow.school ?? 0;
  throw new HttpError(402, `${n ? `Your ${p.name} plan includes ${n} school subject${n === 1 ? "" : "s"} a month, and you've started ${n === 1 ? "it" : "them all"}.` : `School subjects aren't part of your ${p.name} plan.`}${!passSettings().sellPlans ? " A Learn pass opens more now." : p.id !== "school" && school.visible ? ` The ${school.name} plan (₦${school.price.toLocaleString("en-NG")} a month) covers ${school.allow.school} subjects a month.` : " More open up next month."}`, { upgrade: billingOn() });
}

/* v1.47 university courses the AI builds for a learner (Find my courses), counted a month. A course already in the
 * catalogue is a free copy and doesn't count. The pilot keeps its daily limit (src/routes/university.js). */
export function uniBuildsLeft(user) {
  const p = planOf(user);
  if (p.unlimited || p.pilot || p.organizationWallet) return Infinity;
  const used = db.get(`SELECT COUNT(*) AS n FROM packs WHERE user_id=? AND syllabus LIKE '%"track":"uni"%' AND created_at>=?`, user.id, monthStart()).n;
  return Math.max(0, (p.allow.uni ?? 0) - used);
}
export function assertUniAllowance(user) {
  if (uniBuildsLeft(user) > 0) return;
  const p = planOf(user);
  const n = p.allow.uni ?? 0;
  throw new HttpError(402, `${n ? `Your ${p.name} plan includes ${n} new university course${n === 1 ? "" : "s"} a month, and you've used ${n === 1 ? "it" : "them all"}.` : `New university courses aren't part of your ${p.name} plan.`} Courses already in the Library are still free to add.${upgradeHint()}`, { upgrade: billingOn() });
}
/** v1.47 new web searches in the last 24 hours: Find my courses and Jobs & gigs (a search made before is free). */
export const webSearchesToday = (user) => db.get("SELECT COUNT(*) AS n FROM uni_searches WHERE created_by=? AND created_at>=?", user.id, dayStart()).n
  + db.get("SELECT COUNT(*) AS n FROM career_searches WHERE user_id=? AND created_at>=?", user.id, dayStart()).n;
export function assertWebSearch(user) {
  const p = planOf(user);
  if (p.unlimited || p.organizationWallet) return;
  const limit = p.allow.webDay ?? 0;
  if (webSearchesToday(user) >= limit) throw new HttpError(402, limit ? `That's ${limit} new web search${limit === 1 ? "" : "es"} today, the limit${p.pilot ? "" : ` on ${p.name}`}. Searches you've made before still open, and more open up as the day goes on.${upgradeHint()}` : `New web searches aren't part of your ${p.name} plan.${upgradeHint()}`, { upgrade: billingOn() });
}

/** v1.61 new translations in the last 24 hours (one made before, by anyone, is free and not counted). */
export function assertTranslate(user, used) {
  const p = planOf(user);
  if (p.unlimited || p.organizationWallet) return;
  const limit = p.allow.trDay ?? 0;
  if (used >= limit) throw new HttpError(402, limit ? `That's ${limit} new translation${limit === 1 ? "" : "s"} today, the limit${p.pilot ? "" : ` on ${p.name}`}. Your saved phrases still open, and more open up as the day goes on.${upgradeHint()}` : `Translation isn't part of your ${p.name} plan.${upgradeHint()}`, { upgrade: billingOn() });
}
/** v1.61.1 Brain Games challenges sent and live games started in the last 24 hours. */
export function assertChallenge(user, used) {
  const p = planOf(user);
  if (p.unlimited || p.organizationWallet) return;
  const limit = p.allow.chalDay ?? 0;
  if (used >= limit) throw new HttpError(402, limit ? `That's ${limit} challenge${limit === 1 ? "" : "s"} and live game${limit === 1 ? "" : "s"} started today, the limit${p.pilot ? "" : ` on ${p.name}`}. You can still accept challenges and join friends' games.${upgradeHint()}` : `Starting challenges isn't part of your ${p.name} plan, but you can accept them and join friends' games.${upgradeHint()}`, { upgrade: billingOn() });
}
/** v1.62 AI brain-training turns in the last 24 hours (an answer already kept, for anyone, is free and not counted). */
export function assertAiGame(user, used) {
  const p = planOf(user);
  if (p.unlimited || p.organizationWallet) return;
  const limit = p.allow.aiGameDay ?? 0;
  if (used >= limit) throw new HttpError(402, limit ? `That's ${limit} AI brain-training turn${limit === 1 ? "" : "s"} today, the limit${p.pilot ? "" : ` on ${p.name}`}. Reasoning Puzzles and every other exercise still work, and more turns open up as the day goes on.${upgradeHint()}` : `The AI brain-training games aren't part of your ${p.name} plan. Reasoning Puzzles and every other exercise still work.${upgradeHint()}`, { upgrade: billingOn() });
}
/** v1.60 new photos identified in the last 24 hours (a photo identified before is free and not counted). */
export function assertIdentify(user, used) {
  const p = planOf(user);
  if (p.unlimited || p.organizationWallet) return;
  const limit = p.allow.idDay ?? 0;
  if (used >= limit) throw new HttpError(402, limit ? `That's ${limit} photo${limit === 1 ? "" : "s"} identified today, the limit${p.pilot ? "" : ` on ${p.name}`}. Your finds are all still in your collection, and more open up as the day goes on.${upgradeHint()}` : `Identifying from photos isn't part of your ${p.name} plan.${upgradeHint()}`, { upgrade: billingOn() });
}

export const asksToday = (user) => db.get("SELECT COUNT(*) AS n FROM quota_events WHERE user_id=? AND kind='ask' AND created_at>=?", user.id, dayStart()).n;

const upgradeHint = () => (billingOn() ? passSettings().sellPlans ? " See Plans for more." : " A Simrah pass gives you more now." : "");
export function assertCanAsk(user) {
  const p = planOf(user);
  if (p.unlimited || p.organizationWallet) return;
  const limit = p.allow.assistantDay;
  if (asksToday(user) >= limit) throw new HttpError(402, `You've asked ${limit} question${limit === 1 ? "" : "s"} today, which is the limit for 24 hours${p.pilot ? "" : ` on ${p.name}`}. More open up as the day goes on.${upgradeHint()}`, { upgrade: billingOn() });
}
/** v1.24: questions to Simrah about the deen in the last 24 hours (kept in the My Deen history). */
export const deenAsksToday = (user) => db.get("SELECT COUNT(*) AS n FROM tutor_messages WHERE user_id=? AND pack_id IN ('_deen','_faith') AND role='user' AND created_at>=?", user.id, dayStart()).n;
/** v2.92 the same allowance covers My Deen and My Faith (a person has one or the other). */
export function assertCanAskDeen(user, faith = "") {
  const p = planOf(user), place = faith ? "My Faith" : "My Deen";
  if (p.unlimited || p.organizationWallet) return;
  const limit = p.allow.deenDay ?? 0;
  if (!limit) throw new HttpError(402, `Questions about ${faith ? "the Bible" : "Islam"} to Simrah aren't part of your ${p.name} plan. Everything else in ${place} is yours.${upgradeHint()}`, { upgrade: billingOn() });
  if (deenAsksToday(user) >= limit) throw new HttpError(402, `You've asked ${limit} question${limit === 1 ? "" : "s"} about ${faith ? "your faith" : "Islam"} today, which is the limit for 24 hours${p.pilot ? "" : ` on ${p.name}`}. More open up as the day goes on.${upgradeHint()}`, { upgrade: billingOn() });
}
export const deenLeft = (user) => { const p = planOf(user); return p.unlimited || p.organizationWallet ? null : Math.max(0, (p.allow.deenDay ?? 0) - deenAsksToday(user)); };
export const canDeenNote = (user) => !!planOf(user).allow.deenNote;

/** kind: "image" or "audio". Checks the plan and whether the administrator has the feature switched on. */
export function assertCanUploadMedia(user, kind = "image") {
  const feature = kind === "audio" ? "recordings" : "photos";
  if (!featureOn(feature, user)) throw new HttpError(403, kind === "audio" ? "Lecture recordings are switched off at the moment." : "Photos of notes are switched off at the moment.");
  if (!planOf(user).allow[feature]) throw new HttpError(402, `${kind === "audio" ? "Lecture recordings are" : "Photos are"} not part of your plan.${upgradeHint()}`, { upgrade: true });
}

/** Secondary school: the School plan. Working (or working and studying): Professional. Higher education: Plus. */
function recommendedPlan(role, plans) {
  const id = role === "secondary" ? "school" : role === "professional" || role === "both" ? "pro" : role ? "plus" : null;
  return id && plans[id]?.visible ? id : null;
}

/** What the Plans page shows. */
export function publicPlans(user, { checkout = false } = {}) {
  const current = user ? planOf(user) : null;
  const row = user && db.get("SELECT plan_until, paystack_sub, paystack_sub_status FROM users WHERE id=?", user.id);
  const plans = getPlans();
  const pilot = getAllowances();
  const profile = user ? parse(db.get("SELECT profile FROM users WHERE id=?", user.id)?.profile, {}) || {} : {};
  return {
    billing: billingOn(),
    // The plan to point a learner to first (v1.12.3: for every kind of learner, not only secondary school).
    recommended: recommendedPlan(profile.role, plans),
    pilot: billingOn() ? null : pilot,
    currency: config.billing.currency,
    support: (({ whatsapp, email }) => ({ whatsapp, email }))(getContact()),
    // Paystack checkout in the app; otherwise links to payment pages set in the environment.
    checkout,
    wallet: user && billingOn() ? walletPayload(user.id) : null,
    passes: Object.fromEntries(Object.entries(passSettings().packs).map(([env, l]) => [env, l.filter((x) => x.on).map(({ id, name, price, tokens, days, best }) => ({ id, name, price, tokens, days, best }))])), free: { research: passSettings().researchFree, business: passSettings().businessFree, school: passSettings().school },
    sellPlans: passSettings().sellPlans, // v2.97 the older monthly plans: off unless an administrator sells them too
    links: Object.fromEntries(Object.entries(config.billing.links).filter(([, v]) => v)),
    included: includedFeatures(user),
    plans: PLAN_IDS.map((id) => plans[id]).filter((p) => p.visible).map((p) => ({ id: p.id, name: p.name, tagline: p.tagline, price: p.price, yearly: p.yearly, highlight: p.highlight, contact: !!p.contact, allow: p.allow, features: featuresOf(p) })),
    current: current && {
      id: current.id, name: current.name, until: current.pilot || current.unlimited ? null : row?.plan_until || null,
      organizationWallet: !!current.organizationWallet, pass: !!current.pass,
      subscription: row?.paystack_sub ? { status: row.paystack_sub_status || "active" } : null,
      allow: current.allow,
    },
  };
}

// v2.49 per-plan app access (Administration → Features → Plans): the plan id that counts for a person, or null when no
// plan rules apply (billing off, administrators, unlimited, sponsored learners).
setPlanResolver((user) => {
  if (!user || user.role === "admin" || !billingOn()) return null;
  const p = basePlanOf(user);
  if (p.unlimited || p.organizationWallet || p.pilot) return null;
  if (p.id === "free" && livePass(user)) return roleOf(user) === "secondary" ? "school" : "pro"; // v2.97 a pass opens what the paid plans opened
  return p.trial ? "plus" : p.id;
});
