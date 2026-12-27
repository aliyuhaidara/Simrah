// v2.35 Simrah Docs: the page detector finds pages on dark, light and patterned surfaces, at an angle.
import { test } from "node:test";
import assert from "node:assert/strict";
import { detectPage, orderQuad } from "../public/js/docs/detect.js";
import { workbook, formatValue, FormulaError, colName, colIndex } from "../public/js/docs/sheetcalc.js";

import { route } from "../public/js/chat/intents.js";
test("Simrah Chat answers with tools first, and leaves questions to the AI", () => {
  const r = (t, k) => route(t, { attachments: k ? [{ kind: k }] : [] });
  assert.equal(r("what is 25% of 4000").md, "**25% of 4,000 = 1,000**");
  assert.match(r("calculate 1250*12 + 3000").md, /18,000/);
  assert.match(r("30 c to f").md, /86°F/);
  assert.match(r("how many days until 25 December").md, /^\*\*\d+ days?\*\*/);
  assert.equal(r("scan a document").path, "/docs?scan=1");
  assert.equal(r("create a budget").path, "/docs/sheet?t=budget");
  assert.equal(r("open cv studio").path, "/cv");
  assert.equal(r("compress this to 100kb", "image").args.kb, 100);
  assert.equal(r("make this a pdf", "image").op, "pdf");
  assert.equal(r("convert to word", "pdf").op, "word");
  for (const q of ["what is photosynthesis", "how do I write a CV", "tell me about Nigeria", "hello", "what does this letter say"]) assert.equal(r(q, q.includes("letter say") ? "doc" : undefined), null, q);
});
test("Sheets formulas: arithmetic, ranges, functions, text, errors, other sheets", () => {
  const wb = workbook([
    { name: "Sales", cells: { A1: "Item", B1: "Qty", C1: "Price", A2: "Rice", B2: "3", C2: "12,500", A3: "Beans", B3: "2", C3: "8000", D2: "=B2*C2", D3: "=B3*C3", D4: "=SUM(D2:D3)", E1: "=AVERAGE(B2:B3)", E2: '=IF(D4>50000,"big","small")', E3: "=ROUND(10/3,2)", E4: '=A2&" x"&B2', E5: "=1/0", E6: "=IFERROR(1/0,0)", E7: '=COUNTIF(A2:A3,"R*")', E8: '=SUMIF(B2:B3,">2",D2:D3)', E9: "=VLOOKUP(\"Beans\",A2:C3,3,FALSE)", E10: "=E10+1", E11: "=2^3+-1", E12: "=Summary!A1*2", E13: "=MAX(B2:B3)-MIN(B2:B3)", E14: "=10%" } },
    { name: "Summary", cells: { A1: "=Sales!D4/1000" } },
  ]);
  const v = (r) => wb.value(0, r);
  assert.equal(v("D2"), 37500); assert.equal(v("D4"), 53500); assert.equal(v("E1"), 2.5); assert.equal(v("E2"), "big");
  assert.equal(v("E3"), 3.33); assert.equal(v("E4"), "Rice x3"); assert.ok(v("E5") instanceof FormulaError); assert.equal(v("E5").code, "#DIV/0!");
  assert.equal(v("E6"), 0); assert.equal(v("E7"), 1); assert.equal(v("E8"), 37500); assert.equal(v("E9"), 8000);
  assert.equal(v("E10").code, "#CIRC!"); assert.equal(v("E11"), 7); assert.equal(v("E12"), 107); assert.equal(v("E13"), 1); assert.equal(v("E14"), 0.1);
  assert.equal(formatValue(53500, "money"), "₦53,500.00"); assert.equal(formatValue(0.125, "percent"), "12.5%");
  assert.equal(colName(0), "A"); assert.equal(colName(27), "AB"); assert.equal(colIndex("AB"), 27);
});

/** A w×h picture: background colour fn(x,y) and a page (quad) filled with paper colour plus "text" lines. */
function scene(w, h, quad, bg, paper = [240, 238, 230]) {
  const px = new Uint8ClampedArray(w * h * 4);
  const inside = (x, y) => { let s = 0; for (let i = 0; i < 4; i++) { const [x1, y1] = quad[i], [x2, y2] = quad[(i + 1) % 4]; const c = (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1); if (c !== 0) { if (s && Math.sign(c) !== s) return false; s = Math.sign(c); } } return true; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4; let c = bg(x, y);
    if (inside(x, y)) { c = paper; const ty = (y - quad[0][1]) % 9; if (ty < 2 && x > quad[0][0] + 12 && x < quad[1][0] - 12) c = [40, 40, 40]; }
    px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
  }
  return px;
}
const err = (a, b) => Math.max(...a.map((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1])));
const W = 256, H = 192, page = orderQuad([[60, 20], [200, 35], [190, 175], [48, 160]]);
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

test("finds a light page on a dark table", () => {
  const r = detectPage(scene(W, H, page, () => [60, 52, 45]), W, H);
  assert.ok(r.quad, "a page was found"); assert.ok(err(r.quad, page) < 6, `corners within 6 px (got ${err(r.quad, page).toFixed(1)})`);
});
test("finds a white page on a light wooden table", () => {
  const r = detectPage(scene(W, H, page, (x) => [205 + (x % 13), 180 + (x % 7), 150]), W, H);
  assert.ok(r.quad, "a page was found"); assert.ok(err(r.quad, page) < 8, `corners within 8 px (got ${err(r.quad, page).toFixed(1)})`);
});
test("finds a page on a busy patterned cloth", () => {
  const r = detectPage(scene(W, H, page, (x, y) => ((x >> 3) + (y >> 3)) % 2 ? [150 + rnd() * 30, 40, 50] : [70, 90 + rnd() * 30, 140]), W, H);
  assert.ok(r.quad, "a page was found"); assert.ok(err(r.quad, page) < 8, `corners within 8 px (got ${err(r.quad, page).toFixed(1)})`);
});
test("reports nothing when there is no page", () => {
  const r = detectPage(scene(W, H, [[0, 0], [1, 0], [1, 1], [0, 1]], () => [120, 120, 120]), W, H);
  assert.equal(r.quad, null);
});
