// v3.5 Simcut: the slower sound work, done beside the page so that the screen never freezes.
import * as D from "./dsp.js";
import { make } from "./music.js";
const DO = {
  make: ({ name, seed }) => make(name, seed), beats: ({ x }) => D.beats(x), pauses: ({ x, opt }) => D.pauses(x, D.SR, opt), spoken: ({ x, opt }) => D.spoken(x, D.SR, opt), loudness: ({ x }) => D.loudness(x), noise: ({ x }) => D.noiseOf(x),
  /** Everything done to the sound of one clip, in one go. x = one or two sides; at = where each output moment reads from, as [output, input] points. */
  work: ({ x, n, map, cut, rev, noise, clean, clearer, voice, tone, pitch, eq, mid }) => { if (mid && x.length > 1) x = D.centre(x[0], x[1], mid); const out = x.map((s) => { let y = s; if (rev) y = Float32Array.from(y).reverse(); if (map) { let k = 1; const at = (i) => { while (k < map.length - 1 && i > map[k][0]) k++; while (k > 1 && i < map[k - 1][0]) k--; const [a, b] = map[k - 1], [c, d] = map[k]; return b + ((d - b) * (i - a)) / Math.max(1e-6, c - a); }; y = tone ? D.stretch(y, n, at) : D.resample(y, n, at); } if (clean && noise) y = D.clean(y, noise, clean); if (clearer) y = D.clearer(y); if (pitch) y = D.pitch(y, pitch); if (eq) y = D.shape(y, eq); if (voice) y = D.voice(y, voice); return Float32Array.from(y.subarray(cut[0], cut[1])); }); return out; },
};
onmessage = ({ data: { id, what, arg } }) => { try { const r = DO[what](arg), T = []; for (const v of Array.isArray(r) ? r : Object.values(r || {})) if (v instanceof Float32Array && !T.includes(v.buffer)) T.push(v.buffer); if (r instanceof Float32Array) T.push(r.buffer); postMessage({ id, r }, T); } catch (e) { postMessage({ id, e: e.message }); } };
