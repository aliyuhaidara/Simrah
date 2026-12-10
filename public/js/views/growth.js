import { api } from "../api.js";
import { exportButton, heading, para } from "../export.js";
import { bar, confirmDialog, h, icon, toast } from "../ui.js";
import { state } from "../main.js";

const DOMAINS = {
  career: ["Career", "briefcase"], study: ["Study", "book"], digital: ["Digital skills", "sparkle"],
  business: ["Business or project", "layers"], personal: ["Personal growth", "heart"],
};
const DATE = (v) => {
  if (!v) return "No deadline set";
  const d = new Date(`${v}T00:00:00`);
  return Number.isNaN(d.getTime()) ? "No deadline set" : `Target · ${d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`;
};

function planDocument(plan) {
  const phases = plan.phases || (plan.weeks || []).map((w, i) => ({ ...w, phase: w.week || i + 1, label: `Week ${w.week || i + 1}` }));
  const blocks = [
    para(`${DOMAINS[plan.domain]?.[0] || "Goal"} · ${plan.status[0].toUpperCase()}${plan.status.slice(1)} · ${DATE(plan.targetDate)}`),
    ...(plan.goal ? [heading("Your goal", 3), para(plan.goal)] : []),
    ...(plan.timeline ? [para(`Timeline · ${plan.timeline}`)] : []),
    ...(plan.recommendedIdea ? [heading(`Simrah's recommended idea · ${plan.recommendedIdea.title}`, 3), para(plan.recommendedIdea.description), ...(plan.recommendedIdea.why ? [para(`Why it fits: ${plan.recommendedIdea.why}`)] : [])] : []),
    ...(plan.alternativeIdeas?.length ? [heading("Other ideas", 3), ...plan.alternativeIdeas.map((idea) => para(`${idea.title} · ${idea.description}`))] : []),
    heading("Finish line", 3), para(plan.northStar), para(plan.outcome),
  ];
  for (const phase of phases) {
    blocks.push(heading(`${phase.label || `Phase ${phase.phase}`} · ${phase.theme}`, 3), para(`Milestone: ${phase.milestone}`));
    for (const action of phase.actions) {
      blocks.push(para(`${action.done ? "Completed" : "To do"} · ${action.title} · ${action.minutes} min\n${action.task}`));
      if (action.evidence) blocks.push(para(`Proof of progress: ${action.evidence}`));
    }
  }
  if (plan.reflection) blocks.push(heading("What changed", 3), para(plan.reflection));
  return { title: plan.title, kind: "Build Lab · goal implementation plan", blocks };
}

export async function growthStudio({ main, setTitle, host = null }) {
  const embed = !!host, out = host || main;
  if (!embed) { setTitle("Build Lab", "/grow"); main.className = "main wide"; }
  out.replaceChildren(h("div", { class: "skeleton", style: { height: "180px" } }));
  let data;
  try { data = await api.get("/api/growth", { noOffline: true }); }
  catch (e) { out.replaceChildren(h("div", { class: "card empty" }, h("h2", null, "The goal planner needs a connection"), h("p", { class: "muted" }, e.message), embed ? null : h("a", { class: "btn", href: "/career", "data-link": "" }, "Back to My Path"))); return; }

  let plans = data.plans || [];
  let filter = "active";
  let selectedId = plans.find((p) => p.status === "active")?.id || null;
  const root = h("div", { class: "growth-studio stack" });
  const domainText = (id) => DOMAINS[id]?.[0] || "Goal";

  const goalForm = () => {
    const goal = h("textarea", { class: "input", rows: 3, maxlength: 500, minlength: 5, required: true, placeholder: "e.g. Get my first data analyst job, launch a small baking business, or finish my final-year project" });
    try { const pre = sessionStorage.getItem("buildlab.prefill"); if (pre) { goal.value = pre.slice(0, 500); sessionStorage.removeItem("buildlab.prefill"); } } catch { /* ignore */ }
    const timeline = h("select", { class: "input", required: true },
      ...[["7", "1 week"], ["14", "2 weeks"], ["30", "1 month"], ["60", "2 months"], ["90", "3 months"], ["180", "6 months"], ["custom", "I have a specific deadline"]].map(([value, label]) => h("option", { value }, label)));
    timeline.value = "30";
    const target = h("input", { class: "input", type: "date", min: new Date().toISOString().slice(0, 10) });
    const customDate = h("label", { class: "field growth-custom-date" }, h("span", null, "Your target date"), target);
    customDate.hidden = true;
    timeline.addEventListener("change", () => { customDate.hidden = timeline.value !== "custom"; target.required = timeline.value === "custom"; });
    const submit = h("button", { class: "btn big block", type: "submit", disabled: !data.ai }, icon("sparkle"), data.ai ? "Ask Simrah to build my plan" : "Simrah is unavailable right now");
    const form = h("form", { class: "card stack growth-form" },
      h("div", { class: "growth-form-head" }, h("span", { class: "fc-ico soft" }, icon("target")), h("div", null, h("b", null, "Start with a goal and a timeline"), h("small", { class: "muted", style: { display: "block" } }, "You can have up to five active plans."))),
      h("label", { class: "field" }, h("span", null, "What do you want to achieve?"), goal),
      h("label", { class: "field" }, h("span", null, "When do you want to achieve it?"), timeline),
      customDate,
      h("div", { class: "growth-ai-note" }, h("span", { class: "fc-ico soft" }, icon("sparkle")), h("span", null, h("b", null, data.ai ? "Simrah will do the planning" : "Simrah's planner is offline"), h("small", { class: "muted", style: { display: "block" } }, data.ai ? "She'll suggest a practical idea, show alternatives, and break the work into clear steps for your timeline. One plan generation uses the app's AI budget." : "Your goal is not saved. Please try again when the planner is available."))),
      h("small", { class: "tiny muted" }, "Simrah sends your goal and timeline to the app's configured AI service to build the plan. Your goals and progress stay out of administrator views, your public Skill Passport and offline caches."),
      submit);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (plans.filter((p) => p.status === "active").length >= 5) return toast("Finish or archive one goal before starting another.");
      let timelineDays = Number(timeline.value);
      if (timeline.value === "custom") {
        if (!target.value) return toast("Choose the date you want to work toward.");
        timelineDays = Math.ceil((new Date(`${target.value}T00:00:00Z`) - new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`)) / 86400000);
        if (timelineDays < 1 || timelineDays > 365) return toast("Choose a target date within the next year.");
      }
      submit.disabled = true;
      submit.lastChild.textContent = "Simrah is designing your ideas and steps…";
      try {
        const r = await api.post("/api/growth", { goal: goal.value.trim(), timelineDays });
        plans = [r.plan, ...plans];
        selectedId = r.plan.id;
        filter = "active";
        draw();
        toast("Simrah's ideas and step-by-step plan are ready");
      } catch (err) { toast(err.message); submit.disabled = !data.ai; submit.lastChild.textContent = data.ai ? "Ask Simrah to build my plan" : "Simrah is unavailable right now"; }
    });
    return form;
  };

  const saveAction = async (plan, action, done, evidence, button = null) => {
    if (button) button.disabled = true;
    try {
      const r = await api.put(`/api/growth/${plan.id}/action`, { actionId: action.id, done, evidence });
      plans = plans.map((p) => p.id === plan.id ? r.plan : p);
      draw();
      return true;
    } catch (e) { toast(e.message); if (button) button.disabled = false; return false; }
  };

  const planView = (plan) => {
    const body = h("article", { class: "card stack growth-detail" },
      h("div", { class: "row between wrap", style: { gap: "10px" } },
        h("div", { class: "grow" }, h("p", { class: "eyebrow" }, `${domainText(plan.domain)} · ${plan.timeline ? `${plan.timeline} · ` : ""}${DATE(plan.targetDate)}`), h("h2", null, plan.title)),
        exportButton(() => planDocument(plan), { label: "Save plan as PDF or Word" })),
      plan.goal ? h("div", { class: "growth-goal-statement" }, h("small", null, "Your goal"), h("p", null, plan.goal)) : null,
      plan.recommendedIdea ? h("section", { class: "growth-idea" }, h("p", { class: "eyebrow" }, "SIMRAH'S RECOMMENDED IDEA"), h("h3", null, plan.recommendedIdea.title), h("p", null, plan.recommendedIdea.description), plan.recommendedIdea.why ? h("small", { class: "muted" }, "Why this fits · ", plan.recommendedIdea.why) : null) : null,
      plan.alternativeIdeas?.length ? h("details", { class: "growth-alternatives" }, h("summary", null, "Other ideas Simrah considered"), h("div", { class: "stack" }, plan.alternativeIdeas.map((idea) => h("div", { class: "growth-alternative" }, h("b", null, idea.title), h("p", { class: "small muted" }, idea.description))))) : null,
      h("div", { class: "growth-northstar" }, h("small", null, "Your finish line"), h("p", null, plan.northStar), h("p", { class: "small muted" }, plan.outcome)),
      h("div", { class: "stack", style: { gap: "6px" } }, h("div", { class: "row between" }, h("b", null, "Your progress"), h("small", { class: "muted" }, `${plan.progress.done} of ${plan.progress.total} actions · ${plan.progress.percent}%`)), bar(plan.progress.percent, "good")));

    const phases = plan.phases?.length ? plan.phases : (plan.weeks || []).map((week, i) => ({ ...week, phase: week.week || i + 1, label: `Week ${week.week || i + 1}` }));
    for (const phase of phases) {
      body.append(h("section", { class: "growth-week" },
        h("div", { class: "growth-week-head" }, h("span", { class: "growth-week-no" }, String(phase.phase || phase.week || "")), h("div", { class: "grow" }, h("small", { class: "eyebrow" }, phase.label || `PHASE ${phase.phase}`), h("h3", null, phase.theme), h("p", { class: "small muted" }, phase.milestone))),
        ...phase.actions.map((action) => {
          const locked = plan.status !== "active";
          const check = h("input", { type: "checkbox", checked: action.done, disabled: locked, "aria-label": `Mark ${action.title} complete` });
          const evidence = h("input", { class: "input growth-evidence", maxlength: 300, value: action.evidence || "", disabled: locked, placeholder: "Proof of progress · result, draft or what you learned (optional)" });
          const save = h("button", { class: "btn ghost small", type: "button", disabled: locked }, "Save note");
          check.addEventListener("change", async () => { if (!await saveAction(plan, action, check.checked, evidence.value, save)) check.checked = action.done; });
          save.addEventListener("click", () => saveAction(plan, action, action.done, evidence.value, save));
          return h("div", { class: "growth-action" + (action.done ? " done" : "") },
            h("label", { class: "growth-action-top" }, check, h("span", { class: "grow" }, h("b", null, action.title), h("small", null, `${action.minutes} min · ${action.task}`))),
            action.proof ? h("small", { class: "growth-proof-hint" }, "Keep: ", action.proof) : null,
            h("div", { class: "growth-evidence-row" }, evidence, save),
            action.evidence ? h("small", { class: "growth-saved-proof" }, "Saved proof: ", action.evidence) : null);
        })));
    }

    if (plan.status === "active" && plan.progress.done === plan.progress.total) {
      const reflection = h("textarea", { class: "input", rows: 3, maxlength: 500, placeholder: "What did you make, change or learn? What will you do next? (optional)" });
      reflection.value = plan.reflection || "";
      const finish = h("button", { class: "btn", type: "button" }, icon("check"), "Finish this goal");
      finish.addEventListener("click", async () => {
        finish.disabled = true;
        try {
          const r = await api.put(`/api/growth/${plan.id}`, { status: "completed", reflection: reflection.value });
          plans = plans.map((p) => p.id === plan.id ? r.plan : p); filter = "completed"; draw(); toast("Goal completed — keep your proof for your CV or next step.");
        } catch (e) { toast(e.message); finish.disabled = false; }
      });
      body.append(h("div", { class: "growth-finish" }, h("h3", null, "Capture the result"), h("p", { class: "small muted" }, "A short reflection makes this more useful when you update your CV, prepare for an interview or plan what comes next."), reflection, finish));
    } else if (plan.status === "completed" && plan.reflection) {
      body.append(h("div", { class: "growth-finish" }, h("h3", null, "What changed"), h("p", null, plan.reflection)));
    }

    const actions = [];
    if (plan.status === "active") actions.push(h("button", { class: "btn ghost small", type: "button", onclick: () => setStatus(plan, "archived") }, icon("archive"), "Archive goal"));
    if (plan.status === "archived") actions.push(h("button", { class: "btn soft small", type: "button", onclick: () => setStatus(plan, "active") }, icon("refresh"), "Reopen goal"));
    if (plan.status === "completed") actions.push(h("button", { class: "btn ghost small", type: "button", onclick: () => setStatus(plan, "archived") }, icon("archive"), "Archive goal"));
    actions.push(h("button", { class: "btn danger ghost small", type: "button", onclick: () => removeGoal(plan) }, icon("trash"), "Delete"));
    body.append(h("div", { class: "row wrap", style: { gap: "8px" } }, actions));
    return body;
  };

  const setStatus = async (plan, status) => {
    try {
      const r = await api.put(`/api/growth/${plan.id}`, { status });
      plans = plans.map((p) => p.id === plan.id ? r.plan : p);
      if (status !== filter) filter = status;
      draw();
    } catch (e) { toast(e.message); }
  };

  const removeGoal = async (plan) => {
    if (!(await confirmDialog("Delete this goal?", "Its plan, progress and proof notes will be deleted permanently.", "Delete goal", true))) return;
    try {
      await api.del(`/api/growth/${plan.id}`);
      plans = plans.filter((p) => p.id !== plan.id);
      selectedId = plans.find((p) => p.status === filter)?.id || null;
      draw(); toast("Goal deleted");
    } catch (e) { toast(e.message); }
  };

  const goalCard = (plan) => h("article", { class: "card growth-goal" + (plan.id === selectedId ? " selected" : "") },
    h("div", { class: "row between", style: { gap: "8px" } }, h("span", { class: "pill" }, domainText(plan.domain)), h("small", { class: "muted" }, DATE(plan.targetDate))),
    h("h3", null, plan.title), h("p", { class: "small muted" }, plan.outcome),
    h("div", { class: "row between" }, h("small", null, `${plan.progress.done}/${plan.progress.total} actions · ${plan.progress.percent}%`), h("small", { class: "muted" }, plan.status === "completed" ? "Completed" : plan.status === "archived" ? "Archived" : "In progress")),
    bar(plan.progress.percent, "good"),
    h("button", { class: "btn soft small", type: "button", onclick: () => { selectedId = plan.id; draw(); } }, plan.id === selectedId ? "Plan open" : "Open plan", icon("next")));

  function draw() {
    const visible = plans.filter((p) => p.status === filter);
    if (!visible.some((p) => p.id === selectedId)) selectedId = visible[0]?.id || null;
    const active = plans.filter((p) => p.status === "active").length;
    const completed = plans.filter((p) => p.status === "completed").length;
    const allActions = plans.flatMap((p) => (p.phases || p.weeks || []).flatMap((phase) => phase.actions || []));
    const done = allActions.filter((a) => a.done).length;
    const tabs = h("div", { class: "seg growth-filters" }, ...[["active", `Active (${active})`], ["completed", `Completed (${completed})`], ["archived", "Archived"]].map(([key, text]) => {
      const btn = h("button", { type: "button", class: key === filter ? "on" : "" }, text);
      btn.addEventListener("click", () => { filter = key; selectedId = plans.find((p) => p.status === key)?.id || null; draw(); });
      return btn;
    }));
    const selected = plans.find((p) => p.id === selectedId && p.status === filter);
    root.replaceChildren(
      embed ? null : h("header", { class: "growth-hero" }, h("p", { class: "eyebrow" }, "IDEA · PLAN · BUILD · SHOW YOUR WORK"), h("h2", null, "Build Lab"), h("p", null, "Bring Simrah a goal and a timeline. She'll suggest ways to reach it, then turn the best approach into practical steps you can follow and show.")),
      // v2.22 Coding and Image Studio moved to Studio; one link points there.
      embed ? null : h("a", { class: "card flat row-link", href: "/studio", "data-link": "" }, h("span", { class: "tt-ico" }, icon("palette")), h("span", { class: "grow" }, h("b", null, "Studio"), h("small", { class: "muted" }, "Coding, image and video generation now have their own workspace.")), icon("next")),
      h("div", { class: "growth-metrics" },
        h("div", { class: "card growth-metric" }, h("small", null, "Active goals"), h("b", null, `${active}/5`)),
        h("div", { class: "card growth-metric" }, h("small", null, "Actions completed"), h("b", null, String(done))),
        h("div", { class: "card growth-metric" }, h("small", null, "Goals finished"), h("b", null, String(completed)))),
      goalForm(),
      h("div", { class: "row between wrap" }, h("h3", { class: "section-title" }, "My goals"), tabs),
      visible.length ? h("div", { class: "growth-goals" }, visible.map(goalCard)) : h("div", { class: "card flat growth-empty" }, icon(filter === "active" ? "layers" : filter === "completed" ? "check" : "library"), h("b", null, filter === "active" ? "Start with one meaningful goal" : `No ${filter} goals yet`), h("p", { class: "small muted" }, filter === "active" ? "Tell Simrah what you want to achieve and when. She'll take it from there." : "Your plans will appear here when you move them into this section.")),
      selected ? planView(selected) : null,
    );
    out.replaceChildren(root);
  }

  draw();
}
