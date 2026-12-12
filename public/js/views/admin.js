import { api } from "../api.js";
import { go, state } from "../main.js";
import { confirmDialog, h, icon, modal, sheet, toast } from "../ui.js";
import { editLearner } from "./adminQuota.js";
import { learnerPanel } from "./adminLearner.js";
import { TASK, taskName, areaOf } from "../aiTasks.js";
import { adminLevel, canSeeAdmin } from "../adminAccess.js";

export async function admin({ main, setTitle, query }) {
  setTitle("Administration", "/me");
  // Old "Who uses what" links opened a learner sheet on this dashboard. Keep those links working
  // while sending account management to its dedicated page.
  const learnerId = query?.get("learner");
  if (learnerId) { go(`/admin/learners?learner=${encodeURIComponent(learnerId)}`, { replace: true }); return; }
  if (!document.getElementById("adm-reports-style")) document.head.append(h("link", { id: "adm-reports-style", rel: "stylesheet", href: "/css/admin-reports.css?v=2.66.0" }));
  // v2.65 an administrator limited to chosen areas gets just their areas (the money overview isn't theirs to see).
  if (adminLevel() === "areas") return areaHub({ main });
  const [d, settings] = await Promise.all([api.get("/api/admin/overview"), api.get("/api/admin/settings")]);
  const reload = () => admin({ main, setTitle });
  const invite = h("button", { class: "btn" }, "Create invitation");
  invite.addEventListener("click", async () => {
    const note = h("input", { class: "input", placeholder: "Who is it for? (optional)", maxlength: 120 });
    const uses = h("select", { class: "input" }, [1, 5, 20].map((n) => h("option", { value: n }, n === 1 ? "1 person" : `${n} people`)));
    const ok = await modal("New invitation", h("div", null, h("label", { class: "field" }, h("span", null, "Note"), note), h("label", { class: "field" }, h("span", null, "Can be used by"), uses)),
      [{ label: "Cancel", class: "ghost", value: false }, { label: "Create", value: true }]);
    if (!ok) return;
    const r = await api.post("/api/admin/invites", { note: note.value, maxUses: Number(uses.value), days: 30 });
    const link = `${location.origin}/join?code=${r.code}`;
    const copy = h("button", { class: "btn soft" }, "Copy link");
    copy.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(link); toast("Link copied"); } catch { toast("Copy failed — select the link instead"); }
    });
    await modal("Invitation ready", h("div", null,
      h("p", { class: "muted" }, "Share this code or link. It's shown only once and expires in 30 days."),
      h("p", { class: "code center" }, r.code),
      h("p", { class: "small", style: { wordBreak: "break-all" } }, link), copy));
    admin({ main, setTitle });
  });

  /* The picture shown when the site's link is shared (WhatsApp, Facebook, LinkedIn…): two shapes, switchable. */
  const site = settings.origin || location.origin;
  const copy = async (text) => { try { await navigator.clipboard.writeText(text); toast("Link copied"); } catch { toast("Copy failed — select the link instead"); } };
  const cardLabel = { wide: ["Every app, wide", "1200 × 630 · the standard size"], square: ["Every app, square", "1200 × 1200"], best: ["Best apps, wide", "1200 × 630 · Simrah's best apps and features"], bestSquare: ["Best apps, square", "1200 × 1200"] };
  const shareCards = h("div", { class: "og-picks" }, settings.shareCards.map((c) => {
    const on = c.id === settings.shareCard;
    const use = h("button", { class: "btn small " + (on ? "soft" : ""), type: "button", disabled: on }, on ? "In use" : "Use this one");
    use.addEventListener("click", async () => {
      use.disabled = true;
      try { await api.put("/api/admin/settings", { shareCard: c.id }); toast("Saved. New shares use this card."); admin({ main, setTitle }); } catch (e) { use.disabled = false; toast(e.message); }
    });
    return h("div", { class: "og-pick" + (on ? " on" : "") },
      h("img", { src: `${c.path}?v=${state.config.version}`, alt: `${cardLabel[c.id][0]} preview`, width: c.width, height: c.height, loading: "lazy" }),
      h("div", { class: "row between", style: { gap: "8px", marginTop: "8px" } }, h("span", null, h("b", null, cardLabel[c.id][0]), h("small", { class: "muted", style: { display: "block" } }, cardLabel[c.id][1])), use),
      h("button", { class: "btn small ghost block", type: "button", style: { marginTop: "8px" }, onclick: () => copy(`${site}/?card=${c.id}`) }, "Copy test link"));
  }));

  const ai = d.ai;
  /* The unpaid provider cycle (estimated from token counts), and the cap that pauses AI until paid or raised. */
  const sp = d.spend;
  const money = (n) => (n > 0 && n < 1 ? "under ₦1" : "₦" + Math.round(n).toLocaleString("en-NG"));
  const budget = h("input", { class: "input num", type: "number", min: 0, step: 1, inputmode: "decimal", value: sp.budget || "", placeholder: "No cap", "aria-label": "AI spending cap in naira" });
  const rate = h("input", { class: "input num", type: "number", min: 100, step: 1, inputmode: "decimal", value: sp.rate, disabled: sp.rateAuto, "aria-label": "Naira per US dollar" });
  const groundingRate = h("input", { class: "input num", type: "number", min: 0, max: 1000, step: "0.01", inputmode: "decimal", value: sp.groundingRateUsdPer1000 ?? 2.5, "aria-label": "Meta grounding dollars per 1,000 queries" });
  // v1.30: the rate follows today's market rate by itself unless the administrator switches that off.
  const rateAuto = h("input", { type: "checkbox", checked: sp.rateAuto !== false });
  const rateNote = h("small", { class: "tiny muted" }, sp.rateAuto ? (sp.rateAt ? `Today's rate, updated ${new Date(sp.rateAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : "Fetching today's rate…") : "Your own figure");
  rateAuto.addEventListener("change", async () => {
    rate.disabled = rateAuto.checked;
    try { await api.put("/api/admin/budget", { rateAuto: rateAuto.checked, ...(rateAuto.checked ? {} : { rate: Number(rate.value) }) }); toast(rateAuto.checked ? "The rate now updates by itself" : "Type your own rate, then Save"); reload(); } catch (e) { rateAuto.checked = !rateAuto.checked; rate.disabled = rateAuto.checked; toast(e.message); }
  });
  const saveBudget = h("button", { class: "btn small soft", type: "button" }, "Save");
  saveBudget.addEventListener("click", async () => {
    saveBudget.disabled = true;
    try { await api.put("/api/admin/budget", { monthlyNgn: budget.value === "" ? 0 : Number(budget.value), ...(rateAuto.checked ? {} : { rate: Number(rate.value) }) }); toast(budget.value && Number(budget.value) ? "Saved" : "No cap"); reload(); } catch (e) { saveBudget.disabled = false; toast(e.message); }
  });
  const saveGroundingRate = h("button", { class: "btn small soft", type: "button" }, "Save search rate");
  saveGroundingRate.addEventListener("click", async () => {
    saveGroundingRate.disabled = true;
    try { await api.put("/api/admin/budget", { groundingUsdPer1000: Number(groundingRate.value) }); toast("Meta search grounding rate saved"); reload(); }
    catch (e) { saveGroundingRate.disabled = false; toast(e.message); }
  });
  const clearOthers = h("button", { class: "btn small ghost", type: "button" }, icon("trash"), "Clear them, keep " + (sp.provider || "current"));
  clearOthers.addEventListener("click", async () => {
    if (!(await confirmDialog("Clear the earlier spending?", `This removes the ${sp.other.toLocaleString("en-NG")} AI call records from other providers (for example the free Gemini period). ${sp.provider} records stay. It can't be undone.`, "Clear them"))) return;
    clearOthers.disabled = true;
    try { await api.post("/api/admin/ai-usage/clear-others", {}); toast("Cleared. Only " + sp.provider + " is counted now."); reload(); } catch (e) { clearOthers.disabled = false; toast(e.message); }
  });
  // v1.44 "I've paid the provider" starts the count again (the records are kept), with the payments listed and the last
  // one undoable; and the saved AI answers, which answer a repeated request for free.
  const fmtDay = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const moneyExact = (n) => n == null ? "—" : `₦${Number(n).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const periodLabel = sp.paidAt ? `since provider payment on ${fmtDay(sp.paidAt)}` : `since tracking began on ${fmtDay(sp.periodStart)}`;
  const businessAiSummary = h("div", { class: "notice small", style: { marginTop: "12px" } }, "Loading separate business AI spending…");
  const combinedSummary = h("div", { class: "small", style: { marginTop: "6px", fontWeight: "700" } }, "Combined estimated spend: calculating both providers…");
  const moneyPrecise = (n) => `₦${Number(n || 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const businessPayBtn = h("button", { class: "btn small", type: "button" }, icon("check"), "Mark business AI invoice paid");
  businessPayBtn.addEventListener("click", async () => {
    const amount=h("input",{class:"input num",type:"number",min:"0.01",step:"0.01",inputmode:"decimal",placeholder:"Invoice total in ₦"});
    const date=h("input",{class:"input",type:"date",value:new Date().toISOString().slice(0,10)});
    const reference=h("input",{class:"input",maxlength:100,placeholder:"Receipt or invoice reference"});
    const note=h("input",{class:"input",maxlength:200,placeholder:"Optional note"});
    if(!(await modal("Record business AI provider payment",h("div",{class:"stack"},h("p",{class:"small"},"Recording the separate provider invoice starts a fresh business AI spending cycle. The Meta/core AI spending period and cap are not changed."),h("label",{class:"field"},h("span",null,"Amount (₦)"),amount),h("label",{class:"field"},h("span",null,"Payment date"),date),h("label",{class:"field"},h("span",null,"Receipt / invoice reference"),reference),h("label",{class:"field"},h("span",null,"Note"),note)),[{label:"Cancel",class:"ghost",value:false},{label:"Record payment",value:true}])))return;
    if(!/^\d+(?:\.\d{1,2})?$/.test(amount.value))return toast("Enter a valid amount with up to two decimal places.");
    const [whole,frac=""]=amount.value.split("."), amountKobo=Number(BigInt(whole)*100n+BigInt((frac+"00").slice(0,2)));
    businessPayBtn.disabled=true;
    try{
      const bootstrap=await fetch("/api/v2/bootstrap",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:"{}"}),bs=await bootstrap.json();if(!bootstrap.ok)throw Error(bs.error||"Sign in again.");
      const post=async(path,body)=>{const r=await fetch(`/api/v2${path}`,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json","X-V2-CSRF":bs.csrf,"Idempotency-Key":crypto.randomUUID()},body:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw Object.assign(Error(d.error||"Request failed."),{status:r.status});return d;};
      if(!bs.stepUp){const password=h("input",{class:"input",type:"password",autocomplete:"current-password"});if(!(await modal("Confirm administrator account",h("div",{class:"stack"},h("p",{class:"small"},"Password confirmation is required to record a provider payment."),h("label",{class:"field"},h("span",null,"Current password"),password)),[{label:"Cancel",class:"ghost",value:false},{label:"Confirm",value:true}])))return;await post("/admin/step-up",{password:password.value});}
      await post("/admin/business-ai/payment",{amountKobo,paidAt:date.value,reference:reference.value,note:note.value});toast("Business AI provider payment recorded. A new spend cycle has started.");reload();
    }catch(e){toast(e.message);}finally{businessPayBtn.disabled=false;}
  });
  const paidBtn = h("button", { class: "btn small", type: "button" }, icon("check"), "I've paid the provider");
  paidBtn.addEventListener("click", async () => {
    const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
    const provider = h("input", { class: "input", maxlength: 60, value: "Meta Model API", placeholder: "Meta Model API" });
    const invoiceDate = h("input", { class: "input", type: "date", value: today });
    const reference = h("input", { class: "input", maxlength: 100, placeholder: "Receipt / invoice number" });
    const subtotal = h("input", { class: "input num", type: "number", min: 0, step: "0.01", inputmode: "decimal", placeholder: "e.g. 3910.57" });
    const tax = h("input", { class: "input num", type: "number", min: 0, step: "0.01", inputmode: "decimal", placeholder: "e.g. 293.29" });
    const amount = h("input", { class: "input num", type: "number", min: 0, step: "0.01", inputmode: "decimal", placeholder: Number(sp.ngn || 0).toFixed(2) });
    const note = h("input", { class: "input", maxlength: 200, placeholder: "Optional billing period or reconciliation note" });
    const yes = await modal("Confirm provider payment?", h("div", { class: "stack" },
      h("p", { class: "small", style: { margin: 0 } }, `Simrah estimates ₦${Number(sp.ngn || 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} from model tokens, ${Number(sp.searchRequests || 0).toLocaleString()} Meta grounding queries, ${Number(sp.imageCount || 0).toLocaleString()} generated images, and ${sp.taxRateKnown ? `${(sp.taxRate * 100).toFixed(2)}% estimated tax` : "tax (not calibrated yet)"} ${periodLabel}. Enter the provider receipt to reconcile it. Its subtotal and tax calibrate this estimate for this payment and future periods. Only confirming below records the payment and starts a new cost period; AI call records stay, and this action can be undone.`),
      h("div", { class: "card small", style: { background: "var(--soft, #eef5f8)" } }, "Simrah estimates model tokens and Meta search-grounding queries, applies the live exchange rate, and estimates tax from the latest confirmed receipt. Receipt amounts can still differ because of billing dates, taxes, and account-wide usage. Provider receipts do not allocate exact charges to individual learners, so learner totals remain estimates."),
      h("label", { class: "field" }, h("span", null, "Provider"), provider),
      h("label", { class: "field" }, h("span", null, "Receipt date"), invoiceDate),
      h("label", { class: "field" }, h("span", null, "Receipt / invoice number (optional)"), reference),
      h("label", { class: "field" }, h("span", null, "Subtotal in ₦ (optional)"), subtotal),
      h("label", { class: "field" }, h("span", null, "Tax in ₦ (optional)"), tax),
      h("label", { class: "field" }, h("span", null, "Total paid in ₦ (optional)"), amount),
      h("label", { class: "field" }, h("span", null, "Admin note (optional)"), note)),
    [{ label: "Back", class: "ghost", value: false }, { label: "Confirm payment", value: true }]);
    if (!yes) return;
    paidBtn.disabled = true;
    try { await api.post("/api/admin/ai-usage/paid", { provider: provider.value, invoiceDate: invoiceDate.value, reference: reference.value, subtotalNgn: subtotal.value ? Number(subtotal.value) : null, taxNgn: tax.value ? Number(tax.value) : null, amountNgn: amount.value ? Number(amount.value) : null, note: note.value }); toast("Receipt recorded. The new unpaid AI cost starts from ₦0."); reload(); } catch (e) { paidBtn.disabled = false; toast(e.message); }
  });
  const undoPaid = sp.payments?.length ? h("button", { class: "btn small ghost", type: "button" }, icon("refresh"), "Undo the last payment") : null;
  undoPaid?.addEventListener("click", async () => {
    if (!(await confirmDialog("Undo the last payment?", `The cost cleared on ${fmtDay(sp.payments[0].at)} is counted again.`, "Undo"))) return;
    try { await api.post("/api/admin/ai-usage/paid/undo", {}); toast("Undone"); reload(); } catch (e) { toast(e.message); }
  });
  const payList = sp.payments?.length
    ? h("details", { class: "fold in-card", style: { marginTop: "10px" } },
      h("summary", null, h("b", null, `Receipts & payments (${sp.payments.length})`), h("i", { class: "fold-caret", "aria-hidden": "true" })),
      h("div", { class: "stack", style: { marginTop: "10px" } },
        sp.payments.map((x) =>
          h("div", { class: "card small stack", style: { gap: "5px" } },
            h("b", null, [x.provider, x.reference && `Receipt ${x.reference}`].filter(Boolean).join(" · ") || "Provider payment"),
            h("span", null, `Receipt ${x.invoiceDate ? fmtDay(x.invoiceDate) : "date not recorded"} · confirmed ${fmtDay(x.at)} · covered ${fmtDay(x.from)} – ${fmtDay(x.at)} (${Number(x.calls || 0).toLocaleString()} calls)`),
            h("span", null, `Simrah estimate ${moneyExact(x.ngn)} · amount paid ${moneyExact(x.paidNgn)} · receipt tax ${moneyExact(x.taxNgn)}${x.subtotalNgn != null ? ` · subtotal ${moneyExact(x.subtotalNgn)}` : ""}`),
            h("span", null, `Estimate detail: ${Number(x.searchRequests || 0).toLocaleString()} search queries · ${Number(x.imageCount || 0).toLocaleString()} images · estimated tax ${moneyExact(x.estimatedTaxNgn)}${x.estimatedTaxRateKnown ? ` (${(x.estimatedTaxRate * 100).toFixed(2)}%)` : " (not calibrated)"}`),
            x.varianceNgn != null ? h("span", null, `Paid vs. estimate: ${x.varianceNgn >= 0 ? "+" : "−"}${moneyExact(Math.abs(x.varianceNgn))}`) : null,
            x.note ? h("span", { class: "muted" }, x.note) : null,
          ),
        ),
      ),
    )
    : null;

  const sv = sp.saved;
  const cacheOn = h("input", { type: "checkbox", checked: sv?.on !== false });
  const cacheDays = h("input", { class: "input num", type: "number", min: 1, max: 365, value: sv?.days ?? 60, "aria-label": "Days to keep saved answers" });
  const cacheWeb = h("input", { class: "input num", type: "number", min: 0, max: 168, value: sv?.webHours ?? 6, "aria-label": "Hours to keep web answers" });
  const saveCache = h("button", { class: "btn small soft", type: "button" }, "Save");
  const putCache = async (body, msg) => { try { await api.put("/api/admin/ai-cache", body); toast(msg); reload(); } catch (e) { toast(e.message); } };
  cacheOn.addEventListener("change", () => putCache({ on: cacheOn.checked }, cacheOn.checked ? "Saved answers on" : "Saved answers off: every request goes to the AI"));
  saveCache.addEventListener("click", () => putCache({ days: Number(cacheDays.value), webHours: Number(cacheWeb.value) }, "Saved"));
  const clearAnswers = h("button", { class: "btn small ghost", type: "button" }, icon("trash"), "Clear saved answers");
  clearAnswers.addEventListener("click", async () => {
    if (!(await confirmDialog("Clear every saved answer?", "The next time each request comes, the AI is asked (and paid) again. Do this after changing how Simrah writes or speaks, if you want the new style everywhere at once.", "Clear them"))) return;
    try { const r = await api.post("/api/admin/ai-cache/clear", {}); toast(`${r.cleared.toLocaleString()} saved answers cleared`); reload(); } catch (e) { toast(e.message); }
  });
  const cacheCard = sv ? h("div", { class: "card stack cache-card" },
    h("label", { class: "switch-row", style: { borderTop: 0, paddingTop: 0 } }, h("span", null, h("b", null, "Save AI answers to cut the cost"), h("small", null, "When the same request comes again, from anyone, the saved answer is used and nothing is paid. Rebuilding a lesson and new Get to know me questions always ask afresh.")), h("span", { class: "switch" }, cacheOn, h("i"))),
    h("div", { class: "cache-figs" },
      h("div", null, h("b", null, sv.answers.toLocaleString()), h("small", null, "answers saved")),
      h("div", null, h("b", null, sv.calls.toLocaleString()), h("small", null, `reused ${periodLabel}`)),
      h("div", null, h("b", null, sp.priced ? money(sv.ngn) : "—"), h("small", null, "not spent"))),
    h("div", { class: "row wrap", style: { gap: "10px", alignItems: "flex-end" } },
      h("label", { class: "field budget-field" }, h("span", null, "Keep answers (days)"), cacheDays),
      h("label", { class: "field budget-field" }, h("span", null, "Keep web answers (hours)"), cacheWeb, h("small", { class: "tiny muted", style: { display: "block" } }, "Jobs, news and past questions from the web. 0 never saves them.")),
      saveCache),
    h("div", { class: "row wrap", style: { gap: "8px" } }, clearAnswers)) : null;
  // v1.45 ways to spend less, all off until the administrator turns them on; changed back at any time.
  const svg = sp.savings;
  const SKIP_FAST = new Set(["test", "dev-console", "dev-code", "ocr", "ocr-pdf", "transcribe", "title"]);
  const fastPick = new Set(svg?.fastFor || []);
  const fastBox = h("div", { class: "chip-pick" });
  const drawFast = () => fastBox.replaceChildren(...Object.entries(TASK).filter(([k]) => !SKIP_FAST.has(k)).map(([k, name]) => {
    const on = fastPick.has(k);
    const b = h("button", { type: "button", class: "chip" + (on ? " on" : ""), "aria-pressed": String(on) }, name);
    b.addEventListener("click", () => { on ? fastPick.delete(k) : fastPick.add(k); drawFast(); });
    return b;
  }));
  drawFast();
  const webDepth = h("select", { class: "input" }, h("option", { value: "standard", selected: svg?.webDepth !== "light" }, "Standard: read as many pages as the search needs"),
    h("option", { value: "light", selected: svg?.webDepth === "light" }, "Light: read fewer pages (cheaper, a little less thorough)"));
  const saveSavings = h("button", { class: "btn small", type: "button" }, icon("check"), "Save");
  saveSavings.addEventListener("click", async () => {
    try { await api.put("/api/admin/ai-savings", { fastFor: [...fastPick], webDepth: webDepth.value }); toast("Saved. It applies to the next AI request."); reload(); } catch (e) { toast(e.message); }
  });
  const savingsCard = svg ? h("div", { class: "card stack" },
    h("p", { class: "small muted", style: { margin: 0 } }, "Nothing here is on until you choose it, and you can change it back at any time. Saved AI answers (above) already make every repeated request free."),
    h("div", { class: "field" }, h("span", null, "Use the fast model for these tasks"),
      h("small", { class: "muted" }, svg.fastModel ? `Fast model: ${svg.fastModel}. Main model: ${svg.mainModel || "—"}. Tasks not ticked keep the main model.` : "No fast model is set yet, so ticked tasks still use the main model. Set one in Simrah → Engine (a cheaper model of the same provider)."),
      fastBox),
    h("label", { class: "field" }, h("span", null, "Web searches"), webDepth,
      h("small", { class: "muted" }, "Career Studio, jobs, university courses, past questions and Simrah Law search the web. Most of their cost is the pages read. Works with Meta and Anthropic; Gemini decides by itself.")),
    h("div", { class: "row wrap", style: { gap: "8px" } }, saveSavings, h("a", { class: "btn small ghost", href: "/admin/build-ahead", "data-link": "" }, icon("sparkle"), "Build courses ahead"))) : null;
  const tasks = Object.entries(sp.byPurpose).sort((a, b) => b[1].ngn - a[1].ngn || b[1].output - a[1].output);
  const spendCard = h("div", { class: "card spend-card" },
    h("section", { class: "card flat", style: { marginBottom: "12px" } },
      h("b", null, "Provider spending summary"),
      h("div", { class: "small", style: { marginTop: "6px" } }, `Existing ${sp.provider || "core"} provider: ${moneyPrecise(sp.ngn)} · separate business AI provider: `, businessAiSummary),
      combinedSummary,
      h("p", { class: "tiny muted", style: { margin: "6px 0 0" } }, "The business provider uses its own key, usage ledger, price settings and cap. It does not use the existing Meta allowance. Configure its key and price under Keys & services."),
      h("div", { class: "row wrap", style: { gap: "8px", marginTop: "8px" } },businessPayBtn,h("a", { class: "btn small soft", href: "/admin/services", "data-link": "" }, "Manage business AI provider"))),
    h("div", { class: "row between wrap", style: { gap: "12px", alignItems: "flex-start" } },
      h("div", null, h("b", null, `AI spending ${periodLabel}`),
        h("div", { class: "spend-big" + (sp.over ? " over" : "") }, sp.priced || sp.ngn ? money(sp.ngn) : "—", sp.budget ? h("small", null, ` of ₦${sp.budget.toLocaleString("en-NG")}`) : null),
      h("p", { class: "tiny muted", style: { margin: "2px 0 0" } }, sp.priced ? `Uses logged model tokens (including Meta's discounted cached input), ${Number(sp.searchRequests || 0).toLocaleString()} Meta search queries, ${Number(sp.imageCount || 0).toLocaleString()} Muse Image outputs at US$0.01 each, and the live ₦${sp.rate.toLocaleString("en-NG")}/US$ rate. Your provider's bill remains authoritative.` : `No price is known for the model in use${sp.model ? ` (${sp.model})` : ""}. Set AI_PRICE_INPUT and AI_PRICE_OUTPUT (US dollars per million tokens) to estimate token costs.`)),
      h("label", { class: "field budget-field" }, h("span", null, "AI spending cap (₦)"), h("span", { class: "row", style: { gap: "8px" } }, budget, saveBudget), h("small", { class: "tiny muted" }, "Counts from the last provider payment and stays until you mark the next invoice paid.")), h("div", { class: "field budget-field" }, h("span", null, "₦ per US$1"), rate, h("label", { class: "check-row tiny" }, rateAuto, h("span", null, "Update by itself")), rateNote)),
    h("div", { class: "notice small", style: { marginTop: "12px" } }, `Estimated components: model tokens ${moneyExact(sp.tokenNgn)} · search grounding ${moneyExact(sp.groundingNgn)} at $${Number(sp.groundingRateUsdPer1000 || 0).toFixed(2)} per 1,000 · tax ${moneyExact(sp.taxNgn)}${sp.taxRateKnown ? ` at ${(sp.taxRate * 100).toFixed(2)}%, learned from the latest confirmed receipt` : " (not included until calibrated by confirming a receipt with subtotal and tax)"}. The components use the current exchange rate.`),
    h("p", { class: "tiny muted", style: { margin: "4px 0" } }, "Search-query and cached-input metering begins with this update. Older AI call records did not keep these counts and cannot be reconstructed precisely."),
    h("div", { class: "row wrap", style: { gap: "8px", alignItems: "flex-end", marginTop: "8px" } }, h("label", { class: "field budget-field" }, h("span", null, "Meta search grounding (US$ per 1,000 queries)"), groundingRate, h("small", { class: "tiny muted" }, "Default follows Meta's published $2.50 rate. Adjust it if Meta changes its price.")), saveGroundingRate),
    sp.other ? h("div", { class: "notice small row between wrap", style: { marginTop: "12px", gap: "10px" } }, h("span", null, `${sp.other.toLocaleString("en-NG")} earlier AI call${sp.other === 1 ? "" : "s"} were made with another provider, not ${sp.provider}.`), clearOthers) : null,
    h("div", { class: "row wrap", style: { gap: "8px", marginTop: "12px" } }, paidBtn, undoPaid),
    payList,
    sp.over ? h("p", { class: "notice small", style: { marginTop: "12px" } }, icon("shield"), " The cap has been reached. New course builds, Quick Solve and AI answers are paused for everyone until you mark the provider invoice as paid or raise the cap.") : null,
    tasks.length ? ledgerByArea(tasks, sp.priced, money) : h("p", { class: "small muted", style: { margin: "10px 0 0" } }, `Nothing has been sent to the AI ${periodLabel}.`),
    sp.price ? h("p", { class: "tiny muted", style: { margin: "10px 0 0" } }, `${sp.model}: $${sp.price[0]} per million tokens in, $${sp.price[1]} out (about ₦${Math.round(sp.price[0] * sp.rate).toLocaleString("en-NG")} and ₦${Math.round(sp.price[1] * sp.rate).toLocaleString("en-NG")}).`) : null);

  const linkCard = (href, ic, title, sub, badge) => h("a", { class: "card flat row-link", href, "data-link": "" }, h("span", { class: "tt-ico" }, icon(ic)),
    h("span", { class: "grow" }, h("b", null, title, badge ? h("span", { class: "pill accent", style: { marginLeft: "8px" } }, badge) : null), h("small", null, sub)), icon("next"));

  // v2.37 the admin areas, grouped and searchable (the long single list was hard to scan on a phone).
  const GROUPS = [
    ["monitor", "Monitor & reports", "Live numbers, health, usage and cost per person", ["/admin/reports", "/admin/live", "/admin/control", "/admin/who", "/admin/activity", "/admin/builds", "/admin/chat", "/admin/work", "/admin/ai-live"]],
    ["people", "People & support", "Accounts, plans, help and messages", ["/admin/learners", "/admin/business", "/admin/support", "/admin/community", "/admin/occasions", "/admin/allowances", "/admin/learner-paths", "/admin/uploads", "/admin/recovery"]],
    ["ai", "Simrah & AI", "Her voice, chat rules, knowledge and engines", ["/admin/next", "/admin/simrah", "/admin/companion", "/admin/services", "/admin/research", "/admin/features"]],
    ["content", "Content & learning", "Library, courses, Deen and certificates", ["/admin/library", "/admin/library/school-papers", "/admin/training-programs", "/admin/certificates", "/admin/deen", "/admin/games", "/admin/modules"]],
    ["app", "App & sign-in", "Settings, look, sign-in options, apps and links", ["/admin/settings", "/admin/signin", "/admin/home", "/admin/customize", "/admin/apps", "/admin/integrations"]],
    ["dev", "Developer & access", "Updates, logs, SQL, code, keys and who can do what (super admin)", ["/admin/access", "/admin/dev", "/admin/code", "/admin/services", "/admin/integrations"]],
  ];
  const adminHub = (...cards) => {
    const byHref = new Map(cards.filter((c) => c && canSeeAdmin(c.getAttribute("href"))).map((c) => [c.getAttribute("href"), c]));
    const q = h("input", { class: "input adm-search", type: "search", placeholder: "Find an admin tool: users, AI keys, library, updates…", "aria-label": "Find an admin tool" });
    const attention = cards.filter((c) => c?.querySelector(".pill") && !/accounts?$/.test(c.querySelector(".pill").textContent)).map((c) => h("a", { class: "adm-att", href: c.getAttribute("href"), "data-link": "" }, h("b", null, c.querySelector(".pill").textContent), h("small", null, c.querySelector("b").firstChild.textContent)));
    const sections = GROUPS.map(([id, title, sub, hrefs]) => { const list = hrefs.map((x) => byHref.get(x)).filter(Boolean); hrefs.forEach((x) => byHref.delete(x)); return list.length ? h("section", { class: "adm-group", "data-g": id }, h("div", { class: "adm-gh" }, h("h3", null, title), h("small", null, sub)), h("div", { class: "adm-grid" }, ...list)) : null; });
    const rest = [...byHref.values()];
    const box = h("div", { class: "adm-hub" }, ...sections, rest.length ? h("section", { class: "adm-group" }, h("div", { class: "adm-gh" }, h("h3", null, "More")), h("div", { class: "adm-grid" }, ...rest)) : null);
    q.addEventListener("input", () => { const t = q.value.trim().toLowerCase(); box.querySelectorAll(".row-link").forEach((c) => { c.hidden = !!t && !c.textContent.toLowerCase().includes(t); }); box.querySelectorAll(".adm-group").forEach((g) => { g.hidden = ![...g.querySelectorAll(".row-link")].some((c) => !c.hidden); }); });
    return h("nav", { class: "admin-links", "aria-label": "Admin areas" }, attention.length ? h("div", { class: "adm-attn" }, h("small", null, "Needs attention"), ...attention) : null, q, box);
  };
  main.className = "main wide admin-page";
  // v1.17: built for a phone first. Short tiles for each area and the rest folded with its headline number showing until opened.
  const fold = (ic, title, sub, ...body) => h("details", { class: "card fold adm-fold" },
    h("summary", null, h("span", { class: "tt-ico" }, icon(ic)), h("span", { class: "grow" }, h("b", null, title), sub ? h("small", null, sub) : null), h("i", { class: "fold-caret", "aria-hidden": "true" })),
    h("div", { class: "fold-body" }, ...body));
  const failed30 = ai.last30.reduce((n, r) => n + (r.failures || 0), 0), calls30 = ai.last30.reduce((n, r) => n + r.calls, 0);
  const fab = await import("../adminFab.js");
  const fabBack = fab.adminFabHidden() ? h("button", { class: "btn ghost small", type: "button", onclick: (e) => { fab.showAdminFab(); e.currentTarget.remove(); } }, icon("shield"), "Show the floating Administration button on this phone") : null;
  main.replaceChildren(
    h("h2", { class: "page-title" }, "Administration"), fabBack,
    adminHub(
      linkCard("/admin/signin", "lock", "Sign-in & security", "Google and Microsoft sign-in (client ID and secret), the organisation sign-in page, and who can create accounts."),
      linkCard("/admin/simrah", "sparkle", state.config.assistantName, `How ${state.config.assistantName} sounds and her house rules, features you add yourself, which parts are on, and the AI engine behind her.`),
      linkCard("/admin/builds", "refresh", "What the AI is building", "Live course builds, school courses, upgrades and past questions. Select any to pause, resume, run first or cancel.", (d.jobs || []).filter((j) => ["running", "queued", "paused"].includes(j.status)).length || null),
      linkCard("/admin/research", "flask", "Research", "The Academic research environment: choose its own AI provider (OpenRouter) and model, switch it and Autopilot on or off, set daily limits, see usage, and read or remove any research project."),
      linkCard("/admin/dev", "code", "Developer", "Updates and rollback, server log, SQL console with saved and emailed reports, speed of every route, the app's blueprint, jobs, view as and sign in as a learner."),
      linkCard("/admin/activity", "history", "Activity log", "Search and download a record of administrator actions and support work."),
      linkCard("/admin/modules", "puzzle", "Modules", "Build new parts of the app yourself, no code: pages with quizzes, forms, checklists, countdowns, videos and an Ask Simrah box. Choose where they show and who sees them."),
      linkCard("/admin/learners", "group", "Users", "Every account by category (school, university, professional, business, research), with the plan that fits each, subscriptions, access, sign-in and AI costs.", `${d.users.length} accounts`),
      linkCard('/admin/business','chart','Business accounts','Review feature requests, set business tools and assign subscriptions to business accounts.'),
      linkCard("/admin/learner-paths", "compass", "Learner pathways", "Review each learner's study choices and preview the Simrah Grow experience for every professional goal."),
      linkCard("/admin/library", "library", "The Library", `Manage books and reading, Islamic books, school and university courses, subjects, laws, and shared course approvals.${d.catalogue.mode === "off" ? " The shared catalogue is switched off." : ` ${d.catalogue.listed} shared courses listed.`}`, d.catalogue.pending ? `${d.catalogue.pending} to review` : null),
      linkCard("/admin/library/school-papers", "paper", "Build past papers ahead", "Prepare question sets for school, IJMB, certifications, promotion exams and any Library course."),
      linkCard("/admin/training-programs", "cap", "Custom training programmes", "Build a university or employer programme from Simrah modules and Library subjects, add an organization logo, and configure the completion certificate."),
      linkCard("/admin/recovery", "heart", "Reset & Rise", "Access requests, call requests and the learner help directory. Private enrollment, check-ins, plans and conversations stay hidden from administrators.", d.recoveryWaiting || null),
      linkCard("/admin/games", "puzzle", "Brain training games", "Switch each game (Whot, Word Grid, Chess, Ludo, Draughts and the puzzles) on or off for everyone, and see how much each is played."),
      linkCard("/admin/home", "home", "Home screen", "Choose what learners see on Home and in what order, for everyone or per kind of learner."),
      linkCard("/admin/customize", "palette", "Customise", "Your own styles (CSS), rename anything in the app, roll features out to a few learners first, and beta testers."),
      linkCard("/admin/code", "code", "Code & files", "Change the app itself without cPanel: code, pages, pictures, packages, server settings, the data folder and the database, with history and undo."),
      linkCard("/admin/services", "key", "Keys & services", "Change the AI provider, models and key, Simrah's voice key, Paystack, email and WhatsApp here, with no restart."),
      linkCard("/admin/apps", "phone", "Phone apps", "Simrah on Google Play and the App Store: app links, iPhone notifications, and plans in the apps."),
      linkCard("/admin/integrations", "globe", "Integrations", "Webhooks to Zapier, Make, Slack or your own system, read-only API keys, and live data in Google Sheets."),
      linkCard("/admin/who", "group", "Who uses what", "Every part of the app with how many learners use it. Tap one to see who: names, emails, phone numbers and dates."),
      linkCard("/admin/live", "activity", "Live control", "Everything live from your phone: who is online, AI health, errors, one-tap switches, which plans include each app, any person's plan, and search engines (Google, Bing)."),
      linkCard("/admin/control", "chart", "Command centre", "Live numbers, system health, what needs attention, and switches for maintenance, AI, sign-ups and messages.", d.attention?.length || null),
      linkCard("/admin/occasions", "mail", "Messages & announcements", "Email or notify chosen learners, greet everyone on special days, or announce news. Send now or schedule."),
      linkCard("/admin/settings", "sliders", "App settings", `${d.billing ? "Learners pay for plans" : "Free pilot"} · plans and prices, Paystack, features, sign-up, announcement, nudges, company.`),
      linkCard("/admin/chat", "chat", "Simrah Chat & portrait", "Chat usage, rules (tone, instructions, blocked topics, web, memory, daily limit) and Simrah's header portrait."),
      linkCard("/admin/ai-live", "activity", "Live AI usage", "Watch the AI being used right now: who is using it, for which task, what each person and each task has cost, failures, and a live feed."),
      linkCard("/admin/next", "sparkle", "Simrah Next", "Voice chat in Nigerian languages, WhatsApp, local knowledge, the trader's book, routines, bills, family accounts, passes and the new chat screen. Built in, not live: one switch makes them live."),
      linkCard("/admin/work", "layers", "Simrah Work & unrestricted chat", "Switch Work and Unrestricted chat on for everyone or for chosen people (off by default), set limits, install plugins from GitHub, and see how much AI it saved."),
      linkCard("/admin/features", "grid", "Simrah features & services", "Super admin controls for every app module, feature and service."),
      linkCard("/admin/allowances", "target", "Allowances", d.quota.limited ? `Everyone gets ${d.quota.defaults.courses} course uploads and ${d.quota.defaults.solves} Quick Solves a week. Answer requests for more.` : "Weekly allowances are not used while paid plans are on.", d.quota.pending ? `${d.quota.pending} waiting` : null),
      linkCard("/admin/certificates", "award", "Certificates", "Preview and edit the BECE, WAEC NECO and JAMB, Deen Academy, Nikah and Usrah certificates, and see, withdraw or restore the ones issued."),
      linkCard("/admin/deen", "crescent", "My Deen", "Recordings in Arabic and Hausa, the Hijri date, prices for Zakat, Zakat al-Fitr and fidya, Simrah's hadith notes, previewing Ramadan, and how learners use it."),
      linkCard("/admin/uploads", "file", "Learners' uploads", "See the text of any upload, download originals, delete files or courses."),
      linkCard("/admin/companion", "chat", `${state.config.assistantName}'s knowledge`, "Contact details she gives out, and your own questions and answers."),
      linkCard("/admin/community", "group", "Community", "Study Circle reports, bans, and institutions learners asked to add to the list.", d.community ? `${d.community} to check` : null),
      linkCard("/admin/reports", "chart", "Usage & cost reports", "What each person did with the AI and what it cost: any dates, by task, day by day, with a spreadsheet download."),
      linkCard("/admin/access", "lock", "Admin access", "Who is super admin, full admin, or limited to chosen areas (People, Content, Research…). Super admin only."),
      linkCard("/admin/support", "lifebuoy", "Support requests", "Problems and ideas learners send from Help and support. Reply and it reaches them in the app.", d.support ? `${d.support} open` : null)),
    fold("trend", "AI spending", sp.priced || sp.ngn ? `${money(sp.ngn)} ${periodLabel}${sp.budget ? ` of ₦${sp.budget.toLocaleString("en-NG")}` : ""}${sp.over ? " · cap reached" : ""}` : "No price known yet", spendCard),
    savingsCard ? fold("trend", "Ways to spend less", svg.fastFor.length || svg.webDepth === "light" ? [svg.fastFor.length ? `${svg.fastFor.length} task${svg.fastFor.length === 1 ? "" : "s"} on the fast model` : null, svg.webDepth === "light" ? "light web searches" : null].filter(Boolean).join(" · ") : "Nothing switched on", savingsCard) : null,
    cacheCard ? fold("saved", "Saved AI answers", sv.on ? `${sv.answers.toLocaleString()} saved · ${sp.priced ? money(sv.ngn) : sv.calls.toLocaleString() + " calls"} not spent ${periodLabel}` : "Off", cacheCard) : null,
    fold("sparkle", "AI engine", ai.enabled ? `${ai.provider} · ${ai.model}${calls30 ? ` · ${failed30} of ${calls30.toLocaleString()} calls failed (30 days)` : ""}` : "Off",
      ai.enabled
        ? h("p", { class: "small" }, `On — ${ai.provider} · ${ai.model}. `, ai.waiting ? h("b", null, `${ai.waiting} of ${ai.lessons} lessons are still waiting to be written by the AI`) : `All ${ai.lessons} lessons are written by the AI`, ai.waiting ? " (it retries every 5 minutes; if the number does not fall, check the errors below)." : ".", ai.web ? " Web search for past questions: on." : " Web search for past questions needs Gemini or Anthropic.")
        : h("p", { class: "small notice" }, "Off. Lessons use the built-in engine. Set AI_PROVIDER, AI_MODEL and AI_API_KEY in the app's environment to switch it on."),
      (() => { const failed = ai.last30.reduce((n, r) => n + (r.failures || 0), 0); const calls = ai.last30.reduce((n, r) => n + r.calls, 0); return calls ? h("p", { class: "small muted", style: { margin: "6px 0" } }, `Last 30 days: ${calls.toLocaleString()} calls, ${failed ? `${failed} failed` : "none failed"}.`) : null; })(),
      ai.enabled && (ai.fastModel || ai.solveModel) ? h("p", { class: "tiny muted", style: { margin: "4px 0" } }, [ai.fastModel ? `Fast tasks: ${ai.fastModel}` : null, ai.solveModel ? `Quick Solve: ${ai.solveModel}` : null].filter(Boolean).join(" · ")) : null,
      ai.paused ? h("p", { class: "small notice" }, ai.paused) : null,
      ai.recentErrors.length ? h("details", null, h("summary", null, "Recent AI errors"), ai.recentErrors.map((e) => h("p", { class: "tiny" }, `${e.created_at.slice(0, 16)} ${e.purpose}: ${e.error}`))) : null,
      lessonCheck(),
      aiTest()),
    fold("key", "Invitations", `${d.invites.length} active · sign-up is by invitation`, h("div", { class: "row between" }, h("span", { class: "small muted" }, "Sign-up is invitation-only during the pilot."), invite),
      h("p", { class: "small muted" }, "Sign-up is invitation-only during the pilot."),
      d.invites.length ? h("table", { class: "table" }, h("tr", null, h("th", null, "Note"), h("th", null, "Used"), h("th", null, "Expires")),
        d.invites.map((i) => h("tr", null, h("td", null, i.note || "—"), h("td", null, `${i.uses}/${i.max_uses}`), h("td", null, i.expires_at ? i.expires_at.slice(0, 10) : "never")))) : null),
    fold("saved", "Storage", `${(d.storage.uploadsBytes / 1048576).toFixed(1)} MB held`,
      h("p", { class: "small" }, `${(d.storage.uploadsBytes / 1048576).toFixed(1)} MB of uploaded files held · ${d.storage.originalsRemoved} originals removed after processing`),
      h("p", { class: "tiny muted" }, d.storage.keepOriginals ? "Originals are kept (compressed where possible)." : `Originals are deleted once lessons are built; the extracted text is kept. Per-learner limit ${d.storage.quotaMb} MB.`)),
    fold("image", "Link preview card", `${cardLabel[settings.shareCard][0]} in use`,
      h("p", { class: "small muted" }, "The picture WhatsApp, Facebook, LinkedIn and others show when someone shares the site's link. Each app decides for itself whether to draw it big or as a small thumbnail, so there are two shapes. To see which your WhatsApp shows big, copy each test link and send it to yourself from your phone."),
      shareCards,
      h("p", { class: "tiny muted", style: { marginTop: "10px" } }, "WhatsApp remembers a link's preview for a while. After switching, share the link with something new on the end (for example ", h("code", null, `${site.replace(/^https?:\/\//, "")}/?s=2`), ") to see the change.")),
  );
  (async () => {
    try {
      const boot = await fetch("/api/v2/bootstrap", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: "{}" });
      const bs = await boot.json(); if (!boot.ok || !bs.csrf) throw Error(bs.error || "Admin session unavailable.");
      const response = await fetch("/api/v2/admin/business-ai/spend", { credentials: "same-origin", headers: { "X-V2-CSRF": bs.csrf } });
      const b = await response.json(); if (!response.ok) throw Error(b.error || "Business AI spending is unavailable.");
      const combined = Number(sp.ngn || 0) + Number(b.ngn || 0);
      businessAiSummary.replaceWith(h("span", null, `${b.configured ? `${moneyPrecise(b.ngn)} since ${b.lastPayment ? `provider payment on ${fmtDay(new Date(b.lastPayment.paidAt).toISOString())}` : "tracking began"} · cap ${b.cap ? `₦${Number(b.cap).toLocaleString("en-NG")}` : "not set"}` : "Not configured"} · ${Number(b.calls || 0).toLocaleString()} calls · ${b.imageProvider === "fal" ? "fal images" : "existing image provider"} · ${b.videoConfigured ? "fal video ready" : "fal video key not set"}${b.reservedNgn ? ` · ${moneyPrecise(b.reservedNgn)} reserved for queued videos` : ""}`));
      combinedSummary.textContent = `Combined estimated spend: ${moneyPrecise(combined)} · existing ${moneyPrecise(sp.ngn)} + business ${moneyPrecise(b.ngn)}.`;
      if (b.byPurpose?.length) {
        const table = h("table", { class: "table" }, h("tr", null, h("th", null, "Business AI task"), h("th", null, "Calls"), h("th", null, "Tokens in / out"), h("th", null, "Estimated cost")), ...b.byPurpose.map(x => h("tr", null, h("td", null, taskName(`business-${x.purpose}`)), h("td", null, Number(x.calls).toLocaleString()), h("td", null, `${Number(x.inputTokens).toLocaleString()} / ${Number(x.outputTokens).toLocaleString()}`), h("td", null, moneyPrecise(x.costNgn)))));
        main.querySelector(".spend-card .card.flat")?.append(table);
      }
      if(b.pendingJobs?.length){const panel=h('div',{class:'notice small',style:{marginTop:'12px'}},h('b',null,'Queued business videos · reserved budget'));
        for(const job of b.pendingJobs){const release=h('button',{class:'btn small ghost',type:'button'},'Release unconfirmed request');release.hidden=job.state!=='submitting'||Date.now()-job.createdAt<300000;
          release.onclick=async()=>{const reason=h('input',{class:'input',placeholder:'Reason after checking the fal provider dashboard',minlength:8});if(!(await modal('Release unconfirmed reservation',h('div',{class:'stack'},h('p',null,'Only release an unconfirmed submission after checking whether the provider billed it.'),reason),[{label:'Cancel',class:'ghost',value:false},{label:'Release reservation',value:true}])))return;
            try{const boot=await fetch('/api/v2/bootstrap',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}'}),bs=await boot.json();const post=async(path,body)=>{const r=await fetch('/api/v2'+path,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-V2-CSRF':bs.csrf,'Idempotency-Key':crypto.randomUUID()},body:JSON.stringify(body)}),d=await r.json();if(!r.ok)throw Error(d.error||'Request failed.');return d;};if(!bs.stepUp){const password=h('input',{class:'input',type:'password',autocomplete:'current-password'});if(!(await modal('Confirm administrator account',password,[{label:'Cancel',class:'ghost',value:false},{label:'Confirm',value:true}])))return;await post('/admin/step-up',{password:password.value});}await post(`/admin/business-ai/jobs/${job.id}/release`,{reason:reason.value});toast('Unconfirmed reservation released.');reload();}catch(e){toast(e.message);}};
          panel.append(h('div',{class:'row wrap',style:{gap:'8px',marginTop:'8px'}},h('span',null,`${job.state} · ${job.userId} · ${moneyPrecise(job.estimatedCostNgn)} · ${new Date(job.createdAt).toLocaleString()}`),release));}
        main.querySelector('.spend-card .card.flat')?.append(panel);
      }
    } catch (e) { businessAiSummary.textContent = e.message; }
  })();
}
/**
 * Full control over one account: role, plan, pausing sign-in, a temporary password, and deletion; and (v1.29) access,
 * a reset link, a chosen password, signing out everywhere and a note (adminLearner.js).
 * Resolves true when something changed (so the page reloads).
 */
export async function manageAccount(u, d, { quota = null, defaults = null } = {}) {
  let changed = false;
  await sheet(u.name, (done) => {
    const out = h("div", { class: "acct" });
    // v2.31 two more roles (Business, Researcher), and every plan in one list: learning, Research and Business.
    const curRole = u.role === "admin" ? "admin" : u.learnerType === "self-employed" ? "business" : u.learnerType === "researcher" ? "researcher" : "learner";
    const role = h("select", { class: "input" }, [["learner", "Learner"], ["business", "Business"], ["researcher", "Researcher"], ["admin", "Administrator (full control)"]].map(([v, l]) => h("option", { value: v, selected: curRole === v }, l)));
    const RPLANS = [["research:scholar", "Research · Scholar"], ["research:postgrad", "Research · Postgraduate"], ["research:faculty", "Research · Faculty & Professional"]];
    const BPLANS = [["business:biz-starter-month", "Business · Starter"], ["business:biz-growth-month", "Business · Growth"], ["business:biz-scale-month", "Business · Scale"]];
    const fitsFirst = curRole === "business" ? "business" : curRole === "researcher" ? "research" : "learn";
    const groups = [["learn", "Learning plans", d.plans.map((p) => [`learn:${p.id}`, p.name])], ["research", "Research plans", RPLANS], ["business", "Business plans", BPLANS]].sort((a, b) => (a[0] === fitsFirst ? -1 : b[0] === fitsFirst ? 1 : 0));
    const plan = h("select", { class: "input" }, ...groups.map(([k, label, list]) => h("optgroup", { label: label + (k === fitsFirst ? " (fits this account)" : "") }, ...list.map(([v, l]) => h("option", { value: v, selected: k === "learn" ? v === `learn:${u.plan || "free"}` && fitsFirst === "learn" : false }, l)))));
    // v1.63.1 a set length, or a specific end date the administrator picks
    const months = h("select", { class: "input", "aria-label": "Plan duration" }, [...[1, 3, 6, 12].map((m) => h("option", { value: m }, `${m} month${m === 1 ? "" : "s"}`)), h("option", { value: "date" }, "Choose expiry date…")]);
    const tomorrow = new Date(Date.now() + 86400_000).toISOString().slice(0, 10);
    const untilDate = h("input", { class: "input", type: "date", min: tomorrow, value: u.plan_until && u.plan_until.slice(0, 10) > tomorrow ? u.plan_until.slice(0, 10) : "", "aria-label": "Plan expiry date", hidden: true });
    months.addEventListener("change", () => { untilDate.hidden = months.value !== "date"; if (!untilDate.hidden) untilDate.focus(); });
    const act = async (fn, msg) => { try { await fn(); changed = true; toast(msg); return true; } catch (e) { toast(e.message); return false; } };
    const saveRole = h("button", { class: "btn soft small", type: "button" }, "Save role");
    saveRole.addEventListener("click", () => act(() => api.patch(`/api/admin/users/${u.id}`, { role: role.value }), `${u.name} is now ${({ admin: "an administrator", business: "a Business account", researcher: "a Researcher", learner: "a learner" })[role.value]}`));
    const planNote = h("small", { class: "muted" }, u.plan_until ? `Current plan expires ${u.plan_until.slice(0, 10)}` : "");
    const savePlan = h("button", { class: "btn soft small", type: "button" }, "Set plan");
    savePlan.addEventListener("click", async () => {
      try {
        const [kind, pid] = plan.value.split(":");
        if (months.value === "date" && pid !== "free" && !untilDate.value) { toast("Choose the date the plan ends."); untilDate.focus(); return; }
        if (kind === "research") { const r = await api.post(`/api/admin/users/${u.id}/research-plan`, months.value === "date" ? { plan: pid, until: untilDate.value } : { plan: pid, months: Number(months.value) }); changed = true; planNote.textContent = `Research plan until ${r.sub.ends_at.slice(0, 10)}`; return toast(`${u.name}: ${plan.selectedOptions[0].textContent} until ${r.sub.ends_at.slice(0, 10)}. We've emailed them.`); }
        if (kind === "business") { const days = months.value === "date" ? Math.max(1, Math.ceil((Date.parse(untilDate.value) - Date.now()) / 864e5)) : Math.round(Number(months.value) * 30.44); const r = await api.post(`/api/admin/users/${u.id}/business-plan`, { plan: pid, days: Math.min(366, days) }); changed = true; planNote.textContent = `Business ${r.tier} until ${new Date(r.expiresAt).toISOString().slice(0, 10)}`; return toast(`${u.name}: ${plan.selectedOptions[0].textContent} until ${new Date(r.expiresAt).toLocaleDateString()}. We've emailed them.`); }
        const r = await api.post(`/api/admin/users/${u.id}/plan`, months.value === "date" ? { plan: pid, until: untilDate.value } : { plan: pid, months: Number(months.value) });
        u.plan = pid; u.plan_until = r.until; changed = true;
        planNote.textContent = r.until ? `Current plan expires ${r.until.slice(0, 10)}` : "";
        // v1.17: an upgrade is emailed to the learner.
        toast(`${u.name}: ${plan.selectedOptions[0].textContent}${r.until ? ` until ${new Date(r.until).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}` : ""}${r.emailed ? ". We've emailed them." : ""}`);
      } catch (e) { toast(e.message); }
    });
    const allowance = quota ? h("button", { class: "btn ghost small", type: "button", onclick: async () => { if (await editLearner(quota, defaults)) { changed = true; toast("Allowance saved"); } } }, icon("target"), "Change allowance") : null;
    const pause = h("button", { class: "btn ghost small", type: "button" }, icon(u.suspended ? "check" : "lock"), u.suspended ? "Let them sign in again" : "Pause this account");
    pause.addEventListener("click", async () => {
      if (!u.suspended && !(await confirmDialog("Pause this account?", `${u.name} is signed out and can't sign in until you allow it again. Nothing is deleted.`, "Pause"))) return;
      if (await act(() => api.patch(`/api/admin/users/${u.id}`, { suspended: !u.suspended }), u.suspended ? "Account active again" : "Account paused")) done(true);
    });
    const temp = h("button", { class: "btn ghost small", type: "button" }, icon("key"), "Give a temporary password");
    temp.addEventListener("click", async () => {
      if (!(await confirmDialog("Make a temporary password?", `${u.name}'s current password stops working and they are signed out everywhere. Give them the new one privately; they can change it from Me.`, "Make one"))) return;
      try {
        const r = await api.post(`/api/admin/users/${u.id}/password`, {});
        changed = true;
        await modal("Temporary password", h("div", null, h("p", { class: "muted" }, `For ${u.email}. It's shown only once.`), h("p", { class: "code center" }, r.password)), [{ label: "Done", value: true }]);
      } catch (e) { toast(e.message); }
    });
    // v1.16: correct an email address typed wrongly at sign-up.
    const email = h("input", { class: "input", type: "email", value: u.email, autocomplete: "off", "aria-label": "Email address" });
    const saveEmail = h("button", { class: "btn soft small", type: "button" }, "Fix email");
    saveEmail.addEventListener("click", async () => {
      const next = email.value.trim().toLowerCase();
      if (next === u.email.toLowerCase()) return toast("That's already their email address.");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next)) return toast("Enter a valid email address.");
      if (!(await confirmDialog("Change their email address?", `${u.name} will sign in with ${next} from now on, with the same password. Emails from ${state.config.appName} go there too, and a short note goes to the new address to tell them.`, "Change it"))) return;
      if (await act(async () => { const r = await api.patch(`/api/admin/users/${u.id}`, { email: next }); u.email = r.email; email.value = r.email; confirmBox.placeholder = r.email; emailNote.textContent = r.email; }, `Email changed to ${next}`)) email.blur();
    });
    const emailNote = h("span", null, u.email);
    const confirmBox = h("input", { class: "input", placeholder: u.email, autocomplete: "off" });
    const del = h("button", { class: "btn danger small", type: "button" }, icon("trash"), "Delete account and all their data");
    del.addEventListener("click", async () => {
      if (confirmBox.value.trim().toLowerCase() !== u.email.toLowerCase()) return toast("Type their email address exactly to confirm.");
      if (await act(() => api.del(`/api/admin/users/${u.id}`, { confirm: confirmBox.value.trim() }), "Account deleted")) done(true);
    });
    out.append(
      // v2.31 Business and Research accounts are identified by their email address.
      h("p", { class: "small", style: { marginTop: 0 } }, h("b", null, "User ID: "), ["business", "researcher"].includes(curRole) ? u.email : u.id),
      h("p", { class: "small muted", style: { marginTop: 0 } }, emailNote, " · joined ", (u.created_at || "").slice(0, 10), u.last_active ? ` · last active ${u.last_active}` : ""),
      h("div", { class: "field" }, h("span", null, "Email address"), h("div", { class: "row", style: { gap: "8px" } }, email, saveEmail),
        h("small", { class: "muted" }, "Typed it wrongly when signing up? Correct it here. Their password and everything else stay the same.")),
      h("div", { class: "field" }, h("span", null, "Role"), h("div", { class: "row", style: { gap: "8px" } }, role, saveRole)),
      h("div", { class: "field" }, h("span", null, d.billing ? "Plan" : "Plan (used when charging is on)"), h("div", { class: "row wrap", style: { gap: "8px" } }, plan, months, untilDate, savePlan), planNote),
      h("div", { class: "row wrap", style: { gap: "8px", margin: "10px 0" } }, h("button", { class: "btn soft small", type: "button", onclick: () => { done(false); go(`/admin/occasions?to=${encodeURIComponent(u.id)}`); } }, icon("mail"), "Send a message"), allowance, pause, temp),
      // v1.29: numbers, unlimited use, giving or removing each feature, reset link, password, sign-out, note.
      learnerPanel(u, { onChange: () => (changed = true), signInAs: u.role === "admin" || u.suspended ? null : h("button", { class: "btn ghost small", type: "button", onclick: async () => {
        if (!(await confirmDialog(`Sign in as ${u.name}?`, "For up to two hours you see exactly what they see. Their password, email and payments stay locked. A banner takes you back.", "Sign in as them"))) return;
        try { await api.post("/api/admin/dev/act", { user: u.id }); location.href = "/"; } catch (e) { toast(e.message); }
      } }, icon("eye"), "Sign in as them") }),
      h("details", { class: "danger-zone" }, h("summary", null, "Delete this account"),
        h("p", { class: "small muted" }, "Removes their courses, uploads, progress and history. Payment records stay, without their name. This can't be undone."),
        h("label", { class: "field" }, h("span", null, "Type their email to confirm"), confirmBox), del));
    return out;
  });
  return changed;
}

// v1.8.5: "Test the AI" — asks the provider which models the key can use and sends one word to each model in use.
/** v2.18 evidence that each exam's lessons are written once: counts, and the same lesson compared across courses. */
function lessonCheck() {
  const out = h("div", { class: "stack" });
  const run = async () => {
    out.replaceChildren(h("p", { class: "small muted" }, "Checking…"));
    try {
      const r = await api.get("/api/admin/lesson-upgrade-check"), n = (x) => Number(x || 0).toLocaleString();
      const verdict = r.separatelyWritten ? ["notice", `${n(r.separatelyWritten)} topic${r.separatelyWritten === 1 ? " is" : "s are"} still written separately in different exam courses. Leave the upgrade running; run this check again.`] : ["notice info", "No topic is written twice across WAEC, BECE, IJMB or JAMB courses."];
      out.replaceChildren(
        h("p", { class: `small ${verdict[0]}` }, verdict[1]),
        h("div", { class: "kit-stats" }, [["Lessons written by AI", r.lessons.written], ["Still waiting", r.lessons.waiting], ["Shared, not rewritten", r.sharedLessons], ["Repeat courses", r.shadowCourses]].map(([l, v]) => h("div", { class: "stat" }, h("b", null, n(v)), h("small", null, l)))),
        h("p", { class: "small muted" }, `Upgrade jobs: ${n(r.jobs.active)} active · ${n(r.jobs.doneToday)} finished today · ${n(r.jobs.heldAsShared)} cancelled because the course shares WAEC or BECE lessons. ${r.shadowWaiting ? n(r.shadowWaiting) + " repeat lessons are waiting for their master lesson." : ""}`),
        r.aiCallsToday.length ? h("p", { class: "small muted" }, "AI calls today: " + r.aiCallsToday.map((c) => `${c.purpose} ${n(c.calls)}`).join(" · ")) : null,
        r.samples.length ? h("div", { class: "stack" }, h("b", null, "Same lesson, compared word for word"), ...r.samples.map((s) => h("div", { class: "card tight" }, h("b", null, `${s.subject}: ${s.topic}`), h("p", { class: "tiny muted" }, `Written once in ${s.master}`), ...s.repeats.map((x) => h("p", { class: "tiny" }, `${x.state === "identical lesson" ? "✓" : "•"} ${x.course} (${x.cls || x.track || ""}): ${x.state}`))))) : h("p", { class: "small muted" }, "No repeat courses exist yet, so there is nothing to compare."),
        h("p", { class: "tiny muted" }, "To see it live: note the number of lessons written, wait for an upgrade round, and open this check again. The written number rises only for WAEC, BECE, IJMB and JAMB courses, while repeat courses fill by copying."));
    } catch (e) { out.replaceChildren(h("p", { class: "small notice" }, e.message)); }
  };
  return h("details", { class: "lesson-check", ontoggle: (e) => { if (e.currentTarget.open && !out.childElementCount) run(); } }, h("summary", null, "Check lesson upgrades"), out, h("button", { class: "btn soft small", type: "button", onclick: run }, icon("refresh"), "Check again"));
}

function aiTest() {
  const out = h("div", { class: "ai-test" });
  const btn = h("button", { class: "btn small soft", type: "button" }, icon("refresh"), " Test the AI");
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    out.replaceChildren(h("p", { class: "tiny muted" }, "Asking the provider… this takes up to a minute."));
    try {
      const r = await api.post("/api/admin/ai/test", {});
      out.replaceChildren(
        h("p", { class: "tiny" }, `Provider: ${r.provider || "none"}${r.baseUrl ? ` at ${r.baseUrl}` : ""}. Key: ${r.key.set ? `set, ${r.key.length} characters` : "not set"}.`),
        ...r.tests.map((t) => h("p", { class: "tiny" }, h("b", { style: { color: t.ok ? "var(--ok, #15803d)" : "var(--bad, #b91c1c)" } }, t.ok ? "✓ " : "✗ "), `${t.model}: `, t.ok ? `answered in ${(t.ms / 1000).toFixed(1)}s` : t.error)),
        r.alternatives?.length ? h("p", { class: "tiny muted", style: { margin: "8px 0 2px" } }, "Other models tried:") : null,
        ...(r.alternatives || []).map((t) => h("p", { class: "tiny" }, h("b", { style: { color: t.ok ? "var(--ok, #15803d)" : "var(--bad, #b91c1c)" } }, t.ok ? "✓ " : "✗ "), `${t.model}: `, t.ok ? `answered in ${(t.ms / 1000).toFixed(1)}s` : t.error)),
        r.available ? h("details", null, h("summary", { class: "tiny" }, `Models this key can use (${r.available.length})`), h("p", { class: "tiny muted" }, r.available.join(", ") || "none")) : r.listError ? h("p", { class: "tiny muted" }, `Could not list the key's models: ${r.listError}`) : null,
        ...r.advice.map((a) => h("p", { class: "small notice" }, a)));
    } catch (e) {
      out.replaceChildren(h("p", { class: "small notice" }, e.message));
    }
    btn.disabled = false;
  });
  return h("div", { style: { marginTop: "8px" } }, btn, out);
}

/** v2.41 the AI spending ledger grouped by area (Simrah Chat, Research, Business, Docs…), each job on its own row. */
function ledgerByArea(tasks, priced, money) {
  const areas = new Map();
  for (const [k, v] of tasks) { const a = areaOf(k); const g = areas.get(a) || { calls: 0, ngn: 0, rows: [] }; g.calls += v.calls; g.ngn += v.ngn || 0; g.rows.push([k, v]); areas.set(a, g); }
  const q = h("input", { class: "input", type: "search", placeholder: "Filter tasks, e.g. research or slides", "aria-label": "Filter AI tasks" });
  const box = h("div", { class: "ledger" }, [...areas.entries()].sort((a, b) => b[1].ngn - a[1].ngn || b[1].calls - a[1].calls).map(([area, g]) => h("details", { class: "ledger-area", open: true },
    h("summary", null, h("span", { class: "ledger-name" }, h("b", null, area), h("small", { class: "muted" }, `${g.calls.toLocaleString()} call${g.calls === 1 ? "" : "s"} · ${g.rows.length} task${g.rows.length === 1 ? "" : "s"}`)), h("b", { class: "ledger-sum" }, priced ? money(g.ngn) : "—")),
    g.rows.map(([k, v]) => h("div", { class: "ledger-row", "data-k": `${k} ${taskName(k)}`.toLowerCase() },
      h("span", { class: "grow" }, h("b", null, taskName(k)), h("small", { class: "muted" }, `${k} · ${v.calls} call${v.calls === 1 ? "" : "s"} · ${v.input.toLocaleString()} in / ${v.output.toLocaleString()} out${v.cachedInput ? ` · ${Number(v.cachedInput).toLocaleString()} cached` : ""}${v.searchRequests ? ` · ${v.searchRequests} web queries` : ""}${v.imageCount ? ` · ${v.imageCount} images` : ""}`)),
      h("b", null, priced ? money(v.ngn) : "—"))))));
  q.addEventListener("input", () => { const t = q.value.trim().toLowerCase(); box.querySelectorAll(".ledger-row").forEach((r) => { r.hidden = !!t && !r.dataset.k.includes(t); }); box.querySelectorAll(".ledger-area").forEach((d) => { d.hidden = ![...d.querySelectorAll(".ledger-row")].some((r) => !r.hidden); }); });
  return h("div", { class: "stack", style: { marginTop: "12px" } }, h("b", null, "Where the AI spend went"), q, box);
}

/* v2.65 The Administration home for an administrator limited to chosen areas: their areas' screens only. */
const AREA_LINKS = [
  ["/admin/reports", "chart", "Usage & cost reports", "What each person did with the AI and what it cost."],
  ["/admin/live", "activity", "Live control", "Who is online, AI health and one-tap switches."],
  ["/admin/control", "chart", "Command centre", "Live numbers, system health and what needs attention."],
  ["/admin/who", "group", "Who uses what", "Every part of the app and who uses it."],
  ["/admin/ai-live", "activity", "Live AI usage", "The AI being used right now."],
  ["/admin/activity", "history", "Activity log", "Administrator actions and support work."],
  ["/admin/learners", "group", "Users", "Every account, plan, access and sign-in."],
  ["/admin/support", "lifebuoy", "Support requests", "Problems and ideas learners send."],
  ["/admin/occasions", "mail", "Messages & announcements", "Email or notify learners, now or scheduled."],
  ["/admin/community", "group", "Community", "Study Circle reports and bans."],
  ["/admin/allowances", "target", "Allowances", "Weekly allowances and requests for more."],
  ["/admin/learner-paths", "compass", "Learner pathways", "Each learner's study choices."],
  ["/admin/uploads", "file", "Learners' uploads", "Uploaded files and courses."],
  ["/admin/recovery", "heart", "Reset & Rise", "Access and call requests."],
  ["/admin/library", "library", "The Library", "Books, courses, subjects, laws and shared courses."],
  ["/admin/library/school-papers", "paper", "Build past papers ahead", "Question sets for exams."],
  ["/admin/training-programs", "cap", "Training programmes", "University and employer programmes."],
  ["/admin/certificates", "award", "Certificates", "Templates, issued certificates."],
  ["/admin/games", "puzzle", "Brain training games", "Games on or off, and play counts."],
  ["/admin/modules", "puzzle", "Modules", "Build new parts of the app without code."],
  ["/admin/deen", "crescent", "My Deen", "Recordings, Hijri date, Zakat prices, hadith notes."],
  ["/admin/simrah", "sparkle", "Simrah", "Her voice, house rules and features."],
  ["/admin/chat", "chat", "Simrah Chat", "Chat rules, limits and portrait."],
  ["/admin/next", "sparkle", "Simrah Next", "Voice, WhatsApp, local knowledge and more."],
  ["/admin/work", "layers", "Simrah Work", "Work and unrestricted chat."],
  ["/admin/companion", "chat", "Simrah's knowledge", "Contact details and your own Q&A."],
  ["/admin/research", "flask", "Research", "The research environment, model, limits and projects."],
  ["/admin/business", "chart", "Business accounts", "Feature requests, tools and subscriptions."],
  ["/admin/settings", "sliders", "App settings", "Plans, prices, features and sign-up."],
  ["/admin/home", "home", "Home screen", "What learners see on Home."],
  ["/admin/customize", "palette", "Customise", "Styles, renaming and roll-outs."],
  ["/admin/apps", "phone", "Phone apps", "Store links and plans in the apps."],
  ["/admin/signin", "lock", "Sign-in & security", "Google and Microsoft sign-in, who can sign up."],
];
function areaHub({ main }) {
  main.className = "main wide admin-page";
  const a = state.user.adminAccess;
  const cards = AREA_LINKS.filter(([href]) => canSeeAdmin(href)).map(([href, ic, title, sub]) => h("a", { class: "card flat row-link", href, "data-link": "" }, h("span", { class: "tt-ico" }, icon(ic)), h("span", { class: "grow" }, h("b", null, title), h("small", null, sub)), icon("next")));
  main.replaceChildren(h("h2", { class: "page-title" }, "Administration"),
    h("p", { class: "muted small" }, `Your access: ${a.areas.map((x) => a.names?.[x] || x).join(", ") || "no areas yet"}. A super admin can change it in Admin access.`),
    h("nav", { class: "admin-links", "aria-label": "Admin areas" }, h("div", { class: "adm-grid" }, ...cards)));
}
