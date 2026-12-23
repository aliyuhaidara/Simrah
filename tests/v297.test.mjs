// v2.97: AI passes (tokens for one environment), the profit floor, free lesson time, and what stays free.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createServer as createHttp } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

/* ---------- a stand-in for Paystack's API ---------- */
const PAY = { calls: [], verify: {}, plans: 0 };
const paystack = createHttp((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    PAY.calls.push({ method: req.method, url: req.url, auth: req.headers.authorization, body: body ? JSON.parse(body) : null });
    const ok = (data) => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ status: true, message: "ok", data })); };
    if (req.method === "POST" && req.url === "/plan") return ok({ plan_code: `PLN_${++PAY.plans}` });
    if (req.method === "GET" && req.url.startsWith("/plan")) return ok([]);
    if (req.method === "POST" && req.url === "/transaction/initialize") { const b = JSON.parse(body); return ok({ authorization_url: `https://checkout.paystack.test/${b.reference}`, access_code: "AC", reference: b.reference }); }
    const v = /^\/transaction\/verify\/(.+)$/.exec(req.url);
    if (v) return ok(PAY.verify[decodeURIComponent(v[1])] || { status: "abandoned" });
    const m = /^\/subscription\/(.+)\/manage\/link$/.exec(req.url);
    if (m) return ok({ link: `https://paystack.test/manage/${m[1]}` });
    if (req.url === "/subscription/disable") return ok({});
    res.statusCode = 404;
    res.end(JSON.stringify({ status: false, message: "not found" }));
  });
});
await new Promise((ok) => paystack.listen(0, "127.0.0.1", ok));
const SECRET = "sk_test_abc123";

const mock = await startMockAi(0);
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v297-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1",
  PAYSTACK_SECRET_KEY: SECRET, PAYSTACK_BASE_URL: `http://127.0.0.1:${paystack.address().port}`, APP_ORIGIN: "https://study.example.com" });

const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { startWorker } = await import("../src/pipeline.js");
const P = await import("../src/passes.js");
const { usageCostNgn } = await import("../src/cost.js");
const { putSetting } = await import("../src/settings.js");
const { completeFull } = await import("../src/engine/ai.js");
const { planOf } = await import("../src/plans.js");

let server, base;
before(async () => {
  openDatabase();
  startWorker();
  server = createServer(handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); mock.server.close(); paystack.close(); rmSync(dataDir, { recursive: true, force: true }); });

function client() {
  let cookie = "";
  const call = async (method, path, body, headers = {}) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    return { status: res.status, data: res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text() };
  };
  return { call };
}
async function learner(name = "Aisha Bello", { admin = false } = {}) {
  const c = client();
  db.run("DELETE FROM auth_attempts");
  c.email = `u${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`;
  const r = await c.call("POST", "/api/auth/signup", { email: c.email, name, password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  c.id = db.get("SELECT id FROM users WHERE email=?", c.email).id;
  if (admin) db.run("UPDATE users SET role='admin' WHERE id=?", c.id);
  return c;
}
const webhook = (event, secret = SECRET) => {
  const raw = JSON.stringify(event);
  return fetch(base + "/paystack/webhook", { method: "POST", headers: { "content-type": "application/json", "x-paystack-signature": createHmac("sha512", secret).update(raw).digest("hex") }, body: raw });
};

const as = (c, profile) => db.run("UPDATE users SET profile=? WHERE id=?", JSON.stringify({ onboarded: true, ...profile }), c.id);
const pays = (on) => putSetting("billing", { enabled: on });
const ago = (days) => new Date(Date.now() - days * 86_400_000).toISOString();
const ask = (c) => completeFull({ system: "s", messages: [{ role: "user", content: `hello ${Math.random()}` }], userId: c.id, purpose: "assistant" });

test("a pass is bought once, for the right price, however many times the payment is reported", async () => {
  pays(true);
  const c = await learner(), other = await learner("Someone Else");
  let d = (await c.call("GET", "/api/passes")).data;
  assert.equal(d.env, "learn"); assert.equal(d.pass, null); assert.equal(d.checkout, true);
  assert.deepEqual(d.packs.map((p) => [p.price, p.tokens, p.days]), [[1000, 500000, 7], [3000, 2000000, 30], [8000, 6000000, 90]]);
  assert.equal((await c.call("POST", "/api/passes/checkout", { pack: "nope" })).status, 400);
  const { reference } = (await c.call("POST", "/api/passes/checkout", { pack: "week" })).data;
  assert.equal(PAY.calls.at(-1).body.amount, 100000);
  // the price is changed while they pay: they still get what they paid for
  P.savePassSettings({ packs: { learn: { week: { tokens: 400000 } } } });
  PAY.verify[reference] = { status: "success", amount: 100000, currency: "NGN" };
  assert.notEqual((await other.call("POST", "/api/billing/verify", { reference })).status, 200, "someone else can't claim it");
  const ev = { event: "charge.success", data: { reference, amount: 100000, currency: "NGN" } };
  const [r] = await Promise.all([c.call("POST", "/api/billing/verify", { reference }), webhook(ev), webhook(ev)]);
  assert.equal(r.data.status, "success"); assert.equal(r.data.kind, "pass");
  await webhook(ev); await c.call("POST", "/api/billing/verify", { reference });
  assert.equal(P.passOf(c.id, "learn").tokens, 500000);
  assert.equal(db.get("SELECT COUNT(*) n FROM ai_pass_ledger WHERE user_id=?", c.id).n, 1);
  // too little money buys nothing
  const two = (await c.call("POST", "/api/passes/checkout", { pack: "month" })).data.reference;
  await webhook({ event: "charge.success", data: { reference: two, amount: 100, currency: "NGN" } });
  assert.equal(P.passOf(c.id, "learn").tokens, 500000);
  // a refund takes them back, once
  const back = { event: "refund.processed", data: { transaction_reference: reference, amount: 100000 } };
  await webhook(back); await webhook(back);
  assert.equal(P.passOf(c.id, "learn").tokens, 0);
  P.savePassSettings({ packs: { learn: { week: { tokens: 500000 } } } });
});

test("unused tokens carry over when a pass is bought in time, and end when it isn't", async () => {
  const c = await learner(), set = (d) => db.run("UPDATE ai_passes SET expires_at=? WHERE user_id=?", ago(d), c.id);
  P.addPass(c.id, "learn", { tokens: 1000, days: 7 });
  let r = P.addPass(c.id, "learn", { tokens: 500, days: 30 });
  assert.equal(r.tokens, 1500); assert.ok(Date.parse(r.until) > Date.now() + 29 * 86_400_000);
  const long = r.until; r = P.addPass(c.id, "learn", { tokens: 500, days: 7 });
  assert.equal(r.until, long, "a short pass never shortens a long one");
  set(1); assert.equal(P.passOf(c.id, "learn").usable, false); assert.equal(P.passOf(c.id, "learn").saved, true);
  r = P.addPass(c.id, "learn", { tokens: 100, days: 7 }); assert.equal(r.carried, 2000); assert.equal(r.tokens, 2100);
  set(3); r = P.addPass(c.id, "learn", { tokens: 100, days: 7 }); assert.equal(r.carried, 0); assert.equal(r.tokens, 100);
  set(3); P.sweepPasses(); assert.equal(P.passOf(c.id, "learn").tokens, 0);
  assert.equal(db.get("SELECT SUM(tokens) n FROM ai_pass_ledger WHERE user_id=?", c.id).n, 0, "the ledger adds up");
  // nobody can pay for more than they can hold
  P.addPass(c.id, "learn", { tokens: 11_900_000, days: 7 }); pays(true);
  assert.equal((await c.call("POST", "/api/passes/checkout", { pack: "week" })).status, 409);
});

test("an answer takes tokens, a failed one takes none, and other environments' tokens are never touched", async () => {
  pays(true);
  const c = await learner(); as(c, { role: "undergraduate" });
  P.addPass(c.id, "research", { tokens: 90000, days: 7 });
  await ask(c); assert.equal(P.passOf(c.id, "research").tokens, 90000); assert.equal(!!planOf({ id: c.id, role: "learner" }).pass, false);
  P.addPass(c.id, "learn", { tokens: 90000, days: 7 });
  assert.ok(planOf({ id: c.id, role: "learner" }).pass); assert.equal(planOf({ id: c.id, role: "learner" }).allow.chatFiles, true);
  await ask(c);
  const left = P.passOf(c.id, "learn").tokens; assert.ok(left < 90000, String(left)); assert.equal(P.passOf(c.id, "research").tokens, 90000);
  assert.equal(db.get("SELECT COUNT(*) n FROM ai_pass_holds").n, 0);
  const id = P.holdTokens(c.id, 5000); assert.equal(P.passOf(c.id, "learn").free, left - 5000);
  P.settleTokens(id, { ok: false, input: 5000 }); assert.equal(P.passOf(c.id, "learn").tokens, left); assert.equal(P.passOf(c.id, "learn").free, left);
  // one the person stopped half way takes what was written, so stopping isn't a way to read for free
  const half = P.holdTokens(c.id, 5000); P.settleTokens(half, { ok: false, partial: true, model: "test-model", input: 400, output: 100 }); const now2 = P.passOf(c.id, "learn").tokens; assert.ok(now2 < left && now2 > 0, String(now2)); assert.equal(P.passOf(c.id, "learn").free, now2);
  // the last answer may run over, but never below nothing; then the free allowance is back
  const last = P.holdTokens(c.id, 1); P.settleTokens(last, { ok: true, model: "test-model", input: 10_000_000, output: 0 });
  assert.equal(P.passOf(c.id, "learn").tokens, 0); assert.equal(planOf({ id: c.id, role: "learner" }).id, "free"); assert.equal(P.holdTokens(c.id, 10), null);
});

test("the profit floor holds on every pass with every priced model", () => {
  const s = P.passSettings();
  for (const env of P.ENV_IDS) for (const p of s.packs[env]) for (const [model, extra] of [["muse-spark-1.3-contributor"], ["muse-spark-1.3"], ["gemini-3.1-pro-preview"], ["muse-image-1.0", { input: 0, output: 0, imageCount: 1 }]]) {
    const u = { model, input: 6000, output: 900, ok: true, ...extra }, took = P.tokensFor(env, u), income = took * p.price / p.tokens;
    const cost = usageCostNgn(u); assert.ok(cost <= income * (1 - s.margin / 100) + 0.01, `${env} ${p.id} ${model}: cost ${cost}, income ${income}`);
  }
  assert.equal(P.tokensFor("learn", { model: "muse-spark-1.3-contributor", input: 4000, cachedInput: 3000, output: 500 }), 1800, "what was read before counts a tenth");
  assert.ok(P.tokenPrice("research") > P.tokenPrice("learn")); assert.ok(P.tokenPrice("business") > P.tokenPrice("research"));
});

test("an administrator gives and takes back tokens; nobody else can", async () => {
  const a = await learner("Boss", { admin: true }), c = await learner("Musa");
  assert.equal((await c.call("POST", "/api/admin/passes/give", { user: c.email, tokens: 1e6 })).status, 403);
  assert.equal((await c.call("PUT", "/api/admin/passes", { margin: 1 })).status, 403);
  const r = await a.call("POST", "/api/admin/passes/give", { user: c.email, tokens: 100000, days: 14, note: "Quiz winner" });
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(P.passOf(c.id, "learn").tokens, 100000);
  await a.call("POST", "/api/admin/passes/give", { user: c.email, tokens: -40000 }); assert.equal(P.passOf(c.id, "learn").tokens, 60000);
  assert.equal((await a.call("PUT", "/api/admin/passes", { packs: { learn: { week: { price: 5 } } } })).status, 400);
  assert.equal((await a.call("GET", "/api/admin/passes")).data.envs.length, 3);
});

test("paying from the Simrah wallet moves the money and the tokens together", async () => {
  pays(true);
  const W = await import("../src/wallet.js"), c = await learner();
  W.setPin({ id: c.id }, { pin: "2580" }); W.credit(c.id, 1500, { kind: "topup", ref: "t" + c.id, title: "x" });
  assert.notEqual((await c.call("POST", "/api/passes/wallet", { pack: "week", pin: "0000" })).status, 200);
  assert.equal((await c.call("POST", "/api/passes/wallet", { pack: "week", pin: "2580" })).status, 200);
  assert.equal(W.balanceOf(c.id), 500); assert.equal(P.passOf(c.id, "learn").tokens, 500000);
  assert.equal((await c.call("POST", "/api/passes/wallet", { pack: "week", pin: "2580" })).status, 402);
  assert.equal(W.balanceOf(c.id), 500); assert.equal(P.passOf(c.id, "learn").tokens, 500000);
});

test("secondary students: written lessons are free, with a daily and a weekly time", async () => {
  pays(true);
  const c = await learner("Small Pupil"); as(c, { role: "secondary" });
  const me = { id: c.id, role: "learner", profile: JSON.stringify({ role: "secondary" }) };
  const { assertSchoolAllowance, lessonsTimed } = await import("../src/plans.js");
  for (let i = 0; i < 3; i++) db.run("INSERT INTO packs (id,user_id,title,syllabus,catalogue_id,created_at,updated_at,status) VALUES (?,?,?,?,?,?,?,?)", `p${i}${c.id}`, c.id, `Subject ${i}`, "{}", `cat${i}`, new Date().toISOString(), new Date().toISOString(), "ready");
  assert.doesNotThrow(() => assertSchoolAllowance(me, { ready: true }));
  assert.equal(lessonsTimed(me), true);
  for (const t of ["t1", "t2"]) db.run("INSERT INTO topics (id,pack_id,title,ord,source_text,word_count,created_at) VALUES (?,?,?,?,'x',1,?)", t + c.id, `p0${c.id}`, t, 1, new Date().toISOString());
  const open = (t) => c.call("GET", `/api/topics/${t}${c.id}`), used = (sec) => db.run("UPDATE lesson_time SET seconds=?, last_at=? WHERE user_id=?", sec, new Date(Date.now() - 60_000).toISOString(), c.id);
  assert.equal((await open("t1")).status, 200);
  used(60); let tick = (await c.call("POST", "/api/lesson-time", { topicId: "t1" + c.id })).data;
  assert.equal(tick.timed, true); assert.equal(tick.usedToday, 2, "the server counts the minute that passed");
  used(90 * 60);
  assert.equal((await open("t1")).status, 200, "the lesson being read can be finished");
  const no = await open("t2"); assert.equal(no.status, 429); assert.equal(no.data.pass, "learn"); assert.match(no.data.error, /tomorrow/);
  P.addPass(c.id, "learn", { tokens: 1000, days: 7 }); assert.equal((await open("t2")).status, 200, "a pass has no time limit");
  // everyone else is never timed
  const adult = await learner(); as(adult, { role: "undergraduate" }); assert.equal(lessonsTimed({ id: adult.id, role: "learner" }), false);
});

test("research and business stay open after the trial, with a few free requests a day", async () => {
  pays(true);
  const { researchCallsLeft } = await import("../src/routes/researchAdmin.js"), { researchAccess, setResearchTrial } = await import("../src/researchPlans.js");
  const r = await learner("Dr Ada"); as(r, { role: "researcher" }); const ru = { id: r.id, role: "learner", profile: JSON.stringify({ role: "researcher" }) };
  setResearchTrial(r.id, 0);
  assert.equal(researchAccess(ru).allowed, true); assert.equal(researchAccess(ru).full, false); assert.equal(researchCallsLeft(r.id), 3);
  P.addPass(r.id, "research", { tokens: 1000, days: 7 }); assert.equal(researchCallsLeft(r.id), 999); assert.equal(researchAccess(ru).full, true);
  const b = { id: (await learner("Mama Ngozi")).id, role: "learner", profile: { role: "self-employed" } };
  for (let i = 0; i < 3; i++) { assert.equal(P.businessAi(b), "free"); P.noteBusinessFree(b.id); }
  assert.throws(() => P.businessAi(b), (e) => e.status === 402 && e.extra.pass === "business");
  assert.throws(() => P.businessAi(b, { media: true }), /Business pass/);
  P.addPass(b.id, "business", { tokens: 1000, days: 7 }); assert.equal(P.businessAi(b), "pass");
  assert.throws(() => P.businessAi(b, { media: true, ngn: 500 }), /needs about/);
  assert.ok(P.chargeOnce(b.id, "business", "x1", { ngn: 0.1, input: 100, output: 50 }) >= 150); assert.equal(P.chargeOnce(b.id, "business", "x1", { input: 100, output: 50 }), 0);
});

test("people who already pay keep their plan, and the old plans are no longer sold", async () => {
  pays(true);
  const c = await learner(); db.run("UPDATE users SET plan='plus', plan_until=? WHERE id=?", ago(-20), c.id);
  assert.equal(planOf({ id: c.id, role: "learner" }).id, "plus"); assert.equal((await c.call("GET", "/api/passes")).data.older.name, "Plus");
  assert.equal((await c.call("POST", "/api/billing/checkout", { plan: "plus" })).status, 410);
  pays(false); assert.equal((await c.call("POST", "/api/passes/checkout", { pack: "week" })).status, 409, "nothing to pay during the pilot");
});
