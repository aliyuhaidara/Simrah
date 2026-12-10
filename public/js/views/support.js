// Help and support: ways to reach the team, quick answers from Simrah, and a form to report a problem (which
// administrators answer in Administration → Support; the reply arrives in the learner's notifications).
import { api } from "../api.js";
import { go, state } from "../main.js";
import { h, icon, toast } from "../ui.js";

const waLink = (n) => `https://wa.me/${String(n).replace(/[^\d]/g, "").replace(/^0/, "234")}`;
const when = (iso) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export async function support({ main, setTitle, query }) {
  setTitle("Help and support", state.user ? "/me" : "/");
  const d = await api.get("/api/support");
  const c = d.contact;
  const topic = h("select", { class: "input" }, d.topics.map((t) => h("option", { value: t, selected: t === query.get("topic") }, t)));
  const message = h("textarea", { class: "input", rows: 5, maxlength: 2000, placeholder: "What happened? What were you trying to do? If something showed an error, copy the words here." }, query.get("text") || "");
  const email = state.user ? null : h("input", { class: "input", type: "email", placeholder: "you@example.com", maxlength: 120 });
  const send = h("button", { class: "btn block", type: "submit" }, icon("send"), "Send to the team");
  const form = h("form", { class: "stack" },
    h("label", { class: "field" }, h("span", null, "What is it about?"), topic),
    h("label", { class: "field" }, h("span", null, "Your message"), message),
    email ? h("label", { class: "field" }, h("span", null, "Your email (so we can reply)"), email) : null,
    send);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    send.disabled = true;
    try {
      await api.post("/api/support", { topic: topic.value, message: message.value, email: email?.value, page: document.referrer ? new URL(document.referrer).pathname : "", device: navigator.userAgent }, { noOffline: true });
      toast("Sent. We'll reply in your notifications" + (state.user ? "" : " and by email"));
      go("/support", { replace: true });
    } catch (err) {
      send.disabled = false;
      toast(err.message);
    }
  });

  const way = (href, ic, title, sub, external = true) => h("a", { class: "support-way", href, ...(external ? { target: "_blank", rel: "noopener" } : { "data-link": "" }) }, h("span", { class: "sw-ico" }, icon(ic)), h("span", null, h("b", null, title), h("small", null, sub)));
  const ways = [
    c.whatsapp ? way(waLink(c.whatsapp), "whatsapp", "WhatsApp", c.whatsapp) : null,
    c.phone ? way(`tel:${c.phone.replace(/\s+/g, "")}`, "phone", "Call us", c.phone) : null,
    c.email ? way(`mailto:${c.email}`, "mail", "Email", c.email) : null,
    c.website ? way(c.website, "globe", "Website", c.website.replace(/^https?:\/\//, "").replace(/\/$/, "")) : null,
  ].filter(Boolean);

  main.className = "main";
  main.replaceChildren(
    h("div", { class: "support-head" }, h("span", { class: "sh-ico" }, icon("lifebuoy")),
      h("div", null, h("h2", { class: "page-title", style: { margin: 0 } }, "How can we help?"), h("p", { class: "muted small", style: { margin: "2px 0 0" } }, c.hours ? `We're available ${c.hours}.` : `${c.company || "The team"} reads every message.`))),
    ways.length ? h("div", { class: "support-ways" }, ways) : null,
    state.user ? h("button", { class: "card flat row-link", type: "button", style: { width: "100%", marginTop: "12px" }, onclick: async () => (await import("../companion.js")).askCompanion("I need help with the app") },
      h("span", { class: "tt-ico" }, icon("chat")), h("span", { class: "grow" }, h("b", null, `Ask ${state.config.assistantName}`), h("small", null, "Quick answers about how the app works, any time")), icon("next")) : null,
    h("h3", { class: "section-title" }, "Report a problem or send an idea"),
    h("div", { class: "card" }, form),
    d.tickets.length ? h("h3", { class: "section-title" }, "Your messages") : null,
    d.tickets.length ? h("div", { class: "card rows" }, d.tickets.map((t) => h("div", { class: "ticket" },
      h("div", { class: "row between" }, h("b", null, t.topic), h("span", { class: "pill " + (t.reply ? "good" : "") }, t.reply ? "Answered" : t.status === "closed" ? "Closed" : "Waiting")),
      h("p", { class: "small muted", style: { margin: "4px 0" } }, `${when(t.at)} · ${t.message.slice(0, 160)}${t.message.length > 160 ? "…" : ""}`),
      t.reply ? h("div", { class: "ticket-reply" }, h("small", null, `Reply · ${when(t.repliedAt)}`), h("p", null, t.reply)) : null))) : null,
  );
}

/** Administration → Support: what learners have reported, newest open first, with a reply box on each. */
export async function adminSupport({ main, setTitle }) {
  setTitle("Support", "/admin");
  const d = await api.get("/api/admin/support");
  const row = (t) => {
    const reply = h("textarea", { class: "input", rows: 3, maxlength: 2000, placeholder: "Write a reply (it goes to their notifications, and by email when email is set up)" });
    const act = async (body, btn) => {
      btn.disabled = true;
      try { await api.post(`/api/admin/support/${t.id}`, body); toast(body.reply ? "Reply sent" : body.status === "closed" ? "Closed" : "Reopened"); go("/admin/support", { replace: true }); }
      catch (e) { btn.disabled = false; toast(e.message); }
    };
    const sendBtn = h("button", { class: "btn small", type: "button" }, "Send reply and close");
    sendBtn.addEventListener("click", () => (reply.value.trim() ? act({ reply: reply.value, status: "closed" }, sendBtn) : toast("Write a reply first.")));
    const toggle = h("button", { class: "btn ghost small", type: "button" }, t.status === "open" ? "Close without reply" : "Reopen");
    toggle.addEventListener("click", () => act({ status: t.status === "open" ? "closed" : "open" }, toggle));
    return h("details", { class: "card fold ticket-admin", open: t.status === "open" && !t.reply },
      h("summary", null, h("span", { class: "grow" }, h("b", null, `${t.topic}`), h("small", null, `${t.name || t.email} · ${when(t.at)}`)), h("span", { class: "pill " + (t.status === "open" ? "accent" : "") }, t.status === "open" ? "Open" : "Closed")),
      h("div", { class: "fold-body" },
        h("p", { style: { whiteSpace: "pre-wrap" } }, t.message),
        h("p", { class: "tiny muted" }, [t.email, t.page && `Page: ${t.page}`, t.device && t.device.slice(0, 120)].filter(Boolean).join(" · ")),
        t.reply ? h("div", { class: "ticket-reply" }, h("small", null, `Your reply · ${when(t.repliedAt)}`), h("p", null, t.reply)) : null,
        h("div", { class: "stack" }, reply, h("div", { class: "row wrap", style: { gap: "8px" } }, sendBtn, toggle))));
  };
  main.className = "main wide";
  main.replaceChildren(
    h("h2", { class: "page-title" }, "Support requests"),
    h("p", { class: "lead" }, d.open ? `${d.open} waiting for a reply.` : "Nothing waiting. Well done."),
    d.tickets.length ? h("div", { class: "stack" }, d.tickets.map(row)) : h("div", { class: "card flat empty" }, icon("lifebuoy"), h("h3", null, "No requests yet"), h("p", { class: "muted" }, "When a learner uses Help and support → Report a problem, it appears here.")),
  );
}
