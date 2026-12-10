// v2.34 Simrah Docs: a small, dependency-free PDF writer and Excel (.xlsx) writer. Pure functions (no DOM), so they run
// on the phone and in the tests. Pages are JPEG pictures (DCTDecode, copied as they are, so nothing is re-compressed),
// with an optional invisible text layer so the PDF can be searched and its text selected and copied.

const enc = new TextEncoder();
export const PAGE_SIZES = { a4: [595.28, 841.89], letter: [612, 792], legal: [612, 1008], a5: [419.53, 595.28] };

/** Text for a PDF string in WinAnsi (Helvetica): characters it can't show become spaces (the layer is invisible). */
function pdfString(s) {
  const map = { "€": 128, "‚": 130, "ƒ": 131, "„": 132, "…": 133, "†": 134, "‡": 135, "ˆ": 136, "‰": 137, "Š": 138, "‹": 139, "Œ": 140, "Ž": 142, "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149, "–": 150, "—": 151, "˜": 152, "™": 153, "š": 154, "›": 155, "œ": 156, "ž": 158, "Ÿ": 159 };
  let out = "";
  for (const ch of String(s)) {
    let c = ch.codePointAt(0);
    if (map[ch]) c = map[ch]; else if (c > 255 || (c < 32 && c !== 9)) c = 32;
    const b = String.fromCharCode(c);
    out += b === "(" || b === ")" || b === "\\" ? "\\" + b : c > 126 ? "\\" + c.toString(8).padStart(3, "0") : b;
  }
  return out;
}

/** Width and height in pixels of a baseline or progressive JPEG, read from its SOF marker. */
export function jpegSize(bytes) {
  let i = 2;
  while (i < bytes.length - 9) {
    if (bytes[i] !== 0xff) { i++; continue; }
    const m = bytes[i + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: (bytes[i + 5] << 8) | bytes[i + 6], w: (bytes[i + 7] << 8) | bytes[i + 8], comps: bytes[i + 9] };
    i += 2 + ((bytes[i + 2] << 8) | bytes[i + 3]);
  }
  throw new Error("That picture isn't a readable JPEG.");
}

/**
 * Makes a PDF. pages: [{ jpeg: Uint8Array, size: "fit"|"a4"|"letter"|"legal"|"a5", margin (pt), words: [{ s, x, y, h }] in
 * picture pixels (y = top of the line), text: plain text for a page that has no positions }]. Returns Uint8Array.
 */
export function makePdf({ pages, title = "", author = "Simrah Docs", subject = "" }) {
  if (!pages?.length) throw new Error("There are no pages to save.");
  const chunks = [], offsets = []; let len = 0;
  const push = (x) => { const b = typeof x === "string" ? enc.encode(x) : x; chunks.push(b); len += b.length; };
  const nPages = pages.length, fontId = 3, firstPage = 4; // 1 catalog, 2 pages, 3 font, then 3 objects per page, then info
  const obj = (id, body) => { offsets[id] = len; push(`${id} 0 obj\n`); for (const b of [].concat(body)) push(b); push("\nendobj\n"); };
  push(new Uint8Array([...enc.encode("%PDF-1.4\n%"), 0xe2, 0xe3, 0xcf, 0xd3, 10])); // header and binary marker
  const kids = pages.map((_, i) => `${firstPage + i * 3} 0 R`).join(" ");
  obj(1, "<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /DisplayDocTitle true >> >>");
  obj(2, `<< /Type /Pages /Count ${nPages} /Kids [${kids}] >>`);
  obj(fontId, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  pages.forEach((p, i) => {
    const pid = firstPage + i * 3, cid = pid + 1, iid = pid + 2;
    const { w, h, comps } = jpegSize(p.jpeg);
    let pw, ph, dx, dy, dw, dh;
    if (!p.size || p.size === "fit") { pw = 595.28; ph = +(pw * h / w).toFixed(2); dx = 0; dy = 0; dw = pw; dh = ph; }
    else {
      [pw, ph] = PAGE_SIZES[p.size] || PAGE_SIZES.a4;
      if (w > h * 1.15) [pw, ph] = [ph, pw]; // landscape pictures on landscape pages
      const m = p.margin ?? 0, s = Math.min((pw - 2 * m) / w, (ph - 2 * m) / h);
      dw = w * s; dh = h * s; dx = (pw - dw) / 2; dy = (ph - dh) / 2;
    }
    const k = dw / w; // points per picture pixel
    let content = `q ${dw.toFixed(2)} 0 0 ${dh.toFixed(2)} ${dx.toFixed(2)} ${dy.toFixed(2)} cm /Im0 Do Q\n`;
    const words = Array.isArray(p.words) ? p.words : [];
    if (words.length) {
      content += "BT 3 Tr\n";
      for (const wd of words) {
        if (!wd.s || !String(wd.s).trim()) continue;
        const size = Math.max(1, (wd.h || 12) * k * 0.82), x = dx + wd.x * k, y = dy + dh - (wd.y + (wd.h || 12)) * k + size * 0.18;
        content += `/F1 ${size.toFixed(2)} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${pdfString(wd.s)}) Tj\n`;
      }
      content += "ET\n";
    } else if (p.text && String(p.text).trim()) {
      // No positions (a scan read by Simrah): the text sits invisibly down the page so search and copy still work.
      const lines = String(p.text).replace(/\r/g, "").split("\n").filter((l) => l.trim()).slice(0, 400);
      const step = Math.max(2, Math.min(14, (dh - 20) / Math.max(1, lines.length)));
      content += `BT 3 Tr /F1 ${(step * 0.8).toFixed(2)} Tf\n`;
      lines.forEach((l, n) => { content += `1 0 0 1 ${(dx + 10).toFixed(2)} ${(dy + dh - 10 - (n + 1) * step).toFixed(2)} Tm (${pdfString(l.replace(/^#+\s*/, ""))}) Tj\n`; });
      content += "ET\n";
    }
    const cb = enc.encode(content);
    obj(pid, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw.toFixed(2)} ${ph.toFixed(2)}] /Resources << /XObject << /Im0 ${iid} 0 R >> /Font << /F1 ${fontId} 0 R >> /ProcSet [/PDF /Text /ImageC /ImageB] >> /Contents ${cid} 0 R >>`);
    obj(cid, [`<< /Length ${cb.length} >>\nstream\n`, cb, "\nendstream"]);
    obj(iid, [`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /${comps === 1 ? "DeviceGray" : comps === 4 ? "DeviceCMYK" : "DeviceRGB"} /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`, p.jpeg, "\nendstream"]);
  });
  const infoId = firstPage + nPages * 3;
  const d = new Date(), pad = (n) => String(n).padStart(2, "0");
  const date = `D:${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
  obj(infoId, `<< /Title (${pdfString(title)}) /Author (${pdfString(author)}) /Subject (${pdfString(subject)}) /Producer (Simrah Docs) /Creator (Simrah Docs) /CreationDate (${date}) >>`);
  const xref = len, n = infoId + 1;
  let x = `xref\n0 ${n}\n0000000000 65535 f \n`;
  for (let id = 1; id < n; id++) x += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  push(x + `trailer\n<< /Size ${n} /Root 1 0 R /Info ${infoId} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(len); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

/* ---- zip (stored) and Excel ---- */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
/** A zip of [name, string|Uint8Array] pairs, without compression (pictures are already compressed). Returns Uint8Array. */
export function zipFiles(files) {
  const parts = [], central = []; let off = 0;
  const d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const [name, data] of files) {
    const n = enc.encode(name), b = typeof data === "string" ? enc.encode(data) : data, crc = crc32(b);
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true); h.setUint32(18, b.length, true); h.setUint32(22, b.length, true); h.setUint16(26, n.length, true);
    parts.push(new Uint8Array(h.buffer), n, b);
    const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true); c.setUint32(20, b.length, true); c.setUint32(24, b.length, true); c.setUint16(28, n.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), n); off += 30 + n.length + b.length;
  }
  const size = central.reduce((s, p) => s + p.length, 0);
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  const all = [...parts, ...central, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((s, p) => s + p.length, 0)); let o = 0;
  for (const p of all) { out.set(p, o); o += p.length; }
  return out;
}

const xe = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
const col = (i) => { let s = ""; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
/** An Excel workbook: sheets = [{ name, rows: [[cell, …], …] }]. Numbers stay numbers; the first row is bold. */
export function makeXlsx(sheets) {
  const list = sheets.length ? sheets : [{ name: "Sheet1", rows: [] }];
  const names = new Set();
  const safe = list.map((s, i) => { let n = String(s.name || `Sheet${i + 1}`).replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 28) || `Sheet${i + 1}`; while (names.has(n.toLowerCase())) n = `${n.slice(0, 25)} ${i + 1}`; names.add(n.toLowerCase()); return n; });
  const sheetXml = (rows) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => {
    const ref = `${col(ci)}${ri + 1}`, st = ri === 0 ? ' s="1"' : "", t = String(v ?? "").trim();
    if (ri > 0 && /^-?\d{1,15}(\.\d+)?$/.test(t.replace(/,/g, "")) && !/^0\d/.test(t)) return `<c r="${ref}"${st}><v>${t.replace(/,/g, "")}</v></c>`;
    return `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${xe(t)}</t></is></c>`;
  }).join("")}</row>`).join("")}</sheetData></worksheet>`;
  const files = [
    ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${safe.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`],
    ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${safe.map((n, i) => `<sheet name="${xe(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${safe.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${safe.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0"/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>`],
    ...list.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml((s.rows || []).slice(0, 5000).map((r) => (Array.isArray(r) ? r : [r]).slice(0, 200)))]),
  ];
  return zipFiles(files);
}

/** Markdown tables in a text → [{ title, rows }]. */
export function markdownTables(md) {
  const out = []; const lines = String(md || "").split("\n"); let i = 0, last = "";
  while (i < lines.length) {
    const l = lines[i];
    if (/^\s*\|.*\|\s*$/.test(l)) {
      const rows = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { if (!/^\s*\|[\s:|-]+\|\s*$/.test(lines[i])) rows.push(lines[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim())); i++; }
      if (rows.length) out.push({ title: last.replace(/^#+\s*/, "").slice(0, 28) || `Table ${out.length + 1}`, rows });
      continue;
    }
    if (l.trim()) last = l.trim(); i++;
  }
  return out;
}

/** "1-3, 5, 8-" → page indexes (0-based) within n pages, in the order written. */
export function parseRanges(spec, n) {
  const out = [];
  for (const part of String(spec || "").replace(/\s*(?:–|-|\bto\b)\s*/gi, "-").split(/[,;\s]+/).filter(Boolean)) {
    const m = /^(\d*)-(\d*)$/.exec(part);
    if (m && !m[1] && !m[2]) continue;
    if (m) { const a = m[1] ? Number(m[1]) : 1, b = m[2] ? Number(m[2]) : n; for (let k = Math.max(1, a); k <= Math.min(n, b); k++) out.push(k - 1); }
    else if (/^\d+$/.test(part) && Number(part) >= 1 && Number(part) <= n) out.push(Number(part) - 1);
  }
  return out;
}
