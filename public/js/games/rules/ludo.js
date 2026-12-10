// v1.64 Ludo as pure rules. Two to four players, four tokens each. Roll a 6 to bring a token out; a 6 also gives
// another roll (three 6s in a row lose the turn). Landing on another player's token sends it home, except on the
// safe squares (each start square and the four star squares). Capturing, or bringing a token home, gives another
// roll. Tokens go round the track (51 squares), up their own home column (5 squares), and need the exact number to finish.
// The dice come from the seed and a counter, so nobody can choose a roll and both phones see the same one.
import { hashInt } from "./util.js";

export const TRACK = 52; // squares round the board
export const HOME = 56; // progress: -1 in the yard, 0-50 on the track, 51-55 the home column, 56 finished
export const START = [0, 13, 26, 39]; // where each colour comes out (absolute square)
export const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
export const COLOURS = ["red", "green", "yellow", "blue"];

/** Seats: two players sit opposite each other (red and yellow), three or four take the seats in order. */
export const seatsFor = (n) => (n === 2 ? [0, 2] : n === 3 ? [0, 1, 2] : [0, 1, 2, 3]);

export function init(seed, players = 2) {
  const n = Math.max(2, Math.min(4, players));
  return { game: "ludo", seed: Number(seed) >>> 0, n, seats: seatsFor(n), tokens: Array.from({ length: n }, () => [-1, -1, -1, -1]), turn: 0, dice: null, sixes: 0, rolls: 0, done: [], last: null, moves: 0 };
}
export const turnOf = (s) => s.turn;
export const square = (s, p, prog) => (prog < 0 || prog > 50 ? null : (START[s.seats[p]] + prog) % TRACK);

/** Where a token would go with this roll, or null if it can't move. */
export function target(s, p, k, d) {
  const at = s.tokens[p][k];
  if (at === HOME) return null;
  if (at < 0) return d === 6 ? 0 : null;
  const to = at + d;
  return to > HOME ? null : to;
}
export function legal(s) {
  if (result(s)) return [];
  if (s.dice == null) return [{ t: "roll" }];
  const out = [];
  for (let k = 0; k < 4; k++) if (target(s, s.turn, k, s.dice) != null) out.push({ t: "move", k });
  return out;
}
export const valid = (s, m) => !!m && legal(s).some((x) => x.t === m.t && (x.t === "roll" || x.k === m.k));

const passOn = (s) => { s.dice = null; s.sixes = 0; do { s.turn = (s.turn + 1) % s.n; } while (s.done.includes(s.turn) && s.done.length < s.n); };

export function apply(s0, m) {
  if (!valid(s0, m)) throw new Error("That move isn't allowed.");
  const s = { ...s0, tokens: s0.tokens.map((t) => [...t]), done: [...s0.done], moves: s0.moves + 1 };
  const p = s.turn;
  if (m.t === "roll") {
    const d = (hashInt(s.seed, s.rolls) % 6) + 1;
    s.rolls++;
    s.dice = d;
    s.last = { p, t: "roll", d };
    if (d === 6) s.sixes++;
    if (s.sixes === 3) { s.last.lost = true; passOn(s); return s; } // three 6s: the turn is lost
    if (!legal(s).length) { s.last.none = true; passOn(s); } // no token can move with this roll
    return s;
  }
  const d = s.dice;
  const to = target(s, p, m.k, d);
  s.tokens[p][m.k] = to;
  let again = d === 6;
  const sq = square(s, p, to);
  const caught = [];
  if (sq != null && !SAFE.has(sq)) {
    for (let q = 0; q < s.n; q++) {
      if (q === p) continue;
      s.tokens[q].forEach((t, j) => { if (square(s, q, t) === sq) { s.tokens[q][j] = -1; caught.push([q, j]); } });
    }
  }
  if (caught.length) again = true;
  if (to === HOME) again = true;
  s.last = { p, t: "move", k: m.k, d, to, caught };
  if (s.tokens[p].every((t) => t === HOME) && !s.done.includes(p)) { s.done.push(p); again = false; }
  if (result(s)) return s;
  if (again) s.dice = null;
  else passOn(s);
  return s;
}

/** null while playing; { winner, order } once someone has all four tokens home (a two-player game ends there too). */
export function result(s) {
  if (!s.done.length) return s.moves > 3000 ? { winner: -1, order: [] } : null;
  return { winner: s.done[0], order: s.done };
}

/** Simrah's choice of token. */
export function bestMove(s, level = 3, rng = Math.random) {
  const moves = legal(s);
  if (moves.length <= 1 || moves[0].t === "roll") return moves[0];
  if (level <= 1 && rng() < 0.5) return moves[Math.floor(rng() * moves.length)];
  const p = s.turn, d = s.dice;
  const danger = (sq) => {
    if (sq == null || SAFE.has(sq)) return 0;
    let n = 0;
    for (let q = 0; q < s.n; q++) if (q !== p) for (const t of s.tokens[q]) { const at = square(s, q, t); if (at == null) continue; const gap = (sq - at + TRACK) % TRACK; if (gap >= 1 && gap <= 6) n++; }
    return n;
  };
  const score = (m) => {
    const from = s.tokens[p][m.k], to = target(s, p, m.k, d), sq = square(s, p, to);
    let v = 0;
    if (to === HOME) v += 60;
    else if (to > 50) v += 30; // into the home column: safe for good
    if (from < 0) v += 35;
    for (let q = 0; q < s.n; q++) if (q !== p) for (const t of s.tokens[q]) if (sq != null && !SAFE.has(sq) && square(s, q, t) === sq) v += 70 + t;
    if (level >= 3) { v -= danger(sq) * 22; v += danger(square(s, p, from)) * 15; }
    if (sq != null && SAFE.has(sq)) v += 10;
    v += to * 0.4;
    return v + rng() * (level >= 4 ? 1 : 8);
  };
  return moves.reduce((a, b) => (score(b) > score(a) ? b : a));
}
