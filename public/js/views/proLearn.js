// v2.93 Professional Center: a lesson in small steps, practice with marking schemes, and timed mock exams.
import { api } from "../api.js";
import { confirmDialog, h, icon, sheet, toast } from "../ui.js";
import { say, stop as stopVoice } from "../voice.js";
import { videoShelf } from "./videos.js";
import { act, btn, linkBtn, loading, page, plural, trouble } from "./pro.js";

const paras = (t) => String(t || "").split(/\n+/).filter(Boolean).map((p) => h("p", null, p));
const LETTER = "ABCDEFGH";
/** "Something is wrong with this": goes to the administrators. */
export const reportBtn = (kind, ref) => btn("Report a mistake", "flag", () => sheet("What is wrong?", (close) => { const t = h("textarea", { class: "input", rows: 3, maxlength: 500, placeholder: "The answer should be… / This law has changed…", "aria-label": "What is wrong" }), b = btn("Send", null, () => act(b, async () => { await api.post("/api/pro/report", { kind, ref, note: t.value }, { quiet: true }); close(true); toast("Thank you. We'll check it.", "good"); }), ""); return h("div", { class: "prc-form" }, t, b); }, { cls: "prc-sheet" }), "ghost small");
/** One multiple-choice question. onpick(index) is called once; reveal shows the right one and why. */
function choices(q, onpick) {
  const bs = q.options.map((o, i) => h("button", { class: "prc-opt", type: "button", onclick: () => onpick(i) }, h("i", null, LETTER[i]), h("span", null, o))), box = h("div", { class: "prc-opts" }, bs);
  return { box, reveal(a, given) { bs.forEach((b, i) => { b.disabled = true; if (i === a) { b.classList.add("right"); b.append(icon("check")); } else if (i === given) { b.classList.add("wrong"); b.append(icon("close")); } }); }, select(i) { bs.forEach((b, j) => { b.classList.toggle("on", i === j); b.setAttribute("aria-pressed", String(i === j)); }); } };
}

/* ---------- a lesson ---------- */
export async function proLesson(ctx) {
  const main = page(ctx, "Lesson", "/pro", "prc-play"); main.replaceChildren(loading()); let l; try { l = await api.get(`/api/pro/lessons/${ctx.params.id}`, { quiet: true }); } catch (e) { main.replaceChildren(trouble(e, () => proLesson(ctx))); return; }
  ctx.setTitle(l.course.name, `/pro/c/${l.course.id}`);
  if (l.writing) { // v2.95 the first person to reach a lesson waits a moment while it is written, once, for everybody
    const wait = h("div", { class: "prc-card prc-empty", role: "status" }, loading("Preparing this lesson…"), h("h2", null, l.title), h("p", null, "You're the first to reach it. Simrah is writing it now. This can take a minute or two. The next one will be waiting for you."), linkBtn("Back to the course", "back", `/pro/c/${l.course.id}`, "ghost")); main.replaceChildren(wait);
    for (let i = 0; i < 80 && l.writing; i++) { await new Promise((r) => setTimeout(r, 3000)); if (!wait.isConnected) return; try { l = await api.get(`/api/pro/lessons/${ctx.params.id}`, { quiet: true, noOffline: true }); } catch (e) { if (e.status === 0) continue; main.replaceChildren(trouble(e, () => proLesson(ctx))); return; } }
    if (l.writing) { main.replaceChildren(trouble(new Error("This is taking longer than usual. Try again in a few minutes."), () => proLesson(ctx))); return; }
  }
  const b = l.body, cards = [];
  const text = (kick, title, body, speak) => cards.push({ kick, title, body, speak: speak ?? [title, ...body.map((x) => x.textContent)].join(". ") });
  text(l.topic?.title || "", l.title, [b.why ? h("p", { class: "prc-lead" }, b.why) : null, h("p", { class: "muted" }, `${plural(b.steps.length, "short step")}${b.example ? ", a worked example" : ""} and ${plural(b.check.length, "quick question")}.`), videoShelf("cert", `prog-${l.course.id}`, { title: "Watch", topic: l.title, quiet: true })].filter(Boolean), `${l.title}. ${b.why}`);
  b.steps.forEach((s, i) => text(`Step ${i + 1} of ${b.steps.length}`, s.h || l.title, paras(s.t)));
  if (b.example) text("Worked example", b.example.h, [h("div", { class: "prc-example" }, paras(b.example.t))]);
  if (b.terms.length) text("Words to know", "In plain English", [h("dl", { class: "prc-terms" }, b.terms.map((t) => [h("dt", null, t.w), h("dd", null, t.m)]))]);
  if (b.remember.length || b.traps.length || b.exam) text("Before the questions", "Remember this", [b.remember.length ? h("ul", { class: "prc-hl" }, b.remember.map((x) => h("li", null, h("mark", null, x)))) : null, b.traps.length ? h("div", null, h("h3", null, "Easy mistakes"), h("ul", null, b.traps.map((x) => h("li", null, x)))) : null, b.exam ? h("div", null, h("h3", null, "In the exam"), h("p", null, b.exam)) : null].filter(Boolean));
  const total = cards.length + b.check.length; let at = 0, right = 0; const top = h("div", { class: "prc-prog", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": total, "aria-label": "Lesson progress" }, h("i")), stage = h("div", { class: "prc-stage", tabindex: -1 }), foot = h("div", { class: "prc-foot" }); let talking = false;
  const move = (n) => { at = n; stopVoice(); talking = false; draw(); scrollTo({ top: 0 }); stage.focus({ preventScroll: true }); };
  const explain = () => sheet("Explain it more simply", (close) => { void close; const q = h("textarea", { class: "input", rows: 2, maxlength: 500, placeholder: "I don't understand why…", "aria-label": "What isn't clear" }), out = h("div", { class: "prc-answer" }), s = btn("Explain", "sparkle", () => act(s, async () => { out.replaceChildren(loading("Thinking of a simpler way…")); try { const r = await api.post(`/api/pro/lessons/${l.id}/ask`, { question: q.value }, { quiet: true, noOffline: true }); out.replaceChildren(...paras(r.answer), r.example ? h("div", { class: "prc-example" }, paras(r.example)) : "", r.try ? h("p", null, h("b", null, "Try this: "), r.try) : ""); } catch (e) { out.replaceChildren(); throw e; } }), ""); return h("div", { class: "prc-form" }, q, s, out); }, { cls: "prc-sheet" });
  async function finish() {
    const score = b.check.length ? Math.round((right / b.check.length) * 100) : 100; stage.replaceChildren(loading("Saving…")); foot.replaceChildren(); let r = null; try { r = await api.post(`/api/pro/lessons/${l.id}/done`, { score }, { quiet: true, noOffline: true }); } catch (e) { stage.replaceChildren(h("div", { class: "prc-card prc-empty" }, icon("cloud"), h("p", null, `You finished with ${right} of ${b.check.length} right, but it couldn't be saved: ${e.message}`), btn("Try again", "refresh", finish))); return; }
    stage.replaceChildren(h("div", { class: "prc-done" }, h("p", { class: "prc-over" }, "Lesson finished"), h("h1", null, `${right} of ${b.check.length} right`), h("p", null, score >= 70 ? "Good. This one is settling in." : "Worth another look tomorrow. A second pass is where it sticks."), h("p", { class: "muted" }, `You are now ${r.ready}% ready for ${l.course.name}.`)));
    foot.replaceChildren(...[r.next ? linkBtn("Next lesson", "next", `/pro/lesson/${r.next.id}`, "") : linkBtn("Back to the course", "check", `/pro/c/${l.course.id}`, ""), l.topic?.questions ? linkBtn("Practise this topic", "pencil", `/pro/c/${l.course.id}/practice?mode=topic&topic=${l.topic.id}`) : null].filter(Boolean));
  }
  function draw() {
    const pct = Math.round((at / total) * 100); top.firstChild.style.width = `${pct}%`; top.setAttribute("aria-valuenow", at);
    if (at >= total) return finish();
    if (at < cards.length) { const c = cards[at], listen = btn("Listen", "speaker", () => { if (talking) { stopVoice(); talking = false; listen.replaceChildren(icon("speaker"), "Listen"); return; } talking = true; listen.replaceChildren(icon("stop"), "Stop"); say(c.speak).catch(() => {}).finally(() => { if (listen.isConnected) { talking = false; listen.replaceChildren(icon("speaker"), "Listen"); } }); }, "soft small");
      stage.replaceChildren(h("article", { class: "prc-step" }, h("p", { class: "prc-over" }, c.kick), h(at ? "h2" : "h1", null, c.title), c.body, h("div", { class: "prc-mini" }, listen, l.ai && at ? btn("Explain it more simply", "sparkle", explain, "soft small") : null, at === cards.length - 1 ? reportBtn("lesson", l.id) : null)));
      foot.replaceChildren(...[at ? btn("Back", null, () => move(at - 1), "ghost") : null, btn(at === 0 ? "Start" : at === cards.length - 1 ? "Try the questions" : "Next", null, () => move(at + 1), "")].filter(Boolean)); return; }
    const i = at - cards.length, q = b.check[i], after = h("div", { class: "prc-after", role: "status" }), c = choices(q, (g) => { c.reveal(q.a, g); if (g === q.a) right++; after.replaceChildren(h("p", null, h("b", null, g === q.a ? "Right. " : "Not quite. "), q.why)); foot.replaceChildren(btn(i === b.check.length - 1 ? "Finish" : "Next question", null, () => move(at + 1), "")); });
    stage.replaceChildren(h("article", { class: "prc-step" }, h("p", { class: "prc-over" }, `Question ${i + 1} of ${b.check.length}`), h("h2", { class: "prc-q" }, q.q), c.box, after)); foot.replaceChildren();
  }
  main.replaceChildren(top, stage, foot); draw();
}

/* ---------- marking a written answer ---------- */
/** The scheme with a stepper beside each point, for marking yourself. */
function selfMarker(scheme, onsave) {
  const got = scheme.map(() => 0), sum = h("b", null, "0"), all = scheme.reduce((n, s) => n + s.m, 0), rows = scheme.map((s, i) => { const v = h("b", null, `0/${s.m}`), set = (d) => { got[i] = Math.max(0, Math.min(s.m, got[i] + d)); v.textContent = `${got[i]}/${s.m}`; li.classList.toggle("got", got[i] > 0); sum.textContent = String(got.reduce((a, x) => a + x, 0)); }, step = s.m < 1 ? 0.5 : s.m % 1 ? 0.5 : 1, li = h("li", null, h("span", { class: "grow" }, s.p), h("span", { class: "prc-stepper" }, h("button", { type: "button", "aria-label": `Fewer marks for: ${s.p}`, onclick: () => set(-step) }, icon("minus")), v, h("button", { type: "button", "aria-label": `More marks for: ${s.p}`, onclick: () => set(step) }, icon("plus")))); return li; });
  const b = btn("Save my marks", "check", () => act(b, () => onsave(got)), ""); return h("div", { class: "prc-mk" }, h("p", null, "Give yourself a mark only for what is on the page."), h("ul", { class: "prc-scheme" }, rows), h("p", null, "Your mark: ", sum, ` of ${all}`), b);
}
export function marked(q, r) {
  return h("div", { class: "prc-mk" }, h("p", { class: "prc-mkhead" }, h("b", null, `${r.got} of ${r.of}`), r.by === "self" ? " by your own marking" : " by the marking scheme"), r.verdict ? h("p", null, r.verdict) : null, h("ul", { class: "prc-scheme" }, (q.scheme || r.scheme || []).map((s, i) => h("li", { class: r.marks[i] > 0 ? "got" : "" }, h("span", { class: "grow" }, s.p, r.comments?.[i] ? h("small", null, r.comments[i]) : null), h("b", null, `${r.marks[i]}/${s.m}`)))), r.better ? h("p", { class: "prc-note" }, h("b", null, "To gain more: "), r.better) : null);
}
const model = (why) => (why ? h("details", { class: "prc-out" }, h("summary", null, "Model answer"), paras(why)) : null);
const originLine = (q) => (q.origin === "past" ? [q.source, q.year].filter(Boolean).join(" ") : "");

/* ---------- practice ---------- */
const MODE = { check: "Where you stand", mix: "Mixed questions", missed: "Missed questions", topic: "Topic practice", past: "Past questions", written: "Written answers" };
export async function proPractice(ctx) {
  const id = ctx.params.id, back = `/pro/c/${id}`, mode = ctx.query?.get("mode") || "mix", main = page(ctx, MODE[mode] || "Practice", back, "prc-play"); main.replaceChildren(loading("Choosing your questions…"));
  let d; try { d = await api.get(`/api/pro/courses/${id}/practice?${ctx.query}`, { quiet: true, noOffline: true }); } catch (e) { main.replaceChildren(trouble(e, null), linkBtn("Back to the course", null, back)); return; }
  const top = h("div", { class: "prc-prog", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": d.questions.length, "aria-label": "Progress" }, h("i")), stage = h("div", { class: "prc-stage", tabindex: -1 }), foot = h("div", { class: "prc-foot" }), res = []; let at = 0;
  const next = (q, score) => { res.push({ t: q.topicTitle, topic: q.topic, score }); foot.replaceChildren(btn(at === d.questions.length - 1 ? "See how you did" : "Next question", null, () => { at++; draw(); scrollTo({ top: 0 }); stage.focus({ preventScroll: true }); }, "")); };
  async function end() {
    const by = new Map(); for (const r of res) { const t = by.get(r.topic) || by.set(r.topic, { id: r.topic, title: r.t, n: 0, got: 0 }).get(r.topic); t.n++; t.got += r.score; } const got = res.reduce((n, r) => n + r.score, 0), ls = [...by.values()].map((t) => ({ ...t, p: Math.round((t.got / t.n) * 100) })).sort((a, b) => a.p - b.p), low = ls.find((t) => t.p < 70);
    foot.replaceChildren(); stage.replaceChildren(h("div", { class: "prc-done" }, h("p", { class: "prc-over" }, MODE[mode] || "Practice"), h("h1", null, `${Math.round(got * 10) / 10} of ${res.length}`), h("p", null, mode === "check" ? "That is your starting point. Your plan now begins with the topics that will gain you the most marks." : low ? `${low.title} needs the most work.` : "Strong work across the board."), h("ul", { class: "prc-bars" }, ls.map((t) => h("li", null, h("span", null, t.title), h("i", { style: { "--r": `${t.p}%` } }), h("b", null, `${t.p}%`))))));
    foot.replaceChildren(...[linkBtn("Back to the course", "check", back, ""), low && mode !== "check" ? linkBtn("Practise it", "pencil", `${back}/practice?mode=topic&topic=${low.id}&t=${Date.now()}`) : null].filter(Boolean));
  }
  function draw() {
    top.firstChild.style.width = `${(at / d.questions.length) * 100}%`; top.setAttribute("aria-valuenow", at); if (at >= d.questions.length) return void end(); const q = d.questions[at], after = h("div", { class: "prc-after", role: "status" }), head = [h("p", { class: "prc-over" }, [`${at + 1} of ${d.questions.length}`, q.topicTitle, originLine(q)].filter(Boolean).join(" · ")), h("div", { class: "prc-q" }, paras(q.q))]; foot.replaceChildren();
    if (q.kind === "mcq") {
      let busy = false; const c = choices(q, async (g) => { if (busy) return; busy = true; c.select(g); try { const r = await api.post("/api/pro/answers", { question: q.id, given: g, mode }, { quiet: true, noOffline: true }); c.reveal(r.a, g); after.replaceChildren(h("p", null, h("b", null, r.right ? "Right. " : "Not quite. "), r.why), h("div", { class: "prc-mini" }, reportBtn("question", q.id))); next(q, r.right ? 1 : 0); } catch (e) { busy = false; toast(e.message, "bad"); } });
      stage.replaceChildren(h("article", { class: "prc-step" }, head, c.box, after)); return;
    }
    const t = h("textarea", { class: "input prc-write", rows: 9, maxlength: 12000, placeholder: "Write your answer as you would in the exam…", "aria-label": "Your answer" }), show = (box, why, score) => { t.readOnly = true; after.replaceChildren(...[box, model(why), h("div", { class: "prc-mini" }, reportBtn("question", q.id))].filter(Boolean)); next(q, score); };
    const ai = btn("Mark it", "check", () => act(ai, async () => { if (t.value.trim().length < 20) throw new Error("Write your answer first."); own.disabled = true; try { const r = await api.post("/api/pro/mark", { question: q.id, text: t.value }, { quiet: true, noOffline: true }); acts.remove(); show(marked({ scheme: r.scheme }, r), r.why, r.of ? r.got / r.of : 0); } finally { own.disabled = false; } }, "Marking…"), "");
    const own = btn("Mark it myself", "pencil", () => act(own, async () => { const r = await api.post("/api/pro/answers", { question: q.id }, { quiet: true, noOffline: true }); acts.remove(); t.readOnly = true; after.replaceChildren(...[selfMarker(r.scheme, async (earned) => { const s = await api.post("/api/pro/answers", { question: q.id, earned, text: t.value }, { quiet: true, noOffline: true }); show(marked({ scheme: r.scheme }, { ...s, marks: earned, by: "self" }), r.why, s.of ? s.got / s.of : 0); }), model(r.why)].filter(Boolean)); })), acts = h("div", { class: "prc-acts" }, ai, own);
    stage.replaceChildren(h("article", { class: "prc-step" }, head, h("p", { class: "muted" }, plural(q.marks, "mark")), t, acts, after));
  }
  main.replaceChildren(top, stage, foot); draw();
}

/* ---------- a timed mock ---------- */
export async function proMock(ctx) {
  const main = page(ctx, "Mock exam", "/pro", "prc-play"); main.replaceChildren(loading()); let m; try { m = await api.get(`/api/pro/mocks/${ctx.params.id}`, { quiet: true, noOffline: true }); } catch (e) { main.replaceChildren(trouble(e, () => proMock(ctx))); return; }
  ctx.setTitle(m.paper.code || m.paper.name, `/pro/c/${m.course.id}`); return m.finished ? result(ctx, main, m) : sit(ctx, main, m);
}
const clock = (s) => `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ""}${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
function sit(ctx, main, m) {
  const KEY = `simrah-mock-${m.id}`, skew = Date.parse(m.serverNow) - Date.now(), end = Date.parse(m.endsAt); let given = { ...(m.saved || {}) }, at = 0, sent = JSON.stringify(given), over = false; try { given = { ...given, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { /* nothing kept */ }
  const left = () => Math.max(0, Math.round((end - Date.now() - skew) / 1000)), time = h("b", { class: "prc-clock" }), grid = h("div", { class: "prc-grid" }), stage = h("div", { class: "prc-stage", tabindex: -1 }), foot = h("div", { class: "prc-foot" }), has = (q) => given[q.id] !== undefined && given[q.id] !== "";
  const put = (q, v) => { given[q.id] = v; try { localStorage.setItem(KEY, JSON.stringify(given)); } catch { /* full */ } nav(); };
  const save = async () => { const now = JSON.stringify(given); if (over || now === sent) return; try { await api.put(`/api/pro/mocks/${m.id}`, { answers: given }, { quiet: true, noOffline: true }); sent = now; } catch { /* kept on the phone; tried again soon */ } };
  async function submit() { if (over) return; over = true; stage.replaceChildren(loading("Marking your paper…")); foot.replaceChildren(); try { const r = await api.post(`/api/pro/mocks/${m.id}`, { answers: given }, { quiet: true, noOffline: true }); try { localStorage.removeItem(KEY); } catch { /* fine */ } stop(); result(ctx, main, r); scrollTo({ top: 0 }); } catch (e) { over = false; stage.replaceChildren(trouble({ message: `${e.message} Your answers are safe on this phone.` }, submit)); } }
  const ask = async () => { const miss = m.questions.filter((q) => !has(q)).length; if (await confirmDialog("Finish the exam?", miss ? `${plural(miss, "question")} not answered. You can't come back after this.` : "You've answered everything. You can't come back after this.", "Finish")) submit(); };
  const nav = () => grid.replaceChildren(...m.questions.map((q, i) => h("button", { type: "button", class: `${i === at ? "at " : ""}${has(q) ? "has" : ""}`, "aria-label": `Question ${i + 1}${has(q) ? ", answered" : ""}`, onclick: () => { at = i; draw(); } }, String(i + 1))));
  function draw() {
    nav(); const q = m.questions[at], body = q.kind === "mcq" ? (() => { const c = choices(q, (g) => { c.select(g); put(q, g); }); if (has(q)) c.select(given[q.id]); return c.box; })() : (() => { const t = h("textarea", { class: "input prc-write", rows: 10, maxlength: 12000, "aria-label": "Your answer", placeholder: "Write your answer…" }); t.value = given[q.id] || ""; t.addEventListener("input", () => put(q, t.value)); return t; })();
    stage.replaceChildren(h("article", { class: "prc-step" }, h("p", { class: "prc-over" }, `Question ${at + 1} of ${m.questions.length} · ${plural(q.marks, "mark")}`), h("div", { class: "prc-q" }, paras(q.q)), body)); const to = (n) => { at = n; draw(); scrollTo({ top: 0 }); save(); };
    foot.replaceChildren(...[at ? btn("Back", null, () => to(at - 1), "ghost") : null, at < m.questions.length - 1 ? btn("Next", null, () => to(at + 1), "") : btn("Finish", "check", ask, "")].filter(Boolean));
  }
  const tick = () => { const s = left(); time.textContent = clock(s); time.classList.toggle("low", s < 300); if (s <= 0 && !over) { toast("Time is up. Your paper is being handed in."); submit(); } }, a = setInterval(tick, 1000), b = setInterval(save, 20_000); const stop = () => { clearInterval(a); clearInterval(b); }; ctx.onCleanup?.(() => { stop(); save(); });
  main.replaceChildren(h("div", { class: "prc-exam" }, time, h("span", { class: "grow" }, m.paper.name), btn("Finish", null, ask, "soft small")), stage, foot, h("details", { class: "prc-out" }, h("summary", null, "All questions"), grid)); draw(); tick();
}
function result(ctx, main, m) {
  let timer = null, gone = false; ctx.onCleanup?.(() => { gone = true; clearTimeout(timer); }); const back = `/pro/c/${m.course.id}`;
  const reload = async () => { if (gone) return; try { draw(await api.get(`/api/pro/mocks/${m.id}`, { quiet: true, noOffline: true })); } catch { timer = setTimeout(reload, 6000); } };
  const item = (q, i) => { const w = q.kind === "written", ok = w ? (q.marked ? q.marked.got / q.marks >= 0.6 : null) : q.given === q.a;
    return h("details", { class: `prc-topic ${ok === null ? "" : ok ? "ok" : "no"}` }, h("summary", null, icon(ok === null ? "pencil" : ok ? "check" : "close"), h("span", { class: "grow" }, h("b", null, `${i + 1}. ${q.q.length > 90 ? `${q.q.slice(0, 90)}…` : q.q}`), h("small", null, w ? (q.marked ? `${q.marked.got} of ${q.marks} marks` : q.given ? "Waiting for marks" : "Not answered") : q.given == null ? "Not answered" : ok ? "Right" : "Wrong"))),
      h("div", null, h("div", { class: "prc-q small" }, paras(q.q)), w ? [q.given ? h("div", { class: "prc-example" }, paras(q.given)) : null, q.marked ? marked(q, q.marked) : q.given && !m.busy ? selfMarker(q.scheme, async (earned) => draw(await api.post(`/api/pro/mocks/${m.id}/self`, { question: q.id, earned }, { quiet: true, noOffline: true }))) : null, model(q.why)] : [(() => { const c = choices(q, () => {}); c.reveal(q.a, q.given); return c.box; })(), h("p", null, q.why)], h("div", { class: "prc-mini" }, reportBtn("question", q.id)))); };
  function draw(x) {
    m = x; const wrong = m.questions.filter((q) => (q.kind === "mcq" ? q.given !== q.a : q.marked ? q.marked.got / q.marks < 0.6 : true)).length;
    main.replaceChildren(...[h("section", { class: `prc-hero ${m.percent == null ? "" : m.passed ? "pass" : "fail"}` }, h("p", { class: "prc-over" }, m.paper.name), h("h1", null, m.percent == null ? "Marking your written answers" : `${m.percent}%`), h("p", null, m.percent == null ? (m.busy ? "Simrah is marking each one against the scheme. This takes a minute or two; you can leave and come back." : "Some written answers still need marks. Open them below and mark them with the scheme.") : m.passed ? `A pass. The pass mark is ${m.paper.pass}%.${m.percent < m.paper.pass + 5 ? " Aim for five more marks, so a hard paper can't catch you." : ""}` : `The pass mark is ${m.paper.pass}%. You were ${m.paper.pass - m.percent} away.`)),
      m.topics.length ? h("section", { class: "prc-sec" }, h("h2", null, "Where the marks went"), h("ul", { class: "prc-bars" }, m.topics.map((t) => h("li", null, h("span", null, t.title), h("i", { style: { "--r": `${t.percent}%` } }), h("b", null, `${Math.round(t.got * 10) / 10}/${t.of}`))))) : null,
      h("div", { class: "prc-acts" }, wrong ? linkBtn("Correct what you missed", "refresh", `${back}/practice?mode=missed`, "") : null, linkBtn("Back to the course", null, back)), h("section", { class: "prc-sec" }, h("h2", null, "Every question"), m.questions.map(item))].filter(Boolean));
    clearTimeout(timer); if (m.busy && !gone) timer = setTimeout(reload, 4000);
  }
  draw(m);
}
