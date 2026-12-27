// v3.0 Simrah Work's analyst: opens the sheets (and bank statements in PDF) someone attached, works the request out with the
// built-in engines of Insight Studio and Audit House (core.js), draws the charts (charts.js), and makes the presentation,
// the report and the workbook. Everything happens on this device, with no AI and no connection.
import { chartSvg } from "./charts.js";
import { followed, forAnalyst, loadEngines, mdTable, plan, tablesFrom, toMarkdown, toSheets, toSlides, wantsFiles, work } from "./core.js";
export { forAnalyst, wantsFiles };

const base = (n) => String(n || "Table").replace(/\.[^.]+$/, "").replace(/\s*\(\d+\)$/, "").replace(/[_-]+(?=\S)/g, " ").replace(/\s+/g, " ").trim().replace(/^[a-z]/, (c) => c.toUpperCase()) || "Table";
const safe = (s) => String(s || "Analysis").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);

/** One attached file → its sheets as rows of text. Old Excel (.xls), new Excel, CSV and PDF lists. */
async function sheetsOf(f, E) {
  const name = base(f.name), blob = f.file || f.blob;
  if (/\.pdf$/i.test(f.name)) { const P = (await import("./engine/statement.js")).default, t = await P.rows(blob); return [{ name, rows: t.rows }]; }
  const buf = await blob.arrayBuffer(), head = new Uint8Array(buf.slice(0, 4)); let sheets;
  if (head[0] === 0xd0 && head[1] === 0xcf) sheets = (await import("../docs/xls.js")).readXls(buf).map((s) => ({ name: s.name, rows: s.rows }));
  else if (head[0] === 0x50 && head[1] === 0x4b) sheets = await E.T.readXLSX(buf);
  else sheets = [{ name, rows: E.T.parseCSV(new TextDecoder().decode(buf)) }];
  const many = sheets.length > 1; return sheets.map((s) => ({ name: many ? `${name} ${s.name}` : name, rows: s.rows }));
}
/** A table typed or pasted into the message: three lines or more, each with the same marks between the columns. */
export function pasted(text) {
  const L = String(text || "").split(/\r?\n/), n = (l) => Math.max(l.split("\t").length, l.split("|").length - 2, l.split(/,(?!\d{3}\b)/).length), at = L.findIndex((l, i) => n(l) >= 2 && L[i + 1] && L[i + 2] && n(L[i + 1]) === n(l) && n(L[i + 2]) === n(l) && /\d/.test(L[i + 1] + L[i + 2])); if (at < 0) return null;
  let z = at; while (z < L.length && n(L[z]) === n(L[at])) z++; if (z - at < 4) return null;
  const rows = L.slice(at, z).filter((l) => !/^[\s|:-]+$/.test(l)).map((l) => (l.includes("\t") ? l.split("\t") : l.includes("|") ? l.trim().replace(/^\||\|$/g, "").split("|") : l.split(/,(?!\d{3}\b)/)).map((c) => c.trim()));
  return { rows, words: [...L.slice(0, at), ...L.slice(z)].join("\n").trim() };
}

/**
 * Works a request out. Returns null when there is no table to work on, or when `sure` is asked for and the words say
 * nothing about it (so the AI, where it is on, can have a go). Otherwise { W, md, title }.
 */
export async function analyse({ text = "", files = [], rows = null, sure = false, before = "", say = () => {}, width = 460 }) {
  say("Opening your table…");
  const E = await loadEngines(), sheets = rows ? [{ name: "Your table", rows }] : [], bad = [];
  for (const f of files) { try { sheets.push(...await sheetsOf(f, E)); } catch (e) { bad.push(`${f.name}: ${e.message}`); } }
  const tables = tablesFrom(E, sheets); if (!tables.length) { if (bad.length && !sure) throw new Error(bad[0]); return null; }
  const full = before ? followed(E, tables, before, text) : "", q = full || text; // v3.4 "and Kaduna?"
  const P = plan(E, tables, q); if (sure && P.guess) return null;
  say("Working out the figures…"); await new Promise((r) => setTimeout(r, 20));
  const W = work(E, P); if (!W.items.length) { if (sure) return null; throw new Error(W.left[0] || "Nothing in this table could be worked out."); }
  W.left.push(...bad); return { E, W, q, title: W.title, md: toMarkdown(W, (it) => chartSvg(it.chart, { width, title: it.title })) };
}

/* ---------- the files ---------- */
const png = (svg, k = 2) => new Promise((ok) => {
  const m = /width="(\d+)" height="(\d+)"/.exec(svg), i = new Image(); i.onerror = () => ok(null);
  i.onload = () => { const c = document.createElement("canvas"); c.width = m[1] * k; c.height = m[2] * k; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height); ok({ url: c.toDataURL("image/png"), w: +m[1], h: +m[2] }); };
  i.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
});
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"), rich = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
const today = () => new Date().toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" });
/** The report as a page: what was found, each result with its chart and table, how sure it is, and what to check. */
export async function reportHtml(R, { by = "" } = {}) {
  const { W } = R, { mdToHtml } = await import("../docs/officeio.js"), tab = (c, r, n = 25) => mdToHtml(mdTable(c, r, n)), out = [`<h1>${esc(W.title)}</h1>`, `<p>${esc([by && `Prepared for ${by}`, today()].filter(Boolean).join(", "))}</p>`];
  const main = W.items.slice(0, 6); if (main.length > 1) out.push("<h2>In short</h2>", `<ul>${main.slice(main[0].points?.length ? 1 : 0).map((x) => `<b>${esc(x.title)}.</b> ${esc(x.lead.split(/(?<=[.!?])\s+/)[0])}`).map((x) => `<li>${x}</li>`).join("")}</ul>`);
  for (const it of W.items) {
    out.push(`<h2>${esc(it.title)}</h2>`, `<p>${rich(it.lead)}</p>`); if (it.points?.length) out.push(`<ul>${it.points.map((x) => `<li>${rich(x)}</li>`).join("")}</ul>`);
    const g = it.chart && await png(chartSvg(it.chart, { width: 640, title: it.title })); if (g) out.push(`<p><img src="${g.url}" width="${Math.min(600, g.w)}" alt="${esc(it.title)}"></p>`);
    if (it.table?.rows.length) out.push(tab(it.table.cols, it.table.rows)); for (const [n, c, r, , how] of it.parts || []) out.push(`<h3>${esc(n)}</h3>`, tab(c, r, how === "statement" ? 80 : 25));
    const note = [it.sure, it.care].filter(Boolean).join(" "); if (note) out.push(`<p><i>${esc(note)}</i></p>`);
  }
  const Q = W.items.flatMap((x) => x.quality || []).concat(W.table?.notes || [], W.left); if (Q.length) out.push("<h2>About the data</h2>", `<ul>${Q.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`);
  return out.join("\n");
}
const LIGHT = { dark: false, bg: "FFFFFF", brand: "0B2A5B", ink: "0B2A5B", text: "33475B", mute: "5B6B80", line: "E3E8ED", panel: "EDF3FA", series: ["257DE0", "F47230", "00B894", "F2A600", "EE7FAC", "008A17", "6A4CE2"], coverInk: "0B2A5B", coverMute: "5B6B80" };
async function logo() { try { const { LOGO } = await import("../poweredBy.js"), r = await fetch(LOGO.wide); if (r.ok) return { data: new Uint8Array(await r.arrayBuffer()), ratio: 1 / LOGO.ratio }; } catch { /* the words in the foot still say it */ } return null; }

/** The files asked for: want = { slides, report, sheet } → [{ name, blob }], and the report as a document in Simrah Docs. */
export async function makeFiles(R, want, { by = "", say = () => {} } = {}) {
  const { E, W } = R, name = safe(W.title), files = []; let office = null;
  if (want.slides) {
    say("Making the presentation…"); const { CAPTION } = await import("../poweredBy.js"), L = await logo();
    const bytes = E.T.toPPTX({ slides: toSlides(W, { by, date: today() }), footer: `${W.title}. ${CAPTION}`, ...(L ? { logo: L } : {}), colors: LIGHT });
    files.push({ name: `${name}.pptx`, blob: new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" }) });
  }
  if (want.report) {
    say("Writing the report…"); const O = await import("../docs/office.js"), IO = await import("../docs/officeio.js"), html = await reportHtml(R, { by }), box = document.createElement("div");
    O.adopt(box, html); box.querySelector("h1")?.remove(); box.querySelector("p")?.remove(); /* the Word file has its own title block */ files.push({ name: `${name}.docx`, blob: await IO.htmlToDocx(box, { title: W.title, brand: true, forWhom: by }) });
    try { const f = await O.createOfficeFile("write", { title: W.title, html }); office = { id: f.id, kind: f.kind, title: f.title }; } catch { /* the Word file still works */ }
  }
  if (want.sheet) { say("Making the workbook…"); files.push({ name: `${name}.xlsx`, blob: new Blob([toSheets(E, W)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }) }); }
  return { files, office };
}
