// v2.42.6 Word (.docx) files read by mammoth.js (BSD-2-Clause, github.com/mwilliamson/mammoth.js), served from this
// site so it works offline. It keeps a document's structure: headings, numbered and nested lists, tables, footnotes,
// text boxes and content controls, links and pictures. Used where Simrah reads a Word file (Docs, chat attachments,
// Research drafts) and as a second opinion when Writer opens one, so nothing in the file is missed.

let libP = null;
/** Loads mammoth once (a classic script that sets window.mammoth). */
export function loadMammoth() {
  if (globalThis.mammoth?.convertToHtml) return Promise.resolve(globalThis.mammoth);
  return (libP ||= new Promise((ok, no) => {
    const sc = document.createElement("script"); sc.src = "/vendor/mammoth/mammoth.browser.min.js"; sc.async = true;
    sc.onload = () => (globalThis.mammoth?.convertToHtml ? ok(globalThis.mammoth) : no(new Error("The Word reader didn't load.")));
    sc.onerror = () => { libP = null; no(new Error("The Word reader isn't on this phone yet.")); };
    document.head.appendChild(sc);
  }));
}

// Word's own style names that mean a heading or a title in documents written in other languages or templates.
const STYLE_MAP = [
  "p[style-name='Title'] => h1:fresh", "p[style-name='Subtitle'] => h2:fresh",
  "p[style-name='Heading 1'] => h1:fresh", "p[style-name='Heading 2'] => h2:fresh", "p[style-name='Heading 3'] => h3:fresh",
  "p[style-name='Heading 4'] => h4:fresh", "p[style-name='Quote'] => blockquote:fresh", "p[style-name='Intense Quote'] => blockquote:fresh",
  "r[style-name='Strong'] => b", "r[style-name='Emphasis'] => i", "u => u", "strike => s",
];

/** The Word file as clean HTML (pictures inline), plus mammoth's notes about anything it couldn't convert. */
export async function wordToHtml(buf, { images = true } = {}) {
  const M = await loadMammoth();
  const opts = { styleMap: STYLE_MAP, includeDefaultStyleMap: true };
  if (!images) opts.convertImage = M.images.imgElement(() => Promise.resolve({ src: "" }));
  const r = await M.convertToHtml({ arrayBuffer: buf instanceof ArrayBuffer ? buf : buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) }, opts);
  return { html: images ? r.value : r.value.replace(/<img src=""[^>]*>/g, ""), messages: r.messages || [] };
}

/** Visible text of some HTML (for comparing how much each reader found). */
export const textOf = (html) => String(html || "").replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim();

/**
 * Writer: the app's own reader keeps colours, sizes and alignment; mammoth finds text the first can miss (text boxes,
 * content controls, footnotes). Keep the first unless mammoth found clearly more (or the first failed). Pure choice.
 */
export function pickWriterHtml(own, fromMammoth) {
  if (!own) return fromMammoth || "";
  if (!fromMammoth) return own;
  const a = textOf(own).length, b = textOf(fromMammoth).length;
  return b > a * 1.15 + 40 ? fromMammoth : own;
}
