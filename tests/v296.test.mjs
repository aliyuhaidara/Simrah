// 2.96 Safe Journey, Handshake, Ajo, the no-AI study and work kit, the Shop Till's rules, and one dark mode.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
const dir = mkdtempSync(join(tmpdir(), "v296-")); Object.assign(process.env, { DATA_DIR: dir, AI_PROVIDER: "", AI_API_KEY: "" });
const { handle } = await import("../src/app.js"), { openDatabase, db } = await import("../src/db.js"), { createInvite } = await import("../src/auth.js");
openDatabase(); const srv = createServer(handle); await new Promise((r) => srv.listen(0, "127.0.0.1", r)); const base = `http://127.0.0.1:${srv.address().port}`;
after(() => { srv.close(); setTimeout(() => { rmSync(dir, { recursive: true, force: true }); process.exit(); }, 200).unref(); });
let n = 0;
async function person(name) {
  const email = `p${++n}@example.com`; db.run("DELETE FROM auth_attempts"); let cookie = "";
  const call = async (method, path, body) => { const r = await fetch(base + path, { method, headers: { origin: base, cookie, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }); if (r.headers.getSetCookie().length) cookie = r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "); return { status: r.status, d: await r.json().catch(() => ({})) }; };
  const s = await call("POST", "/api/auth/signup", { email, name, password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) }); assert.ok(s.status < 300, JSON.stringify(s.d)); return { id: db.get("SELECT id FROM users WHERE email=?", email).id, email, call };
}
const ok = (r) => { assert.equal(r.status, 200, JSON.stringify(r.d)); return r.d; }, ink = "M10 10 L20 20 L30 12 L44 30";
const inDays = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);

test("Safe Journey: people must agree, they are told only after the waiting time, and the page closes", async () => {
  const a = await person("Amina Yusuf"), b = await person("Bola Ade"), c = await person("Chika Obi"), { runSafe } = await import("../src/life/safe.js"), due = () => new Date(Date.now() + 36e5).toISOString();
  ok(await a.call("POST", "/api/safe/people", { name: "Bola", email: b.email })); assert.equal((await a.call("POST", "/api/safe/trip", { dest: "Lokoja", dueAt: due(), grace: 15 })).status, 400, "nobody agreed yet");
  const pid = ok(await b.call("GET", "/api/safe")).asked[0].id; assert.equal((await c.call("POST", `/api/safe/people/${pid}/answer`, { yes: true })).status, 404); ok(await b.call("POST", `/api/safe/people/${pid}/answer`, { yes: true }));
  ok(await a.call("PUT", "/api/safe/card", { blood: "O+", allergies: "Penicillin" })); ok(await a.call("POST", "/api/safe/trip", { dest: "Lokoja", dueAt: due(), grace: 15, card: true, spot: { lat: 7.8, lng: 6.74 } }));
  const w = () => db.get("SELECT * FROM safe_watch WHERE user_id=? ORDER BY created_at DESC", a.id); assert.ok(!String(w().spot).includes("7.8"), "the place is sealed"); assert.equal((await fetch(`${base}/api/safe/see/${w().key}`)).status, 404, "closed while nothing is wrong");
  db.run("UPDATE safe_watch SET due_at=? WHERE id=?", new Date(Date.now() - 1000).toISOString(), w().id); await runSafe(); assert.equal(w().status, "asked", "asked first, nobody told");
  db.run("UPDATE safe_watch SET asked_at=? WHERE id=?", new Date(Date.now() - 16 * 6e4).toISOString(), w().id); await runSafe(); assert.equal(w().status, "alerted");
  const see = await (await fetch(`${base}/api/safe/see/${w().key}`)).json(); assert.equal(see.dest, "Lokoja"); assert.equal(see.card.blood, "O+"); assert.ok(see.spot);
  ok(await a.call("POST", "/api/safe/ok")); const later = await (await fetch(`${base}/api/safe/see/${w().key}`)).json(); assert.equal(later.spot, null, "the place goes once they are safe"); assert.equal(later.card, null);
});
test("Handshake: both sign the same words, a change is noticed, the receiver confirms money", async () => {
  const a = await person("Ada Obi"), b = await person("Musa Bello"), c = await person("Zara Umar");
  const d = ok(await a.call("POST", "/api/deals", { kind: "loan", title: "School fees loan", terms: "Musa borrows money and pays back in two parts.", amount: 50000, payer: "with", parts: [{ due: inDays(10), amount: 20000 }, { due: inDays(40), amount: 30000 }], to: b.email, sign: { name: "Ada Obi", ink } }));
  assert.equal((await c.call("GET", `/api/deals/key/${d.key}`)).status, 403); assert.equal((await b.call("POST", `/api/deals/key/${d.key}/sign`, { code: "wrong", sign: { name: "Musa Bello", ink } })).status, 409);
  const seen = ok(await b.call("GET", `/api/deals/key/${d.key}`)); ok(await b.call("POST", `/api/deals/key/${d.key}/sign`, { code: seen.code, sign: { name: "Musa Bello", ink } }));
  const p = ok(await b.call("POST", `/api/deals/${d.id}/pay`, { amount: 20000 })); assert.equal(p.left, 50000, "not counted until confirmed"); const pid = db.get("SELECT id FROM deal_pays WHERE deal_id=?", d.id).id;
  assert.equal((await b.call("POST", `/api/deals/${d.id}/pay/${pid}`, { yes: true })).status, 403); assert.equal(ok(await a.call("POST", `/api/deals/${d.id}/pay/${pid}`, { yes: true })).left, 30000); assert.equal((await a.call("POST", `/api/deals/${d.id}/pay`, { amount: 30001 })).status, 400);
  const check = async () => (await fetch(`${base}/api/deals/check/${d.key}`)).json(), good = JSON.stringify(await check()); assert.ok(!good.includes("50000") && !good.includes("Musa Bello")); db.run("UPDATE deals SET data=replace(data,'50000','90000') WHERE id=?", d.id); assert.notEqual(JSON.stringify(await check()), good, "tampering shows");
});
test("Ajo: the draw can be checked, only the right person confirms, and the history can't be edited quietly", async () => {
  const a = await person("Ngozi Eze"), c = await person("Tola Ojo"), { intactLog, drawOrder } = await import("../src/life/ajo.js");
  let v = ok(await a.call("POST", "/api/ajo", { name: "Market women", amount: 10000, every: "week", start: inDays(2), people: ["Bisi", "Kemi"] })); assert.equal((await c.call("GET", `/api/ajo/${v.id}`)).status, 404); const row = db.get("SELECT * FROM ajos WHERE id=?", v.id);
  const ids = db.all("SELECT id FROM ajo_people WHERE ajo_id=?", v.id).map((x) => x.id); ok(await a.call("POST", `/api/ajo/${v.id}/begin`, {})); assert.deepEqual(db.all("SELECT id FROM ajo_people WHERE ajo_id=? ORDER BY pos", v.id).map((x) => x.id), drawOrder(row.seed, ids)); assert.equal((await a.call("POST", `/api/ajo/${v.id}/begin`, {})).status, 409);
  const ps = db.all("SELECT * FROM ajo_people WHERE ajo_id=? ORDER BY pos", v.id); ok(await a.call("POST", `/api/ajo/${v.id}/mark`, { round: 1, person: ps[1].id, what: "paid" })); assert.equal((await a.call("POST", `/api/ajo/${v.id}/mark`, { round: 1, person: ps[0].id, what: "paid" })).status, 400);
  assert.ok(intactLog(v.id)); db.run("UPDATE ajo_log SET what='nothing' WHERE ajo_id=? AND n=1", v.id); assert.ok(!intactLog(v.id));
});
test("Fieldwork: anonymous sealed answers, asked for consent, counted once, and questions fixed after the first", async () => {
  const a = await person("Aisha Bello"), b = await person("Other One"), s = ok(await a.call("POST", "/api/surveys", { title: "Phones", questions: [{ t: "one", q: "Gender", o: ["Male", "Female"] }, { t: "scale", q: "I read daily" }, { t: "num", q: "Hours", need: false }] })), [q1, q2] = s.questions, send = (x) => fetch(`${base}/api/surveys/form/${s.key}`, { method: "POST", headers: { "Content-Type": "application/json", origin: base }, body: JSON.stringify(x) }).then((r) => r.status);
  const one = { id: randomUUID(), agree: true, answers: { [q1.id]: 1, [q2.id]: 5 } }; assert.notEqual(await send(one), 200, "not open yet"); ok(await a.call("PUT", `/api/surveys/${s.id}`, { status: "open" }));
  assert.equal(await send({ ...one, agree: false }), 400); assert.equal(await send({ ...one, answers: { [q1.id]: 7, [q2.id]: 5 } }), 400); assert.equal(await send(one), 200); assert.equal(await send(one), 200);
  const got = ok(await a.call("GET", `/api/surveys/${s.id}/answers`)); assert.equal(got.rows.length, 1); assert.equal((await b.call("GET", `/api/surveys/${s.id}/answers`)).status, 404); assert.ok(!String(db.get("SELECT data FROM survey_answers").data).includes(q1.id));
  assert.equal((await a.call("PUT", `/api/surveys/${s.id}`, { questions: [{ t: "text", q: "New" }] })).status, 409); ok(await a.call("PUT", `/api/surveys/${s.id}`, { status: "closed" })); assert.equal(await send({ ...one, id: randomUUID() }), 409);
});
test("books: the newest change wins, a deletion stays, each person has their own, and deleting the account clears all", async () => {
  const a = await person("Tunde Ola"), b = await person("Kunle Ade"), t = Date.now() - 9000, sync = (P, app, x) => P.call("POST", `/api/books/${app}`, x);
  ok(await sync(a, "shop", { items: [{ id: "x", at: t, data: { who: "Mama Ngozi" } }] })); ok(await sync(a, "shop", { items: [{ id: "x", at: t - 5, data: { who: "older" } }] })); let r = ok(await sync(a, "shop", { since: 0 })); assert.equal(r.items[0].data.who, "Mama Ngozi");
  assert.ok(!Buffer.from(db.get("SELECT data FROM life_books").data).toString("latin1").includes("Ngozi")); assert.equal(ok(await sync(b, "shop", {})).items.length, 0); ok(await sync(a, "shop", { items: [{ id: "x", at: t + 9, data: null }] })); r = ok(await sync(a, "shop", { since: r.seq })); assert.equal(r.items[0].data, null); assert.equal((await sync(a, "nope", {})).status, 404); assert.equal((await fetch(`${base}/api/books/shop`, { method: "POST", headers: { origin: base }, body: "{}" })).status, 401);
  db.run("INSERT OR REPLACE INTO settings (key,value) VALUES ('x296','1')"); const { forgetBooks } = await import("../src/life/books.js"); forgetBooks(a.id); assert.equal(db.get("SELECT COUNT(*) n FROM life_books WHERE user_id=?", a.id).n, 0);
});
test("the numbers people rely on: tax, attendance, statistics, power, scams and the day's money", async () => {
  globalThis.Element ??= class {};
  const P = await import("../public/js/everyday/payRules.js"), C = await import("../public/js/everyday/classRules.js"), S = await import("../public/js/everyday/surveyStats.js"), W = await import("../public/js/everyday/powerPlan.js"), F = await import("../public/js/everyday/scamRules.js"), T = await import("../public/js/business/till.js").catch((e) => ({ e }));
  for (const [x, y] of [[800_000, 0], [3_000_000, 330_000], [12_000_000, 1_950_000], [25_000_000, 4_680_000], [50_000_000, 10_430_000]]) assert.equal(Math.round(P.tax(x).total), y); assert.equal(P.pay({ basic: 70_000 }).paye, 0, "minimum wage pays no tax");
  assert.deepEqual([C.standing({ went: 6, missed: 4, total: 20 }).canMiss, C.standing({ went: 6, missed: 4, total: 20 }).must], [1, 9]); assert.ok(C.standing({ went: 0, missed: 8, total: 20 }).lost);
  assert.ok(Math.abs(S.pChi(3.841, 1) - .05) < 1e-3); assert.ok(Math.abs(S.pT(2.086, 20) - .05) < 1e-3); assert.ok(S.csv([{ id: "a", t: "text", q: "Say" }], [], [{ a: { a: "=HYPERLINK(1)" }, at: "" }]).includes("'=HYPERLINK"));
  const w = W.planPower([{ id: "fridge", n: 1, h: 24 }, { id: "tv", n: 1, h: 6 }]); assert.ok(w.kva > 0 && w.panels > 0 && w.battery.kwh * .85 >= w.need - .11);
  assert.equal(F.checkScam("Dear customer your BVN is blocked. Send your OTP and PIN now to avoid suspension http://gtb-verify.xyz/login").level, "high"); assert.equal(F.checkScam("Good morning, class holds at 10am in hall B.").level, "none");
  if (T.dayMoney) { const d = "2026-12-23", m = T.dayMoney({ date: d, sales: [{ date: d, total: 4200, how: "cash", lines: [{ price: 1200, qty: 2, cost: 950 }, { price: 1800, qty: 1 }] }, { date: d, total: 9500, how: "credit", now: 4000, lines: [{ price: 9500, qty: 1, cost: 8200 }] }, { date: d, total: 99, how: "cash", undone: 1, lines: [] }], spent: [{ date: d, kind: "expense", amount: 1500 }], debts: [] }); assert.deepEqual([m.total, m.by.cash, m.by.credit, m.profit, m.outCash], [13700, 8200, 5500, 1800, 1500]); } else assert.fail(T.e);
});
test("selling takes stock once even if sent twice, undo puts it back, and it never goes below nothing", async () => {
  const { openStore } = await import("../src/v2/server/store.mjs"), B = await import("../src/v2/server/business-workspace.mjs"), s = openStore(":memory:"), u = { id: "u1" }, q = () => s.get("SELECT quantity q FROM v2_business_inventory WHERE id='p1'").q, cols = s.all("PRAGMA table_info(v2_business_inventory)");
  const val = { id: "p1", user_id: "u1", name: "Milk", quantity: 5 }; s.exec?.("PRAGMA foreign_keys=OFF"); s.run(`INSERT INTO v2_business_inventory (${cols.map((c) => c.name)}) VALUES (${cols.map(() => "?")})`, ...cols.map((c) => val[c.name] ?? (/INT|REAL/i.test(c.type) ? 1 : "x")));
  B.sellStock(s, u, { lines: [{ id: "p1", qty: 2 }] }, "op-sale-00000001"); B.sellStock(s, u, { lines: [{ id: "p1", qty: 2 }] }, "op-sale-00000001"); assert.equal(q(), 3); B.sellStock(s, u, { lines: [{ id: "p1", qty: 2 }], back: true }, "op-undo-00000001"); assert.equal(q(), 5);
  assert.deepEqual(B.sellStock(s, u, { lines: [{ id: "p1", qty: 9 }] }, "op-sale-00000002").short, ["Milk"]); assert.equal(q(), 0); B.sellStock(s, { id: "u2" }, { lines: [{ id: "p1", qty: 1 }], back: true }, "op-sale-00000003"); assert.equal(q(), 0, "someone else's stock is out of reach"); s.close?.();
});
test("switched-off apps refuse, and the server can still read the shared look file", async () => {
  const { FEATURES } = await import("../src/control.js"); const text = JSON.stringify(FEATURES); for (const f of ["fieldwork", "logbook", "classCount", "payslip", "recorder"]) assert.ok(text.includes(f), f);
  assert.match(readFileSync(new URL("../public/js/look.js", import.meta.url), "utf8"), /globalThis\.matchMedia\?\./);
});
