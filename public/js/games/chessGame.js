// v1.64 Chess on the screen: tap a piece to see where it can go, tap a square to move. The board turns round for
// the player with black; the last move, check and the moves so far are shown.
import { h, sheet } from "../ui.js";
import { tone } from "./engine.js";
import { chessPiece } from "./art.js";
import * as R from "./rules/chess.js";
import { runTable } from "./table.js";

let picked = -1; // the square of the piece the player has picked up (one game at a time)
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9 };

function captured(s) {
  const start = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const out = { w: [], b: [] };
  for (const k of Object.keys(start)) {
    const W = s.b.filter((x) => x === k.toUpperCase()).length, B = s.b.filter((x) => x === k).length;
    for (let i = W; i < start[k]; i++) out.b.push(k.toUpperCase()); // white pieces black has taken
    for (let i = B; i < start[k]; i++) out.w.push(k);
  }
  return out;
}

function draw(box, v) {
  const { s, me, names, can } = v;
  const flip = v.mode === "local" ? s.turn === "b" : me === 1;
  const moves = can ? R.legal(s) : [];
  if (!can || !moves.some((m) => m.f === picked)) picked = can ? picked : -1;
  const targets = new Map(moves.filter((m) => m.f === picked).map((m) => [m.t, m]));
  const check = R.inCheck(s) ? s.b.indexOf(s.turn === "w" ? "K" : "k") : -1;
  const tap = (i) => {
    if (!can) return;
    if (targets.has(i)) {
      const opts = moves.filter((m) => m.f === picked && m.t === i);
      const go = (m) => { picked = -1; v.play({ f: m.f, t: m.t, ...(m.p ? { p: m.p } : {}) }); };
      if (opts.length > 1) return sheet("Promote to", (close) => h("div", { class: "gx-ask" }, ["q", "r", "b", "n"].map((p) => h("button", { type: "button", class: "gx-ask-b", onclick: () => { close(true); go(opts.find((m) => m.p === p)); } }, chessPiece(s.turn === "w" ? p.toUpperCase() : p), { q: "Queen", r: "Rook", b: "Bishop", n: "Knight" }[p]))));
      return go(opts[0]);
    }
    picked = moves.some((m) => m.f === i) ? (picked === i ? -1 : i) : -1;
    draw(box, v);
  };
  const grid = h("div", { class: "gx-chess-board", role: "grid", "aria-label": "Chess board" });
  for (let k = 0; k < 64; k++) {
    const i = flip ? 63 - k : k, r = i >> 3, c = i & 7, x = s.b[i];
    const cls = ["gx-sq", (r + c) % 2 ? "dark" : "light", i === picked ? "picked" : "", targets.has(i) ? (x ? "hit" : "dot") : "", s.last && (i === s.last.f || i === s.last.t) ? "last" : "", i === check ? "check" : ""].filter(Boolean).join(" ");
    grid.append(h("button", { type: "button", class: cls, "aria-label": `${R.sqName(i)}${x ? ` ${x}` : ""}`, onclick: () => tap(i) },
      x ? chessPiece(x) : null,
      (flip ? c === 7 : c === 0) ? h("span", { class: "gx-rank" }, String(8 - r)) : null,
      (flip ? r === 0 : r === 7) ? h("span", { class: "gx-file" }, "abcdefgh"[c]) : null));
  }
  const cap = captured(s);
  const adv = cap.b.reduce((n, x) => n + VAL[x.toLowerCase()], 0) - cap.w.reduce((n, x) => n + VAL[x], 0);
  const top = flip ? 0 : 1, bottom = flip ? 1 : 0; // 0 white, 1 black
  const bar = (p) => h("div", { class: "gx-chess-bar" + (R.turnOf(s) === p ? " turn" : "") }, h("b", null, names[p]), h("span", { class: "gx-caps" }, (p === 0 ? cap.b : cap.w).map((x) => chessPiece(x))), (p === 0 ? adv : -adv) > 0 ? h("small", null, `+${p === 0 ? adv : -adv}`) : null);
  const list = [];
  let n = 0;
  for (const m of s.log || []) list.push(m);
  box.replaceChildren(bar(top), grid, bar(bottom),
    list.length ? h("p", { class: "gx-moves" }, list.map((x, k) => (k % 2 ? `${x} ` : `${(n = k / 2 + 1)}. ${x} `)).join("")) : null);
}

export const chess = {
  id: "chess", name: "Chess", mark: "CH", skill: "strategy", maxLevel: 5, table: true, players: [2, 2],
  blurb: "The full game: castling, en passant and promotion, against Simrah at five strengths, on one phone or live.",
  rules: [
    "Tap one of your pieces to see where it can go (dots), then tap the square. Captures are ringed.",
    "Checkmate wins. Stalemate, threefold repetition, fifty moves without a capture or pawn move, and too little material to mate are draws.",
    "A pawn that reaches the far side becomes a queen, rook, bishop or knight: you choose.",
  ],
  draw,
  sound: (s) => tone(s.last?.check ? "bad" : s.last?.capture ? "ok" : "tap"),
  pace: () => 350,
  verdict: (s, r, names) => (r.winner === -1 ? `Draw by ${r.why}.` : r.resigned ? `${names[r.winner]} wins: the other side resigned.` : `Checkmate. ${names[r.winner]} wins.`),
  score: (s) => Math.max(0, 200 - s.moves),
  run(stage, ctx) {
    picked = -1;
    // keep the move list (in the usual notation) as the game goes
    const R2 = { ...R, apply: (s, m) => { const n = R.apply(s, m); n.log = [...(s.log || []), n.last.san]; return n; } };
    return runTable(chess, R2, stage, ctx);
  },
};
