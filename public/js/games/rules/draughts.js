// v1.64 Draughts (international rules, 10 × 10, the game played as "draft" across Nigeria) as pure rules.
// Men move one square diagonally forward and capture forwards and backwards. Capturing is compulsory, and you must
// take the most pieces possible; pieces captured in a sequence come off at its end and can't be jumped twice.
// A man that ends its move on the far row becomes a king, which moves and captures along whole diagonals.
// You lose when you have no piece or no move. Fifty moves in a row with only kings and no capture is a draw.

const N = 10;
const rc = (i) => [Math.floor(i / N), i % N];
const at = (r, c) => (r < 0 || r >= N || c < 0 || c >= N ? -1 : r * N + c);
export const dark = (i) => { const [r, c] = rc(i); return (r + c) % 2 === 1; };
const DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const sideOf = (x) => (!x ? "" : x.toLowerCase());
const king = (x) => x === "W" || x === "B";

export function init() {
  const b = Array(N * N).fill("");
  for (let i = 0; i < N * N; i++) if (dark(i)) { const r = Math.floor(i / N); if (r < 4) b[i] = "b"; else if (r > 5) b[i] = "w"; }
  return { game: "draughts", b, turn: "w", quiet: 0, last: null, moves: 0 };
}
export const turnOf = (s) => (s.turn === "w" ? 0 : 1);

/** Every capture sequence from square i: [{ path, cap }]. */
function captures(b, i, piece) {
  const me = sideOf(piece), out = [];
  const walk = (from, path, cap) => {
    const [r, c] = rc(from);
    let more = false;
    for (const [dr, dc] of DIRS) {
      if (king(piece)) {
        let rr = r + dr, cc = c + dc;
        while (at(rr, cc) >= 0 && (!b[at(rr, cc)] || at(rr, cc) === i)) { rr += dr; cc += dc; } // a flying king slides (its own start square is empty now)
        const over = at(rr, cc);
        if (over < 0 || sideOf(b[over]) === me || cap.includes(over) || !b[over]) continue;
        rr += dr; cc += dc;
        while (at(rr, cc) >= 0 && (!b[at(rr, cc)] || at(rr, cc) === i)) {
          more = true;
          walk(at(rr, cc), [...path, at(rr, cc)], [...cap, over]);
          rr += dr; cc += dc;
        }
      } else {
        const over = at(r + dr, c + dc), land = at(r + 2 * dr, c + 2 * dc);
        if (over < 0 || land < 0 || !b[over] || sideOf(b[over]) === me || cap.includes(over)) continue;
        if (b[land] && land !== i) continue;
        more = true;
        walk(land, [...path, land], [...cap, over]);
      }
    }
    if (!more && cap.length) out.push({ path, cap });
  };
  walk(i, [i], []);
  return out;
}

export function legal(s) {
  const { b, turn } = s;
  let caps = [];
  const steps = [];
  for (let i = 0; i < N * N; i++) {
    if (sideOf(b[i]) !== turn) continue;
    caps = caps.concat(captures(b, i, b[i]));
    const [r, c] = rc(i);
    for (const [dr, dc] of DIRS) {
      if (king(b[i])) { let rr = r + dr, cc = c + dc; while (at(rr, cc) >= 0 && !b[at(rr, cc)]) { steps.push({ path: [i, at(rr, cc)], cap: [] }); rr += dr; cc += dc; } }
      else if (dr === (turn === "w" ? -1 : 1)) { const t = at(r + dr, c + dc); if (t >= 0 && !b[t]) steps.push({ path: [i, t], cap: [] }); }
    }
  }
  if (caps.length) { const most = Math.max(...caps.map((x) => x.cap.length)); return caps.filter((x) => x.cap.length === most); }
  return steps;
}
const same = (a, m) => Array.isArray(m?.path) && a.path.length === m.path.length && a.path.every((x, k) => x === m.path[k]);
export const valid = (s, m) => !result(s) && legal(s).some((x) => same(x, m));

export function apply(s, m) {
  const full = legal(s).find((x) => same(x, m));
  if (!full || result(s)) throw new Error("That move isn't allowed.");
  return move(s, full);
}
function move(s, full) {
  const b = [...s.b];
  const from = full.path[0], to = full.path[full.path.length - 1];
  let x = b[from];
  b[from] = "";
  for (const c of full.cap) b[c] = "";
  const r = Math.floor(to / N);
  const crowned = (x === "w" && r === 0) || (x === "b" && r === N - 1);
  if (crowned) x = x.toUpperCase();
  b[to] = x;
  const kingsOnly = !full.cap.length && king(s.b[from]);
  return { ...s, b, turn: s.turn === "w" ? "b" : "w", quiet: kingsOnly ? s.quiet + 1 : 0, last: { path: full.path, cap: full.cap, crowned }, moves: s.moves + 1 };
}
/** null while playing; { winner: 0 white | 1 black | -1 draw }. */
export function result(s) {
  if (s.quiet >= 50) return { winner: -1, why: "fifty moves with only kings" };
  if (!legal(s).length) return { winner: s.turn === "w" ? 1 : 0, why: s.b.some((x) => sideOf(x) === s.turn) ? "no moves left" : "every piece taken" };
  return null;
}
export const count = (s, side) => s.b.filter((x) => sideOf(x) === side).length;

/* ---------- Simrah's play ---------- */
function evaluate(b) {
  let v = 0;
  for (let i = 0; i < N * N; i++) {
    const x = b[i];
    if (!x) continue;
    const r = Math.floor(i / N), c = i % N;
    const val = king(x) ? 300 : 100 + (x === "w" ? (9 - r) * 3 : r * 3) + (c > 1 && c < 8 ? 4 : 0);
    v += sideOf(x) === "w" ? val : -val;
  }
  return v;
}
function search(s, depth, a, b, sign) {
  const moves = legal(s);
  if (!moves.length) return -100000 - depth;
  if (!depth) return sign * evaluate(s.b);
  let best = -Infinity;
  for (const m of moves) {
    const v = -search(move(s, m), depth - 1, -b, -a, -sign);
    if (v > best) best = v;
    if (v > a) a = v;
    if (a >= b) break;
  }
  return best;
}
export function bestMove(s, level = 3, rng = Math.random) {
  const moves = legal(s);
  if (!moves.length) return null;
  if (moves.length === 1) return { path: moves[0].path };
  if (level <= 1 && rng() < 0.4) return { path: moves[Math.floor(rng() * moves.length)].path };
  const depth = [1, 1, 2, 3, 4, 5][Math.min(5, level)], sign = s.turn === "w" ? 1 : -1;
  let best = moves[0], score = -Infinity;
  for (const m of moves) {
    const v = -search(move(s, m), depth - 1, -Infinity, Infinity, -sign) + rng() * (level >= 4 ? 2 : 20);
    if (v > score) { score = v; best = m; }
  }
  return { path: best.path };
}
