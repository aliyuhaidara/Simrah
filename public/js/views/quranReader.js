// v2.65 The Qur'an reader and player, made over.
//   Reader      a surah hero (Arabic name, revelation, ayahs, juz, reading time) with Play and Reciter at hand, a slim
//               reading-progress line, a sticky tool bar, ayah cards with a numbered medallion (or the Mushaf page),
//               and a "surah finished" card that marks the reading and moves on.
//   Script      Uthmani (Madinah mushaf text) or IndoPak, Amiri Quran, Scheherazade New or Noto Naskh typefaces served from
//               this app (the CSP allows same-origin fonts only), size and line height; light, sepia, dark and night.
//   Reciters    96 voices plus any the school added, browsed by mood (Emotional, Melodious, Calm, Imams of the Haramain,
//               Mujawwad, For learning, Africa, Warsh, Women's voices, Meanings), with favourites and a Listen button.
//   Player      a mini bar that opens a full player: artwork, seek bar (time for full-surah voices, ayahs for the rest),
//               speed, repeat each ayah, repeat a range (memorising), a sleep timer, go on to the next surah, and Save
//               offline. Ayah-by-ayah voices stream one file per ayah and preload only the next; full-surah voices stream
//               the surah file and follow each ayah from mp3quran's timings; a saved surah plays from the phone.
//               Media Session gives lock-screen and headphone controls, so recitation keeps playing in the background.
import { inMyLanguage } from "../learn/inMyLanguage.js"; // v2.94
import { api } from "../api.js";
import { go, state } from "../main.js";
import { h, icon, sheet, toast } from "../ui.js";
import { openExport } from "../export.js";
import { stop as stopVoice } from "../voice.js";
import { JUZ, SURAHS, globalAyah, juzOf } from "../deen/quran.js";
import { alignTiming, letters } from "../deen/alignTiming.js";
import { createFollower } from "../deen/followWords.js";
import { ayahFile, surahFile } from "../deen/reciters.js";
import { MOODS, allReciters, inMood, isFemale, reciterById, setExtraReciters } from "../deen/reciterMoods.js"; // v2.90 new file: never stale
import { lowData, dataMode } from "../dataMode.js"; // v2.90 new file: never stale
import { quranStoryButton } from "../deen/storyVideo.js";
import { shareQuranVerse } from "../deen/quranCard.js";
import { deenData, forgetDeen, now } from "./deen.js";

const pref = (k, d) => { try { const v = localStorage.getItem("quran-" + k); return v === null ? d : v; } catch { return d; } };
const setPref = (k, v) => { try { localStorage.setItem("quran-" + k, String(v)); } catch { /* private */ } };
const listPref = (k) => { try { return JSON.parse(localStorage.getItem("quran-" + k) || "[]"); } catch { return []; } };
const BASMALA = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ";
const AR_NUM = (n) => String(n).replace(/\d/g, (x) => "٠١٢٣٤٥٦٧٨٩"[x]);
const FONTS = { uthmani: [["amiri", "Amiri Quran"], ["scheherazade", "Scheherazade"], ["naskh", "Naskh"]], indopak: [["naskh", "Naskh (IndoPak)"], ["scheherazade", "Scheherazade"]] };
const THEMES = [["light", "Light"], ["sepia", "Sepia"], ["dark", "Dark"], ["night", "Night"]];
const AUDIO_CACHE = "lwm-audio-v1";
const clock = (s) => { s = Math.max(0, Math.floor(s || 0)); const m = Math.floor(s / 60); return `${m}:${String(s % 60).padStart(2, "0")}`; };
const css = () => {
  if (!document.getElementById("v222-style")) document.head.append(h("link", { id: "v222-style", rel: "stylesheet", href: "/css/v222.css?v=2.22.0" }));
  if (!document.getElementById("qr265-style")) document.head.append(h("link", { id: "qr265-style", rel: "stylesheet", href: "/css/quran265.css?v=2.65.0" }));
};
const initials = (name) => String(name || "").replace(/\(.*?\)/g, "").split(/\s+/).filter((w) => /^[A-Z]/.test(w)).slice(-2).map((w) => w[0]).join("") || "Q";

/** v2.65 favourite and recent reciters, kept on this phone. */
const favs = () => listPref("favs");
const toggleFav = (id) => { const f = favs(); const on = f.includes(id); setPref("favs", JSON.stringify(on ? f.filter((x) => x !== id) : [id, ...f].slice(0, 20))); return !on; };
const pushRecent = (id) => setPref("recent", JSON.stringify([id, ...listPref("recent").filter((x) => x !== id)].slice(0, 6)));

/** Picks a reciter: mood chips, search, favourites and recent at the top, each with Listen. Resolves with an id or null. */
/** The reciter line under the name: their note plus how they play, said once. */
export function recNote(r) {
  const note = (r.note || "").trim();
  const how = r.mode === "surah" ? "full surah" : "ayah by ayah";
  return /full surah|ayah by ayah/i.test(note) ? note : [note, how].filter(Boolean).join(" · ");
}

export function reciterSheet(current) {
  css();
  setExtraReciters(state.config?.extraReciters);
  let sample = null, mood = pref("mood", "all");
  return sheet("Choose a reciter", (close) => {
    const ALL = allReciters();
    const q = h("input", { class: "input", type: "search", placeholder: `Search ${ALL.length} reciters`, "aria-label": "Search reciters" });
    const chips = h("div", { class: "qp-moods", role: "tablist", "aria-label": "Moods" });
    const list = h("div", { class: "qr-reciters qp-rlist", role: "radiogroup", "aria-label": "Reciters" });
    const row = (r) => {
      const listen = h("button", { type: "button", class: "icon-btn qp-listen", "aria-label": `Listen to ${r.name}` }, icon("play"));
      listen.addEventListener("click", (e) => {
        e.stopPropagation();
        if (sample && !sample.paused && sample.dataset.id === r.id) { sample.pause(); listen.replaceChildren(icon("play")); return; }
        sample?.pause(); for (const b of list.querySelectorAll(".qp-listen")) b.replaceChildren(icon("play"));
        sample = new Audio(r.mode === "ayah" ? ayahFile(r, { g: 1, surah: 1, ayah: 1, light: true }) : surahFile(r, 1)); sample.dataset.id = r.id;
        listen.replaceChildren(icon("pause"));
        sample.play().catch(() => { listen.replaceChildren(icon("play")); toast("Couldn't play that just now. Check the connection."); });
      });
      const fav = h("button", { type: "button", class: "icon-btn qp-fav" + (favs().includes(r.id) ? " on" : ""), "aria-label": `Favourite ${r.name}`, "aria-pressed": String(favs().includes(r.id)) }, icon("star"));
      fav.addEventListener("click", (e) => { e.stopPropagation(); const on = toggleFav(r.id); fav.classList.toggle("on", on); fav.setAttribute("aria-pressed", String(on)); toast(on ? `${r.name} is a favourite.` : "Removed from favourites."); });
      const badges = [r.mode === "surah" ? "Full surah" : "Ayah by ayah", r.riwayah ? r.riwayah : "", isFemale(r) ? "Woman's voice" : "", r.kind === "translation" ? "Meaning" : "", r.custom ? "Added by your school" : ""].filter(Boolean);
      return h("div", { role: "radio", tabindex: 0, "aria-checked": String(r.id === current), class: "qr-reciter qp-reciter" + (r.id === current ? " on" : ""), onclick: () => close(r.id), onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); close(r.id); } } },
        h("span", { class: "qp-avatar", "aria-hidden": "true" }, initials(r.name)),
        h("span", { class: "qr-reciter-tx" }, h("b", null, r.name), h("small", null, r.note), h("span", { class: "qp-badges" }, badges.map((b) => h("i", null, b))), r.ar ? h("small", { dir: "rtl", lang: "ar", class: "qr-reciter-ar" }, r.ar) : null),
        fav, listen);
    };
    const drawChips = () => chips.replaceChildren(...MOODS.filter(([m]) => m !== "women" || ALL.some(isFemale)).map(([m, l]) => h("button", { type: "button", role: "tab", class: "chip" + (m === mood ? " on" : ""), "aria-selected": String(m === mood), onclick: () => { mood = m; setPref("mood", m); drawChips(); draw(); } }, l)));
    const draw = () => {
      const t = q.value.trim().toLowerCase();
      const rows = ALL.filter((r) => (t ? `${r.name} ${r.note} ${r.ar} ${r.tags}`.toLowerCase().includes(t) && (r.kind !== "translation" || mood === "translation") : inMood(r, mood)));
      const fv = favs(), rc = listPref("recent");
      const top = !t && mood === "all" ? [...new Set([...fv, ...rc])].map((id) => ALL.find((r) => r.id === id)).filter(Boolean) : [];
      const group = (label, items) => items.length ? [h("h4", { class: "qr-rgroup" }, label), ...items.map(row)] : [];
      list.replaceChildren(
        ...group("Favourites and recent", top),
        ...group("Ayah by ayah · follows every ayah", rows.filter((r) => r.mode === "ayah" && !top.includes(r))),
        ...group("Full surah · follows each ayah", rows.filter((r) => r.mode === "surah" && r.timing && !top.includes(r))),
        ...group("Full surah", rows.filter((r) => r.mode === "surah" && !r.timing && !top.includes(r))),
        rows.length ? null : h("p", { class: "muted small" }, mood === "women" ? "No women's voices have been added yet. Your school can add them in Administration → My Deen." : "No reciter matches that."));
    };
    q.addEventListener("input", draw); drawChips(); draw();
    return h("div", { class: "stack" }, q, chips, list,
      h("p", { class: "tiny muted" }, lowData() ? "Data saver is on: recitations stream at the lighter quality, and only the next ayah is fetched ahead." : "Audio streams as you listen; only the next ayah is fetched ahead, to save data."));
  }, { cls: "qr-sheet qp-sheet" }).then((v) => { if (sample) { sample.pause(); sample.removeAttribute("src"); sample.load(); } if (v) pushRecent(v); return v || null; });
}

export async function deenSurah({ main, setTitle, params, query, onCleanup }) {
  css();
  setExtraReciters(state.config?.extraReciters);
  const n = Number(params.n);
  const meta = SURAHS[n - 1];
  if (!meta) return go("/deen/quran", { replace: true });
  setTitle(meta.name, "/deen/quran");
  main.className = "main deen-main quran-main qr-main qr265";
  main.replaceChildren(h("div", { class: "qr-loading" }, h("i", { class: "boot-mark" }), h("p", { class: "muted" }, `Opening ${meta.name}…`)));
  const who = state.config.assistantName;
  const [text, d] = await Promise.all([api.get(`/api/deen/quran/${n}`), deenData().catch(() => null)]);
  const t = d ? now(d) : null;
  const bookmark = d?.settings?.quran?.last?.s === n ? d.settings.quran.last.a : 0;

  // ---------- reader settings (kept on this phone) ----------
  const S = {
    script: pref("script", "uthmani"), font: pref("font", "amiri"), size: Math.max(20, Math.min(64, Number(pref("px", "32")) || 32)), lh: Math.max(1.6, Math.min(3.2, Number(pref("lh", "2.3")) || 2.3)),
    mode: pref("mode", "verse"), theme: pref("theme", "light"), en: pref("en", "1") === "1", ha: pref("ha", "0") === "1", follow: pref("follow", "1") === "1",
    repeat: Number(pref("repeat", "1")) || 1, rate: Number(pref("rate", "1")) || 1, hide: false, autonext: pref("autonext", "0") === "1",
  };
  let reciter = reciterById(pref("reciter", "") || state.config?.reciter);
  let indopak = null;
  const apply = () => {
    main.dataset.qrTheme = S.theme; main.dataset.qrFont = S.font; main.dataset.qrScript = S.script; main.dataset.qrMode = S.mode;
    main.style.setProperty("--qr-size", `${S.size}px`); main.style.setProperty("--qr-lh", String(S.lh));
    main.classList.toggle("dn-hide", S.hide);
  };
  const arabicOf = (a) => (S.script === "indopak" && indopak?.get(a.a)) || a.ar;
  async function loadIndopak() {
    if (indopak) return true;
    try { const r = await api.get(`/api/deen/quran/${n}/indopak`); indopak = new Map(r.ayahs.map((x) => [x.a, x.ar])); return true; }
    catch (e) { toast(e.message || "The IndoPak text isn't available just now."); return false; }
  }
  if (S.script === "indopak" && !(await loadIndopak())) S.script = "uthmani";

  // ---------- audio ----------
  // v2.89.5 two players take turns: while one recites, the other already holds the next ayah, so recitation flows
  // from ayah to ayah with no pause. Only the next ayah is fetched ahead (none in Offline first).
  let audio = new Audio(); audio.preload = "auto";
  let ahead = new Audio(); ahead.preload = dataMode() === "offline" ? "none" : "auto"; ahead.muted = true;
  let playing = 0, played = 0, timing = null, surahLoaded = false, blobUrl = "";
  let range = null; // { from, to } repeats a passage, for memorising
  let sleepAt = 0, sleepEnd = false, sleepTimer = 0;
  let playerEl = null, fullEl = null;
  onCleanup(() => {
    audio.pause(); audio.removeAttribute("src"); ahead.removeAttribute("src"); stopVoice(); clearTimeout(sleepTimer);
    cancelAnimationFrame(raf); window.removeEventListener("wheel", userScrolled); window.removeEventListener("touchmove", userScrolled); document.removeEventListener("visibilitychange", onVisible);
    playerEl?.remove(); fullEl?.remove(); catchUp.remove(); document.body.classList.remove("has-qplayer", "qp-lock"); if (blobUrl) URL.revokeObjectURL(blobUrl);
    try { navigator.mediaSession.metadata = null; } catch { /* fine */ }
  });
  const light = () => lowData();
  const urlFor = (a) => ayahFile(reciter, { g: globalAyah(n, a), surah: n, ayah: a, light: light() });
  async function loadTiming() {
    if (reciter.mode !== "surah" || !reciter.timing) return null;
    try {
      const r = await api.get(`/api/deen/quran-timing/${reciter.timing}/${n}`);
      let list = r.ayahs?.length ? r.ayahs.slice().sort((x, y) => x.s - y.s) : null;
      // A reader who counts the ayahs another way (Makki, for example) has more or fewer ayahs in the recording than
      // the text has: match them by length so the right ayah lights up, instead of drifting by one after the first.
      // (Even with the same count, a recording can join one pair and split another, so the match is always checked.)
      if (list) {
        const matched = alignTiming(list.map((x) => ({ s: x.s, e: x.e })), ayahs.map((x) => letters(x.ar)));
        if (!matched && list.length !== meta.ayahs) toast(`${reciter.name} divides this surah's ayahs differently from the text, so it can't follow ayah by ayah here.`);
        list = matched || (list.length === meta.ayahs ? list : null);
      }
      return list;
    } catch { return null; }
  }
  /** A whole surah saved on this phone plays from a blob (range requests can't be answered from the cache). */
  async function surahSrc() {
    const url = surahFile(reciter, n);
    try {
      const hit = await (await caches.open(AUDIO_CACHE)).match(url);
      if (hit && hit.type !== "opaque") { if (blobUrl) URL.revokeObjectURL(blobUrl); blobUrl = URL.createObjectURL(await hit.blob()); return blobUrl; }
    } catch { /* no caches: stream */ }
    return url;
  }
  // The soft word-by-word light (one for the page, one for the full player); see deen/followWords.js.
  const folR = createFollower(), folF = createFollower();
  /** How far through the ayah that is playing the recitation is (0..1). */
  function curP() {
    if (reciter.mode === "surah") { const g = timing?.find((x) => x.a === playing); return g && g.e > g.s ? Math.min(1, Math.max(0, (audio.currentTime * 1000 - g.s) / (g.e - g.s))) : 0; }
    return audio.duration ? audio.currentTime / audio.duration : 0;
  }
  // Following: the page scrolls to the ayah being recited only when it has left the screen, and not while you are scrolling yourself.
  let lastScroll = 0;
  const userScrolled = () => { lastScroll = Date.now(); };
  window.addEventListener("wheel", userScrolled, { passive: true }); window.addEventListener("touchmove", userScrolled, { passive: true });
  const catchUp = h("button", { type: "button", class: "qp-catch", hidden: true, onclick: () => { lastScroll = 0; catchUp.hidden = true; main.querySelector(`.qr-ayah[data-a="${playing}"], .qr-m-ayah[data-a="${playing}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" }); } }, icon("down"), "Back to the recitation");
  document.body.append(catchUp);
  // scrolling back to the ayah by hand also dismisses the button
  window.addEventListener("scroll", () => { if (catchUp.hidden) return; const el = main.querySelector(`.qr-ayah[data-a="${playing}"], .qr-m-ayah[data-a="${playing}"]`); if (!el) return; const r = el.getBoundingClientRect(); if (r.top >= 96 && r.bottom <= innerHeight - 190) catchUp.hidden = true; }, { passive: true });
  function follow(el) {
    if (!S.follow || !el || fullEl?.classList.contains("open")) { catchUp.hidden = true; return; }
    const r = el.getBoundingClientRect();
    if (r.top >= 96 && r.bottom <= innerHeight - 190) { catchUp.hidden = true; return; }
    if (Date.now() - lastScroll > 3500) { catchUp.hidden = true; el.scrollIntoView({ behavior: "smooth", block: "center" }); } else catchUp.hidden = false;
  }
  function mark(a) {
    for (const x of main.querySelectorAll(".qr-playing")) x.classList.remove("qr-playing");
    for (const el of main.querySelectorAll(`[data-a="${a}"]`)) el.classList.add("qr-playing");
    const el = main.querySelector(`.qr-ayah[data-a="${a}"], .qr-m-ayah[data-a="${a}"]`);
    folR.clear();
    if (el && !S.hide) folR.bind(el.matches(".qr-m-ayah") ? el : el.querySelector(".qr-ar"));
    paintNow(); folR.set(curP());
    follow(el);
    try { navigator.mediaSession.metadata = new MediaMetadata({ title: `${meta.name} · ayah ${a}`, artist: reciter.name, album: "The Noble Qur'an", artwork: [{ src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }] }); } catch { /* not supported */ }
  }
  async function playFrom(a) {
    a = Math.max(1, Math.min(meta.ayahs, a));
    if (navigator.onLine === false && reciter.mode === "surah" && !(await surahSaved())) { toast("You're offline and this surah isn't saved. Save it offline next time you're connected."); return; }
    clearHo(); audio.muted = false;
    playing = a; played = 0; mark(a); setPlayUi(true);
    audio.playbackRate = S.rate;
    if (reciter.mode === "surah") {
      ahead.removeAttribute("src");
      if (!surahLoaded) { audio.preload = "metadata"; audio.src = await surahSrc(); surahLoaded = true; timing = await loadTiming(); }
      const at = timing?.find((x) => x.a === a);
      const seek = () => { if (at) audio.currentTime = at.s / 1000; else if (a > 1) toast(reciter.riwayah ? `This is the ${reciter.riwayah} recitation of the whole surah; it starts from the beginning.` : "This reciter plays the whole surah; ayah timings aren't available, so it starts from the beginning."); };
      if (audio.readyState >= 1) seek(); else audio.addEventListener("loadedmetadata", seek, { once: true });
    } else {
      audio.src = urlFor(a);
      if (a < meta.ayahs && dataMode() !== "offline") { ahead.src = urlFor(a + 1); ahead.load(); } else ahead.removeAttribute("src");
    }
    try { await audio.play(); } catch (e) { if (e?.name !== "AbortError") { toast(navigator.onLine === false ? "You're offline. Save this surah to listen without a connection." : "The recitation couldn't start. Check the connection."); stop(); } }
  }
  function stop() { clearHo(); audio.pause(); setPlayUi(false); }
  function toggle() { if (!audio.paused) return stop(); if (playing) { audio.play().then(() => setPlayUi(true)).catch(() => playFrom(playing)); } else playFrom(firstVisible()); }
  const atRangeEnd = () => range && playing >= range.to;
  const next = () => {
    if (atRangeEnd()) return playFrom(range.from);
    if (sleepEnd && playing >= meta.ayahs) { sleepEnd = false; stop(); paintSleep(); toast("Sleep timer: the surah has ended."); return; }
    return playing < meta.ayahs ? playFrom(playing + 1) : endOfSurah();
  };
  const prev = () => playFrom(Math.max(1, (playing || 1) - 1));
  function endOfSurah() {
    stop();
    if (sleepEnd) { sleepEnd = false; paintSleep(); toast("Sleep timer: the surah has ended."); return; }
    if (S.autonext && n < 114) { toast(`On to ${SURAHS[n].name}…`); go(`/deen/quran/${n + 1}?play=1`); }
  }
  // Events count only from the player that is reciting (the other one is silently loading the next ayah).
  const on = (type, fn) => { for (const el of [audio, ahead]) el.addEventListener(type, (e) => { if (e.target === audio) fn(e); }); };
  let hoTimer = 0;
  function clearHo() { clearTimeout(hoTimer); hoTimer = 0; }
  function handoff() {
    clearHo();
    if (reciter.mode !== "ayah" || !playing || playing >= meta.ayahs || audio.paused || atRangeEnd()) return false;
    if (!ahead.getAttribute("src") || ahead.readyState < 2) return false;
    const old = audio; audio = ahead; ahead = old;
    audio.muted = false; audio.playbackRate = S.rate; audio.currentTime = 0;
    audio.play().catch(() => {});
    old.muted = true; old.pause();
    playing += 1; played = 0; mark(playing);
    if (playing < meta.ayahs && dataMode() !== "offline") { ahead.src = urlFor(playing + 1); ahead.load(); } else ahead.removeAttribute("src");
    return true;
  }
  // ---- keeping the page in step with the recording ----
  // The recording is the clock: the ayah is found from the audio's own time (a binary search of the timings), on every
  // frame while it plays, so the text never trails the voice by a timeupdate tick (about a quarter of a second).
  const segAt = (ms) => { let lo = 0, hi = timing.length - 1, ans = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (timing[m].s <= ms) { ans = m; lo = m + 1; } else hi = m - 1; } return ans; };
  function trackSurah() {
    if (reciter.mode !== "surah" || !timing) return;
    const ms = audio.currentTime * 1000, i = segAt(ms);
    if (i < 0) return; // still in the opening words before the first ayah
    const cur = timing[i];
    if (cur.a !== playing) {
      // Repeat in surah mode: jump back to the start of the ayah until it has played S.repeat times; a range loops too.
      if (S.repeat > 1 && playing && cur.a === playing + 1 && ++played < S.repeat) { const at = timing.find((x) => x.a === playing); if (at) { audio.currentTime = at.s / 1000; return; } }
      if (range && playing === range.to && cur.a === range.to + 1) { const at = timing.find((x) => x.a === range.from); if (at) { audio.currentTime = at.s / 1000; playing = range.from; mark(range.from); return; } }
      played = 0; playing = cur.a; mark(cur.a);
    }
    const p = cur.e > cur.s ? Math.min(1, Math.max(0, (ms - cur.s) / (cur.e - cur.s))) : 0;
    folR.set(p); folF.set(p);
  }
  let raf = 0, skip = 0;
  function frame() {
    if (reciter.mode === "surah") trackSurah();
    else { const p = audio.duration ? audio.currentTime / audio.duration : 0; folR.set(p); folF.set(p); }
  }
  function loop() {
    raf = 0;
    if (audio.paused || document.hidden) return;
    if (dataMode() === "full" || ++skip % 3 === 0) frame(); // on a saver or offline setting the check runs a third as often
    raf = requestAnimationFrame(loop);
  }
  const wake = () => { if (!raf && !audio.paused && !document.hidden) raf = requestAnimationFrame(loop); };
  const onVisible = () => { if (!document.hidden) { frame(); wake(); } };
  document.addEventListener("visibilitychange", onVisible);
  on("ended", () => {
    clearHo();
    if (reciter.mode === "surah") { if (range && timing) return playFrom(range.from); endOfSurah(); return; }
    if (!playing) return;
    played++;
    if (played < S.repeat) { audio.currentTime = 0; audio.play().catch(() => stop()); return; }
    next();
  });
  on("timeupdate", () => {
    paintTime();
    if (reciter.mode === "ayah") {
      // Start the next ayah a hair before this one ends, once it has been repeated as often as asked.
      if (!hoTimer && played + 1 >= S.repeat && !atRangeEnd() && audio.duration && !audio.paused) {
        const left = ((audio.duration - audio.currentTime) / (audio.playbackRate || 1)) * 1000;
        if (left < 600) hoTimer = setTimeout(handoff, Math.max(0, left - 45));
      }
      return;
    }
    trackSurah();
  });
  on("play", () => { setPlayUi(true); wake(); });
  on("playing", wake);
  on("seeked", () => { frame(); wake(); });
  on("pause", () => setPlayUi(false));
  on("error", () => {
    if (!audio.getAttribute("src")) return;
    // A missing lighter file: try the fuller one once, then fall back to Alafasy.
    if (reciter.mode === "ayah" && light() && !audio.dataset.fb) { audio.dataset.fb = "1"; audio.src = ayahFile(reciter, { g: globalAyah(n, playing), surah: n, ayah: playing }); audio.play().catch(() => {}); return; }
    delete audio.dataset.fb;
    if (navigator.onLine === false) { toast("You're offline. Save this surah to listen without a connection."); stop(); return; }
    if (reciter.mode === "surah") { toast(`${reciter.name} isn't available for this surah. Playing Mishary Alafasy instead.`); reciter = reciterById("ar.alafasy"); surahLoaded = false; drawReciter(); playFrom(playing || 1); return; }
    toast("The recitation couldn't be played just now."); stop();
  });
  for (const [act, fn] of [["play", () => toggle()], ["pause", () => stop()], ["nexttrack", () => next()], ["previoustrack", () => prev()]]) { try { navigator.mediaSession.setActionHandler(act, fn); } catch { /* not supported */ } }

  // ---------- saving a surah's recitation for offline ----------
  async function surahSaved() {
    try {
      const c = await caches.open(AUDIO_CACHE);
      if (reciter.mode === "surah") return !!(await c.match(surahFile(reciter, n)));
      return !!(await c.match(ayahFile(reciter, { g: globalAyah(n, meta.ayahs), surah: n, ayah: meta.ayahs, light: true })) || await c.match(ayahFile(reciter, { g: globalAyah(n, meta.ayahs), surah: n, ayah: meta.ayahs })));
    } catch { return false; }
  }
  async function saveOffline(label) {
    if (!("caches" in self)) return toast("This phone can't save files for offline use.");
    if (navigator.onLine === false) return toast("Connect to save this surah.");
    const was = label?.textContent;
    try {
      if (reciter.mode === "surah") {
        if (label) label.textContent = "Saving…";
        const url = surahFile(reciter, n);
        let res; try { res = await fetch(url, { mode: "cors", credentials: "omit" }); } catch { res = null; }
        if (!res?.ok) throw new Error("This reciter's server doesn't allow saving. Choose an ayah-by-ayah reciter to save.");
        await (await caches.open(AUDIO_CACHE)).put(url, res);
      } else {
        try { localStorage.setItem("quran-reciter", reciter.id); } catch { /* private */ }
        const { saveSurahAudio } = await import("../deenOffline.js");
        const r = await saveSurahAudio(n, { onProgress: (x, all) => { if (label) label.textContent = `Saving ${Math.round((x / all) * 100)}%`; } });
        if (r.failed) throw new Error(`${r.failed} ayahs couldn't be saved. Try again to finish.`);
      }
      toast(`${meta.name} by ${reciter.name} is saved. It plays with no connection.`);
      if (label) label.textContent = "Saved offline"; isSaved = true;
    } catch (e) { toast(e.message || "Couldn't save just now."); if (label) label.textContent = was; }
  }

  // ---------- the ayahs ----------
  const ayahs = text.ayahs;
  const firstVisible = () => Number([...main.querySelectorAll("[data-a]")].find((x) => x.getBoundingClientRect().top > 90)?.dataset.a) || 1;
  async function saveMark(a, quiet = false) {
    try {
      const r = await api.post("/api/deen/quran/read", { surah: n, ayah: a, day: t?.key || "" });
      for (const x of main.querySelectorAll(".qr-marked")) x.classList.remove("qr-marked");
      for (const x of main.querySelectorAll(`[data-a="${a}"]`)) x.classList.add("qr-marked");
      forgetDeen();
      if (!quiet || r.finished) toast(r.offline ? "Bookmark saved on your phone. It will be sent when you're back online." : r.finished ? "You've finished the whole Qur'an. Allahu akbar! May Allah accept it." : r.gained ? `Saved. ${r.gained} ayah${r.gained === 1 ? "" : "s"} read today.` : "Bookmark saved.");
      return r;
    } catch (e) { toast(e.message); return null; }
  }
  function ayahSheet(a) {
    sheet(`${meta.name} · ${n}:${a.a}`, (close) => {
      const act = (ic, label, fn) => h("button", { type: "button", class: "qr-act", onclick: async () => { close(); await fn(); } }, icon(ic), h("span", null, label));
      return h("div", { class: "stack" },
        h("p", { class: "qr-sheet-ar", dir: "rtl", lang: "ar" }, arabicOf(a)),
        a.en ? h("p", { class: "small" }, a.en) : null,
        h("div", { class: "qr-acts" },
          act("play", "Play from here", () => playFrom(a.a)),
          act("repeat", "Repeat from here", () => { range = { from: a.a, to: Math.min(meta.ayahs, a.a + 4) }; toast(`Repeating ayahs ${range.from}–${range.to}. Change it in the player.`); paintRange(); playFrom(a.a); }),
          act("flag", "I've read up to here", () => saveMark(a.a)),
          act("copy", "Copy", async () => { try { await navigator.clipboard.writeText([`${meta.name} ${n}:${a.a}`, arabicOf(a), a.en || ""].filter(Boolean).join("\n\n")); toast("Verse and translation copied."); } catch { toast("Couldn't copy on this device."); } }),
          a.en ? act("globe", "In my language", () => inMyLanguage(a.en, { title: `${meta.name} ${n}:${a.a}`, quran: true })) : null,
          act("share", "Share", async () => { try { await shareQuranVerse(meta, a); api.post("/api/events", { kind: "deen.share", detail: { what: "ayah", id: `${n}:${a.a}`, title: `${meta.name} ${n}:${a.a}` } }, { noOffline: true }).catch(() => {}); } catch (e) { toast(e.message || "Couldn't open sharing."); } }),
          act("chat", "Tafsir & meaning", () => go(`/deen/ask?q=${encodeURIComponent(`Give the tafsir of ${meta.name}, ayah ${a.a}: "${(a.en || "").slice(0, 300)}"`)}`)),
          act("library", "Tafsir Ibn Kathir", () => go(`/deen/library/tafsir/ibn-kathir/${n}`)),
          act("download", "Save as PDF", () => openExport({ title: `${meta.name} · ayah ${a.a}`, kind: "Qur'an verse", blocks: [{ t: "h", level: 3, runs: [{ text: `${meta.name} · ${n}:${a.a}` }] }, { t: "p", runs: [{ text: arabicOf(a) }] }, ...(a.en ? [{ t: "p", runs: [{ text: a.en }] }] : []), { t: "p", runs: [{ text: `Qur'an ${n}:${a.a} · ${meta.name} (${meta.en})` }] }] }, { only: "pdf" }))),
        state.config?.features?.deenStories !== false ? quranStoryButton({ title: `${meta.name} · ${n}:${a.a}`, reference: `${meta.name} · ${n}:${a.a}`, arabic: a.ar, text: [a.en || "", S.ha ? a.ha || "" : ""].filter(Boolean).join("\n\n"), audioUrl: `/api/deen/quran-audio/${globalAyah(n, a.a)}${reciter.mode === "ayah" ? `?r=${encodeURIComponent(reciter.id)}` : ""}` }) : null);
    }, { cls: "qr-sheet" });
  }
  const list = h("div", { class: "qr-ayahs" });
  const medal = (a) => h("span", { class: "qr-medal", "aria-hidden": "true" }, h("span", null, AR_NUM(a)));
  function drawAyahs() {
    if (S.mode === "mushaf") {
      list.replaceChildren(h("div", { class: "qr-mushaf-frame" }, h("div", { class: "qr-mushaf", dir: "rtl", lang: "ar" }, ...ayahs.map((a) => h("span", { class: "qr-m-ayah" + (a.a === bookmark ? " qr-marked" : ""), "data-a": a.a, tabindex: 0, role: "button", "aria-label": `Ayah ${a.a}`, onclick: () => ayahSheet(a), onkeydown: (e) => { if (e.key === "Enter") ayahSheet(a); } }, arabicOf(a), " ", h("span", { class: "qr-no" }, `﴿${AR_NUM(a.a)}﴾`), " ")))),
        S.en || S.ha ? h("details", { class: "qr-m-trans card flat" }, h("summary", null, "Meanings for this surah"), ...ayahs.map((a) => h("p", { class: "small" }, h("b", null, `${a.a}. `), S.en ? a.en : a.ha))) : null);
      return;
    }
    list.replaceChildren(...ayahs.map((a) => {
      const play = h("button", { class: "icon-btn qr-ap", type: "button", "aria-label": `Play ayah ${a.a}`, onclick: (e) => { e.stopPropagation(); playing === a.a && !audio.paused ? stop() : playFrom(a.a); } }, icon(playing === a.a && !audio.paused ? "pause" : "play"));
      const more = h("button", { class: "icon-btn", type: "button", "aria-label": `More for ayah ${a.a}`, onclick: (e) => { e.stopPropagation(); ayahSheet(a); } }, icon("more"));
      const ar = h("p", { class: "qr-ar", dir: "rtl", lang: "ar" }, arabicOf(a), " ", h("span", { class: "qr-no", "aria-hidden": "true" }, `﴿${AR_NUM(a.a)}﴾`));
      ar.addEventListener("click", () => { if (S.hide) ar.classList.toggle("peek"); else ayahSheet(a); });
      return h("article", { class: "qr-ayah" + (a.a === bookmark ? " qr-marked" : ""), id: `a${a.a}`, "data-a": a.a },
        h("div", { class: "qr-ayah-bar" }, medal(a.a), h("span", { class: "qr-ref" }, `${n}:${a.a}`), a.a === bookmark ? h("span", { class: "qr-bm-tag" }, icon("bookmark"), "Last read") : null, h("span", { class: "grow" }), play,
          h("button", { class: "icon-btn", type: "button", "aria-label": `Bookmark ayah ${a.a}`, onclick: () => saveMark(a.a) }, icon("bookmark")),
          h("button", { class: "icon-btn", type: "button", "aria-label": `Share ayah ${a.a}`, onclick: () => shareQuranVerse(meta, a).catch((e) => toast(e.message || "Couldn't share.")) }, icon("share")), more),
        ar,
        a.en ? h("p", { class: "qr-en", hidden: !S.en }, a.en) : null,
        a.ha ? h("p", { class: "qr-ha", lang: "ha", hidden: !S.ha }, a.ha) : null);
    }));
  }

  // ---------- the player: a mini bar, and the full player it opens ----------
  const miniTitle = h("b", { class: "qp-m-title" }, meta.name);
  const miniSub = h("small", { class: "qp-m-sub" }, reciter.name);
  const miniBar = h("i", { class: "qp-m-bar" });
  const miniPlay = h("button", { type: "button", class: "qp-m-play", "aria-label": "Play" }, icon("play"));
  miniPlay.addEventListener("click", (e) => { e.stopPropagation(); toggle(); });
  const mini = h("div", { class: "qp-mini qr-player", role: "region", "aria-label": "Recitation player" }, miniBar,
    h("div", { class: "qp-m-row" },
      h("button", { type: "button", class: "qp-m-open", "aria-label": "Open the player", onclick: () => openFull() },
        h("span", { class: "qp-m-art", "aria-hidden": "true" }, h("span", null, AR_NUM(n))),
        h("span", { class: "qp-m-tx" }, miniTitle, miniSub)),
      h("button", { type: "button", class: "qp-m-btn", "aria-label": "Previous ayah", onclick: prev }, icon("skipprev")),
      miniPlay,
      h("button", { type: "button", class: "qp-m-btn", "aria-label": "Next ayah", onclick: next }, icon("skipnext")),
      h("button", { type: "button", class: "qp-m-btn qp-m-exp", "aria-label": "Open the player", onclick: () => openFull() }, icon("up"))));

  // full player: a quiet stage that shows the ayah being recited (with the one before and after), a seek bar,
  // five controls, and one row for the reciter, sleep timer and the rest.
  let isSaved = false;
  const fNow = h("small", { class: "qp-f-now" });
  const fTitle = h("b", { class: "qp-f-sar", dir: "rtl", lang: "ar" }, meta.ar);
  const fName = h("b", null, reciter.name);
  const fRecNote = h("small", { class: "qp-f-note" }, recNote(reciter));
  const seek = h("input", { type: "range", class: "qp-seek", min: 0, max: 1000, value: 0, step: 1, "aria-label": "Seek" });
  const tCur = h("small", null, "0:00"), tEnd = h("small", null, "");
  const fPlay = h("button", { type: "button", class: "qp-f-play", "aria-label": "Play" }, icon("play"));
  fPlay.addEventListener("click", toggle);
  const rateBtn = h("button", { type: "button", class: "qp-pill qp-side", "aria-label": "Playback speed" }, `${S.rate}×`);
  rateBtn.addEventListener("click", () => { const R = [0.75, 1, 1.25, 1.5]; S.rate = R[(R.indexOf(S.rate) + 1) % R.length] || 1; audio.playbackRate = S.rate; setPref("rate", S.rate); rateBtn.textContent = `${S.rate}×`; });
  const repBtn = h("button", { type: "button", class: "qp-pill qp-side", "aria-label": "Repeat each ayah" }, icon("repeat"), h("span", null, S.repeat > 1 ? `×${S.repeat}` : ""));
  repBtn.addEventListener("click", () => { S.repeat = S.repeat === 1 ? 3 : S.repeat === 3 ? 5 : S.repeat === 5 ? 10 : S.repeat === 10 ? 20 : 1; setPref("repeat", S.repeat); repBtn.classList.toggle("on", S.repeat > 1); repBtn.lastChild.textContent = S.repeat > 1 ? `×${S.repeat}` : ""; toast(S.repeat > 1 ? `Each ayah ${S.repeat} times, for memorising.` : "Repeat off."); });
  repBtn.classList.toggle("on", S.repeat > 1);
  const moreBtn = h("button", { type: "button", class: "qp-chipbtn", "aria-label": "More options" }, icon("more"));
  const paintRange = () => moreBtn.classList.toggle("on", !!range);
  function rangeSheet() {
    sheet("Repeat a passage", (close) => {
      const from = h("input", { class: "input", type: "number", min: 1, max: meta.ayahs, value: range?.from || playing || 1, "aria-label": "From ayah" });
      const to = h("input", { class: "input", type: "number", min: 1, max: meta.ayahs, value: range?.to || Math.min(meta.ayahs, (playing || 1) + 4), "aria-label": "To ayah" });
      return h("div", { class: "stack" },
        h("p", { class: "small muted" }, "The passage plays again and again, for memorising. Combine it with Repeat to hear each ayah several times."),
        h("div", { class: "row", style: { gap: "8px" } }, h("label", { class: "field grow" }, h("span", null, "From ayah"), from), h("label", { class: "field grow" }, h("span", null, "To ayah"), to)),
        h("div", { class: "row", style: { gap: "8px" } },
          h("button", { type: "button", class: "btn", onclick: () => { const a = Math.max(1, Math.min(meta.ayahs, +from.value || 1)), b = Math.max(a, Math.min(meta.ayahs, +to.value || a)); range = { from: a, to: b }; paintRange(); close(); playFrom(a); } }, icon("repeat"), "Repeat it"),
          range ? h("button", { type: "button", class: "btn ghost", onclick: () => { range = null; paintRange(); close(); toast("Range off."); } }, "Turn off") : null));
    }, { cls: "qr-sheet" });
  }
  const sleepBtn = h("button", { type: "button", class: "qp-chipbtn", "aria-label": "Sleep timer" }, icon("moon"), h("span", null, ""));
  const paintSleep = () => { const on = sleepAt || sleepEnd; sleepBtn.classList.toggle("on", !!on); sleepBtn.lastChild.textContent = sleepEnd ? "End" : sleepAt ? `${Math.max(1, Math.round((sleepAt - Date.now()) / 60000))}m` : ""; };
  sleepBtn.addEventListener("click", () => sheet("Sleep timer", (close) => {
    const pick = (mins, label) => h("button", { type: "button", class: "qr-jump-row", onclick: () => {
      clearTimeout(sleepTimer); sleepAt = 0; sleepEnd = false;
      if (mins === -1) sleepEnd = true;
      else if (mins > 0) { sleepAt = Date.now() + mins * 60000; sleepTimer = setTimeout(() => { sleepAt = 0; stop(); paintSleep(); toast("Sleep timer: recitation stopped. Sleep well."); }, mins * 60000); }
      paintSleep(); close(); toast(mins === 0 ? "Sleep timer off." : `The recitation will stop ${mins === -1 ? "at the end of this surah" : `in ${mins} minutes`}.`);
    } }, h("span", { class: "grow" }, h("b", null, label)));
    return h("div", { class: "stack" }, pick(5, "5 minutes"), pick(10, "10 minutes"), pick(15, "15 minutes"), pick(30, "30 minutes"), pick(60, "1 hour"), pick(-1, "End of this surah"), pick(0, "Off"));
  }, { cls: "qr-sheet" }));
  const sleepTick = setInterval(() => { if (sleepAt && fullEl?.isConnected) paintSleep(); }, 30000);
  onCleanup(() => clearInterval(sleepTick));
  moreBtn.addEventListener("click", () => sheet("Player", (close) => {
    const body = h("div", { class: "qp-opts" });
    const opt = (ic, label, sub, fn, on) => h("button", { type: "button", class: "qp-opt" + (on ? " on" : ""), onclick: fn }, icon(ic), h("span", { class: "grow" }, h("b", null, label), sub ? h("small", null, sub) : null));
    const sw = (ic, label, sub, get, set) => { const b = h("button", { type: "button", role: "switch", "aria-checked": String(!!get()), class: "qp-opt qp-opt-sw" + (get() ? " on" : ""), onclick: () => { set(!get()); b.classList.toggle("on", !!get()); b.setAttribute("aria-checked", String(!!get())); } }, icon(ic), h("span", { class: "grow" }, h("b", null, label), h("small", null, sub)), h("i", { class: "qp-sw", "aria-hidden": "true" })); return b; };
    const saveLabel = h("b", null, isSaved ? "Saved offline" : "Save this surah offline");
    const save = h("button", { type: "button", class: "qp-opt" + (isSaved ? " on" : ""), onclick: () => saveOffline(saveLabel) }, icon("download"), h("span", { class: "grow" }, saveLabel, h("small", null, "Plays with no data")));
    body.append(
      opt("layers", "Repeat a passage", range ? `Ayahs ${range.from}–${range.to}` : "Loop some ayahs, for memorising", () => { close(); rangeSheet(); }, !!range),
      sw("eye", "Scroll with the recitation", "The page follows the ayah", () => S.follow, (v) => { S.follow = v; setPref("follow", v ? 1 : 0); }),
      sw("next", "Go on to the next surah", "When this one ends", () => S.autonext, (v) => { S.autonext = v; setPref("autonext", v ? 1 : 0); }),
      save,
      opt("sliders", "Reading settings", "Script, size, theme, meanings", () => { close(); settingsSheet(); }));
    return body;
  }, { cls: "qr-sheet" }));
  const fPrev = h("button", { type: "button", class: "qp-line prev", dir: "rtl", lang: "ar", "aria-label": "Previous ayah", onclick: () => prev() });
  const fCur = h("p", { class: "qp-line cur", dir: "rtl", lang: "ar" });
  const fTr = h("p", { class: "qp-tr" });
  const fNext = h("button", { type: "button", class: "qp-line next", dir: "rtl", lang: "ar", "aria-label": "Next ayah", onclick: () => next() });
  const stage = h("div", { class: "qp-stage" }, fPrev, h("div", { class: "qp-cur" }, fCur, fTr), fNext);
  let sx = 0, sy = 0;
  stage.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  stage.addEventListener("touchend", (e) => { const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.6) (dx < 0 ? next : prev)(); }, { passive: true });
  const changeRec = h("button", { type: "button", class: "qp-f-reciter", "aria-label": "Change reciter" }, h("span", { class: "qp-avatar" }, initials(reciter.name)), h("span", { class: "grow" }, fName, fRecNote), icon("down"));
  changeRec.addEventListener("click", () => pickReciter());
  const closeFull = () => { fullEl?.classList.remove("open"); document.body.classList.remove("qp-lock"); };
  fullEl = h("div", { class: "qp-full", role: "dialog", "aria-modal": "true", "aria-label": "Qur'an player", "data-qr-theme": S.theme },
    h("div", { class: "qp-f-top" },
      h("button", { type: "button", class: "qp-m-btn", "aria-label": "Close the player", onclick: closeFull }, icon("down")),
      h("div", { class: "qp-f-head" }, fTitle, fNow),
      h("button", { type: "button", class: "qp-m-btn", "aria-label": "Reading settings", onclick: () => settingsSheet() }, icon("sliders"))),
    stage,
    h("div", { class: "qp-seekrow" }, seek, h("div", { class: "row between" }, tCur, tEnd)),
    h("div", { class: "qp-ctl" },
      repBtn,
      h("button", { type: "button", class: "qp-c-btn", "aria-label": "Previous ayah", onclick: () => prev() }, icon("skipprev")),
      fPlay,
      h("button", { type: "button", class: "qp-c-btn", "aria-label": "Next ayah", onclick: () => next() }, icon("skipnext")),
      rateBtn),
    h("div", { class: "qp-foot" }, changeRec, sleepBtn, moreBtn));
  fullEl.addEventListener("keydown", (e) => { if (e.key === "Escape") closeFull(); });
  function openFull() { paintNow(); paintTime(); fullEl.dataset.qrTheme = S.theme; fullEl.classList.add("open"); document.body.classList.add("qp-lock"); fPlay.focus(); }
  let seeking = false;
  seek.addEventListener("input", () => { seeking = true; if (reciter.mode !== "surah") tCur.textContent = `Ayah ${Math.max(1, Math.round((+seek.value / 1000) * meta.ayahs))}`; });
  seek.addEventListener("change", () => {
    seeking = false;
    if (reciter.mode === "surah" && audio.duration) audio.currentTime = (+seek.value / 1000) * audio.duration;
    else playFrom(Math.max(1, Math.round((+seek.value / 1000) * meta.ayahs)));
  });
  function paintTime() {
    const p = reciter.mode === "surah" ? (audio.duration ? audio.currentTime / audio.duration : 0) : playing ? playing / meta.ayahs : 0;
    miniBar.style.setProperty("--p", `${p * 100}%`);
    if (seeking) return;
    seek.value = String(Math.round(p * 1000));
    seek.style.setProperty("--p", `${p * 100}%`);
    if (reciter.mode === "surah") { tCur.textContent = clock(audio.currentTime); tEnd.textContent = audio.duration ? clock(audio.duration) : ""; }
    else { tCur.textContent = playing ? `Ayah ${playing}` : "Ayah 1"; tEnd.textContent = `of ${meta.ayahs}`; }
  }
  function paintNow() {
    const at = (k) => ayahs.find((x) => x.a === k), k = playing || 1, a = at(k), pa = at(k - 1), na = at(k + 1);
    miniTitle.textContent = playing ? `${meta.name} · ${n}:${playing}` : meta.name;
    fNow.textContent = playing ? `${meta.name} · ayah ${playing} of ${meta.ayahs}` : `${meta.name} · ${meta.ayahs} ayahs`;
    fPrev.textContent = pa ? arabicOf(pa) : ""; fPrev.hidden = !pa;
    fNext.textContent = na ? arabicOf(na) : ""; fNext.hidden = !na;
    folF.clear();
    const txt = a ? arabicOf(a) : "", len = txt.length;
    fCur.textContent = txt; fCur.scrollTop = 0;
    fCur.dataset.len = len > 600 ? "xl" : len > 300 ? "l" : len > 150 ? "m" : "s";
    const tr = (S.en && a?.en) || (S.ha && a?.ha) || "";
    fTr.textContent = tr; fTr.hidden = !tr;
    if (!S.hide) { folF.bind(fCur); folF.set(curP()); }
    paintTime();
  }
  const setPlayUi = (on) => {
    for (const b of [miniPlay, fPlay]) { b.replaceChildren(icon(on ? "pause" : "play")); b.setAttribute("aria-label", on ? "Pause" : "Play"); }
    mini.classList.toggle("on", on); if (!on) catchUp.hidden = true;
    heroPlay?.replaceChildren(icon(on ? "pause" : "play"), h("span", null, on ? "Pause" : playing ? "Resume" : "Play surah"));
    for (const b of main.querySelectorAll(".qr-ap")) b.replaceChildren(icon(on && Number(b.closest("[data-a]")?.dataset.a) === playing ? "pause" : "play"));
  };
  const drawReciter = () => {
    miniSub.textContent = reciter.name; fName.textContent = reciter.name; fRecNote.textContent = recNote(reciter);
    changeRec.querySelector(".qp-avatar").textContent = initials(reciter.name);
    if (heroRec) heroRec.lastChild.textContent = reciter.name;
    isSaved = false; surahSaved().then((on) => { isSaved = on; });
  };
  async function pickReciter() {
    // A preview in the sheet pauses the recitation (one sound at a time); it picks up again if the reciter stays.
    const was = playing && !audio.paused;
    const id = await reciterSheet(reciter.id);
    if (!id || id === reciter.id) { if (was && audio.paused) audio.play().catch(() => {}); return; }
    audio.pause(); reciter = reciterById(id); setPref("reciter", id); surahLoaded = false; timing = null; drawReciter();
    toast(`Reciter: ${reciter.name}`);
    if (was) playFrom(playing);
  }

  // ---------- reading settings and Go to ----------
  const seg = (opts, cur, onPick, label) => h("div", { class: "seg qr-seg", role: "radiogroup", "aria-label": label }, opts.map(([v, l]) => h("button", { type: "button", role: "radio", "aria-checked": String(v === cur), class: v === cur ? "on" : "", onclick: () => onPick(v) }, l)));
  const switchRow = (label, on, set) => h("label", { class: "qr-switch" }, h("span", null, label), h("input", { type: "checkbox", role: "switch", checked: on, onchange: (e) => set(e.target.checked) }));
  function settingsSheet() {
    sheet("Reading settings", (close) => {
      const body = h("div", { class: "stack qr-settings" });
      const preview = h("p", { class: "qr-preview", dir: "rtl", lang: "ar" }, arabicOf(ayahs[0]));
      const paint = () => body.replaceChildren(
        preview,
        h("label", { class: "field" }, h("span", null, "Script"), seg([["uthmani", "Uthmani"], ["indopak", "IndoPak"]], S.script, async (v) => { if (v === "indopak" && !(await loadIndopak())) return; S.script = v; S.font = FONTS[v].some(([f]) => f === S.font) ? S.font : FONTS[v][0][0]; setPref("script", v); setPref("font", S.font); apply(); drawAyahs(); preview.textContent = arabicOf(ayahs[0]); paint(); }, "Script")),
        h("label", { class: "field" }, h("span", null, "Typeface"), seg(FONTS[S.script], S.font, (v) => { S.font = v; setPref("font", v); apply(); paint(); }, "Typeface")),
        h("label", { class: "field" }, h("span", null, `Arabic size · ${S.size}px`), h("input", { type: "range", min: 20, max: 64, step: 2, value: S.size, oninput: (e) => { S.size = +e.target.value; setPref("px", S.size); apply(); e.target.previousSibling.textContent = `Arabic size · ${S.size}px`; } })),
        h("label", { class: "field" }, h("span", null, `Line height · ${S.lh.toFixed(1)}`), h("input", { type: "range", min: 1.6, max: 3.2, step: 0.1, value: S.lh, oninput: (e) => { S.lh = +e.target.value; setPref("lh", S.lh); apply(); e.target.previousSibling.textContent = `Line height · ${S.lh.toFixed(1)}`; } })),
        h("label", { class: "field" }, h("span", null, "Reading mode"), seg([["verse", "Verse by verse"], ["mushaf", "Mushaf page"]], S.mode, (v) => { S.mode = v; setPref("mode", v); apply(); drawAyahs(); paint(); }, "Reading mode")),
        h("label", { class: "field" }, h("span", null, "Theme"), h("div", { class: "qr-themes" }, THEMES.map(([v, l]) => h("button", { type: "button", class: `qr-theme-sw t-${v}` + (v === S.theme ? " on" : ""), "aria-pressed": String(v === S.theme), onclick: () => { S.theme = v; setPref("theme", v); apply(); fullEl.dataset.qrTheme = v; paint(); } }, h("i", { "aria-hidden": "true" }), l)))),
        h("label", { class: "field" }, h("span", null, "Meanings"), h("div", { class: "row wrap" },
          h("button", { type: "button", class: "chip" + (S.en ? " on" : ""), "aria-pressed": String(S.en), onclick: () => { S.en = !S.en; setPref("en", S.en ? 1 : 0); main.querySelectorAll(".qr-en").forEach((x) => (x.hidden = !S.en)); if (S.mode === "mushaf") drawAyahs(); paint(); } }, "English"),
          ayahs.some((a) => a.ha) ? h("button", { type: "button", class: "chip" + (S.ha ? " on" : ""), "aria-pressed": String(S.ha), onclick: () => { S.ha = !S.ha; setPref("ha", S.ha ? 1 : 0); main.querySelectorAll(".qr-ha").forEach((x) => (x.hidden = !S.ha)); if (S.mode === "mushaf") drawAyahs(); paint(); } }, "Hausa") : null)),
        h("div", { class: "qr-switches" },
          switchRow("Scroll with the recitation", S.follow, (v) => { S.follow = v; setPref("follow", v ? 1 : 0); }),
          switchRow("Memorise: hide the Arabic until tapped", S.hide, (v) => { S.hide = v; apply(); if (v) toast("Recite from memory, then tap the Arabic to check it."); }),
          switchRow("Go on to the next surah when one ends", S.autonext, (v) => { S.autonext = v; setPref("autonext", v ? 1 : 0); })),
        h("button", { type: "button", class: "btn soft", onclick: () => { close(); pickReciter(); } }, icon("speaker"), `Reciter: ${reciter.name}`));
      paint();
      return body;
    }, { cls: "qr-sheet" });
  }
  function jumpSheet() {
    sheet("Go to", (close) => {
      const sIn = h("input", { class: "input", type: "search", placeholder: "Surah name or number", "aria-label": "Find a surah" });
      const sList = h("div", { class: "qr-jump-list" });
      const drawS = () => { const v = sIn.value.trim().toLowerCase().replace(/['’\-\s]/g, ""); sList.replaceChildren(...SURAHS.filter((x) => !v || String(x.n) === v || `${x.name}${x.en}`.toLowerCase().replace(/['’\-\s]/g, "").includes(v)).slice(0, 40).map((x) => h("button", { type: "button", class: "qr-jump-row" + (x.n === n ? " on" : ""), onclick: () => { close(); go(`/deen/quran/${x.n}`); } }, h("span", { class: "qr-jump-n" }, String(x.n)), h("span", { class: "grow" }, h("b", null, x.name), h("small", null, `${x.en} · ${x.ayahs}`)), h("span", { dir: "rtl", lang: "ar" }, x.ar)))); };
      sIn.addEventListener("input", drawS); drawS();
      const aIn = h("input", { class: "input", type: "number", min: 1, max: meta.ayahs, placeholder: `Ayah 1–${meta.ayahs}`, "aria-label": "Ayah number" });
      const goAyah = () => { const v = +aIn.value; if (v >= 1 && v <= meta.ayahs) { close(); main.querySelector(`[data-a="${v}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" }); } else toast(`Enter an ayah from 1 to ${meta.ayahs}.`); };
      aIn.addEventListener("keydown", (e) => { if (e.key === "Enter") goAyah(); });
      return h("div", { class: "stack" },
        h("div", { class: "row" }, aIn, h("button", { type: "button", class: "btn soft small", onclick: goAyah }, "Go to ayah")),
        h("h4", { class: "qr-rgroup" }, "Juz"), h("div", { class: "qr-juz" }, JUZ.map(([s, a], i) => h("button", { type: "button", class: "chip", onclick: () => { close(); go(`/deen/quran/${s}?a=${a}`); } }, String(i + 1)))),
        h("h4", { class: "qr-rgroup" }, "Surah"), sIn, sList);
    }, { cls: "qr-sheet" });
  }

  // ---------- the page ----------
  const words = ayahs.reduce((k, a) => k + String(a.ar || "").split(/\s+/).length, 0);
  const minutes = Math.max(1, Math.round(words / 55)); // about 55 words a minute, read aloud with care
  const heroPlay = h("button", { type: "button", class: "qr-h-play" }, icon("play"), h("span", null, "Play surah"));
  heroPlay.addEventListener("click", () => { if (!playing) playFrom(1); else toggle(); });
  const heroRec = h("button", { type: "button", class: "qr-h-rec", "aria-label": "Change reciter" }, icon("speaker"), h("span", null, reciter.name));
  heroRec.addEventListener("click", pickReciter);
  const hero = h("header", { class: "qr-hero" },
    h("span", { class: "qr-hero-pat", "aria-hidden": "true" }),
    h("div", { class: "qr-hero-in" },
      h("p", { class: "qr-hero-n" }, `Surah ${meta.n}`),
      h("p", { class: "qr-title", dir: "rtl", lang: "ar" }, `سُورَةُ ${meta.ar}`),
      h("h2", null, meta.name),
      h("p", { class: "qr-hero-en" }, meta.en),
      h("div", { class: "qr-hero-chips" },
        h("span", null, icon(meta.type === "Madani" || /madin/i.test(meta.type) ? "mosque" : "kaaba"), meta.type),
        h("span", null, icon("book"), `${meta.ayahs} ayahs`),
        h("span", null, icon("layers"), `Juz ${juzOf(n, 1)}`),
        h("span", null, icon("clock"), `~${minutes} min`)),
      h("div", { class: "qr-hero-acts" }, heroPlay, heroRec),
      bookmark ? h("button", { type: "button", class: "qr-h-resume", onclick: () => main.querySelector(`[data-a="${bookmark}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" }) }, icon("bookmark"), `Continue from ayah ${bookmark}`) : null));
  const toolbar = h("div", { class: "qr-toolbar qr-bar" },
    h("button", { type: "button", class: "chip", onclick: jumpSheet }, icon("search"), "Go to"),
    h("button", { type: "button", class: "chip", onclick: () => { S.mode = S.mode === "verse" ? "mushaf" : "verse"; setPref("mode", S.mode); apply(); drawAyahs(); } }, icon("book"), "Mushaf / Verses"),
    h("button", { type: "button", class: "chip", onclick: () => { S.en = !S.en; setPref("en", S.en ? 1 : 0); main.querySelectorAll(".qr-en").forEach((x) => (x.hidden = !S.en)); if (S.mode === "mushaf") drawAyahs(); } }, icon("globe"), "Meaning"),
    h("button", { type: "button", class: "chip", onclick: () => { S.size = Math.max(20, S.size - 2); setPref("px", S.size); apply(); }, "aria-label": "Smaller Arabic" }, "A−"),
    h("button", { type: "button", class: "chip", onclick: () => { S.size = Math.min(64, S.size + 2); setPref("px", S.size); apply(); }, "aria-label": "Larger Arabic" }, "A+"),
    h("button", { type: "button", class: "chip", onclick: settingsSheet }, icon("sliders"), "Settings"));
  const progress = h("i", { class: "qr-progress", "aria-hidden": "true" });
  const onScroll = () => { const r = list.getBoundingClientRect(); const p = Math.min(1, Math.max(0, (innerHeight * 0.5 - r.top) / Math.max(1, r.height))); progress.style.setProperty("--p", `${p * 100}%`); };
  addEventListener("scroll", onScroll, { passive: true }); onCleanup(() => removeEventListener("scroll", onScroll));
  const done = h("section", { class: "qr-done" },
    h("span", { class: "qr-done-ic", "aria-hidden": "true" }, icon("check")),
    h("h3", null, `صَدَقَ ٱللَّهُ ٱلْعَظِيمُ`),
    h("p", { class: "muted small" }, `You've reached the end of ${meta.name}.`),
    h("div", { class: "row wrap", style: { gap: "8px", justifyContent: "center" } },
      h("button", { type: "button", class: "btn soft small", onclick: async (e) => { e.currentTarget.disabled = true; await saveMark(meta.ayahs); } }, icon("check"), "Mark as read"),
      n < 114 ? h("a", { class: "btn small", href: `/deen/quran/${n + 1}`, "data-link": "" }, `Next: ${SURAHS[n].name}`, icon("next")) : null));
  const prevS = n > 1 ? h("a", { class: "btn ghost small", href: `/deen/quran/${n - 1}`, "data-link": "" }, icon("back"), SURAHS[n - 2].name) : h("span");
  const nextS = n < 114 ? h("a", { class: "btn ghost small", href: `/deen/quran/${n + 1}`, "data-link": "" }, SURAHS[n].name, icon("next")) : h("span");
  apply(); drawAyahs();
  main.replaceChildren(progress,
    h("div", { class: "qr-page" }, hero, toolbar,
      n !== 1 && n !== 9 ? h("p", { class: "qr-basmala", dir: "rtl", lang: "ar" }, BASMALA) : null,
      text.complete === false ? h("p", { class: "notice info small" }, "The meanings couldn't all be fetched just now; they will show next time.") : null,
      list, done,
      h("div", { class: "row between dn-surah-nav" }, prevS, nextS),
      h("p", { class: "tiny muted center dn-reader-credit" }, `Text: Madinah Uthmani (Tanzil) and IndoPak (Quran.com). Meanings: Saheeh International (English) and Abubakar Mahmud Gumi (Hausa). Audio: everyayah.com, islamic.network and mp3quran.net. A translation gives the meaning; only the Arabic is the Qur'an. Ask ${who} for tafsir from any ayah.`)));
  for (const el of document.querySelectorAll(".qr-player, .qp-full")) el.remove();
  playerEl = mini; document.body.append(mini, fullEl); document.body.classList.add("has-qplayer"); // v2.90.1 Simrah's bubble moves above the player
  drawReciter(); paintNow(); paintRange();
  const jump = Number(query.get("a"));
  if (jump > 1) requestAnimationFrame(() => main.querySelector(`[data-a="${jump}"]`)?.scrollIntoView({ block: "center" }));
  if (query.get("play") === "1") playFrom(jump || 1);
}
