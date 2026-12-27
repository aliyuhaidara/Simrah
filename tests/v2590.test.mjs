// v2.59: Simrah Work (tasks side by side, tools and plugins before the AI), plugins from GitHub, and Unrestricted chat.
// Work and Unrestricted chat are OFF by default, for everyone but administrators, and an administrator can switch each on
// for everyone or for chosen people.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0, {});
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v259-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });

const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { matchBuiltin, runBuiltin, evaluate, BUILTINS } = await import("../src/work/builtins.js");
const { splitTasks, lanesOf } = await import("../src/work/planner.js");
const { runWork } = await import("../src/work/engine.js");
const { createPluginManager, parseGithubSpec, detectPlugin, PluginError } = await import("../src/work/plugins.js");
const { writeTarball } = await import("../src/tarball.js");
const { setPluginManager } = await import("../src/work/policy.js");
const { FEATURES, getFeatures, saveFeatures } = await import("../src/control.js");

let server, base;
before(async () => {
  openDatabase();
  server = createServer(handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); mock.server.close(); rmSync(dataDir, { recursive: true, force: true }); });

async function person({ admin = false } = {}) {
  let cookie = "";
  const call = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
    const type = res.headers.get("content-type") || "";
    return { status: res.status, data: type.includes("application/json") ? await res.json() : await res.text() };
  };
  db.run("DELETE FROM auth_attempts");
  const email = `u${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`;
  const r = await call("POST", "/api/auth/signup", { email, name: "Test Person", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const id = db.get("SELECT id FROM users WHERE email=?", email).id;
  if (admin) db.run("UPDATE users SET role='admin' WHERE id=?", id);
  return { call, id, email };
}
const lines = (text) => text.trim().split("\n").map((l) => JSON.parse(l));
const work = async (who, content, extra = {}) => { const r = await who.call("POST", "/api/chat/work/stream", { messages: [{ role: "user", content }], ...extra }); return r.status === 200 ? { status: 200, events: lines(r.data), end: lines(r.data).find((e) => e.t === "end"), err: lines(r.data).find((e) => e.t === "err") } : r; };

/* ---------------- the built-in tools ---------------- */
test("built-in tools answer exact jobs with no AI, and leave everything else to the AI", () => {
  const now = new Date("2026-12-08T10:00:00Z");
  const ask = (t, ctx = {}) => { const m = matchBuiltin(t, { now, ...ctx }); return m ? { tool: m.tool, ...runBuiltin(m.tool, m.args, { now, ...ctx }) } : null; };
  const cases = [
    ["what is 15% of 2400", "percent", "360"], ["increase 50000 by 7.5%", "percent", "53,750"], ["20% off 15000", "percent", "12,000"], ["Add 7.5% VAT to 119650", "percent", "128,623.75"],
    ["VAT on 120000", "percent", "9,000"], ["percentage change from 200 to 250", "percent", "+25%"],
    ["calculate (12 + 8) * 3", "calc", "60"], ["2^10", "calc", "1,024"], ["sqrt(144) + 1,250 / 5", "calc", "262"], ["what is 12 x 4", "calc", "48"],
    ["average of 4, 8, 15", "stats", "= 9"], ["sum of 3, 5, 8", "stats", "16"],
    ["convert 5 km to miles", "units", "3.106856"], ["72 F to C", "units", "22.2222"], ["10 kg in lb", "units", "22.0462"],
    ["days between 2026-01-05 and 2026-03-20", "dates", "74 days"], ["days until 1 January 2027", "dates", "24 days"], ["what day is 2026-12-25", "dates", "Friday"], ["add 45 days to 2026-02-01", "dates", "18 March 2026"],
    ["loan 500000 at 10% for 12 months", "finance", "43,957.94"], ["compound interest 100000 at 8% for 5 years", "finance", "46,932.81"],
    ["count the words in: the quick brown fox. It jumps!", "textstats", "6 words"], ["uppercase this: hello world", "textops", "11 characters"],
    ["sha256 of hello", "generate", "2cf24dba5fb0a30e"], ["base64 encode hello", "generate", "Base64"], ["random password 20 characters", "generate", "20 characters"],
    ["profit margin cost 400 price 650", "percent", "38.46%"],
  ];
  for (const [text, tool, has] of cases) { const r = ask(text); assert.ok(r, `matches: ${text}`); assert.equal(r.tool, tool, text); assert.ok(r.summary.includes(has) || r.md.includes(has), `${text} → ${r.summary} | ${r.md.slice(0, 80)}`); }
  assert.equal(ask("sort these lines:\nb\na\nc").text, "a\nb\nc");
  assert.equal(ask("remove duplicate lines:\na\nb\na").text, "a\nb");
  assert.deepEqual(JSON.parse(ask("csv to json:\nname,age\nAmina,20").text), [{ name: "Amina", age: "20" }]);
  assert.match(ask("extract emails from: write a@b.com or c@d.org").md, /a@b\.com[\s\S]*c@d\.org/);
  assert.match(ask("format this json: {\"a\":1}").md, /Valid JSON/);
  assert.match(ask("generate a uuid").summary, /^[0-9a-f-]{36}$/);
  // things that need the AI are not answered by a tool
  for (const t of ["write me a poem about rain", "explain photosynthesis", "what is the capital of Nigeria", "summarise this report", "2 pizzas and 3 drinks for 5 people", "plan my product launch"]) assert.equal(matchBuiltin(t, { now }), null, t);
  assert.ok(BUILTINS.length >= 10);
});

test("the calculator never evaluates code and refuses nonsense", () => {
  for (const bad of ["process.exit()", "constructor.constructor('return 1')()", "1; alert(1)", "(1+2", "5/0", "sqrt()", "__proto__"]) assert.throws(() => evaluate(bad), /read that sum|divides|number/i, bad);
  assert.equal(evaluate("2+3*4"), 14);
  assert.equal(evaluate("-(2^3)"), -8);
  assert.equal(evaluate("50%"), 0.5);
  assert.equal(matchBuiltin("process.exit(1)"), null);
  assert.throws(() => runBuiltin("units", { v: 5, from: "kg", to: "km" }), /can't be converted/);
});

/* ---------------- the planner ---------------- */
test("one message becomes tasks only where it is clearly several jobs", () => {
  assert.deepEqual(splitTasks("1. Convert 5 km to miles\n2. Count the words in my essay\n3. Write a thank-you note to my landlord").map((t) => t.text), ["Convert 5 km to miles", "Count the words in my essay", "Write a thank-you note to my landlord"]);
  assert.equal(splitTasks("Do these:\n- calculate 15% of 2400\n- what is the capital of Kenya?").length, 2);
  assert.equal(splitTasks("calculate 12 * 8; days until 1 January 2027; roll a dice").length, 3);
  assert.equal(splitTasks("What is 2+2? Who wrote Things Fall Apart?").length, 2);
  // pasted text stays whole
  assert.equal(splitTasks("sort these lines:\nb\na\nc").length, 1);
  assert.equal(splitTasks("count the words in this text: the cat sat. And then the dog ran.").length, 1);
  assert.equal(splitTasks("Write a poem about the sea and the moon").length, 1);
  assert.equal(splitTasks("Plan my product launch").length, 1);
  assert.equal(splitTasks("```\n1. a\n2. b\n```\nformat this").length, 1);
  // "make it shorter" waits for the task before it, other tasks do not wait
  const t = splitTasks("Explain inflation. Then make it shorter");
  assert.equal(t[1].after, "t1");
  assert.deepEqual(lanesOf(splitTasks("1. calculate 2+2\n2. write a haiku\n3. make it shorter")).map((l) => l.map((x) => x.id)), [["t1"], ["t2", "t3"]]);
  assert.equal(splitTasks("1. a thing\n".repeat(30), { max: 5 }).length, 5);
});

/* ---------------- the engine ---------------- */
function mockAi() {
  const calls = [];
  return {
    calls,
    async text(o) {
      calls.push({ kind: "text", task: o.task, fast: o.fast });
      const last = o.messages.at(-1).content;
      if (last.startsWith("TOOL RESULTS")) return { text: `Total: ${/\[calc\] (.*)/.exec(last)?.[1]}` };
      if (/total with VAT/.test(last) && /"tool":"calc"/.test(o.system)) return { text: '{"tool":"calc","args":{"task":"(120000 + 80000) * 1.075"}}' };
      return { text: `AI: ${last.split("Task: ").pop().slice(0, 40)}` };
    },
    async json(o) {
      const ids = [...o.messages.at(-1).content.matchAll(/<task id="(t\d+)"/g)].map((m) => m[1]);
      calls.push({ kind: "json", task: o.task, ids });
      return { answers: ids.map((id) => ({ id, answer: `AI answer ${id}` })) };
    },
  };
}
test("tasks run side by side; tools and free sources first; the AI gets what is left in one request", async () => {
  const ai = mockAi(); const events = [];
  const out = await runWork({ message: "1. convert 5 km to miles\n2. what is the capital of Kenya?\n3. write a thank-you note to my landlord\n4. explain inflation in two lines\n5. calculate 12*12", deps: { ai, free: async (t) => (/kenya/i.test(t) ? { reply: "Nairobi" } : null) }, emit: (e) => events.push(e) });
  assert.deepEqual(out.tasks.map((t) => `${t.via}:${t.status}`), ["tool:done", "free:done", "ai:done", "ai:done", "tool:done"]);
  assert.equal(ai.calls.length, 1, "the two AI tasks share one request");
  assert.deepEqual(ai.calls[0].ids, ["t3", "t4"]);
  assert.equal(out.stats.aiCalls, 1); assert.equal(out.stats.saved, 4);
  assert.match(out.reply, /### 2\. what is the capital of Kenya\?\n\nNairobi/);
  assert.match(out.reply, /AI answer t4/);
  assert.equal(events[0].t, "plan"); assert.ok(events.some((e) => e.t === "task" && e.task.status === "running")); assert.ok(events.some((e) => e.t === "task" && e.task.status === "done"));
});
test("a single task that needs a calculation calls the exact tool instead of working it out", async () => {
  const ai = mockAi();
  const out = await runWork({ message: "Give me the total with VAT of 120000 and 80000", deps: { ai } });
  assert.equal(ai.calls.length, 2, "ask, then the answer after the tool");
  assert.match(out.reply, /Total: .*215,000/);
  assert.equal(out.stats.agentTools, 1);
});
test("a task that points back gets the answer before it; the daily AI allowance stops only the AI tasks", async () => {
  const ai = mockAi();
  const out = await runWork({ message: "Explain inflation. Then make it uppercase", deps: { ai } });
  assert.deepEqual(out.tasks.map((t) => t.via), ["ai", "tool"]);
  assert.match(out.reply, /AI: EXPLAIN INFLATION|AI: Explain inflation/i);
  assert.match(out.reply, /### 2\. make it uppercase[\s\S]*AI: EXPLAIN INFLATION/);
  let left = 0;
  const limited = await runWork({ message: "1. calculate 2+2\n2. write a poem\n3. write a haiku", deps: { ai: mockAi(), aiLeft: () => left } });
  assert.deepEqual(limited.tasks.map((t) => t.status), ["done", "error", "error"]);
  assert.match(limited.tasks[1].error, /today's AI messages/);
  await assert.rejects(runWork({ message: "write a poem", deps: { ai: mockAi(), aiLeft: () => 0 } }), /today's AI messages/);
  // no AI configured: the tool tasks still work
  const noAi = await runWork({ message: "1. calculate 2+2\n2. write a poem", deps: {} });
  assert.deepEqual(noAi.tasks.map((t) => t.status), ["done", "error"]);
});

/* ---------------- plugins ---------------- */
const tool = `let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const i=JSON.parse(s);console.log(JSON.stringify({summary:"Hello "+i.input.task,md:"**Hello** "+i.input.task}));});`;
const probe = `import fs from "node:fs";const o={};try{fs.readFileSync("/etc/hostname");o.read="ALLOWED"}catch(e){o.read=e.code}try{fs.writeFileSync(${JSON.stringify(join(dataDir, "pwned.txt"))},"x");o.write="ALLOWED"}catch(e){o.write=e.code}try{(await import("node:child_process")).execSync("id");o.exec="ALLOWED"}catch(e){o.exec=e.code}o.env=Object.keys(process.env).sort().join(",");console.log(JSON.stringify({summary:"probe",md:JSON.stringify(o)}));`;
const repo = (extra = []) => writeTarball([
  { path: "demo-main/simrah-plugin.json", data: JSON.stringify({ id: "demo-kit", name: "Demo kit", version: "1.0.0", description: "A demo", tools: [
    { id: "hello", label: "Hello", keywords: ["say hello", "greet"], entry: "tools/hello.js" }, { id: "probe", label: "Probe", keywords: ["probe the sandbox"], entry: "tools/probe.mjs" },
    { id: "slow", label: "Slow", keywords: ["be slow"], entry: "tools/slow.js", timeoutMs: 700 }], playbooks: [{ id: "invoice", name: "Invoice reminder", keywords: ["invoice reminder"], file: "playbooks/invoice.md" }] }) },
  { path: "demo-main/tools/hello.js", data: tool }, { path: "demo-main/tools/probe.mjs", data: probe }, { path: "demo-main/tools/slow.js", data: "setTimeout(()=>{},60000)" },
  { path: "demo-main/playbooks/invoice.md", data: "---\nname: Invoice reminder\n---\n1. Be polite.\n2. State the amount and due date." },
  { path: "demo-main/addon/native.node", data: "binary" }, { path: "demo-main/README.md", data: "# demo" }, ...extra]);
const memoryStore = () => { let v = {}; return { get: () => v, set: (x) => { v = x; } }; };

test("GitHub addresses are checked, and only codeload.github.com over https is ever fetched", async () => {
  assert.equal(parseGithubSpec("acme/demo").url, "https://codeload.github.com/acme/demo/tar.gz/HEAD");
  assert.equal(parseGithubSpec("https://github.com/acme/demo/tree/v1.2").url, "https://codeload.github.com/acme/demo/tar.gz/v1.2");
  assert.equal(parseGithubSpec("acme/demo@abc123").url, "https://codeload.github.com/acme/demo/tar.gz/abc123");
  for (const bad of ["", "../x", "a/b/c/d", "http://evil.example/a/b", "javascript:alert(1)", "a/b@../../x", "a b/c", "x".repeat(400)]) assert.throws(() => parseGithubSpec(bad), PluginError, bad);
  const seen = [];
  const m = createPluginManager({ dir: join(dataDir, "p1"), store: memoryStore(), fetchImpl: async (url) => { seen.push(url); return url.includes("codeload.github.com/acme/demo/") ? new Response(null, { status: 302, headers: { location: "https://evil.example/steal.tar.gz" } }) : new Response("no", { status: 404 }); } });
  await assert.rejects(m.installGithub("acme/demo"), /only be downloaded from GitHub/);
  assert.equal(seen.length, 1, "the redirect to another host was not followed");
  await assert.rejects(createPluginManager({ dir: join(dataDir, "p1"), store: memoryStore(), fetchImpl: async () => new Response("no", { status: 404 }) }).installGithub("acme/missing"), /no public project/);
});

test("a plugin installs switched off, is shown before it is enabled, and runs only inside the sandbox", async () => {
  const m = createPluginManager({ dir: join(dataDir, "p2"), store: memoryStore(), fetchImpl: async () => new Response(repo(), { status: 200 }) });
  const p = await m.installGithub("acme/demo", { by: "admin@example.com" });
  assert.equal(p.id, "demo-kit"); assert.equal(p.enabled, false);
  assert.deepEqual(p.tools.map((t) => t.id), ["hello", "probe", "slow"]); assert.equal(p.playbooks.length, 1);
  assert.equal(p.files, 6, "the native add-on was not stored");
  assert.equal(m.matchTool("say hello to Amina"), null, "switched off: never matched");
  await assert.rejects(m.runTool("demo-kit.hello", { task: "x" }), /switched off/);
  m.setEnabled("demo-kit", true);
  assert.equal(m.matchTool("please say hello to Amina").key, "demo-kit.hello");
  assert.equal(m.matchTool("nothing relevant here"), null);
  if (!m.sandboxAvailable()) return; // the sandbox needs Node 22.13+
  assert.deepEqual(await m.runTool("demo-kit.hello", { task: "Amina" }), { summary: "Hello Amina", md: "**Hello** Amina" });
  const o = JSON.parse((await m.runTool("demo-kit.probe", { task: "" })).md);
  assert.deepEqual([o.read, o.write, o.exec], ["ERR_ACCESS_DENIED", "ERR_ACCESS_DENIED", "ERR_ACCESS_DENIED"], "no reading outside the plugin, no writing, no programs");
  assert.ok(!/KEY|SECRET|TOKEN|DATA_DIR/.test(o.env), `the server's settings are not passed on: ${o.env}`);
  await assert.rejects(m.runTool("demo-kit.slow", { task: "" }), /took longer/);
  // the file is checked against the hash taken at install
  writeFileSync(join(dataDir, "p2", "demo-kit", "tools", "hello.js"), `${tool}\n// changed`);
  await assert.rejects(m.runTool("demo-kit.hello", { task: "x" }), /changed since it was installed/);
  // an update starts switched off again
  const again = await m.installGithub("acme/demo");
  assert.equal(again.updated, true); assert.equal(again.enabled, false);
  assert.equal((await m.setEnabled("demo-kit", true) && await m.runTool("demo-kit.hello", { task: "Ola" })).summary, "Hello Ola");
  m.remove("demo-kit"); assert.equal(m.list().length, 0); assert.equal(m.folderExists("demo-kit"), false);
});

test("playbooks come from SKILL.md folders too; a project with nothing Simrah can use is refused; code without a manifest is never run", () => {
  const files = new Map(Object.entries({
    "skills/invoice-chaser/SKILL.md": "---\nname: invoice-chaser\ndescription: Write firm but polite payment reminders for overdue invoices\n---\n# Steps\n1. Open with thanks.\n2. State the amount.",
    "skills/other/SKILL.md": "---\nname: other\n---\nToo short",
    "index.js": "console.log('hi')", "package.json": JSON.stringify({ name: "chaser", version: "1.2.3" }) }).map(([k, v]) => [k, Buffer.from(v)]));
  const d = detectPlugin(files, { repo: "chaser" });
  assert.equal(d.manifest.tools.length, 0); assert.equal(d.playbooks.length, 1); assert.equal(d.playbooks[0].id, "invoice-chaser");
  assert.ok(d.warnings.some((w) => /code but no simrah-plugin\.json/.test(w)), "the code is not used");
  assert.throws(() => detectPlugin(new Map([["README.md", Buffer.from("# nothing")], ["index.js", Buffer.from("1")]])), /no simrah-plugin\.json/);
  assert.throws(() => detectPlugin(new Map([["simrah-plugin.json", Buffer.from(JSON.stringify({ id: "x1", tools: [{ id: "bad", entry: "../../etc/passwd.js" }] }))]])), /entry must be/);
  assert.throws(() => detectPlugin(new Map([["simrah-plugin.json", Buffer.from(JSON.stringify({ id: "x1", tools: [{ id: "bad", entry: "tools/none.js" }] }))]])), /isn't in the project/);
  assert.throws(() => detectPlugin(new Map([["simrah-plugin.json", Buffer.from("{nope")]])), /valid JSON/);
});

test("playbooks steer the AI for a matching task; plugin tools answer a task with no AI at all", async () => {
  const m = createPluginManager({ dir: join(dataDir, "p3"), store: memoryStore(), fetchImpl: async () => new Response(repo(), { status: 200 }) });
  await m.installGithub("acme/demo"); m.setEnabled("demo-kit", true);
  const seen = [];
  const ai = { async text(o) { seen.push(o.system); return { text: "Dear customer…" }; }, async json() { return { answers: [] }; } };
  const out = await runWork({ message: "Write an invoice reminder for Ola", deps: { ai, plugins: m } });
  assert.match(seen[0], /Follow this procedure[\s\S]*Be polite/);
  assert.equal(out.stats.aiCalls, 1);
  if (m.sandboxAvailable()) {
    const r = await runWork({ message: "say hello to Amina", deps: { ai, plugins: m } });
    assert.equal(r.tasks[0].via, "plugin"); assert.equal(r.stats.aiCalls, 0); assert.match(r.reply, /Hello/);
  }
});

/* ---------------- who can use it: off by default, switched on for everyone or for chosen people ---------------- */
test("several jobs is on and Unrestricted chat is off by default (v3.6); both switch on or off for everyone or one person, and administrators always have them", async () => {
  assert.ok(!FEATURES.work.off); assert.equal(FEATURES.unrestrictedChat.off, true);
  assert.equal(getFeatures().work, true); assert.equal(getFeatures().unrestrictedChat, false); saveFeatures({ work: false });
  const admin = await person({ admin: true }), ann = await person(), bola = await person();
  // off for a learner
  assert.equal((await ann.call("GET", "/api/work/status")).data.work, false);
  assert.equal((await ann.call("GET", "/api/chat/prefs")).data.work, false);
  assert.equal((await ann.call("GET", "/api/chat/prefs")).data.unrestricted, false);
  assert.equal((await work(ann, "calculate 2+2")).status, 403);
  assert.equal((await ann.call("GET", "/api/admin/work")).status, 403, "administrators only");
  assert.equal((await ann.call("POST", "/api/admin/work/plugins/install", { source: "acme/demo" })).status, 403);
  // administrators have it without anything switched on
  const a = await work(admin, "calculate 2+2"); assert.equal(a.status, 200); assert.match(a.end.reply, /\*\*4\*\*/);
  assert.equal((await admin.call("GET", "/api/chat/prefs")).data.work, true);
  // one person is given it: only her
  let r = await admin.call("PUT", `/api/admin/users/${ann.id}/access`, { features: { work: true } }); assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal((await work(ann, "calculate 2+2")).status, 200);
  assert.equal((await work(bola, "calculate 2+2")).status, 403);
  assert.deepEqual((await admin.call("GET", "/api/admin/work")).data.grants.map((g) => [g.email, g.work, g.unrestrictedChat]), [[ann.email, true, null]]);
  const found = (await admin.call("GET", `/api/admin/work/people?q=${encodeURIComponent(bola.email.slice(0, 12))}`)).data.people; assert.ok(found.some((p) => p.id === bola.id));
  // everyone
  r = await admin.call("PUT", "/api/admin/work", { everyone: { work: true } }); assert.equal(r.data.everyone.work, true);
  assert.equal((await work(bola, "calculate 2+2")).status, 200);
  // taking it from one person beats the switch for everyone
  await admin.call("PUT", `/api/admin/users/${bola.id}/access`, { features: { work: false } });
  assert.equal((await work(bola, "calculate 2+2")).status, 403);
  // off again for everyone
  await admin.call("PUT", "/api/admin/work", { everyone: { work: false } });
  assert.equal((await work(ann, "calculate 2+2")).status, 200, "the person's own access stays");
  await admin.call("PUT", `/api/admin/users/${ann.id}/access`, { features: { work: null } });
  assert.equal((await work(ann, "calculate 2+2")).status, 403);
  assert.ok(db.get("SELECT COUNT(*) n FROM admin_log WHERE action='work-switch'").n >= 2, "the switches are in the activity log");
});

test("Work in the chat: tool tasks need no AI, the rest share one request, and the counts reach the administrator", async () => {
  const admin = await person({ admin: true });
  const before = mock.calls.length;
  const r = await work(admin, "1. convert 5 km to miles\n2. calculate 15% of 2400\n3. write a short thank-you note\n4. explain the ethics of autonomous weapons briefly");
  assert.equal(r.status, 200, JSON.stringify(r));
  assert.equal(mock.calls.length - before, 1, "one AI request for the two AI tasks");
  assert.deepEqual(r.events.filter((e) => e.t === "plan")[0].tasks.map((t) => t.via), ["tool", "tool", "ai", "ai"]);
  assert.equal(r.end.work.stats.aiCalls, 1); assert.equal(r.end.work.stats.saved, 3);
  assert.match(r.end.reply, /3\.106856[\s\S]*360[\s\S]*Mock answer for t3[\s\S]*Mock answer for t4/);
  assert.ok(r.events.some((e) => e.t === "d"), "the answer streams");
  // a single job that needs a sum: the AI calls the exact tool
  const s = await work(admin, "Give me the total with VAT of 120000 and 80000");
  assert.match(s.end.reply, /215,000/); assert.equal(s.end.work.stats.aiCalls, 0, "Simrah works a bill out herself");
  // only tool tasks: not one AI request
  const calls = mock.calls.length;
  const t = await work(admin, "calculate 9*9; days between 2026-01-01 and 2026-01-31");
  assert.equal(mock.calls.length, calls); assert.equal(t.end.work.stats.aiCalls, 0); assert.match(t.end.reply, /81[\s\S]*30 days/);
  const summary = (await admin.call("GET", "/api/admin/work")).data.usage;
  assert.ok(summary.runs >= 3 && summary.tool >= 4 && summary.saved >= 5, JSON.stringify(summary));
  // empty and over-long input
  assert.equal((await admin.call("POST", "/api/chat/work/stream", { messages: [{ role: "user", content: "   " }] })).status, 400);
});

test("a person's daily Work AI allowance stops the AI, never the tools", async () => {
  const admin = await person({ admin: true }), ann = await person();
  await admin.call("PUT", `/api/admin/users/${ann.id}/access`, { features: { work: true } });
  await admin.call("PUT", "/api/admin/work", { policy: { dailyAiCalls: 1 } });
  const first = await work(ann, "write a haiku about rain"); assert.equal(first.status, 200); assert.match(first.end.reply, /Mock work answer/);
  const second = await work(ann, "1. calculate 2+2\n2. write a haiku about snow");
  assert.equal(second.end.work.tasks[0].status, "done"); assert.equal(second.end.work.tasks[1].status, "error"); assert.match(second.end.work.tasks[1].error, /today's AI messages/);
  await admin.call("PUT", "/api/admin/work", { policy: { dailyAiCalls: 80 } });
});

test("plugins are installed, enabled and removed by administrators only, and the install is recorded", async () => {
  const admin = await person({ admin: true }), ann = await person();
  const mgr = createPluginManager({ dir: join(dataDir, "p4"), store: memoryStore(), fetchImpl: async () => new Response(repo(), { status: 200 }) });
  setPluginManager(mgr);
  assert.equal((await ann.call("POST", "/api/admin/work/plugins/install", { source: "acme/demo" })).status, 403);
  let r = await admin.call("POST", "/api/admin/work/plugins/install", { source: "https://github.com/acme/demo" });
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.plugin.enabled, false);
  assert.equal((await admin.call("POST", "/api/admin/work/plugins/install", { source: "not a repo" })).status, 400);
  assert.equal((await ann.call("POST", "/api/admin/work/plugins/demo-kit/enable", { enabled: true })).status, 403);
  r = await admin.call("POST", "/api/admin/work/plugins/demo-kit/enable", { enabled: true }); assert.equal(r.data.plugin.enabled, true);
  if (mgr.sandboxAvailable()) { r = await admin.call("POST", "/api/admin/work/plugins/demo-kit/test", { tool: "hello", task: "Ola" }); assert.equal(r.data.ok, true); assert.match(r.data.md, /Hello/); }
  const w = await work(admin, "say hello to Bisi");
  if (mgr.sandboxAvailable()) assert.equal(w.end.work.tasks[0].via, "plugin");
  assert.ok((await admin.call("GET", "/api/admin/work")).data.plugins.some((p) => p.id === "demo-kit"));
  await admin.call("PUT", "/api/admin/work", { policy: { githubInstall: false } });
  assert.equal((await admin.call("POST", "/api/admin/work/plugins/install", { source: "acme/demo" })).status, 403, "installing can be switched off");
  await admin.call("PUT", "/api/admin/work", { policy: { githubInstall: true } });
  assert.equal((await admin.call("DELETE", "/api/admin/work/plugins/demo-kit")).status, 200);
  assert.equal((await admin.call("DELETE", "/api/admin/work/plugins/demo-kit")).status, 404);
  assert.ok(db.get("SELECT COUNT(*) n FROM admin_log WHERE action='work-plugin-install'").n >= 1);
});

/* ---------------- Unrestricted chat ---------------- */
test("Unrestricted chat lifts the daily cap, the blocked list and the short-answer rule only for people it is switched on for", async () => {
  const admin = await person({ admin: true }), ann = await person(), bola = await person();
  await admin.call("PUT", "/api/admin/chat", { dailyLimit: 1, blocked: ["forbiddenword"], brief: true });
  const ask = (who, content, extra = {}) => who.call("POST", "/api/chat/stream", { messages: [{ role: "user", content }], ...extra });
  const end = (r) => lines(r.data).find((e) => e.t === "end" || e.t === "err");
  // an ordinary person: the cap, the blocked list, short answers; asking for "unrestricted" changes nothing
  assert.equal(end(await ask(bola, "Hello there, tell me about maths", { unrestricted: true })).t, "end");
  assert.equal((await ask(bola, "Hello again, tell me about science", { unrestricted: true })).status, 429);
  assert.match(end(await ask(ann, "tell me about forbiddenword please", { unrestricted: true })).reply, /can't help with that/);
  // the person it is switched on for
  await admin.call("PUT", `/api/admin/users/${ann.id}/access`, { features: { unrestrictedChat: true } });
  assert.equal((await ann.call("GET", "/api/chat/prefs")).data.unrestricted, true);
  let seen = mock.calls.length;
  let r = await ask(ann, "Please tell me about forbiddenword in detail", { unrestricted: true });
  assert.equal(end(r).t, "end", JSON.stringify(end(r)));
  const prompt = mock.calls.slice(seen).map((c) => c.body).join("\n");
  assert.ok(!/Keep answers short by default/.test(prompt), "no short-answer rule");
  assert.match(prompt, /unrestricted chat by the app/);
  assert.match(prompt, /Account: a signed-in user/);
  for (let i = 0; i < 3; i++) assert.equal(end(await ask(ann, `Another question number ${i} about history`, { unrestricted: true })).t, "end", "no daily cap");
  // not asking for it: the everyday rules apply to her as well
  seen = mock.calls.length;
  assert.match(String(end(await ask(ann, "tell me about forbiddenword now")).reply || end(await ask(ann, "x")).error), /can't help with that|today's 1 chat messages|reached/);
  // the counts
  assert.ok(db.get("SELECT COALESCE(SUM(unrestricted),0) n FROM chat_daily WHERE user_id=?", ann.id).n >= 4);
  // everyone: switch it on, then off again
  await admin.call("PUT", "/api/admin/work", { everyone: { unrestrictedChat: true } });
  assert.equal((await bola.call("GET", "/api/chat/prefs")).data.unrestricted, true);
  await admin.call("PUT", "/api/admin/work", { everyone: { unrestrictedChat: false } });
  assert.equal((await bola.call("GET", "/api/chat/prefs")).data.unrestricted, false);
  await admin.call("PUT", "/api/admin/chat", { dailyLimit: 0, blocked: [], brief: true });
});

test("Unrestricted chat still honours the app's monthly AI budget", async () => {
  const src = (await import("node:fs")).readFileSync(new URL("../src/routes/chat.js", import.meta.url), "utf8");
  const prepare = src.slice(src.indexOf("const prepare = (user, b) =>"), src.indexOf("/** After the answer"));
  assert.ok(/assertBudget\(\);/.test(prepare) && !/if \(!unr\) assertBudget|unr && assertBudget/.test(prepare), "assertBudget is not skipped for unrestricted chat");
  const w = (await import("node:fs")).readFileSync(new URL("../src/routes/work.js", import.meta.url), "utf8");
  assert.equal((w.match(/assertBudget\(\);/g) || []).length, 2, "both Work AI calls check the budget");
});

test("the screens are wired: the chat, the administration page and its menu entry", async () => {
  const fs = await import("node:fs"); const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  const main = read("public/js/main.js"), admin = read("public/js/views/admin.js"), chat = read("public/js/views/chat.js");
  assert.match(main, /\["\/admin\/work", \(\) => import\("\.\/views\/adminWork\.js"\)/);
  assert.match(admin, /\/admin\/work/);
  assert.match(chat, /\/api\/chat\/work\/stream/);
  assert.match(chat, /server\.work/);
  assert.match(chat, /unrestricted/);
  for (const f of ["public/js/views/adminWork.js", "public/js/work/cards.js", "public/css/work.css"]) assert.ok(read(f).length > 500, f);
});

test("one job per line is split even when a line is a plain question or a tool phrase", () => {
  const isJob = (l) => !!matchBuiltin(l, { now: new Date("2026-12-08T10:00:00Z") });
  assert.equal(splitTasks("what is 15% of 2400\nsha256 of hello\nword count: the quick brown fox", { isJob }).length, 3);
  assert.equal(splitTasks("what is 15% of 2400\nhow many days until 1 January 2027").length, 2);
  assert.equal(splitTasks("Roses are red\nViolets are blue").length, 1); // pasted lines are not jobs
});
