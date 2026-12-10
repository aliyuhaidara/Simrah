// v2.61.1 Simrah plans the simplest edits herself, with no AI at all: "add my name and signature as no. 4" on a page
// whose rows are numbered 1., 2., 3. She reads the page on the phone (public/js/docs/ocr.js gives every word its place),
// continues the numbered rows with the same spacing, and puts the name and signature where the rows above have theirs.
// If the page isn't clear enough for that (handwriting, a photo taken at an angle, no column headings), she says so and
// the job goes to the AI as before. Pure: no DOM, tested in node.
import { INK } from "./editplan.js";

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const MARK = /^\(?(\d{1,2})[.)]?$/;

/** "ALIYU YAKUBU" or "aliyu yakubu" → "Aliyu Yakubu"; a name already in mixed case is left as written. */
export function handName(s) {
  const t = String(s || "").replace(/\s+/g, " ").trim();
  return t && (t === t.toUpperCase() || t === t.toLowerCase()) ? t.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : t;
}
/** The line number and the name in the request: "as no4", "as number 4", "on line 4", "'ALIYU YAKUBU'"; the name falls back to the person's own. */
export function numberedAsk(text, me = "") {
  const raw = String(text || ""), t = raw.toLowerCase();
  const n = (/\b(?:no\.?|number|line|row|entry|item|#)\s*(\d{1,2})\b/.exec(t) || /\bas\s+(\d{1,2})\b/.exec(t) || /\bno(\d{1,2})\b/.exec(t) || [])[1];
  if (!n || +n < 2) return null; // the first row has nothing above it to copy
  const q = /["“”'‘’]\s*([^"“”'‘’]{2,60}?)\s*["“”'‘’]/.exec(raw);
  const name = handName(q ? q[1] : /\bmy name\b/.test(t) || /\bname\b/.test(t) ? me : "");
  return { n: +n, name, sign: /\bsign(ature)?\b/.test(t), hand: /\b(hand ?writ\w*|human|cursive|by hand|pen)\b/.test(t), wantsName: !!name };
}

/**
 * words: [{ t, x, y, w, h }] as fractions of the page (y = top). ask: from numberedAsk.
 * → { ops, say } or null when the page isn't clear enough (then the AI looks at it instead).
 */
export function planNumberedLine(words, ask) {
  if (!ask || !Array.isArray(words) || words.length < 6) return null;
  const marks = words.map((w) => ({ w, m: MARK.exec(String(w.t || "").trim()) })).filter((o) => o.m && o.w.x < 0.45).map((o) => ({ n: +o.m[1], x: o.w.x, y: o.w.y, wd: o.w.w, h: o.w.h }));
  // the rows above: numbers 1..n-1, one each, lined up on the left, in order going down
  const rows = []; for (let k = 1; k < ask.n; k++) { const c = marks.filter((o) => o.n === k); if (c.length) rows.push(c.sort((a, b) => a.y - b.y)[0]); }
  if (rows.length < 2 || rows.length < ask.n - 2) return null;
  const left = median(rows.map((r) => r.x));
  if (rows.some((r) => Math.abs(r.x - left) > 0.04)) return null;
  for (let i = 1; i < rows.length; i++) if (rows[i].y <= rows[i - 1].y) return null;
  const last = rows[rows.length - 1], first = rows[0], pitch = (last.y - first.y) / (last.n - first.n);
  if (!(pitch > 0.008 && pitch < 0.12)) return null;
  for (let i = 1; i < rows.length; i++) if (Math.abs((rows[i].y - rows[i - 1].y) / (rows[i].n - rows[i - 1].n) - pitch) > pitch * 0.35) return null; // uneven rows: not a list
  const y = last.y + pitch * (ask.n - last.n), h = Math.min(0.06, Math.max(0.012, median(rows.map((r) => r.h)))), mid = last.y + last.h / 2;
  if (y + h > 0.99) return null;
  // the name column: the first word to the right of the last number, on its row
  const onRow = words.filter((w) => w.x >= last.x + last.wd - 0.006 && Math.abs(w.y + w.h / 2 - mid) < pitch * 0.5 && !MARK.test(String(w.t).trim())).sort((a, b) => a.x - b.x);
  const nameX = onRow.length ? onRow[0].x : last.x + last.wd + 0.025;
  const ops = [], style = ask.hand ? "hand" : "print";
  ops.push({ op: "text", page: 1, x: last.x, y, h: Math.min(h, pitch * 0.8), text: `${ask.n}.`, style, colour: INK[style], bold: false });
  if (ask.wantsName) ops.push({ op: "text", page: 1, x: nameX, y, h: Math.min(h, pitch * 0.8), text: ask.name, style, colour: INK[style], bold: false });
  if (ask.sign) {
    // the signature column: where the word SIGN / SIGNATURE sits, else the right-most words of the row above
    const head = words.find((w) => /^sign(ature)?s?:?$/i.test(String(w.t).trim()) && w.y < first.y);
    const rowRight = words.filter((w) => Math.abs(w.y + w.h / 2 - mid) < pitch * 0.5 && w.x > nameX + 0.15).sort((a, b) => b.x - a.x)[0];
    const sx = head ? head.x - 0.03 : rowRight ? rowRight.x : null;
    if (sx == null) return null; // no column to put it in: let the AI look
    const w = Math.min(0.2, 0.97 - sx);
    if (w < 0.05) return null;
    ops.push({ op: "signature", page: 1, x: sx, y: y - pitch * 0.2, w, h: pitch * 1.25 });
  }
  const what = ask.wantsName && ask.sign ? `${ask.name} and a signature` : ask.wantsName ? ask.name : "a signature";
  return { ops, say: `Added ${what} as number ${ask.n}, below the others.`, source: "phone" };
}
