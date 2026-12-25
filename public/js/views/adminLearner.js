// v1.29 more of what an administrator can do for one learner, inside the account sheet (Administration → tap a
// learner): their numbers, unlimited use, giving or taking away each part of the app, a password reset link or a
// password the administrator chooses, signing them out everywhere, unlocking sign-in, and a private note.
import { appCatalogue } from "./apps.js";
import { api } from "../api.js";
import { state } from "../main.js";
import { confirmDialog, h, icon, modal, toast, skeleton } from "../ui.js";
import { taskName } from "../aiTasks.js";
import { recoveryBlock } from "./adminRecovery.js";
import { editLearner } from "./adminQuota.js";

const STATES = [["default", "As everyone"], ["on", "Give"], ["off", "Remove"]];

let v2AdminSession = null;
async function v2Admin(path, method = "GET", body = undefined) {
  if (!v2AdminSession) {
    const r = await fetch("/api/v2/bootstrap", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: "{}" });
    const d = await r.json(); if (!r.ok) throw Error(d.error || "Sign in again."); v2AdminSession = d;
  }
  const r = await fetch(`/api/v2${path}`, { method, credentials: "same-origin", headers: { "Content-Type": "application/json", ...(method !== "GET" ? { "X-V2-CSRF": v2AdminSession.csrf, "Idempotency-Key": crypto.randomUUID() } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json(); if (!r.ok) { const e = Error(d.error || "Request failed."); e.code = d.code; throw e; } return d;
}
export function businessAdminTools(u) {
  if (u.learnerType !== "self-employed") return null;
  const box = h("section", { class: "card", style: { display: "grid", gap: "10px", margin: "14px 0" } }, h("h3", null, "Business access"), h("p", { class: "small muted" }, "Assign this account a business plan or change individual business tools."));
  const password = h("input", { class: "input", type: "password", autocomplete: "current-password", placeholder: "Confirm your administrator password" });
  const plan = h("select", { class: "input" }, [["biz-starter-month", "Starter · ₦2,500/month"], ["biz-growth-month", "Growth · ₦6,500/month"], ["biz-scale-month", "Scale · ₦15,000/month"], ["biz-starter-year", "Starter · ₦25,000/year"], ["biz-growth-year", "Growth · ₦65,000/year"], ["biz-scale-year", "Scale · ₦150,000/year"]].map(([v, t]) => h("option", { value: v }, t)));
  plan.addEventListener("change", () => { if (plan.value.endsWith("year")) days.value = 365; else days.value = 30; });
  const reason = h("input", { class: "input", maxlength: 300, placeholder: "Reason for assigning access" });
  const days = h("input", { class: "input", type: "number", min: 1, max: 366, value: 30, "aria-label": "Subscription days" });
  const status = h("p", { class: "tiny muted", role: "status" }, "Confirm password to manage business access.");
  const features = h("div", { class: "stack" });
  const grants = h("div", { class: "stack" });
  const confirm = h("button", { class: "btn soft small", type: "button" }, icon("key"), "Confirm administrator password");
  confirm.addEventListener("click", async () => { try { await v2Admin("/admin/step-up", "POST", { password: password.value }); status.textContent = "Confirmed for five minutes."; await load(); } catch (e) { status.textContent = e.message; } });
  const assign = h("button", { class: "btn primary small", type: "button" }, "Assign subscription");
  assign.addEventListener("click", async () => { try { await v2Admin(`/admin/business/users/${encodeURIComponent(u.id)}/subscription`, "POST", { plan: plan.value, days: Number(days.value), reason: reason.value || "Administrator profile assignment" }); status.textContent = "Business subscription assigned."; await load(); } catch (e) { status.textContent = e.message; } });
  async function load() {
    try {
      const data = await v2Admin(`/admin/business/users/${encodeURIComponent(u.id)}`);
      status.textContent = data.access.subscription.active ? `Plan active until ${new Date(data.access.subscription.expiresAt).toLocaleDateString()}.` : data.access.trial.active ? `Trial ends ${new Date(data.access.trial.endsAt).toLocaleDateString()}.` : "Trial ended; subscription required.";
      grants.replaceChildren(...data.grants.filter(g=>g.kind==="subscription"&&!g.revoked).map(g=>h("div",{class:"row between wrap"},h("span",{class:"small"},`${g.source_key.startsWith("tier:")?g.source_key.split(":")[1]:"Paid"} · expires ${new Date(g.expires_at).toLocaleDateString()}`),h("button",{class:"btn ghost small",type:"button",onclick:async()=>{const why=prompt("Reason for revoking this business subscription:");if(!why)return;try{await v2Admin(`/admin/business/users/${encodeURIComponent(u.id)}/subscription/${g.id}/revoke`,"POST",{reason:why});status.textContent="Subscription revoked.";await load();}catch(e){status.textContent=e.message;}}},"Revoke"))));
      features.replaceChildren(...["invoices", "cashbook", "customers", "inventory", "marketing", "insights", "flyer_studio", "ad_video", "letterhead", "signature", "bank_reconcile", "ngo_tools", "tasks", "documents", "ai_tools"].map((feature) => {
        const checked = data.access.overrides[feature] ?? data.access.features.includes(feature);
        const input = h("input", { type: "checkbox", checked, "aria-label": feature });
        input.addEventListener("change", async () => { try { await v2Admin(`/admin/business/users/${encodeURIComponent(u.id)}/features`, "POST", { feature, enabled: input.checked, reason: "Administrator profile feature setting" }); status.textContent = `${feature} ${input.checked ? "enabled" : "disabled"}.`; } catch (e) { input.checked = !input.checked; status.textContent = e.message; } });
        return h("label", { class: "check-row" }, input, h("span", null, feature.replaceAll("_", " ")));
      }));
    } catch (e) { status.textContent = e.code === "STEP_UP_REQUIRED" ? "Confirm your password to load the business settings." : e.message; }
  }
  box.append(h("div", { class: "row wrap", style: { gap: "8px" } }, password, confirm), h("div", { class: "row wrap", style: { gap: "8px" } }, plan, days, reason, assign), status, grants, features);
  return box;
}


export function learnerPanel(u, { onChange = () => {}, signInAs = null } = {}) {
  // v2.71 one person, one place (ADMIN_AUDIT.md): their allowance, study pathway and uploads are tabs here, not separate screens.
  const box = h("div", { class: "lrn" }, skeleton());
  const outer = h("div", { class: "lrn-wrap" });
  const TABS = [["overview", "Overview"], ["allowance", "Allowance"], ["pathway", "Pathway"], ["uploads", "Uploads"]];
  let tab = "overview";
  const strip = h("div", { class: "seg lrn-tabs", role: "tablist", "aria-label": `${u.name}: sections` });
  const show = (id) => {
    tab = id;
    strip.replaceChildren(...TABS.map(([v, l]) => h("button", { type: "button", role: "tab", class: v === tab ? "on" : "", "aria-selected": String(v === tab), onclick: () => show(v) }, l)));
    if (id === "overview") { outer.replaceChildren(strip, box); return; }
    const pane = h("div", { class: "lrn lrn-pane", "data-tab": id }, skeleton());
    outer.replaceChildren(strip, pane);
    personTab(id, u, pane, onChange).catch((e) => pane.replaceChildren(h("p", { class: "notice error small" }, e.message)));
  };
  const draw = async () => {
    let d;
    try { d = await api.get(`/api/admin/users/${u.id}/detail`); } catch (e) { box.replaceChildren(h("p", { class: "notice error small" }, e.message)); return; }
    const isAdmin = u.role === "admin";
    const s = d.stats;
    const stat = (n, label) => h("div", { class: "lrn-stat" }, h("b", null, Number(n).toLocaleString()), h("small", null, label));

    // Unlimited, and each part of the app.
    const unlimited = h("input", { type: "checkbox", checked: d.access.unlimited || isAdmin, disabled: isAdmin });
    // v1.58 Simrah as a companion only, for this learner
    const companion = h("input", { type: "checkbox", checked: !!d.access.companion });
    companion.addEventListener("change", async () => {
      try { await api.put(`/api/admin/users/${u.id}/access`, { companion: companion.checked }); toast(companion.checked ? `${state.config?.assistantName || "Simrah"} is now a companion for ${u.name}` : `${u.name}'s chat is back to studies`); onChange(); } catch (e) { companion.checked = !companion.checked; toast(e.message); }
    });
    unlimited.addEventListener("change", async () => {
      try { await api.put(`/api/admin/users/${u.id}/access`, { unlimited: unlimited.checked }); toast(unlimited.checked ? `${u.name} has no limits now` : `${u.name} follows their plan again`); onChange(); } catch (e) { unlimited.checked = !unlimited.checked; toast(e.message); }
    });
    const featureRow = (f) => {
      const cur = f.set === true ? "on" : f.set === false ? "off" : "default";
      const seg = h("div", { class: "seg lrn-seg", role: "radiogroup", "aria-label": f.label }, STATES.map(([v, l]) => {
        const b = h("button", { type: "button", class: v === cur ? "on" : "", disabled: isAdmin }, l);
        b.addEventListener("click", async () => {
          try {
            await api.put(`/api/admin/users/${u.id}/access`, { features: { [f.id]: v === "on" ? true : v === "off" ? false : null } });
            onChange();
            draw();
          } catch (e) { toast(e.message); }
        });
        return b;
      }));
      return h("div", { class: "lrn-feat" + (f.theirs ? "" : " off") },
        h("div", { class: "grow" }, h("b", null, f.label), h("small", null, `${f.theirs ? "They have it" : "Hidden from them"}${f.everyone ? "" : " · off for everyone"}${f.set === null ? "" : " · your choice for them"}`)),
        seg);
    };
    /** v3.0 the apps by their own names first, then the features inside them, with a search box. */
    const featureList = () => {
      const apps = new Map(appCatalogue().filter((a) => a.flag).map((a) => [a.flag, a])), box = h("div");
      const mine = [...apps].map(([k, a]) => { const f = d.features.find((x) => x.id === k); return f && { ...f, label: a.label, words: `${a.label} ${a.sub} ${f.label}` }; }).filter(Boolean);
      const other = d.features.filter((f) => !apps.has(f.id)).map((f) => ({ ...f, words: `${f.label} ${f.note}` }));
      const q = h("input", { class: "input", type: "search", placeholder: "Find an app or feature", "aria-label": "Find an app or feature" });
      const paint = () => {
        const t = q.value.trim().toLowerCase(), part = (title, list) => { const rows = list.filter((f) => !t || f.words.toLowerCase().includes(t)); return rows.length ? [h("h5", { class: "lrn-sub" }, title), ...rows.map(featureRow)] : []; };
        const out = [...part("Set just for them", t ? [] : [...mine, ...other].filter((f) => f.set !== null)), ...part("Apps", mine), ...part("Features inside the apps", other)];
        box.replaceChildren(...(out.length ? out : [h("p", { class: "small muted" }, "Nothing matches that.")]));
      };
      q.addEventListener("input", paint); paint();
      return h("div", null, q, box);
    };
    const changed = d.features.filter((f) => f.set !== null).length;

    // Passwords and sign-in.
    const resetLink = h("button", { class: "btn soft small", type: "button" }, icon("send"), d.mail ? "Email a reset link" : "Make a reset link");
    resetLink.addEventListener("click", async () => {
      try {
        const r = await api.post(`/api/admin/users/${u.id}/reset-link`, {});
        const copy = h("button", { class: "btn soft small", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(r.link); toast("Link copied"); } catch { toast("Copy it from the box"); } } }, icon("copy"), "Copy link");
        await modal(r.emailed ? "Reset link sent" : "Reset link", h("div", { class: "stack" },
          h("p", { class: "small" }, r.emailed ? `${u.name} has been emailed a link to choose a new password. It works once, for an hour.` : `Email isn't set up, so send this link to ${u.name} yourself (WhatsApp or SMS). It works once, for an hour.`),
          h("input", { class: "input", readonly: true, value: r.link, onclick: (e) => e.target.select() }), copy), [{ label: "Done", value: true }]);
      } catch (e) { toast(e.message); }
    });
    const newPw = h("input", { class: "input", type: "text", placeholder: "New password", autocomplete: "off", minlength: 8 });
    const setPw = h("button", { class: "btn ghost small", type: "button" }, icon("key"), "Set this password");
    setPw.addEventListener("click", async () => {
      if (newPw.value.length < 8) return toast("Use at least 8 characters.");
      if (!(await confirmDialog("Set this password?", `${u.name}'s old password stops working and they are signed out on every device. Tell them the new one privately.`, "Set it"))) return;
      try { await api.post(`/api/admin/users/${u.id}/set-password`, { password: newPw.value }); newPw.value = ""; toast("Password set"); draw(); } catch (e) { toast(e.message); }
    });
    const signout = h("button", { class: "btn ghost small", type: "button", disabled: !d.sessions }, icon("logout"), `Sign out everywhere${d.sessions ? ` (${d.sessions})` : ""}`);
    signout.addEventListener("click", async () => {
      if (!(await confirmDialog("Sign them out everywhere?", `${u.name} is signed out on every phone and computer. Their password stays the same.`, "Sign out"))) return;
      try { const r = await api.post(`/api/admin/users/${u.id}/signout`, {}); toast(`Signed out on ${r.ended} device${r.ended === 1 ? "" : "s"}`); draw(); } catch (e) { toast(e.message); }
    });
    const unlock = d.locked ? h("button", { class: "btn soft small", type: "button", onclick: async () => { try { await api.post(`/api/admin/users/${u.id}/unlock`, {}); toast("They can try to sign in again now"); draw(); } catch (e) { toast(e.message); } } }, icon("lock"), "Unlock sign-in") : null;

    // A private note.
    const note = h("textarea", { class: "input", rows: 2, maxlength: 1000, placeholder: "Only administrators see this, e.g. paid by transfer on 3 May" }, d.access.note || "");
    const saveNote = h("button", { class: "btn ghost small", type: "button" }, "Save note");
    saveNote.addEventListener("click", async () => { try { await api.put(`/api/admin/users/${u.id}/access`, { note: note.value }); toast("Note saved"); } catch (e) { toast(e.message); } });

    box.replaceChildren(
      h("div", { class: "lrn-stats" }, stat(s.courses, "courses"), stat(s.lessons, "lessons learned"), stat(s.answers30, "answers, 30 days"), stat(s.ai30, "AI uses, 30 days"), stat(s.certificates, "certificates"), stat(s.xp, "XP")),
      h("p", { class: "tiny muted", style: { margin: "6px 0 0" } }, d.lastSeen ? `Last seen ${new Date(d.lastSeen).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : "Not seen yet", ` · signed in on ${d.sessions} device${d.sessions === 1 ? "" : "s"}`, d.locked ? " · sign-in locked after wrong passwords" : ""),

      // v1.31: what they have cost in AI.
      aiSpend(d.spend),

      // v1.30: the names of their courses.
      h("details", { class: "lrn-feats lrn-courses", open: d.courses.length > 0 && d.courses.length <= 5 },
        h("summary", null, h("b", null, "Their courses"), h("small", { class: "muted" }, ` · ${d.courses.length}`)),
        d.courses.length ? h("ul", { class: "lrn-course-list" }, d.courses.map((c) => h("li", null,
          h("b", null, c.title), h("small", null, [
            c.status === "ready" ? `${c.learned} of ${c.topics} lesson${c.topics === 1 ? "" : "s"} learned` : c.status === "failed" ? "Build failed" : "Still building",
            `added ${new Date(c.created).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`,
            c.exam ? `exam ${new Date(c.exam).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : null].filter(Boolean).join(" · "))))) : h("p", { class: "small muted" }, "No courses yet.")),

      // v1.33: every part of the app they have signed up to or used.
      d.modules ? h("details", { class: "lrn-feats lrn-courses", open: d.modules.length > 0 && d.modules.length <= 6 },
        h("summary", null, h("b", null, "What they use"), h("small", { class: "muted" }, ` · ${d.modules.length}`)),
        d.modules.length ? h("ul", { class: "lrn-course-list" }, d.modules.map((m) => h("li", null,
          h("b", null, m.title), h("small", null, [m.detail, m.at ? new Date(m.at.length === 10 ? m.at + "T12:00:00" : m.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : null].filter(Boolean).join(" · "))))) : h("p", { class: "small muted" }, "Nothing beyond signing up yet.")) : null,

      businessAdminTools(u),
      h("h4", { class: "lrn-h" }, icon("crown"), " Access"),
      isAdmin ? h("p", { class: "small muted" }, "Administrators always have everything, with no limits.") : null,
      // Their Reset & Rise access request, to answer here
      isAdmin ? null : recoveryBlock(u, d.recovery, () => { onChange(); draw(); }),
      h("label", { class: "switch-row" }, h("span", null, h("b", null, "Unlimited"), h("small", null, "No allowances or daily limits, whatever their plan. AI use still counts towards the unpaid AI spending cap.")), h("span", { class: "switch" }, unlimited, h("i"))),
      h("label", { class: "switch-row" }, h("span", null, h("b", null, `${state.config?.assistantName || "Simrah"} as a companion only`), h("small", null, "Her chat becomes a friend to talk to, for company and support, not for studies or lessons. Their courses stay as they are.")), h("span", { class: "switch" }, companion, h("i"))),
      h("details", { class: "lrn-feats", open: changed > 0 },
        h("summary", null, h("b", null, "What they can use"), h("small", { class: "muted" }, changed ? ` · ${changed} set just for them` : " · as everyone")),
        h("p", { class: "tiny muted" }, "Give: they have it even if it's off for everyone. Remove: hidden from them alone. As everyone: follows App settings and Who sees what."),
        featureList()),
      // v1.64 each brain-training game for this learner alone
      d.games?.length ? h("details", { class: "lrn-feats", open: d.games.some((g) => g.set !== null) },
        h("summary", null, h("b", null, "Brain training games"), h("small", { class: "muted" }, d.games.some((g) => g.set !== null) ? ` · ${d.games.filter((g) => g.set !== null).length} set just for them` : " · as everyone")),
        h("p", { class: "tiny muted" }, "Switch single games on or off for this learner. Admin → Brain training games switches them for everyone."),
        ...d.games.map((g) => featureRow({ ...g, id: `game:${g.id}` }))) : null,

      h("h4", { class: "lrn-h" }, icon("key"), " Password and sign-in"),
      h("div", { class: "row wrap", style: { gap: "8px" } }, resetLink, signout, unlock, signInAs),
      h("div", { class: "row", style: { gap: "8px", marginTop: "8px" } }, newPw, setPw),

      h("h4", { class: "lrn-h" }, icon("pencil"), " Note for administrators"),
      note, h("div", { class: "row", style: { justifyContent: "flex-end", marginTop: "6px" } }, saveNote));
  };
  draw();
  show("overview");
  return outer;
}

/** v2.71 the Allowance, Pathway and Uploads tabs of one person. */
async function personTab(id, u, pane, onChange) {
  const when = (iso) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");
  if (id === "allowance") {
    const q = await api.get("/api/admin/quota");
    const l = q.learners.find((x) => x.id === u.id);
    if (!l) { pane.replaceChildren(h("p", { class: "small muted" }, u.role === "admin" ? "Administrators have no allowance: they always have everything." : "No allowance figures for this account.")); return; }
    const line = (k, label) => { const a = l[k]; return h("div", { class: "lrn-stat" }, h("b", null, a?.unlimited ? "No limit" : `${a.used} of ${a.weekly}`), h("small", null, `${label}${a?.extra ? ` · ${a.extra} extra` : ""}${a?.custom ? " · set for them" : ""}`)); };
    const mine = q.pending.filter((r) => r.user?.id === u.id);
    const edit = h("button", { class: "btn soft small", type: "button" }, icon("pencil"), "Change their allowance");
    edit.addEventListener("click", async () => { if (await editLearner(l, q.defaults)) { onChange(); personTab(id, u, pane, onChange); } });
    pane.replaceChildren(
      h("p", { class: "tiny muted" }, q.limited ? `This ${q.period || "week"}'s figures. Everyone else gets ${q.defaults.courses} course uploads and ${q.defaults.solves} Quick Solve questions.` : "Paid plans are on: each plan's own figures apply; extras below still count."),
      h("div", { class: "lrn-stats" }, line("courses", "course uploads"), line("solves", "Quick Solve")),
      h("div", { class: "row wrap", style: { gap: "8px", marginTop: "10px" } }, edit, h("a", { class: "btn ghost small", href: "/admin/requests", "data-link": "" }, icon("mail"), "All requests")),
      mine.length ? h("div", { class: "notice small", style: { marginTop: "10px" } }, `${mine.length} request${mine.length === 1 ? "" : "s"} for more waiting: `, ...mine.map((r) => h("span", null, `${r.amount} ${q.kinds[r.kind]?.many || r.kind}${r.reason ? ` ("${r.reason}")` : ""} `)), h("a", { href: "/admin/requests", "data-link": "" }, "answer in Requests")) : null);
    return;
  }
  if (id === "pathway") {
    const [{ choiceCards }, d] = await Promise.all([import("./adminLearnerPaths.js"), api.get("/api/admin/learner-paths")]);
    const l = d.learners.find((x) => x.id === u.id);
    pane.replaceChildren(
      l?.pathTitle ? h("p", { class: "small" }, h("b", null, "Pathway: "), l.pathTitle) : h("p", { class: "small muted" }, "No professional pathway chosen."),
      choiceCards(l?.profile || {}),
      h("a", { class: "btn ghost small", style: { marginTop: "10px" }, href: "/admin/learner-paths", "data-link": "" }, icon("compass"), "Preview every pathway"));
    return;
  }
  if (id === "uploads") {
    const d = await api.get(`/api/admin/uploads?user=${encodeURIComponent(u.id)}`);
    const mb = (n) => `${(Number(n || 0) / 1048576).toFixed(1)} MB`;
    pane.replaceChildren(
      h("p", { class: "tiny muted" }, `${d.courses.length} course${d.courses.length === 1 ? "" : "s"} · ${d.uploads.length} file${d.uploads.length === 1 ? "" : "s"} uploaded`),
      d.uploads.length ? h("ul", { class: "lrn-course-list" }, d.uploads.slice(0, 40).map((f) => h("li", null,
        h("b", null, f.filename), h("small", null, [f.course, `${f.lessons} lesson${f.lessons === 1 ? "" : "s"}`, mb(f.stored_size || f.size), f.status === "failed" ? `failed: ${f.error || ""}` : null, when(f.created_at)].filter(Boolean).join(" · "))))) : h("p", { class: "small muted" }, "No uploads yet."),
      h("a", { class: "btn ghost small", style: { marginTop: "10px" }, href: `/admin/uploads?user=${encodeURIComponent(u.id)}`, "data-link": "" }, icon("folder"), "Open their files"));
  }
}

/** A learner's estimated AI spending: unpaid period, 30 days, all time, and unpaid cost by task and model. */
const naira = (n) => `₦${Number(n || 0).toLocaleString("en-NG", { minimumFractionDigits: n > 0 && n < 100 ? 2 : 0, maximumFractionDigits: n > 0 && n < 100 ? 2 : 0 })}`;
function aiSpend(sp) {
  if (!sp) return null;
  const cell = (t, label) => h("div", { class: "lrn-stat" }, h("b", null, sp.priced || t.ngn ? naira(t.ngn) : "—"), h("small", null, `${label} · ${t.calls.toLocaleString()} call${t.calls === 1 ? "" : "s"}`));
  return h("section", { class: "lrn-spend" },
    h("h4", { class: "lrn-h" }, icon("coins"), " AI spending"),
    h("p", { class: "tiny muted" }, `Estimated from ${sp.periodStart ? new Date(sp.periodStart).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "the start of this period"} until the administrator marks the provider paid. Includes logged tokens, Meta grounding queries, cached-input rates and estimated tax; the provider invoice does not allocate exact charges per learner.`),
    h("div", { class: "lrn-stats" }, cell(sp.unpaid || sp.month, "unpaid total"), cell(sp.days30, "last 30 days"), cell(sp.all, "all time")),
    sp.byPurpose.length ? h("details", { class: "lrn-feats lrn-courses" },
      h("summary", null, h("b", null, "Unpaid cost by task"), h("small", { class: "muted" }, ` · ${sp.byPurpose.length}`)),
      h("ul", { class: "lrn-spend-list" }, sp.byPurpose.map((b) => h("li", null,
        h("span", { class: "grow" }, taskName(b.purpose), h("small", { class: "muted", style: { display: "block" } }, `${b.calls.toLocaleString()} calls · ${Number(b.input).toLocaleString()} in (${Number(b.cachedInput || 0).toLocaleString()} cached) / ${Number(b.output).toLocaleString()} out tokens · ${Number(b.searchRequests || 0).toLocaleString()} grounding queries`)),
        h("b", null, sp.priced || b.ngn ? naira(b.ngn) : "—"))))) : h("p", { class: "tiny muted" }, "No AI use in this unpaid period."),
    sp.byModel?.length ? h("details", { class: "lrn-feats lrn-courses" },
      h("summary", null, h("b", null, "Unpaid cost by model"), h("small", { class: "muted" }, ` · ${sp.byModel.length}`)),
      h("ul", { class: "lrn-spend-list" }, sp.byModel.map((b) => h("li", null,
        h("span", { class: "grow" }, b.model, h("small", { class: "muted", style: { display: "block" } }, `${b.calls.toLocaleString()} calls · ${Number(b.input).toLocaleString()} in (${Number(b.cachedInput || 0).toLocaleString()} cached) / ${Number(b.output).toLocaleString()} out tokens · ${Number(b.searchRequests || 0).toLocaleString()} grounding queries`)),
        h("b", null, sp.priced || b.ngn ? naira(b.ngn) : "—"))))) : null,
    h("p", { class: "tiny muted" }, sp.priced ? `Estimated at ₦${Number(sp.rate).toLocaleString("en-NG")} to the dollar. ${sp.taxRateKnown ? `Tax rate ${(Number(sp.taxRate) * 100).toFixed(2)}% is inferred from the latest provider receipt.` : "Tax is not included until a receipt with subtotal and tax is confirmed."}` : "No price is known for the model in use, so only the calls are counted."));
}
