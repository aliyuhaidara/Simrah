// Simrah Player (/player): one player for everything that moves or sounds, and an editor for it. First made in v2.51, made anew in v3.6.
//   public/js/player/core.js     what plays: files, live streams, equaliser, repeat a part, sleep timer, subtitles
//   public/js/player/stage.js    the playing screen, the finger on it, and its tools
//   public/js/player/library.js  the person's own files       player/kept.js  files kept in Simrah, and what a file is
//   public/js/player/tv.js       free live TV, sports, radio  player/viewer.js  pictures
//   public/js/player/edit.js     the editor: cut, join, shape, colour, sound, speed, music, words (cuts.js, strip.js, save.js, copy.js)
// Live TV and radio come from public directories of open streams; everything else happens on the person's own phone.
import { lowData } from "../datameter.js";
import { takeFiles } from "../fileInbox.js";
import { go, state } from "../main.js";
import { h, icon, toast } from "../ui.js";
import { S, applyQuality, fmtTime, kindOf, next, playItem as playNow, prev, qualities, srtToVtt, stop as stopNow } from "../player/core.js";
import { LIB, addFiles, mediaTab } from "../player/library.js";
import { buildStage } from "../player/stage.js";
import { radioTab, tvTab } from "../player/tv.js";
import { viewer } from "../player/viewer.js";

export { applyQuality, fmtTime, next, prev, qualities, srtToVtt, viewer };
export async function playItem(item, o) { await playNow(item, o); mountMini(); }
export function stop() { stopNow(); unmountMini(); }

const VER = "3.7.1";
const style = (id, file) => new Promise((ok) => { let l = document.getElementById(id); if (!l) { l = h("link", { id, rel: "stylesheet", href: `/css/${file}.css?v=${VER}` }); document.head.append(l); } if (l.sheet) return ok(); l.addEventListener("load", ok, { once: true }); l.addEventListener("error", ok, { once: true }); setTimeout(ok, 4000); });

/* the small bar that keeps playing while the person moves around Simrah */
function mountMini() {
  if (S.mini || !S.item || location.pathname === "/player") return; style("player-style", "player");
  const btn = (n, label, f) => h("button", { type: "button", class: "smp-btn", "aria-label": label, onclick: f }, icon(n)), name = h("span", null), by = h("small"), pic = h("span", { class: "smp-mini-pic" }), line = h("i", { class: "smp-mini-line" }), play = btn("play", "Play", () => (S.el.paused ? S.el.play() : S.el.pause())), nextB = btn("skipnext", "Next", () => next()), close = btn("close", "Stop", stop);
  const bar = (S.mini = h("div", { class: "smp-mini", role: "region", "aria-label": "Now playing" }, h("button", { type: "button", class: "smp-mini-open", "aria-label": "Open the player", onclick: () => go("/player") }, pic, h("span", { class: "smp-mini-words" }, name, by)), play, nextB, close, line)); let was = "";
  bar._upd = () => { const it = S.item, v = S.el; if (!it) return unmountMini(); name.textContent = it.title || it.name; by.textContent = it.live ? "Live" : it.artist || (Number.isFinite(v.duration) ? `${fmtTime(v.currentTime)} of ${fmtTime(v.duration)}` : ""); play.replaceChildren(icon(v.paused ? "play" : "pause")); play.setAttribute("aria-label", v.paused ? "Play" : "Pause"); nextB.hidden = S.queue.length < 2; line.style.width = !it.live && v.duration ? `${(v.currentTime / v.duration) * 100}%` : "0"; const k = it.art || it.logo || it.kind; if (k !== was) { was = k; pic.replaceChildren(it.art || it.logo ? h("img", { src: it.art || it.logo, alt: "", referrerpolicy: "no-referrer" }) : icon(it.kind === "audio" ? (it.live ? "radio" : "music") : "film")); } };
  S.listeners.add(bar._upd); bar._upd(); const v = S.el; if (S.item.kind === "video" && !v.paused && document.pictureInPictureEnabled && !document.pictureInPictureElement) v.requestPictureInPicture?.().catch(() => {}); // a video goes on as sound, or in a small window where it can
  const park = h("div", { class: "smp-park" }); park.append(v); bar.append(park); document.body.append(bar);
}
function unmountMini() { if (!S.mini) return; S.listeners.delete(S.mini._upd); S.mini.remove(); S.mini = null; }

export async function player({ main, setTitle, query, onCleanup }) {
  setTitle("Simrah Player"); main.className = "main wide smp"; await style("player-style", "player"); unmountMini();
  const own = (it) => { const f = it.file || LIB.files.find((x) => x.key === it.key)?.file; return f; };
  const edit = async (it) => {
    const f = own(it); if (!f) return toast("Open the file again to edit it."); S.el?.pause(); toast("Opening the editor"); await style("simcut-style", "simcut"); await style("player-edit-style", "player-edit");
    try { const { openEditor } = await import("../player/edit.js"); await openEditor({ file: f, name: it.title || it.name, subs: S.item?.key === it.key && S.cues.length ? S.cues : null, at: S.item?.key === it.key ? S.el.currentTime : 0, onkeep: (x) => { addFiles([x]); } }); if (!lowData()) setTimeout(() => import("../cut/keep.js").then((m) => m.keepSimcut()).catch(() => {}), 4000); /* it opens with no internet the next time */ } catch (e) { toast(e.message || "This file could not be opened in the editor.", "error"); }
  };
  const record = async () => { try { await style("player-edit-style", "player-edit"); await style("simcut-style", "simcut"); S.el?.pause(); const { recordVoice } = await import("../player/edit.js"), f = await recordVoice(); if (f) { addFiles([f], { play: false }); edit(LIB.files[0]); } } catch (e) { toast(e.message, "error"); } };
  const stage = buildStage({ onedit: edit, onsave: async (b, n) => (await import("../cut/file.js")).saveBlob(b, n) });
  const SW = { media: "player", tv: "liveTv", sports: "liveSports", radio: "radio" }, seen = (id) => state.user?.role === "admin" || state.config?.features?.[SW[id]] !== false; // v3.0 each part has its own switch
  let tab = ["media", "tv", "sports", "radio"].includes(query.get("tab")) ? query.get("tab") : S.item?.live ? (S.item.kind === "audio" ? "radio" : S.item.cats?.includes("sports") ? "sports" : "tv") : "media"; if (!seen(tab)) tab = Object.keys(SW).find(seen) || "media";
  const body = h("div", { class: "smp-body" }), tabs = h("div", { class: "smp-tabs", role: "tablist" }), glide = h("i", { class: "smp-glide", "aria-hidden": "true" });
  const drawTabs = () => { tabs.replaceChildren(glide, ...[["media", "My media", "folder"], ["tv", "Live TV", "tv"], ["sports", "Sports", "trophy"], ["radio", "Radio", "radio"]].filter(([id]) => seen(id)).map(([id, label, n]) => h("button", { type: "button", role: "tab", "aria-selected": String(tab === id), class: "smp-tab" + (tab === id ? " on" : ""), onclick: () => { if (tab === id) return; tab = id; history.replaceState(null, "", `/player?tab=${id}`); drawTabs(); drawBody(); } }, icon(n), label))); requestAnimationFrame(() => { const on = tabs.querySelector(".on"); if (on) { glide.style.width = `${on.offsetWidth}px`; glide.style.transform = `translateX(${on.offsetLeft}px)`; } }); };
  const drawBody = () => { body.replaceChildren(); if (tab === "media") mediaTab(body, { onedit: edit, onrecord: record }); else if (tab === "radio") radioTab(body); else tvTab(body, tab === "sports" ? "sports" : "tv"); };
  main.replaceChildren(h("div", { class: "smp-wrap" }, h("div", { class: "smp-play" }, stage, stage.under), h("div", { class: "smp-side" }, tabs, body))); drawTabs(); drawBody();
  /* drop files anywhere on the page */
  const over = (e) => { if ([...(e.dataTransfer?.types || [])].includes("Files")) { e.preventDefault(); main.classList.add("smp-drop"); } }, leave = () => main.classList.remove("smp-drop"), drop = (e) => { if (!e.dataTransfer?.files?.length) return; e.preventDefault(); leave(); addFiles([...e.dataTransfer.files]); if (tab !== "media") { tab = "media"; drawTabs(); drawBody(); } };
  main.addEventListener("dragover", over); main.addEventListener("dragleave", leave); main.addEventListener("drop", drop);
  const launched = takeFiles("media").map((x) => x.file); if (launched.length) { if (tab !== "media") { tab = "media"; drawTabs(); drawBody(); } addFiles(launched); }
  onCleanup?.(() => { main.removeEventListener("dragover", over); main.removeEventListener("dragleave", leave); main.removeEventListener("drop", drop); stage.free(); if (S.item && !S.el.paused) mountMini(); else if (S.el?.parentNode === stage.screen) S.el.remove(); });
}
export const _test = { S, srtToVtt, kindOf, fmtTime };
