// v2.42.6 Learning material is read on the phone before it is uploaded (course files, past papers).

/**
 * v2.42.6 Photos of pages and scanned PDFs are read on this phone first (Tesseract.js, offline, no AI). When the whole
 * file reads cleanly its text is uploaded instead of the pictures: a much smaller upload, no AI cost, and it works with
 * the AI switched off. Handwriting, Arabic or Ajami script and blurred photos still go to Simrah's AI when it's on.
 * Returns null (upload the file as it is), { file, words, pdf } (upload this text), or { note }; throws when the file
 * can't be used at all.
 */
export async function readFirst(file, ai, onStatus = () => {}) {
  const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name || "");
  const isImg = !isPdf && (/^image\//.test(file.type || "") || /\.(jpe?g|png|webp|heic|heif|gif|bmp)$/i.test(file.name || ""));
  if (!isPdf && !isImg) return null;
  let O; try { O = await import("./docs/ocr.js"); } catch { O = null; }
  if (!O || !O.phoneReaderPossible()) { if (isImg && !ai) throw new Error("This phone can't read photos of pages. Upload a PDF, Word or PowerPoint file instead."); return null; }
  // A PDF is only looked at when the reader is already here (or on Wi-Fi): most PDFs have their text and need nothing.
  const allowed = await O.askPhoneReader({ ask: isImg || !ai });
  if (!allowed) { if (isImg && !ai) throw new Error("Photos are read on your phone (a one-time 6 MB download) or by the AI engine, which isn't switched on. Connect to Wi-Fi and try again, or upload a PDF or Word file."); return null; }
  let r;
  // v2.43 the same "Simrah is working" screen as AI jobs, marked as her free built-in engine.
  const b = await import("./simrahBusy.js").then((m) => m.busy({ kind: "upload", title: `Reading ${file.name || "your file"} on this phone`, engine: "builtin" })).catch(() => null);
  try { r = await O.readFileOnPhone(file, { onStatus: (t) => { onStatus(t); b?.say(t); } }); }
  catch (e) { if (!ai) throw new Error(e?.message || "The phone reader couldn't read this file."); return { note: "Simrah's AI will read it" }; }
  finally { b?.done(); }
  if (!r) return null; // a PDF that has its own text: the server reads it word for word
  const words = r.text.split(/\s+/).filter(Boolean).length;
  // Clean enough, or the only way with the AI off (as long as there is enough to teach from).
  if (r.good || (!ai && words >= 30)) {
    const base = (file.name || "page").replace(/\.[^.]+$/, "");
    const head = r.more ? `\n\n(Only the first ${r.pages} pages were read on the phone.)` : "";
    return { file: new File([r.text + head], `${base}.txt`, { type: "text/plain" }), words, pdf: isPdf };
  }
  if (!ai) throw new Error(words ? "This was too hard to read on the phone (handwriting, or a blurred or dark photo). Take a sharper photo in good light, or type the notes." : "No printed text was found in this file.");
  return { note: "hard to read on the phone, so Simrah's AI will read it" };
}

