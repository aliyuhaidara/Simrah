// v3.1 "Powered by Haidar IT Solutions": the moving badge, its still pictures and the slogan in one place, for pages (ui.js productOf), for
// documents (docs/brand.js, export-pdf.js, export-docx.js) and for pictures (certificates, share cards, reports).
// The slogan can be changed under Administration → App settings; the app hands it over when it starts (main.js).
const V = "?v=330";
export const COMPANY = "Haidar IT Solutions", CAPTION = `Powered by ${COMPANY}`, SITE = "www.haidar.com.ng";
export const BADGE = { 128: `/brand/haidar-badge-128.webp${V}`, 256: `/brand/haidar-badge-256.webp${V}`, 512: `/brand/haidar-badge-512.webp${V}`, png: `/brand/haidar-badge-256.png${V}`, ratio: 1090 / 1075, big: `/brand/haidar-badge-512.png${V}` };
/** The repaired H with him beside it, on white, for the head and foot of a document, where the name stands next to it. */
export const MARK = { png: `/brand/haidar-mark-400.png${V}`, webp: `/brand/haidar-mark-400.webp${V}`, ratio: 260 / 400 };
/** The badge as a drawing that plays by itself. `plain` has no slogan, for a company that wrote its own; `still` does not move. */
export const liveBadge = ({ dark = false, still = false } = {}) => `/brand/live/haidar${line === SLOGAN ? "" : "-plain"}${still ? "-still" : ""}${dark ? "-dark" : ""}.svg?v=360`;
/** The name alone. `wide` has a clear background, for white pages; `tab` is the same on a white tab, for dark ones. */
export const LOGO = { webp: `/brand/haidar-logo-wide.webp${V}`, wide: `/brand/haidar-logo-wide.png${V}`, ratio: 183 / 760, tab: `/brand/haidar-logo-tab.png${V}`, tabRatio: 220 / 847 };
export const SLOGAN = "Solve it right. Live it well."; // drawn inside the badge, so another slogan is set in type below it
let line = SLOGAN;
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
/** The whole badge for a certificate: the picture to load, and drawing it `w` wide with its top-left corner at (x, y). */
export const badgePicture = () => (line === SLOGAN ? BADGE.big : `/brand/haidar-badge-plain-512.png${V}`);
export function drawWholeBadge(ctx, img, x, y, w, { ink = "#07365f", font = "Arial, sans-serif" } = {}) {
  if (!img) return; const h = Math.round((w * img.height) / img.width); ctx.drawImage(img, x, y, w, h);
  if (line === SLOGAN) return;
  ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillStyle = ink; ctx.direction = "ltr"; let f = w * 0.078; ctx.font = `600 ${f}px ${font}`; f = Math.min(f, (f * w * 1.1) / ctx.measureText(line).width); ctx.font = `600 ${f}px ${font}`; ctx.fillText(line, x + w / 2, y + h + 4); ctx.restore();
}
