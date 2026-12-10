// v2.18.2 Small, exact statistics for the research lab and the Analyse tab (no libraries).
export const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
export const variance = (a) => { const m = mean(a); return a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1); };
export const sd = (a) => Math.sqrt(variance(a));
export const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export function tTest(a, b) {
  const na = a.length, nb = b.length, sp = Math.sqrt(((na - 1) * variance(a) + (nb - 1) * variance(b)) / (na + nb - 2));
  return (mean(a) - mean(b)) / (sp * Math.sqrt(1 / na + 1 / nb));
}
export function pearson(x, y) {
  const mx = mean(x), my = mean(y);
  const num = x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0);
  const den = Math.sqrt(x.reduce((s, v) => s + (v - mx) ** 2, 0) * y.reduce((s, v) => s + (v - my) ** 2, 0));
  return den === 0 ? 0 : num / den;
}
export function regression(x, y) {
  const mx = mean(x), my = mean(y); const sxx = x.reduce((s, v) => s + (v - mx) ** 2, 0);
  const slope = sxx ? x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0) / sxx : 0;
  return { slope, intercept: my - slope * mx, r2: pearson(x, y) ** 2 };
}
/** Reads pasted numbers: one value per line, or two columns (comma, tab or space) for a pair of variables. */
export function parseColumns(text) {
  const rows = String(text || "").trim().split(/\n+/).map((l) => l.trim().split(/[\s,;\t]+/).map(Number).filter((n) => Number.isFinite(n))).filter((r) => r.length);
  const first = rows.map((r) => r[0]); const second = rows.filter((r) => r.length > 1).map((r) => r[1]);
  return { a: first, b: second.length === first.length ? second : [] };
}
const f = (n) => (Number.isFinite(n) ? (Math.abs(n) >= 1000 || (Math.abs(n) < 0.001 && n !== 0) ? n.toExponential(3) : Number(n.toFixed(4)).toString()) : "–");
export function summarise(text) {
  const { a, b } = parseColumns(text);
  if (a.length < 2) return null;
  const rows = [["Observations", a.length], ["Mean", f(mean(a))], ["Median", f(median(a))], ["Standard deviation", f(sd(a))], ["Minimum", f(Math.min(...a))], ["Maximum", f(Math.max(...a))]];
  if (b.length === a.length) { const rg = regression(a, b); rows.push(["Second column mean", f(mean(b))], ["Second column SD", f(sd(b))], ["Pearson r", f(pearson(a, b))], ["R²", f(rg.r2)], ["Slope (y on x)", f(rg.slope)], ["t (two groups)", f(tTest(a, b))]); }
  return { rows, a, b, text: rows.map(([k, v]) => `${k}: ${v}`).join("\n") };
}
