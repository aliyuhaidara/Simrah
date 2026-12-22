import { MODULE_TONES } from "../dock.js";
import { api } from "../api.js";
import { fmtMinutes } from "../charts.js";
import { dailyBriefCard, futureCard } from "./future.js";
import { circlesCard } from "./circles.js";
import { go, isPro, isSecondary, learnerType, setUnread, state } from "../main.js";
import { h, icon, companionFace, plural, productOf } from "../ui.js";
import { askCompanion } from "../companion.js";
import { installBanner } from "../install.js";
import { inviteCard } from "./share.js";
import { maybeShowGuideOnce } from "../guide.js";
import { allowanceMeter, showNews } from "../quota.js";
import { seesIslamic } from "../profileRules.js";
import { homeFor } from "../homeLayout.js";
import { checkInCard, examKitCard } from "./checkIn.js";

function greeting(name) {
  const hr = new Date().getHours();
  const part = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening";
  return `${part}, ${String(name).split(" ")[0]}`;
}

const ENCOURAGE = [
  "Small steps every day beat a long session once a week.",
  "Ten focused minutes now is worth an hour of re-reading later.",
  "Testing yourself is the fastest way to remember — mistakes included.",
  "You don't have to feel ready to start. Starting is what makes you ready.",
  "Every card you review today is one less thing to cram before the exam.",
];

const planIcons = { review: ["cards", "pi-review"], learn: ["book", "pi-learn"], quiz: ["target", "pi-quiz"], speed: ["bolt", "pi-speed"] };
function planItem(p) {
  const [ic, cls] = planIcons[p.kind];
  const open = () => {
    if (p.kind === "review") go("/review");
    else if (p.kind === "learn") go(`/topic/${p.topicId}/learn`);
    else if (p.kind === "quiz") go(`/play/quiz/${p.packId}?topic=${p.topicId}`);
    else go(`/play/speed/${p.packId}`);
  };
  return h("button", { class: "plan-item", style: { width: "100%", textAlign: "left" }, onclick: open },
    h("span", { class: "pi-icon " + cls }, icon(ic)),
    h("span", { class: "pi-body" }, h("b", null, p.label), h("span", null, `About ${p.minutes} min${p.pack ? " · " + p.pack : ""}`)),
    icon("next"));
}

/** New learners can start from a ready-made course instead of uploading. */
const catalogueLink = () =>
  state.config.catalogue?.count ? h("p", { class: "or-catalogue" }, "or ", h("a", { href: "/catalogue", "data-link": "" }, `pick one of ${plural(state.config.catalogue.count, "ready-made course")}`), ". No upload needed.") : null;

const planHref = (p) => (p.kind === "review" ? "/review" : p.kind === "learn" ? `/topic/${p.topicId}/learn` : p.kind === "quiz" ? `/play/quiz/${p.packId}?topic=${p.topicId}` : `/play/speed/${p.packId}`);

/**
 * What sits at the top of Today: the administrator's announcement (until closed) and Simrah's nudge for today
 * (a note from her, with the one thing to do next).
 */
function topNotes(d) {
  const out = [];
  const a = d.announcement;
  let closed = null;
  try { closed = localStorage.getItem("announce-closed"); } catch { /* storage blocked */ }
  if (a && a.id !== closed) {
    const el = h("div", { class: `announce tone-${a.tone}`, role: "status" },
      h("span", { class: "an-ico" }, icon(a.tone === "warning" ? "shield" : a.tone === "celebrate" ? "sparkle" : "mail")),
      h("p", null, a.text, a.link ? [" ", h("a", { href: a.link, ...(a.link.startsWith("/") ? { "data-link": "" } : { target: "_blank", rel: "noopener" }) }, a.label || "Learn more")] : null),
      h("button", { class: "icon-btn", type: "button", "aria-label": "Close", onclick: () => { try { localStorage.setItem("announce-closed", a.id); } catch { /* fine */ } el.remove(); } }, icon("close")));
    out.push(el);
  }
  const n = d.nudge;
  if (n) {
    const el = h("div", { class: "nudge-card" },
      companionFace(44),
      h("div", { class: "grow" }, h("small", null, `${state.config.assistantName} says`), h("b", null, n.title), n.body ? h("p", null, n.body) : null,
        h("div", { class: "row", style: { gap: "8px", marginTop: "8px" } },
          h("a", { class: "btn small", href: n.url || "/", "data-link": "", onclick: () => api.post("/api/notifications/read", { ids: [n.id] }, { noOffline: true }).catch(() => {}) }, "Let's go", icon("next")),
          h("button", { class: "btn ghost small", type: "button", onclick: () => { api.post("/api/notifications/read", { ids: [n.id] }, { noOffline: true }).then((r) => setUnread(r.unread)).catch(() => {}); el.remove(); } }, "Later"))));
    out.push(el);
  }
  return out;
}

/** Secondary school: the exams they're preparing for and their subjects, one tap from Today. */
function schoolStrip(s) {
  if (!s) return null;
  const exams = (s.profile.exams.length ? s.profile.exams : /^JSS/.test(s.profile.schoolClass || "") ? ["BECE"] : /IJMB/.test(s.profile.schoolClass || "") ? ["IJMB"] : ["WAEC", "NECO", "JAMB"]).filter((x) => ["BECE", "WAEC", "NECO", "JAMB", "IJMB"].includes(x));
  const started = new Map(s.courses.map((c) => [c.subject, c]));
  return h("section", { class: "school-strip" },
    h("div", { class: "row between" }, h("h3", { class: "section-title", style: { margin: 0 } }, "My subjects"), h("a", { class: "small", href: "/school", "data-link": "" }, "School hub")),
    h("div", { class: "subject-scroll" }, s.subjects.slice(0, 12).map((x, i) => {
      const c = started.get(x.id);
      return h("a", { class: `subject-chip st${i % 6}`, href: `/school/${x.id}`, "data-link": "" }, h("span", { "aria-hidden": "true" }, x.emoji || "📘"), h("b", null, x.name), c ? h("small", null, `${c.learned}/${c.lessons}`) : null);
    })),
    h("div", { class: "exam-row compact" }, exams.map((x) => h("a", { class: `exam-tile ex-${x.toLowerCase()}`, href: `/school/exam/${x.toLowerCase()}`, "data-link": "" }, h("b", null, x), h("small", null, "Tutorials"), icon("next")))));
}

/** Working learners: certifications and memberships that fit their work (the first three, with a link to the rest). */
function careerCard(c) {
  if (!c?.suggestions?.length) return null;
  return h("section", null,
    h("h3", { class: "section-title" }, "Certifications for you", h("a", { href: "/certs", "data-link": "", class: "small" }, "See all")),
    h("div", { class: "card rows" }, c.suggestions.slice(0, 3).map((x) => h("a", { class: "row-link", href: "/certs", "data-link": "" },
      h("span", { class: "tt-ico" }, icon(x.required ? "shield" : "award")),
      h("span", { class: "grow" }, h("b", null, x.name), h("small", null, `${x.body}${x.reasons?.[0] ? " · " + x.reasons[0] : ""}`)), icon("next")))));
}

/** Build Lab keeps one learner-owned goal visible beside the study plan. */
function growthCard(g) {
  if (!g?.next) return null;
  return h("a", { class: "db-growth", href: "/growth", "data-link": "" },
    h("span", { class: "db-growth-mark" }, icon("layers")),
    h("span", { class: "grow" }, h("small", null, `Build Lab · ${g.next.phaseLabel || `week ${g.next.week}`} · ${g.done}/${g.total} actions`), h("b", null, g.title),
      h("span", null, h("strong", null, g.next.title), " · ", g.next.task)),
    h("span", { class: "db-growth-go" }, "Keep going", icon("next")));
}

function growthPromo() {
  const f = state.config.features || {};
  if (f.career === false && f.futureReady === false) return null;
  return h("a", { class: "card flat tt-link", href: "/growth", "data-link": "" }, h("span", { class: "tt-ico" }, icon("layers")),
    h("span", null, h("b", null, "Build Lab"), h("small", { class: "muted", style: { display: "block" } }, "Tell Simrah your goal and timeline. She'll suggest ideas and map the steps.")), icon("next"));
}

/** Nothing uploaded yet: one clear first step, and what happens after it. */
function firstCourse(d) {
  const who = state.config.assistantName;
  const steps = [["upload", "Upload one module", "PDF, Word, slides or photos of your notes."], ["sparkle", `${who} writes the lessons`, "Short and clear, with examples and practice."], ["play", "Start lesson 1", "Usually ready in under a minute."]];
  return h("section", { class: "first-card" },
    h("div", { class: "fc-head" }, companionFace(56), h("div", null, h("h3", null, "Let's build your first course"), h("p", null, d.coach?.message || `Upload your material and ${who} turns it into lessons you can actually follow.`))),
    h("ol", { class: "fc-steps" }, steps.map(([ic, t, sub]) => h("li", null, h("span", { class: "fc-ico" }, icon(ic)), h("span", null, h("b", null, t), h("small", null, sub))))),
    h("a", { class: "btn big block", href: "/new", "data-link": "" }, icon("upload"), "Upload study material"),
    catalogueLink(),
    allowanceMeter(d.quota, "courses", { compact: true }));
}

/** A secondary school learner with no course yet: start a subject from the curriculum (or upload notes). */
function schoolStart(s) {
  const first = s.subjects[0];
  return h("section", { class: "first-card" },
    h("div", { class: "fc-head" }, companionFace(56), h("div", null, h("h3", null, "Let's start with a subject"), h("p", null, `Pick a subject and ${state.config.assistantName} teaches it topic by topic from the curriculum, with WAEC, NECO and JAMB-style practice. No upload needed.`))),
    first ? h("a", { class: "btn big block", href: `/school/${first.id}`, "data-link": "" }, h("span", { "aria-hidden": "true" }, first.emoji || "📘"), ` Start with ${first.name}`) : null,
    h("a", { class: "btn ghost block", href: "/school", "data-link": "", style: { marginTop: "8px" } }, "See all my subjects"),
    h("p", { class: "or-catalogue" }, "Have notes from school? ", h("a", { href: "/new", "data-link": "" }, "Upload them"), " and they become lessons too."));
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** A progress ring (0–100) with the number in the middle. */
function ring(pct, label) {
  const r = 26, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, Math.round(pct || 0)));
  const svg = `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="${r}" class="rg-track"/><circle cx="32" cy="32" r="${r}" class="rg-fill" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - v / 100)}"/></svg>`;
  const el = h("div", { class: "db-ring", role: "img", "aria-label": `${label}: ${v}%` }, h("b", null, `${v}%`), h("small", null, label));
  el.insertAdjacentHTML("afterbegin", svg);
  return el;
}

/** One small figure in the row under the hero. */
const chip = (ic, value, label, href) => h(href ? "a" : "div", { class: "db-chip", ...(href ? { href, "data-link": "" } : {}) },
  h("span", { class: "db-chip-ico" }, icon(ic)), h("span", null, h("b", null, value), h("small", null, label)));

/** A round door to something people reach for often. */
const action = (ic, label, href, onclick, badge) => h(onclick ? "button" : "a", { class: "db-act", ...(onclick ? { type: "button", onclick } : { href, "data-link": "" }) },
  h("span", { class: "db-act-ico" }, icon(ic), badge ? h("b", { class: "badge-dot" }, badge > 99 ? "99+" : badge) : null), h("span", null, label));

/** The step that leads the hero, in words. */
function stepWords(d, step) {
  const started = (d.counts?.learned || 0) > 0;
  return step.kind === "learn" ? [started ? "Up next" : "Start here", step.label.replace(/^Learn:\s*/, ""), `About ${step.minutes} min · ${step.pack}`, started ? "Continue" : "Start lesson 1"]
    : step.kind === "review" ? ["Due today", step.label, `About ${step.minutes} min`, "Review now"]
    : step.kind === "quiz" ? ["Worth another look", step.label.replace(/^Strengthen:\s*/, ""), `A short quiz · ${step.minutes} min`, "Quiz me"]
    : ["Quick win", "Speed round", "60 seconds of quick questions", "Start"];
}

/**
 * v1.18: the Dashboard (it was Today, and Overview for professionals). One design for everyone: a hero with the
 * greeting, the next step and a readiness ring; a row of figures; round shortcuts; today's plan (three items, the rest
 * folded); focus areas only when there are some; courses as cards you swipe; and the rest of the app in a folded
 * "More for you" so the screen stays calm.
 */
// v2.3: one study technique a day, each opening the matching tool in the Study methods lab.
const TECHNIQUES = [["recall", "Active recall", "Close the book and write what you remember. Testing yourself beats re-reading."], ["feynman", "Feynman technique", "Explain today's topic in plain words. Where you stumble is what to study."], ["spaced", "Spaced reviews", "Plan reviews at 1, 3, 7, 14 and 30 days so it sticks."], ["cornell", "Cornell notes", "Cues on the left, notes on the right, a summary at the bottom."], ["plan", "Exam countdown", "Turn days left into topics per day, with time for past questions."]];
function methodCard() {
  const [id, name, tip] = TECHNIQUES[Math.floor(Date.now() / 86400000) % TECHNIQUES.length];
  return h("a", { class: "card flat tt-link db-method", href: `/methods?m=${id}`, "data-link": "" }, h("span", { class: "tt-ico" }, icon("bulb")), h("span", null, h("small", { class: "muted" }, "Technique of the day"), h("b", null, name), h("small", { class: "muted" }, tip)), icon("next"));
}

/** An administrator viewing the app as themselves keeps the full dashboard (it shows every part). */
const superAdminHome = () => state.user?.role === "admin" && !state.viewAs && localStorage.getItem("simrah.adminDashboard") !== "0";
export async function today({ main, setTitle }) {
  // v2.36 the study dashboard is for students; everyone else gets the new Home (Ask Simrah, tools, recent files).
  if (!["secondary", "university", "tertiary", "both"].includes(state.user?.profile?.role === "student" ? "university" : state.user?.profile?.role || "") && !superAdminHome()) return (await import("./home.js")).home({ main, setTitle });
  setTitle("");
  main.append(h("div", { class: "skeleton", style: { height: "160px", borderRadius: "28px" } }));
  const pro = isPro();
  const secondary = isSecondary() && state.config.features?.school !== false;
  const f = state.config.features || {};
  const [d, ins, sch, car, fut, growthResult] = await Promise.all([
    api.get("/api/dashboard"),
    api.get("/api/insights").catch(() => null),
    secondary ? api.get("/api/school").catch(() => null) : null,
    pro && f.career !== false ? api.get("/api/career").catch(() => null) : null,
    state.user.profile?.role && f.futureReady !== false ? api.get("/api/future", { noOffline: true }).catch(() => null) : null,
    f.career !== false || f.futureReady !== false ? api.get("/api/growth/summary", { noOffline: true }).catch(() => null) : null,
  ]);
  const growth = growthResult?.growth || null;
  // v2.36 the daily brief is no longer shown to learners (it is kept for anyone an administrator turns it on for).
  let briefCard = null;
  if (state.config.features?.dailyBriefLearners === true) { try { briefCard = dailyBriefCard(fut); } catch (error) { console.warn("[dashboard] daily brief card", error); } }
  maybeShowGuideOnce();
  showNews(d.quota);
  const due = d.plan.find((p) => p.kind === "review")?.count || 0;
  state.dueBadge = 0; // v2.47 flashcards no longer badge the app
  setUnread(d.unread);

  const p = state.user.profile || {};
  const t = ins?.totals || {};
  const firstRun = !d.packs.length;
  const building = d.packs.find((x) => x.status === "processing");
  const exam = d.exam;
  const course = ins?.courses?.[0];
  const readiness = exam ? exam.readiness : course?.readiness ?? 0;
  const lead = d.plan.find((x) => x.kind === "learn") || d.plan[0] || null;
  const rest = d.plan.filter((x) => x !== lead);
  const who = state.config.assistantName;
  const sub = pro ? (learnerType() === "both" ? [p.programme, p.jobTitle].filter(Boolean).join(" · ") : [p.certification, p.stage].filter(Boolean).join(" · "))
    : ENCOURAGE[new Date().getDate() % ENCOURAGE.length];

  // The hero: greeting, the one thing to do next, and how ready they are.
  const words = lead ? stepWords(d, lead) : null;
  const hero = h("section", { class: "db-hero" + (pro ? " pro" : secondary ? " school" : "") },
    h("div", { class: "db-hero-top" },
      h("div", { class: "db-hello" },
        h("p", { class: "db-date" }, new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })),
        h("h2", null, greeting(d.user.name)),
        sub ? h("p", { class: "db-sub" }, sub) : null),
      firstRun ? null : ring(readiness, "ready")),
    firstRun ? null : words
      ? h("a", { class: "db-next", href: planHref(lead), "data-link": "" },
          h("span", { class: "db-next-play" }, icon("play")),
          h("span", { class: "db-next-text" }, h("small", null, words[0]), h("b", null, words[1]), h("span", null, words[2])),
          h("span", { class: "db-next-go" }, words[3], icon("next")))
      : building ? null : h("a", { class: "db-next calm", href: "/library", "data-link": "" }, h("span", { class: "db-next-play" }, icon("check")),
          h("span", { class: "db-next-text" }, h("small", null, "All caught up"), h("b", null, "Nothing is due today"), h("span", null, "Open a course to learn something new")), h("span", { class: "db-next-go" }, "Courses", icon("next"))));

  const chips = firstRun ? null : h("div", { class: "db-chips" },
    // Always four: days to the exam when there is one, otherwise lessons done.
    exam ? chip("calendar", plural(exam.daysLeft, "day"), `to ${exam.pack}`.slice(0, 40)) : chip("book", String(t.lessons || d.counts?.learned || 0), "lessons done", "/progress"),
    chip("clock", fmtMinutes(t.weekMinutes || 0), "studied this week", "/progress"),
    chip("target", t.accuracy == null ? "–" : `${t.accuracy}%`, "accuracy", "/progress")); // v2.47 no flashcards

  const q = d.quota;
  const solvesLeft = q?.limited ? q.solves.left : null;
  const actions = h("nav", { class: "db-acts", "aria-label": "Shortcuts" },
    f.quickSolve !== false ? action("scan", solvesLeft == null ? "Quick Solve" : `Solve · ${solvesLeft} left`, "/solve") : null,
    action("cards", "Review", "/review", null, due),
    f.focus !== false ? action("target", "Focus", "/focus") : null,
    action("bulb", "Study methods", "/methods"),
    action("plus", "Add material", "/new"),
    action("chat", `Ask ${who}`, null, () => askCompanion("What should I study today?")),
    f.askNotes !== false ? action("search", "Ask my notes", "/notes") : null,
    f.docs !== false ? action("scan", "Scan & Docs", "/docs") : null,
    f.recall !== false ? action("bolt", "Recall", "/recall") : null,
    f.cvStudio !== false ? action("file", "CV Studio", "/cv") : null,
    state.config.catalogue?.count ? action("book", "The Library", "/catalogue") : null);

  // Today's plan: the first three, the rest folded.
  const planBox = !firstRun && rest.length ? h("section", { class: "db-sec" },
    h("div", { class: "db-sec-head" }, h("h3", null, d.mood?.lighter ? "A lighter plan today" : "Today's plan"), h("small", null, `${rest.reduce((n, x) => n + x.minutes, 0)} min`)),
    h("div", { class: "db-plan" }, rest.slice(0, 3).map(planItem)),
    rest.length > 3 ? h("details", { class: "db-more" }, h("summary", null, `${rest.length - 3} more`, h("i", { class: "fold-caret", "aria-hidden": "true" })), h("div", { class: "db-plan" }, rest.slice(3).map(planItem))) : null) : null;

  const note = !firstRun && d.coach?.message ? h("div", { class: "db-note" }, companionFace(38),
    h("p", null, d.coach.message, " ", d.coach.weak?.length ? h("a", { href: `/topic/${d.coach.weak[0].topicId}`, "data-link": "" }, "Fix it together") : h("button", { class: "linklike", type: "button", onclick: () => askCompanion("What should I study today?") }, `Ask ${who}`))) : null;

  const focus = ins?.weakest?.length ? h("section", { class: "db-sec" },
    h("div", { class: "db-sec-head" }, h("h3", null, "Focus areas"), h("a", { href: "/progress", "data-link": "" }, pro ? "Insights" : "Progress")),
    h("div", { class: "db-focus" }, ins.weakest.slice(0, 3).map((w) => h("a", { class: "db-focus-row", href: `/play/quiz/${w.packId}?topic=${w.topicId}&count=8`, "data-link": "" },
      h("span", { class: "db-pct " + (w.accuracy >= 70 ? "good" : w.accuracy >= 40 ? "mid" : "low") }, `${w.accuracy}%`),
      h("span", { class: "grow" }, h("b", null, w.title), h("small", null, w.course)),
      h("span", { class: "db-drill" }, "Drill", icon("next")))))) : null;

  const courses = (ins?.courses?.length ? ins.courses : d.packs).slice(0, 8);
  const courseRow = !firstRun && courses.length ? h("section", { class: "db-sec" },
    h("div", { class: "db-sec-head" }, h("h3", null, pro ? "Courses" : "Your courses"), h("a", { href: "/library", "data-link": "" }, "See all")),
    h("div", { class: "db-courses" }, courses.map((c, i) => h("a", { class: `db-course c${i % 5}`, href: `/pack/${c.id}`, "data-link": "" },
      h("b", null, c.title),
      c.readiness != null ? h("span", { class: "db-course-meter" }, h("i", { style: { width: `${c.readiness}%` } })) : null,
      h("small", null, c.readiness != null ? `${c.readiness}% ready${c.daysLeft != null ? ` · exam in ${c.daysLeft} d` : ""}` : c.status === "processing" ? "Being written…" : "Open"))))) : null;

  // Everything else, folded.
  const more = [
    exam?.packId && exam.daysLeft <= 14 && state.config.features?.summary !== false ? h("a", { class: "card flat tt-link", href: `/pack/${exam.packId}/summary`, "data-link": "" }, h("span", { class: "tt-ico" }, icon("summary")), h("span", null, h("b", null, "Summarise the course"), h("small", { class: "muted", style: { display: "block" } }, `${exam.pack} in one page, before the exam.`)), icon("next")) : null,
    methodCard(),
    futureCard(fut),
    !growth ? growthPromo() : null,
    studioCard(),
    helpersCard(),
    lawCard(),
    secondary ? null : circlesCard(),
    pro ? h("a", { class: "card flat tt-link", href: "/record", "data-link": "" }, h("span", { class: "tt-ico" }, icon("paper")), h("span", null, h("b", null, "Study record"), h("small", { class: "muted", style: { display: "block" } }, `${plural(t.lessons || 0, "lesson")}, ${plural(t.answered || 0, "question")} so far. Print or export for CPD.`)), icon("next")) : null,
    careerCard(car),
    !firstRun ? inviteCard({ compact: true }) : null,
  ].filter(Boolean);
  const session = d.nextSession;

  // v1.43 every Home section by its id (public/js/homeLayout.js), so the administrator can hide or move them.
  const SECTION = {
    deen: () => faithCard() || deenCard(),
    modules: () => moduleCards(), // v1.34 pages an administrator built for the Dashboard
    examKit: () => (firstRun ? null : examKitCard(exam)),
    checkIn: () => (firstRun ? null : checkInCard(d)),
    chips: () => chips,
    actions: () => actions,
    install: () => installBanner(),
    nudges: () => [
      !p.role ? h("a", { class: "notice info small role-nudge", href: "/welcome?edit=1", "data-link": "" }, icon("target"), h("span", null, h("b", null, "Make it fit you. "), `Tell ${who} whether you're in secondary school, university, a polytechnic or college, or working.`), icon("next")) : null,
      p.role && state.config.features?.knowMe !== false && (state.user.knowMe || 0) < 5 ? h("a", { class: "notice info small role-nudge", href: "/know-me", "data-link": "" }, icon("heart"), h("span", null, h("b", null, `Let ${who} get to know you. `), "Three minutes of chat about how you learn, and every lesson and answer fits you better."), icon("next")) : null],
    school: () => (secondary ? schoolStrip(sch) : null),
    plan: () => planBox,
    brief: () => briefCard,
    growth: () => growthCard(growth),
    note: () => note,
    focus: () => focus,
    courses: () => courseRow,
    session: () => (!firstRun ? h("a", { class: "db-session", href: "/timetable", "data-link": "" }, h("span", { class: "db-chip-ico" }, icon("calendar")),
      h("span", { class: "grow" }, session ? [h("b", null, `Next session · ${DAYS[session.day]} ${session.start}`), h("small", null, session.course || (session.inMinutes < 60 ? `In ${session.inMinutes} min` : "Your study timetable"))]
        : [h("b", null, "Plan your week"), h("small", null, `${who} can build a study timetable for you`)]), icon("next")) : null),
    more: () => (more.length ? h("details", { class: "db-explore" },
      h("summary", null, h("span", { class: "db-chip-ico" }, icon("sparkle")), h("span", { class: "grow" }, h("b", null, "More for you"), h("small", null, ["Career tools", f.helpers !== false && p.role ? `${who} Helpers` : null, f.law !== false ? `${who} Law` : null, pro && car?.suggestions?.length ? "certifications" : null, "invites"].filter(Boolean).join(", "))), h("i", { class: "fold-caret", "aria-hidden": "true" })),
      h("div", { class: "db-explore-body" }, ...more)) : null),
  };
  const homeSections = () => {
    const { order, off } = homeFor(state.config.homeLayout, learnerType());
    return order.filter((id) => !off.includes(id)).flatMap((id) => { try { return [SECTION[id]?.()].flat(); } catch (e) { console.warn("[dashboard]", id, e); return []; } }).filter(Boolean);
  };

  main.className = "main dashboard" + (pro ? " wide" : "");
  main.replaceChildren(
    h("h1", { class: "sr-only" }, "Dashboard"),
    ...topNotes(d),
    hero,
    building ? h("a", { class: "notice info small building-note", href: `/pack/${building.id}/add`, "data-link": "" }, h("i", { class: "boot-mark small" }), h("span", null, h("b", null, `${who} is still writing “${building.title}”. `), "Lessons that are ready can be started now."), icon("next")) : null,
    firstRun && secondary && sch ? schoolStart(sch) : null,
    firstRun && !(secondary && sch) ? (pro
      ? h("div", { class: "card empty" }, icon("upload"), h("h3", null, "Add your first study text"),
          h("p", { class: "muted" }, `Upload the study text, manual or notes for ${p.certification || p.programme || "what you're studying"}. You get lessons at your level, exam-style questions and past-paper practice.`),
          h("a", { class: "btn big", href: "/new", "data-link": "" }, icon("upload"), "Upload study material"), catalogueLink())
      : firstCourse(d)) : null,
    // v1.43 the rest in the order the administrator chose for this learner type (Administration → Home screen).
    ...homeSections(),
    productOf(state.config.company, { cls: "home-by", size: 128 }), // v2.43 on the home page, phones and computers
  );
}
/**
 * v1.23 My Deen on the Dashboard: the next prayer and the azkar for this time of day, worked out on the phone from the
 * settings My Deen saved (or an invitation to set it up). For learners who chose Islam or Personal.
 */
function deenCard() {
  if (state.config.features?.myDeen === false || !seesIslamic(state.user.profile)) return null;
  const main = h("a", { class: "db-deen-main", href: "/deen", "data-link": "" }, h("span", { class: "db-deen-ico" }, icon("crescent")),
    h("span", { class: "grow" }, h("small", null, "My Deen"), h("b", null, "Prayer times, azkar and the Qur'an"), h("span", null, `Set it up in a minute: ${state.config.assistantName} reminds you of your azkar and tells you what to recite.`)), icon("next"));
  const el = h("div", { class: "db-deen" }, main);
  const wrap = h("div", { class: "db-deen-wrap" }, el);
  import("./deen.js").then((m) => {
    const x = m.dashboardDeen();
    if (!x) return;
    const names = { fajr: "Fajr", sunrise: "Sunrise", dhuhr: "Dhuhr", asr: "Asr", maghrib: "Maghrib", isha: "Isha" };
    const azkar = { morning: "Morning azkar", afternoon: "Afternoon azkar", evening: "Evening azkar", night: "Azkar before sleep" }[x.session];
    main.href = `/deen/azkar/${x.session}`;
    main.replaceChildren(h("span", { class: "db-deen-ico" }, icon("crescent")),
      h("span", { class: "grow" }, h("small", null, `${x.t.hijri.d} ${x.t.hijri.month} · ${names[x.t.next.id]} at ${m.t12(x.d, x.t.next.at)}, ${m.countdownText(x.t.next.inMin)}`),
        h("b", null, azkar), h("span", null, `Tap and ${state.config.assistantName} takes you through it, one at a time.`)));
    el.append(h("a", { class: "db-deen-more", href: "/deen", "data-link": "" }, "My Deen", icon("next")));
    // v1.24: on Friday, Surah al-Kahf until it's read; in Ramadan, the day and iftar.
    const wd = new Date(Date.UTC(x.t.day.y, x.t.day.m - 1, x.t.day.d)).getUTCDay();
    let done = null;
    try { done = localStorage.getItem("kahf-done"); } catch { /* private */ }
    const strip = (href, ic, text) => h("a", { class: "db-deen-strip", href, "data-link": "" }, icon(ic), h("span", null, text), icon("next"));
    const extra = (wd === 5 || (wd === 4 && x.t.nowMin >= x.t.times.maghrib)) && done !== x.t.key ? strip("/deen", "quran", "It's Friday: read Surah al-Kahf, then tell me you've read it.")
      : x.t.hijri.m === 9 ? strip("/deen/ramadan", "lantern", `Ramadan, day ${x.t.hijri.d} · iftar at ${m.t12(x.d, x.t.times.maghrib)}`) : null;
    if (extra) wrap.append(extra);
  }).catch(() => {});
  return wrap;
}
/** v2.92 My Faith on the Dashboard: today's verse. */
function faithCard() {
  if (state.config.features?.myFaith === false || state.user.profile?.religion !== "christianity") return null;
  const small = h("small", null, "My Faith"), text = h("b", null, "Your verse for today"), sub = h("span", null, "The Bible, devotion, prayer and fellowship.");
  api.get("/api/faith", { quiet: true }).then((d) => { small.textContent = `My Faith · ${d.verse.ref}`; text.textContent = d.verse.text; sub.textContent = d.today.devotion ? "You've read today's devotion." : `Today: ${d.devotion.title}`; }).catch(() => {});
  return h("div", { class: "db-deen" }, h("a", { class: "db-deen-main", href: "/faith", "data-link": "" }, h("span", { class: "db-deen-ico" }, icon("cross")), h("span", { class: "grow" }, small, text, sub), icon("next")));
}
/** v1.20: Simrah Law, Nigerian law in plain words. */
function lawCard() {
  if (state.config.features?.law === false) return null;
  return h("a", { class: "card flat tt-link", href: "/law", "data-link": "" }, h("span", { class: "tt-ico" }, icon("scale")),
    h("span", null, h("b", null, `${state.config.assistantName} Law`), h("small", { class: "muted", style: { display: "block" } }, "Your rights, rent, work, business, family and the police: Nigerian law in plain words.")), icon("next"));
}
/** v1.15: Simrah Helpers, for life around study and work. */
function helpersCard() {
  if (!state.user.profile?.role || state.config.features?.helpers === false) return null;
  return h("a", { class: "card flat tt-link", href: "/helpers", "data-link": "" }, h("span", { class: "tt-ico" }, icon("sparkle")),
    h("span", null, h("b", null, "Simrah Helpers"), h("small", { class: "muted", style: { display: "block" } }, "Letters, applications, budget, fitness, life balance and decisions, shaped by your profile.")), icon("next"));
}

/** v1.12: My Path (the studio, renamed in v1.17) for students, whose phone tab bar has no room for it. */
function studioCard() {
  const f = state.config.features || {};
  if (!state.user.profile?.role || (f.futureReady === false && f.career === false)) return null;
  const school = isSecondary();
  return h("a", { class: "card studio-promo" + (school ? " g-school" : " g-campus"), href: "/grow", "data-link": "" },
    h("span", { class: "sp-ico" }, icon(school ? "compass" : "briefcase")),
    h("span", { class: "grow" },
      h("small", null, "Grow"),
      h("b", null, school ? "Discover your future, and learn to use AI well" : "Graduate ready for the AI era"),
      h("span", null, school ? "Career paths, prompt lab, essay and interview coach." : "CV builder, CGPA planner, project helper and interview coach.")),
    icon("next"));
}

/** v1.34 modules an administrator placed on the Dashboard (Administration → Modules). */
function moduleCards() {
  return (state.config?.modules || []).filter((m) => m.place === "home").map((m) => {
    const [a, b] = MODULE_TONES[m.tone] || MODULE_TONES.teal;
    return h("a", { class: "card flat mod-card", href: `/m/${m.slug}`, "data-link": "", style: { "--t1": a, "--t2": b } },
      h("span", { class: "mod-card-ico" }, icon(m.icon)),
      h("span", { class: "grow" }, h("b", null, m.name, m.draft ? h("span", { class: "pill warn" }, "Draft") : null), m.blurb ? h("small", { class: "muted", style: { display: "block" } }, m.blurb) : null),
      icon("next"));
  });
}
