// v2.97 AI passes: what the plans pages show, checkout (Paystack or the Simrah wallet), free lesson time for
// secondary students, and Administration → Plans & prices → AI passes. The rules are in src/passes.js.
import { randomUUID } from "node:crypto";
import { db } from "../db.js";
import { HttpError, readJson, requestOrigin } from "../http.js";
import { billingOn } from "../control.js";
import { canSellIn, shellOf } from "../nativeApps.js";
import { paystackReady, startPassCheckout } from "../paystack.js";
import { addPass, chosenPack, envOf, giveTokens, lessonTick, lessonTime, passAdmin, passPayload, savePassSettings } from "../passes.js";
import { lessonsTimed, planOf } from "../plans.js";
import { getContact } from "../settings.js";

/** Learn passes go on sale when learners are charged at all; Research and Business always charged after the trial. */
const selling = (user) => envOf(user) !== "learn" || billingOn();

export function registerPasses(router, { requireUser, requireAdmin, adminLog }) {
  const open = (ctx, user) => {
    if (!canSellIn(shellOf(ctx.req))) throw new HttpError(403, "Open Simrah in your web browser to buy a pass.");
    if (!selling(user)) throw new HttpError(409, "Everything is free during the pilot, so there's nothing to pay yet.");
  };
  router.get("/api/passes", (ctx) => {
    const user = requireUser(ctx), inApp = !canSellIn(shellOf(ctx.req)), plan = planOf(user);
    const row = db.get("SELECT plan_until, paystack_sub, paystack_sub_status FROM users WHERE id=?", user.id);
    const wallet = db.get("SELECT name FROM sqlite_master WHERE name='wallets'") ? db.get("SELECT balance, pin_hash FROM wallets WHERE user_id=?", user.id) : null;
    return { ...passPayload(user, { checkout: !inApp && selling(user) && paystackReady() }), inApp, pilot: !selling(user), sponsored: !!plan.organizationWallet,
      wallet: wallet?.pin_hash ? wallet.balance : null, role: (() => { try { return JSON.parse(user.profile || "{}").role || ""; } catch { return user.profile?.role || ""; } })(),
      older: !["free", "pilot", "unlimited", "admin"].includes(plan.id) && !plan.organizationWallet && !plan.research && !plan.trial ? { name: row?.plan_until ? plan.pass ? "monthly" : plan.name : plan.name, until: row?.plan_until || null, renews: (row?.paystack_sub_status || (row?.paystack_sub ? "active" : "")) === "active", manage: !!row?.paystack_sub } : null,
      lessons: lessonsTimed(user) ? lessonTime(user.id) : null, support: (({ whatsapp, email }) => ({ whatsapp, email }))(getContact()) };
  });
  router.post("/api/passes/checkout", async (ctx) => {
    const user = requireUser(ctx); open(ctx, user);
    const b = await readJson(ctx.req, 2_000);
    return startPassCheckout(user, chosenPack(user, String(b.pack || "")), requestOrigin(ctx.req));
  });
  // From the Simrah wallet: no card, no waiting. The money and the tokens move together, or not at all.
  router.post("/api/passes/wallet", async (ctx) => {
    const user = requireUser(ctx); open(ctx, user);
    const b = await readJson(ctx.req, 2_000), x = chosenPack(user, String(b.pack || ""));
    const { checkPin, debit } = await import("../wallet.js");
    checkPin(user, b.pin);
    const ref = `swp_pass_${Date.now().toString(36)}_${randomUUID().slice(0, 8)}`;
    return db.tx(() => {
      const balance = debit(user.id, x.price, { kind: "pass", ref, title: `Simrah ${x.env} pass: ${x.name}`, details: { tokens: x.tokens, days: x.days } });
      const r = addPass(user.id, x.env, { tokens: x.tokens, days: x.days, naira: x.price, ref: `pay:${ref}`, title: `${x.name} pass, from your Simrah wallet` });
      return { status: "success", ...r, added: x.tokens, balance };
    });
  });

  router.post("/api/lesson-time", async (ctx) => {
    const user = requireUser(ctx), b = await readJson(ctx.req, 1_000);
    if (!lessonsTimed(user)) return { timed: false };
    const id = String(b.topicId || "").slice(0, 80);
    if (!db.get("SELECT 1 FROM topics t JOIN packs p ON p.id=t.pack_id WHERE t.id=? AND p.user_id=? AND p.syllabus IS NOT NULL", id, user.id)) return { timed: false };
    return { timed: true, ...lessonTick(user.id, id) };
  });

  router.get("/api/admin/passes", (ctx) => { requireAdmin(ctx); return { ...passAdmin(Math.max(1, Math.min(365, Number(ctx.url.searchParams.get("days")) || 30))), billing: billingOn(), paystack: paystackReady() }; });
  router.put("/api/admin/passes", async (ctx) => { const a = requireAdmin(ctx), b = await readJson(ctx.req, 20_000); const s = savePassSettings(b); adminLog?.(a, "passes-settings", "", Object.keys(b).join(", ")); return { settings: s }; });
  router.post("/api/admin/passes/give", async (ctx) => { const a = requireAdmin(ctx), b = await readJson(ctx.req, 2_000); const r = giveTokens(a, b); adminLog?.(a, "passes-give", r.id, `${b.tokens} ${r.env}`); return r; });
}
