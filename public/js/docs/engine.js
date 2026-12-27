// v2.34 Simrah Docs: document operations. Turns a page's original picture + crop + filter + rotation + marks into the
// finished page, imports any file as pages, and saves to PDF, Word, Excel, pictures, text, Markdown and vCard.
// Pages that came from a PDF stay the original PDF page (sharp, searchable, vector) through reorder, rotate, delete,
// merge, split, extract, signatures, text, watermarks and page numbers; only cropping, filters, redaction or the
// "smallest file" setting turn a PDF page into a picture.
import { applyFilter, decode, drawMarks, rotate, thumbOf, toBlob, toCanvas, warp, canvasOf } from "./imaging.js";
import { makePdf, makeXlsx, markdownTables, zipFiles } from "./pdfkit.js";
import { openAny } from "./reader.js";
import { newId } from "./store.js";
import { pageJob } from "./pagework.js";

export const QUALITY = { high: { side: 2200, q: 0.9, label: "Best (print)" }, standard: { side: 1600, q: 0.8, label: "Standard" }, small: { side: 1100, q: 0.62, label: "Smallest file" } };
let pdfLibP = null;
const pdfLib = () => (pdfLibP ||= import("/vendor/business/pdf-lib.js"));
const latin = (s) => String(s ?? "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/[^\x20-\x7e\xa0-\xff]/g, " ");
const isLatin = (s) => !/[^\x00-\x7e\xa0-\xff‘-”–—]/.test(String(s ?? ""));
const imgCache = new Map();
/** A data: URL → Blob without fetch() (the app's security policy blocks fetching data: URLs). */
export function dataUrlBlob(src) {
  const m = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(String(src || "")); if (!m) throw new Error("That picture couldn't be read.");
  const bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Blob([u8], { type: m[1] });
}
async function markImage(src) { if (!imgCache.has(src)) imgCache.set(src, decode(dataUrlBlob(src))); return imgCache.get(src); }

/** The finished page picture (no marks): original → crop/straighten → filter → rotation. */
export async function processPage(store, page, { maxSide = 2200 } = {}) {
  const src = await store.blob(`${page.id}:src`); if (!src) throw new Error("A page picture is missing. Delete that page and add it again.");
  const img = await decode(src);
  let c = page.quad ? warp(img, page.quad, maxSide) : toCanvas(img, maxSide);
  c = applyFilter(c, page.filter || "original");
  c = rotate(c, page.rot || 0);
  return c;
}
/** The page as people see it: the finished picture with signatures, text, watermark and page numbers drawn on. */
export async function pageWithMarks(store, page, opts) {
  let c = await store.blob(`${page.id}:img`).then((b) => (b && !opts ? decode(b).then((i) => toCanvas(i, 4000)) : null)).catch(() => null);
  if (!c) c = await processPage(store, page, opts);
  if (page.marks?.length) {
    const copy = canvasOf(c.width, c.height); copy.getContext("2d").drawImage(c, 0, 0);
    const marks = await Promise.all(page.marks.map(async (m) => (m.type === "img" ? { ...m, img: await markImage(m.src) } : m)));
    drawMarks(copy, marks); return copy;
  }
  return c;
}
/** Re-renders a page after an edit and stores its picture and thumbnail (v2.91 in the background worker). */
export async function refreshPage(store, page, source = null) {
  const src = source || await store.blob(`${page.id}:src`); if (!src) throw new Error("A page picture is missing. Delete that page and add it again.");
  const r = await pageJob("render", { source: src, quad: page.quad, filter: page.filter || "original", rot: page.rot || 0 });
  page.w = r.w; page.h = r.h;
  await store.putBlobs({ ...(source ? { [`${page.id}:src`]: source } : {}), [`${page.id}:img`]: r.img, [`${page.id}:th`]: r.th });
  if (page.marks?.length) await store.putBlob(`${page.id}:th`, await thumbOf(await pageWithMarks(store, page)));
}

/** Adds a page from a canvas. extra: { quad, filter, words, text, pdfKey, pdfIndex }. */
export async function addPage(store, doc, canvas, extra = {}, at = doc.pages.length) {
  const page = { id: newId("p"), w: canvas.width, h: canvas.height, quad: null, filter: "original", rot: 0, marks: [], ...extra };
  await refreshPage(store, page, await toBlob(canvas, "image/jpeg", 0.92));
  doc.pages.splice(at, 0, page);
  return page;
}
/** v2.91 Adds a page the scanner has already finished ({ src, img, th, w, h, quad, filter }). */
export async function addReady(store, doc, r) {
  const page = { id: newId("p"), w: r.w, h: r.h, quad: r.quad, filter: r.filter || "original", rot: 0, marks: [] };
  await store.putBlobs({ [`${page.id}:src`]: r.src, [`${page.id}:img`]: r.img, [`${page.id}:th`]: r.th });
  doc.pages.push(page); return page;
}
/** Copies a page (with its own pictures) so two documents never share storage. */
export async function clonePage(store, page) {
  const p = { ...JSON.parse(JSON.stringify(page)), id: newId("p") };
  for (const k of ["src", "img", "th"]) { const b = await store.blob(`${page.id}:${k}`); if (b) await store.putBlob(`${p.id}:${k}`, b); }
  return p;
}

/** Imports one file into a document (new or existing). Returns { doc, info }. */
export async function importFile(store, file, doc, { onStatus = () => {}, autoCrop = null } = {}) {
  let pdfKey = null;
  const info = await openAny(file, async (p, i, n) => {
    if (p.src && autoCrop) { const q = autoCrop(p.canvas); await addPage(store, doc, p.canvas, { quad: q, filter: q ? "auto" : "original" }); return; }
    if (!pdfKey && p.words && (/\.pdf$/i.test(file.name || "") || file.type === "application/pdf")) { pdfKey = `${doc.id}:pdf:${newId("f")}`; await store.putBlob(pdfKey, file); doc.pdfKeys = [...(doc.pdfKeys || []), pdfKey]; }
    await addPage(store, doc, p.canvas, { words: p.words?.length ? p.words : null, text: p.text || "", pdfKey, pdfIndex: pdfKey ? i - 1 : null });
    onStatus(`Page ${i} of ${n}…`);
  }, onStatus);
  if (info.kind !== "pdf" && pdfKey) { doc.pdfKeys = doc.pdfKeys.filter((k) => k !== pdfKey); await store.dropBlobs([pdfKey]); }
  const add = info.kind === "pdf" ? (info.scanned ? "" : info.text) : info.text;
  if (add) doc.text = [doc.text, add].filter(Boolean).join("\n\n");
  if (info.sheets) doc.sheets = [...(doc.sheets || []), ...info.sheets];
  if (!doc.title || /^(Scan|Document) /.test(doc.title)) doc.title = info.title || doc.title;
  doc.kind = doc.kind || info.kind;
  return { doc, info };
}

/** All of the document's text, with page markers for Simrah. */
export function docText(doc, { markers = false } = {}) {
  if (doc.textEdited && doc.text?.trim()) return doc.text.trim(); // the person corrected the text themselves
  const per = doc.pages.map((p) => (p.text || (p.words ? p.words.map((w) => w.s).join(" ") : "")).trim());
  if (per.some(Boolean)) return per.map((t, i) => (markers ? `[Page ${i + 1}]\n${t}` : t)).filter((t) => t.replace(/\[Page \d+\]\s*/, "")).join("\n\n");
  return (doc.text || "").trim();
}
export const hasText = (doc) => docText(doc).replace(/\s/g, "").length > 30;

/* ---- saving ---- */
const PAGE = { a4: [595.28, 841.89], letter: [612, 792], legal: [612, 1008], a5: [419.53, 595.28] };
function needsRaster(page, quality) {
  if (page.pdfIndex == null || !page.pdfKey || page.raster || quality === "small") return true;
  if ((page.marks || []).some((m) => m.type === "box" || ((m.type === "text" || m.type === "watermark" || m.type === "number") && !isLatin(m.text)))) return true;
  if (page.rot && page.marks?.length) return true;
  return false;
}

/** The document as a PDF (Uint8Array). size: "fit" | "a4" | "letter" | "legal" | "a5"; quality: high | standard | small. */
export async function toPdf(store, doc, { size = "fit", quality = "high", onStatus = () => {} } = {}) {
  const Q = QUALITY[quality] || QUALITY.high;
  let lib; try { lib = await pdfLib(); } catch { lib = null; }
  if (!lib) { // fallback: Simrah's own writer
    const pages = [];
    for (const [i, p] of doc.pages.entries()) { onStatus(`Page ${i + 1} of ${doc.pages.length}…`); const c = toCanvas(await pageWithMarks(store, p), Q.side); const b = new Uint8Array(await (await toBlob(c, "image/jpeg", Q.q)).arrayBuffer()); pages.push({ jpeg: b, size, words: p.words?.length && !p.rot ? scaleWords(p.words, c.width / p.w) : null, text: p.text }); }
    return makePdf({ pages, title: doc.title });
  }
  const { PDFDocument, StandardFonts, rgb, degrees } = lib;
  const out = await PDFDocument.create();
  out.setTitle(latin(doc.title || "Document")); out.setProducer("Simrah Docs"); out.setCreator("Simrah Docs"); out.setCreationDate(new Date());
  const font = await out.embedFont(StandardFonts.Helvetica), bold = await out.embedFont(StandardFonts.HelveticaBold);
  const sources = new Map();
  const source = async (key) => { if (!sources.has(key)) { const b = await store.blob(key); sources.set(key, b ? await PDFDocument.load(await b.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false }) : null); } return sources.get(key); };
  for (const [i, p] of doc.pages.entries()) {
    onStatus(`Page ${i + 1} of ${doc.pages.length}…`);
    const src = needsRaster(p, quality) ? null : await source(p.pdfKey).catch(() => null);
    if (src && p.pdfIndex < src.getPageCount()) {
      const [cp] = await out.copyPages(src, [p.pdfIndex]); out.addPage(cp);
      if (p.rot) cp.setRotation(degrees(((cp.getRotation().angle || 0) + p.rot) % 360));
      const box = cp.getCropBox ? cp.getCropBox() : { x: 0, y: 0, ...cp.getSize() };
      const W = box.width, H = box.height;
      for (const m of p.marks || []) {
        if (m.type === "text") { const sz = m.size * H; String(m.text).split("\n").forEach((l, n) => cp.drawText(latin(l), { x: box.x + m.x * W, y: box.y + H - m.y * H - sz * (n + 1) * 1.25 + sz * 0.25, size: sz, font: m.bold ? bold : font, color: hex(m.colour || "#111111", rgb) })); }
        else if (m.type === "img") { const im = await out.embedPng(m.src).catch(() => out.embedJpg(m.src)); const w = m.w * W, h2 = w * (im.height / im.width); cp.drawImage(im, { x: box.x + m.x * W, y: box.y + H - m.y * H - h2, width: w, height: h2 }); }
        else if (m.type === "watermark") { const ang = Math.atan2(H, W), sz = Math.min(W, H) / Math.max(4, String(m.text).length * 0.55), tw = bold.widthOfTextAtSize(latin(m.text), sz); cp.drawText(latin(m.text), { x: box.x + W / 2 - Math.cos(ang) * tw / 2 + Math.sin(ang) * sz * 0.35, y: box.y + H / 2 + Math.sin(ang) * tw / 2 - Math.cos(ang) * sz * 0.35, size: sz, font: bold, color: hex(m.colour || "#b91c1c", rgb), opacity: m.opacity ?? 0.15, rotate: degrees((-ang * 180) / Math.PI) }); }
        else if (m.type === "number") { const sz = H * 0.016, t = latin(m.text), tw = font.widthOfTextAtSize(t, sz); cp.drawText(t, { x: box.x + (m.pos === "right" ? W * 0.94 - tw : m.pos === "left" ? W * 0.06 : (W - tw) / 2), y: box.y + H * 0.025, size: sz, font, color: rgb(0.2, 0.2, 0.2) }); }
      }
      continue;
    }
    const c = toCanvas(await pageWithMarks(store, p), Q.side);
    const jpg = await out.embedJpg(new Uint8Array(await (await toBlob(c, "image/jpeg", Q.q)).arrayBuffer()));
    let pw, ph; if (size === "fit") { pw = 595.28; ph = (pw * c.height) / c.width; } else { [pw, ph] = PAGE[size] || PAGE.a4; if (c.width > c.height * 1.15) [pw, ph] = [ph, pw]; }
    const s = Math.min(pw / c.width, ph / c.height), dw = c.width * s, dh = c.height * s, dx = (pw - dw) / 2, dy = (ph - dh) / 2;
    const pg = out.addPage([pw, ph]); pg.drawImage(jpg, { x: dx, y: dy, width: dw, height: dh });
    // Invisible text so the saved PDF can be searched and its words copied.
    const k = dw / c.width, words = p.words?.length && !p.rot ? scaleWords(p.words, c.width / (p.w || c.width)) : null;
    try {
      if (words?.length) for (const w of words) { const t = latin(w.s); if (!t.trim()) continue; const sz = Math.max(1, w.h * k * 0.82); pg.drawText(t, { x: dx + w.x * k, y: dy + dh - (w.y + w.h) * k + sz * 0.18, size: sz, font, opacity: 0 }); }
      else if (p.text?.trim()) { const lines = p.text.split("\n").filter((l) => l.trim()).slice(0, 300), step = Math.max(2, Math.min(14, (dh - 20) / lines.length)); lines.forEach((l, n) => pg.drawText(latin(l.replace(/^#+\s*/, "")).slice(0, 300), { x: dx + 8, y: dy + dh - 10 - (n + 1) * step, size: step * 0.8, font, opacity: 0 })); }
    } catch { /* text layer is a bonus; never fail the save for it */ }
  }
  return out.save({ useObjectStreams: true });
}
const scaleWords = (words, k) => words.map((w) => ({ s: w.s, x: w.x * k, y: w.y * k, h: w.h * k }));
const hex = (h, rgb) => { const n = parseInt(String(h).replace("#", ""), 16) || 0; return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };

/** Every page as a JPEG: one file, or a zip when there are several. */
export async function toImages(store, doc, { quality = "high", onStatus = () => {} } = {}) {
  const Q = QUALITY[quality] || QUALITY.high, files = [];
  for (const [i, p] of doc.pages.entries()) { onStatus(`Page ${i + 1} of ${doc.pages.length}…`); const c = toCanvas(await pageWithMarks(store, p), Q.side); files.push([`${safeName(doc.title)}-page-${String(i + 1).padStart(2, "0")}.jpg`, new Uint8Array(await (await toBlob(c, "image/jpeg", Q.q)).arrayBuffer())]); }
  if (files.length === 1) return { name: files[0][0], blob: new Blob([files[0][1]], { type: "image/jpeg" }) };
  return { name: `${safeName(doc.title)}-pages.zip`, blob: new Blob([zipFiles(files)], { type: "application/zip" }) };
}
/** Tables as an Excel workbook: the file's own sheets when it was a spreadsheet, else every table in the text. */
export function toXlsx(doc, extraTables = []) {
  const sheets = doc.sheets?.length ? doc.sheets : [...markdownTables(docText(doc)), ...extraTables].map((t, i) => ({ name: t.title || `Table ${i + 1}`, rows: t.rows }));
  if (!sheets.length) return null;
  return new Blob([makeXlsx(sheets)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
export function toCsv(rows) { return "﻿" + rows.map((r) => r.map((c) => { const s = String(c ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join("\r\n"); }
export function toVcard(c = {}) {
  const e = (s) => String(s || "").replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
  const parts = String(c.name || "").trim().split(/\s+/), last = parts.length > 1 ? parts.pop() : "", first = parts.join(" ");
  return ["BEGIN:VCARD", "VERSION:3.0", `N:${e(last)};${e(first)};;;`, `FN:${e(c.name)}`, c.org && `ORG:${e(c.org)}`, c.title && `TITLE:${e(c.title)}`, ...String(c.phone || "").split(/[,/]| or /).map((p) => p.trim()).filter(Boolean).map((p) => `TEL;TYPE=CELL:${e(p)}`), c.email && `EMAIL:${e(c.email)}`, c.website && `URL:${e(c.website)}`, c.address && `ADR;TYPE=WORK:;;${e(c.address)};;;;`, "END:VCARD"].filter(Boolean).join("\r\n");
}
export function toHtml(doc) {
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  const body = docText(doc).split("\n").map((l) => { const m = /^(#{1,6})\s+(.*)/.exec(l); return m ? `<h${m[1].length}>${esc(m[2])}</h${m[1].length}>` : /^\s*[-*•]\s+/.test(l) ? `<li>${esc(l.replace(/^\s*[-*•]\s+/, ""))}</li>` : l.trim() ? `<p>${esc(l)}</p>` : ""; }).join("\n");
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(doc.title)}</title></head><body><h1>${esc(doc.title)}</h1>\n${body}\n</body></html>`;
}
export const safeName = (s) => String(s || "document").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "document";
