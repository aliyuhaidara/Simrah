import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { KIT, kitFiles, plainStarter } from "../public/js/code/kit.js";
import { applyTool } from "../public/js/code/agentTools.js";
import { runWork, slimHistory } from "../src/work/engine.js";

test("every starter is complete and its script parses", () => {
  for (const k of Object.keys(KIT)) {
    const f = kitFiles(k, 'My "<App>"');
    for (const n of ["index.html", "style.css", "script.js", "kit.css"]) assert.ok(f[n], `${k} ${n}`);
    assert.doesNotMatch(f["index.html"], /\{\{|"<App>"/);
    new vm.Script(f["script.js"]);
  }
});

test("only a plain request is built without AI", async () => {
  assert.deepEqual(plainStarter("Build me a modern dashboard"), { template: "dashboard", title: "" });
  assert.equal(plainStarter("Create a landing page called Medef Loans").title, "Medef Loans");
  assert.equal(plainStarter("Build a dashboard that shows my loan arrears by branch"), null);
  assert.equal(plainStarter("Change the app"), null);
  let ai = 0; const jobs = [];
  const r = await runWork({ message: "build a 3d scene", deps: { codingAgent: true, simcode: async (a) => (jobs.push(a), { ok: true, files: ["index.html"] }), ai: { text: async () => (ai++, { text: "x" }) } } });
  assert.equal(ai, 0); assert.equal(jobs[0].name, "scene3d"); assert.match(r.reply, /ready/);
});

test("old history is shortened and the newest results are kept whole", () => {
  const big = "x".repeat(5000), turn = (n) => [{ role: "assistant", content: JSON.stringify({ tool: "simcode", args: { action: "write", code: big } }) }, { role: "user", content: `TOOL RESULTS ${n} ${big}` }];
  const msgs = [{ role: "user", content: "job" }, ...turn(1), ...turn(2), ...turn(3), ...turn(4)];
  const slim = slimHistory(msgs), size = (m) => m.reduce((n, x) => n + x.content.length, 0);
  assert.ok(size(slim) < size(msgs) * 0.6, `${size(slim)} of ${size(msgs)}`);
  assert.equal(slim.at(-1).content, msgs.at(-1).content);
  assert.equal(slim[0].content, "job");
});

test("skills are saved, found and forgotten", () => {
  const p = { files: [{ name: "a.js", code: "1" }] }, store = [];
  applyTool(p, { action: "learn", title: "Charts", text: "Draw bar charts with SVG rects." }, store);
  assert.equal(applyTool(p, { action: "skills", pattern: "svg chart" }, store).found[0].title, "Charts");
  assert.deepEqual(applyTool(p, { action: "inspect" }, store).savedSkills, ["Charts"]);
  applyTool(p, { action: "forget", title: "charts" }, store);
  assert.equal(store.length, 0);
});

test("address bar sums are worked out without running code", async () => {
  globalThis.localStorage ||= { getItem: () => null, setItem() {} };
  const src = (await import("node:fs")).readFileSync(new URL("../public/js/views/simBrowse.js", import.meta.url), "utf8");
  const sum = new vm.Script(`(${src.slice(src.indexOf("export function sum"), src.indexOf("export async function simBrowse")).replace("export ", "")})`).runInNewContext();
  assert.equal(sum("1200*7.5%"), 90); assert.equal(sum("(2+3)x4"), 20); assert.equal(sum("alert(1)"), null); assert.equal(sum("2024"), null);
});

test("looking at the same thing again is refused, and writing resets that", async () => {
  let n = 0; const ran = [], sent = [];
  const ls = '{"tool":"simcode","args":{"action":"ls"}}';
  await runWork({ message: "add a button to my project", deps: { codingAgent: true, simcode: async (a) => (ran.push(a.action), { ok: true }), ai: { text: async (o) => (sent.push(o.messages.at(-1).content), { text: [ls, ls, ls, ls, '{"tool":"simcode","args":{"action":"write","file":"a.js","code":"1"}}', ls, "Done."][n++] }) } } });
  assert.deepEqual(ran, ["ls", "ls", "write", "ls"]);
  assert.match(sent[3], /already looked/);
});
