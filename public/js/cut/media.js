// v3.5 Simcut: the person's own videos, pictures and sounds. They are kept on the phone and read there with Mediabunny (MPL-2.0,
// public/vendor/mediabunny) and the phone's own video chip. Nothing is uploaded.
import { SR, peaks, resample } from "./dsp.js";

/* ---------- what is kept on the phone ---------- */
let dbP = null;
const db = () => (dbP ||= new Promise((ok, no) => { const r = indexedDB.open("simcut", 1); r.onupgradeneeded = () => { for (const s of ["projects", "files", "extra", "pieces"]) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); }; r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbP = null; }; ok(r.result); }; r.onerror = () => { dbP = null; no(r.error || new Error("This phone would not open its storage.")); }; r.onblocked = () => no(new Error("Close other tabs with Simcut, then try again.")); }));
const tx = async (s, mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(s, mode), q = fn(t.objectStore(s)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error?.name === "QuotaExceededError" ? new Error("The phone is out of space. Free some, then try again.") : t.error || new Error("This could not be saved.")); }); };
export const store = { get: (s, k) => tx(s, "readonly", (o) => o.get(k)), put: (s, k, v) => tx(s, "readwrite", (o) => o.put(v, k)), del: (s, k) => tx(s, "readwrite", (o) => o.delete(k)), keys: (s) => tx(s, "readonly", (o) => o.getAllKeys()), all: (s) => tx(s, "readonly", (o) => o.getAll()), clear: (s) => tx(s, "readwrite", (o) => o.clear()) };

let libP = null;
export const bunny = () => (libP ||= import("/vendor/mediabunny/mediabunny.min.mjs").catch((e) => { libP = null; throw e; }));
export const modern = () => typeof VideoDecoder === "function" && typeof VideoEncoder === "function";

/* ---------- taking a file in ---------- */
const kindOf = (f) => (/^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(f.name) ? "pic" : /^audio\//.test(f.type) || /\.(mp3|m4a|aac|wav|ogg|opus|flac|amr)$/i.test(f.name) ? "sound" : "video");
const held = new Map(); // files that were too large to keep: used for this visit only
export const letGo = (id) => held.delete(id);
export async function fileOf(id) { return held.get(id) || (await store.get("files", id)); }
/** Reads what a file is, and keeps it on the phone. Gives { id, kind, name, w, h, dur, audio, fps, size, held }. */
export async function takeIn(file, id, { hold = false } = {}) {
  if (!file?.size) throw new Error("This file is empty."); const m = { id, kind: kindOf(file), name: String(file.name || "Recording").replace(/\.[^.]+$/, "").slice(0, 80), size: file.size };
  if (m.kind === "pic") { let b; try { b = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { throw new Error(`${file.name || "This picture"} could not be opened. Save it as JPG or PNG, then add it again.`); } m.w = b.width; m.h = b.height; m.dur = 0; b.close(); }
  else {
    let ok = false; try { const r = await openInput(file); if (r) { const { input, vt, at } = r; m.dur = await input.computeDuration(); if (vt) { m.w = await vt.getDisplayWidth(); m.h = await vt.getDisplayHeight(); m.fps = Math.round((await vt.computePacketStats(120).catch(() => null))?.averagePacketRate || 30); m.first = Math.max(0, await vt.getFirstTimestamp().catch(() => 0)); if (!(await vt.canDecode().catch(() => false))) m.old = true; } else m.kind = "sound"; m.audio = !!at; if (at && !(await at.canDecode().catch(() => false))) m.oldSound = true; ok = m.dur > 0 && (!!vt || !!at); input.dispose(); } } catch (e) { console.warn("[simcut]", e); }
    if (!ok || m.old) { const e = await byElement(file, m.kind).catch(() => null); if (!e && !ok) throw new Error(`${file.name || "This file"} could not be opened. Try a video in MP4, or a sound in MP3 or M4A.`); if (e) Object.assign(m, { dur: m.dur || e.dur, w: m.w || e.w, h: m.h || e.h, audio: m.audio ?? true, old: m.kind === "video", oldSound: m.oldSound || !ok }); else throw new Error(`This phone can't show the picture of ${file.name || "this video"}. Record in the ordinary format (H.264), or change it to MP4 first.`); }
  }
  if (hold) { held.set(id, file); return m; } // the Player's editor: read from where it is, with no second copy on the phone
  try { const s = await navigator.storage?.estimate?.(); if (s?.quota && s.quota - s.usage < file.size * 1.1) throw new Error("full"); await store.put("files", id, new Blob([file], { type: file.type })); navigator.storage?.persist?.().catch(() => {}); } catch { held.set(id, file); m.held = true; }
  if (held.has(id) && !m.held) held.delete(id); return m;
}
const byElement = (file, kind) => new Promise((ok, no) => { const el = document.createElement(kind === "sound" ? "audio" : "video"), u = URL.createObjectURL(file), end = (f, v) => { clearTimeout(t); URL.revokeObjectURL(u); f(v); }, t = setTimeout(() => end(no, new Error("slow")), 9000); el.muted = true; el.preload = "metadata"; el.onloadedmetadata = () => (Number.isFinite(el.duration) && el.duration > 0 ? end(ok, { dur: el.duration, w: el.videoWidth, h: el.videoHeight }) : end(no, new Error("no length"))); el.onerror = () => end(no, new Error("unreadable")); el.src = u; });
async function openInput(file) { const B = await bunny(), input = new B.Input({ source: new B.BlobSource(file), formats: B.ALL_FORMATS }); if (!(await input.canRead())) { input.dispose(); return null; } return { B, input, vt: await input.getPrimaryVideoTrack(), at: await input.getPrimaryAudioTrack() }; }

/* ---------- pictures of a video, one after another ---------- */
/** Gives the picture at any second. Going forward it reads on; going back it starts again from the nearest whole picture. */
class Frames {
  constructor(r, m, w, h) { this.m = m; this.w = w; this.h = h; this.sink = new r.B.CanvasSink(r.vt, { width: w, height: h, fit: "fill", poolSize: 4 }); this.cur = this.next = null; this.line = Promise.resolve(); this.end = m.dur; }
  at(t) { return (this.line = this.line.catch(() => {}).then(() => this.step(t))); }
  async step(t) {
    if (this.dead) return null; t = Math.max(this.m.first || 0, Math.min(t, this.end)); const e = 1e-3; if (this.cur && t >= this.cur.timestamp - e && (!this.next || t < this.next.timestamp - e)) return this.shown();
    if (!this.it || !this.cur || t < this.cur.timestamp - e || t > (this.next?.timestamp ?? this.cur.timestamp) + 1.5) { await this.stop(); this.it = this.sink.canvases(t); this.cur = (await this.it.next()).value || null; if (!this.cur) { await this.stop(); this.cur = await this.sink.getCanvas(Math.max(0, t - 0.25)); if (this.cur) this.end = this.cur.timestamp + (this.cur.duration || 0.03); return this.cur && this.shown(); } this.next = (await this.it.next()).value || null; }
    while (this.next && this.next.timestamp <= t + e) { this.cur = this.next; this.next = (await this.it.next()).value || null; } return this.shown();
  }
  shown() { return { src: this.cur.canvas, ts: this.cur.timestamp }; }
  async stop() { const it = this.it; this.it = null; this.next = null; try { await it?.return?.(); } catch { /* already ended */ } }
  free() { this.dead = true; this.line = this.line.catch(() => {}).then(() => this.stop()); }
}
/** The same for a clip that runs backwards: a short stretch is read forward, kept, and given from its end. */
class Backwards { constructor(r, m, w, h) { this.f = new Frames(r, m, w, h); this.m = m; this.L = []; this.a = this.b = -1; this.line = Promise.resolve(); } at(t) { return (this.line = this.line.catch(() => {}).then(() => this.step(t))); } async step(t) { t = Math.max(this.m.first || 0, Math.min(t, this.m.dur)); if (t < this.a - 1e-3 || t > this.b + 1e-3) { for (const x of this.L) x.src.close(); this.L = []; this.b = t; this.a = Math.max(0, t - 0.4); const st = 1 / Math.min(30, this.m.fps || 30); let last = -1; for (let s = this.a; s <= this.b + st; s += st) { const x = await this.f.at(Math.min(s, this.b)); if (x && x.ts !== last) { last = x.ts; this.L.push({ ts: x.ts, src: await createImageBitmap(x.src) }); } } } let best = this.L[0]; for (const x of this.L) if (x.ts <= t + 1e-3) best = x; return best || null; } free() { for (const x of this.L) x.src.close(); this.L = []; this.f.free(); } }
/** For phones and files the quick way can't read: an ordinary hidden video player. */
class Element { constructor(url, m) { this.m = m; const v = (this.v = document.createElement("video")); v.muted = v.playsInline = true; v.preload = "auto"; v.src = url; this.url = url; this.line = Promise.resolve(); this.ready = new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error("This video could not be shown.")); }); } at(t) { return (this.line = this.line.catch(() => {}).then(async () => { await this.ready; const v = this.v; t = Math.min(t, this.m.dur - 0.05); if (Math.abs(v.currentTime - t) > 0.012) await new Promise((ok) => { const z = setTimeout(ok, 1500); v.onseeked = () => { clearTimeout(z); ok(); }; v.currentTime = t; }); return { src: v, ts: v.currentTime }; })); } free() { this.v.removeAttribute("src"); this.v.load(); URL.revokeObjectURL(this.url); } }

/** A plain card in one or two colours, for words that need no picture. It is an ordinary picture in the project. */
export async function makeCard(p, [a, b = a] = ["#0f3d3e", "#062122"], id) { const have = Object.values(p.media).find((m) => m.card === a + b); if (have) return have.id; const c = document.createElement("canvas"); c.width = 720; c.height = 1280; const x = c.getContext("2d"), g = x.createLinearGradient(0, 0, 300, 1280); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, 720, 1280); const f = await new Promise((r) => c.toBlob(r, "image/png")), m = await takeIn(new File([f], "Plain card.png", { type: "image/png" }), id); m.card = a + b; p.media[id] = m; return id; }

/** All that is read from the files of a project, shared by the preview, the line and the export. */
export class Shelf {
  constructor(p) { this.p = p; this.inputs = new Map(); this.pics = new Map(); this.readers = new Map(); this.pcm = new Map(); this.max = 4; }
  media(id) { return this.p.media[id]; }
  /** The opened file. A smaller copy made for a weak phone is used for the preview when there is one. */
  async input(id, light = false) { const m = this.media(id), key = light && m?.lite ? id + "~" : id; let r = this.inputs.get(key); if (!r) { r = (async () => { const f = await fileOf(key); if (!f) throw new Error(`"${m?.name || "A file"}" is no longer on this phone. Add it again.`); return openInput(f); })().catch((e) => { this.inputs.delete(key); throw e; }); this.inputs.set(key, r); } return r; }
  async pic(id) { let b = this.pics.get(id); if (!b) { b = (async () => { const f = await fileOf(id); if (!f) throw new Error(`"${this.media(id)?.name || "A picture"}" is no longer on this phone. Add it again.`); const m = this.media(id), k = Math.min(1, 4096 / Math.max(m.w, m.h)); return createImageBitmap(f, k < 1 ? { imageOrientation: "from-image", resizeWidth: Math.round(m.w * k), resizeHeight: Math.round(m.h * k), resizeQuality: "high" } : { imageOrientation: "from-image" }); })().catch((e) => { this.pics.delete(id); throw e; }); this.pics.set(id, b); } return b; }
  /** A reader for one clip. Two clips of the same file each have their own, so neither waits for the other. */
  async frames(c, side, light) {
    const m = this.media(c.media), k = Math.min(1, side / Math.max(m.w, m.h)), w = Math.max(2, Math.round((m.w * k) / 2) * 2), h = Math.max(2, Math.round((m.h * k) / 2) * 2), key = [c.id, c.media, w, c.rev ? 1 : 0, light && m.lite ? 1 : 0].join(); let e = this.readers.get(key);
    if (!e) { e = { used: 0 }; e.r = (async () => { if (m.old || !modern()) return new Element(URL.createObjectURL(await fileOf(c.media)), m); const r = await this.input(c.media, light); return new (c.rev ? Backwards : Frames)(r, m, w, h); })().catch((x) => { this.readers.delete(key); throw x; }); this.readers.set(key, e); }
    e.used = performance.now(); if (this.readers.size > this.max) { const L = [...this.readers].filter(([q]) => q !== key).sort((a, b) => a[1].used - b[1].used); while (this.readers.size > this.max && L.length) { const [q, x] = L.shift(); if (performance.now() - x.used < 400) break; this.readers.delete(q); x.r.then((r) => r.free(), () => {}); } } return e.r;
  }
  /** Sound of a file as two-sided numbers, from second t, n numbers long. Read in stretches of four seconds that are kept a while. */
  async read(id, t, n) {
    const L = new Float32Array(n), R = new Float32Array(n), S = 4 * SR, a = Math.round(t * SR); let same = true; for (let k = Math.floor(a / S); k * S < a + n; k++) { if (k < 0) continue; const b = await this.block(id, k); if (!b) continue; const s = Math.max(a, k * S), e = Math.min(a + n, (k + 1) * S); if (e > s) { L.set(b.L.subarray(s - k * S, e - k * S), s - a); R.set(b.R.subarray(s - k * S, e - k * S), s - a); if (b.L !== b.R) same = false; } } return [L, same ? L : R];
  }
  block(id, k) { const key = id + ":" + k; let b = this.pcm.get(key); if (b) { this.pcm.delete(key); this.pcm.set(key, b); return b; } b = this.decode(id, k).catch((e) => { this.pcm.delete(key); throw e; }); this.pcm.set(key, b); while (this.pcm.size > 14) this.pcm.delete(this.pcm.keys().next().value); return b; }
  async decode(id, k) {
    const m = this.media(id), t0 = k * 4, S = 4 * SR; if (t0 >= m.dur + 0.1) return null; const L = new Float32Array(S); let R = L; if (m.oldSound || typeof AudioDecoder !== "function") { const w = await this.whole(id); for (const [ch, out] of [[0, L], [1, null]]) { if (ch >= w.numberOfChannels) break; const o = out || (R = new Float32Array(S)); o.set(w.getChannelData(ch).subarray(t0 * SR, t0 * SR + S)); } return { L, R }; }
    const r = await this.input(id); if (!r?.at) return null; r.sink ||= new r.B.AudioBufferSink(r.at);
    for await (const { buffer: b, timestamp } of r.sink.buffers(Math.max(0, t0 - 0.12), t0 + 4.02)) { const q = SR / b.sampleRate, at = (timestamp - t0) * SR; if (b.numberOfChannels > 1 && R === L) R = Float32Array.from(L); for (let ch = 0; ch < Math.min(2, b.numberOfChannels); ch++) { const x = b.getChannelData(ch), o = ch ? R : L; if (q === 1) { const s = Math.round(at), f = Math.max(0, -s), z = Math.min(x.length, S - s); if (z > f) o.set(x.subarray(f, z), s + f); } else { const s = Math.ceil(at), n = Math.floor(x.length * q), y = resample(x, n, (i) => (i + s - at) / q), f = Math.max(0, -s), z = Math.min(n, S - s); if (z > f) o.set(y.subarray(f, z), s + f); } } } return { L, R };
  }
  async whole(id) { this.wholes ||= new Map(); let w = this.wholes.get(id); if (!w) { w = (async () => { const f = await fileOf(id), c = new OfflineAudioContext(2, 1, SR); return c.decodeAudioData(await f.arrayBuffer()); })(); this.wholes.set(id, w); } return w; }
  /** The outline of a file's sound for the line, 40 numbers a second. Worked out once and kept. */
  async outline(id, tell) { this.outs ||= new Map(); if (this.outs.has(id)) return this.outs.get(id); const w = (async () => { const old = await store.get("extra", "peaks:" + id).catch(() => null); if (old) return old; const m = this.media(id), o = new Float32Array(Math.ceil(m.dur * 40)); for (let k = 0; k * 4 < m.dur; k++) { const b = await this.decode(id, k).catch(() => null); if (b) o.set(peaks(b.L, 160).subarray(0, Math.max(0, o.length - k * 160)), k * 160); if (k % 5 === 4) { tell?.(o); await new Promise((r) => setTimeout(r, 0)); } } await store.put("extra", "peaks:" + id, o).catch(() => {}); return o; })(); this.outs.set(id, w); w.catch(() => this.outs.delete(id)); return w; }
  /** Small pictures for the line. Asks once for each second and calls `tell` when some have come. */
  thumb(id, sec, tell) {
    this.th ||= new Map(); const m = this.media(id), k = id + ":" + sec, x = this.th.get(k); if (x) return x === 1 ? null : x; this.th.set(k, 1); (this.want ||= []).push([id, sec, k]); if (!this.wanting) this.wanting = setTimeout(async () => { try { while (this.want.length && !this.gone) { const [i] = this.want[0], batch = this.want.filter((q) => q[0] === i).sort((a, b) => a[1] - b[1]).slice(0, 24); this.want = this.want.filter((q) => !batch.includes(q)); await this.strip(i, batch).catch(() => {}); tell?.(); } } finally { this.wanting = null; } }, 30); void m; return null;
  }
  async strip(id, L) {
    const m = this.media(id), h = 72, w = Math.max(24, Math.round((m.w / m.h) * h)), put = (k, s) => { const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(s, 0, 0, w, h); this.th.set(k, c); };
    if (m.kind === "pic") { const b = await this.pic(id); for (const [, , k] of L) put(k, b); return; } if (m.old || !modern()) { const e = new Element(URL.createObjectURL(await fileOf(id)), m); for (const [, s, k] of L) { const x = await e.at(s + 0.1); if (x) put(k, x.src); } e.free(); return; }
    const r = await this.input(id, true), sink = new r.B.CanvasSink(r.vt, { width: w, height: h, fit: "fill" }); let i = 0; for await (const x of sink.canvasesAtTimestamps(L.map(([, s]) => Math.min(Math.max(m.first || 0, s), m.dur - 0.05)))) { const k = L[i++][2]; if (x) put(k, x.canvas); else this.th.delete(k); }
  }
  free() { this.gone = true; for (const e of this.readers.values()) e.r.then((r) => r.free(), () => {}); this.readers.clear(); for (const b of this.pics.values()) b.then((x) => x.close(), () => {}); this.pics.clear(); for (const r of this.inputs.values()) r.then((x) => x?.input.dispose(), () => {}); this.inputs.clear(); this.pcm.clear(); this.th?.clear(); }
}

/** A smaller copy of a heavy video, made once in the background, so that a weak phone can edit it smoothly. The export still uses the original. */
export async function makeLight(id, m, onshare, signal) {
  const f = await fileOf(id); if (!f || m.old) return false; const B = await bunny(), input = new B.Input({ source: new B.BlobSource(f), formats: B.ALL_FORMATS }), output = new B.Output({ format: new B.Mp4OutputFormat({ fastStart: "in-memory" }), target: new B.BufferTarget() }), k = Math.min(1, 540 / Math.min(m.w, m.h)), even = (n) => Math.max(2, Math.round((n * k) / 2) * 2);
  const c = await B.Conversion.init({ input, output, video: { width: even(m.w), height: even(m.h), fit: "fill", bitrate: 1.6e6, keyFrameInterval: 0.5, frameRate: Math.min(30, m.fps || 30) }, audio: { discard: true } }); if (!c.isValid) { input.dispose(); return false; } c.onProgress = (q) => onshare?.(q); signal?.addEventListener("abort", () => c.cancel().catch(() => {})); await c.execute(); input.dispose(); await store.put("files", id + "~", new Blob([output.target.buffer], { type: "video/mp4" })); return true;
}
/** Files, outlines and finished pieces that no project uses any more. */
export async function sweep() { const P = await store.all("projects"), have = new Set(P.flatMap((x) => Object.keys(x.p.media))), out = []; for (const k of await store.keys("files")) if (!have.has(String(k).replace("~", ""))) { await store.del("files", k); out.push(k); } for (const k of await store.keys("extra")) { const [a, id] = String(k).split(":"); if (["peaks", "noise"].includes(a) && !have.has(id)) await store.del("extra", k); } const ids = new Set(P.map((x) => x.p.id)); for (const k of await store.keys("pieces")) if (!ids.has(String(k).split(":")[0])) await store.del("pieces", k); return out.length; }
