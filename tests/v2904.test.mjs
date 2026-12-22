import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.DATA_DIR ||= mkdtempSync(join(tmpdir(), "simrah-t4-"));

test("winback: an email for a Muslim university student has a Deen part and own-kind features; a trader gets none", async () => {
  const { composeWinback, winbackSettings, unsubscribe, unsubscribeLink } = await import("../src/winback.js");
  const s = winbackSettings();
  const muslim = composeWinback({ id: "u_1", name: "Aisha Bello", profile: JSON.stringify({ role: "university", religion: "islam", programme: "Biochemistry" }) }, 9, s);
  assert.match(muslim.subject, /Aisha/); assert.match(muslim.html, /My Deen/); assert.match(muslim.html, /for Biochemistry/); assert.match(muslim.text, /Unsubscribe: http/);
  assert.ok(muslim.sections.features.length === 4 && muslim.sections.muslim);
  const trader = composeWinback({ id: "u_2", name: "Chidi", profile: JSON.stringify({ role: "self-employed", religion: "christianity", industry: "fashion" }) }, 14, s);
  assert.ok(!/My Deen/.test(trader.html)); assert.match(trader.html, /business tools/i); assert.ok(!trader.sections.features.some((f) => /Qur'an|Deen/.test(f)));
  // unsubscribe: a wrong token is refused
  assert.throws(() => unsubscribe("u_1", "nope"), /isn't valid/);
  assert.match(unsubscribeLink("u_1"), /u=u_1&t=/);
});

test("winback: admin wording is used, and bad feature links are dropped", async () => {
  const { saveWinback, composeWinback, resetWinback } = await import("../src/winback.js");
  const s = saveWinback({ subject: "Hey {name}, {days} days!", features: [{ title: "Good", text: "x", path: "/games" }, { title: "Bad", text: "x", path: "//evil.com" }], intro: "Custom intro for {app}" });
  assert.equal(s.features.length, 1);
  const m = composeWinback({ id: "u_3", name: "Zainab K", profile: "{}" }, 12, s);
  assert.equal(m.subject, "Hey Zainab, 12 days!"); assert.match(m.html, /Custom intro/);
  resetWinback();
});

test("simchat apps, calls, notifications, background download and the mic: wiring", () => {
  const r = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const msgs = r("public/js/views/messages.js") + r("public/js/simchat/conversation.js"), calls = r("public/js/calls.js"), cs = r("src/calls.js"), sw = r("public/sw.js"), ui = r("public/js/pocket/ui.js"), next = r("public/js/next/chat.js");
  assert.match(msgs, /setText = \(v\) => \{ ta\.value = v; grow\(\); sync\(\)/); // the mic comes back after sending
  assert.match(msgs, /appsSheet\(/); assert.match(msgs, /inviteCard\(f, m\)/); assert.match(msgs, /clearShade\(/);
  assert.match(cs, /calleeIce/); assert.match(cs, /\/api\/calls\/poll/); assert.match(calls, /api\/calls\/poll\?after=/); assert.match(calls, /toggleSpeaker/); assert.match(calls, /armConnect/);
  assert.match(sw, /backgroundfetchsuccess/); assert.match(sw, /skipIfOpen/); assert.match(sw, /answer=1/); assert.match(ui, /bgDownload/);
  assert.match(next, /export function todayEl\(\) \{ return null; \}/);
  assert.match(r("src/messages.js"), /closeAfter: 1/);
});

import { readFileSync as rf } from "node:fs";
test("reminders ring: repeating push, in-app alarm, Qur'an together mode", () => {
  const ring = rf(new URL("../src/reminderRing.js", import.meta.url), "utf8");
  assert.match(ring, /urgency: "high"/); assert.match(ring, /setInterval/); assert.match(ring, /snoozeRing/);
  assert.match(rf(new URL("../src/simrahNext.js", import.meta.url), "utf8"), /startRing\(user\.id, r\.text\)/);
  assert.match(rf(new URL("../public/js/main.js", import.meta.url), "utf8"), /initReminderRing/);
  assert.match(rf(new URL("../src/simRooms.js", import.meta.url), "utf8"), /QURAN_MODES = \["listen", "read", "recite", "together"\]/);
});

test("win-back email carries promotional exams for professionals only", async () => {
  const { composeWinback, winbackSettings } = await import("../src/winback.js");
  const s = winbackSettings();
  const pro = composeWinback({ id: "p1", name: "Ada Obi", profile: JSON.stringify({ role: "professional", certification: "ACCA" }) }, 10, s);
  assert.match(pro.text, /PRACTICE EXAMS FOR PROFESSIONALS/); assert.match(pro.text, /ICAN, ACCA, CIMA and CFA mock exams/);
  assert.ok(pro.text.indexOf("mock exams") < pro.text.indexOf("Promotion and interview"));
  const stu = composeWinback({ id: "s1", name: "Sam", profile: JSON.stringify({ role: "university" }) }, 10, s);
  assert.doesNotMatch(stu.text, /PRACTICE EXAMS/);
  const off = composeWinback({ id: "p1", name: "Ada", profile: JSON.stringify({ role: "professional" }) }, 10, { ...s, exams: [] });
  assert.doesNotMatch(off.text, /PRACTICE EXAMS/);
});

test("win-back opens with Assalamu Alaikum for Muslims and never says welcome", async () => {
  const { composeWinback } = await import("../src/winback.js");
  const m = composeWinback({ id: "m1", name: "Aliyu Haidar", profile: JSON.stringify({ role: "professional", religion: "islam" }) }, 9);
  const o = composeWinback({ id: "o1", name: "Ada Obi", profile: JSON.stringify({ role: "professional" }) }, 9);
  assert.match(m.text, /^Assalamu Alaikum, Aliyu/); assert.match(m.html, />Assalamu Alaikum, Aliyu</);
  assert.doesNotMatch(o.text, /^Assalamu/); assert.doesNotMatch(m.text + o.text, /welcome/i); assert.match(o.text, /^We miss you, Ada/); assert.match(m.html, /We miss you/);
});
