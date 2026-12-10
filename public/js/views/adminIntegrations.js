// v1.34 Administration → Integrations: webhooks that tell other tools when something happens, and read-only API keys
// (with ready-made links for Google Sheets and Excel).
import { api } from "../api.js";
import { confirmDialog, h, icon, modal, toast } from "../ui.js";

const when = (iso) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "never");
const copy = async (text, what = "Copied") => { try { await navigator.clipboard.writeText(text); toast(what); } catch { prompt("Copy this:", text); } };
const STATUS = { ok: ["Delivered", "good"], retrying: ["Will retry", "accent"], failed: ["Failed", "warn"], pending: ["Sending", ""] };

export async function adminIntegrations({ main, setTitle }) {
  setTitle("Integrations", "/admin");
  main.className = "main wide admin-page";
  main.dataset.norename = "";
  let d = await api.get("/api/admin/integrations");
  const origin = d.origin || location.origin;
  const reload = async () => { d = await api.get("/api/admin/integrations"); draw(); };

  const showSecret = (title, secret, note) => modal(title, h("div", { class: "stack" }, h("p", { class: "small" }, note), h("code", { class: "ig-secret" }, secret), h("button", { class: "btn soft", type: "button", onclick: () => copy(secret) }, icon("copy"), "Copy")), [{ label: "Done", value: true }]);

  async function editHook(hook = null) {
    const name = h("input", { class: "input", value: hook?.name || "", placeholder: "e.g. Zapier, Google Sheet, Slack" });
    const url = h("input", { class: "input", value: hook?.url || "", placeholder: "https://hooks.zapier.com/…", inputmode: "url" });
    const chosen = new Set(hook?.events || ["learner.signup"]);
    const evs = h("div", { class: "stack", style: { gap: "2px" } }, Object.entries(d.events).filter(([k]) => k !== "test.ping").map(([k, label]) => {
      const c = h("input", { type: "checkbox", checked: chosen.has(k) || chosen.has("*") });
      c.addEventListener("change", () => { chosen.delete("*"); c.checked ? chosen.add(k) : chosen.delete(k); });
      return h("label", { class: "check-row", style: { margin: "4px 0" } }, c, h("span", null, h("b", null, label), h("small", { class: "muted", style: { display: "block" } }, k)));
    }));
    const on = h("input", { type: "checkbox", checked: hook ? hook.on !== false : true });
    const go = await modal(hook ? "Change webhook" : "New webhook", h("div", { class: "stack" },
      h("label", { class: "field" }, h("span", null, "Name"), name), h("label", { class: "field" }, h("span", null, "Send to (address)"), url, h("small", { class: "muted" }, "Slack, Discord and Google Chat addresses get a readable message; anything else gets JSON.")),
      h("div", { class: "field" }, h("span", null, "When"), evs), h("label", { class: "check-row" }, on, h("span", null, "On"))),
    [{ label: "Cancel", class: "ghost", value: false }, { label: "Save", value: true }]);
    if (!go) return;
    try {
      const body = { name: name.value, url: url.value, events: [...chosen], on: on.checked };
      const r = hook ? await api.put(`/api/admin/webhooks/${hook.id}`, body) : await api.post("/api/admin/webhooks", body);
      if (!hook) await showSecret("Webhook made", r.hook.secret, "Each delivery is signed with this secret (header X-Simrah-Signature: sha256=…). Keep it to check deliveries really come from your app. It won't be shown in full again.");
      reload();
    } catch (e) { toast(e.message); }
  }

  async function newKey() {
    const name = h("input", { class: "input", placeholder: "e.g. Google Sheet, website, Power BI" });
    const chosen = new Set(["stats"]);
    const sc = h("div", { class: "stack", style: { gap: "2px" } }, Object.entries(d.scopes).map(([k, label]) => {
      const c = h("input", { type: "checkbox", checked: chosen.has(k) });
      c.addEventListener("change", () => (c.checked ? chosen.add(k) : chosen.delete(k)));
      return h("label", { class: "check-row", style: { margin: "4px 0" } }, c, h("span", null, label));
    }));
    if (!(await modal("New API key", h("div", { class: "stack" }, h("label", { class: "field" }, h("span", null, "Name"), name), h("div", { class: "field" }, h("span", null, "It may read"), sc), h("p", { class: "tiny muted" }, "Keys only read. They can never change anything in the app.")), [{ label: "Cancel", class: "ghost", value: false }, { label: "Make the key", value: true }]))) return;
    try {
      const r = await api.post("/api/admin/api-keys", { name: name.value, scopes: [...chosen] });
      lastKey = r.key;
      await showSecret("Your API key", r.key, "Copy it now: for safety it is never shown again. Anyone with it can read what you allowed, so keep it private.");
      reload();
    } catch (e) { toast(e.message); }
  }
  let lastKey = "";

  /* Google Sheets and Excel links */
  const sheetBox = () => {
    const list = h("select", { class: "input" },
      h("option", { value: "/api/v1/stats" }, "Numbers (one row)"), h("option", { value: "/api/v1/learners" }, "All learners"), h("option", { value: "/api/v1/who" }, "Who uses what (counts)"),
      d.lists.map((l) => h("option", { value: `/api/v1/who/${l.key}` }, `Who: ${l.title}`)));
    const key = h("input", { class: "input", placeholder: "Paste your key (slk_…)", value: lastKey });
    const out = h("code", { class: "ig-secret" });
    const make = () => { const k = key.value.trim() || "slk_YOUR_KEY"; const link = `${origin}${list.value}?format=csv&key=${k}`; out.textContent = `=IMPORTDATA("${link}")`; out.dataset.link = link; };
    list.addEventListener("change", make); key.addEventListener("input", make); make();
    return h("div", { class: "card stack" },
      h("p", { class: "small", style: { margin: 0 } }, h("b", null, "Live data in Google Sheets: "), "pick what you want, paste a key that may read it, and put the formula in cell A1. Sheets refreshes it by itself about every hour. In Excel use Data → From Web with the link."),
      h("div", { class: "pe-grid" }, h("label", { class: "field" }, h("span", null, "What"), list), h("label", { class: "field" }, h("span", null, "Key"), key)),
      out, h("div", { class: "row wrap", style: { gap: "8px" } }, h("button", { class: "btn soft small", type: "button", onclick: () => copy(out.textContent, "Formula copied") }, icon("copy"), "Copy the formula"), h("button", { class: "btn ghost small", type: "button", onclick: () => copy(out.dataset.link, "Link copied") }, icon("copy"), "Copy the link")),
      h("p", { class: "tiny muted", style: { margin: 0 } }, "Anyone who can see the sheet can see the key in the formula. Share such sheets only with people you trust, and remove the key here if one is ever shared by mistake."));
  };

  function draw() {
    main.replaceChildren(
      h("h2", { class: "page-title" }, icon("globe"), " Integrations"),
      h("p", { class: "lead" }, "Connect the app to the tools you already use: tell Zapier, Make, n8n, Google Apps Script, Slack, Discord or your own system the moment something happens, and read live numbers and lists into Google Sheets, Excel, Power BI or a website."),

      h("div", { class: "row between wrap" }, h("h3", { class: "section-title" }, "Webhooks"), h("button", { class: "btn soft small", type: "button", onclick: () => editHook() }, icon("plus"), "New webhook")),
      d.hooks.length ? h("div", { class: "stack" }, d.hooks.map((x) => h("div", { class: "card ig-hook" },
        h("div", { class: "row between wrap" }, h("span", null, h("b", null, x.name), " ", h("span", { class: `pill ${x.on ? "good" : ""}` }, x.on ? "On" : "Off"), x.chat ? h("span", { class: "pill" }, x.chat === "gchat" ? "Google Chat" : x.chat[0].toUpperCase() + x.chat.slice(1)) : null),
          h("span", { class: "row wrap", style: { gap: "6px" } },
            h("button", { class: "btn ghost small", type: "button", onclick: async (e) => { e.target.disabled = true; try { const r = await api.post(`/api/admin/webhooks/${x.id}/test`, {}); toast(r.delivery.status === "ok" ? `Delivered (${r.delivery.code}) in ${r.delivery.ms} ms` : `Not delivered: ${r.delivery.error}`); reload(); } catch (err) { toast(err.message); } finally { e.target.disabled = false; } } }, icon("send"), "Send a test"),
            h("button", { class: "btn ghost small", type: "button", onclick: () => editHook(x) }, icon("pencil"), "Change"),
            h("button", { class: "btn ghost small", type: "button", onclick: async () => { if (!(await confirmDialog("New secret?", "The old secret stops working at once. Update it wherever you check signatures.", "Make a new secret"))) return; try { const r = await api.put(`/api/admin/webhooks/${x.id}`, { newSecret: true }); await showSecret("New secret", r.hook.secret, "Copy it now: it won't be shown in full again."); reload(); } catch (err) { toast(err.message); } } }, icon("key"), "New secret"),
            h("button", { class: "btn ghost small", type: "button", onclick: async () => { if (!(await confirmDialog(`Remove "${x.name}"?`, "Nothing more is sent to it.", "Remove", true))) return; await api.del(`/api/admin/webhooks/${x.id}`); reload(); } }, icon("trash")))),
        h("small", { class: "muted ig-url" }, x.url),
        h("div", { class: "dn-chips wrap" }, x.events.map((e) => h("span", { class: "chip" }, e === "*" ? "Everything" : d.events[e] || e))),
        h("small", { class: "tiny muted" }, `Secret ${x.secret} · made ${when(x.created)}`))))
        : h("div", { class: "card empty" }, icon("send"), h("p", { class: "muted" }, "No webhooks yet. Make one to send new sign-ups, payments, finished courses, support requests, Deen Academy enrolments or module answers to another tool.")),
      d.deliveries.length ? h("details", { class: "card ig-log" }, h("summary", null, h("b", null, "Recent deliveries"), h("small", { class: "muted" }, ` ${d.deliveries.length}, kept 30 days`)),
        h("ul", { class: "ig-deliveries" }, d.deliveries.map((x) => { const [l, t] = STATUS[x.status] || [x.status, ""]; return h("li", null,
          h("span", { class: "grow" }, h("b", null, x.event), " ", h("span", { class: `pill ${t}` }, l), h("small", { class: "muted", style: { display: "block" } }, `${when(x.created_at)} · ${d.hooks.find((k) => k.id === x.hook_id)?.name || "removed"}${x.code ? ` · ${x.code}` : ""}${x.ms != null ? ` · ${x.ms} ms` : ""}${x.tries > 1 ? ` · ${x.tries} tries` : ""}${x.error ? ` · ${x.error}` : ""}`),
            h("details", null, h("summary", { class: "tiny" }, "What was sent"), h("pre", { class: "dev-config" }, (() => { try { return JSON.stringify(JSON.parse(x.payload), null, 1); } catch { return x.payload; } })()))),
          x.status !== "ok" ? h("button", { class: "btn ghost small", type: "button", onclick: async () => { try { const r = await api.post(`/api/admin/webhooks/deliveries/${x.id}/retry`, {}); toast(r.delivery.status === "ok" ? "Delivered" : r.delivery.error || "Not delivered"); reload(); } catch (e) { toast(e.message); } } }, icon("refresh"), "Send again") : null); }))) : null,
      h("details", { class: "card" }, h("summary", null, h("b", null, "For developers: checking a webhook")),
        h("pre", { class: "dev-config" }, `POST <your address>\nContent-Type: application/json\nX-Simrah-Event: learner.signup\nX-Simrah-Delivery: whd_…\nX-Simrah-Signature: sha256=<HMAC-SHA256 of the raw body, with your secret>\n\n{ "id": "whd_…", "event": "learner.signup", "at": "2026-…", "app": "…", "data": { "name": "…", "email": "…" } }\n\n// Node.js\nconst ok = req.headers["x-simrah-signature"] === "sha256=" + crypto.createHmac("sha256", SECRET).update(rawBody).digest("hex");`),
        h("p", { class: "tiny muted" }, "A delivery that doesn't get a 2xx answer within 10 seconds is tried again after 1, 5 and 30 minutes.")),

      h("div", { class: "row between wrap" }, h("h3", { class: "section-title" }, "API keys"), h("button", { class: "btn soft small", type: "button", onclick: newKey }, icon("plus"), "New key")),
      d.keys.length ? h("div", { class: "stack" }, d.keys.map((k) => h("div", { class: "card row between wrap ig-key" },
        h("span", { class: "grow" }, h("b", null, k.name), h("small", { class: "muted", style: { display: "block" } }, `${k.prefix}… · reads ${k.scopes.map((s) => d.scopes[s] || s).join(", ")}`), h("small", { class: "tiny muted" }, `Made ${when(k.created)} · last used ${when(k.lastUsed)}${k.uses ? ` · ${k.uses} calls` : ""}`)),
        h("button", { class: "btn ghost small", type: "button", onclick: async () => { if (!(await confirmDialog(`Remove "${k.name}"?`, "Anything using it stops getting data at once.", "Remove", true))) return; await api.del(`/api/admin/api-keys/${k.id}`); reload(); } }, icon("trash"), "Remove"))))
        : h("p", { class: "muted small" }, "No keys yet."),
      sheetBox(),
      h("details", { class: "card" }, h("summary", null, h("b", null, "For developers: the API")),
        h("pre", { class: "dev-config" }, [
          `GET ${origin}/api/v1                     which key this is`,
          `GET ${origin}/api/v1/stats               learners, new this week, active today, courses, paid plans, AI calls`,
          `GET ${origin}/api/v1/learners?since=2026-01-01&limit=500`,
          `GET ${origin}/api/v1/who                 every list with its count`,
          `GET ${origin}/api/v1/who/deenEnrolled    the learners on one list`,
          `GET ${origin}/api/v1/modules/<address>/entries   answers from a module`,
          "",
          "Authorization: Bearer slk_…      (or ?key=slk_…)",
          "?format=csv                      a spreadsheet instead of JSON",
          "120 calls a minute per key.",
        ].join("\n"))));
  }
  draw();
}
