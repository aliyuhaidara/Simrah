// v2.50 PowerPoint (.pptx) built in the browser from Simrah's slide outline. No libraries: a .pptx is a zip of XML.
import { zip } from "./docx.js";
const x = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
const plain = (s) => String(s || "").replace(/\*\*|__|`/g, "").replace(/^\s*[-*•]\s+/, "").replace(/^\s*\d+[.)]\s+/, "").replace(/_([^_]+)_/g, "$1").trim();

/** Slides out of Simrah's outline: "Slide 3: Title", "## Title" or "---" start a slide; bullets, "Visual:" and "Speaker notes:" are kept in their places. */
export function parseSlides(md, fallbackTitle = "Presentation") {
  const slides = []; let cur = null, mode = "b";
  const start = (title) => { cur = { title: plain(title) || `Slide ${slides.length + 1}`, bullets: [], visual: "", notes: "" }; slides.push(cur); mode = "b"; };
  for (const raw of String(md || "").replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    if (!line || /^[-*_]{3,}$/.test(line)) { if (/^[-*_]{3,}$/.test(line) && cur && (cur.bullets.length || cur.notes)) cur = null; continue; }
    const sl = /^(?:#{1,4}\s*)?(?:\*\*)?\s*slide\s*(\d+)\s*[:.\-–—]?\s*(?:\*\*)?\s*(.*)$/i.exec(line);
    if (sl) { start(sl[2].replace(/\*\*$/, "")); continue; }
    const hd = /^#{1,3}\s+(.+)$/.exec(line);
    if (hd) { start(hd[1]); continue; }
    if (!cur) start(slides.length ? `Slide ${slides.length + 1}` : fallbackTitle);
    const lab = /^[-*•]?\s*(?:\*\*)?\s*(title|visual|suggested visual|speaker notes?|notes?|bullets?|talking points)\s*(?:\*\*)?\s*[:：]\s*(?:\*\*)?\s*(.*)$/i.exec(line);
    if (lab) {
      const k = lab[1].toLowerCase();
      if (k === "title") { if (!cur.bullets.length) cur.title = plain(lab[2]) || cur.title; mode = "b"; }
      else if (/visual/.test(k)) { cur.visual = plain(lab[2]); mode = "v"; }
      else if (/note/.test(k)) { cur.notes = plain(lab[2]); mode = "n"; }
      else { mode = "b"; if (lab[2]) cur.bullets.push(plain(lab[2])); }
      continue;
    }
    const t = plain(line);
    if (!t) continue;
    if (mode === "n") cur.notes += (cur.notes ? " " : "") + t; else if (mode === "v") cur.visual += (cur.visual ? " " : "") + t; else cur.bullets.push(t);
  }
  return slides.filter((s) => s.bullets.length || s.notes || s.visual || slides.length === 1);
}

const W = 12192000, H = 6858000;
const para = (t, { sz = 2400, b = false, color = "1F2937", bullet = false, i = false } = {}) => `<a:p><a:pPr${bullet ? ' marL="342900" indent="-342900"' : ""}>${bullet ? '<a:buFont typeface="Arial"/><a:buChar char="•"/>' : "<a:buNone/>"}</a:pPr><a:r><a:rPr lang="en-GB" sz="${sz}" b="${b ? 1 : 0}" i="${i ? 1 : 0}"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>${x(t)}</a:t></a:r></a:p>`;
const box = (id, name, [px, py, w, h], paras, fill) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${px}" y="${py}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fill ? `<a:solidFill><a:srgbClr val="${fill}"/></a:solidFill>` : "<a:noFill/>"}</p:spPr><p:txBody><a:bodyPr wrap="square" lIns="91440" rIns="91440" anchor="t"><a:normAutofit/></a:bodyPr><a:lstStyle/>${paras}</p:txBody></p:sp>`;

function slideXml(s, i, total, first) {
  const n = s.bullets.length, sz = n > 7 ? 1800 : n > 5 ? 2000 : 2400;
  const shapes = [];
  if (first && !s.bullets.length) {
    shapes.push(box(2, "Title", [900000, 2300000, W - 1800000, 1500000], para(s.title, { sz: 4400, b: true, color: "062A4A" })));
    if (s.notes || s.visual) shapes.push(box(3, "Subtitle", [900000, 3900000, W - 1800000, 900000], para(s.notes || s.visual, { sz: 2000, color: "475569" })));
  } else {
    shapes.push(box(2, "Title", [600000, 330000, W - 1200000, 900000], para(s.title, { sz: 3200, b: true, color: "062A4A" })));
    shapes.push(`<p:sp><p:nvSpPr><p:cNvPr id="9" name="Rule"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="690000" y="1230000"/><a:ext cx="1400000" cy="45720"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="0879B9"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>`);
    const bodyH = s.notes || s.visual ? 3900000 : 4900000;
    shapes.push(box(3, "Body", [600000, 1450000, s.visual ? 7000000 : W - 1200000, bodyH], s.bullets.map((b) => para(b, { sz, bullet: true })).join("") || para(" ", { sz })));
    if (s.visual) shapes.push(box(4, "Visual", [7900000, 1450000, 3700000, 2400000], para("Visual", { sz: 1400, b: true, color: "0879B9" }) + para(s.visual, { sz: 1600, color: "334155", i: true }), "EAF4FA"));
    if (s.notes) shapes.push(box(5, "Speaker notes", [600000, 5450000, W - 1200000, 900000], para("Speaker notes: " + s.notes, { sz: 1200, color: "64748B", i: true })));
  }
  shapes.push(box(6, "Number", [W - 1300000, H - 480000, 800000, 320000], para(`${i + 1} / ${total}`, { sz: 1100, color: "94A3B8" })));
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${shapes.join("")}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
}

export function buildPptx({ title = "Presentation", slides = [] } = {}) {
  const list = slides.length ? slides : [{ title, bullets: [], visual: "", notes: "" }];
  const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const rels = (items) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.map(([id, type, target]) => `<Relationship Id="${id}" Type="${type}" Target="${target}"/>`).join("")}</Relationships>`;
  const theme = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Simrah"><a:themeElements><a:clrScheme name="S"><a:dk1><a:srgbClr val="1F2937"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="062A4A"/></a:dk2><a:lt2><a:srgbClr val="EAF4FA"/></a:lt2><a:accent1><a:srgbClr val="0879B9"/></a:accent1><a:accent2><a:srgbClr val="0F9D6B"/></a:accent2><a:accent3><a:srgbClr val="F59E0B"/></a:accent3><a:accent4><a:srgbClr val="E11D48"/></a:accent4><a:accent5><a:srgbClr val="6366F1"/></a:accent5><a:accent6><a:srgbClr val="64748B"/></a:accent6><a:hlink><a:srgbClr val="0879B9"/></a:hlink><a:folHlink><a:srgbClr val="6366F1"/></a:folHlink></a:clrScheme><a:fontScheme name="S"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="S"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="28575"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
  const master = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldMaster ${NS}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`;
  const layout = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldLayout ${NS} type="blank" preserve="1"><p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
  const files = [
    ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>${list.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join("")}</Types>`],
    ["_rels/.rels", rels([["rId1", `${REL}/officeDocument`, "ppt/presentation.xml"]])],
    ["ppt/presentation.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${list.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`).join("")}</p:sldIdLst><p:sldSz cx="${W}" cy="${H}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`],
    ["ppt/_rels/presentation.xml.rels", rels([["rId1", `${REL}/slideMaster`, "slideMasters/slideMaster1.xml"], ...list.map((_, i) => [`rId${i + 2}`, `${REL}/slide`, `slides/slide${i + 1}.xml`]), [`rId${list.length + 2}`, `${REL}/theme`, "theme/theme1.xml"]])],
    ["ppt/slideMasters/slideMaster1.xml", master],
    ["ppt/slideMasters/_rels/slideMaster1.xml.rels", rels([["rId1", `${REL}/slideLayout`, "../slideLayouts/slideLayout1.xml"], ["rId2", `${REL}/theme`, "../theme/theme1.xml"]])],
    ["ppt/slideLayouts/slideLayout1.xml", layout],
    ["ppt/slideLayouts/_rels/slideLayout1.xml.rels", rels([["rId1", `${REL}/slideMaster`, "../slideMasters/slideMaster1.xml"]])],
    ["ppt/theme/theme1.xml", theme],
    ...list.flatMap((s, i) => [[`ppt/slides/slide${i + 1}.xml`, slideXml(s, i, list.length, i === 0)], [`ppt/slides/_rels/slide${i + 1}.xml.rels`, rels([["rId1", `${REL}/slideLayout`, "../slideLayouts/slideLayout1.xml"]])]]),
  ];
  return new Blob([zip(files)], { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
}
