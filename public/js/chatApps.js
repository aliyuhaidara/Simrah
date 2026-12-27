// v2.90.4 Simchat apps (a new file, so an older copy of the app can never mix with it): "Do together" from a conversation.
// Play a live game, challenge someone, study together, listen/read/recite the Qur'an together, share a card, or share any
// Simrah page. Each choice puts a card in the conversation (server: src/simRooms.js) that opens the activity for both people.
import { api } from "./api.js";
import { state, go } from "./main.js";
import { h, icon, sheet, toast } from "./ui.js";
import { SURAHS } from "./deen/quran.js";

const css = () => { if (!document.getElementById("simchat-style")) document.head.append(h("link", { id: "simchat-style", rel: "stylesheet", href: "/css/simchat.css?v=2.90.4" })); };

/** The card shown in the conversation for an invite (game, challenge, room, shared page). */
export function inviteCard(f, m) {
  css();
  const verb = { game: m?.mine ? "Open" : "Join", challenge: m?.mine ? "Open" : "Play", quran: "Open room", study: "Open room", link: "Open" }[f.app] || "Open";
  const ic = { game: "puzzle", challenge: "trophy", quran: "quran", study: "book", link: "link" }[f.app] || "sparkle";
  return h("div", { class: `sc-card ${f.app}` },
    h("span", { class: "sc-ic" }, icon(ic)),
    h("span", { class: "grow" }, h("b", null, f.title), h("small", null, f.sub || "")),
    h("button", { type: "button", class: "sc-go", onclick: () => go(f.path) }, /^\/games\/live\//.test(f.path || "") ? "Join" : /^\/games\/challenge\//.test(f.path || "") ? "Play" : verb));
}

const post = (threadId, body) => api.post(`/api/messages/${encodeURIComponent(threadId)}/invite`, body);

/** The "Do together" sheet. `placeIn(message)` adds the card to the open conversation. */
export function appsSheet({ t, other, placeIn }) {
  css();
  const who = t.person ? t.person.name : other.name;
  const peerId = other.team ? "" : other.id;
  const run = async (close, body, then) => {
    try { const r = await post(t.id, body); close?.(); placeIn(r.message); then?.(r); } catch (e) { toast(e.message); }
  };

  const gamePicker = async () => {
    const { GAMES, TABLE_IDS } = await import("./games/list.js");
    sheet("Play together", (close) => {
    const live = [...TABLE_IDS, "trivia", "quickmaths", "memory", "word"].map((id) => GAMES.find((g) => g.id === id)).filter(Boolean);
    return h("div", { class: "sc-list" }, h("p", { class: "muted small" }, `${who} gets a card to join. Board games are checked by the server, so nobody can cheat.`),
      ...live.map((g) => h("button", { type: "button", class: "sc-opt", onclick: () => run(close, { app: "game", game: g.id }, (r) => go(`/games/live/${r.code}`)) },
        h("span", { class: "sc-mark" }, g.mark || g.name.slice(0, 2)), h("span", { class: "grow" }, h("b", null, g.name), h("small", null, g.blurb || (g.table ? "Live, take turns" : "Live race: same puzzle, best score wins"))))));
    });
  };

  const challengePicker = async () => {
    const { GAMES, TABLE_IDS } = await import("./games/list.js");
    sheet("Challenge", (close) => {
    const ids = ["trivia", "quickmaths", "memory", "word", "schulte", "sudoku", "sequence", "colour"];
    const list = ids.map((id) => GAMES.find((g) => g.id === id)).filter((g) => g && !TABLE_IDS.includes(g.id));
    return h("div", { class: "sc-list" }, h("p", { class: "muted small" }, `Play it first. When you finish, your score goes to ${who} as a challenge: same puzzle, their turn.`),
      ...list.map((g) => h("button", { type: "button", class: "sc-opt", onclick: () => {
        try { sessionStorage.setItem("simchat.challenge", JSON.stringify({ thread: t.id, to: peerId, at: Date.now() })); } catch { /* private window */ }
        close(); go(`/games/play/${g.id}`);
      } }, h("span", { class: "sc-mark" }, g.mark || g.name.slice(0, 2)), h("span", { class: "grow" }, h("b", null, g.name), h("small", null, g.blurb || "")))));
    });
  };

  const studyMaker = () => sheet("Study together", (close) => {
    const topic = h("input", { class: "input", maxlength: 80, placeholder: "What are you studying? (optional)", "aria-label": "Topic" });
    const mins = h("select", { class: "input", "aria-label": "Focus length" }, ...[15, 25, 45, 60].map((n) => h("option", { value: n, selected: n === 25 || null }, `${n}-minute focus rounds`)));
    return h("div", { class: "stack" }, h("p", { class: "muted small" }, `One timer for both of you. Each person sets a task and ticks it off, and you can quiz each other from inside the room.`), topic, mins,
      h("button", { class: "btn block", type: "button", onclick: () => run(close, { app: "study", topic: topic.value, mins: Number(mins.value) }, (r) => go(`/room/${r.room}`)) }, icon("book"), "Open the study room"));
  });

  const quranMaker = () => sheet("Qur'an together", (close) => {
    const surah = h("select", { class: "input", "aria-label": "Surah" }, ...SURAHS.map((s, i) => h("option", { value: i + 1 }, `${i + 1}. ${s.name} · ${s.ar}`)));
    let mode = "listen";
    const modes = [["listen", "Listen together", "The same recitation plays on both phones, ayah by ayah."], ["read", "Read together", "One shared place in the surah. Move on when you both have read it."], ["recite", "Take turns reciting", "You recite one ayah, they recite the next."], ["together", "Recite or read together", "Everyone recites or reads the same ayah aloud at the same time."]];
    const box = h("div", { class: "sc-modes", role: "radiogroup", "aria-label": "How" });
    const paint = () => box.replaceChildren(...modes.map(([id, name, sub]) => h("button", { type: "button", role: "radio", "aria-checked": String(mode === id), class: `sc-mode${mode === id ? " on" : ""}`, onclick: () => { mode = id; paint(); } }, h("b", null, name), h("small", null, sub))));
    paint();
    return h("div", { class: "stack" }, surah, box,
      h("button", { class: "btn block", type: "button", onclick: () => run(close, { app: "quran", surah: Number(surah.value), mode }, (r) => go(`/room/${r.room}`)) }, icon("quran"), "Open the Qur'an room"));
  });

  const PAGES = [["Qur'an", "/deen/quran", "quran"], ["Brain games", "/games", "puzzle"], ["Azkar", "/deen/azkar/morning", "beads"], ["Simrah AI", "/chat", "sparkle"], ["Study packs", "/new", "book"], ["Simrah Docs", "/docs", "file"], ["Library", "/library", "library"], ["Prayer times", "/deen", "mosque"], ["Business", "/business", "briefcase"], ["Learning skills", "/skill-hub", "cap"]];
  const pagePicker = () => sheet("Share something from Simrah", (close) => h("div", { class: "sc-list" }, h("p", { class: "muted small" }, `${who} gets a card that opens it.`),
    ...PAGES.map(([label, path, ic]) => h("button", { type: "button", class: "sc-opt", onclick: () => run(close, { app: "link", path, label: `Open ${label}`, icon: ic }) }, h("span", { class: "sc-mark" }, icon(ic)), h("span", { class: "grow" }, h("b", null, label))))));

  const cardMaker = () => sheet("Share a card", (close) => {
    const PRESETS = [["🔥", "My study streak", "Keeping it going with Simrah."], ["🎉", "Well done!", "So proud of how far you've come."], ["🕌", "Jumu'ah Mubarak", "May Allah accept from us all."], ["🌙", "Ramadan Mubarak", "May it be a month of mercy."], ["🍀", "Good luck!", "You've got this. I'm rooting for you."], ["🏆", "I beat my best", "New personal best on Simrah."]];
    let emoji = "🔥";
    const title = h("input", { class: "input", maxlength: 40, value: PRESETS[0][1], "aria-label": "Title" }), text = h("input", { class: "input", maxlength: 90, value: PRESETS[0][2], "aria-label": "Message" });
    const row = h("div", { class: "sc-presets" }, ...PRESETS.map(([e, ti, tx]) => h("button", { type: "button", class: "sc-preset", "aria-label": ti, onclick: () => { emoji = e; title.value = ti; text.value = tx; row.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.textContent === e)); } }, e)));
    row.firstChild.classList.add("on");
    const btn = h("button", { class: "btn block", type: "button", onclick: async () => {
      btn.disabled = true;
      try {
        const { badgeCard } = await import("./share-card.js");
        const blob = await badgeCard({ emoji, title: title.value.trim() || "Simrah", text: text.value.trim(), name: (state.user?.name || "").split(" ")[0], kicker: "From Simrah" });
        const r = await api.put(`/api/messages/${encodeURIComponent(t.id)}/file?name=${encodeURIComponent("simrah-card.png")}`, blob, { quiet: true, headers: { "content-type": "image/png" } });
        close(); placeIn(r.message);
      } catch (e) { btn.disabled = false; toast(e.message || "The card couldn't be sent."); }
    } }, icon("send"), `Send to ${who}`);
    return h("div", { class: "stack" }, row, title, text, btn);
  });

  const opt = (ic, label, sub, fn) => h("button", { class: "msg-plus-opt", type: "button", onclick: fn }, h("span", { class: "msg-plus-ic" }, icon(ic)), h("span", { class: "grow" }, h("b", null, label), h("small", null, sub)));
  return sheet("Do something together", (close) => h("div", { class: "msg-plus-list" },
    opt("puzzle", "Play a game", "Chess, Ludo, Draughts, Whot, Ayo and quick races", () => { close(); gamePicker(); }),
    opt("trophy", "Challenge", `Beat my score: the same puzzle for ${who}`, () => { close(); challengePicker(); }),
    opt("book", "Study together", "One focus timer, shared tasks, quiz each other", () => { close(); studyMaker(); }),
    opt("quran", "Qur'an together", "Listen, read or recite ayah by ayah, in sync", () => { close(); quranMaker(); }),
    opt("image", "Share a card", "A picture card: streak, well done, Jumu'ah Mubarak…", () => { close(); cardMaker(); }),
    opt("link", "Share a page", "Send any part of Simrah as a tap-to-open card", () => { close(); pagePicker(); })));
}

/** After a Brain Games challenge was made, send it into the conversation it was started from (see views/games.js). */
export async function sendPendingChallenge(code) {
  let p = null;
  try { p = JSON.parse(sessionStorage.getItem("simchat.challenge") || "null"); } catch { /* none */ }
  if (!p || Date.now() - p.at > 3 * 3600_000) return false;
  try { await post(p.thread, { app: "challenge", code }); sessionStorage.removeItem("simchat.challenge"); toast("Challenge sent in Simchat."); return p.thread; } catch (e) { toast(e.message); return false; }
}
export const pendingChallenge = () => { try { const p = JSON.parse(sessionStorage.getItem("simchat.challenge") || "null"); return p && Date.now() - p.at < 3 * 3600_000 ? p : null; } catch { return null; } };

/**
 * v2.90.4 "Send in Simchat": pick a conversation and drop a Join card into it. Opening the card joins the live session
 * directly (the page joins on open), so nobody has to type a code. `path` is an app page like /games/live/UJQ37.
 */
export async function sendInSimchat({ label, path, text = "", icon: ic = "puzzle" }) {
  css();
  if (!document.getElementById("maps-style")) document.head.append(h("link", { id: "maps-style", rel: "stylesheet", href: "/css/maps.css?v=2.90.4" }));
  let data;
  try { data = await api.get("/api/messages", { quiet: true }); } catch (e) { return toast(e.message || "Simchat isn't available."); }
  const threads = (data.threads || []).filter((t) => !t.other?.team);
  sheet("Send in Simchat", (close) => h("div", { class: "stack" },
    h("p", { class: "muted small" }, "They get a card with a Join button. Tapping it opens the session and puts them straight in."),
    threads.length ? h("ul", { class: "mp-list" }, ...threads.slice(0, 40).map((t) => h("li", null, h("button", { type: "button", onclick: async () => {
      try { await post(t.id, { app: "link", path, label, icon: ic, text }); close(); toast(`Sent to ${t.other.name}`); } catch (e) { toast(e.message); }
    } }, h("b", null, t.other.name))))) : h("p", { class: "muted" }, "You have no conversations yet. Start one in Simchat, then send the invitation."),
    h("a", { class: "btn ghost", href: "/messages", "data-link": "", onclick: close }, "Open Simchat")));
}
