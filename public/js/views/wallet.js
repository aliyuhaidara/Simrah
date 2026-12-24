// v2.81 The Simrah wallet: balance, top up (Paystack), pay bills, send to a Simrah user or a bank, and the history.
import { api } from "../api.js";
import { state } from "../main.js";
import { h, icon, toast, sheet, confirmDialog } from "../ui.js";

const naira = (n) => `₦${Math.round(Number(n) || 0).toLocaleString("en-NG")}`;
const field = (label, input, hint) => h("label", { class: "swl-f" }, h("b", null, label), input, hint ? h("small", { class: "muted" }, hint) : null);
const inp = (o = {}) => h("input", { class: "input", ...o });
const when = (iso) => new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const NETS = [["mtn", "MTN"], ["glo", "Glo"], ["airtel", "Airtel"], ["9mobile", "9mobile"]];

export async function wallet({ main, setTitle }) {
  if (!document.getElementById("apps-style")) document.head.append(h("link", { id: "apps-style", rel: "stylesheet", href: "/css/apps.css?v=2.95.0" }));
  setTitle("Simrah wallet", "/me");
  if (state.config?.features?.wallet === false && state.user?.role !== "admin") { main.replaceChildren(h("div", { class: "card" }, h("h2", null, "Simrah Wallet"), h("p", { class: "muted" }, "This isn't available on your account right now."))); return; } // v2.88
  main.className = "main swl";
  let w = null;

  const load = async () => { try { w = await api.get("/api/wallet"); } catch (e) { main.replaceChildren(h("div", { class: "card" }, h("p", null, e.message))); return; } draw(); };

  // back from Paystack: /wallet?topup=swt_…
  const back = new URLSearchParams(location.search).get("topup");
  if (back) {
    history.replaceState(null, "", "/wallet");
    try { const r = await api.get(`/api/wallet/topup/${encodeURIComponent(back)}`); toast(r.status === "done" ? `${naira(r.amount)} added to your wallet` : "The top-up isn't confirmed yet. If you paid, it will show here shortly."); }
    catch (e) { toast(e.message); }
  }

  /* ---------- the PIN ---------- */
  const askPin = (title = "Enter your wallet PIN") => sheet(title, (close) => {
    const p = inp({ type: "password", inputmode: "numeric", autocomplete: "off", maxlength: 6, placeholder: "••••", "aria-label": "Wallet PIN" });
    setTimeout(() => p.focus(), 50);
    const ok = () => { if (/^\d{4,6}$/.test(p.value)) close(p.value); else toast("Type your 4 to 6 digit PIN."); };
    p.addEventListener("keydown", (e) => { if (e.key === "Enter") ok(); });
    return h("div", { class: "stack swl-pin" }, p, h("button", { class: "btn", type: "button", onclick: ok }, icon("lock"), "Confirm"));
  });
  const pinSheet = () => sheet(w.hasPin ? "Change your wallet PIN" : "Set your wallet PIN", (close) => {
    const old = w.hasPin ? inp({ type: "password", inputmode: "numeric", maxlength: 6, placeholder: "Current PIN" }) : null;
    const a = inp({ type: "password", inputmode: "numeric", maxlength: 6, placeholder: "New PIN (4 to 6 digits)" }), b = inp({ type: "password", inputmode: "numeric", maxlength: 6, placeholder: "Type it again" });
    return h("div", { class: "stack" }, h("p", { class: "small muted" }, "Your PIN protects every payment and transfer from your wallet. Never share it, not even with Simrah's team."), old, a, b,
      h("button", { class: "btn", type: "button", onclick: async () => { if (a.value !== b.value) return toast("The two PINs are different."); try { await api.post("/api/wallet/pin", { pin: a.value, oldPin: old?.value }); toast("PIN saved"); close(); load(); } catch (e) { toast(e.message); } } }, "Save PIN"));
  });
  const needPin = async () => { if (w.hasPin) return true; await pinSheet(); return w.hasPin; };

  /* ---------- top up ---------- */
  const topup = () => sheet("Top up your wallet", () => {
    const amt = inp({ type: "number", inputmode: "numeric", min: w.limits.minTopup, max: w.limits.maxTopup, placeholder: `${w.limits.minTopup} to ${w.limits.maxTopup}` });
    const quick = h("div", { class: "swl-chips" }, [1000, 2000, 5000, 10000].map((n) => h("button", { class: "chip", type: "button", onclick: () => { amt.value = n; } }, naira(n))));
    return h("div", { class: "stack" }, field("Amount (₦)", amt), quick, h("p", { class: "small muted" }, "You pay on Paystack's secure page (card, bank transfer or USSD). The money shows here as soon as Paystack confirms it."),
      h("button", { class: "btn", type: "button", onclick: async (e) => { e.currentTarget.disabled = true; try { const r = await api.post("/api/wallet/topup", { amount: Number(amt.value) }); location.href = r.url; } catch (err) { e.currentTarget.disabled = false; toast(err.message); } } }, icon("plus"), "Continue to Paystack"));
  });

  /* ---------- send to a Simrah user ---------- */
  const send = async () => {
    if (!(await needPin())) return;
    const data = await sheet("Send to a Simrah user", (close) => {
      const to = inp({ placeholder: "Their email or phone number", autocomplete: "off" }), amt = inp({ type: "number", inputmode: "numeric", min: 50, placeholder: "Amount (₦)" }), note = inp({ maxlength: 120, placeholder: "What it's for (optional)" });
      const who = h("p", { class: "small" });
      to.addEventListener("change", async () => { who.textContent = ""; if (!to.value.trim()) return; try { const r = await api.get(`/api/wallet/lookup?to=${encodeURIComponent(to.value.trim())}`); who.replaceChildren(icon("check"), ` ${r.name} ${r.email ? `(${r.email})` : ""}`); } catch (e) { who.textContent = e.message; } });
      return h("div", { class: "stack" }, field("To", to), who, field("Amount", amt, `Balance ${naira(w.balance)} · up to ${naira(w.limits.maxSend)} at a time`), field("Note", note),
        h("button", { class: "btn", type: "button", onclick: () => { if (!to.value.trim() || !(Number(amt.value) >= 50)) return toast("Fill in who and how much (at least ₦50)."); close({ to: to.value.trim(), amount: Number(amt.value), note: note.value }); } }, "Continue"));
    });
    if (!data) return;
    if (!(await confirmDialog(`Send ${naira(data.amount)}?`, `To ${data.to}. It arrives instantly and can't be pulled back.`, "Send", "send"))) return;
    const pin = await askPin(); if (!pin) return;
    try { const r = await api.post("/api/wallet/send", { ...data, pin }); toast(`Sent to ${r.to.name}`); load(); } catch (e) { toast(e.message); }
  };

  /* ---------- pay a bill / send to a bank ---------- */
  const pay = async (kind) => {
    if (!(await needPin())) return;
    const titles = { airtime: "Buy airtime", data: "Buy data", electricity: "Pay for electricity", tv: "Pay for TV", transfer: "Send to a bank account" };
    const body = await sheet(titles[kind], (close) => {
      const v = { kind, network: "mtn", meterType: "prepaid", provider: "dstv", action: "change" };
      const box = h("div", { class: "stack" });
      const sel = (key, opts, onc) => { const s = h("select", { class: "input", onchange: (e) => { v[key] = e.target.value; onc?.(); } }, opts.map(([id, name]) => h("option", { value: id, selected: v[key] === id }, name))); return s; };
      const txt = (key, o) => { const i = inp(o); i.addEventListener("input", () => { v[key] = i.value; }); return i; };
      const planSel = h("select", { class: "input", onchange: (e) => { v.plan = e.target.value; } }, h("option", { value: "" }, "Loading plans…"));
      const loadPlans = async (service) => { planSel.replaceChildren(h("option", { value: "" }, "Loading plans…")); try { const { plans = [] } = await api.get(`/api/wallet/plans?service=${encodeURIComponent(service)}`); planSel.replaceChildren(h("option", { value: "" }, "Choose a plan"), ...plans.map((p) => h("option", { value: p.code }, `${p.name} · ${naira(p.amount)}`))); } catch (e) { planSel.replaceChildren(h("option", { value: "" }, e.message)); } };
      if (kind === "airtime" || kind === "data") {
        box.append(field("Network", sel("network", NETS, () => kind === "data" && loadPlans(v.network))), field("Phone number", txt("phone", { inputmode: "tel", placeholder: "080…", value: "" })));
        if (kind === "airtime") box.append(field("Amount (₦)", txt("amount", { type: "number", inputmode: "numeric", min: 50, placeholder: "50 to 50,000" })));
        else { box.append(field("Data plan", planSel)); loadPlans("mtn"); }
      } else if (kind === "electricity") {
        box.append(field("Electricity company", sel("disco", [["", "Choose"], ...(w.discos || []).map((d) => [d.id, d.name])])), field("Meter type", sel("meterType", [["prepaid", "Prepaid"], ["postpaid", "Postpaid"]])),
          field("Meter number", txt("meter", { inputmode: "numeric" })), field("Amount (₦)", txt("amount", { type: "number", inputmode: "numeric", min: 500 })), field("Phone for the token SMS", txt("phone", { inputmode: "tel" })));
      } else if (kind === "tv") {
        box.append(field("Provider", sel("provider", [["dstv", "DStv"], ["gotv", "GOtv"], ["startimes", "Startimes"]], () => loadPlans(v.provider))), field("Smartcard / IUC number", txt("card", { inputmode: "numeric" })), field("Bouquet", planSel), field("Phone", txt("phone", { inputmode: "tel" })));
        loadPlans("dstv");
      } else if (kind === "transfer") {
        const bank = h("select", { class: "input", onchange: (e) => { v.bank = e.target.value; v.bankName = e.target.selectedOptions[0]?.textContent || ""; } }, h("option", { value: "" }, "Loading banks…"));
        api.get("/api/wallet/banks").then(({ banks = [] }) => bank.replaceChildren(h("option", { value: "" }, "Choose the bank"), ...banks.map((b) => h("option", { value: b.code }, b.name)))).catch((e) => bank.replaceChildren(h("option", { value: "" }, e.message)));
        box.append(field("Bank", bank), field("Account number", txt("account", { inputmode: "numeric", maxlength: 10 })), field("Amount (₦)", txt("amount", { type: "number", inputmode: "numeric", min: 100 })), field("Reason (optional)", txt("reason", { maxlength: 80 })));
      }
      box.append(h("button", { class: "btn", type: "button", onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { const r = await api.post("/api/wallet/quote", { ...v, plan: v.plan || planSel.value }); close({ v: { ...v, plan: v.plan || planSel.value }, q: r.quote }); } catch (err) { b.disabled = false; toast(err.message); } } }, "Check and continue"));
      return box;
    });
    if (!body) return;
    const { q } = body;
    if (!(await confirmDialog(`${q.title}: ${naira(q.total)}`, `To ${q.to}${q.fee ? ` · includes ${naira(q.fee)} fee` : ""}. Paid from your wallet (balance ${naira(w.balance)}).`, "Pay now", "send"))) return;
    const pin = await askPin(); if (!pin) return;
    try {
      const r = await api.post("/api/wallet/pay", { ...body.v, pin, confirm: true });
      if (r.ok) { toast("Done"); if (r.result?.token) await confirmDialog("Your token / PIN", String(r.result.token), "OK"); }
      else toast(`Not completed: ${r.error}. The money is back in your wallet.`);
    } catch (e) { toast(e.message); }
    load();
  };

  /* ---------- the page ---------- */
  function draw() {
    if (!w.on) { main.replaceChildren(h("div", { class: "card" }, h("h2", null, "Simrah wallet"), h("p", { class: "muted" }, "The wallet isn't available right now."))); return; }
    const act = (ic, label, fn, on = true, why = "") => h("button", { class: "swl-act", type: "button", disabled: !on || w.frozen || null, title: on ? label : why, onclick: fn }, h("span", { class: "swl-ic" }, icon(ic)), h("b", null, label));
    const card = h("section", { class: "swl-card" },
      h("div", { class: "swl-top" }, h("span", null, h("small", null, "Wallet balance"), h("strong", { class: "swl-bal" }, naira(w.balance))), h("img", { src: "/brand/portrait-circle-160.png?v=6", alt: "", class: "swl-face" })),
      w.frozen ? h("p", { class: "swl-warn" }, "Your wallet is on hold. Please contact support.") : w.locked ? h("p", { class: "swl-warn" }, "Too many wrong PINs: payments are locked for a while.") : null,
      h("div", { class: "swl-acts" },
        act("plus", "Top up", topup, w.can.topup, "Top-ups aren't set up yet"),
        act("send", "Send", send, w.can.send, "Sending is switched off"),
        act("wallet", "To bank", () => pay("transfer"), w.can.bank, "Sending to banks isn't set up yet"),
        act("lock", w.hasPin ? "PIN" : "Set PIN", pinSheet)));
    const bills = h("section", { class: "card swl-bills" }, h("h3", null, "Pay bills"),
      w.can.bills ? h("div", { class: "swl-grid" }, [["phone", "Airtime", "airtime"], ["wifi", "Data", "data"], ["bolt", "Electricity", "electricity"], ["tv", "TV", "tv"]].map(([ic, l, k]) => act(ic, l, () => pay(k))))
        : h("p", { class: "muted small" }, "Bill payments will appear here once the Simrah team switches them on."));
    const hist = h("section", { class: "card" }, h("h3", null, "History"),
      w.history.length ? h("ul", { class: "swl-hist" }, w.history.map((x) => h("li", null, h("span", { class: `swl-dot ${x.amount > 0 ? "in" : "out"}` }, icon(x.amount > 0 ? "plus" : "send")), h("span", { class: "grow" }, h("b", null, x.title), h("small", null, `${x.label} · ${when(x.at)}`)), h("span", { class: `swl-amt ${x.amount > 0 ? "in" : "out"}` }, `${x.amount > 0 ? "+" : "−"}${naira(Math.abs(x.amount))}`))))
        : h("p", { class: "muted small" }, "No transactions yet. Top up to start."));
    const lim = h("p", { class: "small muted swl-lim" }, `Daily limit ${naira(w.limits.dailyLimit)} (${naira(w.limits.spentToday)} used today) · Wallet holds up to ${naira(w.limits.maxBalance)}. Payments are protected by your PIN.`);
    main.replaceChildren(card, bills, hist, lim);
  }
  await load();
}
