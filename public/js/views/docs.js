// v2.34 Simrah Docs: a document scanner and a full document toolbox on the phone, with Simrah to read, explain,
// translate and answer questions. Built after comparing Adobe Scan, Microsoft Lens, CamScanner, Genius Scan, Google
// Drive scan, Apple Notes, vFlat, iLovePDF, Smallpdf, PDF24, WPS and Acrobat: everything they split across several
// paid apps is here, free of watermarks and daily limits, and files stay on the phone.
import { offerMail, mailBlob } from "../mailOffer.js";
import { api } from "../api.js";
import { go, state } from "../main.js";
import { hrefOn } from "../appSwitches.js";
import { h, icon, toast, sheet, confirmDialog } from "../ui.js";
import { docStore, newId } from "../docs/store.js";
import * as E from "../docs/engine.js";
import { pageJob, warmPages } from "../docs/pagework.js";
import { FILTERS, detectQuad, detectPage, fullQuad, decode, toCanvas, warp, applyFilter, quadMoved, sizeOf, canvasOf, rotate, growQuad } from "../docs/imaging.js";
import { ANY_ACCEPT } from "../docs/reader.js";
import { parseRanges, markdownTables } from "../docs/pdfkit.js";
import { buildDocx } from "../research/docx.js";
const partOn = (href) => state.user?.role === "admin" || hrefOn(href, state.config?.features); // v3.0 Writer, Sheets, Slides and PDF have their own switches

const V = "3.0.0";
const MODES = [
  { id: "document", label: "Document", ic: "file", filter: "auto", hint: "Fit the page inside the frame" },
  { id: "book", label: "Book", ic: "book", filter: "auto", hint: "Both pages of the open book: Simrah splits them" },
  { id: "id", label: "ID card", ic: "card", filter: "auto", hint: "Front of the card first, then the back" },
  { id: "receipt", label: "Receipt", ic: "coins", filter: "gray", hint: "Lay the receipt flat on a dark surface" },
  { id: "whiteboard", label: "Board", ic: "layers", filter: "colour", hint: "Whiteboard, chalkboard or slide on a screen" },
  { id: "card", label: "Business card", ic: "briefcase", filter: "auto", hint: "Simrah turns it into a phone contact" },
  { id: "photo", label: "Photo", ic: "image", filter: "original", hint: "Keeps the picture as it is" },
];
const TOOLS = [
  ["Convert", "Any file in, any format out", [
    { id: "to-pdf", t: "Anything to PDF", d: "Word, PowerPoint, Excel, pictures, e-books, web pages", ic: "file", accept: ANY_ACCEPT, multi: true, do: "pdf" },
    { id: "pdf-word", t: "PDF to Word", d: "Editable text, even from scans", ic: "pencil", accept: ".pdf,application/pdf", do: "word" },
    { id: "img-pdf", t: "Pictures to PDF", d: "Photos and screenshots, in order", ic: "image", accept: "image/*", multi: true, do: "pdf", crop: true },
    { id: "pdf-img", t: "PDF to pictures", d: "Every page as a JPG", ic: "image", accept: ".pdf,application/pdf", do: "images" },
    { id: "to-excel", t: "Tables to Excel", d: "From PDFs, scans, Word or CSV", ic: "calc", accept: ANY_ACCEPT, do: "excel" },
    { id: "ocr", t: "Picture to text", d: "Print and handwriting, many languages", ic: "scan", accept: "image/*,.pdf,application/pdf", multi: true, do: "text", crop: true },
  ]],
  ["Organise", "Pages in the right order and size", [
    { id: "merge", t: "Merge", d: "Join files of any type into one PDF", ic: "layers", accept: ANY_ACCEPT, multi: true, do: "pdf" },
    { id: "split", t: "Split", d: "By ranges, every page or every few", ic: "copy", accept: ".pdf,application/pdf", do: "split" },
    { id: "arrange", t: "Arrange pages", d: "Move, rotate, delete, extract", ic: "sliders", accept: ".pdf,application/pdf", do: "arrange" },
    { id: "compress", t: "Compress files", d: "PDF, photos, Word, PowerPoint, Excel, or under a size", ic: "shrink", href: "/docs/compress" }, // v3.4 any file, not only scans
  ]],
  ["Sign and edit", "Fill, sign and protect what's private", [
    { id: "pdfr", t: "PDF reader & editor", d: "Read, search, highlight, draw, sign, fill", ic: "file", fn: () => go("/docs/pdf") },
    { id: "sign", t: "Sign", d: "Draw or type your signature", ic: "pencil", accept: ANY_ACCEPT, do: "sign" },
    { id: "mysig", t: "My signatures", d: "Draw, type or upload a photo; saved on this phone", ic: "pencil", fn: () => manageSignatures() },
    { id: "fill", t: "Fill in a form", d: "Type on any page, add the date", ic: "paper", accept: ANY_ACCEPT, do: "addtext" },
    { id: "redact", t: "Hide private details", d: "Black out numbers and names for good", ic: "eyeoff", accept: ANY_ACCEPT, do: "redact" },
    { id: "watermark", t: "Watermark", d: "COPY, CONFIDENTIAL or your name", ic: "shield", accept: ANY_ACCEPT, do: "watermark" },
    { id: "numbers", t: "Page numbers", d: "Page 1 of 10, anywhere", ic: "cards", accept: ANY_ACCEPT, do: "numbers" },
  ]],
  ["Image tools", "On your phone, no AI, nothing uploaded", [
    { id: "i-size", t: "Resize & compress", d: "Under 100 KB for JAMB, portals, WhatsApp", ic: "shrink", href: "/docs/image?tool=size" },
    { id: "i-pp", t: "Passport photo", d: "35×45 mm, white background, print sheet", ic: "user", href: "/docs/image?tool=passport" },
    { id: "i-crop", t: "Crop & rotate", d: "Square, story, A4, straighten", ic: "expand", href: "/docs/image?tool=crop" },
    { id: "i-adj", t: "Adjust & filters", d: "Brighter, sharper, colour, B&W", ic: "sliders", href: "/docs/image?tool=adjust" },
    { id: "i-conv", t: "Convert pictures", d: "HEIC, PNG, WebP → JPG and back", ic: "refresh", href: "/docs/image?tool=convert" },
    { id: "i-text", t: "Text, watermark, logo", d: "Brand or protect your photos", ic: "pencil", href: "/docs/image?tool=text" },
    { id: "i-blur", t: "Blur private parts", d: "Faces, plates, account numbers", ic: "eyeoff", href: "/docs/image?tool=blur" },
    { id: "i-bg", t: "Remove background", d: "Plain backgrounds to white or clear", ic: "wand", href: "/docs/image?tool=bg" },
    { id: "i-col", t: "Collage & stitch", d: "Grids and long screenshots", ic: "layers", href: "/docs/image?tool=collage" },
  ]],
  ["Simrah understands it", "Ask, summarise, translate, learn", [
    { id: "summary", t: "Summarise", d: "The main points in a minute", ic: "sparkle", accept: ANY_ACCEPT, do: "summary", ai: true },
    { id: "explain", t: "Explain simply", d: "Letters, contracts, results in plain words", ic: "bulb", accept: ANY_ACCEPT, do: "explain", ai: true },
    { id: "translate", t: "Translate", d: "Hausa, Yoruba, Igbo, Igala, Arabic, French and more", ic: "globe", accept: ANY_ACCEPT, do: "translate", ai: true },
    { id: "ask", t: "Ask the document", d: "Answers with the page they came from", ic: "chat", accept: ANY_ACCEPT, do: "ask", ai: true },
    { id: "fields", t: "Read receipts and forms", d: "Totals, dates, ID numbers, contacts", ic: "coins", accept: ANY_ACCEPT, do: "fields", ai: true },
    { id: "gizmo", t: "Flashcards from notes", d: "A Simrah Gizmo deck from any document", ic: "bolt", accept: ANY_ACCEPT, do: "gizmo", ai: true },
  ]],
];

let ST = null, STU = "";
const store = () => { const u = state.user?.id || "guest"; if (!ST || STU !== u) { ST = docStore(u); STU = u; } return ST; };
let AI = null;
// v2.38 every language is offered even when the status call fails (it used to fall back to English alone).
export const LANGS = ["English", "Hausa", "Yoruba", "Igbo", "Nigerian Pidgin", "Arabic", "French", "Fulfulde", "Kanuri", "Igala", "Swahili", "Portuguese", "Spanish", "Chinese", "German", "Hindi", "Amharic", "Somali", "Zulu", "Twi", "Wolof"];
const aiStatus = async () => AI || api.get("/api/docs/status").then((s) => (AI = { ...s, langs: s.langs?.length > 1 ? s.langs : LANGS })).catch((e) => ({ ai: false, offline: e.status === 0 || navigator.onLine === false, langs: LANGS })); // v2.42.2 offline is not "AI off"
const fmtSize = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const when = (t) => { const d = new Date(t), s = (Date.now() - t) / 1000; return s < 60 ? "just now" : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" }); };
const urls = new Set();
const objUrl = (b) => { const u = URL.createObjectURL(b); urls.add(u); return u; };
const freeUrls = () => { for (const u of urls) URL.revokeObjectURL(u); urls.clear(); };

function css() { if (!document.getElementById("docs-style")) document.head.append(h("link", { id: "docs-style", rel: "stylesheet", href: `/css/docs.css?v=${V}` })); }
function busy(text) {
  const t = h("p", null, text), bar = h("i");
  const el = h("div", { class: "dc-busy", role: "status", "aria-live": "polite" }, h("div", { class: "dc-busy-card" }, h("span", { class: "dc-spin" }), t, h("span", { class: "dc-bar" }, bar)));
  document.body.append(el);
  return { set: (s, frac) => { t.textContent = s; if (frac != null) bar.style.setProperty("--p", `${Math.round(frac * 100)}%`); }, done: () => el.remove() };
}
function pick(accept, multiple = false, capture = "") {
  return new Promise((res) => {
    const i = h("input", { type: "file", accept, multiple, hidden: true, capture: capture || null });
    i.addEventListener("change", () => { res([...i.files]); i.remove(); });
    i.addEventListener("cancel", () => { res([]); i.remove(); });
    document.body.append(i); i.click();
  });
}
async function deliver(blob, name, share = false) {
  const file = new File([blob], name, { type: blob.type });
  if (share && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); offerMail(blob, name); return; } catch (e) { if (e?.name === "AbortError") return; } }
  const a = h("a", { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  toast(`Saved ${name} (${fmtSize(blob.size)}).`);
}
const capture = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } };
const working = (t) => h("div", { class: "rs-working" }, h("span", { class: "rs-dots3" }, h("i"), h("i"), h("i")), t);

/* ======================= entry ======================= */
export async function docs({ main, setTitle, params }) {
  import("../offline.js").then((o) => o.warmDocs()).catch(() => {}); // v2.42.2 the PDF tools, saved for offline
  // v2.42.5 on Wi-Fi, the phone text reader is made ready in the background (once), so scans are read offline too
  setTimeout(() => import("../docs/ocr.js").then(async (O) => { if (O.phoneReaderPossible() && !O.phoneReaderReady() && navigator.onLine !== false) { const D = await import("../datameter.js"); if (D.onWifi() && !D.lowData()) await O.preparePhoneReader(); } }).catch(() => {}), 6000);
  css(); freeUrls();
  setTitle("Simrah Docs");
  main.className = "main dc-main";
  if (params?.id === "image") { setTitle("Image tools"); const { imageStudio } = await import("../docs/imagetools.js"); return imageStudio(main, { busy, pick, deliver, toDoc: canvasesToDoc }); }
  if (params?.id === "compress") { const { compressApp } = await import("../docs/compress.js"); return compressApp(main, { setTitle, pick, deliver }); }
  if (params?.id === "pdf") { const { pdfApp } = await import("../docs/pdfreader.js"); return pdfApp(main, { setTitle, pick }); }
  if (["write", "sheet", "slides", "file"].includes(params?.id)) { const { officeApp } = await import("../docs/office.js"); return officeApp(main, { kind: params.id, setTitle, busy, pick, deliver }); }
  if (params?.id) return docPage(main, params.id, new URLSearchParams(location.search).get("do"));
  return home(main);
}

/** v2.42.5 Can this phone get a document's text: the AI, or the phone reader (downloaded, or offline-ready)? */
const canRead = (ai) => ai.ai || ai.offline || (() => { try { return localStorage.getItem("simrah.ocr.ready") === "1"; } catch { return false; } })();
/** v2.42.5 Read printed pages on the phone? Yes once it's downloaded; on Wi-Fi it downloads by itself; on mobile data
 * the person is asked once (about 6 MB). Offline with no reader: no, and the AI's reading waits for the connection. */
async function usePhoneReader() {
  try { return await (await import("../docs/ocr.js")).askPhoneReader(); } catch { return false; }
}

/* ======================= home ======================= */
// v2.45 Docs home, redesigned: a compact hero (Scan, Open a file, scan modes), Create (Writer, Sheets, Slides, PDF
// reader, open to edit), one Recent list for scans and Office files, then every tool in tidy categories with a
// "Popular" shelf and a tool search, instead of five long walls of cards.
const POPULAR = ["to-pdf", "pdf-word", "merge", "compress", "sign", "i-pp", "i-size", "summary"];
const CAT_ICON = { Convert: "refresh", Organise: "layers", "Sign and edit": "pencil", "Image tools": "image", "Simrah understands it": "sparkle" };
const CAT_SHORT = { Convert: "Convert", Organise: "Pages", "Sign and edit": "Sign & edit", "Image tools": "Images", "Simrah understands it": "Ask Simrah" };
let docsCat = "Popular";
async function home(main) {
  const S = store();
  let all = [];
  try { all = await S.list(); } catch (e) { main.replaceChildren(h("p", { class: "notice" }, e.message)); return; }
  const ai = await aiStatus();
  const { listOffice, removeOffice } = await import("../docs/office.js").catch(() => ({ listOffice: async () => [] }));
  const ofl = await listOffice().catch(() => []);
  const OFK = { write: ["paper", "Writer", "#2563eb"], sheet: ["calc", "Sheets", "#16a34a"], slides: ["layers", "Slides", "#ea580c"] };

  /* recent: scans and Office files together, newest first */
  const q = h("input", { class: "input dc-search", type: "search", placeholder: "Search your files and their words", "aria-label": "Search your files" });
  const list = h("div", { class: "dc2-files" });
  let showAll = false;
  const docRow = (d) => {
    const img = h("img", { alt: "", loading: "lazy" });
    if (d.pages[0]) S.blob(`${d.pages[0].id}:th`).then((b) => { if (b) img.src = objUrl(b); }).catch(() => {});
    const more = h("button", { class: "dc-more", type: "button", "aria-label": `More for ${d.title}` }, icon("more"));
    more.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); docMenu(d, () => home(main)); });
    return h("a", { class: "dc2-file", href: `/docs/${d.id}`, "data-link": "" }, h("span", { class: "dc2-th" }, img), h("span", { class: "grow" }, h("b", null, d.title || "Untitled"), h("small", null, `Scan · ${d.pages.length} page${d.pages.length === 1 ? "" : "s"} · ${when(d.updated)}`)), more);
  };
  const officeRow = (f) => {
    const del = h("button", { class: "dc-more", type: "button", "aria-label": `Delete ${f.title}` }, icon("trash"));
    del.addEventListener("click", async (e) => { e.preventDefault(); e.stopPropagation(); if (await confirmDialog(`Delete “${f.title}”?`, "It is removed from this phone.", "Delete", true)) { await removeOffice(f.id); home(main); } });
    return h("a", { class: "dc2-file", href: `/docs/${f.kind}?f=${f.id}`, "data-link": "" }, h("span", { class: "dc2-th ic", style: { "--c": OFK[f.kind]?.[2] || "#2563eb" } }, icon(OFK[f.kind]?.[0] || "file")), h("span", { class: "grow" }, h("b", null, f.title), h("small", null, `${OFK[f.kind]?.[1] || "File"} · ${when(f.updated)}`)), del);
  };
  const items = [...all.map((d) => ({ at: d.updated || d.created || 0, doc: d })), ...ofl.map((f) => ({ at: f.updated || 0, office: f }))].sort((a, b) => b.at - a.at);
  const drawFiles = () => {
    const t = q.value.trim().toLowerCase();
    const rows = items.filter((x) => !t || (x.doc ? `${x.doc.title} ${E.docText(x.doc)}` : `${x.office.title}`).toLowerCase().includes(t));
    if (!rows.length) { list.replaceChildren(h("div", { class: "dc-empty" }, icon("scan"), h("b", null, items.length ? "Nothing matches that." : "No files yet."), h("small", null, items.length ? "Try another word." : "Scan a page, open a file or create one. Everything stays on this phone."))); return; }
    const shown = showAll || t ? rows : rows.slice(0, 5);
    list.replaceChildren(...shown.map((x) => (x.doc ? docRow(x.doc) : officeRow(x.office))),
      !t && rows.length > 5 ? h("button", { class: "btn ghost small dc2-allbtn", type: "button", onclick: () => { showAll = !showAll; drawFiles(); } }, showAll ? "Show fewer" : `Show all ${rows.length}`) : null);
  };
  q.addEventListener("input", drawFiles);

  /* tools: Popular, then one category at a time, or a search across all of them */
  const flat = TOOLS.flatMap(([cat, , list2]) => list2.map((t) => ({ ...t, cat })));
  const toolBtn = (t) => h("button", { class: "dc2-tool" + (t.ai && !ai.ai && !ai.offline ? " off" : ""), type: "button", onclick: () => runTool(t) }, h("span", { class: "dc2-tic" + (t.ai ? " ai" : "") }, icon(t.ic)), h("span", { class: "grow" }, h("b", null, t.t), h("small", null, t.d)));
  const tq = h("input", { class: "input dc2-tsearch", type: "search", placeholder: "Find a tool, e.g. compress or sign", "aria-label": "Find a tool" });
  const grid = h("div", { class: "dc2-tools" });
  const cats = ["Popular", ...TOOLS.map(([c]) => c)];
  const chips = h("div", { class: "dc2-cats", role: "tablist", "aria-label": "Tool categories" });
  const drawTools = () => {
    const t = tq.value.trim().toLowerCase();
    chips.replaceChildren(...cats.map((c) => h("button", { type: "button", role: "tab", "aria-selected": String(!t && c === docsCat), class: "dc2-cat" + (!t && c === docsCat ? " on" : ""), onclick: () => { docsCat = c; tq.value = ""; drawTools(); } }, icon(c === "Popular" ? "star" : CAT_ICON[c] || "grid"), h("span", null, c === "Popular" ? "Popular" : CAT_SHORT[c] || c))));
    const rows = t ? flat.filter((x) => `${x.t} ${x.d} ${x.cat}`.toLowerCase().includes(t)) : docsCat === "Popular" ? POPULAR.map((id) => flat.find((x) => x.id === id)).filter(Boolean) : flat.filter((x) => x.cat === docsCat);
    const sub = !t && docsCat !== "Popular" ? TOOLS.find(([c]) => c === docsCat)?.[1] : "";
    grid.replaceChildren(sub ? h("p", { class: "dc2-catsub" }, sub) : null, ...(rows.length ? rows.map(toolBtn) : [h("p", { class: "muted small" }, "No tool by that name. Ask Simrah in the chat instead.")]));
  };
  tq.addEventListener("input", drawTools);

  const use = await S.usage();
  main.replaceChildren(h("div", { class: "dc dc2" },
    h("section", { class: "dc-hero dc2-hero" },
      h("div", { class: "dc-hero-top" }, h("span", { class: "dc-logo" }, icon("scan")), h("div", null, h("h1", null, "Simrah Docs"), h("p", null, "Scan, create, convert and sign. Files stay on this phone."))),
      h("div", { class: "dc-cta" },
        h("button", { class: "dc-big", type: "button", onclick: () => startScan("document") }, icon("camera"), h("span", null, h("b", null, "Scan"), h("small", null, "Auto-crop and clean"))),
        h("button", { class: "dc-big alt", type: "button", onclick: () => runTool({ t: "Open a file", accept: ANY_ACCEPT, multi: true }) }, icon("upload"), h("span", null, h("b", null, "Open a file"), h("small", null, "PDF, Word, Excel, any")))),
      h("div", { class: "dc-modes", role: "list", "aria-label": "Scan modes" }, MODES.filter((m) => m.id !== "document").map((m) => h("button", { class: "dc-mode", type: "button", role: "listitem", onclick: () => startScan(m.id) }, icon(m.ic), h("span", null, m.label))))),
    h("section", { class: "dc-group" },
      h("div", { class: "dc-ghead" }, h("h3", null, "Create"), h("small", null, "Word, Excel, PowerPoint and PDF")),
      h("div", { class: "dc2-create" },
        ...[["write", "Document", "/docs/write"], ["sheet", "Spreadsheet", "/docs/sheet"], ["slides", "Slides", "/docs/slides"]].filter(([, , href]) => partOn(href)).map(([k, t, href]) => h("a", { class: `dc2-new k-${k}`, href, "data-link": "" }, h("span", null, icon(OFK[k][0])), h("b", null, t))),
        !partOn("/docs/pdf") ? null : h("a", { class: "dc2-new k-pdf", href: "/docs/pdf", "data-link": "" }, h("span", null, icon("file")), h("b", null, "PDF reader")),
        h("a", { class: "dc2-new k-open", href: "/docs/file", "data-link": "" }, h("span", null, icon("upload")), h("b", null, "Edit a file"))),
      h("div", { class: "row wrap dc-tpl" }, h("small", null, "Templates:"), !partOn("/docs/write") ? null : h("a", { class: "chip", href: "/docs/write?t=letter", "data-link": "" }, "Formal letter"), !partOn("/docs/sheet") ? null : h("a", { class: "chip", href: "/docs/sheet?t=budget", "data-link": "" }, "Monthly budget"))),
    h("section", { class: "dc-group" },
      h("div", { class: "dc-ghead" }, h("h3", null, "Recent"), items.length ? h("small", null, `${items.length} file${items.length === 1 ? "" : "s"}`) : null),
      items.length > 5 ? q : null, list),
    h("section", { class: "dc-group" },
      h("div", { class: "dc-ghead" }, h("h3", null, "Tools"), h("small", null, "No watermarks, no daily limits")),
      tq, chips, grid),
    !ai.ai && !ai.offline ? h("p", { class: "small muted" }, "Ask Simrah tools need the AI to be switched on by an administrator. Every other tool works now, even offline.") : null,
    use ? h("p", { class: "small muted dc-use" }, icon("lock"), ` Kept on this phone, not uploaded · using ${fmtSize(use.used)}.`) : null));
  drawFiles(); drawTools();
}

function docMenu(d, after) {
  sheet(d.title || "Document", (close) => h("div", { class: "dc-menu" },
    h("button", { class: "row-link", type: "button", onclick: async () => { close(); const t = prompt("New name", d.title); if (t && t.trim()) { d.title = t.trim().slice(0, 120); await store().put(d); after(); } } }, icon("pencil"), h("span", { class: "grow" }, "Rename")),
    h("button", { class: "row-link", type: "button", onclick: async () => { close(); const b = busy("Making the PDF…"); try { const bytes = await E.toPdf(store(), d, { onStatus: (s) => b.set(s) }); b.done(); deliver(new Blob([bytes], { type: "application/pdf" }), `${E.safeName(d.title)}.pdf`, true); } catch (e) { b.done(); toast(e.message); } } }, icon("share"), h("span", { class: "grow" }, "Share as PDF")),
    h("button", { class: "row-link", type: "button", onclick: async () => { close(); await duplicate(d); after(); } }, icon("copy"), h("span", { class: "grow" }, "Make a copy")),
    h("button", { class: "row-link danger", type: "button", onclick: async () => { close(); if (await confirmDialog("Delete this document?", "It is removed from this phone. This can't be undone.", "Delete", "hold")) { await store().remove(d); toast("Deleted."); after(); } } }, icon("trash"), h("span", { class: "grow" }, "Delete"))));
}
async function duplicate(d, title) {
  const S = store(), copy = { ...JSON.parse(JSON.stringify(d)), id: newId("d"), title: title || `${d.title} (copy)`, created: Date.now(), pages: [], pdfKeys: [] };
  const keyMap = new Map();
  for (const k of d.pdfKeys || []) { const nk = `${copy.id}:pdf:${newId("f")}`; const b = await S.blob(k); if (b) { await S.putBlob(nk, b); keyMap.set(k, nk); copy.pdfKeys.push(nk); } }
  for (const p of d.pages) { const np = await E.clonePage(S, p); if (np.pdfKey) np.pdfKey = keyMap.get(np.pdfKey) || null; copy.pages.push(np); }
  await S.put(copy); return copy;
}
/** Pictures from Image tools → a new document (then its PDF sheet opens). */
async function canvasesToDoc(canvases) {
  const S = store(), doc = blankDoc(`Pictures ${stamp()}`, "photo"), b = busy("Making the document…");
  try { for (const c of canvases) await E.addPage(S, doc, c, { filter: "original" }); await S.put(doc); } catch (e) { toast(e.message); return; } finally { b.done(); }
  go(`/docs/${doc.id}?do=pdf`);
}
const blankDoc = (title, mode = "document") => ({ id: newId("d"), title, mode, kind: "", created: Date.now(), updated: Date.now(), text: "", pages: [], pdfKeys: [] });
const stamp = () => new Date().toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

async function runTool(t) {
  if (t.href) return go(t.href);
  if (t.fn) return t.fn();
  const files = await pick(t.accept || ANY_ACCEPT, !!t.multi);
  if (!files.length) return;
  const doc = await filesToDoc(files, { crop: t.crop });
  if (doc) go(`/docs/${doc.id}${t.do ? `?do=${t.do}` : ""}`);
}
async function filesToDoc(files, { crop = false, into = null } = {}) {
  const S = store(), doc = into || blankDoc(files.length === 1 ? files[0].name.replace(/\.[^.]+$/, "") : `Document ${stamp()}`);
  const b = busy("Opening…");
  try {
    for (const [i, f] of files.entries()) {
      b.set(files.length > 1 ? `File ${i + 1} of ${files.length}: ${f.name}` : `Opening ${f.name}…`, i / files.length);
      await E.importFile(S, f, doc, { onStatus: (s) => b.set(files.length > 1 ? `${f.name}: ${s}` : s), autoCrop: crop ? (c) => { const q = detectQuad(c); return q ? growQuad(q, c.width, c.height) : null; } : null });
    }
    if (files.length > 1 && !into) doc.title = `${files[0].name.replace(/\.[^.]+$/, "")} and ${files.length - 1} more`;
    if (!doc.pages.length) throw new Error("Nothing could be read from that file.");
    await S.put(doc); return doc;
  } catch (e) { toast(e.message || "That file couldn't be opened."); return null; }
  finally { b.done(); }
}

/* ======================= scanner ======================= */
/** v2.38 for Simrah Chat: scan without leaving the chat. Returns cleaned page pictures as files. */
export async function scanPages(mode = "document") {
  css();
  const { pages } = await scanner(mode), out = [];
  for (const [i, p] of pages.entries()) out.push(new File([p.img], `scan-page-${i + 1}.jpg`, { type: "image/jpeg" }));
  return out;
}
async function startScan(mode = "document", into = null) {
  const { pages, mode: used } = await scanner(mode);
  if (!pages.length) return;
  const S = store(), m = MODES.find((x) => x.id === used) || MODES[0];
  const doc = into || blankDoc(`${m.id === "document" ? "Scan" : m.label} ${stamp()}`, used);
  try { for (const p of pages) await E.addReady(S, doc, p); await S.put(doc); } catch (e) { toast(e.message); return; }
  // v2.42 no automatic AI after a scan: receipts and business cards used to be sent to the AI straight away (reading the
  // text, then the details: two AI calls nobody asked for). The page opens with "Read the details" ready to tap.
  go(`/docs/${doc.id}${used === "card" || used === "receipt" ? "?hint=fields" : ""}`, { replace: !!into });
}

/**
 * Full-screen camera with live page detection and auto-capture. Resolves with { pages, mode }, the pages already
 * straightened and cleaned: v2.91 each one is made in the background worker while the next is being lined up, so there is
 * nothing to wait for at the end and no big picture is held in the phone's memory.
 */
function scanner(startMode) {
  return new Promise(async (resolve) => {
    const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } }, keep = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private */ } };
    let mode = startMode, stream = null, auto = get("simrah.docs.auto") !== "0", torch = false, finished = false, raf = 0, timer = 0;
    const shots = []; // { mode, work: Promise, res: { pages, blurry } | null, el, url }
    const video = h("video", { class: "dc-video", playsinline: true, muted: true, autoplay: true });
    const NS = "http://www.w3.org/2000/svg", ov = document.createElementNS(NS, "svg"), shape = document.createElementNS(NS, "polygon");
    ov.setAttribute("class", "dc-ov"); ov.setAttribute("preserveAspectRatio", "xMidYMid meet"); ov.append(shape);
    const hint = h("p", { class: "dc-hint", role: "status" }, "Starting the camera…");
    const tray = h("div", { class: "dc-tray", "aria-label": "Pages taken" });
    const shutter = h("button", { class: "dc-shutter", type: "button", "aria-label": "Take the picture" }, h("i"));
    const doneN = h("span", null, "Done"), done = h("button", { class: "dc-done", type: "button" }, icon("check"), doneN);
    const gallery = h("button", { class: "dc-cbtn dc-gal", type: "button", "aria-label": "Choose photos from the phone" }, icon("image"), "Photos");
    const autoBtn = h("button", { class: "dc-cbtn" + (auto ? " on" : ""), type: "button", "aria-pressed": String(auto) }, icon("bolt"), "Auto");
    const torchBtn = h("button", { class: "dc-cbtn", type: "button", hidden: true }, icon("bulb"), "Light");
    const chips = h("div", { class: "dc-cmodes" }, MODES.map((m) => h("button", { class: "dc-cmode" + (m.id === mode ? " on" : ""), type: "button", "data-m": m.id, onclick: () => { mode = m.id; chips.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.m === mode)); say(""); } }, m.label)));
    const flash = h("div", { class: "dc-flash" });
    const root = h("div", { class: "dc-cam", role: "dialog", "aria-label": "Scanner" },
      h("div", { class: "dc-ctop" }, h("button", { class: "dc-cbtn", type: "button", onclick: () => leave() }, icon("close"), "Close"), h("span", { class: "grow" }), torchBtn, autoBtn),
      h("div", { class: "dc-stage" }, video, ov, flash, hint),
      h("div", { class: "dc-cmid" }, tray, chips),
      h("div", { class: "dc-cbot" }, gallery, shutter, done));
    document.body.append(root); document.body.classList.add("dc-noscroll"); warmPages();
    const base = () => { const m = MODES.find((x) => x.id === mode); return mode === "id" ? (shots.length ? "Now the back of the card" : "Front of the card") : m.hint; };
    let said = "", saidAt = 0;
    const say = (t) => { const v = t || base(), now = Date.now(); if (v === said || (t && now - saidAt < 700)) return; said = v; saidAt = now; hint.textContent = v; };
    const teardown = () => {
      if (finished) return false; finished = true;
      clearTimeout(timer); cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); try { finder?.terminate(); } catch { /* gone */ }
      root.remove(); document.body.classList.remove("dc-noscroll"); removeEventListener("keydown", onKey);
      return true;
    };
    const leave = async () => {
      if (shots.length && !(await confirmDialog("Leave without saving?", `${shots.length} page${shots.length > 1 ? "s" : ""} you took will be lost.`, "Leave", true))) return;
      if (teardown()) { shots.forEach((s) => URL.revokeObjectURL(s.url)); resolve({ pages: [], mode }); }
    };
    const finish = async () => {
      if (!shots.length) return leave();
      if (!teardown()) return;
      const left = shots.filter((s) => !s.res).length, b = left ? busy(left > 1 ? `Finishing ${left} pages…` : "Finishing the page…") : null;
      const pages = [], main = shots[0].mode;
      try {
        for (const s of shots) await s.work;
        const cards = shots.filter((s) => s.mode === "id" && s.res).map((s) => s.res.pages[0].img);
        for (const s of shots) if (s.mode !== "id" && s.res) pages.push(...s.res.pages);
        for (let i = 0; i < cards.length; i += 2) pages.push(await pageJob("card", { front: cards[i], back: cards[i + 1] || null }));
      } catch (e) { toast(e.message || "A page couldn't be made."); } finally { b?.done(); shots.forEach((s) => URL.revokeObjectURL(s.url)); }
      resolve({ pages, mode: main });
    };
    const onKey = (e) => { if (document.querySelector("dialog[open]")) return; if (e.key === "Escape") leave(); if (e.key === " " || e.key === "Enter") { e.preventDefault(); capture(); } };
    addEventListener("keydown", onKey);
    done.addEventListener("click", finish);
    autoBtn.addEventListener("click", () => { auto = !auto; autoBtn.classList.toggle("on", auto); autoBtn.setAttribute("aria-pressed", String(auto)); keep("simrah.docs.auto", auto ? "1" : "0"); });
    torchBtn.addEventListener("click", async () => { torch = !torch; try { await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch }] }); torchBtn.classList.toggle("on", torch); } catch { toast("This phone doesn't allow the light here."); } });

    /* ---- pages taken: shown at once, finished in the background ---- */
    const paintCount = () => { doneN.textContent = shots.length ? `Done (${shots.length})` : "Done"; root.classList.toggle("has", !!shots.length); };
    const addShot = (source) => {
      const img = h("img", { alt: "" }), s = { mode, res: null, url: "" };
      s.el = h("div", { class: "dc-ti wait" }, img, h("button", { type: "button", "aria-label": "Remove this page", onclick: () => { shots.splice(shots.indexOf(s), 1); s.el.remove(); URL.revokeObjectURL(s.url); paintCount(); say(""); } }, icon("close")));
      shots.push(s); tray.append(s.el); tray.scrollLeft = tray.scrollWidth; paintCount();
      s.work = pageJob("shot", { source, mode: s.mode, filter: MODES.find((m) => m.id === s.mode).filter }).then((r) => {
        s.res = r; source.close?.(); s.url = URL.createObjectURL(r.pages[0].th); img.src = s.url; s.el.classList.remove("wait");
        if (r.blurry && shots.includes(s) && !finished) { s.el.classList.add("blur"); toast("That page looks blurred. Remove it and take it again, or keep it."); }
      }).catch(() => { source.close?.(); s.el.remove(); const i = shots.indexOf(s); if (i >= 0) shots.splice(i, 1); paintCount(); toast("That page couldn't be made. Take it again."); });
      say("");
      if (s.mode === "id" && shots.filter((x) => x.mode === "id").length === 2) finish();
      return s.work;
    };

    /* ---- taking the picture ---- */
    // The frame on the screen is kept the moment the button is tapped. Where the phone gives a sharper still quickly, that
    // is used instead; a phone whose stills are slow (many take 2 to 4 seconds, with the preview stuck) is remembered.
    let capturing = false, cooled = 0, moved = true;
    const STILL = "simrah.docs.still", grab = async () => { try { return await createImageBitmap(video); } catch { const c = canvasOf(video.videoWidth, video.videoHeight); c.getContext("2d").drawImage(video, 0, 0); return c; } };
    const capture = async () => {
      if (!video.videoWidth || capturing || finished) return; capturing = true; moved = false; cooled = Date.now() + 1100; steadyAt = 0;
      flash.classList.remove("go"); void flash.offsetWidth; flash.classList.add("go"); navigator.vibrate?.(25);
      try {
        let pic = await grab(); const track = stream?.getVideoTracks()[0];
        if (track && "ImageCapture" in self && get(STILL) !== "slow" && Math.min(video.videoWidth, video.videoHeight) < 1900) {
          const t0 = performance.now();
          try {
            const still = await Promise.race([new ImageCapture(track).takePhoto(), new Promise((_, no) => setTimeout(() => no(new Error("slow")), 1300))]);
            if (still?.size > 60000) { pic.close?.(); pic = still; }
            if (performance.now() - t0 > 1000) keep(STILL, "slow");
          } catch { keep(STILL, "slow"); }
        }
        if (finished) return; addShot(pic);
      } finally { capturing = false; cooled = Date.now() + 700; }
    };
    shutter.addEventListener("click", capture);
    const fromPhotos = async () => { const files = await pick("image/*", true); for (const f of files) addShot(f); return files.length; };
    gallery.addEventListener("click", fromPhotos);

    const fallback = async () => { // no camera in the browser: the phone's own camera app or its photos
      const files = await pick("image/*", true, "environment");
      if (!files.length) { if (teardown()) resolve({ pages: [], mode }); return; }
      for (const f of files) addShot(f);
      finish();
    };
    if (!navigator.mediaDevices?.getUserMedia) return fallback();
    // A light phone gets a lighter preview (its stills are still full size); an iPhone, which has no stills, a finer one.
    const weak = (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4, W = !("ImageCapture" in self) ? 3840 : weak ? 1920 : 2560;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: W }, height: { ideal: (W * 9) / 16 }, frameRate: { ideal: 30, max: 30 } } }); }
    catch (e) { toast(e?.name === "NotAllowedError" ? "The camera is blocked for Simrah. Allow it in the browser, or choose photos instead." : "The camera couldn't start. Choose photos instead."); return fallback(); }
    if (finished) { stream.getTracks().forEach((t) => t.stop()); return; }
    video.srcObject = stream; await video.play().catch(() => {});
    const track = stream.getVideoTracks()[0];
    try { const caps = track.getCapabilities?.() || {}; if (caps.torch) torchBtn.hidden = false; if (caps.focusMode?.includes("continuous")) track.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {}); } catch { /* not supported */ }
    track.addEventListener("ended", () => { if (!finished) say("The camera stopped. Close and open the scanner again."); });
    say("");

    /* ---- finding the page, live ---- */
    // The worker shrinks and reads the frame itself, so the preview keeps its full speed; it answers with the outline, the
    // light, and how much the picture moved. The outline glides to each new answer on the screen's own refresh.
    let finder = null, onFound = null, target = null, shown = null, lost = 0, steadyAt = 0, small = null;
    try { finder = new Worker(new URL("../docs/detect-worker.js", import.meta.url), { type: "module" }); finder.onmessage = (e) => { onFound?.(e.data); onFound = null; }; finder.onerror = () => { finder = null; onFound?.(null); onFound = null; }; } catch { finder = null; }
    const look = async () => {
      const vw = video.videoWidth, vh = video.videoHeight, k = 256 / Math.max(vw, vh), w = Math.round(vw * k), hh = Math.round(vh * k);
      const back = (r) => (r ? { ...r, quad: r.quad ? r.quad.map(([x, y]) => [x / k, y / k]) : null } : null);
      const ask = (m, give) => new Promise((ok) => { const t = setTimeout(() => { onFound = null; ok(null); }, 1500); onFound = (r) => { clearTimeout(t); ok(back(r)); }; finder.postMessage(m, give); });
      if (finder && small !== "canvas") { try { const bmp = await createImageBitmap(video, { resizeWidth: w, resizeHeight: hh, resizeQuality: "low" }); return await ask({ bmp }, [bmp]); } catch { small = "canvas"; } }
      const c = canvasOf(w, hh), x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(video, 0, 0, w, hh); const d = x.getImageData(0, 0, w, hh).data;
      return finder ? ask({ buf: d.buffer, w, h: hh }, [d.buffer]) : back({ ...detectPage(d, w, hh), lum: 128, motion: 0 });
    };
    const paint = () => {
      if (finished) return; raf = requestAnimationFrame(paint);
      if (!target) { if (shown) { shown = null; shape.setAttribute("points", ""); } return; }
      const far = !shown || quadMoved(shown, target, Math.hypot(video.videoWidth, video.videoHeight) * 0.18);
      if (!far && !quadMoved(shown, target, 0.6)) return;
      shown = far ? target.map((p) => [...p]) : shown.map((p, i) => [p[0] + (target[i][0] - p[0]) * 0.28, p[1] + (target[i][1] - p[1]) * 0.28]);
      shape.setAttribute("points", shown.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" "));
    };
    let box = "";
    const loop = async () => {
      if (finished) return; const t0 = performance.now(); let took = 0;
      if (video.videoWidth && mode !== "photo" && !document.hidden && !capturing) {
        const vb = `0 0 ${video.videoWidth} ${video.videoHeight}`; if (vb !== box) ov.setAttribute("viewBox", (box = vb));
        const r = await look(); if (finished) return; took = performance.now() - t0;
        if (r && !capturing) {
          const diag = Math.hypot(video.videoWidth, video.videoHeight), now = Date.now(), jump = r.quad && target ? quadMoved(target, r.quad, diag * 0.02) : true;
          if (r.quad) { lost = 0; target = r.quad; } else if (++lost > 3) target = null;
          // A new page is due once something moved since the last picture: a page turned, or the phone itself. (Before v2.91
          // the page also had to lie somewhere else, so turning pages in one place never took the second one.)
          if (r.motion > 9 || !r.quad || jump) moved = moved || now > cooled;
          const still = r.quad && !jump && r.motion < 6; steadyAt = still ? steadyAt || now : 0;
          const ready = steadyAt && now - steadyAt > 450; ov.classList.toggle("ok", !!still); shutter.classList.toggle("ready", !!(auto && still && moved));
          if (auto && ready && moved && now > cooled && (r.sharp === 0 || r.sharp > 18)) capture();
          else if (r.lum < 45) say(torchBtn.hidden ? "It's dark here. Move to more light." : "It's dark here. Turn on the light.");
          else if (auto && still && !moved) say(shots.length ? "Got it. Next page, or tap Done." : "");
          else if (r.quad && jump && now - saidAt > 1200) say("Hold steady…");
          else if (now - saidAt > 1200) say("");
        }
      } else if (mode === "photo") { target = null; steadyAt = 0; shutter.classList.remove("ready"); }
      timer = setTimeout(loop, Math.max(70, Math.min(400, took * 0.8))); // a slow phone looks less often and stays smooth
    };
    paint(); loop();
  });
}

/* ======================= document page ======================= */
async function docPage(main, id, todo) {
  const S = store();
  const doc = await S.get(id).catch(() => null);
  if (!doc) { main.replaceChildren(h("div", { class: "dc" }, h("p", { class: "notice" }, "That document isn't on this phone. Documents are kept on the phone where they were made."), h("a", { class: "btn", href: "/docs", "data-link": "" }, "Simrah Docs"))); return; }
  const ai = await aiStatus();
  let selecting = false; const sel = new Set();
  const save = async () => { await S.put(doc); };
  const title = h("input", { class: "dc-title", value: doc.title, "aria-label": "Document name", maxlength: 120 });
  title.addEventListener("change", async () => { doc.title = title.value.trim() || doc.title; await save(); toast("Renamed."); });
  const meta = h("small", { class: "dc-meta" });
  const grid = h("div", { class: "dc-pages" });
  const bulk = h("div", { class: "dc-bulk", hidden: true });
  const textBanner = h("div");
  const drawMeta = () => { meta.textContent = `${doc.pages.length} page${doc.pages.length === 1 ? "" : "s"} · ${E.hasText(doc) ? "text ready" : "no text yet"} · ${when(doc.updated)}`; };
  const fieldsHint = new URLSearchParams(location.search).get("hint") === "fields"; // v2.42 a receipt or card just scanned
  const drawBanner = () => textBanner.replaceChildren(fieldsHint && ai.ai ? h("button", { class: "dc-banner", type: "button", onclick: () => simrahSheet("fields") }, icon("sparkle"), h("span", null, h("b", null, "Read the details with Simrah"), h("small", null, "Totals, dates, names and numbers pulled out for you. Printed pages are read on your phone (free, works offline); Simrah's AI reads handwriting.")), icon("next"))
    : !E.hasText(doc) && canRead(ai) ? h("button", { class: "dc-banner", type: "button", onclick: () => simrahSheet("text") }, icon("sparkle"), h("span", null, h("b", null, "Let Simrah read this document"), h("small", null, "Get its text to copy, search, convert to Word, translate or ask questions. Printed pages are read on your phone (free, works offline); Simrah's AI reads handwriting.")), icon("next")) : null);
  const drawGrid = async () => {
    drawMeta(); drawBanner();
    grid.replaceChildren(...doc.pages.map((p, i) => {
      const img = h("img", { alt: `Page ${i + 1}` }); S.blob(`${p.id}:th`).then((b) => b && (img.src = objUrl(b)));
      const card = h("div", { class: "dc-page" + (sel.has(p.id) ? " sel" : ""), role: "button", tabindex: 0, "aria-label": `Page ${i + 1}` }, img, h("em", null, i + 1),
        p.marks?.length ? h("span", { class: "dc-pmark", title: "Has signatures, text or marks" }, icon("pencil")) : null,
        selecting ? h("span", { class: "dc-check" }, sel.has(p.id) ? icon("check") : null) : null,
        selecting ? h("span", { class: "dc-move" },
          h("button", { type: "button", "aria-label": "Move earlier", disabled: i === 0, onclick: (e) => { e.stopPropagation(); [doc.pages[i - 1], doc.pages[i]] = [doc.pages[i], doc.pages[i - 1]]; save().then(drawGrid); } }, icon("back")),
          h("button", { type: "button", "aria-label": "Move later", disabled: i === doc.pages.length - 1, onclick: (e) => { e.stopPropagation(); [doc.pages[i + 1], doc.pages[i]] = [doc.pages[i], doc.pages[i + 1]]; save().then(drawGrid); } }, icon("next"))) : null);
      const open = () => { if (selecting) { sel.has(p.id) ? sel.delete(p.id) : sel.add(p.id); drawGrid(); drawBulk(); } else pageEditor(doc, i, drawGrid); };
      card.addEventListener("click", open); card.addEventListener("keydown", (e) => { if (e.key === "Enter") open(); });
      // Drag to reorder (mouse and pen); on phones the arrows in Arrange mode do the same.
      card.draggable = selecting; card.addEventListener("dragstart", (e) => e.dataTransfer.setData("text/plain", String(i)));
      card.addEventListener("dragover", (e) => e.preventDefault());
      card.addEventListener("drop", (e) => { e.preventDefault(); const from = Number(e.dataTransfer.getData("text/plain")); if (Number.isFinite(from) && from !== i) { const [mv] = doc.pages.splice(from, 1); doc.pages.splice(i, 0, mv); save().then(drawGrid); } });
      return card;
    }), h("button", { class: "dc-page add", type: "button", onclick: () => addMore() }, icon("plus"), h("small", null, "Add pages")));
  };
  const selected = () => doc.pages.filter((p) => sel.has(p.id));
  const drawBulk = () => {
    bulk.hidden = !selecting;
    bulk.replaceChildren(h("span", { class: "grow" }, sel.size ? `${sel.size} selected` : "Tap pages to select. Arrows move them."),
      h("button", { class: "btn ghost small", type: "button", onclick: () => { if (sel.size === doc.pages.length) sel.clear(); else doc.pages.forEach((p) => sel.add(p.id)); drawGrid(); drawBulk(); } }, sel.size === doc.pages.length ? "None" : "All"),
      h("button", { class: "btn ghost small", type: "button", disabled: !sel.size, onclick: async () => { const b = busy("Turning the pages…"); for (const p of selected()) { p.rot = ((p.rot || 0) + 90) % 360; await E.refreshPage(S, p); } await save(); b.done(); drawGrid(); } }, icon("refresh"), "Rotate"),
      h("button", { class: "btn ghost small", type: "button", disabled: !sel.size, onclick: async () => { const pages = selected(); const copy = await extractDoc(pages, `${doc.title} (pages)`); toast(`${pages.length} page${pages.length === 1 ? "" : "s"} saved as a new document.`); go(`/docs/${copy.id}`); } }, icon("copy"), "Extract"),
      h("button", { class: "btn ghost small danger", type: "button", disabled: !sel.size || sel.size === doc.pages.length, onclick: async () => { if (!(await confirmDialog(`Delete ${sel.size} page${sel.size === 1 ? "" : "s"}?`, "They are removed from this document.", "Delete", true))) return; const gone = selected(); doc.pages = doc.pages.filter((p) => !sel.has(p.id)); sel.clear(); drawGrid(); drawBulk(); await save(); S.dropBlobs(gone.flatMap((p) => [`${p.id}:src`, `${p.id}:img`, `${p.id}:th`])).catch(() => {}); toast(`${gone.length} page${gone.length === 1 ? "" : "s"} deleted.`); } }, icon("trash"), "Delete"),
      h("button", { class: "btn small", type: "button", onclick: () => { selecting = false; sel.clear(); drawGrid(); drawBulk(); } }, "Done"));
  };
  const extractDoc = async (pages, name) => {
    const tmp = { ...doc, pages }; const copy = await duplicate(tmp, name); return copy;
  };
  const addMore = () => sheet("Add pages", (close) => h("div", { class: "dc-menu" },
    h("button", { class: "row-link", type: "button", onclick: () => { close(); startScan(doc.mode || "document", doc); } }, icon("camera"), h("span", { class: "grow" }, h("b", null, "Scan more pages"))),
    h("button", { class: "row-link", type: "button", onclick: async () => { close(); const f = await pick(ANY_ACCEPT, true); if (f.length && (await filesToDoc(f, { into: doc, crop: f.every((x) => x.type.startsWith("image/")) }))) drawGrid(); } }, icon("upload"), h("span", { class: "grow" }, h("b", null, "Add files"), h("small", null, "PDF, Word, pictures… added at the end"))),
    h("button", { class: "row-link", type: "button", onclick: async () => { close(); mergeFromLibrary(doc, drawGrid); } }, icon("layers"), h("span", { class: "grow" }, h("b", null, "Add another document"), h("small", null, "Merge one of your saved documents into this one")))));

  /* ---- save / share ---- */
  const saveSheet = (fmt = "pdf") => sheet("Save or share", (close) => {
    const body = h("div", { class: "dc-save" });
    const tabs = [["pdf", "PDF"], ["word", "Word"], ["images", "Pictures"], ["text", "Text"], ["excel", "Excel"], ["more", "More"]];
    const nav = h("div", { class: "dc-seg", role: "tablist" });
    const show = (k) => { fmt = k; nav.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.k === k)); body.replaceChildren(panel(k)); };
    tabs.forEach(([k, l]) => nav.append(h("button", { type: "button", role: "tab", "data-k": k, onclick: () => show(k) }, l)));
    const go2 = (label, fn) => { const b1 = h("button", { class: "btn big", type: "button" }, icon("download"), label), b2 = h("button", { class: "btn ghost big", type: "button" }, icon("share"), "Share"), b3 = h("button", { class: "btn ghost big", type: "button" }, icon("mail"), "Send to my email");
      const run = async (share) => { const b = busy("Preparing…"); try { const r = await fn((s) => b.set(s)); b.done(); if (r) await deliver(r.blob, r.name, share); } catch (e) { b.done(); toast(e.message || "That couldn't be saved."); } };
      b1.addEventListener("click", () => run(false)); b2.addEventListener("click", () => run(true));
      b3.addEventListener("click", async () => { const b = busy("Preparing…"); try { const r = await fn((s) => b.set(s)); b.done(); if (r) await mailBlob(r.blob, r.name, doc.title); } catch (e) { b.done(); toast(e.message || "That couldn't be sent."); } });
      return h("div", { class: "stack" }, h("div", { class: "dc-two" }, b1, b2), b3); };
    const needText = (what) => h("div", { class: "stack" }, h("p", { class: "small muted" }, `${what} needs the document's text. Simrah can read it from the pages (print or handwriting).`), ai.ai ? h("button", { class: "btn", type: "button", onclick: () => { close(); simrahSheet("text", () => saveSheet(fmt)); } }, icon("sparkle"), "Read the text first") : h("p", { class: "notice small" }, "Simrah's AI is switched off on this server."));
    const panel = (k) => {
      if (k === "pdf") {
        const size = h("select", { class: "input" }, [["fit", "Same as the pages"], ["a4", "A4"], ["letter", "Letter"], ["legal", "Legal"], ["a5", "A5"]].map(([v, l]) => h("option", { value: v }, l)));
        const qual = h("select", { class: "input" }, Object.entries(E.QUALITY).map(([v, q]) => h("option", { value: v }, q.label)));
        return h("div", { class: "stack" }, h("label", { class: "field" }, h("span", null, "Page size"), size), h("label", { class: "field" }, h("span", null, "Quality"), qual),
          h("p", { class: "small muted" }, "Pages from a PDF stay sharp and searchable. Scans get a hidden text layer once Simrah has read them."),
          go2("Save PDF", async (st) => ({ blob: new Blob([await E.toPdf(S, doc, { size: size.value, quality: qual.value, onStatus: st })], { type: "application/pdf" }), name: `${E.safeName(doc.title)}.pdf` })));
      }
      if (k === "word") return E.hasText(doc) ? h("div", { class: "stack" }, h("p", { class: "small muted" }, "Editable Word with the headings, lists and tables Simrah found."),
        go2("Save Word", async () => ({ blob: new Blob([await buildDocx({ title: doc.title, sections: [{ title: null, md: E.docText(doc) }] }).arrayBuffer()], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), name: `${E.safeName(doc.title)}.docx` }))) : needText("Word");
      if (k === "images") { const qual = h("select", { class: "input" }, Object.entries(E.QUALITY).map(([v, q]) => h("option", { value: v }, q.label))); return h("div", { class: "stack" }, h("label", { class: "field" }, h("span", null, "Quality"), qual), h("p", { class: "small muted" }, doc.pages.length > 1 ? `${doc.pages.length} JPG pictures in one zip file.` : "One JPG picture."), go2("Save pictures", (st) => E.toImages(S, doc, { quality: qual.value, onStatus: st }))); }
      if (k === "text") return E.hasText(doc) ? h("div", { class: "stack" },
        h("button", { class: "btn ghost", type: "button", onclick: async () => { await navigator.clipboard.writeText(E.docText(doc)); toast("Copied."); } }, icon("copy"), "Copy all the text"),
        go2("Save .txt", async () => ({ blob: new Blob([E.docText(doc).replace(/^#+\s*/gm, "")], { type: "text/plain;charset=utf-8" }), name: `${E.safeName(doc.title)}.txt` }))) : needText("Text");
      if (k === "excel") {
        const x = E.toXlsx(doc);
        return x ? h("div", { class: "stack" }, h("p", { class: "small muted" }, doc.sheets?.length ? `${doc.sheets.length} sheet(s) from the original file.` : `${markdownTables(E.docText(doc)).length} table(s) found in the text.`), go2("Save Excel", async () => ({ blob: E.toXlsx(doc), name: `${E.safeName(doc.title)}.xlsx` })))
          : E.hasText(doc) ? h("div", { class: "stack" }, h("p", { class: "small muted" }, "No tables yet. Simrah can find tables, price lists and results in the text and rebuild them."), ai.ai ? h("button", { class: "btn", type: "button", onclick: () => { close(); simrahSheet("tables"); } }, icon("sparkle"), "Find the tables") : null) : needText("Excel");
      }
      return h("div", { class: "stack" },
        E.hasText(doc) ? go2("Markdown (.md)", async () => ({ blob: new Blob([E.docText(doc)], { type: "text/markdown;charset=utf-8" }), name: `${E.safeName(doc.title)}.md` })) : null,
        E.hasText(doc) ? go2("Web page (.html)", async () => ({ blob: new Blob([E.toHtml(doc)], { type: "text/html;charset=utf-8" }), name: `${E.safeName(doc.title)}.html` })) : null,
        h("button", { class: "btn ghost", type: "button", onclick: () => { close(); window.print(); } }, icon("printer"), "Print"),
        !E.hasText(doc) ? needText("Markdown and web page") : null);
    };
    setTimeout(() => show(fmt));
    return h("div", null, nav, body);
  }, { cls: "dc-sheet" });

  /* ---- Simrah ---- */
  const readText = async (onDone) => {
    const todo = doc.pages.map((p, i) => [p, i]).filter(([p]) => !(p.text || "").trim() && !p.words?.length);
    if (!todo.length) { onDone?.(); return true; }
    // v2.42.5 printed pages are read on the phone first (free, works offline); the AI reads only what the phone can't
    const phone = await usePhoneReader();
    const b = busy(`Simrah is reading ${todo.length} page${todo.length === 1 ? "" : "s"}…`);
    let onPhone = 0, unclear = 0;
    try {
      if (phone) {
        const O = await import("../docs/ocr.js"), rest = [];
        for (const [p, i] of todo) {
          b.set(`Reading page ${i + 1} of ${doc.pages.length} on your phone…`, todo.indexOf(todo.find((t) => t[1] === i)) / todo.length);
          let r = null;
          try { r = await O.readOnPhone(toCanvas(await E.pageWithMarks(S, p), 2000), { onProgress: (m) => { if (/loading|initializ/i.test(m.status || "") && m.progress < 1) b.set(`Getting the phone reader ready (one time, about 6 MB)… ${Math.round((m.progress || 0) * 100)}%`, m.progress || 0); } }); }
          catch (e) { if (navigator.onLine === false) throw e; }
          const online = navigator.onLine !== false && ai.ai;
          if (r && (r.good || !online)) { p.text = r.text || " "; p.read = "phone"; p.conf = r.confidence; onPhone++; if (!r.good) unclear++; }
          else rest.push([p, i]);
        }
        await save();
        todo.splice(0, todo.length, ...rest);
      }
      for (let k = 0; k < todo.length; k += 2) {
        const batch = todo.slice(k, k + 2);
        b.set(`Reading page ${batch[0][1] + 1}${batch[1] ? ` and ${batch[1][1] + 1}` : ""} of ${doc.pages.length}…`, k / todo.length);
        const images = [];
        for (const [p] of batch) images.push(toCanvas(await E.pageWithMarks(S, p), 1700).toDataURL("image/jpeg", 0.82));
        const r = await api.post("/api/docs/ocr", { images, firstPage: batch[0][1] + 1, mode: doc.mode || "" });
        r.pages.forEach((pg, n) => { const p = batch[n][0]; p.text = pg.text || " "; if (!doc.kind || doc.kind === "image") doc.kind = pg.kind; if (pg.title && /^(Scan|Document|Receipt|ID card|Board|Business card|Photo|Book) /.test(doc.title)) { doc.title = pg.title; title.value = pg.title; } });
        await save();
      }
      if (!doc.kind || doc.kind === "image") { const B = await import("../chat/brain.js"), k = B.kindOf(E.docText(doc)); if (k && k !== "document") doc.kind = k; }
      doc.text = E.docText(doc); await save(); b.done(); drawGrid();
      const aiPages = todo.length; todo.forEach(([p]) => { p.read = "ai"; });
      toast(aiPages ? `${onPhone ? `${onPhone} page${onPhone === 1 ? "" : "s"} read on your phone, ` : ""}${aiPages} read by Simrah's AI.${phone ? "" : " Allow the free phone reader to use less AI."}` : unclear ? `Read on your phone. ${unclear} page${unclear === 1 ? " is" : "s are"} unclear: check the text, or ask Simrah to read again when you're online.` : "Read on your phone · free, no AI used.");
      onDone?.(); return true;
    } catch (e) { b.done(); await save(); toast(e.message || "Simrah couldn't read it just now."); return false; }
  };
  const simrahSheet = (task = "", after) => sheet("Simrah", (close) => {
    if (!ai.ai && !ai.offline && !canRead(ai)) return h("p", { class: "notice" }, "Simrah's AI is switched off on this server, so reading and explaining documents needs an administrator. Every other tool works.");
    const out = h("div", { class: "dc-ai-out" });
    const langSel = h("select", { class: "input" }, (ai.langs || ["English"]).map((l) => h("option", { value: l }, l)));
    const q = h("input", { class: "input", placeholder: "Ask anything about this document", maxlength: 600 });
    // v2.51.4 summary, details and deadlines are worked out on the phone first (free, instant); "Improve with Simrah AI" asks the AI.
    const LOCAL_FIRST = new Set(["summary", "fields", "actions"]);
    const run = async (t, extra = {}, { useAi = false } = {}) => {
      if (!E.hasText(doc)) { if (!(await readText())) return; drawTextBox(); }
      out.replaceChildren(working(t === "translate" ? `Translating into ${langSel.value}…` : "Simrah is working…"));
      try {
        if (LOCAL_FIRST.has(t) && !useAi) {
          const lr = await (await import("../docs/offlineAi.js")).localDocAi(t, E.docText(doc), extra);
          if (lr) return out.replaceChildren(h("p", { class: "dc-offline small" }, icon("check"), " Worked out on your phone: free, no AI used."), result(t, lr),
            ai.ai && navigator.onLine !== false ? h("button", { class: "btn ghost small", type: "button", onclick: () => run(t, extra, { useAi: true }) }, icon("sparkle"), "Improve with Simrah AI") : null);
        }
        const offline = navigator.onLine === false;
        const r = offline ? null : await api.post("/api/docs/ai", { task: t, text: E.docText(doc, { markers: t === "ask" }), lang: langSel.value, kind: doc.kind || "", ...extra }).catch((e) => { if (navigator.onLine !== false && e.status !== 0) throw e; return null; });
        if (r) return out.replaceChildren(result(t, r));
        // v2.42.2 no connection: Simrah reads the document on the phone (summary, details, deadlines, questions)
        const lr = await (await import("../docs/offlineAi.js")).localDocAi(t, E.docText(doc), extra);
        if (!lr) throw new Error(t === "translate" ? "Translating needs a connection. Try again when you're back online." : "You're offline. This needs Simrah's AI: try again when you're back online.");
        out.replaceChildren(h("p", { class: "dc-offline small" }, icon("wifioff"), " Offline: done on your phone. Ask again online for Simrah's full answer."), result(t, lr));
      } catch (e) { out.replaceChildren(h("p", { class: "notice small" }, e.message)); }
    };
    const textBox = h("div");
    const drawTextBox = () => {
      if (!E.hasText(doc)) { textBox.replaceChildren(h("button", { class: "btn big dc-read", type: "button", onclick: async () => { if (await readText()) { drawTextBox(); if (after) { close(); after(); } } } }, icon("scan"), h("span", null, h("b", null, "Read the text"), h("small", null, `Print, handwriting and tables on ${doc.pages.length} page${doc.pages.length === 1 ? "" : "s"}`)))); return; }
      const ta = h("textarea", { class: "input dc-text", rows: 7, "aria-label": "The document's text" }); ta.value = E.docText(doc);
      ta.addEventListener("change", async () => { doc.text = ta.value; doc.textEdited = true; await save(); toast("Text saved."); });
      textBox.replaceChildren(h("details", { class: "dc-textwrap" }, h("summary", null, icon("file"), " The text (tap to see, correct or copy)"), ta,
        h("div", { class: "row wrap" }, h("button", { class: "btn ghost small", type: "button", onclick: async () => { await navigator.clipboard.writeText(ta.value); toast("Copied."); } }, icon("copy"), "Copy"),
          h("button", { class: "btn ghost small", type: "button", onclick: () => run("clean") }, icon("wand"), "Tidy it up"),
          h("button", { class: "btn ghost small", type: "button", onclick: async () => { if (!(await confirmDialog("Read the pages again?", "Simrah reads every page afresh. Your corrections are replaced.", "Read again"))) return; doc.pages.forEach((p) => { if (!p.words?.length) p.text = ""; }); doc.textEdited = false; doc.text = ""; await save(); if (await readText()) drawTextBox(); } }, icon("refresh"), "Read again"))));
    };
    drawTextBox();
    const btn = (t, ic, label, fn) => h("button", { class: "dc-aib", type: "button", onclick: fn || (() => run(t)) }, icon(ic), label);
    const sendGizmo = async () => {
      if (!E.hasText(doc) && !(await readText())) return;
      out.replaceChildren(working("Making your Simrah Gizmo deck…"));
      try { const r = await api.post("/api/recall/generate", { text: E.docText(doc).slice(0, 30000), title: doc.title, count: 15 }); close(); toast(`${r.added} cards ready.`); go(`/recall/${r.id}`); }
      catch (e) { out.replaceChildren(h("p", { class: "notice small" }, e.message)); }
    };
    const sendCv = async () => {
      if (!E.hasText(doc) && !(await readText())) return;
      out.replaceChildren(working("Turning this into a CV in CV Studio…"));
      try { const r = await api.post("/api/cv-studio/ai", { task: "import", text: E.docText(doc).slice(0, 30000), cv: {} }); const made = await api.post("/api/cv-studio", { title: doc.title.slice(0, 90), cv: r.cv }); close(); go(`/cv/${made.id}`); }
      catch (e) { out.replaceChildren(h("p", { class: "notice small" }, e.message)); }
    };
    const panel = h("div", { class: "dc-ai" },
      textBox,
      h("div", { class: "dc-aig" }, btn("summary", "sparkle", "Summary"), btn("explain", "bulb", "Explain simply"), btn("fields", "coins", "Key details"), btn("actions", "calendar", "Deadlines and to-dos"), btn("tables", "calc", "Find tables")),
      h("div", { class: "dc-ask" }, langSel, h("button", { class: "btn ghost", type: "button", onclick: () => run("translate") }, icon("globe"), "Translate")),
      h("form", { class: "dc-ask", onsubmit: (e) => { e.preventDefault(); if (q.value.trim()) run("ask", { question: q.value.trim() }); } }, q, h("button", { class: "btn", type: "submit" }, icon("send"), "Ask")),
      out,
      h("div", { class: "dc-send" }, h("small", null, "Send to"), btn("", "bolt", "Simrah Gizmo flashcards", sendGizmo), btn("", "file", "CV Studio", sendCv)));
    if (task === "text") setTimeout(async () => { if (!E.hasText(doc) && (await readText())) { drawTextBox(); if (after) { close(); after(); } } });
    else if (task === "ask") setTimeout(() => q.focus());
    else if (task === "gizmo") setTimeout(sendGizmo);
    else if (task === "cv") setTimeout(sendCv);
    else if (task) setTimeout(() => run(task));
    return panel;
  }, { cls: "dc-sheet" });

  const result = (t, r) => {
    const md = (s) => h("div", { class: "dc-md" }, String(s || "").split("\n").map((l) => { const m = /^(#{1,4})\s+(.*)/.exec(l); return m ? h("h4", null, m[2]) : /^\s*[-*•]\s+/.test(l) ? h("li", null, l.replace(/^\s*[-*•]\s+/, "").replace(/\*\*/g, "")) : l.trim() ? h("p", null, l.replace(/\*\*/g, "")) : null; }));
    const copy = (text) => h("button", { class: "btn ghost small", type: "button", onclick: async () => { await navigator.clipboard.writeText(text); toast("Copied."); } }, icon("copy"), "Copy");
    const word = (title, text) => h("button", { class: "btn ghost small", type: "button", onclick: async () => deliver(new Blob([await buildDocx({ title, sections: [{ title: null, md: text }] }).arrayBuffer()], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), `${E.safeName(title)}.docx`) }, icon("download"), "Word");
    if (t === "summary") { const text = `${r.oneLine || ""}\n\n${r.summary || ""}\n\n${(r.points || []).map((p) => `- ${p}`).join("\n")}`; return h("div", { class: "dc-res" }, r.oneLine ? h("p", { class: "dc-lead" }, r.oneLine) : null, md(r.summary), r.points?.length ? h("ul", null, r.points.map((p) => h("li", null, p))) : null, r.numbers?.length ? h("dl", { class: "dc-dl" }, r.numbers.map((n) => [h("dt", null, n.label), h("dd", null, n.value)])) : null, h("div", { class: "row wrap" }, copy(text), word(`Summary of ${doc.title}`, text))); }
    if (t === "explain") { const text = `${r.simple || ""}\n\n${(r.sections || []).map((s) => `## ${s.heading}\n${s.text}`).join("\n\n")}`; return h("div", { class: "dc-res" }, h("p", { class: "dc-lead" }, r.simple), ...(r.sections || []).map((s) => h("div", null, h("h4", null, s.heading), md(s.text))), r.terms?.length ? h("dl", { class: "dc-dl" }, r.terms.map((x) => [h("dt", null, x.term), h("dd", null, x.meaning)])) : null, r.whatToDo?.length ? h("div", { class: "dc-todo" }, h("b", null, "What you may need to do"), h("ul", null, r.whatToDo.map((x) => h("li", null, x)))) : null, h("div", { class: "row wrap" }, copy(text), word(`${doc.title} explained`, text))); }
    if (t === "translate") { return h("div", { class: "dc-res" }, md(r.text), h("div", { class: "row wrap" }, copy(r.text || ""), word(`${doc.title} (${r.language || ""})`, r.text || ""),
      h("button", { class: "btn ghost small", type: "button", onclick: async () => { const nd = blankDoc(`${doc.title} (${r.language || "translated"})`); const b = busy("Laying out the translation…"); try { const { typeset } = await import("../docs/imaging.js"); for (const p of typeset(r.text || "", { title: nd.title })) await E.addPage(S, nd, p.canvas, { words: p.words }); nd.text = r.text; nd.textEdited = true; await S.put(nd); b.done(); go(`/docs/${nd.id}`); } catch (e) { b.done(); toast(e.message); } } }, icon("file"), "As a new document"))); }
    if (t === "ask") return h("div", { class: "dc-res" }, md(r.answer), r.quote ? h("blockquote", null, `“${r.quote}”`) : null, r.pages?.length ? h("p", { class: "small muted" }, `From page ${r.pages.join(", ")}`) : null);
    if (t === "fields") {
      const rows = [["Detail", "Value"], ...(r.fields || []).map((f) => [f.label, f.value])];
      return h("div", { class: "dc-res" }, h("p", { class: "dc-lead" }, `${r.title || "Details"}${r.total ? ` · Total ${r.total}` : ""}`), h("dl", { class: "dc-dl" }, (r.fields || []).map((f) => [h("dt", null, f.label), h("dd", null, f.value)])),
        h("div", { class: "row wrap" }, copy((r.fields || []).map((f) => `${f.label}: ${f.value}`).join("\n")),
          h("button", { class: "btn ghost small", type: "button", onclick: () => deliver(new Blob([E.toCsv(rows)], { type: "text/csv;charset=utf-8" }), `${E.safeName(r.title || doc.title)}.csv`) }, icon("download"), "CSV"),
          h("button", { class: "btn ghost small", type: "button", onclick: async () => { const { makeXlsx } = await import("../docs/pdfkit.js"); deliver(new Blob([makeXlsx([{ name: "Details", rows }])], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${E.safeName(r.title || doc.title)}.xlsx`); } }, icon("calc"), "Excel"),
          r.contact?.name ? h("button", { class: "btn small", type: "button", onclick: () => deliver(new Blob([E.toVcard(r.contact)], { type: "text/vcard" }), `${E.safeName(r.contact.name)}.vcf`, true) }, icon("user"), "Save contact") : null));
    }
    if (t === "actions") return h("div", { class: "dc-res" }, r.items?.length ? h("ul", { class: "dc-acts" }, r.items.map((x) => h("li", { class: x.important ? "imp" : "" }, h("b", null, x.what), x.when ? h("small", null, x.when) : null))) : h("p", null, "No deadlines or actions found."), r.note ? h("p", { class: "small muted" }, r.note) : null);
    if (t === "tables") { const tables = (r.tables || []).filter((x) => x.rows?.length); if (!tables.length) return h("p", null, "No tables found in this document."); return h("div", { class: "dc-res" }, h("p", { class: "dc-lead" }, `${tables.length} table${tables.length === 1 ? "" : "s"} found`), ...tables.slice(0, 3).map((x) => h("div", { class: "dc-tbl" }, h("table", null, h("tr", null, (x.headers || []).map((c) => h("th", null, c))), x.rows.slice(0, 8).map((row) => h("tr", null, row.map((c) => h("td", null, c))))))),
      h("button", { class: "btn", type: "button", onclick: () => deliver(E.toXlsx({ pages: [], text: "", sheets: tables.map((x, i) => ({ name: x.title || `Table ${i + 1}`, rows: [x.headers || [], ...x.rows] })) }), `${E.safeName(doc.title)} tables.xlsx`) }, icon("calc"), "Save as Excel")); }
    if (t === "clean") { return h("div", { class: "dc-res" }, md(r.text), h("button", { class: "btn", type: "button", onclick: async () => { doc.text = r.text; doc.textEdited = true; await save(); toast("The tidy text is saved."); } }, icon("check"), "Use this text")); }
    return h("pre", null, JSON.stringify(r, null, 2));
  };

  /* ---- tools ---- */
  const toolsSheet = () => sheet("Tools", (close) => {
    const t = (ic, label, sub, fn) => h("button", { class: "row-link", type: "button", onclick: () => { close(); fn(); } }, icon(ic), h("span", { class: "grow" }, h("b", null, label), h("small", null, sub)), icon("next"));
    return h("div", { class: "dc-menu" },
      t("pencil", "Sign", "Draw or type your signature and place it", () => placeFlow("sign")),
      t("user", "My signatures", "Upload a photo of your signature, or draw one; rename, set default, delete", () => manageSignatures()),
      t("paper", "Fill in / add text", "Type on the page, add today's date", () => placeFlow("text")),
      t("eyeoff", "Hide private details", "Black boxes that can't be undone in the saved file", () => placeFlow("box")),
      t("shield", "Watermark", "On every page", watermarkTool),
      t("cards", "Page numbers", "Page 1 of 10", numbersTool),
      t("sliders", "Arrange pages", "Select, move, rotate, delete, extract", () => { selecting = true; drawGrid(); drawBulk(); }),
      t("copy", "Split", "Into several documents", splitTool),
      t("shrink", "Compress", "A smaller PDF", compressTool),
      t("layers", "Merge another document", "Add one of your documents to this one", () => mergeFromLibrary(doc, drawGrid)),
      t("copy", "Make a copy", "Keep this one as it is", async () => { const c = await duplicate(doc); go(`/docs/${c.id}`); }),
      t("trash", "Delete document", "Remove it from this phone", async () => { if (await confirmDialog("Delete this document?", "It is removed from this phone. This can't be undone.", "Delete", "hold")) { await S.remove(doc); go("/docs", { replace: true }); } }));
  }, { cls: "dc-sheet" });

  const watermarkTool = () => sheet("Watermark", (close) => {
    const text = h("input", { class: "input", value: "CONFIDENTIAL", maxlength: 40 }), op = h("input", { type: "range", min: 5, max: 50, value: 15 }), colour = h("input", { type: "color", value: "#b91c1c" });
    const apply = h("button", { class: "btn big", type: "button" }, icon("check"), "Add to every page");
    apply.addEventListener("click", async () => { const b = busy("Adding the watermark…"); for (const p of doc.pages) { p.marks = (p.marks || []).filter((m) => m.type !== "watermark"); if (text.value.trim()) p.marks.push({ type: "watermark", text: text.value.trim(), opacity: Number(op.value) / 100, colour: colour.value }); await E.refreshPage(S, p); } await save(); b.done(); close(); drawGrid(); toast(text.value.trim() ? "Watermark added." : "Watermark removed."); });
    return h("div", { class: "stack" }, h("div", { class: "row wrap" }, ["COPY", "CONFIDENTIAL", "DRAFT", "PAID", "ORIGINAL"].map((w) => h("button", { class: "chip", type: "button", onclick: () => { text.value = w; } }, w))), h("label", { class: "field" }, h("span", null, "Words (leave empty to remove)"), text), h("label", { class: "field" }, h("span", null, "Strength"), op), h("label", { class: "field" }, h("span", null, "Colour"), colour), apply);
  }, { cls: "dc-sheet" });
  const numbersTool = () => sheet("Page numbers", (close) => {
    const fmt = h("select", { class: "input" }, [["n", "1"], ["page", "Page 1"], ["of", "Page 1 of N"], ["slash", "1 / N"]].map(([v, l]) => h("option", { value: v }, l)));
    const pos = h("select", { class: "input" }, [["center", "Bottom middle"], ["right", "Bottom right"], ["left", "Bottom left"]].map(([v, l]) => h("option", { value: v }, l)));
    const from = h("input", { class: "input", type: "number", min: 1, value: 1 });
    const apply = h("button", { class: "btn big", type: "button" }, icon("check"), "Number the pages");
    const remove = h("button", { class: "btn ghost", type: "button" }, "Remove page numbers");
    const run = async (on) => { const b = busy("Numbering…"); const N = doc.pages.length + Number(from.value) - 1; for (const [i, p] of doc.pages.entries()) { const n = i + Number(from.value); p.marks = (p.marks || []).filter((m) => m.type !== "number"); if (on) p.marks.push({ type: "number", pos: pos.value, text: fmt.value === "n" ? `${n}` : fmt.value === "page" ? `Page ${n}` : fmt.value === "of" ? `Page ${n} of ${N}` : `${n} / ${N}` }); await E.refreshPage(S, p); } await save(); b.done(); close(); drawGrid(); };
    apply.addEventListener("click", () => run(true)); remove.addEventListener("click", () => run(false));
    return h("div", { class: "stack" }, h("label", { class: "field" }, h("span", null, "Style"), fmt), h("label", { class: "field" }, h("span", null, "Where"), pos), h("label", { class: "field" }, h("span", null, "Start at"), from), apply, remove);
  }, { cls: "dc-sheet" });
  const splitTool = () => sheet("Split", (close) => {
    const how = h("select", { class: "input" }, [["ranges", "By page ranges"], ["each", "Every page on its own"], ["every", "Every few pages"]].map(([v, l]) => h("option", { value: v }, l)));
    const ranges = h("input", { class: "input", placeholder: "e.g. 1-3, 4-6, 7-", value: doc.pages.length > 2 ? `1-${Math.ceil(doc.pages.length / 2)}, ${Math.ceil(doc.pages.length / 2) + 1}-` : "1, 2" });
    const n = h("input", { class: "input", type: "number", min: 1, value: 2 });
    const asZip = h("input", { type: "checkbox" });
    const go3 = h("button", { class: "btn big", type: "button" }, icon("copy"), "Split");
    go3.addEventListener("click", async () => {
      const N = doc.pages.length; let groups = [];
      if (how.value === "each") groups = doc.pages.map((_, i) => [i]);
      else if (how.value === "every") { const k = Math.max(1, Number(n.value) || 1); for (let i = 0; i < N; i += k) groups.push(Array.from({ length: Math.min(k, N - i) }, (_, j) => i + j)); }
      else groups = ranges.value.split(/[;,]+/).map((part) => parseRanges(part, N)).filter((g) => g.length);
      if (!groups.length) return toast("Write which pages, like 1-3, 4-6.");
      if (groups.length > 60) return toast("That would make more than 60 documents. Choose bigger parts.");
      const b = busy("Splitting…"); const made = [];
      try {
        for (const [i, g] of groups.entries()) { b.set(`Part ${i + 1} of ${groups.length}…`, i / groups.length); made.push(await extractDoc(g.map((k) => doc.pages[k]), `${doc.title} (part ${i + 1})`)); }
        if (asZip.checked) { const { zipFiles } = await import("../docs/pdfkit.js"); const files = []; for (const [i, d] of made.entries()) { b.set(`Saving part ${i + 1}…`); files.push([`${E.safeName(d.title)}.pdf`, await E.toPdf(S, d)]); } b.done(); deliver(new Blob([zipFiles(files)], { type: "application/zip" }), `${E.safeName(doc.title)} parts.zip`, true); }
        else b.done();
        close(); toast(`${made.length} new documents made.`); go("/docs");
      } catch (e) { b.done(); toast(e.message); }
    });
    const draw = () => { ranges.closest("label").hidden = how.value !== "ranges"; n.closest("label").hidden = how.value !== "every"; };
    how.addEventListener("change", draw); setTimeout(draw);
    return h("div", { class: "stack" }, h("label", { class: "field" }, h("span", null, "How"), how), h("label", { class: "field" }, h("span", null, `Pages (this document has ${doc.pages.length})`), ranges), h("label", { class: "field" }, h("span", null, "Pages in each part"), n), h("label", { class: "check" }, asZip, " Also save all parts as PDFs in one zip"), go3);
  }, { cls: "dc-sheet" });
  const compressTool = () => sheet("Compress", (close) => {
    const out = h("div");
    const level = h("div", { class: "dc-seg" }, [["standard", "Balanced"], ["small", "Smallest"]].map(([v, l], i) => h("button", { type: "button", class: i ? "" : "on", "data-v": v, onclick: (e) => { level.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === e.currentTarget)); } }, l)));
    const b1 = h("button", { class: "btn big", type: "button" }, icon("shrink"), "Make it smaller");
    b1.addEventListener("click", async () => {
      const q = level.querySelector(".on").dataset.v; const b = busy("Comparing sizes…");
      try {
        const before = await E.toPdf(S, doc, { quality: "high", onStatus: (s) => b.set(`Original: ${s}`) });
        const after = await E.toPdf(S, doc, { quality: q, size: "fit", onStatus: (s) => b.set(`Smaller: ${s}`) });
        b.done();
        const blob = new Blob([after], { type: "application/pdf" }), saved = Math.max(0, Math.round((1 - after.length / before.length) * 100));
        out.replaceChildren(h("div", { class: "dc-cmp" }, h("span", null, h("small", null, "Before"), h("b", null, fmtSize(before.length))), icon("next"), h("span", null, h("small", null, "After"), h("b", null, fmtSize(after.length))), h("em", null, saved ? `${saved}% smaller` : "Already small")),
          h("div", { class: "dc-two" }, h("button", { class: "btn", type: "button", onclick: () => deliver(blob, `${E.safeName(doc.title)} (small).pdf`) }, icon("download"), "Save"), h("button", { class: "btn ghost", type: "button", onclick: () => deliver(blob, `${E.safeName(doc.title)} (small).pdf`, true) }, icon("share"), "Share")));
      } catch (e) { b.done(); toast(e.message); }
    });
    return h("div", { class: "stack" }, h("p", { class: "small muted" }, "Balanced keeps text easy to read; Smallest is for WhatsApp, email limits and upload portals."), level, b1, out);
  }, { cls: "dc-sheet" });

  /* ---- place a signature, text or black box ---- */
  const placeFlow = async (kind) => {
    let sig = null;
    if (kind === "sign") { sig = await signaturePicker(); if (!sig) return; }
    let idx = 0, sigW = 0.3, text = kind === "text" ? new Date().toLocaleDateString() : "", size = 0.022, bold = false, colour = "#111111";
    let pos = { x: 0.55, y: 0.78 }; const boxes = []; let drag = null, allPages = false;
    const img = h("img", { class: "dc-pimg", alt: "" }), layer = h("div", { class: "dc-layer" }), wrap = h("div", { class: "dc-pwrap" }, img, layer);
    const label = h("span", { class: "grow" });
    const loadPage = async () => { label.textContent = `Page ${idx + 1} of ${doc.pages.length}`; const c = await E.pageWithMarks(S, doc.pages[idx]); img.src = c.toDataURL("image/jpeg", 0.85); boxes.length = 0; drawLayer(); };
    const item = h("div", { class: "dc-item" });
    const drawLayer = () => {
      layer.replaceChildren();
      if (kind === "box") { boxes.forEach((b) => layer.append(h("div", { class: "dc-box", style: { left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` } }))); return; }
      item.replaceChildren(kind === "sign" ? h("img", { src: sig, alt: "Signature" }) : h("span", { class: "dc-itext" }, text || "Type below"));
      item.style.setProperty("left", `${pos.x * 100}%`); item.style.setProperty("top", `${pos.y * 100}%`);
      if (kind === "sign") item.style.setProperty("width", `${sigW * 100}%`); else { item.style.setProperty("font-size", `${size * img.clientHeight}px`); item.style.setProperty("color", colour); item.style.setProperty("font-weight", bold ? "700" : "400"); }
      layer.append(item);
    };
    const rel = (e) => { const r = layer.getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }; };
    layer.addEventListener("pointerdown", (e) => { capture(layer, e); const p = rel(e); if (kind === "box") { drag = { x0: p.x, y0: p.y, b: { x: p.x, y: p.y, w: 0, h: 0 } }; boxes.push(drag.b); } else { drag = { dx: p.x - pos.x, dy: p.y - pos.y }; if (!item.contains(e.target)) { pos = { x: p.x, y: p.y }; drag = { dx: 0, dy: 0 }; } } drawLayer(); });
    layer.addEventListener("pointermove", (e) => { if (!drag) return; const p = rel(e); if (kind === "box") Object.assign(drag.b, { x: Math.min(p.x, drag.x0), y: Math.min(p.y, drag.y0), w: Math.abs(p.x - drag.x0), h: Math.abs(p.y - drag.y0) }); else pos = { x: Math.max(0, p.x - drag.dx), y: Math.max(0, p.y - drag.dy) }; drawLayer(); });
    layer.addEventListener("pointerup", () => { drag = null; if (kind === "box") { for (let i = boxes.length - 1; i >= 0; i--) if (boxes[i].w < 0.01 || boxes[i].h < 0.005) boxes.splice(i, 1); drawLayer(); } });
    const controls = h("div", { class: "dc-pctl" });
    if (kind === "sign") { const r = h("input", { type: "range", min: 8, max: 70, value: 30, "aria-label": "Signature size" }); r.addEventListener("input", () => { sigW = Number(r.value) / 100; drawLayer(); }); const all = h("input", { type: "checkbox" }); all.addEventListener("change", () => { allPages = all.checked; }); controls.append(h("label", { class: "field" }, h("span", null, "Size"), r), h("label", { class: "check" }, all, " Put it on every page (initials)")); }
    if (kind === "text") {
      const ti = h("textarea", { class: "input", rows: 2, placeholder: "Type what goes on the page" }); ti.value = text; ti.addEventListener("input", () => { text = ti.value; drawLayer(); });
      const sz = h("input", { type: "range", min: 10, max: 60, value: 22 }); sz.addEventListener("input", () => { size = Number(sz.value) / 1000; drawLayer(); });
      const col = h("input", { type: "color", value: colour }); col.addEventListener("input", () => { colour = col.value; drawLayer(); });
      const bb = h("input", { type: "checkbox" }); bb.addEventListener("change", () => { bold = bb.checked; drawLayer(); });
      controls.append(ti, h("div", { class: "row wrap" }, h("button", { class: "chip", type: "button", onclick: () => { ti.value = text = new Date().toLocaleDateString(); drawLayer(); } }, "Today's date"), h("button", { class: "chip", type: "button", onclick: () => { ti.value = text = "✓"; drawLayer(); } }, "✓ Tick"), h("button", { class: "chip", type: "button", onclick: () => { ti.value = text = state.user?.name || ""; drawLayer(); } }, "My name")), h("label", { class: "field" }, h("span", null, "Size"), sz), h("div", { class: "row" }, col, h("label", { class: "check" }, bb, " Bold")));
    }
    if (kind === "box") controls.append(h("p", { class: "small muted" }, "Drag over each part to hide. In the saved file the page becomes a picture, so the hidden words are really gone."), h("button", { class: "btn ghost small", type: "button", onclick: () => { boxes.pop(); drawLayer(); } }, "Undo last box"));
    const apply = h("button", { class: "btn", type: "button" }, icon("check"), kind === "box" ? "Hide these parts" : "Place it");
    const nav = (d) => { idx = Math.min(doc.pages.length - 1, Math.max(0, idx + d)); loadPage(); };
    const root = h("div", { class: "dc-ed", role: "dialog", "aria-label": "Place on the page" },
      h("div", { class: "dc-etop" }, h("button", { class: "dc-cbtn", type: "button", onclick: () => close() }, icon("close"), "Cancel"), h("button", { class: "icon-btn", type: "button", "aria-label": "Previous page", onclick: () => nav(-1) }, icon("back")), label, h("button", { class: "icon-btn", type: "button", "aria-label": "Next page", onclick: () => nav(1) }, icon("next")), apply),
      h("div", { class: "dc-estage" }, wrap), controls);
    const close = () => { root.remove(); document.body.classList.remove("dc-noscroll"); };
    apply.addEventListener("click", async () => {
      const b = busy("Saving the page…");
      try {
        const targets = kind === "sign" && allPages ? doc.pages : [doc.pages[idx]];
        for (const p of targets) {
          p.marks = p.marks || [];
          if (kind === "sign") p.marks.push({ type: "img", src: sig, x: pos.x, y: pos.y, w: sigW });
          else if (kind === "text" && text.trim()) p.marks.push({ type: "text", text, x: pos.x, y: pos.y, size, bold, colour });
          else if (kind === "box") { if (!boxes.length) continue; p.marks.push(...boxes.map((x) => ({ type: "box", ...x }))); p.raster = true; if (p.words) p.words = p.words.filter((w) => !boxes.some((x) => { const W = p.w, H = p.h; return w.x / W < x.x + x.w && (w.x + w.s.length * w.h * 0.5) / W > x.x && w.y / H < x.y + x.h && (w.y + w.h) / H > x.y; })); p.text = p.words ? p.words.map((w) => w.s).join(" ") : ""; if (doc.textEdited) doc.textEdited = false; doc.text = E.docText(doc); }
          await E.refreshPage(S, p);
        }
        await save(); b.done(); close(); drawGrid(); toast(kind === "box" ? "Hidden. Read the text again if you need it." : "Placed.");
      } catch (e) { b.done(); toast(e.message); }
    });
    document.body.append(root); document.body.classList.add("dc-noscroll"); await loadPage();
    img.addEventListener("load", drawLayer);
  };

  /* ---- render ---- */
  main.replaceChildren(h("div", { class: "dc dc-docp" },
    h("div", { class: "dc-dhead" }, h("a", { class: "icon-btn", href: "/docs", "data-link": "", "aria-label": "All documents" }, icon("back")), h("div", { class: "grow" }, title, meta)),
    textBanner, bulk, grid,
    h("nav", { class: "dc-bar", "aria-label": "Document actions" },
      h("button", { type: "button", onclick: () => saveSheet("pdf") }, icon("download"), h("span", null, "Save")),
      h("button", { type: "button", onclick: () => simrahSheet() }, icon("sparkle"), h("span", null, "Simrah")),
      h("button", { type: "button", onclick: () => placeFlow("sign") }, icon("pencil"), h("span", null, "Sign")),
      h("button", { type: "button", onclick: toolsSheet }, icon("sliders"), h("span", null, "Tools")),
      h("button", { type: "button", onclick: addMore }, icon("plus"), h("span", null, "Add")))));
  await drawGrid(); drawBulk();
  if (todo) {
    history.replaceState(history.state, "", `/docs/${doc.id}`);
    const map = { pdf: () => saveSheet("pdf"), word: () => saveSheet("word"), images: () => saveSheet("images"), excel: () => saveSheet("excel"), text: () => simrahSheet("text"), split: splitTool, arrange: () => { selecting = true; drawGrid(); drawBulk(); }, compress: compressTool, sign: () => placeFlow("sign"), addtext: () => placeFlow("text"), redact: () => placeFlow("box"), watermark: watermarkTool, numbers: numbersTool };
    (map[todo] || (() => simrahSheet(todo)))();
  }
}

async function mergeFromLibrary(doc, after) {
  const S = store(), others = (await S.list()).filter((d) => d.id !== doc.id);
  if (!others.length) return toast("You have no other documents yet.");
  sheet("Add a document", (close) => h("div", { class: "dc-menu" }, others.slice(0, 50).map((d) => h("button", { class: "row-link", type: "button", onclick: async () => {
    close(); const b = busy("Adding the pages…");
    try { const keyMap = new Map(); for (const k of d.pdfKeys || []) { const nk = `${doc.id}:pdf:${newId("f")}`; const bl = await S.blob(k); if (bl) { await S.putBlob(nk, bl); keyMap.set(k, nk); doc.pdfKeys = [...(doc.pdfKeys || []), nk]; } }
      for (const p of d.pages) { const np = await E.clonePage(S, p); if (np.pdfKey) np.pdfKey = keyMap.get(np.pdfKey) || null; doc.pages.push(np); }
      if (d.text && !doc.textEdited) doc.text = [doc.text, d.text].filter(Boolean).join("\n\n");
      await S.put(doc); b.done(); toast(`${d.pages.length} pages added.`); after(); } catch (e) { b.done(); toast(e.message); }
  } }, icon("file"), h("span", { class: "grow" }, h("b", null, d.title), h("small", null, `${d.pages.length} pages`))))), { cls: "dc-sheet" });
}

/* ---- signatures ---- */
const SIGKEY = () => `simrah.docs.sign.${state.user?.id || "guest"}`;
/** v2.35 Saved signatures: [{ id, name, src, def }] (older versions kept plain data URLs; they are converted). */
const savedSigs = () => { try { const raw = JSON.parse(localStorage.getItem(SIGKEY())) || []; return raw.map((s, i) => (typeof s === "string" ? { id: `sg${i}`, name: `Signature ${i + 1}`, src: s, def: i === 0 } : s)).filter((s) => s?.src); } catch { return []; } };
const storeSigs = (list) => { try { localStorage.setItem(SIGKEY(), JSON.stringify(list.slice(0, 6))); return true; } catch { toast("The phone's storage is full, so the signature wasn't saved."); return false; } };
/** A photo or scan of a signature on paper → only the ink, on a transparent background, cropped tight. */
export async function inkFromPhoto(file, colour = null) {
  const img = await decode(file), c = toCanvas(img, 1600), W = c.width, H = c.height, x = c.getContext("2d", { willReadFrequently: true });
  const id = x.getImageData(0, 0, W, H), d = id.data;
  // the paper's brightness around each point (so shadows and uneven light don't turn into ink)
  const sw = Math.max(8, Math.round(W / 24)), sh = Math.max(8, Math.round(H / 24)), sm = canvasOf(sw, sh), sx = sm.getContext("2d", { willReadFrequently: true }); sx.drawImage(c, 0, 0, sw, sh);
  const s = sx.getImageData(0, 0, sw, sh).data, bg = new Float32Array(sw * sh);
  for (let i = 0; i < sw * sh; i++) { let m = 0; const X = i % sw, Y = (i / sw) | 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = Math.min(sw - 1, Math.max(0, X + dx)), yy = Math.min(sh - 1, Math.max(0, Y + dy)), j = (yy * sw + xx) * 4; m = Math.max(m, 0.3 * s[j] + 0.59 * s[j + 1] + 0.11 * s[j + 2]); } bg[i] = Math.max(60, m); }
  const ink = colour ? [parseInt(colour.slice(1, 3), 16), parseInt(colour.slice(3, 5), 16), parseInt(colour.slice(5, 7), 16)] : null;
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) {
    const i = (y * W + X) * 4, g = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2], b = bg[Math.min(sh - 1, (y * sh / H) | 0) * sw + Math.min(sw - 1, (X * sw / W) | 0)];
    const a = Math.max(0, Math.min(1, (0.82 - g / b) / 0.32));
    if (ink) { d[i] = ink[0]; d[i + 1] = ink[1]; d[i + 2] = ink[2]; } else { const k = Math.min(1, g / b); d[i] *= 0.6 * k; d[i + 1] *= 0.6 * k; d[i + 2] *= 0.6 * k; }
    d[i + 3] = a * 255;
    if (a > 0.35) { if (X < x0) x0 = X; if (X > x1) x1 = X; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 <= x0 || y1 <= y0) throw new Error("No signature was found in that picture. Sign on plain white paper with a dark pen and try again.");
  x.putImageData(id, 0, 0);
  const pad = 12, out = canvasOf(x1 - x0 + pad * 2, y1 - y0 + pad * 2); out.getContext("2d").drawImage(c, x0 - pad, y0 - pad, out.width, out.height, 0, 0, out.width, out.height);
  return toCanvas(out, 900).toDataURL("image/png");
}
export function signaturePicker() { // v2.39 also used by Writer, Sheets, Slides and the PDF editor
  return new Promise((resolve) => {
    let picked = null;
    sheet("Your signature", (close) => {
      const pad = h("canvas", { class: "dc-pad", width: 900, height: 340 }), px = pad.getContext("2d");
      let ink = "#0b1f4d", drawing = false, last = null, empty = true, uploaded = null;
      const clear = () => { px.clearRect(0, 0, pad.width, pad.height); empty = true; uploaded = null; };
      const pt = (e) => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * (pad.width / r.width), (e.clientY - r.top) * (pad.height / r.height), e.pressure || 0.5]; };
      pad.addEventListener("pointerdown", (e) => { if (uploaded) clear(); capture(pad, e); drawing = true; last = pt(e); empty = false; });
      pad.addEventListener("pointermove", (e) => { if (!drawing) return; const p = pt(e); px.strokeStyle = ink; px.lineCap = "round"; px.lineJoin = "round"; px.lineWidth = 3 + 5 * (e.pointerType === "pen" ? p[2] : 0.5); px.beginPath(); px.moveTo(last[0], last[1]); px.quadraticCurveTo(last[0], last[1], (last[0] + p[0]) / 2, (last[1] + p[1]) / 2); px.lineTo(p[0], p[1]); px.stroke(); last = p; });
      pad.addEventListener("pointerup", () => { drawing = false; });
      const typed = h("input", { class: "input", placeholder: "Or type your name", maxlength: 40 });
      typed.addEventListener("input", () => { clear(); if (!typed.value.trim()) return; px.fillStyle = ink; px.font = `italic 120px "Segoe Script", "Brush Script MT", "Lucida Handwriting", cursive`; px.textBaseline = "middle"; px.fillText(typed.value, 30, pad.height / 2, pad.width - 60); empty = false; });
      const showUpload = async (src) => { clear(); const im = await decode(dataUrlToBlob(src)); const k = Math.min((pad.width - 40) / im.width, (pad.height - 40) / im.height); px.drawImage(im, (pad.width - im.width * k) / 2, (pad.height - im.height * k) / 2, im.width * k, im.height * k); uploaded = src; empty = false; };
      let lastFile = null, keepColour = false;
      const upload = h("button", { class: "btn ghost", type: "button" }, icon("upload"), "Upload a photo of your signature");
      upload.addEventListener("click", async () => { const f = await pick("image/*"); if (!f[0]) return; lastFile = f[0]; try { await showUpload(await inkFromPhoto(lastFile, keepColour ? null : ink)); toast("Background removed. Check it, then save."); } catch (e) { toast(e.message); } });
      const recolour = async (c) => { ink = c; if (lastFile && uploaded) { try { await showUpload(await inkFromPhoto(lastFile, keepColour ? null : ink)); } catch { /* keep */ } } };
      const trimmed = () => { if (uploaded) return uploaded; const d = px.getImageData(0, 0, pad.width, pad.height).data; let x0 = pad.width, y0 = pad.height, x1 = 0, y1 = 0; for (let y = 0; y < pad.height; y++) for (let x = 0; x < pad.width; x++) if (d[(y * pad.width + x) * 4 + 3] > 10) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } if (x1 <= x0) return null; const c = canvasOf(x1 - x0 + 16, y1 - y0 + 16); c.getContext("2d").drawImage(pad, x0 - 8, y0 - 8, c.width, c.height, 0, 0, c.width, c.height); return c.toDataURL("image/png"); };
      const name = h("input", { class: "input", placeholder: "Name it (e.g. Full signature, Initials)", maxlength: 40 });
      const save = h("input", { type: "checkbox", checked: true });
      const use = h("button", { class: "btn big", type: "button" }, icon("check"), "Use this signature");
      use.addEventListener("click", () => {
        if (empty) return toast("Sign in the box, type your name or upload a photo first."); const s = trimmed(); if (!s) return toast("Sign in the box first.");
        if (save.checked) { const list = savedSigs(); if (!list.some((x) => x.src === s)) { const item = { id: newId("sg"), name: name.value.trim() || (list.length ? `Signature ${list.length + 1}` : "My signature"), src: s, def: !list.length }; if (storeSigs([item, ...list].slice(0, 6))) toast("Signature saved on this phone."); } }
        picked = s; close();
      });
      const savedBox = h("div", { class: "dc-sigs" });
      const drawSaved = () => {
        const list = savedSigs().sort((a, b) => (b.def ? 1 : 0) - (a.def ? 1 : 0));
        savedBox.replaceChildren(...(list.length ? [h("small", null, "Your saved signatures (on this phone only)"), ...list.map((s) => h("div", { class: "dc-sigrow" + (s.def ? " def" : "") },
          h("button", { class: "dc-sig", type: "button", "aria-label": `Use ${s.name}`, onclick: () => { picked = s.src; close(); } }, h("img", { src: s.src, alt: s.name })),
          h("span", { class: "grow" }, h("b", null, s.name), s.def ? h("small", null, "Default") : null),
          s.def ? null : h("button", { class: "icon-btn", type: "button", title: "Make default", "aria-label": `Make ${s.name} the default`, onclick: () => { storeSigs(savedSigs().map((x) => ({ ...x, def: x.id === s.id }))); drawSaved(); } }, icon("star")),
          h("button", { class: "icon-btn", type: "button", title: "Rename", "aria-label": `Rename ${s.name}`, onclick: () => { const n = prompt("Name", s.name); if (n && n.trim()) { storeSigs(savedSigs().map((x) => (x.id === s.id ? { ...x, name: n.trim().slice(0, 40) } : x))); drawSaved(); } } }, icon("pencil")),
          h("button", { class: "icon-btn", type: "button", title: "Delete", "aria-label": `Delete ${s.name}`, onclick: async () => { if (await confirmDialog(`Delete “${s.name}”?`, "It is removed from this phone.", "Delete", true)) { const rest = savedSigs().filter((x) => x.id !== s.id); if (rest.length && !rest.some((x) => x.def)) rest[0].def = true; storeSigs(rest); drawSaved(); } } }, icon("trash"))))] : []));
      };
      drawSaved();
      const keep = h("input", { type: "checkbox" }); keep.addEventListener("change", async () => { keepColour = keep.checked; await recolour(ink); });
      return h("div", { class: "stack" },
        savedBox,
        h("p", { class: "small muted" }, "Sign with your finger or a pen, type your name, or upload a photo of your signature on white paper."), pad,
        h("div", { class: "row wrap" }, h("button", { class: "chip", type: "button", onclick: () => recolour("#0b1f4d") }, "Blue-black"), h("button", { class: "chip", type: "button", onclick: () => recolour("#000000") }, "Black"), h("button", { class: "chip", type: "button", onclick: () => recolour("#1d4ed8") }, "Blue"), h("button", { class: "btn ghost small", type: "button", onclick: () => { clear(); typed.value = ""; lastFile = null; } }, "Clear")),
        upload, h("div", null, h("label", { class: "check small" }, keep, " Keep the pen's own colour (uploaded photos)")),
        typed, name, h("label", { class: "check" }, save, " Save it on this phone for next time"), use);
    }, { cls: "dc-sheet" }).then(() => resolve(picked));
  });
}
const dataUrlToBlob = (u) => { const m = /^data:([^;]+);base64,(.*)$/.exec(u); const b = atob(m[2]), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Blob([a], { type: m[1] }); };
/** v2.35 My signatures: manage them without signing anything (Docs → Tools, and the Docs home). */
export async function manageSignatures() { const s = await signaturePicker(); if (s) toast("Signature ready. Use Sign on any document to place it."); }

/* ======================= page editor ======================= */
async function pageEditor(doc, index, onChange) {
  const S = store();
  let i = index, page, src, quad, filter, rot, tab = "crop", scale = 1, turnN = 0; const seen = new Map(); // finished previews of this page
  const view = h("canvas", { class: "dc-ecv" }), handles = [0, 1, 2, 3].map((k) => h("span", { class: "dc-hd", "data-k": k }));
  const NS = "http://www.w3.org/2000/svg", mk = (n, c) => { const e = document.createElementNS(NS, n); e.setAttribute("class", c); return e; }, lines = mk("svg", "dc-eov"), dim = mk("path", "dim"), edge = mk("polygon", "edge"); lines.setAttribute("preserveAspectRatio", "none"); lines.append(dim, edge);
  const loupe = h("canvas", { class: "dc-loupe", width: 240, height: 240, hidden: true });
  const stage = h("div", { class: "dc-estage fit" }, h("div", { class: "dc-ebox" }, view, lines, ...handles), loupe);
  const label = h("span", { class: "grow" });
  const strip = h("div", { class: "dc-estrip" });
  const tabs = h("div", { class: "dc-seg" });
  const load = async () => {
    page = doc.pages[i]; label.textContent = innerWidth < 420 ? `${i + 1} / ${doc.pages.length}` : `Page ${i + 1} of ${doc.pages.length}`; label.title = `Page ${i + 1} of ${doc.pages.length}`;
    const img = await decode(await S.blob(`${page.id}:src`));
    src = toCanvas(img, 1800); scale = src.width / sizeOf(img).w; img.close?.(); clearSeen();
    quad = page.quad ? page.quad.map(([x, y]) => [x * scale, y * scale]) : fullQuad(src); filter = page.filter || "original"; rot = page.rot || 0; draw();
  };
  // The whole page always fits the space between the bar and the tabs, on any phone, with room round it for the corners.
  let fitW = 0, fitH = 0;
  const fit = () => {
    const r = stage.getBoundingClientRect(), padX = 28, padY = 24, aw = Math.max(40, r.width - padX * 2), ah = Math.max(40, r.height - padY * 2);
    if (!view.width || !r.height) return;
    const k = Math.min(aw / view.width, ah / view.height), w = Math.floor(view.width * k), hh = Math.floor(view.height * k);
    if (w === fitW && hh === fitH) return; fitW = w; fitH = hh;
    view.style.width = `${w}px`; view.style.height = `${hh}px`;
  };
  const ro = "ResizeObserver" in self ? new ResizeObserver(() => fit()) : null; ro?.observe(stage);
  const clearSeen = () => { for (const b of seen.values()) b.close?.(); seen.clear(); };
  // v2.91 dragging a corner moves only the outline; the picture is drawn once. A magnifier shows what is under the finger.
  const outline = () => {
    const pts = quad.map(([a, b]) => `${a.toFixed(1)} ${b.toFixed(1)}`);
    edge.setAttribute("points", pts.join(" ")); dim.setAttribute("d", `M0 0H${src.width}V${src.height}H0ZM${pts.join("L")}Z`);
    handles.forEach((hd, k) => { hd.style.setProperty("left", `${(quad[k][0] / src.width) * 100}%`); hd.style.setProperty("top", `${(quad[k][1] / src.height) * 100}%`); });
  };
  const zoom = (k) => {
    const x = loupe.getContext("2d"), [px, py] = quad[k], r = src.width / 14; loupe.hidden = false; loupe.classList.toggle("right", px < src.width / 2 && py < src.height / 2);
    x.fillStyle = "#000"; x.fillRect(0, 0, 240, 240); x.drawImage(src, px - r, py - r, r * 2, r * 2, 0, 0, 240, 240);
    x.strokeStyle = "#38bdf8"; x.lineWidth = 3; x.beginPath(); for (const n of [(k + 3) % 4, (k + 1) % 4]) { x.moveTo(120, 120); x.lineTo(120 + ((quad[n][0] - px) * 120) / r, 120 + ((quad[n][1] - py) * 120) / r); } x.stroke();
  };
  const preview = async () => {
    const key = `${filter}|${rot}|${quad.map((p) => p.map(Math.round)).join()}`, mine = ++turnN; let c = seen.get(key);
    if (!c) {
      stage.classList.add("wait");
      try { const r = await pageJob("render", { source: await createImageBitmap(src), quad: quad.map((p) => [...p]), filter, rot, maxSide: 1300, preview: true }); c = await decode(r.img); }
      catch { c = rotate(applyFilter(warp(src, quad, 1000), filter), rot); }
      if (seen.size > 7) { const [k, old] = seen.entries().next().value; seen.delete(k); old.close?.(); } seen.set(key, c);
    }
    if (mine !== turnN || tab === "crop" || !root.isConnected) return;
    stage.classList.remove("wait"); view.width = c.width; view.height = c.height; view.getContext("2d").drawImage(c, 0, 0); fit();
  };
  const draw = () => {
    const crop = tab === "crop"; handles.forEach((hd) => { hd.hidden = !crop; }); lines.classList.toggle("off", !crop);
    if (crop) { turnN++; stage.classList.remove("wait"); view.width = src.width; view.height = src.height; view.getContext("2d").drawImage(src, 0, 0); lines.setAttribute("viewBox", `0 0 ${src.width} ${src.height}`); outline(); fit(); }
    else preview();
    strip.replaceChildren(...(tab === "crop" ? [
      h("button", { class: "chip", type: "button", onclick: () => { const q = detectQuad(src); if (q) { quad = growQuad(q, src.width, src.height); draw(); } else toast("No clear page edge found. Drag the corners."); } }, icon("scan"), "Find the page"),
      h("button", { class: "chip", type: "button", onclick: () => { quad = fullQuad(src); draw(); } }, icon("expand"), "Whole picture"),
    ] : tab === "filter" ? FILTERS.map(([k, l]) => h("button", { class: "chip" + (k === filter ? " on" : ""), type: "button", onclick: () => { filter = k; draw(); } }, l))
      : [h("button", { class: "chip", type: "button", onclick: () => { rot = (rot + 270) % 360; draw(); } }, icon("back"), "Left"), h("button", { class: "chip", type: "button", onclick: () => { rot = (rot + 90) % 360; draw(); } }, icon("next"), "Right"),
        page.marks?.length ? h("button", { class: "chip", type: "button", onclick: async () => { if (await confirmDialog("Remove signatures and text on this page?", "Watermarks and page numbers on this page are removed too.", "Remove")) { page.marks = []; await E.refreshPage(S, page); await S.put(doc); onChange(); toast("Removed."); } } }, icon("trash"), "Remove marks") : null]));
    tabs.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.t === tab));
  };
  [["crop", "Crop"], ["filter", "Clean"], ["turn", "Turn"]].forEach(([t, l]) => tabs.append(h("button", { type: "button", "data-t": t, onclick: () => { tab = t; draw(); } }, l)));
  handles.forEach((hd) => {
    hd.addEventListener("pointerdown", (e) => { capture(hd, e); hd.classList.add("drag"); });
    let due = 0, at = null; const k = Number(hd.dataset.k);
    hd.addEventListener("pointermove", (e) => {
      if (!hd.classList.contains("drag")) return; at = e;
      due ||= requestAnimationFrame(() => {
        due = 0; if (!hd.classList.contains("drag")) return; const r = view.getBoundingClientRect();
        quad[k] = [Math.min(src.width, Math.max(0, ((at.clientX - r.left) / r.width) * src.width)), Math.min(src.height, Math.max(0, ((at.clientY - r.top) / r.height) * src.height))]; outline(); zoom(k);
      });
    });
    for (const ev of ["pointerup", "pointercancel"]) hd.addEventListener(ev, () => { hd.classList.remove("drag"); loupe.hidden = true; });
  });
  const apply = h("button", { class: "btn", type: "button" }, icon("check"), "Save");
  apply.addEventListener("click", async () => {
    const b = busy("Saving the page…");
    try {
      const full = fullQuad(src), isFull = !quadMoved(quad, full, 2);
      const changed = !isFull || filter !== (page.filter || "original") || !!page.quad !== !isFull;
      page.quad = isFull ? null : quad.map(([x, y]) => [x / scale, y / scale]); page.filter = filter;
      if (changed && page.pdfIndex != null) { page.raster = true; page.words = null; }
      if (changed && page.words) page.words = null;
      page.rot = rot; await E.refreshPage(S, page); await S.put(doc); b.done(); onChange(); toast("Saved.");
    } catch (e) { b.done(); toast(e.message); }
  });
  const del = h("button", { class: "icon-btn", type: "button", "aria-label": "Delete this page" }, icon("trash"));
  del.addEventListener("click", async () => { if (doc.pages.length === 1) return toast("A document needs at least one page."); if (!(await confirmDialog("Delete this page?", "", "Delete", true))) return; const [p] = doc.pages.splice(i, 1); if (i >= doc.pages.length) i = doc.pages.length - 1; load(); try { await S.put(doc); } catch (e) { toast(e.message); } onChange(); toast("Page deleted."); S.dropBlobs([`${p.id}:src`, `${p.id}:img`, `${p.id}:th`]).catch(() => {}); });
  const nav = (d) => { const n = i + d; if (n < 0 || n >= doc.pages.length) return; i = n; load(); };
  const root = h("div", { class: "dc-ed", role: "dialog", "aria-label": "Edit page" },
    h("div", { class: "dc-etop" }, h("button", { class: "dc-cbtn", type: "button", onclick: () => close(), "aria-label": "Close" }, icon("close"), h("span", { class: "dc-cl-t" }, "Close")), h("button", { class: "icon-btn", type: "button", "aria-label": "Previous page", onclick: () => nav(-1) }, icon("back")), label, h("button", { class: "icon-btn", type: "button", "aria-label": "Next page", onclick: () => nav(1) }, icon("next")), del, apply),
    stage, tabs, strip);
  const close = () => { ro?.disconnect(); clearSeen(); root.remove(); document.body.classList.remove("dc-noscroll"); removeEventListener("keydown", key); };
  const key = (e) => { if (e.key === "Escape") close(); if (e.key === "ArrowRight") nav(1); if (e.key === "ArrowLeft") nav(-1); };
  addEventListener("keydown", key);
  document.body.append(root); document.body.classList.add("dc-noscroll");
  await load();
}
export const savedSignatures = () => savedSigs(); // v2.61 Simrah uses your default signature when she signs for you
