// v2.18.2 Research export: Word, PDF (print), Markdown, BibTeX and RIS, built in the browser from the project.
import { buildDocx } from "./docx.js";
import { cleanPaper } from "./cleanPaper.js";
import { isPlain, hasCover } from "./layoutModel.js";
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const parts = (n) => { const w = String(n || "").trim().split(/\s+/); const family = w.pop() || ""; return { family, given: w }; };
const initials = (g) => g.map((x) => x[0] ? x[0].toUpperCase() + "." : "").join(" ");
const nameOf = (n, style) => { const { family, given } = parts(n); if (!given.length) return family;
  if (style === "Vancouver") return `${family} ${given.map((x) => x[0]?.toUpperCase() || "").join("")}`;
  if (style === "IEEE") return `${initials(given)} ${family}`.trim();
  return `${family}, ${initials(given)}`.trim(); };
// v2.31 authors saved as one line of text ("Ibrahim U; Garba S") are split too, so they are never lost.
export const authorsOf = (a) => (Array.isArray(a) ? a : String(a || "").split(/\s*;\s*|\s+and\s+|,(?=\s*[A-Z][^,]{1,40}(?:,|$))/)).map((x) => String(x).trim()).filter(Boolean);
const list = (a, style) => { const n = authorsOf(a).map((x) => nameOf(x, style)); if (!n.length) return "Anonymous";
  if (n.length === 1) return n[0]; if (style === "Vancouver") return n.join(", "); if (style === "Harvard" || style === "MLA") return n.length > 3 ? `${n[0]} et al.` : n.slice(0, -1).join(", ") + " and " + n.at(-1);
  return n.slice(0, -1).join(", ") + ", & " + n.at(-1); };

export function reference(src, style = "APA7") {
  const d = src.data || {}, a = d.authors || [], y = d.year || "n.d.", t = (src.title || d.title || "").replace(/\.$/, ""), j = d.venue || "", doi = d.doi ? `https://doi.org/${d.doi}` : "";
  const au = list(a, style);
  const italic = (x) => x ? `<i>${esc(x)}</i>` : "";
  switch (style) {
    case "Harvard": return `${esc(au)} (${y}) '${esc(t)}', ${italic(j)}${j ? "." : ""} ${doi ? `Available at: ${esc(doi)}.` : ""}`.trim();
    case "IEEE": return `${esc(au)}, "${esc(t)}," ${italic(j)}${j ? ", " : ""}${y}.${doi ? ` doi: ${esc(d.doi)}.` : ""}`;
    case "MLA": return `${esc(au)}. "${esc(t)}." ${italic(j)}${j ? ", " : ""}${y}${doi ? `, ${esc(doi)}` : ""}.`;
    case "Chicago": return `${esc(au)}. "${esc(t)}." ${italic(j)}${j ? " " : ""}(${y}).${doi ? ` ${esc(doi)}.` : ""}`;
    case "Vancouver": return `${esc(au)}. ${esc(t)}. ${esc(j)}${j ? ". " : ""}${y}.${doi ? ` doi:${esc(d.doi)}` : ""}`;
    default: return `${esc(au)} (${y}). ${esc(t)}. ${italic(j)}${j ? (/\.$/.test(j) ? " " : ". ") : ""}${esc(doi)}`.trim();
  }
}
const surname = (src) => { const a = authorsOf(src.data?.authors); if (!a.length) return "Anon."; const f = parts(a[0]).family; return a.length > 2 ? `${f} et al.` : a.length === 2 ? `${f} & ${parts(a[1]).family}` : f; };
const year = (src) => src.data?.year || "n.d.";
/** Turns [S1], [S2, S3] in the text into the chosen style's in-text citations. */
export function citeText(text, sources, style) {
  return String(text || "").replace(/\[(S\d+(?:\s*[,;]\s*S\d+)*)\]/g, (m, grp) => {
    const refs = grp.split(/[,;]\s*/).map((k) => sources[Number(k.slice(1)) - 1]).filter(Boolean);
    if (!refs.length) return m;
    if (style === "IEEE" || style === "Vancouver") return `[${grp.split(/[,;]\s*/).map((k) => k.slice(1)).join(", ")}]`;
    return "(" + refs.map((r) => `${surname(r)}, ${year(r)}`).join("; ") + ")";
  });
}

const mdToHtml = (md) => {
  const lines = String(md || "").split("\n"); const out = []; let ul = false;
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\*(.+?)\*/g, "<i>$1</i>").replace(/&lt;i&gt;(.+?)&lt;\/i&gt;/g, "<i>$1</i>");
  for (const l of lines) {
    const li = /^\s*[-*]\s+(.*)/.exec(l);
    if (li) { if (!ul) { out.push("<ul>"); ul = true; } out.push(`<li>${inline(li[1])}</li>`); continue; }
    if (ul) { out.push("</ul>"); ul = false; }
    const hd = /^(#{1,4})\s+(.*)/.exec(l);
    if (hd) out.push(`<h${hd[1].length + 1}>${inline(hd[2])}</h${hd[1].length + 1}>`); else if (l.trim()) out.push(`<p>${inline(l)}</p>`);
  }
  if (ul) out.push("</ul>"); return out.join("\n");
};


export const PRINT_CSS = `body{font-family:"Times New Roman",Georgia,serif;font-size:12pt;line-height:1.6;max-width:42em;margin:2.5cm auto;color:#111}
h1{font-size:20pt;text-align:center;margin:0 0 .3em}h2{font-size:14pt;margin:1.6em 0 .4em}h3{font-size:12.5pt}.meta{text-align:center;color:#444;margin-bottom:2em}
.ref{padding-left:2em;text-indent:-2em;margin:.3em 0}
.cover{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;box-sizing:border-box;min-height:24cm;padding:2cm 1cm;margin-bottom:2em;border-bottom:1px solid #ddd}
.cover h1{margin:1.6cm 0 .4em}.cover .inst{font-size:17pt;font-weight:700;text-transform:uppercase;letter-spacing:.02em;margin-top:.5cm}.cover .dept{font-size:13pt}.cover .by{font-size:12pt;color:#333;margin-top:.5cm}.cover .q{font-style:italic;color:#444;margin-top:.4cm}
.cover img.logo{height:auto;max-height:6cm;object-fit:contain}.cover img.logo.small{width:2.6cm}.cover img.logo.medium{width:4cm}.cover img.logo.large{width:6cm}
.cover img.logo.left{align-self:flex-start}.cover img.logo.center{align-self:center}.cover img.logo.right{align-self:flex-end}
.wm{display:none}
@page{size:A4;margin:2.3cm 2.2cm}
@media print{body{margin:0;max-width:none}
.cover{page:cover;height:25cm;min-height:0;margin:0;padding:1cm;border:0;break-after:page}.cover.keep{page:auto}
.wm{display:block;position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:9;pointer-events:none;mix-blend-mode:multiply;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.wm-text{font-size:96pt;font-weight:700;white-space:nowrap;transform:translate(-50%,-50%) rotate(-35deg);color:rgba(11,27,51,.1)}.wm-text.wm-medium{color:rgba(11,27,51,.2)}
.wm-logo{width:11cm;height:auto;opacity:.1}.wm-logo.wm-medium{opacity:.2}}`;
// a CSS string for the person's own words: quotes and backslashes escaped, and "<" written as a CSS escape so nothing can close the style element
const cssStr = (t) => '"' + String(t || "").replace(/[\\"]/g, "\\$&").replace(/</g, "\\3c ").replace(/[\r\n]+/g, " ") + '"';
/**
 * The header, footer and page numbers as @page margin boxes (the way a browser prints running headers), made from the layout.
 * Kept apart from PRINT_CSS because it holds the person's own words and logo; the print frame applies it through the CSSOM.
 */
export function paperCss(l) {
  const LF = "9.5pt/1.2 \"Times New Roman\",Georgia,serif", ink = "#333", rule = ".5pt solid #9aa7b8";
  const sides = ["left", "center", "right"], hLogoH = 0.85, hLogoW = Math.min(3.2, hLogoH * ((l.logoW || 1) / (l.logoH || 1)));
  const text = { left: "", center: "", right: "" };
  const hasHeader = !!(l.headerText || (l.headerLogo && l.logo));
  let hSide = l.headerAlign; const logoSide = l.headerLogoSide;
  if (l.headerLogo && l.logo && l.headerText && hSide === logoSide && logoSide === "center") hSide = "right"; // a centred logo and centred text cannot share one spot
  const box = (kind, side, { txt = "", logo = false, line = false, num = false }) => {
    const pos = `${kind}-${side}`, parts = [];
    const content = [txt ? cssStr(txt) : "", num ? "counter(page)" : ""].filter(Boolean);
    if (txt && num) content.splice(1, 0, cssStr("   ·   "));
    parts.push(`content:${content.length ? content.join(" ") : '""'}`, `font:${LF}`, `color:${ink}`, `text-align:${side}`, `vertical-align:${kind === "top" ? "bottom" : "top"}`);
    parts.push(kind === "top" ? "padding-bottom:.3cm" : "padding-top:.3cm");
    if (line) parts.push(kind === "top" ? `border-bottom:${rule}` : `border-top:${rule}`);
    if (logo) {
      parts.push(`background:url("${l.logo}") ${side} ${kind === "top" ? "calc(100% - .3cm)" : "center"}/auto ${hLogoH}cm no-repeat`, "-webkit-print-color-adjust:exact", "print-color-adjust:exact");
      if (txt && side === "left") parts.push(`padding-left:${(hLogoW + 0.3).toFixed(2)}cm`);
      if (txt && side === "right") parts.push(`padding-right:${(hLogoW + 0.3).toFixed(2)}cm`);
    }
    return `@${pos}{${parts.join(";")}}`;
  };
  const top = hasHeader ? sides.map((side) => box("top", side, { txt: l.headerText && hSide === side ? l.headerText : "", logo: !!(l.headerLogo && l.logo && logoSide === side), line: true })).join("") : "";
  const hasFooter = !!(l.footerText || l.pageNumbers);
  const bottom = hasFooter ? sides.map((side) => box("bottom", side, { txt: l.footerText && l.footerAlign === side ? l.footerText : "", num: !!(l.pageNumbers && l.pageNumberAlign === side), line: !!l.footerText })).join("") : "";
  // the title page carries none of it when the person asked for that
  const blank = (kind) => sides.map((side) => `@${kind}-${side}{content:none;border:0;background:none}`).join("");
  const cover = hasCover(l) && l.skipTitlePage ? `@page cover{${blank("top")}${blank("bottom")}}` : "";
  return `@page{${top}${bottom}}${cover}`;
}
/** The title page and watermark of a paper, as HTML (the header, footer and page numbers are in paperCss). */
export function paperHtml(l, { title = "", question = "", user = "", field = "" } = {}) {
  const wm = l.watermark === "text" ? `<div class="wm wm-text wm-${l.watermarkStrength}">${esc(l.watermarkText || "DRAFT")}</div>` : l.watermark === "logo" && l.logo ? `<img class="wm wm-logo wm-${l.watermarkStrength}" src="${l.logo}" alt="">` : "";
  const cover = hasCover(l) ? `<section class="cover${l.skipTitlePage ? "" : " keep"}">${l.logo && l.titleLogo !== "off" ? `<img class="logo ${l.titleLogo} ${l.titleLogoSize}" src="${l.logo}" alt="">` : ""}${l.institution ? `<div class="inst">${esc(l.institution)}</div>` : ""}${l.department ? `<div class="dept">${esc(l.department)}</div>` : ""}<h1>${esc(title)}</h1>${question ? `<div class="q">${esc(question)}</div>` : ""}${user || field ? `<div class="by">${esc([user, field].filter(Boolean).join(" · "))}</div>` : ""}</section>` : "";
  return { bodyClass: "", fixed: wm, cover, css: paperCss(l) };
}

export function buildExport({ project, items, style = "APA7", user = "", declaration = "", clean = true, rtl = false, layout = null }) {
  const lay = isPlain(layout) ? null : layout;
  const sources = items.filter((i) => i.kind === "source");
  let docs = items.filter((i) => ["section", "draft"].includes(i.kind));
  // v2.50 every export goes through the paper cleaning engine: no placeholders, Simrah's notes, repeats or empty headings, and in paper order.
  const tidy = clean ? cleanPaper(docs, { project, sources }) : null;
  if (tidy) docs = tidy.sections;
  const dropRef = new Set((tidy?.refs.dupes || []).map((d) => d.source));
  const body = docs.map((d) => `<h2>${esc(d.title || "Untitled")}</h2>\n${mdToHtml(citeText(d.body, sources, style))}`).join("\n");
  const refs = sources.map((s, i) => ({ s, i, html: reference(s, style) })).filter((r) => !dropRef.has(r.s)).sort((a, b) => style === "IEEE" || style === "Vancouver" ? a.i - b.i : a.html.localeCompare(b.html));
  const refHtml = refs.length ? `<h2>References</h2>\n${refs.map((r) => `<p class="ref">${style === "IEEE" ? `[${r.i + 1}] ` : style === "Vancouver" ? `${r.i + 1}. ` : ""}${r.html}</p>`).join("\n")}` : "";
  const decl = declaration ? `<h2>Declaration of AI use</h2>\n${mdToHtml(declaration)}` : "";
  const head = lay ? paperHtml(lay, { title: project.title, question: project.question || "", user, field: project.field || "" }) : null;
  const titleBlock = head?.cover || `<h1>${esc(project.title)}</h1><div class="meta">${esc(user)}${user ? " · " : ""}${esc(project.field || "")}${project.question ? `<br><i>${esc(project.question)}</i>` : ""}</div>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(project.title)}</title><style>${PRINT_CSS}</style>${head ? `<style data-layout>${head.css}</style>` : ""}</head><body${head ? ` class="${head.bodyClass}"` : ""}>
    ${head?.fixed || ""}${titleBlock}
    ${body || "<p><i>No sections written yet.</i></p>"}\n${refHtml}\n${decl}</body></html>`;
  const md = [`# ${project.title}`, project.question ? `*${project.question}*` : "", ...docs.map((d) => `\n## ${d.title || "Untitled"}\n\n${citeText(d.body, sources, style)}`),
    refs.length ? `\n## References\n\n${refs.map((r) => `- ${r.html.replace(/<\/?i>/g, "*").replace(/&amp;/g, "&")}`).join("\n")}` : "", declaration ? `\n## Declaration of AI use\n\n${declaration}` : ""].filter(Boolean).join("\n");
  const bib = sources.map((s, i) => { const d = s.data || {}; const key = (parts(authorsOf(d.authors)[0] || "anon").family || "anon").toLowerCase().replace(/[^a-z]/g, "") + (d.year || "") + (i + 1);
    return `@article{${key},\n  title={${s.title || ""}},\n  author={${authorsOf(d.authors).join(" and ")}},\n  year={${d.year || ""}},\n  journal={${d.venue || ""}},\n  doi={${d.doi || ""}}\n}`; }).join("\n\n");
  const ris = sources.map((s) => { const d = s.data || {}; return ["TY  - JOUR", ...authorsOf(d.authors).map((a) => `AU  - ${nameOf(a, "APA7")}`), `TI  - ${s.title || ""}`, d.venue ? `JO  - ${d.venue}` : "", d.year ? `PY  - ${d.year}` : "", d.doi ? `DO  - ${d.doi}` : "", "ER  - "].filter(Boolean).join("\n"); }).join("\n\n");
  // The Word file is a real .docx built from the same sections, references and declaration.
  const docx = () => buildDocx({ rtl, layout: lay, title: project.title, author: user, subtitle: project.field || "", question: project.question || "",
    sections: docs.map((d) => ({ title: d.title, md: citeText(d.body, sources, style) })),
    refs: refs.map((r) => (style === "IEEE" ? `[${r.i + 1}] ` : style === "Vancouver" ? `${r.i + 1}. ` : "") + r.html), declaration });
  return { html, md, bib, ris, docx, tidy, counts: { sections: docs.length, sources: sources.length, words: docs.reduce((n, d) => n + String(d.body || "").split(/\s+/).filter(Boolean).length, 0) } };
}

export function download(name, mime, text) {
  // v2.32 the UTF-8 marker goes before text only; a Word file (a zip) must start with its own bytes or Word calls it corrupt.
  const url = URL.createObjectURL(typeof text === "string" ? new Blob(["﻿", text], { type: `${mime};charset=utf-8` }) : new Blob([text], { type: mime }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}
/** Print to PDF through a hidden frame, so it works inside the installed app too. */
export function printHtml(html) {
  const f = Object.assign(document.createElement("iframe"), { style: "position:fixed;right:0;bottom:0;width:0;height:0;border:0" }); document.body.append(f);
  // The app's policy blocks inline styles, so the print copy links the paper stylesheet instead. The layout's own rules (header, footer,
  // page numbers) hold the person's words and logo, so they are applied through the CSSOM, which the policy does not block.
  const layoutCss = /<style data-layout>([\s\S]*?)<\/style>/.exec(html)?.[1] || "";
  const base = html.replace(/<style data-layout>[\s\S]*?<\/style>/, "").replace(/<style>[\s\S]*?<\/style>/, '<link rel="stylesheet" href="/css/research-print.css">');
  f.contentDocument.open(); f.contentDocument.write(base); f.contentDocument.close();
  if (layoutCss) { try { const sh = new f.contentWindow.CSSStyleSheet(); sh.replaceSync(layoutCss); f.contentDocument.adoptedStyleSheets = [...f.contentDocument.adoptedStyleSheets, sh]; } catch { /* an old browser prints without the running header */ } }
  setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } finally { setTimeout(() => f.remove(), 60000); } }, 400);
}
export const fileSafe = (t) => String(t || "research").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "research";
