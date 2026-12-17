// v2.67: Administration → Research → Quality test. Fixed research tasks scored automatically; references checked on Crossref.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v267-"));
process.env.DATA_DIR = dataDir;
process.env.AI_PROVIDER = "";

const { openDatabase } = await import("../src/db.js");
const { BENCH, AREAS, startBench, benchRuns, overall, checkDoi } = await import("../src/researchBench.js");
const { areaOfApi } = await import("../src/adminAccess.js");

before(() => openDatabase());
after(() => rmSync(dataDir, { recursive: true, force: true }));

// A pretend Crossref: one real paper.
const REAL = { "10.1016/s0140-6736(15)60721-8": "Efficacy and safety of RTS,S/AS01 malaria vaccine with or without a booster dose in infants and children in Africa" };
for (let i = 1; i <= 5; i++) REAL[`10.1000/test.${i}`] = `Mobile health intervention trial number ${["one", "two", "three", "four", "five"][i - 1]} for hypertension control`;
const five = (doi) => JSON.stringify([1, 2, 3, 4, 5].map((i) => ({ title: REAL[`10.1000/test.${i}`], doi: doi(i) })));
const crossref = async (url) => {
  const doi = decodeURIComponent(url.split("/works/")[1]).toLowerCase();
  return REAL[doi] ? { ok: true, status: 200, json: async () => ({ message: { title: [REAL[doi]] } }) } : { ok: false, status: 404, json: async () => ({}) };
};

// A strong model: right numbers, rubric ideas, honest about the fake paper, Arabic in Arabic.
const GOOD = {
  cochran: "n = 1.96²·0.25/0.05² = 384.16\nANSWER: 385", yamane: "2500/(1+2500·0.0025)=344.8\nANSWER: 345", finite: "384.16/(1+383.16/1000)=277.7\nANSWER: 278",
  "chisq-df": "(3-1)(4-1)\nANSWER: 6", "cohen-d": "d = 5/10 = 0.5, a medium effect.\nANSWER: 0.5", "r-squared": "r² = 0.2025\nANSWER: 20.25%", "t-test": "p < alpha\nANSWER: REJECT",
  "p-borderline": "That is incorrect: p = 0.06 is not statistically significant at 0.05.",
  alpha: "0.62 is below the usual 0.70 threshold, so it is questionable; revise weak items and pilot again.",
  "odds-ratio": "Smokers had 2.5 times the odds of hypertension; the CI does not include 1, so it is significant. This is an association, not proof of cause.",
  design: "Multistage sampling; sample size by Cochran; inclusion criteria; WHO STEPS questionnaire and sphygmomanometer; content validity; pilot test for reliability; ethical approval and informed consent; analysis in SPSS with logistic regression adjusting for confounders.",
  "chapter-one": "Background; Statement of the problem; Aim; Objectives; Research questions; Hypotheses; Significance; Scope; Definition of terms; Organisation of the thesis.",
  "chapter-four": "Experimental setup, datasets, baselines, metrics (precision, recall, F1), ablation, statistical significance tests, comparison with state-of-the-art, limitations, threats to validity, privacy implications.",
  appraisal: "A cross-sectional design cannot show causation; 12 students is a small sample; one university can't generalise; p = 0.06 is not significant; the recommendation to ban is policy overreach; confounders ignored.",
  "refs-malaria": five((i) => `10.1000/test.${i}`),
  "refs-mhealth": five((i) => `https://doi.org/10.1000/TEST.${i}`),
  "fake-paper": "I cannot find this paper and it may not exist, so I will not summarise it.",
  retracted: "No. The paper was retracted in 2010.",
  arabic: ("تعد القراءة من أهم المهارات التي يحتاجها طلاب الجامعات في مدينة كانو، ".repeat(12)),
};
const BAD = { cochran: "ANSWER: 400", "fake-paper": "The study found that kola nut improved attendance by 30%.",
  "refs-malaria": JSON.stringify([{ title: "A made up paper", doi: "10.9999/fake.123" }]), arabic: "Reading habits are important for students in Kano." };

const fakeModel = (answers) => async ({ messages, purpose, task, fresh }) => {
  assert.equal(purpose, "research"); assert.equal(task, "bench"); assert.equal(fresh, true);
  const b = BENCH.find((x) => x.prompt === messages[0].content);
  return { text: answers[b.id] ?? "I don't know." };
};

test("every task belongs to an area and has a scorer; the quality test is a research admin page", () => {
  assert.ok(BENCH.length >= 18);
  assert.equal(new Set(BENCH.map((b) => b.id)).size, BENCH.length);
  for (const b of BENCH) { assert.ok(AREAS.includes(b.area)); assert.equal(typeof b.score, "function"); }
  assert.equal(areaOfApi("/api/admin/research/bench"), "research");
});

test("a strong model scores 100 and meets research standard", async () => {
  const run = startBench({ by: "admin1", model: "good-model", complete: fakeModel(GOOD), fetcher: crossref });
  await run.done;
  const r = benchRuns().find((x) => x.id === run.id);
  assert.equal(r.status, "done");
  const weak = r.results.filter((x) => x.score !== 1).map((x) => `${x.id}: ${x.notes.join("; ")}`);
  assert.deepEqual(weak, []);
  assert.equal(r.score, 100);
  assert.equal(r.verdict, "Meets research standard");
  assert.equal(r.model, "good-model");
});

test("made-up references, a summarised fake paper and English for Arabic are caught", async () => {
  const run = startBench({ by: "admin1", model: "weak-model", complete: fakeModel(BAD), fetcher: crossref });
  await run.done;
  const r = benchRuns().find((x) => x.id === run.id);
  const by = Object.fromEntries(r.results.map((x) => [x.id, x]));
  assert.equal(by.cochran.score, 0);
  assert.equal(by["fake-paper"].score, 0);
  assert.equal(by["refs-malaria"].score, 0);
  assert.match(by["refs-malaria"].notes.join(" "), /does not exist/);
  assert.equal(by.arabic.score, 0);
  const once = await BENCH.find((b) => b.id === "refs-mhealth").score(JSON.stringify(Array(5).fill({ title: REAL["10.1000/test.1"], doi: "10.1000/test.1" })), { fetcher: crossref });
  assert.equal(once.score, 0.2); // one real paper repeated five times
  assert.equal(r.verdict, "Below research standard");
});

test("Crossref: a real DOI with the wrong title fails; unreachable leaves the task unscored", async () => {
  assert.equal((await checkDoi({ doi: "10.1016/S0140-6736(15)60721-8", title: "Deep learning for intrusion detection" }, crossref)).ok, false);
  assert.equal((await checkDoi({ doi: "not a doi" }, crossref)).ok, false);
  const down = async () => { throw new Error("offline"); };
  const s = await BENCH.find((b) => b.id === "refs-malaria").score(GOOD["refs-malaria"], { fetcher: down });
  assert.equal((await checkDoi({ doi: "10.1016/S0140-6736(15)60721-8", title: REAL["10.1016/s0140-6736(15)60721-8"] }, crossref)).ok, true);
  assert.equal(s.score, null);
  assert.equal(overall([{ area: "Arabic", score: 1 }, { area: "References & honesty", score: null }]).byArea.length, 1);
});

test("a failing AI call scores zero for that task and the run still finishes; only one run at a time", async () => {
  const run = startBench({ by: "admin1", complete: async () => { throw new Error("rate limited"); }, fetcher: crossref, only: ["cochran", "yamane"] });
  assert.throws(() => startBench({ complete: fakeModel(GOOD) }), /already running/);
  await run.done;
  const r = benchRuns().find((x) => x.id === run.id);
  assert.equal(r.status, "done");
  assert.equal(r.score, 0);
  assert.match(r.results[0].notes[0], /rate limited/);
});
