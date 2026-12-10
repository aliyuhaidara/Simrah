// v1.64 Whot, the Nigerian card game, as pure rules (no screen): the phone plays it and the server checks live moves.
// 54 cards in five shapes plus five Whot cards. Match the shape or the number on the pile. Special cards (the common
// Nigerian rules): 1 Hold on (play again), 2 Pick two, 5 Pick three (both can be passed on with the same number),
// 8 Suspension (the next player misses a turn), 14 General market (everyone else takes one, then play again),
// 20 Whot (wild: ask for a shape). No card to play: go to market. First to finish their cards wins; if the market
// runs out twice, the lowest total in hand wins (a star counts double).
import { rngOf, shuffleWith } from "./util.js";

export const SHAPES = ["circle", "triangle", "cross", "square", "star"];
const NUMS = {
  circle: [1, 2, 3, 4, 5, 7, 8, 10, 11, 12, 13, 14],
  triangle: [1, 2, 3, 4, 5, 7, 8, 10, 11, 12, 13, 14],
  cross: [1, 2, 3, 5, 7, 10, 11, 13, 14],
  square: [1, 2, 3, 5, 7, 10, 11, 13, 14],
  star: [1, 2, 3, 4, 5, 7, 8],
};
/** Every card, by id: { id, shape, n }. Whot cards are shape "whot", number 20. */
export const CARDS = [...SHAPES.flatMap((s) => NUMS[s].map((n) => ({ shape: s, n }))), ...Array.from({ length: 5 }, () => ({ shape: "whot", n: 20 }))].map((c, id) => ({ id, ...c }));
export const card = (id) => CARDS[id];
export const SPECIAL = { 1: "Hold on", 2: "Pick two", 5: "Pick three", 8: "Suspension", 14: "General market", 20: "Whot" };
const HAND = 6;

export function init(seed, players = 2) {
  const n = Math.max(2, Math.min(4, players));
  const deck = shuffleWith(rngOf(seed), CARDS.map((c) => c.id));
  const hands = Array.from({ length: n }, (_, p) => deck.slice(p * HAND, p * HAND + HAND));
  let market = deck.slice(n * HAND);
  // The first card on the pile is an ordinary one (a special card goes back under the market).
  let k = market.findIndex((id) => !SPECIAL[CARDS[id].n]);
  const first = market[k];
  market = [...market.slice(0, k), ...market.slice(k + 1)];
  return { game: "whot", n, hands, market, pile: [first], turn: 0, need: null, pending: null, refills: 0, last: null, winner: null, ended: null, moves: 0 };
}

export const turnOf = (s) => s.turn;
const top = (s) => CARDS[s.pile[s.pile.length - 1]];
const next = (s, k = 1) => (s.turn + k) % s.n;
/** Can this card go on the pile now? */
export function fits(s, id) {
  const c = CARDS[id];
  if (s.pending) return c.n === s.pending.n; // only the same penalty card passes it on
  if (c.shape === "whot") return true;
  if (s.need) return c.shape === s.need;
  const t = top(s);
  return c.shape === t.shape || c.n === t.n;
}
export function legal(s) {
  if (result(s)) return [];
  const hand = s.hands[s.turn];
  const plays = hand.filter((id) => fits(s, id)).flatMap((id) => (CARDS[id].shape === "whot" ? SHAPES.map((ask) => ({ t: "play", c: id, ask })) : [{ t: "play", c: id }]));
  return [...plays, { t: s.pending ? "take" : "draw" }];
}
export function valid(s, m) {
  if (!m || result(s)) return false;
  if (m.t === "draw") return !s.pending;
  if (m.t === "take") return !!s.pending;
  if (m.t !== "play") return false;
  if (!s.hands[s.turn].includes(m.c) || !fits(s, m.c)) return false;
  return CARDS[m.c].shape !== "whot" || SHAPES.includes(m.ask);
}

/** Takes k cards for player p from the market, refilling it from the pile (all but the top card) when it runs out. */
function deal(s, p, k) {
  for (let i = 0; i < k; i++) {
    if (!s.market.length) {
      if (s.pile.length <= 1) { s.ended = "market"; return; }
      s.market = s.pile.slice(0, -1); // the played cards, in the order they were played (the same on every phone)
      s.pile = s.pile.slice(-1);
      s.refills++;
      if (s.refills > 2) { s.ended = "market"; return; }
    }
    s.hands[p].push(s.market.shift());
  }
}

export function apply(s0, m) {
  if (!valid(s0, m)) throw new Error("That move isn't allowed.");
  const s = { ...s0, hands: s0.hands.map((x) => [...x]), market: [...s0.market], pile: [...s0.pile], moves: s0.moves + 1 };
  const p = s.turn;
  s.last = { p, ...m };
  if (m.t === "draw") { deal(s, p, 1); s.turn = next(s); return s; }
  if (m.t === "take") { s.last.count = s.pending.count; deal(s, p, s.pending.count); s.pending = null; s.turn = next(s); return s; }
  const c = CARDS[m.c];
  s.hands[p] = s.hands[p].filter((id) => id !== m.c);
  s.pile.push(m.c);
  s.need = c.shape === "whot" ? m.ask : null;
  if (!s.hands[p].length) { s.winner = p; return s; }
  if (c.n === 1) s.turn = p; // hold on
  else if (c.n === 2 || c.n === 5) { s.pending = { n: c.n, count: (s.pending?.count || 0) + (c.n === 2 ? 2 : 3) }; s.turn = next(s); }
  else if (c.n === 8) s.turn = next(s, 2); // suspension: in two-player games you play again
  else if (c.n === 14) { for (let k = 1; k < s.n; k++) deal(s, (p + k) % s.n, 1); s.turn = p; }
  else s.turn = next(s);
  return s;
}

const value = (id) => { const c = CARDS[id]; return c.shape === "star" ? c.n * 2 : c.n; };
export const handValue = (s, p) => s.hands[p].reduce((a, id) => a + value(id), 0);
/** null while playing; otherwise { winner, values } (winner -1 for a draw on points). */
export function result(s) {
  if (s.winner != null) return { winner: s.winner, values: s.hands.map((_, p) => handValue(s, p)), by: "out" };
  if (!s.ended && s.moves < 600) return null;
  const values = s.hands.map((_, p) => handValue(s, p));
  const low = Math.min(...values);
  const best = values.flatMap((v, p) => (v === low ? [p] : []));
  return { winner: best.length === 1 ? best[0] : -1, values, by: "count" };
}

/** Simrah's move. Weaker levels play the first card that fits; stronger ones keep Whot cards and penalties for when they matter. */
export function bestMove(s, level = 3, rng = Math.random) {
  const moves = legal(s);
  const plays = moves.filter((m) => m.t === "play");
  if (!plays.length) return moves[0];
  if (level <= 1 && rng() < 0.5) return plays[Math.floor(rng() * plays.length)];
  const hand = s.hands[s.turn];
  const count = Object.fromEntries(SHAPES.map((sh) => [sh, hand.filter((id) => CARDS[id].shape === sh).length]));
  const nextLeft = s.hands[next(s)].length;
  const score = (m) => {
    const c = CARDS[m.c];
    let v = 0;
    if (c.shape === "whot") v = hand.length <= 2 ? 50 : -30 + (level <= 2 ? 25 : 0); // keep it for later
    if (c.n === 2 || c.n === 5) v += nextLeft <= 2 ? 40 : 18;
    if (c.n === 14) v += 15;
    if (c.n === 1 || c.n === 8) v += 12 + (hand.length > 1 ? 8 : 0); // play again
    v += (count[c.shape] || 0) * 3; // stay in the shape you hold most of
    v += c.n * 0.3; // shed big cards first (they count at the end)
    if (m.ask) v += (count[m.ask] || 0) * 6 - (m.ask === "star" ? 0 : 0);
    return v + rng() * (level >= 4 ? 0.5 : 4);
  };
  return plays.reduce((a, b) => (score(b) > score(a) ? b : a));
}
