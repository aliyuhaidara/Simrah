// v2.35 Simrah Office (inside Simrah Docs): Writer (.docx .txt .md .html), Sheets (.xlsx .csv) and Slides (.pptx).
// Built after reviewing WPS Office: no adverts, no account, no paywalled export, nothing uploaded, a ~60 KB download
// that opens instantly and works offline, and Simrah (optional) to improve, shorten, translate or continue writing.
// Files are kept on the phone (IndexedDB), autosaved, and open/save as real Word, Excel and PowerPoint files.
import { api } from "../api.js";
import { go, state } from "../main.js";
import { h, icon, toast, sheet, confirmDialog } from "../ui.js";
import { docStore, newId } from "./store.js";
import { docxToHtml, htmlToDocx, mdToHtml, htmlToMd, xlsxToBook, bookToXlsx, csvOf, pptxToDeck, deckToPptx } from "./officeio.js";
import { workbook, formatValue, colName, colIndex, parseRef, refName, FUNCTIONS, hasMoreFunctions, loadMoreFunctions, unknownFunctions } from "./sheetcalc.js";
import { parseCsv } from "./reader.js";
import { makePdf } from "./pdfkit.js";
import { typeset, canvasOf, toBlob, decode, toCanvas } from "./imaging.js";
import { LAYOUT_INFO, baseLayout, flatDeck, slideCommand, deckFromText } from "./slidesbrain.js";
import { sheetCommand } from "./sheetbrain.js";
import { writeLocal } from "./writebrain.js";
import { openAssistant } from "./simrahbar.js";
import { portraitBytes, badgeBytes } from "./brand.js";

const V = "3.0.0";
export const OFFICE_ACCEPT = ".docx,.dotx,.txt,.md,.markdown,.html,.htm,.xlsx,.xlsm,.csv,.tsv,.pptx,.ppsx";
const store = () => docStore(state.user?.id || "guest");
const LANGS_W = ["English", "Hausa", "Yoruba", "Igbo", "Nigerian Pidgin", "Arabic", "French", "Fulfulde", "Kanuri", "Igala", "Swahili", "Portuguese", "Spanish", "Chinese", "German", "Hindi", "Amharic", "Somali", "Zulu", "Twi", "Wolof"];
async function readIndex(S) { try { const b = await S.blob("office:index"); return b ? JSON.parse(await b.text()) : []; } catch { return []; } }
export async function listOffice() { return (await readIndex(store())).sort((a, b) => b.updated - a.updated); }
async function load(S, id) { const b = await S.blob(`office:${id}`); return b ? JSON.parse(await b.text()) : null; }
async function save(S, f) {
  f.updated = Date.now();
  await S.putBlob(`office:${f.id}`, new Blob([JSON.stringify(f)], { type: "application/json" }));
  const idx = (await readIndex(S)).filter((x) => x.id !== f.id); idx.unshift({ id: f.id, kind: f.kind, title: f.title, updated: f.updated });
  await S.putBlob("office:index", new Blob([JSON.stringify(idx.slice(0, 500))], { type: "application/json" }));
}
/** v2.38 for Simrah Chat: make an Office file in the background (blank, a template, or given content) and keep it. */
export async function createOfficeFile(kind, { template = "", title = "", html = "", deck = null, sheets = null } = {}) {
  const f = blank(kind, template);
  if (title) f.title = title.slice(0, 120);
  if (html && kind === "write") f.data.html = html;
  if (deck && kind === "slides") f.data = { theme: deck.theme || "simrah", slides: deck.slides.map((s, i) => ({ id: newId("s"), layout: LAYOUT_INFO.some((l) => l.id === s.layout) ? s.layout : i ? "bullets" : "title", title: String(s.title || "").slice(0, 200), body: String(s.body || (Array.isArray(s.points) ? s.points.join("\n") : "")).slice(0, 2000), image: "", notes: String(s.notes || "").slice(0, 1000) })) };
  if (sheets && kind === "sheet") { f.data = { sheets }; if (title) f.title = title.slice(0, 120); }
  await save(store(), f);
  return f;
}
/** The file as a real Word, Excel or PowerPoint download. */
export async function officeBlob(f) {
  if (f.kind === "sheet") { const wb = workbook(f.data.sheets); return { blob: bookToXlsx(f.data.sheets, wb.value), name: `${safe(f.title)}.xlsx` }; }
  if (f.kind === "slides") return { blob: deckToPptx(flatDeck(f.data), THEMES[f.data.theme] || THEMES.simrah), name: `${safe(f.title)}.pptx` };
  const div = document.createElement("div"); adopt(div, f.data.html || ""); return { blob: await htmlToDocx(div, { title: f.title }), name: `${safe(f.title)}.docx` };
}
/** A deck as a PDF, one slide per page (pictures on slides are left out; used from chat). */
export async function deckPdf(f) {
  const T = THEMES[f.data.theme] || THEMES.simrah, pages = [];
  for (const s of flatDeck(f.data).slides) pages.push({ jpeg: new Uint8Array(await (await toBlob(renderSlide({ ...s, _img: null }, T, 1600, 900), "image/jpeg", 0.88)).arrayBuffer()), size: "fit", text: `${s.title || ""}\n${s.body || ""}` });
  return new Blob([makePdf({ pages, title: f.title })], { type: "application/pdf" });
}
/** v3.4 a changed file, saved from outside the editor. */
export async function saveOffice(f) { await save(store(), f); return f; }
export async function loadOffice(id) { return load(store(), id); }
export async function removeOffice(id) { const S = store(); await S.dropBlobs([`office:${id}`]); const idx = (await readIndex(S)).filter((x) => x.id !== id); await S.putBlob("office:index", new Blob([JSON.stringify(idx)], { type: "application/json" })); }
const css = () => { if (!document.getElementById("office-style")) document.head.append(h("link", { id: "office-style", rel: "stylesheet", href: `/css/office.css?v=${V}` })); };
const safe = (s) => String(s || "file").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 80) || "file";

/** Sets inline styles through CSSOM (the app's security policy blocks style="" attributes in HTML). */
export function adopt(target, html) {
  const d = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html"), root = d.body.firstChild;
  for (const el of root.querySelectorAll("[style]")) { el.setAttribute("data-css", el.getAttribute("style")); el.removeAttribute("style"); }
  for (const el of root.querySelectorAll("script,iframe,object,embed,link,meta")) el.remove();
  for (const el of root.querySelectorAll("*")) for (const a of [...el.attributes]) if (/^on/i.test(a.name) || (a.name === "href" && /^\s*javascript:/i.test(a.value))) el.removeAttribute(a.name);
  target.replaceChildren(...[...root.childNodes].map((n) => document.importNode(n, true)));
  for (const el of target.querySelectorAll("[data-css]")) { el.style.cssText = el.getAttribute("data-css"); el.removeAttribute("data-css"); }
}

/* ======================= entry ======================= */
export async function officeApp(main, { kind, setTitle, busy, pick, deliver }) {
  css();
  const S = store(), q = new URLSearchParams(location.search);
  if (kind === "file") {
    const files = await pick(OFFICE_ACCEPT, false); if (!files.length) { go("/docs", { replace: true }); return; }
    const f = await importFile(files[0], busy); if (!f) { go("/docs", { replace: true }); return; }
    await save(S, f); go(`/docs/${f.kind}?f=${f.id}`, { replace: true }); return;
  }
  let file = q.get("f") ? await load(S, q.get("f")) : null;
  if (!file) {
    file = blank(kind, q.get("t") || "");
    await save(S, file); history.replaceState(history.state, "", `/docs/${kind}?f=${file.id}`);
  }
  setTitle(file.title);
  main.className = "main of-main";
  document.body.classList.add("of-on"); // v2.38 full screen on phones: no app header or bottom bar
  const ctx ={ S, file, busy, pick, deliver, main, setTitle, saveNow: () => save(S, file) };
  if (file.kind === "write") return writer(ctx);
  if (file.kind === "sheet") return sheets(ctx);
  return slides(ctx);
}
function blank(kind, template = "") {
  const id = newId("o"), when = new Date().toLocaleDateString(undefined, { day: "numeric", month: "short" });
  if (kind === "sheet") {
    const cells = template === "budget" ? { A1: "Item", B1: "Budget (₦)", C1: "Spent (₦)", D1: "Left (₦)", A2: "Food", B2: "40000", C2: "", D2: "=B2-C2", A3: "Transport", B3: "15000", D3: "=B3-C3", A4: "Data and airtime", B4: "8000", D4: "=B4-C4", A6: "Total", B6: "=SUM(B2:B5)", C6: "=SUM(C2:C5)", D6: "=SUM(D2:D5)" } : {};
    return { id, kind, title: template === "budget" ? "Monthly budget" : `Spreadsheet ${when}`, data: { sheets: [{ name: "Sheet1", cells, fmt: template === "budget" ? { A1: { b: 1 }, B1: { b: 1 }, C1: { b: 1 }, D1: { b: 1 }, A6: { b: 1 }, B6: { f: "money" }, C6: { f: "money" }, D6: { f: "money" } } : {}, widths: { 0: 160, 1: 120, 2: 120, 3: 120 }, rows: 60, cols: 12 }] } };
  }
  if (kind === "slides") return { id, kind, title: `Presentation ${when}`, data: { theme: "simrah", slides: [{ id: "s1", layout: "title", title: "Your title", body: "A short subtitle", image: "", notes: "" }, { id: "s2", layout: "bullets", title: "Main points", body: "First point\nSecond point\nThird point", image: "", notes: "" }] } };
  const html = template === "letter" ? `<p style="text-align:right">${new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}</p><p>The Manager,<br>Company name,<br>Address.</p><p>Dear Sir/Madam,</p><h2>RE: Subject of the letter</h2><p>Write your letter here.</p><p>Yours faithfully,</p><p><br></p><p>Your name</p>` : "<h1>Untitled document</h1><p><br></p>";
  return { id, kind: "write", title: template === "letter" ? "Formal letter" : `Document ${when}`, data: { html } };
}
async function importFile(f, busy) {
  const b = busy(`Opening ${f.name}…`), name = f.name.replace(/\.[^.]+$/, ""), ext = (/\.([a-z]+)$/i.exec(f.name)?.[1] || "").toLowerCase();
  try {
    const buf = await f.arrayBuffer(), id = newId("o");
    if (["docx", "dotx"].includes(ext)) { // v2.42.6 mammoth.js as a second reader, so text boxes and footnotes aren't lost
      const own = await docxToHtml(buf.slice(0)).catch(() => "");
      let more = ""; try { const W = await import("./word.js"); more = (await W.wordToHtml(buf.slice(0))).html; return { id, kind: "write", title: name, data: { html: W.pickWriterHtml(own, more) } }; } catch { /* the app's own reader */ }
      if (!own) throw new Error("This Word file couldn't be opened.");
      return { id, kind: "write", title: name, data: { html: own } };
    }
    if (["md", "markdown"].includes(ext)) return { id, kind: "write", title: name, data: { html: mdToHtml(new TextDecoder().decode(buf)) } };
    if (["html", "htm"].includes(ext)) { const d = new DOMParser().parseFromString(new TextDecoder().decode(buf), "text/html"); return { id, kind: "write", title: d.title || name, data: { html: d.body.innerHTML } }; }
    if (ext === "txt") return { id, kind: "write", title: name, data: { html: new TextDecoder().decode(buf).split(/\n/).map((l) => `<p>${l.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c])) || "<br>"}</p>`).join("") } };
    if (["xlsx", "xlsm"].includes(ext)) return { id, kind: "sheet", title: name, data: { sheets: await xlsxToBook(buf) } };
    if (["csv", "tsv"].includes(ext)) { const raw = new TextDecoder().decode(buf), rows = parseCsv(raw, ext === "tsv" ? "\t" : ","), cells = {}; rows.forEach((r, ri) => r.forEach((v, ci) => { if (v !== "") cells[refName(ri, ci)] = v; })); return { id, kind: "sheet", title: name, data: { sheets: [{ name, cells, fmt: {}, widths: {}, rows: Math.max(60, rows.length + 20), cols: Math.max(12, Math.max(0, ...rows.map((r) => r.length)) + 4) }] } }; }
    if (["pptx", "ppsx"].includes(ext)) return { id, kind: "slides", title: name, data: { theme: "simrah", slides: await pptxToDeck(buf) } };
    throw new Error(ext === "doc" || ext === "xls" || ext === "ppt" ? "Old Office files (.doc, .xls, .ppt) can be read in Simrah Docs but not edited. Save them as .docx, .xlsx or .pptx first." : "Choose a Word, Excel, PowerPoint, text, Markdown or CSV file.");
  } catch (e) { toast(e.message || "That file couldn't be opened."); return null; }
  finally { b.done(); }
}

/* shared header */
function header(ctx, actions) {
  const { file } = ctx;
  const title = h("input", { class: "of-title", value: file.title, maxlength: 120, "aria-label": "File name" });
  title.addEventListener("change", async () => { file.title = title.value.trim() || file.title; ctx.setTitle(file.title); await ctx.saveNow(); });
  const status = h("small", { class: "of-status" }, "Saved on this phone");
  const kinds = { write: ["paper", "Writer"], sheet: ["calc", "Sheets"], slides: ["layers", "Slides"] };
  return { status, el: h("div", { class: `of-head k-${file.kind}` }, h("a", { class: "icon-btn", href: "/docs", "data-link": "", "aria-label": "Simrah Docs" }, icon("back")), h("span", { class: "of-badge" }, icon(kinds[file.kind][0])), h("div", { class: "grow of-tt" }, title, status), ...actions) };
}
function autosaver(ctx, status) {
  let t = null;
  return () => { status.textContent = "Saving…"; clearTimeout(t); t = setTimeout(async () => { try { await ctx.saveNow(); status.textContent = "Saved on this phone"; } catch (e) { status.textContent = e.message || "Not saved: the phone is full"; } }, 700); };
}
function exportSheet(title, items) {
  sheet(title, (close) => h("div", { class: "dc-menu" }, items.filter(Boolean).map(([ic, label, sub, fn]) => h("button", { class: "row-link", type: "button", onclick: async () => { close(); try { await fn(); } catch (e) { toast(e.message || "That didn't work."); } } }, icon(ic), h("span", { class: "grow" }, h("b", null, label), sub ? h("small", null, sub) : null), icon("next")))), { cls: "dc-sheet" });
}
async function textPdf(md, title) {
  const pages = typeset(md, { title }), out = [];
  for (const p of pages) out.push({ jpeg: new Uint8Array(await (await toBlob(p.canvas, "image/jpeg", 0.88)).arrayBuffer()), size: "a4", words: p.words });
  return new Blob([makePdf({ pages: out, title })], { type: "application/pdf" });
}
function printOnly(node, title) {
  const wrap = h("div", { class: "of-print" }, node.cloneNode(true)); document.body.append(wrap); document.body.classList.add("of-printing");
  const was = document.title; document.title = title;
  const done = () => { wrap.remove(); document.body.classList.remove("of-printing"); document.title = was; removeEventListener("afterprint", done); };
  addEventListener("afterprint", done); setTimeout(() => window.print(), 60); setTimeout(done, 60000);
}

/* ======================= Writer ======================= */
function writer(ctx) {
  const { file, main, deliver, pick } = ctx;
  const page = h("div", { class: "of-page", contenteditable: "true", spellcheck: "true", role: "textbox", "aria-multiline": "true", "aria-label": "Document" });
  adopt(page, file.data.html || "<p><br></p>");
  const { el: head, status } = header(ctx, [h("button", { class: "icon-btn", type: "button", "aria-label": "Find and replace", onclick: () => findReplace() }, icon("search")), h("button", { class: "btn small", type: "button", onclick: () => exportMenu() }, icon("download"), "Save as")]);
  const changed = autosaver(ctx, status);
  const count = h("small", { class: "of-count" });
  const recount = () => { const t = page.innerText.trim(); count.textContent = `${t ? t.split(/\s+/).length : 0} words · ${t.length} characters`; };
  page.addEventListener("input", () => { file.data.html = page.innerHTML; changed(); recount(); });
  page.addEventListener("paste", (e) => { // paste as clean text with line breaks (no foreign styles)
    const html = e.clipboardData?.getData("text/html"), text = e.clipboardData?.getData("text/plain");
    if (html || text) { e.preventDefault(); const tmp = h("div"); adopt(tmp, html ? html.replace(/<(meta|style|script)[^>]*>[\s\S]*?<\/\1>|<(meta|link)[^>]*>/gi, "") : text.split("\n").map((l) => `<p>${l.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c])) || "<br>"}</p>`).join("")); for (const el of tmp.querySelectorAll("*")) { el.removeAttribute("class"); el.removeAttribute("id"); } document.execCommand("insertHTML", false, tmp.innerHTML); }
  });
  // v2.38 a modern ribbon: tabs (Text, Paragraph, Insert, Simrah) with drawn icons. On phones it docks just above the
  // keyboard and follows it; on computers it sits under the title.
  const cmd = (c, v = null) => { page.focus(); document.execCommand("styleWithCSS", false, false); document.execCommand(c, false, v); page.dispatchEvent(new Event("input")); refresh(); };
  const tb = (ic, label, fn, txt) => h("button", { type: "button", class: "of-tb", title: label, "aria-label": label, onmousedown: (e) => e.preventDefault(), onclick: fn }, ic ? icon(ic) : null, txt ? h("span", null, txt) : null);
  const style = h("select", { class: "of-style", "aria-label": "Paragraph style" }, [["p", "Normal"], ["h1", "Title"], ["h2", "Heading"], ["h3", "Subheading"], ["blockquote", "Quote"]].map(([v, l]) => h("option", { value: v }, l)));
  style.addEventListener("change", () => cmd("formatBlock", style.value));
  const colour = h("input", { type: "color", value: "#c0392b", class: "of-color", "aria-label": "Text colour" }); colour.addEventListener("input", () => cmd("foreColor", colour.value));
  const hilite = h("input", { type: "color", value: "#fde047", class: "of-color", "aria-label": "Highlight colour" }); hilite.addEventListener("input", () => cmd("hiliteColor", hilite.value));
  // v2.39 real point sizes and fonts (applied with CSSOM, so they survive saving and go into Word)
  let savedRange = null;
  requestAnimationFrame(() => { page.dataset.on = "1"; });
  const keepSel = () => { if (!page.isConnected) { if (page.dataset.on) document.removeEventListener("selectionchange", keepSel); return; } const s = getSelection(); if (s.rangeCount && page.contains(s.getRangeAt(0).commonAncestorContainer)) savedRange = s.getRangeAt(0).cloneRange(); };
  document.addEventListener("selectionchange", keepSel);
  const wrapSel = (prop, val) => {
    const s = getSelection(); page.focus(); if (savedRange) { s.removeAllRanges(); s.addRange(savedRange); }
    if (!s.rangeCount) return; const r = s.getRangeAt(0); if (!page.contains(r.commonAncestorContainer)) return;
    const sp = document.createElement("span"); sp.style.setProperty(prop, val);
    if (r.collapsed) { sp.textContent = "​"; r.insertNode(sp); const nr = document.createRange(); nr.setStart(sp.firstChild, 1); nr.collapse(true); s.removeAllRanges(); s.addRange(nr); }
    else { const frag = r.extractContents(); frag.querySelectorAll("span").forEach((x) => x.style.removeProperty(prop)); sp.append(frag); r.insertNode(sp); const nr = document.createRange(); nr.selectNodeContents(sp); s.removeAllRanges(); s.addRange(nr); }
    page.dispatchEvent(new Event("input"));
  };
  const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 60, 72];
  const sizeNow = () => { const n = getSelection().anchorNode; const e = n?.nodeType === 3 ? n.parentElement : n; return e && page.contains(e) ? Math.round(parseFloat(getComputedStyle(e).fontSize) * 0.75) : 12; };
  const size = h("select", { class: "of-size", "aria-label": "Text size (points)" }, SIZES.map((v) => h("option", { value: v, selected: v === 12 }, String(v))));
  size.addEventListener("change", () => wrapSel("font-size", `${size.value}pt`));
  const step = (d) => { const cur = sizeNow(), next = d > 0 ? SIZES.find((v) => v > cur) || 72 : [...SIZES].reverse().find((v) => v < cur) || 8; wrapSel("font-size", `${next}pt`); size.value = String(next); };
  const FONTS = [["Calibri, Carlito, 'Segoe UI', sans-serif", "Calibri"], ["Arial, Helvetica, sans-serif", "Arial"], ["'Times New Roman', Tinos, Times, serif", "Times New Roman"], ["Georgia, serif", "Georgia"], ["Cambria, Caladea, serif", "Cambria"], ["Verdana, sans-serif", "Verdana"], ["'Trebuchet MS', sans-serif", "Trebuchet"], ["'Courier New', Courier, monospace", "Courier New"], ["Garamond, 'EB Garamond', serif", "Garamond"], ["'Comic Sans MS', 'Comic Neue', cursive", "Comic Sans"], ["'Brush Script MT', cursive", "Script"]];
  const font = h("select", { class: "of-style of-font", "aria-label": "Font" }, FONTS.map(([v, l]) => h("option", { value: v }, l)));
  font.addEventListener("change", () => wrapSel("font-family", font.value));
  const sizeGroup = h("span", { class: "of-sizer" }, tb("", "Smaller text", () => step(-1), "A−"), size, tb("", "Bigger text", () => step(1), "A+"));
  const insertTable = () => sheet("Insert a table", (close) => { const r = h("input", { class: "input", type: "number", min: 1, max: 50, value: 3 }), c = h("input", { class: "input", type: "number", min: 1, max: 12, value: 3 }); return h("div", { class: "stack" }, h("div", { class: "row" }, h("label", { class: "field" }, h("span", null, "Rows"), r), h("label", { class: "field" }, h("span", null, "Columns"), c)), h("button", { class: "btn big", type: "button", onclick: () => { close(); const R = Math.min(50, Number(r.value) || 3), C = Math.min(12, Number(c.value) || 3); cmd("insertHTML", `<table><tr>${"<th><br></th>".repeat(C)}</tr>${`<tr>${"<td><br></td>".repeat(C)}</tr>`.repeat(R - 1)}</table><p><br></p>`); } }, "Insert")); });
  const insertImage = async () => { const f = await pick("image/*"); if (!f[0]) return; const c = toCanvas(await decode(f[0]), 1400); cmd("insertHTML", `<img src="${c.toDataURL("image/jpeg", 0.85)}" width="${Math.min(600, c.width)}" alt=""><p><br></p>`); };
  const link = () => { const u = prompt("Link address (https://…)"); if (u && /^https?:\/\//.test(u)) cmd("createLink", u); };
  const colourBtn = (ic, label, input, cls) => h("label", { class: `of-tb of-cl ${cls}`, title: label }, icon(ic), input);
  const PANELS = {
    text: ["Text", "textStyle", () => [style, font, sizeGroup, tb("fmtBold", "Bold", () => cmd("bold")), tb("fmtItalic", "Italic", () => cmd("italic")), tb("fmtUnderline", "Underline", () => cmd("underline")), tb("fmtStrike", "Strikethrough", () => cmd("strikeThrough")), colourBtn("textColor", "Text colour", colour, "fc"), colourBtn("highlighter", "Highlight", hilite, "hl"), tb("", "Superscript", () => cmd("superscript"), "x²"), tb("", "Subscript", () => cmd("subscript"), "x₂"), tb("", "UPPER CASE", () => changeCase(), "Aa"), tb("eraser", "Clear formatting", () => cmd("removeFormat"))]],
    design: ["Design", "palette", () => designPanel()],
    para: ["Paragraph", "alignLeft", () => [tb("alignLeft", "Align left", () => cmd("justifyLeft")), tb("alignCenter", "Centre", () => cmd("justifyCenter")), tb("alignRight", "Align right", () => cmd("justifyRight")), tb("alignJustify", "Justify", () => cmd("justifyFull")), tb("listBullet", "Bullets", () => cmd("insertUnorderedList")), tb("listNumber", "Numbering", () => cmd("insertOrderedList")), tb("indentLess", "Decrease indent", () => cmd("outdent")), tb("indentMore", "Increase indent", () => cmd("indent")), tb("chat", "Quote", () => cmd("formatBlock", "blockquote"))]],
    insert: ["Insert", "plus", () => [tb("image", "Picture", insertImage, "Picture"), tb("table", "Table", insertTable, "Table"), tb("link2", "Link", link, "Link"), tb("hrule", "Line", () => cmd("insertHorizontalRule"), "Line"), tb("pageBreak", "Page break", () => cmd("insertHTML", '<hr class="pb"><p><br></p>'), "Page break"), tb("calendar", "Today's date", () => cmd("insertText", new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })), "Date"), tb("pencil", "Signature", insertSignature, "Signature"), tb("", "Symbol", symbols, "Ω Symbol"), tb("listNumber", "Checklist", () => cmd("insertHTML", "<p>☐ </p>"), "Checklist")]],
  };
  // v2.39 the signature you saved in Simrah Docs (or a new one), placed at the cursor
  async function insertSignature() {
    keepSel(); const { signaturePicker } = await import("../views/docs.js"); const src = await signaturePicker(); if (!src) return;
    const s = getSelection(); page.focus(); if (savedRange) { s.removeAllRanges(); s.addRange(savedRange); }
    cmd("insertHTML", `<img class="of-sig" src="${src}" width="180" alt="Signature"><p><br></p>`);
  }
  function symbols() {
    keepSel();
    sheet("Insert a symbol", (close) => h("div", { class: "of-syms" }, "₦ $ € £ ¥ © ® ™ ° ± × ÷ ≈ ≠ ≤ ≥ ∞ √ π µ ½ ¼ ¾ → ← ↑ ↓ • ✓ ✗ ★ ☐ ☑ § ¶ … “ ” ‘ ’ – —".split(" ").map((c) => h("button", { type: "button", onmousedown: (e) => e.preventDefault(), onclick: () => { close(); const s = getSelection(); page.focus(); if (savedRange) { s.removeAllRanges(); s.addRange(savedRange); } cmd("insertText", c); } }, c))), { cls: "dc-sheet" });
  }
  function changeCase() { const s = getSelection(), t = s.toString(); if (!t) return toast("Select some text first."); const next = t === t.toUpperCase() ? t.toLowerCase() : t === t.toLowerCase() ? t.replace(/\b\p{L}/gu, (m) => m.toUpperCase()) : t.toUpperCase(); cmd("insertText", next); }
  // v2.39 Design: the whole document's look (theme, margins, line spacing, page colour, border), kept with the file
  const D = (file.data.design ||= { theme: "classic", margins: "normal", lh: "1.6", paper: "white", border: false });
  const applyDesign = () => { page.className = `of-page th-${D.theme} mg-${D.margins} pp-${D.paper}${D.border ? " bordered" : ""}`; page.style.setProperty("line-height", D.lh); };
  applyDesign();
  function designPanel() {
    const pick = (label, key, opts) => h("label", { class: "of-dsel" }, h("small", null, label), (() => { const s = h("select", { class: "of-style" }, opts.map(([v, l]) => h("option", { value: v, selected: String(D[key]) === v }, l))); s.addEventListener("change", () => { D[key] = key === "border" ? s.value === "1" : s.value; applyDesign(); changed(); }); return s; })());
    return [pick("Theme", "theme", [["classic", "Classic"], ["modern", "Modern blue"], ["elegant", "Elegant serif"], ["fresh", "Fresh green"], ["bold", "Bold report"], ["warm", "Warm letter"]]),
      pick("Margins", "margins", [["narrow", "Narrow"], ["normal", "Normal"], ["wide", "Wide"]]),
      pick("Line spacing", "lh", [["1.15", "1.15"], ["1.6", "1.5"], ["2", "Double"]]),
      pick("Page colour", "paper", [["white", "White"], ["cream", "Cream"], ["sky", "Sky"], ["mint", "Mint"]]),
      pick("Page border", "border", [["0", "None"], ["1", "Border"]])];
  }
  let tab = "text";
  const panel = h("div", { class: "of-panel", role: "toolbar", "aria-label": "Formatting" });
  const tabs = h("div", { class: "of-tabs2", role: "tablist" });
  const drawRibbon = () => {
    panel.replaceChildren(...PANELS[tab][2]());
    tabs.replaceChildren(...Object.entries(PANELS).map(([k, [l, ic]]) => h("button", { type: "button", role: "tab", class: k === tab ? "on" : "", "aria-selected": String(k === tab), onmousedown: (e) => e.preventDefault(), onclick: () => { tab = k; drawRibbon(); } }, icon(ic), h("span", null, l))),
      state.config?.features?.docs !== false ? h("button", { type: "button", class: "ai", onmousedown: (e) => e.preventDefault(), onclick: () => simrahWrite() }, icon("sparkle"), h("span", null, "Simrah")) : null,
      h("button", { type: "button", class: "kb", "aria-label": "Hide the keyboard", onmousedown: (e) => e.preventDefault(), onclick: () => page.blur() }, icon("keyboardHide")));
    refresh();
  };
  const bar = h("div", { class: "of-ribbon" }, panel, tabs);
  // Follow the phone keyboard: the ribbon sits right on top of it.
  const vv = window.visualViewport, place = () => { if (!vv) return; const kb = Math.max(0, innerHeight - vv.height - vv.offsetTop); bar.style.setProperty("--kb", `${kb}px`); bar.classList.toggle("kb-open", kb > 80); };
  vv?.addEventListener("resize", place); vv?.addEventListener("scroll", place);
  // Table tools appear when the cursor is in a table.
  const tbar = h("div", { class: "of-tablebar", hidden: true },
    h("small", null, "Table"), ...[["+ Row", () => tableOp("row")], ["+ Column", () => tableOp("col")], ["− Row", () => tableOp("delrow")], ["− Column", () => tableOp("delcol")]].map(([l, f]) => h("button", { type: "button", class: "chip", onmousedown: (e) => e.preventDefault(), onclick: f }, l)));
  const cellNow = () => { const s = getSelection(); let n = s?.anchorNode; while (n && n !== page) { if (n.nodeName === "TD" || n.nodeName === "TH") return n; n = n.parentNode; } return null; };
  const tableOp = (op) => {
    const cell = cellNow(); if (!cell) return; const row = cell.parentNode, table = row.closest("table"), ci = [...row.children].indexOf(cell);
    if (op === "row") { const r = row.cloneNode(true); r.querySelectorAll("td,th").forEach((c) => { const td = document.createElement("td"); td.innerHTML = "<br>"; c.replaceWith(td); }); row.after(r); }
    if (op === "col") for (const r of table.rows) { const c = document.createElement(r.rowIndex === 0 && r.cells[0]?.tagName === "TH" ? "th" : "td"); c.innerHTML = "<br>"; (r.cells[ci] || r.lastChild).after(c); }
    if (op === "delrow") { if (table.rows.length > 1) row.remove(); else table.remove(); }
    if (op === "delcol") { for (const r of [...table.rows]) r.cells[ci]?.remove(); if (!table.rows[0]?.cells.length) table.remove(); }
    page.dispatchEvent(new Event("input"));
  };
  const refresh = () => {
    const blk = document.queryCommandValue("formatBlock")?.toLowerCase().replace(/[<>]/g, ""); if (["h1", "h2", "h3", "blockquote", "p"].includes(blk)) style.value = blk;
    tbar.hidden = !cellNow();
    for (const [lab, c] of [["Bold", "bold"], ["Italic", "italic"], ["Underline", "underline"], ["Strikethrough", "strikeThrough"], ["Bullets", "insertUnorderedList"], ["Numbering", "insertOrderedList"], ["Align left", "justifyLeft"], ["Centre", "justifyCenter"], ["Align right", "justifyRight"], ["Justify", "justifyFull"]]) bar.querySelector(`.of-tb[aria-label="${lab}"]`)?.classList.toggle("on", !!document.queryCommandState(c));
  };
  document.addEventListener("selectionchange", () => { if (page.isConnected && page.contains(getSelection()?.anchorNode)) refresh(); });
  const findReplace = () => sheet("Find and replace", (close) => {
    const f = h("input", { class: "input", placeholder: "Find" }), r = h("input", { class: "input", placeholder: "Replace with" }), res = h("small", { class: "muted" });
    const all = () => { if (!f.value) return; let n = 0; const walk = document.createTreeWalker(page, NodeFilter.SHOW_TEXT); const re = new RegExp(f.value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"); const nodes = []; while (walk.nextNode()) nodes.push(walk.currentNode); for (const t of nodes) { const m = t.textContent.match(re); if (m) { n += m.length; t.textContent = t.textContent.replace(re, r.value); } } res.textContent = `${n} replaced.`; page.dispatchEvent(new Event("input")); };
    const find = () => { if (!f.value) return; const found = window.find?.(f.value, false, false, true); res.textContent = found ? "Found. Tap Find again for the next." : "Not found."; };
    return h("div", { class: "stack" }, f, r, h("div", { class: "row wrap" }, h("button", { class: "btn ghost", type: "button", onclick: find }, "Find"), h("button", { class: "btn", type: "button", onclick: all }, "Replace all")), res);
  }, { cls: "dc-sheet" });
  /* v2.40 Ask Simrah in Writer: her own engine edits and drafts first (instant, free); only the hard jobs go to the AI. */
  const simrahWrite = () => {
    const s0 = getSelection();
    let saved = s0?.rangeCount && page.contains(s0.anchorNode) && !s0.isCollapsed ? s0.getRangeAt(0).cloneRange() : null;
    const selText = () => (saved?.toString() || "").trim();
    const emptyDoc = () => page.innerText.trim().length < 30;
    if (emptyDoc()) saved = null; // a blank page (just the starter title) has nothing to work on
    const wholePage = () => { const c = document.createRange(); c.selectNodeContents(page); return c; };
    const BLOCKS = "p,li,h1,h2,h3,h4,h5,h6,td,th,blockquote,div,pre", BLOCKY = /^(P|LI|H[1-6]|TD|TH|BLOCKQUOTE|DIV|UL|OL|TABLE|TR|PRE)$/;
    // run a text function over the whole page, one paragraph at a time, keeping bold, links, tables and pictures
    const mapPage = (fn) => {
      const leaf = [...page.querySelectorAll(BLOCKS)].filter((b) => ![...b.children].some((c) => BLOCKY.test(c.tagName)));
      const targets = leaf.length ? leaf : [page];
      for (const b of targets) {
        if ([...b.children].some((c) => !/^(B|I|U|S|STRONG|EM|A|SPAN|SUP|SUB|MARK|BR|FONT)$/.test(c.tagName))) continue;
        if (![...b.children].length) { const t = b.textContent; if (t.trim()) b.textContent = fn(t, false); continue; }
        const walk = document.createTreeWalker(b, NodeFilter.SHOW_TEXT), nodes = []; while (walk.nextNode()) nodes.push(walk.currentNode);
        for (const n of nodes) if (n.textContent.trim()) n.textContent = fn(n.textContent, true);
      }
    };
    const putHtml = (md, range) => {
      if (emptyDoc()) { adopt(page, mdToHtml(md)); return; } // v3.4 a blank page takes the new document as it is, not in the style of its starter title
      page.focus(); const s = getSelection(); s.removeAllRanges(); s.addRange(range);
      if (/\n|^#|\*\*|^\s*[-*|]\s|^\d+\.\s/m.test(md)) { const tmp = h("div"); adopt(tmp, mdToHtml(md)); document.execCommand("insertHTML", false, tmp.innerHTML); } else document.execCommand("insertText", false, md);
    };
    const atEnd = () => { const r = document.createRange(); r.selectNodeContents(page); r.collapse(false); return r; };
    const applyLocal = (r) => {
      if (r.mode === "say") return;
      if (r.mode === "insert") { const blank = emptyDoc(), rng = blank ? wholePage() : saved ? (() => { const c = saved.cloneRange(); c.collapse(false); return c; })() : atEnd(); putHtml((blank ? "" : "\n\n") + r.md, rng); }
      else if (r.map && !saved) mapPage(r.map);
      else if (r.map && saved) { const rng = saved; putHtml(r.map(selText(), false), rng); }
      else { const rng = saved || (() => { const c = document.createRange(); c.selectNodeContents(page); return c; })(); putHtml(r.md, rng); }
      saved = null; page.dispatchEvent(new Event("input"));
    };
    const insertAi = (res) => { const rng = emptyDoc() ? wholePage() : saved ? (() => { const c = saved.cloneRange(); if (!selText()) c.collapse(false); return c; })() : atEnd(); putHtml(res, rng); saved = null; page.dispatchEvent(new Event("input")); };
    const TR = ["Hausa", "Yoruba", "Igbo", "Igala", "French", "Arabic"].map((l) => [`Translate to ${l}`, `Translate into ${l}`]);
    openAssistant({
      title: "Ask Simrah", hint: emptyDoc() ? "e.g. write a resignation letter" : "e.g. make it formal, or fix the spelling", first: saved ? `Working on your selection: “${selText().slice(0, 100)}${selText().length > 100 ? "…" : ""}”` : emptyDoc() ? "New document. Ask me for a **letter, memo, minutes, notice, report outline, lesson plan, receipt…** and I'll draft it here, free. Say who and what, like *“resignation letter, my name is Aisha, I work at Zenith as a cashier”*." : "I can fix spelling and grammar, make text formal or simple, shorten it, turn it into bullets, a table or a checklist, sort lines, replace words and more. With text selected I work on just that.",
      chips: emptyDoc() ? [["Resignation letter", "write a resignation letter"], ["Cover letter", "write a cover letter"], ["Leave request", "write a leave request"], ["Complaint letter", "write a complaint letter"], ["Meeting minutes", "make meeting minutes"], ["Memo", "write a memo"], ["Receipt", "make a receipt"], ["Notice", "write a notice"], ["Lesson plan", "write a lesson plan"], ["Report outline", "write a report outline"], ["Quotation", "make a quotation"], ["Agreement", "write a simple agreement"]] : [["Fix spelling and grammar", "fix spelling and grammar"], ["Make it formal", "make it formal and professional"], ["Simpler words", "make it simpler to read"], ["Make it shorter", "make it shorter"], ["Bullet points", "make this a bullet list"], ["Numbered list", "make a numbered list"], ["Make a table", "make a table"], ["Checklist", "make a checklist"], ["Key points", "list the key points"], ["Action items", "extract the action items"], ["Word count", "word count"], ["Improve the writing", "Improve the writing"], ["Make it longer", "Make it longer and more detailed"], ["Continue writing", "Continue writing from here"], ...TR],
      snapshot: () => page.innerHTML, restore: (snap) => { adopt(page, snap); page.dispatchEvent(new Event("input")); },
      local: async (t) => {
        // v3.4 on an empty page she writes the whole document from the facts given, and only then falls back to a ready outline
        if (emptyDoc()) { const { ownDocument, writer } = await import("./drafted.js"), a = await ownDocument(t, { user: state.user }).catch(() => null); if (a?.md && (a.kind === "doc" || a.kind === "text")) { applyLocal({ md: a.md, mode: "insert" }); return { say: `Written on this page. ${a.say || ""}`.trim(), wrote: true }; } const { fillIn } = await import("./author.js"), d = writeLocal(t, ""); if (d) { applyLocal({ ...d, md: fillIn(d.md, { who: writer(state.user) }) }); return { say: d.say, wrote: d.mode !== "say" }; } }
        const txt = selText() || page.innerText.trim(), r = writeLocal(t, txt); if (!r) return null; applyLocal(r); return { say: r.say, wrote: r.mode !== "say" }; },
      ai: state.config?.features?.docs === false ? null : async (t) => {
        const r = await api.post("/api/docs/ai", { task: "edit", instruction: t, title: file.title, text: selText() || page.innerText.trim().slice(-4000), lang: "English" });
        const res = String(r.text || "").trim();
        return { text: res, applyLabel: selText() ? "Replace the selection" : emptyDoc() ? "Insert" : "Add at the end", apply: () => insertAi(res) };
      },
    });
  };
  const exportMenu = () => exportSheet("Save as", [
    ["file", "Word (.docx)", "Opens in Word, WPS and Google Docs", async () => deliver(await htmlToDocx(page, { title: file.title }), `${safe(file.title)}.docx`)],
    ["printer", "PDF, exactly as it looks", "Choose Save as PDF in the print window", () => printOnly(page, file.title)],
    ["download", "PDF file", "Text and tables, A4", async () => deliver(await textPdf(htmlToMd(page), ""), `${safe(file.title)}.pdf`)],
    ["paper", "Markdown (.md)", null, () => deliver(new Blob([htmlToMd(page)], { type: "text/markdown;charset=utf-8" }), `${safe(file.title)}.md`)],
    ["paper", "Plain text (.txt)", null, () => deliver(new Blob([page.innerText], { type: "text/plain;charset=utf-8" }), `${safe(file.title)}.txt`)],
    ["globe", "Web page (.html)", null, () => deliver(new Blob([`<!doctype html><meta charset="utf-8"><title>${file.title}</title>${page.innerHTML}`], { type: "text/html" }), `${safe(file.title)}.html`)],
    ["share", "Share as Word", null, async () => deliver(await htmlToDocx(page, { title: file.title }), `${safe(file.title)}.docx`, true)],
  ]);
  head.querySelector(".of-tt").after(h("button", { class: "icon-btn", type: "button", "aria-label": "Undo", onmousedown: (e) => e.preventDefault(), onclick: () => cmd("undo") }, icon("undo")), h("button", { class: "icon-btn", type: "button", "aria-label": "Redo", onmousedown: (e) => e.preventDefault(), onclick: () => cmd("redo") }, icon("redo")));
  main.replaceChildren(h("div", { class: "of of-writer" }, head, tbar, h("div", { class: "of-desk" }, page), h("div", { class: "of-foot" }, count), bar));
  drawRibbon(); place();
  recount(); setTimeout(() => { if (/^Untitled document$/.test(page.innerText.trim())) { page.focus(); const r = document.createRange(); r.selectNodeContents(page.firstChild); getSelection().removeAllRanges(); getSelection().addRange(r); } }, 50);
}

/* ======================= Sheets ======================= */
function sheets(ctx) {
  const { file, main, deliver } = ctx, book = file.data;
  let si = 0, sel = { r: 0, c: 0 }, anchor = null, editing = null;
  const RH = 30, HEADW = 44;
  const cur = () => book.sheets[si];
  let wb = workbook(book.sheets);
  // v2.42.4 a function Simrah's engine doesn't have loads Formula.js (about 400 more Excel functions), then recalculates
  let moreTried = false;
  const recalc = () => {
    wb = workbook(book.sheets);
    if (!hasMoreFunctions() && !moreTried && unknownFunctions(book.sheets).length) { moreTried = true; loadMoreFunctions().then((ok) => { moreTried = !ok ? false : true; if (ok) { wb = workbook(book.sheets); show(); } }); }
  };
  setTimeout(recalc, 0);
  const { el: head, status } = header(ctx, [state.config?.features?.docs !== false ? h("button", { class: "btn small ghost ai", type: "button", "aria-label": "Ask Simrah", onclick: () => askSimrah() }, icon("sparkle"), "Simrah") : null, h("button", { class: "btn small", type: "button", onclick: () => exportMenu() }, icon("download"), "Save as")].filter(Boolean));
  const changed = autosaver(ctx, status);
  const nameBox = h("input", { class: "of-name", "aria-label": "Cell", value: "A1" });
  const fx = h("input", { class: "of-fx", "aria-label": "Cell contents or formula", placeholder: "Type a value or =SUM(A1:A5)", autocapitalize: "off", autocomplete: "off" });
  const grid = h("div", { class: "of-grid", tabindex: 0, role: "grid", "aria-label": "Spreadsheet" }), inner = h("div", { class: "of-inner" }), rowsLayer = h("div", { class: "of-rows" }), colHead = h("div", { class: "of-colhead" });
  inner.append(colHead, rowsLayer); grid.append(inner);
  const tabs = h("div", { class: "of-tabs" });
  const editor = h("input", { class: "of-cell-edit", hidden: true, autocapitalize: "off", autocomplete: "off" }); inner.append(editor);
  const W = (c) => cur().widths?.[c] || 100;
  const left = (c) => { let x = HEADW; for (let k = 0; k < c; k++) x += W(k); return x; };
  const range = () => { if (!anchor) return { r1: sel.r, r2: sel.r, c1: sel.c, c2: sel.c }; return { r1: Math.min(anchor.r, sel.r), r2: Math.max(anchor.r, sel.r), c1: Math.min(anchor.c, sel.c), c2: Math.max(anchor.c, sel.c) }; };
  const draw = () => {
    const s = cur(), totalW = left(s.cols), top = grid.scrollTop, vh = grid.clientHeight || 600;
    inner.style.setProperty("width", `${totalW}px`); inner.style.setProperty("height", `${(s.rows + 1) * RH}px`);
    colHead.replaceChildren(h("div", { class: "of-corner" }), ...Array.from({ length: s.cols }, (_, c) => { const d = h("div", { class: "of-ch" + (c >= range().c1 && c <= range().c2 ? " on" : "") }, colName(c)); d.style.setProperty("left", `${left(c)}px`); d.style.setProperty("width", `${W(c)}px`); d.addEventListener("click", () => { anchor = { r: 0, c }; sel = { r: s.rows - 1, c }; show(); }); return d; }));
    const r0 = Math.max(0, Math.floor(top / RH) - 5), r1 = Math.min(s.rows, r0 + Math.ceil(vh / RH) + 12), R = range();
    const frag = document.createDocumentFragment();
    for (let r = r0; r < r1; r++) {
      const row = h("div", { class: "of-row" }); row.style.setProperty("top", `${(r + 1) * RH}px`);
      const rh = h("div", { class: "of-rh" + (r >= R.r1 && r <= R.r2 ? " on" : "") }, String(r + 1)); row.append(rh);
      for (let c = 0; c < s.cols; c++) {
        const ref = refName(r, c), raw = s.cells[ref] ?? "", f = s.fmt?.[ref] || {};
        const v = raw === "" ? "" : wb.value(si, ref);
        const cell = h("div", { class: `of-c${typeof v === "number" ? " num" : ""}${f.b ? " b" : ""}${f.i ? " it" : ""}${f.a ? ` a-${f.a}` : ""}${r >= R.r1 && r <= R.r2 && c >= R.c1 && c <= R.c2 ? " in" : ""}${r === sel.r && c === sel.c ? " cur" : ""}${v?.code ? " err" : ""}`, "data-r": r, "data-c": c }, formatValue(v, f.f || "general"));
        if (f.tc) cell.style.setProperty("color", f.tc); if (f.bg) cell.style.setProperty("background", f.bg); if (f.sz) cell.style.setProperty("font-size", `${f.sz}px`); // v2.39 cell colours and size
        cell.style.setProperty("left", `${left(c)}px`); cell.style.setProperty("width", `${W(c)}px`);
        row.append(cell);
      }
      frag.append(row);
    }
    rowsLayer.replaceChildren(frag);
  };
  const show = (scroll = false) => {
    const ref = refName(sel.r, sel.c), R = range();
    nameBox.value = anchor && (R.r1 !== R.r2 || R.c1 !== R.c2) ? `${refName(R.r1, R.c1)}:${refName(R.r2, R.c2)}` : ref;
    if (document.activeElement !== fx) fx.value = cur().cells[ref] ?? "";
    if (scroll) { const y = (sel.r + 1) * RH, x = left(sel.c); if (y < grid.scrollTop + RH) grid.scrollTop = y - RH; if (y + RH > grid.scrollTop + grid.clientHeight) grid.scrollTop = y + RH * 2 - grid.clientHeight; if (x < grid.scrollLeft + HEADW) grid.scrollLeft = x - HEADW; if (x + W(sel.c) > grid.scrollLeft + grid.clientWidth) grid.scrollLeft = x + W(sel.c) - grid.clientWidth; }
    draw();
  };
  const setCell = (ref, val) => { const s = cur(); if (val === "" || val == null) delete s.cells[ref]; else s.cells[ref] = String(val); recalc(); file.data = book; changed(); };
  const startEdit = (initial = null) => {
    const s = cur(), ref = refName(sel.r, sel.c); editing = ref;
    editor.hidden = false; editor.style.setProperty("left", `${left(sel.c)}px`); editor.style.setProperty("top", `${(sel.r + 1) * RH}px`); editor.style.setProperty("width", `${Math.max(W(sel.c), 140)}px`);
    editor.value = initial ?? (s.cells[ref] ?? ""); editor.focus(); if (initial !== null) editor.setSelectionRange(editor.value.length, editor.value.length);
  };
  const commit = (move = null) => { if (!editing) return; setCell(editing, editor.value); editing = null; editor.hidden = true; if (move) step(...move); else show(); grid.focus({ preventScroll: true }); };
  const cancel = () => { editing = null; editor.hidden = true; show(); grid.focus({ preventScroll: true }); };
  const step = (dr, dc, extend = false) => { if (extend) { anchor ||= { ...sel }; } else anchor = null; sel = { r: Math.max(0, Math.min(cur().rows - 1, sel.r + dr)), c: Math.max(0, Math.min(cur().cols - 1, sel.c + dc)) }; show(true); };
  editor.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); commit([1, 0]); } else if (e.key === "Tab") { e.preventDefault(); commit([0, e.shiftKey ? -1 : 1]); } else if (e.key === "Escape") cancel(); });
  editor.addEventListener("blur", () => { if (editing) commit(); });
  grid.addEventListener("scroll", () => draw(), { passive: true });
  let downAt = null;
  grid.addEventListener("pointerdown", (e) => {
    const c = e.target.closest?.(".of-c"); if (!c) return;
    const r = Number(c.dataset.r), col = Number(c.dataset.c);
    if (editing) commit();
    if (e.shiftKey) { anchor ||= { ...sel }; sel = { r, c: col }; show(); return; }
    const again = sel.r === r && sel.c === col && !anchor;
    anchor = null; sel = { r, c: col }; downAt = { r, c: col, pointer: e.pointerType }; show();
    if (again && e.pointerType !== "mouse") startEdit();
  });
  grid.addEventListener("pointermove", (e) => { if (!downAt || e.buttons !== 1 || downAt.pointer !== "mouse") return; const c = document.elementFromPoint(e.clientX, e.clientY)?.closest?.(".of-c"); if (!c) return; const r = Number(c.dataset.r), col = Number(c.dataset.c); if (r !== sel.r || col !== sel.c) { anchor ||= { r: downAt.r, c: downAt.c }; sel = { r, c: col }; show(); } });
  addEventListener("pointerup", () => { downAt = null; });
  grid.addEventListener("dblclick", (e) => { if (e.target.closest?.(".of-c")) startEdit(); });
  grid.addEventListener("keydown", (e) => {
    if (editing) return;
    const k = e.key, ext = e.shiftKey;
    if (k === "ArrowDown") { e.preventDefault(); step(1, 0, ext); } else if (k === "ArrowUp") { e.preventDefault(); step(-1, 0, ext); } else if (k === "ArrowLeft") { e.preventDefault(); step(0, -1, ext); } else if (k === "ArrowRight" || k === "Tab") { e.preventDefault(); step(0, k === "Tab" && e.shiftKey ? -1 : 1, k !== "Tab" && ext); }
    else if (k === "Enter" || k === "F2") { e.preventDefault(); startEdit(); }
    else if (k === "Delete" || k === "Backspace") { e.preventDefault(); const R = range(); for (let r = R.r1; r <= R.r2; r++) for (let c = R.c1; c <= R.c2; c++) delete cur().cells[refName(r, c)]; recalc(); changed(); show(); }
    else if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === "c") { const R = range(); const t = []; for (let r = R.r1; r <= R.r2; r++) { const row = []; for (let c = R.c1; c <= R.c2; c++) row.push(formatValue(wb.value(si, refName(r, c)), cur().fmt?.[refName(r, c)]?.f)); t.push(row.join("\t")); } navigator.clipboard?.writeText(t.join("\n")); }
    else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); startEdit(k); }
  });
  grid.addEventListener("paste", (e) => { if (editing) return; const t = e.clipboardData?.getData("text/plain"); if (!t) return; e.preventDefault(); const rows = t.replace(/\r/g, "").split("\n").filter((x, i, a) => x || i < a.length - 1).map((l) => l.split("\t")); rows.forEach((row, dr) => row.forEach((v, dc) => { const ref = refName(sel.r + dr, sel.c + dc); if (v === "") delete cur().cells[ref]; else cur().cells[ref] = v; })); cur().rows = Math.max(cur().rows, sel.r + rows.length + 5); recalc(); changed(); show(); });
  fx.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); setCell(refName(sel.r, sel.c), fx.value); step(1, 0); grid.focus({ preventScroll: true }); } if (e.key === "Escape") { fx.value = cur().cells[refName(sel.r, sel.c)] ?? ""; grid.focus(); } });
  fx.addEventListener("change", () => { setCell(refName(sel.r, sel.c), fx.value); show(); });
  nameBox.addEventListener("change", () => { const p = parseRef(nameBox.value.trim().split(":")[0]); if (p) { anchor = null; sel = { r: Math.min(p.r, cur().rows - 1), c: Math.min(p.c, cur().cols - 1) }; show(true); } });
  /* toolbar */
  const fmtAll = (fn) => { const R = range(), s = cur(); s.fmt ||= {}; for (let r = R.r1; r <= R.r2; r++) for (let c = R.c1; c <= R.c2; c++) { const ref = refName(r, c); s.fmt[ref] = fn({ ...(s.fmt[ref] || {}) }); } changed(); show(); };
  const shiftCells = (axis, at, by) => { const s = cur(), next = {}, nf = {}; for (const [ref, v] of Object.entries(s.cells)) { const p = parseRef(ref); let { r, c } = p; if (axis === "r" && r >= at) r += by; if (axis === "c" && c >= at) c += by; if (r < 0 || c < 0 || (by < 0 && (axis === "r" ? p.r === at : p.c === at))) continue; next[refName(r, c)] = v; if (s.fmt?.[ref]) nf[refName(r, c)] = s.fmt[ref]; } s.cells = next; s.fmt = nf; if (axis === "r") s.rows = Math.max(1, s.rows + by); else s.cols = Math.max(1, s.cols + by); recalc(); changed(); show(); };
  const sortBy = (desc) => { const R = range(), s = cur(); const r1 = anchor ? R.r1 : 1, r2 = anchor ? R.r2 : Math.max(...Object.keys(s.cells).map((k) => parseRef(k).r)); if (r2 <= r1) return; const maxC = Math.max(...Object.keys(s.cells).map((k) => parseRef(k).c)); const rows = []; for (let r = r1; r <= r2; r++) { const row = []; for (let c = 0; c <= maxC; c++) row.push(s.cells[refName(r, c)]); rows.push(row); } const key = (row) => { const v = row[sel.c]; const n = Number(String(v ?? "").replace(/,/g, "")); return v == null || v === "" ? null : Number.isNaN(n) ? String(v).toLowerCase() : n; }; rows.sort((a, b) => { const x = key(a), y = key(b); if (x === null) return 1; if (y === null) return -1; return (x < y ? -1 : x > y ? 1 : 0) * (desc ? -1 : 1); }); rows.forEach((row, i) => row.forEach((v, c) => { const ref = refName(r1 + i, c); if (v === undefined) delete s.cells[ref]; else s.cells[ref] = v; })); recalc(); changed(); show(); toast(`Sorted rows ${r1 + 1}–${r2 + 1} by column ${colName(sel.c)}.`); };
  const autoSum = () => { const s = cur(); let r = sel.r - 1; while (r >= 0 && s.cells[refName(r, sel.c)] !== undefined && !String(s.cells[refName(r, sel.c)]).startsWith("=")) r--; const from = r + 1; if (from >= sel.r) { startEdit("=SUM("); return; } setCell(refName(sel.r, sel.c), `=SUM(${refName(from, sel.c)}:${refName(sel.r - 1, sel.c)})`); show(); };
  const tb = (label, fn, txt, ic) => h("button", { type: "button", class: "of-tb", title: label, "aria-label": label, onclick: fn }, ic ? icon(ic) : null, txt ? h("span", null, txt) : null);
  const numFmt = h("select", { class: "of-size", "aria-label": "Number format" }, [["general", "General"], ["number2", "0.00"], ["money", "₦ Naira"], ["percent", "%"], ["date", "Date"]].map(([v, l]) => h("option", { value: v }, l)));
  numFmt.addEventListener("change", () => fmtAll((f) => ({ ...f, f: numFmt.value === "general" ? undefined : numFmt.value })));
  // v2.39 drawn icons (no symbols that phones can't show), plus italic, colours, fill and text size
  const colIn = (label, key, def, ic) => { const i = h("input", { type: "color", value: def, class: "of-color", "aria-label": label }); i.addEventListener("input", () => fmtAll((f) => ({ ...f, [key]: i.value }))); return h("label", { class: `of-tb of-cl ${key === "bg" ? "hl" : "fc"}`, title: label }, icon(ic), i); };
  const cellSize = h("select", { class: "of-size", "aria-label": "Text size" }, [["", "Size"], ["11", "11"], ["13", "13"], ["15", "15"], ["18", "18"], ["22", "22"], ["28", "28"]].map(([v, l]) => h("option", { value: v }, l)));
  cellSize.addEventListener("change", () => fmtAll((f) => ({ ...f, sz: cellSize.value ? Number(cellSize.value) : undefined })));
  const bar = h("div", { class: "of-toolbar", role: "toolbar", "aria-label": "Sheet tools" },
    tb("Bold", () => fmtAll((f) => ({ ...f, b: f.b ? 0 : 1 })), "", "fmtBold"), tb("Italic", () => fmtAll((f) => ({ ...f, i: f.i ? 0 : 1 })), "", "fmtItalic"), cellSize, colIn("Text colour", "tc", "#c0392b", "textColor"), colIn("Fill colour", "bg", "#fef08a", "highlighter"),
    tb("Align left", () => fmtAll((f) => ({ ...f, a: "l" })), "", "alignLeft"), tb("Centre", () => fmtAll((f) => ({ ...f, a: "c" })), "", "alignCenter"), tb("Align right", () => fmtAll((f) => ({ ...f, a: "r" })), "", "alignRight"), numFmt,
    tb("Sum", autoSum, "Σ Sum"), tb("Functions", () => fnPicker(), "fx"), tb("Sort A to Z", () => sortBy(false), "A-Z"), tb("Sort Z to A", () => sortBy(true), "Z-A"),
    tb("Insert row above", () => shiftCells("r", sel.r, 1), "+ Row"), tb("Insert column left", () => shiftCells("c", sel.c, 1), "+ Col"), tb("Delete row", () => shiftCells("r", sel.r, -1), "− Row"), tb("Delete column", () => shiftCells("c", sel.c, -1), "− Col"),
    tb("Wider column", () => { cur().widths ||= {}; cur().widths[sel.c] = W(sel.c) + 30; changed(); draw(); }, "Wider"), tb("Narrower column", () => { cur().widths ||= {}; cur().widths[sel.c] = Math.max(40, W(sel.c) - 30); changed(); draw(); }, "Narrower"),
    tb("Clear formatting", () => fmtAll((f) => ({ f: f.f })), "", "eraser"), tb("More rows", () => { cur().rows += 50; changed(); draw(); }, "+50 rows"));
  const fnPicker = () => sheet("Functions", (close) => h("div", { class: "of-fns" }, FUNCTIONS.map((f) => h("button", { type: "button", class: "chip", onclick: () => { close(); startEdit(`=${f}(`); } }, f))), { cls: "dc-sheet" });
  const drawTabs = () => tabs.replaceChildren(...book.sheets.map((s, i) => { const b = h("button", { type: "button", class: "of-tab" + (i === si ? " on" : "") }, s.name); b.addEventListener("click", () => { if (i === si) return renameSheet(); si = i; sel = { r: 0, c: 0 }; anchor = null; grid.scrollTop = 0; grid.scrollLeft = 0; drawTabs(); show(); }); return b; }), h("button", { type: "button", class: "of-tab add", "aria-label": "Add a sheet", onclick: () => { book.sheets.push({ name: `Sheet${book.sheets.length + 1}`, cells: {}, fmt: {}, widths: {}, rows: 60, cols: 12 }); si = book.sheets.length - 1; recalc(); changed(); drawTabs(); show(); } }, "+"));
  const renameSheet = () => sheet("This sheet", (close) => { const n = h("input", { class: "input", value: cur().name, maxlength: 31 }); return h("div", { class: "stack" }, h("label", { class: "field" }, h("span", null, "Name"), n), h("button", { class: "btn", type: "button", onclick: () => { cur().name = n.value.trim().slice(0, 31) || cur().name; recalc(); changed(); drawTabs(); close(); } }, "Rename"), book.sheets.length > 1 ? h("button", { class: "btn ghost danger", type: "button", onclick: async () => { if (!(await confirmDialog("Delete this sheet?", "Its cells are removed.", "Delete", true))) return; book.sheets.splice(si, 1); si = 0; recalc(); changed(); drawTabs(); show(); close(); } }, icon("trash"), "Delete sheet") : null); }, { cls: "dc-sheet" });
  const exportMenu = () => exportSheet("Save as", [
    ["calc", "Excel (.xlsx)", "Formulas kept; opens in Excel, WPS, Google Sheets", () => deliver(bookToXlsx(book.sheets, wb.value), `${safe(file.title)}.xlsx`)],
    ["paper", "CSV (this sheet)", null, () => deliver(new Blob([csvOf(cur(), wb.value, si)], { type: "text/csv;charset=utf-8" }), `${safe(file.title)}-${safe(cur().name)}.csv`)],
    ["download", "PDF (this sheet)", "A4 table", async () => { const s = cur(); let maxR = 0, maxC = 0; for (const k of Object.keys(s.cells)) { const p = parseRef(k); maxR = Math.max(maxR, p.r); maxC = Math.max(maxC, p.c); } const rows = []; for (let r = 0; r <= maxR; r++) { const row = []; for (let c = 0; c <= Math.min(maxC, 11); c++) row.push(String(formatValue(wb.value(si, refName(r, c)), s.fmt?.[refName(r, c)]?.f)).replace(/\|/g, "/") || " "); rows.push(`| ${row.join(" | ")} |`); } if (rows.length > 1) rows.splice(1, 0, `| ${rows[0].split("|").slice(1, -1).map(() => "---").join(" | ")} |`); deliver(await textPdf(rows.join("\n"), `${file.title} – ${s.name}`), `${safe(file.title)}.pdf`); }],
    ["chart", "Open in Insight Studio", "Findings, charts, forecasts and a dashboard from this sheet", async () => (await import("../views/suites.js")).openInInsight(new File([bookToXlsx(book.sheets, wb.value)], `${safe(file.title)}.xlsx`))],
    ["share", "Share as Excel", null, () => deliver(bookToXlsx(book.sheets, wb.value), `${safe(file.title)}.xlsx`, true)],
  ]);
  /* v2.40 Ask Simrah in Sheets: formulas, totals, sorting, clean-up, highlights, summaries and templates from plain words. */
  const askSimrah = () => {
    const s0 = cur(), hs = []; for (let c = 0; c < s0.cols; c++) { const v = s0.cells[refName(0, c)]; if (v && !/^[=\d]/.test(v)) hs.push(v); }
    const dyn = hs.length ? [[`Total of ${hs[Math.min(1, hs.length - 1)]}`, `what is the total of ${hs[Math.min(1, hs.length - 1)]}`], [`Sort by ${hs[Math.min(1, hs.length - 1)]}`, `sort by ${hs[Math.min(1, hs.length - 1)]} largest first`], ...(hs.length > 2 ? [[`${hs[1]} by ${hs[0]}`, `total of ${hs[1]} by ${hs[0]}`]] : [])] : [];
    openAssistant({
      title: "Ask Simrah", hint: "e.g. add a column Profit = Sales - Cost", first: Object.keys(s0.cells).length ? "Tell me what to do with this sheet in plain words: totals, a new calculated column, sort, highlight, clean, a summary by category. I write the formulas on your phone." : "This sheet is empty. Ask me to **make a budget, sales record, gradebook, loan schedule, invoice…** and I'll build it with the formulas in.",
      chips: [...dyn, ["Add a total row", "add a total row"], ["Make a budget", "make a monthly budget"], ["Sales record", "make a sales record"], ["Gradebook", "make a gradebook"], ["Loan schedule", "make a loan schedule for 100000 at 3% for 12 months"], ["Style the header", "style the header and make it a table"], ["Fit columns", "autofit the columns"], ["Clean the data", "clean the data"], ["Remove duplicates", "remove duplicates"], ["How to use VLOOKUP", "how do I use vlookup"]],
      snapshot: () => JSON.stringify(book.sheets),
      restore: (snap) => { book.sheets = JSON.parse(snap); si = Math.min(si, book.sheets.length - 1); recalc(); file.data = book; changed(); drawTabs(); show(); },
      local: (t) => {
        const r = sheetCommand(t, cur(), { sel, range: anchor ? range() : null }); if (!r) return null;
        if (r.wrote) { if (r.goto) sel = { ...r.goto }; anchor = null; recalc(); file.data = book; changed(); show(true); }
        return r;
      },
      ai: state.config?.features?.docs === false ? null : async (t) => {
        const s = cur(), refs = Object.keys(s.cells).map(parseRef).filter(Boolean); const R = Math.min(60, Math.max(-1, ...refs.map((p) => p.r))), C = Math.min(20, Math.max(-1, ...refs.map((p) => p.c))); const rows = []; for (let r = 0; r <= R; r++) { const row = []; for (let c = 0; c <= C; c++) row.push(String(s.cells[refName(r, c)] ?? "").replace(/"/g, '""').replace(/^(.*[,\n].*)$/, '"$1"')); rows.push(row.join(",")); }
        const r = await api.post("/api/docs/ai", { task: "sheet", instruction: t, title: file.title, text: rows.join("\n") || "(empty)", cell: refName(sel.r, sel.c), lang: "English" });
        const set = Object.entries(r.set || {}).filter(([k]) => parseRef(k)).slice(0, 400);
        if (!set.length && !(r.format || []).length) throw new Error(r.say || "Simrah couldn't work that out. Try describing the columns it should use.");
        return { say: r.say || `I'll fill ${set.length} cells.`, applyLabel: `Apply to the sheet (${set.length} cells)`, apply: () => {
          const s2 = cur(); s2.fmt ||= {};
          for (const [k, v] of set) { const p = parseRef(k); if (v === "" || v == null) delete s2.cells[refName(p.r, p.c)]; else s2.cells[refName(p.r, p.c)] = String(v); s2.rows = Math.max(s2.rows, p.r + 6); s2.cols = Math.max(s2.cols, p.c + 2); }
          for (const f of Array.isArray(r.format) ? r.format : []) { const [a, b2] = String(f.range || "").split(":"), A = parseRef(a || ""), B = parseRef(b2 || a || ""); if (!A || !B) continue; for (let rr = A.r; rr <= B.r; rr++) for (let cc = A.c; cc <= B.c; cc++) { const o = (s2.fmt[refName(rr, cc)] ||= {}); if (["money", "percent", "date", "number2"].includes(f.as)) o.f = f.as; else if (f.as === "bold") o.b = 1; else if (f.as === "header") { o.b = 1; o.bg = "#e0f2fe"; } } }
          for (const [col, w] of Object.entries(r.widths || {})) if (/^[A-Z]{1,2}$/.test(col)) { s2.widths ||= {}; s2.widths[colIndex(col)] = Math.max(40, Math.min(400, Number(w) || 100)); }
          recalc(); file.data = book; changed(); show();
        } };
      },
    });
  };
  main.replaceChildren(h("div", { class: "of of-sheets" }, head, bar, h("div", { class: "of-fxbar" }, nameBox, h("span", { class: "of-fxl" }, "ƒx"), fx), grid, tabs));
  drawTabs(); show(); new ResizeObserver(() => draw()).observe(grid);
}

/* ======================= Slides ======================= */
export const THEMES = {
  simrah: { name: "Simrah", bg: "#ffffff", title: "#0b2a45", text: "#1f2937", muted: "#64748b", accent: "#0891b2", font: "Calibri" },
  midnight: { name: "Midnight", bg: "#0b1220", title: "#f8fafc", text: "#e2e8f0", muted: "#94a3b8", accent: "#7c3aed", font: "Calibri" },
  sunrise: { name: "Sunrise", bg: "#fff7ed", title: "#9a3412", text: "#431407", muted: "#9a3412", accent: "#f97316", font: "Georgia" },
  forest: { name: "Forest", bg: "#f0fdf4", title: "#14532d", text: "#1a2e05", muted: "#3f6212", accent: "#16a34a", font: "Calibri" },
  royal: { name: "Royal", bg: "#1e1b4b", title: "#fde68a", text: "#eef2ff", muted: "#c7d2fe", accent: "#c9a227", font: "Georgia" },
  minimal: { name: "Minimal", bg: "#fafafa", title: "#111111", text: "#262626", muted: "#737373", accent: "#111111", font: "Arial" },
  // v2.40 more designs: a decoration (deco) and, for some, a colour wash (grad)
  corporate: { name: "Corporate", bg: "#ffffff", title: "#0f3d6e", text: "#1f2937", muted: "#64748b", accent: "#0f6cbd", font: "Calibri", deco: "band" },
  ocean: { name: "Ocean", bg: "#0c2a4d", grad: ["#0c2a4d", "#0b6aa0"], title: "#ffffff", text: "#e0f2fe", muted: "#bae6fd", accent: "#38bdf8", font: "Calibri", deco: "side" },
  sky: { name: "Sky", bg: "#f0f9ff", title: "#075985", text: "#0c4a6e", muted: "#0369a1", accent: "#0ea5e9", font: "Calibri", deco: "corner" },
  rose: { name: "Rose", bg: "#fff1f2", title: "#9f1239", text: "#4c0519", muted: "#be123c", accent: "#fb7185", font: "Georgia", deco: "corner" },
  charcoal: { name: "Charcoal", bg: "#1f2937", title: "#ffffff", text: "#e5e7eb", muted: "#9ca3af", accent: "#f59e0b", font: "Arial", deco: "side" },
  coral: { name: "Coral", bg: "#fff5f2", title: "#7c2d12", text: "#431407", muted: "#9a3412", accent: "#fb5607", font: "Trebuchet MS", deco: "band" },
  mint: { name: "Mint", bg: "#ecfdf5", title: "#065f46", text: "#064e3b", muted: "#047857", accent: "#10b981", font: "Calibri", deco: "frame" },
  gold: { name: "Black and gold", bg: "#111111", title: "#f5d061", text: "#f3f4f6", muted: "#d1b45a", accent: "#d4af37", font: "Georgia", deco: "frame" },
  lavender: { name: "Lavender", bg: "#f5f3ff", title: "#4c1d95", text: "#2e1065", muted: "#6d28d9", accent: "#8b5cf6", font: "Calibri", deco: "corner" },
  sand: { name: "Sand", bg: "#faf5eb", title: "#78350f", text: "#44290e", muted: "#92400e", accent: "#d97706", font: "Georgia", deco: "side" },
  slate: { name: "Slate", bg: "#f1f5f9", title: "#0f172a", text: "#1e293b", muted: "#64748b", accent: "#475569", font: "Calibri", deco: "band" },
  neon: { name: "Neon", bg: "#0a0a0a", title: "#a3e635", text: "#f5f5f5", muted: "#a1a1aa", accent: "#a3e635", font: "Arial", deco: "frame" },
  paper: { name: "Paper", bg: "#fffdf6", title: "#292524", text: "#44403c", muted: "#78716c", accent: "#b45309", font: "Georgia", deco: "frame" },
  emerald: { name: "Emerald", bg: "#052e2b", grad: ["#052e2b", "#065f46"], title: "#ecfdf5", text: "#d1fae5", muted: "#6ee7b7", accent: "#34d399", font: "Calibri", deco: "corner" },
};
const LAYOUTS = LAYOUT_INFO.map((l) => [l.id, l.label]);
/** A slide drawn on a canvas (for thumbnails, PDF and pictures). */
function renderSlide(s, T, W = 1600, H = 900) {
  // v2.38 thumbnails and other sizes are drawn full size, then shrunk (the font sizes are for 1600 × 900).
  if (W !== 1600 || H !== 900) { const full = renderSlide(s, T, 1600, 900), out = canvasOf(W, H), x = out.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(full, 0, 0, W, H); return out; }
  const c = canvasOf(W, H), x = c.getContext("2d"), m = W * 0.05, FONT = `"${T.font}", "Segoe UI", Roboto, Arial, sans-serif`; const k = s.ts || 1, Z = (n) => Math.round(n * k); // v2.39 per-slide text size
  if (s.layout === "section") { x.fillStyle = T.accent; x.fillRect(0, 0, W, H); }
  else {
    if (T.grad) { const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, T.grad[0]); g.addColorStop(1, T.grad[1]); x.fillStyle = g; } else x.fillStyle = T.bg;
    x.fillRect(0, 0, W, H);
    const deco = T.deco || "bar", al = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
    x.fillStyle = T.accent;
    if (deco === "bar") x.fillRect(0, H - 14, W, 14);
    else if (deco === "side") x.fillRect(0, 0, 26, H);
    else if (deco === "band") { x.fillRect(0, 0, W, 22); x.fillStyle = al(T.accent, 0.35); x.fillRect(0, H - 8, W, 8); }
    else if (deco === "corner") { x.fillStyle = al(T.accent, 0.16); x.beginPath(); x.arc(W * 0.98, H * 1.02, H * 0.42, 0, Math.PI * 2); x.fill(); x.fillStyle = T.accent; x.fillRect(0, H - 10, W * 0.3, 10); }
    else if (deco === "frame") { x.strokeStyle = T.accent; x.lineWidth = 6; x.strokeRect(34, 34, W - 68, H - 68); }
  }
  const wrap = (text, size, weight, maxW) => { x.font = `${weight} ${size}px ${FONT}`; const out = []; for (const para of String(text).split("\n")) { let line = ""; for (const w of para.split(/\s+/)) { const t = line ? line + " " + w : w; if (x.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; } out.push(line); } return out; };
  const textAt = (lines, x0, y0, size, colour, weight = 400, align = "left", bullet = false) => { x.fillStyle = colour; x.textBaseline = "top"; x.textAlign = align; lines.forEach((l, i) => { x.font = `${weight} ${size}px ${FONT}`; x.fillText((bullet && l ? "•  " : "") + l, x0, y0 + i * size * 1.35); }); return y0 + lines.length * size * 1.35; };
  const lines = String(s.body || "").split("\n").filter((l) => l.trim()).map((l) => l.replace(/^[-•*]\s*/, ""));
  const al2 = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
  const rr = (x0, y0, w, h, r) => { x.beginPath(); if (x.roundRect) x.roundRect(x0, y0, w, h, r); else x.rect(x0, y0, w, h); };
  const kv = (l) => { const k = l.indexOf(":"); return k > 0 && k < 42 ? [l.slice(0, k).trim(), l.slice(k + 1).trim()] : ["", l]; };
  const heading = () => { const ty = textAt(wrap(s.title || "", Z(58), 700, W - 2 * m), m, m * 0.8, Z(58), T.title, 700); x.fillStyle = T.accent; x.fillRect(m, ty + 8, 120, 8); return ty + 54; };
  const card = (x0, y0, w, h, line, num) => { x.fillStyle = al2(T.accent, 0.13); rr(x0, y0, w, h, 22); x.fill(); x.fillStyle = T.accent; x.fillRect(x0 + 22, y0, 70, 7); const [k, v] = kv(line); let y = y0 + 34; if (num) { textAt([String(num)], x0 + 26, y - 8, Z(60), T.accent, 800); y += Z(60) * 1.2; } if (k) y = textAt(wrap(k, Z(36), 700, w - 52), x0 + 26, y, Z(36), T.title, 700) + 6; textAt(wrap(v, Z(30), 400, w - 52), x0 + 26, y, Z(30), T.text, 400); };
  const baseS = s.layout;
  if (baseS === "agenda") {
    const top = heading(), items = lines.slice(0, 8), cols = items.length > 5 ? 2 : 1, per = Math.ceil(items.length / cols), cw = (W - 2 * m) / cols, rh = Math.min(96, (H - top - m * 0.7) / per);
    items.forEach((l, k) => { const col = Math.floor(k / per), row = k % per, cx = m + col * cw, cy = top + row * rh; x.fillStyle = T.accent; x.beginPath(); x.arc(cx + 30, cy + rh / 2 - 6, 30, 0, Math.PI * 2); x.fill(); x.fillStyle = T.bg === "#ffffff" || !T.grad ? "#ffffff" : "#ffffff"; x.font = `700 ${Z(32)}px ${FONT}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(String(k + 1), cx + 30, cy + rh / 2 - 4); x.textBaseline = "top"; x.textAlign = "left"; textAt(wrap(l.replace(/^\d+[.)]\s*/, ""), Z(40), 400, cw - 120).slice(0, 1), cx + 84, cy + rh / 2 - Z(40) * 0.65, Z(40), T.text, 400); });
  } else if (baseS === "three" || baseS === "cards") {
    const top = heading(), n = baseS === "three" ? 3 : 4, items = lines.slice(0, n), gap = 28;
    if (baseS === "three") { const cw = (W - 2 * m - 2 * gap) / 3, ch = H - top - m * 0.9; items.forEach((l, k) => card(m + k * (cw + gap), top, cw, ch, l, k + 1)); }
    else { const cw = (W - 2 * m - gap) / 2, ch = (H - top - m * 0.7 - gap) / 2; items.forEach((l, k) => card(m + (k % 2) * (cw + gap), top + Math.floor(k / 2) * (ch + gap), cw, ch, l)); }
  } else if (baseS === "stats") {
    const top = heading(), items = lines.slice(0, 4), n = Math.max(1, items.length), cw = (W - 2 * m) / n, cy = top + (H - top) * 0.12;
    items.forEach((l, k) => { const p = l.split(/\s*[|]\s*/), big = (p[0] || "").trim(), cap = (p[1] || "").trim(), cx = m + k * cw + cw / 2; let size = Z(130); x.font = `800 ${size}px ${FONT}`; while (x.measureText(big).width > cw - 40 && size > 40) { size -= 8; x.font = `800 ${size}px ${FONT}`; } textAt([big], cx, cy, size, T.accent, 800, "center"); x.fillStyle = T.accent; x.fillRect(cx - 40, cy + size * 1.25, 80, 6); textAt(wrap(cap, Z(32), 400, cw - 50), cx, cy + size * 1.25 + 28, Z(32), T.text, 400, "center"); });
  } else if (baseS === "timeline") {
    const top = heading(), items = lines.slice(0, 6), n = Math.max(1, items.length), cw = (W - 2 * m) / n, ly = top + (H - top) * 0.42;
    x.fillStyle = al2(T.accent, 0.45); x.fillRect(m, ly - 3, W - 2 * m, 6);
    items.forEach((l, k) => { const [a, b2] = kv(l), cx = m + k * cw + cw / 2; x.fillStyle = T.accent; x.beginPath(); x.arc(cx, ly, 20, 0, Math.PI * 2); x.fill(); x.fillStyle = T.bg; x.beginPath(); x.arc(cx, ly, 8, 0, Math.PI * 2); x.fill(); textAt(wrap(a || `Step ${k + 1}`, Z(34), 700, cw - 24), cx, ly - 40 - Z(34) * 1.4, Z(34), T.title, 700, "center"); textAt(wrap(b2, Z(28), 400, cw - 24), cx, ly + 40, Z(28), T.text, 400, "center"); });
  } else if (baseS === "compare") {
    const top = heading(), parts = String(s.body || "").split(/\n\s*\n/).map((p) => p.split("\n").map((l) => l.replace(/^[-•*]\s*/, "").trim()).filter(Boolean)).filter((p) => p.length).slice(0, 2), gap = 30, cw = (W - 2 * m - gap) / 2, ch = H - top - m * 0.8;
    parts.forEach((p, k) => { const x0 = m + k * (cw + gap); x.fillStyle = al2(T.accent, 0.12); rr(x0, top, cw, ch, 22); x.fill(); x.fillStyle = T.accent; rr(x0, top, cw, 78, 22); x.fill(); x.fillRect(x0, top + 40, cw, 38); textAt(wrap(p[0], Z(40), 700, cw - 50).slice(0, 1), x0 + 26, top + 16, Z(40), T.grad || T.bg === "#ffffff" ? "#ffffff" : T.bg, 700); let y = top + 108; for (const l of p.slice(1)) y = textAt(wrap(l, Z(32), 400, cw - 90).map((t, i) => (i ? "   " : "•  ") + t), x0 + 26, y, Z(32), T.text, 400) + 8; });
  } else if (baseS === "statement") {
    x.fillStyle = T.accent; x.fillRect(W / 2 - 60, H * 0.2, 120, 10);
    const tl = wrap(s.title || s.body || "", Z(84), 800, W - 2 * m - 60); const y = Math.max(H * 0.28, H * 0.5 - tl.length * Z(84) * 0.7);
    const ey = textAt(tl, W / 2, y, Z(84), T.title, 800, "center"); if (s.title && lines.length) textAt(lines.flatMap((l) => wrap(l, Z(38), 400, W - 4 * m)), W / 2, ey + 24, Z(38), T.muted, 400, "center");
  } else if (s.layout === "title" || s.layout === "section" || s.layout === "thanks") {
    const tl = wrap(s.title || "", s.layout === "section" ? Z(74) : Z(86), 700, W - 2 * m); const y = H * 0.48 - tl.length * Z(86) * 1.35;
    textAt(tl, W / 2, Math.max(m, y), s.layout === "section" ? Z(74) : Z(86), s.layout === "section" ? "#ffffff" : T.title, 700, "center");
    textAt(lines.flatMap((l) => wrap(l, Z(40), 400, W - 2 * m)), W / 2, H * 0.58, Z(40), s.layout === "section" ? "#ffffffcc" : T.muted, 400, "center");
  } else if (s.layout === "quote") {
    textAt(wrap(`“${s.body || s.title}”`, Z(58), 400, W - 4 * m), W / 2, H * 0.25, Z(58), T.title, 400, "center");
    if (s.body && s.title) textAt([`— ${s.title}`], W / 2, H * 0.75, Z(36), T.muted, 400, "center");
  } else {
    const ty = textAt(wrap(s.title || "", Z(62), 700, W - 2 * m), m, m * 0.9, Z(62), T.title, 700);
    x.fillStyle = T.accent; x.fillRect(m, ty + 10, 120, 8);
    const imgW = s.layout === "image" && s._img ? W * 0.42 : 0, top = ty + 50;
    if (s.layout === "two") { const half = Math.ceil(lines.length / 2), cw = (W - 3 * m) / 2; textAt(lines.slice(0, half).flatMap((l) => wrap(l, Z(36), 400, cw - Z(40))), m, top, Z(36), T.text, 400, "left", true); textAt(lines.slice(half).flatMap((l) => wrap(l, Z(36), 400, cw - Z(40))), m * 2 + cw, top, Z(36), T.text, 400, "left", true); }
    else { let y = top; for (const l of lines) { const w = wrap(l, Z(38), 400, W - 2 * m - imgW - (imgW ? m * 0.5 : 0) - Z(40)); w.forEach((t, i) => { x.font = `400 ${Z(38)}px ${FONT}`; x.fillStyle = T.text; x.textAlign = "left"; x.fillText((i ? "    " : "•  ") + t, m, y); y += Z(38) * 1.35; }); y += 10; } }
    if (imgW) { const im = s._img, sc = Math.min(imgW / im.width, (H - top - m) / im.height), iw = im.width * sc, ih = im.height * sc; x.drawImage(im, W - m - iw, top, iw, ih); }
  }
  return c;
}
function slides(ctx) {
  const { file, main, deliver, pick } = ctx, deck = file.data;
  let i = 0;
  const T = () => THEMES[deck.theme] || THEMES.simrah;
  const { el: head, status } = header(ctx, [state.config?.features?.docs !== false ? h("button", { class: "btn small ghost ai", type: "button", "aria-label": "Ask Simrah", onclick: () => askSimrah() }, icon("sparkle"), "Simrah") : null, h("button", { class: "btn small ghost", type: "button", onclick: () => present() }, icon("play"), "Present"), h("button", { class: "btn small", type: "button", onclick: () => exportMenu() }, icon("download"), "Save as")].filter(Boolean));
  const changed = autosaver(ctx, status);
  const strip = h("div", { class: "of-strip", role: "list" }), stage = h("div", { class: "of-stage" }), panel = h("div", { class: "of-sp" });
  const imgCache = new Map();
  const imgOf = async (url) => { if (!url) return null; if (!imgCache.has(url)) imgCache.set(url, (async () => { const m = /^data:([^;]+);base64,(.*)$/.exec(url); const bin = atob(m[2]), u8 = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) u8[k] = bin.charCodeAt(k); return decode(new Blob([u8], { type: m[1] })); })()); return imgCache.get(url); };
  const canvasOfSlide = async (s, W, H) => renderSlide({ ...s, _img: await imgOf(s.image) }, T(), W, H);
  const drawStrip = async () => {
    strip.replaceChildren(...await Promise.all(deck.slides.map(async (s, k) => { const c = await canvasOfSlide(s, 320, 180); const b = h("button", { type: "button", class: "of-thumb" + (k === i ? " on" : ""), role: "listitem", "aria-label": `Slide ${k + 1}` }, c, h("em", null, k + 1)); b.addEventListener("click", () => { i = k; drawStrip(); drawStage(); }); return b; })), h("button", { type: "button", class: "of-thumb add", "aria-label": "Add a slide", onclick: () => addSlide() }, icon("plus")));
  };
  const drawStage = () => {
    const s = deck.slides[i], t = T();
    const box = h("div", { class: `of-slide l-${baseLayout(s.layout)} lx-${s.layout}`, "data-deco": s.layout === "section" ? "none" : t.deco || "bar" }); box.style.setProperty("--bg", s.layout === "section" ? t.accent : t.grad ? `linear-gradient(135deg, ${t.grad[0]}, ${t.grad[1]})` : t.bg); box.style.setProperty("--tt", s.layout === "section" ? "#fff" : t.title); box.style.setProperty("--tx", t.text); box.style.setProperty("--ac", t.accent); box.style.setProperty("--ff", `"${t.font}", "Segoe UI", sans-serif`); box.style.setProperty("--k", String(s.ts || 1));
    const title = h("div", { class: "of-st", contenteditable: "true", "data-ph": s.layout === "quote" ? "Who said it" : "Title" }); title.textContent = s.title;
    const body = h("div", { class: "of-sb", contenteditable: "true", "data-ph": LAYOUT_INFO.find((l) => l.id === s.layout)?.hint || "One point per line" }); body.innerText = s.body;
    title.addEventListener("input", () => { s.title = title.textContent; changed(); later(); }); body.addEventListener("input", () => { s.body = body.innerText.replace(/\n{3,}/g, "\n\n"); changed(); later(); });
    box.append(title, body);
    if (s.layout === "image") { const im = h("button", { type: "button", class: "of-simg" }, s.image ? h("img", { src: s.image, alt: "" }) : h("span", null, icon("image"), "Add a picture")); im.addEventListener("click", async () => { const f = await pick("image/*"); if (!f[0]) return; s.image = toCanvas(await decode(f[0]), 1400).toDataURL("image/jpeg", 0.85); changed(); drawStage(); drawStrip(); }); box.append(im); }
    stage.replaceChildren(box);
    const layout = h("select", { class: "input" }, LAYOUTS.map(([v, l]) => h("option", { value: v, selected: v === s.layout }, l))); layout.addEventListener("change", () => { s.layout = layout.value; changed(); drawStage(); drawStrip(); });
    const theme = h("select", { class: "input" }, Object.entries(THEMES).map(([k, v]) => h("option", { value: k, selected: k === deck.theme }, v.name))); theme.addEventListener("change", () => { deck.theme = theme.value; changed(); drawStage(); drawStrip(); });
    const notes = h("textarea", { class: "input", rows: 2, placeholder: "Speaker notes (only you see them)" }); notes.value = s.notes || ""; notes.addEventListener("input", () => { s.notes = notes.value; changed(); });
    const tsize = h("select", { class: "input" }, [["0.8", "Small"], ["1", "Normal"], ["1.2", "Large"], ["1.45", "Extra large"]].map(([v, l]) => h("option", { value: v, selected: Number(v) === (s.ts || 1) }, l))); tsize.addEventListener("change", () => { s.ts = Number(tsize.value); changed(); drawStage(); drawStrip(); });
    panel.replaceChildren(h("div", { class: "of-sprow" }, h("label", { class: "field" }, h("span", null, "Layout"), layout), h("label", { class: "field" }, h("span", null, "Theme"), theme), h("label", { class: "field" }, h("span", null, "Text size"), tsize)),
      h("div", { class: "row wrap" }, h("button", { class: "chip", type: "button", disabled: i === 0, onclick: () => move(-1) }, icon("back"), "Earlier"), h("button", { class: "chip", type: "button", disabled: i === deck.slides.length - 1, onclick: () => move(1) }, icon("next"), "Later"), h("button", { class: "chip", type: "button", onclick: () => { deck.slides.splice(i + 1, 0, { ...JSON.parse(JSON.stringify(s)), id: newId("s") }); i++; changed(); drawStrip(); drawStage(); } }, icon("copy"), "Duplicate"), h("button", { class: "chip", type: "button", disabled: deck.slides.length === 1, onclick: () => { deck.slides.splice(i, 1); i = Math.max(0, i - 1); changed(); drawStrip(); drawStage(); } }, icon("trash"), "Delete")),
      h("label", { class: "field" }, h("span", null, "Notes"), notes));
  };
  let lt = null; const later = () => { clearTimeout(lt); lt = setTimeout(drawStrip, 600); };
  const move = (d) => { const j = i + d; [deck.slides[i], deck.slides[j]] = [deck.slides[j], deck.slides[i]]; i = j; changed(); drawStrip(); drawStage(); };
  const addSlide = () => sheet("New slide", (close) => h("div", { class: "of-layouts" }, LAYOUTS.map(([v, l]) => h("button", { type: "button", class: "dc-aib", onclick: () => { close(); deck.slides.splice(i + 1, 0, { id: newId("s"), layout: v, title: "", body: "", image: "", notes: "" }); i++; changed(); drawStrip(); drawStage(); } }, icon(v === "image" ? "image" : v === "quote" ? "chat" : "layers"), l))), { cls: "dc-sheet" });
  const present = async () => {
    let k = i; const img = h("canvas", { class: "of-pv" }), count = h("span", { class: "of-pc" }), notes = h("p", { class: "of-pn" });
    const root = h("div", { class: "of-present", role: "dialog", "aria-label": "Presenting", tabindex: 0 }, img, h("div", { class: "of-pbar" }, h("button", { type: "button", class: "dc-cbtn", onclick: () => end() }, icon("close"), "End"), count, h("button", { type: "button", class: "dc-cbtn", onclick: () => notes.classList.toggle("on") }, "Notes")), notes);
    const draw = async () => { const c = await canvasOfSlide(deck.slides[k], 1920, 1080); img.width = c.width; img.height = c.height; img.getContext("2d").drawImage(c, 0, 0); count.textContent = `${k + 1} / ${deck.slides.length}`; notes.textContent = deck.slides[k].notes || "No notes for this slide."; };
    const nav = (d) => { k = Math.max(0, Math.min(deck.slides.length - 1, k + d)); draw(); };
    const key = (e) => { if (["ArrowRight", "PageDown", " ", "Enter"].includes(e.key)) { e.preventDefault(); nav(1); } else if (["ArrowLeft", "PageUp", "Backspace"].includes(e.key)) nav(-1); else if (e.key === "Escape") end(); };
    let x0 = null; root.addEventListener("pointerdown", (e) => { x0 = e.clientX; }); root.addEventListener("pointerup", (e) => { if (x0 === null || e.target.closest("button")) return; const dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 40) nav(dx < 0 ? 1 : -1); else nav(e.clientX > innerWidth / 2 ? 1 : -1); });
    const end = () => { removeEventListener("keydown", key); root.remove(); if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); };
    addEventListener("keydown", key); document.body.append(root); root.requestFullscreen?.().catch(() => {}); root.focus(); draw();
  };
  const exportMenu = () => exportSheet("Save as", [
    ["layers", "PowerPoint (.pptx)", "Opens in PowerPoint, WPS and Google Slides", async () => deliver(deckToPptx(flatDeck(deck), T(), { portrait: T() === THEMES.simrah ? await portraitBytes() : null, badge: T() === THEMES.simrah ? await badgeBytes() : null }), `${safe(file.title)}.pptx`)],
    ["download", "PDF (one slide per page)", null, async () => { const pages = []; for (const s of deck.slides) pages.push({ jpeg: new Uint8Array(await (await toBlob(await canvasOfSlide(s, 1600, 900), "image/jpeg", 0.88)).arrayBuffer()), size: "fit", text: `${s.title}\n${s.body}` }); deliver(new Blob([makePdf({ pages, title: file.title })], { type: "application/pdf" }), `${safe(file.title)}.pdf`); }],
    ["image", "Pictures of the slides", "One JPG per slide (zip)", async () => { const { zipFiles } = await import("./pdfkit.js"); const files = []; for (const [k, s] of deck.slides.entries()) files.push([`slide-${String(k + 1).padStart(2, "0")}.jpg`, new Uint8Array(await (await toBlob(await canvasOfSlide(s, 1920, 1080), "image/jpeg", 0.9)).arrayBuffer())]); deliver(new Blob([zipFiles(files)], { type: "application/zip" }), `${safe(file.title)}-slides.zip`); }],
    ["share", "Share as PowerPoint", null, async () => deliver(deckToPptx(flatDeck(deck), T(), { portrait: T() === THEMES.simrah ? await portraitBytes() : null, badge: T() === THEMES.simrah ? await badgeBytes() : null }), `${safe(file.title)}.pptx`, true)],
  ]);
  /* v2.40 Ask Simrah: her own engine plans decks, picks layouts and designs and writes notes; AI only for fresh content. */
  const askSimrah = () => openAssistant({
    title: "Ask Simrah", hint: "e.g. make a presentation on my thesis defence", first: "Tell me what you want in this deck. I can plan a whole deck, change the design or layout, add slides, write speaker notes and fix spelling right here on your phone. **Paste your notes** and I'll turn them into slides.",
    chips: [["Plan a deck", "make a presentation on "], ["Pitch deck", "make a 9 slide pitch deck on my business"], ["Add agenda", "add an agenda slide"], ["Big numbers slide", "add a slide with big numbers"], ["Timeline slide", "add a timeline slide"], ["Compare slide", "add a compare slide"], ["Another design", "use a different design"], ["Dark design", "use a dark theme"], ["Speaker notes", "write speaker notes for all slides"], ["Shorter points", "shorten all the points"], ["Fix spelling", "fix spelling in all slides"], ["Thank-you slide", "add a thank you slide"]].map(([l, t]) => [l, t.endsWith(" ") ? t.trim() + " my topic" : t]),
    snapshot: () => JSON.stringify({ slides: deck.slides, theme: deck.theme }),
    restore: (snap) => { const p = JSON.parse(snap); deck.slides = p.slides; deck.theme = p.theme; i = Math.min(i, deck.slides.length - 1); changed(); drawStrip(); drawStage(); },
    local: (t) => {
      let r = null;
      if (t.length > 160) { const d = deckFromText(t); if (d) { deck.slides = d.slides.map((s) => ({ id: newId("s"), image: "", notes: "", ...s })); r = { say: `Turned your text into ${d.slides.length} slides: headings became slides and sentences became short points.`, wrote: true, goto: 0 }; } }
      else r = slideCommand(t, deck, { i, themes: THEMES, id: () => newId("s") });
      if (!r) return null;
      if (r.wrote) { if (r.goto !== undefined) i = Math.max(0, Math.min(deck.slides.length - 1, r.goto)); changed(); drawStrip(); drawStage(); }
      return r;
    },
    ai: state.config?.features?.docs === false ? null : async (t) => {
      if (/\b(presentation|slides?|deck)\b/i.test(t)) {
        const r = await api.post("/api/docs/ai", { task: "deck", instruction: t, title: file.title, text: "", lang: "English" });
        const slides = (Array.isArray(r.slides) ? r.slides : []).slice(0, 20).map((s, k) => ({ id: newId("s"), layout: LAYOUT_INFO.some((l) => l.id === s.layout) ? s.layout : k ? "bullets" : "title", title: String(s.title || "").slice(0, 200), body: String(s.body || (Array.isArray(s.points) ? s.points.join("\n") : "")).slice(0, 2000), image: "", notes: String(s.notes || "").slice(0, 1000) }));
        if (!slides.length) throw new Error("Simrah couldn't plan the slides. Try again.");
        const fresh = deck.slides.length <= 2 && deck.slides.every((x) => !x.body || /^(A short subtitle|First point)/.test(x.body));
        return { say: `Planned ${slides.length} slides:`, text: slides.map((s, k) => `${k + 1}. ${s.title}`).join("\n"), applyLabel: fresh ? "Use this deck" : "Add after this slide", apply: () => { if (fresh) { deck.slides = slides; if (THEMES[r.theme]) deck.theme = r.theme; i = 0; } else { deck.slides.splice(i + 1, 0, ...slides); i++; } changed(); drawStrip(); drawStage(); } };
      }
      const cur = deck.slides[i], r = await api.post("/api/docs/ai", { task: "edit", instruction: t, title: cur.title, text: `${cur.title}\n${cur.body}`.slice(0, 3000), lang: "English" });
      const out = String(r.text || "").trim();
      return { text: out, applyLabel: "Replace this slide's text", apply: () => { const [first, ...rest] = out.replace(/^#+\s*/gm, "").split("\n").filter((l) => l.trim()); cur.title = first || cur.title; cur.body = rest.map((l) => l.replace(/^[-*•]\s*/, "")).join("\n"); changed(); drawStrip(); drawStage(); } };
    },
  });
  main.replaceChildren(h("div", { class: "of of-slides" }, head, strip, h("div", { class: "of-sedit" }, stage, panel)));
  drawStrip(); drawStage();
}
