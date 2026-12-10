// The inbox (the bell): study nudges, weekly recaps, payment news and messages from the administrator.
// And Achievements: badges for streaks, lessons and practice, each one shareable as a picture.
import { api } from "../api.js";
import { go, refreshUnread, state } from "../main.js";
import { h, icon, companionFace, ring, toast } from "../ui.js";

const KIND_ICON = { nudge: "sparkle", recap: "chart", billing: "card", broadcast: "mail", message: "chat", quota: "target", badge: "award" };
const ago = (iso) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  const d = Math.round(m / 1440);
  return d === 1 ? "yesterday" : d < 7 ? `${d} days ago` : new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
};

export async function inbox({ main, setTitle }) {
  setTitle("Notifications", "/");
  const d = await api.get("/api/notifications");
  const today = new Date().toDateString();
  const groups = [["Today", d.items.filter((n) => new Date(n.createdAt).toDateString() === today)], ["Earlier", d.items.filter((n) => new Date(n.createdAt).toDateString() !== today)]].filter(([, l]) => l.length);
  // v1.16: a PDF sent with a message (a flyer) opens in a new tab instead of inside the app.
  const file = (url) => String(url || "").startsWith("/api/files/");
  const item = (n) => h("a", { class: "inbox-item" + (n.read ? "" : " unread") + ` k-${n.kind}`, href: n.url || "/", ...(file(n.url) ? { target: "_blank", rel: "noopener" } : { "data-link": "" }) },
    h("span", { class: "ib-ico" }, n.kind === "nudge" ? companionFace(40) : icon(KIND_ICON[n.kind] || "bell")),
    h("span", { class: "ib-body" }, h("b", null, n.title), n.body ? h("span", null, n.body) : null, n.image ? h("img", { class: "ib-pic", src: n.image, alt: "", loading: "lazy" }) : null, h("small", null, ago(n.createdAt))),
    n.read ? null : h("i", { class: "ib-dot", "aria-label": "New" }));
  main.className = "main";
  main.replaceChildren(
    h("div", { class: "row between", style: { alignItems: "flex-end" } }, h("h2", { class: "page-title", style: { marginBottom: 0 } }, "Notifications"), d.items.length ? h("a", { class: "btn ghost small", href: "/timetable", "data-link": "" }, icon("sliders"), "Settings") : null),
    d.items.length
      ? h("div", null, groups.map(([label, list]) => [h("h3", { class: "section-title" }, label), h("div", { class: "card rows inbox" }, list.map(item))]))
      : h("div", { class: "card flat empty" }, companionFace(64), h("h3", null, "Nothing here yet"), h("p", { class: "muted" }, `${state.config.assistantName} will cheer you on here — your streak, your next lesson, and a recap of your week.`), h("a", { class: "btn soft", href: "/timetable", "data-link": "" }, icon("bell"), "Notification settings")),
  );
  if (d.unread) {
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
