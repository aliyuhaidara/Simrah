// v3.4 Long texts kept small in the database. A lesson, a chapter's text or a saved answer is stored compressed and opened
// again by itself when the app reads it (db.get and db.all), so no other part of the app has to know.
//   A packed value is a BLOB: "SZ1" 0, the length of the text in characters (4 bytes), then the text in zlib format, which
//   PHP opens too (gzuncompress(substr($v, 8))): Novelty Academy reads written lessons straight from this database.
// storage.js decides what gets packed; `plain_len(x)` is length() for a column that may be packed.
import { deflateSync, inflateSync } from "node:zlib";

const isPacked = (v) => v instanceof Uint8Array && v.length > 8 && v[0] === 0x53 && v[1] === 0x5a && v[2] === 0x31 && v[3] === 0;

/** The packed form of a text, or null when it would not save at least a quarter. */
export function pack(text) {
  const plain = Buffer.from(String(text), "utf8");
  const small = deflateSync(plain, { level: 9 });
  if (small.length + 8 > plain.length * 0.75) return null;
  const head = Buffer.from([0x53, 0x5a, 0x31, 0, 0, 0, 0, 0]);
  head.writeUInt32LE(String(text).length, 4);
  return Buffer.concat([head, small]);
}
export function unpack(v) {
  if (!isPacked(v)) return v;
  return inflateSync(Buffer.from(v.buffer, v.byteOffset + 8, v.length - 8), { maxOutputLength: 256 * 1048576 }).toString("utf8");
}
export function unpackRow(row) {
  if (row) for (const k in row) if (typeof row[k] === "object" && isPacked(row[k])) row[k] = unpack(row[k]);
  return row;
}
export const plainLength = (v) => (v == null ? null : isPacked(v) ? Buffer.from(v.buffer, v.byteOffset, 8).readUInt32LE(4) : typeof v === "string" ? v.length : v.length ?? String(v).length);
