// Study Methods Lab: proven techniques as working tools. Simrah (AI) marks, explains, plans and drafts; every tool still
// has an offline version where that makes sense. Personal data stays in this browser.
import { h, icon, toast } from "../ui.js";
import { api } from "../api.js";

const KEY = "simrah.methods.v1", FKEY = "simrah.flash.v1", PKEY = "simrah.plan.v1";
const rd = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { toast("Browser storage is full or blocked, so this was not saved."); } };
const load = () => rd(KEY, {});
const save = (patch) => wr(KEY, { ...load(), ...patch });
const fmt = (d) => d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
const uid = () => Math.random().toString(36).slice(2, 9);
const day = (n = 0) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const today = () => day(0).getTime();

const METHODS = [
  ["coach", "Coach", "sparkle", "Tell Simrah your situation and get the best techniques for it, with a first step."],
  ["recall", "Active recall", "target", "Close the book. Write everything you remember, then let Simrah mark the gaps."],
  ["feynman", "Feynman", "bulb", "Explain it simply to a curious 12-year-old and find where you stumble."],
  ["cards", "Flashcards", "layers", "Make a deck from any topic or notes, then review it on a spaced schedule."],
  ["quiz", "Self-test", "check", "Get exam-style questions on your notes and see exactly what to fix."],
  ["cornell", "Cornell notes", "pencil", "Cues, notes and a summary on one page. Simrah can tidy rough notes for you."],
  ["spaced", "Spaced schedule", "calendar", "Get your review dates so you remember it on exam day."],
  ["plan", "Exam planner", "clock", "A day-by-day revision plan that respects your time and weak topics."],
];
let AI = false;

/* ---------- shared bits ---------- */
async function call(tool, body, btn) {
  const label = btn?.textContent; if (btn) { btn.disabled = true; btn.dataset.l = label; btn.textContent = "Simrah is working…"; }
  try { return await api.post(`/api/study-lab/${tool}`, body); }
  catch (e) { toast(e.message); return null; }
  finally { if (btn) { btn.disabled = false; btn.textContent = btn.dataset.l; } }
}
const aiBtn = (text, fn, cls = "btn") => { const b = h("button", { type: "button", class: cls, disabled: !AI, title: AI ? "" : "Needs Simrah's AI to be switched on" }, text); b.onclick = () => fn(b); return b; };
const field = (label, el) => h("label", { class: "field" }, h("span", null, label), el);
const area = (ph, rows = 6, v = "") => { const t = h("textarea", { class: "input", rows, placeholder: ph }); t.value = v; return t; };
const bullets = (title, arr, cls = "") => (arr?.length ? h("div", { class: "mt-blk " + cls }, h("b", null, title), h("ul", null, arr.map((x) => h("li", null, x)))) : null);
const fixes = (title, arr) => (arr?.length ? h("div", { class: "mt-blk bad" }, h("b", null, title), h("ul", null, arr.map((x) => h("li", null, h("s", null, x.said), " → ", x.fix)))) : null);
const meter = (n) => h("div", { class: "mt-meter", role: "img", "aria-label": `${n} out of 100` }, h("i", { style: { width: `${n}%` } }), h("b", null, `${n}%`));
const copy = async (t) => { try { await navigator.clipboard.writeText(t); toast("Copied."); } catch { toast("Copy was blocked by the browser."); } };
const dl = (name, text, type = "text/plain") => { const a = h("a", { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); };
const offline = () => (AI ? null : h("p", { class: "mt-note" }, "Simrah's AI is off here, so only the offline version works. Ask your admin to switch the AI on for the full tool."));

/* ---------- coach ---------- */
function coach(go) {
  const s = area("e.g. WAEC in 5 weeks. Chemistry is my weakest. I read my notes again and again but forget in the exam. I can study 2 hours a day.", 5, load().coach || "");
  const out = h("div", { class: "mt-result", "aria-live": "polite" });
  const run = async (b) => {
    save({ coach: s.value }); const r = await call("coach", { situation: s.value }, b); if (!r) return;
    out.replaceChildren(h("p", { class: "mt-head" }, r.headline), ...r.picks.map((p, i) => { const m = METHODS.find((x) => x[0] === (p.method === "flashcards" ? "cards" : p.method === "planner" ? "plan" : p.method)) || METHODS[1]; return h("div", { class: "mt-pick" }, h("span", { class: "mt-rank" }, String(i + 1)), h("div", null, h("b", null, m[1]), h("p", null, p.why), h("p", { class: "mt-first" }, h("b", null, "First step: "), p.firstStep), h("button", { type: "button", class: "btn soft small", onclick: () => go(m[0]) }, `Open ${m[1]}`))); }), r.warning ? h("p", { class: "mt-note" }, "Avoid: " + r.warning) : null);
  };
  return h("div", { class: "mt-body" }, offline(), field("Your situation", s), aiBtn("Which method should I use?", run), out);
}

/* ---------- active recall ---------- */
function recall() {
  const st = load(), topic = h("input", { class: "input", placeholder: "Topic, e.g. Photosynthesis", value: st.recallTopic || "" });
  const mine = area("Write everything you remember. No peeking.", 8), real = area("Optional: paste the correct notes so Simrah marks against them.", 5);
  const out = h("div", { class: "mt-result", "aria-live": "polite" });
  const words = (t) => new Set(t.toLowerCase().match(/[a-z0-9']{4,}/g) || []);
  const quick = () => {
    const a = words(mine.value), b = words(real.value); if (!b.size) return toast("Add the correct notes to compare offline.");
    const hit = [...b].filter((w) => a.has(w)), miss = [...b].filter((w) => !a.has(w)), pct = Math.round((hit.length / b.size) * 100);
    out.replaceChildren(meter(pct), h("p", null, miss.length ? "Missed words: " + miss.slice(0, 24).join(", ") : "Nothing missed. Try again tomorrow.")); save({ recallTopic: topic.value });
  };
  const run = async (b) => {
    save({ recallTopic: topic.value }); const r = await call("recall", { topic: topic.value, mine: mine.value, reference: real.value }, b); if (!r) return;
    out.replaceChildren(meter(r.score), h("p", { class: "mt-head" }, r.verdict), bullets("You remembered", r.correct, "good"), bullets("You missed", r.missing, "warn"), fixes("Not quite right", r.wrong), bullets("The key points", r.reference), r.nextStep ? h("p", { class: "mt-first" }, h("b", null, "Next: "), r.nextStep) : null,
      h("button", { type: "button", class: "btn soft small", onclick: () => makeDeck(topic.value || "Recall", [...(r.missing || []).map((m) => ({ q: `${topic.value || "Topic"}: what about this?`, a: m })), ...(r.wrong || []).map((w) => ({ q: w.said, a: w.fix }))]) }, "Turn the gaps into flashcards"));
    if (r.score >= 80) window.simrahFx?.confetti();
  };
  return h("div", { class: "mt-body" }, offline(), field("Topic", topic), field("1. From memory", mine), field("2. The correct notes (optional)", real), h("div", { class: "row wrap" }, aiBtn("Mark it with Simrah", run), h("button", { type: "button", class: "btn soft", onclick: quick }, "Quick offline compare")), out);
}

/* ---------- Feynman ---------- */
function feynman() {
  const topic = h("input", { class: "input", placeholder: "The idea you are explaining", value: load().fTopic || "" }), ex = area("Explain it in plain words, as if to a 12-year-old. No jargon.", 8, load().fText || "");
  const out = h("div", { class: "mt-result", "aria-live": "polite" });
  const run = async (b) => {
    save({ fTopic: topic.value, fText: ex.value }); const r = await call("feynman", { topic: topic.value, explain: ex.value }, b); if (!r) return;
    out.replaceChildren(meter(r.score), h("div", { class: "mt-kid" }, h("b", null, "What the 12-year-old understood"), h("p", null, r.understood)), bullets("Questions the child asks", r.questions, "warn"), bullets("Too technical", r.jargon), bullets("Gaps", r.gaps, "warn"), fixes("Mistakes to fix", r.errors), h("div", { class: "mt-blk good" }, h("b", null, "A simple model explanation"), h("p", null, r.simpler), h("button", { type: "button", class: "btn soft small", onclick: () => copy(r.simpler) }, "Copy")));
  };
  const steps = ["Name the idea", "Explain it to a 12-year-old", "Find where you got stuck", "Go back, learn it, simplify again"], saved = load().feynman || [];
  return h("div", { class: "mt-body" }, offline(), h("ol", { class: "mt-steps" }, steps.map((t, i) => h("li", null, h("label", { class: "mt-check" }, h("input", { type: "checkbox", checked: !!saved[i], onchange: (e) => { saved[i] = e.target.checked; save({ feynman: saved }); } }), h("span", null, t))))), field("Topic", topic), field("Your explanation", ex), aiBtn("Ask the 12-year-old", run), out);
}

/* ---------- flashcards (Leitner boxes, kept in this browser) ---------- */
const GAP = [0, 1, 2, 4, 8, 16, 32];
const decks = () => rd(FKEY, []);
function makeDeck(title, cards) {
  const list = cards.filter((c) => c.q && c.a); if (!list.length) return toast("Nothing to add.");
  const d = decks(); d.unshift({ id: uid(), title: String(title).slice(0, 80), cards: list.map((c) => ({ id: uid(), q: c.q, a: c.a, hint: c.hint || "", box: 1, due: today() })), at: Date.now() }); wr(FKEY, d.slice(0, 40)); toast(`Deck saved with ${list.length} cards. Open Flashcards to review.`);
}
function cards() {
  const topic = h("input", { class: "input", placeholder: "Topic, e.g. Newton's laws", maxlength: 160 }), notes = area("Optional: paste notes to build the cards from.", 5), n = h("select", { class: "input" }, [8, 12, 16, 20].map((v) => h("option", { value: v, selected: v === 12 }, `${v} cards`)));
  const board = h("div", { class: "mt-decks" }), study = h("div", { class: "mt-study" });
  const draw = () => {
    const d = decks(), due = (x) => x.cards.filter((c) => c.due <= today()).length;
    board.replaceChildren(...(d.length ? d.map((k) => h("div", { class: "mt-deck" }, h("div", null, h("b", null, k.title), h("small", null, `${k.cards.length} cards · ${due(k)} due today`)),
      h("div", { class: "row wrap" }, h("button", { class: "btn small", type: "button", disabled: !due(k), onclick: () => review(k.id) }, due(k) ? `Review ${due(k)}` : "All done today"), h("button", { class: "btn soft small", type: "button", onclick: () => review(k.id, true) }, "Study all"),
        h("button", { class: "btn soft small", type: "button", onclick: () => dl(`${k.title.replace(/\W+/g, "-")}.csv`, "Question,Answer\n" + k.cards.map((c) => `"${c.q.replace(/"/g, '""')}","${c.a.replace(/"/g, '""')}"`).join("\n"), "text/csv") }, "CSV"),
        h("button", { class: "btn ghost small", type: "button", "aria-label": `Delete ${k.title}`, onclick: () => { if (confirm(`Delete "${k.title}"?`)) { wr(FKEY, decks().filter((x) => x.id !== k.id)); draw(); } } }, "Delete")))) : [h("p", { class: "muted" }, "No decks yet. Make one above.")]));
  };
  function review(id, all = false) {
    const all0 = decks(), k = all0.find((x) => x.id === id); if (!k) return;
    const queue = k.cards.filter((c) => all || c.due <= today()).sort(() => Math.random() - 0.5); let i = 0, right = 0;
    const step = () => {
      if (i >= queue.length) { study.replaceChildren(h("div", { class: "mt-blk good" }, h("b", null, `Finished: ${right} of ${queue.length} remembered.`), h("p", null, "Cards you missed come back tomorrow."))); draw(); if (right === queue.length) window.simrahFx?.confetti(); return; }
      const c = queue[i]; let shown = false;
      const back = h("div", { class: "mt-back", hidden: true }, c.a), hint = c.hint ? h("small", { class: "muted" }, "Hint: " + c.hint) : null;
      const mark = (ok) => { const all1 = decks(), kk = all1.find((x) => x.id === id), cc = kk.cards.find((x) => x.id === c.id); if (cc) { cc.box = ok ? Math.min(6, cc.box + 1) : 1; cc.due = day(GAP[cc.box]).getTime(); wr(FKEY, all1); } if (ok) right++; i++; step(); };
      const flip = h("button", { type: "button", class: "btn", onclick: () => { shown = true; back.hidden = false; flip.hidden = true; row.hidden = false; } }, "Show answer");
      const row = h("div", { class: "row wrap", hidden: true }, h("button", { type: "button", class: "btn", onclick: () => mark(true) }, "I knew it"), h("button", { type: "button", class: "btn soft", onclick: () => mark(false) }, "Not yet"));
      study.replaceChildren(h("div", { class: "mt-card3" }, h("small", { class: "muted" }, `Card ${i + 1} of ${queue.length}`), h("p", { class: "mt-q" }, c.q), hint, back, flip, row)); void shown;
    };
    step(); study.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  const make = async (b) => { const r = await call("flashcards", { topic: topic.value, notes: notes.value, count: Number(n.value) }, b); if (!r) return; makeDeck(r.title, r.cards); draw(); };
  draw();
  return h("div", { class: "mt-body" }, offline(), field("Topic", topic), field("Notes (optional)", notes), h("div", { class: "row wrap" }, n, aiBtn("Make flashcards with Simrah", make)), h("h4", null, "Your decks"), board, study,
    h("p", { class: "mt-note" }, "Cards you know move up a box and return after 1, 2, 4, 8, 16 and 32 days. Cards you miss return tomorrow. Decks are saved in this browser."));
}

/* ---------- self-test ---------- */
function quiz() {
  const topic = h("input", { class: "input", placeholder: "Topic, e.g. Acids and bases", maxlength: 160 }), notes = area("Optional: paste notes to be tested on.", 5), n = h("select", { class: "input" }, [4, 6, 8, 10].map((v) => h("option", { value: v, selected: v === 6 }, `${v} questions`)));
  const out = h("div", { class: "mt-quiz" });
  const make = async (b) => {
    const r = await call("quiz", { topic: topic.value, notes: notes.value, count: Number(n.value) }, b); if (!r) return;
    let score = 0, answered = 0; const missed = [], total = r.questions.length;
    const fin = () => { if (answered < total) return; out.append(h("div", { class: "mt-blk good" }, h("b", null, `Score: ${score} of ${total}`), h("p", null, score === total ? "Perfect. Try it again in three days." : "Review the ones you missed."), missed.length ? h("button", { type: "button", class: "btn soft small", onclick: () => makeDeck(topic.value || "Missed questions", missed.map((m) => ({ q: m.q, a: m.answer }))) }, "Add the missed ones to flashcards") : null)); if (score === total) window.simrahFx?.confetti(); };
    out.replaceChildren(...r.questions.map((q, i) => {
      const fb = h("div", { class: "mt-fb", hidden: true }), lock = (ok) => { if (!fb.hidden) return; fb.hidden = false; answered++; if (ok) score++; else missed.push(q); fb.classList.add(ok ? "good" : "bad"); fb.replaceChildren(h("b", null, ok ? "Correct" : "Answer: " + q.answer), h("p", null, q.why)); fin(); };
      const body = q.type === "mcq" ? h("div", { class: "mt-opts" }, q.options.map((o) => h("button", { type: "button", class: "mt-opt", onclick: (e) => { const ok = o.trim().toLowerCase() === q.answer.trim().toLowerCase() || q.answer.trim().toLowerCase().startsWith(o.trim().toLowerCase().slice(0, 40)); e.currentTarget.classList.add(ok ? "ok" : "no"); lock(ok); } }, o)))
        : h("div", null, h("textarea", { class: "input", rows: 2, placeholder: "Your answer" }), h("div", { class: "row wrap" }, h("button", { type: "button", class: "btn soft small", onclick: () => { if (fb.hidden) { fb.hidden = false; fb.replaceChildren(h("b", null, "Model answer: " + q.answer), h("p", null, q.why), h("div", { class: "row wrap" }, h("button", { type: "button", class: "btn small", onclick: () => { fb.remove(); answered++; score++; fin(); } }, "I got it"), h("button", { type: "button", class: "btn soft small", onclick: () => { fb.remove(); answered++; missed.push(q); fin(); } }, "I missed it"))); } } }, "Show model answer")));
      return h("div", { class: "mt-q3" }, h("b", null, `${i + 1}. ${q.q}`), body, fb);
    }));
  };
  return h("div", { class: "mt-body" }, offline(), field("Topic", topic), field("Notes (optional)", notes), h("div", { class: "row wrap" }, n, aiBtn("Write my self-test", make)), out);
}

/* ---------- Cornell ---------- */
function cornell() {
  const s = load().cornell || { cue: "", notes: "", sum: "" };
  const f = (k, rows, ph) => { const t = h("textarea", { class: "input", rows, placeholder: ph }); t.value = s[k] || ""; t.addEventListener("input", () => { s[k] = t.value; save({ cornell: s }); }); return t; };
  const cue = f("cue", 10, "Cues and questions"), notes = f("notes", 10, "Notes during the lesson"), sum = f("sum", 3, "Summary in two sentences");
  const raw = area("Rough notes from class or a textbook. Simrah will turn them into a Cornell page.", 6), topic = h("input", { class: "input", placeholder: "Topic (optional)" }), test = h("div");
  const run = async (b) => {
    const r = await call("cornell", { topic: topic.value, notes: raw.value }, b); if (!r) return;
    s.cue = r.cues.join("\n\n"); s.notes = r.notes.join("\n\n"); s.sum = r.summary; save({ cornell: s }); cue.value = s.cue; notes.value = s.notes; sum.value = s.sum;
    test.replaceChildren(bullets("Test yourself", r.selfTest)); toast("Your Cornell page is ready below.");
  };
  return h("div", { class: "mt-body mt-cornell" }, offline(), h("details", { class: "mt-ai", open: AI }, h("summary", null, "Tidy rough notes with Simrah"), field("Topic", topic), raw, aiBtn("Build the Cornell page", run)), h("div", { class: "mt-corn-grid" }, cue, notes), sum, test,
    h("div", { class: "row wrap" }, h("button", { class: "btn soft", type: "button", onclick: () => window.print() }, "Print"), h("button", { class: "btn soft", type: "button", onclick: () => copy(`CUES\n${cue.value}\n\nNOTES\n${notes.value}\n\nSUMMARY\n${sum.value}`) }, "Copy all"),
      h("button", { class: "btn ghost", type: "button", onclick: () => { if (confirm("Clear this page?")) { s.cue = s.notes = s.sum = ""; cue.value = notes.value = sum.value = ""; save({ cornell: s }); } } }, "Clear")));
}

/* ---------- spaced schedule (offline) ---------- */
function spaced() {
  const start = h("input", { class: "input", type: "date", value: day(0).toISOString().slice(0, 10) }), exam = h("input", { class: "input", type: "date" }), list = h("ol", { class: "mt-dates", "aria-live": "polite" });
  const gaps = [0, 1, 3, 7, 14, 30];
  let rows = [];
  const draw = () => {
    const s = new Date(start.value + "T00:00"), e = exam.value ? new Date(exam.value + "T00:00") : null; if (isNaN(s)) return;
    rows = gaps.map((g, i) => { const d = new Date(s); d.setDate(d.getDate() + g); return [i === 0 ? "Learn it" : `Review ${i}`, d]; }).filter(([, d]) => !e || d <= e); if (e) rows.push(["Final check", new Date(e.getTime() - 86400000)]);
    list.replaceChildren(...rows.map(([n, d]) => h("li", null, h("b", null, n), h("span", null, fmt(d)))));
  };
  const ics = (name) => { const z = (d) => d.toISOString().slice(0, 10).replace(/-/g, ""); dl("study-reviews.ics", ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Simrah//Study//EN", ...rows.flatMap(([n, d]) => ["BEGIN:VEVENT", `UID:${uid()}@simrah`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}`, `DTSTART;VALUE=DATE:${z(d)}`, `SUMMARY:${(name || "Study")}: ${n}`, "END:VEVENT"]), "END:VCALENDAR"].join("\r\n"), "text/calendar"); };
  const topic = h("input", { class: "input", placeholder: "Topic (for the calendar)" });
  [start, exam].forEach((c) => c.addEventListener("input", draw)); draw();
  return h("div", { class: "mt-body" }, h("div", { class: "mt-two" }, field("First study day", start), field("Exam date (optional)", exam)), list, field("Topic name", topic), h("button", { class: "btn soft", type: "button", onclick: () => ics(topic.value) }, "Add to my calendar (.ics)"), h("p", { class: "mt-note" }, "Reviewing just before you would forget is what makes memory last. Do each review as active recall, not re-reading."));
}

/* ---------- exam planner ---------- */
function plan() {
  const st = load(), days = h("input", { class: "input", type: "number", min: 1, max: 365, inputmode: "numeric", placeholder: "Days to the exam", value: st.planDays || "" }), hrs = h("input", { class: "input", type: "number", min: 0.5, max: 12, step: 0.5, inputmode: "decimal", placeholder: "Hours per day", value: st.planHrs || "" });
  const topics = area("Topics to cover, one per line or separated by commas", 5, st.planTopics || ""), weak = h("input", { class: "input", placeholder: "Weakest topics (optional)", value: st.planWeak || "" });
  const out = h("div", { class: "mt-result", "aria-live": "polite" });
  const remember = () => save({ planDays: days.value, planHrs: hrs.value, planTopics: topics.value, planWeak: weak.value });
  const calc = () => { // offline
    remember(); const d = +days.value, t = topics.value.split(/[\n,;]+/).filter((x) => x.trim()).length, hr = +hrs.value; if (!(d > 0 && t > 0 && hr > 0)) return toast("Fill the days, hours and at least one topic.");
    const learn = Math.max(1, Math.floor(d * 0.7)), per = t / learn; out.replaceChildren(h("b", null, `${per.toFixed(1)} topics a day for ${learn} days`), h("p", null, `About ${Math.round((hr * 60 * 0.7) / Math.max(per, 1))} minutes per topic. Keep the last ${d - learn} day${d - learn === 1 ? "" : "s"} for past questions and weak spots.`));
  };
  const render = (r) => {
    const done = rd(PKEY, {}).done || {}, key = (d, k) => `${d}-${k}`;
    out.replaceChildren(h("p", { class: "mt-head" }, r.headline), ...r.days.map((d) => h("section", { class: "mt-day" }, h("h4", null, `Day ${d.day}`, h("small", null, " " + fmt(day(d.day - 1)))), h("p", { class: "mt-focus" }, d.focus), h("ul", { class: "mt-tasks" }, d.tasks.map((t, k) => h("li", null, h("label", { class: "mt-check" }, h("input", { type: "checkbox", checked: !!done[key(d.day, k)], onchange: (e) => { const p = rd(PKEY, {}); p.done = { ...(p.done || {}), [key(d.day, k)]: e.target.checked }; wr(PKEY, p); } }), h("span", null, t.what, h("small", null, ` · ${t.minutes} min · ${t.method}`)))))))),
      bullets("Tips", r.tips), h("div", { class: "row wrap" }, h("button", { type: "button", class: "btn soft", onclick: () => copy(r.days.map((d) => `Day ${d.day}: ${d.focus}\n` + d.tasks.map((t) => `- ${t.what} (${t.minutes} min)`).join("\n")).join("\n\n")) }, "Copy plan"),
        h("button", { type: "button", class: "btn soft", onclick: () => dl("revision-plan.ics", ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Simrah//Plan//EN", ...r.days.flatMap((d) => ["BEGIN:VEVENT", `UID:${uid()}@simrah`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}`, `DTSTART;VALUE=DATE:${day(d.day - 1).toISOString().slice(0, 10).replace(/-/g, "")}`, `SUMMARY:${d.focus.replace(/[,;\n]/g, " ")}`, `DESCRIPTION:${d.tasks.map((t) => t.what.replace(/[,;\n]/g, " ")).join(" / ")}`, "END:VEVENT"]), "END:VCALENDAR"].join("\r\n"), "text/calendar") }, "Add to my calendar (.ics)")));
  };
  const run = async (b) => { remember(); const r = await call("planner", { days: days.value, hours: hrs.value, topics: topics.value, weak: weak.value }, b); if (!r) return; const p = rd(PKEY, {}); wr(PKEY, { plan: r, done: {} }); void p; render(r); };
  const prev = rd(PKEY, {}).plan; if (prev) render(prev);
  return h("div", { class: "mt-body" }, offline(), h("div", { class: "mt-two" }, field("Days left", days), field("Hours per day", hrs)), field("Topics", topics), field("Weak areas", weak), h("div", { class: "row wrap" }, aiBtn("Build my plan with Simrah", run), h("button", { type: "button", class: "btn soft", onclick: calc }, "Quick offline estimate")), out);
}

const VIEWS = { coach, recall, feynman, cards, quiz, cornell, spaced, plan };

export async function methods({ main, setTitle, query }) {
  setTitle("Study methods");
  if (!document.querySelector("#methods-style")) document.head.append(h("link", { id: "methods-style", rel: "stylesheet", href: "/css/methods.css?v=2.9.0" }));
  main.className = "methods";
  try { AI = !!(await api.get("/api/ai-studio")).ai; } catch { AI = false; }
  const want = (query && query.get && query.get("m")) || load().last || "coach";
  const body = h("div"), tabs = h("div", { class: "mt-tabs", role: "tablist" });
  const show = (id) => {
    const m = METHODS.find((x) => x[0] === id) || METHODS[0]; save({ last: m[0] });
    tabs.replaceChildren(...METHODS.map(([k, n, ic]) => h("button", { type: "button", role: "tab", class: k === m[0] ? "on" : "", "aria-selected": String(k === m[0]), onclick: () => show(k) }, icon(ic), n)));
    body.replaceChildren(h("section", { class: "card mt-card" }, h("h3", null, m[1]), h("p", { class: "mt-lead" }, m[3]), VIEWS[m[0]](show)));
  };
  main.replaceChildren(h("header", { class: "mt-head" }, h("p", { class: "eyebrow" }, "Learn how to learn"), h("h2", null, "Study methods lab"), h("p", { class: "mt-lead" }, "Eight proven techniques as working tools. Simrah marks your answers, builds your cards and plans your revision.")), tabs, body);
  show(want);
}
