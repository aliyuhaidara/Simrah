// v2.40: Simrah's own writing, spreadsheet and slide engines (no AI), and the advanced Excel functions.
import { test } from "node:test";
import assert from "node:assert/strict";
import { workbook } from "../public/js/docs/sheetcalc.js";
import { edit, draft, fixText, writeLocal } from "../public/js/docs/writebrain.js";
import { sheetCommand } from "../public/js/docs/sheetbrain.js";
import { buildDeck, deckFromText, slideCommand, flatDeck } from "../public/js/docs/slidesbrain.js";

const val = (cells, ref) => { const v = workbook([{ name: "S", cells }]).value(0, ref); return v?.code ?? v; };

test("advanced Excel functions", () => {
  const c = { A1: "North", B1: "100", A2: "South", B2: "200", A3: "North", B3: "50" };
  assert.equal(val({ ...c, D1: '=SUMIFS(B1:B3,A1:A3,"North")' }, "D1"), 150);
  assert.equal(val({ ...c, D1: '=COUNTIFS(A1:A3,"North",B1:B3,">60")' }, "D1"), 1);
  assert.equal(val({ ...c, D1: '=XLOOKUP("South",A1:A3,B1:B3)' }, "D1"), 200);
  assert.equal(val({ ...c, D1: "=SUMPRODUCT(B1:B3,B1:B3)" }, "D1"), 52500);
  assert.equal(val({ ...c, D1: "=LARGE(B1:B3,2)" }, "D1"), 100);
  assert.equal(val({ ...c, D1: "=RANK(100,B1:B3)" }, "D1"), 2);
  assert.equal(val({ ...c, D1: '=TEXTJOIN(", ",TRUE,A1:A3)' }, "D1"), "North, South, North");
  assert.equal(val({ D1: '=TEXT(DATE(2026,3,5),"dd mmm yyyy")' }, "D1"), "05 March yyyy".replace("March", "Mar").replace("yyyy", "2026"));
  assert.equal(val({ D1: '=TEXT(0.256,"0.0%")' }, "D1"), "25.6%");
  assert.equal(val({ D1: '=DATEDIF(DATE(2020,1,15),DATE(2026,3,5),"Y")' }, "D1"), 6);
  assert.equal(Math.round(val({ D1: "=PMT(0.02,12,-100000)" }, "D1")), 9456);
  assert.equal(val({ D1: '=SUBSTITUTE("a-b-c","-","/")' }, "D1"), "a/b/c");
  assert.equal(val({ D1: '=IFS(5>10,"big",5>1,"mid",TRUE,"small")' }, "D1"), "mid");
});

test("writing engine fixes, formalises and restructures without AI", () => {
  const f = fixText("i recieve teh letter yesterday and  i dont know wich one is right");
  assert.match(f.text, /^I received the letter yesterday and I don't know which one is right\.$/);
  assert.match(edit("make it formal", "I can't come, thanks. Hey guys, we gonna start soon!").md, /cannot come.*thank you.*Hello everyone.*going to/i);
  assert.equal(edit("make this a bullet list", "milk\nbread\neggs").md, "- milk\n- bread\n- eggs");
  assert.equal(edit("number the lines", "a\nb").md, "1. a\n2. b");
  assert.equal(edit("remove duplicate lines", "a\nb\na").md, "a\nb");
  assert.equal(edit("sort A to Z", "pear\napple").md, "apple\npear");
  assert.equal(edit("replace cat with dog", "cat and Cat").md, "dog and dog");
  assert.match(edit("make a table", "Item, Price\nRice, 500").md, /\| Item \| Price \|\n\| --- \| --- \|\n\| Rice \| 500 \|/);
  assert.equal(edit("improve the writing and add flair", "hello there"), null);
});

const mk = () => ({ rows: 60, cols: 12, widths: {}, fmt: {}, cells: { A1: "Region", B1: "Sales", C1: "Cost", A2: "North", B2: "1000", C2: "600", A3: "South", B3: "2500", C3: "1500", A4: "North", B4: "500", C4: "200", A5: "East", B5: "800", C5: "900" } });
const num = (s, ref) => { const v = workbook([s]).value(0, ref); return v?.code ?? v; };

test("sheet engine writes formulas from plain words", () => {
  let s = mk(), r = sheetCommand("what is the total of sales", s);
  assert.match(r.say, /4,800/); assert.equal(s.cells.B7, undefined);
  r = sheetCommand("add a total row", s); assert.equal(num(s, "B7"), 4800); assert.equal(num(s, "C7"), 3200);
  s = mk(); r = sheetCommand("add a column Profit = Sales - Cost", s);
  assert.equal(s.cells.D1, "Profit"); assert.equal(s.cells.D2, "=B2-C2"); assert.equal(num(s, "D3"), 1000); assert.equal(num(s, "D5"), -100);
  s = mk(); sheetCommand("total of sales by region", s);
  assert.equal(s.cells.E1, "Region"); assert.equal(num(s, "F2"), 1500); assert.equal(num(s, "F3"), 2500);
  s = mk(); sheetCommand("add a column Share as percentage of total sales", s); // percent-of-total phrase
  s = mk(); sheetCommand("sort by sales largest first", s); assert.equal(s.cells.B2, "2500"); assert.equal(s.cells.A2, "South");
  s = mk(); sheetCommand("highlight sales greater than 900 in green", s); assert.ok(s.fmt.B2?.bg && s.fmt.B3?.bg && !s.fmt.B4?.bg);
  s = mk(); sheetCommand("highlight negative", s);
  s = mk(); sheetCommand("remove duplicates", s); assert.equal(Object.keys(s.cells).length, 15);
  s = mk(); sheetCommand("format sales as money", s); assert.equal(s.fmt.B3.f, "money");
});

test("sheet engine builds templates and teaches functions", () => {
  const s = mk(); sheetCommand("create a loan schedule for 120000 at 5% for 6 months", { ...s, cells: {} });
  const t = { rows: 60, cols: 12, cells: {}, fmt: {}, widths: {} };
  const r = sheetCommand("create a loan schedule for 120000 at 5% for 6 months", t); assert.ok(r.wrote);
  assert.equal(num(t, "B4") > 20000 && num(t, "B4") < 24000, true); assert.ok(Math.abs(num(t, "E12")) < 0.01);
  const g = { rows: 60, cols: 12, cells: {}, fmt: {}, widths: {} }; sheetCommand("make a gradebook", g); g.cells.B2 = "15"; g.cells.C2 = "16"; g.cells.D2 = "50"; assert.equal(num(g, "F2"), "A");
  assert.match(sheetCommand("how do I use vlookup", mk()).say, /VLOOKUP\(find/);
  assert.equal(sheetCommand("make this into a song lyric about bananas", mk()), null);
});

const TH = { simrah: { name: "Simrah" }, midnight: { name: "Midnight" }, corporate: { name: "Corporate" }, ocean: { name: "Ocean" } };
test("slide engine plans decks, builds from text and edits", () => {
  const d = buildDeck("make a 6 slide presentation on malaria awareness for market women");
  assert.equal(d.kind, "health"); assert.equal(d.slides.length, 6); assert.match(d.slides[0].title, /Malaria Awareness/); assert.equal(d.slides[0].layout, "title");
  assert.equal(buildDeck("create a presentation about my thesis defence").kind, "defence");
  const t = deckFromText("# Farming in Kano\n\nKano farmers grow millet, sorghum and groundnuts. Most farms are small. Rainfall decides the harvest each year.\n\n# Problems\n\nPrices fall at harvest time. Storage is poor and pests destroy grain. Roads to markets are bad.");
  assert.ok(t.slides.length >= 4); assert.equal(t.slides.at(-1).layout, "thanks");
  const deck = { theme: "simrah", slides: [{ id: "a", layout: "title", title: "Hello", body: "", notes: "" }, { id: "b", layout: "bullets", title: "Points", body: "one\ntwo", notes: "" }] };
  let r = slideCommand("add a slide with big numbers titled results", deck, { i: 1, themes: TH }); assert.equal(deck.slides[2].layout, "stats"); assert.equal(deck.slides[2].title, "Results");
  r = slideCommand("use a dark theme", deck, { i: 0, themes: TH }); assert.equal(deck.theme, "midnight");
  r = slideCommand("move this slide up", deck, { i: 2, themes: TH }); assert.equal(deck.slides[1].title, "Results");
  r = slideCommand("write speaker notes for all slides", deck, { i: 0, themes: TH }); assert.ok(deck.slides.every((s) => s.notes));
  assert.equal(slideCommand("write a poem about the sea on slide 2", deck, { i: 0, themes: TH }), null);
  assert.equal(flatDeck({ slides: [{ layout: "stats", title: "x", body: "95% | Happy" }] }).slides[0].body, "95% — Happy");
});

test("drafts letters and documents from a few words", () => {
  const d = draft("write a resignation letter, my name is aisha bello, I work at Zenith Bank as a cashier, leaving 30 April 2027");
  assert.match(d.title, /Resignation/);
  assert.match(d.md, /Aisha Bello/);
  assert.match(d.md, /cashier/);
  assert.match(d.md, /30 April 2027/);
  assert.ok(draft("make meeting minutes").md.includes("Action points"));
  assert.ok(draft("write a lesson plan on fractions").md.includes("fractions"));
  assert.equal(draft("tell me a joke about chickens in the market today"), null);
  assert.ok(writeLocal("write a cover letter for the cashier job", "").md.includes("Hiring Manager"));
});
