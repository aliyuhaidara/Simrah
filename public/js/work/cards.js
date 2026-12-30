// v2.59 Simrah Work: what the person sees while Simrah works, and after. Built after reviewing how ChatGPT shows its agent and
// task work: while it runs there is one live panel (a progress bar, and one step per task with a spinner, a tick or a cross),
// and when it finishes the panel folds into a single quiet line ("Worked for 3s · 3 tasks · no AI used") that opens to show
// the steps again. The answer and any files made (Excel, Word, PowerPoint) come below it.
import { keptScene } from "../scenes.js";

export const VIA = { tool: ["bolt", "Tool"], plugin: ["puzzle", "Plugin"], starter: ["bolt", "Starter"], free: ["globe", "Free source"], ai: ["sparkle", "AI"] };
const STATE = { waiting: "Waiting", later: "Waiting for a connection", running: "Working…", done: "Done", error: "Couldn't do this one" };
const FILE = { sheet: "Excel", doc: "Word", deck: "PowerPoint" };

/** "under a second", "3s", "1m 05s" */
export function elapsed(ms) {
  const s = Math.round((ms || 0) / 1000);
  if (!ms || ms < 1000) return "under a second";
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
}

/** The plain-words line under the task list. */
export function workSummary(stats) {
  if (!stats) return "";
  const free = (stats.tool || 0) + (stats.plugin || 0) + (stats.free || 0), ai = stats.aiCalls || 0;
  const bits = [`${stats.tasks} task${stats.tasks === 1 ? "" : "s"}`];
  if (free) bits.push(`${free} without the AI`);
  bits.push(ai ? `${ai} AI request${ai === 1 ? "" : "s"}` : "no AI used");
  if (stats.saved > 0) bits.push(`about ${stats.saved} AI request${stats.saved === 1 ? "" : "s"} saved`);
  return bits.join(" · ");
}

/** @param m the assistant message ({ work: { tasks, stats, unrestricted } }); h, icon from ui.js */
export function workStrip(m, { h, icon }) {
  const w = m?.work; if (!w?.tasks?.length) return null;
  const tasks = w.tasks, finished = !!w.stats, files = tasks.some((t) => t.files?.length);
  if (finished && tasks.length === 1 && tasks[0].status === "done" && !files && !w.unrestricted && !w.steps?.length) return h("small", { class: "wk-one" }, icon(VIA[tasks[0].via]?.[0] || "bolt"), ` ${VIA[tasks[0].via]?.[1] || "AI"}${w.stats.aiCalls ? "" : " · no AI used"}`);
  const nDone = tasks.filter((t) => t.status === "done" || t.status === "error").length;
  const row = (t) => h("li", { class: `wk-task wk-${t.status || "waiting"}`, title: t.error || STATE[t.status] || "" },
    h("span", { class: "wk-mark", "aria-hidden": "true" }, t.status === "done" ? icon("check") : t.status === "error" ? icon("close") : t.status === "later" ? icon("clock") : t.status === "running" ? h("i", { class: "wk-spin" }) : h("i", { class: "wk-dot" })),
    h("span", { class: "wk-body" }, h("b", null, t.label), t.status === "error" ? h("small", { class: "wk-err" }, t.error) : t.summary && t.status === "done" ? h("small", null, t.summary) : h("small", null, t.status === "running" && t.file ? `Building your ${FILE[t.file] || "file"}…` : STATE[t.status] || "")),
    t.status === "done" || t.status === "running" ? h("span", { class: `wk-via via-${t.via}` }, icon(VIA[t.via]?.[0] || "bolt"), VIA[t.via]?.[1] || "") : null);
  const list = h("ul", { class: "wk-list" }, tasks.map(row));
  const steps = w.steps?.length ? h("ol", { class: "wk-steps", "aria-live": "polite" }, w.steps.slice(finished ? -30 : -6).map((s) => h("li", null, s))) : null;
  if (!finished) {
    const bar = h("i", { class: "wk-fill" }); bar.style.width = `${Math.max(6, Math.round((nDone / tasks.length) * 100))}%`;
    return h("div", { class: "wk wk-live", role: "group", "aria-label": "Simrah is working" },
      keptScene(tasks.some((t) => t.status === "running" && t.file) ? "writing" : tasks.some((t) => t.status === "running" && /data|sheet|chart|analys/i.test(`${t.tool || ""} ${t.via || ""} ${t.label}`)) ? "analysing" : "processing", { cls: "wk-scene", size: 220 }),
      h("div", { class: "wk-head" }, h("i", { class: "wk-spin" }), h("b", null, tasks.length === 1 ? "Working on it" : `Working · ${nDone} of ${tasks.length} done`)),
      h("div", { class: "wk-bar", "aria-hidden": "true" }, bar), list, steps);
  }
  const failed = tasks.filter((t) => t.status === "error" || t.status === "later").length;
  return h("details", { class: "wk wk-fin", ...(failed ? { open: "" } : {}) },
    h("summary", null, h("span", { class: "wk-sicon" }, icon(failed === tasks.length ? "close" : "check")), h("span", { class: "wk-stext" }, h("b", null, `Worked for ${elapsed(w.stats.ms)}`), h("small", null, workSummary(w.stats), w.unrestricted ? h("span", { class: "wk-unr" }, "Unrestricted") : null)), h("span", { class: "wk-chev", "aria-hidden": "true" })),
    list, steps);
}
