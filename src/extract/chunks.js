// v3.16.1 Chunk-level document index: chunk records stay linked to the exact source file version and carry
// page, section/heading, sheet name, cell range and source offsets where the extractor provides them.
// Never invents page numbers or sheet references: missing metadata is stored as null.
import { sha256 } from "../agents/schema.js";

const clip = (v, n) => String(v ?? "").slice(0, n);
const MAX_CHUNKS = 600;
const DEFAULT_CHUNK_CHARS = 1200;

function pushChunk(out, base, fields) {
  if (out.length >= MAX_CHUNKS) return;
  const text = String(fields.text || "").trim();
  if (!text) return;
  out.push({
    chunkId: `${base.documentId}:c${out.length}`, documentId: base.documentId, projectId: base.projectId || null, fileVersion: base.fileVersion ?? 1,
    index: out.length, page: fields.page ?? null, section: fields.section || "", sheetName: fields.sheetName || null, cellRange: fields.cellRange || null,
    sourceOffsets: fields.sourceOffsets || null, text: clip(text, 4000), extractionStatus: base.extractionStatus || "extracted", contentHash: sha256(text),
  });
}

/** Splits long text on sentence/paragraph boundaries into bounded pieces. */
function splitText(text, maxChars) {
  const s = String(text || "");
  if (s.length <= maxChars) return s.trim() ? [s] : [];
  const pieces = [];
  let rest = s;
  while (rest.length > maxChars && pieces.length < 40) {
    let cut = rest.lastIndexOf("\n", maxChars);
    if (cut < maxChars * 0.4) cut = rest.lastIndexOf(". ", maxChars);
    if (cut < maxChars * 0.4) cut = maxChars;
    pieces.push(rest.slice(0, cut + 1).trim());
    rest = rest.slice(cut + 1).trimStart();
  }
  if (rest.trim()) pieces.push(rest.trim());
  return pieces;
}

/**
 * Builds chunk records from an extraction result ({ blocks, sheets, text, status, kind }).
 * meta: { documentId, projectId, fileVersion, chunkChars? }
 */
export function buildChunks(extraction, meta = {}) {
  const ex = extraction || {};
  const base = { documentId: String(meta.documentId || ex.documentId || "document"), projectId: meta.projectId || null, fileVersion: meta.fileVersion ?? 1, extractionStatus: ex.status || "extracted" };
  const maxChars = Math.max(300, Math.min(4000, Number(meta.chunkChars) || DEFAULT_CHUNK_CHARS));
  const out = [];
  // Spreadsheet chunks: one or more chunks per sheet with real sheet name and cell ranges only when present.
  if (Array.isArray(ex.sheets) && ex.sheets.length) {
    for (const sheet of ex.sheets) {
      const cells = Array.isArray(sheet.cells) ? sheet.cells : [];
      if (!cells.length) continue;
      let buf = [], bufChars = 0, firstRef = "", lastRef = "";
      const flush = () => {
        if (!buf.length) return;
        pushChunk(out, base, { text: buf.join("\n"), sheetName: sheet.name || null, section: sheet.name || "", cellRange: firstRef ? (firstRef === lastRef ? firstRef : `${firstRef}:${lastRef}`) : null, sourceOffsets: null });
        buf = []; bufChars = 0; firstRef = ""; lastRef = "";
      };
      for (const c of cells) {
        const line = `${c.ref || ""}${c.formula && c.cached ? ` =${c.formula} (cached ${c.cached})` : c.formula ? ` =${c.formula}` : ""}: ${c.display ?? c.value ?? ""}`.trim();
        if (bufChars + line.length + 1 > maxChars) flush();
        if (!firstRef) firstRef = c.ref || "";
        if (c.ref) lastRef = c.ref;
        buf.push(line); bufChars += line.length + 1;
      }
      flush();
    }
    if (out.length) return out;
  }
  // Block/text chunks with heading tracking, page numbers where the extractor supplied them and offsets.
  const blocks = Array.isArray(ex.blocks) && ex.blocks.length ? ex.blocks : [{ kind: "p", text: String(ex.text || "") }];
  let section = "", page = null, buf = "", bufStart = null, offset = 0, startPage = null, pagesSeen = new Set();
  const flushBuf = () => {
    for (const piece of splitText(buf, maxChars)) {
      pushChunk(out, base, { text: piece, page: startPage, section, sourceOffsets: bufStart != null ? { start: bufStart, end: bufStart + piece.length } : null });
      pagesSeen.add(startPage);
      startPage = page;
    }
    buf = ""; bufStart = null; startPage = page;
  };
  for (const b of blocks) {
    let blockText = "";
    if (b.kind === "h") {
      flushBuf();
      section = String(b.text || "").slice(0, 200);
      blockText = `${"#".repeat(b.level || 2)} ${b.text || ""}`;
    } else if (Array.isArray(b.rows)) blockText = b.rows.map((r) => (Array.isArray(r) ? r.join(" | ") : String(r ?? ""))).join("\n");
    else if (Array.isArray(b.tables)) blockText = b.tables.map((t) => t.map((r) => r.join(" | ")).join("\n")).join("\n\n");
    else blockText = String(b.text ?? "");
    if (b.page != null && b.page !== page) { if (buf) flushBuf(); page = Number(b.page) || null; if (startPage == null) startPage = page; }
    if (!blockText) continue;
    if (buf && buf.length + blockText.length + 1 > maxChars) flushBuf();
    if (bufStart == null) bufStart = offset;
    buf = buf ? `${buf}\n${blockText}` : blockText;
    offset += blockText.length + 1;
  }
  flushBuf();
  return out;
}

const STOP = new Set("the and for are but not you all any can had her was one our out has have this that with from they will would there their what about which when where how why into than then them these those over under more most some such only also very just".split(" "));
const terms = (q) => [...new Set(String(q || "").toLowerCase().split(/[^a-z0-9_]+/).filter((w) => w.length >= 3 && !STOP.has(w)))].slice(0, 12);

/**
 * Bounded hybrid retrieval over stored chunks: exact keyword + weighted term + metadata filter + recency.
 * Strict token budget; returns citations with file name, page/sheet, section, version and chunk id.
 */
export function retrieveChunks(chunks, query, { maxChunks = 6, maxTokens = 2000, fileMeta = new Map() } = {}) {
  const q = terms(query);
  const budgetTokens = Math.max(100, Number(maxTokens) || 2000);
  const scored = [];
  for (const c of chunks) {
    if (!c || !c.text) continue;
    const hay = `${c.text} ${c.section || ""} ${c.sheetName || ""}`.toLowerCase();
    let score = 0, method = "none";
    if (!q.length) { score = 0.5; method = "recent"; }
    else {
      const exact = q.filter((t) => hay.includes(t));
      if (exact.length) {
        method = "keyword";
        for (const t of q) {
          if (!hay.includes(t)) continue;
          score += 1;
          const occurrences = (hay.match(new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g")) || []).length;
          score += Math.min(2, occurrences * 0.25);
          if (String(c.section || "").toLowerCase().includes(t) || String(c.sheetName || "").toLowerCase().includes(t)) score += 0.5;
        }
        score = score / q.length;
      }
    }
    if (score > 0) scored.push({ c, score, method, confidence: score >= 0.75 ? "high" : score >= 0.4 ? "medium" : "low" });
  }
  scored.sort((a, b) => b.score - a.score || String(b.c.fileVersion || "").localeCompare(String(a.c.fileVersion || "")) || (a.c.index || 0) - (b.c.index || 0));
  const chosen = [];
  let tokens = 0;
  for (const s of scored) {
    if (chosen.length >= maxChunks) break;
    const t = Math.ceil(s.c.text.length / 4);
    if (tokens + t > budgetTokens) {
      if (tokens === 0) { const clipped = s.c.text.slice(0, budgetTokens * 4); chosen.push({ ...s, text: clipped, truncated: true }); tokens += Math.ceil(clipped.length / 4); }
      continue;
    }
    chosen.push({ ...s, text: s.c.text, truncated: false }); tokens += t;
  }
  const results = chosen.map(({ c, score, method, confidence, text, truncated }) => {
    const fm = fileMeta.get(c.documentId) || {};
    return {
      documentId: c.documentId, fileName: fm.name || c.documentId, projectId: c.projectId, fileVersion: c.fileVersion, chunkId: c.chunkId,
      page: c.page ?? null, section: c.section || "", sheetName: c.sheetName || null, cellRange: c.cellRange || null,
      excerpt: text, truncated: !!truncated, score: Math.round(score * 100) / 100, confidence, retrievalMethod: method,
      citation: `${fm.name || c.documentId}${c.fileVersion ? ` (v${c.fileVersion})` : ""}${c.page != null ? `, p.${c.page}` : ""}${c.sheetName ? `, sheet "${c.sheetName}"${c.cellRange ? ` ${c.cellRange}` : ""}` : ""}${c.section && c.section !== c.sheetName ? `, §${c.section}` : ""} [${c.chunkId}]`,
    };
  });
  return { results, tokensUsed: tokens, budgetTokens, partial: results.length < scored.length, matched: scored.length };
}
