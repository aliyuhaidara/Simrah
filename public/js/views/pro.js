// v2.93 Professional Center: the front page for working people, finding a certification, and a course's own page: how ready you are,
// what to do today, the syllabus with its lessons, past questions, mocks, files and videos.
import { api } from "../api.js";
import { go, state } from "../main.js";
import { h, icon, scene, sceneFor, sheet, toast, skeleton } from "../ui.js";
import { stop as stopVoice } from "../voice.js";
import { videoShelf } from "./videos.js";

export const css = () => { if (!document.getElementById("pro-style")) document.head.append(h("link", { id: "pro-style", rel: "stylesheet", href: "/css/pro.css?v=2.93.1" })); };
export const nice = (d, o = { day: "numeric", month: "long" }) => new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString("en-GB", o);
export const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
export function page(ctx, title, back = "/pro", cls = "") { css(); ctx.setTitle(title, back); ctx.main.className = `main prc-main ${cls}`; ctx.onCleanup?.(() => stopVoice()); return ctx.main; }
export const btn = (label, ic, onclick, cls = "soft") => h("button", { class: `btn ${cls}`, type: "button", onclick }, ic ? icon(ic) : null, label);
export const linkBtn = (label, ic, href, cls = "soft") => h("a", { class: `btn ${cls}`, href, "data-link": "" }, ic ? icon(ic) : null, label);
export const loading = (t) => !t ? skeleton("page") : h("div", { class: "prc-load", role: "status" }, scene(sceneFor(t), { size: 200 }), h("p", null, t));
export const trouble = (e, again) => h("div", { class: "prc-card prc-empty" }, icon("cloud"), h("p", null, e?.message || "This couldn't be opened."), again ? btn("Try again", "refresh", again) : null);
export const row = (href, ic, title, sub, end = null) => h("a", { class: "prc-row", href, "data-link": "" }, h("i", null, icon(ic)), h("span", { class: "grow" }, h("b", null, title), sub ? h("small", null, sub) : null), end || icon("next"));
/** Runs a button's job once at a time and says what went wrong. */
export async function act(button, fn, busy = "") { const was = [...button.childNodes]; button.disabled = true; if (busy) button.replaceChildren(busy); try { return await fn(); } catch (e) { toast(e.message, "bad"); return undefined; } finally { button.disabled = false; if (busy) button.replaceChildren(...was); } }
const TABS = [["/pro", "Today", "home"], ["/pro/find", "Find", "search"], ["/pro/map", "Career", "compass"], ["/pro/licences", "Licences", "shield"]];
export const tabs = (at) => h("nav", { class: "prc-tabs", "aria-label": "Professional Center" }, TABS.map(([href, t, ic]) => h("a", { href, "data-link": "", class: href === at ? "on" : "", "aria-current": href === at ? "page" : null }, icon(ic), t)));

/** The syllabus as one strip: each topic is as wide as its share of the marks, and highlighted as far as it is ready. */
export function strip(topics, { onpick = null } = {}) {
  const known = topics.filter((t) => t.weight > 0), avg = known.length ? known.reduce((n, t) => n + t.weight, 0) / known.length : 1;
  return h("div", { class: "prc-strip", role: onpick ? "group" : "img", "aria-label": `Readiness by topic: ${topics.map((t) => `${t.title} ${t.ready}%`).join(", ")}` }, topics.map((t) => h(onpick ? "button" : "i", { type: onpick ? "button" : null, title: `${t.title}: ${t.ready}% ready`, "aria-label": onpick ? `${t.title}: ${t.ready}% ready` : null, style: { "--w": t.weight > 0 ? t.weight : avg, "--r": `${t.ready}%` }, onclick: onpick ? () => onpick(t) : null })));
}
export const levelPill = (level, says) => h("span", { class: `prc-pill ${level}` }, says);
const daysText = (d) => (d === null || d === undefined ? "" : d < 0 ? "Exam date has passed" : d === 0 ? "Exam today" : d === 1 ? "Exam tomorrow" : `${d} days to the exam`);
/** Asks an administrator for a course that isn't built yet. */
export async function askFor(c, button) { const r = await act(button, () => api.post("/api/pro/want", { cred: c.cred || "", name: c.name, body: c.body || "" }, { quiet: true })); if (r) { button.disabled = true; button.replaceChildren(icon("check"), "Asked for"); toast("Asked for. We'll tell you when it's ready.", "good"); } }

const skillCard = (c) => h("a", { class: "prc-skill", href: `/pro/c/${c.id}`, "data-link": "" }, icon(c.icon), h("b", null, c.name), h("small", null, c.about));
const credRow = (c) => h("article", { class: "prc-cred" }, h("div", null, h("b", null, c.name), h("small", null, c.body, c.required ? " · needed to practise" : "")), c.why ? h("p", null, c.why) : null,
  h("div", { class: "prc-acts" }, c.course ? linkBtn("Start preparing", "target", `/pro/c/${c.course}`, "") : (() => { const b = btn(c.asked ? "Asked for" : "Ask for this course", c.asked ? "check" : "bell", () => askFor(c, b)); b.disabled = !!c.asked; return b; })(), c.url ? h("a", { class: "btn ghost", href: c.url, target: "_blank", rel: "noopener" }, icon("globe"), /placng\.org/.test(c.url) ? "The law behind it" : "Official site") : null));

export async function proHub(ctx) {
  const main = page(ctx, "Professional Center", "/home"); main.replaceChildren(tabs("/pro"), loading());
  let d; try { d = await api.get("/api/pro", { quiet: true }); } catch (e) { main.replaceChildren(tabs("/pro"), trouble(e, () => proHub(ctx))); return; }
  const first = d.courses[0], next = first?.next[0], on = (f) => state.config?.features?.[f] !== false;
  const hero = first ? h("section", { class: "prc-hero" }, h("p", { class: "prc-over" }, daysText(first.daysLeft) || first.name), h("h1", null, next ? next.title : "You're up to date"), h("p", null, next ? `${next.sub}${first.daysLeft != null ? ` · ${first.name}` : ""}` : `${first.name}: ${first.says.toLowerCase()}`), linkBtn(next ? "Do this now" : "Open the course", next?.icon || "book", next?.href || `/pro/c/${first.id}`, ""))
    : h("section", { class: "prc-hero" }, h("p", { class: "prc-over" }, d.job || "For working people"), h("h1", null, "Know when you're ready"), h("p", null, "Pick a certification or a skill. Learn it in small steps, practise real questions, and see how ready you are topic by topic."), linkBtn("Find your course", "search", "/pro/find", ""));
  const tools = [["/promotion", "trend", "Promotion exams", "promotion"], ["/jobs", "briefcase", "Jobs", "career"], ["/cv", "paper", "CV Studio", "career"], ["/toolkit", "layers", "Career toolkit", "career"], ["/ai-proof", "shield", "AI-proof plan", "career"], ["/skill-hub", "bolt", "Free courses", "skillHub"], ["/growth", "wand", "Build Lab", "growth"], ["/certs", "award", "Fees and routes", "career"]].filter((t) => on(t[3]));
  main.replaceChildren(tabs("/pro"), hero,
    d.licences.length ? h("section", { class: "prc-sec" }, d.licences.map((l) => row("/pro/licences", "bell", l.daysLeft < 0 ? `${l.name} has run out` : l.daysLeft === 0 ? `${l.name} runs out today` : `${l.name}: ${plural(l.daysLeft, "day")} left`, "Check your CPD and renew"))) : null,
    d.courses.length ? h("section", { class: "prc-sec" }, h("h2", null, "Your courses"), d.courses.map((c) => h("a", { class: "prc-mine", href: `/pro/c/${c.id}`, "data-link": "" }, h("b", { class: "prc-num" }, String(c.ready), h("sup", null, "%")), h("span", { class: "grow" }, h("b", null, c.name), h("small", null, [c.says, daysText(c.daysLeft)].filter(Boolean).join(" · "))), icon("next")))) : null,
    d.open.length ? h("section", { class: "prc-sec" }, h("h2", null, "Certifications and licences"), d.open.filter((c) => !d.courses.some((m) => m.id === c.id)).slice(0, 6).map((c) => row(`/pro/c/${c.id}`, "award", c.name, c.body)), row("/pro/find", "search", "See all", "Search by name, body or job")) : null,
    h("section", { class: "prc-sec" }, h("h2", null, "Career skills"), h("div", { class: "prc-skills" }, d.skills.map(skillCard))),
    d.map ? row("/pro/map", "compass", `Your route to ${d.map.to}`, `${d.map.done} of ${d.map.total} steps${d.map.next ? ` · next: ${d.map.next}` : ""}`) : row("/pro/map", "compass", "Change or grow your career", "Get an honest route from your job today to the one you want"),
    d.suggested.some((c) => !c.course) ? h("section", { class: "prc-sec" }, h("h2", null, d.job ? "For your work" : "Suggested for you"), d.suggested.filter((c) => !c.course).slice(0, 3).map(credRow)) : null,
    h("section", { class: "prc-sec" }, h("h2", null, "Career tools"), h("div", { class: "prc-tools" }, tools.map(([href, ic, t]) => h("a", { href, "data-link": "" }, icon(ic), t)))));
}

export async function proFind(ctx) {
  const main = page(ctx, "Find a course"), q = h("input", { class: "input", type: "search", placeholder: "ICAN, nursing licence, project management…", "aria-label": "Search courses", value: ctx.query?.get("q") || "" }), out = h("div", { class: "prc-sec" }); let turn = 0, timer;
  main.replaceChildren(tabs("/pro/find"), h("label", { class: "prc-search" }, icon("search"), q), out);
  const run = async () => {
    const my = ++turn, text = q.value.trim(); if (!out.childElementCount) out.replaceChildren(loading("Looking…"));
    try {
      const d = await api.get(`/api/pro/catalogue?q=${encodeURIComponent(text)}`, { quiet: true }); if (my !== turn) return; const own = { cred: "", name: text, body: "" }, ask = btn(`Ask for “${text}”`, "bell", () => askFor(own, ask));
      out.replaceChildren(...[d.courses.length ? h("h2", null, "Ready to study") : null, ...d.courses.map((c) => row(`/pro/c/${c.id}`, c.icon, c.name, c.kind === "skill" ? c.about : c.body)), d.directory.some((c) => !c.course) ? h("h2", null, text ? "In the directory" : "Suggested certifications") : null, ...d.directory.filter((c) => !c.course).map(credRow),
        text.length > 2 && !d.directory.length ? h("div", { class: "prc-card prc-empty" }, h("p", null, d.courses.length ? "Looking for something else?" : `“${text}” isn't here yet. Ask for it and we'll build it from the body's own syllabus.`), ask) : null].filter(Boolean));
    } catch (e) { if (my === turn) out.replaceChildren(trouble(e, run)); }
  };
  q.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(run, 300); }); run();
}

/* ---------- one course ---------- */
function settings(d, redraw) {
  return sheet("Your exam", (close) => {
    const date = h("input", { class: "input", type: "date", value: d.examDate || "", min: new Date().toISOString().slice(0, 10) }), mins = h("select", { class: "input" }, [10, 20, 30, 45, 60, 90, 120].map((m) => h("option", { value: m, selected: m === d.minutes }, `${m} minutes a day`))), picks = d.papers.map((p) => ({ id: p.id, el: h("input", { type: "checkbox", checked: p.sitting }) , p }));
    const save = btn("Save", null, () => act(save, async () => { const on = picks.filter((x) => x.el.checked).map((x) => x.id); if (!on.length) throw new Error("Choose at least one paper."); const r = await api.post(`/api/pro/courses/${d.id}/join`, { examDate: date.value, minutes: Number(mins.value), papers: on.length === picks.length ? [] : on }, { quiet: true }); close(true); redraw(r); }), "");
    return h("div", { class: "prc-form" }, h("label", null, h("span", null, "Exam date (leave empty if you don't know yet)"), date), h("label", null, h("span", null, "Time you can give"), mins), picks.length > 1 ? h("fieldset", null, h("legend", null, "Papers you are sitting"), picks.map((x) => h("label", { class: "prc-tick" }, x.el, h("span", null, [x.p.code, x.p.name].filter(Boolean).join(" · "))))) : null, save,
      d.joined ? btn("Take this off my list", "trash", async () => { try { await api.del(`/api/pro/courses/${d.id}/join`); close(false); toast("Taken off your list. Your progress is kept."); go("/pro"); } catch (e) { toast(e.message, "bad"); } }, "ghost") : null);
  }, { cls: "prc-sheet" });
}
export function startMock(d, p) {
  return sheet(p.code || p.name, (close) => { const m = Math.min(p.mcq, p.exam.mcq), w = Math.min(p.written, p.exam.written), full = p.exam.mcq + p.exam.written * 12, minutes = Math.max(5, Math.round(p.exam.minutes * Math.min(1, full ? (m + w * 12) / full : 1))), b = btn("Start the clock", "clock", () => act(b, async () => { const r = await api.post(`/api/pro/courses/${d.id}/mock`, { paper: p.id }, { quiet: true, noOffline: true }); close(true); go(`/pro/mock/${r.id}`); }), "");
    return h("div", { class: "prc-form" }, h("p", null, h("b", null, `${[m ? plural(m, "question") : "", w ? `${w} written` : ""].filter(Boolean).join(" and ")} in ${plural(minutes, "minute")}. Pass mark ${p.exam.pass}%.`)), p.exam.format ? h("p", { class: "muted" }, `The real paper: ${p.exam.format}`) : null, p.exam.est && d.kind !== "skill" ? h("p", { class: "muted" }, "The time or pass mark here is Simrah's estimate. Confirm both with the certifying body.") : null, h("p", { class: "muted" }, "The clock keeps running if you leave. Your answers are saved as you go, and marked when you finish."), b); }, { cls: "prc-sheet" });
}
/** What one topic holds: lessons first, then practice. */
function topicBox(d, t, openIt) {
  const box = h("details", { class: "prc-topic", id: `t-${t.id}`, open: openIt }, h("summary", null, h("span", { class: "grow" }, h("b", null, t.title), h("small", null, [t.weight ? `${t.weight}% of the marks` : "", t.lessons.length ? `${t.lessons.filter((l) => l.done).length} of ${plural(t.lessons.length, "lesson")}` : "", t.answered ? `${t.right} of ${t.answered} right` : ""].filter(Boolean).join(" · ") || "Coming soon")), h("span", { class: "prc-mark", style: { "--r": `${t.ready}%` } }, `${t.ready}%`)),
    h("div", null, t.lessons.map((l) => h("a", { class: `prc-les ${l.done ? "done" : ""}`, href: `/pro/lesson/${l.id}`, "data-link": "" }, icon(l.done ? "check" : "book"), h("span", { class: "grow" }, l.title), l.done ? h("small", null, `${l.score}%`) : l.fresh ? h("small", null, "New") : null)), t.coming ? h("p", { class: "muted" }, `${plural(t.coming, "more lesson")} being prepared.`) : null,
      t.questions ? linkBtn(`Practise this topic (${plural(t.questions, "question")})`, "pencil", `/pro/c/${d.id}/practice?mode=topic&topic=${t.id}`) : null, t.outcomes.length ? h("details", { class: "prc-out" }, h("summary", null, "What the syllabus expects"), h("ul", null, t.outcomes.map((o) => h("li", null, o)))) : null)); return box;
}
const week = (trail, ready) => { const k = Object.keys(trail || {}).sort(), cut = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10), was = k.filter((x) => x <= cut).pop() || k[0]; const n = was ? ready - trail[was] : 0; return n > 0 ? `Up ${n} points since ${nice(was)}` : ""; };

export async function proCourse(ctx) {
  const main = page(ctx, "Course"); main.replaceChildren(loading()); let d; try { d = await api.get(`/api/pro/courses/${ctx.params.id}`, { quiet: true }); } catch (e) { main.replaceChildren(trouble(e, () => proCourse(ctx))); return; }
  ctx.setTitle(d.name, "/pro"); const prac = (mode, label, ic, extra = "") => h("a", { href: `/pro/c/${d.id}/practice?mode=${mode}${extra}`, "data-link": "" }, icon(ic), label);
  const draw = (x) => {
    d = x; const sit = d.papers.filter((p) => p.sitting), rest = d.papers.filter((p) => !p.sitting), qs = sit.reduce((n, p) => n + p.mcq + p.written, 0), written = sit.reduce((n, p) => n + p.written, 0), missed = sit.flatMap((p) => p.topics).reduce((n, t) => n + t.missed, 0), started = d.level !== "new", mocks = d.papers.filter((p) => p.canMock), cert = d.certificate || {};
    const jump = (t) => { const el = document.getElementById(`t-${t.id}`); if (el) { el.closest(".prc-paper")?.setAttribute("open", ""); el.open = true; el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" }); } };
    const paper = (p) => h("details", { class: "prc-paper", open: sit.length === 1 || p === sit[0] }, h("summary", null, h("span", { class: "grow" }, h("b", null, [p.code, p.name].filter(Boolean).join(" · ")), h("small", null, p.says)), h("b", null, `${p.ready}%`)), p.topics.map((t) => topicBox(d, t, false)), !p.topics.length ? h("p", { class: "muted" }, "The topics of this paper are being prepared.") : null);
    main.replaceChildren(...[!d.live ? h("p", { class: "prc-note" }, "Draft: only administrators see this course.") : null,
      h("section", { class: "prc-head" }, h("h1", null, d.name), h("p", { class: "muted" }, d.kind === "skill" ? d.about : d.body),
        h("div", { class: "prc-ready" }, h("b", null, String(d.ready), h("sup", null, "%")), h("div", { class: "grow" }, levelPill(d.level, d.says), h("small", null, started ? week(d.trail, d.ready) || "ready, by the syllabus" : "Take the first check to see where you stand"))),
        sit.map((p) => h("div", { class: "prc-striprow" }, sit.length > 1 ? h("small", null, p.code || p.name) : null, strip(p.topics, { onpick: jump }))),
        h("button", { class: "prc-date", type: "button", onclick: () => settings(d, draw) }, icon("calendar"), h("span", { class: "grow" }, d.examDate ? `${daysText(d.daysLeft)} · ${nice(d.examDate, { day: "numeric", month: "short", year: "numeric" })}` : d.kind === "skill" ? "Set a finish date" : "Set your exam date"), h("small", null, d.plan.perWeek ? `${plural(d.plan.perWeek, "lesson")} a week` : "Change"))),
      d.plan.today.length ? h("section", { class: "prc-sec" }, h("h2", null, "Today"), h("ol", { class: "prc-today" }, d.plan.today.map((s) => h("li", null, s.id === "mock" ? h("button", { type: "button", onclick: () => startMock(d, d.papers.find((p) => s.href.endsWith(p.id))) }, icon(s.icon), h("span", { class: "grow" }, h("b", null, s.title), h("small", null, s.sub)), icon("next")) : h("a", { href: s.href, "data-link": "" }, icon(s.icon), h("span", { class: "grow" }, h("b", null, s.title), h("small", null, s.sub)), icon("next")))))) : null,
      cert.id ? row(`/cert/${cert.id}`, "award", d.kind === "skill" ? "Your certificate" : "Your certificate of preparation", "Open, share or print it") : null,
      h("section", { class: "prc-sec" }, h("h2", null, "The syllabus"), sit.map(paper), rest.length ? h("details", { class: "prc-out" }, h("summary", null, `Papers you are not sitting now (${rest.length})`), rest.map(paper)) : null),
      qs ? h("section", { class: "prc-sec" }, h("h2", null, "Practise"), h("div", { class: "prc-tools" }, prac("mix", "Mixed questions", "shuffle"), missed ? prac("missed", `Missed (${missed})`, "refresh") : null, written ? prac("written", "Written answers", "pencil") : null, d.past.length ? prac("past", "Past questions", "paper") : null),
        d.past.length > 1 ? h("div", { class: "prc-chips" }, d.past.slice(0, 16).map((y) => h("a", { href: `/pro/c/${d.id}/practice?mode=past&year=${encodeURIComponent(y.year)}&source=${encodeURIComponent(y.source)}&n=30`, "data-link": "" }, [y.source, y.year].filter(Boolean).join(" "), h("small", null, String(y.n))))) : null) : null,
      mocks.length ? h("section", { class: "prc-sec" }, h("h2", null, "Timed mock exams"), mocks.map((p) => h("button", { class: "prc-row", type: "button", onclick: () => (d.open ? go(`/pro/mock/${d.open}`) : startMock(d, p)) }, h("i", null, icon("clock")), h("span", { class: "grow" }, h("b", null, p.code || p.name), h("small", null, p.mock ? `Last mock ${p.mock.percent}% · pass mark ${p.exam.pass}%` : `Pass mark ${p.exam.pass}%`)), icon("next"))), d.mocks.length ? h("div", { class: "prc-chips" }, d.mocks.map((m) => h("a", { href: `/pro/mock/${m.id}`, "data-link": "" }, nice(m.at, { day: "numeric", month: "short" }), h("small", null, m.percent == null ? "marking" : `${m.percent}%`)))) : null) : null,
      videoShelf("cert", `prog-${d.id}`, { title: "Videos" }), d.cred ? videoShelf("cert", `cred-${d.cred}`, { title: "More videos", quiet: true }) : null,
      d.resources.length ? h("section", { class: "prc-sec" }, h("h2", null, "Files and links"), d.resources.map((r) => h("a", { class: "prc-row", href: r.file ? `/api/pro/resources/${r.id}/file` : r.url, target: r.file ? null : "_blank", rel: "noopener", download: r.file ? "" : null }, h("i", null, icon(r.file ? "download" : "globe")), h("span", { class: "grow" }, h("b", null, r.title), h("small", null, r.note || (r.file ? `${Math.max(0.1, r.bytes / 1048576).toFixed(1)} MB` : new URL(r.url).hostname)))))) : null,
      !cert.id && started && cert.left !== undefined && (cert.left || cert.mocks) ? h("p", { class: "muted" }, `For Simrah's certificate: ${[cert.left ? `finish ${plural(cert.left, "more lesson")}` : "", cert.mocks ? `pass ${cert.mocks === 1 ? "a timed mock" : `a mock in ${plural(cert.mocks, "paper")}`}` : ""].filter(Boolean).join(" and ")}.`) : null,
      h("details", { class: "prc-out prc-about" }, h("summary", null, "About this course"), d.kind === "skill" ? null : h("p", null, d.about), h("p", null, h("b", null, `${d.basis}. `), d.note || ""), d.sources.length ? h("ul", null, d.sources.map((s) => h("li", null, h("a", { href: s.url, target: "_blank", rel: "noopener" }, s.title || s.url)))) : null, d.url ? h("p", null, h("a", { href: d.url, target: "_blank", rel: "noopener" }, "Official site")) : null,
        h("p", null, "Readiness is Simrah's estimate from your lessons, your latest answers and your mocks, using the syllabus weights. It is a guide, not a promise."), d.kind === "skill" ? null : h("p", null, `Simrah is not ${d.body ? `part of ${d.body}` : "the certifying body"}. Register, and confirm fees, dates and rules, with the body itself.`)),
      state.user?.role === "admin" ? linkBtn("Edit this course", "pencil", `/admin/pro/${d.id}`) : null].filter(Boolean));
    if (ctx.query?.get("mock")) { const p = d.papers.find((y) => y.id === ctx.query.get("mock")); if (p?.canMock) { history.replaceState(history.state, "", `/pro/c/${d.id}`); ctx.query.delete("mock"); startMock(d, p); } }
  };
  draw(d);
}
