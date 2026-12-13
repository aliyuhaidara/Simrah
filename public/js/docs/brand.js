// v2.73 The Simrah template: one look for every document Simrah makes (Word, PDF, PowerPoint, reports).
// No S symbol any more: just the word "Simrah" and her portrait in a gold ring, a navy title, a short gold rule,
// "Prepared for … · date", teal headings and a quiet "Simrah · Page n" foot. "No template" skips all of it.
// v2.75 every template also carries the "A product of Haidar IT Solutions" badge: on the cover, the title slide, and
// in the foot of every page and slide.
// Colours are hex without the #.
export const BRAND = { name: "Simrah", dark: "0B2A45", main: "0B7A8F", soft: "E6F3F6", gold: "C9A24A", muted: "5B6B80", font: "Calibri", serif: "Georgia" };
export const PORTRAIT_URL = "/brand/simrah-portrait-doc.png?v=2730";
const x = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const today = () => new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

export const BADGE_URL = "/brand/haidar-badge-256.png";
export const BADGE_TEXT = "A product of Haidar IT Solutions";
/** The badge's shape: 256 × 254 pixels. */
export const BADGE_RATIO = 254 / 256;

let bytesP, imageP, badgeP, badgeImgP;
const toImage = (b) => {
  if (!b) return null;
  const blob = new Blob([b], { type: "image/png" });
  if (typeof createImageBitmap === "function") return createImageBitmap(blob);
  return new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = URL.createObjectURL(blob); });
};
/** The Haidar IT Solutions badge as PNG bytes (Word and PowerPoint). Null when it cannot be fetched. */
export function badgeBytes() {
  badgeP ||= fetch(BADGE_URL).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => (b ? new Uint8Array(b) : null)).catch(() => null);
  return badgeP;
}
/** The badge for canvas pages (PDF, reports). Null when it cannot be loaded. */
export function badgeImage() {
  badgeImgP ||= badgeBytes().then(toImage).catch(() => null);
  return badgeImgP;
}
/** Draw the badge with its top-left corner at (x, y), w wide. Without the picture, the words in a small gold-ringed pill. */
export function drawBadge(ctx, img, x0, y0, w) {
  const hh = Math.round(w * BADGE_RATIO);
  ctx.save();
  if (img) ctx.drawImage(img, x0, y0, w, hh);
  else { ctx.fillStyle = "#5b6b80"; ctx.font = `600 ${Math.max(11, Math.round(w / 9))}px Georgia, serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("Haidar IT Solutions", x0 + w / 2, y0 + hh / 2); }
  ctx.restore();
  return hh;
}
/** The portrait as PNG bytes (for Word and PowerPoint). Null when it cannot be fetched (offline and not saved). */
export function portraitBytes() {
  bytesP ||= fetch(PORTRAIT_URL).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => (b ? new Uint8Array(b) : null)).catch(() => null);
  return bytesP;
}
/** The portrait as something a canvas can draw (for PDF pages). Null when it cannot be loaded. */
export function portraitImage() {
  imageP ||= portraitBytes().then(toImage).catch(() => null);
  return imageP;
}

/** An inline picture in a Word paragraph. size in EMU (914400 to the inch). */
export function drawingXml(rid, size = 1005840, id = 901, name = "Simrah", { cy = size, shape = "ellipse" } = {}) {
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${size}" cy="${cy}"/><wp:docPr id="${id}" name="${x(name)}" descr="${x(name)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${x(name)}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${size}" cy="${cy}"/></a:xfrm><a:prstGeom prst="${shape}"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}

/** The cover at the top of a Word file: portrait, the word "Simrah", a short gold rule, the title, who and when. */
export function coverXml(title, { author = "", portraitRid = "", forWhom = "", badgeRid = "" } = {}) {
  const r = (t, o = "") => `<w:r><w:rPr>${o}</w:rPr><w:t xml:space="preserve">${x(t)}</w:t></w:r>`;
  const c = (inner, ppr = "") => `<w:p><w:pPr><w:jc w:val="center"/>${ppr}</w:pPr>${inner}</w:p>`;
  const serif = `<w:rFonts w:ascii="${BRAND.serif}" w:hAnsi="${BRAND.serif}" w:cs="${BRAND.serif}"/>`;
  const pic = portraitRid ? c(drawingXml(portraitRid), `<w:spacing w:before="0" w:after="120"/>`) : "";
  const word = c(r("Simrah", `${serif}<w:color w:val="${BRAND.main}"/><w:spacing w:val="40"/><w:sz w:val="40"/>`), `<w:spacing w:before="0" w:after="60"/>`);
  const rule = c("", `<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="1" w:color="${BRAND.gold}"/></w:pBdr><w:ind w:left="3900" w:right="3900"/><w:spacing w:before="0" w:after="280"/>`);
  const ttl = c(r(title || "Document", `${serif}<w:b/><w:color w:val="${BRAND.dark}"/><w:sz w:val="52"/>`), `<w:spacing w:before="0" w:after="120" w:line="252" w:lineRule="auto"/>`);
  const who = [forWhom ? `Prepared for ${forWhom}` : "", author, today()].filter(Boolean).join("   ·   ");
  const line = `<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="14" w:color="D7E6EA"/></w:pBdr><w:spacing w:after="420"/>`;
  const sub = c(r(who, `<w:color w:val="${BRAND.muted}"/><w:sz w:val="21"/>`), badgeRid ? `<w:spacing w:after="160"/>` : line);
  // v2.75 the Haidar IT Solutions badge under "Prepared for …", like a seal
  const badge = badgeRid ? c(drawingXml(badgeRid, 868680, 902, BADGE_TEXT, { cy: Math.round(868680 * BADGE_RATIO), shape: "rect" }), line) : "";
  return pic + word + rule + ttl + sub + badge;
}
/** Branded colours and font in a styles.xml string. */
export const brandStyles = (s) => s.replace(/0B1B33/g, BRAND.dark).replace(/1F3A5F/g, BRAND.main).replace(/Times New Roman/g, BRAND.font)
  .replace("<w:rPr><w:b/><w:i/><w:sz w:val=\"24\"/></w:rPr>", `<w:rPr><w:b/><w:sz w:val="24"/><w:color w:val="${BRAND.main}"/></w:rPr>`);
/** The foot line, put before the page number. */
export const footRun = `<w:r><w:rPr><w:rFonts w:ascii="${BRAND.serif}" w:hAnsi="${BRAND.serif}"/><w:color w:val="${BRAND.main}"/><w:sz w:val="18"/></w:rPr><w:t xml:space="preserve">Simrah</w:t></w:r><w:r><w:rPr><w:color w:val="${BRAND.gold}"/><w:sz w:val="18"/></w:rPr><w:t xml:space="preserve">   ·   </w:t></w:r><w:r><w:rPr><w:color w:val="${BRAND.muted}"/><w:sz w:val="18"/></w:rPr><w:t xml:space="preserve">Page </w:t></w:r>`;
/** v2.75 after the page number: "· A product of Haidar IT Solutions". */
export const footBadgeRun = `<w:r><w:rPr><w:color w:val="${BRAND.gold}"/><w:sz w:val="18"/></w:rPr><w:t xml:space="preserve">   ·   </w:t></w:r><w:r><w:rPr><w:i/><w:color w:val="${BRAND.muted}"/><w:sz w:val="16"/></w:rPr><w:t xml:space="preserve">${BADGE_TEXT}</w:t></w:r>`;
/** A whole Word footer: "Simrah · Page n · A product of Haidar IT Solutions" centred over a hairline gold rule. */
export const footerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:p><w:pPr><w:pBdr><w:top w:val="single" w:sz="4" w:space="6" w:color="${BRAND.gold}"/></w:pBdr><w:jc w:val="center"/></w:pPr>${footRun}<w:r><w:rPr><w:color w:val="${BRAND.muted}"/><w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:color w:val="${BRAND.muted}"/><w:sz w:val="18"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:rPr><w:color w:val="${BRAND.muted}"/><w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:color w:val="${BRAND.muted}"/><w:sz w:val="18"/></w:rPr><w:t>1</w:t></w:r><w:r><w:rPr><w:color w:val="${BRAND.muted}"/><w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>${footBadgeRun}</w:p></w:ftr>`;

/** Draw the portrait in a circle at (cx, cy) with radius r on a 2D context. Without the picture (offline), a teal disc in a gold ring. */
export function drawPortrait(ctx, img, cx, cy, r) {
  ctx.save();
  if (img) ctx.drawImage(img, cx - r, cy - r, 2 * r, 2 * r);
  else { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = "#0b7a8f"; ctx.fill(); ctx.lineWidth = Math.max(2, r * 0.07); ctx.strokeStyle = "#c9a24a"; ctx.stroke(); }
  ctx.restore();
}
