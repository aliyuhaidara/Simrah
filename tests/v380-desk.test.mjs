import test from "node:test";
import assert from "node:assert/strict";
import { deskAnswer, actionItems, diffWords } from "../public/js/mind/desk.js";
import { mindAnswer } from "../public/js/mind/index.js";
import { draftDoc } from "../public/js/chat/local.js";
import { answersAlone, toolAnswer } from "../src/chatFree.js";

test("v3.8: Excel formulas use the columns and words asked for", () => {
  assert.match(deskAnswer('excel formula to sum column D if column C is "Approved"').md, /=SUMIF\(C:C,"Approved",D:D\)/);
  assert.match(deskAnswer("how do I count duplicate names in excel").md, /=COUNTIF\(\$A:\$A,A2\)/);
  assert.match(deskAnswer("formula to calculate age from date of birth in excel").md, /DATEDIF/);
  for (const q of ["why is my excel formula giving an error", "what is a formula one car", "build a macro in excel to email people"]) assert.equal(deskAnswer(q), null, q);
});
test("v3.8: common regex and SQL, and nothing when unsure", () => {
  const rx = new RegExp(/```regex\n(.*)\n```/.exec(deskAnswer("write a regex for Nigerian phone numbers").md)[1]);
  assert.ok(rx.test("08031234567") && rx.test("+2348031234567") && !rx.test("12345"));
  assert.match(deskAnswer("write an sql query to find duplicate account numbers").md, /GROUP BY account_no\s+HAVING COUNT\(\*\) > 1/);
  assert.equal(deskAnswer("write a regex for phone and email"), null);
  assert.equal(deskAnswer("explain this sql query to me"), null);
});
test("v3.8: action items, comparing texts and status reports", () => {
  const items = actionItems("Aliyu to fix the server by Friday. Musa will call the vendor tomorrow. We discussed lunch.");
  assert.deepEqual(items.map((x) => [x.who, x.due.toLowerCase()]), [["Aliyu", "friday"], ["Musa", "tomorrow"]]);
  assert.match(deskAnswer("extract action items from: Aliyu to fix the server by Friday. Musa will call the vendor tomorrow.").md, /\| Aliyu \|/);
  assert.equal(diffWords("the cat sat", "the cat sits").same, 2);
  assert.match(deskAnswer("compare these two texts: the cat sat | the cat sits").md, /~~sat~~ \*\*sits\*\*/);
  assert.match(deskAnswer("write a status report: done server upgrade; next firewall; blocker no budget").md, /## Done\n- Server upgrade/);
});
test("v3.8: starter documents, only when one is asked for", () => {
  assert.match(deskAnswer("swot analysis for a microfinance bank").md, /# SWOT analysis: Microfinance bank/);
  assert.match(deskAnswer("write an incident report: core banking was down for 2 hours").md, /\*\*Incident:\*\* Core banking was down for 2 hours/);
  for (const q of ["what is a swot analysis", "explain risk assessment", "write a detailed project plan using the attached notes"]) assert.equal(deskAnswer(q), null, q);
  assert.equal(draftDoc("write an email asking for payment of an overdue invoice")?.title, "Payment reminder");
});
test("v3.8: her mind and her Work tools answer in chat without the AI", () => {
  assert.equal(mindAnswer("excel formula to rank scores", {}).how, "excel formula");
  assert.match(toolAnswer("roll 2 dice").how, /^tool: generate/);
  assert.equal(toolAnswer("why is the sky blue"), null);
  assert.ok(answersAlone("create a password policy"));
  assert.ok(!answersAlone("tell me a story about a lion who learns to code"));
});
