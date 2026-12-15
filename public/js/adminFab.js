// v2.42 A floating Administration button for administrators, on every page. Off for everyone with the "Administration
// shortcut" feature switch (App settings → Features); each administrator can hide it on their own phone too.
import { h, icon, sheet, toast } from "./ui.js";
import { go, state } from "./main.js";
import { canSeeAdmin } from "./adminAccess.js";

const HIDE = "simrah.adminFab.hidden";
let el = null;
const LINKS = [
  ["activity", "Live control", "Now, switches, plans, people, search", "/admin/live"], // v2.49
  ["grid", "Administration", "Everything, grouped", "/admin"],
  ["code", "Developer", "Live health, AI monitor, SQL, updates", "/admin/dev"],
  ["chart", "Usage & cost", "Each person, each task", "/admin/reports"],
  ["chat", "Simrah AI Chat rules", "Costs, memory, limits", "/admin/chat"],
  ["sparkle", "AI & agent control", "Tiers, per environment, per person", "/admin/agent"],
  ["user", "People", "Accounts and plans", "/admin/learners"],
  ["sliders", "App settings", "Features and look", "/admin/settings"],
  ["sparkle", "Simrah", "Her voice, rules and AI engine", "/admin/simrah"],
  ["bell", "Support", "Requests waiting", "/admin/support"],
];
const hidden = () => { try { return localStorage.getItem(HIDE) === "1"; } catch { return false; } };
export function placeAdminFab() {
  const admin = state.user?.role === "admin" && !state.viewAs && !state.user?.acting_admin;
  const on = admin && state.config?.features?.adminFab !== false && !hidden();
  if (!on) { el?.remove(); el = null; return; }
  if (!el) {
    el = h("button", { class: "admin-fab", type: "button", "aria-label": "Administration shortcuts", title: "Administration" }, icon("shield"));
    el.addEventListener("click", () => sheet("Administration", (close) => h("div", { class: "stack" },
      h("div", { class: "afab-grid" }, LINKS.filter((l) => canSeeAdmin(l[3])).map(([ic, t, d, href]) => h("button", { type: "button", class: "afab-tile", onclick: () => { close(); go(href); } }, h("span", null, icon(ic)), h("b", null, t), h("small", null, d)))),
      h("button", { class: "btn ghost small", type: "button", onclick: () => { try { localStorage.setItem(HIDE, "1"); } catch { /* private */ } close(); placeAdminFab(); toast("Hidden on this phone. Bring it back from the top of the Administration page."); } }, icon("eyeoff"), "Hide this button on this phone")), { cls: "afab-sheet" }));
    document.body.append(el);
  }
  el.classList.toggle("in-chat", document.body.classList.contains("ch-on"));
}
/** Signing in again brings it back (a hidden button is easy to forget). */
export const resetAdminFab = () => { try { localStorage.removeItem(HIDE); } catch { /* private */ } };
export const showAdminFab = () => { resetAdminFab(); placeAdminFab(); };
export const adminFabHidden = hidden;
