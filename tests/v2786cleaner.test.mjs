import test from "node:test";
import assert from "node:assert/strict";
const { cleanPaper, cleanBody, isPlaceholder, isNote, describeReport } = await import("../public/js/research/cleanPaper.js");

test("figure and table captions and bracketed citations are not placeholders", () => {
  for (const t of ["[Figure 1: Conceptual framework]", "[Table 2 here]", "[Smith, 2020]", "[Box 3: Case study]"]) assert.equal(isPlaceholder(t), false, t);
  assert.equal(isPlaceholder("[Insert objectives here]"), true);
  assert.equal(isPlaceholder("_Not in the proposal yet. Write it._"), true);
});

test("questionnaire items and a real 'Next steps' heading are kept; real notes still go", () => {
  assert.equal(isNote("1. Your age?"), false);
  assert.equal(isNote("- Your gender: Male ( ) Female ( )"), false);
  assert.equal(isNote("Your Chapter One is currently 563 words, so expand it."), true);
  const c = cleanBody("## Next steps\n\nFuture work should test the model with a larger sample drawn from several states.");
  assert.match(c.body, /Future work/);
  const n = cleanBody("A few supervisory notes before you take this forward:\n\n- Replace the objectives.");
  assert.equal(n.body, "");
});

test("a longer second copy is not thrown away because it contains a short first copy", () => {
  const short = "Mobile learning raises pupils results in Kano.";
  const long = short + " " + "The study followed 120 pupils across six schools for one term and compared their scores before and after the programme, controlling for prior attainment and attendance. ".repeat(2);
  const r = cleanPaper([{ id: "a", title: "Introduction", body: short, author: "simrah" }, { id: "b", title: "Introduction (from Simrah)", body: long, author: "simrah" }]);
  assert.equal(r.sections.length, 1);
  assert.match(r.sections[0].body, /six schools/);
});

test("empty sections are not clutter: no cleaner offer, kept for applying, left out of the preview", () => {
  const secs = [{ id: "1", title: "Introduction", body: "Real text about the study that is long enough to count here.", author: "learner" }, { id: "2", title: "References", body: "", author: "learner" }, { id: "3", title: "Appendices", body: "", author: "learner" }];
  const r = cleanPaper(secs);
  assert.equal(r.sections.length, 1);
  assert.equal(r.all.length, 3);
  assert.equal(r.report.empty, 0);
  assert.equal(r.report.total, 0);
  assert.equal(describeReport(r.report), "Nothing to remove.");
  assert.deepEqual(r.all.map((s) => s.title), ["Introduction", "References", "Appendices"]);
});

test("paper order ends with declarations, references, then appendices", () => {
  const mk = (t) => ({ id: t, title: t, body: "Some real text for " + t + " that is long enough to count as content.", author: "learner" });
  const r = cleanPaper(["Appendices", "Declarations", "References", "Conclusion", "Introduction"].map(mk));
  assert.deepEqual(r.sections.map((s) => s.title), ["Introduction", "Conclusion", "Declarations", "References", "Appendices"]);
});
