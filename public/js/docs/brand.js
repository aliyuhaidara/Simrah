// v2.73 The Simrah template: one look for every document Simrah makes (Word, PDF, PowerPoint, reports).
// No S symbol any more: just the word "Simrah" and her portrait in a gold ring, a navy title, a short gold rule,
// "Prepared for … · date", teal headings and a quiet "Simrah · Page n" foot. "No template" skips all of it.
// v2.75 every template also carries the Haidar IT Solutions badge, and since v3.0 the logo, "Powered by Haidar IT Solutions"
// and the slogan: on the cover, the title slide, and in the foot of every page and slide.
// Colours are hex without the #.
import { CAPTION, LOGO, MARK, slogan } from "../poweredBy.js";
export const BRAND = { name: "Simrah", dark: "0B2A45", main: "0B7A8F", soft: "E6F3F6", gold: "C9A24A", muted: "5B6B80", font: "Calibri", serif: "Georgia" };
export const PORTRAIT_URL = "/brand/simrah-portrait-doc.png?v=2730";
const x = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const today = () => new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

export const BADGE_URL = MARK.png; // v3.1 the repaired H and him; the name stands beside it
export const BADGE_TEXT = CAPTION;
export const SLOGAN = "Ask. Create. Done.";
export const BADGE_RATIO = MARK.ratio, LOGO_RATIO = LOGO.tabRatio;

let bytesP, imageP, badgeP, badgeImgP, logoPng = null, logoImg = null;
/** v3.0 the logo on its white tab: ready as soon as the badge is, so a builder that was given the badge can use it. */
export const logoBytes = () => logoPng, logoImage = () => logoImg;
const fetchPng = (u) => fetch(u).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => (b ? new Uint8Array(b) : null)).catch(() => null);
const toImage = (b) => {
  if (!b) return null;
  const blob = new Blob([b], { type: "image/png" });
  if (typeof createImageBitmap === "function") return createImageBitmap(blob);
  return new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = URL.createObjectURL(blob); });
};
/** The Haidar IT Solutions badge as PNG bytes (Word and PowerPoint). Null when it cannot be fetched. */
export function badgeBytes() {
  badgeP ||= Promise.all([fetchPng(BADGE_URL), fetchPng(LOGO.tab)]).then(([b, l]) => { logoPng = l; return b; });
  return badgeP;
}
/** The badge for canvas pages (PDF, reports). Null when it cannot be loaded. */
export function badgeImage() {
  badgeImgP ||= badgeBytes().then(async (b) => { logoImg = await toImage(logoPng); return toImage(b); }).catch(() => null);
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
/** v2.75 after the page number: "· Powered by Haidar IT Solutions". */
export const footBadgeRun = `<w:r><w:rPr><w:color w:val="${BRAND.gold}"/><w:sz w:val="18"/></w:rPr><w:t xml:space="preserve">   ·   </w:t></w:r><w:r><w:rPr><w:i/><w:color w:val="${BRAND.muted}"/><w:sz w:val="16"/></w:rPr><w:t xml:space="preserve">${BADGE_TEXT}</w:t></w:r>`;
/** A whole Word footer: "Simrah · Page n · Powered by Haidar IT Solutions" centred over a hairline gold rule. */
export const footerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:p><w:pPr><w:pBdr><w:top w:val="single" w:sz="4" w:space="6" w:color="${BRAND.gold}"/></w:pBdr><w:jc w:val="center"/></w:pPr>${footRun}<w:r><w:rPr><w:color w:val="${BRAND.muted}"/><w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:color w:val="${BRAND.muted}"/><w:sz w:val="18"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:rPr><w:color w:val="${BRAND.muted}"/><w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:color w:val="${BRAND.muted}"/><w:sz w:val="18"/></w:rPr><w:t>1</w:t></w:r><w:r><w:rPr><w:color w:val="${BRAND.muted}"/><w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>${footBadgeRun}</w:p></w:ftr>`;

/** Draw the portrait in a circle at (cx, cy) with radius r on a 2D context. Without the picture (offline), a teal disc in a gold ring. */
export function drawPortrait(ctx, img, cx, cy, r) {
  ctx.save();
  if (img) ctx.drawImage(img, cx - r, cy - r, 2 * r, 2 * r);
  else { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = "#0b7a8f"; ctx.fill(); ctx.lineWidth = Math.max(2, r * 0.07); ctx.strokeStyle = "#c9a24a"; ctx.stroke(); }
  ctx.restore();
}

/*
 * v2.81 The Simrah Word template, branding in the header and footer (not in the body):
 *  • header on every page: a full-width navy band with her portrait in its gold ring, "Simrah" in white serif, the
 *    and the Haidar IT Solutions logo and badge on the right, over a thin gold strip;
 *  • footer on every page: a teal hairline, then "Simrah · Powered by Haidar IT Solutions" over the company's slogan, "Ask. Create. Done." and
 *    "Page n of N" on one line, over a navy strip at the foot of the page;
 *  • the body opens with the title, a short gold rule and "Prepared for … · date" only.
 * Full-width bands are one-row tables pulled out to the page edges, which Word, LibreOffice, Google Docs and the
 * phone viewers all draw the same way.
 */
const PAGE_W = 11906, MARGIN = 1440;
const NSW = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const tr = (t, o = "") => `<w:r><w:rPr>${o}</w:rPr><w:t xml:space="preserve">${x(t)}</w:t></w:r>`;
const serifR = `<w:rFonts w:ascii="${BRAND.serif}" w:hAnsi="${BRAND.serif}" w:cs="${BRAND.serif}"/>`;
const noBorders = `<w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map((s) => `<w:${s} w:val="nil"/>`).join("")}</w:tblBorders>`;
const band = (cols, rows) => `<w:tbl><w:tblPr><w:tblW w:w="${PAGE_W}" w:type="dxa"/><w:tblInd w:w="${-MARGIN}" w:type="dxa"/>${noBorders}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="0000"/></w:tblPr><w:tblGrid>${cols.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${rows.join("")}</w:tbl>`;
const cell = (w, inner, { fill = "", jc = "left", padL = 0, padR = 0, span = 1 } = {}) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ""}${fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : ""}<w:tcMar><w:left w:w="${padL}" w:type="dxa"/><w:right w:w="${padR}" w:type="dxa"/></w:tcMar><w:vAlign w:val="center"/></w:tcPr>${inner || `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p>`}</w:tc>`;
const row = (cells, h = 0) => `<w:tr><w:trPr>${h ? `<w:trHeight w:val="${h}" w:hRule="exact"/>` : ""}<w:cantSplit/></w:trPr>${cells.join("")}</w:tr>`;
const p0 = (inner, jc = "left", extra = "") => `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="${jc}"/>${extra}</w:pPr>${inner}</w:p>`;
const fld = (code, o) => `<w:r><w:rPr>${o}</w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr>${o}</w:rPr><w:instrText xml:space="preserve"> ${code} </w:instrText></w:r><w:r><w:rPr>${o}</w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr>${o}</w:rPr><w:t>1</w:t></w:r><w:r><w:rPr>${o}</w:rPr><w:fldChar w:fldCharType="end"/></w:r>`;

/** The header band. portraitRid / badgeRid are relationship ids in the header's own .rels (empty = left out). */
export function headerBandXml(title, { portraitRid = "", badgeRid = "", logoRid = "" } = {}) {
  const PIC = 457200; // half an inch
  const left = p0(`${portraitRid ? drawingXml(portraitRid, PIC, 911) : ""}${tr(portraitRid ? "  Simrah" : "Simrah", `${serifR}<w:b/><w:color w:val="FFFFFF"/><w:spacing w:val="20"/><w:sz w:val="32"/><w:position w:val="${portraitRid ? 12 : 0}"/>`)}`); // v2.81 no document title in the header
  const right = p0(badgeRid ? (logoRid ? `${drawingXml(logoRid, 1188720, 913, "Haidar IT Solutions", { cy: Math.round(1188720 * LOGO_RATIO), shape: "rect" })}${tr("  ")}` : "") + drawingXml(badgeRid, Math.round((1188720 * LOGO_RATIO) / BADGE_RATIO), 912, BADGE_TEXT, { cy: Math.round(1188720 * LOGO_RATIO), shape: "rect" }) : tr("Haidar IT Solutions", `${serifR}<w:color w:val="${BRAND.gold}"/><w:sz w:val="18"/>`), "right");
  const LW = 7706, RW = PAGE_W - LW;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ${NSW}>${band([LW, RW], [
    row([cell(LW, left, { fill: BRAND.dark, padL: 720 }), cell(RW, right, { fill: BRAND.dark, padR: 720, jc: "right" })], 900),
    row([cell(PAGE_W, "", { fill: BRAND.gold, span: 2 })], 60),
  ])}${p0("", "left", '<w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>')}</w:hdr>`;
}

/** The footer band: teal hairline, the three-part line, a navy strip at the page's foot. */
export function footerBandXml() {
  const sm = `<w:sz w:val="17"/>`, W1 = 5300, W2 = 3006, W3 = PAGE_W - W1 - W2;
  const left = p0(`${tr("Simrah", `${serifR}<w:b/><w:color w:val="${BRAND.main}"/><w:sz w:val="19"/>`)}${tr(`  ·  ${BADGE_TEXT}`, `<w:color w:val="${BRAND.muted}"/>${sm}`)}`) + p0(tr(slogan(), `<w:i/><w:color w:val="${BRAND.muted}"/><w:sz w:val="14"/>`));
  const mid = p0(tr(SLOGAN, `${serifR}<w:i/><w:b/><w:color w:val="${BRAND.gold}"/><w:sz w:val="18"/>`), "center");
  const o = `<w:color w:val="${BRAND.dark}"/><w:b/>${sm}`;
  const right = p0(`${tr("Page ", `<w:color w:val="${BRAND.muted}"/>${sm}`)}${fld("PAGE", o)}${tr(" of ", `<w:color w:val="${BRAND.muted}"/>${sm}`)}${fld("NUMPAGES", o)}`, "right");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${NSW}>${p0("", "left", '<w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>')}${band([W1, W2, W3], [
    row([cell(PAGE_W, "", { fill: BRAND.main, span: 3 })], 30),
    row([cell(W1, left, { fill: BRAND.soft, padL: 720 }), cell(W2, mid, { fill: BRAND.soft }), cell(W3, right, { fill: BRAND.soft, padR: 720 })], 520),
    row([cell(PAGE_W, "", { fill: BRAND.dark, span: 3 })], 200),
  ])}</w:ftr>`;
}

/** The body's opening under the band: the title, a short gold rule, "Prepared for … · date". No pictures. */
export function titleBlockXml(title, { author = "", forWhom = "" } = {}) {
  const c = (inner, ppr = "") => `<w:p><w:pPr><w:jc w:val="left"/>${ppr}</w:pPr>${inner}</w:p>`;
  const ttl = c(tr(title || "Document", `${serifR}<w:b/><w:color w:val="${BRAND.dark}"/><w:sz w:val="48"/>`), `<w:spacing w:before="120" w:after="80" w:line="252" w:lineRule="auto"/>`);
  const rule = c("", `<w:pBdr><w:bottom w:val="single" w:sz="18" w:space="1" w:color="${BRAND.gold}"/></w:pBdr><w:ind w:left="0" w:right="7600"/><w:spacing w:before="0" w:after="140"/>`);
  const who = [forWhom ? `Prepared for ${forWhom}` : "", author, today()].filter(Boolean).join("   ·   ");
  const sub = c(tr(who, `<w:color w:val="${BRAND.muted}"/><w:sz w:val="20"/>`), `<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="12" w:color="D7E6EA"/></w:pBdr><w:spacing w:after="360"/>`);
  return ttl + rule + sub;
}

/**
 * Everything a Word builder needs for the template: the opening, the section's references, the relationships, the
 * extra files and the content types. Parts are named header9/footer9 so they never clash with a builder's own.
 */
export function brandPackage(title, { author = "", forWhom = "", portrait = null, badge = null } = {}) {
  const pic = portrait && portrait.length ? portrait : null, seal = badge && badge.length ? badge : null, logo = seal && logoPng?.length ? logoPng : null;
  const T = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const hrels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${pic ? `<Relationship Id="rIdP" Type="${T}/image" Target="media/brand-simrah.png"/>` : ""}${seal ? `<Relationship Id="rIdB" Type="${T}/image" Target="media/brand-haidar.png"/>` : ""}${logo ? `<Relationship Id="rIdL" Type="${T}/image" Target="media/brand-haidar-logo.png"/>` : ""}</Relationships>`;
  return {
    cover: titleBlockXml(title, { author, forWhom }),
    sectRefs: '<w:headerReference w:type="default" r:id="rIdBH"/><w:footerReference w:type="default" r:id="rIdBF"/>',
    docRels: `<Relationship Id="rIdBH" Type="${T}/header" Target="header9.xml"/><Relationship Id="rIdBF" Type="${T}/footer" Target="footer9.xml"/>`,
    ct: '<Override PartName="/word/header9.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer9.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>',
    png: !!(pic || seal),
    files: [["word/header9.xml", headerBandXml(title, { portraitRid: pic ? "rIdP" : "", badgeRid: seal ? "rIdB" : "", logoRid: logo ? "rIdL" : "" })], ["word/_rels/header9.xml.rels", hrels], ["word/footer9.xml", footerBandXml()],
      ...(pic ? [["word/media/brand-simrah.png", pic]] : []), ...(seal ? [["word/media/brand-haidar.png", seal]] : []), ...(logo ? [["word/media/brand-haidar-logo.png", logo]] : [])],
    // the band sits on the page's top and bottom edges; the body keeps a comfortable margin under it
    margins: '<w:pgMar w:top="1700" w:right="1440" w:bottom="1500" w:left="1440" w:header="0" w:footer="0" w:gutter="0"/>',
  };
}
