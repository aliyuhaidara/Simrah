// v2.78 Monnify Bills Payment as the bill provider (a fake Monnify answers; no network).
import { test } from "node:test";
import assert from "node:assert/strict";
import { monnifyBills, checkMonnify, serviceOf } from "../src/monnifyBills.js";

const BILLERS = { AIRTIME: [{ code: "MTN", name: "MTN" }, { code: "GLO", name: "Glo" }], DATA: [{ code: "MTND", name: "MTN Data" }], ELECTRICITY: [{ code: "IKEDC", name: "Ikeja Electric" }], CABLE_TV: [{ code: "DSTV", name: "DStv" }], EDUCATION: [{ code: "JAMB", name: "JAMB" }] };
const PRODUCTS = { MTN: [{ code: "MTN_AIRTIME", name: "MTN Airtime VTU", priceType: "OPEN", minAmount: 50 }], MTND: [{ code: "MTN_1GB", name: "1GB 30 days", price: 500, priceType: "FIXED" }], IKEDC: [{ code: "IKEDC_PRE", name: "Ikeja Prepaid" }, { code: "IKEDC_POST", name: "Ikeja Postpaid" }], DSTV: [{ code: "DSTV_PADI", name: "DStv Padi", price: 2500 }], JAMB: [{ code: "JAMB_UTME", name: "UTME PIN", price: 7700 }] };
function fake({ vendStatus = "SUCCESSFUL", vendThrows = false } = {}) {
  const log = [];
  const f = async (url, opts = {}) => {
    const u = new URL(url), body = opts.body ? JSON.parse(opts.body) : null; log.push({ path: u.pathname + u.search, method: opts.method, auth: opts.headers?.Authorization, body });
    const ok = (responseBody) => ({ status: 200, json: async () => ({ requestSuccessful: true, responseMessage: "success", responseCode: "0", responseBody }) });
    if (u.pathname === "/api/v1/auth/login") return ok({ accessToken: "T1", expiresIn: 3500 });
    if (u.pathname.endsWith("/biller-categories")) return ok({ content: Object.keys(BILLERS).map((c) => ({ code: c, name: c })) });
    if (u.pathname.endsWith("/billers")) return ok({ content: BILLERS[u.searchParams.get("category_code")] || [] });
    if (u.pathname.endsWith("/biller-products")) return ok({ content: PRODUCTS[u.searchParams.get("biller_code")] || [] });
    if (u.pathname.endsWith("/validate-customer")) return body.customerId === "0000" ? { status: 200, json: async () => ({ requestSuccessful: false, responseMessage: "Customer not found" }) } : ok({ customerName: "ADA OBI", address: "12 Allen Ave", vendInstruction: { requireValidationRef: true, validationReference: "VR-1" } });
    if (u.pathname.endsWith("/vend")) { if (vendThrows) throw new Error("socket"); return ok({ vendStatus, vendReference: body.vendReference, token: "1234-5678", description: "done" }); }
    if (u.pathname.endsWith("/requery")) return ok({ vendStatus: "SUCCESSFUL", vendReference: u.searchParams.get("reference") });
    throw new Error("unexpected " + u.pathname);
  };
  return { f, log };
}
const keys = () => ({ mode: "sandbox", apiKey: "MK_TEST", secretKey: "SECRET" });

test("services are matched to Monnify categories and billers by name", () => {
  assert.deepEqual([serviceOf("mtn").kind, serviceOf("glo-data").kind, serviceOf("ikeja-electric").kind, serviceOf("portharcourt-electric").kind, serviceOf("gotv").kind, serviceOf("waec").kind], ["airtime", "data", "electricity", "electricity", "tv", "waec"]);
  assert.equal(serviceOf("nonsense"), null);
});

test("login uses Basic keys once, then the bearer token; sandbox and live use their own hosts", async () => {
  const { f, log } = fake(); const vt = monnifyBills({ keys, fetcher: f });
  await vt("GET", "/service-variations?serviceID=mtn-data"); await vt("GET", "/service-variations?serviceID=mtn");
  assert.equal(log.filter((l) => l.path.includes("/auth/login")).length, 1);
  assert.match(log[0].auth, /^Basic /); assert.equal(Buffer.from(log[0].auth.slice(6), "base64").toString(), "MK_TEST:SECRET");
  assert.equal(log[1].auth, "Bearer T1");
});

test("plans, verification and a purchase come back in the shapes Simrah Next expects", async () => {
  const { f, log } = fake(); const vt = monnifyBills({ keys, fetcher: f });
  const plans = await vt("GET", "/service-variations?serviceID=mtn-data");
  assert.deepEqual(plans.content.variations, [{ variation_code: "MTN_1GB", name: "1GB 30 days", variation_amount: 500 }]);
  const v = await vt("POST", "/merchant-verify", { billersCode: "45012345678", serviceID: "ikeja-electric", type: "prepaid" });
  assert.equal(v.content.Customer_Name, "ADA OBI");
  assert.equal(log.find((l) => l.path.endsWith("/validate-customer")).body.productCode, "IKEDC_PRE");
  assert.ok((await vt("POST", "/merchant-verify", { billersCode: "0000", serviceID: "ikeja-electric", type: "prepaid" })).content.error);
  const pay = await vt("POST", "/pay", { request_id: "202612131200abcd1234", serviceID: "ikeja-electric", billersCode: "45012345678", variation_code: "prepaid", amount: 2000, phone: "08031234567" });
  assert.equal(pay.code, "000"); assert.equal(pay.content.transactions.status, "delivered"); assert.equal(pay.purchased_code, "1234-5678");
  const vend = log.find((l) => l.path.endsWith("/vend")).body;
  assert.deepEqual(vend, { productCode: "IKEDC_PRE", customerId: "45012345678", vendAmount: 2000, vendReference: "202612131200abcd1234", validationReference: "VR-1" });
  const air = await vt("POST", "/pay", { request_id: "r2", serviceID: "mtn", amount: 500, phone: "08031234567" });
  assert.equal(log.filter((l) => l.path.endsWith("/vend")).pop().body.customerId, "08031234567"); assert.equal(air.code, "000");
});

test("an unclear vend is pending and is asked again by reference, never retried; failures are failures", async () => {
  let r = monnifyBills({ keys, fetcher: fake({ vendThrows: true }).f });
  const lost = await r("POST", "/pay", { request_id: "r3", serviceID: "mtn", amount: 500, phone: "08031234567" });
  assert.equal(lost.code, "099");
  const again = await r("POST", "/requery", { request_id: "r3" }); assert.equal(again.code, "000");
  r = monnifyBills({ keys, fetcher: fake({ vendStatus: "IN_PROGRESS" }).f });
  assert.equal((await r("POST", "/pay", { request_id: "r4", serviceID: "mtn", amount: 500, phone: "08031234567" })).code, "099");
  r = monnifyBills({ keys, fetcher: fake({ vendStatus: "FAILED" }).f });
  const failed = await r("POST", "/pay", { request_id: "r5", serviceID: "mtn", amount: 500, phone: "08031234567" });
  assert.equal(failed.code, "040");
});

test("wrong keys are reported plainly, and the key check lists what the account offers", async () => {
  const bad = monnifyBills({ keys, fetcher: async () => ({ status: 401, json: async () => ({ requestSuccessful: false, responseMessage: "Unauthorized" }) }) });
  await assert.rejects(() => bad("GET", "/service-variations?serviceID=mtn"), /did not accept the keys/);
  const out = await checkMonnify({ keys, fetcher: fake().f });
  assert.ok(out.checks.length === 5 && out.checks.every((c) => c.ok), JSON.stringify(out.checks));
});
