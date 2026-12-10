// Sharing that brings friends in: quiz challenges, invitation links and WhatsApp-ready text.
import { api } from "../api.js";
import { state } from "../main.js";
import { h, icon, sheet, toast } from "../ui.js";

/** v2.21 the share hub (the phone's share sheet, WhatsApp, Telegram, X, email, SMS, copy), with the old sheet as a fallback. */
export async function shareText(text, url, title = "Share") {
  try {
    const { shareTextHub } = await import("../shareHub.js");
    return await shareTextHub(title, text, url);
  } catch (e) { console.warn("[share] hub", e); }
  const full = url && !text.includes(url) ? `${text} ${url}` : text;
  await sheet(title, (close) => h("div", null,
    h("p", { class: "small muted" }, full),
    h("div", { class: "row wrap", style: { gap: "8px", marginTop: "12px" } },
      h("a", { class: "btn", href: `https://wa.me/?text=${encodeURIComponent(full)}`, target: "_blank", rel: "noopener", onclick: () => close(true) }, icon("whatsapp"), "WhatsApp"),
      h("button", { class: "btn soft", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(full); toast("Copied"); } catch { toast("Couldn't copy. Select the text and copy it."); } close(true); } }, icon("copy"), "Copy"))));
}

/** Makes (or reuses) a 5-question challenge on a lesson, then opens it so the learner sets their score first. */
export async function challengeFriend(topicId) {
  try {
    const r = await api.post(`/api/topics/${topicId}/challenge`, {});
    location.assign(`/c/${r.id}`);
  } catch (e) { toast(e.message); }
}

/** "Invite friends" card: the learner's link, what they both get, and how many have joined. */
export function inviteCard({ compact = false } = {}) {
  if (state.config?.features?.invites === false) return null;
  const card = h("div", { class: "card invite-card" + (compact ? " compact" : "") }, h("div", { class: "typing" }, h("span"), h("span"), h("span")));
  api.get("/api/referral").then((r) => {
    card.replaceChildren(
      h("div", { class: "invite-icon" }, icon("heart")),
      h("div", { class: "grow" },
        h("b", null, "Invite friends, both get a bonus"),
        h("p", { class: "small muted", style: { margin: "4px 0 0" } }, "When a friend joins with your link and finishes a lesson, you each get an extra course upload.",
          r.joined ? ` ${r.joined} joined so far${r.studying ? `, ${r.studying} already studying` : ""}.` : "")),
      h("button", { class: "btn small", type: "button", onclick: () => shareText(r.message, r.link, "Invite friends") }, icon("share"), "Invite"));
  }).catch(() => card.remove());
  return card;
}
