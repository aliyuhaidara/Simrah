// v2.69 Experiments for Chapter 4. A small machine-learning bench that runs on the app's own server (no Python):
// it reads a CSV (the researcher's own data, or a free public dataset), prepares it, compares several models with a
// fixed random seed, cross-validation and a held-out test set, and returns the real numbers. The AI then writes the
// results chapter from these numbers only, so nothing in Chapter 4 is invented. A matching Python (scikit-learn)
// script is produced for the appendix, so anyone can repeat the experiment.

/** Free public datasets with stable links. `columns` names the columns of files that have no header row. */
export const DATASETS = [
  { id: "iris", title: "Iris flowers (Fisher, 1936)", url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/iris.csv", target: "species", topic: "botany classification flower species measurement", cite: "Fisher, R. A. (1936). The use of multiple measurements in taxonomic problems. Annals of Eugenics, 7(2), 179–188. https://doi.org/10.1111/j.1469-1809.1936.tb02137.x" },
  { id: "penguins", title: "Palmer penguins (Gorman et al., 2014)", url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/penguins.csv", target: "species", topic: "ecology animal species biology antarctica", cite: "Gorman, K. B., Williams, T. D., & Fraser, W. R. (2014). Ecological sexual dimorphism and environmental variability within a community of Antarctic penguins (genus Pygoscelis). PLoS ONE, 9(3), e90081. https://doi.org/10.1371/journal.pone.0090081" },
  { id: "titanic", title: "Titanic passengers", url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/titanic.csv", target: "survived", drop: ["alive", "who", "adult_male", "deck", "embark_town", "class"], topic: "survival prediction passengers social class history", cite: "Hendricks, P. (2015). titanic: Titanic Passenger Survival Data Set (R package). https://CRAN.R-project.org/package=titanic" },
  { id: "diabetes", title: "Pima Indians diabetes (Smith et al., 1988)", url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/pima-indians-diabetes.data.csv", columns: ["pregnancies", "glucose", "blood_pressure", "skin_thickness", "insulin", "bmi", "pedigree", "age", "outcome"], target: "outcome", topic: "health medicine diabetes diagnosis clinical prediction public health", cite: "Smith, J. W., Everhart, J. E., Dickson, W. C., Knowler, W. C., & Johannes, R. S. (1988). Using the ADAP learning algorithm to forecast the onset of diabetes mellitus. Proceedings of the Annual Symposium on Computer Application in Medical Care, 261–265." },
  { id: "wine", title: "Red wine quality (Cortez et al., 2009)", url: "https://archive.ics.uci.edu/ml/machine-learning-databases/wine-quality/winequality-red.csv", target: "quality", topic: "food chemistry quality wine agriculture", cite: "Cortez, P., Cerdeira, A., Almeida, F., Matos, T., & Reis, J. (2009). Modeling wine preferences by data mining from physicochemical properties. Decision Support Systems, 47(4), 547–553. https://doi.org/10.1016/j.dss.2009.05.016" },
  { id: "housing", title: "California housing (Pace & Barry, 1997)", url: "https://raw.githubusercontent.com/ageron/handson-ml2/master/datasets/housing/housing.csv", target: "median_house_value", topic: "economics housing prices real estate regression urban", cite: "Pace, R. K., & Barry, R. (1997). Sparse spatial autoregressions. Statistics & Probability Letters, 33(3), 291–297. https://doi.org/10.1016/S0167-7152(96)00140-X" },
  { id: "tips", title: "Restaurant tips (Bryant & Smith, 1995)", url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/tips.csv", target: "tip", topic: "business hospitality customer behaviour economics", cite: "Bryant, P. G., & Smith, M. A. (1995). Practical data analysis: Case studies in business statistics. Richard D. Irwin." },
  { id: "mpg", title: "Auto MPG (Quinlan, 1993)", url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/mpg.csv", target: "mpg", drop: ["name"], topic: "engineering automobile fuel efficiency energy transport", cite: "Quinlan, J. R. (1993). Combining instance-based and model-based learning. Proceedings of the Tenth International Conference on Machine Learning, 236–243." },
];

/** Picks the catalogue dataset whose topic best matches the words of a research title or question. */
export function suggestDataset(text) {
  const words = new Set(String(text || "").toLowerCase().match(/[a-z]{4,}/g) || []);
  let best = null, score = 0;
  for (const d of DATASETS) { const s = `${d.topic} ${d.title}`.toLowerCase().match(/[a-z]{4,}/g).filter((w) => words.has(w)).length; if (s > score) { best = d; score = s; } }
  return best;
}

// ---------- CSV ----------
export function parseCsv(text, { columns = null } = {}) {
  const src = String(text || "").replace(/^﻿/, "");
  const first = src.slice(0, src.indexOf("\n") > 0 ? src.indexOf("\n") : src.length);
  const delim = [",", ";", "\t", "|"].map((d) => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"') q = true;
    else if (c === delim) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && src[i + 1] === "\n") i++; row.push(cell); cell = ""; if (row.some((x) => x.trim() !== "")) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); if (row.some((x) => x.trim() !== "")) rows.push(row);
  if (!rows.length) return { header: [], rows: [] };
  const header = columns ? [...columns] : rows.shift().map((h, i) => String(h).trim() || `column_${i + 1}`);
  return { header, rows: rows.filter((r) => r.length >= header.length - 1).map((r) => header.map((_, i) => String(r[i] ?? "").trim())) };
}

const MISSING = new Set(["", "na", "n/a", "nan", "null", "none", "?", "-"]);
const isMissing = (v) => MISSING.has(String(v).trim().toLowerCase());
const num = (v) => { const n = Number(String(v).replace(/,/g, "")); return Number.isFinite(n) ? n : null; };

/** Column types, missing values and short summaries: the dataset description in Chapter 3 and the appendix. */
export function describe({ header, rows }) {
  return header.map((name, j) => {
    const vals = rows.map((r) => r[j]), present = vals.filter((v) => !isMissing(v)), nums = present.map(num).filter((n) => n !== null);
    const numeric = present.length > 0 && nums.length / present.length >= 0.95;
    const out = { name, type: numeric ? "numeric" : "categorical", missing: vals.length - present.length, unique: new Set(present).size };
    if (numeric && nums.length) { const s = [...nums].sort((a, b) => a - b), m = nums.reduce((a, b) => a + b, 0) / nums.length; Object.assign(out, { mean: m, sd: Math.sqrt(nums.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, nums.length - 1)), min: s[0], median: s[Math.floor(s.length / 2)], max: s[s.length - 1] }); }
    else { const c = new Map(); for (const v of present) c.set(v, (c.get(v) || 0) + 1); out.top = [...c].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([v, n]) => ({ value: v, n })); }
    return out;
  });
}

// ---------- random numbers with a seed (the same split every time) ----------
export function rng(seed = 42) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const shuffle = (arr, r) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** Turns rows into numbers: median-filled numeric columns, one-hot categories (the 15 most common), scaled on the training rows only. */
export function prepare(data, target, { drop = [], seed = 42, testShare = 0.2, maxRows = 20000 } = {}) {
  const ti = data.header.indexOf(target);
  if (ti < 0) throw new Error(`The dataset has no column called “${target}”.`);
  const info = describe(data), tInfo = info[ti];
  let rows = data.rows.filter((r) => !isMissing(r[ti]));
  const r = rng(seed);
  if (rows.length > maxRows) rows = shuffle(rows, r).slice(0, maxRows);
  const task = tInfo.type === "numeric" && tInfo.unique > 10 ? "regression" : "classification";
  const classes = task === "classification" ? [...new Set(rows.map((x) => x[ti]))].sort() : null;
  const y = rows.map((x) => (task === "regression" ? num(x[ti]) : classes.indexOf(x[ti])));
  const feats = info.map((c, j) => ({ ...c, j })).filter((c) => c.j !== ti && !drop.includes(c.name) && !(c.type === "categorical" && c.unique > 50) && c.unique > 1 && c.missing / Math.max(1, rows.length) < 0.6);
  // the split first, so nothing about the test rows leaks into the preparation
  let idx = rows.map((_, i) => i);
  if (task === "classification") { const by = new Map(); for (const i of shuffle(idx, r)) { if (!by.has(y[i])) by.set(y[i], []); by.get(y[i]).push(i); } const tr = [], te = []; for (const list of by.values()) { const k = Math.max(1, Math.round(list.length * testShare)); te.push(...list.slice(0, k)); tr.push(...list.slice(k)); } idx = null; var trainIdx = shuffle(tr, r), testIdx = te; }
  else { const s = shuffle(idx, r), k = Math.max(1, Math.round(s.length * testShare)); var testIdx = s.slice(0, k), trainIdx = s.slice(k); }
  const names = [], cols = [];
  for (const f of feats) {
    if (f.type === "numeric") {
      const trainVals = trainIdx.map((i) => num(rows[i][f.j])).filter((v) => v !== null).sort((a, b) => a - b), med = trainVals[Math.floor(trainVals.length / 2)] ?? 0;
      const raw = rows.map((x) => num(x[f.j]) ?? med), m = trainIdx.reduce((a, i) => a + raw[i], 0) / trainIdx.length, sd = Math.sqrt(trainIdx.reduce((a, i) => a + (raw[i] - m) ** 2, 0) / Math.max(1, trainIdx.length - 1)) || 1;
      names.push(f.name); cols.push(raw.map((v) => (v - m) / sd));
    } else {
      const count = new Map(); for (const i of trainIdx) { const v = rows[i][f.j]; if (!isMissing(v)) count.set(v, (count.get(v) || 0) + 1); }
      const levels = [...count].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([v]) => v);
      for (const lv of levels.slice(1)) { names.push(`${f.name}=${lv}`); cols.push(rows.map((x) => (x[f.j] === lv ? 1 : 0))); } // the first level is the reference
    }
  }
  if (!names.length) throw new Error("The dataset has no usable columns to learn from.");
  const X = rows.map((_, i) => cols.map((c) => c[i]));
  return { task, target, classes, features: names, used: feats.map((f) => f.name), X, y, trainIdx, testIdx, n: rows.length, info };
}

// ---------- models ----------
const dot = (a, b) => { let s = 0; const n = Math.min(a.length, b.length); for (let i = 0; i < n; i++) s += a[i] * b[i]; return s; };
const argmax = (a) => a.reduce((bi, v, i) => (v > a[bi] ? i : bi), 0);

function solve(A, b) { // Gaussian elimination with partial pivoting
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]]; const d = M[c][c] || 1e-12;
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / d; if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / (r[i] || 1e-12));
}

export const MODELS = {
  classification: {
    baseline: { name: "Majority-class baseline", sk: "DummyClassifier(strategy='most_frequent')", fit(X, y, k) { const c = new Array(k).fill(0); for (const v of y) c[v]++; const best = argmax(c); return (x) => best; } },
    logistic: { name: "Logistic regression", sk: "LogisticRegression(max_iter=1000)", fit(X, y, k, r) {
      const d = X[0].length, W = Array.from({ length: k }, () => new Array(d + 1).fill(0)), lr = 0.1, lam = 1e-3, epochs = Math.min(300, Math.ceil(60000 / Math.max(1, X.length)) + 20);
      for (let e = 0; e < epochs; e++) {
        const G = Array.from({ length: k }, () => new Array(d + 1).fill(0));
        for (let i = 0; i < X.length; i++) { const z = W.map((w) => dot(w, X[i]) + w[d]), mx = Math.max(...z), ex = z.map((v) => Math.exp(v - mx)), s = ex.reduce((a, b) => a + b, 0); for (let c = 0; c < k; c++) { const g = ex[c] / s - (y[i] === c ? 1 : 0); for (let j = 0; j < d; j++) G[c][j] += g * X[i][j]; G[c][d] += g; } }
        for (let c = 0; c < k; c++) for (let j = 0; j <= d; j++) W[c][j] -= lr * (G[c][j] / X.length + (j < d ? lam * W[c][j] : 0));
      }
      return (x) => argmax(W.map((w) => dot(w, x) + w[d]));
    } },
    knn: { name: "k-nearest neighbours (k = 5)", sk: "KNeighborsClassifier(n_neighbors=5)", fit(X, y, k) { return (x) => { const d = X.map((p, i) => [p.reduce((s, v, j) => s + (v - x[j]) ** 2, 0), y[i]]).sort((a, b) => a[0] - b[0]).slice(0, 5), c = new Array(k).fill(0); for (const [, v] of d) c[v]++; return argmax(c); }; } },
    bayes: { name: "Gaussian naive Bayes", sk: "GaussianNB()", fit(X, y, k) {
      const d = X[0].length, st = Array.from({ length: k }, (_, c) => { const rows = X.filter((_, i) => y[i] === c), n = rows.length || 1; const m = new Array(d).fill(0).map((_, j) => rows.reduce((s, r) => s + r[j], 0) / n); const v = m.map((mm, j) => rows.reduce((s, r) => s + (r[j] - mm) ** 2, 0) / n + 1e-6); return { prior: Math.log((rows.length + 1) / (X.length + k)), m, v }; });
      return (x) => argmax(st.map((s) => s.prior + x.reduce((a, v, j) => a - 0.5 * Math.log(2 * Math.PI * s.v[j]) - (v - s.m[j]) ** 2 / (2 * s.v[j]), 0)));
    } },
    tree: { name: "Decision tree (depth ≤ 6)", sk: "DecisionTreeClassifier(max_depth=6, random_state=42)", fit(X, y, k, r) { const t = growTree(X, y, { k, depth: 6, r }); return (x) => predictTree(t, x); } },
    forest: { name: "Random forest (40 trees)", sk: "RandomForestClassifier(n_estimators=40, random_state=42)", fit(X, y, k, r) { const ts = forest(X, y, { k, r, trees: 40 }); return (x) => { const c = new Array(k).fill(0); for (const t of ts) c[predictTree(t, x)]++; return argmax(c); }; } },
  },
  regression: {
    baseline: { name: "Mean baseline", sk: "DummyRegressor(strategy='mean')", fit(X, y) { const m = y.reduce((a, b) => a + b, 0) / y.length; return () => m; } },
    linear: { name: "Linear regression (ridge, λ = 1)", sk: "Ridge(alpha=1.0)", fit(X, y) {
      const d = X[0].length + 1, A = Array.from({ length: d }, () => new Array(d).fill(0)), b = new Array(d).fill(0);
      for (let i = 0; i < X.length; i++) { const x = [...X[i], 1]; for (let p = 0; p < d; p++) { b[p] += x[p] * y[i]; for (let q = 0; q < d; q++) A[p][q] += x[p] * x[q]; } }
      for (let p = 0; p < d - 1; p++) A[p][p] += 1;
      const w = solve(A, b); return (x) => dot(w, [...x, 1]);
    } },
    knn: { name: "k-nearest neighbours (k = 5)", sk: "KNeighborsRegressor(n_neighbors=5)", fit(X, y) { return (x) => { const d = X.map((p, i) => [p.reduce((s, v, j) => s + (v - x[j]) ** 2, 0), y[i]]).sort((a, b) => a[0] - b[0]).slice(0, 5); return d.reduce((s, [, v]) => s + v, 0) / d.length; }; } },
    tree: { name: "Decision tree (depth ≤ 6)", sk: "DecisionTreeRegressor(max_depth=6, random_state=42)", fit(X, y, k, r) { const t = growTree(X, y, { depth: 6, r }); return (x) => predictTree(t, x); } },
    forest: { name: "Random forest (40 trees)", sk: "RandomForestRegressor(n_estimators=40, random_state=42)", fit(X, y, k, r) { const ts = forest(X, y, { r, trees: 40 }); return (x) => ts.reduce((s, t) => s + predictTree(t, x), 0) / ts.length; } },
  },
};

function growTree(X, y, { k = 0, depth = 6, minLeaf = 3, r, featSub = 0 }) {
  const reg = !k, d = X[0].length;
  const leaf = (ids) => { if (reg) return { v: ids.reduce((s, i) => s + y[i], 0) / ids.length }; const c = new Array(k).fill(0); for (const i of ids) c[y[i]]++; return { v: argmax(c) }; };
  const impurity = (ids) => { if (reg) { const m = ids.reduce((s, i) => s + y[i], 0) / ids.length; return ids.reduce((s, i) => s + (y[i] - m) ** 2, 0); } const c = new Array(k).fill(0); for (const i of ids) c[y[i]]++; return ids.length * (1 - c.reduce((s, n) => s + (n / ids.length) ** 2, 0)); };
  const build = (ids, lvl) => {
    if (lvl >= depth || ids.length < 2 * minLeaf) return leaf(ids);
    const base = impurity(ids); if (base < 1e-9) return leaf(ids);
    let best = null; const feats = featSub ? shuffle([...Array(d).keys()], r).slice(0, featSub) : [...Array(d).keys()];
    for (const f of feats) {
      const vals = [...new Set(ids.map((i) => X[i][f]))].sort((a, b) => a - b); if (vals.length < 2) continue;
      const step = Math.max(1, Math.floor(vals.length / 16));
      for (let t = step; t < vals.length; t += step) {
        const cut = (vals[t - 1] + vals[t]) / 2, L = [], R = []; for (const i of ids) (X[i][f] <= cut ? L : R).push(i);
        if (L.length < minLeaf || R.length < minLeaf) continue;
        const gain = base - impurity(L) - impurity(R); if (!best || gain > best.gain) best = { f, cut, L, R, gain };
      }
    }
    if (!best || best.gain <= 1e-12) return leaf(ids);
    return { f: best.f, cut: best.cut, gain: best.gain, l: build(best.L, lvl + 1), r: build(best.R, lvl + 1) };
  };
  return build([...Array(X.length).keys()], 0);
}
const predictTree = (t, x) => { while (t.f !== undefined) t = x[t.f] <= t.cut ? t.l : t.r; return t.v; };
function forest(X, y, { k = 0, r, trees = 40 }) { const sub = Math.max(1, k ? Math.round(Math.sqrt(X[0].length)) : Math.round(X[0].length / 3)); return Array.from({ length: trees }, () => { const ids = Array.from({ length: X.length }, () => Math.floor(r() * X.length)); return growTree(ids.map((i) => X[i]), ids.map((i) => y[i]), { k, depth: 8, minLeaf: 2, r, featSub: sub }); }); }

// ---------- metrics ----------
export function classMetrics(yt, yp, k) {
  const cm = Array.from({ length: k }, () => new Array(k).fill(0)); yt.forEach((t, i) => cm[t][yp[i]]++);
  const per = cm.map((row, c) => { const tp = row[c], fp = cm.reduce((s, r, i) => s + (i === c ? 0 : r[c]), 0), fn = row.reduce((s, v) => s + v, 0) - tp; const p = tp + fp ? tp / (tp + fp) : 0, rc = tp + fn ? tp / (tp + fn) : 0; return { precision: p, recall: rc, f1: p + rc ? (2 * p * rc) / (p + rc) : 0 }; });
  const avg = (key) => per.reduce((s, x) => s + x[key], 0) / k;
  return { accuracy: yt.filter((t, i) => t === yp[i]).length / yt.length, precision: avg("precision"), recall: avg("recall"), f1: avg("f1"), confusion: cm };
}
export function regMetrics(yt, yp) {
  const n = yt.length, m = yt.reduce((a, b) => a + b, 0) / n, ssr = yt.reduce((s, t, i) => s + (t - yp[i]) ** 2, 0), sst = yt.reduce((s, t) => s + (t - m) ** 2, 0);
  return { mae: yt.reduce((s, t, i) => s + Math.abs(t - yp[i]), 0) / n, rmse: Math.sqrt(ssr / n), r2: sst ? 1 - ssr / sst : 0 };
}

/**
 * Runs the whole experiment: every model with 5-fold cross-validation on the training rows, then once on the
 * held-out test rows; permutation importance for the best model. Returns plain numbers, rounded for the chapter.
 */
export function runExperiment(data, { target, drop = [], seed = 42, folds = 5, models = null, maxRows = 20000 } = {}) {
  const t0 = Date.now();
  const P = prepare(data, target, { drop, seed, maxRows }), M = MODELS[P.task], k = P.classes?.length || 0;
  const keys = (models || Object.keys(M)).filter((m) => M[m]);
  // k-NN on many rows is slow: use it only when it stays quick
  const usable = keys.filter((m) => m !== "knn" || P.trainIdx.length * P.testIdx.length < 8e6);
  const main = P.task === "classification" ? "f1" : "rmse";
  const score = (yt, yp) => (P.task === "classification" ? classMetrics(yt, yp, k) : regMetrics(yt, yp));
  const r = rng(seed), order = shuffle(P.trainIdx, r), foldOf = (i) => i % folds;
  const results = [];
  for (const key of usable) {
    const cv = [];
    for (let f = 0; f < folds; f++) {
      const tr = order.filter((_, i) => foldOf(i) !== f), va = order.filter((_, i) => foldOf(i) === f);
      if (!va.length || !tr.length) continue;
      const pred = M[key].fit(tr.map((i) => P.X[i]), tr.map((i) => P.y[i]), k, rng(seed + f));
      cv.push(score(va.map((i) => P.y[i]), va.map((i) => pred(P.X[i])))[main]);
    }
    const ts = Date.now(), pred = M[key].fit(P.trainIdx.map((i) => P.X[i]), P.trainIdx.map((i) => P.y[i]), k, rng(seed)), fitMs = Date.now() - ts;
    const yp = P.testIdx.map((i) => pred(P.X[i])), test = score(P.testIdx.map((i) => P.y[i]), yp);
    const m = cv.reduce((a, b) => a + b, 0) / cv.length, sd = Math.sqrt(cv.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, cv.length - 1));
    results.push({ key, name: M[key].name, sk: M[key].sk, cvMean: m, cvSd: sd, test, fitMs, pred });
  }
  const better = (a, b) => (P.task === "classification" ? a.test.f1 > b.test.f1 : a.test.rmse < b.test.rmse);
  const best = results.filter((x) => x.key !== "baseline").reduce((b, x) => (!b || better(x, b) ? x : b), null) || results[0];
  // permutation importance of the best model on the test rows (how much the score drops when a column is shuffled)
  const yt = P.testIdx.map((i) => P.y[i]), baseScore = best.test[main], imp = [];
  const rr = rng(seed + 99);
  for (let j = 0; j < P.features.length && j < 40; j++) {
    const shuffled = shuffle(P.testIdx.map((i) => P.X[i][j]), rr);
    const s = score(yt, P.testIdx.map((i, n) => { const x = [...P.X[i]]; x[j] = shuffled[n]; return best.pred(x); }))[main];
    imp.push({ feature: P.features[j], drop: P.task === "classification" ? baseScore - s : s - baseScore });
  }
  imp.sort((a, b) => b.drop - a.drop);
  const round = (v) => (typeof v === "number" ? Math.round(v * 10000) / 10000 : v);
  const clean = (o) => Object.fromEntries(Object.entries(o).map(([k2, v]) => [k2, Array.isArray(v) ? v : round(v)]));
  return {
    task: P.task, target, classes: P.classes, rows: P.n, trainRows: P.trainIdx.length, testRows: P.testIdx.length, features: P.features.length, columnsUsed: P.used, seed, folds,
    mainMetric: P.task === "classification" ? "macro F1" : "RMSE",
    models: results.map((x) => ({ key: x.key, name: x.name, sk: x.sk, cv: `${round(x.cvMean)} ± ${round(x.cvSd)}`, cvMean: round(x.cvMean), cvSd: round(x.cvSd), test: clean(x.test), fitMs: x.fitMs })),
    best: best.key, bestName: best.name, importance: imp.slice(0, 10).map((x) => ({ feature: x.feature, drop: round(x.drop) })), describe: P.info, ms: Date.now() - t0,
  };
}

/** The results as Markdown tables, for Chapter 4 and the appendix. */
export function resultTables(R) {
  const f = (v) => (typeof v === "number" ? v.toFixed(3) : v);
  const cls = R.task === "classification";
  const head = cls ? "| Model | CV macro F1 (mean ± SD) | Test accuracy | Test precision | Test recall | Test macro F1 |\n|---|---|---|---|---|---|" : "| Model | CV RMSE (mean ± SD) | Test MAE | Test RMSE | Test R² |\n|---|---|---|---|---|";
  const rows = R.models.map((m) => (cls ? `| ${m.name}${m.key === R.best ? " (best)" : ""} | ${f(m.cvMean)} ± ${f(m.cvSd)} | ${f(m.test.accuracy)} | ${f(m.test.precision)} | ${f(m.test.recall)} | ${f(m.test.f1)} |` : `| ${m.name}${m.key === R.best ? " (best)" : ""} | ${f(m.cvMean)} ± ${f(m.cvSd)} | ${f(m.test.mae)} | ${f(m.test.rmse)} | ${f(m.test.r2)} |`));
  const best = R.models.find((m) => m.key === R.best);
  const cm = cls && best ? `\n\n**Confusion matrix of the ${best.name} on the test set** (rows: actual, columns: predicted)\n\n| | ${R.classes.join(" | ")} |\n|---|${R.classes.map(() => "---").join("|")}|\n${best.test.confusion.map((row, i) => `| ${R.classes[i]} | ${row.join(" | ")} |`).join("\n")}` : "";
  const imp = R.importance.length ? `\n\n**Permutation importance (${best?.name}, test set)**: ${cls ? "fall in macro F1" : "rise in RMSE"} when the column is shuffled (larger = more important)\n\n| Feature | Change |\n|---|---|\n${R.importance.map((x) => `| ${x.feature} | ${f(x.drop)} |`).join("\n")}` : "";
  return `${head}\n${rows.join("\n")}${cm}${imp}`;
}

/** The variables table for Chapter 3 / the appendix. */
export function datasetTable(R) {
  const f = (v) => (typeof v === "number" ? (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString("en") : v.toFixed(2)) : v ?? "");
  return `| Variable | Type | Missing | Summary |\n|---|---|---|---|\n${R.describe.map((c) => `| ${c.name}${c.name === R.target ? " (target)" : ""} | ${c.type} | ${c.missing} | ${c.type === "numeric" ? `mean ${f(c.mean)}, SD ${f(c.sd)}, range ${f(c.min)}–${f(c.max)}` : (c.top || []).map((t) => `${t.value} (${t.n})`).join(", ")} |`).join("\n")}`;
}

/** A Python script that repeats the experiment with scikit-learn, for the appendix. */
export function pythonScript(R, { source = "data.csv", columns = null, drop = [] } = {}) {
  const cls = R.task === "classification";
  return `# Reproduces the experiment in Chapter 4 (scikit-learn). Seed ${R.seed}, ${R.folds}-fold cross-validation, 20% test set.
import pandas as pd, numpy as np
from sklearn.model_selection import train_test_split, cross_val_score
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler, OneHotEncoder
from sklearn.dummy import ${cls ? "DummyClassifier" : "DummyRegressor"}
from sklearn.linear_model import ${cls ? "LogisticRegression" : "Ridge"}
from sklearn.neighbors import ${cls ? "KNeighborsClassifier" : "KNeighborsRegressor"}
from sklearn.tree import ${cls ? "DecisionTreeClassifier" : "DecisionTreeRegressor"}
from sklearn.ensemble import ${cls ? "RandomForestClassifier" : "RandomForestRegressor"}
${cls ? "from sklearn.naive_bayes import GaussianNB\nfrom sklearn.metrics import accuracy_score, precision_recall_fscore_support, confusion_matrix" : "from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score"}

df = pd.read_csv(${JSON.stringify(source)}${columns ? `, header=None, names=${JSON.stringify(columns)}` : ""})
df = df.dropna(subset=[${JSON.stringify(R.target)}])
X = df[${JSON.stringify(R.columnsUsed)}]
y = df[${JSON.stringify(R.target)}]
num = X.select_dtypes("number").columns.tolist(); cat = [c for c in X.columns if c not in num]
prep = ColumnTransformer([("num", Pipeline([("imp", SimpleImputer(strategy="median")), ("sc", StandardScaler())]), num),
                          ("cat", Pipeline([("imp", SimpleImputer(strategy="most_frequent")), ("oh", OneHotEncoder(handle_unknown="ignore", max_categories=15))]), cat)])
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2, random_state=${R.seed}${cls ? ", stratify=y" : ""})
models = {
${R.models.map((m) => `    ${JSON.stringify(m.name)}: ${m.sk.replace("random_state=42", `random_state=${R.seed}`)},`).join("\n")}
}
for name, model in models.items():
    pipe = Pipeline([("prep", prep), ("model", model)])
    cv = cross_val_score(pipe, X_tr, y_tr, cv=${R.folds}, scoring=${cls ? '"f1_macro"' : '"neg_root_mean_squared_error"'})
    pipe.fit(X_tr, y_tr); p = pipe.predict(X_te)
${cls ? `    pr, rc, f1, _ = precision_recall_fscore_support(y_te, p, average="macro", zero_division=0)
    print(f"{name}: CV F1 {cv.mean():.3f} ± {cv.std(ddof=1):.3f} | test acc {accuracy_score(y_te, p):.3f} P {pr:.3f} R {rc:.3f} F1 {f1:.3f}")` : `    print(f"{name}: CV RMSE {-cv.mean():.3f} ± {cv.std(ddof=1):.3f} | test MAE {mean_absolute_error(y_te, p):.3f} RMSE {mean_squared_error(y_te, p) ** 0.5:.3f} R2 {r2_score(y_te, p):.3f}")`}
# Small differences from the chapter's figures are expected: the app's own implementations differ in detail
# (for example tree split search and optimiser), but the comparison and conclusions should hold.
`;
}
