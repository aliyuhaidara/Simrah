// v1.10 Future-ready (v1.12: for every learner): "Is my job AI-proof?" with a 30-day plan, short future-skills
// lessons, and the weekly "AI in your field" brief. Each is written once per job or industry and shared.
import { api } from "../api.js";
import { go, state } from "../main.js";
import { online } from "../offline.js";
import { bar, h, icon, mdEl, plural, toast } from "../ui.js";
import { domBlocks, exportButton, nodesBlocks } from "../export.js";

/** v1.14 a "Save as PDF or Word" row for a finished piece of the studio. */
const saveRow = (doc) => h("div", { class: "row wrap export-row" }, exportButton(doc, { label: "Save as PDF or Word" }));

const RISK = { low: ["Low exposure", "good"], medium: ["Changing fast", "ok"], high: ["High exposure", "low"] };
const WAIT = ["Looking at the tasks involved…", "Checking what AI can and can't do…", "Choosing the skills to build…", "Writing your 30-day plan…"];

function waiting(box, lines) {
  let i = 0;
  const line = h("p", { class: "muted center" }, lines[0]);
  box.replaceChildren(h("div", { class: "card center future-wait" }, h("i", { class: "boot-mark" }), line));
  const t = setInterval(() => { if (!line.isConnected) return clearInterval(t); line.textContent = lines[++i % lines.length]; }, 3500);
  return () => clearInterval(t);
}

/** Today's task: the first day not done yet. */
const nextDay = (plan) => plan.plan.find((d) => !plan.progress.done.includes(d.day)) || null;

/** The card on the professional's Overview. `f` is GET /api/future (or null). */
export function futureCard(f) {
  if (!f || state.config.features?.futureReady === false) return null;
  const plan = f.plan;
  if (plan) {
    const n = plan.progress.done.length;
    const next = nextDay(plan);
    return h("a", { class: "card future-card", href: "/ai-proof", "data-link": "" },
      h("div", { class: "fc-head" }, h("span", { class: "fc-ico" }, icon("bolt")), h("div", { class: "grow" }, h("p", { class: "fc-eyebrow" }, "Grow · your 30-day plan"), h("b", null, next ? `Day ${next.day}: ${next.title}` : "30-day plan finished"))),
      h("p", { class: "small" }, next ? next.task : "Well done. Keep the habits going with today's brief and the future-skills lessons."),
      bar(Math.round((n / 30) * 100), "good"), h("small", { class: "fc-foot" }, `${n} of 30 days done`, icon("next")));
  }
  return h("a", { class: "card future-card", href: "/ai-proof", "data-link": "" },
    h("div", { class: "fc-head" }, h("span", { class: "fc-ico" }, icon("bolt")), h("div", { class: "grow" }, h("p", { class: "fc-eyebrow" }, "New · Grow"), h("b", null, "Is your job AI-proof?"))),
    h("p", { class: "small" }, `See how AI is changing ${f.jobTitle ? `the work of ${/^[aeiou]/i.test(f.jobTitle) ? "an" : "a"} ${/^[A-Z]{2}/.test(f.jobTitle) ? f.jobTitle : f.jobTitle.toLowerCase()}` : "your job"}, which tasks stay human, and get a 30-day plan to stay ahead.`),
    h("small", { class: "fc-foot" }, "Check my job", icon("next")));
}

function assessmentView(a, redraw) {
  const [label, tone] = RISK[a.aiRisk] || RISK.medium;
  const done = new Set(a.progress.done);
  const next = nextDay(a);
  const dayRow = (d) => {
    const box = h("input", { type: "checkbox", checked: done.has(d.day), "aria-label": `Day ${d.day} done` });
    box.addEventListener("change", async () => {
      try { a.progress = await api.post("/api/future/plan/day", { key: a.key, day: d.day, done: box.checked }); redraw(); } catch (e) { toast(e.message); box.checked = !box.checked; }
    });
    return h("label", { class: "plan-day" + (done.has(d.day) ? " done" : "") + (next?.day === d.day ? " now" : "") }, box,
      h("span", { class: "grow" }, h("b", null, `Day ${d.day} · ${d.title}`), h("small", null, d.task, ` (${d.minutes} min)`)));
  };
  const weeks = [0, 1, 2, 3].map((w) => a.plan.filter((d) => (w < 3 ? d.day > w * 7 && d.day <= w * 7 + 7 : d.day > 21)));
  const view = h("div", { class: "stack" },
    h("div", { class: `card ai-verdict ${tone}` },
      h("div", { class: "row", style: { gap: "14px", alignItems: "center" } },
        h("div", { class: "exposure" }, h("b", null, `${a.exposure}%`), h("small", null, "of the work AI can do or speed up")),
        h("div", { class: "grow" }, h("span", { class: `risk-pill ${tone}` }, label), h("h3", null, a.job), a.industry ? h("small", { class: "muted" }, a.industry) : null)),
      h("p", { class: "lead" }, a.headline), h("p", null, a.summary)),
    h("div", { class: "grid two" },
      h("div", { class: "card" }, h("h3", { class: "section-title" }, "AI is taking over"), h("ul", { class: "tick-list warn" }, a.atRisk.map((x) => h("li", null, h("b", null, x.task), h("small", null, x.why))))),
      h("div", { class: "card" }, h("h3", { class: "section-title" }, "Stays human"), h("ul", { class: "tick-list good" }, a.human.map((x) => h("li", null, h("b", null, x.task), h("small", null, x.why)))))),
    h("div", { class: "card" }, h("h3", { class: "section-title" }, "Skills to build"),
      h("div", { class: "skill-list" }, a.skills.map((s) => h("div", { class: "skill-item" }, h("b", null, s.name), h("p", { class: "small" }, s.why), s.how ? h("p", { class: "small muted" }, h("b", null, "Start: "), s.how) : null))),
      a.rising.length ? h("p", { class: "small", style: { marginTop: "10px" } }, h("b", null, "Roles you could grow into: "), a.rising.join(" · ")) : null),
    h("h3", { class: "section-title" }, "Your 30-day plan", h("small", null, `${a.progress.done.length} of 30 done`)),
    bar(Math.round((a.progress.done.length / 30) * 100), "good"),
    ...weeks.map((list, w) => h("details", { class: "card plan-week", open: next ? list.some((d) => d.day === next.day) : w === 0 },
      h("summary", null, h("b", null, ["Week 1 · Understand and try", "Week 2 · Use it on real work", "Week 3 · Build what stays human", "Week 4 · Make it visible"][w]), h("small", null, `${list.filter((d) => done.has(d.day)).length}/${list.length}`)),
      list.map(dayRow))),
    h("p", { class: "tiny muted" }, "This is a guide, not a prediction. It was written for your job title and is shared with others who have the same job."));
  view.prepend(saveRow(() => ({ title: `${a.job}: is my job AI-proof?`, kind: "AI-proof plan", subtitle: a.industry || "", blocks: domBlocks(view) })));
  return view;
}

function briefView(b) {
  b = b && typeof b === "object" ? b : {};
  const items = Array.isArray(b.items) ? b.items : [];
  const tool = b.toolOfDay || b.toolOfWeek;
  const label = b.date ? new Date(`${b.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }) : "Today";
  const view = h("div", { class: "stack" },
    h("p", { class: "eyebrow" }, `${b.field} · ${label}`),
    h("h3", null, b.headline),
    tool?.name ? h("div", { class: "card tool-week" }, h("p", { class: "fc-eyebrow" }, "Tool for today"), h("b", null, tool.name), h("p", { class: "small" }, tool.use),
      tool.prompt ? h("div", { class: "prompt-box" }, h("small", null, "Try this prompt"), h("p", null, tool.prompt),
        h("button", { class: "btn soft small", type: "button", onclick: () => navigator.clipboard?.writeText(tool.prompt).then(() => toast("Copied"), () => {}) }, icon("copy"), "Copy")) : null) : null,
    ...items.map((x) => h("div", { class: "card brief-item" }, h("b", null, x.title), h("p", { class: "small" }, x.body), x.action ? h("p", { class: "small" }, h("b", null, "Do this: "), x.action) : null)),
    b.skillDrill ? h("div", { class: "card flat" }, h("b", null, "10-minute skill drill"), h("p", { class: "small" }, b.skillDrill)) : null,
    b.question ? h("p", { class: "notice info small" }, icon("bulb"), " ", b.question) : null,
    b.sources?.length ? h("p", { class: "tiny muted" }, "Sources: ", b.sources.map((s, i) => [i ? " · " : "", h("a", { href: s.url, target: "_blank", rel: "noopener" }, s.title || "link")])) : h("p", { class: "tiny muted" }, b.news ? "" : "Trends and practical uses, written by Simrah. Check anything important before acting on it."));
  view.append(saveRow(() => ({ title: b.headline, kind: `Daily AI brief · ${b.field}`, blocks: domBlocks(view) })));
  return view;
}

/** A lightweight daily brief preview shown directly on the Dashboard. */
export function dailyBriefCard(f) {
  if (!f) return null;
  const card = h("section", { class: "card daily-brief-card" });
  let loading = false;
  const render = () => {
    const brief = f.brief;
    const items = Array.isArray(brief?.items) ? brief.items : [];
    const toggle = h("input", { type: "checkbox", checked: f.dailyBriefs !== false, "aria-label": "Daily brief notifications" });
    toggle.addEventListener("change", async () => {
      const requested = toggle.checked;
      toggle.disabled = true;
      try {
        await api.patch("/api/notify", { dailyBriefs: requested });
        f.dailyBriefs = requested;
        toast(requested ? "Daily brief notifications are on" : "Daily brief notifications are off");
      } catch (e) { toggle.checked = !requested; toast(e.message); }
      finally { toggle.disabled = false; }
    });
    const content = brief
      ? [h("h3", null, brief.headline), brief.toolOfDay?.name ? h("p", { class: "small daily-brief-tool" }, h("b", null, `${brief.toolOfDay.name}: `), brief.toolOfDay.use) : null,
        ...items.slice(0, 1).map((x) => h("div", { class: "daily-brief-preview" }, h("b", null, x.title), h("p", { class: "small" }, x.body), x.action ? h("small", null, `Try today: ${x.action}`) : null))]
      : [h("h3", null, "A short idea to keep you ahead"), h("p", { class: "small muted" }, "Your field-matched daily brief appears here. Simrah prepares one shared brief per field to keep it quick and affordable.")];
    const make = !brief ? h("button", { class: "btn soft small", type: "button", disabled: loading || !f.ai || !online(), onclick: async () => {
      loading = true;
      render();
      try { f.brief = await api.get("/api/future/brief", { noOffline: true }); }
      catch (e) { toast(e.message); }
      finally { loading = false; render(); }
    } }, icon(loading ? "refresh" : "sparkle"), loading ? "Preparing today's brief…" : "Get today's brief") : null;
    card.replaceChildren(
      h("div", { class: "row between daily-brief-head" }, h("span", { class: "fc-ico soft" }, icon("sparkle")), h("div", { class: "grow" }, h("p", { class: "fc-eyebrow" }, "Today's daily AI brief"), h("small", { class: "muted" }, brief?.date || "Personalised for your field"))),
      ...content.filter(Boolean),
      h("div", { class: "row between daily-brief-foot" }, make,
        brief ? h("a", { class: "btn soft small", href: "/brief", "data-link": "" }, "Read the full brief", icon("next")) : null,
        h("label", { class: "switch-row daily-brief-toggle" }, h("span", null, h("b", null, "Daily notifications"), h("small", null, f.dailyBriefs !== false ? "On by default · change any time" : "Off · the Dashboard card stays available")), h("span", { class: "switch" }, toggle, h("i")))));
  };
  render();
  return card;
}

/** The Future-ready parts of My Path, drawn from GET /api/future: { assess, brief, skills }. */
export function futureParts(f) {
  const assessBox = h("div");
  const briefBox = h("div");

  const form = () => {
    const campus = f.group === "campus";
    const job = h("input", { class: "input", id: "fr-job", maxlength: 80, value: f.jobTitle || "", placeholder: campus ? "e.g. Accounting, Computer Science, Nursing" : "e.g. Accountant, Nurse, Bank teller" });
    const ind = h("input", { class: "input", id: "fr-industry", maxlength: 60, value: f.industry || "", placeholder: "e.g. Banking, Health, Oil and gas" });
    const go_ = h("button", { class: "btn big block", type: "button", disabled: !f.ai || !online() }, icon("bolt"), campus ? "Check my course" : "Check my job");
    go_.addEventListener("click", async () => {
      go_.disabled = true;
      const stop = waiting(assessBox, WAIT);
      try { f.plan = await api.post("/api/future/assess", { jobTitle: job.value, industry: ind.value }); drawAssess(); } catch (e) { stop(); toast(e.message); drawForm(); }
      stop();
    });
    return h("div", { class: "card stack" },
      h("p", null, campus ? "Tell me your course and I'll show how AI is changing the jobs it leads to: what's being automated, what stays human, what employers now want from graduates, and a 30-day plan." : "Tell me your job and I'll show how AI is changing it: what's being automated, what stays human, the skills that keep you valuable, and a 30-day plan."),
      h("label", { class: "field" }, h("span", null, campus ? "Your course" : "Your job title"), job), campus ? null : h("label", { class: "field" }, h("span", null, "Industry (optional)"), ind),
      go_, f.ai ? null : h("p", { class: "small muted" }, "This needs the AI engine, which isn't switched on yet."));
  };
  const drawForm = () => assessBox.replaceChildren(form());
  const drawAssess = () => {
    if (!f.plan) return drawForm();
    assessBox.replaceChildren(assessmentView(f.plan, drawAssess),
      h("details", { class: "small", style: { marginTop: "8px" } }, h("summary", null, f.group === "campus" ? "Check a different course" : "Check a different job"), form()));
  };
  const drawBrief = () => {
    if (f.brief) return briefBox.replaceChildren(briefView(f.brief));
    const b = h("button", { class: "btn soft", type: "button", disabled: !f.ai || !online() }, icon("sparkle"), "Open today's brief");
    b.addEventListener("click", async () => {
      b.disabled = true;
      const stop = waiting(briefBox, ["Choosing one useful idea for today…", "Matching it to your field…"]);
      try { f.brief = await api.get("/api/future/brief"); } catch (e) { toast(e.message); }
      stop();
      drawBrief();
    });
    briefBox.replaceChildren(h("div", { class: "card flat" }, h("p", { class: "small" }, `Each day: one practical AI idea, a tool to try and a short skill drill for ${f.industry || "your field"}.`), b));
  };

  const topics = h("div", { class: "future-topics" }, f.topics.map((t) => h("div", { class: "card topic-set" },
    h("div", { class: "fc-head" }, h("span", { class: "fc-ico soft" }, icon(t.icon)), h("b", { class: "grow" }, t.name), h("small", { class: "muted" }, `${t.lessons.filter((l) => l.done).length}/${t.lessons.length}`)),
    h("div", { class: "lesson-links" }, t.lessons.map((l) => h("a", { class: "lesson-link" + (l.done ? " done" : ""), href: `/future/lesson/${t.id}/${l.n}`, "data-link": "" }, icon(l.done ? "check" : "play"), h("span", { class: "grow" }, l.title), icon("next")))))));

  drawAssess();
  drawBrief();
  return { assess: assessBox, brief: briefBox, skills: topics };
}

export async function futureLesson({ main, setTitle, params }) {
  setTitle("Future skills", "/ai-skills");
  main.replaceChildren(h("div", { class: "skeleton", style: { height: "160px" } }));
  const stop = waiting(main, ["Writing this lesson for you…", "Finding examples that fit you…"]);
  let l;
  try { l = await api.get(`/api/future/lesson/${params.topic}/${params.n}`); } catch (e) { stop(); main.replaceChildren(h("div", { class: "card empty" }, h("p", null, e.message), h("a", { class: "btn", href: "/career?tab=skills", "data-link": "" }, "Back"))); return; }
  stop();
  setTitle(l.topic.name, "/ai-skills");
  let right = 0, answered = 0;
  const finish = h("div");
  const quiz = l.quiz.map((q, qi) => {
    const why = h("p", { class: "small muted", hidden: true }, q.why);
    const opts = q.options.map((o, oi) => {
      const b = h("button", { type: "button", class: "choice" }, o);
      b.addEventListener("click", () => {
        if (b.parentElement.dataset.done) return;
        b.parentElement.dataset.done = "1";
        answered++;
        if (oi === q.answer) right++;
        b.classList.add(oi === q.answer ? "right" : "wrong");
        b.parentElement.children[q.answer].classList.add("right");
        why.hidden = false;
        if (answered === l.quiz.length) showFinish();
      });
      return b;
    });
    return h("div", { class: "card quiz-q" }, h("b", null, `${qi + 1}. ${q.q}`), h("div", { class: "choice-grid" }, opts), why);
  });
  const showFinish = async () => {
    await api.post(`/api/future/lesson/${l.topic.id}/${l.n}/done`, {}).catch(() => {});
    finish.replaceChildren(h("div", { class: "card center" }, h("h3", null, `${right} of ${l.quiz.length} right`),
      l.next ? h("a", { class: "btn big block", href: `/future/lesson/${l.next.topic}/${l.next.n}`, "data-link": "" }, "Next: ", l.next.title, icon("next")) : h("a", { class: "btn big block", href: "/career?tab=skills", "data-link": "" }, "Back to My Path")));
  };
  const lessonParts = [l.hook ? h("p", { class: "lead" }, l.hook) : null,
    ...l.sections.map((s) => h("section", null, s.heading ? h("h3", null, s.heading) : null, mdEl(s.body))),
    l.tryThis ? h("div", { class: "card try-this" }, h("p", { class: "fc-eyebrow" }, "Try this today"), mdEl(l.tryThis)) : null,
    l.takeaways.length ? h("div", { class: "card flat" }, h("b", null, "Remember"), h("ul", null, l.takeaways.map((t) => h("li", null, t)))) : null];
  main.replaceChildren(h("article", { class: "future-lesson stack" },
    h("p", { class: "eyebrow" }, `${l.topic.name} · lesson ${l.n} of ${l.of} · ${l.minutes} min`),
    h("h2", null, l.title), saveRow(() => ({ title: l.title, kind: `${l.topic.name} · lesson ${l.n}`, blocks: nodesBlocks(lessonParts) })), ...lessonParts,
    l.quiz.length ? h("h3", { class: "section-title" }, "Quick check", h("small", null, plural(l.quiz.length, "question"))) : null,
    ...quiz, finish,
    l.quiz.length ? null : h("button", { class: "btn block", type: "button", onclick: async () => { await api.post(`/api/future/lesson/${l.topic.id}/${l.n}/done`, {}).catch(() => {}); go("/career?tab=skills"); } }, "Mark as done")));
}
