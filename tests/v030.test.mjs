// v0.3: Simrah assistant, professional profiles, plans and limits.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v030-"));
process.env.DATA_DIR = dataDir;
process.env.AI_PROVIDER = "";
const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { startWorker } = await import("../src/pipeline.js");
const { config } = await import("../src/config.js");
const { matchHelp } = await import("../src/engine/assistant.js");
const { profileBrief } = await import("../src/engine/profile.js");

let server, base;
before(async () => {
  openDatabase();
  startWorker();
  server = createServer(handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); rmSync(dataDir, { recursive: true, force: true }); });

function client() {
  let cookie = "";
  const call = async (method, path, body, headers = {}) => {
    const raw = body instanceof Uint8Array;
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body && !raw ? { "content-type": "application/json" } : {}), ...headers }, body: body ? (raw ? body : JSON.stringify(body)) : undefined });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    return { status: res.status, data: res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text() };
  };
  return { call };
}
async function learner(c) {
  const email = `u${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`;
  const r = await c.call("POST", "/api/auth/signup", { email, name: "Simrah A", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200);
  return db.get("SELECT * FROM users WHERE email=?", email);
}
const sentence = (n, t) => Array.from({ length: n }, (_, i) => `${t} is an important idea number ${i + 1}, because it means that firms must record each transaction, for example when goods are sold on credit.`).join(" ");

test("help matching finds the right answer for common questions", () => {
  assert.equal(matchHelp("how do I upload my pdf slides?")[0].id, "upload");
  assert.equal(matchHelp("can I use this for my ACCA certification")[0].id, "pro");
  assert.equal(matchHelp("I forgot my password")[0].id, "password");
  assert.equal(matchHelp("install on my android phone")[0].id, "install");
});

test("visitors can ask Simrah how the platform works (no AI, no account)", async () => {
  const c = client();
  const g = await c.call("GET", "/api/assistant");
  assert.equal(g.data.name, "Simrah");
  assert.equal(g.data.messages.length, 0);
  const r = await c.call("POST", "/api/assistant", { message: "What files can I upload?" });
  assert.equal(r.status, 200);
  assert.equal(r.data.kind, "help");
  assert.match(r.data.content, /PDF/);
  const hi = await c.call("POST", "/api/assistant", { message: "hello" });
  assert.equal(hi.data.kind, "smalltalk");
});

test("signed-in learners get answers from their own material, saved as a conversation", async () => {
  const c = client();
  await learner(c);
  const { data: { id } } = await c.call("POST", "/api/packs", { title: "ACC" });
  const text = `# Depreciation\n\n${sentence(10, "Depreciation")} Straight-line depreciation spreads the cost of an asset evenly over its useful life.\n\n# Inventory\n\n${sentence(10, "Inventory valuation")}`;
  await c.call("PUT", `/api/packs/${id}/files?name=acc.txt`, new Uint8Array(Buffer.from(text)), { "content-type": "application/octet-stream" });
  await c.call("POST", `/api/packs/${id}/build`, {});
  for (let i = 0; i < 200; i++) { if ((await c.call("GET", `/api/packs/${id}`)).data.status === "ready") break; await new Promise((r) => setTimeout(r, 100)); }
  const r = await c.call("POST", "/api/assistant", { message: "What is straight-line depreciation?" });
  assert.equal(r.status, 200);
  assert.equal(r.data.kind, "material");
  assert.match(r.data.content, /useful life/);
  assert.ok(r.data.citations.length >= 1);
  const how = await c.call("POST", "/api/assistant", { message: "How do I add a new course?" });
  assert.equal(how.data.kind, "help");
  const plan = await c.call("POST", "/api/assistant", { message: "What should I study today?" });
  assert.equal(plan.data.kind, "plan");
  assert.ok(plan.data.actions.some((a) => /\/topic\/.+\/learn|\/review/.test(a.href)), JSON.stringify(plan.data));
  const quiz = await c.call("POST", "/api/assistant", { message: "Quiz me please" });
  assert.match(quiz.data.actions[0].href, /^\/play\/quiz\//);
  const hist = await c.call("GET", "/api/assistant");
  assert.equal(hist.data.messages.length, 8);
  assert.ok(hist.data.messages.at(-1).citations.some((c) => c.action), "buttons are kept in the history");
  // The companion chat never shows up as a course.
  assert.equal((await c.call("GET", "/api/packs")).data.length, 1);
  await c.call("DELETE", "/api/assistant");
  assert.equal((await c.call("GET", "/api/assistant")).data.messages.length, 0);
});

test("professional profile is saved and shapes the tutor brief", async () => {
  const c = client();
  const u = await learner(c);
  const r = await c.call("PATCH", "/api/me", { profile: { role: "professional", track: "Professional certification", certification: "ACCA", awardingBody: "ACCA Global", stage: "Paper F7", jobTitle: "Accountant", industry: "Banking", experience: "3–5 years", examDate: "2027-03-01", onboarded: true } });
  assert.equal(r.status, 200);
  assert.equal(r.data.profile.role, "professional");
  assert.equal(r.data.profile.certification, "ACCA");
  const brief = profileBrief({ ...u, profile: JSON.stringify(r.data.profile) });
  assert.match(brief, /working professional/);
  assert.match(brief, /ACCA.*Paper F7/);
  assert.match(brief, /Accountant in Banking/);
  const bad = await c.call("PATCH", "/api/me", { profile: { role: "wizard" } });
  assert.equal(bad.data.profile.role, undefined);
});

test("plans: public listing; with billing on, Starter's monthly allowance applies and an admin can upgrade", async () => {
  const c = client();
  const u = await learner(c);
  const pub = await client().call("GET", "/api/plans");
  assert.equal(pub.data.billing, false);
  assert.deepEqual(pub.data.plans.map((p) => p.id), ["free", "plus", "school", "pro", "team"]);
  assert.deepEqual(pub.data.plans.map((p) => p.price), [0, 3500, 5000, 6000, null]);
  assert.ok(pub.data.plans[1].features.some((f) => /8 course uploads a month/.test(f)));
  // Pilot: the weekly allowance.
  assert.equal((await c.call("GET", "/api/quota")).data.period, "week");
  config.billing.enabled = true;
  try {
    const mine = await c.call("GET", "/api/plans");
    assert.equal(mine.data.current.id, "free");
    assert.equal(mine.data.current.allow.courses, 2);
    const q = (await c.call("GET", "/api/quota")).data;
    assert.deepEqual([q.period, q.courses.weekly, q.solves.weekly], ["month", 2, 8]);
    // Admin sets Plus for a month.
    const a = client();
    const admin = await learner(a);
    db.run("UPDATE users SET role='admin' WHERE id=?", admin.id);
    const set = await a.call("POST", `/api/admin/users/${u.id}/plan`, { plan: "plus", months: 1 });
    assert.equal(set.status, 200);
    assert.equal((await c.call("GET", "/api/plans")).data.current.id, "plus");
    assert.equal((await c.call("GET", "/api/quota")).data.courses.weekly, 8);
    // Learners can't change plans.
    assert.equal((await c.call("POST", `/api/admin/users/${u.id}/plan`, { plan: "pro", months: 12 })).status, 403);
    // An expired plan falls back to Starter.
    db.run("UPDATE users SET plan_until=? WHERE id=?", new Date(Date.now() - 1000).toISOString(), u.id);
    assert.equal((await c.call("GET", "/api/plans")).data.current.id, "free");
  } finally {
    config.billing.enabled = false;
  }
});

test("share card meta: wide 1200x630 card by default, summary_large_image", async () => {
  const html = await (await fetch(base + "/")).text();
  assert.match(html, /og:image:width" content="1200"/);
  assert.match(html, /og:image:height" content="630"/);
  assert.match(html, /twitter:card" content="summary_large_image"/);
  assert.match(html, /<title>Simrah: [^<]+<\/title>/);
  const img = await fetch(base + "/brand/og-card-1200x630.jpg");
  assert.equal(img.status, 200);
  assert.equal(img.headers.get("content-type"), "image/jpeg");
});

test("Simrah gives contact details, and admins can change them and teach her new answers", async () => {
  const visitor = client();
  const r = await visitor.call("POST", "/api/assistant", { message: "What is your phone number?" });
  assert.equal(r.data.kind, "help");
  assert.match(r.data.content, /\+2347037573658/);
  assert.match(r.data.content, /info@haidar\.com\.ng/);
  assert.match((await visitor.call("POST", "/api/assistant", { message: "who built this app" })).data.content, /Haidar IT Solutions/);
  // Learners can't change settings.
  const c = client();
  const u = await learner(c);
  assert.equal((await c.call("PUT", "/api/admin/settings", { contact: { phone: "1" } })).status, 403);
  db.run("UPDATE users SET role='admin' WHERE id=?", u.id);
  const saved = await c.call("PUT", "/api/admin/settings", {
    contact: { company: "Haidar IT Solutions", phone: "+234 800 000 0000", whatsapp: "", email: "help@haidar.com.ng", website: "haidar.com.ng", address: "Abuja, Nigeria", hours: "Mon–Fri 9am–5pm", about: "We build learning tools." },
    faq: [{ q: "Do you have a physical training centre?", a: "Yes — our training centre is in Abuja. Book a visit on WhatsApp." }, { q: "", a: "dropped" }],
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.faq.length, 1);
  assert.equal(saved.data.contact.website, "https://haidar.com.ng");
  const again = await visitor.call("POST", "/api/assistant", { message: "how do I contact you?" });
  assert.match(again.data.content, /\+234 800 000 0000/);
  assert.match(again.data.content, /Abuja, Nigeria/);
  assert.match(again.data.content, /Mon–Fri 9am–5pm/);
  const faq = await visitor.call("POST", "/api/assistant", { message: "is there a training centre I can visit?" });
  assert.match(faq.data.content, /training centre is in Abuja/);
  assert.equal((await c.call("PUT", "/api/admin/settings", { contact: { email: "not an email" } })).status, 400);
  assert.equal((await client().call("GET", "/api/config")).data.support.phone, "+234 800 000 0000");
});
