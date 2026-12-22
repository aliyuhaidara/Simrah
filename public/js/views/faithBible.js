// v2.92 the Bible in My Faith: books, a comfortable reader, tap a verse to highlight, note, hear, explain, learn or share it,
// search, highlights, reading plans, and a whole Bible kept on the phone for reading with no signal.
import { inMyLanguage } from "../learn/inMyLanguage.js"; // v2.94
import { api } from "../api.js";
import { go } from "../main.js";
import { bar, confirmDialog, h, icon, sheet, toast } from "../ui.js";
import { say, stop as stopVoice } from "../voice.js";
import { BOOKS, GROUPS, bookById, parseRef, refPath } from "../faith/books.js";
import { PLANS, chapterName, planById } from "../faith/plans.js";
import { btn, busy, faithData, keepPlace, lastData, lastPlace, link, loading, logDay, mySettings, page, refLink, row, setLocal, shareVerse, tabs, today, trouble } from "./faith.js";

const ENGLISH = ["kjv", "web"], pref = (k, d) => { try { return localStorage.getItem(`simrah-bible-${k}`) || d; } catch { return d; } }, keep = (k, v) => { try { localStorage.setItem(`simrah-bible-${k}`, v); } catch { /* private */ } };
export const version = () => mySettings().version || "kjv";
/* ---------- a whole Bible on the phone ---------- */
const STORE = "simrah-bible-v1", whole = {};
async function fromPhone(v) {
  if (whole[v] !== undefined) return whole[v];
  try { const r = await (await caches.open(STORE)).match(`/api/faith/download/${v}`); if (!r) return (whole[v] = null); return (whole[v] = await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).json()); } catch { return (whole[v] = null); }
}
export async function keepBible(v) { const r = await fetch(`/api/faith/download/${v}`, { credentials: "same-origin" }); if (!r.ok) throw new Error("The Bible couldn't be downloaded just now."); const body = await r.arrayBuffer(); await (await caches.open(STORE)).put(`/api/faith/download/${v}`, new Response(body, { headers: { "content-type": "application/gzip" } })); delete whole[v]; if (!(await fromPhone(v))) throw new Error("This browser can't keep the Bible offline."); }
export async function dropBible(v) { await (await caches.open(STORE)).delete(`/api/faith/download/${v}`); delete whole[v]; }
export const haveBible = async (v) => !!(await fromPhone(v));
export async function readChapter(v, book, c) { const mine = ENGLISH.includes(v) && await fromPhone(v); if (mine) return { version: v, verses: mine[bookById[book].i][c - 1], local: true }; return api.get(`/api/faith/bible/${v}/${book}/${c}`, { quiet: true }); }

/* ---------- books ---------- */
export async function bibleHome(ctx) {
  const main = page(ctx, "The Bible"), nt = ctx.query.get("part") ? ctx.query.get("part") === "new" : pref("part", "new") === "new", place = lastPlace(), at = /^\/faith\/bible\/(\w+)\/(\d+)/.exec(place), list = h("div");
  const input = h("input", { class: "input", type: "search", placeholder: "Search, or go to John 3:16", "aria-label": "Search the Bible", enterkeyhint: "search" });
  const draw = (isNew) => { keep("part", isNew ? "new" : "old"); list.replaceChildren(h("div", { class: "fa-seg" }, [["Old Testament", false], ["New Testament", true]].map(([t, n]) => h("button", { type: "button", "aria-pressed": String(n === isNew), onclick: () => draw(n) }, t))),
    ...GROUPS.filter(([g]) => BOOKS.some((b) => b.group === g && b.nt === isNew)).map(([g, t]) => h("section", null, h("h2", { class: "fa-h" }, t), h("div", { class: "fa-books" }, BOOKS.filter((b) => b.group === g).map((b) => h("button", { type: "button", onclick: () => openBook(b) }, h("b", null, b.name), h("small", null, b.chapters === 1 ? "1 chapter" : `${b.chapters} chapters`))))))); };
  draw(nt);
  main.replaceChildren(tabs("/faith/bible"), h("form", { class: "fa-search", onsubmit: (e) => { e.preventDefault(); const q = input.value.trim(); if (!q) return; const r = parseRef(q); go(r ? refPath(r) : `/faith/search?q=${encodeURIComponent(q)}`); } }, input, h("button", { class: "btn", type: "submit", "aria-label": "Search" }, icon("search"))),
    at && bookById[at[1]] ? row(place, "bookmark", `Continue ${chapterName(`${at[1]}.${at[2]}`)}`, "Where you stopped reading") : null,
    h("div", { class: "fa-btns" }, link("/faith/plans", "Reading plans", "flag"), link("/faith/marks", "My highlights", "pencil")), list, h("p", { class: "fa-foot" }, "These are the 66 books shared by all churches. Catholic and Orthodox Bibles have some more."));
}
const openBook = (b) => sheet(b.name, (close) => h("div", { class: "fa-booksheet" }, h("p", null, b.about), h("p", { class: "muted small" }, `Written by ${b.who}. Key verse: `, refLink(`${b.name} ${b.key}`)), h("div", { class: "fa-chapters" }, Array.from({ length: b.chapters }, (_, i) => h("button", { type: "button", onclick: () => { close(); go(`/faith/bible/${b.id}/${i + 1}`); } }, String(i + 1))))));

/* ---------- the reader ---------- */
let versionsAre = null;
export const versionList = async () => (versionsAre ??= (await api.get("/api/faith/versions", { quiet: true })).versions);
export async function bibleReader(ctx) {
  const { params, query, main } = ctx, b = bookById[params.book], c = Number(params.ch); if (!b || !(c >= 1 && c <= b.chapters)) return go("/faith/bible", { replace: true });
  const name = chapterName(`${b.id}.${c}`); page(ctx, name, "/faith/bible", "fa-read"); main.replaceChildren(loading(`Opening ${name}…`));
  if (!lastData()) await faithData().catch(() => {}); const v = version();
  let d, marks = [], used = v;
  try { [d, marks] = await Promise.all([readChapter(v, b.id, c), api.get(`/api/faith/marks/${b.id}/${c}`, { quiet: true }).then((r) => r.marks).catch(() => [])]); }
  catch (e) { if (ENGLISH.includes(v)) return main.replaceChildren(trouble(e, () => bibleReader(ctx))); try { d = await readChapter("kjv", b.id, c); used = "kjv"; toast(e.message); } catch (e2) { return main.replaceChildren(trouble(e2, () => bibleReader(ctx))); } }
  if (!main.isConnected || !location.pathname.endsWith(`/${b.id}/${c}`)) return;
  keepPlace(`/faith/bible/${b.id}/${c}`);
  const mk = new Map(marks.map((m) => [Number(m.k.split(".")[2]), m])), want = /^(\d+)(?:-(\d+))?$/.exec(query.get("v") || ""), from = want ? +want[1] : 0, to = want ? +(want[2] || want[1]) : 0;
  const verses = d.verses.map((t, i) => ({ n: i + 1, t })).filter((x) => x.t);
  const text = h("div", { class: `fa-text z${pref("size", "2")}`, lang: ENGLISH.includes(used) ? "en" : d.lang || null }, verses.map(({ n, t }) => { const s = h("span", { class: `v ${mk.get(n)?.color || ""} ${mk.get(n)?.note ? "noted" : ""} ${n >= from && n <= to ? "want" : ""}`, id: `v${n}`, role: "button", tabindex: "0", onclick: () => open(n), onkeydown: (e) => { if (e.key === "Enter") open(n); } }, h("sup", null, String(n)), t, " "); return s; }));
  const el = (n) => text.querySelector(`#v${n}`), one = (n) => ({ ref: `${name}:${n}`, text: d.verses[n - 1] });
  function open(n) {
    const v1 = one(n), m = mk.get(n) || { color: "", note: "" };
    sheet(v1.ref, (close) => {
      const note = h("textarea", { class: "input", rows: 3, placeholder: "Write what this verse says to you", "aria-label": "Your note" }, m.note), out = h("div");
      const save = async (patch) => { const next = { ...m, ...patch, note: note.value }; Object.assign(m, next); mk.set(n, m); const s = el(n); s.className = `v ${m.color} ${m.note ? "noted" : ""}`; await api.put("/api/faith/marks", { k: `${b.id}.${c}.${n}`, color: m.color, note: m.note }).catch((e) => toast(e.message)); };
      const colors = h("div", { class: "fa-colors", role: "group", "aria-label": "Highlight" }, ["gold", "green", "blue", "pink", ""].map((k) => h("button", { type: "button", class: k || "none", "aria-label": k ? `Highlight ${k}` : "No highlight", "aria-pressed": String((m.color || "") === k), onclick: (e) => { save({ color: k }); [...colors.children].forEach((x) => x.setAttribute("aria-pressed", String(x === e.currentTarget))); } }, k ? null : icon("close"))));
      return h("div", { class: "fa-versesheet" }, h("blockquote", null, v1.text), colors,
        h("div", { class: "fa-acts" }, [["speaker", "Listen", () => { say(v1.text, { rate: 0.95 }); }], ["sparkle", "Explain", (e) => explain(e.currentTarget, out, n)], ["brain", "Learn by heart", (e) => busy(e.currentTarget, async () => { const r = await api.post("/api/faith/memory", { ref: v1.ref, day: today() }); setLocal({ memory: r.memory }); toast("Added to your memory verses."); })], ["share", "Share", () => { close(); shareVerse(v1); }], ["copy", "Copy", () => navigator.clipboard?.writeText(`“${v1.text}” ${v1.ref}`).then(() => toast("Copied"), () => toast("Copying isn't allowed here."))], ["globe", "In my language", () => { close(); inMyLanguage(v1.text, { title: v1.ref, bible: { book: b.id, chapter: c } }); }], ["globe", "Compare", async () => { out.replaceChildren(loading()); const rs = await Promise.all(["kjv", "web"].map((x) => readChapter(x, b.id, c).then((r) => [x === "kjv" ? "King James" : "World English", r.verses[n - 1]]).catch(() => null))); out.replaceChildren(...rs.filter((r) => r?.[1]).map(([t, w]) => h("p", null, h("b", null, `${t}: `), w))); }]].map(([ic, t, fn]) => h("button", { type: "button", onclick: fn }, icon(ic), t))),
        out, note, btn("Save note", "check", async () => { await save({}); toast(m.note ? "Note saved" : "Note removed"); close(); }, ""));
    }, { cls: "fa-sheet" });
  }
  async function explain(b1, out, n = 0) {
    await busy(b1, async () => { out.replaceChildren(loading("Simrah is thinking it through…")); try { out.replaceChildren(notesView(await api.post("/api/faith/explain", { book: b.id, chapter: c, verse: n }, { noOffline: true }))); } catch (e) { out.replaceChildren(h("p", { class: "notice" }, e.message)); } });
  }
  // listening, verse by verse, with the verse being read lit and kept in view
  let playing = false; const play = h("button", { class: "btn", type: "button", onclick: () => (playing ? halt() : start(Number(play.dataset.at) || from || 1)) }, icon("play"), "Listen");
  const halt = () => { playing = false; stopVoice(); play.replaceChildren(icon("play"), "Listen"); text.querySelector(".now")?.classList.remove("now"); };
  async function start(n) {
    playing = true; play.replaceChildren(icon("pause"), "Pause");
    for (const x of verses.filter((y) => y.n >= n)) { if (!playing || !text.isConnected) return; play.dataset.at = x.n; text.querySelector(".now")?.classList.remove("now"); const s = el(x.n); s.classList.add("now"); s.scrollIntoView({ block: "center", behavior: "smooth" }); const next = verses[verses.indexOf(x) + 1]; if (next) import("../voice.js").then((m) => m.prepare(next.t)); const r = await say(x.t, { rate: 0.95 }); if (r === false && playing) return halt(); }
    delete play.dataset.at; halt(); read();
  }
  ctx.onCleanup?.(() => { playing = false; });
  const seg = (dir) => { const i = c + dir; if (i >= 1 && i <= b.chapters) return [b.id, i]; const o = BOOKS[b.i + dir]; return o ? [o.id, dir > 0 ? 1 : o.chapters] : null; }, prev = seg(-1), next = seg(1);
  const finished = h("button", { class: "btn soft", type: "button", onclick: () => read(true) }, icon("check"), "I've read this chapter");
  function read(tap) { logDay({ read: true, chapter: `${b.id}.${c}` }); finished.replaceChildren(icon("check"), "Read"); finished.disabled = true; if (tap) toast("Well done. It's marked in your day."); }
  const out = h("div"), size = (n) => { const z = Math.max(1, Math.min(5, Number(pref("size", "2")) + n)); keep("size", String(z)); text.className = `fa-text z${z}`; };
  main.replaceChildren(
    h("div", { class: "fa-rbar" }, h("button", { class: "fa-where", type: "button", onclick: () => openBook(b) }, h("b", null, name), icon("next")), h("button", { class: "fa-ver", type: "button", onclick: () => pickVersion(ctx) }, used.length > 4 ? (d.language || "Version") : used.toUpperCase()), h("button", { class: "icon-btn", type: "button", "aria-label": "Smaller words", onclick: () => size(-1) }, "A−"), h("button", { class: "icon-btn", type: "button", "aria-label": "Bigger words", onclick: () => size(1) }, "A+")),
    c === 1 ? h("p", { class: "fa-intro" }, h("b", null, `${b.name}: `), `${b.about} Written by ${b.who}.`) : null, text, d.name ? h("p", { class: "muted small" }, d.name, d.license ? [" · ", h("a", { href: d.license, target: "_blank", rel: "noopener" }, "Translators and licence")] : null) : null,
    h("div", { class: "fa-btns" }, play, finished, btn("Chapter notes", "sparkle", (e) => explain(e.currentTarget, out))), out,
    h("nav", { class: "fa-pn" }, prev ? link(`/faith/bible/${prev[0]}/${prev[1]}`, chapterName(prev.join(".")), "", "fa-prev") : h("span"), next ? link(`/faith/bible/${next[0]}/${next[1]}`, chapterName(next.join(".")), "", "fa-next") : null));
  if (from) requestAnimationFrame(() => el(from)?.scrollIntoView({ block: "center" }));
}
export const notesView = (r) => h("div", { class: "fa-card fa-notes" }, h("p", { class: "fa-lead" }, r.sum), r.context ? h("p", null, r.context) : null, r.points?.length ? h("ul", null, r.points.map((p) => h("li", null, p))) : null, r.hard?.length ? h("dl", null, r.hard.flatMap(([w, m]) => [h("dt", null, w), h("dd", null, m)])) : null, r.live ? h("p", { class: "fa-act" }, h("b", null, "Live it: "), r.live) : null, r.verses?.length ? h("p", { class: "fa-refs" }, "See also ", r.verses.map((x) => refLink(x.ref))) : null, r.ask?.length ? h("details", null, h("summary", null, "Talk about it"), h("ul", null, r.ask.map((q) => h("li", null, q)))) : null, h("p", { class: "fa-foot" }, "Written by Simrah's AI. Check it against the passage and your church's teaching."));
async function pickVersion(ctx) {
  let list = []; try { list = await versionList(); } catch { list = [{ id: "kjv", name: "King James Version", language: "English" }, { id: "web", name: "World English Bible", language: "English" }]; }
  const now = version(), langs = [...new Set(list.map((x) => x.language))];
  sheet("Choose a Bible", (close) => h("div", { class: "fa-versions" }, langs.map((l) => h("section", null, h("b", null, l), list.filter((x) => x.language === l).map((x) => h("button", { type: "button", "aria-pressed": String(x.id === now), onclick: async () => { close(); const s = { ...mySettings(), version: x.id }; setLocal({ settings: s }); api.put("/api/faith/settings", { version: x.id }).catch(() => {}); bibleReader(ctx); } }, x.books === 27 ? `${x.name} (New Testament)` : x.name, x.id === now ? icon("check") : null)))), langs.length === 1 ? h("p", { class: "muted small" }, "Bibles in Yoruba, Igbo, Hausa and other Nigerian languages show here when their free library can be reached.") : null,
    h("section", null, h("b", null, "Igala"), h("a", { class: "fa-igala", href: `https://www.bible.com/audio-bible/2615/${ctx.params?.book || "GEN"}.${ctx.params?.ch || 1}.IGL70`, target: "_blank", rel: "noopener" }, "Igala Bible (Bible Society of Nigeria), on YouVersion"), h("p", { class: "muted small" }, "It is still under copyright, so it opens on YouVersion instead of here. For one verse in Igala, tap the verse and choose In my language."))));
}

/* ---------- search and highlights ---------- */
export async function bibleSearch(ctx) {
  const main = page(ctx, "Search the Bible", "/faith/bible"), q = ctx.query.get("q") || "", v = version() === "web" ? "web" : "kjv", out = h("div", { class: "fa-hits" }), input = h("input", { class: "input", type: "search", value: q, "aria-label": "Search the Bible", enterkeyhint: "search" });
  main.replaceChildren(h("form", { class: "fa-search", onsubmit: (e) => { e.preventDefault(); const r = parseRef(input.value); go(r ? refPath(r) : `/faith/search?q=${encodeURIComponent(input.value.trim())}`, { replace: true }); } }, input, h("button", { class: "btn", type: "submit", "aria-label": "Search" }, icon("search"))), out); if (!q) return;
  out.replaceChildren(loading("Searching all 66 books…"));
  try {
    const r = await api.get(`/api/faith/search?q=${encodeURIComponent(q)}&v=${v}`); if (r.path) return go(refPath({ book: bookById[r.path.book], ...r.path }), { replace: true });
    const words = q.toLowerCase().split(/\W+/).filter((w) => w.length > 1), lit = (t) => t.split(new RegExp(`\\b(${words.map((w) => w.replace(/[^\w]/g, "")).join("|") || "$^"})`, "i")).map((p, i) => (i % 2 ? h("mark", null, p) : p));
    out.replaceChildren(h("p", { class: "muted small" }, r.total ? `${r.total} verse${r.total === 1 ? "" : "s"}${r.total > r.hits.length ? `, the first ${r.hits.length} here` : ""}` : "Nothing found. Try fewer words, or the words of the other version."), ...r.hits.map((x) => h("a", { class: "fa-hit", href: `/faith/bible/${x.book}/${x.c}?v=${x.v}`, "data-link": "" }, h("b", null, x.ref), h("span", null, lit(x.text)))));
  } catch (e) { out.replaceChildren(trouble(e)); }
}
export async function bibleMarks(ctx) {
  const main = page(ctx, "My highlights", "/faith/bible"); main.replaceChildren(loading());
  try { const { marks } = await api.get("/api/faith/marks"); main.replaceChildren(h("h1", null, "Highlights and notes"), ...(marks.length ? marks.map((m) => h("a", { class: `fa-hit ${m.color}`, href: `/faith/bible/${m.k.split(".")[0]}/${m.k.split(".")[1]}?v=${m.k.split(".")[2]}`, "data-link": "" }, h("b", null, m.ref), h("span", null, m.text), m.note ? h("em", null, m.note) : null)) : [h("div", { class: "fa-card fa-empty" }, icon("pencil"), h("p", null, "Tap any verse while you read to colour it or write a note. They gather here."), link("/faith/bible", "Open the Bible", "book", "btn"))])); } catch (e) { main.replaceChildren(trouble(e, () => bibleMarks(ctx))); }
}

/* ---------- plans ---------- */
export async function faithPlans(ctx) {
  const main = page(ctx, "Reading plans", "/faith"); let d = lastData(); if (!d) { main.replaceChildren(loading()); try { d = await faithData(); } catch (e) { return main.replaceChildren(trouble(e, () => faithPlans(ctx))); } }
  const mine = new Map(d.plans.map((p) => [p.id, p])), card = (p) => { const m = mine.get(p.id); return h("a", { class: "fa-row", href: `/faith/plans/${p.id}`, "data-link": "" }, h("span", { class: "fa-ic" }, icon(p.icon)), h("span", { class: "grow" }, h("b", null, p.name), h("small", null, m ? (m.finished ? "Finished. Well done!" : `Day ${m.next + 1} of ${m.total}`) : `${p.about} ${p.days.length} days.`), m ? bar((m.done.length / m.total) * 100) : null), icon("next", "fa-go")); };
  main.replaceChildren(h("h1", null, "Reading plans"), h("p", { class: "muted" }, "A little every day. Miss one? Carry on; nobody is counting against you."), mine.size ? h("h2", { class: "fa-h" }, "Your plans") : null, ...PLANS.filter((p) => mine.has(p.id)).map(card), h("h2", { class: "fa-h" }, "Read right through"), ...PLANS.filter((p) => !p.short && !mine.has(p.id)).map(card), h("h2", { class: "fa-h" }, "For this moment"), ...PLANS.filter((p) => p.short && !mine.has(p.id)).map(card));
}
export async function faithPlan(ctx) {
  const plan = planById[ctx.params.id]; if (!plan) return go("/faith/plans", { replace: true }); const main = page(ctx, plan.name, "/faith/plans"); let plans = lastData()?.plans;
  if (!plans) { main.replaceChildren(loading()); try { plans = (await faithData()).plans; } catch (e) { return main.replaceChildren(trouble(e, () => faithPlan(ctx))); } }
  let at = null; const act = async (b) => { const r = await api.post(`/api/faith/plans/${plan.id}`, { day: today(), ...b }); setLocal({ plans: r.plans }); plans = r.plans; draw(); };
  const draw = () => {
    const m = plans.find((p) => p.id === plan.id), i = at ?? m?.next ?? 0, done = new Set(m?.done || []);
    main.replaceChildren(h("h1", null, plan.name), h("p", { class: "muted" }, plan.about),
      !m ? btn("Start today", "play", (e) => busy(e.currentTarget, () => act({ action: "start" })), "") : m.finished ? h("div", { class: "fa-card fa-done" }, icon("trophy"), h("h2", null, "You finished it!"), h("p", null, `${plan.days.length} days. Thank God, and choose another.`), link("/faith/plans", "More plans", "flag", "btn")) : h("div", { class: "fa-prog" }, bar((m.done.length / m.total) * 100), h("small", null, `${m.done.length} of ${m.total} days`)),
      m?.behind > 2 && !m.finished ? h("p", { class: "fa-tip" }, `You're ${m.behind} days behind the calendar. That's all right. `, h("button", { class: "fa-link", type: "button", onclick: (e) => busy(e.currentTarget, async () => { await act({ action: "catchup" }); toast("Fresh start: today is your next day."); }) }, "Start again from here")) : null,
      h("section", { class: "fa-card" }, h("p", { class: "fa-kick" }, `Day ${i + 1}`), ...plan.days[i].map((k) => row(`/faith/bible/${k.replace(".", "/")}`, "book", chapterName(k), "Open")), m ? btn(done.has(i) ? "Read. Tap to undo" : "I've read this day", "check", (e) => busy(e.currentTarget, async () => { const was = done.has(i); at = null; await act({ index: i, action: was ? "undo" : "" }); if (!was) toast("Marked. See you tomorrow."); }), done.has(i) ? "soft" : "") : null),
      h("details", { class: "fa-days", open: plan.days.length <= 31 }, h("summary", null, "All days"), h("div", null, plan.days.map((d, n) => h("button", { type: "button", class: `${done.has(n) ? "done" : ""} ${n === i ? "on" : ""}`, "aria-label": `Day ${n + 1}: ${d.map(chapterName).join(", ")}${done.has(n) ? ", read" : ""}`, onclick: () => { at = n; draw(); scrollTo({ top: 0, behavior: "smooth" }); } }, String(n + 1))))),
      m ? h("button", { class: "fa-link", type: "button", onclick: async () => { if (await confirmDialog("Leave this plan?", "Your place in it is cleared. Your highlights and reading days stay.", "Leave plan")) { await act({ action: "leave" }); go("/faith/plans"); } } }, "Leave this plan") : null);
  }; draw();
}
