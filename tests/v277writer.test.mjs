// v2.69: a whole thesis (Chapters 1–5 with a real experiment and appendices) and research written in Arabic.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0, {});
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v277w-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });
const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db, now } = await import("../src/db.js");
const { hashPassword } = await import("../src/auth.js");
const E = await import("../src/experiment.js");
const { langRule } = await import("../src/routes/research.js");
const { cleanProfile } = await import("../src/engine/profile.js");
const { buildDocx } = await import("../public/js/research/docx.js");

let server, base;
before(async () => { openDatabase(); server = createServer(handle); await new Promise((r) => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}`; });
after(() => { server.close(); mock.server.close(); rmSync(dataDir, { recursive: true, force: true }); });

async function user(email, role, profile) {
  const id = "u_" + email;
  db.run("INSERT INTO users (id,email,name,password_hash,role,created_at) VALUES (?,?,?,?,?,?)", id, email, "Sa'adatu Umar", await hashPassword("Passw0rd!Test"), role, now());
  db.run("UPDATE users SET profile=? WHERE id=?", JSON.stringify(profile), id);
  let cookie = "";
  const call = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
    return { status: res.status, data: res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text() };
  };
  await call("POST", "/api/auth/login", { email, password: "Passw0rd!Test" });
  return { call, id };
}
const { buildStructure, batchesOf, STRUCTURES } = await import("../src/researchStructure.js");
const PROFILE2 = { role: "researcher", onboarded: true, phone: "+2348012345678", researchLevel: "MSc", researchField: "Education" };
const wait = async (res, id, until = (s) => s.run.status !== "running") => { let v; for (let i = 0; i < 150; i++) { v = (await res.call("GET", `/api/research/projects/${id}/writer`)).data; if (until(v)) break; await new Promise((r) => setTimeout(r, 100)); } return v; };

test("the structures follow the Nigerian and international layouts", () => {
  const ng = buildStructure({ structure: "ng-thesis", level: "masters" });
  assert.deepEqual(ng.items.filter((i) => i.group === "front").map((i) => i.key), ["titlepage", "declaration", "certification", "dedication", "acknowledgements", "abstract", "contents", "lists"]);
  assert.deepEqual(ng.items.filter((i) => i.group === "body").map((i) => i.key), ["ch1", "ch2", "ch3", "ch4", "ch5"]);
  const ch5 = ng.items.find((i) => i.key === "ch5").sections.map((s) => s.title);
  for (const t of ["Recommendations", "Contribution to knowledge", "Suggestions for further studies"]) assert.ok(ch5.includes(t), t);
  assert.ok(ng.items.find((i) => i.key === "ch3").sections.some((s) => /Ethical/.test(s.title)));
  assert.ok(!buildStructure({ structure: "ng-thesis", level: "project" }).items.find((i) => i.key === "ch5").sections.some((s) => /Contribution/.test(s.title)), "an undergraduate project does not claim a contribution to knowledge");
  assert.equal(buildStructure({ structure: "intl-thesis" }).items.filter((i) => i.group === "body").length, 6);
  const art = buildStructure({ structure: "article", wordLimit: 4000 });
  assert.deepEqual(art.items.filter((i) => i.group === "body").map((i) => i.key), ["intro", "lit", "methods", "results", "discussion", "conclusion"]);
  assert.ok(art.words <= 3900 && art.words >= 3400, `scaled to the word limit: ${art.words}`);
  assert.ok(art.items.some((i) => i.key === "declarations"), "journals ask for declarations");
  assert.ok(buildStructure({ structure: "review-article" }).items.find((i) => i.key === "methods").sections.some((s) => /Search strategy/.test(s.title)));
  assert.ok(buildStructure({ structure: "thorough" , depth: "exhaustive" }).words > buildStructure({ structure: "ng-thesis", depth: "concise" }).words);
  for (const b of batchesOf(ng.items.find((i) => i.key === "ch2").sections)) assert.ok(b.reduce((n, s) => n + s.words, 0) <= 1150 || b.length === 1);
  assert.equal(Object.keys(STRUCTURES).length, 5);
});

test("the writer writes into its own manuscript, never into Write; sending is a separate step", async () => {
  const res = await user("w1@test.dev", "learner", PROFILE2);
  const p = await res.call("POST", "/api/research/projects", { title: "Mobile learning and pupils' results in Kano", question: "Does mobile learning raise pupils' results?", field: "Education", level: "MSc", mode: "coauthor" });
  assert.equal(p.status, 200, JSON.stringify(p.data));
  const id = p.data.id;
  db.run("INSERT INTO research_items (id,project_id,user_id,kind,title,body,data,author,position,created_at,updated_at) VALUES ('ri_own',?,?,'section','Chapter One: Introduction','My own words.','{}','learner',1,?,?)", id, "u_w1@test.dev", now(), now());
  const v0 = await res.call("GET", `/api/research/projects/${id}/writer`);
  assert.equal(v0.status, 200); assert.equal(v0.data.settings.structure, "ng-thesis"); assert.ok(v0.data.estimate > 8); assert.ok(v0.data.targetWords > 8000);
  const set = await res.call("PUT", `/api/research/projects/${id}/writer/settings`, { depth: "concise", quality: "standard", sources: { mode: "library", maxNew: 9999, perSection: 99 }, data: { mode: "shell" }, front: { author: "Sa'adatu Umar", institution: "Bayero University, Kano", department: "Education", supervisor: "Prof. A. B. Sani" }, steps: { review: false }, junk: 1 });
  assert.equal(set.status, 200, JSON.stringify(set.data));
  assert.equal(set.data.settings.sources.perSection, 14, "clamped"); assert.equal(set.data.settings.sources.mode, "library");
  const s = await res.call("POST", `/api/research/projects/${id}/writer/start`, {});
  assert.equal(s.status, 200, JSON.stringify(s.data));
  assert.equal((await res.call("POST", `/api/research/projects/${id}/writer/start`, {})).status, 409);
  const v = await wait(res, id); assert.equal(v.run.status, "done", JSON.stringify(v.run));
  const m = (await res.call("GET", `/api/research/projects/${id}/writer/manuscript`)).data;
  const ch = m.rows.filter((r) => /^ch\d$/.test(r.key)); assert.equal(ch.length, 5); assert.ok(ch.every((r) => r.status === "done" && r.body));
  assert.match(m.rows.find((r) => r.key === "titlepage").body, /SA'ADATU UMAR/); assert.match(m.rows.find((r) => r.key === "certification").body, /Prof\. A\. B\. Sani/);
  assert.match(m.rows.find((r) => r.key === "contents").body, /Chapter One/);
  assert.equal(db.get("SELECT body FROM research_items WHERE id='ri_own'").body, "My own words.", "the researcher's own chapter was not touched");
  // with no data the results chapter is a shell with placeholders, never invented numbers
  assert.ok(mock.calls.some((c) => /STRUCTURAL SHELL/.test(c.body) && /Insert Table/.test(c.body)));
  assert.ok(mock.calls.every((c) => !/use ONLY these computed results/.test(c.body)));
  // sending to Write is explicit
  const sent = await res.call("POST", `/api/research/projects/${id}/writer/send`, { keys: ["ch1", "ch3"] });
  assert.equal(sent.data.added + sent.data.replaced, 2); assert.equal(sent.data.replaced, 1, "same title is replaced, not copied");
  assert.equal(db.get("SELECT COUNT(*) n FROM research_items WHERE project_id=? AND kind='section'", id).n, 2, "the researcher's own chapter and the sent Chapter Three");
  // the researcher's own edits are kept when the rest is written again, and a chapter can be rewritten by name
  await res.call("PUT", `/api/research/projects/${id}/writer/section/ch2`, { body: "Edited by me." });
  await res.call("POST", `/api/research/projects/${id}/writer/start`, { force: true });
  await wait(res, id);
  assert.equal(getBody(id, "ch2"), "Edited by me.");
  await res.call("POST", `/api/research/projects/${id}/writer/start`, { only: ["ch2"], instruction: "Be shorter" });
  await wait(res, id); assert.notEqual(getBody(id, "ch2"), "Edited by me.");
  assert.ok(mock.calls.some((c) => c.body.includes("Be shorter")));
  assert.equal((await user("w1b@test.dev", "learner", PROFILE2).then((o) => o.call("GET", `/api/research/projects/${id}/writer`))).status, 404);
  // deleting the project removes the manuscript
  await res.call("DELETE", `/api/research/projects/${id}`);
  assert.equal(db.get("SELECT COUNT(*) n FROM research_manuscript WHERE project_id=?", id).n, 0);
});
const getBody = (id, key) => db.get("SELECT body FROM research_manuscript WHERE project_id=? AND key=?", id, key).body;

test("the findings the researcher gives are the only numbers used; articles use the journal layout", async () => {
  const res = await user("w2@test.dev", "learner", PROFILE2);
  const p = await res.call("POST", "/api/research/projects", { title: "Mobile learning and results", question: "q", field: "Education", level: "MSc", mode: "coauthor" });
  const id = p.data.id;
  await res.call("PUT", `/api/research/projects/${id}/writer/settings`, { structure: "article", wordLimit: 3500, quality: "standard", sources: { mode: "library" }, data: { mode: "findings", findings: "Mean score rose from 41.2 to 58.7 (n=120, t=6.1, p<0.001)." }, front: { author: "S. Umar" } });
  await res.call("POST", `/api/research/projects/${id}/writer/start`, {});
  const v = await wait(res, id); assert.equal(v.run.status, "done", JSON.stringify(v.run));
  assert.ok(mock.calls.some((c) => /Mean score rose from 41\.2 to 58\.7/.test(c.body) && /ONLY what they contain/.test(c.body)));
  const m = (await res.call("GET", `/api/research/projects/${id}/writer/manuscript`)).data;
  assert.deepEqual(m.rows.filter((r) => r.grp === "body").map((r) => r.key), ["intro", "lit", "methods", "results", "discussion", "conclusion"]);
  assert.match(m.rows.find((r) => r.key === "declarations").body, /Ethics approval/); assert.match(m.rows.find((r) => r.key === "declarations").body, /Use of AI tools/);
});

test("citations that are not in the library are removed and reported", async () => {
  const res = await user("w3@test.dev", "learner", PROFILE2);
  const id = (await res.call("POST", "/api/research/projects", { title: "WRITER-CITE-TEST", question: "q", field: "x", level: "MSc", mode: "coauthor" })).data.id;
  db.run("INSERT INTO research_items (id,project_id,user_id,kind,title,body,data,author,position,created_at,updated_at) VALUES ('ri_s1',?,?,'source','A real study of learning','Abstract text about learning.',?, 'learner',1,?,?)", id, "u_w3@test.dev", JSON.stringify({ authors: ["Ada Obi"], year: 2021, doi: "10.1/x" }), now(), now());
  await res.call("PUT", `/api/research/projects/${id}/writer/settings`, { quality: "standard", sources: { mode: "library" } });
  await res.call("POST", `/api/research/projects/${id}/writer/start`, {});
  const v = await wait(res, id); assert.equal(v.run.status, "done", JSON.stringify(v.run));
  const body = getBody(id, "ch1");
  assert.ok(!/S7|S9/.test(body), body); assert.match(body, /\[citation needed\]/); assert.match(body, /\[S1\]/); assert.ok(v.run.report.removedMarkers >= 2);
  assert.equal(v.run.report.library, 1);
});

test("the administrator can switch the writer off, or grant it to named people", async () => {
  const admin = await user("wadmin@test.dev", "admin", { onboarded: true });
  const res = await user("w4@test.dev", "learner", PROFILE2);
  const id = (await res.call("POST", "/api/research/projects", { title: "Access", question: "q", field: "x", level: "MSc", mode: "coauthor" })).data.id;
  assert.equal((await res.call("GET", "/api/admin/research/writer")).status, 403);
  assert.equal((await admin.call("PUT", "/api/admin/research/writer", { mode: "granted" })).data.writer.mode, "granted");
  const no = await res.call("GET", `/api/research/projects/${id}/writer`); assert.equal(no.status, 403); assert.match(no.data.error, /switched off/);
  const found = await admin.call("GET", "/api/admin/research/writer/find?q=w4@test");
  assert.equal(found.data.users.length, 1);
  await admin.call("POST", "/api/admin/research/writer/grant", { userId: found.data.users[0].id, on: true });
  assert.equal((await res.call("GET", `/api/research/projects/${id}/writer`)).status, 200, "granted people get in");
  await admin.call("POST", "/api/admin/research/writer/grant", { userId: found.data.users[0].id, on: false });
  assert.equal((await res.call("GET", `/api/research/projects/${id}/writer`)).status, 403);
  await admin.call("PUT", "/api/admin/research/writer", { mode: "all", maxDepth: "standard" });
  assert.equal((await res.call("GET", `/api/research/projects/${id}/writer`)).status, 200);
  const d = await res.call("PUT", `/api/research/projects/${id}/writer/settings`, { depth: "exhaustive" });
  assert.equal(d.data.settings.depth, "standard", "the administrator's depth ceiling holds");
  await admin.call("PUT", "/api/admin/research/tools", { tools: { thesis: false } });
  assert.equal((await res.call("GET", `/api/research/projects/${id}/writer`)).status, 403, "the older switch still counts");
  await admin.call("PUT", "/api/admin/research/tools", { tools: { thesis: true } });
  await admin.call("PUT", "/api/admin/research/writer", { maxDepth: "exhaustive" });
});

test("Write files Nigerian and international section titles in the right place", async () => {
  const { slotOf, PAPER_SLOTS } = await import("../public/js/research/sections.js");
  const at = (t) => slotOf({ title: t, author: "learner", body: "" });
  assert.equal(at("Chapter Five: Summary, Conclusion and Recommendations"), "conclusion", "a Nigerian Chapter Five is not a discussion");
  assert.equal(at("Chapter 5: Discussion"), "discussion");
  assert.equal(at("Chapter Four: Data Presentation, Analysis and Discussion of Findings"), "results");
  for (const [t, s] of [["Declaration", "front"], ["Certification", "front"], ["Acknowledgements", "front"], ["Declarations", "declarations"], ["References", "references"], ["Appendices", "appendices"], ["Recommendations", "recommendations"], ["Methods", "methodology"]]) assert.equal(at(t), s, t);
  const ids = PAPER_SLOTS.map((x) => x[0]);
  assert.ok(ids.indexOf("front") < ids.indexOf("abstract") && ids.indexOf("conclusion") < ids.indexOf("references") && ids.indexOf("references") < ids.indexOf("appendices"));
  const { sortSections } = await import("../public/js/research/cleanPaper.js");
  const order = sortSections([{ title: "References" }, { title: "Chapter Two: Literature Review" }, { title: "Declaration" }, { title: "Chapter One: Introduction" }, { title: "Appendices" }]).map((x) => x.title);
  assert.deepEqual(order, ["Declaration", "Chapter One: Introduction", "Chapter Two: Literature Review", "References", "Appendices"]);
});

test("journal-article tools exist for publication projects", async () => {
  const admin = await user("wtools@test.dev", "admin", { onboarded: true });
  const ids = (await admin.call("GET", "/api/admin/research/tools")).data.tools.map((t) => t.id);
  for (const id of ["fromthesis", "guideline", "vet", "submitcheck"]) assert.ok(ids.includes(id), id);
  const res = await user("wart@test.dev", "learner", PROFILE2);
  const p = await res.call("POST", "/api/research/projects", { title: "Journal one", question: "q", field: "Education", level: "MSc", mode: "coauthor", meta: { kind: "journal", venue: "African Journal of Education" } });
  const r = await res.call("POST", `/api/research/projects/${p.data.id}/ai`, { task: "submitcheck", venue: "African Journal of Education", text: "Abstract. We studied pupils." });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.ok(mock.calls.some((c) => /Check whether this manuscript is ready to submit to African Journal of Education/.test(c.body)));
});

test("v2.81 Simrah can simulate the study's data and analyse it; the reference style and words per chapter are the researcher's", async () => {
  const res = await user("w281@test.dev", "learner", PROFILE2);
  const p = await res.call("POST", "/api/research/projects", { title: "Mobile learning and pupils' results in Kano", question: "Does mobile learning raise pupils' results?", field: "Education", level: "MSc", mode: "coauthor" });
  const id = p.data.id;
  const set = await res.call("PUT", `/api/research/projects/${id}/writer/settings`, { depth: "concise", quality: "standard", sources: { mode: "library" }, citeStyle: "Harvard", words: { ch1: 2000, ch9: 5 }, studyArea: "Kano metropolis", population: "JSS pupils", data: { mode: "simulate", sampleSize: 180, design: "Likert questionnaire" } });
  assert.equal(set.status, 200, JSON.stringify(set.data));
  assert.equal(set.data.settings.citeStyle, "Harvard");
  assert.equal(set.data.settings.data.mode, "simulate");
  assert.equal(set.data.settings.data.sampleSize, 180);
  const ch1 = set.data.outline.find((o) => o.key === "ch1");
  assert.ok(Math.abs(ch1.sections.reduce((n, x) => n + x.words, 0) - 2000) < ch1.sections.length * 2, "the chapter takes the words asked for");
  assert.equal(JSON.parse(db.get("SELECT meta FROM research_projects WHERE id=?", id).meta).citeStyle, "Harvard", "the project uses the same style");
  assert.equal((await res.call("PUT", `/api/research/projects/${id}/writer/settings`, { citeStyle: "Made-up" })).data.settings.citeStyle, "Harvard");
  await res.call("POST", `/api/research/projects/${id}/writer/start`, {});
  const v = await wait(res, id); assert.equal(v.run.status, "done", JSON.stringify(v.run));
  assert.equal(v.simulated.n, 180);
  const results = mock.calls.find((c) => /computed results from the simulated data/.test(c.body));
  assert.ok(results, "Chapter Four is written from the simulated analysis");
  assert.match(results.body, /Profile of the pupils \(n = 180\)/);
  assert.match(results.body, /p-value/);
  assert.match(results.body, /SIMULATED dataset of 180 pupils/);
  // v2.82 she thinks the study through first, and the design uses those notes
  const think = mock.calls.findIndex((c) => /No data exist yet\. Before any are simulated/.test(c.body)), design = mock.calls.findIndex((c) => /Design the dataset this study would collect/.test(c.body));
  assert.ok(think >= 0 && design > think, "the thinking comes before the design");
  assert.match(mock.calls[design].body, /working notes on this study/);
  assert.match(results.body, /response rate of \d+(\.\d)?%/);
  assert.ok(mock.calls.some((c) => /Study area \/ setting: Kano metropolis/.test(c.body)));
  const m = (await res.call("GET", `/api/research/projects/${id}/writer/manuscript`)).data;
  assert.equal(m.citeStyle, "Harvard");
  assert.match(m.rows.find((r) => r.key === "appendices").body, /Simulated dataset/);
  assert.match(m.rows.find((r) => r.key === "appendices").body, /How Simrah reasoned about realistic values/);
  assert.match(m.rows.find((r) => r.key === "appendices").body, /```csv\nage,gender,mobile_use,exam_score/);
  // the same data are kept when one chapter is rewritten
  const before = db.get("SELECT data FROM research_manuscript WHERE project_id=? AND key='_state'", id).data;
  await res.call("POST", `/api/research/projects/${id}/writer/start`, { only: ["ch4"] });
  await wait(res, id);
  const after = db.get("SELECT data FROM research_manuscript WHERE project_id=? AND key='_state'", id).data;
  assert.deepEqual(JSON.parse(after).run.simulation.spec, JSON.parse(before).run.simulation.spec);
});
