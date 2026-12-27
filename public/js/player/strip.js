// v3.6 Simrah Player, the editor: the strip. Pictures or the wave of the sound, the part that is chosen between two handles, what was taken
// out, and the place where it plays. One finger moves the place or a handle; two fingers (or the wheel) go nearer.
import { h } from "../ui.js";
import { gainAt, gone, starts, whole } from "./cuts.js";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), GRAB = 26;
export class Strip {
  constructor(app) {
    this.app = app; this.el = h("canvas", { class: "pe-strip", tabindex: "0", role: "slider", "aria-label": "Place in the file. Arrow keys move it.", "aria-valuemin": "0" }); this.win = h("i"); this.over = h("div", { class: "pe-over", hidden: true, "aria-hidden": "true" }, this.win); this.root = h("div", { class: "pe-stripbox" }, this.el, this.over); this.v0 = 0; this.v1 = 1; this.peaks = new Map(); this.pts = new Map();
    this.el.addEventListener("pointerdown", (e) => this.down(e)); this.el.addEventListener("pointermove", (e) => this.move(e)); for (const n of ["pointerup", "pointercancel"]) this.el.addEventListener(n, (e) => this.up(e));
    this.el.addEventListener("wheel", (e) => { e.preventDefault(); if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) this.pan(((e.deltaX || e.deltaY) / this.W) * (this.v1 - this.v0)); else this.zoom(e.deltaY < 0 ? 0.8 : 1.25, this.at(e)); }, { passive: false });
    this.el.addEventListener("keydown", (e) => { const s = e.shiftKey ? 5 : app.step, k = { ArrowLeft: -s, ArrowRight: s, Home: -1e9, End: 1e9 }[e.key]; if (k) { e.preventDefault(); app.seek(clamp(app.t + k, 0, whole(app.d))); } if (e.key === "i") app.pick(app.t, app.b); if (e.key === "o") app.pick(app.a, app.t); });
    let grab = null; this.over.addEventListener("pointerdown", (e) => { grab = true; this.over.setPointerCapture(e.pointerId); slide(e); }); const slide = (e) => { if (!grab) return; const r = this.over.getBoundingClientRect(), n = whole(app.d), w = this.v1 - this.v0; this.see(clamp(((e.clientX - r.left) / r.width) * n - w / 2, 0, n - w), w); }; this.over.addEventListener("pointermove", slide); this.over.addEventListener("pointerup", () => (grab = null));
    this.ro = new ResizeObserver(() => { this.size(); this.draw(); }); this.ro.observe(this.el);
  }
  size() { const r = this.el.getBoundingClientRect(), k = Math.min(2.5, devicePixelRatio || 1); this.W = r.width; this.H = r.height; this.el.width = Math.round(r.width * k); this.el.height = Math.round(r.height * k); this.k = k; }
  all() { this.v0 = 0; this.v1 = whole(this.app.d); this.draw(); }
  see(a, w) { const n = whole(this.app.d); w = clamp(w, Math.min(n, 0.5), n); this.v0 = clamp(a, 0, n - w); this.v1 = this.v0 + w; this.draw(); }
  zoom(by, mid = this.app.t) { const w = (this.v1 - this.v0) * by, q = (mid - this.v0) / (this.v1 - this.v0); this.see(mid - q * w, w); this.app.zoomed?.(); }
  pan(s) { this.see(this.v0 + s, this.v1 - this.v0); }
  /** Keeps the place in sight while it plays. */
  follow(t) { const w = this.v1 - this.v0; if (t < this.v0 || t > this.v1 - w * 0.04) this.see(t - w * 0.1, w); else this.draw(); }
  x(t) { return ((t - this.v0) / (this.v1 - this.v0)) * this.W; }
  at(e) { const r = this.el.getBoundingClientRect(); return clamp(this.v0 + ((e.clientX - r.left) / r.width) * (this.v1 - this.v0), 0, whole(this.app.d)); }
  down(e) {
    if (e.button > 0) return; this.el.setPointerCapture(e.pointerId); this.pts.set(e.pointerId, e.clientX); if (this.pts.size === 2) { const [a, b] = this.pts.values(); this.pinch = { d: Math.max(20, Math.abs(a - b)), v0: this.v0, w: this.v1 - this.v0, m: (a + b) / 2 }; this.hold = null; return; }
    const px = e.clientX - this.el.getBoundingClientRect().left, { a, b } = this.app, da = Math.abs(px - this.x(a)), db = Math.abs(px - this.x(b)); this.hold = Math.min(da, db) < GRAB ? (da < db || (da === db && px < this.x(a)) ? "a" : "b") : "t"; this.off = this.hold === "t" ? 0 : this.at(e) - this.app[this.hold]; if (this.hold === "t") this.app.seek(this.at(e), true); else this.app.stop(); this.el.classList.add("held");
  }
  move(e) {
    if (!this.pts.has(e.pointerId)) return; this.pts.set(e.pointerId, e.clientX); if (this.pinch && this.pts.size === 2) { const [a, b] = this.pts.values(), P = this.pinch, r = this.el.getBoundingClientRect(), w = P.w * (P.d / Math.max(20, Math.abs(a - b))), at = P.v0 + ((P.m - r.left) / r.width) * P.w; this.see(at - (((a + b) / 2 - r.left) / r.width) * w, w); this.app.zoomed?.(); return; }
    if (!this.hold) return; let t = this.at(e) - this.off; const w = this.v1 - this.v0, px = e.clientX - this.el.getBoundingClientRect().left; if (px < 14 && this.v0 > 0) this.pan(-w * 0.02); if (px > this.W - 14 && this.v1 < whole(this.app.d)) this.pan(w * 0.02);
    if (this.hold === "t") return this.app.seek(t, true); const near = [this.app.t, ...starts(this.app.d), whole(this.app.d), ...gone(this.app.d).flat()].find((x) => Math.abs(this.x(x) - this.x(t)) < 6); if (near != null) t = near; if (this.hold === "a") this.app.pick(clamp(t, 0, this.app.b - 0.05), this.app.b, "a"); else this.app.pick(this.app.a, clamp(t, this.app.a + 0.05, whole(this.app.d)), "b");
  }
  up(e) { this.pts.delete(e.pointerId); if (this.pts.size < 2) this.pinch = null; if (!this.pts.size) { this.el.classList.remove("held"); const was = this.hold; this.hold = null; if (was) this.app.let(was); } }
  /** The wave of every file, read once. */
  listen() { for (const s of this.app.d.src) { const m = this.app.media[s.id]; if (this.peaks.has(s.id) || !m?.audio && m?.kind !== "sound") continue; this.peaks.set(s.id, new Float32Array(0)); const put = (o) => { this.peaks.set(s.id, o); this.draw(); }; this.app.shelf.outline(s.id, put).then(put, () => {}); } }
  draw() { if (!this.want) this.want = requestAnimationFrame(() => { this.want = 0; this.paint(); }); }
  paint() {
    const { d, a, b, t, media, shelf } = this.app, W = this.W, H = this.H, c = this.el.getContext("2d"); if (!W || !H) return; c.setTransform(this.k, 0, 0, this.k, 0, 0); c.clearRect(0, 0, W, H); const video = d.kind !== "sound", ph = video ? Math.round(H * 0.68) : 0, S = starts(d), span = this.v1 - this.v0, n = whole(d); c.fillStyle = "#13212c"; c.fillRect(0, 0, W, H);
    if (video) {
      const ar = Math.max(0.5, Math.min(2.4, (d.src[0].w || 16) / (d.src[0].h || 9))), tw = Math.max(26, ph * ar), sec = (tw / W) * span, step = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find((x) => x >= sec) || 1200, wide = (step / span) * W;
      for (let k = Math.floor(this.v0 / step); k * step < this.v1; k++) { const at = k * step, i = S.findLastIndex((x) => at + step / 2 >= x), s = d.src[i], loc = Math.max(0, Math.min(s.dur - 0.1, at + step / 2 - S[i])), q = Math.floor(loc * 2) / 2, x = this.x(at), im = media[s.id].kind === "sound" ? null : shelf.thumb(s.id, q, () => this.draw()); if (im) { const z = Math.max(wide / im.width, ph / im.height), sw = wide / z, sh = ph / z; c.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, x, 0, wide + 0.5, ph); } }
    }
    // the wave
    const top = ph + (video ? 3 : 6), hh = H - top - (video ? 2 : 6), mid = video ? top + hh : top + hh / 2, bar = video ? 2 : 3, gap = 1; for (let x = 0; x < W; x += bar + gap) { const t0 = this.v0 + (x / W) * span, t1 = t0 + ((bar + gap) / W) * span, i = S.findLastIndex((q) => t0 >= q), P = this.peaks.get(d.src[i]?.id); if (!P?.length) continue; let m = 0; for (let j = Math.floor((t0 - S[i]) * 40), e = Math.max(j + 1, Math.ceil((t1 - S[i]) * 40)); j < e; j++) m = Math.max(m, P[j] || 0); m = Math.min(1, m * gainAt(d, t0) * (d.mix.mute ? 0 : Math.min(1.6, d.mix.vol))); const v = Math.max(1, Math.sqrt(m) * hh * (video ? 1 : 0.94)), on = t0 >= a && t0 <= b; c.fillStyle = t0 <= t ? (on ? "#ffd27a" : "#7f7354") : on ? "#7cc7ff" : "#3f6a8a"; if (video) c.fillRect(x, mid - v, bar, v); else c.fillRect(x, mid - v / 2, bar, v); }
    // what is taken out
    for (const [x0, x1] of gone(d)) { const p = this.x(x0), q = this.x(x1); if (q < 0 || p > W) continue; c.fillStyle = "rgba(7,13,18,.82)"; c.fillRect(p, 0, q - p, H); c.save(); c.beginPath(); c.rect(p, 0, q - p, H); c.clip(); c.strokeStyle = "rgba(255,255,255,.13)"; c.lineWidth = 2; for (let k = p - H; k < q; k += 11) { c.beginPath(); c.moveTo(k, H); c.lineTo(k + H, 0); c.stroke(); } c.restore(); }
    // outside the chosen part
    c.fillStyle = "rgba(9,17,24,.5)"; if (this.x(a) > 0) c.fillRect(0, 0, this.x(a), H); if (this.x(b) < W) c.fillRect(this.x(b), 0, W - this.x(b), H);
    for (const s of S.slice(1)) { const x = this.x(s); c.fillStyle = "#fff"; c.fillRect(x - 1, 0, 2, H); }
    // the handles, like a grease pencil on film
    const xa = this.x(a), xb = this.x(b), Y = "#ffc53d"; c.fillStyle = Y; c.fillRect(Math.max(0, xa), 0, Math.min(W, xb) - Math.max(0, xa), 3); c.fillRect(Math.max(0, xa), H - 3, Math.min(W, xb) - Math.max(0, xa), 3); for (const [x, s] of [[xa, 1], [xb, -1]]) { if (x < -14 || x > W + 14) continue; const L = clamp(s > 0 ? x - 2 : x - 11, 0, W - 13); c.fillStyle = Y; c.beginPath(); c.roundRect(L, 0, 13, H, 4); c.fill(); c.fillStyle = "#3b2a00"; c.fillRect(L + 4, H / 2 - 9, 1.6, 18); c.fillRect(L + 7.5, H / 2 - 9, 1.6, 18); }
    const x = this.x(t); if (x >= -2 && x <= W + 2) { c.fillStyle = "#fff"; c.shadowColor = "rgba(0,0,0,.7)"; c.shadowBlur = 4; c.fillRect(clamp(x - 1, 0, W - 2), 0, 2, H); c.beginPath(); c.arc(clamp(x, 5, W - 5), 5, 5, 0, 7); c.fill(); c.shadowBlur = 0; }
    this.over.hidden = span > n - 0.01; if (!this.over.hidden) { this.win.style.left = `${(this.v0 / n) * 100}%`; this.win.style.width = `${(span / n) * 100}%`; } this.el.setAttribute("aria-valuemax", String(Math.round(n))); this.el.setAttribute("aria-valuenow", t.toFixed(1));
  }
  free() { this.ro.disconnect(); cancelAnimationFrame(this.want); }
}
