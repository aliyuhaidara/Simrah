import { api } from "../api.js";
import { go, state } from "../main.js";
import { askCompanion } from "../companion.js";
import { allowanceMeter } from "../quota.js";
import { brandMark, confetti, h, icon, companionFace, productOf, toast } from "../ui.js";
import { envPlanCards } from "../envPlans.js";
import { passesView, publicPasses } from "./passes.js";

const naira = (n) => "₦" + Number(n).toLocaleString("en-NG");
const date = (iso) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

function contactLink(support, text) {
  if (support.whatsapp) return `https://wa.me/${support.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
  if (support.email) return `mailto:${support.email}?subject=${encodeURIComponent("Plan enquiry")}&body=${encodeURIComponent(text)}`;
  return null;
}

/** Sends the learner to Paystack's checkout for a plan. */
async function checkout(plan, yearly, btn) {
  btn.disabled = true;
  const label = btn.textContent;
  btn.textContent = "Opening secure checkout…";
  try {
    const r = await api.post("/api/billing/checkout", { plan: plan.id, interval: yearly ? "year" : "month" }, { noOffline: true });
    location.href = r.url;
  } catch (e) {
    toast(e.message);
    btn.disabled = false;
    btn.textContent = label;
  }
}

async function topUpCredits(amount, btn) {
  btn.disabled = true;
  try {
    const r = await api.post("/api/billing/quota-topup", { amount }, { noOffline: true });
    location.href = r.url;
  } catch (e) { toast(e.message); btn.disabled = false; }
}

export async function plans({ main, setTitle }) {
  const [d, q] = await Promise.all([api.get("/api/plans"), state.user ? api.get("/api/quota").catch(() => null) : null]);
  if (state.user) setTitle?.("Plans", "/me");
  else document.title = `Plans · ${state.config.appName}`;
  const older = new URLSearchParams(location.search).get("monthly") === "1";
  if (state.user && !d.wallet && !older) return passesView({ main, setTitle }); // v2.97 AI passes for everyone; the older page below serves sponsored learners and people managing a monthly plan
  if (d.inApp) return appPlan({ main, d, q }); // v1.41 in the store apps
  if (!d.sellPlans && state.user) d.plans = d.plans.filter((p) => p.id === d.current?.id);
  let yearly = false;
  const grid = h("div", { class: "plan-grid" });
  const cur = d.current;
  const paidPlans = d.plans.filter((p) => p.price);
  const saving = paidPlans.length ? Math.max(...paidPlans.map((p) => Math.round((1 - p.yearly / (p.price * 12)) * 100))) : 0;

  const action = (p) => {
    const isCurrent = cur?.id === p.id;
    const msg = `Hello, I'd like the ${p.name} plan${p.contact ? " for my team/institution" : yearly ? " (yearly)" : ""} on ${state.config.appName}.${state.user ? ` My account: ${state.user.email}` : ""}`;
    if (isCurrent) return h("span", { class: "btn block ghost", "aria-disabled": "true" }, icon("check"), "Your plan");
    if (p.contact) {
      const c = contactLink(d.support, msg);
      return c ? h("a", { class: "btn block soft", href: c, target: "_blank", rel: "noopener" }, icon("chat"), "Talk to us") : h("button", { class: "btn block soft", type: "button", onclick: () => askCompanion("How do I get a team plan?") }, "Talk to us");
    }
    if (!p.price) return state.user ? null : h("a", { class: "btn block soft", href: "/join", "data-link": "" }, "Start free");
    if (!d.billing) return h("span", { class: "btn block ghost", "aria-disabled": "true" }, "Included in the pilot");
    if (!state.user) return h("a", { class: "btn block", href: "/join?next=/plans", "data-link": "" }, `Get ${p.name}`);
    if (d.checkout) {
      const b = h("button", { class: "btn block", type: "button" }, `Upgrade to ${p.name}`, icon("next"));
      b.addEventListener("click", () => checkout(p, yearly, b));
      return b;
    }
    const link = d.links[yearly ? `${p.id}_year` : p.id] || d.links[p.id];
    if (link) return h("a", { class: "btn block", href: link, target: "_blank", rel: "noopener" }, `Get ${p.name}`, icon("next"));
    const c = contactLink(d.support, msg);
    return c ? h("a", { class: "btn block", href: c, target: "_blank", rel: "noopener" }, `Get ${p.name}`) : h("button", { class: "btn block", type: "button", onclick: () => askCompanion("How do I upgrade my plan?") }, `Get ${p.name}`);
  };

  // Each learner sees the plan made for them first. v1.12.3: plans meant for someone else (the School plan for a
  // university student or a professional, Professional for a secondary student) are left out, unless it's their plan.
  if (d.recommended) d.plans = [...d.plans].sort((a, b) => (b.id === d.recommended) - (a.id === d.recommended)).map((p) => ({ ...p, highlight: p.id === d.recommended }));
  const role = state.user?.profile?.role;
  const notForMe = (p) => cur?.id !== p.id && ((p.id === "school" && role && role !== "secondary") || (p.id === "pro" && role === "secondary"));
  d.plans = d.plans.filter((p) => !notForMe(p));
  // On a phone, long feature lists start short.
  const phone = matchMedia("(max-width: 699px)").matches;
  const featureList = (p) => {
    const ul = h("ul", null, p.features.map((f) => h("li", null, icon("check"), f)));
    if (!phone || p.features.length <= 6) return ul;
    const rest = [...ul.children].slice(5);
    rest.forEach((li) => { li.hidden = true; });
    const more = h("button", { class: "btn ghost small plan-more", type: "button" }, `See all ${p.features.length} features`, icon("next"));
    more.addEventListener("click", () => { rest.forEach((li) => { li.hidden = false; }); more.remove(); });
    return h("div", { class: "plan-features" }, ul, more);
  };
  const draw = () => grid.replaceChildren(...d.plans.map((p) => {
    const price = p.contact ? h("div", { class: "price" }, h("b", null, "Custom"), h("small", null, "for your institution"))
      : p.price === 0 ? h("div", { class: "price" }, h("b", null, "Free"), h("small", null, "forever"))
        : h("div", { class: "price" }, h("b", null, naira(yearly ? p.yearly : p.price)), h("small", null, yearly ? `a year · that's ${naira(Math.round(p.yearly / 12))} a month` : "a month"));
    return h("article", { class: "plan" + (p.highlight ? " hot" : "") + (cur?.id === p.id ? " current" : ""), id: p.id },
      p.highlight ? h("span", { class: "ribbon" }, p.id === d.recommended ? "Made for you" : "Most popular") : null,
      h("h3", null, p.name), h("p", { class: "muted small" }, p.tagline), price,
      featureList(p),
      action(p));
  }));
  const toggleEl = h("div", { class: "seg billing-toggle" });
  const drawToggle = () => toggleEl.replaceChildren(...[["Monthly", false], ["Yearly", true]].map(([l, v]) => h("button", { type: "button", class: yearly === v ? "on" : "", onclick: () => { yearly = v; drawToggle(); draw(); } }, l, v && saving > 0 ? h("em", null, ` save ${saving}%`) : null)));
  drawToggle();
  draw();

  // The learner's own plan: where they stand this month, and the way to manage the payment.
  let yourPlan = null;
  if (cur && d.billing && state.user && state.user.role !== "admin") {
    const manage = cur.subscription ? h("button", { class: "btn ghost small", type: "button" }, icon("card"), "Manage payment") : null;
    manage?.addEventListener("click", async () => {
      manage.disabled = true;
      try { location.href = (await api.post("/api/billing/manage", {}, { noOffline: true })).url; } catch (e) { toast(e.message); manage.disabled = false; }
    });
    const status = cur.subscription?.status;
    yourPlan = h("div", { class: "card usage-card" },
      h("div", { class: "row between wrap", style: { gap: "10px" } },
        h("div", null, h("b", null, `Your plan: ${cur.name}`),
          h("small", { class: "muted", style: { display: "block" } }, cur.organizationWallet ? "Sponsored by your organization; AI work draws from your Simrah credit balance" : cur.until ? (status === "active" ? `Renews on ${date(cur.until)}` : `Runs until ${date(cur.until)}`) : "Free, for as long as you like")),
        manage),
      status === "attention" ? h("p", { class: "notice small" }, icon("shield"), " Your last renewal didn't go through. Tap Manage payment to update your card.") : null,
      status === "non-renewing" || status === "cancelled" ? h("p", { class: "notice info small" }, "Your subscription won't renew. You keep everything until the date above.") : null,
      q ? h("div", { class: "usage-meters" }, allowanceMeter(q, "courses"), allowanceMeter(q, "solves")) : null);
  }
  const credits = d.wallet && state.user ? h("section", { class: "card usage-card" },
    h("div", { class: "row between wrap", style: { gap: "12px" } },
      h("div", null, h("b", null, "Simrah AI credit"),
        h("small", { class: "muted", style: { display: "block" } }, `₦${Number(d.wallet.balanceNgn).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} remaining`)),
      h("span", { class: "pill" }, "Naira quota")),
    state.user.organizationProgram && !state.user.organizationProgram.hasExtraCredit ? h("p", { class: "notice info small" }, `Your organization programme stays available. Add credit here to unlock other Simrah features and AI tools, or request an allowance from your organization administrator.`) : null,
    h("p", { class: "small muted" }, `Credit pays for new AI work at ${d.wallet.creditMultiplier}× estimated provider cost, including a margin for payment and service costs. Saved courses, cached answers and reading don't use it.`),
    d.billing ? h("div", { class: "row wrap" }, [500, 1000, 2000, 5000, 10000].map((amount) => {
      const b = h("button", { class: "btn soft small", type: "button" }, `Add ${naira(amount)}`);
      b.addEventListener("click", () => topUpCredits(amount, b));
      return b;
    })) : null) : null;

  main.className = state.user ? "main wide plans-page" : "landing plans-public";
  main.replaceChildren(
    state.user ? null : h("header", { class: "l-nav" }, h("a", { href: "/", class: "brand", "data-link": "" }, brandMark(), state.config.appName), h("nav", null, h("a", { href: "/", "data-link": "" }, "Home"), h("a", { href: "/login", "data-link": "", class: "btn small" }, "Sign in"))),
    h("div", { class: state.user ? "" : "l-wrap plans-wrap" },
      h("div", { class: "plans-head" },
        h("h2", { class: "page-title" }, state.user ? "Your monthly plan" : "Start free. Pay only for the AI you use"),
        h("p", { class: "lead" }, state.user ? "New access is sold as passes, with tokens you use when you need them." : "Buy a pass when you need one. No subscription, and nothing renews by itself."),
        d.sellPlans ? toggleEl : state.user ? h("a", { class: "btn soft", href: "/plans", "data-link": "" }, "See passes") : null),
      !d.billing ? h("div", { class: "notice info pilot-note" }, companionFace(40), h("span", null, h("b", null, "You're in the pilot. "), d.pilot ? `Every feature is unlocked and free, with ${d.pilot.courses} course upload${d.pilot.courses === 1 ? "" : "s"} and ${d.pilot.solves} Quick Solve question${d.pilot.solves === 1 ? "" : "s"} a week (you can ask for more). The plans below show what's coming.` : "Every feature is unlocked and free while we test. Plans below show what's coming.")) : null,
      yourPlan,
      credits,
      state.user ? null : publicPasses(d),
      d.sellPlans || state.user ? grid : null,
      // v2.22 every Simrah environment and the plan that fits it.
      !d.sellPlans ? null : h("section", { class: "plans-envs" }, h("h3", null, "A plan for every Simrah environment"), h("p", { class: "muted small" }, "Learners, School and JAMB/IJMB, Business, Academic Research, Studio and Professionals. Deen is free in every plan."), envPlanCards(d.plans)),
      // v1.47 everything else every plan includes (the cards above show the allowances).
      d.included?.length ? h("section", { class: "plans-included" }, h("h3", null, "Every plan includes"),
        h("div", { class: "plans-inc-grid" }, d.included.map((g) => h("div", { class: "plans-inc" }, h("b", null, g.group), h("ul", null, g.items.map((t) => h("li", null, icon("check"), t))))))) : null,
      h("div", { class: "pay-note" },
        h("p", null, icon("lock"), d.checkout ? " Secure payment by Paystack: card, bank transfer or USSD. Cancel any time from Manage payment." : " Prices in Naira. Students: ask about campus and group discounts."),
        // Signed in, the app's own footer already shows the sticker, so it isn't shown twice.
        state.user ? null : productOf(state.config.company))),
  );
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "center" });
}

/**
 * v1.41 Plans in the Android and iPhone apps. Google Play and the App Store only allow their own billing for
 * subscriptions inside an app, so the app shows the learner's plan and allowance, with no prices or ways to pay.
 */
function appPlan({ main, d, q }) {
  const cur = d.current;
  const wallet = d.wallet;
  main.className = "main plans-page";
  main.replaceChildren(
    h("h2", { class: "page-title" }, "Your plan"),
    h("div", { class: "card usage-card" },
      h("b", null, cur ? cur.name : "Free"),
      h("small", { class: "muted", style: { display: "block" } }, cur?.until ? `Runs until ${date(cur.until)}` : "Free, for as long as you like"),
      q ? h("div", { class: "usage-meters" }, allowanceMeter(q, "courses"), allowanceMeter(q, "solves")) : null),
    wallet ? h("div", { class: "card usage-card" },
      h("b", null, "Simrah AI credit"),
      h("small", { class: "muted", style: { display: "block" } }, `${naira(wallet.balanceNgn)} remaining`),
      h("p", { class: "small muted" }, `New AI work uses credit at ${wallet.creditMultiplier}× estimated provider cost. Saved lessons, cached answers and reading are free.`),
      h("p", { class: "tiny muted" }, "To add credit, open Simrah in your web browser or ask your organization to fund your seat.")) : null,
    h("p", { class: "small muted" }, "Plans can't be changed in this app. Everything your plan includes works here."));
}

/** Paystack sends the learner back here after paying: check the payment and switch the plan on. */
export async function billingReturn({ main, setTitle, query }) {
  setTitle("Payment", "/plans");
  const reference = query.get("reference") || query.get("trxref");
  const box = h("div", { class: "card pay-return" });
  main.className = "main";
  main.replaceChildren(box);
  if (!reference) return box.replaceChildren(h("h3", null, "No payment to check"), h("a", { class: "btn", href: "/plans", "data-link": "" }, "See plans"));
  const waiting = () => box.replaceChildren(h("div", { class: "boot-mark", style: { margin: "10px auto 16px" } }), h("h3", { class: "center" }, "Confirming your payment…"), h("p", { class: "muted center" }, "This takes a few seconds."));
  waiting();
  for (let i = 0; i < 8; i++) {
    let r;
    try {
      r = await api.post("/api/billing/verify", { reference }, { noOffline: true });
    } catch (e) {
      return box.replaceChildren(h("h3", null, "We couldn't confirm the payment yet"), h("p", { class: "muted" }, e.message), h("p", { class: "small muted" }, `Keep this reference: ${reference}. If money left your account, your plan switches on as soon as Paystack tells us — usually within minutes.`), h("a", { class: "btn", href: "/plans", "data-link": "" }, "Back to plans"));
    }
    if (r.status === "success") {
      await (await import("../main.js")).refreshUser().catch(() => {});
      confetti.always = true; confetti(); confetti.always = false;
      if (r.wallet != null) return box.replaceChildren(
        h("div", { class: "pay-ok" }, companionFace(72), h("h2", null, "Simrah AI credit added")),
        h("p", { class: "lead center" }, `${naira(r.amount || 0)} was added. Your balance is ${naira((Number(r.wallet) || 0) / 100)}.`),
        h("div", { class: "row wrap", style: { gap: "8px", justifyContent: "center" } }, h("a", { class: "btn", href: "/plans", "data-link": "" }, "View credit balance"), h("a", { class: "btn soft", href: "/", "data-link": "" }, "Go to the Dashboard")));
      const plans = await api.get("/api/plans").catch(() => null);
      const p = plans?.plans.find((x) => x.id === r.plan);
      return box.replaceChildren(
        h("div", { class: "pay-ok" }, companionFace(72), h("h2", null, `Welcome to ${p?.name || "your new plan"} 🎉`)),
        h("p", { class: "lead center" }, r.until ? `Thank you! Your plan is active until ${date(r.until)}, and renews by itself.` : "Thank you! Your plan is active."),
        p ? h("ul", { class: "pay-list" }, p.features.slice(0, 4).map((f) => h("li", null, icon("check"), f))) : null,
        h("div", { class: "row wrap", style: { gap: "8px", justifyContent: "center" } }, h("a", { class: "btn", href: "/new", "data-link": "" }, icon("upload"), "Build a course"), h("a", { class: "btn soft", href: "/", "data-link": "" }, "Go to the Dashboard")));
    }
    if (["failed", "abandoned", "reversed"].includes(r.status)) {
      return box.replaceChildren(h("h3", null, r.status === "abandoned" ? "Payment not completed" : "The payment didn't go through"), h("p", { class: "muted" }, "Nothing was charged. You can try again, or choose another way to pay on Paystack's page."), h("a", { class: "btn", href: "/plans", "data-link": "" }, "Back to plans"));
    }
    await new Promise((ok) => setTimeout(ok, 2500));
  }
  box.replaceChildren(h("h3", null, "Still waiting for Paystack"), h("p", { class: "muted" }, `Your bank hasn't confirmed yet. Your plan switches on by itself as soon as it does. Reference: ${reference}`), h("button", { class: "btn", type: "button", onclick: () => go(location.pathname + location.search, { replace: true }) }, "Check again"));
}
