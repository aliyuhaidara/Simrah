// v2.81 The Simrah wallet: a naira balance kept by the app. People top it up with Paystack (card, bank transfer,
// USSD), then pay bills from it in one tap (airtime, data, electricity, TV, exam PINs), send money to another Simrah
// user instantly, or send it to any Nigerian bank account. Every movement is one row in an append-only ledger with the
// balance after it; a debit is a single conditional UPDATE, so the balance can never go below zero, and a top-up is
// credited once however many times Paystack (or the return page) reports it. Spending needs the person's wallet PIN.

import { randomUUID, scryptSync, randomBytes, timingSafeEqual } from "node:crypto";
import { db, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { config } from "./config.js";
import { getSetting, putSetting } from "./settings.js";

const json = (v) => JSON.stringify(v ?? null);
const clip = (s, n) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
export const naira = (n) => `₦${Math.round(Number(n) || 0).toLocaleString("en-NG")}`;

let made = false;
export function walletTables() {
  if (made) return; made = true;
  db.exec(`CREATE TABLE IF NOT EXISTS wallets (user_id TEXT PRIMARY KEY, balance INTEGER NOT NULL DEFAULT 0, pin_hash TEXT, pin_tries INTEGER NOT NULL DEFAULT 0, locked_until TEXT, frozen INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS wallet_ledger (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, amount INTEGER NOT NULL, balance INTEGER NOT NULL, ref TEXT, title TEXT NOT NULL, details TEXT, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS wallet_ledger_user ON wallet_ledger(user_id, created_at);
    CREATE UNIQUE INDEX IF NOT EXISTS wallet_ledger_ref ON wallet_ledger(ref, kind) WHERE ref IS NOT NULL;
    CREATE TABLE IF NOT EXISTS wallet_topups (reference TEXT PRIMARY KEY, user_id TEXT NOT NULL, amount INTEGER NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, paid_at TEXT);`);
}

/* ---------- settings (Administration → Wallet) ---------- */
const DEFAULTS = { on: true, p2p: true, bank: true, bills: true, minTopup: 100, maxTopup: 500_000, maxBalance: 1_000_000, dailyLimit: 200_000, maxSend: 100_000 };
export function walletSettings() { const s = getSetting("wallet", {}) || {}; return { ...DEFAULTS, ...s }; }
export function saveWalletSettings(b = {}) {
  const cur = walletSettings(), out = { ...cur };
  for (const k of ["on", "p2p", "bank", "bills"]) if (typeof b[k] === "boolean") out[k] = b[k];
  const num = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v))));
  for (const [k, lo, hi] of [["minTopup", 50, 100_000], ["maxTopup", 100, 5_000_000], ["maxBalance", 1000, 50_000_000], ["dailyLimit", 100, 20_000_000], ["maxSend", 100, 5_000_000]]) if (Number.isFinite(Number(b[k]))) out[k] = num(b[k], lo, hi);
  putSetting("wallet", out);
  return out;
}
const paystackReady = () => !!config.paystack?.secretKey;
async function vendReadyNow() { try { return (await import("./simrahNext.js")).vendReady(); } catch { return false; } }

/* ---------- the wallet row ---------- */
function rowOf(userId) {
  walletTables();
  let w = db.get("SELECT * FROM wallets WHERE user_id=?", userId);
  if (!w) { db.run("INSERT OR IGNORE INTO wallets (user_id, balance, created_at, updated_at) VALUES (?,0,?,?)", userId, now(), now()); w = db.get("SELECT * FROM wallets WHERE user_id=?", userId); }
  return w;
}
export const balanceOf = (userId) => rowOf(userId).balance;
const ledger = (userId, kind, amount, ref, title, details) => {
  const bal = db.get("SELECT balance FROM wallets WHERE user_id=?", userId).balance;
  db.run("INSERT INTO wallet_ledger (id, user_id, kind, amount, balance, ref, title, details, created_at) VALUES (?,?,?,?,?,?,?,?,?)", "wl_" + randomUUID(), userId, kind, amount, bal, ref || null, clip(title, 140), details ? json(details) : null, now());
  return bal;
};
/** Adds money. Returns the new balance, or null when this ref was already credited (a repeat report). */
export function credit(userId, amount, { kind, ref = null, title, details = null } = {}) {
  rowOf(userId);
  amount = Math.round(amount);
  if (!(amount > 0)) throw new HttpError(400, "The amount must be more than zero.");
  let out = null;
  db.tx(() => {
    if (ref && db.get("SELECT 1 FROM wallet_ledger WHERE ref=? AND kind=?", ref, kind)) return;
    db.run("UPDATE wallets SET balance=balance+?, updated_at=? WHERE user_id=?", amount, now(), userId);
    out = ledger(userId, kind, amount, ref, title, details);
  });
  return out;
}
/** Takes money, only if the balance covers it and the wallet isn't frozen. Returns the new balance. */
export function debit(userId, amount, { kind, ref = null, title, details = null } = {}) {
  const w = rowOf(userId);
  amount = Math.round(amount);
  if (!(amount > 0)) throw new HttpError(400, "The amount must be more than zero.");
  if (w.frozen) throw new HttpError(423, "Your wallet is on hold. Please contact support.");
  let out = null;
  db.tx(() => {
    const ok = db.run("UPDATE wallets SET balance=balance-?, updated_at=? WHERE user_id=? AND balance>=? AND frozen=0", amount, now(), userId, amount).changes;
    if (!ok) throw new HttpError(402, `Your wallet balance (${naira(db.get("SELECT balance FROM wallets WHERE user_id=?", userId).balance)}) is not enough. Top up first.`);
    out = ledger(userId, kind, -amount, ref, title, details);
  });
  return out;
}
const spentToday = (userId) => -(db.get("SELECT COALESCE(SUM(amount),0) n FROM wallet_ledger WHERE user_id=? AND amount<0 AND kind<>'adjust' AND created_at>=?", userId, new Date(Date.now() - 86_400_000).toISOString()).n || 0);

/* ---------- the PIN ---------- */
const hashPin = (pin, salt = randomBytes(16).toString("hex")) => `${salt}:${scryptSync(String(pin), salt, 32).toString("hex")}`;
const pinOk = (pin, stored) => { const [salt, h] = String(stored || "").split(":"); if (!salt || !h) return false; const a = Buffer.from(h, "hex"), b = scryptSync(String(pin), salt, 32); return a.length === b.length && timingSafeEqual(a, b); };
export function setPin(user, { pin, oldPin } = {}) {
  const w = rowOf(user.id);
  if (!/^\d{4,6}$/.test(String(pin || ""))) throw new HttpError(400, "Your wallet PIN is 4 to 6 digits.");
  if (/^(\d)\1+$/.test(pin) || "0123456789".includes(pin) || "9876543210".includes(pin)) throw new HttpError(400, "Choose a PIN that is harder to guess (not 1111 or 1234).");
  if (w.pin_hash) checkPin(user, oldPin);
  db.run("UPDATE wallets SET pin_hash=?, pin_tries=0, locked_until=NULL, updated_at=? WHERE user_id=?", hashPin(pin), now(), user.id);
  return { ok: true };
}
export function checkPin(user, pin) {
  const w = rowOf(user.id);
  if (!w.pin_hash) throw new HttpError(409, "Set your wallet PIN first.");
  if (w.locked_until && w.locked_until > now()) throw new HttpError(423, "Too many wrong PINs. Try again in 30 minutes.");
  if (!pinOk(pin, w.pin_hash)) {
    const tries = w.pin_tries + 1, lock = tries >= 5;
    db.run("UPDATE wallets SET pin_tries=?, locked_until=? WHERE user_id=?", lock ? 0 : tries, lock ? new Date(Date.now() + 30 * 60_000).toISOString() : null, user.id);
    throw new HttpError(403, lock ? "Too many wrong PINs. Your wallet is locked for 30 minutes." : `Wrong PIN. ${5 - tries} tries left.`);
  }
  if (w.pin_tries) db.run("UPDATE wallets SET pin_tries=0 WHERE user_id=?", user.id);
}
function guard(user, amount, kind) {
  const s = walletSettings();
  if (!s.on) throw new HttpError(404, "The wallet isn't available right now.");
  if (spentToday(user.id) + amount > s.dailyLimit) throw new HttpError(429, `That would pass your daily wallet limit of ${naira(s.dailyLimit)}.`);
  if (kind === "send" && amount > s.maxSend) throw new HttpError(400, `You can send up to ${naira(s.maxSend)} at a time.`);
}
async function tell(userId, title, body, url = "/wallet") { try { const { notifyUser } = await import("./inbox.js"); await notifyUser(userId, { kind: "wallet", title, body, url }); } catch { /* the money moved; the note is a courtesy */ } }

/* ---------- what the wallet page shows ---------- */
const KIND = { topup: "Top-up", bill: "Bill", bank: "Sent to bank", send: "Sent", receive: "Received", refund: "Refund", adjust: "Adjustment", pass: "AI pass" };
const pub = (r) => ({ id: r.id, kind: r.kind, label: KIND[r.kind] || r.kind, amount: r.amount, balance: r.balance, title: r.title, ref: r.ref, details: parse(r.details, null), at: r.created_at });
export async function walletView(user) {
  const w = rowOf(user.id), s = walletSettings();
  const vend = await vendReadyNow();
  let discos = []; try { discos = Object.entries((await import("./simrahNext.js")).DISCOS).map(([id, d]) => ({ id, name: d[1] })); } catch { /* none */ }
  return {
    on: s.on, balance: w.balance, hasPin: !!w.pin_hash, frozen: !!w.frozen, locked: !!(w.locked_until && w.locked_until > now()),
    can: { topup: s.on && paystackReady(), bills: s.on && s.bills && vend, bank: s.on && s.bank && paystackReady(), send: s.on && s.p2p },
    limits: { minTopup: s.minTopup, maxTopup: s.maxTopup, maxBalance: s.maxBalance, dailyLimit: s.dailyLimit, maxSend: s.maxSend, spentToday: spentToday(user.id) },
    discos,
    history: db.all("SELECT * FROM wallet_ledger WHERE user_id=? ORDER BY created_at DESC LIMIT 50", user.id).map(pub),
  };
}

/* ---------- top up with Paystack ---------- */
let psCall = null;
async function paystack(method, path, body) { psCall ||= (await import("./paystack.js")).paystackCall; return psCall(method, path, body); }
export const setWalletPaystack = (fn) => { psCall = fn; }; // tests

export async function startTopup(user, amount, origin = "") {
  walletTables();
  const s = walletSettings(); amount = Math.round(Number(amount) || 0);
  if (!s.on) throw new HttpError(404, "The wallet isn't available right now.");
  if (!paystackReady() && !psCall) throw new HttpError(503, "Top-ups aren't set up yet (Paystack).");
  if (amount < s.minTopup || amount > s.maxTopup) throw new HttpError(400, `Top up from ${naira(s.minTopup)} to ${naira(s.maxTopup)}.`);
  if (balanceOf(user.id) + amount > s.maxBalance) throw new HttpError(400, `Your wallet can hold up to ${naira(s.maxBalance)}.`);
  if (!user.email) throw new HttpError(400, "Add an email address to your account first (Paystack sends the receipt there).");
  const reference = `swt_${Date.now().toString(36)}_${randomUUID().slice(0, 8)}`;
  const out = await paystack("POST", "/transaction/initialize", { email: user.email, amount: amount * 100, reference, callback_url: `${config.origin || origin}/wallet?topup=${reference}`, metadata: { userId: user.id, kind: "wallet-topup" } });
  db.run("INSERT INTO wallet_topups (reference, user_id, amount, status, created_at) VALUES (?,?,?,?,?)", reference, user.id, amount, "pending", now());
  return { url: out.authorization_url, reference };
}
/** After paying (the return page or Paystack's webhook): verify with Paystack and credit once. */
export async function settleTopup(reference, { userId = null } = {}) {
  walletTables();
  const t = db.get("SELECT * FROM wallet_topups WHERE reference=?", reference);
  if (!t || (userId && t.user_id !== userId)) throw new HttpError(404, "We couldn't find that top-up.");
  if (t.status === "done") return { status: "done", amount: t.amount, balance: balanceOf(t.user_id) };
  const v = await paystack("GET", `/transaction/verify/${encodeURIComponent(reference)}`);
  if (v.status !== "success") {
    if (["failed", "abandoned", "reversed"].includes(v.status)) db.run("UPDATE wallet_topups SET status=? WHERE reference=? AND status='pending'", v.status, reference);
    return { status: v.status || "pending", amount: t.amount, balance: balanceOf(t.user_id) };
  }
  const paid = Math.round((v.amount || 0) / 100);
  if (paid < t.amount) { db.run("UPDATE wallet_topups SET status='short' WHERE reference=?", reference); throw new HttpError(409, "The amount paid was less than the top-up. Our team has been told."); }
  if (!db.run("UPDATE wallet_topups SET status='done', paid_at=? WHERE reference=? AND status<>'done'", now(), reference).changes) return { status: "done", amount: t.amount, balance: balanceOf(t.user_id) };
  const bal = credit(t.user_id, t.amount, { kind: "topup", ref: reference, title: `Top-up with Paystack`, details: { channel: v.channel || "" } });
  if (bal !== null) await tell(t.user_id, `💰 ${naira(t.amount)} added to your wallet`, `New balance: ${naira(bal)}.`);
  return { status: "done", amount: t.amount, balance: balanceOf(t.user_id) };
}

/* ---------- pay a bill, or send to a bank, from the wallet ---------- */
export async function payFromWallet(user, b = {}) {
  const N = await import("./simrahNext.js");
  const s = walletSettings();
  if (b.kind === "transfer" ? !s.bank : !s.bills) throw new HttpError(404, b.kind === "transfer" ? "Sending to banks from the wallet is switched off." : "Paying bills from the wallet is switched off.");
  if (!["airtime", "data", "electricity", "tv", "jamb", "waec", "transfer"].includes(b.kind)) throw new HttpError(400, "Choose what to pay for.");
  checkPin(user, b.pin);
  const q = await N.quote(user, b, { wallet: true });
  guard(user, q.total, b.kind === "transfer" ? "bank" : "bill");
  const reference = `swp_${Date.now().toString(36)}_${randomUUID().slice(0, 8)}`;
  const kind = q.kind === "transfer" ? "bank" : "bill";
  debit(user.id, q.total, { kind, ref: reference, title: q.kind === "transfer" ? `To ${q.to}` : q.title, details: { to: q.to, fee: q.fee } });
  N.tables();
  db.run("INSERT INTO next_payments (reference, user_id, kind, details, amount, fee, status, created_at, paid_at) VALUES (?,?,?,?,?,?,?,?,?)", reference, user.id, q.kind, json({ ...q, via: "wallet" }), q.amount, q.fee, "vending", now(), now());
  let result, status;
  try { ({ result, status } = await N.deliverPaid({ reference, user_id: user.id, amount: q.amount, fee: q.fee }, q)); }
  catch (e) { result = { error: e.message }; status = "refund"; }
  db.run("UPDATE next_payments SET status=?, result=?, done_at=? WHERE reference=?", status === "refund" ? "refunded" : status, json(result), now(), reference);
  if (status === "refund") { // not delivered: the money goes straight back into the wallet
    credit(user.id, q.total, { kind: "refund", ref: reference, title: `Refund: ${q.title}`, details: { error: result?.error || "" } });
    import("./notify/alerts.js").then(({ notifyAdmin }) => notifyAdmin("payment", { title: `A wallet payment failed and was returned: ${naira(q.total)}`, lines: [`${q.title} for ${user.name || "a user"} couldn't be completed. The money is back in their wallet.`, "If this happens to several people, check the provider's balance and status."], facts: [["Reason", result?.error || "Not delivered"], ["Reference", reference], ["Kind", q.kind]], href: "/admin/wallet", tone: "alert" })).catch(() => {});
    await tell(user.id, `↩️ ${naira(q.total)} returned to your wallet`, `${q.title} couldn't be completed (${result?.error || "not delivered"}), so the money is back in your wallet.`);
    return { ok: false, refunded: true, error: result?.error || "Not delivered", balance: balanceOf(user.id), quote: q };
  }
  await tell(user.id, `✅ ${q.title}`, `${naira(q.total)} paid from your wallet${result?.token ? `. Token/PIN: ${result.token}` : ""}.`);
  return { ok: true, reference, result, balance: balanceOf(user.id), quote: q };
}

/* ---------- send to another Simrah user ---------- */
const findPerson = (to) => {
  const t = String(to || "").trim().toLowerCase();
  if (!t) return null;
  if (t.includes("@")) return db.get("SELECT id, name, email FROM users WHERE lower(email)=? AND COALESCE(suspended,0)=0", t);
  const digits = t.replace(/\D/g, "");
  if (digits.length >= 10) { const tail = digits.slice(-10); return db.get("SELECT id, name, email FROM users WHERE COALESCE(suspended,0)=0 AND (replace(replace(COALESCE(wa_phone,''),'+',''),' ','') LIKE ? OR json_extract(profile,'$.phone') LIKE ?)", `%${tail}`, `%${tail}`); }
  return null;
};
const masked = (u) => ({ name: u.name || "Simrah user", email: u.email ? u.email.replace(/^(.)(.*)(@.*)$/, (m, a, b2, c) => `${a}${"•".repeat(Math.min(6, b2.length))}${c}`) : "" });
export function lookup(user, to) {
  const u = findPerson(to);
  if (!u) throw new HttpError(404, "No Simrah account has that email or phone number.");
  if (u.id === user.id) throw new HttpError(400, "That's your own account.");
  return masked(u);
}
export async function sendToUser(user, { to, toId = "", amount, note = "", pin } = {}) {
  const s = walletSettings();
  if (!s.p2p) throw new HttpError(404, "Sending to other Simrah users is switched off.");
  amount = Math.round(Number(amount) || 0);
  if (amount < 50) throw new HttpError(400, "Send at least ₦50.");
  // v2.83 from a Messages conversation the person is already known (by id), never by a typed address
  const u = toId ? db.get("SELECT id, name, email FROM users WHERE id=? AND COALESCE(suspended,0)=0", String(toId)) : findPerson(to);
  if (!u) throw new HttpError(404, toId ? "That person's account isn't available." : "No Simrah account has that email or phone number.");
  if (u.id === user.id) throw new HttpError(400, "That's your own account.");
  checkPin(user, pin);
  guard(user, amount, "send");
  if (balanceOf(u.id) + amount > s.maxBalance) throw new HttpError(409, "The other person's wallet can't hold that much. Send less.");
  const ref = `swx_${Date.now().toString(36)}_${randomUUID().slice(0, 8)}`, why = clip(note, 120);
  db.tx(() => {
    debit(user.id, amount, { kind: "send", ref, title: `To ${u.name || "a Simrah user"}`, details: { to: u.id, note: why } });
    credit(u.id, amount, { kind: "receive", ref, title: `From ${user.name || "a Simrah user"}`, details: { from: user.id, note: why } });
  });
  await tell(u.id, `💸 ${user.name || "Someone"} sent you ${naira(amount)}`, why ? `“${why}”. It's in your Simrah wallet.` : "It's in your Simrah wallet.");
  return { ok: true, ref, to: masked(u), balance: balanceOf(user.id) };
}

/* ---------- administration ---------- */
export function walletAdmin() {
  walletTables();
  const n = (sql, ...a) => db.get(sql, ...a)?.n || 0;
  return {
    settings: walletSettings(), paystack: paystackReady(),
    totals: { wallets: n("SELECT COUNT(*) n FROM wallets"), held: n("SELECT COALESCE(SUM(balance),0) n FROM wallets"), topups: n("SELECT COALESCE(SUM(amount),0) n FROM wallet_ledger WHERE kind='topup'"), bills: -n("SELECT COALESCE(SUM(amount),0) n FROM wallet_ledger WHERE kind IN ('bill','bank')"), frozen: n("SELECT COUNT(*) n FROM wallets WHERE frozen=1") },
    wallets: db.all("SELECT w.user_id, w.balance, w.frozen, w.updated_at, u.name, u.email FROM wallets w LEFT JOIN users u ON u.id=w.user_id ORDER BY w.updated_at DESC LIMIT 100"),
    recent: db.all("SELECT l.*, u.name, u.email FROM wallet_ledger l LEFT JOIN users u ON u.id=l.user_id ORDER BY l.created_at DESC LIMIT 100").map((r) => ({ ...pub(r), who: r.name || r.email || r.user_id })),
  };
}
export function adminAdjust(admin, userId, { amount, note } = {}) {
  if (!db.get("SELECT 1 FROM users WHERE id=?", userId)) throw new HttpError(404, "No such person.");
  const a = Math.round(Number(amount) || 0), why = clip(note, 160);
  if (!a) throw new HttpError(400, "Type an amount (negative to take money out).");
  if (why.length < 3) throw new HttpError(400, "Say why (it is kept in the ledger).");
  const ref = `swa_${Date.now().toString(36)}_${randomUUID().slice(0, 6)}`, title = `Adjusted by the Simrah team: ${why}`;
  const bal = a > 0 ? credit(userId, a, { kind: "adjust", ref, title, details: { by: admin.id } }) : debit(userId, -a, { kind: "adjust", ref, title, details: { by: admin.id } });
  return { balance: bal };
}
export function adminFreeze(userId, frozen) { rowOf(userId); db.run("UPDATE wallets SET frozen=?, updated_at=? WHERE user_id=?", frozen ? 1 : 0, now(), userId); return { frozen: !!frozen }; }

/* ---------- routes ---------- */
export function registerWallet(router, { requireUser, requireAdmin, adminLog, readJson }) {
  const originOf = (ctx) => `${ctx.req.headers["x-forwarded-proto"] || "https"}://${ctx.req.headers.host || ""}`;
  router.get("/api/wallet", async (ctx) => walletView(requireUser(ctx)));
  router.post("/api/wallet/pin", async (ctx) => { const user = requireUser(ctx); return setPin(user, await readJson(ctx.req)); });
  router.post("/api/wallet/topup", async (ctx) => { const user = requireUser(ctx), b = await readJson(ctx.req); return startTopup(user, b.amount, originOf(ctx)); });
  router.get("/api/wallet/topup/:ref", async (ctx) => { const user = requireUser(ctx); if (!/^swt_[a-z0-9_]{6,60}$/i.test(ctx.params.ref)) throw new HttpError(400, "That reference doesn't look right."); return settleTopup(ctx.params.ref, { userId: user.id }); });
  router.get("/api/wallet/lookup", (ctx) => lookup(requireUser(ctx), ctx.url.searchParams.get("to")));
  router.post("/api/wallet/send", async (ctx) => { const user = requireUser(ctx); return sendToUser(user, await readJson(ctx.req)); });
  router.post("/api/wallet/quote", async (ctx) => { const user = requireUser(ctx), b = await readJson(ctx.req); const N = await import("./simrahNext.js"); return { quote: await N.quote(user, b, { wallet: true }), balance: balanceOf(user.id) }; });
  router.post("/api/wallet/pay", async (ctx) => { const user = requireUser(ctx), b = await readJson(ctx.req); if (b.confirm !== true) throw new HttpError(400, "Confirm the payment first."); return payFromWallet(user, b); });
  router.get("/api/wallet/plans", async (ctx) => { requireUser(ctx); if (!(await vendReadyNow())) throw new HttpError(404, "Bill payments aren't set up yet."); const N = await import("./simrahNext.js"); return { plans: await N.servicePlans(String(ctx.url.searchParams.get("service") || "")) }; });
  let banks = null;
  router.get("/api/wallet/banks", async (ctx) => {
    requireUser(ctx); if (!paystackReady() && !psCall) throw new HttpError(404, "Sending to banks isn't set up yet.");
    if (!banks || Date.now() - banks.at > 86_400_000) { const list = await paystack("GET", "/bank?country=nigeria&perPage=200"); banks = { at: Date.now(), list: (list || []).map((x) => ({ code: x.code, name: x.name })) }; }
    return { banks: banks.list };
  });
  router.get("/api/admin/wallet", (ctx) => { requireAdmin(ctx); return walletAdmin(); });
  router.put("/api/admin/wallet", async (ctx) => { const admin = requireAdmin(ctx), b = await readJson(ctx.req); const s = saveWalletSettings(b); adminLog?.(admin, "wallet-settings", "", Object.keys(b).join(", ")); return { settings: s }; });
  router.post("/api/admin/wallet/:userId/adjust", async (ctx) => { const admin = requireAdmin(ctx), b = await readJson(ctx.req); const r = adminAdjust(admin, ctx.params.userId, b); adminLog?.(admin, "wallet-adjust", ctx.params.userId, `${b.amount} · ${clip(b.note, 120)}`); return r; });
  router.post("/api/admin/wallet/:userId/freeze", async (ctx) => { const admin = requireAdmin(ctx), b = await readJson(ctx.req); const r = adminFreeze(ctx.params.userId, !!b.frozen); adminLog?.(admin, b.frozen ? "wallet-freeze" : "wallet-unfreeze", ctx.params.userId, ""); return r; });
}
