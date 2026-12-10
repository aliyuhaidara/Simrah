// v2.51 Simrah's document reader (/open): opens a document as what it is, not as pictures of pages.
//
// It looks at the file's first bytes (not just its name) to tell what it is, then shows it in a view made for it:
//   Word, OpenDocument text, RTF, HTML, e-books and old .doc files → a clean page you can read and edit (headings,
//     bold, lists, undo), with an outline to jump around and a word count.
//   Excel, OpenDocument sheets, CSV/TSV and old .xls files → a real grid with sheet tabs, formulas worked out, and a
//     formula bar to change any cell.
//   PowerPoint, OpenDocument slides and old .ppt files → slides with thumbnails, a full-screen Present mode, and editing
//     of titles and text.
//   Text, Markdown, JSON, CSV, code and logs → a plain editor (Markdown also shows a preview).
//   PDF → Simrah PDF, the full reader with its own editing tools.
//   Videos, music and pictures → Simrah Player.
// Saving: "Save" writes straight back to the file when Simrah was given it with "Open with" on a computer (or after you
// chose where to save once); otherwise the browser asks where to save, or it downloads. "Save a copy" always makes a new
// file. Everything happens on the device: nothing is uploaded.
import { offerMail } from "../mailOffer.js";
import { go, state } from "../main.js";
import { putFiles, isMedia, takeFiles } from "../fileInbox.js";
import { h, icon, toast, mdEl } from "../ui.js";
import { docStore, newId } from "../docs/store.js";

const MAX = 60 * 1048576;
const store = () => docStore(state.user?.id || "guest");
const safe = (s) => String(s || "document").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 80) || "document";
const extOf = (name) => (/\.([a-z0-9]{1,6})$/i.exec(name || "")?.[1] || "").toLowerCase();
const baseOf = (name) => String(name || "document").replace(/\.[^.]+$/, "");
export const ACCEPT = ".pdf,.doc,.docx,.dot,.dotx,.docm,.odt,.rtf,.txt,.text,.md,.markdown,.ppt,.pptx,.pps,.ppsx,.odp,.xls,.xlsx,.xlsm,.ods,.csv,.tsv,.json,.xml,.html,.htm,.epub,.log,.ini,.yaml,.yml,.js,.py,.css,.sql,.java,.c,.cpp,.ts,application/pdf,text/*";
const MIME = { docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", csv: "text/csv", txt: "text/plain", md: "text/markdown", json: "application/json", html: "text/html" };
const KIND_NAME = { word: "Word document", odt: "OpenDocument text", rtf: "Rich text", html: "Web page", epub: "E-book", doc: "Old Word file (.doc)", xlsx: "Excel workbook", ods: "OpenDocument spreadsheet", csv: "CSV table", tsv: "TSV table", xls: "Old Excel file (.xls)", pptx: "PowerPoint", odp: "OpenDocument slides", ppt: "Old PowerPoint file (.ppt)", text: "Text", md: "Markdown", json: "JSON", pdf: "PDF" };

/** What a file really is, from its first bytes, then its name. Returns a kind from KIND_NAME, or "media". */
export async function detectKind(file) {
  if (isMedia(file) && !/\.(svg)$/i.test(file.name)) return "media";
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const sig = (...b) => b.every((x, i) => head[i] === x);
  const ext = extOf(file.name);
  if (sig(0x25, 0x50, 0x44, 0x46)) return "pdf";
  if (sig(0x50, 0x4b, 0x03, 0x04)) {
    try {
      const { readZip } = await import("../docs/reader.js");
      const z = await readZip(await file.arrayBuffer()), names = new Set(z.names);
      if (names.has("word/document.xml")) return "word";
      if (names.has("xl/workbook.xml")) return "xlsx";
      if (names.has("ppt/presentation.xml")) return "pptx";
      const mt = names.has("mimetype") ? (await z.text("mimetype")).trim() : "";
      if (/opendocument\.text/.test(mt)) return "odt";
      if (/opendocument\.spreadsheet/.test(mt)) return "ods";
      if (/opendocument\.presentation/.test(mt)) return "odp";
      if (/epub/.test(mt) || names.has("META-INF/container.xml")) return "epub";
    } catch { /* fall through to the name */ }
  }
  if (sig(0xd0, 0xcf, 0x11, 0xe0)) {
    if (/^xl/.test(ext)) return "xls";
    if (/^pp/.test(ext)) return "ppt";
    if (/^do/.test(ext)) return "doc";
    const sample = new TextDecoder("utf-16le").decode(await file.slice(0, 600000).arrayBuffer());
    return /Workbook|Book/.test(sample) && !/WordDocument/.test(sample) ? "xls" : /PowerPoint Document/.test(sample) ? "ppt" : "doc";
  }
  const start = await file.slice(0, 600).text().catch(() => "");
  if (/^\{\\rtf/.test(start)) return "rtf";
  if (ext === "csv") return "csv";
  if (ext === "tsv") return "tsv";
  if (/^(md|markdown)$/.test(ext)) return "md";
  if (ext === "json") return "json";
  if (/^html?$/.test(ext) || /^\s*<!doctype html|^\s*<html/i.test(start)) return "html";
  return "text";
}

/* ---------- saving on the device ---------- */
async function writeTo(handle, blob) {
  if (handle.queryPermission && (await handle.queryPermission({ mode: "readwrite" })) !== "granted" && (await handle.requestPermission({ mode: "readwrite" })) !== "granted") throw new Error("Simrah wasn't allowed to change that file.");
  const w = await handle.createWritable(); await w.write(blob); await w.close();
}
/** Saves the blob: back to the same file when it can, else where the learner picks, else a download. Returns the handle used. */
export async function saveLocal(blob, name, { handle = null, copy = false } = {}) {
  if (handle?.createWritable && !copy && extOf(handle.name) === extOf(name)) { await writeTo(handle, blob); toast(`Saved to ${handle.name}.`); offerMail(blob, handle.name); return handle; }
  if (window.showSaveFilePicker) {
    try {
      const ext = extOf(name), hd = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: KIND_NAME[ext] || ext.toUpperCase(), accept: { [blob.type || MIME[ext] || "application/octet-stream"]: [`.${ext}`] } }] });
      await writeTo(hd, blob); toast(`Saved as ${hd.name}.`); offerMail(blob, hd.name); return hd;
    } catch (e) { if (e?.name === "AbortError") return handle; }
  }
  const url = URL.createObjectURL(blob), a = h("a", { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
  toast(`Saved to your downloads as ${name}.`);
  return handle;
}

/* ---------- recent files (kept on this device) ---------- */
const readIdx = async () => { try { const b = await store().blob("open:index"); return b ? JSON.parse(await b.text()) : []; } catch { return []; } };
const putIdx = (v) => store().putBlob("open:index", new Blob([JSON.stringify(v)], { type: "application/json" }));
async function remember(file, kind, id = null) {
  if (file.size > 25 * 1048576) return id;
  try {
    const S = store(), idx = await readIdx();
    id ||= idx.find((x) => x.name === file.name && x.size === file.size)?.id || newId("o");
    await S.putBlob(`open:${id}`, file);
    const keep = idx.filter((x) => x.id !== id);
    keep.unshift({ id, name: file.name, size: file.size, kind, opened: Date.now() });
    for (const old of keep.slice(12)) await S.dropBlobs([`open:${old.id}`]);
    await putIdx(keep.slice(0, 12));
  } catch { /* storage full or private window */ }
  return id;
}

/* ======================================================================================================== view ====== */
export async function openDoc({ main, setTitle, query, onCleanup }) {
  setTitle("Open a document");
  main.className = "main wide od";
  let dirty = false;
  const guard = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
  window.addEventListener("beforeunload", guard);
  onCleanup?.(() => { window.removeEventListener("beforeunload", guard); document.removeEventListener("keydown", keys); });
  let saveNow = null;
  const keys = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && saveNow) { e.preventDefault(); saveNow(); } };
  document.addEventListener("keydown", keys);

  async function open(file, handle = null, recentId = null) {
    if (!file) return;
    if (file.size > MAX) return toast("That file is over 60 MB, too big to open here.");
    const kind = await detectKind(file);
    if (kind === "media") { putFiles([{ file, handle }]); return go("/player?from=launch"); }
    if (kind === "pdf") { const { keepPdf } = await import("../docs/pdfreader.js"); const id = await keepPdf(file); return go(`/docs/pdf?f=${id}`); }
    const id = await remember(file, kind, recentId);
    history.replaceState(null, "", id ? `/open?f=${id}` : "/open");
    setTitle(file.name);
    const wait = h("div", { class: "od-wait" }, h("div", { class: "rs-working" }, h("span", { class: "rs-dots3" }, h("i"), h("i"), h("i")), `Opening ${file.name}…`));
    main.replaceChildren(wait);
    try {
      const ctx = { file, handle, kind, id, main, setDirty: (v) => { dirty = v; bar.classList.toggle("dirty", v); }, onSave: (fn) => (saveNow = fn), back: () => { if (dirty && !confirm("Leave without saving your changes?")) return; dirty = false; saveNow = null; home(); } };
      const bar = topBar(ctx);
      ctx.bar = bar;
      const view = /^(word|odt|rtf|html|epub|doc)$/.test(kind) ? await wordView(ctx) : /^(xlsx|ods|csv|tsv|xls)$/.test(kind) ? await sheetView(ctx) : /^(pptx|odp|ppt)$/.test(kind) ? await slidesView(ctx) : await textView(ctx);
      main.replaceChildren(bar, view);
    } catch (e) {
      console.error("[open]", e);
      main.replaceChildren(h("div", { class: "od-fail" }, icon("file"), h("b", null, "This file couldn't be opened"), h("p", { class: "muted" }, e.message || "It may be damaged, or a type Simrah can't read yet."), h("button", { type: "button", class: "btn soft", onclick: home }, icon("back"), "Open another file")));
    }
  }

  function topBar(ctx) {
    return h("header", { class: "od-top" },
      h("button", { type: "button", class: "icon-btn", "aria-label": "Close this file", onclick: ctx.back }, icon("back")),
      h("div", { class: "od-name" }, h("b", null, ctx.file.name), h("small", null, `${KIND_NAME[ctx.kind] || "Document"} · ${(ctx.file.size / 1024 < 1024 ? `${Math.max(1, Math.round(ctx.file.size / 1024))} KB` : `${(ctx.file.size / 1048576).toFixed(1)} MB`)}${ctx.handle ? " · saves back to the file" : ""}`)),
      h("span", { class: "od-dirty", title: "Not saved yet" }, "Unsaved"),
      h("div", { class: "od-actions" }));
  }

  async function home() {
    setTitle("Open a document");
    history.replaceState(null, "", "/open");
    const pick = async () => {
      if (window.showOpenFilePicker) {
        try { const [hd] = await window.showOpenFilePicker({ types: [{ description: "Documents", accept: { "application/octet-stream": ACCEPT.split(",").filter((x) => x.startsWith(".")) } }] }); return open(await hd.getFile(), hd); }
        catch (e) { if (e?.name === "AbortError") return; }
      }
      const inp = h("input", { type: "file", accept: ACCEPT, class: "hidden" });
      inp.addEventListener("change", () => open(inp.files?.[0])); inp.click();
    };
    const drop = h("div", { class: "od-drop", role: "button", tabindex: "0" }, icon("file"), h("b", null, "Open a document"), h("span", null, "PDF, Word, Excel, PowerPoint, text, CSV and more. Simrah works out the type by itself."), h("span", { class: "btn primary" }, icon("upload"), "Choose a file"));
    drop.addEventListener("click", pick); drop.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
    drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
    drop.addEventListener("dragleave", () => drop.classList.remove("over"));
    drop.addEventListener("drop", async (e) => { e.preventDefault(); drop.classList.remove("over"); const it = [...(e.dataTransfer?.items || [])][0]; const hd = it?.getAsFileSystemHandle ? await it.getAsFileSystemHandle().catch(() => null) : null; open(e.dataTransfer.files[0], hd?.kind === "file" ? hd : null); });
    const recent = h("div", { class: "od-recent" });
    const idx = await readIdx();
    if (idx.length) recent.append(h("h3", null, "Recent"), ...idx.map((r) => {
      const row = h("div", { class: "od-row" },
        h("button", { type: "button", class: "od-open" }, h("span", { class: `od-ic k-${r.kind}` }, icon(/xls|ods|csv|tsv/.test(r.kind) ? "calc" : /ppt|odp/.test(r.kind) ? "layers" : "paper")), h("span", null, h("b", null, r.name), h("small", null, `${KIND_NAME[r.kind] || ""} · ${new Date(r.opened).toLocaleDateString()}`))),
        h("button", { type: "button", class: "icon-btn", "aria-label": `Remove ${r.name} from recent` }, icon("close")));
      row.firstChild.addEventListener("click", async () => { const b = await store().blob(`open:${r.id}`); if (!b) return toast("That file is no longer on this device."); open(new File([b], r.name, { type: b.type }), null, r.id); });
      row.lastChild.addEventListener("click", async () => { await store().dropBlobs([`open:${r.id}`]); await putIdx((await readIdx()).filter((x) => x.id !== r.id)); row.remove(); });
      return row;
    }));
    main.replaceChildren(h("div", { class: "od-home" }, drop,
      h("p", { class: "od-hint muted" }, icon("lock"), "Files open on this device and are never uploaded. To make Simrah your document app, install it (Add to Home screen / Install app), then choose Simrah under “Open with”."),
      recent));
  }

  const launched = takeFiles("docs");
  if (launched.length) return open(launched[0].file, launched[0].handle);
  const fid = query.get("f");
  if (fid) { const r = (await readIdx()).find((x) => x.id === fid); const b = r && (await store().blob(`open:${fid}`)); if (b) return open(new File([b], r.name, { type: b.type }), null, fid); }
  home();
}

/* small helpers shared by the views */
const btn = (ic, label, fn, cls = "btn soft small") => { const b = h("button", { type: "button", class: cls, title: label }, icon(ic), h("span", { class: "od-lbl" }, label)); b.addEventListener("click", fn); return b; };
function actions(ctx, { save, copy, toOffice, editToggle }) {
  const box = ctx.bar.querySelector(".od-actions");
  const run = async (fn, b) => { b.disabled = true; try { await fn(); } catch (e) { toast(e.message || "That didn't work. Try again."); } finally { b.disabled = false; } };
  const saveB = btn("save", "Save", () => run(save, saveB), "btn primary small");
  ctx.onSave(() => run(save, saveB));
  box.replaceChildren(...[editToggle, saveB, btn("download", "Save a copy", (e) => run(copy, e.currentTarget)), toOffice ? btn("sparkle", "Open in Simrah Office", (e) => run(toOffice, e.currentTarget)) : null].filter(Boolean));
}

/* ======================================================================================================== Word ====== */
async function wordView(ctx) {
  const { file, kind } = ctx;
  const R = await import("../docs/reader.js"), IO = await import("../docs/officeio.js"), { adopt } = await import("../docs/office.js");
  const buf = await file.arrayBuffer();
  let html = "", note = "";
  if (kind === "word") {
    const own = await IO.docxToHtml(buf.slice(0)).catch(() => "");
    try { const W = await import("../docs/word.js"); html = W.pickWriterHtml(own, (await W.wordToHtml(buf.slice(0))).html); } catch { html = own; }
  } else if (kind === "odt") html = IO.mdToHtml(await R.odfMd(buf));
  else if (kind === "epub") { const e = await R.epubMd(buf); html = IO.mdToHtml((e.title ? `# ${e.title}\n\n` : "") + e.text); }
  else if (kind === "html") { const d = new DOMParser().parseFromString(await file.text(), "text/html"); d.querySelectorAll("script,style,iframe,object,embed,link,meta,noscript").forEach((x) => x.remove()); html = d.body.innerHTML; }
  else if (kind === "rtf") html = IO.mdToHtml(rtfText(await file.text()));
  else { html = IO.mdToHtml(R.rescueText(buf)); note = "This is an old Word file (.doc). Simrah has rescued its text; pictures and layout may be missing. Save keeps it as a modern Word file (.docx)."; }
  if (!html.replace(/<[^>]+>/g, "").trim()) html = "<p><br></p>";

  const page = h("article", { class: "od-page", spellcheck: "true", "aria-label": "Document" });
  adopt(page, html);
  page.querySelectorAll("a[href]").forEach((a) => { a.target = "_blank"; a.rel = "noopener noreferrer"; });
  const outline = h("nav", { class: "od-outline", "aria-label": "Outline" });
  const count = h("small", { class: "od-count" });
  let size = Number(localStorage.getItem("od-size")) || 17;
  const apply = () => { page.style.fontSize = `${size}px`; localStorage.setItem("od-size", size); };
  const refresh = () => {
    const words = (page.innerText.match(/\S+/g) || []).length;
    count.textContent = `${words.toLocaleString()} words · about ${Math.max(1, Math.round(words / 230))} min read`;
    const heads = [...page.querySelectorAll("h1,h2,h3")].slice(0, 200);
    outline.replaceChildren(...(heads.length ? [h("b", null, "Outline"), ...heads.map((x) => { const b = h("button", { type: "button", class: `lv-${x.tagName[1]}` }, x.textContent.trim().slice(0, 70) || "(untitled)"); b.addEventListener("click", () => x.scrollIntoView({ behavior: "smooth", block: "start" })); return b; })] : []));
    outline.classList.toggle("hidden", !heads.length);
  };
  const cmd = (c, v = null) => () => { page.focus(); document.execCommand(c, false, v); ctx.setDirty(true); };
  const tools = h("div", { class: "od-tools hidden", role: "toolbar", "aria-label": "Formatting" },
    ...[["undo", "Undo", cmd("undo")], ["redo", "Redo", cmd("redo")], ["heading", "Heading", () => { const blk = document.queryCommandValue("formatBlock"); cmd("formatBlock", /h2/i.test(blk) ? "p" : "h2")(); }], ["bold", "Bold", cmd("bold")], ["italic", "Italic", cmd("italic")], ["underline", "Underline", cmd("underline")], ["listul", "Bullets", cmd("insertUnorderedList")], ["listol", "Numbers", cmd("insertOrderedList")]]
      .map(([ic, label, fn]) => { const b = h("button", { type: "button", class: "od-tool", "aria-label": label, title: label }, icon(ic)); b.addEventListener("mousedown", (e) => e.preventDefault()); b.addEventListener("click", fn); return b; }),
    h("span", { class: "od-sep" }),
    h("button", { type: "button", class: "od-tool", "aria-label": "Smaller text", onclick: () => { size = Math.max(12, size - 1); apply(); } }, "A−"),
    h("button", { type: "button", class: "od-tool", "aria-label": "Bigger text", onclick: () => { size = Math.min(28, size + 1); apply(); } }, "A+"));
  let editing = false;
  const editB = btn("pencil", "Edit", () => {
    editing = !editing;
    page.contentEditable = editing ? "true" : "false";
    tools.classList.toggle("hidden", !editing);
    editB.classList.toggle("on", editing);
    editB.querySelector(".od-lbl").textContent = editing ? "Done" : "Edit";
    if (editing) page.focus(); else refresh();
  });
  page.addEventListener("input", () => ctx.setDirty(true));
  page.addEventListener("blur", refresh);
  let handle = kind === "word" ? ctx.handle : null;
  const name = `${safe(baseOf(file.name))}.docx`;
  const docx = () => IO.htmlToDocx(page, { title: baseOf(file.name) });
  actions(ctx, {
    editToggle: editB,
    save: async () => { handle = await saveLocal(await docx(), name, { handle }); ctx.setDirty(false); },
    copy: async () => {
      const fmt = await pickFormat([["docx", "Word (.docx)"], ["txt", "Plain text (.txt)"], ["md", "Markdown (.md)"], ["html", "Web page (.html)"]]);
      if (!fmt) return;
      const blob = fmt === "docx" ? await docx() : fmt === "md" ? new Blob([IO.htmlToMd(page)], { type: MIME.md }) : fmt === "html" ? new Blob([`<!doctype html><meta charset="utf-8"><title>${baseOf(file.name).replace(/</g, "")}</title>${page.innerHTML}`], { type: MIME.html }) : new Blob([page.innerText], { type: MIME.txt });
      await saveLocal(blob, `${safe(baseOf(file.name))}.${fmt}`, { copy: true });
    },
    toOffice: async () => { const { createOfficeFile } = await import("../docs/office.js"); const f = await createOfficeFile("write", { title: baseOf(file.name), html: page.innerHTML }); go(`/docs/write?f=${f.id}`); },
  });
  apply(); refresh();
  return h("div", { class: "od-word" }, note ? h("p", { class: "od-note" }, note) : null, tools, h("div", { class: "od-wordwrap" }, outline, h("div", { class: "od-paper" }, page)), count);
}
/** Plain text out of RTF: good enough to read and keep editing. Pure. */
export function rtfText(rtf) {
  let s = String(rtf).replace(/\{\\\*[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, "").replace(/\{\\(fonttbl|colortbl|stylesheet|info|pict)[\s\S]*?\}\s*\}/g, "");
  s = s.replace(/\\par[d]?\b ?/g, "\n").replace(/\\line\b ?/g, "\n").replace(/\\tab\b ?/g, "\t").replace(/\\'([0-9a-f]{2})/gi, (_, x) => String.fromCharCode(parseInt(x, 16))).replace(/\\u(-?\d+)\??/g, (_, n) => String.fromCharCode((Number(n) + 65536) % 65536));
  return s.replace(/\\[a-z]+-?\d* ?/gi, "").replace(/[{}]/g, "").replace(/\n{3,}/g, "\n\n").trim();
}
function pickFormat(opts) {
  return new Promise((resolve) => import("../ui.js").then(({ sheet }) => sheet("Save a copy as", (close) => h("div", { class: "od-formats" }, ...opts.map(([v, label]) => h("button", { type: "button", class: "btn soft", onclick: () => close(v) }, label)))).then(resolve)));
}

/* ======================================================================================================== Sheets ==== */
async function sheetView(ctx) {
  const { file, kind } = ctx;
  const IO = await import("../docs/officeio.js"), C = await import("../docs/sheetcalc.js");
  let sheets, note = "";
  if (kind === "xlsx") sheets = await IO.xlsxToBook(await file.arrayBuffer());
  else if (kind === "ods") sheets = await odsToBook(await file.arrayBuffer());
  else if (kind === "xls") { const { rescueText } = await import("../docs/reader.js"); sheets = [gridToSheet("Sheet1", rescueText(await file.arrayBuffer()).split("\n").filter((l) => l.trim()).map((l) => l.split(/\t| {2,}/)))]; note = "This is an old Excel file (.xls). Simrah has rescued its text into cells; formulas and formatting may be missing. Save keeps it as a modern Excel file (.xlsx)."; }
  else { const { parseCsv } = await import("../docs/reader.js"); sheets = [gridToSheet(baseOf(file.name).slice(0, 31) || "Sheet1", parseCsv(await file.text(), kind === "tsv" ? "\t" : guessSep(await file.slice(0, 4000).text())))]; }
  let si = 0, sel = "A1", wb = C.workbook(sheets);
  const ref = h("input", { class: "od-ref", "aria-label": "Cell", value: "A1" });
  const fx = h("input", { class: "od-fx", "aria-label": "Cell content or formula", placeholder: "Type a value or a formula like =SUM(A1:A5)" });
  const grid = h("div", { class: "od-grid", tabindex: "0" });
  const tabs = h("div", { class: "od-tabs", role: "tablist" });
  const LIMIT_R = 1000, LIMIT_C = 60;
  const show = (v) => (v instanceof C.FormulaError ? v.code : typeof v === "number" ? (Number.isInteger(v) ? String(v) : String(Math.round(v * 1e6) / 1e6)) : typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : String(v ?? ""));
  const draw = () => {
    const s = sheets[si], rows = Math.min(LIMIT_R, s.rows), cols = Math.min(LIMIT_C, s.cols);
    const t = h("table", { class: "od-table" });
    const head = h("tr", null, h("th", { class: "od-corner" }));
    for (let c = 0; c < cols; c++) { const th = h("th", null, C.colName(c)); if (s.widths?.[c]) th.style.minWidth = `${Math.min(400, s.widths[c])}px`; head.append(th); }
    const body = h("tbody");
    for (let r = 0; r < rows; r++) {
      const tr = h("tr", null, h("th", null, String(r + 1)));
      for (let c = 0; c < cols; c++) {
        const k = `${C.colName(c)}${r + 1}`, raw = s.cells[k];
        const td = h("td", { "data-ref": k });
        if (raw !== undefined && raw !== "") { const v = wb.value(si, k); td.textContent = show(v); if (typeof v === "number") td.classList.add("num"); if (v instanceof C.FormulaError) td.classList.add("err"); if (String(raw).startsWith("=")) td.classList.add("fx"); }
        if (s.fmt?.[k]?.b) td.classList.add("b");
        if (k === sel) td.classList.add("sel");
        tr.append(td);
      }
      body.append(tr);
    }
    t.append(h("thead", null, head), body);
    grid.replaceChildren(t);
    tabs.replaceChildren(...sheets.map((sh, i) => { const b = h("button", { type: "button", role: "tab", "aria-selected": String(i === si), class: "od-tab" + (i === si ? " on" : "") }, sh.name); b.addEventListener("click", () => { si = i; sel = "A1"; draw(); focusCell(); }); return b; }),
      h("button", { type: "button", class: "od-tab add", "aria-label": "Add a sheet", onclick: () => { sheets.push({ name: `Sheet${sheets.length + 1}`, cells: {}, fmt: {}, widths: {}, rows: 50, cols: 12 }); si = sheets.length - 1; wb = C.workbook(sheets); ctx.setDirty(true); draw(); } }, "+"));
  };
  const focusCell = () => { ref.value = sel; fx.value = sheets[si].cells[sel] ?? ""; grid.querySelectorAll("td.sel").forEach((x) => x.classList.remove("sel")); grid.querySelector(`td[data-ref="${sel}"]`)?.classList.add("sel"); };
  const commit = () => {
    const s = sheets[si], v = fx.value;
    if ((s.cells[sel] ?? "") === v) return;
    if (v === "") delete s.cells[sel]; else s.cells[sel] = v;
    const p = C.parseRef(sel); if (p) { s.rows = Math.max(s.rows, p.r + 20); s.cols = Math.max(s.cols, p.c + 4); }
    wb = C.workbook(sheets); ctx.setDirty(true); draw(); focusCell();
  };
  const move = (dr, dc) => { const p = C.parseRef(sel); sel = C.refName(Math.max(0, p.r + dr), Math.max(0, p.c + dc)); focusCell(); grid.querySelector("td.sel")?.scrollIntoView({ block: "nearest", inline: "nearest" }); };
  grid.addEventListener("click", (e) => { const td = e.target.closest("td[data-ref]"); if (td) { sel = td.dataset.ref; focusCell(); } });
  grid.addEventListener("dblclick", (e) => { if (e.target.closest("td")) { fx.focus(); fx.select(); } });
  grid.addEventListener("keydown", (e) => {
    const k = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], Enter: [1, 0], Tab: [0, e.shiftKey ? -1 : 1] }[e.key];
    if (k) { e.preventDefault(); return move(...k); }
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); fx.value = ""; commit(); return; }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) { fx.value = ""; fx.focus(); }
  });
  fx.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); commit(); move(1, 0); grid.focus(); } else if (e.key === "Escape") { focusCell(); grid.focus(); } else if (e.key === "Tab") { e.preventDefault(); commit(); move(0, 1); grid.focus(); } });
  fx.addEventListener("blur", commit);
  ref.addEventListener("change", () => { const p = C.parseRef(ref.value.trim()); if (p) { sel = C.refName(p.r, p.c); focusCell(); grid.querySelector("td.sel")?.scrollIntoView({ block: "center", inline: "center" }); } else ref.value = sel; });
  let handle = kind === "xlsx" || kind === "csv" ? ctx.handle : null;
  const asCsv = kind === "csv" || kind === "tsv";
  const outName = (ext) => `${safe(baseOf(file.name))}.${ext}`;
  const csv = () => new Blob([IO.csvOf(sheets[si], wb.value, si)], { type: MIME.csv });
  actions(ctx, {
    save: async () => { commit(); handle = await saveLocal(asCsv && sheets.length === 1 ? csv() : IO.bookToXlsx(sheets, wb.value), outName(asCsv && sheets.length === 1 ? (kind === "tsv" ? "csv" : "csv") : "xlsx"), { handle }); ctx.setDirty(false); },
    copy: async () => { commit(); const fmt = await pickFormat([["xlsx", "Excel (.xlsx)"], ["csv", "CSV of this sheet (.csv)"]]); if (fmt) await saveLocal(fmt === "csv" ? csv() : IO.bookToXlsx(sheets, wb.value), outName(fmt), { copy: true }); },
    toOffice: async () => { commit(); const { createOfficeFile } = await import("../docs/office.js"); const f = await createOfficeFile("sheet", { title: baseOf(file.name), sheets }); go(`/docs/sheet?f=${f.id}`); },
  });
  draw(); focusCell();
  const big = sheets[si].rows > LIMIT_R || sheets[si].cols > LIMIT_C;
  return h("div", { class: "od-sheet" }, note ? h("p", { class: "od-note" }, note) : null, h("div", { class: "od-fxbar" }, ref, h("span", { class: "od-fxlabel" }, "fx"), fx), grid, tabs,
    big ? h("small", { class: "muted" }, `Showing the first ${LIMIT_R} rows and ${LIMIT_C} columns. Everything is kept when you save.`) : null);
}
const guessSep = (s) => { const first = s.split("\n")[0] || ""; const n = (c) => first.split(c).length; return n(";") > n(",") && n(";") > n("\t") ? ";" : n("\t") > n(",") ? "\t" : ","; };
function gridToSheet(name, rows) {
  const cells = {}; let maxC = 0;
  rows.slice(0, 20000).forEach((r, ri) => r.forEach((v, ci) => { if (String(v).trim() !== "") { cells[`${colName(ci)}${ri + 1}`] = String(v); maxC = Math.max(maxC, ci + 1); } }));
  return { name, cells, fmt: {}, widths: {}, rows: Math.max(50, rows.length + 20), cols: Math.max(12, maxC + 4) };
}
const colName = (i) => { let s = ""; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
async function odsToBook(buf) {
  const { readZip } = await import("../docs/reader.js");
  const z = await readZip(buf), d = new DOMParser().parseFromString(await z.text("content.xml"), "application/xml");
  const byLocal = (root, n) => [...root.getElementsByTagName("*")].filter((x) => x.localName === n);
  const out = [];
  for (const t of byLocal(d, "table").slice(0, 30)) {
    const rows = [];
    for (const r of byLocal(t, "table-row")) {
      const rep = Math.min(Number(r.getAttribute("table:number-rows-repeated")) || 1, 500);
      const row = [];
      for (const c of [...r.children].filter((x) => x.localName === "table-cell" || x.localName === "covered-table-cell")) {
        const n = Math.min(Number(c.getAttribute("table:number-columns-repeated")) || 1, 200);
        const f = c.getAttribute("table:formula"), val = f ? "=" + f.replace(/^of:=/, "").replace(/\[\.([A-Z]+\d+)\]/g, "$1").replace(/\[\.([A-Z]+\d+):\.([A-Z]+\d+)\]/g, "$1:$2") : c.getAttribute("office:value") ?? c.textContent;
        for (let k = 0; k < n; k++) row.push(val);
      }
      for (let k = 0; k < rep; k++) rows.push(row);
      if (rows.length > 20000) break;
    }
    while (rows.length && rows[rows.length - 1].every((x) => !String(x).trim())) rows.pop();
    out.push(gridToSheet(t.getAttribute("table:name") || `Sheet${out.length + 1}`, rows));
  }
  return out.length ? out : [gridToSheet("Sheet1", [])];
}

/* ======================================================================================================== Slides ==== */
async function slidesView(ctx) {
  const { file, kind } = ctx;
  const IO = await import("../docs/officeio.js");
  let slides, note = "";
  if (kind === "pptx") slides = await IO.pptxToDeck(await file.arrayBuffer());
  else {
    const R = await import("../docs/reader.js");
    const md = kind === "odp" ? await R.odfMd(await file.arrayBuffer()) : R.rescueText(await file.arrayBuffer());
    slides = kind === "odp" ? md.split(/\n(?=## )/).map((part) => { const lines = part.replace(/^## /, "").split("\n").map((l) => l.trim()).filter(Boolean); return { title: lines[0] || "", body: lines.slice(1).join("\n") }; })
      : md.split(/\n{2,}/).filter((p) => p.trim()).slice(0, 200).map((p) => { const l = p.split("\n"); return { title: l[0].slice(0, 120), body: l.slice(1).join("\n") }; });
    slides = slides.filter((s) => s.title || s.body).map((s, i) => ({ id: `s${i}`, layout: i ? "bullets" : "title", image: "", notes: "", ...s }));
    if (!slides.length) slides = [{ id: "s0", layout: "title", title: baseOf(file.name), body: "", image: "", notes: "" }];
    if (kind === "ppt") note = "This is an old PowerPoint file (.ppt). Simrah has rescued its text into slides; pictures and design may be missing. Save keeps it as a modern PowerPoint file (.pptx).";
  }
  let at = 0, editing = false;
  const thumbs = h("div", { class: "od-thumbs", role: "listbox", "aria-label": "Slides" });
  const stage = h("div", { class: "od-slidewrap" });
  const counter = h("span", { class: "od-counter" });
  const slideEl = (s, big = false) => h("div", { class: `od-slide l-${s.layout}${big ? " big" : ""}` },
    h("div", { class: "od-st", "data-f": "title" }, s.title || (big ? "" : " ")),
    s.layout !== "title" || s.body ? h("ul", { class: "od-sb", "data-f": "body" }, ...String(s.body || "").split("\n").filter((l) => l.trim()).map((l) => h("li", null, l.replace(/^[-•*]\s*/, "")))) : null,
    s.image ? h("img", { class: "od-si", src: s.image, alt: "" }) : null);
  const read = () => { // edits on the big slide back into the deck
    const s = slides[at], big = stage.querySelector(".od-slide");
    if (!big) return;
    const t = big.querySelector(".od-st")?.innerText.trim() ?? s.title, b = [...(big.querySelector(".od-sb")?.querySelectorAll("li") || [])].map((li) => li.innerText.trim()).filter(Boolean).join("\n");
    if (t !== s.title || b !== (s.body || "").split("\n").map((l) => l.replace(/^[-•*]\s*/, "").trim()).filter(Boolean).join("\n")) { s.title = t; s.body = b; ctx.setDirty(true); }
  };
  const draw = () => {
    const big = slideEl(slides[at], true);
    if (editing) { for (const el of big.querySelectorAll(".od-st, .od-sb")) el.contentEditable = "true"; if (!big.querySelector(".od-sb")) { const ul = h("ul", { class: "od-sb", "data-f": "body", contenteditable: "true" }, h("li", null, "")); big.querySelector(".od-st").after(ul); } }
    big.addEventListener("focusout", read);
    stage.replaceChildren(big);
    counter.textContent = `${at + 1} / ${slides.length}`;
    thumbs.replaceChildren(...slides.map((s, i) => { const b = h("button", { type: "button", role: "option", "aria-selected": String(i === at), class: "od-thumb" + (i === at ? " on" : ""), "aria-label": `Slide ${i + 1}` }, h("span", null, String(i + 1)), slideEl(s)); b.addEventListener("click", () => { read(); at = i; draw(); }); return b; }));
    thumbs.children[at]?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };
  const step = (d) => { read(); at = Math.max(0, Math.min(slides.length - 1, at + d)); draw(); };
  const present = () => {
    read();
    let i = at;
    const box = h("div", { class: "od-present", tabindex: "-1" });
    const paint = () => box.replaceChildren(slideEl(slides[i], true), h("span", { class: "od-pcount" }, `${i + 1} / ${slides.length}`));
    const close = () => { try { window.screen.orientation?.unlock?.(); } catch { /* not a phone */ } document.removeEventListener("keydown", key); box.remove(); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
    const key = (e) => { if (["ArrowRight", "PageDown", " ", "Enter"].includes(e.key)) { e.preventDefault(); if (i < slides.length - 1) { i++; paint(); } } else if (["ArrowLeft", "PageUp", "Backspace"].includes(e.key)) { e.preventDefault(); if (i) { i--; paint(); } } else if (e.key === "Escape") close(); };
    box.addEventListener("click", (e) => { if (e.clientX < innerWidth / 3) { if (i) i--; } else if (i < slides.length - 1) i++; else return close(); paint(); });
    document.addEventListener("keydown", key);
    document.body.append(box); paint(); box.focus();
    box.requestFullscreen?.({ navigationUI: "hide" }).then(() => window.screen.orientation?.lock?.("landscape").catch(() => {})).catch(() => {}); // v2.51.1 phones turn sideways for slides
    document.addEventListener("fullscreenchange", function off() { if (!document.fullscreenElement) { document.removeEventListener("fullscreenchange", off); if (box.isConnected) close(); } });
  };
  const editB = btn("pencil", "Edit", () => { read(); editing = !editing; editB.classList.toggle("on", editing); editB.querySelector(".od-lbl").textContent = editing ? "Done" : "Edit"; draw(); });
  const tools = h("div", { class: "od-slidebar" },
    h("button", { type: "button", class: "icon-btn", "aria-label": "Previous slide", onclick: () => step(-1) }, icon("back")), counter,
    h("button", { type: "button", class: "icon-btn", "aria-label": "Next slide", onclick: () => step(1) }, icon("next")),
    h("span", { class: "smp-gap" }),
    h("button", { type: "button", class: "btn soft small", onclick: () => { read(); slides.splice(at + 1, 0, { id: `n${Date.now()}`, layout: "bullets", title: "New slide", body: "", image: "", notes: "" }); at++; ctx.setDirty(true); if (!editing) editB.click(); else draw(); } }, icon("plus"), "Slide"),
    h("button", { type: "button", class: "btn primary small", onclick: present }, icon("play"), "Present"));
  let handle = kind === "pptx" ? ctx.handle : null;
  const pptx = async () => { read(); const { THEMES } = await import("../docs/office.js"); return IO.deckToPptx({ slides }, THEMES.simrah); };
  const name = `${safe(baseOf(file.name))}.pptx`;
  actions(ctx, {
    editToggle: editB,
    save: async () => { handle = await saveLocal(await pptx(), name, { handle }); ctx.setDirty(false); },
    copy: async () => saveLocal(await pptx(), name, { copy: true }),
    toOffice: async () => { read(); const { createOfficeFile } = await import("../docs/office.js"); const f = await createOfficeFile("slides", { title: baseOf(file.name), deck: { slides } }); go(`/docs/slides?f=${f.id}`); },
  });
  const wrap = h("div", { class: "od-slides", tabindex: "0" }, note ? h("p", { class: "od-note" }, note) : null, tools, stage, thumbs);
  wrap.addEventListener("keydown", (e) => { if (e.target.isContentEditable) return; if (e.key === "ArrowRight" || e.key === "PageDown") step(1); else if (e.key === "ArrowLeft" || e.key === "PageUp") step(-1); });
  draw();
  return wrap;
}

/* ======================================================================================================== Text ====== */
async function textView(ctx) {
  const { file, kind } = ctx;
  let text = await file.text();
  if (kind === "json") { try { text = JSON.stringify(JSON.parse(text), null, 2); } catch { /* keep it as it is */ } }
  const area = h("textarea", { class: "od-text", spellcheck: kind === "text" || kind === "md" ? "true" : "false", "aria-label": file.name, wrap: "soft" });
  area.value = text;
  const preview = h("div", { class: "od-md hidden" });
  const status = h("small", { class: "od-count" });
  const stat = () => { const v = area.value; status.textContent = `${v.split("\n").length.toLocaleString()} lines · ${(v.match(/\S+/g) || []).length.toLocaleString()} words`; };
  area.addEventListener("input", () => { ctx.setDirty(true); stat(); });
  area.addEventListener("keydown", (e) => { if (e.key === "Tab" && !e.shiftKey) { e.preventDefault(); document.execCommand("insertText", false, "  "); } });
  let mono = kind !== "text" && kind !== "md", wrapOn = true;
  const view = h("div", { class: "od-textbar" },
    h("button", { type: "button", class: "chip" + (mono ? " on" : ""), onclick: (e) => { mono = !mono; e.currentTarget.classList.toggle("on", mono); area.classList.toggle("mono", mono); } }, "Fixed width"),
    h("button", { type: "button", class: "chip on", onclick: (e) => { wrapOn = !wrapOn; e.currentTarget.classList.toggle("on", wrapOn); area.wrap = wrapOn ? "soft" : "off"; } }, "Wrap lines"),
    kind === "md" ? h("button", { type: "button", class: "chip", onclick: (e) => { const on = preview.classList.toggle("hidden"); e.currentTarget.classList.toggle("on", !on); preview.replaceChildren(mdEl(area.value)); area.classList.toggle("hidden", !on); } }, "Preview") : null);
  area.classList.toggle("mono", mono);
  let handle = ctx.handle;
  const ext = extOf(file.name) || (kind === "md" ? "md" : kind === "json" ? "json" : "txt");
  const blob = () => new Blob([area.value], { type: MIME[ext] || file.type || "text/plain" });
  actions(ctx, {
    save: async () => { handle = await saveLocal(blob(), `${safe(baseOf(file.name))}.${ext}`, { handle }); ctx.setDirty(false); },
    copy: async () => saveLocal(blob(), `${safe(baseOf(file.name))}.${ext}`, { copy: true }),
    toOffice: kind === "text" || kind === "md" ? async () => { const IO = await import("../docs/officeio.js"); const { createOfficeFile } = await import("../docs/office.js"); const f = await createOfficeFile("write", { title: baseOf(file.name), html: IO.mdToHtml(area.value) }); go(`/docs/write?f=${f.id}`); } : null,
  });
  stat();
  return h("div", { class: "od-textwrap" }, view, area, preview, status);
}

export const _test = { detectKind, rtfText, guessSep, gridToSheet };
