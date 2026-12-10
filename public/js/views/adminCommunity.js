// v1.10 Administration → Community: Study Circle reports (keep, remove, or remove and ban), bans, and institutions
// learners asked to add to the list.
import { api } from "../api.js";
import { confirmDialog, h, icon, plural, toast } from "../ui.js";

export async function adminCommunity({ main, setTitle }) {
  setTitle("Community", "/admin");
  let d = await api.get("/api/admin/community");
  const reload = async () => { d = await api.get("/api/admin/community"); draw(); };
  const act = async (btn, fn, msg) => {
    btn.disabled = true;
    try { await fn(); toast(msg); await reload(); } catch (e) { toast(e.message); btn.disabled = false; }
  };

  const reportCard = (r) => {
    const keep = h("button", { class: "btn ghost small", type: "button" }, "Keep it");
    const remove = h("button", { class: "btn small", type: "button" }, "Remove");
    const ban = h("button", { class: "btn danger small", type: "button" }, "Remove and ban");
    keep.onclick = () => act(keep, () => api.post("/api/admin/community/moderate", { target: r.target, id: r.id, action: "keep" }), "Kept, reports closed");
    remove.onclick = () => act(remove, () => api.post("/api/admin/community/moderate", { target: r.target, id: r.id, action: "remove" }), "Removed");
    ban.onclick = async () => {
      if (!(await confirmDialog("Ban from Study Circles?", `${r.who || r.author} loses access to Study Circles, and everything they posted is hidden. The rest of the app still works for them.`, "Ban", true))) return;
      act(ban, () => api.post("/api/admin/community/moderate", { target: r.target, id: r.id, action: "ban" }), "Removed and banned");
    };
    return h("div", { class: "card report-card" },
      h("div", { class: "row between wrap" }, h("b", null, plural(r.reports, "report")), h("small", { class: "muted" }, r.circle)),
      h("p", { class: "small" }, h("b", null, "Why: "), r.reasons.join(", ")),
      r.notes.length ? h("p", { class: "small muted" }, r.notes.map((n) => `“${n}”`).join(" ")) : null,
      h("div", { class: "quote" }, r.title ? h("b", null, r.title) : r.postTitle ? h("small", { class: "muted" }, `Reply to “${r.postTitle}”`) : null, h("p", { class: "pre" }, r.body)),
      h("p", { class: "tiny muted" }, `${r.author}${r.who ? ` · ${r.who}` : ""}${r.hidden ? " · hidden now" : " · still visible"}${r.banned ? " · already banned" : ""}`),
      h("div", { class: "row wrap", style: { gap: "8px" } }, keep, remove, r.banned ? null : ban));
  };
  const instCard = (r) => {
    const name = h("input", { class: "input", value: r.name, maxlength: 120, "aria-label": "Name" });
    const short = h("input", { class: "input", value: r.short || "", maxlength: 20, placeholder: "Short name", "aria-label": "Short name" });
    const st = h("input", { class: "input", value: r.state || "", maxlength: 30, placeholder: "State", "aria-label": "State" });
    const ok = h("button", { class: "btn small", type: "button" }, icon("check"), "Add to the list");
    const no = h("button", { class: "btn ghost small", type: "button" }, "Reject");
    ok.onclick = () => act(ok, () => api.post(`/api/admin/community/institution/${r.id}`, { approve: true, name: name.value, short: short.value, state: st.value }), "Added for everyone");
    no.onclick = () => act(no, () => api.post(`/api/admin/community/institution/${r.id}`, { approve: false }), "Rejected");
    return h("div", { class: "card stack" }, h("small", { class: "muted" }, `${r.typeLabel} · asked by ${r.by || "a learner"}`), name, h("div", { class: "row", style: { gap: "8px" } }, short, st), h("div", { class: "row wrap", style: { gap: "8px" } }, ok, no));
  };
  const draw = () => {
    const c = d.circles, f = d.future;
    main.className = "main wide";
    main.replaceChildren(
      h("h2", { class: "page-title" }, "Community"),
      h("div", { class: "stat-row" },
        ...[["Learners in circles", c.learners], ["Circles", c.circles], ["Posts this week", c.posts], ["Replies this week", c.replies]].map(([l, v]) => h("div", { class: "card stat" }, h("small", null, l), h("b", null, String(v))))),
      h("h3", { class: "section-title" }, "Reports to check", h("small", null, String(d.reports.length))),
      d.reports.length ? h("div", { class: "stack" }, d.reports.map(reportCard)) : h("div", { class: "card flat muted small" }, "Nothing reported. Three reports on a post hide it until you look."),
      h("h3", { class: "section-title" }, "Institutions to add", h("small", null, String(d.institutions.length))),
      d.institutions.length ? h("div", { class: "grid two" }, d.institutions.map(instCard)) : h("div", { class: "card flat muted small" }, "No requests. Learners who can't find their institution in the list can ask for it to be added."),
      h("h3", { class: "section-title" }, "Banned from circles", h("small", null, String(d.banned.length))),
      d.banned.length ? h("div", { class: "card list-card" }, d.banned.map((u) => {
        const b = h("button", { class: "btn ghost small", type: "button" }, "Lift the ban");
        b.onclick = () => act(b, () => api.post("/api/admin/community/unban", { userId: u.id }), "Ban lifted");
        return h("div", { class: "circle-row" }, h("span", { class: "grow" }, h("b", null, u.name), h("small", null, u.email)), b);
      })) : h("div", { class: "card flat muted small" }, "Nobody is banned."),
      h("h3", { class: "section-title" }, "Future-ready"),
      h("p", { class: "small muted" }, `${plural(f.assessments, "job assessment")}, ${plural(f.lessons, "lesson")} and ${plural(f.briefs, "daily brief")} written so far, opened ${plural(f.reused, "more time")} by learners sharing them at no extra cost.`));
  };
  draw();
}
