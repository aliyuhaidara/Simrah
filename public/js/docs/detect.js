// v2.35 Simrah Docs: page detection, shared by the scanner's background worker and the page (no DOM here).
// Three ways to tell the page from what's behind it — a light page (Otsu), a very white page, and "anything that differs
// from the border colour" (pages on light or patterned tables) — each give a shape; its convex hull is reduced to the
// four-cornered outline of largest area, and the outline that best follows real edges in the picture wins.
// Works on a small copy (about 256 px), so it costs a few milliseconds.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function grayBlur(rgba, w, h) {
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = 0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2];
  return blur(blur(g, w, h), w, h);
}
function blur(src, w, h) { // 3×3 box, twice ≈ Gaussian
  const t = new Float32Array(src.length), o = new Float32Array(src.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; t[i] = (src[i - (x > 0)] + src[i] + src[i + (x < w - 1)]) / 3; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; o[i] = (t[i - (y > 0) * w] + t[i] + t[i + (y < h - 1) * w]) / 3; }
  return o;
}
function sobel(g, w, h) {
  const m = new Float32Array(w * h); let sum = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const gx = g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1] - g[i - w - 1] - 2 * g[i - 1] - g[i + w - 1];
    const gy = g[i + w - 1] + 2 * g[i + w] + g[i + w + 1] - g[i - w - 1] - 2 * g[i - w] - g[i - w + 1];
    m[i] = Math.hypot(gx, gy); sum += m[i];
  }
  return { m, mean: sum / ((w - 2) * (h - 2)) || 1 };
}
function otsu(g) {
  const hist = new Float64Array(256); for (const v of g) hist[v | 0]++;
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sB = 0, wB = 0, best = -1, t = 128;
  for (let i = 0; i < 256; i++) { wB += hist[i]; if (!wB) continue; const wF = g.length - wB; if (!wF) break; sB += i * hist[i]; const d = wB * wF * (sB / wB - (sum - sB) / wF) ** 2; if (d > best) { best = d; t = i; } }
  return t;
}
/** Close small gaps (text, lines) so the page is one solid shape: dilate then erode with a 3×3 square. */
function close(mask, w, h) {
  const step = (src, keep) => { const o = new Uint8Array(src.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = keep; for (let dy = -1; dy <= 1 && v === keep; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = clamp(y + dy, 0, h - 1), xx = clamp(x + dx, 0, w - 1); if (src[yy * w + xx] !== keep) { v = 1 - keep; break; } } o[y * w + x] = v; } return o; };
  return step(step(mask, 0), 1);
}
/** Largest 4-connected shape: its boundary pixels and size. */
function largest(mask, w, h) {
  const label = new Int32Array(w * h); let best = null, next = 0;
  const stack = new Int32Array(w * h);
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || label[s]) continue;
    next++; let top = 0; stack[top++] = s; label[s] = next; let area = 0, border = 0; const edge = [];
    while (top) {
      const p = stack[--top], x = p % w, y = (p / w) | 0; area++;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) border++;
      let isEdge = false;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
        if (q < 0) { isEdge = true; continue; }
        if (!mask[q]) { isEdge = true; continue; }
        if (!label[q]) { label[q] = next; stack[top++] = q; }
      }
      if (isEdge) edge.push([x, y]);
    }
    if (!best || area > best.area) best = { area, border, edge };
  }
  return best;
}
function hull(pts) { // monotone chain
  if (pts.length < 4) return pts;
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
const area4 = (q) => Math.abs(q.reduce((a, [x1, y1], i) => { const [x2, y2] = q[(i + 1) % q.length]; return a + x1 * y2 - x2 * y1; }, 0)) / 2;
/** The 4 hull points enclosing the largest area (start from the extremes, then improve each corner in turn). */
function maxQuad(H) {
  const n = H.length; if (n < 4) return null;
  const pick = (f) => H.reduce((bi, p, i) => (f(p) > f(H[bi]) ? i : bi), 0);
  let idx = [pick((p) => -p[0] - p[1]), pick((p) => p[0] - p[1]), pick((p) => p[0] + p[1]), pick((p) => p[1] - p[0])];
  if (new Set(idx).size < 4) return null;
  idx.sort((a, b) => a - b);
  let best = area4(idx.map((i) => H[i]));
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (let k = 0; k < 4; k++) {
      const a = idx[(k + 3) % 4], b = idx[(k + 1) % 4];
      for (let j = (a + 1) % n; j !== b; j = (j + 1) % n) {
        const t = [...idx]; t[k] = j; const ar = area4(t.map((i) => H[i]));
        if (ar > best + 1e-6) { best = ar; idx = t; moved = true; }
      }
    }
    if (!moved) break;
  }
  return idx.map((i) => H[i]);
}
/** Puts corners in order: top-left, top-right, bottom-right, bottom-left. */
export function orderQuad(q) {
  const c = q.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]);
  const s = [...q].sort((a, b) => Math.atan2(a[1] - c[1], a[0] - c[0]) - Math.atan2(b[1] - c[1], b[0] - c[0]));
  let tl = 0; for (let i = 1; i < 4; i++) if (s[i][0] + s[i][1] < s[tl][0] + s[tl][1]) tl = i;
  return [0, 1, 2, 3].map((k) => s[(tl + k) % 4]);
}
function angleOk(q) {
  for (let i = 0; i < 4; i++) {
    const [a, b, c] = [q[(i + 3) % 4], q[i], q[(i + 1) % 4]];
    const v1 = [a[0] - b[0], a[1] - b[1]], v2 = [c[0] - b[0], c[1] - b[1]];
    const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2) || 1);
    const deg = (Math.acos(clamp(cos, -1, 1)) * 180) / Math.PI;
    if (deg < 45 || deg > 135) return false;
  }
  return true;
}
/** How strongly the picture has edges along the outline (1 = the picture's average). */
function edgeSupport(q, m, w, h, mean) {
  let s = 0, n = 0;
  for (let i = 0; i < 4; i++) {
    const [x1, y1] = q[i], [x2, y2] = q[(i + 1) % 4];
    for (let t = 0.08; t <= 0.92; t += 0.04) {
      const x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t; let best = 0;
      for (let d = -2; d <= 2; d++) for (let e = -2; e <= 2; e++) { const xx = clamp(Math.round(x) + d, 1, w - 2), yy = clamp(Math.round(y) + e, 1, h - 2); best = Math.max(best, m[yy * w + xx]); }
      s += best; n++;
    }
  }
  return s / n / mean;
}

/**
 * rgba: pixels (Uint8ClampedArray, w×h). Returns { quad: [[x,y]×4] in these pixels, score, sharp } or { quad: null, sharp }.
 * sharp is the variance of the Laplacian (below ~25 the picture is usually blurred).
 */
export function detectPage(rgba, w, h) {
  const g = grayBlur(rgba, w, h), { m, mean } = sobel(g, w, h);
  // sharpness (Laplacian variance on the un-blurred grey would be better, but the blurred one still ranks shots well)
  let ls = 0, ls2 = 0, ln = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, l = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]; ls += l; ls2 += l * l; ln++; }
  const sharp = ln ? (ls2 / ln - (ls / ln) ** 2) * 9 : 0;
  const N = w * h, masks = [];
  const t = otsu(g);
  masks.push(Uint8Array.from(g, (v) => (v > t ? 1 : 0)));
  masks.push(Uint8Array.from(g, (v) => (v > t + (255 - t) * 0.4 ? 1 : 0)));
  // Border colour: the median of the outer ring; the page is what is clearly different from it.
  const ring = []; for (let x = 0; x < w; x++) ring.push(x, (h - 1) * w + x); for (let y = 0; y < h; y++) ring.push(y * w, y * w + w - 1);
  const med = [0, 1, 2].map((c) => { const v = ring.map((p) => rgba[p * 4 + c]).sort((a, b) => a - b); return v[v.length >> 1]; });
  const dist = new Float32Array(N); for (let i = 0; i < N; i++) dist[i] = Math.hypot(rgba[i * 4] - med[0], rgba[i * 4 + 1] - med[1], rgba[i * 4 + 2] - med[2]);
  const ringD = ring.map((p) => dist[p]).sort((a, b) => a - b), cut = Math.max(28, ringD[Math.floor(ringD.length * 0.9)] * 1.6);
  masks.push(Uint8Array.from(dist, (v) => (v > cut ? 1 : 0)));
  let best = null;
  for (const raw of masks) {
    const comp = largest(close(raw, w, h), w, h);
    if (!comp || comp.area < N * 0.1 || comp.area > N * 0.97 || comp.edge.length < 8) continue;
    const H = hull(comp.edge), q0 = maxQuad(H); if (!q0) continue;
    const q = orderQuad(q0), A = area4(q);
    if (A < N * 0.1 || !angleOk(q)) continue;
    const support = edgeSupport(q, m, w, h, mean), fill = Math.min(1, comp.area / A);
    const touches = q.filter(([x, y]) => x < 2 || y < 2 || x > w - 3 || y > h - 3).length;
    const score = support * (0.55 + 0.45 * fill) * (touches > 2 ? 0.6 : 1);
    if (!best || score > best.score) best = { quad: q, score, support };
  }
  if (!best || best.support < 1.5) return { quad: null, sharp };
  return { quad: best.quad, score: best.score, sharp };
}

/**
 * v2.91 Moves a roughly found outline onto the page's real edges. Along each side the strongest light-to-dark step near
 * the line is looked for at many points, a straight line is fitted through them (strays are dropped), and the corners
 * are where neighbouring lines meet. A side whose edge can't be followed keeps its place; `sure` on the result says all four were. gray: w×h brightness.
 */
export function refineQuad(gray, w, h, quad) {
  const diag = Math.hypot(w, h), R = Math.max(5, Math.round(diag * 0.02)), N = 56; let fitted = 0;
  const at = (x, y) => { const X = clamp(x, 0, w - 1.001), Y = clamp(y, 0, h - 1.001), i = X | 0, j = Y | 0, fx = X - i, fy = Y - j, p = j * w + i; return (gray[p] * (1 - fx) + gray[p + 1] * fx) * (1 - fy) + (gray[p + w] * (1 - fx) + gray[p + w + 1] * fx) * fy; };
  const lines = quad.map((A, i) => {
    const B = quad[(i + 1) % 4], len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, ux = (B[0] - A[0]) / len, uy = (B[1] - A[1]) / len, nx = uy, ny = -ux; // outward (corners run clockwise)
    const keep = { p: A, d: [ux, uy] };
    const look = (sign) => {
      const pts = []; let power = 0;
      for (let k = 0; k < N; k++) {
        const t = len * (0.05 + (0.9 * k) / (N - 1)), px = A[0] + ux * t, py = A[1] + uy * t; let best = 0, bd = 0;
        if (px + nx * 3 < 0 || py + ny * 3 < 0 || px + nx * 3 > w - 1 || py + ny * 3 > h - 1) continue; // the page runs out of the picture here
        for (let d = -R; d <= R; d++) { const g = sign * (at(px + nx * (d - 1.5), py + ny * (d - 1.5)) - at(px + nx * (d + 1.5), py + ny * (d + 1.5))) * (1 - 0.35 * Math.abs(d) / R); if (g > best) { best = g; bd = d; } }
        if (best > 7) { pts.push([t, bd]); power += best; }
      }
      return { pts, power };
    };
    const lit = look(1), dark = look(-1); let { pts } = lit.power >= dark.power * 0.8 ? lit : dark;
    if (pts.length < N * 0.4) return keep;
    // the line most points agree with, then least squares through those points
    let inl = [];
    for (let a = 0; a < pts.length; a += 3) for (let b = a + 12; b < pts.length; b += 5) {
      const m = (pts[b][1] - pts[a][1]) / (pts[b][0] - pts[a][0]), c = pts[a][1] - m * pts[a][0]; if (Math.abs(m) > 0.09) continue;
      const ok = pts.filter(([t, d]) => Math.abs(m * t + c - d) <= 1.6); if (ok.length > inl.length) inl = ok;
    }
    if (inl.length < N * 0.35) return keep;
    const mt = inl.reduce((x, p) => x + p[0], 0) / inl.length, md = inl.reduce((x, p) => x + p[1], 0) / inl.length;
    let sxy = 0, sxx = 0; for (const [t, d] of inl) { sxy += (t - mt) * (d - md); sxx += (t - mt) ** 2; }
    fitted++; const m = sxx ? sxy / sxx : 0, d0 = md - m * mt, d1 = d0 + m * len;
    const P = [A[0] + nx * d0, A[1] + ny * d0], Q = [A[0] + ux * len + nx * d1, A[1] + uy * len + ny * d1], l = Math.hypot(Q[0] - P[0], Q[1] - P[1]) || 1;
    return { p: P, d: [(Q[0] - P[0]) / l, (Q[1] - P[1]) / l] };
  });
  const out = quad.map((old, i) => { // corner i is where side i-1 meets side i
    const { p: a, d: u } = lines[(i + 3) % 4], { p: b, d: v } = lines[i], den = u[0] * v[1] - u[1] * v[0]; if (Math.abs(den) < 0.2) return old;
    const t = ((b[0] - a[0]) * v[1] - (b[1] - a[1]) * v[0]) / den, x = a[0] + u[0] * t, y = a[1] + u[1] * t;
    return Math.hypot(x - old[0], y - old[1]) > R * 2.5 ? old : [clamp(x, 0, w), clamp(y, 0, h)];
  });
  return angleOk(out) ? Object.assign(out, { sure: fitted === 4 && out.every((p, i) => p !== quad[i]) }) : quad;
}
