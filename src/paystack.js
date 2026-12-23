import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { emitEvent } from "./webhooks.js";
import { sendPlanMail } from "./planmail.js";
import { config } from "./config.js";
import { db, now } from "./db.js";
import { HttpError } from "./http.js";
import { getSetting, putSetting } from "./settings.js";
import { billingOn } from "./control.js";
import { getPlans } from "./plans.js";
import { notifyUser } from "./inbox.js";
import { alertAdmins, notifyAdmin, whoFacts } from "./notify/alerts.js";
import { addPass, passPage, takeTokens, ENVS } from "./passes.js";
import { creditWalletTx, LEGACY_SEAT_PRICE_NGN, SEAT_PRICE_NGN } from "./usageWallet.js";
import { cleanPhone } from "./engine/profile.js";
import { researchPlans, grantResearchPlan } from "./researchPlans.js";
import { sendEnvPlanMail } from "./notify/envPlanMail.js";

/*
 * Paystack subscriptions, with no SDK.
 *
 *  1. Upgrade → POST /transaction/initialize with the plan's Paystack plan code (created here on first use, one per
 *     plan, interval and price) → the learner pays on Paystack's checkout page.
 *  2. Paystack sends them back to /billing/return?reference=… → GET /transaction/verify/:reference → the plan is on.
 *  3. Paystack calls the webhook for the first payment, every renewal, cancellations and failed renewals; each one is
 *     checked against the x-paystack-signature header (HMAC-SHA512 of the raw body with the secret key).
 *
 * A payment is recorded once per reference, so the return page and the webhook can both see the same payment safely.
 * A plan runs to `plan_until`; each successful charge moves that date on by the plan's interval (plus two days'
 * grace, so a renewal that arrives late does not drop anyone back to Starter for an hour).
 */

export const paystackReady = () => !!config.paystack.secretKey;
export const paystackMode = () => (/^sk_live_/.test(config.paystack.secretKey) ? "live" : /^sk_test_/.test(config.paystack.secretKey) ? "test" : paystackReady() ? "unknown" : "off");

async function call(method, path, body) {
  if (!paystackReady()) throw new HttpError(503, "Payments are not set up yet.");
  let res, data;
  try {
    res = await fetch(config.paystack.baseUrl + path, {
      method,
      headers: { authorization: `Bearer ${config.paystack.secretKey}`, "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
    data = await res.json().catch(() => null);
  } catch {
    throw new HttpError(502, "Couldn't reach Paystack. Please try again in a moment.");
  }
  if (!res.ok || !data || data.status === false) {
    const msg = data?.message || `HTTP ${res.status}`;
    console.warn("[paystack]", method, path, res.status, msg);
    throw new HttpError(502, `Paystack said: ${msg}`);
  }
  return data.data;
}

/** v2.64 for Simrah Next (bills, transfers, passes), which keeps its own records (src/simrahNext.js). */
export const paystackCall = (method, path, body) => call(method, path, body);

const INTERVALS = { month: { paystack: "monthly", days: 30, word: "monthly" }, year: { paystack: "annually", days: 365, word: "yearly" } };
const priceFor = (plan, interval) => (interval === "year" ? plan.yearly : plan.price);

/**
 * The Paystack plan code for a plan, interval and price; created on Paystack the first time it is needed.
 * One at a time, and merged into what is stored after the call, so two checkouts at once can never lose a code
 * (renewals are matched to our plans by these codes).
 */
let planLock = Promise.resolve();
export function planCode(plan, interval) {
  const run = planLock.then(() => makePlanCode(plan, interval));
  planLock = run.catch(() => {});
  return run;
}
async function makePlanCode(plan, interval) {
  const amount = priceFor(plan, interval);
  const key = `${plan.id}:${interval}:${amount}`;
  const known = (getSetting("paystackPlans", {}) || {})[key];
  if (known) return known;
  const made = await call("POST", "/plan", {
    name: `${config.appName} ${plan.name} (${INTERVALS[interval].word})`,
    interval: INTERVALS[interval].paystack,
    amount: amount * 100, // kobo
    currency: "NGN",
    description: `${config.appName} — ${plan.name} plan, billed ${INTERVALS[interval].word}.`,
  });
  const codes = getSetting("paystackPlans", {}) || {};
  if (!codes[key]) codes[key] = made.plan_code;
  putSetting("paystackPlans", codes);
  return codes[key];
}
/** Which of our plans a Paystack plan code belongs to. */
function planFromCode(code) {
  if (!code) return null;
  const hit = Object.entries(getSetting("paystackPlans", {}) || {}).find(([, c]) => c === code);
  if (!hit) return null;
  const [planId, interval] = hit[0].split(":");
  return { planId, interval };
}

/** Starts a payment for a plan. Returns the Paystack checkout address to send the learner to. */
export async function startCheckout(user, planId, interval, origin) {
  if (!billingOn()) throw new HttpError(409, "Everything is free during the pilot, so there's nothing to pay yet.");
  if (!paystackReady()) throw new HttpError(503, "Online payment isn't set up yet. Please contact us to upgrade.");
  if (!INTERVALS[interval]) throw new HttpError(400, "Choose monthly or yearly.");
  const plan = getPlans()[planId];
  if (!plan || plan.contact || !plan.price || !plan.visible) throw new HttpError(400, "Choose a plan to upgrade to.");
  const code = await planCode(plan, interval);
  const reference = `lws_${Date.now().toString(36)}_${randomUUID().slice(0, 8)}`;
  const amount = priceFor(plan, interval);
  const out = await call("POST", "/transaction/initialize", {
    email: user.email,
    amount: amount * 100,
    plan: code,
    reference,
    callback_url: `${config.origin || origin}/billing/return`,
    metadata: { userId: user.id, planId, interval, custom_fields: [{ display_name: "Plan", variable_name: "plan", value: `${plan.name} (${INTERVALS[interval].word})` }] },
  });
  db.run("INSERT INTO payments (reference, user_id, email, plan, interval, amount, currency, status, kind, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)", reference, user.id, user.email, planId, interval, amount, "NGN", "pending", "checkout", now());
  return { url: out.authorization_url, reference };
}

/** v2.30 a research plan, prepaid for a month or a year (no recurring charge). */
export async function startResearchCheckout(user, planId, interval, origin) {
  if (!paystackReady()) throw new HttpError(503, "Online payment isn't set up yet. Contact Simrah support and an administrator can activate your plan.");
  if (!INTERVALS[interval]) throw new HttpError(400, "Choose monthly or yearly.");
  const plan = researchPlans()[planId];
  if (!plan || !plan.visible) throw new HttpError(400, "Choose a research plan.");
  const amount = interval === "year" ? plan.yearly : plan.price;
  const reference = `lws_res_${Date.now().toString(36)}_${randomUUID().slice(0, 8)}`;
  const out = await call("POST", "/transaction/initialize", {
    email: user.email, amount: amount * 100, reference,
    callback_url: `${config.origin || origin}/research/plans`,
    metadata: { userId: user.id, kind: "research-plan", planId, interval, custom_fields: [{ display_name: "Research plan", variable_name: "research_plan", value: `${plan.name} (${INTERVALS[interval].word})` }] },
  });
  db.run("INSERT INTO payments (reference,user_id,email,plan,interval,amount,currency,status,kind,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)", reference, user.id, user.email, planId, interval, amount, "NGN", "pending", "research-plan", now());
  return { url: out.authorization_url, reference };
}
/** Applies a verified research-plan payment once (by reference). */
function applyResearchCharge(reference, paidAmount, paidAt) {
  const rec = db.get("SELECT * FROM payments WHERE reference=?", reference);
  if (!rec || rec.kind !== "research-plan" || !INTERVALS[rec.interval]) return null;
  if (Math.round(paidAmount) < Math.round(rec.amount)) return null;
  const sub = grantResearchPlan(rec.user_id, rec.plan, { days: INTERVALS[rec.interval].days, interval: rec.interval, source: "payment", reference });
  if (rec.status !== "success") db.run("UPDATE payments SET status='success', paid_at=? WHERE reference=?", paidAt || now(), reference);
  if (!sub.duplicate) {
    sendEnvPlanMail({ userId: rec.user_id, env: "research", planId: rec.plan, until: sub.ends_at, by: "payment", amount: rec.amount });
    const who = db.get("SELECT id, name, email, role, profile FROM users WHERE id=?", rec.user_id);
    notifyAdmin("subscription", { title: `Research plan: ₦${Math.round(rec.amount).toLocaleString("en-NG")} from ${who?.name || "a researcher"}`, lines: ["A Simrah Research plan was paid through Paystack."], facts: [...whoFacts(who), ["Plan", researchPlans()[rec.plan]?.name || rec.plan], ["Billing", rec.interval === "year" ? "Yearly" : "Monthly"], ["Active until", sub.ends_at.slice(0, 10)], ["Reference", reference]], href: "/admin/learners" });
  }
  return { applied: !sub.duplicate, plan: rec.plan, until: sub.ends_at };
}
export async function verifyResearchPayment(user, reference) {
  if (!/^[A-Za-z0-9_.=-]{6,100}$/.test(String(reference || ""))) throw new HttpError(400, "That payment reference doesn't look right.");
  const mine = db.get("SELECT * FROM payments WHERE reference=?", reference);
  if (!mine || mine.user_id !== user.id || mine.kind !== "research-plan") throw new HttpError(404, "We couldn't find that payment on your account.");
  if (mine.status === "success") return { status: "success", plan: mine.plan };
  const t = await call("GET", `/transaction/verify/${encodeURIComponent(reference)}`);
  if (t.status !== "success") {
    if (["failed", "abandoned", "reversed"].includes(t.status)) db.run("UPDATE payments SET status=? WHERE reference=?", t.status, reference);
    return { status: t.status || "pending" };
  }
  const r = applyResearchCharge(reference, Math.round((t.amount || 0) / 100), t.paid_at || t.paidAt);
  if (!r) throw new HttpError(409, "The confirmed amount doesn't match this plan. Contact Simrah support.");
  return { status: "success", plan: r.plan, until: r.until };
}

/** v2.97 an AI pass (src/passes.js). What was bought is written with the payment, so a later price change can't alter it. */
export async function startPassCheckout(user, x, origin) {
  if (!paystackReady()) throw new HttpError(503, "Online payment isn't set up yet. Contact Simrah support and we'll add your pass.");
  if (!user.email) throw new HttpError(400, "Add an email address to your account first (Paystack sends the receipt there).");
  const reference = `lws_pass_${Date.now().toString(36)}_${randomUUID().slice(0, 8)}`;
  const out = await call("POST", "/transaction/initialize", { email: user.email, amount: x.price * 100, reference, callback_url: `${config.origin || origin}${passPage(x.env)}`,
    metadata: { userId: user.id, kind: "ai-pass", env: x.env, pack: x.id, custom_fields: [{ display_name: "Simrah pass", variable_name: "simrah_pass", value: `${ENVS[x.env].name}, ${x.name}: ${x.tokens.toLocaleString("en-NG")} tokens for ${x.days} days` }] } });
  db.run("INSERT INTO payments (reference,user_id,email,plan,interval,amount,currency,status,kind,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)", reference, user.id, user.email, `pass:${x.env}:${x.id}`, `tokens:${x.tokens}:${x.days}`, x.price, "NGN", "pending", "ai-pass", now());
  return { url: out.authorization_url, reference };
}
/** Puts a paid pass on the account, once however many times the payment is reported. */
function applyPass(reference, paidAmount, currency, paidAt) {
  const rec = db.get("SELECT * FROM payments WHERE reference=? AND kind='ai-pass'", reference);
  if (!rec || Math.round(paidAmount) < Math.round(rec.amount) || (currency && currency !== "NGN")) return null;
  const [, env, packId] = rec.plan.split(":"), [, tokens, days] = rec.interval.split(":").map(Number);
  const r = db.tx(() => {
    const added = addPass(rec.user_id, env, { tokens, days, naira: rec.amount, ref: `pay:${reference}`, title: `${ENVS[env].name} pass (${packId})` });
    if (rec.status !== "success") db.run("UPDATE payments SET status='success', paid_at=? WHERE reference=?", paidAt || now(), reference);
    return added;
  });
  const p = db.get("SELECT tokens, expires_at FROM ai_passes WHERE user_id=? AND env=?", rec.user_id, env);
  if (r) {
    const who = db.get("SELECT id, name, email, role, profile FROM users WHERE id=?", rec.user_id), amount = `₦${Math.round(rec.amount).toLocaleString("en-NG")}`;
    notifyUser(rec.user_id, { kind: "billing", title: `Your ${ENVS[env].name} pass is on`, body: `${tokens.toLocaleString("en-NG")} tokens added${r.carried ? `, and ${r.carried.toLocaleString("en-NG")} carried over` : ""}. They last until ${until10(r.until)}.`, url: passPage(env) }).catch(() => {});
    notifyAdmin("subscription", { title: `${ENVS[env].name} pass: ${amount} from ${who?.name || "someone"}`, lines: [`${tokens.toLocaleString("en-NG")} AI tokens for ${days} days, paid through Paystack.`], facts: whoFacts(who), href: "/admin/plans" });
  }
  return { applied: !!r, status: "success", kind: "pass", env, added: tokens, carried: r?.carried || 0, tokens: p?.tokens || 0, until: p?.expires_at };
}

/** Learners top up Simrah AI credits in Naira. */
export async function startUsageTopup(user, amountNgn, origin) {
  if (!billingOn()) throw new HttpError(409, "Everything is free during the pilot, so there is nothing to top up yet.");
  if (!paystackReady()) throw new HttpError(503, "Online payments are not set up yet.");
  const amount = Number(amountNgn);
  if (![500, 1000, 2000, 5000, 10000].includes(amount)) throw new HttpError(400, "Choose a credit top-up of ₦500, ₦1,000, ₦2,000, ₦5,000 or ₦10,000.");
  const reference = `lws_credit_${Date.now().toString(36)}_${randomUUID().slice(0, 8)}`;
  const out = await call("POST", "/transaction/initialize", {
    email: user.email, amount: amount * 100, reference,
    callback_url: `${config.origin || origin}/billing/return`,
    metadata: { userId: user.id, kind: "quota-topup", amountNgn: amount,
      custom_fields: [{ display_name: "Simrah AI credit", variable_name: "quota_credit", value: `₦${amount.toLocaleString("en-NG")}` }] },
  });
  db.run("INSERT INTO payments (reference,user_id,email,plan,interval,amount,currency,status,kind,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
    reference, user.id, user.email, "credits", "wallet", amount, "NGN", "pending", "quota-topup", now());
  return { url: out.authorization_url, reference };
}

/** Organization capability links can buy prepaid student seats without an individual Simrah login. */
export async function startProgramSeatCheckout(program, email, seats, origin) {
  if (!billingOn()) throw new HttpError(409, "Organization seat payments are not enabled during the free pilot.");
  if (!paystackReady()) throw new HttpError(503, "Online payments are not set up yet.");
  const count = Number(seats);
  const contact = String(email || "").trim().toLowerCase();
  if (!Number.isInteger(count) || count < 1 || count > 500) throw new HttpError(400, "Choose between 1 and 500 learner seats.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) || contact.length > 180) throw new HttpError(400, "Enter the organization's billing email.");
  const amount = count * SEAT_PRICE_NGN;
  const reference = `lws_seats_${Date.now().toString(36)}_${randomUUID().slice(0, 8)}`;
  const out = await call("POST", "/transaction/initialize", {
    email: contact, amount: amount * 100, reference,
    callback_url: `${config.origin || origin}/o/${encodeURIComponent(program.code)}?reference=${encodeURIComponent(reference)}#${program.manage_token}`,
    metadata: { kind: "training-seats", programId: program.id, seats: count, organization: program.organization,
      custom_fields: [{ display_name: "Programme", variable_name: "programme", value: program.name }, { display_name: "Learner seats", variable_name: "learner_seats", value: String(count) }] },
  });
  db.run("INSERT INTO payments (reference,user_id,email,plan,interval,amount,currency,status,kind,created_at) VALUES (?,NULL,?,?,?,?,?,?,?,?)",
    reference, contact, program.id, `seats:${count}`, amount, "NGN", "pending", "training-seats", now());
  return { url: out.authorization_url, reference };
}

/** A learner may buy the same one-off full-programme seat directly while signing up. */
export async function startOrganizationSignupCheckout(program, input, origin) {
  if (!billingOn()) throw new HttpError(409, "Online programme payments are not enabled during the free pilot.");
  if (!paystackReady()) throw new HttpError(503, "Online payments are not set up yet. Ask your organization for a sign-up code or prepaid seat.");
  const name = String(input.name || "").trim().slice(0, 80);
  const email = String(input.email || "").trim().toLowerCase();
  const username = String(input.username || "").trim().toLowerCase();
  const phone = cleanPhone(input.phone);
  if (name.length < 2) throw new HttpError(400, "Enter your full name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) throw new HttpError(400, "Enter a valid email address.");
  if (!/^[a-z0-9_.-]{3,32}$/.test(username)) throw new HttpError(400, "Choose a username with 3–32 letters, numbers, dots, dashes or underscores.");
  if (!phone) throw new HttpError(400, "Enter a valid phone number with its country code.");
  if (db.get("SELECT 1 FROM users WHERE email=?", email)) throw new HttpError(409, "That email already has a Simrah account. Sign in or ask the organization for a sign-up code.");
  if (db.get("SELECT 1 FROM training_program_enrollments WHERE program_id=? AND lower(username)=?", program.id, username))
    throw new HttpError(409, "That username is already in use by a learner in this organization.");
  const reference = `lws_org_signup_${Date.now().toString(36)}_${randomUUID().slice(0, 10)}`;
  const amount = SEAT_PRICE_NGN;
  const out = await call("POST", "/transaction/initialize", {
    email, amount: amount * 100, reference,
    callback_url: `${config.origin || origin}/join?org=${encodeURIComponent(program.code)}&reference=${encodeURIComponent(reference)}`,
    metadata: { kind: "organization-signup", programId: program.id, organization: program.organization, programme: program.name,
      custom_fields: [{ display_name: "Organization programme", variable_name: "programme", value: program.name },
        { display_name: "Learner", variable_name: "learner", value: name }, { display_name: "Full programme seat", variable_name: "seat_type", value: `₦${amount} one-off` }] },
  });
  db.tx(() => {
    db.run("INSERT INTO payments (reference,user_id,email,plan,interval,amount,currency,status,kind,created_at) VALUES (?,NULL,?,?,?,?,?,?,?,?)",
      reference, email, program.id, "programme", amount, "NGN", "pending", "organization-signup", now());
    db.run("INSERT INTO organization_signup_orders (reference,program_id,name,email,username,phone,status,created_at) VALUES (?,?,?,?,?,?,'pending',?)",
      reference, program.id, name, email, username, phone, now());
  });
  return { url: out.authorization_url, reference };
}

function applyOrganizationSignup(reference, programId, amount, paidAt) {
  const payment = db.get("SELECT * FROM payments WHERE reference=? AND kind='organization-signup'", reference);
  const order = db.get("SELECT * FROM organization_signup_orders WHERE reference=? AND program_id=?", reference, programId);
  const program = db.get("SELECT id FROM training_programs WHERE id=? AND status='published'", programId);
  if (!payment || !order || !program || payment.plan !== program.id || payment.interval !== "programme"
    || Number(payment.amount) !== Number(amount) || ![LEGACY_SEAT_PRICE_NGN, SEAT_PRICE_NGN].includes(Number(amount))) return null;
  return db.tx(() => {
    if (payment.status !== "success") {
      db.run("UPDATE payments SET status='success',paid_at=?,amount=? WHERE reference=?", paidAt || now(), amount, reference);
      db.run("UPDATE organization_signup_orders SET status='paid' WHERE reference=? AND status='pending'", reference);
    }
    return { applied: true, reference, programId: program.id, email: order.email, username: order.username };
  });
}

/** Verify a direct organization sign-up payment before the learner sets a password and creates the account. */
export async function verifyOrganizationSignup(reference) {
  const ref = String(reference || "");
  if (!/^[A-Za-z0-9_.=-]{6,100}$/.test(ref)) throw new HttpError(400, "That payment reference doesn't look right.");
  const payment = db.get("SELECT * FROM payments WHERE reference=? AND kind='organization-signup'", ref);
  const order = db.get("SELECT o.*,p.code,p.name AS programme_name,p.organization FROM organization_signup_orders o JOIN training_programs p ON p.id=o.program_id WHERE o.reference=?", ref);
  if (!payment || !order) throw new HttpError(404, "We couldn't find that organization sign-up payment.");
  if (payment.status === "success" && order.status !== "pending") return { status: order.status === "completed" ? "completed" : "success", organizationId: order.code, organization: order.organization, email: order.email, name: order.name, username: order.username, phone: order.phone };
  const t = await call("GET", `/transaction/verify/${encodeURIComponent(ref)}`);
  if (t.status !== "success") {
    if (["failed", "abandoned", "reversed"].includes(t.status)) db.run("UPDATE payments SET status=? WHERE reference=?", t.status, ref);
    return { status: t.status || "pending" };
  }
  if (String(t.currency || "").toUpperCase() !== "NGN") throw new HttpError(409, "This transaction was not paid in Naira. Contact support before trying again.");
  const amount = Math.round((t.amount || 0) / 100);
  const applied = applyOrganizationSignup(ref, order.program_id, amount, t.paid_at || t.paidAt);
  if (!applied) throw new HttpError(409, "The confirmed payment doesn't match the recorded full-programme seat price. Contact support before retrying.");
  return { status: "success", organizationId: order.code, organization: order.organization, email: order.email, name: order.name, username: order.username, phone: order.phone };
}

function applyWalletTopup(reference, userId, email, amount, paidAt) {
  const payment = db.get("SELECT * FROM payments WHERE reference=? AND kind='quota-topup'", reference);
  const user = userId && db.get("SELECT id,email,name FROM users WHERE id=?", userId);
  if (!payment || !user || payment.user_id !== user.id || Number(payment.amount) !== Number(amount)) return null;
  return db.tx(() => {
    if (payment.status !== "success") {
      creditWalletTx(user.id, Number(amount) * 100, { reference: `payment:${reference}`, kind: "topup" });
      db.run("UPDATE payments SET status='success',paid_at=?,amount=? WHERE reference=?", paidAt || now(), amount, reference);
    }
    return { applied: true, balance: db.get("SELECT balance_kobo FROM usage_wallets WHERE user_id=?", user.id)?.balance_kobo || 0 };
  });
}

function applyProgramSeats(reference, programId, seats, amount, paidAt) {
  const payment = db.get("SELECT * FROM payments WHERE reference=? AND kind='training-seats'", reference);
  const program = db.get("SELECT id,code,organization FROM training_programs WHERE id=?", programId);
  const count = Number(seats);
  if (!payment || !program || payment.plan !== program.id || payment.interval !== `seats:${count}`
    || !Number.isInteger(count) || Number(payment.amount) !== Number(amount)
    || ![LEGACY_SEAT_PRICE_NGN, SEAT_PRICE_NGN].includes(Number(amount) / count)) return null;
  return db.tx(() => {
    if (payment.status !== "success") {
      db.run("UPDATE training_programs SET seat_credits=seat_credits+?,updated_at=? WHERE id=?", count, now(), program.id);
      db.run("UPDATE payments SET status='success',paid_at=?,amount=? WHERE reference=?", paidAt || now(), amount, reference);
    }
    return { applied: true, seats: count, programId: program.id, available: db.get("SELECT seat_credits FROM training_programs WHERE id=?", program.id).seat_credits };
  });
}

export async function verifyOrganizationSeats(program, reference) {
  const payment = db.get("SELECT * FROM payments WHERE reference=? AND kind='training-seats' AND plan=?", reference, program.id);
  if (!payment) throw new HttpError(404, "We couldn't find that seat purchase for this organization.");
  if (payment.status === "success") return { status: "success", seats: Number(payment.interval.split(":")[1]) };
  const t = await call("GET", `/transaction/verify/${encodeURIComponent(reference)}`);
  if (t.status !== "success") {
    if (["failed", "abandoned", "reversed"].includes(t.status)) db.run("UPDATE payments SET status=? WHERE reference=?", t.status, reference);
    return { status: t.status || "pending" };
  }
  const amount = Math.round((t.amount || 0) / 100);
  const r = applyProgramSeats(reference, program.id, Number(payment.interval.split(":")[1]), amount, t.paid_at || t.paidAt);
  if (!r) throw new HttpError(409, "The confirmed payment doesn't match this seat purchase. Contact Simrah support before retrying.");
  return { status: "success", seats: r.seats, available: r.available };
}

/**
 * Records a successful charge and moves the learner's plan on. Safe to call twice for the same reference.
 * Returns { applied, plan, until } or null when it could not be matched to a learner and a plan.
 */
function applyCharge({ reference, userId, email, planId, interval, amount, paidAt, kind }) {
  const plans = getPlans();
  if (!plans[planId] || !INTERVALS[interval]) return null;
  const user = (userId && db.get("SELECT id, name, email, plan, plan_until FROM users WHERE id=?", userId)) || (email && db.get("SELECT id, name, email, plan, plan_until FROM users WHERE email=?", String(email).toLowerCase()));
  if (!user) return null;
  const r = db.tx(() => {
    const seen = db.get("SELECT status FROM payments WHERE reference=?", reference);
    if (seen?.status === "success") {
      const u = db.get("SELECT plan, plan_until FROM users WHERE id=?", user.id);
      return { applied: false, plan: u.plan, until: u.plan_until };
    }
    const active = user.plan && user.plan !== "free" && user.plan_until && user.plan_until > now();
    // A renewal of a plan the learner has since left (the old subscription charged before it was cancelled) must not
    // take them back to it: record it for the administrator to refund, and leave their plan alone.
    if (kind === "renewal" && active && user.plan !== planId) {
      db.run("INSERT OR IGNORE INTO payments (reference, user_id, email, plan, interval, amount, currency, status, kind, paid_at, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)", reference, user.id, email || null, planId, interval, amount, "NGN", "success", "old-plan", paidAt || now(), now());
      console.warn(`[paystack] ${user.email} was charged for ${planId} but is on ${user.plan}: check for a subscription to cancel and refund (${reference}).`);
      return { applied: false, plan: user.plan, until: user.plan_until, mismatch: true };
    }
    // A renewal of the same plan runs on from where the last period ends (without the grace days, so they never add
    // up); a new or changed plan starts today. Two days' grace covers a renewal that arrives a little late.
    const GRACE = 2 * 86_400_000;
    const base = active && user.plan === planId ? Math.max(Date.now(), Date.parse(user.plan_until) - GRACE) : Date.now();
    const until = new Date(base + INTERVALS[interval].days * 86_400_000 + GRACE).toISOString();
    db.run("UPDATE users SET plan=?, plan_until=? WHERE id=?", planId, until, user.id);
    if (seen) db.run("UPDATE payments SET status='success', amount=?, paid_at=?, user_id=? WHERE reference=?", amount, paidAt || now(), user.id, reference);
    else db.run("INSERT INTO payments (reference, user_id, email, plan, interval, amount, currency, status, kind, paid_at, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)", reference, user.id, email || null, planId, interval, amount, "NGN", "success", kind, paidAt || now(), now());
    return { applied: true, userId: user.id, plan: planId, until, renewal: kind === "renewal" };
  });
  if (r?.applied && !r.mismatch) emitEvent("learner.payment", { id: user.id, name: user.name, email: user.email, plan: planId, interval, amount: Math.round(amount), renewal: kind === "renewal", until: r.until, reference }); // v1.34 webhooks
  if (r?.applied || r?.mismatch) {
    const name = plans[planId]?.name || planId;
    alertAdmins("payment", r.mismatch
      ? { title: `Payment on an old plan: ${user.name}`, lines: [`${user.name} (${user.email}) was charged ₦${Math.round(amount).toLocaleString("en-NG")} for ${name}, a plan they have since left.`, "Their plan was not changed. Check Paystack for an old subscription to cancel, and refund this payment."], href: "/admin/settings" }
      : { title: `₦${Math.round(amount).toLocaleString("en-NG")} from ${user.name}`, lines: [`${user.name} (${user.email}) paid ₦${Math.round(amount).toLocaleString("en-NG")} for ${name} (${interval === "year" ? "yearly" : "monthly"}${kind === "renewal" ? ", a renewal" : ""}).`, `Their plan now runs to ${until10(r.until)}.`], href: "/admin" });
  }
  return r;
}
const until10 = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

/** The learner came back from checkout: ask Paystack whether the payment went through. */
export async function verifyReturn(user, reference) {
  if (!/^[A-Za-z0-9_.=-]{6,100}$/.test(String(reference || ""))) throw new HttpError(400, "That payment reference doesn't look right.");
  const mine = db.get("SELECT * FROM payments WHERE reference=?", reference);
  if (!mine || mine.user_id !== user.id) throw new HttpError(404, "We couldn't find that payment on your account.");
  if (mine.kind === "ai-pass" && mine.status === "success") return applyPass(reference, mine.amount, "NGN");
  if (mine.kind === "quota-topup" && mine.status === "success")
    return { status: "success", amount: mine.amount, wallet: db.get("SELECT balance_kobo FROM usage_wallets WHERE user_id=?", user.id)?.balance_kobo || 0 };
  if (mine.status === "success") return { status: "success", plan: mine.plan, until: db.get("SELECT plan_until FROM users WHERE id=?", user.id).plan_until };
  const t = await call("GET", `/transaction/verify/${encodeURIComponent(reference)}`);
  if (t.status !== "success") {
    if (["failed", "abandoned", "reversed"].includes(t.status)) db.run("UPDATE payments SET status=? WHERE reference=?", t.status, reference);
    return { status: t.status || "pending" };
  }
  if (mine.kind === "ai-pass") {
    const r = applyPass(reference, Math.round((t.amount || 0) / 100), t.currency, t.paid_at || t.paidAt);
    if (!r) throw new HttpError(409, "The confirmed amount doesn't match this pass. Contact Simrah support before paying again.");
    return r;
  }
  if (mine.kind === "quota-topup") {
    const amount = Math.round((t.amount || 0) / 100);
    const r = applyWalletTopup(reference, user.id, user.email, amount, t.paid_at || t.paidAt);
    if (!r) throw new HttpError(409, "The confirmed amount doesn't match this credit top-up. Contact Simrah support before retrying.");
    return { status: "success", amount, wallet: r.balance };
  }
  const r = applyCharge({ reference, userId: user.id, email: user.email, planId: mine.plan, interval: mine.interval, amount: Math.round((t.amount || 0) / 100), paidAt: t.paid_at || t.paidAt, kind: "checkout" });
  if (r?.applied) welcome(user.id, r).catch(() => {});
  return { status: "success", plan: r?.plan || mine.plan, until: r?.until || null };
}

async function welcome(userId, r) {
  const plan = getPlans()[r.plan];
  sendPlanMail(userId, r.plan, { until: r.until, renewal: r.renewal, by: "payment" }); // v1.17: and by email
  await notifyUser(userId, { kind: "billing", title: r.renewal ? `${plan.name} renewed` : `Welcome to ${plan.name} 🎉`, body: r.renewal ? `Thank you! Your plan now runs to ${r.until.slice(0, 10)}.` : `Your new allowance is ready: ${plan.allow.courses} course uploads and ${plan.allow.solves} Quick Solve questions a month.`, url: "/plans" }, { email: false }); // planmail.js sends the full one
}

/** Checks a webhook's signature: HMAC-SHA512 of the exact bytes received, with the secret key. */
export function signatureValid(raw, signature) {
  if (!paystackReady() || typeof signature !== "string" || !/^[a-f0-9]{128}$/i.test(signature)) return false;
  const want = createHmac("sha512", config.paystack.secretKey).update(raw).digest();
  const got = Buffer.from(signature, "hex");
  return got.length === want.length && timingSafeEqual(got, want);
}

const userByCustomer = (c) => (c?.customer_code && db.get("SELECT * FROM users WHERE paystack_customer=?", c.customer_code)) || (c?.email && db.get("SELECT * FROM users WHERE email=?", String(c.email).toLowerCase())) || null;

/** Handles one webhook event (already checked). Never throws for an event it does not need. */
export async function handleEvent(event) {
  const d = event?.data || {};
  switch (event?.event) {
    case "charge.success": {
      if (/^swt_/.test(String(d.reference || ""))) { const { settleTopup } = await import("./wallet.js"); return settleTopup(d.reference).catch((e) => ({ ignored: e.message })); } // v2.81 wallet top-ups
      if (/^snx_/.test(String(d.reference || ""))) { const { settle } = await import("./simrahNext.js"); return settle(d.reference).catch((e) => ({ ignored: e.message })); } // v2.64 Simrah Next
      const meta = typeof d.metadata === "object" && d.metadata ? d.metadata : {};
      const recorded = db.get("SELECT * FROM payments WHERE reference=?", d.reference);
      const paidAmount = Math.round((d.amount || 0) / 100);
      if (recorded?.kind === "research-plan")
        return applyResearchCharge(d.reference, paidAmount, d.paid_at || d.paidAt) || { ignored: "research plan amount did not match" };
      if (recorded?.kind === "ai-pass")
        return applyPass(d.reference, paidAmount, d.currency, d.paid_at || d.paidAt) || { ignored: "pass amount did not match" };
      if (recorded?.kind === "quota-topup")
        return applyWalletTopup(d.reference, recorded.user_id, recorded.email, paidAmount, d.paid_at || d.paidAt) || { ignored: "credit amount did not match" };
      if (recorded?.kind === "training-seats")
        return applyProgramSeats(d.reference, recorded.plan, Number(recorded.interval.split(":")[1]), paidAmount, d.paid_at || d.paidAt) || { ignored: "seat payment did not match" };
      if (recorded?.kind === "organization-signup")
        return applyOrganizationSignup(d.reference, recorded.plan, paidAmount, d.paid_at || d.paidAt) || { ignored: "organization sign-up payment did not match" };
      const fromCode = planFromCode(d.plan?.plan_code || (typeof d.plan === "string" ? d.plan : null));
      const owner = meta.userId ? db.get("SELECT id FROM users WHERE id=?", meta.userId) : userByCustomer(d.customer);
      // A renewal whose plan code we don't recognise (it carries no metadata): it belongs to the learner's own plan.
      const last = !fromCode && !meta.planId && owner && (d.plan?.plan_code || d.plan) ? db.get("SELECT plan, interval FROM payments WHERE user_id=? AND status='success' AND plan IS NOT NULL ORDER BY paid_at DESC LIMIT 1", owner.id) : null;
      const planId = meta.planId || fromCode?.planId || last?.plan;
      const interval = meta.interval || fromCode?.interval || last?.interval;
      if (!planId) return { ignored: "not a plan payment" };
      const known = db.get("SELECT reference FROM payments WHERE reference=?", d.reference);
      const r = applyCharge({ reference: d.reference, userId: owner?.id, email: d.customer?.email, planId, interval, amount: Math.round((d.amount || 0) / 100), paidAt: d.paid_at || d.paidAt, kind: known ? "checkout" : "renewal" });
      if (owner && d.customer?.customer_code) db.run("UPDATE users SET paystack_customer=? WHERE id=?", d.customer.customer_code, owner.id);
      if (r?.applied) welcome(r.userId, r).catch(() => {});
      return r || { ignored: "no matching learner" };
    }
    case "refund.processed": { // v2.97 money sent back: the tokens it bought go back too
      const ref = d.transaction_reference || d.transaction?.reference, rec = ref && db.get("SELECT * FROM payments WHERE reference=? AND kind='ai-pass'", ref);
      if (!rec) return { ignored: "not a pass" };
      const share = Math.min(1, Math.round((Number(d.amount) || rec.amount * 100) / 100) / rec.amount), env = rec.plan.split(":")[1];
      const r = takeTokens(rec.user_id, env, Math.round(Number(rec.interval.split(":")[1]) * share), { ref: `refund:${ref}`, title: "Payment refunded" });
      if (r && share === 1) db.run("UPDATE payments SET status='refunded' WHERE reference=?", ref);
      return r ? { refunded: true } : { ignored: "already refunded" };
    }
    case "subscription.create": {
      const u = userByCustomer(d.customer);
      if (!u) return { ignored: "no matching learner" };
      // Changing plan starts a new subscription; the old one is cancelled so nobody is charged twice.
      if (u.paystack_sub && u.paystack_sub !== d.subscription_code && u.paystack_email_token) {
        await call("POST", "/subscription/disable", { code: u.paystack_sub, token: u.paystack_email_token }).catch((e) => console.warn("[paystack] could not cancel the old subscription", e.message));
      }
      db.run("UPDATE users SET paystack_sub=?, paystack_email_token=?, paystack_customer=COALESCE(?, paystack_customer), paystack_sub_status='active' WHERE id=?", d.subscription_code, d.email_token || null, d.customer?.customer_code || null, u.id);
      // v2.22 a new subscription, or a change of plan (an upgrade or downgrade).
      { const who = db.get("SELECT id, name, email, role, profile, plan FROM users WHERE id=?", u.id); notifyAdmin("subscription", { title: `${u.paystack_sub ? "Plan changed" : "New subscription"}: ${who?.name || "a learner"}`, lines: [u.paystack_sub ? "They moved to a different plan. The previous subscription was cancelled so they aren't charged twice." : "A recurring subscription has started."], facts: [...whoFacts(who), ["Paystack plan", d.plan?.name || d.plan?.plan_code || ""], ["Amount", d.amount ? `₦${Math.round(d.amount / 100).toLocaleString("en-NG")}` : ""], ["Next payment", d.next_payment_date || ""]], href: "/admin" }); }
      return { ok: true };
    }
    case "subscription.not_renew":
    case "subscription.disable": {
      // An old subscription (replaced when the learner changed plan) ending is expected: it says nothing about the current one.
      const u = d.subscription_code ? db.get("SELECT id, plan_until FROM users WHERE paystack_sub=?", d.subscription_code) : userByCustomer(d.customer);
      if (!u) return { ignored: "not the learner's current subscription" };
      db.run("UPDATE users SET paystack_sub_status=? WHERE id=?", event.event === "subscription.disable" ? "cancelled" : "non-renewing", u.id);
      { const who = db.get("SELECT id, name, email, role, profile, plan FROM users WHERE id=?", u.id); notifyAdmin("subscription", { title: `${event.event === "subscription.disable" ? "Subscription cancelled" : "Subscription won't renew"}: ${who?.name || "a learner"}`, lines: [event.event === "subscription.disable" ? "The subscription was cancelled. Their plan stays until the paid period ends." : "They turned off renewal. Their plan stays until the paid period ends."], facts: [...whoFacts(who), ["Plan ends", u.plan_until || ""]], href: "/admin" }); }
      return { ok: true };
    }
    case "invoice.payment_failed": {
      const u = d.subscription?.subscription_code ? db.get("SELECT id FROM users WHERE paystack_sub=?", d.subscription.subscription_code) : userByCustomer(d.customer);
      if (!u) return { ignored: "not the learner's current subscription" };
      db.run("UPDATE users SET paystack_sub_status='attention' WHERE id=?", u.id);
      const who = db.get("SELECT name, email FROM users WHERE id=?", u.id);
      alertAdmins("payment", { title: `A renewal failed: ${who.name}`, lines: [`Paystack couldn't charge ${who.name} (${who.email}) for their plan renewal.`, "They have been asked to update their card under Plans → Manage payment."], href: "/admin" });
      notifyUser(u.id, { kind: "billing", title: "Your plan couldn't renew", body: "Paystack couldn't charge your card. Open Plans → Manage payment to update it, so you keep your allowance.", url: "/plans" }).catch(() => {});
      return { ok: true };
    }
    default:
      return { ignored: event?.event || "unknown" };
  }
}

/** A link to Paystack's own page where the learner can change their card or cancel. */
export async function manageLink(user) {
  const row = db.get("SELECT paystack_sub FROM users WHERE id=?", user.id);
  if (!row?.paystack_sub) throw new HttpError(404, "You don't have a subscription to manage.");
  const d = await call("GET", `/subscription/${encodeURIComponent(row.paystack_sub)}/manage/link`);
  return { url: d.link };
}

/** Administration: is Paystack reachable with this key, and what has been paid. */
export async function checkConnection() {
  await call("GET", "/plan?perPage=1");
  return { ok: true, mode: paystackMode() };
}
export function paymentsSummary() {
  const since = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString();
  return {
    mode: paystackMode(),
    month: db.get("SELECT COUNT(*) AS n, COALESCE(SUM(amount),0) AS total FROM payments WHERE status='success' AND paid_at>=?", since),
    subscribers: db.get("SELECT COUNT(*) AS n FROM users WHERE plan IS NOT NULL AND plan<>'free' AND plan_until>?", now()).n,
    recent: db.all("SELECT p.reference, p.plan, p.interval, p.amount, p.status, p.kind, p.paid_at, p.created_at, u.name, u.email FROM payments p LEFT JOIN users u ON u.id=p.user_id ORDER BY p.created_at DESC LIMIT 15"),
  };
}

/** Stops a learner's Paystack subscription (an account being deleted). Best effort: returns false if it could not. */
export async function cancelSubscription(userId) {
  const u = db.get("SELECT paystack_sub, paystack_email_token FROM users WHERE id=?", userId);
  if (!u?.paystack_sub || !paystackReady()) return true;
  try {
    await call("POST", "/subscription/disable", { code: u.paystack_sub, token: u.paystack_email_token });
    return true;
  } catch (e) {
    console.warn("[paystack] could not cancel subscription", u.paystack_sub, e.message);
    return false;
  }
}
