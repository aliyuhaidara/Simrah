// v2.22 The Qur'an reader, rebuilt.
//   Script      Uthmani (Madinah mushaf text) or IndoPak, with Amiri Quran, Scheherazade New or Noto Naskh typefaces
//               served from this app (the CSP allows same-origin fonts only), full tashkeel, size and line height.
//   Modes       verse by verse (cards with meanings and actions) or Mushaf (continuous text with ayah markers).
//   Themes      light, sepia, dark and night, for the reader only.
//   Audio       44 reciters: ayah-by-ayah voices stream one file per ayah and preload only the next one; full-surah
//               voices stream the surah file and follow each ayah from mp3quran's timings. Media Session gives lock-
//               screen and headphone controls, so recitation keeps playing in the background.
//   Phones      a sticky compact player, a jump sheet (surah, juz, ayah), and a tap on any ayah for its actions
//               (play from here, bookmark, copy, share, tafsir, translation).
import { api } from "../api.js";
import { go, state } from "../main.js";
import { h, icon, sheet, toast } from "../ui.js";
import { openExport } from "../export.js";
import { stop as stopVoice } from "../voice.js";
import { JUZ, SURAHS, globalAyah, juzOf } from "../deen/quran.js";
import { RECITERS, ayahFile, reciterById, surahFile } from "../deen/reciters.js";
import { lowData } from "../datameter.js";
import { quranStoryButton } from "../deen/storyVideo.js";
import { shareQuranVerse } from "../deen/quranCard.js";
import { deenData, forgetDeen, now } from "./deen.js";

const pref = (k, d) => { try { const v = localStorage.getItem("quran-" + k); return v === null ? d : v; } catch { return d; } };
const setPref = (k, v) => { try { localStorage.setItem("quran-" + k, String(v)); } catch { /* private */ } };
const BASMALA = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ";
const AR_NUM = (n) => String(n).replace(/\d/g, (x) => "٠١٢٣٤٥٦٧٨٩"[x]);
const FONTS = { uthmani: [["amiri", "Amiri Quran"], ["scheherazade", "Scheherazade"], ["naskh", "Naskh"]], indopak: [["naskh", "Naskh (IndoPak)"], ["scheherazade", "Scheherazade"]] };
const THEMES = [["light", "Light"], ["sepia", "Sepia"], ["dark", "Dark"], ["night", "Night"]];
const css = () => { if (!document.getElementById("v222-style")) document.head.append(h("link", { id: "v222-style", rel: "stylesheet", href: "/css/v222.css?v=2.22.0" })); };

/** Picks a reciter: a searchable list, grouped, each with a Listen button. Resolves with the chosen id (or null). */
export function reciterSheet(current) {
  let sample = null;
  {
    return sheet("Choose a reciter", (close) => {
      const q = h("input", { class: "input", type: "search", placeholder: `Search ${RECITERS.length} reciters`, "aria-label": "Search reciters" });
      const list = h("div", { class: "qr-reciters", role: "radiogroup", "aria-label": "Reciters" });
      const draw = () => {
        const t = q.value.trim().toLowerCase();
        const rows = RECITERS.filter((r) => !t || `${r.name} ${r.note} ${r.ar}`.toLowerCase().includes(t));
        const group = (label, items) => items.length ? [h("h4", { class: "qr-rgroup" }, label), ...items.map((r) => {
          const listen = h("button", { type: "button", class: "icon-btn", "aria-label": `Listen to ${r.name}` }, icon("play"));
          listen.addEventListener("click", (e) => {
            e.stopPropagation(); sample?.pause();
            sample = new Audio(r.mode === "ayah" ? ayahFile(r, { g: 1, surah: 1, ayah: 1, light: true }) : surahFile(r, 1));
            sample.play().catch(() => toast("Couldn't play that just now. Check the connection."));
          });
          return h("div", { role: "radio", tabindex: 0, "aria-checked": String(r.id === current), class: "qr-reciter" + (r.id === current ? " on" : ""), onclick: () => close(r.id), onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); close(r.id); } } },
            h("span", { class: "qr-reciter-tx" }, h("b", null, r.name), h("small", null, r.note), h("small", { dir: "rtl", lang: "ar", class: "qr-reciter-ar" }, r.ar)), listen);
        })] : [];
        list.replaceChildren(...group("Ayah by ayah", rows.filter((r) => r.mode === "ayah")), ...group("Full surah (follows each ayah)", rows.filter((r) => r.mode === "surah")));
      };
      q.addEventListener("input", draw); draw();
      return h("div", { class: "stack" }, q, list, h("p", { class: "tiny muted" }, "Audio streams as you listen; only the next ayah is fetched ahead, to save data."));
    }, { cls: "qr-sheet" }).then((v) => { sample?.pause(); return v || null; });
  }
}

export async function deenSurah({ main, setTitle, params, query, onCleanup }) {
  css();
  const n = Number(params.n);
  const meta = SURAHS[n - 1];
  if (!meta) return go("/deen/quran", { replace: true });
  setTitle(meta.name, "/deen/quran");
  main.className = "main deen-main quran-main qr-main";
  main.replaceChildren(h("div", { class: "card center" }, h("i", { class: "boot-mark" }), h("p", { class: "muted" }, `Opening ${meta.name}…`)));
  const who = state.config.assistantName;
  const [text, d] = await Promise.all([api.get(`/api/deen/quran/${n}`), deenData().catch(() => null)]);
  const t = d ? now(d) : null;
  const bookmark = d?.settings?.quran?.last?.s === n ? d.settings.quran.last.a : 0;

  // ---------- reader settings (kept on this phone) ----------
  const S = {
    script: pref("script", "uthmani"), font: pref("font", "amiri"), size: Math.max(20, Math.min(64, Number(pref("px", "32")) || 32)), lh: Math.max(1.6, Math.min(3.2, Number(pref("lh", "2.3")) || 2.3)),
    mode: pref("mode", "verse"), theme: pref("theme", "light"), en: pref("en", "1") === "1", ha: pref("ha", "0") === "1", follow: pref("follow", "1") === "1",
    repeat: Number(pref("repeat", "1")) || 1, rate: Number(pref("rate", "1")) || 1, hide: false,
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
  let audio = new Audio(); audio.preload = "auto";
  let ahead = new Audio(); ahead.preload = "auto"; ahead.muted = true; // only the next ayah is fetched ahead
  let playing = 0, played = 0, timing = null, surahLoaded = false;
  // The player is mounted on <body>: the page animates with a transform, which would pin a fixed element to the page.
  onCleanup(() => { audio.pause(); audio.removeAttribute("src"); ahead.removeAttribute("src"); stopVoice(); playerEl?.remove(); try { navigator.mediaSession.metadata = null; } catch { /* fine */ } });
  let playerEl = null;
  const light = () => lowData();
  const urlFor = (a) => ayahFile(reciter, { g: globalAyah(n, a), surah: n, ayah: a, light: light() });
  async function loadTiming() {
    if (reciter.mode !== "surah") return null;
    if (!reciter.timing) return null;
    try { const r = await api.get(`/api/deen/quran-timing/${reciter.timing}/${n}`); return r.ayahs?.length ? r.ayahs : null; } catch { return null; }
  }
  function mark(a) {
    for (const x of main.querySelectorAll(".qr-playing")) x.classList.remove("qr-playing");
    for (const el of main.querySelectorAll(`[data-a="${a}"]`)) el.classList.add("qr-playing");
    const el = main.querySelector(`.qr-ayah[data-a="${a}"], .qr-m-ayah[data-a="${a}"]`);
    if (S.follow && el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    pAyah.textContent = `${n}:${a}`;
    try { navigator.mediaSession.metadata = new MediaMetadata({ title: `${meta.name} · ayah ${a}`, artist: reciter.name, album: "The Noble Qur'an", artwork: [{ src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }] }); } catch { /* not supported */ }
  }
  async function playFrom(a) {
    a = Math.max(1, Math.min(meta.ayahs, a));
    clearHo(); audio.muted = false;
    playing = a; played = 0; mark(a); setPlayUi(true);
    audio.playbackRate = S.rate;
    if (reciter.mode === "surah") {
      if (!surahLoaded) { audio.src = surahFile(reciter, n); surahLoaded = true; timing = await loadTiming(); }
      const at = timing?.find((x) => x.a === a);
      const seek = () => { if (at) audio.currentTime = at.s / 1000; else if (a > 1) toast("This reciter plays the whole surah; ayah timings aren't available, so it starts from the beginning."); };
      if (audio.readyState >= 1) seek(); else audio.addEventListener("loadedmetadata", seek, { once: true });
    } else {
      audio.src = urlFor(a);
      if (a < meta.ayahs) { ahead.src = urlFor(a + 1); ahead.load(); } else ahead.removeAttribute("src");
    }
    try { await audio.play(); } catch (e) { if (e?.name !== "AbortError") { toast("The recitation needs a connection."); stop(); } }
  }
  function stop() { clearHo(); audio.pause(); setPlayUi(false); }
  function toggle() { if (!audio.paused) return stop(); if (playing) { audio.play().then(() => setPlayUi(true)).catch(() => playFrom(playing)); } else playFrom(firstVisible()); }
  const next = () => (playing < meta.ayahs ? playFrom(playing + 1) : stop());
  const prev = () => playFrom(Math.max(1, (playing || 1) - 1));
  // Two players take turns: while one speaks, the other already holds the next ayah, so recitation flows with no pause.
  const on = (type, fn) => { for (const el of [audio, ahead]) el.addEventListener(type, (e) => { if (e.target === audio) fn(e); }); };
  let hoTimer = 0;
  const clearHo = () => { clearTimeout(hoTimer); hoTimer = 0; };
  function handoff() {
    clearHo();
    if (reciter.mode !== "ayah" || !playing || playing >= meta.ayahs || audio.paused) return false;
    if (!ahead.getAttribute("src") || ahead.readyState < 2) return false;
    const old = audio; audio = ahead; ahead = old;
    audio.muted = false; audio.playbackRate = S.rate; audio.currentTime = 0;
    audio.play().catch(() => {});
    old.muted = true; old.pause();
    playing += 1; played = 0; mark(playing);
    if (playing < meta.ayahs) { ahead.src = urlFor(playing + 1); ahead.load(); } else ahead.removeAttribute("src");
    return true;
  }
  on("ended", () => {
    clearHo();
    if (reciter.mode === "surah") { if (n < 114 && pref("autonext", "0") === "1") go(`/deen/quran/${n + 1}?play=1`); else stop(); return; }
    if (!playing) return;
    played++;
    if (played < S.repeat) { audio.currentTime = 0; audio.play().catch(() => stop()); return; }
    next();
  });
  on("timeupdate", () => {
    if (reciter.mode === "ayah") {
      // Start the next ayah a hair before this one ends, once it has been repeated as often as asked.
      if (!hoTimer && played + 1 >= S.repeat && audio.duration && !audio.paused) {
        const left = ((audio.duration - audio.currentTime) / (audio.playbackRate || 1)) * 1000;
        if (left < 600) hoTimer = setTimeout(handoff, Math.max(0, left - 45));
      }
      return;
    }
    if (!timing) return;
    const ms = audio.currentTime * 1000;
    const cur = timing.find((x) => ms >= x.s && ms < x.e);
    if (cur && cur.a !== playing) {
      // Repeat in surah mode: jump back to the start of the ayah until it has played S.repeat times.
      if (S.repeat > 1 && playing && cur.a === playing + 1 && ++played < S.repeat) { const at = timing.find((x) => x.a === playing); if (at) { audio.currentTime = at.s / 1000; return; } }
      played = 0; playing = cur.a; mark(cur.a);
    }
    pBar.style.setProperty("--p", `${audio.duration ? (audio.currentTime / audio.duration) * 100 : 0}%`);
  });
  on("error", () => {
    if (!audio.getAttribute("src")) return;
    // A missing lighter file: try the fuller one once, then fall back to Alafasy for this ayah.
    const src = audio.currentSrc || audio.src;
    if (reciter.mode === "ayah" && light() && !audio.dataset.fb) { audio.dataset.fb = "1"; audio.src = ayahFile(reciter, { g: globalAyah(n, playing), surah: n, ayah: playing }); audio.play().catch(() => {}); return; }
    delete audio.dataset.fb;
    if (reciter.mode === "surah") { toast(`${reciter.name} isn't available for this surah. Playing Mishary Alafasy instead.`); reciter = reciterById("ar.alafasy"); surahLoaded = false; drawPlayer(); playFrom(playing || 1); return; }
    void src; toast("The recitation couldn't be played just now."); stop();
  });
  for (const [act, fn] of [["play", () => toggle()], ["pause", () => stop()], ["nexttrack", () => next()], ["previoustrack", () => prev()]]) { try { navigator.mediaSession.setActionHandler(act, fn); } catch { /* not supported */ } }

  // ---------- the ayahs ----------
  const ayahs = text.ayahs;
  const firstVisible = () => Number([...main.querySelectorAll("[data-a]")].find((x) => x.getBoundingClientRect().top > 90)?.dataset.a) || 1;
  async function saveMark(a) {
    try {
      const r = await api.post("/api/deen/quran/read", { surah: n, ayah: a, day: t?.key || "" });
      for (const x of main.querySelectorAll(".qr-marked")) x.classList.remove("qr-marked");
      for (const x of main.querySelectorAll(`[data-a="${a}"]`)) x.classList.add("qr-marked");
      forgetDeen();
      toast(r.offline ? "Bookmark saved on your phone. It will be sent when you're back online." : r.finished ? "You've finished the whole Qur'an. Allahu akbar! May Allah accept it." : r.gained ? `Saved. ${r.gained} ayah${r.gained === 1 ? "" : "s"} read today.` : "Bookmark saved.");
    } catch (e) { toast(e.message); }
  }
  function ayahSheet(a) {
    sheet(`${meta.name} · ${n}:${a.a}`, (close) => {
      const act = (ic, label, fn) => h("button", { type: "button", class: "qr-act", onclick: async () => { close(); await fn(); } }, icon(ic), h("span", null, label));
      return h("div", { class: "stack" },
        h("p", { class: "qr-sheet-ar", dir: "rtl", lang: "ar" }, arabicOf(a)),
        a.en ? h("p", { class: "small" }, a.en) : null,
        h("div", { class: "qr-acts" },
          act("play", "Play from here", () => playFrom(a.a)),
          act("flag", "I've read up to here", () => saveMark(a.a)),
          act("copy", "Copy", async () => { try { await navigator.clipboard.writeText([`${meta.name} ${n}:${a.a}`, arabicOf(a), a.en || ""].filter(Boolean).join("\n\n")); toast("Verse and translation copied."); } catch { toast("Couldn't copy on this device."); } }),
          act("share", "Share", async () => { try { await shareQuranVerse(meta, a); api.post("/api/events", { kind: "deen.share", detail: { what: "ayah", id: `${n}:${a.a}`, title: `${meta.name} ${n}:${a.a}` } }, { noOffline: true }).catch(() => {}); } catch (e) { toast(e.message || "Couldn't open sharing."); } }),
          act("chat", "Tafsir & meaning", () => go(`/deen/ask?q=${encodeURIComponent(`Give the tafsir of ${meta.name}, ayah ${a.a}: "${(a.en || "").slice(0, 300)}"`)}`)),
          act("download", "Save as PDF", () => openExport({ title: `${meta.name} · ayah ${a.a}`, kind: "Qur'an verse", blocks: [{ t: "h", level: 3, runs: [{ text: `${meta.name} · ${n}:${a.a}` }] }, { t: "p", runs: [{ text: arabicOf(a) }] }, ...(a.en ? [{ t: "p", runs: [{ text: a.en }] }] : []), { t: "p", runs: [{ text: `Qur'an ${n}:${a.a} · ${meta.name} (${meta.en})` }] }] }, { only: "pdf" }))),
        state.config?.features?.deenStories !== false ? quranStoryButton({ title: `${meta.name} · ${n}:${a.a}`, reference: `${meta.name} · ${n}:${a.a}`, arabic: a.ar, text: [a.en || "", S.ha ? a.ha || "" : ""].filter(Boolean).join("\n\n"), audioUrl: `/api/deen/quran-audio/${globalAyah(n, a.a)}${reciter.mode === "ayah" ? `?r=${encodeURIComponent(reciter.id)}` : ""}` }) : null);
    }, { cls: "qr-sheet" });
  }
  const list = h("div", { class: "qr-ayahs" });
  function drawAyahs() {
    if (S.mode === "mushaf") {
      list.replaceChildren(h("div", { class: "qr-mushaf", dir: "rtl", lang: "ar" }, ...ayahs.map((a) => h("span", { class: "qr-m-ayah" + (a.a === bookmark ? " qr-marked" : ""), "data-a": a.a, tabindex: 0, role: "button", "aria-label": `Ayah ${a.a}`, onclick: () => ayahSheet(a), onkeydown: (e) => { if (e.key === "Enter") ayahSheet(a); } }, arabicOf(a), " ", h("span", { class: "qr-no" }, `۝${AR_NUM(a.a)}`), " "))),
        S.en || S.ha ? h("details", { class: "qr-m-trans card flat" }, h("summary", null, "Meanings for this surah"), ...ayahs.map((a) => h("p", { class: "small" }, h("b", null, `${a.a}. `), S.en ? a.en : a.ha))) : null);
      return;
    }
    list.replaceChildren(...ayahs.map((a) => {
      const play = h("button", { class: "icon-btn qr-ap", type: "button", "aria-label": `Play ayah ${a.a}`, onclick: (e) => { e.stopPropagation(); playing === a.a && !audio.paused ? stop() : playFrom(a.a); } }, icon("play"));
      const more = h("button", { class: "icon-btn", type: "button", "aria-label": `More for ayah ${a.a}`, onclick: (e) => { e.stopPropagation(); ayahSheet(a); } }, icon("more"));
      const ar = h("p", { class: "qr-ar", dir: "rtl", lang: "ar" }, arabicOf(a), " ", h("span", { class: "qr-no", "aria-hidden": "true" }, `۝${AR_NUM(a.a)}`));
      ar.addEventListener("click", () => { if (S.hide) ar.classList.toggle("peek"); else ayahSheet(a); });
      return h("article", { class: "qr-ayah" + (a.a === bookmark ? " qr-marked" : ""), id: `a${a.a}`, "data-a": a.a },
        h("div", { class: "qr-ayah-bar" }, h("span", { class: "qr-ref" }, `${n}:${a.a}`), h("span", { class: "grow" }), play,
          h("button", { class: "icon-btn", type: "button", "aria-label": `Bookmark ayah ${a.a}`, onclick: () => saveMark(a.a) }, icon("flag")),
          h("button", { class: "icon-btn", type: "button", "aria-label": `Share ayah ${a.a}`, onclick: () => shareQuranVerse(meta, a).catch((e) => toast(e.message || "Couldn't share.")) }, icon("share")), more),
        ar,
        a.en ? h("p", { class: "qr-en", hidden: !S.en }, a.en) : null,
        a.ha ? h("p", { class: "qr-ha", lang: "ha", hidden: !S.ha }, a.ha) : null);
    }));
  }

  // ---------- controls ----------
  const pAyah = h("b", { class: "qr-p-ayah" }, `${n}:1`);
  const pBar = h("i", { class: "qr-p-bar" });
  const pName = h("button", { type: "button", class: "qr-p-reciter", "aria-label": "Change reciter" });
  const pPlay = h("button", { type: "button", class: "qr-p-play", "aria-label": "Play" }, icon("play"));
  const setPlayUi = (on) => { pPlay.replaceChildren(icon(on ? "pause" : "play")); pPlay.setAttribute("aria-label", on ? "Pause" : "Play"); for (const b of main.querySelectorAll(".qr-ap")) b.replaceChildren(icon(on && Number(b.closest("[data-a]")?.dataset.a) === playing ? "pause" : "play")); };
  pPlay.addEventListener("click", toggle);
  const drawPlayer = () => pName.replaceChildren(h("small", null, reciter.mode === "surah" ? "Full surah" : "Reciter"), h("span", null, reciter.name), icon("down"));
  pName.addEventListener("click", async () => {
    const id = await reciterSheet(reciter.id);
    if (!id || id === reciter.id) return;
    const was = playing && !audio.paused;
    audio.pause(); reciter = reciterById(id); setPref("reciter", id); surahLoaded = false; timing = null; drawPlayer();
    toast(`Reciter: ${reciter.name}`);
    if (was) playFrom(playing);
  });
  const rateBtn = h("button", { type: "button", class: "qr-p-small", "aria-label": "Playback speed" }, `${S.rate}×`);
  rateBtn.addEventListener("click", () => { S.rate = S.rate === 1 ? 1.25 : S.rate === 1.25 ? 0.75 : 1; audio.playbackRate = S.rate; setPref("rate", S.rate); rateBtn.textContent = `${S.rate}×`; });
  const repBtn = h("button", { type: "button", class: "qr-p-small", "aria-label": "Repeat each ayah" }, icon("repeat"), h("span", null, `×${S.repeat}`));
  repBtn.addEventListener("click", () => { S.repeat = S.repeat === 1 ? 3 : S.repeat === 3 ? 5 : S.repeat === 5 ? 10 : 1; setPref("repeat", S.repeat); repBtn.lastChild.textContent = `×${S.repeat}`; toast(S.repeat > 1 ? `Each ayah ${S.repeat} times, for memorising.` : "Repeat off."); });
  const player = h("div", { class: "qr-player", role: "region", "aria-label": "Recitation player" }, pBar,
    h("div", { class: "qr-p-row" }, pName,
      h("div", { class: "qr-p-ctl" }, h("button", { type: "button", class: "qr-p-small", "aria-label": "Previous ayah", onclick: prev }, icon("skipprev")), pPlay, h("button", { type: "button", class: "qr-p-small", "aria-label": "Next ayah", onclick: next }, icon("skipnext"))),
      h("div", { class: "qr-p-meta" }, pAyah, rateBtn, repBtn)));
  drawPlayer();

  const seg = (opts, cur, onPick, label) => h("div", { class: "seg qr-seg", role: "radiogroup", "aria-label": label }, opts.map(([v, l]) => h("button", { type: "button", role: "radio", "aria-checked": String(v === cur), class: v === cur ? "on" : "", onclick: () => onPick(v) }, l)));
  function settingsSheet() {
    sheet("Reading settings", (close) => {
      const body = h("div", { class: "stack qr-settings" });
      const paint = () => body.replaceChildren(
        h("label", { class: "field" }, h("span", null, "Script"), seg([["uthmani", "Uthmani"], ["indopak", "IndoPak"]], S.script, async (v) => { if (v === "indopak" && !(await loadIndopak())) return; S.script = v; S.font = FONTS[v].some(([f]) => f === S.font) ? S.font : FONTS[v][0][0]; setPref("script", v); setPref("font", S.font); apply(); drawAyahs(); paint(); }, "Script")),
        h("label", { class: "field" }, h("span", null, "Typeface"), seg(FONTS[S.script], S.font, (v) => { S.font = v; setPref("font", v); apply(); paint(); }, "Typeface")),
        h("label", { class: "field" }, h("span", null, `Arabic size · ${S.size}px`), h("input", { type: "range", min: 20, max: 64, step: 2, value: S.size, oninput: (e) => { S.size = +e.target.value; setPref("px", S.size); apply(); e.target.previousSibling.textContent = `Arabic size · ${S.size}px`; } })),
        h("label", { class: "field" }, h("span", null, `Line height · ${S.lh.toFixed(1)}`), h("input", { type: "range", min: 1.6, max: 3.2, step: 0.1, value: S.lh, oninput: (e) => { S.lh = +e.target.value; setPref("lh", S.lh); apply(); e.target.previousSibling.textContent = `Line height · ${S.lh.toFixed(1)}`; } })),
        h("label", { class: "field" }, h("span", null, "Reading mode"), seg([["verse", "Verse by verse"], ["mushaf", "Mushaf"]], S.mode, (v) => { S.mode = v; setPref("mode", v); apply(); drawAyahs(); paint(); }, "Reading mode")),
        h("label", { class: "field" }, h("span", null, "Theme"), seg(THEMES, S.theme, (v) => { S.theme = v; setPref("theme", v); apply(); paint(); }, "Theme")),
        h("label", { class: "field" }, h("span", null, "Meanings"), h("div", { class: "row wrap" },
          h("button", { type: "button", class: "chip" + (S.en ? " on" : ""), "aria-pressed": String(S.en), onclick: () => { S.en = !S.en; setPref("en", S.en ? 1 : 0); main.querySelectorAll(".qr-en").forEach((x) => (x.hidden = !S.en)); if (S.mode === "mushaf") drawAyahs(); paint(); } }, "English"),
          ayahs.some((a) => a.ha) ? h("button", { type: "button", class: "chip" + (S.ha ? " on" : ""), "aria-pressed": String(S.ha), onclick: () => { S.ha = !S.ha; setPref("ha", S.ha ? 1 : 0); main.querySelectorAll(".qr-ha").forEach((x) => (x.hidden = !S.ha)); if (S.mode === "mushaf") drawAyahs(); paint(); } }, "Hausa") : null)),
        h("label", { class: "tdl-check" }, h("input", { type: "checkbox", checked: S.follow, onchange: (e) => { S.follow = e.target.checked; setPref("follow", S.follow ? 1 : 0); } }), h("span", null, "Scroll with the recitation")),
        h("label", { class: "tdl-check" }, h("input", { type: "checkbox", checked: S.hide, onchange: (e) => { S.hide = e.target.checked; apply(); if (S.hide) toast("Recite from memory, then tap the Arabic to check it."); } }), h("span", null, "Memorise (hide the Arabic until tapped)")),
        h("label", { class: "tdl-check" }, h("input", { type: "checkbox", checked: pref("autonext", "0") === "1", onchange: (e) => setPref("autonext", e.target.checked ? 1 : 0) }), h("span", null, "Go on to the next surah when one ends (full-surah reciters)")),
        h("button", { type: "button", class: "btn soft", onclick: () => { close(); pName.click(); } }, icon("speaker"), `Reciter: ${reciter.name}`));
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

  const head = h("header", { class: "qr-head" },
    h("p", { class: "qr-title", dir: "rtl", lang: "ar" }, `سُورَةُ ${meta.ar}`),
    h("h2", null, `${meta.n}. ${meta.name}`),
    h("p", { class: "muted small" }, `${meta.en} · ${meta.ayahs} ayahs · ${meta.type} · Juz ${juzOf(n, 1)}`));
  const toolbar = h("div", { class: "qr-toolbar" },
    h("button", { type: "button", class: "chip", onclick: jumpSheet }, icon("search"), "Go to"),
    h("button", { type: "button", class: "chip", onclick: () => { S.mode = S.mode === "verse" ? "mushaf" : "verse"; setPref("mode", S.mode); apply(); drawAyahs(); } }, icon("book"), "Mushaf / Verses"),
    h("button", { type: "button", class: "chip", onclick: () => { S.size = Math.max(20, S.size - 2); setPref("px", S.size); apply(); }, "aria-label": "Smaller Arabic" }, "A−"),
    h("button", { type: "button", class: "chip", onclick: () => { S.size = Math.min(64, S.size + 2); setPref("px", S.size); apply(); }, "aria-label": "Larger Arabic" }, "A+"),
    h("button", { type: "button", class: "chip", onclick: settingsSheet }, icon("sliders"), "Settings"));
  const prevS = n > 1 ? h("a", { class: "btn ghost small", href: `/deen/quran/${n - 1}`, "data-link": "" }, icon("back"), SURAHS[n - 2].name) : h("span");
  const nextS = n < 114 ? h("a", { class: "btn ghost small", href: `/deen/quran/${n + 1}`, "data-link": "" }, SURAHS[n].name, icon("next")) : h("span");
  apply(); drawAyahs();
  main.replaceChildren(
    h("div", { class: "qr-page" }, head, toolbar,
      n !== 1 && n !== 9 ? h("p", { class: "qr-basmala", dir: "rtl", lang: "ar" }, BASMALA) : null,
      text.complete === false ? h("p", { class: "notice info small" }, "The meanings couldn't all be fetched just now; they will show next time.") : null,
      list,
      h("div", { class: "row between dn-surah-nav" }, prevS, nextS),
      h("p", { class: "tiny muted center dn-reader-credit" }, `Text: Madinah Uthmani (Tanzil) and IndoPak (Quran.com). Meanings: Saheeh International (English) and Abubakar Mahmud Gumi (Hausa). A translation gives the meaning; only the Arabic is the Qur'an. Ask ${who} for tafsir from any ayah.`)));
  document.querySelector(".qr-player")?.remove();
  playerEl = player; document.body.append(player);
  const jump = Number(query.get("a"));
  if (jump > 1) requestAnimationFrame(() => main.querySelector(`[data-a="${jump}"]`)?.scrollIntoView({ block: "center" }));
  if (query.get("play") === "1") playFrom(jump || 1);
}
