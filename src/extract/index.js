import { extname } from "node:path";
import { extractDocx, extractPptx } from "./office.js";
import { extractPdf } from "./pdf.js";
import { decodeXml, readZip } from "./zip.js";
import { extractCsv, extractJson, extractXlsx } from "./xlsx.js";
import { convertCalendar, convertEmail, convertEpub, converterForKind } from "./registry.js";

const AUDIO = new Set([".mp3", ".m4a", ".wav", ".ogg", ".oga", ".webm", ".aac", ".flac", ".mp4", ".mpeg", ".mpga", ".mov"]);
const IMAGE = new Set([".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif", ".gif"]);
const TEXT = new Set([".txt", ".md", ".markdown", ".text"]);
const STRUCTURED = { ".csv": ["csv", "text/csv"], ".tsv": ["tsv", "text/tab-separated-values"], ".json": ["json", "application/json"], ".xml": ["xml", "application/xml"], ".html": ["html", "text/html"], ".htm": ["html", "text/html"] };
const MIME_BY_KIND = { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", csv: "text/csv", tsv: "text/tab-separated-values", json: "application/json", xml: "application/xml", html: "text/html", text: "text/plain", zip: "application/zip", targz: "application/gzip" };

/** Decide what a file really is from its first bytes (not just its name). */
export function detectKind(filename, head) {
  const ext = extname(filename).toLowerCase();
  const sig = (s) => head.subarray(0, s.length).toString("latin1") === s;
  if (sig("%PDF")) return { kind: "pdf", mime: "application/pdf" };
  if (sig("PK\x03\x04")) {
    if (ext === ".pptx") return { kind: "pptx", mime: MIME_BY_KIND.pptx };
    if (ext === ".docx") return { kind: "docx", mime: MIME_BY_KIND.docx };
    if (ext === ".xlsx") return { kind: "xlsx", mime: MIME_BY_KIND.xlsx };
    if (ext === ".epub") return { kind: "epub", mime: "application/epub+zip" };
    if (ext === ".zip") return { kind: "zip", mime: "application/zip" };
    return null;
  }
  if (ext === ".ics" && !head.includes(0)) return { kind: "ics", mime: "text/calendar" };
  if (ext === ".eml" && !head.includes(0)) return { kind: "email", mime: "message/rfc822" };
  if (head[0] === 0x1f && head[1] === 0x8b && (ext === ".tgz" || ext === ".tar.gz")) return { kind: "targz", mime: "application/gzip" };
  if (head[0] === 0xff && head[1] === 0xd8) return { kind: "image", mime: "image/jpeg" };
  if (sig("\x89PNG")) return { kind: "image", mime: "image/png" };
  if (sig("RIFF") && head.subarray(8, 12).toString("latin1") === "WEBP") return { kind: "image", mime: "image/webp" };
  if (sig("GIF8")) return { kind: "image", mime: "image/gif" };
  if (head.subarray(4, 12).toString("latin1").match(/^ftyp(heic|heix|mif1|msf1)/)) return { kind: "image", mime: "image/heic" };
  if (AUDIO.has(ext)) {
    const mimes = { ".mp3": "audio/mpeg", ".mpga": "audio/mpeg", ".mpeg": "audio/mpeg", ".m4a": "audio/mp4", ".mp4": "video/mp4", ".mov": "video/quicktime", ".wav": "audio/wav", ".ogg": "audio/ogg", ".oga": "audio/ogg", ".webm": "audio/webm", ".aac": "audio/aac", ".flac": "audio/flac" };
    return { kind: "audio", mime: mimes[ext] };
  }
  if (STRUCTURED[ext] && !head.includes(0)) return { kind: STRUCTURED[ext][0], mime: STRUCTURED[ext][1] };
  if (TEXT.has(ext) && !head.includes(0)) return { kind: "text", mime: "text/plain" };
  if (ext === ".doc" || ext === ".ppt" || ext === ".xls") return { kind: "legacy", mime: "application/octet-stream" };
  if (IMAGE.has(ext)) return null;
  return null;
}

export function textToBlocks(text) {
  const blocks = [];
  const paras = String(text).replace(/\r\n?/g, "\n").split(/\n\s*\n/);
  for (const raw of paras) {
    const lines = raw.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    let buf = [];
    const flush = () => {
      if (buf.length) blocks.push({ kind: "p", text: buf.join(" ") });
      buf = [];
    };
    for (const line of lines) {
      const md = /^(#{1,3})\s+(.+)$/.exec(line);
      const looksHeading = lines.length === 1 && line.length < 90 && !/[.,;:]$/.test(line) && /^[A-Z0-9]/.test(line) && line.split(" ").length <= 12;
      if (md) {
        flush();
        blocks.push({ kind: "h", level: md[1].length, text: md[2].trim() });
      } else if (looksHeading && /^((unit|module|chapter|section|lesson|topic|part)\s+\w+|\d+(\.\d+)*\s)/i.test(line)) {
        flush();
        blocks.push({ kind: "h", level: 2, text: line });
      } else if (/^([-*•]|\d+[.)])\s+/.test(line)) {
        flush();
        buf.push(line.replace(/^([-*•])\s+/, ""));
        flush();
      } else buf.push(line);
    }
    flush();
  }
  return { blocks };
}

function htmlToBlocks(html) {
  const strip = (s) => decodeXml(String(s).replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|h\d|li|tr|table|section|article)>/gi, "\n").replace(/<[^>]+>/g, " ")).replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n\n").trim();
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  const body = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(html)?.[1] ?? html;
  const tables = [...body.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)].map((m) => [...m[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((r) => [...r[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => strip(c[1]))).filter((r) => r.length));
  const text = strip(body);
  const out = textToBlocks(text).blocks;
  if (title) out.unshift({ kind: "h", level: 1, text: decodeXml(title.trim()) });
  if (tables.length) out.push({ kind: "tables", tables });
  return { blocks: out, tables };
}

function zipListing(buf) {
  const zip = readZip(buf, { maxEntryBytes: 10 * 1024 * 1024, maxTotalBytes: 100 * 1024 * 1024, maxEntries: 5000 });
  const files = zip.names.filter((n) => !n.endsWith("/"));
  return { blocks: [{ kind: "h", level: 2, text: "Archive contents" }, ...files.slice(0, 2000).map((n) => ({ kind: "p", text: n }))], entries: files, completeness: { complete: files.length <= 2000, totalEntries: files.length } };
}

export async function extractDocument(kind, buf, opts = {}) {
  switch (kind) {
    case "pdf": {
      const r = await extractPdf(buf, opts);
      return { ...r, completeness: { complete: r.complete !== false, pages: r.pages, totalPages: r.totalPages ?? r.pages } };
    }
    case "docx":
      return extractDocx(buf);
    case "pptx":
      return extractPptx(buf);
    case "xlsx":
      return extractXlsx(buf);
    case "csv":
    case "tsv":
      return extractCsv(buf.toString("utf8"), { delimiter: kind === "tsv" ? "\t" : null });
    case "json":
      return extractJson(buf.toString("utf8"));
    case "xml":
      return { blocks: textToBlocks(decodeXml(buf.toString("utf8").replace(/<[^>]+>/g, "\n"))).blocks };
    case "html":
      return htmlToBlocks(buf.toString("utf8"));
    case "zip":
      return zipListing(buf);
    case "ics":
      return convertCalendar(buf);
    case "email":
      return convertEmail(buf);
    case "epub":
      return convertEpub(buf);
    case "text":
    case "markdown":
      return textToBlocks(buf.toString("utf8"));
    default:
      throw new Error(`Unsupported document type: ${kind}`);
  }
}

/** Chunk blocks into bounded text pieces for batching, keeping ordering and reporting completeness. */
export function chunkBlocks(blocks, maxChars = 12_000) {
  const chunks = [];
  let cur = "";
  for (const b of blocks || []) {
    const text = b.kind === "h" ? `${"#".repeat(b.level || 2)} ${b.text}` : Array.isArray(b.rows) ? b.rows.map((r) => r.join(" | ")).join("\n") : String(b.text ?? "");
    if (!text) continue;
    if (cur && cur.length + text.length + 1 > maxChars) { chunks.push(cur); cur = ""; }
    cur = cur ? `${cur}\n${text}` : text;
  }
  if (cur) chunks.push(cur);
  return chunks;
}

export function blocksToText(blocks) {
  return (blocks || []).map((b) => {
    if (b.kind === "h") return "\n" + "#".repeat(b.level) + " " + b.text + "\n";
    if (Array.isArray(b.rows)) return b.rows.map((r) => r.join(" | ")).join("\n");
    if (Array.isArray(b.tables)) return b.tables.map((t) => t.map((r) => r.join(" | ")).join("\n")).join("\n\n");
    return b.text;
  }).join("\n").trim();
}

/**
 * Shared document-intelligence entry point: detects, extracts and reports completeness honestly.
 * Returns { kind, mime, status: "extracted" | "unsupported" | "failed" | "needs_ai", text, blocks, sheets?, completeness, warning? }.
 */
export async function extractStructured(filename, buf, opts = {}) {
  const head = Buffer.isBuffer(buf) ? buf.subarray(0, 16) : Buffer.from(String(buf).slice(0, 16));
  const detected = detectKind(filename, head);
  if (!detected) {
    const ext = extname(filename || "").toLowerCase();
    if (IMAGE.has(ext)) return { kind: "image", mime: "", status: "needs_ai", text: "", blocks: [], completeness: { complete: false, reason: "Image text requires OCR/vision; not extracted here." } };
    return { kind: "unknown", mime: "", status: "unsupported", text: "", blocks: [], completeness: { complete: false, reason: "Unsupported file type." } };
  }
  if (detected.kind === "image" || detected.kind === "audio") {
    return { kind: detected.kind, mime: detected.mime, status: "needs_ai", text: "", blocks: [], completeness: { complete: false, reason: detected.kind === "audio" ? "Audio transcription requires the AI voice service; not extracted here." : "Image text requires OCR/vision; not extracted here." } };
  }
  if (detected.kind === "legacy") {
    return { kind: "legacy", mime: detected.mime, status: "unsupported", text: "", blocks: [], completeness: { complete: false, reason: "Legacy binary Office format; convert to DOCX/PPTX/XLSX for extraction." } };
  }
  try {
    const doc = await extractDocument(detected.kind, buf, opts);
    const text = blocksToText(doc.blocks || []);
    const maxChars = opts.maxChars ?? 2_000_000;
    const truncated = text.length > maxChars;
    return {
      kind: detected.kind, mime: detected.mime, status: "extracted", text: truncated ? text.slice(0, maxChars) : text,
      blocks: doc.blocks || [], sheets: doc.sheets || undefined, pages: doc.pages, scanned: doc.scanned,
      converter: converterForKind(detected.kind)?.id || detected.kind,
      completeness: { ...(doc.completeness || { complete: true }), complete: (doc.completeness?.complete ?? true) && !truncated && !doc.scanned, truncated, chars: Math.min(text.length, maxChars), totalChars: text.length },
    };
  } catch (e) {
    return { kind: detected.kind, mime: detected.mime, status: "failed", text: "", blocks: [], completeness: { complete: false, reason: String(e.message || e).slice(0, 200) }, warning: String(e.message || e) };
  }
}
