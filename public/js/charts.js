// Small, dependency-free charts for the insights screens. One series each, so one colour (--series-1);
// values and labels are always in text colours; every chart has a hover/focus read-out and a table view.
import { h } from "./ui.js";

const NS = "http://www.w3.org/2000/svg";
const svg = (tag, attrs = {}) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};

/* One tooltip for the whole page: the value leads, the label follows. */
let tip = null;
function showTip(target, value, label) {
  tip ??= document.body.appendChild(h("div", { class: "viz-tip", role: "tooltip", hidden: true }));
  tip.replaceChildren(h("b", null, value), h("span", null, label)); // textContent via h(): labels are data, never HTML
  tip.hidden = false;
  const r = target.getBoundingClientRect();
  const w = tip.offsetWidth;
  tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
  tip.style.top = Math.max(8, r.top - tip.offsetHeight - 8) + "px";
}
const hideTip = () => tip && (tip.hidden = true);
function hover(el, value, label) {
  el.tabIndex = 0;
  el.setAttribute("aria-label", `${label}: ${value}`);
  const on = () => showTip(el, value, label);
  el.addEventListener("pointerenter", on);
  el.addEventListener("focus", on);
  el.addEventListener("pointerleave", hideTip);
  el.addEventListener("blur", hideTip);
  return el;
}
addEventListener("scroll", hideTip, { passive: true });

/** Clean axis maximum: 1, 2, 5 × a power of ten. */
function niceMax(v) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 5, 10].map((m) => m * p).find((m) => m >= v);
}

/** The table twin of a chart, behind a "View as table" toggle. */
function tableView(head, rows) {
  return h("details", { class: "viz-table" }, h("summary", null, "View as table"),
    h("table", { class: "table" }, h("thead", null, h("tr", null, head.map((c) => h("th", null, c)))), h("tbody", null, rows.map((r) => h("tr", null, r.map((c) => h("td", null, c)))))));
}

/** Chart card: a title that says what is plotted, the plot, and its table view. */
export function figure(title, subtitle, plot, table) {
  return h("figure", { class: "viz card" }, h("figcaption", null, h("b", null, title), subtitle ? h("small", null, subtitle) : null), plot, table);
}

/** Thin columns from a single baseline. rows: [{ label, value, long }] — `fmt` turns a value into words. */
export function columns(title, subtitle, rows, { fmt = String, unit = "", ceil = niceMax, period = "Week" } = {}) {
  const max = ceil(Math.max(...rows.map((r) => r.value)));
  const last = rows.length - 1;
  const plot = h("div", { class: "viz-plot" },
    h("div", { class: "viz-grid", "aria-hidden": "true" }, [max, max / 2, 0].map((t) => h("i", { style: { bottom: (t / max) * 100 + "%" } }, h("span", null, fmt(t))))),
    h("div", { class: "viz-cols" }, rows.map((r, i) =>
      hover(h("div", { class: "viz-col" },
        // Only the latest column is labelled; the axis, the tooltip and the table carry the rest.
        i === last && r.value ? h("span", { class: "viz-val", style: { bottom: `calc(${(r.value / max) * 100}% + 4px)` } }, fmt(r.value)) : null,
        h("i", { class: "viz-bar", style: { height: (r.value / max) * 100 + "%" } })), fmt(r.value), r.long || r.label))),
    h("div", { class: "viz-x", "aria-hidden": "true" }, rows.map((r) => h("span", null, r.label))));
  return figure(title, subtitle, plot, tableView([period, unit || title], rows.map((r) => [r.long || r.label, fmt(r.value)])));
}

/** A single line on a 0–100% scale. rows: [{ label, value|null, long, note }] — null leaves a gap. */
export function percentLine(title, subtitle, rows) {
  const n = rows.length;
  const x = (i) => ((i + 0.5) / n) * 100;
  const pts = rows.map((r, i) => (r.value == null ? null : [x(i), 100 - r.value]));
  // Break the line where there is no data rather than drawing through it.
  const runs = [];
  let cur = [];
  for (const p of pts) { if (p) cur.push(p); else if (cur.length) { runs.push(cur); cur = []; } }
  if (cur.length) runs.push(cur);
  const line = svg("svg", { viewBox: "0 0 100 100", preserveAspectRatio: "none", class: "viz-line", "aria-hidden": "true" });
  for (const run of runs) if (run.length > 1) line.append(svg("polyline", { points: run.map((p) => p.join(",")).join(" "), fill: "none" }));
  let lastIdx = -1;
  rows.forEach((r, i) => { if (r.value != null) lastIdx = i; });
  const plot = h("div", { class: "viz-plot" },
    h("div", { class: "viz-grid", "aria-hidden": "true" }, [100, 50, 0].map((t) => h("i", { style: { bottom: t + "%" } }, h("span", null, t + "%")))),
    h("div", { class: "viz-cols line" }, line,
      rows.map((r, i) => {
        // The whole column is the hit area, so the pointer only has to be near the point.
        const col = h("div", { class: "viz-col" }, r.value == null ? null : [
          h("i", { class: "viz-dot", style: { bottom: r.value + "%" } }),
          i === lastIdx ? h("span", { class: "viz-val", style: { bottom: `calc(${r.value}% + 10px)` } }, r.value + "%") : null,
        ]);
        return hover(col, r.value == null ? "No answers" : `${r.value}%`, `${r.long || r.label}${r.note ? " · " + r.note : ""}`);
      })),
    h("div", { class: "viz-x", "aria-hidden": "true" }, rows.map((r) => h("span", null, r.label))));
  return figure(title, subtitle, plot, tableView(["Week", "Accuracy", "Answered"], rows.map((r) => [r.long || r.label, r.value == null ? "–" : r.value + "%", r.note || "0"])));
}

/** Horizontal meters with the value at the tip. rows: [{ label, value (0–100)|null, note }]. */
export function meters(title, subtitle, rows) {
  const plot = h("div", { class: "viz-meters" }, rows.map((r) =>
    hover(h("div", { class: "viz-meter" },
      h("span", { class: "vm-label" }, r.label),
      h("span", { class: "vm-track" }, r.value == null ? null : h("i", { style: { width: r.value + "%" } })),
      h("b", { class: "vm-val" }, r.value == null ? "–" : r.value + "%")), r.value == null ? "No answers yet" : r.value + "%", `${r.label}${r.note ? " · " + r.note : ""}`)));
  return figure(title, subtitle, plot, tableView(["", "Accuracy", "Answered"], rows.map((r) => [r.label, r.value == null ? "–" : r.value + "%", r.note || ""])));
}

/** A headline number: label, value, and an optional line of context underneath. */
export function stat(label, value, note, { tone = "", onclick = null } = {}) {
  // v1.33: a tile with onclick is a button (administrators tap a number to see who is behind it).
  return h(onclick ? "button" : "div", { class: "stat-tile " + tone + (onclick ? " tap" : ""), ...(onclick ? { type: "button", onclick, "aria-label": `${label}: ${value}. See who` } : {}) },
    h("span", { class: "st-label" }, label), h("b", { class: "st-value" }, value), note ? h("small", { class: "st-note" }, note) : null,
    onclick ? h("small", { class: "st-who" }, "See who ›") : null);
}

/** A clean top of the axis for minutes: 10 min at least, then round quarter-hours and hours. */
export const minutesCeil = (v) => [10, 20, 30, 60, 90, 120, 180, 240, 360, 480, 600, 720, 960, 1200, 1800, 2400].find((m) => m >= v) || Math.ceil(v / 600) * 600;
export const fmtMinutes = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? " " + Math.round(m % 60) + "m" : ""}` : `${Math.round(m)}m`);
