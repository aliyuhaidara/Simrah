// v1.0: editable plans and the switch to paid plans, Paystack checkout / return / webhooks (against a stand-in
// Paystack), feature switches and sign-up modes, study nudges and the inbox, achievements, and the administrator's
// control over accounts.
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
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v100-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1",
  PAYSTACK_SECRET_KEY: SECRET, PAYSTACK_BASE_URL: `http://127.0.0.1:${paystack.address().port}`, APP_ORIGIN: "https://study.example.com" });

const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { startWorker } = await import("../src/pipeline.js");
const { runNudges, nudgeFor } = await import("../src/nudges.js");
const { localDay, addDays } = await import("../src/study.js");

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

test("an administrator edits plans and prices; the Plans page and Simrah follow; bad input is refused", async () => {
  const admin = await learner("Admin", { admin: true });
  const before = (await admin.call("GET", "/api/admin/control")).data;
  assert.equal(before.billing, false);
  assert.deepEqual(before.plans.map((p) => [p.id, p.price, p.allow.courses, p.allow.solves]), [["free", 0, 2, 8], ["plus", 3500, 8, 40], ["school", 8000, 4, 60], ["pro", 8500, 20, 100], ["team", null, 20, 100]]);
  const r = await admin.call("PUT", "/api/admin/control", { plans: { plus: { price: 4000, yearly: 40000, allow: { courses: 10, solves: 50 }, extras: ["Everything in Starter", "Group study tips"] }, pro: { highlight: true } } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const pub = (await client().call("GET", "/api/plans")).data;
  const plus = pub.plans.find((p) => p.id === "plus");
  assert.deepEqual([plus.price, plus.yearly, plus.highlight], [4000, 40000, false], "only one plan is marked most popular");
  assert.ok(plus.features.includes("10 course uploads a month, turned into lessons") && plus.features.includes("Group study tips"));
  assert.equal(pub.plans.find((p) => p.id === "pro").highlight, true);
  assert.equal((await admin.call("PUT", "/api/admin/control", { plans: { plus: { price: 5 } } })).status, 400);
  assert.equal((await admin.call("PUT", "/api/admin/control", { plans: { plus: { allow: { courses: -1 } } } })).status, 400);
  assert.equal((await admin.call("PUT", "/api/admin/control", { plans: { plus: { name: "" } } })).status, 400);
  const ask = await client().call("POST", "/api/assistant", { message: "How much does it cost?" });
  assert.match(JSON.stringify(ask.data), /pilot/i, "in the pilot Simrah says it's free");
  // Learners can't touch any of it.
  const l = await learner();
  assert.equal((await l.call("PUT", "/api/admin/control", { billing: true })).status, 403);
  assert.equal((await admin.call("POST", "/api/admin/plans/reset", {})).data.plans.find((p) => p.id === "plus").price, 3500);
});

test("charging on: monthly allowances from the plan, Paystack checkout, the return page, renewals, cancellation and failed renewals", async () => {
  const admin = await learner("Admin", { admin: true });
  const l = await learner("Bola Ade");
  // Before charging is on there is nothing to pay.
  assert.equal((await l.call("POST", "/api/billing/checkout", { plan: "plus" })).status, 409);
  assert.equal((await admin.call("PUT", "/api/admin/control", { billing: true })).status, 200);
  assert.equal((await admin.call("PUT", "/api/admin/passes", { sellPlans: true })).status, 200); // v2.97 the older plans are sold only when asked for
  try {
    const plans = (await l.call("GET", "/api/plans")).data;
    assert.deepEqual([plans.billing, plans.checkout, plans.current.id], [true, true, "free"]);
    const q = (await l.call("GET", "/api/quota")).data;
    assert.deepEqual([q.period, q.courses.weekly, q.solves.weekly], ["month", 2, 8]);
    const { config } = await import("../src/config.js");
    assert.ok(Date.parse(q.resetsAt) > Date.now(), "resets in the future");
    assert.equal(new Intl.DateTimeFormat("en-GB", { timeZone: config.timezone, day: "numeric", hour: "numeric", hourCycle: "h23" }).format(new Date(q.resetsAt)), "1, 00", "on the 1st at midnight, local time");

    // Checkout: a Paystack plan is created once per plan, interval and price, then the transaction.
    const co = await l.call("POST", "/api/billing/checkout", { plan: "plus", interval: "month" });
    assert.equal(co.status, 200, JSON.stringify(co.data));
    assert.match(co.data.url, /^https:\/\/checkout\.paystack\.test\/lws_/);
    const planCall = PAY.calls.find((c) => c.url === "/plan" && c.method === "POST");
    assert.deepEqual([planCall.body.interval, planCall.body.amount, planCall.body.currency], ["monthly", 350000, "NGN"]);
    assert.equal(planCall.auth, `Bearer ${SECRET}`);
    const init = PAY.calls.find((c) => c.url === "/transaction/initialize");
    assert.deepEqual([init.body.email, init.body.plan, init.body.amount, init.body.callback_url, init.body.metadata.planId], [l.email, "PLN_1", 350000, "https://study.example.com/billing/return", "plus"]);
    await l.call("POST", "/api/billing/checkout", { plan: "plus", interval: "month" });
    assert.equal(PAY.calls.filter((c) => c.url === "/plan" && c.method === "POST").length, 1, "the plan code is reused");
    assert.equal((await l.call("POST", "/api/billing/checkout", { plan: "team" })).status, 400);
    assert.equal((await l.call("POST", "/api/billing/checkout", { plan: "free" })).status, 400);

    // Back from checkout: not paid yet, then paid.
    const ref = co.data.reference;
    assert.equal((await l.call("POST", "/api/billing/verify", { reference: ref })).data.status, "abandoned");
    PAY.verify[ref] = { status: "success", amount: 350000, paid_at: new Date().toISOString(), reference: ref };
    const v = (await l.call("POST", "/api/billing/verify", { reference: ref })).data;
    assert.equal(v.status, "success");
    const until1 = Date.parse(v.until);
    assert.ok(until1 > Date.now() + 31 * 86_400_000 && until1 < Date.now() + 33 * 86_400_000);
    assert.equal((await l.call("GET", "/api/plans")).data.current.id, "plus");
    assert.equal((await l.call("GET", "/api/quota")).data.courses.weekly, 8);
    // Someone else can't claim this payment.
    const other = await learner("Other");
    assert.equal((await other.call("POST", "/api/billing/verify", { reference: ref })).status, 404);

    // The webhook for the same first payment changes nothing; a bad signature is refused.
    const charge = { event: "charge.success", data: { reference: ref, amount: 350000, paid_at: new Date().toISOString(), customer: { email: l.email, customer_code: "CUS_1" }, plan: { plan_code: "PLN_1" }, metadata: { userId: l.id, planId: "plus", interval: "month" } } };
    assert.equal((await webhook(charge, "sk_test_wrong")).status, 401);
    assert.equal((await webhook(charge)).status, 200);
    await new Promise((ok) => setTimeout(ok, 100));
    assert.equal(Date.parse(db.get("SELECT plan_until FROM users WHERE id=?", l.id).plan_until), until1);
    await webhook({ event: "subscription.create", data: { subscription_code: "SUB_1", email_token: "tok1", customer: { email: l.email, customer_code: "CUS_1" }, plan: { plan_code: "PLN_1" } } });
    await new Promise((ok) => setTimeout(ok, 100));
    assert.equal(db.get("SELECT paystack_sub FROM users WHERE id=?", l.id).paystack_sub, "SUB_1");

    // A renewal next month: a new reference, no metadata — matched by customer and plan code; the date moves on.
    await webhook({ event: "charge.success", data: { reference: "renew_1", amount: 350000, customer: { email: l.email, customer_code: "CUS_1" }, plan: { plan_code: "PLN_1" } } });
    await new Promise((ok) => setTimeout(ok, 100));
    const until2 = Date.parse(db.get("SELECT plan_until FROM users WHERE id=?", l.id).plan_until);
    assert.ok(Math.abs(until2 - until1 - 30 * 86_400_000) < 60_000, "a renewal adds 30 days to the end date (the grace days don't add up)");
    assert.equal(db.get("SELECT kind FROM payments WHERE reference='renew_1'").kind, "renewal");

    // Manage link, a failed renewal (the learner is told), and a cancellation.
    assert.equal((await l.call("POST", "/api/billing/manage", {})).data.url, "https://paystack.test/manage/SUB_1");
    await webhook({ event: "invoice.payment_failed", data: { subscription: { subscription_code: "SUB_1" }, customer: { email: l.email } } });
    await new Promise((ok) => setTimeout(ok, 100));
    assert.equal((await l.call("GET", "/api/plans")).data.current.subscription.status, "attention");
    const inbox = (await l.call("GET", "/api/notifications")).data;
    assert.ok(inbox.items.some((n) => n.kind === "billing" && /couldn't renew/.test(n.title)));
    assert.ok(inbox.items.some((n) => /Welcome to Plus/.test(n.title)));
    await webhook({ event: "subscription.disable", data: { subscription_code: "SUB_1", customer: { email: l.email } } });
    await new Promise((ok) => setTimeout(ok, 100));
    assert.equal(db.get("SELECT paystack_sub_status FROM users WHERE id=?", l.id).paystack_sub_status, "cancelled");
    assert.equal((await l.call("GET", "/api/plans")).data.current.id, "plus", "a cancelled plan runs to its end date");

    // Changing plan cancels the old subscription.
    await webhook({ event: "subscription.create", data: { subscription_code: "SUB_2", email_token: "tok2", customer: { email: l.email, customer_code: "CUS_1" }, plan: { plan_code: "PLN_9" } } });
    await new Promise((ok) => setTimeout(ok, 100));
    assert.deepEqual(PAY.calls.filter((c) => c.url === "/subscription/disable").map((c) => c.body), [{ code: "SUB_1", token: "tok1" }]);
    // The old subscription ending says nothing about the new one; a late charge on the old plan doesn't switch back.
    db.run("UPDATE users SET plan='pro' WHERE id=?", l.id);
    await webhook({ event: "subscription.disable", data: { subscription_code: "SUB_1", customer: { email: l.email } } });
    await new Promise((ok) => setTimeout(ok, 100));
    assert.equal(db.get("SELECT paystack_sub_status FROM users WHERE id=?", l.id).paystack_sub_status, "active");
    const r = await webhook({ event: "charge.success", data: { reference: "late_old", amount: 350000, customer: { email: l.email, customer_code: "CUS_1" }, plan: { plan_code: "PLN_1" } } });
    assert.equal(r.status, 200);
    assert.equal(db.get("SELECT plan FROM users WHERE id=?", l.id).plan, "pro");
    assert.equal(db.get("SELECT kind FROM payments WHERE reference='late_old'").kind, "old-plan");
    // Two checkouts for new prices at once keep both Paystack plan codes.
    await admin.call("PUT", "/api/admin/control", { plans: { plus: { price: 3600 }, pro: { price: 8600 } } });
    const both = await Promise.all([other.call("POST", "/api/billing/checkout", { plan: "plus" }), other.call("POST", "/api/billing/checkout", { plan: "pro" })]);
    assert.deepEqual(both.map((x) => x.status), [200, 200]);
    const codes = JSON.parse(db.get("SELECT value FROM settings WHERE key='paystackPlans'").value);
    assert.ok(codes["plus:month:3600"] && codes["pro:month:8600"], JSON.stringify(codes));
    await admin.call("POST", "/api/admin/plans/reset", {});

    // The administrator sees the money.
    const ctl = (await admin.call("GET", "/api/admin/control")).data;
    assert.equal(ctl.paystack.mode, "test");
    assert.equal(ctl.paystack.webhook, "https://study.example.com/paystack/webhook");
    assert.equal(ctl.paystack.payments.month.total, 10500, "every charge received this month, including the one to refund");
    assert.equal((await admin.call("POST", "/api/admin/paystack/check", {})).data.ok, true);
  } finally {
    await admin.call("PUT", "/api/admin/control", { billing: false });
  }
});

test("feature switches and sign-up modes", async () => {
  const admin = await learner("Admin", { admin: true });
  const l = await learner();
  await admin.call("PUT", "/api/admin/control", { features: { quickSolve: false, pastQuestions: false, tutor: false } });
  try {
    assert.equal((await l.call("POST", "/api/solve", { question: "What is 2 + 2?" })).status, 403);
    assert.equal((await l.call("GET", "/api/solve")).data.on, false);
    assert.equal((await admin.call("GET", "/api/solve")).data.on, true, "administrators keep everything");
    const cfg = (await l.call("GET", "/api/config")).data;
    assert.equal(cfg.features.quickSolve, false);
    assert.equal(cfg.company, "Haidar IT Solutions");
  } finally {
    await admin.call("PUT", "/api/admin/control", { features: { quickSolve: true, pastQuestions: true, tutor: true } });
  }
  await admin.call("PUT", "/api/admin/control", { signup: "closed" });
  const blocked = await client().call("POST", "/api/auth/signup", { email: "new@example.com", name: "New Person", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(blocked.status, 403);
  await admin.call("PUT", "/api/admin/control", { signup: "open" });
  db.run("DELETE FROM auth_attempts");
  const open = await client().call("POST", "/api/auth/signup", { email: "open@example.com", name: "Open Person", password: "studyhard123", confirm: "studyhard123" });
  assert.equal(open.status, 200, JSON.stringify(open.data));
  assert.equal((await client().call("GET", "/api/config")).data.openSignup, true);
  await admin.call("PUT", "/api/admin/control", { signup: "invite" });
  assert.equal((await admin.call("PUT", "/api/admin/control", { signup: "maybe" })).status, 400);
  // The company name feeds "A product of …" everywhere, including the page shell.
  await admin.call("PUT", "/api/admin/control", { company: "Haidar IT Solutions" });
  const html = await (await fetch(base + "/")).text();
  assert.match(html, /A product of<\/span><b>HAIDAR IT SOLUTIONS<\/b>/);
});

test("an announcement reaches every learner's Today, and an administrator can message everyone", async () => {
  const admin = await learner("Admin", { admin: true });
  const l = await learner("Chika Obi");
  await admin.call("PUT", "/api/admin/control", { announcement: { text: "Mock exams open on Monday!", link: "/catalogue", label: "See courses", tone: "celebrate", on: true } });
  const dash = (await l.call("GET", "/api/dashboard")).data;
  assert.deepEqual([dash.announcement.text, dash.announcement.tone, dash.announcement.link], ["Mock exams open on Monday!", "celebrate", "/catalogue"]);
  await admin.call("PUT", "/api/admin/control", { announcement: { text: "Mock exams open on Monday!", on: false } });
  assert.equal((await l.call("GET", "/api/dashboard")).data.announcement, null);
  const sent = (await admin.call("POST", "/api/admin/broadcast", { title: "New: share your solutions", body: "Tap Share on any Quick Solve answer.", url: "/solve" })).data;
  assert.ok(sent.sent >= 1);
  const box = (await l.call("GET", "/api/notifications")).data;
  assert.equal(box.items[0].title, "New: share your solutions");
  assert.equal((await l.call("GET", "/api/notifications/count")).data.unread, box.unread);
  assert.equal((await l.call("POST", "/api/notifications/read", {})).data.unread, 0);
  assert.equal((await admin.call("POST", "/api/admin/broadcast", { title: "" })).status, 400);
});

test("study nudges: built from the learner's situation, once a day, not after studying, and off when they say so", async () => {
  const l = await learner("Dayo Ojo");
  const user = () => db.get("SELECT * FROM users WHERE id=?", l.id);
  const today = localDay();
  // No course yet: invited to the first upload on day 1 (not on day 0).
  assert.equal(nudgeFor(user(), today), null);
  assert.match(nudgeFor(user(), addDays(today, 1)).title, /first lesson is one upload away/);
  // Several days in a row: since 1.5 the nudge never talks about streaks.
  db.run("INSERT INTO packs (id, user_id, title, status, color, created_at, updated_at) VALUES ('p_n', ?, 'ACC 101', 'ready', 0, ?, ?)", l.id, new Date().toISOString(), new Date().toISOString());
  for (const back of [1, 2, 3]) db.run("INSERT INTO xp_events (user_id, amount, reason, day, created_at) VALUES (?,?,?,?,?)", l.id, 5, "quiz", addDays(today, -back), new Date().toISOString());
  assert.doesNotMatch(`${nudgeFor(user(), today).title} ${nudgeFor(user(), today).body}`, /streak/i);
  // An exam coming up wins.
  db.run("UPDATE users SET profile=? WHERE id=?", JSON.stringify({ onboarded: true, examDate: addDays(today, 12) }), l.id);
  assert.match(nudgeFor(user(), today).title, /12 days to your exam/);
  // Sending: at their time, once a day.
  const at = new Date(`${today}T20:30:00+01:00`);
  await runNudges(at);
  await runNudges(at);
  assert.equal(db.get("SELECT COUNT(*) AS n FROM notifications WHERE user_id=? AND kind='nudge'", l.id).n, 1);
  const dash = (await l.call("GET", "/api/dashboard")).data;
  assert.match(dash.nudge.title, /days to your exam/);
  // Studied today: nothing to say.
  db.run("INSERT INTO xp_events (user_id, amount, reason, day, created_at) VALUES (?,?,?,?,?)", l.id, 5, "quiz", today, new Date().toISOString());
  assert.equal(nudgeFor(user(), today), null);
  // Turned off, or a time not reached yet.
  assert.deepEqual((await l.call("PUT", "/api/me/nudges", { on: false, time: "21:00" })).data, { on: false, time: "21:00" });
  assert.equal((await l.call("PUT", "/api/me/nudges", { time: "25:00" })).status, 400);
  // Gone quiet for long: left alone.
  const q = await learner("Quiet One");
  db.run("INSERT INTO packs (id, user_id, title, status, color, created_at, updated_at) VALUES ('p_q', ?, 'ECO 101', 'ready', 0, ?, ?)", q.id, new Date().toISOString(), new Date().toISOString());
  db.run("INSERT INTO xp_events (user_id, amount, reason, day, created_at) VALUES (?,?,?,?,?)", q.id, 5, "quiz", addDays(today, -40), new Date().toISOString());
  assert.equal(nudgeFor(db.get("SELECT * FROM users WHERE id=?", q.id), today), null);
  db.run("UPDATE xp_events SET day=? WHERE user_id=?", addDays(today, -4), q.id);
  assert.match(nudgeFor(db.get("SELECT * FROM users WHERE id=?", q.id), today).title, /We miss you/);
});

test("achievements are gone (1.5): nothing is earned or celebrated", async () => {
  const l = await learner("Efe Ade");
  const first = (await l.call("GET", "/api/badges")).data;
  assert.deepEqual([first.on, first.earned, first.total], [false, 0, 0]);
  db.run("INSERT INTO solves (id, user_id, question, solution, created_at) VALUES ('v_b', ?, 'q', 's', ?)", l.id, new Date().toISOString());
  assert.equal((await l.call("GET", "/api/dashboard")).data.badges, null);
});

test("an administrator has full control over accounts: role, pause, temporary password, delete", async () => {
  const admin = await learner("Admin", { admin: true });
  const l = await learner("Fola Ade");
  // Make them an administrator and back; the last administrator can't be demoted.
  assert.equal((await admin.call("PATCH", `/api/admin/users/${l.id}`, { role: "admin" })).data.role, "admin");
  assert.equal((await admin.call("PATCH", `/api/admin/users/${l.id}`, { role: "learner" })).data.role, "learner");
  // Pause: signed out, can't sign in; then allowed again.
  assert.equal((await admin.call("PATCH", `/api/admin/users/${l.id}`, { suspended: true })).status, 200);
  assert.equal((await l.call("GET", "/api/dashboard")).status, 401);
  db.run("DELETE FROM auth_attempts");
  assert.equal((await client().call("POST", "/api/auth/login", { email: l.email, password: "studyhard123" })).status, 403);
  await admin.call("PATCH", `/api/admin/users/${l.id}`, { suspended: false });
  assert.equal((await admin.call("PATCH", `/api/admin/users/${admin.id}`, { suspended: true })).status, 409);
  // A temporary password replaces the old one.
  const temp = (await admin.call("POST", `/api/admin/users/${l.id}/password`, {})).data.password;
  assert.match(temp, /^[a-z2-9]{5}-[a-z2-9]{5}$/);
  db.run("DELETE FROM auth_attempts");
  assert.equal((await client().call("POST", "/api/auth/login", { email: l.email, password: "studyhard123" })).status, 400);
  assert.equal((await client().call("POST", "/api/auth/login", { email: l.email, password: temp })).status, 200);
  // Delete: needs the email typed; removes the person and their data.
  db.run("INSERT INTO solves (id, user_id, question, solution, created_at) VALUES ('v_del', ?, 'q', 's', ?)", l.id, new Date().toISOString());
  assert.equal((await admin.call("DELETE", `/api/admin/users/${l.id}`, { confirm: "wrong@example.com" })).status, 400);
  assert.equal((await admin.call("DELETE", `/api/admin/users/${l.id}`, { confirm: l.email })).status, 200);
  assert.equal(db.get("SELECT 1 FROM users WHERE id=?", l.id), null);
  assert.equal(db.get("SELECT 1 FROM solves WHERE id='v_del'"), null);
  assert.equal((await admin.call("DELETE", `/api/admin/users/${admin.id}`, { confirm: admin.email })).status, 409);
  // Learners have no such powers.
  const x = await learner();
  assert.equal((await x.call("PATCH", `/api/admin/users/${admin.id}`, { role: "learner" })).status, 403);
});
