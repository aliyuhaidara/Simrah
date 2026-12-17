// v2.69: a whole thesis (Chapters 1–5 with a real experiment and appendices) and research written in Arabic.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0, {});
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v269t-"));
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
const PROFILE = { role: "researcher", onboarded: true, phone: "+2348012345678", researchLevel: "MSc", researchField: "Public health", researchTopic: "x", researchMethod: "Quantitative", researchStage: "idea", researchStyle: "APA7", researchMode: "full", gender: "female" };

function sampleCsv(n = 240) {
  const r = E.rng(7); let s = "age,bmi,glucose,sex,outcome\n";
  for (let i = 0; i < n; i++) { const age = 20 + Math.round(r() * 50), bmi = 18 + r() * 20, glu = 70 + r() * 120, sex = r() > 0.5 ? "F" : "M"; s += `${age},${bmi.toFixed(1)},${i % 17 === 0 ? "" : glu.toFixed(0)},${sex},${glu + bmi * 2 + (r() - 0.5) * 30 > 190 ? 1 : 0}\n`; }
  return s;
}

test("the experiment engine compares models honestly, with the same numbers every run", () => {
  const data = E.parseCsv(sampleCsv());
  const a = E.runExperiment(data, { target: "outcome" }), b = E.runExperiment(data, { target: "outcome" });
  assert.equal(a.task, "classification");
  assert.deepEqual(a.models.map((m) => m.test.f1), b.models.map((m) => m.test.f1), "seeded: repeatable");
  const base = a.models.find((m) => m.key === "baseline"), best = a.models.find((m) => m.key === a.best);
  assert.ok(best.test.f1 > base.test.f1 + 0.2, "the best model clearly beats the baseline");
  assert.equal(a.trainRows + a.testRows, a.rows);
  assert.ok(a.importance[0].feature === "glucose" || a.importance[0].feature === "bmi", JSON.stringify(a.importance));
  assert.match(E.resultTables(a), /Confusion matrix/);
  assert.match(E.pythonScript(a), /train_test_split\(X, y, test_size=0.2, random_state=42, stratify=y\)/);
  const reg = E.runExperiment(E.parseCsv("x,y\n" + Array.from({ length: 120 }, (_, i) => `${i},${2 * i + 1}`).join("\n")), { target: "y" });
  assert.equal(reg.task, "regression"); assert.ok(reg.models.find((m) => m.key === "linear").test.r2 > 0.99);
  assert.equal(E.parseCsv('a;b\n"x;1";2\n').rows[0][0], "x;1", "quoted fields and semicolons");
  assert.equal(E.suggestDataset("Predicting diabetes onset in clinical patients").id, "diabetes");
});

test("a whole thesis is written: five chapters from the project and the real results, then appendices", async () => {
  const res = await user("thesis@test.dev", "admin", PROFILE);
  const p = await res.call("POST", "/api/research/projects", { title: "Predicting diabetes with machine learning", question: "Which model best predicts diabetes from routine clinical measurements?", field: "Public health", level: "MSc", mode: "full" });
  assert.equal(p.status, 200, JSON.stringify(p.data));
  const ds = await res.call("GET", "/api/research/datasets");
  assert.ok(ds.data.datasets.length >= 6);
  const bad = await res.call("POST", `/api/research/projects/${p.data.id}/thesis`, { dataset: { csv: sampleCsv(), name: "clinic.csv", target: "nope" } });
  assert.equal(bad.status, 400);
  const s = await res.call("POST", `/api/research/projects/${p.data.id}/thesis`, { dataset: { csv: sampleCsv(), name: "clinic.csv", target: "outcome" } });
  assert.equal(s.status, 200, JSON.stringify(s.data));
  assert.equal(s.data.status, "running");
  assert.equal((await res.call("POST", `/api/research/projects/${p.data.id}/thesis`, { dataset: { csv: sampleCsv(), target: "outcome" } })).status, 409, "one at a time");
  let st; for (let i = 0; i < 100; i++) { st = (await res.call("GET", `/api/research/projects/${p.data.id}/thesis`)).data; if (st.status !== "running") break; await new Promise((r) => setTimeout(r, 100)); }
  assert.equal(st.status, "done", JSON.stringify(st));
  // v2.77 the written thesis lives in its own manuscript, not in the Write tab, so the paper preview is never replaced
  const secs = db.all("SELECT key, title, body, status FROM research_manuscript WHERE project_id=? AND key NOT IN ('_state','_titles') ORDER BY ord", p.data.id);
  const titles = secs.map((x) => x.title);
  for (const t of ["Chapter One: Introduction", "Chapter Two: Literature Review", "Chapter Three: Research Methodology", "Chapter Four: Data Presentation, Analysis and Discussion of Findings", "Chapter Five: Summary, Conclusion and Recommendations", "References", "Appendices"]) assert.ok(titles.includes(t), `${t} missing from ${titles.join(" | ")}`);
  assert.equal(db.get("SELECT COUNT(*) n FROM research_items WHERE project_id=? AND kind='section'", p.data.id).n, 0, "nothing was put into the Write tab");
  assert.ok(secs.filter((x) => /^ch\d/.test(x.key)).every((x) => x.status === "done" && x.body.length > 20));
  // Chapter 4 was asked for with the computed tables and numbers
  const ch4Prompt = mock.calls.map((c) => c.body).find((b) => b.includes("Chapter Four: Data Presentation") && b.includes("use ONLY these computed results"));
  assert.ok(ch4Prompt, "Chapter 4 prompt carries the numbers");
  assert.match(ch4Prompt, /Majority-class baseline/);
  assert.match(secs.find((x) => x.key === "appendices").body, /```python/);
  assert.ok(db.get("SELECT COUNT(*) n FROM ai_usage WHERE purpose LIKE 'research-writer-%'").n >= 5);
  // writing it again replaces the chapters instead of copying them
  await res.call("POST", `/api/research/projects/${p.data.id}/thesis`, { dataset: { csv: sampleCsv(), name: "clinic.csv", target: "outcome" } });
  for (let i = 0; i < 100; i++) { st = (await res.call("GET", `/api/research/projects/${p.data.id}/thesis`)).data; if (st.status !== "running") break; await new Promise((r) => setTimeout(r, 100)); }
  assert.equal(db.get("SELECT COUNT(*) n FROM research_manuscript WHERE project_id=? AND key LIKE 'ch_'", p.data.id).n, 5, "written again: replaced, not copied");
});

test("someone else cannot run a thesis on my project", async () => {
  const a = await user("own@test.dev", "admin", PROFILE), b = await user("other@test.dev", "admin", PROFILE);
  const p = await a.call("POST", "/api/research/projects", { title: "Mine", question: "q", field: "x", level: "MSc", mode: "full" });
  assert.equal((await b.call("POST", `/api/research/projects/${p.data.id}/thesis`, { dataset: { csv: sampleCsv(), target: "outcome" } })).status, 404);
});

test("a whole project in Arabic: profile, instructions, chapter titles and a right-to-left Word file", async () => {
  assert.equal(cleanProfile({ researchLanguage: "Arabic" }).researchLanguage, "Arabic");
  assert.equal(cleanProfile({ researchLanguage: "Klingon" }).researchLanguage, undefined);
  assert.match(langRule("Arabic"), /Modern Standard Arabic/); assert.match(langRule("Arabic"), /الفصل الأول/);
  assert.equal(langRule("English"), "");
  const res = await user("arabic@test.dev", "admin", { ...PROFILE, researchLanguage: "Arabic" });
  const p = await res.call("POST", "/api/research/projects", { title: "التنبؤ بمرض السكري", question: "ما أفضل نموذج؟", field: "الصحة العامة", level: "MSc", mode: "full" });
  await res.call("POST", `/api/research/projects/${p.data.id}/thesis`, { dataset: { csv: sampleCsv(), name: "clinic.csv", target: "outcome" } });
  let st; for (let i = 0; i < 100; i++) { st = (await res.call("GET", `/api/research/projects/${p.data.id}/thesis`)).data; if (st.status !== "running") break; await new Promise((r) => setTimeout(r, 100)); }
  assert.equal(st.status, "done", JSON.stringify(st));
  const titles = db.all("SELECT title FROM research_manuscript WHERE project_id=?", p.data.id).map((x) => x.title);
  assert.ok(titles.includes("الفصل الأول: المقدمة"), titles.join(" | "));
  assert.ok(mock.calls.some((c) => c.body.includes("Writing language: Arabic")));
  const blob = buildDocx({ title: "بحث", sections: [{ title: "الفصل الأول", md: "نص" }], rtl: true });
  const bytes = new TextDecoder().decode(new Uint8Array(await blob.arrayBuffer()));
  assert.match(bytes, /<w:bidi\/>/); assert.match(bytes, /w:bidi="ar-SA"/);
});

test("the administrator switches research tools off: hidden list, refused on the server, admins unaffected", async () => {
  const admin = await user("toolsadmin@test.dev", "admin", { onboarded: true });
  const res = await user("toolsres@test.dev", "learner", PROFILE);
  const list = await admin.call("GET", "/api/admin/research/tools");
  assert.equal(list.status, 200);
  const ids = list.data.tools.map((t) => t.id);
  for (const id of ["thesis", "gaps", "critique", "humanize", "plagiarism", "quick", "review", "autopilot"]) assert.ok(ids.includes(id), id);
  assert.ok(!ids.includes("converse"), "the chat itself is not a switchable tool");
  assert.equal((await res.call("GET", "/api/admin/research/tools")).status, 403);
  const off = await admin.call("PUT", "/api/admin/research/tools", { tools: { critique: false, thesis: false, review: false, nonsense: false } });
  assert.equal(off.data.tools.find((t) => t.id === "critique").on, false);
  assert.deepEqual((await res.call("GET", "/api/research/off")).data.off.sort(), ["critique", "review", "thesis"]);
  const text = "Mobile learning has expanded rapidly in sub-Saharan Africa because smartphones are now cheaper than laptops and data is available. ".repeat(4);
  const c = await res.call("POST", "/api/research/tools/critique", { text, offline: true });
  assert.equal(c.status, 403); assert.match(c.data.error, /switched off/);
  const p = await res.call("POST", "/api/research/projects", { title: "Off test", question: "q", field: "x", level: "MSc", mode: "coauthor" });
  if (p.status === 200) {
    assert.equal((await res.call("POST", `/api/research/projects/${p.data.id}/thesis`, { dataset: { csv: sampleCsv(), target: "outcome" } })).status, 403);
    assert.equal((await res.call("POST", `/api/research/projects/${p.data.id}/ai`, { task: "review", inputs: {} })).status, 403);
  }
  assert.equal((await admin.call("POST", "/api/research/tools/critique", { text, offline: true })).status, 200, "administrators keep every tool");
  await admin.call("PUT", "/api/admin/research/tools", { tools: { critique: true, thesis: true, review: true } });
  assert.deepEqual((await res.call("GET", "/api/research/off")).data.off, []);
});
