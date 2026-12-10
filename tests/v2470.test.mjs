import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("researchers' own plan replaces Starter for questions", () => {
  const p = read("src/plans.js");
  assert.match(p, /function researchOverlay/);
  assert.match(p, /activeResearchSub\(user\.id\)/);
  assert.match(p, /name = "Research trial"/);
});
test("a model the key can't use is skipped for the next one; old lesson writing cleared once", () => {
  const ai = read("src/engine/ai.js");
  assert.match(ai, /missingModels\.set\(model/);
  assert.match(ai, /return completeOnce\(opts\); \/\/ the model that failed is now skipped/);
  assert.match(read("src/pipeline.js"), /v247_cancel_lessons/);
});
test("no flashcards on the course page, no flashcard badges or reminders", () => {
  const pack = read("public/js/views/pack.js");
  assert.ok(!/"Flashcards"/.test(pack));
  for (const s of ["cp-hero", "cp-nav", "cp-tools", "cp-list"]) assert.ok(pack.includes(s), s);
  assert.ok(!/badge: state\.dueBadge/.test(read("public/js/dock.js")));
  assert.ok(!/flashcards are ready/.test(read("src/nudges.js")));
  assert.ok(!/cards due/.test(read("public/js/views/today.js")));
});
test("Grow redesigned, CV Studio still in its spotlight", () => {
  const g = read("public/js/views/grow.js");
  for (const s of ["gw2-hero", "gw2-spots", "gw2-filter", "gw2-apps", "/cv"]) assert.ok(g.includes(s), s);
});
test("lessons get free pictures from Wikimedia Commons", () => {
  assert.match(read("src/routes/lessonPlus.js"), /router\.get\("\/api\/lessons\/pictures"/);
  assert.match(read("public/js/views/topic.js"), /\/api\/lessons\/pictures\?title=/);
  assert.match(read("src/engine/teach.js"), /lessonPictures\(topic\.title, courseTitle\)/);
});
test("research AI thinks longer, with more context", () => {
  const r = read("src/routes/research.js");
  assert.match(r, /const deeper = /); assert.match(r, /effortFor\(task\)/); assert.match(r, /lib\.slice\(0, 24000\)/);
  assert.match(read("src/engine/researchAi.js"), /\+ 16000/);
});
test("Deen Library card readable; v2.47 styles load", () => {
  assert.match(read("public/css/v247.css"), /a\.dn3-lib-hero,a\.dn3-lib-hero b/);
  assert.match(read("public/index.html"), /v247\.css/);
});
