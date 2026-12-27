// v2.50 Poster as a JPG: Simrah's poster text is laid out on a canvas (A-series proportions) in three columns and saved as a picture.
import { CAPTION } from "../poweredBy.js";
const plain = (s) => String(s || "").replace(/\*\*|__|`/g, "").replace(/^#{1,6}\s*/, "").trim();
/** [{ head, lines: [] }] from poster text: headings and bold labels start a block. */
export function parsePoster(md) {
  const blocks = []; let cur = null;
  for (const raw of String(md || "").replace(/\r/g, "").split("\n")) {
    const t = raw.trim(); if (!t || /^[-*_]{3,}$/.test(t)) continue;
    const hd = /^#{1,4}\s+(.+)$/.exec(t) || /^\*\*([^*]{2,60})\*\*:?\s*$/.exec(t) || /^([A-Z][A-Za-z ,&/-]{2,40}):\s*$/.exec(t);
    if (hd) { cur = { head: plain(hd[1]), lines: [] }; blocks.push(cur); continue; }
    if (!cur) { cur = { head: "", lines: [] }; blocks.push(cur); }
    cur.lines.push(plain(t));
  }
  return blocks;
}
function wrap(ctx, text, width) {
  const out = []; let line = "";
  for (const w of text.split(/\s+/)) { const t = line ? `${line} ${w}` : w; if (ctx.measureText(t).width > width && line) { out.push(line); line = w; } else line = t; }
  if (line) out.push(line); return out;
}
/** Returns a Promise<Blob> (JPEG). `W` is the width in pixels; height follows A-series (1:1.414). */
export function posterJpg({ title = "Poster", byline = "", text = "" }, W = 2480) {
  const H = Math.round(W * 1.414), pad = Math.round(W * 0.05), cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d"), fam = "Calibri, 'Segoe UI', Arial, sans-serif";
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
  const band = Math.round(H * 0.15); ctx.fillStyle = "#062a4a"; ctx.fillRect(0, 0, W, band);
  ctx.fillStyle = "#fff"; ctx.textBaseline = "top"; ctx.font = `700 ${Math.round(W * 0.034)}px ${fam}`;
  const tl = wrap(ctx, title, W - pad * 2).slice(0, 3); tl.forEach((l, i) => ctx.fillText(l, pad, pad * 0.6 + i * W * 0.04));
  if (byline) { ctx.font = `400 ${Math.round(W * 0.016)}px ${fam}`; ctx.fillStyle = "#bfe3f6"; ctx.fillText(byline, pad, band - W * 0.03); }
  const cols = 3, gap = Math.round(W * 0.025), cw = (W - pad * 2 - gap * (cols - 1)) / cols, top = band + pad * 0.6;
  const y = Array(cols).fill(top), bs = Math.round(W * 0.0155), hs = Math.round(W * 0.021);
  for (const b of parsePoster(text)) {
    ctx.font = `400 ${bs}px ${fam}`;
    const body = b.lines.flatMap((l) => wrap(ctx, (/^[-*•]\s+/.test(l) ? "• " + l.replace(/^[-*•]\s+/, "") : l), cw - 10));
    const need = (b.head ? hs * 1.7 : 0) + body.length * bs * 1.45 + bs;
    let c = y.indexOf(Math.min(...y)); // shortest column first
    const x = pad + c * (cw + gap);
    if (b.head) { ctx.fillStyle = "#0879b9"; ctx.fillRect(x, y[c], cw, 5); ctx.fillStyle = "#062a4a"; ctx.font = `700 ${hs}px ${fam}`; ctx.fillText(b.head, x, y[c] + 14); y[c] += hs * 1.7; }
    ctx.fillStyle = "#1f2937"; ctx.font = `400 ${bs}px ${fam}`; body.forEach((l, i) => ctx.fillText(l, x, y[c] + i * bs * 1.45));
    y[c] += body.length * bs * 1.45 + bs; void need;
  }
  ctx.fillStyle = "#64748b"; ctx.font = `400 ${Math.round(W * 0.011)}px ${fam}`; ctx.fillText(`Made with Simrah  ·  ${CAPTION}`, pad, H - pad * 0.6);
  return new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error("Couldn't make the picture on this device."))), "image/jpeg", 0.92));
}
