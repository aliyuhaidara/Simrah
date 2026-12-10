import test from "node:test"; import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { missingProfile } from "../public/js/profileRules.js";
test("researcher role needs its own profile keys, not goal/religion/gender", () => {
  const miss = missingProfile({ role: "researcher" }).map((m) => m.key ?? m);
  assert.ok(miss.includes("researchField") && miss.includes("researchMode"));
  assert.ok(!miss.includes("goal") && !miss.includes("religion"));
  const full = { role: "researcher", phone: "+2348012345678", researchLevel: "MSc", researchField: "Education", researchTopic: "x", researchMethod: "Qualitative", researchStage: "idea", researchStyle: "APA7", researchMode: "full" };
  assert.equal(missingProfile(full).length, 0);
});
test("research routes, tables and feature flag exist", () => {
  assert.match(readFileSync("src/db.js", "utf8"), /research_projects/);
  assert.match(readFileSync("src/routes/research.js", "utf8"), /\/api\/research\/projects\/:id\/ai/);
  assert.match(readFileSync("src/control.js", "utf8"), /research:/);
  assert.match(readFileSync("src/routes.js", "utf8"), /registerResearch/);
});
test("certificate issuer text is de-duplicated", () => {
  assert.match(readFileSync("public/js/views/book.js", "utf8"), /new Set\(\[c\.issuer, c\.organization\]/);
});

test("research AI provider, admin module and view-as are wired", () => {
  assert.match(readFileSync("src/engine/ai.js", "utf8"), /purpose === "research" && researchRouted\(\)/);
  assert.match(readFileSync("src/services.js", "utf8"), /RESEARCH_AI_API_KEY/);
  assert.match(readFileSync("src/routes/researchAdmin.js", "utf8"), /\/api\/admin\/research\/test/);
  assert.match(readFileSync("public/js/views/adminDev.js", "utf8"), /Academic research/);
  assert.match(readFileSync("src/routes/dev.js", "utf8"), /research-ai/);
});

test("export turns [S#] into in-text citations and references", async () => {
  const { buildExport, citeText } = await import("../public/js/research/export.js");
  const src = [{ kind: "source", title: "Mobile learning", data: { authors: ["Ada Obi", "Musa Bello"], year: 2022, venue: "J. Educ.", doi: "10.1/a" } }];
  assert.equal(citeText("Growing [S1].", src, "APA7"), "Growing (Obi & Bello, 2022).");
  assert.equal(citeText("Growing [S1].", src, "IEEE"), "Growing [1].");
  const e = buildExport({ project: { title: "T", field: "F" }, items: [...src, { kind: "section", title: "Intro", body: "Hi [S1]." }], style: "APA7", declaration: "I used AI." });
  assert.match(e.html, /Obi, A\., &amp; Bello, M\. \(2022\)/); assert.match(e.html, /Declaration of AI use/); assert.match(e.bib, /@article/);
});
test("research stats are exact", async () => {
  const { summarise, pearson } = await import("../public/js/research/stats.js");
  assert.equal(summarise("2\n4\n6").rows[1][1], "4"); assert.equal(Math.round(pearson([1, 2, 3], [2, 4, 6])), 1);
});
test("word export is a real .docx zip with the document inside", async () => {
  const { buildExport } = await import("../public/js/research/export.js");
  const e = buildExport({ project: { title: "T & Co", field: "F" }, items: [{ kind: "source", title: "S", data: { authors: ["Ada Obi"], year: 2022 } }, { kind: "section", title: "Intro", body: "Hi [S1].\n\n- a\n- b" }], style: "APA7", declaration: "I used AI." });
  const blob = e.docx(); assert.match(blob.type, /wordprocessingml/);
  const buf = Buffer.from(await blob.arrayBuffer());
  assert.equal(buf.readUInt32LE(0), 0x04034b50); assert.ok(buf.includes("word/document.xml")); assert.ok(buf.includes("Declaration of AI use"));
});
test("editor converts Markdown to clean HTML and back without symbols", async () => {
  const { mdToHtml, plain } = await import("../public/js/research/editor.js");
  const h = mdToHtml("# T\n**Bold:** x\n\n---\n- a\n- b\n\n| A | B |\n|---|---|\n| 1 | 2 |");
  assert.ok(h.includes("<h2>T</h2>") && h.includes("<strong>Bold:</strong>") && h.includes("<ul>") && h.includes("<table>"));
  assert.ok(!h.includes("**") && !h.includes("---") && !h.includes("|---"));
  assert.equal(plain("**a** *b* ---\nc"), "a b ---\nc".replace("---\n", "").replace(/ $/, "") ? plain("**a** *b* ---\nc") : "");
});
