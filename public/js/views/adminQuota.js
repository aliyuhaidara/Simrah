// Administration → Allowances: what every learner gets each week, requests for more, and one learner's own figures.
import { api } from "../api.js";
import { stat } from "../charts.js";
import { h, icon, modal, plural, toast } from "../ui.js";

const LABEL = { courses: ["course upload", "course uploads"], solves: ["Quick Solve question", "Quick Solve questions"] };
const count = (n, kind) => `${n} ${LABEL[kind][n === 1 ? 0 : 1]}`;
const when = (iso) => new Date(iso).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
const numberBox = (value, attrs = {}) => h("input", { class: "input num", type: "number", inputmode: "numeric", min: 0, step: 1, value: value ?? "", ...attrs });

/** "1 of 2 used, 3 extra" for one learner and one kind. */
const standing = (a) => (a?.unlimited ? "No limit" : `${a.used} of ${a.weekly} used${a.extra ? ` · ${a.extra} extra` : ""}`);

/** Set one learner's allowance. Resolves true when something was saved. */
export async function editLearner(l, defaults) {
  const weekly = { courses: numberBox(l.courses.custom ? l.courses.weekly : "", { placeholder: `${defaults.courses} (everyone's)`, max: 1000 }), solves: numberBox(l.solves.custom ? l.solves.weekly : "", { placeholder: `${defaults.solves} (everyone's)`, max: 1000 }) };
  const extra = { courses: numberBox(l.courses.extra, { max: 10000 }), solves: numberBox(l.solves.extra, { max: 10000 }) };
  const ok = await modal(`Allowance for ${l.name}`, h("div", { class: "allow-edit" },
    h("p", { class: "muted", style: { marginTop: 0 } }, "Leave a weekly box empty to use the same figure as everyone else. Extras are one-off: they are used after the week's allowance and never expire."),
    h("div", { class: "ae-grid" },
      h("span"), h("b", null, "Every week"), h("b", null, "One-off extras"),
      h("span", null, "Course uploads"), weekly.courses, extra.courses,
      h("span", null, "Quick Solve"), weekly.solves, extra.solves)),
    [{ label: "Cancel", class: "ghost", value: false }, { label: "Save", value: true }]);
  if (!ok) return false;
  const num = (el) => (el.value === "" ? null : Number(el.value));
  try {
    await api.put(`/api/admin/users/${l.id}/quota`, { weekly: { courses: num(weekly.courses), solves: num(weekly.solves) }, extra: { courses: num(extra.courses) ?? 0, solves: num(extra.solves) ?? 0 } });
    toast(`Saved for ${l.name}`);
    return true;
  } catch (e) {
    toast(e.message);
    return false;
  }
}

export async function adminQuota({ main, setTitle }) {
  setTitle("Allowances", "/admin");
  main.className = "main wide";
  let d = await api.get("/api/admin/quota");
  const reload = async () => {
    try { d = await api.get("/api/admin/quota"); } catch (e) { toast(e.message); }
    if (main.isConnected) draw();
  };

  /** One request, with everything needed to answer it in place. */
  const requestCard = (r) => {
    const amount = numberBox(r.amount, { min: 1, max: 500, "aria-label": "How many to give" });
    let mode = "once";
    const seg = h("div", { class: "seg", role: "radiogroup", "aria-label": "How to give them" });
    const drawSeg = () => seg.replaceChildren(...[["once", "One-off"], ["weekly", "Every week"]].map(([v, l]) => {
      const b = h("button", { type: "button", class: v === mode ? "on" : "", role: "radio", "aria-checked": String(v === mode) }, l);
      b.addEventListener("click", () => { mode = v; drawSeg(); });
      return b;
    }));
    drawSeg();
    const note = h("input", { class: "input", maxlength: 300, placeholder: "Note for the learner (optional)" });
    const answer = async (action, btn) => {
      btn.disabled = true;
      try {
        await api.post(`/api/admin/quota/requests/${r.id}`, { action, amount: Number(amount.value), mode, note: note.value.trim() });
        toast(action === "approve" ? `Given: ${count(Number(amount.value), r.kind)}${mode === "weekly" ? " every week" : ""}` : "Declined");
        reload();
      } catch (e) {
        btn.disabled = false;
        toast(e.message);
      }
    };
    const yes = h("button", { class: "btn small", type: "button" }, icon("check"), "Approve");
    const no = h("button", { class: "btn small danger", type: "button" }, icon("close"), "Decline");
    yes.addEventListener("click", () => answer("approve", yes));
    no.addEventListener("click", () => answer("decline", no));
    return h("div", { class: "card req-card" },
      h("div", { class: "row between", style: { alignItems: "flex-start", gap: "10px" } },
        h("div", { style: { minWidth: 0 } }, h("b", null, r.user?.name || "Learner no longer has an account"), h("small", { class: "muted", style: { display: "block" } }, r.user?.email || "", ` · asked ${when(r.createdAt)}`)),
        h("span", { class: "pill accent" }, `Wants ${count(r.amount, r.kind)}`)),
      r.reason ? h("blockquote", null, r.reason) : h("p", { class: "small muted", style: { margin: "8px 0 0" } }, "No reason given."),
      r.standing ? h("p", { class: "small muted", style: { margin: "8px 0 0" } }, "This week: ", standing(r.standing[r.kind]), ` of their ${LABEL[r.kind][1]}.`) : null,
      h("div", { class: "req-answer" },
        h("label", { class: "field" }, h("span", null, "Give"), amount),
        h("div", { class: "field" }, h("span", null, "How"), seg),
        h("label", { class: "field grow" }, h("span", null, "Note"), note)),
      h("div", { class: "up-actions" }, yes, no));
  };

  function draw() {
    const def = { courses: numberBox(d.defaults.courses, { max: 50 }), solves: numberBox(d.defaults.solves, { max: 500 }), assistantDay: numberBox(d.defaults.assistantDay, { max: 1000 }), past: numberBox(d.defaults.past, { max: 100 }), deenDay: numberBox(d.defaults.deenDay ?? 5, { max: 500 }) };
    const save = h("button", { class: "btn", type: "button" }, "Save");
    save.addEventListener("click", async () => {
      if (Object.values(def).some((el) => el.value.trim() === "")) return toast("Fill in every box. Use 0 to switch one off.");
      save.disabled = true;
      try {
        d = await api.put("/api/admin/quota/defaults", { courses: Number(def.courses.value), solves: Number(def.solves.value), assistantDay: Number(def.assistantDay.value), past: Number(def.past.value), deenDay: Number(def.deenDay.value) });
        toast("Saved. It applies to everyone straight away.");
        draw();
      } catch (e) {
        save.disabled = false;
        toast(e.message);
      }
    });
    const reset = new Date(d.resetsAt).toLocaleDateString(undefined, { weekday: "long" });
    main.replaceChildren(
      h("h2", { class: "page-title" }, "Allowances"),
      h("p", { class: "lead" }, "The AI costs money for every lesson it writes and every question it answers. Each learner gets a small weekly allowance, and asks you when they need more."),
      !d.limited ? h("p", { class: "notice info" }, "Charging is on: each plan's monthly allowance applies (App settings → Plans), and the weekly figures below are kept for when you go back to the pilot. Requests for more, and figures you set for one learner, count per month while charging is on.") : null,
      h("div", { class: "stat-row three" },
        stat("Waiting for you", String(d.pending.length), d.pending.length === 1 ? "request" : "requests", { tone: d.pending.length ? "warn" : "" }),
        stat("Uploads this week", String(d.week.courses || 0), "courses built by the AI"),
        stat("Quick Solves this week", String(d.week.solves || 0), "questions answered")),

      d.pending.length ? h("h3", { class: "section-title" }, "Requests for more", h("small", null, String(d.pending.length))) : null,
      d.pending.map(requestCard),

      h("h3", { class: "section-title" }, "What everyone gets"),
      h("div", { class: "card" },
        h("div", { class: "def-grid" },
          h("label", { class: "field" }, h("span", null, "Course uploads a week"), def.courses),
          h("label", { class: "field" }, h("span", null, "Quick Solve questions a week"), def.solves),
          h("label", { class: "field" }, h("span", null, "Sets of past questions a week"), def.past),
          h("label", { class: "field" }, h("span", null, "Questions to the companion a day"), def.assistantDay),
          h("label", { class: "field" }, h("span", null, "My Deen questions a day"), def.deenDay)),
        h("div", { class: "row between wrap", style: { gap: "10px" } }, h("p", { class: "tiny muted", style: { margin: 0, flex: 1, minWidth: "220px" } }, `The week starts again every ${reset}. One upload is one build of lessons, however many files it reads. Adding a course from the Library is free. Questions to the companion include tutor chat, "explain it another way" and Quick Solve follow-ups. Administrators are never limited.`), save)),

      h("h3", { class: "section-title" }, "Learners", h("small", null, String(d.learners.length))),
      d.learners.length
        ? h("div", { class: "card table-card" }, h("table", { class: "table" },
            h("thead", null, h("tr", null, ["Learner", "Course uploads", "Quick Solve", ""].map((c) => h("th", null, c)))),
            h("tbody", null, d.learners.map((l) => {
              const edit = h("button", { class: "btn small soft", type: "button" }, icon("pencil"), "Change");
              edit.addEventListener("click", async () => { if (await editLearner(l, d.defaults)) reload(); });
              const cell = (a) => h("td", null, standing(a), a.custom ? h("div", { class: "tiny muted" }, "own weekly figure") : null);
              return h("tr", null, h("td", null, h("b", null, l.name), h("div", { class: "tiny muted" }, l.email)), cell(l.courses), cell(l.solves), h("td", null, edit));
            }))))
        : h("p", { class: "card flat muted small" }, "No learners yet."),

      d.recent.length ? h("details", { class: "card flat", style: { marginTop: "16px" } }, h("summary", null, `Answered lately (${d.recent.length})`),
        d.recent.map((r) => h("div", { class: "req-past" },
          h("span", { class: "pill " + (r.status === "approved" ? "good" : "") }, r.status === "approved" ? `Gave ${r.granted}${r.mode === "weekly" ? " a week" : ""}` : "Declined"),
          h("span", { class: "grow" }, h("b", null, r.user?.name || "Former learner"), ` asked for ${count(r.amount, r.kind)}`, r.note ? h("small", { class: "muted", style: { display: "block" } }, `“${r.note}”`) : null),
          h("small", { class: "muted" }, `${when(r.decidedAt)}${r.decidedBy ? " · " + r.decidedBy : ""}`)))) : null,
      h("p", { class: "tiny muted", style: { marginTop: "18px" } }, icon("shield"), " Learners are told your answer in the app, and by email when email is set up. Everything you do here is written to the activity log."),
    );
  }
  draw();
}
