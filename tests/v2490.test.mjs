import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "simrah-v249-"));
const { openDatabase, db } = await import("../src/db.js");
openDatabase();
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("chat replies never show the notes, reasoning or tool calls, whatever marker the model used", async () => {
  const { splitReply, safeRange, scrub } = await import("../src/engine/replyClean.js");
  const cases = [
    ['Here is your deck.\n<<<META {"title":"Deck","do":{"tool":"deck"}}', "Here is your deck.", "do"],
    ['Done.\n<<META {"title":"T","remember":[]}', "Done.", "title"],
    ['Your CV is ready.\nMETA: {"title":"CV","followups":["more"]}', "Your CV is ready.", "followups"],
    ['Sure.\n```json\n{"title":"Budget","remember":[]}\n```', "Sure.", "title"],
    ['Answer.\n{"title":"Chat","remember":[],"actions":[],"followups":[],"do":null}', "Answer.", "followups"],
    ["<think>planning the tool</think>\n\nThe answer is 42.", "The answer is 42.", null],
    ["[Done with a phone tool: compress]\nYour file is 98 KB.", "Your file is 98 KB.", null],
    ['Okay.\n<tool_call>{"name":"run_tool"}</tool_call>\nAll set.', "Okay.\n\nAll set.", null],
  ];
  for (const [input, reply, key] of cases) {
    const r = splitReply(input);
    assert.equal(r.reply, reply, input);
    if (key) assert.ok(key in r.meta, `${key} in meta for ${input}`);
  }
  assert.equal(splitReply("Plain answer with {braces} and x<y.").reply, "Plain answer with {braces} and x<y.");
  assert.equal(scrub("TOOL RESULTS (not from the researcher):\nHello"), "Hello");
  let all = "", shown = "", sent = 0;
  for (const ch of '<think>hmm</think>Hello there.\n<<META {"title":"x"}') { all += ch; const r = safeRange(all); if (sent < r.from) sent = r.from; if (r.upto > sent) { shown += all.slice(sent, r.upto); sent = r.upto; } if (r.hidden) break; }
  assert.equal(shown.trim(), "Hello there.");
  assert.match(read("src/routes/chat.js"), /splitMeta\(text\) \{ return splitReply\(text\); \}/);
});

test("a slow answer is handed off and collected; a quick one answers normally", async () => {
  const h = await import("../src/handoff.js");
  h.setHandoffAfter(30);
  const user = { id: "u_ho" }, res = { headersSent: false };
  const quick = await h.maybeHandOff(Promise.resolve({ fast: true }), { res, user, path: "/api/x", describeError: () => ({ status: 500, body: {} }) });
  assert.deepEqual(quick.value, { fast: true });
  const slow = await h.maybeHandOff(new Promise((r) => setTimeout(() => r({ text: "deep answer" }), 120)), { res, user, path: "/api/research/projects/p/ai", describeError: () => ({ status: 500, body: {} }) });
  assert.match(slow.ticket.handoff, /^ho_/);
  assert.equal(h.collect(slow.ticket.handoff, user).status, 202);
  assert.throws(() => h.collect(slow.ticket.handoff, { id: "someone-else" }), /expired/);
  await new Promise((r) => setTimeout(r, 200));
  const done = h.collect(slow.ticket.handoff, user);
  assert.equal(done.status, 200);
  assert.equal(done.body.text, "deep answer");
  const failing = await h.maybeHandOff(new Promise((_, no) => setTimeout(() => no(new Error("boom")), 80)), { res, user, path: "/api/y", describeError: (e) => ({ status: 502, body: { error: `AI: ${e.message}` } }) });
  await new Promise((r) => setTimeout(r, 150));
  assert.deepEqual(h.collect(failing.ticket.handoff, user), { status: 502, body: { error: "AI: boom" } });
  assert.equal(h.canHandOff({ method: "POST", headers: { "x-can-wait": "1" } }, "/api/chat/stream", user), false);
  assert.equal(h.canHandOff({ method: "POST", headers: { "x-can-wait": "1" } }, "/api/research/tools/critique", user), true);
  const api = read("public/js/api.js");
  assert.match(api, /"x-can-wait": "1"/);
  assert.match(api, /collectHandoff\(data, opts\)/);
  assert.match(read("src/routes/chat.js"), /line\(\{ t: "k" \}\), 15_000/);
});

test("parts of the app can be limited to plans, enforced on the server, with an upgrade answer", async () => {
  const control = await import("../src/control.js");
  await import("../src/plans.js");
  const { putSetting } = await import("../src/settings.js");
  db.run("INSERT INTO users (id,email,name,password_hash,role,created_at,plan) VALUES ('u_free','f@x.ng','F','x','learner','2026-01-01T00:00:00Z','free')");
  db.run("INSERT INTO users (id,email,name,password_hash,role,created_at,plan,plan_until) VALUES ('u_pro','p@x.ng','P','x','learner','2026-01-01T00:00:00Z','pro','2099-01-01T00:00:00Z')");
  control.saveFeaturePlans({ cvStudio: ["plus", "pro"] });
  assert.deepEqual(control.featurePlans().cvStudio, ["plus", "pro"]);
  const free = db.get("SELECT * FROM users WHERE id='u_free'"), pro = db.get("SELECT * FROM users WHERE id='u_pro'");
  putSetting("billing", { enabled: false });
  assert.equal(control.featureOn("cvStudio", { ...free }), true, "pilot: plan rules wait");
  putSetting("billing", { enabled: true });
  const f = { ...free };
  assert.equal(control.featureOn("cvStudio", f), false);
  assert.equal(control.planLockHit(f).feature, "cvStudio");
  assert.equal(control.featureOn("cvStudio", { ...pro }), true);
  assert.equal(control.featureOn("cvStudio", { role: "admin", id: "a" }), true);
  db.run("UPDATE users SET access=? WHERE id='u_free'", JSON.stringify({ features: { cvStudio: true } }));
  assert.equal(control.featureOn("cvStudio", db.get("SELECT * FROM users WHERE id='u_free'")), true, "a learner's own access wins");
  control.saveFeaturePlans({ cvStudio: [] });
  assert.equal(control.featurePlans().cvStudio, undefined);
  putSetting("billing", { enabled: false });
  const app = read("src/app.v1.99.14.js");
  assert.match(app, /planLockHit\(user\)/);
  assert.match(app, /See Plans to upgrade/);
  assert.match(read("src/routes/chat.js"), /is part of a higher plan than/);
});

test("search engines: site address, IndexNow key file, verification", async () => {
  const seo = await import("../src/seo.js");
  assert.throws(() => seo.saveSeoSettings({ site: "not a site" }), /study\.haidar\.com\.ng/);
  seo.saveSeoSettings({ site: "study.haidar.com.ng/" });
  assert.equal(seo.seoSettings().site, "https://study.haidar.com.ng");
  assert.equal(seo.siteOrigin("http://localhost:3000"), "https://study.haidar.com.ng");
  const key = seo.indexNowKey();
  assert.match(key, /^[a-f0-9]{32}$/);
  const r = seo.seoRoute(`/${key}.txt`, new URL(`https://x/${key}.txt`), "https://study.haidar.com.ng");
  assert.equal(r.body, key);
  assert.equal(seo.seoRoute(`/${"0".repeat(32)}.txt`, new URL("https://x/"), "https://study.haidar.com.ng"), null);
  const urls = seo.publicUrls("https://study.haidar.com.ng");
  assert.ok(urls.includes("https://study.haidar.com.ng/features/ai-chat"));
  seo.saveSeoSettings({ site: "" });
});

test("every AI task has a readable name in the right group; Live is wired", async () => {
  const { taskName, areaOf } = await import("../public/js/aiTasks.js");
  assert.equal(taskName("lesson-kernel"), "Lesson key ideas");
  assert.equal(areaOf("lesson-kernel"), "Learning");
  assert.equal(areaOf("past-fill"), "Learning");
  assert.equal(areaOf("assistant"), "Simrah Chat");
  assert.equal(taskName("brand-new-task"), "Brand new task");
  const { recentServerErrors, noteServerError } = await import("../src/liveLog.js");
  noteServerError("POST", "/api/x", new Error("kaboom"));
  assert.equal(recentServerErrors(1)[0].message, "kaboom");
  assert.match(read("src/routes.js"), /registerLive\(router/);
  assert.match(read("public/js/main.js"), /"\/admin\/live"/);
  assert.match(read("public/js/adminFab.js"), /"Live control"/);
  assert.match(read("src/routes/research.js"), /the last round is for the final reply/);
});
