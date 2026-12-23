// v2.64: checked facts instead of Pocket guesses, filling an .xls salary template, the Research makeover, and
// Simrah Next (built in, not live until an administrator flips its switch).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0, {});
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v2640-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1", PAYSTACK_SECRET_KEY: "sk_test_x" });

const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const NX = await import("../src/simrahNext.js");
const P = await import("../public/js/next/parse.js");
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

let server, base;
before(async () => {
  openDatabase();
  server = createServer(handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.closeAllConnections?.(); server.close(); mock.server.close(); rmSync(dataDir, { recursive: true, force: true }); });

async function person({ admin = false } = {}) {
  let cookie = "";
  const call = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
    const type = res.headers.get("content-type") || "";
    return { status: res.status, data: type.includes("json") ? await res.json() : await res.text() };
  };
  db.run("DELETE FROM auth_attempts");
  const email = `u${Date.now()}${Math.random().toString(16).slice(2, 6)}@example.com`;
  const r = await call("POST", "/api/auth/signup", { email, name: "Aliyu Haidara", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const id = db.get("SELECT id FROM users WHERE email=?", email).id;
  if (admin) db.run("UPDATE users SET role='admin' WHERE id=?", id);
  return { call, id, email };
}

/* ================================================================ Pocket Simrah: facts, not guesses */

test("checked facts answer who/when questions; Pocket never gets them", async () => {
  const { localFact, needsFacts } = await import("../public/js/chat/facts.js");
  assert.match(localFact("Who was the first president of Nigeria?").md, /Azikiwe/);
  assert.doesNotMatch(localFact("list of Nigerian presidents").md, /Mandela/);
  assert.match(localFact("How far is Jupiter from Earth?").md, /Jupiter/);
  assert.equal(needsFacts("Who is the president of Nigeria"), true);
  assert.equal(needsFacts("hello"), false);
  assert.match(read("public/js/pocket/engine.js"), /Do not state names, dates, numbers or places/);
  assert.match(read("public/css/chat.css"), /\.ch-still \{ animation: none; \}/); // the flicker
  assert.match(read("public/js/pocket/ui.js"), /Math\.max\(/); // "13 of 0 MB"
});

/* ================================================================ Work: filling a template */

test("an old .xls template is filled from the personnel and bank sheets", async () => {
  const { readXls } = await import("../public/js/docs/xls.js");
  const { fillTemplate } = await import("../public/js/docs/fillsheet.js");
  const load = (n) => { const b = readFileSync(new URL(`./fixtures/v264/${n}.xls`, import.meta.url)); return { name: `${n}.xls`, sheets: readXls(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)) }; };
  const books = [load("template"), load("personnel"), load("bank")];
  assert.ok(books.every((b) => b.sheets.length && b.sheets[0].rows.length));
  const r = fillTemplate(books, { instruction: "populate the template" });
  assert.ok(r.report.filled >= 1, JSON.stringify(r.report));
  assert.equal(r.template, "template.xls");
});

test("the chat sends two or more sheets with 'populate the template' to the filler", async () => {
  const { route } = await import("../public/js/chat/intents.js");
  const att = [{ name: "SFU_XLS_FILE_FORMAT.xls" }, { name: "PERSONNEL.xls" }, { name: "BankDetails.xlsx" }];
  assert.equal(route("Populate the template with the staff and bank details", { attachments: att })?.op, "fillsheet");
  assert.notEqual(route("summarise this", { attachments: [{ name: "a.pdf" }] })?.op, "fillsheet");
});

/* ================================================================ Research */

test("research notes are cleaned of chat talk, and titles come from the topic", async () => {
  const { sanitizeNote } = await import("../src/researchFiling.js");
  const out = sanitizeNote("Sure! Here's the section.\n\n## Method\n\nWe used a survey.\n\nI hope this helps! Let me know if you need more.");
  assert.match(out, /We used a survey/);
  assert.doesNotMatch(out, /Sure!|hope this helps|Let me know/);
  const { titleFromTopic } = await import("../public/js/research/titles.js");
  assert.match(titleFromTopic("I want to study how mobile learning affects exam results in Kano"), /^[A-Z]/);
  assert.doesNotMatch(titleFromTopic("I want to study climate change"), /^I want/i);
  const shell = read("public/js/views/researchShell.js");
  assert.match(shell, /key !== "projects"/); // no second page head above the projects
  assert.doesNotMatch(shell, /PROJECT_START/);
  assert.match(read("public/js/views/researchSetup.js"), /becomes the first project/);
  assert.match(read("public/index.html"), /research3\.css/);
});

/* ================================================================ Simrah Next: plain-speech parsing */

test("the trader's book, routines, payments and local questions are understood without AI", () => {
  assert.deepEqual(P.parseLedger("sold 3 bags of rice for 45k"), { kind: "sale", amount: 45000, item: "bags of rice", qty: 3 });
  assert.equal(P.parseLedger("spent 2000 on transport").kind, "expense");
  assert.deepEqual(P.parseLedger("Musa owes me 5k"), { kind: "owed", amount: 5000, who: "Musa" });
  assert.equal(P.parseLedger("my profit this week").report, "profit");
  assert.equal(P.parseLedger("how much should I charge for 3 bags?"), null);
  const now = new Date("2026-12-10T10:00:00Z");
  assert.deepEqual(P.parseRoutine("remind me every weekday at 6:30am to pray", now), { text: "pray", time: "06:30", days: [1, 2, 3, 4, 5] });
  assert.equal(P.parseRoutine("remind me every morning at 7 to drink water", now).time, "07:00");
  assert.ok(P.parseRoutine("remind me in 2 hours to call mum", now).at);
  assert.equal(P.parsePay("buy 1000 airtime for 08031234567").network, "mtn");
  assert.equal(P.parsePay("pay electricity 5000 for meter 45012345678").meter, "45012345678");
  assert.equal(P.localAsk("what is the dollar rate today").kind, "fx");
  assert.equal(P.localAsk("weather in Kano").place, "Kano");
  assert.equal(P.localAsk("when is jamb registration").exam, "jamb");
  assert.equal(P.amountOf("₦2.5m"), 2_500_000);
});

/* ================================================================ Simrah Next: the switch */

test("Simrah Next is off for everyone until an administrator makes it live; admins can try it first", async () => {
  const admin = await person({ admin: true }), user = await person();
  let r = await user.call("GET", "/api/next");
  assert.equal(r.data.live, false);
  assert.deepEqual(r.data.on, {});
  assert.equal((await user.call("POST", "/api/next/ask", { text: "sold 3 bags of rice for 45k" })).data.answer, null);
  assert.equal((await user.call("GET", "/api/next/ledger")).status, 404);
  r = await admin.call("GET", "/api/next");
  assert.equal(r.data.preview, true);
  assert.equal(r.data.on.business, true);
  assert.equal(r.data.on.payments, undefined); // needs VTpass keys first
  // learners can't flip it
  assert.equal((await user.call("PUT", "/api/admin/next", { live: true })).status, 403);
  // the shortcuts stay out of the manifest until live
  const m1 = (await user.call("GET", "/manifest.webmanifest")).data;
  assert.ok(!m1.shortcuts.some((s) => /talk=1/.test(s.url)));
  // live
  r = await admin.call("PUT", "/api/admin/next", { live: true, on: { family: false } });
  assert.equal(r.data.live, true);
  r = await user.call("GET", "/api/next");
  assert.equal(r.data.on.business, undefined); // v2.74 the trader's book is a Business tool: not for a learner's account
  assert.ok(r.data.on.routines);
  db.run("UPDATE users SET profile=? WHERE id=?", JSON.stringify({ role: "self-employed" }), user.id);
  assert.equal((await user.call("GET", "/api/next")).data.on.business, true); // a business account has it
  assert.equal(r.data.on.family, undefined); // held back on its own switch
  const m2 = (await user.call("GET", "/manifest.webmanifest")).data;
  assert.ok(m2.shortcuts.some((s) => /talk=1/.test(s.url)));
  await admin.call("PUT", "/api/admin/next", { live: false, on: { family: true } });
  assert.deepEqual((await user.call("GET", "/api/next")).data.on, {});
});

test("the trader's book: write, summarise, debts, undo", async () => {
  const admin = await person({ admin: true });
  let a = (await admin.call("POST", "/api/next/ask", { text: "sold 3 bags of rice for 45k" })).data.answer;
  assert.equal(a.kind, "ledger");
  assert.match(a.card.md, /45,000/);
  await admin.call("POST", "/api/next/ask", { text: "spent 5000 on transport" });
  await admin.call("POST", "/api/next/ask", { text: "Musa owes me 10k" });
  await admin.call("POST", "/api/next/ask", { text: "Musa paid 4000" });
  a = (await admin.call("POST", "/api/next/ask", { text: "my profit today" })).data.answer;
  assert.match(a.card.md, /Profit: \*\*₦40,000\*\*/);
  a = (await admin.call("POST", "/api/next/ask", { text: "who owes me" })).data.answer;
  assert.equal(a.card.debtors[0].who, "Musa");
  assert.equal(a.card.debtors[0].n, 6000);
  const rows = (await admin.call("GET", "/api/next/ledger")).data.rows;
  assert.equal(rows.length, 4);
  assert.equal((await admin.call("DELETE", `/api/next/ledger/${rows[0].id}`)).data.ok, true);
  assert.equal((await admin.call("GET", "/api/next/ledger")).data.rows.length, 3);
  // someone else's line can't be deleted
  const other = await person({ admin: true });
  assert.equal((await other.call("DELETE", `/api/next/ledger/${rows[1].id}`)).data.ok, false);
});

test("routines are kept on the server and sent once at the right local time", async () => {
  const admin = await person({ admin: true });
  const r = await admin.call("POST", "/api/next/ask", { text: "remind me every weekday at 6:30am to pray", tz: "Africa/Lagos" });
  assert.equal(r.data.answer.kind, "routine");
  const row = db.get("SELECT * FROM next_routines WHERE user_id=?", admin.id);
  const local = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(row.next_at));
  assert.equal(local, "06:30");
  const sent = [];
  const n = await NX.runRoutines(new Date(Date.parse(row.next_at) + 30_000), { deliver: async (u, x) => { sent.push(x.text); } });
  assert.ok(n >= 1); assert.ok(sent.includes("pray"));
  const again = db.get("SELECT next_at FROM next_routines WHERE id=?", row.id);
  assert.ok(Date.parse(again.next_at) > Date.parse(row.next_at)); // moved on, so it is not sent twice
  assert.equal(await NX.runRoutines(new Date(Date.parse(row.next_at) + 60_000), { deliver: async () => { throw new Error("twice"); } }), 0);
});

test("families: make, join with a code, and a family pass covers everyone", async () => {
  const owner = await person({ admin: true }), kid = await person();
  await owner.call("PUT", "/api/admin/next", { live: true });
  const f = (await owner.call("POST", "/api/next/family", { action: "create", name: "Haidara family" })).data.family;
  assert.match(f.code, /^[A-Z0-9]{6}$/);
  assert.equal((await kid.call("POST", "/api/next/family", { action: "join", code: "WRONG1" })).status, 404);
  const j = (await kid.call("POST", "/api/next/family", { action: "join", code: f.code.toLowerCase() })).data.family;
  assert.equal(j.members.length, 2);
  assert.equal(j.code, undefined); // only the owner sees the code
  // the pass, with Paystack mocked (v2.97: sold only when the administrator also sells the older plans)
  const { savePassSettings } = await import("../src/passes.js"); savePassSettings({ sellPlans: true });
  let verified = 0;
  NX.setPaystackCall(async (method, path, body) => {
    if (path === "/transaction/initialize") return { authorization_url: `https://paystack.test/${body.reference}` };
    if (path.startsWith("/transaction/verify/")) { verified++; return { status: "success", amount: 1500 * 100 }; }
    throw new Error(path);
  });
  const start = (await owner.call("POST", "/api/next/pay/start", { kind: "pass", pass: "familyWeek", confirm: true })).data;
  assert.match(start.url, /paystack\.test/);
  const done = (await owner.call("GET", `/api/next/pay/${start.reference}`)).data;
  assert.equal(done.status, "done");
  const kidRow = db.get("SELECT plan, plan_until FROM users WHERE id=?", kid.id);
  assert.equal(kidRow.plan, "plus"); assert.ok(kidRow.plan_until > new Date().toISOString());
  await owner.call("GET", `/api/next/pay/${start.reference}`); // asking again never applies it twice
  assert.equal(verified, 1);
  assert.equal((await kid.call("GET", `/api/next/pay/${start.reference}`)).status, 404); // not theirs
  savePassSettings({ sellPlans: false });
  await owner.call("PUT", "/api/admin/next", { live: false });
});

test("airtime is delivered only after Paystack confirms the full amount; a failed delivery is marked for refund", async () => {
  const admin = await person({ admin: true });
  assert.equal((await admin.call("POST", "/api/next/pay/quote", { kind: "airtime", network: "mtn", phone: "08031234567", amount: 500 })).status, 404); // no VTpass keys yet
  const saved = (await admin.call("PUT", "/api/admin/next", { vend: { mode: "sandbox", apiKey: "a-key", publicKey: "PK_1", secretKey: "SK_1" } })).data;
  assert.equal(saved.vend.ready, true);
  assert.equal(JSON.stringify(saved).includes("SK_1"), false); // keys never come back
  const vt = [];
  NX.setVendFetch(async (url, opts) => { vt.push({ url, body: JSON.parse(opts.body || "{}"), headers: opts.headers }); const ok = vt.length === 1; return { status: 200, json: async () => (ok ? { code: "000", content: { transactions: { status: "delivered" } } } : { code: "016", response_description: "TRANSACTION FAILED" }) }; });
  let paid = 600;
  NX.setPaystackCall(async (method, path, body) => {
    if (path === "/transaction/initialize") return { authorization_url: `https://paystack.test/${body.reference}` };
    if (path.startsWith("/transaction/verify/")) return { status: "success", amount: paid * 100 };
    throw new Error(path);
  });
  const q = (await admin.call("POST", "/api/next/pay/quote", { kind: "airtime", network: "mtn", phone: "08031234567", amount: 500 })).data.quote;
  assert.equal(q.total, 500);
  assert.equal((await admin.call("POST", "/api/next/pay/start", { kind: "airtime", network: "mtn", phone: "08031234567", amount: 500 })).status, 400); // must confirm
  const s1 = (await admin.call("POST", "/api/next/pay/start", { kind: "airtime", network: "mtn", phone: "08031234567", amount: 500, confirm: true })).data;
  assert.equal((await admin.call("GET", `/api/next/pay/${s1.reference}`)).data.status, "done");
  assert.equal(vt[0].body.serviceID, "mtn"); assert.equal(vt[0].body.phone, "08031234567"); assert.equal(vt[0].headers["secret-key"], "SK_1");
  assert.match(vt[0].body.request_id, /^\d{12}/);
  const s2 = (await admin.call("POST", "/api/next/pay/start", { kind: "airtime", network: "mtn", phone: "08031234567", amount: 500, confirm: true })).data;
  assert.equal((await admin.call("GET", `/api/next/pay/${s2.reference}`)).data.status, "refund");
  paid = 100; // underpaid: nothing is delivered
  const before = vt.length;
  const s3 = (await admin.call("POST", "/api/next/pay/start", { kind: "airtime", network: "mtn", phone: "08031234567", amount: 500, confirm: true })).data;
  assert.equal((await admin.call("GET", `/api/next/pay/${s3.reference}`)).data.status, "refund");
  assert.equal(vt.length, before);
  assert.ok((await admin.call("GET", "/api/admin/next/payments")).data.list.length >= 3);
});

test("chat instructions follow the person's personality, language and data saver", async () => {
  const admin = await person({ admin: true });
  await admin.call("PUT", "/api/next/prefs", { persona: "pidgin", lang: "ha", lite: true });
  const lines = NX.chatLines({ id: admin.id, role: "admin" }, {});
  assert.ok(lines.some((l) => /Pidgin/.test(l)));
  assert.ok(lines.some((l) => /Reply in Hausa/.test(l)));
  assert.ok(lines.some((l) => /Data saver/.test(l)));
  assert.deepEqual(NX.chatLines({ id: admin.id, role: "student" }, {}), []); // not live: nothing for learners
});

test("the dollar rate card and the admin's local facts answer without AI", async () => {
  const admin = await person({ admin: true });
  let a = (await admin.call("POST", "/api/next/ask", { text: "what is the dollar rate today" })).data.answer;
  assert.equal(a.card.type, "fx");
  await admin.call("PUT", "/api/admin/next", { local: { fuel: [{ product: "petrol", place: "Kano", price: "1050", unit: "litre", date: "2026-12-01", source: "NMDPRA" }], exams: [{ exam: "jamb", what: "UTME registration", date: "13 Jan – 21 Feb 2027" }], notices: [], traffic: [] } });
  a = (await admin.call("POST", "/api/next/ask", { text: "price of petrol in Kano" })).data.answer;
  assert.match(a.card.md, /1,050/);
  a = (await admin.call("POST", "/api/next/ask", { text: "when is jamb registration" })).data.answer;
  assert.match(a.card.md, /UTME registration/);
  assert.equal((await admin.call("POST", "/api/next/ask", { text: "Explain photosynthesis" })).data.answer, null);
});

test("v2.64.2 sandbox tests give one VTpass request ID per service, and never run in live mode", async () => {
  const admin = await person({ admin: true });
  await admin.call("PUT", "/api/admin/next", { vend: { mode: "sandbox", apiKey: "a-key", publicKey: "PK_1", secretKey: "SK_1" } });
  const sent = [];
  NX.setVendFetch(async (url, opts) => {
    if (/service-variations/.test(url)) return { status: 200, json: async () => ({ content: { variations: [{ variation_code: "big", name: "1GB", variation_amount: "500" }, { variation_code: "small", name: "100MB", variation_amount: "100" }] } }) };
    sent.push({ url, body: JSON.parse(opts.body || "{}") });
    return { status: 200, json: async () => ({ code: "000", content: { transactions: { status: "delivered" } } }) };
  });
  const list = (await admin.call("GET", "/api/admin/next/sandbox")).data.services;
  assert.equal(list.length, 25);
  for (const id of ["airtime-mtn", "data-glo", "power-kano"]) {
    const r = (await admin.call("POST", "/api/admin/next/sandbox", { service: id })).data;
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.match(r.requestId, /^\d{12}[a-z0-9]{8}$/);
  }
  assert.equal(sent.find((x) => x.body.serviceID === "glo-data").body.variation_code, "small"); // the cheapest plan
  assert.equal(sent.find((x) => x.body.serviceID === "kano-electric" && /\/pay$/.test(x.url)).body.billersCode, "1111111111111");
  NX.setVendFetch(async (url) => ({ status: 200, json: async () => (/requery/.test(url) ? { code: "000", content: { transactions: { status: "delivered" } } } : { code: "083", content: "OOPS" }) }));
  const rec = (await admin.call("POST", "/api/admin/next/sandbox", { service: "airtime-mtn" })).data;
  assert.equal(rec.ok, true, "083 then requery shows delivered counts as done");
  NX.setVendFetch(async () => ({ status: 200, json: async () => ({ code: "083", response_description: "OOPS!!! SYSTEM ERROR." }) }));
  const bad = (await admin.call("POST", "/api/admin/next/sandbox", { service: "airtime-mtn" })).data;
  assert.equal(bad.ok, false); assert.match(bad.raw, /083/); assert.equal(bad.sent.serviceID, "mtn");
  const chk = (await admin.call("POST", "/api/admin/next/vtpass-check", {})).data;
  assert.equal(chk.checks.length, 2);
  NX.setVendFetch(async (url) => ({ status: 200, json: async () => (/requery/.test(url) ? { code: "015", response_description: "INVALID REQUEST ID" } : { response_description: "000", content: [] }) }));
  assert.ok((await admin.call("POST", "/api/admin/next/vtpass-check", {})).data.checks.every((c) => c.ok), "accepted keys pass"); assert.ok(!JSON.stringify(chk).includes("SK_"));
  await admin.call("PUT", "/api/admin/next", { vend: { mode: "live" } });
  assert.equal((await admin.call("POST", "/api/admin/next/sandbox", { service: "airtime-mtn" })).status, 409);
  const user = await person();
  assert.equal((await user.call("POST", "/api/admin/next/sandbox", { service: "airtime-mtn" })).status, 403);
});

test("v2.64.3 JAMB and WAEC PINs and TV subscriptions: understood in the chat, verified, paid, delivered", async () => {
  assert.deepEqual(P.parsePay("renew my dstv 1212121212"), { kind: "tv", provider: "dstv", card: "1212121212", action: "renew", phone: "" });
  assert.equal(P.parsePay("pay gotv subscription").provider, "gotv");
  assert.equal(P.parsePay("I want to buy jamb pin for direct entry").de, true);
  assert.equal(P.parsePay("buy waec result checker pin").kind, "waec");
  assert.equal(P.parsePay("how much is dstv premium?"), null); // a question goes to the AI
  assert.equal(P.parsePay("when is the waec result released"), null);

  const admin = await person({ admin: true });
  await admin.call("PUT", "/api/admin/next", { vend: { mode: "sandbox", apiKey: "a-key", publicKey: "PK_1", secretKey: "SK_1" } });
  const sent = [];
  NX.setVendFetch(async (url, opts) => {
    const body = JSON.parse(opts.body || "{}");
    if (/service-variations/.test(url)) {
      const id = new URL(url).searchParams.get("serviceID");
      const v = { jamb: [{ variation_code: "utme", name: "JAMB UTME PIN", variation_amount: "6200" }, { variation_code: "de", name: "JAMB Direct Entry PIN", variation_amount: "5700" }], waec: [{ variation_code: "waecdirect", name: "WAEC Result Checker PIN", variation_amount: "3900" }], dstv: [{ variation_code: "dstv-padi", name: "DStv Padi", variation_amount: "4400" }], startimes: [{ variation_code: "nova", name: "Nova", variation_amount: "1200" }] }[id] || [];
      return { status: 200, json: async () => ({ content: { variations: v } }) };
    }
    if (/merchant-verify/.test(url)) return { status: 200, json: async () => ({ content: body.billersCode === "9999999999" ? { error: "Invalid" } : { Customer_Name: "ALIYU HAIDARA", Current_Bouquet: "DStv Padi", Renewal_Amount: 4400 } }) };
    sent.push(body);
    return { status: 200, json: async () => ({ code: "000", content: { transactions: { status: "delivered" } }, ...(body.serviceID === "waec" ? { cards: [{ Serial: "WRN123", Pin: "98765" }] } : body.serviceID === "jamb" ? { purchased_code: "Pin : 55443322" } : {}) }) };
  });
  let paid = 0;
  NX.setPaystackCall(async (m, path, b) => (path === "/transaction/initialize" ? (paid = b.amount / 100, { authorization_url: `https://paystack.test/${b.reference}` }) : { status: "success", amount: paid * 100 }));
  const buy = async (body) => { const s = await admin.call("POST", "/api/next/pay/start", { ...body, confirm: true }); assert.equal(s.status, 200, JSON.stringify(s.data)); return (await admin.call("GET", `/api/next/pay/${s.data.reference}`)).data; };

  const plans = (await admin.call("GET", "/api/next/pay/plans?service=jamb")).data.plans;
  assert.deepEqual(plans.map((x) => x.code), ["utme", "de"]);
  assert.equal((await admin.call("GET", "/api/next/pay/plans?service=nonsense")).status, 400);

  // JAMB: the profile is verified, then the PIN is delivered and shown
  assert.equal((await admin.call("POST", "/api/next/pay/quote", { kind: "jamb", plan: "utme", profile: "9999999999", phone: "08031234567" })).status, 400);
  const j = await buy({ kind: "jamb", plan: "de", profile: "0123456789", phone: "08031234567" });
  assert.equal(j.status, "done"); assert.match(j.md, /PIN: \*\*Pin : 55443322\*\*/); assert.match(j.md, /5,700|5700/);
  assert.deepEqual(sent.at(-1), { request_id: sent.at(-1).request_id, serviceID: "jamb", billersCode: "0123456789", variation_code: "de", amount: 5700, phone: "08031234567" });

  // WAEC: the serial and PIN come back
  const w = await buy({ kind: "waec", plan: "waecdirect", phone: "08031234567" });
  assert.match(w.md, /Serial WRN123 · PIN 98765/); assert.equal(sent.at(-1).quantity, 1);

  // TV: change bouquet and renew, with the right subscription type
  const t1 = await buy({ kind: "tv", provider: "dstv", card: "1212121212", action: "change", plan: "dstv-padi", phone: "08031234567" });
  assert.equal(t1.status, "done"); assert.match(t1.md, /ALIYU HAIDARA/);
  assert.deepEqual([sent.at(-1).serviceID, sent.at(-1).subscription_type, sent.at(-1).variation_code, sent.at(-1).amount], ["dstv", "change", "dstv-padi", 4400]);
  await buy({ kind: "tv", provider: "dstv", card: "1212121212", action: "renew", phone: "08031234567" });
  assert.deepEqual([sent.at(-1).subscription_type, sent.at(-1).variation_code, sent.at(-1).amount], ["renew", undefined, 4400]);
  await buy({ kind: "tv", provider: "startimes", card: "1212121212", action: "renew", plan: "nova", phone: "08031234567" }); // Startimes has no renew type
  assert.deepEqual([sent.at(-1).serviceID, sent.at(-1).variation_code, sent.at(-1).subscription_type], ["startimes", "nova", undefined]);
  assert.equal((await admin.call("POST", "/api/next/pay/quote", { kind: "tv", provider: "dstv", card: "9999999999", action: "change", plan: "dstv-padi", phone: "08031234567" })).status, 400);

  // sandbox tests for the form cover the new services
  for (const id of ["jamb", "waec", "tv-dstv", "tv-startimes"]) { const r = (await admin.call("POST", "/api/admin/next/sandbox", { service: id })).data; assert.equal(r.ok, true, JSON.stringify(r)); }
  assert.equal(sent.at(-1).billersCode, "1212121212");
});

test("v2.64.7 Nigerian languages: one list on server and phone, heard and answered", async () => {
  const { NG_LANGS } = await import("../src/nigerianLanguages.js");
  const phone = await import("../public/js/next/langs.js");
  assert.deepEqual(NG_LANGS.map((l) => [l.code, l.name, l.short, !!l.speak]), phone.NG_LANGS);
  for (const c of ["ha", "yo", "ig", "pcm", "ff", "kr", "tiv", "ibb", "efi", "bin", "ijw", "nup"]) assert.ok(NG_LANGS.some((l) => l.code === c), c);
  const NX = await import("../src/simrahNext.js");
  assert.ok(NX.NEXT_FEATURES.replyLanguage.note.includes("Kanuri"));
});
