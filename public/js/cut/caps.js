// v3.5 Simcut captions without AI: words that are typed or pasted are laid along the speech that is heard in the video,
// and caption files (SRT, VTT) go in and out. Any language. No page is needed for this file.
import { uid } from "./model.js";

const VOW = /[aeiouyàáâäãèéêëìíîïòóôöõùúûüạẹịọụāēīōūəɛɔ]+/gi, weigh = (w) => 1.2 + (/[\u0600-\u06ff\u0900-\u0dff\u4e00-\u9fff]/.test(w) ? w.length * 0.55 : w.match(VOW)?.length || 1) + (/[.!?؟۔…]$/.test(w) ? 1.6 : /[,;:،]$/.test(w) ? 0.8 : 0), r3 = (n) => Math.round(n * 1000) / 1000;
/** Text broken into lines that can be read in one look. An empty line or a line end in the text is kept as a break. */
export function lines(text, most = 34) {
  const o = []; for (const row of String(text || "").replace(/\r/g, "").split(/\n+/)) for (const part of row.trim().match(/[^.!?؟۔…]+[.!?؟۔…]*["'”’)]*|[.!?؟۔…]+/g) || []) { const w = part.trim().split(/\s+/).filter(Boolean); if (!w.length) continue; const all = w.join(" ").length, n = Math.max(1, Math.ceil(all / most)), goal = all / n; let L = [], k = 0; w.forEach((x, i) => { L.push(x); k += x.length + 1; const left = w.length - i - 1; if (left && (k >= goal - 2 || (/[,;:،]$/.test(x) && k > goal * 0.6)) && !(left === 1 && k + w[i + 1].length <= most)) { const small = L.length > 1 && x.length < 4 && /^[\p{L}']+$/u.test(x) ? L.pop() : ""; o.push(L.join(" ")); L = small ? [small] : []; k = small ? small.length + 1 : 0; } }); if (L.length) o.push(L.join(" ")); }
  return o;
}
/** Lays lines along the stretches of speech [[start, end], …]. Longer words take longer, and a pause falls between lines where it can. */
export function lay(L, spans, { pad = 0.08 } = {}) {
  if (!L.length || !spans.length) return []; const total = spans.reduce((s, [a, b]) => s + b - a, 0), W = L.map((x) => x.split(/\s+/).map(weigh)), sum = W.flat().reduce((a, b) => a + b, 0), cum = []; let run = 0; for (const [a, b] of spans) { cum.push([run, a, b]); run += b - a; } const when = (s, end = false) => { for (let i = cum.length - 1; i >= 0; i--) { const [c, a] = cum[i]; if (end ? s > c + 1e-6 : s >= c - 1e-6) return a + (s - c); } return spans[0][0]; };
  // line ends are drawn to pauses that are near, so that a caption changes when the speaker breathes
  const ends = []; let k = 0; for (const w of W) { k += (w.reduce((a, b) => a + b, 0) / sum) * total; ends.push(k); } const joins = cum.slice(1).map(([c]) => c); let last = 0; for (let i = 0; i < ends.length - 1; i++) { const len = ends[i] - last; let best = ends[i], d = Math.min(0.9, len * 0.45); for (const j of joins) if (Math.abs(j - ends[i]) < d && j > last + 0.25) { d = Math.abs(j - ends[i]); best = j; } ends[i] = Math.max(best, last + 0.2); last = ends[i]; } ends[ends.length - 1] = total;
  let a = 0; return L.map((text, i) => { const b = Math.max(a + 0.15, ends[i]), s = when(a), e = Math.max(s + 0.3, when(b, true)), ws = W[i], q = ws.reduce((x, y) => x + y, 0); let t = a; const words = text.split(/\s+/).map((w, j) => { const u = t + ((b - a) * ws[j]) / q, r = [r3(when(t) - s), r3(when(u, true) - s), w]; t = u; return r; }); a = b; return { at: r3(Math.max(0, s - pad * 0.5)), dur: r3(e - s + pad), text, words }; }).map((c, i, all) => { const n = all[i + 1]; if (n && c.at + c.dur > n.at - 0.02) c.dur = r3(Math.max(0.2, n.at - c.at)); else if (n && n.at - c.at - c.dur < 0.35) c.dur = r3(n.at - c.at); return c; });
}
/** Lines with an even time each, when nothing is said in the video. */
export const spread = (L, from, to) => lay(L, [[from, to]]);

const clock = (s) => { const m = String(s).trim().match(/(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?/); return m ? (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] + (m[4] ? +`0.${m[4]}` : 0) : NaN; };
/** Reads SRT, VTT, or lines that begin with a time, such as "0:12 Good morning". */
export function readSubs(text) {
  const t = String(text || "").replace(/^\ufeff/, "").replace(/\r/g, ""), o = []; if (t.includes("-->")) { const L = t.split("\n"); for (let i = 0; i < L.length; i++) { const m = L[i].match(/^(.*?)-->(.*)$/); if (!m) continue; const a = clock(m[1]), b = clock(m[2]), w = []; while (++i < L.length && L[i].trim() && !L[i].includes("-->")) w.push(L[i].replace(/<[^>]+>|\{\\[^}]*\}/g, "").trim()); i--; if (Number.isFinite(a) && b > a && w.join("").trim()) o.push({ at: r3(a), dur: r3(b - a), text: w.join(" ").trim().slice(0, 300) }); } }
  else { for (const l of t.split("\n")) { const m = l.match(/^\s*[[(]?((?:\d+:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?)[\])]?\s*[-–:]?\s*(.+)$/); if (m && Number.isFinite(clock(m[1]))) o.push({ at: r3(clock(m[1])), dur: 3, text: m[2].trim().slice(0, 300) }); } o.sort((a, b) => a.at - b.at); o.forEach((c, i) => { if (o[i + 1]) c.dur = r3(Math.min(6, Math.max(0.4, o[i + 1].at - c.at))); }); }
  return o.slice(0, 5000);
}
const two = (n) => String(n).padStart(2, "0"), stamp = (s, c) => { const ms = Math.max(0, Math.round(s * 1000)); return `${two(Math.floor(ms / 3600000))}:${two(Math.floor(ms / 60000) % 60)}:${two(Math.floor(ms / 1000) % 60)}${c}${String(ms % 1000).padStart(3, "0")}`; };
export const srt = (L) => [...L].sort((a, b) => a.at - b.at).map((c, i) => `${i + 1}\n${stamp(c.at, ",")} --> ${stamp(c.at + c.dur, ",")}\n${c.text}\n`).join("\n");
export const vtt = (L) => "WEBVTT\n\n" + [...L].sort((a, b) => a.at - b.at).map((c) => `${stamp(c.at, ".")} --> ${stamp(c.at + c.dur, ".")}\n${c.text}\n`).join("\n");
/** Puts captions in the project. The old ones go, unless they are to stay. */
export function putCaps(p, L, { stay = false, tag = "" } = {}) { if (!stay) p.items = p.items.filter((x) => x.kind !== "cap" || (tag && x.tag !== tag)); for (const c of L) p.items.push({ id: uid("k"), kind: "cap", row: 0, ...c, ...(tag ? { tag } : {}) }); return L.length; }
export const capsOf = (p) => p.items.filter((x) => x.kind === "cap").sort((a, b) => a.at - b.at);
/** One caption joined to the next one, or cut in two at a word. */
export function join(p, id) { const L = capsOf(p), i = L.findIndex((c) => c.id === id), a = L[i], b = L[i + 1]; if (!b) return false; if (a.words && b.words) a.words = [...a.words, ...b.words.map(([s, e, w]) => [r3(s + b.at - a.at), r3(e + b.at - a.at), w])]; else delete a.words; a.text = `${a.text} ${b.text}`; a.dur = r3(b.at + b.dur - a.at); p.items = p.items.filter((x) => x.id !== b.id); return true; }
/** New words for a caption keep its time. Where the number of words is the same, each word keeps its own time too. */
export function reword(c, text) { const w = text.trim().split(/\s+/).filter(Boolean); if (c.words?.length === w.length) c.words = c.words.map(([a, b], i) => [a, b, w[i]]); else delete c.words; c.text = w.join(" "); }
