// v2.81 Messages: conversations with people on Simrah and with the Simrah team. A list, and one open conversation
// (side by side on a wide screen, one at a time on a phone). The open conversation refreshes every few seconds.
// v2.82 on a phone the open conversation fills the screen (over the app's bars, with the message box above the
// keyboard); pictures, voice notes, videos and documents can be shared; administrators can message anyone on Simrah.
// v2.84 Simrah stickers (her portrait with an expression) from the smiley button.
// v2.83 one conversation per person; "Delete conversation"; share documents made in Simrah Docs; send money from the wallet.
import { api } from "../api.js";
import { state, go } from "../main.js";
import { h, icon, toast, sheet, confirmDialog } from "../ui.js";
import { STICKERS, stickerUrl } from "../stickers.js";
import { enablePush } from "../push.js";
import { callsOn, callsReady, startCall, callFromLink } from "../calls.js";
import { appsSheet, inviteCard } from "../chatApps.js"; // v2.90.4 Simchat apps (a new file)

const when = (iso) => { const d = new Date(iso), t = new Date(); return d.toDateString() === t.toDateString() ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : d.toLocaleDateString([], { day: "numeric", month: "short" }); };
const kb = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const phone = () => matchMedia("(max-width: 760px)").matches;
/** A big photo is made smaller on the phone first (long side 1600px, JPEG), so it sends quickly on mobile data. */
async function shrink(file) {
  // v2.87 phone formats a browser can show but the server doesn't store (HEIC/HEIF, AVIF, BMP, or an unnamed type) become JPEG.
  const odd = /^image\/(heic|heif|avif|bmp|x-ms-bmp|tiff)$/.test(file.type) || (!file.type && /\.(heic|heif|avif|bmp|tiff?)$/i.test(file.name));
  if (!odd && (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 700 * 1024)) return file;
  try {
    const bmp = await createImageBitmap(file); const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.82));
    return blob && (odd || blob.size < file.size) ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch { if (odd) throw new Error("This photo format can't be read on this browser. Take the picture as JPEG, or send it as a screenshot."); return file; }
}
/** v2.87 A photo opens inside Simrah (not in a bare browser tab you can't leave): tap anywhere, press Esc or the X to close. */
function lightbox(f) {
  document.querySelector(".msg-lb")?.remove();
  const close = () => { lb.remove(); document.removeEventListener("keydown", key); };
  const key = (e) => { if (e.key === "Escape") close(); };
  const lb = h("div", { class: "msg-lb", role: "dialog", "aria-label": f.name, onclick: (e) => { if (e.target === lb || e.target.tagName === "IMG") close(); } },
    h("div", { class: "msg-lb-bar" }, h("b", { class: "grow" }, f.name), h("a", { class: "icon-btn", href: f.url, download: f.name, "aria-label": "Download" }, icon("download")), h("button", { class: "icon-btn", type: "button", "aria-label": "Close", onclick: close }, icon("x"))),
    h("img", { src: f.url, alt: f.name }));
  document.addEventListener("keydown", key); document.body.append(lb);
}
const dayLabel = (iso) => {
  const d = new Date(iso), t = new Date(), y = new Date(Date.now() - 864e5);
  if (d.toDateString() === t.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { weekday: t - d < 6 * 864e5 ? "long" : undefined, day: "numeric", month: "short", year: d.getFullYear() !== t.getFullYear() ? "numeric" : undefined });
};
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const tailOf = (v) => String(v || "").replace(/\D/g, "").slice(-9);
const pickerOk = () => "contacts" in navigator && "ContactsManager" in window;
const initials = (n) => String(n || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

/** v2.90.4 Reading a conversation removes its notification from the phone's notification shade (and the bell count follows). */
async function clearShade(id) {
  try {
    const reg = await navigator.serviceWorker?.getRegistration(); if (!reg?.getNotifications) return;
    for (const n of await reg.getNotifications({ tag: `message-${String(id).slice(3, 11)}` })) n.close();
    window.dispatchEvent(new CustomEvent("simrah-bell"));
  } catch { /* no notifications here */ }
}

export async function messages({ main, setTitle, params = {}, onCleanup }) {
  if (!document.getElementById("apps-style")) document.head.append(h("link", { id: "apps-style", rel: "stylesheet", href: "/css/apps.css?v=2.89.0" }));
  setTitle("Simchat", "/me");
  if (state.config?.features?.gist === false && state.user?.role !== "admin") { main.replaceChildren(h("div", { class: "card" }, h("h2", null, "Simchat"), h("p", { class: "muted" }, "This isn't available on your account right now."))); return; } // v2.88 switched off for this person
  main.className = "main msg";
  let list = null, open = params.id || "", conv = null, timer = null, listTimer = null;
  let tab = "chats", q = "", calls = null, invite = null, unmatched = [];
  const mineKey = `simchat.contacts.${state.user?.id || ""}`;
  let synced = (() => { try { return JSON.parse(localStorage.getItem(mineKey) || "null"); } catch { return null; } })();
  // v2.89.4 the contact book stays on this phone (names and numbers, never uploaded as a list), so people who join
  // Simrah later move up on their own and everyone else stays below with an invite button.
  const bookKey = `${mineKey}.book`;
  let book = (() => { try { return JSON.parse(localStorage.getItem(bookKey) || "[]"); } catch { return []; } })(), showAll = false, rematching = false;
  unmatched = book.filter((e) => { const k = tailOf(e.tel); return k && !(synced?.matches || []).some((m) => tailOf(m.key) === k); });
  const appendMsg = (box, m) => { const day = new Date(m.at).toDateString(); if (box.dataset.day !== day) { box.dataset.day = day; box.append(h("div", { class: "msg-day" }, h("span", null, dayLabel(m.at)))); } box.append(bubble(m)); };
  const admin = state.user?.role === "admin";
  let unfit = () => {};
  const stop = () => { clearTimeout(timer); clearTimeout(listTimer); unfit(); document.documentElement.classList.remove("msg-full"); };
  onCleanup?.(stop);

  const loadList = async () => { try { list = await api.get("/api/messages"); } catch (e) { main.replaceChildren(h("div", { class: "card" }, h("p", null, e.message))); return false; } return true; };
  const avatar = (o) => h("span", { class: `msg-av${o.team ? " team" : ""}${o.avatar ? " has-pic" : ""}` }, o.team ? h("img", { src: "/brand/portrait-circle-160.png?v=6", alt: "" }) : o.avatar ? h("img", { src: o.avatar, alt: "", loading: "lazy", onerror: (e) => { const sp = e.target.parentElement; sp.classList.remove("has-pic"); sp.textContent = initials(o.name); } }) : initials(o.name));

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
      avatar(p), h("span", { class: "grow" }, h("b", null, p.name, p.admin ? h("small", { class: "msg-tag" }, "admin") : null), h("small", null, p.email)), icon(p.thread ? "chat" : "send")));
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

  // v2.84 phone notifications are off until a person turns them on: say so here, with one button
  function pushAsk() {
    const p = list?.push;
    if (!p || p.on || !p.key || localStorage.getItem("msgPushNo") === "1") return null;
    const box = h("div", { class: "msg-pushask", role: "region", "aria-label": "Message notifications" }, icon("bell"),
      h("span", { class: "grow" }, h("b", null, "Get notified of new messages"), h("small", null, "A notification on this phone, even when the app is closed.")),
      h("button", { class: "btn small", type: "button", onclick: async (e) => {
        const b = e.currentTarget; b.disabled = true;
        try { await enablePush(p.key); list.push.on = true; box.remove(); toast("Message notifications are on"); } catch (err) { b.disabled = false; toast(err.message); }
      } }, "Turn on"),
      h("button", { class: "icon-btn", type: "button", "aria-label": "Not now", onclick: () => { localStorage.setItem("msgPushNo", "1"); box.remove(); } }, icon("x")));
    return box;
  }
  /* ---- Simchat v2.89: a WhatsApp-style list (Chats, Calls, Contacts), search, a round "new chat" button ---- */
  const redrawList = () => { const old = main.querySelector(".msg-list"); if (old) old.replaceWith(listEl()); };
  const inviteInfo = async () => (invite ||= await api.get("/api/contacts/invite"));
  async function inviteSheet(entry) {
    let r; try { r = await inviteInfo(); } catch (e) { return toast(e.message); }
    const num = entry?.tel ? String(entry.tel).replace(/[^\d+]/g, "") : "";
    const text = encodeURIComponent(r.message);
    if (!entry && navigator.share) { try { await navigator.share({ title: "Join me on Simchat", text: r.message, url: r.link }); return; } catch (e) { if (e?.name === "AbortError") return; } }
    sheet(entry ? `Invite ${entry.name}` : "Invite friends", (close) => h("div", { class: "stack msg-invite" },
      h("p", { class: "muted small" }, "They get a sign-up link with your invitation in it. When they join, you can chat and call each other."),
      h("a", { class: "btn", href: `https://wa.me/${num.replace(/^\+/, "")}?text=${text}`, target: "_blank", rel: "noopener", onclick: close }, icon("chat"), "Send on WhatsApp"),
      h("a", { class: "btn soft", href: `sms:${num}?&body=${text}`, onclick: close }, icon("phone"), "Send as a text message"),
      h("button", { class: "btn ghost", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(r.message); toast("Invitation copied"); close(); } catch { toast(r.link); } } }, icon("copy"), "Copy the invitation"),
      h("code", { class: "msg-invite-link" }, r.link)));
  }
  async function matchNumbers(entries, { silent = false } = {}) {
    // merge what was just chosen into the saved book (one row per number), then match the whole book
    const bySeen = new Map(book.map((e) => [tailOf(e.tel), e]));
    for (const e of entries) { const k = tailOf(e.tel); if (k && k.length >= 7 && !bySeen.has(k)) bySeen.set(k, { name: e.name || e.tel, tel: e.tel }); }
    book = [...bySeen.values()];
    if (!book.length) return silent ? null : toast("No phone numbers were found.");
    try { localStorage.setItem(bookKey, JSON.stringify(book)); } catch { /* storage full */ }
    if (!silent) toast("Checking who is on Simchat…");
    try {
      const r = await api.post("/api/contacts/match", { numbers: book.slice(0, 1500).map((e) => e.tel) }, silent ? { quiet: true } : undefined);
      const have = new Set(r.matches.map((m) => tailOf(m.key)));
      unmatched = book.filter((e) => !have.has(tailOf(e.tel)));
      synced = { at: new Date().toISOString(), matches: r.matches };
      try { localStorage.setItem(mineKey, JSON.stringify(synced)); } catch { /* storage full: still shown now */ }
      if (!silent) tab = "contacts";
      redrawList();
      if (!silent) toast(r.matches.length ? `${r.matches.length} of your contacts ${r.matches.length === 1 ? "is" : "are"} on Simchat` : "None of those contacts are on Simchat yet. Invite them!");
    } catch (e) { if (!silent) toast(e.message); }
  }
  // "Select all": the phone's own contact picker can't be told to tick everyone, so a contacts file (vCard or CSV)
  // is the way to bring in the whole address book: export it from Contacts → Share/Export, then choose the file here.
  const parseContactsFile = (text) => {
    const out = [];
    if (/BEGIN:VCARD/i.test(text)) {
      for (const card of text.split(/BEGIN:VCARD/i).slice(1)) {
        const fn = /^FN[^:]*:(.+)$/im.exec(card)?.[1]?.trim() || /^N[^:]*:(.+)$/im.exec(card)?.[1]?.replace(/;+/g, " ").trim() || "";
        for (const m of card.matchAll(/^(?:item\d+\.)?TEL[^:]*:(.+)$/gim)) out.push({ name: fn || m[1].trim(), tel: m[1].trim() });
      }
    } else {
      for (const line of text.split(/\r?\n/)) { const cells = line.split(/[,;\t]/).map((c) => c.replace(/^"|"$/g, "").trim()); const tel = cells.find((c) => /^\+?[\d\s()-]{7,}$/.test(c)); if (tel) out.push({ name: cells.find((c) => c && c !== tel && /[a-z]/i.test(c)) || tel, tel }); }
    }
    return out;
  };
  function importFile() {
    const i = h("input", { type: "file", accept: ".vcf,.csv,text/vcard,text/x-vcard,text/csv,text/plain", hidden: true });
    i.addEventListener("change", async () => { const f = i.files[0]; i.remove(); if (!f) return; try { await matchNumbers(parseContactsFile(await f.text())); } catch { toast("That file couldn't be read."); } });
    document.body.append(i); i.click();
  }
  function typeNumbers() {
    sheet("Add phone numbers", (close) => {
      const ta = h("textarea", { class: "input", rows: 6, placeholder: "One phone number per line, or separated by commas", "aria-label": "Phone numbers" });
      return h("div", { class: "stack" }, h("p", { class: "muted small" }, "This browser can't open your contact list, so paste or type the numbers instead. They are only compared, never saved by Simrah."), ta,
        h("button", { class: "btn", type: "button", onclick: () => { const nums = ta.value.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean); close(); matchNumbers(nums.map((tel) => ({ name: tel, tel }))); } }, icon("search"), "Find them on Simchat"));
    });
  }
  // v2.90.4 "Mark all": the phone's contact picker cannot tick everyone, so this brings in the whole address book in one go from the
  // contacts file the phone itself exports (Contacts → Settings → Export). It is read on this phone and only the numbers are compared.
  function markAll() {
    sheet("Mark all contacts", (close) => h("div", { class: "stack" },
      h("p", { class: "muted small" }, "Your phone's picker has to be ticked one contact at a time. To bring in everyone at once, export your contacts and choose the file here:"),
      h("ol", { class: "small", style: { margin: 0, paddingLeft: "1.2em", display: "grid", gap: "4px" } },
        h("li", null, "Open your phone's Contacts app."), h("li", null, "Menu (⋮ or Settings) → Export contacts (or Manage contacts → Export)."), h("li", null, "Save as a .vcf file to your phone."), h("li", null, "Come back here and press the button below.")),
      h("button", { class: "btn", type: "button", onclick: () => { close(); importFile(); } }, icon("users"), "Choose the contacts file"),
      h("button", { class: "btn ghost", type: "button", onclick: () => { close(); pickContacts(); } }, "Pick contacts one by one instead"),
      h("small", { class: "muted" }, "Simrah only checks which numbers have an account and shows those people. The file is not stored.")));
  }
  function syncContacts() {
    sheet("Find friends from my contacts", (close) => h("div", { class: "stack" },
      h("button", { class: "btn", type: "button", onclick: () => { close(); markAll(); } }, icon("check"), "Mark all my contacts"),
      pickerOk() ? h("button", { class: "btn ghost", type: "button", onclick: () => { close(); pickContacts(); } }, icon("users"), "Pick contacts myself") : h("button", { class: "btn ghost", type: "button", onclick: () => { close(); typeNumbers(); } }, "Type phone numbers"),
      h("small", { class: "muted" }, "Contacts on Simrah then appear under Contacts, and the list is refreshed automatically.")));
  }
  async function pickContacts() {
    if (!pickerOk()) return typeNumbers();
    let picked;
    try { picked = await navigator.contacts.select(["name", "tel"], { multiple: true }); }
    catch (e) { if (e?.name === "AbortError") return; return typeNumbers(); }
    await matchNumbers(picked.flatMap((c) => (c.tel || []).map((tel) => ({ name: (c.name || [])[0] || tel, tel }))));
  }
  const menu = () => sheet("Simchat", (close) => h("div", { class: "stack msg-menu" },
    h("button", { class: "btn ghost", type: "button", onclick: () => { close(); tab = "contacts"; redrawList(); syncContacts(); } }, icon("users"), "Find friends from my contacts"),
    h("button", { class: "btn ghost", type: "button", onclick: () => { close(); inviteSheet(); } }, icon("share"), "Invite friends"),
    h("label", { class: "switch-row msg-pref" }, h("span", null, h("b", null, "Let people message me"), h("small", null, "The Simrah team can always reach you.")), h("input", { type: "checkbox", checked: list?.prefs?.open !== false || null, onchange: async (e) => { try { list.prefs = await api.put("/api/messages/prefs", { open: e.target.checked }); toast("Saved"); } catch (err) { toast(err.message); } } }))));
  const callRow = (c) => h("li", null, h("div", { class: "msg-row msg-callrow" }, avatar(c), h("span", { class: "grow" }, h("b", { class: c.outcome !== "done" && !c.outgoing ? "miss" : "" }, c.name),
    h("small", null, `${c.outgoing ? "↗" : "↙"} ${c.outcome === "done" ? `${c.media === "video" ? "Video" : "Voice"} · ${clock(c.secs)}` : c.outcome === "declined" ? "Declined" : c.outcome === "failed" ? "Couldn't connect" : c.outgoing ? "No answer" : "Missed"} · ${when(c.at)}`)),
    callsOn() ? h("button", { class: "icon-btn", type: "button", "aria-label": `Call ${c.name}`, onclick: () => startCall({ threadId: c.thread, media: c.media, name: c.name, avatar: c.avatar }) }, icon(c.media === "video" ? "videocam" : "call")) : null));
  function chatsPane() {
    const threads = (list?.threads || []).filter((t) => { const n = (t.person ? t.person.name : t.other.name).toLowerCase(); return !q || n.includes(q) || String(t.last || "").toLowerCase().includes(q); });
    const ul = h("ul", null, threads.map((t) => h("li", null, h("a", { href: `/messages/${t.id}`, "data-link": "", class: `msg-row${t.id === open ? " on" : ""}${t.unread ? " unread" : ""}` }, avatar(t.person ? { ...t.person } : t.other),
      h("span", { class: "grow" }, h("b", null, t.person ? `${t.person.name} → Simrah team` : t.other.name), h("small", null, t.last || "No messages yet")),
      h("span", { class: "msg-meta" }, h("small", null, t.at ? when(t.at) : ""), t.unread ? h("i", { class: "msg-badge" }, String(t.unread)) : null)))));
    const search = h("div", { class: "msg-search" }, icon("search"), h("input", { class: "input", type: "search", enterkeyhint: "search", placeholder: "Search chats", value: q, "aria-label": "Search chats", oninput: (e) => { q = e.target.value.trim().toLowerCase(); const fresh = chatsPane(); main.querySelector(".msg-pane")?.replaceWith(fresh); main.querySelector(".msg-search input")?.focus(); } }));
    return h("div", { class: "msg-pane" }, search, pushAsk(), threads.length ? ul
      : h("div", { class: "msg-empty" }, h("p", { class: "muted" }, q ? "No chats match your search." : "No conversations yet. Start one with the green button."), q ? null : h("button", { class: "btn soft", type: "button", onclick: async () => { try { const t = await api.post("/api/messages/start", { team: true }); go(`/messages/${t.id}`); } catch (e) { toast(e.message); } } }, "Message the Simrah team")));
  }
  function callsPane() {
    if (!calls) { api.get("/api/messages/calls", { quiet: true }).then((r) => { calls = r.calls; redrawList(); }).catch((e) => { calls = []; toast(e.message); redrawList(); }); return h("div", { class: "msg-pane" }, h("p", { class: "muted msg-note" }, "Loading calls…")); }
    return h("div", { class: "msg-pane" }, calls.length ? h("ul", null, calls.map(callRow)) : h("div", { class: "msg-empty" }, h("p", { class: "muted" }, "No calls yet. Open a chat and tap the phone or video button.")));
  }
  function contactsPane() {
    const matches = synced?.matches || [];
    // people who joined since the last check move up on their own (at most every 30 minutes)
    if (book.length && !rematching && (!synced || Date.now() - Date.parse(synced.at) > 30 * 60_000)) { rematching = true; matchNumbers([], { silent: true }).finally(() => { rematching = false; }); }
    const shown = showAll ? unmatched : unmatched.slice(0, 60);
    return h("div", { class: "msg-pane" },
      h("div", { class: "msg-find" }, h("span", { class: "msg-find-ic" }, icon("users")), h("div", { class: "grow" }, h("b", null, "Your contacts"), h("small", null, book.length ? `${matches.length} on Simchat · ${unmatched.length} to invite. People who join move up by themselves.` : "People on Simrah appear at the top and everyone else below, with an invite.")),
        h("button", { class: "btn small", type: "button", onclick: syncContacts }, book.length ? "Add more" : "Sync")),
      h("div", { class: "msg-find-more" }, h("button", { class: "btn ghost small", type: "button", onclick: importFile }, icon("file"), "Import all from a contacts file"), h("small", { class: "muted" }, "Contacts app → Export or Share all (.vcf), then pick the file: every contact at once.")),
      matches.length ? h("h3", { class: "msg-sec" }, `On Simchat (${matches.length})`) : null,
      matches.length ? h("ul", null, matches.map((m) => h("li", null, h("button", { type: "button", class: "msg-row", onclick: () => startWith({ to: m.key }, () => {}) }, avatar(m), h("span", { class: "grow" }, h("b", null, m.name), h("small", null, "On Simchat · tap to chat")), icon("chat"))))) : null,
      unmatched.length ? h("h3", { class: "msg-sec" }, `Invite to Simchat (${unmatched.length})`) : null,
      unmatched.length ? h("ul", null, shown.map((e) => h("li", null, h("div", { class: "msg-row" }, avatar({ name: e.name }), h("span", { class: "grow" }, h("b", null, e.name), h("small", null, e.tel)), h("button", { class: "btn soft small", type: "button", onclick: () => inviteSheet(e) }, "Invite"))))) : null,
      !showAll && unmatched.length > 60 ? h("button", { class: "btn ghost msg-invite-btn", type: "button", onclick: () => { showAll = true; redrawList(); } }, `Show all ${unmatched.length}`) : null,
      h("button", { class: "btn ghost msg-invite-btn", type: "button", onclick: () => inviteSheet() }, icon("share"), "Invite friends with my link"));
  }
  function listEl() {
    const unread = (list?.threads || []).reduce((n, t) => n + (t.unread || 0), 0);
    const tabBtn = (id, label, badge) => h("button", { type: "button", role: "tab", class: `msg-tab${tab === id ? " on" : ""}`, "aria-selected": String(tab === id), onclick: () => { tab = id; redrawList(); } }, label, badge ? h("i", { class: "msg-badge" }, String(badge)) : null);
    const fab = h("button", { class: "msg-fab", type: "button", "aria-label": tab === "contacts" ? "Sync contacts" : "New chat", onclick: tab === "contacts" ? syncContacts : newChat }, icon(tab === "contacts" ? "users" : "chat"));
    return h("aside", { class: "msg-list" },
      h("div", { class: "msg-list-h" }, h("h2", null, "Simchat"), h("div", { class: "msg-list-tools" },
        h("button", { class: "icon-btn", type: "button", "aria-label": "Invite friends", title: "Invite friends", onclick: () => inviteSheet() }, icon("share")),
        h("button", { class: "icon-btn", type: "button", "aria-label": "Menu", onclick: menu }, icon("more")))),
      h("div", { class: "msg-tabs", role: "tablist" }, tabBtn("chats", "Chats", unread), tabBtn("calls", "Calls", 0), tabBtn("contacts", "Contacts", 0)),
      tab === "calls" ? callsPane() : tab === "contacts" ? contactsPane() : chatsPane(),
      fab);
  }

  // v2.87 Back returns to the page before (the list, or wherever the conversation was opened from) instead of adding
  // another "Messages" page to the history; with nothing before it (opened from a notification) it shows the list.
  const backOut = () => { if (history.length > 1) history.back(); else go("/messages", { replace: true }); };
  function convEl() {
    if (!open) return h("section", { class: "msg-conv msg-none" }, h("p", { class: "muted" }, "Choose a conversation, or start a new one."));
    if (!conv) return h("section", { class: "msg-conv" }, h("p", { class: "muted" }, "Loading…"));
    const t = conv.thread, other = t.other;
    const box = h("div", { class: "msg-box", role: "log", "aria-live": "polite" });
    conv.messages.forEach((m) => appendMsg(box, m));
    const ta = h("textarea", { class: "input", rows: 1, maxlength: 2000, placeholder: t.blocked ? "You blocked this person" : phone() ? "Message…" : "Write a message…", disabled: t.blocked || null, "aria-label": "Message" });
    ta.addEventListener("input", () => { ta.style.height = "auto"; ta.style.height = `${Math.min(140, ta.scrollHeight)}px`; sync(); });
    const send = async () => {
      const body = ta.value.trim(); if (!body) return;
      ta.value = ""; ta.style.height = "auto"; sync(); // v2.90.4 the microphone comes back as soon as the box is empty (it stayed hidden after sending)
      try { const r = await api.post(`/api/messages/${t.id}`, { body }); conv.messages.push(r.message); appendMsg(box, r.message); box.scrollTop = box.scrollHeight; }
      catch (e) { ta.value = body; sync(); toast(e.message); }
    };
    ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !matchMedia("(pointer: coarse)").matches) { e.preventDefault(); send(); } });
    const canBlock = !other.team && !t.person && !admin;
    const block = async () => {
      const yes = await confirmDialog(t.blocked ? `Unblock ${other.name}?` : `Block ${other.name}?`, t.blocked ? "They will be able to message you again." : "They won't be able to message you, and you won't see new messages from them.", t.blocked ? "Unblock" : "Block");
      if (!yes) return; try { await api.post("/api/messages/block", { userId: other.id, blocked: !t.blocked }); await openConv(t.id); } catch (e) { toast(e.message); }
    };
    const remove = async () => {
      if (!(await confirmDialog("Delete this conversation?", "It is removed from your Messages. The other side keeps their copy. If a new message comes, the conversation comes back with only the new messages.", "Delete"))) return;
      try { await api.del(`/api/messages/${t.id}`); toast("Conversation deleted"); open = null; conv = null; await loadList(); go("/messages", { replace: true }); } catch (e) { toast(e.message); }
    };
    const menu = h("button", { class: "icon-btn", type: "button", "aria-label": "More", onclick: () => sheet("Conversation", (close) => h("div", { class: "stack msg-menu" },
      canBlock ? h("button", { class: "btn ghost", type: "button", onclick: () => { close(); block(); } }, icon(t.blocked ? "check" : "block"), t.blocked ? `Unblock ${other.name}` : `Block ${other.name}`) : null,
      h("button", { class: "btn ghost danger", type: "button", onclick: () => { close(); remove(); } }, icon("trash"), "Delete conversation"))) }, icon("more"));
    const head = h("header", { class: "msg-head" }, h("a", { href: "/messages", class: "icon-btn msg-back", "aria-label": "Back", onclick: (e) => { e.preventDefault(); backOut(); } }, icon("back")), avatar(t.person ? { ...t.person } : other),
      h("span", { class: "grow" }, h("b", null, t.person ? `${t.person.name}` : other.name), h("small", null, other.team ? "Usually replies within a day" : t.person ? "Writing to the Simrah team" : "On Simchat")),
      ...(callsOn() && !t.blocked ? [
        h("button", { class: "icon-btn msg-call", type: "button", "aria-label": "Voice call", title: "Voice call", onclick: () => startCall({ threadId: t.id, media: "audio", name: t.person ? t.person.name : other.name, avatar: (t.person || other).avatar }) }, icon("call")),
        h("button", { class: "icon-btn msg-call", type: "button", "aria-label": "Video call", title: "Video call", onclick: () => startCall({ threadId: t.id, media: "video", name: t.person ? t.person.name : other.name, avatar: (t.person || other).avatar }) }, icon("videocam"))] : []),
      menu);
    const picker = h("input", { type: "file", hidden: true, accept: "image/*,audio/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv" });
    const placeIn = (m) => { conv.messages.push(m); appendMsg(box, m); box.scrollTop = box.scrollHeight; };
    const upload = async (f, name = f.name) => {
      if (f.size > (list?.maxMb || 15) * 1048576) return toast(`Files can be up to ${list?.maxMb || 15} MB. This one is ${kb(f.size)}.`);
      const caption = ta.value.trim(); ta.value = ""; ta.style.height = "auto"; sync();
      const ph = h("div", { class: "msg-b me sending" }, h("p", null, `Sending ${name} (${kb(f.size)})…`)); box.append(ph); box.scrollTop = box.scrollHeight;
      try {
        const r = await api.put(`/api/messages/${t.id}/file?name=${encodeURIComponent(name)}${caption ? `&text=${encodeURIComponent(caption)}` : ""}`, f, { quiet: true, headers: { "content-type": f.type || "application/octet-stream" } });
        ph.remove(); placeIn(r.message);
      } catch (e) { ph.remove(); ta.value = caption; sync(); toast(e.message); }
    };
    picker.addEventListener("change", async () => {
      const f0 = picker.files?.[0]; picker.value = ""; if (!f0) return;
      try { upload(await shrink(f0)); } catch (e) { toast(e.message); }
    });
    // v2.83 documents made in Simrah Docs (scans and PDFs, Word, Excel and slides) are kept on this device: they are
    // turned into a real file here and sent like any other.
    const fromDocs = () => sheet("Share from Simrah Docs", (close) => {
      const ul = h("ul", { class: "msg-people msg-docs" }, h("li", { class: "muted" }, "Looking for your documents…"));
      (async () => {
        const [{ docStore }, office] = await Promise.all([import("../docs/store.js"), import("../docs/office.js")]);
        const S = docStore(state.user?.id || "guest");
        const scans = (await S.list().catch(() => [])).filter((d) => d.pages?.length);
        const files = await office.listOffice().catch(() => []);
        const KIND = { write: ["Word document", "docx"], sheet: ["Excel workbook", "xlsx"], slides: ["Slides", "pptx"] };
        const row = (title, sub, ic, make) => h("li", null, h("button", { type: "button", class: "msg-row", onclick: async () => {
          close(); toast("Preparing the file…");
          try { const { blob, name } = await make(); upload(blob, name); } catch (e) { toast(`That document couldn't be prepared (${e.message}).`); }
        } }, h("span", { class: "msg-av" }, icon(ic)), h("span", { class: "grow" }, h("b", null, title || "Untitled"), h("small", null, sub))));
        const items = [
          ...files.map((f) => ({ at: f.updated, el: row(f.title, `${(KIND[f.kind] || KIND.write)[0]} · ${when(new Date(f.updated).toISOString())}`, "file", async () => {
            const full = await office.loadOffice(f.id); if (!full) throw new Error("not found on this device");
            const r = await office.officeBlob(full); return { blob: new Blob([r.blob], { type: { docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation" }[r.name.split(".").pop()] || "application/octet-stream" }), name: r.name };
          }) })),
          ...scans.map((d) => ({ at: d.updated, el: row(d.title, `PDF · ${d.pages.length} page${d.pages.length === 1 ? "" : "s"} · ${when(new Date(d.updated || Date.now()).toISOString())}`, "scan", async () => {
            const { toPdf, safeName } = await import("../docs/engine.js");
            const bytes = await toPdf(S, d, { quality: "standard" });
            return { blob: new Blob([bytes], { type: "application/pdf" }), name: `${safeName(d.title)}.pdf` };
          }) })),
        ].sort((a, b) => (b.at || 0) - (a.at || 0));
        ul.replaceChildren(...(items.length ? items.map((x) => x.el) : [h("li", { class: "muted" }, "No documents yet. Make one in Simrah Docs, Write, Sheets or Slides and it will show here.")]));
      })();
      return h("div", { class: "stack" }, ul);
    });
    // v2.84 one "+" button holds everything that can be sent besides words, so the message box keeps its room on a phone
    // v2.83 money from the Simrah wallet to the person in this conversation (never to "the Simrah team")
    const payTo = other.team ? null : t.person ? t.person : other;
    const sendMoney = () => sheet(`Send money to ${payTo.name}`, (close) => {
      const amt = h("input", { class: "input", type: "number", inputmode: "numeric", min: 50, step: 50, placeholder: "Amount in ₦", "aria-label": "Amount in naira" });
      const note = h("input", { class: "input", maxlength: 120, placeholder: "What it's for (optional)", "aria-label": "Note" });
      const pin = h("input", { class: "input", type: "password", inputmode: "numeric", autocomplete: "off", maxlength: 6, placeholder: "Wallet PIN", "aria-label": "Wallet PIN" });
      const btn = h("button", { class: "btn", type: "button", onclick: async () => {
        const amount = Math.round(Number(amt.value));
        if (!(amount > 0)) return toast("Type how much to send.");
        if (!/^\d{4,6}$/.test(pin.value)) return toast("Type your 4 to 6 digit wallet PIN.");
        btn.disabled = true;
        try { const r = await api.post(`/api/messages/${t.id}/money`, { amount, note: note.value.trim(), pin: pin.value }); close(); placeIn(r.message); toast(`₦${amount.toLocaleString("en-NG")} sent. Your balance: ₦${Number(r.balance).toLocaleString("en-NG")}`); }
        catch (e) { btn.disabled = false; pin.value = ""; toast(e.message); }
      } }, icon("send"), "Send");
      setTimeout(() => amt.focus(), 50);
      return h("div", { class: "stack msg-pay" }, amt, note, pin, btn, h("small", { class: "muted" }, "From your Simrah wallet. ", h("a", { href: "/wallet", "data-link": "", onclick: () => close() }, "Open Wallet"), " to top up or set your PIN."));
    });
    // v2.84 Simrah stickers: one tap sends
    const stickers = () => sheet("Simrah stickers", (close) => h("div", { class: "msg-stk-grid" }, STICKERS.map((st) => h("button", { type: "button", title: st.text, "aria-label": `Send the sticker: ${st.text}`, onclick: async () => {
      close();
      try { const r = await api.post(`/api/messages/${t.id}`, { sticker: st.id }); placeIn(r.message); } catch (e) { toast(e.message); }
    } }, h("img", { src: stickerUrl(st.id), alt: "", width: 96, height: 96, loading: "lazy" })))), { cls: "msg-stk-sheet" });
    const opt = (ic, label, sub, fn) => h("button", { class: "msg-plus-opt", type: "button", onclick: fn }, ic, h("span", { class: "grow" }, h("b", null, label), h("small", null, sub)));
    const more = t.blocked ? null : h("button", { class: "icon-btn msg-plus", type: "button", "aria-label": "Share or send", title: "Photo, file, document, sticker or money", onclick: () => sheet("Share or send", (close) => h("div", { class: "msg-plus-list" },
      list?.files === false ? null : opt(h("span", { class: "msg-plus-ic" }, icon("attach")), "Photo or file", "Picture, voice note, video or document", () => { close(); picker.click(); }),
      list?.files === false ? null : opt(h("span", { class: "msg-plus-ic" }, icon("file")), "From Simrah Docs", "A scan, PDF, Word, Excel or slides you made", () => { close(); fromDocs(); }),
      opt(h("span", { class: "msg-plus-ic" }, icon("puzzle")), "Do something together", "Play a game, challenge, study or read Qur'an together, share a card", () => { close(); appsSheet({ t, other: t.person ? { ...t.person, team: false } : other, placeIn }); }),
      opt(h("span", { class: "msg-plus-ic face" }, h("img", { src: "/brand/portrait-circle-160.png?v=6", alt: "" })), "Simrah stickers", "Hello, thank you, well done and more", () => { close(); stickers(); }),
      payTo ? opt(h("span", { class: "msg-plus-ic cash" }, "₦"), "Send money", `From your Simrah wallet to ${payTo.name}`, () => { close(); sendMoney(); }) : null)) }, icon("plus"));
    // v2.89 voice notes: tap the microphone to record, tap send to send (or Cancel). Plays as a small audio player.
    const sendBtn = h("button", { class: "btn msg-sendbtn", type: "submit", "aria-label": "Send", disabled: t.blocked || null }, icon("send"));
    const micBtn = h("button", { class: "btn msg-mic", type: "button", "aria-label": "Record a voice note", title: "Record a voice note", onclick: () => startRec() }, icon("mic"));
    const form = h("form", { class: "msg-send", onsubmit: (e) => { e.preventDefault(); if (rec) return stopRec(true); send(); } }, picker, more, ta, micBtn, sendBtn);
    let rec = null;
    const sync = () => { const text = !!ta.value.trim(), voice = list?.files !== false && !t.blocked && typeof MediaRecorder === "function" && !!navigator.mediaDevices?.getUserMedia; micBtn.hidden = !voice || text || !!rec; sendBtn.hidden = voice && !text && !rec; };
    const stopRec = (ok) => { if (rec) { rec.ok = ok; try { rec.mr.stop(); } catch { /* already stopped */ } } };
    let asking = false;
    async function startRec() {
      if (rec || asking) return; // a second tap while the permission box is open started a second recorder and lost the first
      asking = true;
      let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { asking = false; sync(); return toast("Allow the microphone in your browser to record a voice note."); }
      asking = false;
      const mt = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((x) => MediaRecorder.isTypeSupported?.(x)) || "";
      const mr = new MediaRecorder(stream, mt ? { mimeType: mt } : undefined), chunks = [], t0 = Date.now(), label = h("b", null, "0:00");
      const bar = h("div", { class: "msg-rec" }, h("i", { "aria-hidden": "true" }), label, h("span", { class: "grow muted" }, "Recording…"), h("button", { class: "btn ghost small", type: "button", onclick: () => stopRec(false) }, "Cancel"));
      rec = { mr, ok: true }; form.classList.add("recording"); form.prepend(bar); sync();
      const timer = setInterval(() => { const sec = Math.round((Date.now() - t0) / 1000); label.textContent = clock(sec); if (sec >= 300) stopRec(true); }, 400);
      mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      mr.onstop = () => {
        clearInterval(timer); stream.getTracks().forEach((x) => x.stop()); const ok = rec?.ok; rec = null; bar.remove(); form.classList.remove("recording"); sync();
        if (!ok || !chunks.length || Date.now() - t0 < 700) return;
        const type = (mr.mimeType || mt || "audio/webm").split(";")[0], ext = /mp4/.test(type) ? "m4a" : /ogg/.test(type) ? "ogg" : "webm";
        upload(new File([new Blob(chunks, { type })], `voice-note.${ext}`, { type }));
      };
      mr.onerror = () => stopRec(false);
      try { mr.start(); } catch { stopRec(false); try { mr.onstop?.(); } catch { /* reset below */ } rec = null; bar.remove(); form.classList.remove("recording"); stream.getTracks().forEach((x) => x.stop()); clearInterval(timer); sync(); toast("This phone couldn't start recording."); }
    }
    // coming back to the page (or the keyboard closing) always leaves the right button showing
    document.addEventListener("visibilitychange", () => { if (document.hidden && rec) stopRec(false); else sync(); });
    const out = h("section", { class: "msg-conv" }, head, box, form);
    sync();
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
  function fileEl(f, m) {
    if (f.kind === "invite") return inviteCard(f, m);
    if (f.kind === "sticker") return h("img", { class: "msg-stk", src: f.url, alt: `Sticker: ${f.name}`, title: f.name, width: 150, height: 150, loading: "lazy" });
    if (f.kind === "call") {
      const ok = f.outcome === "done", vid = f.media === "video";
      const what = `${vid ? "Video" : "Voice"} call`;
      const label = ok ? `${what} · ${Math.floor(f.secs / 60)}:${String(f.secs % 60).padStart(2, "0")}` : f.outcome === "declined" ? `${what} declined` : f.outcome === "failed" ? `${what} couldn't connect` : m?.mine ? `${what} · no answer` : `Missed ${what.toLowerCase()}`;
      return h("div", { class: `msg-callrec${ok ? "" : " miss"}` }, h("span", { class: "msg-callrec-ic" }, icon(vid ? "videocam" : "call")), h("b", { class: "grow" }, label),
        callsOn() && conv && !conv.thread.blocked ? h("button", { type: "button", class: "msg-callrec-go", onclick: () => startCall({ threadId: conv.thread.id, media: f.media, name: conv.thread.person ? conv.thread.person.name : conv.thread.other.name, avatar: (conv.thread.person || conv.thread.other).avatar }) }, "Call back") : null);
    }
    if (f.kind === "money") return h("div", { class: "msg-cash" }, h("span", { class: "msg-cash-ic" }, "₦"), h("span", { class: "grow" }, h("b", null, `₦${Number(f.amount).toLocaleString("en-NG")}`), h("small", null, m?.mine ? "Sent from your wallet" : "Received in your wallet")), m?.mine ? null : h("a", { href: "/wallet", "data-link": "", class: "msg-cash-go" }, "Wallet"));
    if (f.kind === "image") return h("a", { class: "msg-img", href: f.url, "aria-label": `Open photo ${f.name}`, onclick: (e) => { e.preventDefault(); lightbox(f); } }, h("img", { src: f.url, alt: f.name, loading: "lazy", onerror: (e) => e.target.closest(".msg-img")?.replaceWith(h("a", { class: "msg-file", href: f.url, download: f.name }, icon("file"), h("span", { class: "grow" }, h("b", null, f.name), h("small", null, "This photo can't be shown here. Tap to download.")), icon("download"))), onload: (e) => { const b = e.target.closest(".msg-box"); if (b && b.scrollHeight - b.scrollTop - b.clientHeight < 400) b.scrollTop = b.scrollHeight; } }));
    if ((f.kind === "video" || f.kind === "audio") && /^voice-note/i.test(f.name || "")) return h("div", { class: "msg-voice" }, icon("mic"), h("audio", { controls: true, preload: "metadata", src: f.url }));
    if (f.kind === "audio") return h("audio", { class: "msg-media", controls: true, preload: "metadata", src: f.url });
    if (f.kind === "video") return h("video", { class: "msg-media", controls: true, preload: "metadata", playsinline: true, src: f.url });
    return h("a", { class: "msg-file", href: f.url, target: "_blank", rel: "noopener", download: f.type === "application/pdf" ? null : f.name }, icon("file"), h("span", { class: "grow" }, h("b", null, f.name), h("small", null, kb(f.size))), icon("download"));
  }
  // v2.87 read receipt: one tick when sent, two blue ticks once the other person has opened the conversation
  const tick = (m) => h("span", { class: `msg-tick${m.read ? " read" : ""}`, "data-at": m.at, role: "img", "aria-label": m.read ? "Read" : "Sent", title: m.read ? "Read" : "Sent" }, icon(m.read ? "checks" : "check"));
  const showReads = (peerRead) => { if (!peerRead) return; for (const el of main.querySelectorAll(".msg-tick:not(.read)")) if (el.dataset.at <= peerRead) { el.classList.add("read"); el.replaceChildren(icon("checks")); el.setAttribute("aria-label", "Read"); el.title = "Read"; } };
  function bubble(m) {
    const acts = m.deleted || m.file?.kind === "call" ? null : h("span", { class: "msg-acts" },
      m.mine || admin ? h("button", { type: "button", title: "Delete", "aria-label": "Delete", onclick: async (e) => { if (!(await confirmDialog("Delete this message?", "It is removed for everyone.", "Delete"))) return; try { await api.del(`/api/messages/m/${m.id}`); m.deleted = true; e.target.closest(".msg-b").replaceWith(bubble(m)); } catch (err) { toast(err.message); } } }, icon("trash")) : null,
      !m.mine ? h("button", { type: "button", title: "Report", "aria-label": "Report", onclick: async () => { const reason = prompt("What's wrong with this message? (optional)"); if (reason === null) return; try { await api.post(`/api/messages/m/${m.id}/report`, { reason }); toast("Reported to the Simrah team. Thank you."); } catch (err) { toast(err.message); } } }, icon("flag")) : null);
    return h("div", { class: `msg-b ${m.mine ? "me" : "them"}${m.deleted ? " gone" : ""}${m.file?.kind === "sticker" && !m.deleted && !m.body ? " stk" : ""}${m.file?.kind === "call" ? " call" : ""}` }, !m.mine && m.team ? h("small", { class: "msg-from" }, "Simrah team") : null,
      m.file ? fileEl(m.file, m) : null, m.deleted || m.body || !m.file ? h("p", null, m.deleted ? "Message deleted" : m.body) : null, h("small", { class: "msg-at" }, when(m.at), m.mine && !m.deleted && m.file?.kind !== "call" ? tick(m) : null), acts);
  }

  const draw = () => main.replaceChildren(h("div", { class: `msg-wrap${open ? " has-open" : ""}` }, listEl(), convEl()));
  async function openConv(id) {
    open = id;
    try { conv = await api.get(`/api/messages/${encodeURIComponent(id)}`); } catch (e) { toast(e.message); open = ""; conv = null; }
    await loadList(); draw(); poll(); clearShade(id);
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
        showReads(r.peerRead);
        if (fresh.length) clearShade(open);
        if (fresh.length) { conv.messages.push(...fresh); const box = main.querySelector(".msg-box"); if (box) { fresh.forEach((m) => appendMsg(box, m)); box.scrollTop = box.scrollHeight; } }
      } catch { /* try again next time */ }
      poll();
    }, 4000);
  }
  const listPoll = () => { listTimer = setTimeout(async () => { if (document.body.contains(main) && !document.hidden && await loadList()) { const old = main.querySelector(".msg-list"); if (old && !old.contains(document.activeElement)) old.replaceWith(listEl()); } listPoll(); }, 20000); };

  if (!(await loadList())) return;
  await callsReady();
  if (list.on === false) { main.replaceChildren(h("div", { class: "card" }, h("h2", null, "Messages"), h("p", { class: "muted" }, "Messages aren't available right now."))); return; }
  if (open) await openConv(open); else draw();
  callFromLink();
  listPoll();
}
