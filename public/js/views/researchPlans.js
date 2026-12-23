// v2.30 Research plans: the free trial, the plan in force (with its icon), and the three plans with every
// benefit. Paying is a prepaid month or year through Paystack; coming back here confirms the payment.
import { api } from "../api.js";
import { h, icon, toast } from "../ui.js";
import { forgetResearchAccess } from "./researchShell.js";

const naira = (n) => `₦${Number(n || 0).toLocaleString("en-NG")}`;
const day = (iso) => new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" });
export const planBadge = (p, size = "") => h("span", { class: "rpl-badge " + size, style: p?.color ? { "--rp": p.color } : null, "aria-hidden": "true" }, icon(p?.icon || "crown"));

export async function researchPlans({ main, setTitle }) {
  setTitle("Research passes");
  main.className = "main rs-main rpl";
  const q = new URLSearchParams(location.search), ref = q.get("reference") || q.get("trxref");
  if (ref && !/^lws_pass_/.test(ref)) {
    history.replaceState(history.state, "", location.pathname);
    main.replaceChildren(h("div", { class: "rs-working" }, h("span", { class: "rs-dots3" }, h("i"), h("i"), h("i")), "Confirming your payment…"));
    try {
      const r = await api.post("/api/research/plans/verify", { reference: ref });
      forgetResearchAccess();
      toast(r.status === "success" ? "Payment confirmed. Your plan is active, and we've emailed you what it includes." : r.status === "pending" ? "Your payment is still being confirmed. This page updates when it is done." : "That payment didn't go through. You haven't been charged.");
    } catch (e) { toast(e.message); }
  }
  // v2.97 passes, unless the administrator also sells the older research plans or this person still has one
  { const box = h("div"); main.replaceChildren(box); try { await (await import("./passes.js")).passPage(box, { onChange: forgetResearchAccess }); } catch (e) { box.replaceChildren(h("p", { class: "rs-ai-err" }, e.message)); } main = h("div", { class: "stack" }); box.after(main); }
  let d;
  try { d = await api.get("/api/research/plans"); } catch (e) { main.replaceChildren(h("p", { class: "rs-ai-err" }, e.message)); return; }
  const a = d.access, plans = d.plans || [];
  if (!d.sellPlans && !(a.subscription?.active)) return main.remove();
  let interval = "month";
  const current = a.subscription?.active ? plans.find((p) => p.id === a.subscription.plan) || { name: a.subscription.name, icon: a.subscription.icon, color: a.subscription.color, benefits: [] } : null;

  const status = a.exempt ? h("section", { class: "rpl-status ok" }, planBadge({ icon: "shield" }), h("div", null, h("b", null, "Full access"), h("small", null, "Your account has every research tool without a plan (administrator or unlimited access).")))
    : current ? h("section", { class: "rpl-status ok" }, planBadge(current, "big"), h("div", null, h("small", null, "Your plan"), h("b", null, current.name), h("small", null, `Active until ${day(a.subscription.until)}${a.subscription.source === "admin" ? " · given by Simrah" : ""}`)))
    : a.trial?.active ? h("section", { class: "rpl-status trial" }, planBadge({ icon: "clock", color: "#0b6fae" }, "big"), h("div", null, h("small", null, "Free trial"), h("b", null, (a.trial.daysLeft <= 1 ? `${a.trial.hoursLeft || 1} hour${(a.trial.hoursLeft || 1) === 1 ? "" : "s"} left` : `${a.trial.daysLeft} days left`)), h("small", null, `Every research tool is open until ${day(a.trial.endsAt)}. Choose a plan any time; your trial notice disappears once you subscribe.`)))
    : h("section", { class: "rpl-status ended" }, planBadge({ icon: "lock", color: "#b42318" }, "big"), h("div", null, h("small", null, "Free trial ended"), h("b", null, "Choose a plan to continue"), h("small", null, "Your projects are safe: you can still open and export them. Simrah's research tools need a plan.")));

  const seg = h("div", { class: "rx-switch rpl-seg", role: "tablist" });
  const grid = h("div", { class: "rpl-grid" });
  const drawSeg = () => seg.replaceChildren(...[["month", "Monthly"], ["year", "Yearly · 2 months free"]].map(([k, l]) => h("button", { type: "button", role: "tab", "aria-selected": String(interval === k), class: interval === k ? "on" : "", onclick: () => { interval = k; drawSeg(); drawGrid(); } }, l)));
  const drawGrid = () => grid.replaceChildren(...plans.map((p) => {
    const mine = current && a.subscription.plan === p.id;
    const price = interval === "year" ? p.yearly : p.price;
    const buy = h("button", { class: "btn big block" + (p.highlight ? "" : " soft"), type: "button", disabled: a.exempt }, mine ? `Extend ${p.name}` : `Choose ${p.name}`);
    buy.addEventListener("click", async () => {
      if (!d.checkout) { toast("Online payment isn't set up yet. Contact Simrah support and we'll activate your plan."); location.href = "/support"; return; }
      buy.disabled = true;
      try { const r = await api.post("/api/research/plans/checkout", { plan: p.id, interval }); location.href = r.url; }
      catch (e) { toast(e.message); buy.disabled = false; }
    });
    return h("article", { class: "rpl-card" + (p.highlight ? " hot" : "") + (mine ? " mine" : ""), style: { "--rp": p.color } },
      p.highlight ? h("span", { class: "rpl-flag" }, "Most chosen") : d.recommended === p.id ? h("span", { class: "rpl-flag soft" }, "Suits your level") : null,
      h("div", { class: "rpl-head" }, planBadge(p), h("div", null, h("b", null, p.name), h("small", null, p.tagline))),
      h("p", { class: "rpl-price" }, h("strong", null, naira(price)), h("span", null, interval === "year" ? " a year" : " a month")),
      h("p", { class: "rpl-calls" }, icon("sparkle"), `${p.dailyCalls.toLocaleString("en-NG")} research requests a day`),
      h("ul", { class: "rpl-list" }, ...p.benefits.map((b) => h("li", null, icon("check"), h("span", null, b)))),
      mine ? h("p", { class: "rpl-mine" }, icon("check"), "Your current plan") : null, buy);
  }));
  drawSeg(); drawGrid();
  main.replaceChildren(status,
    current?.benefits?.length ? h("section", { class: "rpl-have" }, h("h3", null, "What your plan includes"), h("ul", { class: "rpl-list" }, ...current.benefits.map((b) => h("li", null, icon("check"), h("span", null, b))))) : null,
    ...(!d.sellPlans ? [] : [h("div", { class: "rpl-top" }, h("h2", null, current ? "Change or extend your plan" : "Choose your plan"), seg), grid,
    h("p", { class: "small muted" }, `Prepaid: a month or a year, with no automatic renewal. Every new researcher gets a free trial (${d.trialDays} day${d.trialDays === 1 ? "" : "s"}). When you subscribe we email you everything your plan includes.`)]));
}
