// v2.98 Emails and notifications: what reaches this person by email, and the way to phone notifications and study reminders.
import { api } from "../api.js";
import { h, icon, toast } from "../ui.js";

export async function myEmails({ main, setTitle }) {
  setTitle("Emails and notifications", "/me"); main.className = "main";
  let d = await api.get("/api/me/emails", { noOffline: true });
  const row = (c) => {
    const i = h("input", { type: "checkbox", checked: c.on });
    i.addEventListener("change", async () => { try { d = await api.put("/api/me/emails", { [c.key]: i.checked }); toast(i.checked ? "On." : "Off. You won't get these."); } catch (e) { toast(e.message); i.checked = !i.checked; } });
    return h("label", { class: "switch-row" }, h("span", null, h("b", null, c.name), h("small", null, c.about)), h("span", { class: "switch" }, i, h("i")));
  };
  const go = (href, ic, title, sub) => h("a", { class: "row-link", href, "data-link": "" }, h("span", { class: "ico" }, icon(ic)), h("span", { class: "grow" }, h("b", null, title), h("small", null, sub)), icon("next"));
  main.replaceChildren(h("div", { class: "em-page" },
    h("section", { class: "card" }, h("h3", null, "By email"),
      h("p", { class: "small muted" }, d.email ? `Sent to ${d.to}.` : "This site can't send email yet. Your choices are kept for when it can."),
      d.cats.filter((c) => c.key !== "greetings" || ["islam", "christianity"].includes(d.religion) || !d.religion).map(row),
      h("p", { class: "small muted em-foot" }, "Receipts, support replies and password emails always come. ", !d.religion ? "Greetings start once your profile says what your faith is." : "")),
    h("section", { class: "card rows" },
      go("/timetable", "bell", "Study reminders and this phone", d.push ? "Phone notifications are on" : "Phone notifications are off"),
      go("/inbox", "chat", "Notifications", "Everything Simrah has told you"))));
}
