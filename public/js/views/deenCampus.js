import { api } from "../api.js";
import { go, state } from "../main.js";
import { companionFace, confetti, h, icon, toast } from "../ui.js";
import { KINDS } from "../deen/together.js";
import { ACADEMY_AR_NAME, ACADEMY_NAME, ACADEMY_SHORT_NAME, facultyById, facultyOfSubject } from "../deen/faculties.js";
import { deenData, deenHead, first, forgetDeen } from "./deen.js";
import { heading, openExport } from "../export.js";
import { deenSchoolSaved, removeDeenSchool, saveDeenSchool } from "../deenOffline.js";
import { lowData } from "../datameter.js";

/*
 * v1.30 Deen Academy as one place (My Deen → Deen Academy). What used to be the Learn and Together tabs, together:
 *   on my own  the school's nine subjects (v1.48, no timeline), Ask Simrah, hadith, the Names
 *   as a couple   Nikah circles (Mawaddah wa Rahmah)
 *   as a family   Usrah circles
 * A learner can be in all three at once. Everyone enrols first (learners from before 1.30 too, keeping their
 * progress): how they'll learn, where they are, what they want to achieve and improve, and their time. Then a welcome.
 */
export const PATHS = {
  individual: { name: "On my own", sub: "Talib al-'ilm", ar: "طَالِبُ الْعِلْم", ic: "user", blurb: "Every area of Islam in nine subjects, with the classic books, at your own pace, and questions answered with the evidence." },
  couple: { name: KINDS.couple.name, sub: `${KINDS.couple.sub} · for couples`, ar: KINDS.couple.ar, ic: "rings", blurb: KINDS.couple.blurb },
  family: { name: KINDS.family.name, sub: `${KINDS.family.sub} · for the family`, ar: KINDS.family.ar, ic: "family", blurb: KINDS.family.blurb },
};
const LEVELS = [["new", "New to practising", "Just starting, or coming back"], ["basics", "I know the basics", "I pray, and want to understand more"], ["practising", "Practising", "I keep the five and want to grow"], ["studied", "I've studied before", "With a teacher or at an Islamiyya"]];
const QURAN_LEVELS = [["none", "I can't read Arabic yet"], ["slow", "I read slowly"], ["well", "I read well"], ["memorising", "I'm memorising"]];
const PRAYER_LEVELS = [["working", "Working on the five"], ["five", "I pray all five"], ["sunnah", "The five and the sunnah prayers"]];
export const GOALS = {
  prayer: ["Pray better, with khushu'", "mosque", "salah"], quran: ["Read and understand the Qur'an", "quran", "quran"], understand: ["Understand my religion", "bulb", "aqidah"],
  aqidah: ["Strengthen my belief", "star", "aqidah"], fiqh: ["Know the rulings I need", "scale", "taharah"], character: ["Better character", "heart", "akhlaq"],
  heart: ["Purify my heart", "sparkle", "tazkiyah"], family: ["A blessed marriage and home", "rings", "family"], children: ["Raise righteous children", "family", "family"],
  money: ["Halal money and business", "coins", "finance"], arabic: ["Learn Arabic", "book", "arabic"], seerah: ["Know the Prophet ﷺ", "scroll", "seerah"], dawah: ["Share Islam well", "chat", "dawah"],
};
const STRUGGLES = [["time", "Finding time"], ["consistency", "Staying consistent"], ["understanding", "Understanding what I read"], ["arabic", "The Arabic"], ["environment", "People around me"], ["doubts", "Questions and doubts"], ["teacher", "No teacher near me"]];
const MINUTES = [5, 10, 20, 30, 45];
const TIMES = [["fajr", "After Fajr"], ["morning", "Morning"], ["afternoon", "Afternoon"], ["maghrib", "After Maghrib"], ["night", "Night"]];
const LANGS = [["en", "English"], ["ha", "Hausa explanations too"], ["both", "Both, when there are recordings"]];
const timeName = (k) => (TIMES.find(([id]) => id === k)?.[1] || "").toLowerCase();

/*
 * v1.57 Deen Academy home was one long page (student card, school card, explainer, up next, tools, then the Nikah
 * and Usrah sections with their big cards). Now the home is three doors, one for each school the learner is in, with
 * only the very next step on each; each school has its own page:
 *   /deen/school/mine    on my own: progress, up next, subjects, the hadith library, Ask and the tools
 *   /deen/school/nikah   the learner's Nikah circles, and starting one
 *   /deen/school/usrah   the learner's Usrah circles, and starting one
 */
export const SCHOOL_PAGE = { individual: "/deen/school/mine", couple: "/deen/school/nikah", family: "/deen/school/usrah" };
const DOOR_TONE = { individual: "emerald", couple: "rose", family: "teal" };

/** Deen Academy pane of My Deen, and the /deen/school page: the student strip and a door to each school. */
export function campus(d) {
  const box = h("div", { class: "dn-stack dn-campus" });
  const e = d.school?.enrol;
  if (!e) { box.append(enrolGate(d)); return box; }
  const p = d.school?.program || { done: d.school?.done || 0, total: d.school?.total || 0 };
  const invites = h("div", { class: "dn-stack" });
  const doors = Object.fromEntries(e.paths.map((k) => [k, door(k, k === "individual" ? doorIndividual(p) : { line: "Loading your circles…" })]));
  box.append(studentStrip(e), invites, h("div", { class: "dn-doors" }, Object.values(doors)));
  if (e.paths.some((k) => k !== "individual")) {
    api.get("/api/usrah").then((r) => {
      invites.replaceChildren(...r.invites.map((i) => inviteRow(i)));
      for (const k of ["couple", "family"]) if (doors[k]) doors[k].replaceWith(doors[k] = door(k, doorCircles(k, r.groups.filter((g) => g.kind === k))));
    }).catch(() => { for (const k of ["couple", "family"]) if (doors[k]) doors[k].replaceWith(doors[k] = door(k, { line: "Open to see your circles." })); });
  }
  // v1.63.1 a school the learner hasn't joined shows as the same big door, with "Enrol", not a small + chip
  const others = Object.keys(PATHS).filter((k) => !e.paths.includes(k));
  if (others.length) box.append(h("p", { class: "dn-join-head" }, "Also open to you"), h("div", { class: "dn-doors" }, others.map((k) => joinDoor(e, k))));
  box.append(h("p", { class: "tiny muted center" }, h("a", { href: "/deen/school/enrol?edit=1", "data-link": "" }, "Change my enrolment"), " · Written from the Qur'an, the Sunnah and the books of fiqh, the Maliki school first."));
  return box;
}

const inviteRow = (i) => h("a", { class: "card flat dn-invite", href: "/deen/together", "data-link": "" }, icon(i.kind === "couple" ? "rings" : "family"), h("div", { class: "grow" }, h("b", null, `${i.from} invited you`), h("small", null, `${i.name} · as ${i.role}`)), h("span", { class: "pill accent" }, "Answer"));

const JOIN_LINE = { individual: "Nine subjects, at your own pace.", couple: "72 lessons as a couple, with a diploma.", family: "72 lessons as a family, with a diploma." };
/** A door to a school the learner isn't in yet: one tap adds it to their enrolment and opens it. */
function joinDoor(e, k) {
  const el = door(k, { line: JOIN_LINE[k], action: "Enrol", href: "#" });
  el.classList.add("dn-door-new");
  el.addEventListener("click", async (ev) => {
    ev.preventDefault(); ev.stopPropagation();
    if (el.dataset.busy) return;
    el.dataset.busy = "1";
    try { await api.post("/api/deen/school/enrol", { ...e, paths: [...e.paths, k] }); forgetDeen(); toast(`Bismillah. You've joined ${PATHS[k].name} too.`); go(SCHOOL_PAGE[k]); } catch (err) { toast(err.message); delete el.dataset.busy; }
  });
  return el;
}

/** A slim student line: name, number and schools, instead of the big card. */
function studentStrip(e) {
  return h("a", { class: "dn-strip", href: "/deen/school/enrol?edit=1", "data-link": "", title: "Your enrolment" },
    h("span", { class: "dn-strip-seal" }, icon("cap")),
    h("div", { class: "grow" }, h("b", null, state.user?.name || first()), h("small", null, `${e.no} · ${e.minutes} min a day, ${timeName(e.time)}`)),
    h("span", { class: "dn-strip-ar", dir: "rtl", lang: "ar" }, "مَدْرَسَةُ الدِّين"));
}

/** One school's door: its name, a ring or count, and the one thing to do next. */
function door(k, { n = null, total = null, line = "", action = "", badge = "", href = null }) {
  const x = PATHS[k];
  const pct = total ? Math.round((n / total) * 100) : 0;
  return h("a", { class: `dn-door tone-${DOOR_TONE[k]}`, href: href || SCHOOL_PAGE[k], ...(href ? {} : { "data-link": "" }) },
    h("div", { class: "dn-door-top" },
      h("span", { class: "dn-door-ico" }, icon(x.ic)),
      h("div", { class: "grow" }, h("small", null, k === "individual" ? "Deen Academy" : k === "couple" ? "Nikah Academy · for couples" : "Usrah Academy · for the family"), h("b", null, x.name)),
      total ? h("span", { class: "dn-door-ring", style: { "--p": `${pct}%` } }, h("b", null, String(n)), h("small", null, `/${total}`)) : badge ? h("span", { class: "pill accent" }, badge) : h("span", { class: "dn-door-ar", dir: "rtl", lang: "ar" }, x.ar)),
    h("div", { class: "dn-door-next" }, h("span", { class: "grow" }, line), h("span", { class: "dn-door-go" }, action || "Open", icon("next"))));
}
function doorIndividual(p) {
  const next = p.upNext?.[0] || p.next;
  return { n: p.done, total: p.total, line: p.complete ? "Every subject passed. MashaAllah!" : next ? `${p.done ? "Next" : "First"}: ${next.title}` : "Your lessons are being prepared.", action: p.complete ? "Certificate" : p.done ? "Continue" : "Start" };
}
function doorCircles(k, groups) {
  if (!groups.length) return { line: k === "couple" ? "Start a circle and invite your spouse." : "Start your family circle and invite everyone.", action: "Start" };
  const live = groups.find((g) => g.open);
  const best = groups.slice().sort((a, b) => b.done - a.done)[0];
  if (groups.length === 1) return { n: best.done, total: best.total, line: live ? `${live.name}: a lesson is ${live.open.status === "live" ? "live now" : "gathering"}` : `${best.name} · ${best.done} of ${best.total} lessons together`, action: live ? "Join" : "Open" };
  return { badge: `${groups.length} circles`, line: live ? `${live.name}: a lesson is ${live.open.status === "live" ? "live now" : "gathering"}` : groups.map((g) => g.name).join(", "), action: live ? "Join" : "Open" };
}

/* ---------- v1.58 the learner's report: lessons passed and a summary, as PDF or Word ---------- */
const day = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "");
const runs = (text, b = false) => [{ text: String(text ?? ""), ...(b ? { b: true } : {}) }];
const table = (head, rows) => ({ t: "table", rows: [{ head: true, cells: head.map((x) => runs(x, true)) }, ...rows.map((r) => ({ cells: r.map((x) => runs(x)) }))] });
export function reportDoc(r) {
  const blocks = [
    { t: "p", runs: [{ text: r.academyName || ACADEMY_NAME, b: true }, { text: ` · ${r.academyArabicName || ACADEMY_AR_NAME}` }] },
    { t: "p", runs: [{ text: "Student: ", b: true }, { text: r.name || "" }, { text: "   Student number: ", b: true }, { text: r.number || "–" }, { text: "   Enrolled: ", b: true }, { text: day(r.enrolled) || "–" }] },
    { t: "p", runs: [{ text: "Report made: ", b: true }, { text: day(r.at) }] },
    heading("Summary"),
    ...r.summary.map((x) => ({ t: "p", runs: runs(x) })),
    heading("Subjects"),
    table(["Subject", "Lessons passed", "Average", "Module exams"], r.subjects.map((s) => [s.title, `${s.done} of ${s.total}`, s.average == null ? "–" : `${s.average}%`, s.exams ? `${s.examsPassed} of ${s.exams}` : "–"])),
  ];
  const mods = r.stages.flatMap((st) => st.modules.filter((m) => m.exam != null).map((m) => [`Stage ${st.n}: ${st.title}`, m.subjectTitle, `${m.exam}%`, m.grade || "–"]));
  if (mods.length) blocks.push(heading("Module exams"), table(["Stage", "Subject", "Best score", "Grade"], mods));
  const withLessons = r.subjects.filter((s) => s.lessons.length);
  if (withLessons.length) {
    blocks.push(heading("Lessons passed"));
    for (const s of withLessons) blocks.push(heading(`${s.title} (${s.lessons.length})`, 3), table(["Lesson", "From", "Score", "Date"], s.lessons.map((l) => [l.title, l.from, `${l.score}%`, day(l.at) || "–"])));
  }
  if (r.together.length) blocks.push(heading("Studied together"), table(["Academy", "Subject", "Lesson", "Score", "Date"], r.together.map((x) => [x.academy, x.subject, x.title, `${x.score}%`, day(x.at)])));
  const academyName = r.academyName || ACADEMY_NAME;
  return { title: `${academyName} report: ${r.name || ""}`.trim(), kind: academyName, blocks };
}
/** A button that fetches the report and opens Save as PDF or Word. */
export function reportButton({ cls = "btn soft block", label = "My report: lessons passed and a summary (PDF / Word)" } = {}) {
  const b = h("button", { class: cls, type: "button" }, icon("download"), label);
  b.addEventListener("click", async () => {
    b.disabled = true;
    try { const r = await api.get("/api/deen/school/report"); openExport(reportDoc(r)); } catch (e) { toast(e.message); }
    b.disabled = false;
  });
  return b;
}

/**
 * v1.64 Deen Academy on this phone: one tap keeps every written lesson (in the language the learner reads in), the
 * subjects, the transcript and the report, so the school opens and reads with no connection. Once saved, it is kept up
 * to date by itself every few days when the phone is online (not with the data saver on).
 */
let refreshing = false;
export function schoolOfflineCard({ compact = false } = {}) {
  const box = h("section", { class: "card dn-offline" + (compact ? " compact" : "") });
  const ago = (iso) => { const d = Math.round((Date.now() - Date.parse(iso)) / 86400_000); return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`; };
  const run = async (quiet = false) => {
    const bar = h("i", { class: "dn-offline-bar" }, h("i"));
    const note = h("small", { "aria-live": "polite" }, "Preparing…");
    const ctl = new AbortController();
    if (!quiet) box.replaceChildren(h("div", { class: "dn-offline-head" }, h("span", { class: "dn-offline-ic" }, icon("download")), h("div", { class: "grow" }, h("b", null, "Saving Deen Academy on this phone"), note)), bar,
      h("button", { class: "btn ghost small", type: "button", onclick: () => ctl.abort() }, "Stop"));
    try {
      const r = await saveDeenSchool({ signal: ctl.signal, onProgress: (d, t) => { bar.firstChild.style.width = `${Math.round((d / t) * 100)}%`; note.textContent = `${d} of ${t}`; } });
      if (!quiet) toast(ctl.signal.aborted ? "Stopped. What was saved stays." : r.failed ? "Most of the school is saved. Try again to finish." : "Deen Academy is on your phone");
    } catch (e) { if (!quiet) toast(e.message); }
    draw();
  };
  const draw = () => {
    const s = deenSchoolSaved();
    box.replaceChildren(
      h("div", { class: "dn-offline-head" },
        h("span", { class: "dn-offline-ic" + (s ? " on" : "") }, icon(s ? "check" : "download")),
        h("div", { class: "grow" },
          h("b", null, s ? "Deen Academy works offline" : "Read Deen Academy offline"),
          h("small", null, s ? `${s.lessons} lesson${s.lessons === 1 ? "" : "s"} saved ${ago(s.at)}${s.waiting ? `; ${s.waiting} not written yet are added once written` : ""}. Exams need a connection; your reading counts when you're back.`
            : "Keep every lesson, your subjects and your transcript on this phone, to read with no connection. Best on Wi-Fi."))),
      h("div", { class: "row", style: { gap: "8px", flexWrap: "wrap" } },
        h("button", { class: s ? "btn soft small" : "btn gold small", type: "button", onclick: async (e) => {
          if (navigator.onLine === false) return toast("You're offline. Connect and try again.");
          e.currentTarget.disabled = true;
          run();
        } }, icon(s ? "refresh" : "download"), s ? "Update" : "Save it on this phone"),
        s ? h("button", { class: "btn ghost small", type: "button", onclick: async () => { await removeDeenSchool(); toast("The saved lessons are off this phone"); draw(); } }, icon("trash"), "Remove") : null));
    return s;
  };
  const s = draw();
  // Kept up to date by itself: every three days, online, without the data saver.
  if (s && !refreshing && navigator.onLine !== false && !lowData() && Date.now() - Date.parse(s.at) > 3 * 86400_000) { refreshing = true; run(true).finally(() => { refreshing = false; }); }
  return box;
}

/* ---------- v1.57 each school's own page ---------- */
async function schoolPage({ main, setTitle }, k) {
  const x = PATHS[k];
  setTitle(x.name, "/deen/school");
  main.className = "main deen-main narrow";
  const d = await deenData({ fresh: true });
  if (mustEnrol(d)) return;
  const e = d.school.enrol;
  const back = h("a", { class: "dn-back-link", href: "/deen/school", "data-link": "" }, icon("back"), "All my schools");
  if (!e.paths.includes(k)) {
    return main.replaceChildren(back, pathHead(k), h("p", { class: "muted" }, x.blurb), joinChip(e, k));
  }
  if (k === "individual") {
    return main.replaceChildren(back, pathHead(k), schoolBlock(d, e), academyRecords(d), reportButton(), schoolOfflineCard(),
      h("h3", { class: "section-title" }, "More to learn"), ...individual(d, e).slice(1));
  }
  const list = h("div", { class: "dn-stack" }, h("p", { class: "muted small center" }, "Loading your circles…"));
  main.replaceChildren(back, list);
  try {
    const r = await api.get("/api/usrah");
    list.replaceChildren(...r.invites.filter((i) => i.kind === k).map(inviteRow), ...together(k, r.groups.filter((g) => g.kind === k)).flat().filter(Boolean));
  } catch (err) { list.replaceChildren(h("p", { class: "notice" }, err.message)); }
}
export const deenSchoolMine = (ctx) => schoolPage(ctx, "individual");
export const deenSchoolNikah = (ctx) => schoolPage(ctx, "couple");
export const deenSchoolUsrah = (ctx) => schoolPage(ctx, "family");

/** Keep official learner records reachable from the current Deen Academy home. */
function academyRecords(d) {
  const p = d.school?.program || {};
  const certificate = p.certificate
    ? h("a", { class: "btn soft", href: `/cert/${p.certificate.id}`, "data-link": "" }, icon("award"), "Open my certificate")
    : state.config.features?.certificates === false ? null
      : h("button", { class: "btn soft", type: "button", onclick: () => import("../deen/certPreview.js").then((m) => m.showDeenCertPreview({ learned: d.school?.learned || d.settings?.learned || {}, done: p.done || 0, total: p.total || 0, subjects: p.subjects?.length || 9, books: p.books || 0, modules: p.examsTotal || 0 })).catch((e) => toast(e.message || "The certificate preview couldn't open.")) }, icon("eye"), "Preview my certificate");
  return h("section", { class: "card stack dn-academy-records" },
    h("div", null, h("b", null, "My academic records"), h("p", { class: "small muted", style: { margin: "4px 0 0" } }, "View your transcript or preview the certificate you are working towards.")),
    h("div", { class: "row wrap", style: { gap: "8px" } },
      h("a", { class: "btn", href: "/deen/school/transcript", "data-link": "" }, icon("scroll"), "My transcript"), certificate));
}

function studentCard(e, d, { big = false } = {}) {
  return h("div", { class: "dn-student" + (big ? " big" : "") },
    h("div", { class: "dn-student-top" },
      h("span", { class: "dn-student-seal" }, icon("cap")),
      h("div", { class: "grow" }, h("small", null, "Student"), h("b", null, state.user?.name || first()), h("span", { class: "dn-student-no" }, e.no)),
      h("span", { class: "dn-student-ar", dir: "rtl", lang: "ar" }, "أكاديمية الدِّين")),
    h("div", { class: "dn-student-paths" }, e.paths.map((p) => h("span", { class: `pill dn-pp ${p}` }, icon(PATHS[p].ic), PATHS[p].name))),
    big ? null : h("small", { class: "dn-student-since" }, `Since ${new Date(e.at).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })} · ${e.minutes} min a day, ${timeName(e.time)}`));
}

function pathHead(p) {
  const x = PATHS[p];
  return h("div", { class: "dn-path-head" }, h("span", { class: "dn-path-ico" }, icon(x.ic)), h("div", { class: "grow" }, h("small", null, x.sub), h("b", null, x.name)), h("span", { class: "dn-path-ar", dir: "rtl", lang: "ar" }, x.ar));
}

/** How far the learner is in the whole school (v1.48), from the hub. */
const schoolNow = (d) => ({ done: d.school?.program?.done ?? d.school?.done ?? 0, next: d.school?.program?.next || null });

/**
 * v1.48 one school of nine subjects with no timeline: the courses, the Knowledge Library and the Islamic books, each
 * under its subject. v1.49 every student takes it, on their own, as a couple or as a family, and each lesson ends with
 * an exam to pass.
 */
function schoolBlock(d, e) {
  const p = d.school?.program || { subjects: [], done: d.school?.done || 0, total: d.school?.total || 0, level: d.school?.level || "Seeker", levelAr: d.school?.levelAr || "طَالِب" };
  const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
  const picks = [...new Set(e.goals.map((g) => GOALS[g]?.[2]).filter(Boolean))].map(facultyOfSubject).filter(Boolean);
  const mine = [...new Set(picks.map((f) => f.id))];
  const subjects = [...p.subjects.filter((s) => mine.includes(s.id)), ...p.subjects.filter((s) => !mine.includes(s.id))];
  return h("section", { class: "dn-stack dn-school-all" },
    h("a", { class: "dn-school-card", href: p.complete && p.certificate ? `/cert/${p.certificate.id}` : p.next?.href || "/deen/school/year", "data-link": "" },
      h("div", { class: "dn-school-ring", style: { "--p": `${pct}%` } }, h("b", null, `${p.done}`), h("small", null, `of ${p.total}`)),
      h("div", { class: "grow" },
        h("small", null, `${ACADEMY_SHORT_NAME} · ${p.subjects.length || 9} subjects, at your own pace`),
        h("b", null, p.level, " ", h("span", { dir: "rtl", lang: "ar" }, p.levelAr)),
        h("span", null, p.complete ? "Every subject passed. MashaAllah! See your certificate." : p.currentStage ? `Stage ${p.currentStage}: ${p.stageTitle} · ${p.next ? `${p.done ? "Continue" : "Start"}: ${p.next.title} · ${p.next.subjectTitle}` : "Choose a subject below."}` : "Your lessons are being prepared.")),
      icon("next")),
    upNextList(p, { max: 3, title: p.stageTitle ? `Up next in ${p.stageTitle}` : "Up next" }),
    h("p", { class: "tiny muted center" }, "Simrah picks the next numbered lesson across your subjects. Choose any subject below to study another lesson in your current stage."),
    subjects.length ? h("h3", { class: "section-title" }, "Browse by subject", h("small", null, String(subjects.length))) : null,
    subjects.length ? subjectTiles(subjects, mine) : null);
}

function individual(d, e) {
  const who = state.config.assistantName;
  return [
    pathHead("individual"),
    // v1.46 reading the two Sahihs, book by book: open to everyone, not needed for the certificate.
    // v2.24 the Islamic Library: books on every subject, tafsir and videos.
    h("a", { class: "dn-library-card", href: "/deen/library", "data-link": "" }, h("span", { class: "dn-library-ico" }, icon("library")),
      h("div", { class: "grow" }, h("small", null, "Books, tafsir and videos by subject"), h("b", null, "The Islamic Library"), h("span", null, "Fiqh, seerah, aqidah, tafsir, character and more")), icon("next")),
    h("a", { class: "dn-library-card", href: "/deen/books", "data-link": "" },
      h("span", { class: "dn-library-ico" }, icon("book")),
      h("div", { class: "grow" }, h("small", null, "Hadith Collections · the two Sahihs are lessons of the school"), h("b", null, "Hadith Collections"),
        h("span", null, d.school?.hadithBooks?.total ? `${d.school.hadithBooks.done} of ${d.school.hadithBooks.total} books read` : "Every hadith, in Arabic and English")),
      icon("next")),
    h("a", { class: "dn-ask-card", href: "/deen/ask", "data-link": "" }, h("span", { class: "dn-tile-ico" }, icon("chat")),
      h("div", { class: "grow" }, h("b", null, `Ask ${who} about Islam`), h("small", null, d.asksLeft == null ? "Answers with the ayahs and hadith behind them, your school's view first." : `${d.asksLeft} question${d.asksLeft === 1 ? "" : "s"} left today · with the evidence, your school's view first.`)), icon("next")),
    h("div", { class: "dn-tiles" },
      tile("/deen/hadith", "scroll", "Hadith", "Bukhari, Muslim, meanings"),
      tile("/deen/learn", "mosque", "Learn to pray", "Wudu and salah"),
      tile("/deen/names", "star", "99 Names", "Al-Asma' al-Husna"),
      tile("/deen/duas", "hands", "Duas", "For every part of the day"),
      tile("/deen/videos", "play", "Videos", "Lectures and lessons"),
      state.config.features?.islamicBooks !== false ? tile("/islamic", "library", "The Library", "Classic Islamic books") : null),
  ];
}
/** v1.50 the next lessons on the mixed path, each with its subject, and the retakes waiting. */
export function upNextList(p, { max = 6, title = "Up next" } = {}) {
  if (!p.upNext?.length) return null;
  const kindName = { course: "Course", library: "Knowledge Library", book: "Book", hadith: "Hadith" };
  return h("section", { class: "dn-upnext" },
    h("h3", { class: "section-title" }, title, p.retakes ? h("small", null, `${p.retakes} to retake`) : null),
    h("ol", { class: "dn-lessons" }, p.upNext.slice(0, max).map((l, i) => {
      const f = facultyById(l.subject);
      return h("li", null, h("a", { class: "dn-lesson-row" + (i === 0 ? " today" : ""), href: l.href, "data-link": "" },
        h("span", { class: `dn-lesson-n tone-${l.kind === "exam" ? "gold" : f?.tone || "emerald"}` }, icon(l.kind === "exam" ? "award" : f?.ic || "book")),
        h("div", { class: "grow" }, h("b", null, l.title), h("small", null, l.kind === "exam" ? `${l.subjectTitle} · every lesson passed, the exam is open${l.retake != null ? ` · best ${l.retake}%` : ""}` : `${l.subjectTitle} · ${kindName[l.kind] || ""}${l.group ? `: ${l.group}` : ""}${l.retake != null ? ` · retake (best ${l.retake}%)` : ""}`)),
        i === 0 ? h("span", { class: "pill accent" }, "Next") : icon("next")));
    })));
}

/** A tile for each subject, with how far the learner is. */
export const subjectTiles = (subjects, mine = []) => h("div", { class: "dn-year dn-subjects" }, subjects.map((s) =>
  h("a", { class: `dn-subject tone-${s.tone}` + (s.total && s.done >= s.total ? " done" : "") + (mine.includes(s.id) ? " mine" : ""), href: `/deen/school/subject/${s.id}`, "data-link": "" },
    h("span", { class: "dn-month-ico" }, icon(s.ic)),
    h("b", null, s.title), h("small", { class: "dn-track-ar", dir: "rtl", lang: "ar" }, s.ar),
    h("i", { class: "dn-track-bar", style: { "--p": `${s.total ? (s.done / s.total) * 100 : 0}%` } }),
    mine.includes(s.id) ? h("span", { class: "dn-subject-for", title: "For your goals" }, icon("target")) : null,
    h("small", null, s.total && s.done >= s.total && s.examsPassed >= s.exams ? "Done ✓" : `${s.done} of ${s.total}${s.exams ? ` · exams ${s.examsPassed || 0}/${s.exams}` : ""}`))));

const tile = (href, ic, label, sub) => h("a", { class: "dn-tile", href, "data-link": "" }, h("span", { class: "dn-tile-ico" }, icon(ic)), h("b", null, label), sub ? h("small", null, sub) : null);

function together(kind, groups) {
  const x = KINDS[kind];
  return [
    pathHead(kind),
    groups.map((g) => h("a", { class: `dn-circle-row ${g.kind}`, href: `/deen/together/${g.id}`, "data-link": "" }, h("span", { class: "dn-tile-ico" }, icon(kind === "couple" ? "rings" : "family")),
      h("div", { class: "grow" }, h("b", null, g.name), h("small", null, `${g.members.map((m) => m.name).join(", ")} · ${g.done} of ${g.total} lessons together`), h("i", { class: "dn-track-bar", style: { "--p": `${(g.done / g.total) * 100}%` } })),
      g.open?.needsMe ? h("span", { class: "pill accent" }, "Confirm") : g.open ? h("span", { class: "pill" }, g.open.status === "live" ? "Live" : "Gathering") : icon("next"))),
    groups.length ? h("a", { class: "btn soft block", href: `/deen/together?new=${kind}`, "data-link": "" }, icon("plus"), `Start another ${x.name} circle`)
      : h("a", { class: `dn-together ${kind}`, href: `/deen/together?new=${kind}`, "data-link": "" }, h("span", { class: "dn-together-ico" }, icon(kind === "couple" ? "rings" : "family")),
        h("small", { dir: "rtl", lang: "ar" }, x.ar), h("b", null, `${x.name} · ${kind === "couple" ? "for couples" : "for the family"}`), h("span", null, x.blurb)),
    groups.length ? null : h("ul", { class: "dn-how" },
      h("li", null, icon("mail"), kind === "couple" ? "Invite your spouse with a link, or straight to their account." : "Invite your family by role: father, mother, sons and daughters."),
      h("li", null, icon("cap"), kind === "couple" ? "The Nikah Academy: 72 lessons in 9 subjects, studied together, each with its exam, and a diploma at the end." : "The Usrah Academy: 72 lessons in 9 subjects, studied together as a family, each with its exam, and a diploma at the end."),
      h("li", null, icon("check"), "Each lesson starts when everyone says they're here. Away? Give a reason, and someone accepts it."),
      h("li", null, icon("heart"), "Share gratitude, du'a requests and goals, and finish the Qur'an together.")),
  ];
}

function enrolGate(d) {
  const y = schoolNow(d);
  return h("section", { class: "dn-gate" },
    h("div", { class: "dn-gate-top" }, h("span", { class: "dn-student-seal" }, icon("cap")), h("p", { class: "dn-gate-ar", dir: "rtl", lang: "ar" }, "أكاديمية الدِّين")),
    h("h2", null, "Enrol in Deen Academy"),
    h("p", null, "One school for all your learning: on your own, as a couple and as a family. Tell us a little about yourself and what you want for your faith, and we'll shape the school around you."),
    // v1.63.1 the three schools as the same big doors learners see once enrolled; each starts the enrolment with it chosen
    h("div", { class: "dn-doors" }, Object.keys(PATHS).map((k) => { const el = door(k, { line: JOIN_LINE[k], action: "Enrol", href: `/deen/school/enrol?path=${k}` }); el.setAttribute("data-link", ""); el.classList.add("dn-door-new"); return el; })),
    y.done ? h("p", { class: "dn-gate-kept" }, icon("check"), ` Everything you've done is kept: ${y.done} lesson${y.done === 1 ? "" : "s"}, your circles and your certificate.`) : null,
    h("a", { class: "btn gold block", href: "/deen/school/enrol", "data-link": "" }, icon("pencil"), "Enrol now · about 2 minutes"));
}

/** Sends a learner who hasn't enrolled to the enrolment, then back here. True if it did. */
export function mustEnrol(d, next = location.pathname + location.search) {
  if (d.school?.enrol || d.offline || !d.school) return false;
  go(`/deen/school/enrol?next=${encodeURIComponent(next)}`, { replace: true });
  return true;
}

/* ---------- /deen/school ---------- */
export async function deenSchoolPage({ main, setTitle }) {
  setTitle("Deen Academy", "/deen");
  main.className = "main deen-main narrow";
  const d = await deenData({ fresh: true });
  main.replaceChildren(deenHead("Deen Academy", "Learn on your own, as a couple and as a family, all in one place.", "cap"), campus(d));
}

/* ---------- /deen/school/enrol ---------- */
export async function deenEnrol({ main, setTitle, query }) {
  setTitle("Enrol in Deen Academy", "/deen");
  main.className = "main deen-main narrow";
  const d = await deenData({ fresh: true });
  const was = d.school?.enrol;
  const next = (query.get("next") || "").startsWith("/") && !query.get("next").startsWith("//") ? query.get("next") : "";
  const want = query.get("path");
  const f = {
    paths: was?.paths || (PATHS[want] ? [want] : next.startsWith("/deen/together") ? [] : ["individual"]),
    level: was?.level || "basics", quran: was?.quran || "slow", prayer: was?.prayer || "five",
    goals: was?.goals || [], struggles: was?.struggles || [], improve: was?.improve || "", hope: was?.hope || "",
    minutes: was?.minutes || 10, time: was?.time || "morning", lang: was?.lang || "en", pledge: !!was?.pledge,
  };
  const y = schoolNow(d);
  let step = 0;
  const stage = h("div", { class: "dn-enrol-stage" });
  const bar = h("div", { class: "dn-progress" }, h("i"));
  const toggle = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const choice = (label, sub, on, onclick, ic) => h("button", { class: "dn-choice" + (on ? " on" : ""), type: "button", "aria-pressed": String(on), onclick },
    ic ? h("span", { class: "dn-choice-ico" }, icon(ic)) : null, h("span", { class: "grow" }, h("b", null, label), sub ? h("small", null, sub) : null), h("i", { class: "dn-choice-tick" }, on ? icon("check") : null));
  const group = (title, items) => h("div", { class: "dn-enrol-group" }, h("h4", null, title), h("div", { class: "dn-choices" }, items));
  const STEPS = [
    () => ["How will you learn?", "Choose one, two or all three. You can add more later.",
      Object.entries(PATHS).map(([p, x]) => choice(x.name, x.sub, f.paths.includes(p), () => { f.paths = toggle(f.paths, p); draw(); }, x.ic)),
      f.paths.length ? null : "Choose at least one."],
    () => ["Where are you now?", "So the lessons start at the right place. There are no wrong answers.", [
      group("With your deen", LEVELS.map(([k, n, s]) => choice(n, s, f.level === k, () => { f.level = k; draw(); }))),
      group("With the Qur'an", QURAN_LEVELS.map(([k, n]) => choice(n, null, f.quran === k, () => { f.quran = k; draw(); }))),
      group("With the prayer", PRAYER_LEVELS.map(([k, n]) => choice(n, null, f.prayer === k, () => { f.prayer = k; draw(); }))),
    ]],
    () => ["What do you want to achieve?", "Pick as many as you like. We'll point you to the right subjects.",
      h("div", { class: "dn-goals" }, Object.entries(GOALS).map(([k, [n, ic]]) => choice(n, null, f.goals.includes(k), () => { f.goals = toggle(f.goals, k); draw(); }, ic))),
      f.goals.length ? null : "Choose at least one."],
    () => {
      const improve = h("textarea", { class: "input", rows: 3, maxlength: 500, placeholder: "e.g. Praying Fajr on time, being patient with my family, understanding what I recite", oninput: (e) => { f.improve = e.target.value; } }, f.improve);
      const hope = h("input", { class: "input", maxlength: 300, placeholder: "e.g. To memorise Surah al-Mulk this year", value: f.hope, oninput: (e) => { f.hope = e.target.value; } });
      return ["What would you like to improve?", "Only you and your teacher see this. It helps us help you.", [
        h("label", { class: "field" }, h("span", null, "What would you most like to improve about your faith?"), improve),
        group("What gets in the way? (optional)", STRUGGLES.map(([k, n]) => choice(n, null, f.struggles.includes(k), () => { f.struggles = toggle(f.struggles, k); draw(); }))),
        h("label", { class: "field" }, h("span", null, "One hope for this year (optional)"), hope),
      ]];
    },
    () => ["Your time", "A little every day is better than a lot now and then. The best deeds are the regular ones, even if small (Bukhari 6464).", [
      group("Minutes a day", h("div", { class: "dn-seg-row" }, MINUTES.map((m) => h("button", { class: "chip", type: "button", "aria-pressed": String(f.minutes === m), onclick: () => { f.minutes = m; draw(); } }, `${m} min`)))),
      group("Best time for you", h("div", { class: "dn-seg-row" }, TIMES.map(([k, n]) => h("button", { class: "chip", type: "button", "aria-pressed": String(f.time === k), onclick: () => { f.time = k; draw(); } }, n)))),
      group("Language", LANGS.map(([k, n]) => choice(n, null, f.lang === k, () => { f.lang = k; draw(); }))),
    ]],
    () => {
      const pledge = h("input", { type: "checkbox", checked: f.pledge, onchange: (e) => { f.pledge = e.target.checked; } });
      return ["Your intention", "Knowledge is sought for the sake of Allah. Make your intention, then begin.", [
        h("div", { class: "dn-niyyah" },
          h("p", { class: "dn-ar", dir: "rtl", lang: "ar" }, "اللَّهُمَّ انْفَعْنِي بِمَا عَلَّمْتَنِي، وَعَلِّمْنِي مَا يَنْفَعُنِي، وَزِدْنِي عِلْمًا"),
          h("p", { class: "dn-en" }, "O Allah, benefit me with what You have taught me, teach me what will benefit me, and increase me in knowledge."),
          h("small", { class: "muted" }, "Sunan Ibn Majah 251")),
        h("label", { class: "dn-pledge" }, pledge, h("span", null, "I intend to learn for the sake of Allah, to act on what I learn, and to keep learning, in sha' Allah.")),
        y.done && !was ? h("p", { class: "dn-gate-kept" }, icon("check"), ` Your ${y.done} lesson${y.done === 1 ? "" : "s"} and your circles stay as they are.`) : null,
      ]];
    },
  ];
  const draw = () => {
    const [title, sub, body, need] = STEPS[step]();
    bar.firstChild.style.width = `${((step + 1) / STEPS.length) * 100}%`;
    const last = step === STEPS.length - 1;
    const nextBtn = h("button", { class: "btn block" + (last ? " gold" : ""), type: "button", disabled: !!need, onclick: async () => {
      if (!last) { step++; draw(); scrollTo({ top: 0 }); return; }
      nextBtn.disabled = true;
      try {
        const r = await api.post("/api/deen/school/enrol", f);
        forgetDeen();
        if (r.fresh || !r.enrol.welcomed) go(`/deen/school/welcome${next ? `?next=${encodeURIComponent(next)}` : ""}`, { replace: true });
        else { toast("Saved."); go(next || "/deen/school", { replace: true }); }
      } catch (e) { toast(e.message); nextBtn.disabled = false; }
    } }, last ? (was ? "Save" : "Enrol, bismillah") : "Next", last ? icon("check") : icon("next"));
    stage.replaceChildren(
      h("div", { class: "dn-enrol-q" }, h("small", null, `Step ${step + 1} of ${STEPS.length}`), h("h2", null, title), h("p", { class: "muted" }, sub)),
      h("div", { class: "dn-stack" }, body),
      need ? h("p", { class: "small muted center" }, need) : null,
      h("div", { class: "row between dn-enrol-nav" }, step ? h("button", { class: "btn ghost", type: "button", onclick: () => { step--; draw(); } }, icon("back"), "Back") : h("span"), nextBtn));
  };
  main.replaceChildren(
    h("div", { class: "dn-enrol-head" }, h("span", { class: "dn-student-seal" }, icon("cap")), h("div", null, h("small", null, was ? "Your enrolment" : "Enrolment"), h("b", null, ACADEMY_NAME), h("span", { dir: "rtl", lang: "ar" }, ACADEMY_AR_NAME))),
    bar, stage);
  draw();
}

/* ---------- /deen/school/welcome: the grand welcome ---------- */
export async function deenWelcome({ main, setTitle, query }) {
  setTitle("Welcome to Deen Academy", "/deen");
  main.className = "main deen-main narrow";
  const d = await deenData({ fresh: true });
  const e = d.school?.enrol;
  if (!e) return go("/deen/school/enrol", { replace: true });
  const next = (query.get("next") || "").startsWith("/") && !query.get("next").startsWith("//") ? query.get("next") : "";
  const who = state.config.assistantName;
  const y = schoolNow(d);
  const picks = [...new Map([...new Set(e.goals.map((g) => GOALS[g]?.[2]).filter(Boolean))].map(facultyOfSubject).filter(Boolean).map((f) => [f.id, f])).values()].slice(0, 3);
  const plan = [
    e.paths.includes("individual") ? [`${e.minutes} min a day, ${timeName(e.time)}`, `Nine subjects, every area of Islam, at your own pace and in any order. Finish them all to graduate.${y.next ? ` ${y.done ? "Next" : "First"}: ${y.next.title}.` : ""}`, "calendar"] : null,
    picks.length ? ["Your subjects", `Picked for your goals: ${picks.map((s) => s.title).join(", ")}.`, "library"] : null,
    e.paths.includes("couple") ? ["Nikah", "Start a circle and invite your spouse: one short session a week, together.", "rings"] : null,
    e.paths.includes("family") ? ["Usrah", "Start your family circle and invite everyone by role.", "family"] : null,
    e.improve ? ["What you want to improve", e.improve, "target"] : null,
    [`${who} is with you`, "Ask about anything you're unsure of. You'll get the evidence, your school's view first.", "chat"],
  ].filter(Boolean);
  const cta = [
    next ? h("a", { class: "btn gold block", href: next, "data-link": "" }, icon("next"), "Continue where you were") : null,
    e.paths.includes("individual") && y.next ? h("a", { class: "btn gold block", href: y.next.href, "data-link": "" }, icon("play"), y.done ? "Continue" : "Start the first lesson") : null,
    e.paths.includes("couple") ? h("a", { class: "btn soft block", href: "/deen/together?new=couple", "data-link": "" }, icon("rings"), "Start a Nikah circle") : null,
    e.paths.includes("family") ? h("a", { class: "btn soft block", href: "/deen/together?new=family", "data-link": "" }, icon("family"), "Start an Usrah circle") : null,
    h("a", { class: "btn ghost block", href: "/deen/school", "data-link": "" }, "Go to Deen Academy"),
  ].filter(Boolean).slice(0, 4);
  main.replaceChildren(h("div", { class: "dn-welcome" },
    h("div", { class: "dn-welcome-sky" },
      h("p", { class: "dn-welcome-ar", dir: "rtl", lang: "ar" }, "أَهْلًا وَسَهْلًا"),
      h("small", null, "Ahlan wa sahlan"),
      h("h1", null, `Welcome to Deen Academy, ${first() || "dear student"}`),
      h("p", null, e.welcomed ? "Your enrolment is up to date." : "You're now a student of Deen Academy. May Allah make it a path to Paradise for you.")),
    studentCard(e, d, { big: true }),
    h("blockquote", { class: "dn-welcome-h" },
      h("p", { class: "dn-ar", dir: "rtl", lang: "ar" }, "مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا سَهَّلَ اللَّهُ لَهُ بِهِ طَرِيقًا إِلَى الْجَنَّةِ"),
      h("p", null, "“Whoever takes a path to seek knowledge, Allah makes easy for him a path to Paradise.”"),
      h("small", null, "Sahih Muslim 2699")),
    y.done ? h("p", { class: "dn-gate-kept" }, icon("check"), ` Your ${y.done} lesson${y.done === 1 ? "" : "s"} are kept. You carry on from where you were.`) : null,
    h("section", { class: "dn-plan" }, h("h3", { class: "section-title" }, "Your plan"),
      h("ul", null, plan.map(([t, s, ic]) => h("li", null, h("span", { class: "dn-tile-ico" }, icon(ic)), h("div", null, h("b", null, t), h("small", null, s)))))),
    h("div", { class: "dn-guide" }, companionFace(40), h("p", null, h("b", null, `${who}`), h("span", null, `I'm so glad you're here${first() ? `, ${first()}` : ""}. Bismillah: let's learn a little every day, and act on it.`))),
    h("div", { class: "stack" }, cta)));
  if (!e.welcomed) {
    confetti.always = true;
    try { confetti(); } finally { confetti.always = false; }
    api.post("/api/deen/school/welcomed", {}).then(() => forgetDeen()).catch(() => {});
  }
}
