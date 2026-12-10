// The lab's graph: plots (x, y) readings, with an optional least-squares best-fit line and its statistics.
// Pure SVG and arithmetic, so the tests can call `fitLine` without a browser.

const NS = "http://www.w3.org/2000/svg";
const node = (tag, attrs = {}, text = "") => {
  const el = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  if (text) el.textContent = text;
  return el;
};

/** Valid numeric pairs from rows of text or numbers. Blank or non-numeric cells are skipped. */
export function validPoints(rows) {
  return (rows || [])
    .filter((row) => Array.isArray(row) && String(row[0] ?? "").trim() !== "" && String(row[1] ?? "").trim() !== "")
    .map(([x, y]) => [Number(x), Number(y)])
    .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
}

/** Least-squares line through the points, with R² and an approximate 95% interval for the gradient. Needs 2+ points. */
export function fitLine(points) {
  const n = points.length;
  if (n < 2) return null;
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const meanX = xs.reduce((a, b) => a + b, 0) / n, meanY = ys.reduce((a, b) => a + b, 0) / n;
  const sxx = xs.reduce((sum, x) => sum + (x - meanX) ** 2, 0);
  if (!sxx) return null; // every x is the same: a vertical line has no gradient
  const sxy = points.reduce((sum, [x, y]) => sum + (x - meanX) * (y - meanY), 0);
  const slope = sxy / sxx, intercept = meanY - slope * meanX;
  const ssRes = points.reduce((sum, [x, y]) => sum + (y - (slope * x + intercept)) ** 2, 0);
  const ssTot = ys.reduce((sum, y) => sum + (y - meanY) ** 2, 0);
  const r2 = ssTot ? 1 - ssRes / ssTot : 1;
  const slopeError = n > 2 ? Math.sqrt(ssRes / (n - 2) / sxx) : null;
  return { slope, intercept, r2, rmse: Math.sqrt(ssRes / n), interval: slopeError == null ? null : 1.96 * slopeError, n };
}

const nice = (value) => {
  if (!Number.isFinite(value)) return "";
  const abs = Math.abs(value);
  if (abs !== 0 && (abs >= 10000 || abs < 0.01)) return value.toExponential(1);
  return String(Number(value.toPrecision(3)));
};

/** Draws the graph. Returns { svg, stats } where stats is a one-line summary for screen readers and for the page. */
export function labGraph(rows, xLabel, yLabel, { fit = true } = {}) {
  const W = 720, H = 360;
  const svg = node("svg", { class: "lab-graph", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${yLabel} against ${xLabel}` });
  const points = validPoints(rows);
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const xMin = Math.min(...xs, 0), xMax = Math.max(...xs, 1), yMin = Math.min(...ys, 0), yMax = Math.max(...ys, 1);
  const pad = { l: 98, r: 28, t: 22, b: 88 }, iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const px = (x) => pad.l + ((x - xMin) / (xMax - xMin || 1)) * iw;
  const py = (y) => pad.t + ih - ((y - yMin) / (yMax - yMin || 1)) * ih;
  for (let i = 0; i <= 4; i++) {
    const x = pad.l + (iw * i) / 4, y = pad.t + (ih * i) / 4;
    svg.append(node("line", { x1: x, y1: pad.t, x2: x, y2: pad.t + ih, class: "lab-gridline" }));
    svg.append(node("line", { x1: pad.l, y1: y, x2: pad.l + iw, y2: y, class: "lab-gridline" }));
    svg.append(node("text", { x, y: pad.t + ih + 28, class: "lab-tick", "text-anchor": "middle" }, nice(xMin + ((xMax - xMin) * i) / 4)));
    svg.append(node("text", { x: pad.l - 10, y: y + 7, class: "lab-tick", "text-anchor": "end" }, nice(yMax - ((yMax - yMin) * i) / 4)));
  }
  svg.append(node("line", { x1: pad.l, y1: pad.t + ih, x2: pad.l + iw, y2: pad.t + ih, class: "lab-axis" }));
  svg.append(node("line", { x1: pad.l, y1: pad.t, x2: pad.l, y2: pad.t + ih, class: "lab-axis" }));

  let stats = "Add at least two valid rows to plot a trend.";
  const line = fit ? fitLine(points) : null;
  if (line) svg.append(node("line", { x1: px(xMin), y1: py(line.slope * xMin + line.intercept), x2: px(Math.max(...xs)), y2: py(line.slope * Math.max(...xs) + line.intercept), class: "lab-fit" }));
  else if (!fit && points.length > 1) svg.append(node("polyline", { points: [...points].sort((a, b) => a[0] - b[0]).map(([x, y]) => `${px(x)},${py(y)}`).join(" "), class: "lab-fit lab-join" }));
  points.forEach(([x, y]) => svg.append(node("circle", { cx: px(x), cy: py(y), r: 8, class: "lab-point" })));

  if (points.length >= 2) {
    if (line) stats = `Gradient ${line.slope.toPrecision(4)}${line.interval ? ` ± ${line.interval.toPrecision(2)} (approx. 95% interval)` : ""} · intercept ${line.intercept.toPrecision(4)} · R² ${line.r2.toFixed(3)}`;
    else if (!fit) stats = "Points are joined in order: this practical records counts or categories, so a best-fit line is not used.";
    else stats = "These x-values are all the same, so no gradient can be found. Enter readings at different x-values.";
  }
  svg.append(node("text", { x: pad.l + iw / 2, y: H - 14, class: "lab-axis-label", "text-anchor": "middle" }, xLabel));
  svg.append(node("text", { x: 24, y: pad.t + ih / 2, class: "lab-axis-label", "text-anchor": "middle", transform: `rotate(-90 24 ${pad.t + ih / 2})` }, yLabel));
  return { svg, stats };
}
