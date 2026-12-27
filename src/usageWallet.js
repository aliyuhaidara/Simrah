import { randomUUID } from "node:crypto";
import { db, now } from "./db.js";
import { HttpError } from "./http.js";
import { audioCostNgn, audioUsageCreditKobo, estimateUsageHoldKobo, usageCreditKobo, USAGE_CREDIT_MULTIPLIER } from "./cost.js";
import { billingOn } from "./control.js";
import { audioTokens, envOf, holdImage, holdTokens, isTokenHold, settleTokens } from "./passes.js";
import { organizationForUser, organizationPurchasedCreditKobo } from "./organizationAccess.js";

export const SEAT_PRICE_NGN = 3_000;
export const LEGACY_SEAT_PRICE_NGN = 2_000;
// Keep the one-off programme fee profitable while giving each paid learner a modest AI starter balance.
export const SEAT_INCLUDED_AI_CREDIT_NGN = 300;
export { USAGE_CREDIT_MULTIPLIER };
const audioHolds = new Map();
const holdEnv = (id) => db.get("SELECT env FROM ai_pass_holds WHERE id=?", id)?.env || "learn";
const audioMinutes = (bytes) => Math.max(1, Math.ceil(Math.max(0, Number(bytes) || 0) / 250_000));
/** A fair guess before the call; the real count is taken after it. */
const estimateTokens = ({ system = "", messages = [], maxTokens = 2000 }) => Math.ceil((String(system || "").length + messages.reduce((n, m) => n + (m.parts ? m.parts.reduce((k, p) => k + (p.text != null ? String(p.text).length : 4000), 0) : String(m.content || "").length), 0)) / 4) + Number(maxTokens || 0);
const money = (kobo) => Math.round(Number(kobo) || 0);
function billableAvailable(userId, wallet) {
  const organization = organizationForUser({ id: userId, role: "learner" });
  return organization ? Math.min(wallet?.availableKobo || 0, organizationPurchasedCreditKobo(userId)) : (wallet?.availableKobo || 0);
}
export const imageUsageCreditNgn = () => (usageCreditKobo({ model: "muse-image-1.0", imageCount: 1 }) || 0) / 100;

export const hasUsageWallet = (userId) => !!userId && !!db.get("SELECT 1 FROM usage_wallets WHERE user_id=?", userId);
// Administrators use AI for shared preparation and support work. Their requests are still recorded
// against provider usage, but never require a learner wallet balance or create learner wallet holds.
const isAdmin = (userId) => !!userId && !!db.get("SELECT 1 FROM users WHERE id=? AND role='admin'", userId);
export function walletPayload(userId) {
  const row = db.get("SELECT balance_kobo FROM usage_wallets WHERE user_id=?", userId);
  if (!row) return null;
  const held = db.get("SELECT COALESCE(SUM(amount_kobo),0) AS n FROM usage_wallet_holds WHERE user_id=?", userId)?.n || 0;
  const ledgerBalanceKobo = money(row.balance_kobo), heldKobo = money(held);
  const organization = organizationForUser({ id: userId, role: "learner" });
  const remainingCredit = organization ? organizationPurchasedCreditKobo(userId) : null;
  const availableKobo = organization ? Math.min(Math.max(0, ledgerBalanceKobo - heldKobo), remainingCredit) : ledgerBalanceKobo - heldKobo;
  const balanceKobo = organization ? Math.min(Math.max(0, ledgerBalanceKobo), remainingCredit + heldKobo) : ledgerBalanceKobo;
  return { balanceKobo, heldKobo, availableKobo, balanceNgn: balanceKobo / 100,
    availableNgn: availableKobo / 100, creditMultiplier: USAGE_CREDIT_MULTIPLIER, currency: "NGN" };
}

/** Use inside a surrounding transaction when adding a sponsored learner. */
export function creditWalletTx(userId, amountKobo, { programId = null, reference, kind = "topup" } = {}) {
  const amount = Math.round(Number(amountKobo));
  if (!userId || !Number.isInteger(amount) || amount <= 0 || !reference) throw new Error("Invalid wallet credit.");
  const added = db.run("INSERT OR IGNORE INTO usage_wallet_entries (id,user_id,program_id,reference,kind,amount_kobo,created_at) VALUES (?,?,?,?,?,?,?)",
    `uw_${randomUUID()}`, userId, programId, reference, kind, amount, now()).changes;
  if (!added) return false;
  db.run("INSERT INTO usage_wallets (user_id,balance_kobo,updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET balance_kobo=balance_kobo+excluded.balance_kobo, updated_at=excluded.updated_at",
    userId, amount, now());
  return true;
}
export const creditWallet = (userId, amountKobo, meta) => db.tx(() => creditWalletTx(userId, amountKobo, meta));

export function reserveUsage(userId, details) {
  if (isAdmin(userId)) return null;
  { const pass = holdTokens(userId, estimateTokens(details)); if (pass) return pass; } // v2.97 an AI pass pays first
  if (!billingOn() || !hasUsageWallet(userId)) return null;
  const amount = estimateUsageHoldKobo(details);
  if (amount == null) throw new HttpError(503, "Simrah can't safely price this AI request yet. Please contact your programme administrator.");
  return db.tx(() => {
    const wallet = walletPayload(userId);
    const availableKobo = billableAvailable(userId, wallet);
    if (!wallet || availableKobo < amount) {
      const have = (Math.max(0, availableKobo) / 100).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const need = (amount / 100).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      throw new HttpError(402, `Your Simrah AI credit is low (₦${have} available; up to ₦${need} is reserved for this request). Top up from Plans or your programme page.`);
    }
    const id = `wh_${randomUUID()}`;
    db.run("INSERT INTO usage_wallet_holds (id,user_id,amount_kobo,created_at) VALUES (?,?,?,?)", id, userId, amount, now());
    return id;
  });
}

export function reserveImageUsage(userId) {
  if (isAdmin(userId)) return null;
  { const pass = holdImage(userId, { model: "muse-image-1.0", imageCount: 1 }); if (pass) return pass; }
  if (!billingOn() || !hasUsageWallet(userId)) return null;
  const amount = usageCreditKobo({ model: "muse-image-1.0", imageCount: 1 });
  if (amount == null) throw new HttpError(503, "Image Studio's price is not available right now.");
  return db.tx(() => {
    const wallet = walletPayload(userId);
    if (!wallet || billableAvailable(userId, wallet) < amount) throw new HttpError(402, "Your Simrah AI credit is too low for an image. Top up from Plans or your programme page.");
    const id = `wh_${randomUUID()}`;
    db.run("INSERT INTO usage_wallet_holds (id,user_id,amount_kobo,created_at) VALUES (?,?,?,?)", id, userId, amount, now());
    return id;
  });
}

/** OpenAI audio transcription has a separate per-minute meter; reserve conservatively from upload size. */
export function reserveAudioUsage(userId, bytes) {
  if (isAdmin(userId)) return null;
  { const pass = holdTokens(userId, audioTokens(envOf({ id: userId }), audioMinutes(bytes))); if (pass) { audioHolds.set(pass, audioMinutes(bytes)); return pass; } }
  if (!billingOn() || !hasUsageWallet(userId)) return null;
  const minutes = Math.max(1, Math.ceil(Math.max(0, Number(bytes) || 0) / 250_000));
  const amount = audioUsageCreditKobo(minutes);
  return db.tx(() => {
    const wallet = walletPayload(userId);
    if (!wallet || billableAvailable(userId, wallet) < amount) throw new HttpError(402, `Your Simrah AI credit is too low for this transcription (estimated reserve ${amount / 100} Naira). Top up from Plans.`);
    const id = `wh_${randomUUID()}`;
    db.run("INSERT INTO usage_wallet_holds (id,user_id,amount_kobo,created_at) VALUES (?,?,?,?)", id, userId, amount, now());
    return id;
  });
}

/** Settle a reserved request from the recorded provider usage, then release unused reserve. */
export function settleUsage(reservationId, usage) {
  if (!reservationId) return;
  if (isTokenHold(reservationId)) { // v2.97 a recording is charged by the minute, everything else by what was used
    const minutes = audioHolds.get(reservationId); audioHolds.delete(reservationId);
    if (minutes == null) return settleTokens(reservationId, usage);
    const env = holdEnv(reservationId);
    return settleTokens(reservationId, { ...usage, purpose: "recording", tokens: Math.max(1, audioTokens(env, minutes)), costNgn: audioCostNgn(minutes) });
  }
  db.tx(() => {
    const hold = db.get("SELECT * FROM usage_wallet_holds WHERE id=?", reservationId);
    if (!hold) return;
    const amount = usageCreditKobo(usage);
    // Separate audio billing has no token counts; charge its reserved per-minute estimate on success.
    const debit = amount == null ? (usage.ok ? hold.amount_kobo : 0) : amount;
    const ref = `usage:${reservationId}`;
    db.run("INSERT OR IGNORE INTO usage_wallet_entries (id,user_id,reference,kind,amount_kobo,created_at) VALUES (?,?,?,'ai-use',?,?)",
      `uw_${randomUUID()}`, hold.user_id, ref, -debit, now());
    db.run("UPDATE usage_wallets SET balance_kobo=balance_kobo-?, updated_at=? WHERE user_id=?", debit, now(), hold.user_id);
    db.run("DELETE FROM usage_wallet_holds WHERE id=?", reservationId);
  });
}

export function addProgramSeat(userId, programId, reference) {
  return creditWallet(userId, SEAT_INCLUDED_AI_CREDIT_NGN * 100, { programId, reference, kind: "organization-seat" });
}
