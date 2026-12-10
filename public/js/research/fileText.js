// v2.25 Reads the text of a draft or paper on the researcher's own device: Word (.docx), PDF, Markdown or plain text.
// Headings are kept as "## " / "# " lines so the server can split the work into its sections. Nothing but the text
// leaves the device. Scanned PDFs (pictures of pages) have no text to read; the message says so.

async function unzip(buf, want) {
  const v = new DataView(buf), u8 = new Uint8Array(buf); let e = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error("That Word file couldn't be opened. Save it again as .docx and retry.");
  const n = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true); const dec = new TextDecoder(), out = {};
  for (let k = 0; k < n; k++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
    if (!(typeof want === "function" ? want(name) : want.includes(name))) continue;
    const ls = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), raw = u8.subarray(ls, ls + csize);
    out[name] = method === 0 ? raw : new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
  }
  return out;
}

/** Word: paragraphs in order; Heading 1/2/3 styles and Title become Markdown headings; tables become rows. */
async function docxText(file) {
  if (typeof DecompressionStream !== "function") throw new Error("This browser can't open Word files. Update it, or save the draft as PDF.");
  const parts = await unzip(await file.arrayBuffer(), ["word/document.xml", "docProps/core.xml"]);
  if (!parts["word/document.xml"]) throw new Error("That doesn't look like a Word (.docx) file.");
  const xml = new DOMParser().parseFromString(new TextDecoder().decode(parts["word/document.xml"]), "application/xml");
  const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const body = xml.getElementsByTagNameNS(W, "body")[0];
  const lines = [];
  const paraText = (p) => [...p.getElementsByTagNameNS(W, "*")].map((x) => (x.localName === "t" ? x.textContent : x.localName === "tab" ? "\t" : x.localName === "br" ? "\n" : "")).join("");
  for (const node of body ? [...body.children] : []) {
    if (node.localName === "tbl") {
      for (const tr of node.getElementsByTagNameNS(W, "tr")) lines.push([...tr.getElementsByTagNameNS(W, "tc")].map((tc) => [...tc.getElementsByTagNameNS(W, "p")].map(paraText).join(" ").trim()).join(" | "));
      lines.push(""); continue;
    }
    if (node.localName !== "p") continue;
    const text = paraText(node).trim();
    if (!text) { lines.push(""); continue; }
    const style = node.getElementsByTagNameNS(W, "pStyle")[0]?.getAttributeNS(W, "val") || node.getElementsByTagNameNS(W, "pStyle")[0]?.getAttribute("w:val") || "";
    const lvl = /^(Title|Heading1|Heading 1|heading1)$/i.test(style) ? 1 : /^Heading ?2$/i.test(style) ? 2 : /^Heading ?[3-6]$/i.test(style) ? 3 : 0;
    lines.push(lvl ? `${"#".repeat(lvl)} ${text}` : text);
  }
  let title = "";
  if (parts["docProps/core.xml"]) title = (/<dc:title>([^<]{3,300})<\/dc:title>/.exec(new TextDecoder().decode(parts["docProps/core.xml"])) || [])[1] || "";
  return { text: lines.join("\n"), title };
}

/** v2.42.6 Word via mammoth.js: headings as "#" lines, lists, tables as "a | b" rows, footnotes kept. Null if too little. */
async function wordText(file) {
  const { wordToHtml } = await import("../docs/word.js");
  const { html } = await wordToHtml(await file.arrayBuffer(), { images: false });
  const doc = new DOMParser().parseFromString(`<!doctype html><body>${html}</body>`, "text/html");
  const lines = [];
  const walk = (n) => {
    for (const c of n.children) {
      const t = c.localName;
      if (/^h[1-6]$/.test(t)) lines.push(`${"#".repeat(Math.min(3, Number(t[1])))} ${c.textContent.trim()}`);
      else if (t === "table") { for (const tr of c.querySelectorAll("tr")) lines.push([...tr.children].map((x) => x.textContent.trim()).join(" | ")); lines.push(""); }
      else if (t === "ul" || t === "ol") walk(c);
      else if (t === "li") { const sub = [...c.children].filter((x) => x.localName === "ul" || x.localName === "ol"); const own = [...c.childNodes].filter((x) => !sub.includes(x)).map((x) => x.textContent).join("").trim(); if (own) lines.push(`- ${own}`); sub.forEach(walk); }
      else if (t === "p" || t === "blockquote") lines.push(c.textContent.trim());
      else if (c.children.length) walk(c); else if (c.textContent.trim()) lines.push(c.textContent.trim());
    }
  };
  walk(doc.body);
  const text = lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  if (text.replace(/\s/g, "").length < 20) return null;
  return { text, title: "" };
}

/** PDF: lines rebuilt from positions; lines in a clearly larger font than the body become headings. */
async function pdfText(file, onProgress) {
  const lib = await import("/vendor/business/pdfjs.mjs");
  lib.GlobalWorkerOptions.workerSrc = "/vendor/business/pdf.worker.mjs";
  const pdf = await lib.getDocument({ data: await file.arrayBuffer(), useSystemFonts: true, isEvalSupported: false }).promise;
  const pages = Math.min(pdf.numPages, 600), rows = [];
  for (let n = 1; n <= pages; n++) {
    const page = await pdf.getPage(n), tc = await page.getTextContent();
    let line = null;
    for (const it of tc.items) {
      if (!("str" in it)) continue;
      const y = Math.round(it.transform[5]), size = Math.round(Math.hypot(it.transform[2], it.transform[3]) * 10) / 10;
      if (!line || Math.abs(line.y - y) > Math.max(2, size * 0.4)) { if (line) rows.push(line); line = { y, size, text: "", page: n }; }
      line.text += (line.text && !line.text.endsWith(" ") && it.str && !it.str.startsWith(" ") ? " " : "") + it.str;
      line.size = Math.max(line.size, size);
      if (it.hasEOL) { rows.push(line); line = null; }
    }
    if (line) rows.push(line);
    rows.push({ y: 0, size: 0, text: "", page: n });
    page.cleanup?.(); onProgress?.(n, pages);
  }
  const meta = await pdf.getMetadata().catch(() => null);
  await pdf.destroy();
  const sizes = rows.filter((r) => r.text.trim().length > 30).map((r) => r.size).sort((a, b) => a - b);
  const body = sizes[Math.floor(sizes.length / 2)] || 11;
  // Running heads and page numbers repeat on every page: drop lines that are only a number, or repeat on many pages.
  const count = new Map(); for (const r of rows) { const k = r.text.trim().toLowerCase(); if (k) count.set(k, (count.get(k) || 0) + 1); }
  const out = [];
  for (const r of rows) {
    const t = r.text.replace(/\s+/g, " ").trim();
    if (!t) { out.push(""); continue; }
    if (/^(page\s*)?\d{1,4}$|^[ivxlc]{1,6}$/i.test(t) || (count.get(t.toLowerCase()) > Math.max(3, pages / 3) && t.length < 90)) continue;
    const big = r.size >= body * 1.18 && t.length < 120 && !/[.,;]$/.test(t);
    out.push(big ? `${r.size >= body * 1.5 ? "#" : "##"} ${t}` : t);
  }
  // Join the lines of one paragraph back together (a PDF line break isn't a paragraph break).
  const joined = [];
  for (const l of out) {
    const prev = joined[joined.length - 1];
    if (prev && l && !l.startsWith("#") && !prev.startsWith("#") && !/[.:?!”"]$/.test(prev) && /^[a-z(“"0-9]/.test(l)) joined[joined.length - 1] = prev.endsWith("-") ? prev.slice(0, -1) + l : `${prev} ${l}`;
    else joined.push(l);
  }
  const text = joined.join("\n");
  if (text.replace(/\s+/g, "").length < 200) throw new Error("This PDF has no readable text (it may be scanned pages). Upload the Word file instead.");
  return { text, title: meta?.info?.Title || "", pages };
}

/**
 * v2.43 PowerPoint (.pptx): each slide in order, its title as a "## " heading and its text (bullets, tables, notes) below.
 * Pure apart from reading the file.
 */
export async function pptxText(file) {
  if (typeof DecompressionStream !== "function") throw new Error("This browser can't open PowerPoint files. Update it, or save the slides as PDF.");
  const parts = await unzip(await file.arrayBuffer(), (n) => /^ppt\/(slides\/slide\d+|notesSlides\/notesSlide\d+)\.xml$|^docProps\/core\.xml$/.test(n));
  const slides = Object.keys(parts).filter((n) => /slides\/slide\d+\.xml$/.test(n)).sort((a, b) => Number(/(\d+)\.xml$/.exec(a)[1]) - Number(/(\d+)\.xml$/.exec(b)[1]));
  if (!slides.length) throw new Error("No slides were found in that PowerPoint file.");
  const dec = new TextDecoder();
  const out = [];
  for (const n of slides) {
    const xml = new DOMParser().parseFromString(dec.decode(parts[n]), "application/xml");
    const paras = [...xml.getElementsByTagName("a:p")].map((p) => [...p.getElementsByTagName("a:t")].map((t) => t.textContent).join("").trim()).filter(Boolean);
    const isTitle = (sp) => /type="(title|ctrTitle)"/.test(new XMLSerializer().serializeToString(sp.getElementsByTagName("p:nvPr")[0] || sp));
    const titleSp = [...xml.getElementsByTagName("p:sp")].find(isTitle);
    const title = titleSp ? [...titleSp.getElementsByTagName("a:t")].map((t) => t.textContent).join(" ").trim() : "";
    const num = /(\d+)\.xml$/.exec(n)[1];
    const notes = parts[`ppt/notesSlides/notesSlide${num}.xml`];
    const noteText = notes ? [...new DOMParser().parseFromString(dec.decode(notes), "application/xml").getElementsByTagName("a:t")].map((t) => t.textContent).join(" ").replace(/\s+/g, " ").trim() : "";
    out.push(`## ${title || paras[0] || `Slide ${num}`}`, ...paras.filter((p) => p !== title).map((p) => (p.length < 160 && !/[.!?]$/.test(p) ? `- ${p}` : p)), noteText && !/^\d+$/.test(noteText) ? noteText : "", "");
  }
  const core = parts["docProps/core.xml"] ? /<dc:title>([^<]*)<\/dc:title>/.exec(dec.decode(parts["docProps/core.xml"]))?.[1] || "" : "";
  return { text: out.join("\n").replace(/\n{3,}/g, "\n\n"), title: core, slides: slides.length };
}

/**
 * v2.43 Old PowerPoint (.ppt, 97–2003): the text is stored in the file as runs of UTF-16 or plain characters, so the
 * readable runs are pulled out in order. Layout is lost, but every word of the slides is kept.
 */
export async function pptText(file) {
  const u8 = new Uint8Array(await file.arrayBuffer());
  const runs = [];
  // UTF-16LE runs (TextCharsAtom) and 8-bit runs (TextBytesAtom), at least 4 readable characters.
  let cur = "";
  for (let i = 0; i + 1 < u8.length; i += 2) {
    const c = u8[i] | (u8[i + 1] << 8);
    if ((c >= 32 && c < 0xd800 && c !== 0xfffd) || c === 13 || c === 11 || c === 9) cur += c === 13 || c === 11 ? "\n" : String.fromCharCode(c);
    else { if (cur.replace(/\s/g, "").length >= 4 && /[A-Za-z]{3}/.test(cur)) runs.push(cur); cur = ""; }
  }
  const latin = new TextDecoder("latin1").decode(u8).match(/[\x20-\x7e\r\n\t]{12,}/g) || [];
  const keep = (t) => t.length >= 4 && /[a-z]{3}/i.test(t) && !/^[\x20-\x2f\d]+$/.test(t) && !/(Arial|Calibri|Times New Roman|Office Theme|Click to edit|PowerPoint|Microsoft|Default Design)/.test(t);
  const seen = new Set();
  const lines = [...runs, ...latin.filter((t) => /\s\w+\s/.test(t))].map((t) => t.replace(/\r/g, "\n").trim()).filter(keep).filter((t) => (seen.has(t) ? false : seen.add(t)));
  const text = lines.join("\n\n");
  if (text.replace(/\s+/g, "").length < 200) throw new Error("Not enough text could be read from this old PowerPoint file. Open it in PowerPoint and save it as .pptx, then upload that.");
  return { text, title: "" };
}

export async function readFileText(file, { onProgress } = {}) {
  if (!file) throw new Error("Choose a file first.");
  if (file.size > 60 * 1048576) throw new Error("That file is over 60 MB. Upload a smaller copy.");
  const name = file.name || "";
  if (/\.docx$/i.test(name) || file.type.includes("officedocument.wordprocessingml")) return { ...(await wordText(file).catch(() => null) || await docxText(file)), kind: "Word" };
  if (/\.pdf$/i.test(name) || file.type === "application/pdf") return { ...(await pdfText(file, onProgress)), kind: "PDF" };
  if (/\.(md|markdown|txt|text|rtf|csv|tsv|json)$/i.test(name) || file.type.startsWith("text/")) {
    let text = await file.text();
    if (/\.rtf$/i.test(name)) text = text.replace(/\\par[d]?/g, "\n").replace(/\{\\[^{}]*\}|\\[a-z]+-?\d* ?|[{}]/g, "");
    return { text, title: "", kind: "text" };
  }
  if (/\.pptx$/i.test(name) || file.type.includes("presentationml")) return { ...(await pptxText(file)), kind: "PowerPoint" };
  if (/\.ppt$/i.test(name) || file.type === "application/vnd.ms-powerpoint") return { ...(await pptText(file)), kind: "PowerPoint" };
  if (/\.doc$/i.test(name)) throw new Error("Old Word files (.doc) can't be read here. Open it in Word and save as .docx, then upload that.");
  throw new Error("Upload a Word (.docx), PowerPoint (.pptx or .ppt), PDF, text, CSV or Markdown file.");
}

export const TEXT_ACCEPT = ".docx,.pptx,.ppt,.pdf,.txt,.md,.rtf,.csv,.tsv,.json,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown,text/csv";

/**
 * v2.30 an "Upload a file" button for any text box: the file (Word, PDF, text, CSV) is read on this device and its text
 * goes into the box (added after what is there). Several files can be chosen at once. `max` keeps within the box's limit.
 */
export function uploadInto(h, icon, toast, box, { label = "Upload a file", multiple = true, max = 0, accept = TEXT_ACCEPT, onText } = {}) {
  const pick = h("input", { type: "file", accept, multiple, hidden: true });
  const btn = h("button", { type: "button", class: "btn ghost small rs-up-btn" }, icon("upload"), label);
  btn.addEventListener("click", () => pick.click());
  pick.addEventListener("change", async () => {
    const files = [...pick.files].slice(0, 10); pick.value = "";
    if (!files.length) return;
    btn.disabled = true; const was = btn.lastChild.textContent;
    try {
      const parts = [];
      for (const [i, f] of files.entries()) {
        btn.lastChild.textContent = files.length > 1 ? `Reading ${i + 1} of ${files.length}…` : "Reading…";
        const r = await readFileText(f);
        parts.push(files.length > 1 ? `### ${f.name}\n${r.text.trim()}` : r.text.trim());
      }
      let text = parts.join("\n\n");
      if (onText) { onText(text, files); return; }
      const cur = box.value.trim(); text = cur ? `${cur}\n\n${text}` : text;
      const lim = max || Number(box.maxLength) || 0;
      if (lim > 0 && text.length > lim) { text = text.slice(0, lim); toast(`Only the first ${lim.toLocaleString("en-NG")} characters fit here.`); }
      box.value = text; box.dispatchEvent(new Event("input", { bubbles: true }));
      toast(files.length > 1 ? `${files.length} files added.` : `Added the text of ${files[0].name}.`);
    } catch (e) { toast(e.message); } finally { btn.disabled = false; btn.lastChild.textContent = was; }
  });
  return h("span", { class: "rs-up" }, btn, pick);
}
