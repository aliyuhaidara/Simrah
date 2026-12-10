// v2.39: Simrah's on-phone reading engine (no AI).
import { test } from "node:test";
import assert from "node:assert/strict";
import { extract, kindOf, summarize, answer, relevant, report, wantsAnalysis } from "../public/js/chat/brain.js";
import { route, sampleSize, profit, parseInvoice, paperTopic } from "../public/js/chat/intents.js";

test("research and business sums run on the phone", () => {
  assert.match(sampleSize("sample size for 95% confidence, 5% margin"), /\*\*Sample size: 385\*\*/);
  assert.match(sampleSize("sample size for 95% confidence, 5% margin, population 2000"), /\*\*Sample size: 323\*\*/);
  assert.match(profit("profit if i buy at 4500 and sell at 6000, 20 pieces"), /Profit: ₦30,000/);
  assert.match(profit("profit if i buy at 4500 and sell at 6000, 20 pieces"), /Margin: \*\*25\.0%/);
  const inv = parseInvoice("Invoice for Amina Bello: 3 bags of rice at 45000, delivery 5000");
  assert.equal(inv.customer, "Amina Bello");
  assert.deepEqual(inv.items, [{ name: "bags of rice", qty: 3, price: 45000 }, { name: "delivery", qty: 1, price: 5000 }]);
  assert.equal(route("Invoice for Amina Bello: 3 bags of rice at 45000").kind, "make");
  assert.equal(paperTopic("find papers on malaria vaccines in children"), "malaria vaccines in children");
  assert.equal(route("find papers on malaria vaccines", { env: "research" }).kind, "papers");
  assert.notEqual(route("find papers on malaria vaccines", { env: "" })?.kind, "papers");
});

const RECEIPT = `BAYERO UNIVERSITY KANO
School Fees Receipt
Receipt No: BUK/2026/0451
Date: 14 November 2026
Paid by: Amina Yusuf
Email: amina.yusuf@example.com
Phone: 0803 123 4567

Tuition ₦45,000
Library ₦5,000
Total: ₦50,000

Payment must be confirmed by 30 November 2026. Keep this receipt until the payment is confirmed by the bursary.`;

const LETTER = `Dear Sir,

I am writing to complain about the leaking roof in my flat at 12 Zoo Road, Kano. The leak started on 3 March 2026 and has damaged my furniture and books.

I reported the problem twice by phone, but nobody has come to repair it. The rainy season is close, and the damage will get worse if nothing is done soon.

I kindly ask that the roof is repaired within two weeks. Please contact me on 08031234567 to arrange a visit.

Yours faithfully,
Musa Ibrahim`;

test("finds the details in a receipt", () => {
  const x = extract(RECEIPT);
  assert.ok(x.emails.includes("amina.yusuf@example.com"));
  assert.ok(x.phones.length === 1);
  assert.ok(x.dates.includes("14 November 2026") && x.dates.includes("30 November 2026"));
  assert.equal(x.total, "₦50,000");
  assert.ok(x.fields.some((f) => f.label === "Receipt No" && f.value === "BUK/2026/0451"));
  assert.equal(kindOf(RECEIPT), "receipt");
});

test("answers simple questions on the phone, and leaves hard ones to the AI", () => {
  assert.match(answer(RECEIPT, "What is the total?"), /₦50,000/);
  assert.match(answer(RECEIPT, "what is the receipt no"), /BUK\/2026\/0451/);
  assert.match(answer(RECEIPT, "list the dates"), /30 November 2026/);
  assert.match(answer(RECEIPT, "any emails?"), /amina\.yusuf@example\.com/);
  assert.equal(answer(LETTER, "Is the landlord legally required to fix this under Nigerian law?"), null);
});

test("summarises and reports without AI", () => {
  assert.equal(kindOf(LETTER), "letter");
  const s = summarize(LETTER, 3);
  assert.ok(s.length >= 2 && s.length <= 3);
  const r = report(LETTER, "letter.docx");
  assert.match(r, /letter/); assert.match(r, /Summary/); assert.match(r, /no AI used/);
  assert.ok(wantsAnalysis("summarize this") && wantsAnalysis("extract the key details") && !wantsAnalysis("hello"));
});

test("sends the AI only the passages that matter", () => {
  const long = Array.from({ length: 400 }, (_, i) => `Paragraph ${i} talks about farming, rainfall and markets in general terms.`).join("\n\n") + "\n\nThe warranty on the solar pump lasts five years from the date of purchase.";
  const r = relevant(long, "How long is the solar pump warranty?", 2000);
  assert.ok(r.length <= 2100);
  assert.match(r, /warranty on the solar pump lasts five years/);
});

test("a question with several parts gets every part from the phone", () => {
  const doc = "Invoice\nItem one 2,000\nTotal: N30,000\nContact sales@example.com for help.";
  const a = answer(doc, "What is the total and contact email?");
  assert.match(a, /N30,000/);
  assert.match(a, /sales@example\.com/);
  assert.match(report(doc, "x"), /looks like an? \*\*/);
});
