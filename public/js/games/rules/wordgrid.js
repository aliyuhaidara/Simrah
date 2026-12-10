// v1.64 Word Grid: a crossword tile game as pure rules (our own board, letter values and tile set). Two to four
// players take turns placing letters from a rack of seven to make words that join the words already on the board,
// reading across or down. Every new word formed must be in the word list. Premium squares double or triple a
// letter or a whole word; using all seven tiles in one turn earns 40 more. The bag comes from the seed, so both
// phones draw the same tiles. The game ends when the bag is empty and someone uses their last tile, or after every
// player passes twice in a row; letters left on a rack are taken off that player's score.
import { rngOf, shuffleWith } from "./util.js";
import { COMMON, WORDS } from "./words.js";

export const SIZE = 11;
export const CENTRE = 5 * SIZE + 5;
export const VALUES = { A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 5, L: 1, M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1, U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10 };
const COUNTS = { A: 9, B: 2, C: 2, D: 4, E: 11, F: 2, G: 3, H: 2, I: 8, J: 1, K: 1, L: 4, M: 2, N: 6, O: 8, P: 2, Q: 1, R: 6, S: 4, T: 6, U: 4, V: 2, W: 2, X: 1, Y: 2, Z: 1 };
const RACK = 7, BONUS = 40;

// The premium squares: TW triple word, DW double word, TL triple letter, DL double letter (symmetric, our own layout).
const P = {};
const mark = (kind, cells) => { for (const [r, c] of cells) for (const [a, b] of [[r, c], [c, r], [SIZE - 1 - r, c], [r, SIZE - 1 - c], [SIZE - 1 - r, SIZE - 1 - c], [c, SIZE - 1 - r], [SIZE - 1 - c, r], [SIZE - 1 - c, SIZE - 1 - r]]) P[a * SIZE + b] = kind; };
mark("TW", [[0, 0], [0, 5]]);
mark("DW", [[1, 1], [2, 2], [3, 3]]);
mark("TL", [[1, 4], [4, 4]]);
mark("DL", [[0, 3], [2, 5], [3, 0]]);
P[CENTRE] = "DW";
export const PREMIUM = P;

/* ---------- the word list ---------- */
let dict = null, common = null;
function unpack(s) { const out = []; let prev = ""; for (const e of s.split(",")) { const k = e.charCodeAt(0) - 48; prev = prev.slice(0, k) + e.slice(1); out.push(prev.toUpperCase()); } return out; }
export const words = () => (dict ||= new Set(unpack(WORDS)));
export const commonWords = () => (common ||= COMMON.split(",").map((w) => w.toUpperCase()));
export const isWord = (w) => words().has(w);

export function init(seed, players = 2) {
  const n = Math.max(2, Math.min(4, players));
  const bag = shuffleWith(rngOf(seed), Object.entries(COUNTS).flatMap(([l, k]) => Array(k).fill(l)));
  const racks = Array.from({ length: n }, (_, p) => bag.slice(p * RACK, p * RACK + RACK));
  return { game: "wordgrid", n, board: Array(SIZE * SIZE).fill(""), racks, bag: bag.slice(n * RACK), scores: Array(n).fill(0), turn: 0, passes: 0, last: null, over: false, moves: 0 };
}
export const turnOf = (s) => s.turn;
const rowOf = (i) => Math.floor(i / SIZE), colOf = (i) => i % SIZE;

/** Checks a placement and works out its words and score: { ok, words: [{ w, pts }], score, error }. */
export function check(s, tiles) {
  const fail = (error) => ({ ok: false, error });
  if (!Array.isArray(tiles) || !tiles.length || tiles.length > RACK) return fail("Place at least one tile.");
  const rack = [...s.racks[s.turn]];
  const at = new Map();
  for (const t of tiles) {
    const i = Number(t?.i), l = String(t?.l || "").toUpperCase();
    if (!(i >= 0 && i < SIZE * SIZE) || s.board[i] || at.has(i)) return fail("Each tile needs its own empty square.");
    const k = rack.indexOf(l);
    if (k < 0) return fail("That letter isn't on your rack.");
    rack.splice(k, 1);
    at.set(i, l);
  }
  const cells = [...at.keys()].sort((a, b) => a - b);
  const sameRow = cells.every((i) => rowOf(i) === rowOf(cells[0])), sameCol = cells.every((i) => colOf(i) === colOf(cells[0]));
  if (!sameRow && !sameCol) return fail("Place your tiles in one row or one column.");
  const across = cells.length > 1 ? sameRow : !!(s.board[cells[0] - 1] && colOf(cells[0]) > 0) || !!(s.board[cells[0] + 1] && colOf(cells[0]) < SIZE - 1) || !(s.board[cells[0] - SIZE] || s.board[cells[0] + SIZE]);
  const letter = (i) => at.get(i) || s.board[i];
  const step = across ? 1 : SIZE;
  const inLine = (i, j) => (across ? rowOf(i) === rowOf(j) : true) && j >= 0 && j < SIZE * SIZE;
  // No gaps between the first and last new tile.
  for (let i = cells[0]; i <= cells[cells.length - 1]; i += step) if (!letter(i)) return fail("Your tiles must make one word with no gaps.");
  const empty = s.board.every((x) => !x);
  if (empty && !at.has(CENTRE)) return fail("The first word must cover the centre square.");
  if (empty && cells.length < 2) return fail("The first word needs at least two letters.");
  const wordAt = (i, st) => {
    let a = i;
    while (inLine(a, a - st) && (st === 1 ? colOf(a) > 0 : true) && letter(a - st)) a -= st;
    let w = "", pts = 0, mult = 1, j = a;
    const list = [];
    while (j >= 0 && j < SIZE * SIZE && letter(j) && (st === 1 ? rowOf(j) === rowOf(a) : true)) { list.push(j); j += st; }
    for (const k of list) {
      const l = letter(k);
      let v = VALUES[l];
      if (at.has(k)) { const p = PREMIUM[k]; if (p === "DL") v *= 2; if (p === "TL") v *= 3; if (p === "DW") mult *= 2; if (p === "TW") mult *= 3; }
      w += l; pts += v;
    }
    return { w, pts: pts * mult, len: list.length };
  };
  const found = [];
  const main = wordAt(cells[0], step);
  if (main.len >= 2) found.push(main);
  for (const i of cells) { const x = wordAt(i, across ? SIZE : 1); if (x.len >= 2) found.push(x); }
  if (!found.length) return fail("Make a word of at least two letters.");
  // It must join what's already there.
  if (!empty && !found.some((x) => x.len > (x === main ? cells.length : 1))) return fail("Your word must join the words already on the board.");
  const bad = found.filter((x) => !isWord(x.w));
  if (bad.length) return fail(`${bad.map((x) => x.w).join(", ")} ${bad.length === 1 ? "isn't" : "aren't"} in the word list.`);
  const score = found.reduce((n, x) => n + x.pts, 0) + (tiles.length === RACK ? BONUS : 0);
  return { ok: true, words: found.map(({ w, pts }) => ({ w, pts })), score, bingo: tiles.length === RACK };
}

export function valid(s, m) {
  if (!m || s.over) return false;
  if (m.t === "pass") return true;
  if (m.t === "swap") { if (s.bag.length < RACK || !Array.isArray(m.l) || !m.l.length) return false; const r = [...s.racks[s.turn]]; return m.l.every((l) => { const k = r.indexOf(l); if (k < 0) return false; r.splice(k, 1); return true; }); }
  if (m.t === "place") return check(s, m.tiles).ok;
  return false;
}
export function legal(s) { return s.over ? [] : [{ t: "pass" }]; } // the full list of placements is far too long; see valid()
const nextTurn = (s) => (s.turn + 1) % s.n;

export function apply(s0, m) {
  if (!valid(s0, m)) throw new Error(m?.t === "place" ? check(s0, m.tiles).error : "That move isn't allowed.");
  const s = { ...s0, board: [...s0.board], racks: s0.racks.map((r) => [...r]), bag: [...s0.bag], scores: [...s0.scores], moves: s0.moves + 1 };
  const p = s.turn;
  if (m.t === "pass") { s.passes++; s.last = { p, t: "pass" }; }
  else if (m.t === "swap") {
    for (const l of m.l) s.racks[p].splice(s.racks[p].indexOf(l), 1);
    s.racks[p].push(...s.bag.splice(0, m.l.length));
    s.bag.push(...m.l); // back in at the bottom of the bag, the same order on every phone
    s.passes++;
    s.last = { p, t: "swap", n: m.l.length };
  } else {
    const r = check(s0, m.tiles);
    for (const t of m.tiles) { const l = String(t.l).toUpperCase(); s.board[Number(t.i)] = l; s.racks[p].splice(s.racks[p].indexOf(l), 1); }
    s.racks[p].push(...s.bag.splice(0, RACK - s.racks[p].length));
    s.scores[p] += r.score;
    s.passes = 0;
    s.last = { p, t: "place", cells: m.tiles.map((t) => Number(t.i)), words: r.words, score: r.score, bingo: r.bingo };
    if (!s.racks[p].length && !s.bag.length) {
      const left = s.racks.reduce((n, rk) => n + rk.reduce((a, l) => a + VALUES[l], 0), 0);
      s.racks.forEach((rk, q) => { s.scores[q] -= rk.reduce((a, l) => a + VALUES[l], 0); });
      s.scores[p] += left;
      s.over = true;
    }
  }
  if (!s.over && s.passes >= s.n * 2) { s.racks.forEach((rk, q) => { s.scores[q] -= rk.reduce((a, l) => a + VALUES[l], 0); }); s.over = true; }
  if (!s.over) s.turn = nextTurn(s);
  return s;
}
export function result(s) {
  if (!s.over) return null;
  const top = Math.max(...s.scores);
  const best = s.scores.flatMap((v, p) => (v === top ? [p] : []));
  return { winner: best.length === 1 ? best[0] : -1, scores: s.scores };
}

/* ---------- Simrah's play ---------- */
const countOf = (letters) => { const m = {}; for (const l of letters) m[l] = (m[l] || 0) + 1; return m; };
/** Every placement Simrah can find with this rack (everyday words for lower levels, the whole list at 5). */
export function findMoves(s, level = 3, limit = 4000) {
  const rack = s.racks[s.turn];
  const empty = s.board.every((x) => !x);
  const fits = (have) => (w) => { const need = countOf(w); for (const l in need) if ((have[l] || 0) < need[l]) return false; return true; };
  // Only words that could be made from the rack and the letters already on the board, worked out once per turn.
  const pool = (level >= 5 ? [...words()].filter((w) => w.length <= 7) : commonWords()).filter(fits(countOf([...rack, ...s.board.filter(Boolean)])));
  const out = [];
  const tryWord = (w, start, step) => {
    const tiles = [];
    let touches = false;
    for (let k = 0; k < w.length; k++) {
      const i = start + k * step;
      if (s.board[i]) { if (s.board[i] !== w[k]) return; touches = true; continue; }
      tiles.push({ i, l: w[k] });
    }
    if (!tiles.length || tiles.length > rack.length) return;
    const before = start - step, after = start + w.length * step;
    if (step === 1 ? colOf(start) > 0 && s.board[before] : before >= 0 && s.board[before]) return;
    if (step === 1 ? colOf(start) + w.length < SIZE && s.board[after] : after < SIZE * SIZE && s.board[after]) return;
    if (!empty && !touches && !tiles.some(({ i }) => [i - 1, i + 1, i - SIZE, i + SIZE].some((j) => j >= 0 && j < SIZE * SIZE && s.board[j] && (Math.abs(j - i) === SIZE || rowOf(j) === rowOf(i))))) return;
    const r = check(s, tiles);
    if (r.ok) out.push({ tiles, score: r.score, w });
  };
  for (let line = 0; line < SIZE && out.length < limit; line++) {
    for (const across of [true, false]) {
      const cells = Array.from({ length: SIZE }, (_, k) => (across ? line * SIZE + k : k * SIZE + line));
      const onLine = cells.map((i) => s.board[i]).filter(Boolean);
      if (empty ? line !== 5 : false) continue;
      const have = countOf([...rack, ...onLine]);
      const nearby = empty || cells.some((i) => s.board[i] || [i - 1, i + 1, i - SIZE, i + SIZE].some((j) => j >= 0 && j < SIZE * SIZE && s.board[j]));
      if (!nearby) continue;
      for (const w of pool) {
        if (w.length > SIZE) continue;
        if (!fits(have)(w)) continue;
        for (let k = 0; k + w.length <= SIZE; k++) tryWord(w, cells[k], across ? 1 : SIZE);
      }
    }
  }
  return out;
}
export function bestMove(s, level = 3, rng = Math.random) {
  const found = findMoves(s, level).sort((a, b) => b.score - a.score);
  if (!found.length) return s.bag.length >= RACK ? { t: "swap", l: [...s.racks[s.turn]].sort((a, b) => VALUES[b] - VALUES[a]).slice(0, 3) } : { t: "pass" };
  // Weaker levels don't always find the best word.
  const span = [0.9, 0.7, 0.4, 0.15, 0.05, 0][Math.min(5, level)];
  const k = Math.floor(rng() * Math.max(1, Math.round(found.length * span)));
  return { t: "place", tiles: found[Math.min(k, found.length - 1)].tiles };
}
