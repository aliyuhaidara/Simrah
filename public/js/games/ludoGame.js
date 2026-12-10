// v1.64 Ludo on the screen: the board drawn as SVG (four yards, the track, the home columns and the centre), the
// tokens, and the die. Roll, then tap a lifted token to move it.
import { h, icon } from "../ui.js";
import { tone } from "./engine.js";
import { svg } from "./art.js";
import * as R from "./rules/ludo.js";
import { runTable } from "./table.js";

const FILL = ["#dc2626", "#16a34a", "#eab308", "#2563eb"];
const SOFT = ["#fecaca", "#bbf7d0", "#fef08a", "#bfdbfe"];
const NAME = ["Red", "Green", "Yellow", "Blue"];
// The track, square by square, as (row, column) on a 15 × 15 board, starting at red's start square and going round.
const PATH = [];
const run = (r, c, dr, dc, k) => { for (let i = 0; i < k; i++) PATH.push([r + dr * i, c + dc * i]); };
run(6, 1, 0, 1, 5); run(5, 6, -1, 0, 6); PATH.push([0, 7], [0, 8]); run(1, 8, 1, 0, 5); run(6, 9, 0, 1, 6); PATH.push([7, 14], [8, 14]);
run(8, 13, 0, -1, 5); run(9, 8, 1, 0, 6); PATH.push([14, 7], [14, 6]); run(13, 6, -1, 0, 5); run(8, 5, 0, -1, 6); PATH.push([7, 0], [6, 0]);
const HOMECOL = [[1, 0, 0, 1], [0, 1, 1, 0], [1, 0, 0, -1], [0, 1, -1, 0]].map(([, , dr, dc], c) => { const st = [[7, 1], [1, 7], [7, 13], [13, 7]][c]; return Array.from({ length: 5 }, (_, i) => [st[0] + dr * i, st[1] + dc * i]); });
const YARD = [[0, 0], [0, 9], [9, 9], [9, 0]];
const CENTRE = [[7, 6.2], [6.2, 7], [7, 7.8], [7.8, 7]];
const px = ([r, c]) => [c * 10 + 5, r * 10 + 5];

function where(s, p, k) {
  const seat = s.seats[p], t = s.tokens[p][k];
  if (t < 0) { const [yr, yc] = YARD[seat]; return [yc * 10 + 20 + (k % 2) * 20, yr * 10 + 20 + Math.floor(k / 2) * 20]; }
  if (t <= 50) return px(PATH[(R.START[seat] + t) % R.TRACK]);
  if (t < R.HOME) return px(HOMECOL[seat][t - 51]);
  return px(CENTRE[seat]);
}
const pips = { 1: [[2, 2]], 2: [[1, 1], [3, 3]], 3: [[1, 1], [2, 2], [3, 3]], 4: [[1, 1], [3, 1], [1, 3], [3, 3]], 5: [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3]], 6: [[1, 1], [3, 1], [1, 2], [3, 2], [1, 3], [3, 3]] };
function die(d, { rolling = false } = {}) {
  const s = svg("svg", { viewBox: "0 0 40 40", class: "gx-die" + (rolling ? " roll" : ""), role: "img", "aria-label": d ? `Rolled ${d}` : "Die" });
  s.append(svg("rect", { x: 2, y: 2, width: 36, height: 36, rx: 8, fill: "#fff", stroke: "#cbd5e1", "stroke-width": 1.5 }));
  for (const [x, y] of pips[d] || []) s.append(svg("circle", { cx: x * 9 + 2, cy: y * 9 + 2, r: 3.4, fill: "#0f172a" }));
  return s;
}

function board(s, v, movable, onToken) {
  const b = svg("svg", { viewBox: "0 0 150 150", class: "gx-ludo-board", role: "img", "aria-label": "Ludo board" });
  b.append(svg("rect", { width: 150, height: 150, rx: 6, fill: "#f8fafc" }));
  YARD.forEach(([r, c], seat) => {
    b.append(svg("rect", { x: c * 10, y: r * 10, width: 60, height: 60, fill: FILL[seat] }), svg("rect", { x: c * 10 + 8, y: r * 10 + 8, width: 44, height: 44, rx: 6, fill: "#fff" }));
    for (let k = 0; k < 4; k++) b.append(svg("circle", { cx: c * 10 + 20 + (k % 2) * 20, cy: r * 10 + 20 + Math.floor(k / 2) * 20, r: 6.5, fill: SOFT[seat], stroke: FILL[seat], "stroke-width": 1 }));
  });
  PATH.forEach((rc, i) => {
    const [x, y] = px(rc);
    const startOf = R.START.indexOf(i);
    b.append(svg("rect", { x: x - 5, y: y - 5, width: 10, height: 10, fill: startOf >= 0 ? FILL[startOf] : "#fff", stroke: "#cbd5e1", "stroke-width": 0.5 }));
    if (R.SAFE.has(i) && startOf < 0) b.append(svg("path", { d: `M${x} ${y - 3.6}l1.1 2.4 2.6.3-1.9 1.8.5 2.6-2.3-1.3-2.3 1.3.5-2.6-1.9-1.8 2.6-.3z`, fill: "#94a3b8" }));
  });
  HOMECOL.forEach((cells, seat) => cells.forEach((rc) => { const [x, y] = px(rc); b.append(svg("rect", { x: x - 5, y: y - 5, width: 10, height: 10, fill: FILL[seat], stroke: "#fff", "stroke-width": 0.5 })); }));
  // The centre: four triangles pointing home.
  const c = [[60, 60], [90, 60], [90, 90], [60, 90]];
  [[0, 3], [0, 1], [1, 2], [2, 3]].forEach(([a, z], k) => b.append(svg("path", { d: `M${c[a][0]} ${c[a][1]}L75 75L${c[z][0]} ${c[z][1]}Z`, fill: FILL[[0, 1, 2, 3][k === 0 ? 0 : k === 1 ? 1 : k === 2 ? 2 : 3]] })));
  // Tokens, slightly apart where several share a square.
  const seen = {};
  for (let p = 0; p < s.n; p++) for (let k = 0; k < 4; k++) {
    let [x, y] = where(s, p, k);
    const key = `${x},${y}`, n = (seen[key] = (seen[key] || 0) + 1) - 1;
    if (s.tokens[p][k] >= 0) { x += [0, 2.5, -2.5, 0][n % 4]; y += [0, 2.5, 2.5, -2.5][n % 4]; }
    const seat = s.seats[p], can = movable.has(`${p}:${k}`);
    const g = svg("g", { class: "gx-token" + (can ? " can" : ""), ...(can ? { role: "button", tabindex: 0, "aria-label": `Move ${NAME[seat]} token ${k + 1}` } : {}) });
    g.append(svg("circle", { cx: x, cy: y + 0.8, r: 4.4, fill: "rgba(0,0,0,.25)" }), svg("circle", { cx: x, cy: y, r: 4.2, fill: FILL[seat], stroke: "#fff", "stroke-width": 1.3 }), svg("circle", { cx: x - 1.2, cy: y - 1.2, r: 1.2, fill: "rgba(255,255,255,.55)" }));
    if (can) { g.addEventListener("click", () => onToken(k)); g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") onToken(k); }); }
    b.append(g);
  }
  return b;
}

function draw(box, v) {
  const { s, names, can } = v;
  const turn = R.turnOf(s);
  const moves = can ? R.legal(s) : [];
  const movable = new Set(moves.filter((m) => m.t === "move").map((m) => `${turn}:${m.k}`));
  const rollBtn = can && s.dice == null ? h("button", { type: "button", class: "btn big gx-roll", onclick: () => v.play({ t: "roll" }) }, icon("refresh"), "Roll the die") : null;
  const l = s.last;
  const said = !l ? "" : l.t === "roll" ? `${names[l.p]} rolled ${l.d}${l.lost ? ": three 6s, the turn is lost" : l.none ? ": no token can move" : ""}.` : `${names[l.p]} moved ${l.d}${l.caught?.length ? ` and sent ${l.caught.map(([q]) => names[q]).join(" and ")} home` : ""}${l.to === R.HOME ? ": a token is home" : ""}.`;
  box.replaceChildren(
    h("div", { class: "gx-ludo-players" }, Array.from({ length: s.n }, (_, p) => h("div", { class: "gx-lp" + (turn === p ? " turn" : ""), style: { "--c": FILL[s.seats[p]] } }, h("i"), h("b", null, names[p]), h("small", null, `${s.tokens[p].filter((t) => t === R.HOME).length} of 4 home`)))),
    board(s, v, movable, (k) => v.play({ t: "move", k })),
    h("div", { class: "gx-ludo-foot" }, die(s.dice ?? l?.d), h("p", { class: "gx-last" }, said), rollBtn,
      can && s.dice != null ? h("small", { class: "muted" }, "Tap a lifted token.") : null));
}

export const ludo = {
  id: "ludo", name: "Ludo", mark: "LU", skill: "strategy", maxLevel: 5, table: true, players: [2, 4],
  blurb: "Race your four tokens home. Roll a 6 to come out, capture to send others back, and know when to stay safe.",
  rules: [
    "Roll a 6 to bring a token out of your yard. A 6 also gives you another roll; three 6s in a row lose the turn.",
    "Move one token by the number rolled. Landing on another player's token sends it back to their yard, except on a start square or a star.",
    "Capturing a token or bringing one home gives you another roll.",
    "After going round, a token goes up your own coloured column and needs the exact number to reach the centre.",
    "The first player with all four tokens home wins.",
  ],
  draw,
  sound: (s) => tone(s.last?.caught?.length ? "win" : "tap"),
  pace: (s) => (s.dice == null ? 650 : 550),
  score: (s, r, mine) => (s.tokens[mine] || []).filter((t) => t === R.HOME).length * 30,
  run(stage, ctx) { return runTable(ludo, R, stage, ctx); },
};
