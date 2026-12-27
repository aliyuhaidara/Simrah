// v2.90.3 — lines the recording's ayah timings up with the ayahs on screen.
// Some readers (Okasha Kameny, for one) recite with another counting tradition, so their recording has a different
// number of ayahs from the Hafs text in 52 surahs (2:285 against 286, 18:105 against 110…). Following by number then
// drifts: after the first difference every ayah lights up the wrong text. This matches the recording's segments to the
// text by length instead, merging or splitting where the two traditions divide differently.

/** Letters only (no vowel marks, stops or ayah signs), so a text's length tracks how long it takes to recite. */
export const letters = (s) => String(s || "").replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\u200C-\u200F\s﴾﴿۝۞]/g, "").length;

const MOVES = [[1, 1, 0], [1, 2, 0.12], [2, 1, 0.12], [1, 3, 0.25], [3, 1, 0.25], [2, 2, 0.2]];

/**
 * @param segs  [{ s, e }] the recording's ayahs in order (milliseconds)
 * @param chars letter counts of the on-screen ayahs, in order
 * @returns [{ a, s, e }] one entry per on-screen ayah, or null when the two can't be matched with confidence
 */
export function alignTiming(segs, chars) {
  const N = chars.length, M = segs.length;
  if (!N || !M) return null;
  const identity = () => segs.map((x, i) => ({ a: i + 1, s: x.s, e: x.e }));
  const cum = [0]; for (const c of chars) cum.push(cum[cum.length - 1] + Math.max(1, c));
  const span = (j1, j2) => segs[j2 - 1].e - segs[j1].s;
  const r = span(0, M) / cum[N]; // milliseconds a letter takes, pauses included
  const INF = 1e12;
  const cost = Array.from({ length: N + 1 }, () => new Float64Array(M + 1).fill(INF));
  const from = Array.from({ length: N + 1 }, () => new Int8Array(M + 1).fill(-1));
  cost[0][0] = 0;
  for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
    const c0 = cost[i][j]; if (c0 >= INF) continue;
    for (let k = 0; k < MOVES.length; k++) {
      const [di, dj, pen] = MOVES[k], i2 = i + di, j2 = j + dj;
      if (i2 > N || j2 > M) continue;
      const want = r * (cum[i2] - cum[i]), got = span(j, j2);
      const c = c0 + pen + Math.abs(Math.log(Math.max(got, 50) / Math.max(want, 50)));
      if (c < cost[i2][j2]) { cost[i2][j2] = c; from[i2][j2] = k; }
    }
  }
  // The same number of ayahs does not mean the same ayahs: a recording can join two and split another elsewhere
  // (Okasha Kameny in Al 'Imran and Al-A'raf, for one). But most readers match one to one, so that reading is kept
  // unless it is clearly broken: a long surah, a poor fit, and a matching that is at least 2.5 times better.
  if (N === M) {
    let one = 0; for (let i = 0; i < N; i++) one += Math.abs(Math.log(Math.max(span(i, i + 1), 50) / Math.max(r * (cum[i + 1] - cum[i]), 50)));
    if (cost[N][M] >= INF || N < 20 || one / N < 0.2 || one < cost[N][M] * 2.5) return identity();
  }
  if (cost[N][M] >= INF || cost[N][M] / N > 0.9) return null;
  const out = new Array(N);
  for (let i = N, j = M; i > 0;) {
    const [di, dj] = MOVES[from[i][j]], j0 = j - dj, i0 = i - di;
    const s = segs[j0].s, e = segs[j - 1].e;
    for (let q = 0; q < di; q++) { // one segment spanning several ayahs is shared out by letters
      const a = i0 + q, f0 = (cum[a] - cum[i0]) / (cum[i] - cum[i0]), f1 = (cum[a + 1] - cum[i0]) / (cum[i] - cum[i0]);
      out[a] = { a: a + 1, s: Math.round(s + (e - s) * f0), e: Math.round(s + (e - s) * f1) };
    }
    i = i0; j = j0;
  }
  return out;
}
