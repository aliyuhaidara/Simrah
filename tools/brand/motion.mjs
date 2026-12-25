// Drawing in motion for the Haidar IT Solutions badge and scenes: shapes whose values can be a list of moments, and the man.
// SVG's own animation only (no CSS, no scripts), so a picture also plays inside <img> and under a strict content policy.
// Every moving value also has a resting one, taken at the `still` second, for documents, print and "reduce motion".
import { readFileSync } from "node:fs";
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
export const C = { skin: "#a56b4b", skin2: "#74452f", skinL: "#bd835f", hair: "#15161c", suit: "#5b7fc4", suit2: "#4668ab", suit3: "#37548f", white: "#f6f8fc", shade: "#d5dcea", navy: "#07365f", teal: "#0a8ca9", aqua: "#19b8c9", amber: "#ffb01f", amber2: "#c97f00", glow: "#fff3c4", steel: "#9fb0bd", steel2: "#7c8f9d" };
const L1 = 120, L2 = 110, HANDS = 1.12, deg = 180 / Math.PI, S = { near: { x: -86, y: 140 }, far: { x: 86, y: 140 } };
export const toward = (dx, dy) => Math.atan2(-dx, dy) * deg; // the angle of a hand that points along (dx, dy)
/** A pose: the hand at (x, y) from the man's middle and the ground at 600, pointing at `hand` degrees; elbow: low, high, in or out. */
export const pose = (x, y, hand = 0, elbow = "low") => ({ x, y, hand, elbow });
function solve(side, p) {
  if (process.env.REACH) { const d = Math.hypot(p.x - S[side].x, p.y - S[side].y); if (d > L1 + L2) console.log("out of reach by", n(d - L1 - L2), side, n(p.x), n(p.y)); }
  const s = S[side], out = side === "near" ? -1 : 1, dx = p.x - s.x, dy = p.y - s.y, score = { low: (q) => q.ey, high: (q) => -q.ey, out: (q) => q.ex * out, in: (q) => -q.ex * out }[p.elbow];
  const d = Math.min(L1 + L2 - 1, Math.max(14, Math.hypot(dx, dy))), th = Math.atan2(-dx, dy), a = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)))), m = d / Math.hypot(dx, dy);
  const e = [th + a, th - a].map((q) => ({ q, ex: s.x - Math.sin(q) * L1, ey: s.y + Math.cos(q) * L1 })).sort((u, v) => score(v) - score(u))[0]; let k = 1;
  // an elbow never folds across his chest: the upper arm hangs at his side and the forearm comes towards us, so it looks shorter
  if (p.elbow === "low" && (e.ex - s.x) * out < 6) { const q = -out * 0.1; Object.assign(e, { q, ex: s.x - Math.sin(q) * L1, ey: s.y + Math.cos(q) * L1 }); k = Math.max(0.6, Math.min(1, Math.hypot(s.x + dx * m - e.ex, s.y + dy * m - e.ey) / L2)); }
  const f = Math.atan2(-(s.x + dx * m - e.ex), s.y + dy * m - e.ey); return [e.q * deg, (f - e.q) * deg, p.hand - f * deg, k];
}
function track(side, frames) { // three joints, each turning the short way round, then how long the forearm looks
  const list = frames.map(([t, p, e]) => [t, solve(side, p), e]);
  return [0, 1, 2, 3].map((k) => { let last = null; return list.map(([t, a, e]) => { let v = a[k]; if (k === 3) return [t, v, e]; if (last === null) v = ((v + 540) % 360) - 180; else while (v - last > 180) v -= 360; while (last !== null && v - last < -180) v += 360; last = v; return [t, v, e]; }); });
}
const limb = (len, w0, w1) => path(`M${-w0} 0A${w0} ${w0} 0 0 1 ${w0} 0C${w0} ${n(len * 0.4)} ${w1} ${n(len * 0.7)} ${w1} ${len}A${w1} ${w1} 0 0 1 ${-w1} ${len}C${-w1} ${n(len * 0.7)} ${-w0} ${n(len * 0.4)} ${-w0} 0Z`, "url(#ms)");
const crease = (d, o = 0.35, w = 2.2) => line(d, "#22386a", w, { opacity: o });
const sleeve = `M-19 0A19 19 0 0 1 19 0C19 28 16 58 15 ${L2 - 21}H-15C-16 58 -19 28 -19 0Z`;
const fore = (watch) => [path(sleeve, "url(#ms)"), crease("M-15 4C-9 9 2 10 9 6M-13 13C-7 17 0 17 5 15", 0.26, 2), path(`M-13.5 ${L2 - 22}H13.5L13 ${L2 - 12}H-13Z`, "#fbfcfe"), path(`M4 ${L2 - 22}H13.5L13 ${L2 - 12}H4Z`, "#ccd6e4"), watch ? [box(-12.5, L2 - 12, 25, 7, 2, "#16181f"), box(-7, L2 - 15, 14, 12, 4, "#262a35", { stroke: "#7f8798", "stroke-width": 1.4 })] : ""];
const skin = { stroke: C.skin2, "stroke-width": 1.6, "stroke-linejoin": "round" }, fold = (d, w = 1.5) => line(d, C.skin2, w, { opacity: 0.65 });
const digit = (d, w = 9) => line(d, C.skin2, w + 2.8) + line(d, C.skin, w);
const PALM = "M-10 -14C-15 -8 -16 6 -13 16C-8 21 9 21 14 15C17 6 15 -8 10 -14Z";
/** Hands point along +y, drawn as the one on the viewer's left. up: how far the thumb is raised (0 to 1), can move. */
export const HAND = {
  rest: () => [path("M-9 -14C-13 -6 -15 6 -14 18C-13 31 -10 43 -4 49C1 53 6 50 8 43C11 33 13 20 12 6L10 -14Z", C.skin, skin), path("M7 -4C14 2 18 12 17 23C17 29 11 30 10 24C9 17 8 12 4 8", C.skin, skin), fold("M-8 24C-7 33 -4 41 -1 46M-1 25C0 33 2 39 4 44")],
  fist: (up) => [up ? grow(isFrames(up) ? up.map(([t, v, e]) => [t, [1, Math.max(0.01, v)], e]) : [1, up], digit("M-9 4C-11 14 -10 24 -8 36", 11)) : "", path("M-10 -14C-16 -9 -18 6 -15 16C-9 24 10 24 16 17C20 8 18 -8 11 -14Z", C.skin, skin), fold("M-3 -2C4 -5 11 -4 16 -1M-4 6C4 3 12 4 17 7M-3 14C4 11 10 12 15 14M-14 2C-10 5 -7 5 -3 2")],
  point: () => [digit("M-7 8C-8 18 -8 28 -7 40", 8.5), path("M-10 -14C-15 -8 -16 6 -13 14C-8 20 10 21 15 14C18 6 16 -8 10 -14Z", C.skin, skin), fold("M0 4C6 1 11 2 15 5M0 11C5 9 10 9 14 12M-2 -4C-4 2 -4 6 -2 11")],
  open: () => [digit("M-11 0C-17 6 -21 13 -24 21", 8.5), digit("M-9 12L-12 37", 7.5), digit("M-2 12L-2 42", 7.5), digit("M5 12L8 38", 7.5), digit("M11 10L17 30", 6.8), path(PALM, C.skin), line("M-10 -14C-15 -8 -16 2 -14 9M10 -14C15 -8 16 2 15 9", C.skin2, 1.5), fold("M-7 3C-1 -1 5 -1 10 2", 1.3)],
};
const arm = (side, frames, hand, prop, watch) => { const [a, b, c, k] = track(side, frames), by = (y) => k.map(([t, v, e]) => [t, y(v), e]); return move([S[side].x, S[side].y], spin(a, limb(L1, 25, 19), move([0, L1], spin(b, grow(by((v) => [1, v]), fore(watch)), move(by((v) => [0, L2 * v]), spin(c, `<g transform="scale(${side === "far" && !prop ? -HANDS : HANDS} ${HANDS})">`, prop?.under || "", hand, prop?.over || "", "</g>")))))); };
export const REST = { near: pose(-116, 364, 1, "out"), far: pose(116, 364, -1, "out") };
export const blinks = (...times) => times.flatMap((t) => [[t, [1, 0.24], "lin"], [t + 0.07, [1, 1], "lin"], [t + 0.17, [1, 0.24], "lin"]]);
/* ---------- his own face: a cartoon made from his portraits (head/, see head/README.md), with his smile and his closed eyes laid over it ---------- */
const HEAD = JSON.parse(readFileSync(new URL("./head/place.json", import.meta.url), "utf8"));
/** The scenes show him small, so they carry the smaller pictures: heads.from = "./head/small/". */
export const heads = { from: "./head/" };
const part = (name) => { const p = HEAD[name]; return el("image", { x: p.x, y: p.y, width: p.w, height: p.h, preserveAspectRatio: "none", href: `data:image/webp;base64,${readFileSync(new URL(`${heads.from}${name}.webp`, import.meta.url)).toString("base64")}` }); };
/** A part that is only there for some moments: quick to change, so two never show through each other. */
const when = (M, is) => { if (M.length < 2) return is(M[0][1]) ? 1 : 0; const out = []; M.forEach(([t, v], i) => { const k = is(v) ? 1 : 0, was = i ? out.at(-1)[1] : k; if (i && k !== was) out.push([Math.max(out.at(-1)[0], t - 0.16), was, "lin"]); out.push([t, k, "lin"]); }); return out; };
const shut = (times) => times.flatMap((t) => [[t, 0, "lin"], [t + 0.05, 1, "lin"], [t + 0.12, 1, "lin"], [t + 0.17, 0, "lin"]]);
function face({ M, LK, nod, blink, edge }) {
  const smile = when(M, (v) => v === "smile"), tilt = LK.map(([t, v, x]) => [t, v * -2.5, x]);
  return move([0, 92], spin(nod, spin(tilt, move(LK.map(([t, v, x]) => [t, [v * -4, 0], x]), move([0, -74], edge ? el("ellipse", { cx: 0, cy: -8, rx: 62, ry: 76, fill: "#9fb4cc", opacity: 0.16 }) : "", part("calm"), smile === 0 ? "" : g({ opacity: smile }, part("smile")), g({ opacity: shut(blink) }, part("blink")))))));
}
const still1 = (v) => (isFrames(v) ? v : [[0, v]]);
/**
 * near / far: the arm on the viewer's left / right, as a pose or [[second, pose, ease]]. look: 1 to the viewer's left, 0 at us, -1 right.
 * mouth: "smile", "calm", "worry" or frames of them. brow: how high. nod: the head's tilt. held: { near, far } things in the hands.
 * hands: { near, far }. legs: false when he sits behind a desk. middle: drawn over his body, under his near arm.
 */
export function man({ near = REST.near, far = REST.far, look = 0, mouth = "smile", brow = 0, nod = 0, blink = [1.3], bob = null, held = {}, hands = {}, legs = true, middle = "", dark = false }) {
  const T = ctx.T, by = still1, head = face({ M: by(mouth), LK: by(look), nod: by(nod).map(([t, v, e]) => [t, v * 0.8, e]), blink, edge: dark });
  const B = bob || [[0, [0, 0]], [T / 4, [0, -2]], [T / 2, [0, 0]], [(T * 3) / 4, [0, -2]], [T, [0, 0]]];
  const grad = (id, x1, y1, x2, y2, ...st) => el("linearGradient", { id, gradientUnits: "userSpaceOnUse", x1, y1, x2, y2 }, st.map(([offset, k]) => el("stop", { offset, "stop-color": k })));
  const suit = dark ? ["#7c9fe0", "#5b7fc4", "#3d5b9b"] : ["#6d90d4", "#4f73b9", "#33508c"];
  const defs = el("defs", {}, grad("ms", -26, 0, 26, 0, [0, suit[0]], [0.45, suit[1]], [1, suit[2]]), grad("mj", -104, 0, 104, 0, [0, suit[0]], [0.5, suit[1]], [1, suit[2]]), grad("ml", -72, 0, 0, 0, [0, suit[0]], [0.4, suit[1]], [1, suit[2]]), grad("mr", 4, 0, 76, 0, [0, suit[0]], [0.35, suit[1]], [1, suit[2]]),
    grad("mn", 0, 70, 0, 122, [0, "#55301f"], [0.55, "#8d583c"], [1, "#a56b4b"]), grad("mw", -30, 0, 30, 0, [0, "#ffffff"], [0.6, "#f1f4f9"], [1, "#cfd8e6"]), grad("mb", 0, 566, 0, 602, [0, "#6b4632"], [0.55, "#3d261b"], [1, "#22140e"]));
  const shoe = "M14 574C14 566 22 562 38 562S60 566 61 574C76 580 92 586 92 595V600H14Z";
  return [defs, legs ? [el("ellipse", { cx: 0, cy: 601, rx: 118, ry: 9, fill: dark ? "#000" : "#04223f", opacity: 0.2 }),
      path(shoe, "url(#mb)"), `<g transform="scale(-1 1)">${path(shoe, "url(#mb)")}</g>`, line("M14 599H92M-14 599H-92", "#120a07", 3.5),
      path("M-74 292H6L-6 380L-14 578C-28 584 -52 584 -64 578L-70 440Z", "url(#ml)"), path("M-6 292H74L70 440L64 578C52 584 28 584 14 578L6 380Z", "url(#mr)"),
      crease("M-42 340C-44 420 -42 500 -40 574M40 340C44 420 42 500 40 574", 0.3, 2), crease("M-10 330C-24 346 -40 350 -56 348M10 330C24 346 40 350 56 348", 0.25), crease("M-60 560C-50 566 -34 566 -20 560M20 560C34 566 50 566 60 560", 0.3)] : "",
    move(B, arm("far", still1(far), hands.far || (held.far ? HAND.fist() : HAND.rest()), held.far, false),
      path("M-31 50C-31 76 -32 88 -42 100L0 140L42 100C32 88 31 76 31 50Z", "url(#mn)"),
      path("M-40 92L0 130L40 92L52 250H-52Z", "url(#mw)"), line("M0 134V240", "#c4cede", 2), dot(0, 158, 2.8, "#b4c0d2"), dot(0, 184, 2.8, "#b4c0d2"), dot(0, 210, 2.8, "#b4c0d2"),
      path("M-34 84C-38 90 -44 98 -44 104L-16 134L0 126C-14 116 -26 102 -30 86ZM34 84C38 90 44 98 44 104L16 134L0 126C14 116 26 102 30 86Z", "#ffffff", { stroke: "#cbd5e3", "stroke-width": 1.6, "stroke-linejoin": "round" }),
      path("M-40 88C-62 100 -92 104 -104 122C-106 150 -88 206 -78 238C-80 272 -84 304 -87 334C-62 344 -34 344 -12 336L4 242L-44 104ZM40 88C62 100 92 104 104 122C106 150 88 206 78 238C80 272 84 304 87 334C62 344 36 344 18 334L-2 242L44 104Z", "url(#mj)"),
      path("M4 242L-12 336L18 334L-2 242Z", suit[2], { opacity: 0.55 }), box(-13, 288, 26, 9, 2, "#2a1a12"), crease("M4 242C-2 272 -8 306 -12 336", 0.55),
      path("M-42 92C-50 106 -60 124 -64 140L-46 148L-54 160L2 244L-6 196L-44 104Z", suit[0], { stroke: suit[2], "stroke-width": 1.8, "stroke-linejoin": "round" }), path("M42 92C50 106 60 124 64 140L46 148L54 160L-2 244L6 196L44 104Z", suit[1], { stroke: suit[2], "stroke-width": 1.8, "stroke-linejoin": "round" }),
      dot(-1, 252, 4.2, "#1f3158"), dot(-2, 251, 1.4, "#8fa9dc"), path("M46 178L74 172L75 178L47 184Z", suit[2]), path("M50 177L56 160L62 172L68 158L72 173Z", "#fbfcfe"), crease("M-78 262L-50 268M78 262L50 268", 0.55, 3), crease("M-76 236C-62 230 -46 232 -30 242M76 236C62 230 46 232 30 242M-84 196C-74 206 -66 210 -56 212M84 196C74 206 66 210 56 212", 0.24),
      head, middle, arm("near", still1(near), hands.near || (held.near ? HAND.fist() : HAND.rest()), held.near, true))];
}
/* ---------- tools for his hands, pointing along +y ---------- */
export const DRIVER = { under: [box(-8, -27, 16, 34, 7, C.amber, { stroke: C.amber2, "stroke-width": 2 }), line("M-3 -22V-8M3 -22V-8", C.amber2, 2), box(-3.6, 18, 7.2, 50, 0, C.steel), path("M-6 62H6L4 77H-4Z", C.steel2)] };
export const SPANNER = { under: [box(-7, -40, 14, 92, 7, C.steel, { stroke: C.steel2, "stroke-width": 2 }), path("M-20 62C-20 50 -10 44 0 44S20 50 20 62C20 72 14 78 9 80V62H-9V80C-14 78 -20 72 -20 62Z", C.steel, { stroke: C.steel2, "stroke-width": 2, "stroke-linejoin": "round" })] };
