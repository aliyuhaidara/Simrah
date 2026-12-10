import { test } from "node:test";
import assert from "node:assert/strict";
const { segment } = await import("../src/engine/segment.js");
const { filterTopics, skipByHeading, classify } = await import("../src/engine/relevance.js");

test("headings that are front or back matter are recognised", () => {
  for (const t of ["Preface", "About the Author", "About the authors", "Acknowledgements", "Table of Contents", "Contents", "Copyright", "Foreword", "Dedication", "Index", "Bibliography", "How to use this book", "Welcome to the course", "List of figures", "Note on contributors", "Further reading"])
    assert.ok(skipByHeading(t), t);
  for (const t of ["Chapter 1: The Accounting Equation", "Introduction", "Unit 3: Memory", "References in programming languages", "Index numbers and inflation", "The author's purpose in persuasive writing"])
    assert.equal(skipByHeading(t), null, t);
});

test("unheaded front matter is caught by its content, but real chapters that mention people are kept", () => {
  const body = (s) => [s];
  const bio = "Dr Amina Bello was born in Kano and holds a PhD in Economics. She is a professor at the University of Abuja and has published widely. She lives in Abuja and is married. Her research interests include development economics.";
  const real = Array.from({ length: 20 }, (_, i) => `Inflation is a rise in prices, because demand exceeds supply, for example ${i}.`).join(" ");
  const topics = [{ title: "Part 1", paragraphs: body(bio) }, { title: "Inflation", paragraphs: body(real + " Keynes was born in 1883 and argued that demand matters.") }, { title: "Part 3", paragraphs: body(real) }, { title: "Part 4", paragraphs: body(real) }];
  const { keep, skipped } = filterTopics(topics);
  assert.deepEqual(skipped.map((s) => s.title), ["Part 1"]);
  assert.equal(keep.length, 3);
});

test("never discards everything", () => {
  const { keep, skipped } = filterTopics([{ title: "Preface", paragraphs: ["Some preface text here that is long enough to count as words in the section and more words."] }]);
  assert.equal(keep.length, 1);
  assert.equal(skipped.length, 0);
});
