// v2.87 Moving between Learning, Research and Business is requested by the learner and approved by an administrator.
import { api } from "./api.js";
import { h, icon, toast, sheet } from "./ui.js";

export const envOf = (r) => (r === "researcher" ? "research" : r === "self-employed" ? "business" : "learning");
const canon = (r) => (r === "student" || r === "higher" ? "university" : r === "both" ? "professional" : r || "");
/** True when choosing `to` would cross Learning / Research / Business for someone who already has a type. */
export const needsApproval = (user, to) => user?.role !== "admin" && !!user?.profile?.role && !user?.organizationProgram && envOf(canon(user.profile.role)) !== envOf(canon(to));
const NAME = { researcher: "Academic research", "self-employed": "a Business account", secondary: "Secondary school", university: "University or college", higher: "University or college", professional: "Working professional" };

/** The "ask an administrator" sheet. */
export function requestMove(to, after = () => {}) {
  const target = canon(to);
  sheet("Ask for a change", (close) => {
    const why = h("textarea", { class: "input", rows: 3, maxlength: 500, placeholder: "Why do you want to move? (optional)" });
    const err = h("p", { class: "form-error", role: "alert" });
    return h("div", { class: "stack" },
      h("p", null, `Changing to ${NAME[to] || NAME[target]} moves you to a different Simrah environment, so an administrator has to approve it first. Your profile stays as it is until then.`),
      why, err,
      h("button", { class: "btn", type: "button", onclick: async (e) => { e.target.disabled = true; try { await api.post("/api/me/migration", { to: target, reason: why.value }); close(); toast("Request sent. You'll be told when it is decided."); after(); } catch (x) { err.textContent = x.message; e.target.disabled = false; } } }, "Send request"));
  });
}

/** A short status card: a request waiting, or the latest decision. Empty when there is nothing to say. */
export async function moveNotice() {
  let r; try { r = await api.get("/api/me/migration", { quiet: true }); } catch { return null; }
  const box = r.pending || (r.last && Date.now() - Date.parse(r.last.decidedAt || 0) < 7 * 864e5 ? r.last : null);
  if (!box) return null;
  const text = box.status === "pending" ? `Your request to move to ${box.toName} is waiting for an administrator.`
    : box.status === "approved" ? `Approved: you are now in ${box.toName}.${box.note ? ` ${box.note}` : ""}`
    : `Your request to move to ${box.toName} wasn't approved.${box.note ? ` ${box.note}` : ""}`;
  return h("div", { class: `notice move-note ${box.status}` }, icon(box.status === "pending" ? "clock" : box.status === "approved" ? "check" : "x"), h("span", null, text));
}
