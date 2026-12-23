// v2.97 AI passes on the screen: the balance, the passes to choose from, paying (Paystack or the Simrah wallet), and the
// sheet that opens by itself when something needs tokens. The rules and prices come from the server (src/passes.js).
import { api } from "./api.js";
import { confirmDialog, h, icon, sheet, toast } from "./ui.js";

export const naira = (n) => "₦" + Number(n || 0).toLocaleString("en-NG");
export const tokens = (n) => { const v = Number(n || 0); return v >= 1e6 ? `${(Math.floor(v / 1e4) / 100).toLocaleString("en-NG")} million` : v.toLocaleString("en-NG"); };
export const day = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
const span = (d) => (d % 7 === 0 && d < 28 ? (d === 7 ? "7 days" : `${d / 7} weeks`) : `${d} days`);
/** About how many ordinary chat answers a number of tokens gives (an answer reads and writes about 4,000 in all). */
const answers = (n) => { const a = n / 4000; return a >= 100 ? Math.floor(a / 25) * 25 : Math.floor(a); };
export const PAGE = { learn: "/plans", research: "/research/plans", business: "/business/plans" };

export function leftText(p) {
  const ms = Date.parse(p.until) - Date.now(), d = Math.floor(ms / 864e5);
  return ms <= 0 ? "Ended" : d >= 2 ? `${d} days left` : ms > 36e5 ? `${Math.ceil(ms / 36e5)} hours left` : "Less than an hour left";
}
/** The balance: how much is left, when it ends and what that means. */
export function balanceCard(d) {
  const p = d.pass;
  if (d.exempt) return h("section", { class: "ap-bal" }, h("b", { class: "ap-num" }, "Unlimited"), h("p", null, "Your account has full access. You don't need a pass."));
  if (!p) return null;
  const share = p.size ? Math.max(0, Math.min(100, Math.round((p.tokens / p.size) * 100))) : 0;
  return h("section", { class: `ap-bal${p.running && p.tokens ? "" : " off"}${share < 20 ? " low" : ""}` },
    h("div", { class: "ap-bal-top" }, h("span", null, `${d.envName} pass`), h("span", null, p.running ? leftText(p) : "Ended")),
    h("b", { class: "ap-num" }, tokens(p.tokens)), h("small", null, "tokens left"),
    h("div", { class: "ap-meter", role: "img", "aria-label": `${share}% left` }, h("i", { style: { width: `${share}%` } })),
    h("p", null, !p.running ? `Your pass has ended. Buy any pass before ${new Date(Date.parse(p.until) + d.graceHours * 36e5).toLocaleString("en-GB", { weekday: "long", hour: "numeric", minute: "2-digit" })} and these tokens come back with it.`
      : p.tokens ? `Use them by ${day(p.until)}. Buy again before then and what's left carries over.` : "Your tokens are finished, so you're on the free daily allowance. Get more any time."));
}

async function byWallet(d, x, done) {
  const pin = h("input", { class: "input", type: "password", inputmode: "numeric", autocomplete: "off", maxlength: 6, placeholder: "Wallet PIN", "aria-label": "Wallet PIN" });
  return sheet("Pay from your wallet", (close) => h("form", { class: "stack", onsubmit: async (e) => {
    e.preventDefault(); const b = e.currentTarget.querySelector("button[type=submit]"); b.disabled = true;
    try { const r = await api.post("/api/passes/wallet", { pack: x.id, pin: pin.value }, { noOffline: true }); close(true); toast(`${tokens(r.added)} tokens added.`); done?.(r); } catch (err) { toast(err.message); b.disabled = false; pin.select(); }
  } }, h("p", null, `${naira(x.price)} for ${tokens(x.tokens)} tokens. You have ${naira(d.wallet)}.`), pin, h("button", { class: "btn block", type: "submit" }, `Pay ${naira(x.price)}`)));
}
async function byCard(d, x, btn) {
  if (btn) btn.disabled = true;
  try { location.href = (await api.post("/api/passes/checkout", { pack: x.id }, { noOffline: true })).url; }
  catch (e) { toast(e.message); if (btn) btn.disabled = false; }
}
async function buy(d, x, btn, done) {
  if (d.older && !d.pass && !(await confirmDialog("You still have a monthly plan", `Your ${d.older.name} plan runs until ${d.older.until ? day(d.older.until) : "you stop it"}. If you buy a pass now, Simrah uses its tokens from today.`, "Buy anyway"))) return;
  if (d.wallet == null || d.wallet < x.price) return byCard(d, x, btn);
  sheet("How would you like to pay?", (close) => h("div", { class: "stack" },
    h("button", { class: "row-link", type: "button", onclick: () => { close(); byWallet(d, x, done); } }, icon("card"), h("span", { class: "grow" }, h("b", null, "Simrah wallet"), h("small", null, `${naira(d.wallet)} available`))),
    h("button", { class: "row-link", type: "button", onclick: () => { close(); byCard(d, x, btn); } }, icon("lock"), h("span", { class: "grow" }, h("b", null, "Card, transfer or USSD"), h("small", null, "Through Paystack")))));
}
/** The passes to choose from. */
export function packList(d, done) {
  return h("div", { class: "ap-packs" }, d.packs.map((x) => {
    const b = h("button", { class: "btn block" + (x.best ? "" : " soft"), type: "button", disabled: !d.checkout || !x.fits }, x.fits ? `Get ${x.name.toLowerCase()} pass` : "Use some first");
    b.addEventListener("click", () => buy(d, x, b, done));
    return h("article", { class: "ap-pack" + (x.best ? " best" : "") },
      h("div", { class: "ap-pack-h" }, h("h3", null, x.name), x.best ? h("span", { class: "ap-tag" }, "Suggested") : null),
      h("p", { class: "ap-price" }, h("b", null, naira(x.price)), h("span", null, span(x.days))),
      h("p", { class: "ap-tok" }, h("b", null, tokens(x.tokens)), " tokens"),
      h("p", { class: "ap-ans" }, `About ${answers(x.tokens).toLocaleString("en-NG")} chat answers`), b);
  }));
}
export const cantBuy = (d) => (d.checkout || d.exempt || d.inApp ? null : h("p", { class: "notice info small" }, d.pilot ? "Everything is free during the pilot, so there's nothing to pay yet. These are the prices for later." : "Online payment isn't set up yet. Contact support and we'll add your pass."));

/** After Paystack: waits for the payment to be confirmed. Resolves with the result, or null when there is nothing to check. */
export async function confirmPayment(say) {
  const q = new URLSearchParams(location.search), reference = q.get("reference") || q.get("trxref");
  if (!reference || !/^lws_pass_/.test(reference)) return null;
  history.replaceState(history.state, "", location.pathname);
  for (let i = 0; i < 8; i++) {
    say?.("Confirming your payment…");
    try {
      const r = await api.post("/api/billing/verify", { reference }, { noOffline: true });
      if (r.status === "success") return { ok: true, ...r };
      if (["failed", "abandoned", "reversed"].includes(r.status)) return { ok: false, text: "The payment wasn't completed, and nothing was added. You can try again." };
    } catch (e) { if (e.status === 404 || e.status === 409) return { ok: false, text: `${e.message} Reference: ${reference}` }; }
    await new Promise((r) => setTimeout(r, 2500));
  }
  return { ok: false, text: `Your bank hasn't confirmed yet. Your tokens are added by themselves as soon as it does. Reference: ${reference}` };
}

let open = false, lastAt = 0;
/** Something needed more than the free allowance: say so and offer the way on. Opened from one place (main.js). */
export async function passSheet(message) {
  if (open || Date.now() - lastAt < 1500) return;
  open = true;
  try {
    const d = await api.get("/api/passes", { quiet: true, noOffline: true });
    document.getElementById("toast")?.classList.remove("show");
    await sheet(d.pass?.running && d.pass.tokens ? "You need more tokens" : "Carry on with a pass", (close) => h("div", { class: "stack ap ap-sheet" },
      message ? h("p", { class: "ap-why" }, message) : null, d.pass ? balanceCard(d) : null, cantBuy(d),
      packList(d, () => close(true)),
      h("a", { class: "btn ghost block", href: PAGE[d.env], "data-link": "", onclick: () => close() }, "What a pass includes")), { cls: "ap-modal" });
  } catch { /* the message is already on the screen */ } finally { open = false; lastAt = Date.now(); }
}
