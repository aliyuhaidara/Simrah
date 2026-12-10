// v2.42.5 Simrah reads printed pages on the phone: Tesseract.js (Apache-2.0, github.com/naptha/tesseract.js),
// served from this site (public/vendor/tesseract), so it works offline and costs no AI. About 6 MB, downloaded once:
// the reader (0.2 MB), one engine build that suits the phone (about 3 MB on the wire) and the English data (2.9 MB).
// Pages it reads poorly (handwriting, Arabic or Ajami script, a blurred photo) go to Simrah's AI when online.
// v2.42.6 also reads photos and scanned PDFs added to a new course, so they cost no AI and work with the AI switched off.

const BASE = "/vendor/tesseract";
const READY = "simrah.ocr.ready", ASKED = "simrah.ocr.asked";
export const GOOD = 70; // Tesseract's confidence (0-100) at or above which the phone's reading is kept as it is
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };

/** The reader has been downloaded and has worked on this phone before. */
export const phoneReaderReady = () => ls.get(READY) === "1";
/** The person said no (or closed the question) on mobile data. v2.51.4 it is asked again after three days: a "no" used to be
 * kept for ever, so every later scan quietly went to the paid AI. Wi-Fi downloads it anyway. */
const DECLINE_DAYS = 3;
export const phoneReaderDeclined = () => { const t = Number(ls.get(ASKED)); return Number.isFinite(t) && t > 0 && Date.now() - t < DECLINE_DAYS * 864e5; };
export const declinePhoneReader = () => ls.set(ASKED, String(Date.now()));
/** Is this phone able to run it at all (WebAssembly and workers)? */
export const phoneReaderPossible = () => typeof WebAssembly === "object" && typeof Worker === "function";

let libP = null, workerP = null, idle = null;
function loadLib() {
  if (globalThis.Tesseract) return Promise.resolve(globalThis.Tesseract);
  return (libP ||= new Promise((ok, no) => {
    const sc = document.createElement("script"); sc.src = `${BASE}/tesseract.min.js`; sc.async = true;
    sc.onload = () => (globalThis.Tesseract ? ok(globalThis.Tesseract) : no(new Error("The phone reader didn't load.")));
    sc.onerror = () => { libP = null; no(new Error(navigator.onLine === false ? "The phone reader isn't on this phone yet. Connect once to download it." : "The phone reader didn't download. Try again.")); };
    document.head.appendChild(sc);
  }));
}
/** One reader for the app, started when first needed and stopped after two idle minutes (it holds about 40 MB). */
async function reader(onProgress) {
  clearTimeout(idle);
  workerP ||= (async () => {
    const T = await loadLib();
    const w = await T.createWorker("eng", 1, {
      workerPath: `${BASE}/worker.min.js`, corePath: `${BASE}/core`, langPath: `${BASE}/lang`, gzip: true,
      workerBlobURL: false, // the app's security policy allows workers from this site only
      cacheMethod: navigator.serviceWorker?.controller ? "none" : "write", // the service worker keeps the files already
      logger: (m) => progress?.(m),
    });
    ls.set(READY, "1");
    return w;
  })().catch((e) => { workerP = null; throw e; });
  progress = onProgress;
  return workerP;
}
let progress = null;
function sleepLater() { clearTimeout(idle); idle = setTimeout(async () => { const w = await workerP?.catch(() => null); workerP = null; try { await w?.terminate(); } catch { /* gone */ } }, 120e3); }

/** A page made easier to read: grey, gently sharpened contrast, at most 2000 px on the long side. */
function prepare(src) {
  const W = src.width, H = src.height, k = Math.min(1, 2000 / Math.max(W, H));
  const c = document.createElement("canvas"); c.width = Math.round(W * k); c.height = Math.round(H * k);
  const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(src, 0, 0, c.width, c.height);
  const im = x.getImageData(0, 0, c.width, c.height), d = im.data;
  let lo = 255, hi = 0;
  for (let i = 0; i < d.length; i += 16) { const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; if (g < lo) lo = g; if (g > hi) hi = g; }
  const span = Math.max(40, hi - lo);
  for (let i = 0; i < d.length; i += 4) { const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2], v = Math.max(0, Math.min(255, ((g - lo) * 255) / span)); d[i] = d[i + 1] = d[i + 2] = v; }
  x.putImageData(im, 0, 0);
  return c;
}

/**
 * Reads one page (a canvas or image) on the phone. Returns { text, confidence (0-100), good, words }.
 * onProgress gets { status, progress } while the reader downloads or works.
 */
export async function readOnPhone(image, { onProgress } = {}) {
  const w = await reader(onProgress);
  try {
    const { data } = await w.recognize(prepare(image), {}, { text: true });
    const text = tidy(data.text || "");
    const words = text.split(/\s+/).filter(Boolean).length;
    const confidence = Math.round(Number(data.confidence) || 0);
    return { text, confidence, words, good: confidence >= GOOD && words >= 3 };
  } finally { sleepLater(); }
}
/**
 * v2.61.1 Every word on the page with its place, as fractions of the page (so it works at any size). Used to plan simple
 * edits on the phone with no AI (public/js/docs/localplan.js). → [{ t, x, y, w, h, c }]
 */
export async function readWordsOnPhone(image, { onProgress } = {}) {
  const w = await reader(onProgress);
  try {
    const src = prepare(image), { data } = await w.recognize(src, {}, { blocks: true, text: true });
    const flat = [];
    const walk = (n) => { if (!n) return; if (Array.isArray(n)) return n.forEach(walk); if (n.bbox && typeof n.text === "string" && !n.lines && !n.paragraphs && !n.words) flat.push(n); walk(n.paragraphs); walk(n.lines); walk(n.words); };
    if (Array.isArray(data.words) && data.words.length) flat.push(...data.words); else walk(data.blocks);
    return flat.map((o) => ({ t: String(o.text).trim(), x: o.bbox.x0 / src.width, y: o.bbox.y0 / src.height, w: (o.bbox.x1 - o.bbox.x0) / src.width, h: (o.bbox.y1 - o.bbox.y0) / src.height, c: Number(o.confidence) || 0 })).filter((o) => o.t);
  } finally { sleepLater(); }
}
/** Downloads the reader now (Wi-Fi, or when the person agreed), so the first scan is quick and works offline. */
export async function preparePhoneReader(onProgress) { await reader(onProgress); sleepLater(); return true; }

/**
 * v2.42.6 May Simrah read on this phone now? Yes once it's downloaded; on Wi-Fi it downloads by itself; on mobile data
 * the person is asked once (about 6 MB). Offline with no reader: no. `ask` false never shows the question.
 */
export async function askPhoneReader({ ask = true } = {}) {
  try {
    if (!phoneReaderPossible()) return false;
    if (phoneReaderReady()) return true;
    if (navigator.onLine === false) return false;
    const { onWifi, lowData } = await import("../datameter.js");
    if (onWifi() && !lowData()) return true;
    if (!ask || phoneReaderDeclined()) return false;
    const { confirmDialog } = await import("../ui.js");
    const yes = await confirmDialog("Read pages on your phone?", "Simrah can read printed pages on this phone: free, private and it works offline. It needs a one-time download of about 6 MB. Handwriting and Arabic script still go to Simrah's AI.", "Download (6 MB)", false);
    if (!yes) declinePhoneReader();
    return yes;
  } catch { return false; }
}

const IMG_EXT = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif|tiff?)$/i;
/** Is this a picture, or a PDF, that the phone reader could turn into text? */
export const phoneReadable = (file) => /^image\//.test(file?.type || "") || IMG_EXT.test(file?.name || "") || file?.type === "application/pdf" || /\.pdf$/i.test(file?.name || "");

/**
 * v2.42.6 Reads a photo of a page, or a scanned PDF (pictures of pages, no text in it), on the phone.
 * Returns null when there is nothing for the phone to do (a PDF that already has its text, a file it can't open),
 * otherwise { text, pages, goodPages, good, confidence }. `good` means the whole file read cleanly enough to use as it is.
 * onStatus(message, fraction) reports progress. At most `maxPages` pages are read.
 */
export async function readFileOnPhone(file, { onStatus = () => {}, maxPages = 60 } = {}) {
  const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name || "");
  const prog = (m) => { if (/loading|initializ/i.test(m.status || "") && m.progress < 1) onStatus(`Getting the phone reader ready (one time, about 6 MB)… ${Math.round((m.progress || 0) * 100)}%`, m.progress || 0); };
  if (isPdf) {
    const { pdfjs } = await import("./reader.js");
    const lib = await pdfjs();
    let pdf; try { pdf = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), useSystemFonts: true, isEvalSupported: false }).promise; } catch { return null; }
    try {
      // A PDF with a text layer is read better by the server, word for word: nothing to do here.
      let chars = 0; const look = Math.min(pdf.numPages, 3);
      for (let i = 1; i <= look; i++) { const tc = await (await pdf.getPage(i)).getTextContent(); chars += tc.items.reduce((n, it) => n + String(it.str || "").replace(/\s/g, "").length, 0); }
      if (chars >= 40 * look) return null;
      const n = Math.min(pdf.numPages, maxPages);
      const out = { text: "", pages: n, goodPages: 0, confidence: 0, more: pdf.numPages - n };
      let conf = 0;
      for (let i = 1; i <= n; i++) {
        onStatus(`Reading page ${i} of ${n} on your phone…`, (i - 1) / n);
        const page = await pdf.getPage(i), base = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: 2000 / Math.max(base.width, base.height) });
        const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
        await page.render({ canvasContext: x, viewport: vp }).promise; page.cleanup?.();
        const r = await readOnPhone(c, { onProgress: prog });
        if (r.good) out.goodPages++;
        conf += r.confidence;
        if (r.text) out.text += (out.text ? "\n\n" : "") + r.text;
        c.width = c.height = 0; // let the phone have the memory back
      }
      out.confidence = Math.round(conf / Math.max(1, n));
      out.good = out.goodPages >= Math.ceil(n * 0.8) && out.text.split(/\s+/).length >= 30;
      return out;
    } finally { await pdf.destroy().catch(() => {}); }
  }
  if (!phoneReadable(file)) return null;
  let img; try { const { decode } = await import("./imaging.js"); img = await decode(file); } catch { return null; }
  onStatus("Reading the page on your phone…", 0);
  const r = await readOnPhone(img, { onProgress: prog });
  return { text: r.text, pages: 1, goodPages: r.good ? 1 : 0, confidence: r.confidence, good: r.good && r.words >= 30, words: r.words };
}

/** Joins lines broken in the middle of a sentence and drops stray symbols Tesseract reads from specks. Pure. */
export function tidy(raw) {
  return String(raw).replace(/\r/g, "")
    .split("\n").map((l) => l.replace(/[ \t]+/g, " ").trim()).filter((l, i, a) => l || (a[i - 1] && a[i - 1].trim()))
    .filter((l) => !/^[^\p{L}\p{N}]{1,3}$/u.test(l))
    .join("\n")
    .replace(/([a-z,;])\n(?=[a-z])/g, "$1 ")
    .replace(/\n{3,}/g, "\n\n").trim();
}
