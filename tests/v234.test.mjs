// v2.34 Simrah Docs: the pure parts (PDF writer, Excel writer, zip, page ranges, tables) and the server's checks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makePdf, makeXlsx, zipFiles, parseRanges, markdownTables, jpegSize } from "../public/js/docs/pdfkit.js";
import { pageImage, DOC_LANGS } from "../src/routes/docs.js";

// A tiny valid baseline JPEG header (SOI, SOF0 8×6, 3 components) followed by EOI; enough for the writer to size it.
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x06, 0x00, 0x08, 0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01, 0xff, 0xd9]);
const latin = (u8) => Buffer.from(u8).toString("latin1");

test("jpegSize reads width, height and colour components", () => {
  assert.deepEqual(jpegSize(jpeg), { w: 8, h: 6, comps: 3 });
});

test("makePdf writes a valid PDF with correct cross-reference offsets", () => {
  const pdf = makePdf({ title: "Receipt (Kano)", pages: [{ jpeg, size: "a4", words: [{ s: "Total ₦5,000", x: 1, y: 1, h: 2 }] }, { jpeg, text: "# Page two\nHello" }] });
  const s = latin(pdf);
  assert.ok(s.startsWith("%PDF-1.4"));
  assert.ok(s.trimEnd().endsWith("%%EOF"));
  assert.match(s, /\/Count 2/);
  assert.match(s, /\/Title \(Receipt \\\(Kano\\\)\)/);
  assert.match(s, /3 Tr/); // invisible text layer
  const start = Number(/startxref\n(\d+)/.exec(s)[1]);
  assert.ok(s.slice(start).startsWith("xref"));
  const offs = [...s.slice(start).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
  offs.forEach((o, i) => assert.ok(s.slice(o).startsWith(`${i + 1} 0 obj`), `object ${i + 1} offset`));
});

test("makePdf refuses an empty document", () => {
  assert.throws(() => makePdf({ pages: [] }), /no pages/);
});

test("zipFiles and makeXlsx produce zip archives with the right parts", () => {
  const z = latin(zipFiles([["a.txt", "hello"], ["b.bin", new Uint8Array([1, 2, 3])]]));
  assert.ok(z.startsWith("PK\x03\x04")); assert.match(z, /a\.txt/); assert.match(z, /PK\x05\x06/);
  const x = latin(makeXlsx([{ name: "Sales: May/June", rows: [["Item", "Amount"], ["Rice", "12,500"], ["Code", "007"]] }]));
  assert.match(x, /xl\/worksheets\/sheet1\.xml/);
  assert.match(x, /<v>12500<\/v>/); // numbers stay numbers
  assert.match(x, /<t xml:space="preserve">007<\/t>/); // leading zeros kept as text
  assert.match(x, /name="Sales  May June"/); // characters Excel forbids in sheet names are removed
});

test("parseRanges understands ranges, single pages and open ends", () => {
  assert.deepEqual(parseRanges("1-3, 5, 8-", 9), [0, 1, 2, 4, 7, 8]);
  assert.deepEqual(parseRanges("2 to 3; 40", 5), [1, 2]);
  assert.deepEqual(parseRanges("", 5), []);
});

test("markdownTables finds tables and names them after the line above", () => {
  const t = markdownTables("## Fees\n| Item | Cost |\n|---|---|\n| Tuition | 50,000 |\n\ntext\n| a | b |\n| 1 | 2 |");
  assert.equal(t.length, 2); assert.equal(t[0].title, "Fees"); assert.deepEqual(t[0].rows, [["Item", "Cost"], ["Tuition", "50,000"]]);
});

test("pageImage accepts only JPEG/PNG/WebP data URLs of a sane size", () => {
  assert.deepEqual(pageImage("data:image/jpeg;base64,QUJD"), { mime: "image/jpeg", data: "QUJD" });
  assert.equal(pageImage("data:image/svg+xml;base64,QUJD"), null);
  assert.equal(pageImage("https://example.com/a.jpg"), null);
  assert.equal(pageImage("data:image/png;base64," + "A".repeat(2_400_001)), null);
  assert.ok(DOC_LANGS.includes("Hausa") && DOC_LANGS.includes("Arabic"));
});
