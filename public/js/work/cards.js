// v4.0 Simrah Work: Work is its own room inside the chat, not another list in the conversation. While she works there is
// one themed workspace (its own band, a progress rail, a card per job, a live step ticker); when it finishes the workspace
// folds into a quiet summary line ("Worked for 3s · 3 tasks · no AI used") that opens to show the cards again. The answer
// and any files made (Excel, Word, PowerPoint) come below it. Styled in work.css (.wenv), on the app's own theme tokens.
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

/** The plain-words line under the task cards. */
export function workSummary(stats) {
  if (!stats) return "";
  const free = (stats.tool || 0) + (stats.plugin || 0) + (stats.free || 0), ai = stats.aiCalls || 0;
  const bits = [`${stats.tasks} task${stats.tasks === 1 ? "" : "s"}`];
  if (free) bits.push(`${free} without the AI`);
  bits.push(ai ? `${ai} AI request${ai === 1 ? "" : "s"}` : "no AI used");
  if (stats.saved > 0) bits.push(`about ${stats.saved} AI request${stats.saved === 1 ? "" : "s"} saved`);
  return bits.join(" · ");
}

/** @param m the assistant message ({ work: { tasks, stats, unrestricted, steps } }); h, icon from ui.js */
export function workStrip(m, { h, icon }) {
  const w = m?.work; if (!w?.tasks?.length) return null;
  const tasks = w.tasks, finished = !!w.stats, files = tasks.some((t) => t.files?.length);
  if (finished && tasks.length === 1 && tasks[0].status === "done" && !files && !w.unrestricted && !w.steps?.length) return h("small", { class: "wk-one" }, icon(VIA[tasks[0].via]?.[0] || "bolt"), ` ${VIA[tasks[0].via]?.[1] || "AI"}${w.stats.aiCalls ? "" : " · no AI used"}`);
  const nDone = tasks.filter((t) => t.status === "done" || t.status === "error").length;
  const dot = (t) => t.status === "done" ? icon("check") : t.status === "error" ? icon("close") : t.status === "later" ? icon("clock") : t.status === "running" ? h("i", { class: "wk-spin" }) : h("i", { class: "wk-dot" });
  // one card per job: its state at a glance, what route ran it, and its result or current word
  const card = (t) => h("article", { class: `wenv-card wk-${t.status || "waiting"}`, title: t.error || STATE[t.status] || "" },
    h("span", { class: "wk-mark", "aria-hidden": "true" }, dot(t)),
    h("span", { class: "wk-body" }, h("b", null, t.label), t.status === "error" ? h("small", { class: "wk-err" }, t.error) : t.summary && t.status === "done" ? h("small", null, t.summary) : h("small", null, t.status === "running" && t.file ? `Building your ${FILE[t.file] || "file"}…` : STATE[t.status] || "")),
    t.status === "done" || t.status === "running" ? h("span", { class: `wk-via via-${t.via}` }, icon(VIA[t.via]?.[0] || "bolt"), VIA[t.via]?.[1] || "") : null);
  const grid = h("div", { class: "wenv-grid" }, tasks.map(card));
  const steps = w.steps?.length ? h("ol", { class: "wk-steps", "aria-live": "polite" }, w.steps.slice(finished ? -30 : -6).map((s) => h("li", null, s))) : null;
  if (!finished) {
    const bar = h("i", { class: "wk-fill" }); bar.style.width = `${Math.max(6, Math.round((nDone / tasks.length) * 100))}%`;
    return h("section", { class: "wk wk-live wenv wenv-live", role: "group", "aria-label": "Simrah is working" },
      keptScene(tasks.some((t) => t.status === "running" && t.file) ? "writing" : tasks.some((t) => t.status === "running" && /data|sheet|chart|analys/i.test(`${t.tool || ""} ${t.via || ""} ${t.label}`)) ? "analysing" : "processing", { cls: "wk-scene", size: 220 }),
      h("header", { class: "wenv-head" }, h("span", { class: "wenv-eyebrow" }, "Work"), h("b", { class: "wenv-status" }, tasks.length === 1 ? "Working on it" : `${nDone} of ${tasks.length} done`), h("i", { class: "wk-spin", "aria-hidden": "true" })),
      h("div", { class: "wk-bar", "aria-hidden": "true" }, bar), grid, steps);
  }
  const failed = tasks.filter((t) => t.status === "error" || t.status === "later").length;
  return h("details", { class: "wk wk-fin wenv wenv-fin", ...(failed ? { open: "" } : {}) },
    h("summary", null, h("span", { class: "wenv-eyebrow" }, "Work"), h("span", { class: "wk-sicon" }, icon(failed === tasks.length ? "close" : "check")), h("span", { class: "wk-stext" }, h("b", null, `Worked for ${elapsed(w.stats.ms)}`), h("small", null, workSummary(w.stats), w.unrestricted ? h("span", { class: "wk-unr" }, "Unrestricted") : null)), h("span", { class: "wk-chev", "aria-hidden": "true" })),
    grid, steps);
}