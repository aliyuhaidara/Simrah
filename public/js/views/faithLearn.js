// v2.92 Learn: the School of Faith (short courses with a quiz and a certificate), memory verses that come back just before
// they're forgotten, the people of the Bible and its story in order.
import { api } from "../api.js";
import { go, state } from "../main.js";
import { bar, h, icon, toast } from "../ui.js";
import { COURSES, lessonById } from "../faith/school.js";
import { MEMORY, PEOPLE, TIMELINE } from "../faith/play.js";
import { parseRef } from "../faith/books.js";
import { btn, busy, faithData, lastData, link, listenButton, loading, logDay, mySettings, nice, page, refLink, row, setLocal, tabs, today, trouble, verseCard } from "./faith.js";

const mix = (a) => { const l = [...a]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
const words = async (refs) => (await api.get(`/api/faith/verses?v=${mySettings().version === "web" ? "web" : "kjv"}&refs=${encodeURIComponent(refs.join("|"))}`, { quiet: true })).verses;
const PASS = 60, passed = (id) => (lastData()?.done?.[id] || 0) >= PASS;
const need = async () => lastData() || faithData();

export async function faithLearn(ctx) {
  const main = page(ctx, "Learn"); let d; try { main.replaceChildren(tabs("/faith/learn"), loading()); d = await need(); } catch (e) { return main.replaceChildren(tabs("/faith/learn"), trouble(e, () => faithLearn(ctx))); }
  const next = COURSES.flatMap((c) => c.lessons.map((l) => [c, l])).find(([, l]) => !passed(l.id));
  main.replaceChildren(tabs("/faith/learn"), next ? h("a", { class: "fa-hero s-learn", href: `/faith/lesson/${next[1].id}`, "data-link": "" }, h("p", { class: "fa-season" }, h("b", null, "Your next lesson")), h("h1", null, next[1].title), h("p", null, `${next[0].title}. About 4 minutes.`), h("span", { class: "btn" }, icon("play"), "Learn")) : h("div", { class: "fa-card fa-done" }, icon("trophy"), h("h2", null, "You've finished the School of Faith"), h("p", null, "Now teach someone else.")),
    h("h2", { class: "fa-h" }, "School of Faith"), ...COURSES.map((c) => { const n = c.lessons.filter((l) => passed(l.id)).length; return h("a", { class: "fa-row", href: `/faith/learn/${c.id}`, "data-link": "" }, h("span", { class: "fa-ic" }, icon(c.icon)), h("span", { class: "grow" }, h("b", null, c.title), h("small", null, n === c.lessons.length ? "Complete. Certificate ready" : `${c.about} ${n ? `${n} of ${c.lessons.length} done` : `${c.lessons.length} lessons`}`), n ? bar((n / c.lessons.length) * 100) : null), icon("next", "fa-go")); }),
    h("h2", { class: "fa-h" }, "Learn and remember"), row("/faith/memory", "brain", "Memory verses", Object.keys(d.memory).length ? `${Object.keys(d.memory).length} verses you're learning` : "Learn a verse in five minutes"), row("/faith/people", "user", "People of the Bible", `${PEOPLE.length} lives and what they teach us`), row("/faith/timeline", "map", "The big story", "From creation to new creation, in order"), row("/faith/play", "puzzle", "Bible games", "Quiz, who said it, fill the gaps"));
  if (d.videos) import("./videos.js").then((m) => main.append(m.videoShelf("faith", "general", { title: "Watch" }))).catch(() => {});
}
export async function faithCourse(ctx) {
  const c = COURSES.find((x) => x.id === ctx.params.course); if (!c) return go("/faith/learn", { replace: true }); const main = page(ctx, c.title, "/faith/learn"); let d; try { d = await need(); } catch { d = null; }
  const all = c.lessons.every((l) => passed(l.id));
  main.replaceChildren(h("h1", null, c.title), h("p", { class: "muted" }, c.about), all ? h("div", { class: "fa-card fa-done" }, icon("award"), h("h2", null, "Course complete"), btn("My certificate", "award", () => certificate(c), "")) : null, h("ol", { class: "fa-lessons" }, c.lessons.map((l, i) => h("li", null, h("a", { href: `/faith/lesson/${l.id}`, "data-link": "", class: passed(l.id) ? "done" : "" }, h("i", null, passed(l.id) ? icon("check") : String(i + 1)), h("b", null, l.title), icon("next", "fa-go"))))));
  if (d?.videos) import("./videos.js").then((m) => main.append(m.videoShelf("faith", c.id))).catch(() => {});
}
export async function faithLesson(ctx) {
  const l = lessonById[ctx.params.id]; if (!l) return go("/faith/learn", { replace: true }); const c = COURSES.find((x) => x.id === l.course), n = c.lessons.findIndex((x) => x.id === l.id), main = page(ctx, c.title, `/faith/learn/${c.id}`), verses = h("div", { class: "fa-verses" }, l.refs.map((r) => refLink(r))), quiz = h("section", { class: "fa-card fa-quiz" });
  main.replaceChildren(h("p", { class: "fa-kick" }, `Lesson ${n + 1} of ${c.lessons.length}`), h("h1", null, l.title), verses, h("div", { class: "fa-body" }, l.body.map((p) => h("p", null, p))), h("p", { class: "fa-act" }, h("b", null, "Put it into practice: "), l.act), h("div", { class: "fa-btns" }, listenButton(() => `${l.title}. ${l.body.join(" ")} ${l.act}`, "Listen"), link(`/faith/ask?q=${encodeURIComponent(`Tell me more about this: ${l.title}`)}`, "Ask about this", "chat")), quiz);
  words(l.refs).then((v) => verses.replaceChildren(...v.map((x) => verseCard(x)))).catch(() => {});
  let right = 0, at = 0; const qs = l.quiz;
  const ask = () => {
    if (at >= qs.length) return finish(); const q = qs[at], why = h("p", { class: "fa-why", role: "status" }), opts = mix([q.a, ...q.w]).map((t) => h("button", { type: "button", class: "fa-opt", onclick: (e) => { const ok = t === q.a; if (ok) right++; opts.forEach((o) => { o.disabled = true; if (o.textContent === q.a) o.classList.add("good"); }); if (!ok) e.currentTarget.classList.add("bad"); why.textContent = ok ? "That's right." : `Not quite. The answer is: ${q.a}.`; quiz.append(btn(at + 1 < qs.length ? "Next question" : "See my result", "next", () => { at++; ask(); }, "")); } }, t));
    quiz.replaceChildren(h("p", { class: "fa-kick" }, `Check yourself, ${at + 1} of ${qs.length}`), h("h2", null, q.q), ...opts, why);
  };
  const finish = async () => {
    const score = Math.round((right / qs.length) * 100), next = c.lessons[n + 1]; quiz.replaceChildren(loading("Saving…")); let r = null;
    try { r = await api.post(`/api/faith/lessons/${l.id}`, { score, day: today() }, { noOffline: true }); setLocal({ done: { ...(lastData()?.done || {}), [l.id]: r.score } }); } catch { logDay({ learn: true }); toast("Your result couldn't be saved just now."); }
    const ok = score >= PASS; quiz.replaceChildren(h("div", { class: "fa-done" }, icon(ok ? "check" : "refresh"), h("h2", null, ok ? `${right} of ${qs.length}. Well done!` : `${right} of ${qs.length}. Read it once more?`), h("div", { class: "fa-btns" }, ok ? null : btn("Try again", "refresh", () => { at = right = 0; ask(); }, ""), r?.courseDone ? btn("My certificate", "award", () => certificate(c), "") : null, next ? link(`/faith/lesson/${next.id}`, `Next: ${next.title}`, "next", ok ? "btn" : "btn soft") : link("/faith/learn", "All courses", "cap"))));
  };
  ask();
}
async function certificate(c) {
  const art = await import("../deen/canvasArt.js"), { openShare } = await import("../shareHub.js"); await art.loadFonts(); const k = document.createElement("canvas"), W = 1600, H = 1130, x = k.getContext("2d"); k.width = W; k.height = H;
  x.fillStyle = "#fbf6ea"; x.fillRect(0, 0, W, H); x.strokeStyle = "#4a2c7a"; x.lineWidth = 10; x.strokeRect(40, 40, W - 80, H - 80); x.strokeStyle = "#c9a227"; x.lineWidth = 3; x.strokeRect(62, 62, W - 124, H - 124); x.textAlign = "center"; x.fillStyle = "#c9a227"; x.fillRect(W / 2 - 9, 110, 18, 110); x.fillRect(W / 2 - 37, 142, 74, 18);
  const put = (t, y, font, col) => { x.fillStyle = col; x.font = font; x.fillText(t, W / 2, y); }; put("School of Faith", 300, `700 40px ${art.SANS}`, "#4a2c7a"); put("Certificate of completion", 390, `400 74px ${art.SERIF}`, "#2b1a45"); put("This certifies that", 480, `400 32px ${art.SANS}`, "#5b5168");
  let s = 86; const name = String(state.user?.name || "A learner"); do { x.font = `700 ${s}px ${art.SERIF}`; s -= 4; } while (x.measureText(name).width > W - 260); put(name, 590, x.font, "#2b1a45"); put("has completed the course", 670, `400 32px ${art.SANS}`, "#5b5168"); put(c.title, 750, `700 54px ${art.SERIF}`, "#4a2c7a"); put(`${c.lessons.length} lessons · ${nice(today(), { day: "numeric", month: "long", year: "numeric" })}`, 820, `400 30px ${art.SANS}`, "#5b5168");
  put("“…grow in the grace and knowledge of our Lord and Savior Jesus Christ.” 2 Peter 3:18", 930, `italic 400 30px ${art.SERIF}`, "#5b5168"); put(state.config?.appName || "Simrah", 1010, `700 28px ${art.SANS}`, "#4a2c7a");
  openShare({ title: `${c.title} certificate`, text: `I've completed “${c.title}” in the School of Faith on ${state.config?.appName || "Simrah"}.`, picture: { canvas: k, file: `${c.id}-certificate.png` }, design: false });
}

/* ---------- memory verses ---------- */
const dayN = () => Math.floor(Date.parse(`${today()}T00:00:00Z`) / 864e5);
export async function memoryVerses(ctx) {
  const main = page(ctx, "Memory verses", "/faith/learn"); let d; try { d = await need(); } catch (e) { return main.replaceChildren(trouble(e, () => memoryVerses(ctx))); }
  let mem = d.memory; const save = async (b) => { mem = (await api.post("/api/faith/memory", { day: today(), ...b })).memory; setLocal({ memory: mem }); };
  const home = () => {
    const due = Object.entries(mem).filter(([, m]) => m.due <= dayN()), rest = Object.entries(mem).filter(([, m]) => m.due > dayN()).sort((a, b) => a[1].due - b[1].due), own = h("input", { class: "input", placeholder: "Any verse, like Psalm 121:1-2", "aria-label": "Add any verse" });
    main.replaceChildren(h("h1", null, "Memory verses"), h("p", { class: "muted" }, "Words fade a few at a time while you say the verse. It comes back after 1, 2, 4, 7, 15, 30 and 60 days, just before you'd forget."),
      due.length ? h("section", { class: "fa-hero s-learn" }, h("h1", null, `${due.length} to review today`), btn("Start", "play", () => train(due.map(([r]) => r)), "")) : Object.keys(mem).length ? h("p", { class: "fa-tip" }, "Nothing to review today. Learn a new one?") : null,
      rest.length ? h("details", { class: "fa-fold" }, h("summary", null, h("b", null, `Resting (${rest.length})`)), ...rest.map(([r, m]) => h("div", { class: "fa-mem" }, h("button", { class: "fa-link", type: "button", onclick: () => train([r]) }, r), h("small", null, `in ${m.due - dayN()} day${m.due - dayN() === 1 ? "" : "s"}`), h("button", { class: "icon-btn", type: "button", "aria-label": `Remove ${r}`, onclick: (e) => busy(e.currentTarget, async () => { await save({ ref: r, remove: true }); home(); }) }, icon("close"))))) : null,
      h("h2", { class: "fa-h" }, "Learn a new verse"), h("form", { class: "fa-search", onsubmit: (e) => { e.preventDefault(); if (!parseRef(own.value)?.v) return toast("Write it like John 3:16."); add(own.value, e.submitter); } }, own, h("button", { class: "btn", type: "submit" }, "Add")),
      h("div", { class: "fa-chips" }, MEMORY.filter((r) => !mem[r]).map((r) => h("button", { type: "button", onclick: (e) => add(r, e.currentTarget) }, r))));
  };
  const add = (r, b) => busy(b, async () => { const was = new Set(Object.keys(mem)); await save({ ref: r }); train([Object.keys(mem).find((k) => !was.has(k)) || r]); });
  async function train(refs) {
    main.replaceChildren(loading()); let vs; try { vs = await words(refs); } catch (e) { return main.replaceChildren(trouble(e, home)); } let i = 0;
    const one = () => {
      if (i >= vs.length) { toast("Done. God's word is staying with you."); return home(); } const v = vs[i], ws = v.text.split(/\s+/), order = mix(ws.map((_, k) => k)); let stage = 0;
      const box = h("blockquote", { class: "fa-fade" }), paint = () => { const hide = new Set(order.slice(0, Math.ceil((ws.length * stage) / 4))); box.replaceChildren(...ws.flatMap((w, k) => [hide.has(k) ? h("button", { type: "button", class: "gap", "aria-label": "Show this word", onclick: (e) => e.currentTarget.replaceWith(h("mark", null, w)) }, w.replace(/[\p{L}\p{N}]/gu, "\u00a0")) : w, " "])); more.hidden = stage >= 4; done.hidden = stage < 4; hint.textContent = ["Read it aloud twice.", "Now say it, filling the gaps.", "More are gone. Keep going.", "Nearly all from memory.", "Say the whole verse. Tap a gap only to peek."][stage]; };
      const hint = h("p", { class: "fa-kick" }), more = btn("Fade more words", "next", () => { stage++; paint(); }, ""), grade = (ok) => (e) => busy(e.currentTarget, async () => { await save({ ref: v.ref, ok }); i++; one(); }), done = h("div", { class: "fa-btns" }, btn("I knew it", "check", grade(true), ""), btn("Not yet", "refresh", grade(false)));
      main.replaceChildren(h("p", { class: "fa-kick" }, vs.length > 1 ? `${i + 1} of ${vs.length}` : "Learn by heart"), h("h1", null, v.ref), hint, box, more, done, h("div", { class: "fa-btns" }, listenButton(v.text, "Hear it"), btn("Stop", "close", home))); paint();
    }; one();
  }
  home();
}

/* ---------- people and the story ---------- */
export async function biblePeople(ctx) {
  const main = page(ctx, "People of the Bible", "/faith/learn");
  main.replaceChildren(h("h1", null, "People of the Bible"), h("p", { class: "muted" }, "Not one of them was perfect. That's rather the point."), ...PEOPLE.map(([n, t, w, l, refs]) => h("details", { class: "fa-fold" }, h("summary", null, h("b", null, n), h("small", null, t)), h("p", null, w), h("p", { class: "fa-act" }, l), h("div", { class: "fa-refs" }, refs.map((r) => refLink(r))), h("div", { class: "fa-btns" }, listenButton(`${n}. ${w} ${l}`, "Listen"), link(`/faith/ask?q=${encodeURIComponent(`Tell me the story of ${n} and what we can learn from it`)}`, "Tell me more", "chat")))));
}
export async function bibleTimeline(ctx) {
  const main = page(ctx, "The big story", "/faith/learn");
  main.replaceChildren(h("h1", null, "The big story"), h("p", { class: "muted" }, "Early dates are estimates, and Christians differ on some."), h("ol", { class: "fa-line" }, TIMELINE.map(([t, when, ref]) => h("li", null, h("small", null, when), h("b", null, t), refLink(ref)))), link("/faith/play/order", "Can you put them in order?", "puzzle", "btn"));
}
