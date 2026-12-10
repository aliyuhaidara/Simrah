// Build Lab 2.5: a maker's hub. Goals (Simrah's AI planner) plus local, offline tools: ideas, a sprint board,
// habits, skills, a one-page canvas, a focus sprint timer and a portfolio of proof. Local data stays on this device.
import { h, icon, toast } from "../ui.js";
import { api } from "../api.js";
import { state } from "../main.js";
import { exportButton, heading, para } from "../export.js";
import { growthStudio } from "./growth.js";

const TABS = [["today", "Today", "rocket"], ["goals", "Goals", "target"], ["studios", "Studios", "layers"], ["ideas", "Ideas", "bulb"], ["board", "Board", "check"], ["habits", "Habits", "flame"], ["skills", "Skills", "chart"], ["canvas", "Canvas", "pencil"], ["portfolio", "Portfolio", "trophy"]];
const KEY = () => `simrah.buildlab.v2.${state.user?.id || "guest"}`;
const blank = () => ({ ideas: [], board: [], habits: [], skills: [], proofs: [], canvas: {}, minutes: {} });
const load = () => { try { return { ...blank(), ...JSON.parse(localStorage.getItem(KEY()) || "{}") }; } catch { return blank(); } };
let store = null;
const db = () => (store ||= load());
const commit = () => { try { localStorage.setItem(KEY(), JSON.stringify(db())); } catch { toast("Could not save on this device. Check storage."); } };
const uid = () => (crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : String(Math.random()).slice(2, 10));
const dayKey = (d = new Date()) => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); };
const shift = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return dayKey(d); };

function activeDays() {
  const s = new Set(Object.keys(db().minutes || {}));
  db().habits.forEach((x) => Object.keys(x.days || {}).forEach((k) => s.add(k)));
  db().ideas.forEach((x) => s.add(dayKey(new Date(x.at))));
  return s;
}
function streakOf(set) { let n = 0, i = set.has(shift(0)) ? 0 : 1; while (set.has(shift(-i))) { n++; i++; } return n; }
const weekMinutes = () => [...Array(7)].reduce((a, _, i) => a + (db().minutes[shift(-i)] || 0), 0);

const empty = (text) => h("p", { class: "bl-empty" }, text);
const btn = (label, onclick, cls = "btn soft small", ic) => h("button", { type: "button", class: cls, onclick }, ic ? icon(ic) : null, label);

function ring(pct, label, sub) {
  const r = 38, c = 2 * Math.PI * r, ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 100 100"); svg.setAttribute("class", "bl-ring"); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", `${label}: ${pct} out of 100`);
  const mk = (cls, extra) => { const e = document.createElementNS(ns, "circle"); e.setAttribute("cx", 50); e.setAttribute("cy", 50); e.setAttribute("r", r); e.setAttribute("class", cls); Object.entries(extra || {}).forEach(([k, v]) => e.setAttribute(k, v)); return e; };
  svg.append(mk("bl-ring-bg"), mk("bl-ring-fg", { "stroke-dasharray": `${(c * pct) / 100} ${c}`, transform: "rotate(-90 50 50)" }));
  return h("div", { class: "bl-ring-wrap" }, svg, h("div", { class: "bl-ring-text" }, h("b", null, String(pct)), h("small", null, sub)));
}

// ---------- Today ----------
function todayTab(ctx) {
  const set = activeDays(), streak = streakOf(set), wk = weekMinutes();
  const doneCards = db().board.filter((c) => c.col === "done").length;
  const score = Math.min(100, streak * 9 + Math.round(wk / 4) + doneCards * 3 + Math.min(db().ideas.length, 10));
  const hello = new Date().getHours() < 12 ? "Good morning" : new Date().getHours() < 17 ? "Good afternoon" : "Good evening";
  const name = (state.user?.name || "").split(" ")[0];

  const next = ctx.next
    ? h("button", { type: "button", class: "bl-next", onclick: () => ctx.go("goals") }, h("span", { class: "bl-next-ic" }, icon("target")), h("span", null, h("small", null, "Your next best step"), h("b", null, ctx.next.action.title), h("small", null, `${ctx.next.plan.title} · ${ctx.next.action.minutes} min`)), icon("next"))
    : h("button", { type: "button", class: "bl-next", onclick: () => ctx.go("goals") }, h("span", { class: "bl-next-ic" }, icon("sparkle")), h("span", null, h("small", null, "No plan yet"), h("b", null, "Ask Simrah to turn a goal into steps"), h("small", null, "Ideas, a timeline and a checklist in about a minute")), icon("next"));

  const quick = h("input", { class: "input", maxlength: 200, placeholder: "Capture an idea before it escapes…", "aria-label": "New idea" });
  const addIdea = () => { const t = quick.value.trim(); if (!t) return; db().ideas.unshift({ id: uid(), t, star: false, at: Date.now() }); commit(); window.simrahFx?.confetti(innerWidth / 2, 300, 12); toast("Idea saved"); ctx.go("today"); };
  quick.addEventListener("keydown", (e) => { if (e.key === "Enter") addIdea(); });

  const habits = db().habits.slice(0, 5).map((x) => habitRow(x, ctx, true));
  return h("div", { class: "bl-stack" },
    h("section", { class: "bl-hero" },
      h("div", { class: "bl-hero-text" }, h("p", { class: "eyebrow" }, "Build Lab"), h("h2", null, `${hello}${name ? ", " + name : ""}`), h("p", null, streak ? `${streak}-day streak. Keep the chain going today.` : "Start a streak today: one small step counts."), h("div", { class: "bl-stats" },
        h("div", null, h("b", null, String(streak)), h("small", null, "day streak")), h("div", null, h("b", null, String(wk)), h("small", null, "min this week")), h("div", null, h("b", null, String(db().ideas.length)), h("small", null, "ideas")), h("div", null, h("b", null, String(doneCards)), h("small", null, "built")))),
      ring(score, "Momentum", "momentum")),
    next,
    h("section", { class: "bl-home-studios" }, h("div", { class: "bl-between" }, h("h3", null, "Studios"), btn("See all", () => ctx.go("studios"), "btn ghost small")), studiosTab()),
    timerCard(ctx),
    h("section", { class: "card bl-card" }, h("h3", null, "Quick capture"), h("div", { class: "bl-row" }, quick, btn("Save", addIdea, "btn", "plus"))),
    h("section", { class: "card bl-card" }, h("div", { class: "bl-between" }, h("h3", null, "Today's habits"), btn("Manage", () => ctx.go("habits"), "btn ghost small")), habits.length ? h("div", { class: "bl-list" }, habits) : empty("Add a habit to build your chain.")));
}

function timerCard(ctx) {
  const out = h("div", { class: "bl-clock", "aria-live": "off" }, "25:00");
  const len = h("select", { class: "input", "aria-label": "Sprint length" }, [15, 25, 45, 60].map((m) => h("option", { value: m, selected: m === 25 }, `${m} min`)));
  const skillSel = h("select", { class: "input", "aria-label": "Skill practised" }, h("option", { value: "" }, "No skill"), db().skills.map((s) => h("option", { value: s.id }, s.name)));
  let left = 25 * 60, tick = null, total = 25 * 60;
  const show = () => { out.textContent = `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`; };
  const stop = (log) => {
    clearInterval(tick); tick = null; go.textContent = "Start sprint";
    const spent = Math.round((total - left) / 60);
    if (log && spent >= 1) { db().minutes[dayKey()] = (db().minutes[dayKey()] || 0) + spent; const sk = db().skills.find((s) => s.id === skillSel.value); if (sk) sk.mins = (sk.mins || 0) + spent; commit(); toast(`${spent} min logged`); window.simrahFx?.confetti(); ctx.go("today"); }
    left = Number(len.value) * 60; total = left; show();
  };
  const go = h("button", { type: "button", class: "btn", onclick: () => {
    if (tick) return stop(true);
    total = left = Number(len.value) * 60; go.textContent = "Finish early";
    tick = setInterval(() => { if (!out.isConnected) { clearInterval(tick); return; } left--; show(); if (left <= 0) stop(true); }, 1000);
  } }, "Start sprint");
  len.addEventListener("change", () => { if (!tick) { left = total = Number(len.value) * 60; show(); } });
  return h("section", { class: "card bl-card bl-timer" }, h("div", null, h("h3", null, "Focus sprint"), h("p", { class: "bl-sub" }, "Work on one thing. Minutes are added to your streak and skill.")), out, h("div", { class: "bl-row" }, len, skillSel), go);
}

// ---------- Studios ----------
// v2.22 Coding, Image and Video generation moved to their own place, Studio (/studio). Build Lab keeps the tools that
// turn a goal into practice: study methods, 3D models and focus.
function studiosTab() {
  const items = [
    ["/methods", "bulb", "Study methods lab", "Active recall, Feynman, spaced reviews, Cornell notes and an exam countdown.", "#065f46,#10b981"],
    ["/3d-lab", "cube", "3D Lab", "Turn and explore 3D models, or have Simrah build a labelled scene.", "#4f46e5,#06b6d4"],
    ["/focus", "target", "Focus sprint room", "A calm timer that keeps your screen awake for deep work.", "#0f766e,#7c5cff"],
  ];
  return h("div", { class: "stack" },
    h("div", { class: "bl-grid" }, items.map(([href, ic, t, d, g]) => h("a", { class: "bl-studio", href, "data-link": "", style: { "--g": g.split(",")[0], "--g2": g.split(",")[1] } }, h("span", { class: "bl-studio-ic" }, icon(ic)), h("b", null, t), h("small", null, d), h("span", { class: "bl-open" }, "Open ", icon("next"))))),
    h("a", { class: "bl-moved", href: "/studio", "data-link": "" }, h("span", { class: "bl-studio-ic" }, icon("palette")), h("span", null, h("b", null, "Looking for Coding, Image or Video?"), h("small", null, "They now live in Studio, with their own workspace.")), icon("next")));
}

// ---------- Ideas ----------
function ideasTab(ctx) {
  const input = h("textarea", { class: "input", rows: 2, maxlength: 300, placeholder: "An app, a business, a project, a fix for a problem you've noticed…" });
  const add = () => { const t = input.value.trim(); if (!t) return; db().ideas.unshift({ id: uid(), t, star: false, at: Date.now() }); commit(); ctx.go("ideas"); };
  const rows = [...db().ideas].sort((a, b) => b.star - a.star || b.at - a.at).map((i) => h("div", { class: "bl-item" },
    h("button", { type: "button", class: "bl-star" + (i.star ? " on" : ""), "aria-label": i.star ? "Unstar idea" : "Star idea", "aria-pressed": String(i.star), onclick: () => { i.star = !i.star; commit(); ctx.go("ideas"); } }, icon("star")),
    h("span", { class: "bl-grow" }, h("b", null, i.t), h("small", null, new Date(i.at).toLocaleDateString())),
    btn("Make a plan", () => { try { sessionStorage.setItem("buildlab.prefill", i.t); } catch { /* ignore */ } ctx.go("goals"); toast("Idea sent to the goal planner"); }, "btn soft small", "sparkle"),
    btn("Add to board", () => { db().board.push({ id: uid(), t: i.t.slice(0, 120), col: "todo" }); commit(); toast("Added to the board"); }, "btn ghost small"),
    h("button", { type: "button", class: "bl-x", "aria-label": "Delete idea", onclick: () => { db().ideas = db().ideas.filter((x) => x !== i); commit(); ctx.go("ideas"); } }, "×")));
  return h("div", { class: "bl-stack" }, h("section", { class: "card bl-card" }, h("h3", null, "Idea vault"), h("label", { class: "field" }, h("span", null, "New idea"), input), btn("Save idea", add, "btn", "plus")), h("div", { class: "bl-list" }, rows.length ? rows : empty("Your best ideas start as one line. Add the first.")));
}

// ---------- Board ----------
function boardTab(ctx) {
  const COLS = [["todo", "To do"], ["doing", "Doing"], ["done", "Done"]];
  const input = h("input", { class: "input", maxlength: 120, placeholder: "Add a task, e.g. Sketch the home screen", "aria-label": "New task" });
  const add = () => { const t = input.value.trim(); if (!t) return; db().board.push({ id: uid(), t, col: "todo" }); commit(); ctx.go("board"); };
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") add(); });
  const move = (c, d) => { const i = COLS.findIndex((x) => x[0] === c.col); c.col = COLS[Math.max(0, Math.min(2, i + d))][0]; if (c.col === "done") { window.simrahFx?.confetti(); c.doneAt = Date.now(); } commit(); ctx.go("board"); };
  return h("div", { class: "bl-stack" }, h("div", { class: "bl-row" }, input, btn("Add", add, "btn", "plus")),
    h("div", { class: "bl-board" }, COLS.map(([k, name]) => { const cards = db().board.filter((c) => c.col === k); return h("section", { class: "bl-col", "data-col": k }, h("header", null, h("b", null, name), h("span", null, String(cards.length))),
      cards.length ? cards.map((c) => h("div", { class: "bl-card-mini" }, h("span", null, c.t), h("div", { class: "bl-mini-actions" }, k !== "todo" ? h("button", { type: "button", "aria-label": "Move back", onclick: () => move(c, -1) }, "←") : null, k !== "done" ? h("button", { type: "button", "aria-label": "Move forward", onclick: () => move(c, 1) }, "→") : null, h("button", { type: "button", "aria-label": "Delete task", onclick: () => { db().board = db().board.filter((x) => x !== c); commit(); ctx.go("board"); } }, "×")))) : empty(k === "todo" ? "Nothing queued." : k === "doing" ? "Keep this to one or two." : "Finished work shows up in your portfolio.")); })));
}

// ---------- Habits ----------
function habitRow(x, ctx, compact = false) {
  const today = dayKey(), done = !!x.days[today];
  const week = [...Array(7)].map((_, i) => { const k = shift(i - 6); return h("i", { class: x.days[k] ? "on" : "", title: k }); });
  let s = 0; for (let i = x.days[today] ? 0 : 1; x.days[shift(-i)]; i++) s++;
  return h("div", { class: "bl-item bl-habit" + (done ? " done" : "") },
    h("button", { type: "button", class: "bl-tick", "aria-pressed": String(done), "aria-label": `${x.name}: ${done ? "done today" : "mark done"}`, onclick: () => { if (done) delete x.days[today]; else { x.days[today] = 1; if (s + 1 >= 3) window.simrahFx?.confetti(); } commit(); ctx.go(compact ? "today" : "habits"); } }, done ? icon("check") : null),
    h("span", { class: "bl-grow" }, h("b", null, x.name), h("small", null, s ? `${s}-day streak` : "Not started")), h("span", { class: "bl-dots", "aria-hidden": "true" }, week),
    compact ? null : h("button", { type: "button", class: "bl-x", "aria-label": `Delete ${x.name}`, onclick: () => { db().habits = db().habits.filter((y) => y !== x); commit(); ctx.go("habits"); } }, "×"));
}
function habitsTab(ctx) {
  const input = h("input", { class: "input", maxlength: 60, placeholder: "e.g. Code for 30 minutes", "aria-label": "New habit" });
  const add = () => { const t = input.value.trim(); if (!t) return; db().habits.push({ id: uid(), name: t, days: {} }); commit(); ctx.go("habits"); };
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") add(); });
  const sample = ["Study for 30 minutes", "Practise a skill", "Read for 15 minutes", "Review yesterday's notes"];
  return h("div", { class: "bl-stack" }, h("div", { class: "bl-row" }, input, btn("Add habit", add, "btn", "plus")), h("div", { class: "bl-list" }, db().habits.length ? db().habits.map((x) => habitRow(x, ctx)) : [empty("Small habits beat big plans. Start with one."), h("div", { class: "bl-chips" }, sample.map((t) => btn(t, () => { db().habits.push({ id: uid(), name: t, days: {} }); commit(); ctx.go("habits"); }, "bl-chip")))]));
}

// ---------- Skills ----------
function skillsTab(ctx) {
  const name = h("input", { class: "input", maxlength: 50, placeholder: "e.g. JavaScript, Public speaking, Excel", "aria-label": "New skill" });
  const add = () => { const t = name.value.trim(); if (!t) return; db().skills.push({ id: uid(), name: t, level: 1, mins: 0 }); commit(); ctx.go("skills"); };
  name.addEventListener("keydown", (e) => { if (e.key === "Enter") add(); });
  const LV = ["Beginner", "Learning", "Capable", "Strong", "Expert"];
  return h("div", { class: "bl-stack" }, h("div", { class: "bl-row" }, name, btn("Add skill", add, "btn", "plus")),
    h("div", { class: "bl-list" }, db().skills.length ? db().skills.map((s) => h("div", { class: "bl-item bl-skill" },
      h("span", { class: "bl-grow" }, h("b", null, s.name), h("small", null, `${LV[s.level - 1]} · ${Math.round((s.mins || 0) / 6) / 10} h practised`), h("span", { class: "bl-level", role: "img", "aria-label": `Level ${s.level} of 5` }, [1, 2, 3, 4, 5].map((n) => h("i", { class: n <= s.level ? "on" : "" })))),
      h("div", { class: "bl-stepper" }, h("button", { type: "button", "aria-label": `Lower ${s.name} level`, onclick: () => { s.level = Math.max(1, s.level - 1); commit(); ctx.go("skills"); } }, "−"), h("button", { type: "button", "aria-label": `Raise ${s.name} level`, onclick: () => { s.level = Math.min(5, s.level + 1); commit(); if (s.level === 5) window.simrahFx?.confetti(); ctx.go("skills"); } }, "+")),
      h("button", { type: "button", class: "bl-x", "aria-label": `Delete ${s.name}`, onclick: () => { db().skills = db().skills.filter((x) => x !== s); commit(); ctx.go("skills"); } }, "×"))) : empty("List the skills you are building. Focus sprints add practice hours to them.")));
}

// ---------- Canvas ----------
function canvasTab() {
  const F = [["problem", "The problem", "Who struggles with what?"], ["audience", "Who it's for", "Be specific. A real group of people."], ["solution", "Your idea", "What will you make, in one or two sentences?"], ["value", "Why it's better", "What makes it worth choosing?"], ["first", "First small step", "Something you can do this week."], ["proof", "How you'll know it works", "One number or one story of success."]];
  const c = db().canvas;
  const cells = F.map(([k, t, ph]) => { const a = h("textarea", { class: "input", rows: 3, maxlength: 400, placeholder: ph, "aria-label": t }); a.value = c[k] || ""; a.addEventListener("input", () => { c[k] = a.value; commit(); }); return h("label", { class: "bl-cell" }, h("b", null, t), a); });
  return h("div", { class: "bl-stack bl-canvas" }, h("p", { class: "bl-sub" }, "A one-page plan you can show a teacher, a mentor or a friend. It saves as you type."), h("div", { class: "bl-cells" }, cells), btn("Print or save as PDF", () => window.print(), "btn soft", "download"));
}

// ---------- Portfolio ----------
function portfolioTab(ctx) {
  const proofs = [...ctx.plans.flatMap((p) => (p.phases || p.weeks || []).flatMap((ph) => (ph.actions || []).filter((a) => a.evidence).map((a) => ({ t: a.evidence, src: `${p.title} · ${a.title}`, at: 0 })))),
    ...db().board.filter((c) => c.col === "done").map((c) => ({ t: c.t, src: "Build board", at: c.doneAt || 0 })), ...db().proofs.map((p) => ({ ...p, src: "Added by you", own: p }))];
  const input = h("input", { class: "input", maxlength: 200, placeholder: "Something you made, finished or learned", "aria-label": "Add proof" });
  const add = () => { const t = input.value.trim(); if (!t) return; db().proofs.unshift({ t, at: Date.now() }); commit(); ctx.go("portfolio"); };
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") add(); });
  const doc = () => ({ title: `${state.user?.name || "My"} build portfolio`, kind: "Build Lab · proof of progress", blocks: [para(`Streak: ${streakOf(activeDays())} days · Practice this week: ${weekMinutes()} min`), heading("Skills", 3), ...(db().skills.length ? db().skills.map((s) => para(`${s.name} · level ${s.level} of 5`)) : [para("None listed yet.")]), heading("Proof of progress", 3), ...(proofs.length ? proofs.map((p) => para(`${p.t}\n${p.src}`)) : [para("None yet.")])] });
  return h("div", { class: "bl-stack" }, h("p", { class: "bl-sub" }, "Everything you've finished, in one place. Use it for a CV, an application or an interview."), h("div", { class: "bl-row" }, input, btn("Add", add, "btn", "plus")), exportButton(doc, { label: "Save portfolio as PDF or Word" }),
    h("div", { class: "bl-list" }, proofs.length ? proofs.map((p) => h("div", { class: "bl-item" }, h("span", { class: "bl-grow" }, h("b", null, p.t), h("small", null, p.src)), p.own ? h("button", { type: "button", class: "bl-x", "aria-label": "Delete proof", onclick: () => { db().proofs = db().proofs.filter((x) => x !== p.own); commit(); ctx.go("portfolio"); } }, "×") : null)) : empty("Finish a board task or add a win, and it appears here.")));
}

export async function buildLab({ main, setTitle }) {
  setTitle("Build Lab", "/grow");
  if (!document.getElementById("buildlab-style")) document.head.append(h("link", { id: "buildlab-style", rel: "stylesheet", href: "/css/buildlab.css?v=2.7.0" }));
  main.className = "main wide buildlab";
  store = null;
  const q = new URLSearchParams(location.search).get("tab");
  let tab = TABS.some((t) => t[0] === q) ? q : (() => { try { return sessionStorage.getItem("buildlab.tab"); } catch { return null; } })() || "today";
  if (!TABS.some((t) => t[0] === tab)) tab = "today";
  const ctx = { plans: [], next: null, go: (t) => { tab = t; try { sessionStorage.setItem("buildlab.tab", t); } catch { /* ignore */ } paint(); window.scrollTo?.({ top: 0 }); } };
  const body = h("div", { class: "bl-body" }), nav = h("nav", { class: "bl-tabs", "aria-label": "Build Lab sections", role: "tablist" });
  main.replaceChildren(nav, body);
  // Plans give "next best step" and portfolio proof; the hub still works offline without them.
  api.get("/api/growth", { noOffline: true }).then((d) => {
    ctx.plans = d.plans || [];
    const pl = ctx.plans.find((p) => p.status === "active");
    const act = pl && (pl.phases || pl.weeks || []).flatMap((ph) => ph.actions || []).find((a) => !a.done);
    ctx.next = act ? { plan: pl, action: act } : null;
    if (tab === "today" || tab === "portfolio") paint();
  }).catch(() => {});
  function paint() {
    nav.replaceChildren(...TABS.map(([k, n, ic]) => h("button", { type: "button", role: "tab", class: k === tab ? "on" : "", "aria-selected": String(k === tab), onclick: () => ctx.go(k) }, icon(ic), n)));
    nav.querySelector(".on")?.scrollIntoView?.({ inline: "center", block: "nearest" });
    const view = { today: () => todayTab(ctx), studios: studiosTab, ideas: () => ideasTab(ctx), board: () => boardTab(ctx), habits: () => habitsTab(ctx), skills: () => skillsTab(ctx), canvas: canvasTab, portfolio: () => portfolioTab(ctx) }[tab];
    if (tab === "goals") { const host = h("div"); body.replaceChildren(host); growthStudio({ main, setTitle, host }); return; }
    body.replaceChildren(view());
  }
  paint();
}
