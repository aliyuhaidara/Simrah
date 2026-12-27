// v2.35 Simrah Docs: page detection off the main thread, so the camera preview never stutters. v2.91 it also reads the
// frame itself (the slowest part on a phone), and says how bright the picture is and how much it moved since the last one.
import { detectPage, refineQuad } from "./detect.js";
let c = null, x = null, last = null;
function feel(d, w, h) { // brightness on a 24-step grid
  const n = 24, g = new Uint8Array(n * n); let sum = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let s = 0; const X = Math.floor(((i + 0.5) * w) / n), Y = Math.floor(((j + 0.5) * h) / n); for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const p = (Math.min(h - 1, Y + b) * w + Math.min(w - 1, X + a)) * 4; s += d[p] * 0.3 + d[p + 1] * 0.59 + d[p + 2] * 0.11; } g[j * n + i] = s / 4; sum += s / 4; }
  let diff = 0; if (last) for (let i = 0; i < g.length; i++) diff += Math.abs(g[i] - last[i]);
  const motion = last ? diff / g.length : 0; last = g; return { lum: sum / g.length, motion };
}
self.onmessage = (e) => {
  let { buf, w, h, bmp } = e.data;
  try {
    let d;
    if (bmp) { w = bmp.width; h = bmp.height; if (!c || c.width !== w || c.height !== h) { c = new OffscreenCanvas(w, h); x = c.getContext("2d", { willReadFrequently: true }); last = null; } x.drawImage(bmp, 0, 0); bmp.close(); d = x.getImageData(0, 0, w, h).data; }
    else d = new Uint8ClampedArray(buf);
    const r = detectPage(d, w, h);
    if (r.quad) { const g = new Float32Array(w * h); for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = 0.3 * d[j] + 0.59 * d[j + 1] + 0.11 * d[j + 2]; r.quad = refineQuad(g, w, h, r.quad); }
    self.postMessage({ ...r, ...feel(d, w, h) });
  } catch (err) { self.postMessage({ quad: null, sharp: 0, lum: 128, motion: 0, error: String(err?.message || err) }); }
};
