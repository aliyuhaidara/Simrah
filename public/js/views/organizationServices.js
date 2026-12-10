// Simrah organization learner: every Simrah feature, what the organization has included, and how to get the rest.
import { api } from "../api.js";
import { go, state } from "../main.js";
import { h, icon, sheet, toast } from "../ui.js";

const FILTERS = [["mine", "Included"], ["all", "All features"]];

export async function organizationServices({ main, setTitle, params }) {
  setTitle("Services", `/p/${encodeURIComponent(params.code)}`);
  main.className = "main og-main";
  const code = encodeURIComponent(params.code);
  let data;
  try { data = await api.get(`/api/training-programs/${code}/services`); }
  catch (e) { main.replaceChildren(h("div", { class: "og" }, h("div", { class: "og-empty" }, icon("lock"), h("b", null, "Services unavailable"), h("span", null, e.message)))); return; }
  let filter = "mine", q = "";
  const list = h("div", { class: "os-list" });
  const search = h("input", { class: "input og-search", type: "search", placeholder: "Search Simrah features", "aria-label": "Search features" });

  const ask = (s) => sheet(`Ask for ${s.name}`, (close) => {
    const note = h("textarea", { class: "input", rows: 3, maxlength: 240, placeholder: "Why would this help you? (optional)" });
    const send = h("button", { class: "btn big", type: "button" }, icon("send"), "Send request");
    send.addEventListener("click", async () => {
      send.disabled = true;
      try { const r = await api.post(`/api/training-programs/${code}/request-access`, { feature: s.id, note: note.value }); data.services = r.services; draw(); close(true); toast("Request sent to your organization."); }
      catch (e) { toast(e.message); send.disabled = false; }
    });
    return h("div", { class: "stack" }, h("p", { class: "small muted" }, "Your organization's administrator decides. " + (s.aiRequired ? "This feature uses AI, so you will also need to add AI credit before you can use it." : "You will be able to open it as soon as it is approved.")), note, send);
  });

  const card = (s) => {
    let action;
    if (s.status === "open") action = h("a", { class: "btn small", href: s.href, "data-link": "" }, "Open");
    else if (s.status === "credit") action = h("a", { class: "btn small gold", href: "/plans", "data-link": "" }, icon("sparkle"), "Add AI credit");
    else if (s.status === "pending") action = h("span", { class: "og-pill warn" }, "Requested");
    else action = h("button", { class: "btn soft small", type: "button", onclick: () => ask(s) }, s.status === "declined" ? "Ask again" : "Request access");
    const tag = s.status === "open" ? ["good", "Included"] : s.status === "credit" ? ["warn", "Needs AI credit"] : s.status === "pending" ? ["warn", "Waiting for approval"] : s.status === "declined" ? ["", "Not approved"] : ["", s.aiRequired ? "Request · uses AI credit" : "Request access"];
    return h("article", { class: `os-card ${s.status}` }, h("div", { class: "os-top" }, h("span", { class: "og-ico" }, icon(s.status === "open" ? "check" : s.status === "credit" ? "sparkle" : "lock")), h("div", { class: "grow" }, h("b", null, s.name), h("small", null, tag[1]))),
      s.note ? h("p", { class: "og-small og-muted" }, s.note.length > 110 ? s.note.slice(0, 107) + "…" : s.note) : null, h("div", { class: "os-act" }, action));
  };
  const draw = () => {
    const term = q.trim().toLowerCase();
    const rows = data.services.filter((s) => (filter === "all" || s.included || s.status === "pending") && (!term || `${s.name} ${s.note}`.toLowerCase().includes(term)));
    list.replaceChildren(...(rows.length ? rows.map(card) : [h("div", { class: "og-empty" }, icon("search"), h("b", null, filter === "mine" && !term ? "Nothing extra yet" : "No feature matches"), h("span", null, filter === "mine" && !term ? "Your subjects are on the Home tab. Choose All features to see what else Simrah can do." : "Try a different word."))]));
    tabs.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.f === filter));
  };
  const tabs = h("div", { class: "oa-seg", role: "tablist" }, FILTERS.map(([id, label]) => h("button", { type: "button", role: "tab", "data-f": id, onclick: () => { filter = id; draw(); } }, label)));
  search.addEventListener("input", () => { q = search.value; draw(); });
  main.replaceChildren(h("div", { class: "og oa-stack" },
    h("header", null, h("h1", { class: "oa-title" }, "Services"), h("p", { class: "og-small og-muted" }, `${data.organization} gives you the subjects on your Home tab. See every Simrah feature below and ask for the ones you want.`)),
    data.aiCredit ? null : h("section", { class: "og-strip" }, icon("sparkle"), h("div", null, h("b", null, "AI features need credit"), h("small", null, "Add AI credit to use the tutor, Quick Solve and other AI tools.")), h("a", { class: "btn soft", href: "/plans", "data-link": "" }, "Add credit")),
    tabs, search, list));
  draw();
}
