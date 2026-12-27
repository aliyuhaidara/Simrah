// The inbox (the bell): study nudges, weekly recaps, payment news and messages from the administrator.
// And Achievements: badges for streaks, lessons and practice, each one shareable as a picture.
import { api } from "../api.js";
import { go, refreshUnread, state } from "../main.js";
import { h, icon, companionFace, ring, toast } from "../ui.js";

// v2.65 Notifications, made over: a header with what's new and "Mark all read", filter chips by kind, groups by day
// (Today, Yesterday, This week, Earlier), round kind icons that match the phone notifications (/notify/<kind>.png), a
// card for turning phone notifications on, and a friendly empty state.
const KIND = {
  nudge: { group: "study", icon: "study", label: "Study" }, recap: { group: "study", icon: "study", label: "Weekly recap" }, quota: { group: "study", icon: "study", label: "Study" },
  badge: { group: "study", icon: "news", label: "Achievement" }, billing: { group: "money", icon: "money", label: "Payments" },
  broadcast: { group: "news", icon: "news", label: "From Simrah" }, message: { group: "news", icon: "chat", label: "Message" },
  greeting: { group: "news", icon: "news", label: "Greeting" }, pro: { group: "study", icon: "study", label: "Professional Center" }, deal: { group: "money", icon: "money", label: "Agreement" }, ajo: { group: "money", icon: "money", label: "Ajo" }, safe: { group: "news", icon: "news", label: "Simrah Safe" }, account: { group: "news", icon: "news", label: "Account" },
  deen: { group: "deen", icon: "deen", label: "My Deen" }, business: { group: "news", icon: "business", label: "Business" },
  // v2.90 kinds from 2.66–2.89: the wallet, games, circles, support and reminders
  wallet: { group: "money", icon: "money", label: "Wallet" }, referral: { group: "money", icon: "money", label: "Referral" },
  reminder: { group: "study", icon: "study", label: "Reminder" }, challenge: { group: "study", icon: "study", label: "Challenge" }, games: { group: "study", icon: "study", label: "Games" },
  circle: { group: "news", icon: "chat", label: "Study circle" }, usrah: { group: "deen", icon: "deen", label: "Usrah" },
  support: { group: "news", icon: "chat", label: "Support" }, admin: { group: "news", icon: "news", label: "Administration" }, recovery: { group: "news", icon: "news", label: "Account" },
};
// v3.4 what administrators are told: each opens in full in the app (/admin/alerts)
const ADMIN = { signup: "New user", login: "Sign-in", profile: "Profile", payment: "Payment", subscription: "Subscription", build: "Course build", ai: "AI engine", error: "System error", security: "Security", community: "Community", attention: "Incident", resolved: "Resolved", update: "Update", daily: "Daily summary", feedback: "Feedback" };
const isAlert = (n) => /^admin-/.test(n.kind || "") && state.user?.role === "admin";
const urlOf = (n) => (isAlert(n) && !String(n.url).startsWith("/admin/alerts/") ? `/admin/alerts/${n.id}` : n.url || "/");
const kindOf = (n) => (isAlert(n) ? { group: "admin", icon: "news", label: ADMIN[n.kind.slice(6)] || "Administration" } : null) || KIND[n.kind] || (String(n.url || "").startsWith("/deen") ? KIND.deen : { group: "news", icon: "news", label: "Simrah" });
const FILTERS = [["all", "All"], ["study", "Study"], ["deen", "My Deen"], ["money", "Payments"], ["news", "Messages"], ["admin", "Administration"]];
const ago = (iso) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min`;
  if (m < 1440) return `${Math.round(m / 60)} h`;
  const d = Math.round(m / 1440);
  return d === 1 ? "yesterday" : d < 7 ? `${d} days` : new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
};
const dayGroup = (iso) => {
  const d = new Date(iso), t = new Date(); t.setHours(0, 0, 0, 0);
  const diff = Math.floor((t - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
  return diff <= 0 ? "Today" : diff === 1 ? "Yesterday" : diff < 7 ? "This week" : "Earlier";
};
const css = () => { if (!document.getElementById("nt265-style")) document.head.append(h("link", { id: "nt265-style", rel: "stylesheet", href: "/css/notify265.css?v=2.65.0" })); };

export async function inbox({ main, setTitle }) {
  css();
  setTitle("Notifications", "/");
  const d = await api.get("/api/notifications");
  const unread = d.unread || d.items.filter((n) => !n.read).length;
  let filter = "all";
  const file = (url) => String(url || "").startsWith("/api/files/"); // v1.16 a flyer opens in a new tab
  const item = (n) => {
    const k = kindOf(n);
    return h("a", { class: "nt-item" + (n.read ? "" : " unread"), href: urlOf(n), ...(file(n.url) ? { target: "_blank", rel: "noopener" } : { "data-link": "" }) },
      h("span", { class: "nt-ico" }, n.kind === "nudge" ? companionFace(44) : h("img", { src: `/notify/simrah-${k.icon}.png`, alt: "", width: 44, height: 44, loading: "lazy" })),
      h("span", { class: "nt-body" },
        h("span", { class: "nt-meta" }, h("small", { class: "nt-kind" }, k.label), h("small", null, "·"), h("small", null, ago(n.createdAt))),
        h("b", null, n.title),
        n.body ? h("span", { class: "nt-text" }, n.body) : null,
        n.image ? h("img", { class: "ib-pic", src: n.image, alt: "", loading: "lazy" }) : null),
      n.read ? h("span", { class: "nt-go", "aria-hidden": "true" }, icon("next")) : h("i", { class: "nt-dot", "aria-label": "New" }));
  };
  const listBox = h("div", { class: "nt-list" });
  const chips = h("nav", { class: "nt-chips", "aria-label": "Show" });
  const draw = () => {
    chips.replaceChildren(...FILTERS.filter(([f]) => f === "all" || d.items.some((n) => kindOf(n).group === f)).map(([f, l]) => {
      const count = f === "all" ? d.items.length : d.items.filter((n) => kindOf(n).group === f).length;
      return h("button", { type: "button", class: "chip" + (f === filter ? " on" : ""), "aria-pressed": String(f === filter), onclick: () => { filter = f; draw(); } }, l, h("span", { class: "nt-count" }, String(count)));
    }));
    const items = d.items.filter((n) => filter === "all" || kindOf(n).group === filter);
    const groups = new Map();
    for (const n of items) { const g = dayGroup(n.createdAt); (groups.get(g) || groups.set(g, []).get(g)).push(n); }
    listBox.replaceChildren(...[...groups].map(([label, list]) => h("section", { class: "nt-group" }, h("h3", { class: "nt-gtitle" }, label), h("div", { class: "nt-card" }, list.map(item)))));
  };
  // v2.90 uses the same push state as the sign-in card (2.89): shown only while push is really off on this phone
  const pushCard = () => {
    if (!("Notification" in window) || !("serviceWorker" in navigator)) return null;
    const slot = h("div", { hidden: true });
    api.get("/api/push/state", { quiet: true, noOffline: true }).then(async (st) => {
      if (window.SimrahAndroid?.schedule) st = { ...st, key: "phone", on: (await import("../androidAlarms.js")).phoneAlarmsOn() }; // v3.6
      if (st.on || !st.key) return;
      const denied = Notification.permission === "denied";
      const btn = h("button", { type: "button", class: "btn small" }, icon("bell"), "Turn on");
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try { const { enablePush } = await import("../push.js"); await enablePush(st.key); toast("Phone notifications are on."); slot.remove(); }
        catch (e) { toast(e.message); btn.disabled = false; if (/Google.s notification service/.test(e.message || "")) { try { localStorage.setItem("simrah.pushfail", String(Date.now())); } catch { /* ignore */ } } }
      });
      slot.replaceChildren(h("div", { class: "nt-push" }, h("span", { class: "nt-push-ic" }, icon("bell")), h("span", { class: "grow" }, h("b", null, "Get these on your phone"),
        h("small", null, denied ? "Notifications are blocked for Simrah. Allow them in your browser's site settings, then tap Turn on." : "Messages, calls, prayer times, study reminders and al-Kahf on Friday, even when the app is closed. They use almost no data.")), btn));
      slot.hidden = false;
    }).catch(() => {});
    return slot;
  };
  main.className = "main nt-main";
  if (!d.items.length) {
    main.replaceChildren(
      h("header", { class: "nt-hero" }, h("div", null, h("h1", null, "Notifications"), h("p", null, "You're all caught up."))),
      pushCard(),
      h("div", { class: "nt-empty" }, companionFace(72), h("h3", null, "Nothing here yet"), h("p", { class: "muted" }, `${state.config.assistantName} will cheer you on here: your streak, your next lesson, prayer and Qur'an reminders, and a recap of your week.`), h("a", { class: "btn soft", href: "/emails", "data-link": "" }, icon("sliders"), "Notification settings")));
    return;
  }
  draw();
  main.replaceChildren(
    h("header", { class: "nt-hero" },
      h("div", { class: "grow" }, h("h1", null, "Notifications"), h("p", null, unread ? `${unread} new since you last looked` : "You're all caught up")),
      h("a", { class: "nt-hbtn", href: "/emails", "data-link": "", "aria-label": "Emails and notifications" }, icon("sliders"))),
    pushCard(), chips, listBox);
  if (unread) {
    await api.post("/api/notifications/read", {}, { noOffline: true }).catch(() => {});
    refreshUnread(true);
  }
}

/** Achievements: what is earned (tap to share it), and how to earn the rest. */
export async function achievements({ main, setTitle }) {
  setTitle("Achievements", "/progress");
  const b = await api.get("/api/badges");
  if (!b.on) {
    main.replaceChildren(h("div", { class: "card flat empty" }, icon("award"), h("h3", null, "Achievements are switched off"), h("a", { class: "btn soft", href: "/progress", "data-link": "" }, "Back to progress")));
    return;
  }
  const first = state.user?.name?.split(" ")[0];
  const shareOn = state.config.features?.share !== false;
  const share = async (badge) => {
    if (!shareOn) return;
    try {
      const { badgeCard, sharePicture } = await import("../share-card.js");
      await sharePicture(({ photo }) => badgeCard({ emoji: badge.emoji, title: badge.title, text: badge.text, name: first, photo }), { filename: `simrah-${badge.id}.png`, text: `I just earned “${badge.title}” on ${state.config.appName}! 🎉 ${location.origin}` });
    } catch (e) { toast(e.message || "Couldn't make the picture."); }
  };
  const streak = b.streak?.current || 0;
  const shareStreak = async () => {
    try {
      const { badgeCard, sharePicture } = await import("../share-card.js");
      await sharePicture(({ photo }) => badgeCard({ emoji: "🔥", title: `${streak}-day streak`, text: `${streak} days of study in a row with Simrah.`, name: first, kicker: "Study streak", photo }), { filename: "simrah-streak.png", text: `${streak} days in a row! 🔥 Studying with ${state.config.appName}: ${location.origin}` });
    } catch (e) { toast(e.message || "Couldn't make the picture."); }
  };
  main.className = "main wide";
  main.replaceChildren(
    h("div", { class: "card ach-head" },
      ring((b.earned / b.total) * 100, `${b.earned}/${b.total}`, "big"),
      h("div", null, h("h2", { style: { margin: 0 } }, "Achievements"), h("p", { class: "muted", style: { margin: "4px 0 10px" } }, b.earned ? `You've earned ${b.earned} of ${b.total}. Tap one to share it.` : "Finish your first lesson to earn your first badge."),
        streak >= 2 && shareOn ? h("button", { class: "btn soft small", type: "button", onclick: shareStreak }, "🔥", ` Share my ${streak}-day streak`) : null)),
    h("div", { class: "badge-grid" }, b.list.map((x) => {
      const el = h(x.earned && shareOn ? "button" : "div", { class: "badge" + (x.earned ? " earned" : " locked"), ...(x.earned && shareOn ? { type: "button", onclick: () => share(x), "aria-label": `${x.title}: share` } : {}) },
        h("span", { class: "b-emoji", "aria-hidden": "true" }, x.emoji),
        h("b", null, x.title),
        h("small", null, x.text),
        x.earned ? h("em", null, new Date(x.at).toLocaleDateString(undefined, { day: "numeric", month: "short" }), shareOn ? [" · ", icon("share")] : null) : h("em", null, icon("lock"), " Not yet"));
      return el;
    })),
  );
}

/** Celebrates achievements earned since the last visit, once each (called from Today). */
export async function celebrate(fresh) {
  if (!fresh?.length) return;
  const { modal, confetti } = await import("../ui.js");
  confetti();
  const x = fresh[0];
  const shareOn = state.config.features?.share !== false;
  const choice = await modal("Achievement unlocked!", h("div", { class: "ach-pop" }, h("span", { class: "b-emoji big" }, x.emoji), h("h3", null, x.title), h("p", { class: "muted" }, x.text), fresh.length > 1 ? h("p", { class: "small" }, `…and ${fresh.length - 1} more. See them all in Achievements.`) : null),
    [{ label: "See all", class: "ghost", value: "all" }, ...(shareOn ? [{ label: "Share it", value: "share" }] : [{ label: "Great", value: null }])]);
  if (choice === "all") go("/achievements");
  if (choice === "share") {
    const { badgeCard, sharePicture } = await import("../share-card.js");
    await sharePicture(({ photo }) => badgeCard({ emoji: x.emoji, title: x.title, text: x.text, name: state.user?.name?.split(" ")[0], photo }), { filename: `simrah-${x.id}.png`, text: `I just earned “${x.title}” on ${state.config.appName}! 🎉 ${location.origin}` });
  }
}
