// v2.22 Practical Hub workbench pieces: the real labelled diagram for a practical (from the diagram library, with
// the hub's own schematic as a fallback), an interactive viewer (zoom, pan, labels on/off, full screen), the
// observation log, and the swipeable step carousel for phones. DOM-only helpers, used by hub.js.
import { h, icon, toast } from "../ui.js";
import { apparatusDiagram, stepIllustration } from "./diagrams.js";
import { DIAGRAMS, PRACTICAL_DIAGRAM, diagramSvg, findDiagrams, openDiagram } from "../diagrams/library.js";
import { api } from "../api.js";

const read = (key, fallback) => { try { const raw = localStorage.getItem(key); return raw == null ? fallback : JSON.parse(raw); } catch { return fallback; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage off */ } };
const buzz = (ms = 8) => { try { navigator.vibrate?.(ms); } catch { /* not supported */ } };

/**
 * The library diagram for a practical, or null. v2.24 only an exact match: the practical's own drawing id maps to a
 * library diagram (titration → titration), or its title names the diagram's topic in the same subject. Otherwise the
 * practical keeps its own setup drawing (better no "real" diagram than the wrong one).
 */
export function realDiagramFor(spec, subject) {
  if (PRACTICAL_DIAGRAM[spec.diagram]) return PRACTICAL_DIAGRAM[spec.diagram];
  return findDiagrams(spec.title, { title: spec.title, subject: subject?.name || "", max: 1 })[0] || null;
}

/**
 * The diagram viewer: the real diagram when one fits (with a switch to the setup schematic), zoom buttons, pinch or
 * wheel zoom, drag to pan, labels on/off for self-testing, and full screen.
 */
export function diagramViewer(spec, subject, { compact = false } = {}) {
  const realId = realDiagramFor(spec, subject);
  let view = realId ? "real" : "setup";
  const stage = h("div", { class: "lab-dv-stage", tabindex: 0, "aria-label": "Diagram. Use plus and minus to zoom." });
  const cap = h("p", { class: "lab-dv-cap tiny muted" });
  let z = 1, x = 0, y = 0, svg = null;
  const set = () => { if (svg) svg.style.transform = `translate(${x}px, ${y}px) scale(${z})`; pct.textContent = `${Math.round(z * 100)}%`; };
  const zoomBy = (f) => { z = Math.max(1, Math.min(4, z * f)); if (z === 1) { x = 0; y = 0; } set(); };
  const draw = () => {
    svg = view === "real" ? diagramSvg(realId) : apparatusDiagram(spec.diagram, spec);
    svg.classList.add("lab-dv-svg");
    stage.replaceChildren(svg); z = 1; x = 0; y = 0; set();
    cap.textContent = view === "real" ? DIAGRAMS[realId].caption : `Setup for ${spec.title}: find each labelled item before you start.`;
    for (const b of seg.children) b.classList.toggle("on", b.dataset.v === view);
  };
  const pct = h("span", { class: "lab-dv-pct" }, "100%");
  const seg = h("div", { class: "seg lab-dv-seg" },
    realId ? h("button", { type: "button", "data-v": "real", onclick: () => { view = "real"; draw(); } }, "Diagram") : null,
    h("button", { type: "button", "data-v": "setup", onclick: () => { view = "setup"; draw(); } }, "Setup"));
  const labels = h("button", { type: "button", class: "chip", "aria-pressed": "true", onclick: () => { const on = labels.getAttribute("aria-pressed") !== "true"; labels.setAttribute("aria-pressed", String(on)); stage.classList.toggle("dg-nolabels", !on); if (!on) toast("Labels hidden: name each part, then tap a dot to check."); } }, "Labels");
  const tools = h("div", { class: "lab-dv-tools" }, seg,
    h("span", { class: "grow" }),
    h("button", { type: "button", class: "icon-btn", "aria-label": "Zoom out", onclick: () => zoomBy(1 / 1.3) }, icon("zoomout")), pct,
    h("button", { type: "button", class: "icon-btn", "aria-label": "Zoom in", onclick: () => zoomBy(1.3) }, icon("zoomin")),
    labels,
    realId ? h("button", { type: "button", class: "icon-btn", "aria-label": "Full screen", onclick: () => (view === "real" ? openDiagram(realId) : stage.requestFullscreen?.()) }, icon("expand")) : null);
  stage.addEventListener("wheel", (e) => { if (!e.ctrlKey && z === 1) return; e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });
  stage.addEventListener("keydown", (e) => { if (e.key === "+" || e.key === "=") zoomBy(1.3); if (e.key === "-") zoomBy(1 / 1.3); });
  const pts = new Map(); let pinch = 0, start = null;
  stage.addEventListener("pointerdown", (e) => { pts.set(e.pointerId, [e.clientX, e.clientY]); start = [e.clientX - x, e.clientY - y]; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  stage.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2 && pinch) { const [a, b] = [...pts.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); zoomBy(d / pinch); pinch = d; }
    else if (pts.size === 1 && z > 1 && start) { x = e.clientX - start[0]; y = e.clientY - start[1]; set(); }
  });
  const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = 0; };
  stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up); stage.addEventListener("pointerleave", up);
  stage.addEventListener("click", (e) => { if (!stage.classList.contains("dg-nolabels")) return; const dot = e.target.closest(".dg-dot"); const n = dot?.nextElementSibling; if (n?.tagName === "text") n.classList.toggle("dg-peek"); });
  draw();
  return h("section", { class: "lab-dv" + (compact ? " compact" : "") }, tools, stage, cap);
}

/** The observation log for one practical: timestamped notes and readings, kept on this device, exportable. */
export function observationLog(key, { title = "Observations", onAdd } = {}) {
  let items = read(key, []);
  const list = h("ol", { class: "lab-obs-list" });
  const input = h("textarea", { class: "input", rows: 2, maxlength: 600, placeholder: "What did you see, measure or notice? e.g. 'Colour changed from pink to colourless at 24.6 cm³'", "aria-label": "New observation" });
  const reading = h("input", { class: "input", inputmode: "decimal", placeholder: "Reading (optional)", "aria-label": "Reading" });
  const unit = h("input", { class: "input", placeholder: "Unit", "aria-label": "Unit", maxlength: 12 });
  const draw = () => list.replaceChildren(...(items.length ? items.map((o, i) => h("li", { class: "lab-obs" },
    h("div", { class: "grow" }, h("p", null, o.text), o.reading ? h("b", null, `${o.reading} ${o.unit || ""}`) : null, h("small", { class: "muted" }, new Date(o.at).toLocaleString("en-NG", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" }))),
    h("button", { type: "button", class: "icon-btn", "aria-label": `Delete observation ${i + 1}`, onclick: () => { items.splice(i, 1); write(key, items); draw(); } }, icon("trash")))) : [h("li", { class: "lab-obs-empty muted small" }, "No observations yet. Log each one as it happens, with units.")]));
  const add = () => {
    const text = input.value.trim();
    if (text.length < 3 && !reading.value.trim()) return toast("Write what you observed first.");
    items.unshift({ text: text || "Reading", reading: reading.value.trim(), unit: unit.value.trim(), at: Date.now() });
    items = items.slice(0, 80); write(key, items); input.value = ""; reading.value = ""; draw(); buzz(10); onAdd?.(items);
  };
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) add(); });
  const csv = () => {
    const body = [["Time", "Observation", "Reading", "Unit"], ...items.map((o) => [new Date(o.at).toISOString(), o.text, o.reading, o.unit])].map((r) => r.map((v) => `"${String(v ?? "").replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([body], { type: "text/csv;charset=utf-8" }));
    const a = h("a", { href: url, download: "observations.csv" }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  draw();
  const el = h("section", { class: "lab-obs-box" }, h("h5", null, title),
    input, h("div", { class: "lab-obs-row" }, reading, unit, h("button", { type: "button", class: "btn small", onclick: add }, icon("plus"), "Log")),
    list, h("div", { class: "row wrap" }, h("button", { type: "button", class: "btn ghost small", onclick: csv }, icon("download"), "Export observations")));
  el.focusInput = () => input.focus();
  return el;
}

/**
 * Steps as swipeable cards (phones): one step per screen width, scroll-snap, a "done" tick on each, and dots. The
 * `completed` Set is shared with the checklist so progress is the same in both layouts.
 */
export function stepCarousel(steps, completed, onToggle) {
  const track = h("div", { class: "lab-swipe", role: "list", tabindex: 0, "aria-label": "Procedure steps. Swipe sideways." });
  const dots = h("div", { class: "lab-swipe-dots", "aria-hidden": "true" });
  steps.forEach((text, i) => {
    const box = h("input", { type: "checkbox", checked: completed.has(i), "aria-label": `Step ${i + 1} done` });
    box.addEventListener("change", () => { box.checked ? completed.add(i) : completed.delete(i); onToggle?.(); paintDots(); buzz(6); if (box.checked && i < steps.length - 1) setTimeout(() => track.children[i + 1]?.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" }), 240); });
    track.append(h("article", { class: "lab-swipe-card", role: "listitem" },
      h("span", { class: "lab-badge" }, `STEP ${i + 1} OF ${steps.length}`), stepIllustration(text), h("p", { class: "lab-step-text" }, text),
      h("label", { class: "lab-step-done big" }, box, "Done")));
    dots.append(h("i"));
  });
  const paintDots = () => [...dots.children].forEach((d, i) => d.classList.toggle("done", completed.has(i)));
  const io = "IntersectionObserver" in window ? new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { const i = [...track.children].indexOf(e.target); [...dots.children].forEach((d, k) => d.classList.toggle("now", k === i)); } }, { root: track, threshold: 0.6 }) : null;
  for (const c of track.children) io?.observe(c);
  paintDots();
  return h("div", { class: "lab-swipe-wrap" }, track, dots);
}

/** Tells the administrators (once per practical per person) that a practical was completed. */
export function noteCompleted(subject, tier, spec) {
  const key = `simrah-practical-done:${subject.id}:${tier}:${spec.title}`;
  if (read(key, false)) return;
  write(key, Date.now());
  toast("Practical complete. Well done! Record your results in Data & graph.");
  api.post("/api/events", { kind: "practical.complete", detail: { id: `${subject.id}:${tier}`, title: spec.title, subject: subject.name, exam: tier } }, { noOffline: true }).catch(() => {});
}
