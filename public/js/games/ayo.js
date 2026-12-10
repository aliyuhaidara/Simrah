// v1.61 Ayo (Ayo Olopon), the Yoruba seed game also played as Oware and Ayo across West Africa: two rows of six pits,
// four seeds in each. Sow anticlockwise one seed at a time; a last seed that makes 2 or 3 in the other player's row
// captures them, and the pits before it with 2 or 3 too. You must leave the other player seeds to play, and a capture
// that would take all their seeds takes nothing. First to 25 wins.
// Play Simrah (four levels, she thinks ahead with minimax), a friend on the same phone, or a friend live by code.
import { h, icon } from "../ui.js";
import { tone } from "./engine.js";

export const start = () => ({ pits: Array(12).fill(4), store: [0, 0], turn: 0, moves: 0 });
const own = (p, i) => (p === 0 ? i < 6 : i >= 6);
const sideSeeds = (s, p) => s.pits.slice(p * 6, p * 6 + 6).reduce((a, b) => a + b, 0);
export function sow(s, from) {
  const n = { pits: [...s.pits], store: [...s.store], turn: s.turn, moves: s.moves + 1 };
  let seeds = n.pits[from], i = from;
  n.pits[from] = 0;
  while (seeds) { i = (i + 1) % 12; if (i === from) continue; n.pits[i]++; seeds--; }
  const opp = 1 - s.turn;
  const taken = [];
  let j = i;
  while (own(opp, j) && (n.pits[j] === 2 || n.pits[j] === 3)) { taken.push(j); j = (j + 11) % 12; }
  const got = taken.reduce((a, k) => a + n.pits[k], 0);
  if (got && got < sideSeeds(n, opp)) { for (const k of taken) n.pits[k] = 0; n.store[s.turn] += got; }
  n.turn = opp;
  return n;
}
export function legal(s) {
  const mine = [0, 1, 2, 3, 4, 5].map((k) => s.turn * 6 + k).filter((i) => s.pits[i] > 0);
  if (sideSeeds(s, 1 - s.turn) > 0) return mine;
  return mine.filter((i) => sideSeeds(sow(s, i), 1 - s.turn) > 0); // the other player has none: you must feed them
}
/** null while playing; otherwise { winner: 0 | 1 | -1, store } with the seeds left on the board shared out. */
export function result(s) {
  if (s.store[0] >= 25 || s.store[1] >= 25 || !legal(s).length || s.moves >= 240) {
    const store = [...s.store];
    if (s.store[0] < 25 && s.store[1] < 25) for (let p = 0; p < 2; p++) store[p] += sideSeeds(s, p);
    return { winner: store[0] > store[1] ? 0 : store[1] > store[0] ? 1 : -1, store };
  }
  return null;
}
function search(s, depth, a, b, me) {
  const r = result(s);
  if (r) return (r.store[me] - r.store[1 - me]) * 100;
  if (!depth) return (s.store[me] - s.store[1 - me]) * 10 + (sideSeeds(s, me) - sideSeeds(s, 1 - me)) * 0.5;
  const moves = legal(s);
  if (s.turn === me) { let best = -Infinity; for (const m of moves) { best = Math.max(best, search(sow(s, m), depth - 1, a, b, me)); a = Math.max(a, best); if (a >= b) break; } return best; }
  let best = Infinity; for (const m of moves) { best = Math.min(best, search(sow(s, m), depth - 1, a, b, me)); b = Math.min(b, best); if (a >= b) break; } return best;
}
export function bestMove(s, level, rng = Math.random) {
  const moves = legal(s);
  if (level <= 1 && rng() < 0.5) return moves[Math.floor(rng() * moves.length)];
  const depth = [1, 1, 2, 4, 6, 7][Math.min(5, level)];
  let best = moves[0], score = -Infinity;
  for (const m of moves) { const v = search(sow(s, m), depth - 1, -Infinity, Infinity, s.turn) + rng() * 0.1; if (v > score) { score = v; best = m; } }
  return best;
}

export const ayo = {
  id: "ayo", name: "Ayo", mark: "AY", skill: "strategy", maxLevel: 5, live: "turns",
  blurb: "The Yoruba strategy board game (Ayo Olopon): against Simrah at five levels, two people on one phone, or someone live.",
  /** mode: "ai" (default), "local" (two players, one phone) or "live" with ctx.live = { me, names, onMoves(fn), send(pit) }. */
  run(stage, { rng, level, done, mode = "ai", live = null }) {
    let s = start(), busy = false, ended = false, lastPit = -1, applied = 0;
    const me = mode === "live" ? live.me : 0;
    const names = mode === "live" ? live.names : mode === "local" ? ["Player 1", "Player 2"] : ["You", "Simrah"];
    const msg = h("p", { class: "bg-msg" });
    const board = h("div", { class: "ayo" });
    const timers = [];
    const pitBtn = (i) => {
      const can = !ended && !busy && s.turn === (mode === "local" ? s.turn : me) && legal(s).includes(i) && (mode !== "local" ? own(me, i) : true);
      return h("button", { type: "button", class: `ayo-pit${can ? " can" : ""}${i === lastPit ? " last" : ""}`, disabled: !can, "aria-label": `Pit with ${s.pits[i]} seeds`, onclick: () => play(i) },
        h("span", { class: "ayo-seeds" }, ...Array.from({ length: Math.min(s.pits[i], 12) }, () => h("i"))), h("b", null, String(s.pits[i])));
    };
    const draw = () => {
      const top = mode === "local" ? 1 : 1 - me, bottom = mode === "local" ? 0 : me;
      const row = (p, rev) => { const idx = [0, 1, 2, 3, 4, 5].map((k) => p * 6 + k); return h("div", { class: "ayo-row" }, ...(rev ? idx.reverse() : idx).map(pitBtn)); };
      board.replaceChildren(
        h("div", { class: "ayo-store top" }, h("small", null, names[top]), h("b", null, String(s.store[top]))),
        row(top, true), row(bottom, false),
        h("div", { class: "ayo-store" }, h("small", null, names[bottom]), h("b", null, String(s.store[bottom]))));
      const r = result(s);
      if (r) return finish(r);
      msg.textContent = mode === "local" ? `${names[s.turn]}'s turn` : s.turn === me ? "Your turn: tap a pit on your side (bottom)." : mode === "live" ? `Waiting for ${names[1 - me]}…` : "Simrah is thinking…";
    };
    const finish = (r) => {
      if (ended) return;
      ended = true;
      const iWon = r.winner === me, tie = r.winner === -1;
      msg.textContent = tie ? `A draw, ${r.store[0]}–${r.store[1]}.` : mode === "local" ? `${names[r.winner]} wins ${r.store[r.winner]}–${r.store[1 - r.winner]}.` : iWon ? `You win ${r.store[me]}–${r.store[1 - me]}.` : `${names[1 - me]} wins ${r.store[1 - me]}–${r.store[me]}.`;
      tone(iWon || mode === "local" ? "win" : "bad");
      live?.over?.();
      timers.push(setTimeout(() => done({ score: Math.max(0, r.store[me] * 10 + (iWon ? 200 : 0) + (mode === "ai" ? level * 50 : 0)), points: mode === "local" ? 30 : tie ? 50 : iWon ? Math.min(100, 60 + level * 8) : Math.max(10, r.store[me] * 2), summary: msg.textContent }), 1200));
    };
    const apply = (i) => { lastPit = i; s = sow(s, i); tone("tap"); draw(); };
    const aiTurn = () => { if (ended || result(s) || s.turn === me) return; busy = true; draw(); timers.push(setTimeout(() => { busy = false; apply(bestMove(s, level, rng)); aiTurn(); }, 650)); };
    const play = async (i) => {
      if (busy || ended) return;
      if (mode === "live") {
        busy = true;
        const before = applied;
        try { await live.send(i % 6); busy = false; if (applied === before) { applied++; apply(i); } } catch (e) { busy = false; msg.textContent = e.message; draw(); }
        return;
      }
      apply(i);
      if (mode === "ai") aiTurn();
    };
    if (mode === "live") live.onMoves((moves) => {
      while (applied < moves.length && !ended) { const mover = s.turn; apply(mover * 6 + moves[applied]); applied++; }
    });
    draw();
    stage.replaceChildren(board, msg, mode === "ai" ? h("p", { class: "small muted center" }, `Simrah is playing at level ${level}.`) : null, rules());
    return () => timers.forEach(clearTimeout);
  },
};
function rules() {
  return h("details", { class: "card small ayo-rules" }, h("summary", null, icon("help"), " How to play Ayo"),
    h("ul", null,
      h("li", null, "Your pits are the bottom row. Tap one to pick up all its seeds and sow them one by one, anticlockwise (right along your row, then left along the top)."),
      h("li", null, "If your last seed lands in the other player's row and makes 2 or 3, you capture them, and the pits just before it with 2 or 3 as well."),
      h("li", null, "If the other player has no seeds, you must give them some if you can. A capture that would take every one of their seeds takes nothing."),
      h("li", null, "First to 25 seeds wins.")));
}
