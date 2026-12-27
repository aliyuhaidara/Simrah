// v2.96 One trading day added up. Kept apart from the till so it can be checked without a browser.
/** The money of one day, from the sales, the money spent and what debtors paid. */
export function dayMoney({ sales, spent, debts, date }) {
  const good = sales.filter((s) => s.date === date && !s.undone), by = { cash: 0, transfer: 0, card: 0, credit: 0 }; let profit = 0, known = 0, total = 0;
  for (const s of good) { total += s.total; if (s.how === "credit") { by.credit += s.total - (s.now || 0); by[s.nowHow || "cash"] += s.now || 0; } else by[s.how] += s.total; const full = s.lines.reduce((n, l) => n + l.price * l.qty, 0); for (const l of s.lines) if (l.cost) { known += l.price * l.qty; profit += (l.price - l.cost) * l.qty; } if (full > s.total) profit -= full - s.total; }
  const out = spent.filter((e) => e.date === date && e.kind === "expense").reduce((n, e) => n + e.amount, 0), outCash = spent.filter((e) => e.date === date && e.kind === "expense" && e.how !== "transfer").reduce((n, e) => n + e.amount, 0), paid = debts.filter((d) => d.dir === "owed").flatMap((d) => d.paid || []).filter((p) => p.date === date && !p.till), back = paid.reduce((n, p) => n + p.a, 0), backCash = paid.filter((p) => p.how !== "transfer").reduce((n, p) => n + p.a, 0);
  return { count: good.length, total, by, profit, known, out, outCash, back, backCash };
}
