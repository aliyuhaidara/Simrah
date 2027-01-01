// 3.16 transformation foundation: agent registry, shared tools, runtime, document intelligence, library, conversations, orchestrator.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "simrah-v316-foundation-"));
Object.assign(process.env, { DATA_DIR: dataDir, PORT: "0", HOST: "127.0.0.1" });

const { openDatabase, closeDatabase, db } = await import("../src/db.js");
const registry = await import("../src/agents/registry.js");
const tools = await import("../src/agents/tools.js");
const { runAgent, createRun } = await import("../src/agents/runtime.js");
const { planRequest, fallbackPlan, orchestrate } = await import("../src/agents/orchestrator.js");
const { createProject, getProject, readFile } = await import("../src/projects.js");
const { writeZip } = await import("../src/zip.js");
const { readZip } = await import("../src/extract/zip.js");
const { writeTarball } = await import("../src/tarball.js");
const extraction = await import("../src/extract/index.js");
const { extractXlsx } = await import("../src/extract/xlsx.js");
const library = await import("../src/projectLibrary.js");
const convs = await import("../src/projectConversations.js");

before(() => { openDatabase(); });
after(() => { closeDatabase(); try { rmSync(dataDir, { recursive: true, force: true }); } catch { /* windows temp lock */ } });

const admin = { id: "u_v316_admin", role: "admin", name: "Admin", email: "admin@example.com", profile: "{}" };
const alice = { id: "u_v316_alice", role: "user", name: "Alice", email: "alice@example.com", profile: "{}" };
const bob = { id: "u_v316_bob", role: "user", name: "Bob", email: "bob@example.com", profile: "{}" };

/* ---------- agent registry ---------- */
test("agent registry: defaults include the existing Research Agent, draft/publish, versioning, rollback and validation", () => {
  registry.ensurePublished();
  const list = registry.listAgents();
  for (const id of ["general", "coding", "research", "data", "document", "creative"]) assert.ok(list.some((a) => a.id === id), id);
  const research = registry.getAgent("research");
  assert.equal(research.mode, "research"); assert.equal(research.existing, "researchChat"); assert.ok(research.tools.includes("research"));
  // validation rejects bad ids/tool groups and clamps limits
  assert.throws(() => registry.normalizeAgent({ id: "BAD ID", name: "x" }), /Agent id/);
  assert.throws(() => registry.normalizeAgent({ id: "ok_name", name: "x", tools: ["evil"] }), /Unknown tool permission/);
  const norm = registry.normalizeAgent({ id: "custom_agent", name: "Custom", tools: ["builtin"], limits: { maxRounds: 99, maxTokens: 1, timeoutMs: 1 } });
  assert.equal(norm.limits.maxRounds, 12); assert.equal(norm.limits.maxTokens, 256); assert.equal(norm.limits.timeoutMs, 5000);
  // draft does not affect published until publish
  registry.saveDraft({ agents: [{ id: "custom_agent", name: "Custom", description: "Does custom work", instructions: "Custom instructions", tools: ["builtin"], capabilities: ["custom"], priority: 20 }] }, "admin@example.com");
  assert.ok(registry.getDraft().dirty);
  assert.ok(!registry.listAgents().some((a) => a.id === "custom_agent"));
  const published = registry.publishDraft("admin@example.com", "add custom");
  assert.ok(published.version >= 2);
  assert.ok(registry.getAgent("custom_agent"));
  assert.ok(!registry.getDraft().dirty);
  // disabling built-in agent removes it from available, without deleting config
  registry.saveDraft({ agents: [{ id: "creative", enabled: false }] }, "admin@example.com");
  registry.publishDraft("admin@example.com", "disable creative");
  const avail = registry.availableAgents(admin, {});
  assert.ok(!avail.some((a) => a.id === "creative")); assert.ok(registry.listAgents().some((a) => a.id === "creative" && a.enabled === false));
  // rollback to the first published version restores defaults
  const history = registry.configHistory(50);
  const first = history[history.length - 1].version;
  const rolled = registry.rollbackConfig(first, "admin@example.com");
  assert.ok(rolled.version > published.version);
  assert.ok(!registry.getAgent("custom_agent"));
  assert.equal(registry.getAgent("creative").enabled, true);
  // availableAgents never exposes unavailable manual choices to ordinary users without features
  assert.ok(registry.availableAgents(alice, {}).every((a) => a.id !== "research"));
});

/* ---------- shared tool registry ---------- */
test("shared tool registry: deferred discovery, schemas loaded on demand, permissions and real tool execution", async () => {
  const general = registry.getAgent("general");
  const all = tools.listTools({ project: true, simcode: true });
  assert.ok(all.length > 15);
  const found = tools.searchTools("calculator", { agent: general, limit: 3 });
  assert.ok(found.length >= 1 && found[0].id === "calc");
  assert.ok(found[0].description && !("schema" in found[0]), "compact descriptors carry no full schema");
  const schemas = tools.loadToolSchemas(["calc"], { agent: general });
  assert.equal(schemas.length, 1); assert.equal(schemas[0].schema.required[0], "task");
  // permission enforcement: general may use builtins, not project/research unless declared
  const projectTool = all.find((t) => t.id === "project");
  assert.ok(tools.toolAllowed(general, projectTool));
  const noProject = { ...general, tools: ["builtin"] };
  assert.ok(!tools.toolAllowed(noProject, projectTool));
  const researchOnly = { ...general, tools: ["research"] };
  const calcDesc = all.find((t) => t.id === "calc");
  assert.ok(!tools.toolAllowed(researchOnly, calcDesc));
  // deny set (workspace restrictions) blocks execution and discovery
  const deny = { tools: new Set(["calc"]), templates: new Set() };
  assert.equal((await tools.executeTool("calc", { task: "(12+8)*3" }, { deny })).ok, false);
  assert.ok(!tools.searchTools("calc", { agent: general, deny }).some((t) => t.id === "calc"));
  // real execution through existing builtin handler
  const r = await tools.executeTool("calc", { task: "(12+8)*3" }, { toolCtx: { now: new Date() } });
  assert.equal(r.ok, true); assert.match(r.text, /60/);
  // research tools are listed as existing-research and delegate to the Research Agent, not a duplicate handler
  const rt = all.find((t) => t.id === "search_papers");
  assert.equal(rt.source, "existing-research");
  assert.equal((await tools.executeTool("search_papers", {}, {})).ok, false);
  // skills come from the existing plugin/catalogue system
  assert.ok(Array.isArray(tools.listSkills()));
});

/* ---------- unified runtime ---------- */
test("unified agent runtime runs a model-directed tool loop, records the run and enforces permissions", async () => {
  const agent = { ...registry.getAgent("general"), tools: ["builtin"], limits: { maxRounds: 2, maxTokens: 1000, timeoutMs: 10000 } };
  const calls = [];
  const ai = {
    async text(o) {
      calls.push(o);
      if (!o.messages.some((m) => m.role === "user" && m.content.startsWith("TOOL RESULTS"))) return { text: '{"tool":"calc","args":{"task":"(12+8)*3"}}' };
      return { text: "The total is 60." };
    },
  };
  const run = createRun({ user: admin, agentId: agent.id, mode: "manual", plan: { agents: [agent.id] } });
  const out = await runAgent({ agent, user: admin, message: "What is (12+8)*3?", ai, run });
  assert.equal(out.status, "completed"); assert.deepEqual(out.toolsUsed, ["calc"]); assert.match(out.text, /60/);
  assert.ok(calls[1].messages.some((m) => m.content.includes("TOOL RESULTS") && m.content.includes("60")));
  const row = db.get("SELECT * FROM agent_runs WHERE id=?", run.id);
  assert.ok(row);
  // a denied/unauthorised tool call never executes
  const restricted = { ...registry.getAgent("general"), tools: ["research"] };
  let projectCalled = 0;
  const badAi = { async text() { return { text: '{"tool":"project","args":{"action":"list"}}' }; } };
  const out2 = await runAgent({ agent: restricted, user: admin, message: "list files", ai: badAi, tools: { project: async () => { projectCalled++; return { ok: true }; } } });
  assert.equal(projectCalled, 0);
  assert.equal(out2.toolsUsed.length, 0);
});

/* ---------- shared document intelligence ---------- */
function xlsxFixture() {
  const workbook = `<?xml version="1.0"?><workbook xmlns:r="urn:r"><sheets><sheet name="Sales" sheetId="1" r:id="rId1"/><sheet name="Hidden" sheetId="2" state="hidden" r:id="rId2"/></sheets></workbook>`;
  const rels = `<?xml version="1.0"?><Relationships><Relationship Id="rId1" Type="sheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="sheet" Target="worksheets/sheet2.xml"/></Relationships>`;
  const strings = `<sst><si><t>Name</t></si><si><t>Total</t></si></sst>`;
  const sheet1 = `<worksheet><sheetData>
    <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t>Amount</t></is></c></row>
    <row r="2"><c r="A2" t="inlineStr"><is><t>Rice</t></is></c><c r="B2"><v>100</v></c></row>
    <row r="3" hidden="1"><c r="A3" t="inlineStr"><is><t>Beans</t></is></c><c r="B3"><f>B2*2</f><v>200</v></c></row>
    <row r="4"><c r="A4" t="inlineStr"><is><t>Merged note</t></is></c></row>
  </sheetData><mergeCells count="1"><mergeCell ref="A4:B4"/></mergeCells></worksheet>`;
  const sheet2 = `<worksheet><sheetData><row r="1"><c r="A1"><v>42</v></c></row></sheetData></worksheet>`;
  return writeZip([
    { path: "[Content_Types].xml", data: "<Types/>" },
    { path: "xl/workbook.xml", data: workbook },
    { path: "xl/_rels/workbook.xml.rels", data: rels },
    { path: "xl/sharedStrings.xml", data: strings },
    { path: "xl/worksheets/sheet1.xml", data: sheet1 },
    { path: "xl/worksheets/sheet2.xml", data: sheet2 },
  ]);
}

test("document intelligence: multi-sheet XLSX with formulas, cached values, merged cells, hidden sheets; CSV/HTML; honest limits", async () => {
  const buf = xlsxFixture();
  const x = extractXlsx(buf);
  assert.equal(x.sheets.length, 2);
  const sales = x.sheets.find((s) => s.name === "Sales"), hidden = x.sheets.find((s) => s.name === "Hidden");
  assert.equal(sales.hidden, false); assert.equal(hidden.hidden, true);
  assert.equal(sales.formulaCount, 1); assert.equal(sales.cachedCount, 1); assert.deepEqual(sales.mergedCells, ["A4:B4"]);
  assert.equal(sales.rows, 4); assert.equal(sales.columns, 2);
  const b3 = sales.cells.find((c) => c.ref === "B3");
  assert.equal(b3.formula, "B2*2"); assert.equal(b3.cached, "200"); assert.equal(b3.value, 200);
  const a1 = sales.cells.find((c) => c.ref === "A1"); assert.equal(a1.display, "Name");
  assert.ok(sales.hiddenRows.includes(3));
  const text = extraction.blocksToText(x.blocks);
  assert.match(text, /Sales/); assert.match(text, /Hidden \(hidden\)/); assert.match(text, /Merged cells: A4:B4/); assert.match(text, /B3=200 \(formula =B2\*2\)/);
  assert.equal(x.completeness.sheets, 2);
  // structured entry point detects/extracts CSV and HTML, reports unsupported and image needs_ai honestly
  const csv = await extraction.extractStructured("data.csv", Buffer.from("name,amount\nRice,100\nBeans,200\n"));
  assert.equal(csv.status, "extracted"); assert.equal(csv.kind, "csv"); assert.match(csv.text, /Rice/); assert.equal(csv.sheets[0].rows, 3);
  const html = await extraction.extractStructured("page.html", Buffer.from("<html><head><title>Report</title></head><body><h1>Summary</h1><p>Total 10</p><table><tr><td>A</td><td>B</td></tr></table></body></html>"));
  assert.equal(html.status, "extracted"); assert.match(html.text, /Summary/); assert.match(html.text, /Total 10/);
  const unknown = await extraction.extractStructured("file.xyz", Buffer.from("abc"));
  assert.equal(unknown.status, "unsupported"); assert.equal(unknown.completeness.complete, false);
  const img = await extraction.extractStructured("scan.png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  assert.equal(img.status, "needs_ai"); assert.match(img.completeness.reason, /OCR/);
  // chunking preserves every block in order and reports no silent loss
  const blocks = Array.from({ length: 40 }, (_, i) => ({ kind: "p", text: `Paragraph ${i} ${"x".repeat(200)}` }));
  const chunks = extraction.chunkBlocks(blocks, 1000);
  assert.ok(chunks.length > 5);
  assert.equal(chunks.join("\n").replace(/\n/g, "").length >= blocks.map((b) => b.text).join("").length, true);
  const all = chunks.join("\n");
  for (const i of [0, 39]) assert.ok(all.includes(`Paragraph ${i}`));
});

/* ---------- project conversations + library ---------- */
test("project conversations: one-to-many, independent histories, agent validation, legacy migration and ownership", () => {
  const p = createProject(alice, { name: "Conversations project", instructions: "Be concise", defaultAgent: "general" });
  assert.equal(p.instructions, "Be concise"); assert.equal(p.defaultAgent, "general");
  let cs = convs.listConversations(alice, p.id);
  assert.equal(cs.length, 1); assert.equal(cs[0].title, "Main chat");
  const mainId = cs[0].id;
  const second = convs.createConversation(alice, p.id, { title: "Second chat", agentId: "auto" });
  assert.notEqual(second.id, mainId);
  convs.appendMessage(alice, p.id, mainId, { role: "user", content: "Hello in main", title: "Main topic" });
  convs.appendMessage(alice, p.id, second.id, { role: "user", content: "Hello in second" });
  convs.appendMessage(alice, p.id, second.id, { role: "assistant", content: "Reply here", agentId: "general", meta: { runId: "r1" } });
  const m1 = convs.listMessages(alice, p.id, mainId).messages, m2 = convs.listMessages(alice, p.id, second.id).messages;
  assert.equal(m1.length, 1); assert.equal(m2.length, 2); assert.equal(m2[1].role, "assistant"); assert.equal(m2[1].meta.runId, "r1");
  assert.equal(convs.getConversation(alice, p.id, mainId).title, "Main topic");
  const upd = convs.updateConversation(alice, p.id, second.id, { title: "Renamed", agentId: "coding" });
  assert.equal(upd.title, "Renamed"); assert.equal(upd.agentId, "coding");
  assert.throws(() => convs.updateConversation(alice, p.id, second.id, { agentId: "missing-agent" }), /not available/);
  // ownership isolation
  assert.throws(() => convs.listConversations(bob, p.id), /Project not found/);
  assert.throws(() => convs.listMessages(bob, p.id, mainId), /Project not found/);
  assert.throws(() => convs.appendMessage(bob, p.id, mainId, { role: "user", content: "x" }), /Project not found/);
  // deleting a conversation removes its messages only
  convs.deleteConversation(alice, p.id, second.id);
  assert.equal(convs.listConversations(alice, p.id).length, 1);
  assert.throws(() => convs.listMessages(alice, p.id, second.id), /Conversation not found/);
  // legacy project with a conversation id but no conversation row is migrated safely
  const legacy = createProject(alice, { name: "Legacy" });
  db.run("DELETE FROM project_conversations WHERE project_id=?", legacy.id);
  db.run("UPDATE projects SET conversation_id=? WHERE id=?", "legacy_conv_1", legacy.id);
  const migrated = convs.ensureConversation(alice, legacy.id, null);
  assert.equal(migrated.projectId, legacy.id);
  assert.ok(differsFromLegacyId(migrated.id));
  function differsFromLegacyId(id) { return typeof id === "string" && id.startsWith("pcn_"); }
});

test("Project Library: uploads, versions, restore, search, folders, copy/move/rename, safe import/export and generated deliverables", () => {
  const p = createProject(alice, { name: "Library project" });
  const up = library.putFile(alice, p.id, { folder: null, name: "report.md", data: Buffer.from("Quarterly revenue is up 12%") });
  assert.equal(up.folder, "Uploaded Files"); assert.equal(up.category, "uploads"); assert.equal(up.version, 1); assert.equal(up.extraction.status, "extracted");
  assert.equal(library.previewItem(alice, p.id, up.id).preview, "text");
  // replacing the same path creates a version and keeps the old one restorable
  const v2 = library.putFile(alice, p.id, { folder: "Uploaded Files", name: "report.md", data: Buffer.from("Quarterly revenue is up 20%") });
  assert.equal(v2.id, up.id); assert.equal(v2.version, 2);
  assert.equal(library.listItemVersions(alice, p.id, up.id).length, 2);
  const restored = library.restoreItemVersion(alice, p.id, up.id, 1);
  assert.equal(restored.version, 3);
  assert.match(library.previewItem(alice, p.id, up.id).text, /12%/);
  assert.match(library.readItemRaw(alice, p.id, up.id).data.toString(), /12%/);
  // search and folders
  assert.ok(library.listItems(alice, p.id, { q: "revenue" }).items.some((i) => i.id === up.id));
  assert.equal(library.listItems(alice, p.id, { q: "nothingmatches" }).items.length, 0);
  library.createFolder(alice, p.id, "Uploaded Files/2027");
  assert.ok(library.listFolders(alice, p.id).folders.includes("Uploaded Files/2027"));
  const moved = library.moveItem(alice, p.id, up.id, "Uploaded Files/2027");
  assert.equal(moved.folder, "Uploaded Files/2027");
  const copied = library.copyItem(alice, p.id, up.id, { folder: "Working Documents" });
  assert.equal(copied.folder, "Working Documents"); assert.equal(copied.version, 1); assert.notEqual(copied.id, up.id);
  const renamed = library.renameItem(alice, p.id, copied.id, "draft.md");
  assert.equal(renamed.name, "draft.md");
  assert.equal(library.listItems(alice, p.id, { folder: "Working Documents" }).items.length, 1);
  // export verified ZIP with folder paths
  const exp = library.exportArchive(alice, p.id, {});
  const z = readZip(exp.buffer);
  assert.ok(z.names.includes("Uploaded Files/2027/report.md"));
  assert.ok(z.names.includes("Working Documents/draft.md"));
  // safe ZIP import skips secrets/junk, rejects traversal, supports TAR.GZ
  const zip = writeZip([{ path: "notes/plan.txt", data: "plan text" }, { path: ".env", data: "SECRET=1" }, { path: "node_modules/x.js", data: "junk" }, { path: "sheet.csv", data: "a,b\n1,2" }]);
  const imp = library.importArchive(alice, p.id, { data: zip, filename: "bundle.zip", folder: "Archives" });
  assert.equal(imp.imported, 2); assert.ok(imp.skipped.length >= 2);
  assert.ok(library.listItems(alice, p.id, { folder: "Archives/notes" }).items.some((i) => i.name === "plan.txt"));
  assert.ok(!db.all("SELECT name FROM project_library_items WHERE project_id=?", p.id).some((r) => r.name === ".env"));
  const evil = writeZip([{ path: "../evil.txt", data: "x" }]);
  assert.throws(() => library.importArchive(alice, p.id, { data: evil, filename: "evil.zip", folder: "Archives" }), /unsafe path/);
  const tar = writeTarball([{ path: "docs/readme.md", data: "# From tar" }]);
  const timp = library.importArchive(alice, p.id, { data: tar, filename: "bundle.tar.gz", folder: "Archives" });
  assert.equal(timp.imported, 1);
  assert.match(library.previewItem(alice, p.id, library.listItems(alice, p.id, { folder: "Archives/docs" }).items[0].id).text, /From tar/);
  // generated artifacts saved with provenance
  const gen = library.storeGenerated(alice, p.id, [{ kind: "doc", title: "Weekly report", markdown: "# Weekly report\nAll good" }], { conversationId: "c1", agentId: "document" });
  assert.equal(gen.length, 1); assert.equal(gen[0].folder, "Generated Files"); assert.equal(gen[0].source, "generated"); assert.equal(gen[0].agentId, "document");
  // spreadsheet uploaded through library records sheets/hidden/formulas metadata
  const xl = library.putFile(alice, p.id, { folder: "Uploaded Files", name: "sales.xlsx", data: xlsxFixture() });
  assert.equal(xl.extraction.status, "extracted"); assert.equal(xl.extraction.sheets.length, 2); assert.ok(xl.extraction.sheets.some((s) => s.hidden));
  assert.match(library.previewItem(alice, p.id, xl.id).text, /Merged note/);
  // delete removes item and versions
  library.deleteItem(alice, p.id, copied.id);
  assert.throws(() => library.getItem(alice, p.id, copied.id), /not found/);
  // ownership: another user cannot read, write, list or export
  assert.throws(() => library.listItems(bob, p.id), /Project not found/);
  assert.throws(() => library.putFile(bob, p.id, { name: "x.txt", data: Buffer.from("x") }), /Project not found/);
  assert.throws(() => library.previewItem(bob, p.id, up.id), /Project not found/);
  assert.throws(() => library.exportArchive(bob, p.id, {}), /Project not found/);
  // relevant retrieval is bounded and never returns unrelated files
  const ctx = library.libraryContext(alice, p.id, "quarterly revenue", { maxBytes: 500, maxItems: 2 });
  assert.ok(ctx.items.length >= 1); assert.ok(ctx.text.length <= 1000); assert.match(ctx.text, /report\.md/);
});

/* ---------- central orchestrator ---------- */
test("orchestrator: model-directed auto routing, manual selection, fallback, collaboration, persistence and truthful completion", async () => {
  const p = createProject(admin, { name: "Orchestrator project", instructions: "Use British spelling." });
  const [conv] = convs.listConversations(admin, p.id);
  // 1. manual selection is respected and routes to the existing Research Agent
  let researchCalls = 0, workCalls = 0;
  const researchChat = async (opts) => { researchCalls++; assert.match(opts.extra, /Research Agent instructions|Plan the research/); return { text: "Findings with a real citation [S1].", sources: [{ title: "Official report", uri: "https://example.gov/x" }], actions: [{ summary: "Searched literature" }], exports: [], links: [] }; };
  const planAi = { async json() { return { agents: ["general"], reason: "should not be used for manual" }; }, async text() { return { text: "unused" }; } };
  const runWork = async () => { workCalls++; return { reply: "work called", tasks: [], files: [], stats: {} }; };
  const manual = await orchestrate({ user: admin, projectId: p.id, conversationId: conv.id, message: "Find research papers on regulation", manualAgent: "research", deps: { planAi, ai: planAi, researchChat, runWork } });
  assert.equal(manual.mode, "manual"); assert.deepEqual(manual.agents, ["research"]);
  assert.equal(researchCalls, 1); assert.equal(workCalls, 0);
  assert.match(manual.reply, /Findings/);
  // research material stored in Project Library and messages persisted
  const researchItems = library.listItems(admin, p.id, { folder: "Research Materials" }).items;
  assert.ok(researchItems.length >= 1); assert.match(researchItems[0].name, /Research note/);
  assert.equal(manual.userMessage.role, "user"); assert.equal(manual.assistantMessage.role, "assistant");
  // invalid manual agent is refused, not silently replaced
  await assert.rejects(() => orchestrate({ user: admin, projectId: p.id, conversationId: conv.id, message: "x", manualAgent: "does-not-exist", deps: { planAi, ai: planAi, researchChat, runWork } }), /not available|registered/i);
  // 2. automatic model routing with collaboration: Research + Document
  const calls = [];
  const collab = await orchestrate({
    user: admin, projectId: p.id, conversationId: conv.id, message: "Compare research and write a report",
    deps: {
      planAi: { async json(o) { assert.ok(o.system.includes("You route requests")); return { agents: ["research", "document"], reason: "evidence then report" }; }, async text() { return { text: "" }; } },
      ai: { async text() { return { text: "" }; }, async json() { return {}; } },
      researchChat: async (o) => { calls.push(["research", o.message]); return { text: "Evidence found.", sources: [{ title: "Source A", uri: "https://a.example" }], actions: [], exports: [] }; },
      runWork: async (o) => { calls.push(["work", o.deps.manner]); return { reply: "Report written.", tasks: [{ id: "t1", label: "Write report", state: "completed", summary: "Report written", output: "Report written.", via: "ai" }], files: [{ kind: "doc", title: "Regulation report", markdown: "# Regulation report\nContent" }], stats: { tasks: 1, aiCalls: 1, ai: 1, tool: 0, plugin: 0, free: 0, saved: 0 } }; },
    },
  });
  assert.equal(collab.mode, "auto"); assert.deepEqual(collab.agents, ["research", "document"]);
  assert.equal(calls[0][0], "research"); assert.equal(calls[1][0], "work");
  assert.match(calls[1][1], /Evidence found/); assert.match(calls[1][1], /British spelling/);
  assert.match(collab.reply, /Report written/);
  const gen = library.listItems(admin, p.id, { folder: "Generated Files" }).items;
  assert.ok(gen.some((i) => i.name === "Regulation report.md")); assert.ok(collab.artifacts.some((a) => a.name === "Regulation report.md"));
  // tasks persisted and linked to the conversation
  const tasks = db.all("SELECT * FROM project_tasks WHERE project_id=? AND conversation_id=?", p.id, conv.id);
  assert.ok(tasks.some((t) => t.label === "Write report" && t.state === "completed"));
  assert.ok(db.all("SELECT * FROM agent_runs WHERE project_id=?", p.id).length >= 2);
  // 3. fallback routing when the model returns unusable agents; project file tool loop works end to end
  const plan = await planRequest({ user: admin, message: "Fix the php bug in index.php", project: getProject(admin, p.id), ai: { async json() { return { agents: ["nope"] }; } }, aiEnabled: true });
  assert.equal(plan.source, "fallback"); assert.deepEqual(plan.agents, ["coding"]);
  assert.deepEqual(fallbackPlan("analyse this spreadsheet", registry.listAgents()).agents, ["data"]);
  const p2 = createProject(admin, { name: "Code project" });
  (await import("../src/projects.js")).commitChanges(admin, p2.id, [{ type: "write", path: "index.php", data: "<?php echo 'hello';" }], { label: "init", action: "import" });
  const [c2] = convs.listConversations(admin, p2.id);
  const toolCalls = [];
  const ai = {
    async json() { return { agents: ["coding"], reason: "code edit" }; },
    async text(o) {
      toolCalls.push(o);
      const hasResults = o.messages.some((m) => m.role === "user" && m.content.startsWith("TOOL RESULTS"));
      if (!hasResults) return { text: '{"tool":"project","args":{"action":"edit","file":"index.php","old":"hello","new":"hello transformation"}}' };
      return { text: "Updated index.php in version 2." };
    },
  };
  const res = await orchestrate({ user: admin, projectId: p2.id, conversationId: c2.id, message: "Fix index.php greeting", deps: { ai, planAi: ai } });
  assert.deepEqual(res.agents, ["coding"]); assert.equal(res.status, "completed");
  assert.equal(getProject(admin, p2.id).version, 2);
  assert.equal(readFile(admin, p2.id, "index.php").text, "<?php echo 'hello transformation';");
  assert.ok(toolCalls.length >= 2);
  assert.ok(convs.listMessages(admin, p2.id, c2.id).messages.some((m) => m.role === "assistant" && /Updated index\.php/.test(m.content)));
});
