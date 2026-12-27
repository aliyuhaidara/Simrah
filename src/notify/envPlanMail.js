// v2.30 The email (and inbox note) a Research or Business user gets when they subscribe, renew or are given a plan:
// the plan, how long it runs, and every benefit it includes. Also used by the separate v2 business layer, through
// globalThis.__simrahEnvMail (set below), when a business payment is verified or an administrator assigns a plan.
import { sendOrQueue } from "./outbox.js";
import { config } from "../config.js";
import { db } from "../db.js";
import { letter } from "./letter.js";
import { mailEnabled, sendMail } from "./mailer.js";
import { notifyUser } from "../inbox.js";
import { researchPlans } from "../researchPlans.js";

const day = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
const naira = (n) => `₦${Number(n || 0).toLocaleString("en-NG")}`;

export const BUSINESS_FEATURE_NAMES = {
  invoices: "Invoices, receipts and quotations with your letterhead and signature", cashbook: "Cashbook: money in and out, with daily totals", customers: "Customer records and statements",
  inventory: "Products and stock levels", marketing: "Marketing Studio: campaigns in five formats", insights: "Business insights and reports", flyer_studio: "Brand Studio: logo, letterhead, business card, seal and flyers",
  letterhead: "Letterhead and letters, signed", tasks: "Tasks, team members and approvals", ad_video: "Advert videos", signature: "Signatures and company stamp on documents",
  bank_reconcile: "Bank statement reconciliation", ngo_tools: "NGO and project tools", documents: "Document storage", ai_tools: "Simrah's business AI: writing, designs and advice",
};
const BUSINESS_TIERS = {
  starter: { name: "Business Starter", features: ["invoices", "cashbook", "customers"] },
  growth: { name: "Business Growth", features: ["invoices", "cashbook", "customers", "inventory", "marketing", "insights", "flyer_studio", "letterhead", "tasks"] },
  scale: { name: "Business Scale", features: Object.keys(BUSINESS_FEATURE_NAMES) },
};

/** The plan's name and its benefits, for research (by plan id) or business (by tier). */
export function planBenefits(env, planId) {
  if (env === "research") {
    const plans = researchPlans(), p = plans[planId];
    if (!p) return null;
    // "Everything in Scholar" is spelled out, so the email lists every benefit (without the lower plan's daily number).
    const expand = (list, seen = new Set()) => list.flatMap((b) => {
      const m = /^Everything in (.+)$/i.exec(b); const lower = m && Object.values(plans).find((x) => x.name.toLowerCase() === m[1].trim().toLowerCase());
      if (!lower || seen.has(lower.id)) return [b];
      seen.add(lower.id); return expand(lower.benefits.filter((x) => !/requests a day/i.test(x)), seen);
    });
    return { name: `Simrah Research ${p.name}`, benefits: [...new Set(expand(p.benefits))], price: p.price, link: "/research/plans" };
  }
  const t = BUSINESS_TIERS[String(planId || "").replace(/^biz-|-(month|year)$/g, "")] || BUSINESS_TIERS.starter;
  return { name: t.name, benefits: [...t.features.map((f) => BUSINESS_FEATURE_NAMES[f]), "My Deen: prayer times, the Qur'an and daily faith", "Every Simrah feature your administrator has opened to business accounts"], link: "/business/plans" };
}

export function envPlanMail(user, env, planId, { until = null, by = "payment", renewal = false, amount = null } = {}) {
  const p = planBenefits(env, planId); if (!p) return null;
  const first = String(user.name || "").trim().split(/\s+/)[0] || "there";
  const title = renewal ? `Your ${p.name} plan is renewed` : `Welcome to ${p.name}, ${first}`;
  const lines = [
    renewal ? `Thank you, ${first}. Your ${p.name} plan has renewed${until ? ` and now runs to ${day(until)}` : ""}.`
      : by === "admin" ? `Good news: your ${config.appName} account now has the ${p.name} plan${until ? `, until ${day(until)}` : ""}.`
      : `Thank you, ${first}. Your payment${amount ? ` of ${naira(amount)}` : ""} went through and your ${p.name} plan is active${until ? ` until ${day(until)}` : ""}.`,
    env === "research" ? "Your free-trial notice is gone, and every research tool in your plan is ready." : "Your trial notice is gone, and every business tool in your plan is ready.",
    { heading: "Everything your plan includes" },
    ...p.benefits.map((x) => `• ${x}`),
    "Open the app and carry on where you left off.",
  ];
  const link = (config.origin || "") + p.link;
  return {
    to: user.email, subject: title,
    text: [title, ...lines.map((l) => (l.heading ? `\n${l.heading}` : l)), link].filter(Boolean).join("\n\n"),
    html: letter({ title, lines, link, label: "See my plan", tone: "success", note: `You get this email because your ${config.appName} plan changed. Questions? Reply to this email.`, facts: [["Plan", p.name], ["Active until", until ? day(until) : ""], amount ? ["Paid", naira(amount)] : null].filter(Boolean) }),
  };
}

/** Sends the email and an inbox note. Never throws. */
export async function sendEnvPlanMail({ userId, env, planId, until = null, by = "payment", renewal = false, amount = null }) {
  try {
    const user = db.get("SELECT id, name, email FROM users WHERE id=?", userId);
    if (!user) return false;
    const m = envPlanMail(user, env, planId, { until, by, renewal, amount });
    if (!m) return false;
    notifyUser(user.id, { kind: "billing", title: m.subject, body: until ? `Active until ${day(until)}. Tap to see everything your plan includes.` : "Tap to see everything your plan includes.", url: planBenefits(env, planId).link }, { email: false }).catch(() => {});
    if (!mailEnabled() || !user.email) return false;
    await sendOrQueue(m, { userId: user.id, category: "account", priority: 2, expiresIn: 172_800_000 }); // v2.98 kept and tried again if the mail server is busy
    return true;
  } catch (e) { console.error("[env-plan-mail]", e.message); return false; }
}

// The v2 business layer runs in its own module graph and database; it reaches this through a global, like
// globalThis.__simrahEnvApps.
globalThis.__simrahEnvMail = (args) => sendEnvPlanMail(args);
