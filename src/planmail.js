import { sendOrQueue } from "./notify/outbox.js";
import { config } from "./config.js";
import { db } from "./db.js";
import { getPlans } from "./plans.js";
import { letter } from "./notify/letter.js";
import { mailEnabled, sendMail } from "./notify/mailer.js";

/*
 * v1.17: an email to the learner whenever their plan is upgraded, whether they paid for it or an administrator set it.
 * It names the plan, how long it runs and what it now includes. Moving down to Starter sends nothing.
 */
const day = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
const n = (v) => Number(v || 0).toLocaleString("en-NG");

export function planMail(user, planId, { until = null, renewal = false, by = "payment" } = {}) {
  const plan = getPlans()[planId];
  if (!plan) return null;
  const first = String(user.name || "").trim().split(/\s+/)[0] || "there";
  const a = plan.allow || {};
  const school = (user.profile && JSON.parse(user.profile || "{}")?.role === "secondary") || planId === "school";
  const included = [
    a.courses ? `${n(a.courses)} course uploads a month` : null,
    a.solves ? `${n(a.solves)} Quick Solve questions a month` : null,
    a.past ? `${n(a.past)} sets of past questions a month` : null,
    school && a.school ? `${n(a.school)} school subjects a month` : null,
    a.assistantDay ? `${n(a.assistantDay)} questions to ${config.assistantName} a day` : null,
    a.deenDay ? `My Deen with ${n(a.deenDay)} questions about Islam a day${a.deenNote ? " and a daily hadith with a note for you" : ""}` : null,
    ...(plan.extras || []).filter((x) => !/^Everything in/i.test(x)),
  ].filter(Boolean);
  const title = renewal ? `Your ${plan.name} plan is renewed` : `Welcome to ${plan.name}, ${first}`;
  const lines = [
    renewal ? `Thank you, ${first}. Your ${plan.name} plan has renewed${until ? ` and now runs to ${day(until)}` : ""}.`
      : by === "admin" ? `Good news: your ${config.appName} account has been upgraded to ${plan.name}${until ? `, until ${day(until)}` : ""}.`
      : `Thank you, ${first}. Your payment went through and your account is now on ${plan.name}${until ? `, until ${day(until)}` : ""}.`,
    { heading: "What you have now" },
    ...included.map((x) => `• ${x}`),
    `Everything is ready in the app. Open it and keep going.`,
  ];
  const link = config.origin ? `${config.origin}/plans` : "";
  return {
    to: user.email,
    subject: title,
    text: [title, ...lines.map((l) => (l.heading ? `\n${l.heading}` : l)), link].filter(Boolean).join("\n\n"),
    html: letter({ title, lines, link, label: "See my plan", note: `You get this email because your ${config.appName} plan changed. Questions? Reply to this email.` }),
  };
}

/** Sends the email if the plan is a paid one and email is set up. Never throws. */
export async function sendPlanMail(userId, planId, opts = {}) {
  try {
    if (!planId || planId === "free" || !mailEnabled()) return false;
    const user = db.get("SELECT id, name, email, profile FROM users WHERE id=?", userId);
    const m = user && planMail(user, planId, opts);
    if (!m) return false;
    await sendOrQueue(m, { userId: userId, category: "account", priority: 2, expiresIn: 172_800_000 }); // v2.98 kept and tried again if the mail server is busy
    return true;
  } catch (e) {
    console.error("[plan-mail]", e.message);
    return false;
  }
}
