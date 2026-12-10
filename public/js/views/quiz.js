import { api } from "../api.js";
import { saveQuestionButton } from "../savedQuestions.js";
import { go } from "../main.js";
import { findQuestion, gradeLocal, localQuiz, queue } from "../offline.js";
import { bar, confetti, confirmDialog, h, icon, isPro, mdEl, mdInline, plural, ring, toast } from "../ui.js";
import { WRITTEN, originTag, questionView, writtenFeedback } from "./question.js";

const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, "0")}`;

export async function play({ main, setTitle, params, query, onCleanup }) {
  const mode = ["quiz", "speed", "exam"].includes(params.mode) ? params.mode : "quiz";
  const topicId = query.get("topic");
  const style = query.get("style") || "mixed";
  const origin = query.get("origin") || undefined;
  const setId = query.get("set") || undefined;
  const extra = `${style !== "mixed" ? `&style=${style}` : ""}${origin ? `&origin=${origin}` : ""}${setId ? `&set=${setId}` : ""}`;
  if (mode === "speed" && !query.get("go")) {
    setTitle("Speed round", `/pack/${params.packId}`);
    const start = h("button", { class: "btn big", style: { marginTop: "14px" } }, icon("bolt"), "Start");
    start.addEventListener("click", () => go(`/play/speed/${params.packId}?go=1${topicId ? "&topic=" + topicId : ""}`, { replace: true }));
    main.replaceChildren(h("div", { class: "celebrate" }, h("div", { class: "trophy" }, icon("bolt")), h("h2", null, "Speed round"),
      h("p", { class: "muted" }, "Answer as many questions as you can in 60 seconds. Three right in a row starts a combo."), start));
    return;
  }
  const want = {
    packId: params.packId, mode, style, origin, setId,
    topicIds: topicId ? topicId.split(",") : undefined,
    questionIds: query.get("qs") ? query.get("qs").split(",") : undefined, // v1.13 repair drill from the mistake notebook
    count: Number(query.get("count")) || undefined,
    minutes: Number(query.get("minutes")) || undefined,
  };
  // With no connection the quiz is built from the copy of the course saved on this device, and marked here.
  let session;
  try {
    session = await api.post("/api/quiz", want, { noOffline: true });
  } catch (e) {
    if (e.status !== 0) throw e;
    session = await localQuiz(want);
  }
  const title = origin === "past" ? { quiz: "Past questions", exam: "Past-paper exam", speed: "Speed round" }[mode] : { quiz: style === "written" ? "Written practice" : "Practice quiz", speed: "Speed round", exam: "Mock exam" }[mode];
  setTitle(title, origin === "past" ? `/pack/${params.packId}/past` : `/pack/${params.packId}`);
  const qs = session.questions;
  const local = new Map(); // answers marked on this device when the connection dropped part-way through
  const cleanups = [];
  onCleanup(() => cleanups.forEach((f) => f()));
  const onKey = (e) => main.querySelector(".question")?.keyHandler?.(e);
  document.addEventListener("keydown", onKey);
  cleanups.push(() => document.removeEventListener("keydown", onKey));

  /** Sends one answer for marking; falls back to marking it here if the connection has gone. */
  const inFlight = new Set(); // answers still on their way, so handing in waits for them
  const send = (q, answer) => {
    const p = sendNow(q, answer);
    inFlight.add(p);
    const done = () => inFlight.delete(p);
    p.then(done, done);
    return p;
  };
  const sendNow = async (q, answer) => {
    if (session.local) return session.answer(q.id, answer);
    try {
      return await api.post(`/api/quiz/${session.id}/answer`, { questionId: q.id, answer }, { noOffline: true });
    } catch (e) {
      if (e.status !== 0) throw e;
      const saved = await findQuestion(q.id);
      if (!saved) throw e;
      const r = gradeLocal(saved, answer);
      local.set(q.id, { q: saved, answer, r });
      if (mode !== "exam") queue({ type: "answer", questionId: q.id, answer, mode });
      return mode === "exam" ? { saved: true } : r;
    }
  };

  const showResults = async () => {
    cleanups.forEach((f) => f());
    cleanups.length = 0;
    main.replaceChildren(h("div", { class: "marking center", style: { padding: "60px 0" } }, h("div", { class: "typing" }, h("span"), h("span"), h("span")), h("p", { class: "muted" }, qs.some((q) => WRITTEN.includes(q.type)) && mode === "exam" ? "Marking your written answers…" : "Working out your results…")));
    await Promise.allSettled([...inFlight]);
    let r;
    if (session.local) r = session.finish();
    else {
      try {
        r = await api.post(`/api/quiz/${session.id}/finish`, {}, { noOffline: true });
      } catch (e) {
        if (e.status !== 0 || !local.size) throw e;
        // The connection dropped: show what was marked here. (It syncs later.)
        if (mode === "exam") for (const [id, x] of local) queue({ type: "answer", questionId: id, answer: x.answer, mode: "exam" });
        const rev = [...local.values()].map(({ q, answer, r: g }) => ({ ...q, topicTitle: "", given: answer, ...g }));
        r = { mode, offline: true, score: rev.filter((x) => x.correct).length, total: rev.length, xp: 0, seconds: 0, topics: [], review: rev, marks: { awarded: rev.filter((x) => x.correct).length, total: rev.length } };
      }
    }
    const useMarks = r.marks && r.marks.total !== r.total;
    const pct = useMarks ? Math.round((r.marks.awarded / r.marks.total) * 100) : r.total ? Math.round((r.score / r.total) * 100) : 0;
    if (pct >= 80) confetti();
    const weak = r.topics.filter((t) => t.correct / t.total < 0.7).map((t) => t.topicId);
    const headline = isPro()
      ? pct >= 80 ? "Exam-ready on this set" : pct >= 60 ? "On track" : "More work needed here"
      : pct === 100 ? "Perfect score!" : pct >= 80 ? "Excellent work!" : pct >= 60 ? "Good effort!" : "Keep going — this is how you learn";
    const again = `/play/${mode}/${params.packId}?${[topicId ? "topic=" + topicId : "", mode === "speed" ? "go=1" : "", extra.slice(1)].filter(Boolean).join("&")}`;
    main.replaceChildren(
      h("div", { class: "result-hero" },
        h("div", { style: { display: "grid", placeItems: "center" } }, ring(pct, useMarks ? `${r.marks.awarded}/${r.marks.total}` : `${r.score}/${r.total}`, "large", pct >= 60 ? "var(--good)" : "var(--accent)")),
        h("h2", null, headline),
        h("p", { class: "muted" }, `${pct}%${useMarks ? " of the marks" : " correct"}${r.seconds ? " · " + fmtTime(r.seconds) : ""}${mode === "speed" ? ` · ${r.score} right in 60 seconds` : ""}`),
        r.offline ? h("p", { class: "notice info small", style: { display: "inline-flex", gap: "8px", alignItems: "center" } }, icon("wifioff"), "Marked on your phone. It will be added to your progress when you're back online.") : null),
      r.topics.length > 1 ? h("div", { class: "card", style: { marginTop: "16px" } }, h("b", null, "By topic"),
        r.topics.map((t) => h("div", { style: { marginTop: "10px" } }, h("div", { class: "row between small" }, h("span", null, t.title), h("b", null, `${t.correct}/${t.total}`)), bar((t.correct / t.total) * 100, t.correct / t.total >= 0.7 ? "good" : "accent")))) : null,
      h("div", { class: "stack", style: { marginTop: "16px" } },
        weak.length ? h("a", { class: "btn block big", href: `/play/quiz/${params.packId}?topic=${weak.join(",")}&count=10`, "data-link": "" }, icon("target"), "Practise my weak topics") : null,
        h("a", { class: weak.length ? "btn soft block" : "btn block big", href: again, "data-link": "" }, icon("refresh"), mode === "speed" ? "Beat my score" : "Try another set"),
        h("a", { class: "btn ghost block", href: origin === "past" ? `/pack/${params.packId}/past` : `/pack/${params.packId}`, "data-link": "" }, origin === "past" ? "Back to past questions" : "Back to course")),
      h("h3", { class: "section-title" }, "Review", h("small", null, `${r.review.filter((x) => !x.correct).length} to look at`)),
      r.review.sort((a, b) => a.correct - b.correct).map((q) => {
        const written = WRITTEN.includes(q.type);
        return h("div", { class: "card review-item" + (q.correct ? " ok" : "") },
          h("div", { class: "row between tiny muted" }, h("span", null, q.topicTitle), h("b", { style: { color: q.correct ? "var(--good)" : "var(--bad)" } }, written ? `${q.awarded ?? 0} / ${q.marks} marks` : q.correct ? "Correct" : q.given == null ? "Not answered" : "Missed")),
          originTag(q) ? h("div", { class: "q-tags", style: { marginTop: "6px" } }, originTag(q)) : null,
          h("p", { class: "review-prompt" }, mdInline(q.prompt)),
          written
            ? [q.given ? h("blockquote", { class: "your-answer" }, h("small", null, "Your answer"), q.given) : h("p", { class: "small muted" }, "Not answered."), writtenFeedback(q, { heading: false })]
            : [!q.correct && q.given != null ? h("p", { class: "small", style: { margin: "0" } }, "Your answer: ", mdInline(q.type === "fill" ? q.given : q.options?.[Number(q.given)] ?? "")) : null,
               h("p", { class: "small", style: { margin: "4px 0" } }, "Correct answer: ", h("b", null, mdInline(q.correctText ?? ""))),
               q.explanation ? mdEl(q.explanation, "prose small") : null],
          // v1.64 keep it to go over again
          written ? null : saveQuestionButton({ id: (q.questionId || q.id) ? `q-${q.questionId || q.id}` : undefined, q: q.prompt, options: q.type === "mcq" ? q.options : undefined, answer: String(q.correctText ?? ""), mine: q.given == null ? "" : String(q.type === "fill" ? q.given : q.options?.[Number(q.given)] ?? ""), why: q.explanation || "", from: q.topicTitle || "Quiz", href: q.topicId ? `/topic/${q.topicId}` : undefined }));
      }),
    );
  };

  if (!qs.length) return main.replaceChildren(h("div", { class: "empty" }, h("h3", null, "No questions yet"), h("a", { class: "btn", href: `/pack/${params.packId}`, "data-link": "" }, "Back")));
  if (session.local) toast("Offline — using the copy saved on this device");

  /* ----- practice quiz ----- */
  if (mode === "quiz") {
    let i = 0, score = 0;
    const progress = bar(0);
    const scoreEl = h("span", null, "0 correct");
    const stage = h("div");
    const nextBtn = h("button", { class: "btn block big", disabled: true }, "Next");
    main.replaceChildren(h("div", { class: "qmeta" }, h("span", null, `Question `, h("b", { id: "qn" }, "1"), ` of ${qs.length}`), scoreEl), progress, h("div", { style: { marginTop: "18px" } }, stage), h("div", { class: "player-foot" }, nextBtn));
    const show = () => {
      main.querySelector("#qn").textContent = i + 1;
      progress.firstChild.style.width = (i / qs.length) * 100 + "%";
      nextBtn.disabled = true;
      nextBtn.textContent = i === qs.length - 1 ? "See my results" : "Next question";
      stage.replaceChildren(questionView(qs[i], {
        submit: (answer) => send(qs[i], answer),
        onDone: (r) => {
          if (r?.correct) score++;

          scoreEl.textContent = `${score} correct`;
          nextBtn.disabled = false;
          if (!WRITTEN.includes(qs[i].type)) nextBtn.focus();
        },
      }));
      window.scrollTo({ top: 0 });
    };
    nextBtn.addEventListener("click", () => (++i >= qs.length ? showResults() : show()));
    return show();
  }

  /* ----- speed round ----- */
  if (mode === "speed") {
    let i = 0, score = 0, combo = 0, ended = false;
    const deadline = Date.now() + session.timeLimit * 1000;
    const timer = h("span", { class: "timer" }, fmtTime(session.timeLimit));
    const comboEl = h("span", { class: "combo" });
    const scoreEl = h("b", null, "0");
    const stage = h("div", { style: { marginTop: "18px" } });
    const end = () => {
      if (ended) return;
      ended = true;
      showResults();
    };
    {
      main.replaceChildren(h("div", { class: "qmeta" }, timer, comboEl, h("span", null, "Score ", scoreEl)), stage);
      const tick = setInterval(() => {
        const left = Math.ceil((deadline - Date.now()) / 1000);
        timer.textContent = fmtTime(left);
        timer.classList.toggle("low", left <= 10);
        if (left <= 0) { clearInterval(tick); end(); }
      }, 250);
      cleanups.push(() => clearInterval(tick));
      const show = () => {
        if (ended) return;
        if (i >= qs.length) return end();
        const q = qs[i];
        stage.replaceChildren(questionView(q, {
          submit: (answer) => Promise.resolve(send(q, answer)).catch(() => null),
          onDone: (r) => {
            if (r?.correct) { score++; combo++; } else combo = 0;
            scoreEl.textContent = score;
            comboEl.textContent = combo >= 3 ? `×${combo} combo` : "";
            stage.querySelector(".feedback")?.remove();
            i++;
            setTimeout(show, r?.correct ? 350 : 900);
          },
        }));
      };
      show();
    }
    return;
  }

  /* ----- mock exam ----- */
  const answers = new Map();
  let i = 0, submitting = false;
  const deadline = Date.now() + session.timeLimit * 1000;
  const timer = h("span", { class: "timer" }, fmtTime(session.timeLimit));
  const nav = h("div", { class: "exam-nav" });
  const stage = h("div", { style: { marginTop: "14px" } });
  const prev = h("button", { class: "btn ghost" }, icon("back"), "Previous");
  const next = h("button", { class: "btn" }, "Next", icon("next"));
  const submitBtn = h("button", { class: "btn good block big", style: { marginTop: "14px" } }, icon("flag"), "Submit exam");
  const counter = h("span", null);
  const totalMarks = qs.reduce((n, q) => n + (q.marks || 1), 0);
  main.replaceChildren(
    h("div", { class: "qmeta" }, h("span", null, icon("clock"), " ", timer), counter),
    h("details", { class: "card flat", style: { marginTop: "10px", padding: "12px" } }, h("summary", { style: { cursor: "pointer", fontWeight: "700" } }, `Question map · ${totalMarks} marks`), h("div", { style: { marginTop: "10px" } }, nav)),
    stage,
    h("div", { class: "row between", style: { marginTop: "18px" } }, prev, next),
    submitBtn,
  );
  const renderNav = () => {
    nav.replaceChildren(...qs.map((q, n) => {
      const b = h("button", { class: (answers.has(q.id) ? "answered " : "") + (n === i ? "current " : "") + (WRITTEN.includes(q.type) ? "written" : ""), "aria-label": `Question ${n + 1}` }, n + 1);
      b.addEventListener("click", () => { i = n; show(); });
      return b;
    }));
    counter.textContent = `${answers.size}/${qs.length} answered`;
  };
  const show = () => {
    const q = qs[i];
    stage.replaceChildren(h("p", { class: "muted small", style: { margin: "0" } }, `Question ${i + 1} of ${qs.length}`),
      questionView(q, {
        examMode: true,
        given: answers.get(q.id) ?? null,
        submit: async (answer) => {
          answers.set(q.id, answer);
          renderNav();
          await Promise.resolve(send(q, answer)).catch(() => {});
        },
      }));
    prev.disabled = i === 0;
    next.disabled = i === qs.length - 1;
    renderNav();
    window.scrollTo({ top: 0 });
  };
  prev.addEventListener("click", () => { i--; show(); });
  next.addEventListener("click", () => { i++; show(); });
  const submit = async (force) => {
    if (submitting) return;
    const missing = qs.length - answers.size;
    if (!force && missing && !(await confirmDialog("Submit your exam?", `You have ${plural(missing, "unanswered question")}. Unanswered questions score zero.`, "Submit anyway"))) return;
    submitting = true;
    showResults();
  };
  submitBtn.addEventListener("click", () => submit(false));
  const tick = setInterval(() => {
    const left = Math.ceil((deadline - Date.now()) / 1000);
    timer.textContent = fmtTime(left);
    timer.classList.toggle("low", left <= 60);
    if (left <= 0) { clearInterval(tick); submit(true); }
  }, 500);
  cleanups.push(() => clearInterval(tick));
  show();
}
