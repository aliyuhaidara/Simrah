import test, { after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";

const dir = mkdtempSync(join(tmpdir(), "v295-")); const asked = []; let reply = () => "Fine.";
const fake = createServer(async (q, r) => { let s = ""; for await (const c of q) s += c; asked.push(s); r.writeHead(200, { "Content-Type": "application/json" }); r.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: reply(s) }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } })); });
await new Promise((r) => fake.listen(0, "127.0.0.1", r));
Object.assign(process.env, { DATA_DIR: dir, AI_PROVIDER: "gemini", AI_MODEL: "big", AI_FAST_MODEL: "small", AI_API_KEY: "k", AI_BASE_URL: `http://127.0.0.1:${fake.address().port}` });
const { handle } = await import("../src/app.js"), { openDatabase, db } = await import("../src/db.js"), { createInvite } = await import("../src/auth.js");
openDatabase(); const srv = createServer(handle); await new Promise((r) => srv.listen(0, "127.0.0.1", r)); const base = `http://127.0.0.1:${srv.address().port}`;
after(() => { srv.close(); fake.close(); setTimeout(() => { rmSync(dir, { recursive: true, force: true }); process.exit(); }, 200).unref(); });
let n = 0;
async function person(name) {
  const email = `p${++n}@example.com`; db.run("DELETE FROM auth_attempts"); let cookie = "";
  const call = async (method, path, body) => { const r = await fetch(base + path, { method, headers: { origin: base, cookie, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }); if (r.headers.getSetCookie().length) cookie = r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "); const text = await r.text(); let d; try { d = JSON.parse(text); } catch { d = text; } return { status: r.status, d }; };
  await call("POST", "/api/auth/signup", { email, name, password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) }); const id = db.get("SELECT id FROM users WHERE email=?", email).id;
  return { id, call, chat: async (q, x = {}) => { const r = await call("POST", "/api/chat", { messages: [{ role: "user", content: q }], ...x }); assert.equal(r.status, 200, JSON.stringify(r.d)); return r.d; } };
}
const convo = (id, at, ...m) => ({ id, title: "Poultry farm", created: at, updated: at, messages: m.map(([role, content, ts]) => ({ role, content, ts, status: "done" })) });
const put = (P, chat, base0 = 0) => P.call("PUT", "/api/chat/archive", { chats: [{ chat, base: base0 }] }).then((r) => r.d);

test("chats come back from the server, are unreadable in the database, and belong to one person", async () => {
  const a = await person("Amina Yusuf"), b = await person("Musa Bello"), t = Date.now() - 5000, words = "My layers in Lokoja stopped laying eggs after the vaccine. ".repeat(40);
  const r = await put(a, convo("c_one", t, ["user", words, t], ["assistant", "Give them light and calcium.", t + 1])); assert.deepEqual(r.saved, [{ id: "c_one", updated: t }]);
  const row = db.get("SELECT data, bytes FROM chat_archive WHERE user_id=?", a.id); assert.ok(row.bytes < words.length / 5, "compressed"); assert.ok(!Buffer.from(row.data).toString("latin1").includes("Lokoja"));
  const list = (await a.call("GET", "/api/chat/archive")).d; assert.deepEqual(list.items, [{ id: "c_one", updated: t }]);
  const got = (await a.call("POST", "/api/chat/archive/get", { ids: ["c_one"] })).d.chats[0]; assert.equal(got.messages[0].content, words);
  assert.equal((await b.call("GET", "/api/chat/archive")).d.items.length, 0); assert.equal((await b.call("POST", "/api/chat/archive/get", { ids: ["c_one"] })).d.chats.length, 0);
  // a row copied to another person can't be opened
  db.run("INSERT INTO chat_archive (user_id,id,updated,data,bytes) VALUES (?,?,?,?,1)", b.id, "c_one", t, row.data); assert.equal((await b.call("POST", "/api/chat/archive/get", { ids: ["c_one"] })).d.chats.length, 0);
});
test("two phones on the same chat keep both sides; a deleted chat stays deleted; clear and switch off", async () => {
  const a = await person("Ada Obi"), t = Date.now() - 9000, first = convo("c_two", t, ["user", "Hello there", t], ["assistant", "Hi", t + 1]); await put(a, first);
  const p1 = { ...first, updated: t + 100, messages: [...first.messages, { role: "user", content: "from phone one", ts: t + 50, status: "done" }] }, p2 = { ...first, updated: t + 200, messages: [...first.messages, { role: "user", content: "from phone two", ts: t + 60, status: "done" }] };
  await put(a, p1, t); const m = await put(a, p2, t); assert.deepEqual(m.merged, ["c_two"]);
  const got = (await a.call("POST", "/api/chat/archive/get", { ids: ["c_two"] })).d.chats[0]; assert.deepEqual(got.messages.map((x) => x.content), ["Hello there", "Hi", "from phone one", "from phone two"]); assert.ok(got.updated > t + 200);
  await a.call("DELETE", "/api/chat/archive/c_two"); assert.equal(db.get("SELECT data FROM chat_archive WHERE user_id=? AND id='c_two'", a.id).data, null); assert.deepEqual((await put(a, p2, t)).gone, ["c_two"]);
  await put(a, convo("c_three", t, ["user", "Keep this", t])); const c = (await a.call("DELETE", "/api/chat/archive")).d; assert.ok(c.cleared); const l = (await a.call("GET", "/api/chat/archive")).d; assert.deepEqual([l.items.length, l.cleared], [0, c.cleared]);
  await a.call("PUT", "/api/chat/archive/on", { on: false }); assert.equal((await put(a, convo("c_four", Date.now(), ["user", "Not kept", 1]))).on, false); assert.equal(db.get("SELECT COUNT(*) AS n FROM chat_archive WHERE user_id=?", a.id).n, 0);
});
test("memory is encrypted, older plain profiles are locked, and only what matters is sent", async () => {
  const a = await person("Bala Sani"), M = await import("../src/chatMemory.js"); M.memoryItems(a.id);
  db.run("INSERT OR REPLACE INTO chat_profile (user_id,data,updated_at) VALUES (?,?,?)", a.id, JSON.stringify({ facts: { work: { v: "Works as a tailor in Idah", at: "x" } }, notes: [], tools: {}, topics: {}, migrated: true }), "x");
  assert.match(M.memoryItems(a.id)[0].text, /tailor in Idah/); M.learn(a.id, [{ v: "Has a daughter called Ene who is asthmatic" }, { v: "Bought a Janome sewing machine in 2023" }, { v: "Supports Enyimba football club" }]);
  for (let i = 0; i < 20; i++) M.learn(a.id, [{ v: `Unrelated thing number ${i} about topic${i}` }]);
  const raw = db.get("SELECT data FROM chat_profile WHERE user_id=?", a.id).data; assert.match(raw, /^b1:/); assert.ok(!raw.includes("Idah"));
  const brief = M.memoryBrief(a.id, "my sewing machine is skipping stitches").join("\n"); assert.match(brief, /tailor/); assert.match(brief, /Janome/); assert.ok(!/Enyimba/.test(brief)); assert.ok(brief.split("\n").length < 10);
});
test("Simrah remembers earlier chats when asked, not otherwise, and never after memory is off or deleted", async () => {
  const a = await person("Ngozi Eze"), t = Date.now() - 864e5; await a.call("PUT", "/api/chat/prefs", { memory: true });
  await put(a, convo("c_farm", t, ["user", "My layers in Lokoja stopped laying eggs after the Newcastle vaccine", t], ["assistant", "Give them sixteen hours of light and more calcium.", t + 1]));
  await put(a, convo("c_visa", t + 5, ["user", "How do I apply for a Canadian study visa from Abuja", t + 5], ["assistant", "Start with a letter of acceptance.", t + 6]));
  reply = () => 'You told me about your layers.\n<<<META\n{"title":"Layers"}'; asked.length = 0; const last = () => asked.at(-1);
  await a.chat("What did you tell me last time about my layers and eggs?"); assert.match(last(), /sixteen hours of light/); assert.ok(!/Canadian/.test(last()));
  await a.chat("What should I cook for my husband tonight please"); assert.ok(!/sixteen hours|Canadian/.test(last()));
  await a.call("DELETE", "/api/chat/archive/c_farm"); await a.chat("Remember when we talked about my layers and eggs?"); assert.ok(!/sixteen hours/.test(last()));
  await a.call("PUT", "/api/chat/prefs", { memory: false }); await a.chat("What did we discuss last time about my Canadian visa?"); assert.ok(!/letter of acceptance/.test(last()));
});
test("answers follow the question: small ones short on the fast model, careful ones on the main model", async () => {
  const { depthOf } = await import("../src/routes/chat.js");
  for (const [q, d] of [["Thanks", "quick"], ["Who is the governor of Kogi", "quick"], ["Explain inflation to me", "deep"], ["Should I rent or buy a shop in Kano?", "hard"], ["That's not what I meant", "hard"], ["Translate good morning", "normal"], ["how far", "quick"]]) assert.equal(depthOf(q), d, q);
  const { needsMain } = await import("../src/routes/chat.js"); for (const [q, m] of [["Should I rent or buy a shop in Kano?", false], ["Which one should I stock more", false], ["That's not what I meant", true], ["Solve 3x + 4 = 19", true], ["Explain inflation to me", false]]) assert.equal(needsMain(q), m, q);
  const src = readFileSync(new URL("../src/routes/chat.js", import.meta.url), "utf8"); assert.match(src, /Understand before you answer/);
});
const W = (k, w) => Array.from({ length: k }, (_, i) => `${w}${i}`).join(" ");
const lesson = (k) => JSON.stringify({ why: "It matters at work.", steps: Array.from({ length: k }, (_, i) => ({ h: `Step ${i}`, t: W(80, "word") })), example: { h: "Ada's shop", t: W(120, "naira") }, terms: [], remember: ["a", "b", "c"], traps: ["t"], exam: "x", check: Array.from({ length: 5 }, (_, i) => ({ q: `Check ${k} ${i} ${Math.random()}?`, options: ["a", "b", "c", "d"], a: i % 4, why: "because" })) });
test("a lesson is written once, when somebody first reaches it, by the economical model unless it falls short", async () => {
  const B = await import("../src/pro/build.js"), adm = await person("Boss"), u = await person("Zainab Musa"); db.run("UPDATE users SET role='admin' WHERE id=?", adm.id); db.run("UPDATE users SET profile=? WHERE id=?", JSON.stringify({ role: "professional", onboarded: true }), u.id);
  const { id } = B.createCourse({ id: adm.id }, { name: "Project Practice Certificate", body: "PPC Board" }); B.saveOutline(id, [{ name: "Paper one", exam: { minutes: 60, pass: 50, mcq: 10, written: 0 }, topics: [{ title: "Teams", outcomes: ["Lead a team"], lessons: ["Roles", "Meetings", "Conflict"] }, { title: "Company tax", outcomes: [], lessons: ["VAT returns"] }] }]);
  db.run("UPDATE pro_courses SET status='live' WHERE id=?", id); const models = []; const of = (s) => /This lesson: ([^"\\\\]+)/.exec(s)?.[1];
  reply = (s) => (s.includes("You are writing one lesson") ? (models.push(of(s)), of(s) === "Conflict" && models.filter((m) => m === "Conflict").length === 1 ? lesson(2) : lesson(5)) : JSON.stringify({ mcq: [], answer: "Think of a football team.", example: "e", try: "t" }));
  const home = (await u.call("GET", `/api/pro/courses/${id}`)).d, ls = home.papers[0].topics.flatMap((t) => t.lessons); assert.equal(ls.length, 4); assert.ok(ls.every((l) => l.fresh)); assert.equal(models.length, 0, "nothing is written until someone comes");
  const read = async (lid) => { for (let i = 0; i < 100; i++) { const r = await u.call("GET", `/api/pro/lessons/${lid}`); assert.equal(r.status, 200, JSON.stringify(r.d)); if (!r.d.writing) return r.d; await new Promise((x) => setTimeout(x, 25)); } throw new Error("never written"); };
  const one = await read(ls[0].id); assert.equal(one.body.steps.length, 5); assert.equal(one.of, 4); await read(ls[1].id); await read(ls[2].id); assert.equal(models.filter((m) => m === "Roles").length, 1); assert.equal(models.filter((m) => m === "Conflict").length, 2, "a thin lesson is written again by the main model");
  assert.equal(db.get("SELECT COUNT(*) AS n FROM pro_questions WHERE course_id=? AND origin='lesson'", id).n >= 15, true); assert.equal(db.get("SELECT COUNT(*) AS n FROM ai_usage WHERE user_id=? AND purpose='pro-centre'", u.id).n, 0, "not taken from the learner's allowance");
  asked.length = 0; const q = { question: "What does leading mean?" }; await u.call("POST", `/api/pro/lessons/${ls[0].id}/ask`, q); const n1 = asked.filter((s) => s.includes("What does leading mean")).length, again = await u.call("POST", `/api/pro/lessons/${ls[0].id}/ask`, { question: "what does LEADING mean" }); assert.equal(again.d.answer, "Think of a football team."); assert.equal(n1, 1); assert.ok(!asked.some((s) => s.includes("LEADING")));
});
test("a deleted account takes its chats and memory with it", async () => {
  const a = await person("Tunde Ola"), M = await import("../src/chatMemory.js"); await put(a, convo("c_x", Date.now(), ["user", "Bye", 1])); M.learn(a.id, [{ k: "work", v: "Works as a driver" }]);
  const { removeAccount } = await import("../src/routes/control.js"); await removeAccount(db.get("SELECT * FROM users WHERE id=?", a.id), { force: true, deletePack: async () => {} });
  for (const t of ["chat_archive", "chat_archive_index", "chat_profile"]) assert.equal(db.get(`SELECT COUNT(*) AS n FROM ${t} WHERE user_id=?`, a.id).n, 0, t);
});
