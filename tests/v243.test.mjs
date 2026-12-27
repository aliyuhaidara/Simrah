// v2.43 low-AI lesson kernels, course codes, outline sharing, the working animation's job list, research proposals.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "simrah-v243-"));
process.env.AI_PROVIDER = "anthropic";
process.env.AI_MODEL = "test-model";
process.env.AI_API_KEY = "test-key";

const { openDatabase, db } = await import("../src/db.js");
openDatabase();
const K = await import("../src/engine/kernel.js");
const U = await import("../src/uniCodes.js");
const UNI = await import("../src/university.js");
const P = await import("../src/researchProposal.js");
const { kindFor } = await import("../public/js/busyKind.js");

const KERNEL = {
  title: "Demand and supply", summary: "Prices come from buyers and sellers meeting in a market.", hook: "Why does tomato cost more in the dry season?",
  prereq: ["What a market is", "Price and quantity"],
  ideas: [
    { h: "Demand", what: "Demand is the quantity buyers are willing and able to buy at each price.", how: "When the price rises, buyers buy less because their money goes less far and substitutes look cheaper.", eg: "At ₦500 a basket Amina buys 2; at ₦300 she buys 4.", pts: ["The demand curve slopes down."] },
    { h: "Supply", what: "Supply is the quantity sellers are willing to offer at each price.", how: "A higher price covers higher costs, so sellers offer more.", eg: "Farmers bring more tomatoes when prices rise.", pts: ["The supply curve slopes up."] },
    { h: "Equilibrium", what: "Equilibrium is the price at which quantity demanded equals quantity supplied.", how: "Shortages push prices up and surpluses push them down until the market clears.", eg: "", pts: ["No shortage or surplus at equilibrium."] },
  ],
  links: "Demand and supply together set the equilibrium price, which the next topic, elasticity, explains in depth.",
  terms: [{ term: "Demand", def: "The quantity buyers are willing and able to buy at each price" }, { term: "Equilibrium", def: "Where quantity demanded equals quantity supplied" }],
  diagram: { kind: "flow", title: "How a market finds its price", nodes: ["Price too high", "Surplus of goods", "Sellers cut prices", "Equilibrium price"], note: "A surplus pushes the price down to equilibrium." },
  worked: { q: "Qd = 100 − 2P and Qs = 20 + 2P. Find the equilibrium price.", steps: ["Set Qd = Qs: 100 − 2P = 20 + 2P.", "Collect terms: 80 = 4P.", "Divide by 4: P = 20."], ans: "P = 20, Q = 60" },
  analogy: "Like a tug of war between buyers and sellers in Kano market.",
  real: "In the dry season, fewer tomatoes reach Mile 12 market. Buyers still want them, so sellers raise prices until fewer people buy.",
  traps: [{ myth: "A change in price shifts the demand curve.", truth: "A price change moves along the curve; other factors shift it." }],
  exam: ["Draw and label both curves.", "State ceteris paribus."],
  mcq: [
    { q: "What happens at equilibrium?", o: ["Qd = Qs", "Qd > Qs", "Qd < Qs", "Prices rise"], a: 0, why: "Equilibrium means the quantities match.", d: 1 },
    { q: "Price rises, demand?", o: ["Falls", "Rises", "Unchanged", "Doubles"], a: 0, why: "Law of demand.", d: 1 },
    { q: "A surplus will usually…", o: ["Push prices down", "Push prices up", "Do nothing", "Raise demand"], a: 0, why: "Sellers cut prices.", d: 2 },
    { q: "Fuel prices rise and transport costs climb. What happens to the supply of tomatoes in Lagos?", o: ["It falls", "It rises", "No change", "Demand falls"], a: 0, why: "Higher costs reduce supply.", d: 3 },
  ],
  tf: [{ q: "The demand curve slopes upward.", a: false, why: "It slopes down." }],
  short: [{ q: "Distinguish demand from quantity demanded.", a: "Demand is the whole schedule; quantity demanded is one point on it.", pts: ["schedule", "one point"] }],
  essay: { q: "Discuss how a market reaches equilibrium.", a: "Shortages and surpluses move prices until the quantities match.", pts: ["shortage", "surplus", "price signals"] },
  wiki: "Supply and demand",
};

test("kernel: cleaned and composed into a full layered lesson with a drawn diagram, no AI", () => {
  const k = K.cleanKernel(KERNEL, "Demand and supply");
  const l = K.composeLesson(k, "Demand and supply");
  assert.equal(l.engine, "ai");
  assert.ok(l.kernel);
  for (const h of ["The big picture", "Before you start", "1. Demand", "How it all fits together", "Worked example", "Common mistakes", "For the exam"]) assert.ok(l.explanation.includes(`### ${h}`), h);
  assert.ok(l.questions.length >= 7);
  assert.ok(l.questions.some((q) => q.type === "fill"), "a fill-in-the-blank from the terms");
  assert.ok(l.cards.length >= 5);
  assert.equal(l.deep.visuals.length, 1);
  const v = l.deep.visuals[0];
  assert.ok(v.elements.length <= 40 && v.elements.some((e) => e.type === "polygon"), "arrows drawn");
  for (const e of v.elements.filter((x) => x.type === "text")) assert.ok(e.x >= 0 && e.x < 640 && e.y > 0 && e.y < 360, `label inside: ${e.text}`);
  assert.deepEqual(l.deep.order.steps, KERNEL.diagram.nodes);
  // v2.45 no Wikipedia article, no extra "real life" story, and the worked example is not repeated in a box
  assert.equal(l.deep.wiki, undefined);
  assert.ok(!l.example);
  assert.ok(!l.bites.some((b) => b.type === "realworld") && l.bites.some((b) => b.type === "teachback"));
  assert.ok(!/> \*\*Example:\*\*/.test(l.explanation), "a worked example replaces the per-idea examples");
});

test("kernel: every diagram kind draws inside the canvas; a thin plan is refused", () => {
  for (const kind of ["flow", "cycle", "hub", "tree", "layers", "timeline"]) {
    const v = K.drawDiagram({ kind, title: "T", nodes: ["Alpha one", "Beta two", "Gamma three", "Delta four", "Epsilon five"], note: "n" });
    assert.ok(v, kind);
    for (const e of v.elements) for (const key of ["x", "y", "cx", "cy"]) if (e[key] !== undefined) assert.ok(e[key] >= -1 && e[key] <= 641, `${kind} ${key}=${e[key]}`);
  }
  assert.ok(K.drawDiagram({ kind: "compare", title: "T", cols: ["Demand", "Supply"], rows: [["Slope", "Down", "Up"], ["Who", "Buyers", "Sellers"]] }));
  assert.equal(K.drawDiagram({ kind: "compare", cols: ["a"], rows: [] }), null);
  assert.throws(() => K.cleanKernel({ ideas: [{ h: "x", what: "y" }] }), /ideas/);
  assert.deepEqual(K.wrapLabel("Sellers cut prices to clear stock", 12, 2), ["Sellers cut", "prices to…"]);
});

test("kernel: one course, shared nationwide: the same course at another university costs nothing", async () => {
  assert.equal(K.kernelKey("ECO 201 Introductory Microeconomics", "Demand and Supply"), K.kernelKey("ECON 211: Microeconomics I", "demand & supply"));
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify(KERNEL) }], usage: { input_tokens: 500, output_tokens: 1500 }, stop_reason: "end_turn" }), { headers: { "content-type": "application/json" } }); };
  const a = await K.lessonKernel({ course: "ECO 201 Introductory Microeconomics", topic: "Demand and supply", userId: "u1" });
  assert.equal(a.cached, false);
  const b = await K.lessonKernel({ course: "ECON 211 Microeconomics I", topic: "Demand & supply", userId: "u2" });
  assert.equal(b.cached, true);
  assert.equal(calls, 1, "one AI call for both universities");
  const ledger = db.all("SELECT * FROM ai_usage").filter((r) => JSON.stringify(r).includes("lesson-kernel"));
  assert.ok(ledger.length >= 1);
  assert.ok(Number(ledger[0].max_tokens || 3200) <= 3200);
  // With no AI allowed and nothing stored, it refuses (the caller falls back to the built-in engine).
  await assert.rejects(K.lessonKernel({ course: "CHM 101", topic: "Atoms", aiAllowed: false }), /AI/);
});

test("course codes: year, semester and department read with no AI", () => {
  const c = U.parseCourseCode("csc201 Computer Programming I");
  assert.deepEqual([c.code, c.level, c.semester, c.programme, c.title], ["CSC 201", "200 Level", "First", "Computer Science", "Computer Programming I"]);
  assert.equal(U.parseCourseCode("ECO-102").semester, "Second");
  assert.equal(U.parseCourseCode("GST 111: Use of English").title, "Use of English");
  assert.equal(U.parseCourseCode("hello"), null);
  assert.equal(U.levelFromYear("Year 3"), "300 Level");
  assert.equal(U.levelFromYear("2nd year"), "200 Level");
  assert.equal(U.levelFromYear("400L"), "400 Level");
  assert.ok(U.isCredential("Professional licence") && U.isCredential("Professional certification") && !U.isCredential("200 Level"));
  assert.equal(UNI.searchKey({ institution: "ABU", programme: "Economics", level: "Year 2" }), UNI.searchKey({ institution: "ABU", programme: "Economics", level: "200 Level" }));
});

test("course by code: known code reused; an outline found once is shared with the same course elsewhere", async () => {
  UNI.initializeUniversity();
  const a = UNI.addCourse({ institution: "University of Lagos", programme: "Economics", level: "200 Level", code: "ECO 201", title: "Introductory Microeconomics" }, { id: "x" });
  db.run("UPDATE uni_courses SET outline=? WHERE id=?", JSON.stringify([{ t: "Demand", d: "" }, { t: "Supply", d: "" }, { t: "Elasticity", d: "" }]), a.id);
  const r = UNI.courseFromCode({ code: "ECO201", institution: "Ahmadu Bello University" }, { id: "u" });
  assert.equal(r.course.title, "Introductory Microeconomics");
  assert.equal(r.course.institution, "Ahmadu Bello University");
  assert.equal(r.guess.level, "200 Level");
  const topics = await UNI.ensureOutline(r.course.id, "u");
  assert.equal(topics.length, 3, "shared outline, no AI");
  assert.match(UNI.courseById(r.course.id).outline_note, /Shared from the same course at University of Lagos/);
  const unknown = UNI.courseFromCode({ code: "XYZ 499" }, { id: "u" });
  assert.ok(unknown.needTitle);
  assert.equal(unknown.guess.semester, "First");
});

test("working animation: long jobs show it, chat and saves never do", () => {
  assert.equal(kindFor("POST", "/api/research/projects/p1/proposal"), "research");
  assert.equal(kindFor("POST", "/api/uni/code"), "course");
  assert.equal(kindFor("POST", "/api/topics/t1/rebuild"), "lesson");
  assert.equal(kindFor("POST", "/api/docs/translate"), "docs");
  assert.equal(kindFor("POST", "/api/chat/stream"), null);
  assert.equal(kindFor("POST", "/api/chat"), null);
  assert.equal(kindFor("PUT", "/api/research/projects/p1"), null);
  assert.equal(kindFor("GET", "/api/research/projects"), null);
  const busy = readFileSync(new URL("../public/js/simrahBusy.js", import.meta.url), "utf8");
  assert.match(busy, /prefers-reduced-motion/);
  const words = busy.match(/export const THINK_WORDS = \[([\s\S]*?)\];/)[1].match(/"[^"]+"/g);
  assert.ok(words.length >= 20, "plenty of fun thinking words");
  const api = readFileSync(new URL("../public/js/api.js", import.meta.url), "utf8");
  assert.match(api, /ch-on/, "not inside chat");
});

const PROPOSAL = `EFFECT OF MOBILE LEARNING ON STUDENTS' ACADEMIC PERFORMANCE IN KADUNA STATE

CHAPTER ONE
INTRODUCTION

1.1 Background to the Study
Mobile phones are now common among secondary school students in Nigeria, and many schools have begun to use them for learning. This study looks at whether mobile learning improves results in mathematics.

1.2 Statement of the Problem
Students in Kaduna State perform poorly in mathematics in WAEC examinations, and teachers have not yet used mobile learning in a planned way.

1.3 Objectives of the Study
1. To examine the effect of mobile learning on students' achievement in mathematics.
2. To determine the difference in achievement between male and female students taught with mobile learning.

1.4 Research Questions
1. What is the effect of mobile learning on students' achievement in mathematics?
2. What is the difference in the mean achievement of male and female students taught with mobile learning?

1.5 Research Hypotheses
H01: There is no significant effect of mobile learning on students' achievement in mathematics.

CHAPTER THREE
RESEARCH METHODOLOGY

3.1 Research Design
The study will adopt a quasi-experimental design with pre-test and post-test groups.

3.2 Population of the Study
The population will consist of 12,400 SS 2 students in public secondary schools in Kaduna State.

3.3 Sample and Sampling Technique
A sample of 240 students will be drawn by multi-stage sampling from six schools.

3.4 Instrument for Data Collection
A Mathematics Achievement Test of 40 items will be used to collect data.

3.5 Method of Data Analysis
Mean and standard deviation will answer the research questions, and ANCOVA will test the hypotheses at 0.05 level of significance.

REFERENCES
Adamu, B. (2019). Mobile learning in Nigerian schools. Journal of Education, 12(2), 44–60.
Okafor, C. (2021). Phones and achievement in mathematics. African Journal of Learning, 8(1), 1–15.`;

test("approved proposal: built-in engine lays the foundation (chapters, questions, references, gaps)", () => {
  const p = P.readProposal(PROPOSAL, { fileName: "proposal.docx" });
  assert.equal(p.questions.length, 2);
  assert.equal(p.objectives.length, 2);
  assert.equal(p.hypotheses.length, 1);
  assert.equal(p.references.length, 2);
  for (const k of ["background", "problem", "aims", "questions", "design", "population", "sample", "instrument", "analysis"]) assert.ok(p.found.includes(k), k);
  assert.ok(p.missing.includes("review"), "the literature review is still to write");
  assert.deepEqual(p.sections.map((s) => s.title.split(":")[0]), ["Chapter One", "Chapter Two", "Chapter Three", "Chapter Four", "Chapter Five"]);
  assert.match(p.sections[2].body, /quasi-experimental/);
  assert.match(p.sections[2].body, /past/);
  assert.match(p.sections[3].body, /Research question 2/);
  const note = P.foundationNote(p, "proposal.docx");
  assert.match(note, /Still to write/);
  assert.match(note, /Review of related literature/);
});

test("PowerPoint files are accepted wherever research reads files", () => {
  const ft = readFileSync(new URL("../public/js/research/fileText.js", import.meta.url), "utf8");
  assert.match(ft, /export async function pptxText/);
  assert.match(ft, /export async function pptText/);
  assert.match(ft, /TEXT_ACCEPT = "\.docx,\.pptx,\.ppt,/);
  const prop = readFileSync(new URL("../public/js/research/proposal.js", import.meta.url), "utf8");
  assert.match(prop, /\.pptx,\.ppt/);
});

test("navigation, badge and preview card", () => {
  const rs = readFileSync(new URL("../public/js/views/researchShell.js", import.meta.url), "utf8");
  assert.match(rs, /\["more", "\/research\/more", "Tools", "sliders"\]/); // v2.45.1 research: Chat, Projects, Docs, Apps, Tools
  assert.match(rs, /\["profile", "\/research\/setup\?edit=1", "Profile", "user"\]/); // v2.46 Apps moved into Tools
  const biz = readFileSync(new URL("../public/js/views/business.js", import.meta.url), "utf8");
  assert.match(biz, /\['more','Apps','apps'\]/); // v2.45.1 back to Apps
  for (const f of ["today", "chat", "../signin/shell", "landing", "researchShell", "business"]) assert.match(readFileSync(new URL(`../public/js/views/${f}.js`, import.meta.url), "utf8"), /productOf\(/, f);
  const settings = readFileSync(new URL("../src/settings.js", import.meta.url), "utf8");
  assert.match(settings, /og-simrah-1200x630-v321\.jpg/);
  const gen = readFileSync(new URL("../tools/make-og-v244.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(gen, /Passport photo, please/);
});
