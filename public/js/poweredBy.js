// v3.0 "Powered by Haidar IT Solutions": the badge, the logo and the slogan in one place, for pages (ui.js productOf), for
// documents (docs/brand.js, export-pdf.js, export-docx.js) and for pictures (certificates, share cards, reports).
// The slogan can be changed under Administration → App settings; the app hands it over when it starts (main.js).
const V = "?v=300";
export const COMPANY = "Haidar IT Solutions", CAPTION = `Powered by ${COMPANY}`, SITE = "www.haidar.com.ng";
export const BADGE = { 128: `/brand/haidar-badge-128.webp${V}`, 256: `/brand/haidar-badge-256.webp${V}`, 512: `/brand/haidar-badge-512.webp${V}`, png: `/brand/haidar-badge-256.png${V}`, ratio: 268 / 256 };
/** `wide` has a clear background, for white pages; `tab` is the same logo on a white tab, for dark ones. */
export const LOGO = { webp: `/brand/haidar-logo-wide.webp${V}`, wide: `/brand/haidar-logo-wide.png${V}`, ratio: 160 / 759, tab: `/brand/haidar-logo-tab.png${V}`, tabRatio: 220 / 847 };
let line = "Applications that do the work, not just record it";
export const slogan = () => line;
export const setSlogan = (s) => { if (typeof s === "string" && s.trim()) line = s.trim(); };

const loaded = new Map();
/** A picture ready for a canvas, or null when it cannot be fetched (offline and not saved). Each is fetched once. */
export function picture(src) {
  if (!loaded.has(src)) loaded.set(src, new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { loaded.delete(src); ok(null); }; i.src = src; }));
  return loaded.get(src);
}
/**
 * The credit on a canvas page: "Powered by", the logo, the slogan. (x, y) is its top-left corner, or its top-right with
 * `align: "right"`; `w` is the logo's width. Returns its height. Without the picture, the company's name in words.
 */
export function drawCredit(ctx, logo, x, y, w, { align = "left", ink = "#5b6b80", font = "Arial, sans-serif", says = true } = {}) {
  const f = Math.max(10, w * 0.075), h = Math.round(w * LOGO.ratio); let top = y;
  ctx.save(); ctx.textBaseline = "top"; ctx.textAlign = align; ctx.fillStyle = ink; ctx.direction = "ltr";
  ctx.font = `500 ${f}px ${font}`; ctx.fillText(logo ? "Powered by" : CAPTION, x, top); top += f * 1.45;
  if (logo) { ctx.drawImage(logo, align === "right" ? x - w : align === "center" ? x - w / 2 : x, top, w, h); top += h + f * 0.5; }
  if (says) { ctx.font = `400 ${f * 0.92}px ${font}`; ctx.fillText(line, x, top); top += f * 1.2; }
  ctx.restore(); return top - y;
}
