// v3.6 Simrah Player, the editor: what an edit is, as plain numbers. Nothing here touches the screen or the files, so it can be tested
// on its own. The files come one after another on one line ("the source line"); `keep` says which stretches of it stay. The original is
// never changed: taking a cut back is only changing `keep` again.
import { MIN, RATIOS, newProject, uid } from "../cut/model.js";

const r3 = (n) => Math.round(n * 1000) / 1000, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const EVEN = { ex: 0, co: 0, sa: 0, te: 0, sp: 0, vi: 0 };
export const SHAPES = { own: "As it is", "9:16": "Tall", "1:1": "Square", "4:5": "Post", "16:9": "Wide" };

/** A fresh edit of one file. m = what Simcut knows about the file (cut/media.js). */
export const begin = (m, name) => ({ v: 1, kind: m.kind === "sound" ? "sound" : "video", name: name || m.name || "Untitled", src: [src(m)], keep: [[0, r3(m.dur)]], gain: [], speed: 1, tone: true, rev: false, shape: "own", fill: false, turn: 0, flip: false, crop: [0, 0, 1, 1], look: null, adj: {}, mix: { vol: 1, mute: false, clean: 0, clear: false, fx: "", pitch: 0, mid: 0, eq: [0, 0, 0, 0, 0], fadeIn: 0, fadeOut: 0, level: false }, music: null, title: null, subs: null });
const src = (m) => ({ id: m.id, dur: r3(m.dur), w: m.w || 0, h: m.h || 0, name: m.name });

/** Where each file begins on the source line, and how long the line is. */
export const starts = (d) => { let t = 0; return d.src.map((s) => { const a = t; t = r3(t + s.dur); return a; }); };
export const whole = (d) => r3(d.src.reduce((t, s) => t + s.dur, 0));
/** Seconds that stay, before speed; and how long the finished work is. */
export const kept = (d) => r3(d.keep.reduce((t, [a, b]) => t + b - a, 0));
export const total = (d) => r3(kept(d) / d.speed);

const tidy = (L) => { const o = []; for (const [a, b] of L.map(([x, y]) => [r3(x), r3(y)]).filter(([x, y]) => y - x >= 0.02).sort((x, y) => x[0] - y[0])) { const z = o.at(-1); if (z && a <= z[1] + 0.001) z[1] = Math.max(z[1], b); else o.push([a, b]); } return o; };
const minus = (L, a, b) => L.flatMap(([x, y]) => (y <= a || x >= b ? [[x, y]] : [[x, Math.min(y, a)], [Math.max(x, b), y]])).filter(([x, y]) => y - x >= 0.02);
/** Takes a stretch out. False when nothing would be left. */
export function cut(d, a, b) { const L = tidy(minus(d.keep, a, b)); if (!L.length || L.reduce((t, [x, y]) => t + y - x, 0) < MIN) return false; d.keep = L; return true; }
/** Leaves only this stretch. False when it holds nothing. */
export function only(d, a, b) { const L = tidy(d.keep.map(([x, y]) => [Math.max(x, a), Math.min(y, b)])); if (!L.length || L.reduce((t, [x, y]) => t + y - x, 0) < MIN) return false; d.keep = L; return true; }
/** Brings a stretch back. */
export function back(d, a, b) { d.keep = tidy([...d.keep, [clamp(a, 0, whole(d)), clamp(b, 0, whole(d))]]); }
/** The stretches that were taken out. */
export function gone(d) { const o = []; let t = 0; for (const [a, b] of d.keep) { if (a - t >= 0.02) o.push([t, a]); t = b; } if (whole(d) - t >= 0.02) o.push([t, whole(d)]); return o; }
export const isKept = (d, t) => d.keep.some(([a, b]) => t >= a - 1e-6 && t < b - 1e-6);

/** Louder, softer or silent for one stretch only. v = 1 puts it back. */
export function loud(d, a, b, v) { const L = d.gain.flatMap(([x, y, g]) => (y <= a || x >= b ? [[x, y, g]] : [[x, Math.min(y, a), g], [Math.max(x, b), y, g]])).filter(([x, y]) => y - x >= 0.02); if (v !== 1) L.push([r3(a), r3(b), v]); d.gain = L.sort((x, y) => x[0] - y[0]); }
export const gainAt = (d, t) => d.gain.find(([a, b]) => t >= a && t < b)?.[2] ?? 1;

/** From a second on the source line to the second of the finished work, and the other way. */
export function toDone(d, t) { let s = 0; for (const [a, b] of d.keep) { if (t < a) break; s += Math.min(t, b) - a; } const n = s / d.speed; return r3(d.rev ? total(d) - n : n); }
export function toLine(d, t) { let left = (d.rev ? total(d) - t : t) * d.speed; for (const [a, b] of d.keep) { if (left <= b - a + 1e-6) return r3(a + Math.max(0, left)); left -= b - a; } return d.keep.at(-1)?.[1] ?? 0; }

/** Adds a file at the end of the line, or before everything. */
export function join(d, m, first = false) { const w = whole(d), s = src(m); if (!first) { d.src.push(s); d.keep = tidy([...d.keep, [w, w + s.dur]]); return; } d.src.unshift(s); const by = ([a, b, ...x]) => [r3(a + s.dur), r3(b + s.dur), ...x]; d.keep = tidy([[0, s.dur], ...d.keep.map(by)]); d.gain = d.gain.map(by); if (d.subs) d.subs = d.subs.map((c) => ({ ...c, at: r3(c.at + s.dur) })); }
/** Takes the quiet stretches out. L = [[from, to]] on the source line, already with a little air left at each end. */
export function unpause(d, L) { const was = JSON.stringify(d.keep); let n = 0; for (const [a, b] of L) if (cut(d, a, b)) n++; if (was === JSON.stringify(d.keep)) n = 0; return n; }

/** The stretches that stay, cut where a file ends and where the loudness changes: { id, from, dur, g, at }. */
export function pieces(d) {
  const S = starts(d), marks = [...S, ...d.gain.flatMap(([a, b]) => [a, b])], o = []; for (const [a, b] of d.keep) { const m = [a, ...marks.filter((x) => x > a + 0.02 && x < b - 0.02).sort((x, y) => x - y), b]; for (let i = 0; i + 1 < m.length; i++) { const k = S.findLastIndex((x) => m[i] >= x - 0.001), s = d.src[k]; const from = r3(Math.max(0, m[i] - S[k])), dur = r3(Math.min(m[i + 1] - m[i], s.dur - from)); if (dur >= 0.02) o.push({ id: s.id, from, dur, g: gainAt(d, (m[i] + m[i + 1]) / 2), at: m[i] }); } } return o;
}

const plain = (d) => { const m = d.mix; return m.vol === 1 && !m.mute && !m.clean && !m.clear && !m.fx && !m.pitch && !m.mid && !m.eq.some((g) => g) && !m.fadeIn && !m.fadeOut && !m.level && !d.gain.length; };
/** Whether the picture and the sound are untouched, so that the file can be copied as it is, with nothing lost. */
export const untouched = (d) => plain(d) && d.speed === 1 && !d.rev && !d.music && !d.title && !d.subs && d.src.length === 1 && (d.kind === "sound" || (d.shape === "own" && !d.turn && !d.flip && !d.look && !Object.values(d.adj).some((v) => v) && d.crop.join() === "0,0,1,1"));

/** The shape of the finished picture, as two sides. */
export function shapeOf(d) { const s = d.src.find((x) => x.w) || { w: 16, h: 9 }; if (RATIOS[d.shape]) return d.shape; let w = s.w * d.crop[2], h = s.h * d.crop[3]; if (d.turn % 180) [w, h] = [h, w]; const k = Math.min(1, 9999 / Math.max(w, h)); return `${Math.max(1, Math.round(w * k))}:${Math.max(1, Math.round(h * k))}`; }
/** The edit as a Simcut project, which the preview and the export both read. raw = with nothing taken out, for looking at a moment that is cut. */
export function build(d, media, { raw = false } = {}) {
  const p = newProject(d.name, shapeOf(d)), one = raw ? { ...d, keep: [[0, whole(d)]], rev: false } : d, m = d.mix, v = { ...(m.clean ? { clean: m.clean } : {}), ...(m.clear ? { clear: true } : {}), ...(m.fx ? { fx: m.fx } : {}), ...(m.pitch ? { pitch: m.pitch } : {}), ...(m.mid ? { mid: m.mid } : {}), ...(m.eq.some((g) => g) ? { eq: [...m.eq] } : {}) }, [W, H] = p.ratio.split(":").map(Number);
  p.id = "player-" + (d.id || "one"); p.media = media; p.bg = { kind: d.fill ? "color" : "blur", v: "#000000" }; p.master = { level: !!m.level, duck: true }; p.fps = clamp(media[d.src[0].id]?.fps || 30, 12, 60);
  let L = pieces(one); if (one.rev) L = L.reverse(); let t = 0;
  L.forEach((x, i) => {
    const f = media[x.id], c = { id: uid("c"), media: x.id, from: x.from, dur: Math.max(MIN / 2, r3(x.dur / d.speed)), speed: d.speed, vol: m.vol * x.g, voice: v, ...(d.tone ? {} : { tone: false }), ...(one.rev ? { rev: true } : {}), ...(m.mute || m.vol * x.g === 0 ? { mute: true } : {}), ...(i === 0 && m.fadeIn ? { fadeIn: m.fadeIn } : {}), ...(i === L.length - 1 && m.fadeOut ? { fadeOut: m.fadeOut } : {}) };
    if (d.kind === "sound") p.items.push({ ...c, kind: "sound", at: r3(t), row: 0 });
    else { const w = f.w * d.crop[2], h = f.h * d.crop[3], up = (a, b) => (d.fill ? Math.max(W / a, H / b) : Math.min(W / a, H / b)); p.main.push({ ...c, kind: f.kind === "pic" ? "pic" : "video", crop: [...d.crop], fit: d.fill ? "fill" : "fit", r: d.turn, s: d.turn % 180 ? up(h, w) / up(w, h) : 1, x: 0, y: 0, ...(d.flip ? { flipX: true } : {}), ...(d.look ? { look: d.look } : {}), ...(Object.values(d.adj).some((q) => q) ? { adj: { ...d.adj } } : {}) }); }
    t = r3(t + c.dur);
  });
  const end = Math.max(MIN, t);
  if (d.music) p.items.push({ id: "imusic", kind: "sound", row: 1, at: 0, dur: end, from: 0, vol: d.music.vol ?? 0.5, loop: true, bed: d.music.duck !== false, fadeOut: Math.min(2, end / 4), fadeIn: 0.3, ...(d.music.make ? { make: d.music.make } : { media: d.music.id }) });
  if (d.title?.text) p.items.push({ id: "ititle", kind: "text", row: 0, text: d.title.text, look2: d.title.look || "bold", size: d.title.size || 0.08, x: 0, y: { top: -0.36, middle: 0, foot: 0.34 }[d.title.where] ?? -0.36, at: 0, dur: d.title.all ? end : Math.min(end, 4), ...(d.title.all ? {} : { anim: { in: { n: "rise", d: 0.5 }, out: { n: "fade", d: 0.4 } } }) });
  if (d.subs) for (const c of d.subs) for (const [a, b] of raw ? [[0, whole(d)]] : d.keep) { const x = Math.max(a, c.at), y = Math.min(b, c.at + c.dur); if (y - x < 0.1) continue; const at = raw ? x / d.speed : toDone(d, d.rev ? y - 0.001 : x + 0.001); p.items.push({ id: uid("k"), kind: "cap", row: 0, text: c.text, at: r3(at), dur: r3((y - x) / d.speed) }); }
  return p;
}

/** Steps back and forward. */
export class Steps { constructor(d) { this.L = [JSON.stringify(d)]; this.i = 0; } add(d) { const s = JSON.stringify(d); if (s === this.L[this.i]) return false; this.L.splice(this.i + 1); this.L.push(s); if (this.L.length > 80) this.L.shift(); this.i = this.L.length - 1; return true; } get canBack() { return this.i > 0; } get canOn() { return this.i < this.L.length - 1; } go(by) { this.i = clamp(this.i + by, 0, this.L.length - 1); return JSON.parse(this.L[this.i]); } }
