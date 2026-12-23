// v2.33: free trials per category, Write sorting, the research Critique / Natural voice / Plagiarism engine and routes,
// Simrah Gizmo, Chef Simrah for everyone, CV Studio designs, and the Medical Desk home.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";

const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v233-"));
process.env.DATA_DIR = dataDir; process.env.AI_PROVIDER = ""; process.env.PORT = "0"; process.env.HOST = "127.0.0.1";
const { handle } = await import("../src/app.js");
const { openDatabase, db, now } = await import("../src/db.js");
const { hashPassword } = await import("../src/auth.js");

let server, base;
before(async () => { openDatabase(); server = createServer(handle); await new Promise((r) => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}`; });
after(() => { server.close(); rmSync(dataDir, { recursive: true, force: true }); });

async function user(email, role, profile) {
  const id = "u_" + email;
  db.run("INSERT INTO users (id,email,name,password_hash,role,created_at) VALUES (?,?,?,?,?,?)", id, email, email.split("@")[0], await hashPassword("Passw0rd!Test"), role, now());
  db.run("UPDATE users SET profile=? WHERE id=?", JSON.stringify(profile), id);
  let cookie = "";
  const call = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
    return { status: res.status, data: res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text() };
  };
  const r = await call("POST", "/api/auth/login", { email, password: "Passw0rd!Test" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return { id, call };
}
const RESEARCHER = { role: "researcher", onboarded: true, phone: "+2348012345678", researchLevel: "MSc", researchField: "Economics", researchTopic: "x", researchMethod: "Mixed", researchStage: "idea", researchStyle: "APA7", researchMode: "coauthor", gender: "male" };

/* ---------- free trials ---------- */
test("research trial is one day by default and the administrator can change each category", async () => {
  const admin = await user("admin233@test.dev", "admin", { onboarded: true });
  const res = await user("res233@test.dev", "learner", RESEARCHER);
  let t = await admin.call("GET", "/api/admin/trials");
  assert.equal(t.status, 200);
  const days = Object.fromEntries(t.data.trials.map((x) => [x.id, x.days]));
  assert.deepEqual(days, { research: 1, business: 14, learners: 0 });
  // a new researcher's trial lasts a day
  const acc = await res.call("GET", "/api/research/access");
  assert.equal(acc.data.trial.active, true);
  const ms = Date.parse(acc.data.trial.endsAt) - Date.parse(acc.data.trial.startsAt);
  assert.equal(Math.round(ms / 3_600_000), 24);
  // bad values are refused, good ones saved
  assert.equal((await admin.call("PUT", "/api/admin/trials", { trials: { research: -1 } })).status, 400);
  assert.equal((await admin.call("PUT", "/api/admin/trials", { trials: { research: 3, business: 30, learners: 7 } })).status, 200);
  t = await admin.call("GET", "/api/admin/trials");
  assert.deepEqual(Object.fromEntries(t.data.trials.map((x) => [x.id, x.days])), { research: 3, business: 30, learners: 7 });
  // one person's trial can be set (0 ends it) and non-admins cannot
  assert.equal((await res.call("PUT", "/api/admin/trials", { trials: { research: 99 } })).status, 403);
  const set = await admin.call("POST", `/api/admin/users/${res.id}/trial`, { category: "research", days: 0 });
  assert.equal(set.status, 200); assert.equal(set.data.trial.active, false);
  const blocked = await res.call("POST", "/api/research/projects", { title: "After the trial", question: "q" });
  assert.equal(blocked.status, 200, "v2.97: the tools stay open after the trial; only the day's AI is limited");
  const again = await admin.call("POST", `/api/admin/users/${res.id}/trial`, { category: "research", days: 5 });
  assert.equal(again.data.trial.active, true);
  await admin.call("PUT", "/api/admin/trials", { trials: { research: 1, business: 14, learners: 0 } });
});

/* ---------- Chef for everyone, Gizmo ---------- */
test("Chef Simrah is on for men, and Recall is now Simrah Gizmo everywhere users see it", async () => {
  const { featuresFor } = await import("../src/control.js");
  assert.equal(featuresFor({ id: "m", role: "learner", profile: JSON.stringify({ role: "student", gender: "male" }) }).chef, true);
  for (const f of ["src/control.js", "public/js/dock.js", "public/js/simrahFeatures.js", "public/js/views/me.js", "public/js/views/library.js", "public/js/views/recall.js", "public/js/views/researchShell.js"]) {
    const s = readFileSync(f, "utf8"); assert.ok(!/Simrah Recall/.test(s), `${f} still says Simrah Recall`);
  }
  const studio = readFileSync("public/js/views/studio.js", "utf8");
  assert.match(studio, /id: "gizmo", href: "\/recall"[^}]*t: "Simrah Gizmo"/);
  assert.ok(!/id: "chef"[^\n]*strict: true/.test(studio));
  assert.match(readFileSync("public/js/main.js", "utf8"), /\["\/gizmo"/);
});

/* ---------- Write: designated sections ---------- */
test("Write files Simrah's outputs: paper sections in the paper, everything else on shelves", async () => {
  const { slotOf, inPaper, resourceShelves, splitByHeadings } = await import("../public/js/research/sections.js");
  const it = (title, author, body = "") => ({ title, author, body });
  assert.equal(slotOf(it("Introduction", "learner")), "introduction");
  assert.equal(slotOf(it("Deep literature search", "simrah")), "search");
  assert.equal(slotOf(it("Autopilot draft", "simrah")), "whole");
  assert.equal(slotOf(it("Your research, built on the gap", "simrah")), "gap");
  assert.equal(slotOf(it("Methodology", "simrah")), "methodology");
  assert.equal(slotOf(it("My notes on pilots", "learner")), "own");
  assert.equal(slotOf({ ...it("Whatever", "simrah"), data: { slot: "discussion" } }), "discussion");
  const all = [it("Introduction", "learner"), it("Deep literature search", "simrah"), it("Autopilot draft", "simrah"), it("Results", "simrah")];
  assert.deepEqual(all.filter(inPaper).map((x) => x.title), ["Introduction", "Results"]);
  assert.deepEqual(resourceShelves(all).map((s) => s.id), ["search", "whole"]);
  const parts = splitByHeadings("Intro text\n# Title\n## Introduction\nA\n## Literature review\nB\n## Methodology\nC");
  assert.deepEqual(parts.map((p) => p.slot), ["introduction", "literature", "methodology"]);
});

/* ---------- the engine ---------- */
test("plagiarism engine finds copied text, credits citations and reports the source", async () => {
  const T = await import("../src/engine/researchTools.js");
  const src = "Mobile learning has expanded rapidly in sub-Saharan Africa because smartphones are now cheaper than laptops and mobile data is available in most towns. Researchers have argued that the cost of data remains the biggest barrier to sustained use among students in northern Nigeria.";
  const doc = "Mobile learning has expanded rapidly in sub-Saharan Africa because smartphones are now cheaper than laptops and mobile data is available in most towns. We surveyed forty teachers in Kano last year about lesson length. Researchers have argued that cost of data is still the biggest barrier to continued use among students in northern Nigeria (Bello, 2020).\n\nReferences\nBello, A. (2020). Data costs.";
  const r = T.comparePlagiarism(doc, [{ id: "s1", label: "Bello 2020", kind: "library", text: src }]);
  assert.equal(r.passages.length, 2);
  assert.equal(r.passages[0].level, "copied"); assert.equal(r.passages[0].cited, "");
  assert.equal(r.passages[1].cited, "citation");
  assert.ok(r.ratios.uncited > 20 && r.ratios.uncited < r.ratios.overall);
  assert.equal(r.verdict.risk, "high");
  assert.equal(r.sources[0].id, "s1");
  assert.equal(doc.slice(r.passages[0].start, r.passages[0].end).startsWith("Mobile learning"), true);
  // references are never counted
  assert.ok(!r.passages.some((p) => p.text.startsWith("Bello, A.")));
  // a text with no overlap is clear
  const clear = T.comparePlagiarism("Our field notes from the market in Sabon Gari describe how traders price airtime when the network is slow.", [{ id: "s1", label: "x", kind: "library", text: src }]);
  assert.equal(clear.verdict.risk, "clear");
  assert.equal(T.selfRepeats("The market opens early and the traders arrive before dawn to set up. Something else here entirely different today.\n\nThe market opens early and the traders arrive before dawn to set up.").length, 1);
  assert.deepEqual(T.sentenceSpans("Dr. Smith et al. (2020) found 3.5 percent. See Fig. 2. It works!").map((s) => s.text), ["Dr. Smith et al. (2020) found 3.5 percent.", "See Fig. 2.", "It works!"]);
});

test("natural voice: detects AI patterns, rewrites offline, and keeps citations and numbers", async () => {
  const T = await import("../src/engine/researchTools.js");
  const ai = "In today's fast-paced world, mobile learning plays a crucial role in education. Furthermore, it is important to note that learners leverage smartphones to navigate the complexities of the digital landscape (Bello, 2020). Moreover, the rich tapestry of resources fosters a holistic understanding. Additionally, studies show that 72% of students prefer mobile platforms [S1]. Overall, this multifaceted approach underscores the pivotal importance of technology.";
  const before = T.aiPatterns(ai);
  assert.ok(before.score >= 50, `score ${before.score}`);
  assert.ok(before.phrases.length >= 8);
  const out = T.humanizeLocal(ai, { strength: "standard" });
  const kept = T.preservation(ai, out.text);
  assert.equal(kept.ok, true, JSON.stringify(kept.lost));
  assert.ok(T.aiPatterns(out.text).score < before.score - 20);
  assert.ok(!/delve|tapestry|fast-paced/i.test(out.text));
  assert.equal(T.preservation("See (Bello, 2020) and 72%.", "See it and 72%.").ok, false);
  const human = "I did not expect the survey to go badly. It did. Of the 212 forms we handed out in Kano, only 61 came back complete. Why? Mostly airtime. We cut it to twelve questions and tried again, which worked far better.";
  assert.ok(T.aiPatterns(human).score < 25);
});

test("critique engine measures writing and parses the AI's JSON safely", async () => {
  const T = await import("../src/engine/researchTools.js");
  const text = "Studies show that 72% of students prefer mobile platforms. It is obviously true that technology always improves learning, and everyone knows this very well. ".repeat(6);
  const a = T.analyseWriting(text);
  assert.ok(a.metrics.uncitedClaims >= 3);
  assert.ok(a.flags.some((f) => /no citation/.test(f.text)));
  assert.ok(a.scores.evidence < 50);
  const j = T.cleanCritique(T.parseJsonReply('Here you go:\n```json\n{"verdict":"Thin evidence.","overall":"55","scores":{"argument":60,"evidence":null},"issues":[{"severity":"high","quote":"Studies show that 72%","problem":"No source.","fix":"Cite it."},{"severity":"weird","problem":"x"}]}\n```'), text);
  assert.equal(j.overall, 55); assert.equal(j.scores.evidence, null); assert.equal(j.issues[0].severity, "high"); assert.equal(j.issues[0].start, 0);
  assert.equal(T.parseJsonReply("no json here"), null);
});

/* ---------- the routes ---------- */
test("research tool routes work offline and keep other people out", async () => {
  const admin = await user("admin233b@test.dev", "admin", { onboarded: true });
  const res = await user("res233b@test.dev", "learner", RESEARCHER);
  const learner = await user("learner233@test.dev", "learner", { role: "student", onboarded: true });
  const text = "Mobile learning has expanded rapidly in sub-Saharan Africa because smartphones are now cheaper than laptops and mobile data is available in most towns. Researchers have argued that the cost of data remains the biggest barrier to sustained use among students in northern Nigeria. Offline lessons reduce that cost for learners. Teachers in Kano and Katsina told us that short lessons which finish before the battery dies are the ones students actually complete, and that downloads over wifi at the school are the cheapest option.";
  assert.equal((await learner.call("POST", "/api/research/tools/critique", { text })).status, 403);
  assert.equal((await res.call("POST", "/api/research/tools/critique", { text: "too short" })).status, 400);
  const c = await res.call("POST", "/api/research/tools/critique", { text, offline: true });
  assert.equal(c.status, 200); assert.equal(c.data.aiUsed, false); assert.ok(c.data.local.metrics.words > 40);
  const h = await res.call("POST", "/api/research/tools/humanize", { text: `In today's fast-paced world, it is important to note that learners leverage phones (Bello, 2020). ${text}`, offline: true, strength: "standard" });
  assert.equal(h.status, 200); assert.equal(h.data.engine, "offline"); assert.equal(h.data.kept.ok, true); assert.ok(h.data.after.score <= h.data.before.score);
  // the library of a project is compared with
  const p = await res.call("POST", "/api/research/projects", { title: "Plag test", question: "q", field: "Economics", level: "MSc", mode: "coauthor" });
  assert.equal(p.status, 200, JSON.stringify(p.data));
  const s = await res.call("POST", `/api/research/projects/${p.data.id}/items`, { kind: "source", title: "Bello 2020", body: text, author: "learner", data: { authors: ["Ada Bello"], year: 2020, abstract: text } });
  assert.equal(s.status, 200, JSON.stringify(s.data));
  const pl = await res.call("POST", "/api/research/tools/plagiarism", { text: `${text} Our own survey of forty teachers in Kano found that short offline lessons were preferred.`, projectId: p.data.id, scholarly: false, mine: false });
  assert.equal(pl.status, 200, JSON.stringify(pl.data));
  assert.equal(pl.data.checked.library, 1); assert.equal(pl.data.verdict.risk, "high"); assert.equal(pl.data.sources[0].label, "Bello 2020");
  // an AI critique with no AI configured is a clear error, never a crash
  const ai = await res.call("POST", "/api/research/tools/critique", { text });
  assert.ok([402, 429, 502, 503].includes(ai.status) || ai.status === 200, `status ${ai.status}`);
  const secs = await res.call("GET", "/api/research/tools/sections");
  assert.equal(secs.status, 200);
  void admin;
});

/* ---------- CV Studio, Medical Desk ---------- */
test("CV Studio has 14 designs, the Design Lab options and the server accepts them", async () => {
  const cvs = await import("../public/js/views/cvStudio.js").catch(() => null);
  const src = readFileSync("public/js/views/cvStudio.js", "utf8");
  const block = src.slice(src.indexOf("export const TEMPLATES = ["), src.indexOf("export const TEMPLATE_TAGS"));
  for (const t of ["modern", "classic", "executive", "academic", "creative", "compact", "aurora", "slate", "timeline", "minimal", "monogram", "tech", "boardroom", "nordic"]) assert.ok(block.includes(`["${t}",`), `design ${t} missing`);
  const server = readFileSync("src/routes/cvStudio.js", "utf8");
  for (const t of ["aurora", "slate", "timeline", "minimal", "monogram", "tech", "boardroom", "nordic"]) { assert.match(server, new RegExp(`"${t}"`)); assert.match(readFileSync("public/css/cv.css", "utf8"), new RegExp(`\\.cvp\\.t-${t}`)); }
  for (const k of ["density", "heading", "photoShape", "fit"]) assert.match(server, new RegExp(k));
  void cvs;
  const res = await user("cv233@test.dev", "learner", { role: "student", onboarded: true, phone: "+2348012345678" });
  const made = await res.call("POST", "/api/cv-studio", { title: "T" });
  const doc = await res.call("GET", `/api/cv-studio/${made.data.id}`);
  doc.data.cv.style = { template: "boardroom", colour: "#0b3a75", font: "elegant", density: "airy", heading: "pill", photoShape: "rounded", fit: true, size: "normal" };
  const put = await res.call("PUT", `/api/cv-studio/${made.data.id}`, { title: "T", cv: doc.data.cv });
  assert.equal(put.status, 200);
  const back = (await res.call("GET", `/api/cv-studio/${made.data.id}`)).data.cv.style;
  assert.deepEqual({ t: back.template, f: back.font, d: back.density, h: back.heading, p: back.photoShape, fit: back.fit }, { t: "boardroom", f: "elegant", d: "airy", h: "pill", p: "rounded", fit: true });
  doc.data.cv.style.template = "nonsense"; await res.call("PUT", `/api/cv-studio/${made.data.id}`, { title: "T", cv: doc.data.cv });
  assert.equal((await res.call("GET", `/api/cv-studio/${made.data.id}`)).data.cv.style.template, "modern");
});

test("Medical Desk opens on a Home dashboard and has voice in Ask Simrah", () => {
  const s = readFileSync("public/js/views/healthDesk.js", "utf8");
  assert.match(s, /\["home", "Home", "home"\]/);
  assert.match(s, /function home\(\)/);
  assert.match(s, /import \{ listen \} from "\.\.\/listen\.js"/);
  assert.match(s, /Voice chat/); assert.match(s, /speak\(line/);
  assert.match(readFileSync("public/css/health.css", "utf8"), /\.hd-hello/);
});

test("the three research tools accept uploaded files (Word, PDF, text), and uploaded papers become comparison sources", () => {
  const s = readFileSync("public/js/views/researchTools.js", "utf8");
  assert.match(s, /import \{ uploadInto, readFileText, TEXT_ACCEPT \} from "\.\.\/research\/fileText\.js"/);
  assert.match(s, /Upload a file/); assert.match(s, /Upload files to compare with/); assert.match(s, /Upload something I wrote/);
  assert.ok((s.match(/uploadInto\(/g) || []).length >= 2);
});

test("the Simrah chat opens above the research header, and the Deen home has no title bar", () => {
  assert.match(readFileSync("public/css/research.css", "utf8"), /\.companion\.open \{ z-index: 2000; \}/);
  assert.match(readFileSync("public/js/views/researchShell.js", "utf8"), /const deenHome = /);
  assert.match(readFileSync("public/js/companion.js", "utf8"), /e\.key === "Escape" && open/);
});

test("research shell hosts Deen and other Simrah pages", () => {
  const m = readFileSync("public/js/main.js", "utf8");
  assert.match(m, /hostedResearch/); assert.match(m, /researchFrame\(main\)/);
  assert.match(readFileSync("public/js/views/researchShell.js", "utf8"), /export function researchFrame/);
});
