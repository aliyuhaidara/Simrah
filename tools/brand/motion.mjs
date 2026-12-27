// Drawing in motion for the Haidar IT Solutions badge and scenes: shapes whose values can be a list of moments, and the man.
// SVG's own animation only (no CSS, no scripts), so a picture also plays inside <img> and under a strict content policy.
// Every moving value also has a resting one, taken at the `still` second, for documents, print and "reduce motion".
import { readFileSync } from "node:fs";
export const n = (x) => String(Math.round(x * 100) / 100);
const EASE = { io: ".45 0 .25 1", out: ".15 .7 .3 1", in: ".6 0 .9 .4", lin: "0 0 1 1" };
const ctx = { T: 4, live: true, still: 0 };
/** T: the length of the loop in seconds. still: the second that the resting picture shows. */
/** `from`: the second of the loop a page opens on (the badge opens lit, v3.6). */
export const begin = (T, still = 0, live = true, from = 0) => Object.assign(ctx, { T, still, live, from });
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
  return `<animate${type ? `Transform attributeName="transform" type="${type}"` : ` attributeName="${attr}"`} dur="${ctx.T}s"${ctx.from ? ` begin="-${ctx.from}s"` : ""} repeatCount="indefinite" calcMode="spline" values="${f.map((x) => str(x[1])).join(";")}" keyTimes="${f.map((x) => String(Math.round((x[0] / ctx.T) * 1e4) / 1e4)).join(";")}" keySplines="${f.slice(1).map((x) => EASE[x[2] || "io"]).join(";")}"/>`;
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

/* ---------- the man: Haidar's own caricature, cut into the parts that move (man/, see man/README.md) ----------
   He is measured in the pixels of the picture he gave us (1199 x 1312): his middle is x 610, and the picture ends at his thighs. */
export const C = { skin: "#e58d5f", skinL: "#f4ae85", skin2: "#b85b2f", ink: "#0b0a12", hair: "#15161c", suit: "#19337d", suitL: "#2a4699", suit2: "#122a6e", suit3: "#0b1a4c", white: "#fefefc", shade: "#dcdaea", navy: "#07365f", teal: "#0a8ca9", aqua: "#19b8c9", amber: "#ffb01f", amber2: "#c97f00", glow: "#fff3c4", steel: "#9fb0bd", steel2: "#7c8f9d", blue: "#5b7fc4", blue2: "#4668ab", blue3: "#37548f" };
export const MID = 610, FEET = 1290, SHOULDER = [322, 520];
const L1 = 350, L2 = 318, deg = 180 / Math.PI;
export const toward = (dx, dy) => Math.atan2(-dx, dy) * deg; // the angle of a hand that points along (dx, dy)
/** A pose: the wrist at (x, y), the hand turned to `hand` degrees (0 down, 90 to the viewer's left, 180 up); elbow: low, high or out. */
export const pose = (x, y, hand = 0, elbow = "low") => ({ x, y, hand, elbow });
/** The same, but (x, y) is what the hand is for: a fingertip or the middle of the grip, `len` from the wrist. */
export const HS = 1.12; // his drawn hand, beside the hand in the picture
export const reach = (x, y, hand, len, elbow) => (len *= HS, pose(x + Math.sin(hand / deg) * len, y - Math.cos(hand / deg) * len, hand, elbow));
export const HANGS = pose(268, 1168, 4, "out");
function solve(p) {
  const [sx, sy] = SHOULDER, dx = p.x - sx, dy = p.y - sy, far = Math.hypot(dx, dy); if (process.env.REACH && far > L1 + L2) console.log("out of reach by", n(far - L1 - L2), n(p.x), n(p.y));
  const d = Math.min(L1 + L2 - 1, Math.max(40, far)), th = Math.atan2(-dx, dy), a = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)))), m = d / far, score = { low: (q) => q.ey, high: (q) => -q.ey, out: (q) => -q.ex }[p.elbow];
  const e = [th + a, th - a].map((q) => ({ q, ex: sx - Math.sin(q) * L1, ey: sy + Math.cos(q) * L1 })).sort((u, v) => score(v) - score(u))[0]; let k = 1;
  // for near things his upper arm hangs at his side and the forearm comes towards us, so it looks shorter; his elbow never folds across his chest
  const hang = { q: 0.1, ex: sx - Math.sin(0.1) * L1, ey: sy + Math.cos(0.1) * L1 }, short = Math.hypot(sx + dx * m - hang.ex, sy + dy * m - hang.ey) / L2;
  if (p.elbow === "low" && (e.ex > sx - 30 || short < 1.05)) { Object.assign(e, hang); k = Math.max(0.55, Math.min(1.16, short)); }
  const f = Math.atan2(-(sx + dx * m - e.ex), sy + dy * m - e.ey); return [e.q * deg, (f - e.q) * deg, p.hand - f * deg, k];
}
function joints(frames) { // three joints, each turning the short way round, then how long the forearm looks
  const list = frames.map(([t, p, e]) => [t, solve(p), e]);
  return [0, 1, 2, 3].map((k) => { let last = null; return list.map(([t, a, e]) => { let v = a[k]; if (k === 3) return [t, v, e]; if (last === null) v = ((v + 540) % 360) - 180; else { while (v - last > 180) v -= 360; while (v - last < -180) v += 360; } last = v; return [t, v, e]; }); });
}
/* ---------- his hand, in the same ink and colours. Hands point along +y from the wrist; the thumb is on -x. Each is [behind the thing it holds, in front of it] ---------- */
const W = 5.5, inked = (d, w) => line(d, C.ink, w + W * 2), flesh = (d, w, c = C.skin) => line(d, c, w), digit = (d, w) => [inked(d, w), flesh(d, w)], shape = (d) => path(d, C.skin, { stroke: C.ink, "stroke-width": W * 2, "stroke-linejoin": "round", "paint-order": "stroke" });
const fold = (d, w = 4) => line(d, "#7c3417", w), lit = (d, w) => line(d, C.skinL, w, { opacity: 0.85 }), dim = (d, w) => line(d, C.skin2, w, { opacity: 0.8 });
const PALM = "M-36 -16C-52 6 -54 44 -48 84C-44 104 42 106 50 88C58 56 52 8 38 -16Z";
const bands = (ys, x0 = -14, x1 = 44, w = 23) => ys.map((y, i) => [digit(`M${x1} ${y}L${x0 + i * 3} ${y + 1}`, w), dim(`M${x1 + 4} ${y + 6}L${x0 + 8 + i * 3} ${y + 8}`, 6), lit(`M${x1 - 12} ${y - 5}L${x0 + 8 + i * 3} ${y - 5}`, 4)]);
export const HAND = {
  /** Hanging at his side, at ease. */
  rest: () => [[shape("M-34 -16C-46 18 -50 52 -47 88C-46 124 -40 156 -26 176C-14 190 4 186 12 170C28 150 40 118 42 84L38 -16Z"), dim("M34 10C38 60 32 112 16 150", 12), fold("M-24 96C-24 126 -18 152 -8 170M0 98C2 126 6 146 10 158"), digit("M30 30C48 50 56 78 52 106", 25), lit("M36 44C46 60 50 78 48 96", 5)], ""],
  /** Holding something that points the way his hand does. */
  grip: () => [[shape(PALM), dim("M42 0C50 30 50 60 44 84", 10)], [bands([14, 38, 62, 85]), digit("M-36 10C-50 34 -48 62 -30 88", 26), lit("M-40 28C-46 44 -43 60 -33 76", 5), line("M-31 82C-28 88 -26 90 -23 92", "#ffd9bf", 7)]],
  /** One finger out, the rest folded. */
  point: () => [[digit("M-27 70C-28 110 -27 150 -25 186", 25), lit("M-32 96C-33 124 -32 150 -30 178", 5), shape(PALM), dim("M42 0C50 30 50 60 44 84", 10), fold("M-34 100C-28 103 -22 103 -16 100M-33 142C-28 145 -23 145 -17 142", 3.5)], [[[1, 98], [22, 96], [42, 88]].map(([x, y], i) => [digit(`M${x} ${y}L${x - 3} ${50 + i * 2}`, 20), dim(`M${x + 5} ${y}L${x + 3} ${56 + i * 2}`, 5)]), digit("M-38 6C-46 26 -34 48 -4 58", 25), lit("M-38 18C-36 32 -24 44 -8 50", 5)]],
  /** Open: a greeting, or showing something. */
  open: () => [[inked("M-26 80L-42 172", 25), inked("M-3 86L-6 192", 26), inked("M20 82L30 178", 25), inked("M39 70L62 146", 22), inked("M-34 24C-62 40 -80 62 -96 94", 27), shape(PALM),
    flesh("M-26 80L-42 172", 25), flesh("M-3 86L-6 192", 26), flesh("M20 82L30 178", 25), flesh("M39 70L62 146", 22), flesh("M-30 24C-62 40 -80 62 -96 94", 27), path("M-34 -10C-48 10 -50 44 -44 78C-20 92 30 92 46 74C54 50 48 10 36 -10Z", C.skin),
    dim("M42 4C50 28 50 50 46 72M50 92L64 142M30 108L37 172M5 110L3 186", 6), lit("M-32 96L-46 166M-10 104L-13 184M13 104L21 168M-52 40C-68 54 -82 72 -92 92", 5), fold("M-13 96L-16 112M10 96L12 112M31 88L36 102M-38 48C-16 40 8 44 26 56M-34 26C-10 30 0 54 -6 78M4 72C18 66 32 64 44 66", 3.5)], ""],
  /** Fist with the thumb raised. up: how far (0 to 1), can move. */
  thumb: (up = 1) => [[move([-30, 40], grow(isFrames(up) ? up.map(([t, v, e]) => [t, [Math.max(0.01, v), 1], e]) : [up, 1], digit("M4 -2C-24 0 -50 -6 -84 -16", 33), lit("M-26 -12C-46 -14 -62 -20 -80 -26", 6), line("M-86 -24C-92 -20 -92 -12 -88 -8", "#ffd9bf", 6))), shape(PALM), dim("M42 0C50 30 50 60 44 84", 10)], [[-32, -8, 16, 38].map((x, i) => [digit(`M${x} ${[92, 98, 94, 84][i]}L${x - 2} ${46 + i * 2}`, 22), dim(`M${x + 6} ${88 - (i === 3 ? 8 : 0)}L${x + 4} ${54 + i * 2}`, 5), lit(`M${x - 5} ${84 - (i === 3 ? 8 : 0)}L${x - 6} ${52 + i * 2}`, 4)]), fold("M-44 36C-40 28 -30 24 -18 24", 4)]],
};
/* ---------- the pictures of him ---------- */
const PLACE = JSON.parse(readFileSync(new URL("./man/place.json", import.meta.url), "utf8"));
/** Scenes show him small and carry the small pictures; the badge can take the large ones: pictures.from = "./man/large/". */
export const pictures = { from: "./man/small/" };
const part = (name) => { const p = PLACE[name]; return el("image", { x: p.x, y: p.y, width: p.w, height: p.h, preserveAspectRatio: "none", href: `data:image/webp;base64,${readFileSync(new URL(`${pictures.from}${name}.webp`, import.meta.url)).toString("base64")}` }); };
/** A part that is there only for some moments: quick to change, so two never show through each other. */
const when = (M, is) => { if (M.length < 2) return is(M[0][1]) ? 1 : 0; const out = []; M.forEach(([t, v], i) => { const k = is(v) ? 1 : 0, was = i ? out.at(-1)[1] : k; if (i && k !== was) out.push([Math.max(out.at(-1)[0], t - 0.2), was, "lin"]); out.push([t, k, "io"]); }); return out; };
const EYES = [{ c: [523.5, 178], top: 169, d: "M502.5 180C507 175.500 514 172 524 171.800S541 175.500 547 179.800C541 184 531 186.500 521 186.500S507 184.500 502.500 180Z", lid: "M496 183C503 175 512 169 524 169S545 175 551 181.500C543 185.500 534 188 523 188S505 187 496 183Z", line: "M498 183.500C506 187 514 188.500 523 188.500S543 186 550 181.500" },
  { c: [631, 174], top: 165, d: "M608.500 176C613 171.500 621 167.600 631 167.600S646 171 651.500 175.300C646 180.500 637 182.500 629 182.500S612 180.500 608.500 176Z", lid: "M602 178C611 170 620 165 631 165S652 170 659 176C651 181 642 184 631 184S611 182 602 178Z", line: "M604 178.500C612 182.500 621 184.500 631 184.500S650 181.500 657.500 176.500" }];
const LOOK = 6, shut = (times) => times.flatMap((t) => [[t, [1, 0.02], "lin"], [t + 0.07, [1, 1], "out"], [t + 0.12, [1, 1], "lin"], [t + 0.24, [1, 0.02], "out"]]);
function face({ M, LK, brow, nod, blink }) {
  const smile = when(M, (v) => v === "smile"), worry = when(M, (v) => v === "worry"), by = (k) => LK.map(([t, v, e]) => [t, k(v), e]), up = brow.map(([t, v, e]) => [t, [0, -v * 1.5], e]);
  return spin(nod.map(([t, v, e]) => [t, [v * 0.7, 598, 356], e]), part("head"), move(by((v) => [-v * LOOK, 0]), part("face"),
    EYES.map((q, i) => [el("clipPath", { id: `e${i}` }, path(q.d, "#000")), g({ "clip-path": `url(#e${i})` }, move(by((v) => [q.c[0] - v * 9, q.c[1]]), dot(0, 0, 9.8, "#0a0506"), line("M-5 3.500Q0 8 5.500 3", "#4a2716", 3), dot(3, -4.2, 2.1, "#fff"), dot(-4.5, -1.8, 1.3, "#cfc9c9"))),
      move([0, q.top], grow(shut(blink), move([0, -q.top], path(q.lid, "#d07c50"), line(q.line, C.ink, 3.6))))]),
    [0, 1].map((i) => move(up, spin(when(M, (v) => v === "worry").length ? (Array.isArray(worry) ? worry.map(([t, v, e]) => [t, [v * (i ? 7 : -7), i ? 630 : 518, 142], e]) : [worry * (i ? 7 : -7), i ? 630 : 518, 142]) : 0, part(i ? "browR" : "browL")))),
    smile === 0 ? "" : g({ opacity: smile }, part("smile")), worry === 0 ? "" : g({ opacity: worry }, part("worry"))));
}
const still1 = (v) => (isFrames(v) ? v : [[0, v]]);
const sleeve = (name, x, y, turn) => `<g transform="rotate(${turn}) translate(${-x} ${-y})">${part(name)}</g>`;
function arm(frames, [back, front], prop = {}) {
  const [a, b, c, k] = joints(frames), by = (y) => k.map(([t, v, e]) => [t, y(v), e]), elbow = (r, fill) => move([0, L1], dot(0, 0, r, fill));
  return move(SHOULDER, spin(a, elbow(82, C.ink), sleeve("upper", 293, 500, -5.78), elbow(75, C.suit), move([0, L1], spin(b, move(by((v) => [3, L2 * v]), spin(c, `<g transform="scale(${HS})">`, prop.back || "", back, prop.under || "", front, prop.over || "", "</g>")),
    grow(by((v) => [1, v]), path("M-55 296L60 258L57 312Q8 350 -50 352Z", C.white, { stroke: C.ink, "stroke-width": 7, "stroke-linejoin": "round" }), path("M34 268L56 262L54 308Q42 320 26 328Z", C.shade), sleeve("fore", 258, 846, 22.74))))));
}
/**
 * near: his right arm (on the viewer's left), as a pose or [[second, pose, ease]]; the other hand stays in his pocket. look: 1 to the viewer's left, 0 at us, -1 right.
 * mouth: "smile", "calm", "worry" or frames of them. brow: how high. nod: the head's tilt. held: the thing in his hand { back, under, over }. hand: one of HAND.
 */
export function man({ near = HANGS, look = 0, mouth = "smile", brow = 0, nod = 0, blink = [1.3], bob = null, sway = null, held = null, hand = null }) {
  const T = ctx.T, by = still1, breath = Math.max(1, Math.round(T / 3.2)), rise = Array.from({ length: breath * 2 + 1 }, (_, i) => [(i * T) / breath / 2, i % 2 ? [1, 1.0055] : [1, 1]]);
  const S = sway || [[0, -0.35], [T / 2, 0.45], [T, -0.35]];
  // he leans from the hips, and his hand still reaches exactly what it was meant to
  const steady = by(near).map(([t, p, e]) => { const q = -at(S, t) / deg, x = p.x - MID, y = p.y - 1420; return [t, { ...p, x: MID + x * Math.cos(q) - y * Math.sin(q), y: 1420 + x * Math.sin(q) + y * Math.cos(q), hand: p.hand + q * deg }, e]; });
  return [move(bob || [0, 0], spin(S.map(([t, v, e]) => [t, [v, MID, 1420], e]), move([0, FEET], grow(rise, move([0, -FEET], part("free"), face({ M: by(mouth), LK: by(look), brow: by(brow), nod: by(nod), blink }), arm(steady, hand || (held ? HAND.grip() : HAND.rest()), held || {}))))))];
}
/* ---------- tools for his hand, pointing along +y ---------- */
const T2 = { stroke: C.ink, "stroke-width": 7, "stroke-linejoin": "round" };
export const DRIVER = { under: [box(-9, 100, 18, 110, 0, C.steel, T2), path("M-15 204H15L10 240H-10Z", "#c9d5de", T2), box(-22, -34, 44, 140, 16, C.amber, T2), line("M-9 -18V92M9 -18V92", C.amber2, 5)] };
export const SPANNER = { under: [path("M-15 -60Q0 -74 15 -60V150C34 156 48 174 46 198C45 214 36 228 22 236V196H-22V236C-36 228 -45 214 -46 198C-48 174 -34 156 -15 150Z", "#b9c7d2", T2), line("M-5 -46V140", "#e6edf2", 6)] };
