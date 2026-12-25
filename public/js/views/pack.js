import { api } from "../api.js";
import { go, isPro, state } from "../main.js";
import { getBundle, online, saveBundle } from "../offline.js";
import { certPanel } from "./book.js";
import { videoShelf } from "./videos.js";
import { practicalHub } from "../practicals/hub.js";
import { MASTERY_LABEL, confirmDialog, fmtBytes, h, icon, masteryChip, modal, plural, renameCourse, ring, toast } from "../ui.js";

const STYLES = [["mixed", "Mixed", "Like a real paper"], ["objective", "Multiple choice", "Tap to answer"], ["fill", "Fill in the blank", "Type the missing words"], ["written", "Written", "Short answer, scenario, essay"]];

/** A row of choices where one is picked (question style, number of questions). */
function choices(list, value, onPick) {
  const box = h("div", { class: "pick-grid", role: "radiogroup" });
  const draw = () => box.replaceChildren(list.map(([v, label, sub, off]) => {
    const b = h("button", { type: "button", class: "pick" + (v === value ? " on" : ""), role: "radio", "aria-checked": String(v === value), disabled: !!off }, h("b", null, label), sub ? h("small", null, sub) : null);
    b.addEventListener("click", () => { value = v; onPick(v); draw(); });
    return b;
  }));
  draw();
  return box;
}

export async function pack({ main, setTitle, params, onCleanup }) {
  const p = await api.get(`/api/packs/${params.id}`);
  setTitle(p.title, "/library");
  const saved = !!p.offlineCopy; // shown from the copy saved on this device (no connection)
  const school = p.school;
  // Surface the practical hub from the actual school-course screen as well as the subject overview.
  // Keep this optional: older/cached course records and non-science subjects continue unchanged.
  let practicals = null;
  if (school?.subject) {
    const labSubject = await api.get(`/api/school/subjects/${encodeURIComponent(school.subject)}`).catch(() => null);
    if (labSubject) practicals = practicalHub({ subject: labSubject, profile: state.user?.profile || {}, courses: [{ id: p.id, track: school.track }], preferredTier: school.track, go });
  }
  const book = p.kind === "islamic"; // an Islamic book: read each chapter beside Simrah's explanation (v1.26: no exam or certificate)
  const certTrack = book || ["bece", "waec", "neco", "jamb", "promo"].includes(school?.track);
  if (!saved && p.status === "processing" && !school) return go(`/pack/${p.id}/add`, { replace: true });
  // A school course shows its lessons as they are written, and checks back until the last one is ready.
  let schoolTimer = null;
  if (!saved && school && p.status === "processing") {
    // Redrawn only when a lesson has been added (or the last one is done), so reading the list isn't interrupted.
    const check = () => (schoolTimer = setTimeout(async () => {
      const fresh = await api.get(`/api/packs/${p.id}`).catch(() => null);
      if (location.pathname !== `/pack/${p.id}`) return;
      if (fresh && (fresh.status !== "processing" || fresh.topics.length !== p.topics.length)) return go(`/pack/${p.id}`, { replace: true });
      check();
    }, p.topics.length ? 5000 : 2500));
    check();
  }
  if (!saved && p.status === "draft") return go(`/pack/${p.id}/add`, { replace: true });
  const qn = p.questions || {};
  const has = (style) => !p.questions || style === "mixed" || (style === "objective" ? qn.objective : qn[style]) > 0;

  const next = p.topics.find((t) => !t.mastery.learned) || p.topics.find((t) => t.mastery.level !== "mastered") || p.topics[0];
  const counts = { new: 0, learning: 0, familiar: 0, mastered: 0 };
  for (const t of p.topics) counts[t.mastery.level]++;

  const action = (ic, label, sub, onclick) => h("button", { class: "action", onclick }, icon(ic), h("span", { class: "a-text" }, h("b", null, label), h("small", null, sub)));
  // v2.45.1 Practice tools are a grid of icons (like a phone's app tray), with the detail as a tooltip and a badge for
  // anything due, instead of a long list of cards.
  const tool = (ic, label, sub, onclick, badge) => h("button", { class: "ptool", type: "button", title: sub, "aria-label": `${label}. ${sub}`, onclick }, h("span", { class: "ptool-ic" }, icon(ic), badge ? h("i", { class: "ptool-badge" }, String(badge)) : null), h("span", { class: "ptool-l" }, label));
  const styleList = () => STYLES.map(([v, l, s]) => [v, l, has(v) ? s : "None in this course yet", !has(v)]);
  const startQuiz = async (preset = "mixed") => {
    let style = has(preset) ? preset : "mixed";
    let count = style === "written" ? 3 : 10;
    const counts = h("div");
    const drawCounts = () => counts.replaceChildren(choices((style === "written" ? [2, 3, 5, 8] : [5, 10, 20]).map((n) => [n, String(n), "questions"]), count, (v) => (count = v)));
    drawCounts();
    const ok = await modal("Practice quiz", h("div", null,
      h("p", { class: "muted" }, "Questions come from every lesson, with more from the topics you find hardest. Written answers are marked against the marking points, with feedback."),
      h("div", { class: "field" }, h("span", null, "Question type"), choices(styleList(), style, (v) => { style = v; count = v === "written" ? 3 : 10; drawCounts(); })),
      h("div", { class: "field" }, h("span", null, "How many?"), counts)),
      [{ label: "Cancel", class: "ghost", value: false }, { label: "Start", value: true }]);
    if (ok) go(`/play/quiz/${p.id}?count=${count}${style !== "mixed" ? "&style=" + style : ""}`);
  };
  const startExam = async () => {
    let style = "mixed";
    const body = h("div", null,
      h("p", { class: "muted" }, "A timed mock exam across the whole course. No feedback until you submit — just like the real thing. Written answers are marked when you hand in."),
      h("div", { class: "field" }, h("span", null, "Question type"), choices(styleList().filter(([v]) => v !== "fill"), style, (v) => (style = v))),
      h("label", { class: "field" }, h("span", null, "Number of questions"),
        h("select", { class: "input", id: "exam-count" }, [5, 10, 20, 30, 40, 60].map((n) => h("option", { value: n, selected: n === 20 }, n)))),
      h("label", { class: "field" }, h("span", null, "Time limit"),
        h("select", { class: "input", id: "exam-min" }, h("option", { value: "" }, "Suggested for this paper"), [10, 15, 20, 30, 45, 60, 90, 120, 180].map((n) => h("option", { value: n }, `${n} minutes`)))));
    const ok = await modal("Mock exam", body, [{ label: "Cancel", class: "ghost", value: false }, { label: "Start exam", value: true }]);
    const mins = body.querySelector("#exam-min").value;
    if (ok) go(`/play/exam/${p.id}?count=${body.querySelector("#exam-count").value}${mins ? "&minutes=" + mins : ""}${style !== "mixed" ? "&style=" + style : ""}`);
  };

  /* The AI tutor writes every lesson. Any it has not written yet are listed here until it has. */
  let poll = null;
  onCleanup(() => { clearTimeout(poll); clearTimeout(schoolTimer); });
  const upgradeAll = async (btn) => {
    btn.disabled = true;
    try {
      await api.post(`/api/packs/${p.id}/upgrade`);
      toast("Simrah is writing those lessons now");
      go(`/pack/${p.id}`, { replace: true });
    } catch (e) {
      btn.disabled = false;
      toast(e.message);
    }
  };
  const aiNote = () => {
    if (saved || !p.ai?.enabled || !p.ai.waiting) return null;
    if (p.ai.upgrading) {
      const label = h("b", null, `Simrah is writing ${plural(p.ai.waiting, "lesson")} in full. `);
      // Check quietly now and then; the page is only redrawn once they are all done.
      const watch = () => (poll = setTimeout(async () => {
        const fresh = await api.get(`/api/packs/${p.id}`).catch(() => null);
        if (!main.isConnected) return;
        if (fresh && (!fresh.ai.waiting || !fresh.ai.upgrading)) {
          toast(fresh.ai.waiting ? "Simrah will carry on with the rest shortly" : "All lessons are now written in full");
          saveBundle(p.id).catch(() => {}); // the copy on this device gets the new lessons too
          return go(`/pack/${p.id}`, { replace: true });
        }
        if (fresh) label.textContent = `Simrah is writing ${plural(fresh.ai.waiting, "lesson")} in full. `;
        watch();
      }, 10000));
      watch();
      return h("div", { class: "notice info ai-note" }, h("div", { class: "boot-mark small" }), h("span", null, label, "They update by themselves — carry on studying."));
    }
    // v1.32.1 an Islamic book or school subject from the catalogue: Simrah writes it once for everyone, never again for
    // one learner. Its remaining chapters arrive here by themselves.
    if (p.ai.shared) return h("div", { class: "notice info ai-note" }, icon("sparkle"), h("span", null, h("b", null, `${plural(p.ai.waiting, book ? "chapter" : "lesson")} still the basic version. `), `${state.config.assistantName} writes ${book ? "this book" : "this course"} once, for everyone who has it. The full version arrives here by itself.`));
    const btn = h("button", { class: "btn small", type: "button" }, icon("wand"), "Write them with AI");
    btn.addEventListener("click", () => upgradeAll(btn));
    return h("div", { class: "notice ai-note" }, icon("wand"), h("span", null, h("b", null, `${plural(p.ai.waiting, "lesson")} ${p.ai.waiting === 1 ? "is" : "are"} still the basic version. `), "Let Simrah explain them properly, with examples and exam-style questions."), btn);
  };

  /* A copy of the whole course is kept on this device so it works with no connection. */
  const offlineChip = h("button", { class: "chip", type: "button" }, icon("download"), " Save for offline");
  const drawOffline = async () => {
    let b = await getBundle(p.id);
    // An out-of-date copy is refreshed quietly whenever the course is opened online.
    if (b && !saved && b.updatedAt !== p.updatedAt && online() && !navigator.connection?.saveData) b = (await saveBundle(p.id).catch(() => null)) || b;
    const current = b && b.updatedAt === p.updatedAt;
    offlineChip.replaceChildren(icon(b ? "saved" : "download"), b ? (current || saved ? " Saved for offline" : " Update offline copy") : " Save for offline");
    offlineChip.classList.toggle("on", !!b);
    offlineChip.title = b ? `Saved on this device ${new Date(b.savedAt).toLocaleString()}` : "Keep a copy on this device so the course works with no connection";
  };
  offlineChip.addEventListener("click", async () => {
    if (!online()) return toast("You're offline — this is the saved copy.");
    offlineChip.disabled = true;
    offlineChip.replaceChildren(icon("download"), " Saving…");
    const job = await import("../simrahBusy.js").then((m) => m.busy({ kind: "download", title: "Saving this course on your phone", engine: "builtin" })).catch(() => null);
    try {
      await saveBundle(p.id);
      toast("Saved. This course now works with no connection.");
    } catch (e) {
      toast(e.message);
    }
    job?.done();
    offlineChip.disabled = false;
    drawOffline();
  });
  drawOffline();
  window.addEventListener("offline-saved", drawOffline, { once: true });
  /* The catalogue: share this finished course with other learners, see where an offer stands, or keep it private. */
  const cat = p.catalogue || {};
  const CAT_LABEL = { listed: " In the Library", pending: " Waiting for approval", declined: " Not accepted", hidden: " In the Library (hidden)" };
  const openShare = async () => {
    if (!online()) return toast("You're offline — sharing needs a connection.");
    const { shareDialog } = await import("./catalogue.js");
    if (await shareDialog(p.id)) go(`/pack/${p.id}`, { replace: true });
  };
  const catChip = saved || !cat.on ? null
    : cat.from ? h("a", { class: "chip", href: "/catalogue", "data-link": "", title: "You added this course from the Library" }, icon("compass"), " From the Library")
    : h("button", { class: "chip" + (cat.entry?.status === "listed" ? " on" : ""), type: "button", onclick: openShare },
        icon(cat.private ? "lock" : "share"), cat.private ? " Private" : cat.entry ? CAT_LABEL[cat.entry.status] : cat.canOffer ? " Share in the Library" : " Library");
  const setExamDate = async () => {
    const input = h("input", { class: "input", type: "date", value: p.examDate || "", min: new Date().toISOString().slice(0, 10) });
    const r = await modal("When is your exam?", h("div", null, h("p", { class: "muted" }, "We'll pace your daily plan so you finish every lesson with time to revise."), input),
      [{ label: "Remove date", class: "ghost", value: "clear" }, { label: "Save", value: "save" }]);
    if (!r) return;
    await api.patch(`/api/packs/${p.id}`, { examDate: r === "clear" ? null : input.value || null });
    toast(r === "clear" ? "Exam date removed" : "Exam date saved");
    go(`/pack/${p.id}`, { replace: true });
  };
  const splitByFile = async () => {
    if (!(await confirmDialog("Split into separate courses?", `Each of the ${p.sources.length} files becomes its own course with its own lessons. Your progress on each lesson comes with it.`, "Split"))) return;
    try {
      const r = await api.post(`/api/packs/${p.id}/split`);
      toast(`Now ${r.packIds.length} separate courses`);
      go("/library", { replace: true });
    } catch (e) {
      toast(e.message);
    }
  };
  const manage = async () => {
    // Keep a hold of the name box: the dialog takes its contents off the page as it closes.
    const titleInput = h("input", { class: "input", value: p.title, maxlength: 100, "aria-label": "Course name" });
    const r = await modal("Course settings", h("div", null,
      h("label", { class: "field" }, h("span", null, "Course name"), titleInput),
      h("h4", null, "Files"),
      !p.sources.length && cat.from ? h("p", { class: "muted small" }, "This course came from the Library, so there are no files of yours in it. It is your own copy: rename it, add your own files to it, or delete it.") : null,
      p.sources.map((s) => h("div", { class: "file-row" }, h("div", { class: "fr-body" }, h("b", null, s.filename), h("span", { style: s.error ? { color: "var(--bad)" } : null }, s.error || `${fmtBytes(s.size)} · ${s.status === "done" ? (s.compacted ? "in lessons · original removed to save space" : "in lessons") : s.status}`))))),
      [{ label: "Delete course", class: "danger", value: "delete" }, ...(p.canSplit ? [{ label: "Split by file", class: "soft", value: "split" }] : []), { label: "Save name", value: "save" }]);
    if (r === "split") await splitByFile();
    else if (r === "save") {
      const title = titleInput.value.trim();
      if (title && title !== p.title) {
        try { await api.patch(`/api/packs/${p.id}`, { title }); toast("Course renamed"); } catch (e) { return toast(e.message); }
      }
      go(`/pack/${p.id}`, { replace: true });
    } else if (r === "delete") {
      if (await confirmDialog("Delete this course?", "All lessons, quiz history and uploaded files for this course will be removed. This can't be undone.", "Delete", "hold")) {
        await api.del(`/api/packs/${p.id}`);
        toast("Course deleted");
        go("/library", { replace: true });
      }
    }
  };

  const topicRow = (t, i) =>
    h("a", { class: "topic-row", href: `/topic/${t.id}`, "data-link": "" },
      h("span", { class: `topic-num m-${t.mastery.level}`, title: MASTERY_LABEL[t.mastery.level] }, t.mastery.learned ? icon("check") : i + 1),
      h("span", { class: "tr-body" }, h("b", null, t.title), h("span", null, `${book ? (t.mastery.learned ? "Read · " : "Not read yet · ") : ""}${t.minutes} min read${t.mastery.attempts ? ` · ${Math.round((t.mastery.accuracy || 0) * 100)}% correct` : ""}`)),
      masteryChip(t.mastery.level), h("span", { class: "tr-go" }, icon("next")));

  const skippedBlock = p.skipped?.length ? h("details", { class: "card flat skipped", style: { marginTop: "18px" } },
    h("summary", null, icon("layers"), h("span", null, `${plural(p.skipped.length, "section")} set aside`), h("small", null, "Not core course content")),
    h("p", { class: "muted small" }, "We left these out of your lessons so you don't spend time on them. Tap Include if one is actually part of what you're studying."),
    p.skipped.map((x) => {
      const btn = h("button", { class: "btn soft small" }, x.job === "queued" || x.job === "running" ? "Preparing…" : "Include");
      btn.disabled = x.job === "queued" || x.job === "running";
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        btn.textContent = "Preparing…";
        try {
          await api.post(`/api/topics/${x.id}/include`, {});
          for (let n = 0; n < 120; n++) {
            await new Promise((r) => setTimeout(r, 1500));
            const st = await api.get(`/api/topics/${x.id}/job`);
            if (!st.skipped) return go(`/pack/${p.id}`, { replace: true });
            if (st.job?.status === "failed") throw new Error(st.job.message || "Couldn't prepare this section.");
          }
        } catch (e) {
          btn.disabled = false;
          btn.textContent = "Include";
          toast(e.message);
        }
      });
      return h("div", { class: "skip-row" }, h("div", { class: "fr-body" }, h("b", null, x.title), h("span", null, `${x.reason} · ${x.words} words`)), btn);
    })) : null;

  // v2.47 the course page, redesigned: a coloured cover with the progress ring, a mastery bar and the next lesson; a
  // sticky section bar (Practise · Lessons · Videos); practice tools as an app tray; lessons as cards. No flashcards.
  const SHADES = [["#1f6fb2", "#0b2a45"], ["#7c3aed", "#4c1d95"], ["#0f766e", "#064e3b"], ["#c2410c", "#7c2d12"], ["#be123c", "#881337"], ["#b45309", "#78350f"]];
  const [ca, cb] = SHADES[(Number(p.color) || 0) % 6];
  const learnedN = p.topics.filter((t) => t.mastery.learned).length;
  const total = Math.max(1, p.topics.length);
  const bar = h("div", { class: "cp-bar", role: "img", "aria-label": `${counts.mastered} mastered, ${counts.familiar} familiar, ${counts.learning} learning, ${counts.new} new` },
    ...["mastered", "familiar", "learning", "new"].map((l) => counts[l] ? h("i", { class: `m-${l}`, style: { flex: String(counts[l] / total) } }) : null));
  const kind = book ? "Islamic book" : school ? "School course" : cat.from ? "From the Library" : "Your course";
  const startLabel = book ? (next?.mastery.learned ? "Read again" : learnedN ? "Continue reading" : "Start reading") : next?.mastery.learned ? "Revise" : learnedN ? "Continue" : "Start learning";
  const hero = h("section", { class: "cp-hero", style: { "--a": ca, "--b": cb } },
    h("div", { class: "cp-hero-top" },
      h("span", { class: "cp-kind" }, icon(book ? "book" : school ? "school" : "library"), kind),
      saved ? null : h("button", { class: "cp-icon", type: "button", "aria-label": "Rename course", title: "Rename course", onclick: async () => { if (await renameCourse(p)) go(`/pack/${p.id}`, { replace: true }); } }, icon("pencil"))),
    h("div", { class: "cp-hero-main" },
      h("div", { class: "cp-hero-text" },
        h("h1", { class: "cp-title" }, p.title),
        h("p", { class: "cp-meta" }, book ? `${plural(p.topicCount, "chapter")} · ${learnedN} read` : `${plural(p.topicCount, "lesson")} · ${learnedN} learned · ${counts.mastered} mastered`)),
      h("div", { class: "cp-ring" }, ring(p.progress, null, "", "#ffd76a"))),
    p.topics.length ? bar : null,
    next ? h("a", { class: "cp-go", href: book ? `/topic/${next.id}` : `/topic/${next.id}/learn`, "data-link": "" }, h("span", { class: "cp-go-ic" }, icon(book ? "book" : "play")),
      h("span", { class: "cp-go-t" }, h("small", null, startLabel), h("b", null, next.title)), icon("next")) : null,
    h("div", { class: "cp-chips" },
      saved || book ? null : h("button", { class: "chip", onclick: setExamDate }, icon("calendar"), p.examDate ? ` Exam ${new Date(p.examDate + "T12:00").toLocaleDateString(undefined, { day: "numeric", month: "short" })}` : " Exam date"),
      offlineChip, catChip,
      saved ? null : h("button", { class: "chip", onclick: manage }, icon("sliders"), " Settings")));

  const practise = book ? h("nav", { class: "ptools cp-tools", "aria-label": "Practice tools" },
      tool("target", "Questions", "Practise before the exam", () => startQuiz("objective")),
      saved || !p.topics.length || state.config?.features?.summary === false ? null : tool("summary", "Summary", "Every chapter on one page", () => go(`/pack/${p.id}/summary`)),
      saved ? null : tool("chat", "Ask Simrah", "About this book", () => go(`/pack/${p.id}/tutor`))) :
    h("nav", { class: "ptools cp-tools", "aria-label": "Practice tools" },
      saved || !p.topics.length ? null : state.config?.features?.summary === false ? null : tool("summary", "Summary", "Exam soon? The whole course on one page", () => go(`/pack/${p.id}/summary`)),
      tool("target", "Quiz", "Mixed question types", () => startQuiz()),
      tool(isPro() ? "briefcase" : "pencil", isPro() ? "Cases" : "Written", qn.written ? `${qn.written} short answer, scenario, essay` : "Short answer, scenario, essay", () => startQuiz("written")),
      tool("clock", "Mock exam", "Timed, like the real one", startExam),
      tool("paper", "Past Qs", qn.past ? `${qn.past} to practise` : "Upload or find online", () => go(`/pack/${p.id}/past`)),
      saved || state.config?.features?.recall === false ? null : tool("bolt", "Gizmo", "Simrah Gizmo: quiz games and challenges", () => go("/recall")),
      isPro() ? null : tool("flame", "Speed", "60 seconds", () => go(`/play/speed/${p.id}`)),
      saved ? null : tool("chat", "Tutor", "About this course", () => go(`/pack/${p.id}/tutor`)),
      saved || !p.topics.length || state.config?.features?.askNotes === false ? null : tool("search", "My notes", "Answers only from this course", () => go(`/notes?pack=${p.id}`)),
      saved || state.config?.features?.viva === false ? null : tool("mic", "Oral", "Simrah asks out loud, you answer", () => go(`/pack/${p.id}/viva`)),
      saved || !p.topics.length ? null : tool("compass", "Brain map", "See what you know at a glance", () => go(`/pack/${p.id}/map`)),
      saved ? null : tool("refresh", "Mistakes", "Fix what you got wrong", () => go(`/mistakes?pack=${p.id}`)),
      saved || school ? null : tool("plus", "Add files", "More material", () => go(`/pack/${p.id}/add`)));

  const vs = String(school?.subject || "");
  const secs = [["cp-practise", "Practise", "target"], ["cp-lessons", book ? "Chapters" : "Lessons", "layers"], ...(vs ? [["cp-videos", "Videos", "play"]] : [])];
  const nav = h("nav", { class: "cp-nav", "aria-label": "Course sections" }, secs.map(([id, label, ic]) => h("button", { type: "button", onclick: () => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }) }, icon(ic), h("span", null, label))));
  const legend = book ? h("small", null, `${learnedN} of ${p.topics.length} read`) : h("span", { class: "legend" }, ["new", "learning", "familiar", "mastered"].map((l) => h("span", { class: `m-${l}` }, `${MASTERY_LABEL[l]} ${counts[l]}`)));

  main.className = "main wide cp-page";
  main.replaceChildren(
    hero,
    nav,
    school && p.status === "processing" ? h("div", { class: "notice info small building-note" }, h("i", { class: "boot-mark small" }),
      h("span", null, h("b", null, p.topics.length ? `${p.topics.length} of ${school.count || "…"} lessons ready. ` : "Preparing your first lesson… "), p.topics.length ? "Start now; the rest appear here as they're written." : "It takes about a minute.")) : null,
    saved ? h("p", { class: "notice info small" }, icon("wifioff"), " You're offline, so this is the copy saved on your phone. Lessons, quizzes and mock exams all work; what you do is added to your progress when you're back online.") : null,
    aiNote() || (p.error && !saved ? h("p", { class: "notice small" }, p.error) : null),
    p.canSplit ? h("div", { class: "notice info small split-hint" }, h("span", null, `This course combines ${p.sources.length} files. If they are different courses, keep them apart.`), h("button", { class: "btn soft small", onclick: splitByFile }, "Split by file")) : null,
    practicals,
    !saved && certTrack ? certPanel(p.id) : null,
    h("section", { class: "cp-sec", id: "cp-practise" }, h("div", { class: "cp-sec-head" }, h("h3", null, "Practise"), h("small", null, "Tap a tool")), practise),
    h("section", { class: "cp-sec", id: "cp-lessons" }, h("div", { class: "cp-sec-head" }, h("h3", null, book ? "Chapters" : "Course map"), legend), h("div", { class: "cp-list" }, p.topics.map(topicRow))),
    skippedBlock,
  );
  // v1.54 videos the school chose for this subject or university course.
  if (vs) main.append(h("section", { class: "cp-sec", id: "cp-videos" }, videoShelf(vs.startsWith("promo") ? "cert" : vs.startsWith("uni:") ? "uni" : "school", vs.replace(/^uni:/, ""), { title: "Videos for this course" })));
}
