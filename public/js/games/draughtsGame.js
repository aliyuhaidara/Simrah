// v1.64 Draughts on the screen (10 × 10, international rules): tap a piece, then where it should end its move.
// Captures are compulsory and must take the most pieces, so only those moves are offered.
import { h } from "../ui.js";
import { tone } from "./engine.js";
import * as R from "./rules/draughts.js";
import { runTable } from "./table.js";

let picked = -1;
function draw(box, v) {
  const { s, me, names, can } = v;
  const flip = v.mode === "local" ? s.turn === "b" : me === 1;
  const moves = can ? R.legal(s) : [];
  if (!moves.some((m) => m.path[0] === picked)) picked = -1;
  if (picked < 0 && moves.length && new Set(moves.map((m) => m.path[0])).size === 1) picked = moves[0].path[0];
  const ends = new Map(moves.filter((m) => m.path[0] === picked).map((m) => [m.path[m.path.length - 1], m]));
  const lastPath = new Set(s.last?.path || []);
  const tap = (i) => {
    if (!can) return;
    if (ends.has(i)) { const m = ends.get(i); picked = -1; return v.play({ path: m.path }); }
    picked = moves.some((m) => m.path[0] === i) ? i : -1;
    draw(box, v);
  };
  const grid = h("div", { class: "gx-dr-board", role: "grid", "aria-label": "Draughts board" });
  for (let k = 0; k < 100; k++) {
    const i = flip ? 99 - k : k, x = s.b[i], dark = R.dark(i);
    grid.append(h("button", { type: "button", class: ["gx-dsq", dark ? "dark" : "light", i === picked ? "picked" : "", ends.has(i) ? "dot" : "", lastPath.has(i) ? "last" : "", can && moves.some((m) => m.path[0] === i) ? "can" : ""].filter(Boolean).join(" "), disabled: !dark, "aria-label": x ? `${x.toLowerCase() === "w" ? "White" : "Black"}${x === "W" || x === "B" ? " king" : ""}` : "Empty", onclick: () => tap(i) },
      x ? h("span", { class: `gx-disc ${x.toLowerCase() === "w" ? "w" : "b"}${x === "W" || x === "B" ? " king" : ""}` }) : null));
  }
  const caps = moves.length && moves[0].cap.length;
  const bar = (p) => h("div", { class: "gx-chess-bar" + (R.turnOf(s) === p ? " turn" : "") }, h("i", { class: `gx-disc mini ${p === 0 ? "w" : "b"}` }), h("b", null, names[p]), h("small", null, `${R.count(s, p === 0 ? "w" : "b")} pieces`));
  box.replaceChildren(bar(flip ? 0 : 1), grid, bar(flip ? 1 : 0), caps ? h("p", { class: "gx-last" }, `You must capture: ${caps} piece${caps === 1 ? "" : "s"} this move.`) : null);
}

export const draughts = {
  id: "draughts", name: "Draughts", mark: "DR", skill: "strategy", maxLevel: 5, table: true, players: [2, 2],
  blurb: "International draughts on a 10 × 10 board: compulsory captures, the longest capture first, and flying kings.",
  rules: [
    "Men move one square diagonally forward and capture by jumping, forwards or backwards. You can capture several pieces in one move.",
    "Capturing is compulsory, and you must take the most pieces possible. The app only lets you make those moves.",
    "A man that ends its move on the far row becomes a king. Kings move and capture along a whole diagonal.",
    "Take every piece, or leave the other player with no move, to win.",
  ],
  draw,
  sound: (s) => tone(s.last?.cap?.length ? "ok" : "tap"),
  pace: () => 450,
  verdict: (s, r, names) => (r.winner === -1 ? `A draw (${r.why}).` : `${names[r.winner]} wins: ${r.why || "the other side resigned"}.`),
  score: (s, r, mine) => R.count(s, mine === 0 ? "w" : "b") * 10,
  run(stage, ctx) { picked = -1; return runTable(draughts, R, stage, ctx); },
};
