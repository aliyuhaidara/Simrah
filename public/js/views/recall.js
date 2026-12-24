// v2.32 Simrah Gizmo: AI flashcards and quizzes from notes, files, a topic or a syllabus; spaced repetition; Learn,
// Flashcards, Quiz (with lives), timed Exam, Match and Live group quizzes; a tutor on every card; deck analytics; sharing;
// Quizlet/Anki import; and study that keeps working offline (answers are sent when the connection returns).
import { api } from "../api.js";
import { go, state } from "../main.js";
import { h, icon, toast, sheet, confirmDialog } from "../ui.js";

const LANGS = ["English", "Hausa", "Yoruba", "Igbo", "Igala", "Nigerian Pidgin", "Arabic", "French"];
const CURRICULA = ["", "WAEC (SSCE)", "NECO", "JAMB UTME", "BECE (Junior WAEC)", "IJMB", "JUPEB", "NABTEB", "University course", "ICAN / ACCA", "Nursing and Midwifery Council (NMCN)", "Medical licensing (MDCN)", "Professional certification", "IELTS / TOEFL"];
const TYPE_NAMES = { flash: "Flashcards", mcq: "Multiple choice", tf: "True or false", cloze: "Fill the gap", short: "Short answer" };
const rd = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full or private */ } };
const norm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
function fuzzy(a, b) { a = norm(a); b = norm(b); if (!a || !b) return false; if (a === b) return true; const m = a.length, n = b.length; if (Math.abs(m - n) > Math.max(2, n * .25)) return false; const d = Array.from({ length: m + 1 }, (_, i) => [i]); for (let j = 1; j <= n; j++) d[0][j] = j; for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n] <= Math.max(1, Math.floor(n * .2)); }
const shuffle = (a) => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
const working = (t) => h("div", { class: "rs-working" }, h("span", { class: "rs-dots3" }, h("i"), h("i"), h("i")), t);

/* Answers made offline wait here and are sent when the app is back online. */
const QKEY = "simrah.recall.queue";
async function review(cardId, grade, correct) {
  const item = { cardId, grade, correct, at: Date.now() };
  try { const r = await api.post("/api/recall/review", item); flush(); return r; } catch { const q = rd(QKEY, []); q.push(item); wr(QKEY, q.slice(-500)); return null; }
}
async function flush() { const q = rd(QKEY, []); if (!q.length || navigator.onLine === false) return; const left = []; for (const it of q) { try { await api.post("/api/recall/review", it); } catch { left.push(it); } } wr(QKEY, left); }
addEventListener("online", flush);

export async function recall({ main, setTitle, params }) {
  setTitle("Simrah Gizmo");
  if (!document.getElementById("recall-style")) document.head.append(h("link", { id: "recall-style", rel: "stylesheet", href: "/css/recall.css?v=2.32.0" }));
  main.className = "main rc-main";
  flush();
  if (params?.id) return deckPage(main, params.id);
  return home(main);
}

/* ---------- home ---------- */
async function home(main) {
  let d; try { d = await api.get("/api/recall"); wr("simrah.recall.home", d); } catch (e) { d = rd("simrah.recall.home", null); if (!d) { main.replaceChildren(h("p", { class: "notice" }, e.message)); return; } toast("Offline: showing your saved decks."); }
  const week = Object.fromEntries((d.week || []).map((x) => [x.day, x]));
  const days = [...Array(7)].map((_, i) => { const dt = new Date(Date.now() - (6 - i) * 864e5); const k = dt.toISOString().slice(0, 10); return { k, n: week[k]?.reviews || 0, l: dt.toLocaleDateString("en-NG", { weekday: "narrow" }) }; });
  const max = Math.max(10, ...days.map((x) => x.n));
  main.replaceChildren(h("div", { class: "rc" },
    h("section", { class: "rc-hero" },
      h("div", { class: "rc-hero-top" }, h("span", { class: "rc-logo" }, icon("bolt")), h("div", null, h("h1", null, "Simrah Gizmo"), h("p", null, "Turn anything into flashcards and quizzes. Remember it for the exam, and for life."))),
      h("div", { class: "rc-stats" }, [["flame", d.streak, "day streak"], ["bolt", d.xp, "XP"], ["check", d.today?.reviews || 0, "answered today"], ["clock", d.dueTotal, "cards due"]].map(([ic, n, l]) => h("div", { class: "rc-stat" }, icon(ic), h("b", null, Number(n || 0).toLocaleString("en-NG")), h("small", null, l)))),
      h("div", { class: "rc-week" }, days.map((x) => { const bar = h("i"); bar.style.height = `${Math.round(x.n / max * 100)}%`; return h("span", { title: `${x.n} answered` }, bar, h("small", null, x.l)); })),
      d.dueTotal ? h("button", { class: "btn big rc-go", type: "button", onclick: () => reviewAll(main, d) }, icon("bolt"), `Review ${d.dueTotal} due card${d.dueTotal === 1 ? "" : "s"}`) : h("p", { class: "rc-done" }, icon("check"), " All caught up. Make a deck or join a live quiz.")),
    h("div", { class: "rc-actions" },
      h("button", { type: "button", onclick: () => createSheet(d.ai) }, icon("sparkle"), h("b", null, "Make a deck"), h("small", null, "From notes, a file, a topic or a syllabus")),
      h("button", { type: "button", onclick: () => joinLive(main) }, icon("users"), h("b", null, "Join a live quiz"), h("small", null, "Enter the 6-digit code")),
      h("button", { type: "button", onclick: () => sharedSheet() }, icon("download"), h("b", null, "Get a shared deck"), h("small", null, "Enter a friend's deck code"))),
    h("h3", null, d.decks.length ? `Your decks · ${d.decks.length}` : "No decks yet"),
    h("div", { class: "rc-decks" }, ...d.decks.map((x) => { const pct = x.cards ? Math.round(x.mastered / x.cards * 100) : 0, bar = h("i"); bar.style.width = `${pct}%`;
      return h("button", { type: "button", class: "rc-deck", onclick: () => go(`/recall/${x.id}`) }, h("b", null, x.title), h("small", null, [x.subject, `${x.cards} cards`, x.lang !== "English" ? x.lang : ""].filter(Boolean).join(" · ")), h("span", { class: "rc-bar" }, bar), h("small", null, `${pct}% mastered${x.due ? ` · ${x.due} due` : ""}`)); }))));
}

function createSheet(aiOn) {
  sheet("Make a deck", (close) => {
    let mode = "notes";
    const seg = h("div", { class: "rc-seg" }), body = h("div", { class: "stack" });
    const MODES = [["notes", "Notes or file"], ["topic", "Topic or syllabus"], ["hand", "By hand"], ["import", "Quizlet / Anki"]];
    const drawSeg = () => seg.replaceChildren(...MODES.map(([k, l]) => h("button", { type: "button", class: mode === k ? "on" : "", onclick: () => { mode = k; drawSeg(); draw(); } }, l)));
    const opts = () => {
      const count = h("select", { class: "input" }, [10, 15, 20, 30, 40, 60].map((n) => h("option", { selected: n === 20 }, n)));
      const level = h("input", { class: "input", placeholder: "Level (e.g. SS2, 200 level, professional)", maxlength: 80 });
      const cur = h("select", { class: "input" }, CURRICULA.map((c) => h("option", { value: c }, c || "No particular exam")));
      const lang = h("select", { class: "input" }, LANGS.map((l) => h("option", null, l)));
      const types = Object.entries(TYPE_NAMES).map(([k, l]) => { const cb = h("input", { type: "checkbox", checked: true, value: k }); return [cb, h("label", { class: "rs-check" }, cb, h("span", null, l))]; });
      return { el: h("div", { class: "stack" }, h("div", { class: "hd-two" }, h("label", { class: "field" }, h("span", null, "Cards"), count), h("label", { class: "field" }, h("span", null, "Language"), lang)), h("label", { class: "field" }, h("span", null, "Exam or syllabus"), cur), level, h("div", { class: "rc-types" }, ...types.map((t) => t[1]))), get: () => ({ count: Number(count.value), level: level.value, curriculum: cur.value, lang: lang.value, types: types.filter(([cb]) => cb.checked).map(([cb]) => cb.value) }) };
    };
    const make = (label, getBody) => { const b = h("button", { class: "btn big", type: "button", disabled: !aiOn }, icon("sparkle"), aiOn ? label : "AI is off");
      b.onclick = async () => { b.disabled = true; const was = b.lastChild.textContent; b.lastChild.textContent = "Simrah is making your deck…"; try { const r = await api.post("/api/recall/generate", getBody()); close(); toast(`${r.added} cards ready.`); go(`/recall/${r.id}`); } catch (e) { toast(e.message); b.disabled = false; b.lastChild.textContent = was; } }; return b; };
    function draw() {
      if (mode === "notes") { const ta = h("textarea", { class: "input", rows: 8, maxlength: 60000, placeholder: "Paste your notes, a chapter, lecture slides or a past question paper. Or upload a file." }); const up = h("span"); import("../research/fileText.js").then(({ uploadInto }) => up.append(uploadInto(h, icon, toast, ta, { label: "Upload (PDF, Word, text)", max: 60000 })));
        const title = h("input", { class: "input", placeholder: "Deck title (optional)", maxlength: 140 }); const o = opts();
        body.replaceChildren(h("div", { class: "rs-field-top" }, h("span", null, "Your material"), up), ta, title, o.el, make("Make my deck", () => ({ text: ta.value, title: title.value, ...o.get() })), h("p", { class: "small muted" }, "Cards come only from your material, each with an explanation.")); }
      else if (mode === "topic") { const topic = h("input", { class: "input", placeholder: "e.g. Photosynthesis · Nigerian Constitution 1999 · Hooke's law", maxlength: 400 }); const o = opts();
        body.replaceChildren(topic, o.el, make("Make my deck", () => ({ topic: topic.value, title: topic.value, ...o.get() }))); }
      else if (mode === "hand") { const title = h("input", { class: "input", placeholder: "Deck title", maxlength: 140 }); const ta = h("textarea", { class: "input", rows: 8, placeholder: "One card per line: question | answer\ne.g. Capital of Nigeria | Abuja" });
        const b = h("button", { class: "btn big", type: "button" }, icon("check"), "Create deck"); b.onclick = async () => { const cards = ta.value.split("\n").map((l) => l.split("|")).filter((p) => p.length >= 2 && p[0].trim() && p[1].trim()).map(([f, ...r]) => ({ type: "flash", front: f.trim(), back: r.join("|").trim() })); if (!cards.length) return toast("Write at least one card as question | answer."); try { const r = await api.post("/api/recall/decks", { title: title.value || "My deck", cards }); close(); go(`/recall/${r.id}`); } catch (e) { toast(e.message); } };
        body.replaceChildren(title, ta, b); }
      else { const title = h("input", { class: "input", placeholder: "Deck title", maxlength: 140 }); const ta = h("textarea", { class: "input", rows: 8, placeholder: "Paste a Quizlet export (term and definition separated by a tab) or an Anki text export, or upload the .txt / .csv file." }); const up = h("span"); import("../research/fileText.js").then(({ uploadInto }) => up.append(uploadInto(h, icon, toast, ta, { label: "Upload export", multiple: false })));
        const b = h("button", { class: "btn big", type: "button" }, icon("download"), "Import"); b.onclick = async () => { const cards = ta.value.split(/\r?\n/).map((l) => (l.includes("\t") ? l.split("\t") : l.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/))).filter((p) => p.length >= 2 && p[0].trim()).map((p) => ({ type: "flash", front: p[0].replace(/^"|"$/g, "").trim(), back: p[1].replace(/^"|"$/g, "").replace(/<[^>]+>/g, "").trim() })).filter((c) => c.back); if (!cards.length) return toast("No cards found. Each line needs a term and a definition."); try { const r = await api.post("/api/recall/decks", { title: title.value || "Imported deck", cards, source: "import" }); close(); toast(`Imported ${r.added} cards.`); go(`/recall/${r.id}`); } catch (e) { toast(e.message); } };
        body.replaceChildren(h("div", { class: "rs-field-top" }, h("span", null, "Your export"), up), title, ta, b); }
    }
    drawSeg(); draw();
    return h("div", { class: "stack" }, seg, body);
  });
}
function sharedSheet() {
  sheet("Get a shared deck", (close) => {
    const code = h("input", { class: "input rc-code", placeholder: "Deck code (7 letters)", maxlength: 7 }), out = h("div");
    const look = h("button", { class: "btn", type: "button" }, "Find it");
    look.onclick = async () => { try { const r = await api.get(`/api/recall/shared/${encodeURIComponent(code.value.trim())}`); out.replaceChildren(h("div", { class: "cvs-opt" }, h("b", null, r.title), h("small", { class: "muted" }, `${r.cards} cards · from ${r.owner}`), h("ul", null, r.sample.map((s) => h("li", null, s.front))), h("button", { class: "btn small", type: "button", onclick: async () => { const c = await api.post(`/api/recall/shared/${encodeURIComponent(code.value.trim())}/copy`, {}); close(); go(`/recall/${c.id}`); } }, icon("plus"), "Add to my decks"))); } catch (e) { out.replaceChildren(h("p", { class: "rs-ai-err" }, e.message)); } };
    return h("div", { class: "stack" }, code, look, out);
  });
}

/* ---------- a deck ---------- */
async function deckPage(main, id) {
  let d; try { d = await api.get(`/api/recall/decks/${id}`); wr(`simrah.recall.deck.${id}`, d); } catch (e) { d = rd(`simrah.recall.deck.${id}`, null); if (!d) { main.replaceChildren(h("p", { class: "notice" }, e.message)); return; } toast("Offline: studying your saved copy."); }
  const cards = d.cards || [], now = Date.now();
  const due = cards.filter((c) => !c.review || Date.parse(c.review.due) <= now);
  const mastered = cards.filter((c) => c.review?.stability >= 21).length, seen = cards.filter((c) => c.review);
  const acc = seen.length ? Math.round(seen.reduce((s, c) => s + (c.review.accuracy ?? 0), 0) / seen.length) : null;
  const weakest = seen.filter((c) => c.review.accuracy != null).sort((a, b) => a.review.accuracy - b.review.accuracy || b.review.lapses - a.review.lapses).slice(0, 5);
  const mode = (ic, t, s, fn, hot) => h("button", { type: "button", class: "rc-mode" + (hot ? " hot" : ""), onclick: fn }, h("span", { class: "rc-mode-ic" }, icon(ic)), h("b", null, t), h("small", null, s));
  main.replaceChildren(h("div", { class: "rc" },
    h("div", { class: "rc-top" }, h("a", { class: "btn ghost small", href: "/recall", "data-link": "" }, icon("back"), "Recall"), h("h2", null, d.title)),
    h("div", { class: "rc-stats light" }, [["file", cards.length, "cards"], ["clock", due.length, "due now"], ["award", mastered, "mastered"], ["target", acc == null ? "–" : `${acc}%`, "accuracy"]].map(([ic, n, l]) => h("div", { class: "rc-stat" }, icon(ic), h("b", null, String(n)), h("small", null, l)))),
    h("div", { class: "rc-modes" },
      mode("bolt", "Learn", due.length ? `${Math.min(20, due.length)} cards, smart order` : "Practise the hardest cards", () => session(main, d, "learn"), true),
      mode("layers", "Flashcards", "Flip and rate yourself", () => session(main, d, "flash")),
      mode("heart", "Quiz", "Three lives, build a combo", () => session(main, d, "quiz")),
      mode("clock", "Exam", "Timed, results at the end", () => session(main, d, "exam")),
      mode("grid", "Match", "Pair them as fast as you can", () => match(main, d)),
      mode("users", "Live quiz", "Play together with a code", () => hostLive(main, d))),
    weakest.length ? h("section", { class: "rc-weak" }, h("h3", null, "Your weakest cards"), ...weakest.map((c) => h("div", { class: "rc-weak-row" }, h("span", null, c.front), h("b", null, `${c.review.accuracy}%`)))) : null,
    h("div", { class: "row wrap" },
      h("button", { class: "btn soft small", type: "button", onclick: () => moreCards(d) }, icon("sparkle"), "Add more with Simrah"),
      h("button", { class: "btn soft small", type: "button", onclick: () => editDeck(main, d) }, icon("edit"), "Edit cards"),
      h("button", { class: "btn soft small", type: "button", onclick: async () => { try { const r = await api.post(`/api/recall/decks/${id}/share`, {}); sheet("Share this deck", () => h("div", { class: "stack" }, h("p", null, "Friends open Simrah Gizmo, tap Get a shared deck and enter:"), h("p", { class: "rc-bigcode" }, r.code), h("button", { class: "btn small", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(`Study "${d.title}" with me on Simrah Gizmo. Deck code: ${r.code}`); toast("Copied."); } catch { toast("Select to copy."); } } }, icon("copy"), "Copy invitation"))); } catch (e) { toast(e.message); } } }, icon("send"), "Share"),
      h("button", { class: "btn ghost small", type: "button", onclick: async () => { if (await confirmDialog("Delete this deck?", "Its cards and your progress on them are deleted.", "Delete", "hold")) { try { await api.delete(`/api/recall/decks/${id}`); go("/recall"); } catch (e) { toast(e.message); } } } }, icon("trash"), "Delete")),
    h("h3", null, `Cards · ${cards.length}`),
    h("div", { class: "rc-cards" }, ...cards.slice(0, 200).map((c) => h("div", { class: "rc-card-row" }, h("span", { class: "rc-type" }, TYPE_NAMES[c.type]), h("b", null, c.front), h("small", null, c.back), c.review ? h("small", { class: "muted" }, `${c.review.accuracy ?? "–"}% · next in ${Math.max(0, Math.round((Date.parse(c.review.due) - now) / 864e5))} d`) : h("small", { class: "muted" }, "new"))))));
}
function moreCards(d) {
  sheet("Add more cards", (close) => { const ta = h("textarea", { class: "input", rows: 6, placeholder: "More notes, or leave empty to cover the topic further" }); const n = h("select", { class: "input" }, [5, 10, 20].map((x) => h("option", { selected: x === 10 }, x)));
    const b = h("button", { class: "btn big", type: "button" }, icon("sparkle"), "Add"); b.onclick = async () => { b.disabled = true; try { const r = await api.post("/api/recall/generate", { deckId: d.id, text: ta.value, topic: `${d.title}${d.subject ? ` (${d.subject})` : ""} — cover ideas not yet in the deck`, count: Number(n.value), lang: d.lang, level: d.level }); toast(`${r.added} cards added.`); close(); go(`/recall/${d.id}`, { replace: true }); } catch (e) { toast(e.message); b.disabled = false; } };
    return h("div", { class: "stack" }, ta, n, b); });
}
function editDeck(main, d) {
  const cards = d.cards.map((c) => ({ ...c }));
  const title = h("input", { class: "input", value: d.title, maxlength: 140 }), list = h("div", { class: "stack" });
  const draw = () => list.replaceChildren(...cards.map((c, i) => { const f = h("textarea", { class: "input", rows: 2 }, c.front), b = h("textarea", { class: "input", rows: 2 }, c.back), e = h("textarea", { class: "input", rows: 2, placeholder: "Explanation (optional)" }, c.explanation || "");
    f.oninput = () => (c.front = f.value); b.oninput = () => (c.back = b.value); e.oninput = () => (c.explanation = e.value);
    return h("div", { class: "cvs-item" }, h("div", { class: "cvs-item-top" }, h("b", null, `${i + 1}. ${TYPE_NAMES[c.type]}`), h("button", { class: "cvs-mini", type: "button", "aria-label": "Delete card", onclick: () => { cards.splice(i, 1); draw(); } }, icon("trash"))), f, b, c.type === "mcq" ? h("small", { class: "muted" }, `Options: ${c.options.join(" · ")}`) : null, e); }));
  draw();
  const save = h("button", { class: "btn big", type: "button" }, icon("check"), "Save changes");
  save.onclick = async () => { save.disabled = true; try { await api.put(`/api/recall/decks/${d.id}`, { title: title.value, cards }); toast("Saved."); go(`/recall/${d.id}`, { replace: true }); } catch (e) { toast(e.message); save.disabled = false; } };
  main.replaceChildren(h("div", { class: "rc" }, h("div", { class: "rc-top" }, h("button", { class: "btn ghost small", type: "button", onclick: () => go(`/recall/${d.id}`, { replace: true }) }, icon("back"), "Back"), h("h2", null, "Edit cards")), title, list, h("button", { class: "btn ghost small", type: "button", onclick: () => { cards.push({ type: "flash", front: "", back: "", options: [], explanation: "" }); draw(); } }, icon("plus"), "Add a card"), save));
}

/* ---------- study sessions ---------- */
function options(card, deck) {
  if (card.type === "mcq" || card.type === "tf") return shuffle(card.options);
  const others = shuffle(deck.cards.filter((c) => c.id !== card.id && c.back && c.back.length < 120).map((c) => c.back)).filter((x, i, a) => a.indexOf(x) === i && x !== card.back).slice(0, 3);
  return shuffle([card.back, ...others]);
}
async function reviewAll(main, homeData) {
  const decks = homeData.decks.filter((x) => x.due).slice(0, 5); const all = [];
  for (const x of decks) { try { const d = await api.get(`/api/recall/decks/${x.id}`); all.push(...d.cards.filter((c) => !c.review || Date.parse(c.review.due) <= Date.now()).map((c) => ({ ...c, deckCards: d.cards }))); } catch { /* skip */ } }
  session(main, { id: null, title: "Due today", cards: all }, "learn");
}
function session(main, deck, kind) {
  const now = Date.now();
  let pool = kind === "learn" ? [...deck.cards.filter((c) => !c.review || Date.parse(c.review.due) <= now)] : shuffle(deck.cards);
  if (kind === "learn" && pool.length < 5) pool = [...deck.cards].sort((a, b) => (a.review?.accuracy ?? 0) - (b.review?.accuracy ?? 0));
  const N = kind === "exam" ? Math.min(30, pool.length) : Math.min(20, pool.length);
  const queue = (kind === "learn" ? pool.sort((a, b) => (a.review ? Date.parse(a.review.due) : 0) - (b.review ? Date.parse(b.review.due) : 0)) : pool).slice(0, N);
  if (!queue.length) return toast("This deck has no cards yet.");
  let i = 0, right = 0, xp = 0, lives = 3, combo = 0, best = 0; const missed = [], requeued = new Set();
  const examEnds = kind === "exam" ? Date.now() + queue.length * 45_000 : 0; let examTimer = null;
  const stage = h("div", { class: "rc-stage" }), bar = h("i"), progress = h("span", { class: "rc-bar" }, bar), hud = h("div", { class: "rc-hud" });
  const end = async () => {
    clearInterval(examTimer); const pct = Math.round(right / Math.max(1, i) * 100);
    stage.replaceChildren(h("div", { class: "rc-end" }, h("span", { class: "rc-end-ic" }, icon(pct >= 70 ? "award" : "target")), h("h2", null, pct >= 85 ? "Excellent!" : pct >= 70 ? "Well done!" : pct >= 50 ? "Good effort" : "Keep going"),
      h("p", { class: "rc-end-score" }, `${right} / ${i} correct · ${pct}%`), kind !== "flash" ? h("p", null, `+${xp} XP${best > 2 ? ` · best combo ${best}` : ""}`) : null,
      missed.length ? h("section", { class: "rc-weak" }, h("h3", null, "Go over these"), ...missed.map((c) => h("div", { class: "rc-weak-row col" }, h("b", null, c.front), h("span", null, c.back), c.explanation ? h("small", null, c.explanation) : null))) : null,
      h("div", { class: "row wrap" }, h("button", { class: "btn", type: "button", onclick: () => session(main, deck, kind) }, icon("refresh"), "Again"), deck.id ? h("button", { class: "btn ghost", type: "button", onclick: () => go(`/recall/${deck.id}`, { replace: true }) }, "Back to the deck") : h("a", { class: "btn ghost", href: "/recall", "data-link": "" }, "Done"))));
  };
  const hudDraw = () => { bar.style.width = `${Math.round(i / queue.length * 100)}%`; hud.replaceChildren(h("span", null, `${Math.min(i + 1, queue.length)} / ${queue.length}`), kind === "quiz" ? h("span", { class: "rc-lives" }, "♥".repeat(lives) + "♡".repeat(3 - lives)) : null, kind === "quiz" && combo > 1 ? h("span", { class: "rc-combo" }, `${combo}× combo`) : null, kind === "exam" ? h("span", { class: "rc-timer" }) : null, h("button", { class: "cvs-mini", type: "button", "aria-label": "Stop", onclick: end }, icon("close"))); };
  if (kind === "exam") examTimer = setInterval(() => { const s = Math.max(0, Math.round((examEnds - Date.now()) / 1000)); const t = hud.querySelector(".rc-timer"); if (t) t.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; if (!s) end(); }, 500);
  function next() { i++; if (kind === "quiz" && lives <= 0) return end(); if (i >= queue.length) return end(); show(); }
  async function grade(c, g, ok, startedAt) {
    if (kind !== "flash" && ok && Date.now() - startedAt < 5000 && g === 3) g = 4;
    if (ok) { right++; combo++; best = Math.max(best, combo); xp += kind === "quiz" ? 2 * Math.min(5, combo) : 2; } else { combo = 0; xp += 1; if (kind === "quiz") lives--; missed.push(c); if (kind === "learn" && !requeued.has(c.id)) { requeued.add(c.id); queue.push(c); } }
    review(c.id, g, ok);
  }
  const tutor = (c, answer) => h("button", { class: "btn ghost small", type: "button", onclick: async (e) => { const b = e.currentTarget; b.disabled = true; b.replaceWith(working("Simrah is explaining…")); try { const r = await api.post("/api/recall/explain", { cardId: c.id, answer }); stage.querySelector(".rs-working")?.replaceWith(h("div", { class: "rc-tutor" }, r.whyWrong ? h("p", null, h("b", null, "Why: "), r.whyWrong) : null, h("p", null, r.explanation), r.example ? h("p", null, h("b", null, "Example: "), r.example) : null, r.memoryHook ? h("p", { class: "rc-hook" }, icon("bulb"), " ", r.memoryHook) : null)); } catch (er) { stage.querySelector(".rs-working")?.replaceWith(h("p", { class: "rs-ai-err" }, er.message)); } } }, icon("sparkle"), "Explain it, Simrah");
  function feedback(c, ok, answer) {
    if (kind === "exam") return next();
    stage.append(h("div", { class: "rc-feedback " + (ok ? "ok" : "bad") }, h("b", null, ok ? (combo > 2 ? `Correct · ${combo} in a row!` : "Correct") : "Not quite"), !ok ? h("p", null, h("span", { class: "muted" }, "Answer: "), h("b", null, c.back)) : null, c.explanation ? h("p", null, c.explanation) : null,
      h("div", { class: "row wrap" }, h("button", { class: "btn", type: "button", onclick: next }, i + 1 >= queue.length ? "Finish" : "Next", icon("next")), c.id ? tutor(c, ok ? "" : answer) : null)));
    stage.querySelector(".rc-feedback .btn")?.focus();
  }
  function show() {
    hudDraw(); const c = queue[i], startedAt = Date.now(), ctx = c.deckCards ? { cards: c.deckCards } : deck;
    const q = h("div", { class: "rc-q" }, h("small", { class: "rc-type" }, TYPE_NAMES[c.type]), h("p", null, c.type === "cloze" ? c.front.replace(/_{2,}/g, "_____") : c.front));
    if (kind === "flash" || (kind === "learn" && c.type === "flash")) {
      const flip = h("button", { class: "btn big", type: "button" }, "Show answer"); stage.replaceChildren(h("div", { class: "rc-flip" }, q, flip));
      flip.onclick = () => { stage.replaceChildren(h("div", { class: "rc-flip back" }, q, h("div", { class: "rc-answer" }, c.back), c.explanation ? h("p", { class: "small muted" }, c.explanation) : null,
        h("div", { class: "rc-grades" }, [[1, "Again", "bad"], [2, "Hard", "warn"], [3, "Good", "ok"], [4, "Easy", "easy"]].map(([g, l, cls]) => h("button", { type: "button", class: cls, onclick: () => { grade(c, g, g > 1, startedAt); next(); } }, l))))); };
      return;
    }
    const useOptions = kind === "quiz" || kind === "exam" || c.type === "mcq" || c.type === "tf";
    if (useOptions) {
      const opts = options(c, ctx), box = h("div", { class: "rc-options" });
      opts.forEach((o) => box.append(h("button", { type: "button", onclick: (e) => { if (box.dataset.done) return; box.dataset.done = "1"; const ok = o === c.back; e.currentTarget.classList.add(ok ? "ok" : "bad"); if (!ok && kind !== "exam") [...box.children].find((b) => b.textContent === c.back)?.classList.add("ok"); grade(c, ok ? 3 : 1, ok, startedAt); feedback(c, ok, o); } }, o)));
      stage.replaceChildren(q, box); return;
    }
    const inp = h("input", { class: "input rc-input", placeholder: c.type === "cloze" ? "The missing word(s)" : "Your answer", autocomplete: "off" }), check = h("button", { class: "btn", type: "button" }, "Check");
    const go2 = () => { if (check.disabled) return; check.disabled = true; inp.disabled = true; const ok = fuzzy(inp.value, c.back); grade(c, ok ? 3 : 1, ok, startedAt); feedback(c, ok, inp.value);
      if (!ok && kind !== "exam") stage.querySelector(".rc-feedback .row")?.prepend(h("button", { class: "btn ghost small", type: "button", onclick: () => { right++; missed.pop(); review(c.id, 3, true); next(); } }, "I was right")); };
    check.onclick = go2; inp.addEventListener("keydown", (e) => { if (e.key === "Enter") go2(); });
    stage.replaceChildren(q, h("div", { class: "row" }, inp, check)); setTimeout(() => inp.focus(), 50);
  }
  main.replaceChildren(h("div", { class: "rc rc-session" }, h("div", { class: "rc-top" }, h("b", null, `${{ learn: "Learn", flash: "Flashcards", quiz: "Quiz", exam: "Exam" }[kind]} · ${deck.title}`)), progress, hud, stage));
  show();
}

function match(main, deck) {
  const pairs = shuffle(deck.cards.filter((c) => c.back.length < 80 && c.front.length < 120)).slice(0, 6);
  if (pairs.length < 3) return toast("Match needs at least three short cards.");
  const tiles = shuffle(pairs.flatMap((c) => [{ id: c.id, t: c.front, s: "f" }, { id: c.id, t: c.back, s: "b" }]));
  let pick = null, done = 0, misses = 0; const t0 = Date.now(), clock = h("b", null, "0.0s"); const grid = h("div", { class: "rc-match" });
  const timer = setInterval(() => { clock.textContent = `${((Date.now() - t0) / 1000).toFixed(1)}s`; }, 100);
  tiles.forEach((x) => { const b = h("button", { type: "button" }, x.t); b.onclick = () => {
    if (b.classList.contains("gone") || b === pick?.b) return;
    if (!pick) { pick = { x, b }; b.classList.add("sel"); return; }
    if (pick.x.id === x.id && pick.x.s !== x.s) { b.classList.add("gone"); pick.b.classList.add("gone"); pick.b.classList.remove("sel"); pick = null; if (++done === pairs.length) { clearInterval(timer); const s = ((Date.now() - t0) / 1000 + misses * 2).toFixed(1); const best = rd(`simrah.recall.match.${deck.id}`, null); if (!best || Number(s) < best) wr(`simrah.recall.match.${deck.id}`, Number(s)); grid.replaceWith(h("div", { class: "rc-end" }, h("h2", null, `${s} seconds`), h("p", null, misses ? `${misses} wrong pair${misses === 1 ? "" : "s"} (+2 s each)` : "No mistakes!"), best && Number(s) >= best ? h("p", { class: "muted" }, `Your best: ${best}s`) : h("p", null, "New best!"), h("div", { class: "row wrap" }, h("button", { class: "btn", type: "button", onclick: () => match(main, deck) }, "Play again"), h("button", { class: "btn ghost", type: "button", onclick: () => go(`/recall/${deck.id}`, { replace: true }) }, "Back")))); } }
    else { misses++; b.classList.add("bad"); pick.b.classList.add("bad"); const a = pick.b; setTimeout(() => { a.classList.remove("bad", "sel"); b.classList.remove("bad"); }, 450); pick = null; } }; grid.append(b); });
  main.replaceChildren(h("div", { class: "rc" }, h("div", { class: "rc-top" }, h("button", { class: "btn ghost small", type: "button", onclick: () => { clearInterval(timer); go(`/recall/${deck.id}`, { replace: true }); } }, icon("back"), "Back"), h("h2", null, "Match"), clock), h("p", { class: "small muted" }, "Tap a question, then its answer."), grid));
}

/* ---------- live quizzes ---------- */
function livePlay(main, code, initial) {
  let st = initial, timer = null, tick = null; const box = h("div", { class: "rc-live" });
  const stop = () => { clearInterval(timer); clearInterval(tick); };
  const draw = () => {
    const board = h("ol", { class: "rc-board" }, ...st.players.slice(0, 10).map((p) => h("li", { class: p.me ? "me" : "" }, h("span", null, p.name), h("b", null, p.score.toLocaleString("en-NG")))));
    if (st.phase === "lobby") box.replaceChildren(h("p", { class: "muted" }, "Live quiz code"), h("p", { class: "rc-bigcode" }, st.code), h("p", null, `${st.players.length} player${st.players.length === 1 ? "" : "s"} in`), board, st.host ? h("button", { class: "btn big", type: "button", onclick: () => act("next") }, icon("bolt"), "Start") : h("p", { class: "muted" }, "Waiting for the host to start…"));
    else if (st.phase === "question" || st.phase === "reveal") {
      const q = st.question, left = h("b", { class: "rc-timer" }); clearInterval(tick); if (st.phase === "question") tick = setInterval(() => { left.textContent = `${Math.max(0, Math.ceil((q.endsAt - Date.now()) / 1000))}s`; }, 250);
      const opts = h("div", { class: "rc-options" }, ...q.options.map((o) => h("button", { type: "button", class: st.phase === "reveal" ? (o === q.answer ? "ok" : o === st.mine ? "bad" : "") : o === st.mine ? "sel" : "", disabled: st.phase !== "question" || st.mine != null, onclick: () => act("answer", { index: st.index, choice: o }) }, o)));
      box.replaceChildren(h("div", { class: "rc-hud" }, h("span", null, `Question ${st.index + 1} / ${st.total}`), st.phase === "question" ? left : null, st.phase === "question" ? h("span", null, `${st.answered} answered`) : null), h("div", { class: "rc-q" }, h("p", null, q.front)), opts,
        st.phase === "reveal" && q.explanation ? h("p", { class: "small" }, q.explanation) : null, st.phase === "reveal" ? board : null,
        st.host ? h("button", { class: "btn", type: "button", onclick: () => act("next") }, st.phase === "question" ? "Show the answer" : st.index + 1 >= st.total ? "Final results" : "Next question") : null);
    } else { stop(); box.replaceChildren(h("h2", null, "Final results"), board, h("a", { class: "btn", href: "/recall", "data-link": "" }, "Done")); }
  };
  const act = async (what, body = {}) => { try { st = await api.post(`/api/recall/live/${code}/${what}`, body); draw(); } catch (e) { toast(e.message); } };
  timer = setInterval(async () => { if (!box.isConnected) return stop(); try { st = await api.get(`/api/recall/live/${code}`); draw(); } catch (e) { stop(); toast(e.message); } }, 1500);
  main.replaceChildren(h("div", { class: "rc" }, h("div", { class: "rc-top" }, h("a", { class: "btn ghost small", href: "/recall", "data-link": "" }, icon("back"), "Leave"), h("h2", null, `Live · ${st.title}`)), box));
  draw();
}
function hostLive(main, deck) {
  sheet("Start a live quiz", (close) => { const n = h("select", { class: "input" }, [5, 10, 15, 20].map((x) => h("option", { selected: x === 10 }, x))), s = h("select", { class: "input" }, [10, 20, 30, 45].map((x) => h("option", { value: x, selected: x === 20 }, `${x} seconds a question`)));
    const b = h("button", { class: "btn big", type: "button" }, icon("users"), "Open the room"); b.onclick = async () => { try { const r = await api.post("/api/recall/live", { deckId: deck.id, count: Number(n.value), seconds: Number(s.value) }); close(); livePlay(main, r.code, r); } catch (e) { toast(e.message); } };
    return h("div", { class: "stack" }, h("p", { class: "small muted" }, "Everyone joins from Simrah Gizmo with the code. Faster correct answers score more."), h("label", { class: "field" }, h("span", null, "Questions"), n), h("label", { class: "field" }, h("span", null, "Time"), s), b); });
}
function joinLive(main) {
  sheet("Join a live quiz", (close) => { const code = h("input", { class: "input rc-code", inputmode: "numeric", maxlength: 6, placeholder: "6-digit code" }), name = h("input", { class: "input", maxlength: 30, value: String(state.user?.name || "").split(" ")[0], placeholder: "Your name" });
    const b = h("button", { class: "btn big", type: "button" }, icon("next"), "Join"); b.onclick = async () => { try { const r = await api.post(`/api/recall/live/${code.value.trim()}/join`, { name: name.value }); close(); livePlay(main, code.value.trim(), r); } catch (e) { toast(e.message); } };
    return h("div", { class: "stack" }, code, name, b); });
}
