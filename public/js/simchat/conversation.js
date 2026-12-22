// v2.94 Simchat: one open conversation. Bubbles with replies, reactions, ticks and cards; the message box with emoji,
// @names, photos, voice notes and everything else that can be sent; what is typed while offline waits and goes by itself.
import { api } from "../api.js";
import { state, go } from "../main.js";
import { h, icon, toast, sheet, confirmDialog } from "../ui.js";
import { STICKERS, stickerUrl } from "../stickers.js";
import { callsOn, startCall } from "../calls.js";
import { appsSheet, inviteCard } from "../chatApps.js";
import { ago, avatar, button, emojiPanel, gestures, hour, nameColor, touchy, words } from "./kit.js";
import { plain } from "./words.js";
import { contactSheet, eventSheet, infoPage, laterSheet, locationSheet, messageSheet, pollSheet, saveContact, simrahSheet } from "./extras.js";

const M = "/api/messages";
export const kb = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export const phone = () => matchMedia("(max-width: 760px)").matches;

/** A big photo is made smaller on the phone first (long side 1600px, JPEG), so it sends quickly on mobile data. */
async function shrink(file, full = false) {
  // phone formats a browser can show but the server doesn't store (HEIC/HEIF, AVIF, BMP, or an unnamed type) become JPEG
  const odd = /^image\/(heic|heif|avif|bmp|x-ms-bmp|tiff)$/.test(file.type) || (!file.type && /\.(heic|heif|avif|bmp|tiff?)$/i.test(file.name));
  if (!odd && (full || !/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 700 * 1024)) return file;
  try {
    const bmp = await createImageBitmap(file), k = Math.min(1, (full ? 4096 : 1600) / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height); const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", full ? 0.92 : 0.82));
    return blob && (odd || blob.size < file.size) ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch { if (odd) throw new Error("This photo format can't be read on this browser. Take the picture as JPEG, or send it as a screenshot."); return file; }
}
export { shrink };
/** A photo opens inside Simrah: tap anywhere, press Esc or the X to close. */
export function lightbox(f, { save = true, onclose = null } = {}) {
  document.querySelector(".msg-lb")?.remove();
  const close = () => { lb.remove(); document.removeEventListener("keydown", key); onclose?.(); }, key = (e) => { if (e.key === "Escape") close(); };
  const lb = h("div", { class: "msg-lb", role: "dialog", "aria-label": f.name || "Photo", onclick: (e) => { if (e.target === lb || e.target.tagName === "IMG") close(); } },
    h("div", { class: "msg-lb-bar" }, h("b", { class: "grow" }, f.name || ""), save ? h("a", { class: "icon-btn", href: f.url, download: f.name, "aria-label": "Download" }, icon("download")) : null, h("button", { class: "icon-btn", type: "button", "aria-label": "Close", onclick: close }, icon("x"))),
    f.kind === "video" ? h("video", { src: f.url, controls: true, autoplay: true, playsinline: true }) : f.kind === "audio" ? h("audio", { src: f.url, controls: true, autoplay: true }) : h("img", { src: f.url, alt: f.name || "Photo" }));
  document.addEventListener("keydown", key); document.body.append(lb);
}
const dayLabel = (iso) => { const d = new Date(iso), t = new Date(), y = new Date(Date.now() - 864e5); if (d.toDateString() === t.toDateString()) return "Today"; if (d.toDateString() === y.toDateString()) return "Yesterday"; return d.toLocaleDateString([], { weekday: t - d < 6 * 864e5 ? "long" : undefined, day: "numeric", month: "short", year: d.getFullYear() !== t.getFullYear() ? "numeric" : undefined }); };

/* ---- kept on this phone: what is being typed in each chat, and what waits for the network ---- */
const keep = (name) => { const k = () => `simchat.${name}.${state.user?.id || ""}`; return { get: () => { try { return JSON.parse(localStorage.getItem(k()) || "null"); } catch { return null; } }, set: (v) => { try { localStorage.setItem(k(), JSON.stringify(v)); } catch { /* full or private */ } } }; };
const draftBox = keep("drafts"), outBox = keep("outbox");
export const drafts = () => draftBox.get() || {};
const setDraft = (id, v) => { const d = drafts(); if (v) d[id] = v.slice(0, 4000); else delete d[id]; draftBox.set(d); };
const waiting = () => outBox.get() || [];
let flushing = false;
/** Sends what was typed while there was no network, oldest first, once each (the server knows each one by its own code). */
export async function flushOutbox(sent = () => {}) {
  if (flushing || !waiting().length) return; flushing = true;
  try {
    for (const x of waiting()) {
      try { const r = await api.post(`${M}/${x.thread}`, { body: x.body, reply: x.reply, mentions: x.mentions, cid: x.cid }, { quiet: true, noOffline: true }); outBox.set(waiting().filter((y) => y.cid !== x.cid)); sent(x, r.message); }
      catch (e) { if (!e.status || e.status >= 500 || e.status === 429 || e.status === 423 || e.status === 401) break; outBox.set(waiting().filter((y) => y.cid !== x.cid)); sent(x, null, e); }
    }
  } finally { flushing = false; }
}
window.addEventListener("online", () => setTimeout(() => flushOutbox((x, m) => window.dispatchEvent(new CustomEvent("simrah-msg", { detail: { thread: x.thread, sent: m } }))), 800));

const faces = new Map(); // people of a group, for @names, kept for a minute
async function peopleOf(t) { if (t.kind !== "group" || t.group.channel) return []; const c = faces.get(t.id); if (c && Date.now() - c.at < 60_000 && c.n === t.group.members) return c.list; try { const r = await api.get(`${M}/${t.id}/info`, { quiet: true }), list = r.people.filter((p) => !p.me); faces.set(t.id, { at: Date.now(), n: t.group.members, list }); return list; } catch { return c?.list || []; } }

/** Opens a conversation in the page. Gives back { el, stop, poll }. */
export async function openConversation({ id, jump = "", list, admin, unread = 0, back, changed, gone }) {
  let conv = await api.get(`${M}/${encodeURIComponent(id)}${jump ? `?from=${encodeURIComponent(jump)}` : ""}`);
  let people = await peopleOf(conv.thread), reply = null, editing = null, timer = null, stopped = false, since = conv.now, rec = null, lastTyping = 0;
  const t0 = () => conv.thread, group = t0().kind === "group", team = t0().other.team, person = () => ({ ...(t0().person || t0().other), group }), names = () => ["everyone", ...people.map((p) => p.name), state.user?.name].filter(Boolean).sort((a, b) => b.length - a.length);
  const box = h("div", { class: "msg-box", role: "log", "aria-live": "polite" }), nodes = new Map();
  const near = () => box.scrollHeight - box.scrollTop - box.clientHeight < 140, bottom = () => { box.scrollTop = box.scrollHeight; };

  /* ---------------- bubbles ---------------- */
  const tick = (m) => { const s = m.pending ? "wait" : m.failed ? "fail" : m.read ? "read" : m.got ? "got" : "sent", l = { wait: "Waiting for the network", fail: "Not sent", read: "Read", got: "Delivered", sent: "Sent" }[s]; return h("span", { class: `msg-tick ${s}`, role: "img", "aria-label": l, title: l }, icon({ wait: "clock", fail: "x", read: "checks", got: "checks", sent: "check" }[s])); };
  const player = (f) => { const a = h("audio", { controls: true, preload: "metadata", src: f.url }), sp = h("button", { type: "button", class: "sx-speed", "aria-label": "Playing speed", onclick: () => { const n = { 1: 1.5, 1.5: 2, 2: 1 }[a.playbackRate] || 1; a.playbackRate = n; sp.textContent = `${n}×`; } }, "1×");
    a.addEventListener("play", () => box.querySelectorAll("audio, video").forEach((x) => { if (x !== a) x.pause(); })); a.addEventListener("ended", () => { const next = a.closest(".msg-b")?.nextElementSibling?.querySelector?.(".msg-voice audio"); if (next) { next.playbackRate = a.playbackRate; next.play().catch(() => {}); } }); return h("div", { class: "msg-voice" }, icon("mic"), a, sp); };
  const seeOnce = async (m) => { const f = m.file; try { const r = await fetch(f.url, { credentials: "same-origin" }); if (!r.ok) throw new Error("This was already opened."); const b = await r.blob(), url = URL.createObjectURL(b); patch({ ...m, file: { ...f, url: "", opened: true } }); lightbox({ url, kind: f.kind, name: "View once" }, { save: false, onclose: () => URL.revokeObjectURL(url) }); } catch (e) { toast(e.message); } };
  function pollCard(m, f) {
    const total = Math.max(1, ...f.votes.map((v) => v.length)), send = async (i) => { const on = f.mine || []; try { patch((await api.post(`${M}/m/${m.id}/vote`, { picks: f.multi ? (on.includes(i) ? on.filter((x) => x !== i) : [...on, i]) : on.includes(i) ? [] : [i] }, { quiet: true })).message); } catch (e) { toast(e.message); } };
    return h("div", { class: "sx-poll" }, h("b", null, f.q), h("small", null, f.multi ? "Choose one or more" : "Choose one"), f.options.map((o, i) => { const bar = h("i"); bar.style.width = `${Math.round((f.votes[i].length / total) * 100)}%`; return h("button", { type: "button", role: f.multi ? "checkbox" : "radio", "aria-checked": String((f.mine || []).includes(i)), onclick: () => send(i) }, h("span", { class: "sx-tick" }, (f.mine || []).includes(i) ? icon("check") : null), h("span", { class: "grow" }, o), h("em", null, String(f.votes[i].length)), h("span", { class: "sx-bar" }, bar)); }),
      h("button", { type: "button", class: "sx-link", onclick: () => sheet("Votes", () => h("div", { class: "stack" }, f.options.map((o, i) => h("section", null, h("b", null, `${o} (${f.votes[i].length})`), h("p", { class: "muted" }, f.votes[i].join(", ") || "Nobody yet"))))) }, `${f.voters || 0} voted. See votes`));
  }
  const googleDay = (f) => { const d = (x) => new Date(x).toISOString().replace(/[-:]|\.\d+/g, ""); return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(f.title)}&dates=${d(f.at)}/${d(Date.parse(f.at) + 36e5)}&location=${encodeURIComponent(f.place || "")}&details=${encodeURIComponent(f.note || "")}`; };
  function fileEl(f, m) {
    if (f.once) return m.mine || f.opened ? h("div", { class: "sx-once done" }, icon("eye"), f.opened ? (m.mine ? "Opened" : "You opened this") : "View once. Not opened yet") : h("button", { type: "button", class: "sx-once", onclick: () => seeOnce(m) }, icon("eye"), { image: "Photo", video: "Video", audio: "Voice note" }[f.kind] || "File", h("small", null, "Opens one time"));
    if (f.kind === "invite") return inviteCard(f, m);
    if (f.kind === "sticker") return h("img", { class: "msg-stk", src: f.url, alt: `Sticker: ${f.name}`, title: f.name, width: 150, height: 150, loading: "lazy" });
    if (f.kind === "poll") return pollCard(m, f);
    if (f.kind === "event") { const go1 = async (i) => { try { patch((await api.post(`${M}/m/${m.id}/vote`, { picks: (f.mine || []).includes(i) ? [] : [i] }, { quiet: true })).message); } catch (e) { toast(e.message); } }; return h("div", { class: "sx-event" }, h("b", null, icon("calendar"), f.title), h("span", null, new Date(f.at).toLocaleString([], { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })), f.place ? h("span", null, f.place) : null, f.note ? h("small", null, f.note) : null, h("div", { class: "sx-chips" }, ["Going", "Maybe", "Can't"].map((l, i) => h("button", { type: "button", class: `chip${(f.mine || []).includes(i) ? " on" : ""}`, "aria-pressed": String((f.mine || []).includes(i)), title: f.votes[i].join(", "), onclick: () => go1(i) }, `${l}${f.votes[i].length ? ` ${f.votes[i].length}` : ""}`))), f.votes[0].length ? h("small", null, `Going: ${f.votes[0].join(", ")}`) : null, h("a", { class: "sx-link", href: googleDay(f), target: "_blank", rel: "noopener" }, "Add to Google Calendar")); }
    if (f.kind === "location") return h("a", { class: "sx-card", href: `https://www.google.com/maps/search/?api=1&query=${f.lat},${f.lng}`, target: "_blank", rel: "noopener" }, h("span", { class: "sx-ic" }, "📍"), h("span", { class: "grow" }, h("b", null, f.name || "My location"), h("small", null, `${f.lat.toFixed(4)}, ${f.lng.toFixed(4)} · open the map`)));
    if (f.kind === "contact") return h("div", { class: "sx-card" }, avatar({ name: f.name }), h("span", { class: "grow" }, h("b", null, f.name), h("small", null, f.phone), h("span", { class: "sx-chips" }, h("a", { class: "chip", href: `tel:${f.phone}` }, "Call"), h("button", { type: "button", class: "chip", onclick: () => saveContact(f) }, "Save"), h("button", { type: "button", class: "chip", onclick: async () => { try { const r = await api.post(`${M}/start`, { to: f.phone }, { quiet: true }); go(`/messages/${r.id}`); } catch (e) { toast(e.message); } } }, "Message"))));
    if (f.kind === "call") {
      const ok = f.outcome === "done", what = `${group ? "Group " : ""}${f.media === "video" ? (group ? "video" : "Video") : group ? "voice" : "Voice"} call`, label = ok ? `${what} · ${clock(f.secs)}` : f.outcome === "declined" ? `${what} declined` : f.outcome === "failed" ? `${what} couldn't connect` : m.mine ? `${what} · no answer` : `Missed ${what.toLowerCase()}`;
      return h("div", { class: `msg-callrec${ok ? "" : " miss"}` }, h("span", { class: "msg-callrec-ic" }, icon(f.media === "video" ? "videocam" : "call")), h("b", { class: "grow" }, label), callsOn() && !t0().blocked ? h("button", { type: "button", class: "msg-callrec-go", onclick: () => call(f.media) }, group ? "Call" : "Call back") : null);
    }
    if (f.kind === "money") return h("div", { class: "msg-cash" }, h("span", { class: "msg-cash-ic" }, "₦"), h("span", { class: "grow" }, h("b", null, `₦${Number(f.amount).toLocaleString("en-NG")}`), h("small", null, m.mine ? "Sent from your wallet" : "Received in your wallet")), m.mine ? null : h("a", { href: "/wallet", "data-link": "", class: "msg-cash-go" }, "Wallet"));
    if (f.kind === "image") return h("a", { class: "msg-img", href: f.url, "aria-label": `Open photo ${f.name}`, onclick: (e) => { e.preventDefault(); lightbox(f); } }, h("img", { src: f.url, alt: f.name, loading: "lazy", onerror: (e) => e.target.closest(".msg-img")?.replaceWith(h("a", { class: "msg-file", href: f.url, download: f.name }, icon("file"), h("span", { class: "grow" }, h("b", null, f.name), h("small", null, "This photo can't be shown here. Tap to download.")), icon("download"))), onload: () => { if (box.scrollHeight - box.scrollTop - box.clientHeight < 460) bottom(); } }));
    if ((f.kind === "video" || f.kind === "audio") && /^voice-note/i.test(f.name || "")) return player(f);
    if (f.kind === "audio") return player(f);
    if (f.kind === "video") return h("video", { class: "msg-media", controls: true, preload: "metadata", playsinline: true, src: f.url });
    return h("a", { class: "msg-file", href: f.url, target: "_blank", rel: "noopener", download: f.type === "application/pdf" ? null : f.name }, icon("file"), h("span", { class: "grow" }, h("b", null, f.name), h("small", null, kb(f.size))), icon("download"));
  }
  const goTo = async (mid) => { if (!mid) return; const n = nodes.get(mid); if (n?.isConnected) { n.scrollIntoView({ block: "center" }); n.classList.add("sx-flash"); setTimeout(() => n.classList.remove("sx-flash"), 1600); return; } try { conv = await api.get(`${M}/${id}?from=${encodeURIComponent(mid)}`, { quiet: true }); since = conv.now; fill(); if (nodes.get(mid)) goTo(mid); else toast("That message is no longer here."); } catch (e) { toast(e.message); } };
  function bubble(m, first = true) {
    if (m.sys) return h("div", { class: "sx-sys" }, h("span", null, m.body));
    const f = m.file, stk = f?.kind === "sticker" && !m.body, open = () => messageSheet(m, C);
    const el = h("div", { class: `msg-b ${m.mine ? "me" : "them"}${m.deleted ? " gone" : ""}${stk && !m.deleted ? " stk" : ""}${f?.kind === "call" ? " call" : ""}${m.reacts ? " has-rx" : ""}${m.mentions && !m.mine ? " sx-tome" : ""}${first ? " first" : ""}`, "data-id": m.id },
      group && !m.mine && first && !t0().group.channel ? h("small", { class: "msg-from sx-from", "data-who": m.fromId || "" }, m.from) : !m.mine && m.team ? h("small", { class: "msg-from" }, "Simrah team") : null,
      m.fwd && !m.deleted ? h("small", { class: "sx-fwd" }, icon("share"), m.fwd >= 5 ? "Forwarded many times" : "Forwarded") : null,
      m.reply && !m.deleted ? h("button", { type: "button", class: "sx-quote", onclick: () => goTo(m.reply.id) }, h("span", { class: "grow" }, h("b", null, m.reply.from), h("span", null, plain(m.reply.text))), m.reply.img ? h("img", { src: m.reply.img, alt: "", loading: "lazy" }) : null) : null,
      m.deleted ? null : f ? fileEl(f, m) : null, m.deleted ? h("p", null, m.mine ? "You deleted this message" : "Message deleted") : m.body ? words(m.body, names()) : null,
      h("small", { class: "msg-at" }, m.star ? icon("star") : null, m.expires ? icon("clock") : null, m.edited ? "edited " : "", m.failed ? "Not sent. Tap to try again " : hour(m.at), m.mine && !m.deleted && f?.kind !== "call" ? tick(m) : null),
      m.reacts ? h("button", { type: "button", class: "sx-rx", "aria-label": `Reactions: ${m.reacts.map((r) => `${r.e} ${r.n}`).join(", ")}`, onclick: open }, m.reacts.map((r) => r.e).join(""), m.reacts.reduce((n, r) => n + r.n, 0) > 1 ? ` ${m.reacts.reduce((n, r) => n + r.n, 0)}` : "") : null,
      m.pending || m.failed ? null : h("button", { type: "button", class: "sx-more", "aria-label": "Message options", onclick: open }, icon("more")));
    if (group && !m.mine) el.querySelector(".sx-from")?.style.setProperty("color", nameColor(m.fromId || m.from));
    if (m.failed) el.addEventListener("click", () => m.again?.()); else if (!m.pending) gestures(el, { open, reply: m.deleted || !canSend() ? null : () => C.reply(m) });
    return el;
  }
  const put = (m) => { const day = new Date(m.at).toDateString(); if (box.dataset.day !== day) { box.dataset.day = day; box.dataset.who = ""; box.append(h("div", { class: "msg-day" }, h("span", null, dayLabel(m.at)))); } const who = m.sys ? "sys" : m.mine ? "me" : m.fromId || m.from, el = bubble(m, box.dataset.who !== who); box.dataset.who = who; nodes.set(m.id, el); box.append(el); };
  function add(m) { if (conv.messages.some((x) => x.id === m.id)) return patch(m); const stay = near(); conv.messages.push(m); put(m); if (m.mine || stay) bottom(); else { missed += 1; down.hidden = false; count.textContent = String(missed); } }
  function patch(m) { const i = conv.messages.findIndex((x) => x.id === m.id), old = nodes.get(m.id); if (i < 0) return; conv.messages[i] = { ...m, read: m.read ?? conv.messages[i].read, got: m.got ?? conv.messages[i].got }; if (old) { const el = bubble(conv.messages[i], old.classList.contains("first")); old.replaceWith(el); nodes.set(m.id, el); } }
  function drop(mid) { conv.messages = conv.messages.filter((x) => x.id !== mid); nodes.get(mid)?.remove(); nodes.delete(mid); }
  function swap(tmp, m) { const i = conv.messages.findIndex((x) => x.id === tmp), el = nodes.get(tmp); if (conv.messages.some((x) => x.id === m.id)) return drop(tmp); if (i < 0) return add(m); conv.messages[i] = m; const b = bubble(m, el?.classList.contains("first")); el?.replaceWith(b); nodes.delete(tmp); nodes.set(m.id, b); }
  function fill() {
    nodes.clear(); box.replaceChildren(); delete box.dataset.day; delete box.dataset.who;
    if (conv.more) box.append(h("button", { type: "button", class: "btn soft small sx-earlier", onclick: earlier }, "Show earlier messages")); else if (!group) box.append(h("p", { class: "sx-note" }, icon("lock"), "Only the people in this chat can read it here. If a message is reported, the Simrah team sees that message."));
    let left = unread; const from = left ? [...conv.messages].reverse().find((m) => !m.mine && !m.sys && --left === 0) : null;
    for (const m of conv.messages) { if (from && m.id === from.id) box.append(h("div", { class: "sx-new" }, h("span", null, `${unread} new message${unread === 1 ? "" : "s"}`), unread >= 12 ? h("button", { type: "button", class: "sx-link", onclick: () => simrahSheet(C) }, "Catch me up") : null)); put(m); }
    unread = 0;
  }
  async function earlier(e) { const b = e.currentTarget; b.disabled = true; try { const r = await api.get(`${M}/${id}?before=${encodeURIComponent(conv.messages.find((m) => !m.pending)?.at || "")}`, { quiet: true }), h0 = box.scrollHeight; conv.messages = [...r.messages, ...conv.messages]; conv.more = r.more; fill(); box.scrollTop = box.scrollHeight - h0; } catch (x) { b.disabled = false; toast(x.message); } }
  let missed = 0; const count = h("i", { class: "msg-badge" }), down = h("button", { type: "button", class: "sx-down", hidden: true, "aria-label": "Go to the newest message", onclick: () => { bottom(); } }, icon("next"), count);
  box.addEventListener("scroll", () => { if (near()) { missed = 0; count.textContent = ""; down.hidden = true; } else down.hidden = false; }, { passive: true });

  /* ---------------- the top ---------------- */
  const canSend = () => !t0().blocked && (!group || t0().group.canSend);
  const sub = h("small"), title = h("b"), face = h("span", { class: "sx-face1" }), pins = h("div", { class: "sx-pins", hidden: true }), live = h("div", { class: "sx-live", hidden: true });
  let typing = conv.typing || [];
  const call = (media) => { if (group) return import("./groupCall.js").then((g) => g.joinGroupCall({ id, title: t0().group.title, media })).catch((e) => toast(e.message)); return startCall({ threadId: id, media, name: person().name, avatar: person().avatar }); };
  function top() {
    const t = t0(), p = t.presence; title.textContent = person().name; face.replaceChildren(avatar(person(), p?.online ? "on" : ""));
    sub.textContent = typing.length ? (group ? `${typing.map((x) => x.name).slice(0, 2).join(", ")} ${typing[0].kind === "recording" ? "recording…" : "typing…"}` : typing[0].kind === "recording" ? "recording a voice note…" : "typing…") : group ? (t.group.channel ? `Channel · ${t.group.members} followers` : `${t.group.members} members${people.length ? `: ${people.slice(0, 4).map((x) => x.name.split(" ")[0]).join(", ")}, You` : ""}`) : t.other.team ? "Usually replies within a day" : t.person ? "Writing to the Simrah team" : p?.online ? "online" : p?.at ? `last seen ${ago(p.at)}` : "On Simchat"; sub.classList.toggle("sx-typing", !!typing.length);
    const pin = t.pins?.[0]; pins.hidden = !pin; if (pin) { let i = 0; const txt = h("span", { class: "grow" }, plain(pin.text) || "Pinned message"); pins.replaceChildren(h("button", { type: "button", onclick: () => { goTo(t.pins[i].id); i = (i + 1) % t.pins.length; txt.textContent = plain(t.pins[i].text) || "Pinned message"; } }, "📌", txt, t.pins.length > 1 ? h("small", null, `${t.pins.length}`) : null)); }
    live.hidden = !t.call; if (t.call) live.replaceChildren(icon(t.call.media === "video" ? "videocam" : "call"), h("span", { class: "grow" }, `Group call · ${t.call.n} in it`), h("button", { type: "button", class: "btn small", onclick: () => call(t.call.media) }, document.querySelector(".sx-gc") ? "Open" : "Join"));
    out.className = `msg-conv sx${t.theme ? ` sx-t-${t.theme}` : ""}`;
  }
  const block = async () => { const t = t0(), o = t.other; if (!(await confirmDialog(t.blocked ? `Unblock ${o.name}?` : `Block ${o.name}?`, t.blocked ? "They will be able to message you again." : "They won't be able to message or call you, and you won't see each other's status.", t.blocked ? "Unblock" : "Block"))) return; try { await api.post(`${M}/block`, { userId: o.id, blocked: !t.blocked }); changed({ reopen: true }); } catch (e) { toast(e.message); } };
  const remove = async () => { if (!(await confirmDialog("Delete this conversation?", "It is removed from your Simchat. The other side keeps their copy. If a new message comes, the conversation comes back with only the new messages.", "Delete"))) return; try { await api.del(`${M}/${id}`); toast("Conversation deleted"); gone(); } catch (e) { toast(e.message); } };
  const C = {
    admin, thread: t0, patch, drop, block, remove, text: () => ta.value.trim(), clear: () => setText(""), setText: (v) => { setText(v); ta.focus(); }, mention: (m) => { insert(`@${m.name} `); },
    reply: (m) => { editing = null; reply = m; showBar(); ta.focus(); }, edit: (m) => { reply = null; editing = m; setText(m.body); showBar(); ta.focus(); },
    refresh: async () => { await pull(true); changed({}); }, card: async (b) => { const r = await api.post(`${M}/${id}/card`, { ...b, reply: reply?.id }, { quiet: true }); done(); add(r.message); },
  };
  const info = () => infoPage(C, lightbox).catch((e) => toast(e.message));
  const head = h("header", { class: "msg-head" }, h("a", { href: "/messages", class: "icon-btn msg-back", "aria-label": "Back", onclick: (e) => { e.preventDefault(); back(); } }, icon("back")), h("button", { type: "button", class: "sx-who", "aria-label": `About ${person().name}`, onclick: info }, face, h("span", { class: "grow" }, title, sub)),
    ...(callsOn() && !t0().blocked && !(group && t0().group.channel) ? [["audio", "Voice call", "call"], ["video", "Video call", "videocam"]].map(([k, l, ic]) => h("button", { class: "icon-btn msg-call", type: "button", "aria-label": l, title: l, onclick: () => call(k) }, icon(ic))) : []), h("button", { class: "icon-btn", type: "button", "aria-label": "More", onclick: info }, icon("more")));

  /* ---------------- the message box ---------------- */
  const ta = h("textarea", { class: "input", rows: 1, maxlength: 4000, placeholder: phone() ? "Message" : "Write a message…", "aria-label": "Message" }), bar = h("div", { class: "sx-bar1", hidden: true }), emo = h("div", { class: "sx-emobox", hidden: true }), hints = h("div", { class: "sx-hints", hidden: true });
  const grow = () => { ta.style.height = "auto"; ta.style.height = `${Math.min(140, ta.scrollHeight)}px`; }, setText = (v) => { ta.value = v; grow(); sync(); if (!editing) setDraft(id, v.trim()); };
  const insert = (s) => { const a = ta.selectionStart ?? ta.value.length, b = ta.selectionEnd ?? a; ta.value = ta.value.slice(0, a) + s + ta.value.slice(b); ta.selectionStart = ta.selectionEnd = a + s.length; grow(); sync(); setDraft(id, ta.value.trim()); };
  const showBar = () => { const x = editing || reply; bar.hidden = !x; if (x) bar.replaceChildren(icon(editing ? "pencil" : "undo"), h("span", { class: "grow" }, h("b", null, editing ? "Editing" : x.mine ? "Replying to yourself" : `Replying to ${x.from}`), h("span", null, plain(x.body) || x.file?.name || x.file?.q || x.file?.title || "Attachment")), h("button", { type: "button", class: "icon-btn", "aria-label": "Cancel", onclick: () => { if (editing) setText(""); done(); } }, icon("x"))); };
  const done = () => { reply = editing = null; showBar(); };
  const tell = (kind) => { if (kind === "typing" && Date.now() - lastTyping < 4000) return; lastTyping = kind ? Date.now() : 0; if (navigator.onLine !== false && !t0().group?.channel) api.post(`${M}/${id}/typing`, { kind }, { quiet: true, noOffline: true }).catch(() => {}); };
  const mentioned = (s) => { if (!group) return []; const n = people.filter((p) => s.includes(`@${p.name}`)).map((p) => p.id); if (/@everyone\b/.test(s)) n.push("all"); return n; };
  function suggest() { const m = group && /(?:^|\s)@([^\s@]{0,20})$/.exec(ta.value.slice(0, ta.selectionStart)); const l = m ? [...people, { id: "all", name: "everyone", group: true }].filter((p) => p.name.toLowerCase().split(" ").some((w) => w.startsWith(m[1].toLowerCase()))).slice(0, 5) : []; hints.hidden = !l.length; hints.replaceChildren(...l.map((p) => h("button", { type: "button", class: "msg-row", onclick: () => { const a = ta.selectionStart - m[1].length; ta.value = `${ta.value.slice(0, a)}${p.name} ${ta.value.slice(ta.selectionStart)}`; hints.hidden = true; ta.focus(); ta.selectionStart = ta.selectionEnd = a + p.name.length + 1; sync(); } }, avatar(p), h("b", null, p.name)))); }
  ta.addEventListener("input", () => { grow(); sync(); suggest(); if (!editing) setDraft(id, ta.value.trim()); if (ta.value.trim()) tell("typing"); });
  ta.addEventListener("focus", () => { if (touchy()) emo.hidden = true; });
  ta.addEventListener("paste", (e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length && list?.files !== false) { e.preventDefault(); preview(f); } });
  const send = async () => {
    const body = ta.value.trim(); if (!body) return;
    if (editing) { const m = editing; if (body === m.body) { setText(""); return done(); } try { patch((await api.post(`${M}/m/${m.id}/edit`, { body }, { quiet: true })).message); done(); setText(""); } catch (e) { toast(e.message); } return; }
    const cid = crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`, x = { thread: id, cid, body, reply: reply?.id, mentions: mentioned(body), at: new Date().toISOString(), quote: reply ? { id: reply.id, from: reply.mine ? "You" : reply.from, text: reply.body || reply.file?.name || "Attachment" } : null };
    setText(""); setDraft(id, ""); done(); hints.hidden = true; ta.focus(); outBox.set([...waiting(), x]); add(ghost(x)); push();
  };
  const ghost = (x) => ({ id: x.cid, body: x.body, at: x.at, mine: true, pending: true, reply: x.quote });
  const settle = (x, m, err) => { if (x.thread !== id || stopped) return; if (m) swap(x.cid, m); else { const g = conv.messages.find((y) => y.id === x.cid); if (g) patch({ ...g, pending: false, failed: true, again: () => { drop(x.cid); outBox.set([...waiting(), x]); add(ghost(x)); push(); } }); toast(err.message); } };
  const push = () => flushOutbox(settle).then(() => { if (!stopped && waiting().some((x) => x.thread === id) && !flushing) setTimeout(() => { if (!stopped) flushOutbox(settle); }, 5000); });
  ta.addEventListener("keydown", (e) => { if (e.key === "Escape" && (reply || editing)) { if (editing) setText(""); return done(); } if (e.key === "ArrowUp" && !ta.value) { const m = [...conv.messages].reverse().find((y) => y.mine && !y.sys); if (m?.body && !m.file && !m.fwd && !m.pending && !m.deleted && Date.now() - Date.parse(m.at) < 9e5) { e.preventDefault(); C.edit(m); } } if (e.key === "Enter" && !e.shiftKey && !touchy()) { e.preventDefault(); send(); } });

  /* files */
  const max = list?.maxMb || 15;
  const upload = async (f, name = f.name, { caption = "", once = false, secs = 0 } = {}) => {
    if (f.size > max * 1048576) return toast(`Files can be up to ${max} MB. ${name} is ${kb(f.size)}.`);
    const re = reply?.id; done(); const cid = `f-${crypto.randomUUID?.() || Date.now()}`, ph = h("div", { class: "msg-b me sending" }, h("p", null, `Sending ${name} (${kb(f.size)})…`)); box.append(ph); bottom();
    const url = `${M}/${id}/file?name=${encodeURIComponent(name)}&cid=${cid}${caption ? `&text=${encodeURIComponent(caption)}` : ""}${once ? "&once=1" : ""}${re ? `&reply=${re}` : ""}${secs ? `&secs=${secs}` : ""}`;
    const go1 = async () => { ph.replaceChildren(h("p", null, `Sending ${name} (${kb(f.size)})…`)); try { const r = await api.put(url, f, { quiet: true, headers: { "content-type": f.type || "application/octet-stream" } }); ph.remove(); add(r.message); } catch (e) { ph.classList.remove("sending"); ph.replaceChildren(h("p", null, `${name} wasn't sent. ${e.message}`), h("div", { class: "sx-chips" }, h("button", { type: "button", class: "chip", onclick: go1 }, "Try again"), h("button", { type: "button", class: "chip", onclick: () => ph.remove() }, "Remove"))); } }; await go1();
  };
  const preview = (files) => sheet(files.length > 1 ? `Send ${files.length} files` : "Send", (close) => {
    const cap = h("textarea", { class: "input", rows: 2, maxlength: 2000, placeholder: "Add a caption (optional)", "aria-label": "Caption" }, ta.value.trim()), once = h("input", { type: "checkbox" }), full = h("input", { type: "checkbox" }), pics = files.some((f) => /^image\//.test(f.type)), can = files.every((f) => /^(image|video|audio)\//.test(f.type)), urls = [];
    const shots = h("div", { class: "sx-shots" }, files.slice(0, 10).map((f) => { if (/^image\//.test(f.type)) { const u = URL.createObjectURL(f); urls.push(u); return h("img", { src: u, alt: f.name }); } return h("span", { class: "msg-file" }, icon(/^video/.test(f.type) ? "video" : "file"), h("span", { class: "grow" }, h("b", null, f.name), h("small", null, kb(f.size)))); }));
    const sw = (label, small, i) => h("label", { class: "switch-row" }, h("span", null, h("b", null, label), h("small", null, small)), i); setTimeout(() => urls.forEach((u) => URL.revokeObjectURL(u)), 60_000);
    return h("div", { class: "stack" }, shots, cap, can ? sw("View once", "They can open it one time, then it is gone", once) : null, pics ? sw("Full quality", "Bigger, so it uses more data", full) : null, button("Send", "send", async () => { const text = cap.value.trim(), o = once.checked, big = full.checked; close(); setText(""); let i = 0; for (const f of files.slice(0, 10)) { try { await upload(await shrink(f, big), undefined, { caption: i++ ? "" : text, once: o }); } catch (e) { toast(e.message); } } if (files.length > 10) toast("Ten files at a time. The rest weren't sent."); }));
  });
  const picker = h("input", { type: "file", hidden: true, multiple: true, accept: "image/*,audio/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv" }), cam = h("input", { type: "file", hidden: true, accept: "image/*", capture: "environment" });
  for (const i of [picker, cam]) i.addEventListener("change", () => { const f = [...i.files]; i.value = ""; if (f.length) preview(f); });
  // documents made in Simrah Docs live on this device: they are turned into a real file here and sent like any other
  const fromDocs = () => sheet("Share from Simrah Docs", (close) => {
    const ul = h("ul", { class: "msg-people msg-docs" }, h("li", { class: "muted" }, "Looking for your documents…"));
    (async () => {
      const [{ docStore }, office] = await Promise.all([import("../docs/store.js"), import("../docs/office.js")]), S = docStore(state.user?.id || "guest"), scans = (await S.list().catch(() => [])).filter((d) => d.pages?.length), files = await office.listOffice().catch(() => []);
      const KIND = { write: ["Word document"], sheet: ["Excel workbook"], slides: ["Slides"] }, day = (x) => new Date(x || Date.now()).toLocaleDateString([], { day: "numeric", month: "short" });
      const line = (name, small, ic, make) => h("li", null, h("button", { type: "button", class: "msg-row", onclick: async () => { close(); toast("Preparing the file…"); try { const x = await make(); upload(x.blob, x.name); } catch (e) { toast(`That document couldn't be prepared (${e.message}).`); } } }, h("span", { class: "msg-av" }, icon(ic)), h("span", { class: "grow" }, h("b", null, name || "Untitled"), h("small", null, small))));
      const items = [...files.map((f) => ({ at: f.updated, el: line(f.title, `${(KIND[f.kind] || KIND.write)[0]} · ${day(f.updated)}`, "file", async () => { const full = await office.loadOffice(f.id); if (!full) throw new Error("not found on this device"); const r = await office.officeBlob(full); return { blob: new Blob([r.blob], { type: { docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation" }[r.name.split(".").pop()] || "application/octet-stream" }), name: r.name }; }) })),
        ...scans.map((d) => ({ at: d.updated, el: line(d.title, `PDF · ${d.pages.length} page${d.pages.length === 1 ? "" : "s"} · ${day(d.updated)}`, "scan", async () => { const { toPdf, safeName } = await import("../docs/engine.js"), bytes = await toPdf(S, d, { quality: "standard" }); return { blob: new Blob([bytes], { type: "application/pdf" }), name: `${safeName(d.title)}.pdf` }; }) }))].sort((a, b) => (b.at || 0) - (a.at || 0));
      ul.replaceChildren(...(items.length ? items.map((x) => x.el) : [h("li", { class: "muted" }, "No documents yet. Make one in Simrah Docs, Write, Sheets or Slides and it will show here.")]));
    })(); return h("div", { class: "stack" }, ul);
  });
  /* money from the Simrah wallet, to one person (in a group, to the member chosen) */
  const sendMoney = async () => {
    let to = t0().person || t0().other; if (group) { const { pick } = await import("./kit.js"), p = await pick("Send money to", people, { ok: "Next", max: 1 }); if (!p) return; to = people.find((x) => x.id === p[0]); }
    sheet(`Send money to ${to.name}`, (close) => {
      const amt = h("input", { class: "input", type: "number", inputmode: "numeric", min: 50, step: 50, placeholder: "Amount in ₦", "aria-label": "Amount in naira" }), note = h("input", { class: "input", maxlength: 120, placeholder: "What it's for (optional)", "aria-label": "Note" }), pin = h("input", { class: "input", type: "password", inputmode: "numeric", autocomplete: "off", maxlength: 6, placeholder: "Wallet PIN", "aria-label": "Wallet PIN" });
      const btn = h("button", { class: "btn", type: "button", onclick: async () => { const amount = Math.round(Number(amt.value)); if (!(amount > 0)) return toast("Type how much to send."); if (!/^\d{4,6}$/.test(pin.value)) return toast("Type your 4 to 6 digit wallet PIN."); btn.disabled = true; try { const r = await api.post(`${M}/${id}/money`, { amount, note: note.value.trim(), pin: pin.value, ...(group ? { to: to.id } : {}) }); close(); add(r.message); toast(`₦${amount.toLocaleString("en-NG")} sent. Your balance: ₦${Number(r.balance).toLocaleString("en-NG")}`); } catch (e) { btn.disabled = false; pin.value = ""; toast(e.message); } } }, icon("send"), "Send");
      setTimeout(() => amt.focus(), 50); return h("div", { class: "stack msg-pay" }, amt, note, pin, btn, h("small", { class: "muted" }, "From your Simrah wallet. ", h("a", { href: "/wallet", "data-link": "", onclick: () => close() }, "Open Wallet"), " to top up or set your PIN."));
    });
  };
  const stickers = () => sheet("Simrah stickers", (close) => h("div", { class: "msg-stk-grid" }, STICKERS.map((st) => h("button", { type: "button", title: st.text, "aria-label": `Send the sticker: ${st.text}`, onclick: async () => { close(); try { add((await api.post(`${M}/${id}`, { sticker: st.id })).message); } catch (e) { toast(e.message); } } }, h("img", { src: stickerUrl(st.id), alt: "", width: 96, height: 96, loading: "lazy" })))), { cls: "msg-stk-sheet" });
  const share = () => sheet("Share or send", (close) => { const g = (ic, label, fn, show = true) => (show ? h("button", { type: "button", class: "sx-tile", onclick: () => { close(); Promise.resolve(fn()).catch((e) => toast(e.message)); } }, h("span", null, typeof ic === "string" && ic.length > 2 && !/\p{Extended_Pictographic}/u.test(ic) ? icon(ic) : ic), label) : null), files = list?.files !== false;
    return h("div", { class: "sx-tiles" }, g("image", "Photo or file", () => picker.click(), files), g("camera", "Camera", () => cam.click(), files), g("file", "Simrah Docs", fromDocs, files), g(h("img", { src: "/brand/portrait-circle-160.png?v=6", alt: "" }), "Stickers", stickers), g("puzzle", "Do together", () => appsSheet({ t: t0(), other: group ? { id: "", name: t0().group.title, team: false } : { ...person(), team: t0().person ? false : team }, placeIn: add })), g("₦", "Money", sendMoney, !team || !!t0().person), g("checks", "Poll", () => pollSheet(C)), g("calendar", "Event", () => eventSheet(C)), g("📍", "Location", () => locationSheet(C)), g("user", "Contact", () => contactSheet(C)), g("clock", "Send later", () => laterSheet(C))); });

  /* voice notes: tap to record, pause, listen back, then send */
  const sendBtn = h("button", { class: "btn msg-sendbtn", type: "submit", "aria-label": "Send" }, icon("send")), micBtn = h("button", { class: "btn msg-mic", type: "button", "aria-label": "Record a voice note", title: "Record a voice note", onclick: () => startRec() }, icon("mic"));
  const emoBtn = h("button", { class: "icon-btn sx-emobtn", type: "button", "aria-label": "Emoji", onclick: () => { if (!emo.firstChild) emo.append(emojiPanel(insert)); emo.hidden = !emo.hidden; if (!emo.hidden) ta.blur(); } }, icon("smile"));
  const plus = h("button", { class: "icon-btn msg-plus", type: "button", "aria-label": "Share or send", title: "Photo, file, poll, location, sticker or money", onclick: share }, icon("plus")), helper = h("button", { class: "icon-btn sx-simrah", type: "button", "aria-label": "Ask Simrah about this chat", title: "Ask Simrah", onclick: () => simrahSheet(C) }, icon("sparkle"));
  const form = h("form", { class: "msg-send", onsubmit: (e) => { e.preventDefault(); if (rec) return stopRec(true); send(); } }, picker, cam, plus, h("div", { class: "sx-field" }, emoBtn, ta, helper), micBtn, sendBtn);
  const sync = () => { const text = !!ta.value.trim(), voice = list?.files !== false && typeof MediaRecorder === "function" && !!navigator.mediaDevices?.getUserMedia; micBtn.hidden = !voice || text || !!rec || !!editing; sendBtn.hidden = voice && !text && !rec && !editing; };
  const stopRec = (ok, once = false) => { if (rec) { rec.ok = ok; rec.once = once; try { rec.mr.stop(); } catch { /* already stopped */ } } };
  let asking = false;
  async function startRec() {
    if (rec || asking) return; asking = true; // a second tap while the permission box is open must not start a second recorder
    let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { asking = false; sync(); return toast("Allow the microphone in your browser to record a voice note."); } asking = false; if (stopped) return stream.getTracks().forEach((x) => x.stop());
    const mt = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((x) => MediaRecorder.isTypeSupported?.(x)) || "", mr = new MediaRecorder(stream, { ...(mt ? { mimeType: mt } : {}), audioBitsPerSecond: 32000 }), chunks = [], label = h("b", null, "0:00"); let ms = 0, last = Date.now(), once = false;
    const pause = h("button", { class: "icon-btn", type: "button", "aria-label": "Pause", onclick: () => { if (mr.state === "recording") { mr.pause(); pause.replaceChildren(icon("mic")); pause.setAttribute("aria-label", "Carry on recording"); what.textContent = "Paused"; } else { mr.resume(); last = Date.now(); pause.replaceChildren(icon("pause")); pause.setAttribute("aria-label", "Pause"); what.textContent = "Recording…"; } } }, icon("pause")), what = h("span", { class: "grow muted" }, "Recording…"), one = h("button", { class: "icon-btn", type: "button", "aria-pressed": "false", "aria-label": "Can be played once", title: "Can be played once", onclick: () => { once = !once; one.setAttribute("aria-pressed", String(once)); toast(once ? "They can play this one time" : "They can play this any time"); } }, icon("eye"));
    const rbar = h("div", { class: "msg-rec" }, h("i", { "aria-hidden": "true" }), label, what, mr.pause ? pause : null, one, h("button", { class: "btn ghost small", type: "button", onclick: () => stopRec(false) }, "Cancel")); rec = { mr, ok: true }; form.classList.add("recording"); form.prepend(rbar); sync(); tell("recording");
    const tm = setInterval(() => { if (mr.state === "recording") ms += Date.now() - last; last = Date.now(); label.textContent = clock(ms / 1000); if (Math.floor(ms / 1000) % 5 === 0 && Date.now() - lastTyping > 4000) tell("recording"); if (ms >= 600_000) stopRec(true); }, 300);
    mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const clean = () => { clearInterval(tm); stream.getTracks().forEach((x) => x.stop()); rec = null; rbar.remove(); form.classList.remove("recording"); sync(); };
    mr.onstop = () => { const ok = rec?.ok; clean(); if (!ok || !chunks.length || ms < 600) return tell(""); const type = (mr.mimeType || mt || "audio/webm").split(";")[0], ext = /mp4/.test(type) ? "m4a" : /ogg/.test(type) ? "ogg" : "webm"; upload(new File([new Blob(chunks, { type })], `voice-note.${ext}`, { type }), undefined, { secs: Math.round(ms / 1000), once }); };
    mr.onerror = () => stopRec(false); try { mr.start(); } catch { clean(); toast("This phone couldn't start recording."); }
  }
  const vis = () => { if (document.hidden && rec) stopRec(false); else { sync(); if (!document.hidden) pull(); } }; document.addEventListener("visibilitychange", vis);

  /* ---------------- keeping up ---------------- */
  let pulling = false, again = false;
  async function pull(whole = false) {
    if (pulling) { again = true; return; } pulling = true;
    try {
      const newest = conv.messages.filter((m) => !m.pending && !m.failed).at(-1)?.at || "", r = await api.get(`${M}/${encodeURIComponent(id)}?after=${encodeURIComponent(newest)}&since=${encodeURIComponent(since)}`, { quiet: true, noOffline: true }); if (stopped) return;
      since = r.now; const was = t0().group?.members; conv.thread = r.thread; typing = r.typing || [];
      for (const m of r.messages) { const g = m.cid && conv.messages.find((x) => x.id === m.cid); if (g) swap(g.id, m); else add(m); } for (const m of r.changed) patch(m);
      for (const m of conv.messages) if (m.mine && !m.pending && !m.sys && ((r.peerRead >= m.at && !m.read) || (r.peerGot >= m.at && !m.got && !m.read))) { m.read = !!r.peerRead && r.peerRead >= m.at; m.got = true; nodes.get(m.id)?.querySelector(".msg-tick")?.replaceWith(tick(m)); }
      for (const m of [...conv.messages]) if (m.expires && m.expires <= r.now) drop(m.id);
      if (whole || was !== t0().group?.members) people = await peopleOf(t0()); top(); lay(); if (r.messages.some((m) => !m.mine)) changed({ read: true }); if (waiting().length) push();
    } catch (e) { if (e.status === 404 || e.status === 423) { if (!stopped) gone(e); } } finally { pulling = false; if (again && !stopped) { again = false; setTimeout(pull, 60); } }
  }
  const loop = () => { clearTimeout(timer); if (!stopped) timer = setTimeout(async () => { if (!document.hidden) await pull(); loop(); }, 4000); };
  const nudge = (e) => { if (e.detail?.thread !== id) return; if (e.detail.sent) { if (e.detail.sent.cid) swap(e.detail.sent.cid, e.detail.sent); } else if (!document.hidden) pull(); }; window.addEventListener("simrah-msg", nudge);

  const shut = h("div", { class: "sx-shut" }), foot = h("div", { class: "sx-foot" }, hints, bar, form, emo, shut);
  function lay() { const ok = canSend(), t = t0(); form.hidden = !ok; shut.hidden = ok; if (!ok) shut.replaceChildren(t.blocked ? h("button", { type: "button", class: "btn soft", onclick: block }, `Unblock ${t.other.name} to send a message`) : h("span", null, "Only admins can send messages here")); }
  const tip = touchy() && !localStorage.getItem("simchat.tip") ? h("div", { class: "sx-tip" }, h("span", { class: "grow" }, "Hold a message to react, reply, forward, translate and more. Swipe it right to reply."), h("button", { type: "button", class: "icon-btn", "aria-label": "Close", onclick: () => { localStorage.setItem("simchat.tip", "1"); tip.remove(); } }, icon("x"))) : null;
  const out = h("section", { class: "msg-conv" }, head, live, pins, tip, h("div", { class: "sx-mid" }, box, down), foot);
  if (!phone()) { out.addEventListener("dragover", (e) => { if (canSend() && list?.files !== false) e.preventDefault(); }); out.addEventListener("drop", (e) => { const f = [...(e.dataTransfer?.files || [])]; if (f.length && canSend() && list?.files !== false) { e.preventDefault(); preview(f); } }); }
  fill(); for (const x of waiting()) if (x.thread === id) add(ghost(x)); top(); lay(); setText(drafts()[id] || ""); push(); loop();
  requestAnimationFrame(() => { if (jump) return goTo(jump); const n = box.querySelector(".sx-new"); if (n) n.scrollIntoView({ block: "center" }); else bottom(); });
  // on a phone the conversation fills the screen and follows the keyboard, so the message box always stays in view
  document.documentElement.classList.toggle("msg-full", phone()); const vv = window.visualViewport; let unfit = () => {};
  if (vv && phone()) { let last = 0; const fit = () => { const n = near() || vv.height < last; last = vv.height; out.style.height = `${vv.height}px`; out.style.top = `${vv.offsetTop}px`; if (n && document.activeElement === ta) bottom(); }; vv.addEventListener("resize", fit); vv.addEventListener("scroll", fit); requestAnimationFrame(fit); unfit = () => { vv.removeEventListener("resize", fit); vv.removeEventListener("scroll", fit); }; }
  return { el: out, id, stop: () => { stopped = true; clearTimeout(timer); if (rec) stopRec(false); unfit(); window.removeEventListener("simrah-msg", nudge); document.removeEventListener("visibilitychange", vis); document.documentElement.classList.remove("msg-full"); } };
}
