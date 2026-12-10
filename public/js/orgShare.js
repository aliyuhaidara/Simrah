// Sharing that works inside the installed app: the phone's share sheet, WhatsApp, and a copy that still works when
// the clipboard API is blocked (the link is also shown in full, so it can always be selected by hand).
import { h, icon, toast } from "./ui.js";

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall back below */ }
  try {
    const box = h("textarea", { readonly: true, style: { position: "fixed", left: "-9999px", top: "0", opacity: "0" } }, text);
    document.body.append(box); box.select(); box.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy"); box.remove(); return ok;
  } catch { return false; }
}

export async function shareLink(title, url, text = "") {
  const message = text ? `${text} ${url}` : url;
  try {
    const { shareTextHub } = await import("./shareHub.js");
    return await shareTextHub(title, text || title, url);
  } catch (e) { console.warn("[share] hub", e); }
  if (navigator.share) {
    try { await navigator.share({ title, text: text || title, url }); return; } catch (e) { if (e?.name === "AbortError") return; }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener");
}

/** One link as a card: what it is, the full address, and the four things people do with it. */
export function linkCard({ icon: ic = "share", title, note, url, shareText = "", open = true }) {
  const field = h("input", { class: "input og-url", type: "text", readonly: true, value: url, "aria-label": `${title} address`, onfocus: (e) => e.currentTarget.select(), onclick: (e) => e.currentTarget.select() });
  return h("article", { class: "oa-link" },
    h("div", { class: "oa-link-head" }, h("span", { class: "og-ico" }, icon(ic)), h("div", null, h("b", null, title), h("small", null, note))),
    field,
    h("div", { class: "oa-link-acts" },
      h("button", { class: "btn", type: "button", onclick: async () => { toast((await copyText(url)) ? "Link copied." : "Press and hold the link above to copy it."); } }, icon("copy"), "Copy"),
      h("button", { class: "btn soft", type: "button", onclick: () => shareLink(title, url, shareText) }, icon("share"), "Share"),
      open ? h("a", { class: "btn ghost", href: url.replace(location.origin, ""), "data-link": "" }, icon("eye"), "Open") : null));
}
