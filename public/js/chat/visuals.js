// v2.82 Pictures and diagrams inside Simrah's chat replies (see src/chatVisuals.js for what she is told):
//   [[picture: words]]  → openly licensed pictures from Wikimedia Commons, found by the server (/api/chat/free-pictures);
//   ```svg … ```        → a diagram she drew, shown as a picture. An SVG shown through <img> can't run scripts or load
//                          anything, and it is checked first, so a reply can never put live code on the page.
//   [[sticker: thanks]] → v2.84 one of Simrah's own stickers (her portrait with an expression; public/js/stickers.js).
import { h } from "../ui.js";
import { STICKERS, stickerUrl } from "../stickers.js";

const PIC = /^[ \t]*\[\[\s*(?:picture|diagram|image|photo)\s*:\s*([^\]\n]{2,140})\]\][ \t]*$/gim;
const SVG = /```[ \t]*svg[^\n]*\n([\s\S]*?)```/gi;
const OPEN_SVG = /```[ \t]*svg[^\n]*\n[\s\S]*$/i; // still being written (streaming)
const STK = /[ \t]*\[\[\s*sticker\s*:\s*([a-z]{2,20})\s*\]\][ \t]*/gi;
const MAP = /^[ \t]*\[\[\s*map\s*(?::\s*([^\]\n]{0,140}))?\]\][ \t]*$/gim;
const mark = (i) => `\n\nSIMRAHVISUAL${i}X\n\n`;

/** Takes the visuals out of a reply's text and leaves a marker paragraph where each one goes. */
export function takeVisuals(text) {
  const figs = [];
  let s = String(text || "").replace(SVG, (_, code) => { figs.push({ svg: code.trim() }); return mark(figs.length - 1); });
  s = s.replace(OPEN_SVG, () => { figs.push({ drawing: true }); return mark(figs.length - 1); });
  s = s.replace(MAP, (_, q) => { const w = String(q || "").trim(), n = /^(?:near|nearest|closest|nearby)\s+(.+)$/i.exec(w); figs.push({ map: n ? { near: n[1] } : w ? { go: w.replace(/^(?:directions? to|navigate to|route to)\s+/i, "") } : {} }); return mark(figs.length - 1); });
  s = s.replace(PIC, (_, q) => { figs.push({ q: q.trim() }); return mark(figs.length - 1); });
  s = s.replace(STK, (_, id) => { const st = STICKERS.find((x) => x.id === id.toLowerCase()); if (!st) return ""; figs.push({ sticker: st }); return mark(figs.length - 1); });
  return { text: s, figs };
}

/** A drawn diagram, or null when it isn't a clean, self-contained SVG. */
export function safeSvg(code) {
  const s = String(code || "").trim();
  if (!/^<svg[\s>]/i.test(s) || !/<\/svg>\s*$/i.test(s) || s.length > 60000) return null;
  if (/<script|<foreignObject|\son[a-z]+\s*=|javascript:|<iframe|<object|<embed|(?:href|src)\s*=\s*["'](?!#)|@import|url\(\s*["']?(?!#)/i.test(s)) return null;
  const withNs = /xmlns=/.test(s) ? s : s.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(withNs)}`;
}

const found = new Map(); // search words → pictures, so a reply that is drawn again doesn't search again
function pictures(api, q) {
  if (!found.has(q)) found.set(q, api.get(`/api/chat/free-pictures?q=${encodeURIComponent(q)}`, { quiet: true, noOffline: true }).then((r) => r.items || r.pics || []).catch(() => []));
  return found.get(q);
}

function figureFor(f, api) {
  if (f.sticker) return h("img", { class: "ch-sticker", src: stickerUrl(f.sticker.id), alt: `Simrah: ${f.sticker.text}`, title: f.sticker.text, width: 140, height: 140, loading: "lazy" });
  if (f.map) { const box = h("div", { class: "ch-vis ch-vis-wait" }, "Opening the map…"); import("../views/maps.js").then((m) => box.replaceWith(m.mapCard({ ...f.map, compact: true }).el)).catch(() => box.replaceWith(h("a", { href: "/maps", "data-link": "" }, "Open Maps"))); return box; }
  if (f.drawing) return h("div", { class: "ch-vis ch-vis-wait" }, "Drawing the diagram…");
  if (f.svg !== undefined) {
    const url = safeSvg(f.svg);
    if (!url) return h("div", { class: "ch-vis ch-vis-wait" }, "This diagram couldn't be shown.");
    return h("figure", { class: "ch-vis" }, h("img", { src: url, alt: "Diagram drawn by Simrah", loading: "lazy" }),
      h("figcaption", null, h("a", { href: url, download: "simrah-diagram.svg" }, "Save the diagram")));
  }
  const box = h("div", { class: "ch-vis ch-vis-wait" }, `Finding a picture: ${f.q}…`);
  pictures(api, f.q).then((items) => {
    const list = items.filter((p) => p.url).slice(0, 2);
    if (!list.length) { box.replaceWith(h("p", { class: "ch-vis-none muted small" }, `No free picture found for “${f.q}”.`)); return; }
    box.replaceWith(h("div", { class: "ch-pics ch-vis-pics" }, list.map((p) => h("figure", null,
      h("a", { href: p.full || p.url, target: "_blank", rel: "noopener" }, h("img", { src: p.url, alt: p.title || f.q, loading: "lazy", decoding: "async" })),
      h("figcaption", null, p.source ? h("a", { href: p.source, target: "_blank", rel: "noopener" }, p.credit || "Wikimedia Commons") : p.credit || "Wikimedia Commons")))));
  });
  return box;
}

/** Puts each visual where its marker paragraph is. */
export function placeVisuals(el, figs, api) {
  if (!figs.length) return el;
  for (const p of [...el.querySelectorAll("p")]) {
    const m = /^\s*SIMRAHVISUAL(\d+)X\s*$/.exec(p.textContent || "");
    if (m && figs[+m[1]]) p.replaceWith(figureFor(figs[+m[1]], api));
  }
  return el;
}

/** The reply as plain text for copying, reading aloud or a document: a picture line becomes its words. */
export const visualsAsText = (text) => String(text || "").replace(SVG, "").replace(STK, (_, id) => { const st = STICKERS.find((x) => x.id === id.toLowerCase()); return st ? ` ${st.emoji} ` : ""; }).replace(MAP, (_, q) => `(Map${q ? `: ${String(q).trim()}` : ""})`).replace(PIC, (_, q) => `(Picture: ${q.trim()})`);
