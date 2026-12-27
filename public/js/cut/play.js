// v3.5 Simcut: puts the picture together for any moment, and plays the project. The export asks the same Painter for every picture.
import { drawCaption, drawSticker, drawText, fonts, standing } from "./ink.js";
import { SR } from "./dsp.js";
import { Stage, standOf } from "./gl.js";
import { Mixer, maker } from "./mix.js";
import { duration, sceneAt, sizeOf, srcAt, starts } from "./model.js";

const PIC = (k) => k === "video" || k === "pic";
/** Cutting a person out of the picture, with the small model that is already on the phone (public/js/docs/vision.js). */
class Matte { constructor() { this.last = new Map(); } async of(id, src, ts) { const e = this.last.get(id); if (e && e.ts === ts) return e; const { personMask } = await import("../docs/vision.js"), c = (this.c ||= document.createElement("canvas")), W = src.videoWidth || src.width, H = src.videoHeight || src.height, k = Math.min(1, 288 / Math.max(W, H)); c.width = Math.max(2, Math.round(W * k)); c.height = Math.max(2, Math.round(H * k)); c.getContext("2d").drawImage(src, 0, 0, c.width, c.height); const m = await personMask(c); if (!m) return null; const near = e && Math.abs(ts - e.ts) < 0.2 && e.w === m.w ? e.data : null, d = m.data; if (near) for (let i = 0; i < d.length; i++) d[i] = d[i] * 0.65 + near[i] * 0.35; const o = e?.canvas || document.createElement("canvas"); if (o.width !== m.w || o.height !== m.h) { o.width = m.w; o.height = m.h; } const x = o.getContext("2d"), im = x.createImageData(m.w, m.h); for (let i = 0; i < d.length; i++) { const v = d[i] * 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; } x.putImageData(im, 0, 0); const r = { ts, canvas: o, data: d, w: m.w, h: m.h }; this.last.set(id, r); return r; } }

/** What steadies a shaky clip: where the picture is moved to at a moment of its file. */
export function steady(c, s) { const S = c.steady; if (!S?.x?.length) return null; const i = Math.max(0, Math.min(S.x.length - 1, (s - S.from) / S.step)), a = Math.floor(i), b = Math.min(S.x.length - 1, a + 1), f = i - a; return { x: S.x[a] + (S.x[b] - S.x[a]) * f, y: S.y[a] + (S.y[b] - S.y[a]) * f, z: S.zoom || 1 }; }

export class Painter {
  constructor(shelf, { canvas, side = 960, light = false } = {}) { this.shelf = shelf; this.stage = new Stage(canvas); this.side = side; this.light = light; this.mat = new Matte(); this.ink = new Map(); this.faults = new Map(); }
  /** The picture for one clip, ready for the graphics chip. */
  async clip(x, extra = null) {
    const { c, rel } = x, st = this.stage, m = this.shelf.media(c.media); if (!m) return null;
    try {
      let src, ts = 0, w = m.w, h = m.h, key = c.id; if (c.kind === "pic") { src = await this.shelf.pic(c.media); key = "p" + c.media; ts = 1; w = src.width; h = src.height; } else { ts = srcAt(c, rel, m.dur); const W = st.w, H = st.h, need = Math.max(W / m.w, H / m.h) * 1.25 * Math.max(1, c.s || 1) * Math.max(m.w, m.h), r = await this.shelf.frames(c, Math.min(this.side, Math.max(160, need)), this.light), f = await r.at(ts); if (!f) return null; src = f.src; ts = f.ts; w = src.videoWidth || src.width; h = src.videoHeight || src.height; }
      const place = standing(c, rel), L = { tex: st.load(key, src, ts), w, h, c, place, ...extra }; const S = c.kind === "video" ? steady(c, ts) : null; if (S) { L.c = { ...c }; const cr = c.crop || [0, 0, 1, 1], z = 1 / S.z; L.c.crop = [Math.min(1 - cr[2] * z, Math.max(0, cr[0] + (cr[2] * (1 - z)) / 2 - S.x)), Math.min(1 - cr[3] * z, Math.max(0, cr[1] + (cr[3] * (1 - z)) / 2 - S.y)), cr[2] * z, cr[3] * z]; L.place = { ...place }; }
      if (place.wipe) { const q = place.wipe, cr = L.c.crop || [0, 0, 1, 1]; L.c = { ...L.c, mask: { n: "box", x: q > 0 ? (1 - q) / 2 : 1 - (1 + q) / 2, y: 0.5, w: (((1 - Math.abs(q)) / 2) * w * cr[2]) / (h * cr[3]), h: 0.6 } }; }
      if (c.cut?.on) { const k = await this.mat.of(c.id, src, ts); if (k) L.mat = st.load("m" + c.id, k.canvas, k.ts); else this.fault("cut", new Error("The background could not be taken out on this phone. It needs its small engine: open this once with internet.")); } this.faults.delete(c.media); return L;
    } catch (e) { this.fault(c.media, e); return null; }
  }
  fault(k, e) { if (!this.faults.has(k)) { this.faults.set(k, e); console.warn("[simcut]", e); this.onfault?.(e); } }
  /** Chosen words stand still while the video is stopped, so they can be read and moved; coming in and going out is for playing. */
  rest(c) { return c.id === this.still && c.anim && (c.kind === "text" || c.kind === "sticker") ? { ...c, anim: c.anim.loop ? { loop: c.anim.loop } : undefined } : c; }
  /** Words, stickers and captions. */
  words(x, p) {
    const c = this.rest(x.c), { rel } = x, st = this.stage, W = st.w, H = st.h, old = this.ink.get(c.id), I = c.kind === "cap" ? drawCaption(c, rel, p.cap, W, H, old) : c.kind === "sticker" ? drawSticker(c, rel, W, H, old) : drawText(c, rel, W, H, old); this.ink.set(c.id, I); if (this.ink.size > 60) this.ink.delete(this.ink.keys().next().value);
    const place = c.kind === "cap" ? { x: 0, y: p.cap.y ?? 0.33, s: 1, r: 0, op: 1 } : standing(c, rel), cc = place.wipe ? { ...c, mask: { n: "box", x: place.wipe > 0 ? (1 - place.wipe) / 2 : 1 - (1 + place.wipe) / 2, y: 0.5, w: (((1 - Math.abs(place.wipe)) / 2) * I.w) / I.h, h: 0.6 } } : c, tex = st.load("i" + c.id, I.canvas, I.stamp); return { tex, w: I.w, h: I.h, c: cc.crop ? { ...cc, crop: null } : cc, place, flat: true, stand: { w: I.w * place.s, h: I.h * place.s, x: W * (0.5 + place.x), y: H * (0.5 + place.y), r: (place.r * Math.PI) / 180 } };
  }
  /** Draws second t of the project on the stage. */
  async paint(p, t, { hide = null } = {}) {
    const S = sceneAt(p, t), [a, b, over] = await Promise.all([S.a && this.clip(S.a), S.b && this.clip(S.b), Promise.all(S.over.filter((x) => x.c.id !== hide).map((x) => this.clip(x)))]), bg = { ...p.bg }; if (bg.kind === "pic") { const m = this.shelf.media(bg.media); if (m) try { const k = await this.shelf.pic(bg.media); bg.tex = this.stage.load("p" + bg.media, k, 1); bg.w = k.width; bg.h = k.height; } catch { bg.kind = "color"; } else bg.kind = "color"; }
    if (this.gone) return; this.stage.draw({ t, bg, a, b, tr: S.tr, k: S.k, top: [...over.filter(Boolean), ...S.text.filter((x) => x.c.id !== hide).map((x) => this.words(x, p))], fx: S.fx.map((x) => ({ ...x, place: standing(x.c, x.rel), beat: this.beat(p, t) })), last: S.caps.map((x) => this.words(x, p)) });
  }
  /** Where something stands on the screen now: { x, y, w, h, r } in points of the stage, r in radians. */
  box(p, c, t, at) { const W = this.stage.w, H = this.stage.h, rel = t - at; if (c.kind === "cap") { const I = this.ink.get(c.id); return I && { x: W / 2, y: H * (0.5 + (p.cap.y ?? 0.33)), w: I.w, h: I.h, r: 0 }; } const q = standing(this.rest(c), rel); if (c.kind === "text" || c.kind === "sticker") { const I = this.ink.get(c.id); return I && { x: W * (0.5 + q.x), y: H * (0.5 + q.y), w: I.w * q.s, h: I.h * q.s, r: (q.r * Math.PI) / 180 }; } if (c.kind === "fx") return c.fx === "hide" || c.fx === "spot" ? { x: W * (0.5 + q.x), y: H * (0.5 + q.y), w: 2 * (c.w ?? 0.16) * q.s * H, h: 2 * (c.h ?? c.w ?? 0.16) * q.s * H, r: (q.r * Math.PI) / 180 } : null; const m = this.shelf.media(c.media); return m && c.kind !== "sound" ? standOf(c, q, m.w, m.h, W, H) : null; }
  /** How near the last beat of the music is: 1 on the beat, going down to 0. */
  beat(p, t) { let near = 9; for (const x of p.items) if (x.kind === "sound" && x.beats?.length && t >= x.at && t < x.at + x.dur) { const s = (t - x.at) * (x.speed || 1) + (x.from || 0), L = x.make && x.loop0 ? s % x.loop0 : s; for (const b of x.beats) { const d = L - b; if (d >= 0 && d < near) near = d; } } return near === 9 ? 0.5 + 0.5 * Math.cos(t * 2 * Math.PI * 1.8) : Math.exp(-near * 6); }
  size(p, q) { const { w, h } = sizeOf(p.ratio, q); this.stage.size(w, h); }
  free() { this.gone = true; this.stage.free(); }
}

/** Plays and shows a project. */
export class Player {
  constructor(shelf, canvas, { get, sel, light = false, q = 540 }) { this.shelf = shelf; this.sel = sel; this.get = get; this.q = q; this.paint = new Painter(shelf, { canvas, side: light ? 640 : 1280, light }); this.mix = new Mixer(shelf); this.t = 0; this.on = false; this.want = null; fonts().then(() => this.show()); this.paint.stage.onback = () => { this.paint.ink.clear(); this.show(); }; }
  size() { this.paint.size(this.get(), this.q); }
  /** Shows the moment t. When asked faster than it can draw, only the latest is drawn. */
  show(t = this.t) { this.t = t; this.want = t; if (!this.busy) this.busy = this.loop().finally(() => { this.busy = null; }); return this.busy; }
  async loop() { while (this.want != null && !this.gone) { const t = this.want; this.want = null; this.size(); this.paint.still = this.on ? null : this.sel?.(); try { await this.paint.paint(this.get(), t, { hide: this.hide }); } catch (e) { console.warn("[simcut]", e); this.paint.onfault?.(e); } this.ondraw?.(t); } }
  context() { if (!this.ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; try { this.ctx = new C({ sampleRate: SR, latencyHint: "playback" }); } catch { this.ctx = new C(); } this.out = this.ctx.createGain(); this.out.connect(this.ctx.destination); } return this.ctx; }
  async play(from = this.t, { to = null, loop = false } = {}) {
    const end = to ?? duration(this.get()); if (!end) return; if (from >= end - 0.03) from = to != null ? from : 0; this.stop(); const run = (this.run = {}); this.on = true; this.onstate?.(true); const ctx = this.context(); await ctx?.resume?.().catch(() => {}); this.mix.reset(); let at = from; this.nodes = []; const N = Math.round(0.4 * SR);
    const push = async (t) => { const [L, R] = await this.mix.render(this.get(), t, N); if (this.run !== run || !ctx) return; const b = ctx.createBuffer(2, N, SR); b.copyToChannel(L, 0); b.copyToChannel(R, 1); const s = ctx.createBufferSource(); s.buffer = b; s.connect(this.out); const w = this.zero + (t - from); if (w >= ctx.currentTime) s.start(w); else if (w + 0.4 > ctx.currentTime) s.start(ctx.currentTime, ctx.currentTime - w); this.nodes.push(s); s.onended = () => { this.nodes = this.nodes.filter((x) => x !== s); }; };
    if (ctx) { this.zero = 0; const first = this.mix.render(this.get(), from, N); await Promise.race([first, new Promise((r) => setTimeout(r, 2500))]); if (this.run !== run) return; this.mix.reset(); this.zero = ctx.currentTime + 0.06; } else this.zero = performance.now() / 1000; const now = () => (ctx ? ctx.currentTime : performance.now() / 1000) - this.zero + from; this.now = now;
    (async () => { while (this.run === run && at < end) { if (at - now() < 1.6) { const t = at; at += 0.4; await push(t).catch(() => {}); if (now() > at + 0.2) at = Math.ceil(now() / 0.4) * 0.4 + 0.0; } else await new Promise((r) => setTimeout(r, 90)); } })();
    let drawn = 0, late = 0, warm = -1; const tick = async () => {
      if (this.run !== run) return; const t = now(); if (t >= end) { this.stop(); if (loop) return this.play(to != null ? from : 0, { to, loop }); this.t = to != null ? from : end; this.ontime?.(this.t); this.show(to != null ? from : Math.max(0, end - 0.04)); this.onend?.(); return; } if (t >= 0) { this.t = Math.max(from, t); this.ontime?.(this.t); if (!this.busy) { const s = performance.now(); this.show(this.t).then(() => { drawn++; if (performance.now() - s > 70) late++; if (drawn === 60) { if (late > 25) this.onslow?.(); drawn = late = 0; } }); } const p = this.get(), S = starts(p), i = S.findIndex((x) => x > this.t); if (i > 0 && i !== warm && S[i] - this.t < 0.9 && PIC(p.main[i].kind) && p.main[i].kind === "video") { warm = i; const m = this.shelf.media(p.main[i].media); if (m) this.shelf.frames(p.main[i], Math.min(this.paint.side, Math.max(160, Math.max(this.paint.stage.w / m.w, this.paint.stage.h / m.h) * 1.25 * Math.max(1, p.main[i].s || 1) * Math.max(m.w, m.h))), this.paint.light).then((r) => r.at(srcAt(p.main[i], 0, m.dur))).catch(() => {}); } } requestAnimationFrame(tick);
    }; requestAnimationFrame(tick);
  }
  stop() { const was = this.on; this.run = null; this.on = false; for (const n of this.nodes || []) try { n.stop(); } catch { /* not started */ } this.nodes = []; if (was) { this.onstate?.(false); if (this.sel?.()) this.show(); } }
  /** Lets one sound be heard on its own, before it is put in the video. */
  async taste(name, seed = 1) { const ctx = this.context(); if (!ctx) return; this.quiet(); await ctx.resume().catch(() => {}); const m = await maker(name, seed), b = ctx.createBuffer(2, m.L.length, SR); b.copyToChannel(m.L, 0); b.copyToChannel(m.R, 1); const s = (this.tasting = ctx.createBufferSource()); s.buffer = b; s.loop = false; s.connect(this.out); s.start(); return new Promise((r) => (s.onended = r)); }
  quiet() { try { this.tasting?.stop(); } catch { /* over */ } this.tasting = null; }
  free() { this.stop(); this.quiet(); this.gone = true; this.paint.free(); this.ctx?.close().catch(() => {}); }
}
