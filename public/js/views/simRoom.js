// v2.90.4 A shared room opened from a Simchat conversation: the Qur'an together (listen, read or recite, ayah by ayah) or
// studying together (one timer, each person's task). The phones ask the server every two seconds; the room is a small
// shared state, so nothing needs a socket and it works on any connection.
import { api } from "../api.js";
import { state, go } from "../main.js";
import { h, icon, toast } from "../ui.js";
import { SURAHS, globalAyah } from "../deen/quran.js";
import { ayahFile } from "../deen/reciters.js";
import { allReciters, reciterById } from "../deen/reciterMoods.js";
import { tone } from "../games/engine.js";

const first = (n) => String(n || "Someone").split(/\s+/)[0];
const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

export async function simRoom({ main, setTitle, params, onCleanup }) {
  if (!document.getElementById("simchat-style")) document.head.append(h("link", { id: "simchat-style", rel: "stylesheet", href: "/css/simchat.css?v=2.90.4" }));
  setTitle("Together", "/messages");
  main.className = "main sc-room-page";
  let room, dead = false, timer = null, offset = 0, busy = false;
  try { room = await api.get(`/api/rooms/${encodeURIComponent(params.id)}`); }
  catch (e) { main.replaceChildren(h("div", { class: "card stack" }, h("h2", null, "This room has closed"), h("p", { class: "muted" }, e.message), h("a", { class: "btn", href: "/messages", "data-link": "" }, "Back to Simchat"))); return; }
  offset = room.now - Date.now();
  const root = h("div", { class: "sc-room" });
  main.replaceChildren(root);
  let draw = () => {}, tickFn = null, audio = null, ayahsOf = new Map(), loadingSurah = 0, wasAyah = 0, blockedAudio = false;
  const names = () => (room.app === "quran" ? room.state.names || {} : Object.fromEntries(Object.entries(room.state.members || {}).map(([id, m]) => [id, m.name])));
  const members = () => (room.app === "quran" ? room.state.order || [] : Object.keys(room.state.members || {}));
  const presence = () => h("div", { class: "sc-people" }, ...members().map((id) => h("span", { class: `sc-p${room.here?.[id] || id === room.me ? " on" : ""}` }, h("i"), id === room.me ? "You" : first(names()[id]))));

  const act = async (b) => {
    try { const r = await api.post(`/api/rooms/${encodeURIComponent(room.id)}`, b, { quiet: true }); apply(r); }
    catch (e) { toast(e.message); }
  };
  function apply(r) {
    if (r.same) { room.here = r.here; offset = r.now - Date.now(); if (room.app === "study") paintPresence(); return; }
    offset = r.now - Date.now(); room = r;
    // never redraw under someone who is typing their task: it is drawn once they leave the box
    const typing = root.contains(document.activeElement) && document.activeElement.tagName === "INPUT";
    if (typing) { later = true; return; }
    draw();
  }
  let later = false;
  document.addEventListener("focusout", () => setTimeout(() => { if (later && document.body.contains(root) && !(root.contains(document.activeElement) && document.activeElement.tagName === "INPUT")) { later = false; draw(); } }, 150));
  async function poll() {
    clearTimeout(timer);
    if (dead) return;
    timer = setTimeout(async () => {
      if (!document.body.contains(root)) return;
      if (!document.hidden && !busy) { busy = true; try { apply(await api.get(`/api/rooms/${encodeURIComponent(room.id)}?v=${room.v}`, { quiet: true })); } catch { /* try again */ } busy = false; }
      poll();
    }, 2000);
  }
  onCleanup?.(() => { dead = true; clearTimeout(timer); if (tickFn) clearInterval(tickFn); try { audio?.pause(); audio = null; } catch { /* gone */ } });
  const back = h("a", { class: "icon-btn", href: `/messages/${room.thread}`, "data-link": "", "aria-label": "Back to the conversation" }, icon("back"));
  const paintPresence = () => { const o = root.querySelector(".sc-people"); if (o) o.replaceWith(presence()); };

  /* ------------------------------ Qur'an together ------------------------------ */
  async function surahText(n) {
    if (ayahsOf.has(n)) return ayahsOf.get(n);
    try { const r = await api.get(`/api/deen/quran/${n}`); const m = new Map(r.ayahs.map((a) => [a.a, a])); ayahsOf.set(n, m); return m; } catch { return new Map(); }
  }
  function quranRoom() {
    const S = room.state, meta = SURAHS[S.surah - 1], total = meta.ayahs;
    const turn = (S.order || [room.me])[(S.ayah - 1) % Math.max(1, (S.order || []).length)];
    const myTurn = turn === room.me;
    if (!ayahsOf.has(S.surah) && loadingSurah !== S.surah) { loadingSurah = S.surah; surahText(S.surah).then(() => { if (!dead && room.state.surah === S.surah) draw(); }); }
    const text = ayahsOf.get(S.surah);
    const line = (a, cls) => (a >= 1 && a <= total ? h("p", { class: `sc-ay ${cls}`, lang: "ar", dir: "rtl" }, text?.get(a)?.ar || "…") : h("p", { class: `sc-ay ${cls}` }));
    const cur = text?.get(S.ayah);
    const modeBtn = (id, label) => h("button", { type: "button", class: `sc-chip${S.mode === id ? " on" : ""}`, onclick: () => act({ action: "mode", mode: id }) }, label);
    const surahSel = h("select", { class: "sc-sel", "aria-label": "Surah", onchange: (e) => act({ action: "surah", surah: Number(e.target.value) }) }, ...SURAHS.map((s, i) => h("option", { value: i + 1, selected: i + 1 === S.surah || null }, `${i + 1}. ${s.name}`)));
    const ayahRecs = allReciters().filter((r) => r.mode === "ayah");
    const recSel = h("select", { class: "sc-sel", "aria-label": "Reciter", onchange: (e) => act({ action: "reciter", reciter: e.target.value }) }, ...ayahRecs.slice(0, 80).map((r) => h("option", { value: r.id, selected: r.id === (S.reciter || "ar.alafasy") || null }, r.name)));
    const banner = S.mode === "recite"
      ? h("div", { class: `sc-turn${myTurn ? " me" : ""}` }, myTurn ? "Your turn: recite this ayah aloud" : `${first(names()[turn])}'s turn to recite`)
      : S.mode === "together" ? h("div", { class: "sc-turn me" }, "Everyone recite or read this ayah aloud now, together")
      : S.mode === "read" ? h("div", { class: "sc-turn" }, "Read it together, then move on") : h("div", { class: "sc-turn" }, S.playing ? "Playing on both phones" : "Press play: it plays on both phones");
    const controls = h("div", { class: "sc-ctl" },
      h("button", { type: "button", class: "sc-cbtn", "aria-label": "Previous ayah", onclick: () => act({ action: "back" }) }, icon("skipprev")),
      S.mode === "listen"
        ? h("button", { type: "button", class: "sc-cbtn big", "aria-label": S.playing ? "Pause" : "Play", onclick: () => { blockedAudio = false; act({ action: "play", playing: !S.playing }); } }, icon(S.playing ? "pause" : "play"))
        : S.mode === "together"
          ? h("button", { type: "button", class: "sc-cbtn big wide", onclick: () => act({ action: "advance", from: S.ayah }) }, icon("check"), "Next ayah (all together)")
        : S.mode === "recite"
          ? h("button", { type: "button", class: "sc-cbtn big wide", disabled: !myTurn || null, onclick: () => act({ action: "advance", from: S.ayah }) }, icon("check"), myTurn ? "I've recited it" : "Waiting…")
          : h("button", { type: "button", class: "sc-cbtn big wide", onclick: () => act({ action: "advance", from: S.ayah }) }, "Next ayah", icon("next")),
      h("button", { type: "button", class: "sc-cbtn", "aria-label": "Next ayah", onclick: () => act({ action: "advance", from: S.ayah }) }, icon("skipnext")));
    root.replaceChildren(
      h("header", { class: "sc-head" }, back, h("span", { class: "grow" }, h("b", { lang: "ar" }, meta.ar), h("small", null, `${meta.name} · ayah ${S.ayah} of ${total}`)), presence()),
      h("div", { class: "sc-modes-row", role: "tablist" }, modeBtn("listen", "Listen"), modeBtn("read", "Read"), modeBtn("recite", "Turns"), modeBtn("together", "Together")),
      banner,
      h("div", { class: "sc-stage" }, line(S.ayah - 1, "dim"), line(S.ayah, "cur"), cur?.en ? h("p", { class: "sc-tr" }, cur.en) : null, line(S.ayah + 1, "dim")),
      h("div", { class: "sc-bar" }, h("i", { style: { width: `${(S.ayah / total) * 100}%` } })),
      S.done ? h("p", { class: "sc-done" }, "You finished the surah together. May Allah accept it from you both.") : null,
      controls,
      h("div", { class: "sc-pickers" }, surahSel, recSel),
      blockedAudio ? h("button", { type: "button", class: "btn block", onclick: () => { blockedAudio = false; syncAudio(); } }, icon("speaker"), "Tap to hear the recitation on this phone") : null);
    syncAudio();
  }
  function syncAudio() {
    const S = room.state;
    if (room.app !== "quran") return;
    const want = S.mode === "listen" && S.playing;
    if (!want) { if (audio) { audio.pause(); } wasAyah = 0; return; }
    if (!audio) {
      audio = new Audio(); audio.preload = "auto";
      audio.addEventListener("ended", () => { const from = Number(audio.dataset.ayah); if (from) act({ action: "advance", from }); });
      audio.addEventListener("error", () => { const r = reciterById("ar.alafasy"); if (audio.dataset.fb || !r) return; audio.dataset.fb = "1"; audio.src = ayahFile(r, { g: globalAyah(S.surah, S.ayah), surah: S.surah, ayah: S.ayah }); audio.play().catch(() => {}); });
    }
    const key = `${S.surah}:${S.ayah}:${S.reciter}`;
    if (audio.dataset.key !== key) {
      let r = reciterById(S.reciter || "ar.alafasy"); if (!r || r.mode !== "ayah") r = reciterById("ar.alafasy");
      audio.dataset.key = key; audio.dataset.ayah = String(S.ayah); delete audio.dataset.fb;
      audio.src = ayahFile(r, { g: globalAyah(S.surah, S.ayah), surah: S.surah, ayah: S.ayah });
    }
    audio.play().catch(() => { blockedAudio = true; const b = root.querySelector(".sc-pickers"); if (b && !root.querySelector(".sc-unblock")) b.after(h("button", { type: "button", class: "btn block sc-unblock", onclick: () => { blockedAudio = false; root.querySelector(".sc-unblock")?.remove(); audio.play().catch(() => {}); } }, icon("speaker"), "Tap to hear the recitation on this phone")); });
  }

  /* -------------------------------- Study together -------------------------------- */
  function studyRoom() {
    const S = room.state, me = S.members?.[room.me] || { task: "", done: false };
    const left = () => (S.phase === "idle" ? 0 : S.start + S.mins * 60_000 - (Date.now() + offset));
    const clockEl = h("b", { class: "sc-clock" }, S.phase === "idle" ? `${S.mins}:00` : mmss(left()));
    const ring = h("div", { class: `sc-ring ${S.phase}` }, clockEl, h("small", null, S.phase === "focus" ? "Focus" : S.phase === "break" ? "Break" : "Ready"));
    const start = (phase, mins) => act({ action: "start", phase, mins });
    const task = h("input", { class: "input", maxlength: 80, placeholder: "What will you do this round?", value: me.task || "", "aria-label": "Your task" });
    let saved = me.task || "";
    task.addEventListener("change", () => { if (task.value !== saved) { saved = task.value; act({ action: "task", text: task.value }); } });
    const list = h("ul", { class: "sc-members" }, ...members().map((id) => { const m = S.members[id]; return h("li", { class: m.done ? "done" : "" }, h("span", { class: `sc-p${room.here?.[id] || id === room.me ? " on" : ""}` }, h("i"), id === room.me ? "You" : first(m.name)), h("span", { class: "grow" }, m.task || h("em", { class: "muted" }, "No task yet")), m.done ? icon("check") : null); }));
    root.replaceChildren(
      h("header", { class: "sc-head" }, back, h("span", { class: "grow" }, h("b", null, S.topic || "Study together"), h("small", null, `${S.rounds || 0} round${S.rounds === 1 ? "" : "s"} finished`)), presence()),
      ring,
      h("div", { class: "sc-actions" },
        S.phase === "idle"
          ? h("button", { type: "button", class: "btn", onclick: () => start("focus", S.mins) }, icon("play"), `Start ${S.mins} min focus`)
          : h("button", { type: "button", class: "btn ghost", onclick: () => act({ action: "stop" }) }, icon("stop"), "Stop"),
        S.phase !== "break" ? h("button", { type: "button", class: "btn soft", onclick: () => start("break", 5) }, "5 min break") : h("button", { type: "button", class: "btn soft", onclick: () => start("focus", S.mins) }, "Back to focus")),
      h("section", { class: "sc-sec" }, h("h3", null, "Tasks"), task, list,
        h("button", { type: "button", class: `btn ${me.done ? "soft" : ""} block`, onclick: () => act({ action: "done", done: !me.done }) }, icon("check"), me.done ? "Undo: I'm not done" : "I'm done with my task")),
      h("section", { class: "sc-sec" }, h("h3", null, "Quiz each other"), h("p", { class: "muted small" }, "A live Trivia race: the same questions for both of you, the best score wins."),
        h("button", { type: "button", class: "btn soft block", onclick: async () => { try { const r = await api.post(`/api/messages/${encodeURIComponent(room.thread)}/invite`, { app: "game", game: "trivia" }); go(`/games/live/${r.code}`); } catch (e) { toast(e.message); } } }, icon("puzzle"), "Start a quiz race")));
    if (tickFn) clearInterval(tickFn);
    let rang = false;
    tickFn = setInterval(() => {
      if (S.phase === "idle") return;
      const l = left(); clockEl.textContent = mmss(l);
      if (l <= 0 && !rang) { rang = true; try { tone("ok"); navigator.vibrate?.([300, 150, 300]); } catch { /* quiet */ } toast(S.phase === "focus" ? "Time's up. Well done! Take a break?" : "Break over. Ready for the next round?"); }
    }, 500);
  }

  draw = () => { if (room.app === "quran") quranRoom(); else studyRoom(); };
  draw(); poll();
}
