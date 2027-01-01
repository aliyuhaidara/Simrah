import { inflateRawSync } from "node:zlib";

/**
 * Minimal ZIP reader (central directory based) for DOCX/PPTX and project uploads. Supports stored and deflated entries.
 * Guards against zip bombs with per-entry and total size limits; rejects duplicate names and links.
 */
export function readZip(buf, { maxEntryBytes = 60 * 1048576, maxTotalBytes = 200 * 1048576, maxEntries = 10000 } = {}) {
  const EOCD = 0x06054b50;
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (i >= 0 && i + 4 <= buf.length && buf.readUInt32LE(i) === EOCD) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("This file is not a valid Office document (no ZIP directory).");
  const count = buf.readUInt16LE(eocd + 10);
  if (count > maxEntries) throw new Error("This ZIP has too many entries to process.");
  let ptr = buf.readUInt32LE(eocd + 16);
  const entries = new Map();
  let total = 0;
  for (let n = 0; n < count; n++) {
    if (ptr + 46 > buf.length || buf.readUInt32LE(ptr) !== 0x02014b50) throw new Error("Damaged document (bad ZIP entry).");
    const madeBy = buf.readUInt16LE(ptr + 4);
    const method = buf.readUInt16LE(ptr + 10);
    const compSize = buf.readUInt32LE(ptr + 20);
    const size = buf.readUInt32LE(ptr + 24);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const external = buf.readUInt32LE(ptr + 38);
    const localOffset = buf.readUInt32LE(ptr + 42);
    if (ptr + 46 + nameLen > buf.length) throw new Error("Damaged document (bad ZIP entry).");
    const name = buf.toString("utf8", ptr + 46, ptr + 46 + nameLen);
    ptr += 46 + nameLen + extraLen + commentLen;
    if (entries.has(name)) throw new Error("Damaged document (duplicate ZIP entry).");
    // UNIX symlink entries (mode in the high 16 bits of the external attributes) are never followed.
    if ((madeBy >> 8) === 3 && ((external >>> 16) & 0o170000) === 0o120000) throw new Error("This ZIP contains a link, which is not allowed.");
    entries.set(name, { method, compSize, size, localOffset });
  }
  return {
    names: [...entries.keys()],
    has: (name) => entries.has(name),
    read(name) {
      const e = entries.get(name);
      if (!e) return null;
      if (e.size > maxEntryBytes) throw new Error("Document part is too large to process.");
      total += e.size;
      if (total > maxTotalBytes) throw new Error("Document is too large to process.");
      const lh = e.localOffset;
      if (lh + 30 > buf.length || buf.readUInt32LE(lh) !== 0x04034b50) throw new Error("Damaged document (bad local header).");
      const start = lh + 30 + buf.readUInt16LE(lh + 26) + buf.readUInt16LE(lh + 28);
      if (start + e.compSize > buf.length) throw new Error("Damaged document (bad ZIP data).");
      const data = buf.subarray(start, start + e.compSize);
      if (e.method === 0) return Buffer.from(data);
      if (e.method === 8) return inflateRawSync(data, { maxOutputLength: maxEntryBytes });
      throw new Error("Unsupported compression in document.");
    },
    text(name) {
      const b = this.read(name);
      return b ? b.toString("utf8") : null;
    },
  };
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export function decodeXml(s) {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (m, e) => {
    if (e[0] === "#") {
      const code = e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code < 0x110000 ? String.fromCodePoint(code) : "";
    }
    return ENTITIES[e] ?? m;
  });
}