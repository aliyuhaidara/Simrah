// Business toolkit v2.3: local-first tools that work fully offline (kept on this device and, from v2.96, copied to the account). Each tool is a small page; business.js routes to them through `toolkit()`.
import { confirmDialog, h, icon, sheet } from '../ui.js';
import { waLink } from './till.js';

export const KIT = [
  ["till", "Shop Till", "Tap to sell, take payment, send receipts, count the cash", "store"],
  ["daylog", "Daily sales & expenses", "Log the day, see profit and a weekly chart", "chart"],
  ["pricing", "Pricing & margin", "Cost, markup, VAT and the price to charge", "calc"],
  ["breakeven", "Break-even", "How much you must sell to cover your costs", "target"],
  ["goals", "Goals & targets", "Monthly sales target with a live progress bar", "flag"],
  ["ledger", "Debts & credit book", "Who owes you, who you owe, with reminders", "book"],
  ["reminders", "Payment reminders", "Polite WhatsApp or SMS messages in one tap", "chat"],
];

const ngn = (n) => "₦" + Math.round(Number(n) || 0).toLocaleString("en-NG");
const num = (v) => { const n = Number(String(v).replace(/[,₦\s]/g, "")); return Number.isFinite(n) ? n : 0; };
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, todayKey = () => dayKey();
const nice = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
export const paidOf = (r) => (r.paid || []).reduce((n, p) => n + p.a, 0);
export const leftOf = (r) => (r.settled ? 0 : Math.max(0, r.amount - paidOf(r)));
const COSTS = ["Stock", "Transport", "Fuel and power", "Rent", "Wages", "Data and airtime", "Food", "Levies", "Other"];
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
const inp = (attrs = {}) => h("input", { class: "bw-in", inputmode: "decimal", ...attrs });
const fld = (label, control) => h("label", { class: "bw-field" }, h("span", null, label), control);
const stat = (label, value, tone = "") => h("div", { class: "kit-stat " + tone }, h("small", null, label), h("strong", null, value));

function bars(values, labels) {
  const max = Math.max(1, ...values.map(Math.abs));
  return h("div", { class: "kit-bars", role: "img", "aria-label": "Profit for each of the last seven days" },
    values.map((v, i) => h("div", { class: "kit-bar" + (v < 0 ? " neg" : "") }, h("i", { style: { height: Math.max(4, Math.round(Math.abs(v) / max * 100)) + "%" }, title: ngn(v) }), h("small", null, labels[i]))));
}

export async function toolkit(page, ctx) {
  const { content, api, notify, title, card, action, link, editable } = ctx;
  const again = async () => { const y = scrollY; content.replaceChildren(); await toolkit(page, ctx); scrollTo(0, y); };
  const back = link("All tools", "tools", "back");
  const head = (name, sub) => title(name, sub);

  if (page === "daylog") {
    const entries = (await api.all("kit:day:")).sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);
    const amount = inp({ placeholder: "₦0" }), note = inp({ placeholder: "Optional", inputmode: "text", maxlength: 120 }), when = inp({ type: "date", value: todayKey(), max: todayKey() });
    const pick = (list, value) => h("select", { class: "bw-in" }, list.map(([v, t]) => h("option", { value: v, selected: v === value }, t)));
    const kind = pick([["sale", "Money in: a sale"], ["expense", "Money out: an expense"]]), cat = pick(COSTS.map((c) => [c, c])), how = pick([["cash", "Cash"], ["transfer", "Transfer or POS"]]), catBox = fld("Spent on", cat); const flip = () => { catBox.hidden = kind.value !== "expense"; }; kind.addEventListener("change", flip); flip();
    const days = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); return d; }), sum = (k, from, to = "9") => entries.filter((e) => e.kind === k && e.date >= from && e.date <= to).reduce((n, e) => n + e.amount, 0);
    const net = (k) => sum("sale", k, k) - sum("expense", k, k), t = todayKey(), month = t.slice(0, 7), mIn = sum("sale", month), mOut = sum("expense", month), by = {}; for (const e of entries) if (e.kind === "expense" && e.date.startsWith(month)) by[e.cat || "Other"] = (by[e.cat || "Other"] || 0) + e.amount;
    const top = Object.entries(by).sort((a, b) => b[1] - a[1]), full = new Date().toLocaleDateString("en-GB", { month: "long" });
    content.append(head("Daily sales & expenses", "What came in and what went out. Works with no internet."), back,
      h("div", { class: "kit-stats" }, stat("Sales today", ngn(sum("sale", t, t)), "good"), stat("Spent today", ngn(sum("expense", t, t)), "bad"), stat("Left today", ngn(net(t))), stat("Last 7 days", ngn(days.reduce((n, d) => n + net(dayKey(d)), 0)))),
      card(h("h2", null, "Write it down"), h("div", { class: "bw-grid two" }, fld("What happened", kind), fld("Amount (₦)", amount), catBox, fld("Paid by", how), fld("Day", when)), fld("Note", note),
        action("Save", async () => { editable?.(); const a = num(amount.value); if (a <= 0) throw Error("Enter an amount above zero."); const id = uid(); await api.put("kit:day:" + id, { id, kind: kind.value, amount: a, note: note.value.trim(), date: when.value && when.value <= t ? when.value : t, how: how.value, ...(kind.value === "expense" ? { cat: cat.value } : {}), at: Date.now() }); await again(); notify("Saved."); })),
      card(h("h2", null, "Last 7 days"), bars(days.map((d) => net(dayKey(d))), days.map((d) => d.toLocaleDateString("en-NG", { weekday: "short" }).slice(0, 2)))),
      card(h("h2", null, full), h("p", null, `${ngn(mIn)} in, ${ngn(mOut)} out, ${ngn(mIn - mOut)} left.`), top.length ? h("div", { class: "kit-cats" }, top.map(([c, v]) => h("div", null, h("span", null, c), h("i", { style: { "--w": `${Math.max(3, Math.round(v / top[0][1] * 100))}%` } }), h("b", null, ngn(v))))) : null,
        entries.length ? action("Download for Excel", async () => { const q = (x) => { let v = String(x ?? ""); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; }, text = "\ufeff" + [["Date", "Type", "Spent on", "Note", "Paid by", "Amount"], ...entries.map((e) => [e.date, e.kind === "sale" ? "Sale" : "Expense", e.cat || "", e.note, e.how || "", e.amount])].map((r) => r.map(q).join(",")).join("\r\n"), url = URL.createObjectURL(new Blob([text], { type: "text/csv" })), a = h("a", { href: url, download: `sales-and-expenses-${t}.csv` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000); }, true) : null),
      card(h("h2", null, "Recent entries"), entries.length ? entries.slice(0, 40).map((e) => h("div", { class: "bw-row" }, h("span", null, h("b", null, e.note || e.cat || (e.kind === "sale" ? "Sale" : "Expense")), h("small", null, [nice(e.date), e.note && e.cat, e.till && "from the till"].filter(Boolean).join(", "))), h("strong", { class: e.kind === "sale" ? "kit-in" : "kit-out" }, (e.kind === "sale" ? "+" : "−") + ngn(e.amount)), e.till ? h("a", { class: "kit-x", href: "/business/till", "data-link": "", "aria-label": "Open the till" }, icon("next")) : h("button", { type: "button", class: "kit-x", "aria-label": "Delete entry", onclick: async () => { if (!(await confirmDialog("Delete this entry?", `${ngn(e.amount)}, ${nice(e.date)}`, "Delete", true))) return; await api.remove("kit:day:" + e.id); await again(); } }, icon("trash")))) : h("p", { class: "bw-empty" }, "Nothing written yet.")));
    return;
  }

  if (page === "pricing") {
    const cost = inp({ placeholder: "What it costs you" }), margin = inp({ placeholder: "e.g. 30", value: "30" }), vat = inp({ placeholder: "0 if none", value: "0" }), qty = inp({ placeholder: "1", value: "1" });
    const mode = h("select", { class: "bw-in" }, h("option", { value: "margin" }, "Margin (share of the selling price)"), h("option", { value: "markup" }, "Markup (added on top of cost)"));
    const out = h("div", { class: "kit-out-box", "aria-live": "polite" });
    const paid = inp({ placeholder: "₦0" }), extra = inp({ placeholder: "₦0" }), pieces = inp({ placeholder: "e.g. 24" }), each = h("p", { class: "bw-muted", "aria-live": "polite" });
    const bulk = () => { const n = num(pieces.value), all = num(paid.value) + num(extra.value); if (!n || !all) { each.textContent = ""; return; } cost.value = Math.ceil(all / n * 100) / 100; each.textContent = `Each one cost you ${ngn(all / n)}.`; calc(); };
    const calc = () => {
      const c = num(cost.value), m = num(margin.value), v = num(vat.value), q = Math.max(1, num(qty.value));
      if (c <= 0) { out.replaceChildren(h("p", { class: "bw-empty" }, "Enter your cost to see the price.")); return; }
      if (mode.value === "margin" && m >= 100) { out.replaceChildren(h("p", { class: "bw-empty" }, "A margin must be below 100%.")); return; }
      const price = mode.value === "margin" ? c / (1 - m / 100) : c * (1 + m / 100), withVat = price * (1 + v / 100), profit = price - c;
      out.replaceChildren(h("div", { class: "kit-stats" }, stat("Selling price", ngn(price), "good"), stat("With VAT", ngn(withVat)), stat("Profit each", ngn(profit)), stat(`Profit on ${q}`, ngn(profit * q))),
        h("p", { class: "bw-muted" }, `Margin ${(profit / price * 100).toFixed(1)}% · markup ${(profit / c * 100).toFixed(1)}%. Round up to a friendly price such as ${ngn(Math.ceil(withVat / 50) * 50)}.`));
    };
    content.append(head("Pricing & margin", "Know the price that actually earns you a profit."), back, card(h("h2", null, "Bought in bulk?"), h("div", { class: "bw-grid two" }, fld("Paid for the carton or bag (₦)", paid), fld("Transport and loading (₦)", extra), fld("Pieces inside", pieces)), each), card(h("div", { class: "bw-grid two" }, fld("Cost per item (₦)", cost), fld("Quantity", qty), fld("Method", mode), fld("Percent", margin)), fld("VAT (%), if you charge it", vat)), card(out));
    [cost, margin, vat, qty, mode].forEach((c) => c.addEventListener("input", calc)); [paid, extra, pieces].forEach((c) => c.addEventListener("input", bulk)); calc();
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
    const month = todayKey().slice(0, 7), entries = await api.all("kit:day:");
    const sold = entries.filter((e) => e.kind === "sale" && e.date.startsWith(month)).reduce((n, e) => n + e.amount, 0);
    const target = goal.month === month ? goal.target : 0, pct = target ? Math.min(100, Math.round(sold / target * 100)) : 0;
    const t = inp({ placeholder: "Sales target for this month", value: target || "" });
    const daysLeft = Math.max(1, new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate() - new Date().getDate() + 1);
    content.append(head("Goals & targets", "Set a monthly sales target. Sales from the till and your daily log count by themselves."), back,
      card(fld("This month's target (₦)", t), action("Save target", async () => { await api.put("kit:goal", { month, target: num(t.value) }); await again(); notify("Target saved."); })),
      target ? card(h("h2", null, `${pct}% of ${ngn(target)}`), h("div", { class: "kit-meter", role: "progressbar", "aria-valuenow": pct, "aria-valuemin": 0, "aria-valuemax": 100 }, h("i", { style: { width: pct + "%" } })),
        h("p", { class: "bw-muted" }, sold >= target ? "Target reached. Set a higher one for next month." : `${ngn(target - sold)} to go, about ${ngn((target - sold) / daysLeft)} a day for ${daysLeft} more days.`)) : card(h("p", { class: "bw-empty" }, "Set a target to see your progress here.")));
    if (pct >= 100 && window.simrahFx) window.simrahFx.confetti();
    return;
  }

  if (page === "ledger") {
    const rows = await api.all("kit:debt:"), people = new Map(); for (const r of rows) { const k = `${r.dir}|${r.who.trim().toLowerCase()}`; if (!people.has(k)) people.set(k, { dir: r.dir, who: r.who, phone: "", list: [] }); const p = people.get(k); p.list.push(r); if (r.phone) p.phone = r.phone; }
    const all = [...people.values()].map((p) => ({ ...p, list: p.list.sort((a, b) => a.at - b.at), left: p.list.reduce((n, r) => n + leftOf(r), 0), due: p.list.filter((r) => leftOf(r) && r.due).map((r) => r.due).sort()[0] || "" })).sort((a, b) => !!b.left - !!a.left || (a.due || "9").localeCompare(b.due || "9") || b.left - a.left);
    const total = (d) => all.filter((p) => p.dir === d).reduce((n, p) => n + p.left, 0), late = (p) => p.left && p.due && p.due < todayKey(), biz = (document.querySelector(".bw-brand strong")?.textContent || "").trim();
    const add = (seed = {}) => {
      const who = inp({ inputmode: "text", maxlength: 80, value: seed.who || "" }), phone = inp({ type: "tel", inputmode: "tel", value: seed.phone || "" }), amt = inp({ placeholder: "₦0" }), due = inp({ type: "date" }), what = inp({ inputmode: "text", placeholder: "Optional", maxlength: 120 }), dir = h("select", { class: "bw-in" }, h("option", { value: "owed" }, "They owe me"), h("option", { value: "owing", selected: seed.dir === "owing" }, "I owe them"));
      sheet("Add to the debt book", (close) => h("div", { class: "kit-sheet" }, fld("Who owes?", dir), fld("Name", who), fld("Phone", phone), fld("Amount (₦)", amt), fld("For what?", what), fld("To be paid by", due), action("Save", async () => { editable?.(); if (!who.value.trim() || num(amt.value) <= 0) throw Error("Add a name and an amount."); const id = uid(); await api.put("kit:debt:" + id, { id, dir: dir.value, who: who.value.trim(), phone: phone.value.trim(), amount: num(amt.value), due: due.value, note: what.value.trim(), settled: 0, paid: [], at: Date.now() }); close(); await again(); notify("Saved."); })), { cls: "kit-sheet-box" });
    };
    // money that comes in clears the oldest debt first
    const pay = (p) => {
      const amt = inp({ placeholder: ngn(p.left) }), how = h("select", { class: "bw-in" }, h("option", { value: "cash" }, "Cash"), h("option", { value: "transfer" }, "Transfer or POS")), after = h("p", { class: "bw-muted", "aria-live": "polite" }); amt.addEventListener("input", () => { const a = num(amt.value); after.textContent = a ? (a >= p.left ? "That clears it." : `${ngn(p.left - a)} will be left.`) : ""; });
      sheet(p.dir === "owed" ? `${p.who} is paying` : `Paying ${p.who}`, (close) => h("div", { class: "kit-sheet" }, h("p", null, `${ngn(p.left)} to pay.`), fld("Amount (₦)", amt), after, fld("Paid by", how), action("Save the payment", async () => { editable?.(); let a = num(amt.value); if (a <= 0) throw Error("Enter the amount paid."); if (a > p.left) throw Error(`That is more than the ${ngn(p.left)} left.`); for (const r of p.list) { const x = Math.min(a, leftOf(r)); if (x <= 0) continue; const next = { ...r, paid: [...(r.paid || []), { a: x, date: todayKey(), how: how.value }] }; next.settled = paidOf(next) >= r.amount ? 1 : 0; await api.put("kit:debt:" + r.id, next); a -= x; } close(); await again(); notify("Payment saved."); })), { cls: "kit-sheet-box" });
    };
    const history = (p) => h("details", { class: "kit-hist" }, h("summary", null, "What it's for"), p.list.map((r) => h("div", { class: "kit-debt-item" }, h("div", null, h("b", null, `${ngn(r.amount)}${r.note ? `, ${r.note}` : ""}`), h("small", null, `${nice(dayKey(new Date(r.at)))}${r.due ? `, due ${nice(r.due)}` : ""}`), ...(r.paid || []).map((x) => h("small", null, `Paid ${ngn(x.a)} on ${nice(x.date)}`)), r.settled && !(r.paid || []).length ? h("small", null, "Settled") : null), h("button", { type: "button", class: "kit-x", "aria-label": `Delete ${ngn(r.amount)}`, onclick: async () => { if (!(await confirmDialog("Delete this debt?", `${r.who}, ${ngn(r.amount)}`, "Delete", "hold"))) return; await api.remove("kit:debt:" + r.id); await again(); } }, icon("trash")))));
    content.append(head("Debts & credit book", "Who owes you, who you owe, and what they've paid so far."), back, h("div", { class: "kit-stats" }, stat("Owed to you", ngn(total("owed")), "good"), stat("You owe", ngn(total("owing")), "bad")), h("div", { class: "bw-toolbar" }, action("Add a debt", () => add())),
      all.length ? h("div", { class: "kit-debts" }, all.map((p) => h("article", { class: `kit-debt${p.left ? "" : " kit-done"}` }, h("div", { class: "kit-debt-top" }, h("span", null, h("b", null, p.who), h("small", { class: late(p) ? "late" : "" }, !p.left ? "Paid in full" : `${p.dir === "owed" ? "Owes you" : "You owe"}${p.due ? `, ${late(p) ? "was due" : "due"} ${nice(p.due)}` : ""}`)), h("strong", null, ngn(p.left))),
        h("div", { class: "kit-debt-do" }, p.left ? h("button", { type: "button", class: "kit-chip", onclick: () => pay(p) }, p.dir === "owed" ? "They paid" : "I paid") : null, p.left && p.dir === "owed" ? h("a", { class: "kit-chip", target: "_blank", rel: "noopener", href: waLink(p.phone, `Hello ${p.who}, this is ${biz || "a reminder"}. Your balance is ${ngn(p.left)}${p.due ? `, due ${nice(p.due)}` : ""}. Kindly pay when you can. Thank you.`) }, "Remind") : null, p.phone ? h("a", { class: "kit-chip", href: `tel:${p.phone.replace(/[^\d+]/g, "")}` }, "Call") : null, h("button", { type: "button", class: "kit-chip", onclick: () => add(p) }, "Add more")), history(p)))) : card(h("p", { class: "bw-empty" }, "Nobody owes you, and you owe nobody. Sales on credit at the till come here by themselves.")));
    return;
  }

  if (page === "reminders") {
    const name = inp({ placeholder: "Customer name", inputmode: "text" }), amt = inp({ placeholder: "Amount" }), ref = inp({ placeholder: "Invoice number or item (optional)", inputmode: "text" }), phone = inp({ placeholder: "Phone (optional)", type: "tel", inputmode: "tel" });
    const tone = h("select", { class: "bw-in" }, h("option", { value: "friendly" }, "Friendly"), h("option", { value: "firm" }, "Firm but polite"), h("option", { value: "final" }, "Final notice"));
    const biz = (document.querySelector(".bw-brand strong")?.textContent || "").trim() || "our business";
    const owing = new Map(); for (const r of await api.all("kit:debt:")) if (r.dir === "owed" && leftOf(r)) { const k = r.who.trim().toLowerCase(), p = owing.get(k) || { who: r.who, phone: "", left: 0 }; p.left += leftOf(r); p.phone ||= r.phone; owing.set(k, p); }
    const from = owing.size ? h("select", { class: "bw-in" }, h("option", { value: "" }, "Choose, or type below"), [...owing].map(([k, p]) => h("option", { value: k }, `${p.who}, ${ngn(p.left)}`))) : null; from?.addEventListener("change", () => { const p = owing.get(from.value); if (!p) return; name.value = p.who; amt.value = p.left; phone.value = p.phone || ""; build(); links(); });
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
    content.append(head("Payment reminders", "Polite messages that get you paid, ready to send."), back, card(from ? fld("From your debt book", from) : null, h("div", { class: "bw-grid two" }, fld("Customer", name), fld("Amount (₦)", amt), fld("For", ref), fld("Tone", tone)), fld("Phone", phone), fld("Message (you can edit it)", msg), h("div", { class: "bw-toolbar" }, wa, sms, action("Copy", async () => { await navigator.clipboard.writeText(msg.value); notify("Copied."); }, true))));
    return;
  }
  content.append(head("Tool not found"), back);
}
