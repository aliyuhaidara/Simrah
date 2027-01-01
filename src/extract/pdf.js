import { fixLines, isShifted } from "./unshift.js";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { config } from "../config.js";

// pdf.js only needs these browser classes for rendering; text extraction never uses them.
globalThis.DOMMatrix ??= class DOMMatrix {
  constructor(init) {
    [this.a, this.b, this.c, this.d, this.e, this.f] = Array.isArray(init) && init.length === 6 ? init : [1, 0, 0, 1, 0, 0];
  }
  multiplySelf() { return this; }
  preMultiplySelf() { return this; }
  translate() { return this; }
  scale() { return this; }
  invertSelf() { return this; }
};
globalThis.Path2D ??= class Path2D {};
globalThis.ImageData ??= class ImageData {};

const vendor = resolve(config.root, "vendor/pdfjs");
let pdfjsPromise;
async function pdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      const originalWarn = console.warn;
      console.warn = (...a) => (String(a[0]).includes("@napi-rs/canvas") ? undefined : originalWarn(...a));
      try {
        const lib = await import(pathToFileURL(resolve(vendor, "pdf.min.mjs")).href);
        lib.GlobalWorkerOptions.workerSrc = pathToFileURL(resolve(vendor, "pdf.worker.min.mjs")).href;
        return lib;
      } finally {
        console.warn = originalWarn;
      }
    })();
  }
  return pdfjsPromise;
}

const HEADING_PATTERN = /^((unit|module|chapter|section|lesson|topic|part|week|session|study session)\s+[\divxlc]+\b|(\d+(\.\d+){0,3})\s+[A-Z])/i;

/**
 * Extracts structured blocks from a PDF: headings (by font size and numbering) and paragraphs.
 * Removes running headers/footers and page numbers, joins hyphenated line breaks.
 */
export async function extractPdf(buf, { maxPages = 800, onProgress } = {}) {
  const lib = await pdfjs();
  const doc = await lib.getDocument({
    data: new Uint8Array(buf),
    standardFontDataUrl: pathToFileURL(resolve(vendor, "standard_fonts")).href + "/",
    cMapUrl: pathToFileURL(resolve(vendor, "cmaps")).href + "/",
    cMapPacked: true,
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: false,
    verbosity: 0,
  }).promise;
  const totalPages = doc.numPages;
  const pages = Math.min(totalPages, maxPages);
  const pageLines = [];
  for (let p = 1; p <= pages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const rows = [];
    for (const item of content.items) {
      if (!("str" in item)) continue;
      const y = Math.round(item.transform[5]);
      const size = Math.round(Math.abs(item.transform[3]) || item.height || 0);
      let row = rows.find((r) => Math.abs(r.y - y) <= 2);
      if (!row) rows.push((row = { y, parts: [], size: 0, chars: 0 }));
      row.parts.push({ x: item.transform[4], str: item.str, w: item.width });
      if (item.str.trim()) {
        row.size = Math.max(row.size, size);
        row.chars += item.str.length;
      }
    }
    rows.sort((a, b) => b.y - a.y);
    const lines = rows
      .map((r) => {
        r.parts.sort((a, b) => a.x - b.x);
        let text = "";
        let lastEnd = null;
        for (const part of r.parts) {
          if (lastEnd !== null && part.x - lastEnd > 1 && !text.endsWith(" ") && !part.str.startsWith(" ")) text += " ";
          text += part.str;
          lastEnd = part.x + (part.w || 0);
        }
        return { y: r.y, size: r.size, text: text.replace(/\s+/g, " ").trim(), raw: text, page: p };
      })
      .filter((l) => l.text);
    pageLines.push(lines);
    page.cleanup();
    onProgress?.(p / pages);
  }
  await doc.destroy();

  // v1.32.2 a font with no proper character map gives text shifted 29 places ("0DDOLN" for "Maalik"): put it right.
  const rawLines = pageLines.flat().map((l) => l.raw);
  if (isShifted(rawLines)) {
    for (const lines of pageLines) {
      const fixed = fixLines(lines.map((l) => l.raw), true);
      lines.forEach((l, i) => { l.text = fixed[i].replace(/\s+/g, " ").trim(); });
    }
    for (const lines of pageLines) for (let i = lines.length - 1; i >= 0; i--) if (!lines[i].text) lines.splice(i, 1);
  }

  // Running headers/footers: identical short lines on many pages (ignoring digits).
  const key = (t) => t.replace(/\d+/g, "#").toLowerCase();
  const freq = new Map();
  for (const lines of pageLines) for (const k of new Set(lines.map((l) => key(l.text)))) freq.set(k, (freq.get(k) || 0) + 1);
  const repeated = new Set([...freq].filter(([k, n]) => pages >= 2 && n >= Math.max(2, Math.ceil(pages * 0.4)) && k.length < 120).map(([k]) => k));

  const all = pageLines.flat().filter((l) => !repeated.has(key(l.text)) && !/^(page\s*)?\d{1,4}(\s*(of|\/)\s*\d+)?$/i.test(l.text));
  if (!all.length) return { blocks: [], scanned: true, pages, totalPages, complete: pages >= totalPages };

  // Body font size = the size carrying the most characters.
  const weight = new Map();
  for (const l of all) weight.set(l.size, (weight.get(l.size) || 0) + l.text.length);
  const body = [...weight].sort((a, b) => b[1] - a[1])[0][0] || 10;
  const headingSizes = [...new Set(all.filter((l) => l.size >= body * 1.18).map((l) => l.size))].sort((a, b) => b - a);

  const blocks = [];
  let para = null;
  let prev = null;
  const flush = () => {
    if (para) blocks.push({ kind: "p", text: para.text, page: para.page });
    para = null;
  };
  for (const l of all) {
    const short = l.text.length <= 110 && !/[.,;]$/.test(l.text);
    const bySize = l.size >= body * 1.18 && short && /[A-Za-z]/.test(l.text);
    const byPattern = short && HEADING_PATTERN.test(l.text) && l.text.split(" ").length <= 14;
    if (bySize || (byPattern && l.size >= body)) {
      flush();
      const idx = headingSizes.indexOf(l.size);
      const level = bySize ? Math.min(3, (idx < 0 ? 2 : idx + 1)) : 3;
      const last = blocks[blocks.length - 1];
      // Merge multi-line headings.
      if (last?.kind === "h" && last.level === level && prev && prev.page === l.page && prev.y - l.y < l.size * 1.8 && last.text.length < 90)
        last.text += " " + l.text;
      else blocks.push({ kind: "h", level, text: l.text, page: l.page });
      prev = l;
      continue;
    }
    const gap = prev && prev.page === l.page ? prev.y - l.y : 0;
    const newPara =
      !para ||
      gap > l.size * 1.9 ||
      (prev && prev.page !== l.page && /[.!?:]$/.test(para.text) && /^[A-Z0-9•\-–(]/.test(l.text)) ||
      /^([•▪●◦\-–*]|\(?[a-z0-9]{1,2}[.)])\s/.test(l.text);
    if (newPara) {
      flush();
      para = { text: l.text, page: l.page };
    } else if (/[A-Za-z]-$/.test(para.text) && /^[a-z]/.test(l.text)) {
      para.text = para.text.slice(0, -1) + l.text;
    } else {
      para.text += " " + l.text;
    }
    prev = l;
  }
  flush();
  const chars = blocks.reduce((n, b) => n + b.text.length, 0);
  return { blocks, scanned: chars < pages * 40, pages, totalPages, complete: pages >= totalPages };
}
