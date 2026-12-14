// v2.81 Administration → Plans & prices → Wallet: switches and limits, what the wallets hold, every movement, and
// per-person hold/adjust (each adjustment needs a reason and is kept in the ledger and the activity log).
import { api } from "../api.js";
import { h, icon, toast, confirmDialog } from "../ui.js";

const naira = (n) => `₦${Math.round(Number(n) || 0).toLocaleString("en-NG")}`;
const when = (iso) => (iso ? new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");

export async function adminWallet({ main, setTitle }) {
  if (!document.getElementById("apps-style")) document.head.append(h("link", { id: "apps-style", rel: "stylesheet", href: "/css/apps.css?v=2.83.0" }));
  setTitle("Wallet", "/admin");
  main.className = "main";
  let d;
  const load = async () => { try { d = await api.get("/api/admin/wallet"); draw(); } catch (e) { main.replaceChildren(h("p", { class: "notice" }, e.message)); } };
  const put = async (b) => { try { d.settings = (await api.put("/api/admin/wallet", b)).settings; toast("Saved."); draw(); } catch (e) { toast(e.message); } };

  function draw() {
    const s = d.settings, t = d.totals;
    const sw = (k, label, hint) => h("label", { class: "switch-row" }, h("span", null, h("b", null, label), hint ? h("small", null, hint) : null), h("input", { type: "checkbox", checked: s[k] || null, onchange: (e) => put({ [k]: e.target.checked }) }));
    const num = (k, label) => h("label", { class: "wr-f" }, h("b", null, label), h("input", { class: "input", type: "number", value: s[k], onchange: (e) => put({ [k]: Number(e.target.value) }) }));
    const stat = (label, v) => h("div", { class: "stat" }, h("small", null, label), h("b", null, v));
    main.replaceChildren(
      h("section", { class: "card" }, h("h2", null, "Simrah wallet"),
        h("p", { class: "muted small" }, `People top up with Paystack, then pay bills, send to each other or to a bank from their balance. ${d.paystack ? "Paystack is set up." : "Paystack isn't set up yet (Keys & services), so top-ups and bank transfers stay off."} Bills need the bill provider's keys (Simrah Next).`),
        h("div", { class: "stats-row", style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: "10px" } },
          stat("Wallets", t.wallets), stat("Money held", naira(t.held)), stat("Topped up", naira(t.topups)), stat("Spent on bills/banks", naira(t.bills)), stat("On hold", t.frozen))),
      h("section", { class: "card stack" }, h("h3", null, "Switches"),
        sw("on", "Wallet on", "Off hides spending and top-ups for everyone; balances are kept."),
        sw("bills", "Pay bills from the wallet"), sw("p2p", "Send to other Simrah users"), sw("bank", "Send to bank accounts")),
      h("section", { class: "card" }, h("h3", null, "Limits (₦)"),
        h("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "10px" } },
          num("minTopup", "Smallest top-up"), num("maxTopup", "Largest top-up"), num("maxBalance", "Most a wallet can hold"), num("dailyLimit", "Daily spending limit"), num("maxSend", "Most in one send"))),
      h("section", { class: "card" }, h("h3", null, "Wallets"),
        d.wallets.length ? h("div", { class: "table-wrap" }, h("table", { class: "table" }, h("thead", null, h("tr", null, ["Person", "Balance", "Last change", ""].map((x) => h("th", null, x)))),
          h("tbody", null, d.wallets.map((w) => h("tr", null, h("td", null, w.name || w.email || w.user_id, w.frozen ? h("small", { class: "pill warn" }, " on hold") : null), h("td", null, naira(w.balance)), h("td", null, when(w.updated_at)),
            h("td", { class: "row" },
              h("button", { class: "btn small ghost", type: "button", onclick: async () => { const amount = Number(prompt("Amount to add (use a minus sign to take out), in naira")); if (!amount) return; const note = prompt("Why? (kept in the ledger)") || ""; try { await api.post(`/api/admin/wallet/${w.user_id}/adjust`, { amount, note }); toast("Adjusted."); load(); } catch (e) { toast(e.message); } } }, "Adjust"),
              h("button", { class: "btn small ghost", type: "button", onclick: async () => { if (!(await confirmDialog(w.frozen ? "Release this wallet?" : "Put this wallet on hold?", w.frozen ? "They can spend again." : "They can't spend or send until you release it. Money can still come in.", w.frozen ? "Release" : "Hold"))) return; await api.post(`/api/admin/wallet/${w.user_id}/freeze`, { frozen: !w.frozen }); load(); } }, w.frozen ? "Release" : "Hold")))))))
          : h("p", { class: "muted" }, "No wallets yet.")),
      h("section", { class: "card" }, h("h3", null, "Every movement"),
        d.recent.length ? h("ul", { class: "swl-hist" }, d.recent.map((x) => h("li", null, h("span", { class: `swl-dot ${x.amount > 0 ? "in" : "out"}` }, icon(x.amount > 0 ? "plus" : "send")), h("span", { class: "grow" }, h("b", null, `${x.who}: ${x.title}`), h("small", null, `${x.label} · ${when(x.at)}${x.ref ? ` · ${x.ref}` : ""}`)), h("span", { class: `swl-amt ${x.amount > 0 ? "in" : "out"}` }, `${x.amount > 0 ? "+" : "−"}${naira(Math.abs(x.amount))}`))))
          : h("p", { class: "muted" }, "Nothing yet.")));
  }
  await load();
}
