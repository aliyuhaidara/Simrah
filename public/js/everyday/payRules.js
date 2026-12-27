// v2.96 Nigerian pay from 1 January 2026 (Nigeria Tax Act 2025). Yearly amounts in naira.
export const BANDS = [[800_000, 0], [2_200_000, .15], [9_000_000, .18], [13_000_000, .21], [25_000_000, .23], [Infinity, .25]];
export const MIN_WAGE = 70_000, RENT_CAP = 500_000;
export function tax(chargeable) { let left = Math.max(0, chargeable), t = 0; const steps = []; for (const [w, r] of BANDS) { const x = Math.min(left, w); if (x <= 0) break; t += x * r; steps.push([x, r, x * r]); left -= x; } return { total: t, steps }; }
/** Everything here is monthly except the rent, which is what you pay in a year. */
export function pay({ basic = 0, housing = 0, transport = 0, other = 0, rent = 0, pension = true, nhf = false, nhis = 0 }) {
  const gross = basic + housing + transport + other, year = gross * 12, pen = pension ? (basic + housing + transport) * .08 : 0, fund = nhf ? basic * .025 : 0, relief = Math.min(rent * .2, RENT_CAP), chargeable = Math.max(0, year - (pen + fund + nhis) * 12 - relief), exempt = gross > 0 && gross <= MIN_WAGE;
  const t = exempt ? { total: 0, steps: [] } : tax(chargeable), paye = t.total / 12; return { gross, pension: pen, employer: pension ? (basic + housing + transport) * .1 : 0, nhf: fund, nhis, relief, chargeable, exempt, paye, steps: t.steps, net: gross - pen - fund - nhis - paye };
}
/** The gross that leaves a wanted take-home, keeping the same shape of salary. */
export function grossFor(net, shape) { const g0 = shape.basic + shape.housing + shape.transport + shape.other || 1, s = g0 === 1 ? { basic: .5, housing: .25, transport: .15, other: .1 } : { basic: shape.basic / g0, housing: shape.housing / g0, transport: shape.transport / g0, other: shape.other / g0 }; const at = (g) => pay({ ...shape, basic: s.basic * g, housing: s.housing * g, transport: s.transport * g, other: s.other * g }).net; let lo = net, hi = net * 2 + 1; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (at(m) < net) lo = m; else hi = m; } return hi; }
