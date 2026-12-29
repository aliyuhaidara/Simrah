// v2.41: Simrah Chat streams, remembers, uses her tools and reports every AI call under its real task.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0, {});
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v241-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });

const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { ledgerTask } = await import("../src/engine/ai.js");
const { recordRoute, perfReport } = await import("../src/perf.js");
const { taskName, areaOf } = await import("../public/js/aiTasks.js");

let server, base;
before(async () => {
  openDatabase();
  server = createServer(handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); mock.server.close(); rmSync(dataDir, { recursive: true, force: true }); });

async function learner({ admin = true } = {}) {
  let cookie = "";
  const call = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
    const type = res.headers.get("content-type") || "";
    return { status: res.status, type, data: type.includes("application/json") ? await res.json() : await res.text() };
  };
  db.run("DELETE FROM auth_attempts");
  const email = `u${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`;
  const r = await call("POST", "/api/auth/signup", { email, name: "Aliyu Haidara", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const id = db.get("SELECT id FROM users WHERE email=?", email).id;
  if (admin) db.run("UPDATE users SET role='admin' WHERE id=?", id); // no plan limits in the way
  return { call, id };
}
const lines = (text) => text.trim().split("\n").map((l) => JSON.parse(l));

test("the ledger names each job: family plus task", () => {
  assert.equal(ledgerTask("research", "review"), "research-review");
  assert.equal(ledgerTask("research", ""), "research");
  assert.equal(ledgerTask("business", "business-kit"), "business-kit");
  assert.equal(ledgerTask("chat", "Route"), "chat-route");
  assert.equal(taskName("research-method"), "Research: Methodology section");
  assert.equal(taskName("business-pitch-deck"), "Business: Pitch deck");
  assert.equal(areaOf("chat-deck"), "Simrah AI");
  assert.equal(areaOf("docs-sheet"), "Docs & files");
});

test("the Developer speed table shows clean route names", () => {
  recordRoute("POST /api/chat\\", 200, 5);
  assert.ok(perfReport().routes.some((r) => r.route === "POST /api/chat"));
  assert.ok(!perfReport().routes.some((r) => r.route.endsWith("\\")));
});

test("answers stream in pieces, the hidden notes never reach the phone, and facts are remembered", async () => {
  const c = await learner();
  const r = await c.call("POST", "/api/chat/stream", { messages: [{ role: "user", content: "My name is Aliyu and I run a fabric shop. Hello!" }], summary: "They asked about prices earlier.", recent: ["Old chat"] });
  assert.equal(r.status, 200);
  assert.match(r.type, /ndjson/);
  const ev = lines(r.data), deltas = ev.filter((e) => e.t === "d"), end = ev.find((e) => e.t === "end");
  assert.ok(deltas.length > 3, "the answer arrives in several pieces");
  const shown = deltas.map((d) => d.v).join("");
  assert.ok(!/<<<|META/.test(shown), shown);
  assert.match(shown, /remember you run a fabric shop/);
  assert.equal(end.title, "Friendly chat");
  assert.deepEqual(end.followups, ["Tell me more", "Thanks"]);
  assert.deepEqual(end.actions, [{ label: "Open", path: "/docs" }], "only real in-app paths become buttons");
  assert.ok(end.remembered.includes("Likes to be called Aliyu"), JSON.stringify(end.remembered));
  assert.ok(end.remembered.includes("Runs a fabric shop"));
  assert.ok(end.remembered.includes("Likes tea"));
  const { memoryItems } = await import("../src/chatMemory.js");
  const mem = memoryItems(c.id).map((m) => m.text);
  assert.ok(mem.some((t) => /Runs a fabric shop/.test(t)), mem.join(" | "));
  // the next answer gets what she remembers and the condensed earlier conversation
  const sent = mock.calls.filter((x) => /streamGenerateContent/.test(x.url)).pop().body;
  assert.match(sent, /They asked about prices earlier/);
  assert.match(sent, /Old chat/);
  assert.equal(db.get("SELECT purpose FROM ai_usage ORDER BY id DESC LIMIT 1").purpose, "chat");
});

test("she builds slides herself: the deck comes back as content plus a deck action", async () => {
  const c = await learner();
  const r = await c.call("POST", "/api/chat/stream", { messages: [{ role: "user", content: "Create a 2 slides presentation on how to cook rice and stew" }], env: "business" });
  const end = lines(r.data).find((e) => e.t === "end");
  assert.deepEqual(end.do, { tool: "deck", title: "Rice and Stew", theme: "sunrise" });
  assert.match(end.reply, /## Slide 1: How to Cook Rice/);
  assert.equal(db.get("SELECT purpose FROM ai_usage ORDER BY id DESC LIMIT 1").purpose, "chat-business");
});

test("the plain chat answer still works for the offline queue", async () => {
  const c = await learner();
  const r = await c.call("POST", "/api/chat", { messages: [{ role: "user", content: "Hi there, I need your help" }] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.match(r.data.reply, /helpful answer/);
  assert.ok(!/META/.test(r.data.reply));
});

test("the interpreter decides tool or AI with a tiny call, filed as chat-route", async () => {
  const c = await learner();
  const r = await c.call("POST", "/api/chat/route", { text: "Build the slides and give me the PowerPoint presentation", last: "Slide 1 — Title" });
  assert.equal(r.status, 200);
  assert.equal(r.data.tool, "build_previous");
  assert.equal(r.data.args.kind, "deck");
  assert.equal(db.get("SELECT purpose FROM ai_usage ORDER BY id DESC LIMIT 1").purpose, "chat-route");
});

test("documents AI is filed under its job, and under the chat when the chat asked", async () => {
  const c = await learner();
  await c.call("POST", "/api/docs/ai", { task: "deck", instruction: "rice and stew" });
  assert.equal(db.get("SELECT purpose FROM ai_usage ORDER BY id DESC LIMIT 1").purpose, "docs-deck");
  await c.call("POST", "/api/docs/ai", { task: "deck", instruction: "rice and stew again", from: "chat" });
  assert.equal(db.get("SELECT purpose FROM ai_usage ORDER BY id DESC LIMIT 1").purpose, "chat-deck");
});

test("slides, Word and Excel are built on the phone from what Simrah wrote", async () => {
  const { slidesFromMarkdown, tableFromMarkdown, rowsToSheet, buildFromPrevious, makeRequest, looksLikeTask, aiContext } = await import("../public/js/chat/build.js");
  // the exact shape of the answer in the v2.40 bug report: "Slide 1 — Title", the real title on the next line, chat after the last slide
  const md = "Here's your deck 🍚\n\n---\n\n**Slide 1 — Title**\n\n**How to Cook Rice & Stew**\n\n**A Simple, Foolproof Guide**\n- Serves 4–6 people\n\n---\n\n**Slide 2 — Ingredients**\n- 3 cups rice\n- 6 tomatoes\n\n---\n\n**Slide 3 — Cooking the Stew**\n1. Blend peppers\n2. Fry for 20 minutes\nNotes: stir often\n\n---\n\nThe app will turn this into your slide file — want me to add a slide?";
  const d = slidesFromMarkdown(md);
  assert.equal(d.slides.length, 3);
  assert.equal(d.slides[0].title, "How to Cook Rice & Stew");
  assert.equal(d.slides[0].layout, "title");
  assert.deepEqual(d.slides[2].body.split("\n"), ["Blend peppers", "Fry for 20 minutes"]);
  assert.equal(d.slides[2].notes, "stir often");
  assert.ok(!/want me/.test(d.slides[2].body));
  const rows = tableFromMarkdown("| Item | Cost |\n|---|---|\n| Rent | ₦50,000 |\n| Food | 30000 |");
  const sh = rowsToSheet(rows);
  assert.equal(sh.cells.B2, 50000);
  assert.equal(sh.cells.B4, "=SUM(B2:B3)");
  assert.equal(buildFromPrevious("Build the slides and give me the PowerPoint presentation"), "deck");
  assert.equal(buildFromPrevious("put that in Word"), "doc");
  assert.equal(buildFromPrevious("make it a spreadsheet"), "sheet");
  assert.equal(buildFromPrevious("build a house"), null);
  assert.deepEqual(makeRequest("Create a 5 slides presentation on how to cook rice and stew"), { kind: "deck", n: 5 });
  assert.equal(looksLikeTask("what is photosynthesis"), false);
  assert.equal(looksLikeTask("turn this into a pdf"), true);
  // tool results stay in the conversation the AI sees, and turns alternate
  const ctx = aiContext([{ role: "user", content: "scan this" }, { role: "assistant", status: "done", tool: true, content: "Your PDF is ready", files: [{ name: "a.pdf" }] }, { role: "user", content: "now summarise it" }]);
  assert.equal(ctx.messages[1].content, "Your PDF is ready\n\n(The app's phone tools made a.pdf.)");
  assert.ok(!/\[Done/.test(ctx.messages[1].content), "no bracketed prefix for the AI to copy");
  const long = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", status: "done", ai: true, content: `message ${i}` }));
  const lc = aiContext(long);
  assert.equal(lc.messages.length, 12);
  assert.match(lc.summary, /They: message 0/);
});

test("cost: greetings, sums, drafts, rewrites and notes-to-slides are answered on the phone", async () => {
  const { smallTalk, moreMath, draftDoc, rewrite, notesToSlides } = await import("../public/js/chat/local.js");
  assert.match(smallTalk("Assalamu alaikum", { first: "Aliyu" }).md, /Wa alaikum assalam, Aliyu/);
  assert.match(smallTalk("thank you so much").md, /welcome|Any time|Glad/);
  assert.equal(smallTalk("hi, can you help me write a letter to my landlord"), null);
  const now = new Date("2026-12-02T18:00:00Z");
  assert.match(moreMath("add vat to 50,000", now), /₦53,750/);
  assert.match(moreMath("VAT on 107500 inclusive", now), /₦100,000/);
  assert.match(moreMath("20% off 15000", now), /₦12,000/);
  assert.match(moreMath("percentage increase from 4000 to 5000", now), /Up 25%/);
  assert.match(moreMath("split 45000 between 4 people", now), /₦11,250 each/);
  assert.match(moreMath("how many days between 1 march and 25 december 2026", now), /299 days/);
  assert.equal(moreMath("what is vat", now), null);
  assert.equal(draftDoc("write a resignation letter, my name is Aisha, I work at Zenith as a cashier").title, "Resignation letter");
  assert.equal(draftDoc("write an essay about climate change"), null, "content-heavy writing goes to the AI");
  assert.match(rewrite("fix the grammar: i recieve the letter yesterday and i dont know what to do").md, /I received the letter yesterday and I don't know/);
  assert.equal(rewrite("What do you think: this is a long sentence about something"), null);
  const deck = notesToSlides("make slides from these notes:\n# Water cycle\nWater evaporates from seas and lakes when the sun heats it. The vapour rises and cools.\n\n# Condensation\nVapour cools into clouds made of tiny droplets.\n\n# Precipitation\nRain, snow and hail fall back to the ground.");
  assert.ok(deck.slides.length >= 4 && !deck.slides[0].title.startsWith("#"));
  const { wantsWeb } = await import("../public/js/chat/intents.js");
  assert.equal(wantsWeb("what should I cook today"), false);
  assert.equal(wantsWeb("fuel price today"), true);
});

test("cost: the dollar rate is answered free, before plan limits and with no AI call", async () => {
  const { fxAnswer, lookupTopic } = await import("../src/chatFree.js");
  assert.match(fxAnswer("$50 to naira"), /\$50 ≈ ₦/);
  assert.match(fxAnswer("₦50,000 to dollars"), /≈ \$/);
  assert.equal(fxAnswer("euro to naira"), null);
  assert.equal(lookupTopic("What does GDP mean?"), "GDP");
  assert.equal(lookupTopic("what is the best way to save money"), null);
  const c = await learner(), before = db.get("SELECT COUNT(*) n FROM ai_usage").n;
  const r = await c.call("POST", "/api/chat/stream", { messages: [{ role: "user", content: "How much is 100 dollars in naira?" }] });
  const end = lines(r.data).find((e) => e.t === "end");
  assert.equal(end.free, "exchange-rate");
  assert.match(end.reply, /\$100 ≈ ₦/);
  assert.equal(db.get("SELECT COUNT(*) n FROM ai_usage").n, before, "no AI call");
  assert.ok(db.get("SELECT saved FROM chat_daily WHERE user_id=?", c.id).saved >= 1);
});

test("cost: a general question is answered by the AI once, then free for everyone; personal ones never are", async () => {
  const a = await learner(), b = await learner();
  const ask = async (c, content, extra = {}) => lines((await c.call("POST", "/api/chat/stream", { messages: [{ role: "user", content }], ...extra })).data).find((e) => e.t === "end");
  const n0 = db.get("SELECT COUNT(*) n FROM ai_usage WHERE purpose='chat'").n;
  const first = await ask(a, "Explain how a suspension bridge stays up");
  assert.ok(!first.free);
  const sent = mock.calls.filter((x) => /streamGenerateContent/.test(x.url)).pop().body;
  assert.match(sent, /This is a general question/);
  assert.ok(!/Aliyu/.test(sent), "a shared answer is written without the person's name");
  // the opening is the same words every time (cached-input pricing)
  assert.ok(sent.indexOf("You are Simrah") < sent.indexOf("This is a general question"));
  const second = await ask(b, "explain how a suspension bridge stays up?");
  assert.ok(["own", "saved-answer"].includes(second.free), second.free); // v3.7 she may already have learned it
  assert.equal(second.reply, first.reply);
  assert.equal(db.get("SELECT COUNT(*) n FROM ai_usage WHERE purpose='chat'").n, n0 + 1, "the AI answered once");
  // "Ask the AI instead" skips saved answers
  const fresh = await ask(b, "Explain how a suspension bridge stays up", { fresh: true });
  assert.ok(!fresh.free);
  // anything personal goes to the AI with the person's details
  const mine = await ask(a, "Help me plan my wedding budget");
  assert.ok(!mine.free);
  assert.match(mock.calls.filter((x) => /streamGenerateContent/.test(x.url)).pop().body, /The person is Aliyu/);
});

test("cost: administrators control free sources, saved answers, brevity and the model", async () => {
  const c = await learner();
  const r = await c.call("PUT", "/api/admin/chat", { freeSources: false, shareAnswers: false, brief: false, model: "main" });
  assert.equal(r.status, 200);
  assert.deepEqual([r.data.policy.freeSources, r.data.policy.shareAnswers, r.data.policy.brief, r.data.policy.model], [false, false, false, "main"]);
  const off = lines((await c.call("POST", "/api/chat/stream", { messages: [{ role: "user", content: "$20 to naira" }] })).data).find((e) => e.t === "end");
  assert.ok(!off.free, "free sources switched off");
  await c.call("PUT", "/api/admin/chat", { freeSources: true, shareAnswers: true, brief: true, model: "auto" });
  const g = await c.call("GET", "/api/admin/chat");
  assert.ok(g.data.saved && typeof g.data.saved.answers === "number");
  assert.equal((await c.call("DELETE", "/api/admin/chat/saved")).status, 200);
});

test("research chat: the research agent runs the research tools from the chat, with files, and no chat limits", async () => {
  const c = await learner();
  const paper = "Malaria vaccine trial in Kano. " + "Children aged 1 to 5 were randomised to the vaccine or placebo, and cases were counted for a year. ".repeat(30);
  const r = await c.call("POST", "/api/chat/research/stream", { messages: [{ role: "user", content: "Save this paper and review it for gaps" }], attachments: [{ name: "malaria.pdf", text: paper }] });
  assert.equal(r.status, 200);
  const ev = lines(r.data), end = ev.find((e) => e.t === "end");
  assert.ok(end, JSON.stringify(ev.find((e) => e.t === "err")));
  assert.ok(ev.some((e) => e.t === "s" && /Saving the paper|Reviewing the paper/.test(e.v)), "each tool step is shown as it runs");
  assert.match(end.reply, /adults were not studied/);
  assert.ok(end.did.some((d) => /Saved “Malaria trial” to your library/.test(d)), JSON.stringify(end.did));
  assert.ok(end.did.some((d) => /Reviewed “Malaria trial” for gaps/.test(d)), JSON.stringify(end.did));
  assert.ok(end.project?.id, "a project is picked (or started) for the chat");
  const src = db.get("SELECT title, body FROM research_items WHERE project_id=? AND kind='source'", end.project.id);
  assert.equal(src.title, "Malaria trial");
  assert.ok(src.body.length > 1000, "the whole attached paper is saved, not just its opening");
  // filed under the research tasks in the ledger
  const tasks = db.all("SELECT DISTINCT purpose FROM ai_usage WHERE user_id=?", c.id).map((x) => x.purpose);
  assert.ok(tasks.includes("research-chat") && tasks.includes("research-paper-review"), tasks.join(","));
  // the same project is used next time
  const again = lines((await c.call("POST", "/api/chat/research/stream", { messages: [{ role: "user", content: "Hi" }], projectId: end.project.id })).data).find((e) => e.t === "end");
  assert.equal(again.project.id, end.project.id);
  const projects = (await c.call("GET", "/api/chat/research/projects")).data.projects;
  assert.ok(projects.some((p) => p.id === end.project.id));
});

test("research chat ignores the daily research allowance unless the administrator turns that off", async () => {
  const { putSetting } = await import("../src/settings.js");
  const c = await learner({ admin: false });
  db.run("UPDATE users SET profile=? WHERE id=?", JSON.stringify({ onboarded: true, role: "researcher" }), c.id);
  putSetting("researchAdmin", { dailyCalls: 1, subscriptions: false });
  db.run("INSERT INTO ai_usage (user_id, provider, model, purpose, input_tokens, output_tokens, ok, created_at) VALUES (?,?,?,?,?,?,?,?)", c.id, "gemini", "test-model", "research-review", 10, 10, 1, new Date().toISOString());
  const ok = lines((await c.call("POST", "/api/chat/research/stream", { messages: [{ role: "user", content: "Hi" }] })).data);
  assert.ok(ok.find((e) => e.t === "end"), JSON.stringify(ok));
  putSetting("researchAdmin", { dailyCalls: 1, subscriptions: false, chatUnlimited: false });
  const no = lines((await c.call("POST", "/api/chat/research/stream", { messages: [{ role: "user", content: "Hi again" }] })).data);
  assert.match(no.find((e) => e.t === "err")?.error || "", /allowance/);
  putSetting("researchAdmin", {});
});

test("built-in engines answer in the chat first: study notes, translations and recipes are kept for everyone", async () => {
  const c = await learner();
  const ask = async (content) => lines((await c.call("POST", "/api/chat/stream", { messages: [{ role: "user", content }] })).data).find((e) => e.t === "end");
  const n = () => db.get("SELECT COUNT(*) n FROM ai_usage").n;
  let before = n();
  const k = await ask("What is the best way to memorise formulas for my exams?");
  assert.equal(k.free, "knowledge"); assert.equal(n(), before, "study notes need no AI");
  // a translation is one small call the first time, then free for everyone
  const t1 = await ask("Translate into Hausa: the river is wide today");
  assert.equal(t1.free, "translate"); assert.match(t1.reply, /Ina kwana/);
  assert.equal(db.get("SELECT purpose FROM ai_usage ORDER BY id DESC LIMIT 1").purpose, "translate");
  const other = await learner(); before = n();
  const t2 = lines((await other.call("POST", "/api/chat/stream", { messages: [{ role: "user", content: "translate the river is wide today to hausa" }] })).data).find((e) => e.t === "end");
  assert.equal(t2.free, "translate-saved"); assert.equal(n(), before);
  // a recipe is written once by Chef Simrah, then free
  const r1 = await ask("How do I cook jollof rice?");
  assert.ok(["recipe", "recipe-new"].includes(r1.free), JSON.stringify(r1).slice(0, 200));
  assert.match(r1.reply, /Ingredients[\s\S]*Steps/);
  before = n();
  const r2 = await ask("jollof rice recipe");
  assert.equal(r2.free, "recipe"); assert.equal(n(), before);
  // not a dish: Simrah's AI answers
  assert.ok(!(await ask("How to make a bamboo raft")).free);
});

test("memory: a compact profile on the server, learnt as she goes, labelled facts replace old ones, and people delete it", async () => {
  const M = await import("../src/chatMemory.js");
  const c = await learner(), id = c.id;
  // the notes kept before 2.42 move into the profile, nothing is lost
  db.run("INSERT INTO chat_memory (id, user_id, text, created_at) VALUES (?,?,?,?)", "m_old1", id, "Runs a boutique in Kaduna", new Date().toISOString());
  db.run("INSERT INTO chat_memory (id, user_id, text, created_at) VALUES (?,?,?,?)", "m_old2", id, "Has two daughters", new Date().toISOString());
  let items = M.memoryItems(id);
  assert.ok(items.some((x) => /boutique in Kaduna/.test(x.text)) && items.some((x) => /two daughters/.test(x.text)), JSON.stringify(items));
  assert.equal(db.get("SELECT COUNT(*) n FROM chat_memory WHERE user_id=?", id).n, 0);
  // labelled facts replace older ones (compression), duplicates are dropped, secrets are refused
  M.learn(id, [{ k: "location", v: "Lives in Kano" }]);
  M.learn(id, [{ k: "location", v: "Lives in Abuja" }, "Has two daughters", "My bank PIN is 1234", { k: "style", v: "Prefers short answers" }]);
  items = M.memoryItems(id);
  assert.equal(items.filter((x) => /^Lives in/.test(x.text)).length, 1);
  assert.ok(items.some((x) => x.text === "Lives in: Abuja"), JSON.stringify(items));
  assert.equal(items.filter((x) => /two daughters/.test(x.text)).length, 1);
  assert.ok(!items.some((x) => /PIN/.test(x.text)));
  // how they use Simrah is counted, the top few kept
  for (const t of ["compress", "compress", "passport", "slides"]) M.noteUse(id, { tool: t });
  assert.match(M.memoryItems(id).find((x) => x.id === "u:tools").text, /compress/);
  assert.ok(M.memoryBrief(id).some((l) => /^Often uses: compress/.test(l)));
  // one small row per person
  assert.ok(db.get("SELECT LENGTH(data) n FROM chat_profile WHERE user_id=?", id).n < 4000);
  // the chat sends the profile, and the AI's labelled notes are learnt
  const r = await c.call("POST", "/api/chat/stream", { messages: [{ role: "user", content: "Hello, I need your help with my plans" }] });
  assert.equal(r.status, 200);
  assert.match(mock.calls.filter((x) => /streamGenerateContent/.test(x.url)).pop().body, /Lives in: Abuja/);
  // people see, delete one, and delete everything through the API
  const list = (await c.call("GET", "/api/chat/memory")).data.items;
  const loc = list.find((x) => /Abuja/.test(x.text));
  const after = (await c.call("DELETE", `/api/chat/memory/${encodeURIComponent(loc.id)}`)).data.items;
  assert.ok(!after.some((x) => /Abuja/.test(x.text)));
  await c.call("DELETE", "/api/chat/memory");
  assert.equal(M.memoryItems(id).length, 0);
});

test("v2.42: picture jobs and PDF compression are recognised in the chat; file locations answered on the phone", async () => {
  const { imageAsk, route } = await import("../public/js/chat/intents.js");
  const { whereFiles } = await import("../public/js/chat/local.js");
  assert.deepEqual(imageAsk("Transform the attached image to a passport size photograph"), { act: "passport", args: { white: true, sheet: "single" } });
  assert.equal(imageAsk("passport photo on an A4 sheet").args.sheet, "a4");
  assert.equal(imageAsk("remove the background").act, "bg");
  assert.equal(imageAsk("rotate it left").args.deg, -90);
  assert.equal(imageAsk("make it black and white").args.preset, "bw");
  assert.deepEqual(imageAsk("resize to 600x600").args, { w: 600, h: 600 });
  assert.equal(imageAsk("add watermark CONFIDENTIAL").args.text, "CONFIDENTIAL");
  assert.equal(imageAsk("compress it to 100kb"), null, "sizes stay with the compressor");
  assert.equal(route("make it a passport photo", { attachments: [{ kind: "image" }] }).op, "image");
  assert.equal(route("make it even smaller", { attachments: [{ kind: "pdf" }] }).op, "pdfsmall");
  assert.ok(whereFiles("where is my file?"));
  assert.equal(whereFiles("where is Kano"), null);
});

test("v2.42.1: the new link preview cards are served at the sizes the tags claim, without the old glasses card", async () => {
  const { SHARE_CARDS } = await import("../src/settings.js");
  for (const c of Object.values(SHARE_CARDS)) {
    assert.match(c.path, /-v\d+\.jpg$/);
    const res = await fetch(base + c.path); assert.equal(res.status, 200); assert.equal(res.headers.get("content-type"), "image/jpeg");
    const buf = Buffer.from(await res.arrayBuffer()); assert.ok(buf.length < 300_000, "small enough for WhatsApp");
    let size = null; for (let i = 2; i < buf.length;) { const m = buf[i + 1], len = buf.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xc3) { size = [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)]; break; } i += 2 + len; }
    assert.deepEqual(size, [c.width, c.height]);
  }
  const html = await (await fetch(base + "/")).text();
  assert.match(html, /cards\/apps(-square)?-v\d+\.jpg/);
  assert.ok(!/her glasses/.test(html));
});

test("v2.42.1: offline chat answers from the phone's pack (rate, saved answers, study notes, memory) and the server sends the pack", async () => {
  const O = await import("../public/js/chat/offline.js");
  const pack = {
    at: new Date().toISOString(), fx: { rate: 1500, at: "2026-12-01T09:00:00Z" },
    knowledge: [{ t: "Spaced repetition", q: "How do I remember what I study?", a: "Review your notes after 1 day, 3 days and a week." }, { t: "JAMB UTME", q: "How is JAMB scored?", a: "Four subjects, 400 marks." }],
    saved: [{ q: "What is the capital of Australia?", reply: "Canberra.", followups: ["Population?"] }],
    memory: [{ text: "Lives in Kano" }],
  };
  assert.match(O.fxOffline("convert $20 to naira", pack.fx), /₦30,000/);
  assert.match(O.fxOffline("₦45,000 in dollars", pack.fx), /\$30/);
  assert.match(O.fxOffline("what is the dollar rate today", pack.fx), /₦1,500/);
  assert.equal(O.fxOffline("euro to naira", pack.fx), null);
  assert.equal(O.offlineAnswer("what is the capital of australia?", pack).md, "Canberra.");
  assert.equal(O.offlineAnswer("Tell me a joke about cats", pack), null);
  const n = O.offlineAnswer("how can I remember what I study for exams", pack);
  assert.equal(n.kind, "notes"); assert.match(n.md, /1 day, 3 days/);
  assert.match(O.offlineAnswer("What do you remember about me?", pack).md, /Lives in Kano/);
  assert.equal(O.offlineAnswer("anything", null), null);
  assert.ok(O.OFFLINE_SKILLS.length >= 4);
  // the pack never throws and keeps the old one when the fetch fails
  globalThis.localStorage ??= { m: {}, getItem(k) { return this.m[k] ?? null; }, setItem(k, v) { this.m[k] = String(v); } };
  O.savePack("u1", { ...pack, at: "2000-01-01T00:00:00Z" });
  const kept = await O.refreshPack("u1", async () => { throw new Error("offline"); });
  assert.equal(kept.fx.rate, 1500);
  const fresh = await O.refreshPack("u1", async () => ({ ...pack, fx: { rate: 1600 } }));
  assert.equal(fresh.fx.rate, 1600); assert.equal(O.loadPack("u1").fx.rate, 1600);

  const c = await learner();
  const r = await c.call("GET", "/api/chat/offline-pack");
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.ok(r.data.at && r.data.fx && Number(r.data.fx.rate) > 0, JSON.stringify(r.data.fx));
  assert.ok(Array.isArray(r.data.knowledge) && r.data.knowledge.length > 0 && r.data.knowledge[0].a);
  assert.ok(Array.isArray(r.data.saved) && Array.isArray(r.data.memory));
  assert.ok(JSON.stringify(r.data).length < 400e3, "small enough for the phone");
  const anon = await fetch(base + "/api/chat/offline-pack");
  assert.equal(anon.status, 401);
});

test("v2.42.2: Docs offline: the PDF libraries are kept on the phone across updates, and document tasks work with no connection", async () => {
  const { readFileSync } = await import("node:fs");
  const sw = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
  assert.match(sw, /const VENDOR = "lwm-vendor-v1"/);
  assert.match(sw, /k !== VENDOR/, "an update must not delete the saved PDF libraries");
  assert.match(sw, /pathname\.startsWith\("\/vendor\/"\)/);
  assert.match(sw, /\\\.\(m\?js\|/, ".mjs files (the PDF reader) are kept too");
  const off = readFileSync(new URL("../public/js/offline.js", import.meta.url), "utf8");
  for (const f of ["pdfjs.mjs", "pdf.worker.mjs", "pdf-lib.js"]) { assert.ok(off.includes(`/vendor/business/${f}`)); assert.ok(readFileSync(new URL(`../public/vendor/business/${f}`, import.meta.url)).length > 1000); }

  const { localDocAi } = await import("../public/js/docs/offlineAi.js");
  const t = "Tenancy agreement between Musa Bello and Ada Okafor. Rent is N850,000 per year, due on 1 March 2027.\n\nThe tenant must give three months notice. Signed in Kaduna.";
  const sum = await localDocAi("summary", t);
  assert.ok(sum.points.length >= 2 && /28 words/.test(sum.oneLine));
  const f = await localDocAi("fields", t);
  assert.deepEqual(f.fields.map((x) => x.value), ["1 March 2027", "N850,000"]);
  const acts = await localDocAi("actions", t);
  assert.ok(acts.items.some((x) => x.when === "1 March 2027" && x.important));
  assert.match((await localDocAi("ask", t, { question: "How much is the rent?" })).answer, /N850,000/);
  assert.equal(await localDocAi("translate", t), null, "translation waits for the connection");
  assert.equal(await localDocAi("summary", "  "), null);
});

test("v2.42.3: a phone holding two releases can't freeze on the splash", async () => {
  const { readFileSync } = await import("node:fs");
  const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), "utf8");
  const html = read("index.html"), main = read("js/main.js"), guard = read("js/boot-guard.js"), sw = read("sw.js");
  // the guard is a plain script before the app's module, so it runs even when the module can't
  assert.ok(html.indexOf('<script src="/js/boot-guard.js"></script>') > -1 && html.indexOf("boot-guard.js") < html.indexOf("/js/main.js"));
  assert.doesNotMatch(guard, /^\s*(import|export)\s/m);
  assert.match(guard, /does not provide/); assert.match(guard, /lwm-shell-/); assert.match(guard, /Repair app/);
  assert.doesNotMatch(guard, /lwm-data|lwm-audio|indexedDB\.deleteDatabase/, "saved courses, recitations and documents are kept");
  assert.match(main, /window\.__simrahBooted\?\.\(\)/);
  // main.js imports only names offline.js has had for many releases; newer ones are loaded when needed
  const names = /import \{([^}]+)\} from "\.\/offline\.js"/.exec(main)[1].split(",").map((s) => s.trim());
  assert.deepEqual(names.sort(), ["claimDevice", "clearOffline", "flush", "online", "pending", "syncCourses"]);
  assert.match(sw, /"\/__asset-hashes"/);
  const res = await fetch(base + "/js/boot-guard.js"); assert.equal(res.status, 200);
});

test("v2.42.4: Formula.js fills the spreadsheet engine's gaps; admin screens are fingerprinted; old copies aren't confirmed; fixed bars stay on screen", async () => {
  const { readFileSync } = await import("node:fs");
  const vm = await import("node:vm");
  const C = await import("../public/js/docs/sheetcalc.js");
  const sheets = [{ name: "S", cells: { A1: "1", A2: "2", A3: "3", B1: "2", B2: "4", B3: "7", C1: "=CORREL(A1:A3,B1:B3)", C2: "=FACT(5)+1", C3: "=SUM(A1:A3)", C4: "=NOSUCH(1)", C5: "=IFERROR(NOSUCH(1),\"x\")" } }];
  assert.deepEqual(C.unknownFunctions(sheets).sort(), ["CORREL", "FACT", "NOSUCH"]);
  const val = (r) => { try { return C.workbook(sheets).value(0, r); } catch (e) { return e.code; } };
  assert.equal(C.formatValue(val("C1")), "#NAME?");
  const ctx = {}; ctx.window = ctx; ctx.self = ctx; vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL("../public/vendor/formulajs/formula.min.js", import.meta.url), "utf8"), ctx);
  C.useMoreFunctions(ctx.formulajs);
  try {
    assert.ok(Math.abs(val("C1") - 0.99339926) < 1e-6);
    assert.equal(val("C2"), 121);
    assert.equal(val("C3"), 6, "the engine's own functions are unchanged");
    assert.equal(C.formatValue(val("C4")), "#NAME?");
    assert.equal(val("C5"), "x");
  } finally { C.useMoreFunctions(null); }
  assert.ok(readFileSync(new URL("../public/vendor/formulajs/LICENSE.txt", import.meta.url), "utf8").includes("MIT License"));

  const m = await (await fetch(base + "/asset-manifest.json")).json();
  assert.ok(m.hashes["/js/views/adminDev.js"], "admin screens have fingerprints");
  assert.ok(!m.files.includes("/js/views/adminDev.js"), "…but are still not part of the first download");
  const r1 = await fetch(base + "/js/ui.js"), etag = r1.headers.get("etag"), lm = r1.headers.get("last-modified");
  assert.ok(etag);
  assert.equal((await fetch(base + "/js/ui.js", { headers: { "if-none-match": etag } })).status, 304);
  assert.equal((await fetch(base + "/js/ui.js", { headers: { "if-modified-since": lm } })).status, 304);
  assert.equal((await fetch(base + "/js/ui.js", { headers: { "if-modified-since": new Date(Date.parse(lm) + 86400e3).toUTCString() } })).status, 200, "a different date gets the file");
  const css = readFileSync(new URL("../public/css/app.css", import.meta.url), "utf8");
  assert.doesNotMatch(css, /main\.page-in, \.main\.page-in \{ animation: [^;]*\bboth\b/);
  assert.doesNotMatch(css, /\.shell > \.main \{ animation: [^;]*\bboth\b/);
});

test("v2.42.5: the phone text reader (Tesseract.js) is served from this site, allowed by the security policy, and tidies its text", async () => {
  const { existsSync, readFileSync } = await import("node:fs");
  const V = (p) => new URL(`../public/vendor/tesseract/${p}`, import.meta.url);
  for (const f of ["tesseract.min.js", "worker.min.js", "core/tesseract-core-lstm.wasm.js", "core/tesseract-core-simd-lstm.wasm.js", "core/tesseract-core-relaxedsimd-lstm.wasm.js", "lang/eng.traineddata.gz", "LICENSE-tesseract.js-core.txt"]) assert.ok(existsSync(V(f)), f);
  assert.match(readFileSync(V("LICENSE-tesseract.js-core.txt"), "utf8"), /Apache License/);
  const res = await fetch(base + "/vendor/tesseract/lang/eng.traineddata.gz");
  assert.equal(res.status, 200); assert.equal(res.headers.get("content-type"), "application/gzip"); assert.ok(!res.headers.get("content-encoding"), "sent as it is (the reader unpacks it)");
  const csp = (await fetch(base + "/")).headers.get("content-security-policy");
  assert.match(csp, /script-src 'self' 'wasm-unsafe-eval';/); assert.doesNotMatch(csp, /'unsafe-eval'/);
  const O = await import("../public/js/docs/ocr.js");
  assert.equal(O.tidy("TENANCY AGREEMENT\n\n\n\nThe rent is due\non 1 March, and\nthe tenant pays.\n~\n|\nSigned"), "TENANCY AGREEMENT\n\nThe rent is due on 1 March, and the tenant pays.\nSigned");
  assert.equal(O.GOOD, 70);
  const docs = readFileSync(new URL("../public/js/views/docs.js", import.meta.url), "utf8"), chat = readFileSync(new URL("../public/js/views/chat.js", import.meta.url), "utf8");
  assert.match(docs, /readOnPhone/); assert.match(docs, /askPhoneReader/); assert.match(readFileSync(new URL("../public/js/docs/ocr.js", import.meta.url), "utf8"), /Download \(6 MB\)/); // v2.42.6 the question moved into ocr.js, shared with uploads
  assert.match(chat, /readOnPhone/); assert.match(chat, /phoneReaderReady\(\)/, "chat never starts the 6 MB download by itself");
});
