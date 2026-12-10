// v1.64 Chess as pure rules: every legal move (castling, en passant, promotion), check, checkmate, stalemate, the
// fifty-move rule, threefold repetition and insufficient material, plus Simrah's play (alpha-beta search, five levels).
// The board is 64 squares, a8 = 0 … h1 = 63; white pieces are capitals (PNBRQK), black are small letters.

const START = "rnbqkbnrpppppppp" + ".".repeat(32) + "PPPPPPPPRNBQKBNR";
export function init() {
  const b = [...START].map((c) => (c === "." ? "" : c));
  return { game: "chess", b, turn: "w", castle: "KQkq", ep: -1, half: 0, full: 1, seen: { [key0(b, "w", "KQkq", -1)]: 1 }, last: null, moves: 0 };
}
function key0(b, turn, castle, ep) { return b.map((c) => c || ".").join("") + turn + castle + ep; }
export const turnOf = (s) => (s.turn === "w" ? 0 : 1);
const white = (c) => c && c === c.toUpperCase();
const colourOf = (c) => (!c ? "" : white(c) ? "w" : "b");
const rc = (i) => [i >> 3, i & 7];
const at = (r, c) => (r < 0 || r > 7 || c < 0 || c > 7 ? -1 : r * 8 + c);
export const sqName = (i) => "abcdefgh"[i & 7] + (8 - (i >> 3));

const KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KG = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const LINE = [[-1, 0], [1, 0], [0, -1], [0, 1]];

/** Is square i attacked by side `by` ("w" or "b")? */
export function attacked(b, i, by) {
  const [r, c] = rc(i);
  const P = by === "w" ? "P" : "p", N = by === "w" ? "N" : "n", B = by === "w" ? "B" : "b", R = by === "w" ? "R" : "r", Q = by === "w" ? "Q" : "q", K = by === "w" ? "K" : "k";
  const pr = by === "w" ? r + 1 : r - 1; // a white pawn attacks upwards, so it sits below the square
  for (const dc of [-1, 1]) { const j = at(pr, c + dc); if (j >= 0 && b[j] === P) return true; }
  for (const [dr, dc] of KN) { const j = at(r + dr, c + dc); if (j >= 0 && b[j] === N) return true; }
  for (const [dr, dc] of KG) { const j = at(r + dr, c + dc); if (j >= 0 && b[j] === K) return true; }
  for (const [dirs, a, q] of [[DIAG, B, Q], [LINE, R, Q]]) for (const [dr, dc] of dirs) {
    let rr = r + dr, cc = c + dc;
    while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) { const x = b[rr * 8 + cc]; if (x) { if (x === a || x === q) return true; break; } rr += dr; cc += dc; }
  }
  return false;
}
const kingAt = (b, side) => b.indexOf(side === "w" ? "K" : "k");
export const inCheck = (s, side = s.turn) => attacked(s.b, kingAt(s.b, side), side === "w" ? "b" : "w");

/** Moves that follow the pieces' rules, before checking the king is safe: { f, t, p? } (p: promotion piece). */
function pseudo(s) {
  const { b, turn } = s, out = [];
  const mine = (x) => colourOf(x) === turn, theirs = (x) => x && colourOf(x) !== turn;
  for (let i = 0; i < 64; i++) {
    const x = b[i];
    if (!mine(x)) continue;
    const [r, c] = rc(i), k = x.toLowerCase();
    if (k === "p") {
      const dir = turn === "w" ? -1 : 1, last = turn === "w" ? 0 : 7, home = turn === "w" ? 6 : 1;
      const add = (t) => { if ((t >> 3) === last) for (const p of ["q", "r", "b", "n"]) out.push({ f: i, t, p }); else out.push({ f: i, t }); };
      const one = at(r + dir, c);
      if (one >= 0 && !b[one]) { add(one); const two = at(r + 2 * dir, c); if (r === home && !b[two]) out.push({ f: i, t: two }); }
      for (const dc of [-1, 1]) { const t = at(r + dir, c + dc); if (t < 0) continue; if (theirs(b[t])) add(t); else if (t === s.ep) out.push({ f: i, t, ep: true }); }
    } else if (k === "n" || k === "k") {
      for (const [dr, dc] of k === "n" ? KN : KG) { const t = at(r + dr, c + dc); if (t >= 0 && !mine(b[t])) out.push({ f: i, t }); }
      if (k === "k") {
        const enemy = turn === "w" ? "b" : "w", row = turn === "w" ? 7 : 0, K = turn === "w" ? "K" : "k", Q = turn === "w" ? "Q" : "q";
        if (i === row * 8 + 4 && !attacked(b, i, enemy)) {
          if (s.castle.includes(K) && !b[row * 8 + 5] && !b[row * 8 + 6] && b[row * 8 + 7] === (turn === "w" ? "R" : "r") && !attacked(b, row * 8 + 5, enemy) && !attacked(b, row * 8 + 6, enemy)) out.push({ f: i, t: row * 8 + 6, castle: "k" });
          if (s.castle.includes(Q) && !b[row * 8 + 3] && !b[row * 8 + 2] && !b[row * 8 + 1] && b[row * 8] === (turn === "w" ? "R" : "r") && !attacked(b, row * 8 + 3, enemy) && !attacked(b, row * 8 + 2, enemy)) out.push({ f: i, t: row * 8 + 2, castle: "q" });
        }
      }
    } else {
      const dirs = k === "b" ? DIAG : k === "r" ? LINE : [...DIAG, ...LINE];
      for (const [dr, dc] of dirs) {
        let rr = r + dr, cc = c + dc;
        while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) { const t = rr * 8 + cc; if (mine(b[t])) break; out.push({ f: i, t }); if (b[t]) break; rr += dr; cc += dc; }
      }
    }
  }
  return out;
}

/** The board after a move, with castling rights, en passant and the clocks updated (no legality check). */
function play(s, m) {
  const b = [...s.b], x = b[m.f], k = x.toLowerCase(), capture = b[m.t] || (m.ep ? "p" : "");
  b[m.t] = m.p ? (s.turn === "w" ? m.p.toUpperCase() : m.p) : x;
  b[m.f] = "";
  if (m.ep) b[m.t + (s.turn === "w" ? 8 : -8)] = "";
  if (m.castle) { const row = s.turn === "w" ? 7 : 0; if (m.castle === "k") { b[row * 8 + 5] = b[row * 8 + 7]; b[row * 8 + 7] = ""; } else { b[row * 8 + 3] = b[row * 8]; b[row * 8] = ""; } }
  let castle = s.castle;
  const drop = (chars) => { for (const ch of chars) castle = castle.replace(ch, ""); };
  if (x === "K") drop("KQ"); if (x === "k") drop("kq");
  for (const sq of [m.f, m.t]) { if (sq === 63) drop("K"); if (sq === 56) drop("Q"); if (sq === 7) drop("k"); if (sq === 0) drop("q"); }
  const ep = k === "p" && Math.abs(m.t - m.f) === 16 ? (m.f + m.t) / 2 : -1;
  return { ...s, b, castle: castle || "", ep, half: k === "p" || capture ? 0 : s.half + 1, full: s.full + (s.turn === "b" ? 1 : 0), turn: s.turn === "w" ? "b" : "w", last: { f: m.f, t: m.t, p: m.p || null, capture: capture || null }, moves: s.moves + 1 };
}

export function legal(s) {
  if (s.over) return [];
  return pseudo(s).filter((m) => { const n = play(s, m); return !attacked(n.b, kingAt(n.b, s.turn), n.turn); });
}
const same = (a, m) => a.f === m.f && a.t === m.t && (a.p || null) === (m.p || null);
export const valid = (s, m) => !!m && !result(s) && legal(s).some((x) => same(x, m));
export function apply(s, m) {
  const full = legal(s).find((x) => same(x, m));
  if (!full || result(s)) throw new Error("That move isn't allowed.");
  const n = play(s, full);
  const k = key0(n.b, n.turn, n.castle, n.ep);
  n.seen = { ...s.seen, [k]: (s.seen[k] || 0) + 1 };
  n.last.check = inCheck(n);
  n.last.san = san(s, full, n);
  return n;
}

function insufficient(b) {
  const left = b.filter(Boolean).map((x) => x.toLowerCase()).filter((x) => x !== "k");
  return !left.length || (left.length === 1 && (left[0] === "b" || left[0] === "n"));
}
/** null while playing; { winner: 0 white | 1 black | -1 draw, why }. */
export function result(s) {
  if (s.resigned != null) return { winner: s.resigned === 0 ? 1 : 0, why: "resigned" };
  const moves = legal(s);
  if (!moves.length) return inCheck(s) ? { winner: s.turn === "w" ? 1 : 0, why: "checkmate" } : { winner: -1, why: "stalemate" };
  if (s.half >= 100) return { winner: -1, why: "the fifty-move rule" };
  if (Object.values(s.seen).some((n) => n >= 3)) return { winner: -1, why: "threefold repetition" };
  if (insufficient(s.b)) return { winner: -1, why: "insufficient material" };
  return null;
}

/** The move written the usual way (Nf3, exd5, O-O, e8=Q+). */
function san(s, m, n) {
  if (m.castle) return m.castle === "k" ? "O-O" : "O-O-O";
  const x = s.b[m.f], k = x.toUpperCase();
  const cap = !!(s.b[m.t] || m.ep);
  let out = "";
  if (k === "P") out = (cap ? "abcdefgh"[m.f & 7] + "x" : "") + sqName(m.t) + (m.p ? "=" + m.p.toUpperCase() : "");
  else {
    const others = legal(s).filter((o) => o.t === m.t && o.f !== m.f && s.b[o.f] === x);
    let dis = "";
    if (others.length) dis = others.some((o) => (o.f & 7) === (m.f & 7)) ? (others.some((o) => (o.f >> 3) === (m.f >> 3)) ? sqName(m.f) : sqName(m.f)[1]) : sqName(m.f)[0];
    out = k + dis + (cap ? "x" : "") + sqName(m.t);
  }
  const mate = !legal(n).length && inCheck(n);
  return out + (mate ? "#" : inCheck(n) ? "+" : "");
}

/* ---------- Simrah's play ---------- */
const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
// Piece-square bonuses from white's side (a8 first); black reads them mirrored.
const PST = {
  p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
};
/** The position from white's side, in centipawns. */
export function evaluate(b) {
  let v = 0;
  for (let i = 0; i < 64; i++) {
    const x = b[i];
    if (!x) continue;
    const k = x.toLowerCase();
    if (white(x)) v += VAL[k] + PST[k][i];
    else v -= VAL[k] + PST[k][(7 - (i >> 3)) * 8 + (i & 7)];
  }
  return v;
}
const order = (s, moves) => moves.map((m) => ({ m, o: (s.b[m.t] ? VAL[s.b[m.t].toLowerCase()] * 10 - VAL[s.b[m.f].toLowerCase()] : 0) + (m.p === "q" ? 800 : 0) })).sort((a, b) => b.o - a.o).map((x) => x.m);
function quiet(s, a, b, depth, sign) {
  const stand = sign * evaluate(s.b);
  if (stand >= b) return stand;
  if (stand > a) a = stand;
  if (depth <= 0) return stand;
  for (const m of order(s, legal(s).filter((m) => s.b[m.t] || m.p))) {
    const v = -quiet(play(s, m), -b, -a, depth - 1, -sign);
    if (v >= b) return v;
    if (v > a) a = v;
  }
  return a;
}
function search(s, depth, a, b, sign, qs) {
  const moves = legal(s);
  if (!moves.length) return inCheck(s) ? -100000 - depth : 0;
  if (!depth) return qs ? quiet(s, a, b, 2, sign) : sign * evaluate(s.b);
  let best = -Infinity;
  for (const m of order(s, moves)) {
    const v = -search(play(s, m), depth - 1, -b, -a, -sign, qs);
    if (v > best) best = v;
    if (v > a) a = v;
    if (a >= b) break;
  }
  return best;
}
/** Simrah's move: level 1 (a beginner who blunders) to 5 (looks three moves ahead and through every exchange). */
export function bestMove(s, level = 3, rng = Math.random) {
  const moves = legal(s);
  if (!moves.length) return null;
  if (level <= 1 && rng() < 0.35) return moves[Math.floor(rng() * moves.length)];
  const depth = [1, 1, 2, 2, 2, 3][Math.min(5, level)], qs = level >= 3;
  const sign = s.turn === "w" ? 1 : -1;
  let best = moves[0], score = -Infinity;
  for (const m of order(s, moves)) {
    const v = -search(play(s, m), depth - 1, -Infinity, Infinity, -sign, qs) + rng() * (level >= 4 ? 4 : level === 3 ? 15 : 45);
    if (v > score) { score = v; best = m; }
  }
  return { f: best.f, t: best.t, ...(best.p ? { p: best.p } : {}) };
}
