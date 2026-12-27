// v2.34 Simrah Docs: picture processing on the phone. Finds the page in a photo, straightens it (perspective
// correction), removes shadows and evens the light, cleans it into colour, grey or black-and-white, checks for blur,
// splits book spreads, lays out ID cards at true size, and burns in signatures, text, watermarks, page numbers and
// redactions. Nothing here needs the network.

import { detectPage, refineQuad } from "./detect.js";
import { BADGE_RATIO, drawPortrait, drawBadge, logoImage, LOGO_RATIO, SLOGAN } from "./brand.js";
import { CAPTION, slogan } from "../poweredBy.js";
export { detectPage };
export const FILTERS =[["auto", "Auto"], ["colour", "Vivid colour"], ["gray", "Grey"], ["bw", "Black & white"], ["original", "Original"]];

// v2.91 everything here also runs in a background worker (docs/page-worker.js), where canvases are OffscreenCanvas.
export function canvasOf(w, hgt) {
  const W = Math.max(1, Math.round(w)), H = Math.max(1, Math.round(hgt));
  if (typeof document === "undefined") return new OffscreenCanvas(W, H);
  const c = document.createElement("canvas"); c.width = W; c.height = H; return c;
}
const ctx2d = (c) => c.getContext("2d", { willReadFrequently: true });
export const sizeOf = (s) => ({ w: s.videoWidth || s.naturalWidth || s.width, h: s.videoHeight || s.naturalHeight || s.height });

/** A Blob or File → something drawable, honouring the photo's EXIF rotation. */
export async function decode(blob) {
  try { return await createImageBitmap(blob, { imageOrientation: "from-image" }); } catch { /* older browsers */ }
  const url = URL.createObjectURL(blob);
  try { const img = new Image(); img.src = url; await img.decode(); return img; }
  catch { throw new Error("This picture couldn't be opened on this phone. Save it as JPG or PNG and try again."); }
  finally { setTimeout(() => URL.revokeObjectURL(url), 2000); }
}

/** Draws a source into a canvas no bigger than maxSide on its long side. */
export function toCanvas(src, maxSide = 3000) {
  const { w, h } = sizeOf(src), s = Math.min(1, maxSide / Math.max(w, h));
  const c = canvasOf(w * s, h * s), x = ctx2d(c); x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, c.width, c.height); return c;
}

export const toBlob = (canvas, type = "image/jpeg", q = 0.88) => canvas.convertToBlob ? canvas.convertToBlob({ type, quality: q }) : new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("The page couldn't be saved. The phone may be low on memory."))), type, q));
export async function toJpegBytes(canvas, q = 0.88) { return new Uint8Array(await (await toBlob(canvas, "image/jpeg", q)).arrayBuffer()); }
export async function thumbOf(canvas, side = 320) { return toBlob(toCanvas(canvas, side), "image/jpeg", 0.75); }

function grayOf(data, n) { const g = new Float32Array(n); for (let i = 0, j = 0; i < n; i++, j += 4) g[i] = 0.299 * data[j] + 0.587 * data[j + 1] + 0.114 * data[j + 2]; return g; }
function otsu(values) {
  const hist = new Float64Array(256); for (const v of values) hist[Math.min(255, Math.max(0, v | 0))]++;
  const total = values.length; let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, t = 128;
  for (let i = 0; i < 256; i++) { wB += hist[i]; if (!wB) continue; const wF = total - wB; if (!wF) break; sumB += i * hist[i]; const mB = sumB / wB, mF = (sum - sumB) / wF, between = wB * wF * (mB - mF) ** 2; if (between > best) { best = between; t = i; } }
  return t;
}
function boxBlur(src, w, h, r) {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) { let acc = 0, n = 0; for (let x = -r; x < w; x++) { if (x + r < w) { acc += src[y * w + x + r]; n++; } if (x - r - 1 >= 0) { acc -= src[y * w + x - r - 1]; n--; } if (x >= 0) tmp[y * w + x] = acc / n; } }
  for (let x = 0; x < w; x++) { let acc = 0, n = 0; for (let y = -r; y < h; y++) { if (y + r < h) { acc += tmp[(y + r) * w + x]; n++; } if (y - r - 1 >= 0) { acc -= tmp[(y - r - 1) * w + x]; n--; } if (y >= 0) out[y * w + x] = acc / n; } }
  return out;
}

/**
 * Finds the four corners of the page in a picture: [[x,y] top-left, top-right, bottom-right, bottom-left] in the
 * source's pixels, or null when no clear page stands out from the background.
 */
export const detectQuad = (src) => findPage(src).quad;
/** v2.91 The same, with how sharp the picture is: { quad, sharp }. The page is found on a tiny copy, then each edge is
 * followed on a bigger one, so the corners land on the paper's own corners (they were up to 40 pixels out). */
export function findPage(src) {
  const { w: W, h: H } = sizeOf(src); if (!W || !H) return { quad: null, sharp: 0 };
  const big = toCanvas(src, 1000), kb = big.width / W;
  const small = toCanvas(big, 256), k = small.width / W;
  const r = detectPage(ctx2d(small).getImageData(0, 0, small.width, small.height).data, small.width, small.height);
  let quad = r.quad ? r.quad.map(([x, y]) => [x / k, y / k]) : legacyQuad(small)?.map(([x, y]) => [x / k, y / k]);
  if (!quad) return { quad: null, sharp: r.sharp };
  const g = grayOf(ctx2d(big).getImageData(0, 0, big.width, big.height).data, big.width * big.height);
  const fine = refineQuad(g, big.width, big.height, quad.map(([x, y]) => [x * kb, y * kb]));
  return { quad: Object.assign(fine.map(([x, y]) => [x / kb, y / kb]), { sure: !!fine.sure }), sharp: r.sharp };
}
function legacyQuad(src) {
  const { w: W, h: H } = sizeOf(src); if (!W || !H) return null;
  const s = Math.min(1, 260 / Math.max(W, H)), w = Math.max(16, Math.round(W * s)), h = Math.max(16, Math.round(H * s));
  const c = canvasOf(w, h), x = ctx2d(c); x.drawImage(src, 0, 0, w, h);
  const g = boxBlur(grayOf(x.getImageData(0, 0, w, h).data, w * h), w, h, 1);
  const tries = [];
  const t = otsu(g);
  tries.push((v) => v > t); // a light page on a darker surface (the usual case)
  tries.push((v) => v > t + (255 - t) * 0.35); // a white page on a light-grey table
  let best = null;
  for (const test of tries) {
    const label = new Int32Array(w * h); let next = 0;
    for (let i = 0; i < w * h; i++) {
      if (label[i] || !test(g[i])) continue;
      next++; const stack = [i]; label[i] = next;
      const comp = { area: 0, tl: [1e9, 0, 0], tr: [-1e9, 0, 0], br: [-1e9, 0, 0], bl: [-1e9, 0, 0], edges: 0 };
      while (stack.length) {
        const p = stack.pop(), px = p % w, py = (p / w) | 0; comp.area++;
        if (px === 0 || py === 0 || px === w - 1 || py === h - 1) comp.edges++;
        if (px + py < comp.tl[0]) comp.tl = [px + py, px, py];
        if (px - py > comp.tr[0]) comp.tr = [px - py, px, py];
        if (px + py > comp.br[0]) comp.br = [px + py, px, py];
        if (py - px > comp.bl[0]) comp.bl = [py - px, px, py];
        for (const q of [p - 1, p + 1, p - w, p + w]) {
          if (q < 0 || q >= w * h || label[q]) continue;
          if ((q === p - 1 && px === 0) || (q === p + 1 && px === w - 1)) continue;
          if (test(g[q])) { label[q] = next; stack.push(q); }
        }
      }
      if (!best || comp.area > best.area) best = comp;
    }
    const share = best ? best.area / (w * h) : 0;
    // A page that fills nearly the whole frame, or one that runs along most of the border, is the background.
    if (best && share > 0.12 && share < 0.96 && best.edges < (w + h) * 1.2) break;
    best = null;
  }
  if (!best) return null;
  const quad = [best.tl, best.tr, best.br, best.bl].map(([, px, py]) => [px / s, py / s]);
  const area = Math.abs(quad.reduce((a, [x1, y1], i) => { const [x2, y2] = quad[(i + 1) % 4]; return a + x1 * y2 - x2 * y1; }, 0)) / 2;
  if (area < W * H * 0.1 || !convex(quad)) return null;
  return quad;
}
function convex(q) { let sign = 0; for (let i = 0; i < 4; i++) { const [a, b, c] = [q[i], q[(i + 1) % 4], q[(i + 2) % 4]]; const z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (!z) continue; if (sign && Math.sign(z) !== sign) return false; sign = Math.sign(z); } return true; }
export const fullQuad = (src, inset = 0) => { const { w, h } = sizeOf(src), dx = w * inset, dy = h * inset; return [[dx, dy], [w - dx, dy], [w - dx, h - dy], [dx, h - dy]]; };
export const quadMoved = (a, b, tol) => !a || !b || a.some((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1]) > tol);

/* Solves the 3×3 projective transform that maps the rectangle 0..W × 0..H onto the quad. */
function homography(W, H, q) {
  const src = [[0, 0], [W, 0], [W, H], [0, H]], A = [], B = [];
  for (let i = 0; i < 4; i++) {
    const [u, v] = src[i], [x, y] = q[i];
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]); B.push(x);
    A.push([0, 0, 0, u, v, 1, -u * y, -v * y]); B.push(y);
  }
  for (let col = 0; col < 8; col++) { // Gaussian elimination with partial pivoting
    let piv = col; for (let r = col + 1; r < 8; r++) if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
    [A[col], A[piv]] = [A[piv], A[col]]; [B[col], B[piv]] = [B[piv], B[col]];
    for (let r = 0; r < 8; r++) { if (r === col) continue; const f = A[r][col] / A[col][col]; if (!f) continue; for (let k = col; k < 8; k++) A[r][k] -= f * A[col][k]; B[r] -= f * B[col]; }
  }
  return B.map((b, i) => b / A[i][i]);
}

/** Straightens the page inside the quad into a flat rectangle, no larger than maxSide. */
export function warp(src, quad, maxSide = 2000) {
  const { w: SW, h: SH } = sizeOf(src);
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let W = Math.max(d(quad[0], quad[1]), d(quad[3], quad[2])), H = Math.max(d(quad[0], quad[3]), d(quad[1], quad[2]));
  const k = Math.min(1, maxSide / Math.max(W, H)); W = Math.max(8, Math.round(W * k)); H = Math.max(8, Math.round(H * k));
  const isRect = Math.abs(quad[0][1] - quad[1][1]) < 1 && Math.abs(quad[3][1] - quad[2][1]) < 1 && Math.abs(quad[0][0] - quad[3][0]) < 1 && Math.abs(quad[1][0] - quad[2][0]) < 1;
  const out = canvasOf(W, H), ox = ctx2d(out);
  if (isRect) { ox.imageSmoothingQuality = "high"; ox.drawImage(src, quad[0][0], quad[0][1], quad[1][0] - quad[0][0], quad[3][1] - quad[0][1], 0, 0, W, H); return out; }
  // v2.91 only the part of the picture the page covers is read, already reduced to about the size needed: several times
  // less work, and small print is averaged down instead of skipped over.
  const pad = 2, bx = Math.max(0, Math.floor(Math.min(...quad.map((p) => p[0]))) - pad), by = Math.max(0, Math.floor(Math.min(...quad.map((p) => p[1]))) - pad);
  const bw = Math.min(SW, Math.ceil(Math.max(...quad.map((p) => p[0]))) + pad) - bx, bh = Math.min(SH, Math.ceil(Math.max(...quad.map((p) => p[1]))) + pad) - by;
  const near = Math.min(1, k * 1.15), sc = canvasOf(Math.max(2, bw * near), Math.max(2, bh * near)), sx = ctx2d(sc), CW = sc.width, CH = sc.height, kx = CW / bw, ky = CH / bh;
  sx.imageSmoothingQuality = "high"; sx.drawImage(src, bx, by, bw, bh, 0, 0, CW, CH);
  const sd = sx.getImageData(0, 0, CW, CH).data, od = ox.createImageData(W, H), o = od.data;
  const [a, b, c, e, f, g, hh, ii] = homography(W, H, quad.map(([x, y]) => [(x - bx) * kx, (y - by) * ky]));
  const mx = CW - 1.001, my = CH - 1.001, row = CW * 4;
  for (let v = 0, t = 0; v < H; v++) {
    let nx = b * v + c, ny = f * v + g, den = ii * v + 1;
    for (let u = 0; u < W; u++, t += 4, nx += a, ny += e, den += hh) {
      let X = nx / den, Y = ny / den; X = X < 0 ? 0 : X > mx ? mx : X; Y = Y < 0 ? 0 : Y > my ? my : Y;
      const x0 = X | 0, y0 = Y | 0, fx = ((X - x0) * 256) | 0, fy = ((Y - y0) * 256) | 0, p = y0 * row + x0 * 4, q = p + row;
      const w11 = fx * fy, w10 = (fy << 8) - w11, w01 = (fx << 8) - w11, w00 = 65536 - w11 - w10 - w01;
      o[t] = (sd[p] * w00 + sd[p + 4] * w01 + sd[q] * w10 + sd[q + 4] * w11) >> 16;
      o[t + 1] = (sd[p + 1] * w00 + sd[p + 5] * w01 + sd[q + 1] * w10 + sd[q + 5] * w11) >> 16;
      o[t + 2] = (sd[p + 2] * w00 + sd[p + 6] * w01 + sd[q + 2] * w10 + sd[q + 6] * w11) >> 16;
      o[t + 3] = 255;
    }
  }
  ox.putImageData(od, 0, 0); return out;
}

export function rotate(canvas, deg) {
  const r = ((deg % 360) + 360) % 360; if (!r) return canvas;
  const swap = r === 90 || r === 270, out = canvasOf(swap ? canvas.height : canvas.width, swap ? canvas.width : canvas.height), x = ctx2d(out);
  x.translate(out.width / 2, out.height / 2); x.rotate((r * Math.PI) / 180); x.drawImage(canvas, -canvas.width / 2, -canvas.height / 2); return out;
}

/**
 * v2.51.3 the scan clean-up, rebuilt for sharper, whiter pages (the old one left grey paper, faded ink and soft text).
 * 1. The paper's own light is measured in small tiles (the brightest of each tile, per colour, closed and smoothed), so
 *    shadows, a yellow lamp or a tinted page are divided away and the paper becomes white everywhere.
 * 2. An ink curve: anything near paper white becomes pure white, dark strokes get darker, mid-tones lean dark, so text
 *    is solid; coloured ink (blue pen, red stamp, a signature) keeps its colour.
 * 3. A light unsharp mask on the brightness makes letter edges crisp.
 * Kinds: auto (clean, gently coloured), colour (vivid, for boards and coloured pages), gray, bw (crisp black and white),
 * original (untouched).
 */
export function applyFilter(canvas, kind = "auto") {
  if (kind === "original") return canvas;
  const W = canvas.width, H = canvas.height, n = W * H;
  const out = canvasOf(W, H), x = ctx2d(out); x.drawImage(canvas, 0, 0);
  const img = x.getImageData(0, 0, W, H), d = img.data;
  const bg = paperLight(canvas, W, H);
  // v2.91 the same steps with whole numbers and tables in place of divisions and powers, and the paper's white (most of
  // a page) passed over quickly: about three times faster.
  // 1. divide by the paper's light, per colour, keeping each pixel's brightness
  const inv = new Uint32Array(256); for (let v = 1; v < 256; v++) inv[v] = Math.round((255 * 65536) / Math.max(30, v)); inv[0] = inv[30];
  const L = new Uint8ClampedArray(n), hist = new Uint32Array(256);
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    let R = (d[i] * inv[bg[i]]) / 65536, G = (d[i + 1] * inv[bg[i + 1]]) / 65536, B = (d[i + 2] * inv[bg[i + 2]]) / 65536;
    if (R > 255) R = 255; if (G > 255) G = 255; if (B > 255) B = 255;
    d[i] = R; d[i + 1] = G; d[i + 2] = B;
    const l = (77 * R + 150 * G + 29 * B) >> 8; L[p] = l; if (!(p & 3)) hist[l]++;
  }
  // 2. the ink curve, worked out from this page's own darkest ink
  let total = 0; for (const v of hist) total += v; let black = 0, acc = 0; while (black < 120 && (acc += hist[black]) < total * 0.004) black++;
  const white = kind === "colour" ? 236 : kind === "bw" ? 222 : 228, gamma = kind === "colour" ? 1.25 : kind === "bw" ? 1.2 : 1.55;
  const curve = new Uint8ClampedArray(256), sat = kind === "colour" ? 1.4 : kind === "auto" ? 1.12 : 0, satOf = new Float32Array(256);
  for (let v = 0; v < 256; v++) { const t = Math.max(0, Math.min(1, (v - black) / Math.max(30, white - black))); curve[v] = Math.round(255 * Math.pow(t, gamma)); satOf[v] = sat * (curve[v] / Math.max(1, v) < 1.6 ? 1 : 0.6); }
  if (sat) for (let p = 0, i = 0; p < n; p++, i += 4) { // keep the hue, take the new brightness, then a touch more colour
    const l = L[p], nl = curve[l], k = satOf[l]; L[p] = nl;
    d[i] = nl + (d[i] - l) * k; d[i + 1] = nl + (d[i + 1] - l) * k; d[i + 2] = nl + (d[i + 2] - l) * k;
  } else for (let p = 0; p < n; p++) L[p] = curve[L[p]];
  // 3. sharpen the brightness (3×3 unsharp mask), then write it out
  const amt = (kind === "bw" ? 0.9 : 0.6) / 9, fine = kind === "bw" ? new Uint8ClampedArray(n) : null;
  for (let y = 0; y < H; y++) {
    const up = y > 0 ? -W : 0, dn = y < H - 1 ? W : 0;
    for (let xx = 0, p = y * W, i = p * 4; xx < W; xx++, p++, i += 4) {
      const v = L[p];
      if (v === 255 && L[p + up] === 255 && L[p + dn] === 255) { if (fine) fine[p] = 255; else if (!sat || (d[i] > 245 && d[i + 1] > 245 && d[i + 2] > 245)) d[i] = d[i + 1] = d[i + 2] = 255; continue; }
      const lf = xx > 0 ? -1 : 0, rt = xx < W - 1 ? 1 : 0;
      const delta = (8 * v - L[p + up + lf] - L[p + up] - L[p + up + rt] - L[p + lf] - L[p + rt] - L[p + dn + lf] - L[p + dn] - L[p + dn + rt]) * amt;
      if (sat) { d[i] += delta; d[i + 1] += delta; d[i + 2] += delta; }
      else if (fine) fine[p] = v + delta;
      else d[i] = d[i + 1] = d[i + 2] = v + delta;
    }
  }
  if (fine) {
    const some = new Uint8Array(n >> 3); for (let k = 0; k < some.length; k++) some[k] = fine[k << 3];
    // v2.91 a soft step of a few shades at the edge of each stroke: letters stay smooth instead of jagged
    const t = Math.max(110, Math.min(205, otsu(some) + 8)), step = new Uint8ClampedArray(256); for (let v = 0; v < 256; v++) step[v] = 128 + (v - t) * 7;
    for (let p = 0, i = 0; p < n; p++, i += 4) d[i] = d[i + 1] = d[i + 2] = step[fine[p]];
  }
  x.putImageData(img, 0, 0); return out;
}
/** The paper's light at every pixel (RGBA), from the brightest of each small tile, closed and smoothed. */
function paperLight(canvas, W, H) {
  const q = Math.max(1, Math.round(Math.max(W, H) / 640)), w4 = Math.max(8, Math.round(W / q)), h4 = Math.max(8, Math.round(H / q));
  const c4 = canvasOf(w4, h4), x4 = ctx2d(c4); x4.imageSmoothingQuality = "high"; x4.drawImage(canvas, 0, 0, w4, h4); // averaging removes sensor noise
  const s = x4.getImageData(0, 0, w4, h4).data, tile = Math.max(6, Math.round(Math.max(w4, h4) / 56)), tw = Math.ceil(w4 / tile), th = Math.ceil(h4 / tile);
  const ch = [new Float32Array(tw * th), new Float32Array(tw * th), new Float32Array(tw * th)];
  const tally = new Uint16Array(256), at = new Int32Array(256);
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    // the brightest pixels of the tile by brightness (the 92nd percentile, so one glare spot doesn't count)
    const x1 = Math.min(w4, tx * tile + tile), y1 = Math.min(h4, ty * tile + tile); tally.fill(0); let count = 0;
    for (let y = ty * tile; y < y1; y++) for (let xx = tx * tile; xx < x1; xx++) { const i = (y * w4 + xx) * 4, l = (77 * s[i] + 150 * s[i + 1] + 29 * s[i + 2]) >> 8; tally[l]++; at[l] = i; count++; }
    let need = count - Math.min(count - 1, Math.floor(count * 0.92)), l = 255; while (l > 0 && (need -= tally[l]) > 0) l--;
    for (let c = 0; c < 3; c++) ch[c][ty * tw + tx] = s[at[l] + c];
  }
  const grow = (g, fn) => { const o = new Float32Array(g.length); for (let y = 0; y < th; y++) for (let xx = 0; xx < tw; xx++) { let m = g[y * tw + xx]; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy, X = xx + dx; if (yy >= 0 && yy < th && X >= 0 && X < tw) m = fn(m, g[yy * tw + X]); } o[y * tw + xx] = m; } return o; };
  const small = canvasOf(tw, th), sx = ctx2d(small), id = sx.createImageData(tw, th);
  for (let c = 0; c < 3; c++) {
    let g = ch[c];
    for (let k = 0; k < 2; k++) g = grow(g, Math.max); // tiles covered by big headings or photos take the paper around them
    for (let k = 0; k < 2; k++) g = grow(g, Math.min); // …without the light spreading into shadows
    g = boxBlur(g, tw, th, 1);
    for (let p = 0; p < g.length; p++) id.data[p * 4 + c] = Math.max(30, g[p]);
  }
  for (let p = 0; p < tw * th; p++) id.data[p * 4 + 3] = 255;
  sx.putImageData(id, 0, 0);
  const big = canvasOf(W, H), bx = ctx2d(big); bx.imageSmoothingEnabled = true; bx.imageSmoothingQuality = "high"; bx.drawImage(small, 0, 0, W, H);
  return bx.getImageData(0, 0, W, H).data;
}
/** A detected page outline pushed out a little (pct of the diagonal), so the page's own edge is never cut off.
 * v2.91 When all four edges were followed exactly, a hair inside them instead: no dark rim of the table shows. */
export function growQuad(quad, W, H, pct = quad?.sure ? -0.0015 : 0.012) {
  if (!quad) return quad;
  const cx = quad.reduce((a, p) => a + p[0], 0) / 4, cy = quad.reduce((a, p) => a + p[1], 0) / 4, m = Math.hypot(W, H) * pct;
  return quad.map(([px, py]) => { const dx = px - cx, dy = py - cy, len = Math.hypot(dx, dy) || 1; return [Math.max(0, Math.min(W, px + (dx / len) * m)), Math.max(0, Math.min(H, py + (dy / len) * m))]; });
}

/** Sharpness (variance of the Laplacian on a small copy). Below about 45 a page usually reads as blurred. */
export function sharpness(src) {
  const c = toCanvas(src, 500), { width: w, height: h } = c, g = grayOf(ctx2d(c).getImageData(0, 0, w, h).data, w * h);
  let sum = 0, sum2 = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, l = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]; sum += l; sum2 += l * l; n++; }
  return n ? sum2 / n - (sum / n) ** 2 : 0;
}

/** A book spread → its left and right pages, split at the darkest column (the gutter) near the middle. */
export function splitSpread(canvas) {
  const c = toCanvas(canvas, 600), w = c.width, h = c.height, g = grayOf(ctx2d(c).getImageData(0, 0, w, h).data, w * h);
  let best = w / 2, low = Infinity;
  for (let x = Math.round(w * 0.4); x < w * 0.6; x++) { let s = 0; for (let y = 0; y < h; y++) s += g[y * w + x]; if (s < low) { low = s; best = x; } }
  const cut = Math.round((best / w) * canvas.width);
  const L = canvasOf(cut, canvas.height), R = canvasOf(canvas.width - cut, canvas.height);
  ctx2d(L).drawImage(canvas, 0, 0); ctx2d(R).drawImage(canvas, -cut, 0); return [L, R];
}

/** ID card or bank card: front and back on one A4 page at true size (85.6 × 54 mm) when printed. */
export function composeCard(front, back) {
  const page = canvasOf(1240, 1754), x = ctx2d(page); x.fillStyle = "#fff"; x.fillRect(0, 0, page.width, page.height);
  const cw = 506, place = (img, top) => { if (!img) return; const r = img.height / img.width, ch = Math.round(cw * (r > 1 ? 1 / r : r)); const src = r > 1 ? rotate(img, 90) : img; x.drawImage(src, (page.width - cw) / 2, top, cw, ch); x.strokeStyle = "#d0d5dd"; x.strokeRect((page.width - cw) / 2 - 0.5, top - 0.5, cw + 1, ch + 1); };
  place(front, 260); place(back, 260 + 360 + 80); return page;
}

/* ---- marks burned into a page ---- */
export function drawMarks(canvas, marks = []) {
  const x = ctx2d(canvas), W = canvas.width, H = canvas.height;
  for (const m of marks) {
    if (m.type === "box") { x.fillStyle = m.colour || "#000"; x.fillRect(m.x * W, m.y * H, m.w * W, m.h * H); }
    else if (m.type === "img" && m.img) { x.drawImage(m.img, m.x * W, m.y * H, m.w * W, m.w * W * (m.img.height / m.img.width)); }
    else if (m.type === "text") { const size = Math.round(m.size * H); x.fillStyle = m.colour || "#111"; x.font = `${m.bold ? "700 " : ""}${size}px "Segoe UI", Roboto, "Noto Sans", Arial, sans-serif`; x.textBaseline = "top"; String(m.text).split("\n").forEach((l, i) => x.fillText(l, m.x * W, m.y * H + i * size * 1.25)); }
    else if (m.type === "watermark") {
      x.save(); x.globalAlpha = m.opacity ?? 0.15; x.fillStyle = m.colour || "#b91c1c"; const size = Math.round(Math.min(W, H) / Math.max(4, String(m.text).length * 0.55));
      x.font = `800 ${size}px "Segoe UI", Roboto, Arial, sans-serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.translate(W / 2, H / 2); x.rotate(-Math.atan2(H, W)); x.fillText(m.text, 0, 0); x.restore();
    } else if (m.type === "number") {
      const size = Math.round(H * 0.016); x.font = `${size}px "Segoe UI", Roboto, Arial, sans-serif`; x.fillStyle = "#333"; x.textBaseline = "bottom";
      x.textAlign = m.pos === "right" ? "right" : m.pos === "left" ? "left" : "center";
      x.fillText(m.text, m.pos === "right" ? W * 0.94 : m.pos === "left" ? W * 0.06 : W / 2, H * 0.975);
    }
  }
  return canvas;
}

/** Text → A4 page pictures (150 dpi), wrapping words, with headings, lists, tables and right-to-left scripts.
 *  Returns [{ canvas, words: [{ s, x, y, h }] }] where words are whole lines (for the PDF's invisible text layer). */
export function typeset(md, { title = "", brand = false, portrait = null, badge = null, forWhom = "" } = {}) {
  const W = 1240, H = 1754, M = 110, pages = []; let c, x, y, words;
  // v2.81 with the template, the navy header band and the footer band take the page's top and foot
  const TOP = brand ? 190 : M, BOT = brand ? H - 150 : H - M;
  const FONT = '"Segoe UI", Roboto, "Noto Sans", "Noto Naskh Arabic", Arial, sans-serif';
  const newPage = () => { c = canvasOf(W, H); x = ctx2d(c); x.fillStyle = "#fff"; x.fillRect(0, 0, W, H); x.fillStyle = "#111"; x.textBaseline = "top"; y = TOP; words = []; pages.push({ canvas: c, words }); };
  const rtl = (s) => /[֐-ࣿ]/.test(s);
  const wrap = (text, size, weight, maxW) => {
    x.font = `${weight} ${size}px ${FONT}`; const out = []; let line = "";
    for (const word of String(text).split(/\s+/).filter(Boolean)) {
      const t = line ? line + " " + word : word;
      if (x.measureText(t).width <= maxW || !line) { line = t; if (x.measureText(line).width > maxW) { let cut = line; while (cut.length > 1 && x.measureText(cut).width > maxW) cut = cut.slice(0, -1); out.push(cut); line = line.slice(cut.length); } }
      else { out.push(line); line = word; }
    }
    if (line) out.push(line); return out;
  };
  const write = (text, { size = 25, weight = 400, indent = 0, colour = "#111", gap = 0.45 } = {}) => {
    const lh = Math.round(size * 1.45);
    for (const l of wrap(text, size, weight, W - 2 * M - indent)) {
      if (y + lh > BOT) newPage();
      x.font = `${weight} ${size}px ${FONT}`; x.fillStyle = colour;
      const r = rtl(l); x.direction = r ? "rtl" : "ltr"; x.textAlign = r ? "right" : "left";
      x.fillText(l, r ? W - M : M + indent, y); words.push({ s: l, x: M + indent, y, h: size }); y += lh;
    }
    y += Math.round(size * gap);
  };
  newPage();
  // v2.73 the Simrah cover: a soft teal wash, her portrait in a gold ring, the word "Simrah", a short gold rule,
  // the title in a serif, and "Prepared for … · date". Later pages get a slim header with a small portrait.
  const SERIF = 'Georgia, "Times New Roman", "Noto Serif", serif';
  if (brand) { // v2.81 the body opens with the title, a short gold rule and who it is for; the branding is in the bands
    if (title) { for (const l of wrap(title, 50, 700, W - 2 * M)) { x.font = `700 50px ${SERIF}`; x.fillStyle = "#0b2a45"; x.textAlign = "left"; x.direction = "ltr"; x.fillText(l, M, y); words.push({ s: l, x: M, y, h: 50 }); y += 64; } }
    x.fillStyle = "#c9a24a"; x.fillRect(M, y + 4, 120, 4); y += 30;
    const who = [forWhom ? `Prepared for ${forWhom}` : "", new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })].filter(Boolean).join("   ·   ");
    x.font = `22px ${FONT}`; x.fillStyle = "#5b6b80"; x.textAlign = "left"; x.fillText(who, M, y); y += 46;
    x.fillStyle = "#d7e6ea"; x.fillRect(M, y, W - 2 * M, 2); y += 40;
  } else if (title) write(title, { size: 46, weight: 700, gap: 0.8, colour: "#111" });
  const lines = String(md || "").replace(/\r/g, "").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*\|.*\|\s*$/.test(l)) {
      const rows = []; while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { if (!/^\s*\|[\s:|-]+\|\s*$/.test(lines[i])) rows.push(lines[i].trim().replace(/^\||\|$/g, "").split("|").map((s) => s.trim())); i++; } i--;
      const cols = Math.max(...rows.map((r) => r.length)), cw = (W - 2 * M) / cols, size = cols > 6 ? 17 : 21, lh = Math.round(size * 1.35);
      rows.forEach((r, ri) => {
        x.font = `${ri ? 400 : 700} ${size}px ${FONT}`;
        const cells = Array.from({ length: cols }, (_, k) => wrap(r[k] || "", size, ri ? 400 : 700, cw - 14).slice(0, 6));
        const rh = Math.max(1, ...cells.map((cl) => cl.length)) * lh + 12;
        if (y + rh > BOT) newPage();
        if (!ri) { x.fillStyle = brand ? "#0b2a45" : "#eef2f7"; x.fillRect(M, y, W - 2 * M, rh); } else if (brand && ri % 2 === 0) { x.fillStyle = "#f3f9fa"; x.fillRect(M, y, W - 2 * M, rh); }
        x.strokeStyle = brand ? "#d7e6ea" : "#9aa7b8"; x.lineWidth = 1;
        cells.forEach((cl, k) => { x.strokeRect(M + k * cw, y, cw, rh); x.fillStyle = brand && !ri ? "#fff" : "#111"; x.font = `${ri ? 400 : 700} ${size}px ${FONT}`; x.textAlign = "left"; x.direction = "ltr"; cl.forEach((t, n) => x.fillText(t, M + k * cw + 7, y + 6 + n * lh)); });
        words.push({ s: r.join("  "), x: M, y: y + 6, h: size }); y += rh;
      });
      y += 20; continue;
    }
    const hd = /^(#{1,6})\s+(.*)/.exec(l);
    if (hd) { const lvl = hd[1].length; if (y > M + 10) y += 10; write(hd[2], { size: lvl === 1 ? 38 : lvl === 2 ? 32 : 28, weight: 700, colour: brand ? (lvl === 1 ? "#0b2a45" : "#0b7a8f") : "#0b2a45", gap: brand && lvl < 3 ? 0.2 : 0.35 }); if (brand && lvl < 3) { x.fillStyle = "#c9a24a"; x.fillRect(M, y - 4, 56, 3); y += 18; } continue; }
    const bl = /^\s*[-*•]\s+(.*)/.exec(l); if (bl) { write("•  " + bl[1], { indent: 24, gap: 0.15 }); continue; }
    const nl = /^\s*(\d+[.)])\s+(.*)/.exec(l); if (nl) { write(`${nl[1]}  ${nl[2]}`, { indent: 24, gap: 0.15 }); continue; }
    if (!l.trim()) { y += 10; continue; }
    write(l.replace(/\*\*(.+?)\*\*/g, "$1").replace(/\*(.+?)\*/g, "$1"));
  }
  pages.forEach((p, i) => {
    const px = ctx2d(p.canvas); px.direction = "ltr";
    if (brand) {
      // header band: navy, her portrait in its gold ring, "Simrah", the Haidar IT Solutions logo and badge, a gold strip
      px.fillStyle = "#0b2a45"; px.fillRect(0, 0, W, 120); px.fillStyle = "#c9a24a"; px.fillRect(0, 120, W, 6);
      drawPortrait(px, portrait, M + 36, 60, 38);
      px.textBaseline = "middle"; px.textAlign = "left"; px.fillStyle = "#ffffff"; px.font = `700 36px ${SERIF}`; px.fillText("Simrah", M + 92, 62);
      if (badge) { drawBadge(px, badge, W - M - 88, Math.round(60 - 88 * BADGE_RATIO / 2), 88); const lw = 220, lg = logoImage(); if (lg) px.drawImage(lg, W - M - 100 - lw, Math.round(60 - lw * LOGO_RATIO / 2), lw, Math.round(lw * LOGO_RATIO)); } else { px.textAlign = "right"; px.fillStyle = "#c9a24a"; px.font = `20px ${SERIF}`; px.fillText("Haidar IT Solutions", W - M, 62); }
      // footer band: teal hairline, "Simrah · Powered by Haidar IT Solutions" and its slogan, "Ask. Create. Done.", "Page n of N", a navy strip
      px.fillStyle = "#e6f3f6"; px.fillRect(0, H - 104, W, 76); px.fillStyle = "#0b7a8f"; px.fillRect(0, H - 106, W, 3); px.fillStyle = "#0b2a45"; px.fillRect(0, H - 28, W, 28);
      px.textAlign = "left"; px.fillStyle = "#0b7a8f"; px.font = `700 22px ${SERIF}`; px.fillText("Simrah", M, H - 66); const fw = px.measureText("Simrah").width;
      px.fillStyle = "#5b6b80"; px.font = `18px ${FONT}`; px.fillText(`·  ${CAPTION}`, M + fw + 12, H - 74); px.font = `italic 15px ${FONT}`; px.fillText(slogan(), M + fw + 32, H - 50);
      px.textAlign = "center"; px.fillStyle = "#c9a24a"; px.font = `italic 700 19px ${SERIF}`; px.fillText(SLOGAN, W * 0.62, H - 65);
      px.textAlign = "right"; px.font = `18px ${FONT}`; px.fillStyle = "#0b2a45"; px.fillText(`Page ${i + 1} of ${pages.length}`, W - M, H - 65);
      px.textBaseline = "top";
    } else if (pages.length > 1) { px.font = `20px ${FONT}`; px.fillStyle = "#667085"; px.textAlign = "center"; px.fillText(`${i + 1} / ${pages.length}`, W / 2, H - 70); }
  });
  return pages;
}
