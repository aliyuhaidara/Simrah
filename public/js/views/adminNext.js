// v2.64 Administration → Simrah Next. One dedicated switch makes the new everyday-assistant features live for everyone;
// until then only administrators see them (to try them first). Each feature has its own switch too, and the services
// some of them need (bill payments, WhatsApp, Paystack) are set up here or in Keys & services.
import { api } from "../api.js";
import { h, icon, toast, confirmDialog } from "../ui.js";

const naira = (n) => `₦${Math.round(Number(n) || 0).toLocaleString("en-NG")}`;
const STATUS = { done: "Done", pending: "Waiting", vending: "Delivering", refund: "REFUND", failed: "Failed", abandoned: "Not finished" };

export async function adminNext({ main, setTitle }) {
  setTitle("Simrah Next", "/admin");
  if (!document.getElementById("next-style")) document.head.append(h("link", { id: "next-style", rel: "stylesheet", href: "/css/next.css?v=2.64.0" }));
  main.className = "main";
  let d, pays = [];
  const load = async () => { d = await api.get("/api/admin/next"); try { pays = (await api.get("/api/admin/next/payments")).list || []; } catch { pays = []; } };
  try { await load(); } catch (e) { main.replaceChildren(h("p", { class: "notice" }, e.message)); return; }
  const draw = () => main.replaceChildren(view());
  const put = async (body, msg = "Saved.") => { try { d = await api.put("/api/admin/next", body); toast(msg); draw(); } catch (e) { toast(e.message || "That didn't save."); } };

  // v2.64.2 the request IDs VTpass's "Request API access" form asks for: one successful sandbox purchase per service.
  let sandboxResults = [];
  function sandboxBox() {
    const box = h("details", { class: "card nx-local", open: sandboxResults.length > 0 }, h("summary", null, h("b", null, "Sandbox tests for VTpass's API access form")));
    const list = h("div", { class: "nx-pays" });
    const paint = () => list.replaceChildren(...sandboxResults.map((r) => h("div", { class: `nx-pay ${r.ok ? "done" : "refund"}` },
      h("span", null, h("b", null, r.name), r.requestId ? h("small", null, `Request ID: ${r.requestId}`) : null, r.ok ? null : h("small", null, `${r.status}${r.note ? ` · ${r.note}` : ""}`), r.raw ? h("small", { class: "nx-raw" }, `VTpass said: ${r.raw}`) : null),
      r.ok ? h("button", { class: "btn ghost small", type: "button", onclick: async () => { await navigator.clipboard.writeText(r.requestId); toast("Copied."); } }, icon("copy"), "Copy") : h("span", { class: "pill" }, "Failed"))));
    const run = h("button", { class: "btn small", type: "button" }, icon("play"), "Run all tests");
    const keyOut = h("div", { class: "nx-pays" });
    const keys = h("button", { class: "btn ghost small", type: "button", onclick: async (e) => {
      const b = e.currentTarget; b.disabled = true;
      try {
        const r = await api.post("/api/admin/next/vtpass-check", {});
        keyOut.replaceChildren(h("small", { class: "muted" }, `Mode: ${r.mode} · ${r.base} · key lengths: API ${r.lengths.apiKey}, public ${r.lengths.publicKey ?? "n/a"}, secret ${r.lengths.secretKey}`),
          ...Object.entries(r.hints || {}).map(([k, v]) => h("div", { class: "nx-pay refund" }, h("span", null, h("b", null, k), h("small", null, v)))),
          ...r.checks.map((c) => h("div", { class: `nx-pay ${c.ok ? "done" : "refund"}` }, h("span", null, h("b", null, c.name), h("small", null, c.detail)), h("span", { class: "pill" }, c.ok ? "OK" : "Failed"))));
      } catch (err) { toast(err.message); }
      b.disabled = false;
    } }, icon("info"), "Check keys");
    const copyAll = h("button", { class: "btn ghost small", type: "button", onclick: async () => { const t = sandboxResults.filter((r) => r.ok).map((r) => `${r.name}: ${r.requestId}`).join("\n"); if (!t) return toast("No successful tests yet."); await navigator.clipboard.writeText(t); toast("All request IDs copied."); } }, icon("copy"), "Copy all");
    run.addEventListener("click", async () => {
      if (d.vend.mode !== "sandbox") return toast("Switch the mode to Sandbox and save first.");
      if (!d.vend.ready) return toast("Save your sandbox keys first.");
      run.disabled = true; sandboxResults = [];
      let services = [];
      try { services = (await api.get("/api/admin/next/sandbox")).services; } catch (e) { run.disabled = false; return toast(e.message); }
      for (const [i, svc] of services.entries()) { // one at a time: light on the server
        run.textContent = `Testing ${i + 1} of ${services.length}…`;
        try { sandboxResults.push(await api.post("/api/admin/next/sandbox", { service: svc.id })); }
        catch (e) { sandboxResults.push({ name: svc.name, ok: false, requestId: "", status: e.message }); }
        paint();
      }
      run.disabled = false; run.replaceChildren(icon("play"), "Run all tests again");
      toast(`${sandboxResults.filter((r) => r.ok).length} of ${services.length} passed.`);
    });
    paint();
    if (d.vend.provider === "monnify") { run.hidden = true; copyAll.hidden = true; box.querySelector("summary b").textContent = "Check my Monnify keys"; box.open = true; }
    box.append(h("p", { class: "muted small" }, d.vend.provider === "monnify" ? "Checks that Monnify accepts the keys and lists airtime, data, electricity, cable TV and JAMB on your account. It buys nothing. Then try a small purchase in Sandbox mode." : "VTpass asks for the request ID of one successful sandbox purchase for each service you tick. This buys each one from the VTpass sandbox (no real money, no Paystack) with VTpass's test phone 08011111111 and test meter 1111111111111, then lists the IDs to paste into the form. Runs only in Sandbox mode."), h("div", { class: "row wrap nx-acts" }, run, keys, copyAll), keyOut, list);
    return box;
  }

  function view() {
    const switchRow = (checked, t, s, onchange, extra = null) => {
      const input = h("input", { type: "checkbox", checked, onchange: (e) => onchange(e.target.checked, e.target) });
      return h("label", { class: "switch-row" }, h("span", null, h("b", null, t, extra), h("small", null, s)), h("span", { class: "switch" }, input, h("i")));
    };
    // 1. The live switch
    const live = h("section", { class: `nx-live ${d.live ? "on" : ""}` },
      h("div", { class: "nx-live-t" },
        h("span", { class: "nx-live-dot", "aria-hidden": "true" }),
        h("div", null, h("h2", null, d.live ? "Simrah Next is LIVE" : "Simrah Next is not live"),
          h("p", null, d.live ? "Everyone sees the features switched on below (and only those whose services are set up)." : "Only administrators see these features, so you can try them first. Nobody else sees any of it until you make it live."))),
      h("button", { class: `btn big ${d.live ? "ghost" : ""}`, type: "button", onclick: async () => {
        if (!d.live && !(await confirmDialog("Make Simrah Next live for everyone?", "Every signed-in person will see the features switched on below. Features that use the AI count against your AI budget, and payments move real money once Paystack and VTpass are in live mode.", "Make it live"))) return;
        if (d.live && !(await confirmDialog("Take Simrah Next off?", "People stop seeing the new features straight away. Their saved data (book, routines, families) is kept.", "Take it off", true))) return;
        put({ live: !d.live }, d.live ? "Simrah Next is off for everyone (admins still see it)." : "Simrah Next is live 🎉");
      } }, icon(d.live ? "pause" : "play"), d.live ? "Take it off" : "Make it live"));

    // 2. Features, by group
    const groups = d.groups.map(([g, label]) => h("section", { class: "card nx-group" }, h("h3", null, label),
      ...d.features.filter((f) => f.group === g).map((f) => switchRow(f.on, f.label, f.note, (v) => put({ on: { [f.key]: v } }, `${f.label}: ${v ? "on" : "held back"}.`),
        f.ready ? null : h("span", { class: "pill warn nx-need" }, "Needs set-up")))));

    // 3. Local knowledge
    const editor = (key, title, hint, cols, blank) => {
      const rows = (d.local[key] || []).map((r) => ({ ...r }));
      const body = h("div", { class: "nx-rows" });
      const paint = () => body.replaceChildren(...rows.map((r, i) => h("div", { class: "nx-row" },
        ...cols.map(([k, ph, wide]) => (wide ? h("textarea", { class: "input", rows: 2, placeholder: ph, value: r[k] || "", oninput: (e) => { r[k] = e.target.value; } }) : h("input", { class: "input", placeholder: ph, value: r[k] || "", oninput: (e) => { r[k] = e.target.value; } }))),
        h("button", { class: "btn ghost small", type: "button", "aria-label": "Remove", onclick: () => { rows.splice(i, 1); paint(); } }, icon("trash")))));
      paint();
      return h("details", { class: "card nx-local" }, h("summary", null, h("b", null, title), h("small", null, ` ${rows.length} item${rows.length === 1 ? "" : "s"}`)),
        h("p", { class: "muted small" }, hint), body,
        h("div", { class: "row wrap nx-acts" }, h("button", { class: "btn ghost small", type: "button", onclick: () => { rows.push({ ...blank }); paint(); } }, icon("plus"), "Add"),
          h("button", { class: "btn small", type: "button", onclick: () => put({ local: { ...d.local, [key]: rows } }) }, "Save")));
    };
    const today = new Date().toISOString().slice(0, 10);
    const local = h("section", null, h("h2", { class: "nx-h" }, "Local knowledge"), h("p", { class: "muted" }, "Simrah answers these from what you keep here (no AI), with the date and source shown. The dollar rate and the weather update by themselves."),
      editor("fuel", "Fuel and gas prices", "One row per product and place. Leave the place empty for a national price.", [["product", "petrol / diesel / kerosene / gas"], ["place", "Kano, Lagos… (optional)"], ["price", "e.g. 1050"], ["unit", "litre / 12.5kg"], ["date", "date checked"], ["source", "source"]], { product: "petrol", unit: "litre", date: today }),
      editor("exams", "Exam and NYSC dates", "JAMB, WAEC, NECO, NABTEB, Post-UTME, BECE, NYSC batches: registration, exam, results, camp.", [["exam", "jamb / waec / nysc…"], ["what", "e.g. UTME registration"], ["date", "e.g. 13 Jan – 21 Feb 2027"], ["note", "note (optional)", true], ["source", "official link"]], { exam: "jamb" }),
      editor("notices", "Official notices (CBN, FIRS, NIMC, FRSC, INEC…)", "Short, checked summaries of new rules, fees and deadlines. Simrah shows the best match when someone asks.", [["body", "CBN / FIRS / NIMC…"], ["title", "headline"], ["text", "what people need to know", true], ["date", "date"], ["source", "official link"]], { date: today }),
      editor("traffic", "Traffic notes", "Road closures, construction and regular go-slows people ask about.", [["place", "road or area"], ["text", "what is happening", true], ["date", "date / time"]], { date: today }));

    // 4. Passes, fees, families, check-ins
    const passRows = Object.entries(d.passes).map(([k, p]) => {
      const v = { ...p };
      return h("div", { class: "nx-pass" },
        h("label", { class: "nx-chk" }, h("input", { type: "checkbox", checked: p.on !== false, onchange: (e) => { v.on = e.target.checked; } }), h("b", null, p.label), p.family ? h("small", null, " family") : null),
        h("label", null, h("small", null, "Price ₦"), h("input", { class: "input", type: "number", min: 50, value: p.price, oninput: (e) => { v.price = e.target.value; } })),
        h("label", null, h("small", null, "Days"), h("input", { class: "input", type: "number", min: 1, value: p.days, oninput: (e) => { v.days = e.target.value; } })),
        h("label", null, h("small", null, "Plan given"), h("input", { class: "input", value: p.plan, oninput: (e) => { v.plan = e.target.value.trim(); } })),
        h("button", { class: "btn small ghost", type: "button", onclick: () => put({ passes: { [k]: v } }) }, "Save"));
    });
    const fee = (k, label) => h("label", null, h("small", null, label), h("input", { class: "input", type: "number", min: 0, value: d.fees[k], onchange: (e) => put({ fees: { ...d.fees, [k]: Number(e.target.value) } }) }));
    const money = h("section", { class: "card" }, h("h3", null, "Passes and fees"),
      h("p", { class: "muted small" }, "Passes give a paid plan for a few days, paid once with card, bank transfer or USSD through Paystack. Someone already on a different paid plan is never moved off it. A family pass covers everyone in the buyer's family."),
      ...passRows,
      h("div", { class: "row wrap nx-fees" }, fee("bill", "Fee per bill payment (₦)"), fee("transfer", "Fee per transfer (₦)"),
        h("label", null, h("small", null, "People per family"), h("input", { class: "input", type: "number", min: 2, max: 12, value: d.familySize, onchange: (e) => put({ familySize: Number(e.target.value) }) })),
        h("label", null, h("small", null, "Wellbeing check-in from (hour)"), h("input", { class: "input", type: "number", min: 6, max: 22, value: d.wellbeingHour, onchange: (e) => put({ wellbeingHour: Number(e.target.value) }) }))));

    // 5. Bill payments: VTpass
    const keyIn = (k, label, set) => h("label", null, h("small", null, `${label}${set ? " (saved)" : ""}`), h("input", { class: "input", type: "password", autocomplete: "off", placeholder: set ? "•••••••• (type to replace)" : "paste the key", "data-k": k }));
    const prov = h("select", { class: "input" }, [["monnify", "Monnify (recommended)"], ["vtpass", "VTpass"]].map(([v, l]) => h("option", { value: v, selected: d.vend.provider === v }, l)));
    const vendForm = h("div", { class: "nx-keys" }, keyIn("apiKey", "API key", d.vend.apiKeySet), ...(d.vend.provider === "vtpass" ? [keyIn("publicKey", "Public key", d.vend.publicKeySet)] : []), keyIn("secretKey", "Secret key", d.vend.secretKeySet));
    prov.addEventListener("change", () => put({ vend: { provider: prov.value } }, "Provider changed. Add that provider's keys."));
    const mode = h("select", { class: "input" }, [["sandbox", "Sandbox (test, no real airtime)"], ["live", "Live (real money)"]].map(([v, l]) => h("option", { value: v, selected: d.vend.mode === v }, l)));
    const vend = h("section", { class: "card" }, h("h3", null, `Airtime, data and electricity (${d.vend.providerName})`),
      h("p", { class: "muted small" }, d.vend.provider === "monnify" ? "Paystack takes the payment; Monnify delivers airtime, data, electricity, cable TV and JAMB and WAEC PINs. Use your Monnify API key and secret key (Monnify dashboard → Developer). Bills Payment must be enabled on your Monnify account (email integration-support@monnify.com if it is not). Keys are stored encrypted on the server. " : "Paystack takes the payment; VTpass delivers the airtime, data or electricity token. Get your keys from your VTpass account (Settings → API keys). Keys are stored encrypted on the server. ", h("b", null, d.vend.ready ? "Ready." : "Not set up yet."), d.paystack ? "" : " Paystack isn't set up either (Keys & services → Paystack)."),
      h("label", null, h("small", null, "Provider"), prov), h("label", null, h("small", null, "Mode"), mode), vendForm,
      h("div", { class: "row wrap nx-acts" },
        h("button", { class: "btn small", type: "button", onclick: () => { const vend = { mode: mode.value, provider: prov.value }; vendForm.querySelectorAll("input").forEach((i) => { if (i.value.trim()) vend[i.dataset.k] = i.value.trim(); }); put({ vend }, "Bill payment settings saved."); } }, "Save"),
        d.vend.apiKeySet ? h("button", { class: "btn ghost small", type: "button", onclick: async () => { if (await confirmDialog("Remove the bill-payment keys?", "Bill payments stop until new keys are added.", "Remove", true)) put({ vend: { apiKey: "", publicKey: "", secretKey: "" } }, "Keys removed."); } }, "Remove keys") : null),
      sandboxBox(),
      h("p", { class: "muted small" }, "WhatsApp: ", d.whatsapp ? "set up." : "not set up. Add the WhatsApp Cloud API token and phone number ID in Keys & services → WhatsApp, then point the webhook to /whatsapp/webhook."));

    // 6. Numbers and payments
    const st = d.stats;
    const stats = h("section", { class: "nx-stats" }, ...[["Traders' book users", st.ledgerPeople], ["Book entries", st.ledgerRows], ["Active routines", st.routines], ["Families", st.families], ["Payments done", st.payments], ["Paid through chat", naira(st.paymentsNaira)], ["To refund", st.failed]].map(([l, v]) => h("div", { class: "nx-stat" }, h("b", null, typeof v === "number" ? v.toLocaleString() : v), h("small", null, l))));
    const payList = h("section", { class: "card" }, h("h3", null, "Recent payments in the chat"),
      pays.length ? h("div", { class: "nx-pays" }, ...pays.map((p) => h("div", { class: `nx-pay ${p.status}` }, h("span", null, h("b", null, p.title), h("small", null, `${p.who} · ${new Date(p.created_at).toLocaleString("en-NG")} · ${p.reference}`)), h("span", { class: "pill" }, STATUS[p.status] || p.status)))) : h("p", { class: "muted small" }, "None yet."));

    return h("div", { class: "nx-admin" }, live, stats, ...groups, local, money, vend, payList);
  }
  draw();
}
