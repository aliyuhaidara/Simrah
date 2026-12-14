// v2.18.3 A real Word file (.docx) made in the browser: headings, paragraphs, bullets, tables, a reference list with
// hanging indents, page numbers and the document's title. No library: the .docx is a zip of a few XML files.
import { brandStyles, brandPackage } from "../docs/brand.js";
const enc = new TextEncoder();
const x = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");

/* ---- zip (stored, no compression) ---- */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
export function zip(files) {
  const parts = [], central = []; let off = 0; const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const [name, text] of files) {
    const n = enc.encode(name), d = typeof text === "string" ? enc.encode(text) : text, crc = crc32(d);
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, time, true); h.setUint16(12, date, true);
    h.setUint32(14, crc, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), n, d);
    const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, time, true); c.setUint16(14, date, true);
    c.setUint32(16, crc, true); c.setUint32(20, d.length, true); c.setUint32(24, d.length, true); c.setUint16(28, n.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), n); off += 30 + n.length + d.length;
  }
  const size = central.reduce((s, p) => s + p.length, 0);
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}

/* ---- WordprocessingML helpers ---- */
const run = (t, o = {}) => `<w:r><w:rPr>${o.b ? "<w:b/>" : ""}${o.i ? "<w:i/>" : ""}${o.color ? `<w:color w:val="${o.color}"/>` : ""}${o.sz ? `<w:sz w:val="${o.sz}"/>` : ""}</w:rPr><w:t xml:space="preserve">${x(t)}</w:t></w:r>`;
/** **bold**, *italic* and <i>italic</i> inside one line of text. */
function runs(text, base = {}) {
  const out = []; const re = /\*\*(.+?)\*\*|\*(.+?)\*|<i>(.+?)<\/i>/g; let last = 0, m;
  const plain = (s) => s && out.push(run(s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"'), base));
  while ((m = re.exec(text))) { plain(text.slice(last, m.index)); out.push(run((m[1] || m[2] || m[3]).replace(/&amp;/g, "&"), { ...base, b: !!m[1] || base.b, i: !!(m[2] || m[3]) || base.i })); last = m.index + m[0].length; }
  plain(text.slice(last)); return out.join("");
}
const para = (inner, { style, ind, jc, keep, spacing } = {}) => `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ""}${keep ? "<w:keepNext/>" : ""}${spacing || ""}${ind ? `<w:ind ${ind}/>` : ""}${jc ? `<w:jc w:val="${jc}"/>` : ""}</w:pPr>${inner}</w:p>`;
const table = (rows) => {
  const cols = Math.max(...rows.map((r) => r.length)), w = Math.floor(9000 / cols);
  const cell = (t, head) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${head ? '<w:shd w:val="clear" w:color="auto" w:fill="E8EEF5"/>' : ""}</w:tcPr>${para(runs(t, { b: head, sz: 21 }), { spacing: '<w:spacing w:before="40" w:after="40" w:line="240" w:lineRule="auto"/>' })}</w:tc>`;
  const b = ["top", "left", "bottom", "right", "insideH", "insideV"].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="9AA7B8"/>`).join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="${w * cols}" w:type="dxa"/><w:tblBorders>${b}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${Array(cols).fill(`<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${rows.map((r, i) => `<w:tr>${Array.from({ length: cols }, (_, c) => cell(r[c] || "", i === 0)).join("")}</w:tr>`).join("")}</w:tbl>${para("")}`;
};
/** Markdown-ish text from the editor or from Simrah → Word body. */
const tidy = (t) => String(t || "").replace(/<a [^>]*>([\s\S]*?)<\/a>/gi, "$1").replace(/<(?!\/?i>)[^>]+>/g, "").replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, "$1").replace(/`/g, "").replace(/^\s*([-*_])\1{2,}\s*$/gm, "").replace(/^\s*>\s?/gm, "");
export function markdownBody(md) {
  const lines = tidy(md).replace(/\r/g, "").split("\n"); const out = []; let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (/^\s*\|.*\|\s*$/.test(l)) { const rows = []; while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { if (!/^\s*\|[\s:|-]+\|\s*$/.test(lines[i])) rows.push(lines[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim())); i++; } if (rows.length) out.push(table(rows)); continue; }
    const hd = /^(#{1,4})\s+(.*)/.exec(l); if (hd) { out.push(para(runs(hd[2]), { style: `Heading${Math.min(3, hd[1].length + 1)}`, keep: true })); i++; continue; }
    const bl = /^\s*[-*•]\s+(.*)/.exec(l); if (bl) { out.push(para(run("•\t") + runs(bl[1]), { ind: 'w:left="720" w:hanging="360"' })); i++; continue; }
    const nl = /^\s*(\d+)[.)]\s+(.*)/.exec(l); if (nl) { out.push(para(run(`${nl[1]}.\t`) + runs(nl[2]), { ind: 'w:left="720" w:hanging="360"' })); i++; continue; }
    if (l.trim()) out.push(para(runs(l.trim()))); i++;
  }
  return out.join("");
}


/* ---- v2.79 paper layout: logo, header, footer, page numbers, watermark ---- */
const EMU_CM = 360000;
const HREL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/></Relationships>';
const b64 = (d) => { const bin = atob(String(d).split(",")[1] || ""); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
const picXml = (rid, id, cx, cy, name = "logo") => `<w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="${name} ${id}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${name}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>`;
/** A picture `heightCm` tall (or at most `maxW` wide) keeping the logo's proportions. */
const sized = (l, heightCm, maxWcm = 99) => { const r = (l.logoW || 1) / (l.logoH || 1); let hh = heightCm, w = hh * r; if (w > maxWcm) { w = maxWcm; hh = w / r; } return [Math.round(w * EMU_CM), Math.round(hh * EMU_CM)]; };
const fld = (sz = 20) => `<w:r><w:rPr><w:sz w:val="${sz}"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:sz w:val="${sz}"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:rPr><w:sz w:val="${sz}"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:sz w:val="${sz}"/></w:rPr><w:t>1</w:t></w:r><w:r><w:rPr><w:sz w:val="${sz}"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>`;
const NSH = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w10="urn:schemas-microsoft-com:office:word"';
/** Word's own watermark shapes (the same XML Word writes for Design > Watermark): text or a washed-out picture, behind the text on every page. */
function watermarkXml(l, n) {
  if (l.watermark === "text") {
    const t = x(l.watermarkText || "DRAFT"), len = Math.max(3, (l.watermarkText || "DRAFT").length), w = Math.min(470, 40 + len * 62), hh = Math.max(40, Math.min(117, w / len * 1.25)), fill = l.watermarkStrength === "medium" ? "#a6a6a6" : "#d9d9d9";
    return `<w:r><w:rPr><w:noProof/></w:rPr><w:pict><v:shapetype id="_x0000_t136" coordsize="21600,21600" o:spt="136" adj="10800" path="m@7,l@8,m@5,21600l@6,21600e"><v:formulas><v:f eqn="sum #0 0 10800"/><v:f eqn="prod #0 2 1"/><v:f eqn="sum 21600 0 @1"/><v:f eqn="sum 0 0 @2"/><v:f eqn="sum 21600 0 @3"/><v:f eqn="if @0 @3 0"/><v:f eqn="if @0 21600 @1"/><v:f eqn="if @0 0 @2"/><v:f eqn="if @0 @4 21600"/><v:f eqn="mid @5 @6"/><v:f eqn="mid @8 @5"/><v:f eqn="mid @7 @8"/><v:f eqn="mid @6 @7"/><v:f eqn="sum @6 0 @5"/></v:formulas><v:path textpathok="t" o:connecttype="custom" o:connectlocs="@9,0;@10,10800;@11,21600;@12,10800" o:connectangles="270,180,90,0"/><v:textpath on="t" fitshape="t"/><v:handles><v:h position="#0,bottomRight" xrange="6629,14971"/></v:handles><o:lock v:ext="edit" text="t" shapetype="t"/></v:shapetype><v:shape id="PowerPlusWaterMarkObject${n}" o:spid="_x0000_s${2048 + n}" type="#_x0000_t136" style="position:absolute;margin-left:0;margin-top:0;width:${w}pt;height:${Math.round(hh)}pt;rotation:315;z-index:-251658752;mso-position-horizontal:center;mso-position-horizontal-relative:margin;mso-position-vertical:center;mso-position-vertical-relative:margin" o:allowincell="f" fillcolor="${fill}" stroked="f"><v:fill opacity=".5"/><v:textpath style="font-family:&quot;Times New Roman&quot;;font-size:1pt" string="${t}"/><w10:wrap anchorx="margin" anchory="margin"/></v:shape></w:pict></w:r>`;
  }
  if (l.watermark === "logo" && l.logo) {
    const wpt = 300, hpt = Math.round(wpt * (l.logoH || 1) / (l.logoW || 1)), g = l.watermarkStrength === "medium" ? ' gain="39321f" blacklevel="13107f"' : ' gain="19661f" blacklevel="22938f"';
    return `<w:r><w:rPr><w:noProof/></w:rPr><w:pict><v:shapetype id="_x0000_t75" coordsize="21600,21600" o:spt="75" o:preferrelative="t" path="m@4@5l@4@11@9@11@9@5xe" filled="f" stroked="f"><v:stroke joinstyle="miter"/><v:formulas><v:f eqn="if lineDrawn pixelLineWidth 0"/><v:f eqn="sum @0 1 0"/><v:f eqn="sum 0 0 @1"/><v:f eqn="prod @2 1 2"/><v:f eqn="prod @3 21600 pixelWidth"/><v:f eqn="prod @3 21600 pixelHeight"/><v:f eqn="sum @0 0 1"/><v:f eqn="prod @6 1 2"/><v:f eqn="prod @7 21600 pixelWidth"/><v:f eqn="sum @8 21600 0"/><v:f eqn="prod @7 21600 pixelHeight"/><v:f eqn="sum @10 21600 0"/></v:formulas><v:path o:extrusionok="f" gradientshapeok="t" o:connecttype="rect"/><o:lock v:ext="edit" aspectratio="t"/></v:shapetype><v:shape id="WordPictureWatermark${n}" o:spid="_x0000_s${2060 + n}" type="#_x0000_t75" style="position:absolute;margin-left:0;margin-top:0;width:${wpt}pt;height:${hpt}pt;z-index:-251657728;mso-position-horizontal:center;mso-position-horizontal-relative:margin;mso-position-vertical:center;mso-position-vertical-relative:margin" o:allowincell="f"><v:imagedata r:id="rIdLogo" o:title="logo"${g}/><w10:wrap anchorx="margin" anchory="margin"/></v:shape></w:pict></w:r>`;
  }
  return "";
}
const TABS = '<w:tabs><w:tab w:val="center" w:pos="4513"/><w:tab w:val="right" w:pos="9026"/></w:tabs>';
/** Header part: [left]\t[centre]\t[right] with the logo and text in the places chosen, plus the watermark. `first` = the title page's copy (watermark only). */
function headerXml(l, first) {
  const wm = watermarkXml(l, first ? 2 : 1);
  if (first) return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ${NSH}><w:p><w:pPr><w:spacing w:after="0"/></w:pPr>${wm}</w:p></w:hdr>`;
  const slots = { left: "", center: "", right: "" };
  if (l.headerLogo && l.logo) { const [cx, cy] = sized(l, 0.9, 3.5); slots[l.headerLogoSide] += `<w:r>${picXml("rIdLogo", 31, cx, cy, "header-logo")}</w:r>`; }
  if (l.headerText) slots[l.headerAlign] += (slots[l.headerAlign] ? run("  ") : "") + run(l.headerText, { sz: 19, color: "333333" });
  const has = slots.left || slots.center || slots.right;
  const inner = has ? `${slots.left}<w:r><w:tab/></w:r>${slots.center}<w:r><w:tab/></w:r>${slots.right}` : "";
  const bdr = has ? '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="4" w:color="9AA7B8"/></w:pBdr>' : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ${NSH}><w:p><w:pPr>${bdr}${TABS}<w:spacing w:after="0"/></w:pPr>${inner}${wm}</w:p></w:hdr>`;
}
/** Footer part: footer text and the page number each in their chosen place (joined when they share one). */
function footerLayoutXml(l, first) {
  if (first) return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${NSH}><w:p><w:pPr><w:spacing w:after="0"/></w:pPr></w:p></w:ftr>`;
  const slots = { left: "", center: "", right: "" };
  const parts = (side) => [l.footerText && l.footerAlign === side ? run(l.footerText, { sz: 19, color: "333333" }) : "", l.pageNumbers && l.pageNumberAlign === side ? fld(20) : ""].filter(Boolean);
  for (const side of ["left", "center", "right"]) { const p = parts(side); slots[side] = p.length === 2 ? p[0] + run("  ·  ", { sz: 19 }) + p[1] : p.join(""); }
  const has = l.footerText || l.pageNumbers;
  const bdr = l.footerText ? '<w:pBdr><w:top w:val="single" w:sz="4" w:space="4" w:color="9AA7B8"/></w:pBdr>' : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${NSH}><w:p><w:pPr>${bdr}${TABS}<w:spacing w:after="0"/></w:pPr>${has ? `${slots.left}<w:r><w:tab/></w:r>${slots.center}<w:r><w:tab/></w:r>${slots.right}` : ""}</w:p></w:ftr>`;
}
const JC = { left: "left", center: "center", right: "right" };
/** The title page: logo, institution, department, title, question and author, then a page break. */
function coverLayoutXml(l, { title, author, subtitle, question }) {
  const out = [];
  out.push(para("", { spacing: '<w:spacing w:before="600" w:after="0"/>' }));
  if (l.logo && l.titleLogo !== "off") { const h = { small: 2.2, medium: 3.4, large: 5 }[l.titleLogoSize] || 3.4; const [cx, cy] = sized(l, h, 9); out.push(para(`<w:r>${picXml("rIdCover", 21, cx, cy, "logo")}</w:r>`, { jc: JC[l.titleLogo] || "center", spacing: '<w:spacing w:before="0" w:after="240"/>' })); }
  if (l.institution) out.push(para(run(String(l.institution).toUpperCase(), { b: true, sz: 30, color: "0B1B33" }), { jc: "center", spacing: '<w:spacing w:before="120" w:after="60"/>' }));
  if (l.department) out.push(para(run(l.department, { sz: 25, color: "33465E" }), { jc: "center", spacing: '<w:spacing w:before="0" w:after="60"/>' }));
  out.push(para("", { spacing: '<w:spacing w:before="1200" w:after="0"/>' }));
  out.push(para(run(title || "Research", {}), { style: "Title", jc: "center" }));
  if (question) out.push(para(run(question, { i: true, color: "33465E" }), { jc: "center", spacing: '<w:spacing w:before="120" w:after="240"/>' }));
  if (author || subtitle) out.push(para(run([author, subtitle].filter(Boolean).join("  ·  "), { color: "5B6B80" }), { jc: "center", spacing: '<w:spacing w:before="240" w:after="0"/>' }));
  out.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
  return out.join("");
}

export function buildDocx({ title, author = "", subtitle = "", question = "", sections = [], refs = [], refHeading = "References", declaration = "", numbered = false, brand = false, rtl = false, portrait = null, forWhom = "", badge = null, layout = null }) {
  const L = layout && !brand ? layout : null; // v2.79 a research paper's logo, header, footer and watermark
  const cover = L && (((L.logo && L.titleLogo !== "off") || L.institution || L.department));
  const logoBytes = L && L.logo ? b64(L.logo) : null;
  const skipFirst = !!(L && cover && L.skipTitlePage);
  const body = [];
  // v2.81 the Simrah template: portrait, name and badge in the header band, the foot line in the footer band (brand.js)
  const bp = brand ? brandPackage(title, { author: [forWhom ? "" : author, subtitle].filter(Boolean).join("  ·  "), forWhom, portrait, badge }) : null;
  const pic = null, seal = null;
  if (bp) body.push(bp.cover); // v2.55 the Simrah template
  else if (cover) body.push(coverLayoutXml(L, { title, author, subtitle, question }));
  else {
  body.push(para(run(title || "Research", {}), { style: "Title", jc: "center" }));
  if (author || subtitle) body.push(para(run([author, subtitle].filter(Boolean).join("  ·  "), { color: "5B6B80" }), { jc: "center" }));
  }
  if (question && !cover) body.push(para(run(question, { i: true, color: "33465E" }), { jc: "center", spacing: '<w:spacing w:before="120" w:after="360"/>' }));
  for (const s of sections) { if (s.title !== null) body.push(para(run(s.title || "Untitled"), { style: "Heading1", keep: true })); body.push(markdownBody(s.md)); } // v2.34 title: null = body only (Simrah Docs)
  if (refs.length) { body.push(para(run(refHeading), { style: "Heading1", keep: true })); for (const r of refs) body.push(para(runs(tidy(r)), { ind: 'w:left="720" w:hanging="720"', spacing: '<w:spacing w:after="120" w:line="276" w:lineRule="auto"/>' })); }
  if (declaration) { body.push(para(run("Declaration of AI use"), { style: "Heading1", keep: true })); body.push(markdownBody(declaration)); }
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${body.join("")}<w:sectPr>${L ? `<w:headerReference w:type="default" r:id="rId3"/>${skipFirst ? '<w:headerReference w:type="first" r:id="rId4"/>' : ""}` : ""}${bp ? bp.sectRefs : '<w:footerReference w:type="default" r:id="rId2"/>'}${L && skipFirst ? '<w:footerReference w:type="first" r:id="rId5"/>' : ""}<w:pgSz w:w="11906" w:h="16838"/>${bp ? bp.margins : '<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/>'}${skipFirst ? "<w:titlePg/>" : ""}</w:sectPr></w:body></w:document>`;
  const font = '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/>';
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr>${font}<w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="360" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
  <w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="240" w:after="120" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:b/><w:sz w:val="40"/><w:color w:val="0B1B33"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="360" w:after="120" w:line="240" w:lineRule="auto"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="30"/><w:color w:val="0B1B33"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="280" w:after="100" w:line="240" w:lineRule="auto"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/><w:color w:val="1F3A5F"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="80" w:line="240" w:lineRule="auto"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:i/><w:sz w:val="24"/></w:rPr></w:style></w:styles>`;
  // v2.69 right-to-left documents (Arabic, Urdu): every paragraph and run reads right to left, with an Arabic-ready font
  const stylesOut = rtl ? styles.replace("<w:pPrDefault><w:pPr>", "<w:pPrDefault><w:pPr><w:bidi/>").replace('<w:lang w:val="en-GB"/>', '<w:rtl/><w:lang w:val="en-GB" w:bidi="ar-SA"/>').replace(/w:cs="Times New Roman"/, 'w:cs="Traditional Arabic"') : styles;
  const footer = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${NS}><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:t>1</w:t></w:r><w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>`;
  const iso = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  return zip([
    ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${bp?.png || logoBytes ? '<Default Extension="png" ContentType="image/png"/>' : ""}${bp ? bp.ct : ""}<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>${L ? '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' : ""}${skipFirst ? '<Override PartName="/word/header2.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer2.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' : ""}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`],
    ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`],
    ["word/_rels/document.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>${L ? '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>' : ""}${skipFirst ? '<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header2.xml"/><Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer2.xml"/>' : ""}${logoBytes ? '<Relationship Id="rIdCover" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/>' : ""}${pic ? '<Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/simrah.png"/>' : ""}${seal ? '<Relationship Id="rId10" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/haidar.png"/>' : ""}${bp ? bp.docRels : ""}</Relationships>`],
    ["word/document.xml", document], ["word/styles.xml", brand ? brandStyles(stylesOut) : stylesOut], ["word/footer1.xml", L ? footerLayoutXml(L, false) : footer], ...(bp ? bp.files : []), ...(L ? [["word/header1.xml", headerXml(L, false)], ...(skipFirst ? [["word/header2.xml", headerXml(L, true)], ["word/footer2.xml", footerLayoutXml(L, true)]] : [])] : []), ...(logoBytes ? [["word/media/logo.png", logoBytes], ["word/_rels/header1.xml.rels", HREL], ...(skipFirst ? [["word/_rels/header2.xml.rels", HREL]] : [])] : []), ...(pic ? [["word/media/simrah.png", pic]] : []), ...(seal ? [["word/media/haidar.png", seal]] : []),
    ["docProps/core.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x(title)}</dc:title><dc:creator>${x(author || "Simrah Research")}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${iso}</dcterms:created></cp:coreProperties>`],
  ]);
}
