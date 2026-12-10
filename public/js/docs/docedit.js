// v2.61 Simrah writes on a document for you: "add my name and signature as no. 4 in handwriting", "tick Yes on
// question 2", "date and sign it at the bottom". The phone turns the pages into pictures with a faint measuring grid,
// Simrah's AI looks at them and describes the edits (public/js/docs/editplan.js), the phone writes them in — names
// in real-looking handwriting, your own saved signature — then shows Simrah the result once so she can correct
// anything out of place. Only page pictures are sent; the file itself stays on the phone.
import { api } from "../api.js";
import { state } from "../main.js";
import { INK, handLayout, mapPages, namedPage } from "./editplan.js";
import { numberedAsk, planNumberedLine } from "./localplan.js";

const HAND = "Simrah Hand", PRINT = `"Segoe UI", Roboto, "Noto Sans", Arial, sans-serif`;
const SEND_SIDE = 1200; // the longest side of a page picture sent to the AI
let handReady = null;
/** The handwriting font (Caveat, SIL OFL), from this site so it works offline once downloaded. */
export function loadHand() {
  return (handReady ||= (async () => {
    try { const f = new FontFace(HAND, "url(/fonts/simrah-hand-caveat.woff2)"); await f.load(); document.fonts.add(f); return true; }
    catch { handReady = null; return false; }
  })());
}

const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const isPdf = (f) => f?.type === "application/pdf" || /\.pdf$/i.test(f?.name || "");

/* ---------- pages as pictures ---------- */
async function openTarget(file) {
  if (isPdf(file)) {
    const { pdfjs } = await import("./reader.js"), lib = await pdfjs(), buf = new Uint8Array(await file.arrayBuffer());
    const pdf = await lib.getDocument({ data: buf.slice(0), useSystemFonts: true, isEvalSupported: false }).promise;
    return {
      kind: "pdf", buf, pages: pdf.numPages,
      async page(n, side = SEND_SIDE) {
        const p = await pdf.getPage(n), v1 = p.getViewport({ scale: 1 }), k = side / Math.max(v1.width, v1.height), vp = p.getViewport({ scale: k });
        const c = canvas(vp.width, vp.height), x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
        await p.render({ canvasContext: x, viewport: vp }).promise; return c;
      },
    };
  }
  const { decode, toCanvas } = await import("./imaging.js"), full = toCanvas(await decode(file), 4000);
  return { kind: "image", full, pages: 1, async page(_n, side = SEND_SIDE) { return toCanvas(full, side); } };
}

/** The page with a faint grid every 5%, labelled 0–100, so the AI can say exactly where things go. */
export function withGrid(src) {
  const c = canvas(src.width, src.height), x = c.getContext("2d"), W = c.width, H = c.height;
  x.drawImage(src, 0, 0);
  x.lineWidth = 1; x.font = `${Math.max(10, Math.round(Math.min(W, H) * 0.012))}px sans-serif`; x.fillStyle = "rgba(220,38,38,.75)";
  for (let i = 1; i < 20; i++) {
    const major = i % 2 === 0; x.strokeStyle = major ? "rgba(220,38,38,.22)" : "rgba(220,38,38,.1)";
    const gx = (W * i) / 20, gy = (H * i) / 20;
    x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, H); x.moveTo(0, gy); x.lineTo(W, gy); x.stroke();
    if (major) { x.textBaseline = "top"; x.fillText(String(i * 5), gx + 2, 2); x.textBaseline = "middle"; x.fillText(String(i * 5), 2, gy); }
  }
  return c;
}
const jpeg = (c) => c.toDataURL("image/jpeg", 0.8);

/* ---------- each edit as a transparent picture, and the box it fills on the page ---------- */
/** Text in handwriting or print. h = height of a capital letter as a fraction of the page height. */
function textPicture(op, pageW, pageH) {
  const capPx = 110, hand = op.style !== "print", fs = capPx / (hand ? 0.6 : 0.72), pad = Math.round(fs * 0.25);
  const font = `${op.bold ? 700 : 400} ${fs}px ${hand ? `"${HAND}", cursive` : PRINT}`;
  const probe = canvas(10, 10).getContext("2d"); probe.font = font;
  const lay = hand ? handLayout(op.text, (ch) => probe.measureText(ch).width, fs) : { glyphs: null, width: probe.measureText(op.text).width };
  const c = canvas(lay.width + pad * 2, pad * 2 + capPx + fs * 0.42), x = c.getContext("2d"), base = pad + capPx;
  x.font = font; x.fillStyle = op.colour || (hand ? INK.hand : INK.print); x.textBaseline = "alphabetic";
  if (lay.glyphs) for (const g of lay.glyphs) { x.save(); x.translate(pad + g.x, base + g.dy); x.rotate(g.rot); x.fillText(g.ch, 0, 0); x.restore(); }
  else x.fillText(op.text, pad, base);
  const k = (op.h * pageH) / capPx; // page pixels per picture pixel
  return { c, x: op.x - (pad * k) / pageW, y: op.y - (pad * k) / pageH, w: (c.width * k) / pageW, h: (c.height * k) / pageH };
}
function markPicture(op, pageW, pageH) {
  const isMark = op.op === "tick" || op.op === "cross", wf = isMark ? (op.h * pageH) / pageW : op.w, hf = op.h;
  const sc = Math.max(1, 400 / Math.max(wf * pageW, hf * pageH, 1)), c = canvas(wf * pageW * sc, hf * pageH * sc), x = c.getContext("2d"), W = c.width, H = c.height;
  x.lineCap = "round"; x.lineJoin = "round"; x.strokeStyle = op.colour; x.fillStyle = op.colour;
  const lw = Math.max(2, Math.min(W, H) * (isMark ? 0.12 : 0.06));
  if (op.op === "tick") { x.lineWidth = lw; x.beginPath(); x.moveTo(W * 0.1, H * 0.55); x.lineTo(W * 0.4, H * 0.88); x.lineTo(W * 0.92, H * 0.08); x.stroke(); }
  else if (op.op === "cross") { x.lineWidth = lw; x.beginPath(); x.moveTo(W * 0.12, H * 0.12); x.lineTo(W * 0.88, H * 0.88); x.moveTo(W * 0.88, H * 0.12); x.lineTo(W * 0.12, H * 0.88); x.stroke(); }
  else if (op.op === "highlight") { x.globalAlpha = 0.38; x.fillRect(0, 0, W, H); }
  else if (op.op === "whiteout") x.fillRect(0, 0, W, H);
  else if (op.op === "box") { x.lineWidth = Math.max(2, Math.min(W, H) * 0.04); x.strokeRect(x.lineWidth / 2, x.lineWidth / 2, W - x.lineWidth, H - x.lineWidth); }
  else if (op.op === "circle") { x.lineWidth = Math.max(2, Math.min(W, H) * 0.05); x.beginPath(); x.ellipse(W / 2, H / 2, W / 2 - x.lineWidth, H / 2 - x.lineWidth, -0.04, 0, Math.PI * 2); x.stroke(); }
  else if (op.op === "strike") { x.lineWidth = Math.max(2, H * 0.12); x.beginPath(); x.moveTo(0, H / 2); x.lineTo(W, H / 2); x.stroke(); }
  return { c, x: op.x, y: op.y, w: wf, h: hf };
}
function stampPicture(op, pageW, pageH) {
  const fs = 90, pad = 24, probe = canvas(10, 10).getContext("2d"); probe.font = `800 ${fs}px ${PRINT}`;
  const c = canvas(probe.measureText(op.text).width + pad * 2 + 20, fs + pad * 2), x = c.getContext("2d");
  x.strokeStyle = x.fillStyle = op.colour; x.globalAlpha = 0.85; x.lineWidth = 10; x.strokeRect(8, 8, c.width - 16, c.height - 16);
  x.font = `800 ${fs}px ${PRINT}`; x.textBaseline = "middle"; x.textAlign = "center"; x.fillText(op.text, c.width / 2, c.height / 2 + 4);
  const hf = (op.w * pageW * (c.height / c.width)) / pageH;
  return { c, x: op.x, y: op.y, w: op.w, h: hf };
}
async function sigPicture(op, sig, pageW, pageH) {
  const im = new Image(); im.src = sig; await im.decode();
  const ratio = im.naturalWidth / Math.max(1, im.naturalHeight), boxW = op.w * pageW, boxH = op.h * pageH;
  const h = Math.min(boxH, boxW / ratio), w = h * ratio; // fits the box, sits on its bottom line, starts at its left
  const c = canvas(im.naturalWidth, im.naturalHeight); c.getContext("2d").drawImage(im, 0, 0);
  return { c, x: op.x, y: op.y + (boxH - h) / pageH, w: w / pageW, h: h / pageH };
}
async function picturesFor(ops, sizeOf, sig) {
  const out = [];
  for (const op of ops) {
    const { w: W, h: H } = sizeOf(op.page);
    if (op.op === "text") out.push({ page: op.page, ...textPicture(op, W, H) });
    else if (op.op === "signature") { if (sig) out.push({ page: op.page, ...(await sigPicture(op, sig, W, H)) }); }
    else if (op.op === "stamp") out.push({ page: op.page, ...stampPicture(op, W, H) });
    else out.push({ page: op.page, ...markPicture(op, W, H) });
  }
  return out;
}

/* ---------- writing them in ---------- */
async function writePdf(buf, pics) {
  const { PDFDocument, degrees } = await import("/vendor/business/pdf-lib.js");
  const doc = await PDFDocument.load(buf, { ignoreEncryption: true }), pages = doc.getPages();
  for (const p of pics) {
    const pg = pages[p.page - 1]; if (!pg) continue;
    const R = (pg.getRotation().angle || 0) % 360, { width: W, height: H } = pg.getSize(), dispW = R % 180 ? H : W, dispH = R % 180 ? W : H;
    const back = ([u, v]) => (R === 90 ? [v, 1 - u] : R === 180 ? [1 - u, 1 - v] : R === 270 ? [1 - v, u] : [u, v]);
    const P = (u, v) => { const [a, b] = back([u, v]); return [a * W, H - b * H]; };
    const im = await doc.embedPng(p.c.toDataURL("image/png"));
    const [x0, y0] = P(p.x, p.y + p.h); // bottom-left corner as shown
    pg.drawImage(im, { x: x0, y: y0, width: p.w * dispW, height: p.h * dispH, rotate: degrees(R) });
  }
  return new Blob([await doc.save()], { type: "application/pdf" });
}
function writeImage(full, pics) {
  const c = canvas(full.width, full.height), x = c.getContext("2d"); x.drawImage(full, 0, 0);
  for (const p of pics) x.drawImage(p.c, p.x * c.width, p.y * c.height, p.w * c.width, p.h * c.height);
  return c;
}
/** A page as it looks with the edits on it (for Simrah's check, and the preview). */
async function previewPage(T, n, pics, side = SEND_SIDE) {
  const base = await T.page(n, side), c = canvas(base.width, base.height), x = c.getContext("2d"); x.drawImage(base, 0, 0);
  for (const p of pics) if (p.page === n) x.drawImage(p.c, p.x * c.width, p.y * c.height, p.w * c.width, p.h * c.height);
  return c;
}

/* ---------- the signature to use ---------- */
async function signatureFor(assets, needed) {
  if (!needed) return null;
  const D = await import("../views/docs.js");
  if (assets?.length) { try { return await D.inkFromPhoto(assets[0].file, "#0b1f4d"); } catch { /* fall back to a saved one */ } }
  const saved = D.savedSignatures(); const def = saved.find((s) => s.def) || saved[0];
  if (def) return def.src;
  return D.signaturePicker();
}

/**
 * The whole job. target: { name, file }, assets: [{ name, file }] (a photo of a signature or stamp to place).
 * → { blob, name, say, question, ops, pages, preview }   (question set and blob null when Simrah needs to ask first)
 */
export async function editDocument({ instruction, target, assets = [], check = false, onStatus = () => {}, prior = null, fix = "" }) {
  onStatus("Opening the document…");
  const T = await openTarget(target.file);
  const r = await planAndPlace(T, { instruction, assets, check, onStatus, prior, fix });
  if (!r.plan) return { blob: null, question: r.question, say: r.say || "" };
  const { plan, placed, sent } = r;
  onStatus("Saving…");
  const stem = target.name.replace(/\.[^.]+$/, ""), firstPage = plan.ops[0]?.page || sent[0];
  const preview = await previewPage(T, firstPage, placed, 900);
  if (T.kind === "pdf") return { blob: await writePdf(T.buf, placed), name: `${stem} - edited.pdf`, say: plan.say, ops: plan.ops, pages: T.pages, preview };
  const { toBlob } = await import("./imaging.js"), out = writeImage(T.full, placed); // fractions work at any size
  return { blob: await toBlob(out, "image/jpeg", 0.92), name: `${stem} - edited.jpg`, say: plan.say, ops: plan.ops, pages: 1, preview };
}

/**
 * The PDF reader's way in: one page already on screen (a canvas, as shown). → { say, question, placed: [{ c, x, y, w, h }] }
 * The reader adds each picture as a mark you can move, undo or delete before saving.
 */
export async function editPicture({ instruction, picture, onStatus = () => {} }) {
  const { toCanvas } = await import("./imaging.js");
  const T = { kind: "image", full: picture, pages: 1, page: async (_n, side = SEND_SIDE) => toCanvas(picture, side) };
  const r = await planAndPlace(T, { instruction, assets: [], check: true, onStatus });
  return r.plan ? { say: r.plan.say, placed: r.placed, ops: r.plan.ops } : { question: r.question, say: r.say, placed: [] };
}

async function planAndPlace(T, { instruction, assets = [], check = true, onStatus = () => {}, prior = null, fix = "" }) {
  const named = namedPage(instruction, T.pages);
  const priorPages = Array.isArray(prior) && prior.length ? [...new Set(prior.map((o) => o.page))].filter((n) => n >= 1 && n <= T.pages).sort((a, b) => a - b).slice(0, 4) : [];
  const sent = priorPages.length ? priorPages : named ? [named] : (T.pages > 1 ? [1, T.pages] : [1]);
  const pics = []; for (const n of sent) pics.push(await T.page(n));
  const sizeOf = (n) => { const c = pics[sent.indexOf(n)] || pics[0]; return { w: c.width, h: c.height }; };
  const D = await import("../views/docs.js"), hasSignature = assets.length > 0 || D.savedSignatures().length > 0;
  // 1. the cheapest way first: a numbered list on a clearly printed page is continued by the phone itself, with no AI
  let first = null;
  const ask = numberedAsk(instruction, state.user?.name || "");
  if (ask && (!ask.sign || hasSignature || assets.length)) {
    try {
      const O = await import("./ocr.js");
      if (O.phoneReaderPossible() && (O.phoneReaderReady() || (await O.askPhoneReader({ ask: false })))) {
        onStatus("Reading the page on your phone…");
        const pg = named || 1, words = await O.readWordsOnPhone(await T.page(pg, 2000));
        const local = planNumberedLine(words, ask); if (local) first = { ...local, ops: local.ops.map((o) => ({ ...o, page: 1 })), local: true };
      }
    } catch { /* the AI looks at it instead */ }
  }
  if (!first) onStatus("Reading the page…");
  const body = { instruction, images: pics.map((c) => jpeg(withGrid(c))), me: { name: state.user?.name || "" }, hasSignature, assets: assets.map((a) => a.name),
    ...(priorPages.length && fix ? { fix, prior: prior.filter((o) => priorPages.includes(o.page)).map((o) => ({ ...o, page: priorPages.indexOf(o.page) + 1 })) } : {}) };
  if (!first) first = await api.post("/api/docs/plan-edits", body);
  if (first.question && !first.ops?.length) return { plan: null, question: first.question, say: first.say || "" };
  let plan = mapPages(first, sent);
  await loadHand();
  const sig = await signatureFor(assets, plan.ops.some((o) => o.op === "signature"));
  if (plan.ops.some((o) => o.op === "signature") && !sig) plan = { ...plan, ops: plan.ops.filter((o) => o.op !== "signature"), say: `${plan.say} I left out the signature because none was chosen.`.trim() };
  onStatus("Writing on it…");
  let placed = await picturesFor(plan.ops, sizeOf, sig);
  // look over the result once, as a person would, and correct anything out of place
  if (check && plan.ops.length && !first.local) {
    try {
      onStatus("Checking how it looks…");
      const touched = [...new Set(plan.ops.map((o) => o.page))].filter((n) => sent.includes(n));
      const views = []; for (const n of touched) views.push(jpeg(withGrid(await previewPage(T, n, placed))));
      const local = plan.ops.filter((o) => touched.includes(o.page)).map((o) => ({ ...o, page: touched.indexOf(o.page) + 1 }));
      const r = await api.post("/api/docs/plan-edits", { ...body, images: views, check: { ops: local } });
      if (r && r.ok === false && Array.isArray(r.ops) && r.ops.length) {
        const keep = plan.ops.filter((o) => !touched.includes(o.page));
        plan = { ...plan, ops: [...keep, ...r.ops.map((o) => ({ ...o, page: touched[o.page - 1] || touched[0] }))] };
        placed = await picturesFor(plan.ops, sizeOf, sig);
      }
    } catch { /* the first version stands */ }
  }
  return { plan, placed, sent };
}
