import { api } from "../api.js";
import { saveQuestionButton } from "../savedQuestions.js";
import { go, state } from "../main.js";
import { companionFace, confetti, h, icon, scene, toast } from "../ui.js";
import { say, stop as stopVoice } from "../voice.js";
import { knowledgeById, subjectById } from "../deen/knowledge.js";
import { facultyOfSubject } from "../deen/faculties.js";
import { PASS } from "../deen/exam.js";
import { STEP_NAMES, lessonSteps, shuffle, thinkFirst } from "../deen/steps.js";
import { sourcesIn, termsIn } from "../deen/glossary.js";
import { deenData, deenHead, first } from "./deen.js";
import { heading, openExport } from "../export.js";
import { GOALS, mustEnrol } from "./deenCampus.js";

/*
 * v1.30 the Knowledge Library of Deen Academy: 21 subjects covering every area of the deen (from v1.48 each
 * sits under a subject of the school, and all of it counts towards the certificate). Each lesson is written by Simrah the first time anyone opens it, then kept for everyone:
 * a few cards, the evidence, what to do this week, where the schools differ (Maliki first), and three questions.
 */
const admin = () => state.user?.role === "admin";

export async function deenKnowledge({ main, setTitle }) {
  setTitle("Knowledge Library", "/deen/school");
  main.className = "main deen-main narrow";
  const d = await deenData({ fresh: true });
  if (mustEnrol(d)) return;
  const r = await api.get("/api/deen/knowledge");
  const goals = d.school?.enrol?.goals || [];
  const mine = new Set(goals.map((g) => GOALS[g]?.[2]).filter(Boolean));
  const subj = (s) => {
    const n = s.lessons.filter((l) => l.done >= PASS).length;
    return h("a", { class: `dn-subject tone-${s.tone}` + (mine.has(s.id) ? " mine" : ""), href: `/deen/knowledge/${s.id}`, "data-link": "" },
      h("span", { class: "dn-month-ico" }, icon(s.ic)),
      h("b", null, s.title), h("small", { class: "dn-track-ar", dir: "rtl", lang: "ar" }, s.ar),
      h("i", { class: "dn-track-bar", style: { "--p": `${(n / s.lessons.length) * 100}%` } }), h("small", null, `${n} of ${s.lessons.length}`),
      mine.has(s.id) ? h("span", { class: "dn-subject-for" }, icon("target")) : null);
  };
  const ordered = [...r.subjects.filter((s) => mine.has(s.id)), ...r.subjects.filter((s) => !mine.has(s.id))];
  main.replaceChildren(
    deenHead("Knowledge Library", "Every area of the deen, a short lesson at a time. Each subject is part of Deen Academy.", "library"),
    h("div", { class: "dn-lib-stats" },
      h("div", null, h("b", null, String(r.done)), h("small", null, "lessons passed")),
      h("div", null, h("b", null, String(r.total)), h("small", null, "in the library")),
      h("div", null, h("b", null, String(r.subjects.length)), h("small", null, "subjects"))),
    mine.size ? h("p", { class: "small muted" }, icon("target"), " Subjects for your goals come first.") : null,
    h("div", { class: "dn-year dn-subjects" }, ordered.map(subj)),
    h("p", { class: "tiny muted center" }, `Written by ${state.config.assistantName} from the Qur'an, the authentic Sunnah and the classical books, the Maliki school first, and kept for everyone. For your own situation, ask a scholar you trust.`));
}

export async function deenSubject({ main, setTitle, params }) {
  const s = subjectById(params.subject);
  setTitle(s ? s.title : "Knowledge Library", "/deen/knowledge");
  main.className = "main deen-main narrow";
  if (!s) return main.replaceChildren(h("div", { class: "empty" }, scene("searching"), h("h3", null, "That subject isn't in the library"), h("a", { class: "btn soft", href: "/deen/knowledge", "data-link": "" }, "The Knowledge Library")));
  const d = await deenData();
  if (mustEnrol(d)) return;
  const r = await api.get("/api/deen/knowledge");
  const mine = r.subjects.find((x) => x.id === s.id) || { lessons: [] };
  const n = mine.lessons.filter((l) => l.done >= PASS).length;
  const next = mine.lessons.find((l) => !(l.done >= PASS));
  main.replaceChildren(
    deenHead(s.title, s.blurb, s.ic),
    h("p", { class: "dn-school-ar center", dir: "rtl", lang: "ar" }, s.ar),
    h("p", { class: "small muted center" }, `${n} of ${mine.lessons.length} lessons passed`),
    next ? h("a", { class: "btn gold block", href: `/deen/knowledge/lesson/${next.id}`, "data-link": "" }, icon("play"), n ? `Next: ${next.title}` : "Start with the first lesson") : null,
    h("ol", { class: "dn-lessons" }, mine.lessons.map((l, i) => h("li", null, h("a", { class: "dn-lesson-row" + (l.done >= PASS ? " done" : ""), href: `/deen/knowledge/lesson/${l.id}`, "data-link": "" },
      h("span", { class: "dn-lesson-n" }, l.done >= PASS ? icon("check") : String(i + 1)),
      h("div", { class: "grow" }, h("b", null, l.title), h("small", null, l.done >= PASS ? `Passed · best ${l.done}%` : l.done != null ? `Retake the exam · best ${l.done}%, pass mark ${PASS}%` : l.ready ? "Ready to read" : `${state.config.assistantName} writes it when you open it`)),
      icon("next"))))));
}

export async function deenKnowledgeLesson({ main, setTitle, params, onCleanup }) {
  const meta = knowledgeById(params.id);
  const s = meta && subjectById(meta.subject);
  setTitle(meta ? meta.title : "Lesson", s ? `/deen/knowledge/${s.id}` : "/deen/knowledge");
  main.className = "main deen-main narrow";
  if (!meta) return main.replaceChildren(h("div", { class: "empty" }, scene("searching"), h("h3", null, "That lesson isn't in the library"), h("a", { class: "btn soft", href: "/deen/knowledge", "data-link": "" }, "The Knowledge Library")));
  onCleanup(() => stopVoice());
  const d = await deenData().catch(() => ({}));
  if (mustEnrol(d)) return;
  const who = state.config.assistantName;
  const head = h("div", { class: "dn-azkar-top" }, h("div", null, h("small", { class: "muted" }, s.title), h("h2", null, meta.title)));
  const stage = h("div", { class: "dn-lesson-stage" });
  main.replaceChildren(head, stage);

  const load = async (rewrite = false) => {
    stage.replaceChildren(h("div", { class: "dn-writing" }, companionFace(56, "thinking"),
      h("b", null, rewrite ? `${who} is rewriting this lesson…` : `${who} is getting your lesson ready…`),
      h("small", null, "The first time anyone opens a lesson it is written from the Qur'an, the Sunnah and the books of fiqh. It takes a few seconds, then it's kept for everyone.")));
    try {
      return rewrite ? await api.post(`/api/admin/deen/knowledge/${meta.id}/rewrite`, {}) : await api.get(`/api/deen/knowledge/${meta.id}`);
    } catch (e) {
      if (e.status === 409) { go(`/deen/school/enrol?next=${encodeURIComponent(location.pathname)}`, { replace: true }); return null; }
      stage.replaceChildren(h("div", { class: "empty" }, scene("writing"), h("h3", null, "The lesson isn't ready"), h("p", { class: "muted" }, e.message),
        h("button", { class: "btn soft", type: "button", onclick: () => run() }, icon("refresh"), "Try again")));
      return null;
    }
  };
  const run = async (rewrite = false) => {
    const r = await load(rewrite);
    if (!r?.lesson) return;
    play(r.lesson, r.done);
  };
  const after = (l) => (res) => {
    const sub = subjectById(l.subject);
    const nextL = sub.lessons[sub.lessons.findIndex((x) => x.id === l.id) + 1];
    return {
      line: res?.done != null ? h("p", { class: "dn-level-up" }, icon("library"), ` ${res.done} of ${res.total} library lessons passed`) : res?.program ? h("p", { class: "dn-level-up" }, icon("award"), ` ${res.program.level} · ${res.program.done} of ${res.program.total} lessons of the school`) : null,
      // v1.50 the next lesson on the learner's mixed path, across the subjects.
      next: res?.program?.next ? { href: res.program.next.href, title: `${res.program.next.title} · ${res.program.next.subjectTitle}` } : nextL ? { href: `/deen/knowledge/lesson/${nextL.id}`, title: nextL.title } : null,
      back: facultyOfSubject(sub.id) ? { href: `/deen/school/subject/${facultyOfSubject(sub.id).id}`, label: facultyOfSubject(sub.id).title } : { href: `/deen/knowledge/${sub.id}`, label: sub.title },
    };
  };

  const play = (l, best) => lessonPlayer({ head, stage, l, best, badge: s, rewrite: admin() ? () => run(true) : null,
    save: (score) => api.post(`/api/deen/knowledge/${l.id}/done`, { score }),
    after: after(l) });
  // v1.53 the full lesson when it is written (or being written now), else the short one.
  openLesson({ id: meta.id, head, stage, short: () => run(),
    full: { badge: s, after: after({ id: meta.id, subject: meta.subject }), extra: { subject: meta.subject } } });
}

/**
 * v1.53 a Deen Academy lesson in full: shown at once when Simrah has written it; while she writes it (the first time
 * anyone opens it) a short wait, with the short version to read meanwhile; otherwise the short version.
 */
// v1.54 the language a learner reads Deen Academy in: English, or Hausa, Yoruba or Fulfulde (translated once for everyone).
const LANG_NAMES = { "": "English", ha: "Hausa", yo: "Yorùbá", ff: "Fulfulde", igl: "Igala" };
const langOf = () => { try { const v = localStorage.getItem("deen-lang") || ""; return v in LANG_NAMES ? v : ""; } catch { return ""; } };
const setLang = (v) => { try { v ? localStorage.setItem("deen-lang", v) : localStorage.removeItem("deen-lang"); } catch { /* private window */ } };

export async function openLesson({ id, head, stage, short, full }) {
  const lang = langOf();
  const q = lang ? `?lang=${lang}` : "";
  let r;
  try { r = await api.get(`/api/deen/deep/${encodeURIComponent(id)}${q}`); } catch {
    // v1.64 offline with the lesson saved in English only: the English one.
    try { if (!q) throw 0; r = await api.get(`/api/deen/deep/${encodeURIComponent(id)}`); } catch { return short(); }
  }
  const who = state.config.assistantName;
  const again = () => openLesson({ id, head, stage, short, full });
  // The language bar, under the lesson's title: one tap reads it in that language.
  const bar = (langs = []) => {
    head.querySelector(".dn-langbar")?.remove();
    const ready = Object.fromEntries(langs.map((x) => [x.code, x.ready]));
    head.append(h("div", { class: "dn-langbar", role: "group", "aria-label": "Language" }, h("small", null, icon("globe"), " Read in"),
      ...Object.entries(LANG_NAMES).map(([code, name]) => h("button", { type: "button", class: "chip" + (code === lang ? " on" : ""), "aria-pressed": String(code === lang), lang: code || "en",
        onclick: () => { if (code !== lang) { setLang(code); again(); } } }, name, code && ready[code] ? h("i", { class: "dn-lang-ready", title: "Ready" }) : null))));
  };
  const play = (r) => {
    bar(r.langs);
    if (r.langNote && lang) toast(r.langNote === "later" ? `You've opened several new translations today; this one shows in English until tomorrow.` : r.langNote === "off" ? `The ${LANG_NAMES[lang]} version can't be written just now, so here it is in English.` : `${who} couldn't translate it just now; here it is in English. Try again in a few minutes.`);
    return lessonPlayer({ ...full, head, stage, l: fullLesson(r.lesson, full.extra), best: r.done,
      exam: { start: () => api.post(`/api/deen/deep/${encodeURIComponent(id)}/exam`, { lang: r.lesson.lang || "" }), submit: (sid, answers) => api.post(`/api/deen/deep/paper/${encodeURIComponent(sid)}`, { answers }) },
      rewrite: admin() && !r.lesson.lang ? async () => {
        stage.replaceChildren(h("div", { class: "dn-writing" }, companionFace(56, "thinking"), h("b", null, `${who} is rewriting the full lesson…`), h("small", null, "This takes a minute or two.")));
        try { play(await api.post(`/api/admin/deen/deep/${encodeURIComponent(id)}/rewrite`, {})); } catch (e) { toast(e.message); again(); }
      } : null });
  };
  if (r.status === "ready") return play(r);
  if (r.status !== "writing") return short();
  let waiting = true, tries = 0;
  const translating = !!r.translating;
  const otherBtn = translating
    ? h("button", { class: "btn soft", type: "button", onclick: async () => { waiting = false; try { const en = await api.get(`/api/deen/deep/${encodeURIComponent(id)}`); if (en.status === "ready") return play(en); } catch { /* the short one */ } short(); } }, icon("book"), "Read it in English now")
    : h("button", { class: "btn soft", type: "button", onclick: () => { waiting = false; short(); } }, icon("book"), "Read the short version now");
  stage.replaceChildren(h("div", { class: "dn-writing dn-writing-full" }, companionFace(56, "thinking"),
    h("b", null, translating ? `${who} is putting this lesson into ${LANG_NAMES[lang]}` : `${who} is writing this lesson in full`),
    h("p", { class: "small" }, translating
      ? `The whole lesson and its exam, translated once for every learner who reads in ${LANG_NAMES[lang]}. The Arabic, the ayat and the hadith stay as they are. It takes a minute or two.`
      : "Every Deen Academy lesson is now taught in depth: the full explanation with its evidence and examples, cases to think through, and a required exam. This one is being written now, once, for every learner. It takes a minute or two."),
    h("div", { class: "dn-progress dn-busy" }, h("i")), otherBtn));
  const poll = async () => {
    if (!waiting || !stage.isConnected) return;
    if (++tries > 45) { waiting = false; return translating ? otherBtn.click() : short(); }
    let x;
    try { x = await api.get(`/api/deen/deep/${encodeURIComponent(id)}${q}`); } catch { x = null; }
    if (!waiting || !stage.isConnected) return;
    if (x?.status === "ready") { waiting = false; return play(x); }
    if (x && x.status !== "writing") { waiting = false; if (x.error) toast(x.error); return short(); }
    setTimeout(poll, 6000);
  };
  setTimeout(poll, 6000);
}
const wordCount = (s) => String(s || "").split(/\s+/).filter(Boolean).length;
/** The full lesson in the player's shape: its sections are the cards; the exam is held on the server. */
function fullLesson(d, extra = {}) {
  const w = d.sections.reduce((n, x) => n + wordCount(x.t) + wordCount(x.ex), 0);
  return { ...d, ...extra, deep: true, intro: d.summary, cards: d.sections, mins: Math.max(8, Math.round(w / 170) + Math.ceil((d.examSize || 10) / 2)),
    quiz: [], evidence: [], practice: d.practice || [] };
}

/** v1.49 the exam's verdict: passed (PASS% or more) or not yet, with what to do. */
export function examVerdict(right, n, score) {
  if (!n) return [h("h2", null, "MashaAllah, read!"), h("p", null, `May Allah increase you in knowledge${first() ? `, ${first()}` : ""}, and make it a proof for you.`)];
  const ok = score >= PASS;
  return [
    h("p", { class: "dn-exam-mark" + (ok ? " pass" : " fail") }, icon(ok ? "check" : "refresh"), ` ${score}% · ${ok ? "Passed" : `Not passed yet (pass mark ${PASS}%)`}`),
    h("h2", null, ok ? (right === n ? "MashaAllah, full marks!" : "Passed. Well done!") : "Almost there"),
    h("p", null, `${right} of ${n} right${first() ? `, ${first()}` : ""}. ${ok ? "This lesson now counts towards your certificate. May Allah increase you in knowledge." : "Read the lesson again, then retake the exam. It counts once you pass."}`),
  ];
}

/**
 * v1.48 the lesson player shared by the Knowledge Library and the books of Deen Academy: an intro, the cards, the
 * evidence (or the book's own words), then the questions. A lesson with no questions is finished after the reading.
 */
export function lessonPlayer(args) {
  // v1.53 `exam` ({ start, submit }) is the server-marked exam of a full lesson; without it the lesson's own quiz is used.
  const { head, stage, l, best, badge, rewrite = null, save, after, cardExtras = null, exam = null, together = null, certText = "" } = args;
  const who = state.config.assistantName;
  const answers = [];
  // v1.52 the lesson is a list of steps: the cards with checks between them, matching the ideas, a case to think
  // through (lessons written from 1.52), the evidence, a recall before the exam, then the exam. The checks are for the
  // learner only: nothing but the exam is marked.
  const steps = lessonSteps(l);
  const examLen = exam ? 1 : l.quiz.length;
  const total = steps.length + examLen;
  // A full lesson's own terms are explained with a tap too, along with the glossary.
  const extra = l.terms?.length ? Object.fromEntries(l.terms.map((x) => [x.term, x.def])) : null;
  const flagged = new Set();
  const plan = new Set(readPlan(l.id || l.title));
  let at = 0;
  // v1.52.1 the lesson's map: one mark per step (cards, checks, matching, evidence, recall, the exam), with where you
  // are and what comes next written under it.
  const marks = [...steps.slice(1).map((x) => x.t), ...(examLen ? ["exam"] : [])];
  const map = h("div", { class: "dn-map", role: "img", "aria-label": `${marks.length} steps` }, marks.map((t) => h("i", { class: `m-${t}`, title: STEP_NAMES[t] })));
  const cap = h("p", { class: "dn-map-cap" });
  head.querySelector(".dn-progress")?.remove();
  head.querySelector(".dn-map-wrap")?.remove();
  head.append(h("div", { class: "dn-map-wrap" }, map, cap));
  const pct = (n) => {
    const pos = n >= total ? marks.length : Math.min(n - 1, marks.length - 1); // the intro has no mark; the exam is one
    [...map.children].forEach((el, i) => { el.classList.toggle("done", i < pos); el.classList.toggle("now", i === pos); });
    const here = n >= steps.length ? "exam" : steps[n]?.t;
    const nextT = n >= steps.length ? null : n + 1 < steps.length ? steps[n + 1].t : examLen ? "exam" : null;
    const where = here === "card" ? `${l.deep ? "Part" : "Card"} ${steps[n].k + 1} of ${l.cards.length}` : here === "intro" ? `${marks.length} steps · about ${l.mins} min` : n >= total ? "Done" : STEP_NAMES[here];
    cap.textContent = nextT && here !== "intro" ? `${where} · next: ${nextT === "card" ? "a card" : STEP_NAMES[nextT].toLowerCase()}` : where;
  };
  const revealed = new Set();
  const nav = (back, label, fwd, { locked = false } = {}) => {
    const go = h("button", { class: "btn block", type: "button", disabled: locked, onclick: () => { stopVoice(); fwd(); } }, label, icon("next"));
    const row = h("div", { class: "row between", style: { gap: "8px" } },
      back ? h("button", { class: "btn ghost", type: "button", onclick: () => { stopVoice(); back(); } }, icon("back"), "Back") : h("span"), go);
    row.unlock = () => { go.disabled = false; };
    return row;
  };
  const show = (n) => {
    at = n; pct(n);
    const st = steps[n];
    const back = n ? () => show(n - 1) : null;
    const fwd = () => (n < steps.length - 1 ? show(n + 1) : exam ? serverExam() : l.quiz.length ? quiz(0) : finish());
    const label = n === steps.length - 1 ? (examLen ? "Take the exam" : "Finish") : steps[n + 1].t === "evidence" ? (l.book ? "From the book" : "The evidence") : "Next";
    const view = VIEWS[st.t](st, back, fwd, label);
    stage.replaceChildren(...view);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const cardAt = (k) => steps.findIndex((x) => x.t === "card" && x.k === k);
  const read = l.read || (l.surah ? { href: `/deen/quran/${l.surah}`, label: "Recite the surah in the Qur'an" } : null);
  const readBtn = () => (read ? h("a", { class: "btn soft small", href: read.href, "data-link": "" }, icon(l.surah ? "quran" : "book"), read.label) : null);
  const askHref = (c) => `/deen/ask?q=${encodeURIComponent(`In the lesson "${l.title}", about "${c.h}": `)}`;
  const VIEWS = {
    intro: (st, back, fwd) => [h("article", { class: "dn-lcard dn-k-intro" },
      h("span", { class: `dn-k-badge tone-${badge.tone}` }, icon(badge.ic), badge.title),
      h("h3", null, l.title), h("p", null, l.intro), readBtn(),
      l.objectives?.length ? h("div", { class: "dn-objectives" }, h("b", null, "By the end of this lesson you will be able to:"), h("ul", null, l.objectives.map((o) => h("li", null, o)))) : null,
      h("ul", { class: "dn-k-plan" }, h("li", null, icon("book"), l.deep ? `${l.cards.length} parts, taught in full` : `${l.cards.length} cards to read`),
        steps.some((x) => x.t === "check" || x.t === "match") ? h("li", null, icon("target"), "Short checks as you go (not marked)") : null,
        steps.some((x) => x.t === "case") ? h("li", null, icon("scale"), `${steps.filter((x) => x.t === "case").length > 1 ? "Real-life cases" : "A real-life case"} to think through`) : null,
        l.teach ? h("li", null, icon("chat"), "Teach it back in your own words") : null,
        examLen ? h("li", null, icon("award"), `${exam ? `A required exam of ${l.examSize} questions` : `An exam of ${l.quiz.length} question${l.quiz.length === 1 ? "" : "s"}`}, pass mark ${PASS}%${exam ? ": the lesson counts only when you pass it" : ""}`) : null),
      h("small", { class: "muted" }, `About ${l.mins} min${best != null ? ` · your best ${best}%${best < PASS ? " (not passed yet)" : ""}` : ""}`),
      best >= PASS ? h("button", { class: "btn soft small block dn-save-lesson", type: "button", onclick: () => openExport(lessonDoc(l, { badge, best })) }, icon("download"), "Save this lesson (PDF / Word)") : null,
      rewrite ? h("button", { class: "chip", type: "button", onclick: rewrite }, icon("refresh"), l.deep ? "Rewrite the full lesson (admin)" : "Rewrite this lesson (admin)") : null),
      nav(null, "Begin", fwd)],
    card: (st, back, fwd, label) => {
      const c = l.cards[st.k];
      const mark = h("button", { class: "chip dn-flag" + (flagged.has(st.k) ? " on" : ""), type: "button", "aria-pressed": flagged.has(st.k) ? "true" : "false", onclick: () => {
        flagged.has(st.k) ? flagged.delete(st.k) : flagged.add(st.k);
        mark.classList.toggle("on", flagged.has(st.k)); mark.setAttribute("aria-pressed", flagged.has(st.k) ? "true" : "false");
        mark.lastChild.textContent = flagged.has(st.k) ? "Marked to revisit" : "Revisit this later";
      } }, icon("flag"), h("span", null, flagged.has(st.k) ? "Marked to revisit" : "Revisit this later"));
      // v1.52.1 the card itself: think first, then the explanation with its key point first, its terms explained with
      // a tap, and the sources it names set out.
      const row = nav(back, label, fwd, { locked: !revealed.has(st.k) });
      const def = h("p", { class: "dn-term-def", hidden: true, "aria-live": "polite" });
      const skip = [];
      const rich = (text) => termsIn(text, { skip, extra, max: l.deep ? 2 : 3 }).map((x) => {
        if (typeof x === "string") return x;
        skip.push(x.term);
        const b = h("button", { class: "dn-term", type: "button", "aria-expanded": "false", onclick: () => {
          const open = def.hidden || def.dataset.term !== x.term;
          for (const t of body.querySelectorAll(".dn-term")) t.setAttribute("aria-expanded", "false");
          def.hidden = !open; def.dataset.term = x.term;
          if (open) { b.setAttribute("aria-expanded", "true"); def.replaceChildren(h("b", null, x.term), ": ", x.def); }
        } }, x.term);
        return b;
      });
      // The key point (the first sentence) first, then the rest in its paragraphs and lists.
      const paras = String(c.t).split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
      const ss = sentences(paras[0] || c.t);
      const rest = [ss.slice(1).join(" "), ...paras.slice(1)].filter(Boolean);
      const block = (para) => {
        const lines = para.split("\n").map((x) => x.trim()).filter(Boolean);
        if (lines.length > 1 && lines.slice(1).every((x) => /^[-•]\s/.test(x)) || lines.every((x) => /^[-•]\s/.test(x))) {
          const lead = /^[-•]\s/.test(lines[0]) ? null : lines.shift();
          return [lead ? h("p", null, ...rich(lead)) : null, h("ul", { class: "dn-card-list" }, lines.map((x) => h("li", null, ...rich(x.replace(/^[-•]\s+/, "")))))];
        }
        return h("p", null, ...rich(lines.join(" ")));
      };
      const srcs = c.ev?.length ? [] : sourcesIn(c.t);
      const body = h("div", { class: "dn-card-body" },
        h("p", { class: "dn-lead" }, ...rich(ss[0] || c.t)),
        ...rest.map(block),
        def,
        c.ex ? h("div", { class: "dn-example" }, h("small", null, icon("bulb"), " Example"), h("p", null, ...rich(c.ex))) : null,
        // v1.55 in an academy lesson: a question to talk over together before going on
        c.pause ? h("div", { class: "dn-pause" }, h("small", null, icon("chat"), " Pause and talk together"), h("p", null, c.pause)) : null,
        c.ev?.length ? h("div", { class: "dn-src dn-src-list" }, icon("book"), h("div", null, h("small", null, "The evidence"),
          ...c.ev.map((e) => h("div", { class: "dn-src-item" }, h("b", null, e.ref), e.text ? h("span", null, e.text) : null,
            e.book ? h("details", { class: "small" }, h("summary", { class: "hb-checked" }, icon("check"), `Checked in ${e.book.ref}`), h("p", null, e.book.en), h("a", { href: e.book.link, "data-link": "" }, "Read it in the book ", icon("next"))) : null)))) : null,
        srcs.length ? h("div", { class: "dn-src" }, icon("book"), h("span", null, h("small", null, srcs.length > 1 ? "Sources" : "Source"), srcs.join(" · "))) : null,
        h("div", { class: "row wrap", style: { gap: "6px" } },
          h("button", { class: "chip", type: "button", onclick: () => say(`${c.h}. ${c.t}`, { lang: l.lang || "" }).catch(() => {}) }, icon("speaker"), "Read aloud"),
          mark,
          h("a", { class: "chip", href: askHref(c), "data-link": "" }, icon("chat"), "Ask a question"),
          ...(cardExtras?.(st.k) || [])));
      const think = revealed.has(st.k) ? null : h("div", { class: "dn-think" },
        h("small", null, icon("help"), " Think first"), h("p", null, thinkFirst(c)),
        h("button", { class: "btn soft small", type: "button", onclick: () => { revealed.add(st.k); think.remove(); body.hidden = false; body.classList.add("in"); row.unlock(); } }, icon("eye"), "Show the explanation"));
      body.hidden = !revealed.has(st.k);
      return [h("article", { class: "dn-lcard dn-card" + (l.deep ? " deep" : "") },
        h("small", null, `${l.deep ? "Part" : "Card"} ${st.k + 1} of ${l.cards.length}`), h("h3", null, c.h), think, body), row];
    },
    check: (st, back, fwd, label) => {
      const opts = h("div", { class: "stack" });
      const why = h("div", { class: "dn-why", hidden: true });
      const row = nav(back, label, fwd, { locked: true });
      st.o.forEach((o, j) => opts.append(h("button", { class: "dn-opt", type: "button", onclick: (e) => {
        for (const b of opts.children) b.disabled = true;
        const ok = j === st.a;
        e.currentTarget.classList.add(ok ? "right" : "wrong");
        opts.children[st.a].classList.add("right");
        why.hidden = false;
        why.replaceChildren(h("b", null, ok ? "Yes. " : "Not quite. "), `That is from “${st.o[st.a]}”.`,
          ok ? null : " ", ok ? null : h("button", { class: "linklike", type: "button", onclick: () => show(cardAt(st.from)) }, "Read that card again"));
        skip.remove();
        row.unlock();
      } }, h("span", null, String.fromCharCode(65 + j)), o)));
      const skip = h("button", { class: "linklike tiny", type: "button", onclick: () => { skip.remove(); row.unlock(); } }, "Skip this check");
      return [h("article", { class: "dn-lcard dn-check" },
        h("small", null, icon("target"), " Check your understanding"),
        h("h3", null, "Which idea is this?"), h("blockquote", { class: "dn-quote" }, st.q), opts, why, skip), row];
    },
    match: (st, back, fwd, label) => {
      const row = nav(back, label, fwd, { locked: true });
      const hint = h("p", { class: "muted small" }, "Tap an idea, then the line that explains it.");
      let picked = null, done = 0, misses = 0;
      const left = h("div", { class: "match-col" }), right = h("div", { class: "match-col" });
      const mk = (kind, i, text) => {
        const btn = h("button", { class: "match-item " + kind, type: "button" }, text);
        btn.addEventListener("click", () => {
          if (btn.classList.contains("done")) return;
          if (!picked || picked.kind === kind) { picked?.btn.classList.remove("sel"); picked = { kind, i, btn }; btn.classList.add("sel"); return; }
          const other = picked.btn;
          if (picked.i === i) {
            [btn, other].forEach((x) => { x.classList.remove("sel"); x.classList.add("done"); });
            if (++done === st.pairs.length) { hint.textContent = misses ? `All matched, with ${misses} second ${misses === 1 ? "try" : "tries"}.` : "All matched at the first try."; skip.remove(); row.unlock(); }
          } else {
            misses++;
            [btn, other].forEach((x) => { x.classList.add("shake"); setTimeout(() => x.classList.remove("shake", "sel"), 400); });
          }
          picked = null;
        });
        return btn;
      };
      const skip = h("button", { class: "linklike tiny", type: "button", onclick: () => { skip.remove(); row.unlock(); } }, "Skip");
      shuffle(st.pairs.map((p, i) => [i, p.h])).forEach(([i, t]) => left.append(mk("term", i, t)));
      shuffle(st.pairs.map((p, i) => [i, p.t])).forEach(([i, t]) => right.append(mk("def", i, t)));
      return [h("article", { class: "dn-lcard dn-match" },
        h("small", null, icon("layers"), " Put it together"), h("h3", null, "Match each idea to its meaning"), hint, h("div", { class: "match" }, left, right), skip), row];
    },
    case: (st, back, fwd, label) => {
      const c = st.i >= 0 && l.cases ? l.cases[st.i] : l.case;
      const row = nav(back, label, fwd, { locked: true });
      const opts = h("div", { class: "stack" });
      const why = h("div", { class: "dn-why", hidden: true });
      c.o.forEach((o, j) => opts.append(h("button", { class: "dn-opt", type: "button", onclick: (e) => {
        for (const b of opts.children) b.disabled = true;
        e.currentTarget.classList.add(j === c.a ? "right" : "wrong");
        opts.children[c.a].classList.add("right");
        why.hidden = false;
        why.replaceChildren(h("b", null, j === c.a ? "That's the sound answer. " : "A better answer is marked. "), c.why);
        row.unlock();
      } }, h("span", null, String.fromCharCode(65 + j)), o)));
      return [h("article", { class: "dn-lcard dn-case" },
        h("small", null, icon("scale"), " A case to think through"), h("p", { class: "dn-case-s" }, c.s), h("h3", null, c.q || "What should they do?"), opts, why), row];
    },
    evidence: (st, back, fwd, label) => [h("article", { class: "dn-lcard dn-k-evidence" },
      readBtn(),
      l.evidence.length ? [h("h3", null, l.book ? "In the book's words" : "The evidence"), h("ul", { class: "dn-k-refs" }, l.evidence.map((e) => h("li", null, h("b", null, e.ref), e.text ? h("span", null, e.text) : null)))] : null,
      l.views ? [h("h4", null, "Where the schools differ"), h("p", null, l.views)] : null,
      l.practice.length ? [h("h4", null, "This week"), h("p", { class: "tiny muted" }, "Choose what you will do. Your choices are kept on this device."),
        h("div", { class: "dn-k-do stack" }, l.practice.map((p) => {
          const b = h("button", { class: "dn-commit" + (plan.has(p) ? " on" : ""), type: "button", "aria-pressed": plan.has(p) ? "true" : "false", onclick: () => {
            plan.has(p) ? plan.delete(p) : plan.add(p);
            b.classList.toggle("on", plan.has(p)); b.setAttribute("aria-pressed", plan.has(p) ? "true" : "false");
            savePlan(l.id || l.title, [...plan]);
          } }, h("span", { class: "dn-commit-box" }, icon("check")), h("span", null, p));
          return b;
        }))] : null,
      l.scholar ? h("p", { class: "dn-k-scholar" }, icon("help"), " ", l.scholar) : null),
      nav(back, label, fwd)],
    // v1.53 the opening of a full lesson: a real situation, then a question to reason about before learning.
    hook: (st, back, fwd, label) => {
      const p = l.predict;
      const row = nav(back, label, fwd, { locked: !!p });
      const why = h("div", { class: "dn-why", hidden: true });
      const opts = p ? h("div", { class: "stack" }, p.o.map((o, j) => h("button", { class: "dn-opt", type: "button", onclick: (e) => {
        for (const b of opts.children) b.disabled = true;
        e.currentTarget.classList.add(j === p.a ? "right" : "wrong");
        opts.children[p.a].classList.add("right");
        why.hidden = false;
        why.replaceChildren(h("b", null, j === p.a ? "Well reasoned. " : "Not quite. "), p.why || "");
        row.unlock();
      } }, h("span", null, String.fromCharCode(65 + j)), o))) : null;
      return [h("article", { class: "dn-lcard dn-hook" },
        h("small", null, icon("compass"), " Before you begin"),
        l.hook ? h("p", { class: "dn-case-s" }, l.hook) : null,
        p ? [h("h3", null, p.q), h("p", { class: "tiny muted" }, "Reason it out before you read. This is not marked."), opts, why] : null), row];
    },
    traps: (st, back, fwd, label) => [h("article", { class: "dn-lcard dn-traps" },
      h("small", null, icon("flag"), " Common misunderstandings"),
      h("h3", null, "What people often get wrong"),
      h("p", { class: "small muted" }, "Read each one and decide whether it is right before you open the answer."),
      h("div", { class: "stack" }, l.traps.map((t) => h("details", { class: "dn-trap" },
        h("summary", null, h("span", { class: "dn-trap-myth" }, `“${t.myth}”`), h("span", { class: "dn-trap-open" }, "Is it right?")),
        h("p", null, h("b", null, "The truth: "), t.truth))))),
      nav(back, label, fwd)],
    teach: (st, back, fwd, label) => {
      const t = l.teach;
      const box = h("textarea", { class: "input", rows: 4, placeholder: "Write or say your explanation here. It stays on this page and is not sent anywhere." });
      const out = h("div", { class: "dn-teach-out", hidden: true },
        h("b", null, "A good explanation includes:"),
        h("div", { class: "stack" }, t.checklist.map((c) => {
          const b = h("button", { class: "dn-commit", type: "button", "aria-pressed": "false", onclick: () => { const on = b.classList.toggle("on"); b.setAttribute("aria-pressed", on ? "true" : "false"); } }, h("span", { class: "dn-commit-box" }, icon("check")), h("span", null, c));
          return b;
        })),
        t.model ? [h("b", null, "A model explanation:"), h("p", { class: "dn-case-s" }, t.model)] : null);
      const show2 = h("button", { class: "btn soft small", type: "button", onclick: () => { out.hidden = false; show2.remove(); } }, icon("eye"), "Compare with a model");
      return [h("article", { class: "dn-lcard dn-teach" },
        h("small", null, icon("chat"), " Teach it back"), h("h3", null, t.prompt),
        h("p", { class: "small muted" }, "Explaining it in your own words is the surest test of understanding. Then tick what your explanation covered."),
        box, show2, out), nav(back, label, fwd)];
    },
    // v1.55 the together part of an academy lesson (src/deenDeep.js ACADEMY_SCHEMA); `together` (from the circle's
    // page) says whose role this phone is, and can add the talk panel.
    together: (st, back, fwd, label) => {
      const t = l.together;
      const mine = together?.role || "";
      const ROLE = { husband: "The husband", wife: "The wife", parents: "Parents", children: "Children", elders: "Grandparents and elders" };
      const agreed = new Set(readPlan(`${l.id}:agree`));
      return [h("article", { class: "dn-lcard dn-together-step" },
        h("small", null, icon(l.circle === "couple" ? "rings" : "family"), " Together"),
        h("h3", null, l.circle === "couple" ? "What this lesson asks of the two of you" : "What this lesson asks of each of you"),
        Object.keys(t.roles || {}).length ? h("div", { class: "dn-roles" }, Object.entries(t.roles).map(([r, text]) => h("div", { class: "dn-role" + (r === mine ? " mine" : "") },
          h("small", null, r === mine ? `For you: ${ROLE[r].toLowerCase()}` : ROLE[r] || r), h("p", null, text)))) : null,
        t.discuss?.length ? h("div", { class: "card flat" }, h("b", null, icon("chat"), " Talk about it"), h("ol", { class: "dn-qs" }, t.discuss.map((q) => h("li", null, q)))) : null,
        t.activity ? h("div", { class: "card flat dn-activity" }, h("b", null, icon("target"), " Do it together this week"), h("p", null, t.activity)) : null,
        t.agreement?.length ? h("div", { class: "card flat" }, h("b", null, icon("check"), " What we agree"), h("p", { class: "tiny muted" }, "Tick what you agree to. Kept on this phone."),
          h("div", { class: "stack" }, t.agreement.map((p) => {
            const b = h("button", { class: "dn-commit" + (agreed.has(p) ? " on" : ""), type: "button", "aria-pressed": agreed.has(p) ? "true" : "false", onclick: () => {
              agreed.has(p) ? agreed.delete(p) : agreed.add(p);
              b.classList.toggle("on", agreed.has(p)); b.setAttribute("aria-pressed", agreed.has(p) ? "true" : "false");
              savePlan(`${l.id}:agree`, [...agreed]);
            } }, h("span", { class: "dn-commit-box" }, icon("check")), h("span", null, p));
            return b;
          }))) : null,
        l.parentsNote && together?.lead ? h("details", { class: "card flat dn-parents-note" }, h("summary", null, icon("lock"), " For the parents only"), h("p", null, l.parentsNote)) : null,
        t.dua ? h("div", { class: "card flat dn-close-dua" }, h("b", null, icon("hands"), " Close with this du'a"), h("p", { class: "dn-ar", dir: "rtl", lang: "ar" }, t.dua.ar), t.dua.en ? h("p", null, t.dua.en) : null, t.dua.ref ? h("small", { class: "muted" }, t.dua.ref) : null,
          h("button", { class: "chip", type: "button", onclick: () => say(t.dua.en || "", { lang: l.lang || "" }).catch(() => {}) }, icon("speaker"), "Read the meaning aloud")) : null,
        together?.talk ? together.talk() : null),
      nav(back, label, fwd)];
    },
    recall: (st, back, fwd, label) => [h("article", { class: "dn-lcard dn-recall" },
      h("small", null, icon("refresh"), " Before the exam"),
      h("h3", null, "Recall each idea"),
      l.keyPoints?.length ? h("div", { class: "dn-keypoints" }, h("b", null, "The key points"), h("ol", null, l.keyPoints.map((k) => h("li", null, k)))) : null,
      h("p", { class: "small muted" }, flagged.size ? `You marked ${flagged.size} card${flagged.size === 1 ? "" : "s"} to revisit. Say each idea to yourself, then open it to check.` : "Say what each card taught in a sentence, then open it to check."),
      h("div", { class: "dn-recall-list" }, l.cards.map((c, k) => h("details", { class: "dn-recall-item" + (flagged.has(k) ? " flagged" : "") },
        h("summary", null, flagged.has(k) ? icon("flag") : null, h("span", null, c.h)), h("p", null, l.deep ? sentences(String(c.t).split(/\n\s*\n/)[0]).slice(0, 2).join(" ") : c.t))))),
      nav(back, label, fwd)],
  };
  const quiz = (k) => {
    const q = l.quiz[k];
    pct(steps.length + k);
    let picked = null;
    const opts = h("div", { class: "stack" });
    const why = h("p", { class: "dn-why", hidden: true });
    const goBtn = h("button", { class: "btn block", type: "button", disabled: true }, k < l.quiz.length - 1 ? "Next question" : "Finish", icon("next"));
    q.o.forEach((o, j) => opts.append(h("button", { class: "dn-opt", type: "button", onclick: (e) => {
      if (picked !== null) return;
      picked = j;
      answers[k] = j === q.a;
      for (const b of opts.children) b.disabled = true;
      e.currentTarget.classList.add(j === q.a ? "right" : "wrong");
      opts.children[q.a].classList.add("right");
      why.hidden = false;
      why.replaceChildren(h("b", null, j === q.a ? "Right. " : "Not quite. "), q.why);
      goBtn.disabled = false;
    } }, h("span", null, String.fromCharCode(65 + j)), o)));
    goBtn.addEventListener("click", () => (k < l.quiz.length - 1 ? quiz(k + 1) : finish()));
    stage.replaceChildren(h("article", { class: "dn-lcard quiz" }, h("small", null, `Exam · question ${k + 1} of ${l.quiz.length}`), h("h3", null, q.q), opts, why), goBtn);
  };
  // v1.53 the required exam of a full lesson: a fresh paper from the server, answered without feedback, handed in,
  // marked there and saved to the school only when passed; then each question with its explanation.
  const serverExam = async () => {
    pct(steps.length);
    stage.replaceChildren(h("p", { class: "muted" }, "Preparing your exam paper…"));
    let paper;
    try { paper = await exam.start(); } catch (e) {
      // v1.64 read offline: the exam is marked on the server, so it waits for a connection.
      if (navigator.onLine === false || e.status === 0) {
        stage.replaceChildren(h("div", { class: "dn-done" }, icon("wifi"), h("h3", null, "The exam needs a connection"),
          h("p", null, "You've read the whole lesson. The exam is marked on the server, so take it when you're back online; the lesson counts once you pass it."),
          h("button", { class: "btn block", type: "button", onclick: () => serverExam() }, icon("refresh"), "Try the exam again"),
          h("button", { class: "btn ghost block", type: "button", onclick: () => show(steps.length - 1) }, icon("back"), "Back to the lesson")));
        return;
      }
      toast(e.message); return show(steps.length - 1);
    }
    const picks = paper.questions.map(() => -1);
    const ask = (k) => {
      const q = paper.questions[k];
      cap.textContent = `Exam · question ${k + 1} of ${paper.questions.length}`;
      const goBtn = h("button", { class: "btn block", type: "button", disabled: picks[k] < 0 }, k < paper.questions.length - 1 ? "Next question" : "Hand in the exam", icon("next"));
      const opts = h("div", { class: "stack" }, q.o.map((o, j) => h("button", { class: "dn-opt" + (picks[k] === j ? " picked" : ""), type: "button", onclick: () => {
        picks[k] = j;
        for (const [i, b] of [...opts.children].entries()) b.classList.toggle("picked", i === j);
        goBtn.disabled = false;
      } }, h("span", null, String.fromCharCode(65 + j)), o)));
      goBtn.addEventListener("click", () => (k < paper.questions.length - 1 ? ask(k + 1) : handIn()));
      stage.replaceChildren(h("article", { class: "dn-lcard quiz" },
        h("small", null, `Exam · question ${k + 1} of ${paper.questions.length} · pass mark ${PASS}%`), h("h3", null, q.q), opts,
        h("p", { class: "tiny muted" }, "Answers are marked when you hand the exam in.")),
        h("div", { class: "row between", style: { gap: "8px" } }, k ? h("button", { class: "btn ghost", type: "button", onclick: () => ask(k - 1) }, icon("back"), "Back") : h("span"), goBtn));
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
    const handIn = async () => {
      stage.replaceChildren(h("p", { class: "muted" }, "Marking…"));
      let res;
      try { res = await exam.submit(paper.id, picks); } catch (e) { toast(e.message); return ask(paper.questions.length - 1); }
      finish(res);
    };
    ask(0);
  };
  const finish = async (marked = null) => {
    pct(total);
    const n = marked ? marked.n : l.quiz.length, right = marked ? marked.right : answers.filter(Boolean).length;
    const score = marked ? marked.score : n ? Math.round((right / n) * 100) : 100;
    let res = marked;
    if (!marked) try { res = await save(Math.max(1, score)); } catch (e) { toast(e.message); }
    const x = after(res, score);
    const cert = res?.certificate;
    if (cert?.fresh) confetti();
    const mine = l.practice.filter((p) => plan.has(p));
    stage.replaceChildren(h("div", { class: "dn-done" }, companionFace(64),
      cert?.fresh ? h("p", { class: "dn-cert-won" }, icon("award"), " ", certText || "You've completed the whole Deen Academy! Your certificate is ready.") : null,
      cert ? h("a", { class: "btn gold block", href: `/cert/${cert.id}`, "data-link": "" }, icon("award"), "See your certificate") : null,
      ...examVerdict(right, n, score),
      x.line,
      marked?.review ? h("details", { class: "card flat dn-exam-review" }, h("summary", null, icon("file"), ` Your answers, with the explanations (${right} of ${n} right)`),
        h("ol", null, marked.review.map((q) => h("li", { class: q.picked === q.a ? "ok" : "no" }, h("b", null, q.q),
          h("p", null, q.picked === q.a ? `✓ ${q.o[q.a]}` : `Your answer: ${q.picked >= 0 ? q.o[q.picked] : "none"}. Right answer: ${q.o[q.a]}.`), q.why ? h("p", { class: "muted" }, q.why) : null,
          saveQuestionButton({ q: q.q, options: q.o, answer: q.o[q.a], mine: q.picked >= 0 ? q.o[q.picked] : "", why: q.why || "", from: l.title, href: location.pathname }))))) : null,
      mine.length ? h("div", { class: "card flat dn-plan-done" }, h("b", null, icon("check"), " Your plan for this week"), h("ul", null, mine.map((p) => h("li", null, p)))) : null,
      flagged.size && n && score >= PASS ? h("p", { class: "small muted" }, `You marked ${flagged.size === 1 ? "a card" : `${flagged.size} cards`} to revisit: ${[...flagged].map((k) => `“${l.cards[k].h}”`).join(", ")}. Come back to ${flagged.size === 1 ? "it" : "them"} in a day or two; that is what makes it stay.`) : null,
      h("div", { class: "stack" },
        // v1.64 a passed lesson can be kept: the whole lesson, its evidence and the exam result, as PDF or Word.
        n && score >= PASS ? h("button", { class: "btn gold block", type: "button", onclick: () => openExport(lessonDoc(l, { badge, best: score, right, n, review: marked?.review, plan: mine })) }, icon("download"), "Save this lesson (PDF / Word)") : null,
        n && score < PASS ? h("button", { class: "btn block", type: "button", onclick: () => lessonPlayer({ ...args, best: Math.max(best ?? 0, score) }) }, icon("refresh"), "Read it again and retake the exam") : null,
        exam && n && score < PASS ? h("button", { class: "btn soft block", type: "button", onclick: () => serverExam() }, icon("award"), "Retake the exam now") : null,
        x.next ? h("a", { class: "btn block" + (n && score < PASS ? " soft" : ""), href: x.next.href, "data-link": "" }, "Next: ", x.next.title) : null,
        h("a", { class: "btn soft block", href: "/deen/ask", "data-link": "" }, icon("chat"), `Ask ${who} a question about it`),
        h("a", { class: "btn ghost block", href: x.back.href, "data-link": "" }, x.back.label))));
  };
  show(0);
}

/**
 * v1.64 a passed lesson as a document to keep (PDF or Word, made on the phone): what it sets out to teach, each part in
 * full with its evidence and example, the terms, the misunderstandings, the key points, the plan, and the exam result
 * with the explanations when it was just taken.
 */
export function lessonDoc(l, { badge = null, best = null, right = null, n = null, review = null, plan = [] } = {}) {
  const r = (text, b = false) => ({ text: String(text ?? ""), ...(b ? { b: true } : {}) });
  const p = (text, extra = {}) => ({ t: "p", runs: [r(text)], ...extra });
  const paras = (t) => String(t || "").split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean).flatMap((para) => {
    const lines = para.split("\n").map((x) => x.trim()).filter(Boolean);
    return lines.map((x) => (/^[-•]\s/.test(x) ? { t: "li", runs: [r(x.replace(/^[-•]\s+/, ""))], ordered: false, depth: 0 } : p(x)));
  });
  const list = (items, ordered = false) => items.map((x, i) => ({ t: "li", runs: typeof x === "string" ? [r(x)] : x, ordered, n: i + 1, depth: 0 }));
  const today = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const blocks = [
    { t: "p", runs: [r("Student: ", true), r(state.user?.name || ""), r("   Saved: ", true), r(today)] },
    best != null ? { t: "p", runs: [r("Exam result: ", true), r(`${best}%${right != null ? ` (${right} of ${n} right)` : ""}, passed (pass mark ${PASS}%)`)] } : null,
    l.intro ? p(l.intro) : null,
  ].filter(Boolean);
  if (l.objectives?.length) blocks.push(heading("What this lesson teaches"), ...list(l.objectives));
  if (l.hook) blocks.push(heading("To begin"), p(l.hook));
  blocks.push(heading(l.deep ? "The lesson" : "The lesson, card by card"));
  l.cards.forEach((c, i) => {
    blocks.push(heading(`${i + 1}. ${c.h}`, 3), ...paras(c.t));
    if (c.ev?.length) blocks.push({ t: "p", runs: [r("Evidence", true)] }, ...list(c.ev.map((e) => [r(e.ref, true), ...(e.text ? [r(`: ${e.text}`)] : [])])));
    if (c.ex) blocks.push({ t: "p", runs: [r("Example: ", true), r(c.ex)], tone: "quote" });
    if (c.pause) blocks.push({ t: "p", runs: [r("Talk it over: ", true), r(c.pause)], indent: 1 });
  });
  if (l.evidence?.length) blocks.push(heading(l.book ? "In the book's words" : "The evidence"), ...list(l.evidence.map((e) => [r(e.ref, true), ...(e.text ? [r(`: ${e.text}`)] : [])])));
  if (l.terms?.length) blocks.push(heading("Terms"), { t: "table", rows: [{ head: true, cells: [[r("Term", true)], [r("Meaning", true)]] }, ...l.terms.map((x) => ({ cells: [[r(x.term, true)], [r(x.def)]] }))] });
  if (l.traps?.length) blocks.push(heading("Common misunderstandings"), ...l.traps.flatMap((t) => [{ t: "p", runs: [r("Said: ", true), r(`“${t.myth}”`)] }, { t: "p", runs: [r("The truth: ", true), r(t.truth)], indent: 1 }]));
  if (l.views) blocks.push(heading("Where the schools differ"), p(l.views));
  if (l.keyPoints?.length) blocks.push(heading("Key points"), ...list(l.keyPoints, true));
  if (l.practice?.length) blocks.push(heading("To put into practice"), ...list(l.practice.map((x) => (plan.includes(x) ? [r(x), r(" (my plan)", true)] : [r(x)]))));
  if (l.together) {
    const t = l.together;
    if (t.discuss?.length) blocks.push(heading("Talk about it together"), ...list(t.discuss, true));
    if (t.activity) blocks.push(heading("Do it together"), p(t.activity));
    if (t.dua) blocks.push(heading("Close with this du'a"), p(t.dua.ar), t.dua.en ? p(t.dua.en) : null, t.dua.ref ? p(t.dua.ref) : null);
  }
  if (review?.length) {
    blocks.push(heading("My exam, with the explanations"));
    review.forEach((q, i) => {
      blocks.push({ t: "p", runs: [r(`${i + 1}. ${q.q}`, true)] },
        { t: "p", runs: q.picked === q.a ? [r("Right: ", true), r(q.o[q.a])] : [r("My answer: ", true), r(q.picked >= 0 ? q.o[q.picked] : "none"), r("   Right answer: ", true), r(q.o[q.a])], indent: 1 });
      if (q.why) blocks.push(p(q.why, { indent: 1 }));
    });
  }
  if (l.scholar) blocks.push({ t: "hr" }, p(l.scholar));
  return { title: l.title, kind: `Deen Academy${badge?.title ? ` · ${badge.title}` : ""}`, blocks: blocks.filter(Boolean) };
}

const sentences = (t) => String(t || "").replace(/\s+/g, " ").match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g)?.map((x) => x.trim()).filter(Boolean) || [];
const planKey = (id) => `dn-plan:${id}`;
function readPlan(id) { try { return JSON.parse(localStorage.getItem(planKey(id)) || "[]"); } catch { return []; } }
function savePlan(id, list) { try { localStorage.setItem(planKey(id), JSON.stringify(list)); } catch { /* private window */ } }
