// v1.29 more of what an administrator can do for one learner, inside the account sheet (Administration → tap a
// learner): their numbers, unlimited use, giving or taking away each part of the app, a password reset link or a
// password the administrator chooses, signing them out everywhere, unlocking sign-in, and a private note.
import { appCatalogue } from "./apps.js";
import { api } from "../api.js";
import { state } from "../main.js";
import { confirmDialog, h, icon, modal, toast, skeleton } from "../ui.js";
import { calm } from "../scenes.js";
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


/**
 * v3.4 one person in six short lists behind tabs, where there used to be one long page: About (numbers, spending, note),
 * Details (role, email, delete), Plan (plan, allowance, no limits), Access (what they can use), Activity (courses, modules,
 * pathway, uploads) and Sign-in (password, devices). `slots` are the parts admin.js makes: { account, plan, signin }.
 */
export function learnerPanel(u, { onChange = () => {}, slots = {} } = {}) {
  const outer = h("div", { class: "lrn-wrap us" });
  const TABS = [["overview", "About", "chart"], ["account", "Details", "user"], ["plan", "Plan", "star"], ["access", "Access", "sliders"], ["activity", "Activity", "book"], ["signin", "Sign-in", "key"]];
  let tab = "overview", parts = { account: slots.account || [], plan: slots.plan || [], signin: slots.signin || [] };
  const strip = h("div", { class: "us-tabs lrn-tabs", role: "tablist", "aria-label": `${u.name}: sections` }, TABS.map(([v, l, ic]) => h("button", { type: "button", role: "tab", "data-tab": v, onclick: () => show(v, true) }, icon(ic), h("span", null, l))));
  const pane = h("div", { class: "lrn us-pane", role: "tabpanel" }); outer.append(strip, pane);
  const show = (id, moved) => {
    const from = moved ? Math.sign(TABS.findIndex(([v]) => v === id) - TABS.findIndex(([v]) => v === tab)) : 0; tab = id;
    for (const b of strip.children) { const on = b.dataset.tab === tab; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); }
    pane.dataset.tab = id; pane.replaceChildren(...(parts[id] || [skeleton()]));
    if (from && !calm()) pane.animate([{ opacity: 0, transform: `translateX(${from * 24}px)` }, { opacity: 1, transform: "none" }], { duration: 230, easing: "cubic-bezier(.2, .8, .2, 1)" });
  };
  const box = (title, ...kids) => h("section", { class: "us-box" }, h("h4", null, title), ...kids);
  /** Allowance, pathway and uploads are asked for the first time their list opens. */
  const later = (id) => { const p = h("div", { class: "lrn", "data-tab": id }, skeleton()); let asked = false; new IntersectionObserver((e, o) => { if (asked || !e.some((x) => x.isIntersecting)) return; asked = true; o.disconnect(); personTab(id, u, p, onChange).catch((x) => p.replaceChildren(h("p", { class: "notice error small" }, x.message))); }).observe(p); return p; };
  const draw = async () => {
    let d;
    try { d = await api.get(`/api/admin/users/${u.id}/detail`); } catch (e) { const bad = () => [h("p", { class: "notice error small" }, e.message)]; for (const [k] of TABS) parts[k] = parts[k]?.length ? parts[k] : bad(); show(tab); return; }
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
      const apps = new Map(appCatalogue().filter((a) => a.flag).map((a) => [a.flag, a])), found = h("div");
      const mine = [...apps].map(([k, a]) => { const f = d.features.find((x) => x.id === k); return f && { ...f, label: a.label, words: `${a.label} ${a.sub} ${f.label}` }; }).filter(Boolean);
      const other = d.features.filter((f) => !apps.has(f.id)).map((f) => ({ ...f, words: `${f.label} ${f.note}` }));
      const q = h("input", { class: "input", type: "search", placeholder: "Find an app or feature", "aria-label": "Find an app or feature" });
      const paint = () => {
        const t = q.value.trim().toLowerCase(), part = (title, list) => { const rows = list.filter((f) => !t || f.words.toLowerCase().includes(t)); return rows.length ? [h("h5", { class: "lrn-sub" }, title), ...rows.map(featureRow)] : []; };
        const out = [...part("Set just for them", t ? [] : [...mine, ...other].filter((f) => f.set !== null)), ...part("Apps", mine), ...part("Features inside the apps", other)];
        found.replaceChildren(...(out.length ? out : [h("p", { class: "small muted" }, "Nothing matches that.")]));
      };
      q.addEventListener("input", paint); paint();
      return h("div", null, q, found);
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

    const when = (iso) => new Date(iso.length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    const listOf = (title, rows, none, open) => h("details", { class: "lrn-feats lrn-courses", open }, h("summary", null, h("b", null, title), h("small", { class: "muted" }, ` ${rows.length}`)), rows.length ? h("ul", { class: "lrn-course-list" }, rows.map(([t, s]) => h("li", null, h("b", null, t), h("small", null, s)))) : h("p", { class: "small muted" }, none));
    const signIn = (iso) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    parts = {
      overview: [
        h("div", { class: "lrn-stats" }, stat(s.courses, "courses"), stat(s.lessons, "lessons learned"), stat(s.answers30, "answers, 30 days"), stat(s.ai30, "AI uses, 30 days"), stat(s.certificates, "certificates"), stat(s.xp, "XP")),
        h("p", { class: "small muted", style: { margin: 0 } }, d.lastSeen ? `Last seen ${signIn(d.lastSeen)}` : "Not seen yet", `, signed in on ${d.sessions} device${d.sessions === 1 ? "" : "s"}`, d.locked ? ". Sign-in is locked after wrong passwords" : ""),
        aiSpend(d.spend),
        box("Note for administrators", note, h("div", { class: "row", style: { justifyContent: "flex-end" } }, saveNote)),
      ].filter(Boolean),
      account: slots.account || [],
      plan: [...(slots.plan || []),
        box("Allowance", later("allowance")),
        isAdmin ? h("p", { class: "small muted" }, "Administrators always have everything, with no limits.") : h("label", { class: "switch-row" }, h("span", null, h("b", null, "Unlimited"), h("small", null, "No allowances or daily limits, whatever their plan. AI use still counts towards the unpaid AI spending cap.")), h("span", { class: "switch" }, unlimited, h("i")))],
      access: [
        // Their Reset & Rise access request, to answer here
        isAdmin ? h("p", { class: "small muted" }, "Administrators can use every app and feature.") : recoveryBlock(u, d.recovery, () => { onChange(); draw(); }),
        h("details", { class: "lrn-feats", open: true },
          h("summary", null, h("b", null, "Apps and features"), h("small", { class: "muted" }, changed ? `, ${changed} set just for them` : ", as everyone")),
          h("p", { class: "tiny muted" }, "Give: they have it even if it's off for everyone. Remove: hidden from them alone. As everyone: follows Apps and features."),
          featureList()),
        // v1.64 each brain-training game for this learner alone
        d.games?.length ? h("details", { class: "lrn-feats" },
          h("summary", null, h("b", null, "Brain training games"), h("small", { class: "muted" }, d.games.some((g) => g.set !== null) ? `, ${d.games.filter((g) => g.set !== null).length} set just for them` : ", as everyone")),
          h("p", { class: "tiny muted" }, "Switch single games on or off for this learner. Administration, Brain training games switches them for everyone."),
          ...d.games.map((g) => featureRow({ ...g, id: `game:${g.id}` }))) : null,
        h("label", { class: "switch-row" }, h("span", null, h("b", null, `${state.config?.assistantName || "Simrah"} as a companion only`), h("small", null, "Her chat becomes a friend to talk to, not a teacher. Their courses stay as they are.")), h("span", { class: "switch" }, companion, h("i"))),
        businessAdminTools(u),
      ].filter(Boolean),
      activity: [
        listOf("Their courses", d.courses.map((c) => [c.title, [c.status === "ready" ? `${c.learned} of ${c.topics} lesson${c.topics === 1 ? "" : "s"} learned` : c.status === "failed" ? "Build failed" : "Still building", `added ${when(c.created)}`, c.exam ? `exam ${when(c.exam)}` : null].filter(Boolean).join(", ")]), "No courses yet.", d.courses.length > 0 && d.courses.length <= 5),
        d.modules ? listOf("What they use", d.modules.map((m) => [m.title, [m.detail, m.at ? when(m.at) : null].filter(Boolean).join(", ")]), "Nothing beyond signing up yet.", d.modules.length > 0 && d.modules.length <= 6) : null,
        box("Files they uploaded", later("uploads")), box("Pathway", later("pathway")),
      ].filter(Boolean),
      signin: [
        box("Password", h("p", null, "A reset link is the safest way: they choose the new password themselves."), h("div", { class: "row wrap", style: { gap: "8px" } }, resetLink, ...(slots.signin || [])), h("div", { class: "us-line" }, newPw, setPw)),
        box("Devices", h("p", null, d.sessions ? `Signed in on ${d.sessions} device${d.sessions === 1 ? "" : "s"}.` : "Not signed in anywhere now."), h("div", { class: "row wrap", style: { gap: "8px" } }, signout, unlock)),
        d.twoStep || d.passkeys ? box("Extra protection", h("p", null, [d.twoStep ? "Two-step sign-in is on." : "", d.passkeys ? `Fingerprint or face is set up on ${d.passkeys} device${d.passkeys === 1 ? "" : "s"}.` : ""].filter(Boolean).join(" ")), d.twoStep ? h("div", { class: "row wrap" }, h("button", { class: "btn soft small", type: "button", onclick: async (e) => { const b = e.currentTarget; if (!(await confirmDialog("Turn off two-step sign-in for them?", "Only when they have lost their email or phone, and you are sure it is them.", "Turn it off", true))) return; try { await api.post(`/api/admin/users/${u.id}/twostep-off`, {}); toast("It is off. Their password alone is enough now."); b.closest("div").remove(); } catch (x) { toast(x.message); } } }, "Turn off two-step")) : null) : null,
      ].filter(Boolean),
    };
    show(tab);
  };
  show("overview"); draw();
  outer.showTab = (id) => show(id, true);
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
