// Administration → Reset & Rise: access and call requests plus the help directory. Private learner enrollment,
// check-ins, plans, supporter details and chat are deliberately absent from this view (src/recovery.js).
import { api } from "../api.js";
import { confirmDialog, h, icon, toast } from "../ui.js";

const when = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
const tel = (p) => `tel:${String(p).replace(/[^\d+]/g, "")}`;

export async function adminRecovery({ main, setTitle }) {
  setTitle("Reset & Rise", "/admin");
  main.className = "main narrow";
  let d = await api.get("/api/admin/recovery");
  const act = async (id, verdict, name) => {
    if (verdict !== "approve" && !(await confirmDialog(verdict === "remove" ? `Remove ${name}'s access?` : `Decline ${name}'s request?`, verdict === "remove" ? "Reset & Rise will close for them. Their private records are not shown here." : "They are told gently that it isn't open yet, with the free NDLEA helpline.", verdict === "remove" ? "Remove" : "Decline", true))) return;
    try { await api.post(`/api/admin/recovery/${id}/${verdict}`, {}); toast(verdict === "approve" ? `${name} has Reset & Rise now` : verdict === "remove" ? "Access removed" : "Request declined"); d = await api.get("/api/admin/recovery"); draw(); } catch (e) { toast(e.message); }
  };
  const person = (p, extra) => h("div", { class: "lrn-feat" },
    h("div", { class: "grow" }, h("b", null, p.name), h("small", null, [p.email, p.phone].filter(Boolean).join(" · ")), p.note ? h("small", null, `“${p.note}”`) : null, h("small", { class: "muted" }, extra)),
    p.phone ? h("a", { class: "icon-btn", href: tel(p.phone), "aria-label": `Call ${p.name}` }, icon("phone")) : null);
  const contactsEditor = () => {
    const box = h("textarea", { class: "input", rows: 10, spellcheck: "false" }, d.contacts.map((c) => [c.name, c.phone, c.note || "", c.kind || "other"].join(" | ")).join("\n"));
    const save = h("button", { class: "btn small", type: "button" }, icon("check"), "Save help lines");
    save.addEventListener("click", async () => {
      const contacts = box.value.split("\n").map((l) => l.split("|").map((x) => x.trim())).filter((x) => x[0] && x[1]).map(([name, phone, note, kind]) => ({ name, phone, note, kind: kind || "other", ha: d.contacts.find((c) => c.name === name)?.ha || "" }));
      try { d.contacts = (await api.put("/api/admin/recovery/contacts", { contacts })).contacts; toast("Help lines saved"); } catch (e) { toast(e.message); }
    });
    const reset = h("button", { class: "btn ghost small", type: "button" }, "Put back the checked list");
    reset.addEventListener("click", async () => { try { d.contacts = (await api.put("/api/admin/recovery/contacts", { contacts: null })).contacts; draw(); toast("The checked list is back"); } catch (e) { toast(e.message); } });
    return h("details", { class: "card stack" }, h("summary", null, h("b", null, "Help lines learners see"), h("small", { class: "muted" }, ` · ${d.contacts.length}`)),
      h("p", { class: "tiny muted" }, "One per line: name | phone | note | kind (drugs, crisis, emergency, centre or other). Shown to learners who open Reset & Rise or ask for it. Verify each number before adding it."),
      box, h("div", { class: "row wrap", style: { gap: "8px" } }, save, reset));
  };
  const draw = () => main.replaceChildren(
    h("div", { class: "page-head" }, h("h1", null, "Reset & Rise"), h("p", { class: "muted" }, "Recovery learning and support with Simrah. Access is off until you grant it. This page shows requests, call requests and help contacts only; learner enrollment, supporter details, check-ins, plans and conversations remain private.")),
    h("section", { class: "card stack" }, h("h3", { style: { margin: 0 } }, `Waiting for an answer${d.pending.length ? ` (${d.pending.length})` : ""}`),
      d.pending.length ? d.pending.map((p) => h("div", { class: "stack", style: { gap: "6px" } }, person(p, `asked ${when(p.at)}`),
        h("div", { class: "row", style: { gap: "8px" } }, h("button", { class: "btn small", type: "button", onclick: () => act(p.id, "approve", p.name) }, icon("check"), "Give access"), h("button", { class: "btn ghost small", type: "button", onclick: () => act(p.id, "decline", p.name) }, "Not now"))))
        : h("p", { class: "small muted", style: { margin: 0 } }, "No requests waiting.")),
    h("section", { class: "card stack" }, h("h3", { style: { margin: 0 } }, "Asked to be called"),
      h("p", { class: "tiny muted", style: { margin: 0 } }, "A learner pressed “Ask a person to call me”. Call them kindly and privately; if they sound in danger, encourage 112 or the NDLEA line 0800 1020 3040."),
      d.calls.length ? d.calls.map((c) => h("div", { class: "lrn-feat" + (c.handled ? " off" : "") },
        h("div", { class: "grow" }, h("b", null, c.name), h("small", null, `${c.phone}${c.note ? ` · ${c.note}` : ""}`), h("small", { class: "muted" }, c.handled ? `called · ${when(c.handled)}` : `asked ${when(c.at)}`)),
        h("a", { class: "icon-btn", href: tel(c.phone), "aria-label": `Call ${c.name}` }, icon("phone")),
        c.handled ? null : h("button", { class: "btn soft small", type: "button", onclick: async () => { try { await api.post(`/api/admin/recovery/calls/${c.id}/done`, {}); d = await api.get("/api/admin/recovery"); draw(); } catch (e) { toast(e.message); } } }, "Done")))
        : h("p", { class: "small muted", style: { margin: 0 } }, "Nobody is waiting for a call.")),
    h("section", { class: "card stack" }, h("h3", { style: { margin: 0 } }, `Learners with Reset & Rise (${d.granted.length})`),
      d.granted.length ? d.granted.map((p) => h("div", { class: "stack", style: { gap: "4px" } }, person(p, p.since ? `since ${when(p.since)}` : "given on their learner page"),
        h("div", null, h("button", { class: "btn ghost small", type: "button", onclick: () => act(p.id, "remove", p.name) }, "Remove access"))))
        : h("p", { class: "small muted", style: { margin: 0 } }, "Nobody yet. You can also give it on any learner's page (Access → Reset & Rise).")),
    d.answered.length ? h("details", { class: "card stack" }, h("summary", null, h("b", null, "Answered requests")), ...d.answered.map((p) => person(p, `${p.status} · ${when(p.decided || p.at)}`))) : null,
    contactsEditor());
  draw();
}

/** For a learner's page (Administration → a learner): only the Reset & Rise request and access state. */
export function recoveryBlock(u, rec, redraw) {
  if (!rec || (!rec.has && !rec.request)) return null;
  const go = async (verdict) => { try { await api.post(`/api/admin/recovery/${u.id}/${verdict}`, {}); toast(verdict === "approve" ? `${u.name} has Reset & Rise now` : "Done"); redraw(); } catch (e) { toast(e.message); } };
  const pending = rec.request?.status === "pending" && !rec.has;
  return h("div", { class: "lrn-feat", style: pending ? { background: "var(--accent-soft)", borderRadius: "12px", padding: "8px" } : null },
    h("div", { class: "grow" }, h("b", null, "Reset & Rise"),
      h("small", null, rec.has ? "They have it. Enrollment, supporter details, check-ins, plan and chat are private to them." : pending ? `Asked on ${new Date(rec.request.at).toLocaleDateString()}${rec.request.note ? `: “${rec.request.note}”` : ""}` : `Request ${rec.request.status}`)),
    pending ? h("div", { class: "row", style: { gap: "6px" } }, h("button", { class: "btn small", type: "button", onclick: () => go("approve") }, "Give"), h("button", { class: "btn ghost small", type: "button", onclick: () => go("decline") }, "Not now"))
      : rec.has ? h("button", { class: "btn ghost small", type: "button", onclick: () => go("remove") }, "Remove") : null);
}
