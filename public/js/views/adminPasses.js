// v2.97 Administration → Plans & prices → AI passes: prices, limits, giving tokens, and whether passes make money.
import { api } from "../api.js";
import { h, icon, toast } from "../ui.js";
import { day, naira, tokens } from "../passes.js";

const KIND = { buy: "Bought", gift: "Given", refund: "Refunded", expire: "Ended", adjust: "Corrected" };
export async function adminPasses({ main, setTitle, query }) {
  setTitle("AI passes", "/admin");
  const load = async () => {
    const d = await api.get("/api/admin/passes", { noOffline: true }), s = d.settings;
    const save = async (b, btn) => { if (btn) btn.disabled = true; try { await api.put("/api/admin/passes", b); toast("Saved."); await load(); } catch (e) { toast(e.message); if (btn) btn.disabled = false; } };
    const num = (label, value, extra = {}) => { const i = h("input", { class: "input", inputmode: "numeric", value: Number(value).toLocaleString("en-NG"), ...extra }); return { i, el: h("label", { class: "field" }, h("span", null, label), i) }; };
    const sw = (label, note, on, set) => { const c = h("input", { type: "checkbox", checked: on }); c.addEventListener("change", () => save(set(c.checked))); return h("label", { class: "switch-row" }, h("span", null, h("b", null, label), h("small", null, note)), h("span", { class: "switch" }, c, h("i"))); };
    const packEdit = (env, p) => {
      const price = num("Price (₦)", p.price), tok = num("Tokens", p.tokens), days = num("Days", p.days), on = h("input", { type: "checkbox", checked: p.on, "aria-label": `${p.name} on sale` });
      const b = h("button", { class: "btn small", type: "button", onclick: () => save({ packs: { [env]: { [p.id]: { price: price.i.value, tokens: tok.i.value, days: days.i.value, on: on.checked } } } }, b) }, "Save");
      return h("div", { class: "ap-edit" }, h("div", { class: "row between" }, h("b", null, p.name), h("label", { class: "ap-on" }, on, " On sale")), h("div", { class: "ap-edit-f" }, price.el, tok.el, days.el), b);
    };
    const who = h("input", { class: "input", type: "email", placeholder: "Email address", "aria-label": "Email address", value: query?.get("give") || "" }), env = h("select", { class: "input", "aria-label": "Where the tokens work" }, h("option", { value: "" }, "Where their account is"), d.envs.map((e) => h("option", { value: e.env }, e.name)));
    const much = num("Tokens (minus takes back)", 100000), for_ = num("Days", 7), why = h("input", { class: "input", placeholder: "Reason (they see this)", maxlength: 120, "aria-label": "Reason" });
    const give = h("button", { class: "btn", type: "button", onclick: async () => { give.disabled = true; try { const r = await api.post("/api/admin/passes/give", { user: who.value.trim(), env: env.value, tokens: much.i.value, days: for_.i.value, note: why.value }); toast(`${r.name} now has ${tokens(r.tokens)} tokens.${r.elsewhere ? " They work when the account is set to that environment." : ""}`); await load(); } catch (e) { toast(e.message); give.disabled = false; } } }, "Give tokens");
    const lim = { margin: num("Lowest profit (% of the price)", s.margin), graceHours: num("Hours after a pass ends when tokens can still carry over", s.graceHours), maxHold: num("Most tokens one person can hold", s.maxHold), researchFree: num("Free research requests a day", s.researchFree), businessFree: num("Free business requests a day", s.businessFree), businessTrialDay: num("Business requests a day during the free trial", s.businessTrialDay) };
    const sd = num("Minutes a day", s.school.dayMinutes), sw7 = num("Minutes a week", s.school.weekMinutes);
    const saveLim = h("button", { class: "btn", type: "button", onclick: () => save(Object.fromEntries(Object.entries(lim).map(([k, v]) => [k, v.i.value])), saveLim) }, "Save limits"), saveSch = h("button", { class: "btn", type: "button", onclick: () => save({ school: { dayMinutes: sd.i.value, weekMinutes: sw7.i.value } }, saveSch) }, "Save time");
    // v2.98 how many tokens one AI credit (one naira) is worth, and what that makes of each pass.
    const rateRow = (e) => {
      const r = num(`${e.name}: tokens for 1 AI credit`, s.rate[e.env]), out = h("p", { class: "small muted", role: "status" });
      const base = e.packs.reduce((a, b) => (b.price < a.price ? b : a)), was = base.tokens / base.price;
      const draw = () => { const n = Number(String(r.i.value).replace(/[,\s]/g, "")); out.textContent = n >= 10 ? e.packs.map((p) => `${p.name} ${naira(p.price)}: ${tokens(Math.round((p.price * n * Math.max(1, p.tokens / p.price / was)) / 1000) * 1000)}`).join(" · ") : "Type a number from 10."; };
      r.i.addEventListener("input", draw); draw();
      return { env: e.env, i: r.i, el: h("div", { class: "ap-edit" }, r.el, out) };
    }, rates = d.envs.map(rateRow);
    const fill = h("input", { type: "checkbox", checked: true });
    const saveRate = h("button", { class: "btn", type: "button", onclick: () => save({ rate: Object.fromEntries(rates.filter((r) => Number(r.i.value.replace(/[,\s]/g, "")) !== s.rate[r.env]).map((r) => [r.env, r.i.value])), fill: fill.checked }, saveRate) }, "Save tokens per credit");
    main.replaceChildren(h("div", { class: "ap ap-admin" },
      !d.paystack ? h("p", { class: "notice" }, "Paystack isn't connected, so nobody can pay by card yet. You can still give tokens.") : !d.billing ? h("p", { class: "notice info" }, "Learners aren't charged yet (pilot). Research and Business passes are on sale; Learn passes start when you switch charging on.") : null,
      h("section", { class: "card" }, h("h3", null, `Last ${d.days} days`), h("div", { class: "table-wrap" }, h("table", { class: "ap-table" }, h("thead", null, h("tr", null, ["", "Active", "Sold", "Income", "Tokens used", "AI cost", "Per 1,000 tokens"].map((x) => h("th", null, x)))),
        h("tbody", null, d.envs.map((e) => h("tr", null, h("th", null, e.name), h("td", null, e.active), h("td", null, e.sold), h("td", null, naira(e.income)), h("td", null, tokens(e.used)), h("td", null, naira(e.cost)), h("td", null, `₦${e.price1k}`)))))),
        h("p", { class: "small muted" }, "Income is before Paystack's fee. The cost counts tokens given free too.")),
      h("section", { class: "card" }, h("h3", null, "Give tokens"), h("div", { class: "stack" }, who, env, h("div", { class: "ap-edit-f two" }, much.el, for_.el), why, give)),
      h("section", { class: "card" }, h("h3", null, "Tokens per AI credit"), h("p", { class: "small muted" }, "One AI credit is one naira. Set how many tokens it gives in each place. The line under each box shows what every pass would then hold; longer passes keep their extra."), rates.map((r) => r.el),
        h("label", { class: "switch-row" }, h("span", null, h("b", null, "Update the passes too"), h("small", null, "Changes what new buyers get. Tokens people already have stay as they are.")), h("span", { class: "switch" }, fill, h("i"))), saveRate),
      ...d.envs.map((e) => h("section", { class: "card" }, h("h3", null, `${e.name} passes`), h("p", { class: "small muted" }, e.for), e.packs.map((p) => packEdit(e.env, p)))),
      h("section", { class: "card" }, h("h3", null, "Limits and profit"), h("p", { class: "small muted" }, "The lowest profit is kept on every answer. If a model costs too much for the token price, the answer takes more tokens."), h("div", { class: "stack" }, Object.values(lim).map((x) => x.el), saveLim)),
      h("section", { class: "card" }, h("h3", null, "Free lessons for secondary students"), sw("Limit lesson time", "Lessons already written stay free. Off means no time limit.", s.school.on, (on) => ({ school: { on } })), h("div", { class: "ap-edit-f two" }, sd.el, sw7.el), saveSch),
      h("section", { class: "card" }, h("h3", null, "Older monthly plans"), sw("Also sell monthly plans", "People who already pay keep their plan either way.", s.sellPlans, (sellPlans) => ({ sellPlans }))),
      d.people.length ? h("section", { class: "card" }, h("h3", null, "Active passes"), h("ul", { class: "ap-hist" }, d.people.map((p) => h("li", null, h("span", { class: "grow" }, h("b", null, p.name), h("small", null, `${d.envs.find((e) => e.env === p.env)?.name}, until ${day(p.until)}`)), h("b", null, tokens(p.tokens)))))) : null,
      d.recent.length ? h("section", { class: "card" }, h("h3", null, "Every movement"), h("ul", { class: "ap-hist" }, d.recent.map((x) => h("li", null, h("span", { class: "grow" }, h("b", null, x.who), h("small", null, `${KIND[x.kind] || x.kind}: ${x.title} · ${day(x.at)}${x.naira ? ` · ${naira(x.naira)}` : ""}`)), h("b", { class: x.tokens < 0 ? "out" : "in" }, `${x.tokens < 0 ? "−" : "+"}${tokens(Math.abs(x.tokens))}`))))) : null));
  };
  await load();
}
