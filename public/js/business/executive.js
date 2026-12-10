// v2.22 Business environment: the executive overview (KPIs, goals, tasks, usage), workflow templates and generators
// (pitch deck, SOP, cashflow planner, proposal, contract, marketing copy) and the saved business assets hub.
// Everything reads the same records as the rest of the workspace (documents, cashbook, daily log, tasks, inventory)
// and saves to the same per-account store, so it works offline and syncs like the other tools.
import { h, icon } from "../ui.js";
import { money } from "./domain.js";
import { download } from "./export.js";

const naira = (v) => "₦" + Math.round(Number(v) || 0).toLocaleString("en-NG");
const monthKey = (d = new Date()) => d.toISOString().slice(0, 7);
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

/** A small bar chart in SVG (no library). rows: [label, value]. */
function bars(rows, { height = 150, tone = "var(--bw-accent, #147d72)", format = naira } = {}) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r[1])));
  const w = 320, bw = w / Math.max(1, rows.length), ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `0 0 ${w} ${height + 34}`); svg.setAttribute("class", "bx-bars"); svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", rows.map((r) => `${r[0]}: ${format(r[1])}`).join(", "));
  rows.forEach(([label, v], i) => {
    const bh = Math.max(2, (Math.abs(v) / max) * height), x = i * bw + bw * 0.18, y = height - bh + 6;
    const r = document.createElementNS(ns, "rect");
    Object.entries({ x, y, width: bw * 0.64, height: bh, rx: 5, fill: v < 0 ? "#dc2626" : tone, opacity: i === rows.length - 1 ? 1 : 0.62 }).forEach(([k, val]) => r.setAttribute(k, val));
    const t = document.createElementNS(ns, "text");
    Object.entries({ x: x + bw * 0.32, y: height + 26, "text-anchor": "middle", "font-size": 11, fill: "currentColor", opacity: 0.75 }).forEach(([k, val]) => t.setAttribute(k, val));
    t.textContent = label;
    svg.append(r, t);
  });
  return svg;
}
const ring = (value, label, sub) => h("div", { class: "bx-ring", style: { "--p": `${Math.max(0, Math.min(100, value))}` } }, h("div", { class: "bx-ring-in" }, h("b", null, `${value}%`)), h("span", null, h("b", null, label), h("small", null, sub)));

/* ---------------- Executive overview ---------------- */
export async function insightsPage(ctx) {
  const { content, api, has, title, card, link, refreshData } = ctx;
  await refreshData();
  const docs = ctx.docs(), catalog = ctx.catalog();
  const [cash, todo, cust, dayLog, goal] = await Promise.all([
    has("cashbook") ? api.read("/work/cashbook").catch(() => null) : null,
    api.read("/business/tasks").catch(() => ({ tasks: [] })),
    has("customers") ? api.read("/business/customers").catch(() => ({ customers: [] })) : { customers: [] },
    api.all("kit:day:").catch(() => []),
    api.get("kit:goal").catch(() => null),
  ]);
  const issued = docs.filter((d) => d.status === "issued");
  const now = new Date(), thisMonth = monthKey(now);
  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1); return monthKey(d); });
  const receiptsBy = (m) => issued.filter((d) => d.type === "receipt" && String(d.date || "").startsWith(m)).reduce((n, d) => n + d.totalKobo / 100, 0);
  const logBy = (m, kind) => dayLog.filter((e) => String(e.date || "").startsWith(m) && e.kind === kind).reduce((n, e) => n + (+e.amount || 0), 0);
  const revenue = months.map((m) => receiptsBy(m) + logBy(m, "sale"));
  const spend = months.map((m) => logBy(m, "expense"));
  const rev = revenue[5], prev = revenue[4], growth = prev ? Math.round(((rev - prev) / prev) * 100) : rev ? 100 : 0;
  const unpaid = issued.filter((d) => d.type === "invoice" && !issued.some((r) => r.sourceInvoiceId === d.id));
  const unpaidTotal = unpaid.reduce((n, d) => n + d.totalKobo / 100, 0);
  const overdue = unpaid.filter((d) => d.dueDate && d.dueDate < now.toISOString().slice(0, 10));
  const tasks = todo.tasks || [], done = tasks.filter((t) => t.done).length;
  const low = catalog.filter((p) => p.trackStock !== false && p.quantity <= (p.reorderLevel || 0));
  const stockValue = catalog.reduce((n, p) => n + ((p.quantity || 0) * (p.unitKobo || p.priceKobo || 0)) / 100, 0);
  const target = goal?.month === thisMonth ? +goal.target || 0 : 0;
  const byCustomer = {}; for (const d of issued) if (d.type !== "quote") byCustomer[d.customer] = (byCustomer[d.customer] || 0) + d.totalKobo / 100;
  const topCustomers = Object.entries(byCustomer).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const byType = ["invoice", "receipt", "quote"].map((t) => [t, issued.filter((d) => d.type === t).length]);
  const margin = rev ? Math.round(((rev - spend[5]) / rev) * 100) : 0;
  const kpi = (label, value, sub, to, tone = "") => h("a", { class: "bx-kpi " + tone, href: "/business/" + to, "data-link": "" }, h("small", null, label), h("strong", null, value), sub ? h("span", null, sub) : null);
  const label = (m) => new Date(m + "-01").toLocaleDateString("en-NG", { month: "short" });
  content.append(
    title("Executive overview", "Your numbers, goals and work at a glance. Updated from your documents, cashbook and daily log."),
    h("div", { class: "bx-kpis" },
      kpi("Revenue this month", naira(rev), `${growth >= 0 ? "▲" : "▼"} ${Math.abs(growth)}% vs last month`, "daylog", growth >= 0 ? "up" : "down"),
      kpi("Profit margin", `${margin}%`, `${naira(rev - spend[5])} after recorded costs`, "daylog"),
      kpi("Waiting to be paid", naira(unpaidTotal), `${unpaid.length} invoice${unpaid.length === 1 ? "" : "s"}${overdue.length ? ` · ${overdue.length} overdue` : ""}`, "sales", overdue.length ? "down" : ""),
      kpi("Cash balance", cash ? money(cash.balanceKobo) : "—", has("cashbook") ? "From your cashbook" : "Cashbook on Growth plan", "cashbook"),
      kpi("Stock value", naira(stockValue), `${catalog.length} items · ${low.length} low`, "inventory", low.length ? "down" : ""),
      kpi("Customers", String((cust.customers || []).length || Object.keys(byCustomer).length), `${topCustomers.length ? "Top: " + topCustomers[0][0] : "Add your first customer"}`, "customers")),
    h("div", { class: "bx-two" },
      card(h("div", { class: "bw-row" }, h("h2", null, "Revenue, last 6 months"), link("Daily log", "daylog")), bars(months.map((m, i) => [label(m), revenue[i]])),
        h("p", { class: "bw-muted" }, `Spending recorded: ${months.map((m, i) => `${label(m)} ${naira(spend[i])}`).slice(3).join(" · ")}`)),
      card(h("h2", null, "Goals & work"),
        h("div", { class: "bx-rings" },
          ring(target ? pct(rev, target) : 0, "Monthly target", target ? `${naira(rev)} of ${naira(target)}` : "Set a target in Goals"),
          ring(pct(done, tasks.length), "Tasks done", `${done} of ${tasks.length}`),
          ring(issued.length ? pct(issued.filter((d) => d.type === "receipt").length, issued.filter((d) => d.type !== "quote").length) : 0, "Paid documents", "Receipts vs invoices")),
        h("div", { class: "bw-toolbar" }, link("Set goals", "goals"), link("Tasks", "tasks")))),
    h("div", { class: "bx-two" },
      card(h("h2", null, "Top customers"), topCustomers.length ? h("ol", { class: "bx-list" }, topCustomers.map(([n, v]) => h("li", null, h("span", null, n), h("b", null, naira(v))))) : h("p", { class: "bw-muted" }, "Issue invoices and receipts to see who brings the most business.")),
      card(h("h2", null, "Workspace usage"), h("ul", { class: "bx-list" },
        ...byType.map(([t, n]) => h("li", null, h("span", null, t[0].toUpperCase() + t.slice(1) + "s issued"), h("b", null, String(n)))),
        h("li", null, h("span", null, "Daily log entries this month"), h("b", null, String(dayLog.filter((e) => String(e.date || "").startsWith(thisMonth)).length))),
        h("li", null, h("span", null, "Saved assets"), h("b", null, String((await api.all("asset:").catch(() => [])).length)))))),
    card(h("h2", null, "Needs a decision"), h("ul", { class: "bx-actions" },
      ...(overdue.length ? [h("li", null, icon("file"), `${overdue.length} invoice${overdue.length === 1 ? " is" : "s are"} overdue: send a reminder from Sales.`)] : []),
      ...(low.length ? [h("li", null, icon("box"), `${low.length} product${low.length === 1 ? " is" : "s are"} at or below the reorder level.`)] : []),
      ...(margin < 15 && rev ? [h("li", null, icon("calc"), "Your margin is under 15%. Check prices in Pricing & margin.")] : []),
      ...(!target ? [h("li", null, icon("flag"), "Set a monthly sales target so progress is tracked automatically.")] : []),
      h("li", null, icon("sparkles"), h("a", { href: "/business/coach", "data-link": "" }, "Ask the Business Coach what to do next with these numbers.")))));
}

/* ---------------- Templates & generators ---------------- */
const TEMPLATES = [
  { id: "pitch", purpose: "pitch-deck", ic: "rocket", name: "Pitch deck", blurb: "10 slides: problem, solution, market, traction, money and the ask.", fields: [["product", "What you sell"], ["customer", "Who buys it"], ["traction", "Results so far (customers, sales)"], ["ask", "What you're asking for (e.g. ₦5m for 15%)"]],
    offline: (f, b) => [`# ${b.name}: investor pitch`, "## 1. The problem", `${f.customer || "Our customers"} struggle with what ${f.product || "our product"} solves.`, "## 2. Our solution", `${f.product}.`, "## 3. Why now", "What changed in the market that makes this the moment.", "## 4. Market size", "Total, serviceable and obtainable market, with sources.", "## 5. Business model", "How we make money: prices, margins, repeat purchases.", "## 6. Traction", f.traction || "Customers, revenue and growth to date.", "## 7. Competition", "Who else serves this customer and why we win.", "## 8. Team", "Who we are and why we can do this.", "## 9. Financials", "Revenue, costs and break-even for the next 3 years.", "## 10. The ask", f.ask || "How much, for what, and what it will achieve."].join("\n\n") },
  { id: "sop", purpose: "sop", ic: "list", name: "Standard operating procedure", blurb: "A step-by-step SOP your staff can follow and sign.", fields: [["process", "Which process? (e.g. opening the shop, handling a refund)"], ["owner", "Who is responsible"], ["tools", "Tools or materials needed"]],
    offline: (f, b) => [`# SOP: ${f.process}`, `Business: ${b.name} · Owner: ${f.owner || "—"} · Version 1.0 · ${new Date().toLocaleDateString("en-NG")}`, "## Purpose", `To make sure ${f.process} is done the same correct way every time.`, "## Scope", "Who and what this procedure covers.", "## Materials", f.tools || "List the tools and materials.", "## Steps", "1. Prepare …\n2. Check …\n3. Do …\n4. Record …\n5. Hand over …", "## Quality checks", "What 'done well' looks like and how it is checked.", "## Records", "What is written down, where, and for how long.", "## Approval", "Prepared by: ______  Approved by: ______  Date: ______"].join("\n\n") },
  { id: "proposal", purpose: "proposal", ic: "send", name: "Business proposal", blurb: "Win a client: their need, your solution, timeline, price and terms.", fields: [["client", "Client name"], ["need", "What they need"], ["price", "Your price (₦)"], ["timeline", "Timeline"]],
    offline: (f, b) => [`# Proposal for ${f.client}`, `Prepared by ${b.name} · ${new Date().toLocaleDateString("en-NG")}`, "## Your need", f.need, "## Our solution", "What we will deliver, and how.", "## Deliverables", "- …\n- …\n- …", "## Timeline", f.timeline || "Start and finish dates with milestones.", "## Investment", `${f.price ? naira(f.price) : "₦ —"} (VAT where applicable). 50% to start, 50% on completion.`, "## Why us", "Experience, references and guarantees.", "## Next step", "Sign below or reply to confirm, and we start within 3 working days.", "Accepted: ______________  Date: ______"].join("\n\n") },
  { id: "contract", purpose: "contract", ic: "scale", name: "Service agreement", blurb: "A plain-language contract with scope, payment, termination and signatures.", fields: [["client", "The other party"], ["service", "The service"], ["fee", "Fee (₦) and schedule"], ["term", "Duration"]],
    offline: (f, b) => [`# Service agreement`, `Between ${b.name} ("the Provider") and ${f.client} ("the Client"), dated ${new Date().toLocaleDateString("en-NG")}.`, "## 1. Services", f.service, "## 2. Term", f.term || "From the date above until the services are completed.", "## 3. Fees and payment", f.fee || "As agreed in writing.", "## 4. Client duties", "Provide information, access and approvals on time.", "## 5. Confidentiality", "Each party keeps the other's confidential information private.", "## 6. Termination", "Either party may end this agreement with 14 days' written notice. Work done is paid for.", "## 7. Liability", "Neither party is liable for indirect losses. Total liability is limited to fees paid.", "## 8. Governing law", "The laws of the Federal Republic of Nigeria.", "Signed for the Provider: ______  Signed for the Client: ______", "_This template is not legal advice. Have a lawyer review important contracts._"].join("\n\n") },
  { id: "copy", purpose: "marketing-copy", ic: "sparkles", name: "Marketing copy", blurb: "WhatsApp broadcast, Instagram caption, flyer headline and a short ad.", fields: [["offer", "What are you promoting?"], ["audience", "Who is it for?"], ["tone", "Tone (friendly, premium, urgent…)"]],
    offline: (f, b) => [`# Marketing copy: ${f.offer}`, "## WhatsApp broadcast", `Hello! 👋 ${b.name} has something for you: ${f.offer}. Perfect for ${f.audience || "you"}. Reply YES to order or call ${b.phone || "us"} today.`, "## Instagram caption", `${f.offer} ✨ Made for ${f.audience || "you"}. Tap the link in bio or send a DM. #${(b.name || "business").replace(/\W+/g, "")}`, "## Flyer headline", `${f.offer}. Now at ${b.name}.`, "## Short ad (30 words)", `Looking for ${f.offer}? ${b.name} delivers quality you can trust. Order today and see the difference.`].join("\n\n") },
];

function mdHtml(md) {
  return md.split(/\n{2,}/).map((blk) => {
    if (/^# /.test(blk)) return `<h1>${esc(blk.slice(2))}</h1>`;
    if (/^## /.test(blk)) return `<h2>${esc(blk.slice(3))}</h2>`;
    if (/^(- |\d+\. )/m.test(blk)) return `<ul>${blk.split("\n").map((l) => `<li>${esc(l.replace(/^(- |\d+\. )/, ""))}</li>`).join("")}</ul>`;
    return `<p>${esc(blk).replace(/\n/g, "<br>").replace(/_(.+)_/g, "<em>$1</em>")}</p>`;
  }).join("");
}
function docWord(title, md, brand) {
  const html = `<html><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:Calibri,Arial,sans-serif;color:#17212c;line-height:1.5}h1{color:${brand.accent || "#147d72"}}h2{color:#17212c;border-bottom:1px solid #ddd;padding-bottom:4px}</style></head><body>${mdHtml(md)}</body></html>`;
  return new Blob(["﻿" + html], { type: "application/msword" });
}

export async function templatesPage(ctx) {
  const { content, api, has, notify, title, card, action, brand, editable } = ctx;
  const out = h("div", { class: "bx-out" });
  const grid = h("div", { class: "bx-tpl-grid" });
  const open = (t) => {
    const inputs = Object.fromEntries(t.fields.map(([k, l]) => [k, h(k === "need" || k === "service" ? "textarea" : "input", { class: "bx-in", rows: 3, placeholder: l, "aria-label": l })]));
    const result = h("textarea", { class: "bx-result", rows: 16, "aria-label": "Your document (editable)" });
    const values = () => Object.fromEntries(Object.entries(inputs).map(([k, v]) => [k, v.value.trim()]));
    const save = async () => { editable(); if (!result.value.trim()) throw Error("Create the document first."); const id = uid(); await api.put("asset:" + id, { id, kind: t.id, name: `${t.name}: ${values()[t.fields[0][0]] || brand.name}`.slice(0, 120), body: result.value, at: Date.now() }); notify("Saved to your assets."); };
    out.replaceChildren(card(h("div", { class: "bw-row" }, h("h2", null, icon(t.ic), " ", t.name), h("button", { type: "button", class: "bw-link", onclick: () => out.replaceChildren() }, "Close")),
      h("p", { class: "bw-muted" }, t.blurb),
      h("div", { class: "bw-grid two" }, ...t.fields.map(([k, l]) => h("label", { class: "bw-field" }, h("span", null, l), inputs[k]))),
      h("div", { class: "bw-toolbar" },
        action("Fill the template (free, offline)", () => { const f = values(); if (!f[t.fields[0][0]]) throw Error(`Enter ${t.fields[0][1].toLowerCase()}.`); result.value = t.offline(f, brand); notify("Template filled. Edit it below, then save or export."); }, true),
        action("Write it with Simrah", async () => {
          editable(); const f = values(); if (!f[t.fields[0][0]]) throw Error(`Enter ${t.fields[0][1].toLowerCase()}.`);
          if (!navigator.onLine) throw Error("Connect to use Simrah. The template works offline.");
          if (!has("ai_tools")) throw Error("Business AI is on the Scale plan. The free template still works.");
          notify("Simrah is writing your " + t.name.toLowerCase() + "…");
          const r = await api.request("/business/ai/creative", { method: "POST", body: { purpose: t.purpose, prompt: `Business: ${brand.name} (${brand.industry || "business"}), ${brand.address || "Nigeria"}. Write a complete, professional ${t.name} in Markdown with # and ## headings.\n${t.fields.map(([k, l]) => `${l}: ${f[k] || "-"}`).join("\n")}` } });
          result.value = r.text || r.output || ""; notify("Draft ready. Review every figure before you use it.");
        })),
      result,
      h("div", { class: "bw-toolbar" }, action("Save to assets", save), action("Download Word", () => { if (!result.value.trim()) throw Error("Create the document first."); download(docWord(t.name, result.value, brand), `${t.id}-${Date.now()}.doc`); }, true),
        action("Copy", async () => { await navigator.clipboard.writeText(result.value); notify("Copied."); }, true))));
    out.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  grid.append(...TEMPLATES.map((t) => h("button", { type: "button", class: "bx-tpl", onclick: () => open(t) }, h("span", { class: "bx-tpl-ic" }, icon(t.ic)), h("b", null, t.name), h("small", null, t.blurb))),
    h("button", { type: "button", class: "bx-tpl", onclick: () => cashflow() }, h("span", { class: "bx-tpl-ic" }, icon("coins")), h("b", null, "12-month cashflow planner"), h("small", null, "Opening cash, income and costs month by month, with the lowest point flagged.")));
  // The cashflow planner is a live calculator (no AI), saved on this device.
  async function cashflow() {
    const saved = (await api.get("plan:cashflow")) || { opening: 0, rows: [["Sales", 500000, 5], ["Rent", -80000, 0], ["Salaries", -150000, 0], ["Stock purchases", -200000, 3]] };
    const opening = h("input", { class: "bx-in", inputmode: "decimal", value: saved.opening, "aria-label": "Opening cash" });
    const body = h("div"), table = h("div", { class: "bx-cf" });
    const rows = saved.rows.map((r) => [...r]);
    const draw = () => {
      let bal = +opening.value || 0, lowest = Infinity, lowM = 0; const monthsOut = [];
      for (let m = 0; m < 12; m++) { let net = 0; for (const [, amt, g] of rows) net += (+amt || 0) * Math.pow(1 + (+g || 0) / 100, m); bal += net; monthsOut.push([m, net, bal]); if (bal < lowest) { lowest = bal; lowM = m; } }
      const lab = (m) => new Date(new Date().getFullYear(), new Date().getMonth() + m, 1).toLocaleDateString("en-NG", { month: "short" });
      table.replaceChildren(h("table", null, h("thead", null, h("tr", null, h("th", null, "Month"), h("th", null, "Net"), h("th", null, "Closing cash"))), h("tbody", null, monthsOut.map(([m, net, b]) => h("tr", { class: b < 0 ? "neg" : m === lowM ? "low" : "" }, h("td", null, lab(m)), h("td", null, naira(net)), h("td", null, naira(b)))))),
        bars(monthsOut.map(([m, , b]) => [lab(m).slice(0, 3), b])),
        h("p", { class: lowest < 0 ? "bw-banner" : "bw-muted" }, lowest < 0 ? `Cash runs out in ${lab(lowM)} (${naira(lowest)}). Cut costs, collect faster or arrange funding before then.` : `Lowest point: ${naira(lowest)} in ${lab(lowM)}.`));
    };
    const rowEls = () => rows.map((r, i) => h("div", { class: "bx-cf-row" },
      h("input", { class: "bx-in", value: r[0], "aria-label": "Line name", oninput: (e) => { r[0] = e.target.value; } }),
      h("input", { class: "bx-in", inputmode: "decimal", value: r[1], "aria-label": "Monthly amount (negative for a cost)", oninput: (e) => { r[1] = +e.target.value || 0; draw(); } }),
      h("input", { class: "bx-in", inputmode: "decimal", value: r[2], "aria-label": "Growth % per month", oninput: (e) => { r[2] = +e.target.value || 0; draw(); } }),
      h("button", { type: "button", class: "bw-link", "aria-label": "Remove line", onclick: () => { rows.splice(i, 1); paint(); } }, "✕")));
    const paint = () => { body.replaceChildren(h("div", { class: "bx-cf-head" }, h("span", null, "Line"), h("span", null, "₦ per month (− for costs)"), h("span", null, "Growth %/mo"), h("span")), ...rowEls()); draw(); };
    opening.oninput = draw;
    out.replaceChildren(card(h("div", { class: "bw-row" }, h("h2", null, icon("coins"), " 12-month cashflow planner"), h("button", { type: "button", class: "bw-link", onclick: () => out.replaceChildren() }, "Close")),
      h("label", { class: "bw-field" }, h("span", null, "Opening cash (₦)"), opening), body,
      h("div", { class: "bw-toolbar" }, action("Add a line", () => { rows.push(["New line", 0, 0]); paint(); }, true),
        action("Save plan", async () => { await api.put("plan:cashflow", { opening: +opening.value || 0, rows }); notify("Cashflow plan saved on this device."); }),
        action("Download CSV", () => { let bal = +opening.value || 0; const lines = ["Month,Net,Closing"]; for (let m = 0; m < 12; m++) { let net = 0; for (const [, a, g] of rows) net += a * Math.pow(1 + g / 100, m); bal += net; lines.push(`${m + 1},${Math.round(net)},${Math.round(bal)}`); } download(new Blob([lines.join("\n")], { type: "text/csv" }), "cashflow-plan.csv"); }, true)),
      table));
    paint();
    out.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  content.append(title("Templates & generators", "Ready-made business documents. Fill them free and offline, or let Simrah write a full draft."), grid, out);
}

/* ---------------- Assets hub ---------------- */
export async function assetsPage(ctx) {
  const { content, api, notify, title, card, link, refreshData, preview } = ctx;
  await refreshData();
  const docs = ctx.docs().filter((d) => d.status === "issued");
  const [assets, seal, letterhead, signature] = await Promise.all([api.all("asset:").catch(() => []), api.get("studio:business-seal").catch(() => null), api.get("studio:letterhead-image").catch(() => null), api.read("/business/signature").catch(() => ({ payload: "" }))]);
  const list = h("div", { class: "bx-assets" });
  const q = h("input", { class: "bw3-search", type: "search", placeholder: "Search your documents and assets", "aria-label": "Search assets" });
  const kindLabel = { pitch: "Pitch deck", sop: "SOP", proposal: "Proposal", contract: "Agreement", copy: "Marketing copy", invoice: "Invoice", receipt: "Receipt", quote: "Quotation" };
  const draw = () => {
    const t = q.value.trim().toLowerCase();
    const rows = [
      ...assets.map((a) => ({ k: a.kind, name: a.name, at: a.at, open: () => openAsset(a), del: async () => { await api.remove("asset:" + a.id); assets.splice(assets.indexOf(a), 1); draw(); notify("Asset removed from this device."); } })),
      ...docs.map((d) => ({ k: d.type, name: `${d.number} · ${d.customer}`, at: Date.parse(d.date) || 0, amount: money(d.totalKobo), open: () => preview(d) })),
    ].filter((r) => !t || `${r.name} ${kindLabel[r.k] || r.k}`.toLowerCase().includes(t)).sort((a, b) => b.at - a.at);
    list.replaceChildren(...(rows.length ? rows.map((r) => h("div", { class: "bx-asset" },
      h("span", { class: "bx-asset-k" }, kindLabel[r.k] || r.k),
      h("button", { type: "button", class: "bx-asset-name", onclick: r.open }, h("b", null, r.name), h("small", null, r.at ? new Date(r.at).toLocaleDateString("en-NG") : "")),
      r.amount ? h("strong", null, r.amount) : null,
      r.del ? h("button", { type: "button", class: "bw-link", "aria-label": "Remove", onclick: r.del }, "Remove") : null)) : [h("p", { class: "bw-empty" }, "Nothing saved yet. Issue a document or save a template and it appears here.")]));
  };
  const openAsset = (a) => { const pre = h("textarea", { class: "bx-result", rows: 18 }, a.body); list.prepend(card(h("div", { class: "bw-row" }, h("h2", null, a.name), h("button", { type: "button", class: "bw-link", onclick: (e) => e.currentTarget.closest(".bw-card").remove() }, "Close")), pre, h("div", { class: "bw-toolbar" }, h("button", { type: "button", class: "bw-button", onclick: async () => { await api.put("asset:" + a.id, { ...a, body: pre.value, at: Date.now() }); a.body = pre.value; notify("Saved."); } }, "Save changes"), h("button", { type: "button", class: "bw-button secondary", onclick: () => download(new Blob([pre.value], { type: "text/markdown" }), `${a.kind}-${a.id.slice(0, 6)}.md`) }, "Download")))); };
  q.addEventListener("input", draw);
  const brandTile = (label, src, to) => h("a", { class: "bx-brand-asset", href: "/business/" + to, "data-link": "" }, src ? h("img", { src, alt: label }) : h("span", { class: "bx-brand-empty" }, icon("image")), h("small", null, label));
  const action = (label, to, ic) => h("a", { href: "/business/" + to, "data-link": "" }, icon(ic), label);
  content.append(h("div", { class: "bx-assets-page" }, title("Assets & documents", "Every document you issued and every template you saved, in one searchable place."),
    card(h("h2", null, "Brand assets"), h("div", { class: "bx-brand-assets" }, brandTile("Logo", ctx.brand.logo, "brand"), brandTile("Signature", signature.payload, "profile"), brandTile("Seal / stamp", seal, "identity"), brandTile("Letterhead", letterhead, "letterhead")),
      h("p", { class: "bw-muted small" }, signature.payload ? "Your signature is added to invoices, receipts, quotations and agreements automatically." : "Add your signature once and it is added to invoices, receipts and agreements automatically.")),
    h("div", { class: "bx-assets-actions" }, action("New from a template", "templates", "file"), action("New invoice", "sales?new=1", "plus"), action("Executive overview", "insights", "chart")),
    q, list));
  void link;
  draw();
}
