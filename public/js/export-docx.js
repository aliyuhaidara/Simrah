// v1.14 The Simrah Word document (.docx): the same design as the PDF, with real headings, lists and tables, so it
// opens and edits cleanly in Word, Google Docs, WPS and LibreOffice. Written by hand as a small zip; no library.
// renderDocx() takes everything it needs as arguments, so it also runs under Node for the tests.

import { BADGE, CAPTION, LOGO, SITE, slogan } from "./poweredBy.js";
const PAPER = { a4: [11906, 16838], a5: [8391, 11906], letter: [12240, 15840] }; // twentieths of a point
const EMU = 12700; // per point

/* ---------- zip (stored, no compression needed for a few hundred KB) ---------- */
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
const crc32 = (d) => { let c = 0xffffffff; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function zip(files) {
  const enc = new TextEncoder();
  const parts = [], central = [];
  let offset = 0;
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = typeof f.data === "string" ? enc.encode(f.data) : f.data;
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true); local.setUint16(8, 0, true);
    local.setUint16(10, time, true); local.setUint16(12, date, true); local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true); local.setUint32(22, data.length, true); local.setUint16(26, name.length, true); local.setUint16(28, 0, true);
    parts.push(new Uint8Array(local.buffer), name, data);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true); cen.setUint16(10, 0, true);
    cen.setUint16(12, time, true); cen.setUint16(14, date, true); cen.setUint32(16, crc, true); cen.setUint32(20, data.length, true); cen.setUint32(24, data.length, true);
    cen.setUint16(28, name.length, true); cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cenSize = central.reduce((a, b) => a + b.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cenSize, true); end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
  let at = 0;
  for (const p of all) { out.set(p, at); at += p.length; }
  return out;
}

/* ---------- XML pieces ---------- */
const esc = (s) => String(s ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const hx = (c) => String(c).replace("#", "").toUpperCase();
const RTL = /[֐-ࣿיִ-ﻼ]/g;
const isRtl = (text) => (text.match(RTL) || []).length > text.replace(/\s/g, "").length / 2;
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

export function renderDocx(meta, assets) {
  const t = meta.theme;
  let [PW, PH] = PAPER[meta.paper] || PAPER.a4;
  if (meta.orientation === "landscape") [PW, PH] = [PH, PW];
  const margin = 1080; // 0.75 inch
  const half = meta.size === "large" ? 26 : meta.size === "compact" ? 20 : 22; // body size in half-points
  const rels = { doc: [], h1: [], h2: [], f1: [] };
  const media = [];
  let picId = 1;
  const rel = (part, type, target, external = false) => {
    const id = `rId${part}${rels[part].length + 1}`;
    rels[part].push(`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${esc(target)}"${external ? ' TargetMode="External"' : ""}/>`);
    return id;
  };
  const imageRel = (part, key) => {
    const im = assets.images?.[key];
    if (!im) return null;
    const name = `${key}.${im.ext}`;
    if (!media.some((m) => m.name === name)) media.push({ name, data: im.data });
    return rel(part, "image", `media/${name}`);
  };
  const pic = (part, key, pt, round = false) => {
    const id = imageRel(part, key);
    if (!id) return "";
    const im = assets.images[key];
    const cx = Math.round(pt * EMU), cy = Math.round(((pt * im.h) / im.w) * EMU), n = picId++;
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="${key} ${n}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="${key}.${im.ext}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="${round ? "ellipse" : "rect"}"><a:avLst/></a:prstGeom>${round ? `<a:ln w="19050"><a:solidFill><a:srgbClr val="${hx(t.accent)}"/></a:solidFill></a:ln>` : ""}</pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  };
  const run = (text, rpr = "") => `<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ""}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
  const color = (c) => `<w:color w:val="${hx(c)}"/>`;
  const sz = (hp) => `<w:sz w:val="${hp}"/><w:szCs w:val="${hp}"/>`;

  function runs(list, extra = "", rtl = false) {
    return (list || []).map((r) => {
      if (r.br) return "<w:r><w:br/></w:r>";
      let rpr = extra;
      if (r.b) rpr += "<w:b/><w:bCs/>";
      if (r.i) rpr += "<w:i/><w:iCs/>";
      if (r.s) rpr += "<w:strike/>";
      if (r.code) rpr += `<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>${color(t.dark)}<w:shd w:val="clear" w:color="auto" w:fill="F3F5F8"/>`;
      if (r.mark) rpr += '<w:highlight w:val="yellow"/>';
      if (rtl) rpr += "<w:rtl/>";
      if (r.href) {
        const id = rel("doc", "hyperlink", r.href, true);
        return `<w:hyperlink r:id="${id}">${run(r.text, `${rpr}${color(t.main)}<w:u w:val="single"/>`)}</w:hyperlink>`;
      }
      return run(r.text, rpr);
    }).join("");
  }
  const plain = (list) => (list || []).map((r) => (r.br ? "\n" : r.text)).join("");
  const para = (ppr, content) => `<w:p>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ""}${content}</w:p>`;

  /* --- numbering: one bulleted list style, and a fresh numbered list each time numbering starts at 1 --- */
  const nums = [];
  let currentNum = null;
  const numFor = (b) => {
    if (!b.ordered) return 1;
    if (b.depth === 0 && (b.n === 1 || currentNum == null)) { nums.push(nums.length + 2); currentNum = nums[nums.length - 1]; }
    return currentNum ?? 2;
  };

  /* --- body --- */
  const body = [];
  const by = [meta.learner ? `Prepared for ${meta.learner}` : "", meta.date, meta.subtitle || ""].filter(Boolean).join(" · ");
  body.push(para('<w:pStyle w:val="Title"/>', run(meta.title || "Notes")));
  if (by) body.push(para('<w:pStyle w:val="Byline"/>', run(by)));
  body.push(para(`<w:pBdr><w:bottom w:val="single" w:sz="18" w:space="1" w:color="${hx(t.main)}"/></w:pBdr><w:spacing w:after="240"/>`, ""));
  for (const b of meta.blocks) {
    const rtl = b.runs ? isRtl(plain(b.runs)) : false;
    const bidi = rtl ? "<w:bidi/>" : "";
    if (b.t === "h") body.push(para(`<w:pStyle w:val="Heading${b.level === 2 ? 1 : b.level === 3 ? 2 : 3}"/>${bidi}`, runs(b.runs, "", rtl)));
    else if (b.t === "who") body.push(para('<w:pStyle w:val="Speaker"/>', run(b.name.toUpperCase(), b.name === "You" ? color("6B7280") : "")));
    else if (b.t === "p") {
      const style = b.tone === "quote" ? "Quote" : b.tone === "you" ? "YouSaid" : "Normal";
      const ind = b.indent ? `<w:ind w:left="${b.indent * 360}"/>` : "";
      body.push(para(`<w:pStyle w:val="${style}"/>${bidi}${ind}`, runs(b.runs, "", rtl)));
    } else if (b.t === "li") {
      body.push(para(`<w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="${Math.min(b.depth, 3)}"/><w:numId w:val="${numFor(b)}"/></w:numPr>${bidi}`, runs(b.runs, "", rtl)));
    } else if (b.t === "code") {
      const lines = String(b.text).split("\n");
      lines.forEach((ln) => body.push(para('<w:pStyle w:val="Code"/>', run(ln || " "))));
      body.push(para('<w:spacing w:after="60"/>', ""));
    } else if (b.t === "hr") body.push(para(`<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="D7DDE4"/></w:pBdr>`, ""));
    else if (b.t === "photo") body.push(para('<w:spacing w:after="120"/>', pic("doc", b.key, b.w || 96)));
    else if (b.t === "table") {
      const n = Math.max(...b.rows.map((r) => r.cells.length));
      const grid = Array(n).fill(`<w:gridCol w:w="${Math.floor((PW - margin * 2) / n)}"/>`).join("");
      const rows = b.rows.map((r) => `<w:tr>${r.head ? "<w:trPr><w:tblHeader/></w:trPr>" : ""}${Array.from({ length: n }, (_, i) =>
        `<w:tc><w:tcPr>${r.head ? `<w:shd w:val="clear" w:color="auto" w:fill="${hx(t.soft)}"/>` : ""}</w:tcPr>${para('<w:spacing w:after="0"/>', runs(r.cells[i] || [], r.head ? `<w:b/>${color(t.dark)}` : ""))}</w:tc>`).join("")}</w:tr>`).join("");
      body.push(`<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="D7DDE4"/>`).join("")}</w:tblBorders><w:tblCellMar><w:top w:w="70" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${rows}</w:tbl>`);
      body.push(para('<w:spacing w:after="120"/>', ""));
    }
    if (b.t !== "li") currentNum = b.t === "p" && b.indent ? currentNum : null;
  }
  if (meta.notes) {
    body.push(para('<w:pStyle w:val="Heading1"/><w:pageBreakBefore w:val="0"/>', run("My notes")));
    for (let i = 0; i < 14; i++) body.push(para(`<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="D7DDE4"/></w:pBdr><w:spacing w:before="200" w:after="0"/>`, ""));
  }

  /* --- header on the first page: the Simrah band; on later pages a slim line --- */
  const words = /^(.*)\s+(\S+)$/.exec(meta.app) || [null, "", meta.app];
  const noBorders = `<w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map((s) => `<w:${s} w:val="nil"/>`).join("")}</w:tblBorders>`;
  const contentW = PW - margin * 2;
  const band = `<w:tbl><w:tblPr><w:tblW w:w="${contentW}" w:type="dxa"/><w:tblInd w:w="0" w:type="dxa"/>${noBorders}<w:shd w:val="clear" w:color="auto" w:fill="${hx(t.dark)}"/><w:tblCellMar><w:top w:w="160" w:type="dxa"/><w:left w:w="200" w:type="dxa"/><w:bottom w:w="160" w:type="dxa"/><w:right w:w="200" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="${Math.round(contentW * 0.6)}"/><w:gridCol w:w="${contentW - Math.round(contentW * 0.6)}"/></w:tblGrid><w:tr>`
    + `<w:tc><w:tcPr><w:tcW w:w="${Math.round(contentW * 0.6)}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="${hx(t.dark)}"/><w:vAlign w:val="center"/></w:tcPr>`
    + para('<w:spacing w:after="0"/>', `${meta.brand === false ? "" : pic("h1", "logo", 34)}${meta.brand === false ? "" : run("  ")}${meta.brand === false ? "" : words[1] ? run(words[1] + " ", `${color("CFE3F2")}${sz(18)}`) : ""}${meta.brand === false ? run(meta.title || "", `<w:b/>${color("FFFFFF")}${sz(28)}`) : run(words[2], `<w:b/>${color("FFFFFF")}${sz(36)}`)}`)
    + `</w:tc><w:tc><w:tcPr><w:tcW w:w="${contentW - Math.round(contentW * 0.6)}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="${hx(t.dark)}"/><w:vAlign w:val="center"/></w:tcPr>`
    + para('<w:jc w:val="right"/><w:spacing w:after="0"/>', `${meta.kind ? run(String(meta.kind).toUpperCase(), `<w:b/>${color(t.accent)}${sz(16)}`) + "<w:r><w:br/></w:r>" : ""}${run(meta.date, `${color("CFE3F2")}${sz(17)}`)}${meta.brand === false ? "" : run("  ")}${meta.brand === false ? "" : pic("h1", "face", 32, true)}`)
    + `</w:tc></w:tr></w:tbl>`
    + para(`<w:pBdr><w:top w:val="single" w:sz="24" w:space="0" w:color="${hx(t.main)}"/></w:pBdr><w:spacing w:after="0"/>`, "");
  const header1 = `${XML}<w:hdr ${NS}>${band}</w:hdr>`;
  const header2 = `${XML}<w:hdr ${NS}>${para(`<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="4" w:color="D7DDE4"/></w:pBdr><w:tabs><w:tab w:val="right" w:pos="${contentW}"/></w:tabs><w:spacing w:after="0"/>`,
    `${run(meta.app, `<w:b/>${color(t.main)}${sz(17)}`)}<w:r><w:tab/></w:r>${run((meta.title || "").slice(0, 80), `${color("6B7280")}${sz(17)}`)}`)}</w:hdr>`;
  const field = (code) => `<w:r><w:rPr>${color("6B7280")}${sz(16)}</w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr>${color("6B7280")}${sz(16)}</w:rPr><w:instrText xml:space="preserve"> ${code} </w:instrText></w:r><w:r><w:rPr>${color("6B7280")}${sz(16)}</w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr>${color("6B7280")}${sz(16)}</w:rPr><w:t>1</w:t></w:r><w:r><w:rPr>${color("6B7280")}${sz(16)}</w:rPr><w:fldChar w:fldCharType="end"/></w:r>`;
  const footer1 = `${XML}<w:ftr ${NS}>${para(`<w:pBdr><w:top w:val="single" w:sz="4" w:space="4" w:color="D7DDE4"/></w:pBdr><w:spacing w:after="0"/>`, "")}`
    + `<w:tbl><w:tblPr><w:tblW w:w="${contentW}" w:type="dxa"/>${noBorders}<w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="900"/><w:gridCol w:w="1900"/><w:gridCol w:w="${contentW - 900 - 1900 - 1500}"/><w:gridCol w:w="1500"/></w:tblGrid><w:tr>`
    + `<w:tc><w:tcPr><w:tcW w:w="900" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${meta.brand === false ? para('<w:spacing w:after="0"/>', "") : para('<w:spacing w:after="0"/>', pic("f1", "badge", 38))}</w:tc>`
    + `<w:tc><w:tcPr><w:tcW w:w="1900" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${para('<w:spacing w:after="0"/>', meta.brand === false ? "" : pic("f1", "company", 88))}</w:tc>`
    + `<w:tc><w:tcPr><w:tcW w:w="${contentW - 900 - 1900 - 1500}" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${meta.brand === false ? "" : para('<w:spacing w:after="0"/>', run(`Made with ${meta.app}  ·  ${CAPTION}`, `<w:b/>${color(t.dark)}${sz(16)}`))}${meta.brand === false ? "" : para('<w:spacing w:after="0"/>', run(slogan(), `<w:i/>${color("6B7280")}${sz(15)}`) + "<w:r><w:br/></w:r>" + run([meta.site, SITE].filter(Boolean).join("  ·  "), `${color("6B7280")}${sz(15)}`))}</w:tc>`
    + `<w:tc><w:tcPr><w:tcW w:w="1500" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${para('<w:jc w:val="right"/><w:spacing w:after="0"/>', `${run("Page ", `${color("6B7280")}${sz(16)}`)}${field("PAGE")}${run(" of ", `${color("6B7280")}${sz(16)}`)}${field("NUMPAGES")}`)}</w:tc>`
    + `</w:tr></w:tbl></w:ftr>`;

  const h1 = rel("doc", "header", "header1.xml"), h2 = rel("doc", "header", "header2.xml"), f1 = rel("doc", "footer", "footer1.xml");
  rel("doc", "styles", "styles.xml");
  rel("doc", "numbering", "numbering.xml");
  rel("doc", "settings", "settings.xml");
  const lineSpacing = meta.layout === "airy" ? 360 : meta.layout === "compact" ? 240 : 288;
  const pageBorder = meta.frame === "line" ? `<w:pgBorders w:offsetFrom="page">${["top", "left", "bottom", "right"].map((x) => `<w:${x} w:val="single" w:sz="6" w:space="18" w:color="${hx(t.main)}"/>`).join("")}</w:pgBorders>` : "";
  const sect = `<w:sectPr>${pageBorder}<w:headerReference w:type="default" r:id="${h2}"/><w:headerReference w:type="first" r:id="${h1}"/><w:footerReference w:type="default" r:id="${f1}"/><w:footerReference w:type="first" r:id="${f1}"/><w:pgSz w:w="${PW}" w:h="${PH}"/><w:pgMar w:top="${margin + 200}" w:right="${margin}" w:bottom="${margin + 300}" w:left="${margin}" w:header="${Math.round(margin / 2)}" w:footer="${Math.round(margin / 2)}" w:gutter="0"/><w:titlePg/></w:sectPr>`;
  // The first page's band is taller, so the title starts lower there.
  const document = `${XML}<w:document ${NS}><w:body>${para('<w:spacing w:before="360" w:after="0"/>', "")}${body.join("")}${sect}</w:body></w:document>`;

  const font = `<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Arial"/>`;
  const style = (id, name, ppr, rpr, extra = "") => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>${extra}<w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
  const styles = `${XML}<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr>${font}${sz(half)}${color("1F2937")}<w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="${meta.layout === "compact" ? 70 : meta.layout === "airy" ? 220 : 120}" w:line="${lineSpacing}" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>`
    + `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>`
    + style("Title", "Title", '<w:spacing w:after="60" w:line="240" w:lineRule="auto"/>', `<w:b/>${color(t.dark)}${sz(half + 22)}`)
    + style("Byline", "Byline", '<w:spacing w:after="80"/>', `${color("6B7280")}${sz(half - 3)}`)
    + style("Heading1", "heading 1", '<w:keepNext/><w:spacing w:before="280" w:after="100"/><w:outlineLvl w:val="0"/>', `<w:b/>${color(t.main)}${sz(half + 9)}`)
    + style("Heading2", "heading 2", '<w:keepNext/><w:spacing w:before="220" w:after="80"/><w:outlineLvl w:val="1"/>', `<w:b/>${color(t.dark)}${sz(half + 5)}`)
    + style("Heading3", "heading 3", '<w:keepNext/><w:spacing w:before="160" w:after="60"/><w:outlineLvl w:val="2"/>', `<w:b/>${color(t.dark)}${sz(half + 1)}`)
    + style("Quote", "Quote", `<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="${hx(t.main)}"/></w:pBdr><w:ind w:left="240"/>`, `<w:i/>${color("4B5563")}`)
    + style("YouSaid", "You said", `<w:shd w:val="clear" w:color="auto" w:fill="${hx(t.soft)}"/><w:ind w:left="120" w:right="120"/><w:spacing w:after="160"/>`, color(t.dark))
    + style("Speaker", "Speaker", '<w:keepNext/><w:spacing w:before="200" w:after="40"/>', `<w:b/>${color(t.main)}${sz(half - 4)}`)
    + style("Code", "Code", '<w:shd w:val="clear" w:color="auto" w:fill="F3F5F8"/><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:left="120" w:right="120"/>', `<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>${sz(half - 2)}${color(t.dark)}`)
    + style("ListParagraph", "List Paragraph", '<w:spacing w:after="60"/><w:contextualSpacing/>', "")
    + `</w:styles>`;

  const lvl = (i, fmt, text, ind) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${ind}" w:hanging="300"/></w:pPr><w:rPr>${fmt === "bullet" ? "" : "<w:b/>"}${color(t.main)}</w:rPr></w:lvl>`;
  const numbering = `${XML}<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">`
    + `<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${["•", "–", "▪", "•"].map((c, i) => lvl(i, "bullet", c, 420 + i * 360)).join("")}</w:abstractNum>`
    + `<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${["%1.", "%2.", "%3.", "%4."].map((c, i) => lvl(i, i % 2 ? "lowerLetter" : "decimal", c, 420 + i * 360)).join("")}</w:abstractNum>`
    + `<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>`
    + nums.map((id) => `<w:num w:numId="${id}"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`).join("")
    + `</w:numbering>`;
  const settings = `${XML}<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:updateFields w:val="false"/><w:defaultTabStop w:val="720"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`;

  const relsXml = (list) => `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.join("")}</Relationships>`;
  const nowIso = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const core = `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(meta.title)}</dc:title><dc:subject>${esc(meta.kind || "")}</dc:subject><dc:creator>${esc(meta.learner || meta.app)}</dc:creator><cp:lastModifiedBy>${esc(meta.app)}</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:modified></cp:coreProperties>`;
  const app = `${XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>${esc(meta.app)} by Haidar IT Solutions</Application></Properties>`;
  const types = `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="jpg" ContentType="image/jpeg"/>`
    + `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/header2.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`;

  return zip([
    { name: "[Content_Types].xml", data: types },
    { name: "_rels/.rels", data: relsXml(['<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>', '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>', '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>']) },
    { name: "docProps/core.xml", data: core },
    { name: "docProps/app.xml", data: app },
    { name: "word/document.xml", data: document },
    { name: "word/styles.xml", data: styles },
    { name: "word/numbering.xml", data: numbering },
    { name: "word/settings.xml", data: settings },
    { name: "word/header1.xml", data: header1 },
    { name: "word/header2.xml", data: header2 },
    { name: "word/footer1.xml", data: footer1 },
    { name: "word/_rels/document.xml.rels", data: relsXml(rels.doc) },
    { name: "word/_rels/header1.xml.rels", data: relsXml(rels.h1) },
    { name: "word/_rels/header2.xml.rels", data: relsXml(rels.h2) },
    { name: "word/_rels/footer1.xml.rels", data: relsXml(rels.f1) },
    ...media.map((m) => ({ name: `word/media/${m.name}`, data: m.data })),
  ]);
}

/* ---------- in the browser ---------- */
async function pngOf(src, px) {
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = px;
    c.height = Math.round((px * (img.naturalHeight || px)) / (img.naturalWidth || px));
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((ok) => c.toBlob(ok, "image/png"));
    return { ext: "png", w: c.width, h: c.height, data: new Uint8Array(await blob.arrayBuffer()) };
  } catch { return null; }
}

export async function build(meta) {
  const [logo, face, badge, company] = await Promise.all([pngOf("/brand/mark.svg?v=4", 160), pngOf("/brand/companion-256.jpg?v=6", 160), pngOf(BADGE.png, 200), pngOf(LOGO.tab, 500)]);
  // v1.64 pictures in the document ({t:"photo", src}): fetched here, placed by the block's key.
  const images = { logo, face, badge, company };
  const blocks = await Promise.all((meta.blocks || []).map(async (b, i) => {
    if (b.t !== "photo") return b;
    const im = await pngOf(b.src, b.px || 320);
    if (!im) return null;
    images[`photo${i}`] = im;
    return { ...b, key: `photo${i}` };
  }));
  const bytes = renderDocx({ ...meta, blocks: blocks.filter(Boolean) }, { images });
  return new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}
