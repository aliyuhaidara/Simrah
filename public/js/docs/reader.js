// v2.34 Simrah Docs: opens any document on the phone and turns it into pages (pictures) plus its text, so every
// tool (PDF, Word, Excel, images, sign, merge, split, Simrah) works the same way whatever came in.
// PDF (with its text layer), Word, PowerPoint, Excel, OpenDocument (odt/ods/odp), EPUB, HTML, RTF, Markdown, text,
// CSV/TSV, JSON, XML, pictures (JPG, PNG, WebP, GIF, BMP, AVIF, HEIC where the phone can open it), and a rough text
// rescue for old binary Office files (.doc, .xls, .ppt).
import { decode, toCanvas, typeset } from "./imaging.js";

export const ANY_ACCEPT = ".pdf,.doc,.docx,.dot,.dotx,.odt,.rtf,.txt,.md,.markdown,.ppt,.pptx,.odp,.xls,.xlsx,.ods,.csv,.tsv,.json,.xml,.html,.htm,.epub,.jpg,.jpeg,.png,.webp,.gif,.bmp,.avif,.heic,.heif,.tif,.tiff,image/*,application/pdf,text/*";

/* ---- zip ---- */
export async function readZip(buf) {
  if (typeof DecompressionStream !== "function") throw new Error("This browser can't open Office files. Update it and try again.");
  const v = new DataView(buf), u8 = new Uint8Array(buf); let e = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error("This file is damaged or isn't the type its name says.");
  const n = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true); const dec = new TextDecoder(), entries = new Map();
  for (let k = 0; k < n; k++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true), usize = v.getUint32(p + 24, true);
    entries.set(dec.decode(u8.subarray(p + 46, p + 46 + nl)), { method, csize, lo, usize }); p += 46 + nl + xl + cl;
  }
  const get = async (name) => {
    const en = entries.get(name); if (!en) return null;
    const ls = en.lo + 30 + v.getUint16(en.lo + 26, true) + v.getUint16(en.lo + 28, true), raw = u8.subarray(ls, ls + en.csize);
    return en.method === 0 ? raw : new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
  };
  const text = async (name) => { const b = await get(name); return b ? new TextDecoder().decode(b) : ""; };
  return { names: [...entries.keys()], get, text, size: (name) => entries.get(name)?.usize ?? 0 };
}
const xmlDoc = (s, type = "application/xml") => new DOMParser().parseFromString(s, type);
const byLocal = (root, name) => [...root.getElementsByTagName("*")].filter((n) => n.localName === name);
const cellRow = (cells) => "| " + cells.map((c) => String(c).replace(/\|/g, "/").replace(/\s+/g, " ").trim()).join(" | ") + " |";
const mdTable = (rows) => { if (!rows.length) return ""; const cols = Math.max(...rows.map((r) => r.length)); const fill = (r) => Array.from({ length: cols }, (_, i) => r[i] ?? ""); return [cellRow(fill(rows[0])), cellRow(Array(cols).fill("---")), ...rows.slice(1).map((r) => cellRow(fill(r)))].join("\n"); };

/* ---- formats → Markdown text ---- */
/** v2.42.6 Word via mammoth.js (headings, nested lists, tables, footnotes, text boxes); the app's own reader if it can't load. */
async function wordMd(buf) {
  try {
    const { wordToHtml } = await import("./word.js");
    const { html } = await wordToHtml(buf.slice(0), { images: false });
    const md = htmlMd(xmlDoc(`<!doctype html><html><body>${html}</body></html>`, "text/html").body).trim();
    if (md.replace(/\s/g, "").length >= 20) return md;
  } catch { /* fall back */ }
  return docxMd(buf);
}
async function docxMd(buf) {
  const z = await readZip(buf), W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const xml = xmlDoc(await z.text("word/document.xml")); const body = xml.getElementsByTagNameNS(W, "body")[0]; if (!body) throw new Error("This Word file has no text.");
  const pt = (p) => [...p.getElementsByTagNameNS(W, "*")].map((x) => (x.localName === "t" ? x.textContent : x.localName === "tab" ? "\t" : x.localName === "br" ? "\n" : "")).join("");
  const out = [];
  for (const node of body.children) {
    if (node.localName === "tbl") { out.push(mdTable([...node.getElementsByTagNameNS(W, "tr")].map((tr) => [...tr.getElementsByTagNameNS(W, "tc")].map((tc) => [...tc.getElementsByTagNameNS(W, "p")].map(pt).join(" ")))), ""); continue; }
    if (node.localName !== "p") continue;
    const t = pt(node).trim(); if (!t) { out.push(""); continue; }
    const st = node.getElementsByTagNameNS(W, "pStyle")[0]?.getAttributeNS(W, "val") || "";
    const lvl = /title|heading ?1$/i.test(st) ? 1 : /heading ?2$/i.test(st) ? 2 : /heading ?[3-6]$/i.test(st) ? 3 : 0;
    const list = node.getElementsByTagNameNS(W, "numPr").length;
    out.push(lvl ? `${"#".repeat(lvl)} ${t}` : list ? `- ${t}` : t);
  }
  return out.join("\n");
}
async function pptxMd(buf) {
  const z = await readZip(buf), slides = z.names.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => Number(/(\d+)\.xml/.exec(a)[1]) - Number(/(\d+)\.xml/.exec(b)[1]));
  const out = [];
  for (const [i, name] of slides.entries()) {
    const d = xmlDoc(await z.text(name)); const paras = byLocal(d, "p").map((p) => byLocal(p, "t").map((t) => t.textContent).join("")).filter((t) => t.trim());
    out.push(`## Slide ${i + 1}${paras[0] ? `: ${paras[0]}` : ""}`, ...paras.slice(1).map((t) => `- ${t}`), "");
    const notes = await z.text(name.replace("slides/slide", "notesSlides/notesSlide"));
    if (notes) { const nt = byLocal(xmlDoc(notes), "t").map((t) => t.textContent).join(" ").replace(/\s+/g, " ").trim(); if (nt.length > 3 && !/^\d+$/.test(nt)) out.push(`Notes: ${nt}`, ""); }
  }
  return out.join("\n");
}
async function xlsxSheets(buf) {
  const z = await readZip(buf);
  const shared = byLocal(xmlDoc(await z.text("xl/sharedStrings.xml") || "<sst/>"), "si").map((si) => byLocal(si, "t").map((t) => t.textContent).join(""));
  const wb = xmlDoc(await z.text("xl/workbook.xml")), rels = xmlDoc(await z.text("xl/_rels/workbook.xml.rels") || "<Relationships/>");
  const target = new Map(byLocal(rels, "Relationship").map((r) => [r.getAttribute("Id"), r.getAttribute("Target")]));
  const sheets = [];
  for (const s of byLocal(wb, "sheet").slice(0, 20)) {
    const rid = s.getAttribute("r:id") || [...s.attributes].find((a) => a.localName === "id")?.value;
    let path = target.get(rid) || ""; path = path.startsWith("/") ? path.slice(1) : "xl/" + path.replace(/^\.\//, "");
    const d = xmlDoc(await z.text(path) || "<worksheet/>"); const rows = [];
    for (const r of byLocal(d, "row").slice(0, 2000)) {
      const row = [];
      for (const c of byLocal(r, "c")) {
        const ref = c.getAttribute("r") || ""; let idx = 0; for (const ch of ref.replace(/\d+/g, "")) idx = idx * 26 + ch.charCodeAt(0) - 64; idx = Math.max(0, idx - 1);
        const t = c.getAttribute("t"), v = byLocal(c, "v")[0]?.textContent ?? "";
        row[idx] = t === "s" ? shared[Number(v)] ?? "" : t === "inlineStr" ? byLocal(c, "t").map((x) => x.textContent).join("") : t === "b" ? (v === "1" ? "TRUE" : "FALSE") : v;
      }
      if (row.some((x) => String(x ?? "").trim())) rows.push(Array.from(row, (x) => x ?? ""));
    }
    sheets.push({ name: s.getAttribute("name") || `Sheet ${sheets.length + 1}`, rows });
  }
  return sheets;
}
const sheetsMd = (sheets) => sheets.map((s) => `## ${s.name}\n\n${mdTable(s.rows.slice(0, 300).map((r) => r.slice(0, 20)))}`).join("\n\n");
export async function odfMd(buf) {
  const z = await readZip(buf), d = xmlDoc(await z.text("content.xml")); const out = [];
  const walk = (n) => {
    for (const c of n.children) {
      if (c.localName === "h") out.push(`${"#".repeat(Math.min(3, Number(c.getAttribute("text:outline-level")) || 1))} ${c.textContent.trim()}`);
      else if (c.localName === "p") out.push(c.textContent.trim());
      else if (c.localName === "table") { out.push(mdTable(byLocal(c, "table-row").slice(0, 500).map((r) => byLocal(r, "table-cell").map((cell) => cell.textContent.trim())).filter((r) => r.some(Boolean))), ""); }
      else if (c.localName === "page") { out.push(`## ${c.getAttribute("draw:name") || "Slide"}`); walk(c); }
      else walk(c);
    }
  };
  walk(d.documentElement); return out.join("\n").replace(/\n{3,}/g, "\n\n");
}
export function htmlMd(root) {
  const out = [];
  const walk = (n) => {
    for (const c of n.children) {
      const t = c.localName;
      if (["script", "style", "noscript", "nav", "svg", "head"].includes(t)) continue;
      if (/^h[1-6]$/.test(t)) out.push(`${"#".repeat(Math.min(3, Number(t[1])))} ${c.textContent.trim()}`);
      else if (t === "p" || t === "blockquote" || t === "pre") out.push(c.textContent.trim(), "");
      else if (t === "li") out.push(`- ${c.textContent.trim()}`);
      else if (t === "table") out.push(mdTable([...c.querySelectorAll("tr")].map((r) => [...r.children].map((x) => x.textContent.trim()))), "");
      else if (t === "br") out.push("");
      else if (c.children.length) walk(c); else if (c.textContent.trim()) out.push(c.textContent.trim());
    }
  };
  walk(root); return out.join("\n").replace(/\n{3,}/g, "\n\n");
}
export async function epubMd(buf) {
  const z = await readZip(buf); const container = xmlDoc(await z.text("META-INF/container.xml"));
  const opfPath = byLocal(container, "rootfile")[0]?.getAttribute("full-path"); if (!opfPath) throw new Error("This e-book has no contents list.");
  const base = opfPath.includes("/") ? opfPath.slice(0, opfPath.lastIndexOf("/") + 1) : "", opf = xmlDoc(await z.text(opfPath));
  const items = new Map(byLocal(opf, "item").map((i) => [i.getAttribute("id"), i.getAttribute("href")]));
  const title = byLocal(opf, "title")[0]?.textContent || ""; const parts = [];
  for (const ref of byLocal(opf, "itemref").slice(0, 400)) {
    const href = items.get(ref.getAttribute("idref")); if (!href) continue;
    const html = await z.text(base + decodeURIComponent(href)); if (!html) continue;
    const d = xmlDoc(html, "text/html"); parts.push(htmlMd(d.body || d.documentElement));
  }
  return { text: parts.join("\n\n"), title };
}
/** Old binary Office files: pulls out the readable text runs (UTF-16 and plain), good enough to read and convert. */
export function rescueText(buf) {
  const u8 = new Uint8Array(buf), runs = []; let cur = "";
  for (let i = 0; i + 1 < u8.length; i += 2) { const c = u8[i] | (u8[i + 1] << 8); if ((c >= 32 && c < 0xd800 && c !== 0xfffd) || c === 10 || c === 13 || c === 9) cur += String.fromCharCode(c); else { if (cur.trim().length >= 4 && /[a-z]{3}/i.test(cur)) runs.push(cur); cur = ""; } }
  if (cur.trim().length >= 4) runs.push(cur);
  let text = runs.join("\n");
  if (text.replace(/\s/g, "").length < 100) { const a = new TextDecoder("latin1").decode(u8).match(/[\x20-\x7e\r\n\t]{6,}/g) || []; text = a.filter((s) => /[a-z]{3,}\s+[a-z]{2,}/i.test(s)).join("\n"); }
  return text.replace(/\r/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

/* ---- PDF ---- */
let pdfLib;
export async function pdfjs() { if (!pdfLib) { pdfLib = await import("/vendor/business/pdfjs.mjs"); pdfLib.GlobalWorkerOptions.workerSrc = "/vendor/business/pdf.worker.mjs"; } return pdfLib; }
async function openPdf(buf, onPage, { maxPages = 300, long = 1650 } = {}) {
  const lib = await pdfjs();
  let pdf;
  try { pdf = await lib.getDocument({ data: buf, useSystemFonts: true, isEvalSupported: false }).promise; }
  catch (e) { throw new Error(/password/i.test(e?.message || e?.name || "") ? "This PDF is locked with a password. Open it in the app that made it, remove the password, then try again." : "This PDF is damaged and couldn't be opened."); }
  const n = Math.min(pdf.numPages, maxPages), title = (await pdf.getMetadata().catch(() => null))?.info?.Title || "";
  for (let i = 1; i <= n; i++) {
    const page = await pdf.getPage(i), base = page.getViewport({ scale: 1 }), scale = long / Math.max(base.width, base.height), vp = page.getViewport({ scale });
    const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: x, viewport: vp }).promise;
    const tc = await page.getTextContent(), words = []; let text = "";
    for (const it of tc.items) {
      if (!("str" in it)) continue;
      const [px, py] = vp.convertToViewportPoint(it.transform[4], it.transform[5]), size = Math.hypot(it.transform[2], it.transform[3]) * scale;
      if (it.str.trim()) words.push({ s: it.str, x: px, y: py - size, h: size });
      text += it.str + (it.hasEOL ? "\n" : "");
    }
    page.cleanup?.();
    await onPage({ canvas: c, words, text: text.trim() }, i, n);
  }
  const more = pdf.numPages > n ? pdf.numPages - n : 0; await pdf.destroy(); return { title, more };
}

/**
 * Opens one file. onPage({ canvas, words?, text?, src? }) is called for each page, in order (pages are handed over
 * one at a time so long documents don't fill the phone's memory). Returns { title, kind, text, sheets?, more }.
 */
export async function openAny(file, onPage, onStatus = () => {}) {
  const name = file.name || "file", ext = (/\.([a-z0-9]+)$/i.exec(name)?.[1] || "").toLowerCase(), type = file.type || "";
  const base = name.replace(/\.[^.]+$/, "");
  if (file.size > 150 * 1048576) throw new Error("That file is over 150 MB. Choose a smaller one.");
  if (type.startsWith("image/") || ["jpg", "jpeg", "png", "webp", "gif", "bmp", "avif", "heic", "heif", "tif", "tiff"].includes(ext)) {
    let img; try { img = await decode(file); } catch { throw new Error(["heic", "heif"].includes(ext) ? "This phone can't open HEIC photos here. On iPhone choose Settings → Camera → Formats → Most Compatible, or scan the page with Simrah Docs instead." : `${name} couldn't be opened as a picture.`); }
    await onPage({ canvas: toCanvas(img, 3200), src: true }, 1, 1);
    return { title: base, kind: "image", text: "" };
  }
  const buf = await file.arrayBuffer(), head = new Uint8Array(buf.slice(0, 8)), sig = String.fromCharCode(...head.slice(0, 4));
  if (sig === "%PDF" || ext === "pdf") {
    onStatus("Opening the PDF…"); let all = "";
    const r = await openPdf(buf, async (p, i, n) => { onStatus(`Page ${i} of ${n}…`); all += (all ? "\n\n" : "") + p.text; await onPage(p, i, n); });
    return { title: r.title || base, kind: "pdf", text: all, more: r.more, scanned: all.replace(/\s/g, "").length < 40 };
  }
  let text = "", title = base, sheets = null, kind = ext || "text";
  const isZip = head[0] === 0x50 && head[1] === 0x4b;
  onStatus("Reading the file…");
  if (isZip && ["docx", "dotx", "docm"].includes(ext)) text = await wordMd(buf);
  else if (isZip && ["pptx", "ppsx", "pptm"].includes(ext)) text = await pptxMd(buf);
  else if (isZip && ["xlsx", "xlsm"].includes(ext)) { sheets = await xlsxSheets(buf); text = sheetsMd(sheets); }
  else if (isZip && ["odt", "ods", "odp"].includes(ext)) text = await odfMd(buf);
  else if (isZip && ext === "epub") { const r = await epubMd(buf); text = r.text; title = r.title || base; }
  else if (["doc", "dot", "xls", "ppt", "pps", "wps"].includes(ext)) { text = rescueText(buf); kind = "legacy"; if (text.length < 40) throw new Error("This old Office file has no text that can be rescued. Open it in Word, Excel or PowerPoint and save it as .docx, .xlsx or .pptx."); }
  else {
    const raw = new TextDecoder().decode(buf);
    if (/\u0000/.test(raw.slice(0, 2000))) throw new Error(`Simrah Docs can't open .${ext || "this"} files yet. Save it as PDF, Word or a picture.`);
    if (["html", "htm", "xhtml"].includes(ext) || /^\s*<!doctype html|<html/i.test(raw.slice(0, 500))) { const d = xmlDoc(raw, "text/html"); title = d.title || base; text = htmlMd(d.body); }
    else if (ext === "rtf" || raw.startsWith("{\\rtf")) text = raw.replace(/\\par[d]?/g, "\n").replace(/\\'([0-9a-f]{2})/gi, (_, x) => String.fromCharCode(parseInt(x, 16))).replace(/\{\\\*[^{}]*\}|\\[a-z]+-?\d* ?|[{}]/g, "");
    else if (["csv", "tsv"].includes(ext)) { const sep = ext === "tsv" || (raw.split("\t").length > raw.split(",").length) ? "\t" : ","; const rows = parseCsv(raw, sep); sheets = [{ name: base, rows }]; text = mdTable(rows.slice(0, 500)); }
    else if (ext === "json") { try { text = "```\n" + JSON.stringify(JSON.parse(raw), null, 2) + "\n```"; } catch { text = raw; } text = text.replace(/```/g, ""); }
    else if (ext === "xml") text = xmlDoc(raw).documentElement?.textContent?.replace(/\s*\n\s*/g, "\n") || raw;
    else text = raw;
  }
  text = text.replace(/\n{3,}/g, "\n\n").trim();
  if (!text) throw new Error("This file has no text to show.");
  onStatus("Laying out the pages…");
  const pages = typeset(text.slice(0, 400000), { title: /^#\s/.test(text) ? "" : title });
  for (const [i, p] of pages.entries()) await onPage({ canvas: p.canvas, words: p.words }, i + 1, pages.length);
  return { title, kind, text, sheets };
}

export function parseCsv(raw, sep = ",") {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (q) { if (ch === '"') { if (raw[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true; else if (ch === sep) { row.push(cell); cell = ""; } else if (ch === "\n" || ch === "\r") { if (ch === "\r" && raw[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim())).slice(0, 20000);
}
