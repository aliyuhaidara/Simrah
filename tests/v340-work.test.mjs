// v3.4: Simrah Work and her documents with the AI switched off. Every figure is worked out again here in plain JavaScript,
// apart from her own engine, and compared with what she says.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import * as C from "../public/js/work/core.js";
import { answers, author, fillIn } from "../public/js/docs/author.js";
import { mayBeDocument } from "../public/js/docs/drafted.js";
import { summarize } from "../public/js/chat/brain.js";
import { runWork } from "../src/work/engine.js";
import { splitTasks } from "../src/work/planner.js";
import { fxAnswer } from "../src/chatFree.js";

let E, r = 11; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, pick = (a) => a[Math.floor(rnd() * a.length)], D0 = Date.UTC(2025, 0, 3), DAY = 864e5, iso = (d) => new Date(d).toISOString().slice(0, 10);
const N = (v, d = 2) => v.toLocaleString("en-US", { maximumFractionDigits: d }), sum = (L, f) => L.reduce((a, x) => a + f(x), 0), by = (L, k, f) => { const m = {}; for (const x of L) m[k(x)] = (m[k(x)] || 0) + f(x); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
const S = Array.from({ length: 420 }, (_, i) => { const q = 1 + Math.floor(rnd() * 12), u = pick([1500, 2200, 4800, 12500]); return { date: iso(D0 + Math.floor(i * 1.2) * DAY), branch: pick(["Kano", "Kaduna", "Abuja", "Jos"]), product: pick(["Rice", "Beans", "Oil", "Sugar"]), customer: pick(["Musa Stores", "Grace Ventures", "Al-Amin Ltd", "Chidi & Sons"]), q, amount: q * u }; });
const sales = [["Date", "Branch", "Product", "Customer", "Qty", "Amount"], ...S.map((x) => [x.date, x.branch, x.product, x.customer, x.q, x.amount])];
const P = Array.from({ length: 80 }, (_, i) => ({ n: `Pupil ${i + 1}`, c: pick(["SS1", "SS2"]), m: 30 + Math.floor(rnd() * 65), e: 30 + Math.floor(rnd() * 65) }));
const marks = [["Student", "Class", "Maths", "English"], ...P.map((x) => [x.n, x.c, x.m, x.e])];
const B = Array.from({ length: 40 }, (_, i) => { const a = 20000 + Math.floor(rnd() * 400000); return { c: pick(["Musa Stores", "Grace Ventures", "Al-Amin Ltd"]), due: D0 + (i * 6 + 30) * DAY, a, p: i % 3 ? a : 0 }; });
const debts = [["Customer", "Invoice No", "Due Date", "Amount", "Paid"], ...B.map((x, i) => [x.c, `INV-${100 + i}`, iso(x.due), x.a, x.p])];
const say = (rows, q, before = "") => { const t = C.tablesFrom(E, [{ name: "table", rows }]), p = C.plan(E, t, before ? C.followed(E, t, before, q) || q : q), w = C.work(E, p); return w.items.map((x) => `${x.title} ${x.lead} ${JSON.stringify(x.table?.rows || "")}`).join(" ").replace(/\*\*/g, ""); };
before(async () => { E = await C.loadEngines(); });

test("plain questions about a table are answered with the right figure", () => {
  const kano = S.filter((x) => x.branch === "Kano"), has = (q, ...want) => { const a = say(sales, q); for (const w of want) assert.ok(a.includes(w), `${q}: wanted ${w}, said ${a.slice(0, 300)}`); };
  has("what is the total amount", N(sum(S, (x) => x.amount)));
  has("total amount for Kano", N(sum(kano, (x) => x.amount)));
  has("average amount", N(sum(S, (x) => x.amount) / S.length));
  has("total for rice only", N(sum(S.filter((x) => x.product === "Rice"), (x) => x.amount)));
  has("how many sales above 50,000", N(S.filter((x) => x.amount > 50000).length));
  has("who is our best customer", by(S, (x) => x.customer, (x) => x.amount)[0][0], N(by(S, (x) => x.customer, (x) => x.amount)[0][1]));
  has("worst branch", by(S, (x) => x.branch, (x) => x.amount).at(-1)[0]);
  has("which product sells most in Kano", by(kano, (x) => x.product, (x) => x.amount)[0][0]);
  has("sales in March 2025", N(sum(S.filter((x) => x.date.startsWith("2025-03")), (x) => x.amount)));
  has("how many customers do we have", "4");
  const kd = sum(S.filter((x) => x.branch === "Kaduna"), (x) => x.amount); has("compare Kano and Kaduna", N(sum(kano, (x) => x.amount)), N(kd));
  const month = by(S, (x) => x.date.slice(0, 7), (x) => x.amount)[0]; has("best month", N(month[1]));
});
test("marks and debts", () => {
  const fail = P.filter((x) => x.m < 40).length, top = [...P].sort((a, b) => b.m + b.e - a.m - a.e)[0], owed = sum(B, (x) => x.a - x.p);
  assert.ok(say(marks, "how many failed maths").includes(String(fail))); assert.ok(say(marks, "who came first").includes(top.n));
  assert.ok(say(marks, "average score in english").includes(N(sum(P, (x) => x.e) / P.length)));
  assert.ok(say(debts, "how much is unpaid").includes(N(owed)), say(debts, "how much is unpaid").slice(0, 200));
  const most = by(B, (x) => x.c, (x) => x.a - x.p)[0]; assert.ok(say(debts, "who owes me the most").includes(most[0]));
  assert.ok(say(debts, "aged debtors").includes(N(owed)), "money already paid is not counted as owing");
});
test("a follow-up keeps the question before it", () => {
  const f = (b) => N(sum(S.filter((x) => x.branch === b), (x) => x.amount));
  assert.ok(say(sales, "and Jos?", "total amount for Kano").includes(f("Jos"))); assert.ok(say(sales, "what about Abuja", "total amount for Kano").includes(f("Abuja")));
});
test("a very long sheet is worked through, not refused", () => {
  const big = [["Date", "Branch", "Amount"]]; let total = 0; for (let i = 0; i < 130000; i++) { const v = (i * 7919) % 9973; total += v; big.push([iso(D0 + (i % 700) * DAY), ["Kano", "Jos", "Abuja"][i % 3], v]); }
  assert.ok(say(big, "what is the total amount").includes(N(total)));
});

const now = new Date(2026, 11, 27, 10), who = { name: "Aisha Bello", phone: "0800 000 0000" }, wr = (q) => author(q, { who, now });
test("documents are written from the facts, with sums and dates worked out", () => {
  const inv = wr("invoice for Musa Stores: 3 bags of rice at 45000, 2 cartons of oil at 30000, VAT 7.5%"); assert.match(inv.md, /209,625/); assert.match(inv.md, /Two hundred and nine thousand,? six hundred and twenty[- ]five/i); assert.ok(inv.exact && inv.bill);
  const lv = wr("apply for sick leave of 5 days from tomorrow"); assert.match(lv.md, /Monday, 28 December 2026 to Friday, 1 January 2027[\s\S]*resume duty on Monday, 4 January 2027/); assert.ok(lv.exact);
  const m = wr("Write a memo to heads of department that the budget meeting will hold on Tuesday 5 January 2027 at 10am in the conference room"); assert.match(m.md, /\*\*To:\*\* Heads of department[\s\S]*Subject:\*\* Budget meeting[\s\S]*5 January 2027 at 10am in the conference room/);
  const mn = wr("write minutes of the PTA meeting held on 5 December 2026 at 4pm. Present: Ali, Bola. Discussed: school fees. Agreed to repair the roof by Friday. Ali will call the engineer."); assert.match(mn.md, /Saturday, 5 December 2026[\s\S]*## 3\. Decisions\s+1\. Agreed to repair the roof[\s\S]*Call the engineer \| Ali/);
  const b = wr("make a budget for a wedding of 2 million naira"), R = b.sheets[0].rows.slice(1, -1); assert.equal(sum(R, (x) => x[2]), 2_000_000); assert.match(b.sheets[0].rows.at(-1)[2], /^=SUM/);
  const pl = wr("make a work plan for a polio campaign of 6 weeks starting 1 February 2027"); assert.match(pl.md, /1 February 2027 to 14 March 2027/); assert.match(pl.title, /polio campaign$/);
  assert.match(wr("write a letter to the bank manager requesting a statement of account from January to December 2026").md, /from January to December 2026\./);
  assert.match(wr("write a letter asking the council to repair the borehole in our street because it has been broken for 2 months").md, /The Council[\s\S]*REQUEST TO REPAIR THE BOREHOLE/);
  assert.match(wr("write a letter to my landlord Alhaji Sani asking for 2 months extension because my salary is late").md, /Dear Alhaji Sani,[\s\S]*Yours sincerely/);
  assert.match(wr("Write a proposal for solar power for a clinic at 3.5 million naira").md, /₦3,500,000/);
  assert.match(wr("write an essay on corruption in Nigeria").md, /## Introduction[\s\S]*## Causes[\s\S]*## Effects[\s\S]*## Conclusion/);
  assert.ok(wr("slides on photosynthesis").slides.length >= 6); assert.match(wr("write congratulations to Fatima on her promotion").md, /Fatima/); assert.match(wr("text my boss that i am sick today").md, /I am sick today/);
  for (const q of ["what is a memo", "how do I write a resignation letter", "explain the difference between a memo and a letter", "I plan to travel tomorrow", "write an essay on my best friend"]) assert.equal(wr(q), null, q);
});
test("nothing is made up: what she was not told stays in brackets, and is filled in when she is told", () => {
  const d = wr("write minutes of the meeting. Agreed to buy a generator."); assert.ok(d.blanks.includes("[venue]") && d.blanks.includes("[time]"));
  const A = (t, b) => Object.fromEntries(answers(t, b));
  assert.deepEqual(A("the venue is the town hall and the time is 10am", d.blanks), { "[venue]": "the town hall", "[time]": "10am" });
  assert.deepEqual(A("Aisha Bello, Zenith Bank, 0123456789", ["[account name]", "[bank]", "[account number]"]), { "[account name]": "Aisha Bello", "[bank]": "Zenith Bank", "[account number]": "0123456789" });
  assert.deepEqual(A("12 Zoo Road, Kano", ["[Your address]"]), { "[Your address]": "12 Zoo Road, Kano" });
  for (const q of ["what is the capital of Kano?", "thanks", "write a memo to staff", "explain photosynthesis", "I am tired"]) assert.deepEqual(A(q, ["[venue]"]), {}, q);
  assert.equal(fillIn("[Your name], [Date]", { who, now }), "Aisha Bello, 27 December 2026");
  assert.ok(mayBeDocument("write an essay on malaria")); assert.ok(!mayBeDocument("who won the match"));
});
test("Simrah Work with the AI off: files are written, and the AI is asked only for what needs it", async () => {
  const off = (message, files = []) => runWork({ message, files, deps: { ai: null, who, now: () => now }, policy: {} }); let calls = 0;
  const on = (message) => runWork({ message, deps: { who, now: () => now, ai: { text: async () => { calls++; return { text: "from the AI" }; }, json: async () => { calls++; return { title: "AI", markdown: "a document written by the AI for you" }; } } }, policy: {} });
  const a = await off("Do these:\n1. write a memo to staff that the office closes on Friday\n2. Summarise this: The council met on Monday. It approved the new market. Traders will pay 5000 naira a month. The old market will close in June. Residents asked for better roads.\n3. what is 15% of 24000");
  assert.deepEqual(a.tasks.map((t) => t.status), ["done", "done", "done"]); assert.equal(a.files[0].kind, "doc"); assert.match(a.reply, /The council met on Monday\. It approved the new market/); assert.match(a.reply, /3,600/);
  assert.equal((await off("make a budget for a wedding of 2 million naira in excel")).files[0].kind, "sheet"); assert.equal((await off("slides on photosynthesis")).files[0].kind, "deck");
  assert.match((await off("write minutes of the PTA meeting from the attached notes", [{ name: "n.txt", text: "Present: Ali and Bola. Fees were discussed. Agreed to paint the hall." }])).files[0].markdown, /Agreed to paint the hall/);
  await assert.rejects(off("explain quantum entanglement in detail"), /needs Simrah's AI/);
  assert.equal((await on("invoice for Musa Stores: 3 bags of rice at 45000")).files[0].kind, "doc"); assert.equal(calls, 0, "an invoice needs no AI"); await on("write a memo to all staff about the party"); assert.equal(calls, 1);
  assert.equal(splitTasks("1. what is 5 + 5\n2. Summarise this: The council met on Monday and approved the market.")[1].after, ""); assert.equal(splitTasks("1. what is 5 + 5\n2. turn it into words")[1].after, "t1");
});
test("an amount in naira is not a question about the dollar", () => {
  assert.equal(fxAnswer("make a budget for a wedding of 2 million naira"), null); assert.match(fxAnswer("convert 50,000 naira to dollars") || "", /≈/); assert.match(fxAnswer("how much is $50 in naira") || "", /≈/);
  assert.match(summarize("The council met on Monday. It approved the new market. Traders will pay 5000 naira a month. The old market will close in June. Residents asked for better roads.", 3).join(" "), /^The council met/);
});
