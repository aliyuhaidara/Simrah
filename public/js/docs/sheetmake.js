// v3.4 A small sheet builder shared by the server (Simrah Work) and the phone (documents she writes herself): cells, look and
// column widths in the shape Simrah Sheets opens and saves as .xlsx. Moved out of src/work/files.js. Pure.
const clean = (v, n) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0, n);
export const COLS = (i) => { let s = ""; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
export const ref = (c, r) => `${COLS(c)}${r}`;

/* ---------- a sheet, built cell by cell ---------- */
export const S = {
  title: { b: 1, sz: 20, tc: "#0f766e" }, sub: { tc: "#64748b", i: 1 }, head: { b: 1, bg: "#0f766e", tc: "#ffffff" },
  total: { b: 1, bg: "#ecfeff" }, input: { bg: "#fefce8" }, label: { b: 1 }, kpi: { b: 1, sz: 16, tc: "#0f766e" }, note: { tc: "#64748b" },
};
export class Sheet {
  constructor(name, widths = []) { this.name = String(name).slice(0, 31); this.cells = {}; this.fmt = {}; this.widths = {}; this.maxR = 0; this.maxC = 0; widths.forEach((w, i) => { this.widths[i] = w; }); }
  put(c, r, v, f) { const k = ref(c, r); if (v !== undefined && v !== null && v !== "") this.cells[k] = v; if (f) this.fmt[k] = { ...(this.fmt[k] || {}), ...f }; this.maxR = Math.max(this.maxR, r); this.maxC = Math.max(this.maxC, c + 1); return this; }
  row(r, values, f, c0 = 0) { values.forEach((v, i) => this.put(c0 + i, r, v, f)); return this; }
  style(c, r, f) { return this.put(c, r, undefined, f); }
  model() { return { name: this.name, cells: this.cells, fmt: this.fmt, widths: this.widths, rows: Math.max(40, this.maxR + 10), cols: Math.max(8, this.maxC + 1) }; }
}
const FORMULA = /^=[A-Za-z0-9_().,:;$+\-*/^%&<>=" !'?₦]*$/;
/** rows (2-D, first row = headers) → one sheet. A string starting with = is a formula (unsafe ones are dropped to text). */
export function sheetFromRows(rows, { name = "Sheet1", money: mc = [], percent: pc = [] } = {}) {
  const s = new Sheet(clean(name, 31).replace(/[\\/?*[\]:']/g, " ").trim() || "Sheet1");
  const R = (Array.isArray(rows) ? rows : []).slice(0, 500).map((r) => (Array.isArray(r) ? r : [r]).slice(0, 26));
  const moneyCols = new Set(mc.map((c) => (typeof c === "number" ? c : c.toUpperCase().charCodeAt(0) - 65))), pctCols = new Set(pc.map((c) => (typeof c === "number" ? c : c.toUpperCase().charCodeAt(0) - 65)));
  R.forEach((row, i) => row.forEach((v, j) => {
    let val = v; if (val === null || val === undefined) val = "";
    if (typeof val === "string" && val.startsWith("=") && !FORMULA.test(val)) val = val.replace(/^=+/, "");
    if (typeof val === "number" && !Number.isFinite(val)) val = "";
    const f = i === 0 ? S.head : { ...(moneyCols.has(j) ? { f: "money" } : {}), ...(pctCols.has(j) ? { f: "percent" } : {}) };
    s.put(j, i + 1, typeof val === "string" ? clean(val, 2000) : val, Object.keys(f).length ? f : undefined);
    s.widths[j] = Math.max(s.widths[j] || 90, Math.min(300, 28 + String(val).length * 8));
  }));
  return s.model();
}
