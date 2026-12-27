// v2.97 The one plans page, the same for Learn, Research and Business: your balance, the passes, what is free, and what
// tokens were used for. (Older monthly plans keep their page at /plans?monthly=1 for people who still have one.)
import { api } from "../api.js";
import { confetti, h, icon, toast } from "../ui.js";
import { balanceCard, cantBuy, confirmPayment, day, naira, packList, tokens } from "../passes.js";

const OPENS = {
  learn: ["Longer and more chats with Simrah, with files, photos and web answers", "New lessons and quizzes from your own notes", "Quick Solve, past questions, translation and recordings", "Every subject and lesson with no time limit"],
  research: ["Simrah's research chat with no daily count", "Reviews, gap finding, critiques and the paper writer", "Reading photos and PDFs you upload", "Every project step from topic to defence"],
  business: ["Simrah's business help with no daily count", "Pictures, adverts and videos for your business", "Letterheads, signing, approvals, marketing and bank statements", "Your team's requests use your tokens"],
};
const FREE = {
  learn: (d) => [d.role === "secondary" && d.school.on ? `Every lesson already written, for all subjects: ${d.school.dayMinutes} minutes a day, up to ${Math.round(d.school.weekMinutes / 6) / 10} hours a week` : "Studying everything you've already built, with no limit", "A daily allowance of questions to Simrah", "Every tool that doesn't use AI: calculators, planners, documents, scanner, games", "Faith, messages and calls"],
  research: (d) => [`${d.free.research} research requests a day`, "Projects, reading lists, citations, notes and exports", "Every research calculator and table"],
  business: (d) => [`${d.free.business} requests to Simrah a day`, "Invoices, receipts, cashbook, customers, stock and tasks", "Everything you've saved, always"],
};
const KIND = { buy: "plus", gift: "sparkle", refund: "refresh", expire: "clock", adjust: "sliders" };
const list = (items) => h("ul", { class: "ap-list" }, items.map((t) => h("li", null, icon("check"), h("span", null, t))));

/** Fills `box` with the page. Business shows it inside its own workspace. */
export async function passPage(box, { onChange } = {}) {
  const say = (t) => box.replaceChildren(h("div", { class: "ap" }, h("p", { class: "ap-wait", role: "status" }, t)));
  const paid = await confirmPayment(say);
  if (paid?.ok) { confetti.always = true; confetti(); confetti.always = false; onChange?.(); }
  const draw = async () => {
    const d = await api.get("/api/passes", { noOffline: true });
    const again = () => { onChange?.(); draw().catch((e) => toast(e.message)); };
    const use = d.use.slice(0, 7), most = Math.max(1, ...use.map((x) => x.tokens));
    box.replaceChildren(h("div", { class: "ap" },
      paid ? h("p", { class: `notice ${paid.ok ? "good" : "info"}`, role: "status" }, paid.ok ? `Payment received. ${tokens(paid.added)} tokens added${paid.carried ? `, and ${tokens(paid.carried)} carried over` : ""}.` : paid.text) : null,
      balanceCard(d),
      d.older ? h("p", { class: "notice info small" }, `Your ${d.older.name} plan is still on${d.older.until ? ` until ${day(d.older.until)}` : ""}${d.older.renews && d.older.manage ? " and renews by itself" : ""}. `, d.older.manage ? h("a", { href: "/plans?monthly=1", "data-link": "" }, "Manage it") : null) : null,
      d.lessons ? h("section", { class: "ap-time" }, icon("clock"), h("div", null, h("b", null, d.lessons.over ? "Today's free lesson time is used" : `${d.lessons.leftMinutes} minutes of free lessons left today`), h("small", null, `${d.lessons.usedWeek} of ${d.lessons.weekMinutes} minutes used this week. A pass has no time limit.`))) : null,
      ...(d.inApp ? [] : [h("header", { class: "ap-head" }, h("h2", null, d.pass ? "Add more tokens" : "Pay only for the AI you use"), h("p", null, d.pass ? "They're added to what you have." : "Buy tokens when you need them. No subscription, and nothing renews by itself.")), cantBuy(d), packList(d, again)]),
      h("div", { class: "ap-two" },
        h("section", null, h("h3", null, "Free, always"), list(FREE[d.env](d))),
        h("section", null, h("h3", null, "With a pass"), list(OPENS[d.env]))),
      h("details", { class: "ap-how" }, h("summary", null, "How tokens work"),
        h("p", null, "Tokens are small pieces of text. Your question and Simrah's answer are both counted, so a short question costs little and a long document costs more. If an answer fails, it costs nothing; if you stop one, only what was written counts. Pictures, recordings and videos cost more than text."),
        h("p", null, `Unused tokens end with the pass, but buying again before it ends, or up to ${d.graceHours} hours after, carries them all over. You can hold up to ${tokens(d.maxHold)}.`),
        h("p", null, `These tokens work in ${d.envName}. Learn, Research and Business each have their own.`)),
      d.others.length ? h("p", { class: "notice info small" }, d.others.map((o) => `You also have ${tokens(o.tokens)} ${o.name} tokens until ${day(o.until)}. They work when your account is set to ${o.name}.`).join(" ")) : null,
      use.length ? h("section", null, h("h3", null, "Tokens used"), h("ul", { class: "ap-use" }, use.map((x) => h("li", null, h("span", null, new Date(x.day + "T12:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })), h("span", { class: "ap-bar", "aria-hidden": "true" }, h("i", { style: { width: `${Math.max(2, (x.tokens / most) * 100)}%` } })), h("b", null, x.tokens.toLocaleString("en-NG")))))) : null,
      d.history.length ? h("section", null, h("h3", null, "History"), h("ul", { class: "ap-hist" }, d.history.map((x) => h("li", null, h("span", { class: "ap-hic" }, icon(KIND[x.kind] || "plus")), h("span", { class: "grow" }, h("b", null, x.title), h("small", null, `${day(x.at)}${x.naira ? ` · ${naira(x.naira)}` : ""}`)), h("b", { class: x.tokens < 0 ? "out" : "in" }, `${x.tokens < 0 ? "−" : "+"}${tokens(Math.abs(x.tokens))}`))))) : null,
      d.inApp ? null : h("p", { class: "small muted" }, icon("lock"), " Secure payment by Paystack: card, bank transfer or USSD.")));
  };
  await draw();
}
export async function passesView({ main, setTitle }) {
  setTitle?.("Plans", "/me"); main.className = "main ap-page";
  const box = h("div"); main.replaceChildren(box); await passPage(box);
}
/** Signed out: the prices for all three, plainly. */
export function publicPasses(d) {
  const E = [["learn", "library", "Learn", "Students and professionals"], ["research", "flask", "Research", "Projects, theses and papers"], ["business", "briefcase", "Business", "Shops, services and NGOs"]];
  return h("div", { class: "ap ap-public" }, E.map(([id, ic, name, who]) => h("article", { class: "ap-pack" }, h("div", { class: "ap-pack-h" }, h("h3", null, icon(ic), name)), h("p", { class: "ap-ans" }, who),
    h("ul", { class: "ap-rows" }, (d.passes[id] || []).map((x) => h("li", null, h("span", null, h("b", null, x.name), h("small", null, `${tokens(x.tokens)} tokens, ${x.days} days`)), h("b", null, naira(x.price))))),
    list(FREE[id]({ free: d.free, school: d.free.school, role: "" }).slice(0, 2)), h("a", { class: "btn block" + (id === "learn" ? "" : " soft"), href: "/join", "data-link": "" }, "Start free"))));
}
