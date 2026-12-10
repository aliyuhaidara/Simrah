// v2.50 One export bar for every research tool: Word, PDF, Markdown, text, PowerPoint (slides), JPG (posters) and "Send to mail".
import { api } from "../api.js";
import { h, icon, toast, sheet } from "../ui.js";
import { buildExport, download, fileSafe, printHtml } from "./export.js";
import { buildPptx, parseSlides } from "./pptx.js";
import { posterJpg } from "./poster.js";

const MIME = { docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", md: "text/markdown", txt: "text/plain", jpg: "image/jpeg", bib: "application/x-bibtex", ris: "application/x-research-info-systems", pdf: "text/html" };
export const LABEL = { docx: "Word", pdf: "PDF", md: "Markdown", txt: "Text", pptx: "PowerPoint", jpg: "JPG picture" };

const toB64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] || ""); r.onerror = () => no(new Error("Couldn't read the file.")); r.readAsDataURL(blob); });

/** Make a file in a format: { name, mime, blob }. `pdf` returns the printable page (it is printed or mailed as a web page). */
export async function makeFile(fmt, { title = "Simrah", text = "", user = "", items = null, project = null, style = "APA7", declaration = "" } = {}) {
  const base = fileSafe(title);
  if (fmt === "pptx") return { name: `${base}.pptx`, mime: MIME.pptx, blob: buildPptx({ title, slides: parseSlides(text, title) }) };
  if (fmt === "jpg") return { name: `${base}.jpg`, mime: MIME.jpg, blob: await posterJpg({ title, byline: user, text }) };
  const e = buildExport({ project: project || { title, question: "" }, items: items || [{ kind: "section", title, body: text, author: "simrah", data: {} }], style, user, declaration, clean: !!items });
  if (fmt === "docx") return { name: `${base}.docx`, mime: MIME.docx, blob: new Blob([e.docx()], { type: MIME.docx }) };
  if (fmt === "pdf") return { name: `${base}.html`, mime: "text/html", blob: new Blob([e.html], { type: "text/html" }), html: e.html };
  if (fmt === "md") return { name: `${base}.md`, mime: MIME.md, blob: new Blob([e.md], { type: MIME.md }) };
  if (fmt === "txt") return { name: `${base}.txt`, mime: MIME.txt, blob: new Blob([String(e.md).replace(/^#+\s*/gm, "").replace(/\*\*/g, "")], { type: MIME.txt }) };
  if (fmt === "bib" && e.bib) return { name: `${base}.bib`, mime: MIME.bib, blob: new Blob([e.bib], { type: MIME.bib }) };
  if (fmt === "ris" && e.ris) return { name: `${base}.ris`, mime: MIME.ris, blob: new Blob([e.ris], { type: MIME.ris }) };
  throw new Error("Nothing to export in that format yet.");
}

export async function saveFile(file) {
  if (file.html) return printHtml(file.html);
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file.blob), download: file.name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** Email a file to the signed-in person's own address. */
export async function mailFile(file, title = "") {
  const r = await api.post("/api/export/mail", { name: file.name, mime: file.mime, data: await toB64(file.blob), title: title || file.name });
  toast(`Sent to ${r.to}.`); return r;
}

/** The bar. kind: "doc" (default), "slides" (adds PowerPoint) or "poster" (adds JPG). */
export function exportBar({ title, text, kind = "doc", user = "", compact = false }) {
  const fmts = ["docx", "pdf", "md", "txt"]; if (kind === "slides") fmts.unshift("pptx"); if (kind === "poster") fmts.unshift("jpg");
  const opts = { title, text, user };
  const run = (fmt, mail) => async (e) => {
    const b = e.currentTarget; b.disabled = true;
    try { const f = await makeFile(fmt, opts); if (mail) await mailFile(f, title); else { await saveFile(f); if (!f.html) toast(`${LABEL[fmt]} saved.`); } }
    catch (er) { toast(er.message); } finally { b.disabled = false; }
  };
  const mailSheet = () => sheet("Send to my email", (close) => h("div", { class: "stack" },
    h("p", { class: "small muted" }, "Choose a format. It is sent to the email address on your account."),
    ...fmts.map((f) => h("button", { type: "button", class: "rs-file-opt", onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await mailFile(await makeFile(f === "pdf" ? "docx" : f, opts), title); close(); } catch (er) { toast(er.message); b.disabled = false; } } }, icon("mail"), h("span", null, h("b", null, f === "pdf" ? "Word (for print or PDF)" : LABEL[f]))))));
  return h("div", { class: "rs-expbar" + (compact ? " compact" : "") },
    ...fmts.map((f) => h("button", { type: "button", class: "btn soft small", onclick: run(f, false) }, icon(f === "pptx" ? "image" : f === "jpg" ? "image" : "download"), LABEL[f])),
    h("button", { type: "button", class: "btn ghost small", onclick: mailSheet }, icon("mail"), "Send to mail"));
}
