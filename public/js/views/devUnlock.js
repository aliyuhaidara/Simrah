// v1.42 changes to the app's code, server settings, packages and data files need the administrator's password once
// every 30 minutes. `unlocked()` asks for it when needed and resolves true once the server has accepted it.
import { api } from "../api.js";
import { h, modal, toast } from "../ui.js";

let until = 0;
export async function unlocked() {
  if (until > Date.now() + 5000) return true;
  try { until = (await api.get("/api/admin/unlock")).until; } catch { /* ask */ }
  if (until > Date.now() + 5000) return true;
  const pw = h("input", { class: "input", type: "password", autocomplete: "current-password", "aria-label": "Your password" });
  const ask = modal("Confirm with your password", h("div", { class: "stack" },
    h("p", { class: "small", style: { margin: 0 } }, "Changes here alter the app itself, so they need your own password. It stays open for 30 minutes."),
    h("label", { class: "field" }, h("span", null, "Your password"), pw)),
    [{ label: "Cancel", class: "ghost", value: false }, { label: "Continue", value: true }]);
  setTimeout(() => pw.focus(), 30);
  pw.addEventListener("keydown", (e) => { if (e.key === "Enter") pw.closest(".modal")?.querySelector(".btn:not(.ghost)")?.click(); });
  if (!(await ask)) return false;
  try { until = (await api.post("/api/admin/unlock", { password: pw.value })).until; return true; } catch (e) { toast(e.message); return false; }
}
/** Runs `fn` after unlocking; asks again if the 30 minutes ran out on the server. */
export async function withUnlock(fn) {
  if (!(await unlocked())) return undefined;
  try { return await fn(); } catch (e) {
    if (e.status === 403 && /password/.test(e.message)) { until = 0; if (await unlocked()) return fn(); return undefined; }
    throw e;
  }
}
/** A restart button with what happens next. */
export function restartButton(label = "Restart now", body = {}) {
  const b = h("button", { class: "btn small", type: "button" }, label);
  b.addEventListener("click", () => withUnlock(async () => {
    b.disabled = true;
    try {
      const r = await api.post("/api/admin/dev/restart", body);
      toast(r.note);
      if (r.restarting) setTimeout(() => location.reload(), 6000);
    } catch (e) { toast(e.message); } finally { b.disabled = false; }
  }));
  return b;
}
