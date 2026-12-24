// My history (v1.21): everything the learner asked Simrah (Quick Solve, Simrah Law, chats, Ask my notes, course
// tutors, marking, oral exams, "why did I get it wrong?"), to open again or delete: one item, one kind, or all of it.
import { api } from "../api.js";
import { state } from "../main.js";
import { confirmDialog, h, icon, toast } from "../ui.js";

const when = (iso) => {
  const t = new Date(iso);
  const days = Math.floor((Date.now() - t.getTime()) / 86_400_000);
  return days < 1 ? t.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : days < 7 ? `${days} day${days === 1 ? "" : "s"} ago` : t.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

export async function history({ main, setTitle, query }) {
  const who = state.config.assistantName;
  setTitle("My history", "/me");
  main.className = "main";
  let kind = query.get("kind") || "";
  let d;
  const load = async () => { d = await api.get(`/api/history${kind ? `?kind=${encodeURIComponent(kind)}` : ""}`); };
  try { await load(); } catch (e) { main.replaceChildren(h("div", { class: "card empty" }, h("p", null, e.message))); return; }
  const name = (k) => k.name.replace(/^Simrah\b/, who);

  const removeOne = async (k, item, li) => {
    try {
      await api.del(`/api/history/${k.id}/${encodeURIComponent(item.id)}`);
      li.remove();
      k.count--; d.total--;
      toast("Deleted");
      drawHead();
    } catch (e) { toast(e.message, "error"); }
  };
  const clearKind = async (k) => {
    if (!(await confirmDialog(`Delete all of ${name(k)}?`, `${k.count} item${k.count === 1 ? "" : "s"} will be deleted for good. Your courses and progress stay.`, "Delete all", "hold"))) return;
    try { await api.del(`/api/history/${k.id}`); toast("Deleted"); await load(); draw(); } catch (e) { toast(e.message, "error"); }
  };

  const itemEl = (k, item) => {
    const li = h("li", { class: "row between hist-item", style: { gap: "8px", alignItems: "flex-start" } });
    const body = h("span", { class: "grow" }, h("b", null, item.title), item.detail ? h("small", { class: "muted", style: { display: "block" } }, item.detail) : null, h("small", { class: "tiny muted" }, when(item.at)));
    li.append(item.href ? h("a", { class: "grow", href: item.href, "data-link": "" }, body) : body,
      h("button", { class: "icon-btn soft", type: "button", "aria-label": `Delete: ${item.title}`, onclick: () => removeOne(k, item, li) }, icon("trash")));
    return li;
  };

  const head = h("div");
  const drawHead = () => head.replaceChildren(
    h("div", { class: "studio-hero g-campus" }, h("p", { class: "eyebrow" }, "Privacy"), h("h2", null, "My history"),
      h("p", null, `Everything you've asked ${who}, in one place. Open anything again, or delete it for good: one question, a whole section, or everything.`),
      h("small", null, `${d.total} item${d.total === 1 ? "" : "s"} kept`)));

  const draw = () => {
    drawHead();
    history_replace();
    const filters = h("div", { class: "chip-row", style: { margin: "10px 0" } },
      h("button", { class: "chip" + (!kind ? " on" : ""), type: "button", onclick: async () => { kind = ""; await load(); draw(); } }, "All"),
      ...d.kinds.filter((k) => k.count).map((k) => h("button", { class: "chip" + (kind === k.id ? " on" : ""), type: "button", onclick: async () => { kind = k.id; await load(); draw(); } }, `${name(k)} (${k.count})`)));
    const sections = d.kinds.filter((k) => k.count && (!kind || kind === k.id)).map((k) => h("section", { class: "card" },
      h("div", { class: "row between", style: { gap: "8px" } }, h("h3", { class: "section-title row", style: { gap: "8px" } }, icon(k.icon), name(k)), h("button", { class: "btn ghost small", type: "button", onclick: () => clearKind(k) }, icon("trash"), "Delete all")),
      h("ul", { class: "adm-users" }, k.items.map((item) => itemEl(k, item))),
      !kind && k.count > k.items.length ? h("button", { class: "link-btn small", type: "button", onclick: async () => { kind = k.id; await load(); draw(); } }, `See all ${k.count}`) : null));
    main.replaceChildren(head, d.total ? filters : null,
      ...(sections.length ? sections : [h("div", { class: "card empty" }, icon("history"), h("h3", null, "Nothing here"), h("p", { class: "muted" }, `When you ask ${who} something, it shows here so you can find it again or delete it.`))]),
      d.total ? h("div", { class: "card stack" },
        h("b", null, "Delete everything"),
        h("p", { class: "small muted", style: { margin: 0 } }, `Deletes every question and answer above. Tick the box to also make ${who} forget what you told her in Get to know me.`),
        (() => {
          const also = h("input", { type: "checkbox" });
          return h("div", { class: "stack" }, h("label", { class: "row small", style: { gap: "8px" } }, also, `Also forget what I told ${who} about myself`),
            h("button", { class: "btn danger", type: "button", onclick: async () => {
              if (!(await confirmDialog("Delete everything?", "Every question you asked and every answer is deleted for good. Your courses, lessons and progress stay.", "Delete everything", "hold"))) return;
              try { const r = await api.del(`/api/history${also.checked ? "?knowme=1" : ""}`); toast(`Deleted ${r.removed} item${r.removed === 1 ? "" : "s"}`); kind = ""; await load(); draw(); } catch (e) { toast(e.message, "error"); }
            } }, icon("trash"), "Delete everything"));
        })()) : null,
      h("a", { class: "card tt-link", href: "/know-me?tab=known", "data-link": "" }, h("span", { class: "tt-ico" }, icon("heart")), h("span", { class: "grow" }, h("b", null, `What ${who} knows about you`), h("small", { class: "muted", style: { display: "block" } }, "See, change or delete what you told her in Get to know me.")), icon("next")));
  };
  const history_replace = () => window.history.replaceState(window.history.state, "", kind ? `/history?kind=${kind}` : "/history");
  draw();
}
