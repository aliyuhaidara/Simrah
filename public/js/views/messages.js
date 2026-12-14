// v2.81 Messages: conversations with people on Simrah and with the Simrah team. A list, and one open conversation
// (side by side on a wide screen, one at a time on a phone). The open conversation refreshes every few seconds.
import { api } from "../api.js";
import { state, go } from "../main.js";
import { h, icon, toast, sheet, confirmDialog } from "../ui.js";

const when = (iso) => { const d = new Date(iso), t = new Date(); return d.toDateString() === t.toDateString() ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : d.toLocaleDateString([], { day: "numeric", month: "short" }); };
const initials = (n) => String(n || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

export async function messages({ main, setTitle, params = {}, onCleanup }) {
  if (!document.getElementById("apps-style")) document.head.append(h("link", { id: "apps-style", rel: "stylesheet", href: "/css/apps.css?v=2.81.0" }));
  setTitle("Messages", "/me");
  main.className = "main msg";
  let list = null, open = params.id || "", conv = null, timer = null, listTimer = null;
  const admin = state.user?.role === "admin";
  const stop = () => { clearTimeout(timer); clearTimeout(listTimer); };
  onCleanup?.(stop);

  const loadList = async () => { try { list = await api.get("/api/messages"); } catch (e) { main.replaceChildren(h("div", { class: "card" }, h("p", null, e.message))); return false; } return true; };
  const avatar = (o) => h("span", { class: `msg-av${o.team ? " team" : ""}` }, o.team ? h("img", { src: "/brand/portrait-circle-160.png?v=6", alt: "" }) : initials(o.name));

  const newChat = () => sheet("New message", (close) => {
    const to = h("input", { class: "input", placeholder: "Their email or phone number", autocomplete: "off" });
    return h("div", { class: "stack" },
      h("button", { class: "btn soft", type: "button", onclick: async () => { try { const t = await api.post("/api/messages/start", { team: true }); close(); go(`/messages/${t.id}`); } catch (e) { toast(e.message); } } }, h("img", { src: "/brand/portrait-circle-160.png?v=6", alt: "", style: { width: "22px", height: "22px", borderRadius: "50%" } }), admin ? "Team conversations are in Administration → People → Chats" : "Message the Simrah team"),
      list?.people || admin ? h("p", { class: "small muted" }, "Or start a chat with someone on Simrah. For privacy, type their exact email or phone number.") : null,
      list?.people || admin ? to : null,
      list?.people || admin ? h("button", { class: "btn", type: "button", onclick: async () => { if (!to.value.trim()) return; try { const t = await api.post("/api/messages/start", { to: to.value.trim() }); close(); go(`/messages/${t.id}`); } catch (e) { toast(e.message); } } }, icon("chat"), "Start chat") : null);
  });

  function listEl() {
    const threads = list?.threads || [];
    return h("aside", { class: "msg-list" },
      h("div", { class: "msg-list-h" }, h("h2", null, "Messages"), h("button", { class: "btn small", type: "button", onclick: newChat }, icon("plus"), "New")),
      threads.length ? h("ul", null, threads.map((t) => h("li", null, h("a", { href: `/messages/${t.id}`, "data-link": "", class: `msg-row${t.id === open ? " on" : ""}${t.unread ? " unread" : ""}` }, avatar(t.other),
        h("span", { class: "grow" }, h("b", null, t.person ? `${t.person.name} → Simrah team` : t.other.name), h("small", null, t.last || "No messages yet")),
        h("span", { class: "msg-meta" }, h("small", null, t.at ? when(t.at) : ""), t.unread ? h("i", { class: "msg-badge" }, String(t.unread)) : null)))))
        : h("div", { class: "msg-empty" }, h("p", { class: "muted" }, "No conversations yet."), h("button", { class: "btn soft", type: "button", onclick: async () => { try { const t = await api.post("/api/messages/start", { team: true }); go(`/messages/${t.id}`); } catch (e) { toast(e.message); } } }, "Message the Simrah team")),
      h("label", { class: "switch-row msg-pref" }, h("span", null, h("b", null, "Let people message me"), h("small", null, "The Simrah team can always reach you.")), h("input", { type: "checkbox", checked: list?.prefs?.open !== false || null, onchange: async (e) => { try { list.prefs = await api.put("/api/messages/prefs", { open: e.target.checked }); toast("Saved"); } catch (err) { toast(err.message); } } })));
  }

  function convEl() {
    if (!open) return h("section", { class: "msg-conv msg-none" }, h("p", { class: "muted" }, "Choose a conversation, or start a new one."));
    if (!conv) return h("section", { class: "msg-conv" }, h("p", { class: "muted" }, "Loading…"));
    const t = conv.thread, other = t.other;
    const box = h("div", { class: "msg-box", role: "log", "aria-live": "polite" }, conv.messages.map(bubble));
    const ta = h("textarea", { class: "input", rows: 1, maxlength: 2000, placeholder: t.blocked ? "You blocked this person" : "Write a message…", disabled: t.blocked || null, "aria-label": "Message" });
    ta.addEventListener("input", () => { ta.style.height = "auto"; ta.style.height = `${Math.min(140, ta.scrollHeight)}px`; });
    const send = async () => {
      const body = ta.value.trim(); if (!body) return;
      ta.value = ""; ta.style.height = "auto";
      try { const r = await api.post(`/api/messages/${t.id}`, { body }); conv.messages.push(r.message); box.append(bubble(r.message)); box.scrollTop = box.scrollHeight; }
      catch (e) { ta.value = body; toast(e.message); }
    };
    ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !matchMedia("(pointer: coarse)").matches) { e.preventDefault(); send(); } });
    const menu = other.team ? null : h("button", { class: "icon-btn", type: "button", "aria-label": "More", onclick: async () => {
      const yes = await confirmDialog(t.blocked ? `Unblock ${other.name}?` : `Block ${other.name}?`, t.blocked ? "They will be able to message you again." : "They won't be able to message you, and you won't see new messages from them.", t.blocked ? "Unblock" : "Block");
      if (!yes) return; try { await api.post("/api/messages/block", { userId: other.id, blocked: !t.blocked }); await openConv(t.id); } catch (e) { toast(e.message); }
    } }, icon("more"));
    const head = h("header", { class: "msg-head" }, h("a", { href: "/messages", "data-link": "", class: "icon-btn msg-back", "aria-label": "All conversations" }, icon("back")), avatar(other),
      h("span", { class: "grow" }, h("b", null, t.person ? `${t.person.name}` : other.name), h("small", null, other.team ? "Usually replies within a day" : t.person ? "Writing to the Simrah team" : "On Simrah")), menu);
    const out = h("section", { class: "msg-conv" }, head, box, h("form", { class: "msg-send", onsubmit: (e) => { e.preventDefault(); send(); } }, ta, h("button", { class: "btn", type: "submit", "aria-label": "Send", disabled: t.blocked || null }, icon("send"))));
    requestAnimationFrame(() => { box.scrollTop = box.scrollHeight; });
    return out;
  }
  function bubble(m) {
    const acts = m.deleted ? null : h("span", { class: "msg-acts" },
      m.mine || admin ? h("button", { type: "button", title: "Delete", "aria-label": "Delete", onclick: async (e) => { if (!(await confirmDialog("Delete this message?", "It is removed for everyone.", "Delete"))) return; try { await api.del(`/api/messages/m/${m.id}`); m.deleted = true; e.target.closest(".msg-b").replaceWith(bubble(m)); } catch (err) { toast(err.message); } } }, icon("trash")) : null,
      !m.mine ? h("button", { type: "button", title: "Report", "aria-label": "Report", onclick: async () => { const reason = prompt("What's wrong with this message? (optional)"); if (reason === null) return; try { await api.post(`/api/messages/m/${m.id}/report`, { reason }); toast("Reported to the Simrah team. Thank you."); } catch (err) { toast(err.message); } } }, icon("flag")) : null);
    return h("div", { class: `msg-b ${m.mine ? "me" : "them"}${m.deleted ? " gone" : ""}` }, !m.mine && m.team ? h("small", { class: "msg-from" }, "Simrah team") : null,
      h("p", null, m.deleted ? "Message deleted" : m.body), h("small", { class: "msg-at" }, when(m.at)), acts);
  }

  const draw = () => main.replaceChildren(h("div", { class: `msg-wrap${open ? " has-open" : ""}` }, listEl(), convEl()));
  async function openConv(id) {
    open = id;
    try { conv = await api.get(`/api/messages/${encodeURIComponent(id)}`); } catch (e) { toast(e.message); open = ""; conv = null; }
    await loadList(); draw(); poll();
  }
  function poll() {
    clearTimeout(timer);
    if (!open || !conv) return;
    timer = setTimeout(async () => {
      if (!document.body.contains(main) || document.hidden) return poll();
      const last = conv.messages[conv.messages.length - 1]?.at || "";
      try {
        const r = await api.get(`/api/messages/${encodeURIComponent(open)}?after=${encodeURIComponent(last)}`, { quiet: true });
        const fresh = r.messages.filter((m) => !conv.messages.some((x) => x.id === m.id));
        if (fresh.length) { conv.messages.push(...fresh); const box = main.querySelector(".msg-box"); if (box) { fresh.forEach((m) => box.append(bubble(m))); box.scrollTop = box.scrollHeight; } }
      } catch { /* try again next time */ }
      poll();
    }, 4000);
  }
  const listPoll = () => { listTimer = setTimeout(async () => { if (document.body.contains(main) && !document.hidden && await loadList()) { const old = main.querySelector(".msg-list"); if (old) old.replaceWith(listEl()); } listPoll(); }, 20000); };

  if (!(await loadList())) return;
  if (list.on === false) { main.replaceChildren(h("div", { class: "card" }, h("h2", null, "Messages"), h("p", { class: "muted" }, "Messages aren't available right now."))); return; }
  if (open) await openConv(open); else draw();
  listPoll();
}
