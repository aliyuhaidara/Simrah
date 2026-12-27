import { api } from "../api.js";
import { go, state } from "../main.js";
import { h, icon, toast } from "../ui.js";
import { openExport } from "../export.js";
import { stop as stopVoice } from "../voice.js";
import { JUZ, SURAHS, TOTAL_AYAHS, globalAyah, juzOf } from "../deen/quran.js";
import { recitationUrl as ayahAudio, withFallback } from "../deenOffline.js";
import { reciterById } from "../deen/reciters.js";
import { quranStoryButton } from "../deen/storyVideo.js";
import { shareQuranVerse } from "../deen/quranCard.js";
import { deenData, deenHead, forgetDeen, now } from "./deen.js";

/*
 * v1.23 My Deen: the Qur'an. The surah list with the bookmark and khatm progress, and a reader with the Arabic, the
 * English (Saheeh International) and Hausa (Abubakar Mahmud Gumi) meanings, Mishary Alafasy's recitation ayah by ayah,
 * repeat and hide modes for memorising, "I've read up to here", and "Ask Simrah about this ayah".
 */
const pref = (k, d) => { try { const v = localStorage.getItem("quran-" + k); return v === null ? d : v; } catch { return d; } };
const setPref = (k, v) => { try { localStorage.setItem("quran-" + k, String(v)); } catch { /* private */ } };
const BASMALA = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ";
const AR_NUM = (n) => String(n).replace(/\d/g, (x) => "٠١٢٣٤٥٦٧٨٩"[x]);

const svgEl = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
/** A thin progress ring (drawn once, no animation to run). */
const ring = (pct, size = 62, stroke = 6) => {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, m = size / 2;
  return svgEl(`<svg class="qh-ring" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true"><circle cx="${m}" cy="${m}" r="${r}" fill="none" stroke="rgba(255,255,255,.16)" stroke-width="${stroke}"/><circle cx="${m}" cy="${m}" r="${r}" fill="none" stroke="#e0b44c" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${(c * Math.min(100, Math.max(pct, pct > 0 ? 2 : 0))) / 100} ${c}" transform="rotate(-90 ${m} ${m})"/></svg>`);
};
const PICKS = [[18, "Fridays"], [36, "Heart of the Qur'an"], [67, "Every night"], [56, "Evening"], [55, "Mercy"], [2, "The longest"], [112, "A third of the Qur'an"], [1, "The Opening"]];
const hello = () => { const h24 = new Date().getHours(); return h24 < 12 ? "Good morning" : h24 < 17 ? "Good afternoon" : "Good evening"; };

export async function deenQuran({ main, setTitle }) {
  setTitle("Qur'an", "/deen");
  main.className = "main deen-main";
  const d = await deenData({ fresh: true }).catch(() => null);
  const q = d?.settings?.quran || { furthest: 0, khatmas: 0, goal: 20 };
  const last = q.last ? SURAHS[q.last.s - 1] : null;
  const pct = Math.round(((q.furthest || 0) / TOTAL_AYAHS) * 1000) / 10;
  const today = d?.today?.ayahs || 0, goal = q.goal || 20, goalPct = Math.min(100, Math.round((today / goal) * 100));
  const who = String(state.user?.name || "").trim().split(/\s+/)[0];
  const recId = () => localStorage.getItem("quran-reciter") || state.config?.reciter;

  // ---- the hero: a night-green panel with the title in gold, and where you left off ----
  const resumeHref = last ? `/deen/quran/${q.last.s}?a=${q.last.a}` : "/deen/quran/1";
  const hero = h("section", { class: "qh-hero" },
    h("div", { class: "qh-pat", "aria-hidden": "true" }),
    h("div", { class: "qh-glow", "aria-hidden": "true" }),
    h("p", { class: "qh-hi" }, who ? `${hello()}, ${who}` : "As-salamu alaykum"),
    h("h2", { class: "qh-title", dir: "rtl", lang: "ar" }, "القرآن الكريم"),
    h("p", { class: "qh-sub" }, "Read · Listen · Understand · Memorise"),
    h("div", { class: "qh-resume" },
      h("a", { class: "qh-resume-main", href: resumeHref, "data-link": "" },
        h("span", { class: "qh-ringwrap" }, ring(pct), h("b", null, `${Math.round(pct)}%`)),
        h("span", { class: "qh-resume-tx" },
          h("small", null, last ? "Continue reading" : "Begin your reading"),
          h("b", { class: "qh-resume-ar", dir: "rtl", lang: "ar" }, last ? last.ar : "الفاتحة"),
          h("span", null, last ? `${last.name} · ayah ${q.last.a}` : "Al-Fatihah · The Opening"))),
      h("a", { class: "qh-play", href: `${resumeHref}${resumeHref.includes("?") ? "&" : "?"}play=1`, "data-link": "", "aria-label": last ? `Listen from ${last.name}, ayah ${q.last.a}` : "Listen to Al-Fatihah" }, icon("play"))),
    h("div", { class: "qh-stats" },
      h("div", { class: "qh-stat" }, h("small", null, "Today"), h("b", null, `${today}`, h("i", null, ` / ${goal} ayahs`)), h("span", { class: "qh-bar" }, h("i", { style: { width: `${goalPct}%` } }))),
      h("div", { class: "qh-stat" }, h("small", null, "Khatm"), h("b", null, `${pct}%`, h("i", null, q.khatmas ? ` · ${q.khatmas} done` : " read")), h("span", { class: "qh-bar" }, h("i", { style: { width: `${Math.min(100, pct)}%` } })))));

  // ---- your reciter ----
  const recName = h("b", null, reciterById(recId()).name);
  const recNote = h("small", null, reciterById(recId()).note || "");
  const recAv = h("span", { class: "qp-avatar" }, reciterById(recId()).name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase());
  const recBtn = h("button", { class: "qh-rec", type: "button", "aria-label": "Choose a reciter" }, recAv, h("span", { class: "grow" }, h("small", null, "Your reciter"), recName, recNote), h("span", { class: "qh-rec-go" }, icon("speaker"), "Change"));
  recBtn.addEventListener("click", async () => {
    const { reciterSheet } = await import("./quranReader.js");
    const id = await reciterSheet(recId());
    if (!id) return;
    try { localStorage.setItem("quran-reciter", id); } catch { /* private */ }
    const r = reciterById(id); recName.textContent = r.name; recNote.textContent = r.note || ""; recAv.textContent = r.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
    toast(`Reciter: ${r.name}`);
  });

  // ---- popular surahs, a row you swipe through ----
  const picks = h("section", { class: "qh-sec" },
    h("h3", { class: "qh-h" }, "Popular today"),
    h("div", { class: "qh-picks" }, PICKS.map(([n, why]) => { const x = SURAHS[n - 1]; return h("a", { class: "qh-pick", href: `/deen/quran/${n}`, "data-link": "" }, h("span", { class: "qh-pick-ar", dir: "rtl", lang: "ar" }, x.ar), h("b", null, x.name), h("small", null, why)); })));

  // ---- browse: surahs or juz, search, Makki / Madani ----
  let tab = "surahs", kind = "all";
  const search = h("input", { class: "qh-search", type: "search", enterkeyhint: "search", autocomplete: "off", placeholder: "Search a surah by name or number", "aria-label": "Search surahs" });
  const tabs = h("div", { class: "qh-tabs", role: "tablist" }, [["surahs", "Surahs"], ["juz", "Juz"]].map(([v, l]) => h("button", { type: "button", role: "tab", "data-v": v, "aria-selected": String(v === tab), onclick: () => { tab = v; draw(); } }, l)));
  const kinds = h("div", { class: "qh-kinds" }, [["all", "All"], ["Makki", "Makki"], ["Madani", "Madani"]].map(([v, l]) => h("button", { type: "button", "data-v": v, class: "qh-kind", "aria-pressed": String(v === kind), onclick: () => { kind = v; draw(); } }, l)));
  const list = h("div", { class: "qh-list" });
  const norm = (t) => String(t).toLowerCase().replace(/['’\-\s]/g, "");
  function draw() {
    for (const b of tabs.children) b.setAttribute("aria-selected", String(b.dataset.v === tab));
    for (const b of kinds.children) b.setAttribute("aria-pressed", String(b.dataset.v === kind));
    kinds.hidden = tab !== "surahs"; search.hidden = tab !== "surahs"; if (search.parentElement?.classList.contains("qh-searchbox")) search.parentElement.hidden = tab !== "surahs";
    if (tab === "juz") {
      list.className = "qh-list juz";
      list.replaceChildren(...JUZ.map(([surah, ayah], i) => h("a", { class: "qh-juz", href: `/deen/quran/${surah}?a=${ayah}`, "data-link": "" }, h("small", null, `Juz ${i + 1}`), h("b", { dir: "rtl", lang: "ar" }, SURAHS[surah - 1].ar), h("span", null, `${SURAHS[surah - 1].name} · ${ayah}`))));
      return;
    }
    list.className = "qh-list";
    const v = norm(search.value), raw = search.value.trim();
    const rows = SURAHS.filter((x) => (kind === "all" || x.type === kind) && (!v || String(x.n) === v || norm(`${x.name}${x.en}`).includes(v) || (raw && x.ar.includes(raw))));
    list.replaceChildren(...(rows.length ? rows.map((x) => {
      const juzStart = JUZ.findIndex(([js, ja]) => js === x.n && ja === 1), here = q.last?.s === x.n;
      return h("a", { class: "qh-row" + (here ? " here" : ""), href: `/deen/quran/${x.n}`, "data-link": "" },
        h("span", { class: "qh-medal", "aria-hidden": "true" }, h("b", null, String(x.n))),
        h("span", { class: "qh-row-tx" }, h("b", null, x.name, here ? h("em", null, "Last read") : null), h("small", null, h("i", { class: "qh-dot " + (x.type === "Makki" ? "mk" : "md") }), `${x.en} · ${x.ayahs} ayahs${juzStart >= 0 ? ` · Juz ${juzStart + 1}` : ""}`)),
        h("span", { class: "qh-row-ar", dir: "rtl", lang: "ar" }, x.ar));
    }) : [h("p", { class: "muted", style: { padding: "18px 4px", textAlign: "center" } }, "No surah matches that.")]));
  }
  search.addEventListener("input", draw);
  main.className = "main deen-main qh";
  main.replaceChildren(hero, recBtn, picks,
    h("section", { class: "qh-sec qh-browse" }, h("div", { class: "qh-find" }, tabs, h("label", { class: "qh-searchbox" }, icon("search"), search), kinds), list));
  draw();
}

// v2.22 the revamped reader (deenSurah below). The v1 reader is kept as deenSurahClassic for one release.
export { deenSurah } from "./quranReader.js";
export async function deenSurahClassic({ main, setTitle, params, query, onCleanup }) {
  const n = Number(params.n);
  const meta = SURAHS[n - 1];
  if (!meta) return go("/deen/quran", { replace: true });
  setTitle(meta.name, "/deen/quran");
  main.className = "main deen-main quran-main";
  main.replaceChildren(h("div", { class: "card center" }, h("i", { class: "boot-mark" }), h("p", { class: "muted" }, `Opening ${meta.name}…`)));
  const who = state.config.assistantName;
  const [text, d] = await Promise.all([api.get(`/api/deen/quran/${n}`), deenData().catch(() => null)]);
  const t = d ? now(d) : null;
  let showEn = pref("en", "1") === "1";
  let showHa = pref("ha", "0") === "1";
  let hide = false;
  let repeat = Number(pref("repeat", "1")) || 1;
  let fontStep = Math.max(0, Math.min(4, Number(pref("size", "1")) || 1));
  let playing = -1, played = 0;
  const audio = withFallback(new Audio());
  audio.preload = "none";
  onCleanup(() => { audio.pause(); audio.removeAttribute("src"); stopVoice(); });
  const bookmark = d?.settings?.quran?.last?.s === n ? d.settings.quran.last.a : 0;

  const rows = text.ayahs.map((a) => {
    const play = h("button", { class: "icon-btn", type: "button", "aria-label": `Play ayah ${a.a}` }, icon("play"));
    const mark = h("button", { class: "icon-btn" + (a.a === bookmark ? " on" : ""), type: "button", "aria-label": `I've read up to ayah ${a.a}`, title: "I've read up to here" }, icon("flag"));
    const ar = h("p", { class: "dn-ayah-ar", dir: "rtl", lang: "ar" }, a.ar, " ", h("span", { class: "dn-ayah-no", "aria-label": `Ayah ${a.a}` }, `۞ ${AR_NUM(a.a)} ۞`));
    const copyVerse = h("button", { class: "chip", type: "button", onclick: async () => {
      const content = [`${meta.name} ${n}:${a.a}`, a.ar, a.en || ""].filter(Boolean).join("\n\n");
      try { await navigator.clipboard.writeText(content); toast("Verse and translation copied."); } catch { toast("Couldn't copy on this device."); }
    } }, icon("copy"), "Copy verse");
    const saveVerse = h("button", { class: "chip", type: "button", onclick: () => openExport({
      title: `${meta.name} · ayah ${a.a}`, kind: "Qur'an verse",
      blocks: [
        { t: "h", level: 3, runs: [{ text: `${meta.name} · ${n}:${a.a}` }] },
        { t: "p", runs: [{ text: a.ar }] },
        ...(a.en ? [{ t: "h", level: 4, runs: [{ text: "English translation · Saheeh International" }] }, { t: "p", runs: [{ text: a.en }] }] : []),
        { t: "p", runs: [{ text: `Qur'an ${n}:${a.a} · ${meta.name} (${meta.en})` }] },
      ],
    }) }, icon("download"), "Save / share");
    const savePicture = h("button", { class: "chip dn-share-chip", type: "button", onclick: (event) => shareVerse(event.currentTarget) }, icon("share"), "Share");
    const story = state.config?.features?.deenStories !== false ? quranStoryButton({
      title: `${meta.name} · ${n}:${a.a}`, reference: `${meta.name} · ${n}:${a.a}`, arabic: a.ar,
      text: [a.en && showEn ? a.en : "", a.ha && showHa ? a.ha : ""].filter(Boolean).join("\n\n"),
      audioUrl: `/api/deen/quran-audio/${globalAyah(n, a.a)}`,
    }) : null;
    // v2.21 Share is one tap (picture and text in the share hub); copy, PDF and the story video sit under More.
    async function shareVerse(button) {
      button.disabled = true;
      try { await shareQuranVerse(meta, a); }
      catch (error) { toast(error.message || "Couldn't open sharing for this verse."); }
      finally { button.disabled = false; }
    }
    const shareTop = h("button", { class: "icon-btn", type: "button", "aria-label": `Share ayah ${a.a}`, title: "Share this verse" }, icon("share"));
    shareTop.addEventListener("click", () => shareVerse(shareTop));
    const actions = h("div", { class: "dn-share-row" }, savePicture,
      h("details", { class: "dn-action-menu" },
        h("summary", { class: "btn ghost small" }, icon("more"), "More"),
        h("div", { class: "row wrap dn-action-menu-items" }, copyVerse, saveVerse, story)));
    const el = h("article", { class: "dn-ayah" + (a.a === bookmark ? " marked" : ""), id: `a${a.a}`, "data-a": a.a },
      h("div", { class: "dn-ayah-bar" }, h("span", { class: "dn-ayah-n" }, `${n}:${a.a}`), h("span", { class: "grow" }), play,
        h("a", { class: "icon-btn", href: `/deen/ask?q=${encodeURIComponent(`Explain ${meta.name}, ayah ${a.a}: "${(a.en || "").slice(0, 300)}"`)}`, "data-link": "", "aria-label": `Ask ${who} about this ayah` }, icon("chat")), shareTop, mark),
      h("div", { class: "dn-ayah-calligraphy" }, ar),
      a.en ? h("section", { class: "dn-translation dn-ayah-en" + (showEn ? "" : " translation-off"), hidden: !showEn }, h("small", null, "English · Saheeh International"), h("p", null, a.en)) : null,
      a.ha ? h("section", { class: "dn-translation ha dn-ayah-ha" + (showHa ? "" : " translation-off"), lang: "ha", hidden: !showHa }, h("small", null, "Hausa · Abubakar Mahmud Gumi"), h("p", null, a.ha)) : null,
      actions);
    ar.addEventListener("click", () => { if (hide) ar.classList.toggle("peek"); });
    play.addEventListener("click", () => (playing === a.a ? stopPlay() : startPlay(a.a)));
    mark.addEventListener("click", async () => {
      try {
        const r = await api.post("/api/deen/quran/read", { surah: n, ayah: a.a, day: t?.key || "" });
        for (const x of main.querySelectorAll(".dn-ayah.marked")) x.classList.remove("marked");
        for (const x of main.querySelectorAll(".dn-ayah-bar .on")) x.classList.remove("on");
        el.classList.add("marked"); mark.classList.add("on");
        forgetDeen();
        toast(r.offline ? "Bookmark saved on your phone. It will be sent when you're back online." : r.finished ? "You've finished the whole Qur'an. Allahu akbar! May Allah accept it." : r.gained ? `Saved. ${r.gained} ayah${r.gained === 1 ? "" : "s"} read today.` : "Bookmark saved.");
      } catch (e) { toast(e.message); }
    });
    return el;
  });
  const ayahEl = (a) => rows[a - 1];
  const setPlayIcon = (a, on) => { const b = ayahEl(a)?.querySelector(".dn-ayah-bar .icon-btn"); if (b) b.replaceChildren(icon(on ? "pause" : "play")); };
  function startPlay(a) {
    if (playing > 0) setPlayIcon(playing, false);
    playing = a; played = 0;
    for (const x of main.querySelectorAll(".dn-ayah.playing")) x.classList.remove("playing");
    const el = ayahEl(a);
    el?.classList.add("playing");
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    setPlayIcon(a, true);
    playAll.replaceChildren(icon("pause"), "Pause");
    audio.src = ayahAudio(globalAyah(n, a));
    audio.play().catch(() => { toast("The recitation needs a connection."); stopPlay(); });
  }
  function stopPlay() {
    audio.pause();
    if (playing > 0) { setPlayIcon(playing, false); ayahEl(playing)?.classList.remove("playing"); }
    playing = -1;
    playAll.replaceChildren(icon("play"), "Play");
  }
  audio.addEventListener("ended", () => {
    if (playing < 0) return;
    played++;
    if (played < repeat) { audio.currentTime = 0; audio.play().catch(() => stopPlay()); return; }
    if (playing < meta.ayahs) startPlay(playing + 1);
    else stopPlay();
  });
  audio.addEventListener("error", () => { if (playing > 0) { toast("The recitation couldn't be played just now."); stopPlay(); } });

  const playAll = h("button", { class: "btn small", type: "button" }, icon("play"), "Play");
  playAll.addEventListener("click", () => {
    if (playing > 0) return stopPlay();
    playAll.replaceChildren(icon("pause"), "Pause");
    const first = [...main.querySelectorAll(".dn-ayah")].find((x) => x.getBoundingClientRect().top > 60);
    startPlay(Number(first?.dataset.a) || 1);
  });
  const chip = (label, on, fn, cls = "") => { const b = h("button", { class: `chip dn-reader-chip ${cls}`, type: "button", "aria-pressed": String(on) }, label); b.addEventListener("click", () => b.setAttribute("aria-pressed", String(fn()))); return b; };
  const setFontStep = () => main.style.setProperty("--dn-quran-size", `${28 + fontStep * 2}px`);
  setFontStep();
  const languageSwitch = h("div", { class: "dn-language-switch", role: "group", "aria-label": "Translation display" },
    chip("English", showEn, () => { showEn = !showEn; setPref("en", showEn ? 1 : 0); main.querySelectorAll(".dn-ayah-en").forEach((x) => (x.hidden = !showEn)); return showEn; }),
    text.ayahs.some((a) => a.ha) ? chip("Hausa", showHa, () => { showHa = !showHa; setPref("ha", showHa ? 1 : 0); main.querySelectorAll(".dn-ayah-ha").forEach((x) => (x.hidden = !showHa)); return showHa; }) : null);
  const readerTools = h("div", { class: "dn-reader-tools" },
    languageSwitch,
    h("div", { class: "dn-reader-quick" },
      chip("A−", false, () => { fontStep = Math.max(0, fontStep - 1); setPref("size", fontStep); setFontStep(); return false; }, "dn-font-control"),
      chip("A+", false, () => { fontStep = Math.min(4, fontStep + 1); setPref("size", fontStep); setFontStep(); return false; }, "dn-font-control"),
      chip("Memorise", hide, () => { hide = !hide; main.classList.toggle("dn-hide", hide); if (hide) toast("Recite from memory, then tap the Arabic text to check it."); return hide; }),
      (() => { const b = h("button", { class: "chip dn-reader-chip", type: "button" }, `Repeat ×${repeat}`); b.addEventListener("click", () => { repeat = repeat === 1 ? 3 : repeat === 3 ? 5 : 1; setPref("repeat", repeat); b.textContent = `Repeat ×${repeat}`; }); return b; })()));
  const ayahJump = h("form", { class: "row wrap dn-ayah-jump", onsubmit: (event) => { event.preventDefault(); const value = Number(ayahInput.value); if (value >= 1 && value <= meta.ayahs) ayahEl(value)?.scrollIntoView({ behavior: "smooth", block: "center" }); else toast(`Enter an ayah from 1 to ${meta.ayahs}.`); } });
  const ayahInput = h("input", { class: "input", type: "number", min: 1, max: meta.ayahs, placeholder: "Ayah", "aria-label": "Jump to ayah" });
  ayahJump.append(ayahInput, h("button", { class: "btn soft small", type: "submit" }, icon("search"), "Go to ayah"));

  const prev = n > 1 ? h("a", { class: "btn ghost small", href: `/deen/quran/${n - 1}`, "data-link": "" }, icon("back"), SURAHS[n - 2].name) : h("span");
  const next = n < 114 ? h("a", { class: "btn ghost small", href: `/deen/quran/${n + 1}`, "data-link": "" }, SURAHS[n].name, icon("next")) : h("span");
  main.replaceChildren(
    h("header", { class: "dn-surah-head" },
      h("p", { class: "dn-surah-title", dir: "rtl", lang: "ar" }, `سُورَةُ ${meta.ar}`),
      h("h2", null, `${meta.n}. ${meta.name}`), h("p", { class: "muted small" }, `${meta.en} · ${meta.ayahs} ayahs · ${meta.type} · Juz ${juzOf(n, 1)}`),
      h("div", { class: "row wrap center-row" }, playAll), readerTools, ayahJump),
    n !== 1 && n !== 9 ? h("p", { class: "dn-basmala", dir: "rtl", lang: "ar" }, BASMALA) : null,
    text.complete === false ? h("p", { class: "notice info small" }, "The meanings couldn't all be fetched just now; they will show next time.") : null,
    h("div", { class: "dn-ayahs" }, rows),
    h("div", { class: "row between dn-surah-nav" }, prev, next),
    h("p", { class: "tiny muted center dn-reader-credit" }, `Recitation: ${reciterById(state.config?.reciter).name}. Meanings: Saheeh International (English) and Abubakar Mahmud Gumi (Hausa). A translation gives the meaning; only the Arabic is the Qur'an.`));
  const jump = Number(query.get("a"));
  if (jump > 1) requestAnimationFrame(() => ayahEl(jump)?.scrollIntoView({ block: "center" }));
}
