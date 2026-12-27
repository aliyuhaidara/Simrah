// v2.96 Starting points for a questionnaire, and the plain sentences and tables that go under "Results". No AI: every sentence is filled in from the numbers.
import { alpha, describe, mean, pText, scored, sd, sectionsOf } from "./surveyStats.js";
const S = (q) => ({ t: "scale", q }), O = (q, ...o) => ({ t: "one", q, o }), H = (q) => ({ t: "head", q });
export const KITS = [
  { id: "project", name: "Project or thesis", sub: "Section A about the person, then statements to agree or disagree with", intro: "Dear respondent, this questionnaire is for an academic study. Your answers are anonymous and used only for the research. It takes about 5 minutes.", q: [H("Section A: About you"), O("Gender", "Male", "Female"), O("Age", "Below 20", "20 to 29", "30 to 39", "40 and above"), O("Highest qualification", "SSCE", "ND / NCE", "HND / First degree", "Postgraduate"), H("Section B: Your first research question")] },
  { id: "customer", name: "What customers think", sub: "Short questions after a sale or a service", intro: "Thank you for buying from us. Two minutes of your time will help us serve you better.", scale: ["Very poor", "Poor", "Fair", "Good", "Very good"], q: [H("Rate us"), S("Quality of what you bought"), S("How you were treated"), S("The price"), S("How fast we were"), H("Tell us more"), O("Would you buy from us again?", "Yes", "Maybe", "No"), { t: "text", q: "What should we improve?", need: false }] },
  { id: "event", name: "Class, training or event", sub: "Find out what worked", intro: "Please tell us how it went. You don't need to give your name.", q: [H("How was it?"), S("I understood what was taught"), S("The time was enough"), S("The place was comfortable"), S("I can use what I learnt"), H("In your words"), { t: "text", q: "What was most useful?", need: false }, { t: "text", q: "What should change next time?", need: false }] },
  { id: "blank", name: "Start empty", sub: "Write every question yourself", intro: "", q: [] },
];
export const round = (n, d = 2) => (n === null || n === undefined || !Number.isFinite(n) ? "" : n.toFixed(d));
export const reliable = (a) => (a >= .9 ? "excellent" : a >= .8 ? "good" : a >= .7 ? "acceptable" : a >= .6 ? "questionable" : "low");
/** The agree-or-disagree statements of one section together. */
export function battery(items, rows, scale) {
  const list = items.map((q) => ({ q, ...describe(q, rows, scale) })), cut = (scale.length + 1) / 2, full = rows.filter((r) => items.every((q) => r.a[q.id] !== undefined)).map((r) => items.map((q) => scored(q, r.a[q.id], scale.length)));
  const every = full.map((r) => mean(r)); return { list, cut, alpha: items.length > 1 ? alpha(full) : null, full: full.length, grand: every.length ? mean(every) : null, sd: every.length > 1 ? sd(every) : null };
}
const cell = (t, b) => [{ text: String(t), ...(b ? { b: true } : {}) }], table = (head, rows) => ({ t: "table", rows: [{ head: true, cells: head.map((x) => cell(x, true)) }, ...rows.map((r) => ({ cells: r.map((x) => cell(x)) }))] }), p = (text) => ({ t: "p", runs: [{ text }] }), H2 = (text, level = 2) => ({ t: "h", level, runs: [{ text }] }), pc = (v) => `${v.toFixed(1)}%`;
export function testWords(a, b, r) {
  if (!r || r.none) return "There are not enough answers for a test on these two."; const s = r.p < .05;
  if (r.kind === "chi") return `A chi-square test ${s ? "found a significant association" : "found no significant association"} between "${a.q}" and "${b.q}", χ²(${r.df}, N = ${r.n}) = ${round(r.x)}, ${pText(r.p)}, Cramér's V = ${round(r.v)}.${r.low > .2 ? ` ${Math.round(r.low * 100)}% of the cells expect fewer than 5 answers, so treat this test with care: collect more, or join small groups together.` : ""}`;
  if (r.kind === "r") return `There is ${s ? "a significant" : "no significant"} relationship between "${a.q}" and "${b.q}", r(${r.df}) = ${round(r.r)}, ${pText(r.p)}.${s ? ` It is ${r.r > 0 ? "positive: as one goes up, so does the other" : "negative: as one goes up, the other goes down"}.` : ""}`;
  const m = r.means.map(([n, c, x, d]) => `${n} (n = ${c}, M = ${round(x)}, SD = ${round(d)})`).join(", "); return r.kind === "t" ? `An independent-samples t-test (Welch) ${s ? "found a significant difference" : "found no significant difference"} in "${r.measure.q}" between ${m}, t(${round(r.df, 1)}) = ${round(r.t)}, ${pText(r.p)}.` : `A one-way ANOVA ${s ? "found a significant difference" : "found no significant difference"} in "${r.measure.q}" between ${m}, F(${r.d1}, ${r.d2}) = ${round(r.f)}, ${pText(r.p)}.`;
}
/** Every table, numbered, with a sentence under each. */
export function chapter(sv, rows, tests = []) {
  let n = 0; const out = [p(`${rows.length} people answered this questionnaire.`)], T = (t) => p(`Table ${++n}: ${t}`);
  for (const sec of sectionsOf(sv.questions)) {
    if (sec.title) out.push(H2(sec.title)); const sc = sec.items.filter((q) => q.t === "scale");
    for (const q of sec.items.filter((q) => q.t !== "scale")) {
      const d = describe(q, rows, sv.scale); if (q.t === "text") { out.push(H2(q.q, 3), ...(d.words.length ? d.words.slice(0, 200).map((w) => ({ t: "li", runs: [{ text: w }] })) : [p("Nobody answered this.")])); continue; } out.push(T(q.q));
      if (q.t === "num") { out.push(table(["N", "Mean", "SD", "Median", "Lowest", "Highest"], [[d.n, round(d.mean), round(d.sd), round(d.median), d.min ?? "", d.max ?? ""]])); continue; }
      out.push(table(["Answer", "Frequency", "Percentage"], [...d.table.map(([o, c, v]) => [o, c, pc(v)]), ...(d.multi ? [] : [["Total", d.n, "100.0%"]])])); const top = [...d.table].sort((a, b) => b[1] - a[1]); if (d.n) out.push(p(`Table ${n} shows that ${top[0][1]} of the ${d.n} respondents (${pc(top[0][2])}) chose "${top[0][0]}"${top[1]?.[1] ? `, followed by "${top[1][0]}" with ${top[1][1]} (${pc(top[1][2])})` : ""}.${d.multi ? " They could choose more than one, so the percentages add up to more than 100." : ""}`));
    }
    if (!sc.length) continue; const b = battery(sc, rows, sv.scale); out.push(T(sec.title || "Statements"), table(["S/N", "Statement", ...sv.scale.map((x, i) => (sv.scale.length > 4 ? `${i + 1}` : x)), "Mean", "SD", "Decision"], b.list.map((d, i) => [i + 1, d.q.q + (d.q.rev ? " (reversed)" : ""), ...d.table.map((x) => x[1]), round(d.mean), round(d.sd), d.mean === null ? "" : d.mean >= b.cut ? "Accepted" : "Rejected"])), p(`${sv.scale.length > 4 ? `${sv.scale.map((x, i) => `${i + 1} = ${x}`).join(", ")}. ` : ""}A mean of ${round(b.cut)} or more is accepted.`));
    if (b.grand !== null) { const hi = [...b.list].filter((x) => x.mean !== null).sort((x, y) => y.mean - x.mean); out.push(p(`The highest mean was for "${hi[0].q.q}" (M = ${round(hi[0].mean)}, SD = ${round(hi[0].sd)})${hi.length > 1 ? ` and the lowest for "${hi.at(-1).q.q}" (M = ${round(hi.at(-1).mean)}, SD = ${round(hi.at(-1).sd)})` : ""}. The grand mean is ${round(b.grand)}.${b.alpha !== null ? ` Cronbach's alpha for the ${sc.length} statements is ${round(b.alpha)}, which is ${reliable(b.alpha)}.` : ""}`)); }
  }
  if (tests.length) out.push(H2("Tests"), ...tests.map((t) => p(t))); return out;
}
