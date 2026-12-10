// v2.22 Plans for every Simrah environment, shown on the Plans page and the homepage. Prices come from what the
// server actually charges: learner plans from /api/plans (Administration → App settings → Plans), Business tiers from
// the Business workspace (₦2,500 / ₦6,500 / ₦15,000 a month), Research plans (v2.30) from Administration → Research.
import { h, icon } from "./ui.js";

const naira = (n) => (n == null ? "Contact us" : n === 0 ? "Free" : `₦${Number(n).toLocaleString("en-NG")}`);

export const ENV_PLANS = [
  { id: "learners", icon: "library", tone: "learn", name: "Learners", lead: "Students and lifelong learners", plans: ["free", "plus"],
    points: ["Turn any notes into lessons, quizzes and flashcards", "Lessons with labelled diagrams", "Studio: Coding and Image Studio", "My Deen, the Qur'an and the hadith library"], cta: ["/plans", "See learner plans"] },
  { id: "school", icon: "school", tone: "school", name: "School, JAMB & IJMB", lead: "JSS, SS, JAMB UTME and IJMB A-Level", plans: ["school"],
    points: ["Every subject, BECE, WAEC, NECO and JAMB", "IJMB A-Level section with mocks and points", "Practical Hub: real lab diagrams and a phone lab bench", "Certificates you can share"], cta: ["/school", "Open the School hub"] },
  { id: "business", icon: "briefcase", tone: "biz", name: "Business", lead: "Business owners, shops and NGOs", business: [["Starter", 2500], ["Growth", 6500], ["Scale", 15000]],
    points: ["Invoices, receipts, cashbook and customers", "Executive overview: KPIs, goals and usage", "Templates: pitch deck, SOP, cashflow, proposal, contract", "Assets hub, Brand Studio, Deen and every allowed Simrah feature"], cta: ["/business/plans", "Business plans"] },
  { id: "research", icon: "flask", tone: "research", name: "Academic Research", lead: "Undergraduates, postgraduates and academics · free trial", business: [["Scholar", 4000], ["Postgraduate", 8000], ["Faculty", 15000]],
    points: ["Gap Finder: upload papers, find their weaknesses and gaps", "Ask your library: answers from your own papers", "Every step from topic to defence, with real Word export", "Deen and Studio from the app switcher"], cta: ["/research/plans", "Research plans"] },
  { id: "studio", icon: "palette", tone: "studio", name: "Studio", lead: "Makers, creators and developers", plans: ["plus", "pro"],
    points: ["Coding Studio with live preview and a tutor", "Image Studio: generate, edit, enhance", "Video Studio when switched on", "Each image or video shows its price first"], cta: ["/studio", "Open Studio"] },
  { id: "professional", icon: "trend", tone: "pro", name: "Professionals", lead: "Certifications and promotion exams", plans: ["pro", "team"],
    points: ["Promotion exam prep with CBT mocks", "Career tools, CV Studio and jobs", "Video Studio and the full Studio", "Teams: seats, a portal and certificates"], cta: ["/plans", "Professional plans"] },
];

/** The environment cards. `plans` is the /api/plans list (optional: prices show when it's given). */
export function envPlanCards(plans = []) {
  const byId = Object.fromEntries((plans || []).map((p) => [p.id, p]));
  return h("div", { class: "env-plans" }, ENV_PLANS.map((e) => {
    const prices = e.business
      ? e.business.map(([n, m]) => h("span", { class: "env-price" }, h("b", null, naira(m)), h("small", null, `${n} / month`)))
      : (e.plans || []).map((id) => byId[id]).filter(Boolean).map((p) => h("span", { class: "env-price" }, h("b", null, p.contact ? "Contact us" : naira(p.price)), h("small", null, `${p.name}${p.price ? " / month" : ""}`)));
    return h("article", { class: `env-card tone-${e.tone}`, id: `env-${e.id}` },
      h("div", { class: "env-head" }, h("span", { class: "env-ic" }, icon(e.icon)), h("span", null, h("b", null, e.name), h("small", null, e.lead))),
      prices.length ? h("div", { class: "env-prices" }, prices) : null,
      h("ul", null, e.points.map((t) => h("li", null, icon("check"), t))),
      h("a", { class: "btn soft small", href: e.cta[0], "data-link": "" }, e.cta[1], icon("next")));
  }));
}
