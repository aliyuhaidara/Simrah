// Administration → What the AI is building (v1.21). Every background job (course builds, school courses, lesson
// upgrades and rebuilds, past questions): who it is for, how far it has got, the lessons it just wrote and what it
// has cost. Select jobs to pause, resume, run first or cancel. Refreshes itself every few seconds.
import { api } from "../api.js";
import { bar, confirmDialog, h, icon, sheet, toast } from "../ui.js";

const naira = (n) => "₦" + Math.round(Number(n) || 0).toLocaleString("en-NG");
const num = (n) => Number(n || 0).toLocaleString("en-NG");
const ago = (iso) => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  return s < 60 ? "just now" : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : `${Math.floor(s / 86400)} d ago`;
};
const STATUS = { running: ["Working", "accent"], queued: ["Waiting", ""], paused: ["Paused", "bad"], done: ["Done", "good"], failed: ["Failed", "bad"], cancelled: ["Cancelled", ""] };
const PURPOSE = { topic: "Writing a lesson", "topic-deep": "Writing a lesson (in depth)", solve: "Quick Solve", "solve-followup": "Quick Solve follow-up", assistant: "Chat with Simrah", tutor: "Course tutor", marking: "Examiner marking", viva: "Oral exam", law: "Simrah Law", helper: "A helper", future: "My Path", notes: "Ask my notes", ocr: "Reading a photo", "ocr-pdf": "Reading a scanned PDF", transcribe: "Transcribing audio", title: "Naming a course", "past-paper": "Reading a past paper", "past-web": "Finding past questions", summary: "Course summary", storyboard: "Animated lesson", mistake: "Why did I get it wrong?", explain: "Explaining differently", teachback: "Teach-back", knowme: "Get to know me", "knowme-portrait": "Get to know me portrait", chef: "Chef Simrah", identify: "Identify with Simrah (photo)", "identify-facts": "Identify: species facts (shared)", "identify-ask": "Identify: a follow-up question", translate: "Simrah Translate", "translate-photo": "Simrah Translate (photo)", "games-trivia": "Brain training: General Knowledge questions written ahead", "games-ai": "AI brain training (a turn)", "games-puzzles": "Reasoning Puzzles written ahead (shared)" };

export async function adminBuilds({ main, setTitle, onCleanup }) {
  setTitle("What the AI is building", "/admin");
  main.className = "main wide";
  let d = await api.get("/api/admin/builds", { noOffline: true });
  const chosen = new Set();
  let busy = false;

  const act = async (action, ids, ask) => {
    if (!ids.length) return toast("Select at least one job first.");
    if (ask && !(await confirmDialog(...ask))) return;
    busy = true;
    try {
      const r = await api.post("/api/admin/builds/action", { action, ids });
      d = r;
      toast(r.changed ? `${r.changed} job${r.changed === 1 ? "" : "s"} ${{ pause: "paused", resume: "carrying on", cancel: "cancelled", first: "moved to the front" }[action]}` : "Nothing to change: those jobs have moved on.");
      if (action === "cancel") for (const id of ids) chosen.delete(id);
    } catch (e) { toast(e.message, "error"); }
    busy = false;
    draw();
  };
  const cancelAsk = (n) => [`Cancel ${n === 1 ? "this job" : `${n} jobs`}?`, "A course build stops and keeps the lessons already written. If nothing was written yet, the learner's upload allowance is given back. This can't be undone, but the learner can build again.", "Cancel", true];

  const details = (j) => sheet(j.course?.title || j.label, (close) => h("div", null,
      h("p", { class: "small muted" }, [j.label, j.learner && `${j.learner.name} (${j.learner.email})`].filter(Boolean).join(" · ")),
      h("div", { class: "stack" },
        bar(j.progress), h("p", { class: "small" }, j.message || STATUS[j.status]?.[0]),
        h("ul", { class: "small" },
          h("li", null, `Status: ${STATUS[j.status]?.[0] || j.status}${j.pausedByAdmin ? " (by an administrator)" : ""}`),
          j.total != null ? h("li", null, `Lessons: ${j.done} of ${j.total}`) : null,
          h("li", null, `Started ${ago(j.startedAt)}, last change ${ago(j.updatedAt)}`),
          h("li", null, `Tries: ${j.attempts}`),
          h("li", null, `AI so far: ${num(j.ai.calls)} calls${j.ai.failed ? ` (${j.ai.failed} failed)` : ""}, ${num(j.ai.tokens)} tokens, about ${naira(j.ai.ngn)}`)),
        j.latest.length ? h("div", null, h("b", { class: "small" }, "Latest lessons"), h("ul", { class: "small" }, j.latest.map((t) => h("li", null, t.title, t.ai ? "" : " (stand-in, waiting for the AI)")))) : null,
        j.course ? h("a", { class: "btn ghost small", href: `/pack/${j.course.id}`, "data-link": "", onclick: () => close(null) }, icon("library"), "Open the course") : null,
        h("div", { class: "row wrap", style: { gap: "8px" } }, ...buttons(j, () => close(null))))));

  const buttons = (j, after) => {
    const one = (label, ic, action, cls = "soft", ask) => h("button", { class: `btn ${cls} small`, type: "button", onclick: async () => { after?.(); await act(action, [j.id], ask); } }, icon(ic), label);
    if (!["running", "queued", "paused"].includes(j.status)) return [];
    return [
      j.status === "paused" ? one("Resume", "play", "resume") : one("Pause", "pause", "pause"),
      j.status !== "running" ? one("Run first", "bolt", "first", "ghost") : null,
      one("Cancel", "stop", "cancel", "danger", cancelAsk(1)),
    ].filter(Boolean);
  };

  const card = (j, selectable) => {
    const [word, tone] = STATUS[j.status] || [j.status, ""];
    const box = selectable ? h("input", { type: "checkbox", checked: chosen.has(j.id), "aria-label": `Select ${j.course?.title || j.label}`, onchange: (e) => { e.target.checked ? chosen.add(j.id) : chosen.delete(j.id); drawBar(); } }) : null;
    return h("li", { class: "card build-card" + (j.status === "running" ? " live" : "") },
      h("div", { class: "row", style: { gap: "10px", alignItems: "flex-start" } }, box,
        h("button", { class: "grow build-main", type: "button", onclick: () => details(j) },
          h("span", { class: "row wrap", style: { gap: "6px" } }, h("span", { class: `pill ${tone}` }, word), h("small", { class: "muted" }, j.label), j.priority ? h("span", { class: "pill accent" }, "First") : null),
          h("b", { style: { display: "block", marginTop: "4px" } }, j.course?.title || "A course that was removed"),
          j.learner ? h("small", { class: "muted", style: { display: "block" } }, `${j.learner.name || j.learner.email}`) : null,
          ["running", "paused"].includes(j.status) || j.progress ? bar(j.progress) : null,
          h("small", { style: { display: "block" } }, j.message || ""),
          h("small", { class: "muted", style: { display: "block" } }, [j.total != null ? `${j.done}/${j.total} lessons` : null, j.ai.calls ? `${num(j.ai.calls)} AI calls · ${naira(j.ai.ngn)}` : null, ago(j.updatedAt)].filter(Boolean).join(" · ")),
          j.latest.length && j.status === "running" ? h("small", { class: "muted", style: { display: "block" } }, `Just wrote: ${j.latest[0].title}`) : null)),
      selectable ? h("div", { class: "row wrap", style: { gap: "6px", marginTop: "8px" } }, ...buttons(j)) : null);
  };

  const toolbar = h("div", { class: "card build-bar" });
  const drawBar = () => {
    const ids = [...chosen].filter((id) => d.active.some((j) => j.id === id));
    const all = d.active.length && ids.length === d.active.length;
    toolbar.replaceChildren(h("div", { class: "row wrap", style: { gap: "8px", alignItems: "center" } },
      h("label", { class: "row", style: { gap: "6px" } }, h("input", { type: "checkbox", checked: !!all, disabled: !d.active.length, onchange: (e) => { chosen.clear(); if (e.target.checked) d.active.forEach((j) => chosen.add(j.id)); draw(); } }), h("b", null, ids.length ? `${ids.length} selected` : "Select")),
      h("button", { class: "btn soft small", type: "button", disabled: !ids.length, onclick: () => act("pause", ids) }, icon("pause"), "Pause"),
      h("button", { class: "btn soft small", type: "button", disabled: !ids.length, onclick: () => act("resume", ids) }, icon("play"), "Resume"),
      h("button", { class: "btn ghost small", type: "button", disabled: !ids.length, onclick: () => act("first", ids) }, icon("bolt"), "Run first"),
      h("button", { class: "btn danger small", type: "button", disabled: !ids.length, onclick: () => act("cancel", ids, cancelAsk(ids.length)) }, icon("stop"), "Cancel")));
  };

  const list = h("div");
  const draw = () => {
    for (const id of [...chosen]) if (!d.active.some((j) => j.id === id)) chosen.delete(id);
    drawBar();
    const c = d.counts;
    list.replaceChildren(
      h("div", { class: "row wrap", style: { gap: "8px", margin: "0 0 10px" } },
        h("span", { class: "pill accent" }, `${c.running} working`), h("span", { class: "pill" }, `${c.queued} waiting`), h("span", { class: `pill ${c.paused ? "bad" : ""}` }, `${c.paused} paused`),
        h("span", { class: "grow" }),
        h("button", { class: "btn ghost small", type: "button", disabled: !(c.running + c.queued), onclick: async () => {
          if (!(await confirmDialog("Pause everything?", "Every waiting and working job pauses. Working jobs stop after the lesson they are writing and keep what they wrote. Learners see “Paused by an administrator” until you resume.", "Pause everything"))) return;
          try { d = await api.post("/api/admin/builds/pause-all", {}); toast(`${d.changed} paused`); draw(); } catch (e) { toast(e.message, "error"); }
        } }, icon("pause"), "Pause everything"),
        h("button", { class: "btn ghost small", type: "button", disabled: !c.paused, onclick: async () => {
          try { d = await api.post("/api/admin/builds/resume-all", {}); toast(`${d.changed} carrying on`); draw(); } catch (e) { toast(e.message, "error"); }
        } }, icon("play"), "Resume everything"),
        h("button", { class: "btn ghost small danger", type: "button", disabled: !(c.running + c.queued + c.paused), onclick: async () => {
          if (!(await confirmDialog("Cancel all pending lesson builds?", "Every waiting, working and paused lesson build, upgrade and rewrite stops. Lessons already written are kept; stand-in lessons stop waiting for the AI. Nothing more is spent until someone builds again.", "Cancel all"))) return;
          try { d = await api.post("/api/admin/builds/cancel-all", {}); toast(`${d.changed} cancelled`); draw(); } catch (e) { toast(e.message, "error"); }
        } }, icon("stop"), "Cancel all")),
      toolbar,
      d.active.length ? h("ul", { class: "build-list" }, d.active.map((j) => card(j, true)))
        : h("div", { class: "card empty" }, icon("sparkle"), h("h3", null, "Nothing is being built right now"), h("p", { class: "muted" }, "When a learner uploads material, builds a school subject or asks for past questions, the job shows here as it happens.")),
      d.recent.length ? h("details", { class: "card adm-fold" }, h("summary", null, h("b", null, `Finished in the last 3 days (${d.recent.length})`)), h("ul", { class: "build-list" }, d.recent.map((j) => card(j, false)))) : null,
      h("details", { class: "card adm-fold" }, h("summary", null, h("b", null, "The AI's latest requests")),
        d.calls.length ? h("div", { class: "hp-table" }, h("table", { class: "tk-actions small" },
          h("thead", null, h("tr", null, ["When", "What", "For", "Model", "Tokens", ""].map((t) => h("th", null, t)))),
          h("tbody", null, d.calls.map((x) => h("tr", null, h("td", null, ago(x.at)), h("td", null, PURPOSE[x.purpose] || x.purpose), h("td", null, x.who || "—"), h("td", null, x.model), h("td", null, num(x.tokens)), h("td", { title: x.error }, x.ok ? "✓" : "Failed"))))))
          : h("p", { class: "muted small" }, "No AI requests yet.")));
  };

  main.replaceChildren(
    h("h2", { class: "page-title" }, "What the AI is building"),
    h("p", { class: "small muted" }, "Live: updates every few seconds. Tap a job for the details. Pausing keeps every lesson already written; resuming carries on from there."),
    list);
  draw();
  const timer = setInterval(async () => {
    if (busy || document.hidden || document.querySelector(".modal-back")) return;
    try { d = await api.get("/api/admin/builds", { noOffline: true }); draw(); } catch { /* try again next time */ }
  }, 4000);
  onCleanup?.(() => clearInterval(timer));
}
