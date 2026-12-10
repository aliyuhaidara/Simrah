import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "ld-"));
const { sectionSteps, resection, spreadChecks, readingMinutes, wordsIn } = await import("../src/lessonDepth.js");
const { weave } = await import("../src/engine/teach.js");

const para = (n) => Array.from({ length: n }, (_, i) => `word${i}`).join(" ") + ".";
const lesson = `Intro paragraph here.\n\n### 1. Why this matters\n${para(150)}\n\n${para(150)}\n\n### What you need first\n${para(100)}\n\n### The core idea\n${para(120)}\n\n### Worked examples\n${para(200)}`;

test("sections become reading steps and long ones split", () => {
  const s = sectionSteps(lesson);
  assert.ok(s.length >= 5);
  assert.ok(s.every((b) => b.type === "learn" && b.sec && b.body));
  assert.ok(s.every((b) => wordsIn(b.body) <= 400));
  assert.equal(s.find((b) => /Why this matters/.test(b.title)).title.startsWith("1."), false);
});
test("checks are spread between steps and none lost", () => {
  const steps = sectionSteps(lesson);
  const out = spreadChecks(steps, [{ type: "check", question: 0 }, { type: "check", question: 1 }]);
  assert.equal(out.filter((b) => b.type === "check").length, 2);
  assert.notEqual(out[out.length - 1].type, undefined);
});
test("resection rebuilds a stored lesson once", () => {
  const stored = [{ type: "intro", title: "T", body: "b" }, { type: "learn", title: "Lesson", body: lesson }, { type: "check", questionId: "q1" }, { type: "recap", points: ["a"] }];
  const next = resection(stored, lesson);
  assert.ok(next.filter((b) => b.sec).length >= 5);
  assert.ok(next.some((b) => b.type === "check") && next.some((b) => b.type === "recap"));
  assert.ok(next[0].minutes >= 1);
  assert.equal(resection(next, lesson), null);
});
test("weave shows the whole lesson for long form", () => {
  const l = { title: "T", summary: "s", explanation: lesson, questions: [{ type: "mcq" }], bites: [{ type: "intro", title: "T", body: "s" }, { type: "learn", title: "short", body: "short bite" }, { type: "check", question: 0 }, { type: "recap", points: [] }] };
  const w = weave(l, { traps: [], apply: [] }, { sections: true });
  assert.ok(w.bites.filter((b) => b.sec).length >= 5);
  assert.ok(!w.bites.some((b) => b.title === "short"));
  const short = weave({ ...l, questions: [{ type: "mcq" }], bites: [{ type: "intro", title: "T", body: "s" }, { type: "learn", title: "short", body: "short bite" }] }, { traps: [], apply: [] });
  assert.ok(short.bites.some((b) => b.title === "short"));
});
test("reading minutes use 120 words a minute", () => { assert.equal(readingMinutes(1800), 15); assert.equal(readingMinutes(2400), 20); });
