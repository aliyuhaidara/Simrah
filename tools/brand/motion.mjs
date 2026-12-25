// Drawing in motion for the Haidar IT Solutions badge and scenes: shapes whose values can be a list of moments, and the man.
// SVG's own animation only (no CSS, no scripts), so a picture also plays inside <img> and under a strict content policy.
// Every moving value also has a resting one, taken at the `still` second, for documents, print and "reduce motion".
export const n = (x) => String(Math.round(x * 100) / 100);
const EASE = { io: ".45 0 .25 1", out: ".15 .7 .3 1", in: ".6 0 .9 .4", lin: "0 0 1 1" };
const ctx = { T: 4, live: true, still: 0 };
/** T: the length of the loop in seconds. still: the second that the resting picture shows. */
export const begin = (T, still = 0, live = true) => Object.assign(ctx, { T, still, live });
export const loop = () => ctx.T;
const nums = (v) => (Array.isArray(v) ? v : typeof v === "number" ? [v] : null);
const str = (v) => (Array.isArray(v) ? v.map(n).join(" ") : typeof v === "number" ? n(v) : v);
const full = (frames) => { const f = [...frames].sort((a, b) => a[0] - b[0]); if (f[0][0] > 0) f.unshift([0, f[0][1]]); if (f.at(-1)[0] < ctx.T) f.push([ctx.T, f.at(-1)[1]]); return f; };
/** The value at the resting second. */
export function at(frames, t = ctx.still) {
  const f = full(frames); let i = f.findIndex((x) => x[0] >= t); if (i < 1) return f[0][1];
  const [t0, a] = f[i - 1], [t1, b] = f[i], k = t1 === t0 ? 1 : (t - t0) / (t1 - t0), A = nums(a), B = nums(b);
  if (!A || !B) return k < 0.5 ? a : b; const r = A.map((x, j) => x + (B[j] - x) * k); return Array.isArray(a) ? r : r[0];
}
function anim(attr, frames, type = "") {
  if (!ctx.live) return ""; const f = full(frames); if (f.every((x) => str(x[1]) === str(f[0][1]))) return "";
  return `<animate${type ? `Transform attributeName="transform" type="${type}"` : ` attributeName="${attr}"`} dur="${ctx.T}s" repeatCount="indefinite" calcMode="spline" values="${f.map((x) => str(x[1])).join(";")}" keyTimes="${f.map((x) => String(Math.round((x[0] / ctx.T) * 1e4) / 1e4)).join(";")}" keySplines="${f.slice(1).map((x) => EASE[x[2] || "io"]).join(";")}"/>`;
}
const isFrames = (v) => Array.isArray(v) && Array.isArray(v[0]);
/** el("rect", { x: 3, width: [[0, 10], [1, 40]] }, ...inside): a value may be a list of [second, value, ease]. */
export function el(tag, attrs = {}, ...kids) {
  let a = "", m = ""; for (const [k, v] of Object.entries(attrs)) { if (v === undefined || v === null) continue; if (isFrames(v)) { a += ` ${k}="${str(at(v))}"`; m += anim(k, v); } else a += ` ${k}="${str(v)}"`; }
  const inner = m + kids.flat(9).join(""); return inner ? `<${tag}${a}>${inner}</${tag}>` : `<${tag}${a}/>`;
}
export const g = (attrs, ...kids) => el("g", attrs, ...kids);
const tf = (type) => (v, ...kids) => { const f = isFrames(v) ? v : null; return `<g transform="${type}(${str(f ? at(f) : v)})">${f ? anim("", f, type) : ""}${kids.flat(9).join("")}</g>`; };
export const move = tf("translate"), spin = tf("rotate"), grow = tf("scale");
export const path = (d, fill, more = {}) => el("path", { d, fill, ...more });
export const line = (d, stroke, w, more = {}) => el("path", { d, fill: "none", stroke, "stroke-width": w, "stroke-linecap": "round", "stroke-linejoin": "round", ...more });
export const box = (x, y, width, height, rx, fill, more = {}) => el("rect", { x, y, width, height, rx, fill, ...more });
export const dot = (cx, cy, r, fill, more = {}) => el("circle", { cx, cy, r, fill, ...more });
/** A line that draws itself between two moments (len: at least its length). */
export const draws = (d, stroke, w, len, frames, more = {}) => line(d, stroke, w, { "stroke-dasharray": `${len} ${len}`, "stroke-dashoffset": frames.map(([t, k, e]) => [t, len * (1 - k), e]), ...more });
/** On between a and b, soft at both ends. */
export const show = (a, b, d = 0.25, max = 1) => [[a, 0], [a + d, max], [b - d, max], [b, 0]];
/** The same moments again every `every` seconds. */
export const again = (frames, every, times) => Array.from({ length: times }, (_, i) => frames.map(([t, v, e], j) => [t + i * every, v, i && !j ? "lin" : e])).flat();

/* ---------- the man ---------- */
export const C = { skin: "#9a6547", skin2: "#7b4c34", skinL: "#b37a59", hair: "#15161c", suit: "#5b7fc4", suit2: "#4668ab", suit3: "#37548f", white: "#f6f8fc", shade: "#d5dcea", navy: "#07365f", teal: "#0a8ca9", aqua: "#19b8c9", amber: "#ffb01f", amber2: "#c97f00", glow: "#fff3c4", steel: "#9fb0bd", steel2: "#7c8f9d" };
const L1 = 82, L2 = 78, deg = 180 / Math.PI, S = { near: { x: -60, y: 310 }, far: { x: 60, y: 310 } };
export const toward = (dx, dy) => Math.atan2(-dx, dy) * deg; // the angle of a hand that points along (dx, dy)
/** A pose: the hand at (x, y) from the man's middle and the ground at 600, pointing at `hand` degrees; elbow: low, high, in or out. */
export const pose = (x, y, hand = 0, elbow = "low") => ({ x, y, hand, elbow });
function solve(side, p) {
  const s = S[side], dx = p.x - s.x, dy = p.y - s.y, d = Math.min(L1 + L2 - 1, Math.max(14, Math.hypot(dx, dy))), th = Math.atan2(-dx, dy), a = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))));
  const out = side === "near" ? -1 : 1, score = { low: (q) => q.ey, high: (q) => -q.ey, out: (q) => q.ex * out, in: (q) => -q.ex * out }[p.elbow];
  const e = [th + a, th - a].map((q) => ({ q, ex: s.x - Math.sin(q) * L1, ey: s.y + Math.cos(q) * L1 })).sort((u, v) => score(v) - score(u))[0], k = d / Math.hypot(dx, dy);
  const f = Math.atan2(-(s.x + dx * k - e.ex), s.y + dy * k - e.ey); return [e.q * deg, (f - e.q) * deg, p.hand - f * deg];
}
function track(side, frames) { // three joints, each turning the short way round
  const list = frames.map(([t, p, e]) => [t, solve(side, p), e]);
  return [0, 1, 2].map((k) => { let last = null; return list.map(([t, a, e]) => { let v = a[k]; if (last === null) v = ((v + 540) % 360) - 180; else while (v - last > 180) v -= 360; while (last !== null && v - last < -180) v += 360; last = v; return [t, v, e]; }); });
}
const limb = (len, w0, w1) => path(`M${-w0} 0C${-w0} ${-w0 * 1.25} ${w0} ${-w0 * 1.25} ${w0} 0L${w1} ${len}C${w1} ${len + w1 * 1.1} ${-w1} ${len + w1 * 1.1} ${-w1} ${len}Z`, C.suit, { stroke: C.suit3, "stroke-width": 3 });
const fore = (watch) => [limb(L2 - 24, 20, 17), box(-17, L2 - 27, 34, 15, 4, C.white, { stroke: C.shade, "stroke-width": 2 }), watch ? [box(-14, L2 - 13, 28, 13, 4, "#16181f"), box(-9, L2 - 15, 18, 17, 5, "#262a35", { stroke: "#454b59", "stroke-width": 1.5 })] : ""];
const digit = (d, w = 11) => line(d, C.skin2, w + 5) + line(d, C.skin, w);
/** Hands point along +y. up: how far the thumb is raised (0 to 1), can move. */
export const HAND = {
  fist: (up) => [up ? grow(isFrames(up) ? up.map(([t, v, e]) => [t, [1, Math.max(0.01, v)], e]) : [1, up], digit("M-10 4L-9 35", 12)) : "", box(-17, -13, 34, 33, 13, C.skin, { stroke: C.skin2, "stroke-width": 2.5 }), line("M-10 1H12M-10 9H12", C.skin2, 2)],
  point: () => [digit("M-7 8L-6 36", 10), box(-16, -13, 32, 30, 12, C.skin, { stroke: C.skin2, "stroke-width": 2.5 }), line("M2 5H12M2 11H11", C.skin2, 2)],
  open: () => [digit("M-13 2L-22 14", 9), digit("M-9 10L-11 33", 8), digit("M-1 10L-1 37", 8), digit("M7 10L9 34", 8), digit("M13 8L18 27", 7), box(-16, -13, 33, 30, 12, C.skin)],
};
const arm = (side, frames, hand, prop, watch) => { const [a, b, c] = track(side, frames); return move([S[side].x, S[side].y], spin(a, limb(L1, 24, 20), move([0, L1], spin(b, fore(watch), move([0, L2], spin(c, prop?.under || "", hand, prop?.over || "")))))); };
export const REST = { near: pose(-84, 452, 6, "out"), far: pose(84, 452, -6, "out") };
export const blinks = (...times) => times.flatMap((t) => [[t, [1, 0.24], "lin"], [t + 0.07, [1, 1], "lin"], [t + 0.17, [1, 0.24], "lin"]]);
const still1 = (v) => (isFrames(v) ? v : [[0, v]]);
/**
 * near / far: the arm on the viewer's left / right, as a pose or [[second, pose, ease]]. look: 1 to the viewer's left, 0 at us, -1 right.
 * mouth: "smile", "calm", "worry" or frames of them. brow: how high. nod: the head's tilt. held: { near, far } things in the hands.
 * hands: { near, far }. legs: false when he sits behind a desk. middle: drawn over his body, under his near arm.
 */
export function man({ near = REST.near, far = REST.far, look = 0, mouth = "smile", brow = 0, nod = 0, blink = [1.3], bob = null, held = {}, hands = {}, legs = true, middle = "", dark = false }) {
  const T = ctx.T, LK = still1(look), hair = dark ? "#1b1e27" : C.hair, edge = dark ? { stroke: "#5a6a80", "stroke-width": 2.5 } : {};
  const turn = (k, y = 0) => LK.map(([t, v, e]) => [t, [-v * k, Math.abs(v) * y], e]), by = (f) => still1(f);
  const MOUTH = { smile: "M-21 39C-10 43 10 43 21 39C15 57 -15 57 -21 39Z", calm: "M-17 41C-8 45 8 45 17 41C11 53 -11 53 -17 41Z", worry: "M-14 48C-7 43 7 43 14 48C8 46 -8 46 -14 48Z", o: "M-8 45C-8 36 8 36 8 45C8 56 -8 56 -8 45Z" };
  const M = by(mouth), eye = (x) => move([x, -8], el("ellipse", { rx: 13, ry: 10, fill: "#fff" }), move(LK.map(([t, v, e]) => [t, [v * -4.5, 0], e]), dot(0, 0, 7.2, "#2a1a14"), dot(2.2, -2.6, 2.3, "#fff")),
    move([0, -11], grow(blinks(...blink), box(-15, -1, 30, 23, 3, C.skin2))), line("M-14 -5C-9 -12 9 -12 14 -5", "#1c120f", 3.4));
  const brows = by(brow).map(([t, v, e]) => [t, [0, -v], e]);
  const head = move([0, 230], spin(by(nod), move([0, -80], `<g transform="scale(1.06 1)">`,
    move(turn(-7), path("M-64 -14C-78 -20 -79 14 -62 18Z", C.skin2), path("M64 -14C78 -20 79 14 62 18Z", C.skin2)),
    path("M-64 -30C-64 -88 64 -88 64 -30V20C64 62 36 95 0 95S-64 62 -64 20Z", C.skin), path("M24 -70C52 -64 64 -48 64 -30V20C64 62 36 95 0 95C34 80 48 40 46 0C45 -30 40 -56 24 -70Z", C.skin2, { opacity: 0.4 }),
    move(turn(3), path("M-66 -6C-73 -62 -52 -101 0 -102S73 -62 66 -6C60 -10 58 -24 55 -40C52 -56 46 -63 40 -64C20 -69 -20 -69 -40 -64C-46 -63 -52 -56 -55 -40C-58 -24 -60 -10 -66 -6Z", hair, edge), line("M-48 -78C-28 -93 10 -96 34 -87", "#3a3f4d", 5, { opacity: 0.8 })),
    path("M-64 14C-62 34 -52 46 -40 52C-34 62 -30 58 -26 60C-16 66 16 66 26 60C30 58 34 62 40 52C52 46 62 34 64 14V20C64 62 36 95 0 95S-64 62 -64 20Z", C.hair, { opacity: 0.4 }),
    move(turn(8), path("M-34 66C-26 58 -14 64 0 64S26 58 34 66C32 84 18 95 0 95S-32 84 -34 66Z", C.hair), path("M-29 40C-25 26 -9 25 0 29C9 25 25 26 29 40C19 33 10 34 0 35C-10 34 -19 33 -29 40Z", C.hair),
      el("path", { d: M.map(([t, v, e]) => [t, MOUTH[v], e]), fill: M.map(([t, v, e]) => [t, v === "smile" ? "#ffffff" : v === "o" ? "#5a2a26" : "#b56a5e", e]), stroke: "#b56a5e", "stroke-width": 4.5, "stroke-linejoin": "round" }),
      path("M-7 -4C-8 8 -16 14 -14 20C-11 26 11 26 14 20C16 14 8 8 7 -4Z", C.skinL), line("M-11 21C-5 25 5 25 11 21", C.skin2, 3), eye(-29), eye(29),
      move(brows, path("M-49 -33C-40 -43 -22 -42 -13 -36C-22 -37 -38 -37 -49 -33ZM49 -33C40 -43 22 -42 13 -36C22 -37 38 -37 49 -33Z", C.hair, { stroke: C.hair, "stroke-width": 3, "stroke-linejoin": "round" })),
      path("M-54 -23C-52 -30 -8 -30 -6 -22C-3 -2 -12 17 -30 17S-56 -2 -54 -23ZM54 -23C52 -30 8 -30 6 -22C3 -2 12 17 30 17S56 -2 54 -23Z", "#dff1ff", { "fill-opacity": 0.16, stroke: "#0c0d12", "stroke-width": 6, "stroke-linejoin": "round" }), line("M-7 -18C-3 -23 3 -23 7 -18", "#0c0d12", 6), line("M-46 -17L-38 -21M14 -17L22 -21", "#fff", 3, { opacity: 0.85 })),
    move(turn(2), line("M-55 -20L-67 -14M55 -20L67 -14", "#0c0d12", 6)), `</g>`)));
  const B = bob || [[0, [0, 0]], [T / 4, [0, -2]], [T / 2, [0, 0]], [(T * 3) / 4, [0, -2]], [T, [0, 0]]];
  return [legs ? [el("ellipse", { cx: 0, cy: 601, rx: 98, ry: 9, fill: dark ? "#000" : "#04223f", opacity: 0.18 }), path("M-60 432H60L58 580H12L0 480L-12 580H-58Z", C.suit2, { stroke: C.suit3, "stroke-width": 3, "stroke-linejoin": "round" }), line("M-36 470V575M36 470V575", C.suit3, 2.5, { opacity: 0.6 }), path("M-62 600C-70 582 -52 573 -36 574H-10V600ZM62 600C70 582 52 573 36 574H10V600Z", "#3a2720")] : "",
    move(B, arm("far", still1(far), hands.far || HAND.fist(), held.far, false),
      path("M-40 262H40L46 440H-46Z", C.white), box(-44, 424, 88, 17, 0, "#14151b"), box(-14, 423, 28, 19, 4, "none", { stroke: "#e2b04a", "stroke-width": 5 }),
      path("M-32 236H32V278H-32Z", C.white), line("M-30 252C-12 262 12 262 30 252", C.shade, 3), path("M-34 262L0 292L34 262L40 288L14 312L0 292L-14 312L-40 288Z", "#fff", { stroke: C.shade, "stroke-width": 2.5, "stroke-linejoin": "round" }), line("M0 296V420", C.shade, 2.5), dot(0, 322, 3.6, C.shade), dot(0, 348, 3.6, C.shade), dot(0, 374, 3.6, C.shade),
      path("M-34 262C-62 270 -84 276 -86 306L-80 456C-62 466 -40 464 -26 454L-20 400L-34 330ZM34 262C62 270 84 276 86 306L80 456C62 466 40 464 26 454L20 400L34 330Z", C.suit, { stroke: C.suit3, "stroke-width": 3, "stroke-linejoin": "round" }),
      path("M-34 262L-58 292L-46 300L-52 312L-20 400L-32 318ZM34 262L58 292L46 300L52 312L20 400L32 318Z", C.suit2, { stroke: C.suit3, "stroke-width": 2.5, "stroke-linejoin": "round" }), line("M50 340H70", "#fff", 4, { opacity: 0.9 }), dot(-28, 428, 4, "#26324a"),
      head, middle, arm("near", still1(near), hands.near || HAND.fist(), held.near, true))];
}
/* ---------- tools for his hands, pointing along +y ---------- */
export const DRIVER = { under: [box(-9, -36, 18, 42, 8, C.amber, { stroke: C.amber2, "stroke-width": 2 }), line("M-3.5 -29V-8M3.5 -29V-8", C.amber2, 2), box(-3.6, 18, 7.2, 50, 0, C.steel), path("M-6 62H6L4 77H-4Z", C.steel2)] };
export const SPANNER = { under: [box(-7, -40, 14, 92, 7, C.steel, { stroke: C.steel2, "stroke-width": 2 }), path("M-20 62C-20 50 -10 44 0 44S20 50 20 62C20 72 14 78 9 80V62H-9V80C-14 78 -20 72 -20 62Z", C.steel, { stroke: C.steel2, "stroke-width": 2, "stroke-linejoin": "round" })] };
