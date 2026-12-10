// v1.64 Whot on the screen: the other players' cards face down at the top, the market and the pile in the middle,
// your hand at the bottom (the cards you can play are lifted). A Whot card asks which shape you want.
import { h, sheet } from "../ui.js";
import { tone } from "./engine.js";
import { whotBack, whotCard, shapePath, svg } from "./art.js";
import * as R from "./rules/whot.js";
import { runTable } from "./table.js";

const SHAPE_NAMES = { circle: "Circle", triangle: "Triangle", cross: "Cross", square: "Square", star: "Star" };
const shapeIcon = (shape) => { const s = svg("svg", { viewBox: "0 0 24 24", class: "gx-shape", "aria-hidden": "true" }); const p = shapePath(shape, 12, 12, 8); p.setAttribute("fill", "currentColor"); s.append(p); return s; };
const lastText = (s, names) => {
  const l = s.last;
  if (!l) return "";
  const who = names[l.p];
  if (l.t === "draw") return `${who} went to market.`;
  if (l.t === "take") return `${who} picked ${s0Count(l)} from the market.`;
  const c = R.card(l.c);
  if (c.shape === "whot") return `${who} played Whot and asked for ${SHAPE_NAMES[l.ask]}.`;
  const sp = R.SPECIAL[c.n];
  return `${who} played ${c.n} ${SHAPE_NAMES[c.shape]}${sp ? `: ${sp}` : ""}.`;
};
const s0Count = (l) => l.count || "their";

function draw(box, v) {
  const { s, me, names, can } = v;
  const turn = R.turnOf(s);
  const opps = Array.from({ length: s.n }, (_, k) => (me + k) % s.n).slice(1);
  const top = R.card(s.pile[s.pile.length - 1]);
  const moves = can ? R.legal(s) : [];
  const playable = new Set(moves.filter((m) => m.t === "play").map((m) => m.c));
  const choose = (id) => {
    const c = R.card(id);
    if (c.shape !== "whot") return v.play({ t: "play", c: id });
    sheet("Ask for a shape", (close) => h("div", { class: "gx-ask" }, R.SHAPES.map((sh) => h("button", { type: "button", class: "gx-ask-b", onclick: () => { close(true); v.play({ t: "play", c: id, ask: sh }); } }, shapeIcon(sh), SHAPE_NAMES[sh]))));
  };
  const market = h("button", { type: "button", class: "gx-market" + (can ? " can" : ""), disabled: !can, "aria-label": s.pending ? `Pick ${s.pending.count} from the market` : "Go to market", onclick: () => v.play(s.pending ? { t: "take" } : { t: "draw" }) },
    whotBack(), h("span", null, s.pending ? `Pick ${s.pending.count}` : "Market"), h("small", null, `${s.market.length} left`));
  box.replaceChildren(
    h("div", { class: "gx-opps" }, opps.map((p) => h("div", { class: "gx-opp" + (turn === p ? " turn" : "") },
      h("div", { class: "gx-fan" }, Array.from({ length: Math.min(8, s.hands[p].length) }, () => whotBack({ small: true }))),
      h("b", null, names[p]), h("small", null, `${s.hands[p].length} card${s.hands[p].length === 1 ? "" : "s"}${s.hands[p].length === 1 ? " · last card" : ""}`)))),
    h("div", { class: "gx-felt" },
      market,
      h("div", { class: "gx-pile" }, whotCard(top), s.need ? h("span", { class: "gx-need" }, shapeIcon(s.need), `${SHAPE_NAMES[s.need]} wanted`) : null, s.pending ? h("span", { class: "gx-need hot" }, `Pick ${s.pending.count} (or pass it on with a ${s.pending.n})`) : null)),
    h("p", { class: "gx-last" }, lastText(s, names)),
    h("div", { class: "gx-me" + (turn === me ? " turn" : "") },
      h("div", { class: "gx-me-head" }, h("b", null, v.mode === "local" ? names[me] : "Your cards"), h("small", null, `${s.hands[me].length} card${s.hands[me].length === 1 ? "" : "s"}`)),
      h("div", { class: "gx-hand", role: "list" }, [...s.hands[me]].sort((a, b) => R.card(a).shape.localeCompare(R.card(b).shape) || R.card(a).n - R.card(b).n).map((id) =>
        h("button", { type: "button", role: "listitem", class: "gx-hcard" + (playable.has(id) ? " can" : ""), disabled: !playable.has(id), onclick: () => choose(id) }, whotCard(R.card(id)))))));
}

export const whot = {
  id: "whot", name: "Whot", mark: "WH", skill: "strategy", maxLevel: 5, table: true, players: [2, 4], hidden: true, hiddenWord: "cards",
  blurb: "The Nigerian card game: match the shape or the number, use Hold on, Pick two, Suspension and General market well, and finish your cards first.",
  rules: [
    "Play a card with the same shape or the same number as the card on the pile. If you can't, or don't want to, go to market and take one.",
    "1 Hold on: play again. 8 Suspension: the next player misses a turn.",
    "2 Pick two and 5 Pick three: the next player picks, unless they pass it on with the same number (the picks add up).",
    "14 General market: everyone else takes a card from the market, then you play again.",
    "20 Whot goes on anything and asks for a shape; the next player must play that shape or another Whot.",
    "Finish your cards first to win. If the market runs out for good, the lowest total in hand wins (stars count double).",
  ],
  draw,
  sound: (s) => tone(s.last?.t === "play" ? "tap" : "ok"),
  pace: () => 900,
  score: (s, r, mine) => Math.max(0, 120 - (r.values?.[mine] || 0) * 2),
  verdict: (s, r, names, me) => (r.winner === -1 ? `A draw on points (${r.values.join(" · ")}).` : r.by === "count" ? `The market ran out. ${names[r.winner]} wins with the lowest cards (${r.values[r.winner]}).` : names[r.winner] === "You" ? "Check up! You finished your cards first." : `${names[r.winner]} finished first.`),
  run(stage, ctx) { return runTable(whot, R, stage, ctx); },
};
