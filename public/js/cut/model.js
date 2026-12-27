// v3.5 Simcut: the project. A project is plain data: clips on the main line, one after the other, and everything else (pictures on
// top, words, stickers, sound, effects, captions) placed at a time. All changes to it are made here, with no page and no AI, so they
// can be tested on their own, undone, and asked for in words.

export const VERSION = 1;
export const RATIOS = { "9:16": [9, 16], "1:1": [1, 1], "4:5": [4, 5], "16:9": [16, 9], "3:4": [3, 4], "4:3": [4, 3], "21:9": [21, 9] };
export const QUALITY = [480, 720, 1080, 1440, 2160];
export const RATES = [24, 25, 30, 50, 60];
export const LANES = { video: "over", pic: "over", text: "text", sticker: "text", cap: "cap", sound: "sound", fx: "fx" };
export const MIN = 0.1; // the shortest a clip can be, in seconds
const r3 = (n) => Math.round(n * 1000) / 1000, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
let seq = 0;
export const uid = (p = "c") => p + (Date.now() % 1e9).toString(36) + (seq = (seq + 1) % 1296).toString(36).padStart(2, "0") + Math.floor(Math.random() * 1296).toString(36);

/** The size of the picture in pixels, always even, because video coders need that. The number is the short side. A shape
 *  that is not in the list is given as its two sides, such as "1280:544" (the Player keeps the shape a video came with). */
export function sizeOf(ratio, q = 1080) {
  const own = /^(\d{1,5}):(\d{1,5})$/.exec(ratio || ""), [a, b] = RATIOS[ratio] || (own && +own[1] && +own[2] ? [+own[1], +own[2]] : RATIOS["9:16"]), k = q / Math.min(a, b), even = (n) => Math.max(2, Math.round((n * k) / 2) * 2);
  return { w: even(a), h: even(b) };
}

export const newProject = (name = "New video", ratio = "9:16") => ({ v: VERSION, id: uid("p"), name, made: Date.now(), moved: Date.now(), ratio, fps: 30, bg: { kind: "blur", v: "#101418" }, link: true, media: {}, main: [], items: [], cap: { look: "clean", y: 0.33, size: 0.055, words: true }, master: { level: true, duck: true } });

/* ---------- speed ---------- */
/** How far into the clip's own footage the picture has moved after the share u (0 to 1) of its time on the line. */
export function ramp(c, u) {
  const L = c.curve; if (!L || L.length < 2) return (c.speed || 1) * u;
  let s = 0;
  for (let i = 1; i < L.length; i++) {
    const [u0, v0] = L[i - 1], [u1, v1] = L[i], w = u1 - u0; if (w <= 0) continue;
    if (u >= u1) { s += ((v0 + v1) / 2) * w; continue; }
    if (u > u0) { const d = u - u0, v = v0 + ((v1 - v0) * d) / w; s += ((v0 + v) / 2) * d; }
    break;
  }
  return s;
}
/** The speed at the share u. */
export function speedAt(c, u) {
  const L = c.curve; if (!L || L.length < 2) return c.speed || 1;
  for (let i = 1; i < L.length; i++) if (u <= L[i][0]) { const [u0, v0] = L[i - 1], [u1, v1] = L[i]; return u1 > u0 ? v0 + ((v1 - v0) * (u - u0)) / (u1 - u0) : v1; }
  return L[L.length - 1][1];
}
/** Seconds of footage the clip uses. */
export const used = (c) => (c.freeze != null ? 0 : c.dur * ramp(c, 1));
/** The second of the footage that shows `rel` seconds after the clip begins. It may ask for a little before or after, for a transition. */
export function srcAt(c, rel, most = Infinity) {
  if (c.freeze != null) return c.freeze;
  const from = c.from || 0, u = rel / c.dur; let s;
  if (u < 0) s = rel * speedAt(c, 0); else if (u > 1) s = used(c) + (rel - c.dur) * speedAt(c, 1); else s = c.dur * ramp(c, u);
  return clamp(c.rev ? from + used(c) - s : from + s, 0, Math.max(0, most - 0.001));
}
export const CURVES = {
  hero: { n: "Hero", d: "Fast, slow in the middle, fast", L: [[0, 2.4], [0.35, 2.4], [0.45, 0.4], [0.62, 0.4], [0.72, 2.4], [1, 2.4]] },
  montage: { n: "Montage", d: "Quick bursts between slow moments", L: [[0, 0.7], [0.25, 3], [0.4, 0.7], [0.65, 3], [0.8, 0.7], [1, 2]] },
  bullet: { n: "Bullet", d: "Nearly stops, then runs", L: [[0, 3], [0.38, 3], [0.46, 0.25], [0.6, 0.25], [0.68, 3], [1, 3]] },
  jump: { n: "Jump", d: "One quick jump in the middle", L: [[0, 0.8], [0.42, 0.8], [0.5, 4], [0.58, 0.8], [1, 0.8]] },
  in: { n: "Speed in", d: "Starts fast and settles", L: [[0, 4], [0.4, 1], [1, 1]] },
  out: { n: "Speed out", d: "Ends in a rush", L: [[0, 1], [0.6, 1], [1, 4]] },
};

/* ---------- where things are ---------- */
export function starts(p) { const o = []; let t = 0; for (const c of p.main) { o.push(t); t = r3(t + c.dur); } return o; }
export const mainEnd = (p) => r3(p.main.reduce((t, c) => t + c.dur, 0));
export const endOf = (i) => r3(i.at + i.dur);
export function duration(p) {
  const seen = p.items.filter((i) => i.kind !== "sound" && i.kind !== "fx").map(endOf), top = Math.max(mainEnd(p), ...seen, 0);
  return top || Math.max(0, ...p.items.filter((i) => i.kind === "sound").map(endOf));
}
/** Any clip or item by its id: { c, main, i, at }. */
export function find(p, id) {
  const i = p.main.findIndex((c) => c.id === id); if (i >= 0) return { c: p.main[i], main: true, i, at: starts(p)[i] };
  const j = p.items.findIndex((c) => c.id === id); return j >= 0 ? { c: p.items[j], main: false, i: j, at: p.items[j].at } : null;
}
export function mainAt(p, t) { const S = starts(p); for (let i = S.length - 1; i >= 0; i--) if (t >= S[i] - 1e-6) return i < p.main.length && t < S[i] + p.main[i].dur + 1e-6 ? i : p.main.length - 1; return -1; }
/** The longest a transition can be between clip i and the next. */
export const trMax = (p, i) => (p.main[i] && p.main[i + 1] ? r3(Math.min(2, p.main[i].dur, p.main[i + 1].dur)) : 0);

/** Everything that shows at time t, in the order it is drawn. */
export function sceneAt(p, t) {
  const S = starts(p), o = { t, a: null, b: null, tr: null, k: 0, over: [], text: [], caps: [], fx: [] };
  for (let i = 0; i < p.main.length; i++) {
    const c = p.main[i], T = r3(S[i] + c.dur), d = c.tr && p.main[i + 1] ? Math.min(c.tr.d, trMax(p, i)) : 0;
    if (d && t >= T - d / 2 && t < T + d / 2) { o.a = { c, rel: t - S[i] }; o.b = { c: p.main[i + 1], rel: t - T }; o.tr = c.tr; o.k = (t - (T - d / 2)) / d; break; }
    if (t >= S[i] - 1e-6 && t < T - 1e-6) { o.a = { c, rel: t - S[i] }; break; }
  }
  for (const i of p.items) {
    if (i.kind === "sound" || t < i.at - 1e-6 || t >= i.at + i.dur - 1e-6 || i.off) continue;
    const x = { c: i, rel: t - i.at }, L = LANES[i.kind]; (L === "over" ? o.over : L === "text" ? o.text : L === "cap" ? o.caps : o.fx).push(x);
  }
  for (const L of [o.over, o.text, o.fx]) L.sort((x, y) => (x.c.row || 0) - (y.c.row || 0));
  return o;
}

/** Every sound that is heard, main clips included: { c, at, dur, main }. */
export function voices(p) {
  const S = starts(p), o = [];
  p.main.forEach((c, i) => { if (c.kind === "video" && p.media[c.media]?.audio && !c.mute && c.freeze == null && (c.vol ?? 1) > 0) o.push({ c, at: S[i], dur: c.dur, main: true }); });
  for (const c of p.items) if (!c.off && !c.mute && (c.vol ?? 1) > 0 && (c.kind === "sound" || (c.kind === "video" && c.freeze == null && p.media[c.media]?.audio))) o.push({ c, at: c.at, dur: c.dur, main: false });
  return o;
}

/* ---------- movement ---------- */
export const EASE = {
  line: (u) => u, in: (u) => u * u * u, out: (u) => 1 - (1 - u) ** 3, both: (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2),
  back: (u) => 1 + 2.70158 * (u - 1) ** 3 + 1.70158 * (u - 1) ** 2, spring: (u) => (u >= 1 ? 1 : 1 - Math.exp(-6 * u) * Math.cos(11 * u)), hold: (u) => (u >= 1 ? 1 : 0),
};
export const BASE = { x: 0, y: 0, s: 1, r: 0, op: 1 };
const PROPS = ["x", "y", "s", "r", "op"];
/** Position, size, turn and strength at `rel` seconds into the clip, with its own movement points. */
export function placeAt(c, rel) {
  const o = {}; for (const k of PROPS) o[k] = c[k] ?? BASE[k];
  const K = c.keys; if (!K?.length) return o;
  if (rel <= K[0].t) { for (const k of PROPS) if (K[0][k] != null) o[k] = K[0][k]; return o; }
  const Z = K[K.length - 1]; if (rel >= Z.t) { for (const k of PROPS) if (Z[k] != null) o[k] = Z[k]; return o; }
  let i = 1; while (K[i].t < rel) i++;
  const A = K[i - 1], B = K[i], u = (EASE[B.e] || EASE.both)((rel - A.t) / Math.max(1e-6, B.t - A.t));
  for (const k of PROPS) { const a = A[k] ?? o[k], b = B[k] ?? o[k]; o[k] = a + (b - a) * u; }
  return o;
}
/** Puts a movement point at `rel`, or changes the one that is there. */
export function setKey(c, rel, v = {}) {
  const now = placeAt(c, rel); c.keys ||= []; const t = r3(rel); let k = c.keys.find((x) => Math.abs(x.t - t) < 0.04);
  if (!k) { c.keys.push((k = { t, ...now })); c.keys.sort((a, b) => a.t - b.t); }
  return Object.assign(k, v);
}
export function dropKey(c, rel) { const n = c.keys?.length || 0; c.keys = (c.keys || []).filter((x) => Math.abs(x.t - rel) >= 0.04); if (!c.keys.length) delete c.keys; return n !== (c.keys?.length || 0); }
/** Moves something: when it has movement points, the change becomes one more point at this moment. */
export function setPlace(c, rel, v) { if (c.keys?.length) setKey(c, rel, v); else Object.assign(c, v); }

/* ---------- changing the line ---------- */
/** Things placed after a moment move with the main line, so words and sound never lose their place. */
export function ripple(p, from, by, but = null) { if (p.link === false || !by) return; for (const i of p.items) if (i.id !== but && i.at >= from - 1e-6) i.at = r3(Math.max(0, i.at + by)); }
export function insertMain(p, c, i = p.main.length) { i = clamp(i, 0, p.main.length); const at = i < p.main.length ? starts(p)[i] : null; p.main.splice(i, 0, c); if (at != null) ripple(p, at, c.dur); return c; }
/** The lowest row in its lane where the item fits. */
export function freeRow(p, it) {
  const L = LANES[it.kind], near = p.items.filter((x) => x.id !== it.id && LANES[x.kind] === L && x.at < it.at + it.dur - 1e-3 && x.at + x.dur > it.at + 1e-3), have = new Set(near.map((x) => x.row || 0));
  let r = 0; while (have.has(r)) r++; return r;
}
export function addItem(p, it) { it.id ||= uid("i"); it.at = r3(Math.max(0, it.at || 0)); it.dur = r3(Math.max(MIN, it.dur)); it.row = freeRow(p, it); p.items.push(it); return it; }

const cutKeys = (c, a, b) => { if (!c.keys) return; const first = placeAt(c, a), last = placeAt(c, b), K = c.keys.filter((k) => k.t > a + 1e-3 && k.t < b - 1e-3).map((k) => ({ ...k, t: r3(k.t - a) })); c.keys = [{ t: 0, ...first }, ...K, { t: r3(b - a), ...last }]; };
/** Keeps only the part of a clip between two moments (seconds after it begins). */
export function keep(c, a, b) {
  a = clamp(a, 0, c.dur); b = clamp(b, a, c.dur); const whole = c.dur, S = ramp(c, 1) * whole, sa = ramp(c, a / whole) * whole, sb = ramp(c, b / whole) * whole;
  cutKeys(c, a, b);
  if (c.curve) { const at = (u) => speedAt(c, u), ua = a / whole, ub = b / whole, L = [[0, at(ua)], ...c.curve.filter(([u]) => u > ua && u < ub).map(([u, v]) => [(u - ua) / (ub - ua), v]), [1, at(ub)]]; c.curve = L; }
  if (c.freeze == null && (c.kind === "video" || c.kind === "sound")) c.from = r3((c.from || 0) + (c.rev ? S - sb : sa));
  if (c.words?.length) c.words = c.words.filter((w) => w[1] > a && w[0] < b).map(([s, e, w]) => [r3(Math.max(0, s - a)), r3(Math.min(b, e) - a), w]);
  c.dur = r3(b - a); return c;
}
const copy = (o) => JSON.parse(JSON.stringify(o));
/** Cuts a clip in two at time t of the video. Gives back the second half, or null when the cut is too near an end. */
export function split(p, id, t) {
  const f = find(p, id); if (!f) return null; const rel = t - f.at; if (rel < MIN || rel > f.c.dur - MIN) return null;
  const b = copy(f.c); b.id = uid(id[0]); const A = f.c; if (A.anim) { b.anim = { ...A.anim }; delete b.anim.in; A.anim = { ...A.anim }; delete A.anim.out; } delete A.fadeOut; delete b.fadeIn; const tr = A.tr; delete A.tr; if (tr) b.tr = tr;
  if (A.kind === "cap" && !A.words?.length) { const w = A.text.split(/\s+/), n = clamp(Math.round((w.length * rel) / A.dur), 1, Math.max(1, w.length - 1)); A.text = w.slice(0, n).join(" "); b.text = w.slice(n).join(" ") || A.text; }
  keep(b, rel, b.dur); keep(A, 0, rel); if (A.kind === "cap" && A.words?.length) { A.text = A.words.map((w) => w[2]).join(" "); b.text = b.words.map((w) => w[2]).join(" "); }
  if (f.main) p.main.splice(f.i + 1, 0, b); else { b.at = r3(t); p.items.push(b); } return b;
}
export function remove(p, id) {
  const f = find(p, id); if (!f) return false;
  if (!f.main) { p.items.splice(f.i, 1); return true; }
  p.main.splice(f.i, 1); const end = f.at + f.c.dur;
  if (p.link !== false) { p.items = p.items.filter((x) => x.kind === "sound" || !(x.at >= f.at - 1e-3 && endOf(x) <= end + 1e-3 && x.kind === "cap")); for (const x of p.items) if (x.at >= end - 1e-3) x.at = r3(x.at - f.c.dur); else if (x.at > f.at) x.at = r3(f.at); }
  if (f.i === p.main.length && f.i) delete p.main[f.i - 1].tr; return true;
}
/** The most a clip can be drawn out at one end, in seconds on the line. */
export function room(p, c, side) {
  if (c.freeze != null || !["video", "sound"].includes(c.kind) || c.make || c.loop) return Infinity; const m = p.media[c.media]; if (!m?.dur) return Infinity;
  const head = c.from || 0, tail = Math.max(0, m.dur - head - used(c)), left = c.rev ? tail : head, right = c.rev ? head : tail; return (side === "l" ? left : right) / speedAt(c, side === "l" ? 0 : 1);
}
/** Draws an end of a clip in or out by `by` seconds. Positive moves it to the right. */
export function trim(p, id, side, by) {
  const f = find(p, id); if (!f) return 0; const c = f.c, out = room(p, c, side); let d = r3(by);
  if (side === "l") d = clamp(d, -out, c.dur - MIN); else d = clamp(d, MIN - c.dur, out);
  if (!f.main && side === "l") d = Math.max(d, -c.at); if (!d) return 0; const end = f.at + c.dur;
  if (side === "l") { if (d > 0) keep(c, d, c.dur); else { const k = speedAt(c, 0); if (c.freeze == null && ["video", "sound"].includes(c.kind) && !c.make && !c.loop && !c.rev) c.from = r3(Math.max(0, (c.from || 0) + d * k)); grow(c, -d, "l"); } if (f.main) ripple(p, f.at + Math.max(0, d), -d); else c.at = r3(c.at + d); }
  else { if (d < 0) keep(c, 0, c.dur + d); else { if (c.rev && c.freeze == null) c.from = r3(Math.max(0, (c.from || 0) - d * speedAt(c, 1))); grow(c, d, "r"); } if (f.main) ripple(p, end - 1e-3, d); }
  return d;
}
function grow(c, by, side) { const old = c.dur; if (c.curve) { const k = old / (old + by); c.curve = side === "l" ? [[0, c.curve[0][1]], ...c.curve.map(([u, v]) => [1 - (1 - u) * k, v])] : [...c.curve.map(([u, v]) => [u * k, v]), [1, c.curve[c.curve.length - 1][1]]]; } if (side === "l") { for (const k of c.keys || []) k.t = r3(k.t + by); if (c.words) c.words = c.words.map(([a, b, w]) => [r3(a + by), r3(b + by), w]); } c.dur = r3(old + by); }
export function setSpeed(p, id, speed, curve = null) {
  const f = find(p, id); if (!f) return; const c = f.c, S = c.freeze != null ? c.dur : used(c), old = c.dur, end = f.at + old; if (curve) c.curve = copy(curve); else delete c.curve; c.speed = curve ? 1 : clamp(speed, 0.1, 16);
  const nd = r3(Math.max(MIN, S / ramp(c, 1))); const k = nd / old; for (const x of c.keys || []) x.t = r3(x.t * k); c.dur = nd;
  if (f.main && p.link !== false) for (const x of p.items) if (x.at >= end - 1e-3) x.at = r3(x.at + nd - old); else if (x.at > f.at) x.at = r3(f.at + (x.at - f.at) * k);
}
export function moveMain(p, id, to) {
  const i = p.main.findIndex((c) => c.id === id); if (i < 0) return; to = clamp(to, 0, p.main.length - 1); if (to === i) return;
  const S = starts(p), own = p.link === false ? [] : p.items.map((x) => { const j = p.main.findIndex((c, n) => x.at >= S[n] - 1e-3 && x.at < S[n] + c.dur - 1e-3); return j < 0 || x.kind === "sound" ? null : [x, p.main[j].id, x.at - S[j]]; }).filter(Boolean);
  p.main.splice(to, 0, p.main.splice(i, 1)[0]); delete p.main[p.main.length - 1].tr; const N = starts(p); for (const [x, cid, rel] of own) x.at = r3(N[p.main.findIndex((c) => c.id === cid)] + rel);
}
export function moveItem(p, id, at, row = null) { const f = find(p, id); if (!f || f.main) return; f.c.at = r3(Math.max(0, at)); const want = row ?? f.c.row ?? 0, busy = p.items.some((x) => x.id !== id && LANES[x.kind] === LANES[f.c.kind] && (x.row || 0) === want && x.at < endOf(f.c) - 1e-3 && endOf(x) > f.c.at + 1e-3); f.c.row = busy ? freeRow(p, f.c) : Math.max(0, want); }
export function duplicate(p, id) { const f = find(p, id); if (!f) return null; const b = copy(f.c); b.id = uid(id[0]); if (f.main) { delete b.tr; insertMain(p, b, f.i + 1); } else { b.at = endOf(f.c); b.row = freeRow(p, b); p.items.push(b); } return b; }
/** Holds one picture still for a while: at time t of a main clip. */
export function freeze(p, id, t, dur = 2) {
  const f = find(p, id); if (!f || f.c.kind !== "video" || f.c.freeze != null) return null; const rel = clamp(t - f.at, 0, f.c.dur), b = copy(f.c); b.id = uid("c"); b.freeze = r3(srcAt(f.c, rel, p.media[f.c.media]?.dur)); b.dur = dur; b.mute = true; delete b.tr; delete b.keys; delete b.curve; delete b.anim;
  if (!f.main) { b.at = t; b.row = freeRow(p, b); p.items.push(b); return b; }
  const half = split(p, id, t); insertMain(p, b, half ? f.i + 1 : rel < f.c.dur / 2 ? f.i : f.i + 1); return b;
}
/** Takes a stretch of time out of the whole video: picture, sound, words and all. */
export function cutOut(p, a, b) {
  a = Math.max(0, r3(a)); b = r3(Math.min(b, duration(p))); if (b - a < 0.02) return 0; const len = b - a, S = starts(p), next = [];
  p.main.forEach((c, i) => {
    const s = S[i], e = s + c.dur; if (e <= a + 1e-3 || s >= b - 1e-3) return next.push(c);
    const left = a - s, right = e - b; if (left >= MIN && right >= MIN) { const d = copy(c); d.id = uid("c"); keep(d, b - s, d.dur); const tr = c.tr; delete c.tr; if (tr) d.tr = tr; keep(c, 0, left); next.push(c, d); }
    else if (left >= MIN) { keep(c, 0, left); next.push(c); } else if (right >= MIN) { keep(c, b - s, c.dur); next.push(c); }
  }); p.main = next;
  const items = [];
  for (const x of p.items) {
    const e = endOf(x); if (e <= a + 1e-3) { items.push(x); continue; } if (x.at >= b - 1e-3) { x.at = r3(x.at - len); items.push(x); continue; }
    if (x.kind === "sound" && (x.bed || x.make)) { x.dur = r3(Math.max(MIN, x.dur - (Math.min(e, b) - Math.max(x.at, a)))); if (x.at > a) x.at = a; items.push(x); continue; }
    const L = a - x.at, R = e - b; if (L >= MIN && R >= MIN) { const d = copy(x); d.id = uid("i"); keep(d, b - x.at, d.dur); d.at = a; keep(x, 0, L); items.push(x, d); } else if (L >= MIN) { keep(x, 0, L); items.push(x); } else if (R >= MIN) { keep(x, b - x.at, x.dur); x.at = a; items.push(x); }
  }
  p.items = items; return len;
}
/** Moves the sound of a video clip to a line of its own. */
export function detach(p, id) { const f = find(p, id), c = f?.c; if (!c || c.kind !== "video" || !p.media[c.media]?.audio || c.mute || c.freeze != null) return null; const s = { kind: "sound", media: c.media, at: f.at, dur: c.dur, from: c.from || 0, speed: c.speed || 1, vol: c.vol ?? 1, name: "Sound of " + (p.media[c.media].name || "clip") }; if (c.curve) s.curve = copy(c.curve); if (c.rev) s.rev = true; if (c.voice) s.voice = copy(c.voice); c.mute = true; return addItem(p, s); }
export function toOver(p, id) { const f = find(p, id); if (!f?.main) return null; remove(p, id); const c = f.c; delete c.tr; c.at = f.at; c.id = "i" + c.id.slice(1); c.s = 0.5; c.fit = "fit"; return addItem(p, c); }
export function toMain(p, id) { const f = find(p, id); if (!f || f.main || !["video", "pic"].includes(f.c.kind)) return null; p.items.splice(f.i, 1); const c = f.c, i = mainAt(p, c.at); delete c.row; delete c.at; Object.assign(c, { id: "c" + c.id.slice(1), x: 0, y: 0, s: 1, r: 0 }); return insertMain(p, c, i < 0 ? 0 : i + 1); }

/** Moments a finger can catch on: ends of clips and items, beats, and the playhead. */
export function snaps(p, but = null) { const o = new Set([0, duration(p)]); starts(p).forEach((s, i) => { if (p.main[i].id !== but) { o.add(s); o.add(r3(s + p.main[i].dur)); } }); for (const x of p.items) { if (x.id === but) continue; o.add(x.at); o.add(endOf(x)); for (const b of x.beats || []) { const t = r3(x.at + (b - (x.from || 0)) / (x.speed || 1)); if (t > x.at && t < endOf(x)) o.add(t); } } return [...o].sort((a, b) => a - b); }
export function snap(t, L, near) { let best = t, d = near; for (const x of L) if (Math.abs(x - t) < d) { d = Math.abs(x - t); best = x; } return best; }

/* ---------- going back ---------- */
export class History {
  constructor(p) { this.now = JSON.stringify(p); this.back = []; this.fwd = []; }
  /** Notes the project as it is now. Changes with the same tag that follow each other quickly count as one. */
  note(p, tag = "") { const s = JSON.stringify(p); if (s === this.now) return false; const t = Date.now(); if (!(tag && tag === this.tag && t - this.at < 900)) { this.back.push(this.now); if (this.back.length > 120) this.back.shift(); } this.now = s; this.fwd = []; this.tag = tag; this.at = t; return true; }
  undo() { if (!this.back.length) return null; this.fwd.push(this.now); this.now = this.back.pop(); this.tag = ""; return JSON.parse(this.now); }
  redo() { if (!this.fwd.length) return null; this.back.push(this.now); this.now = this.fwd.pop(); this.tag = ""; return JSON.parse(this.now); }
}

/** A project that came from a file or an older version, made safe: unknown things go, numbers stay in bounds. */
export function tidy(j) {
  if (!j || typeof j !== "object" || !Array.isArray(j.main) || !Array.isArray(j.items)) throw new Error("This file is not a Simcut project.");
  if ((j.v || 1) > VERSION) throw new Error("This project was made with a newer Simrah. Update the app first.");
  const p = { ...newProject(), ...copy(j) }, num = (v, a, b, d) => (Number.isFinite(+v) ? clamp(+v, a, b) : d); p.name = String(p.name || "Video").slice(0, 80); if (!RATIOS[p.ratio]) p.ratio = "9:16"; if (!RATES.includes(p.fps)) p.fps = 30; if (!p.media || typeof p.media !== "object") p.media = {};
  const ok = (c) => c && typeof c === "object" && LANES[c.kind] && Number.isFinite(+c.dur) && +c.dur > 0 && (!["video", "pic"].includes(c.kind) || p.media[c.media]), fix = (c) => { c.id = /^[a-z0-9]{3,40}$/.test(c.id) ? c.id : uid(); c.dur = r3(num(c.dur, MIN, 36000, 3)); if (c.at != null) c.at = r3(num(c.at, 0, 36000, 0)); for (const [k, a, b] of [["speed", 0.1, 16], ["vol", 0, 4], ["s", 0.02, 20], ["op", 0, 1], ["x", -4, 4], ["y", -4, 4], ["from", 0, 1e6]]) if (c[k] != null) c[k] = num(c[k], a, b, 1); if (c.text != null) c.text = String(c.text).slice(0, 2000); return c; };
  p.main = p.main.filter((c) => ok(c) && ["video", "pic"].includes(c.kind)).slice(0, 2000).map(fix); p.items = p.items.filter(ok).slice(0, 5000).map((c) => { c.at ??= 0; return fix(c); }); return p;
}

/* ---------- export in pieces ---------- */
export function hash(s) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); }
/** The video as pieces of about three seconds: [first frame, frame after the last]. A piece never crosses a moment in `at`, where a new file begins. */
export function pieces(total, fps, at = [], len = 3) { const n = Math.max(1, Math.round(total * fps)), stops = [...at.map((t) => Math.round(t * fps)).filter((f) => f > 0 && f < n), n].sort((a, b) => a - b), o = []; let a = 0; for (const z of stops) while (a < z) { let b = Math.min(z, a + len * fps); if (z - b < fps / 2) b = z; o.push([a, b]); a = b; } return o; }
/** What a piece shows, as one short name. When nothing in it changed, its name is the same and it need not be made again. */
export function pieceKey(p, [a, b], out) {
  const t0 = a / p.fps, t1 = b / p.fps, S = starts(p), rel = (n) => r3(n - t0), near = [];
  p.main.forEach((c, i) => { const pad = Math.max(c.tr?.d || 0, p.main[i - 1]?.tr?.d || 0) / 2; if (S[i] < t1 + pad + 1e-3 && S[i] + c.dur > t0 - pad - 1e-3) near.push([rel(S[i]), c]); });
  const it = p.items.filter((x) => x.kind !== "sound" && x.at < t1 && endOf(x) > t0).map((x) => [rel(x.at), x]), caps = it.some(([, x]) => x.kind === "cap") ? p.cap : 0;
  return hash(JSON.stringify([VERSION, out, p.ratio, p.fps, p.bg, near, it, caps, b - a, it.some(([, x]) => x.whole) ? [t0, duration(p)] : 0, it.some(([, x]) => x.kind === "fx") ? p.items.filter((x) => x.kind === "sound" && x.beats?.length && x.at < t1 && endOf(x) > t0).map((x) => [rel(x.at), x.dur, x.from, x.speed, x.loop0, x.beats.length, x.beats[0]]) : 0]));
}
