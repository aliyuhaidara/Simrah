// v1.64 Word Grid on the screen: tap a letter on your rack, then a square on the board (tap a placed letter to take
// it back). The words you'd make and their score show as you go; Play when it's right.
import { h, icon, sheet } from "../ui.js";
import { tone } from "./engine.js";
import * as R from "./rules/wordgrid.js";
import { runTable } from "./table.js";

let placed = new Map(); // board square → rack position, this turn
let sel = -1, forMove = -1, order = null;
const PREM = { TW: "TW", DW: "DW", TL: "TL", DL: "DL" };

function draw(box, v) {
  const { s, me, names, can } = v;
  if (forMove !== s.moves) { placed = new Map(); sel = -1; forMove = s.moves; order = null; }
  const rack = s.racks[me];
  if (!order || order.length !== rack.length) order = rack.map((_, k) => k);
  const used = new Set(placed.values());
  const tiles = [...placed].map(([i, k]) => ({ i, l: rack[k] }));
  const chk = tiles.length ? R.check({ ...s, turn: me }, tiles) : null;
  const lastCells = new Set(s.last?.t === "place" ? s.last.cells : []);
  const redraw = () => draw(box, v);
  const tapSquare = (i) => {
    if (!can) return;
    if (placed.has(i)) { placed.delete(i); tone("tap"); return redraw(); }
    if (s.board[i]) return;
    const k = sel >= 0 && !used.has(sel) ? sel : order.find((x) => !used.has(x));
    if (k == null) return;
    placed.set(i, k); sel = -1; tone("tap"); redraw();
  };
  const grid = h("div", { class: "gx-wg-board", role: "grid", "aria-label": "Word Grid board" });
  for (let i = 0; i < R.SIZE * R.SIZE; i++) {
    const l = s.board[i] || (placed.has(i) ? rack[placed.get(i)] : "");
    const p = R.PREMIUM[i];
    grid.append(h("button", { type: "button", class: ["gx-wsq", p ? `p-${p}` : "", i === R.CENTRE ? "centre" : "", l ? "has" : "", placed.has(i) ? "new" : "", lastCells.has(i) ? "last" : ""].filter(Boolean).join(" "), "aria-label": l ? `${l}` : p ? `Empty, ${p}` : "Empty", onclick: () => tapSquare(i) },
      l ? [h("b", null, l), h("small", null, String(R.VALUES[l]))] : p ? h("span", null, i === R.CENTRE ? "★" : PREM[p]) : null));
  }
  const rackRow = h("div", { class: "gx-rack", role: "list", "aria-label": v.mode === "local" ? `${names[me]}'s letters` : "Your letters" },
    order.map((k) => h("button", { type: "button", role: "listitem", class: "gx-tile" + (used.has(k) ? " used" : "") + (sel === k ? " sel" : ""), disabled: used.has(k) || !can, onclick: () => { sel = sel === k ? -1 : k; redraw(); } }, h("b", null, rack[k]), h("small", null, String(R.VALUES[rack[k]])))));
  const say = !tiles.length ? (can ? "Tap a letter, then a square." : "") : chk.ok ? `${chk.words.map((w) => `${w.w} ${w.pts}`).join(" · ")}${chk.bingo ? " · all seven +40" : ""} = ${chk.score}` : chk.error;
  const l = s.last;
  const lastSay = !l ? "" : l.t === "place" ? `${names[l.p]} played ${l.words.map((w) => w.w).join(", ")} for ${l.score}${l.bingo ? " (all seven tiles)" : ""}.` : l.t === "swap" ? `${names[l.p]} swapped ${l.n} letter${l.n === 1 ? "" : "s"}.` : `${names[l.p]} passed.`;
  box.replaceChildren(
    h("div", { class: "gx-wg-scores" }, s.scores.map((sc, p) => h("div", { class: "gx-lp" + (R.turnOf(s) === p ? " turn" : "") }, h("b", null, names[p]), h("small", null, `${sc} points`))), h("div", { class: "gx-lp bag" }, h("b", null, String(s.bag.length)), h("small", null, "in the bag"))),
    grid,
    h("p", { class: "gx-last" + (chk && !chk.ok ? " bad" : chk?.ok ? " good" : "") }, say || lastSay),
    rackRow,
    h("div", { class: "gx-wg-actions" },
      h("button", { class: "btn", type: "button", disabled: !can || !chk?.ok, onclick: async () => { const ok = await v.play({ t: "place", tiles }); if (ok) { placed = new Map(); } } }, icon("check"), "Play"),
      h("button", { class: "btn soft", type: "button", disabled: !can || !placed.size, onclick: () => { placed = new Map(); redraw(); } }, icon("refresh"), "Recall"),
      h("button", { class: "btn soft", type: "button", disabled: !can, onclick: () => { order = [...order].sort(() => Math.random() - 0.5); redraw(); } }, "Shuffle"),
      h("button", { class: "btn ghost", type: "button", disabled: !can || s.bag.length < 7, onclick: () => swap(v, rack) }, "Swap"),
      h("button", { class: "btn ghost", type: "button", disabled: !can, onclick: () => { if (confirm("Pass this turn?")) v.play({ t: "pass" }); } }, "Pass")));
}
function swap(v, rack) {
  const pick = new Set();
  sheet("Swap letters", (close) => {
    const row = h("div", { class: "gx-rack" });
    const drawRow = () => row.replaceChildren(rack.map((l, k) => h("button", { type: "button", class: "gx-tile" + (pick.has(k) ? " sel" : ""), onclick: () => { pick.has(k) ? pick.delete(k) : pick.add(k); drawRow(); } }, h("b", null, l), h("small", null, String(R.VALUES[l])))));
    drawRow();
    return h("div", { class: "stack" }, h("p", { class: "muted", style: { margin: 0 } }, "Choose the letters to put back in the bag. You take the same number of new ones, and your turn ends."), row,
      h("button", { class: "btn block", type: "button", onclick: () => { if (!pick.size) return; close(true); v.play({ t: "swap", l: [...pick].map((k) => rack[k]) }); } }, "Swap them"));
  });
}

export const wordgrid = {
  id: "wordgrid", name: "Word Grid", mark: "WG", skill: "language", maxLevel: 5, table: true, players: [2, 4], hidden: true, hiddenWord: "letters",
  blurb: "A crossword tile game: build words across and down from seven letters, use the premium squares, and outscore Simrah or your colleagues.",
  rules: [
    "Place letters from your rack in one row or column to make a word that joins the words on the board. The first word covers the centre star.",
    "Every word your letters make, across and down, must be a real English word (a list of over 100,000).",
    "DL and TL double or triple a letter; DW and TW double or triple the whole word. Using all seven letters in one turn earns 40 more.",
    "You can swap letters (while the bag has seven or more) or pass instead of playing.",
    "The game ends when the bag is empty and someone uses their last letter, or when everyone passes twice in a row. Letters left on a rack are taken off.",
  ],
  draw,
  sound: (s) => tone(s.last?.t === "place" ? "ok" : "tap"),
  pace: () => 400,
  verdict: (s, r, names) => (r.winner === -1 ? `A tie on ${s.scores[0]} points.` : `${names[r.winner]} wins with ${r.scores[r.winner]} points.`),
  score: (s, r, mine) => Math.max(0, s.scores[mine] || 0),
  run(stage, ctx) { placed = new Map(); forMove = -1; return runTable(wordgrid, R, stage, ctx); },
};
