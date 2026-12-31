import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyTool, setSkillPack, formatResult } from "../public/js/code/agentTools.js";
import { PACK } from "../public/js/code/skillPack.js";

test("the coding agent finds the right expert guide and sends one part at a time", () => {
  setSkillPack(PACK);
  const p = { files: [] };
  assert.ok(applyTool(p, { action: "skills" }).guides.includes("test-driven-development"));
  for (const [ask, name] of [["test driven development", "test-driven-development"], ["debugging an error", "debugging-and-error-recovery"], ["security hardening", "security-and-hardening"], ["performance optimization", "performance-optimization"]])
    assert.equal(applyTool(p, { action: "skills", pattern: ask }).guide, name, ask);
  const r = applyTool(p, { action: "skills", pattern: "security-and-hardening" });
  assert.ok(r.content.length <= 5000 && r.nextOffset === 5000);
  assert.ok(formatResult(r).startsWith("security-and-hardening"));
  assert.equal(applyTool(p, { action: "skills", pattern: "zebra" }).guide, undefined);
  setSkillPack([]);
});

test("Insight Studio loads ECharts from our own server, and the licence of the guides is kept", () => {
  for (const f of ["insight-studio.html", "audit-insight.html"]) {
    const s = readFileSync(new URL(`../public/suite/apps/${f}`, import.meta.url), "utf8");
    assert.ok(s.indexOf("vendor/echarts/echarts.min.js") < s.indexOf("insight-echarts.js") && s.indexOf("insight-echarts.js") < s.indexOf("insight-ui.js"), f);
  }
  assert.match(readFileSync(new URL("../public/vendor/agent-skills/agent-skills/LICENSE", import.meta.url), "utf8"), /MIT License[\s\S]*Addy Osmani/);
});

test("Coding Agent is offered to whoever the server says may have it, whatever kind of account", () => {
  const chat = readFileSync(new URL("../public/js/views/chat.js", import.meta.url), "utf8");
  const lines = chat.split("\n").filter((l) => l.includes("server.codingAgent"));
  assert.ok(lines.length >= 4);
  for (const l of lines) assert.doesNotMatch(l, /!env\.env/, l.trim().slice(0, 80));
});
