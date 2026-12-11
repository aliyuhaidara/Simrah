// v2.64 Old Excel files (.xls, Excel 97–2003): a real reader. Before, Simrah could only "rescue" loose text from them,
// so a salary template in .xls could not be read as a grid, let alone filled. This reads the file's container (the
// "compound file" format), finds the workbook stream and reads its cells: shared strings, text, numbers, RK numbers,
// formula results and true/false. Pure (works in node and on the phone). → [{ name, rows: [[cell, …], …] }]

const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const f64 = (b, o) => new DataView(b.buffer, b.byteOffset + o, 8).getFloat64(0, true);
const END = 0xfffffffa;

/** The streams inside a compound file, by name (lower case). */
export function cfbStreams(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const sig = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
  if (b.length < 512 || sig.some((x, i) => b[i] !== x)) throw new Error("This isn't an old Excel (.xls) file.");
  const ss = 1 << u16(b, 0x1e), ms = 1 << u16(b, 0x20), cutoff = u32(b, 0x38);
  const sec = (id) => b.subarray((id + 1) * ss, (id + 2) * ss);
  // the FAT's own sectors: 109 listed in the header, the rest in a chain of DIFAT sectors
  const fatSecs = [];
  for (let i = 0; i < 109; i++) { const v = u32(b, 0x4c + i * 4); if (v < END) fatSecs.push(v); }
  for (let d = u32(b, 0x44), n = 0; d < END && n < 10000; n++) { const s = sec(d); for (let i = 0; i < ss / 4 - 1; i++) { const v = u32(s, i * 4); if (v < END) fatSecs.push(v); } d = u32(s, ss - 4); }
  const fat = []; for (const id of fatSecs) { const s = sec(id); for (let i = 0; i < ss / 4; i++) fat.push(u32(s, i * 4)); }
  const chain = (start, table) => { const out = []; const seen = new Set(); for (let id = start; id < END && !seen.has(id) && id < table.length; id = table[id]) { seen.add(id); out.push(id); } return out; };
  const readBig = (start, size) => { const ids = chain(start, fat), out = new Uint8Array(ids.length * ss); ids.forEach((id, i) => out.set(sec(id), i * ss)); return out.subarray(0, size); };
  const dirBytes = readBig(u32(b, 0x30), Infinity);
  const entries = [];
  for (let o = 0; o + 128 <= dirBytes.length; o += 128) {
    const len = u16(dirBytes, o + 0x40), type = dirBytes[o + 0x42];
    if (!type) continue;
    let name = ""; for (let i = 0; i + 2 < len; i += 2) name += String.fromCharCode(u16(dirBytes, o + i));
    entries.push({ name, type, start: u32(dirBytes, o + 0x74), size: u32(dirBytes, o + 0x78) });
  }
  const root = entries.find((e) => e.type === 5);
  const mini = root ? readBig(root.start, root.size) : new Uint8Array(0);
  const miniFat = []; for (const id of chain(u32(b, 0x3c), fat)) { const s = sec(id); for (let i = 0; i < ss / 4; i++) miniFat.push(u32(s, i * 4)); }
  const readMini = (start, size) => { const ids = chain(start, miniFat), out = new Uint8Array(ids.length * ms); ids.forEach((id, i) => out.set(mini.subarray(id * ms, (id + 1) * ms), i * ms)); return out.subarray(0, size); };
  const streams = new Map();
  for (const e of entries) if (e.type === 2) streams.set(e.name.toLowerCase(), e.size < cutoff ? readMini(e.start, e.size) : readBig(e.start, e.size));
  return streams;
}

/** The records of a BIFF stream: [{ type, data, at }] */
function records(w) {
  const out = [];
  for (let o = 0; o + 4 <= w.length;) { const type = u16(w, o), len = u16(w, o + 2); out.push({ type, data: w.subarray(o + 4, o + 4 + len), at: o }); o += 4 + len; }
  return out;
}
/** A string reader over a record and its CONTINUE records (a string's characters may run on into the next one). */
function segReader(segs) {
  let si = 0, o = 0;
  const left = () => segs[si].length - o;
  const next = () => { si++; o = 0; if (si >= segs.length) throw new Error("short"); };
  const byte = () => { if (left() <= 0) next(); return segs[si][o++]; };
  const u16r = () => byte() | (byte() << 8);
  const u32r = () => (u16r() | (u16r() << 16)) >>> 0;
  const skip = (n) => { while (n > 0) { if (left() <= 0) next(); const k = Math.min(n, left()); o += k; n -= k; } };
  const str = () => {
    let cch = u16r(), flags = byte(), runs = 0, ext = 0;
    if (flags & 8) runs = u16r();
    if (flags & 4) ext = u32r();
    let s = "";
    while (cch > 0) {
      if (left() <= 0) { next(); flags = byte(); } // a new segment starts with its own "wide or narrow" flag
      const wide = flags & 1, can = wide ? Math.floor(left() / 2) : left(), k = Math.min(cch, can);
      for (let i = 0; i < k; i++) { s += String.fromCharCode(wide ? segs[si][o] | (segs[si][o + 1] << 8) : segs[si][o]); o += wide ? 2 : 1; }
      cch -= k;
    }
    skip(runs * 4 + ext);
    return s;
  };
  return { u32r, str, done: () => si >= segs.length - 1 && left() <= 0 };
}
const rk = (v) => {
  let n;
  if (v & 2) n = (v >> 2); // a whole number in the top 30 bits
  else { const d = new DataView(new ArrayBuffer(8)); d.setUint32(4, v & 0xfffffffc, true); d.setUint32(0, 0, true); n = d.getFloat64(0, true); }
  return v & 1 ? n / 100 : n;
};
const ustr = (d, o) => { const cch = u16(d, o), wide = d[o + 2] & 1; let s = ""; for (let i = 0; i < cch; i++) s += String.fromCharCode(wide ? u16(d, o + 3 + i * 2) : d[o + 3 + i]); return s; };
const num = (n) => (Number.isInteger(n) ? n : Math.round(n * 1e10) / 1e10);

/** Reads an .xls file's sheets: [{ name, rows }] where rows[r][c] is a string, a number or "". */
export function readXls(buf) {
  const st = cfbStreams(buf);
  const w = st.get("workbook") || st.get("book");
  if (!w) throw new Error("No workbook was found inside this .xls file.");
  const recs = records(w);
  if (recs[0]?.type !== 0x0809 || u16(recs[0].data, 0) !== 0x0600) throw new Error("This .xls file is from Excel 95 or older. Open it in Excel or WPS and save it as .xlsx, then attach it again.");
  const sheets = [], sst = [];
  for (let i = 0; i < recs.length; i++) {
    const r = recs[i];
    if (r.type === 0x0085) { const d = r.data, cch = d[6], wide = d[7] & 1; let name = ""; for (let k = 0; k < cch; k++) name += String.fromCharCode(wide ? u16(d, 8 + k * 2) : d[8 + k]); if (d[5] === 0) sheets.push({ name, pos: u32(d, 0) }); }
    else if (r.type === 0x00fc) {
      const segs = [r.data]; while (recs[i + 1]?.type === 0x003c) segs.push(recs[++i].data);
      const rd = segReader(segs); rd.u32r(); const n = rd.u32r();
      try { for (let k = 0; k < n; k++) sst.push(rd.str()); } catch { /* a damaged table: keep what was read */ }
    }
    else if (r.type === 0x000a) break; // the end of the workbook part; the sheets follow
  }
  return sheets.map((s) => {
    const grid = []; const put = (row, col, v) => { (grid[row] ||= [])[col] = v; };
    const start = recs.findIndex((r) => r.at === s.pos);
    let pending = null;
    for (let i = start + 1; i > 0 && i < recs.length; i++) {
      const { type, data: d } = recs[i];
      if (type === 0x000a) break;
      if (type === 0x00fd) put(u16(d, 0), u16(d, 2), sst[u32(d, 6)] ?? "");
      else if (type === 0x0204) put(u16(d, 0), u16(d, 2), ustr(d, 6));
      else if (type === 0x0203) put(u16(d, 0), u16(d, 2), num(f64(d, 6)));
      else if (type === 0x027e) put(u16(d, 0), u16(d, 2), num(rk(u32(d, 6))));
      else if (type === 0x00bd) { const row = u16(d, 0), first = u16(d, 2), n = (d.length - 6) / 6; for (let k = 0; k < n; k++) put(row, first + k, num(rk(u32(d, 4 + k * 6 + 2)))); }
      else if (type === 0x0205) put(u16(d, 0), u16(d, 2), d[7] ? "#ERR" : d[6] ? "TRUE" : "FALSE");
      else if (type === 0x0006) {
        const row = u16(d, 0), col = u16(d, 2);
        if (d[12] === 0xff && d[13] === 0xff) { const k = d[6]; if (k === 0) pending = [row, col]; else if (k === 1) put(row, col, d[8] ? "TRUE" : "FALSE"); else if (k === 3) put(row, col, ""); }
        else put(row, col, num(f64(d, 6)));
      }
      else if (type === 0x0207 && pending) { put(pending[0], pending[1], ustr(d, 0)); pending = null; }
    }
    const width = Math.max(0, ...grid.map((r) => (r ? r.length : 0)));
    const rows = Array.from({ length: grid.length }, (_, r) => Array.from({ length: width }, (_, c) => grid[r]?.[c] ?? ""));
    return { name: s.name, rows };
  });
}
