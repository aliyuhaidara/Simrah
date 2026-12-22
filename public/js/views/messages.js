// v2.81 Messages: conversations with people on Simrah and with the Simrah team. A list, and one open conversation
// (side by side on a wide screen, one at a time on a phone). The open conversation refreshes every few seconds.
// v2.82 on a phone the open conversation fills the screen (over the app's bars, with the message box above the
// keyboard); pictures, voice notes, videos and documents can be shared; administrators can message anyone on Simrah.
// v2.84 Simrah stickers (her portrait with an expression) from the smiley button.
// v2.83 one conversation per person; "Delete conversation"; share documents made in Simrah Docs; send money from the wallet.
import { api } from "../api.js";
import { state, go } from "../main.js";
import { h, icon, toast, sheet, confirmDialog } from "../ui.js";
import { enablePush } from "../push.js";
import { callsOn, callsReady, startCall, callFromLink } from "../calls.js";
// v2.94 the open conversation, status, groups and everything around them are in simchat/ (WhatsApp's features and more)
import { avatar, css, gestures, row, when } from "../simchat/kit.js";
import { plain } from "../simchat/words.js";
import { clock, drafts, flushOutbox, openConversation, phone } from "../simchat/conversation.js";
import { castSheet, hit, newGroup, openLocked, privacySheet, starredSheet, threadSheet } from "../simchat/extras.js";
import { forget, freshStatus, peek, statusPane } from "../simchat/status.js";

const tailOf = (v) => String(v || "").replace(/\D/g, "").slice(-9);
const pickerOk = () => "contacts" in navigator && "ContactsManager" in window;

/** v2.90.4 Reading a conversation removes its notification from the phone's notification shade (and the bell count follows). */
async function clearShade(id) {
  try {
    const reg = await navigator.serviceWorker?.getRegistration(); if (!reg?.getNotifications) return;
    for (const n of await reg.getNotifications({ tag: `message-${String(id).slice(3, 11)}` })) n.close();
    window.dispatchEvent(new CustomEvent("simrah-bell"));
  } catch { /* no notifications here */ }
}

export async function messages({ main, setTitle, params = {}, query, onCleanup }) {
  css();
  if (!document.getElementById("apps-style")) document.head.append(h("link", { id: "apps-style", rel: "stylesheet", href: "/css/apps.css?v=2.89.0" }));
  setTitle("Simchat", "/me");
  if (state.config?.features?.gist === false && state.user?.role !== "admin") { main.replaceChildren(h("div", { class: "card" }, h("h2", null, "Simchat"), h("p", { class: "muted" }, "This isn't available on your account right now."))); return; } // v2.88 switched off for this person
  main.className = "main msg";
  let list = null, open = params.id || "", conv = null, listTimer = null, filter = "all", archived = false, hits = null, seek = null;
  let tab = "chats", q = "", calls = null, invite = null, unmatched = [];
  const mineKey = `simchat.contacts.${state.user?.id || ""}`;
  let synced = (() => { try { return JSON.parse(localStorage.getItem(mineKey) || "null"); } catch { return null; } })();
  // v2.89.4 the contact book stays on this phone (names and numbers, never uploaded as a list), so people who join
  // Simrah later move up on their own and everyone else stays below with an invite button.
  const bookKey = `${mineKey}.book`;
  let book = (() => { try { return JSON.parse(localStorage.getItem(bookKey) || "[]"); } catch { return []; } })(), showAll = false, rematching = false;
  unmatched = book.filter((e) => { const k = tailOf(e.tel); return k && !(synced?.matches || []).some((m) => tailOf(m.key) === k); });
  const admin = state.user?.role === "admin";
  const stop = () => { clearTimeout(listTimer); conv?.stop(); conv = null; window.removeEventListener("simrah-msg", nudge); document.documentElement.classList.remove("msg-full"); };
  onCleanup?.(stop);

  const loadList = async (quiet = false) => { try { list = await api.get("/api/messages", quiet ? { quiet: true, noOffline: true } : undefined); } catch (e) { if (quiet) return false; main.replaceChildren(h("div", { class: "card" }, h("p", null, e.message))); return false; } return true; };

  const startWith = async (body, close) => { try { const t = await api.post("/api/messages/start", body); close(); go(`/messages/${t.id}`); } catch (e) { toast(e.message); } };
  const newChat = () => sheet("New message", (close) => {
    const to = h("input", { class: "input", type: "text", inputmode: "email", enterkeyhint: "go", placeholder: "Their email or phone number", autocomplete: "off", "aria-label": "Their email or phone number" });
    // the button sits beside the box, so the phone's keyboard never hides it; Enter (Go) works too
    const byContact = h("form", { class: "msg-to", onsubmit: (e) => { e.preventDefault(); if (to.value.trim()) startWith({ to: to.value.trim() }, close); } }, to, h("button", { class: "btn", type: "submit", "aria-label": "Start chat" }, icon("send")));
    const make = list?.people || admin ? h("div", { class: "sx-rows" }, row("users", "New group", () => { close(); newGroup().catch((e) => toast(e.message)); }), row("bell", "New channel", () => { close(); newGroup(true).catch((e) => toast(e.message)); }, { sub: "You post, many people follow" })) : null;
    if (!admin) return h("div", { class: "stack" }, make,
      h("button", { class: "btn soft msg-teambtn", type: "button", onclick: () => startWith({ team: true }, close) }, h("img", { src: "/brand/portrait-circle-160.png?v=6", alt: "" }), "Message the Simrah team"),
      list?.people ? h("p", { class: "small muted" }, "Or chat with someone on Simrah. For privacy, type their exact email or phone number.") : null,
      list?.people ? byContact : null);
    // administrators: everyone on Simrah, with a search
    const q = h("input", { class: "input", type: "search", enterkeyhint: "search", placeholder: "Search people by name, email or phone", autocomplete: "off", "aria-label": "Search people" });
    const out = h("ul", { class: "msg-people" }, h("li", { class: "muted small" }, "Loading…"));
    const more = h("button", { class: "btn soft small", type: "button", hidden: true }, "Show more");
    let page = 0, tmr = null;
    const line = (p) => h("li", null, h("button", { type: "button", class: "msg-row", onclick: () => (p.thread ? (close(), go(`/messages/${p.thread}`)) : startWith({ userId: p.id }, close)) },
      avatar(p), h("span", { class: "grow" }, h("b", null, p.name, p.admin ? h("small", { class: "msg-tag" }, "admin") : null), h("small", null, p.email)), icon(p.thread ? "chat" : "send")));
    const load = async (reset) => {
      if (reset) page = 0;
      try {
        const r = await api.get(`/api/messages/people?q=${encodeURIComponent(q.value.trim())}&page=${page}`, { quiet: true });
        if (reset) out.replaceChildren(h("li", { class: "muted small" }, `${r.total} ${r.total === 1 ? "person" : "people"} on Simrah`));
        out.append(...r.people.map(line)); more.hidden = !r.more;
      } catch (e) { out.replaceChildren(h("li", { class: "muted small" }, e.message)); }
    };
    q.addEventListener("input", () => { clearTimeout(tmr); tmr = setTimeout(() => load(true), 250); });
    more.addEventListener("click", () => { page += 1; load(false); });
    load(true);
    return h("div", { class: "stack" }, make, q, out, more,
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
  const again = async () => { if (await loadList()) redrawList(); };
  const menu = () => sheet("Simchat", (close) => { const go1 = (fn) => () => { close(); Promise.resolve(fn()).catch((e) => toast(e.message)); }; return h("div", { class: "sx-rows" },
    list?.people || admin ? [row("users", "New group", go1(() => newGroup())), row("bell", "New channel", go1(() => newGroup(true))), row("send", "Broadcast lists", go1(castSheet))] : null,
    row("star", "Starred messages", go1(starredSheet)), row("user", "Find friends from my contacts", go1(() => { tab = "contacts"; redrawList(); syncContacts(); })), row("share", "Invite friends", go1(() => inviteSheet())), row("lock", "Privacy and chat lock", go1(() => privacySheet(again))),
    list?.unlocked ? row("lock", "Close my locked chats", go1(async () => { await api.post("/api/messages/lock", { shut: true }); await again(); })) : null); });
  const callRow = (c) => h("li", null, h("div", { class: "msg-row msg-callrow" }, avatar(c), h("span", { class: "grow" }, h("b", { class: c.outcome !== "done" && !c.outgoing ? "miss" : "" }, c.name),
    h("small", null, `${c.outgoing ? "↗" : "↙"} ${c.outcome === "done" ? `${c.media === "video" ? "Video" : "Voice"} · ${clock(c.secs)}` : c.outcome === "declined" ? "Declined" : c.outcome === "failed" ? "Couldn't connect" : c.outgoing ? "No answer" : "Missed"} · ${when(c.at)}`)),
    callsOn() ? h("button", { class: "icon-btn", type: "button", "aria-label": `Call ${c.name}`, onclick: () => startCall({ threadId: c.thread, media: c.media, name: c.name, avatar: c.avatar }) }, icon(c.media === "video" ? "videocam" : "call")) : null));
  const nameOf = (t) => (t.person ? `${t.person.name} → Simrah team` : t.other.name);
  function chatRow(t) {
    const d = t.id !== open ? drafts()[t.id] : "", who = { ...(t.person || t.other), group: t.kind === "group" }, options = () => threadSheet(t, again, async (x) => { if (x && !(await confirmDialog("Delete this conversation?", "It is removed from your Simchat. The other side keeps their copy.", "Delete"))) return; if (x) await api.del(`/api/messages/${t.id}`); if (open === t.id) return go("/messages", { replace: true }); again(); });
    const el = h("li", { class: "sx-chat" }, h("a", { href: `/messages/${t.id}`, "data-link": "", class: `msg-row${t.id === open ? " on" : ""}${t.unread || t.marked ? " unread" : ""}` }, avatar(who, t.online ? "on" : ""),
      h("span", { class: "grow" }, h("b", null, nameOf(t)), t.typing ? h("small", { class: "sx-typing" }, t.kind === "group" ? `${t.typing.name} is ${t.typing.kind === "recording" ? "recording…" : "typing…"}` : t.typing.kind === "recording" ? "recording…" : "typing…") : h("small", null, d ? [h("em", { class: "sx-draft" }, "Draft: "), d] : plain(t.last) || (t.kind === "group" ? "No messages yet" : "Say hello"))),
      h("span", { class: "msg-meta" }, h("small", null, t.at ? when(t.at) : ""), h("span", { class: "sx-flags" }, t.muted ? icon("mute") : null, t.pinned ? h("i", { title: "Pinned" }, "📌") : null, t.mentioned ? h("i", { class: "msg-badge", title: "You were mentioned" }, "@") : null, t.unread || t.marked ? h("i", { class: `msg-badge${t.muted ? " quiet" : ""}` }, t.unread ? String(t.unread) : "•") : null))),
      h("button", { type: "button", class: "sx-more", "aria-label": `Options for ${nameOf(t)}`, onclick: options }, icon("more")));
    gestures(el, { open: options }); return el;
  }
  const FILTERS = [["all", "All"], ["unread", "Unread"], ["fav", "Favourites"], ["groups", "Groups"]];
  function results() {
    const all = list?.threads || [], fits = (t) => (q ? nameOf(t).toLowerCase().includes(q) || String(t.last || "").toLowerCase().includes(q) : t.archived === archived && (archived || filter === "all" || (filter === "unread" ? t.unread || t.marked : filter === "fav" ? t.fav : t.kind === "group")));
    const threads = all.filter(fits), arch = all.filter((t) => t.archived), extra = !q && !archived && filter === "all";
    return h("div", { class: "sx-results" }, archived && !q ? h("button", { type: "button", class: "sx-row", onclick: () => { archived = false; redrawList(); } }, icon("back"), h("b", null, "Archived")) : null,
      extra && list?.locked && !list.unlocked ? h("button", { type: "button", class: "sx-row", onclick: async () => { if (await openLocked()) again(); } }, icon("lock"), h("b", { class: "grow" }, "Locked chats"), list.lockedUnread ? h("i", { class: "msg-badge" }, String(list.lockedUnread)) : null) : null,
      extra && arch.length ? h("button", { type: "button", class: "sx-row", onclick: () => { archived = true; redrawList(); } }, icon("folder"), h("b", { class: "grow" }, "Archived"), h("small", null, String(arch.length))) : null,
      threads.length ? h("ul", null, threads.map(chatRow)) : h("div", { class: "msg-empty" }, h("p", { class: "muted" }, q ? "No chats match your search." : archived ? "Nothing is archived." : filter !== "all" ? "Nothing here right now." : "No conversations yet. Start one with the green button."), extra ? h("button", { class: "btn soft", type: "button", onclick: async () => { try { const t = await api.post("/api/messages/start", { team: true }); go(`/messages/${t.id}`); } catch (e) { toast(e.message); } } }, "Message the Simrah team") : null),
      q && hits?.length ? [h("h3", { class: "msg-sec" }, "Messages"), h("ul", { class: "sx-hits" }, hits.map((x) => hit(x)))] : null);
  }
  function chatsPane() {
    const show = () => main.querySelector(".sx-results")?.replaceWith(results());
    const search = h("div", { class: "msg-search" }, icon("search"), h("input", { class: "input", type: "search", enterkeyhint: "search", placeholder: "Search chats and messages", value: q, "aria-label": "Search chats and messages", oninput: (e) => { q = e.target.value.trim().toLowerCase(); hits = null; show(); clearTimeout(seek); if (q.length > 1) seek = setTimeout(async () => { const asked = q; try { const r = await api.get(`/api/messages/search?q=${encodeURIComponent(asked)}`, { quiet: true }); if (asked === q) { hits = r.hits; show(); } } catch { /* the chats still show */ } }, 300); } }));
    return h("div", { class: "msg-pane" }, search, h("div", { class: "sx-chips sx-pad" }, FILTERS.map(([k, l]) => h("button", { type: "button", class: `chip${filter === k ? " on" : ""}`, "aria-pressed": String(filter === k), onclick: () => { filter = k; archived = false; redrawList(); } }, l))), pushAsk(), results());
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
    const unread = (list?.threads || []).filter((t) => !t.archived && !t.muted).reduce((n, t) => n + (t.unread || 0), 0);
    const tabBtn = (id, label, badge) => h("button", { type: "button", role: "tab", class: `msg-tab${tab === id ? " on" : ""}`, "aria-selected": String(tab === id), onclick: () => { if (id === "status" && tab !== "status") forget(); if (id === "calls") calls = null; tab = id; redrawList(); } }, label, badge ? h("i", { class: "msg-badge" }, String(badge)) : null);
    const fab = h("button", { class: "msg-fab", type: "button", "aria-label": tab === "contacts" ? "Sync contacts" : "New chat", onclick: tab === "contacts" ? syncContacts : newChat }, icon(tab === "contacts" ? "users" : "chat"));
    return h("aside", { class: "msg-list" },
      h("div", { class: "msg-list-h" }, h("h2", null, "Simchat"), h("div", { class: "msg-list-tools" },
        h("button", { class: "icon-btn", type: "button", "aria-label": "Invite friends", title: "Invite friends", onclick: () => inviteSheet() }, icon("share")),
        h("button", { class: "icon-btn", type: "button", "aria-label": "Menu", onclick: menu }, icon("more")))),
      h("div", { class: "msg-tabs", role: "tablist" }, tabBtn("chats", "Chats", unread), tabBtn("status", "Status", freshStatus()), tabBtn("calls", "Calls", 0), tabBtn("contacts", "Contacts", 0)),
      tab === "status" ? statusPane({ redraw: () => { if (tab === "status") redrawList(); }, files: list?.files, maxMb: list?.maxMb }) : tab === "calls" ? callsPane() : tab === "contacts" ? contactsPane() : chatsPane(),
      fab);
  }

  // v2.87 Back returns to the page before (the list, or wherever the conversation was opened from) instead of adding
  // another "Messages" page to the history; with nothing before it (opened from a notification) it shows the list.
  const backOut = () => { if (history.length > 1) history.back(); else go("/messages", { replace: true }); };
  const convEl = () => (!open ? h("section", { class: "msg-conv msg-none" }, h("p", { class: "muted" }, "Choose a conversation, or start a new one.")) : conv ? conv.el : h("section", { class: "msg-conv" }, h("p", { class: "muted" }, "Loading…")));
  const draw = () => main.replaceChildren(h("div", { class: `msg-wrap${open ? " has-open" : ""}` }, listEl(), convEl()));
  async function openConv(id, jump = "") {
    conv?.stop(); conv = null; open = id; const t = list.threads.find((x) => x.id === id);
    try {
      conv = await openConversation({ id, jump, list, admin, unread: t?.unread || 0, back: backOut,
        changed: async ({ reopen, read } = {}) => { if (read) clearShade(id); if (reopen) return openConv(id); if (await loadList(true)) redrawList(); },
        gone: async (e) => { if (e) toast(e.status === 423 ? "This chat is locked again." : "You're no longer in this conversation."); conv?.stop(); conv = null; open = ""; go("/messages", { replace: true }); } });
    } catch (e) { if (e.status === 423 && (await openLocked())) { await loadList(); return openConv(id, jump); } toast(e.message); open = ""; }
    await loadList(true); draw(); clearShade(id);
  }
  const listPoll = () => { listTimer = setTimeout(async () => { if (document.body.contains(main) && !document.hidden && await loadList(true)) fresh(); listPoll(); }, 15000); };
  const fresh = () => { const old = main.querySelector(".msg-list"); if (old && !old.contains(document.activeElement) && tab === "chats" && !q) old.replaceWith(listEl()); };
  let soon = null;
  function nudge(e) { if (document.hidden || (e.detail?.thread === open && phone())) return; clearTimeout(soon); soon = setTimeout(async () => { if (document.body.contains(main) && await loadList(true)) fresh(); }, 700); }
  window.addEventListener("simrah-msg", nudge);

  if (!(await loadList())) return;
  await callsReady();
  if (list.on === false) { main.replaceChildren(h("div", { class: "card" }, h("h2", null, "Messages"), h("p", { class: "muted" }, "Messages aren't available right now."))); return; }
  if (open) await openConv(open, query?.get?.("m") || ""); else draw();
  flushOutbox(); callFromLink();
  peek().then(() => { if (freshStatus() && tab === "chats") fresh(); });
  listPoll();
}
