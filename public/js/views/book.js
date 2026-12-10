// Islamic books and certificates (v1.8): reading a chapter beside Simrah's explanation, the certificate panel on a
// course page, the book exam and mock WAEC / NECO / JAMB exams, the certificate page anyone can open, and "My certificates".
import { api } from "../api.js";
import { exportButton, nodesBlocks } from "../export.js";
import { go, state } from "../main.js";
import { bar, confetti, confirmDialog, h, icon, mdEl, plural, speak, stopSpeaking, toast } from "../ui.js";
import { shareText } from "./share.js";
import { deenCertCard, shareCertificate } from "../deen/certificate.js";
import { shareTogetherCert, togetherCertCard } from "../deen/togetherCert.js";
import { examCertCard, shareExamCertificate } from "../school/examCert.js";

const certsOn = () => state.config?.features?.certificates !== false;
const fmtDay = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

/* ---------- reading a chapter ---------- */

const BOOK_STYLES = [["simpler", "Simpler"], ["example", "With an example"], ["steps", "Step by step"], ["quizme", "Make me think"], ["exam", "For the exam"]];

/** A chapter of a book: the book's own words and Simrah's explanation side by side (one at a time on a phone). */
export async function bookChapter({ main, t, onCleanup }) {
  onCleanup(stopSpeaking);
  main.className = "main wide";
  const textBox = h("div", { class: "bk-text" }, h("div", { class: "typing" }, h("span"), h("span"), h("span")));
  api.get(`/api/topics/${t.id}/source`).then((s) => textBox.replaceChildren(mdEl(s.text, "prose bk-prose"))).catch((e) => textBox.replaceChildren(h("p", { class: "notice small" }, e.message)));

  let pane = "book";
  const panes = h("div", { class: "bk-grid show-book" },
    h("section", { class: "bk-pane bk-book" }, h("h3", { class: "bk-label" }, icon("book"), "The book"), textBox),
    h("section", { class: "bk-pane bk-explain" }, h("h3", { class: "bk-label" }, icon("sparkle"), "Simrah explains"),
      t.keyPoints.length ? h("div", { class: "callout points" }, h("h4", null, icon("bulb"), "In this chapter"), h("ul", { class: "prose small", style: { margin: "0", paddingLeft: "20px" } }, t.keyPoints.map((k) => h("li", null, k)))) : null,
      mdEl(t.explanation),
      t.example ? h("div", { class: "callout example" }, h("h4", null, icon("target"), "Example"), mdEl(t.example, "prose small")) : null,
      t.terms.length ? h("div", null, h("h4", { class: "section-title" }, "Words to know"), h("div", { class: "terms" }, t.terms.map((x) => h("details", { class: "term" }, h("summary", null, x.term), h("p", null, x.definition + "."))))) : null,
      explainBox(t)));
  const tabs = h("div", { class: "seg bk-tabs" }, [["book", "The book"], ["explain", "Simrah explains"]].map(([id, label]) => {
    const b = h("button", { type: "button", class: pane === id ? "on" : "" }, label);
    b.addEventListener("click", () => { pane = id; panes.className = `bk-grid show-${id}`; for (const x of tabs.children) x.classList.toggle("on", x === b); window.scrollTo({ top: panes.offsetTop - 80, behavior: "smooth" }); });
    return b;
  }));

  let listening = false;
  const listenBtn = h("button", { class: "btn ghost small", type: "button" }, icon("speaker"), "Listen");
  listenBtn.addEventListener("click", () => {
    if (listening) { stopSpeaking(); listening = false; return listenBtn.replaceChildren(icon("speaker"), "Listen"); }
    if (speak([t.title, t.explanation].join(". "), () => { listening = false; listenBtn.replaceChildren(icon("speaker"), "Listen"); })) { listening = true; listenBtn.replaceChildren(icon("stop"), "Stop"); }
  });
  const saveChapter = exportButton(() => ({ title: t.title, kind: "Book chapter and Simrah explanation", blocks: nodesBlocks(panes) }), { label: "Save PDF or Word", cls: "btn ghost small" });

  const readBtn = h("button", { class: "btn big block" + (t.progress.learned ? " soft" : ""), type: "button" });
  const drawRead = () => readBtn.replaceChildren(icon("check"), t.progress.learned ? "Read · tap to mark unread" : t.next ? "Mark as read and go to the next chapter" : "Mark as read");
  drawRead();
  readBtn.addEventListener("click", async () => {
    readBtn.disabled = true;
    try {
      const r = await api.post(`/api/topics/${t.id}/read`, t.progress.learned ? { unread: true } : {});
      t.progress.learned = r.read;
      if (!r.read) { drawRead(); return toast("Marked as unread"); }
      if (r.left === 0) { confetti(); toast("Every chapter read. Masha'Allah!"); return go(`/pack/${t.packId}`); }
      if (t.next) return go(`/topic/${t.next.id}`);
      toast(`Marked as read. ${plural(r.left, "chapter")} still to read.`);
      drawRead();
    } catch (e) { toast(e.message); } finally { readBtn.disabled = false; }
  });

  main.replaceChildren(
    h("div", { class: "lesson-head bk-head" },
      h("span", { class: "crumb" }, `Chapter ${t.index + 1} of ${t.count} · ${t.minutes} min read`, t.progress.learned ? h("span", { class: "pill good", style: { marginLeft: "8px" } }, icon("check"), "Read") : null),
      h("h2", null, t.title),
      t.summary ? h("p", { class: "lead small" }, t.summary) : null,
      h("div", { class: "row wrap", style: { gap: "8px" } },
        h("a", { class: "btn soft", href: `/play/quiz/${t.packId}?topic=${t.id}`, "data-link": "" }, icon("target"), "Questions on this chapter"),
        h("a", { class: "btn ghost small", href: `/topic/${t.id}/learn`, "data-link": "" }, icon("play"), "Bite-size"),
        listenBtn, saveChapter)),
    tabs,
    panes,
    h("div", { class: "bk-done" }, readBtn,
      h("p", { class: "tiny muted center", style: { margin: "8px 0 0" } }, "Practise each chapter with its own questions.")),
    h("p", { class: "engine-note" }, icon("shield"), "Simrah explains only what this book says. If her explanation ever seems different from the book, the book is right."),
    h("div", { class: "row between", style: { marginTop: "14px" } },
      t.prev ? h("a", { class: "btn ghost small", href: `/topic/${t.prev.id}`, "data-link": "" }, icon("back"), "Previous chapter") : h("span"),
      t.next ? h("a", { class: "btn ghost small", href: `/topic/${t.next.id}`, "data-link": "" }, "Next chapter", icon("next")) : h("a", { class: "btn ghost small", href: `/pack/${t.packId}`, "data-link": "" }, "Back to the book", icon("next"))),
  );
}

function explainBox(t) {
  if (!t.canExplain) return null;
  const alt = h("div");
  return h("div", { class: "card flat", style: { marginTop: "14px" } },
    h("b", null, "Still unclear? Explain it…"),
    h("div", { class: "explain-chips", style: { marginTop: "10px" } }, BOOK_STYLES.map(([style, label]) => {
      const chip = h("button", { class: "chip", type: "button" }, label);
      chip.addEventListener("click", async () => {
        chip.parentNode.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === chip));
        alt.replaceChildren(h("div", { class: "typing", style: { marginTop: "14px" } }, h("span"), h("span"), h("span")));
        try { const r = await api.post(`/api/topics/${t.id}/explain`, { style }); alt.replaceChildren(h("div", { class: "callout points", style: { marginTop: "14px" } }, mdEl(r.markdown))); }
        catch (e) { alt.replaceChildren(h("p", { class: "notice error" }, e.message)); }
      });
      return chip;
    })), alt);
}

/* ---------- the certificate panel on a course page ---------- */

const step = (done, text, extra = null) => h("li", { class: done ? "done" : "" }, h("span", { class: "cp-tick" }, done ? icon("check") : null), h("span", { class: "grow" }, text), extra);

/** The mock exam card on a BECE, WAEC, NECO or JAMB course: what's left towards the certificate, and the exam button. */
export function certPanel(packId) {
  if (!certsOn()) return null;
  const box = h("div");
  api.get(`/api/packs/${packId}/certificate`).then((st) => {
    if (!st.available) return box.remove();
    const start = st.open ? "Continue the exam" : `Take the mock ${st.trackName} exam`;
    const btn = h("a", { class: "btn" + (st.canStart || st.open ? "" : " disabled"), href: st.canStart || st.open ? `/pack/${packId}/exam` : "#", "data-link": "", "aria-disabled": String(!(st.canStart || st.open)), onclick: (e) => { if (!(st.canStart || st.open)) { e.preventDefault(); toast(st.blocker); } } }, icon("award"), start);
    const best = st.best ? h("p", { class: "small", style: { margin: "8px 0 0" } }, `Your best: ${st.best.percent}%${st.best.passed ? ", a pass" : ""}.`) : null;
    // v1.26 a school course's mock exam counts towards the BECE certificate, or the WAEC, NECO and JAMB one.
    const sp = st.school;
    // v1.27 a promotion exam paper: its mock exam on its own, with a link back to the promotion page.
    if (!sp) return box.replaceChildren(h("div", { class: "card cert-panel" },
      h("div", { class: "cp-head" }, h("span", { class: "cp-ico" }, icon("trend")), h("div", null, h("b", null, "Mock promotion exam for this paper"), h("small", null, "Questions from every topic, on the clock, like the real computer-based exam."))),
      best,
      h("div", { class: "row wrap", style: { gap: "8px", marginTop: "12px", alignItems: "center" } },
        btn, h("a", { class: "btn soft", href: "/promotion", "data-link": "" }, icon("briefcase"), "All my papers"),
        !st.canStart && !st.open ? h("span", { class: "tiny muted" }, st.blocker) : h("span", { class: "tiny muted" }, `${st.questions} questions · ${st.passMark}% to pass`))));
    const mine = sp.subjects.find((x) => x.id === st.subject);
    box.replaceChildren(h("div", { class: "card cert-panel" + (sp.certificate ? " earned" : "") },
      h("div", { class: "cp-head" }, h("span", { class: "cp-ico" }, icon("award")), h("div", null, h("b", null, sp.certificate ? `${sp.name} earned` : `Towards your ${sp.name}`), h("small", null, sp.certificate ? `Issued ${fmtDay(sp.certificate.issuedAt)}` : stageGoal(sp)))),
      mine ? subjectSteps(mine) : null,
      stageSteps(sp),
      best,
      h("div", { class: "row wrap", style: { gap: "8px", marginTop: "12px", alignItems: "center" } },
        sp.certificate ? h("a", { class: "btn soft", href: `/cert/${sp.certificate.id}`, "data-link": "" }, icon("award"), "View my certificate") : null,
        btn, !st.canStart && !st.open ? h("span", { class: "tiny muted" }, st.blocker) : h("span", { class: "tiny muted" }, `${st.questions} questions · ${st.passMark}% to pass`))));
  }).catch(() => box.remove());
  return box;
}

/** v1.26 what each certificate asks for, in a line. */
const stageGoal = (sp) => (sp.stage === "ijmb"
  ? `${sp.need.subjects} A-Level subjects: every lesson of each IJMB course, and the mock IJMB passed with E (40%) or better`
  : sp.stage === "bece"
  ? `${sp.need.subjects} subjects with English Studies and Mathematics: every lesson, and the mock BECE passed`
  : `${sp.need.subjects} credits with English and Mathematics (every lesson, mock WAEC and NECO passed), and JAMB in ${sp.need.jamb} subjects`);

/** One subject: its lessons and its mock exams. */
function subjectSteps(x) {
  const link = (id, label) => (id ? h("a", { class: "tiny", href: `/pack/${id}`, "data-link": "" }, label) : h("a", { class: "tiny", href: `/school/${x.id}`, "data-link": "" }, "Start it"));
  return h("ol", { class: "cp-steps" },
    step(x.lessons.complete, x.lessons.total ? `${x.name}: every lesson (${x.lessons.done} of ${x.lessons.total})` : `${x.name}: every lesson`, x.lessons.complete ? null : link(x.packId, "Continue")),
    x.exams.map((e) => step(e.passed, `Mock ${e.name} passed${e.percent != null ? ` (best ${e.percent}%)` : ""}`, e.passed ? null : link(e.packId, "Open"))));
}

/** The whole certificate: subjects finished so far, the must-have subjects, and JAMB for the senior one. */
export function stageSteps(sp) {
  const n = sp.subjects.filter((x) => x.complete).length;
  return h("ol", { class: "cp-steps" },
    sp.need.must.map((m) => step(m.done, `${m.name} finished${sp.stage === "bece" ? "" : " with a credit in WAEC and NECO"}`, m.done ? null : h("a", { class: "tiny", href: `/school/${m.id}`, "data-link": "" }, "Open"))),
    step(n >= sp.need.subjects, `${Math.min(n, sp.need.subjects)} of ${sp.need.subjects} ${sp.stage === "bece" ? "subjects" : sp.stage === "ijmb" ? "A-Level subjects" : "credits"} finished${sp.points ? ` · ${sp.points} of 16 points` : ""}`),
    sp.jamb ? step(sp.jamb.subjects.length >= sp.jamb.needed, `JAMB mock passed in ${Math.min(sp.jamb.passed, sp.jamb.needed)} of ${sp.jamb.needed} subjects${sp.jamb.english ? "" : ", Use of English among them"}${sp.jamb.total ? ` · ${sp.jamb.total}/400` : ""}`) : null);
}

/* ---------- the exam ---------- */

export async function certExam({ main, setTitle, params, onCleanup }) {
  const p = await api.get(`/api/packs/${params.id}`);
  const st = await api.get(`/api/packs/${params.id}/certificate`);
  setTitle(st.kind === "book" ? "Book exam" : `Mock ${st.trackName || ""} exam`, `/pack/${params.id}`);
  main.className = "main ch-main";
  let paper = null;
  const answers = {};
  let timer = null;
  onCleanup(() => clearInterval(timer));
  const frame = (...kids) => main.replaceChildren(h("div", { class: "ch cx" }, ...kids));

  function intro() {
    if (!st.available) return frame(h("div", { class: "ch-card" }, h("p", null, "This course has no certificate exam.")));
    const go1 = h("button", { class: "btn block big", type: "button", disabled: !(st.canStart || st.open) }, icon("play"), st.open ? "Continue the exam" : "Start the exam");
    go1.addEventListener("click", begin);
    frame(h("div", { class: "ch-card" },
      h("div", { class: "ch-emoji" }, "🎓"),
      h("p", { class: "crumb" }, st.kind === "book" ? "Book exam" : `Mock ${st.trackName} exam`),
      h("h2", null, p.title),
      h("ul", { class: "cx-rules small" },
        h("li", null, `${st.questions} questions from every ${st.kind === "book" ? "chapter" : "topic"}`),
        h("li", null, `${st.passMark}% to pass${st.kind === "book" ? " and earn your certificate" : ""}`),
        h("li", null, `About ${st.minutes} minutes. You can hand in at any time within 3 hours.`),
        h("li", null, `${plural(st.triesLeft, "try", "tries")} left today. Answers are shown after you hand in.`)),
      !(st.canStart || st.open) ? h("p", { class: "notice small" }, st.blocker) : null,
      go1));
  }

  async function begin() {
    try { paper = await api.post(`/api/packs/${params.id}/certificate/start`, {}, { noOffline: true }); } catch (e) { return toast(e.message); }
    ask(0);
  }

  const clock = h("span", { class: "cx-clock" });
  const tick = () => {
    const left = Date.parse(paper.endsAt) - Date.now();
    if (left <= 0) { clearInterval(timer); toast("Time is up. Handing in…"); return submit(true); }
    const m = Math.floor(left / 60000);
    clock.textContent = m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m left` : `${m}m left`;
  };

  function ask(i) {
    if (!timer) { tick(); timer = setInterval(tick, 20000); }
    const q = paper.questions[i];
    const done = Object.keys(answers).length;
    const nav = h("div", { class: "row between", style: { marginTop: "14px", gap: "8px" } },
      i > 0 ? h("button", { class: "btn ghost small", type: "button", onclick: () => ask(i - 1) }, icon("back"), "Back") : h("span"),
      i + 1 < paper.questions.length ? h("button", { class: "btn ghost small", type: "button", onclick: () => ask(i + 1) }, "Skip", icon("next")) : h("button", { class: "btn small", type: "button", onclick: () => submit() }, icon("check"), "Hand in"));
    frame(h("div", { class: "ch-card" },
      h("div", { class: "row between small muted" }, h("span", null, `Question ${i + 1} of ${paper.questions.length}`), clock),
      bar(Math.round((done / paper.questions.length) * 100)),
      h("h3", { class: "ch-q" }, q.prompt),
      h("div", { class: "ch-opts" }, q.options.map((o, k) => h("button", { class: "ch-opt" + (answers[q.id] === k ? " on" : ""), type: "button", onclick: () => { answers[q.id] = k; i + 1 < paper.questions.length ? ask(i + 1) : ask(i); } }, h("b", null, String.fromCharCode(65 + k)), h("span", null, o)))),
      nav,
      done >= paper.questions.length && i + 1 < paper.questions.length ? h("button", { class: "btn block", type: "button", style: { marginTop: "10px" }, onclick: () => submit() }, icon("check"), "All answered. Hand in") : null));
  }

  async function submit(force = false) {
    const missing = paper.questions.length - Object.keys(answers).length;
    if (!force && missing && !(await confirmDialog("Hand in now?", `${plural(missing, "question")} ${missing === 1 ? "has" : "have"} no answer and will be marked wrong.`, "Hand in"))) return;
    clearInterval(timer);
    frame(h("div", { class: "ch-card" }, h("div", { class: "typing" }, h("span"), h("span"), h("span"))));
    let r;
    try { r = await api.post(`/api/packs/${params.id}/certificate/submit`, { attemptId: paper.attemptId, answers }, { noOffline: true }); } catch (e) { toast(e.message); return ask(0); }
    if (r.passed) confetti();
    const certLink = r.certificate ? h("a", { class: "btn block big", href: `/cert/${r.certificate.id}`, "data-link": "" }, icon("award"), r.certificate.fresh ? "See your certificate" : "Your certificate") : null;
    frame(
      h("div", { class: "ch-card" },
        h("div", { class: "ch-score" + (r.passed ? " pass" : "") }, h("b", null, `${r.percent}%`), h("span", null, `${r.score} of ${r.total} · ${r.passed ? "Passed" : `${r.passMark}% needed`}`)),
        r.passed ? h("p", { class: "ch-beat" }, st.kind === "book" ? "Well done! You passed the book exam. 🎉" : `You passed the mock ${st.trackName} exam! 🎉`) : h("p", { class: "muted" }, "Not this time. Revise the chapters below, then try again."),
        certLink,
        r.school && !r.certificate ? h("div", { class: "card flat", style: { marginTop: "12px", textAlign: "left" } }, h("b", { class: "small" }, `Towards your ${r.school.name}`), stageSteps(r.school)) : null,
        r.revise.length ? h("div", { style: { textAlign: "left", marginTop: "12px" } }, h("b", { class: "small" }, "Revise these first"), h("ul", { class: "small" }, r.revise.map((x) => h("li", null, h("a", { href: `/topic/${x.id}`, "data-link": "" }, x.title), ` · ${plural(x.missed, "question")} missed`)))) : null,
        h("a", { class: "btn ghost block", href: `/pack/${params.id}`, "data-link": "", style: { marginTop: "10px" } }, icon("back"), "Back to the course")),
      h("details", { class: "ch-review" }, h("summary", { class: "section-title" }, "See the answers"),
        r.results.map((x) => h("div", { class: "card flat ch-ans " + (x.correct ? "right" : "wrong") },
          h("p", { class: "small", style: { margin: 0 } }, icon(x.correct ? "check" : "x"), " ", x.prompt),
          h("p", { class: "small", style: { margin: "6px 0 0" } }, h("b", null, "Answer: "), x.options[x.answer]),
          x.explanation ? h("p", { class: "tiny muted", style: { margin: "4px 0 0" } }, x.explanation) : null))));
  }

  intro();
}

/* ---------- the certificate ---------- */

const fill = (text, c, app) => String(text || "").replaceAll("{app}", app).replaceAll("{name}", c.name).replaceAll("{title}", c.title);

/** The certificate itself, drawn from the administrator's design (also used for the preview in Administration). */
export function certCard(c, d, { app, company, host = location.host }) {
  if (c.kind === "deen") return deenCertCard(c, d, { app, company, host });
  if (/^(nikah|usrah)/.test(c.kind)) return togetherCertCard(c, d, { app, company, host });
  if (c.kind === "bece" || c.kind === "ssce" || c.kind === "ijmb") return examCertCard(c, d, { app, company, host });
  if (c.kind === "training") return h("article", { class: `cert cert-${d.colour || "teal"}` + (c.revoked ? " revoked" : "") },
    h("div", { class: "cert-border" },
      c.logo ? h("img", { class: "cert-program-logo", src: c.logo, alt: `${c.organization || c.issuer || "Programme"} logo` }) : h("div", { class: "cert-mark" }, icon("award")),
      h("p", { class: "cert-kicker" }, d.kicker || "Certificate of completion"),
      h("p", { class: "cert-presented" }, d.presented || "This certifies that"),
      h("p", { class: "cert-name" }, c.name),
      h("p", { class: "cert-for" }, c.certificateBody || d.body || "has completed the learning programme"),
      h("h2", { class: "cert-title" }, c.title),
      c.programName ? h("p", { class: "cert-sub" }, c.programName) : null,
      h("p", { class: "cert-detail" }, [...new Set([c.issuer, c.organization].filter(Boolean).map((x) => String(x).trim()))].concat(c.courseCount ? [`${c.courseCount} required subjects completed`] : []).join(" · ")),
      d.note ? h("p", { class: "cert-note" }, d.note) : null,
      h("div", { class: "cert-foot" }, h("div", null, h("b", null, d.signName || c.issuer || c.organization || "Programme issuer"), h("small", null, d.signRole || c.organization || "")),
        h("div", { class: "cert-seal", "aria-hidden": "true" }, icon("award")),
        h("div", null, h("b", null, c.preview ? "Preview" : fmtDay(c.issuedAt)), h("small", null, c.preview ? "Not issued" : "Date issued"))),
      h("p", { class: "cert-code" }, c.preview ? "Certificate preview · This is not an issued certificate" : `Certificate ${c.id} · Check it at ${host}/cert/${c.id}${company ? ` · ${company}` : ""}`)));
  const book = c.kind === "book";
  const detail = book
    ? [c.chapters ? `${c.chapters} chapters` : null, c.topic, d.showScore && c.score != null ? `exam score ${c.score}%` : null]
    : [c.lessons ? `${c.lessons} lessons, SS 1 to SS 3` : null, d.showScore && c.marks ? `WAEC ${c.marks.waec}% · NECO ${c.marks.neco}% · JAMB ${c.marks.jamb}%` : null];
  return h("article", { class: `cert cert-${d.colour || (book ? "green" : "navy")}` + (c.revoked ? " revoked" : "") },
    h("div", { class: "cert-border" },
      h("div", { class: "cert-mark" }, icon(book ? "crescent" : "award")),
      h("p", { class: "cert-kicker" }, fill(d.kicker, c, app)),
      h("p", { class: "cert-presented" }, fill(d.presented, c, app)),
      h("p", { class: "cert-name" }, c.name),
      h("p", { class: "cert-for" }, fill(d.body, c, app)),
      h("h2", { class: "cert-title" }, book ? c.title : c.subject || c.title),
      book && d.showAuthor && c.author ? h("p", { class: "cert-sub" }, `by ${c.author}`) : null,
      detail.some(Boolean) ? h("p", { class: "cert-detail" }, detail.filter(Boolean).join(" · ")) : null,
      d.note ? h("p", { class: "cert-note" }, fill(d.note, c, app)) : null,
      h("div", { class: "cert-foot" },
        h("div", null, h("b", null, fill(d.signName, c, app)), d.signRole ? h("small", null, fill(d.signRole, c, app)) : null),
        h("div", { class: "cert-seal", "aria-hidden": "true" }, icon("award")),
        h("div", null, h("b", null, fmtDay(c.issuedAt)), h("small", null, "Date issued"))),
      h("p", { class: "cert-code" }, `Certificate ${c.id} · Check it at ${host}/cert/${c.id}${company ? ` · ${company}` : ""}`)));
}

/** The certificate page: printable, shareable, and the proof that it is real (anyone with the link can check it). */
export async function certPage({ main, setTitle, params }) {
  setTitle("Certificate");
  main.className = "main wide cert-main";
  let c;
  try { c = await api.get(`/api/cert/${params.id}`); } catch (e) {
    return main.replaceChildren(h("div", { class: "card flat empty" }, icon("award"), h("h3", null, "Certificate not found"), h("p", { class: "muted" }, e.message)));
  }
  const book = c.kind === "book";
  const deen = c.kind === "deen";
  const together = /^(nikah|usrah)/.test(c.kind);
  const exam = c.kind === "bece" || c.kind === "ssce" || c.kind === "ijmb";
  const shareMsg = c.mine && exam ? (c.kind === "bece" ? `I earned my BECE certificate on ${c.app}: every JSS lesson finished and the mock BECE passed!` : `I earned my WAEC, NECO and JAMB certificate on ${c.app}: SS 1 to 3 finished, five credits${c.jamb?.total ? ` and ${c.jamb.total}/400 in the JAMB mock` : ""}!`) : c.mine && together ? (c.kind === "nikahdip" ? `Alhamdulillah! My spouse and I completed the Nikah Academy together on ${c.app}: every lesson studied together and every exam passed.` : c.kind === "usrahdip" ? `Alhamdulillah! Our family completed the Usrah Academy together on ${c.app}.` : c.kind === "nikah" ? `Alhamdulillah! My spouse and I completed a whole year of learning the deen together on ${c.app}.` : `Alhamdulillah! Our family completed a whole year of Usrah on ${c.app}.`) : c.mine ? (c.kind === "training" ? `I completed ${c.programName || c.title} for ${c.organization || c.issuer} on ${c.app}.` : deen ? `Alhamdulillah! I completed a full year of Deen Academy on ${c.app}: 'aqidah, fiqh, the seerah and the Qur'an.` : book ? `Alhamdulillah! I earned my certificate for "${c.title}" on ${c.app}.` : `I earned my ${c.subject} certificate on ${c.app}: the whole curriculum plus mock WAEC, NECO and JAMB.`) : `${c.name}'s certificate on ${c.app}`;
  if (deen || together || exam) main.classList.add("cert-deen");
  main.replaceChildren(
    c.revoked ? h("p", { class: "notice small" }, "This certificate has been withdrawn by the administrator and is no longer valid.") : null,
    certCard(c, c.design || {}, { app: c.app, company: c.company }),
    h("div", { class: "row wrap no-print cert-actions" },
      h("button", { class: "btn", type: "button", onclick: () => window.print() }, icon("printer"), "Print or save PDF"),
      h("button", { class: "btn soft", type: "button", onclick: () => shareText(shareMsg, location.href, "Share the certificate") }, icon("whatsapp"), "Share"),
      together ? h("button", { class: "btn soft", type: "button", onclick: () => shareTogetherCert(c, c.design || {}, { app: c.app, company: c.company }).catch(() => toast("Couldn't make the picture. Try again.")) }, icon("image"), "Save as picture") : null,
      exam ? h("button", { class: "btn soft", type: "button", onclick: () => shareExamCertificate(c, c.design || {}, { app: c.app, company: c.company }).catch(() => toast("Couldn't make the picture. Try again.")) }, icon("image"), "Save as picture") : null,
      deen ? h("button", { class: "btn soft", type: "button", onclick: () => shareCertificate(c, c.design || {}, { app: c.app, company: c.company }).catch(() => toast("Couldn't make the picture. Try again.")) }, icon("image"), "Save as picture") : null,
      !state.user ? h("a", { class: "btn ghost", href: "/join" }, icon("sparkle"), `Learn free on ${c.app}`) : h("a", { class: "btn ghost", href: "/me", "data-link": "" }, "My certificates")),
  );
}

/** "My certificates" on the Me page, with progress towards the BECE and the WAEC, NECO and JAMB certificates. */
export function myCertificates() {
  if (!certsOn()) return null;
  const box = h("div");
  api.get("/api/certificates").then((d) => {
    if (!d.on || (!d.certificates.length && !d.school.length)) return box.remove();
    const pending = d.school.filter((s) => !s.certificate);
    box.replaceChildren(
      h("h3", { class: "section-title" }, "My certificates", h("small", null, String(d.certificates.length))),
      d.certificates.length ? h("div", { class: "cert-list" }, d.certificates.map((c) => h("a", { class: "card flat row-link", href: `/cert/${c.id}`, "data-link": "" },
        h("span", { class: "tt-ico" }, icon(c.kind === "book" ? "crescent" : c.kind === "deen" || c.kind === "ssce" || c.kind === "ijmb" ? "cap" : c.kind.startsWith("nikah") ? "rings" : c.kind.startsWith("usrah") ? "family" : "award")),
        h("span", { class: "grow" }, h("b", null, c.title), h("small", null, `${fmtDay(c.issuedAt)}${c.score ? ` · ${c.score}%` : ""}`)), icon("next")))) : null,
      pending.map((s) => h("details", { class: "card flat", style: { marginTop: "8px" } }, h("summary", { class: "small" }, h("b", null, `On the way: your ${s.name}`)),
        h("p", { class: "tiny muted", style: { margin: "8px 0 0" } }, stageGoal(s)), stageSteps(s))));
  }).catch(() => box.remove());
  return box;
}
