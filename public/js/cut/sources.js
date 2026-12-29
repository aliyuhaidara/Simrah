// v3.8 Simcut: bringing material in from somewhere else: the phone's file app (which also opens Drive and other apps),
// a direct link, the clipboard, SIMFILES, and free openly licensed pictures. Everything ends at studio.take(files).
import { api } from "../api.js";
import { state } from "../main.js";
import { h } from "../ui.js";
import { EXT, fromLink } from "./link.js";

/** What this person keeps in SIMFILES on this device that Simcut can use. */
function simfiles() {
  return new Promise((ok) => {
    const req = indexedDB.open("simrah-simfiles-v1", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("files", { keyPath: "id" });
    req.onerror = () => ok([]);
    req.onsuccess = () => {
      const db = req.result, q = db.transaction("files").objectStore("files").getAll();
      q.onerror = () => { db.close(); ok([]); };
      q.onsuccess = () => { db.close(); const me = state.user?.id || "guest"; ok(q.result.filter((f) => f.owner === me && !f.trashed && f.blob && /^(image|video|audio)\//.test(f.type || "")).sort((a, b) => b.added - a.added)); };
    };
  });
}

export function importPanel(s, { btn, note }) {
  const out = h("div", { class: "sc-stack", role: "status" });
  const say = (text) => out.replaceChildren(note(text));
  const bring = async (files) => { s.shut(true); await s.take(files); };
  const link = h("input", { class: "input", type: "url", inputmode: "url", placeholder: "https://…/video.mp4", "aria-label": "Link to a picture, video or sound" });
  const words = h("input", { class: "input", type: "search", placeholder: "Kano city, farming, mosque…", "aria-label": "Search free pictures" });
  const fetchLink = async () => { say("Fetching the file…"); try { await bring([await fromLink(link.value)]); } catch (e) { say(e.message); } };
  const paste = async () => {
    try {
      const files = [];
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((t) => /^(image|video|audio)\//.test(t));
        if (type) files.push(new File([await item.getType(type)], `pasted.${EXT[type] || "png"}`, { type }));
      }
      if (files.length) return bring(files);
      link.value = (await navigator.clipboard.readText()).trim(); if (link.value) return fetchLink(); say("There is no picture or link on the clipboard.");
    } catch { say("This phone did not allow reading the clipboard. Hold in the link box and choose Paste."); }
  };
  const mine = async () => {
    say("Looking in SIMFILES…"); const list = await simfiles();
    if (!list.length) return say("There are no pictures, videos or sounds in your SIMFILES on this device.");
    out.replaceChildren(...list.slice(0, 60).map((f) => btn(f.name, () => bring([new File([f.blob], f.name, { type: f.type })]), { cls: "small" })));
  };
  const search = async () => {
    const q = words.value.trim(); if (q.length < 2) return say("Write what the picture should show.");
    say("Looking for free pictures…");
    try {
      const { items = [] } = await api.get(`/api/chat/free-pictures?q=${encodeURIComponent(q)}`);
      if (!items.length) return say("Nothing was found. Try other words.");
      out.replaceChildren(note("Free pictures from Wikimedia Commons. Credit the maker when you publish."), ...items.map((i) => h("div", { class: "sc-stack" }, h("img", { src: i.url, alt: i.title, loading: "lazy", style: { maxWidth: "100%", borderRadius: "10px" } }), h("small", null, i.credit || ""),
        btn("Add this picture", async () => { say("Fetching the picture…"); try { await bring([await fromLink(i.full || i.url).catch(() => fromLink(i.url))]); } catch (e) { say(e.message); } }, { cls: "small" }))));
    } catch (e) { say(e.message || "The search needs internet."); }
  };
  return h("div", { class: "sc-stack" },
    btn("Files, Drive and other apps", () => { s.shut(true); s.pick(null, ""); }),
    note("Your phone's file picker also shows Google Drive, Downloads and other apps you have."),
    btn("Paste from clipboard", paste), btn("From SIMFILES", mine),
    link, btn("Add from this link", fetchLink),
    words, btn("Search free pictures", search),
    out);
}
