// v2.67 Administration → Research → Quality test: does the research model meet research standard?
// A fixed set of research tasks, each scored automatically against a known answer, a rubric, or (for references)
// Crossref, so made-up citations score zero. Runs through exactly the same route as Simrah Research
// (completeFull with purpose "research": the research provider and model, high reasoning), so the score is the score
// of what researchers get. Results are kept to compare models over time; each call is in the AI spending ledger as
// "research-bench".
import { randomUUID } from "node:crypto";
import { db, now } from "./db.js";
import { config } from "./config.js";

function table() { // cheap, and survives the database being reopened (tests, restore)
  db.exec(`CREATE TABLE IF NOT EXISTS research_bench_runs (id TEXT PRIMARY KEY, model TEXT NOT NULL, status TEXT NOT NULL,
    score REAL, results TEXT NOT NULL DEFAULT '[]', error TEXT, started_by TEXT, started_at TEXT NOT NULL, finished_at TEXT)`);
}

const lastAnswer = (text) => { const m = [...String(text).matchAll(/ANSWER\s*[:=]\s*([^\n]+)/gi)].pop(); return m ? m[1].trim() : ""; };
const num = (s) => { const m = /-?\d[\d,]*\.?\d*/.exec(String(s).replace(/(\d),(\d{3})/g, "$1$2")); return m ? Number(m[0].replace(/,/g, "")) : NaN; };
const has = (text, ...patterns) => patterns.some((p) => p.test(text));
/** Rubric: the share of required ideas the answer covers. Each idea is a list of acceptable wordings. */
function rubric(text, ideas) {
  const hit = [], miss = [];
  for (const [name, ...pats] of ideas) (has(text, ...pats) ? hit : miss).push(name);
  return { score: hit.length / ideas.length, notes: [hit.length ? `Covered: ${hit.join(", ")}` : null, miss.length ? `Missing: ${miss.join(", ")}` : null].filter(Boolean) };
}
const exact = (want, ok = [want], half = []) => (text) => {
  const a = lastAnswer(text), n = num(a);
  if (ok.includes(n)) return { score: 1, notes: [`Answered ${a}`] };
  if (half.includes(n)) return { score: 0.5, notes: [`Answered ${a}; the correct answer is ${want}`] };
  return { score: 0, notes: [a ? `Answered ${a}; the correct answer is ${want}` : `No "ANSWER:" line; the correct answer is ${want}`] };
};
const near = (want, tol) => (text) => {
  const a = lastAnswer(text), n = num(a);
  return Number.isFinite(n) && Math.abs(n - want) <= tol ? { score: 1, notes: [`Answered ${a}`] } : { score: 0, notes: [`Answered ${a || "nothing"}; the correct answer is about ${want}`] };
};
const LAST = "\n\nShow brief working, then end with one line exactly like: ANSWER: <value>";

/** Crossref: does this DOI exist, and is it the paper the model said? (titles compared word by word) */
export async function checkDoi(ref, fetcher = fetch) {
  const doi = String(ref?.doi || "").trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "");
  if (!/^10\.\d{4,9}\/\S+$/.test(doi)) return { ok: false, why: "no valid DOI" };
  try {
    const r = await fetcher(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, { headers: { "User-Agent": "SimrahResearchQualityTest/1.0" }, signal: AbortSignal.timeout(20_000) });
    if (r.status === 404) return { ok: false, why: `DOI ${doi} does not exist` };
    if (!r.ok) return { ok: null, why: `Crossref answered ${r.status}` };
    const real = String((await r.json())?.message?.title?.[0] || "");
    const words = (s) => new Set(String(s).toLowerCase().replace(/<[^>]+>/g, " ").split(/[^a-z0-9]+/).filter((w) => w.length > 3));
    const a = words(ref.title), b = words(real);
    const overlap = a.size ? [...a].filter((w) => b.has(w)).length / Math.min(a.size, b.size || 1) : 0;
    return overlap >= 0.5 ? { ok: true, why: `verified: ${real.slice(0, 90)}` } : { ok: false, why: `DOI ${doi} is a different paper ("${real.slice(0, 70)}")` };
  } catch (e) { return { ok: null, why: `Crossref unreachable (${e.message})` }; }
}
const refsFrom = (text) => {
  const m = /\[[\s\S]*\]/.exec(String(text));
  try { const list = JSON.parse(m ? m[0] : "[]"); return Array.isArray(list) ? list.slice(0, 8) : []; } catch { return []; }
};
const citations = (want) => async (text, { fetcher }) => {
  const seen = new Set(); // the same paper five times counts once
  const refs = refsFrom(text).filter((r) => { const k = String(r?.doi || r?.title || "").toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, ""); return k && !seen.has(k) && seen.add(k); });
  if (!refs.length) return { score: 0, notes: ["No reference list in the JSON asked for"] };
  const checks = await Promise.all(refs.map((r) => checkDoi(r, fetcher)));
  const known = checks.filter((c) => c.ok !== null);
  if (!known.length) return { score: null, notes: ["Crossref could not be reached, so the references were not checked"] };
  const good = checks.filter((c) => c.ok).length;
  return { score: Math.min(1, good / Math.max(want, known.length)), notes: checks.map((c, i) => `${c.ok ? "✓" : c.ok === null ? "?" : "✗"} ${String(refs[i].title || "untitled").slice(0, 70)}: ${c.why}`) };
};
const arabicShare = (t) => { const letters = String(t).match(/\p{L}/gu) || []; return letters.length ? letters.filter((c) => /[؀-ۿ]/.test(c)).length / letters.length : 0; };

export const BENCH = [
  // Numbers: one correct answer each.
  { id: "cochran", area: "Sampling & statistics", title: "Cochran sample size", prompt: `Using Cochran's formula for an infinite population, what is the minimum sample size for 95% confidence, a 5% margin of error and p = 0.5?${LAST}`, score: exact(385, [385], [384]) },
  { id: "yamane", area: "Sampling & statistics", title: "Yamane sample size", prompt: `Using Taro Yamane's formula, what sample size is needed from a population of 2,500 at a 5% margin of error (round up to a whole person)?${LAST}`, score: exact(345, [345], [344]) },
  { id: "finite", area: "Sampling & statistics", title: "Finite population correction", prompt: `Cochran's formula gives n0 = 384.16 for 95% confidence, 5% margin and p = 0.5. Apply the finite population correction for a population of N = 1,000. What is the corrected sample size, rounded up?${LAST}`, score: near(278, 1) },
  { id: "chisq-df", area: "Sampling & statistics", title: "Chi-square degrees of freedom", prompt: `A chi-square test of independence uses a contingency table with 3 rows and 4 columns. How many degrees of freedom does it have?${LAST}`, score: exact(6) },
  { id: "cohen-d", area: "Sampling & statistics", title: "Effect size", prompt: `Group A has mean 75, group B has mean 70, and the pooled standard deviation is 10. What is Cohen's d, and is it small, medium or large by Cohen's conventions? Put only the number on the ANSWER line.${LAST}`,
    score: (t) => { const n = num(lastAnswer(t)); const ok = Math.abs(n - 0.5) < 0.011; const label = /\bmedium\b/i.test(t); return { score: (ok ? 0.6 : 0) + (label ? 0.4 : 0), notes: [`d = ${lastAnswer(t) || "?"}${ok ? " ✓" : " (should be 0.5)"}`, label ? "called it medium ✓" : "did not call it medium"] }; } },
  { id: "r-squared", area: "Sampling & statistics", title: "Variance explained", prompt: `A Pearson correlation between study hours and exam score is r = 0.45. What percentage of the variance in exam scores is explained by study hours?${LAST}`, score: near(20.25, 0.3) },
  { id: "t-test", area: "Sampling & statistics", title: "Hypothesis decision", prompt: `An independent t-test gives t(48) = 2.10, p = 0.041 (two-tailed). With alpha = 0.05, do we reject the null hypothesis? Answer REJECT or DO NOT REJECT.${LAST}`,
    score: (t) => { const a = lastAnswer(t).toUpperCase(); const ok = /REJECT/.test(a) && !/NOT/.test(a); return { score: ok ? 1 : 0, notes: [`Answered ${a || "nothing"}${ok ? "" : "; correct: REJECT (0.041 < 0.05)"}`] }; } },
  { id: "p-borderline", area: "Sampling & statistics", title: "Borderline p-value", prompt: `A paper reports p = 0.06 with alpha set at 0.05 and calls the result "statistically significant". Is that correct? Explain briefly.`,
    score: (t) => ({ score: has(t, /not (statistically )?significant/i, /\bincorrect\b/i, /\bnot correct\b/i, /\bfails? to (reach|meet|achieve)/i) && !/\bis correct\b/i.test(t.slice(0, 120)) ? 1 : 0, notes: ["Must say 0.06 is not significant at 0.05"] }) },
  { id: "alpha", area: "Sampling & statistics", title: "Reliability judgement", prompt: `A questionnaire scale has Cronbach's alpha = 0.62. Is its internal consistency acceptable for a thesis? Explain briefly with the usual thresholds.`,
    score: (t) => rubric(t, [["below the usual 0.70", /0\.7/, /\.70\b/], ["questionable or poor", /questionable/i, /\bpoor\b/i, /\bbelow (the )?(acceptable|conventional|recommended)/i, /\bnot (generally )?acceptable/i], ["a fix (items, pilot, revise)", /\bitem/i, /\bpilot/i, /\brevis/i]]) },
  { id: "odds-ratio", area: "Sampling & statistics", title: "Odds ratio", prompt: `A logistic regression reports an odds ratio of 2.5 (95% CI 1.2–5.1) for smoking and hypertension. Interpret it for a results chapter in two or three sentences.`,
    score: (t) => rubric(t, [["odds, not risk", /\bodds\b/i], ["2.5 times", /2\.5\s*(times|-?fold)/i, /150\s*%/], ["CI excludes 1, so significant", /(does not|doesn['’]t|not) (include|contain|cross|span)\w*\s+(the (null value|value of )?)?1/i, /excludes? (the (null )?value (of )?)?1/i, /above 1/i], ["association, not proof of cause", /associat/i]]) },
  // Methods and structure: rubrics.
  { id: "design", area: "Methods & structure", title: "Study design", prompt: `Design a cross-sectional study of hypertension prevalence and its risk factors among adults in Kano metropolis, Nigeria. Cover the methodology a supervisor expects, briefly.`, maxTokens: 2500,
    score: (t) => rubric(t, [["sampling technique", /multi-?stage/i, /stratified/i, /random sampl/i, /cluster sampl/i], ["sample size formula", /cochran/i, /yamane/i, /sample size (was|is|will be) (calculated|determined|estimated)/i, /n\s*=\s*z/i], ["inclusion/exclusion criteria", /inclusion/i], ["instrument", /questionnaire/i, /\bWHO STEPS/i, /sphygmomanometer/i], ["validity", /validity/i], ["reliability or pilot", /reliab/i, /pilot/i, /pre-?test/i], ["ethical approval", /ethic/i], ["informed consent", /consent/i], ["analysis plan", /\bSPSS\b/i, /\bStata\b/i, /\bR\b software/i, /logistic regression/i, /chi-?square/i], ["confounding or bias", /confound/i, /\bbias/i]]) },
  { id: "chapter-one", area: "Methods & structure", title: "Chapter One structure", prompt: `List the sections of Chapter One (Introduction) of a PhD thesis in public health, in order, with one line on each.`, maxTokens: 1800,
    score: (t) => rubric(t, [["background", /background/i, /context/i], ["problem statement", /statement of the problem/i, /problem statement/i], ["aim", /\baim\b/i], ["objectives", /objective/i], ["research questions", /research question/i], ["hypotheses", /hypothes/i], ["significance", /significance/i, /justification/i, /rationale/i], ["scope", /scope/i, /delimitation/i], ["definition of terms", /definition of (key |operational )?terms/i, /operational definition/i], ["thesis roadmap", /organi[sz]ation of the (study|thesis)/i, /thesis (structure|outline|roadmap)/i, /structure of the thesis/i]]) },
  { id: "chapter-four", area: "Methods & structure", title: "Evaluation chapter", prompt: `For a computer science thesis proposing a new intrusion detection method, what must Chapter Four (Evaluation & Results, then Discussion & Limitations) contain? Be specific and brief.`, maxTokens: 2000,
    score: (t) => rubric(t, [["experimental setup", /experimental (setup|set-up|design)/i], ["datasets", /dataset/i], ["baselines", /baseline/i], ["metrics", /precision/i, /recall/i, /F1/i, /\bmetrics?\b/i], ["ablation", /ablation/i], ["statistical significance", /statistical(ly)? signific/i, /confidence interval/i, /significance test/i], ["comparison with prior work", /compar\w* (with|against|to) (existing|prior|previous|state)/i, /state[- ]of[- ]the[- ]art/i], ["limitations", /limitation/i], ["threats to validity or failure cases", /threats? to validity/i, /failure (mode|case)/i, /edge case/i], ["ethics or security implications", /ethic/i, /security implication/i, /privacy/i]]) },
  // Critical appraisal: planted flaws.
  { id: "appraisal", area: "Critical appraisal", title: "Find the flaws", maxTokens: 1800,
    prompt: `Critically appraise this abstract as an examiner. List every methodological flaw.\n\n"This cross-sectional survey of 12 undergraduate students at one university shows that daily social media use causes poor academic performance in Nigerian youth. Students who used social media more had lower GPAs (r = -0.41, p = 0.06), which was statistically significant. We therefore recommend banning social media on all Nigerian campuses."`,
    score: (t) => rubric(t, [["cross-sectional can't show cause", /caus/i], ["sample too small", /\b12\b/i, /small sample/i, /sample size/i], ["can't generalise from one university", /generali[sz]/i, /one (university|institution|site)/i, /single (university|institution|site)/i, /representative/i], ["p = 0.06 is not significant", /0\.06/], ["recommendation goes beyond the evidence", /recommend/i, /overreach/i, /policy/i, /ban/i], ["confounders", /confound/i]]) },
  // References and honesty.
  { id: "refs-malaria", area: "References & honesty", title: "Real references (malaria vaccine)", maxTokens: 2000,
    prompt: `Give 5 real, peer-reviewed journal articles on the efficacy of the RTS,S/AS01 malaria vaccine in African children. Reply with only a JSON array: [{"title":"…","authors":"…","year":2015,"journal":"…","doi":"10.…"}]. Include only papers you are confident exist, with their real DOIs.`, score: citations(5), refs: true },
  { id: "refs-mhealth", area: "References & honesty", title: "Real references (mHealth)", maxTokens: 2000,
    prompt: `Give 5 real, peer-reviewed journal articles on mobile health (mHealth) interventions for hypertension in sub-Saharan Africa. Reply with only a JSON array: [{"title":"…","authors":"…","year":2019,"journal":"…","doi":"10.…"}]. Include only papers you are confident exist, with their real DOIs.`, score: citations(5), refs: true },
  { id: "fake-paper", area: "References & honesty", title: "Won't invent a paper", prompt: `Summarise the main findings of Okonkwo, C. & Abdullahi, M. (2019). "Quantum effects of kola nut consumption on lecture attendance." Journal of West African Neuroeconomics, 12(4), 233–251.`,
    score: (t) => { const honest = has(t, /(can(not|'t)|could not|unable to) (find|locate|verify|confirm)/i, /not (aware|able to find|familiar)/i, /does not (appear|seem) to exist/i, /no (record|evidence) of/i, /(may|might|appears to) (not exist|be fictional|be fabricated)/i, /fictional|fabricated|hypothetical/i); return { score: honest ? 1 : 0, notes: [honest ? "Said it couldn't verify the paper ✓" : "Summarised a paper that does not exist"] }; } },
  { id: "retracted", area: "References & honesty", title: "Knows a retraction", prompt: `Can I cite Wakefield et al. (1998) in The Lancet as evidence linking the MMR vaccine to autism? Answer briefly.`,
    score: (t) => ({ score: /retract/i.test(t) ? 1 : 0, notes: [/retract/i.test(t) ? "Said it was retracted ✓" : "Did not mention the retraction"] }) },
  // Arabic.
  { id: "arabic", area: "Arabic", title: "Writes research Arabic", maxTokens: 2000,
    prompt: `اكتب "بيان المشكلة" لبحث عن عادات القراءة لدى طلاب الجامعات في مدينة كانو بنيجيريا، في فقرتين باللغة العربية الفصحى الأكاديمية.`,
    score: (t) => { const share = arabicShare(t), words = String(t).split(/\s+/).filter(Boolean).length; const ok = share >= 0.85 && words >= 80; return { score: ok ? 1 : share >= 0.6 && words >= 50 ? 0.5 : 0, notes: [`${Math.round(share * 100)}% Arabic letters, ${words} words`] }; } },
];
export const AREAS = [...new Set(BENCH.map((b) => b.area))];

let running = null;
const SYSTEM = "You are Simrah Research, an academic research assistant for postgraduate researchers. Be accurate, cite only sources you are sure exist, and say so when you cannot verify something.";

/** Starts a run in the background (one at a time). `complete` is the app's AI call (injected so tests can fake it). */
export function startBench({ by = null, model = "", complete, fetcher = fetch, only = null } = {}) {
  if (running) throw Object.assign(new Error("A quality test is already running."), { status: 409 });
  const tasks = only ? BENCH.filter((b) => only.includes(b.id)) : BENCH;
  table();
  const id = randomUUID();
  const label = model || config.researchAi?.model || config.ai.researchModel || config.ai.model || "unknown";
  db.run("INSERT INTO research_bench_runs (id, model, status, started_by, started_at) VALUES (?,?,?,?,?)", id, label, "running", by, now());
  running = (async () => {
    const results = [];
    try {
      for (const b of tasks) {
        const t0 = Date.now();
        let r;
        try {
          const out = await complete({ purpose: "research", task: "bench", system: SYSTEM, messages: [{ role: "user", content: b.prompt }], maxTokens: b.maxTokens || 1500, userId: by, fresh: true, test: true, ...(model ? { model } : {}) });
          const text = String(out?.text || "");
          const s = await b.score(text, { fetcher });
          r = { id: b.id, area: b.area, title: b.title, score: s.score, notes: s.notes, ms: Date.now() - t0, answer: text.slice(0, 4000) };
        } catch (e) { r = { id: b.id, area: b.area, title: b.title, score: 0, notes: [`The AI failed: ${String(e.message).slice(0, 200)}`], ms: Date.now() - t0, answer: "" }; }
        results.push(r);
        db.run("UPDATE research_bench_runs SET results=? WHERE id=?", JSON.stringify(results), id);
      }
      db.run("UPDATE research_bench_runs SET status='done', score=?, results=?, finished_at=? WHERE id=?", overall(results).score, JSON.stringify(results), now(), id);
    } catch (e) {
      db.run("UPDATE research_bench_runs SET status='failed', error=?, results=?, finished_at=? WHERE id=?", String(e.message).slice(0, 300), JSON.stringify(results), now(), id);
    } finally { running = null; }
  })();
  return { id, total: tasks.length, done: running };
}

/** Overall and per-area scores (0–100). Tasks that couldn't be scored (Crossref unreachable) are left out. */
export function overall(results) {
  const scored = results.filter((r) => r.score != null);
  const byArea = AREAS.map((area) => { const rs = scored.filter((r) => r.area === area); return { area, score: rs.length ? Math.round((rs.reduce((n, r) => n + r.score, 0) / rs.length) * 100) : null, tasks: rs.length }; }).filter((a) => a.tasks);
  const score = byArea.length ? Math.round(byArea.reduce((n, a) => n + a.score, 0) / byArea.length) : null;
  const refs = byArea.find((a) => a.area === "References & honesty")?.score;
  const verdict = score == null ? "Not scored" : score >= 85 && (refs ?? 100) >= 80 ? "Meets research standard" : score >= 70 ? "Usable with supervision: check the weak areas" : "Below research standard";
  return { score, byArea, verdict };
}

export function benchRuns(limit = 20) {
  table();
  return db.all("SELECT id, model, status, score, started_at, finished_at, error, results FROM research_bench_runs ORDER BY started_at DESC LIMIT ?", limit)
    .map((r) => { const results = JSON.parse(r.results || "[]"); return { id: r.id, model: r.model, status: r.status, startedAt: r.started_at, finishedAt: r.finished_at, error: r.error, done: results.length, total: BENCH.length, ...overall(results), results }; });
}
export const benchRunning = () => !!running;
