// v1.14 The Simrah PDF: a real PDF file made on the phone, with the app's own font (Inter) embedded, the Simrah band
// on the first page, and the Haidar IT Solutions sticker in the footer of every page. No library: the fonts are read
// here and written into the file, so copy and search work in any PDF reader.
// renderPdf() takes everything it needs as arguments, so it also runs under Node for the tests.

import { BADGE, CAPTION, LOGO, SITE, slogan } from "./poweredBy.js";
const FONT_FILES = {
  regular: "/fonts/simrah-inter-regular.ttf",
  bold: "/fonts/simrah-inter-bold.ttf",
  italic: "/fonts/simrah-inter-italic.ttf",
  symbols: "/fonts/simrah-symbols.ttf",
  mono: "/fonts/simrah-mono.ttf",
};
const FONT_NAMES = { regular: "Inter-Regular", bold: "Inter-Bold", italic: "Inter-Italic", symbols: "DejaVuSans-Symbols", mono: "DejaVuSansMono" };
const PAPER = { a4: [595.28, 841.89], a5: [419.53, 595.28], letter: [612, 792] };

/* ---------- reading a TrueType font ---------- */
export function parseTTF(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tables = {};
  for (let i = 0, n = dv.getUint16(4); i < n; i++) {
    const at = 12 + i * 16;
    const tag = String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
    tables[tag] = { off: dv.getUint32(at + 8), len: dv.getUint32(at + 12) };
  }
  const head = tables.head.off, hhea = tables.hhea.off, hmtx = tables.hmtx.off;
  const upm = dv.getUint16(head + 18);
  const nH = dv.getUint16(hhea + 34);
  const numGlyphs = dv.getUint16(tables.maxp.off + 4);
  const os2 = tables["OS/2"]?.off;
  const capHeight = os2 != null && dv.getUint16(os2) >= 2 ? dv.getInt16(os2 + 88) : Math.round(upm * 0.7);
  const italicAngle = tables.post ? dv.getInt32(tables.post.off + 4) / 65536 : 0;
  const cmap = new Map();
  const c = tables.cmap.off;
  let best = null;
  for (let i = 0, n = dv.getUint16(c + 2); i < n; i++) {
    const pid = dv.getUint16(c + 4 + i * 8), eid = dv.getUint16(c + 6 + i * 8), off = c + dv.getUint32(c + 8 + i * 8);
    const fmt = dv.getUint16(off);
    const rank = fmt === 12 ? 3 : fmt === 4 && (pid === 3 || pid === 0) ? 2 : 0;
    if (rank && (!best || rank > best.rank)) best = { off, fmt, rank, eid };
  }
  if (best?.fmt === 4) {
    const o = best.off, segX2 = dv.getUint16(o + 6);
    const ends = o + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ranges = deltas + segX2;
    for (let s = 0; s < segX2; s += 2) {
      const end = dv.getUint16(ends + s), start = dv.getUint16(starts + s), delta = dv.getInt16(deltas + s), ro = dv.getUint16(ranges + s);
      for (let cp = start; cp <= end && cp !== 0xffff; cp++) {
        let g;
        if (!ro) g = (cp + delta) & 0xffff;
        else {
          const at = ranges + s + ro + (cp - start) * 2;
          g = dv.getUint16(at);
          if (g) g = (g + delta) & 0xffff;
        }
        if (g) cmap.set(cp, g);
      }
    }
  } else if (best?.fmt === 12) {
    const o = best.off;
    for (let i = 0, n = dv.getUint32(o + 12); i < n; i++) {
      const at = o + 16 + i * 12, start = dv.getUint32(at), end = dv.getUint32(at + 4), g0 = dv.getUint32(at + 8);
      for (let cp = start; cp <= end; cp++) cmap.set(cp, g0 + cp - start);
    }
  }
  const adv = (g) => dv.getUint16(hmtx + 4 * Math.min(g, nH - 1));
  return {
    bytes, upm, numGlyphs, cmap, capHeight, italicAngle,
    ascent: dv.getInt16(hhea + 4), descent: dv.getInt16(hhea + 6),
    bbox: [dv.getInt16(head + 36), dv.getInt16(head + 38), dv.getInt16(head + 40), dv.getInt16(head + 42)],
    gid: (cp) => cmap.get(cp) || 0,
    width: (g) => (adv(g) * 1000) / upm, // in thousandths of the font size
  };
}

/* ---------- small helpers ---------- */
const enc = new TextEncoder();
const num = (n) => (Math.round(n * 100) / 100).toString();
const rgb = (hex) => {
  const v = parseInt(String(hex).replace("#", ""), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) => num(x / 255)).join(" ");
};
const colorLight = (hex) => {
  const v = Number.parseInt(String(hex || "#ffffff").replace("#", ""), 16);
  const [r, g, b] = [v >> 16, (v >> 8) & 255, v & 255].map((x) => { x /= 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; });
  return .2126 * r + .7152 * g + .0722 * b > .42;
};
const hex4 = (n) => n.toString(16).padStart(4, "0");
const pdfString = (s) => {
  // Text strings outside the content streams (title, author) as UTF-16 with a byte order mark.
  let out = "FEFF";
  for (const ch of String(s)) {
    const cp = ch.codePointAt(0);
    if (cp > 0xffff) { const v = cp - 0x10000; out += hex4(0xd800 + (v >> 10)) + hex4(0xdc00 + (v & 1023)); }
    else out += hex4(cp);
  }
  return `<${out}>`;
};
const IGNORABLE = /[​-‏⁠︀-️\u{1F3FB}-\u{1F3FF}\u{E0020}-\u{E007F}]/u;
const LETTER = /[\p{L}\p{N}]/u;

/* ---------- the document ---------- */
export async function renderPdf(meta, assets) {
  const size = meta.size === "large" ? 12.5 : meta.size === "compact" ? 9.5 : 10.5;
  let out = layoutDoc(meta, assets, size);
  // A one-page summary is made to fit on one page: the text gets a little smaller until it does (down to 7 pt).
  for (let s = size - 0.5; meta.onePage && out.pages.length > 1 && s >= 7; s -= 0.5) out = layoutDoc(meta, assets, s);
  return writePdf(meta, out.pages, out.used, assets.fonts, assets, out.paper);
}

function layoutDoc(meta, assets, base) {
  const fonts = assets.fonts; // { regular, bold, italic, symbols, mono } from parseTTF
  const theme = meta.theme;
  let [PW, PH] = PAPER[meta.paper] || PAPER.a4;
  if (meta.orientation === "landscape") [PW, PH] = [PH, PW];
  const ML = 50, MR = 50, W = PW - ML - MR;
  const TOP2 = 58; // where text starts on pages after the first
  const BOTTOM = PH - 72; // text stops here; the footer is below
  const LH = meta.layout === "airy" ? 1.68 : meta.layout === "compact" ? 1.34 : 1.48;
  const lightPaper = colorLight(meta.background || "#ffffff");
  const C = { text: lightPaper ? "#1f2937" : "#f8fafc", muted: lightPaper ? "#6b7280" : "#cbd5e1", rule: lightPaper ? "#d7dde4" : "#64748b", code: lightPaper ? "#f3f5f8" : "#263747", white: "#ffffff", mark: "#fff1b8" };

  /* --- glyphs: each character from the first font that has it --- */
  const used = new Map(); // font key -> Map(gid -> unicode text)
  const chain = { regular: ["regular", "symbols", "mono"], bold: ["bold", "regular", "symbols", "mono"], italic: ["italic", "regular", "symbols", "mono"], mono: ["mono", "regular", "symbols"] };
  const cache = new Map();
  function glyph(ch, key) {
    const k = key + ch;
    if (cache.has(k)) return cache.get(k);
    const cp = ch.codePointAt(0);
    let out = null;
    for (const f of chain[key]) {
      const g = fonts[f]?.gid(cp);
      if (g) { out = { f, g, w: fonts[f].width(g) }; break; }
    }
    if (!out && cp === 0x09) out = glyph(" ", key);
    cache.set(k, out);
    return out;
  }
  const fontKey = (st) => (st.code ? "mono" : st.b || st.bold ? "bold" : st.i ? "italic" : "regular");
  const clean = (s) => String(s).normalize("NFC").replace(/\t/g, "    ");
  function measure(text, st, size) {
    let w = 0;
    for (const ch of clean(text)) { const g = glyph(ch, fontKey(st)); if (g) w += g.w; }
    return (w * size) / 1000;
  }
  const uncoveredLetters = (runs) => (runs || []).some((r) => !r.br && [...clean(r.text)].some((ch) => LETTER.test(ch) && !glyph(ch, fontKey(r))));

  /* --- pages --- */
  const pages = [];
  let page, y;
  const newPage = () => {
    page = { ops: [], links: [] };
    pages.push(page);
    y = pages.length === 1 ? 0 : TOP2;
    fillRect(0, 0, PW, PH, meta.background || "#ffffff");
  };
  const op = (s) => page.ops.push(s);
  const Y = (top) => PH - top;
  const fillRect = (x, top, w, h, color) => op(`${rgb(color)} rg ${num(x)} ${num(Y(top + h))} ${num(w)} ${num(h)} re f`);
  const line = (x1, top1, x2, top2, color, width = 0.6) => op(`${rgb(color)} RG ${num(width)} w ${num(x1)} ${num(Y(top1))} m ${num(x2)} ${num(Y(top2))} l S`);
  function drawText(text, x, baseline, st, size, color) {
    // One text object per run of characters from the same font.
    let seg = null;
    const segs = [];
    for (const ch of clean(text)) {
      const g = glyph(ch, fontKey(st));
      if (!g) continue;
      if (!used.has(g.f)) used.set(g.f, new Map());
      if (!used.get(g.f).has(g.g)) used.get(g.f).set(g.g, ch);
      if (!seg || seg.f !== g.f) segs.push((seg = { f: g.f, hex: "", w: 0 }));
      seg.hex += hex4(g.g);
      seg.w += (g.w * size) / 1000;
    }
    let cx = x;
    for (const s of segs) {
      op(`BT /F_${s.f} ${num(size)} Tf ${rgb(color)} rg 1 0 0 1 ${num(cx)} ${num(Y(baseline))} Tm <${s.hex}> Tj ET`);
      cx += s.w;
    }
    return cx - x;
  }
  const textWidth = (text, st, size) => measure(text, st, size);
  function fitText(text, st, size, maxW) {
    if (textWidth(text, st, size) <= maxW) return text;
    let t = text;
    while (t.length > 1 && textWidth(t + "…", st, size) > maxW) t = t.slice(0, -1);
    return t.trimEnd() + "…";
  }

  /* --- breaking runs into lines --- */
  function layout(runs, width, size, extra = {}) {
    const lines = [];
    let cur = { items: [], w: 0 };
    let pending = null;
    const push = () => { lines.push(cur); cur = { items: [], w: 0 }; pending = null; };
    const add = (text, st, w) => {
      const last = cur.items[cur.items.length - 1];
      if (last && last.st === st) { last.text += text; last.w += w; }
      else cur.items.push({ text, st, w });
      cur.w += w;
    };
    for (const r of runs) {
      if (r.br) { push(); continue; }
      const st = { ...extra, ...r };
      for (const tok of clean(r.text).match(/\s+|[^\s]+/g) || []) {
        if (/^\s/.test(tok)) { if (cur.items.length) pending = { st, w: measure(" ", st, size) }; continue; }
        let word = [...tok].filter((ch) => !IGNORABLE.test(ch)).join("");
        if (!word) continue;
        let ww = measure(word, st, size);
        const gap = pending ? pending.w : 0;
        if (cur.items.length && cur.w + gap + ww > width) push();
        if (pending && cur.items.length) add(" ", pending.st, pending.w);
        pending = null;
        while (ww > width) {
          // A word longer than the line (a long link): break it where it fits.
          let cut = "";
          for (const ch of word) { if (measure(cut + ch, st, size) > width - cur.w && cut) break; cut += ch; }
          add(cut, st, measure(cut, st, size));
          push();
          word = word.slice(cut.length);
          ww = measure(word, st, size);
        }
        if (word) add(word, st, ww);
      }
    }
    if (cur.items.length || !lines.length) lines.push(cur);
    return lines;
  }
  function drawLine(ln, x, top, size, color, lh) {
    const baseline = top + (lh - size) / 2 + size * 0.8;
    let cx = x;
    for (const it of ln.items) {
      if (it.st.mark) fillRect(cx - 1, top + (lh - size) / 2 - 1, it.w + 2, size + 3, C.mark);
      if (it.st.code && it.text.trim()) fillRect(cx - 1, top + (lh - size) / 2 - 0.5, it.w + 2, size + 2, C.code);
      const col = it.st.href ? (lightPaper ? theme.main : theme.accent) : it.st.code ? C.text : it.st.color || color;
      drawText(it.text, cx, baseline, it.st, size, col);
      if (it.st.href && it.text.trim()) {
        line(cx, baseline + 1.5, cx + it.w, baseline + 1.5, lightPaper ? theme.main : theme.accent, 0.5);
        page.links.push({ x: cx, top: top, w: it.w, h: lh, href: it.st.href });
      }
      if (it.st.s) line(cx, baseline - size * 0.3, cx + it.w, baseline - size * 0.3, col, 0.6);
      cx += it.w;
    }
  }

  /* --- first page band and title --- */
  function firstPageTop() {
    const band = 86;
    fillRect(0, 0, PW, band, theme.dark);
    fillRect(0, band, PW, 4, theme.main);
    fillRect(ML, band, 54, 4, theme.accent);
    if (meta.brand !== false && assets.images?.logo) op(`q 40 0 0 40 ${num(ML)} ${num(Y(23 + 40))} cm /Im_logo Do Q`);
    const words = /^(.*)\s+(\S+)$/.exec(meta.app) || [null, "", meta.app];
    if (meta.brand !== false && words[1]) drawText(words[1], ML + 50, 38, {}, 9.5, "#cfe3f2");
    if (meta.brand !== false) drawText(words[2], ML + 50, 60, { b: true }, 21, C.white);
    let right = PW - MR;
    if (meta.brand !== false && assets.images?.face) {
      const s = 40, x = right - s, top = 23, cx = x + s / 2, cy = Y(top + s / 2), r = s / 2, k = r * 0.5523;
      op(`q ${num(cx + r)} ${num(cy)} m ${num(cx + r)} ${num(cy + k)} ${num(cx + k)} ${num(cy + r)} ${num(cx)} ${num(cy + r)} c ${num(cx - k)} ${num(cy + r)} ${num(cx - r)} ${num(cy + k)} ${num(cx - r)} ${num(cy)} c ${num(cx - r)} ${num(cy - k)} ${num(cx - k)} ${num(cy - r)} ${num(cx)} ${num(cy - r)} c ${num(cx + k)} ${num(cy - r)} ${num(cx + r)} ${num(cy - k)} ${num(cx + r)} ${num(cy)} c W n ${s} 0 0 ${s} ${num(x)} ${num(Y(top + s))} cm /Im_face Do Q`);
      op(`${rgb(theme.accent)} RG 1.5 w ${num(cx + r)} ${num(cy)} m ${num(cx + r)} ${num(cy + k)} ${num(cx + k)} ${num(cy + r)} ${num(cx)} ${num(cy + r)} c ${num(cx - k)} ${num(cy + r)} ${num(cx - r)} ${num(cy + k)} ${num(cx - r)} ${num(cy)} c ${num(cx - r)} ${num(cy - k)} ${num(cx - k)} ${num(cy - r)} ${num(cx)} ${num(cy - r)} c ${num(cx + k)} ${num(cy - r)} ${num(cx + r)} ${num(cy - k)} ${num(cx + r)} ${num(cy)} c S`);
      right = x - 10;
    }
    if (meta.kind) {
      const k = String(meta.kind).toUpperCase();
      const t = fitText(k, { b: true }, 8.5, 220);
      drawText(t, right - textWidth(t, { b: true }, 8.5), 40, { b: true }, 8.5, theme.accent);
    }
    drawText(meta.date, right - textWidth(meta.date, {}, 9), 56, {}, 9, "#cfe3f2");
    y = band + 4 + 28;
    const tsize = base + 10;
    for (const ln of layout([{ text: meta.title || "Notes", b: true }], W, tsize)) {
      drawLine(ln, ML, y, tsize, theme.dark, tsize * 1.22);
      y += tsize * 1.22;
    }
    const by = [meta.learner ? `Prepared for ${meta.learner}` : "", meta.subtitle || ""].filter(Boolean).join(" · ");
    if (by) { y += 2; drawLine(layout([{ text: by }], W, base - 1)[0], ML, y, base - 1, C.muted, (base - 1) * 1.5); y += (base - 1) * 1.5; }
    y += 8;
    fillRect(ML, y, 36, 3, theme.main);
    fillRect(ML + 38, y, 10, 3, theme.accent);
    y += 18;
  }

  /* --- blocks --- */
  const ensure = (h) => { if (y + h > BOTTOM) newPage(); };
  function paragraph(lines, size, { x = ML, color = C.text, lh = size * LH, bg = null, pad = 0, bar = null, width = W } = {}) {
    lines.forEach((ln, i) => {
      const first = i === 0, last = i === lines.length - 1;
      const top0 = first ? pad : 0, bottom0 = last ? pad : 0;
      if (y + top0 + lh + bottom0 > BOTTOM) newPage();
      if (bg) fillRect(x - pad, y, width + pad * 2, top0 + lh + bottom0, bg);
      if (bar) fillRect(x - (pad || 10), y, 2.5, top0 + lh + bottom0, bar);
      y += top0;
      drawLine(ln, x, y, size, color, lh);
      y += lh + bottom0;
    });
  }
  const H = {
    2: { size: base + 4.5, before: 14, after: 5 },
    3: { size: base + 2.5, before: 11, after: 4 },
    4: { size: base + 0.5, before: 8, after: 3 },
  };
  let prev = null;
  function block(b) {
    if (b.t === "img") {
      const w = Math.min(W, b.w), hgt = (b.h * w) / b.w;
      ensure(hgt);
      op(`q ${num(w)} 0 0 ${num(hgt)} ${num(ML + (b.indent || 0))} ${num(Y(y + hgt))} cm /Im_${b.id} Do Q`);
      y += hgt + 6;
      return;
    }
    if (b.t === "h") {
      const s = H[b.level] || H[3];
      if (prev) y += s.before;
      const lines = layout(b.runs, W, s.size, { b: true });
      ensure(lines.length * s.size * 1.3 + base * LH * 2); // keep a heading with what follows it
      paragraph(lines, s.size, { color: b.level === 2 ? (lightPaper ? theme.main : theme.accent) : (lightPaper ? theme.dark : C.text), lh: s.size * 1.3 });
      y += s.after;
      return;
    }
    if (b.t === "who") {
      y += prev ? 10 : 0;
      ensure(base * 2.6);
      const bot = b.name !== "You";
      const s = base - 1.5;
      drawText(b.name.toUpperCase(), ML, y + s, { b: true }, s, bot ? (lightPaper ? theme.main : theme.accent) : C.muted);
      y += s + 5;
      return;
    }
    if (b.t === "p") {
      const indent = (b.indent || 0) * 16;
      if (b.tone === "you") {
        paragraph(layout(b.runs, W - 16 - indent, base), base, { x: ML + 8 + indent, bg: theme.soft, pad: 8, width: W - 16 - indent, color: theme.dark });
        y += 8;
      } else if (b.tone === "quote") {
        paragraph(layout(b.runs, W - 14 - indent, base, { i: true }), base, { x: ML + 14 + indent, bar: theme.main, color: lightPaper ? "#4b5563" : C.text, pad: 0 });
        y += 6;
      } else {
        paragraph(layout(b.runs, W - indent, base), base, { x: ML + indent });
        y += 6;
      }
      return;
    }
    if (b.t === "li") {
      const indent = 16 * (b.depth + 1);
      const marker = b.ordered ? `${b.n}.` : b.depth % 2 ? "–" : "•";
      const lines = layout(b.runs, W - indent, base);
      ensure(base * LH);
      const mw = textWidth(marker, { b: b.ordered }, base);
      drawText(marker, ML + indent - 6 - mw, y + (base * LH - base) / 2 + base * 0.8, { b: b.ordered }, base, theme.main);
      paragraph(lines, base, { x: ML + indent });
      y += 3;
      return;
    }
    if (b.t === "code") {
      const s = base - 1;
      const lines = String(b.text).split("\n").flatMap((t) => layout([{ text: t || " ", code: true, pre: true }], W - 16, s));
      y += 2;
      paragraph(lines, s, { x: ML + 8, bg: C.code, pad: 7, width: W - 16, color: C.text, lh: s * 1.45 });
      y += 9;
      return;
    }
    if (b.t === "hr") { ensure(14); y += 6; line(ML, y, ML + W, y, C.rule, 0.8); y += 8; return; }
    if (b.t === "table") return table(b);
  }

  function table(b) {
    const s = base - 1, pad = 5, lh = s * 1.4;
    const n = Math.max(...b.rows.map((r) => r.cells.length));
    const nat = Array(n).fill(0), min = Array(n).fill(0);
    for (const r of b.rows) r.cells.forEach((c, i) => {
      const st = r.head ? { b: true } : {};
      const text = c.filter((x) => !x.br).map((x) => x.text).join(" ");
      nat[i] = Math.max(nat[i], Math.min(W, measure(text, st, s)) + pad * 2);
      for (const wd of text.split(/\s+/)) min[i] = Math.max(min[i], Math.min(W / 2, measure(wd, st, s)) + pad * 2);
    });
    let widths;
    const sumNat = nat.reduce((a, x) => a + x, 0), sumMin = min.reduce((a, x) => a + x, 0);
    if (sumNat <= W) widths = nat.map((x) => x + (W - sumNat) / n);
    else if (sumMin <= W) { const spare = W - sumMin, want = nat.reduce((a, x, i) => a + (x - min[i]), 0) || 1; widths = min.map((x, i) => x + (spare * (nat[i] - x)) / want); }
    else widths = min.map((x) => (x * W) / sumMin);
    y += 2;
    for (const r of b.rows) {
      const cells = widths.map((w, i) => layout(r.cells[i] || [], w - pad * 2, s, r.head ? { b: true } : {}));
      const hgt = Math.max(...cells.map((ls) => ls.length)) * lh + pad * 2;
      if (y + hgt > BOTTOM) newPage();
      let x = ML;
      cells.forEach((ls, i) => {
        if (r.head) fillRect(x, y, widths[i], hgt, theme.soft);
        op(`${rgb(C.rule)} RG 0.6 w ${num(x)} ${num(Y(y + hgt))} ${num(widths[i])} ${num(hgt)} re S`);
        let ty = y + pad;
        for (const ln of ls) { drawLine(ln, x + pad, ty, s, r.head ? theme.dark : C.text, lh); ty += lh; }
        x += widths[i];
      });
      y += hgt;
    }
    y += 10;
  }

  function notesArea() {
    const gap = base * 2.1;
    if (y + gap * 6 > BOTTOM) { if (meta.onePage) return; newPage(); }
    y += 12;
      drawText("My notes", ML, y + base + 1, { b: true }, base + 1.5, lightPaper ? theme.main : theme.accent);
    y += base + 12;
    while (y + gap <= BOTTOM) { y += gap; line(ML, y, ML + W, y, C.rule, 0.6); }
  }

  /* --- lay out every block --- */
  newPage();
  firstPageTop();
  for (const b of meta.blocks) { block(b); prev = b; }
  if (meta.notes) notesArea();

  /* --- the band on later pages, and the footer on every page --- */
  pages.forEach((pg, i) => {
    page = pg;
    if (i > 0) {
      const w1 = meta.brand === false ? 0 : drawText(meta.app, ML, 34, { b: true }, 8.5, lightPaper ? theme.main : theme.accent);
      const t = fitText(meta.title || "", {}, 8.5, W - w1 - 30);
      drawText(t, PW - MR - textWidth(t, {}, 8.5), 34, {}, 8.5, C.muted);
      line(ML, 42, PW - MR, 42, C.rule, 0.6);
    }
    const fy = PH - 60;
    if (meta.frame === "line") {
      const border = 18;
      op(`${rgb(theme.main)} RG 0.8 w ${num(border)} ${num(border)} ${num(PW - border * 2)} ${num(PH - border * 2)} re S`);
    }
    line(ML, fy, PW - MR, fy, C.rule, 0.6);
    let tx = ML;
    if (meta.brand !== false && assets.images?.badge) { op(`q 38 0 0 ${num(38 * BADGE.ratio)} ${num(ML)} ${num(Y(fy + 4 + 38 * BADGE.ratio))} cm /Im_badge Do Q`); tx += 46; }
    const co = meta.brand !== false && assets.images?.company; // v3.0 the logo (on its white tab when the paper is dark), then the words
    if (co) { const lw = 92, lh = lw * co.h / co.w; op(`q ${lw} 0 0 ${num(lh)} ${num(tx)} ${num(Y(fy + 24 + lh / 2))} cm /Im_company Do Q`); tx += lw + 10; }
    if (meta.brand !== false) {
      const room = PW - MR - 64 - tx;
      drawText(fitText(`Made with ${meta.app}  ·  ${CAPTION}`, { b: true }, 8, room), tx, fy + 17, { b: true }, 8, lightPaper ? theme.dark : C.text);
      drawText(fitText(slogan(), {}, 7.5, room), tx, fy + 28, {}, 7.5, C.muted);
      drawText(fitText([meta.site, SITE].filter(Boolean).join("  ·  "), {}, 7.5, room), tx, fy + 39, {}, 7.5, C.muted);
    }
    const pn = `Page ${i + 1} of ${pages.length}`;
    drawText(pn, PW - MR - textWidth(pn, {}, 8), fy + 26, {}, 8, C.muted);
  });

  return { pages, used, paper: [PW, PH] };
}

/* ---------- writing the file ---------- */
async function writePdf(meta, pages, used, fonts, assets, [PW, PH]) {
  const deflate = assets.deflate || (async () => null);
  const objs = []; // [{ dict, stream }]
  const ref = () => objs.push(null);
  const set = (id, dict, stream) => (objs[id - 1] = { dict, stream });
  const catalog = ref(), pagesId = ref();
  const streamObj = async (dict, data, compress = true) => {
    const id = ref();
    const z = compress ? await deflate(data) : null;
    set(id, z ? `${dict} /Filter /FlateDecode` : dict, z || data);
    return id;
  };

  // Fonts actually used, with only the widths and Unicode names of the glyphs used.
  const fontRefs = {};
  let tagN = 0;
  for (const [key, gids] of used) {
    const f = fonts[key];
    const tag = "SIMRA" + String.fromCharCode(65 + tagN++);
    const name = `${tag}+${FONT_NAMES[key]}`;
    const file = await streamObj(`<< /Length1 ${f.bytes.length}`, f.bytes);
    const scale = 1000 / f.upm;
    const desc = ref();
    set(desc, `<< /Type /FontDescriptor /FontName /${name} /Flags ${key === "symbols" ? 4 : 32} /FontBBox [${f.bbox.map((v) => Math.round(v * scale)).join(" ")}] /ItalicAngle ${num(f.italicAngle)} /Ascent ${Math.round(f.ascent * scale)} /Descent ${Math.round(f.descent * scale)} /CapHeight ${Math.round(f.capHeight * scale)} /StemV ${key === "bold" ? 120 : 80} /FontFile2 ${file} 0 R >>`);
    const sorted = [...gids.keys()].sort((a, b) => a - b);
    const wArr = sorted.map((g) => `${g} [${Math.round(f.width(g))}]`).join(" ");
    const cid = ref();
    set(cid, `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${desc} 0 R /W [${wArr}] /DW 1000 /CIDToGIDMap /Identity >>`);
    const lines = [];
    for (let i = 0; i < sorted.length; i += 100) {
      const chunk = sorted.slice(i, i + 100);
      lines.push(`${chunk.length} beginbfchar`, ...chunk.map((g) => {
        let u = "";
        for (const unit of gids.get(g)) { const cp = unit.codePointAt(0); u += cp > 0xffff ? hex4(0xd800 + ((cp - 0x10000) >> 10)) + hex4(0xdc00 + ((cp - 0x10000) & 1023)) : hex4(cp); }
        return `<${hex4(g)}> <${u}>`;
      }), "endbfchar");
    }
    const cmap = `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n${lines.join("\n")}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`;
    const tu = await streamObj("<<", enc.encode(cmap));
    const t0 = ref();
    set(t0, `<< /Type /Font /Subtype /Type0 /BaseFont /${name} /Encoding /Identity-H /DescendantFonts [${cid} 0 R] /ToUnicode ${tu} 0 R >>`);
    fontRefs[key] = t0;
  }

  // Pictures: the Simrah logo and photo, the Haidar IT Solutions sticker, and any paragraph drawn as a picture.
  const imgRefs = {};
  for (const [key, im] of Object.entries(assets.images || {})) {
    if (!im) continue;
    const n = im.w * im.h, rgbData = new Uint8Array(n * 3), alpha = new Uint8Array(n);
    let hasAlpha = false;
    for (let i = 0; i < n; i++) {
      rgbData[i * 3] = im.rgba[i * 4]; rgbData[i * 3 + 1] = im.rgba[i * 4 + 1]; rgbData[i * 3 + 2] = im.rgba[i * 4 + 2];
      alpha[i] = im.rgba[i * 4 + 3];
      if (alpha[i] !== 255) hasAlpha = true;
    }
    const smask = hasAlpha ? await streamObj(`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceGray /BitsPerComponent 8`, alpha) : null;
    imgRefs[key] = await streamObj(`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8${smask ? ` /SMask ${smask} 0 R` : ""}`, rgbData);
  }

  const fontDict = Object.entries(fontRefs).map(([k, id]) => `/F_${k} ${id} 0 R`).join(" ");
  const xobjDict = Object.entries(imgRefs).map(([k, id]) => `/Im_${k} ${id} 0 R`).join(" ");
  const kids = [];
  for (const pg of pages) {
    const content = await streamObj("<<", enc.encode(pg.ops.join("\n")));
    const annots = pg.links.map((l) => {
      const id = ref();
      const uri = String(l.href).replace(/[^\x20-\x7e]/g, encodeURIComponent).replace(/[()\\]/g, "\\$&");
      set(id, `<< /Type /Annot /Subtype /Link /Rect [${num(l.x)} ${num(PH - l.top - l.h)} ${num(l.x + l.w)} ${num(PH - l.top)}] /Border [0 0 0] /A << /S /URI /URI (${uri}) >> >>`);
      return `${id} 0 R`;
    });
    const id = ref();
    set(id, `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${num(PW)} ${num(PH)}] /Resources << /Font << ${fontDict} >> /XObject << ${xobjDict} >> /ProcSet [/PDF /Text /ImageC] >> /Contents ${content} 0 R${annots.length ? ` /Annots [${annots.join(" ")}]` : ""} >>`);
    kids.push(`${id} 0 R`);
  }
  set(pagesId, `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${kids.length} >>`);
  set(catalog, `<< /Type /Catalog /Pages ${pagesId} 0 R /ViewerPreferences << /DisplayDocTitle true >> >>`);
  const d = new Date();
  const stamp = `D:${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}${String(d.getSeconds()).padStart(2, "0")}`;
  const info = ref();
  set(info, `<< /Title ${pdfString(meta.title || "Notes")} /Author ${pdfString(meta.learner || meta.app)} /Subject ${pdfString(meta.kind || "")} /Creator ${pdfString(meta.app)} /Producer ${pdfString(`${meta.app} by Haidar IT Solutions`)} /CreationDate (${stamp}) >>`);

  // Bytes, with the cross-reference table pointing at each object.
  const chunks = [];
  let size = 0;
  const put = (x) => { const b = typeof x === "string" ? enc.encode(x) : x; chunks.push(b); size += b.length; };
  put("%PDF-1.7\n%\xE2\xE3\xCF\xD3\n");
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(size);
    if (o.stream) { put(`${i + 1} 0 obj\n${o.dict} /Length ${o.stream.length} >>\nstream\n`); put(o.stream); put("\nendstream\nendobj\n"); }
    else put(`${i + 1} 0 obj\n${o.dict}\nendobj\n`);
  });
  const xref = size;
  put(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`);
  put(`trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

/* ---------- in the browser: fetch the fonts and pictures, then build ---------- */
const fontCache = {};
async function loadFont(key) {
  if (!fontCache[key]) fontCache[key] = fetch(FONT_FILES[key]).then((r) => { if (!r.ok) throw new Error("font"); return r.arrayBuffer(); }).then(parseTTF);
  try { return await fontCache[key]; } catch (e) { delete fontCache[key]; throw new Error("Couldn't load the PDF fonts. Check your connection and try again."); }
}
async function picture(src, px, { round = false, bg = null } = {}) {
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = src;
    await img.decode();
    const c = document.createElement("canvas");
    const ratio = (img.naturalHeight || img.height) / (img.naturalWidth || img.width) || 1;
    c.width = px;
    c.height = Math.round(px * ratio);
    const ctx = c.getContext("2d");
    if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, c.width, c.height); }
    if (round) { ctx.beginPath(); ctx.arc(px / 2, px / 2, px / 2, 0, Math.PI * 2); ctx.clip(); }
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return { w: c.width, h: c.height, rgba: ctx.getImageData(0, 0, c.width, c.height).data };
  } catch { return null; }
}
async function deflate(data) {
  if (typeof CompressionStream === "undefined") return null;
  try {
    const stream = new Blob([data]).stream().pipeThrough(new CompressionStream("deflate"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch { return null; }
}

/**
 * Words in a script the PDF fonts don't carry (Arabic in an Islamic book, for example) are drawn by the phone itself
 * and placed as a picture, so nothing is lost. The browser shapes and orders the letters properly.
 */
function rasterBlock(b, widthPt, base, color) {
  const scale = 3, size = base * scale, lh = size * 1.6, width = widthPt * scale;
  const text = b.runs.map((r) => (r.br ? "\n" : r.text)).join("");
  const rtl = (text.match(/[֐-ࣿיִ-ﻼ]/g) || []).length > text.replace(/\s/g, "").length / 2;
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d");
  const font = `${b.t === "h" ? 700 : 400} ${size}px "Amiri", "Noto Naskh Arabic", "Scheherazade New", "Segoe UI", Inter, system-ui, sans-serif`;
  ctx.font = font;
  const lines = [];
  for (const para of text.split("\n")) {
    let cur = "";
    for (const word of para.split(/\s+/)) {
      const next = cur ? cur + " " + word : word;
      if (cur && ctx.measureText(next).width > width) { lines.push(cur); cur = word; } else cur = next;
    }
    lines.push(cur);
  }
  c.width = Math.ceil(width);
  c.height = Math.ceil(lines.length * lh + size * 0.4);
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = "alphabetic";
  ctx.direction = rtl ? "rtl" : "ltr";
  ctx.textAlign = rtl ? "right" : "left";
  lines.forEach((ln, i) => ctx.fillText(ln, rtl ? c.width : 0, i * lh + size * 1.15));
  return { w: c.width, h: c.height, rgba: ctx.getImageData(0, 0, c.width, c.height).data };
}

export async function build(meta) {
  const keys = Object.keys(FONT_FILES);
  const [fontList, logo, face, badge, company] = await Promise.all([
    Promise.all(keys.map(loadFont)),
    picture("/brand/mark.svg?v=4", 160),
    picture("/brand/companion-256.jpg?v=6", 160, { round: true }),
    picture(BADGE.png, 160), picture(LOGO.tab, 480),
  ]);
  const fonts = Object.fromEntries(keys.map((k, i) => [k, fontList[i]]));
  const images = { logo, face, badge, company };
  // Blocks in a script the fonts don't have become pictures.
  const base = meta.size === "large" ? 12.5 : meta.size === "compact" ? 9.5 : 10.5;
  const has = (ch) => ["regular", "symbols", "mono"].some((k) => fonts[k].gid(ch.codePointAt(0)));
  const LETTER_RE = /[\p{L}\p{N}]/u;
  let n = 0;
  // v1.64 {t:"photo", src, w} a picture in the document (the learner's photo on a transcript), w in points.
  const photos = await Promise.all(meta.blocks.map((b) => (b.t === "photo" ? picture(b.src, b.px || 320, { bg: "#ffffff" }) : null)));
  const blocks = meta.blocks.map((b, i) => {
    if (b.t === "photo") {
      if (!photos[i]) return null;
      const id = "p" + i;
      images[id] = photos[i];
      const w = b.w || 96;
      return { t: "img", id, w, h: (photos[i].h / photos[i].w) * w, indent: 0 };
    }
    if (!["p", "h", "li"].includes(b.t) || !b.runs?.some((r) => !r.br && [...String(r.text).normalize("NFC")].some((ch) => LETTER_RE.test(ch) && !has(ch)))) return b;
    const id = "r" + n++;
    const indent = b.t === "li" ? 16 * (b.depth + 1) : (b.indent || 0) * 16;
    const [PW] = PAPER[meta.paper] || PAPER.a4;
    const widthPt = PW - 100 - indent;
    const size = b.t === "h" ? base + 3 : base;
    images[id] = rasterBlock(b, widthPt, size, "#1f2937");
    return { t: "img", id, w: widthPt, h: (images[id].h / images[id].w) * widthPt, indent };
  }).filter(Boolean);
  const bytes = await renderPdf({ ...meta, blocks }, { fonts, images, deflate });
  return new Blob([bytes], { type: "application/pdf" });
}
