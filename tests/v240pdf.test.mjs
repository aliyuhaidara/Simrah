import test from "node:test"; import assert from "node:assert/strict";
import { pdfCommand, pageSpec } from "../public/js/docs/pdfbrain.js";
const c = (t, n = 10, cur = 3) => pdfCommand(t, { pages: n, cur });
test("pdf engine: page specs", () => {
  assert.deepEqual(pageSpec("pages 2-4", 10).pages, [2, 3, 4]);
  assert.deepEqual(pageSpec("pages 1, 3 and 5", 10).pages, [1, 3, 5]);
  assert.deepEqual(pageSpec("last page", 10).pages, [10]);
});
test("pdf engine: commands", () => {
  assert.equal(c("put a DRAFT watermark on it").text, "DRAFT");
  assert.equal(c('add watermark "Top Secret"').text, "TOP SECRET");
  assert.equal(c("remove the watermark").off, true);
  assert.equal(c("add page numbers at the top right").pos, "top");
  assert.deepEqual(c("rotate page 2 left"), { do: "rotate", pages: [2], deg: 270, say: "Turned page 2." });
  assert.equal(c("rotate this page").pages[0], 3);
  assert.deepEqual(c("delete pages 2-4").pages, [2, 3, 4]);
  assert.equal(c("delete page numbers").do, "numbers");
  assert.deepEqual(c("extract pages 5-6").pages, [5, 6]);
  assert.equal(c("highlight invoice").find, "invoice");
  assert.equal(c("underline the word total in red").find, "total");
  assert.equal(c("redact John Smith").kind, "redact");
  const r = c('replace "2025" with "2026"'); assert.equal(r.do, "replace"); assert.equal(r.to, "2026");
  assert.equal(c("stamp APPROVED on the first page").pages[0], 1);
  assert.equal(c("merge another pdf").do, "merge");
  assert.equal(c("go to page 7").page, 7);
  assert.equal(c("what is the total?"), null);
  assert.equal(c("delete every page").do, "say");
});
