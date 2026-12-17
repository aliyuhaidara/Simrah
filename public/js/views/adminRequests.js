// v2.71 Administration → People → Requests: everything people are waiting on, in one list (ADMIN_AUDIT.md): requests
// for more allowance, Reset & Rise access and call-backs, and open support messages. Allowance requests are answered
// here; the others open where they are answered.
import { api } from "../api.js";
import { h, icon, toast } from "../ui.js";

const ago = (iso) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return m < 60 ? `${Math.max(1, m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

export async function adminRequests({ main, setTitle }) {
  setTitle("Requests", "/admin");
  main.className = "main wide admin-page";
  main.replaceChildren(h("div", { class: "skeleton", style: { height: "200px" } }));
  const draw = async () => {
    const [q, rec, sup] = await Promise.all([
      api.get("/api/admin/quota").catch(() => null),
      api.get("/api/admin/recovery").catch(() => null),
      api.get("/api/admin/support").catch(() => null),
    ]);
    const items = [];
    for (const r of q?.pending || []) {
      const what = `${r.amount} more ${q.kinds?.[r.kind]?.many || r.kind}`;
      const act = (action) => async (e) => {
        e.target.disabled = true;
        try { await api.post(`/api/admin/quota/requests/${r.id}`, { action, amount: r.amount, mode: "once", note: "" }); toast(action === "approve" ? `Given: ${what}` : "Declined"); draw(); }
        catch (err) { e.target.disabled = false; toast(err.message); }
      };
      items.push({ at: r.createdAt, kind: "Allowance", ic: "star", who: r.user?.name || "Former account", text: `${what}${r.reason ? ` · "${r.reason}"` : ""}`,
        actions: [h("button", { class: "btn small", type: "button", onclick: act("approve") }, icon("check"), "Give"), h("button", { class: "btn small ghost", type: "button", onclick: act("decline") }, "Decline"),
          h("a", { class: "btn small ghost", href: "/admin/allowances", "data-link": "" }, "Give a different amount")] });
    }
    for (const r of rec?.pending || []) items.push({ at: r.at, kind: "Reset & Rise", ic: "heart", who: r.name, text: r.note ? `Asked for access · "${r.note}"` : "Asked for access", actions: [h("a", { class: "btn small soft", href: "/admin/recovery", "data-link": "" }, "Answer")] });
    for (const c of (rec?.calls || []).filter((c) => !c.handled)) items.push({ at: c.at, kind: "Call back", ic: "phone", who: c.name, text: `${c.phone}${c.note ? ` · "${c.note}"` : ""}`, actions: [h("a", { class: "btn small soft", href: "/admin/recovery", "data-link": "" }, "Open")] });
    for (const t of (sup?.tickets || []).filter((t) => t.status === "open")) items.push({ at: t.createdAt || t.created_at, kind: "Support", ic: "help", who: t.name || t.email || "Someone", text: `${t.topic ? `${t.topic}: ` : ""}${String(t.message || "").slice(0, 160)}`, actions: [h("a", { class: "btn small soft", href: "/admin/support", "data-link": "" }, "Reply")] });
    items.sort((a, b) => String(a.at || "").localeCompare(String(b.at || "")));
    const counts = ["Allowance", "Reset & Rise", "Call back", "Support"].map((k) => [k, items.filter((i) => i.kind === k).length]).filter(([, n]) => n);
    main.replaceChildren(
      h("p", { class: "lead" }, items.length ? `${items.length} waiting, oldest first.` : "Nobody is waiting on you."),
      counts.length ? h("div", { class: "row wrap", style: { gap: "6px", marginBottom: "12px" } }, counts.map(([k, n]) => h("span", { class: "pill" }, `${k} · ${n}`))) : null,
      h("div", { class: "stack req-list" }, items.map((i) => h("div", { class: "card req-row", "data-kind": i.kind },
        h("div", { class: "row between", style: { gap: "10px", alignItems: "flex-start" } },
          h("div", { style: { minWidth: 0 } }, h("span", { class: "pill accent" }, icon(i.ic), i.kind), h("b", { style: { display: "block", marginTop: "6px" } }, i.who), h("p", { class: "small", style: { margin: "4px 0 0", overflowWrap: "anywhere" } }, i.text)),
          h("small", { class: "muted", style: { whiteSpace: "nowrap" } }, i.at ? ago(i.at) : "")),
        h("div", { class: "row wrap", style: { gap: "8px", marginTop: "10px" } }, i.actions)))),
      !items.length ? h("div", { class: "card empty" }, icon("check"), h("p", { class: "small muted" }, "New requests for more allowance, Reset & Rise access, call-backs and support messages appear here.")) : null);
  };
  try { await draw(); } catch (e) { main.replaceChildren(h("p", { class: "notice error" }, e.message)); }
}
