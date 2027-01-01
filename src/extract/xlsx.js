// Spreadsheet extraction for the shared document-intelligence subsystem (XLSX via ZIP+XML, CSV/TSV).
// Keeps coordinates, formulas, cached values, merged cells, hidden sheets and row/column flags; never fabricates cells.
import { decodeXml, readZip } from "./zip.js";

const MAX_CELLS = 200_000;
const attrs = (s) => Object.fromEntries([...String(s).matchAll(/([\w:]+)="([^"]*)"/g)].map((m) => [m[1], decodeXml(m[2])]));
const textNodes = (xml) => [...String(xml).matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => decodeXml(m[1])).join("");
export function colNumber(ref) {
  const m = /^([A-Z]+)/i.exec(String(ref || ""));
  if (!m) return 0;
  let n = 0;
  for (const ch of m[1].toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}
export const cellRef = (row, col) => {
  let s = "", n = Number(col);
  while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
  return `${s}${Number(row)}`;
};
const relTarget = (target) => {
  let t = String(target || "").replace(/\\/g, "/");
  if (t.startsWith("/")) t = t.slice(1);
  else if (!t.startsWith("xl/")) t = `xl/${t}`;
  return t.replace(/\/\.\//g, "/");
};

/** Extracts every worksheet of an XLSX file with coordinates, formulas and cached values. */
export function extractXlsx(buf) {
  const zip = readZip(buf, { maxEntryBytes: 40 * 1048576, maxTotalBytes: 160 * 1048576, maxEntries: 5000 });
  const wbXml = zip.text("xl/workbook.xml");
  if (!wbXml) throw new Error("This spreadsheet has no workbook.");
  const relsXml = zip.text("xl/_rels/workbook.xml.rels") || "";
  const rels = new Map();
  for (const m of relsXml.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const a = attrs(m[1]);
    if (a.Id && a.Target) rels.set(a.Id, relTarget(a.Target));
  }
  const sharedXml = zip.text("xl/sharedStrings.xml") || "";
  const shared = [];
  for (const m of sharedXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) shared.push(textNodes(m[1]));

  const sheets = [], blocks = [];
  let cellsSeen = 0, truncated = false;
  const sheetTags = [...wbXml.matchAll(/<sheet\b([^>]*)\/?>/g)].map((m) => attrs(m[1]));
  sheetTags.forEach((s, idx) => {
    const name = s.name || `Sheet ${idx + 1}`;
    const hidden = s.state === "hidden" || s.state === "veryHidden";
    const rid = s["r:id"] || s.id || "";
    const path = rels.get(rid) || `xl/worksheets/sheet${idx + 1}.xml`;
    const xml = zip.text(path);
    if (!xml) { sheets.push({ name, index: idx + 1, hidden, missing: true, rows: 0, columns: 0, cells: [], mergedCells: [], formulaCount: 0, cachedCount: 0 }); return; }
    const cols = new Map();
    for (const m of xml.matchAll(/<col\b([^>]*)\/?>/g)) {
      const a = attrs(m[1]); const min = Number(a.min) || 1, max = Number(a.max) || min;
      for (let c = min; c <= Math.min(max, 500); c++) if (a.hidden === "1" || a.hidden === "true") cols.set(c, true);
    }
    const mergedCells = [...xml.matchAll(/<mergeCell\b([^>]*)\/?>/g)].map((m) => attrs(m[1]).ref).filter(Boolean);
    const cells = [], hiddenRows = [];
    let maxRow = 0, maxCol = 0, formulaCount = 0, cachedCount = 0;
    for (const rm of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const ra = attrs(rm[1] || "");
      const rowNo = Number(ra.r) || (maxRow + 1);
      if (ra.hidden === "1" || ra.hidden === "true") hiddenRows.push(rowNo);
      const body = rm[2] || "";
      let colCursor = 0;
      for (const cm of body.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        if (cellsSeen >= MAX_CELLS) { truncated = true; break; }
        const ca = attrs(cm[1]);
        const ref = ca.r || "";
        const row = ref ? Number(/\d+/.exec(ref)?.[0] || rowNo) : rowNo;
        const col = ref ? colNumber(ref) : ++colCursor;
        if (!ref) colCursor = col;
        const inner = cm[2] || "";
        const type = ca.t || "n";
        const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(inner);
        const fMatch = /<f\b[^>]*>([\s\S]*?)<\/f>/.exec(inner);
        const formula = fMatch ? decodeXml(fMatch[1]).trim() : "";
        const raw = vMatch ? decodeXml(vMatch[1]) : "";
        let value;
        if (type === "s") value = shared[Number(raw)] ?? "";
        else if (type === "inlineStr") value = textNodes(inner);
        else if (type === "b") value = raw === "1" ? true : raw === "0" ? false : raw;
        else if (type === "str" || type === "e") value = raw;
        else if (raw === "") value = "";
        else { const n = Number(raw); value = Number.isFinite(n) ? n : raw; }
        if (formula) formulaCount++;
        if (formula && raw !== "") cachedCount++;
        const display = value === "" || value == null ? "" : String(value);
        if (display !== "" || formula) cells.push({ ref: ref || cellRef(row, col), row, col, type, value, formula: formula || "", cached: formula ? raw : "", display, hiddenCol: !!cols.get(col) });
        cellsSeen++;
        if (row > maxRow) maxRow = row;
        if (col > maxCol) maxCol = col;
      }
      if (truncated) break;
    }
    const sheet = { name, index: idx + 1, hidden, rows: maxRow, columns: maxCol, cells, mergedCells, hiddenRows, formulaCount, cachedCount, truncated };
    sheets.push(sheet);
    blocks.push({ kind: "h", level: 2, text: `${name}${hidden ? " (hidden)" : ""}`, sheet: name, hidden });
    const byRow = new Map();
    for (const c of cells) { if (!byRow.has(c.row)) byRow.set(c.row, []); byRow.get(c.row).push(c); }
    for (const row of [...byRow.keys()].sort((a, b) => a - b)) {
      const rowCells = byRow.get(row).sort((a, b) => a.col - b.col);
      const parts = rowCells.map((c) => {
        const shown = c.display !== "" ? c.display : c.formula ? `=${c.formula}` : "";
        return `${c.ref}=${shown}${c.formula && c.display !== "" ? ` (formula =${c.formula})` : ""}`;
      }).filter((x) => !x.endsWith("="));
      if (parts.length) blocks.push({ kind: "p", text: parts.join(" | "), sheet: name, row });
    }
    if (mergedCells.length) blocks.push({ kind: "p", text: `Merged cells: ${mergedCells.join(", ")}`, sheet: name });
  });
  return { blocks, sheets, completeness: { sheets: sheets.length, completeSheets: sheets.filter((s) => !s.missing).length, cells: cellsSeen, truncated } };
}

export function extractCsv(text, { delimiter = null } = {}) {
  const s = String(text).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const detect = delimiter || (s.split("\n")[0].includes("\t") ? "\t" : s.split("\n")[0].includes(";") && !s.split("\n")[0].includes(",") ? ";" : ",");
  const rows = [];
  let row = [], cur = "", q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === detect) { row.push(cur); cur = ""; }
    else if (c === "\n") { row.push(cur); rows.push(row); row = []; cur = ""; }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  const allRows = rows.filter((r) => r.some((c) => c.trim() !== ""));
  const truncated = allRows.length > 50000;
  const kept = truncated ? allRows.slice(0, 50000) : allRows;
  const blocks = [{ kind: "table", rows: kept, delimiter: detect }];
  kept.forEach((r, i) => {
    const parts = r.map((c, j) => `${cellRef(i + 1, j + 1)}=${c}`).filter((x) => !x.endsWith("="));
    if (parts.length) blocks.push({ kind: "p", text: parts.join(" | ") });
  });
  return { blocks, sheets: [{ name: "CSV", rows: kept.length, columns: Math.max(0, ...kept.map((r) => r.length)), cells: kept.flatMap((r, i) => r.map((v, j) => ({ ref: cellRef(i + 1, j + 1), row: i + 1, col: j + 1, value: v, display: String(v) }))) }], completeness: { sheets: 1, rows: kept.length, totalRows: allRows.length, truncated } };
}

export function extractJson(text) {
  let data;
  try { data = JSON.parse(text); } catch (e) { throw new Error(`This JSON file is not valid: ${e.message}`); }
  const lines = [];
  const walk = (v, path, depth) => {
    if (lines.length > 5000) return;
    if (v && typeof v === "object" && depth < 6) {
      if (Array.isArray(v)) { lines.push(`${path || "$"} [${v.length} items]`); v.slice(0, 200).forEach((x, i) => walk(x, `${path}[${i}]`, depth + 1)); }
      else { for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k, depth + 1); }
    } else lines.push(`${path}: ${typeof v === "string" ? `"${v}"` : v === null ? "null" : typeof v === "object" ? "[object]" : String(v)}`);
  };
  walk(data, "", 0);
  return { blocks: lines.map((t) => ({ kind: "p", text: t })), data, completeness: { truncated: lines.length > 5000 } };
}
