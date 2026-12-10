// v1.62 Brain training with the AI, kept cheap (src/aiGames.js): Twenty Questions and Explain It ask the server (short
// calls on the fast model, answers kept for everyone), and Reasoning Puzzles uses puzzles written ahead and kept on the phone,
// so it works offline and costs nothing to play.
import { api } from "../api.js";
import { h, icon } from "../ui.js";
import { freshPick, pickOf, tone, unseenIn } from "./engine.js";
import { PUZZLES, PUZZLE_KINDS } from "./riddles.js";

const head = (...kids) => h("div", { class: "bg-head" }, ...kids);
const stat = (label, el) => h("div", { class: "bg-stat" }, h("small", null, label), el);
const offline = (stage) => stage.replaceChildren(h("p", { class: "notice" }, icon("wifioff"), " This exercise needs a connection. Reasoning Puzzles and the other exercises work offline."));
const leftLine = (n) => (n == null ? "" : `${n} AI turn${n === 1 ? "" : "s"} left today. Questions others asked before are free.`);

/* ---------- Twenty Questions (v1.62 "Guess the Secret") ---------- */
export const secret = {
  id: "secret", name: "Twenty Questions", mark: "20", skill: "logic", maxLevel: 1, online: true,
  blurb: "Simrah has something in mind. Identify it with at most 20 yes-or-no questions: deduction, not luck.",
  run(stage, { done }) {
    let game = null, over = false;
    const log = h("div", { class: "ai-log" }), countEl = h("b", null, "0/20"), left = h("p", { class: "small muted center", style: { margin: 0 } });
    const input = h("input", { class: "input", maxlength: 160, placeholder: "Ask a yes or no question, e.g. Can it fly?", "aria-label": "Your question" });
    const ask = h("button", { class: "btn", type: "submit" }, "Ask");
    const form = h("form", { class: "row", style: { gap: "8px" } }, h("div", { class: "grow" }, input), ask);
    const line = (q, a, note) => log.prepend(h("div", { class: `ai-qa ${a}` }, h("span", null, q), h("b", null, { yes: "Yes", no: "No", sometimes: "Sometimes", unclear: "Not sure", right: "Correct", wrong: "No, not that" }[a] || a), note ? h("small", null, note) : null));
    const end = (r) => {
      if (over) return; over = true;
      tone(r.won ? "win" : "bad");
      log.prepend(h("div", { class: `bg-vs ${r.won ? "won" : "lost"}` }, h("b", null, r.won ? `Correct: it was ${r.secret}.` : `It was ${r.secret}.`), h("span", null, r.won ? `Found in ${r.asked} question${r.asked === 1 ? "" : "s"}` : "Not found within 20 questions")));
      form.replaceWith(h("button", { class: "btn block", type: "button", onclick: () => done({ score: r.score, points: r.won ? Math.max(30, 100 - r.asked * 3) : 10, summary: r.won ? `Found "${r.secret}" in ${r.asked} questions` : `It was "${r.secret}"` }) }, "See my result", icon("next")));
    };
    const busy = (on) => { ask.disabled = on; input.disabled = on; };
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const q = input.value.trim();
      if (!q || over) return;
      busy(true);
      try {
        const r = guessing ? await api.post(`/api/ai-games/secret/${game.id}/guess`, { guess: q }) : await api.post(`/api/ai-games/secret/${game.id}/ask`, { q });
        input.value = "";
        if (r.answer) { line(q, r.answer, r.note); tone("tap"); } else if (r.right !== undefined) { line(q, r.right ? "right" : "wrong"); if (!r.right) tone("bad"); }
        countEl.textContent = `${r.asked}/20`;
        if (r.left !== undefined) left.textContent = leftLine(r.left);
        if (r.done) end(r);
      } catch (err) { line(q, "unclear", err.message); }
      busy(false); input.focus();
    });
    let guessing = false;
    const guess = h("button", { class: "btn soft small", type: "button", onclick: () => {
      guessing = !guessing;
      guess.textContent = guessing ? "Back to questions" : "Make a guess";
      ask.textContent = guessing ? "Guess" : "Ask";
      input.placeholder = guessing ? "What is it? Type your guess" : "Ask a yes or no question, e.g. Can it fly?";
      input.focus();
    } }, "Make a guess");
    const hint = h("button", { class: "btn ghost small", type: "button", onclick: async () => {
      if (over) return;
      try { const r = await api.post(`/api/ai-games/secret/${game.id}/hint`, {}); log.prepend(h("div", { class: "ai-qa hint" }, h("span", null, "Hint"), h("b", null, r.hint))); } catch (err) { line("Hint", "unclear", err.message); }
    } }, "Hint");
    const quit = h("button", { class: "btn ghost small", type: "button", onclick: async () => { if (!over) try { end(await api.post(`/api/ai-games/secret/${game.id}/give-up`, {})); } catch { /* offline */ } } }, "Give up");
    (async () => {
      try { game = await api.post("/api/ai-games/secret", {}); } catch (e) { return navigator.onLine ? stage.replaceChildren(h("p", { class: "notice" }, e.message)) : offline(stage); }
      left.textContent = leftLine(game.left);
      stage.replaceChildren(head(stat("Questions", countEl), stat("It's", h("b", null, game.category))),
        h("div", { class: "ai-secret" }, h("p", null, `I have ${game.categoryName} in mind. Ask yes-or-no questions to narrow it down; you have 20. Good questions halve the possibilities.`)),
        form, h("div", { class: "row wrap center", style: { gap: "6px" } }, guess, hint, quit), h("p", { class: "small muted center", style: { margin: 0 } }, "A hint costs 2 points of your score."), left, log);
      input.focus();
    })();
    stage.replaceChildren(h("p", { class: "bg-msg" }, "Simrah is choosing…"));
    return () => {};
  },
};

/* ---------- Explain It ---------- */
export const teach = {
  id: "teach", name: "Explain It", mark: "EX", skill: "knowledge", maxLevel: 1, online: true,
  blurb: "The Feynman technique: explain a topic in your own words. Simrah scores it and shows a sharper version.",
  run(stage, { done }) {
    const box = h("textarea", { class: "input", rows: 5, maxlength: 900, placeholder: "Explain it as if to a friend who has never heard of it…", "aria-label": "Your explanation" });
    const custom = h("input", { class: "input", maxlength: 100, placeholder: "Or type any topic", "aria-label": "Topic" });
    let topic = "";
    const chips = h("div", { class: "bg-levels" }), out = h("div", { class: "stack" }), left = h("p", { class: "small muted", style: { margin: 0 } });
    const go = h("button", { class: "btn big block", type: "button" }, icon("check"), "Check my explanation");
    const draw = (t) => chips.replaceChildren(...[...t.mine.map((x) => ["•", x]), ...t.general.map((x) => ["", x])].map(([e, x]) => h("button", { type: "button", class: "chef-chip" + (topic === x ? " on" : ""), onclick: () => { topic = x; custom.value = ""; draw(t); } }, `${e}${e ? " " : ""}${x}`)));
    custom.addEventListener("input", () => { topic = custom.value.trim(); chips.querySelectorAll(".on").forEach((b) => b.classList.remove("on")); });
    go.addEventListener("click", async () => {
      if (!topic) return out.replaceChildren(h("p", { class: "notice small" }, "Choose a topic first."));
      go.disabled = true; go.lastChild.textContent = "Simrah is reading…";
      try {
        const r = await api.post("/api/ai-games/teach", { topic, text: box.value });
        left.textContent = leftLine(r.left);
        tone(r.score >= 70 ? "win" : r.score >= 45 ? "ok" : "tap");
        const list = (title, items, cls) => (items.length ? h("div", { class: `ai-list ${cls}` }, h("b", null, title), h("ul", null, ...items.map((x) => h("li", null, x)))) : null);
        out.replaceChildren(h("section", { class: "card stack ai-teach" },
          h("div", { class: "row", style: { gap: "12px", alignItems: "center" } }, h("div", { class: "bg-ring sm", style: { "--p": `${r.score * 3.6}deg` } }, h("div", null, h("b", null, String(r.score)), h("small", null, "/ 100"))), h("p", { style: { margin: 0 } }, r.verdict)),
          list("Done well", r.good, "good"), list("Missing or not quite right", r.missing, "miss"),
          r.better ? h("div", { class: "ai-better" }, h("b", null, "A sharper version"), h("p", null, r.better)) : null,
          h("button", { class: "btn block", type: "button", onclick: () => done({ score: r.score * 10, points: r.score, summary: `${topic}: ${r.score}/100` }) }, "Finish", icon("next"))));
      } catch (e) { out.replaceChildren(h("p", { class: "notice small" }, e.message)); }
      go.disabled = false; go.lastChild.textContent = "Check my explanation";
    });
    (async () => {
      let t;
      try { t = await api.get("/api/ai-games/teach/topics"); } catch (e) { return navigator.onLine ? stage.replaceChildren(h("p", { class: "notice" }, e.message)) : offline(stage); }
      left.textContent = leftLine(t.left);
      draw(t);
      stage.replaceChildren(h("p", { class: "lead", style: { margin: 0 } }, "If you can explain it simply, you understand it. Pick a topic (those marked • are from your own courses) or type your own."), chips, custom, box, go, left, out);
    })();
    stage.replaceChildren(h("p", { class: "bg-msg" }, "Finding topics for you…"));
    return () => {};
  },
};

/* ---------- Reasoning Puzzles: word links and reasoning (v1.63.1) ---------- */
const PKEY = "brain-puzzles-v1";
const stored = () => { try { return JSON.parse(localStorage.getItem(PKEY) || "null") || { last: 0, list: [] }; } catch { return { last: 0, list: [] }; } };
export async function refreshPuzzles() {
  const t = stored();
  try {
    const r = await api.get(`/api/ai-games/puzzles?after=${t.last}`);
    if (r.puzzles.length) { t.list = [...t.list, ...r.puzzles].slice(-3000); t.last = r.puzzles[r.puzzles.length - 1].id; localStorage.setItem(PKEY, JSON.stringify(t)); }
  } catch { /* offline: what's on the phone */ }
}
const asked = new Set();
async function topUp(kind, unseen) {
  if (unseen >= 10 || asked.has(kind) || !navigator.onLine) return;
  asked.add(kind);
  try { await api.post("/api/ai-games/puzzles/more", { kind }); await refreshPuzzles(); } catch { /* the oldest seen come back */ }
}
const clean = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/^(an?|the)\s+/, "").replace(/[^a-z0-9 ]+/g, "")
  .replace(/\b(naira|n)\s*(?=\d)/, "").replace(/(\d)\s*(naira|days?|degrees?|minutes?|mins?|km|kilometres?|square metres?|sq m|m2|m)$/, "$1").replace(/\s+/g, " ").trim();
function close(a, b) {
  if (a === b) return true;
  if (/\d/.test(b)) return a.replace(/\s/g, "") === b.replace(/\s/g, ""); // v1.63.1 numbers must be exact
  const allow = b.length >= 9 ? 2 : b.length >= 5 ? 1 : 0;
  if (!allow || Math.abs(a.length - b.length) > allow) return false;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length] <= allow;
}
export const riddles = {
  id: "riddles", name: "Reasoning Puzzles", mark: "RP", skill: "logic", maxLevel: 1, fairDiffers: true,
  blurb: "Word links and reasoning questions from classic cognitive tests. Type the answer; a hint costs some points.",
  run(stage, { rng, done, onScore, fair = false }) {
    const extra = fair ? [] : stored().list;
    const pool = (kind) => [...PUZZLES[kind], ...extra.filter((x) => x.kind === kind).map((x) => x.q)];
    const total = 8, used = new Set();
    let n = 0, right = 0, score = 0;
    const nEl = h("b", null, `1/${total}`), scoreEl = h("b", null, "0");
    const body = h("div", { class: "stack" });
    const next = () => {
      if (n >= total) return done({ score, points: Math.round((right / total) * 100), summary: `${right} of ${total} solved` });
      nEl.textContent = `${n + 1}/${total}`;
      const kind = PUZZLE_KINDS[n % 2].id, list = pool(kind);
      const p = freshPick(rng, list, { ns: "riddles", fair, skip: used }) || pickOf(rng, list);
      used.add(String(p[0]).toLowerCase().replace(/\s+/g, " ").slice(0, 90));
      if (!fair) topUp(kind, unseenIn("riddles", list).length);
      n++;
      let hinted = false, finished = false;
      const input = h("input", { class: "input", maxlength: 60, placeholder: "Your answer", "aria-label": "Your answer", autocomplete: "off" });
      const msg = h("div");
      const finish = (ok) => {
        finished = true;
        if (ok) { right++; score += hinted ? 60 : 100; tone("ok"); } else tone("bad");
        scoreEl.textContent = String(score); onScore?.(score);
        msg.replaceChildren(h("div", { class: `tv-why ${ok ? "ok" : "no"}` }, h("b", null, ok ? "Correct." : `The answer: ${p[1][0]}`), p[3] ? h("p", null, p[3]) : null,
          h("button", { class: "btn block", type: "button", onclick: next }, n >= total ? "See my score" : "Next", icon("next"))));
      };
      const form = h("form", { class: "row", style: { gap: "8px" } }, h("div", { class: "grow" }, input), h("button", { class: "btn", type: "submit" }, "Check"));
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        if (finished) return;
        const a = clean(input.value);
        if (!a) return;
        if (p[1].some((x) => close(a, clean(x)))) return finish(true);
        tone("bad"); input.value = ""; input.placeholder = "Not quite. Try again, or take a hint.";
      });
      body.replaceChildren(
        h("div", { class: "tv-cat", style: { "--c": kind === "link" ? "#334155" : "#0f766e" } }, kind === "link" ? "Word link" : "Reasoning"),
        h("p", { class: `ai-riddle ${kind}` }, p[0]), form,
        h("div", { class: "row wrap center", style: { gap: "6px" } },
          h("button", { class: "btn ghost small", type: "button", onclick: (e) => { if (finished || hinted) return; hinted = true; e.currentTarget.replaceWith(h("span", { class: "small muted" }, `Hint: ${p[2] || "No hint for this one."}`)); } }, "💡 Hint"),
          h("button", { class: "btn ghost small", type: "button", onclick: () => { if (!finished) finish(false); } }, "Show the answer")),
        msg);
      input.focus();
    };
    stage.replaceChildren(head(stat("Puzzle", nEl), stat("Score", scoreEl)), body);
    next();
    return () => {};
  },
};
