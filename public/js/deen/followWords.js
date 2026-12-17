// v2.90.3 — the soft word-by-word highlight that travels along the ayah being recited.
// Only the ayah that is playing is split into words (a few dozen elements), and a class changes only when the
// recitation moves on to the next word, so it costs almost nothing on a small phone.
// The ayah itself is exact (the recording's own timings); the word inside it is estimated from word lengths.

/** Letters only, so a long word takes longer than a short one. */
const weight = (w) => Math.max(1, String(w).replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\u200C-\u200F]/g, "").length);

/** Cumulative share (0..1) of the ayah each word ends at. */
export function wordEnds(words) {
  const w = words.map(weight), total = w.reduce((a, b) => a + b, 0) || 1;
  let run = 0;
  return w.map((x) => (run += x) / total);
}

/** Which word is being recited at `p` (0..1 through the ayah). A little lead-in and tail-off are left out of the span. */
export function wordIndex(ends, p) {
  if (!ends.length) return -1;
  const q = Math.min(1, Math.max(0, (p - 0.03) / 0.92));
  let lo = 0, hi = ends.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (ends[m] >= q) hi = m; else lo = m + 1; }
  return lo;
}

export function createFollower() {
  const bound = [];
  let last = -2, lastP = 0;
  function paint(t, i) {
    const spans = t.spans, from = t.i;
    if (from === i) return;
    if (from < 0 || Math.abs(i - from) > 6 || i < from) { // a jump or a repeat: redo them all
      for (let k = 0; k < spans.length; k++) spans[k].className = k < i ? "w done" : k === i ? "w now" : "w";
    } else {
      for (let k = from; k <= i; k++) spans[k].className = k < i ? "w done" : "w now";
    }
    t.i = i;
  }
  return {
    /** Splits the leading text of `el` into words that can be lit one by one. */
    bind(el) {
      const first = el?.firstChild;
      if (!first || first.nodeType !== 3 || !first.data.trim()) return false;
      const text = first.data, words = text.split(/\s+/).filter(Boolean);
      if (words.length < 1 || words.length > 400) return false;
      const wrap = document.createElement("span"); wrap.className = "qr-words";
      const spans = words.map((w, k) => { const s = document.createElement("span"); s.className = "w"; s.textContent = w; wrap.append(s); if (k < words.length - 1) wrap.append(" "); return s; });
      el.replaceChild(wrap, first);
      const t = { wrap, spans, text, ends: wordEnds(words), i: -1 };
      bound.push(t); paint(t, wordIndex(t.ends, lastP));
      return true;
    },
    /** Moves the light to wherever `p` (0..1 through the ayah) is. */
    set(p) {
      lastP = p;
      if (!bound.length) return;
      const idx = wordIndex(bound[0].ends, p);
      if (idx === last && bound.every((t) => t.i === idx)) return;
      last = idx;
      for (const t of bound) paint(t, wordIndex(t.ends, p));
    },
    /** Puts the plain text back. */
    clear() {
      for (const t of bound.splice(0)) if (t.wrap.isConnected) t.wrap.replaceWith(document.createTextNode(t.text));
      last = -2; lastP = 0;
    },
    get active() { return bound.length > 0; },
  };
}
