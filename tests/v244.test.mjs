// v2.44 the low-AI past-paper reader, shared papers and web sets, twin courses (and their videos), kernel diagram
// plans in the free animated lesson, the apps on the preview card, chat-first phones and the new Library.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "simrah-v244-"));
const { openDatabase, db } = await import("../src/db.js");
openDatabase();
const PP = await import("../src/engine/pastParse.js");
const AB = await import("../src/answerbank.js");
const SB = await import("../src/engine/storyboard.js");
const UNI = await import("../src/university.js");
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

const PAPER = `UNIVERSITY OF LAGOS
ECO 201 Introductory Microeconomics, 2022/2023 First Semester Examination
Instructions: Answer all questions in Section A
Time allowed: 2 hours

1. The law of demand states that, other things equal, as price rises
A. quantity demanded rises
B. quantity demanded falls
C. supply falls
D. demand shifts right
2. Which of these is a normal good when income rises?
(a) A good bought more as income rises
(b) A good bought less as income rises
(c) A good with no substitutes
(d) A free good
3. Price elasticity of demand measures:  A. income change  B. response of quantity to price  C. cost of production  D. tax burden
4. Explain the difference between a movement along a demand curve and a shift of the demand curve. (5 marks)
5. Discuss four factors that determine the price elasticity of demand, giving an example of each. (15 marks)

ANSWERS
1. B 2. A 3. B`;

test("a past paper is read with no AI: questions, options on one line, marks, year and the answer key", () => {
  const p = PP.parsePaper(PAPER, { filename: "eco201.pdf" });
  assert.equal(p.read, 5);
  assert.equal(p.keyed, 3);
  assert.equal(p.year, "2022");
  assert.match(p.title, /ECO 201/);
  assert.doesNotMatch(p.title, /Instructions/);
  assert.deepEqual(p.questions.map((q) => q.type), ["mcq", "mcq", "mcq", "short", "essay"]);
  assert.deepEqual(p.questions.slice(0, 3).map((q) => q.answer), [1, 0, 1]);
  assert.equal(p.questions[2].prompt, "Price elasticity of demand measures:");
  assert.equal(p.questions[3].marks, 5);
  assert.deepEqual(p.questions.map((q) => q.needs), ["", "", "", "model", "model"]);
  assert.ok(PP.parsedWell(p, PAPER.split(/\s+/).length));
  const q = PP.finishQuestion(p.questions[0], p.year);
  assert.equal(q.type, "mcq"); assert.equal(q.answer, "1"); assert.equal(q.year, "2022");
  // Only what the paper lacks goes to the AI, in one compact request.
  const prompt = PP.fillPrompt("ECO 201", p.questions.filter((x) => x.needs));
  assert.match(prompt, /#4 \[written, 5 marks\]/); assert.doesNotMatch(prompt, /#1 /);
});

test("an unstructured text is not mistaken for a paper", () => {
  const p = PP.parsePaper("Demand is the quantity buyers want. Supply is what sellers offer. ".repeat(40));
  assert.equal(PP.parsedWell(p, 480), false);
});

test("written answers come from the learner's notes when the AI is off", async () => {
  const { readPaper } = await import("../src/engine/past.js");
  const topics = [{ id: "t1", title: "Elasticity", paragraphs: ["Price elasticity of demand depends on the availability of substitutes, the share of income spent, whether the good is a necessity or luxury, and the time period considered."] }];
  const r = await readPaper({ text: PAPER, courseTitle: "ECO 201", filename: "eco.pdf", topics, useAi: false });
  assert.equal(r.engine, "builtin");
  assert.equal(r.aiQuestions, 0);
  assert.equal(r.questions.length, 5);
  assert.match(r.questions[4].explanation, /course notes/);
});

test("the same paper and the same course's web set are shared, whatever the course code", () => {
  AB.rememberPaper(PAPER, { title: "ECO 201", year: "2022", questions: [{ type: "mcq", prompt: "x" }] });
  assert.equal(AB.lookupPaper(PAPER).questions.length, 1);
  AB.rememberPast("ECO 201 Introductory Microeconomics", "", { questions: [{ prompt: "y" }] });
  assert.ok(AB.lookupPast("Introductory Microeconomics", ""));
  assert.ok(AB.lookupPast("ECO-201: Introductory Microeconomics", ""));
});

test("twin courses: the same title at the same level shares, Calculus I and II do not", () => {
  UNI.initializeUniversity();
  const at = new Date().toISOString();
  const add = (id, inst, title, level = "100 Level") => db.run("INSERT INTO uni_courses (id, search_key, institution, programme, level, title, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)", id, "k", inst, "Mathematics", level, title, at, at);
  add("c1", "UNILAG", "Calculus I"); add("c2", "ABU", "Calculus I"); add("c3", "UI", "Calculus II"); add("c4", "OAU", "Introduction to Calculus I");
  assert.deepEqual(UNI.twinIds("c1").sort(), ["c1", "c2", "c4"]);
  assert.deepEqual(UNI.twinIds("c3"), ["c3"]);
});

test("a kernel lesson's diagram plan becomes a scene in the free animated lesson", () => {
  assert.equal(SB.planScene({ kind: "cycle", title: "The water cycle", nodes: ["Evaporation", "Condensation", "Rain"] }).kind, "cycle");
  assert.equal(SB.planScene({ kind: "flow", title: "Steps", nodes: ["a", "b", "c"] }).kind, "steps");
  assert.equal(SB.planScene({ kind: "hub", title: "Cell", nodes: ["Cell", "Nucleus", "Membrane", "Cytoplasm"] }).centre, "Cell");
  assert.equal(SB.planScene({ kind: "compare", title: "X", cols: ["A", "B"], rows: [["cost", "low", "high"]] }).left.label, "A");
  assert.equal(SB.planScene({ kind: "flow", nodes: ["a"] }), null);
  const board = SB.builtinStoryboard({ title: "Water", summary: "Water moves round.", explanation: "Water evaporates. It condenses. It rains.", keyPoints: ["Evaporation", "Condensation"], deep: { plan: { kind: "cycle", title: "The water cycle", nodes: ["Evaporation", "Condensation", "Rain"], note: "Round and round." } } }, null);
  assert.ok(board.scenes.some((s) => s.kind === "cycle" && s.heading === "The water cycle"));
});

test("the preview card lists every app from the launcher, not sub-features", async () => {
  const { appsFromCatalog } = await import("../tools/make-og-v244.mjs");
  const apps = appsFromCatalog();
  const names = apps.map((a) => a.name);
  for (const n of ["Simrah AI Chat", "Docs & PDF", "Library", "Business", "Research", "Medical Desk"]) assert.ok(names.includes(n), n);
  for (const n of ["Writer", "Qibla", "Pantry chef", "Profile and settings", "Live games"]) assert.ok(!names.includes(n), n);
  assert.ok(apps.length >= 30 && apps.every((a) => a.icon && /^#/.test(a.color)));
  assert.match(read("src/settings.js"), /og-simrah-best-1200x630-v2750\.jpg/); // v2.45.1 a best-apps card too
});

test("phones open the chat in every environment, with a quick switch back", () => {
  const ws = read("public/js/wsMode.js");
  assert.match(ws, /export function quickSwitch/);
  assert.match(ws, /main: "\/chat"/);
  assert.match(read("public/js/views/chat.js"), /chatToApp\(envOverride \|\| "main"/); // v2.45 tucked into one header icon
  assert.match(read("public/js/chatFab.js"), /setWsMode\(env, "chat"\)/); // v2.54 the floating Chat button replaced the header one
  assert.match(read("public/js/views/researchShell.js"), /quickSlot\("research"/);
  assert.match(read("public/js/views/business.js"), /quickSwitch\('business'/);
});

test("the Library: continue learning, stats, filters, ways in and ready-made courses", () => {
  const lib = read("public/js/views/library.js");
  for (const s of ["el-hero", "ld-kpis", "el-filter", "el-rail", "Continue"]) assert.ok(lib.includes(s), s);
});

test("a paper whose lines were joined by text extraction still reads fully", async () => {
  const X = await import("../src/extract/index.js");
  const p = PP.parsePaper(X.blocksToText(X.textToBlocks(PAPER).blocks));
  assert.equal(p.read, 5); assert.equal(p.keyed, 3);
  assert.doesNotMatch(p.title, /Instructions/);
  assert.deepEqual(p.questions.map((q) => q.options.length), [4, 4, 4, 0, 0]);
});
