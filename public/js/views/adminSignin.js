// v2.37 Administration → Sign-in & security: switch on "Continue with Google / Microsoft". Paste the client ID and
// secret from Google Cloud Console (APIs & Services → Credentials → OAuth client, type "Web application") or
// Microsoft Entra (App registrations), and add the redirect address shown here to that client.
import { api } from "../api.js";
import { h, icon, toast } from "../ui.js";

const HELP = {
  google: ["Google Cloud Console → APIs & Services → Credentials → Create credentials → OAuth client ID → Web application.", "Under Authorised redirect URIs, add the address below. Copy the Client ID and Client secret here."],
  microsoft: ["Microsoft Entra admin centre → App registrations → New registration (accounts in any organisation and personal Microsoft accounts).", "Add a Web redirect URI with the address below, then Certificates & secrets → New client secret. Copy the Application (client) ID and the secret's Value here."],
};
export async function adminSignin({ main, setTitle }) {
  setTitle("Sign-in & security", "/admin");
  main.className = "main";
  let d; try { d = await api.get("/api/admin/oauth"); } catch (e) { main.replaceChildren(h("p", { class: "notice" }, e.message)); return; }
  const card = (p) => {
    const on = h("input", { type: "checkbox", checked: p.enabled }), id = h("input", { class: "input", value: p.clientId, placeholder: "Client ID", autocomplete: "off" }), secret = h("input", { class: "input", type: "password", placeholder: p.secretSet ? "Saved (leave blank to keep it)" : "Client secret", autocomplete: "new-password" });
    const uri = h("code", { class: "adm-uri" }, p.redirectUri);
    const save = h("button", { class: "btn", type: "button" }, icon("check"), "Save");
    save.addEventListener("click", async () => { try { const r = await api.put(`/api/admin/oauth/${p.id}`, { enabled: on.checked, clientId: id.value, clientSecret: secret.value }); secret.value = ""; secret.placeholder = r.secretSet ? "Saved (leave blank to keep it)" : "Client secret"; toast(r.enabled ? `Continue with ${p.label} is on.` : "Saved."); } catch (e) { toast(e.message); on.checked = false; } });
    return h("section", { class: "card stack" }, h("h3", null, `Continue with ${p.label}`),
      h("label", { class: "switch-row" }, h("span", null, h("b", null, `Show "Continue with ${p.label}"`), h("small", null, "On the sign-in and sign-up pages. New accounts follow your sign-up setting (open, invitation or closed).")), h("span", { class: "switch" }, on, h("i"))),
      ...HELP[p.id].map((t) => h("p", { class: "small muted" }, t)),
      h("div", { class: "field" }, h("span", null, "Redirect address to add"), uri, h("button", { class: "btn ghost small", type: "button", onclick: async () => { await navigator.clipboard.writeText(p.redirectUri); toast("Copied."); } }, icon("copy"), "Copy")),
      h("label", { class: "field" }, h("span", null, "Client ID"), id), h("label", { class: "field" }, h("span", null, "Client secret"), secret), save);
  };
  main.replaceChildren(h("div", { class: "ac" },
    ...d.providers.map(card),
    h("section", { class: "card stack" }, h("h3", null, "Organisations"), h("p", { class: "small" }, "The sign-in page is for personal accounts only. Organisation learners and staff use these addresses, which are linked from the homepage footer. Share them with your organisations:"),
      ...[["Organisation sign-in", "/organization-login"], ["Join an organisation", "/join?org=1"]].map(([t, path]) => h("div", { class: "row wrap" }, h("b", null, t), h("code", { class: "adm-uri" }, location.origin + path), h("button", { class: "btn ghost small", type: "button", onclick: async () => { await navigator.clipboard.writeText(location.origin + path); toast("Copied."); } }, icon("copy")))))));
}
