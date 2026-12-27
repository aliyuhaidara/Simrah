// v2.81 Simulated data for Chapter Four. When a researcher has no data yet, Simrah can design a realistic dataset for
// the study itself (the variables, their scales, the sample size and the relationships the hypotheses expect), generate
// it with a fixed random seed, and analyse it for real: descriptive statistics, frequencies, correlations with p-values
// and the model comparison of the experiment bench. The chapter is then complete and internally consistent, and it says
// plainly that the data are simulated, so the researcher knows to replace them with field data before submission.
// v2.82 more like real field data: Simrah first thinks the study through (population, instrument, published figures
// for each variable, expected effects) and then designs the data from that; incomes and costs are skewed, counts are
// whole numbers, questionnaire scales are built from item responses (so the instrument has a Cronbach's alpha), the
// main predictors are correlated with each other as they are in life, and some questionnaires are never returned.

import { rng } from "./experiment.js";

const clip = (s, n) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const slug = (s) => clip(s, 40).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "var";
const fin = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** What the AI is asked for (JSON only). */
export const SPEC_GUIDE = `Return JSON { "n": usable sample size (30 to 1500, what a study like this at this level really achieves; follow the sample-size reasoning), "distributed": how many were approached or questionnaires given out (n or more; realistic response rate), "unit": "respondents|patients|households|firms|students|plots|samples…", "instrument": "how the data would be collected, one sentence", "outcome": "name of the dependent variable", "inter": 0 to 0.4 (how strongly the main predictors move together in real life), "variables": [ { "name": "short_snake_case", "label": "what it measures, with its unit", "kind": "numeric|likert|category", "dist": "normal|skewed|count" (numeric only: skewed for income, cost, price, time, size, distance; count for numbers of children, visits, episodes, employees), "mean": number (numeric and likert), "sd": number, "min": number, "max": number, "decimals": 0-2, "levels": ["for category"], "probs": [shares that add to 1, for category], "items": number of questionnaire items (likert only, 3 to 8), "basis": "where these values come from: a named survey, report or typical published finding for this population (one short phrase)" } ], "effects": [ { "from": "predictor name", "strength": -0.8 to 0.8, "why": "the hypothesis, theory or prior finding it follows" } ] }. Use 4 to 12 variables including the outcome and 2 to 4 demographic ones (age, gender, education…). Likert scales are mean scores from 1 to 5. Every mean, SD, share and range must be realistic for this population, setting and year (use the figures from your thinking), never round placeholder numbers. Effects are modest and plausible (most between 0.1 and 0.5; at least one weak or not significant, as real studies find).`;

/** Keeps only what the generator understands, with safe limits. */
export function cleanSpec(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const seen = new Set();
  const variables = (Array.isArray(r.variables) ? r.variables : []).slice(0, 14).map((v) => {
    let name = slug(v?.name || v?.label); while (seen.has(name)) name += "_2"; seen.add(name);
    const kind = ["numeric", "likert", "category"].includes(v?.kind) ? v.kind : Array.isArray(v?.levels) && v.levels.length ? "category" : "numeric";
    const out = { name, label: clip(v?.label || name, 120), kind };
    if (kind === "category") {
      const levels = (Array.isArray(v.levels) ? v.levels : []).map((x) => clip(x, 40)).filter(Boolean).slice(0, 8);
      if (levels.length < 2) return null;
      let probs = levels.map((_, i) => Math.max(0.01, fin(v.probs?.[i], 1 / levels.length)));
      const s = probs.reduce((a, b) => a + b, 0); probs = probs.map((p) => p / s);
      Object.assign(out, { levels, probs });
      out.basis = clip(v.basis, 160);
    } else if (kind === "likert") {
      Object.assign(out, { mean: clamp(fin(v.mean, 3.4), 1.2, 4.8), sd: clamp(fin(v.sd, 0.7), 0.2, 1.5), min: 1, max: 5, decimals: 2, items: clamp(Math.round(fin(v.items, 5)), 2, 20), basis: clip(v.basis, 160) });
    } else {
      const min = fin(v.min, -Infinity), max = fin(v.max, Infinity), mean = fin(v.mean, 50);
      let dist = ["normal", "skewed", "count"].includes(v.dist) ? v.dist : "normal";
      if (dist === "skewed" && !(mean > 0)) dist = "normal"; // a skewed (log-normal) value needs a positive mean
      if (dist === "count" && !(mean >= 0)) dist = "normal";
      Object.assign(out, { mean, sd: Math.max(1e-6, Math.abs(fin(v.sd, Math.abs(mean) * 0.25 || 1))), min: Number.isFinite(min) ? min : dist === "count" ? 0 : null, max: Number.isFinite(max) ? max : null, decimals: dist === "count" ? 0 : clamp(Math.round(fin(v.decimals, 0)), 0, 3), dist, basis: clip(v.basis, 160) });
    }
    return out;
  }).filter(Boolean);
  if (variables.length < 2) throw new Error("the simulated study needs at least an outcome and one other variable");
  const outcome = variables.find((v) => v.name === slug(r.outcome))?.name || variables[variables.length - 1].name;
  const effects = (Array.isArray(r.effects) ? r.effects : []).map((e) => ({ from: slug(e?.from), strength: clamp(fin(e?.strength, 0), -0.85, 0.85), why: clip(e?.why, 200) }))
    .filter((e) => e.from !== outcome && variables.some((v) => v.name === e.from));
  // the effects together must leave room for noise
  const total = effects.reduce((a, e) => a + e.strength ** 2, 0);
  if (total > 0.8) { const k = Math.sqrt(0.8 / total); effects.forEach((e) => { e.strength = Math.round(e.strength * k * 1000) / 1000; }); }
  const n = clamp(Math.round(fin(r.n, 250)), 30, 1500);
  const distributed = clamp(Math.round(fin(r.distributed, n)), n, Math.round(n * 2.5));
  return { n, distributed, unit: clip(r.unit || "respondents", 30), instrument: clip(r.instrument, 240), outcome, inter: clamp(fin(r.inter, 0.15), 0, 0.5), variables, effects, ...(r.thinking ? { thinking: clip(r.thinking, 4000) } : {}) };
}

/* ---------- normal distribution helpers ---------- */
function gauss(r) { let u = 0, v = 0; while (u === 0) u = r(); while (v === 0) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
export function phi(z) { // standard normal CDF (Abramowitz & Stegun 7.1.26)
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}
const valueOf = (v, z) => {
  if (v.kind === "category") { const p = phi(z); let acc = 0; for (let i = 0; i < v.levels.length; i++) { acc += v.probs[i]; if (p <= acc) return v.levels[i]; } return v.levels[v.levels.length - 1]; }
  let x;
  if (v.dist === "skewed") { const s2 = Math.log(1 + (v.sd / v.mean) ** 2); x = Math.exp(Math.log(v.mean) - s2 / 2 + Math.sqrt(s2) * z); } // log-normal with this mean and SD
  else if (v.dist === "count") x = countAt(v.mean, v.sd, phi(z));
  else x = v.mean + v.sd * z;
  if (v.min !== null && v.min !== undefined) x = Math.max(v.min, x);
  if (v.max !== null && v.max !== undefined) x = Math.min(v.max, x);
  const f = 10 ** (v.decimals || 0);
  return String(Math.round(x * f) / f);
};

/** The whole number at probability p of a count with this mean (Poisson; negative binomial when the SD is larger). */
function countAt(mean, sd, p) {
  if (mean > 60) return Math.max(0, Math.round(mean + sd * Math.SQRT2 * inverfc(p)));
  const varr = Math.max(mean, sd * sd), over = varr > mean * 1.05;
  const r = over ? (mean * mean) / (varr - mean) : 0, q = over ? r / (r + mean) : 0;
  let k = 0, pk = over ? q ** r : Math.exp(-mean), acc = pk;
  while (acc < p && k < mean * 20 + 50) { k++; pk = over ? pk * ((k - 1 + r) / k) * (1 - q) : (pk * mean) / k; acc += pk; }
  return k;
}
function inverfc(p) { // z for a normal probability p, by bisection (only for large counts)
  let lo = -8, hi = 8; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (phi(m) < p) lo = m; else hi = m; } return (lo + hi) / 2 / Math.SQRT2;
}
/** A questionnaire scale: each person's answers to its items (1–5) follow the same underlying attitude, so the scale
 * score is their mean and the items agree with each other the way a good instrument does (Cronbach's alpha ≈ .7–.9). */
function likertItems(v, z, r) {
  const lam = 0.78, k = v.items, sdItem = Math.min(1.6, v.sd / Math.sqrt(lam * lam + (1 - lam * lam) / k));
  const items = []; for (let j = 0; j < k; j++) { const shift = (j % 3 - 1) * 0.12; items.push(clamp(Math.round(v.mean + shift + sdItem * (lam * z + Math.sqrt(1 - lam * lam) * gauss(r))), 1, 5)); }
  return items;
}

/** Generates the dataset: { header, rows } (strings, as parseCsv gives), the same every time for the same seed. */
export function simulateData(spec, seed = 2081) {
  const r = rng(seed), out = spec.variables.find((v) => v.name === spec.outcome);
  const preds = spec.variables.filter((v) => v.name !== spec.outcome);
  const eff = Object.fromEntries(spec.effects.map((e) => [e.from, e.strength]));
  const noise = Math.sqrt(Math.max(0.15, 1 - Object.values(eff).reduce((a, s) => a + s * s, 0)));
  const rho = Math.min(0.5, Math.max(0, spec.inter ?? 0)); // the hypothesised predictors share a little in common, as in life
  const header = spec.variables.map((v) => v.name), rows = [], items = {};
  for (const v of spec.variables) if (v.kind === "likert") items[v.name] = [];
  for (let i = 0; i < spec.n; i++) {
    const f = gauss(r);
    // a predictor that lowers the outcome moves against the ones that raise it (e.g. household size against income)
    const z = Object.fromEntries(preds.map((v) => [v.name, eff[v.name] ? Math.sign(eff[v.name]) * Math.sqrt(rho) * f + Math.sqrt(1 - rho) * gauss(r) : gauss(r)]));
    // the outcome: the effects as standardised weights on the predictors (accounting for their shared part) plus noise
    let zy = preds.reduce((a, v) => a + (eff[v.name] || 0) * z[v.name], 0);
    const lin = preds.reduce((a, v) => a + (eff[v.name] || 0) ** 2, 0) + rho * (Object.values(eff).reduce((a, s) => a + Math.abs(s), 0) ** 2 - Object.values(eff).reduce((a, s) => a + s * s, 0));
    const scale = Math.sqrt(Math.max(1, lin + noise * noise)); // keeps the outcome on its stated mean and SD
    zy = (zy + noise * gauss(r)) / scale;
    const zs = { ...z, [spec.outcome]: zy };
    rows.push(spec.variables.map((v) => {
      if (v.kind !== "likert") return valueOf(v, zs[v.name]);
      const its = likertItems(v, zs[v.name], r); items[v.name].push(its);
      return (its.reduce((a, b) => a + b, 0) / its.length).toFixed(2);
    }));
  }
  return { header, rows, outcome: out, items, distributed: spec.distributed || spec.n };
}

/** Cronbach's alpha of a scale from its item responses. */
export function cronbach(itemRows) {
  if (!itemRows?.length || itemRows[0].length < 2) return null;
  const k = itemRows[0].length, varOf = (a) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return a.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, a.length - 1); };
  const itemVar = Array.from({ length: k }, (_, j) => varOf(itemRows.map((r) => r[j]))).reduce((a, b) => a + b, 0);
  const totVar = varOf(itemRows.map((r) => r.reduce((a, b) => a + b, 0)));
  return totVar ? (k / (k - 1)) * (1 - itemVar / totVar) : null;
}
/** Chapter Three's reliability table and Chapter Four's opening response-rate line, from the simulated answers. */
export function instrumentTables(spec, data) {
  const scales = spec.variables.filter((v) => v.kind === "likert" && data.items?.[v.name]?.length);
  const rate = data.distributed ? (data.rows.length / data.distributed) * 100 : 100;
  const response = `Of ${data.distributed} ${spec.unit} approached, ${data.rows.length} gave usable responses (a response rate of ${rate.toFixed(1)}%).`;
  const reliability = scales.length ? `**Table 3.1: Reliability of the instrument (Cronbach's alpha)**\n\n| Scale | Items | Cronbach's alpha | Judgement |\n|---|---|---|---|\n${scales.map((v) => { const a = cronbach(data.items[v.name]); return `| ${v.label} | ${v.items} | ${a === null ? "–" : a.toFixed(3)} | ${a === null ? "–" : a >= 0.9 ? "Excellent" : a >= 0.8 ? "Good" : a >= 0.7 ? "Acceptable" : a >= 0.6 ? "Questionable" : "Poor"} |`; }).join("\n")}` : "";
  return { response, rate: Math.round(rate * 10) / 10, reliability, alphas: Object.fromEntries(scales.map((v) => [v.name, Math.round((cronbach(data.items[v.name]) ?? 0) * 1000) / 1000])) };
}

/* ---------- statistics for the chapter ---------- */
function betacf(a, b, x) { let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - (qab * x) / qap; d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); let h = d;
  for (let m = 1; m <= 200; m++) { const m2 = 2 * m; let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2)); d = 1 + aa * d; d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30; h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2)); d = 1 + aa * d; d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30; const del = d * c; h *= del; if (Math.abs(del - 1) < 3e-12) break; }
  return h; }
function lnGamma(x) { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]; let y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t); let s = 1.000000000190015; for (const k of c) s += k / ++y; return -t + Math.log((2.5066282746310005 * s) / x); }
function ibeta(x, a, b) { if (x <= 0) return 0; if (x >= 1) return 1; const bt = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x)); return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b; }
/** Two-sided p-value of Student's t with df degrees of freedom. */
export const pT = (t, df) => ibeta(df / (df + t * t), df / 2, 0.5);
/** Upper-tail p-value of chi-square with df degrees of freedom (Wilson–Hilferty). */
export const pChi = (x, df) => { if (x <= 0) return 1; const z = (Math.cbrt(x / df) - (1 - 2 / (9 * df))) / Math.sqrt(2 / (9 * df)); return 1 - phi(z); };
const fmtP = (p) => (p < 0.001 ? "< .001" : p.toFixed(3).replace(/^0/, ""));
const f2 = (v) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString("en") : v.toFixed(2));

/** Descriptives, frequencies and the tests of each predictor against the outcome, as Markdown tables. */
export function statsTables(spec, data) {
  const col = (name) => data.rows.map((r) => r[data.header.indexOf(name)]);
  const nums = (name) => col(name).map(Number);
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, a.length - 1)); };
  const out = spec.variables.find((v) => v.name === spec.outcome), n = data.rows.length;
  const numeric = spec.variables.filter((v) => v.kind !== "category"), cats = spec.variables.filter((v) => v.kind === "category");
  const parts = [];
  parts.push(`**Table 4.1: Profile of the ${spec.unit} (n = ${n})**\n\n| Variable | Category | Frequency | Percent |\n|---|---|---|---|\n${cats.map((v) => { const c = col(v.name); return v.levels.map((l, i) => { const k = c.filter((x) => x === l).length; return `| ${i ? "" : v.label} | ${l} | ${k} | ${((k / n) * 100).toFixed(1)}% |`; }).join("\n"); }).join("\n") || "| (no categorical variables) | | | |"}`);
  parts.push(`**Table 4.2: Descriptive statistics (n = ${n})**\n\n| Variable | Mean | SD | Minimum | Maximum |\n|---|---|---|---|---|\n${numeric.map((v) => { const a = nums(v.name); return `| ${v.label}${v.kind === "likert" ? " (1–5)" : ""} | ${f2(mean(a))} | ${f2(sd(a))} | ${f2(Math.min(...a))} | ${f2(Math.max(...a))} |`; }).join("\n")}`);
  const tests = [];
  for (const v of spec.variables) {
    if (v.name === spec.outcome) continue;
    if (out.kind !== "category" && v.kind !== "category") { // Pearson correlation
      const x = nums(v.name), y = nums(out.name), mx = mean(x), my = mean(y);
      const sxy = x.reduce((a, xi, i) => a + (xi - mx) * (y[i] - my), 0), sxx = x.reduce((a, xi) => a + (xi - mx) ** 2, 0), syy = y.reduce((a, yi) => a + (yi - my) ** 2, 0);
      const rr = sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0, t = rr * Math.sqrt((n - 2) / Math.max(1e-12, 1 - rr * rr)), p = pT(Math.abs(t), n - 2);
      tests.push({ v, test: "Pearson r", stat: `r = ${rr.toFixed(3)}`, p });
    } else if (out.kind !== "category" && v.kind === "category") { // one-way ANOVA
      const y = nums(out.name), g = col(v.name), groups = v.levels.map((l) => y.filter((_, i) => g[i] === l)).filter((a) => a.length > 1);
      const gm = mean(y), ssb = groups.reduce((a, gr) => a + gr.length * (mean(gr) - gm) ** 2, 0), ssw = groups.reduce((a, gr) => a + gr.reduce((s, yi) => s + (yi - mean(gr)) ** 2, 0), 0);
      const df1 = groups.length - 1, df2 = n - groups.length, F = df1 > 0 && ssw ? (ssb / df1) / (ssw / df2) : 0;
      const p = df1 > 0 ? ibeta(df2 / (df2 + df1 * F), df2 / 2, df1 / 2) : 1;
      tests.push({ v, test: "One-way ANOVA", stat: `F(${df1}, ${df2}) = ${F.toFixed(2)}`, p });
    } else { // chi-square of independence (numeric predictors split at the median)
      const g = v.kind === "category" ? col(v.name) : (() => { const a = nums(v.name), md = [...a].sort((p, q) => p - q)[Math.floor(n / 2)]; return a.map((x) => (x > md ? "high" : "low")); })();
      const y = col(out.name), A = [...new Set(g)], B = out.levels;
      let chi = 0; for (const a of A) for (const b of B) { const o = g.filter((x, i) => x === a && y[i] === b).length, e = (g.filter((x) => x === a).length * y.filter((x) => x === b).length) / n; if (e > 0) chi += (o - e) ** 2 / e; }
      const df = (A.length - 1) * (B.length - 1);
      tests.push({ v, test: "Chi-square", stat: `χ²(${df}) = ${chi.toFixed(2)}`, p: pChi(chi, Math.max(1, df)) });
    }
  }
  parts.push(`**Table 4.3: Relationship of each variable with ${out.label}**\n\n| Variable | Test | Statistic | p-value | Decision (α = .05) |\n|---|---|---|---|---|\n${tests.map((t) => `| ${t.v.label} | ${t.test} | ${t.stat} | ${fmtP(t.p)} | ${t.p < 0.05 ? "Significant" : "Not significant"} |`).join("\n")}`);
  return { md: parts.join("\n\n"), tests: tests.map((t) => ({ variable: t.v.name, label: t.v.label, test: t.test, stat: t.stat, p: Math.round(t.p * 10000) / 10000 })) };
}

/** The design as a table, for Chapter Three and the appendix. */
export function designTable(spec) {
  const eff = Object.fromEntries(spec.effects.map((e) => [e.from, e]));
  const kindOf = (v) => (v.kind === "likert" ? `Likert mean score (${v.items} items)` : v.kind === "numeric" ? ({ skewed: "numeric (skewed)", count: "count" }[v.dist] || "numeric") : v.kind);
  return `| Variable | Measures | Type | Scale or levels | Role | Values based on |\n|---|---|---|---|---|---|\n${spec.variables.map((v) => `| ${v.name} | ${v.label} | ${kindOf(v)} | ${v.kind === "category" ? v.levels.join(", ") : `${v.min ?? "–"} to ${v.max ?? "–"}`} | ${v.name === spec.outcome ? "Dependent (outcome)" : eff[v.name] ? "Independent (hypothesised)" : "Control / demographic"} | ${(v.basis || "typical values for this population").replace(/\|/g, "/")} |`).join("\n")}`;
}

/** The first rows as CSV, for the appendix. */
export const csvOf = (data, limit = Infinity) => [data.header.join(","), ...data.rows.slice(0, limit).map((r) => r.map((x) => (/[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x)).join(","))].join("\n");
