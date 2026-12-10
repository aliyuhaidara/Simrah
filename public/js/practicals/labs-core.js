// Shared helpers for the practical-lab data modules. Plain data, no DOM: it is imported by the browser hub and by the tests.

export const TIERS = ["bece", "waec", "neco", "jamb", "ijmb"];

const toNumber = (v) => (typeof v === "number" ? v : Number(String(v ?? "").trim()));

/**
 * Build one practical from a compact description.
 *   t title · d diagram id · a apparatus · s steps · c table columns · r table rows
 *   x / y graph axis labels · xi / yi the table columns plotted (default: first and last column)
 *   chart explicit [x, y] rows for the graph (when the table is not the thing to plot)
 *   fit false hides the best-fit line (non-linear or categorical data)
 *   f formula · o observations · e common errors · q [question, correct answer, wrong, wrong, why]
 *   tiers limits the practical to some exam bodies
 */
export function lab(o) {
  const rows = o.r || [];
  const xi = o.xi ?? 0;
  const yi = o.yi ?? ((o.c?.length || 2) - 1);
  const derived = rows.map((row, i) => {
    const x = toNumber(row[xi]), y = toNumber(row[yi]);
    return [Number.isFinite(x) ? x : i + 1, Number.isFinite(y) ? y : i + 1];
  });
  const [question, right, wrongA, wrongB, why] = o.q || [];
  return {
    title: o.t, diagram: o.d || "bench", apparatus: o.a, steps: o.s, columns: o.c, rows,
    xLabel: o.x, yLabel: o.y, formula: o.f, observation: o.o, error: o.e,
    check: { q: question, choices: [right, wrongA, wrongB], answer: 0, why },
    chartRows: o.chart || derived, fit: o.fit !== false, tiers: o.tiers || null,
    ...(o.drill ? { drill: o.drill } : {}),
  };
}

/** Pick practicals from a pool by title, failing loudly if a title is misspelt. */
export function pick(pool, ...titles) {
  return titles.map((title) => {
    const found = pool.find((item) => item.title === title);
    if (!found) throw new Error(`Practical not found: ${title}`);
    return found;
  });
}
