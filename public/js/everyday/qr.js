// v2.96 A small QR code maker (bytes, error correction M, versions 1–10: up to 213 bytes), so a link can be opened by pointing a phone at a phone.
const EC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26], BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5], TOTAL = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346];
const ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const mul = (a, b) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((b >>> i) & 1) * a; } return z & 255; };
function divisor(n) { const r = new Array(n).fill(0); r[n - 1] = 1; let root = 1; for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) { r[j] = mul(r[j], root); if (j + 1 < n) r[j] ^= r[j + 1]; } root = mul(root, 2); } return r; }
function remainder(data, div) { const r = div.map(() => 0); for (const b of data) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= mul(c, f); }); } return r; }

/** The code as rows of true (dark) and false. */
export function qrMatrix(text) {
  const bytes = [...new TextEncoder().encode(String(text))]; let v = 0;
  const room = (i) => TOTAL[i] - EC[i] * BLOCKS[i];
  while (v < 10 && 4 + (v >= 9 ? 16 : 8) + bytes.length * 8 > room(v) * 8) v++;
  if (v === 10) throw new Error("Too long for a QR code.");
  const bits = []; const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  put(4, 4); put(bytes.length, v >= 9 ? 16 : 8); for (const b of bytes) put(b, 8);
  const cap = room(v) * 8; put(0, Math.min(4, cap - bits.length)); while (bits.length % 8) bits.push(0);
  for (let p = 0xec; bits.length < cap; p ^= 0xec ^ 0x11) put(p, 8);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  // split into blocks, add their correction words, then weave them together
  const nb = BLOCKS[v], ec = EC[v], shortN = nb - (TOTAL[v] % nb), shortLen = Math.floor(TOTAL[v] / nb), div = divisor(ec), blocks = [];
  for (let i = 0, k = 0; i < nb; i++) { const d = data.slice(k, k + shortLen - ec + (i < shortN ? 0 : 1)); k += d.length; const e = remainder(d, div); if (i < shortN) d.push(null); blocks.push(d.concat(e)); }
  const out = []; for (let i = 0; i < blocks[0].length; i++) for (const b of blocks) if (b[i] !== null) out.push(b[i]);
  const n = 21 + v * 4, m = Array.from({ length: n }, () => new Array(n).fill(false)), fix = Array.from({ length: n }, () => new Array(n).fill(false));
  const set = (x, y, d) => { m[y][x] = !!d; fix[y][x] = true; };
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy)); if (x >= 0 && y >= 0 && x < n && y < n) set(x, y, d !== 2 && d !== 4); }
  const al = ALIGN[v], L = al.length - 1; al.forEach((x, i) => al.forEach((y, j) => { if ((i === 0 && j === 0) || (i === 0 && j === L) || (i === L && j === 0)) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }));
  const format = (mask) => { const d = mask; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); const f = ((d << 10) | r) ^ 0x5412, bit = (i) => (f >>> i) & 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i)); set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i)); set(8, n - 8, true); };
  format(0);
  if (v >= 6) { let r = v + 1; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25); const f = ((v + 1) << 12) | r; for (let i = 0; i < 18; i++) { const b = (f >>> i) & 1, a = n - 11 + (i % 3), c = Math.floor(i / 3); set(a, c, b); set(c, a, b); } }
  let i = 0; for (let right = n - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) { const x = right - j, up = ((right + 1) & 2) === 0, y = up ? n - 1 - vert : vert; if (!fix[y][x] && i < out.length * 8) { m[y][x] = ((out[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++; } } }
  const M = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2];
  const flip = (k) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fix[y][x] && M[k](x, y) === 0) m[y][x] = !m[y][x]; };
  const cost = () => { let s = 0, dark = 0; const line = (get) => { for (let a = 0; a < n; a++) { let run = 1; for (let c = 0; c < n; c++) { if (c && get(a, c) === get(a, c - 1)) { run++; if (run === 5) s += 3; else if (run > 5) s++; } else run = 1; } const t = Array.from({ length: n }, (_, c) => (get(a, c) ? 1 : 0)).join(""); for (const pat of ["10111010000", "00001011101"]) for (let q = t.indexOf(pat); q >= 0; q = t.indexOf(pat, q + 1)) s += 40; } }; line((a, c) => m[a][c]); line((a, c) => m[c][a]);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { if (m[y][x]) dark++; if (x && y && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) s += 3; } return s + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10; };
  let best = 0, low = Infinity; for (let k = 0; k < 8; k++) { flip(k); format(k); const c = cost(); if (c < low) { low = c; best = k; } flip(k); }
  flip(best); format(best); return m;
}
/** An SVG picture of it, always dark on white with the quiet edge scanners need. */
export function qrSvg(text, label = "QR code") {
  const m = qrMatrix(text), n = m.length, NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), r = document.createElementNS(NS, "rect"), p = document.createElementNS(NS, "path");
  svg.setAttribute("viewBox", `0 0 ${n + 8} ${n + 8}`); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", label); svg.setAttribute("shape-rendering", "crispEdges"); svg.setAttribute("class", "ev-qr");
  r.setAttribute("width", n + 8); r.setAttribute("height", n + 8); r.setAttribute("fill", "#fff"); p.setAttribute("fill", "#101820"); p.setAttribute("d", m.flatMap((row, y) => row.map((d, x) => (d ? `M${x + 4} ${y + 4}h1v1h-1z` : ""))).join("")); svg.append(r, p); return svg;
}
