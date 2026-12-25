// v2.35 Simrah Office files, on the phone: Word (.docx) ⇄ the Writer's HTML (styles, bold/italic/underline/strike,
// colour, highlight, size, alignment, lists, tables, pictures, page breaks), Excel (.xlsx) ⇄ Sheets (values and
// formulas), PowerPoint (.pptx) ⇄ Slides (titles, bullets, pictures, backgrounds), Markdown and HTML.
import { readZip } from "./reader.js";
import { zipFiles } from "./pdfkit.js";
import { slogan } from "../poweredBy.js";
import { brandStyles, brandPackage, portraitBytes, badgeBytes, BADGE_RATIO, BADGE_TEXT, LOGO_RATIO, logoBytes } from "./brand.js";
import { colIndex, colName } from "./sheetcalc.js";

const xe = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
const he = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const dom = (s, t = "application/xml") => new DOMParser().parseFromString(s, t);
const kids = (n, name) => [...(n?.children || [])].filter((c) => c.localName === name);
const all = (n, name) => [...(n?.getElementsByTagName("*") || [])].filter((c) => c.localName === name);
const attr = (n, name) => n?.getAttribute(name) ?? n?.getAttribute(`w:${name}`) ?? [...(n?.attributes || [])].find((a) => a.localName === name)?.value ?? null;
const b64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768)); return btoa(s); };
const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", bmp: "image/bmp", webp: "image/webp" };
export const fromDataUrl = (u) => { const m = /^data:([^;]+);base64,(.*)$/.exec(u || ""); if (!m) return null; const bin = atob(m[2]), out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return { mime: m[1], bytes: out }; };

/* ================= Word → HTML ================= */
export async function docxToHtml(buf) {
  const z = await readZip(buf);
  const xml = dom(await z.text("word/document.xml")); const body = all(xml, "body")[0]; if (!body) throw new Error("This Word file has no text.");
  const rels = new Map(all(dom((await z.text("word/_rels/document.xml.rels")) || "<Relationships/>"), "Relationship").map((r) => [r.getAttribute("Id"), r.getAttribute("Target")]));
  const styles = dom((await z.text("word/styles.xml")) || "<styles/>"), styleName = new Map(all(styles, "style").map((s) => [attr(s, "styleId"), (attr(kids(s, "name")[0], "val") || "").toLowerCase()]));
  const numXml = dom((await z.text("word/numbering.xml")) || "<numbering/>");
  const absFmt = new Map(all(numXml, "abstractNum").map((a) => [attr(a, "abstractNumId"), attr(all(a, "numFmt")[0], "val")]));
  const numFmt = new Map(all(numXml, "num").map((n) => [attr(n, "numId"), absFmt.get(attr(all(n, "abstractNumId")[0], "val"))]));
  const images = new Map();
  const img = async (rid) => { if (images.has(rid)) return images.get(rid); const t = rels.get(rid); if (!t) return ""; const path = t.startsWith("/") ? t.slice(1) : "word/" + t.replace(/^\.\//, ""); const bytes = await z.get(path); const ext = path.split(".").pop().toLowerCase(); const url = bytes && MIME[ext] ? `data:${MIME[ext]};base64,${b64(bytes)}` : ""; images.set(rid, url); return url; };
  const runHtml = async (r) => {
    const pr = kids(r, "rPr")[0]; let out = "";
    for (const c of r.children) {
      if (c.localName === "t") out += he(c.textContent); else if (c.localName === "tab") out += "&emsp;"; else if (c.localName === "br") out += attr(c, "type") === "page" ? '<hr class="pb">' : "<br>";
      else if (c.localName === "drawing" || c.localName === "pict") { const bl = all(c, "blip")[0] || all(c, "imagedata")[0]; const rid = bl && (attr(bl, "embed") || attr(bl, "id")); const ext = all(c, "extent")[0]; const w = ext ? Math.round(Number(attr(ext, "cx")) / 9525) : 0; const url = rid ? await img(rid) : ""; if (url) out += `<img src="${url}"${w ? ` width="${Math.min(w, 640)}"` : ""} alt="">`; }
    }
    if (!out || !pr) return out;
    const has = (n) => { const e = kids(pr, n)[0]; return e && attr(e, "val") !== "false" && attr(e, "val") !== "0" && attr(e, "val") !== "none"; };
    let css = ""; const col = attr(kids(pr, "color")[0], "val"); if (col && col !== "auto" && col !== "000000") css += `color:#${col};`;
    const sz = attr(kids(pr, "sz")[0], "val"); if (sz && Number(sz) !== 22 && Number(sz) !== 24) css += `font-size:${Number(sz) / 2}pt;`;
    const hl = attr(kids(pr, "highlight")[0], "val"); if (hl && hl !== "none") css += `background:${hl === "yellow" ? "#fde047" : hl === "green" ? "#86efac" : hl === "cyan" ? "#67e8f9" : "#fde68a"};`;
    if (has("b")) out = `<b>${out}</b>`; if (has("i")) out = `<i>${out}</i>`; if (has("u")) out = `<u>${out}</u>`; if (has("strike")) out = `<s>${out}</s>`;
    if (attr(kids(pr, "vertAlign")[0], "val") === "superscript") out = `<sup>${out}</sup>`; if (attr(kids(pr, "vertAlign")[0], "val") === "subscript") out = `<sub>${out}</sub>`;
    return css ? `<span style="${css}">${out}</span>` : out;
  };
  const paraInner = async (p) => { let s = ""; for (const c of p.children) { if (c.localName === "r") s += await runHtml(c); else if (c.localName === "hyperlink") { let t = ""; for (const r of kids(c, "r")) t += await runHtml(r); const href = rels.get(attr(c, "id")); s += href && /^https?:/.test(href) ? `<a href="${he(href)}">${t}</a>` : t; } else if (c.localName === "ins" || c.localName === "smartTag") for (const r of kids(c, "r")) s += await runHtml(r); } return s; };
  const out = []; let list = null;
  const closeList = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const node of body.children) {
    if (node.localName === "tbl") {
      closeList(); let t = "<table>";
      for (const tr of kids(node, "tr")) { t += "<tr>"; for (const tc of kids(tr, "tc")) { let cell = ""; for (const p of kids(tc, "p")) cell += (cell ? "<br>" : "") + (await paraInner(p)); const span = attr(all(tc, "gridSpan")[0], "val"); t += `<td${span ? ` colspan="${span}"` : ""}>${cell || "&nbsp;"}</td>`; } t += "</tr>"; }
      out.push(t + "</table>"); continue;
    }
    if (node.localName !== "p") continue;
    const pr = kids(node, "pPr")[0], sid = attr(kids(pr, "pStyle")[0], "val") || "", sname = styleName.get(sid) || sid.toLowerCase();
    const jc = attr(kids(pr, "jc")[0], "val"), align = jc === "center" ? "center" : jc === "right" || jc === "end" ? "right" : jc === "both" ? "justify" : "";
    const inner = await paraInner(node), st = align ? ` style="text-align:${align}"` : "";
    const num = kids(pr, "numPr")[0];
    if (num) { const fmt = numFmt.get(attr(all(num, "numId")[0], "val")); const kind = fmt && fmt !== "bullet" ? "ol" : "ul"; if (list !== kind) { closeList(); out.push(`<${kind}>`); list = kind; } out.push(`<li${st}>${inner || "<br>"}</li>`); continue; }
    closeList();
    if (all(node, "br").some((b) => attr(b, "type") === "page") && !inner.replace(/<hr class="pb">/g, "").trim()) { out.push('<hr class="pb">'); continue; }
    const tag = /^title$/.test(sname) ? "h1" : /heading ?1$/.test(sname) ? "h1" : /heading ?2$/.test(sname) ? "h2" : /heading ?[3-6]$/.test(sname) ? "h3" : /quote/.test(sname) ? "blockquote" : "p";
    out.push(`<${tag}${st}>${inner || "<br>"}</${tag}>`);
  }
  closeList();
  return out.join("\n");
}

/* ================= HTML → Word ================= */
const EMU = 9525;
export async function htmlToDocx(root, { title = "Document", brand = false, forWhom = "" } = {}) {
  // v2.81 the template's portrait and badge live in the header band (brand.js), not in the body
  const bp = brand ? brandPackage(title, { forWhom, portrait: await portraitBytes(), badge: await badgeBytes() }) : null;
  const pic = null, seal = null;
  const media = []; let rid = 10, drawId = 1;
  const hexOf = (c) => { if (!c) return ""; const m = /rgb\((\d+),\s*(\d+),\s*(\d+)/.exec(c); if (m) return [m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, "0")).join("").toUpperCase(); const h = /^#([0-9a-f]{6})$/i.exec(c); return h ? h[1].toUpperCase() : ""; };
  const runs = (node, f = {}) => {
    let x = "";
    for (const n of node.childNodes) {
      if (n.nodeType === 3) { const t = n.textContent.replace(/ /g, "\t"); if (t) x += t.split("\t").map((part, i) => (i ? "<w:r><w:tab/></w:r>" : "") + (part ? `<w:r>${rpr(f)}<w:t xml:space="preserve">${xe(part)}</w:t></w:r>` : "")).join(""); continue; }
      if (n.nodeType !== 1) continue;
      const t = n.tagName.toLowerCase(), g = { ...f };
      if (t === "br") { x += "<w:r><w:br/></w:r>"; continue; }
      if (t === "img") { x += picture(n); continue; }
      if (t === "b" || t === "strong") g.b = 1; if (t === "i" || t === "em") g.i = 1; if (t === "u") g.u = 1; if (t === "s" || t === "strike" || t === "del") g.s = 1; if (t === "sup") g.sup = 1; if (t === "sub") g.sub = 1;
      if (t === "a") { g.u = 1; g.color = "1D4ED8"; }
      const st = n.style; if (st?.color) g.color = hexOf(st.color) || g.color; if (st?.backgroundColor) g.hl = hexOf(st.backgroundColor); if (st?.fontWeight === "bold" || Number(st?.fontWeight) >= 600) g.b = 1; if (st?.fontStyle === "italic") g.i = 1; if (st?.textDecoration?.includes("underline")) g.u = 1;
      if (st?.fontSize) { const px = parseFloat(st.fontSize); if (px) g.sz = Math.round(st.fontSize.endsWith("pt") ? px * 2 : px * 1.5); }
      if (st?.fontFamily) g.font = st.fontFamily.split(",")[0].replace(/["']/g, "").trim(); // v2.39 fonts carry into Word
      if (t === "font") { if (n.getAttribute("color")) g.color = hexOf(n.getAttribute("color")); const s = Number(n.getAttribute("size")); if (s) g.sz = [0, 16, 20, 24, 28, 36, 48, 72][s] || 24; }
      x += runs(n, g);
    }
    return x;
  };
  const rpr = (f) => { const p = `${f.font ? `<w:rFonts w:ascii="${xe(f.font)}" w:hAnsi="${xe(f.font)}" w:cs="${xe(f.font)}"/>` : ""}${f.b ? "<w:b/>" : ""}${f.i ? "<w:i/>" : ""}${f.s ? "<w:strike/>" : ""}${f.color ? `<w:color w:val="${f.color}"/>` : ""}${f.sz ? `<w:sz w:val="${f.sz}"/>` : ""}${f.hl ? `<w:shd w:val="clear" w:color="auto" w:fill="${f.hl}"/>` : ""}${f.u ? '<w:u w:val="single"/>' : ""}${f.sup ? '<w:vertAlign w:val="superscript"/>' : f.sub ? '<w:vertAlign w:val="subscript"/>' : ""}`; return p ? `<w:rPr>${p}</w:rPr>` : ""; };
  const picture = (img) => {
    const d = fromDataUrl(img.src); if (!d || !/png|jpeg|gif/.test(d.mime)) return "";
    const ext = d.mime === "image/png" ? "png" : d.mime === "image/gif" ? "gif" : "jpeg", name = `image${media.length + 1}.${ext}`, id = `rId${rid++}`;
    media.push({ name, bytes: d.bytes, id, ext });
    const w = Math.min(600, img.width || img.naturalWidth || 400), h = Math.round(w * ((img.naturalHeight || img.height || 300) / (img.naturalWidth || img.width || 400)));
    const n = drawId++;
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${w * EMU}" cy="${h * EMU}"/><wp:docPr id="${n}" name="Picture ${n}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${w * EMU}" cy="${h * EMU}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  };
  const ppr = (el, style, extra = "") => { const a = el.style?.textAlign || el.getAttribute?.("align") || ""; const jc = a === "center" ? "center" : a === "right" ? "right" : a === "justify" ? "both" : ""; return `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ""}${extra}${jc ? `<w:jc w:val="${jc}"/>` : ""}</w:pPr>`; };
  const body = [];
  const block = (el) => {
    const t = el.tagName?.toLowerCase();
    if (!t) { if (el.textContent?.trim()) body.push(`<w:p>${runs({ childNodes: [el] })}</w:p>`); return; }
    if (t === "img") { const p = picture(el); if (p) body.push(`<w:p>${p}</w:p>`); return; }
    if (t === "h1") body.push(`<w:p>${ppr(el, "Heading1")}${runs(el)}</w:p>`);
    else if (t === "h2") body.push(`<w:p>${ppr(el, "Heading2")}${runs(el)}</w:p>`);
    else if (t === "h3" || t === "h4") body.push(`<w:p>${ppr(el, "Heading3")}${runs(el)}</w:p>`);
    else if (t === "blockquote") body.push(`<w:p>${ppr(el, "Quote")}${runs(el)}</w:p>`);
    else if (t === "ul" || t === "ol") [...el.children].forEach((li, i) => body.push(`<w:p>${ppr(li, "", '<w:ind w:left="720" w:hanging="360"/>')}<w:r><w:t xml:space="preserve">${t === "ol" ? `${i + 1}.` : "•"}</w:t></w:r><w:r><w:tab/></w:r>${runs(li)}</w:p>`));
    else if (t === "hr") body.push(el.classList?.contains("pb") ? '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' : '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="999999"/></w:pBdr></w:pPr></w:p>');
    else if (t === "table") {
      const rows = [...el.querySelectorAll("tr")], cols = Math.max(1, ...rows.map((r) => [...r.children].reduce((s, c) => s + (Number(c.getAttribute("colspan")) || 1), 0))), w = Math.floor(9000 / cols);
      const bd = ["top", "left", "bottom", "right", "insideH", "insideV"].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="9AA7B8"/>`).join("");
      body.push(`<w:tbl><w:tblPr><w:tblW w:w="${w * cols}" w:type="dxa"/><w:tblBorders>${bd}</w:tblBorders></w:tblPr><w:tblGrid>${Array(cols).fill(`<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${rows.map((r) => `<w:tr>${[...r.children].map((c) => { const sp = Number(c.getAttribute("colspan")) || 1; return `<w:tc><w:tcPr><w:tcW w:w="${w * sp}" w:type="dxa"/>${sp > 1 ? `<w:gridSpan w:val="${sp}"/>` : ""}${c.tagName === "TH" ? '<w:shd w:val="clear" w:color="auto" w:fill="E8EEF5"/>' : ""}</w:tcPr><w:p>${runs(c, c.tagName === "TH" ? { b: 1 } : {})}</w:p></w:tc>`; }).join("")}</w:tr>`).join("")}</w:tbl><w:p/>`);
    } else if (t === "div" && [...el.children].some((c) => /^(p|h\d|ul|ol|table|div|blockquote|hr)$/i.test(c.tagName))) [...el.childNodes].forEach(block);
    else body.push(`<w:p>${ppr(el)}${runs(el)}</w:p>`);
  };
  [...root.childNodes].forEach(block);
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${bp ? bp.cover : ""}${body.join("")}<w:sectPr>${bp ? bp.sectRefs : ""}<w:pgSz w:w="11906" w:h="16838"/>${bp ? bp.margins : '<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/>'}</w:sectPr></w:body></w:document>`;
  const font = '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:eastAsia="Calibri"/>';
  const hs = (id, name, sz, color) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="${Number(id.slice(-1)) - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${sz}"/><w:color w:val="${color}"/></w:rPr></w:style>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr>${font}<w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${hs("Heading1", "heading 1", 36, "0B2A45")}${hs("Heading2", "heading 2", 30, "0B2A45")}${hs("Heading3", "heading 3", 26, "1F4E79")}<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:ind w:left="720"/></w:pPr><w:rPr><w:i/><w:color w:val="475569"/></w:rPr></w:style></w:styles>`;
  const ct = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>${bp ? bp.ct : ""}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;
  const drels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${bp ? bp.docRels : ""}${pic ? '<Relationship Id="rId8" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/simrah.png"/>' : ""}${seal ? '<Relationship Id="rId6" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/haidar.png"/>' : ""}${media.map((m) => `<Relationship Id="${m.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${m.name}"/>`).join("")}</Relationships>`;
  const now = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xe(title)}</dc:title><dc:creator>Simrah Docs</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`;
  return new Blob([zipFiles([["[Content_Types].xml", ct], ["_rels/.rels", rels], ["word/document.xml", doc], ["word/styles.xml", brand ? brandStyles(styles) : styles], ["word/_rels/document.xml.rels", drels], ["docProps/core.xml", core], ...(bp ? bp.files : []), ...(pic ? [["word/media/simrah.png", pic]] : []), ...(seal ? [["word/media/haidar.png", seal]] : []), ...media.map((m) => [`word/media/${m.name}`, m.bytes])])], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}

/* ================= Markdown ⇄ HTML ================= */
export function mdToHtml(md) {
  const inline = (s) => he(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(^|[^*])\*(?!\s)(.+?)\*/g, "$1<i>$2</i>").replace(/~~(.+?)~~/g, "<s>$1</s>").replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>');
  const lines = String(md || "").replace(/\r/g, "").split("\n"), out = []; let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (/^\s*\|.*\|\s*$/.test(l)) { const rows = []; while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { if (!/^\s*\|[\s:|-]+\|\s*$/.test(lines[i])) rows.push(lines[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim())); i++; } out.push(`<table>${rows.map((r, n) => `<tr>${r.map((c) => (n ? `<td>${inline(c)}</td>` : `<th>${inline(c)}</th>`)).join("")}</tr>`).join("")}</table>`); continue; }
    const hd = /^(#{1,6})\s+(.*)/.exec(l); if (hd) { const n = Math.min(3, hd[1].length); out.push(`<h${n}>${inline(hd[2])}</h${n}>`); i++; continue; }
    if (/^\s*[-*+]\s+/.test(l)) { out.push("<ul>"); while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) out.push(`<li>${inline(lines[i++].replace(/^\s*[-*+]\s+/, ""))}</li>`); out.push("</ul>"); continue; }
    if (/^\s*\d+[.)]\s+/.test(l)) { out.push("<ol>"); while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) out.push(`<li>${inline(lines[i++].replace(/^\s*\d+[.)]\s+/, ""))}</li>`); out.push("</ol>"); continue; }
    if (/^>\s?/.test(l)) { out.push(`<blockquote>${inline(l.replace(/^>\s?/, ""))}</blockquote>`); i++; continue; }
    if (/^\s*([-*_])\1{2,}\s*$/.test(l)) { out.push("<hr>"); i++; continue; }
    if (l.trim()) out.push(`<p>${inline(l)}</p>`); i++;
  }
  return out.join("\n") || "<p><br></p>";
}
export function htmlToMd(root) {
  const inl = (n) => [...n.childNodes].map((c) => { if (c.nodeType === 3) return c.textContent.replace(/ /g, "\t"); if (c.nodeType !== 1) return ""; const t = c.tagName.toLowerCase(), s = inl(c); if (t === "b" || t === "strong") return s.trim() ? `**${s}**` : s; if (t === "i" || t === "em") return s.trim() ? `*${s}*` : s; if (t === "s" || t === "del") return `~~${s}~~`; if (t === "code") return `\`${s}\``; if (t === "a") return `[${s}](${c.getAttribute("href")})`; if (t === "br") return "\n"; if (t === "img") return "[picture]"; return s; }).join("");
  const out = [];
  for (const el of root.children) {
    const t = el.tagName.toLowerCase();
    if (/^h[1-6]$/.test(t)) out.push(`${"#".repeat(Number(t[1]))} ${inl(el).trim()}`, "");
    else if (t === "ul" || t === "ol") { [...el.children].forEach((li, i) => out.push(`${t === "ol" ? `${i + 1}.` : "-"} ${inl(li).trim()}`)); out.push(""); }
    else if (t === "blockquote") out.push(`> ${inl(el).trim()}`, "");
    else if (t === "table") { const rows = [...el.querySelectorAll("tr")].map((r) => [...r.children].map((c) => inl(c).trim().replace(/\|/g, "/"))); if (rows.length) { out.push(`| ${rows[0].join(" | ")} |`, `| ${rows[0].map(() => "---").join(" | ")} |`, ...rows.slice(1).map((r) => `| ${r.join(" | ")} |`), ""); } }
    else if (t === "hr") out.push("---", "");
    else { const s = inl(el).trim(); if (s) out.push(s, ""); }
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

/* ================= Excel ⇄ Sheets (with formulas) ================= */
export async function xlsxToBook(buf) {
  const z = await readZip(buf);
  const shared = all(dom((await z.text("xl/sharedStrings.xml")) || "<sst/>"), "si").map((si) => all(si, "t").map((t) => t.textContent).join(""));
  const wb = dom(await z.text("xl/workbook.xml")), rels = dom((await z.text("xl/_rels/workbook.xml.rels")) || "<Relationships/>");
  const target = new Map(all(rels, "Relationship").map((r) => [r.getAttribute("Id"), r.getAttribute("Target")]));
  const sheets = [];
  for (const s of all(wb, "sheet").slice(0, 30)) {
    const rid = [...s.attributes].find((a) => a.localName === "id")?.value;
    let path = target.get(rid) || ""; path = path.startsWith("/") ? path.slice(1) : "xl/" + path.replace(/^\.\//, "");
    const d = dom((await z.text(path)) || "<worksheet/>"), cells = {}, widths = {};
    for (const c of all(d, "col")) { const w = Number(attr(c, "width")); if (w) for (let k = Number(attr(c, "min")); k <= Number(attr(c, "max")) && k < 60; k++) widths[k - 1] = Math.round(w * 7 + 10); }
    let maxR = 0, maxC = 0;
    for (const c of all(d, "c")) {
      const ref = c.getAttribute("r"); if (!ref) continue;
      const f = kids(c, "f")[0]?.textContent, t = c.getAttribute("t"), v = kids(c, "v")[0]?.textContent ?? "";
      const val = f ? "=" + f : t === "s" ? shared[Number(v)] ?? "" : t === "inlineStr" ? all(c, "t").map((x) => x.textContent).join("") : t === "b" ? (v === "1" ? "TRUE" : "FALSE") : v;
      if (val !== "") { cells[ref] = val; const m = /^([A-Z]+)(\d+)$/.exec(ref); if (m) { maxR = Math.max(maxR, Number(m[2])); maxC = Math.max(maxC, colIndex(m[1]) + 1); } }
    }
    sheets.push({ name: s.getAttribute("name") || `Sheet${sheets.length + 1}`, cells, fmt: {}, widths, rows: Math.max(50, maxR + 20), cols: Math.max(12, maxC + 4) });
  }
  return sheets.length ? sheets : [{ name: "Sheet1", cells: {}, fmt: {}, widths: {}, rows: 50, cols: 12 }];
}
export function bookToXlsx(sheets, valueOf) {
  const names = sheets.map((s, i) => String(s.name || `Sheet${i + 1}`).replace(/[\\/?*[\]:]/g, " ").slice(0, 31));
  const sheetXml = (s, si) => {
    const byRow = new Map();
    for (const [ref, raw] of Object.entries(s.cells)) { const m = /^([A-Z]+)(\d+)$/.exec(ref); if (!m) continue; const r = Number(m[2]); if (!byRow.has(r)) byRow.set(r, []); byRow.get(r).push([colIndex(m[1]), ref, raw]); }
    const cols = Object.entries(s.widths || {}).map(([c, w]) => `<col min="${Number(c) + 1}" max="${Number(c) + 1}" width="${(w / 7).toFixed(1)}" customWidth="1"/>`).join("");
    const rows = [...byRow.keys()].sort((a, b) => a - b).map((r) => `<row r="${r}">${byRow.get(r).sort((a, b) => a[0] - b[0]).map(([, ref, raw]) => {
      const st = s.fmt?.[ref]?.b ? ' s="1"' : "";
      if (typeof raw === "string" && raw.startsWith("=")) { const v = valueOf(si, ref); const isNum = typeof v === "number" && Number.isFinite(v); return `<c r="${ref}"${st}${isNum ? "" : ' t="str"'}><f>${xe(raw.slice(1))}</f><v>${xe(isNum ? v : v?.code ?? v ?? "")}</v></c>`; }
      const t = String(raw).trim(); if (/^-?\d+(\.\d+)?$/.test(t) && !/^0\d/.test(t) && !s.fmt?.[ref]?.text) return `<c r="${ref}"${st}><v>${t}</v></c>`;
      return `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${xe(raw)}</t></is></c>`;
    }).join("")}</row>`).join("");
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${cols ? `<cols>${cols}</cols>` : ""}<sheetData>${rows}</sheetData></worksheet>`;
  };
  const files = [
    ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`],
    ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${xe(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`],
    ["xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${names.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0"/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>`],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s, i)]),
  ];
  return new Blob([zipFiles(files)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
export const csvOf = (s, valueOf, si) => { let maxR = 0, maxC = 0; for (const ref of Object.keys(s.cells)) { const m = /^([A-Z]+)(\d+)$/.exec(ref); if (m) { maxR = Math.max(maxR, Number(m[2])); maxC = Math.max(maxC, colIndex(m[1]) + 1); } } const rows = []; for (let r = 0; r < maxR; r++) { const row = []; for (let c = 0; c < maxC; c++) { const v = valueOf(si, `${colName(c)}${r + 1}`); const t = String(v?.code ?? v ?? ""); row.push(/[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t); } rows.push(row.join(",")); } return "﻿" + rows.join("\r\n"); };

/* ================= PowerPoint ⇄ Slides ================= */
const SW = 12192000, SH = 6858000;
export async function pptxToDeck(buf) {
  const z = await readZip(buf);
  const names = z.names.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => Number(/(\d+)\.xml/.exec(a)[1]) - Number(/(\d+)\.xml/.exec(b)[1]));
  const slides = [];
  for (const name of names.slice(0, 200)) {
    const d = dom(await z.text(name)), relx = dom((await z.text(name.replace("slides/", "slides/_rels/") + ".rels")) || "<Relationships/>");
    const rel = new Map(all(relx, "Relationship").map((r) => [r.getAttribute("Id"), r.getAttribute("Target")]));
    let title = "", body = [], image = "";
    for (const sp of all(d, "sp")) {
      const ph = all(sp, "ph")[0], isTitle = /title|ctrTitle/i.test(ph?.getAttribute("type") || "");
      const paras = all(sp, "p").map((p) => all(p, "t").map((t) => t.textContent).join("")).filter((t) => t.trim());
      if (isTitle && !title) title = paras.join(" "); else body.push(...paras);
    }
    if (!title && body.length) title = body.shift();
    const blip = all(d, "blip")[0], rid = blip && [...blip.attributes].find((a) => a.localName === "embed")?.value;
    if (rid && rel.get(rid)) { const p = "ppt/" + rel.get(rid).replace(/^\.\.\//, ""); const bytes = await z.get(p); const ext = p.split(".").pop().toLowerCase(); if (bytes && MIME[ext] && bytes.length < 3_000_000) image = `data:${MIME[ext]};base64,${b64(bytes)}`; }
    slides.push({ id: Math.random().toString(36).slice(2, 10), layout: image ? "image" : body.length ? "bullets" : "title", title, body: body.join("\n"), image, notes: "" });
  }
  return slides.length ? slides : [{ id: "s1", layout: "title", title: "", body: "", image: "", notes: "" }];
}
export function deckToPptx(deck, theme, { portrait = null, badge = null } = {}) {
  const T = theme, hex = (c) => String(c).replace("#", "").toUpperCase();
  const media = [];
  // v2.73 the Simrah template: her portrait and the word "Simrah" on the title slide, a quiet "Simrah" foot on the rest
  const brand = !!(portrait && portrait.length);
  if (brand) media.push(["ppt/media/simrah.png", portrait]);
  // v2.75 the "A product of Haidar IT Solutions" badge: large on the title slide, small in every foot
  const seal = brand && badge && badge.length ? badge : null;
  if (seal) media.push(["ppt/media/haidar.png", seal]);
  const logo = seal && logoBytes()?.length ? logoBytes() : null; // v3.0 the logo, "Powered by" and the slogan beside it
  if (logo) media.push(["ppt/media/haidar-logo.png", logo]);
  const logoPic = (id, x, y, w) => sealPic(id, x, y, w, "rId7", LOGO_RATIO);
  const sealPic = (id, x, y, w, rid = "rId8", ratio = BADGE_RATIO) => `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Haidar IT Solutions" descr="${BADGE_TEXT}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${Math.round(x)}" y="${Math.round(y)}"/><a:ext cx="${Math.round(w)}" cy="${Math.round(w * ratio)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
  const rect = (id, x, y, w, h, c) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Rule ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${Math.round(x)}" y="${Math.round(y)}"/><a:ext cx="${Math.round(w)}" cy="${Math.round(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${c}"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>`;
  const face = (id, x, y, d) => `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Simrah"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId9"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${Math.round(x)}" y="${Math.round(y)}"/><a:ext cx="${Math.round(d)}" cy="${Math.round(d)}"/></a:xfrm><a:prstGeom prst="ellipse"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
  const serifRun = (t, sz, color) => `<a:r><a:rPr lang="en-US" sz="${sz}" dirty="0"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="Georgia"/></a:rPr><a:t>${xe(t)}</a:t></a:r>`;
  const run = (t, sz, color, b) => `<a:r><a:rPr lang="en-US" sz="${sz}"${b ? ' b="1"' : ""} dirty="0"><a:solidFill><a:srgbClr val="${hex(color)}"/></a:solidFill><a:latin typeface="${T.font}"/></a:rPr><a:t>${xe(t)}</a:t></a:r>`;
  const box = (id, name, x, y, w, h, paras, anchor = "t") => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${Math.round(x)}" y="${Math.round(y)}"/><a:ext cx="${Math.round(w)}" cy="${Math.round(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="91440" tIns="45720" rIns="91440" bIns="45720" anchor="${anchor}"><a:normAutofit/></a:bodyPr><a:lstStyle/>${paras}</p:txBody></p:sp>`;
  const para = (inner, { bullet = false, algn = "l" } = {}) => `<a:p><a:pPr algn="${algn}"${bullet ? ' marL="342900" indent="-342900"' : ""}>${bullet ? `<a:buFont typeface="Arial"/><a:buChar char="•"/>` : "<a:buNone/>"}</a:pPr>${inner}</a:p>`;
  const slideXml = (s, i) => {
    let shapes = "", rels = `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>`;
    const m = 600000, lines = String(s.body || "").split("\n").filter((l) => l.trim());
    const bodyParas = lines.map((l) => para(run(l.replace(/^[-•*]\s*/, ""), 2200, T.text, false), { bullet: s.layout !== "quote" })).join("") || para("", {});
    if (brand) rels += `<Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/simrah.png"/>`;
    if (seal) rels += `<Relationship Id="rId8" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/haidar.png"/>`;
    if (logo) rels += `<Relationship Id="rId7" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/haidar-logo.png"/>`;
    const credit = (id, y, ink) => (logo ? logoPic(id, m * 0.6, y, SH * 0.3) + box(id + 1, "Powered by", m * 0.6 + SH * 0.3, y, SW * 0.4, SH * 0.3 * LOGO_RATIO, para(run(BADGE_TEXT, 1100, ink, true)) + para(run(slogan(), 1000, ink, false)), "ctr") : "");
    if (brand && s.layout === "title") {
      const d = SH * 0.24;
      shapes += rect(20, 0, 0, SW, SH * 0.018, "0B2A45") + rect(21, 0, SH * 0.018, SW, SH * 0.006, "C9A24A");
      shapes += face(22, (SW - d) / 2, SH * 0.08, d);
      shapes += box(23, "Simrah", m, SH * 0.33, SW - 2 * m, SH * 0.08, para(serifRun("Simrah", 2400, "0B7A8F"), { algn: "ctr" }), "ctr");
      shapes += rect(24, SW / 2 - SW * 0.04, SH * 0.42, SW * 0.08, SH * 0.005, "C9A24A");
      shapes += box(2, "Title", m, SH * 0.45, SW - 2 * m, SH * 0.2, para(serifRun(s.title || " ", 4000, hex(T.title)), { algn: "ctr" }), "t");
      shapes += box(3, "Subtitle", m, SH * 0.67, SW - 2 * m, SH * 0.14, (lines.length ? lines : [new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })]).map((l) => para(run(l, 1800, T.muted, false), { algn: "ctr" })).join(""));
      if (seal) { const w = SH * 0.17; shapes += sealPic(25, SW - w - SH * 0.04, SH - w * BADGE_RATIO - SH * 0.04, w) + credit(40, SH * 0.87, T.muted); }
    } else if (brand && s.layout === "section") {
      shapes += box(2, "Title", m, SH * 0.3, SW - 2 * m, SH * 0.25, para(serifRun(s.title || " ", 4000, "FFFFFF"), { algn: "ctr" }), "b");
      shapes += rect(24, SW / 2 - SW * 0.04, SH * 0.58, SW * 0.08, SH * 0.006, "C9A24A");
      if (lines.length) shapes += box(3, "Subtitle", m, SH * 0.62, SW - 2 * m, SH * 0.2, lines.map((l) => para(run(l, 2000, "D7E6EA", false), { algn: "ctr" })).join(""));
      if (seal) { const w = SH * 0.12; shapes += sealPic(25, SW - w - SH * 0.035, SH - w * BADGE_RATIO - SH * 0.035, w) + credit(40, SH * 0.87, "D7E6EA"); }
    } else if (s.layout === "title" || s.layout === "section") {
      shapes += box(2, "Title", m, SH * 0.3, SW - 2 * m, SH * 0.25, para(run(s.title || " ", s.layout === "section" ? 4000 : 4800, T.title, true), { algn: "ctr" }), "b");
      if (lines.length) shapes += box(3, "Subtitle", m, SH * 0.58, SW - 2 * m, SH * 0.2, lines.map((l) => para(run(l, 2200, T.muted, false), { algn: "ctr" })).join(""));
    } else if (s.layout === "quote") {
      shapes += box(2, "Quote", m * 1.5, SH * 0.22, SW - 3 * m, SH * 0.45, para(run(`“${s.body || s.title}”`, 3200, T.title, false), { algn: "ctr" }), "ctr");
      if (s.body && s.title) shapes += box(3, "Source", m, SH * 0.72, SW - 2 * m, SH * 0.1, para(run(`— ${s.title}`, 1800, T.muted, false), { algn: "ctr" }));
    } else {
      shapes += box(2, "Title", m, m * 0.6, SW - 2 * m, SH * 0.16, para(run(s.title || " ", 3600, T.title, true)), "b");
      const imgW = s.layout === "image" && s.image ? SW * 0.42 : 0;
      if (s.layout === "two") { const half = lines.length ? Math.ceil(lines.length / 2) : 0; shapes += box(3, "Left", m, SH * 0.27, (SW - 3 * m) / 2, SH * 0.62, lines.slice(0, half).map((l) => para(run(l.replace(/^[-•*]\s*/, ""), 2000, T.text, false), { bullet: true })).join("") || para("")); shapes += box(4, "Right", m * 2 + (SW - 3 * m) / 2, SH * 0.27, (SW - 3 * m) / 2, SH * 0.62, lines.slice(half).map((l) => para(run(l.replace(/^[-•*]\s*/, ""), 2000, T.text, false), { bullet: true })).join("") || para("")); }
      else shapes += box(3, "Body", m, SH * 0.27, SW - 2 * m - imgW - (imgW ? m * 0.5 : 0), SH * 0.62, bodyParas);
      if (imgW) {
        const d = fromDataUrl(s.image);
        if (d && /png|jpeg/.test(d.mime)) {
          const name = `image${media.length + 1}.${d.mime === "image/png" ? "png" : "jpeg"}`; media.push([`ppt/media/${name}`, d.bytes]);
          rels += `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${name}"/>`;
          const x = SW - m - imgW, y = SH * 0.27, ih = SH * 0.62;
          shapes += `<p:pic><p:nvPicPr><p:cNvPr id="5" name="Picture"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:srcRect/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${Math.round(x)}" y="${Math.round(y)}"/><a:ext cx="${Math.round(imgW)}" cy="${Math.round(ih)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
        }
      }
    }
    if (brand && s.layout !== "title" && s.layout !== "section") { // the foot: a gold hairline, a small portrait, "Simrah", the slide number
      const fy = SH - SH * 0.075, d = SH * 0.05;
      shapes += rect(30, m, fy - SH * 0.012, SW - 2 * m, 9000, "C9A24A") + face(31, m, fy, d);
      shapes += box(32, "Foot", m + d + 90000, fy, SW * 0.4, d, para(serifRun("Simrah", 1200, "0B7A8F") + (seal ? run(`  ·  ${BADGE_TEXT}`, 900, T.muted, false) : "")), "ctr");
      const bw = seal ? d * 1.5 : 0, by = fy + d / 2 - (bw * BADGE_RATIO) / 2;
      if (seal) shapes += sealPic(34, SW - m - bw, by, bw);
      shapes += box(33, "Number", SW - m - SW * 0.2 - (bw ? bw + 60000 : 0), fy, SW * 0.2, d, para(run(String(i + 1), 1100, T.muted, false), { algn: "r" }), "ctr");
    }
    const bg = `<p:bg><p:bgPr><a:solidFill><a:srgbClr val="${brand && s.layout === "section" ? "0B2A45" : hex(s.layout === "section" ? T.accent : T.bg)}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>`;
    const sp = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld>${bg}<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${shapes}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
    return [sp, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`];
  };
  const NSP = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const emptyTree = '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree>';
  const slides = deck.slides.map(slideXml);
  const fill = (c) => `<a:solidFill><a:schemeClr val="${c}"/></a:solidFill>`;
  const themeXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Simrah"><a:themeElements><a:clrScheme name="Simrah"><a:dk1><a:srgbClr val="${hex(T.text)}"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="${hex(T.title)}"/></a:dk2><a:lt2><a:srgbClr val="${hex(T.bg)}"/></a:lt2><a:accent1><a:srgbClr val="${hex(T.accent)}"/></a:accent1><a:accent2><a:srgbClr val="ED7D31"/></a:accent2><a:accent3><a:srgbClr val="A5A5A5"/></a:accent3><a:accent4><a:srgbClr val="FFC000"/></a:accent4><a:accent5><a:srgbClr val="5B9BD5"/></a:accent5><a:accent6><a:srgbClr val="70AD47"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="Simrah"><a:majorFont><a:latin typeface="${T.font}"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="${T.font}"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Simrah"><a:fillStyleLst>${fill("phClr")}${fill("phClr")}${fill("phClr")}</a:fillStyleLst><a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst>${fill("phClr")}${fill("phClr")}${fill("phClr")}</a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;
  const master = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldMaster ${NSP}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>${emptyTree}</p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`;
  const layout = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldLayout ${NSP} type="blank" preserve="1"><p:cSld name="Blank">${emptyTree}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
  const R = (items) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items}</Relationships>`;
  const T_ = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/";
  const pres = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation ${NSP} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join("")}</p:sldIdLst><p:sldSz cx="${SW}" cy="${SH}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`;
  const files = [
    ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>${slides.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join("")}</Types>`],
    ["_rels/.rels", R(`<Relationship Id="rId1" Type="${T_}officeDocument" Target="ppt/presentation.xml"/>`)],
    ["ppt/presentation.xml", pres],
    ["ppt/_rels/presentation.xml.rels", R(`<Relationship Id="rId1" Type="${T_}slideMaster" Target="slideMasters/slideMaster1.xml"/><Relationship Id="rId2" Type="${T_}theme" Target="theme/theme1.xml"/>${slides.map((_, i) => `<Relationship Id="rId${i + 3}" Type="${T_}slide" Target="slides/slide${i + 1}.xml"/>`).join("")}`)],
    ["ppt/slideMasters/slideMaster1.xml", master],
    ["ppt/slideMasters/_rels/slideMaster1.xml.rels", R(`<Relationship Id="rId1" Type="${T_}slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="${T_}theme" Target="../theme/theme1.xml"/>`)],
    ["ppt/slideLayouts/slideLayout1.xml", layout],
    ["ppt/slideLayouts/_rels/slideLayout1.xml.rels", R(`<Relationship Id="rId1" Type="${T_}slideMaster" Target="../slideMasters/slideMaster1.xml"/>`)],
    ["ppt/theme/theme1.xml", themeXml],
    ...slides.flatMap(([x, r], i) => [[`ppt/slides/slide${i + 1}.xml`, x], [`ppt/slides/_rels/slide${i + 1}.xml.rels`, r]]),
    ...media,
  ];
  return new Blob([zipFiles(files)], { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
}
