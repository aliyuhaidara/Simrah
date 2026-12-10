// v2.19.2 A real writing surface: what you see is what the paper looks like (headings, lists, tables, bold, italic),
// stored as clean Markdown so Simrah, the preview and the exports all agree. No symbols to type or to see.
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const inline = (s) => esc(s)
  .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
  .replace(/(^|[\s(])\*(\S(?:[^*\n]*\S)?)\*(?=[\s).,;:!?]|$)/g, "$1<em>$2</em>")
  .replace(/(^|[\s(])_(\S(?:[^_\n]*\S)?)_(?=[\s).,;:!?]|$)/g, "$1<em>$2</em>")
  .replace(/`([^`]+)`/g, "$1")
  .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, "$1");

/** Markdown (from you or from Simrah) → editable HTML. Everything is escaped first; only our own tags come out. */
export function mdToHtml(src) {
  const lines = String(src ?? "").replace(/\r/g, "").split("\n"); const out = []; let i = 0, para = [];
  const flush = () => { if (para.length) out.push(`<p>${inline(para.join(" "))}</p>`); para = []; };
  while (i < lines.length) {
    const l = lines[i], t = l.trim(); let m;
    if (!t) { flush(); i++; continue; }
    if (/^([-*_])\1{2,}$/.test(t) || /^={3,}$/.test(t)) { flush(); i++; continue; } // rules and "---" are not content
    if (/^```/.test(t)) { flush(); i++; const c = []; while (i < lines.length && !/^```/.test(lines[i].trim())) c.push(lines[i++]); i++; c.forEach((x) => x.trim() && out.push(`<p>${esc(x)}</p>`)); continue; }
    if (/^\|.*\|$/.test(t)) { flush(); const rows = []; while (i < lines.length && /^\|.*\|$/.test(lines[i].trim())) { const r = lines[i++].trim(); if (!/^\|[\s:|-]+\|$/.test(r)) rows.push(r.replace(/^\||\|$/g, "").split("|").map((c) => c.trim())); }
      if (rows.length) out.push(`<table><tbody>${rows.map((r, k) => `<tr>${r.map((c) => `<${k ? "td" : "th"}>${inline(c)}</${k ? "td" : "th"}>`).join("")}</tr>`).join("")}</tbody></table><p><br></p>`); continue; }
    if ((m = /^(#{1,6})\s+(.*)$/.exec(t))) { flush(); out.push(`<h${m[1].length <= 2 ? 2 : 3}>${inline(m[2].replace(/\*+/g, ""))}</h${m[1].length <= 2 ? 2 : 3}>`); i++; continue; }
    if ((m = /^>\s?(.*)$/.exec(t))) { flush(); out.push(`<blockquote>${inline(m[1])}</blockquote>`); i++; continue; }
    if (/^[-*•]\s+/.test(t)) { flush(); const it = []; while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) it.push(lines[i++].replace(/^\s*[-*•]\s+/, "")); out.push(`<ul>${it.map((x) => `<li>${inline(x)}</li>`).join("")}</ul>`); continue; }
    if (/^\d+[.)]\s+/.test(t)) { flush(); const it = []; while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) it.push(lines[i++].replace(/^\s*\d+[.)]\s+/, "")); out.push(`<ol>${it.map((x) => `<li>${inline(x)}</li>`).join("")}</ol>`); continue; }
    para.push(t); i++;
  }
  flush(); return out.join("") || "<p><br></p>";
}

/** The editable HTML → Markdown for saving. */
export function htmlToMd(root) {
  const txt = (n) => { let s = ""; n.childNodes.forEach((c) => { s += c.nodeType === 3 ? c.nodeValue.replace(/ /g, " ") : inl(c); }); return s; };
  const inl = (n) => {
    const tag = n.nodeName.toLowerCase(), inner = txt(n);
    if (tag === "br") return "\n";
    if (!inner.trim()) return inner;
    if (tag === "strong" || tag === "b") return `**${inner.trim()}** `.replace(/\s+$/, inner.endsWith(" ") ? " " : "");
    if (tag === "em" || tag === "i") return `*${inner.trim()}*` + (inner.endsWith(" ") ? " " : "");
    return inner;
  };
  const out = [];
  const block = (n) => {
    const tag = n.nodeName.toLowerCase();
    if (n.nodeType === 3) { const t = n.nodeValue.trim(); if (t) out.push(t); return; }
    if (n.nodeType !== 1) return;
    if (tag === "h1" || tag === "h2") return out.push(`## ${txt(n).trim()}`);
    if (/^h[3-6]$/.test(tag)) return out.push(`### ${txt(n).trim()}`);
    if (tag === "ul") return out.push([...n.children].map((li) => `- ${txt(li).trim().replace(/\n+/g, " ")}`).join("\n"));
    if (tag === "ol") return out.push([...n.children].map((li, k) => `${k + 1}. ${txt(li).trim().replace(/\n+/g, " ")}`).join("\n"));
    if (tag === "blockquote") return out.push(txt(n).trim().split("\n").map((x) => `> ${x}`).join("\n"));
    if (tag === "table") { const rows = [...n.querySelectorAll("tr")].map((r) => [...r.children].map((c) => txt(c).trim().replace(/\|/g, "/").replace(/\n+/g, " "))); if (!rows.length) return;
      const w = Math.max(...rows.map((r) => r.length)); const pad = (r) => Array.from({ length: w }, (_, k) => r[k] || "");
      return out.push([`| ${pad(rows[0]).join(" | ")} |`, `|${" --- |".repeat(w)}`, ...rows.slice(1).map((r) => `| ${pad(r).join(" | ")} |`)].join("\n")); }
    if (tag === "div" && [...n.children].some((c) => /^(p|div|h\d|ul|ol|table|blockquote)$/i.test(c.nodeName))) return n.childNodes.forEach(block);
    const t = txt(n).trim(); if (t) out.push(t);
  };
  root.childNodes.forEach(block);
  return out.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
}
/** Clean up Markdown for places that cannot render it (exports): removes the symbols, keeps the words. */
export function plain(md) {
  return String(md || "").replace(/\r/g, "").split("\n").filter((l) => !/^\s*([-*_])\1{2,}\s*$/.test(l)).join("\n").replace(/\*\*/g, "").replace(/(^|\s)\*(\S[^*\n]*\S|\S)\*(?=\s|[.,;:!?)]|$)/g, "$1$2").replace(/`/g, "");
}
