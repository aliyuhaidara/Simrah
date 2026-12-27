import { state } from "../main.js";
import { companionFace, confetti, h, icon, scene, toast } from "../ui.js";
import { say, stop as stopVoice } from "../voice.js";
import { SESSIONS, SESSION_ORDER, instruction } from "../deen/azkar.js";
import { DUA_GROUPS } from "../deen/duas.js";
import { globalAyah } from "../deen/quran.js";
import { recitationUrl as ayahAudio, withFallback } from "../deenOffline.js";
import { deenData, deenHead, first, logDay, now, recitation } from "./deen.js";
import { audioUrl, azkarKey, playUrl, stopAll } from "../deen/audio.js";
import { canSayArabic, playArabic } from "../deen/arabicVoice.js";

/*
 * v1.23 My Deen: Simrah takes the learner through a session of azkar one remembrance at a time. She says what to
 * recite and how many times (aloud, if they like), the Arabic is large with the transliteration and meaning beneath,
 * and a big button counts each one. Qur'anic azkar can be heard from a reciter. When the session ends it is ticked
 * off for today. Also here: the duas and the tasbih.
 */

const pref = (k, d) => { try { const v = localStorage.getItem("deen-" + k); return v === null ? d : v === "1"; } catch { return d; } };
const setPref = (k, v) => { try { localStorage.setItem("deen-" + k, v ? "1" : "0"); } catch { /* private */ } };
const buzz = (ms) => { try { navigator.vibrate?.(ms); } catch { /* not on iPhone */ } };

/** Plays the reciter's audio for a Qur'anic dhikr: the basmala (for a surah from its start) and then each ayah. */
function reciter(item, onEnd) {
  const { s, a: [from, to] } = item.quran;
  const list = [];
  if (from === 1 && s !== 1 && s !== 9) list.push(ayahAudio(1));
  for (let a = from; a <= to; a++) list.push(ayahAudio(globalAyah(s, a)));
  const audio = withFallback(new Audio());
  let i = 0;
  const playNext = () => {
    if (i >= list.length) return onEnd?.();
    audio.src = list[i++];
    audio.play().catch(() => { toast("The recitation needs a connection."); onEnd?.(); });
  };
  audio.addEventListener("ended", playNext);
  audio.addEventListener("error", () => { toast("The recitation couldn't be played just now."); onEnd?.(); });
  playNext();
  return () => { audio.pause(); audio.removeAttribute("src"); };
}

// v1.25 the azkar session, redesigned: a quiet stage that follows the time of day, the words large in the middle, a
// play button with the language right beside it (Arabic, Hausa, English), and a tasbih counter of beads in its own
// place at the bottom that never covers the words.
const LANGS = [["ar", "العربية", "Arabic"], ["ha", "Hausa", "Hausa"], ["en", "English", "English"]];
const STAGE_ICON = { morning: "sun", afternoon: "sun", evening: "moon", night: "moon" };

/** The bead ring: one bead per count up to 33, a smooth ring with 33 ticks above that. */
function beadRing(n, done) {
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, a) => { const x = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) x.setAttribute(k, v); return x; };
  const box = el("svg", { viewBox: "0 0 200 200", class: "az-ring", "aria-hidden": "true" });
  const R = 88;
  if (n <= 33) {
    for (let k = 0; k < n; k++) {
      const a = -Math.PI / 2 + (k / n) * Math.PI * 2;
      box.append(el("circle", { cx: (100 + R * Math.cos(a)).toFixed(2), cy: (100 + R * Math.sin(a)).toFixed(2), r: n > 20 ? 4.2 : n > 10 ? 5.2 : 6.5, class: k < done ? "bead on" : k === done ? "bead next" : "bead" }));
    }
  } else {
    const C = 2 * Math.PI * R;
    box.append(el("circle", { cx: 100, cy: 100, r: R, class: "track" }));
    box.append(el("circle", { cx: 100, cy: 100, r: R, class: "fill", "stroke-dasharray": `${((done / n) * C).toFixed(1)} ${C.toFixed(1)}`, transform: "rotate(-90 100 100)" }));
    for (let k = 0; k < 33; k++) {
      const a = -Math.PI / 2 + (k / 33) * Math.PI * 2;
      box.append(el("circle", { cx: (100 + R * Math.cos(a)).toFixed(2), cy: (100 + R * Math.sin(a)).toFixed(2), r: 2, class: (k / 33) * n < done ? "tick on" : "tick" }));
    }
  }
  return box;
}

export async function deenAzkar({ main, setTitle, params, onCleanup }) {
  const s = SESSIONS[params.id];
  if (!s) return go404(main);
  setTitle(s.name, "/deen");
  main.className = `main deen-main focus-azkar az-stage az-${s.id}`;
  const who = state.config.assistantName;
  const d = await deenData().catch(() => null);
  const t = d ? now(d) : null;
  let i = 0;
  let left = s.items[0].n;
  let voiceOn = pref("voice", true);
  let showTr = pref("tr", true);
  let showEn = pref("en", true);
  let lang = (() => { try { return localStorage.getItem("deen-azkar-lang") || "ar"; } catch { return "ar"; } })();
  let stopAudio = null, playing = false;
  const startedAt = Date.now();
  const halt = () => { stopVoice(); stopAudio?.(); stopAudio = null; playing = false; };
  onCleanup(() => { halt(); stopAll(); });

  const recAr = (item) => audioUrl(d?.audio, azkarKey(s.id, item), "ar");
  const recHa = (item) => audioUrl(d?.audio, azkarKey(s.id, item), "ha");
  /** Which languages this dhikr can be heard in. */
  const can = (item) => ({ ar: !!(recAr(item) || item.quran || canSayArabic(d?.arabicVoice)), ha: !!recHa(item), en: !!item.en });

  const steps = h("div", { class: "az-steps", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": s.items.length }, s.items.map(() => h("i")));
  const stepLabel = h("small", { class: "az-steplabel" });
  const words = h("div", { class: "az-words" });
  const playBtn = h("button", { class: "az-play", type: "button", "aria-label": "Play" });
  const langBar = h("div", { class: "az-langs", role: "radiogroup", "aria-label": "Language" });
  const tip = h("details", { class: "az-tip" });
  const countBtn = h("button", { class: "az-count", type: "button", "aria-live": "polite" });
  const prev = h("button", { class: "az-nav", type: "button", "aria-label": "Previous" }, icon("back"));
  const next = h("button", { class: "az-nav", type: "button", "aria-label": "Skip to the next" }, icon("next"));
  const chip = (on, label, ic) => h("button", { class: "az-chip", type: "button", "aria-pressed": String(on) }, ic ? icon(ic) : null, label);
  const voiceBtn = chip(voiceOn, "Guide", "speaker");
  const trBtn = chip(showTr, "Aa");
  trBtn.title = "Transliteration";
  const enBtn = chip(showEn, "Meaning");

  const setPlay = (on) => { playing = on; playBtn.classList.toggle("on", on); playBtn.replaceChildren(icon(on ? "pause" : "play")); playBtn.setAttribute("aria-label", on ? "Stop" : "Play"); };
  const drawLangs = (item) => {
    const ok = can(item);
    if (!ok[lang]) lang = ok.ar ? "ar" : ok.en ? "en" : lang;
    langBar.replaceChildren(...LANGS.map(([id, label, name]) => h("button", {
      class: "az-lang" + (lang === id ? " on" : ""), type: "button", role: "radio", "aria-checked": String(lang === id), disabled: !ok[id],
      title: ok[id] ? `Listen in ${name}` : `No ${name} recording yet`, lang: id === "ar" ? "ar" : undefined, dir: id === "ar" ? "rtl" : undefined,
      onclick: () => { lang = id; try { localStorage.setItem("deen-azkar-lang", id); } catch {} halt(); setPlay(false); drawLangs(item); play(); },
    }, label)));
  };
  const play = () => {
    const item = s.items[i];
    halt();
    setPlay(true);
    const ended = () => { stopAudio = null; setPlay(false); };
    const failed = (m) => { ended(); toast(m || "That couldn't be played just now."); };
    if (lang === "ha") stopAudio = playUrl(recHa(item), { onEnd: ended, onError: () => failed("The recording couldn't be played just now.") });
    else if (lang === "en") { say(`${item.en}`).then(ended, ended); stopAudio = stopVoice; }
    else if (recAr(item)) stopAudio = playUrl(recAr(item), { onEnd: ended, onError: () => failed("The recording couldn't be played just now.") });
    else if (item.quran) stopAudio = reciter(item, ended);
    else stopAudio = playArabic(item.ar, { server: d?.arabicVoice, onEnd: ended, onError: failed });
  };
  playBtn.addEventListener("click", () => { if (playing) { halt(); setPlay(false); } else play(); });

  const speakItem = (item) => {
    if (!voiceOn) return;
    const lines = [i === 0 ? `Bismillah, ${first() || "let's begin"}. ${s.name}.` : "", instruction(item)].filter(Boolean).join(" ");
    say(lines).catch(() => {});
  };
  const drawCount = (item) => {
    const doneN = item.n - left;
    countBtn.replaceChildren(beadRing(item.n, doneN),
      h("span", { class: "az-count-in" }, h("b", null, String(left)), h("small", null, item.n === 1 ? "tap when said" : left === item.n ? `tap each time · ${item.n}×` : "to go")));
  };
  const draw = ({ speak = true } = {}) => {
    halt(); setPlay(false);
    const item = s.items[i];
    [...steps.children].forEach((b, k) => { b.className = k < i ? "done" : k === i ? "now" : ""; });
    steps.setAttribute("aria-valuenow", String(i));
    stepLabel.textContent = `${i + 1} of ${s.items.length}`;
    words.replaceChildren(
      h("p", { class: "az-title" }, item.title, item.n > 1 ? h("span", { class: "az-times" }, `×${item.n}`) : null),
      item.ar ? h("p", { class: "az-ar", dir: "rtl", lang: "ar" }, item.ar) : null,
      item.tr && showTr ? h("p", { class: "az-tr" }, item.tr) : null,
      item.en && showEn ? h("p", { class: "az-en" }, item.en) : null,
      h("small", { class: "az-src" }, item.src));
    drawLangs(item);
    tip.replaceChildren(h("summary", null, companionFace(28), h("span", null, instruction(item)), item.why ? h("em", null, "Why?") : null), item.why ? h("p", null, item.why) : null);
    tip.open = false;
    drawCount(item);
    prev.disabled = i === 0;
    if (speak) speakItem(item);
  };
  const go = (to) => { i = to; left = s.items[i].n; draw(); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const finish = async () => {
    halt();
    [...steps.children].forEach((b) => { b.className = "done"; });
    const mins = Math.max(1, Math.round((Date.now() - startedAt) / 60000));
    const nextId = SESSION_ORDER[(SESSION_ORDER.indexOf(s.id) + 1) % SESSION_ORDER.length];
    main.querySelector(".az-dock")?.remove();
    main.querySelector(".az-card").replaceChildren(h("div", { class: "dn-done az-done" }, companionFace(72),
      h("p", { class: "az-ar", dir: "rtl", lang: "ar" }, "الْحَمْدُ لِلَّهِ"),
      h("h2", null, "Alhamdulillah!"),
      h("p", null, `${s.name} done${first() ? `, ${first()}` : ""}. ${mins} minute${mins === 1 ? "" : "s"} well spent. May Allah accept it and protect you.`),
      h("div", { class: "stack" },
        h("a", { class: "btn block", href: "/deen", "data-link": "" }, icon("crescent"), "Back to My Deen"),
        h("a", { class: "btn soft block", href: `/deen/azkar/${nextId}`, "data-link": "" }, SESSIONS[nextId].name),
        h("a", { class: "btn ghost block", href: "/deen/duas", "data-link": "" }, "Duas for your studies"))));
    if (voiceOn) say(`Alhamdulillah. ${s.name} done. May Allah accept it from you.`).catch(() => {});
    confetti.always = true; confetti(); confetti.always = false;
    buzz([40, 60, 40]);
    if (t) await logDay(t.key, { azkar: { [s.id]: true } }).catch(() => {});
  };
  countBtn.addEventListener("click", () => {
    countBtn.classList.remove("pulse"); void countBtn.offsetWidth; countBtn.classList.add("pulse");
    if (left > 1) { left--; buzz(12); drawCount(s.items[i]); return; }
    buzz(30);
    countBtn.classList.add("complete");
    setTimeout(() => { countBtn.classList.remove("complete"); if (i < s.items.length - 1) go(i + 1); else finish(); }, 260);
  });
  prev.addEventListener("click", () => i > 0 && go(i - 1));
  next.addEventListener("click", () => (i < s.items.length - 1 ? go(i + 1) : finish()));
  voiceBtn.addEventListener("click", () => { voiceOn = !voiceOn; setPref("voice", voiceOn); voiceBtn.setAttribute("aria-pressed", String(voiceOn)); if (!voiceOn) stopVoice(); else speakItem(s.items[i]); });
  trBtn.addEventListener("click", () => { showTr = !showTr; setPref("tr", showTr); trBtn.setAttribute("aria-pressed", String(showTr)); draw({ speak: false }); });
  enBtn.addEventListener("click", () => { showEn = !showEn; setPref("en", showEn); enBtn.setAttribute("aria-pressed", String(showEn)); draw({ speak: false }); });
  const onKey = (e) => { if (e.key === " " && e.target === document.body) { e.preventDefault(); countBtn.click(); } };
  document.addEventListener("keydown", onKey);
  onCleanup(() => document.removeEventListener("keydown", onKey));

  main.replaceChildren(
    h("header", { class: "az-head" },
      h("span", { class: "az-head-ico" }, icon(STAGE_ICON[s.id] || "crescent")),
      h("div", { class: "grow" }, h("h2", null, s.name), h("small", null, s.when)),
      h("p", { class: "az-head-ar", dir: "rtl", lang: "ar" }, s.ar)),
    h("div", { class: "az-progress" }, steps, stepLabel),
    h("section", { class: "az-card" },
      h("div", { class: "az-tools" }, voiceBtn, trBtn, enBtn),
      words,
      h("div", { class: "az-player" }, playBtn, langBar),
      tip),
    h("div", { class: "az-dock" }, prev, countBtn, next));
  draw();
}

function go404(main) {
  main.replaceChildren(h("div", { class: "empty" }, scene("searching"), h("h3", null, "That isn't one of the azkar"), h("a", { class: "btn soft", href: "/deen", "data-link": "" }, "Back to My Deen")));
}

/* ---------- duas ---------- */
export async function deenDuas({ main, setTitle, query, onCleanup }) {
  setTitle("Duas", "/deen");
  onCleanup?.(stopAll);
  const dd = await deenData().catch(() => null);
  main.className = "main deen-main narrow";
  const search = h("input", { class: "input", type: "search", placeholder: "Search: exam, worry, travel, rain…", "aria-label": "Search duas" });
  const body = h("div", { class: "stack" });
  const card = (x) => h("details", { class: "card flat dn-dua", id: `dua-${x.id}` },
    h("summary", null, h("b", null, x.title), h("small", null, x.when)),
    recitation(x),
    h("div", { class: "row between" }, h("small", { class: "muted" }, x.src),
      h("span", { class: "row" },
        audioUrl(dd?.audio, `dua:${x.id}`, "ar") ? h("button", { class: "chip", type: "button", onclick: () => playUrl(audioUrl(dd.audio, `dua:${x.id}`, "ar")) }, icon("play"), "Listen")
          : canSayArabic(dd?.arabicVoice) ? h("button", { class: "chip", type: "button", onclick: () => playArabic(x.ar, { server: dd?.arabicVoice, onError: (m) => toast(m || "The Arabic voice couldn't be played just now.") }) }, icon("play"), "Listen") : null,
        audioUrl(dd?.audio, `dua:${x.id}`, "ha") ? h("button", { class: "chip", type: "button", onclick: () => playUrl(audioUrl(dd.audio, `dua:${x.id}`, "ha")) }, icon("play"), "Hausa") : null,
        h("button", { class: "icon-btn", type: "button", "aria-label": "Hear the meaning", onclick: () => say(`${x.title}. ${x.en}`) }, icon("speaker")),
        h("button", { class: "icon-btn", type: "button", "aria-label": "Copy", onclick: async () => { try { await navigator.clipboard.writeText(`${x.ar}\n${x.tr}\n${x.en}\n(${x.src})`); toast("Copied"); } catch { toast("Couldn't copy on this phone"); } } }, icon("copy")),
        h("button", { class: "chip dn-share-chip", type: "button", "aria-label": `Share ${x.title}`, onclick: async (e) => {
          const b = e.currentTarget; b.disabled = true;
          try { const { shareDuaPicture } = await import("../deen/shareCard.js"); await shareDuaPicture(x); }
          catch { toast("Couldn't open sharing. Try again."); }
          finally { b.disabled = false; }
        } }, icon("share"), "Share"))));
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    body.replaceChildren(DUA_GROUPS.map((g) => {
      const list = g.duas.filter((x) => !q || `${x.title} ${x.when} ${x.en} ${x.tr} ${g.name}`.toLowerCase().includes(q));
      return list.length ? h("section", { class: "dn-sec" }, h("div", { class: "db-sec-head" }, h("h3", null, icon(g.icon), " ", g.name)), h("div", { class: "stack" }, list.map(card))) : null;
    }).filter(Boolean));
    if (!body.childElementCount) body.append(h("p", { class: "muted center" }, "No dua matches that. Try another word."));
  };
  search.addEventListener("input", draw);
  main.replaceChildren(deenHead("Duas", "For your studies, worries, travel and every part of the day.", "hands"), search, body);
  draw();
  const open = query.get("open");
  if (open) { const el = document.getElementById(`dua-${open}`); if (el) { el.open = true; el.scrollIntoView({ block: "center" }); } }
}

/* ---------- tasbih ---------- */
const DHIKR = [
  ["سُبْحَانَ اللَّهِ", "SubhanAllah", "Glory be to Allah"],
  ["الْحَمْدُ لِلَّهِ", "Alhamdulillah", "All praise is for Allah"],
  ["اللَّهُ أَكْبَرُ", "Allahu akbar", "Allah is the Greatest"],
  ["لَا إِلَٰهَ إِلَّا اللَّهُ", "La ilaha illallah", "There is no god but Allah"],
  ["أَسْتَغْفِرُ اللَّهَ", "Astaghfirullah", "I seek Allah's forgiveness"],
  ["سُبْحَانَ اللَّهِ وَبِحَمْدِهِ", "Subhanallahi wa bihamdih", "Glory and praise be to Allah"],
  ["اللَّهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ", "Allahumma salli 'ala Muhammad", "O Allah, send blessings on Muhammad"],
  ["لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ", "La hawla wa la quwwata illa billah", "No power and no strength except with Allah"],
];
export async function deenTasbih({ main, setTitle, onCleanup }) {
  setTitle("Tasbih", "/deen");
  main.className = "main deen-main narrow";
  const d = await deenData().catch(() => null);
  const t = d ? now(d) : null;
  let which = 0, target = 33, count = 0, unsaved = 0, total = Number(d?.today?.tasbih || 0);
  const save = () => { if (unsaved && t) { logDay(t.key, { tasbih: unsaved }).catch(() => {}); unsaved = 0; } };
  onCleanup(save);
  const words = h("div", { class: "dn-tasbih-words" });
  const ring = h("button", { class: "dn-tasbih", type: "button", "aria-live": "polite" });
  const totalEl = h("small", { class: "muted" });
  const draw = () => {
    const [ar, tr, en] = DHIKR[which];
    words.replaceChildren(h("p", { class: "dn-ar", dir: "rtl", lang: "ar" }, ar), h("b", null, tr), h("small", { class: "muted" }, en));
    ring.style.setProperty("--p", target ? `${(count % target) / target * 100}%` : "0%");
    ring.replaceChildren(h("b", null, String(count)), h("small", null, target ? `of ${target}` : "tap"));
    totalEl.textContent = `${total} today`;
  };
  ring.addEventListener("click", () => {
    count++; total++; unsaved++;
    if (target && count % target === 0) { buzz([30, 50, 30]); toast(`${target}. Alhamdulillah!`); } else buzz(10);
    if (unsaved >= 33) save();
    draw();
  });
  const pick = h("div", { class: "dn-chips wrap" }, DHIKR.map(([, tr], k) => h("button", { class: "chip", type: "button", "aria-pressed": String(k === which), onclick: (e) => { which = k; count = 0; for (const b of pick.children) b.setAttribute("aria-pressed", "false"); e.currentTarget.setAttribute("aria-pressed", "true"); draw(); } }, tr)));
  const targets = h("div", { class: "dn-chips" }, [33, 99, 100, 0].map((n) => h("button", { class: "chip", type: "button", "aria-pressed": String(n === target), onclick: (e) => { target = n; for (const b of targets.children) b.setAttribute("aria-pressed", "false"); e.currentTarget.setAttribute("aria-pressed", "true"); draw(); } }, n ? String(n) : "No limit")));
  main.replaceChildren(deenHead("Tasbih", "Tap anywhere on the circle. Your phone buzzes at each round.", "beads"), words, ring,
    h("div", { class: "row between" }, totalEl, h("button", { class: "btn ghost small", type: "button", onclick: () => { count = 0; draw(); } }, icon("refresh"), "Reset")),
    h("div", { class: "field" }, h("span", null, "Dhikr"), pick), h("div", { class: "field" }, h("span", null, "Count to"), targets));
  draw();
}
