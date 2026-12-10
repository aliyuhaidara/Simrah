// v1.64 Three harder puzzles, each made from a seed so a challenge or a live race gives both people the same one:
//   Code Breaker   find the hidden code of colours in ten attempts (exact and near hints after each)
//   Nonogram       fill the grid from the number clues on each row and column until the picture appears
//   Picture Words  two pictures make one word (sun + flower = SUNFLOWER); ten rounds against the clock
import { h, icon } from "../ui.js";
import { freshPick, pickOf, shuffleOf, tone } from "./engine.js";
import { svg } from "./art.js";
import { COMPOUNDS, PICS } from "./pics.js";

const head = (...kids) => h("div", { class: "bg-head" }, ...kids);
const stat = (label, el) => h("div", { class: "bg-stat" }, h("small", null, label), el);
const clock = (el, t0) => setInterval(() => { const s = Math.round((Date.now() - t0) / 1000); el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }, 500);

/* ---------- Code Breaker ---------- */
const PEGS = [["#ef4444", "Red"], ["#22c55e", "Green"], ["#3b82f6", "Blue"], ["#eab308", "Yellow"], ["#a855f7", "Purple"], ["#f97316", "Orange"], ["#14b8a6", "Teal"], ["#f8fafc", "White"]];
/** Exact (right colour, right place) and near (right colour, wrong place). */
export function hints(code, guess) {
  let exact = 0;
  const a = {}, b = {};
  code.forEach((c, i) => { if (guess[i] === c) exact++; else { a[c] = (a[c] || 0) + 1; b[guess[i]] = (b[guess[i]] || 0) + 1; } });
  const near = Object.keys(a).reduce((n, c) => n + Math.min(a[c], b[c] || 0), 0);
  return { exact, near };
}
export const codebreak = {
  id: "codebreak", name: "Code Breaker", mark: "CB", skill: "logic", maxLevel: 5,
  blurb: "Deduce the hidden code of colours in ten attempts. Each attempt tells you how many are exact and how many are in the wrong place.",
  run(stage, { rng, level, done, onScore }) {
    const len = level <= 2 ? 4 : 5, colours = level <= 1 ? 6 : level <= 2 ? 6 : level <= 3 ? 7 : 8, repeats = level >= 2;
    const pool = PEGS.slice(0, colours).map((_, k) => k);
    const code = repeats ? Array.from({ length: len }, () => pickOf(rng, pool)) : shuffleOf(rng, pool).slice(0, len);
    const rows = [];
    let cur = [];
    const t0 = Date.now();
    const timeEl = h("b", null, "0:00"), triesEl = h("b", null, "0 / 10");
    const timer = clock(timeEl, t0);
    const board = h("div", { class: "gx-cb-rows" }), slots = h("div", { class: "gx-cb-cur" }), pad = h("div", { class: "gx-cb-pad" });
    const peg = (k, cls = "") => h("span", { class: "gx-peg " + cls, style: { "--c": PEGS[k]?.[0] || "transparent" }, title: PEGS[k]?.[1] || "" });
    const fb = ({ exact, near }) => h("span", { class: "gx-cb-fb", "aria-label": `${exact} exact, ${near} near` }, Array.from({ length: len }, (_, i) => h("i", { class: i < exact ? "x" : i < exact + near ? "n" : "" })));
    const drawRows = () => board.replaceChildren(rows.length ? rows.map((r, i) => h("div", { class: "gx-cb-row" }, h("small", null, String(i + 1)), h("span", { class: "gx-cb-pegs" }, r.g.map((k) => peg(k))), fb(r.h)))
      : h("p", { class: "bg-msg" }, `A code of ${len} from ${colours} colours${repeats ? " (a colour can repeat)" : ""}.`));
    const drawCur = () => slots.replaceChildren(Array.from({ length: len }, (_, i) => h("button", { type: "button", class: "gx-peg slot" + (cur[i] != null ? " full" : ""), style: { "--c": cur[i] != null ? PEGS[cur[i]][0] : "transparent" }, "aria-label": cur[i] != null ? `Remove ${PEGS[cur[i]][1]}` : "Empty", onclick: () => { if (cur[i] != null) { cur = cur.filter((_, j) => j !== i); drawCur(); } } })));
    const finish = (won) => {
      clearInterval(timer);
      const secs = (Date.now() - t0) / 1000;
      board.append(h("div", { class: "gx-cb-row answer" }, h("small", null, "Code"), h("span", { class: "gx-cb-pegs" }, code.map((k) => peg(k)))));
      tone(won ? "win" : "bad");
      setTimeout(() => done({ score: won ? Math.max(50, (11 - rows.length) * 120 + level * 60 - Math.round(secs)) : 0, points: won ? Math.min(100, 40 + (11 - rows.length) * 6 + level * 2) : 8, summary: won ? `Cracked in ${rows.length} attempt${rows.length === 1 ? "" : "s"}, ${Math.round(secs)} s` : "Not cracked this time" }), 900);
    };
    const check = h("button", { class: "btn", type: "button", onclick: () => {
      if (cur.length < len) return tone("bad");
      const r = hints(code, cur);
      rows.push({ g: cur, h: r }); cur = [];
      triesEl.textContent = `${rows.length} / 10`; onScore?.(rows.length);
      drawRows(); drawCur();
      if (r.exact === len) return finish(true);
      tone("tap");
      if (rows.length >= 10) finish(false);
    } }, icon("check"), "Check");
    pad.replaceChildren(...PEGS.slice(0, colours).map(([c, name], k) => h("button", { type: "button", class: "gx-peg big", style: { "--c": c }, "aria-label": name, onclick: () => { if (cur.length < len && (repeats || !cur.includes(k))) { cur = [...cur, k]; drawCur(); tone("tap"); } } })));
    drawRows(); drawCur();
    stage.replaceChildren(head(stat("Attempt", triesEl), stat("Time", timeEl)), board, h("div", { class: "gx-cb-play" }, slots, check), pad,
      h("p", { class: "small muted center" }, "Black dot: right colour, right place. Ring: right colour, wrong place."));
    return () => clearInterval(timer);
  },
};

/* ---------- Nonogram ---------- */
export const cluesOf = (line) => { const out = []; let n = 0; for (const v of line) { if (v) n++; else if (n) { out.push(n); n = 0; } } if (n) out.push(n); return out.length ? out : [0]; };
export const nonogram = {
  id: "nonogram", name: "Nonogram", mark: "NG", skill: "logic", maxLevel: 5,
  blurb: "Logic picture puzzles: the numbers give the runs of filled squares in each row and column. Fill the grid until every clue is met.",
  run(stage, { rng, level, done, onScore }) {
    const n = [5, 5, 6, 7, 8, 10][Math.min(5, level)];
    const sol = Array.from({ length: n * n }, () => (rng() < 0.58 ? 1 : 0));
    const rows = Array.from({ length: n }, (_, r) => cluesOf(sol.slice(r * n, r * n + n)));
    const cols = Array.from({ length: n }, (_, c) => cluesOf(Array.from({ length: n }, (_, r) => sol[r * n + c])));
    const cur = Array(n * n).fill(0); // 0 empty, 1 filled, 2 marked empty
    let mode = 1, over = false;
    const t0 = Date.now(), timeEl = h("b", null, "0:00"), timer = clock(timeEl, t0);
    const grid = h("div", { class: "gx-ng", style: { "--n": n } });
    const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
    const rowOk = (r) => same(cluesOf(cur.slice(r * n, r * n + n).map((x) => (x === 1 ? 1 : 0))), rows[r]);
    const colOk = (c) => same(cluesOf(Array.from({ length: n }, (_, r) => (cur[r * n + c] === 1 ? 1 : 0))), cols[c]);
    const draw = () => {
      const cells = [h("span", { class: "gx-ng-corner" })];
      for (let c = 0; c < n; c++) cells.push(h("span", { class: "gx-ng-clue col" + (colOk(c) ? " ok" : "") }, cols[c].map((x) => h("i", null, String(x)))));
      for (let r = 0; r < n; r++) {
        cells.push(h("span", { class: "gx-ng-clue row" + (rowOk(r) ? " ok" : "") }, rows[r].map((x) => h("i", null, String(x)))));
        for (let c = 0; c < n; c++) {
          const i = r * n + c;
          cells.push(h("button", { type: "button", class: `gx-ng-cell s${cur[i]}${(c + 1) % 5 === 0 && c < n - 1 ? " br" : ""}${(r + 1) % 5 === 0 && r < n - 1 ? " bb" : ""}`, "aria-label": `Row ${r + 1}, column ${c + 1}`, onclick: () => tap(i) }));
        }
      }
      grid.replaceChildren(...cells);
    };
    const tap = (i) => {
      if (over) return;
      cur[i] = cur[i] === mode ? 0 : mode;
      tone("tap");
      draw();
      const filled = cur.filter((x) => x === 1).length;
      onScore?.(filled);
      if (Array.from({ length: n }, (_, k) => rowOk(k) && colOk(k)).every(Boolean)) {
        over = true; clearInterval(timer);
        const secs = (Date.now() - t0) / 1000, par = n * n * 1.4;
        grid.classList.add("solved"); tone("win");
        setTimeout(() => done({ score: Math.max(50, Math.round(n * n * 30 - secs * 3)), points: Math.max(30, Math.min(100, Math.round(100 - Math.max(0, secs - par) / (par / 50)))), summary: `${n} × ${n} solved in ${Math.round(secs)} s` }), 900);
      }
    };
    const modes = h("div", { class: "gx-seg" });
    const drawModes = () => modes.replaceChildren(h("button", { type: "button", class: mode === 1 ? "on" : "", onclick: () => { mode = 1; drawModes(); } }, "Fill"), h("button", { type: "button", class: mode === 2 ? "on" : "", onclick: () => { mode = 2; drawModes(); } }, "Mark empty (×)"));
    drawModes(); draw();
    stage.replaceChildren(head(stat("Grid", h("b", null, `${n} × ${n}`)), stat("Time", timeEl)), grid, modes,
      h("p", { class: "small muted center" }, "A clue of 3 1 means a run of three filled squares, then at least one gap, then one. Clues turn green when their line is right."));
    return () => clearInterval(timer);
  },
};

/* ---------- Picture Words ---------- */
export function picture(key, size = 72) {
  const p = PICS[key];
  const s = svg("svg", { viewBox: "0 0 24 24", width: size, height: size, class: "gx-pic", "aria-hidden": "true" });
  const g = svg("g", { stroke: p.c, "stroke-width": 1.7, "stroke-linecap": "round", "stroke-linejoin": "round", fill: "none" });
  for (const d of p.d || []) g.append(svg("path", { d }));
  for (const d of p.f || []) g.append(svg("path", { d, fill: p.c, stroke: "none" }));
  s.append(g);
  return s;
}
const ROUNDS = 10, ROUND_SECS = 45;
export const picwords = {
  id: "picwords", name: "Picture Words", mark: "PW", skill: "language", maxLevel: 1, fairDiffers: true,
  blurb: "Two pictures make one word: sun and flower make SUNFLOWER. Ten rounds, 45 seconds each; build the word from the letters.",
  run(stage, { rng, done, onScore, fair = false }) {
    let round = 0, score = 0, right = 0, timer = null, hintsUsed = 0;
    const used = new Set();
    const scoreEl = h("b", null, "0"), roundEl = h("b", null, `1 / ${ROUNDS}`), bar = h("div", { class: "bg-timer" }, h("i"));
    const card = h("div", { class: "gx-pw-card" }), slots = h("div", { class: "gx-pw-slots" }), bank = h("div", { class: "gx-pw-bank" }), msg = h("p", { class: "bg-msg" });
    const next = () => {
      clearInterval(timer);
      if (round >= ROUNDS) return done({ score, points: Math.min(100, right * 9 + 10 - hintsUsed * 2), summary: `${right} of ${ROUNDS} words${hintsUsed ? `, ${hintsUsed} hint${hintsUsed === 1 ? "" : "s"}` : ""}` });
      round++; roundEl.textContent = `${round} / ${ROUNDS}`;
      const [answer, a, b] = freshPick(rng, COMPOUNDS.filter((x) => !used.has(x[0])), { ns: "picwords", fair });
      used.add(answer);
      const extra = Math.max(3, 14 - answer.length);
      const letters = shuffleOf(rng, [...answer, ...Array.from({ length: extra }, () => "ABCDEFGHILMNOPRSTUWY"[Math.floor(rng() * 20)])]).map((l, k) => ({ l, k }));
      let typed = [], revealed = 0;
      const t0 = Date.now();
      card.replaceChildren(h("div", { class: "gx-pw-pic" }, picture(a)), h("span", { class: "gx-pw-plus" }, "+"), h("div", { class: "gx-pw-pic" }, picture(b)));
      const drawSlots = () => slots.replaceChildren(...[...answer].map((_, i) => h("button", { type: "button", class: "gx-pw-slot" + (i < revealed ? " given" : "") + (typed[i] ? " full" : ""), onclick: () => { if (i >= revealed && typed[i]) { typed = typed.slice(0, i); drawAll(); } } }, typed[i]?.l || "")));
      const drawBank = () => bank.replaceChildren(...letters.map((x) => h("button", { type: "button", class: "gx-tile" + (typed.includes(x) ? " used" : ""), disabled: typed.includes(x), onclick: () => { if (typed.length < answer.length) { typed = [...typed, x]; tone("tap"); drawAll(); check(); } } }, h("b", null, x.l))));
      const drawAll = () => { drawSlots(); drawBank(); };
      const finishRound = (ok) => {
        clearInterval(timer);
        const secs = (Date.now() - t0) / 1000;
        if (ok) { right++; score += Math.max(20, 100 + Math.round((ROUND_SECS - secs) * 2) - revealed * 25); tone("ok"); msg.textContent = `${answer}: ${a} + ${b}.`; }
        else { tone("bad"); msg.textContent = `It was ${answer}.`; }
        scoreEl.textContent = String(score); onScore?.(score);
        slots.classList.toggle("good", ok); slots.classList.toggle("bad", !ok);
        typed = [...answer].map((l) => ({ l, k: -1 }));
        drawSlots();
        bank.querySelectorAll("button").forEach((x) => (x.disabled = true));
        setTimeout(() => { slots.classList.remove("good", "bad"); msg.textContent = ""; next(); }, 1300);
      };
      const check = () => {
        if (typed.length < answer.length) return;
        if (typed.map((x) => x.l).join("") === answer) return finishRound(true);
        tone("bad"); slots.classList.add("shake"); setTimeout(() => slots.classList.remove("shake"), 350);
        typed = typed.slice(0, revealed); drawAll();
      };
      const hint = () => {
        if (revealed >= answer.length - 1) return;
        hintsUsed++;
        typed = typed.slice(0, revealed);
        const want = answer[revealed];
        const tile = letters.find((x) => x.l === want && !typed.includes(x));
        typed.push(tile); revealed++;
        drawAll(); check();
      };
      drawAll();
      hintBtn.onclick = hint; skipBtn.onclick = () => finishRound(false);
      bar.firstChild.style.width = "100%";
      timer = setInterval(() => { const left = ROUND_SECS - (Date.now() - t0) / 1000; bar.firstChild.style.width = `${Math.max(0, (left / ROUND_SECS) * 100)}%`; bar.classList.toggle("low", left < 9); if (left <= 0) finishRound(false); }, 150);
    };
    const hintBtn = h("button", { class: "btn soft small", type: "button" }, icon("bulb"), "A letter");
    const skipBtn = h("button", { class: "btn ghost small", type: "button" }, "Skip");
    stage.replaceChildren(head(stat("Round", roundEl), stat("Score", scoreEl)), bar, card, slots, msg, bank, h("div", { class: "row center", style: { gap: "8px" } }, hintBtn, skipBtn));
    next();
    return () => clearInterval(timer);
  },
};
