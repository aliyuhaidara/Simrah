// v2.81 Messages: conversations with people on Simrah and with the Simrah team. A list, and one open conversation
// (side by side on a wide screen, one at a time on a phone). The open conversation refreshes every few seconds.
// v2.82 on a phone the open conversation fills the screen (over the app's bars, with the message box above the
// keyboard); pictures, voice notes, videos and documents can be shared; administrators can message anyone on Simrah.
import { api } from "../api.js";
import { state, go } from "../main.js";
import { h, icon, toast, sheet, confirmDialog } from "../ui.js";

const when = (iso) => { const d = new Date(iso), t = new Date(); return d.toDateString() === t.toDateString() ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : d.toLocaleDateString([], { day: "numeric", month: "short" }); };
const kb = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const phone = () => matchMedia("(max-width: 760px)").matches;
/** A big photo is made smaller on the phone first (long side 1600px, JPEG), so it sends quickly on mobile data. */
async function shrink(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 700 * 1024) return file;
  try {
    const bmp = await createImageBitmap(file); const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.82));
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch { return file; }
}
const initials = (n) => String(n || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

export async function messages({ main, setTitle, params = {}, onCleanup }) {
  if (!document.getElementById("apps-style")) document.head.append(h("link", { id: "apps-style", rel: "stylesheet", href: "/css/apps.css?v=2.82.0" }));
  setTitle("Messages", "/me");
  main.className = "main msg";
  let list = null, open = params.id || "", conv = null, timer = null, listTimer = null;
  const admin = state.user?.role === "admin";
  let unfit = () => {};
  const stop = () => { clearTimeout(timer); clearTimeout(listTimer); unfit(); document.documentElement.classList.remove("msg-full"); };
  onCleanup?.(stop);

  const loadList = async () => { try { list = await api.get("/api/messages"); } catch (e) { main.replaceChildren(h("div", { class: "card" }, h("p", null, e.message))); return false; } return true; };
  const avatar = (o) => h("span", { class: `msg-av${o.team ? " team" : ""}` }, o.team ? h("img", { src: "/brand/portrait-circle-160.png?v=6", alt: "" }) : initials(o.name));

  const startWith = async (body, close) => { try { const t = await api.post("/api/messages/start", body); close(); go(`/messages/${t.id}`); } catch (e) { toast(e.message); } };
  const newChat = () => sheet("New message", (close) => {
    const to = h("input", { class: "input", type: "text", inputmode: "email", enterkeyhint: "go", placeholder: "Their email or phone number", autocomplete: "off", "aria-label": "Their email or phone number" });
    // the button sits beside the box, so the phone's keyboard never hides it; Enter (Go) works too
    const byContact = h("form", { class: "msg-to", onsubmit: (e) => { e.preventDefault(); if (to.value.trim()) startWith({ to: to.value.trim() }, close); } }, to, h("button", { class: "btn", type: "submit", "aria-label": "Start chat" }, icon("send")));
    if (!admin) return h("div", { class: "stack" },
      h("button", { class: "btn soft msg-teambtn", type: "button", onclick: () => startWith({ team: true }, close) }, h("img", { src: "/brand/portrait-circle-160.png?v=6", alt: "" }), "Message the Simrah team"),
      list?.people ? h("p", { class: "small muted" }, "Or chat with someone on Simrah. For privacy, type their exact email or phone number.") : null,
      list?.people ? byContact : null);
    // administrators: everyone on Simrah, with a search
    const q = h("input", { class: "input", type: "search", enterkeyhint: "search", placeholder: "Search people by name, email or phone", autocomplete: "off", "aria-label": "Search people" });
    const out = h("ul", { class: "msg-people" }, h("li", { class: "muted small" }, "Loading…"));
    const more = h("button", { class: "btn soft small", type: "button", hidden: true }, "Show more");
    let page = 0, tmr = null;
    const row = (p) => h("li", null, h("button", { type: "button", class: "msg-row", onclick: () => (p.thread ? (close(), go(`/messages/${p.thread}`)) : startWith({ userId: p.id }, close)) },
      h("span", { class: "msg-av" }, initials(p.name)), h("span", { class: "grow" }, h("b", null, p.name, p.admin ? h("small", { class: "msg-tag" }, "admin") : null), h("small", null, p.email)), icon(p.thread ? "chat" : "send")));
    const load = async (reset) => {
      if (reset) page = 0;
      try {
        const r = await api.get(`/api/messages/people?q=${encodeURIComponent(q.value.trim())}&page=${page}`, { quiet: true });
        if (reset) out.replaceChildren(h("li", { class: "muted small" }, `${r.total} ${r.total === 1 ? "person" : "people"} on Simrah`));
        out.append(...r.people.map(row)); more.hidden = !r.more;
      } catch (e) { out.replaceChildren(h("li", { class: "muted small" }, e.message)); }
    };
    q.addEventListener("input", () => { clearTimeout(tmr); tmr = setTimeout(() => load(true), 250); });
    more.addEventListener("click", () => { page += 1; load(false); });
    load(true);
    return h("div", { class: "stack" }, q, out, more,
      h("a", { href: "/admin/chats", "data-link": "", class: "small", onclick: () => close() }, "Conversations people started with the Simrah team are listed here, and in Administration → People → Chats."));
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
    const picker = h("input", { type: "file", hidden: true, accept: "image/*,audio/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv" });
    picker.addEventListener("change", async () => {
      const f0 = picker.files?.[0]; picker.value = ""; if (!f0) return;
      const f = await shrink(f0);
      if (f.size > (list?.maxMb || 15) * 1048576) return toast(`Files can be up to ${list?.maxMb || 15} MB. This one is ${kb(f.size)}.`);
      const caption = ta.value.trim(); ta.value = "";
      const ph = h("div", { class: "msg-b me sending" }, h("p", null, `Sending ${f.name} (${kb(f.size)})…`)); box.append(ph); box.scrollTop = box.scrollHeight;
      try {
        const r = await api.put(`/api/messages/${t.id}/file?name=${encodeURIComponent(f.name)}${caption ? `&text=${encodeURIComponent(caption)}` : ""}`, f, { quiet: true, headers: { "content-type": f.type || "application/octet-stream" } });
        conv.messages.push(r.message); ph.replaceWith(bubble(r.message)); box.scrollTop = box.scrollHeight;
      } catch (e) { ph.remove(); ta.value = caption; toast(e.message); }
    });
    const attach = list?.files === false ? null : h("button", { class: "icon-btn msg-attach", type: "button", "aria-label": "Share a photo or file", title: "Photo, voice note, video or document", disabled: t.blocked || null, onclick: () => picker.click() }, icon("attach"));
    const out = h("section", { class: "msg-conv" }, head, box, h("form", { class: "msg-send", onsubmit: (e) => { e.preventDefault(); send(); } }, picker, attach, ta, h("button", { class: "btn", type: "submit", "aria-label": "Send", disabled: t.blocked || null }, icon("send"))));
    requestAnimationFrame(() => { box.scrollTop = box.scrollHeight; });
    // on a phone the conversation fills the screen and follows the keyboard, so the message box always stays in view
    unfit();
    document.documentElement.classList.toggle("msg-full", phone());
    const vv = window.visualViewport;
    if (vv && phone()) {
      const fit = () => { out.style.height = `${vv.height}px`; out.style.top = `${vv.offsetTop}px`; box.scrollTop = box.scrollHeight; };
      vv.addEventListener("resize", fit); vv.addEventListener("scroll", fit); requestAnimationFrame(fit);
      unfit = () => { vv.removeEventListener("resize", fit); vv.removeEventListener("scroll", fit); };
    }
    return out;
  }
  function fileEl(f) {
    if (f.kind === "image") return h("a", { class: "msg-img", href: f.url, target: "_blank", rel: "noopener" }, h("img", { src: f.url, alt: f.name, loading: "lazy", onload: (e) => { const b = e.target.closest(".msg-box"); if (b && b.scrollHeight - b.scrollTop - b.clientHeight < 400) b.scrollTop = b.scrollHeight; } }));
    if (f.kind === "audio") return h("audio", { class: "msg-media", controls: true, preload: "metadata", src: f.url });
    if (f.kind === "video") return h("video", { class: "msg-media", controls: true, preload: "metadata", playsinline: true, src: f.url });
    return h("a", { class: "msg-file", href: f.url, target: "_blank", rel: "noopener", download: f.type === "application/pdf" ? null : f.name }, icon("file"), h("span", { class: "grow" }, h("b", null, f.name), h("small", null, kb(f.size))), icon("download"));
  }
  function bubble(m) {
    const acts = m.deleted ? null : h("span", { class: "msg-acts" },
      m.mine || admin ? h("button", { type: "button", title: "Delete", "aria-label": "Delete", onclick: async (e) => { if (!(await confirmDialog("Delete this message?", "It is removed for everyone.", "Delete"))) return; try { await api.del(`/api/messages/m/${m.id}`); m.deleted = true; e.target.closest(".msg-b").replaceWith(bubble(m)); } catch (err) { toast(err.message); } } }, icon("trash")) : null,
      !m.mine ? h("button", { type: "button", title: "Report", "aria-label": "Report", onclick: async () => { const reason = prompt("What's wrong with this message? (optional)"); if (reason === null) return; try { await api.post(`/api/messages/m/${m.id}/report`, { reason }); toast("Reported to the Simrah team. Thank you."); } catch (err) { toast(err.message); } } }, icon("flag")) : null);
    return h("div", { class: `msg-b ${m.mine ? "me" : "them"}${m.deleted ? " gone" : ""}` }, !m.mine && m.team ? h("small", { class: "msg-from" }, "Simrah team") : null,
      m.file ? fileEl(m.file) : null, m.deleted || m.body || !m.file ? h("p", null, m.deleted ? "Message deleted" : m.body) : null, h("small", { class: "msg-at" }, when(m.at)), acts);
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
