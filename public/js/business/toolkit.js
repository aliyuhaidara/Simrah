// Business toolkit v2.3: local-first tools that work fully offline (data lives in this device's IndexedDB,
// scoped to the signed-in account). Each tool is a small page; business.js routes to them through `toolkit()`.
import { h, icon } from '../ui.js';

export const KIT = [
  ["daylog", "Daily sales & expenses", "Log the day, see profit and a weekly chart", "chart"],
  ["pricing", "Pricing & margin", "Cost, markup, VAT and the price to charge", "calc"],
  ["breakeven", "Break-even", "How much you must sell to cover your costs", "target"],
  ["goals", "Goals & targets", "Monthly sales target with a live progress bar", "flag"],
  ["ledger", "Debts & credit book", "Who owes you, who you owe, with reminders", "book"],
  ["reminders", "Payment reminders", "Polite WhatsApp or SMS messages in one tap", "chat"],
];

const ngn = (n) => "₦" + Math.round(Number(n) || 0).toLocaleString("en-NG");
const num = (v) => { const n = Number(String(v).replace(/[,₦\s]/g, "")); return Number.isFinite(n) ? n : 0; };
const todayKey = () => new Date().toISOString().slice(0, 10);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
const inp = (attrs = {}) => h("input", { class: "bw-in", inputmode: "decimal", ...attrs });
const fld = (label, control) => h("label", { class: "bw-field" }, h("span", null, label), control);
const stat = (label, value, tone = "") => h("div", { class: "kit-stat " + tone }, h("small", null, label), h("strong", null, value));

function bars(values, labels) {
  const max = Math.max(1, ...values.map(Math.abs));
  return h("div", { class: "kit-bars", role: "img", "aria-label": "Profit for each of the last seven days" },
    values.map((v, i) => h("div", { class: "kit-bar" + (v < 0 ? " neg" : "") }, h("i", { style: { height: Math.max(4, Math.round(Math.abs(v) / max * 100)) + "%" }, title: ngn(v) }), h("small", null, labels[i]))));
}

export async function toolkit(page, { content, api, notify, title, card, action, link, editable }) {
  const back = link("All tools", "tools", "back");
  const head = (name, sub) => title(name, sub);

  if (page === "daylog") {
    const entries = (await api.all("kit:day:")).sort((a, b) => b.at - a.at);
    const kind = h("select", { class: "bw-in" }, h("option", { value: "sale" }, "Sale (money in)"), h("option", { value: "expense" }, "Expense (money out)"));
    const amount = inp({ placeholder: "0" }), note = inp({ placeholder: "What was it for?", inputmode: "text" });
    const days = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); return d; });
    const keyOf = (d) => d.toISOString().slice(0, 10);
    const net = (k) => entries.filter((e) => e.date === k).reduce((n, e) => n + (e.kind === "sale" ? e.amount : -e.amount), 0);
    const todaySales = entries.filter((e) => e.date === todayKey() && e.kind === "sale").reduce((n, e) => n + e.amount, 0);
    const todayCost = entries.filter((e) => e.date === todayKey() && e.kind === "expense").reduce((n, e) => n + e.amount, 0);
    const weekNet = days.reduce((n, d) => n + net(keyOf(d)), 0);
    content.append(head("Daily sales & expenses", "A two-tap daily record. It works offline and stays on this device."), back,
      h("div", { class: "kit-stats" }, stat("Sales today", ngn(todaySales), "good"), stat("Spent today", ngn(todayCost), "bad"), stat("Profit today", ngn(todaySales - todayCost)), stat("Last 7 days", ngn(weekNet))),
      card(h("h2", null, "Last 7 days"), bars(days.map((d) => net(keyOf(d))), days.map((d) => d.toLocaleDateString("en-NG", { weekday: "short" }).slice(0, 2)))),
      card(h("h2", null, "Add an entry"), h("div", { class: "bw-grid two" }, fld("Type", kind), fld("Amount (₦)", amount)), fld("Note", note),
        action("Save entry", async () => { editable?.(); const a = num(amount.value); if (a <= 0) throw Error("Enter an amount above zero."); const id = uid(); await api.put("kit:day:" + id, { id, kind: kind.value, amount: a, note: note.value.trim(), date: todayKey(), at: Date.now() }); notify("Saved."); location.reload(); })),
      card(h("h2", null, "Recent entries"), entries.length ? entries.slice(0, 12).map((e) => h("div", { class: "bw-row" }, h("span", null, h("b", null, e.note || (e.kind === "sale" ? "Sale" : "Expense")), h("small", null, e.date)), h("strong", { class: e.kind === "sale" ? "kit-in" : "kit-out" }, (e.kind === "sale" ? "+" : "−") + ngn(e.amount)), h("button", { type: "button", class: "kit-x", "aria-label": "Delete entry", onclick: async () => { await api.remove("kit:day:" + e.id); location.reload(); } }, "×"))) : h("p", { class: "bw-empty" }, "Nothing logged yet. Add today's first sale.")));
    return;
  }

  if (page === "pricing") {
    const cost = inp({ placeholder: "What it costs you" }), margin = inp({ placeholder: "e.g. 30", value: "30" }), vat = inp({ placeholder: "0 if none", value: "0" }), qty = inp({ placeholder: "1", value: "1" });
    const mode = h("select", { class: "bw-in" }, h("option", { value: "margin" }, "Margin (share of the selling price)"), h("option", { value: "markup" }, "Markup (added on top of cost)"));
    const out = h("div", { class: "kit-out-box", "aria-live": "polite" });
    const calc = () => {
      const c = num(cost.value), m = num(margin.value), v = num(vat.value), q = Math.max(1, num(qty.value));
      if (c <= 0) { out.replaceChildren(h("p", { class: "bw-empty" }, "Enter your cost to see the price.")); return; }
      if (mode.value === "margin" && m >= 100) { out.replaceChildren(h("p", { class: "bw-empty" }, "A margin must be below 100%.")); return; }
      const price = mode.value === "margin" ? c / (1 - m / 100) : c * (1 + m / 100), withVat = price * (1 + v / 100), profit = price - c;
      out.replaceChildren(h("div", { class: "kit-stats" }, stat("Selling price", ngn(price), "good"), stat("With VAT", ngn(withVat)), stat("Profit each", ngn(profit)), stat(`Profit on ${q}`, ngn(profit * q))),
        h("p", { class: "bw-muted" }, `Margin ${(profit / price * 100).toFixed(1)}% · markup ${(profit / c * 100).toFixed(1)}%. Round up to a friendly price such as ${ngn(Math.ceil(withVat / 50) * 50)}.`));
    };
    content.append(head("Pricing & margin", "Know the price that actually earns you a profit."), back, card(h("div", { class: "bw-grid two" }, fld("Cost per item (₦)", cost), fld("Quantity", qty), fld("Method", mode), fld("Percent", margin)), fld("VAT (%), if you charge it", vat)), card(out));
    [cost, margin, vat, qty, mode].forEach((c) => c.addEventListener("input", calc)); calc();
    return;
  }

  if (page === "breakeven") {
    const fixed = inp({ placeholder: "Rent, salaries, data, transport per month" }), price = inp({ placeholder: "Selling price each" }), varc = inp({ placeholder: "Cost to make or buy each" });
    const out = h("div", { class: "kit-out-box", "aria-live": "polite" });
    const calc = () => {
      const f = num(fixed.value), p = num(price.value), v = num(varc.value), cm = p - v;
      if (f <= 0 || p <= 0) { out.replaceChildren(h("p", { class: "bw-empty" }, "Fill in your monthly costs and your price.")); return; }
      if (cm <= 0) { out.replaceChildren(h("p", { class: "bw-empty kit-bad" }, "Each sale loses money. Raise the price or cut the cost.")); return; }
      const units = Math.ceil(f / cm);
      out.replaceChildren(h("div", { class: "kit-stats" }, stat("Sell at least", `${units.toLocaleString()} units`, "good"), stat("Sales to cover costs", ngn(units * p)), stat("Profit on each", ngn(cm)), stat("Per day (26 days)", `${Math.ceil(units / 26)} units`)));
    };
    content.append(head("Break-even", "How much you must sell each month before you start making profit."), back, card(fld("Monthly fixed costs (₦)", fixed), h("div", { class: "bw-grid two" }, fld("Price each (₦)", price), fld("Cost each (₦)", varc))), card(out));
    [fixed, price, varc].forEach((c) => c.addEventListener("input", calc)); calc();
    return;
  }

  if (page === "goals") {
    const goal = (await api.get("kit:goal")) || { month: "", target: 0 };
    const month = new Date().toISOString().slice(0, 7), entries = await api.all("kit:day:");
    const sold = entries.filter((e) => e.kind === "sale" && e.date.startsWith(month)).reduce((n, e) => n + e.amount, 0);
    const target = goal.month === month ? goal.target : 0, pct = target ? Math.min(100, Math.round(sold / target * 100)) : 0;
    const t = inp({ placeholder: "Sales target for this month", value: target || "" });
    const daysLeft = Math.max(1, new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate() - new Date().getDate() + 1);
    content.append(head("Goals & targets", "Set a monthly sales target. Sales from your daily log count automatically."), back,
      card(fld("This month's target (₦)", t), action("Save target", async () => { await api.put("kit:goal", { month, target: num(t.value) }); notify("Target saved."); location.reload(); })),
      target ? card(h("h2", null, `${pct}% of ${ngn(target)}`), h("div", { class: "kit-meter", role: "progressbar", "aria-valuenow": pct, "aria-valuemin": 0, "aria-valuemax": 100 }, h("i", { style: { width: pct + "%" } })),
        h("p", { class: "bw-muted" }, sold >= target ? "Target reached. Raise the bar for next week." : `${ngn(target - sold)} to go, about ${ngn((target - sold) / daysLeft)} a day for ${daysLeft} more days.`)) : card(h("p", { class: "bw-empty" }, "Set a target to see your progress here.")));
    if (pct >= 100 && window.simrahFx) window.simrahFx.confetti();
    return;
  }

  if (page === "ledger") {
    const rows = (await api.all("kit:debt:")).sort((a, b) => a.settled - b.settled || b.at - a.at);
    const who = inp({ placeholder: "Name", inputmode: "text" }), phone = inp({ placeholder: "Phone (optional)", type: "tel", inputmode: "tel" }), amt = inp({ placeholder: "Amount" }), due = inp({ type: "date" });
    const dir = h("select", { class: "bw-in" }, h("option", { value: "owed" }, "They owe me"), h("option", { value: "owing" }, "I owe them"));
    const open = rows.filter((r) => !r.settled), owed = open.filter((r) => r.dir === "owed").reduce((n, r) => n + r.amount, 0), owing = open.filter((r) => r.dir === "owing").reduce((n, r) => n + r.amount, 0);
    content.append(head("Debts & credit book", "Never forget who owes you, or who you owe."), back, h("div", { class: "kit-stats" }, stat("Owed to you", ngn(owed), "good"), stat("You owe", ngn(owing), "bad"), stat("Net", ngn(owed - owing))),
      card(h("div", { class: "bw-grid two" }, fld("Direction", dir), fld("Name", who), fld("Amount (₦)", amt), fld("Due date", due)), fld("Phone", phone),
        action("Add to the book", async () => { editable?.(); if (!who.value.trim() || num(amt.value) <= 0) throw Error("Add a name and an amount."); const id = uid(); await api.put("kit:debt:" + id, { id, dir: dir.value, who: who.value.trim(), phone: phone.value.trim(), amount: num(amt.value), due: due.value, settled: 0, at: Date.now() }); location.reload(); })),
      card(h("h2", null, "The book"), rows.length ? rows.map((r) => h("div", { class: "bw-row" + (r.settled ? " kit-done" : "") }, h("span", null, h("b", null, r.who), h("small", null, `${r.dir === "owed" ? "owes you" : "you owe"}${r.due ? " · due " + r.due : ""}`)), h("strong", null, ngn(r.amount)),
        h("button", { type: "button", class: "kit-chip", onclick: async () => { await api.put("kit:debt:" + r.id, { ...r, settled: r.settled ? 0 : 1 }); location.reload(); } }, r.settled ? "Reopen" : "Settled"),
        r.phone && r.dir === "owed" && !r.settled ? h("a", { class: "kit-chip", target: "_blank", rel: "noopener", href: `https://wa.me/${r.phone.replace(/\D/g, "").replace(/^0/, "234")}?text=${encodeURIComponent(`Hello ${r.who}, a gentle reminder about ${ngn(r.amount)}. Thank you.`)}` }, "Remind") : null)) : h("p", { class: "bw-empty" }, "The book is empty.")));
    return;
  }

  if (page === "reminders") {
    const name = inp({ placeholder: "Customer name", inputmode: "text" }), amt = inp({ placeholder: "Amount" }), ref = inp({ placeholder: "Invoice number or item (optional)", inputmode: "text" }), phone = inp({ placeholder: "Phone (optional)", type: "tel", inputmode: "tel" });
    const tone = h("select", { class: "bw-in" }, h("option", { value: "friendly" }, "Friendly"), h("option", { value: "firm" }, "Firm but polite"), h("option", { value: "final" }, "Final notice"));
    const biz = (document.querySelector(".bw-brand strong")?.textContent || "").trim() || "our business";
    const msg = h("textarea", { class: "bw-in", rows: 6 });
    const build = () => {
      const n = name.value.trim() || "there", a = num(amt.value) ? ngn(num(amt.value)) : "the outstanding balance", r = ref.value.trim() ? ` for ${ref.value.trim()}` : "";
      msg.value = ({
        friendly: `Hello ${n}, hope you are well. A quick reminder that ${a}${r} is still open with ${biz}. Kindly send it when you can. Thank you for your business!`,
        firm: `Hello ${n}, this is ${biz}. Payment of ${a}${r} is now overdue. Please settle it today or tell us when we should expect it. Thank you.`,
        final: `Dear ${n}, this is a final reminder from ${biz}: ${a}${r} remains unpaid. Please pay within 48 hours so we can avoid further steps. Thank you.`,
      })[tone.value];
    };
    const wa = h("a", { class: "bw-button", target: "_blank", rel: "noopener", href: "#" }, "Open in WhatsApp");
    const sms = h("a", { class: "bw-button secondary", href: "#" }, "Send as SMS");
    const links = () => { const p = phone.value.replace(/\D/g, "").replace(/^0/, "234"); wa.href = `https://wa.me/${p}?text=${encodeURIComponent(msg.value)}`; sms.href = `sms:${phone.value}?body=${encodeURIComponent(msg.value)}`; };
    [name, amt, ref, tone].forEach((c) => c.addEventListener("input", () => { build(); links(); }));
    phone.addEventListener("input", links); msg.addEventListener("input", links); build(); links();
    content.append(head("Payment reminders", "Polite messages that get you paid, ready to send."), back, card(h("div", { class: "bw-grid two" }, fld("Customer", name), fld("Amount (₦)", amt), fld("For", ref), fld("Tone", tone)), fld("Phone", phone), fld("Message (you can edit it)", msg), h("div", { class: "bw-toolbar" }, wa, sms, action("Copy", async () => { await navigator.clipboard.writeText(msg.value); notify("Copied."); }, true))));
    return;
  }
  content.append(head("Tool not found"), back);
}
