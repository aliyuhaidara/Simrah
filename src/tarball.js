import { gunzipSync, gzipSync } from "node:zlib";

/*
 * v1.28 reading and writing .tar.gz files, for installing an update from Administration → Developer (and keeping a
 * copy of the files it replaces, to roll back). No dependencies: ustar with the GNU long-name ('L') and pax ('x')
 * extensions on reading, which covers what GNU tar, bsdtar and 7-Zip write. Only regular files and folders are
 * accepted; links and devices are refused.
 */
const BLOCK = 512;

const str = (buf, off, len) => { const s = buf.subarray(off, off + len); const z = s.indexOf(0); return (z < 0 ? s : s.subarray(0, z)).toString("utf8"); };
const oct = (buf, off, len) => {
  // Large sizes may be stored in base-256 (the top bit of the first byte set).
  if (buf[off] & 0x80) { let n = 0; for (let i = 1; i < len; i++) n = n * 256 + buf[off + i]; return n; }
  return parseInt(str(buf, off, len).trim() || "0", 8);
};

/** Every entry of a .tar.gz (or plain .tar): [{ path, type: "file" | "dir" | other, data }]. */
export function readTarball(input) {
  const buf = input[0] === 0x1f && input[1] === 0x8b ? gunzipSync(input, { maxOutputLength: 400 * 1048576 }) : input;
  const out = [];
  let off = 0, longName = null, pax = {};
  while (off + BLOCK <= buf.length) {
    const h = buf.subarray(off, off + BLOCK);
    if (h.every((b) => b === 0)) break;
    let sum = 0;
    for (let i = 0; i < BLOCK; i++) sum += i >= 148 && i < 156 ? 32 : h[i];
    if (sum !== oct(h, 148, 8)) throw new Error("This isn't a valid .tar.gz file (a header is damaged).");
    const size = oct(h, 124, 12);
    const flag = String.fromCharCode(h[156] || 48);
    const data = buf.subarray(off + BLOCK, off + BLOCK + size);
    off += BLOCK + Math.ceil(size / BLOCK) * BLOCK;
    if (flag === "L") { longName = str(data, 0, data.length); continue; }
    if (flag === "x") {
      for (const line of data.toString("utf8").split("\n")) { const m = /^\d+ ([^=]+)=(.*)$/.exec(line); if (m) pax[m[1]] = m[2]; }
      continue;
    }
    if (flag === "g") continue;
    const prefix = str(h, 345, 155);
    const path = pax.path || longName || (prefix ? `${prefix}/${str(h, 0, 100)}` : str(h, 0, 100));
    longName = null; pax = {};
    out.push({ path, type: flag === "0" || flag === "\0" || flag === "7" ? "file" : flag === "5" ? "dir" : `type-${flag}`, data: Buffer.from(data), mode: oct(h, 100, 8) });
  }
  return out;
}

function header(path, size, type = "0", mode = 0o644) {
  const h = Buffer.alloc(BLOCK);
  const name = Buffer.from(path, "utf8");
  if (name.length > 100) throw new Error("long");
  name.copy(h, 0);
  h.write(mode.toString(8).padStart(7, "0") + "\0", 100, "ascii");
  h.write("0000000\0", 108, "ascii");
  h.write("0000000\0", 116, "ascii");
  h.write(size.toString(8).padStart(11, "0") + "\0", 124, "ascii");
  h.write(Math.floor(Date.now() / 1000).toString(8).padStart(11, "0") + "\0", 136, "ascii");
  h.write("        ", 148, "ascii");
  h.write(type, 156, "ascii");
  h.write("ustar\0", 257, "ascii");
  h.write("00", 263, "ascii");
  let sum = 0;
  for (const b of h) sum += b;
  h.write(sum.toString(8).padStart(6, "0") + "\0 ", 148, "ascii");
  return h;
}
const pad = (n) => Buffer.alloc((BLOCK - (n % BLOCK)) % BLOCK);

/** A .tar.gz of [{ path, data }]. */
export function writeTarball(files) {
  const parts = [];
  for (const f of files) {
    const data = Buffer.isBuffer(f.data) ? f.data : Buffer.from(String(f.data));
    let path = f.path;
    if (Buffer.byteLength(path) > 100) {
      const name = Buffer.from(path + "\0", "utf8");
      parts.push(header("././@LongLink", name.length, "L"), name, pad(name.length));
      path = path.slice(0, 99);
      while (Buffer.byteLength(path) > 100) path = path.slice(0, -1);
    }
    parts.push(header(path, data.length, "0", f.mode || 0o644), data, pad(data.length));
  }
  parts.push(Buffer.alloc(BLOCK * 2));
  return gzipSync(Buffer.concat(parts), { level: 9 });
}
