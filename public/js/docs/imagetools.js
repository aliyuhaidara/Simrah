// v2.35 Simrah Docs → Image tools. Everything runs on the phone with canvas: no AI, no upload, no server work.
// Resize and compress to a target size, convert, crop/rotate/straighten, adjust and filters, passport photo with a
// whitened background and print sheets, text/watermark/logo, blur private parts, remove a plain background, collage
// and screenshot stitching, and strip camera/location details. An administrator may add Simrah's optional picture
// actions (Features → "AI in Image tools"); they are hidden otherwise.
import { api } from "../api.js";
import { state } from "../main.js";
import { h, icon, toast } from "../ui.js";
import { canvasOf, decode, rotate, toCanvas } from "./imaging.js";
import { zipFiles } from "./pdfkit.js";

const ctx = (c) => c.getContext("2d", { willReadFrequently: true });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const TOOLS = [
  ["size", "Resize & compress", "shrink"], ["convert", "Convert", "refresh"], ["crop", "Crop & rotate", "expand"], ["adjust", "Adjust & filters", "sliders"],
  ["passport", "Passport photo", "user"], ["text", "Text & watermark", "pencil"], ["blur", "Blur private parts", "eyeoff"], ["bg", "Remove background", "wand"],
  ["collage", "Collage & stitch", "layers"], ["strip", "Remove hidden details", "lock"],
];
const PRESETS = { none: [0, 0, 0, 0], vivid: [5, 18, 35, 0], warm: [4, 6, 8, 22], cool: [0, 6, 0, -22], bw: [0, 18, -100, 0], vintage: [6, -8, -35, 18], bright: [22, 8, 6, 0] };

/* ---------- pixel helpers ---------- */
/** High-quality resize by halving steps (much sharper than one big jump on phones). */
export function resizeTo(src, W, H) {
  let c = src;
  while (c.width / 2 >= W && c.height / 2 >= H) { const n = canvasOf(c.width / 2, c.height / 2); const x = ctx(n); x.imageSmoothingQuality = "high"; x.drawImage(c, 0, 0, n.width, n.height); c = n; }
  const o = canvasOf(W, H), x = ctx(o); x.imageSmoothingQuality = "high"; x.drawImage(c, 0, 0, W, H); return o;
}
const blobOf = (c, type, q) => new Promise((r) => c.toBlob(r, type, q));
/** Encodes to type, under maxKB when given: lower quality first, then smaller pixels. */
export async function encodeUnder(canvas, type, maxKB, q0 = 0.9) {
  if (type === "image/png" || !maxKB) { let b = await blobOf(canvas, type, q0); let c = canvas; while (maxKB && b.size > maxKB * 1024 && c.width > 80) { c = resizeTo(c, Math.round(c.width * 0.85), Math.round(c.height * 0.85)); b = await blobOf(c, type, q0); } return b; }
  // Size first (one jump, from how much the lowest quality still overshoots), then the best quality that fits.
  let c = canvas; const limit = maxKB * 1024;
  for (let round = 0; round < 6; round++) {
    const low = await blobOf(c, type, 0.4);
    if (low.size > limit) { const k = Math.max(0.15, Math.sqrt(limit / low.size) * 0.93); c = resizeTo(c, Math.max(32, Math.round(c.width * k)), Math.max(32, Math.round(c.height * k))); continue; }
    let lo = 0.4, hi = 0.95, best = low;
    for (let i = 0; i < 5; i++) { const q = (lo + hi) / 2, b = await blobOf(c, type, q); if (b.size <= limit) { best = b; lo = q; } else hi = q; }
    return best;
  }
  return blobOf(c, type, 0.4);
}
/** brightness/contrast/saturation (-100..100), warmth (-50..50), sharpen (0..100) on a copy. */
export function adjust(src, { b = 0, c = 0, s = 0, w = 0, sharp = 0 } = {}) {
  const o = canvasOf(src.width, src.height), x = ctx(o); x.drawImage(src, 0, 0);
  const img = x.getImageData(0, 0, o.width, o.height), d = img.data;
  const cf = (259 * (c * 2.55 + 255)) / (255 * (259 - c * 2.55)), sf = 1 + s / 100, bf = b * 2.55;
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i] + bf, g = d[i + 1] + bf, bl = d[i + 2] + bf;
    r = cf * (r - 128) + 128; g = cf * (g - 128) + 128; bl = cf * (bl - 128) + 128;
    const l = 0.299 * r + 0.587 * g + 0.114 * bl; r = l + (r - l) * sf; g = l + (g - l) * sf; bl = l + (bl - l) * sf;
    r += w; bl -= w;
    d[i] = r; d[i + 1] = g; d[i + 2] = bl;
  }
  if (sharp > 0) { // unsharp mask, 3×3
    const W = o.width, H = o.height, k = sharp / 100, src2 = new Uint8ClampedArray(d);
    for (let y = 1; y < H - 1; y++) for (let X = 1; X < W - 1; X++) { const i = (y * W + X) * 4; for (let ch = 0; ch < 3; ch++) { const v = 5 * src2[i + ch] - src2[i - 4 + ch] - src2[i + 4 + ch] - src2[i - W * 4 + ch] - src2[i + W * 4 + ch]; d[i + ch] = src2[i + ch] + (v - src2[i + ch]) * k; } }
  }
  x.putImageData(img, 0, 0); return o;
}
/** The plain background (colour of the borders) → transparent (or a colour), grown inwards by similarity. */
export function cutBackground(src, tol = 40, fill = null, feather = true) {
  const W = src.width, H = src.height, o = canvasOf(W, H), x = ctx(o); x.drawImage(src, 0, 0);
  const img = x.getImageData(0, 0, W, H), d = img.data, seen = new Uint8Array(W * H), stack = [];
  const ref = []; for (let X = 0; X < W; X += Math.max(1, W >> 6)) ref.push(X, (H - 1) * W + X); for (let y = 0; y < H; y += Math.max(1, H >> 6)) ref.push(y * W, y * W + W - 1);
  // v2.38 a pixel joins the background only if it is close to its neighbour AND to the border colour the region started
  // from, so the fill can't creep across soft edges into a face (which turned whole passport photos white).
  const diff = (p, r, g, b) => Math.abs(d[p * 4] - r) + Math.abs(d[p * 4 + 1] - g) + Math.abs(d[p * 4 + 2] - b);
  const seedOf = new Int32Array(W * H).fill(-1);
  for (const p of ref) { if (!seen[p]) { seen[p] = 1; seedOf[p] = p; stack.push(p); } }
  while (stack.length) {
    const p = stack.pop(), X = p % W, y = (p / W) | 0, s = seedOf[p], sr = d[s * 4], sg = d[s * 4 + 1], sb = d[s * 4 + 2];
    for (const q of [X > 0 ? p - 1 : -1, X < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) {
      if (q < 0 || seen[q]) continue;
      if (diff(q, d[p * 4], d[p * 4 + 1], d[p * 4 + 2]) < tol * 0.9 && diff(q, sr, sg, sb) < tol * 1.6) { seen[q] = 1; seedOf[q] = s; stack.push(q); }
    }
  }
  let gone = 0; for (let p = 0; p < W * H; p++) gone += seen[p];
  if (gone > W * H * 0.82) { o.cutFailed = true; ctx(o).drawImage(src, 0, 0); return o; } // the subject and the wall look alike: leave the picture as it is
  for (let p = 0; p < W * H; p++) {
    if (!seen[p]) continue;
    if (fill) { d[p * 4] = fill[0]; d[p * 4 + 1] = fill[1]; d[p * 4 + 2] = fill[2]; } else d[p * 4 + 3] = 0;
  }
  if (feather) { // soften the cut edge by one pixel
    for (let y = 1; y < H - 1; y++) for (let X = 1; X < W - 1; X++) { const p = y * W + X; if (seen[p]) continue; const n = seen[p - 1] + seen[p + 1] + seen[p - W] + seen[p + W]; if (n) { if (fill) for (let ch = 0; ch < 3; ch++) d[p * 4 + ch] = (d[p * 4 + ch] * (4 - n) + fill[ch] * n) / 4; else d[p * 4 + 3] = 255 * (1 - n / 5); } }
  }
  x.putImageData(img, 0, 0); return o;
}
function pixelate(c, r, block) { const x = ctx(c), X = Math.round(r.x * c.width), Y = Math.round(r.y * c.height), W = Math.max(1, Math.round(r.w * c.width)), H = Math.max(1, Math.round(r.h * c.height)); const b = Math.max(4, Math.round(block * Math.max(W, H) / 12)); const tiny = canvasOf(Math.max(1, W / b), Math.max(1, H / b)); ctx(tiny).drawImage(c, X, Y, W, H, 0, 0, tiny.width, tiny.height); x.imageSmoothingEnabled = false; x.drawImage(tiny, 0, 0, tiny.width, tiny.height, X, Y, W, H); x.imageSmoothingEnabled = true; }
function collage(imgs, layout, gap, bg) {
  if (layout === "vstack" || layout === "hstack") {
    const v = layout === "vstack", base = v ? Math.min(...imgs.map((c) => c.width), 1600) : Math.min(...imgs.map((c) => c.height), 1600);
    const parts = imgs.map((c) => (v ? resizeTo(c, base, Math.round((c.height * base) / c.width)) : resizeTo(c, Math.round((c.width * base) / c.height), base)));
    const W = v ? base : parts.reduce((s, c) => s + c.width, 0) + gap * (parts.length - 1), H = v ? parts.reduce((s, c) => s + c.height, 0) + gap * (parts.length - 1) : base;
    const o = canvasOf(W, H), x = ctx(o); x.fillStyle = bg; x.fillRect(0, 0, W, H); let at = 0;
    for (const c of parts) { x.drawImage(c, v ? 0 : at, v ? at : 0); at += (v ? c.height : c.width) + gap; }
    return o;
  }
  const n = imgs.length, cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols), cell = 700, W = cols * cell + gap * (cols + 1), H = rows * cell + gap * (rows + 1);
  const o = canvasOf(W, H), x = ctx(o); x.fillStyle = bg; x.fillRect(0, 0, W, H);
  imgs.forEach((c, i) => { const cx = gap + (i % cols) * (cell + gap), cy = gap + Math.floor(i / cols) * (cell + gap), s = Math.max(cell / c.width, cell / c.height), sw = cell / s, sh = cell / s; x.drawImage(c, (c.width - sw) / 2, (c.height - sh) / 2, sw, sh, cx, cy, cell, cell); });
  return o;
}

/* ---------- the screen ---------- */
export async function imageStudio(main, { busy, pick, deliver, toDoc }) {
  const aiOn = state.config?.features?.docsImageAi === true;
  let imgs = [], cur = 0, tool = "size";
  const P = { maxKB: 100, w: 0, h: 0, keep: true, type: "image/jpeg", q: 85, aspect: "free", rot: 0, flipH: false, flipV: false, straight: 0, crop: { x: 0, y: 0, w: 1, h: 1 },
    adj: { b: 0, c: 0, s: 0, w: 0, sharp: 0 }, preset: "none", text: "", tsize: 6, tcol: "#ffffff", tpos: "br", tile: false, opacity: 80, logo: null,
    blur: [], block: 3, tol: 40, bgWhite: true, engine: true, layout: "grid", gap: 12, gapBg: "#ffffff", ppTol: 28, ppWhite: true, ppSheet: "single" };
  // v2.42.6 Simrah's photo engine (MediaPipe): cuts the person out of any background, busy ones too. The person mask
  // is worked out once per picture and framing (in the background) and reused while sliders move.
  let V = null, engineAsked = false;
  const masks = new Map(), pending = new Map();
  const engineOn = () => V && P.engine;
  const wantEngine = async () => {
    if (V || engineAsked) return; engineAsked = true;
    try { const M = await import("./vision.js"); if (await M.mayUseVision()) { V = M; render(); } } catch { /* colour method only */ }
  };
  /** The person mask for this picture at its present framing: undefined while it is being worked out, null if none. */
  const maskFor = (src, c, cropped) => {
    const key = JSON.stringify([imgs.findIndex((i) => i.canvas === src), P.rot, P.flipH, P.flipV, P.straight, cropped ? P.crop : 0]);
    if (masks.has(key)) return masks.get(key);
    if (!pending.has(key)) {
      const copy = toCanvas(c, 900);
      pending.set(key, V.personMask(copy).then((m) => { const ok = m && V.maskCover(m) > 0.04 && V.maskCover(m) < 0.97 ? m : null; masks.set(key, ok); pending.delete(key); render(); }));
    }
    return undefined;
  };
  const thumbs = h("div", { class: "it-thumbs" });
  const view = h("canvas", { class: "it-view" }), layer = h("div", { class: "it-layer" }), stage = h("div", { class: "it-stage" }, h("div", { class: "it-box" }, view, layer));
  const panel = h("div", { class: "it-panel" }), info = h("small", { class: "it-info" });
  const chips = h("div", { class: "it-tools", role: "tablist" }, TOOLS.map(([id, label, ic]) => h("button", { type: "button", role: "tab", "data-t": id, onclick: () => { tool = id; drawPanel(); render(); } }, icon(ic), h("span", null, label))));
  const empty = h("div", { class: "it-empty" }, icon("image"), h("b", null, "Choose pictures"), h("small", null, "JPG, PNG, WebP, GIF, HEIC where the phone can open it. Nothing is uploaded."), h("button", { class: "btn big", type: "button", onclick: () => add() }, icon("upload"), "Choose pictures"));
  const saveBtn = h("button", { class: "btn big", type: "button", onclick: () => save(false) }, icon("download"), "Save");
  const shareBtn = h("button", { class: "btn ghost big", type: "button", onclick: () => save(true) }, icon("share"), "Share");
  const pdfBtn = h("button", { class: "btn ghost big", type: "button", onclick: async () => { const outs = await finalAll(); if (outs) toDoc(outs.map((o) => o.canvas)); } }, icon("file"), "PDF");
  const work = h("div", { class: "it-work", hidden: true }, thumbs, stage, info, chips, panel, h("div", { class: "it-acts" }, saveBtn, shareBtn, pdfBtn));

  const add = async () => {
    const files = await pick("image/*", true); if (!files.length) return;
    const b = busy("Opening the pictures…");
    for (const f of files.slice(0, 30)) { try { imgs.push({ name: f.name.replace(/\.[^.]+$/, ""), canvas: toCanvas(await decode(f), 4000), size: f.size }); } catch (e) { toast(e.message); } }
    b.done(); if (!imgs.length) return; empty.hidden = true; work.hidden = false; drawThumbs(); drawPanel(); render();
  };
  const drawThumbs = () => thumbs.replaceChildren(...imgs.map((im, i) => { const t = toCanvas(im.canvas, 120); const b = h("button", { type: "button", class: "it-th" + (i === cur ? " on" : ""), "aria-label": im.name, onclick: () => { cur = i; drawThumbs(); render(); } }, t); return b; }), h("button", { type: "button", class: "it-th add", "aria-label": "Add pictures", onclick: add }, icon("plus")),
    imgs.length > 1 ? h("button", { type: "button", class: "it-th add", "aria-label": "Remove this picture", onclick: () => { imgs.splice(cur, 1); cur = Math.max(0, cur - 1); if (!imgs.length) { work.hidden = true; empty.hidden = false; return; } drawThumbs(); render(); } }, icon("trash")) : null);

  /** The finished picture for one source at full size (or a preview size). */
  const finish = (src, preview = false) => {
    let c = preview ? toCanvas(src, 900) : src;
    if (["crop", "passport"].includes(tool) || P.rot || P.flipH || P.flipV || P.straight || P.crop.w < 1 || P.crop.h < 1) {
      if (P.rot) c = rotate(c, P.rot);
      if (P.flipH || P.flipV || P.straight) { const o = canvasOf(c.width, c.height), x = ctx(o); x.translate(o.width / 2, o.height / 2); x.rotate((P.straight * Math.PI) / 180); x.scale(P.flipH ? -1 : 1, P.flipV ? -1 : 1); const z = P.straight ? 1 + Math.abs(Math.sin((P.straight * Math.PI) / 180)) * 1.2 : 1; x.scale(z, z); x.drawImage(c, -c.width / 2, -c.height / 2); c = o; }
      if (!(preview && (tool === "crop" || tool === "passport"))) { const r = P.crop; if (r.w < 1 || r.h < 1 || r.x > 0 || r.y > 0) { const o = canvasOf(r.w * c.width, r.h * c.height); ctx(o).drawImage(c, r.x * c.width, r.y * c.height, r.w * c.width, r.h * c.height, 0, 0, o.width, o.height); c = o; } }
    }
    if (tool === "adjust" || P.preset !== "none" || Object.values(P.adj).some(Boolean)) { const [b, cc, s, w] = PRESETS[P.preset] || PRESETS.none; c = adjust(c, { b: P.adj.b + b, c: P.adj.c + cc, s: Math.max(-100, P.adj.s + s), w: P.adj.w + w, sharp: P.adj.sharp }); }
    if (P.blur.length) { const o = canvasOf(c.width, c.height); ctx(o).drawImage(c, 0, 0); for (const r of P.blur) pixelate(o, r, P.block); c = o; }
    if (tool === "bg") {
      const m = engineOn() ? maskFor(src, c, true) : null;
      if (m) c = V.applyMask(c, m, P.bgWhite ? [255, 255, 255] : null);
      else { c = cutBackground(c, P.tol, P.bgWhite ? [255, 255, 255] : null); if (c.cutFailed && !preview) toast("The background is too close in colour to the subject to remove. Try a plainer wall, or lower the strength."); }
    }
    if (tool === "passport" && !preview) {
      const m = P.ppWhite && engineOn() ? maskFor(src, c, true) : null;
      let pp = m ? V.applyMask(c, m, [255, 255, 255]) : P.ppWhite ? cutBackground(c, P.ppTol, [255, 255, 255]) : c; if (pp.cutFailed) toast("Your background was kept: it is too close in colour to you to whiten safely. A plain light wall works best."); pp = resizeTo(pp, 413, 531); // 35 × 45 mm at 300 dpi
      if (P.ppSheet === "single") c = pp; else {
        const four = P.ppSheet === "4x6", S = four ? canvasOf(1800, 1200) : canvasOf(2480, 3508), x = ctx(S); x.fillStyle = "#fff"; x.fillRect(0, 0, S.width, S.height);
        const cols = Math.floor((S.width - 60) / 453), rows = Math.floor((S.height - 60) / 571);
        for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) { x.drawImage(pp, 40 + k * 453, 40 + r * 571); x.strokeStyle = "#ccc"; x.strokeRect(40 + k * 453 - 0.5, 40 + r * 571 - 0.5, 414, 532); }
        c = S;
      }
    }
    if (tool === "text" && (P.text.trim() || P.logo)) {
      const o = canvasOf(c.width, c.height), x = ctx(o); x.drawImage(c, 0, 0); x.globalAlpha = P.opacity / 100;
      const size = Math.round((Math.min(o.width, o.height) * P.tsize) / 100), pad = size * 0.8;
      x.font = `800 ${size}px "Segoe UI", Roboto, Arial, sans-serif`; x.fillStyle = P.tcol; x.strokeStyle = P.tcol === "#ffffff" ? "rgba(0,0,0,.45)" : "rgba(255,255,255,.5)"; x.lineWidth = Math.max(1, size / 14);
      const pos = (tw, th) => ({ tl: [pad, pad], tc: [(o.width - tw) / 2, pad], tr: [o.width - tw - pad, pad], ml: [pad, (o.height - th) / 2], c: [(o.width - tw) / 2, (o.height - th) / 2], mr: [o.width - tw - pad, (o.height - th) / 2], bl: [pad, o.height - th - pad], bc: [(o.width - tw) / 2, o.height - th - pad], br: [o.width - tw - pad, o.height - th - pad] }[P.tpos]);
      if (P.text.trim()) {
        x.textBaseline = "top"; const tw = x.measureText(P.text).width;
        if (P.tile) { x.save(); x.translate(o.width / 2, o.height / 2); x.rotate(-Math.PI / 6); for (let yy = -o.height; yy < o.height; yy += size * 3) for (let xx = -o.width; xx < o.width; xx += tw + size * 2) { x.strokeText(P.text, xx, yy); x.fillText(P.text, xx, yy); } x.restore(); }
        else { const [px, py] = pos(tw, size); x.strokeText(P.text, px, py); x.fillText(P.text, px, py); }
      }
      if (P.logo) { const lw = o.width * 0.18, lh = lw * (P.logo.height / P.logo.width); const [px, py] = pos(lw, lh); x.drawImage(P.logo, px, P.text.trim() && !P.tile ? py - lh - pad * 0.3 : py, lw, lh); }
      c = o;
    }
    if (P.w && P.h && tool === "size") c = resizeTo(c, P.w, P.h);
    return c;
  };
  const outType = () => (tool === "bg" && !P.bgWhite ? "image/png" : tool === "convert" || tool === "size" ? P.type : "image/jpeg");
  const ext = (t) => (t === "image/png" ? "png" : t === "image/webp" ? "webp" : "jpg");
  const finalAll = async () => {
    const b = busy("Working on the pictures…"); const outs = [];
    try {
      const list = tool === "collage" ? [{ name: "collage", canvas: collage(imgs.map((i) => i.canvas), P.layout, P.gap, P.gapBg) }] : imgs;
      for (const [i, im] of list.entries()) {
        b.set(list.length > 1 ? `Picture ${i + 1} of ${list.length}…` : "Working on the picture…", i / list.length);
        if (tool !== "collage" && engineOn() && (tool === "bg" || (tool === "passport" && P.ppWhite))) { finish(im.canvas); await Promise.all(pending.values()); } // the person mask first
        const c = tool === "collage" ? im.canvas : finish(im.canvas), type = outType();
        const blob = await encodeUnder(c, type, tool === "size" ? Number(P.maxKB) || 0 : 0, type === "image/png" ? 1 : P.q / 100);
        outs.push({ name: `${im.name}-${tool}.${ext(type)}`, blob, canvas: c });
      }
      return outs;
    } catch (e) { toast(e.message || "That didn't work."); return null; } finally { b.done(); }
  };
  const save = async (share) => {
    const outs = await finalAll(); if (!outs?.length) return;
    if (outs.length === 1) return deliver(outs[0].blob, outs[0].name, share);
    deliver(new Blob([zipFiles(await Promise.all(outs.map(async (o) => [o.name, new Uint8Array(await o.blob.arrayBuffer())])))], { type: "application/zip" }), `pictures-${tool}.zip`, share);
  };

  /* live preview */
  let rq = 0, est = null, estN = 0;
  const render = () => {
    if (!imgs.length) return; cancelAnimationFrame(rq);
    rq = requestAnimationFrame(async () => {
      const src = imgs[cur].canvas;
      const c = tool === "collage" ? toCanvas(collage(imgs.map((i) => toCanvas(i.canvas, 700)), P.layout, P.gap, P.gapBg), 900) : finish(src, true);
      view.width = c.width; view.height = c.height; const x = ctx(view); x.clearRect(0, 0, c.width, c.height); x.drawImage(c, 0, 0);
      drawLayer();
      info.textContent = `${imgs[cur].name} · ${src.width}×${src.height}${imgs[cur].size ? ` · ${Math.round(imgs[cur].size / 1024)} KB` : ""}${imgs.length > 1 ? ` · ${imgs.length} pictures (tools apply to all)` : ""}`;
      if (tool === "size") { clearTimeout(est); const mine = ++estN; est = setTimeout(async () => { const t = outType(); const b = await encodeUnder(finish(src), t, Number(P.maxKB) || 0, t === "image/png" ? 1 : P.q / 100).catch(() => null); if (b && mine === estN) info.textContent = info.textContent.replace(/ → .*$/, "") + ` → about ${Math.round(b.size / 1024)} KB ${ext(t).toUpperCase()}`; }, 500); }
    });
  };
  /* crop box / blur boxes on top of the preview */
  const drawLayer = () => {
    layer.replaceChildren();
    if (tool === "crop" || tool === "passport") { const r = P.crop; const box = h("div", { class: "it-crop" }, ...["nw", "ne", "se", "sw"].map((k) => h("span", { class: `it-hd ${k}`, "data-k": k }))); box.style.setProperty("left", `${r.x * 100}%`); box.style.setProperty("top", `${r.y * 100}%`); box.style.setProperty("width", `${r.w * 100}%`); box.style.setProperty("height", `${r.h * 100}%`); layer.append(box); }
    if (tool === "blur") for (const r of P.blur) { const b = h("div", { class: "it-blurbox" }); b.style.setProperty("left", `${r.x * 100}%`); b.style.setProperty("top", `${r.y * 100}%`); b.style.setProperty("width", `${r.w * 100}%`); b.style.setProperty("height", `${r.h * 100}%`); layer.append(b); }
  };
  const aspectOf = () => (tool === "passport" ? 35 / 45 : { free: 0, "1:1": 1, "4:3": 4 / 3, "3:4": 3 / 4, "16:9": 16 / 9, "9:16": 9 / 16, a4: 210 / 297 }[P.aspect] || 0);
  const fitAspect = () => { const a = aspectOf(); if (!a) return; const ir = view.width / view.height; let w = 0.9, hh = (w * ir) / a; if (hh > 0.9) { hh = 0.9; w = (hh * a) / ir; } P.crop = { x: (1 - w) / 2, y: (1 - hh) / 2, w, h: hh }; };
  /** v2.42.6 passport: put the box on the face the photo engine finds (head about 72% of the height, a little room above). */
  const placeFace = async (src) => {
    if (P.rot || P.flipH || P.flipV || P.straight) return;
    await wantEngine(); if (!V) return;
    const f = await V.findFace(src); if (!f || tool !== "passport" || imgs[cur]?.canvas !== src) return;
    const b = V.passportFrame(f, src.width, src.height);
    P.crop = { x: b.x / src.width, y: b.y / src.height, w: b.w / src.width, h: b.h / src.height }; drawLayer();
  };
  let drag = null;
  const rel = (e) => { const r = layer.getBoundingClientRect(); return { x: clamp((e.clientX - r.left) / r.width, 0, 1), y: clamp((e.clientY - r.top) / r.height, 0, 1) }; };
  layer.addEventListener("pointerdown", (e) => {
    try { layer.setPointerCapture(e.pointerId); } catch { /* gone */ }
    const p = rel(e);
    if (tool === "blur") { drag = { kind: "new", x0: p.x, y0: p.y, r: { x: p.x, y: p.y, w: 0, h: 0 } }; P.blur.push(drag.r); return; }
    if (tool !== "crop" && tool !== "passport") return;
    const k = e.target.dataset?.k; drag = k ? { kind: k, start: { ...P.crop } } : { kind: "move", p0: p, start: { ...P.crop } };
  });
  layer.addEventListener("pointermove", (e) => {
    if (!drag) return; const p = rel(e);
    if (drag.kind === "new") { Object.assign(drag.r, { x: Math.min(p.x, drag.x0), y: Math.min(p.y, drag.y0), w: Math.abs(p.x - drag.x0), h: Math.abs(p.y - drag.y0) }); drawLayer(); return; }
    const s = drag.start, a = aspectOf(), ir = view.width / view.height; let r = { ...s };
    if (drag.kind === "move") { r.x = clamp(s.x + p.x - drag.p0.x, 0, 1 - s.w); r.y = clamp(s.y + p.y - drag.p0.y, 0, 1 - s.h); }
    else {
      const right = drag.kind.includes("e"), bottom = drag.kind.includes("s");
      let x1 = right ? s.x : p.x, x2 = right ? p.x : s.x + s.w, y1 = bottom ? s.y : p.y, y2 = bottom ? p.y : s.y + s.h;
      if (x2 - x1 < 0.05) (right ? (x2 = x1 + 0.05) : (x1 = x2 - 0.05)); if (y2 - y1 < 0.05) (bottom ? (y2 = y1 + 0.05) : (y1 = y2 - 0.05));
      r = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
      if (a) { const hh = (r.w * ir) / a; if (bottom) r.h = hh; else { r.y = y2 - hh; r.h = hh; } }
      r.x = clamp(r.x, 0, 1); r.y = clamp(r.y, 0, 1); r.w = Math.min(r.w, 1 - r.x); r.h = Math.min(r.h, 1 - r.y);
    }
    P.crop = r; drawLayer();
  });
  layer.addEventListener("pointerup", () => { if (drag?.kind === "new") P.blur = P.blur.filter((r) => r.w > 0.01 && r.h > 0.01); drag = null; render(); });

  /* tool panels */
  const field = (label, el, sub) => h("label", { class: "field" }, h("span", null, label), el, sub ? h("small", { class: "muted" }, sub) : null);
  const range = (min, max, val, on) => { const r = h("input", { type: "range", min, max, value: val }); r.addEventListener("input", () => { on(Number(r.value)); render(); }); return r; };
  const select = (opts, val, on) => { const s = h("select", { class: "input" }, opts.map(([v, l]) => h("option", { value: v, selected: v === val }, l))); s.addEventListener("change", () => { on(s.value); render(); }); return s; };
  const chipRow = (opts, val, on) => h("div", { class: "row wrap" }, opts.map(([v, l]) => h("button", { type: "button", class: "chip" + (v === val ? " on" : ""), onclick: () => { on(v); drawPanel(); render(); } }, l)));
  const engineChips = () => (V ? chipRow([["engine", "Find the person"], ["colour", "Plain wall (colour)"]], P.engine ? "engine" : "colour", (v) => (P.engine = v === "engine")) : null);
  const drawPanel = () => {
    if (tool === "bg" || tool === "passport") wantEngine();
    chips.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.t === tool));
    const src = imgs[cur]?.canvas;
    if ((tool === "crop" || tool === "passport") && src) { if (tool === "passport") P.aspect = "pp"; setTimeout(async () => { fitAspect(); drawLayer(); if (tool === "passport") await placeFace(src); }, 30); }
    const parts = {
      size: () => [chipRow([["50", "50 KB"], ["100", "100 KB"], ["200", "200 KB"], ["500", "500 KB"], ["1024", "1 MB"], ["0", "No limit"]], String(P.maxKB), (v) => (P.maxKB = Number(v))),
        field("Under this many KB", (() => { const i = h("input", { class: "input", type: "number", min: 0, value: P.maxKB }); i.addEventListener("change", () => { P.maxKB = Number(i.value) || 0; render(); }); return i; })(), "For JAMB, school portals, visas and WhatsApp."),
        h("div", { class: "row wrap" }, field("Width (px)", (() => { const i = h("input", { class: "input", type: "number", min: 0, placeholder: src ? String(src.width) : "" }); i.addEventListener("change", () => { P.w = Number(i.value) || 0; P.h = P.w && src ? Math.round((P.w * src.height) / src.width) : 0; render(); }); return i; })(), "Height follows"),
          field("Format", select([["image/jpeg", "JPG"], ["image/webp", "WebP (smallest)"], ["image/png", "PNG (no loss)"]], P.type, (v) => (P.type = v))))],
      convert: () => [field("Save as", select([["image/jpeg", "JPG"], ["image/png", "PNG"], ["image/webp", "WebP"]], P.type, (v) => (P.type = v))), field("Quality", range(40, 100, P.q, (v) => (P.q = v))), h("p", { class: "small muted" }, "HEIC, GIF, BMP and AVIF pictures come out as everyday JPG, PNG or WebP.")],
      crop: () => [chipRow([["free", "Free"], ["1:1", "Square"], ["4:3", "4:3"], ["3:4", "3:4"], ["16:9", "16:9"], ["9:16", "Story"], ["a4", "A4"]], P.aspect, (v) => { P.aspect = v; P.crop = { x: 0, y: 0, w: 1, h: 1 }; }),
        h("div", { class: "row wrap" }, h("button", { class: "chip", type: "button", onclick: () => { P.rot = (P.rot + 270) % 360; render(); } }, icon("back"), "Left"), h("button", { class: "chip", type: "button", onclick: () => { P.rot = (P.rot + 90) % 360; render(); } }, icon("next"), "Right"), h("button", { class: "chip", type: "button", onclick: () => { P.flipH = !P.flipH; render(); } }, "Flip ↔"), h("button", { class: "chip", type: "button", onclick: () => { P.flipV = !P.flipV; render(); } }, "Flip ↕")),
        field("Straighten", range(-15, 15, P.straight, (v) => (P.straight = v)))],
      adjust: () => [chipRow(Object.keys(PRESETS).map((k) => [k, k === "none" ? "None" : k === "bw" ? "B&W" : k[0].toUpperCase() + k.slice(1)]), P.preset, (v) => (P.preset = v)),
        field("Brightness", range(-60, 60, P.adj.b, (v) => (P.adj.b = v))), field("Contrast", range(-60, 60, P.adj.c, (v) => (P.adj.c = v))), field("Colour", range(-100, 80, P.adj.s, (v) => (P.adj.s = v))), field("Warmth", range(-40, 40, P.adj.w, (v) => (P.adj.w = v))), field("Sharpen", range(0, 100, P.adj.sharp, (v) => (P.adj.sharp = v)))],
      passport: () => [h("p", { class: "small muted" }, engineOn() ? "Drag the box over head and shoulders (35 × 45 mm). Everything behind you turns white." : "Drag the box over head and shoulders (35 × 45 mm). The plain background behind you turns white."), chipRow([["white", "White background"], ["keep", "Keep my background"]], P.ppWhite ? "white" : "keep", (v) => (P.ppWhite = v === "white")), P.ppWhite ? engineChips() : null, P.ppWhite && !engineOn() ? field("Background clean-up", range(10, 70, P.ppTol, (v) => (P.ppTol = v)), "Raise it if the wall still shows; lower it if your hair or clothes fade.") : null,
        chipRow([["single", "One photo"], ["4x6", "6 on a 4×6 print"], ["a4", "Full A4 sheet"]], P.ppSheet, (v) => (P.ppSheet = v))],
      text: () => [field("Words", (() => { const i = h("input", { class: "input", value: P.text, placeholder: "e.g. © Amina Fabrics, or CONFIDENTIAL" }); i.addEventListener("input", () => { P.text = i.value; render(); }); return i; })()),
        chipRow([["tl", "↖"], ["tc", "↑"], ["tr", "↗"], ["c", "•"], ["bl", "↙"], ["bc", "↓"], ["br", "↘"]], P.tpos, (v) => (P.tpos = v)),
        field("Size", range(2, 20, P.tsize, (v) => (P.tsize = v))), field("See-through", range(10, 100, P.opacity, (v) => (P.opacity = v))),
        h("div", { class: "row wrap" }, (() => { const c = h("input", { type: "color", value: P.tcol }); c.addEventListener("input", () => { P.tcol = c.value; render(); }); return c; })(), h("label", { class: "check" }, (() => { const c = h("input", { type: "checkbox", checked: P.tile }); c.addEventListener("change", () => { P.tile = c.checked; render(); }); return c; })(), " Repeat across the picture"),
          h("button", { class: "chip", type: "button", onclick: async () => { const f = await pick("image/*"); if (f[0]) { P.logo = toCanvas(await decode(f[0]), 800); render(); } } }, icon("image"), P.logo ? "Change logo" : "Add a logo"))],
      blur: () => [h("p", { class: "small muted" }, "Drag over faces, plate numbers, account numbers or addresses."), field("Strength", range(1, 6, P.block, (v) => (P.block = v))), h("button", { class: "btn ghost small", type: "button", onclick: () => { P.blur.pop(); render(); } }, "Undo last")],
      bg: () => [engineChips(), h("p", { class: "small muted" }, engineOn() ? "Simrah's photo engine finds the person and removes everything else, even a busy background. Done on your phone, no AI." : "Works best on a plain wall or table. Done on your phone, no AI."), engineOn() ? null : field("Strength", range(10, 100, P.tol, (v) => (P.tol = v))), chipRow([["white", "White background"], ["clear", "See-through (PNG)"]], P.bgWhite ? "white" : "clear", (v) => (P.bgWhite = v === "white"))],
      collage: () => [chipRow([["grid", "Grid"], ["vstack", "Stitch down"], ["hstack", "Stitch across"]], P.layout, (v) => (P.layout = v)), field("Gap", range(0, 60, P.gap, (v) => (P.gap = v))), h("p", { class: "small muted" }, imgs.length < 2 ? "Add two or more pictures." : `${imgs.length} pictures.`)],
      strip: () => [h("p", null, "Saving removes the hidden details phones put in photos: where it was taken (GPS), the phone model and the date. The picture itself is unchanged.")],
    };
    panel.replaceChildren(...(parts[tool]?.() || []),
      aiOn ? h("div", { class: "it-ai" }, h("small", null, "Simrah (AI, switched on by your administrator)"), h("div", { class: "row wrap" }, ...[["describe", "Describe this picture"], ["text", "Read the text in it"]].map(([t, l]) => h("button", { class: "chip", type: "button", onclick: () => askAi(t) }, icon("sparkle"), l))), h("div", { class: "it-ai-out" })) : null);
  };
  const askAi = async (task) => {
    const out = panel.querySelector(".it-ai-out"); out.textContent = "Simrah is looking…";
    try { const c = toCanvas(imgs[cur].canvas, 1600); const r = await api.post("/api/docs/image-ai", { task, image: c.toDataURL("image/jpeg", 0.82) }); out.textContent = r.text || "Nothing found."; }
    catch (e) { out.textContent = e.message; }
  };

  main.replaceChildren(h("div", { class: "dc it" },
    h("div", { class: "dc-dhead" }, h("a", { class: "icon-btn", href: "/docs", "data-link": "", "aria-label": "Simrah Docs" }, icon("back")), h("div", { class: "grow" }, h("h2", { class: "page-title" }, "Image tools"), h("small", { class: "dc-meta" }, "On your phone · no AI · nothing uploaded"))),
    empty, work));
  const want = new URLSearchParams(location.search).get("tool"); if (want && TOOLS.some(([id]) => id === want)) tool = want;
  drawPanel();
}
