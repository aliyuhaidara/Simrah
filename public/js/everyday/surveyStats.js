// v2.96 The statistics a project's Chapter Four needs, worked out exactly on the phone: tables, means, reliability, and tests with real p-values.
const lg = (x) => { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.001208650973866179, -0.000005395239384953]; let y = x, t = x + 5.5; t -= (x + .5) * Math.log(t); let s = 1.000000000190015; for (const k of c) s += k / ++y; return -t + Math.log(2.5066282746310005 * s / x); };
/** Upper incomplete gamma, for chi-square. */
function gammaQ(a, x) {
  if (x <= 0) return 1; if (x < a + 1) { let sum = 1 / a, d = sum, n = a; for (let i = 0; i < 1000; i++) { n++; d *= x / n; sum += d; if (Math.abs(d) < Math.abs(sum) * 1e-14) break; } return 1 - sum * Math.exp(-x + a * Math.log(x) - lg(a)); }
  let b = x + 1 - a, c = 1e300, d = 1 / b, h = d; for (let i = 1; i < 1000; i++) { const an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300; c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const e = d * c; h *= e; if (Math.abs(e - 1) < 1e-14) break; } return Math.exp(-x + a * Math.log(x) - lg(a)) * h;
}
/** Regularised incomplete beta, for t and F. */
function beta(x, a, b) {
  if (x <= 0) return 0; if (x >= 1) return 1; const f = Math.exp(lg(a + b) - lg(a) - lg(b) + a * Math.log(x) + b * Math.log(1 - x));
  const cf = (x, a, b) => { let c = 1, d = 1 - (a + b) * x / (a + 1); if (Math.abs(d) < 1e-300) d = 1e-300; d = 1 / d; let h = d; for (let m = 1; m < 1000; m++) { let aa = m * (b - m) * x / ((a + 2 * m - 1) * (a + 2 * m)); d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; h *= d * c; aa = -(a + m) * (a + b + m) * x / ((a + 2 * m) * (a + 2 * m + 1)); d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const e = d * c; h *= e; if (Math.abs(e - 1) < 1e-14) break; } return h; };
  return x < (a + 1) / (a + b + 2) ? f * cf(x, a, b) / a : 1 - f * cf(1 - x, b, a) / b;
}
export const pChi = (x, df) => gammaQ(df / 2, x / 2);
export const pF = (f, d1, d2) => (f <= 0 ? 1 : beta(d2 / (d2 + d1 * f), d2 / 2, d1 / 2));
export const pT = (t, df) => beta(df / (df + t * t), df / 2, .5);
export const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
export const variance = (a) => { const m = mean(a); return a.length < 2 ? 0 : a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1); };
export const sd = (a) => Math.sqrt(variance(a));
export const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export function chiSquare(rows) {
  const R = rows.filter((r) => r.some((v) => v)), keep = (R[0] || []).map((_, j) => R.some((r) => r[j])), T = R.map((r) => r.filter((_, j) => keep[j])); if (T.length < 2 || T[0].length < 2) return null;
  const rs = T.map((r) => r.reduce((a, b) => a + b, 0)), cs = T[0].map((_, j) => T.reduce((a, r) => a + r[j], 0)), n = rs.reduce((a, b) => a + b, 0); let x = 0, low = 0, cells = 0; T.forEach((r, i) => r.forEach((o, j) => { const e = rs[i] * cs[j] / n; x += (o - e) ** 2 / e; cells++; if (e < 5) low++; })); const df = (T.length - 1) * (T[0].length - 1);
  return { x, df, p: pChi(x, df), n, v: Math.sqrt(x / (n * Math.min(T.length - 1, T[0].length - 1))), low: low / cells };
}
/** Welch's t: it does not assume the two groups vary equally. */
export function tTest(a, b) { if (a.length < 2 || b.length < 2) return null; const va = variance(a) / a.length, vb = variance(b) / b.length; if (va + vb === 0) return null; const t = (mean(a) - mean(b)) / Math.sqrt(va + vb), df = (va + vb) ** 2 / (va ** 2 / (a.length - 1) + vb ** 2 / (b.length - 1)); return { t, df, p: pT(t, df) }; }
export function anova(groups) { const g = groups.filter((x) => x.length > 1); if (g.length < 2) return null; const all = g.flat(), m = mean(all), sb = g.reduce((s, x) => s + x.length * (mean(x) - m) ** 2, 0), sw = g.reduce((s, x) => s + x.reduce((q, v) => q + (v - mean(x)) ** 2, 0), 0), d1 = g.length - 1, d2 = all.length - g.length; if (!sw || d2 < 1) return null; const f = (sb / d1) / (sw / d2); return { f, d1, d2, p: pF(f, d1, d2) }; }
export function pearson(x, y) { const n = x.length; if (n < 3) return null; const mx = mean(x), my = mean(y); let a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { a += (x[i] - mx) * (y[i] - my); b += (x[i] - mx) ** 2; c += (y[i] - my) ** 2; } if (!b || !c) return null; const r = a / Math.sqrt(b * c), df = n - 2, t = Math.abs(r) >= 1 ? Infinity : r * Math.sqrt(df / (1 - r * r)); return { r, df, p: Number.isFinite(t) ? pT(t, df) : 0 }; }
/** Cronbach's alpha over people who answered every item: rows = people, columns = items. */
export function alpha(rows) { const k = rows[0]?.length || 0; if (k < 2 || rows.length < 3) return null; const items = Array.from({ length: k }, (_, j) => variance(rows.map((r) => r[j])).valueOf()).reduce((a, b) => a + b, 0), tot = variance(rows.map((r) => r.reduce((a, b) => a + b, 0))); return tot ? k / (k - 1) * (1 - items / tot) : null; }
export const pText = (p) => (p < .001 ? "p < .001" : `p = ${p.toFixed(3).replace(/^0/, "")}`);

/* ---------- a questionnaire's answers ---------- */
export const scored = (q, v, k) => (q.rev ? k + 1 - v : v);
export function sectionsOf(questions) { const out = [{ title: "", items: [] }]; for (const q of questions) if (q.t === "head") out.push({ title: q.q, items: [] }); else out.at(-1).items.push(q); return out.filter((s) => s.items.length); }
/** One question, summed up. */
export function describe(q, rows, scale) {
  const v = rows.map((r) => r.a[q.id]).filter((x) => x !== undefined), n = v.length;
  if (q.t === "one") return { n, table: q.o.map((o, i) => { const c = v.filter((x) => x === i).length; return [o, c, n ? c / n * 100 : 0]; }) };
  if (q.t === "many") return { n, multi: true, table: q.o.map((o, i) => { const c = v.filter((x) => x.includes(i)).length; return [o, c, n ? c / n * 100 : 0]; }) };
  if (q.t === "scale") { const s = v.map((x) => scored(q, x, scale.length)); return { n, table: scale.map((o, i) => { const c = v.filter((x) => x === i + 1).length; return [o, c, n ? c / n * 100 : 0]; }), mean: n ? mean(s) : null, sd: n > 1 ? sd(s) : null }; }
  if (q.t === "num") return { n, mean: n ? mean(v) : null, sd: n > 1 ? sd(v) : null, median: n ? median(v) : null, min: n ? Math.min(...v) : null, max: n ? Math.max(...v) : null };
  return { n, words: v };
}
/** Does one answer go with another? Picks the right test for the two kinds of question. */
export function relate(a, b, rows, scale) {
  const R = rows.filter((r) => r.a[a.id] !== undefined && r.a[b.id] !== undefined), num = (q) => q.t === "num" || q.t === "scale", val = (q, r) => (q.t === "scale" ? scored(q, r.a[q.id], scale.length) : r.a[q.id]);
  if (a.t === "one" && b.t === "one") { const table = a.o.map((_, i) => b.o.map((_, j) => R.filter((r) => r.a[a.id] === i && r.a[b.id] === j).length)), c = chiSquare(table); return { kind: "chi", n: R.length, table, rowsAre: a.o, colsAre: b.o, ...(c || { none: true }) }; }
  if (num(a) && num(b)) { const c = pearson(R.map((r) => val(a, r)), R.map((r) => val(b, r))); return { kind: "r", n: R.length, ...(c || { none: true }) }; }
  const g = a.t === "one" ? a : b, m = g === a ? b : a; if (g.t !== "one" || !num(m)) return null;
  const groups = g.o.map((o, i) => ({ name: o, v: R.filter((r) => r.a[g.id] === i).map((r) => val(m, r)) })).filter((x) => x.v.length), means = groups.map((x) => [x.name, x.v.length, mean(x.v), sd(x.v)]);
  const c = groups.length === 2 ? tTest(groups[0].v, groups[1].v) : anova(groups.map((x) => x.v)); return { kind: groups.length === 2 ? "t" : "f", n: R.length, means, group: g, measure: m, ...(c || { none: true }) };
}
export function csv(questions, scale, rows) { const qs = questions.filter((q) => q.t !== "head"), c = (x) => { let s = String(x ?? ""); if (/^[=+\-@\t]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }, show = (q, v) => (v === undefined ? "" : q.t === "one" ? q.o[v] : q.t === "many" ? v.map((i) => q.o[i]).join("; ") : v); return `\ufeff${[["No.", "Date", ...qs.map((q) => q.q)], ...rows.map((r, i) => [i + 1, r.at, ...qs.map((q) => show(q, r.a[q.id]))])].map((r) => r.map(c).join(",")).join("\r\n")}`; }
