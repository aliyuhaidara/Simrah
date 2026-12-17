// v2.65 Administration → Admin access (super admin): what each administrator may open.
import { api } from "../api.js";
import { h, icon, toast } from "../ui.js";
import { refreshUser, state } from "../main.js";

const LEVELS = [["super", "Super admin", "Everything, including Developer, keys and this page"], ["full", "Full admin", "Every area except Developer & keys"], ["areas", "Chosen areas", "Only the areas you tick"]];

export async function adminAccess({ main, setTitle }) {
  setTitle("Admin access", "/admin");
  if (!document.getElementById("adm-reports-style")) document.head.append(h("link", { id: "adm-reports-style", rel: "stylesheet", href: "/css/admin-reports.css?v=2.66.0" }));
  main.className = "main admin-page";
  let d;
  try { d = await api.get("/api/admin/access"); }
  catch (e) { main.replaceChildren(h("h2", { class: "page-title" }, "Admin access"), h("p", { class: "notice" }, e.message)); return; }

  const draw = () => main.replaceChildren(
    h("h2", { class: "page-title" }, "Admin access"),
    h("p", { class: "muted small" }, "Decide what each administrator can open. Anyone becomes an administrator in Users; here you choose how far their access goes. Every change is recorded in the Activity log."),
    d.configured ? null : h("p", { class: "notice small" }, "Right now every administrator is a super admin, as before this update. Your first change here starts the limits: make yourself super admin and choose for the others."),
    d.fromEnv ? h("p", { class: "notice small" }, "Some super admins are set by the SUPER_ADMIN_EMAILS server setting and can only be changed there.") : null,
    h("ul", { class: "ac-list" }, d.admins.map(person)),
    h("details", { class: "card flat ac-areas" }, h("summary", null, h("b", null, "What each area includes")),
      h("ul", null, d.areas.map((a) => h("li", null, h("b", null, a.label), a.superOnly ? h("span", { class: "pill" }, "super admin only") : null, h("small", null, a.about))))));

  function person(a) {
    let level = a.level;
    const picked = new Set(a.areas);
    const me = a.id === state.user?.id;
    const save = h("button", { class: "btn small", type: "button", disabled: true }, icon("check"), "Save");
    const areaBox = h("div", { class: "ac-picks", hidden: level !== "areas" }, d.areas.filter((x) => !x.superOnly).map((x) => {
      const c = h("input", { type: "checkbox", checked: picked.has(x.id) });
      c.addEventListener("change", () => { c.checked ? picked.add(x.id) : picked.delete(x.id); save.disabled = false; });
      return h("label", { class: "ac-pick" }, c, h("span", null, x.label));
    }));
    const seg = h("div", { class: "rp-chips ac-levels", role: "radiogroup", "aria-label": `Access for ${a.name}` });
    const drawSeg = () => seg.replaceChildren(...LEVELS.map(([id, label, tip]) => {
      const b = h("button", { type: "button", role: "radio", class: "rp-chip" + (level === id ? " on" : ""), "aria-checked": String(level === id), title: tip }, label);
      b.addEventListener("click", () => { level = id; areaBox.hidden = id !== "areas"; save.disabled = false; drawSeg(); });
      return b;
    }));
    drawSeg();
    save.addEventListener("click", async () => {
      save.disabled = true;
      try {
        d = await api.put(`/api/admin/access/${encodeURIComponent(a.id)}`, { level, areas: [...picked] });
        toast(`Saved for ${a.name}`);
        if (me) { await refreshUser(); if (level !== "super") { location.assign("/admin"); return; } }
        draw();
      } catch (e) { save.disabled = false; toast(e.message); }
    });
    return h("li", { class: "card ac-person" },
      h("div", { class: "row between wrap", style: { gap: "8px" } },
        h("span", null, h("b", null, a.name, me ? h("span", { class: "pill" }, "You") : null), h("small", { class: "muted", style: { display: "block" } }, a.email)),
        save),
      seg, areaBox);
  }
  draw();
}
