// v3.16.1 Document converter registry. Each converter reports its supported input, output representation,
// extraction completeness, unsupported content, error state and security restrictions. Uploads are always treated
// as untrusted data: size/decompression limits and path-traversal protections stay in the ZIP reader, and document
// content is never allowed to trigger URLs or local filesystem access. No new dependencies.
import { readZip, decodeXml } from "./zip.js";

const MAX_TEXT = 2_000_000;
const linesToBlocks = (text) => {
  const blocks = [];
  for (const raw of String(text || "").replace(/\r\n?/g, "\n").split(/\n\s*\n/)) {
    const t = raw.replace(/[ \t]+/g, " ").trim();
    if (t) blocks.push({ kind: "p", text: t });
  }
  return blocks;
};

/** iCalendar (.ics): real VEVENT fields only. */
export function convertCalendar(buf) {
  const text = Buffer.isBuffer(buf) ? buf.toString("utf8") : String(buf || "");
  const unfolded = text.replace(/\r?\n[ \t]/g, "");
  const events = [];
  const blocksParts = [];
  for (const m of unfolded.matchAll(/BEGIN:VEVENT([\s\S]*?)END:VEVENT/g)) {
    const body = m[1];
    const field = (name) => (new RegExp(`^${name}(?:;[^:]*)?:(.*)$`, "m").exec(body)?.[1] || "").trim().slice(0, 500);
    const ev = { summary: decodeXml(field("SUMMARY")), start: field("DTSTART"), end: field("DTEND"), location: decodeXml(field("LOCATION")), description: decodeXml(field("DESCRIPTION")).slice(0, 2000) };
    if (!ev.summary && !ev.start && !ev.description) continue;
    events.push(ev);
    blocksParts.push([ev.summary || "(untitled event)", [ev.start && `Start: ${ev.start}`, ev.end && `End: ${ev.end}`, ev.location && `Location: ${ev.location}`, ev.description].filter(Boolean).join("\n")].filter(Boolean).join("\n"));
  }
  const blocks = [{ kind: "h", level: 1, text: "Calendar" }];
  for (const part of blocksParts) blocks.push({ kind: "p", text: part });
  return { blocks, events, completeness: { complete: events.length > 0, events: events.length, unsupportedContent: events.length ? [] : ["No VEVENT entries found"] } };
}

/** Email (.eml): headers plus text/plain body (text/html fallback stripped). No attachments extracted here. */
export function convertEmail(buf) {
  const raw = Buffer.isBuffer(buf) ? buf.toString("utf8") : String(buf || "");
  const sep = raw.search(/\r?\n\r?\n/);
  const headers = sep >= 0 ? raw.slice(0, sep) : raw;
  let body = sep >= 0 ? raw.slice(sep).replace(/^\r?\n\r?\n/, "") : "";
  const header = (name) => (new RegExp(`^${name}:\\s*(.*(?:\\r?\\n[ \\t].*)*)`, "im").exec(headers)?.[1] || "").replace(/\r?\n[ \t]+/g, " ").trim().slice(0, 500);
  const encoding = /content-transfer-encoding:\s*base64/i.test(headers);
  const isQuotedPrintable = /content-transfer-encoding:\s*quoted-printable/i.test(headers);
  const isHtml = /content-type:\s*text\/html/i.test(headers);
  const charset = /charset=["']?([\w-]+)/i.exec(headers)?.[1] || "utf-8";
  if (encoding) { try { body = Buffer.from(body.replace(/\s+/g, ""), "base64").toString("utf8"); } catch { /* keep raw */ } }
  if (isQuotedPrintable) { try { body = body.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))); } catch { /* keep raw */ } }
  if (isHtml) body = decodeXml(body.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|tr|h\d)>/gi, "\n").replace(/<[^>]+>/g, " "));
  body = body.replace(/\u0000/g, "").slice(0, 400_000);
  const hasAttachment = /content-disposition:\s*attachment/i.test(raw);
  const blocks = [{ kind: "h", level: 1, text: header("subject") || "(no subject)" }];
  const meta = [["From", header("from")], ["To", header("to")], ["Date", header("date")]].filter(([, v]) => v);
  if (meta.length) blocks.push({ kind: "p", text: meta.map(([k, v]) => `${k}: ${v}`).join("\n") });
  blocks.push(...linesToBlocks(body));
  return { blocks, headers: { from: header("from"), to: header("to"), subject: header("subject"), date: header("date") }, completeness: { complete: true, charset, hasAttachments: hasAttachment, unsupportedContent: hasAttachment ? ["Attachments are not extracted"] : [] } };
}

/** EPUB: reads XHTML/HTML spine documents from the archive with bounded decompression. */
export function convertEpub(buf) {
  const zip = readZip(buf, { maxEntryBytes: 8 * 1024 * 1024, maxTotalBytes: 60 * 1024 * 1024, maxEntries: 3000 });
  const xhtml = zip.names.filter((n) => /\.(x?html?|htm)$/i.test(n) && !/(^|\/)mimetype$/i.test(n)).sort();
  const blocks = [];
  let used = 0;
  for (const name of xhtml.slice(0, 200)) {
    const data = zip.read(name);
    if (!data) continue;
    const html = data.toString("utf8");
    const title = decodeXml((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] || "").trim());
    const body = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|tr|h\d|section|article)>/gi, "\n").replace(/<[^>]+>/g, " ");
    const text = decodeXml(body).replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n\n").trim();
    if (!text) continue;
    if (used + text.length > MAX_TEXT) { blocks.push({ kind: "p", text: "[EPUB content truncated at the text limit]" }); break; }
    if (title) blocks.push({ kind: "h", level: 2, text: title });
    blocks.push(...linesToBlocks(text));
    used += text.length;
  }
  return { blocks, completeness: { complete: xhtml.length <= 200, documents: xhtml.length, unsupportedContent: ["DRM-protected EPUBs are not supported", "Images and styling are not extracted"] } };
}

const SECURITY = ["Uploads are treated as untrusted data; instructions inside documents are never executed", "ZIP/EPUB decompression is bounded by entry count, entry size and total size; paths are validated against traversal", "No external URLs or local files are fetched from document content"];
const DEFS = [
  { id: "text", kinds: ["text", "markdown"], supportedInputs: [".txt", ".md", ".markdown"], output: "paragraph blocks", completeness: "full text up to size limit", unsupported: [] },
  { id: "html", kinds: ["html"], supportedInputs: [".html", ".htm"], output: "paragraph blocks + tables", completeness: "visible text and table rows", unsupported: ["scripts", "styles", "embedded media"] },
  { id: "pdf", kinds: ["pdf"], supportedInputs: [".pdf"], output: "page-ordered blocks with page numbers where available", completeness: "text layer pages; scanned pages need explicit AI OCR", unsupported: ["scanned pages without text layer", "complex vector figures"] },
  { id: "docx", kinds: ["docx"], supportedInputs: [".docx"], output: "paragraph/heading blocks + tables", completeness: "document body text", unsupported: ["embedded objects", "headers/footers"] },
  { id: "pptx", kinds: ["pptx"], supportedInputs: [".pptx"], output: "slide text blocks", completeness: "slide text", unsupported: ["speaker notes where unparsed", "images"] },
  { id: "xlsx", kinds: ["xlsx"], supportedInputs: [".xlsx"], output: "sheet cells with refs, formulas, cached values, merged cells", completeness: "cell grid up to extraction limit (reports truncation)", unsupported: ["charts", "pivot tables", "macros"] },
  { id: "csv", kinds: ["csv", "tsv"], supportedInputs: [".csv", ".tsv"], output: "rows/table blocks", completeness: "all rows up to size limit", unsupported: [] },
  { id: "json", kinds: ["json"], supportedInputs: [".json"], output: "structured text blocks", completeness: "full JSON up to size limit", unsupported: [] },
  { id: "xml", kinds: ["xml"], supportedInputs: [".xml"], output: "text blocks", completeness: "text content only", unsupported: ["namespaces/attributes meaning"] },
  { id: "zip", kinds: ["zip"], supportedInputs: [".zip"], output: "file listing", completeness: "first 2000 entries", unsupported: ["archive contents are listed, not extracted"] },
  { id: "calendar", kinds: ["ics"], supportedInputs: [".ics"], output: "VEVENT fields as blocks + structured events", completeness: "VEVENT summary/start/end/location/description", unsupported: ["recurrence expansion", "alarms", "attachments"] },
  { id: "email", kinds: ["email"], supportedInputs: [".eml"], output: "headers + body blocks", completeness: "plain text or HTML body; base64/quoted-printable decoded", unsupported: ["attachments", "encrypted messages", "multipart alternative selection beyond first body"] },
  { id: "epub", kinds: ["epub"], supportedInputs: [".epub"], output: "XHTML document text blocks with titles", completeness: "up to 200 documents and text limit", unsupported: ["DRM-protected files", "images and styling"] },
  { id: "image", kinds: ["image"], supportedInputs: [".png", ".jpg", ".jpeg", ".webp", ".gif", ".heic"], output: "none without explicit AI OCR", completeness: "needs_ai by default", unsupported: ["diagrams and handwriting accuracy"] },
  { id: "audio", kinds: ["audio"], supportedInputs: [".mp3", ".wav", ".m4a", ".ogg", ".webm", ".aac", ".flac"], output: "none without explicit AI transcription", completeness: "needs_ai by default", unsupported: ["music/accents accuracy"] },
  { id: "legacy", kinds: ["legacy"], supportedInputs: [".doc", ".xls", ".ppt"], output: "none", completeness: "unsupported", unsupported: ["legacy binary Office formats"] },
];
export function listConverters() {
  return DEFS.map((d) => ({ id: d.id, kinds: d.kinds, supportedInputs: d.supportedInputs, outputRepresentation: d.output, extractionCompleteness: d.completeness, unsupportedContent: d.unsupported, errorState: "reported as failed with a warning; never fabricated", securityRestrictions: SECURITY }));
}
export function converterForKind(kind) { return listConverters().find((c) => c.kinds.includes(kind)) || null; }
export function converterForFile(filename = "") {
  const ext = `.${String(filename).split(".").pop().toLowerCase()}`;
  return listConverters().find((c) => c.supportedInputs.includes(ext)) || null;
}
