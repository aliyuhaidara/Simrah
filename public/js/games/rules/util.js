// v1.64 helpers shared by the table games' rules (no screen code, so the server can use them too).
/** mulberry32, the same generator as games/engine.js, so a seed gives every phone the same deal. */
export function rngOf(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function shuffleWith(rng, list) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
/** A number from a seed and a counter (dice rolls that nobody can choose, the same on both phones). */
export function hashInt(seed, k) {
  let h = (Number(seed) >>> 0) ^ Math.imul(k + 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}
