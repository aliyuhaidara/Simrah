// v2.81 Administration → People → Chats: the conversations people start with the Simrah team (any administrator can
// answer), reported messages to review, and the switches for Messages.
import { api } from "../api.js";
import { h, toast } from "../ui.js";

const when = (iso) => (iso ? new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");

export async function adminChats({ main, setTitle }) {
  if (!document.getElementById("apps-style")) document.head.append(h("link", { id: "apps-style", rel: "stylesheet", href: "/css/apps.css?v=2.89.0" }));
  setTitle("Chats", "/admin");
  main.className = "main";
  let d;
  const load = async () => { try { d = await api.get("/api/admin/chats"); draw(); } catch (e) { main.replaceChildren(h("p", { class: "notice" }, e.message)); } };
  const put = async (b) => { try { d.settings = (await api.put("/api/admin/chats", b)).settings; toast("Saved."); draw(); } catch (e) { toast(e.message); } };
  function draw() {
    const s = d.settings, st = d.stats;
    const sw = (k, label, hint) => h("label", { class: "switch-row" }, h("span", null, h("b", null, label), h("small", null, hint)), h("input", { type: "checkbox", checked: s[k] || null, onchange: (e) => put({ [k]: e.target.checked }) }));
    main.replaceChildren(
      h("section", { class: "card stack" }, h("h2", null, "Messages"),
        h("p", { class: "muted small" }, `${st.threads} conversations · ${st.messages} messages (${st.today} in the last day) · ${st.openReports} reports to review. People find each other only by exact email or phone number; anyone can block, report, or turn messages from people off.`),
        sw("on", "Messages on", "Off hides Messages for everyone (team conversations too)."),
        sw("people", "People can message each other", "Off keeps only conversations with the Simrah team."),
        sw("requireNotify", "Ask everyone to turn on notifications", "Each person is asked on every visit until phone notifications are on, so messages, calls and reminders reach them. Browsers need a tap to allow it, so it can be asked but not forced."),
        sw("files", "Photos and files", "People can share pictures, voice notes, videos and documents (up to 15 MB) in their conversations."),
        h("a", { class: "btn soft", href: "/messages", "data-link": "" }, "Open my messages")),
      h("section", { class: "card stack" }, h("h3", null, "Voice and video calls"),
        sw("calls", "Calls on", "People can call each other (and the Simrah team) from a conversation. Sound and picture go directly between the two devices, encrypted by the browser."),
        s.calls ? callNet(s) : null),
      h("section", { class: "card" }, h("h3", null, "Conversations with the Simrah team"),
        d.support.length ? h("ul", { class: "msg-adm" }, d.support.map((t) => h("li", null, h("a", { href: `/messages/${t.id}`, "data-link": "", class: `msg-row${t.unread ? " unread" : ""}` }, h("span", { class: "msg-av" }, (t.other.name || "?")[0]), h("span", { class: "grow" }, h("b", null, t.other.name), h("small", null, t.last)), h("span", { class: "msg-meta" }, h("small", null, when(t.at)), t.unread ? h("i", { class: "msg-badge" }, String(t.unread)) : null)))))
          : h("p", { class: "muted" }, "No one has written to the team yet.")),
      h("section", { class: "card" }, h("h3", null, "Reported messages"),
        d.reports.length ? h("ul", { class: "stack", style: { listStyle: "none", padding: 0 } }, d.reports.map((r) => h("li", { class: "card soft" },
          h("p", null, h("b", null, r.from), ": ", r.body), h("small", { class: "muted" }, `Reported by ${r.by} · ${when(r.at)}${r.reason ? ` · “${r.reason}”` : ""}`),
          h("div", { class: "row", style: { marginTop: "8px", gap: "8px" } },
            h("button", { class: "btn small", type: "button", onclick: async () => { await api.post(`/api/admin/chats/reports/${r.id}`, { action: "delete" }); toast("Message removed."); load(); } }, "Remove message"),
            h("button", { class: "btn small ghost", type: "button", onclick: async () => { await api.post(`/api/admin/chats/reports/${r.id}`, { action: "dismiss" }); load(); } }, "Dismiss"),
            h("a", { class: "btn small ghost", href: `/admin/learners?q=${encodeURIComponent(r.from)}`, "data-link": "" }, "Find the person")))))
          : h("p", { class: "muted" }, "Nothing reported.")));
  }
  function callNet(s) {
    const f = (k, label, ph, type = "text") => h("label", { class: "stack", style: { gap: "4px" } }, h("small", null, label), h("input", { class: "input", name: k, type, value: s[k] || "", placeholder: ph, autocomplete: "off" }));
    const form = h("form", { class: "stack", onsubmit: (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(form)); put(v); } },
      h("p", { class: "muted small" }, s.turn ? "A relay (TURN) server is set: calls connect on almost any network." : "Most calls connect directly. Some mobile networks and office Wi-Fi block that; a relay (TURN) server fixes it. Leave TURN empty until people report calls that don't connect."),
      f("stun", "STUN server", "stun:stun.l.google.com:19302"),
      f("turn", "TURN server (optional)", "turn:turn.example.com:3478"),
      h("div", { class: "row", style: { gap: "8px" } }, f("turnUser", "TURN username", ""), f("turnPass", "TURN password", "", "password")),
      h("button", { class: "btn soft", type: "submit" }, "Save call servers"));
    return form;
  }
  await load();
}
