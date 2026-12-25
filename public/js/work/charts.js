// v3.0 The charts Simrah Work draws with no AI: one still picture per result, for the chat and the Word report. (In PowerPoint
// the same figures are real charts that can be edited.) Colours are a set checked for colour-blind readers, in a fixed order.
// chartSvg(chart, { width }) → a self-contained <svg>. Pure: no page needed.
const S = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2"], INK = "#191919", MUTE = "#666666", GRID = "#e4e4e4", BG = "#ffffff", FONT = "Lato, Calibri, Arial, sans-serif";
const e = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"), r1 = (n) => +n.toFixed(1);
const wide = (s, z) => [...String(s)].reduce((w, c) => w + (/[ilj.,' ]/.test(c) ? 0.29 : /[A-ZMW₦%]/.test(c) ? 0.68 : 0.54), 0) * z;
const cut = (s, z, max) => { s = String(s); if (wide(s, z) <= max) return s; while (s.length > 1 && wide(`${s}…`, z) > max) s = s.slice(0, -1); return `${s.trim()}…`; };
const full = (n) => (n === null || n === undefined ? "" : n.toLocaleString("en-NG", { maximumFractionDigits: Math.abs(n) < 10 && !Number.isInteger(n) ? 2 : 0 }));
const short = (n) => { const a = Math.abs(n), f = (d, u) => `${+(n / d).toFixed(a / d < 10 ? 1 : 0)}${u}`; return a >= 1e12 ? f(1e12, "T") : a >= 1e9 ? f(1e9, "B") : a >= 1e6 ? f(1e6, "M") : a >= 1e4 ? f(1e3, "K") : full(n); };
/** Clean steps for an axis. */
export function ticks(lo, hi, n = 4) {
  if (lo === hi) hi = lo + 1; const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= raw), out = [];
  for (let v = Math.floor(lo / step) * step; v < hi + step * 0.999; v += step) out.push(+v.toPrecision(12)); return out;
}
const text = (x, y, s, { a = "start", z = 13, c = MUTE, b = 0 } = {}) => `<text x="${r1(x)}" y="${r1(y)}" font-size="${z}" fill="${c}" text-anchor="${a}"${b ? ' font-weight="700"' : ""}>${e(s)}</text>`;
const line = (x, y, u, v, c = GRID, w = 1, d = "") => `<line x1="${r1(x)}" y1="${r1(y)}" x2="${r1(u)}" y2="${r1(v)}" stroke="${c}" stroke-width="${w}"${d ? ` stroke-dasharray="${d}"` : ""}/>`;
/** A bar with its data end rounded: right or up. */
const barH = (x, y, w, h, c) => { const k = Math.min(4, w / 2, h / 2); return w <= 0 ? "" : `<path d="M${r1(x)} ${r1(y)}h${r1(w - k)}q${k} 0 ${k} ${k}v${r1(h - 2 * k)}q0 ${k} -${k} ${k}h-${r1(w - k)}z" fill="${c}"/>`; };
const barV = (x, y, w, h, c) => { const k = Math.min(4, h / 2, w / 2); return h <= 0 ? "" : `<path d="M${r1(x)} ${r1(y + h)}v-${r1(h - k)}q0 -${k} ${k} -${k}h${r1(w - 2 * k)}q${k} 0 ${k} ${k}v${r1(h - k)}z" fill="${c}"/>`; };
function legend(names, W, y0, colours = S) { let x = 0, y = y0, o = ""; for (const [i, n] of names.entries()) { const t = cut(n, 13, W - 30), w = 20 + wide(t, 13) + 16; if (x + w > W && x) { x = 0; y += 20; } o += `<rect x="${r1(x)}" y="${y - 10}" width="12" height="12" rx="3" fill="${colours[i % colours.length]}"/>${text(x + 18, y, t, { c: INK })}`; x += w; } return [o, y + 14]; }
const wrap = (W, H, body, label) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W + 28} ${Math.round(H + 28)}" width="${W + 28}" height="${Math.round(H + 28)}" role="img" aria-label="${e(label)}" font-family="${FONT}"><rect width="100%" height="100%" rx="12" fill="${BG}"/><g transform="translate(14 14)">${body}</g></svg>`;

/* long names beside horizontal bars; one value at the end of each */
function bars(items, W, y0, { colour = S[0], show = short } = {}) {
  const lab = Math.min(W * 0.36, Math.max(...items.map((x) => wide(x.k, 13))) + 10), vals = Math.max(...items.map((x) => wide(x.t ?? show(x.v), 13))) + 8, max = Math.max(...items.map((x) => x.v), 0), min = Math.min(...items.map((x) => x.v), 0), room = W - lab - vals * (min < 0 ? 2 : 1), at = (v) => lab + (min < 0 ? vals : 0) + ((v - min) / (max - min || 1)) * room, step = 30, h = 18; let o = "";
  items.forEach((x, i) => { const y = y0 + i * step; o += text(0, y + 14, cut(x.k, 13, lab - 8), { c: INK }); if (x.v >= 0) o += barH(at(0), y, at(x.v) - at(0), h, colour) + text(at(x.v) + 6, y + 14, x.t ?? show(x.v), { c: INK }); else o += `<rect x="${r1(at(x.v))}" y="${y}" width="${r1(at(0) - at(x.v))}" height="${h}" rx="3" fill="${S[1]}"/>${text(at(x.v) - 6, y + 14, x.t ?? show(x.v), { a: "end", c: INK })}`; });
  return [o + line(at(0), y0 - 4, at(0), y0 + items.length * step - 8, "#bdbdbd"), y0 + items.length * step];
}
function axisY(lo, hi, W, H, y0, z = 13) { const t = ticks(lo, hi), a = t[0], b = t[t.length - 1], L = Math.max(...t.map((v) => wide(short(v), z))) + 8, y = (v) => y0 + H - ((v - a) / (b - a)) * H; return { L, y, o: t.map((v) => line(L, y(v), W, y(v), v === 0 && a < 0 ? "#9a9a9a" : GRID) + text(L - 6, y(v) + 4, short(v), { a: "end", z })).join("") }; }
function axisX(keys, x, W, y, L) { const w = Math.max(...keys.map((k) => wide(k, 12))) + 12, every = Math.max(1, Math.ceil(w / ((W - L) / Math.max(1, keys.length - 1 || 1)))); let o = "", last = -1e9; keys.forEach((k, i) => { const fin = i === keys.length - 1; if (i % every && !fin) return; const half = wide(k, 12) / 2, px = Math.min(W - half, Math.max(L + half - 12, x(i))); if (px - last < w) return; if (!fin && keys.length - 1 - i < every && x(keys.length - 1) - px < w) return; last = px; o += text(px, y, k, { a: "middle", z: 12 }); }); return o; }

export function chartSvg(c, { width = 640, title = "" } = {}) {
  const W = width - 28; let o = "", y = 4;
  if (c.y && c.kind !== "bars") { o += text(0, 12, cut(c.y, 13, W), { c: MUTE }); y = 30; } else if (c.x) { o += text(0, 12, cut(c.x, 13, W)); y = 30; }
  if (c.kind === "bar") { const s = c.series[0]; const [b, h] = bars(c.keys.map((k, i) => ({ k, v: s.values[i] || 0 })).slice(0, 20), W, y); return wrap(W, h, o + b, title); }
  if (c.kind === "bars") { const [b, h] = bars(c.items.slice(0, 14), W, y); return wrap(W, h, o + b, title); }
  if (c.kind === "stack") { // one row per group, parts side by side with a small gap
    const [L, y1] = legend(c.series.map((s) => s.name), W, y + 4); o += L; y = y1 + 6;
    const tot = c.keys.map((_, i) => c.series.reduce((a, s) => a + Math.max(0, s.values[i] || 0), 0)), lab = Math.min(W * 0.34, Math.max(...c.keys.map((k) => wide(k, 13))) + 10), vals = Math.max(...tot.map((v) => wide(short(v), 13))) + 8, room = W - lab - vals, max = Math.max(...tot) || 1;
    c.keys.slice(0, 16).forEach((k, i) => { let x = lab; o += text(0, y + 14, cut(k, 13, lab - 8), { c: INK }); const live = c.series.map((s, j) => [Math.max(0, s.values[i] || 0), j]).filter((v) => v[0]); live.forEach(([v, j], n) => { const w = (v / max) * room, g = n < live.length - 1 ? 2 : 0; o += n === live.length - 1 ? barH(x, y, w, 18, S[j % S.length]) : `<rect x="${r1(x)}" y="${y}" width="${r1(Math.max(0.5, w - g))}" height="18" fill="${S[j % S.length]}"/>`; x += w; }); o += text(x + 6, y + 14, short(tot[i]), { c: INK }); y += 30; });
    return wrap(W, y, o, title);
  }
  if (c.kind === "pairs" || c.kind === "group") {
    const names = c.kind === "pairs" ? c.names || ["In your data", "Expected"] : c.series.map((s) => s.name), keys = c.kind === "pairs" ? c.items.map((x) => x.k) : c.keys, V = c.kind === "pairs" ? [c.items.map((x) => x.a), c.items.map((x) => x.b)] : c.series.map((s) => s.values), pc = c.kind === "pairs";
    const [L, y1] = legend(names, W, y + 4); o += L; const H = 210, t = ticks(0, Math.max(...V.flat())), b = t[t.length - 1], f = pc ? (v) => `${Math.round(v * 100)}%` : short, l = Math.max(...t.map((v) => wide(f(v), 13))) + 8, top = y1 + 4, py = (v) => top + H - (v / b) * H; o += t.map((v) => line(l, py(v), W, py(v)) + text(l - 6, py(v) + 4, f(v), { a: "end" })).join("");
    const slot = (W - l) / keys.length, w = Math.min(24, (slot * 0.72 - 2 * (V.length - 1)) / V.length); keys.forEach((k, i) => V.forEach((s, j) => { o += barV(l + slot * (i + 0.5) - (V.length * (w + 2) - 2) / 2 + j * (w + 2), py(s[i]), w, top + H - py(s[i]), S[j]); }));
    o += axisX(keys, (i) => l + slot * (i + 0.5), W, top + H + 20, l); return wrap(W, top + H + 26, o, title);
  }
  if (c.kind === "range") {
    const it = c.items.slice(0, 16), lab = Math.min(W * 0.36, Math.max(...it.map((x) => wide(x.k, 13))) + 10), lo = Math.min(...it.map((x) => x.lo), c.zero ? 0 : Infinity), hi = Math.max(...it.map((x) => x.hi), c.zero ? 0 : -Infinity), t = ticks(lo, hi), a = t[0], b = t[t.length - 1], x = (v) => lab + 8 + ((v - a) / (b - a)) * (W - lab - 26), h = it.length * 30;
    o += t.map((v) => line(x(v), y - 4, x(v), y + h, v === 0 ? "#9a9a9a" : GRID) + text(x(v), y + h + 16, short(v), { a: "middle", z: 12 })).join(""); it.forEach((p, i) => { const q = y + i * 30 + 10; o += text(0, q + 4, cut(p.k, 13, lab - 8), { c: INK }) + line(x(p.lo), q, x(p.hi), q, S[0], 2) + `<circle cx="${r1(x(p.m))}" cy="${q}" r="6" fill="${S[0]}" stroke="${BG}" stroke-width="2"/>`; }); return wrap(W, y + h + 22, o, title);
  }
  if (c.kind === "heat") {
    const lab = Math.min(W * 0.3, Math.max(...c.rows.map((k) => wide(k, 12))) + 8), w = (W - lab) / c.cols.length, mix = (v) => { const [p, q] = c.div ? (v >= 0 ? [[37, 125, 224], v] : [[220, 60, 61], -v]) : [[37, 125, 224], v / (Math.max(...c.val.flat()) || 1)], base = [239, 239, 239]; return `rgb(${p.map((k, i) => Math.round(base[i] + (k - base[i]) * Math.min(1, Math.max(0, q)))).join(",")})`; };
    c.cols.forEach((k, i) => { o += text(lab + w * (i + 0.5), y + 2, cut(k, 12, w - 4), { a: "middle", z: 12 }); }); y += 10;
    c.rows.forEach((k, i) => { o += text(0, y + 19, cut(k, 12, lab - 6), { z: 12, c: INK }); c.cols.forEach((_, j) => { const v = c.val[i][j]; if (v === null || v === undefined) return; const strong = c.div ? Math.abs(v) > 0.6 : v / (Math.max(...c.val.flat()) || 1) > 0.6, s = c.pc ? `${Math.round(v * 100)}%` : v.toFixed(2); o += `<rect x="${r1(lab + j * w)}" y="${y}" width="${r1(w - 2)}" height="28" rx="3" fill="${mix(v)}"/>${w > 34 ? text(lab + w * (j + 0.5) - 1, y + 19, s, { a: "middle", z: 12, c: strong ? "#fff" : INK }) : ""}`; }); y += 30; });
    return wrap(W, y, o, title);
  }
  if (c.kind === "line" || c.kind === "forecast") {
    const F = c.points || [], all = c.series.flatMap((s) => s.values).filter((v) => v !== null).concat(F.flatMap((p) => [p.low, p.high])), lo = Math.min(...all), hi = Math.max(...all), H = 220, n = c.keys.length;
    if (c.series.length > 1) { const [L, y1] = legend(c.series.map((s) => s.name), W, y + 4); o += L; y = y1 + 2; } else if (F.length) { const x2 = wide("Recorded", 13) + 44; o += line(0, y, 18, y, S[0], 2) + text(24, y + 4, "Recorded", { c: INK }) + line(x2, y, x2 + 18, y, S[0], 2, "5 4") + text(x2 + 24, y + 4, "Likely, with its range", { c: INK }); y += 18; }
    const A = axisY(lo > 0 && lo > hi * 0.6 && !c.zero ? lo - (hi - lo) * 0.3 : Math.min(0, lo), hi, W, H, y), x = (i) => A.L + 8 + (i / Math.max(1, n - 1)) * (W - A.L - 18), path = (v, from = 0) => { let d = "", on = 0; v.forEach((q, i) => { if (q === null || q === undefined) { on = 0; return; } d += `${on ? "L" : "M"}${r1(x(i + from))} ${r1(A.y(q))}`; on = 1; }); return d; }; o += A.o;
    const dot = (i, v, k) => `<circle cx="${r1(x(i))}" cy="${r1(A.y(v))}" r="5" fill="${k}" stroke="${BG}" stroke-width="2"/>`;
    if (F.length) { const s = c.series[0].values, m = s.length, z = s[m - 1], up = [z, ...F.map((p) => p.high)], dn = [z, ...F.map((p) => p.low)]; o += `<path d="${path(up, m - 1)}${dn.map((q, i) => [q, i]).reverse().map(([q, i]) => `L${r1(x(m - 1 + i))} ${r1(A.y(q))}`).join("")}Z" fill="${S[0]}" opacity=".12"/><path d="${path([z, ...F.map((p) => p.value)], m - 1)}" fill="none" stroke="${S[0]}" stroke-width="2" stroke-dasharray="5 4"/>`; }
    c.series.forEach((s, j) => { o += `<path d="${path(s.values)}" fill="none" stroke="${S[j % S.length]}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`; });
    const s = c.series[0].values, end = F.length ? [n - 1, F[F.length - 1].value] : [s.length - 1, s[s.length - 1]]; if (c.series.length === 1 && end[1] !== null) { const t = short(end[1]), prev = F.length ? F.length > 1 ? F[F.length - 2].value : s[s.length - 1] : s[s.length - 2] ?? 0, up = A.y(end[1]) > y + 26 && (prev <= end[1] || A.y(end[1]) > y + H - 22); o += dot(end[0], end[1], S[0]) + text(Math.min(W, x(end[0]) + 6), A.y(end[1]) + (up ? -11 : 20), t, { a: "end", c: INK, b: 1 }); }
    o += axisX(c.keys, x, W, y + H + 20, A.L); return wrap(W, y + H + 26, o, title);
  }
  return "";
}
