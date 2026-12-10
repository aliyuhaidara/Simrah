// v1.61 Brain training: the quick exercises. Each runs on the phone from a seed, so a challenge or a live race gives both
// players exactly the same puzzle. run(stage, { rng, level, done, onScore }) draws the game into `stage`, calls
// onScore(score) as it goes (for live races) and done({ score, points 0-100, summary }) at the end; it returns a
// function that stops it (timers) when the page changes.
import { h, icon } from "../ui.js";
import { freshPick, pickOf, shuffleOf, tone } from "./engine.js";
import { ayo } from "./ayo.js";
import { trivia } from "./triviaGame.js";
import { riddles, secret, teach } from "./aiGames.js";
import { whot } from "./whotGame.js";
import { ludo } from "./ludoGame.js";
import { chess } from "./chessGame.js";
import { draughts } from "./draughtsGame.js";
import { wordgrid } from "./wordgridGame.js";
import { codebreak, nonogram, picwords } from "./puzzles.js";
import { oddOneOut, patternPulse } from "./brainExtras.js";

const timerBar = (secs) => { const i = h("i"); const bar = h("div", { class: "bg-timer" }, i); return { bar, set: (left) => { i.style.width = `${Math.max(0, (left / secs) * 100)}%`; bar.classList.toggle("low", left <= secs * 0.2); } }; };
const head = (...kids) => h("div", { class: "bg-head" }, ...kids);
const stat = (label, el) => h("div", { class: "bg-stat" }, h("small", null, label), el);
/** A countdown that calls tick(left) each 100 ms and end() at zero. */
function countdown(secs, tick, end) {
  const t0 = Date.now();
  const id = setInterval(() => { const left = secs - (Date.now() - t0) / 1000; tick(left); if (left <= 0) { clearInterval(id); end(); } }, 100);
  return () => clearInterval(id);
}

/* ---------- Speed maths: 60 seconds, answers by tapping ---------- */
const quickmaths = {
  id: "quickmaths", name: "Mental Arithmetic", mark: "MA", skill: "maths", maxLevel: 10, blurb: "60 seconds of calculations. Accuracy and speed raise the difficulty.",
  run(stage, { rng, level, done, onScore }) {
    let score = 0, right = 0, wrong = 0, streak = 0;
    const scoreEl = h("b", null, "0"), q = h("div", { class: "bg-q big" }), opts = h("div", { class: "bg-opts four" }), tb = timerBar(60);
    const make = () => {
      const lv = level + Math.floor(right / 6);
      const ops = lv < 2 ? ["+", "−"] : lv < 4 ? ["+", "−", "×"] : ["+", "−", "×", "÷"];
      const op = pickOf(rng, ops);
      const big = 5 + lv * 6;
      let a = 1 + Math.floor(rng() * big), b = 1 + Math.floor(rng() * big), ans;
      if (op === "+") ans = a + b;
      else if (op === "−") { if (b > a) [a, b] = [b, a]; ans = a - b; }
      else if (op === "×") { a = 2 + Math.floor(rng() * (4 + lv * 2)); b = 2 + Math.floor(rng() * 10); ans = a * b; }
      else { b = 2 + Math.floor(rng() * (3 + lv)); ans = 1 + Math.floor(rng() * 12); a = ans * b; }
      const set = new Set([ans]);
      while (set.size < 4) set.add(Math.max(0, ans + Math.floor(rng() * 11) - 5) || ans + set.size);
      q.textContent = `${a} ${op} ${b} = ?`;
      opts.replaceChildren(...shuffleOf(rng, [...set]).map((v) => h("button", { type: "button", class: "bg-opt", onclick: (e) => {
        if (v === ans) { right++; streak++; score += 10 + Math.min(streak, 10) * 2; tone("ok"); } else { wrong++; streak = 0; tone("bad"); e.currentTarget.classList.add("bad"); }
        scoreEl.textContent = String(score); onScore?.(score); make();
      } }, String(v))));
    };
    make();
    stage.replaceChildren(head(stat("Score", scoreEl)), tb.bar, q, opts);
    return countdown(60, tb.set, () => done({ score, points: Math.min(100, right * 4 - wrong * 2), summary: `${right} right, ${wrong} wrong` }));
  },
};

/* ---------- Patterns: what comes next? ---------- */
function sequence(rng, level) {
  const a = 1 + Math.floor(rng() * 9), d = 2 + Math.floor(rng() * (3 + level));
  const rules = [
    () => Array.from({ length: 6 }, (_, i) => a + i * d),
    () => Array.from({ length: 6 }, (_, i) => a * 2 ** i),
    () => Array.from({ length: 6 }, (_, i) => (i + a) ** 2),
    () => { const s = [a, a + 1]; while (s.length < 6) s.push(s[s.length - 1] + s[s.length - 2]); return s; },
    () => Array.from({ length: 6 }, (_, i) => a + (i * (i + 1)) / 2 * d / 2 | 0),
    () => { const s = [a]; for (let i = 1; i < 6; i++) s.push(i % 2 ? s[i - 1] + d : s[i - 1] * 2); return s; },
    () => Array.from({ length: 6 }, (_, i) => 100 + a * 10 - i * d * 3),
    () => Array.from({ length: 6 }, (_, i) => (i + 2) ** 3),
    () => { const s = [a, d]; while (s.length < 6) s.push(s[s.length - 2] + s[s.length - 1] * 2); return s; },
  ];
  const pool = rules.slice(0, Math.min(rules.length, 3 + level));
  const s = pickOf(rng, pool)();
  return { shown: s.slice(0, 5), ans: s[5] };
}
const sequenceGame = {
  id: "sequence", name: "Number Sequences", mark: "NS", skill: "logic", maxLevel: 6, blurb: "Find the rule and the next term. Ten sequences, harder as you improve.",
  run(stage, { rng, level, done, onScore }) {
    let i = 0, right = 0, score = 0;
    const t0 = Date.now();
    const scoreEl = h("b", null, "0"), nEl = h("b", null, "1/10"), q = h("div", { class: "bg-seq" }), opts = h("div", { class: "bg-opts four" }), why = h("p", { class: "bg-why" });
    const next = () => {
      if (i >= 10) return done({ score, points: right * 10, summary: `${right} of 10 in ${Math.round((Date.now() - t0) / 1000)} s` });
      nEl.textContent = `${i + 1}/10`;
      const { shown, ans } = sequence(rng, level + Math.floor(i / 4));
      q.replaceChildren(...shown.map((n) => h("span", null, String(n))), h("span", { class: "ask" }, "?"));
      const set = new Set([ans]);
      const near = [ans + 1, ans - 1, ans + (shown[4] - shown[3]), ans * 2, ans - (shown[4] - shown[3]), ans + 2];
      for (const n of shuffleOf(rng, near)) if (set.size < 4 && n !== ans) set.add(n);
      const t = Date.now();
      opts.replaceChildren(...shuffleOf(rng, [...set]).map((v) => h("button", { type: "button", class: "bg-opt", onclick: (e) => {
        opts.querySelectorAll("button").forEach((b) => (b.disabled = true));
        if (v === ans) { right++; score += 100 + Math.max(0, 50 - Math.round((Date.now() - t) / 300)); tone("ok"); e.currentTarget.classList.add("good"); }
        else { tone("bad"); e.currentTarget.classList.add("bad"); [...opts.children].find((b) => b.textContent === String(ans))?.classList.add("good"); }
        scoreEl.textContent = String(score); onScore?.(score); i++; setTimeout(next, 700);
      } }, String(v))));
    };
    stage.replaceChildren(head(stat("Puzzle", nEl), stat("Score", scoreEl)), q, opts, why);
    next();
    return () => {};
  },
};

/* ---------- Memory grid: remember the lit tiles ---------- */
const memory = {
  id: "memory", name: "Spatial Memory", mark: "SM", skill: "memory", maxLevel: 10, blurb: "A pattern of tiles appears briefly. Reproduce it. The pattern grows as you improve.",
  run(stage, { rng, level, done, onScore }) {
    let round = 0, lives = 3, score = 0, tiles = 2 + level, timers = [];
    const scoreEl = h("b", null, "0"), livesEl = h("b", null, "3"), grid = h("div", { class: "bg-grid" }), msg = h("p", { class: "bg-msg" });
    const play = () => {
      const n = Math.min(6, 3 + Math.floor((tiles - 1) / 3));
      grid.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
      const lit = new Set(shuffleOf(rng, Array.from({ length: n * n }, (_, k) => k)).slice(0, Math.min(tiles, n * n - 2)));
      const found = new Set();
      let wrongs = 0, open = false;
      const cells = Array.from({ length: n * n }, (_, k) => h("button", { type: "button", class: "bg-cell" + (lit.has(k) ? " lit" : ""), "aria-label": `Tile ${k + 1}`, onclick: (e) => {
        if (!open || found.has(k)) return;
        if (lit.has(k)) { found.add(k); e.currentTarget.classList.add("good"); tone("tap"); if (found.size === lit.size) { open = false; round++; score += lit.size * 10; tiles++; scoreEl.textContent = String(score); onScore?.(score); tone("ok"); msg.textContent = "Correct."; timers.push(setTimeout(play, 700)); } }
        else { e.currentTarget.classList.add("bad"); tone("bad"); if (++wrongs >= 2) { open = false; lives--; livesEl.textContent = String(lives); tiles = Math.max(2, tiles - 1); if (!lives) return timers.push(setTimeout(() => done({ score, points: Math.min(100, round * 9), summary: `${round} rounds, up to ${tiles + 1} tiles` }), 500)); msg.textContent = "Not this time. Next pattern."; timers.push(setTimeout(play, 900)); } }
      } }));
      grid.replaceChildren(...cells);
      msg.textContent = "Remember the lit tiles…";
      timers.push(setTimeout(() => { cells.forEach((c) => c.classList.remove("lit")); open = true; msg.textContent = `Tap the ${lit.size} tiles`; }, 900 + tiles * 120));
    };
    stage.replaceChildren(head(stat("Attempts left", livesEl), stat("Score", scoreEl)), grid, msg);
    play();
    return () => timers.forEach(clearTimeout);
  },
};

/* ---------- Colour clash (Stroop): tap the INK colour ---------- */
const COLOURS = [["RED", "#e11d48"], ["BLUE", "#2563eb"], ["GREEN", "#16a34a"], ["YELLOW", "#eab308"], ["PURPLE", "#9333ea"], ["ORANGE", "#ea580c"]];
const colour = {
  id: "colour", name: "Stroop Test", mark: "ST", skill: "focus", maxLevel: 6, blurb: "The classic attention test: choose the colour of the ink, not the word. 45 seconds.",
  run(stage, { rng, level, done, onScore }) {
    let score = 0, right = 0, wrong = 0;
    const scoreEl = h("b", null, "0"), word = h("div", { class: "bg-word" }), opts = h("div", { class: "bg-opts colours" }), tb = timerBar(45);
    const make = () => {
      const pool = COLOURS.slice(0, Math.min(6, 3 + level));
      const w = pickOf(rng, pool), ink = rng() < 0.75 ? pickOf(rng, pool.filter((c) => c !== w)) : w;
      word.textContent = w[0]; word.style.color = ink[1];
      const choices = shuffleOf(rng, [ink, ...shuffleOf(rng, pool.filter((c) => c !== ink)).slice(0, 3)]);
      opts.replaceChildren(...choices.map((c) => h("button", { type: "button", class: "bg-opt", onclick: () => {
        if (c === ink) { right++; score += 10; tone("ok"); } else { wrong++; score = Math.max(0, score - 5); tone("bad"); }
        scoreEl.textContent = String(score); onScore?.(score); make();
      } }, h("span", null, c[0].toLowerCase()))));
    };
    make();
    stage.replaceChildren(head(stat("Score", scoreEl)), tb.bar, h("p", { class: "bg-msg" }, "What colour is the ink?"), word, opts);
    return countdown(45, tb.set, () => done({ score, points: Math.min(100, right * 3 - wrong * 3), summary: `${right} right, ${wrong} wrong` }));
  },
};

/* ---------- Focus grid (Schulte table): tap 1 to 25 in order ---------- */
const schulte = {
  id: "schulte", name: "Schulte Table", mark: "SC", skill: "focus", maxLevel: 4, blurb: "Find the numbers in order as fast as you can. Trains visual search and attention.",
  run(stage, { rng, level, done, onScore }) {
    const n = level <= 1 ? 4 : 5, total = n * n;
    let next = 1, misses = 0;
    const t0 = Date.now();
    const nextEl = h("b", null, "1"), timeEl = h("b", null, "0.0 s"), grid = h("div", { class: "bg-grid schulte" });
    grid.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
    const id = setInterval(() => { timeEl.textContent = `${((Date.now() - t0) / 1000).toFixed(1)} s`; }, 100);
    grid.replaceChildren(...shuffleOf(rng, Array.from({ length: total }, (_, i) => i + 1)).map((v) => h("button", { type: "button", class: "bg-cell num", onclick: (e) => {
      if (v !== next) { misses++; tone("bad"); return; }
      e.currentTarget.classList.add("good"); tone("tap");
      next++; nextEl.textContent = String(Math.min(next, total));
      onScore?.(next - 1);
      if (next > total) {
        clearInterval(id);
        const secs = (Date.now() - t0) / 1000 + misses;
        const par = n === 4 ? 12 : 22;
        done({ score: Math.max(1, Math.round(10000 / secs)), points: Math.max(5, Math.min(100, Math.round(100 - (secs - par) * 2.5))), summary: `${secs.toFixed(1)} s${misses ? ` (${misses} wrong taps added)` : ""}` });
      }
    } }, String(v))));
    stage.replaceChildren(head(stat("Find", nextEl), stat("Time", timeEl)), grid);
    return () => clearInterval(id);
  },
};

/* ---------- Sudoku ---------- */
function solvedGrid(rng, n, br, bc) {
  const g = Array(n * n).fill(0);
  const ok = (i, v) => { const r = Math.floor(i / n), c = i % n; for (let k = 0; k < n; k++) if (g[r * n + k] === v || g[k * n + c] === v) return false; const r0 = r - (r % br), c0 = c - (c % bc); for (let a = 0; a < br; a++) for (let b = 0; b < bc; b++) if (g[(r0 + a) * n + c0 + b] === v) return false; return true; };
  const fill = (i) => { if (i === n * n) return true; for (const v of shuffleOf(rng, Array.from({ length: n }, (_, k) => k + 1))) if (ok(i, v)) { g[i] = v; if (fill(i + 1)) return true; g[i] = 0; } return false; };
  fill(0);
  return { g, ok };
}
const sudoku = {
  id: "sudoku", name: "Sudoku", mark: "SU", skill: "logic", maxLevel: 6, blurb: "Fill the grid so every row, column and box has each number once.",
  run(stage, { rng, level, done, onScore }) {
    const n = level <= 1 ? 4 : level <= 2 ? 6 : 9, br = n === 4 ? 2 : n === 6 ? 2 : 3, bc = n === 4 ? 2 : 3;
    const { g: sol } = solvedGrid(rng, n, br, bc);
    const holes = n === 4 ? 8 : n === 6 ? 16 + level * 2 : 34 + (level - 3) * 5;
    const given = new Set(shuffleOf(rng, Array.from({ length: n * n }, (_, i) => i)).slice(holes));
    const cur = sol.map((v, i) => (given.has(i) ? v : 0));
    let sel = -1, mistakes = 0;
    const t0 = Date.now();
    const grid = h("div", { class: `bg-sudoku n${n}` }), pad = h("div", { class: "bg-pad" }), mEl = h("b", null, "0"), timeEl = h("b", null, "0:00");
    grid.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
    const id = setInterval(() => { const s = Math.round((Date.now() - t0) / 1000); timeEl.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }, 500);
    const draw = () => grid.replaceChildren(...cur.map((v, i) => {
      const r = Math.floor(i / n), c = i % n;
      const same = sel >= 0 && cur[sel] && v === cur[sel];
      return h("button", { type: "button", class: `bg-sq${given.has(i) ? " given" : ""}${i === sel ? " sel" : ""}${same ? " same" : ""}${(c + 1) % bc === 0 && c < n - 1 ? " br" : ""}${(r + 1) % br === 0 && r < n - 1 ? " bb" : ""}`, onclick: () => { sel = i; draw(); } }, v ? String(v) : "");
    }));
    pad.replaceChildren(...Array.from({ length: n }, (_, k) => h("button", { type: "button", class: "bg-opt", onclick: () => {
      if (sel < 0 || given.has(sel)) return;
      const v = k + 1;
      if (sol[sel] !== v) { mistakes++; mEl.textContent = String(mistakes); tone("bad"); return; }
      cur[sel] = v; tone("tap"); draw();
      const filled = cur.filter(Boolean).length;
      onScore?.(filled);
      if (filled === n * n) {
        clearInterval(id);
        const secs = (Date.now() - t0) / 1000, par = n === 4 ? 40 : n === 6 ? 150 : 420;
        done({ score: Math.max(1, Math.round((n * 1000) / Math.max(10, secs) * 10) - mistakes * 20), points: Math.max(20, Math.min(100, Math.round(100 - Math.max(0, secs - par) / (par / 40) - mistakes * 8))), summary: `${n}×${n} in ${Math.round(secs)} s, ${mistakes} mistake${mistakes === 1 ? "" : "s"}` });
      }
    } }, String(k + 1))));
    draw();
    stage.replaceChildren(head(stat("Time", timeEl), stat("Mistakes", mEl)), grid, pad);
    return () => clearInterval(id);
  },
};

/* ---------- Word of the day: guess the five-letter word in six tries ---------- */
const WORDS = "ABOUT ABOVE ACTOR ADULT AFTER AGAIN AGREE ALARM ALBUM ALIVE ANGER ANGLE APPLE APRON ARENA ARGUE ARISE ARMOR ASIDE AWARD BADGE BAKER BASIC BEACH BEANS BEGIN BENCH BIRTH BLACK BLADE BLAME BLANK BLEND BLOCK BLOOD BOARD BRAIN BRAVE BREAD BREAK BRICK BRIDE BRIEF BRING BROAD BROWN BRUSH BUILD CABLE CAMEL CANDY CARRY CATCH CAUSE CHAIN CHAIR CHALK CHARM CHART CHASE CHEAP CHECK CHEST CHIEF CHILD CLASS CLEAN CLEAR CLIMB CLOCK CLOSE CLOUD COAST COUNT COURT COVER CRAFT CREAM CRIME CROWD CROWN CURVE CYCLE DAILY DANCE DEPTH DIARY DOUBT DOZEN DRAFT DRAMA DREAM DRESS DRINK DRIVE EAGLE EARTH EIGHT ELBOW EMPTY ENJOY ENTER EQUAL ERROR EVENT EXACT EXIST EXTRA FAITH FALSE FARMS FEAST FENCE FIELD FIGHT FINAL FLAME FLOOR FLOUR FOCUS FORCE FRAME FRESH FRONT FRUIT FUNNY GHOST GIANT GLASS GLOBE GRACE GRADE GRAIN GRAND GRAPE GRASS GREAT GREEN GROUP GUARD GUESS GUIDE HABIT HAPPY HEART HEAVY HONEY HORSE HOTEL HOUSE HUMAN HUMOR IDEAL IMAGE INDEX INNER JUDGE JUICE KNIFE LABEL LARGE LASER LAUGH LAYER LEARN LEMON LEVEL LIGHT LIMIT LOCAL LOGIC LUCKY LUNCH MAGIC MAJOR MANGO MARCH MATCH MEDIA METAL MIGHT MINOR MODEL MONEY MONTH MORAL MOUSE MOUTH MUSIC NERVE NEVER NIGHT NOISE NORTH NOVEL NURSE OCEAN OFFER OLIVE ORDER OTHER OWNER PAINT PANEL PAPER PARTY PEACE PEARL PHONE PHOTO PIANO PILOT PLACE PLAIN PLANE PLANT PLATE POINT POWER PRESS PRICE PRIDE PRIME PRIZE PROOF PROUD QUEEN QUICK QUIET RADIO RAISE RANGE RAPID REACH READY RIVER ROBOT ROUND ROUTE ROYAL RULER SALAD SCALE SCENE SCORE SENSE SERVE SEVEN SHAPE SHARE SHARP SHEEP SHELF SHELL SHIFT SHINE SHIRT SHOCK SHORE SHORT SIGHT SKILL SLEEP SMART SMILE SMOKE SNAKE SOLAR SOLID SOLVE SOUND SOUTH SPACE SPEAK SPEED SPELL SPEND SPICE SPORT STAFF STAGE STAMP STAND START STEAM STONE STORM STORY STUDY STYLE SUGAR SUNNY SWEET TABLE TASTE TEACH THANK THEME THICK THING THINK THREE TIGER TITLE TODAY TOOTH TOPIC TOTAL TOUCH TOWER TRACK TRADE TRAIN TREAT TREND TRIAL TRUCK TRUST TRUTH TWICE UNCLE UNDER UNITY UPPER URBAN USUAL VALUE VIDEO VISIT VOICE WATCH WATER WHALE WHEAT WHEEL WHITE WHOLE WOMAN WORLD WORRY WRITE YOUNG YOUTH ZEBRA".split(" ");
const word = {
  id: "word", name: "Word of the Day", mark: "WD", skill: "language", maxLevel: 1, fairDiffers: true, blurb: "Find the five-letter word in six attempts. The colours show how close each attempt is.",
  run(stage, { rng, done, onScore, fair = false }) {
    const answer = freshPick(rng, WORDS, { ns: "word", fair }); // v1.62 a word this learner hasn't had yet
    const rows = [];
    let cur = "";
    const board = h("div", { class: "bg-words" }), keys = h("div", { class: "bg-keys" }), msg = h("p", { class: "bg-msg" }, "Type or tap letters, then Enter.");
    const state = {};
    const mark = (g) => {
      const res = Array(5).fill("no"), left = {};
      [...answer].forEach((c, i) => { if (g[i] === c) res[i] = "yes"; else left[c] = (left[c] || 0) + 1; });
      [...g].forEach((c, i) => { if (res[i] !== "yes" && left[c]) { res[i] = "near"; left[c]--; } });
      return res;
    };
    const draw = () => {
      board.replaceChildren(...Array.from({ length: 6 }, (_, r) => h("div", { class: "bg-wrow" }, ...Array.from({ length: 5 }, (_, i) => {
        const g = rows[r], c = g ? g.word[i] : r === rows.length ? cur[i] || "" : "";
        return h("span", { class: `bg-wcell ${g ? g.res[i] : c ? "typed" : ""}` }, c || "");
      }))));
      keys.replaceChildren(...["QWERTYUIOP", "ASDFGHJKL", "⏎ZXCVBNM⌫"].map((line) => h("div", { class: "bg-krow" }, ...[...line].map((k) => h("button", { type: "button", class: `bg-key ${state[k] || ""}${k === "⏎" || k === "⌫" ? " wide" : ""}`, onclick: () => press(k) }, k === "⏎" ? "Enter" : k)))));
    };
    const finish = (won) => {
      document.removeEventListener("keydown", onKey);
      const tries = rows.length;
      msg.textContent = won ? `Solved in ${tries} ${tries === 1 ? "attempt" : "attempts"}.` : `The word was ${answer}.`;
      setTimeout(() => done({ score: won ? (7 - tries) * 100 : 0, points: won ? Math.min(100, 40 + (7 - tries) * 12) : 10, summary: won ? `${answer} in ${tries}` : `It was ${answer}` }), 900);
    };
    const press = (k) => {
      if (rows.length >= 6 || rows.some((r) => r.word === answer)) return;
      if (k === "⌫") cur = cur.slice(0, -1);
      else if (k === "⏎") {
        if (cur.length < 5) { msg.textContent = "Five letters, please."; return; }
        const res = mark(cur);
        rows.push({ word: cur, res });
        [...cur].forEach((c, i) => { const rank = { yes: 3, near: 2, no: 1 }; if ((rank[res[i]] || 0) > (rank[state[c]] || 0)) state[c] = res[i]; });
        onScore?.(rows.length);
        const won = cur === answer;
        cur = "";
        draw();
        tone(won ? "win" : "tap");
        if (won || rows.length >= 6) finish(won);
        return;
      } else if (/^[A-Z]$/.test(k) && cur.length < 5) cur += k;
      draw();
    };
    const onKey = (e) => { if (e.key === "Enter") press("⏎"); else if (e.key === "Backspace") press("⌫"); else if (/^[a-z]$/i.test(e.key)) press(e.key.toUpperCase()); };
    document.addEventListener("keydown", onKey);
    draw();
    stage.replaceChildren(board, msg, keys);
    return () => document.removeEventListener("keydown", onKey);
  },
};

/* ---------- 2048: slide and merge ---------- */
const merge = {
  id: "merge", name: "Number Merge", mark: "NM", skill: "strategy", maxLevel: 1, blurb: "Slide the tiles and combine equal numbers. Plan several moves ahead to reach 2048.",
  run(stage, { rng, done, onScore }) {
    let g = Array(16).fill(0), score = 0, over = false;
    const scoreEl = h("b", null, "0"), board = h("div", { class: "bg-2048" });
    const add = () => { const free = g.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0); if (free.length) g[pickOf(rng, free)] = rng() < 0.9 ? 2 : 4; };
    const line = (cells) => { const v = cells.filter(Boolean); for (let i = 0; i < v.length - 1; i++) if (v[i] === v[i + 1]) { v[i] *= 2; score += v[i]; v.splice(i + 1, 1); } while (v.length < 4) v.push(0); return v; };
    const move = (dir) => {
      if (over) return;
      const before = g.join();
      for (let k = 0; k < 4; k++) {
        const idx = [0, 1, 2, 3].map((j) => (dir === "left" ? k * 4 + j : dir === "right" ? k * 4 + 3 - j : dir === "up" ? j * 4 + k : (3 - j) * 4 + k));
        line(idx.map((i) => g[i])).forEach((v, j) => (g[idx[j]] = v));
      }
      if (g.join() === before) return;
      add(); tone("tap"); scoreEl.textContent = String(score); onScore?.(score); draw();
      const canMove = g.some((v, i) => !v || (i % 4 < 3 && v === g[i + 1]) || (i < 12 && v === g[i + 4]));
      if (!canMove) end();
    };
    const end = () => { if (over) return; over = true; const max = Math.max(...g); done({ score, points: Math.min(100, Math.round(Math.log2(max) * 9)), summary: `Biggest tile ${max}` }); };
    const draw = () => board.replaceChildren(...g.map((v) => h("div", { class: `bg-t t${Math.min(v, 4096)}` }, v ? String(v) : "")));
    const onKey = (e) => { const d = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" }[e.key]; if (d) { e.preventDefault(); move(d); } };
    let sx = 0, sy = 0;
    board.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    board.addEventListener("touchend", (e) => { const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return; move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up"); });
    document.addEventListener("keydown", onKey);
    add(); add(); draw();
    const arrows = h("div", { class: "bg-arrows" }, ...[["up", "↑"], ["left", "←"], ["down", "↓"], ["right", "→"]].map(([d, t]) => h("button", { type: "button", class: `bg-opt a-${d}`, "aria-label": d, onclick: () => move(d) }, t)));
    stage.replaceChildren(head(stat("Score", scoreEl), h("button", { class: "btn ghost small", type: "button", onclick: end }, icon("check"), "Finish")), board, arrows, h("p", { class: "bg-msg" }, "Swipe on the board, or use the arrows."));
    return () => document.removeEventListener("keydown", onKey);
  },
};

// v1.64 the table games (played against Simrah, on one phone or live) come first, then the puzzles and exercises,
// then (v1.62) the AI brain training.
export const TABLE_IDS = ["whot", "wordgrid", "chess", "ludo", "draughts", "ayo"];
export const GAMES = [whot, wordgrid, chess, ludo, draughts, ayo, trivia, picwords, codebreak, nonogram, oddOneOut, sudoku, sequenceGame, memory, patternPulse, quickmaths, word, colour, schulte, merge, secret, teach, riddles];
export const gameById = (id) => GAMES.find((g) => g.id === id) || null;
