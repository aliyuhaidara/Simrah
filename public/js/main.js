import { setSlogan } from "./poweredBy.js";
import { seesChristian, seesIslamic } from "./profileRules.js";
import { api } from "./api.js";
import { onLookSaved, startLook, wearMode } from "./look.js";
import { avatar, brand, brandMark, closeTopLayer, confirmDialog, h, icon, scene, productOf, skeleton, stopSpeaking, toast } from "./ui.js";
import { placeCompanion, resetCompanion } from "./companion.js";
import { claimDevice, clearOffline, flush, online, pending, syncCourses } from "./offline.js";
import { sendAll, turned, waiting as unsent } from "./outbox.js"; // v3.4 changes made with no internet
import "./install.js";
import "./oneAudio.js";
import { installMailOffer } from "./mailOffer.js";
import { setNaturalVoice } from "./voice.js";
import { setHearing } from "./listen.js";
import { closeDock, dock, PATH_NAME, sideNav } from "./dock.js";
import { environmentOf } from "./shellEnv.js";
import { DESK_NAME, superAdmin } from "./navroles.js";
import { sectionTabs } from "./sections.js";
import { applyViewAs, devBanner } from "./devbar.js";
import { lowData, startDataMeter } from "./datameter.js";
import { flushDeen } from "./deenOffline.js";
import { applyCustom, navLabel } from "./custom.js";
import { sellsHere, startNative } from "./native.js";
import { initEffects } from "./effects.js";
import { calm, initCraft } from "./craft.js";
import { initFine, pullToRefresh } from "./fine.js"; // v3.6
import { appAllowed, featureHubButton, guardPath, currentEnv } from "./featureHub.js";
import { appForPath, SIMRAH_APPS } from "./simrahFeatures.js";
import { switchFor } from "./appSwitches.js";
import { headerMark } from "./portrait.js";

export const state = { config: null, user: null, dueBadge: 0, unread: 0 };
/** secondary | university | tertiary | professional | both ("student" from earlier versions reads as university). */
installMailOffer(); // v2.53 "Send to my email" on every download
export const learnerType = () => { const r = state.user?.profile?.role; return r === "student" ? "university" : r || ""; };
/** Working learners (professionals, and people working while they study) get the more grown-up workspace. */
export const isPro = () => ["professional", "both"].includes(learnerType());
export const isSecondary = () => learnerType() === "secondary";

const routes = [
  ["/login", () => import("./views/auth.js?v=3.8.0").then((m) => m.login), { public: true, noCompanion: true }],
  ["/join", () => import("./views/auth.js?v=3.8.0").then((m) => m.join), { public: true, noCompanion: true }],
  // v2.69 Research and Business have their own sign-in and sign-up links (and link preview cards)
  ["/research/join", () => import("./views/auth.js?v=3.8.0").then((m) => (ctx) => m.join({ ...ctx, env: "research" })), { public: true, noCompanion: true }],
  ["/research/login", () => import("./views/auth.js?v=3.8.0").then((m) => (ctx) => m.login({ ...ctx, env: "research" })), { public: true, noCompanion: true }],
  ["/business/join", () => import("./views/auth.js?v=3.8.0").then((m) => (ctx) => m.join({ ...ctx, env: "business" })), { public: true, noCompanion: true }],
  ["/business/login", () => import("./views/auth.js?v=3.8.0").then((m) => (ctx) => m.login({ ...ctx, env: "business" })), { public: true, noCompanion: true }],
  ["/organization-login", () => import("./views/auth.js?v=3.8.0").then((m) => m.login), { public: true, noCompanion: true }], // v2.37
  ["/forgot", () => import("./views/resetPassword.js").then((m) => m.forgot), { public: true, noCompanion: true }],
  ["/reset/:token", () => import("./views/resetPassword.js").then((m) => m.resetPassword), { public: true, noCompanion: true }],
  ["/welcome", () => import("./views/welcome.js").then((m) => m.welcome), { tab: "me", bare: true }],
  // v2.39 Simrah Chat inside Research and Business, with their own tools
  ["/research/chat", () => import("./views/chat.js").then((m) => (ctx) => m.chat({ ...ctx, envOverride: "research" })), { tab: "research", noCompanion: true }],
  ["/business/chat", () => import("./views/chat.js").then((m) => (ctx) => m.chat({ ...ctx, envOverride: "business" })), { tab: "business", noCompanion: true }],
  ["/research", () => import("./views/researchShell.js").then((m) => m.inResearch("home")), { tab: "research", noCompanion: true, bare: true }],
  ["/research/more", () => import("./views/researchShell.js").then((m) => m.inResearch("more")), { tab: "research", noCompanion: true, bare: true }],
  ["/research/me", () => import("./views/researchShell.js").then((m) => m.inResearch("me")), { tab: "research", noCompanion: true, bare: true, any: true }],
  ["/research/setup", () => import("./views/researchShell.js").then((m) => m.inResearch("setup")), { tab: "research", noCompanion: true, any: true, bare: true }],
  ["/research/projects", () => import("./views/researchShell.js").then((m) => m.inResearch("projects")), { tab: "research", noCompanion: true, bare: true }],
  ["/research/lab", () => import("./views/researchShell.js").then((m) => m.inResearch("lab")), { tab: "research", noCompanion: true, bare: true }],
  ["/research/simgrab", () => import("./views/researchShell.js").then((m) => m.inResearch("simgrab")), { tab: "research", noCompanion: true, bare: true }],
  ["/research/apps", () => import("./views/researchShell.js").then((m) => m.inResearch("apps")), { tab: "research", noCompanion: true, bare: true }],
  ["/research/p/:id", () => import("./views/researchShell.js").then((m) => m.inResearch("project")), { tab: "research", noCompanion: true, bare: true }],
  ["/research/p/:id/:tab", () => import("./views/researchShell.js").then((m) => m.inResearch("project")), { tab: "research", noCompanion: true, bare: true }],
  ["/research/discover", () => import("./views/researchShell.js").then((m) => m.inResearch("discover")), { tab: "research", noCompanion: true, bare: true }],
  ["/research/gaps", () => import("./views/researchShell.js").then((m) => m.inResearch("gaps")), { tab: "research", noCompanion: true, bare: true }],
  ["/research/journey", () => import("./views/researchShell.js").then((m) => m.inResearch("journey")), { tab: "research", noCompanion: true, bare: true }],
  ["/research/resources", () => import("./views/researchShell.js").then((m) => m.inResearch("resources")), { tab: "research", noCompanion: true, bare: true }],
  ["/research/plans", () => import("./views/researchShell.js").then((m) => m.inResearch("plans")), { tab: "research", noCompanion: true, bare: true, any: true }],
  ["/research/critique", () => import("./views/researchShell.js").then((m) => m.inResearch("critique")), { tab: "research", noCompanion: true, bare: true }],
  ["/research/humanize", () => import("./views/researchShell.js").then((m) => m.inResearch("humanize")), { tab: "research", noCompanion: true, bare: true }],
  ["/research/plagiarism", () => import("./views/researchShell.js").then((m) => m.inResearch("plagiarism")), { tab: "research", noCompanion: true, bare: true }],
  ["/business", () => import("./views/business.js").then((m) => m.business), { tab: "business", bare: true, noCompanion: true }],
  ["/business/:page", () => import("./views/business.js").then((m) => m.business), { tab: "business", bare: true, noCompanion: true }],
  ["/guide", () => import("./guide.js").then((m) => m.guidePage), { public: true, any: true, tab: "me" }],
  ["/android", () => import("./views/landing.js").then((m) => m.androidPage), { public: true, any: true, tab: "me" }],
  ["/install", () => import("./views/landing.js").then((m) => m.installPage), { public: true, any: true, tab: "me" }],
  ["/plans", () => import("./views/plans.js").then((m) => m.plans), { public: true, tab: "me", any: true }],
  ["/billing/return", () => import("./views/plans.js").then((m) => m.billingReturn), { tab: "me", noCompanion: true }],
  ["/inbox", () => import("./views/inbox.js").then((m) => m.inbox), { tab: "me" }],
  // Achievements were taken out in 1.5; an old link lands on Progress.
  ["/achievements", async () => () => go("/progress", { replace: true }), { tab: "records" }],
  ["/school", () => import("./views/school.js").then((m) => m.school), { tab: "school" }],
  ["/ijmb", () => import("./views/school.js").then((m) => m.ijmbPage), { tab: "ijmb" }],
  ["/school/exam/:id", () => import("./views/school.js").then((m) => m.examPage), { tab: "school" }],
  ["/school/practicals", () => import("./views/school.js").then((m) => m.practicalLabsPage), { tab: "school" }],
  ["/school/:id", () => import("./views/school.js").then((m) => m.subjectPage), { tab: "school" }],
  // v2.50 My Path is retired. Old links land on the page that now holds that part.
  ["/career", async () => ({ query }) => go(({ certs: "/certs", jobs: "/jobs", cv: "/cv", cgpa: "/cgpa", toolkit: "/toolkit", plan: "/ai-proof", skills: "/ai-skills", brief: "/brief", route: "/goal" })[query?.get?.("tab")] || "/grow", { replace: true }), { tab: "grow" }],
  ["/toolkit", () => import("./views/career.js").then((m) => m.careerPage("toolkit", "Career toolkit")), { tab: "grow" }],
  ["/cgpa", () => import("./views/career.js").then((m) => m.careerPage("cgpa", "CGPA planner")), { tab: "grow" }],
  ["/jobs", () => import("./views/career.js").then((m) => m.careerPage("jobs", "Jobs and internships")), { tab: "grow" }],
  ["/ai-proof", () => import("./views/career.js").then((m) => m.careerPage("plan", "AI-proof plan")), { tab: "grow" }],
  ["/ai-skills", () => import("./views/career.js").then((m) => m.careerPage("skills", "AI-smart lessons")), { tab: "grow" }],
  ["/certs", () => import("./views/career.js").then((m) => m.careerPage("certs", "Certifications for you")), { tab: "grow" }],
  ["/goal", () => import("./views/career.js").then((m) => m.careerPage("route", "My goal")), { tab: "grow" }],
  ["/brief", () => import("./views/career.js").then((m) => m.careerPage("brief", "Daily AI brief")), { tab: "grow" }],
  ["/player", () => import("./views/player.js").then((m) => m.player), { tab: "library" }], // v2.51 Simrah Player
  ["/open", () => import("./views/openDoc.js").then((m) => m.openDoc), { tab: "library" }], // v2.51 the document reader
  ["/skill-hub", () => import("./views/skillHub.js").then((m) => m.skillHub), { tab: "grow" }],
  ["/home", () => import("./views/homeHub.js").then((m) => m.homeHub), { tab: "home" }], // v2.53 one home for each kind of person
  ["/grow", async () => async () => go("/home", { replace: true }), { tab: "home" }], // Grow became Home
  ["/growth", () => import("./views/buildlab.js").then((m) => m.buildLab), { tab: "buildlab" }],
  // v2.22 Studio: Coding, Image and Video generation in their own place (they left Build Lab). The tools keep their routes.
  ["/simrah", () => import("./views/studio.js").then((m) => m.studio), { tab: "studio" }], // v2.24 Studio became "Simrah"
  ["/studio", () => import("./views/studio.js").then((m) => m.studio), { tab: "studio" }],
  ["/creator", () => import("./views/creatorTools.js").then((m) => m.creatorWorkspace), { tab: "studio" }],
  ["/automations", () => import("./views/creatorTools.js").then((m) => m.automations), { tab: "apps" }],
  ["/simgrab", () => import("./views/creatorTools.js").then((m) => m.simgrab), { tab: "apps", noCompanion: true }],
  ["/simbrowse", () => import("./views/simBrowse.js").then((m) => m.simBrowse), { tab: "apps", noCompanion: true }],
  ["/simfiles", () => import("./views/creatorTools.js").then((m) => m.simfiles), { tab: "apps", noCompanion: true }],
  ["/studio/video", () => import("./views/studio.js").then((m) => m.studioVideo), { tab: "studio", noCompanion: true }],
  ["/studio/code", async () => () => go("/code-studio", { replace: true }), { tab: "studio" }],
  ["/studio/image", async () => () => go("/image-studio", { replace: true }), { tab: "studio" }],
  ["/code-studio", () => Promise.all([import("./views/codeStudio.js"), import("./views/studio.js")]).then(([m, s]) => withStudioNav(m.codeStudio, s, "code")), { tab: "studio" }],
  ["/image-studio", () => Promise.all([import("./views/imageStudio.js"), import("./views/studio.js")]).then(([m, s]) => withStudioNav(m.imageStudio, s, "image")), { tab: "studio" }],
  ["/p/:code", () => import("./views/trainingProgram.js?v=2.17.0").then((m) => m.trainingProgram), { tab: "organization" }],
  ["/program/:code", () => import("./views/trainingProgram.js?v=2.17.0").then((m) => m.trainingProgram), { tab: "organization" }],
  ["/p/:code/services", () => import("./views/organizationServices.js?v=2.17.0").then((m) => m.organizationServices), { tab: "services", noCompanion: true }],
  ["/o/:code", () => import("./views/organizationPortal.js?v=2.17.0").then((m) => m.organizationPortal), { tab: "me", any: true, public: true, bare: true, noCompanion: true }],
  ["/o/:code/:tab", () => import("./views/organizationPortal.js?v=2.17.0").then((m) => m.organizationPortal), { tab: "me", any: true, public: true, bare: true, noCompanion: true }],
  ["/organization/:code", () => import("./views/organizationPortal.js?v=2.17.0").then((m) => m.organizationPortal), { tab: "me", any: true, public: true, bare: true, noCompanion: true }],
  ["/promotion", () => import("./views/promotion.js").then((m) => m.promotion), { tab: "career" }],
  ["/promotion/mock/:id", () => import("./views/promotion.js").then((m) => m.promotionMock), { tab: "career", focus: true }],
  ["/privacy", () => import("./views/privacy.js").then((m) => m.privacy), { tab: "me", any: true, public: true }],
  ["/support", () => import("./views/support.js").then((m) => m.support), { tab: "me", any: true, public: true }],
  ["/admin/support", () => import("./views/support.js").then((m) => m.adminSupport), { tab: "me", noCompanion: true }],
  // v3.0 the old dashboard is no longer a home page. "/" is Simrah AI or Home; a student's plan for the day is at /study.
  ["/", () => import("./views/homeHub.js").then((m) => m.homeHub), { tab: "home" }],
  ["/study", () => import("./views/today.js").then((m) => m.studyPlan), { tab: "home" }],
  ["/dashboard", () => import("./views/dashboard.js?v=3.12.2").then((m) => m.dashboard), { tab: "home" }], // v3.12.2 learner dashboard
  ["/portfolio", () => import("./views/portfolio.js?v=3.12.2").then((m) => m.portfolio), { tab: "home" }], // v3.12.2 learner portfolios
  // v2.36 Simrah Chat (the all-in-one chat), the Apps launcher and the one-screen Start.
  ["/chat", () => import("./views/chat.js").then((m) => m.chat), { tab: "chat", noCompanion: true, any: true }],
  ["/chat/:id", () => import("./views/chat.js").then((m) => m.chat), { tab: "chat", noCompanion: true, any: true }],
  // v3.16 Projects workspace: multiple persistent conversations, shared Project Library, tasks, activity and agents.
  ["/projects", () => import("./views/projects.js").then((m) => m.projects), { tab: "chat", noCompanion: true, any: true }],
  ["/projects/:id", () => import("./views/projects.js").then((m) => m.projects), { tab: "chat", noCompanion: true, any: true }],
  ["/projects/:id/:tab", () => import("./views/projects.js").then((m) => m.projects), { tab: "chat", noCompanion: true, any: true }],
  ["/apps", () => import("./views/apps.js").then((m) => m.apps), { tab: "apps", any: true }],
  ["/admin/agent", () => import("./views/adminAgent.js").then((m) => m.adminAgent), { tab: "me", noCompanion: true }],
  ["/admin/chat", () => import("./views/adminChat.js").then((m) => m.adminChat), { tab: "me", noCompanion: true }],
  ["/admin/work", () => import("./views/adminWork.js").then((m) => m.adminWork), { tab: "me", noCompanion: true }],
  ["/admin/architecture", () => import("./views/adminArchitecture.js").then((m) => m.adminArchitecture), { tab: "me", noCompanion: true }], // v3.16 Super Admin architecture control centre
  ["/admin/coding", () => import("./views/adminCoding.js").then((m) => m.adminCoding), { tab: "me", noCompanion: true }], // coding agent management
  ["/admin/next", () => import("./views/adminNext.js").then((m) => m.adminNext), { tab: "me", noCompanion: true }], // v2.64
  ["/admin/winback", () => import("./views/adminWinback.js").then((m) => m.adminWinback), { tab: "me", noCompanion: true }], // v2.90.4 come-back emails
  ["/admin/alerts", () => import("./views/adminAlerts.js").then((m) => m.adminAlerts), { tab: "me", noCompanion: true }], // v3.4
  ["/admin/alerts/:id", () => import("./views/adminAlerts.js").then((m) => m.adminAlert), { tab: "me", noCompanion: true }],
  ["/admin/mind", () => import("./views/adminMind.js").then((m) => m.adminMind), { tab: "me", noCompanion: true }], // v3.4 what Simrah knows and learns
  ["/admin/storage", () => import("./views/adminStorage.js").then((m) => m.adminStorage), { tab: "me", noCompanion: true }], // v3.4
  ["/admin/link-card", () => import("./views/adminLinkCard.js").then((m) => m.adminLinkCard), { tab: "me", noCompanion: true }], // v3.4
  ["/admin/emails", () => import("./views/adminEmails.js").then((m) => m.adminEmails), { tab: "me", noCompanion: true }], // v2.98
  ["/emails", () => import("./views/myEmails.js").then((m) => m.myEmails), { tab: "me" }], // v2.98
  ["/admin/passes", () => import("./views/adminPasses.js").then((m) => m.adminPasses), { tab: "me", noCompanion: true }], // v2.97
  ["/admin/wallet", () => import("./views/adminWallet.js").then((m) => m.adminWallet), { tab: "me", noCompanion: true }], // v2.81
  ["/admin/chats", () => import("./views/adminChats.js").then((m) => m.adminChats), { tab: "me", noCompanion: true }], // v2.81
  ["/admin/ai-live", () => import("./views/adminAiLive.js").then((m) => m.adminAiLive), { tab: "me", noCompanion: true }],
  ["/admin/signin", () => import("./views/adminSignin.js").then((m) => m.adminSignin), { tab: "me", noCompanion: true }],
  ["/start", () => import("./views/start.js").then((m) => m.start), { tab: "me", bare: true, any: true, noCompanion: true }],
  ["/library/encyclopedia", () => import("./views/encyclopedia.js").then((m) => m.encyclopedia), { tab: "encyclopedia" }],
  ["/library/news", () => import("./views/news.js").then((m) => m.news), { tab: "news" }],
  ["/library/books", () => import("./views/readerLibrary.js").then((m) => m.libraryBooksPage), { tab: "reads" }],
  ["/library/books/:id", () => import("./views/readerLibrary.js").then((m) => m.libraryTextBookPage), { tab: "reads" }],
  ["/library", () => import("./views/library.js").then((m) => m.library), { tab: "library" }],
  ["/health", () => import("./views/healthDesk.js").then((m) => m.healthDesk), { tab: "health" }],
  ["/medical-desk", () => import("./views/healthDesk.js").then((m) => m.healthDesk), { tab: "health" }],
  ["/cv", () => import("./views/cvStudio.js").then((m) => m.cvStudio), { tab: "me" }],
  ["/cv/:id", () => import("./views/cvStudio.js").then((m) => m.cvStudio), { tab: "me" }],
  // v3.0 the applications by Haidar IT Solutions (public/suite/), each with its own bar
  ["/insight", () => import("./views/suites.js").then((m) => m.suite), { tab: "apps", bare: true, noCompanion: true }],
  ["/audit", () => import("./views/suites.js").then((m) => m.suite), { tab: "apps", bare: true, noCompanion: true }],
  ["/audit/:page", () => import("./views/suites.js").then((m) => m.suite), { tab: "apps", bare: true, noCompanion: true }],
  ["/simcut", () => import("./views/simcut.js").then((m) => m.simcut), { tab: "apps", noCompanion: true }], // v3.5
  ["/simcut/edit/:id", () => import("./views/simcut.js").then((m) => m.simcut), { tab: "apps", bare: true, noCompanion: true }],
  ["/office", () => import("./views/suites.js").then((m) => m.suite), { tab: "apps", bare: true, noCompanion: true }], // v3.4
  ["/office/:page", () => import("./views/suites.js").then((m) => m.suite), { tab: "apps", bare: true, noCompanion: true }],
  ["/meeting", async () => () => location.replace(`/suite/meeting.html${location.search}`), { public: true, bare: true, any: true, noCompanion: true }], // v3.4 the server answers /meeting itself; this is for a phone that still holds the page of an older version
  ["/docs", () => import("./views/docs.js").then((m) => m.docs), { tab: "library" }], // v2.34 Simrah Docs
  ["/docs/:id", () => import("./views/docs.js").then((m) => m.docs), { tab: "library" }],
  ["/recall", () => import("./views/recall.js").then((m) => m.recall), { tab: "library" }],
  ["/recall/:id", () => import("./views/recall.js").then((m) => m.recall), { tab: "library" }],
  ["/gizmo", async () => () => go("/recall", { replace: true }), { tab: "library" }], // v2.33 Simrah Gizmo (formerly Recall)
  ["/gizmo/:id", async () => (ctx) => go("/recall/" + ctx.params.id, { replace: true }), { tab: "library" }],
  ["/3d-lab", () => import("./views/3dLab.js").then((m) => m.threeDLab), { tab: "lab3d" }],
  ["/new", () => import("./views/upload.js").then((m) => m.newPack), { tab: "library" }],
  ["/find", () => import("./views/find.js").then((m) => m.find), { tab: "library" }], // v2.42.6 search my phone (MiniSearch)
  ["/find-courses", () => import("./views/findCourses.js").then((m) => m.findCourses), { tab: "library" }], // v1.44
  ["/catalogue", () => import("./views/catalogue.js").then((m) => m.catalogue), { tab: "library" }],
  ["/islamic", async () => () => go("/deen/library", { replace: true }), { tab: "deen" }], // v2.24 one Islamic Library
  ["/islamic/:id", () => import("./views/islamicLibrary.js").then((m) => m.libraryBookPage), { tab: "deen" }],
  // v2.92 My Faith, for Christians
  ["/faith", () => import("./views/faith.js").then((m) => m.faithHub), { tab: "faith" }],
  ["/faith/bible", () => import("./views/faithBible.js").then((m) => m.bibleHome), { tab: "faith" }],
  ["/faith/bible/:book/:ch", () => import("./views/faithBible.js").then((m) => m.bibleReader), { tab: "faith", noCompanion: true }],
  ["/faith/search", () => import("./views/faithBible.js").then((m) => m.bibleSearch), { tab: "faith" }],
  ["/faith/marks", () => import("./views/faithBible.js").then((m) => m.bibleMarks), { tab: "faith" }],
  ["/faith/plans", () => import("./views/faithBible.js").then((m) => m.faithPlans), { tab: "faith" }],
  ["/faith/plans/:id", () => import("./views/faithBible.js").then((m) => m.faithPlan), { tab: "faith" }],
  ["/faith/pray", () => import("./views/faithPray.js").then((m) => m.faithPray), { tab: "faith" }],
  ["/faith/pray/time", () => import("./views/faithPray.js").then((m) => m.prayerTime), { tab: "faith", noCompanion: true }],
  ["/faith/pray/rosary", () => import("./views/faithPray.js").then((m) => m.rosary), { tab: "faith", noCompanion: true }],
  ["/faith/pray/journal", () => import("./views/faithPray.js").then((m) => m.prayerJournal), { tab: "faith" }],
  ["/faith/learn", () => import("./views/faithLearn.js").then((m) => m.faithLearn), { tab: "faith" }],
  ["/faith/learn/:course", () => import("./views/faithLearn.js").then((m) => m.faithCourse), { tab: "faith" }],
  ["/faith/lesson/:id", () => import("./views/faithLearn.js").then((m) => m.faithLesson), { tab: "faith", noCompanion: true }],
  ["/faith/memory", () => import("./views/faithLearn.js").then((m) => m.memoryVerses), { tab: "faith" }],
  ["/faith/people", () => import("./views/faithLearn.js").then((m) => m.biblePeople), { tab: "faith" }],
  ["/faith/timeline", () => import("./views/faithLearn.js").then((m) => m.bibleTimeline), { tab: "faith" }],
  ["/faith/play", () => import("./views/faithPlay.js").then((m) => m.faithPlay), { tab: "faith" }],
  ["/faith/play/:game", () => import("./views/faithPlay.js").then((m) => m.faithGame), { tab: "faith", noCompanion: true }],
  ["/faith/together", () => import("./views/faithTogether.js").then((m) => m.faithTogether), { tab: "faith" }],
  ["/faith/together/:id", () => import("./views/faithTogether.js").then((m) => m.faithGroup), { tab: "faith", noCompanion: true }],
  ["/faith/ask", () => import("./views/faithTools.js").then((m) => m.askFaith), { tab: "faith", noCompanion: true }],
  ["/faith/study", () => import("./views/faithTools.js").then((m) => m.studyMaker), { tab: "faith" }],
  ["/faith/notes", () => import("./views/faithTools.js").then((m) => m.sermonNotes), { tab: "faith" }],
  ["/faith/hymns", () => import("./views/faithTools.js").then((m) => m.hymns), { tab: "faith" }],
  ["/faith/calendar", () => import("./views/faithTools.js").then((m) => m.churchCalendar), { tab: "faith" }],
  ["/faith/giving", () => import("./views/faithTools.js").then((m) => m.giving), { tab: "faith" }],
  ["/faith/settings", () => import("./views/faithTools.js").then((m) => m.faithSettings), { tab: "faith" }],
  // v2.93 Professional Center: certifications, licences, career skills and the career map.
  // v2.96 safety and money between people
  ["/safe", () => import("./views/safe.js").then((m) => m.safe), { tab: "grow", noCompanion: true }],
  ["/safe/see/:key", () => import("./views/safe.js").then((m) => m.safeSee), { public: true, any: true, tab: "grow", noCompanion: true }],
  ["/safe/agree/:token", () => import("./views/safe.js").then((m) => m.safeAgree), { public: true, any: true, tab: "grow", noCompanion: true }],
  ["/scam", () => import("./views/scam.js").then((m) => m.scam), { tab: "grow", noCompanion: true }],
  ["/power", () => import("./views/power.js").then((m) => m.power), { tab: "grow", noCompanion: true }],
  ["/handshake", () => import("./views/handshake.js").then((m) => m.handshake), { tab: "grow", noCompanion: true }],
  ["/handshake/new", () => import("./views/handshake.js").then((m) => m.handshakeNew), { tab: "grow", noCompanion: true }],
  ["/handshake/check/:key", () => import("./views/handshake.js").then((m) => m.handshakeCheck), { public: true, any: true, tab: "grow", noCompanion: true }],
  ["/handshake/:key", () => import("./views/handshake.js").then((m) => m.handshakeOne), { tab: "grow", noCompanion: true }],
  ["/ajo", () => import("./views/ajo.js").then((m) => m.ajo), { tab: "grow", noCompanion: true }],
  ["/ajo/new", () => import("./views/ajo.js").then((m) => m.ajoNew), { tab: "grow", noCompanion: true }],
  ["/ajo/join/:key", () => import("./views/ajo.js").then((m) => m.ajoJoin), { tab: "grow", noCompanion: true }],
  ["/ajo/:id", () => import("./views/ajo.js").then((m) => m.ajoOne), { tab: "grow", noCompanion: true }],
  ["/fieldwork", () => import("./views/fieldwork.js").then((m) => m.fieldwork), { tab: "library" }],
  ["/fieldwork/f/:key", () => import("./views/fieldwork.js").then((m) => m.fieldworkForm), { public: true, noCompanion: true, focus: true }],
  ["/fieldwork/:id", () => import("./views/fieldwork.js").then((m) => m.fieldworkOne), { tab: "library" }],
  ["/logbook", () => import("./views/logbook.js").then((m) => m.logbook), { tab: "library" }],
  ["/classes", () => import("./views/classes.js").then((m) => m.classes), { tab: "library" }],
  ["/recorder", () => import("./views/recorder.js").then((m) => m.recorder), { tab: "library" }],
  ["/payslip", () => import("./views/payslip.js").then((m) => m.payslip), { tab: "career" }],
  ["/pro", () => import("./views/pro.js").then((m) => m.proHub), { tab: "grow" }],
  ["/pro/find", () => import("./views/pro.js").then((m) => m.proFind), { tab: "grow" }],
  ["/pro/c/:id", () => import("./views/pro.js").then((m) => m.proCourse), { tab: "grow" }],
  ["/pro/c/:id/practice", () => import("./views/proLearn.js").then((m) => m.proPractice), { tab: "grow", noCompanion: true }],
  ["/pro/lesson/:id", () => import("./views/proLearn.js").then((m) => m.proLesson), { tab: "grow", noCompanion: true }],
  ["/pro/mock/:id", () => import("./views/proLearn.js").then((m) => m.proMock), { tab: "grow", noCompanion: true }],
  ["/pro/map", () => import("./views/proCareer.js").then((m) => m.proMap), { tab: "grow" }],
  ["/pro/licences", () => import("./views/proCareer.js").then((m) => m.proLicences), { tab: "grow" }],
  ["/admin/pro", () => import("./views/adminPro.js").then((m) => m.adminPro), { tab: "me", noCompanion: true }],
  ["/admin/pro/:id", () => import("./views/adminPro.js").then((m) => m.adminProCourse), { tab: "me", noCompanion: true }],
  ["/admin/faith", () => import("./views/adminFaith.js").then((m) => m.adminFaith), { tab: "me", noCompanion: true }],
  // v1.23 My Deen
  ["/deen", () => import("./views/deenHub.js").then((m) => m.deenHub), { tab: "deen" }],
  // v1.24: Ramadan, Deen Academy, the hadith, Nikah and Usrah, recordings and the developer tools
  ["/deen/ramadan", () => import("./views/deenRamadan.js").then((m) => m.deenRamadan), { tab: "deen" }],
  ["/deen/ramadan/:part", () => import("./views/deenRamadan.js").then((m) => m.deenRamadan), { tab: "deen" }],
  ["/deen/school", () => import("./views/deenCampus.js").then((m) => m.deenSchoolPage), { tab: "deen" }],
  ["/deen/school/enrol", () => import("./views/deenCampus.js").then((m) => m.deenEnrol), { tab: "deen", noCompanion: true }],
  ["/deen/school/welcome", () => import("./views/deenCampus.js").then((m) => m.deenWelcome), { tab: "deen", noCompanion: true }],
  ["/deen/school/year", () => import("./views/deenSchool.js").then((m) => m.deenSchool), { tab: "deen" }],
  ["/deen/school/lesson/:id", () => import("./views/deenSchool.js").then((m) => m.deenLesson), { tab: "deen", noCompanion: true }],
  ["/deen/school/subject/:id", () => import("./views/deenSchool.js").then((m) => m.deenSchoolSubject), { tab: "deen" }],
  ["/deen/school/book/:book/:topic", () => import("./views/deenSchool.js").then((m) => m.deenBookLesson), { tab: "deen", noCompanion: true }],
  ["/deen/school/hadith/:col/:n", () => import("./views/deenSchool.js").then((m) => m.deenHadithLesson), { tab: "deen", noCompanion: true }],
  ["/deen/school/custom/:id", () => import("./views/deenSchool.js").then((m) => m.deenCustomLesson), { tab: "deen", noCompanion: true }], // v1.54
  ["/deen/school/exam/:id", () => import("./views/deenSchool.js").then((m) => m.deenModuleExam), { tab: "deen", noCompanion: true }],
  ["/deen/school/transcript", () => import("./views/deenSchool.js").then((m) => m.deenTranscript), { tab: "deen" }],
  ["/deen/school/mine", () => import("./views/deenCampus.js").then((m) => m.deenSchoolMine), { tab: "deen" }], // v1.57 each school on its own page
  ["/deen/school/nikah", () => import("./views/deenCampus.js").then((m) => m.deenSchoolNikah), { tab: "deen" }],
  ["/deen/school/usrah", () => import("./views/deenCampus.js").then((m) => m.deenSchoolUsrah), { tab: "deen" }],
  ["/deen/school/:track", () => import("./views/deenSchool.js").then((m) => m.deenTrack), { tab: "deen" }],
  ["/deen/knowledge", () => import("./views/deenKnowledge.js").then((m) => m.deenKnowledge), { tab: "deen" }],
  ["/deen/knowledge/lesson/:id", () => import("./views/deenKnowledge.js").then((m) => m.deenKnowledgeLesson), { tab: "deen", noCompanion: true }],
  ["/deen/knowledge/:subject", () => import("./views/deenKnowledge.js").then((m) => m.deenSubject), { tab: "deen" }],
  ["/deen/cycle", () => import("./views/deenCare.js").then((m) => m.deenCycle), { tab: "deen" }],
  ["/deen/qada", () => import("./views/deenCare.js").then((m) => m.deenQada), { tab: "deen" }],
  ["/deen/khatm", () => import("./views/deenCare.js").then((m) => m.deenKhatm), { tab: "deen" }],
  ["/deen/hadith", () => import("./views/deenSchool.js").then((m) => m.deenHadith), { tab: "deen" }],
  // v1.46 Sahih al-Bukhari and Sahih Muslim, complete
  ["/deen/videos", () => import("./views/deenVideos.js").then((m) => m.deenVideos), { tab: "deen" }],
  ["/deen/videos/:id", () => import("./views/deenVideos.js").then((m) => m.deenVideo), { tab: "deen", noCompanion: true }],
  // v2.24 the Islamic Library: its own place in My Deen.
  ["/deen/library", () => import("./views/deenLibrary.js").then((m) => m.deenLibrary), { tab: "deen" }],
  ["/deen/library/topic/:id", () => import("./views/deenLibrary.js").then((m) => m.deenLibraryTopic), { tab: "deen" }],
  ["/deen/library/tafsir/:book", () => import("./views/deenLibrary.js").then((m) => m.deenTafsir), { tab: "deen" }],
  ["/deen/library/tafsir/:book/:n", () => import("./views/deenLibrary.js").then((m) => m.deenTafsirSurah), { tab: "deen", noCompanion: true }],
  ["/deen/library/learn", () => import("./views/islamicEncyclopedia.js").then((m) => m.encyclopediaHome), { tab: "deen" }], // v2.65
  ["/deen/library/learn/:science", () => import("./views/islamicEncyclopedia.js").then((m) => m.encyclopediaScience), { tab: "deen" }],
  ["/deen/library/learn/:science/:entry", () => import("./views/islamicEncyclopedia.js").then((m) => m.encyclopediaEntry), { tab: "deen" }],
  ["/deen/library/glossary", () => import("./views/islamicEncyclopedia.js").then((m) => m.encyclopediaGlossary), { tab: "deen" }],
  ["/deen/library/:shelf", () => import("./views/deenLibrary.js").then((m) => m.deenLibraryShelf), { tab: "deen" }],
  ["/deen/books", () => import("./views/deenBooks.js").then((m) => m.deenBooks), { tab: "deen" }],
  ["/deen/books/:col/h/:ref", () => import("./views/deenBooks.js").then((m) => m.deenBookHadith), { tab: "deen" }],
  ["/deen/books/:col/:n", () => import("./views/deenBooks.js").then((m) => m.deenBookChapter), { tab: "deen" }],
  ["/deen/books/:col", () => import("./views/deenBooks.js").then((m) => m.deenCollection), { tab: "deen" }],
  ["/deen/together", () => import("./views/deenTogether.js").then((m) => m.deenTogether), { tab: "deen" }],
  ["/deen/together/join/:code", () => import("./views/deenTogether.js").then((m) => m.deenTogetherJoin), { tab: "deen" }],
  ["/deen/together/:id/lesson/:lesson", () => import("./views/deenTogether.js").then((m) => m.deenCircleLesson), { tab: "deen", noCompanion: true }],
  ["/deen/together/:id/subject/:sid", () => import("./views/deenTogether.js").then((m) => m.deenCircleSubject), { tab: "deen" }],
  ["/deen/together/:id", () => import("./views/deenTogether.js").then((m) => m.deenCircle), { tab: "deen", noCompanion: true }],
  ["/admin/deen/audio", () => import("./views/adminDeenAudio.js").then((m) => m.adminDeenAudio), { tab: "me", noCompanion: true }],
  ["/admin/library", () => import("./views/islamicLibrary.js").then((m) => m.adminLibrary), { tab: "me", noCompanion: true }],
  // Keep one Library home, with nested routes for its specialist admin tools. Original URLs below remain valid.
  ["/admin/library/islamic-books", () => import("./views/adminBooks.js").then((m) => m.adminBooks), { tab: "me", noCompanion: true }],
  ["/admin/library/deen-subjects", () => import("./views/adminVideos.js").then((m) => m.adminDeenSubjects), { tab: "me", noCompanion: true }],
  ["/admin/library/school-subjects", () => import("./views/adminSchool.js?v=1.78.0").then((m) => m.adminSchool), { tab: "me", noCompanion: true }],
  ["/admin/library/school-papers", () => import("./views/adminSchoolPapers.js?v=1.78.0").then((m) => m.adminSchoolPapers), { tab: "me", noCompanion: true }],
  ["/admin/library/university-courses", () => import("./views/adminUni.js").then((m) => m.adminUni), { tab: "me", noCompanion: true }],
  ["/admin/library/law", () => import("./views/adminLaw.js").then((m) => m.adminLaw), { tab: "me", noCompanion: true }],
  ["/admin/library/shared-courses", () => import("./views/adminCatalogue.js").then((m) => m.adminCatalogue), { tab: "me", noCompanion: true }],
  ["/admin/library/build-ahead", () => import("./views/adminBuildAhead.js").then((m) => m.adminBuildAhead), { tab: "me", noCompanion: true }],
  ["/admin/training-programs", () => import("./views/adminTrainingPrograms.js?v=2.17.0").then((m) => m.adminTrainingPrograms), { tab: "me", noCompanion: true }],
  ["/admin/library/videos", () => import("./views/adminVideos.js").then((m) => m.adminVideos), { tab: "me", noCompanion: true }],
  ["/admin/library/books-and-reading", async () => async () => go("/admin/library?tab=books", { replace: true }), { tab: "me" }],
  ["/admin/library/courses", async () => async () => go("/admin/library?tab=courses", { replace: true }), { tab: "me" }],
  ["/admin/library/deen-books", async () => async () => go("/admin/library?tab=islamic", { replace: true }), { tab: "me" }],
  ["/admin/deen/videos", async () => () => go("/admin/library/videos?scope=deen", { replace: true }), { tab: "me" }], // v1.54 one Videos page for every part
  ["/admin/videos", () => import("./views/adminVideos.js").then((m) => m.adminVideos), { tab: "me", noCompanion: true }],
  ["/admin/deen/subjects", () => import("./views/adminVideos.js").then((m) => m.adminDeenSubjects), { tab: "me", noCompanion: true }],
  ["/videos/:id", () => import("./views/videos.js").then((m) => m.videoPage), { tab: "home" }],
  ["/admin/dev", () => import("./views/adminDev.js").then((m) => m.adminDev), { tab: "me", noCompanion: true }],
  ["/admin/requests", () => import("./views/adminRequests.js").then((m) => m.adminRequests), { tab: "me", noCompanion: true }],
  ["/admin/business", () => import("./views/adminBusiness.js").then((m) => m.adminBusiness), { tab: "me", noCompanion: true }],
  ["/deen/settings", () => import("./views/deen.js").then((m) => m.deenSettings), { tab: "deen" }],
  ["/deen/calendar", () => import("./views/deen.js").then((m) => m.deenCalendar), { tab: "deen" }],
  ["/deen/fasting", () => import("./views/deen.js").then((m) => m.deenFasting), { tab: "deen" }],
  ["/deen/learn", () => import("./views/deen.js").then((m) => m.deenLearn), { tab: "deen" }],
  ["/deen/names", () => import("./views/deen.js").then((m) => m.deenNames), { tab: "deen" }],
  ["/deen/azkar/:id", () => import("./views/deenAzkar.js").then((m) => m.deenAzkar), { tab: "deen", noCompanion: true }],
  ["/deen/duas", () => import("./views/deenAzkar.js").then((m) => m.deenDuas), { tab: "deen" }],
  ["/deen/tasbih", () => import("./views/deenAzkar.js").then((m) => m.deenTasbih), { tab: "deen", noCompanion: true }],
  ["/deen/quran", () => import("./views/deenQuran.js").then((m) => m.deenQuran), { tab: "deen" }],
  ["/deen/quran/:n", () => import("./views/deenQuran.js").then((m) => m.deenSurah), { tab: "deen", noCompanion: true }],
  ["/deen/qibla", () => import("./views/deenTools.js").then((m) => m.deenQibla), { tab: "deen", noCompanion: true }],
  ["/deen/zakat", () => import("./views/deenTools.js").then((m) => m.deenZakat), { tab: "deen" }],
  ["/deen/ask", () => import("./views/deenTools.js").then((m) => m.deenAsk), { tab: "deen", noCompanion: true }],
  ["/admin/deen", () => import("./views/adminDeen.js").then((m) => m.adminDeen), { tab: "me", noCompanion: true }],
  ["/catalogue/:id", () => import("./views/catalogue.js").then((m) => m.catalogueCourse), { tab: "library" }],
  ["/calculator", () => import("./views/tools.js").then((m) => m.calculator), { tab: "solve", noCompanion: true }],
  ["/saved-questions", () => import("./views/tools.js").then((m) => m.savedQuestionsPage), { tab: "records" }],
  ["/solve", () => import("./views/solve.js").then((m) => m.solve), { tab: "solve", noCompanion: true }],
  ["/solve/:id", () => import("./views/solve.js").then((m) => m.solved), { tab: "solve", noCompanion: true }],
  ["/guardian", () => import("./views/connect.js").then((m) => m.guardian), { tab: "me", noCompanion: true }],
  ["/future", async () => () => go("/ai-proof", { replace: true }), { tab: "grow" }],
  ["/future/lesson/:topic/:n", () => import("./views/future.js").then((m) => m.futureLesson), { tab: "grow" }],
  ["/circles", () => import("./views/circles.js").then((m) => m.circles), { tab: "home", noCompanion: true }],
  ["/circles/c/:id", () => import("./views/circles.js").then((m) => m.circle), { tab: "home", noCompanion: true }],
  ["/circles/post/:id", () => import("./views/circles.js").then((m) => m.circlePost), { tab: "home", noCompanion: true }],
  ["/admin/community", () => import("./views/adminCommunity.js").then((m) => m.adminCommunity), { tab: "me", noCompanion: true }],
  ["/mark", () => import("./views/mark.js").then((m) => m.mark), { tab: "solve", noCompanion: true }],
  ["/mark/:id", () => import("./views/mark.js").then((m) => m.marked), { tab: "solve", noCompanion: true }],
  ["/pack/:id", () => import("./views/pack.js").then((m) => m.pack), { tab: "library" }],
  ["/pack/:id/add", () => import("./views/upload.js").then((m) => m.addFiles), { tab: "library" }],
  ["/pack/:id/past", () => import("./views/past.js").then((m) => m.past), { tab: "library" }],
  ["/pack/:id/tutor", () => import("./views/tutor.js").then((m) => m.tutor), { tab: "library", noCompanion: true }],
  ["/topic/:id", () => import("./views/topic.js").then((m) => m.topic), { tab: "library" }],
  ["/topic/:id/watch", () => import("./views/watch.js").then((m) => m.watch), { tab: "library", focus: true }],
  ["/pack/:id/exam", () => import("./views/book.js").then((m) => m.certExam), { tab: "library", focus: true }],
  ["/cert/:id", () => import("./views/book.js").then((m) => m.certPage), { public: true, any: true, tab: "me", noCompanion: true }],
  ["/admin/certificates", () => import("./views/adminCertificates.js").then((m) => m.adminCertificates), { tab: "me", noCompanion: true }],
  ["/admin/books", async () => async () => go("/admin/library/islamic-books", { replace: true }), { tab: "me" }], // v2.66 one place: the Library
  ["/pack/:id/summary", () => import("./views/summary.js").then((m) => m.summary), { tab: "library" }],
  ["/pack/:id/viva", () => import("./views/viva.js").then((m) => m.viva), { tab: "library", focus: true }],
  ["/pack/:id/map", () => import("./views/brainmap.js").then((m) => m.brainMap), { tab: "library" }],
  ["/mistakes", () => import("./views/mistakes.js").then((m) => m.mistakes), { tab: "records" }],
  ["/focus", () => import("./views/focus.js").then((m) => m.focus), { tab: "focus", noCompanion: true }],
  ["/methods", () => import("./views/methods.js").then((m) => m.methods), { tab: "focus", noCompanion: true }],
  ["/exam-kit", () => import("./views/examKit.js").then((m) => m.examKit), { tab: "library" }],
  ["/helpers", () => import("./views/helpers.js").then((m) => m.helpers), { tab: "helpers" }],
  ["/law", () => import("./views/law.js").then((m) => m.law), { tab: "law", noCompanion: true }],
  ["/translate/learn", () => import("./views/learnLanguage.js").then((m) => m.learnLanguage), { tab: "identify", noCompanion: true }], // v2.91
  ["/translate", () => import("./views/translate.js").then((m) => m.translate), { tab: "identify", noCompanion: true }],
  ["/games", () => import("./views/games.js").then((m) => m.gamesHub), { tab: "games", noCompanion: true }],
  ["/games/play/:id", () => import("./views/games.js").then((m) => m.gamesPlay), { tab: "games", noCompanion: true }],
  ["/games/challenges", () => import("./views/games.js").then((m) => m.gamesChallenges), { tab: "games", noCompanion: true }],
  ["/games/challenge/:code", () => import("./views/games.js").then((m) => m.gamesChallenge), { tab: "games", noCompanion: true }],
  ["/games/live", () => import("./views/games.js").then((m) => m.gamesLive), { tab: "games", noCompanion: true }],
  ["/games/live/:code", () => import("./views/games.js").then((m) => m.gamesRoom), { tab: "games", noCompanion: true }],
  ["/identify", () => import("./views/identify.js").then((m) => m.identifyHome), { tab: "identify", noCompanion: true }],
  ["/identify/finds", () => import("./views/identify.js").then((m) => m.identifyFinds), { tab: "identify", noCompanion: true }],
  ["/identify/find/:id", () => import("./views/identify.js").then((m) => m.identifyFind), { tab: "identify", noCompanion: true }],
  // Reset & Rise recovery learning and support
  ["/new-life", () => import("./views/recovery.js").then((m) => m.recoveryHome), { tab: "newlife", noCompanion: true }],
  ["/new-life/enroll", () => import("./views/recovery.js").then((m) => m.recoveryEnrollment), { tab: "newlife", noCompanion: true }],
  ["/new-life/day", () => import("./views/recovery.js").then((m) => m.recoveryDay), { tab: "newlife", noCompanion: true }],
  ["/new-life/sos", () => import("./views/recovery.js").then((m) => m.recoverySos), { tab: "newlife", noCompanion: true }],
  ["/new-life/talk", () => import("./views/recovery.js").then((m) => m.recoveryTalk), { tab: "newlife", noCompanion: true }],
  ["/new-life/plan", () => import("./views/recovery.js").then((m) => m.recoveryPlan), { tab: "newlife", noCompanion: true }],
  ["/new-life/learn", () => import("./views/recovery.js").then((m) => m.recoveryLearn), { tab: "newlife", noCompanion: true }],
  ["/new-life/guide/:id", () => import("./views/recovery.js").then((m) => m.recoveryGuide), { tab: "newlife", noCompanion: true }],
  ["/new-life/drugs", () => import("./views/recovery.js").then((m) => m.recoveryDrugs), { tab: "newlife", noCompanion: true }],
  ["/new-life/drug/:id", () => import("./views/recovery.js").then((m) => m.recoveryDrug), { tab: "newlife", noCompanion: true }],
  ["/new-life/help", () => import("./views/recovery.js").then((m) => m.recoveryHelp), { tab: "newlife", noCompanion: true }],
  ["/admin/recovery", () => import("./views/adminRecovery.js").then((m) => m.adminRecovery), { tab: "me", noCompanion: true }],
  ["/chef", () => import("./views/chef.js").then((m) => m.chef), { tab: "chef", noCompanion: true }],
  ["/chef/recipe/:id", () => import("./views/chef.js").then((m) => m.chefRecipe), { tab: "chef", noCompanion: true }],
  ["/chef/cook/:id", () => import("./views/chef.js").then((m) => m.chefCook), { tab: "chef", noCompanion: true }],
  ["/chef/pantry", () => import("./views/chef.js").then((m) => m.chefPantry), { tab: "chef", noCompanion: true }],
  ["/chef/plan", () => import("./views/chef.js").then((m) => m.chefPlan), { tab: "chef", noCompanion: true }],
  ["/chef/shopping", () => import("./views/chef.js").then((m) => m.chefShopping), { tab: "chef", noCompanion: true }],
  ["/chef/ask", () => import("./views/chef.js").then((m) => m.chefAsk), { tab: "chef", noCompanion: true }],
  ["/chef/mine", () => import("./views/chef.js").then((m) => m.chefMine), { tab: "chef", noCompanion: true }],
  ["/law/read/:id", () => import("./views/law.js").then((m) => m.lawRead), { tab: "law", noCompanion: true }],
  ["/admin/law", async () => async () => go("/admin/library/law", { replace: true }), { tab: "me" }], // v2.66 one place: the Library
  ["/admin/builds", () => import("./views/adminBuilds.js").then((m) => m.adminBuilds), { tab: "me", noCompanion: true }],
  ["/admin/plans/research", () => import("./views/adminResearch.js?v=2.71.0").then((m) => (ctx) => m.adminResearch({ ...ctx, only: "plans" })), { tab: "me", noCompanion: true }],
  ["/admin/plans/business", () => import("./views/adminSettings.js?v=2.71.0").then((m) => (ctx) => m.adminSettings({ ...ctx, only: "business" })), { tab: "me", noCompanion: true }],
  ["/admin/plans", () => import("./views/adminSettings.js?v=2.71.0").then((m) => (ctx) => m.adminSettings({ ...ctx, only: "learner" })), { tab: "me", noCompanion: true }],
  ["/admin/research", () => import("./views/adminResearch.js?v=2.71.0").then((m) => m.adminResearch), { tab: "me", noCompanion: true }],
  ["/admin/simrah", () => import("./views/adminSimrah.js").then((m) => m.adminSimrah), { tab: "me", noCompanion: true }],
  ["/know-me", () => import("./views/knowme.js").then((m) => m.knowMe), { tab: "helpers", noCompanion: true }],
  ["/history", () => import("./views/history.js").then((m) => m.history), { tab: "helpers" }],
  ["/notes", () => import("./views/notes.js").then((m) => m.notes), { tab: "library" }],
  ["/c/:id", () => import("./views/challenge.js").then((m) => m.challenge), { public: true, any: true, tab: "library", noCompanion: true }],
  ["/topic/:id/learn", () => import("./views/topic.js").then((m) => m.learn), { tab: "library", focus: true }],
  ["/play/:mode/:packId", () => import("./views/quiz.js").then((m) => m.play), { tab: "library", focus: true }],
  ["/review", () => import("./views/review.js").then((m) => m.review), { tab: "records" }],
  ["/progress", () => import("./views/progress.js").then((m) => m.progress), { tab: "records" }],
  ["/record", () => import("./views/record.js").then((m) => m.record), { tab: "records", noCompanion: true }],
  ["/timetable", () => import("./views/timetable.js").then((m) => m.timetable), { tab: "records" }],
  ["/me", () => import("./views/me.js").then((m) => m.me), { tab: "me" }],
  ["/me/signin", () => import("./views/signinDevices.js").then((m) => m.signinDevices), { tab: "me", noCompanion: true }], // v3.6
  ["/data", () => import("./views/dataUse.js").then((m) => m.dataUse), { tab: "me" }],
  ["/wallet", () => import("./views/wallet.js").then((m) => m.wallet), { tab: "me" }], // v2.81 the Simrah wallet
  ["/messages", () => import("./views/messages.js").then((m) => m.messages), { tab: "me", noCompanion: true }], // v2.81 messages
  ["/messages/join/:code", () => import("./simchat/extras.js").then((m) => m.joinPage), { tab: "me", noCompanion: true }], // v2.94 a group's or channel's invitation link
  ["/messages/:id", () => import("./views/messages.js").then((m) => m.messages), { tab: "me", noCompanion: true }],
  ["/maps", () => import("./views/maps.js").then((m) => m.maps), { tab: "me", noCompanion: true }], // v2.90.4 Simrah Maps: your place, search, directions
  ["/room/:id", () => import("./views/simRoom.js").then((m) => m.simRoom), { tab: "me", noCompanion: true }], // v2.90.4 shared Qur'an and study rooms from Simchat
  ["/look", () => import("./views/look.js").then((m) => m.look), { tab: "me", noCompanion: true }],
  // v1.34 modules built in Administration → Modules, and the advanced developer tools
  ["/m/:slug", () => import("./views/module.js").then((m) => m.modulePage), { tab: "grow" }],
  ["/admin/modules", () => import("./views/adminModules.js").then((m) => m.adminModules), { tab: "me", noCompanion: true }],
  ["/admin/modules/:id", () => import("./views/adminModules.js").then((m) => m.moduleEditor), { tab: "me", noCompanion: true }],
  ["/admin/customize", () => import("./views/adminCustomize.js").then((m) => m.adminCustomize), { tab: "me", noCompanion: true }],
  ["/admin/home", () => import("./views/adminHome.js").then((m) => m.adminHome), { tab: "me", noCompanion: true }], // v1.43
  ["/admin/university", async () => async () => go("/admin/library/university-courses", { replace: true }), { tab: "me" }], // v2.66 one place: the Library
  ["/admin/games", () => import("./views/adminGames.js").then((m) => m.adminGames), { tab: "me", noCompanion: true }], // v1.64
  ["/admin/build-ahead", async () => async () => go("/admin/library/build-ahead", { replace: true }), { tab: "me" }], // v2.66 one place: the Library
  ["/admin/apps", () => import("./views/adminApps.js").then((m) => m.adminApps), { tab: "me", noCompanion: true }],
  ["/admin/services", () => import("./views/adminServices.js").then((m) => m.adminServices), { tab: "me", noCompanion: true }], // v1.41
  ["/admin/env", () => import("./views/adminServerEnv.js").then((m) => m.adminServerEnv), { tab: "me", noCompanion: true }], // v1.42
  ["/admin/code", () => import("./views/adminCode.js").then((m) => m.adminCode), { tab: "me", noCompanion: true }], // v1.42
  ["/admin/integrations", () => import("./views/adminIntegrations.js").then((m) => m.adminIntegrations), { tab: "me", noCompanion: true }],
  ["/admin/who", () => import("./views/adminWho.js").then((m) => m.adminWho), { tab: "me", noCompanion: true }],
  ["/admin/learner-paths", () => import("./views/adminLearnerPaths.js").then((m) => m.adminLearnerPaths), { tab: "me", noCompanion: true }],
  ["/admin/learners", () => import("./views/adminLearners.js").then((m) => m.adminLearners), { tab: "me", noCompanion: true }],
  ["/admin/users", () => import("./views/adminLearners.js").then((m) => m.adminLearners), { tab: "me", noCompanion: true }],
  ["/admin/live", () => import("./views/adminLive.js").then((m) => m.adminLive), { tab: "me", noCompanion: true }], // v2.49
  ["/admin/control", () => import("./views/adminControl.js").then((m) => m.adminControl), { tab: "me", noCompanion: true }],
  ["/admin/occasions", () => import("./views/adminOccasions.js").then((m) => m.adminOccasions), { tab: "me", noCompanion: true }],
  ["/admin/companion", () => import("./views/adminCompanion.js").then((m) => m.adminCompanion), { tab: "me", noCompanion: true }],
  ["/admin/school", async () => async () => go("/admin/library/school-subjects", { replace: true }), { tab: "me" }], // v2.66 one place: the Library
  ["/admin/catalogue", async () => async () => go("/admin/library/shared-courses", { replace: true }), { tab: "me" }], // v2.66 one place: the Library
  ["/admin/allowances", () => import("./views/adminQuota.js").then((m) => m.adminQuota), { tab: "me", noCompanion: true }],
  ["/admin/uploads", () => import("./views/adminUploads.js").then((m) => m.adminUploads), { tab: "me", noCompanion: true }],
  ["/admin/activity", () => import("./views/adminActivity.js").then((m) => m.adminActivity), { tab: "me", noCompanion: true }],
  ["/admin/reports", () => import("./views/adminReports.js").then((m) => m.adminReports), { tab: "me", noCompanion: true }], // v2.65
  ["/admin/access", () => import("./views/adminAccess.js").then((m) => m.adminAccess), { tab: "me", noCompanion: true }], // v2.65
  ["/admin/settings", () => import("./views/adminSettings.js?v=2.71.0").then((m) => m.adminSettings), { tab: "me", noCompanion: true }],
  ["/admin/features", () => import("./views/adminFeatures.js").then((m) => m.adminFeatures), { tab: "me", noCompanion: true }],
  ["/admin", () => import("./views/admin.js").then((m) => m.admin), { tab: "me", noCompanion: true }],
];
// v2.66 related admin screens open as one screen with tabs (Monitor, People, Simrah, App, Developer); addresses are unchanged.
import { inAdminTabs, isTabbedAdmin } from "./adminTabs.js";
for (const r of routes) if (isTabbedAdmin(r[0])) { const load = r[1], path = r[0]; r[1] = () => load().then((view) => inAdminTabs(path, view)); }


/** v2.22 Coding and Image Studio open with the Studio strip above them. */
const withStudioNav = (view, s, active) => async (ctx) => { await view(ctx); if (ctx.token()) ctx.main.prepend(s.studioNav(active)); };

function match(path) {
  for (const [pattern, load, opts] of routes) {
    const keys = [];
    const re = new RegExp("^" + pattern.replace(/:(\w+)/g, (_, k) => (keys.push(k), "([^/]+)")) + "/?$");
    const m = re.exec(path);
    if (m) return { load, opts, params: Object.fromEntries(keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) };
  }
  return null;
}

let cleanup = null;
let landed = false; // v2.43 the first screen after the app opens (Research / Business phone chat default)
let lastUserId;
let navToken = 0;

// After an update, a page that is already open still runs the old code. Mixing it with the new screens breaks
// them (they looked "offline"), so once a new version has taken over, the next screen is a fresh page load.
let updated = false;
const RELOAD_KEY = "lws-reloaded";
function freshLoad(path) {
  try {
    // Only once per screen, so a real problem shows a message instead of reloading for ever.
    if (sessionStorage.getItem(RELOAD_KEY) === path) return false;
    sessionStorage.setItem(RELOAD_KEY, path);
  } catch { /* storage blocked: still reload once */ }
  location.assign(path);
  return true;
}

// v1.25.1 Back returns to the same spot. Each history entry carries a key, the page's scroll position is kept under
// it as the learner scrolls, and going back (or forward) scrolls to it once the screen has drawn. A new screen opens at the top.
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
const SCROLL_KEY = "lws-scroll";
let scrollAt = {};
try { scrollAt = JSON.parse(sessionStorage.getItem(SCROLL_KEY) || "{}"); } catch { /* fine */ }
const entryKey = () => history.state?.k || null;
const newKey = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
if (!entryKey()) history.replaceState({ ...(history.state || {}), k: newKey() }, "");
let saveTimer = 0;
function keepScroll() {
  const k = entryKey();
  if (!k) return;
  scrollAt[k] = Math.round(scrollY);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const keys = Object.keys(scrollAt);
    for (const old of keys.slice(0, Math.max(0, keys.length - 60))) delete scrollAt[old];
    try { sessionStorage.setItem(SCROLL_KEY, JSON.stringify(scrollAt)); } catch { /* fine */ }
  }, 300);
}
let restoreTo = 0;
let restoring = false;
/** Scrolls back to where the learner was, waiting (up to 3 s) for the screen's content to be tall enough. */
function restoreScroll(y, token) {
  if (!y) return;
  restoring = true;
  const started = Date.now();
  const stop = () => { restoring = false; removeEventListener("touchstart", stop); removeEventListener("wheel", stop); };
  addEventListener("touchstart", stop, { passive: true, once: true });
  addEventListener("wheel", stop, { passive: true, once: true });
  const tryIt = () => {
    if (!restoring || token !== navToken) return stop();
    window.scrollTo(0, y);
    if (Math.abs(scrollY - y) <= 2 || Date.now() - started > 3000) { stop(); keepScroll(); return; }
    setTimeout(tryIt, 60);
  };
  requestAnimationFrame(tryIt);
}

export function go(path, { replace = false } = {}) {
  if (updated && !replace && freshLoad(path)) return;
  restoreTo = 0;
  if (replace) history.replaceState({ k: entryKey() || newKey() }, "", path);
  else history.pushState({ k: newKey() }, "", path);
  initEffects();
  render();
}

/** v3.16.1 presentational environment tag for the shared premium UI layer (never used for permissions/routing). */
function markEnvironment(pathname, found) {
  document.documentElement.dataset.env = environmentOf(pathname, found?.opts || {});
}

async function render() {
  if (window.simrahSuite?.take?.(new URL(location.href))) return; // v3.0 moving inside Audit House or Insight Studio keeps its page
  const token = ++navToken;
  const backTo = restoreTo;
  restoreTo = 0;
  restoring = false;
  closeDock();
  document.body.classList.remove("nav-tucked", "ch-on", "of-on"); // v2.38 a new page starts with the bar showing (full-screen Chat and Office set their mode again)
  stopSpeaking();
  if (typeof cleanup === "function") cleanup();
  cleanup = null;
  const url = new URL(location.href);
  let found = match(url.pathname) || match("/");
  // Visitors see the landing page at "/" instead of being sent to sign in.
  if (!state.user && url.pathname === "/") found = { load: () => import("./views/landing.js").then((m) => m.landing), opts: { public: true }, params: {} };
  { const envAuth = /^\/(research|business)\/(join|login)\/?$/.exec(url.pathname); if (envAuth && state.user) return go(`/${envAuth[1]}`, { replace: true }); }
  if (!found.opts.public && !state.user) return go(`${/^\/research(\/|$)/.test(url.pathname) ? "/research" : /^\/business(\/|$)/.test(url.pathname) ? "/business" : ""}/login?next=` + encodeURIComponent(url.pathname + url.search), { replace: true });
  // v2.36 people who chose "Chat first" land in Simrah Chat (Business and Research included, when they chose it).
  if (state.user && url.pathname === "/" && !url.searchParams.has("home") && !state.user.organizationAdmin && !state.user.organizationProgram && state.user.profile?.onboarded && (await import("./views/chat.js")).uiMode() === "chat" && state.config?.features?.chat !== false) found = match("/chat");
  // v2.17 a dedicated organization administrator sees only their organization workspace.
  const orgAdmin = state.user?.organizationAdmin;
  if (orgAdmin) {
    const home = `/o/${encodeURIComponent(orgAdmin.code)}`;
    if (!url.pathname.toLowerCase().startsWith(home.toLowerCase()) && !["/login", "/logout"].includes(url.pathname)) return go(home, { replace: true });
  }
  // v2.18 an academic researcher lands in the research environment and finishes its own five-step setup first.
  const researcher = state.user?.profile?.role === "researcher" && (state.user?.role !== "admin" || !!state.viewAs);
  if (researcher && !found.opts.public) {
    const chatFirst = state.config?.features?.chat !== false && (await import("./views/chat.js")).uiMode() === "chat";
    if (url.pathname === "/") return go(chatFirst ? "/research/chat" : "/research", { replace: true });
    // v2.43 on phones Research opens as a chat unless the researcher chose the interactive workspace.
    if (!landed && url.pathname === "/research" && !url.searchParams.has("home") && state.config?.features?.chat !== false && (await import("./wsMode.js")).wsMode("research") === "chat") { landed = true; return go("/research/chat", { replace: true }); }
    if (url.pathname === "/chat") return go("/research/chat", { replace: true });
    if (url.pathname === "/me") return go("/research/me" + url.search, { replace: true }); // v2.28 the profile opens inside the research shell
    if (!state.viewAs && state.user.profileMissing?.length && url.pathname !== "/research/setup" && !["/login", "/logout", "/me", "/research/me", "/support"].includes(url.pathname)) return go("/research/setup", { replace: true });
  }
  const selfEmployed = state.user?.profile?.role === "self-employed" && state.user?.role !== "admin";
  const businessPath = url.pathname === "/business" || url.pathname.startsWith("/business/");
  const businessDeenPath = /^\/(?:deen(?:\/|$)|islamic(?:\/|$))/.test(url.pathname);
  // v2.22 Business and Research users open the Simrah features an administrator allowed for their environment
  // (Administration → Features → Business & Research access); anything else sends them home with a note.
  if ((selfEmployed || researcher) && !found.opts.public && guardPath(url.pathname)) return;
  if (selfEmployed && businessDeenPath && !(await businessDeenAllowed())) return go('/business/tools?feature=deen',{replace:true});
  const envAppPath = (selfEmployed || researcher) && !!appForPath(url.pathname) && appAllowed(appForPath(url.pathname).id);
  if (selfEmployed && (url.pathname === "/chat" || (url.pathname === "/" && state.config?.features?.chat !== false && (await import("./views/chat.js")).uiMode() === "chat"))) return go("/business/chat", { replace: true });
  if (selfEmployed && !landed && url.pathname === "/business" && !url.searchParams.has("home") && state.config?.features?.chat !== false && (await import("./wsMode.js")).wsMode("business") === "chat") { landed = true; return go("/business/chat", { replace: true }); }
  if (state.user) landed = true;
  const businessEdit = url.pathname === "/welcome" && url.searchParams.get("edit") === "1"; // v2.93.3 a business owner edits their details in the same form
  if (selfEmployed && !businessEdit && !businessPath && !businessDeenPath && !envAppPath && !url.pathname.startsWith("/admin") && !["/login", "/logout"].includes(url.pathname)) {
    const destination = ({"/me":"profile", "/plans":"plans", "/billing/return":"plans", "/support":"support", "/welcome":"profile"})[url.pathname];
    return go("/business" + (destination ? "/" + destination : "") + url.search, {replace:true});
  }
  if (lastUserId !== (state.user?.id || null)) { lastUserId = state.user?.id || null; resetCompanion(); }
  if (found.opts.public && state.user && url.pathname === "/login") return go("/", { replace: true });
  // v2.36 first sign-in: one screen (who you are, Chat or classic app); Simrah learns the rest by chatting. The long
  // profile form is no longer forced (it stays at /welcome for anyone who wants to fill it in).
  if (state.user && !selfEmployed && !researcher && !businessPath && !found.opts.public && !["/welcome", "/start"].includes(url.pathname) && !state.user.profile?.onboarded) return go("/start", { replace: true });
  const organizationProgram = state.user?.organizationProgram;
  if (organizationProgram) {
    if (url.pathname === "/") return go(`/p/${encodeURIComponent(organizationProgram.code)}`, { replace: true });
    if (!organizationProgram.hasExtraCredit && !organizationPathAllowed(organizationProgram, url.pathname)) {
      toast("This account is set up for its organization programme. Add Simrah AI credit or ask an administrator for an allowance to unlock other features.");
      return go(`/p/${encodeURIComponent(organizationProgram.code)}`, { replace: true });
    }
  }
  // v3.0 any old link to the dashboard ("/", "/?home=1") opens Home under its own address, so the bar shows where you are.
  if (state.user && url.pathname === "/" && found.opts.tab !== "chat") return go("/home", { replace: true });
  // v1.9: secondary school learners add a parent or guardian (for the weekly report) before anything else.
  // v2.36 adding a parent or guardian is offered (Profile, and on Home), not forced before anything else.
  // v3.0 an app that is switched off says so, wherever the link to it was (administrators can always look).
  const shut = state.user && state.user.role !== "admin" && !(organizationProgram && !organizationProgram.hasExtraCredit) ? switchFor(url.pathname + url.search) : null;
  let view;
  try {
    view = shut && state.config?.features?.[shut] === false ? (await import("./views/appOff.js")).appOff(shut) : await found.load();
    try { sessionStorage.removeItem(RELOAD_KEY); } catch { /* fine */ }
  } catch (loadError) {
    // A lazy screen can be missing from the saved app shell after an update. Clear only app-code caches and retry once.
    console.warn("[screen load]", url.pathname, loadError);
    if (navigator.onLine !== false && await repairApp()) return;
    // The screen still could not be fetched (or this page is offline), so offer an app-cache repair instead of a plain reload.
    if (navigator.onLine !== false) view = async ({ main }) => {
      const trainingScreen = /^\/(?:admin\/training-programs|(?:p|program|o|organization)\/[^/]+)$/.test(url.pathname);
      main.replaceChildren(h("div", { class: "empty" }, scene("problem"),
        h("h3", null, trainingScreen ? "Training page couldn't load" : "This screen couldn't be opened"),
        h("p", { class: "muted" }, trainingScreen ? "Simrah couldn't load the training page code. Refresh the saved app files, then try again." : "Simrah couldn't load this screen. Try refreshing its saved app files."),
        loadError?.message ? h("small", { class: "tiny muted" }, String(loadError.message).slice(0, 180)) : null,
        h("button", { class: "btn soft", onclick: () => repairApp({ force: true }) }, "Refresh app and try again")));
    };
    else view = async ({ main }) => main.replaceChildren(h("div", { class: "empty" }, scene("offline"), h("h3", null, "You're offline"), h("p", { class: "muted" }, "This screen isn't on your phone yet. Connect once and choose Get everything ready, and it opens with no internet."), h("div", { class: "row wrap", style: { justifyContent: "center", gap: "8px" } }, h("a", { class: "btn", href: "/data", "data-link": "" }, "See what works offline"), h("a", { class: "btn soft", href: selfEmployed || businessPath ? "/business" : "/library", "data-link": "" }, selfEmployed || businessPath ? "Business home" : "Open my courses"))));
  }
  if (token !== navToken) return;
  markEnvironment(url.pathname, found);
  const app = document.getElementById("app");
  const main = h("main", { class: "main", id: "main" });
  // v2.97 a page can have several clean-ups, and one that comes after the page was left runs at once
  const ctx = { params: found.params, query: url.searchParams, main, setTitle, onCleanup: (fn) => { if (token !== navToken) return fn(); const before = cleanup; cleanup = before ? () => { for (const f of [before, fn]) try { f(); } catch (e) { console.error("[cleanup]", e); } } : fn; }, token: () => token === navToken };
  const bareLayout = (found.opts.public && !(found.opts.any && state.user)) || found.opts.bare;
  // v2.33 researchers open My Deen, the Qur'an and other Simrah features inside the research shell, not in the learner layout.
  // v2.45 on computers the Research chat opens inside the research layout too (it used to show the learner sidebar).
  const deskResearchChat = url.pathname === "/research/chat" && matchMedia("(min-width: 900px)").matches;
  const hostedResearch = researcher && !found.opts.public && !found.opts.bare && !found.opts.focus && (deskResearchChat || !url.pathname.startsWith("/research")) && !url.pathname.startsWith("/admin");
  const researchShellMod = hostedResearch ? await import("./views/researchShell.js").catch(() => null) : null;
  const companionHere = !found.opts.focus && !found.opts.bare && !found.opts.noCompanion && !researchShellMod;
  placeCompanion(companionHere, !bareLayout);
  document.documentElement.classList.toggle("has-companion", companionHere);
  if (bareLayout) {
    app.replaceChildren(main);
  } else if (researchShellMod) {
    app.replaceChildren(h("div", { class: "shell shell-hosted" }, researchShellMod.researchFrame(main)));
  } else {
    app.replaceChildren(h("div", { class: "shell" }, topbar(), netBar(), devBanner(), found.opts.focus ? null : sectionTabs(url.pathname), main, found.opts.focus ? null : productOf(state.config.company, { cls: "app-foot", size: 128 }), tabbar(found.opts.tab), dock(found.opts.tab)));
  }
  // v1.30 the Qur'an is one tap away on every My Deen page (except while reading it, or in a lesson).
  if (!bareLayout && !found.opts.focus && found.opts.tab === "deen" && !/^\/deen\/(quran|school\/(lesson|enrol|welcome)|knowledge\/lesson|azkar|tasbih|qibla)/.test(url.pathname)) {
    app.firstChild.append(h("a", { class: "dn-quran-fab", href: "/deen/quran", "data-link": "", "aria-label": "Open the Qur'an" }, icon("quran"), h("span", null, "Qur'an")));
  }
  window.scrollTo(0, 0);
  paintStatusBar();
  refreshUnread();
  watchMessages();
  setTimeout(() => import("./faithGate.js").then((m) => m.faithGate()).catch(() => {}), 1200); // v2.89 everyone chooses a faith, and Muslims set their prayer place
  setTimeout(() => import("./notifyGate.js").then((m) => m.notifyGate()).catch(() => {}), 4000); // v2.88 ask everyone to turn on notifications
  { const who = state.user?.id; if (who) setTimeout(() => { if (state.user?.id === who) import("./chat/convos.js").then((m) => m.convos(who).sync()).catch(() => {}); }, 3500); } // v2.95 Simrah AI chats come back after a cleared browser
  if (window.SimrahAndroid) import("./androidAlarms.js").then((m) => m.keepAlarms()).catch(() => {}); // v3.6 the standalone Android app rings by itself
  import("./calls.js").then((m) => m.initCalls()).catch(() => {}); // v2.86 voice and video calls
  import("./reminderRing.js").then((m) => m.initReminderRing()).catch(() => {}); // v2.90.4 reminders you ask Simrah for ring
  import("./pocket/background.js").then((m) => m.bgResume()).catch(() => {}); // v2.90.4 a Pocket Simrah download that finished in the background is saved
  import("./adminFab.js").then((m) => m.placeAdminFab()).catch(() => {}); // v2.42 administrators' shortcut, on every page
  import("./chatFab.js").then((m) => m.placeChatFab()).catch(() => {}); // v2.54 the floating Chat button
  import("./favDock.js").then((m) => m.placeFavWidget()).catch(() => {}); // v2.58 favourites widget
  import("./fabRest.js").then((m) => m.restFabs()).catch(() => {}); // v2.96 floating buttons move aside instead of covering a page
  titled = false;
  // v2.99 a page still waiting for its answer shows the shape of what is coming, not an empty screen (craft.js takes it away)
  const hold = bareLayout ? 0 : setTimeout(() => {
    if (token !== navToken || !main.isConnected || main.childElementCount) return;
    const bones = skeleton("page", { label: "Loading this page" }); main.append(bones);
    setTimeout(() => { if (bones.isConnected && main.childElementCount === 1) bones.replaceChildren(scene("loading"), h("p", { class: "skel-words" }, "Still loading. The connection is slow.")); }, 2600); // v3.1
  }, 180);
  try {
    await view(ctx);
    const extraHomes = { "/creator": ["creator", "Creator Workspace"], "/automations": ["automations", "Automations"], "/simgrab": ["simgrab", "SIMGRAB"], "/simfiles": ["simfiles", "SIMFILES"] };
    const homeApp = SIMRAH_APPS.find((a) => a.href === url.pathname && url.pathname !== "/apps") || (extraHomes[url.pathname] ? { id: extraHomes[url.pathname][0], label: extraHomes[url.pathname][1] } : null);
    if (homeApp && token === navToken && !main.querySelector(":scope > .simrah-home-orb")) {
      const hue = [...homeApp.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 0);
      main.classList.add("simrah-app-home");
      main.prepend(h("div", { class: "simrah-home-orb" + (calm() ? " still" : ""), "aria-hidden": "true", style: { "--home-hue": hue } }, h("i", { class: "sho-core" }), h("i", { class: "sho-ring sho-ring-a" }), h("i", { class: "sho-ring sho-ring-b" }), h("i", { class: "sho-spark sho-spark-a" }), h("i", { class: "sho-spark sho-spark-b" })));
    }
    clearTimeout(hold); main.querySelector(":scope > .skel-page")?.remove();
    if (token === navToken && !titled) { const name = pageName(main); if (name) setTitle(name); }
    // v2.42 each screen arrives with a short slide and fade (not when someone asked for less motion)
    if (token === navToken && !matchMedia("(prefers-reduced-motion: reduce)").matches) { main.classList.remove("page-in"); void main.offsetWidth; main.classList.add("page-in"); }
    import("./adminFab.js").then((m) => m.placeAdminFab()).catch(() => {});
    import("./chatFab.js").then((m) => m.placeChatFab()).catch(() => {});
    import("./favDock.js").then((m) => m.placeFavWidget()).catch(() => {});
    // v2.14 a Deen Academy lesson shows the videos the administrator attached to it, below the lesson.
    const lessonKey = found.opts.tab === "deen" ? (/^\/deen\/school\/(?:lesson|custom)\/|^\/deen\/knowledge\/lesson\//.test(url.pathname) ? found.params.id : /^\/deen\/together\/[^/]+\/lesson\//.test(url.pathname) ? found.params.lesson : "") : "";
    if (lessonKey && token === navToken && state.config?.features?.videos !== false) import("./views/videos.js").then((m) => { if (token === navToken) main.after(m.lessonVideoShelf(lessonKey)); }).catch(() => {});
    // v2.24 every Deen Academy lesson and subject points to its sources in the Islamic Library.
    const subjectPage = /^\/deen\/school\/subject\/([^/]+)$/.exec(url.pathname);
    if ((lessonKey || subjectPage) && token === navToken) import("./views/deenLibrary.js").then((m) => {
      if (token !== navToken) return;
      const title = lessonKey ? (main.querySelector("h1, h2")?.textContent || document.title.split(" · ")[0]) : "";
      main.append(m.libraryForLesson({ title, subject: subjectPage ? subjectPage[1] : "" }));
    }).catch(() => {});
    if (token === navToken) restoreScroll(backTo, token);
  } catch (error) {
    clearTimeout(hold);
    if (token !== navToken) return;
    // v1.48 a fault in the code (no server status) right after an update: repair the saved app once and reload.
    const codeFault = error?.status === undefined && error instanceof Error && navigator.onLine !== false;
    if (codeFault && await repairApp()) return;
    main.replaceChildren(h("div", { class: "empty" }, scene(error.status === 0 ? "offline" : "problem"), h("h3", null, error.status === 0 ? "You're offline" : "That didn't load"), h("p", { class: "muted" }, error.message),
      h("div", { class: "row wrap", style: { justifyContent: "center", gap: "8px" } }, h("button", { class: "btn soft", onclick: () => (codeFault ? repairApp({ force: true }) : render()) }, "Try again"), error.status === 0 ? h("a", { class: "btn ghost", href: "/data", "data-link": "" }, "See what works offline") : null)));
  }
}

/** v2.22 a business owner can open My Deen unless an administrator hid it for them (checked at most every 5 minutes). */
let deenAccess = { at: 0, ok: true };
async function businessDeenAllowed() {
  if (!appAllowed("deen")) return false;
  if (Date.now() - deenAccess.at < 300_000) return deenAccess.ok;
  const r = await fetch("/api/v2/business/access", { credentials: "same-origin" }).catch(() => null);
  const a = r?.ok ? await r.json().catch(() => null) : null;
  deenAccess = { at: Date.now(), ok: !a || a.overrides?.deen !== false };
  return deenAccess.ok;
}

function organizationPathAllowed(program, pathname) {
  const path = pathname.replace(/\/$/, "") || "/";
  if (["/me", "/welcome", "/plans", "/billing/return", "/inbox", "/guardian", "/library", "/record"].includes(path)) return true;
  if (/^\/cert\/[^/]+$/.test(path)) return true;
  if (program.hasAllowance && ((path === "/new" || path === "/solve") || /^\/(?:pack\/[^/]+(?:\/(?:add|past|exam|summary|viva|map))?|solve\/[^/]+(?:\/follow)?)$/.test(path))) return true;
  if (/^\/(?:pack|topic)\//.test(path)) return true;
  const code = String(program.code || "").toLowerCase();
  if ([`/p/${code}`, `/program/${code}`, `/p/${code}/services`].includes(path.toLowerCase())) return true;
  if (program.isIjmb) return path === "/ijmb" || /^\/school\/(?:subjects|exams)\/[^/]+$/.test(path);
  if ((program.modules || []).includes("school")) return path === "/school" || path.startsWith("/school/");
  return false;
}

/** v2.96 pages reached from the bottom bar or the start of an environment: they show their name, but no Back. */
const ROOTS = new Set(["/", "/home", "/apps", "/chat", "/library", "/record", "/me", "/deen", "/faith", "/grow", "/career", "/school", "/ijmb", "/admin", "/business", "/research", "/messages", "/login", "/signup"]);
let titled = false;
/** The name of a page that gave none: its entry in the app catalogue, or its own heading. */
const pageName = (main) => { const path = location.pathname.replace(/\/$/, ""); return path === "/home" ? "" : SIMRAH_APPS.find((a) => a.href === path)?.label || (main?.querySelector("h1, h2")?.textContent || "").trim().slice(0, 60); };
function setTitle(text, back) {
  titled = !!text;
  const path = location.pathname.replace(/\/$/, "") || "/", home = path === "/";
  if (!back && text && !ROOTS.has(path) && state.user) back = path.startsWith("/admin") ? "/admin" : "/apps";
  const bar = document.querySelector(".topbar");
  if (!bar) {
    // v2.33 a page hosted in the research shell has a slim back-and-title bar instead of the learner top bar.
    if (document.querySelector(".rw-host-bar")) import("./views/researchShell.js").then((m) => m.hostedTitle(text, back, () => (history.length > 1 ? history.back() : go(back))));
    return;
  }
  const named = !!text && !home && text !== state.config.appName;
  bar.classList.toggle("long-title", String(text || "").length > 14);
  bar.classList.toggle("inner", named);
  document.title = text ? `${text} · ${state.config.appName}` : state.config.appName;
  bar.replaceChildren(
    back ? h("button", { class: "icon-btn", "aria-label": "Back", onclick: () => (history.length > 1 ? history.back() : go(back)) }, icon("back")) : named ? null : appBrand(state.config.appName),
    // On inner pages the logo stays in view (without the name, to leave room for the page title).
    back || named ? h("a", { href: "/", class: "brand brand-only", "data-link": "", "aria-label": state.config.appName }, state.user ? headerMark(state.user.profile?.role === "researcher" ? "research" : "") : brandMark()) : null,
    h("h1", null, back || named ? text : ""),
    h("span", { id: "topbar-extra" }),
    topActions(),
  );
}

/** v2.36 the brand with Simrah's portrait (glasses for everyone, a mortarboard in Research) for signed-in people. */
function appBrand(name) {
  const a = brand(name);
  if (state.user) { const env = state.user.profile?.role === "researcher" ? "research" : ""; const mark = headerMark(env); if (mark.classList?.contains("pt")) a.querySelector(".brand-mark")?.replaceWith(mark); }
  return a;
}
function topbar() {
  return h("header", { class: "topbar" }, appBrand(state.config?.appName || ""), h("span", { class: "grow" }), topActions());
}

async function signOut() {
  // v3.4 changes made offline are sent before this phone forgets the account; if they can't be, the person decides.
  if (pending() + unsent()) {
    if (online()) await syncNow().catch(() => {});
    const n = pending() + unsent();
    if (n && !(await confirmDialog("Sign out before these are sent?", `${n} change${n === 1 ? "" : "s"} you made offline ${n === 1 ? "has" : "have"} not been sent. Signing out removes ${n === 1 ? "it" : "them"} from this phone.`, "Sign out anyway", true))) return;
  }
  if (window.SimrahAndroid) await import("./androidAlarms.js").then((m) => m.clearAlarms()).catch(() => {});
  await api.post("/api/auth/logout", {}, { noOffline: true }).catch(() => {});
  try { localStorage.removeItem("simrah.who"); } catch { /* storage blocked */ } // v3.6 the name on the sign-in page
  // Nothing of this person's stays on the device.
  await clearOffline();
  navigator.serviceWorker?.controller?.postMessage("clear-data");
  state.user = null;
  applyRole();
  go("/login", { replace: true });
}
export { signOut };

/** Notifications (the bell), profile picture (opens Me) and sign out, shown on every signed-in screen. */
function topActions() {
  const out = h("button", { class: "icon-btn signout", type: "button", "aria-label": "Sign out", title: "Sign out" }, icon("logout"));
  out.addEventListener("click", async () => { out.disabled = true; await signOut(); out.disabled = false; });
  const me = h("a", { href: "/me", class: "top-avatar", "data-link": "", "aria-label": "Your profile", title: state.user?.name || "Me" }, avatar(state.user, 36));
  const bell = h("a", { href: "/inbox", class: "icon-btn bell", "data-link": "", "aria-label": "Notifications", title: "Notifications" }, icon("bell"), h("b", { class: "bell-n", hidden: !state.unread }, state.unread > 9 ? "9+" : String(state.unread || "")));
  const plans = h("a", { href: "/plans", class: "plan-pill", "data-link": "", title: "Plans and pricing", "aria-label": "Plans" }, icon("crown"), h("span", null, "Plans"));
  const help = state.config?.features?.support !== false ? h("a", { href: "/support", class: "icon-btn help-btn", "data-link": "", "aria-label": "Help and support", title: "Help and support" }, icon("lifebuoy")) : null;
  // v2.22 Business and Research users get the "All Simrah features" switcher in the top bar on every screen.
  const apps = state.user && currentEnv() ? featureHubButton("icon-btn fh-btn") : null;
  // v2.44 on phones, one tap back to the chat from any screen (wsMode.js).
  const quick = null; // v2.54 the floating Chat button replaces the header one (chatFab.js)
  // v2.99 the search box opens out of this icon (searchPop.js); "/" on a keyboard does the same
  const find = state.user ? h("button", { class: "icon-btn cxs-open", type: "button", "aria-label": "Search Simrah", title: "Search (press /)", "aria-haspopup": "dialog", "aria-expanded": "false", onclick: (e) => { const b = e.currentTarget; import("./searchPop.js").then((m) => m.openSearch(b)).catch(() => go("/find")); } }, icon("search")) : null;
  return h("div", { class: "top-actions" }, quick, find, apps, state.user ? plans : null, help, state.user ? bell : null, me, out);
}
export function setUnread(n) {
  state.unread = n || 0;
  for (const b of document.querySelectorAll(".bell-n")) { b.hidden = !state.unread; b.textContent = state.unread > 9 ? "9+" : String(state.unread); }
}
/** Keeps the bell's number current (at most once a minute, and whenever asked). */
let lastUnread = 0;
export async function refreshUnread(force = false) {
  if (!state.user || (!force && Date.now() - lastUnread < 60_000)) return;
  lastUnread = Date.now();
  try {
    state.unread = (await api.get("/api/notifications/count", { noOffline: true })).unread || 0;
  } catch { return; }
  for (const b of document.querySelectorAll(".bell-n")) { b.hidden = !state.unread; b.textContent = state.unread > 9 ? "9+" : String(state.unread); }
}

/*
 * v2.84 New messages while the app is open: every 25 seconds (only while the page is showing) the app asks how many
 * messages are unread. When the number goes up, the bell is refreshed and a banner at the top says who wrote and opens
 * the conversation. Phone notifications (when turned on) cover the app being closed.
 */
let msgSeen = null, msgTimer = null, msgLastAt = "";
export function watchMessages() {
  if (msgTimer || !state.user) return;
  const tick = async () => {
    if (!state.user || document.hidden || !navigator.onLine) return;
    try {
      const r = await api.get("/api/messages/unread", { quiet: true, noOffline: true });
      const n = r.n || 0;
      if (msgSeen !== null && n > msgSeen && !/^\/messages\/./.test(location.pathname)) {
        refreshUnread(true);
        const inbox = await api.get("/api/notifications?limit=5", { quiet: true, noOffline: true }).catch(() => null);
        const m = (inbox?.notifications || inbox?.items || []).find((x) => x.kind === "message" && !x.read);
        if (m && m.createdAt !== msgLastAt) { msgLastAt = m.createdAt; messageBanner(m); }
      }
      msgSeen = n;
    } catch { /* offline or signed out */ }
  };
  msgTimer = setInterval(tick, 25_000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
  tick();
}
function messageBanner(m) {
  document.querySelector(".msg-banner")?.remove();
  if (!document.getElementById("apps-style")) document.head.append(h("link", { id: "apps-style", rel: "stylesheet", href: "/css/apps.css?v=3.2.0" }));
  const b = h("a", { class: "msg-banner", href: m.url || "/messages", "data-link": "", role: "status", onclick: () => b.remove() }, icon("chat"), h("span", { class: "grow" }, h("b", null, String(m.title).replace(/^💬\s*/, "")), h("small", null, m.body)), h("button", { type: "button", "aria-label": "Dismiss", onclick: (e) => { e.preventDefault(); e.stopPropagation(); b.remove(); } }, icon("x")));
  document.body.append(b);
  setTimeout(() => b.remove(), 8000);
}

/** A slim strip under the top bar while there is no connection, or while offline work is waiting to be sent. */
let net = null;
function netBar() {
  if (net) return net;
  net = h("div", { class: "netbar", role: "status", hidden: true });
  const draw = () => {
    const bad = turned(), n = pending() + unsent() - bad;
    if (!online()) net.replaceChildren(icon("wifioff"), h("span", null, h("b", null, "You're offline. "), n ? `${n} change${n === 1 ? "" : "s"} waiting to be sent.` : "What is saved on this phone still works."), h("a", { href: "/data", "data-link": "" }, "See what works"));
    else if (n) net.replaceChildren(icon("refresh"), h("span", null, `Sending ${n} change${n === 1 ? "" : "s"} you made offline…`));
    else if (bad) net.replaceChildren(icon("alert"), h("span", null, `${bad} change${bad === 1 ? "" : "s"} you made offline ${bad === 1 ? "was" : "were"} not accepted.`), h("a", { href: "/data", "data-link": "" }, "Look at it"));
    net.hidden = online() && !n && !bad;
    net.classList.toggle("off", !online());
  };
  draw();
  for (const ev of ["online", "offline", "outbox", "synced"]) window.addEventListener(ev, draw);
  return net;
}

function tabbar(active) {
  const pro = isPro();
  if (["progress", "review", "timetable"].includes(active)) active = "records";
  const given = state.config?.given || []; // v1.65.2 parts an administrator gave this learner
  const admin = superAdmin();
  const featureOn = (key) => admin || state.config?.features?.[key] !== false;
  const school = (isSecondary() || given.includes("school") || admin) && featureOn("school");
  const ijmbLearner = isSecondary() && (/IJMB/.test(state.user?.profile?.schoolClass || "") || (state.user?.profile?.exams || []).includes("IJMB"));
  const careerOn = !!state.user && (featureOn("career") || featureOn("futureReady"));
  // v1.23: My Deen takes the Islamic books' place (the books are inside it).
  const books = admin || (state.config?.features?.myDeen !== false && (seesIslamic(state.user?.profile) || given.includes("myDeen")));
  // `short` is the label under the icon on a phone, where seven tabs share the width.
  const tab = (id, href, label, ic, { badge = 0, cls = "", short = "" } = {}) =>
    h("a", { href, class: `t-${id} ` + (id === active ? "active " : "") + cls, "data-link": "", "aria-label": label, "aria-current": id === active ? "page" : null },
      h("span", { class: "icon" }, icon(ic), badge ? h("b", { class: "badge-dot" }, badge > 99 ? "99+" : badge) : null),
      h("span", { class: "tab-label", "data-short": short || null }, navLabel(id, label)));
  const organizationProgram = state.user?.organizationProgram;
  if (organizationProgram) return h("nav", { class: "tabbar nav organization-tabbar", "aria-label": "Organization programme" },
    brand(state.config.appName, { cls: "side-brand" }),
    tab("organization", `/p/${encodeURIComponent(organizationProgram.code)}`, "Home", "home", { short: "Home" }),
    organizationProgram.isIjmb ? tab("ijmb", "/ijmb", "IJMB lessons", "cap", { short: "IJMB" }) : tab("library", "/library", "My courses", "library", { short: "Courses" }),
    tab("services", `/p/${encodeURIComponent(organizationProgram.code)}/services`, "Services", "sparkle", { short: "Services" }),
    tab("plans", "/plans", "AI credit", "card", { short: "Credit" }),
    tab("me", "/me", "Profile", "user"));
  if (state.user?.profile?.role === "researcher" && !admin && (location.pathname.startsWith("/research") || location.pathname === "/me")) {
    const appsBtn = h("button", { type: "button", class: "t-apps rs-apps-tab", "aria-label": "All Simrah features", onclick: () => import("./featureHub.js").then((m) => m.openFeatureHub()) }, h("span", { class: "icon" }, icon("apps")), h("span", { class: "tab-label" }, "All Simrah features"));
    return h("nav", { class: "tabbar nav", "aria-label": "Research" },
      brand(state.config.appName, { cls: "side-brand" }),
      tab("research", "/research", "Research home", "home", { short: "Home" }),
      tab("projects", "/research/projects", "Projects", "book", { short: "Projects" }),
      tab("discover", "/research/discover", "Discover papers", "search", { short: "Discover" }),
      tab("lab", "/research/lab", "Research lab", "flask", { short: "Lab" }),
      appAllowed("studio") ? tab("studio", "/simrah", "Simrah", "sparkle", { short: "Simrah" }) : null,
      appsBtn,
      tab("me", "/me", "Profile", "user"));
  }
  // v2.21 the computer's side bar is grouped like the phone dock (dock.js sideNav). The flat list below is kept only
  // as a fallback if building the grouped one ever fails.
  try {
    return sideNav(active, { brandEl: brand(state.config.appName, { cls: "side-brand" }), footer: productOf(state.config.company, { cls: "side-product", size: 128 }) });
  } catch (e) { console.warn("[side bar]", e); }
  return h("nav", { class: "tabbar nav", "aria-label": "Main" },
    brand(state.config.appName, { cls: "side-brand" }),
    tab("home", "/home", "Home", "home"),
    tab("library", "/library", "My courses", "library", { cls: school ? "tab-wide" : "", short: "Courses" }),
    state.user ? tab("reads", "/library/books", "Simrah Reads", "book", { cls: "tab-wide" }) : null,
    state.user && featureOn("encyclopedia") ? tab("encyclopedia", "/library/encyclopedia", "Simrah Encyclopedia", "encyclopedia", { cls: "tab-wide" }) : null,
    school && !ijmbLearner ? tab("school", "/school", "School hub", "school", { short: "School" }) : null,
    ijmbLearner ? tab("ijmb", "/ijmb", "IJMB A-Level", "cap", { short: "IJMB" }) : null,
    // v1.12.3: for every learner the studio takes Review's place on a phone (flashcards stay on Today / the Overview,
    // and Review stays in the side bar on a computer).
    // v1.24: Helpers, Law and Get to know me are one place, the Desk (with tabs along its top).
    state.user && (learnerType() || admin) && (featureOn("helpers") || featureOn("knowMe")) ? tab("helpers", featureOn("helpers") ? "/helpers" : "/know-me", DESK_NAME(), "sparkle", { cls: "tab-wide" }) : null,
    // v1.30 Simrah Law on its own.
    state.user && (learnerType() || admin) && featureOn("law") ? tab("law", "/law", "Simrah Law", "scale", { cls: "tab-wide", short: "Law" }) : null,
    // v1.61 Brain training and Simrah Translate.
    state.user && featureOn("games") ? tab("games", "/games", "Brain training", "puzzle", { cls: "tab-wide" }) : null,
    state.user && featureOn("translate") ? tab("translate", "/translate", "Translate", "globe", { cls: "tab-wide" }) : null,
    // v1.60 Identify with Simrah (a photo of a plant, insect, fish or animal).
    state.user && featureOn("identify") ? tab("identify", "/identify", "Identify", "camera", { cls: "tab-wide" }) : null,
    // v1.59 Chef Simrah (v2.33: for everyone, unless an administrator switches it off).
    state.user && featureOn("chef") ? tab("chef", "/chef", "Chef Simrah", "flame", { cls: "tab-wide", short: "Chef" }) : null,
    // Reset & Rise: recovery information and private learner support.
    state.user && featureOn("recovery") ? tab("newlife", "/new-life", "Reset & Rise", "heart", { cls: "tab-wide", short: "Reset" }) : null,
    // v1.43 Build Lab sits with My Path (Grow).
    careerOn ? tab("buildlab", "/growth", "Build Lab", "layers", { cls: "tab-wide" }) : null,
    state.user && featureOn("news") ? tab("news", "/library/news", "Simrah News", "news", { cls: "tab-wide" }) : null,
    tab("records", "/record", "Study records", "paper", { cls: "tab-wide" }),
    featureOn("focus") ? tab("focus", "/focus", "Focus", "target", { cls: "tab-wide" }) : null,
    tab("solve", "/solve", "Solve", "scan", { cls: "tab-solve" }),
    state.config?.features?.myFaith !== false && seesChristian(state.user?.profile, admin ? "admin" : "") ? tab("faith", "/faith", "My Faith", "cross", { cls: "tab-islamic", short: "Faith" }) : null, // v2.92
    books ? tab("deen", "/deen", "My Deen", "crescent", { cls: "tab-islamic", short: "Deen" }) : null,
    // v1.12: administrators can open every part of the app from the side bar, whatever their own profile says.
    admin && !school ? tab("school", "/school", "School hub", "school", { cls: "tab-wide" }) : null,
    // v1.34 modules an administrator placed in the menus: in the side bar on a computer (in the trays on a phone).
    ...(state.config?.modules || []).filter((m) => m.place === "grow" || m.place === "study").map((m) => tab(`mod-${m.slug}`, `/m/${m.slug}`, m.name, m.icon, { cls: "tab-wide" })),
    admin ? tab("admin", "/admin", "Administration", "shield", { cls: "tab-wide" }) : null,
    tab("me", "/me", "Profile", "user"),
    productOf(state.config.company, { cls: "side-product", size: 128 }),
  );
}

/** Working learners get the more formal look and wording, secondary school students a brighter one. */
function applyRole() {
  const root = document.documentElement;
  if (learnerType() === "self-employed") root.dataset.role = "self-employed";
  else if (isPro()) root.dataset.role = "professional";
  else if (isSecondary()) root.dataset.role = "secondary";
  else delete root.dataset.role;
  paintStatusBar();
}

/**
 * The phone's status bar (clock, battery) takes its colour from the page. It is kept the same as the app's top bar,
 * so the two read as one strip instead of two shades stacked on each other.
 */
/** A CSS colour (even a colour-mix) as #rrggbb, for the phone's status bar. Read from the computed style, no canvas. */
function resolveColour(value) {
  try {
    const probe = document.createElement("span");
    probe.style.cssText = "position:absolute;visibility:hidden;color:" + value;
    document.documentElement.append(probe);
    const resolved = getComputedStyle(probe).color;
    probe.remove();
    const n = (resolved.match(/-?\d*\.?\d+/g) || []).map(Number);
    if (n.length < 3) return "";
    const srgb = resolved.startsWith("color(");
    const [r, g, b] = n.slice(0, 3).map((x) => Math.max(0, Math.min(255, Math.round(srgb ? x * 255 : x))));
    return "#" + [r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("");
  } catch { return ""; }
}
function paintStatusBar() {
  const root = document.documentElement;
  const dark = root.dataset.theme === "dark" || (root.dataset.theme === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  const inApp = !!document.querySelector(".shell");
  let colour = !inApp ? "#062a4a" : isPro() ? "#0a2540" : dark ? "#0a2740" : "#ffffff";
  if (inApp && root.dataset.skin) colour = resolveColour(isPro() ? "var(--sk-2)" : "var(--surface)") || colour;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", colour);
}
let barTimer = 0;
window.addEventListener("themechange", () => { clearTimeout(barTimer); barTimer = setTimeout(paintStatusBar, 150); });

/**
 * An administrator can ask every phone to reload (after an update). Each device remembers the last request it saw, so
 * a brand-new device just notes it and a reload happens only once per request.
 */
function checkForcedRefresh(cfg) {
  // v2.45.3 a phone that has never seen a forced update notes "none yet", so the first one still reaches it
  if (!cfg.refreshAt) { try { if (!localStorage.getItem("refresh-seen")) localStorage.setItem("refresh-seen", "0"); } catch { /* storage blocked */ } return; }
  try {
    const seen = localStorage.getItem("refresh-seen");
    localStorage.setItem("refresh-seen", cfg.refreshAt);
    if (seen && seen < cfg.refreshAt && navigator.onLine !== false) hardRefresh(cfg.version);
  } catch { /* storage blocked: skip */ }
}

/**
 * v1.12.3: a reload that really brings in the new version. It asks for the new service worker, gives it a few
 * seconds to take over, drops saved copies of older versions of the app, then reloads.
 */
let refreshing = false;
export async function hardRefresh(version) {
  if (refreshing) return;
  refreshing = true;
  // v2.45.3 say what is happening instead of a sudden blank reload
  try { document.body.append(h("div", { class: "app-updating", role: "status" }, h("div", null, scene("updating", { size: 260 }), h("b", null, "Updating Simrah"), h("small", null, version ? `Version ${version}` : "The latest version")))); } catch { /* reload anyway */ }
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.update().catch(() => {});
      if (reg.installing || reg.waiting) {
        await new Promise((ok) => {
          const t = setTimeout(ok, 8000);
          navigator.serviceWorker.addEventListener("controllerchange", () => { clearTimeout(t); ok(); }, { once: true });
        });
      }
    }
    // Keep the previous shell until the replacement worker activates. Its install handler copies
    // unchanged files by fingerprint; activation removes old shell caches after the new one is ready.
  } catch { /* reload anyway */ }
  location.reload();
}

/**
 * v1.12.3: while the app is open (and whenever it comes back to the screen), check for an update or a
 * "make everyone reload" from an administrator. A detected release refreshes the client once onto matching assets.
 */
let bootVersion = null;
const VERSION_RELOAD_KEY = "lws-version-reloaded";
async function checkVersion() {
  if (document.hidden || navigator.onLine === false || refreshing) return;
  try { await onVersion(await (await fetch("/api/version", { cache: "no-store", credentials: "same-origin" })).json()); }
  catch { /* offline or the server is restarting */ }
}
/** What the server said about the live version and the last forced update: reload once onto the new one if needed. */
let serverVersion = "";
async function onVersion(v) {
  if (!v || refreshing) return;
  if (v.version) serverVersion = v.version;
  {
    bootVersion ??= state.config?.version || v.version;
    checkForcedRefresh(v);
    if (v.version && v.version !== bootVersion) {
      updated = true;
      // An old open screen can receive data from the new server. Refresh it once as
      // soon as the new version is detected; the session guard prevents stale cached
      // config from causing a reload loop on a slow or interrupted connection.
      try {
        if (sessionStorage.getItem(VERSION_RELOAD_KEY) !== v.version) {
          sessionStorage.setItem(VERSION_RELOAD_KEY, v.version);
          await hardRefresh(v.version);
          return;
        }
      } catch { /* Storage blocked: retain the usual reload-on-next-navigation path. */ }
    }
  }
}
// v1.28: every 5 minutes (15 with the data saver on) instead of every minute, to spare mobile data.
let lastCheck = 0;
setInterval(() => { if (Date.now() - lastCheck >= (lowData() ? 15 : 5) * 60_000) { lastCheck = Date.now(); checkVersion(); } }, 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) { checkVersion(); refreshAccess(); } });
// v1.65.2 an administrator gives or takes away a part of the app: a phone left open picks it up when it comes back to
// the screen (at most once a minute), and redraws the menus only when something changed.
let accessAt = Date.now();
async function refreshAccess() {
  if (!state.user || !navigator.onLine || Date.now() - accessAt < 60_000) return;
  accessAt = Date.now();
  const before = JSON.stringify([state.config?.features, state.config?.given, state.config?.modules]);
  try { await refreshUser(); } catch { return; }
  if (JSON.stringify([state.config?.features, state.config?.given, state.config?.modules]) !== before) render();
}
window.addEventListener("online", () => checkVersion());

/*
 * v2.45.3 "Update everyone now" reaches open apps in seconds. While the app is on screen it keeps one quiet request
 * open (/api/version/wait answers as soon as an administrator forces an update or a new version starts, or after 25 s
 * with nothing to say), and every API answer carries the same news in its headers. The data saver keeps the old
 * every-15-minutes check instead.
 */
let waiting = false;
async function waitForUpdates() {
  if (waiting) return;
  waiting = true;
  let fails = 0;
  try {
    while (!document.hidden && navigator.onLine !== false && !refreshing && !lowData()) {
      let since = "";
      try { since = localStorage.getItem("refresh-seen") || ""; } catch { /* storage blocked */ }
      if (since === "0") since = "";
      const v = serverVersion || bootVersion || state.config?.version || "";
      const t0 = Date.now();
      try {
        const r = await fetch(`/api/version/wait?since=${encodeURIComponent(since)}&v=${encodeURIComponent(v)}`, { cache: "no-store", credentials: "same-origin" });
        if (!r.ok) throw new Error(String(r.status));
        await onVersion(await r.json());
        fails = 0;
        if (Date.now() - t0 < 3000) await new Promise((ok) => setTimeout(ok, 10_000)); // news that changed nothing: don't spin
      } catch { fails++; await new Promise((ok) => setTimeout(ok, fails <= 12 ? 5000 : 30_000)); } // the server is restarting (an update is going in): ask again soon
    }
  } finally { waiting = false; }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) waitForUpdates(); });
window.addEventListener("online", () => waitForUpdates());
// a moment later, so the administrator's own "Update everyone now" can mark this phone as already up to date first
window.addEventListener("simrah:server", (e) => { const d = e.detail || {}; if (d.refreshAt || d.version) setTimeout(() => onVersion({ version: d.version, refreshAt: d.refreshAt || null }), 1500); });
setTimeout(() => waitForUpdates(), 4000);

/** Shown to learners (not administrators) while maintenance mode is on. */
function maintenanceScreen(m) {
  document.getElementById("app").replaceChildren(h("div", { class: "boot maint" }, h("div", { class: "center" },
    h("span", { class: "maint-ico" }, icon("lock")),
    h("h2", null, "Back soon"),
    h("p", null, m.message || "We're making a quick improvement. Please check back shortly."),
    h("button", { class: "btn", onclick: () => location.reload() }, icon("refresh"), "Check again"))));
}

export async function refreshUser({ fresh = true } = {}) {
  const cfg = await api.get("/api/config" + (fresh ? "?fresh=" + Date.now() : ""));
  state.config = cfg;
  setSlogan(cfg?.slogan);
  if (cfg?.extraReciters?.length) import("./deen/reciterMoods.js").then((m) => m.setExtraReciters(cfg.extraReciters)).catch(() => {}); // v2.65
  setNaturalVoice(!!cfg.voice?.natural);
  setHearing(!!cfg.voice?.hear); // v1.56 Hausa speech is written down on the server
  // v1.24: an administrator can view the app as a kind of learner, on this phone only (Developer → View as).
  state.user = cfg.user ? applyViewAs(cfg.user) : cfg.user;
  applyRole();
  startLook({ account: cfg.user?.profile?.look, defaults: cfg.look });
  applyCustom(cfg.custom); // v1.34 the administrator's stylesheet and word changes
  // v1.41 the Android and iPhone apps: no plan buying unless allowed (store rules), and notification taps open their page.
  document.documentElement.classList.toggle("no-sell", !sellsHere(cfg));
  startNative(go);
  checkForcedRefresh(cfg);
  if (cfg.user) claimDevice(cfg.user.id);
  // v1.30 an open app plays the chosen prayer alarm or azkar sound when the notification arrives.
  if (cfg.user && cfg.features?.myDeen !== false) import("./deen/alarmPlayer.js").then((m) => m.listenForAlarms()).catch(() => {});
  return cfg;
}

/** Sends anything done offline, then refreshes the saved copies of the learner's courses. */
let lastSync = 0;
export async function syncNow({ force = false } = {}) {
  if (!state.user || !online()) return;
  await flush();
  await flushDeen();
  await sendAll(); // v3.4 everything else changed with no internet (outbox.js)
  if (!force && Date.now() - lastSync < 60_000) return;
  lastSync = Date.now();
  try {
    await syncCourses(await api.get("/api/packs", { noOffline: true }), { force });
    if (state.user) import("./offlineReady.js").then((m) => m.autoReady(state.user, state.config?.features)).catch(() => {}); // v3.4 pages made ready ahead of time
  } catch { /* offline again, or signed out */ }
}

document.addEventListener("click", (e) => {
  const a = e.target.closest("a[href]");
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || a.target) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin || !("link" in a.dataset)) return;
  e.preventDefault();
  go(url.pathname + url.search);
});
window.addEventListener("simrah:pass", (e) => { if (state.user && state.user.role !== "admin") import("./passes.js").then((m) => m.passSheet(e.detail)).catch(() => {}); }); // v2.97
let puttingBack = 0;
window.addEventListener("popstate", () => {
  if (Date.now() - puttingBack < 400) { puttingBack = 0; return; }
  if (closeTopLayer()) { puttingBack = Date.now(); history.go(1); return; } // v2.97 Back closes an open sheet or menu, and stays on the page
  if (!entryKey()) history.replaceState({ ...(history.state || {}), k: newKey() }, "");
  restoreTo = scrollAt[entryKey()] || 0;
  render();
});
let clearingSignedOut = false;
window.addEventListener("signedout", async () => {
  if (clearingSignedOut) return;
  clearingSignedOut = true;
  const wasSignedIn = !!state.user;
  state.user = null;
  applyRole();
  try { await clearOffline({ keepWaiting: true }); } catch { /* never leave the app stuck on an expired session */ }
  navigator.serviceWorker?.controller?.postMessage("clear-data");
  if (wasSignedIn) {
    toast("Please sign in again.");
    go("/login", { replace: true });
  }
  clearingSignedOut = false;
});
initCraft();
// v3.6 the small designs of fine.js, and pulling a page down to load it again. Not where something is being written, drawn or played.
initFine({ calm, host: document.getElementById("toast"), numbers: ".stat-tile .st-value, .stat > b, .big-num, .adm-learner-stats b, .hh-stats b" });
try { if (localStorage.getItem("side-folded") === "1") document.documentElement.classList.add("side-folded"); } catch { /* private window */ }
const again = async () => { if (navigator.onLine) await syncNow().catch(() => {}); await render(); };
pullToRefresh({ run: again, can: (t) => { const m = document.getElementById("main"); return !!m && !!state.user && !document.querySelector(".modal-back, .cxs-panel, .sc, .is-full, .immersive") && !document.body.matches(".ch-on, .of-on, .smp-immersed") && !t.closest?.("input, select, canvas, video, iframe, [data-nopull]") && !m.querySelector("textarea, [contenteditable=true], canvas:not([hidden]), video, iframe") && ![...m.querySelectorAll("input")].some((i) => i.value && !/checkbox|radio|range|hidden|color/.test(i.type)); } });
addEventListener("simrah:again", again);
const searchButton = () => [".sn-find", ".topbar .cxs-open"].map((s) => document.querySelector(s)).find((x) => x?.getClientRects().length);
document.addEventListener("keydown", (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.defaultPrevented || !state.user || document.querySelector(".modal-back, .cxs-panel, .sc")) return; const k = e.key.toLowerCase(), typing = e.target.closest?.("[contenteditable=true], textarea, .od, .dw");
  if (k === "k" && !typing) { const b = searchButton(); if (b) { e.preventDefault(); import("./searchPop.js").then((m) => m.openSearch(b, { middle: true })); } }
  if (k === "b" && !typing && document.querySelector(".side-v3")?.getClientRects().length && innerWidth >= 900) { e.preventDefault(); import("./searchPop.js").then((m) => m.foldSide()); }
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || e.target.closest?.("input, textarea, select, [contenteditable]") || document.querySelector(".modal-back")) return;
  const b = searchButton(); if (b) { e.preventDefault(); b.click(); }
});
window.addEventListener("scroll", () => { document.querySelector(".topbar")?.classList.toggle("scrolled", scrollY > 4); if (!restoring) keepScroll(); tuckOnScroll(); }, { passive: true });
// v2.38 the phone's bottom bar gets out of the way: it slides down while you scroll down or type, and comes back when
// you scroll up, reach the end of the page or close the keyboard.
let lastY = 0, typing = false;
const tuck = (on) => document.body.classList.toggle("nav-tucked", on);
function tuckOnScroll() {
  if (typing) return;
  const y = scrollY, end = y + innerHeight >= document.documentElement.scrollHeight - 40;
  if (y > lastY + 10 && y > 90 && !end) tuck(true); else if (y < lastY - 10 || end || y < 40) tuck(false);
  if (Math.abs(y - lastY) > 10) lastY = y;
}
const isField = (el) => el && (el.matches?.("input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file]), textarea, select") || el.isContentEditable);
document.addEventListener("focusin", (e) => { if (isField(e.target) && matchMedia("(pointer: coarse)").matches) { typing = true; tuck(true); } });
document.addEventListener("focusout", () => setTimeout(() => { if (!isField(document.activeElement)) { typing = false; tuck(false); } }, 160));
window.addEventListener("online", () => { toast("Back online"); syncNow(); });
window.addEventListener("offline", () => toast("You're offline. What is saved on this phone still works."));
window.addEventListener("maintenance", (e) => maintenanceScreen({ message: e.detail }));
window.addEventListener("synced", (e) => toast(`${e.detail} change${e.detail === 1 ? "" : "s"} you made offline ${e.detail === 1 ? "is" : "are"} saved`));

// Theme: follow the system unless the learner picked one.
wearMode();

// Colours, wallpaper and layout the learner chose: applied now from this device, then settled once the account is known.
startLook({});
let lookTimer = 0;
onLookSaved((look) => {
  clearTimeout(lookTimer);
  lookTimer = setTimeout(() => { if (state.user) api.patch("/api/me", { profile: { look } }, { noOffline: true }).catch(() => {}); }, 1200);
});

// The service worker is what lets the app open with no connection (it needs https, or localhost while developing).
// v1.48 it is registered once the app knows its version. Before, it was registered before the version was loaded, so
// every release used the same worker version ("0.0.0") and the same saved copy of the app: an update rewrote that copy
// while the old worker was still serving it, and a file that failed to download stayed old. Phones then mixed old and
// new code ("Cannot read properties of undefined") until the app data was cleared.
const swOk = "serviceWorker" in navigator && (location.protocol === "https:" || ["localhost", "127.0.0.1"].includes(location.hostname));
const hadWorker = swOk && !!navigator.serviceWorker.controller;
function registerWorker(version) {
  if (!swOk || !/^\d+\.\d+\.\d+$/.test(version || "")) return;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadWorker) return;
    updated = true;
    // A new worker now owns the shell. Reload once so Home and its lazy-loaded screens use one release.
    try {
      if (sessionStorage.getItem("lws-worker-reloaded") === version) return;
      sessionStorage.setItem("lws-worker-reloaded", version);
    } catch { /* a single controllerchange cannot loop on the same page */ }
    location.reload();
  }, { once: true });
  navigator.serviceWorker.register(`/sw.js?v=${encodeURIComponent(version)}`).catch((error) => console.warn("[app update] service worker registration", error));
}

/**
 * v1.48 when a screen breaks in the code itself (not a server answer), the phone may be holding a mix of two versions.
 * Drop the saved copies of the app (not the learner's saved courses or recitations), fetch the worker again and reload.
 * Once per version and screen, so a real fault shows its message instead of reloading for ever.
 */
export async function repairApp({ force = false } = {}) {
  const key = `${state.config?.version || ""}:${location.pathname}`;
  try {
    if (!force && sessionStorage.getItem("lws-repaired") === key) return false;
    sessionStorage.setItem("lws-repaired", key);
  } catch { if (!force) return false; }
  try { for (const k of await caches.keys()) if (k.startsWith("lwm-shell-") || k.startsWith("studyloop-")) await caches.delete(k); } catch { /* no caches */ }
  try { await (await navigator.serviceWorker?.getRegistration())?.update(); } catch { /* reload anyway */ }
  location.reload();
  return true;
}

(async () => {
  try {
    await refreshUser({ fresh: false }); // at start-up the saved copy is fine, so the app opens with no connection
  } catch (e) {
    document.getElementById("app").replaceChildren(h("div", { class: "boot" }, h("div", { class: "center" }, h("p", null, e.message), h("button", { class: "btn", onclick: () => location.reload() }, "Retry"))));
    return;
  }
  registerWorker(state.config?.version);
  if (state.config?.maintenance?.on && state.user?.role !== "admin" && !/^\/(login|join)/.test(location.pathname)) return maintenanceScreen(state.config.maintenance);
  render();
  // v2.51 files opened with Simrah ("Open with" on a computer, the Share sheet on a phone) go to the player or the reader.
  if (state.user) import("./fileInbox.js").then((m) => m.startInbox(go)).catch(() => {});
  window.__simrahBooted?.(); // v2.42.3 the boot guard (js/boot-guard.js) can stand down
  startDataMeter();
  // Once the first screen is up: send offline work and save the courses for offline use.
  setTimeout(() => syncNow(), 2500);
  setTimeout(checkVersion, 4000);
  // v2.42.2 Docs ready for offline, on Wi-Fi only. v2.42.3 loaded when needed: a new name imported at the top of this
  // file stops the whole app from starting when a phone still has the previous release's offline.js.
  setTimeout(() => state.user && import("./offline.js").then((m) => m.warmDocs?.({ wifiOnly: true })).catch(() => {}), 9000);
})();
