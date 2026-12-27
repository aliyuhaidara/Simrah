// v2.39 Simrah PDF: a fast reader with editing built in, made for phones.
// Read: smooth scrolling, pages drawn only when they come into view (light on memory), zoom (buttons or pinch),
// search with highlights, night mode, go to page, thumbnails, page text, an on-phone summary (no AI).
// Edit: highlight, pen, text (any language), your saved signature, box, white-out, undo; rotate, delete and reorder pages.
// Edits stay with the file on this phone and are written into a real PDF when you save (pdf-lib), so the original
// text stays sharp and searchable.
import { state, go } from "../main.js";
import { h, icon, toast, sheet, confirmDialog, speak } from "../ui.js";
import { docStore } from "./store.js";
import { pdfjs } from "./reader.js";
import { pdfCommand } from "./pdfbrain.js";
import { docEditAsk } from "./editplan.js";
import { openAssistant } from "./simrahbar.js";
import { api } from "../api.js";

// v2.40: edit the PDF's own text (tap a line and retype it), underline, strike, lines, arrows, ovals, stamps, redact,
// watermark, page numbers, merge, extract, blank pages, a flattened copy, and "Ask Simrah" (her own engine first).
const V = "2.40.0";
const store = () => docStore(state.user?.id || "guest");
const css = () => { if (!document.getElementById("pdfr-style")) document.head.append(h("link", { id: "pdfr-style", rel: "stylesheet", href: `/css/pdfreader.css?v=${V}` })); };
const newId = () => `p_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const readJson = async (S, key, d) => { try { const b = await S.blob(key); return b ? JSON.parse(await b.text()) : d; } catch { return d; } };
const putJson = (S, key, v) => S.putBlob(key, new Blob([JSON.stringify(v)], { type: "application/json" }));
const safe = (s) => String(s || "document").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 80) || "document";

/** Keeps a PDF on this phone for the reader; returns its id. */
export async function keepPdf(file) {
  const S = store(), id = newId();
  await S.putBlob(`pdf:${id}`, file);
  const idx = (await readJson(S, "pdf:index", [])).filter((x) => x.name !== file.name || x.size !== file.size);
  idx.unshift({ id, name: file.name || "document.pdf", size: file.size, opened: Date.now() });
  await putJson(S, "pdf:index", idx.slice(0, 30));
  return id;
}

/** /docs/pdf (recent PDFs and Open) and /docs/pdf?f=<id> (the reader). */
export async function pdfApp(main, { setTitle, pick }) {
  css(); document.body.classList.add("of-on");
  const id = new URLSearchParams(location.search).get("f");
  if (id) return reader(main, id, { setTitle, pick });
  setTitle("PDF reader");
  const S = store(), list = await readJson(S, "pdf:index", []);
  const open = async () => { const f = await pick("application/pdf,.pdf"); if (!f?.[0]) return; const nid = await keepPdf(f[0]); go(`/docs/pdf?f=${nid}`); };
  main.className = "main pr-main";
  main.replaceChildren(h("div", { class: "pr-home" },
    h("header", { class: "pr-head" }, h("a", { class: "icon-btn", href: "/docs", "data-link": "", "aria-label": "Simrah Docs" }, icon("back")), h("div", { class: "grow" }, h("b", null, "PDF reader"), h("small", null, "Read, mark up, sign and fill PDFs"))),
    h("button", { class: "pr-open", type: "button", onclick: open }, h("span", null, icon("file")), h("b", null, "Open a PDF"), h("small", null, "From your phone, downloads or WhatsApp")),
    list.length ? h("h3", { class: "section-title" }, "Recent") : null,
    h("div", { class: "pr-recent" }, list.map((x) => h("div", { class: "pr-rrow" },
      h("a", { class: "grow", href: `/docs/pdf?f=${x.id}`, "data-link": "" }, icon("file"), h("span", null, h("b", null, x.name), h("small", null, `${(x.size / 1048576).toFixed(1)} MB · ${new Date(x.opened).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`))),
      h("button", { class: "icon-btn", type: "button", "aria-label": `Remove ${x.name}`, onclick: async () => { await S.dropBlobs([`pdf:${x.id}`, `pdfa:${x.id}`]); await putJson(S, "pdf:index", list.filter((y) => y.id !== x.id)); go("/docs/pdf", { replace: true }); } }, icon("trash")))))));
}

const FONTS = `"Segoe UI", Roboto, "Noto Sans", Arial, sans-serif`;
/** Text drawn as a picture so any language works in every PDF viewer. 1 pt on the page = 5 px here. */
function textImg(text, fs, { bold = false, colour = "#111827", baseline = false } = {}) {
  const px = Math.max(8, Math.round(fs * 5)), lines = String(text).split("\n"), c = document.createElement("canvas"), x = c.getContext("2d"), font = `${bold ? 700 : 400} ${px}px ${FONTS}`;
  x.font = font; const wpx = Math.ceil(Math.max(1, ...lines.map((l) => x.measureText(l).width))) + 8;
  c.width = wpx; c.height = Math.ceil(lines.length * px * 1.25) + 8; x.font = font; x.fillStyle = colour; x.textBaseline = baseline ? "alphabetic" : "top";
  lines.forEach((l, n) => x.fillText(l, 4, (baseline ? px * 1.0 : 3) + 3 + n * px * 1.25));
  return { src: c.toDataURL("image/png"), wpx };
}
const STAMP_COL = { APPROVED: "#15803d", PAID: "#15803d", COMPLETED: "#15803d", RECEIVED: "#15803d", FINAL: "#15803d", REVIEWED: "#1d4ed8", DRAFT: "#b91c1c", CONFIDENTIAL: "#b91c1c", VOID: "#b91c1c", REJECTED: "#b91c1c", URGENT: "#b91c1c" };
/** A rubber stamp (APPROVED, PAID…) or a big tick or cross, as a picture. */
function stampImg(text) {
  const c = document.createElement("canvas"), x = c.getContext("2d");
  if (text === "✓" || text === "✗") { c.width = 220; c.height = 220; x.fillStyle = text === "✓" ? "#15803d" : "#b91c1c"; x.font = `700 200px ${FONTS}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, 110, 118); return { src: c.toDataURL("image/png"), ratio: 1 }; }
  const col = STAMP_COL[text] || "#1d4ed8", px = 90; x.font = `800 ${px}px ${FONTS}`; const w = Math.ceil(x.measureText(text).width) + 80, h2 = px + 60;
  c.width = w; c.height = h2; x.font = `800 ${px}px ${FONTS}`; x.strokeStyle = col; x.fillStyle = col; x.lineWidth = 10; x.beginPath(); if (x.roundRect) x.roundRect(8, 8, w - 16, h2 - 16, 22); else x.rect(8, 8, w - 16, h2 - 16); x.stroke(); x.textBaseline = "middle"; x.textAlign = "center"; x.fillText(text, w / 2, h2 / 2 + 4);
  return { src: c.toDataURL("image/png"), ratio: h2 / w };
}
function paintWm(x, W, H, text) {
  x.save(); x.translate(W / 2, H / 2); x.rotate(-Math.PI / 5.5); x.font = `800 100px ${FONTS}`; const m = x.measureText(text).width || 1, size = Math.min(W * 0.2, 100 * (W * 0.8) / m);
  x.font = `800 ${size}px ${FONTS}`; x.fillStyle = "rgba(110,110,110,.26)"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, 0, 0); x.restore();
}
function paintNum(x, W, H, label, pn) {
  x.save(); x.font = `${Math.round(W * 0.024)}px ${FONTS}`; x.fillStyle = "#374151"; x.textBaseline = "middle"; const al = pn.al || "center"; x.textAlign = al;
  x.fillText(label, al === "left" ? W * 0.07 : al === "right" ? W * 0.93 : W / 2, pn.pos === "top" ? H * 0.04 : H * 0.96); x.restore();
}

async function reader(main, id, { setTitle, pick }) {
  const S = store(), blob = await S.blob(`pdf:${id}`);
  if (!blob) { toast("That PDF is no longer on this phone."); go("/docs/pdf", { replace: true }); return; }
  const meta = (await readJson(S, "pdf:index", [])).find((x) => x.id === id) || { name: "document.pdf" };
  setTitle(meta.name);
  const buf = new Uint8Array(await blob.arrayBuffer());
  const lib = await pdfjs();
  let pdf;
  try { pdf = await lib.getDocument({ data: buf.slice(), useSystemFonts: true, isEvalSupported: false }).promise; }
  catch (e) { toast(/password/i.test(e?.message || "") ? "This PDF is locked with a password." : "This PDF couldn't be opened."); go("/docs/pdf", { replace: true }); return; }

  // saved edits: { order: [{ i, rot }], ann: { [i]: [ ... ] } }
  const saved = await readJson(S, `pdfa:${id}`, null);
  const st = { order: saved?.order || Array.from({ length: pdf.numPages }, (_, i) => ({ i, rot: 0 })), ann: saved?.ann || {}, deco: saved?.deco || {} };
  let zoom = 1, night = false, mode = "read", tool = "hl", colour = "#facc15", penW = 3, dirty = false, stampText = "";
  const undo = [];
  const persist = () => { dirty = true; clearTimeout(persist.t); persist.t = setTimeout(() => putJson(S, `pdfa:${id}`, st).catch(() => {}), 500); };

  /* ---- layout ---- */
  const pageInfo = h("small", { class: "pr-pg" });
  const scroller = h("div", { class: "pr-scroll" });
  const pagesBox = h("div", { class: "pr-pages" });
  scroller.append(pagesBox);
  const searchIn = h("input", { class: "input", type: "search", placeholder: "Search in this PDF", enterkeyhint: "search" });
  const searchCount = h("small", { class: "pr-scount" });
  const searchBar = h("div", { class: "pr-search", hidden: true }, searchIn, searchCount,
    h("button", { class: "icon-btn", type: "button", "aria-label": "Previous match", onclick: () => jumpHit(-1) }, icon("back")),
    h("button", { class: "icon-btn", type: "button", "aria-label": "Next match", onclick: () => jumpHit(1) }, icon("next")),
    h("button", { class: "icon-btn", type: "button", "aria-label": "Close search", onclick: () => { searchBar.hidden = true; hits = []; drawAllMarks(); } }, icon("close")));
  const saveBtn = h("button", { class: "btn small", type: "button", onclick: () => saveMenu() }, icon("download"), h("span", null, "Save"));
  const head = h("header", { class: "pr-head" },
    h("a", { class: "icon-btn", href: "/docs/pdf", "data-link": "", "aria-label": "Back" }, icon("back")),
    h("div", { class: "grow pr-tt" }, h("b", null, meta.name.replace(/\.pdf$/i, "")), pageInfo),
    h("button", { class: "icon-btn ai", type: "button", "aria-label": "Ask Simrah", onclick: () => askSimrah() }, icon("sparkle")),
    h("button", { class: "icon-btn", type: "button", "aria-label": "Search", onclick: () => { searchBar.hidden = false; searchIn.focus(); } }, icon("search")),
    saveBtn);
  const bar = h("div", { class: "pr-bar" });
  const root = h("div", { class: "pr" }, head, searchBar, scroller, bar);
  main.className = "main pr-main"; main.replaceChildren(root);

  /* ---- pages: drawn when they come into view ---- */
  const views = [];
  const baseSize = async (n) => { const p = await pdf.getPage(n + 1); const v = p.getViewport({ scale: 1, rotation: p.rotate }); return { w: v.width, h: v.height, rot0: p.rotate }; };
  const sizes = [];
  for (let n = 0; n < pdf.numPages; n++) sizes.push(await baseSize(n));
  const dims = (o) => { const s = sizes[o.i], r = (s.rot0 + o.rot) % 180 !== s.rot0 % 180; return r ? { w: s.h, h: s.w } : { w: s.w, h: s.h }; };
  const build = () => {
    views.length = 0; pagesBox.replaceChildren();
    st.order.forEach((o, k) => {
      const d = dims(o), wrap = h("div", { class: "pr-page", "data-k": k });
      wrap.style.setProperty("--ar", `${d.w} / ${d.h}`);
      const cv = h("canvas", { class: "pr-cv" }), ov = h("canvas", { class: "pr-ov" }), num = h("span", { class: "pr-num" }, String(k + 1));
      wrap.append(cv, ov, num); pagesBox.append(wrap);
      const v = { k, o, wrap, cv, ov, drawn: 0, text: null };
      views.push(v); io.observe(wrap); bindDraw(v);
    });
    setZoom(zoom);
  };
  const render = async (v) => {
    const W = Math.round(v.wrap.clientWidth * Math.min(2.5, devicePixelRatio || 1));
    if (!W || v.drawn === W) return; v.drawn = W;
    const p = await pdf.getPage(v.o.i + 1), s = sizes[v.o.i], vp0 = p.getViewport({ scale: 1, rotation: (s.rot0 + v.o.rot) % 360 }), vp = p.getViewport({ scale: W / vp0.width, rotation: (s.rot0 + v.o.rot) % 360 });
    const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
    try { await p.render({ canvasContext: x, viewport: vp }).promise; } catch { v.drawn = 0; return; }
    v.cv.width = c.width; v.cv.height = c.height; v.cv.getContext("2d").drawImage(c, 0, 0);
    v.ov.width = c.width; v.ov.height = c.height; drawMarks(v);
  };
  const release = (v) => { if (!v.drawn) return; v.drawn = 0; v.cv.width = 1; v.cv.height = 1; v.ov.width = 1; v.ov.height = 1; };
  const io = new IntersectionObserver((es) => { for (const e of es) { const v = views.find((x) => x.wrap === e.target); if (!v) continue; if (e.isIntersecting) render(v); else if (Math.abs(e.boundingClientRect.top) > innerHeight * 4) release(v); } }, { root: scroller, rootMargin: "800px 0px" });
  const current = () => { const mid = scroller.scrollTop + scroller.clientHeight / 3; let best = 0; for (const v of views) if (v.wrap.offsetTop <= mid) best = v.k; return best; };
  const drawInfo = () => { pageInfo.textContent = `Page ${current() + 1} of ${views.length}${dirty ? " · edited" : ""}`; };
  scroller.addEventListener("scroll", () => { cancelAnimationFrame(drawInfo.r); drawInfo.r = requestAnimationFrame(drawInfo); }, { passive: true });
  const setZoom = (z) => {
    const keep = scroller.scrollTop / Math.max(1, scroller.scrollHeight);
    zoom = Math.max(1, Math.min(4, z)); pagesBox.style.setProperty("--zoom", String(zoom)); pagesBox.classList.toggle("zoomed", zoom > 1);
    for (const v of views) { v.drawn = 0; }
    requestAnimationFrame(() => { scroller.scrollTop = keep * scroller.scrollHeight; for (const v of views) { const r = v.wrap.getBoundingClientRect(); if (r.bottom > -800 && r.top < innerHeight + 800) render(v); } drawInfo(); });
  };
  // pinch to zoom (two fingers) in reading mode
  const pts = new Map(); let pinch0 = 0, zoom0 = 1;
  scroller.addEventListener("pointerdown", (e) => { if (mode !== "read") return; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); zoom0 = zoom; } });
  scroller.addEventListener("pointermove", (e) => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2 && pinch0) { const [a, b] = [...pts.values()]; const r = Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch0; pagesBox.style.setProperty("transform", `scale(${Math.max(0.6, Math.min(3, r))})`); pagesBox.style.setProperty("transform-origin", "50% 0"); } });
  const endPinch = (e) => { if (!pts.has(e.pointerId)) return; if (pts.size === 2 && pinch0) { const [a, b] = [...pts.values()]; const r = Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch0; pagesBox.style.removeProperty("transform"); pinch0 = 0; setZoom(zoom0 * r); } pts.delete(e.pointerId); };
  scroller.addEventListener("pointerup", endPinch); scroller.addEventListener("pointercancel", endPinch);
  scroller.addEventListener("wheel", (e) => { if (!e.ctrlKey) return; e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.15 : 0.87)); }, { passive: false });

  /* ---- marks (edits and search hits) ---- */
  let hits = [], hitAt = -1;
  const annOf = (v) => (st.ann[v.o.i] ||= []);
  function drawMarks(v) {
    const c = v.ov, x = c.getContext("2d"), W = c.width, H = c.height; if (W < 2) return;
    x.clearRect(0, 0, W, H);
    for (const a of annOf(v)) paint(x, a, W, H);
    if (st.deco.wm) paintWm(x, W, H, st.deco.wm);
    if (st.deco.pn) paintNum(x, W, H, String(v.k + 1), st.deco.pn);
    for (const [n, hh] of hits.entries()) if (hh.k === v.k) { x.fillStyle = n === hitAt ? "rgba(249,115,22,.45)" : "rgba(250,204,21,.4)"; x.fillRect(hh.x * W, hh.y * H, hh.w * W, hh.h * H); }
  }
  const drawAllMarks = () => views.forEach((v) => v.drawn && drawMarks(v));
  const imgCache = new Map();
  const imgOf = (src) => { if (!imgCache.has(src)) { const im = new Image(); im.onload = drawAllMarks; im.src = src; imgCache.set(src, im); } return imgCache.get(src); };
  function paint(x, a, W, H) {
    x.save();
    if (a.t === "hl") { x.globalAlpha = 0.38; x.fillStyle = a.c; x.fillRect(a.x * W, a.y * H, a.w * W, a.h * H); }
    else if (a.t === "white") { x.fillStyle = "#fff"; x.fillRect(a.x * W, a.y * H, a.w * W, a.h * H); }
    else if (a.t === "box") { x.strokeStyle = a.c; x.lineWidth = Math.max(2, a.lw * W); x.strokeRect(a.x * W, a.y * H, a.w * W, a.h * H); }
    else if (a.t === "pen") { x.strokeStyle = a.c; x.lineWidth = Math.max(1.5, a.lw * W); x.lineCap = "round"; x.lineJoin = "round"; x.beginPath(); a.p.forEach(([u, v], n) => (n ? x.lineTo(u * W, v * H) : x.moveTo(u * W, v * H))); x.stroke(); }
    else if (a.t === "img" || a.t === "text") { const im = imgOf(a.src); if (im.complete && im.naturalWidth) x.drawImage(im, a.x * W, a.y * H, a.w * W, a.w * W * (im.naturalHeight / im.naturalWidth)); }
    else if (a.t === "redact") { x.fillStyle = "#000"; x.fillRect(a.x * W, a.y * H, a.w * W, a.h * H); }
    else if (a.t === "ul" || a.t === "st") { x.strokeStyle = a.c; x.lineWidth = Math.max(2, a.lw * W); const yy = (a.t === "ul" ? a.y + a.h * 0.92 : a.y + a.h * 0.5) * H; x.beginPath(); x.moveTo(a.x * W, yy); x.lineTo((a.x + a.w) * W, yy); x.stroke(); }
    else if (a.t === "ell") { x.strokeStyle = a.c; x.lineWidth = Math.max(2, a.lw * W); x.beginPath(); x.ellipse((a.x + a.w / 2) * W, (a.y + a.h / 2) * H, Math.max(1, a.w * W / 2), Math.max(1, a.h * H / 2), 0, 0, Math.PI * 2); x.stroke(); }
    else if (a.t === "line" || a.t === "arrow") {
      x.strokeStyle = a.c; x.fillStyle = a.c; x.lineWidth = Math.max(2, a.lw * W); x.lineCap = "round"; const X1 = a.x * W, Y1 = a.y * H, X2 = a.x2 * W, Y2 = a.y2 * H;
      x.beginPath(); x.moveTo(X1, Y1); x.lineTo(X2, Y2); x.stroke();
      if (a.t === "arrow") { const ang = Math.atan2(Y2 - Y1, X2 - X1), L = Math.max(14, a.lw * W * 5); x.beginPath(); x.moveTo(X2, Y2); x.lineTo(X2 - L * Math.cos(ang - 0.42), Y2 - L * Math.sin(ang - 0.42)); x.lineTo(X2 - L * Math.cos(ang + 0.42), Y2 - L * Math.sin(ang + 0.42)); x.closePath(); x.fill(); }
    }
    x.restore();
  }
  const posIn = (v, e) => { const r = v.ov.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  const DRAG = ["hl", "white", "box", "ul", "st", "redact", "ell", "line", "arrow"], SNAP = ["hl", "ul", "st", "redact"];
  /** The line of text under a finger (null when there is none). */
  const itemAt = async (v, u, w) => { let best = null, ba = 9; for (const it of await textOf(v)) { if (!it.s.trim()) continue; if (u >= it.x - 0.006 && u <= it.x + it.w + 0.006 && w >= it.y - 0.005 && w <= it.y + it.h + 0.005) { const a = it.w * it.h; if (a < ba) { ba = a; best = it; } } } return best; };
  function bindDraw(v) {
    let cur = null, start = null;
    v.ov.addEventListener("pointerdown", async (e) => {
      if (mode !== "edit") return; e.preventDefault(); try { v.ov.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      const [u, w] = posIn(v, e); start = [u, w];
      if (tool === "pen") { cur = { t: "pen", c: colour, lw: penW / 1000, p: [[u, w]] }; annOf(v).push(cur); }
      else if (tool === "line" || tool === "arrow") { cur = { t: tool, c: colour, lw: 0.004, x: u, y: w, x2: u, y2: w }; annOf(v).push(cur); }
      else if (DRAG.includes(tool)) { cur = { t: tool, c: tool === "redact" ? "#000000" : colour, lw: 0.003, x: u, y: w, w: 0, h: 0 }; annOf(v).push(cur); }
      else if (tool === "text") { const a = await textMark(u, w, dims(v.o).w); if (a) { annOf(v).push(a); undo.push(v.o.i); persist(); drawMarks(v); } }
      else if (tool === "edit") { const it = await itemAt(v, u, w); if (!it) { toast("Tap right on a line of text. Scanned pages have no text to edit."); return; } editItem(v, it); }
      else if (tool === "stamp") { if (!stampText) await pickStamp(); if (stampText) placeStamp(v, stampText, u, w); }
      else if (tool === "sign") { const { signaturePicker } = await import("../views/docs.js"); const src = await signaturePicker(); if (src) { annOf(v).push({ t: "img", src, x: Math.max(0, u - 0.15), y: Math.max(0, w - 0.04), w: 0.3 }); undo.push(v.o.i); persist(); drawMarks(v); toast("Signature placed. Tap Undo to put it somewhere else."); } }
      else if (tool === "erase") { const list = annOf(v), n = list.findLastIndex((a) => hitTest(a, u, w)); if (n >= 0) { list.splice(n, 1); persist(); drawMarks(v); } }
    });
    v.ov.addEventListener("pointermove", (e) => {
      if (!cur || mode !== "edit") return; const [u, w] = posIn(v, e);
      if (cur.t === "pen") cur.p.push([u, w]); else if (cur.t === "line" || cur.t === "arrow") { cur.x2 = u; cur.y2 = w; } else { cur.x = Math.min(u, start[0]); cur.y = Math.min(w, start[1]); cur.w = Math.abs(u - start[0]); cur.h = Math.abs(w - start[1]); }
      drawMarks(v);
    });
    const end = async () => {
      if (!cur) return; const c0 = cur; cur = null; const list = annOf(v), drop = () => { const n = list.indexOf(c0); if (n >= 0) list.splice(n, 1); };
      const line = c0.t === "line" || c0.t === "arrow", tiny = line ? Math.hypot(c0.x2 - c0.x, c0.y2 - c0.y) < 0.02 : c0.t !== "pen" && (c0.w < 0.01 || c0.h < 0.006);
      if (tiny) {
        if (SNAP.includes(c0.t)) { const it = await itemAt(v, start[0], start[1]); if (it) Object.assign(c0, { x: it.x, y: it.y, w: it.w, h: it.h }); else if (c0.t === "hl") Object.assign(c0, { w: 0.25, h: 0.022, x: Math.max(0, start[0] - 0.02), y: Math.max(0, start[1] - 0.011) }); else drop(); }
        else drop();
      }
      if (list.includes(c0)) { undo.push(v.o.i); persist(); }
      drawMarks(v); drawInfo();
    };
    v.ov.addEventListener("pointerup", end); v.ov.addEventListener("pointercancel", end);
  }
  const hitTest = (a, u, w) => {
    if (a.t === "pen") return a.p.some(([x, y]) => Math.hypot(x - u, y - w) < 0.03);
    if (a.t === "line" || a.t === "arrow") { const x0 = Math.min(a.x, a.x2), x1 = Math.max(a.x, a.x2), y0 = Math.min(a.y, a.y2), y1 = Math.max(a.y, a.y2); return u >= x0 - 0.02 && u <= x1 + 0.02 && w >= y0 - 0.02 && w <= y1 + 0.02; }
    return u >= a.x - 0.01 && u <= a.x + (a.w || 0.3) + 0.01 && w >= a.y - 0.01 && w <= a.y + (a.h || 0.06) + 0.01;
  };
  /** Text is drawn as a picture, so any language and font works in every PDF viewer. */
  const textMark = (u, w, pw) => sheet("Add text", (resolve) => {
    const t = h("textarea", { class: "input", rows: 3, placeholder: "Type here (name, date, answer…)" });
    const sz = h("select", { class: "input" }, [["14", "Small"], ["20", "Normal"], ["30", "Large"], ["44", "Huge"]].map(([v, l]) => h("option", { value: v, selected: v === "20" }, l)));
    const bold = h("input", { type: "checkbox" });
    return h("div", { class: "stack" }, t, h("div", { class: "row wrap" }, h("label", { class: "field" }, h("span", null, "Size"), sz), h("label", { class: "check" }, bold, " Bold")),
      h("button", { class: "btn big", type: "button", onclick: () => {
        const text = t.value.trim(); if (!text) return;
        // Small 8pt, Normal 12pt, Large 18pt, Huge 26pt on the page
        const im = textImg(text, Number(sz.value) * 0.6, { bold: bold.checked, colour: colour === "#facc15" ? "#111827" : colour });
        resolve({ t: "text", src: im.src, x: u, y: w, w: Math.max(0.03, Math.min(0.98 - u, im.wpx / 5 / pw)) });
      } }, icon("check"), "Place text"));
  }, { cls: "dc-sheet" });

  /* ---- edit the PDF's own words: cover the old line with white and put the new one on top ---- */
  const applyText = (v, box, text, fs, bold, col) => {
    const { w: pw, h: ph } = dims(v.o), list = annOf(v);
    list.push({ t: "white", x: Math.max(0, box.x - 0.002), y: Math.max(0, box.y - 0.001), w: box.w + 0.004, h: box.h + 0.002 }); undo.push(v.o.i);
    if (text) { const im = textImg(text, fs, { bold, colour: col, baseline: true }); list.push({ t: "text", src: im.src, x: Math.max(0, box.x - 0.8 / pw), y: Math.max(0, box.y - 0.6 / ph), w: Math.min(1 - box.x, im.wpx / 5 / pw) }); undo.push(v.o.i); }
    persist(); drawMarks(v);
  };
  const editItem = (v, it) => sheet("Edit this text", (close) => {
    const fs0 = Math.max(5, Math.min(72, it.fs || 12)), t = h("textarea", { class: "input", rows: 2, "aria-label": "The text" }); t.value = it.s;
    const sz = h("input", { class: "input", type: "number", min: "5", max: "80", step: "0.5", value: String(Math.round(fs0 * 2) / 2), "aria-label": "Size" }), bold = h("input", { type: "checkbox" });
    return h("div", { class: "stack" }, h("small", { class: "muted" }, "The old words are covered in white and your new words go on top, in the same place. The font may look a little different. Clear the box to remove the line."), t,
      h("div", { class: "row wrap" }, h("label", { class: "field" }, h("span", null, "Size (pt)"), sz), h("label", { class: "check" }, bold, " Bold")),
      h("button", { class: "btn big", type: "button", onclick: () => { close(); applyText(v, it, t.value.replace(/\s+$/, ""), Number(sz.value) || fs0, bold.checked, colour === "#facc15" ? "#111827" : colour); toast("Changed. Undo is in the bar."); } }, icon("check"), "Change it"));
  }, { cls: "dc-sheet" });
  const STAMPS = ["APPROVED", "PAID", "DRAFT", "CONFIDENTIAL", "URGENT", "RECEIVED", "REJECTED", "COMPLETED", "VOID", "COPY", "FINAL", "✓", "✗", "Today's date"];
  const pickStamp = async () => { const r = await sheet("Choose a stamp", (done) => h("div", { class: "pr-stamps" }, STAMPS.map((s) => h("button", { type: "button", class: "chip", onclick: () => done(s === "Today's date" ? new Date().toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : s) }, s))), { cls: "dc-sheet" }); if (r) stampText = r; };
  const placeStamp = (v, text, u, w) => {
    const s = stampImg(text), tick = text === "✓" || text === "✗", { w: pw, h: ph } = dims(v.o), wd = tick ? 0.09 : Math.min(0.5, 0.2 + text.length * 0.018), hh = (wd * pw * s.ratio) / ph;
    annOf(v).push({ t: "img", src: s.src, x: Math.max(0, Math.min(1 - wd, u - wd / 2)), y: Math.max(0, Math.min(1 - hh, w - hh / 2)), w: wd }); undo.push(v.o.i); persist(); drawMarks(v);
  };

  /* ---- search ---- */
  const textOf = async (v) => {
    if (v.text) return v.text;
    const p = await pdf.getPage(v.o.i + 1), s = sizes[v.o.i], vp = p.getViewport({ scale: 1, rotation: (s.rot0 + v.o.rot) % 360 }), tc = await p.getTextContent();
    v.text = tc.items.filter((it) => "str" in it).map((it) => { const [px, py] = vp.convertToViewportPoint(it.transform[4], it.transform[5]), hgt = Math.hypot(it.transform[2], it.transform[3]); return { s: it.str, fs: hgt, x: px / vp.width, y: (py - hgt) / vp.height, w: (it.width || 0) / vp.width, h: (hgt * 1.15) / vp.height }; });
    return v.text;
  };
  const runSearch = async () => {
    const q = searchIn.value.trim().toLowerCase(); hits = []; hitAt = -1; if (q.length < 2) { searchCount.textContent = ""; drawAllMarks(); return; }
    searchCount.textContent = "…";
    for (const v of views) for (const it of await textOf(v)) { const s = it.s.toLowerCase(); let at = s.indexOf(q); while (at >= 0) { const f = it.w / Math.max(1, it.s.length); hits.push({ k: v.k, x: it.x + f * at, y: it.y, w: f * q.length, h: it.h }); at = s.indexOf(q, at + q.length); } }
    searchCount.textContent = hits.length ? `${hits.length} found` : "Not found";
    if (hits.length) jumpHit(1); else drawAllMarks();
  };
  let sT; searchIn.addEventListener("input", () => { clearTimeout(sT); sT = setTimeout(runSearch, 350); });
  searchIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); jumpHit(1); } });
  function jumpHit(d) { if (!hits.length) return; hitAt = (hitAt + d + hits.length) % hits.length; const hh = hits[hitAt], v = views[hh.k]; searchCount.textContent = `${hitAt + 1} of ${hits.length}`; scroller.scrollTo({ top: v.wrap.offsetTop + hh.y * v.wrap.clientHeight - scroller.clientHeight / 3, behavior: "smooth" }); drawAllMarks(); }

  /* ---- bottom bar ---- */
  const goTo = (k) => scroller.scrollTo({ top: views[k]?.wrap.offsetTop - 8, behavior: "smooth" });
  const btn = (ic, label, fn, on = false, cls = "") => h("button", { type: "button", class: `pr-b${on ? " on" : ""} ${cls}`, "aria-label": label, "aria-pressed": on ? "true" : null, onclick: fn }, icon(ic), h("span", null, label));
  const TOOLS = [["edit", "textStyle", "Edit text"], ["hl", "highlighter", "Highlight"], ["ul", "textStyle", "Underline"], ["st", "eraser", "Strike"], ["pen", "pencil", "Pen"], ["text", "textStyle", "Add text"], ["stamp", "check", "Stamp"], ["sign", "pencil", "Sign"], ["box", "layers", "Box"], ["ell", "layers", "Oval"], ["line", "send", "Line"], ["arrow", "send", "Arrow"], ["redact", "eye", "Redact"], ["white", "eraser", "White-out"], ["erase", "trash", "Remove"]];
  const COLOURS = ["#facc15", "#22c55e", "#38bdf8", "#f472b6", "#ef4444", "#111827", "#1d4ed8"];
  function drawBar() {
    root.classList.toggle("editing", mode === "edit");
    if (mode === "read") bar.replaceChildren(h("div", { class: "pr-row" },
      btn("layers", "Pages", pagesSheet), btn("search", "Find", () => { searchBar.hidden = false; searchIn.focus(); }),
      btn("minus", "Smaller", () => setZoom(zoom / 1.25)), btn("plus", "Bigger", () => setZoom(zoom * 1.25)),
      btn("moon", night ? "Day" : "Night", () => { night = !night; root.classList.toggle("night", night); drawBar(); }, night),
      btn("pencil", "Edit", () => { mode = "edit"; drawBar(); }, false, "pr-edit"), btn("more", "More", moreSheet)));
    else bar.replaceChildren(
      h("div", { class: "pr-row pr-tools", role: "toolbar", "aria-label": "Edit tools" }, ...TOOLS.map(([t, ic, l]) => btn(ic, l, async () => { tool = t; if (["pen", "text", "box", "ul", "st", "ell", "line", "arrow", "edit"].includes(t) && colour === "#facc15") colour = t === "edit" ? "#111827" : "#1d4ed8"; else if (t === "hl" && ["#111827", "#1d4ed8", "#ef4444"].includes(colour)) colour = "#facc15"; drawBar(); if (t === "stamp") { await pickStamp(); } if (t === "edit") toast("Tap a line of text to change it."); }, tool === t))),
      h("div", { class: "pr-row pr-sub" },
        h("div", { class: "pr-cols" }, COLOURS.map((c) => { const b = h("button", { type: "button", class: `pr-c${c === colour ? " on" : ""}`, "aria-label": `Colour ${c}`, onclick: () => { colour = c; drawBar(); } }); b.style.setProperty("--c", c); return b; })),
        tool === "pen" ? h("select", { class: "pr-w", "aria-label": "Pen width", onchange: (e) => { penW = Number(e.target.value); } }, [["2", "Fine"], ["3", "Medium"], ["6", "Thick"]].map(([v, l]) => h("option", { value: v, selected: Number(v) === penW }, l))) : null,
        h("button", { class: "pr-b", type: "button", "aria-label": "Undo", onclick: () => { const i = undo.pop(); if (i === undefined) return toast("Nothing to undo."); st.ann[i]?.pop(); persist(); drawAllMarks(); } }, icon("refresh"), h("span", null, "Undo")),
        h("button", { class: "pr-b pr-done", type: "button", onclick: () => { mode = "read"; drawBar(); } }, icon("check"), h("span", null, "Done"))));
  }

  /* ---- pages: thumbnails, go to, rotate, delete, move ---- */
  function pagesSheet() {
    sheet(`Pages (${views.length})`, (close) => {
      const grid = h("div", { class: "pr-thumbs" });
      const drawThumbs = () => grid.replaceChildren(...st.order.map((o, k) => {
        const cv = h("canvas", { class: "pr-th" }); (async () => { const p = await pdf.getPage(o.i + 1), s = sizes[o.i], vp0 = p.getViewport({ scale: 1, rotation: (s.rot0 + o.rot) % 360 }), vp = p.getViewport({ scale: 150 / vp0.width, rotation: (s.rot0 + o.rot) % 360 }); cv.width = vp.width; cv.height = vp.height; const x = cv.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, cv.width, cv.height); await p.render({ canvasContext: x, viewport: vp }).promise.catch(() => {}); })();
        const act = (ic, l, fn) => h("button", { type: "button", class: "icon-btn", "aria-label": l, title: l, onclick: (e) => { e.stopPropagation(); fn(); } }, icon(ic));
        return h("div", { class: "pr-tcell" }, h("button", { type: "button", class: "pr-tgo", onclick: () => { close(); goTo(k); } }, cv, h("b", null, String(k + 1))),
          h("div", { class: "pr-tact" }, act("refresh", "Rotate", () => { o.rot = (o.rot + 90) % 360; persist(); drawThumbs(); build(); }), act("back", "Move earlier", () => { if (!k) return; [st.order[k - 1], st.order[k]] = [st.order[k], st.order[k - 1]]; persist(); drawThumbs(); build(); }),
            act("trash", "Delete page", async () => { if (st.order.length === 1) return toast("A PDF needs at least one page."); if (!(await confirmDialog("Delete this page?", "It's left out when you save. The original file isn't changed.", "Delete", true))) return; st.order.splice(k, 1); persist(); drawThumbs(); build(); })));
      }));
      drawThumbs();
      const jump = h("input", { class: "input", type: "number", min: 1, max: views.length, placeholder: "Go to page" });
      jump.addEventListener("change", () => { const k = Number(jump.value) - 1; if (k >= 0 && k < views.length) { close(); goTo(k); } });
      return h("div", { class: "stack" }, jump, grid);
    }, { cls: "dc-sheet pr-sheet" });
  }
  async function allText() { const out = []; for (const v of views) out.push((await textOf(v)).map((t) => t.s).join(" ")); return out.join("\n\n"); }
  function moreSheet() {
    sheet("More", (close) => h("div", { class: "dc-menu" }, [
      ["sparkle", "Summary and key details", "Read on your phone, no AI", async () => { const t = await allText(); if (t.replace(/\s/g, "").length < 40) return toast("This PDF has no text (it's a scan). Open it in Simrah Docs and choose Read the text."); const B = await import("../chat/brain.js"); const { mdEl } = await import("../ui.js"); sheet("Summary", () => h("div", { class: "pr-sum" }, mdEl(B.report(t, meta.name).replace(/\n+_Read on your phone[\s\S]*$/, "\n\n_Read on your phone, no AI used._"))), { cls: "dc-sheet" }); }],
      ["chat", "Ask Simrah about it", "Opens Simrah Chat with this PDF", async () => { sessionStorage.setItem("simrah.chat.attach", id); go("/chat?attach=pdf"); }],
      ["copy", "Copy this page's text", "", async () => { const t = (await textOf(views[current()])).map((x) => x.s).join(" "); await navigator.clipboard?.writeText(t); toast(t ? "Copied." : "No text on this page."); }],
      ["speaker", "Read this page aloud", "", async () => { const t = (await textOf(views[current()])).map((x) => x.s).join(" "); if (t) speak(t); else toast("No text on this page."); }],
      ["scan", "Open in Simrah Docs", "Scan tools, Word, compress, watermark", async () => { const { importFile } = await import("./engine.js"); const doc = { id: `d_${Date.now().toString(36)}`, title: meta.name.replace(/\.pdf$/i, ""), mode: "document", kind: "", created: Date.now(), text: "", pages: [], pdfKeys: [] }; toast("Opening…"); await importFile(S, new File([blob], meta.name, { type: "application/pdf" }), doc); await S.put(doc); go(`/docs/${doc.id}`); }],
      ["sparkle", "Watermark…", "Text across every page", async () => { const r = await promptText("Watermark", "Text, e.g. DRAFT or CONFIDENTIAL", st.deco.wm || "", "Add it", st.deco.wm ? "Remove" : ""); if (r === null) return; st.deco.wm = r.toUpperCase().slice(0, 30); persist(); drawAllMarks(); }],
      ["file", "Page numbers", st.deco.pn ? "On · tap to turn off" : "Add 1, 2, 3… to every page", async () => { st.deco.pn = st.deco.pn ? null : { pos: "bottom", al: "center" }; persist(); drawAllMarks(); toast(st.deco.pn ? "Page numbers added." : "Page numbers removed."); }],
      ["plus", "Add a blank page", "After this page", async () => { const at = current() + 1; await derive("", async (d) => { const ref = d.getPage(at - 1), { width, height } = ref.getSize(); d.insertPage(at, [width, height]); }); }],
      ["layers", "Add another PDF", "Joins it at the end", () => mergeFile()],
      ["scan", "Keep only some pages…", "Makes a new PDF from the pages you choose", async () => { const r = await promptText("Which pages?", "e.g. 1-3, 5", "", "Make the PDF"); if (!r) return; const sp = (await import("./pdfbrain.js")).pageSpec(`pages ${r}`, views.length, current() + 1); if (!sp) return toast("Type pages like 2-4 or 1, 3, 5."); await extractPages(sp.pages); }],
      ["lock", "Safe copy (flattened)", "Pages become pictures, so blacked-out text can't be recovered", () => flattenCopy()],
      ["refresh", "Undo all my edits", "Back to the original file", async () => { if (!(await confirmDialog("Remove all edits?", "Highlights, notes, signatures and page changes are removed.", "Remove", true))) return; st.ann = {}; st.deco = {}; st.order = Array.from({ length: pdf.numPages }, (_, i) => ({ i, rot: 0 })); undo.length = 0; persist(); build(); }],
    ].map(([ic, l, sub, fn]) => h("button", { class: "row-link", type: "button", onclick: async () => { close(); try { await fn(); } catch (e) { toast(e.message); } } }, icon(ic), h("span", { class: "grow" }, h("b", null, l), sub ? h("small", null, sub) : null)))), { cls: "dc-sheet" });
  }

  /* ---- v2.40 page tools that make a new PDF (the original is never changed) ---- */
  const promptText = (title, hint, value, ok, removeLabel = "") => sheet(title, (done) => {
    const i = h("input", { class: "input", value, placeholder: hint, "aria-label": title }); setTimeout(() => i.focus(), 60);
    return h("form", { class: "stack", onsubmit: (e) => { e.preventDefault(); const v = i.value.trim(); if (v) done(v); } }, i, h("div", { class: "row wrap" }, h("button", { class: "btn", type: "submit" }, icon("check"), ok), removeLabel ? h("button", { class: "chip", type: "button", onclick: () => done("") }, removeLabel) : null));
  }, { cls: "dc-sheet" }).then((v) => (v === undefined ? null : v));
  const baseName = () => safe(meta.name.replace(/\.pdf$/i, "").replace(/( \((edited|merged|safe copy|pages [^)]*)\))+$/, ""));
  const derive = async (suffix, fn) => {
    toast("Working on it…");
    const b = await build_pdf(), { PDFDocument } = await import("/vendor/business/pdf-lib.js"), d = await PDFDocument.load(await b.arrayBuffer());
    await fn(d, PDFDocument);
    const out = new Blob([await d.save()], { type: "application/pdf" }), nid = await keepPdf(new File([out], `${baseName()}${suffix || " (edited)"}.pdf`, { type: "application/pdf" }));
    toast("Done. Opening the new copy."); go(`/docs/pdf?f=${nid}`, { replace: true });
  };
  const mergeFile = async () => {
    const f = pick ? await pick("application/pdf,.pdf") : null; if (!f?.[0]) return;
    const bytes = await f[0].arrayBuffer();
    await derive(" (merged)", async (d, P) => { const o = await P.load(bytes, { ignoreEncryption: true }); (await d.copyPages(o, o.getPageIndices())).forEach((p) => d.addPage(p)); });
  };
  const extractPages = (pages) => derive(` (pages ${pages.length > 3 ? `${pages[0]}-${pages[pages.length - 1]}` : pages.join(",")})`, async (d) => { for (let i = d.getPageCount() - 1; i >= 0; i--) if (!pages.includes(i + 1)) d.removePage(i); });
  const flattenCopy = async () => {
    toast("Making a safe copy…");
    const { PDFDocument } = await import("/vendor/business/pdf-lib.js"), out = await PDFDocument.create();
    for (const [k, o] of st.order.entries()) {
      const p = await pdf.getPage(o.i + 1), s = sizes[o.i], rot = (s.rot0 + o.rot) % 360, vp0 = p.getViewport({ scale: 1, rotation: rot }), vp = p.getViewport({ scale: 1500 / vp0.width, rotation: rot });
      const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height); const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
      await p.render({ canvasContext: x, viewport: vp }).promise;
      for (const a of st.ann[o.i] || []) { if (a.src) { const im = imgOf(a.src); if (!im.complete) await new Promise((r) => { im.addEventListener("load", r); im.addEventListener("error", r); }); } paint(x, a, c.width, c.height); }
      if (st.deco.wm) paintWm(x, c.width, c.height, st.deco.wm); if (st.deco.pn) paintNum(x, c.width, c.height, String(k + 1), st.deco.pn);
      const jpg = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.88)), im = await out.embedJpg(await jpg.arrayBuffer()), pg = out.addPage([vp0.width, vp0.height]);
      pg.drawImage(im, { x: 0, y: 0, width: vp0.width, height: vp0.height });
    }
    out.setProducer("Simrah PDF");
    const nid = await keepPdf(new File([await out.save()], `${baseName()} (safe copy).pdf`, { type: "application/pdf" })); toast("Safe copy ready."); go(`/docs/pdf?f=${nid}`, { replace: true });
  };
  /** Where a word or phrase sits on every page. */
  const findBoxes = async (q) => {
    const needle = q.toLowerCase(), out = [];
    for (const v of views) for (const it of await textOf(v)) { const s = it.s.toLowerCase(); let at = s.indexOf(needle); while (at >= 0) { const f = it.w / Math.max(1, it.s.length); out.push({ v, it, x: it.x + f * at, y: it.y, w: f * needle.length, h: it.h }); at = s.indexOf(needle, at + needle.length); } }
    return out;
  };
  const showSummary = async () => { const t = await allText(); if (t.replace(/\s/g, "").length < 40) return toast("This PDF has no text (it's a scan). Open it in Simrah Docs and choose Read the text."); const B = await import("../chat/brain.js"), { mdEl } = await import("../ui.js"); sheet("Summary", () => h("div", { class: "pr-sum" }, mdEl(B.report(t, meta.name).replace(/\n+_Read on your phone[\s\S]*$/, "\n\n_Read on your phone, no AI used._"))), { cls: "dc-sheet" }); };

  /* ---- v2.40 Ask Simrah: her own engine does the everyday jobs; only questions beyond her go to the AI ---- */
  const act = async (a) => {
    const say = (s, wrote = true, extra = {}) => ({ say: s || a.say || "Done.", wrote, ...extra });
    switch (a.do) {
      case "say": return say(a.say, false);
      case "watermark": st.deco.wm = a.off ? "" : a.text; persist(); drawAllMarks(); return say();
      case "numbers": st.deco.pn = a.off ? null : { pos: a.pos, al: a.al }; persist(); drawAllMarks(); return say();
      case "rotate": for (const p of a.pages) { const o = st.order[p - 1]; if (o) o.rot = (o.rot + a.deg) % 360; } persist(); build(); return say();
      case "delete": st.order = st.order.filter((_, i) => !a.pages.includes(i + 1)); persist(); build(); return say();
      case "extract": setTimeout(() => extractPages(a.pages).catch((e) => toast(e.message)), 300); return say(a.say, false, { close: true });
      case "merge": setTimeout(() => mergeFile().catch((e) => toast(e.message)), 300); return say(a.say, false, { close: true });
      case "blank": setTimeout(() => derive("", async (d) => { const ref = d.getPage(Math.min(d.getPageCount(), a.after) - 1), { width, height } = ref.getSize(); d.insertPage(a.after, [width, height]); }).catch((e) => toast(e.message)), 300); return say(a.say, false, { close: true });
      case "flatten": setTimeout(() => flattenCopy().catch((e) => toast(e.message)), 300); return say(a.say, false, { close: true });
      case "mark": {
        const boxes = await findBoxes(a.find); if (!boxes.length) return say(`I couldn't find “${a.find}” in this PDF. Scanned pages have no text I can search.`, false);
        const col = a.kind === "redact" ? "#000000" : a.colour || (a.kind === "hl" ? "#facc15" : "#ef4444");
        for (const b of boxes) { annOf(b.v).push({ t: a.kind, c: col, lw: 0.003, x: b.x, y: b.y, w: b.w, h: b.h }); undo.push(b.v.o.i); }
        persist(); drawAllMarks(); return say(`${a.say.replace(/everywhere it appears\.$/, "")}${boxes.length} time${boxes.length === 1 ? "" : "s"}.${a.kind === "redact" ? " Use “Safe copy” when you save so the words can't be recovered." : ""}`);
      }
      case "replace": {
        const boxes = await findBoxes(a.find); if (!boxes.length) return say(`I couldn't find “${a.find}” in this PDF.`, false);
        for (const b of boxes) applyText(b.v, b, a.to, b.it.fs || 12, false, "#111827");
        return say(`Changed “${a.find}” to “${a.to}” in ${boxes.length} place${boxes.length === 1 ? "" : "s"}. The font may look a little different.`);
      }
      case "stamp": for (const p of a.pages) { const v = views[p - 1]; if (v) placeStamp(v, a.text, 0.74, 0.07); } return say();
      case "sign": mode = "edit"; tool = "sign"; drawBar(); return say(a.say, false, { close: true });
      case "night": night = !night; root.classList.toggle("night", night); drawBar(); return say(a.say, false);
      case "goto": goTo(a.page - 1); return say(a.say, false, { close: true });
      case "find": searchBar.hidden = false; searchIn.value = a.q; runSearch(); return say(a.say, false, { close: true });
      case "summary": setTimeout(() => showSummary().catch((e) => toast(e.message)), 300); return say("Here's a summary, made on your phone.", false, { close: true });
      case "aloud": { const t = (await textOf(views[current()])).map((x) => x.s).join(" "); if (!t.trim()) return say("There's no text on this page to read.", false); speak(t); return say("Reading this page aloud.", false); }
      case "copy": { const t = (await textOf(views[current()])).map((x) => x.s).join(" "); await navigator.clipboard?.writeText(t); return say(t ? "Copied this page's text." : "No text on this page.", false); }
      case "save": setTimeout(saveMenu, 300); return say("Choose how to save it.", false, { close: true });
      case "undo": { const i = undo.pop(); if (i === undefined) return say("Nothing to undo.", false); st.ann[i]?.pop(); persist(); drawAllMarks(); return say("Undone.", false); }
      case "zoom": setZoom(zoom * a.by); return say(a.say, false);
      default: return null;
    }
  };
  /** A request to write on the page (more than "sign it", which opens the Sign tool to tap where it goes). */
  const writeAsk = (text) => { const d = docEditAsk(text, [{ kind: "pdf" }]); return !!d && (!/^\s*(please\s+)?(sign|add (my )?signature)( (it|this|here|the (pdf|document|page)))?\s*\.?\s*$/i.test(text)); };
  async function writeOnPage(text) {
    if (navigator.onLine === false) return { say: "Writing on the page needs a connection, because I have to look at it first. You can still use **Add text** and **Sign** in the edit tools.", wrote: false };
    if (state.config?.features?.docs === false) return null;
    const v = views[current()]; if (!v) return null;
    try {
      const p = await pdf.getPage(v.o.i + 1), s0 = sizes[v.o.i], v1 = p.getViewport({ scale: 1, rotation: (s0.rot0 + v.o.rot) % 360 }), k = 1600 / Math.max(v1.width, v1.height), vp = p.getViewport({ scale: k, rotation: (s0.rot0 + v.o.rot) % 360 });
      const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height); const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
      await p.render({ canvasContext: x, viewport: vp }).promise;
      for (const a of annOf(v)) paint(x, a, c.width, c.height); // what you've already added counts as part of the page
      const { editPicture } = await import("./docedit.js");
      const r = await editPicture({ instruction: text, picture: c });
      if (!r.placed.length) return { say: r.question || "Tell me a little more about where that goes.", wrote: false };
      for (const pc of r.placed) { annOf(v).push({ t: "img", src: pc.c.toDataURL("image/png"), x: pc.x, y: pc.y, w: pc.w }); undo.push(v.o.i); }
      persist(); drawMarks(v); mode = "edit"; drawBar();
      return { say: `${r.say || "Done."} Check it on the page: tap **Undo** to take the last item off, or move things with the edit tools before you save.` };
    } catch (e) { return { say: e?.message || "I couldn't do that just now. Try again.", wrote: false }; }
  }
  const askSimrah = () => openAssistant({
    title: "Ask Simrah", hint: "e.g. add a DRAFT watermark", first: "Tell me what to do with this PDF: **write on it (\"add my name and signature as no. 4 in handwriting\", \"tick Yes\", \"date it at the bottom\"), watermark, page numbers, rotate or delete pages, highlight or black out a word, replace a word, stamp, merge, extract pages**. I do these on your phone for free. Ask me what it says and I'll look it up.",
    chips: [["Add my name & signature", "add my name and signature on the next free line, in handwriting"], ["DRAFT watermark", "put a DRAFT watermark"], ["Page numbers", "add page numbers"], ["Rotate this page", "rotate this page"], ["Delete this page", "delete this page"], ["Stamp APPROVED", "stamp APPROVED on the first page"], ["Highlight a word", "highlight "], ["Black out a word", "redact "], ["Replace a word", "replace \"old\" with \"new\""], ["Extract pages", "extract pages 1-2"], ["Add blank page", "add a blank page"], ["Add another PDF", "merge another pdf"], ["Summary", "summary"], ["What is the total?", "what is the total?"], ["Safe copy", "make a flattened copy"]],
    snapshot: () => JSON.stringify({ order: st.order, ann: st.ann, deco: st.deco }),
    restore: (s) => { const o = JSON.parse(s); st.order = o.order; st.ann = o.ann; st.deco = o.deco || {}; persist(); build(); },
    local: async (text) => {
      // v2.61 "add my name and signature as no. 4", "tick Yes", "date it at the bottom": Simrah looks at the page and writes it in
      if (writeAsk(text)) { const r = await writeOnPage(text); if (r) return r; }
      const a = pdfCommand(text, { pages: st.order.length, cur: current() + 1 }); if (a) { const r = await act(a); if (r) return r; }
      const t = await allText(); if (t.replace(/\s/g, "").length < 40) return /\?|what|who|when|where|how|which/i.test(text) ? { say: "This PDF is a scan, so there's no text for me to read. Open it in Simrah Docs and choose **Read the text** first.", wrote: false } : null;
      const B = await import("../chat/brain.js"), r = B.answer(t, text); return r ? { say: r, wrote: false } : null;
    },
    ai: state.config?.features?.docs === false ? null : async (q) => {
      const B = await import("../chat/brain.js"); const parts = []; for (const v of views) parts.push(`[Page ${v.k + 1}]\n${(await textOf(v)).map((x) => x.s).join(" ")}`);
      const r = await api.post("/api/docs/ai", { task: "ask", question: q, text: B.relevant(parts.join("\n\n"), q, 12000), lang: "English" });
      return { say: `${r.answer || "I couldn't find that in this PDF."}${Array.isArray(r.pages) && r.pages.length ? `\n\n_Page ${r.pages.join(", ")}_` : ""}` };
    },
  });

  /* ---- save: the original PDF, plus your edits, written with pdf-lib ---- */
  async function build_pdf() {
    const { PDFDocument, rgb, degrees, StandardFonts } = await import("/vendor/business/pdf-lib.js");
    const src = await PDFDocument.load(buf, { ignoreEncryption: true }), out = await PDFDocument.create();
    const hex = (c) => { const n = parseInt(String(c).slice(1), 16); return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
    const embedded = new Map();
    const wmCache = new Map(), numFont = st.deco.pn ? await out.embedFont(StandardFonts.Helvetica) : null;
    for (const [k, o] of st.order.entries()) {
      const [pg] = await out.copyPages(src, [o.i]); out.addPage(pg);
      const R = ((pg.getRotation().angle || 0) + o.rot) % 360; pg.setRotation(degrees(R));
      const { width: W, height: H } = pg.getSize();
      // display (u, v) on the rotated page → the page's own unrotated (u0, v0), y down
      const back = ([u, v]) => (R === 90 ? [v, 1 - u] : R === 180 ? [1 - u, 1 - v] : R === 270 ? [1 - v, u] : [u, v]);
      const P = (u, v) => { const [a, b] = back([u, v]); return [a * W, H - b * H]; };
      const rect = (a) => { const c1 = P(a.x, a.y), c2 = P(a.x + a.w, a.y + a.h); return { x: Math.min(c1[0], c2[0]), y: Math.min(c1[1], c2[1]), width: Math.abs(c2[0] - c1[0]), height: Math.abs(c2[1] - c1[1]) }; };
      const dispW = R % 180 ? H : W, dispH = R % 180 ? W : H, list = [...(st.ann[o.i] || [])];
      if (st.deco.wm) { const key = (dispH / dispW).toFixed(3); if (!wmCache.has(key)) { const c = document.createElement("canvas"); c.width = 1000; c.height = Math.round(1000 * dispH / dispW); paintWm(c.getContext("2d"), c.width, c.height, st.deco.wm); wmCache.set(key, c.toDataURL("image/png")); } list.push({ t: "img", src: wmCache.get(key), x: 0, y: 0, w: 1 }); }
      if (numFont) {
        const size = dispW * 0.024, label = String(k + 1), tw = numFont.widthOfTextAtSize(label, size), al = st.deco.pn.al || "center", u = al === "left" ? 0.07 : al === "right" ? 0.93 : 0.5, sh = al === "left" ? 0 : al === "right" ? -tw : -tw / 2;
        const [cx, cy] = P(u, st.deco.pn.pos === "top" ? 0.04 : 0.96), rr = (R * Math.PI) / 180, ox = cx + sh * Math.cos(rr) + size * 0.35 * Math.sin(rr), oy = cy + sh * Math.sin(rr) - size * 0.35 * Math.cos(rr);
        pg.drawText(label, { x: ox, y: oy, size, font: numFont, color: rgb(0.22, 0.25, 0.32), rotate: degrees(R) });
      }
      for (const a of list) {
        if (a.t === "redact") pg.drawRectangle({ ...rect(a), color: rgb(0, 0, 0) });
        else if (a.t === "ul" || a.t === "st") { const yy = a.t === "ul" ? a.y + a.h * 0.92 : a.y + a.h * 0.5, [x1, y1] = P(a.x, yy), [x2, y2] = P(a.x + a.w, yy); pg.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: Math.max(0.8, a.lw * dispW), color: hex(a.c) }); }
        else if (a.t === "ell") { const rc = rect(a); pg.drawEllipse({ x: rc.x + rc.width / 2, y: rc.y + rc.height / 2, xScale: Math.max(1, rc.width / 2), yScale: Math.max(1, rc.height / 2), borderColor: hex(a.c), borderWidth: Math.max(1, a.lw * dispW) }); }
        else if (a.t === "line" || a.t === "arrow") {
          const [x1, y1] = P(a.x, a.y), [x2, y2] = P(a.x2, a.y2), th = Math.max(1, a.lw * dispW); pg.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: th, color: hex(a.c), lineCap: 1 });
          if (a.t === "arrow") { const ang = Math.atan2(y2 - y1, x2 - x1), L = Math.max(8, th * 5); for (const s of [-0.42, 0.42]) pg.drawLine({ start: { x: x2, y: y2 }, end: { x: x2 - L * Math.cos(ang + s), y: y2 - L * Math.sin(ang + s) }, thickness: th, color: hex(a.c), lineCap: 1 }); }
        }
        else if (a.t === "hl") pg.drawRectangle({ ...rect(a), color: hex(a.c), opacity: 0.38 });
        else if (a.t === "white") pg.drawRectangle({ ...rect(a), color: rgb(1, 1, 1) });
        else if (a.t === "box") pg.drawRectangle({ ...rect(a), borderColor: hex(a.c), borderWidth: Math.max(1, a.lw * dispW) });
        else if (a.t === "pen") for (let n = 1; n < a.p.length; n++) { const [x1, y1] = P(...a.p[n - 1]), [x2, y2] = P(...a.p[n]); pg.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: Math.max(0.8, a.lw * dispW), color: hex(a.c), lineCap: 1 }); }
        else if (a.t === "img" || a.t === "text") {
          if (!embedded.has(a.src)) embedded.set(a.src, await out.embedPng(a.src));
          const im = embedded.get(a.src), wPt = a.w * dispW, hPt = wPt * (im.height / im.width);
          const [x0, y0] = P(a.x, a.y + hPt / (R % 180 ? W : H)); // the picture's bottom-left corner as shown
          pg.drawImage(im, { x: x0, y: y0, width: wPt, height: hPt, rotate: degrees(R) });
        }
      }
    }
    out.setProducer("Simrah PDF"); out.setTitle(meta.name.replace(/\.pdf$/i, ""));
    return new Blob([await out.save()], { type: "application/pdf" });
  }
  function saveMenu() {
    const name = `${safe(meta.name.replace(/\.pdf$/i, "").replace(/( \(edited\))+$/, ""))}${dirty || Object.keys(st.ann).length ? " (edited)" : ""}.pdf`;
    sheet("Save", (close) => h("div", { class: "dc-menu" }, [
      ["download", "Download the PDF", "With your highlights, notes and signatures", async () => { const b = await build_pdf(); const a = h("a", { href: URL.createObjectURL(b), download: name }); document.body.append(a); a.click(); a.remove(); toast("Saved."); }],
      navigator.canShare ? ["share", "Share", "WhatsApp, email…", async () => { const f = new File([await build_pdf()], name, { type: "application/pdf" }); if (navigator.canShare({ files: [f] })) await navigator.share({ files: [f] }).catch(() => {}); else toast("Sharing isn't available here."); }] : null,
      ["file", "Keep the edited copy here", "Adds it to your recent PDFs", async () => { const b = await build_pdf(); const nid = await keepPdf(new File([b], name, { type: "application/pdf" })); toast("Kept. Opening the edited copy."); go(`/docs/pdf?f=${nid}`, { replace: true }); }],
    ].filter(Boolean).map(([ic, l, sub, fn]) => h("button", { class: "row-link", type: "button", onclick: async () => { close(); try { toast("Preparing the PDF…"); await fn(); } catch (e) { toast(e.message || "The PDF couldn't be saved."); } } }, icon(ic), h("span", { class: "grow" }, h("b", null, l), h("small", null, sub))))), { cls: "dc-sheet" });
  }

  drawBar(); build(); drawInfo();
  addEventListener("resize", () => { if (root.isConnected) setZoom(zoom); }, { passive: true });
}
