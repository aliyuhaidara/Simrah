import { parentPort, workerData } from "node:worker_threads";
import { DatabaseSync } from "node:sqlite";

const sql = String(workerData?.sql || "").trim();
function splitStatements(text) {
  const out = []; let start = 0, quote = "", line = false, block = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i], n = text[i + 1];
    if (line) { if (c === "\n") line = false; continue; }
    if (block) { if (c === "*" && n === "/") { block = false; i++; } continue; }
    if (quote) { if (c === quote && text[i + 1] === quote) { i++; continue; } if (c === quote) quote = ""; continue; }
    if (c === "-" && n === "-") { line = true; i++; continue; }
    if (c === "/" && n === "*") { block = true; i++; continue; }
    if (["'", '"', "`"].includes(c)) { quote = c; continue; }
    if (c === "[") { quote = "]"; continue; }
    if (c === ";") { if (text.slice(start, i).trim()) out.push(text.slice(start, i).trim()); start = i + 1; }
  }
  if (text.slice(start).trim()) out.push(text.slice(start).trim()); return out;
}
try {
  if (!sql || sql.length > 24_000) throw new Error("Enter SQL under 24 KB.");
  if (/\b(?:ATTACH|DETACH|PRAGMA|VACUUM|LOAD_EXTENSION|VIRTUAL)\b/i.test(sql)) throw new Error("That SQL command is unavailable in the isolated SIMCODE database.");
  const db = new DatabaseSync(":memory:", { allowExtension: false, enableForeignKeyConstraints: true });
  try {
    const results = []; let totalRows = 0;
    for (const part of splitStatements(sql).slice(0, 100)) {
      const statement = db.prepare(part);
      if (/^\s*(?:SELECT|VALUES|EXPLAIN)\b/i.test(part) || /^\s*WITH\b[\s\S]*\)\s*(?:SELECT|VALUES)\b/i.test(part)) {
        const rows = []; for (const row of statement.iterate()) {
          if (totalRows >= 200) break;
          rows.push(Object.fromEntries(Object.entries(row).map(([k, v]) => [String(k).slice(0, 100), typeof v === "string" ? v.slice(0, 2000) : v instanceof Uint8Array ? `[binary ${v.byteLength} bytes]` : v]))); totalRows++;
        }
        results.push({ rows, truncated: totalRows >= 200 });
      }
      else { const run = statement.run(); results.push({ changes: Number(run.changes || 0), lastInsertRowid: String(run.lastInsertRowid ?? "") }); }
    }
    if (!results.length) throw new Error("Enter at least one SQL statement.");
    parentPort.postMessage({ ok: true, result: { statements: results } });
  } finally { db.close(); }
} catch (error) { parentPort.postMessage({ ok: false, error: String(error?.message || error).slice(0, 500) }); }
