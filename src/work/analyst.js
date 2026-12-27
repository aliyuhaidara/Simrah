// v3.0 The analyst as one of Simrah Work's own tools, for a message with several jobs and for the AI to call when it is on:
// the same engines and the same answers as on the phone (public/js/work/core.js), from the text of the attached sheets or
// the result of the task before. Its files are an Excel workbook and a presentation outline, saved by the chat.
import "../../public/js/work/engine/insight-engine.js";
import "../../public/js/work/engine/insight-models.js";
import R from "../../public/js/work/engine/recon.js";
import { forAnalyst, plan, tablesFrom, toMarkdown, toSlides, wantsFiles, work } from "../../public/js/work/core.js";
import { sheetFromRows } from "./files.js";
import { ToolError, clip, parseCsv } from "./util.js";

const E = { T: globalThis.InsightEngine, M: globalThis.InsightModels, R };
const cells = (l) => l.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
/** The tables in a text: Markdown tables (how the chat sends a workbook, one under each sheet's heading), CSV or tab-separated rows. */
export function sheetsIn(name, text) {
  const out = [], L = String(text || "").split(/\r?\n/); let head = "", rows = [];
  const end = () => { if (rows.length > 2) out.push({ name: head ? `${name} ${head}` : name, rows }); rows = []; };
  for (const l of L) { if (/^\s*\|.*\|\s*$/.test(l)) { if (!/^[\s|:-]+$/.test(l)) rows.push(cells(l)); } else { end(); const m = /^#{1,4}\s+(.+)/.exec(l); if (m) head = m[1].trim(); } } end();
  if (out.length === 1) out[0].name = name; if (out.length) return out;
  const csv = L.some((l) => l.includes("\t")) ? L.filter((l) => l.trim()).map((l) => l.split("\t").map((c) => c.trim())) : parseCsv(text); return csv.length > 2 && csv[0].length > 1 ? [{ name, rows: csv }] : [];
}
const base = (n) => String(n || "Table").replace(/\.[^.]+$/, "");
const sources = (ctx) => (ctx.files || []).flatMap((f) => sheetsIn(base(f.name), f.text)).concat(ctx.prev && /\|.*\|/.test(ctx.prev) ? sheetsIn("The answer before", ctx.prev) : []);

export const ANALYST = {
  id: "analyst", label: "Data analysis and audit checks", desc: "Analyse the attached spreadsheet with exact figures: overview, totals by any column, monthly trend, forecast the next 6 months, compare groups, what drives a number, unusual rows, repeats, audit the vouchers, Benford, choose a sample, materiality, age the debtors, check a bank statement, reconcile two lists, income statement from a trial balance, clean or combine tables; also as Excel or slides.",
  match(text, ctx) {
    const t = clip(text, 2000).trim(); if (!t || !(ctx.files?.length || ctx.prev)) return null;
    if (!forAnalyst(t, [{ name: "sheet.csv" }]) || /\b(template|fill|populate|translate|email|letter|word document|rename|sort)\b/i.test(t)) return null;
    const tables = tablesFrom(E, sources(ctx)); if (!tables.length) return null;
    const P = plan(E, tables, t); return P.guess ? null : { P, want: wantsFiles(t) };
  },
  run({ P, want }) {
    const W = work(E, P); if (!W.items.length) throw new ToolError(W.left[0] || "Nothing in this table could be worked out.");
    const files = [];
    if (want.sheet) files.push({ kind: "sheet", title: W.title, sheets: W.items.flatMap((it) => [[it.title, it.table?.cols, it.cleaned ? null : it.table?.rows], ...(it.parts || []), ...(it.cleaned ? [["Clean table", it.cleaned.cols.map((c) => c.name), it.cleaned.rows]] : [])]).filter((x) => x[1] && x[2]?.length).slice(0, 12).map(([n, c, r]) => sheetFromRows([c, ...r.map((x) => x.map((v) => (v === null || v === undefined ? "" : typeof v === "string" ? v.replace(/\*\*/g, "") : v)))], { name: String(n).replace(/[^\w ]+/g, " ").slice(0, 28) })) });
    if (want.slides) files.push({ kind: "deck", title: W.title, slides: toSlides(W).map((s) => ({ title: s.title, points: (s.text || "").split("\n").filter(Boolean).concat((s.figs || []).map((f) => `${f.k}: ${f.v}`)), notes: s.notes || "" })) });
    const md = toMarkdown(W); return { summary: W.items.slice(0, 3).map((x) => x.title).join(". "), md, text: md, ...(files.length ? { files } : {}) };
  },
};
