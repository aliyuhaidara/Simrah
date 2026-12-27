// v3.5 Simcut: all the sound of a video put together. The preview and the finished file use this same mixer, piece after piece.
import { Limiter, SR, tail } from "./dsp.js";
import { hash, ramp, used, voices } from "./model.js";
import { store } from "./media.js";

/* ---------- the worker ---------- */
let W = null, seq = 0; const wait = new Map();
export function ear(what, arg, move = []) { if (!W) { W = new Worker(new URL("./ear.js", import.meta.url), { type: "module" }); W.onmessage = ({ data }) => { const p = wait.get(data.id); wait.delete(data.id); data.e ? p?.no(new Error(data.e)) : p?.ok(data.r); }; W.onerror = () => { for (const p of wait.values()) p.no(new Error("The sound could not be worked out.")); wait.clear(); W = null; }; } const id = ++seq; return new Promise((ok, no) => { wait.set(id, { ok, no }); W.postMessage({ id, what, arg }, move); }); }
const made = new Map();
/** Music, nature or a short sound by its name. Made once and remembered. */
export function maker(name, seed = 1) { const k = name + ":" + seed; let m = made.get(k); if (!m) { m = ear("make", { name, seed }).catch((e) => { made.delete(k); throw e; }); made.set(k, m); if (made.size > 8) made.delete(made.keys().next().value); } return m; }
/** What the steady noise of a file is like. Listened to in twelve places, once. */
export async function noiseOf(shelf, id) { shelf.noise ||= new Map(); if (!shelf.noise.has(id)) shelf.noise.set(id, (async () => { const old = await store.get("extra", "noise:" + id).catch(() => null); if (old) return old; const d = shelf.media(id).dur, n = Math.min(12, Math.ceil(d / 1.5)), x = new Float32Array(Math.round(n * 1.5 * SR)); for (let i = 0; i < n; i++) { const [L] = await shelf.read(id, n > 1 ? (i * Math.max(0, d - 1.5)) / (n - 1) : 0, Math.round(1.5 * SR)); x.set(L.subarray(0, x.length - Math.round(i * 1.5 * SR)), Math.round(i * 1.5 * SR)); } const r = await ear("noise", { x }, [x.buffer]); if (r) await store.put("extra", "noise:" + id, r).catch(() => {}); return r; })()); return shelf.noise.get(id); }
/** One side of the whole sound of a file, for finding beats, pauses and loudness. At most half an hour. */
export async function hear(shelf, id, from = 0, dur = Infinity) { const m = shelf.media(id), d = Math.min(dur, m.dur - from, 1800), x = new Float32Array(Math.max(1, Math.round(d * SR))); for (let k = 0; k < x.length; k += 4 * SR) { const [L] = await shelf.read(id, from + k / SR, Math.min(4 * SR, x.length - k)); x.set(L, k); } return x; }

const smooth = (a, b, v) => { const u = Math.min(1, Math.max(0, (v - a) / (b - a))); return u * u * (3 - 2 * u); };
export class Mixer {
  constructor(shelf) { this.shelf = shelf; this.done = new Map(); this.reset(); }
  reset() { this.lim = new Limiter(); this.env = 0; this.duck = 1; }
  /** The sound of one clip from a to b seconds after it begins, with speed, cleaning and voice already in it. */
  async part(c, a, b) {
    const n = Math.round((b - a) * SR); if (c.make) { const m = await maker(c.make, c.seed || 1), N = m.L.length, L = new Float32Array(n), R = new Float32Array(n), off = Math.round(((c.from || 0) + a) * SR); for (let i = 0; i < n; i++) { const k = off + i; if (!m.loop && k >= N) break; const q = k % N; L[i] = m.L[q]; R[i] = m.R[q]; } return [L, R]; }
    const m = this.shelf.media(c.media); if (!m) return null; const v = c.voice || {}, eq = v.eq?.some((g) => g), plain = !v.fx && !v.clean && !v.clear && !v.pitch && !v.mid && !eq && !c.rev && !c.curve && (c.speed || 1) === 1;
    if (plain) { if (!c.loop) return this.shelf.read(c.media, (c.from || 0) + a, n); const L = new Float32Array(n), R = new Float32Array(n), D = m.dur - 0.02; let i = 0; while (i < n) { const t = ((c.from || 0) + a + i / SR) % D, k = Math.min(n - i, Math.max(1, Math.round((D - t) * SR))); const [x, y] = await this.shelf.read(c.media, t, k); L.set(x, i); R.set(y, i); i += k; } return [L, R]; }
    // with changes: in stretches of four seconds, each worked out once, with a little before and after so that they join without a seam
    const S = 4, name = hash(JSON.stringify([c.media, c.from, c.dur, c.speed, c.curve, c.rev, v, c.tone])), L = new Float32Array(n), R = new Float32Array(n), A = Math.round(a * SR), J = Math.round(0.02 * SR);
    for (let k = Math.floor(a / S); k * S < b; k++) { if (k < 0) continue; const P = await this.stretchOf(c, m, name, k, S); if (!P) continue; const s0 = k * S * SR; for (const [x, o] of [[P[0], L], [P[1] || P[0], R]]) for (let i = Math.max(0, A - s0); i < x.length; i++) { const q = s0 + i - A; if (q >= n) break; if (q >= 0) o[q] += x[i] * (k && i < J ? i / J : 1) * (i >= S * SR ? 1 - (i - S * SR) / J : 1); } } return [L, R];
  }
  stretchOf(c, m, name, k, S) {
    const key = name + k; let r = this.done.get(key); if (r) return r; r = (async () => {
      const v = c.voice || {}, a = k * S, b = Math.min(c.dur, a + S + 0.02); if (a >= c.dur) return null; const pre = 0.1 + tail(v.fx), t0 = Math.max(0, a - pre), t1 = Math.min(c.dur, b + 0.08), u = (t) => c.dur * ramp(c, t / c.dur), whole = used(c), from = c.from || 0, s0 = u(t0), s1 = u(t1), lo = c.rev ? from + whole - s1 : from + s0, len = Math.max(0.02, s1 - s0) + 0.06, x = await this.shelf.read(c.media, lo - 0.03, Math.round(len * SR)), one = x[0] === x[1], n = Math.round((t1 - t0) * SR);
      const straight = !c.curve && (c.speed || 1) === 1, map = straight ? null : Array.from({ length: 41 }, (_, i) => { const t = t0 + ((t1 - t0) * i) / 40; return [(t - t0) * SR, (u(t) - s0 + 0.03) * SR]; }), noise = v.clean ? await noiseOf(this.shelf, c.media) : null, off = straight ? Math.round(0.03 * SR) : 0;
      return ear("work", { x: (one ? [x[0]] : x).map((y) => Float32Array.from(y)), n, map, rev: !!c.rev, noise, clean: v.clean || 0, clearer: !!v.clear, voice: v.fx || "", pitch: v.pitch || 0, mid: v.mid || 0, eq: v.eq?.some((g) => g) ? v.eq : null, tone: c.tone !== false, cut: [off + Math.round((a - t0) * SR), off + Math.round((b - t0) * SR)] });
    })().catch((e) => { this.done.delete(key); throw e; }); this.done.set(key, r); while (this.done.size > 24) this.done.delete(this.done.keys().next().value); return r;
  }
  /** Seconds t0 to t0 + n/48000 of the whole video: [left, right]. */
  async render(p, t0, n, { solo = null } = {}) {
    const L = new Float32Array(n), R = new Float32Array(n), bL = new Float32Array(n), bR = new Float32Array(n), t1 = t0 + n / SR; let beds = false;
    await Promise.all(voices(p).map(async ({ c, at, dur, main }) => {
      if (solo && c.id !== solo) return; const s = Math.max(t0, at), e = Math.min(t1, at + dur); if (e - s < 1 / SR) return; const rs = s - at, re = e - at, X = main ? this.soft(p, c) : [0, 0], P = await this.part(c, rs, re).catch((x) => { this.fault = x; return null; }); if (!P) return; const o = Math.round((at + rs - t0) * SR), g = (c.vol ?? 1) * (c.gain || 1), fi = Math.max(c.fadeIn || 0, X[0], 0.006), fo = Math.max(c.fadeOut || 0, X[1], 0.006), bed = !!c.bed; if (bed) beds = true; const l = bed ? bL : L, r = bed ? bR : R;
      for (let i = 0, k = o; i < P[0].length && k < n; i++, k++) { if (k < 0) continue; const t = rs + i / SR; let q = g; if (t < fi) q *= t / fi; if (t > dur - fo) q *= Math.max(0, (dur - t) / fo); l[k] += P[0][i] * q; r[k] += P[1][i] * q; }
    }));
    if (beds) { const on = p.master?.duck !== false, up = Math.exp(-1 / (SR * 0.03)), dn = Math.exp(-1 / (SR * 0.35)), qd = Math.exp(-1 / (SR * 0.12)), qu = Math.exp(-1 / (SR * 0.6)); let e = this.env, d = this.duck; for (let i = 0; i < n; i++) { if (on) { const a = Math.max(Math.abs(L[i]), Math.abs(R[i])); e = a > e ? up * (e - a) + a : dn * (e - a) + a; const w = 1 - 0.72 * smooth(0.015, 0.07, e); d = w < d ? w + (d - w) * qd : w + (d - w) * qu; } L[i] += bL[i] * d; R[i] += bR[i] * d; } this.env = e; this.duck = on ? d : 1; }
    this.lim.run(L, R); return [L, R];
  }
  /** Where a change joins two main clips, the sound of one goes down and the next comes up, quickly enough not to lose a word. */
  soft(p, c) { const i = p.main.indexOf(c), q = (x) => (x?.tr ? Math.min(0.12, x.tr.d / 2) : 0); return [q(p.main[i - 1]), p.main[i + 1] ? q(c) : 0]; }
}
/** The voices of the video as they are heard along the line, music left out: for pauses, captions and loudness. */
export async function hearLine(p, shelf, { from = 0, to = Infinity, only = null, tell, signal } = {}) {
  const q = { ...p, items: p.items.filter((x) => x.kind === "sound" && !x.bed && !x.make), master: { duck: false } }, end = Math.min(to, voices(q).reduce((m, v) => Math.max(m, v.at + v.dur), 0)), n = Math.max(1, Math.round((end - from) * SR)), out = new Float32Array(n), mix = new Mixer(shelf); for (let k = 0; k < n; k += 2 * SR) { if (signal?.aborted) return null; const m = Math.min(2 * SR, n - k), [L, R] = await mix.render(q, from + k / SR, m, { solo: only }); for (let i = 0; i < m; i++) out[k + i] = (L[i] + R[i]) / 2; tell?.((k + m) / n); } return out;
}
