// v3.4: Simrah's own mind: what she answers with no AI, in which languages, what she keeps, and what an administrator decides.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as EXAM from "./mind-questions.mjs";
import { builtEntries } from "../public/js/mind/know.js";
import { general } from "../public/js/mind/general.js";
import { loadWords, mindAnswer, near, ready, tongueOf } from "../public/js/mind/index.js";
import { fixGrammar } from "../public/js/docs/grammar.js";

const dataDir = mkdtempSync(join(tmpdir(), "simrah-v340m-")), O = "https://study.example.com"; Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "", APP_ORIGIN: O });
const { handle } = await import("../src/app.js"), { openDatabase, db } = await import("../src/db.js"), { createInvite } = await import("../src/auth.js"), Mind = await import("../src/mind.js");
let srv, base, admin, learner;
async function person(email, name) {
  db.run("DELETE FROM auth_attempts"); const r = await fetch(base + "/api/auth/signup", { method: "POST", headers: { "content-type": "application/json", origin: O }, body: JSON.stringify({ email, name, password: "studyhard123", confirm: "studyhard123", invite: createInvite({ maxUses: 1 }), accept: true }) });
  assert.equal(r.status, 200, await r.clone().text()); const cookie = r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "); db.run("UPDATE users SET profile=? WHERE email=?", JSON.stringify({ role: "professional", onboarded: true }), email);
  return async (method, path, body) => { const x = await fetch(base + path, { method, headers: { cookie, origin: O, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }); return { status: x.status, body: await x.json().catch(() => null) }; };
}
before(async () => { openDatabase(); await loadWords(); srv = createServer(handle); await new Promise((r) => srv.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${srv.address().port}`; admin = await person("admin@example.com", "Ada Obi"); db.run("UPDATE users SET role='admin' WHERE email='admin@example.com'"); learner = await person("bola@example.com", "Bola Ade"); });
after(() => { srv?.close(); rmSync(dataDir, { recursive: true, force: true }); });

for (const [set, list] of Object.entries(EXAM).filter(([, v]) => Array.isArray(v))) test(`exam ${set}: ${list.length} questions with no AI`, () => {
  const wrong = []; for (const [q, want] of list) { const [prev, now1] = Array.isArray(q) ? q : ["", q], a = mindAnswer(now1, { prev, now: EXAM.NOW }); if (want === null ? a : !(a && want.test(a.md))) wrong.push(`${now1} => ${a ? a.md.slice(0, 80) : "nothing"}`); } assert.deepEqual(wrong, []);
});
test("she reads questions in many languages, and greets in them", () => {
  for (const [q, lang, want] of [["Menene zazzabin cizon sauro?", "ha", /Plasmodium|mosquito/i], ["Kini olu ilu Japan", "yo", /Tokyo/], ["Kedu isi obodo Ghana", "ig", /Accra/], ["Wetin be photosynthesis", "pcm", /sunlight/], ["Quelle est la capitale du Niger ?", "fr", /Niamey/], ["ما هي عاصمة اليابان؟", "ar", /Tokyo/], ["Mji mkuu wa Kenya", "sw", /Nairobi/]]) { const a = mindAnswer(q, { now: EXAM.NOW }); assert.equal(tongueOf(q), lang, q); assert.match(a?.md || "", want, q); }
  for (const [q, want] of [["Ina kwana", /Lafiya/], ["Ẹ káàárọ̀", /káàárọ̀/], ["Bonjour", /Bonjour/], ["السلام عليكم", /وعليكم/], ["How una dey", /kampe/]]) assert.match(mindAnswer(q, { now: EXAM.NOW }).md, want); assert.equal(tongueOf("who is ina garten"), "");
});
test("a follow-up is understood, also after a question in another language", () => {
  assert.match(mindAnswer("and its prevention", { prev: "Menene zazzabin cizon sauro" }).md, /treated net/i); assert.match(mindAnswer("what about Kenya", { prev: "what is the capital of Ghana" }).md, /Nairobi/);
});
test("personal and time-bound questions are never kept, and what she can't answer she leaves or says so", () => {
  for (const q of ["why does my husband shout", "what is the price of dollar today", "is Musa Bello a thief", "menene laifin mijina"]) assert.ok(!general(q), q); assert.ok(general("what is a kaftan made of"));
  assert.equal(mindAnswer("best food for diabetes"), null); const a = mindAnswer("best food for diabetes", { relaxed: true }); assert.equal(a.how, "near"); assert.match(a.md, /don't have that exact answer[^]*Diabetes/); assert.equal(mindAnswer("what did he say", { relaxed: true }), null); assert.ok(near("how do i register my car").length);
});
test("built-in answers have ids that do not move, and no two are the same", () => { const l = builtEntries(); assert.ok(l.length > 400); assert.equal(new Set(l.map((e) => e.id)).size, l.length); assert.ok(l.every((e) => /^[phqr]_[a-z0-9]{1,8}$/.test(e.id) && e.a.length > 1)); });
test("grammar: mistakes are put right with a reason, and right sentences are left alone", () => {
  for (const [a, b] of [["he go to school yesterday", "he went to school yesterday"], ["I has two brother", "I have two brothers"], ["She don't like rice", "She doesn't like rice"], ["The boys is here", "The boys are here"], ["He have finish the work", "He has finished the work"], ["She can sings well", "She can sing well"], ["I am agree with you", "I agree with you"], ["He is more taller than me", "He is taller than me"], ["Yesterday I go to the market and buy rice.", "Yesterday I went to the market and bought rice."], ["I ate a apple and an car", "I ate an apple and a car"], ["Did he went to school?", "Did he go to school?"], ["My brother live in Kano", "My brother lives in Kano"], ["last week she travel to Abuja and meet the governor", "last week she travelled to Abuja and met the governor"]]) { const r = fixGrammar(a); assert.equal(r.text, b); assert.ok(r.changes.every((c) => c.why)); }
  for (const s of ["He goes to school every day.", "I saw him go home.", "Let him go to the market.", "They have work to do.", "If I were you, I would go.", "The list of books is long.", "He can play and she can dance.", "A university is big.", "It takes an hour.", "He was born in 1990 and lives in Kano.", "He suggested that she stay.", "You have a two room flat.", "Yesterday I wanted to go and buy rice.", "One of the boys is here."]) assert.equal(fixGrammar(s).text, s);
});
test("an administrator teaches, tries, switches off, undoes, imports; a learner can't", async () => {
  assert.equal((await learner("GET", "/api/admin/mind")).status, 403); const T = (b) => admin("POST", "/api/admin/mind/teach", b), TRY = async (q) => (await admin("POST", "/api/admin/mind/try", { q })).body;
  const t = await T({ q: "What time does the office open?", a: "The office opens at **8 in the morning**.", also: "when do you open\nopening hours" }); assert.equal(t.status, 200); assert.match((await TRY("when does the office open?")).answer.md, /8 in the morning/);
  assert.equal((await T({ kind: "formula", q: "Pension", a: "Pension|P:pension:₦; s:salary:₦; r:rate:%|P=s*r/100; s=P*100/r" })).status, 200); assert.match((await TRY("calculate the pension if the salary is 200000 and the rate is 8%")).answer.md, /16,000/); assert.equal((await T({ kind: "formula", q: "Bad", a: "Bad|P" })).status, 400);
  assert.equal((await admin("POST", "/api/admin/mind/set", { ids: [t.body.item.id], to: "off" })).status, 200); assert.ok(!(await TRY("when does the office open?")).answer); assert.equal((await admin("POST", "/api/admin/mind/undo", {})).status, 200); assert.ok((await TRY("when does the office open?")).answer);
  const why = builtEntries().find((e) => e.qs.includes("why is the sky blue")); assert.ok((await TRY("why is the sky blue")).answer); await admin("POST", "/api/admin/mind/set", { ids: [why.id], to: "off" }); assert.ok(!(await TRY("why is the sky blue")).answer); assert.equal(mindAnswer("why is the sky blue", { mind: ready(Mind.phonePack()) }), null, "off on phones too"); await admin("POST", "/api/admin/mind/set", { ids: [why.id], to: "on" });
  assert.equal((await admin("POST", "/api/admin/mind/import", { text: "question,answer\nWhat is zobo,\"A drink, made from hibiscus\"" })).body.added, 1); assert.match((await TRY("what is zobo")).answer.md, /hibiscus/);
});
test("a question nobody could answer is counted once without a name; an administrator can still ask to approve the AI's answers first", async () => {
  await learner("POST", "/api/mind/log", { items: [{ kind: "gap", q: "What is a zarbatana used for" }, { kind: "gap", q: "what is a zarbatana used for?" }, { kind: "gap", q: "why does my husband shout" }] });
  const g = db.all("SELECT q, n FROM mind_gaps"); assert.equal(g.length, 1); assert.equal(g[0].n, 2); assert.ok(!("user_id" in db.get("SELECT * FROM mind_gaps")));
  await admin("PUT", "/api/admin/mind", { ai: "ask" });
  const id = Mind.learnFromAi("What is a zarbatana used for?", "A zarbatana is a long tube used to blow small darts. Hunters in the forests of South America used it to take birds and monkeys quietly."); assert.ok(id); assert.equal(db.get("SELECT status FROM mind_entries WHERE id=?", id).status, "wait"); assert.equal(Mind.ownAnswer("what is a zarbatana used for", { relaxed: false }), null);
  await admin("POST", "/api/admin/mind/set", { ids: [id], to: "on" }); assert.match(Mind.ownAnswer("what is a zarbatana used for").md, /darts/); assert.equal(Mind.learnFromAi("how is my mother", "x".repeat(90)), "");
  const o = (await admin("PUT", "/api/admin/mind", { on: false })).body; assert.equal(o.rules.on, false); assert.equal(Mind.ownAnswer("what is a zarbatana used for"), null); assert.deepEqual(Mind.phonePack(), { on: false }); await admin("PUT", "/api/admin/mind", { on: true });
});
test("v3.7: she learns without approval, once, keeps what people marked wrong held, and emails what was added", async () => {
  await admin("PUT", "/api/admin/mind", { ai: "ask", gap: "off" }); db.run("DELETE FROM settings WHERE key IN ('mindAuto','mindMail')");
  const waiting = Mind.keep({ q: "What is a kora made of?", a: "A kora is made of a large calabash covered with cow skin, a long neck and twenty one strings.", origin: "ai", status: "wait" });
  const wrong = Mind.keep({ q: "What is a shekere made of?", a: "A shekere is a gourd in a net of beads.", origin: "ai", status: "wait", source: "Simrah Chat · marked wrong by people" });
  assert.equal(Mind.learnByHerself(), 1); assert.equal(Mind.learnByHerself(), 0);
  const st = (id) => db.get("SELECT status FROM mind_entries WHERE id=?", id).status; assert.equal(st(waiting), "on"); assert.equal(st(wrong), "wait");
  const r = Mind.mindRules(); assert.deepEqual([r.ai, r.lesson, r.gap, r.mail], ["use", "use", "use", true]);
  await new Promise((done) => setTimeout(done, 5));
  const id = Mind.learnFromAi("What is a goje used for?", "A goje is a one string fiddle played across the Sahel. It accompanies praise singing, ceremonies and storytelling."); assert.equal(st(id), "on");
  assert.equal(Mind.mailLearned(), 0, "nothing is lost while email is off");
  const { config } = await import("../src/config.js"); config.mail.host = "127.0.0.1"; config.mail.from = "Simrah <simrah@example.com>";
  assert.equal(Mind.mailLearned(), 1); assert.equal(Mind.mailLearned(), 0);
  const m = db.get("SELECT to_addr, subject, text FROM mail_outbox WHERE category='mind'"); assert.equal(m.to_addr, "admin@example.com"); assert.match(m.subject, /added 1 thing/); assert.match(m.text, /goje/i);
});
