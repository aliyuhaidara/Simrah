import test from "node:test";
import assert from "node:assert/strict";
import { canonicalCourse, syllabusFor, lessonKey } from "../src/school.js";

test("classes fold into the exam course", () => {
  assert.deepEqual(canonicalCourse({ track: "class", cls: "JSS 2" }), { track: "bece", cls: null });
  assert.deepEqual(canonicalCourse({ subject: "x", cls: "SS 1" }), { subject: "x", track: "waec", cls: null });
  assert.equal(canonicalCourse({ track: "neco", cls: "SS 3" }).track, "neco");
  assert.equal(canonicalCourse({ track: "ijmb" }).track, "ijmb");
});
test("combined courses teach each topic once and WAEC and NECO share keys", () => {
  const w = syllabusFor("mathematics", "waec"), n = syllabusFor("mathematics", "neco"), b = syllabusFor("mathematics", "bece");
  for (const p of [w, n, b]) { const t = p.topics.map((x) => x.t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()); assert.equal(new Set(t).size, t.length); }
  assert.deepEqual(w.topics.map((t) => lessonKey("mathematics", t)), n.topics.map((t) => lessonKey("mathematics", t)));
});
