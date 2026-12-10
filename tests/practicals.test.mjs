// The practical labs: every curriculum subject and exam body has practicals, each is complete,
// every setup has an illustration, and the graph arithmetic and marking guides are sound.
import { test } from "node:test";
import assert from "node:assert/strict";
import { schoolOptions, subjectDetail } from "../src/school.js";
import { FAMILIES, markingGuide, familyFor, specsFor, tiersFor, typeFor } from "../public/js/practicals/labs.js";
import { DIAGRAM_IDS } from "../public/js/practicals/diagrams.js";
import { fitLine, validPoints } from "../public/js/practicals/graph.js";

const subjects = schoolOptions().subjects;

test("every curriculum subject has practicals for each of its exam bodies", () => {
  assert.ok(subjects.length >= 50);
  for (const s of subjects) {
    const full = subjectDetail(s.id) || s;
    const family = familyFor(full);
    assert.ok(family, `${s.id} has no practical family`);
    assert.ok(["lab", "skills", "study"].includes(typeFor(s)), s.id);
    const tiers = tiersFor(full, {});
    assert.ok(tiers.length, `${s.id} has no exam pathway`);
    for (const tier of tiers) assert.ok(specsFor(family, tier).length, `${s.id}/${tier} has no practicals`);
  }
});

test("every practical is complete, and its illustration exists", () => {
  for (const [name, fam] of Object.entries(FAMILIES)) for (const sp of fam.specs) {
    const where = `${name}/${sp.title}`;
    assert.ok(sp.steps.length && sp.apparatus.length && sp.observation.length && sp.formula && sp.error, where);
    sp.rows.forEach((r) => assert.equal(r.length, sp.columns.length, `${where} row width`));
    assert.ok(validPoints(sp.chartRows).length === sp.chartRows.length, `${where} chart rows`);
    assert.ok(sp.check.choices.length >= 2 && sp.check.choices[sp.check.answer], `${where} check`);
    assert.ok(DIAGRAM_IDS.includes(sp.diagram), `${where}: no drawing for "${sp.diagram}"`);
    for (const tier of ["bece", "waec", "jamb", "ijmb"]) for (let i = 0; i < 4; i++) assert.ok(markingGuide(sp, tier, i, fam.safety).length, `${where} ${tier} Q${i + 1} marking`);
  }
});

test("the best-fit line is exact for a straight line and refuses a vertical one", () => {
  const f = fitLine([[1, 3], [2, 5], [3, 7], [4, 9]]);
  assert.ok(Math.abs(f.slope - 2) < 1e-9 && Math.abs(f.intercept - 1) < 1e-9 && Math.abs(f.r2 - 1) < 1e-9);
  assert.equal(fitLine([[2, 1], [2, 5]]), null);
  assert.equal(fitLine([[1, 1]]), null);
  assert.deepEqual(validPoints([["1", "2"], ["", "3"], ["x", "4"], [5, 6]]), [[1, 2], [5, 6]]);
});
