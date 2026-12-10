// v1.24 the strip at the top while an administrator is signed in as a learner, or viewing the app as one
// (Administration → Developer). Kept small: it is loaded with the app for everyone.
import { api } from "./api.js";
import { state } from "./main.js";
import { h, icon, toast } from "./ui.js";

export const VIEW_AS = "view-as";
export const viewAs = () => { try { return JSON.parse(localStorage.getItem(VIEW_AS) || "null"); } catch { return null; } };

/** For an administrator viewing as a kind of learner: the profile the app should act on (on this phone only). */
export function applyViewAs(user) {
  const va = user?.role === "admin" ? viewAs() : null;
  state.viewAs = va && Object.keys(va).length ? va : null;
  if (!state.viewAs) return user;
  return { ...user, profile: { ...(user.profile || {}), ...state.viewAs } };
}

export function devBanner() {
  const u = state.user;
  if (u?.actingAdmin) {
    const back = h("button", { class: "btn small", type: "button" }, "Back to my account");
    back.addEventListener("click", async () => { back.disabled = true; try { await api.post("/api/dev/return", {}); location.href = "/admin/dev"; } catch (e) { back.disabled = false; toast(e.message); } });
    return h("div", { class: "dev-banner", role: "status" }, icon("eye"), h("span", null, `${u.actingAdmin}, you're signed in as ${u.name}.`), back);
  }
  if (state.viewAs) {
    const off = h("button", { class: "btn small", type: "button" }, "Stop");
    off.addEventListener("click", () => { try { localStorage.removeItem(VIEW_AS); } catch { /* private */ } location.reload(); });
    return h("div", { class: "dev-banner soft", role: "status" }, icon("eye"), h("span", null, `Viewing as: ${Object.values(state.viewAs).join(", ")}`), off);
  }
  return null;
}
