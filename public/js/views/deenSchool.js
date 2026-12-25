import { api } from "../api.js";
import { saveQuestionButton } from "../savedQuestions.js";
import { state } from "../main.js";
import { companionFace, confetti, h, icon, scene, toast } from "../ui.js";
import { say, stop as stopVoice } from "../voice.js";
import { lessonById, trackById } from "../deen/school.js";
import { ACADEMY_AR_NAME, ACADEMY_NAME, FACULTIES, GRADE_WORDS, MODULE_PASS, RANKS, STAGES, facultyById, facultyOfTrack } from "../deen/faculties.js";
import { shareHadithPicture } from "../deen/shareCard.js";
import { HADITH } from "../deen/hadith.js";
import { audioUrl, playUrl, stopAll } from "../deen/audio.js";
import { deenData, deenHead, first, forgetDeen } from "./deen.js";
import { hadithCard } from "./deenHub.js";
import { mustEnrol, reportButton, schoolOfflineCard, subjectTiles, upNextList } from "./deenCampus.js";
import { examVerdict, lessonPlayer, openLesson } from "./deenKnowledge.js";
import { PASS } from "../deen/exam.js";
import { videoCard } from "./deenVideos.js";
import { syncFaculties } from "../deen/syncFaculties.js";
import { openExport } from "../export.js";

/*
 * Deen Academy. v1.24: short lessons, a few cards each and three questions to check understanding.
 * v1.24.1: a full year. Twelve monthly courses of 22 lessons ('aqidah, the Shari'a and fiqh, the seerah and our
 * history) and a weekly Qur'an course (reading, tajweed, tafsir), planned as 52 weeks. The learner's week and
 * today's lesson follow their own pace. Finishing every lesson earns Deen Academy certificate.
 * v1.48: no timeline. The school is nine subjects (deen/faculties.js), each with its courses, Knowledge Library lessons
 * and books; the learner covers everything in any order, and the certificate comes when the last lesson is done.
 */
const learnedOf = (d) => d.school?.learned || d.settings?.learned || {};
const mins = (lessons) => lessons.reduce((n, l) => n + (l.mins || 3), 0);

/** /deen/school/year (kept for old links): progress, the current stage, and the certificate. */
export async function deenSchool({ main, setTitle }) {
  setTitle("Academy progress", "/deen/school/mine");
  main.className = "main deen-main narrow";
  const d = await deenData({ fresh: true });
  if (mustEnrol(d)) return;
  const p = await api.get("/api/deen/school/subjects");
  const cert = p.certificate;
  const certsOn = state.config.features?.certificates !== false;
  const nextRank = RANKS.find(([share]) => share > (p.total ? p.done / p.total : 0));
  const toNext = nextRank ? Math.max(1, Math.ceil(nextRank[0] * p.total) - p.done) : 0;
  main.replaceChildren(
    deenHead("Academy progress", "The three stages keep your study in order. Simrah suggests your next numbered lesson; choose any subject to continue within your current stage.", "cap"),
    h("section", { class: "dn-school-hero" },
      h("div", { class: "dn-school-ring big", style: { "--p": `${p.total ? Math.round((p.done / p.total) * 100) : 0}%` } }, h("b", null, String(p.done)), h("small", null, `of ${p.total}`)),
      h("div", { class: "grow" },
        h("small", null, "Your level"), h("h2", null, p.level), h("p", { class: "dn-school-ar", dir: "rtl", lang: "ar" }, p.levelAr),
        h("p", null, p.complete ? "You've covered every subject of the school. MashaAllah!" : nextRank ? `${toNext} more lesson${toNext === 1 ? "" : "s"} to ${nextRank[1]}.` : ""),
    p.next ? h("a", { class: "btn gold small", href: p.next.href, "data-link": "" }, icon("play"), p.done ? "Continue learning" : "Start learning") : null)),
    stageStrip(p),
    upNextList(p),
    schoolOfflineCard(),
    h("a", { class: "dn-cert-strip dn-transcript-link", href: "/deen/school/transcript", "data-link": "" },
      h("span", { class: "dn-cert-seal" }, icon("scroll")),
      h("div", { class: "grow" }, h("b", null, "My transcript"), h("small", null, `Module exams ${p.examsPassed || 0} of ${p.examsTotal || 0} passed. Your grades, stage by stage.`)), icon("next")),
    certsOn ? certStrip(cert, d, p) : null,
    h("div", { class: "dn-levels" }, RANKS.map(([share, name, ar]) => h("span", { class: p.total && p.done / p.total >= share && (share < 1 || p.complete) ? "on" : "" }, h("b", { dir: "rtl", lang: "ar" }, ar), h("small", null, name)))),
    h("h3", { class: "section-title" }, "Browse by subject", h("small", null, String(p.subjects.length))),
    subjectTiles(p.subjects),
    p.covered ? h("p", { class: "tiny muted center" }, `${p.covered} lessons that repeat another are covered by it, so you study each topic once.`) : null,
    h("p", { class: "tiny muted center" }, `No timetable and no weeks: every lesson of every subject counts, the courses, the Knowledge Library, the books and the two Sahihs, each passed with its exam (${PASS}% or more), and each module closes with a module exam of ten questions (${MODULE_PASS}% or more). Written from the Qur'an, the Sunnah and the books of fiqh, the Maliki school first. Ask ${state.config.assistantName} anything further, with the evidence.`));
}

/** v1.51 the three stages of the academy, with the learner's place in them. */
export function stageStrip(p) {
  if (!p.stages?.length) return null;
  return h("ol", { class: "dn-stages" }, p.stages.map((st) => h("li", { class: (st.complete ? "done" : "") + (st.n === p.stage ? " now" : "") },
    h("span", { class: "dn-stage-n" }, st.complete ? icon("check") : String(st.n)),
    h("div", { class: "grow" },
      h("small", null, `Stage ${st.n}`), h("b", null, st.title), h("span", { class: "dn-stage-ar", dir: "rtl", lang: "ar" }, st.ar),
      h("i", { class: "dn-track-bar", style: { "--p": `${st.total ? (st.done / st.total) * 100 : 0}%` } }),
      h("small", null, `${st.done} of ${st.total} lessons · ${st.passed} of ${st.modules} module exams`)))));
}

/** The certificate strip: the learner's certificate, or a preview with their name and how much is left. */
export function certStrip(cert, d, p) {
  if (cert) return h("a", { class: "dn-cert-strip earned", href: `/cert/${cert.id}`, "data-link": "" },
    h("span", { class: "dn-cert-seal" }, icon("award")),
    h("div", { class: "grow" }, h("b", null, "Your Deen Academy certificate"), h("small", null, "Open it to print, save or share.")),
    icon("next"));
  return h("button", { class: "dn-cert-strip", type: "button", onclick: () => import("../deen/certPreview.js").then((m) => m.showDeenCertPreview({ learned: learnedOf(d), done: p.done, total: p.total, subjects: p.subjects.length, books: p.books, modules: p.examsTotal })) },
    h("span", { class: "dn-cert-seal" }, icon("award")),
    h("div", { class: "grow" },
      h("b", null, "A certificate when you finish"),
      h("small", null, `Pass all ${p.total} lessons in the ${p.subjects.length} subjects and the ${p.examsTotal || ""} module exams, at your own pace. ${p.total - p.done} lessons to go.`),
      h("span", { class: "dn-cert-peek" }, icon("eye"), "See a preview with your name")),
    icon("next"));
}

/* ---------- v1.48 one subject: its courses, its Knowledge Library lessons and its books ---------- */
export async function deenSchoolSubject({ main, setTitle, params }) {
  await syncFaculties();
  const f = facultyById(params.id);
  setTitle(f ? f.title : "Deen Academy", "/deen/school/mine");
  main.className = "main deen-main narrow";
  if (!f) return main.replaceChildren(h("div", { class: "empty" }, scene("searching"), h("h3", null, "That subject isn't in Deen Academy"), h("a", { class: "btn soft", href: "/deen/school", "data-link": "" }, "Deen Academy")));
  const d = await deenData();
  if (mustEnrol(d)) return;
  const s = await api.get(`/api/deen/school/subjects/${f.id}`);
  const who = state.config.assistantName;
  const row = (l, n, sub) => h("li", null, h("a", { class: "dn-lesson-row" + (l.done != null ? " done" : "") + (l.covered ? " covered" : ""), href: l.href, "data-link": "" },
    h("span", { class: "dn-lesson-n" }, l.done != null ? icon("check") : l.covered ? icon("layers") : String(n)),
    h("div", { class: "grow" }, h("b", null, l.title), h("small", null, l.covered ? `Covered in “${l.coveredBy || "another lesson"}” · optional` : l.done != null ? `Passed · best ${l.done}%` : l.retake != null ? `Retake the exam · best ${l.retake}%, pass mark ${PASS}%` : sub)), icon("next")));
  const group = (kind, g, sub) => {
    const need = g.lessons.filter((l) => !l.covered);
    const n = need.filter((l) => l.done != null).length;
    let k = 0;
    return h("details", { class: "card flat dn-sgroup", open: n < need.length && g.lessons.some((l) => l.href === s.next?.href) },
      h("summary", null, h("span", { class: `dn-tile-ico tone-${g.tone || f.tone}` }, icon(g.ic || (kind === "book" ? "quran" : "book"))),
        h("div", { class: "grow" }, h("small", null, kind === "custom" ? "Lessons" : kind === "course" ? "Course" : kind === "library" ? "Knowledge Library" : kind === "hadith" ? `Hadith collection · ${g.author}` : `Book${g.author ? ` · ${g.author}` : ""}`), h("b", null, g.title),
          h("i", { class: "dn-track-bar", style: { "--p": `${need.length ? (n / need.length) * 100 : 100}%` } })),
        h("span", { class: "dn-track-n" }, `${n}/${need.length}`)),
      kind === "book" && g.blurb ? h("p", { class: "small muted" }, g.blurb) : null,
      g.lessons.length ? h("ol", { class: "dn-lessons" }, g.lessons.map((l) => row(l, l.covered ? "" : ++k, typeof sub === "function" ? sub(l) : sub))) : h("p", { class: "small muted" }, "This book's chapters are still being prepared."));
  };
  // v1.51 stage by stage: the groups taught at that stage, then the module exam that closes it.
  const groups = [
    ...s.courses.map((g) => ({ stage: 1, el: () => group("course", g, (l) => `${l.mins || 3} min`) })),
    ...s.library.map((g) => ({ stage: g.stage || 2, el: () => group("library", g, `${who} explains it`) })),
    ...s.books.map((g) => ({ stage: 3, el: () => group("book", g, (l) => `Chapter · about ${l.mins} min`) })),
    ...(s.hadith || []).map((g) => ({ stage: 3, el: () => group("hadith", g, (l) => `${l.count} hadith · about ${l.mins} min`) })),
    ...(s.own || []).map((g) => ({ stage: g.lessons[0]?.stage || 2, el: () => group("custom", g, `Taught in full by ${who}`) })), // v1.54
  ];
  main.replaceChildren(
    deenHead(f.title, f.blurb, f.ic),
    h("p", { class: "dn-school-ar center", dir: "rtl", lang: "ar" }, f.ar),
    h("p", { class: "small muted center" }, `${s.done} of ${s.total} lessons done · module exams ${s.examsPassed} of ${s.exams}${s.done >= s.total && s.total && s.examsPassed >= s.exams ? " · MashaAllah, this subject is complete" : ""}`),
    s.next ? h("a", { class: "btn gold block", href: s.next.href, "data-link": "" }, icon(s.next.exam ? "award" : "play"), s.done || s.next.exam ? `Next: ${s.next.title}` : "Start with the first lesson") : null,
    s.hadithReady === false ? h("p", { class: "notice info small" }, icon("scroll"), state.user?.role === "admin"
      ? h("span", null, " Sahih al-Bukhari and Sahih Muslim join this subject (153 books, each a lesson) once you load them: ", h("a", { href: "/admin/deen", "data-link": "" }, "Administration → My Deen"), ".")
      : " Sahih al-Bukhari and Sahih Muslim will join this subject soon, book by book.") : null,
    (s.modules || []).map((m) => {
      const locked = state.user?.role !== "admin" && s.currentStage != null && m.stage > s.currentStage;
      return [
        h("h3", { class: "section-title dn-stage-title" }, `Stage ${m.stage} · ${m.stageTitle}`, h("small", null, `${m.done}/${m.total}`)),
        locked
          ? h("div", { class: "dn-module locked", "aria-disabled": "true" }, h("span", { class: "dn-module-seal" }, icon("lock")), h("div", { class: "grow" }, h("small", null, `Stage ${m.stageTitle}`), h("b", null, "Unlocks after your current stage"), h("small", null, `Finish Stage ${s.currentStage} and pass its module exams. You can keep choosing lessons from your current stage.`)))
          : [groups.filter((g) => g.stage === m.stage).map((g) => g.el()), moduleCard(m)],
      ];
    }),
    s.videos?.length ? [h("h3", { class: "section-title" }, "Videos on this subject", h("a", { class: "small", href: `/deen/videos?subject=${f.id}`, "data-link": "" }, "All")), h("div", { class: "dn-video-row" }, s.videos.map(videoCard))] : null,
    s.covered ? h("p", { class: "tiny muted center" }, `${s.covered} lesson${s.covered === 1 ? " repeats" : "s repeat"} another and ${s.covered === 1 ? "is" : "are"} covered by it: optional reading.`) : null,
    h("p", { class: "tiny muted center" }, `Choose any numbered lesson in your current stage. Simrah suggests the next lesson across subjects; passed earlier stages remain available for review. Each lesson counts when you pass its exam (${PASS}% or more).`));
}

/* ---------- v1.54 a lesson of a subject the administrator added: always the full lesson, written by Simrah ---------- */
export async function deenCustomLesson({ main, setTitle, params, onCleanup }) {
  setTitle("Lesson", "/deen/school");
  main.className = "main deen-main narrow";
  onCleanup(() => { stopVoice(); stopAll(); });
  const d = await deenData().catch(() => ({}));
  if (mustEnrol(d)) return;
  await syncFaculties();
  const f = FACULTIES.find((x) => x.custom?.some((l) => l.id === params.id));
  const l = f?.custom.find((x) => x.id === params.id);
  if (!l) return main.replaceChildren(h("div", { class: "empty" }, scene("searching"), h("h3", null, "That lesson isn't in Deen Academy"), h("a", { class: "btn soft", href: "/deen/school", "data-link": "" }, "Deen Academy")));
  setTitle(l.title, `/deen/school/subject/${f.id}`);
  const head = h("div", { class: "dn-azkar-top" }, h("div", null, h("small", { class: "muted" }, f.title), h("h2", null, l.title)));
  const stage = h("div", { class: "dn-lesson-stage" });
  main.replaceChildren(head, stage);
  const badge = { tone: f.tone || "emerald", ic: f.ic || "book", title: f.title };
  const after = (res) => {
    const k = f.custom.indexOf(l);
    const nextOwn = f.custom[k + 1];
    const pn = res?.program?.next;
    return {
      line: res?.program ? h("p", { class: "dn-level-up" }, icon("award"), ` ${res.program.level} · ${res.program.done} of ${res.program.total} lessons of the school`) : null,
      next: pn ? { href: pn.href, title: `${pn.title} · ${pn.subjectTitle}` } : nextOwn ? { href: `/deen/school/custom/${nextOwn.id}`, title: nextOwn.title } : null,
      back: { href: `/deen/school/subject/${f.id}`, label: f.title },
    };
  };
  const who = state.config.assistantName;
  const short = () => stage.replaceChildren(h("div", { class: "dn-writing" }, companionFace(56, "thinking"),
    h("b", null, `${who} hasn't written this lesson yet`),
    h("p", { class: "small" }, "It is written in full the first time it is opened, once for every learner. Please try again in a few minutes."),
    h("a", { class: "btn soft", href: `/deen/school/subject/${f.id}`, "data-link": "" }, icon("back"), f.title)));
  openLesson({ id: l.id, head, stage, full: { badge, after }, short });
}

/** v1.51 a module's exam: locked until its lessons are passed, then open, then passed with a grade. */
export function moduleCard(m) {
  const href = `/deen/school/exam/${m.id}`;
  return h("a", { class: "dn-module" + (m.passed ? " passed" : m.open ? " open" : " locked"), href, "data-link": "" },
    h("span", { class: "dn-module-seal" }, m.passed ? h("b", null, m.grade) : icon(m.open ? "award" : "lock")),
    h("div", { class: "grow" },
      h("small", null, `Module exam · ${m.stageTitle}`), h("b", null, `${m.subjectTitle}`),
      h("small", null, m.passed ? `Passed · best ${m.exam}% · ${GRADE_WORDS[m.grade] || ""}` : m.open ? (m.exam != null ? `Best ${m.exam}%, pass mark ${MODULE_PASS}%. Take it again` : `Every lesson passed. Ten questions, pass mark ${MODULE_PASS}%`) : `Opens when all ${m.total} lessons are passed (${m.total - m.done} to go)`)),
    icon("next"));
}

/* ---------- v1.51 a book of Sahih al-Bukhari or Sahih Muslim, taught as a lesson ---------- */
export async function deenHadithLesson({ main, setTitle, params, onCleanup }) {
  setTitle("Lesson", "/deen/school/subject/hadith");
  main.className = "main deen-main narrow";
  onCleanup(() => stopVoice());
  const d = await deenData().catch(() => ({}));
  if (mustEnrol(d)) return;
  const r = await api.get(`/api/deen/school/hadith/${encodeURIComponent(params.col)}/${encodeURIComponent(params.n)}`).catch((e) => ({ error: e }));
  if (r.error) return main.replaceChildren(h("div", { class: "empty" }, scene("writing"), h("h3", null, "That lesson isn't ready"), h("p", { class: "muted" }, r.error.message), h("a", { class: "btn soft", href: "/deen/school/subject/hadith", "data-link": "" }, "Hadith and the Sunnah")));
  const l = r.lesson;
  const f = facultyById("hadith");
  setTitle(l.title, "/deen/school/subject/hadith");
  const head = h("div", { class: "dn-azkar-top" }, h("div", null, h("small", { class: "muted" }, `${l.collection.name} · book ${l.n} of ${l.of}`), h("h2", null, l.title)));
  const stage = h("div", { class: "dn-lesson-stage" });
  main.replaceChildren(head, stage);
  lessonPlayer({ head, stage, l, best: r.done, badge: { tone: f.tone, ic: f.ic, title: l.collection.name },
    save: (score) => api.post(`/api/deen/school/hadith/${encodeURIComponent(l.collection.id)}/${encodeURIComponent(params.n)}/done`, { score }),
    after: (res) => ({
      line: res ? h("p", { class: "dn-level-up" }, icon("award"), ` ${res.level} · ${res.done} of ${res.total} lessons of the school`) : null,
      next: res?.next ? { href: res.next.href, title: `${res.next.title} · ${res.next.subjectTitle}` } : l.next ? { href: `/deen/school/hadith/${l.collection.id}/${l.next.n}`, title: l.next.title } : null,
      back: { href: "/deen/school/subject/hadith", label: f.title },
    }) });
}

/* ---------- v1.51 a module exam: ten questions from all the module's lessons, marked by the server ---------- */
export async function deenModuleExam({ main, setTitle, params }) {
  setTitle("Module exam", "/deen/school/year");
  main.className = "main deen-main narrow";
  const d = await deenData().catch(() => ({}));
  if (mustEnrol(d)) return;
  const info = await api.get(`/api/deen/school/exam/${encodeURIComponent(params.id)}`).catch((e) => ({ error: e }));
  if (info.error) return main.replaceChildren(h("div", { class: "empty" }, scene("securing"), h("h3", null, "That exam isn't available"), h("p", { class: "muted" }, info.error.message), h("a", { class: "btn soft", href: "/deen", "data-link": "" }, "Return to My Deen")));
  const m = info.module;
  setTitle(`Module exam: ${m.subjectTitle}`, `/deen/school/subject/${m.subject}`);
  const stage = h("div", { class: "dn-lesson-stage" });
  const head = h("div", { class: "dn-azkar-top" }, h("div", null, h("small", { class: "muted" }, `Stage ${m.stage} · ${m.stageTitle}`), h("h2", null, `Module exam: ${m.subjectTitle}`)));
  main.replaceChildren(head, stage);
  const intro = () => stage.replaceChildren(h("article", { class: "dn-lcard dn-k-intro" },
    h("span", { class: `dn-k-badge tone-${m.tone}` }, icon("award"), `${m.stageTitle} stage`),
    h("h3", null, m.subjectTitle), h("p", { class: "dn-school-ar", dir: "rtl", lang: "ar" }, m.ar),
    h("p", null, m.open ? `Ten questions from all ${m.total} lessons of this module, a fresh paper each time. You need ${m.pass}% to pass; your best score is kept and graded A (85% or more), B (70%) or C (60%). The answers are shown after you hand it in.` : `This exam opens when you've passed every lesson of the module. ${info.left} to go.`),
    m.exam != null ? h("p", { class: "dn-exam-mark" + (m.passed ? " pass" : " fail") }, icon(m.passed ? "check" : "refresh"), ` Your best: ${m.exam}%${m.grade ? ` · grade ${m.grade}` : ""} · ${m.attempts} attempt${m.attempts === 1 ? "" : "s"}`) : null,
    m.open ? h("button", { class: "btn gold block", type: "button", onclick: start }, icon("play"), m.exam != null ? "Take a fresh paper" : "Begin the exam") : null,
    !m.open ? h("ol", { class: "dn-lessons" }, info.lessons.filter((l) => l.done == null).slice(0, 12).map((l) => h("li", null, h("a", { class: "dn-lesson-row", href: l.href, "data-link": "" }, h("span", { class: "dn-lesson-n" }, icon("book")), h("div", { class: "grow" }, h("b", null, l.title), h("small", null, l.group)), icon("next"))))) : null),
    h("a", { class: "btn ghost block", href: `/deen/school/subject/${m.subject}`, "data-link": "" }, icon("back"), m.subjectTitle));
  async function start(e) {
    e.currentTarget.disabled = true;
    let paper;
    try { paper = await api.post(`/api/deen/school/exam/${encodeURIComponent(m.id)}/start`, {}); } catch (err) { toast(err.message); e.currentTarget.disabled = false; return; }
    const answers = [];
    const bar = h("div", { class: "dn-progress" }, h("i"));
    head.querySelector(".dn-progress")?.remove();
    head.append(bar);
    const ask = (k) => {
      bar.firstChild.style.width = `${(k / paper.questions.length) * 100}%`;
      const q = paper.questions[k];
      const opts = h("div", { class: "stack" });
      const goBtn = h("button", { class: "btn block", type: "button", disabled: answers[k] == null }, k < paper.questions.length - 1 ? "Next question" : "Hand it in", icon("next"));
      q.o.forEach((o, j) => opts.append(h("button", { class: "dn-opt" + (answers[k] === j ? " picked" : ""), type: "button", onclick: () => {
        answers[k] = j;
        for (const b of opts.children) b.classList.remove("picked");
        opts.children[j].classList.add("picked");
        goBtn.disabled = false;
      } }, h("span", null, String.fromCharCode(65 + j)), o)));
      goBtn.addEventListener("click", () => (k < paper.questions.length - 1 ? ask(k + 1) : hand()));
      stage.replaceChildren(h("article", { class: "dn-lcard quiz" }, h("small", null, `Question ${k + 1} of ${paper.questions.length} · from “${q.from}”`), h("h3", null, q.q), opts),
        h("div", { class: "row between", style: { gap: "8px" } }, k ? h("button", { class: "btn ghost", type: "button", onclick: () => ask(k - 1) }, icon("back"), "Back") : h("span"), goBtn));
    };
    const hand = async () => {
      bar.firstChild.style.width = "100%";
      let r;
      try { r = await api.post(`/api/deen/school/paper/${encodeURIComponent(paper.id)}`, { answers }); } catch (err) { toast(err.message); return; }
      if (r.certificate?.fresh || r.passed) confetti();
      stage.replaceChildren(h("div", { class: "dn-done" }, companionFace(64),
        r.certificate?.fresh ? h("p", { class: "dn-cert-won" }, icon("award"), " You've graduated from Deen Academy! Your diploma is ready.") : null,
        r.certificate ? h("a", { class: "btn gold block", href: `/cert/${r.certificate.id}`, "data-link": "" }, icon("award"), "See your diploma") : null,
        h("p", { class: "dn-exam-mark" + (r.passed ? " pass" : " fail") }, icon(r.passed ? "check" : "refresh"), ` ${r.score}% · ${r.passed ? `Passed, grade ${r.grade}` : `Not passed yet (pass mark ${m.pass}%)`}`),
        h("h2", null, r.passed ? (r.right === r.n ? "MashaAllah, full marks!" : `${r.gradeWords}`) : "Almost there"),
        h("p", null, `${r.right} of ${r.n} right${first() ? `, ${first()}` : ""}. ${r.passed ? `The ${m.stageTitle} module of ${m.subjectTitle} is complete. May Allah increase you in knowledge.` : "Look at the answers below, read those lessons again, and take a fresh paper."}`),
        h("details", { class: "card flat dn-answers" }, h("summary", null, "The answers"),
          h("ol", null, r.review.map((q) => h("li", { class: q.picked === q.a ? "right" : "wrong" }, h("b", null, q.q), h("span", null, `${q.picked === q.a ? "✓" : "✗"} ${q.o[q.picked] ?? "No answer"}`), q.picked !== q.a ? h("span", null, `Right answer: ${q.o[q.a]}`) : null, q.why ? h("small", null, q.why) : null,
            saveQuestionButton({ q: q.q, options: q.o, answer: q.o[q.a], mine: q.o[q.picked] ?? "", why: q.why || "", from: `Module exam: ${m.subjectTitle}`, href: `/deen/school/exam/${m.id}` }))))),
        h("div", { class: "stack" },
          !r.passed ? h("button", { class: "btn block", type: "button", onclick: () => deenModuleExam({ main, setTitle, params }) }, icon("refresh"), "Back to the exam") : null,
          r.program?.next ? h("a", { class: "btn block" + (r.passed ? "" : " soft"), href: r.program.next.href, "data-link": "" }, "Next: ", r.program.next.title) : null,
          h("a", { class: "btn ghost block", href: "/deen/school/transcript", "data-link": "" }, icon("scroll"), "My transcript"),
          h("a", { class: "btn ghost block", href: `/deen/school/subject/${m.subject}`, "data-link": "" }, icon("book"), "Choose another lesson in this subject"))));
    };
    ask(0);
  }
  intro();
}

/* ---------- v1.51 the transcript: every module's grade, stage by stage ---------- */
export async function deenTranscript({ main, setTitle }) {
  setTitle("Academic transcript", "/deen/school/mine");
  main.className = "main deen-main narrow";
  const d = await deenData().catch(() => ({}));
  if (mustEnrol(d)) return;
  const t = await api.get("/api/deen/school/transcript");
  main.replaceChildren(transcriptPaper(t),
    h("div", { class: "dn-tx-actions" },
      h("button", { class: "btn gold", type: "button", onclick: () => openExport(transcriptDoc(t)) }, icon("download"), "Save my transcript (PDF / Word)"),
      h("button", { class: "btn soft", type: "button", onclick: () => window.print() }, icon("printer"), "Print"),
      reportButton({ cls: "btn soft", label: "Lessons report" }),
      t.certificate ? h("a", { class: "btn soft", href: `/cert/${t.certificate.id}`, "data-link": "" }, icon("award"), "My diploma") : null,
      h("a", { class: "btn ghost", href: "/deen", "data-link": "" }, icon("moon"), "Return to My Deen")));
}

/* ---------- v1.64 the transcript, redesigned: a school record with the learner's photo ---------- */
const longDay = (iso) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "–");
const pctOf = (n) => (n == null ? "–" : `${n}%`);
const standing = (t) => (t.certificate ? "Graduated" : t.lessons.done ? "In good standing" : "Newly enrolled");
const initialsOf = (name) => String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");

function transcriptPaper(t) {
  const lessonsPct = t.lessons.total ? Math.round((t.lessons.done / t.lessons.total) * 100) : 0;
  const ring = (pct) => {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 44 44"); svg.setAttribute("class", "dn-tx-ring"); svg.setAttribute("aria-hidden", "true");
    for (const [cls, len] of [["bg", 100], ...(pct > 0 ? [["fg", pct]] : [])]) {
      const c = document.createElementNS(NS, "circle");
      c.setAttribute("cx", "22"); c.setAttribute("cy", "22"); c.setAttribute("r", "18"); c.setAttribute("pathLength", "100");
      c.setAttribute("class", cls); c.setAttribute("stroke-dasharray", `${len} 100`);
      svg.append(c);
    }
    return svg;
  };
  const photo = t.photo
    ? h("img", { class: "dn-tx-photo", src: t.photo, alt: `Photo of ${t.name}` })
    : h("a", { class: "dn-tx-photo none", href: "/me", "data-link": "", title: "Add your photo on your profile" }, h("b", null, initialsOf(t.name)), h("small", { class: "no-print" }, "Add photo"));
  const stat = (label, value, sub, extra = null) => h("div", { class: "dn-tx-stat" }, extra, h("div", null, h("small", null, label), h("b", null, value), sub ? h("span", null, sub) : null));
  const academyName = t.academyName || ACADEMY_NAME;
  return h("article", { class: "dn-tx", "aria-label": `${academyName} transcript` },
    h("header", { class: "dn-tx-band" },
      h("img", { class: "dn-tx-logo", src: "/brand/mark.svg?v=4", alt: "" }),
      h("div", { class: "grow" }, h("small", null, state.config.appName || "Simrah"), h("b", null, academyName), h("span", { dir: "rtl", lang: "ar" }, `كشف الدرجات · ${ACADEMY_AR_NAME}`)),
      h("div", { class: "dn-tx-kind" }, h("b", null, "Academic transcript"), h("small", null, t.ref || ""))),
    h("section", { class: "dn-tx-id" },
      photo,
      h("div", { class: "dn-tx-who" },
        h("h2", null, t.name || "Student"),
        h("span", { class: "dn-tx-standing" + (t.certificate ? " grad" : "") }, icon(t.certificate ? "award" : "check"), standing(t)),
        h("dl", null,
          h("div", null, h("dt", null, "Student number"), h("dd", null, t.number || "–")),
          h("div", null, h("dt", null, "Enrolled"), h("dd", null, longDay(t.enrolled))),
          h("div", null, h("dt", null, "Issued"), h("dd", null, longDay(t.at))),
          t.certificate ? h("div", null, h("dt", null, "Diploma"), h("dd", null, longDay(t.certificate.issuedAt))) : null))),
    h("section", { class: "dn-tx-stats" },
      stat("Lessons passed", `${t.lessons.done} of ${t.lessons.total}`, `${lessonsPct}% of the school`, ring(lessonsPct)),
      stat("Module exams", `${t.modules.passed} of ${t.modules.total}`, `pass mark ${t.pass}%`),
      stat("Exam average", pctOf(t.average), t.modules.sat ? `over ${t.modules.sat} exam${t.modules.sat === 1 ? "" : "s"}` : "no exam yet"),
      h("div", { class: "dn-tx-stat grade" }, h("small", null, "Overall grade"), h("b", null, t.grade || "–"), h("span", null, t.grade ? t.grades[t.grade] : "after the first module exam"))),
    t.subjects?.length ? h("section", { class: "dn-tx-sec" }, h("h3", null, "Subjects"),
      h("div", { class: "dn-tx-subjects" }, t.subjects.map((s) => {
        const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
        return h("div", { class: `dn-tx-subj tone-${s.tone || "emerald"}` },
          h("span", { class: "dn-tx-subj-ic" }, icon(s.ic || "book")),
          h("div", { class: "grow" }, h("div", { class: "row between" }, h("b", null, s.title), h("small", null, `${s.done}/${s.total}`)),
            h("i", { class: "dn-tx-bar" }, h("i", { style: { width: `${pct}%` } })),
            h("small", null, s.exams ? `Module exams ${s.examsPassed} of ${s.exams}` : "No module exam yet")));
      }))) : null,
    ...t.stages.map((st) => h("section", { class: "dn-tx-sec" },
      h("h3", null, h("span", { class: "dn-tx-stage-n" }, `Stage ${st.n}`), st.title, st.ar ? h("small", { dir: "rtl", lang: "ar" }, st.ar) : null),
      h("table", { class: "dn-tx-table" },
        h("thead", null, h("tr", null, h("th", null, "Module"), h("th", null, "Lessons"), h("th", null, "Average"), h("th", null, "Exam"), h("th", null, "Grade"))),
        h("tbody", null, st.modules.map((m) => h("tr", { class: m.passed ? "passed" : m.open ? "open" : "" },
          h("td", null, h("a", { href: `/deen/school/exam/${m.id}`, "data-link": "" }, icon(m.ic), m.subjectTitle)),
          h("td", null, `${m.done}/${m.total}`), h("td", null, pctOf(m.average)), h("td", null, pctOf(m.exam)),
          h("td", null, h("span", { class: `dn-tx-grade g-${(m.grade || (m.open ? "open" : "none")).toLowerCase()}` }, m.grade || (m.open ? "Open" : "–"))))))))),
    h("section", { class: "dn-tx-key" },
      ...["A", "B", "C"].map((g) => h("span", null, h("span", { class: `dn-tx-grade g-${g.toLowerCase()}` }, g), ` ${t.grades[g]} · ${g === "A" ? "85" : g === "B" ? "70" : "60"}% or more`)),
      h("span", null, h("span", { class: "dn-tx-grade g-open" }, "Open"), " exam ready to sit")),
    h("footer", { class: "dn-tx-foot" },
      h("div", { class: "dn-tx-seal", "aria-hidden": "true" }, h("img", { src: "/brand/mark.svg?v=4", alt: "" }), h("small", null, academyName)),
      h("div", { class: "grow" },
        h("p", null, t.certificate ? `This student has completed every lesson and every module exam of ${academyName} and holds its diploma.` : `The diploma is issued by ${academyName} when every lesson and every module exam is passed.`),
        h("small", null, `Reference ${t.ref || "–"} · issued ${longDay(t.at)}`)),
      h("div", { class: "dn-tx-sign" }, h("i"), h("small", null, `Registrar, ${academyName}`))));
}

/** The transcript as a document to save (PDF or Word), with the learner's photo at the top. */
export function transcriptDoc(t) {
  const r = (text, b = false) => ({ text: String(text ?? ""), ...(b ? { b: true } : {}) });
  const row = (cells, head = false) => ({ head, cells: cells.map((x) => [r(x, head)]) });
  const blocks = [
    { t: "p", runs: [r(t.academyName || ACADEMY_NAME, true), r(` · ${t.academyArabicName || ACADEMY_AR_NAME}`)] },
    t.photo ? { t: "photo", src: t.photo, w: 92 } : null,
    { t: "p", runs: [r("Student: ", true), r(t.name || "")] },
    { t: "p", runs: [r("Student number: ", true), r(t.number || "–"), r("   Enrolled: ", true), r(longDay(t.enrolled))] },
    { t: "p", runs: [r("Standing: ", true), r(standing(t)), r("   Issued: ", true), r(longDay(t.at)), r("   Reference: ", true), r(t.ref || "–")] },
    { t: "h", level: 2, runs: [r("Summary")] },
    { t: "table", rows: [row(["Lessons passed", "Module exams passed", "Exam average", "Overall grade"], true),
      row([`${t.lessons.done} of ${t.lessons.total}`, `${t.modules.passed} of ${t.modules.total}`, pctOf(t.average), t.grade ? `${t.grade} (${t.grades[t.grade]})` : "–"])] },
  ];
  if (t.subjects?.length) blocks.push({ t: "h", level: 2, runs: [r("Subjects")] },
    { t: "table", rows: [row(["Subject", "Lessons passed", "Module exams"], true), ...t.subjects.map((s) => row([s.title, `${s.done} of ${s.total}`, s.exams ? `${s.examsPassed} of ${s.exams}` : "–"]))] });
  for (const st of t.stages) blocks.push({ t: "h", level: 2, runs: [r(`Stage ${st.n}: ${st.title}`)] },
    { t: "table", rows: [row(["Module", "Lessons", "Average", "Exam", "Grade"], true), ...st.modules.map((m) => row([m.subjectTitle, `${m.done}/${m.total}`, pctOf(m.average), pctOf(m.exam), m.grade || (m.open ? "Open" : "–")]))] });
  blocks.push({ t: "hr" },
    { t: "p", runs: [r("Grades: ", true), r(`A ${t.grades.A} (85% or more) · B ${t.grades.B} (70% or more) · C ${t.grades.C} (60% or more). Module exam pass mark ${t.pass}%.`)] },
    { t: "p", runs: [r(t.certificate ? `Diploma awarded on ${longDay(t.certificate.issuedAt)}.` : "The diploma is issued when every lesson and every module exam is passed.")] });
  return { title: `${t.academyName || ACADEMY_NAME} transcript: ${t.name || ""}`.trim(), kind: t.academyName || ACADEMY_NAME, blocks: blocks.filter(Boolean) };
}

/* ---------- v1.48 a chapter of a school book, taught as a lesson ---------- */
export async function deenBookLesson({ main, setTitle, params, onCleanup }) {
  setTitle("Lesson", "/deen/school");
  main.className = "main deen-main narrow";
  onCleanup(() => stopVoice());
  const d = await deenData().catch(() => ({}));
  if (mustEnrol(d)) return;
  const r = await api.get(`/api/deen/school/book/${encodeURIComponent(params.book)}/${encodeURIComponent(params.topic)}`).catch((e) => ({ error: e }));
  if (r.error) return main.replaceChildren(h("div", { class: "empty" }, scene("writing"), h("h3", null, "That lesson isn't ready"), h("p", { class: "muted" }, r.error.message), h("a", { class: "btn soft", href: "/deen/school", "data-link": "" }, "Deen Academy")));
  const l = r.lesson;
  const f = facultyById(l.subject) || FACULTIES[0];
  setTitle(l.title, `/deen/school/subject/${f.id}`);
  const head = h("div", { class: "dn-azkar-top" }, h("div", null, h("small", { class: "muted" }, `${l.book.title} · chapter ${l.n} of ${l.of}`), h("h2", null, l.title)));
  const stage = h("div", { class: "dn-lesson-stage" });
  main.replaceChildren(head, stage);
  lessonPlayer({ head, stage, l, best: r.done, badge: { tone: f.tone, ic: f.ic, title: f.title },
    save: (score) => api.post(`/api/deen/school/book/${encodeURIComponent(l.book.id)}/${encodeURIComponent(params.topic)}/done`, { score }),
    after: (res) => ({
      line: res ? h("p", { class: "dn-level-up" }, icon("award"), ` ${res.level} · ${res.done} of ${res.total} lessons of the school`) : null,
      next: res?.next ? { href: res.next.href, title: `${res.next.title} · ${res.next.subjectTitle}` } : l.next ? { href: `/deen/school/book/${encodeURIComponent(l.book.id)}/${encodeURIComponent(l.next.topic)}`, title: l.next.title } : null,
      back: { href: `/deen/school/subject/${f.id}`, label: f.title },
    }) });
}

export async function deenTrack({ main, setTitle, params }) {
  const tr = trackById(params.track);
  const fac = tr && facultyOfTrack(tr.id);
  setTitle(tr ? tr.title : "Deen Academy", fac ? `/deen/school/subject/${fac.id}` : "/deen/school");
  main.className = "main deen-main narrow";
  if (!tr) return main.replaceChildren(h("div", { class: "empty" }, scene("searching"), h("h3", null, "That course isn't in Deen Academy"), h("a", { class: "btn soft", href: "/deen/school", "data-link": "" }, "Deen Academy")));
  const d = await deenData();
  if (mustEnrol(d)) return;
  const learned = learnedOf(d);
  const ok = (l) => learned[l.id] >= PASS;
  const n = tr.lessons.filter(ok).length;
  const row = (l) => h("li", null, h("a", { class: "dn-lesson-row" + (ok(l) ? " done" : ""), href: `/deen/school/lesson/${l.id}`, "data-link": "" },
    h("span", { class: "dn-lesson-n" }, ok(l) ? icon("check") : String(tr.lessons.indexOf(l) + 1)),
    h("div", { class: "grow" }, h("b", null, l.title), h("small", null, `${l.mins} min · ${l.cards.length} cards · exam of ${l.quiz.length}${learned[l.id] ? (ok(l) ? ` · passed, best ${learned[l.id]}%` : ` · retake the exam (best ${learned[l.id]}%)`) : ""}`)), icon("next")));
  const groups = tr.parts ? tr.parts.map((p) => [p, tr.lessons.filter((l) => l.part === p)]) : [[null, tr.lessons]];
  main.replaceChildren(
    deenHead(tr.title, tr.blurb, tr.ic || "book"),
    h("p", { class: "dn-school-ar center", dir: "rtl", lang: "ar" }, tr.ar),
    h("p", { class: "small muted center" }, `${n} of ${tr.lessons.length} lessons done · about ${Math.round(mins(tr.lessons) / 6) / 10} hours in all`),
    groups.map(([p, ls]) => [p ? h("h3", { class: "section-title" }, p, h("small", null, String(ls.length))) : null, h("ol", { class: "dn-lessons" }, ls.map(row))]),
    tr.kind === "quran" ? h("p", { class: "tiny muted center" }, "Tajweed is learned by listening and reciting. Read each lesson, then recite to a teacher who reads well.") : null);
}

export async function deenLesson({ main, setTitle, params, onCleanup }) {
  const l = lessonById(params.id);
  const tr = l && trackById(l.track);
  const fac = tr && facultyOfTrack(tr.id);
  setTitle(l ? l.title : "Lesson", tr ? `/deen/school/${tr.id}` : "/deen/school");
  main.className = "main deen-main narrow";
  if (!l) return main.replaceChildren(h("div", { class: "empty" }, scene("searching"), h("h3", null, "That lesson isn't in Deen Academy"), h("a", { class: "btn soft", href: "/deen/school", "data-link": "" }, "Deen Academy")));
  onCleanup(() => { stopVoice(); stopAll(); });
  const d = await deenData().catch(() => ({}));
  if (mustEnrol(d)) return;
  const ha = audioUrl(d.audio, `lesson:${l.id}`, "ha"), ar = audioUrl(d.audio, `lesson:${l.id}`, "ar");
  // v1.52.1 the school's own lessons use the shared, interactive lesson player too (checks between the cards,
  // matching, recall before the exam), with their recordings on the first card.
  const lesson = {
    ...l, intro: l.intro || `${tr ? `Part of ${tr.title}. ` : ""}Read ${l.cards.length} short cards, check your understanding as you go, then take the exam.`,
    evidence: (l.refs || []).map((ref) => ({ ref, text: "" })), practice: l.practice || [], views: "", scholar: "",
  };
  const head = h("div", { class: "dn-azkar-top" }, h("div", null, h("small", { class: "muted" }, tr ? `${fac ? `${fac.title} · ` : ""}${tr.title}` : "Deen Academy"), h("h2", null, l.title)));
  const stage = h("div", { class: "dn-lesson-stage" });
  main.replaceChildren(head, stage);
  const best = learnedOf(d)[l.id] ?? null;
  const badge = { tone: fac?.tone || tr?.tone || "emerald", ic: fac?.ic || tr?.ic || "cap", title: fac ? fac.title : tr ? tr.title : "Deen Academy" };
  const after = (res) => {
    // Next: the learner's mixed path (v1.50), else the following lesson of this course not yet done.
    const done = res?.learned || learnedOf(d);
    const k = tr.lessons.indexOf(l);
    const inTrack = [...tr.lessons.slice(k + 1), ...tr.lessons.slice(0, k)].find((x) => !(done[x.id] >= PASS));
    const pn = res?.program?.next;
    return {
      line: [res?.program ? h("p", { class: "dn-level-up" }, icon("award"), ` ${res.program.level} · ${res.program.done} of ${res.program.total} lessons of the school`) : null,
        l.refs?.length ? h("p", { class: "tiny muted" }, `Read more: ${l.refs.join("; ")}`) : null],
      next: pn ? { href: pn.href, title: `${pn.title} · ${pn.subjectTitle}` } : inTrack ? { href: `/deen/school/lesson/${inTrack.id}`, title: inTrack.title } : null,
      back: fac ? { href: `/deen/school/subject/${fac.id}`, label: fac.title } : { href: "/deen/school", label: "Deen Academy" },
    };
  };
  const cardExtras = (k) => (k === 0 ? [ha ? h("button", { class: "chip", type: "button", onclick: () => playUrl(ha) }, icon("speaker"), "Hausa explanation") : null, ar ? h("button", { class: "chip", type: "button", onclick: () => playUrl(ar) }, icon("speaker"), "Arabic") : null] : null);
  // v1.53 the full lesson when Simrah has written it (or is writing it now), else this short one.
  openLesson({ id: l.id, head, stage, full: { badge, after, cardExtras }, short: () => lessonPlayer({ head, stage, l: lesson, best, badge, cardExtras,
    save: async (score) => {
      const res = await api.post(`/api/deen/school/${l.id}`, { score });
      forgetDeen();
      // v1.28: finished offline, it is kept on the phone and counted when the connection is back.
      if (res?.offline) { toast("Saved on your phone. It will count when you're back online."); return null; }
      return res;
    },
    after }) });
}

/* ---------- the hadith ---------- */
export async function deenHadith({ main, setTitle }) {
  setTitle("Hadith", "/deen/school");
  main.className = "main deen-main narrow";
  const d = await deenData({ fresh: true });
  const themes = [...new Set(HADITH.map((x) => x.theme))];
  let theme = "";
  const list = h("div", { class: "stack" });
  const chips = h("div", { class: "dn-chips" }, ["", ...themes].map((th) => h("button", { class: "chip", type: "button", "aria-pressed": String(th === theme), onclick: (e) => { theme = th; for (const b of chips.children) b.setAttribute("aria-pressed", "false"); e.currentTarget.setAttribute("aria-pressed", "true"); draw(); } }, th || "All")));
  const draw = () => list.replaceChildren(HADITH.filter((x) => !theme || x.theme === theme).map((x) => {
    const rec = audioUrl(d.audio, `hadith:${x.id}`, "ar"), recHa = audioUrl(d.audio, `hadith:${x.id}`, "ha");
    return h("details", { class: "card flat dn-dua" }, h("summary", null, h("b", null, x.en.length > 90 ? x.en.slice(0, x.en.lastIndexOf(" ", 90)) + "…" : x.en), h("small", null, `${x.theme} · ${x.ref}`)),
      x.ar ? h("p", { class: "dn-ar", dir: "rtl", lang: "ar" }, x.ar) : null, h("p", { class: "dn-en" }, x.en), h("p", { class: "muted small" }, x.meaning),
      h("div", { class: "row wrap", style: { gap: "6px" } }, rec ? h("button", { class: "chip", type: "button", onclick: () => playUrl(rec) }, icon("speaker"), "Listen") : null, recHa ? h("button", { class: "chip", type: "button", onclick: () => playUrl(recHa) }, icon("speaker"), "Hausa") : null,
        h("button", { class: "chip dn-share-chip", type: "button", onclick: () => shareHadithPicture(x).catch(() => toast("Couldn't make the picture. Try again.")) }, icon("image"), "Share as picture")));
  }));
  draw();
  // v1.46 the two Sahihs, complete, sit above the short selection with meanings.
  const books = h("a", { class: "dn-library-card", href: "/deen/books", "data-link": "" }, h("span", { class: "dn-library-ico" }, icon("book")),
    h("div", { class: "grow" }, h("small", null, "The complete books"), h("b", null, "Hadith Collections"), h("span", null, "Bukhari, Muslim, the Sunan, the Muwatta, Riyad as-Salihin and more, with search")), icon("next"));
  main.replaceChildren(deenHead("Hadith", "A hadith a day, the complete books of al-Bukhari and Muslim, and a selection with what each teaches.", "scroll"), hadithCard(d, { full: true }), books, h("h3", { class: "section-title" }, `A selection with meanings (${HADITH.length})`), chips, list);
}
