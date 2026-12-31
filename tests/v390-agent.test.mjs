import test from "node:test";
import assert from "node:assert/strict";
import { applyTool, slashInput, formatResult, globRe } from "../public/js/code/agentTools.js";
import { requestSimcode, takeSimcodeWork, finishSimcodeWork } from "../src/simcodeBridge.js";
import { runWork, slimHistory } from "../src/work/engine.js";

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
    deps: { codingAgent: true, ai: { text: async () => ({ text: ++n <= 5 ? `{"tool":"simcode","args":{"action":"read","file":"index.html","offset":${n}}}` : "Done." }) }, simcode: async (a) => { calls.push(a.action); return { ok: true }; } },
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

test("malformed tool requests are repaired or asked for again, and never shown as code", async () => {
  const { extractToolCalls } = await import("../src/engine/agentCalls.js");
  const call = extractToolCalls('{"tool":"simcode","args":{"action":"write","file":"a.js","code":"a=1;\nb=/\\.x/;",}}', new Set(["simcode"])).calls[0];
  assert.equal(call.args.code, "a=1;\nb=/\\.x/;");
  let n = 0; const ran = [];
  const go = (replies) => runWork({ message: "write x.js", deps: { codingAgent: true, simcode: async (a) => (ran.push(a.file), { ok: true }), ai: { text: async () => ({ text: replies[n++] ?? replies.at(-1) }) } } });
  const cut = '{"tool":"simcode","args":{"action":"write","file":"x.js","code":"const';
  assert.match((await go([cut, '{"tool":"simcode","args":{"action":"ls","file":"x.js"}}', "Saved."])).reply, /Saved/);
  assert.deepEqual(ran, ["x.js"]);
  n = 0;
  assert.doesNotMatch((await go([cut])).reply, /"tool"/);
});

test("plan mode allows reading only; edits cope with Windows line endings", async () => {
  const { READ_ONLY } = await import("../public/js/code/agentTools.js");
  for (const a of ["write", "edit", "multi_edit", "delete", "rename", "undo", "init", "todo", "run", "python", "sql"]) assert.ok(!READ_ONLY.includes(a), a);
  const p = { files: [{ name: "a.js", code: "one\r\ntwo\r\n" }], active: "a.js" };
  assert.equal(applyTool(p, { action: "edit", file: "a.js", old: "one\ntwo", new: "1\n2" }).ok, true);
  assert.equal(p.files[0].code, "1\r\n2\r\n");
  await assert.rejects(requestSimcode("u40", { action: "write", file: "a", code: "x".repeat(40_001) }), /too long/);
});

test("every acted-on tool call loses its payloads on re-send, the newest stays whole", () => {
  const big = "x".repeat(600); // over the 500-char floor an assistant message must pass to be shortened
  const call = `I will do it.\n{"tool":"simcode","args":{"action":"write","file":"a.js","code":"${big}"}}`;
  const msgs = [
    { role: "user", content: "Task: build" },
    { role: "assistant", content: call },
    { role: "user", content: "TOOL RESULTS [simcode] written" },
    { role: "assistant", content: call },
    { role: "user", content: "TOOL RESULTS [simcode] edited" },
    { role: "assistant", content: call },
  ];
  const out = slimHistory(msgs);
  assert.match(out[1].content, /\(sent earlier\)/); // acted on rounds ago: payload gone
  assert.match(out[3].content, /\(sent earlier\)/); // already has its result too: payload gone
  assert.ok(!out[5].content.includes("(sent earlier)")); // the newest call stays intact
  assert.match(out[5].content, new RegExp(big));
});

test("a coding job asks once more when a reply is lost mid-flight, then fails cleanly", async () => {
  let n = 0; const ran = []; const notes = [];
  const r = await runWork({
    message: "write x.js",
    deps: {
      codingAgent: true, simcode: async (a) => (ran.push(a.file), { ok: true }),
      ai: { text: async (o) => { notes.push(String(o.messages.at(-1)?.content || "")); n++; if (n === 1) throw new Error("The AI reply was cut off (max tokens)."); return { text: n === 2 ? '{"tool":"simcode","args":{"action":"write","file":"x.js","code":"a=1"}}' : "Saved." }; } },
    },
  });
  assert.match(r.reply, /Saved/);
  assert.deepEqual(ran, ["x.js"]);
  assert.match(notes[1], /did not arrive complete/); // the retry note went to the model, not the person
  await assert.rejects(runWork({ message: "write x.js", deps: { codingAgent: true, ai: { text: async () => { throw new Error("engine down"); } } } }), /engine down/); // one retry only, then the task fails
});

test("shell-style lines the agent really sends are understood", async () => {
  const { terminalInput } = await import("../public/js/code/agentTools.js");
  const p = { files: [{ name: "style.css", code: ".card { }\nbutton { }" }], active: "style.css" };
  assert.equal(applyTool(p, terminalInput("grep -n button style.css")).total, 1);
  assert.equal(applyTool(p, terminalInput('grep "card\\|button"')).total, 2);
  assert.deepEqual(terminalInput("wc -l script.js style.css && ls -la"), { action: "ls" });
  assert.equal(terminalInput("cat a.js && rm a.js"), null);
});
