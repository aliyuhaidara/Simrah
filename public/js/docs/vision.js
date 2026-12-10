// v2.42.6 Simrah's eyes on the phone: MediaPipe Tasks Vision (Apache-2.0, github.com/google-ai-edge/mediapipe),
// served from this site (public/vendor/mediapipe) so it works offline and costs no AI.
//  - findFace: where the face is (BlazeFace), for passport photos that frame the head properly.
//  - personMask: which pixels are the person (selfie segmenter), to remove or whiten a background behind someone,
//    even a busy one that the colour method can't handle.
// About 4 MB on the wire once (the engine, 3.5 MB compressed, and two small models); the service worker keeps it.
// Anything that fails (an old phone, no WebGL, not downloaded) returns null, and the colour method carries on.

const BASE = "/vendor/mediapipe";
const READY = "simrah.vision.ready", ASKED = "simrah.vision.asked";
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };

export const visionReady = () => ls.get(READY) === "1";
export const visionPossible = () => typeof WebAssembly === "object" && typeof document === "object";
const declined = () => ls.get(ASKED) === "no";

/**
 * May the phone use (or fetch) the vision engine now? Yes when it is here already, or on Wi-Fi; on mobile data the
 * person is asked once (about 4 MB) when `ask` is true. Offline with nothing here: no.
 */
export async function mayUseVision({ ask = true } = {}) {
  try {
    if (!visionPossible()) return false;
    if (visionReady()) return true;
    if (navigator.onLine === false) return false;
    const { onWifi, lowData } = await import("../datameter.js");
    if (onWifi() && !lowData()) return true;
    if (!ask || declined()) return false;
    const { confirmDialog } = await import("../ui.js");
    const yes = await confirmDialog("Use Simrah's photo engine?", "It finds faces and cuts people out of busy backgrounds, on this phone, free and offline. It needs a one-time download of about 4 MB.", "Download (4 MB)", false);
    if (!yes) ls.set(ASKED, "no");
    return yes;
  } catch { return false; }
}

let libP = null, filesP = null, faceP = null, segP = null;
const lib = () => (libP ||= import(`${BASE}/vision_bundle.mjs`).catch((e) => { libP = null; throw e; }));
const files = () => (filesP ||= lib().then((L) => L.FilesetResolver.forVisionTasks(`${BASE}/wasm`)).catch((e) => { filesP = null; throw e; }));
/** The GPU is quicker where it works; some phones refuse it, so the CPU is the fallback. */
async function make(Task, model, extra) {
  const L = await lib(), fs = await files();
  for (const delegate of ["GPU", "CPU"]) {
    try { return await L[Task].createFromOptions(fs, { baseOptions: { modelAssetPath: `${BASE}/models/${model}`, delegate }, runningMode: "IMAGE", ...extra }); }
    catch (e) { if (delegate === "CPU") throw e; }
  }
}
const faceTask = () => (faceP ||= make("FaceDetector", "blaze_face_short_range.tflite", { minDetectionConfidence: 0.5 }).then((t) => { ls.set(READY, "1"); return t; }).catch((e) => { faceP = null; throw e; }));
const segTask = () => (segP ||= make("ImageSegmenter", "selfie_segmenter.tflite", { outputConfidenceMasks: true, outputCategoryMask: false }).then((t) => { ls.set(READY, "1"); return t; }).catch((e) => { segP = null; throw e; }));

/** A copy no longer than `side` on its long side (the models work on small pictures; big ones only cost time). */
function small(src, side) {
  const W = src.width, H = src.height, k = Math.min(1, side / Math.max(W, H));
  const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k));
  c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
  return { c, k };
}

/** The biggest face in the picture as { x, y, w, h } in the picture's own pixels, or null. */
export async function findFace(src) {
  try {
    const t = await faceTask(), { c, k } = small(src, 640);
    const faces = t.detect(c)?.detections || [];
    const best = faces.map((f) => f.boundingBox).filter(Boolean).sort((a, b) => b.width * b.height - a.width * a.height)[0];
    return best ? { x: best.originX / k, y: best.originY / k, w: best.width / k, h: best.height / k } : null;
  } catch { return null; }
}

/**
 * How sure the engine is that each pixel is the person: { w, h, data: Float32Array 0..1 } at a working size
 * (scaled to the picture when used), or null.
 */
export async function personMask(src) {
  try {
    const t = await segTask(), { c } = small(src, 512);
    const r = t.segment(c);
    const m = r?.confidenceMasks?.[0];
    if (!m) return null;
    const out = { w: m.width, h: m.height, data: new Float32Array(m.getAsFloat32Array()) };
    r.close?.();
    return out;
  } catch { return null; }
}

/** Share of the picture the mask says is the person: too little or nearly all means it didn't find anyone. */
export function maskCover(mask) { let n = 0; for (const v of mask.data) n += v > 0.5 ? 1 : 0; return n / mask.data.length; }

/**
 * The picture with everything but the person replaced by `fill` ([r,g,b]) or made see-through (fill null).
 * Edges are blended by the engine's confidence, so hair and shoulders stay soft. Pure apart from the canvas.
 */
export function applyMask(src, mask, fill = [255, 255, 255]) {
  const W = src.width, H = src.height;
  const o = document.createElement("canvas"); o.width = W; o.height = H;
  const x = o.getContext("2d", { willReadFrequently: true }); x.drawImage(src, 0, 0);
  const img = x.getImageData(0, 0, W, H), d = img.data;
  const mw = mask.w, mh = mask.h, md = mask.data, sx = mw / W, sy = mh / H;
  for (let y = 0; y < H; y++) {
    const my = Math.min(mh - 1, y * sy), y0 = my | 0, y1 = Math.min(mh - 1, y0 + 1), fy = my - y0;
    for (let X = 0; X < W; X++) {
      const mx = Math.min(mw - 1, X * sx), x0 = mx | 0, x1 = Math.min(mw - 1, x0 + 1), fx = mx - x0;
      const v = (md[y0 * mw + x0] * (1 - fx) + md[y0 * mw + x1] * fx) * (1 - fy) + (md[y1 * mw + x0] * (1 - fx) + md[y1 * mw + x1] * fx) * fy;
      // a narrow ramp: firmly person or firmly background, with a soft edge between
      const a = Math.max(0, Math.min(1, (v - 0.35) / 0.3)), p = (y * W + X) * 4;
      if (fill) { d[p] = d[p] * a + fill[0] * (1 - a); d[p + 1] = d[p + 1] * a + fill[1] * (1 - a); d[p + 2] = d[p + 2] * a + fill[2] * (1 - a); }
      else d[p + 3] = d[p + 3] * a;
    }
  }
  x.putImageData(img, 0, 0);
  return o;
}

/** Cuts the person out: the canvas with the background replaced, or null when no person was found. */
export async function cutPerson(src, fill = [255, 255, 255]) {
  const m = await personMask(src);
  if (!m) return null;
  const cover = maskCover(m);
  if (cover < 0.04 || cover > 0.97) return null;
  return applyMask(src, m, fill);
}

/**
 * The 35 × 45 mm passport frame around a face box from a face finder (which covers brows to mouth, not the whole head).
 * The head (crown to chin, about 1.85 × the box) fills about 72% of the height, with a little room above it, as
 * passport rules ask (32–36 mm of 45 mm). Returns { x, y, w, h } inside a W × H picture. Pure.
 */
export function passportFrame(face, W, H) {
  const head = face.h * 1.85, crown = face.y - face.h * 0.62;
  let h = Math.min(H, head / 0.72), w = h * (35 / 45);
  if (w > W) { w = W; h = w * (45 / 35); }
  const x = Math.max(0, Math.min(W - w, face.x + face.w / 2 - w / 2)), y = Math.max(0, Math.min(H - h, crown - h * 0.09));
  return { x, y, w, h };
}

/** Downloads the engine and both models now, so the first photo is quick and works offline. */
export async function prepareVision() { await Promise.all([faceTask(), segTask()]); return true; }
