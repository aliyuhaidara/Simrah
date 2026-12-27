// The animated Haidar IT Solutions badge: the H from the logo with its three lines out, and Haidar repairing them until the
// whole badge lights up, in a fourteen second loop. v3.6 A page opens on the lit badge, and it stays lit for longer. He is his own caricature (man/); everything else is drawn here as shapes.
//   node tools/brand/make-badge.mjs OUT_DIR
//   haidar-live.svg, haidar-live-dark.svg     the moving badge, for white pages and for dark ones
//   haidar-still.svg, haidar-still-dark.svg   the same badge lit and at rest: documents, print, "reduce motion"
// The words are outlines (badge-words.json), so the badge needs no font. SVG's own animation is used, not CSS or scripts,
// so it also plays inside <img> and under a strict content policy. An app that can't play it shows the lit badge.
import { readFileSync, writeFileSync } from "node:fs";
import { begin, dot, DRIVER, el, g, grow, HAND, HANGS, line, man, MID, FEET, move, path, pose, reach, toward } from "./motion.mjs";
const T = 14, OPEN = 6.3, W = JSON.parse(readFileSync(new URL("./badge-words.json", import.meta.url), "utf8")), OUT = process.argv[2] || ".";

/* ---------- when things happen (seconds) ---------- */
const FIX = [1.75, 2.95, 4.05], FLOW = 4.1, ALL = 4.95, NAME = 5.05, SAY = 5.75, OFF = 13.2, STILL = 8.8;
const out = [[OFF, 1], [OFF + 0.08, 0.35, "lin"], [OFF + 0.18, 1, "lin"], [OFF + 0.28, 0.2, "lin"], [OFF + 0.36, 0.7, "lin"], [OFF + 0.5, 0, "lin"]];
/** Lit from `at` until the lights fail at OFF: with a stutter when a lamp is mended, gently for the rest. */
const lit = (at) => [[at, 0], [at + 0.06, 0.9, "lin"], [at + 0.12, 0.35, "lin"], [at + 0.25, 1], ...out], calm = (at, d) => [[at, 0], [at + d, 1], ...out];

/* ---------- the logo's own shapes, in the logo's own coordinates ---------- */
const NAME_D = "M15 650H57V708H148V650H190V807H148V744H57V807H15ZM296 650H333L420 807H372L315 701L258 807H210ZM441 650H483V807H441ZM521 650H611C656 650 690 684 690 728.5S656 807 611 807H521ZM562 685V772H606C630 772 646 754 646 728.5S630 685 606 685ZM766 650H803L886 807H838L827 786H772V759H812L784 706L730 807H682ZM900 650H1002C1040 650 1060 672 1060 702C1060 733 1042 751 1015 757L1058 807H1007L966 760H942V807H900ZM942 685V726H995C1010 726 1018 717 1018 705.5S1010 685 995 685Z";
const TRI = "M315 747L349 807H281Z", RULES = "M15 868H127V874H15ZM947 868H1059V874H947Z";
const LT = "M276 349V110Q276 103 282 99L421 15V216C350 243 298 288 276 349Z";
const LB = "M276 598V392C280 340 310 301 355 301C380 301 402 310 419 323V505Q419 513 412 517Z";
const RT = "M622 285V121Q622 95 645 81L754 15Q761 12 761 20V231C740 246 730 253 716 262C688 284 655 297 622 285Z";
const RB = "M622 432C670 436 715 415 763 375V497Q763 524 742 537L630 599Q622 602 622 594Z";
const RIB = "M278 372C292 312 340 236 443 235C510 235 565 268 622 293C675 318 712 296 766 254C805 222 838 192 862 171L876 184C850 207 800 257 745 308C700 349 645 392 585 390C520 387 440 300 355 301C318 302 292 326 278 372Z";
const RB2 = "M587 404C650 402 700 362 750 321C785 293 810 272 838 253L906 250V267L846 270C810 300 770 337 735 365C690 402 636 432 587 404Z";
const L3 = "M763 374L818 327L846 325V341L826 343L763 394Z";
const NODE = [[887, 160, 20.5, 19], [930, 257, 20.5, 19], [864.5, 330, 17.5, 17]];
const ring = ([x, y, r, w], c) => dot(x, y, r, "none", { stroke: c, "stroke-width": w });
const PATHS = ["M880 168C840 205 790 250 740 294", "M922 258H842C800 288 755 330 712 364", "M856 332H822L764 383"]; // the way the current runs, light to H

const THEMES = {
  "": { off: "#c2ccd6", off2: "#d3dae1", name: "#07365f", sub: "#3f474d", words: "#51606f", slogan: "#07365f", bar: ["#3b474f", "#26323a"], halo: "#19b8c9", haloMax: 0.2, tri: "#0a83a0", a: ["#1397dc", "#0a5a96", "#04244a"], b: ["#00808a", "#04587f", "#05325c"], d: ["#06cdb2", "#00aec3", "#0370a0", "#07507f", "#0893ad"], e: ["#063c6b", "#077a97"], f: ["#075a7f", "#0a7c98"] },
  "-dark": { off: "#2c4a63", off2: "#24405a", name: "#ffffff", sub: "#d5e0e8", words: "#b9cbd8", slogan: "#ffffff", bar: ["#a9bac6", "#7d92a2"], halo: "#2fd6e6", haloMax: 0.34, tri: "#1fb4cc", a: ["#35b1f2", "#1a7fc6", "#125a99"], b: ["#12b0b4", "#0f83ab", "#0f6292"], d: ["#1fe0c4", "#12c3d6", "#1592c8", "#1a84bd", "#22b6d0"], e: ["#1a78b4", "#1fa9c6"], f: ["#1a88b0", "#22a9c4"] },
};

/* ---------- the repair ---------- */
const CX = 1136, K = 0.405, FLOOR = 604, TOP = FLOOR - FEET * K, at = (x, y) => [(x - CX) / K + MID, (y - TOP) / K], LAMP = [[905, 171], [950, 263], [882, 338]], FROM = [[0.36, 0.93], [0.6, 0.8], [0.985, 0.17]];
const atLamp = (i, back = 0) => { const [vx, vy] = FROM[i]; return reach(...at(LAMP[i][0] + vx * back, LAMP[i][1] + vy * back), toward(-vx, -vy), 240); };
// the wrist turns the screwdriver while it is on a lamp
const wring = (i, p, a, b) => { const f = []; for (let t = a, k = 0; t < b - 0.05; t += 0.11, k++) f.push([t, { ...p, hand: p.hand + (k ? (k % 2 ? 5 : -5) : 0) }]); f.push([b, p]); return f; };
// then the screwdriver goes down, and the same hand comes up with its thumb raised
const SWAP = 4.62, BACK = OFF + 0.42, UP = pose(...at(998, 372), 104), low = pose(262, 1176, 2, "out"), side = (h) => pose(214, 1040, h, "out"), near = [[0.2, low], [0.85, atLamp(0, 14)], ...wring(0, atLamp(0), 0.98, FIX[0]), [1.95, atLamp(0, 16)], [2.25, atLamp(1, 14)], ...wring(1, atLamp(1), 2.36, FIX[1]), [3.12, atLamp(1, 16)], [3.42, atLamp(2, 14)], ...wring(2, atLamp(2), 3.52, FIX[2]), [4.2, atLamp(2, 18)], [SWAP - 0.16, side(50)], [SWAP, low, "in"], [SWAP + 0.17, side(80), "out"], [5.05, { ...UP, y: UP.y - 34 }, "out"], [5.25, UP], [OFF + 0.05, UP], [OFF + 0.24, side(80)], [BACK, low, "in"], [T, low]];
const first = [[0, 1], [SWAP - 0.02, 1], [SWAP + 0.02, 0, "lin"], [BACK - 0.02, 0], [BACK + 0.02, 1, "lin"], [T, 1]], then = first.map(([t, v, e]) => [t, 1 - v, e]), both = (i) => [g({ opacity: first }, HAND.grip()[i]), g({ opacity: then }, HAND.thumb([[SWAP, 0.4], [5.05, 1.12, "out"], [5.25, 1], [OFF, 1], [BACK, 0.4]])[i])];
const haidar = () => man({ near, held: { under: g({ opacity: first }, DRIVER.under) }, hand: [both(0), both(1)],
  look: [[0, 1], [4.3, 1], [4.75, 0], [OFF + 0.1, 0], [OFF + 0.4, 1]], mouth: [[0, "calm"], [4.4, "calm"], [4.75, "smile"], [OFF + 0.1, "smile"], [OFF + 0.35, "calm"]], brow: [[0.2, 0], [0.5, 6], [0.9, 0], [4.4, 0], [4.8, 7, "out"], [5.4, 3], [OFF, 3], [OFF + 0.3, 9], [T, 0]], blink: [0.45, 3, 6.4, 8.2, 11.4],
  nod: [[0.3, 0], [0.8, -2], [2, -2], [3.2, -6], [4.2, -6], [4.7, 0], [5.05, 5], [6.6, 4], [7.4, -1], [8.6, 1], [OFF + 0.35, -4], [T, 0]],
  sway: [[0, 0], [0.98, -1.8], [FIX[0], -1.8], [2.36, -0.8], [FIX[1], -0.8], [3.52, -1.3], [4.2, -1.1], [4.95, 0.8, "out"], [6.6, 0], [8, 0.6], [T, 0]],
  bob: [[0, [0, 0]], [4.5, [0, 0]], [4.7, [0, 10]], [4.98, [0, -8], "out"], [5.3, [0, 0], "in"], [T, [0, 0]]] });
// he stands in a pale blue window, as in his picture, so he reads on white pages and on dark ones
const W1 = "M990 604C938 604 922 480 958 404C980 356 972 300 994 236C1020 160 1070 112 1144 108C1226 104 1290 154 1302 246C1316 352 1310 480 1286 560C1278 588 1262 604 1236 604Z", W2 = "M990 604C930 604 932 486 966 412C992 360 962 304 988 230C1012 162 1078 120 1150 114C1222 108 1282 148 1298 236C1318 344 1304 472 1290 556C1284 590 1262 604 1236 604Z";
const WINDOW = [[0, W1], [T / 2, W2], [T, W1]], HOLD = "M700 -40H1330V560C1318 592 1290 604 1250 604H700Z";
function sparks(x, y, a, b) {
  let s = ""; for (let i = 0; i < 5; i++) { const q = i * 1.257 + a, f = [[0, 0]], p = [[0, [0, 0]]];
    for (let t = a + 0.1 + (i % 3) * 0.13; t < b - 0.2; t += 0.36) { f.push([t, 0, "lin"], [t + 0.03, 1, "lin"], [t + 0.22, 0, "lin"]); p.push([t, [0, 0], "lin"], [t + 0.22, [Math.cos(q) * 40, Math.sin(q) * 32 + 8], "out"], [t + 0.24, [0, 0], "lin"]); }
    s += move([x, y], g({ opacity: f }, move(p, dot(0, 0, i % 2 ? 4 : 5.5, i % 2 ? "#ffe9a8" : "#ffb01f")))); }
  return s;
}
// The whole badge, and the pieces of it: `plain` leaves the slogan to the page (when the company has written its own),
// `mark` is the repaired H with him beside it, `name` is the name alone.
const PARTS = { "": "0 0 1075 1090", plain: "0 0 1075 984", mark: "30 0 1036 626", name: "10 716 1055 254" };
function badge(theme, part = "") {
  const c = THEMES[theme], grad = (id, x1, y1, x2, y2, ...st) => el("linearGradient", { id, gradientUnits: "userSpaceOnUse", x1, y1, x2, y2 }, st.map(([offset, k]) => el("stop", { offset, "stop-color": k })));
  const glow = (id, col) => el("radialGradient", { id }, [[0, 1], [0.45, 0.38], [1, 0]].map(([offset, o]) => el("stop", { offset, "stop-color": col, "stop-opacity": o })));
  const sweep = (id, x0, w0, x1, w1, y, height, t, d) => { const f = (a, b) => [[t, a], [t + d, b], [OFF + 0.6, b], [OFF + 0.62, a, "lin"]]; return el("clipPath", { id }, el("rect", { x: f(x0, x1), y, width: f(w0, w1), height })); };
  const defs = el("defs", {}, grad("a", 421, 15, 276, 349, [0, c.a[0]], [0.45, c.a[1]], [1, c.a[2]]), grad("b", 300, 320, 419, 560, [0, c.b[0]], [0.5, c.b[1]], [1, c.b[2]]), grad("c", 640, 15, 760, 290, [0, c.bar[0]], [1, c.bar[1]]),
    grad("d", 285, 330, 890, 230, [0, c.d[0]], [0.22, c.d[1]], [0.5, c.d[2]], [0.68, c.d[3]], [1, c.d[4]]), grad("e", 587, 410, 906, 255, [0, c.e[0]], [1, c.e[1]]), grad("f", 763, 390, 846, 330, [0, c.f[0]], [1, c.f[1]]), glow("h", c.halo), glow("w", "#ffd45e"), grad("q", 960, 110, 1300, 600, [0, "#eaf2ff"], [1, "#a9c7f7"]), el("clipPath", { id: "z" }, path(HOLD, "#000")),
    sweep("r", 1000, 0, 270, 730, 0, 620, FLOW, 0.8), sweep("s", 537, 0, 0, 1075, 640, 260, NAME, 0.65), sweep("t", 537, 0, 0, 1075, 960, 160, SAY, 0.55));
  const on = (frames, ...kids) => g({ opacity: frames }, ...kids), clip = (id, ...kids) => g({ "clip-path": `url(#${id})` }, ...kids);
  const scene = [path(LT + LB + RT + RB + RIB + RB2 + L3, c.off), NODE.map((q) => ring(q, c.off)),
    NODE.map(([x, y, r], i) => on(lit(FIX[i]), move([x, y], grow([[FIX[i], 0.5], [FIX[i] + 0.2, 1.5, "out"], [FIX[i] + 0.5, 1], [ALL, 1], [ALL + 0.2, 1.7, "out"], [ALL + 0.7, 1.05], [6.6, 1.25], [7.4, 1.05], [8.2, 1.25], [9, 1.05]], dot(0, 0, r * 3.3, "url(#w)"))))),
    // the lines beyond the H come on one by one, as each lamp is mended
    on(lit(FIX[0]), path("M766 254C805 222 838 192 862 171L876 184C850 207 800 257 768 287Z", "url(#d)"), ring(NODE[0], c.d[4])), on(lit(FIX[1]), path("M766 308C790 289 810 272 838 253L906 250V267L846 270C815 296 790 318 768 337Z", "url(#e)"), ring(NODE[1], c.e[1])), on(lit(FIX[2]), path(L3, "url(#f)"), ring(NODE[2], c.f[1])),
    // then the current runs back through the ribbon and into the H
    on(calm(FLOW, 0.02), clip("r", path(RIB, "url(#d)"), path(RB2, "url(#e)"), path(L3, "url(#f)"))), on(calm(FLOW + 0.25, 0.35), path(RT + RB, "url(#c)")), on(calm(FLOW + 0.6, 0.35), path(LT, "url(#a)"), path(LB, "url(#b)")),
    PATHS.map((d, i) => { const L = 230, runs = [[FIX[i] + 0.1, 0.55], [FLOW, 0.45], [6.2 + i * 0.12, 0.7], [7.8 + i * 0.12, 0.7], [10 + i * 0.12, 0.7], [11.8 + i * 0.12, 0.7]]; return line(d, "#fff6cf", 6, { opacity: 0.95, "stroke-dasharray": `26 ${L * 2}`, "stroke-dashoffset": [[0, L], ...runs.flatMap(([a, k]) => [[a, L, "lin"], [a + k, -L, "lin"], [a + k + 0.01, L, "lin"]])] }); }),
    NODE.map(([x, y, r], i) => on(lit(FIX[i]), dot(x, y, r * 0.58, "#fff3c4"))),
    el("path", { d: WINDOW, fill: "url(#q)" }), g({ "clip-path": "url(#z)" }, move([CX - MID * K, TOP], g({ transform: `scale(${K})` }, haidar()))), LAMP.map(([x, y], i) => sparks(x, y, [0.98, 2.36, 3.52][i], FIX[i]))];
  const m = c.haloMax, big = (d) => ({ transform: `scale(${d})` }), px = (1075 - W.powered.w * 1.32) / 2, sx = (1075 - W.slogan.w * 1.16) / 2, odd = { "fill-rule": "evenodd" };
  return [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${PARTS[part]}" width="${PARTS[part].split(" ")[2]}" height="${PARTS[part].split(" ")[3]}" role="img" aria-label="Powered by Haidar IT Solutions${part ? "" : ". Solve it right. Live it well."}"><title>Powered by Haidar IT Solutions</title>`, defs,
    part === "name" ? "" : [el("ellipse", { cx: 537, cy: 330, rx: 560, ry: 330, fill: "url(#h)", opacity: [[FLOW, 0], [ALL, m * 0.6], [ALL + 0.18, Math.min(1, m * 2.4), "out"], [ALL + 0.9, m], [7, m * 1.35], [8.2, m], [OFF, m], [OFF + 0.12, 0, "lin"]] }),
    el("circle", { cx: 520, cy: 307, r: [[ALL, 60], [ALL + 0.75, 500, "out"], [ALL + 0.76, 60, "lin"]], fill: "none", stroke: c.halo, "stroke-width": 10, opacity: [[ALL, 0], [ALL + 0.05, 0.55, "lin"], [ALL + 0.7, 0, "lin"]] }),
    move([-238, 6], scene)],
    part === "mark" ? "" : [part === "name" ? "" : [move([px, 694], g(big(1.32), path(W.powered.d, c.off), on(calm(ALL - 0.05, 0.3), path(W.powered.d, c.words))))],
    move([0, 72], path(NAME_D, c.off, odd), path(TRI + RULES + W.sub, c.off, odd), on(calm(NAME - 0.05, 0.05), clip("s", path(NAME_D, c.name, odd), path(TRI + RULES, c.tri), path(W.sub, c.sub, odd))))],
    part ? "" : [move([sx, 1062], g(big(1.16), path(W.slogan.d, c.off))), on(calm(SAY - 0.05, 0.05), clip("t", move([sx, 1062], g(big(1.16), path(W.slogan.d, c.slogan)))))], "</svg>"].flat(9).join("");
}
const save = (file, live, theme, part) => { begin(T, STILL, live, OPEN); const s = badge(theme, part); writeFileSync(`${OUT}/${file}.svg`, s); console.log(file, (s.length / 1024).toFixed(1) + " KB"); };
for (const theme of Object.keys(THEMES)) {
  for (const part of ["", "plain"]) for (const live of [true, false]) save(`haidar${part && "-" + part}${live ? "" : "-still"}${theme}`, live, theme, part);
  for (const part of ["mark", "name"]) save(`haidar-${part}${theme}`, false, theme, part);
}
