import { startLessonTime } from "../lessonTime.js";
import { api } from "../api.js";
import { go, state } from "../main.js";
import { confetti, h, icon, isPro, masteryChip, mdEl, speak, stopSpeaking, toast } from "../ui.js";
import { BITES } from "./bites.js";
import { challengeFriend } from "./share.js";
import { exportButton, heading, mdBlocks } from "../export.js";
import { videoShelf } from "./videos.js";
import { floatingCalculator, topicNeedsCalculator } from "../calcWidget.js";

const STYLES = [
  ["brief", "Executive brief"],
  ["simpler", "Simpler"],
  ["reallife", "Where I'd see this"],
  ["analogy", "With an analogy"],
  ["example", "Worked example"],
  ["deeper", "Go beyond my notes"],
  ["quizme", "Make me think"],
  ["steps", "Step by step"],
  ["story", "As a story"],
  ["exam", "For the exam"],
];

const SVG_NS = "http://www.w3.org/2000/svg";
const SVG_TAGS = new Set(["rect", "circle", "ellipse", "line", "polyline", "polygon", "path", "text"]);
const SVG_ATTRS = { strokeWidth: "stroke-width", fontSize: "font-size", points: "points", d: "d", opacity: "opacity", x: "x", y: "y", x1: "x1", y1: "y1", x2: "x2", y2: "y2", cx: "cx", cy: "cy", r: "r", rx: "rx", ry: "ry", width: "width", height: "height", fill: "fill", stroke: "stroke" };
function lessonVisual(v) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${Math.max(120, Math.min(640, Number(v.width) || 640))} ${Math.max(100, Math.min(420, Number(v.height) || 360))}`);
  svg.setAttribute("role", "img"); svg.setAttribute("aria-label", v.description || v.title || "Lesson diagram");
  for (const item of (Array.isArray(v.elements) ? v.elements : []).slice(0, 40)) {
    if (!SVG_TAGS.has(item.type)) continue;
    const node = document.createElementNS(SVG_NS, item.type);
    for (const [key, attr] of Object.entries(SVG_ATTRS)) {
      const value = item[key];
      if (value === undefined || value === null) continue;
      if (["fill", "stroke"].includes(key) && !/^(#[0-9a-f]{3,8}|none|white|black|red|blue|green|gray|orange|purple)$/i.test(String(value))) continue;
      if (["points", "d"].includes(key) && !/^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]{1,1600}$/.test(String(value))) continue;
      if (!Number.isFinite(Number(value)) && !["points", "d", "fill", "stroke"].includes(key)) continue;
      node.setAttribute(attr, String(value));
    }
    if (item.type === "text") node.textContent = String(item.text || "").slice(0, 100);
    svg.append(node);
  }
  return h("figure", { class: "lesson-visual" }, h("figcaption", null, h("b", null, v.title || "Visual guide"), v.description ? h("span", null, v.description) : null), svg);
}

/** Button on a built-in-engine lesson that asks the AI tutor to write it properly — it only extracts
 * sentences from the material rather than actually explaining them, which usually means a big upload
 * ran past the time budget, or this month's AI quota ran out, while this lesson was being prepared. */
function rebuildBtn(t) {
  const btn = h("button", { class: "btn soft small" }, icon("wand"), "Have Simrah write this lesson in full");
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    btn.replaceChildren(icon("wand"), "Writing… about a minute");
    try {
      await api.post(`/api/topics/${t.id}/rebuild`, {});
      for (let n = 0; n < 120; n++) {
        await new Promise((r) => setTimeout(r, 1500));
        const st = await api.get(`/api/topics/${t.id}/job`);
        if (st.job?.status === "done") return go(`/topic/${t.id}`, { replace: true });
        if (st.job?.status === "failed") throw new Error(st.job.message || "Couldn't rebuild this lesson.");
        if (st.job?.status === "cancelled") throw new Error("Stopped.");
      }
      throw new Error("This is taking a while — check back in a minute.");
    } catch (e) {
      btn.disabled = false;
      btn.replaceChildren(icon("wand"), "Have Simrah write this lesson in full");
      toast(e.message);
    }
  });
  return btn;
}

export async function topic({ main, setTitle, params, onCleanup }) {
  const t = await api.get(`/api/topics/${params.id}`);
  setTitle(t.packTitle, `/pack/${t.packId}`);
  startLessonTime(t, main, onCleanup);
  if (t.book) return (await import("./book.js")).bookChapter({ main, t, onCleanup });
  let calculator = null;
  onCleanup(() => { stopSpeaking(); calculator?.remove(); });
  let listening = false;
  const listenBtn = h("button", { class: "btn ghost small" }, icon("speaker"), "Listen");
  listenBtn.addEventListener("click", () => {
    if (listening) {
      stopSpeaking();
      listening = false;
      listenBtn.replaceChildren(icon("speaker"), "Listen");
      return;
    }
    const text = [t.title, t.explanation, t.analogy ? "Think of it like this. " + t.analogy : "", t.example ? "For example. " + t.example : ""].join(". ");
    if (speak(text, () => { listening = false; listenBtn.replaceChildren(icon("speaker"), "Listen"); })) {
      listening = true;
      listenBtn.replaceChildren(icon("stop"), "Stop");
    }
  });

  const source = h("details", { class: "card flat", style: { marginTop: "18px" } }, h("summary", { style: { cursor: "pointer", fontWeight: "700" } }, "Original text from your material"));
  source.addEventListener("toggle", async () => {
    if (!source.open || source.dataset.loaded) return;
    source.dataset.loaded = "1";
    const s = await api.get(`/api/topics/${t.id}/source`);
    source.append(mdEl(s.text, "prose small"));
  }, { once: false });

  // A reader can select a passage in the lesson and turn just that passage into a shareable picture.
  let capturedLessonSelection = "";
  const saveHighlightedPassage = h("button", { class: "btn soft small", type: "button", title: "Highlight lesson text, then save the selection as a picture" }, icon("image"), "Save highlighted passage as picture");
  saveHighlightedPassage.addEventListener("pointerdown", () => { capturedLessonSelection = String(window.getSelection?.()?.toString() || "").trim().slice(0, 2400); });
  saveHighlightedPassage.addEventListener("click", async () => {
    const selected = capturedLessonSelection || String(window.getSelection?.()?.toString() || "").trim().slice(0, 2400);
    capturedLessonSelection = "";
    if (selected.length < 20) return toast("Highlight at least a sentence in the lesson first.");
    try {
      const { openExport } = await import("../export.js");
      openExport({ title: t.title, kind: "Highlighted lesson passage", blocks: [{ t: "p", runs: [{ text: selected }] }] }, { only: "picture" });
    } catch (error) { toast(error.message || "Couldn't prepare the highlighted passage."); }
  });

  // Export from the complete lesson payload, independent of browser text selection or the current scroll position.
  const lessonDoc = () => ({
    title: t.title,
    kind: "Lesson",
    subtitle: t.packTitle || "",
    blocks: [
      ...(t.summary ? [{ t: "p", runs: [{ text: t.summary }] }] : []),
      // v2.45.1 the lesson's own pictures (Simrah's visual guides and labelled diagrams) go into the PDF and Word file.
      ...[...main.querySelectorAll(".lesson-visual, .lesson-diagrams figure")].flatMap((fig) => {
        const src = svgPhoto(fig.querySelector("svg"));
        const cap = fig.querySelector("figcaption b")?.textContent || "Diagram", sub = fig.querySelector("figcaption span")?.textContent || "";
        return src ? [heading(cap), { t: "photo", src, w: 440, px: 1100 }, ...(sub ? [{ t: "p", runs: [{ text: sub, i: true }] }] : [])] : [];
      }),
      ...(t.keyPoints?.length ? [heading("Key points"), ...t.keyPoints.map((text) => ({ t: "li", runs: [{ text }] }))] : []),
      ...mdBlocks(t.explanation),
      ...(t.analogy ? [heading("Think of it like this"), ...mdBlocks(t.analogy)] : []),
      ...(t.example ? [heading("Worked example"), ...mdBlocks(t.example)] : []),
      ...(t.deep?.realWorld ? [heading(t.deep.realWorld.title || "In real life"), ...mdBlocks(t.deep.realWorld.scenario), ...(t.deep.realWorld.insight ? [{ t: "p", runs: [{ text: `The takeaway: ${t.deep.realWorld.insight}` }] }] : [])] : []),
      ...(t.deep?.traps?.length ? [heading("Common traps"), ...t.deep.traps.flatMap((x) => [{ t: "p", runs: [{ text: `Myth: ${x.myth}`, b: true }] }, ...mdBlocks(x.truth)])] : []),
      ...(t.deep?.beyond ? [heading(t.deep.beyond.title || "Further learning"), ...mdBlocks(t.deep.beyond.body)] : []),
      ...(t.terms?.length ? [heading("Key terms"), ...t.terms.map((x) => ({ t: "p", runs: [{ text: `${x.term}: `, b: true }, { text: x.definition || "" }] }))] : []),
    ],
  });
  // v2.22 labelled diagrams for the lesson (biology, physics, chemistry, geography, mathematics, economics: school
  // subjects, JAMB and IJMB alike), chosen from the lesson's own words. The library loads only when one fits.
  const diagramSlot = h("section", { class: "lesson-diagrams", hidden: true, "aria-label": "Diagrams for this lesson" });
  const lessonWords = [t.title, t.summary, ...(t.keyPoints || []), t.explanation, t.example, ...(t.terms || []).map((x) => `${x.term} ${x.definition}`)].filter(Boolean).join(" \n ");
  // v2.24 two free sources, no AI: Simrah's own labelled diagrams when the lesson's title names their topic (and the
  // subject agrees), and the encyclopedia's real diagrams and fuller explanation for the topic (Wikipedia, cached on
  // the server). A lesson shows nothing rather than a diagram of something else.
  const subjectText = `${t.school?.subject || ""} ${t.packTitle || ""}`;
  const figures = [];
  const paintDiagrams = () => {
    if (!figures.length || !diagramSlot.isConnected) return;
    if (!document.getElementById("v222-style")) document.head.append(h("link", { id: "v222-style", rel: "stylesheet", href: "/css/v222.css?v=2.22.0" }));
    diagramSlot.replaceChildren(h("h3", { class: "section-title" }, icon("image"), figures.length > 1 ? "Diagrams" : "Diagram", h("small", null, "Tap to enlarge")), h("div", { class: "lesson-diagram-grid" }, figures.slice(0, 4)));
    diagramSlot.hidden = false;
  };
  import("../diagrams/library.js").then(({ findDiagrams, diagramFigure }) => {
    for (const id of findDiagrams(lessonWords, { title: t.title, subject: subjectText, max: 1 })) figures.unshift(diagramFigure(id));
    paintDiagrams();
  }).catch(() => {});
  // v2.47 real diagrams and illustrations from Wikimedia Commons (free, credited, no AI), after Simrah's own diagram.
  if (navigator.onLine !== false && state.config?.features?.lessonPictures !== false)
    api.get(`/api/lessons/pictures?title=${encodeURIComponent(t.title)}&subject=${encodeURIComponent(subjectText.trim())}`, { quiet: true, noOffline: true }).then((r) => {
      for (const im of (r?.images || []).slice(0, 3)) {
        const credit = [im.artist, im.license].filter(Boolean).join(" · ");
        figures.push(h("figure", { class: "lesson-pic" },
          h("a", { href: im.page || im.src, target: "_blank", rel: "noopener", "aria-label": `Open the picture: ${im.caption || t.title}` }, h("img", { src: im.src, alt: im.caption || t.title, loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" })),
          h("figcaption", null, h("b", null, im.caption || t.title), h("span", null, `Wikimedia Commons${credit ? ` · ${credit}` : ""}`))));
      }
      paintDiagrams();
    }).catch(() => {});
  const hasWorked = /(^|\n)#{2,4}\s*worked examples?\b|(^|\n)>\s*\*\*example:/i.test(t.explanation || "");
  const showExample = !!t.example && !hasWorked;
  main.replaceChildren(
    h("div", { class: "lesson-head" },
    h("div", { class: "row between" }, h("span", { class: "crumb" }, `${t.minutes} min read`), masteryChip(t.mastery.level)),
      h("h2", null, t.title),
      h("div", { class: "row wrap", style: { gap: "8px" } },
        h("a", { class: "btn", href: `/topic/${t.id}/learn`, "data-link": "" }, icon("play"), t.progress.learned ? "Replay bite-size lesson" : "Start bite-size lesson"),
        state.config?.features?.watch !== false ? h("a", { class: "btn soft", href: `/topic/${t.id}/watch`, "data-link": "" }, icon("play"), "Watch") : null,
        h("a", { class: "btn soft", href: `/play/quiz/${t.packId}?topic=${t.id}`, "data-link": "" }, icon("target"), "Quiz me"),
        listenBtn, saveHighlightedPassage, exportButton(lessonDoc, { label: "Save full lesson", cls: "btn soft" }))),
    t.keyPoints.length ? h("div", { class: "callout points" }, h("h4", null, icon("bulb"), "Key points"), h("ul", { class: "prose small", style: { margin: "0", paddingLeft: "20px" } }, t.keyPoints.map((k) => h("li", null, k)))) : null,
    ...(t.deep?.visuals || []).map(lessonVisual),
    diagramSlot,
    mdEl(t.explanation),
    t.analogy ? h("div", { class: "callout analogy" }, h("h4", null, icon("sparkle"), "Think of it like this"), mdEl(t.analogy, "prose small")) : null,
    // v2.45 one example at most: none when the lesson already works one through, and no second "real life" story
    showExample ? h("div", { class: "callout example" }, h("h4", null, icon("target"), "Example"), mdEl(t.example, "prose small")) : null,
    t.deep?.realWorld && !showExample && !hasWorked ? h("div", { class: "callout example" }, h("h4", null, icon("globe"), t.deep.realWorld.title || "In real life"), mdEl(t.deep.realWorld.scenario, "prose small"), t.deep.realWorld.insight ? h("p", { class: "small" }, h("b", null, "The takeaway: "), t.deep.realWorld.insight) : null) : null,
    t.deep?.traps?.length ? h("div", { class: "card flat", style: { marginTop: "14px" } }, h("b", null, "Common traps"), h("div", { class: "traps", style: { marginTop: "8px" } }, t.deep.traps.map((x) => h("details", { class: "trap" }, h("summary", null, icon("x"), h("span", null, x.myth)), h("p", null, icon("check"), x.truth))))) : null,
    t.deep?.beyond ? h("div", { class: "bite-card beyond", style: { marginTop: "14px" } }, h("span", { class: "badge-added" }, icon("wand"), "Added by your tutor — not in your notes"), h("h3", null, t.deep.beyond.title), mdEl(t.deep.beyond.body, "prose small")) : null,
    t.terms.length ? h("div", null, h("h3", { class: "section-title" }, "Test yourself: key terms", h("small", null, "Say it, then tap")),
      h("div", { class: "terms" }, t.terms.map((x) => h("details", { class: "term" }, h("summary", null, x.term), h("p", null, x.definition + "."))))) : null,
    // v2.45.1 "Another angle" / "Explain it…" and "In my language" were removed from lessons.
    state.config?.features?.challenges !== false ? h("div", { class: "card flat challenge-cta", style: { marginTop: "18px" } },
      h("div", { class: "grow" }, h("b", null, "Think your friends know this?"), h("p", { class: "small muted", style: { margin: "4px 0 0" } }, "Send them a 5-question challenge on this lesson. They can play it without an account.")),
      h("button", { class: "btn small", type: "button", onclick: () => challengeFriend(t.id) }, icon("share"), "Challenge a friend")) : null,
    source,
    h("div", { class: "row wrap", style: { marginTop: "14px", alignItems: "center", gap: "10px" } },
      h("p", { class: "engine-note", style: { margin: "0" } }, icon("shield"), t.engine === "ai" ? "Explained by the AI tutor from your material. Check anything that looks off against the original text." : t.canExplain ? "This is the basic version, taken from the sentences in your material. Simrah hasn't written it in full yet." : "Built automatically from the sentences in your material, without AI."),
      t.engine !== "ai" && t.canExplain && !t.shared ? rebuildBtn(t) : null),
    h("div", { class: "row between", style: { marginTop: "18px" } },
      t.prev ? h("a", { class: "btn ghost small", href: `/topic/${t.prev.id}`, "data-link": "" }, icon("back"), "Previous") : h("span"),
      t.next ? h("a", { class: "btn ghost small", href: `/topic/${t.next.id}`, "data-link": "" }, "Next lesson", icon("next")) : h("span")),
  );
  if (topicNeedsCalculator(t)) {
    calculator = floatingCalculator({ context: t.packTitle || t.title });
    // The lesson container animates with transform; fixed descendants of it can
    // become positioned against the lesson instead of the phone viewport.
    document.body.append(calculator);
  }
  // v2.45.1 every other lesson (uploaded notes, university and new courses) gets the same admin "Add video" panel at the
  // bottom; the video is attached by the lesson's title and shows for learners on this lesson.
  if (!t.school?.subject && state.config?.features?.videos !== false) main.append(courseLessonVideos(t));
  // Videos assigned to this course subject and this exact lesson title appear right on the lesson page.
  const linkedSubject = String(t.school?.subject || "");
  if (linkedSubject && (t.admin || state.config?.features?.videos !== false)) {
    const scope = linkedSubject.startsWith("promo") ? "cert" : linkedSubject.startsWith("uni:") ? "uni" : "school";
    const subject = linkedSubject.replace(/^uni:/, "");
    if (t.admin) main.append(h("section", { class: "card flat stack lesson-admin-video-shortcut" },
      h("div", null, h("b", null, "Add a video to this lesson"), h("p", { class: "tiny muted" }, "Open the video manager with this subject and lesson filled in. Add a link, upload a file, or ask Simrah to find suggestions for you to approve.")),
      h("div", { class: "row wrap" },
        h("a", { class: "btn soft small", href: `/admin/videos?scope=${scope}&subject=${encodeURIComponent(subject)}&topic=${encodeURIComponent(t.title)}&mode=links`, "data-link": "" }, icon("plus"), "Add video"),
        h("a", { class: "btn ghost small", href: `/admin/videos?scope=${scope}&subject=${encodeURIComponent(subject)}&topic=${encodeURIComponent(t.title)}&mode=find`, "data-link": "" }, icon("search"), "Find videos"))));
    main.append(videoShelf(scope, subject, { title: `Videos for ${t.title}`, topic: t.title, track: t.school?.track || "" }));
  }
}

export async function learn({ main, setTitle, params, onCleanup }) {
  const t = await api.get(`/api/topics/${params.id}`);
  setTitle(t.title, `/topic/${t.id}`); startLessonTime(t, main, onCleanup);
  let calculator = null;
  onCleanup(() => { stopSpeaking(); calculator?.remove(); });
  main.classList.add("focus");
  const bites = t.bites;
  let i = t.progress.learned ? 0 : Math.min(t.progress.bitesDone, bites.length - 1);
  let earned = 0;
  let correct = 0, checks = 0;
  const segs = h("div", { class: "segs", "aria-hidden": "true" }, bites.map(() => h("i")));
  const stepLabel = h("span", { class: "step-count" }, `1/${bites.length}`);
  const stage = h("div", { class: "bite" });
  const next = h("button", { class: "btn block big" }, "Continue");
  const foot = h("div", { class: "player-foot" }, next);
  main.replaceChildren(h("div", { class: "player" },
    h("div", { class: "player-top" }, h("a", { class: "icon-btn", href: `/topic/${t.id}`, "data-link": "", "aria-label": "Close lesson" }, icon("close")), segs, stepLabel),
    stage, foot));
  if (topicNeedsCalculator(t)) {
    calculator = floatingCalculator({ context: t.packTitle || t.title });
    document.body.append(calculator);
  }

  // The server still counts activity (for study time and the study record); nothing is shown as points.
  const addXp = (n) => { if (n) earned += n; };
  const mark = (index) => api.post(`/api/topics/${t.id}/bite`, { index }).then((r) => addXp(r.xp)).catch(() => {});
  let skippable = false;
  const ctx = {
    topic: t,
    addXp,
    lock: (canSkip = false) => { next.disabled = true; skippable = canSkip; },
    unlock: () => { next.disabled = false; next.focus({ preventScroll: true }); },
    checked: (r) => { checks++; if (r?.correct) correct++; addXp(r?.xp || 0); },
    cheer: () => {},
  };

  const show = () => {
    const b = bites[i];
    segs.querySelectorAll("i").forEach((el, k) => el.classList.toggle("on", k < i));
    segs.querySelectorAll("i").forEach((el, k) => el.classList.toggle("now", k === i));
    stepLabel.textContent = `${i + 1}/${bites.length}`;
    next.disabled = false;
    next.textContent = i === bites.length - 1 ? "Finish lesson" : b.type === "predict" ? "Show me" : "Continue";
    const build = BITES[b.type];
    const node = build ? build(b, ctx) : h("div", null, mdEl(b.body || ""));
    stage.replaceChildren(node);
    stage.className = "bite t-" + b.type;
    stage.style.animation = "none";
    void stage.offsetWidth;
    stage.style.animation = "";
    window.scrollTo({ top: 0 });
  };

  const finish = () => {
    segs.querySelectorAll("i").forEach((el) => el.classList.add("on"));
    confetti(); // school learners only
    foot.remove();
    stage.className = "bite";
    // What is waiting next, filled in once the server has counted this lesson (empty offline).
    const strip = h("div", { class: "done-strip" });
    const nextUp = h("div", { class: "stack", style: { maxWidth: "400px", margin: "18px auto 0" } },
      t.next ? h("a", { class: "btn block big", href: `/topic/${t.next.id}/learn`, "data-link": "" }, icon("play"), h("span", { class: "btn-2line" }, h("small", null, "Next lesson"), h("span", null, t.next.title))) : null);
    stage.replaceChildren(h("div", { class: "celebrate" },
      h("div", { class: "trophy" }, icon("check")),
      h("h2", null, "Lesson complete"),
      h("p", { class: "muted" }, checks ? `${correct} of ${checks} questions right` : "Well done"),
      strip,
      nextUp,
      h("div", { class: "done-links" },
        h("a", { class: "btn soft", href: `/play/quiz/${t.packId}?topic=${t.id}&count=5`, "data-link": "" }, icon("target"), "Quiz me on this"),
        h("a", { class: "btn ghost", href: `/pack/${t.packId}/tutor`, "data-link": "" }, icon("chat"), "Ask about it"),
        h("a", { class: "btn ghost", href: `/pack/${t.packId}`, "data-link": "" }, "Course")),
      h("p", { class: "tiny muted", style: { marginTop: "16px" } }, "Its flashcards are now in your review. A two-minute review tomorrow is what makes today stick.")));
    api.get("/api/dashboard").then((d) => {
      if (!stage.isConnected || !d) return;
      const pack = d.packs.find((x) => x.id === t.packId);
      const tile = (ic, value, label) => h("div", { class: "ds-tile" }, icon(ic), h("b", null, value), h("small", null, label));
      strip.replaceChildren(
        pack ? tile("chart", `${pack.progress}%`, "of this course mastered") : null,
        tile("cards", String(d.plan.find((x) => x.kind === "review")?.count || 0), "cards to review"));
      // The course may still be being written: the next lesson appears here as soon as it exists.
      if (!t.next && d.packs.find((x) => x.id === t.packId)?.status === "processing")
        nextUp.replaceChildren(h("a", { class: "btn block big", href: `/pack/${t.packId}`, "data-link": "" }, "See the lessons written so far"));
    }).catch(() => {});
  };

  next.addEventListener("click", async () => {
    stopSpeaking();
    mark(i);
    if (i >= bites.length - 1) return finish();
    i++;
    show();
  });
  const onKey = (e) => {
    const q = stage.querySelector(".question");
    if (q?.keyHandler) q.keyHandler(e);
    if (e.key === "Enter" && !next.disabled && !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) { e.preventDefault(); next.click(); }
  };
  document.addEventListener("keydown", onKey);
  onCleanup(() => { stopSpeaking(); calculator?.remove(); document.removeEventListener("keydown", onKey); });
  if (!bites.length) {
    toast("This lesson has no steps yet.");
    return go(`/topic/${t.id}`, { replace: true });
  }
  show();
}


/** v2.45.1 videos on any lesson: what the administrator attached, and (for administrators) a form to add one. */
function courseLessonVideos(t) {
  const admin = !!t.admin || state.user?.role === "admin";
  const box = h("section", { class: "vh-box lesson-videos-any" });
  const shelf = h("div", { class: "vh-shelf" });
  const draw = async () => {
    let vids = [];
    try { vids = (await api.get(`/api/lesson-videos?q=${encodeURIComponent(t.title)}`, { quiet: true })).videos || []; } catch { /* offline */ }
    shelf.replaceChildren(...vids.map((v) => h("figure", { class: "lv-item" },
      v.kind === "file" ? h("video", { src: v.embed, controls: true, preload: "metadata", playsinline: true }) : h("iframe", { src: v.embed, title: v.title, loading: "lazy", allow: "encrypted-media; picture-in-picture; fullscreen", allowfullscreen: true }),
      h("figcaption", null, h("b", null, v.title), v.note ? h("small", null, " · " + v.note) : null))));
    box.hidden = !vids.length && !admin;
  };
  const head = h("h3", { class: "section-title" }, icon("play"), " Videos for this lesson");
  let form = null;
  if (admin) {
    const url = h("input", { class: "input", type: "url", placeholder: "YouTube, Vimeo or .mp4 link" });
    const title = h("input", { class: "input", value: t.title, maxlength: 120, placeholder: "Video title" });
    const add = h("button", { class: "btn small", type: "button", onclick: async () => {
      add.disabled = true;
      try { await api.post("/api/admin/lesson-videos", { url: url.value, title: title.value, topics: t.title }); url.value = ""; toast("Video added to this lesson."); draw(); }
      catch (e) { toast(e.message); } finally { add.disabled = false; }
    } }, icon("plus"), "Add video");
    form = h("div", { class: "card flat stack lesson-admin-video-shortcut" },
      h("div", null, h("b", null, "Add a video to this lesson"), h("p", { class: "tiny muted" }, "Administrators only. Paste a link; learners see it at the bottom of this lesson.")),
      url, title, h("div", { class: "row wrap" }, add, h("a", { class: "btn ghost small", href: "/admin/videos", "data-link": "" }, icon("sliders"), "Video manager")));
  }
  box.append(head, shelf, form || "");
  box.hidden = !admin;
  draw();
  return box;
}

/** v2.45.1 an on-screen SVG as a self-contained picture (styles from the page are written onto it), for the PDF. */
const SVG_PROPS = ["fill", "fill-opacity", "stroke", "stroke-width", "stroke-dasharray", "stroke-linecap", "stroke-linejoin", "opacity", "font-size", "font-family", "font-weight", "font-style", "text-anchor", "dominant-baseline", "visibility", "display"];
function svgPhoto(svg) {
  if (!svg) return "";
  try {
    const copy = svg.cloneNode(true);
    const src = [svg, ...svg.querySelectorAll("*")], dst = [copy, ...copy.querySelectorAll("*")];
    src.forEach((el, i) => { const cs = getComputedStyle(el); dst[i].setAttribute("style", SVG_PROPS.map((k) => `${k}:${cs.getPropertyValue(k)}`).join(";")); });
    const vb = (svg.getAttribute("viewBox") || "").split(/[\s,]+/).map(Number);
    const w = vb[2] || svg.clientWidth || 640, hgt = vb[3] || svg.clientHeight || 360;
    copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    copy.setAttribute("width", w); copy.setAttribute("height", hgt);
    const bg = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    bg.setAttribute("x", vb[0] || 0); bg.setAttribute("y", vb[1] || 0); bg.setAttribute("width", w); bg.setAttribute("height", hgt); bg.setAttribute("style", "fill:#fff");
    copy.insertBefore(bg, copy.firstChild);
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(copy));
  } catch { return ""; }
}
