// v4.0 Work's split workspace: the pure parts of public/js/work/splitview.js (pin placement and file-kind detection).
import { test } from "node:test";
import assert from "node:assert/strict";
import { pinAt, isTextFile } from "../public/js/work/splitview.js";

test("a tap becomes a percent position inside the box it landed in", () => {
  const rect = { left: 100, top: 50, width: 200, height: 100 };
  assert.deepEqual(pinAt(200, 100, rect), { x: 50, y: 50 }); // the middle
  assert.deepEqual(pinAt(150, 75, rect), { x: 25, y: 25 });
});

test("taps outside the edges stay inside it, and a missing size cannot break anything", () => {
  const rect = { left: 0, top: 0, width: 100, height: 100 };
  assert.deepEqual(pinAt(-40, 130, rect), { x: 1, y: 98 });
  assert.deepEqual(pinAt(500, -90, rect), { x: 98, y: 1 });
  assert.deepEqual(pinAt(10, 10, { left: 0, top: 0, width: 0, height: 0 }), { x: 50, y: 50 });
});

test("only text-like files are offered as tabs; office and images keep their normal cards", () => {
  for (const n of ["letter.md", "index.html", "page.htm", "style.css", "app.js", "data.json", "notes.txt", "a.svg"]) assert.ok(isTextFile(n), n);
  for (const n of ["report.docx", "book.xlsx", "deck.pptx", "photo.jpg", "scan.pdf", "", null]) assert.ok(!isTextFile(n), String(n));
});