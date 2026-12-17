// v1.41 Administration → Developer → Keys & services: the AI provider, models and key, the voice key, Paystack, email,
// WhatsApp and the other service settings, changed here instead of in Setup Node.js App (see src/services.js).
import { api } from "../api.js";
import { h, icon, modal, toast } from "../ui.js";

const ICONS = { ai: "sparkle", google: "image", voice: "speaker", paystack: "card", mail: "mail", whatsapp: "chat", other: "sliders" };
const SOURCE = { app: ["Set here", "good"], server: ["Server's setting", ""], none: ["Not set", "warn"] };
const TESTS = new Set(["ai", "own-ai", "business-ai", "google", "voice", "paystack", "mail", "whatsapp"]);

export async function adminServices({ main, setTitle }) {
  setTitle("Keys & services", "/admin/dev");
  main.className = "main admin-page";
  main.dataset.norename = "";
  let d = await api.get("/api/admin/services");

  /** Asks for the administrator's password, then saves. */
  const save = async (values, btn) => {
    if (!Object.keys(values).length) return toast("Nothing has changed.");
    const pw = h("input", { class: "input", type: "password", autocomplete: "current-password", "aria-label": "Your password" });
    const ask = modal("Confirm with your password", h("div", { class: "stack" },
      h("p", { class: "small", style: { margin: 0 } }, "Keys can spend money and send messages in the app's name, so changing them needs your own password."),
      h("label", { class: "field" }, h("span", null, "Your password"), pw)),
      [{ label: "Cancel", class: "ghost", value: false }, { label: "Save", value: true }]);
    setTimeout(() => pw.focus(), 30);
    pw.addEventListener("keydown", (e) => { if (e.key === "Enter") pw.closest(".modal")?.querySelector(".btn:not(.ghost)")?.click(); });
    if (!(await ask)) return;
    if (btn) btn.disabled = true;
    try {
      d = await api.put("/api/admin/services", { password: pw.value, values });
      toast("Saved. In effect now.");
      draw();
    } catch (e) { toast(e.message); } finally { if (btn) btn.disabled = false; }
  };

  function group(g) {
    const inputs = new Map();
    const reset = new Set();
    const rows = g.fields.map((f) => {
      const [label, tone] = SOURCE[f.source];
      let input;
      if (f.type === "select") {
        input = h("select", { class: "input" }, f.options.map(([v, l]) => h("option", { value: v, selected: f.value === v }, l)));
      } else {
        input = h("input", { class: "input", type: f.secret ? "password" : "text", value: f.secret ? "" : f.value, spellcheck: false, autocomplete: "off",
          placeholder: f.secret ? (f.value ? `${f.value} · type to replace` : "Not set") : f.placeholder });
      }
      inputs.set(f.key, { f, input });
      const back = f.source === "app" ? h("button", { class: "btn ghost small", type: "button", title: f.serverSet ? "Go back to the value in Setup Node.js App" : "Remove this value" },
        icon("refresh"), f.serverSet ? "Use the server's setting" : "Remove") : null;
      back?.addEventListener("click", () => { reset.add(f.key); save({ [f.key]: null }, back); });
      return h("label", { class: "field" },
        h("span", { class: "row between wrap", style: { gap: "6px" } }, f.label, h("span", { class: `pill ${tone}` }, label)),
        input,
        f.at || back ? h("small", { class: "row between wrap muted", style: { gap: "6px" } }, f.at ? `Changed ${new Date(f.at).toLocaleString()}` : "", back) : null);
    });

    const btn = h("button", { class: "btn small", type: "button" }, "Save");
    btn.addEventListener("click", () => {
      const values = {};
      for (const [k, { f, input }] of inputs) {
        const v = input.value.trim();
        if (f.secret) { if (v) values[k] = v; } // blank keeps the saved key
        else if (v !== (f.value || "")) values[k] = v || null;
      }
      save(values, btn);
    });
    const result = h("small", { class: "muted", "aria-live": "polite" });
    const test = TESTS.has(g.id) ? h("button", { class: "btn soft small", type: "button" }, icon("play"), g.id === "mail" ? "Send me a test email" : "Test") : null;
    test?.addEventListener("click", async () => {
      test.disabled = true;
      result.textContent = "Trying…";
      result.className = "muted";
      try {
        const r = await api.post("/api/admin/services/test", { group: g.id });
        result.textContent = r.ok ? `✓ ${r.message}` : r.message;
        result.className = r.ok ? "small" : "notice error small";
        if (r.image && /^data:image\/(png|jpeg|webp);base64,/.test(r.image)) result.append(h("img", { src: r.image, alt: "Test picture from your own image server", style: { display: "block", width: "160px", height: "160px", objectFit: "cover", borderRadius: "12px", marginTop: "8px" } }));
      } catch (e) { result.textContent = e.message; result.className = "notice error small"; } finally { test.disabled = false; }
    });

    const extra = g.id === "ai" ? h("p", { class: "tiny muted", style: { margin: 0 } }, "The three models are the same settings as Administration → ", h("a", { href: "/admin/simrah", "data-link": "" }, "Simrah"), " → AI engine. Choosing Off here only removes a provider set on this page; to stop the AI altogether use the AI switch in the ", h("a", { href: "/admin/control", "data-link": "" }, "Command centre"), ".")
      : g.id === "voice" ? h("p", { class: "tiny muted", style: { margin: 0 } }, "Choose the speech service and the voice in ", h("a", { href: "/admin/simrah", "data-link": "" }, "Administration → Simrah → Voice"), ".")
      : g.id === "paystack" ? h("p", { class: "tiny muted", style: { margin: 0 } }, "Plans and prices, and whether learners pay, are in ", h("a", { href: "/admin/settings", "data-link": "" }, "App settings"), ".") : null;

    return h("div", { class: "card stack" },
      h("h3", { class: "section-title", style: { margin: 0 } }, icon(ICONS[g.id] || "sliders"), ` ${g.title}`),
      h("p", { class: "small muted", style: { margin: 0 } }, g.about),
      ...rows, extra,
      h("div", { class: "row wrap", style: { gap: "8px" } }, btn, test),
      result);
  }

  function draw() {
    const s = d.status;
    const line = (ok, text) => h("span", { class: `pill ${ok ? "good" : "warn"}` }, text);
    main.replaceChildren(
      h("h2", { class: "page-title" }, icon("key"), " Keys & services"),
      h("p", { class: "lead" }, "Change the AI, voice, Paystack, email and WhatsApp settings here, with no restart. A value saved here takes the place of the one in Setup Node.js App; \"Use the server's setting\" puts that one back. Keys are stored encrypted, are never shown again, and are left out of blueprints."),
      h("div", { class: "row wrap", style: { gap: "6px" } },
        line(!!s.ai, s.ai ? `AI: ${s.ai}` : "AI off"),
        line(s.paystack === "live", `Paystack: ${s.paystack || "not set"}`),
        line(s.mail, s.mail ? "Email on" : "Email off"),
        line(s.whatsapp, s.whatsapp ? "WhatsApp on" : "WhatsApp off")),
      ...d.groups.map(group));
  }
  draw();
}
