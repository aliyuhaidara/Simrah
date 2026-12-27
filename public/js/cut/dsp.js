// v3.5 Simcut: sound worked out by plain arithmetic, on the phone: loudness, pauses, beats, slower and faster without changing the
// voice, cleaning of noise, voice changes, echo and hall. No AI. Every function takes and gives Float32Array, so each can be tested.

export const SR = 48000;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const db = (d) => 10 ** (d / 20);

/* ---------- fast Fourier transform (real work arrays, power of two) ---------- */
const tables = new Map();
function table(n) { let t = tables.get(n); if (!t) { const c = new Float32Array(n / 2), s = new Float32Array(n / 2), r = new Uint32Array(n), b = Math.log2(n); for (let i = 0; i < n / 2; i++) { c[i] = Math.cos((2 * Math.PI * i) / n); s[i] = Math.sin((2 * Math.PI * i) / n); } for (let i = 0; i < n; i++) { let x = i, y = 0; for (let j = 0; j < b; j++) { y = (y << 1) | (x & 1); x >>= 1; } r[i] = y; } tables.set(n, (t = { c, s, r })); } return t; }
export function fft(re, im, inv = false) {
  const n = re.length, { c, s, r } = table(n);
  for (let i = 0; i < n; i++) { const j = r[i]; if (j > i) { let x = re[i]; re[i] = re[j]; re[j] = x; x = im[i]; im[i] = im[j]; im[j] = x; } }
  for (let z = 2; z <= n; z <<= 1) { const h = z >> 1, k = n / z; for (let i = 0; i < n; i += z) for (let j = 0, w = 0; j < h; j++, w += k) { const a = i + j, b = a + h, wr = c[w], wi = inv ? s[w] : -s[w], xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr; re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; } }
  if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
const hann = new Map(); const win = (n) => { let w = hann.get(n); if (!w) { w = new Float32Array(n); for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n); hann.set(n, w); } return w; };

/* ---------- filters ---------- */
/** One filter section: kind is "low", "high", "peak", "lowshelf" or "highshelf". Works on the array it is given. */
export function biquad(x, kind, f, { q = 0.707, gain = 0, sr = SR } = {}) {
  const w = (2 * Math.PI * Math.min(f, sr * 0.45)) / sr, cs = Math.cos(w), al = Math.sin(w) / (2 * q), A = 10 ** (gain / 40); let b0, b1, b2, a0, a1, a2;
  if (kind === "low") { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  else if (kind === "high") { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  else if (kind === "peak") { b0 = 1 + al * A; b1 = -2 * cs; b2 = 1 - al * A; a0 = 1 + al / A; a1 = b1; a2 = 1 - al / A; }
  else { const u = kind === "lowshelf" ? 1 : -1, z = 2 * Math.sqrt(A) * al; b0 = A * (A + 1 - u * (A - 1) * cs + z); b1 = 2 * u * A * (A - 1 - u * (A + 1) * cs); b2 = A * (A + 1 - u * (A - 1) * cs - z); a0 = A + 1 + u * (A - 1) * cs + z; a1 = -2 * u * (A - 1 + u * (A + 1) * cs); a2 = A + 1 + u * (A - 1) * cs - z; }
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; } return x;
}

/* ---------- measuring ---------- */
/** The outline of a sound for drawing: `n` numbers from 0 to 1. */
export function peaks(x, n) { const o = new Float32Array(n), s = x.length / n; for (let i = 0; i < n; i++) { let m = 0; const e = Math.min(x.length, Math.ceil((i + 1) * s)); for (let j = Math.floor(i * s); j < e; j += 4) { const v = Math.abs(x[j]); if (v > m) m = v; } o[i] = m; } return o; }
/** Loudness of each 10 ms, in decibels. */
export function levels(x, sr = SR, step = 0.01) { const h = Math.round(sr * step), n = Math.floor(x.length / h), o = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let j = i * h; j < (i + 1) * h; j++) s += x[j] * x[j]; o[i] = 10 * Math.log10(s / h + 1e-10); } return o; }
const rank = (a, k) => { const s = Float32Array.from(a).sort(); return s.length ? s[clamp(Math.floor(k * s.length), 0, s.length - 1)] : -100; };
/** How loud it sounds as a whole, near to the LUFS people post with: quiet parts are left out of the count. */
export function loudness(x, sr = SR) { const y = Float32Array.from(x); biquad(y, "high", 60, { sr }); biquad(y, "highshelf", 1700, { gain: 4, sr }); const L = levels(y, sr, 0.1); let s = 0, n = 0; for (const v of L) if (v > -60) { s += 10 ** (v / 10); n++; } if (!n) return -100; const gate = 10 * Math.log10(s / n) - 10; s = n = 0; for (const v of L) if (v > gate) { s += 10 ** (v / 10); n++; } return n ? 10 * Math.log10(s / n) - 0.7 : -100; }
/** Pauses in speech: [[from, to], …] in seconds. The line between voice and silence is found from the recording itself. */
export function pauses(x, sr = SR, { min = 0.45, pad = 0.12, strength = 0.5 } = {}) {
  const L = levels(x, sr), quiet = rank(L, 0.08), loud = rank(L, 0.92); if (loud - quiet < 8) return []; const line = Math.max(quiet + (loud - quiet) * (0.18 + 0.3 * strength), loud - 42), o = []; let a = -1; const sm = L.map((_, i) => (L[Math.max(0, i - 2)] + L[Math.max(0, i - 1)] + L[i] + L[Math.min(L.length - 1, i + 1)] + L[Math.min(L.length - 1, i + 2)]) / 5);
  for (let i = 0; i <= sm.length; i++) { const q = i < sm.length && sm[i] < line; if (q && a < 0) a = i; if (!q && a >= 0) { const s = a * 0.01, e = i * 0.01; if (e - s >= min) { const A = a === 0 ? 0 : s + pad, B = i >= sm.length ? x.length / sr : e - pad; if (B - A > 0.08) o.push([A, B]); } a = -1; } } return o;
}
/** Where somebody speaks: the time between the pauses. */
export function spoken(x, sr = SR, opt = {}) { const T = x.length / sr, o = []; let t = 0; for (const [a, b] of pauses(x, sr, { min: 0.22, pad: 0.03, ...opt })) { if (a - t > 0.12) o.push([t, a]); t = b; } if (T - t > 0.12) o.push([t, T]); return o; }

/** The beats of music: { bpm, beats: [seconds], strong: [seconds] }. */
export function beats(x, sr = SR) {
  const H = 512, N = 1024, w = win(N), n = Math.floor((x.length - N) / H); if (n < 80) return { bpm: 0, beats: [], strong: [] }; const re = new Float32Array(N), im = new Float32Array(N), B = 24, last = new Float32Array(B), flux = new Float32Array(n), edge = Array.from({ length: B + 1 }, (_, i) => Math.round(1 + (N / 2 - 2) * (i / B) ** 2.2));
  for (let i = 0; i < n; i++) { for (let j = 0; j < N; j++) { re[j] = x[i * H + j] * w[j]; im[j] = 0; } fft(re, im); let f = 0; for (let b = 0; b < B; b++) { let s = 0; for (let k = edge[b]; k < Math.max(edge[b] + 1, edge[b + 1]); k++) s += re[k] * re[k] + im[k] * im[k]; const v = Math.log1p(100 * Math.sqrt(s)); if (i) f += Math.max(0, v - last[b]); last[b] = v; } flux[i] = f; }
  const fr = sr / H, on = new Float32Array(n), R = Math.round(fr * 0.4); let sum = 0; for (let i = 0; i < n; i++) { let m = 0, c = 0; for (let j = Math.max(0, i - R); j < Math.min(n, i + R); j++) { m += flux[j]; c++; } on[i] = Math.max(0, flux[i] - m / c); sum += on[i]; } if (sum < 1e-3) return { bpm: 0, beats: [], strong: [] };
  let best = 0, lag = 0; for (let L = Math.floor((fr * 60) / 190); L <= Math.ceil((fr * 60) / 60); L++) { let s = 0; for (let i = L; i < n; i++) s += on[i] * on[i - L]; for (const k of [2, 4]) for (let i = L * k; i < n; i++) s += (on[i] * on[i - L * k]) / k; const bpm = (fr * 60) / L; s *= Math.exp(-0.5 * (Math.log2(bpm / 112) / 0.9) ** 2) / (n - L); if (s > best) { best = s; lag = L; } }
  // the chain of beats that fits best, found from the front and read from the back
  const score = new Float32Array(n), from = new Int32Array(n).fill(-1), mean = sum / n; for (let i = 0; i < n; i++) { let b = 0, k = -1; for (let j = Math.max(0, i - 2 * lag); j <= i - lag / 2; j++) { const v = score[j] - 60 * mean * Math.log((i - j) / lag) ** 2; if (v > b) { b = v; k = j; } } score[i] = on[i] + b; from[i] = k; }
  let z = n - 1; for (let i = Math.max(0, n - lag * 2); i < n; i++) if (score[i] > score[z]) z = i; const o = []; for (let i = z; i >= 0; i = from[i]) o.push(i); o.reverse();
  const t = o.map((i) => (i * H + N / 2) / sr), pow = o.map((i) => { let m = 0; for (let j = Math.max(0, i - 2); j < Math.min(n, i + 3); j++) m = Math.max(m, on[j]); return m; }); let bi = 0, bs = -1; for (let k = 0; k < 4; k++) { let s = 0, c = 0; for (let i = k; i < pow.length; i += 4) { s += pow[i]; c++; } if (c && s / c > bs) { bs = s / c; bi = k; } }
  const step = t.length > 2 ? (t[t.length - 1] - t[0]) / (t.length - 1) : (lag * H) / sr; return { bpm: Math.round(600 / step) / 10, beats: t, strong: t.filter((_, i) => i % 4 === bi) };
}

/* ---------- slower, faster, higher, lower ---------- */
/** Plays through `x` so that output second t shows input second at(t), without changing the height of the voice. */
export function stretch(x, n, at) {
  const N = 1536, H = 384, S = 480, w = win(N), o = new Float32Array(n), g = new Float32Array(n), F = Math.ceil(n / H) + 4; let prev = -1;
  for (let k = -3; k < F; k++) {
    const op = k * H, want = Math.round(at(clamp(op + N / 2, 0, n))) - N / 2; let p = want;
    if (prev >= 0) { const nat = prev + H; let best = -Infinity; if (Math.abs(nat - want) < 2) p = nat; else for (const fine of [8, 1]) { const c = fine === 8 ? want : p, r = fine === 8 ? S : 8; let bp = c; for (let d = -r; d <= r; d += fine) { const q = c + d; let s = 0, e = 1e-6; for (let j = 0; j < N - H; j += fine === 8 ? 12 : 6) { const a = x[nat + j] || 0, b = x[q + j] || 0; s += a * b; e += b * b; } s /= Math.sqrt(e); if (s > best || (fine === 1 && d === -r)) { best = s; bp = q; } } p = bp; } }
    prev = p; for (let j = 0; j < N; j++) { const i = op + j; if (i < 0 || i >= n) continue; o[i] += (x[p + j] || 0) * w[j]; g[i] += w[j]; }
  }
  for (let i = 0; i < n; i++) if (g[i] > 1e-3) o[i] /= g[i]; return o;
}
/** Reads x at places that need not be whole numbers. */
export function resample(x, n, at) { const o = new Float32Array(n), L = x.length; for (let i = 0; i < n; i++) { const p = at(i), k = Math.floor(p), f = p - k; if (k < -1 || k > L) continue; const a = x[k - 1] || 0, b = x[k] || 0, c = x[k + 1] || 0, d = x[k + 2] || 0; o[i] = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); } return o; }
/** Higher (+) or lower (−) by half steps, at the same speed. */
export function pitch(x, semis) { if (!semis) return x; const k = 2 ** (semis / 12), m = Math.round(x.length * k), y = stretch(x, m, (i) => i / k); return resample(y, x.length, (i) => i * k); }

/* ---------- cleaning ---------- */
/** What the noise of a recording is like, from its quietest moments: one number for each band. */
export function noiseOf(x) { const N = 1024, w = win(N), re = new Float32Array(N), im = new Float32Array(N), M = Math.min(1200, Math.floor(x.length / 512) - 2); if (M < 12) return null; const step = Math.floor((x.length - N) / M), E = [], P = []; for (let i = 0; i < M; i++) { for (let j = 0; j < N; j++) { re[j] = x[i * step + j] * w[j]; im[j] = 0; } fft(re, im); const m = new Float32Array(N / 2 + 1); let e = 0; for (let k = 0; k <= N / 2; k++) { m[k] = Math.hypot(re[k], im[k]); e += m[k]; } E.push(e); P.push(m); } const L = E.map((e, i) => [e, i]).filter(([e]) => e > 1e-4).sort((a, b) => a[0] - b[0]).slice(0, Math.max(8, Math.round(M * 0.1))), o = new Float32Array(N / 2 + 1); for (const [, i] of L) for (let k = 0; k < o.length; k++) o[k] += P[i][k] / L.length; return L.length ? o : null; }
/** Takes steady noise (a fan, a generator, wind far away) out of a voice. amount 0 to 1. */
export function clean(x, noise, amount = 0.8) {
  if (!noise) return x; const N = 1024, H = 256, w = win(N), re = new Float32Array(N), im = new Float32Array(N), o = new Float32Array(x.length), B = N / 2 + 1, G = new Float32Array(B).fill(1), g = new Float32Array(B), floor = db(-6 - 24 * amount), over = 1 + 1.6 * amount;
  for (let i = -N + H; i < x.length; i += H) {
    for (let j = 0; j < N; j++) { re[j] = (x[i + j] || 0) * w[j]; im[j] = 0; } fft(re, im);
    for (let k = 0; k < B; k++) { const m = Math.hypot(re[k], im[k]), r = (noise[k] * over) / (m + 1e-9); g[k] = Math.max(floor, 1 - r * r); }
    for (let k = 0; k < B; k++) { const s = (g[Math.max(0, k - 2)] + g[Math.max(0, k - 1)] + g[k] + g[Math.min(B - 1, k + 1)] + g[Math.min(B - 1, k + 2)]) / 5; G[k] = s > G[k] ? G[k] * 0.3 + s * 0.7 : G[k] * 0.8 + s * 0.2; re[k] *= G[k]; im[k] *= G[k]; if (k && k < N / 2) { re[N - k] = re[k]; im[N - k] = -im[k]; } }
    fft(re, im, true); for (let j = 0; j < N; j++) { const q = i + j; if (q >= 0 && q < x.length) o[q] += (re[j] * w[j]) / 1.5; }
  } return o;
}
/** Evens out loud and soft, the way radio does. */
export function even(x, { line = -22, ratio = 3, make = 6, sr = SR } = {}) { const o = new Float32Array(x.length), at = Math.exp(-1 / (sr * 0.006)), re = Math.exp(-1 / (sr * 0.14)), m = db(make); let e = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); e = a > e ? at * (e - a) + a : re * (e - a) + a; const d = 20 * Math.log10(e + 1e-6), g = d > line ? db((line - d) * (1 - 1 / ratio)) : 1; o[i] = x[i] * g * m; } return o; }

/* ---------- voices ---------- */
export const VOICES = { deep: "Deep", high: "High", robot: "Robot", phone: "Telephone", radio: "Radio", megaphone: "Loudspeaker", echo: "Echo", hall: "Hall", mosque: "Large hall", room: "Small room", under: "Under water" };
function reverb(x, sec, wet, damp = 0.35) { const D = [1557, 1617, 1491, 1422, 1277, 1356].map((d) => Math.round(d * (0.75 + sec * 0.35))), o = new Float32Array(x.length); for (const d of D) { const b = new Float32Array(d), fb = 10 ** ((-3 * d) / (SR * sec)); let k = 0, l = 0; for (let i = 0; i < x.length; i++) { const y = b[k]; l = y * (1 - damp) + l * damp; b[k] = x[i] + l * fb; if (++k === d) k = 0; o[i] += y; } } for (const d of [225, 556, 441]) { const b = new Float32Array(d); let k = 0; for (let i = 0; i < o.length; i++) { const y = b[k], v = o[i] + y * 0.5; b[k] = v; o[i] = y - v * 0.5; if (++k === d) k = 0; } } for (let i = 0; i < o.length; i++) o[i] = x[i] * (1 - wet * 0.45) + o[i] * wet * 0.22; return o; }
/** How long a voice change goes on ringing after the sound ends, in seconds. */
export const tail = (v) => ({ echo: 1.4, hall: 1.8, mosque: 3, room: 0.6 })[v] || 0;
export function voice(x, kind) {
  if (kind === "deep") return biquad(pitch(x, -4), "lowshelf", 180, { gain: 3 }); if (kind === "high") return pitch(x, 5);
  if (kind === "robot") { const o = new Float32Array(x.length); for (let i = 0; i < x.length; i++) o[i] = x[i] * (0.35 + 0.95 * (((i * 82) / SR) % 1 < 0.5 ? 1 : -0.6)); return reverb(biquad(o, "low", 5200), 0.25, 0.3); }
  if (kind === "phone" || kind === "radio" || kind === "megaphone") { const [lo, hi, k] = kind === "phone" ? [380, 3200, 2] : kind === "radio" ? [220, 5000, 3] : [520, 4000, 7], y = biquad(biquad(Float32Array.from(x), "high", lo), "low", hi); for (let i = 0; i < y.length; i++) y[i] = Math.tanh(y[i] * k) / Math.sqrt(k); return biquad(biquad(y, "low", hi), "high", lo); }
  if (kind === "echo") { const o = Float32Array.from(x), d = Math.round(SR * 0.28); for (let i = d; i < o.length; i++) o[i] += o[i - d] * 0.42; return o; }
  if (kind === "hall") return reverb(x, 1.8, 0.55); if (kind === "mosque") return reverb(x, 3, 0.75, 0.45); if (kind === "room") return reverb(x, 0.5, 0.4, 0.2);
  if (kind === "under") return biquad(biquad(Float32Array.from(x), "low", 620), "low", 620); return x;
}
/** The voice made clearer: rumble out, words forward, even in loudness. */
export function clearer(x) { const y = biquad(biquad(biquad(Float32Array.from(x), "high", 85), "peak", 260, { gain: -2.5, q: 1 }), "peak", 3400, { gain: 3.5, q: 0.9 }); return even(y); }
/* ---------- shaping (v3.6, for the Player's own editor) ---------- */
/** The five parts of the equaliser: deep, low, middle, high, top. Each is turned up or down in decibels. */
export const BANDS = [["Deep", 70, "lowshelf"], ["Low", 240, "peak"], ["Middle", 1000, "peak"], ["High", 3800, "peak"], ["Top", 10000, "highshelf"]];
export function shape(x, gains) { let y = Float32Array.from(x); gains.forEach((g, i) => { if (g) y = biquad(y, BANDS[i][2], BANDS[i][1], { gain: g, q: 0.8 }); }); return y; }
/** Turns down (k > 0) or keeps only (k < 0) what sits in the middle of a stereo recording between 130 and 9000 beats a second: in most songs, the singer. */
export function centre(L, R, k) {
  if (!k || L === R) return [L, R]; const N = 2048, H = 512, w = win(N), B = N / 2, lo = Math.round((130 * N) / SR), hi = Math.round((9000 * N) / SR), oL = new Float32Array(L.length), oR = new Float32Array(L.length), a = new Float32Array(N), b = new Float32Array(N), q = Math.abs(k);
  for (let i = -N + H; i < L.length; i += H) {
    // both sides in one go: the left as the real part, the right as the imaginary part
    for (let j = 0; j < N; j++) { a[j] = (L[i + j] || 0) * w[j]; b[j] = (R[i + j] || 0) * w[j]; } fft(a, b);
    for (let m = 0; m <= B; m++) {
      const n = (N - m) % N, lr = (a[m] + a[n]) / 2, li = (b[m] - b[n]) / 2, rr = (b[m] + b[n]) / 2, ri = (a[n] - a[m]) / 2, e = lr * lr + li * li + rr * rr + ri * ri, d = (lr - rr) ** 2 + (li - ri) ** 2, in_ = m >= lo && m <= hi, s = in_ && e > 1e-12 ? Math.max(0, 1 - d / e) ** 1.5 : 0, cr = ((lr + rr) / 2) * s, ci = ((li + ri) / 2) * s;
      let xr, xi, yr, yi; if (k > 0) { xr = lr - q * cr; xi = li - q * ci; yr = rr - q * cr; yi = ri - q * ci; } else { xr = lr * (1 - q) + q * cr; xi = li * (1 - q) + q * ci; yr = rr * (1 - q) + q * cr; yi = ri * (1 - q) + q * ci; }
      a[m] = xr - yi; b[m] = xi + yr; if (m && m < B) { a[n] = xr + yi; b[n] = yr - xi; }
    }
    fft(a, b, true); for (let j = 0; j < N; j++) { const t = i + j; if (t >= 0 && t < L.length) { oL[t] += (a[j] * w[j]) / 1.5; oR[t] += (b[j] * w[j]) / 1.5; } }
  } return [oL, oR];
}

/** Keeps the finished sound below the top, with no crackle. State is kept from piece to piece. */
export class Limiter { constructor(top = 0.94) { this.top = top; this.g = 1; } run(L, R) { const re = Math.exp(-1 / (SR * 0.12)), A = 96, n = L.length; let g = this.g; for (let i = 0; i < n; i++) { let m = 0; for (let j = i; j < Math.min(n, i + A); j += 8) { const v = Math.max(Math.abs(L[j]), Math.abs(R[j])); if (v > m) m = v; } const m0 = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (m0 > m) m = m0; const want = m > this.top ? this.top / m : 1; g = want < g ? Math.max(want, g - (g - want) * 0.08) : 1 - (1 - g) * re; if (m0 * g > this.top) g = this.top / m0; L[i] *= g; R[i] *= g; } this.g = g; } }
export function wav(L, R, sr = SR) { const n = L.length, b = new DataView(new ArrayBuffer(44 + n * 4)), s = (o, t) => { for (let i = 0; i < t.length; i++) b.setUint8(o + i, t.charCodeAt(i)); }; s(0, "RIFF"); b.setUint32(4, 36 + n * 4, true); s(8, "WAVEfmt "); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 2, true); b.setUint32(24, sr, true); b.setUint32(28, sr * 4, true); b.setUint16(32, 4, true); b.setUint16(34, 16, true); s(36, "data"); b.setUint32(40, n * 4, true); for (let i = 0; i < n; i++) { b.setInt16(44 + i * 4, clamp(L[i], -1, 1) * 32767, true); b.setInt16(46 + i * 4, clamp(R[i], -1, 1) * 32767, true); } return b.buffer; }
