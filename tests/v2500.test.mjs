import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "simrah-v250-"));
const { openDatabase, db } = await import("../src/db.js");
openDatabase();
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("the paper cleaner removes notes, placeholders, repeats and empty headings, and puts chapters in order", async () => {
  const { cleanPaper, cleanBody, describeReport, isNote, isPlaceholder } = await import("../public/js/research/cleanPaper.js");
  assert.ok(isPlaceholder("_Not in the proposal yet. Name the theory._"));
  assert.ok(isNote("Your Chapter One is currently 563 words. This draft runs longer."));
  assert.ok(isNote("S20 is not usable as it stands. It arrives as three authorless entries."));
  assert.ok(!isNote("Immunisation coverage in Jigawa State remains below the national target."));
  const c = cleanBody("## Background\n\nReal paragraph about immunisation coverage in Nigeria that is long enough to count.\n\n## Empty part\n\n_Not in the proposal yet. Write it._\n\nA few supervisory notes before you take this forward:\n\n- Replace the objectives.\n- Check S3.");
  assert.match(c.body, /Real paragraph/);
  assert.doesNotMatch(c.body, /Empty part|supervisory|Replace the objectives/);
  const md = readFileSync(new URL("./fixtures/simrah-export.md", import.meta.url), "utf8");
  const secs = md.split(/\n(?=# )/).slice(1).filter((p) => !/^# References/.test(p)).map((p, i) => { const m = /^# (.+)\n?([\s\S]*)$/.exec(p); return { id: i, title: m[1], body: m[2], author: "simrah" }; });
  const r = cleanPaper(secs, { project: { title: "Effect of community mobilization on immunization uptake in Jigawa State" } });
  const out = r.sections.map((s) => s.body).join("\n");
  assert.doesNotMatch(out, /Not in the proposal yet|supervisory notes|S20 is not usable|Your Chapter One is currently|You have chosen a genuinely/);
  assert.equal(r.sections.filter((s) => /^Background to the Study/.test(s.title)).length, 0, "the '(from Simrah)' copies are gone");
  assert.ok(r.report.notes >= 5 && r.report.placeholders === 2 && r.report.empty >= 5);
  assert.match(describeReport(r.report), /Removed/);
  // order: chapters 1..5 and references sort correctly
  const { sortSections } = await import("../public/js/research/cleanPaper.js");
  const sorted = sortSections([{ title: "Chapter Five: Conclusion" }, { title: "References" }, { title: "Chapter Two: Literature" }, { title: "Chapter One: Introduction" }, { title: "Abstract" }, { title: "Methodology" }]).map((s) => s.title);
  assert.deepEqual(sorted, ["Abstract", "Chapter One: Introduction", "Chapter Two: Literature", "Methodology", "Chapter Five: Conclusion", "References"]);
  // references: duplicates dropped
  const { cleanReferences } = await import("../public/js/research/cleanPaper.js");
  const refs = cleanReferences([{ title: "Community engagement for vaccination", data: { year: 2022, authors: ["Jain A"] } }, { title: "Community engagement for vaccination", data: { year: 2022, authors: ["Jain A"] } }]);
  assert.equal(refs.keep.length, 1); assert.equal(refs.dupes.length, 1);
  // exports run through it
  const { buildExport } = await import("../public/js/research/export.js");
  const e = buildExport({ project: { title: "T" }, items: [{ kind: "section", title: "Conclusion", body: "Final real words of the conclusion for the paper.", author: "learner" }, { kind: "section", title: "Introduction", body: "_Not in the proposal yet. x_\n\nOpening real words of the introduction.", author: "simrah" }] });
  assert.ok(e.md.indexOf("Introduction") < e.md.indexOf("Conclusion"));
  assert.doesNotMatch(e.md, /Not in the proposal/);
  assert.doesNotMatch(read("src/researchProposal.js"), /_Not in the proposal yet\./);
});

test("PowerPoint and poster builders", async () => {
  const { parseSlides, buildPptx } = await import("../public/js/research/pptx.js");
  const slides = parseSlides("**Slide 1: Title**\n- Hello\n\n**Slide 2: Why**\n- One\n- Two\nVisual: a chart\nSpeaker notes: Say this.");
  assert.equal(slides.length, 2); assert.equal(slides[1].bullets.length, 2); assert.equal(slides[1].notes, "Say this.");
  const blob = buildPptx({ title: "T", slides });
  const buf = Buffer.from(await blob.arrayBuffer());
  assert.equal(buf.readUInt32LE(0), 0x04034b50, "zip header");
  const text = buf.toString("latin1");
  for (const name of ["[Content_Types].xml", "ppt/presentation.xml", "ppt/slides/slide2.xml", "ppt/slideMasters/slideMaster1.xml"]) assert.ok(text.includes(name), name);
  const { parsePoster } = await import("../public/js/research/poster.js");
  assert.equal(parsePoster("## Aim\nTo test.\n## Method\n- one\n- two").length, 2);
  const bar = read("public/js/research/exportBar.js");
  assert.match(bar, /kind === "slides"/); assert.match(bar, /kind === "poster"/); assert.match(bar, /Send to mail/);
  for (const f of ["researchTools.js", "researchGaps.js", "researchProject.js"]) assert.match(read(`public/js/views/${f}`), /exportBar/, f);
});

test("send to mail only goes to the account's own address", async () => {
  const { registerExportMail } = await import("../src/routes/exportMail.js");
  const routes = {};
  const router = { get: (p, f) => (routes["GET " + p] = f), post: (p, f) => (routes["POST " + p] = f) };
  registerExportMail(router, { requireUser: (ctx) => { if (!ctx.user) throw new Error("auth"); return ctx.user; } });
  assert.ok(routes["POST /api/export/mail"] && routes["GET /api/export/mail"]);
  const src = read("src/routes/exportMail.js");
  assert.match(src, /to: user\.email/);
  assert.doesNotMatch(src, /to: b\./);
});

test("an administrator can extend one person's daily AI questions, and set them for a plan", async () => {
  const { planOf, getPlans, assertCanAsk } = await import("../src/plans.js");
  const { saveAccess, readAccess } = await import("../src/access.js");
  const { putSetting } = await import("../src/settings.js");
  putSetting("billing", { enabled: true });
  db.run("INSERT INTO users (id,email,name,password_hash,role,created_at,plan) VALUES ('u_b','b@x.ng','B','x','learner','2026-01-01T00:00:00Z','free')");
  const base = planOf(db.get("SELECT * FROM users WHERE id='u_b'")).allow.assistantDay;
  saveAccess("u_b", { bonus: { assistantDay: 20, chatDay: 10, days: 7 } });
  const u = db.get("SELECT * FROM users WHERE id='u_b'");
  assert.equal(planOf(u).allow.assistantDay, base + 20);
  assert.ok(readAccess(u).bonus.until);
  saveAccess("u_b", { bonus: { assistantDay: 20, days: 0 } });
  assert.equal(readAccess(db.get("SELECT * FROM users WHERE id='u_b'")).bonus.until, "");
  saveAccess("u_b", { bonus: null });
  assert.equal(planOf(db.get("SELECT * FROM users WHERE id='u_b'")).allow.assistantDay, base);
  assert.doesNotThrow(() => assertCanAsk(db.get("SELECT * FROM users WHERE id='u_b'")));
  const { savePlans } = await import("../src/plans.js");
  savePlans({ free: { allow: { assistantDay: 12, chatDay: 33 } } });
  assert.equal(getPlans().free.allow.assistantDay, 12);
  assert.equal(getPlans().free.allow.chatDay, 33);
  assert.match(read("src/routes/live.js"), /\/api\/admin\/live\/plan-ai/);
  assert.match(read("public/js/views/adminLive.js"), /Daily AI calls per plan/);
  putSetting("billing", { enabled: false });
});

test("Skill Hub: database search, live sources, saved list", async () => {
  const { searchCatalog } = await import("../src/routes/skillHub.js");
  const { SKILLS, SKILL_CATEGORIES } = await import("../src/skillHub/catalog.js");
  assert.ok(SKILLS.length >= 50);
  assert.equal(new Set(SKILLS.map((s) => s.id)).size, SKILLS.length, "ids are unique");
  const cats = new Set(SKILL_CATEGORIES.map((c) => c[0]));
  for (const s of SKILLS) { assert.ok(cats.has(s.cat), s.id); assert.match(s.url, /^https:\/\//, s.id); }
  assert.ok(searchCatalog({ q: "python" }).some((s) => s.id === "freecodecamp" || s.id === "learnpython"));
  assert.ok(searchCatalog({ ng: true }).every((s) => s.ng));
  assert.equal(searchCatalog({ q: "zzzzqqq" }).length, 0);
  const src = read("src/routes/skillHub.js");
  for (const host of ["ec.europa.eu/esco/api", "api.coursera.org", "wikiversity.org/w/api.php"]) assert.ok(src.includes(host), host);
  assert.ok(db.get("SELECT name FROM sqlite_master WHERE name='skill_saves'"));
  const { FEATURES } = await import("../src/control.js");
  assert.ok(FEATURES.skillHub);
});

test("My Path is retired; students get Grow; old links redirect", async () => {
  const main = read("public/js/main.js");
  assert.match(main, /\["\/career", async \(\) => \(\{ query \}\) => go\(/);
  for (const r of ["/toolkit", "/cgpa", "/jobs", "/ai-proof", "/ai-skills", "/certs", "/goal", "/brief", "/skill-hub"]) assert.ok(main.includes(`["${r}"`), r);
  const dock = read("public/js/dock.js");
  assert.match(dock, /const first = growHome/);
  assert.match(dock, /PATH_NAME = "Home"/);
  const grow = read("public/js/views/grow.js");
  for (const k of ["const PRO", "const UNI", "const SCHOOL"]) assert.ok(grow.includes(k), k);
  assert.doesNotMatch(grow, /"My Path"/);
  assert.match(read("public/js/simrahFeatures.js"), /id: "skillHub"/);
});
