// v3.0: Insight Studio and Audit House in Simrah: who may use them, shared practices, partners and their signed requests, and the built files.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "simrah-v300-")), O = "https://study.example.com", root = new URL("..", import.meta.url).pathname;
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "", APP_ORIGIN: O, SMTP_HOST: "" });
const { handle } = await import("../src/app.js"), { openDatabase, db } = await import("../src/db.js"), { createInvite } = await import("../src/auth.js"), { forgetSuites } = await import("../src/suites.js");
let srv, base, ada, bola, chidi;
async function person(email, name) {
  db.run("DELETE FROM auth_attempts");
  const r = await fetch(base + "/api/auth/signup", { method: "POST", headers: { "content-type": "application/json", origin: O }, body: JSON.stringify({ email, name, password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) }) });
  assert.equal(r.status, 200); const cookie = r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  db.run("UPDATE users SET profile=? WHERE email=?", JSON.stringify({ role: "professional", onboarded: true }), email);
  const call = async (method, path, body) => { const x = await fetch(base + path, { method, headers: { cookie, origin: O, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: x.status, body: await x.json().catch(() => null) }; };
  return { id: db.get("SELECT id FROM users WHERE email=?", email).id, call, gate: (what, body, more = "") => call(body ? "POST" : "GET", `/api/suite/gate?do=${what}${more}`, body) };
}
before(async () => {
  openDatabase(); srv = createServer(handle); await new Promise((r) => srv.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${srv.address().port}`;
  ada = await person("ada@example.com", "Ada Obi"); bola = await person("bola@example.com", "Bola Ade"); chidi = await person("chidi@example.com", "Chidi Eze");
});
after(() => { srv?.close(); rmSync(dataDir, { recursive: true, force: true }); });
const sha = (s) => createHash("sha256").update(s).digest("hex");
const pack = (partner, data) => ({ partner, kind: "report", title: "September return", period: "2026-09", file: "return.csv", data, sha256: sha(data) });
async function signed(k, method, what, body = "", { id = "", nonce = randomBytes(16).toString("hex"), time = String(Math.floor(Date.now() / 1000)), secret = k.secret } = {}) {
  const sig = createHmac("sha256", secret).update([method, what, id, time, nonce, sha(body)].join("\n")).digest("hex");
  const r = await fetch(`${base}/api/suite/partner?do=${what}${id ? `&id=${id}` : ""}`, { method, headers: { "x-haidar-key": k.key, "x-haidar-time": time, "x-haidar-nonce": nonce, "x-haidar-signature": sig, ...(body ? { "content-type": "application/json" } : {}) }, body: body || undefined });
  return { status: r.status, body: await r.json() };
}

test("the applications open for a signed-in person only, with a practice of their own", async () => {
  assert.equal((await fetch(`${base}/api/suite/gate?do=status`)).status, 401);
  const s = (await ada.gate("status")).body;
  assert.equal(s.user.role, "admin"); assert.equal(s.ai, false); assert.deepEqual(s.links, { paystack: false, mono: false, bank: false }); assert.equal(s.org.name, "Ada Obi");
  assert.equal((await ada.gate("ai", { messages: [{ role: "user", content: "hello" }] })).status, 503);
  assert.equal((await ada.gate("nonsense")).status, 404);
});

test("a practice shares work by code, and nobody outside it can read it", async () => {
  let p = (await ada.call("PUT", "/api/suite/practice", { name: "Obi & Co", sharing: true })).body; assert.match(p.code, /^[A-Z0-9]{6,}$/);
  assert.equal((await bola.call("POST", "/api/suite/practice/join", { code: "WRONG123" })).status, 404);
  assert.equal((await bola.call("POST", "/api/suite/practice/join", { code: p.code })).status, 200);
  assert.equal((await bola.call("PUT", "/api/suite/practice", { name: "Mine now" })).status, 403);
  const save = await ada.call("POST", "/api/suite/desk?do=item", { item: { id: "i0001task", kind: "task", title: "Count the stock" } }); assert.equal(save.status, 200, JSON.stringify(save.body));
  const seen = (who) => who.call("GET", "/api/suite/desk?do=items&after=0");
  assert.match(JSON.stringify((await seen(bola)).body), /Count the stock/); assert.doesNotMatch(JSON.stringify((await seen(chidi)).body), /Count the stock/);
  assert.equal((await bola.call("GET", "/api/suite/practice")).body.code, "");
  await ada.call("POST", "/api/suite/practice/leave", { who: bola.id });
  assert.notEqual((await ada.call("GET", "/api/suite/practice")).body.code, p.code, "the old code stops working when somebody is removed");
  assert.doesNotMatch(JSON.stringify((await seen(bola)).body), /Count the stock/);
});

test("partners exchange sealed packs by signed request", async () => {
  const k = (await ada.gate("partner_add", { name: "Unity Bank", type: "Bank", rights: ["send", "collect"] })).body; assert.match(k.key, /^HK[0-9a-f]{16}$/); assert.match(k.secret, /^[0-9a-f]{64}$/);
  assert.equal(db.get("SELECT secret FROM suite_partners WHERE key=?", k.key).secret.includes(k.secret), false, "the secret is kept locked");
  assert.deepEqual((await signed(k, "GET", "partner_hello")).body, { hello: "Unity Bank", rights: ["send", "collect"] });
  assert.equal((await signed(k, "GET", "partner_hello", "", { secret: "0".repeat(64) })).status, 401);
  assert.equal((await signed(k, "GET", "partner_hello", "", { time: String(Math.floor(Date.now() / 1000) - 900) })).status, 401);
  const nonce = randomBytes(16).toString("hex"); await signed(k, "GET", "partner_hello", "", { nonce }); assert.equal((await signed(k, "GET", "partner_hello", "", { nonce })).status, 409);
  const inn = await signed(k, "POST", "partner_send", JSON.stringify(pack("", "a,b\n1,2"))); assert.equal(inn.body.status, "sent");
  assert.equal((await signed(k, "POST", "partner_send", JSON.stringify({ ...pack("", "a"), sha256: sha("b") }))).status, 422);
  assert.equal((await ada.gate("pack", null, `&id=${inn.body.id}`)).body.data, "a,b\n1,2"); assert.equal((await chidi.gate("pack", null, `&id=${inn.body.id}`)).status, 404);
  assert.equal((await ada.gate("answer", { status: "accepted", reference: "OK-1" }, `&id=${inn.body.id}`)).body.status, "accepted");
  const out = (await ada.gate("send", pack(k.key, "for the bank"))).body; assert.equal(out.way, "out");
  assert.deepEqual((await signed(k, "GET", "partner_packs")).body.packs.map((x) => x.id), [out.id]);
  assert.equal((await signed(k, "GET", "partner_pack", "", { id: out.id })).body.data, "for the bank");
  assert.equal((await signed(k, "GET", "partner_pack", "", { id: inn.body.id })).status, 404, "a partner collects only what was put out for it");
  await ada.gate("partner_stop", { key: k.key }); assert.equal((await signed(k, "GET", "partner_hello")).status, 401);
  let r = (await ada.gate("record")).body; assert.equal(r.unbroken, true); assert.ok(r.rows.some((x) => x.who === "Unity Bank" && /Collected/.test(x.what)));
  assert.equal((await ada.gate("check")).body.ok, true);
  db.run("UPDATE suite_record SET what='Nothing happened' WHERE n=(SELECT MIN(n)+1 FROM suite_record)"); assert.equal((await ada.gate("record")).body.unbroken, false);
});

test("provider keys are checked, locked, and never sent back", async () => {
  assert.equal((await ada.gate("links_save", { link: "paystack", key: "hello" })).status, 400);
  assert.equal((await ada.gate("links_save", { link: "bank", url: "http://10.0.0.1/x", date: "d", amount: "a" })).status, 400);
  assert.equal((await ada.gate("links_save", { link: "paystack", key: "sk_test_abc123" })).status, 200);
  assert.equal((await ada.gate("status")).body.links.paystack, true); assert.doesNotMatch(JSON.stringify(db.all("SELECT * FROM suite_keys")), /sk_test/);
  await ada.gate("links_save", { link: "bank", url: "https://127.0.0.1/x", date: "d", amount: "a" });
  const r = await ada.gate("pull", { link: "bank", from: "2026-09-01", to: "2026-09-30" }); assert.ok(r.status >= 400, "an address inside the server's own network is refused");
  assert.equal((await ada.gate("pull", { link: "bank", from: "2026-02-31", to: "2026-09-30" })).status, 400);
  await ada.gate("links_save", { link: "paystack", remove: true }); assert.equal((await ada.gate("status")).body.links.paystack, false);
  const team = db.get("SELECT id FROM suite_teams WHERE owner=?", ada.id).id; forgetSuites(ada.id);
  for (const t of ["suite_keys", "suite_partners", "suite_packs", "suite_record", "suite_items"]) assert.equal(db.get(`SELECT COUNT(*) AS n FROM ${t} WHERE team=?`, team).n, 0, t);
});

test("the built pages hold together: every file they ask for is there, and the phone keeps them all", () => {
  const dir = join(root, "public/suite/apps"), list = JSON.parse(readFileSync(join(root, "public/suite/files.json"), "utf8")), kept = new Set([...list.insight, ...list.audit]);
  for (const f of kept) assert.ok(existsSync(join(root, "public", f.split("?")[0])), f);
  for (const p of readdirSync(dir).filter((x) => x.endsWith(".html"))) {
    const h = readFileSync(join(dir, p), "utf8"); assert.ok(kept.has(`/suite/apps/${p}`), p);
    assert.ok(h.indexOf("simrah.js") < h.indexOf("<script", h.indexOf("simrah.js") + 10), `${p} loads the adapter first`);
    assert.doesNotMatch(h, /fonts\.googleapis|haidar\.com\.ng\/gateway|(?:src|href)="\/\//, p);
    for (const [, f] of h.matchAll(/(?:src|href)="([\w.-]+\.(?:js|css))\?v=/g)) assert.ok(existsSync(join(dir, f)), `${p} -> ${f}`);
  }
});

/* ---------- one switch for every app ---------- */
const rd = (f) => readFileSync(join(root, f), "utf8");

test("every app has a switch, a part follows its app, and a person can be given one that is off for everyone", async () => {
  const { FEATURES, saveFeatures, featuresFor, featureOn } = await import("../src/control.js"), { APP_PARTS, switchFor, hrefOn } = await import("../public/js/appSwitches.js");
  for (const k of Object.keys(APP_PARTS)) assert.ok(FEATURES[k], k);
  assert.equal(switchFor("/insight"), "insight"); assert.equal(switchFor("/audit/engagements"), "audit"); assert.equal(switchFor("/player?tab=radio"), "radio"); assert.equal(switchFor("/docs/sheet"), "docSheets"); assert.equal(switchFor("/me"), null);
  const me = () => db.get("SELECT * FROM users WHERE id=?", bola.id);
  saveFeatures({ docs: false, radio: false });
  const f = featuresFor(me()); assert.equal(f.docs, false); assert.equal(f.docWriter, false, "a part goes off with its app"); assert.equal(f.radio, false); assert.equal(f.player, true); assert.equal(hrefOn("/docs/write", f), false);
  db.run("UPDATE users SET role='admin' WHERE id=?", ada.id);
  const gave = await ada.call("PUT", `/api/admin/users/${bola.id}/access`, { features: { docWriter: true, radio: true } }); assert.ok(gave.status < 300, JSON.stringify(gave));
  const g = featuresFor(me()); assert.equal(g.docWriter, true); assert.equal(g.radio, true); assert.equal(g.docSheets, false); assert.equal(featureOn("docWriter", db.get("SELECT * FROM users WHERE id=?", chidi.id)), false);
  saveFeatures({ docs: true, radio: true });
});

test("data analysis stays in Simrah Work until an administrator allows it in ordinary chat", async () => {
  const { featureOn, saveFeatures } = await import("../src/control.js"); const u = db.get("SELECT * FROM users WHERE id=?", chidi.id);
  assert.equal(featureOn("analystInChat", u), false); saveFeatures({ analystInChat: true }); assert.equal(featureOn("analystInChat", u), true); saveFeatures({ analystInChat: false });
  assert.match(rd("public/js/views/chat.js"), /!workOn\(\) && !server\.analystInChat/);
});

/* ---------- the analyst, with no AI ---------- */
test("a sheet is read, analysed and forecast by the built-in engine", async () => {
  const C = await import("../public/js/work/core.js"), E = await C.loadEngines();
  assert.ok(C.forAnalyst("analyse this sales sheet", [{ name: "sales.xlsx" }])); assert.ok(!C.forAnalyst("who was the first president of Nigeria", []));
  const rows = [["Month", "Branch", "Sales"]]; for (let m = 1; m <= 12; m++) for (const [b, k] of [["Kano", 100], ["Kaduna", 60]]) rows.push([`2025-${String(m).padStart(2, "0")}-01`, b, k * 1000 + m * 4000]);
  const W = C.work(E, C.plan(E, C.tablesFrom(E, [{ name: "Sales", rows }]), "Analyse the sales by branch and forecast the next 3 months"));
  const md = C.toMarkdown(W); assert.match(md, /Kano/); assert.match(md, /forecast/i); assert.doesNotMatch(md, /NaN|undefined|\[object/);
  assert.ok(C.toSlides(W, { by: "Ada" }).length !== 0); assert.ok(C.toSheets(E, W));
});

/* ---------- the pages, the credit, the movement ---------- */
test("Home is the new one, the old one is gone, and both applications are on it", () => {
  const main = rd("public/js/main.js"), home = rd("public/js/views/homeHub.js"); assert.match(main, /"\/home", \(\) => import\("\.\/views\/homeHub\.js"\)/); assert.match(main, /"\/study"/);
  assert.match(home, /"insight", "audit"/); assert.ok(!existsSync(join(root, "public/js/views/home.js")));
  for (const s of ["insight-studio", "audit-house"]) assert.match(rd("src/seo.js"), new RegExp(`slug: "${s}"`));
});
test("the credit: badge, logo and slogan in one place, on disk, and the slogan can be changed", async () => {
  const P = await import("../public/js/poweredBy.js"); assert.equal(P.CAPTION, "Powered by Haidar IT Solutions");
  for (const f of [P.BADGE[128], P.BADGE[256], P.BADGE[512], P.BADGE.png, P.LOGO.webp, P.LOGO.wide, P.LOGO.tab]) assert.ok(existsSync(join(root, "public", f.split("?")[0])), f);
  const was = P.slogan(); P.setSlogan(" "); assert.equal(P.slogan(), was); P.setSlogan("Work, done"); assert.equal(P.slogan(), "Work, done"); P.setSlogan(was);
});
test("the pages people use most move, and hold still when asked", () => {
  const c = rd("public/js/craftPages.js"); assert.match(rd("public/js/craft.js"), /initCraftPages\(calm\)/);
  for (const s of [".ap-tile", ".hh-row", ".me-tile", ".dc2-new", ".ch-msg.me", ".msg-b.me", ".smp-mini", ".hd-tabs", ".of-tabs"]) assert.ok(c.includes(s), s);
  for (const e of ["click", "keydown", "popstate"]) assert.match(c, new RegExp(`addEventListener\\("${e}", [^\\n]*calm\\(\\)`), e);
});
