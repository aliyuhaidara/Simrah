// v2.66 Administration screens that belong together open as one screen with tabs (ADMIN_AUDIT.md): Monitor, People,
// Simrah, App and Developer. Every page keeps its address (/admin/live is Monitor → Now), so old links, bookmarks and
// the floating button still work; the tabs only show what this administrator can open (adminAccess.js).
import { h, icon } from "./ui.js";
import { canSeeAdmin } from "./adminAccess.js";

export const ADMIN_TAB_GROUPS = [
  { id: "monitor", title: "Monitor", icon: "activity", tabs: [["/admin/live", "Now"], ["/admin/alerts", "Alerts"], ["/admin/control", "Health"], ["/admin/ai-live", "AI live"], ["/admin/reports", "Usage & cost"], ["/admin/who", "Who uses what"], ["/admin/builds", "AI building"], ["/admin/activity", "Activity log"]] },
  { id: "people", title: "People", icon: "group", tabs: [["/admin/learners", "Users"], ["/admin/requests", "Requests"], ["/admin/support", "Support"], ["/admin/occasions", "Messages"], ["/admin/emails", "Emails"], ["/admin/community", "Community"], ["/admin/recovery", "Reset & Rise"], ["/admin/business", "Business"], ["/admin/chats", "Chats"], ["/admin/winback", "Come-back emails"]] },
  { id: "simrah", title: "Simrah", icon: "sparkle", tabs: [["/admin/simrah", "Voice & rules"], ["/admin/chat", "Chat"], ["/admin/mind", "Her mind"], ["/admin/agent", "Agent"], ["/admin/companion", "Knowledge"], ["/admin/next", "Simrah Next"], ["/admin/work", "Jobs and data"], ["/admin/architecture", "Architecture"], ["/admin/features", "Apps and features"]] },
  { id: "app", title: "App", icon: "sliders", tabs: [["/admin/settings", "Settings"], ["/admin/signin", "Sign-in"], ["/admin/home", "Study plan page"], ["/admin/customize", "Customise"], ["/admin/link-card", "Link card"], ["/admin/apps", "Phone apps"]] },
  // v2.71 one place for every price: learner plans, Business subscriptions and Research plans (ADMIN_AUDIT.md)
  { id: "plans", title: "Plans & prices", icon: "star", tabs: [["/admin/passes", "AI passes"], ["/admin/plans", "Monthly: learners"], ["/admin/plans/business", "Monthly: business"], ["/admin/plans/research", "Monthly: research"], ["/admin/wallet", "Wallet"]] },
  { id: "developer", title: "Developer", icon: "code", tabs: [["/admin/dev", "Developer"], ["/admin/coding", "Coding Agent"], ["/admin/storage", "Storage"], ["/admin/code", "Code & files"], ["/admin/env", "Server settings"], ["/admin/services", "Keys & services"], ["/admin/integrations", "Integrations"], ["/admin/access", "Admin access"]] },
];
const ALIAS = { "/admin/users": "/admin/learners" };
const groupOf = (path) => { const p = ALIAS[path] || path; return ADMIN_TAB_GROUPS.find((g) => g.tabs.some(([x]) => x === p)) || null; };
export const isTabbedAdmin = (path) => !!groupOf(path);

/** Wraps one admin view so it opens inside its group's tabs. */
export function inAdminTabs(path, view) {
  const g = groupOf(path);
  if (!g || typeof view !== "function") return view;
  const here = ALIAS[path] || path;
  return async (ctx) => {
    const outer = ctx.main;
    if (!document.getElementById("adm-reports-style")) document.head.append(h("link", { id: "adm-reports-style", rel: "stylesheet", href: "/css/admin-reports.css?v=2.66.0" }));
    const tabs = g.tabs.filter(([href]) => canSeeAdmin(href));
    const strip = h("nav", { class: "adm-tabs", "aria-label": `${g.title} sections` },
      h("a", { class: "adm-tabs-home", href: "/admin", "data-link": "", "aria-label": "All of Administration" }, icon("grid")),
      h("span", { class: "adm-tabs-title" }, icon(g.icon), g.title),
      h("div", { class: "adm-tabs-row", role: "tablist" }, tabs.map(([href, label]) => h("a", { href, "data-link": "", role: "tab", class: "adm-tab" + (href === here ? " on" : ""), "aria-selected": String(href === here), ...(href === here ? { "aria-current": "page" } : {}) }, label))));
    const inner = h("div", { class: "adm-tab-body" });
    outer.className = "main wide admin-page adm-tabbed";
    outer.replaceChildren(strip, inner);
    // A view sets its own layout class on the element it is given; the outer page keeps the tabbed layout.
    const keep = new MutationObserver(() => { if (inner.className !== "adm-tab-body") { inner.dataset.layout = inner.className; inner.className = "adm-tab-body"; } });
    keep.observe(inner, { attributes: true, attributeFilter: ["class"] });
    const setTitle = (text, back) => ctx.setTitle(text && text !== g.title ? `${g.title} · ${text}` : g.title, back || "/admin");
    try { await view({ ...ctx, main: inner, setTitle }); }
    finally { inner.className = "adm-tab-body"; }
    requestAnimationFrame(() => strip.querySelector(".adm-tab.on")?.scrollIntoView({ block: "nearest", inline: "center" }));
  };
}
