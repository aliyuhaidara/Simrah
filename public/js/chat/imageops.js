// v2.42 Image jobs Simrah does in the chat, on the phone (no AI, no upload): the same engine as Docs → Image tools,
// with sensible automatic choices so one sentence is enough ("make it a passport photo", "remove the background").
// Each result can be fine-tuned in Image tools.
import { canvasOf, rotate as rotateCanvas } from "../docs/imaging.js";
import { adjust, cutBackground, resizeTo } from "../docs/imagetools.js";

const ctx = (c) => c.getContext("2d", { willReadFrequently: true });
const PRESETS = { none: [0, 0, 0, 0], vivid: [5, 18, 35, 0], warm: [4, 6, 8, 22], cool: [0, 6, 0, -22], bw: [0, 18, -100, 0], vintage: [6, -8, -35, 18], bright: [22, 8, 6, 0] };

/** Crops to a width:height ratio around a centre point (cx, cy in 0..1). */
export function cropTo(c, ratio, cx = 0.5, cy = 0.5) {
  let w = c.width, h = Math.round(w / ratio);
  if (h > c.height) { h = c.height; w = Math.round(h * ratio); }
  const x = Math.round(Math.min(Math.max(0, cx * c.width - w / 2), c.width - w)), y = Math.round(Math.min(Math.max(0, cy * c.height - h / 2), c.height - h));
  const o = canvasOf(w, h); ctx(o).drawImage(c, x, y, w, h, 0, 0, w, h); return o;
}
/** v2.42.6 Simrah's photo engine (MediaPipe), when it's on this phone or may be fetched now. */
async function vision() {
  try { const V = await import("../docs/vision.js"); return (await V.mayUseVision()) ? V : null; } catch { return null; }
}
/** Where the face is: Simrah's photo engine, then the phone's own face finder, otherwise the usual place in a portrait. */
async function faceBox(c, V) {
  if (V) { const f = await V.findFace(c); if (f) return f; }
  try {
    if ("FaceDetector" in self) {
      const faces = await new self.FaceDetector({ fastMode: true, maxDetectedFaces: 1 }).detect(c);
      const b = faces?.[0]?.boundingBox; if (b?.width) return { x: b.x, y: b.y, w: b.width, h: b.height };
    }
  } catch { /* not on this phone */ }
  return null;
}
/** A 35 × 45 mm passport photo (413 × 531 px at 300 dpi): head and shoulders, centred, background whitened. */
export async function passport(src, { white = true, sheet = "single" } = {}) {
  const r = 35 / 45, V = await vision(), f = await faceBox(src, V);
  let c;
  if (f) { // v2.42.6 head about 72% of the height, a little room above, shoulders in (the face box is brows to mouth)
    const { passportFrame } = await import("../docs/vision.js"), b = passportFrame(f, src.width, src.height);
    const w = Math.round(b.w), h = Math.round(b.h);
    c = canvasOf(w, h); ctx(c).drawImage(src, b.x, b.y, b.w, b.h, 0, 0, w, h);
  } else c = cropTo(src, r, 0.5, src.height > src.width ? 0.42 : 0.5); // a portrait photo: the face sits a little above the middle
  let note = f ? "" : "I centred the photo; adjust the box in Image tools if the head isn't in the middle.";
  let pp = c;
  const byEngine = white && V ? await V.cutPerson(c, [255, 255, 255]) : null; // a busy background behind you too
  if (byEngine) pp = byEngine;
  else if (white) { const cut = cutBackground(c, 28, [255, 255, 255]); if (cut.cutFailed) note = "Your background was kept: it is too close in colour to you to whiten safely. A plain light wall works best."; else pp = cut; }
  pp = resizeTo(pp, 413, 531);
  if (sheet === "single") return { canvas: pp, note };
  const four = sheet === "4x6", S = four ? canvasOf(1800, 1200) : canvasOf(2480, 3508), x = ctx(S); x.fillStyle = "#fff"; x.fillRect(0, 0, S.width, S.height);
  const cols = Math.floor((S.width - 60) / 453), rows = Math.floor((S.height - 60) / 571);
  for (let i = 0; i < rows; i++) for (let k = 0; k < cols; k++) { x.drawImage(pp, 40 + k * 453, 40 + i * 571); x.strokeStyle = "#ccc"; x.strokeRect(40 + k * 453 - 0.5, 40 + i * 571 - 0.5, 414, 532); }
  return { canvas: S, note: `${rows * cols} photos on one ${four ? "4 × 6 inch" : "A4"} sheet, ready to print and cut.${note ? ` ${note}` : ""}` };
}
export async function removeBackground(c, { white = true } = {}) {
  const V = await vision(), person = V ? await V.cutPerson(c, white ? [255, 255, 255] : null) : null;
  if (person) return { canvas: person, failed: false, note: "" };
  const out = cutBackground(c, 40, white ? [255, 255, 255] : null);
  return { canvas: out.cutFailed ? c : out, failed: !!out.cutFailed, note: out.cutFailed ? "I couldn't remove this background safely: it is too close in colour to the subject, or touches it on every side. A photo against a plain wall works best, or adjust the strength in Image tools." : "" };
}
export const turn = (c, deg) => rotateCanvas(c, deg);
export function flip(c, vertical = false) { const o = canvasOf(c.width, c.height), x = ctx(o); x.translate(vertical ? 0 : o.width, vertical ? o.height : 0); x.scale(vertical ? 1 : -1, vertical ? -1 : 1); x.drawImage(c, 0, 0); return o; }
export function filter(c, preset = "bw") { const [b, cc, s, w] = PRESETS[preset] || PRESETS.bw; return adjust(c, { b, c: cc, s, w }); }
export const enhance = (c) => adjust(c, { b: 6, c: 10, s: 8, sharp: 35 });
export function resize(c, { w = 0, h = 0, pct = 0 } = {}) { if (pct) return resizeTo(c, Math.max(1, Math.round((c.width * pct) / 100)), Math.max(1, Math.round((c.height * pct) / 100))); return resizeTo(c, w, h); }
export function watermark(c, text) {
  const o = canvasOf(c.width, c.height), x = ctx(o); x.drawImage(c, 0, 0);
  const size = Math.max(14, Math.round(Math.min(o.width, o.height) * 0.07));
  x.globalAlpha = 0.35; x.font = `800 ${size}px "Segoe UI", Roboto, Arial, sans-serif`; x.fillStyle = "#ffffff"; x.strokeStyle = "rgba(0,0,0,.5)"; x.lineWidth = Math.max(1, size / 14); x.textBaseline = "middle";
  const tw = x.measureText(text).width;
  x.save(); x.translate(o.width / 2, o.height / 2); x.rotate(-Math.PI / 6);
  for (let yy = -o.height; yy < o.height; yy += size * 3.2) for (let xx = -o.width; xx < o.width; xx += tw + size * 2.5) { x.strokeText(text, xx, yy); x.fillText(text, xx, yy); }
  x.restore(); return o;
}
/** Pictures joined into one: side by side, one under the other (screenshots), or a grid. */
export function collage(list, layout = "grid", gap = 12) {
  if (layout === "row" || layout === "column") {
    const H = layout === "row" ? Math.min(...list.map((c) => c.height), 1600) : 0, W = layout === "column" ? Math.min(...list.map((c) => c.width), 1400) : 0;
    const parts = list.map((c) => (layout === "row" ? resizeTo(c, Math.round((c.width * H) / c.height), H) : resizeTo(c, W, Math.round((c.height * W) / c.width))));
    const o = layout === "row" ? canvasOf(parts.reduce((n, p) => n + p.width, 0) + gap * (parts.length - 1), H) : canvasOf(W, parts.reduce((n, p) => n + p.height, 0) + gap * (parts.length - 1));
    const x = ctx(o); x.fillStyle = "#fff"; x.fillRect(0, 0, o.width, o.height);
    let at = 0; for (const p of parts) { if (layout === "row") { x.drawImage(p, at, 0); at += p.width + gap; } else { x.drawImage(p, 0, at); at += p.height + gap; } }
    return o;
  }
  const cols = Math.ceil(Math.sqrt(list.length)), rows = Math.ceil(list.length / cols), cell = 800;
  const o = canvasOf(cols * cell + gap * (cols + 1), rows * cell + gap * (rows + 1)), x = ctx(o); x.fillStyle = "#fff"; x.fillRect(0, 0, o.width, o.height);
  list.forEach((c, i) => { const sq = resizeTo(cropTo(c, 1), cell, cell); x.drawImage(sq, gap + (i % cols) * (cell + gap), gap + Math.floor(i / cols) * (cell + gap)); });
  return o;
}
/** Drawing the picture afresh leaves its camera and location details behind. */
export const strip = (c) => { const o = canvasOf(c.width, c.height); ctx(o).drawImage(c, 0, 0); return o; };

/** One request, every picture: [{ name, canvas }] → [{ name, canvas, type }] and a note. */
export async function runImageJob(act, args, pics) {
  const out = [], notes = new Set(), png = act === "bg" && args.white === false; let failed = 0;
  if (act === "collage") return { out: [{ name: `collage-${pics.length}`, canvas: collage(pics.map((p) => p.canvas), args.layout), type: "image/jpeg" }], note: "" };
  for (const p of pics) {
    let r = { canvas: p.canvas, note: "" };
    if (act === "passport") r = await passport(p.canvas, args);
    else if (act === "bg") r = await removeBackground(p.canvas, args);
    else if (act === "rotate") r.canvas = turn(p.canvas, args.deg);
    else if (act === "flip") r.canvas = flip(p.canvas, args.vertical);
    else if (act === "filter") r.canvas = filter(p.canvas, args.preset);
    else if (act === "enhance") r.canvas = enhance(p.canvas);
    else if (act === "crop") { const [a, b] = String(args.ratio || "1:1").split(":").map(Number); r.canvas = cropTo(p.canvas, a / b); }
    else if (act === "resize") r.canvas = resize(p.canvas, args);
    else if (act === "watermark") r.canvas = watermark(p.canvas, args.text || "SAMPLE");
    else if (act === "strip") r.canvas = strip(p.canvas);
    if (r.note) notes.add(r.note);
    if (r.failed) { failed++; continue; } // nothing changed: no copy of the same picture
    out.push({ name: `${p.name}-${act === "passport" ? "passport" : act}`, canvas: r.canvas, type: png ? "image/png" : "image/jpeg" });
  }
  return { out, note: [...notes].join(" "), failed };
}
export const SAY = { passport: "Your passport photo is ready (35 × 45 mm).", bg: "Background removed.", rotate: "Rotated.", flip: "Flipped.", filter: "Filter applied.", enhance: "Enhanced: a little brighter, more contrast and sharper.", crop: "Cropped.", resize: "Resized.", watermark: "Watermark added.", collage: "Joined into one picture.", strip: "Hidden camera and location details removed." };
