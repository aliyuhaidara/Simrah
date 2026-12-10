import { extname } from "node:path";
import { extractDocx, extractPptx } from "./office.js";
import { extractPdf } from "./pdf.js";

const AUDIO = new Set([".mp3", ".m4a", ".wav", ".ogg", ".oga", ".webm", ".aac", ".flac", ".mp4", ".mpeg", ".mpga", ".mov"]);
const IMAGE = new Set([".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif", ".gif"]);
const TEXT = new Set([".txt", ".md", ".markdown", ".text"]);

/** Decide what a file really is from its first bytes (not just its name). */
export function detectKind(filename, head) {
  const ext = extname(filename).toLowerCase();
  const sig = (s) => head.subarray(0, s.length).toString("latin1") === s;
  if (sig("%PDF")) return { kind: "pdf", mime: "application/pdf" };
  if (sig("PK\x03\x04")) {
    if (ext === ".pptx") return { kind: "pptx", mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation" };
    if (ext === ".docx") return { kind: "docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };
    return null;
  }
  if (head[0] === 0xff && head[1] === 0xd8) return { kind: "image", mime: "image/jpeg" };
  if (sig("\x89PNG")) return { kind: "image", mime: "image/png" };
  if (sig("RIFF") && head.subarray(8, 12).toString("latin1") === "WEBP") return { kind: "image", mime: "image/webp" };
  if (sig("GIF8")) return { kind: "image", mime: "image/gif" };
  if (head.subarray(4, 12).toString("latin1").match(/^ftyp(heic|heix|mif1|msf1)/)) return { kind: "image", mime: "image/heic" };
  if (AUDIO.has(ext)) {
    const mimes = { ".mp3": "audio/mpeg", ".mpga": "audio/mpeg", ".mpeg": "audio/mpeg", ".m4a": "audio/mp4", ".mp4": "video/mp4", ".mov": "video/quicktime", ".wav": "audio/wav", ".ogg": "audio/ogg", ".oga": "audio/ogg", ".webm": "audio/webm", ".aac": "audio/aac", ".flac": "audio/flac" };
    return { kind: "audio", mime: mimes[ext] };
  }
  if (TEXT.has(ext) && !head.includes(0)) return { kind: "text", mime: "text/plain" };
  if (ext === ".doc" || ext === ".ppt") return { kind: "legacy", mime: "application/octet-stream" };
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

export async function extractDocument(kind, buf, opts = {}) {
  switch (kind) {
    case "pdf":
      return extractPdf(buf, opts);
    case "docx":
      return extractDocx(buf);
    case "pptx":
      return extractPptx(buf);
    case "text":
      return textToBlocks(buf.toString("utf8"));
    default:
      throw new Error(`Unsupported document type: ${kind}`);
  }
}

export function blocksToText(blocks) {
  return blocks.map((b) => (b.kind === "h" ? "\n" + "#".repeat(b.level) + " " + b.text + "\n" : b.text)).join("\n").trim();
}
