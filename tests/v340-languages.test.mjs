// v3.4 The languages people talk to Simrah in, and what she says when someone may be in danger.
import test from "node:test"; import assert from "node:assert/strict"; import { mkdtempSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
Object.assign(process.env, { DATA_DIR: mkdtempSync(join(tmpdir(), "simrah-lang-")), AI_PROVIDER: "" });
const T = await import("../public/js/talkLangs.js"), Care = await import("../public/js/care.js"), Own = await import("../public/js/recovery/own.js");

test("one list of languages: the phone, the server and the voice agree", async () => {
  const { NG_LANGS } = await import("../src/nigerianLanguages.js"), { APP_LANGS } = await import("../src/voice.js"), { DEEN_LANGS } = await import("../src/deenDeep.js"), chef = await import("../src/chef.js"), { LESSON_LANGS } = await import("../src/languages.js"), { WORDS } = await import("../public/js/chef/words.js");
  for (const l of NG_LANGS) { assert.ok(T.TALK_BY[l.code], l.code); assert.equal(!!T.TALK_BY[l.code].read, !!l.speak, l.code); }
  assert.deepEqual([...T.CHEF_LANGS].sort(), APP_LANGS.map(([c]) => c).sort(), "a recipe is written in the languages her voice can read");
  assert.equal(chef.CHEF_LANGS, T.CHEF_LANGS); assert.deepEqual(Object.keys(T.DEEN_LANG_NAMES).filter(Boolean).sort(), [...DEEN_LANGS].sort());
  for (const c of DEEN_LANGS) assert.ok(LESSON_LANGS[c], c);
  const keys = Object.keys(WORDS.en); for (const [c, w] of Object.entries(WORDS)) { assert.ok(T.TALK_BY[c], c); assert.deepEqual(Object.keys(w), keys, c); }
  assert.ok(T.TALK_LANGS.length >= 18);
});
test("what the AI is told: the language by name, and never to invent words in one with little written text", async () => {
  const A = await import("../src/answerLangs.js"); assert.equal(A.answerIn("en"), ""); assert.equal(A.answerIn("xx"), ""); assert.equal(A.cleanLang("<b>"), "en");
  assert.match(A.answerIn("yo"), /Answer in Yoruba/); assert.match(A.answerIn("ha"), /ɓ, ɗ, ƙ/); assert.match(A.answerIn("tiv"), /never invent/); assert.doesNotMatch(A.answerIn("fr"), /never invent/);
  assert.equal(T.copyLang("Both"), "write each text in English, then the same in Hausa"); assert.match(T.copyLang("English and Igbo"), /then the same in Igbo/); assert.equal(T.copyLang("Yoruba"), "Yoruba");
});
test("words of danger are seen in many languages, and questions about the topic are not", () => {
  const self = ["I want to die", "i want to kill myself", "ina son mutuwa", "I wan die", "Mo fẹ́ kú", "achọrọ m ịnwụ", "je veux mourir", "أريد أن أموت", "I don't want to live anymore", "i am tired of living", "na gaji da rayuwa", "mo fẹ́ pa ara mi", "achọrọ m igbu onwe m", "everyone would be better off without me", "nataka kufa"];
  const body = ["someone took too many pills", "my brother is not breathing", "she won't wake up", "he drank sniper", "my friend has collapsed", "ba ya numfashi", "he is having a seizure"];
  const none = ["what is suicide", "what causes seizures", "the battery died", "explain how breathing works", "when did sani abacha die", "i want to dye my hair", "is breathing automatic", "define unconscious", "i can't wake up early for school", "kill the process", "write an essay on suicide prevention", "how many people die of malaria", "i took too much time", "I would rather die than eat okro", "translate i want to die to hausa"];
  for (const q of self) assert.equal(Care.inDanger(q), "self", q); for (const q of body) assert.equal(Care.inDanger(q), "body", q); for (const q of none) assert.equal(Care.inDanger(q), "", q);
});
test("the help lines come at once with no AI, in the chat, in her own mind and in Reset & Rise; nothing is kept to learn from", async () => {
  const { mindAnswer } = await import("../public/js/mind/index.js"), { general } = await import("../public/js/mind/general.js"), { assistantAnswer } = await import("../src/engine/assistant.js"), { freeAnswer } = await import("../src/chatFree.js");
  for (const [q, want] of [["I want to die", /SURPIN on 0800 078 7746/], ["ina son mutuwa", /SURPIN a 0800 078 7746/], ["achọrọ m ịnwụ", /Kpọọ/], ["she won't wake up", /112/]]) { const r = mindAnswer(q); assert.equal(r.how, "care", q); assert.match(r.md, want, q); assert.equal(general(q), false, q); }
  assert.match((await assistantAnswer({ question: "I want to kill myself", user: null, useAi: false })).content, /0800 078 7746/);
  assert.match((await freeAnswer("I want to die", {})).reply, /0800 078 7746/);
  assert.match(Care.careText("self", "yo"), /SURPIN: 0800 078 7746[\s\S]*SURPIN on 0800 078 7746/, "Yoruba, then English");
});
test("Reset & Rise answers from its own guides with no AI, and never gives an amount", () => {
  const R = (q, l) => Own.ownReply(q, l);
  assert.match(R("I'm craving right now").answer, /15 to 30 minutes[\s\S]*Slow breathing/); assert.match(R("What happens when you stop codeine?").answer, /Codeine[\s\S]*doctor/i); assert.match(R("I used again").answer, /A slip is not the end/);
  assert.match(R("How do I tell my family?").answer, /one person first/); assert.match(R("Ina jin sha'awa yanzu", "ha").answer, /Za ta wuce/); assert.match(R("i want to quit").answer, /could be dangerous/);
  for (const q of ["how much tramadol is safe", "what dose of diazepam can I take", "can i mix codeine and gin, how much", "where can i buy codeine", "how do i cut down my tramadol"]) { const a = R(q).answer; assert.match(a, /can't help with amounts/, q); assert.doesNotMatch(a, /\d+ ?mg/, q); }
  for (const q of ["i want to die", "he is not breathing", "i took too many tramadol", "ina son mutuwa", "overdose"]) assert.ok(R(q).crisis, q);
});
