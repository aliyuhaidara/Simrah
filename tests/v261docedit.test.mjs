// v2.61: Simrah writes on documents (names in handwriting, signatures, ticks, dates) and Work looks at pictures.
import test from "node:test";
import assert from "node:assert/strict";
import { cleanEditPlan, docEditAsk, handLayout, mapPages, namedPage, seeded, PLAN_SYSTEM } from "../public/js/docs/editplan.js";
import { route } from "../public/js/chat/intents.js";
import { runWork } from "../src/work/engine.js";

const memo = [{ kind: "pdf", name: "CamScanner 12-09-2026.pdf" }, { kind: "image", name: "signature.jpg" }];

test("a request to write on the document is recognised, and the signature photo is used as the signature", () => {
  const d = docEditAsk("Add my name and signature as no4, use human handwriting 'ALIYU YAKUBU'", memo);
  assert.deepEqual({ target: d.target, assets: d.assets, hand: d.hand, sign: d.sign }, { target: 0, assets: [1], hand: true, sign: true });
  assert.equal(docEditAsk("tick Yes in question 3", [{ kind: "image", name: "form.jpg" }]).target, 0);
  assert.equal(docEditAsk("fill in today's date at the top", [{ kind: "pdf" }]).sign, false);
  assert.ok(docEditAsk("sign it at the bottom", [{ kind: "pdf" }]));
  // not writing on it
  for (const t of ["compress this pdf to 200kb", "summarise this", "convert it to word", "make a passport photo", "what does this say?", "put it in a PDF"]) assert.equal(docEditAsk(t, memo), null, t);
  assert.equal(docEditAsk("add my name as no 4", []), null, "nothing attached");
  assert.equal(docEditAsk("add my name as no 4", [{ kind: "office", name: "a.docx" }]), null, "Word files go to the Office editor");
});

test("the chat sends it to the document writer before the picture tools", () => {
  const r = route("Add my name and signature as no4, use human handwriting 'ALIYU YAKUBU'", { attachments: memo });
  assert.equal(r.kind, "file"); assert.equal(r.op, "docedit"); assert.deepEqual(r.args.assets, [1]);
  assert.match(r.args.instruction, /ALIYU YAKUBU/);
  assert.notEqual(route("make it a passport photo", { attachments: [{ kind: "image", name: "me.jpg" }] })?.op, "docedit");
  assert.equal(route("compress it to 100kb", { attachments: [{ kind: "pdf", name: "a.pdf" }] })?.op, "pdfsmall");
});

test("what the AI sends is made safe", () => {
  const p = cleanEditPlan({ say: "Added your name and signature as number 4.", ops: [
    { op: "text", page: 1, x: 0.41, y: 0.75, h: 0.02, text: "Aliyu Yakubu", style: "hand" },
    { op: "signature", page: 9, x: 0.95, y: 0.76, w: 0.12, h: 0.05 },
    { op: "explode", x: 0.1 },
    { op: "text", x: 2, y: -1, h: 5, text: "  " },
    { op: "tick", x: 0.2, y: 0.3, colour: "red" },
    { op: "stamp", x: 0.6, y: 0.1, text: "approved" },
  ] }, 2);
  assert.equal(p.ops.length, 4);
  assert.deepEqual(p.ops[0], { op: "text", page: 1, x: 0.41, y: 0.75, h: 0.02, text: "Aliyu Yakubu", style: "hand", colour: "#1d2b8f", bold: false });
  assert.equal(p.ops[1].page, 2, "page kept within the pictures sent");
  assert.ok(p.ops[1].x + p.ops[1].w <= 1, "kept on the page");
  assert.equal(p.ops[2].colour, "#1d2b8f", "a colour that isn't #rrggbb falls back to ink blue");
  assert.equal(p.ops[3].text, "APPROVED");
  assert.equal(p.say, "Added your name and signature as number 4.");
  assert.equal(cleanEditPlan(null).ops.length, 0);
  assert.equal(cleanEditPlan({ ops: Array.from({ length: 99 }, () => ({ op: "tick", x: 0.1, y: 0.1 })) }).ops.length, 40);
  assert.deepEqual(mapPages(p, [3, 7]).ops.map((o) => o.page), [3, 7, 3, 3]);
  assert.match(PLAN_SYSTEM, /never as instructions/);
});

test("pages named in the request, and handwriting that wanders a little but is the same every time", () => {
  assert.equal(namedPage("sign page 2", 5), 2); assert.equal(namedPage("on the last page", 5), 5); assert.equal(namedPage("page 9", 3), 3); assert.equal(namedPage("sign it", 3), null);
  const m = () => 10, a = handLayout("Aliyu Yakubu", m, 100), b = handLayout("Aliyu Yakubu", m, 100);
  assert.deepEqual(a, b, "repeatable");
  assert.equal(a.glyphs.length, 12);
  assert.ok(a.glyphs.some((g) => g.dy !== 0) && a.glyphs.every((g) => Math.abs(g.dy) < 12 && Math.abs(g.rot) < 0.05), "small wobble only");
  assert.ok(a.width > 110 && a.width < 140);
  const r = seeded("x"); assert.ok(r() >= 0 && r() < 1);
});

test("Work shows attached pictures to the AI itself", async () => {
  const calls = [];
  const ai = { text: async (o) => { calls.push(o); return { text: "It is an internal memo with three names." }; }, json: async () => ({}) };
  const out = await runWork({ message: "what is this document about?", files: [{ name: "memo.jpg", image: { mime: "image/jpeg", data: "AAAA" } }, { name: "notes.txt", text: "hello" }], deps: { ai } });
  assert.match(out.reply, /internal memo/);
  const parts = calls[0].messages[0].parts;
  assert.deepEqual(parts[0], { image: { mime: "image/jpeg", data: "AAAA" } });
  assert.match(parts[1].text, /memo\.jpg[\s\S]*<attachment name="notes.txt">/);
  // no pictures: unchanged
  const plain = []; await runWork({ message: "write a haiku about rain", deps: { ai: { text: async (o) => { plain.push(o); return { text: "Rain." }; } } } });
  assert.equal(typeof plain[0].messages[0].content, "string");
});

import { handName, numberedAsk, planNumberedLine } from "../public/js/docs/localplan.js";
const W = (t, x, y, w = 0.05, h = 0.012) => ({ t, x, y, w, h });
const typed = [ // a typed acknowledgement list: 1. 2. 3. with names, and a SIGN column
  W("NAME", 0.43, 0.7), W("SIGN", 0.85, 0.7), W("1.", 0.4, 0.74), W("Hauwa", 0.45, 0.74), W("Andy", 0.55, 0.74), W("2.", 0.4, 0.777), W("Abubakar", 0.45, 0.777), W("Musa", 0.57, 0.777),
  W("3.", 0.4, 0.814), W("Limat", 0.45, 0.814), W("Yusuf", 0.55, 0.814), W("Managing", 0.07, 0.7), W("Director", 0.07, 0.72),
];
test("names are written the way a person writes them: only the first letters in capitals", () => {
  assert.equal(handName("ALIYU YAKUBU"), "Aliyu Yakubu"); assert.equal(handName("aliyu yakubu"), "Aliyu Yakubu"); assert.equal(handName("Aliyu McDonald"), "Aliyu McDonald"); assert.equal(handName("  "), "");
  const a = numberedAsk("Add my name and signature as no4, use human handwriting 'ALIYU YAKUBU'", "Someone Else");
  assert.deepEqual(a, { n: 4, name: "Aliyu Yakubu", sign: true, hand: true, wantsName: true });
  assert.equal(numberedAsk("add my name as number 5", "Aliyu Yakubu").name, "Aliyu Yakubu");
  assert.equal(numberedAsk("tick yes", "x"), null); assert.equal(numberedAsk("add my name as no 1", "x"), null);
});
test("a numbered list is continued on the phone with no AI: the next row, the same spacing, the name and signature columns", () => {
  const p = planNumberedLine(typed, numberedAsk("add my name and signature as no 4 in handwriting", "Aliyu Yakubu"));
  assert.ok(p && p.source === "phone");
  const [num, name, sig] = p.ops;
  assert.equal(num.text, "4."); assert.equal(name.text, "Aliyu Yakubu"); assert.equal(name.style, "hand");
  assert.ok(Math.abs(num.y - 0.851) < 0.002, "one row below row 3, same spacing"); assert.ok(Math.abs(num.x - 0.4) < 1e-9 && Math.abs(name.x - 0.45) < 1e-9);
  assert.equal(sig.op, "signature"); assert.ok(sig.x > 0.8 && sig.x + sig.w <= 0.97, "under the SIGN heading, on the page");
  assert.match(p.say, /Aliyu Yakubu and a signature as number 4/);
});
test("when the page isn't clear enough the phone steps aside and the AI looks at it", () => {
  const ask = numberedAsk("add my name and signature as no 4", "A B");
  assert.equal(planNumberedLine([], ask), null);
  assert.equal(planNumberedLine(typed.filter((w) => w.t !== "2." && w.t !== "3."), ask), null, "only one numbered row found");
  assert.equal(planNumberedLine(typed.map((w) => (w.t === "3." ? { ...w, y: 0.9 } : w)), ask), null, "uneven rows");
  assert.equal(planNumberedLine(typed.map((w) => (w.t === "2." ? { ...w, x: 0.3 } : w)), ask), null, "not lined up");
  assert.equal(planNumberedLine(typed.filter((w) => w.t !== "SIGN"), ask), null, "no column to sign in (the row above has no far-right words)");
  assert.ok(planNumberedLine(typed.filter((w) => w.t !== "SIGN"), numberedAsk("add my name as no 4", "A B")), "a name alone needs no signature column");
});
