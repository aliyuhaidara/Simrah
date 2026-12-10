// Administration → Who uses what (v1.33). Every part of the app with the number of learners on it, grouped. Tap a
// number to see the learners behind it (who.js).
import { api } from "../api.js";
import { stat } from "../charts.js";
import { h } from "../ui.js";
import { seeWho } from "../who.js";

export async function adminWho({ main, setTitle, query }) {
  setTitle("Who uses what", "/admin");
  main.className = "main wide";
  const d = await api.get("/api/admin/who");
  main.replaceChildren(
    h("p", { class: "small muted" }, "How many learners have signed up to or used each part of the app. Tap a number to see who they are, with their email, phone number and dates, and to message them or download the list. How learners feel in the daily check-in stays private and is not listed."),
    ...d.groups.map((g) => h("section", { class: "who-group" },
      h("h3", null, g.name),
      h("div", { class: "stat-row" }, g.lists.map((l) => stat(l.title, l.count.toLocaleString("en-NG"), l.note, seeWho(l.key, l.title)))))));
  const open = query?.get("list");
  if (open) seeWho(open).onclick();
}
