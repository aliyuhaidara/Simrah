// v1.64 Drawings for brain training: the cover art of each exercise, Whot cards and the chess pieces, drawn on the
// phone as SVG (nothing to download, sharp on every screen, the same in light and dark mode).
const NS = "http://www.w3.org/2000/svg";
export function svg(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) el.setAttribute(k, String(v));
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(typeof k === "string" ? document.createTextNode(k) : k);
  return el;
}

/* ---------- shapes (Whot, Code Breaker) ---------- */
export function shapePath(shape, cx, cy, r) {
  if (shape === "circle") return svg("circle", { cx, cy, r });
  if (shape === "square") return svg("rect", { x: cx - r * 0.86, y: cy - r * 0.86, width: r * 1.72, height: r * 1.72, rx: r * 0.08 });
  if (shape === "triangle") return svg("path", { d: `M${cx} ${cy - r}L${cx + r * 1.02} ${cy + r * 0.8}H${cx - r * 1.02}Z` });
  if (shape === "cross") { const a = r * 0.36; return svg("path", { d: `M${cx - a} ${cy - r}h${2 * a}v${r - a}h${r - a}v${2 * a}h-${r - a}v${r - a}h-${2 * a}v-${r - a}h-${r - a}v-${2 * a}h${r - a}z` }); }
  if (shape === "star") {
    let d = "";
    for (let k = 0; k < 10; k++) { const rr = k % 2 ? r * 0.45 : r * 1.05, a = -Math.PI / 2 + (k * Math.PI) / 5; d += `${k ? "L" : "M"}${(cx + rr * Math.cos(a)).toFixed(2)} ${(cy + rr * Math.sin(a)).toFixed(2)}`; }
    return svg("path", { d: d + "Z" });
  }
  return svg("g");
}

/* ---------- Whot cards ---------- */
export function whotCard(c, { small = false } = {}) {
  const ink = "#8f1d33";
  const s = svg("svg", { viewBox: "0 0 60 84", class: "gx-card" + (small ? " small" : ""), role: "img", "aria-label": c.shape === "whot" ? "Whot 20" : `${c.n} ${c.shape}` });
  s.append(svg("rect", { x: 1, y: 1, width: 58, height: 82, rx: 7, fill: "#fffaf2", stroke: "#d6c7b5", "stroke-width": 1.5 }));
  const g = svg("g", { fill: ink });
  if (c.shape === "whot") {
    g.append(svg("text", { x: 30, y: 47, "text-anchor": "middle", "font-size": 15, "font-weight": 900, "font-family": "system-ui, sans-serif", "letter-spacing": 1 }, "WHOT"));
    g.append(svg("text", { x: 6, y: 15, "font-size": 11, "font-weight": 800, "font-family": "system-ui, sans-serif" }, "20"));
    g.append(svg("text", { x: 54, y: 78, "text-anchor": "end", "font-size": 11, "font-weight": 800, "font-family": "system-ui, sans-serif" }, "20"));
  } else {
    g.append(svg("text", { x: 6, y: 15, "font-size": 12, "font-weight": 800, "font-family": "system-ui, sans-serif" }, String(c.n)), shapePath(c.shape, 10, 22, 3.6));
    g.append(svg("text", { x: 54, y: 78, "text-anchor": "end", "font-size": 12, "font-weight": 800, "font-family": "system-ui, sans-serif" }, String(c.n)));
    g.append(shapePath(c.shape, 30, 44, 15));
  }
  s.append(g);
  return s;
}
export function whotBack({ small = false } = {}) {
  const s = svg("svg", { viewBox: "0 0 60 84", class: "gx-card back" + (small ? " small" : ""), "aria-hidden": "true" });
  s.append(svg("rect", { x: 1, y: 1, width: 58, height: 82, rx: 7, fill: "#7a1730", stroke: "#4c0d1d", "stroke-width": 1.5 }),
    svg("rect", { x: 6, y: 6, width: 48, height: 72, rx: 4, fill: "none", stroke: "#e9c46a", "stroke-width": 1, opacity: 0.7 }),
    svg("text", { x: 30, y: 46, "text-anchor": "middle", "font-size": 12, "font-weight": 900, fill: "#e9c46a", "font-family": "system-ui, sans-serif", transform: "rotate(-30 30 42)", "letter-spacing": 1 }, "WHOT"));
  return s;
}

/* ---------- chess pieces (our own simple Staunton outlines) ---------- */
const PIECE = {
  p: ["M22.5 9a4 4 0 0 0-3.2 6.4A6 6 0 0 0 16.5 21a6 6 0 0 0 2.6 4.9C15 27.6 12.5 31.6 12.5 36.5h20c0-4.9-2.5-8.9-6.6-10.6A6 6 0 0 0 28.5 21a6 6 0 0 0-2.8-5.6A4 4 0 0 0 22.5 9z"],
  r: ["M13 11h4.5v3.5h3V11h4v3.5h3V11H32v6.5l-3 3V31l3 3H13l3-3V20.5l-3-3z", "M16 20.5h13"],
  n: ["M13 37h20c0-10-1.5-17-5.5-22.5C25 10.5 21.5 8.5 18 8.5l-1 3.6c-1.6.4-3.1 1.7-4.6 3.8L9.6 21.4l1.8 2.7 3.4-.9 2-2.3 4.9-.6C18.1 24.5 14.2 30 13 37z"],
  b: ["M22.5 11.5c-5.2 4-7.8 9.2-5.8 14.5h11.6c2-5.3-.6-10.5-5.8-14.5z", "M16.5 27h12l-1 3.5h-10z", "M24.6 16.5l-4.2 5.2"],
  q: ["M13 33L10.5 15l5.8 9.6L16.8 11l3.7 12.5L22.5 9.5l2 14 3.7-12.5.5 13.6 5.8-9.6L32 33z"],
  k: ["M21.5 5.5h2v3h3v2h-3V14h-2v-3.5h-3v-2h3z", "M14 33c-3.4-6.3-1.3-13.4 4-14.4 2.1-.4 3.6.6 4.5 2.1.9-1.5 2.4-2.5 4.5-2.1 5.3 1 7.4 8.1 4 14.4z"],
};
export function chessPiece(x) {
  const white = x === x.toUpperCase(), k = x.toLowerCase();
  const fill = white ? "#fbfaf7" : "#22252b", line = white ? "#2b2f36" : "#0d0f12", detail = white ? "#2b2f36" : "#d9dde3";
  const s = svg("svg", { viewBox: "0 0 45 45", class: "gx-piece", "aria-hidden": "true" });
  const g = svg("g", { fill, stroke: line, "stroke-width": 1.5, "stroke-linejoin": "round", "stroke-linecap": "round" });
  PIECE[k].forEach((d, i) => g.append(svg("path", { d, ...(i > 0 && (k === "r" || k === "b") ? { fill: "none", stroke: detail } : {}) })));
  if (k === "q") for (const [cx, cy] of [[10.5, 13.5], [16.8, 9.5], [22.5, 8], [28.2, 9.5], [34.5, 13.5]]) g.append(svg("circle", { cx, cy, r: 2 }));
  if (k === "b") g.append(svg("circle", { cx: 22.5, cy: 9.2, r: 2.2 }));
  if (k === "n") g.append(svg("circle", { cx: 16.8, cy: 15.6, r: 1.1, fill: detail, stroke: "none" }));
  g.append(svg("path", { d: k === "p" ? "M11.5 37h22v3.2h-22z" : "M11 35h23v4.2H11z" }));
  s.append(g);
  return s;
}

/* ---------- cover art for each exercise ---------- */
const cover = (bg, ...kids) => {
  const s = svg("svg", { viewBox: "0 0 160 96", class: "gx-art", "aria-hidden": "true", preserveAspectRatio: "xMidYMid slice" });
  const id = "g" + Math.random().toString(36).slice(2, 8);
  s.append(svg("defs", {}, svg("linearGradient", { id, x1: 0, y1: 0, x2: 1, y2: 1 }, svg("stop", { offset: 0, "stop-color": bg[0] }), svg("stop", { offset: 1, "stop-color": bg[1] }))),
    svg("rect", { width: 160, height: 96, fill: `url(#${id})` }), ...kids);
  return s;
};
const tile = (x, y, l, v, w = 22) => svg("g", {}, svg("rect", { x, y, width: w, height: w, rx: 4, fill: "#f4e4c1", stroke: "#b08d57" }), svg("text", { x: x + w / 2, y: y + w * 0.72, "text-anchor": "middle", "font-size": w * 0.6, "font-weight": 800, fill: "#3b2a14", "font-family": "system-ui, sans-serif" }, l), v ? svg("text", { x: x + w - 3, y: y + w - 3, "text-anchor": "end", "font-size": 6, fill: "#3b2a14", "font-family": "system-ui, sans-serif" }, String(v)) : null);
const ART = {
  ayo: () => cover(["#3b2414", "#6b3f1f"], svg("rect", { x: 12, y: 20, width: 136, height: 56, rx: 26, fill: "#8b5a2b", stroke: "#4a2c12", "stroke-width": 2 }),
    ...[0, 1].flatMap((r) => [0, 1, 2, 3, 4, 5].map((c) => svg("circle", { cx: 33 + c * 19, cy: 37 + r * 22, r: 8, fill: "#5a3415" }))),
    ...[[33, 37], [37, 40], [52, 59], [71, 37], [74, 40], [68, 39], [109, 59], [128, 37]].map(([cx, cy]) => svg("circle", { cx, cy, r: 2.6, fill: "#e8d5b0" }))),
  whot: () => cover(["#4a0d1f", "#8f1d33"], ...[[-14, 52], [0, 80], [14, 108]].map(([a, x], k) => { const g = svg("g", { transform: `rotate(${a} ${x} 80)` }); const c = whotCard({ shape: ["star", "circle", "whot"][k], n: [5, 14, 20][k] }); c.setAttribute("x", x - 20); c.setAttribute("y", 18); c.setAttribute("width", 40); c.setAttribute("height", 56); g.append(c); return g; })),
  ludo: () => cover(["#0f172a", "#1e293b"], ...[["#dc2626", 30, 14], ["#16a34a", 86, 14], ["#eab308", 86, 52], ["#2563eb", 30, 52]].map(([c, x, y]) => svg("rect", { x, y, width: 44, height: 30, rx: 6, fill: c, opacity: 0.9 })),
    svg("rect", { x: 66, y: 34, width: 28, height: 28, rx: 6, fill: "#fff" }), ...[[73, 41], [87, 55], [80, 48], [73, 55], [87, 41]].map(([cx, cy]) => svg("circle", { cx, cy, r: 2.6, fill: "#0f172a" }))),
  chess: () => { const kids = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) kids.push(svg("rect", { x: c * 20, y: 16 + r * 20, width: 20, height: 20, fill: (r + c) % 2 ? "#7c5a3a" : "#e8d3b0" })); const k = chessPiece("N"); k.setAttribute("x", 38); k.setAttribute("y", 6); k.setAttribute("width", 52); k.setAttribute("height", 52); const q = chessPiece("q"); q.setAttribute("x", 84); q.setAttribute("y", 26); q.setAttribute("width", 46); q.setAttribute("height", 46); return cover(["#1c1917", "#44403c"], ...kids, k, q); },
  draughts: () => { const kids = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) kids.push(svg("rect", { x: c * 20, y: 16 + r * 20, width: 20, height: 20, fill: (r + c) % 2 ? "#2f4f3a" : "#d9c9a3" })); for (const [c, r, w] of [[1, 0, 0], [3, 0, 0], [2, 1, 1], [5, 2, 0], [6, 1, 1], [4, 3, 1]]) kids.push(svg("circle", { cx: c * 20 + 10, cy: 26 + r * 20, r: 8, fill: w ? "#f8f5ee" : "#1c1917", stroke: w ? "#a8a29e" : "#000", "stroke-width": 1.5 })); return cover(["#14532d", "#1f2937"], ...kids); },
  wordgrid: () => cover(["#3f2a14", "#7c5a2e"], tile(22, 36, "W", 4), tile(46, 36, "O", 1), tile(70, 36, "R", 1), tile(94, 36, "D", 2), tile(70, 12, "A", 1), tile(70, 60, "E", 1), tile(118, 36, "S", 1)),
  picwords: () => cover(["#0c4a6e", "#0e7490"], svg("circle", { cx: 40, cy: 40, r: 22, fill: "rgba(255,255,255,.16)" }), svg("circle", { cx: 98, cy: 40, r: 22, fill: "rgba(255,255,255,.16)" }),
    svg("text", { x: 69, y: 47, "text-anchor": "middle", "font-size": 22, "font-weight": 800, fill: "#fff" }, "+"), svg("circle", { cx: 40, cy: 40, r: 9, fill: "#fbbf24" }), svg("path", { d: "M86 48c4-14 20-14 24 0", stroke: "#fff", "stroke-width": 3, fill: "none" }),
    ...[..."WORD"].map((l, k) => tile(48 + k * 17, 70, l, 0, 15))),
  codebreak: () => cover(["#111827", "#312e81"], ...[0, 1, 2].map((r) => svg("g", {}, ...["#ef4444", "#22c55e", "#3b82f6", "#eab308"].map((c, k) => svg("circle", { cx: 34 + k * 22, cy: 22 + r * 24, r: 7.5, fill: [["#ef4444", "#22c55e", "#3b82f6", "#eab308"], ["#3b82f6", "#ef4444", "#a855f7", "#eab308"], ["#22c55e", "#3b82f6", "#eab308", "#ef4444"]][r][k] })),
    ...[0, 1, 2, 3].map((k) => svg("circle", { cx: 128 + (k % 2) * 8, cy: 18 + r * 24 + Math.floor(k / 2) * 8, r: 2.6, fill: k < [1, 2, 4][r] ? "#fff" : "rgba(255,255,255,.25)" }))))),
  nonogram: () => { const pat = ["01110", "11011", "11111", "01010", "01110"]; const kids = []; pat.forEach((row, r) => [...row].forEach((v, c) => kids.push(svg("rect", { x: 55 + c * 14, y: 14 + r * 14, width: 13, height: 13, rx: 2, fill: v === "1" ? "#f8fafc" : "rgba(255,255,255,.12)" })))); return cover(["#134e4a", "#0f766e"], ...kids, ...[0, 1, 2, 3, 4].map((r) => svg("text", { x: 48, y: 24 + r * 14, "text-anchor": "end", "font-size": 8, fill: "#ccfbf1", "font-family": "system-ui" }, ["3", "2 2", "5", "1 1", "3"][r]))); },
};
/** Cover art for an exercise: its own drawing, or (for the quick exercises) its mark on a pattern in its colour. */
export function artFor(g, color = "#334155") {
  if (ART[g.id]) return ART[g.id]();
  const dots = [];
  for (let k = 0; k < 7; k++) dots.push(svg("circle", { cx: 20 + k * 22, cy: 80 - (k % 3) * 18, r: 6 + (k % 4) * 3, fill: "rgba(255,255,255,.10)" }));
  return cover([color, "#0f172a"], ...dots, svg("text", { x: 80, y: 60, "text-anchor": "middle", "font-size": 34, "font-weight": 800, fill: "rgba(255,255,255,.92)", "font-family": "system-ui, sans-serif", "letter-spacing": 2 }, g.mark || g.name.slice(0, 2).toUpperCase()));
}
