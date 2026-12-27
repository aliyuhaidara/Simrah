import { HttpError, readJson, requestOrigin } from "../http.js";
import { publicPlans } from "../plans.js";
import { billingOn } from "../control.js";
import { passSettings } from "../passes.js";
import { canSellIn, shellOf } from "../nativeApps.js";
import { manageLink, paystackReady, startCheckout, startUsageTopup, verifyReturn } from "../paystack.js";

/* Plans, checkout through Paystack, the return from checkout, and managing a subscription. */
export function registerBilling(router, { requireUser }) {
  // v1.41 the store apps don't sell plans (Administration → Phone apps): no checkout or payment links there.
  const storeBlocks = (ctx) => !canSellIn(shellOf(ctx.req));
  router.get("/api/plans", (ctx) => ({ ...publicPlans(ctx.user, { checkout: billingOn() && paystackReady() && !storeBlocks(ctx) }), ...(storeBlocks(ctx) ? { inApp: shellOf(ctx.req) } : {}) }));

  router.post("/api/billing/checkout", async (ctx) => {
    const user = requireUser(ctx);
    if (storeBlocks(ctx)) throw new HttpError(403, "Plans can't be changed in this app.");
    if (billingOn() && !passSettings().sellPlans) throw new HttpError(410, "Monthly plans are now AI passes. Choose one on the Plans page.", { upgrade: true, pass: "learn" });
    const b = await readJson(ctx.req);
    return startCheckout(user, String(b.plan || ""), b.interval === "year" ? "year" : "month", requestOrigin(ctx.req));
  });

  router.post("/api/billing/quota-topup", async (ctx) => {
    const user = requireUser(ctx);
    if (storeBlocks(ctx)) throw new HttpError(403, "Credit top-ups aren't sold in this app.");
    const b = await readJson(ctx.req);
    return startUsageTopup(user, b.amount, requestOrigin(ctx.req));
  });

  router.post("/api/billing/verify", async (ctx) => {
    const user = requireUser(ctx);
    const b = await readJson(ctx.req);
    return verifyReturn(user, String(b.reference || ""));
  });

  router.post("/api/billing/manage", async (ctx) => {
    const user = requireUser(ctx);
    if (storeBlocks(ctx)) throw new HttpError(403, "Plans can't be changed in this app.");
    if (!paystackReady()) throw new HttpError(503, "Online payment isn't set up.");
    return manageLink(user);
  });
}
