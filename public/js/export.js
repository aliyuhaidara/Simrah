// v1.14 Save or copy anything Simrah writes: a branded PDF, a Word document, or text to paste.
// Everything is made on the phone from what is on the screen, so exporting costs no AI and works offline once the
// fonts have been fetched. The PDF and Word builders are loaded only when a learner asks for one.
import { CAPTION, LOGO, picture } from "./poweredBy.js";
import { state } from "./main.js";
import { h, icon, md, sheet, toast } from "./ui.js";

/* ---------- what is on the screen, as a list of blocks ---------- */
// Blocks: {t:"h", level, runs} {t:"p", runs, tone?, indent?} {t:"li", runs, ordered, n, depth} {t:"code", text}
// {t:"table", rows:[{head, cells:[runs]}]} {t:"hr"} {t:"who", name}. Runs: {text, b, i, code, mark, s, href} or {br:true}.
const BLOCK_TAGS = new Set("P DIV SECTION ARTICLE HEADER FOOTER MAIN ASIDE NAV DETAILS SUMMARY UL OL LI TABLE PRE BLOCKQUOTE H1 H2 H3 H4 H5 H6 HR FIGURE FIGCAPTION DL DT DD".split(" "));
const SKIP_TAGS = new Set("BUTTON INPUT TEXTAREA SELECT SVG IMG FORM SCRIPT STYLE CANVAS VIDEO AUDIO NOSCRIPT PROGRESS TEMPLATE".split(" "));
// Buttons, navigation and progress bars are part of the screen, not of what Simrah wrote.
const SKIP_CLASSES = ["no-export", "bar", "typing", "dots3", "export-tools", "mm-actions", "share-strip", "tk-mic", "btn", "icon-btn", "explain-chips", "tt-link", "challenge-cta", "engine-note", "solve-follow", "composer", "ring", "mastery"];

const tagOf = (el) => el.tagName.toUpperCase();
function skipped(el) {
  if (SKIP_TAGS.has(tagOf(el)) || el.hidden || el.getAttribute("aria-hidden") === "true") return true;
  return SKIP_CLASSES.some((c) => el.classList.contains(c));
}
function displayOf(el) {
  return el.isConnected ? getComputedStyle(el).display : "";
}
function isBlock(el) {
  return BLOCK_TAGS.has(tagOf(el)) || /^(block|flex|grid|list-item|table)$/.test(displayOf(el));
}

/** Whitespace tidied and neighbours with the same look merged, so each block reads as written. */
function tidy(runs) {
  const out = [];
  for (const r of runs) {
    if (r.br) { if (out.length && !out[out.length - 1].br) out.push({ br: true }); continue; }
    let text = r.pre ? r.text : String(r.text).replace(/\s+/g, " ");
    const prev = out[out.length - 1];
    if (!prev || prev.br || /\s$/.test(prev.text)) text = text.replace(/^ /, "");
    if (!text) continue;
    const same = prev && !prev.br && ["b", "i", "code", "mark", "s", "href"].every((k) => (prev[k] || false) === (r[k] || false));
    if (same) prev.text += text;
    else { const { pre, ...rest } = r; out.push({ ...rest, text }); }
  }
  while (out.length && out[out.length - 1].br) out.pop();
  const last = out[out.length - 1];
  if (last) last.text = last.text.replace(/\s+$/, "");
  return out.filter((r) => r.br || r.text);
}

function inlineInto(el, buf, style) {
  const tag = tagOf(el);
  if (tag === "BR") return buf.push({ br: true });
  const st = { ...style };
  if (tag === "B" || tag === "STRONG") st.b = true;
  if (tag === "EM" || tag === "I") st.i = true;
  if (tag === "CODE" || tag === "KBD") st.code = true;
  if (tag === "MARK") st.mark = true;
  if (tag === "S" || tag === "DEL") st.s = true;
  if (tag === "A" && /^(https?:|mailto:)/.test(el.href || "")) st.href = el.href;
  const display = displayOf(el);
  const blocky = /^(block|flex|grid|list-item)$/.test(display);
  if (blocky && buf.length) buf.push({ br: true });
  if (el.classList.contains("chip") && el.previousElementSibling?.classList.contains("chip")) buf.push({ text: " · " });
  for (const n of el.childNodes) {
    if (n.nodeType === 3) buf.push({ text: n.nodeValue, ...st });
    else if (n.nodeType === 1 && !skipped(n)) inlineInto(n, buf, st);
  }
  if (/^inline-(block|flex|grid)$/.test(display)) buf.push({ text: " " });
}

function walk(el, out, as, depth) {
  let buf = [];
  let first = true;
  const flush = () => {
    const runs = tidy(buf);
    buf = [];
    if (!runs.length) return;
    if (as.t === "li" && !first) out.push({ t: "p", runs, indent: as.depth + 1 });
    else out.push({ ...as, runs });
    first = false;
  };
  for (const n of el.childNodes) {
    if (n.nodeType === 3) { buf.push({ text: n.nodeValue }); continue; }
    if (n.nodeType !== 1 || skipped(n)) continue;
    if (!isBlock(n)) { inlineInto(n, buf, {}); continue; }
    flush();
    if (as.t === "li") first = false;
    blockOf(n, out, as, depth);
  }
  flush();
}

function blockOf(el, out, as, depth) {
  const tag = tagOf(el);
  if (/^H[12]$/.test(tag)) return walk(el, out, { t: "h", level: 2 }, depth);
  if (tag === "H3") return walk(el, out, { t: "h", level: 3 }, depth);
  if (/^H[4-6]$/.test(tag) || tag === "SUMMARY" || tag === "DT") return walk(el, out, { t: "h", level: 4 }, depth);
  if (tag === "UL" || tag === "OL") {
    const inList = as.t === "li";
    const d = inList ? as.depth + 1 : depth;
    let n = Number(el.getAttribute("start")) || 1;
    for (const li of el.children) {
      if (tagOf(li) !== "LI" || skipped(li)) continue;
      walk(li, out, { t: "li", ordered: tag === "OL", n: n++, depth: d }, d);
    }
    return;
  }
  if (tag === "PRE") return out.push({ t: "code", text: el.textContent.replace(/\n+$/, "") });
  if (tag === "HR") return out.push({ t: "hr" });
  if (tag === "BLOCKQUOTE") return walk(el, out, { t: "p", tone: "quote" }, depth);
  if (tag === "TABLE") {
    const rows = [];
    for (const tr of el.querySelectorAll("tr")) {
      const cells = [...tr.children].filter((c) => /^T[HD]$/.test(tagOf(c)));
      if (!cells.length) continue;
      rows.push({ head: tagOf(tr.parentElement) === "THEAD" || cells.every((c) => tagOf(c) === "TH"), cells: cells.map(cellRuns) });
    }
    if (rows.length) out.push({ t: "table", rows });
    return;
  }
  if (as.t === "li") return walk(el, out, { t: "p", indent: as.depth + 1 }, depth);
  if (as.t === "h") return walk(el, out, as, depth);
  return walk(el, out, as.tone ? { t: "p", tone: as.tone } : { t: "p" }, depth);
}

function cellRuns(cell) {
  const parts = [];
  walk(cell, parts, { t: "p" }, 0);
  return parts.flatMap((b, i) => [...(i ? [{ br: true }] : []), ...(b.runs || [{ text: b.text || "" }])]);
}

/** Blocks from a part of the page (or a detached element, such as rendered Markdown). */
export function domBlocks(el) {
  const out = [];
  if (el) walk(el, out, { t: "p" }, 0);
  return out;
}
/** Blocks from several parts of the page, in order (nulls are ignored). */
export function nodesBlocks(...nodes) {
  const out = [];
  walk({ childNodes: nodes.flat(Infinity).filter(Boolean) }, out, { t: "p" }, 0);
  return out;
}
/** Blocks from Markdown, the way Simrah writes. */
export function mdBlocks(src) {
  const div = document.createElement("div");
  div.innerHTML = md(src || ""); // md() escapes everything first, so this holds only our own tags
  return domBlocks(div);
}
/** A conversation: who said what, with the learner's words tinted. */
export function chatBlocks(messages, { you = "You" } = {}) {
  const bot = state.config?.assistantName || "Simrah";
  return messages.flatMap((m) => m.role === "user"
    ? [{ t: "who", name: you }, { t: "p", tone: "you", runs: String(m.content || "").split("\n").flatMap((line, i) => [...(i ? [{ br: true }] : []), { text: line }]) }]
    : [{ t: "who", name: bot }, ...mdBlocks(m.content)]);
}
export const heading = (text, level = 2) => ({ t: "h", level, runs: [{ text }] });
export const para = (text, extra = {}) => ({ t: "p", runs: [{ text: String(text ?? "") }], ...extra });

/* ---------- text to paste (WhatsApp-friendly) ---------- */
const runsText = (runs, rich) => (runs || []).map((r) => {
  if (r.br) return "\n";
  if (rich && r.b && r.text.trim() && !/\*/.test(r.text)) return r.text.replace(/^(\s*)(.*?)(\s*)$/, "$1*$2*$3");
  return r.text;
}).join("");

export function plainText(doc, { rich = true, footer = true } = {}) {
  const out = [];
  const add = (s, gap = true) => { if (gap && out.length && out[out.length - 1] !== "") out.push(""); out.push(s); };
  if (doc.title) add(rich ? `*${doc.title.replace(/\*/g, "")}*` : doc.title);
  let lastList = false;
  for (const b of doc.blocks) {
    const isList = b.t === "li";
    if (b.t === "h") add(rich ? `*${runsText(b.runs).replace(/\*/g, "")}*` : runsText(b.runs).toUpperCase());
    else if (b.t === "li") add("  ".repeat(b.depth) + (b.ordered ? `${b.n}. ` : "• ") + runsText(b.runs, rich), !lastList);
    else if (b.t === "p") add((b.tone === "quote" ? "> " : "") + (b.indent ? "  ".repeat(b.indent) : "") + runsText(b.runs, rich), !(lastList && b.indent));
    else if (b.t === "code") add("```\n" + b.text + "\n```");
    else if (b.t === "table") add(b.rows.map((r) => r.cells.map((c) => runsText(c).replace(/\n/g, " ")).join(" | ")).join("\n"));
    else if (b.t === "who") add(rich ? `*${b.name}:*` : `${b.name}:`);
    else if (b.t === "hr") add("———");
    if (b.t === "who") out.push("\u0000"); // the message follows its name directly
    lastList = isList || (lastList && b.t === "p" && b.indent);
  }
  let text = out.join("\n").replace(/\u0000\n\n?/g, "").replace(/\n{3,}/g, "\n\n").trim();
  if (footer) text += `\n\n— ${state.config?.appName || "Simrah"}${location?.origin ? ` · ${location.origin}` : ""}`;
  return text;
}

/* ---------- the learner's design choices ---------- */
export const THEMES = {
  simrah: { label: "Simrah blue", main: "#0879b9", dark: "#062a4a", soft: "#e3f1f9", accent: "#edab72" },
  teal: { label: "Teal", main: "#0f8f8a", dark: "#073b3a", soft: "#e0f4f2", accent: "#edab72" },
  plum: { label: "Plum", main: "#7a3e9d", dark: "#34174a", soft: "#f1e8f7", accent: "#f0b45c" },
  forest: { label: "Green", main: "#2e7d4f", dark: "#123524", soft: "#e5f3ea", accent: "#e9b949" },
  sunset: { label: "Sunset", main: "#c2552d", dark: "#4a1d10", soft: "#fbebe4", accent: "#f2b33d" },
  ink: { label: "Charcoal", main: "#37474f", dark: "#1b2327", soft: "#eceff1", accent: "#edab72" },
  ocean: { label: "Ocean", main: "#176b87", dark: "#103847", soft: "#e3f4f8", accent: "#77d5c6" },
  rose: { label: "Rose", main: "#ad4b73", dark: "#492537", soft: "#faeaf1", accent: "#efb6ca" },
  amber: { label: "Amber", main: "#a26116", dark: "#492d13", soft: "#fcf0dc", accent: "#e7b851" },
  lavender: { label: "Lavender", main: "#6750a4", dark: "#30245b", soft: "#eeeafb", accent: "#c8b5ff" },
  mint: { label: "Mint", main: "#27866f", dark: "#163d35", soft: "#e5f5ee", accent: "#8bd3aa" },
  burgundy: { label: "Burgundy", main: "#8b3149", dark: "#3f1723", soft: "#f8e9ed", accent: "#e6ae79" },
};
const PREF_KEY = "simrah-export";
export function prefs() {
  let p = {};
  try { p = JSON.parse(localStorage.getItem(PREF_KEY) || "{}"); } catch { /* private window */ }
  return { theme: THEMES[p.theme] ? p.theme : "simrah", paper: ["a5", "letter"].includes(p.paper) ? p.paper : "a4", orientation: p.orientation === "landscape" ? "landscape" : "portrait", size: ["large", "compact"].includes(p.size) ? p.size : "standard", name: p.name !== false, notes: !!p.notes,
    layout: ["airy", "compact"].includes(p.layout) ? p.layout : "standard", frame: p.frame === "line" ? "line" : "none", background: /^#[0-9a-f]{6}$/i.test(p.background || "") ? p.background : "#ffffff", brand: state.user?.role === "admin" ? p.brand !== false : true };
}
function savePrefs(p) {
  try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch { /* fine */ }
}

/** Everything the builders need besides the blocks: names, date and the chosen design. */
export function docMeta(doc, p = prefs()) {
  const now = new Date();
  return {
    ...doc,
    app: state.config?.appName || "Simrah",
    bot: state.config?.assistantName || "Simrah",
    learner: p.name ? state.user?.name || "" : "",
    date: now.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }),
    site: location.host,
    theme: THEMES[p.theme],
    paper: p.paper,
    size: p.size,
    layout: p.layout,
    frame: p.frame,
    background: p.background,
    brand: state.user?.role === "admin" ? p.brand : true,
    orientation: p.orientation,
    notes: p.notes,
  };
}

const fileName = (title, ext) => `Simrah - ${String(title || "Notes").replace(/[\\/:*?"<>|#%\n\r\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 70) || "Notes"}.${ext}`;
function colorLight(hex) {
  const n = Number.parseInt(String(hex).replace("#", ""), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((x) => { x /= 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; });
  return .2126 * r + .7152 * g + .0722 * b > .42;
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = h("a", { href: url, download: name, style: { display: "none" } });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast("Copied. Paste it anywhere"); return true; }
  catch { toast("Couldn't copy. Use Save as Word instead.", "error"); return false; }
}

/** Builds the file. `kind` is "pdf" or "docx". */
export async function makeFile(doc, kind, p = prefs()) {
  const meta = docMeta(doc, p);
  const mod = kind === "pdf" ? await import("./export-pdf.js") : await import("./export-docx.js");
  const blob = await mod.build(meta);
  return new File([blob], fileName(doc.title, kind), { type: blob.type });
}

async function makePicture(doc, p) {
  const theme = THEMES[p.theme] || THEMES.simrah;
  const background = p.background || "#ffffff";
  const light = colorLight(background);
  const width = p.orientation === "landscape" ? 1600 : 1200;
  const pad = 86, inner = width - pad * 2;
  const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d");
  const base = p.size === "large" ? 34 : p.size === "compact" ? 25 : 29;
  const blocks = (doc.blocks || []).map((b) => ({ type: b.t, text: b.t === "li" ? `${b.ordered ? `${b.n}.` : "•"} ${runsText(b.runs)}` : b.t === "table" ? b.rows.map((r) => r.cells.map((c) => runsText(c)).join("   ·   ")).join("\n") : b.t === "who" ? `${b.name}:` : b.t === "code" ? b.text : runsText(b.runs) })).filter((b) => b.text);
  const measureCanvas = document.createElement("canvas"), measure = measureCanvas.getContext("2d");
  let y = doc.subtitle ? 310 : 260; const lines = [];
  const wrap = (text, font, max) => {
    measure.font = font; const out = [];
    for (const paragraph of String(text).split("\n")) {
      let line = "";
      for (const word of paragraph.split(/\s+/)) {
        const test = line ? `${line} ${word}` : word;
        if (line && measure.measureText(test).width > max) { out.push(line); line = word; } else line = test;
      }
      if (line) out.push(line);
      if (!paragraph) out.push("");
    }
    return out;
  };
  for (const block of blocks) {
    const heading = block.type === "h" || block.type === "who";
    const fontSize = heading ? base + 5 : base;
    const font = `${heading ? "700" : "400"} ${fontSize}px ${block.type === "code" ? "monospace" : "system-ui, sans-serif"}`;
    const wrapped = wrap(block.text, font, inner - (block.type === "li" ? 26 : 0));
    lines.push({ type: block.type, font, size: fontSize, lines: wrapped, y });
    y += wrapped.length * fontSize * (p.layout === "compact" ? 1.35 : p.layout === "airy" ? 1.75 : 1.55) + (heading ? 26 : 18);
  }
  if (p.notes) y += 170;
  const height = Math.max(p.orientation === "landscape" ? 1200 : 1500, Math.min(12000, y + 130));
  canvas.width = width; canvas.height = height;
  ctx.fillStyle = background; ctx.fillRect(0, 0, width, height);
  if (p.frame === "line") { ctx.strokeStyle = theme.main; ctx.lineWidth = 3; ctx.strokeRect(28, 28, width - 56, height - 56); }
  ctx.fillStyle = theme.dark; ctx.fillRect(0, 0, width, 174);
  if (state.user?.role !== "admin" || p.brand) {
    const gx = 56, gy = 50; const gradient = ctx.createLinearGradient(gx, gy, gx + 70, gy + 70); gradient.addColorStop(0, "#0a3b61"); gradient.addColorStop(1, "#12a5a7");
    ctx.fillStyle = gradient; ctx.fillRect(gx, gy, 70, 70);
    ctx.fillStyle = "#fff"; ctx.font = "800 48px system-ui"; ctx.fillText("S", gx + 21, gy + 52);
    ctx.font = "700 27px system-ui"; ctx.fillText(state.config?.appName || "Simrah", 146, 86);
    ctx.font = "500 19px system-ui"; ctx.fillStyle = "#d9e8f3"; ctx.fillText("STUDY NOTES", 146, 119);
  } else { ctx.font = "700 30px system-ui"; ctx.fillStyle = "#fff"; ctx.fillText(doc.title || "Study notes", 56, 104); }
  ctx.fillStyle = light ? theme.main : theme.accent; ctx.font = `800 ${base + 18}px system-ui`; ctx.fillText(doc.title || "Study notes", pad, 230, inner);
  if (doc.subtitle) { ctx.fillStyle = light ? "#65717d" : "#d1d5db"; ctx.font = `400 ${base - 3}px system-ui`; ctx.fillText(String(doc.subtitle).slice(0, 120), pad, 270, inner); }
  for (const block of lines) {
    let at = block.y;
    const isHeading = block.type === "h" || block.type === "who";
    ctx.font = block.font; ctx.fillStyle = isHeading ? (light ? theme.dark : theme.accent) : block.type === "code" ? (light ? "#354453" : "#e2e8f0") : (light ? "#27323c" : "#f8fafc");
    for (const line of block.lines) { ctx.fillText(line, pad + (block.type === "li" ? 24 : 0), at, inner - 24); at += block.size * (p.layout === "compact" ? 1.35 : p.layout === "airy" ? 1.75 : 1.55); }
  }
  if (p.notes) { ctx.strokeStyle = light ? "#d5dce4" : "#64748b"; ctx.lineWidth = 2; for (let i=0;i<4;i++){ const yy=height-300+i*38; ctx.beginPath(); ctx.moveTo(pad,yy); ctx.lineTo(width-pad,yy); ctx.stroke(); } }
  if (state.user?.role !== "admin" || p.brand) { ctx.fillStyle = theme.dark; ctx.fillRect(0,height-74,width,74); ctx.fillStyle="#fff"; ctx.font="600 21px system-ui"; ctx.fillText(`Made with ${state.config?.appName || "Simrah"}  ·  ${CAPTION}`,pad,height-29); const lg = await picture(LOGO.tab), lh = 52, lw = lh / LOGO.tabRatio; if (lg) ctx.drawImage(lg, width - pad - lw, height - 63, lw, lh); }
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Couldn't make the picture. Try a shorter selection.");
  return new File([blob], fileName(doc.title, "png"), { type: "image/png" });
}

/**
 * The "Save or copy" sheet. `getDoc` returns {title, kind, blocks}; it is called when the sheet opens, so it reads the
 * screen as it is then (a chat that has grown, a result that just arrived).
 */
export function openExport(getDoc, { only } = {}) {
  let doc;
  try { doc = typeof getDoc === "function" ? getDoc() : getDoc; } catch (e) { return toast(e.message || "Nothing to save yet."); }
  if (!doc?.blocks?.length) return toast("Nothing to save yet.");
  const p = prefs();
  const canRemoveBrand = state.user?.role === "admin";
  return sheet("Save or copy", (close) => {
    const status = h("div", { class: "ex-status", "aria-live": "polite" });
    const swatches = h("div", { class: "ex-swatches", role: "radiogroup", "aria-label": "Colour" });
    const drawSwatches = () => swatches.replaceChildren(...Object.entries(THEMES).map(([id, t]) => h("button", {
      type: "button", class: "ex-swatch" + (p.theme === id ? " on" : ""), role: "radio", "aria-checked": String(p.theme === id), title: t.label, "aria-label": t.label,
      style: { "--c": t.main, "--d": t.dark }, onclick: () => { p.theme = id; savePrefs(p); drawSwatches(); preview(); },
    })));
    const seg = (label, key, options) => {
      const box = h("div", { class: "ex-seg", role: "radiogroup", "aria-label": label });
      const draw = () => box.replaceChildren(...options.map(([v, l]) => h("button", { type: "button", role: "radio", "aria-checked": String(p[key] === v), class: p[key] === v ? "on" : "", onclick: () => { p[key] = v; savePrefs(p); draw(); preview(); } }, l)));
      draw();
      return h("div", { class: "ex-opt" }, h("small", null, label), box);
    };
    const check = (label, key) => {
      const box = h("input", { type: "checkbox", checked: p[key] });
      box.addEventListener("change", () => { p[key] = box.checked; savePrefs(p); preview(); });
      return h("label", { class: "ex-check" }, box, h("span", null, label));
    };
    // A small picture of the first page, so the learner sees their design choices before saving.
    const mini = h("div", { class: "ex-mini", "aria-hidden": "true" });
    function preview() {
      const t = THEMES[p.theme];
      mini.style.setProperty("--c", t.main);
      mini.style.setProperty("--d", t.dark);
      mini.style.setProperty("--a", t.accent);
      mini.style.backgroundColor = p.background;
    mini.classList.toggle("letter", p.paper === "letter");
    mini.classList.toggle("landscape", p.orientation === "landscape");
      mini.classList.toggle("large", p.size === "large");
      mini.classList.toggle("small", p.size === "compact");
      mini.classList.toggle("framed", p.frame === "line");
      mini.classList.toggle("compact", p.layout === "compact");
      mini.replaceChildren(
        h("div", { class: "ex-mini-band" }, p.brand ? h("img", { src: "/brand/mark.svg?v=4", alt: "" }) : null, h("b", null, p.brand ? docMeta(doc, p).app : doc.title), h("small", null, doc.kind || "")),
        h("div", { class: "ex-mini-title" }, doc.title),
        p.name && state.user?.name ? h("div", { class: "ex-mini-meta" }, `Prepared for ${state.user.name}`) : h("div", { class: "ex-mini-meta" }, new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })),
        h("i", { class: "ex-mini-rule" }),
        ...[90, 100, 75, 95, 60].map((w) => h("i", { class: "ex-mini-line", style: { width: w + "%" } })),
        p.notes ? h("div", { class: "ex-mini-notes" }, h("small", null, "My notes"), h("i"), h("i")) : null,
        h("div", { class: "ex-mini-foot" }, p.brand ? h("img", { src: "/brand/haidar-badge-128.webp?v=300", alt: "" }) : null, p.brand ? h("img", { class: "ex-mini-logo", src: "/brand/haidar-logo-wide.webp?v=300", alt: "" }) : null, h("i")));
    }
    preview();
    drawSwatches();

    const busy = (btn, on, label) => { btn.disabled = on; if (label) btn.querySelector("span").textContent = label; };
    const make = (kind) => async (e) => {
      const btn = e.currentTarget;
      const label = btn.querySelector("span").textContent;
      busy(btn, true, kind === "pdf" ? "Making your PDF…" : kind === "docx" ? "Making your Word file…" : "Making your picture…");
      try {
        const file = kind === "picture" ? await makePicture(doc, p) : await makeFile(doc, kind, p);
        download(file, file.name);
        const canShare = !!navigator.canShare?.({ files: [file] });
        status.replaceChildren(h("div", { class: "notice good small" }, icon("check"), h("span", null, h("b", null, file.name), " is in your downloads.")),
          canShare ? h("button", { class: "btn soft small block", type: "button", onclick: () => navigator.share({ files: [file], title: doc.title }).catch(() => {}) }, icon("share"), "Send it (WhatsApp, email, Drive…)") : null);
      } catch (err) {
        console.error(err);
        status.replaceChildren(h("p", { class: "notice small" }, err.message || "Couldn't make the file. Please try again."));
      } finally { busy(btn, false, label); }
    };
    const big = (ic, title, sub, onclick, cls = "") => h("button", { class: "ex-choice " + cls, type: "button", onclick }, h("i", { class: "ex-ico" }, icon(ic)), h("span", null, title), h("small", null, sub));
    return h("div", { class: "ex-sheet" },
      h("p", { class: "small muted", style: { margin: "0 0 12px" } }, h("b", null, doc.title), doc.kind ? ` · ${doc.kind}` : ""),
      h("div", { class: "ex-choices" },
        only === "docx" || only === "picture" ? null : big("file", "PDF", "Simrah design, ready to print or send", make("pdf"), "pdf"),
        only === "pdf" || only === "picture" ? null : big("paper", "Word", "Edit it in Word or Google Docs", make("docx"), "docx"),
        !only || only === "picture" ? big("image", "Picture", "A shareable Simrah image for your phone", make("picture"), "picture") : null,
        only ? null : big("copy", "Copy text", "Paste into WhatsApp, notes or email", async () => { if (await copyText(plainText(doc))) close(true); })),
      status,
      h("details", { class: "ex-design" }, h("summary", null, icon("palette"), " Design"),
        h("div", { class: "ex-design-body" },
          mini,
          h("div", { class: "ex-opts" },
            h("div", { class: "ex-opt" }, h("small", null, "Colour"), swatches),
            h("label", { class: "ex-opt" }, h("small", null, "Custom page background"), h("input", { class: "ex-color-input", type: "color", value: p.background, "aria-label": "Custom page background" , oninput: (e) => { p.background = e.target.value; savePrefs(p); preview(); } })),
            seg("Paper", "paper", [["a4", "A4"], ["a5", "A5"], ["letter", "Letter"]]),
            seg("Page direction", "orientation", [["portrait", "Portrait"], ["landscape", "Landscape"]]),
            seg("Text size", "size", [["compact", "Compact"], ["standard", "Standard"], ["large", "Large"]]),
            seg("Spacing", "layout", [["compact", "Compact"], ["standard", "Balanced"], ["airy", "Airy"]]),
            seg("Page frame", "frame", [["none", "None"], ["line", "Fine border"]]),
            check("Put my name on it", "name"),
            check("Add space for my notes", "notes"),
            canRemoveBrand ? check("Keep Simrah branding", "brand") : h("label", { class: "ex-check ex-brand-locked" }, h("input", { type: "checkbox", checked: true, disabled: true }), h("span", null, "Simrah branding is included"))))),
      h("p", { class: "tiny muted", style: { margin: "12px 0 0" } }, "Made on your phone: nothing is sent anywhere."));
  });
}

/** A "Save or copy" button for a whole page or result. */
export function exportButton(getDoc, { label = "Save or copy", cls = "btn soft small", only } = {}) {
  return h("button", { class: cls + " export-btn no-export", type: "button", title: "Save as PDF or Word, or copy", "aria-label": label || "Save as PDF or Word, or copy", onclick: () => openExport(getDoc, { only }) }, icon("download"), label || null);
}

/** Copy and Save under one answer (chat bubbles). */
export function answerTools(getDoc) {
  const copy = h("button", { class: "ex-tool", type: "button", "aria-label": "Copy", title: "Copy" }, icon("copy"), h("span", null, "Copy"));
  copy.addEventListener("click", () => {
    const d = getDoc();
    copyText(plainText({ ...d, title: "" }, { footer: false }));
  });
  const save = h("button", { class: "ex-tool", type: "button", "aria-label": "Save as PDF or Word", title: "Save as PDF or Word" }, icon("download"), h("span", null, "PDF / Word"));
  save.addEventListener("click", () => openExport(getDoc));
  return h("div", { class: "export-tools" }, copy, save);
}
