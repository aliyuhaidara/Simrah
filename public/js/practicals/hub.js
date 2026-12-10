// The Practical Hub: apparatus, procedure, virtual lab, data and graph, and exam drill, for every subject and exam body.
// What each subject has comes from the catalogue (labs.js); this file only draws it. Notes and data stay on this device.
import { h, icon, toast } from "../ui.js";
import { state } from "../main.js";
import { videoShelf } from "../views/videos.js";
import { FAMILIES, FRAME, SUBHEADING, VOCAB, drillTasks, examLabel, familyFor, markingGuide, practicalTitlesFor, specsFor, tiersFor, typeFor } from "./labs.js";
import { apparatusDiagram, stepIllustration } from "./diagrams.js";
import { labGraph } from "./graph.js";
import { diagramViewer, noteCompleted, observationLog, stepCarousel } from "./workbench.js";

// v2.22 two layouts: a split-screen workbench on computers and tablets in landscape (diagram on the left, the
// procedure, data and drills on the right), and a thumb-first phone bench (sticky zoomable diagram, swipeable steps,
// a bottom tab bar and a floating "Log" button for observations).
const WIDE = "(min-width: 960px)";

export const supportsPractical = (subject) => !!familyFor(subject);
export { typeFor };

/** Topic choices for the admin video manager: exactly the practicals learners see for this subject. */
export const practicalTopicsFor = (subject) => practicalTitlesFor(subject);

/** The practicals' own stylesheet, loaded the first time a hub opens. */
export function practicalsCss() {
  if (document.getElementById("practicals-css")) return;
  const link = document.createElement("link");
  link.id = "practicals-css"; link.rel = "stylesheet";
  link.href = `/css/practicals.css?v=${encodeURIComponent(state?.config?.version || "1")}`;
  document.head.append(link);
}

const buzz = (ms = 8) => { try { navigator.vibrate?.(ms); } catch { /* not supported */ } };
const read = (key, fallback) => { try { const raw = localStorage.getItem(key); return raw == null ? fallback : JSON.parse(raw); } catch { return fallback; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage may be off: the work stays usable for this visit */ } };
const MODE_NAME = { lab: ["Lab guide", "Virtual lab"], skills: ["Skills guide", "Practice bench"], study: ["Task guide", "Practice bench"] };

/** Practical hub for a subject page. Returns null only for a subject the catalogue does not know. */
export function practicalHub({ subject, profile = {}, courses = [], preferredTier = "" }) {
  const family = familyFor(subject);
  if (!family) return null;
  practicalsCss();
  const { type, safety } = FAMILIES[family];
  const vocab = VOCAB[type];
  const tiers = tiersFor(subject, profile);
  let tier = tiers.includes(preferredTier) ? preferredTier : tiers[0];
  let mode = "guide", taskIndex = 0;

  const modes = [["guide", MODE_NAME[type][0], "book"], ["bench", MODE_NAME[type][1], "sparkle"], ["observe", "Observations", "pencil"], ["data", "Data & graph", "chart"], ["drill", "Exam drill", "target"]];
  const SHORT = { guide: "Steps", bench: "Bench", observe: "Observe", data: "Data", drill: "Drill" };
  const panel = h("div", { class: "lab-panel" });
  const mq = matchMedia(WIDE);
  const onLayout = () => { if (!panel.isConnected) return mq.removeEventListener?.("change", onLayout); paint(); };
  mq.addEventListener?.("change", onLayout);
  const courseFor = () => courses.find((c) => c.track === tier) || courses.find((c) => c.track === "class") || courses[0];

  const tierSelect = h("select", { class: "input lab-select", id: `lab-tier-${subject.id}`, "aria-label": "Exam level" }, tiers.map((x) => h("option", { value: x }, `${examLabel(x)} practicals`)));
  tierSelect.value = tier;
  tierSelect.addEventListener("change", () => { tier = tierSelect.value; taskIndex = 0; buzz(); paint(); });

  // Swiping sideways on a phone moves between the four views.
  let touchStart = null;
  panel.addEventListener("touchstart", (event) => {
    if (event.touches.length !== 1 || event.target.closest("input,select,textarea,button,a,.lab-table-scroll,.lab-graph-wrap")) return;
    touchStart = [event.touches[0].clientX, event.touches[0].clientY];
  }, { passive: true });
  panel.addEventListener("touchend", (event) => {
    if (!touchStart || event.changedTouches.length !== 1) return;
    const dx = event.changedTouches[0].clientX - touchStart[0], dy = event.changedTouches[0].clientY - touchStart[1];
    touchStart = null;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
    const at = modes.findIndex(([id]) => id === mode), next = Math.max(0, Math.min(modes.length - 1, at + (dx < 0 ? 1 : -1)));
    if (next !== at) { mode = modes[next][0]; buzz(); paint(); }
  }, { passive: true });

  const saveOffline = h("button", { class: "btn ghost small", type: "button", onclick: async (event) => {
    const button = event.currentTarget; button.disabled = true;
    try {
      const payload = { version: 2, subject: { id: subject.id, name: subject.name }, family, type, tier, labs: specsFor(family, tier), savedAt: new Date().toISOString() };
      localStorage.setItem(`simrah-practicals:${subject.id}:${tier}`, JSON.stringify(payload));
      if ("caches" in window) {
        const cache = await caches.open("lwm-data-v1");
        await cache.put(`/simrah-offline/practicals/${encodeURIComponent(subject.id)}/${tier}`, new Response(JSON.stringify(payload), { headers: { "content-type": "application/json" } }));
        const school = await fetch(`/api/school/subjects/${encodeURIComponent(subject.id)}`, { credentials: "same-origin" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        if (school) await cache.put(`/api/school/subjects/${encodeURIComponent(subject.id)}`, new Response(JSON.stringify(school), { headers: { "content-type": "application/json" } }));
      }
      const course = courseFor();
      if (course?.id) { const { saveBundle } = await import("../offline.js"); await saveBundle(course.id); }
      toast("Practical guide and data tools saved for offline study on this device.");
    } catch (error) { toast(error.message || "Couldn't save this practical pack offline."); }
    finally { button.disabled = false; }
  } }, icon("download"), "Save offline");

  function goTo(id) { mode = id; buzz(); paint(); }

  function paint() {
    const specs = specsFor(family, tier);
    taskIndex = Math.min(taskIndex, specs.length - 1);
    const spec = specs[taskIndex];
    const tabs = h("div", { class: "lab-tabs", role: "tablist", "aria-label": "Practical views" }, modes.map(([id, text, ic]) => h("button", {
      type: "button", class: `lab-tab${mode === id ? " on" : ""}`, role: "tab", id: `lab-tab-${id}`, "aria-selected": String(mode === id), "aria-controls": "lab-view", tabindex: mode === id ? "0" : "-1",
      onclick: () => goTo(id),
      onkeydown: (event) => {
        const at = modes.findIndex(([m]) => m === id), step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
        if (!step) return;
        event.preventDefault(); mode = modes[(at + step + modes.length) % modes.length][0]; paint(); panel.querySelector(`#lab-tab-${mode}`)?.focus();
      },
    }, icon(ic), h("span", null, text))));

    const taskSelect = h("select", { class: "input lab-select", "aria-label": "Choose a practical" }, specs.map((item, i) => h("option", { value: i, selected: taskIndex === i }, item.title)));
    taskSelect.addEventListener("change", () => { taskIndex = Number(taskSelect.value) || 0; paint(); });

    const wide = mq.matches;
    const view = mode === "guide" ? guideView(spec, { wide }) : mode === "bench" ? benchView(spec) : mode === "observe" ? observeView(spec) : mode === "data" ? dataView(spec) : drillView(spec);
    const course = courseFor();
    const ask = course?.id
      ? h("a", { class: "btn soft", href: `/pack/${course.id}/tutor?q=${encodeURIComponent(`Explain the ${spec.title} practical for ${examLabel(tier)}. Teach me the ${vocab.apparatus.toLowerCase()}, method, expected observations, calculations, and common sources of error in simple steps.`)}`, "data-link": "" }, icon("chat"), "Ask Simrah about this practical")
      : h("p", { class: "tiny muted" }, "Open or start your subject course to ask its tutor about this practical. The tutor uses your current plan and AI allowance.");
    const past = course?.id ? h("div", { class: "lab-past" }, h("a", { class: "btn ghost", href: `/pack/${course.id}/past?hint=${encodeURIComponent(`${examLabel(tier)} ${subject.name} practical and alternative-to-practical past questions`)}`, "data-link": "" }, icon("paper"), `Past ${examLabel(tier)} practical questions`), h("small", { class: "muted" }, "Past-paper bank: researched sets have up to 24 questions; add more by year, paper or syllabus topic.")) : null;

    const top = h("header", { class: "lab-topline" }, h("div", { class: "grow" }, h("p", { class: "eyebrow dark" }, vocab.eyebrow), h("h3", null, `${subject.name} practicals`), h("p", { class: "small muted" }, SUBHEADING[type][tier])), h("span", { class: "lab-topline-icon" }, icon("flask")));
    const pickers = h("div", { class: "lab-pickers" }, h("label", { class: "field" }, h("span", null, "Exam pathway"), tierSelect), h("label", { class: "field" }, h("span", null, `Practical (${specs.length} for ${examLabel(tier)})`), taskSelect), saveOffline);
    const tabPanel = h("div", { class: "lab-active-panel", id: "lab-view", role: "tabpanel", "aria-labelledby": `lab-tab-${mode}` }, view);
    const done = read(`simrah-practical-progress:${subject.id}:${tier}:${spec.title}`, []).length;
    let bench;
    if (wide) {
      bench = h("div", { class: "lab-wb" },
        h("aside", { class: "lab-wb-left" }, diagramViewer(spec, subject),
          h("section", { class: "lab-inset" }, h("h5", null, vocab.apparatus), h("div", { class: "lab-chips" }, spec.apparatus.map((x) => h("span", { class: "lab-chip" }, x)))),
          h("div", { class: "lab-wb-progress" }, h("b", null, `${done} of ${spec.steps.length} steps done`), h("div", { class: "lab-progress-meter" }, h("span", { style: { width: `${(done / Math.max(1, spec.steps.length)) * 100}%` } }))),
          h("details", { class: "lab-safety" }, h("summary", null, icon("shield"), "Safety"), h("p", null, safety))),
        h("div", { class: "lab-wb-right" }, tabs, tabPanel));
    } else {
      // Phones: the diagram stays at the top (fold it away to read), tabs sit at the bottom under the thumb.
      const fold = h("details", { class: "lab-mob-diagram", open: read("simrah-lab-diagram-open", true) }, h("summary", null, icon("image"), h("span", null, "Diagram"), h("small", null, spec.title)), diagramViewer(spec, subject, { compact: true }));
      fold.addEventListener("toggle", () => write("simrah-lab-diagram-open", fold.open));
      const bottom = h("nav", { class: "lab-mob-tabs", role: "tablist", "aria-label": "Practical views" }, modes.map(([id, , ic]) => h("button", { type: "button", role: "tab", class: mode === id ? "on" : "", "aria-selected": String(mode === id), onclick: () => { goTo(id); panel.scrollIntoView({ block: "start", behavior: "smooth" }); } }, icon(ic), h("span", null, SHORT[id]))));
      const fab = h("button", { type: "button", class: "lab-fab", "aria-label": "Log an observation", onclick: () => { if (mode !== "observe") goTo("observe"); setTimeout(() => panel.querySelector(".lab-obs-box textarea")?.focus(), 80); } }, icon("pencil"), h("span", null, "Log"));
      bench = h("div", { class: "lab-mob" }, fold, tabPanel, mode === "observe" ? null : fab, bottom);
    }
    panel.classList.toggle("lab-wide", wide);
    panel.replaceChildren(top, pickers, bench,
      videoShelf("school", subject.id, { title: `Video for ${spec.title}`, topic: spec.title }),
      h("div", { class: "lab-assistant" }, h("span", { class: "lab-assistant-icon" }, icon("sparkle")), h("div", { class: "grow" }, h("b", null, "Simrah AI Lab Assistant"), h("small", null, "Guided help through your existing subject tutor")), ask),
      past,
      h("p", { class: "lab-offline-note" }, icon("wifioff"), "Guides, sample tables, drills and saved data work offline. This hub is a learning simulation: carry out physical work only with a teacher and the right equipment."));
  }

  // ---------- Guide ----------
  function guideView(spec, { wide = true } = {}) {
    const progressKey = `simrah-practical-progress:${subject.id}:${tier}:${spec.title}`;
    const completed = new Set(read(progressKey, []));
    const progressText = h("span", { class: "small muted", "aria-live": "polite" });
    const meter = h("div", { class: "lab-progress-meter", role: "progressbar", "aria-label": "Procedure progress", "aria-valuemin": "0", "aria-valuemax": String(spec.steps.length) }, h("span"));
    const refresh = () => {
      progressText.textContent = `${completed.size} of ${spec.steps.length} steps complete`;
      meter.setAttribute("aria-valuenow", String(completed.size));
      meter.firstElementChild.style.width = `${(completed.size / Math.max(spec.steps.length, 1)) * 100}%`;
      write(progressKey, [...completed]);
      const side = panel.querySelector(".lab-wb-progress");
      if (side) { side.firstChild.textContent = `${completed.size} of ${spec.steps.length} steps done`; side.querySelector("span").style.width = meter.firstElementChild.style.width; }
      if (completed.size === spec.steps.length && spec.steps.length) noteCompleted(subject, tier, spec);
    };
    const checklist = wide ? null : stepCarousel(spec.steps, completed, refresh);
    if (!wide) { refresh(); return guideBody(spec, { checklist, progressText, meter, wide }); }
    const list = h("ol", { class: "lab-steps" }, spec.steps.map((text, i) => {
      const box = h("input", { type: "checkbox", checked: completed.has(i), "aria-label": `Mark step ${i + 1} complete` });
      box.addEventListener("change", () => { box.checked ? completed.add(i) : completed.delete(i); refresh(); buzz(6); });
      return h("li", { class: "lab-step-card" }, h("span", { class: "lab-step-no" }, String(i + 1)), h("div", { class: "lab-step-body" }, h("p", null, text), stepIllustration(text), h("label", { class: "lab-step-done" }, box, "Done")));
    }));
    refresh();
    return guideBody(spec, { checklist: list, progressText, meter, wide });
  }

  /** The guide's content; the diagram lives in the workbench viewer now (desktop: left pane, phone: top fold). */
  function guideBody(spec, { checklist, progressText, meter }) {
    const table = h("table", { class: "lab-table" },
      h("thead", null, h("tr", null, ["#", ...spec.columns].map((x) => h("th", { scope: "col" }, x)))),
      h("tbody", null, spec.rows.map((row, i) => h("tr", null, h("td", null, String(i + 1)), row.map((cell) => h("td", null, String(cell)))))));

    return h("div", { class: "lab-content" },
      h("div", { class: "lab-section-head" }, h("span", { class: "lab-badge" }, `${examLabel(tier)} PRACTICAL`), h("h4", null, spec.title)),
      h("div", { class: "lab-framework-note" }, h("b", null, `${examLabel(tier)} approach`), h("p", null, FRAME[type][tier])),
      h("h5", null, vocab.apparatus),
      h("div", { class: "lab-chips" }, spec.apparatus.map((x) => h("span", { class: "lab-chip" }, x))),
      h("h5", null, vocab.procedure),
      h("div", { class: "lab-progress-row" }, h("b", null, "Progress"), progressText, meter),
      checklist,
      h("div", { class: "lab-two-col" },
        h("section", { class: "lab-inset" }, h("h5", null, vocab.table), h("div", { class: "lab-table-scroll", tabindex: "0", role: "region", "aria-label": `${vocab.table}: ${spec.title}` }, table)),
        h("section", { class: "lab-inset" }, h("h5", null, vocab.calc), h("p", { class: "lab-formula" }, spec.formula), h("ul", { class: "lab-observations" }, spec.observation.map((x) => h("li", null, x))))),
      quickCheck(spec),
      h("details", { class: "lab-safety" }, h("summary", null, icon("shield"), "Safety and common errors"), h("p", null, safety), h("p", null, h("b", null, "Watch for: "), spec.error)));
  }

  /** One multiple-choice question per practical, with the choices in a steady but not always-first order. */
  function quickCheck(spec) {
    const { q, choices, answer, why } = spec.check;
    const order = choices.map((_, i) => i);
    const turn = spec.title.length % choices.length;
    const shown = order.map((_, i) => order[(i + turn) % order.length]);
    const feedback = h("p", { class: "lab-feedback small", "aria-live": "polite" });
    const buttons = shown.map((index) => h("button", { type: "button", class: "lab-choice", onclick: (event) => {
      const right = index === answer;
      buttons.forEach((b) => { b.disabled = true; });
      event.currentTarget.classList.add(right ? "right" : "wrong");
      buttons[shown.indexOf(answer)].classList.add("right");
      feedback.className = `lab-feedback small ${right ? "good" : "bad"}`;
      feedback.textContent = `${right ? "Correct." : "Not quite."} ${why}`;
      buzz(right ? 8 : 14);
    } }, choices[index]));
    return h("section", { class: "lab-inset lab-check" }, h("h5", null, "Quick check"), h("p", { class: "lab-question" }, q), h("div", { class: "lab-choices" }, buttons), feedback);
  }

  // ---------- Observations (v2.22) ----------
  function observeView(spec) {
    const log = observationLog(`simrah-lab-obs:${subject.id}:${tier}:${spec.title}`, { title: `Observations · ${spec.title}` });
    return h("div", { class: "lab-content" },
      h("div", { class: "lab-section-head" }, h("span", { class: "lab-badge" }, "LIVE LOG · OFFLINE READY"), h("h4", null, "Observations and readings")),
      h("p", { class: "small muted" }, "Log each observation the moment you see it, with the reading and its unit. Your log stays on this device and can be exported for your practical notebook."),
      h("section", { class: "lab-inset" }, h("h5", null, "What to look for"), h("ul", { class: "lab-observations" }, spec.observation.map((x) => h("li", null, x)))),
      log,
      h("div", { class: "row wrap" }, h("button", { type: "button", class: "btn soft small", onclick: () => goTo("data") }, icon("chart"), "Put readings in Data & graph")));
  }

  // ---------- Virtual bench ----------
  function benchView(spec) {
    const required = spec.apparatus.slice(0, 6);
    const placed = new Set();
    let step = 0;
    const inventory = h("div", { class: "lab-inventory", "aria-label": `${vocab.apparatus} tray` });
    const bench = h("div", { class: "lab-bench-zone", "aria-label": "Workbench" });
    const note = h("p", { class: "small muted lab-bench-note", "aria-live": "polite" }, `Drag each item to the bench, or tap it to place it. ${required.length} to place.`);
    const begin = h("button", { class: "btn", type: "button", disabled: true }, "Begin the method");
    const procedure = h("div", { class: "lab-bench-procedure", hidden: true });

    const drawBench = () => {
      inventory.replaceChildren(...required.filter((x) => !placed.has(x)).map((x) => h("button", { class: "lab-tool", type: "button", draggable: "true", ondragstart: (event) => event.dataTransfer?.setData("text/plain", x), onclick: () => place(x) }, icon("plus"), x)));
      bench.replaceChildren(...[...placed].map((x) => h("span", { class: "lab-tool placed" }, icon("check"), x)), placed.size ? null : h("span", { class: "lab-bench-empty" }, "Drop or tap items here"));
      if (placed.size === required.length) { note.textContent = "Everything is in place. Read the safety note, then begin the method."; begin.disabled = false; }
      else note.textContent = `${placed.size} of ${required.length} placed.`;
    };
    const place = (x) => { if (placed.has(x)) return; placed.add(x); buzz(7); drawBench(); };
    bench.addEventListener("dragover", (event) => event.preventDefault());
    bench.addEventListener("drop", (event) => { event.preventDefault(); const item = event.dataTransfer?.getData("text/plain"); if (required.includes(item)) place(item); });

    const showStep = () => {
      const last = step === spec.steps.length - 1;
      procedure.replaceChildren(
        h("span", { class: "lab-badge" }, `STEP ${step + 1} OF ${spec.steps.length}`),
        h("div", { class: "lab-progress-meter", role: "progressbar", "aria-label": "Method progress", "aria-valuemin": "1", "aria-valuemax": String(spec.steps.length), "aria-valuenow": String(step + 1) }, h("span", { style: { width: `${((step + 1) / spec.steps.length) * 100}%` } })),
        stepIllustration(spec.steps[step]), h("p", { class: "lab-step-text" }, spec.steps[step]),
        h("div", { class: "row between wrap" },
          h("button", { class: "btn ghost small", type: "button", disabled: step === 0, onclick: () => { step -= 1; showStep(); } }, "Back"),
          last ? h("button", { class: "btn small", type: "button", onclick: () => goTo("data") }, icon("chart"), "Record results")
            : h("button", { class: "btn soft small", type: "button", onclick: () => { step += 1; showStep(); buzz(6); } }, "Next step", icon("next"))));
    };
    begin.addEventListener("click", () => { step = 0; procedure.hidden = false; begin.disabled = true; showStep(); procedure.scrollIntoView?.({ block: "nearest", behavior: "smooth" }); });
    drawBench();

    return h("section", { class: "lab-content lab-virtual" },
      h("div", { class: "lab-section-head" }, h("span", { class: "lab-badge" }, "GUIDED SIMULATION"), h("h4", null, spec.title)),
      h("p", { class: "small muted" }, "Set up the bench, then work through the method one step at a time. This is a learning simulation: it does not model hazards or replace supervised practical work."),
      h("div", { class: "lab-visual-aid" }, apparatusDiagram(spec.diagram, spec), h("p", { class: "tiny muted" }, "Reference illustration: place the matching items from the tray below.")),
      h("div", { class: "lab-bench-layout" }, h("section", { class: "lab-toolbox" }, h("h5", null, `${vocab.apparatus} tray`), inventory), h("section", { class: "lab-workspace" }, h("h5", null, "Workbench"), bench)),
      note, h("div", { class: "row wrap" }, begin), procedure,
      h("details", { class: "lab-safety" }, h("summary", null, icon("shield"), "Safety before you start"), h("p", null, safety), h("p", null, h("b", null, "Watch for: "), spec.error)));
  }

  // ---------- Data and graph ----------
  function dataView(spec) {
    const key = `simrah-lab:${subject.id}:${tier}:${spec.title}`;
    const saved = read(key, null);
    let rows = Array.isArray(saved) ? saved.slice(0, 20).map((r) => [r?.[0] ?? "", r?.[1] ?? ""]) : spec.chartRows.map((r) => [...r]);
    const gridEl = h("div", { class: "lab-data-grid" });
    const graph = h("div", { class: "lab-graph-wrap" });
    const stats = h("p", { class: "tiny muted lab-stats", "aria-live": "polite" });
    const update = () => {
      write(key, rows);
      const drawn = labGraph(rows, spec.xLabel, spec.yLabel, { fit: spec.fit });
      graph.replaceChildren(drawn.svg); stats.textContent = drawn.stats;
    };
    const redraw = () => {
      gridEl.replaceChildren(...rows.map((row, i) => h("div", { class: "lab-data-row" },
        h("span", { class: "lab-row-id" }, String(i + 1)),
        h("input", { class: "input", type: "number", inputmode: "decimal", step: "any", value: row[0], "aria-label": `${spec.xLabel}, row ${i + 1}`, oninput: (e) => { row[0] = e.target.value; update(); } }),
        h("input", { class: "input", type: "number", inputmode: "decimal", step: "any", value: row[1], "aria-label": `${spec.yLabel}, row ${i + 1}`, oninput: (e) => { row[1] = e.target.value; update(); } }),
        h("button", { class: "icon-btn lab-remove", type: "button", "aria-label": `Remove row ${i + 1}`, onclick: () => { rows.splice(i, 1); redraw(); } }, icon("close")))));
      update();
    };
    redraw();
    const add = h("button", { class: "btn ghost small", type: "button", onclick: () => { if (rows.length >= 20) { toast("A data sheet holds up to 20 readings."); return; } rows.push(["", ""]); redraw(); gridEl.querySelector(".lab-data-row:last-child input")?.focus(); } }, icon("plus"), "Add reading");
    const reset = h("button", { class: "btn ghost small", type: "button", onclick: () => { rows = spec.chartRows.map((r) => [...r]); redraw(); toast("Sample readings restored."); } }, icon("refresh"), "Reset to sample");
    const csv = h("button", { class: "btn soft small", type: "button", onclick: () => {
      const body = [[spec.xLabel, spec.yLabel], ...rows].map((r) => r.map((v) => `"${String(v ?? "").replaceAll('"', '""')}"`).join(",")).join("\r\n");
      const url = URL.createObjectURL(new Blob([body], { type: "text/csv;charset=utf-8" }));
      const a = h("a", { href: url, download: `${subject.id}-${tier}-practical-data.csv` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } }, icon("download"), "Export CSV");
    return h("div", { class: "lab-content lab-data" },
      h("div", { class: "lab-section-head" }, h("span", { class: "lab-badge" }, "LOCAL · OFFLINE READY"), h("h4", null, "Data sheet and graph")),
      h("p", { class: "small muted" }, `${spec.title}. Edit the sample readings or enter your own. They stay on this device, and the graph updates as you type.`),
      h("div", { class: "lab-data-labels" }, h("span", null, spec.xLabel), h("span", null, spec.yLabel), h("span")), gridEl,
      h("div", { class: "row wrap lab-data-actions" }, add, reset, csv), graph, stats,
      h("div", { class: "lab-inset" }, h("h5", null, vocab.calc), h("p", { class: "lab-formula" }, spec.formula)));
  }

  // ---------- Exam drill ----------
  function drillView(spec) {
    const tasks = spec.drill?.length ? spec.drill : drillTasks(type, tier, spec.title);
    const questions = tasks.map((prompt, i) => {
      const draftKey = `simrah-drill:${subject.id}:${tier}:${spec.title}:${i}`;
      const answer = h("textarea", { class: "input lab-written-answer", rows: 4, placeholder: "Write your answer here…", "aria-label": `Answer to question ${i + 1}` });
      const draft = read(draftKey, "");
      if (draft) answer.value = draft;
      answer.addEventListener("input", () => write(draftKey, answer.value));
      const points = markingGuide(spec, tier, i, safety);
      const guide = h("div", { class: "lab-marking", hidden: true }, h("b", null, "A good answer includes"), h("ul", null, points.map((p) => h("li", null, p))));
      const reveal = h("button", { class: "btn ghost small", type: "button", "aria-expanded": "false", onclick: () => { guide.hidden = !guide.hidden; reveal.setAttribute("aria-expanded", String(!guide.hidden)); reveal.textContent = guide.hidden ? "Show marking guide" : "Hide marking guide"; } }, "Show marking guide");
      return h("article", { class: "lab-written-question" }, h("span", { class: "lab-badge" }, `QUESTION ${i + 1} · ${examLabel(tier)}`), h("p", { class: "lab-question" }, prompt), answer, reveal, guide);
    });
    return h("div", { class: "lab-content" },
      h("div", { class: "lab-section-head" }, h("span", { class: "lab-badge" }, "WRITTEN RESPONSE"), h("h4", null, "Practical exam drill")),
      h("p", { class: "small muted" }, `Answer each question in your own words, then compare with the marking guide. Topic: ${spec.title}. Your drafts are saved on this device.`),
      h("section", { class: "lab-inset lab-visual-aid" }, h("h5", null, "Question diagram"), apparatusDiagram(spec.diagram, spec)),
      h("div", { class: "lab-written-drill" }, questions),
      h("div", { class: "lab-drill-note" }, h("b", null, "Practical focus"), h("p", null, spec.error)));
  }

  paint();
  return h("details", { class: "card practical-hub", id: "practical-hub" },
    h("summary", null, h("span", { class: "lab-summary-icon" }, icon("sparkle")), h("span", { class: "grow" }, h("b", null, "Practical Lessons"), h("small", null, `${vocab.apparatus}, procedures, ${type === "lab" ? "virtual lab" : "practice bench"}, graphing and exam drills`)), icon("next")),
    panel);
}
