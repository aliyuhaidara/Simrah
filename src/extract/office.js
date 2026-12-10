import { decodeXml, readZip } from "./zip.js";

/** Collects the text of runs (<w:t> / <a:t>) inside one paragraph, honouring tabs and line breaks. */
function runsText(xml, tag) {
  let out = "";
  const re = new RegExp(`<${tag}:t(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}:t>|<${tag}:tab\\s*/>|<${tag}:br\\s*/>`, "g");
  for (const m of xml.matchAll(re)) out += m[1] !== undefined ? decodeXml(m[1]) : m[0].includes("tab") ? "\t" : "\n";
  return out.replace(/[ \t]+/g, " ").trim();
}

export function extractDocx(buf) {
  const zip = readZip(buf);
  const xml = zip.text("word/document.xml");
  if (!xml) throw new Error("This Word file has no document body.");
  // Map style ids to names so localized heading styles ("Überschrift1") still count.
  const styles = zip.text("word/styles.xml") || "";
  const headingLevel = new Map();
  for (const m of styles.matchAll(/<w:style\b[^>]*w:styleId="([^"]+)"[\s\S]*?<w:name w:val="([^"]+)"/g)) {
    const name = m[2].toLowerCase();
    const lvl = /^heading\s*(\d)/.exec(name)?.[1] || (name === "title" ? "1" : name === "subtitle" ? "2" : null);
    if (lvl) headingLevel.set(m[1], Number(lvl));
  }
  const blocks = [];
  for (const m of xml.matchAll(/<w:p\b[\s\S]*?<\/w:p>/g)) {
    const p = m[0];
    const text = runsText(p, "w");
    if (!text) continue;
    const style = /<w:pStyle w:val="([^"]+)"/.exec(p)?.[1];
    const outline = /<w:outlineLvl w:val="(\d)"/.exec(p)?.[1];
    let level = style ? headingLevel.get(style) ?? (/^heading(\d)$/i.exec(style)?.[1] ? Number(/\d/.exec(style)[0]) : null) : null;
    if (!level && outline != null) level = Number(outline) + 1;
    if (level && text.length <= 160) blocks.push({ kind: "h", level: Math.min(level, 3), text });
    else blocks.push({ kind: "p", text: text.replace(/\n+/g, " ") });
  }
  return { blocks };
}

export function extractPptx(buf) {
  const zip = readZip(buf);
  const slideNames = zip.names
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => Number(/\d+/.exec(a.slice(11))[0]) - Number(/\d+/.exec(b.slice(11))[0]));
  if (!slideNames.length) throw new Error("This PowerPoint file has no slides.");
  const blocks = [];
  slideNames.forEach((name, i) => {
    const xml = zip.text(name) || "";
    let title = "";
    const body = [];
    for (const sp of xml.match(/<p:sp\b[\s\S]*?<\/p:sp>/g) || []) {
      const isTitle = /<p:ph[^>]*type="(title|ctrTitle)"/.test(sp);
      const paras = (sp.match(/<a:p\b[\s\S]*?<\/a:p>/g) || []).map((p) => runsText(p, "a")).filter(Boolean);
      if (isTitle && !title) title = paras.join(" ");
      else body.push(...paras);
    }
    // Tables on slides
    for (const tc of xml.match(/<a:tc\b[\s\S]*?<\/a:tc>/g) || []) {
      const t = (tc.match(/<a:p\b[\s\S]*?<\/a:p>/g) || []).map((p) => runsText(p, "a")).filter(Boolean).join(" ");
      if (t) body.push(t);
    }
    // Speaker notes often hold the lecturer's actual explanation.
    const rels = zip.text(name.replace("slides/", "slides/_rels/") + ".rels") || "";
    const notesTarget = /Target="\.\.\/notesSlides\/(notesSlide\d+\.xml)"/.exec(rels)?.[1];
    if (notesTarget) {
      const notes = zip.text("ppt/notesSlides/" + notesTarget) || "";
      for (const sp of notes.match(/<p:sp\b[\s\S]*?<\/p:sp>/g) || []) {
        if (/type="(sldImg|sldNum|hdr|ftr|dt)"/.test(sp)) continue;
        const t = (sp.match(/<a:p\b[\s\S]*?<\/a:p>/g) || []).map((p) => runsText(p, "a")).filter(Boolean).join(" ");
        if (t && !/^\d+$/.test(t)) body.push(t);
      }
    }
    if (!title && !body.length) return;
    blocks.push({ kind: "h", level: 2, text: title || `Slide ${i + 1}`, slide: i + 1 });
    for (const t of body) blocks.push({ kind: "p", text: /[.!?:;]$/.test(t) ? t : t + ".", slide: i + 1 });
  });
  return { blocks };
}
