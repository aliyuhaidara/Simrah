// v1.42 Administration → Developer → Server settings: every environment variable the app reads, and new ones, set
// here instead of cPanel → Setup Node.js App. They take effect when the app restarts.
import { api } from "../api.js";
import { h, icon, toast } from "../ui.js";
import { restartButton, withUnlock } from "./devUnlock.js";

const SOURCE = { app: ["Set here", "good"], server: ["Hosting panel", ""], none: ["Not set", ""] };

export async function adminServerEnv({ main, setTitle }) {
  setTitle("Server settings", "/admin/dev");
  main.className = "main admin-page";
  main.dataset.norename = "";
  let d = await api.get("/api/admin/env");
  let filter = "";

  const save = (values, btn) => withUnlock(async () => {
    if (!Object.keys(values).length) return toast("Nothing has changed.");
    if (btn) btn.disabled = true;
    try { d = await api.put("/api/admin/env", { values }); toast("Saved. Restart the app to use it."); draw(); } catch (e) { toast(e.message); } finally { if (btn) btn.disabled = false; }
  });

  function input(v) {
    if (v.type === "select") return h("select", { class: "input" }, v.options.map(([o, l]) => h("option", { value: o, selected: (v.source === "none" ? "" : v.value) === o }, l)));
    if (v.type === "flag") return h("select", { class: "input" }, [["", "No"], ["1", "Yes"]].map(([o, l]) => h("option", { value: o, selected: (v.value === "1") === (o === "1") }, l)));
    return h("input", { class: "input", type: v.secret ? "password" : "text", value: v.secret ? "" : v.value, spellcheck: false, autocomplete: "off", inputmode: v.type === "number" ? "decimal" : undefined,
      placeholder: v.secret ? (v.value ? `${v.value} · type to replace` : "Not set") : v.placeholder || "" });
  }

  function group(g) {
    const rows = g.vars.filter((v) => !filter || `${v.key} ${v.label}`.toLowerCase().includes(filter));
    if (!rows.length && g.id !== "custom") return null;
    const inputs = new Map();
    const lines = rows.map((v) => {
      const el = input(v);
      inputs.set(v.key, { v, el });
      const [label, tone] = SOURCE[v.source];
      const back = v.source === "app" ? h("button", { class: "btn ghost small", type: "button", onclick: (e) => save({ [v.key]: null }, e.currentTarget) }, icon("refresh"), v.custom ? "Remove" : "Use the hosting panel's") : null;
      return h("label", { class: "field" },
        h("span", { class: "row between wrap", style: { gap: "6px" } }, h("span", null, v.label, " ", h("code", { class: "tiny muted" }, v.key)),
          h("span", { class: "row", style: { gap: "4px" } }, v.restart ? h("span", { class: "pill warn" }, "After restart") : null, h("span", { class: `pill ${tone}` }, label))),
        el,
        v.source === "app" && v.server ? h("small", { class: "muted" }, `Hosting panel: ${v.server}`) : null,
        back);
    });
    const btn = h("button", { class: "btn small", type: "button" }, "Save");
    btn.addEventListener("click", () => {
      const values = {};
      for (const [k, { v, el }] of inputs) {
        const now = el.value.trim();
        if (v.secret) { if (now) values[k] = now; continue; }
        const was = v.type === "flag" ? (v.value === "1" ? "1" : "") : v.source === "none" ? "" : v.value;
        if (now !== was) values[k] = now === "" && v.source !== "app" && !v.type ? null : now;
      }
      save(values, btn);
    });
    let extra = null;
    if (g.id === "custom") {
      const name = h("input", { class: "input", placeholder: "NEW_SETTING_NAME", autocapitalize: "characters", spellcheck: false, style: { textTransform: "uppercase" } });
      const val = h("input", { class: "input", placeholder: "Its value", spellcheck: false, autocomplete: "off" });
      const add = h("button", { class: "btn soft small", type: "button" }, icon("plus"), "Add");
      add.addEventListener("click", () => save({ [name.value.trim().toUpperCase()]: val.value }, add));
      extra = h("div", { class: "stack" }, h("p", { class: "tiny muted", style: { margin: 0 } }, "For a new feature or service that reads its own setting (process.env.NAME in the code). Names with KEY, TOKEN, SECRET or PASS are hidden after saving."),
        h("div", { class: "pe-grid" }, name, val), add);
    }
    return h("div", { class: "card stack" }, h("h3", { class: "section-title", style: { margin: 0 } }, g.title), ...lines, rows.length ? btn : null, extra);
  }

  const search = h("input", { class: "input", type: "search", placeholder: "Find a setting", "aria-label": "Find a setting" });
  search.addEventListener("input", () => { filter = search.value.trim().toLowerCase(); draw(); search.focus(); });
  function draw() {
    const waiting = d.groups.flatMap((g) => g.vars).filter((v) => v.restart);
    main.replaceChildren(
      h("h2", { class: "page-title" }, icon("sliders"), " Server settings"),
      h("p", { class: "lead" }, "Everything that used to be set in cPanel → Setup Node.js App, set here instead. A value saved here takes the place of the hosting panel's and is stored encrypted. These settings are read when the app starts, so restart after saving. If a setting stops the app from starting, it is put back by itself."),
      h("p", { class: "small muted" }, "The AI, voice, Paystack, email and WhatsApp keys are on ", h("a", { href: "/admin/services", "data-link": "" }, "Keys & services"), ", where they change at once."),
      waiting.length ? h("div", { class: "notice row between wrap", style: { gap: "8px" } }, h("span", null, `${waiting.length} setting${waiting.length === 1 ? "" : "s"} wait${waiting.length === 1 ? "s" : ""} for a restart: ${waiting.map((v) => v.key).join(", ")}`), d.restart === "manual" ? h("small", null, "Restart in cPanel (this server can't restart itself).") : restartButton()) : null,
      search,
      ...d.groups.map(group).filter(Boolean));
  }
  draw();
}
