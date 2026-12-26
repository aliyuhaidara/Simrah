// v2.30 Users (was Learners): every account, sorted into its profile category (school, university, professional,
// business, research…), each showing the plan that fits that category — a learning plan, a Business plan or a
// Research plan with its trial — and an "Add subscription" button that gives the right kind of plan. Tapping an
// account still opens the full account tools.
import { api } from "../api.js";
import { h, icon, toast, sheet, confirmDialog, skeleton } from "../ui.js";
import { manageAccount } from "./admin.js";

// Category: [label, icon, plan kind]
const CATS = {
  secondary: ["Secondary school", "school", "learn"], university: ["University", "cap", "learn"], tertiary: ["Polytechnic / college", "cap", "learn"],
  professional: ["Professional", "briefcase", "learn"], both: ["Work + study", "briefcase", "learn"], "self-employed": ["Business", "briefcase", "business"],
  researcher: ["Research", "microscope", "research"], none: ["Profile not set", "user", "learn"], admin: ["Administrators", "shield", "none"],
};
const ORDER = ["researcher", "self-employed", "university", "tertiary", "secondary", "professional", "both", "none", "admin"];
// The learning plans that fit each category, the recommended one first (all plans stay one tap away).
const FIT = { secondary: ["school", "free", "plus"], university: ["plus", "free", "pro"], tertiary: ["plus", "free", "pro"], professional: ["pro", "free", "plus", "team"], both: ["pro", "plus", "free", "team"], none: ["free", "plus", "school", "pro", "team"] };
const catOf = (u) => (u.role === "admin" ? "admin" : u.learnerType === "student" ? "university" : CATS[u.learnerType] ? u.learnerType : "none");
const fmt = (iso) => (iso ? new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" }) : "");
const BIZ = { starter: "Starter", growth: "Growth", scale: "Scale" };

export async function adminLearners({ main, setTitle, query }) {
  setTitle("Users", "/admin");
  main.className = "main wide admin-page admin-learners-page";
  const [data, quota, research, business] = await Promise.all([api.get("/api/admin/overview"), api.get("/api/admin/quota"),
    api.get("/api/admin/research/summary").catch(() => ({ users: {}, plans: {} })), v2Get("/admin/business/summary").catch(() => ({ users: {} }))]);
  const moves = await api.get("/api/admin/migrations").catch(() => ({ requests: [], pending: 0 })); // v2.87 requests to move between Learning, Research and Business
  const quotaById = new Map((quota.learners || []).map((l) => [l.id, l]));
  const users = data.users;
  const learners = users.filter((u) => u.role !== "admin");
  const paused = learners.filter((u) => u.suspended).length;
  const unpaidAi = learners.reduce((total, u) => total + (Number(u.aiNgn) || 0), 0);
  const money = (n) => (n > 0 && n < 1 ? "under ₦1" : `₦${Math.round(n || 0).toLocaleString("en-NG")}`);
  const counts = Object.fromEntries(ORDER.map((k) => [k, users.filter((u) => catOf(u) === k).length]));
  let cat = ORDER.includes(query?.get("type")) ? query.get("type") : "all";

  /** The plan that fits the account's category: { text, tone, icon }. */
  const planOf = (u) => {
    const kind = CATS[catOf(u)][2];
    if (kind === "research") {
      const r = research.users[u.id];
      if (r?.plan) return { text: `${r.planName} · until ${fmt(r.until)}`, tone: "good", icon: r.icon || "crown" };
      if (r?.trialActive) return { text: `Free trial · ends ${fmt(r.trialEnds)}`, tone: "trial", icon: "clock" };
      return r?.trialEnds ? { text: "Trial ended · no plan", tone: "warn", icon: "lock" } : { text: "Trial not started yet", tone: "", icon: "clock" };
    }
    if (kind === "business") {
      const b = business.users[u.id];
      if (b?.tier && b.until) return { text: `Business ${BIZ[b.tier] || b.tier} · until ${fmt(new Date(b.until).toISOString())}`, tone: "good", icon: "crown" };
      if (b?.trialActive) return { text: `Free trial · ends ${fmt(new Date(b.trialEnds).toISOString())}`, tone: "trial", icon: "clock" };
      return b?.trialEnds ? { text: "Trial ended · no plan", tone: "warn", icon: "lock" } : { text: "Trial not started yet", tone: "", icon: "clock" };
    }
    if (kind === "none") return null;
    if (!data.billing) return { text: "Pilot (free)", tone: "", icon: "sparkle" };
    const name = data.plans.find((p) => p.id === (u.plan || "free"))?.name || "Starter";
    const live = u.plan && u.plan !== "free" && u.plan_until && u.plan_until > new Date().toISOString();
    return { text: live ? `${name} · until ${fmt(u.plan_until)}` : name, tone: live ? "good" : "", icon: live ? "crown" : "user" };
  };

  const search = h("input", { class: "input", type: "search", placeholder: "Search by name, email or user ID", "aria-label": "Search users by name, email or user ID", autocomplete: "off" });
  const statusFilter = h("select", { class: "input", "aria-label": "Filter account status" }, h("option", { value: "all" }, "Any status"), h("option", { value: "active" }, "Active"), h("option", { value: "paused" }, "Paused"), h("option", { value: "paid" }, "On a paid plan"), h("option", { value: "trial" }, "On a free trial"), h("option", { value: "lapsed" }, "Trial ended, no plan"));
  const order = h("select", { class: "input", "aria-label": "Order" }, h("option", { value: "kind" }, "By kind and name"), h("option", { value: "first" }, "First registered first"), h("option", { value: "last" }, "Newest first"), h("option", { value: "spend" }, "Highest unpaid AI cost first"));
  const count = h("small", { class: "muted" });
  const chips = h("div", { class: "adm-cats", role: "tablist", "aria-label": "Profile category" });
  const listBox = h("div", { class: "adm-users-groups" });
  const exportButton = h("button", { class: "btn ghost small", type: "button" }, icon("download"), "Export filtered CSV");

  const drawChips = () => chips.replaceChildren(...[["all", "Everyone", "users", users.length], ...ORDER.filter((k) => counts[k]).map((k) => [k, CATS[k][0], CATS[k][1], counts[k]])]
    .map(([k, l, ic, n]) => h("button", { type: "button", role: "tab", "aria-selected": String(cat === k), class: "adm-cat" + (cat === k ? " on" : ""), onclick: () => { cat = k; drawChips(); draw(); } }, icon(ic), h("span", null, l), h("b", null, n.toLocaleString("en-NG")))));

  const filteredUsers = () => {
    const q = search.value.trim().toLowerCase();
    const list = users.filter((u) => {
      if (cat !== "all" && catOf(u) !== cat) return false;
      if (q && !`${u.name || ""} ${u.email || ""} ${u.userId || ""}`.toLowerCase().includes(q)) return false;
      if (statusFilter.value === "active" && u.suspended) return false;
      if (statusFilter.value === "paused" && !u.suspended) return false;
      const p = planOf(u);
      if (statusFilter.value === "paid" && p?.tone !== "good") return false;
      if (statusFilter.value === "trial" && p?.tone !== "trial") return false;
      if (statusFilter.value === "lapsed" && p?.tone !== "warn") return false;
      return true;
    });
    if (order.value === "first" || order.value === "last") list.sort((a, b) => (order.value === "first" ? 1 : -1) * String(a.userId || a.created_at).localeCompare(String(b.userId || b.created_at)));
    else if (order.value === "spend") list.sort((a, b) => (b.aiNgn || 0) - (a.aiNgn || 0) || (b.aiCalls || 0) - (a.aiCalls || 0));
    else list.sort((a, b) => ORDER.indexOf(catOf(a)) - ORDER.indexOf(catOf(b)) || String(a.name || "").localeCompare(String(b.name || "")));
    return list;
  };
  const row = (u) => {
    const l = quotaById.get(u.id), p = planOf(u), kind = CATS[catOf(u)][2];
    const usage = !data.billing && l && kind === "learn" ? `Uploads ${l.courses.used}/${l.courses.weekly}${l.courses.extra ? `+${l.courses.extra}` : ""} · Solves ${l.solves.used}/${l.solves.weekly}${l.solves.extra ? `+${l.solves.extra}` : ""}` : null;
    const open = h("button", { class: "adm-user" + (u.suspended ? " paused" : ""), type: "button", onclick: async () => { if (await manageAccount(u, data, { quota: l, defaults: quota.defaults })) adminLearners({ main, setTitle, query }); } },
      h("span", { class: "adm-av", "aria-hidden": "true" }, (u.name || "?").trim().charAt(0).toUpperCase()),
      h("span", { class: "adm-user-main" },
        h("b", null, u.name, u.role === "admin" ? h("span", { class: "pill" }, "Admin") : null, u.suspended ? h("span", { class: "pill warn" }, "Paused") : null),
        h("small", null, u.userId ? h("b", { class: "uid" }, u.userId) : null, u.userId ? " " : "", u.email),
        h("small", null, [CATS[catOf(u)][0], kind === "learn" ? `${u.packs || 0} course${u.packs === 1 ? "" : "s"}` : null, u.last_active ? `seen ${u.last_active}` : "not seen yet"].filter(Boolean).join(" · ")),
        p ? h("span", { class: "adm-plan " + p.tone }, icon(p.icon), p.text) : null,
        u.aiCalls ? h("small", { class: "adm-ai" }, icon("coins"), ` Unpaid AI: ${money(u.aiNgn)} · ${u.aiCalls} call${u.aiCalls === 1 ? "" : "s"}`) : null,
        usage ? h("small", null, usage) : null),
      icon("next"));
    // v2.97 tokens are the usual way to give someone more; a monthly plan can still be given
    const sub = kind !== "none" ? h("div", { class: "adm-give" }, h("a", { class: "btn soft small", href: `/admin/passes?give=${encodeURIComponent(u.email)}`, "data-link": "" }, icon("coins"), "Give tokens"), h("button", { class: "btn ghost small", type: "button", onclick: () => planSheet(u) }, "Monthly plan")) : null;
    return h("li", { class: "adm-user-row" }, open, sub);
  };
  const draw = () => {
    const list = filteredUsers();
    count.textContent = `${list.length}${list.length === users.length ? " total" : ` of ${users.length}`}`;
    const shown = list.slice(0, 300);
    if (!shown.length) { listBox.replaceChildren(h("p", { class: "card flat small muted center" }, "No accounts match these filters.")); return; }
    if (order.value !== "kind" || cat !== "all") listBox.replaceChildren(h("ul", { class: "adm-users", role: "list" }, ...shown.map(row)));
    else listBox.replaceChildren(...ORDER.map((k) => [k, shown.filter((u) => catOf(u) === k)]).filter(([, l]) => l.length).map(([k, l]) =>
      h("section", { class: "adm-group" }, h("h4", { class: "adm-group-h" }, icon(CATS[k][1]), CATS[k][0], h("small", null, String(l.length))), h("ul", { class: "adm-users", role: "list" }, ...l.map(row)))));
    if (list.length > 300) listBox.append(h("p", { class: "tiny muted center" }, "Showing the first 300. Search or filter to find someone."));
  };

  /** Add or change the plan that fits this person's category. */
  function planSheet(u) {
    const kind = CATS[catOf(u)][2];
    sheet(`${u.name} · ${kind === "research" ? "Research plan" : kind === "business" ? "Business plan" : "Learning plan"}`, (close) => {
      if (kind === "business") {
        // v2.31 given directly from here (no separate password step); the owner is emailed what the plan includes.
        const b = business.users[u.id];
        const plan = h("select", { class: "input", "aria-label": "Business plan" }, ...[["biz-starter-month", "Starter · ₦2,500 a month"], ["biz-growth-month", "Growth · ₦6,500 a month"], ["biz-scale-month", "Scale · ₦15,000 a month"]].map(([v, l]) => h("option", { value: v, selected: v === `biz-${b?.tier || "growth"}-month` }, l)));
        const dur = durationPicker(), note = h("input", { class: "input", maxlength: 300, placeholder: "Note (optional), e.g. paid by bank transfer" });
        const save = h("button", { class: "btn", type: "button" }, icon("check"), "Give this plan");
        save.addEventListener("click", async () => {
          if (!dur.ok()) return toast("Choose the end date.");
          const v = dur.value(), days = v.until ? Math.max(1, Math.ceil((Date.parse(v.until) - Date.now()) / 864e5)) : Math.round(v.months * 30.44);
          save.disabled = true;
          try { const r = await api.post(`/api/admin/users/${encodeURIComponent(u.email)}/business-plan`, { plan: plan.value, days: Math.min(366, days), reason: note.value }); business.users[u.id] = { ...(b || {}), tier: String(r.tier || "").toLowerCase(), until: r.expiresAt }; toast(`${u.name}: Business ${r.tier} until ${fmt(new Date(r.expiresAt).toISOString())}. We've emailed them.`); close(); draw(); }
          catch (e) { toast(e.message); save.disabled = false; }
        });
        return h("div", { class: "stack" }, h("p", { class: "notice small" }, b?.tier ? `On Business ${BIZ[b.tier] || b.tier} until ${fmt(new Date(b.until).toISOString())}.` : b?.trialActive ? `Free trial until ${fmt(new Date(b.trialEnds).toISOString())}.` : "No business plan yet."), h("p", { class: "small" }, h("b", null, "User ID: "), u.email), plan, dur.el, note, save, h("small", { class: "muted" }, "Up to 366 days at a time."), trialControl(u, "business", close));
      }
      if (kind === "research") return researchPlanBox(u, close);
      return learnPlanBox(u, close);
    });
  }
  function durationPicker() {
    const months = h("select", { class: "input", "aria-label": "How long" }, [...[1, 3, 6, 12, 24].map((m) => h("option", { value: m }, `${m} month${m === 1 ? "" : "s"}`)), h("option", { value: "date" }, "Until a date…")]);
    const date = h("input", { class: "input", type: "date", min: new Date(Date.now() + 864e5).toISOString().slice(0, 10), hidden: true, "aria-label": "End date" });
    months.addEventListener("change", () => { date.hidden = months.value !== "date"; });
    return { el: h("div", { class: "row wrap", style: { gap: "8px" } }, months, date), value: () => (months.value === "date" ? { until: date.value } : { months: Number(months.value) }), ok: () => months.value !== "date" || !!date.value };
  }
  function learnPlanBox(u, close) {
    const fit = FIT[catOf(u)] || FIT.none;
    let all = false;
    const plan = h("select", { class: "input", "aria-label": "Plan" });
    const fill = () => plan.replaceChildren(...data.plans.filter((p) => all || fit.includes(p.id)).sort((a, b) => (fit.indexOf(a.id) + 1 || 99) - (fit.indexOf(b.id) + 1 || 99)).map((p, i) => h("option", { value: p.id, selected: (u.plan || fit[0]) === p.id }, `${p.name}${!all && i === 0 ? " (suits this account)" : ""}`)));
    fill();
    const more = h("button", { class: "btn ghost small", type: "button", onclick: () => { all = !all; more.textContent = all ? "Show the plans that fit" : "Show every plan"; fill(); } }, "Show every plan");
    const dur = durationPicker();
    const save = h("button", { class: "btn", type: "button" }, icon("check"), "Set plan");
    save.addEventListener("click", async () => {
      if (plan.value !== "free" && !dur.ok()) return toast("Choose the end date.");
      save.disabled = true;
      try { const r = await api.post(`/api/admin/users/${u.id}/plan`, { plan: plan.value, ...dur.value() }); u.plan = plan.value; u.plan_until = r.until; toast(`${u.name}: ${plan.selectedOptions[0].textContent.replace(/ \(.*\)$/, "")}${r.until ? ` until ${fmt(r.until)}` : ""}${r.emailed ? ". We've emailed them." : ""}`); close(); draw(); }
      catch (e) { toast(e.message); save.disabled = false; }
    });
    return h("div", { class: "stack" }, h("p", { class: "small muted" }, `${CATS[catOf(u)][0]} account. ${data.billing ? "" : "Billing is off (pilot), so the plan takes effect when billing is switched on. "}An upgrade is emailed to them with what it includes.`), plan, more, dur.el, save);
  }
  /** v2.33 set one person's free trial: days from now (0 ends it). Research and Business. */
  function trialControl(u, category, close) {
    const days = h("input", { class: "input", type: "number", min: "0", max: "365", value: "1", "aria-label": "Trial days from today", style: { width: "96px" } });
    const go = h("button", { class: "btn soft small", type: "button" }, icon("clock"), "Set trial");
    go.addEventListener("click", async () => {
      go.disabled = true;
      try { const r = await api.post(`/api/admin/users/${u.id}/trial`, { category, days: Number(days.value) }); toast(Number(days.value) === 0 ? "Trial ended." : `Trial now ends in ${days.value} day${Number(days.value) === 1 ? "" : "s"}.`); (category === "research" ? research : business).users[u.id] = { ...((category === "research" ? research : business).users[u.id] || {}), trialEnds: r.trial.endsAt, trialActive: !!r.trial.active }; close(); draw(); }
      catch (e) { toast(e.message); go.disabled = false; }
    });
    return h("div", { class: "stack" }, h("b", null, "Free trial for this person"), h("div", { class: "row wrap", style: { gap: "8px", alignItems: "center" } }, days, h("span", { class: "small muted" }, "days from today (0 ends it)"), go));
  }
  function researchPlanBox(u, close) {
    const box = h("div", { class: "stack" }, skeleton());
    api.get(`/api/admin/users/${u.id}/research-plan`).then((d) => {
      const a = d.access;
      const status = a.subscription.active ? `On ${a.subscription.name} until ${fmt(a.subscription.until)}.` : a.trial.active ? `Free trial: ${a.trial.daysLeft} day${a.trial.daysLeft === 1 ? "" : "s"} left (ends ${fmt(a.trial.endsAt)}).` : a.trial.started ? "The free trial has ended and there is no plan." : "Their free trial starts when they first open Research.";
      const plan = h("select", { class: "input", "aria-label": "Research plan" }, ...d.plans.map((p) => h("option", { value: p.id, selected: (a.subscription.plan || "postgrad") === p.id }, `${p.name} · ₦${Number(p.price).toLocaleString("en-NG")} a month · ${p.dailyCalls} requests a day`)));
      const dur = durationPicker();
      const note = h("input", { class: "input", maxlength: 300, placeholder: "Note (optional), e.g. paid by bank transfer" });
      const mail = h("input", { type: "checkbox", checked: true });
      const save = h("button", { class: "btn", type: "button" }, icon("check"), "Give this plan");
      save.addEventListener("click", async () => {
        if (!dur.ok()) return toast("Choose the end date.");
        save.disabled = true;
        try { const r = await api.post(`/api/admin/users/${u.id}/research-plan`, { plan: plan.value, ...dur.value(), note: note.value, email: mail.checked }); research.users[u.id] = { ...(research.users[u.id] || {}), plan: r.sub.plan, planName: d.plans.find((p) => p.id === r.sub.plan)?.name, icon: d.plans.find((p) => p.id === r.sub.plan)?.icon, until: r.sub.ends_at }; toast(`${u.name} is on ${plan.selectedOptions[0].textContent.split(" · ")[0]} until ${fmt(r.sub.ends_at)}${mail.checked ? ". We've emailed them the benefits." : "."}`); close(); draw(); }
        catch (e) { toast(e.message); save.disabled = false; }
      });
      const hist = d.history.length ? h("div", { class: "stack" }, h("b", null, "Plan history"), ...d.history.map((s) => h("div", { class: "row between wrap" }, h("small", null, `${d.plans.find((p) => p.id === s.plan)?.name || s.plan} · ${fmt(s.starts_at)} to ${fmt(s.ends_at)} · ${s.source}${s.revoked ? " · ended" : ""}${s.note ? ` · ${s.note}` : ""}`),
        !s.revoked && s.ends_at > new Date().toISOString() ? h("button", { class: "btn ghost small", type: "button", onclick: async () => { if (!(await confirmDialog("End this plan now?", `${u.name} loses the plan straight away (their trial does not come back).`, "End it", "hold"))) return; try { await api.post(`/api/admin/users/${u.id}/research-plan/${s.id}/revoke`, {}); delete research.users[u.id]?.plan; toast("Plan ended."); close(); draw(); } catch (e) { toast(e.message); } } }, "End now") : null))) : null;
      box.replaceChildren(h("p", { class: "notice small" }, status), plan, dur.el, note, h("label", { class: "rs-check" }, mail, h("span", null, "Email them the plan and everything it includes")), save, trialControl(u, "research", close), hist);
    }).catch((e) => box.replaceChildren(h("p", { class: "notice error small" }, e.message)));
    return box;
  }

  for (const input of [search, statusFilter, order]) input.addEventListener(input === search ? "input" : "change", draw);
  exportButton.addEventListener("click", () => {
    const rows = filteredUsers();
    if (!rows.length) return toast("There are no matching accounts to export.");
    const csvCell = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const columns = ["User ID", "Name", "Email", "Registered", "Category", "Plan", "Status", "Courses", "Unpaid AI estimate (NGN)", "AI calls", "Last active"];
    const lines = [columns, ...rows.map((u) => [u.userId || "", u.name, u.email, String(u.created_at || "").slice(0, 16).replace("T", " "), CATS[catOf(u)][0], planOf(u)?.text || "", u.suspended ? "Paused" : "Active", u.packs || 0, Number(u.aiNgn || 0).toFixed(2), u.aiCalls || 0, u.last_active || ""])];
    const blob = new Blob(["﻿" + lines.map((r) => r.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob), link = h("a", { href: url, download: `simrah-users-${new Date().toISOString().slice(0, 10)}.csv` });
    document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`Exported ${rows.length} account${rows.length === 1 ? "" : "s"}.`);
  });

  // v2.87 Requests to move between Learning, Research and Business wait here for approval.
  const reqBox = h("section", { class: "card stack", hidden: true, "aria-label": "Profile change requests" });
  const drawReqs = async () => {
    try { moves.requests = (await api.get("/api/admin/migrations")).requests; } catch { /* keep what we have */ }
    const pend = moves.requests.filter((r) => r.status === "pending");
    reqBox.hidden = !pend.length;
    reqBox.replaceChildren(h("h3", null, `Profile change requests (${pend.length})`), h("p", { class: "tiny muted", style: { margin: 0 } }, "People can't move between Learning, Research and Business by themselves. Their profile changes only when you approve."),
      ...pend.map((r) => h("div", { class: "card soft stack", style: { gap: "6px" } },
        h("p", { style: { margin: 0 } }, h("b", null, r.user.name || r.user.email), ` · ${r.fromName} → `, h("b", null, r.toName)), r.reason ? h("small", { class: "muted" }, `“${r.reason}”`) : null,
        h("div", { class: "row wrap", style: { gap: "8px" } },
          h("button", { class: "btn small", type: "button", onclick: async () => { try { await api.post(`/api/admin/migrations/${r.id}`, { action: "approve" }); toast(`${r.user.name || "They"} moved to ${r.toName}.`); location.reload(); } catch (e) { toast(e.message); } } }, "Approve"),
          h("button", { class: "btn small ghost", type: "button", onclick: async () => { const note = prompt("Tell them why (optional)"); if (note === null) return; try { await api.post(`/api/admin/migrations/${r.id}`, { action: "decline", note }); toast("Declined."); drawReqs(); } catch (e) { toast(e.message); } } }, "Decline")))));
  };
  drawReqs();
  drawChips(); draw();
  const onTrial = users.filter((u) => planOf(u)?.tone === "trial").length, paid = users.filter((u) => planOf(u)?.tone === "good").length;
  main.replaceChildren(
    h("div", { class: "row between wrap admin-learners-heading" },
      h("div", null, h("h2", { class: "page-title" }, "Users"), h("p", { class: "small muted", style: { margin: "4px 0 0" } }, "Every account by profile category, with the plan that fits it: learning, Business or Research.")),
      h("div", { class: "row wrap", style: { gap: "8px" } }, h("a", { class: "btn ghost small", href: "/admin/occasions", "data-link": "" }, icon("mail"), "Message users"), exportButton)),
    h("div", { class: "adm-learner-stats", "aria-label": "Account summary" },
      h("div", null, h("b", null, learners.length.toLocaleString("en-NG")), h("small", null, "Users")),
      h("div", null, h("b", null, paid.toLocaleString("en-NG")), h("small", null, "On a paid plan")),
      h("div", null, h("b", null, onTrial.toLocaleString("en-NG")), h("small", null, "On a free trial")),
      h("div", null, h("b", null, paused.toLocaleString("en-NG")), h("small", null, "Paused")),
      h("div", null, h("b", null, money(unpaidAi)), h("small", null, "Unpaid AI estimate"))),
    reqBox,
    chips,
    h("section", { class: "card adm-learners", "aria-labelledby": "adm-learners-h" },
      h("div", { class: "row between" }, h("h3", { id: "adm-learners-h" }, "Manage accounts ", count), h("a", { class: "btn ghost small", href: "/admin/who", "data-link": "" }, icon("chart"), "Usage overview")),
      h("p", { class: "tiny muted", style: { margin: "4px 0 10px" } }, "Tap an account for access, sign-in, allowances and details. Give tokens adds an AI pass; Monthly plan gives the older plan that fits their category; they are emailed what it includes."),
      h("div", { class: "adm-learner-filters" }, search, h("div", { class: "adm-learner-filter-row" }, statusFilter, order)),
      listBox),
    h("div", { class: "row wrap admin-learner-shortcuts" },
      h("a", { class: "btn soft small", href: "/admin/allowances", "data-link": "" }, icon("target"), "Allowances"),
      h("a", { class: "btn soft small", href: "/admin/research", "data-link": "" }, icon("microscope"), "Research plans"),
      h("a", { class: "btn soft small", href: "/admin/business", "data-link": "" }, icon("briefcase"), "Business"),
      h("a", { class: "btn soft small", href: "/admin/uploads", "data-link": "" }, icon("file"), "Uploads"),
      h("a", { class: "btn soft small", href: "/admin/activity", "data-link": "" }, icon("history"), "Activity log")));

  const want = query?.get("learner") || query?.get("user");
  if (want) {
    history.replaceState(history.state, "", "/admin/learners");
    const u = users.find((x) => x.id === want);
    if (u) setTimeout(async () => { if (await manageAccount(u, data, { quota: quotaById.get(u.id), defaults: quota.defaults })) adminLearners({ main, setTitle }); }, 0);
    else toast("That account is no longer here.");
  }
}

let v2Session = null;
async function v2Get(path) {
  if (!v2Session) { const r = await fetch("/api/v2/bootstrap", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: "{}" }); v2Session = await r.json(); if (!r.ok) throw Error(v2Session.error || "Unavailable"); }
  const r = await fetch(`/api/v2${path}`, { credentials: "same-origin", headers: { "X-V2-CSRF": v2Session.csrf } });
  const d = await r.json(); if (!r.ok) throw Error(d.error || "Unavailable"); return d;
}
