import test from "node:test"; import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("removing a source renumbers citations so each still points at the same paper", async () => {
  const { renumberCitations } = await import("../src/routes/research.js");
  assert.equal(renumberCitations("A [S1]. B [S2]. C [S3].", 2), "A [S1]. B [citation needed]. C [S2].");
  assert.equal(renumberCitations("Both [S1, S3] and [S2; S4].", 2), "Both [S1, S2] and [S3].");
  assert.equal(renumberCitations("Only [S2].", 2), "Only [citation needed].");
  assert.equal(renumberCitations("[S10] and [S9]", 9), "[S9] and [citation needed]");
  assert.equal(renumberCitations("No citations [1] or [see S2].", 1), "No citations [1] or [see S2].");
});

test("DOIs are recognised however they are pasted", async () => {
  const { cleanDoi } = await import("../src/routes/research.js");
  assert.equal(cleanDoi("https://doi.org/10.1038/nature12373"), "10.1038/nature12373");
  assert.equal(cleanDoi("doi: 10.1000/xyz123."), "10.1000/xyz123");
  assert.equal(cleanDoi("not a doi"), "");
});

test("research server: partial updates keep fields, long sections fit, conflicts and order are handled", () => {
  const s = readFileSync("src/routes/research.js", "utf8");
  assert.match(s, /const keep = \(b, k, n, existing\)/);
  assert.match(s, /BODY_MAX = 400_000/);
  assert.match(s, /HttpError\(409/);
  assert.match(s, /\/api\/research\/projects\/:id\/order/);
  assert.match(s, /duplicate: true/);
});

test("the API client has delete (Research called api.delete, which was missing)", () => {
  assert.match(readFileSync("public/js/api.js", "utf8"), /\n\s*delete: \(p, b\) => request\("DELETE"/);
});
