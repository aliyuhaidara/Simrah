// Simrah Business Coach v2.16: a chat companion that looks at the business's own numbers and says what to do next.
// Cheap by design: the numbers are summarised on this device (a few hundred tokens), the model gets a short persona, the last
// few turns and the summary, and is told to answer in a handful of concrete steps. Works with any text model.
import { h, icon } from '../ui.js';
import { loadMemory } from './brandstudio.js';

const num = (v) => Number(v) || 0;
const kobo = (v) => num(v) / 100;
const ngn = (n) => "₦" + Math.round(n).toLocaleString("en-NG");
const dayKey = (d) => d.toISOString().slice(0, 10);

const CHIPS = [
  ["Find me profit", "Look at my numbers and tell me the 3 fastest ways to make more profit this month. Be specific with naira amounts."],
  ["Beat my competitors", "Who are my likely competitors, what do customers compare us on, and how do I stand out without cutting my prices?"],
  ["Plan my week", "Give me a Monday to Sunday sales plan for this week using my stock, my customers and my brand. One clear action per day."],
  ["Check my prices", "Review my prices and margins. Which items should I raise, which should I bundle, and what should I stop selling?"],
  ["Get paid faster", "Help me collect what customers owe me and stop late payments. Include the exact WhatsApp message to send."],
  ["Cut my costs", "Where am I most likely overspending? Give me 5 practical ways to cut costs without hurting sales."],
  ["Grow online", "How do I get customers from Instagram, WhatsApp and Google for my kind of business? Give me a 14-day plan with zero ad spend first."],
  ["Weekly review", "Do my weekly review: what went well, what went wrong, and the 3 things to do next week."],
];

export async function pulse(api, brand, catalog = [], docs = []) {
  const days = (await api.all("kit:day:").catch(() => [])).filter((e) => e && e.date);
  const since = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return dayKey(d); };
  const sum = (from, to, kind) => days.filter((e) => e.date >= from && e.date <= to && e.kind === kind).reduce((n, e) => n + num(e.amount), 0);
  const today = dayKey(new Date()), s7 = sum(since(6), today, "sale"), x7 = sum(since(6), today, "expense"), s30 = sum(since(29), today, "sale"), x30 = sum(since(29), today, "expense");
  const p7 = sum(since(13), since(7), "sale");
  const unpaid = docs.filter((d) => d.type === "invoice" && !["paid", "void", "cancelled"].includes(String(d.status || "").toLowerCase()));
  const owed = unpaid.reduce((n, d) => n + kobo(d.totalKobo ?? d.total), 0);
  const low = catalog.filter((p) => p.track_stock !== 0 && num(p.quantity) <= Math.max(2, num(p.reorder_level ?? p.reorderLevel))).slice(0, 8);
  const byCustomer = {}; docs.forEach((d) => { if (d.customer) byCustomer[d.customer] = (byCustomer[d.customer] || 0) + kobo(d.totalKobo ?? d.total); });
  const top = Object.entries(byCustomer).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const logged = new Set(days.map((e) => e.date)), streak = (() => { let n = 0; for (let i = 0; i < 30; i++) { const d = new Date(); d.setDate(d.getDate() - i); if (logged.has(dayKey(d))) n++; else if (i) break; } return n; })();
  const assets = await api.all("kit:asset:").catch(() => []), lastMade = assets.length ? Math.max(...assets.map((a) => a.at || 0)) : 0;
  return { today, sales7: s7, spend7: x7, profit7: s7 - x7, sales30: s30, spend30: x30, profit30: s30 - x30, margin30: s30 ? Math.round(((s30 - x30) / s30) * 100) : null, salesPrevWeek: p7, owed, unpaidCount: unpaid.length, lowStock: low.map((p) => p.name), topCustomers: top.map(([n, v]) => `${n} ${ngn(v)}`), products: catalog.length, loggedToday: logged.has(today), streak, daysSinceCreation: lastMade ? Math.floor((Date.now() - lastMade) / 864e5) : null, hasLogo: !!brand.logo };
}

// Rule-based moves cost nothing and appear instantly; the chat goes deeper.
export function moves(p) {
  const m = [];
  if (!p.loggedToday) m.push(["Log today's sales and spending", "Two taps in Daily sales. Simrah can only coach what it can see.", "daylog", "chart"]);
  if (p.unpaidCount) m.push([`Collect ${ngn(p.owed)} owed to you`, `${p.unpaidCount} unpaid invoice${p.unpaidCount > 1 ? "s" : ""}. Send a polite reminder today.`, "reminders", "chat"]);
  if (p.lowStock.length) m.push([`Restock ${p.lowStock.slice(0, 2).join(" and ")}`, "Running low. Running out costs you sales.", "inventory", "box"]);
  if (p.salesPrevWeek && p.sales7 < p.salesPrevWeek * .85) m.push(["Sales dipped this week", `Down from ${ngn(p.salesPrevWeek)}. Run a 48-hour offer to your past customers.`, "make-flyer", "image"]);
  if (p.daysSinceCreation === null || p.daysSinceCreation > 6) m.push(["Post something this week", "Make a flyer or social post in a minute.", "make-social", "chat"]);
  if (!p.hasLogo) m.push(["Give your business a logo", "Customers trust what looks real. Simrah designs three ideas.", "make-logo", "sparkles"]);
  if (p.margin30 !== null && p.margin30 < 20) m.push(["Your margin is thin", `${p.margin30}% over 30 days. Check your prices.`, "pricing", "calc"]);
  return m.slice(0, 4);
}

export async function coach({ content, brand, api, notify, title, card, action, editable, catalog, docs }) {
  const mem = await loadMemory(api), p = await pulse(api, brand, catalog, docs);
  const log = (await api.get("kit:coach:log").catch(() => null)) || [];
  const stat = (label, value, tone) => h("div", { class: "bs-stat" + (tone ? " " + tone : "") }, h("small", null, label), h("b", null, value));
  const todo = moves(p);
  const thread = h("div", { class: "co-thread", "aria-live": "polite" }), input = h("textarea", { class: "bw-in", rows: 2, placeholder: "Ask anything: pricing, competitors, customers, cash flow, what to do this week…", maxlength: 800 });
  const bubble = (who, text) => h("div", { class: "co-msg " + who }, who === "bot" ? h("span", { class: "co-av" }, icon("sparkles")) : null, h("div", null, ...String(text).split(/\n{2,}/).map((t) => h("p", null, t))));
  log.slice(-6).forEach((m) => thread.append(bubble(m.who, m.text)));
  const system = "You are Simrah, a sharp, warm business coach for small Nigerian businesses (like a mentor who has run shops, services and online sales). Use ONLY the numbers given; never invent figures, laws or competitor facts, and say when you are guessing. Give advice that works with little capital. Answer in at most 180 words: a one-line diagnosis, then 3 to 5 numbered steps with naira amounts where useful, then one question that would sharpen your next answer. Plain language. No guarantees of profit. You cannot send messages or move money; tell the owner what to do.";
  async function ask(q) {
    editable(); q = q.trim(); if (q.length < 8) throw Error("Type a little more so the coach can help.");
    if (!navigator.onLine) throw Error("The coach needs a connection. Your daily moves above still work offline.");
    thread.append(bubble("me", q)); const wait = h("div", { class: "co-msg bot" }, h("span", { class: "co-av" }, icon("sparkles")), h("div", null, h("p", { class: "bw-muted" }, "Thinking about your business…"))); thread.append(wait); wait.scrollIntoView?.({ block: "nearest" });
    const recent = log.slice(-4).map((m) => `${m.who === "me" ? "Owner" : "Coach"}: ${m.text.slice(0, 500)}`).join("\n");
    const prompt = `${system}\nBusiness numbers (data): ${JSON.stringify(p)}\nBrand notes (data): ${JSON.stringify({ tone: mem.tone, about: mem.about, goals: brand.goals, customers: brand.customer })}\n${recent ? "Earlier in this chat:\n" + recent + "\n" : ""}Owner asks: ${q}`;
    try {
      const r = await api.request("/business/ai/creative", { method: "POST", body: { purpose: "companion", prompt: prompt.slice(0, 11000) } }), text = (r.text || "").trim();
      if (!text) throw Error("The coach did not answer. Try again.");
      wait.replaceWith(bubble("bot", text)); log.push({ who: "me", text: q }, { who: "bot", text }); await api.put("kit:coach:log", log.slice(-20));
    } catch (e) { wait.remove(); throw e; }
  }
  const chips = h("div", { class: "co-chips" }, ...CHIPS.map(([label, q]) => h("button", { type: "button", class: "co-chip", onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await ask(q); } catch (err) { notify(err.message, true); } finally { b.disabled = false; } } }, label)));
  const snap = card(h("h2", null, "Your business this week"), h("div", { class: "kit-stats bs-stats" }, stat("Sales (7 days)", ngn(p.sales7), "good"), stat("Spent", ngn(p.spend7), "bad"), stat("Left over", ngn(p.profit7)), stat("Owed to you", ngn(p.owed))),
    !p.streak && !p.sales30 ? h("p", { class: "bw-muted" }, "No sales logged yet. Log a few days in Daily sales and the coach gets much sharper.") : h("p", { class: "bw-muted" }, `${p.margin30 === null ? "" : "30-day margin " + p.margin30 + "%. "}${p.streak ? p.streak + "-day logging streak." : ""}`));
  const today = card(h("h2", null, "Today's moves"), todo.length ? h("div", { class: "co-moves" }, ...todo.map(([t, s, to, ic]) => h("a", { href: "/business/" + to, "data-link": "", class: "co-move" }, h("span", { class: "bs-ic" }, icon(ic)), h("span", null, h("b", null, t), h("small", null, s))))) : h("p", { class: "bw-muted" }, "You are on top of the basics. Ask the coach how to grow."));
  content.append(title("Simrah Business Coach", "Your numbers, your market, one clear next step. Ask like you would ask a mentor."), snap, today,
    card(h("h2", null, "Ask the coach"), chips, thread, h("label", { class: "bw-field" }, h("span", null, "Your question"), input),
      h("div", { class: "bw-toolbar" }, action("Ask", async () => { const q = input.value; input.value = ""; try { await ask(q); } catch (e) { input.value = q; throw e; } }), action("Clear chat", async () => { await api.put("kit:coach:log", []); log.length = 0; thread.replaceChildren(); notify("Chat cleared."); }, true)),
      h("p", { class: "bw-muted" }, "The coach advises. It never sends messages, moves money or promises profit. Check big decisions with someone you trust.")));
}
