// v2.78 Monnify Bills Payment as a bill provider. The rest of Simrah Next speaks in the shapes the first provider used
// (service-variations, merchant-verify, pay, requery), so this adapter takes those calls, finds the matching Monnify
// biller and product, calls Monnify, and answers in the same shapes. Nothing outside this file knows which provider runs.
//
// Monnify: login POST /api/v1/auth/login (Basic apiKey:secretKey) gives a bearer token; then under /api/v1/vas/bills-payment:
//   GET biller-categories, GET billers?category_code=, GET biller-products?biller_code=, POST validate-customer,
//   POST vend, GET requery?reference=. A vend is never retried by us: an unclear answer is asked again by requery first.
// Billers and products are found by name at run time (codes differ by merchant), so nothing is hard-coded to a code.
import { HttpError } from "./http.js";

const BASE = { live: "https://api.monnify.com", sandbox: "https://sandbox.monnify.com" };
const DAY = 86_400_000;
const clip = (v, n) => String(v ?? "").trim().slice(0, n);
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

const NETWORK = { mtn: /mtn/i, glo: /\bglo/i, airtel: /airtel/i, etisalat: /9\s*mobile|etisalat|\bt2\b/i };
const DISCO = { ikeja: /ikeja|ikedc/i, eko: /\beko|ekedc/i, abuja: /abuja|aedc/i, kano: /kano|kedco/i, portharcourt: /port\s*harcourt|phed/i, jos: /\bjos\b|\bjed\b/i, kaduna: /kaduna|kaedco/i, enugu: /enugu|eedc/i, ibadan: /ibadan|ibedc/i, benin: /benin|bedc/i, aba: /\baba\b/i, yola: /yola|yedc/i };
const TV = { dstv: /dstv/i, gotv: /gotv/i, startimes: /startimes?/i };
const CATEGORY = { airtime: /airtime/i, data: /data/i, electricity: /electric|power/i, tv: /cable|tv/i, education: /educat/i };

/** Which Monnify category and biller name a request's serviceID means: { cat, name, kind }. */
export function serviceOf(serviceID) {
  const id = String(serviceID || "");
  if (NETWORK[id]) return { kind: "airtime", cat: "airtime", name: NETWORK[id] };
  const d = /^(mtn|glo|airtel|etisalat)-data$/.exec(id); if (d) return { kind: "data", cat: "data", name: NETWORK[d[1]] };
  const e = /^([a-z]+)-electric$/.exec(id); if (e && DISCO[e[1]]) return { kind: "electricity", cat: "electricity", name: DISCO[e[1]] };
  if (TV[id]) return { kind: "tv", cat: "tv", name: TV[id] };
  if (id === "jamb" || id === "waec") return { kind: id, cat: "education", name: new RegExp(id, "i") };
  return null;
}

/** keys() → { mode, apiKey, secretKey }; fetcher is fetch (or a test double). */
export function monnifyBills({ keys, fetcher = (...a) => fetch(...a) }) {
  let token = null; const cache = new Map(); const validated = new Map();
  const base = () => BASE[keys().mode === "live" ? "live" : "sandbox"];

  async function login() {
    const k = keys();
    if (token && token.mode === k.mode && token.exp > Date.now() + 30_000) return token.value;
    let res, data;
    try { res = await fetcher(base() + "/api/v1/auth/login", { method: "POST", headers: { Authorization: `Basic ${Buffer.from(`${k.apiKey}:${k.secretKey}`).toString("base64")}`, "content-type": "application/json" }, signal: AbortSignal.timeout(20_000) }); data = await res.json().catch(() => null); }
    catch { throw new HttpError(502, "Couldn't reach the bill-payment service. Try again in a moment."); }
    const t = data?.responseBody?.accessToken;
    if (!data?.requestSuccessful || !t) throw new HttpError(503, `Monnify did not accept the keys (${clip(data?.responseMessage || `HTTP ${res?.status}`, 100)}). Check the API key, secret key and the Sandbox or Live mode.`);
    token = { value: t, exp: Date.now() + (num(data.responseBody.expiresIn) || 3000) * 1000, mode: k.mode };
    return t;
  }
  /** One call: { ok, status, message, body } (a network failure throws a plain Error with .network = true). */
  async function call(method, path, body) {
    const t = await login();
    let res, data;
    try { res = await fetcher(base() + path, { method, headers: { Authorization: `Bearer ${t}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(40_000) }); data = await res.json().catch(() => null); }
    catch (e) { const err = new Error("network"); err.network = true; throw err; }
    if (res.status === 401) token = null;
    return { ok: !!data?.requestSuccessful, status: res.status, message: clip(data?.responseMessage, 160), body: data?.responseBody ?? null };
  }
  const rows = (b) => (Array.isArray(b) ? b : Array.isArray(b?.content) ? b.content : []);
  const cached = async (key, fn) => { const h = cache.get(key); if (h && Date.now() - h.at < DAY) return h.v; const v = await fn(); if (v?.length) cache.set(key, { v, at: Date.now() }); return v; };

  const categoryCode = (cat) => cached(`cat:${cat}`, async () => {
    const r = await call("GET", "/api/v1/vas/bills-payment/biller-categories?page=0&size=100");
    const hit = rows(r.body).find((c) => CATEGORY[cat].test(`${c.code} ${c.name}`)); return hit ? [hit.code] : [];
  }).then((a) => a[0] || "");
  const billerOf = async (svc) => {
    const cat = await categoryCode(svc.cat); if (!cat) throw new HttpError(502, `Monnify has no "${svc.cat}" bills on this account. Ask Monnify to enable Bills Payment.`);
    const list = await cached(`billers:${cat}`, async () => rows((await call("GET", `/api/v1/vas/bills-payment/billers?page=0&size=100&category_code=${encodeURIComponent(cat)}`)).body));
    const hit = list.find((b) => svc.name.test(`${b.code} ${b.name}`)); if (!hit) throw new HttpError(502, "Monnify doesn't list that provider on this account.");
    return hit;
  };
  const productsOf = async (svc) => {
    const biller = await billerOf(svc);
    return cached(`prod:${biller.code}`, async () => rows((await call("GET", `/api/v1/vas/bills-payment/biller-products?page=0&size=100&biller_code=${encodeURIComponent(biller.code)}`)).body));
  };
  const priceOf = (p) => num(p.price) || num(p.minAmount) || 0;
  const variations = (prods) => prods.map((p) => ({ variation_code: p.code, name: clip(p.name, 120), variation_amount: priceOf(p) })).filter((v) => v.variation_code);
  /** the product a request means: a plan code for data, TV and education; prepaid or postpaid for electricity; the open top-up for airtime */
  const productFor = async (svc, code) => {
    const prods = await productsOf(svc);
    if (svc.kind === "electricity") return prods.find((p) => new RegExp(code === "postpaid" ? "post" : "pre", "i").test(`${p.name} ${p.code}`)) || prods[0];
    if (svc.kind === "airtime") return prods.find((p) => /airtime|vtu|top/i.test(p.name)) || prods[0];
    if (code) return prods.find((p) => p.code === code) || null;
    return prods[0];
  };

  const fail = (description, extra = {}) => ({ code: "040", response_description: clip(description, 160), content: { error: clip(description, 160) }, ...extra });
  const mapVend = (r) => {
    const b = r.body || {}, st = String(b.vendStatus || "").toUpperCase();
    if (!r.ok && !b.vendStatus) return /not found|no record|invalid reference/i.test(r.message) ? { code: "015", response_description: r.message } : fail(r.message || "Not delivered");
    const token = b.token || b.pin || b.voucher || b.tokenValue || "";
    if (st === "SUCCESSFUL") return { code: "000", response_description: "TRANSACTION SUCCESSFUL", content: { transactions: { status: "delivered", transactionId: b.vendReference || "" } }, purchased_code: token, units: b.units || b.tokenUnits || "" };
    if (st === "IN_PROGRESS" || st === "PENDING" || st === "PROCESSING") return { code: "099", response_description: "TRANSACTION PROCESSING", content: { transactions: { status: "pending" } } };
    return fail(b.description || r.message || "Not delivered");
  };

  /** The adapter: the same (method, path, body) the first provider took, answering in its shapes. */
  return async function vt(method, path, body = {}) {
    const url = new URL(path, "http://x"), p = url.pathname;
    if (p === "/service-variations") {
      const svc = serviceOf(url.searchParams.get("serviceID")); if (!svc) return { content: { variations: [] } };
      return { content: { variations: variations(await productsOf(svc)) } };
    }
    if (p === "/merchant-verify") {
      const svc = serviceOf(body.serviceID); if (!svc) return { code: "040", content: { error: "Unknown service." } };
      const prod = await productFor(svc, svc.kind === "electricity" ? body.type : svc.kind === "jamb" ? body.type : "");
      if (!prod) return { code: "040", content: { error: "That product isn't available." } };
      const r = await call("POST", "/api/v1/vas/bills-payment/validate-customer", { productCode: prod.code, customerId: String(body.billersCode) });
      const b = r.body || {};
      if (!r.ok || !(b.customerName || b.name)) return { code: "040", content: { error: r.message || "Not found." } };
      const ref = b.vendInstruction?.validationReference || b.validationReference || "";
      validated.set(`${prod.code}|${body.billersCode}`, { ref, at: Date.now() });
      return { code: "000", content: { Customer_Name: clip(b.customerName || b.name, 80), Address: clip(b.address || b.customerAddress, 120), Current_Bouquet: clip(b.currentBouquet, 80), Renewal_Amount: b.renewalAmount || 0 } };
    }
    if (p === "/pay") {
      const svc = serviceOf(body.serviceID); if (!svc) return fail("Unknown service.");
      const code = svc.kind === "electricity" ? body.variation_code : body.variation_code || "";
      const prod = await productFor(svc, code); if (!prod) return fail("That plan isn't available.");
      const customerId = String(svc.kind === "airtime" || svc.kind === "waec" ? body.phone : body.billersCode || body.phone);
      const v = validated.get(`${prod.code}|${customerId}`);
      const payload = { productCode: prod.code, customerId, vendAmount: num(body.amount) || priceOf(prod), vendReference: String(body.request_id), ...(v?.ref ? { validationReference: v.ref } : {}) };
      let r;
      try { r = await call("POST", "/api/v1/vas/bills-payment/vend", payload); }
      catch (e) { if (e.network) return { code: "099", response_description: "TRANSACTION PROCESSING", content: { transactions: { status: "pending" } } }; throw e; } // unclear: the caller asks again by reference
      return mapVend(r);
    }
    if (p === "/requery") {
      let r; try { r = await call("GET", `/api/v1/vas/bills-payment/requery?reference=${encodeURIComponent(String(body.request_id))}`); } catch (e) { if (e.network) return { code: "099", content: { transactions: { status: "pending" } } }; throw e; }
      return mapVend(r);
    }
    throw new HttpError(500, "That bill call isn't supported by this provider.");
  };
}

/** For the admin "check my keys" button. */
export async function checkMonnify({ keys, fetcher }) {
  const k = keys(), out = { mode: k.mode, base: BASE[k.mode === "live" ? "live" : "sandbox"], lengths: { apiKey: k.apiKey.length, secretKey: k.secretKey.length }, checks: [] };
  const api = monnifyBills({ keys, fetcher });
  for (const [name, svc] of [["Keys accepted and airtime listed", "mtn"], ["Data bundles listed", "mtn-data"], ["Electricity listed", "ikeja-electric"], ["Cable TV listed", "dstv"], ["JAMB listed", "jamb"]]) {
    try { const r = await api("GET", `/service-variations?serviceID=${svc}`); out.checks.push({ name, ok: Array.isArray(r.content.variations) && r.content.variations.length > 0, detail: `${r.content.variations.length} products` }); }
    catch (e) { out.checks.push({ name, ok: false, detail: e.message }); }
  }
  return out;
}
