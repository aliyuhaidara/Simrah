// Shared helpers of the Work tools (builtins.js and moreTools.js).
export const MAX_TEXT = 400_000;
export const clip = (v, n) => String(v ?? "").slice(0, n);
export class ToolError extends Error {}

/* ---------- formatting ---------- */
export function fmt(n, max = 6) {
  if (!Number.isFinite(n)) return String(n);
  const s = Math.abs(n) >= 1e15 || (Math.abs(n) < 1e-6 && n !== 0) ? n.toExponential(6) : n.toLocaleString("en-US", { maximumFractionDigits: max });
  return s === "-0" ? "0" : s;
}
export const money = (n) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const num = (s) => Number(String(s).replace(/,/g, ""));
export const NUM = "-?\\d[\\d,]*(?:\\.\\d+)?|-?\\.\\d+";
/** The text a task works on: what follows a colon or a line break, a fenced block, or the attached files. */
export function subjectOf(text, ctx) {
  const fence = /```[a-z]*\n?([\s\S]*?)```/i.exec(text);
  if (fence) return fence[1].trim();
  const colon = text.search(/:\s*\S/);
  if (colon >= 0) return text.slice(colon + 1).trim();
  const nl = text.indexOf("\n");
  if (nl >= 0 && text.slice(nl).trim()) return text.slice(nl).trim();
  const q = /["“]([\s\S]{3,})["”]/.exec(text);
  if (q) return q[1].trim();
  const files = (ctx?.files || []).filter((f) => f.text);
  if (files.length) return files.map((f) => f.text).join("\n\n");
  return ctx?.prev ? String(ctx.prev) : ""; // the answer of the task before, for "now make it uppercase"
}
export const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const DATE_RE = "\\d{4}-\\d{2}-\\d{2}|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?[A-Za-z]{3,9},?\\s+\\d{4}|[A-Za-z]{3,9}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}|today|tomorrow|yesterday";
export const day0 = (d) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
export function parseDate(s, now) {
  const t = String(s).trim().toLowerCase();
  const base = new Date(day0(now));
  if (t === "today") return base; if (t === "tomorrow") return new Date(+base + 864e5); if (t === "yesterday") return new Date(+base - 864e5);
  let y, m, d, k;
  if ((k = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t))) { y = +k[1]; m = +k[2] - 1; d = +k[3]; }
  else if ((k = /^(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?([a-z]{3,9}),?\s+(\d{4})$/.exec(t))) { d = +k[1]; m = MONTHS.indexOf(k[2].slice(0, 3)); y = +k[3]; }
  else if ((k = /^([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/.exec(t))) { m = MONTHS.indexOf(k[1].slice(0, 3)); d = +k[2]; y = +k[3]; }
  else return null;
  if (m < 0 || m > 11 || d < 1 || d > 31) return null;
  const out = new Date(Date.UTC(y, m, d));
  return out.getUTCMonth() === m && out.getUTCDate() === d ? out : null;
}
export const longDate = (d) => `${DAY_NAMES[d.getUTCDay()]} ${d.getUTCDate()} ${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][d.getUTCMonth()]} ${d.getUTCFullYear()}`;
/* ---------- JSON / CSV ---------- */
export function parseCsv(text) {
  const rows = []; let row = [], cur = "", q = false;
  const s = String(text).replace(/\r\n?/g, "\n");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === "," || c === "\t" || c === ";") { row.push(cur); cur = ""; }
    else if (c === "\n") { row.push(cur); rows.push(row); row = []; cur = ""; }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}
export const csvCell = (v) => { const s = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const mdTable = (rows) => { const head = rows[0], w = head.length; const esc = (c) => String(c ?? "").replace(/\|/g, "\\|").replace(/\n/g, " "); return [`| ${head.map(esc).join(" | ")} |`, `|${" --- |".repeat(w)}`, ...rows.slice(1, 201).map((r) => `| ${Array.from({ length: w }, (_, i) => esc(r[i])).join(" | ")} |`)].join("\n"); };
export const stripAsk = (t) => t.replace(/^\s*(please\s+)?(can you\s+|could you\s+)?(simrah[,:]?\s*)?(?:(?:calculate|compute|work out|figure out|tell me)\s+)?/i, "").replace(/[?.!]+\s*$/, "").trim();
