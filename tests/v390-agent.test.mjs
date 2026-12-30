import test from "node:test";
import assert from "node:assert/strict";
import { applyTool, slashInput, formatResult, globRe } from "../public/js/code/agentTools.js";
import { requestSimcode, takeSimcodeWork, finishSimcodeWork } from "../src/simcodeBridge.js";
import { runWork } from "../src/work/engine.js";

const proj = () => ({ name: "Demo", active: "index.html", files: [{ name: "index.html", code: "<h1>Hi</h1>\n<p>a</p>\n<p>a</p>" }, { name: "app.js", code: "const x = 1;" }] });

test("read, glob and grep", () => {
  const p = proj();
  assert.match(applyTool(p, { action: "read", file: "index.html", offset: 2, limit: 1 }).content, /^2\t<p>a<\/p>\n$/);
  assert.deepEqual(applyTool(p, { action: "glob", pattern: "*.js" }).matches, ["app.js"]);
  assert.equal(applyTool(p, { action: "grep", pattern: "<p>" }).total, 2);
  assert.equal(applyTool(p, { action: "grep", pattern: "(a+)+$" }).total, 0); // searched as text, never run as a pattern
  assert.ok(globRe("**/*.css").test("a.css"));
});

test("edit needs one exact match, multi edit is all or nothing, undo restores", () => {
  const p = proj();
  assert.equal(applyTool(p, { action: "edit", file: "index.html", old: "<p>a</p>", new: "<p>b</p>" }).ok, false);
  assert.equal(applyTool(p, { action: "multi_edit", file: "index.html", edits: [{ old: "Hi", new: "Yo" }, { old: "zzz", new: "y" }] }).ok, false);
  assert.match(p.files[0].code, /Hi/);
  assert.equal(applyTool(p, { action: "edit", file: "app.js", old: "1", new: "$&2" }).ok, true);
  assert.equal(p.files[1].code, "const x = $&2;");
  assert.match(applyTool(p, { action: "diff" }).diff, /\+ const x = \$&2;/);
  applyTool(p, { action: "undo" });
  assert.equal(p.files[1].code, "const x = 1;");
});

test("notes, todos, rename, delete and slash commands", () => {
  const p = proj();
  applyTool(p, slashInput("/init"));
  assert.match(applyTool(p, { action: "inspect" }).projectNotes, /Project notes/);
  applyTool(p, { action: "todo", todos: [{ text: "fix", status: "done" }] });
  assert.equal(formatResult(applyTool(p, slashInput("/todos"))), "[x] fix");
  assert.equal(applyTool(p, slashInput("/rename app.js main.js")).ok, true);
  assert.equal(applyTool(p, slashInput("/delete main.js")).ok, true);
  assert.equal(applyTool(p, { action: "write", file: "../x", code: "1" }).ok, false);
  assert.equal(slashInput("/constructor"), null);
  assert.equal(applyTool(p, { action: "run" }), null);
});

test("the bridge passes edit fields through", async () => {
  const done = requestSimcode("u39", { action: "edit", file: "a.js", old: "a", new: "b" });
  const job = takeSimcodeWork("u39");
  assert.equal(job.input.old, "a"); assert.equal(job.input.new, "b");
  finishSimcodeWork("u39", job.id, { ok: true });
  assert.deepEqual(await done, { ok: true });
});

test("a coding job stays whole and can take several tool rounds", async () => {
  let n = 0; const calls = [];
  const r = await runWork({
    message: "1. read index.html\n2. change the title", policy: { agentRounds: 3 },
    deps: { codingAgent: true, ai: { text: async () => ({ text: ++n <= 5 ? '{"tool":"simcode","args":{"action":"ls"}}' : "Done." }) }, simcode: async (a) => { calls.push(a.action); return { ok: true }; } },
  });
  assert.equal(r.tasks.length, 1);
  assert.equal(calls.length, 5);
  assert.match(r.reply, /Done/);
});

test("an imported plugin tool runs without AI unless the job is about the project", async () => {
  let ai = 0;
  const plugins = { tools: () => [], matchTool: () => ({ key: "p.t" }), playbooksFor: () => [], runTool: async () => ({ summary: "ok", md: "from plugin" }) };
  const go = (message) => runWork({ message, deps: { codingAgent: true, plugins, ai: { text: async () => (ai++, { text: "from ai" }) } } });
  assert.match((await go("slugify Hello World")).reply, /from plugin/);
  assert.equal(ai, 0);
  assert.match((await go("fix the slug in app.js")).reply, /from ai/);
});

test("terminal lines become tool calls and each step is told in plain words", async () => {
  const { terminalInput } = await import("../public/js/code/agentTools.js");
  assert.deepEqual(terminalInput("cat app.js"), { action: "read", file: "app.js", offset: undefined });
  assert.deepEqual(terminalInput("rm app.js"), { action: "delete", file: "app.js" });
  assert.deepEqual(terminalInput("python print(1)"), { action: "python", code: "print(1)" });
  assert.equal(terminalInput("sql q.sql").action, "run");
  assert.equal(terminalInput("npm install"), null);
  let n = 0; const steps = [];
  await runWork({ message: "fix app.js", emit: (e) => e.t === "step" && steps.push(e.text), deps: { codingAgent: true, simcode: async () => ({ ok: true }), ai: { text: async () => ({ text: ++n === 1 ? 'I will open your file.\n{"tool":"simcode","args":{"action":"read","file":"app.js"}}' : "Done." }) } } });
  assert.deepEqual(steps, ["I will open your file.", "Reading app.js"]);
});
