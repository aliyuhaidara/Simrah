// v3.6 One chat. There is no Chat/Work choice: when a message holds several jobs, Simrah sees it and does them side by side
// (on the server with a connection, on the phone without one). This file holds the three parts the chat needs for that:
// the note above the message box, the list for writing jobs one by one, and doing them on the phone.
import { severalJobs } from "../work/planner.js";
import { ownDocument, saveDocument } from "../docs/drafted.js";
import { moreMath, rewrite } from "./local.js";
import { localFact } from "./facts.js";
import { offlineAnswer } from "./offline.js";
import { queueJobs } from "./pending.js"; // v4.0 jobs that waited offline are kept and sent when the connection is back
import * as Mind from "../mind/notes.js";

export { severalJobs };

/** The note over the message box: "3 jobs, side by side". The cross asks for one answer instead. */
export function jobsNote({ h, icon, input }) {
  let one = false, shown = 0; const text = h("span"), el = h("div", { class: "ch-jobs", role: "status", hidden: true }, icon("layers"), text,
    h("button", { type: "button", onclick: () => { one = true; el.hidden = true; input.focus(); } }, "Answer as one"));
  return { el, single: () => one,
    draw(on) { const t = input.value; if (!t.trim()) one = false; const n = on && !one && t.length > 12 ? severalJobs(t).length : 0; if (n !== shown) { shown = n; if (n) text.textContent = `${n} jobs found. Simrah does them side by side.`; } el.hidden = !n; },
    clear() { one = false; shown = 0; el.hidden = true; } };
}

const EXAMPLES = ["Write a letter to my landlord about the roof", "What is 7.5% of 240,000?", "Make 6 slides on malaria prevention", "Translate \u201cgood morning\u201d into Yoruba"];
/** A list to write jobs in, one on each line. `send(text)` gets them as a numbered list. */
export function jobSheet({ h, icon, sheet, start = "", send }) {
  return sheet("Several jobs at once", (close) => {
    const list = h("ol", { class: "jb-list" }), go = h("button", { class: "btn big jb-go", type: "button", disabled: true }, icon("send"), h("span", null, "Start"));
    const words = () => [...list.querySelectorAll("textarea")].map((x) => x.value.trim()).filter(Boolean);
    const count = () => { const n = words().length; go.disabled = !n; go.querySelector("span").textContent = n > 1 ? `Start ${n} jobs` : "Start"; };
    const row = (value = "", focus = false) => {
      const box = h("textarea", { class: "jb-text", rows: 1, maxlength: 700, dir: "auto", placeholder: EXAMPLES[list.children.length % EXAMPLES.length], "aria-label": "Job" }, value);
      const fit = () => { box.style.setProperty("height", "auto"); box.style.setProperty("height", `${box.scrollHeight}px`); };
      const li = h("li", { class: "jb-row" }, box, h("button", { type: "button", class: "jb-x", "aria-label": "Remove this job", onclick: () => { if (list.children.length > 1) li.remove(); else box.value = ""; count(); } }, icon("close")));
      box.addEventListener("input", () => { fit(); count(); });
      box.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); const next = li.nextElementSibling?.querySelector("textarea"); if (next) next.focus(); else if (box.value.trim() && list.children.length < 20) row("", true); } });
      list.append(li); requestAnimationFrame(() => { fit(); if (focus) box.focus(); });
    };
    const first = severalJobs(start).map((t) => t.text); (first.length ? first : [start.trim(), "", ""]).forEach((t) => row(t)); count();
    go.addEventListener("click", () => { const w = words(); close(); send(w.length > 1 ? w.map((t, i) => `${i + 1}. ${t.replace(/\n+/g, " ")}`).join("\n") : w[0]); });
    return h("div", { class: "jb" }, h("p", { class: "muted" }, "Write one job on each line. Simrah starts them together, uses her own tools first, and shows each one as it finishes."), list,
      h("button", { type: "button", class: "jb-add", onclick: () => { if (list.children.length < 20) row("", true); } }, icon("plus"), "Add another job"), go);
  }, { cls: "ch-sheet" });
}

/** One job on the phone, with no connection. Returns { md, office } or null when it needs the AI. */
async function onPhone(text, { user, pack }) {
  const od = await ownDocument(text, { user, own: true, bills: true }).catch(() => null);
  if (od) { const s = await saveDocument(od); return { md: s.content, office: s.office || null }; }
  const f = localFact(text); if (f) return { md: f.md };
  const a = await Mind.own(text, { pack, relaxed: true }).catch(() => null); if (a && a.how !== "near") return { md: a.md };
  const m = moreMath(text); if (m) return { md: m };
  try { const W = await import("./when.js"); if (W.mayBeWhen(text)) { const w = await W.whenAnswer(text); if (w && !w.ics) return { md: w.md }; } } catch { /* the next way */ }
  try { const S = await import("./mathsolve.js"); if (S.looksMath(text)) { const r = await S.solveMath(text); if (r) return { md: r.md }; } } catch { /* the next way */ }
  const r = rewrite(text); if (r) return { md: r.md };
  const o = offlineAnswer(text, pack); return o ? { md: o.md } : null;
}

/**
 * Several jobs with no connection: each one the phone can do is done now, and the rest are listed so that they can be sent
 * later with one tap. `show(work)` draws the progress. Returns what to put in the answer, or null when none could be done.
 */
export async function phoneJobs(jobs, { user, pack, show = () => {} }) {
  const t0 = Date.now(), tasks = jobs.map((t) => ({ id: t.id, label: t.label, via: "tool", status: "waiting", summary: "", error: "" })), parts = [], offices = [], left = [];
  for (const [i, t] of jobs.entries()) {
    const k = tasks[i]; k.status = "running"; show({ tasks, stats: null });
    const r = t.after ? null : await onPhone(t.text, { user, pack }).catch(() => null);
    if (r) { k.status = "done"; k.summary = r.md.replace(/[#*_`>]/g, "").trim().split("\n")[0].slice(0, 90); if (r.office) offices.push(r.office); parts.push(`### ${i + 1}. ${t.label}\n\n${r.md}`); }
    else { k.status = "later"; k.summary = "Waiting for a connection"; left.push(t); }
  }
  if (!parts.length) return null;
  // v4.0 the waiting jobs are kept in the outbox and sent by themselves when the internet is back; only what the
  // phone could not keep (no storage) falls back to tap-to-send chips.
  const queued = await queueJobs(left.map((t) => ({ text: t.text, label: t.label })));
  const unsent = left.filter((t) => !queued.includes(t.text));
  const n = tasks.length - left.length;
  const note = left.length
    ? queued.length === left.length
      ? `${left.length === 1 ? "One job needs" : `${left.length} jobs need`} a connection. ${queued.length === 1 ? "It is" : "They are"} saved now and will go to me on their own when you are back online — Me → My data and offline shows what is waiting.`
      : `${unsent.length === 1 ? "One job needs" : `${unsent.length} jobs need`} a connection. Tap below to send ${unsent.length === 1 ? "it" : "them"} when you are online.`
    : "";
  return { content: `${parts.join("\n\n")}${left.length ? `\n\n### Still to do\n\n${note}` : ""}`,
    work: { tasks, stats: { tasks: tasks.length, tool: n, plugin: 0, free: 0, ai: 0, aiCalls: 0, saved: n, ms: Date.now() - t0 } }, office: offices[0] || null, offices: offices.slice(1), followups: unsent.slice(0, 4).map((t) => t.text) };
}
